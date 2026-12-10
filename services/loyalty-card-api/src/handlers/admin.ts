import { parseLoyaltyCardStyle, parseStampStyle, StyleError } from '@ug-platform/contracts';
import { CognitoIdentityProviderClient, ListUsersCommand } from '@aws-sdk/client-cognito-identity-provider';
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DeleteCommand, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { pendingPrizeToDrop, planClaim, planUnstamp } from '../claim.js';
import { appUrl, ddb, env, publish, tokenKey } from '../aws.js';
import { fail, groups, json, ORGANIZERS_GROUP, parseBody, type ApiEvent, type ApiResult } from '../http.js';
import { keys, newEventId, validWindow, type EventItem, type LoyaltyCardItem } from '../keys.js';
import { signToken } from '../tokens.js';

/**
 * Organiser API. API Gateway checks the JWT; this Lambda also checks that the
 * user is in the Cognito group "organizers".
 *
 *   GET  /admin/loyalty-cards
 *   POST /admin/loyalty-cards                    { id, name, year, kind, slots?, prizes?, cardStyle?, stampStyle? }
 *   GET  /admin/loyalty-cards/{id}/events
 *   POST /admin/loyalty-cards/{id}/events        { name, kind, date, id?, windowStart?, windowEnd? }
 *   POST /admin/events/{id}/window           { open: boolean }  open by hand, or close (also ends its schedule)
 *   GET  /admin/loyalty-cards/{id}/join-link     URL for the join QR (expires)
 *   GET  /admin/events/{id}/tag-link         URL to write on the NFC tags
 *   GET  /admin/loyalty-cards/{id}/prizes        pending prizes, with names
 *   POST /admin/prizes/deliver               { userId, loyaltyCardId, slot }
 *   GET  /admin/loyalty-cards/{id}/members       members who joined, with their total
 *   POST /admin/loyalty-cards/{id}/members       { userId, userEmail? } give the loyalty card (no QR needed)
 *   DELETE /admin/loyalty-cards/{id}/members/{userId}             take it away, with its stamps and prizes
 *   GET  /admin/users?q=<email or username start>  registered members, to give them a loyalty card
 *   GET  /admin/loyalty-cards/{id}/members/{userId}               their stamps and prizes
 *   POST /admin/loyalty-cards/{id}/members/{userId}/stamps        { eventId?, eventName?, claimedAt? } give a stamp
 *   POST /admin/loyalty-cards/{id}/members/{userId}/stamps/{eventId}   { claimedAt } change its date
 *   DELETE /admin/loyalty-cards/{id}/members/{userId}/stamps/{eventId} take it away
 */
