import { parseLoyaltyCardStyle, parseStampStyle, StyleError } from '@ug-platform/contracts';
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { appUrl, ddb, env, publish, tokenKey } from '../aws.js';
import { fail, groups, json, ORGANIZERS_GROUP, parseBody, type ApiEvent, type ApiResult } from '../http.js';
import { keys, type EventItem, type LoyaltyCardItem } from '../keys.js';
import { signToken } from '../tokens.js';

/**
 * Organiser API. API Gateway checks the JWT; this Lambda also checks that the
 * user is in the Cognito group "organizers".
 *
 *   GET  /admin/loyalty-cards
 *   POST /admin/loyalty-cards                    { id, name, year, kind, slots?, prizes?, cardStyle?, stampStyle? }
 *   GET  /admin/loyalty-cards/{id}/events
 *   POST /admin/loyalty-cards/{id}/events        { id, name, kind, date, windowStart?, windowEnd? }
 *   POST /admin/events/{id}/window           { open: boolean }
 *   GET  /admin/loyalty-cards/{id}/join-link     URL for the join QR (expires)
 *   GET  /admin/events/{id}/tag-link         URL to write on the NFC tags
 *   GET  /admin/loyalty-cards/{id}/prizes        pending prizes, with names
 *   POST /admin/prizes/deliver               { userId, loyaltyCardId, slot }
 */
export async function handler(event: ApiEvent): Promise<ApiResult> {
  if (!groups(event).includes(ORGANIZERS_GROUP)) return fail(403, 'organizers-only');
  const id = event.pathParameters?.id ?? '';
  try {
    switch (event.routeKey) {
      case 'GET /admin/loyalty-cards':
        return json(200, { loyaltyCards: await queryIndex('LOYALTY_CARDS') });
      case 'POST /admin/loyalty-cards':
        return await createLoyaltyCard(event);
      case 'GET /admin/loyalty-cards/{id}/events':
        return json(200, { events: await queryIndex(`LOYALTY_CARD#${id}`, 'EVENT#') });
      case 'POST /admin/loyalty-cards/{id}/events':
        return await createEvent(id, event);
      case 'POST /admin/events/{id}/window':
        return await setWindow(id, event);
      case 'GET /admin/loyalty-cards/{id}/join-link':
        return await joinLink(id);
      case 'GET /admin/events/{id}/tag-link':
        return await tagLink(id);
      case 'GET /admin/loyalty-cards/{id}/prizes':
        return json(200, { prizes: await queryIndex(`PRIZES#${id}`, 'pending#') });
      case 'POST /admin/prizes/deliver':
        return await deliverPrize(event);
      default:
        return fail(404, 'not-found');
    }
  } catch (err) {
    if ((err as Error).name === 'ConditionalCheckFailedException') return fail(409, 'conflict');
    if (err instanceof StyleError) return fail(400, err.code);
    console.error(JSON.stringify({ route: event.routeKey, error: String(err) }));
    return fail(500, 'internal');
  }
}

const ID = /^[a-z0-9-]{2,40}$/;

async function createLoyaltyCard(event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<Partial<LoyaltyCardItem>>(event);
  if (!b?.id || !ID.test(b.id) || !b.name || !b.year) return fail(400, 'invalid-loyalty-card');
  // A style from the loyalty-card-art skill brings its own slots and prize slots.
  const style = typeof b.cardStyle === 'string' && b.cardStyle ? parseLoyaltyCardStyle(b.cardStyle) : undefined;
  if (typeof b.stampStyle === 'string' && b.stampStyle) parseStampStyle(b.stampStyle);
  const slots = style?.slots ?? b.slots ?? env.defaultSlots;
  const prizeSlots = style?.prizeSlots ?? env.defaultPrizeSlots;
  // Default prizes come from group.json as slot numbers only; organisers name them here.
  const prizes = b.prizes ?? Object.fromEntries(prizeSlots.map((s) => [String(s), 'Prize']));
  if (style && Object.keys(prizes).map(Number).sort((x, y) => x - y).join() !== [...prizeSlots].sort((x, y) => x - y).join())
    return fail(400, 'prizes-do-not-match-style');
  const item: LoyaltyCardItem = {
    id: b.id,
    name: b.name,
    year: b.year,
    kind: b.kind ?? 'annual',
    slots,
    prizes,
    cardStyle: b.cardStyle || undefined,
    stampStyle: b.stampStyle || undefined,
    stampImage: b.stampImage,
    coverImage: b.coverImage,
    interiorImage: b.interiorImage,
    active: true,
  };
  await ddb.send(
    new PutCommand({
      TableName: env.table,
      Item: { ...keys.loyaltyCard(item.id), ...keys.loyaltyCardIndex(item.year, item.id), type: 'loyaltyCard', ...item },
      ConditionExpression: 'attribute_not_exists(PK)',
    }),
  );
  return json(201, item);
}

