import { describe, expect, it } from 'vitest';
import { pendingPrizeToDrop, planClaim, planUnstamp } from '../src/claim.js';
import { isWindowOpen, type EventItem } from '../src/keys.js';

const base = {
  table: 'T',
  userId: 'u1',
  loyaltyCardId: 'p2027',
  eventId: 'e1',
  eventName: 'Meetup enero',
  prizeSlots: [4, 7],
  now: '2027-01-20T19:00:00.000Z',
};

describe('planClaim', () => {
  it('adds a stamp and increments the total with an optimistic lock', () => {
    const plan = planClaim({ ...base, currentTotal: 1 });
    expect(plan.newTotal).toBe(2);
    expect(plan.prizeSlot).toBeUndefined();
    const items = plan.transaction.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Put!.ConditionExpression).toBe('attribute_not_exists(PK)');
    expect(items[0]!.Put!.Item).toMatchObject({ PK: 'USER#u1', SK: 'STAMP#p2027#e1', GSI1PK: 'EVENT#e1' });
    expect(items[1]!.Update!.ConditionExpression).toContain('attribute_exists(PK)');
    expect(items[1]!.Update!.ExpressionAttributeValues).toMatchObject({ ':current': 1, ':new': 2 });
  });

  it('creates a pending prize when the new total hits a prize slot', () => {
    const plan = planClaim({ ...base, currentTotal: 3 });
    expect(plan.prizeSlot).toBe(4);
    const prize = plan.transaction.TransactItems![2]!.Put!.Item!;
    expect(prize).toMatchObject({ SK: 'PRIZE#p2027#04', status: 'pending', GSI1PK: 'PRIZES#p2027' });
    // The plan never knows the prize name: members only learn that there IS a prize.
    expect(JSON.stringify(plan)).not.toMatch(/camiseta|t-shirt|beer|cerveza/i);
  });
});

describe('isWindowOpen', () => {
  const ev: EventItem = { id: 'e1', loyaltyCardId: 'p', name: 'x', kind: 'attendance', date: '2027-01-20', open: false };
  it('is open when organisers open it by hand', () => {
    expect(isWindowOpen({ ...ev, open: true }, new Date())).toBe(true);
  });
  it('follows the scheduled window', () => {
    const w = { ...ev, windowStart: '2027-01-20T18:00:00Z', windowEnd: '2027-01-20T21:00:00Z' };
    expect(isWindowOpen(w, new Date('2027-01-20T19:00:00Z'))).toBe(true);
    expect(isWindowOpen(w, new Date('2027-01-21T19:00:00Z'))).toBe(false);
  });
  it('is closed by default', () => {
    expect(isWindowOpen(ev, new Date())).toBe(false);
  });
});

describe('prize owner', () => {
  it('stores the member email on the prize so organisers know who to give it to', () => {
    const plan = planClaim({ ...base, userEmail: 'ana@example.com', currentTotal: 6 });
    expect(plan.prizeSlot).toBe(7);
    expect(plan.transaction.TransactItems![2]!.Put!.Item).toMatchObject({ userEmail: 'ana@example.com' });
  });
});

describe('planUnstamp', () => {
  it('deletes the stamp and decrements the total with an optimistic lock', () => {
    const plan = planUnstamp({ table: 'T', userId: 'u1', loyaltyCardId: 'p2027', eventId: 'e1', currentTotal: 4, now: base.now });
    expect(plan.newTotal).toBe(3);
    const [del, upd] = plan.transaction.TransactItems!;
    expect(del!.Delete!.Key).toEqual({ PK: 'USER#u1', SK: 'STAMP#p2027#e1' });
    expect(del!.Delete!.ConditionExpression).toBe('attribute_exists(PK)');
    expect(upd!.Update!.ExpressionAttributeValues).toMatchObject({ ':current': 4, ':new': 3 });
  });

  it('drops the pending prize of the slot that is now empty', () => {
    expect(pendingPrizeToDrop(4, [4, 7])).toBe(4);
    expect(pendingPrizeToDrop(5, [4, 7])).toBeUndefined();
    expect(pendingPrizeToDrop(4, [4])).toBe(4);
  });
});