export async function handler(event: ApiEvent): Promise<ApiResult> {
  if (!groups(event).includes(ORGANIZERS_GROUP)) return fail(403, 'organizers-only');
  const id = event.pathParameters?.id ?? '';
  const memberId = event.pathParameters?.userId ?? '';
  const stampEvent = event.pathParameters?.eventId ?? '';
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
      case 'GET /admin/loyalty-cards/{id}/members':
        return await listMembers(id);
      case 'POST /admin/loyalty-cards/{id}/members':
        return await addMember(id, event);
      case 'DELETE /admin/loyalty-cards/{id}/members/{userId}':
        return await removeMember(id, memberId);
      case 'GET /admin/users':
        return await findUsers(event.queryStringParameters?.q ?? '');
      case 'GET /admin/loyalty-cards/{id}/members/{userId}':
        return await getMember(id, memberId);
      case 'POST /admin/loyalty-cards/{id}/members/{userId}/stamps':
        return await giveStamp(id, memberId, event);
      case 'POST /admin/loyalty-cards/{id}/members/{userId}/stamps/{eventId}':
        return await setStampDate(id, memberId, stampEvent, event);
      case 'DELETE /admin/loyalty-cards/{id}/members/{userId}/stamps/{eventId}':
        return await takeStamp(id, memberId, stampEvent);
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
  if (!b?.name?.trim() || !b.date || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return fail(400, 'invalid-event');
  if (b.id !== undefined && !ID.test(b.id)) return fail(400, 'invalid-event-id');
  if (!validWindow(b.windowStart, b.windowEnd)) return fail(400, 'invalid-window');
  const item: EventItem = {
    // Generated when not given, so organisers never have to invent one.
    id: b.id ?? newEventId(b.name, b.date),
    loyaltyCardId,
    name: b.name.trim(),
    kind: b.kind === 'activity' ? 'activity' : 'attendance',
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
      // Closing also drops the schedule, so a closed event stays closed.
      UpdateExpression: b.open ? 'SET #open = :open' : 'SET #open = :open REMOVE windowStart, windowEnd',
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

// ---------------------------------------------------------------- members and their stamps

async function listMembers(loyaltyCardId: string): Promise<ApiResult> {
  const enrollments = await queryIndexAll(`LOYALTY_CARD#${loyaltyCardId}`, 'USER#');
  const members = enrollments
    .filter((e) => e.type === 'enrollment')
    .map((e) => ({
      userId: String(e.PK).slice('USER#'.length),
      userEmail: e.userEmail as string | undefined,
      username: e.username as string | undefined,
      total: Number(e.total ?? 0),
      joinedAt: e.joinedAt as string | undefined,
    }));
  return json(200, { members });
}

const cognito = new CognitoIdentityProviderClient({});

/** Registered members whose email or username starts with q (Cognito ListUsers, at most 20 each). */
async function findUsers(q: string): Promise<ApiResult> {
  const query = q.trim().toLowerCase().replace(/["\\]/g, '');
  if (query.length < 2) return json(200, { users: [] });
  const filters = query.includes('@') ? ['email'] : ['email', 'username'];
  const found = await Promise.all(
    filters.map((f) =>
      cognito.send(new ListUsersCommand({ UserPoolId: env.userPoolId, Filter: `${f} ^= "${query}"`, Limit: 20 })),
    ),
  );
  const byId = new Map<string, { userId: string; userEmail?: string; username?: string }>();
  for (const u of found.flatMap((r) => r.Users ?? [])) {
    const attr = (name: string) => u.Attributes?.find((a) => a.Name === name)?.Value;
    const sub = attr('sub');
    if (!sub) continue;
    // With username sign-in the Cognito username is the one the member chose; otherwise it is the sub.
    const username = attr('preferred_username') ?? (u.Username && u.Username !== sub ? u.Username : undefined);
    byId.set(sub, { userId: sub, userEmail: attr('email'), username });
  }
  return json(200, { users: [...byId.values()] });
}

/** Give a loyalty card to a registered member, as if they had scanned the join QR. */
async function addMember(loyaltyCardId: string, event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<{ userId?: string; userEmail?: string }>(event);
  if (!b?.userId || !/^[0-9a-zA-Z-]{8,64}$/.test(b.userId)) return fail(400, 'invalid-member');
  const loyaltyCard = await ddb.send(new GetCommand({ TableName: env.table, Key: keys.loyaltyCard(loyaltyCardId) }));
  if (!loyaltyCard.Item) return fail(404, 'loyalty-card-not-found');
  const now = new Date().toISOString();
  await ddb.send(
    new PutCommand({
      TableName: env.table,
      Item: {
        ...keys.enrollment(b.userId, loyaltyCardId),
        ...keys.enrollmentIndex(loyaltyCardId, b.userId),
        type: 'enrollment',
        loyaltyCardId,
        userEmail: b.userEmail,
        total: 0,
        joinedAt: now,
        byOrganizer: true,
      },
      ConditionExpression: 'attribute_not_exists(PK)',
    }),
  );
  await publish('Loyalty Card Joined', { groupId: env.groupId, loyaltyCardId, userId: b.userId, at: now });
  return json(201, { userId: b.userId, joined: true });
}

/** Take a loyalty card away from a member: the enrollment, its stamps and its prizes. */
async function removeMember(loyaltyCardId: string, userId: string): Promise<ApiResult> {
  const res = await ddb.send(
    new QueryCommand({
      TableName: env.table,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': keys.user(userId) },
    }),
  );
  const items = (res.Items ?? []).filter(
    (i) => i.loyaltyCardId === loyaltyCardId && ['enrollment', 'stamp', 'prize'].includes(i.type),
  );
  if (!items.some((i) => i.type === 'enrollment')) return fail(404, 'member-not-found');
  for (let i = 0; i < items.length; i += 25) {
    const batch = items.slice(i, i + 25).map((it) => ({ DeleteRequest: { Key: { PK: it.PK, SK: it.SK } } }));
    await ddb.send(new BatchWriteCommand({ RequestItems: { [env.table]: batch } }));
  }
  return json(200, { removed: items.length });
}

async function memberItems(loyaltyCardId: string, userId: string) {
  const res = await ddb.send(
    new QueryCommand({
      TableName: env.table,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': keys.user(userId) },
    }),
  );
  const items = res.Items ?? [];
  return {
    enrollment: items.find((i) => i.type === 'enrollment' && i.loyaltyCardId === loyaltyCardId),
    stamps: items
      .filter((i) => i.type === 'stamp' && i.loyaltyCardId === loyaltyCardId)
      .map((s) => ({ eventId: s.eventId as string, eventName: s.eventName as string, claimedAt: s.claimedAt as string, byOrganizer: !!s.byOrganizer }))
      .sort((a, b) => a.claimedAt.localeCompare(b.claimedAt)),
    prizes: items
      .filter((i) => i.type === 'prize' && i.loyaltyCardId === loyaltyCardId)
      .map((p) => ({ slot: p.slot as number, status: p.status as string })),
  };
}

async function getMember(loyaltyCardId: string, userId: string): Promise<ApiResult> {
  const m = await memberItems(loyaltyCardId, userId);
  if (!m.enrollment) return fail(404, 'member-not-found');
  return json(200, { total: Number(m.enrollment.total ?? 0), stamps: m.stamps, prizes: m.prizes });
}

const validDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** An organiser gives a stamp by hand: for one of the loyalty card's events, or a one-off ("manual"). */
async function giveStamp(loyaltyCardId: string, userId: string, event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<{ eventId?: string; eventName?: string; claimedAt?: string }>(event) ?? {};
  const loyaltyCard = (await ddb.send(new GetCommand({ TableName: env.table, Key: keys.loyaltyCard(loyaltyCardId) })))
    .Item as LoyaltyCardItem | undefined;
  if (!loyaltyCard) return fail(404, 'loyalty-card-not-found');
  let eventId: string;
  let eventName: string;
  if (b.eventId) {
    const ev = (await ddb.send(new GetCommand({ TableName: env.table, Key: keys.event(b.eventId) }))).Item as EventItem | undefined;
    if (!ev || ev.loyaltyCardId !== loyaltyCardId) return fail(404, 'event-not-found');
    eventId = ev.id;
    eventName = ev.name;
  } else {
    if (!b.eventName?.trim()) return fail(400, 'invalid-stamp');
    eventId = `manual-${Date.now().toString(36)}`;
    eventName = b.eventName.trim().slice(0, 80);
  }
  if (b.claimedAt !== undefined && !validDate(b.claimedAt)) return fail(400, 'invalid-date');
  const claimedAt = b.claimedAt ? new Date(b.claimedAt).toISOString() : new Date().toISOString();
  const prizeSlots = Object.keys(loyaltyCard.prizes ?? {}).map(Number);

  for (let attempt = 0; attempt < 3; attempt++) {
    const enrollment = (
      await ddb.send(new GetCommand({ TableName: env.table, Key: keys.enrollment(userId, loyaltyCardId), ConsistentRead: true }))
    ).Item;
    if (!enrollment) return fail(404, 'member-not-found');
    const total = Number(enrollment.total ?? 0);
    if (total >= loyaltyCard.slots) return fail(409, 'loyalty-card-full');
    const plan = planClaim({
      table: env.table,
      userId,
      userEmail: enrollment.userEmail,
      loyaltyCardId,
      eventId,
      eventName,
      currentTotal: total,
      prizeSlots,
      now: claimedAt,
    });
    // Mark it so it can be told apart from one claimed with NFC.
    plan.transaction.TransactItems![0]!.Put!.Item!.byOrganizer = true;
    try {
      await ddb.send(new TransactWriteCommand(plan.transaction));
      const base = { groupId: env.groupId, loyaltyCardId, userId, at: new Date().toISOString() };
      await publish('Stamp Claimed', { ...base, eventId, total: plan.newTotal });
      if (plan.prizeSlot !== undefined) await publish('Prize Earned', { ...base, slot: plan.prizeSlot });
      return json(201, { eventId, total: plan.newTotal, prize: plan.prizeSlot !== undefined });
    } catch (err) {
      if (!(err instanceof TransactionCanceledException)) throw err;
      const [stampReason, enrollmentReason] = err.CancellationReasons ?? [];
      if (stampReason?.Code === 'ConditionalCheckFailed') return fail(409, 'already-claimed');
      if (enrollmentReason?.Code === 'ConditionalCheckFailed') continue;
      throw err;
    }
  }
  return fail(409, 'try-again');
}

async function setStampDate(loyaltyCardId: string, userId: string, eventId: string, event: ApiEvent): Promise<ApiResult> {
  const b = parseBody<{ claimedAt?: string }>(event);
  if (!validDate(b?.claimedAt)) return fail(400, 'invalid-date');
  const claimedAt = new Date(b.claimedAt).toISOString();
  await ddb.send(
    new UpdateCommand({
      TableName: env.table,
      Key: keys.stamp(userId, loyaltyCardId, eventId),
      UpdateExpression: 'SET claimedAt = :d, editedAt = :now',
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeValues: { ':d': claimedAt, ':now': new Date().toISOString() },
    }),
  );
  return json(200, { eventId, claimedAt });
}

async function takeStamp(loyaltyCardId: string, userId: string, eventId: string): Promise<ApiResult> {
  const loyaltyCard = (await ddb.send(new GetCommand({ TableName: env.table, Key: keys.loyaltyCard(loyaltyCardId) })))
    .Item as LoyaltyCardItem | undefined;
  const prizeSlots = Object.keys(loyaltyCard?.prizes ?? {}).map(Number);
  for (let attempt = 0; attempt < 3; attempt++) {
    const enrollment = (
      await ddb.send(new GetCommand({ TableName: env.table, Key: keys.enrollment(userId, loyaltyCardId), ConsistentRead: true }))
    ).Item;
    if (!enrollment) return fail(404, 'member-not-found');
    const total = Number(enrollment.total ?? 0);
    const plan = planUnstamp({ table: env.table, userId, loyaltyCardId, eventId, currentTotal: total, now: new Date().toISOString() });
    try {
      await ddb.send(new TransactWriteCommand(plan.transaction));
    } catch (err) {
      if (!(err instanceof TransactionCanceledException)) throw err;
      const [stampReason, enrollmentReason] = err.CancellationReasons ?? [];
      if (stampReason?.Code === 'ConditionalCheckFailed') return fail(404, 'stamp-not-found');
      if (enrollmentReason?.Code === 'ConditionalCheckFailed') continue;
      throw err;
    }
    // The slot that is now empty no longer earns its prize, unless it was already handed over.
    const slot = pendingPrizeToDrop(total, prizeSlots);
    if (slot !== undefined) {
      await ddb
        .send(
          new DeleteCommand({
            TableName: env.table,
            Key: keys.prize(userId, loyaltyCardId, slot),
            ConditionExpression: '#s = :p',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: { ':p': 'pending' },
          }),
        )
        .catch((e: Error) => {
          if (e.name !== 'ConditionalCheckFailedException') throw e;
        });
    }
    return json(200, { total: plan.newTotal });
  }
  return fail(409, 'try-again');
}

async function queryIndexAll(pk: string, skPrefix: string) {
  const out: Record<string, any>[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const res = await ddb.send(
      new QueryCommand({
        TableName: env.table,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :sk)',
        ExpressionAttributeValues: { ':pk': pk, ':sk': skPrefix },
        ExclusiveStartKey,
      }),
    );
    out.push(...(res.Items ?? []));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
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
