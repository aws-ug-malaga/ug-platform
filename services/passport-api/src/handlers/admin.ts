import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { appUrl, ddb, env, publish, tokenKey } from '../aws.js';
import { fail, groups, json, ORGANIZERS_GROUP, parseBody, type ApiEvent, type ApiResult } from '../http.js';
import { keys, type EventItem, type PassportItem } from '../keys.js';
import { signToken } from '../tokens.js';

/**
 * Organiser API. API Gateway checks the JWT; this Lambda also checks that the
 * user is in the Cognito group "organizers".
 *
 *   GET  /admin/passports
 *   POST /admin/passports                    { id, name, year, kind, slots?, prizes? }
 *   GET  /admin/passports/{id}/events
 *   POST /admin/passports/{id}/events        { id, name, kind, date, windowStart?, windowEnd? }
 *   POST /admin/events/{id}/window           { open: boolean }
 *   GET  /admin/passports/{id}/join-link     URL for the join QR (expires)
 *   GET  /admin/events/{id}/tag-link         URL to write on the NFC tags
 *   GET  /admin/passports/{id}/prizes        pending prizes, with names
 *   POST /admin/prizes/deliver               { userId, passportId, slot }
 */
export async function handler(event: ApiEvent): Promise<ApiResult> {
  if (!groups(event).includes(ORGANIZERS_GROUP)) return fail(403, 'organizers-only');
  const id = event.pathParameters?.id ?? '';
  try {
    switch (event.routeKey) {
      case 'GET /admin/passports':
        return json(200, { passports: await queryIndex('PASSPORTS') });
      case 'POST /admin/passports':
        return await createPassport(event);
      case 'GET /admin/passports/{id}/events':
        return json(200, { events: await queryIndex(`PASSPORT#${id}`, 'EVENT#') });
      case 'POST /admin/passports/{id}/events':
        return await createEvent(id, event);
      case 'POST /admin/events/{id}/window':
        return await setWindow(id, event);
      case 'GET /admin/passports/{id}/join-link':
        return await joinLink(id);
      case 'GET /admin/events/{id}/tag-link':
        return await tagLink(id);
      case 'GET /admin/passports/{id}/prizes':
        return json(200, { prizes: await queryIndex(`PRIZES#${id}`, 'pending#') });
      case 'POST /admin/prizes/deliver':
        return await deliverPrize(event);
      default:
        return fail(404, 'not-found');
    }
  } catch (err) {
    if ((err as Error).name === 'ConditionalCheckFailedException') return fail(409, 'conflict');
    console.error(JSON.stringify({ route: event.routeKey, error: String(err) }));
    return fail(500, 'internal');
  }
}

const ID = /^[a-z0-9-]{2,40}$/;

async function createPassport(event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<Partial<PassportItem>>(event);
  if (!b?.id || !ID.test(b.id) || !b.name || !b.year) return fail(400, 'invalid-passport');
  const slots = b.slots ?? env.defaultSlots;
  // Default prizes come from group.json as slot numbers only; organisers name them here.
  const prizes = b.prizes ?? Object.fromEntries(env.defaultPrizeSlots.map((s) => [String(s), 'Prize']));
  const item: PassportItem = {
    id: b.id,
    name: b.name,
    year: b.year,
    kind: b.kind ?? 'annual',
    slots,
    prizes,
    stampImage: b.stampImage,
    coverImage: b.coverImage,
    interiorImage: b.interiorImage,
    active: true,
  };
  await ddb.send(
    new PutCommand({
      TableName: env.table,
      Item: { ...keys.passport(item.id), ...keys.passportIndex(item.year, item.id), type: 'passport', ...item },
      ConditionExpression: 'attribute_not_exists(PK)',
    }),
  );
  return json(201, item);
}

async function createEvent(passportId: string, event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<Partial<EventItem>>(event);
  if (!b?.id || !ID.test(b.id) || !b.name || !b.date) return fail(400, 'invalid-event');
  const item: EventItem = {
    id: b.id,
    passportId,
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
      Item: { ...keys.event(item.id), ...keys.eventIndex(passportId, item.date), type: 'event', ...item },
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

async function joinLink(passportId: string): Promise<ApiResult> {
  const exp = Math.floor(Date.now() / 1000) + env.joinLinkDays * 86400;
  const token = signToken({ k: 'join', id: passportId, exp }, await tokenKey());
  const url = `${await appUrl()}/join?p=${encodeURIComponent(passportId)}&t=${token}`;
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
  const b = parseBody<{ userId?: string; passportId?: string; slot?: number }>(event);
  if (!b?.userId || !b.passportId || !b.slot) return fail(400, 'invalid-prize');
  const now = new Date().toISOString();
  await ddb.send(
    new UpdateCommand({
      TableName: env.table,
      Key: keys.prize(b.userId, b.passportId, b.slot),
      UpdateExpression: 'SET #status = :d, GSI1SK = :sk, deliveredAt = :now',
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':d': 'delivered', ':sk': `delivered#${now}`, ':now': now },
    }),
  );
  await publish('Prize Delivered', { groupId: env.groupId, passportId: b.passportId, userId: b.userId, slot: b.slot, at: now });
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
