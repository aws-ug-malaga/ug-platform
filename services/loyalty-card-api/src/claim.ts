import type { TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { keys } from './keys.js';

export interface ClaimInput {
  table: string;
  userId: string;
  /** Shown to organisers in the pending prizes list */
  userEmail?: string;
  loyaltyCardId: string;
  eventId: string;
  eventName: string;
  /** Total read from the enrollment just before the transaction (optimistic lock) */
  currentTotal: number;
  /** Slots that unlock a prize, e.g. [4, 7] */
  prizeSlots: number[];
  now: string;
}

export interface ClaimPlan {
  transaction: TransactWriteCommandInput;
  newTotal: number;
  /** Slot number when this stamp unlocks a prize. Only the slot, never the prize name. */
  prizeSlot?: number;
}

/**
 * Builds the single DynamoDB transaction that claims a stamp:
 *  1. Put the stamp, only if the member does not have it yet (one per event).
 *  2. Increment the enrollment total, only if the enrollment exists and the
 *     total is still what we read (so two taps cannot both win).
 *  3. If the new total lands on a prize slot, create a pending prize.
 */
export function planClaim(i: ClaimInput): ClaimPlan {
  const newTotal = i.currentTotal + 1;
  const prizeSlot = i.prizeSlots.includes(newTotal) ? newTotal : undefined;

  const items: NonNullable<TransactWriteCommandInput['TransactItems']> = [
    {
      Put: {
        TableName: i.table,
        Item: {
          ...keys.stamp(i.userId, i.loyaltyCardId, i.eventId),
          ...keys.stampIndex(i.eventId, i.userId),
          type: 'stamp',
          loyaltyCardId: i.loyaltyCardId,
          eventId: i.eventId,
          eventName: i.eventName,
          claimedAt: i.now,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    },
    {
      Update: {
        TableName: i.table,
        Key: keys.enrollment(i.userId, i.loyaltyCardId),
        UpdateExpression: 'SET #total = :new, updatedAt = :now',
        ConditionExpression: 'attribute_exists(PK) AND #total = :current',
        ExpressionAttributeNames: { '#total': 'total' },
        ExpressionAttributeValues: { ':new': newTotal, ':current': i.currentTotal, ':now': i.now },
      },
    },
  ];

  if (prizeSlot !== undefined) {
    items.push({
      Put: {
        TableName: i.table,
        Item: {
          ...keys.prize(i.userId, i.loyaltyCardId, prizeSlot),
          ...keys.prizeIndex(i.loyaltyCardId, 'pending', i.now),
          type: 'prize',
          userId: i.userId,
          userEmail: i.userEmail,
          loyaltyCardId: i.loyaltyCardId,
          slot: prizeSlot,
          status: 'pending',
          unlockedAt: i.now,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    });
  }

  return { transaction: { TransactItems: items }, newTotal, prizeSlot };
}

export interface UnstampInput {
  table: string;
  userId: string;
  loyaltyCardId: string;
  eventId: string;
  /** Total read from the enrollment just before the transaction (optimistic lock) */
  currentTotal: number;
  now: string;
}

/**
 * Builds the transaction that takes a stamp away (organisers only):
 *  1. Delete the stamp, only if the member has it.
 *  2. Decrement the enrollment total, only if it is still what we read.
 * A pending prize on the slot that is now empty is removed separately
 * (only if not delivered yet): see pendingPrizeToDrop.
 */
export function planUnstamp(i: UnstampInput): { transaction: TransactWriteCommandInput; newTotal: number } {
  const newTotal = Math.max(0, i.currentTotal - 1);
  return {
    newTotal,
    transaction: {
      TransactItems: [
        {
          Delete: {
            TableName: i.table,
            Key: keys.stamp(i.userId, i.loyaltyCardId, i.eventId),
            ConditionExpression: 'attribute_exists(PK)',
          },
        },
        {
          Update: {
            TableName: i.table,
            Key: keys.enrollment(i.userId, i.loyaltyCardId),
            UpdateExpression: 'SET #total = :new, updatedAt = :now',
            ConditionExpression: 'attribute_exists(PK) AND #total = :current',
            ExpressionAttributeNames: { '#total': 'total' },
            ExpressionAttributeValues: { ':new': newTotal, ':current': i.currentTotal, ':now': i.now },
          },
        },
      ],
    },
  };
}

/** The prize slot a member loses when their total drops from `currentTotal`, if any. */
export function pendingPrizeToDrop(currentTotal: number, prizeSlots: number[]): number | undefined {
  return prizeSlots.includes(currentTotal) ? currentTotal : undefined;
}
