import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, GetCommand, PutCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { planClaim } from '../claim.js';
import { ddb, env, publish, tokenKey } from '../aws.js';
import { fail, json, parseBody, userEmail, userId, type ApiEvent, type ApiResult } from '../http.js';
import { isWindowOpen, keys, type EventItem, type PassportItem } from '../keys.js';
import { verifyToken } from '../tokens.js';

/**
 * Member API. Every route needs a valid Cognito JWT (checked by API Gateway).
 *
 *   GET    /me                      my passports, stamps and prizes (all years)
 *   DELETE /me                      delete all my data (GDPR)
 *   POST   /passports/{id}/join     { token }           join a passport with its QR
 *   POST   /stamps/claim            { eventId, token }  claim a stamp with an NFC tag
 */
export async function handler(event: ApiEvent): Promise<ApiResult> {
  const route = event.routeKey;
  try {
    if (route === 'GET /me') return await getMe(userId(event));
    if (route === 'DELETE /me') return await deleteMe(userId(event));
    if (route === 'POST /passports/{id}/join') return await join(event);
    if (route === 'POST /stamps/claim') return await claim(event);
    return fail(404, 'not-found');
  } catch (err) {
    console.error(JSON.stringify({ route, error: String(err) }));
    return fail(500, 'internal');
  }
}

async function getMe(user: string): Promise<ApiResult> {
  const items = await queryAll(keys.user(user));
  const enrollments = items.filter((i) => i.type === 'enrollment');
  const passports = await Promise.all(
    enrollments.map(async (e) => {
      const p = (await ddb.send(new GetCommand({ TableName: env.table, Key: keys.passport(e.passportId) })))
        .Item as PassportItem | undefined;
      return {
        id: e.passportId,
        name: p?.name,
        year: p?.year,
        kind: p?.kind,
        slots: p?.slots,
        stampImage: p?.stampImage,
        coverImage: p?.coverImage,
        interiorImage: p?.interiorImage,
        // Only WHERE the prizes are, never WHAT they are.
        prizeSlots: Object.keys(p?.prizes ?? {}).map(Number),
        total: e.total,
        stamps: items
          .filter((i) => i.type === 'stamp' && i.passportId === e.passportId)
          .map((s) => ({ eventId: s.eventId, eventName: s.eventName, claimedAt: s.claimedAt })),
        prizes: items
          .filter((i) => i.type === 'prize' && i.passportId === e.passportId)
          .map((pr) => ({ slot: pr.slot, status: pr.status })),
      };
    }),
  );
  return json(200, { passports });
}

async function deleteMe(user: string): Promise<ApiResult> {
  const items = await queryAll(keys.user(user));
  for (let i = 0; i < items.length; i += 25) {
    const batch = items.slice(i, i + 25).map((it) => ({ DeleteRequest: { Key: { PK: it.PK, SK: it.SK } } }));
    await ddb.send(new BatchWriteCommand({ RequestItems: { [env.table]: batch } }));
  }
  // The app then calls Amplify deleteUser() to remove the Cognito account.
  return json(200, { deleted: items.length });
}

async function join(event: ApiEvent): Promise<ApiResult> {
  const user = userId(event);
  const passportId = event.pathParameters?.id ?? '';
  const body = parseBody<{ token?: string }>(event);
  if (!body?.token) return fail(400, 'missing-token');

  const check = verifyToken(body.token, await tokenKey(), { kind: 'join', id: passportId });
  if (!check.ok) return fail(403, check.reason === 'expired' ? 'join-link-expired' : 'invalid-token');

  const passport = (await ddb.send(new GetCommand({ TableName: env.table, Key: keys.passport(passportId) })))
    .Item as PassportItem | undefined;
  if (!passport?.active) return fail(404, 'passport-not-active');

  const now = new Date().toISOString();
  try {
    await ddb.send(
      new PutCommand({
        TableName: env.table,
        Item: {
          ...keys.enrollment(user, passportId),
          ...keys.enrollmentIndex(passportId, user),
          type: 'enrollment',
          passportId,
          userEmail: userEmail(event),
          total: 0,
          joinedAt: now,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
    await publish('Passport Joined', { groupId: env.groupId, passportId, userId: user, at: now });
  } catch (err) {
    // Already joined: joining twice is fine.
    if ((err as Error).name !== 'ConditionalCheckFailedException') throw err;
  }
  return json(200, { passportId, joined: true });
}

async function claim(event: ApiEvent): Promise<ApiResult> {
  const user = userId(event);
  const body = parseBody<{ eventId?: string; token?: string }>(event);
  if (!body?.eventId || !body.token) return fail(400, 'missing-token');

  // 1. Valid signature
  const check = verifyToken(body.token, await tokenKey(), { kind: 'stamp', id: body.eventId });
  if (!check.ok) return fail(403, 'invalid-token');

  // 2. Window open now
  const ev = (await ddb.send(new GetCommand({ TableName: env.table, Key: keys.event(body.eventId) })))
    .Item as EventItem | undefined;
  if (!ev) return fail(404, 'event-not-found');
  if (!isWindowOpen(ev, new Date())) return fail(403, 'window-closed');

  const passport = (await ddb.send(new GetCommand({ TableName: env.table, Key: keys.passport(ev.passportId) })))
    .Item as PassportItem | undefined;
  const prizeSlots = Object.keys(passport?.prizes ?? {}).map(Number);

  // 3 + 4. Enrolled, and no stamp for this event yet: enforced atomically by the transaction.
  for (let attempt = 0; attempt < 3; attempt++) {
    const enrollment = (
      await ddb.send(
        new GetCommand({ TableName: env.table, Key: keys.enrollment(user, ev.passportId), ConsistentRead: true }),
      )
    ).Item;
    if (!enrollment) return fail(403, 'join-first');

    const plan = planClaim({
      table: env.table,
      userId: user,
      userEmail: userEmail(event),
      passportId: ev.passportId,
      eventId: ev.id,
      eventName: ev.name,
      currentTotal: Number(enrollment.total ?? 0),
      prizeSlots,
      now: new Date().toISOString(),
    });

    try {
      await ddb.send(new TransactWriteCommand(plan.transaction));
      const at = new Date().toISOString();
      const base = { groupId: env.groupId, passportId: ev.passportId, userId: user, at };
      await publish('Stamp Claimed', { ...base, eventId: ev.id, total: plan.newTotal });
      if (plan.prizeSlot !== undefined) await publish('Prize Earned', { ...base, slot: plan.prizeSlot });
      return json(200, { total: plan.newTotal, prize: plan.prizeSlot !== undefined });
    } catch (err) {
      if (!(err instanceof TransactionCanceledException)) throw err;
      const [stampReason, enrollmentReason] = err.CancellationReasons ?? [];
      if (stampReason?.Code === 'ConditionalCheckFailed') return fail(409, 'already-claimed');
      if (enrollmentReason?.Code === 'ConditionalCheckFailed') continue; // total changed, retry
      throw err;
    }
  }
  return fail(409, 'try-again');
}

async function queryAll(pk: string): Promise<Record<string, any>[]> {
  const out: Record<string, any>[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const res = await ddb.send(
      new QueryCommand({
        TableName: env.table,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': pk },
        ExclusiveStartKey,
      }),
    );
    out.push(...(res.Items ?? []));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}