async function createEvent(loyaltyCardId: string, event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<Partial<EventItem>>(event);
  if (!b?.id || !ID.test(b.id) || !b.name || !b.date) return fail(400, 'invalid-event');
  const item: EventItem = {
    id: b.id,
    loyaltyCardId,
    name: b.name,
    kind: b.kind ?? 'attendance',
    date: b.date,
    open: false,
    windowStart: b.windowStart,
    windowEnd: b.windowEnd,
  };
  await ddb.send(
    new PutCommand({
      TableName: env.table,
      Item: { ...keys.event(item.id), ...keys.eventIndex(loyaltyCardId, item.date), type: 'event', ...item },
      ConditionExpression: 'attribute_not_exists(PK)',
    }),
  );
  return json(201, item);
}

async function setWindow(eventId: string, event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<{ open?: boolean }>(event);
  if (typeof b?.open !== 'boolean') return fail(400, 'invalid-window');
  await ddb.send(
    new UpdateCommand({
      TableName: env.table,
      Key: keys.event(eventId),
      UpdateExpression: 'SET #open = :open',
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: { '#open': 'open' },
      ExpressionAttributeValues: { ':open': b.open },
    }),
  );
  return json(200, { eventId, open: b.open });
}

async function joinLink(loyaltyCardId: string): Promise<ApiResult> {
  const exp = Math.floor(Date.now() / 1000) + env.joinLinkDays * 86400;
  const token = signToken({ k: 'join', id: loyaltyCardId, exp }, await tokenKey());
  const url = `${await appUrl()}/join?p=${encodeURIComponent(loyaltyCardId)}&t=${token}`;
  return json(200, { url, expiresAt: new Date(exp * 1000).toISOString() });
}

async function tagLink(eventId: string): Promise<ApiResult> {
  const ev = await ddb.send(new GetCommand({ TableName: env.table, Key: keys.event(eventId) }));
  if (!ev.Item) return fail(404, 'event-not-found');
  // No expiry: the tag is reusable, the activation window is what protects it.
  const token = signToken({ k: 'stamp', id: eventId }, await tokenKey());
  return json(200, { url: `${await appUrl()}/stamp?e=${encodeURIComponent(eventId)}&t=${token}` });
}

async function deliverPrize(event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<{ userId?: string; loyaltyCardId?: string; slot?: number }>(event);
  if (!b?.userId || !b.loyaltyCardId || !b.slot) return fail(400, 'invalid-prize');
  const now = new Date().toISOString();
  await ddb.send(
    new UpdateCommand({
      TableName: env.table,
      Key: keys.prize(b.userId, b.loyaltyCardId, b.slot),
      UpdateExpression: 'SET #status = :d, GSI1SK = :sk, deliveredAt = :now',
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':d': 'delivered', ':sk': `delivered#${now}`, ':now': now },
    }),
  );
  await publish('Prize Delivered', { groupId: env.groupId, loyaltyCardId: b.loyaltyCardId, userId: b.userId, slot: b.slot, at: now });
  return json(200, { delivered: true });
}

async function queryIndex(pk: string, skPrefix?: string) {
  const res = await ddb.send(
    new QueryCommand({
      TableName: env.table,
      IndexName: 'GSI1',
      KeyConditionExpression: skPrefix ? 'GSI1PK = :pk AND begins_with(GSI1SK, :sk)' : 'GSI1PK = :pk',
      ExpressionAttributeValues: skPrefix ? { ':pk': pk, ':sk': skPrefix } : { ':pk': pk },
    }),
  );
  return res.Items ?? [];
}
