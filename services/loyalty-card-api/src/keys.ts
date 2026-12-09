/**
 * Single-table design. See docs/architecture.md for the full model.
 *
 * Everything a member owns hangs from USER#<sub>, so the app loads all their
 * loyalty cards, stamps and prizes, from every year, with one Query.
 */
export const keys = {
  loyaltyCard: (loyaltyCardId: string) => ({ PK: `LOYALTY_CARD#${loyaltyCardId}`, SK: 'META' }),
  loyaltyCardIndex: (year: number, loyaltyCardId: string) => ({ GSI1PK: 'LOYALTY_CARDS', GSI1SK: `${year}#${loyaltyCardId}` }),

  event: (eventId: string) => ({ PK: `EVENT#${eventId}`, SK: 'META' }),
  eventIndex: (loyaltyCardId: string, date: string) => ({ GSI1PK: `LOYALTY_CARD#${loyaltyCardId}`, GSI1SK: `EVENT#${date}` }),

  enrollment: (userId: string, loyaltyCardId: string) => ({ PK: `USER#${userId}`, SK: `LOYALTY_CARD#${loyaltyCardId}` }),
  enrollmentIndex: (loyaltyCardId: string, userId: string) => ({ GSI1PK: `LOYALTY_CARD#${loyaltyCardId}`, GSI1SK: `USER#${userId}` }),

  stamp: (userId: string, loyaltyCardId: string, eventId: string) => ({
    PK: `USER#${userId}`,
    SK: `STAMP#${loyaltyCardId}#${eventId}`,
  }),
  stampIndex: (eventId: string, userId: string) => ({ GSI1PK: `EVENT#${eventId}`, GSI1SK: `USER#${userId}` }),

  prize: (userId: string, loyaltyCardId: string, slot: number) => ({
    PK: `USER#${userId}`,
    SK: `PRIZE#${loyaltyCardId}#${String(slot).padStart(2, '0')}`,
  }),
  prizeIndex: (loyaltyCardId: string, status: PrizeStatus, date: string) => ({
    GSI1PK: `PRIZES#${loyaltyCardId}`,
    GSI1SK: `${status}#${date}`,
  }),

  user: (userId: string) => `USER#${userId}`,
};

export type PrizeStatus = 'pending' | 'delivered';

export interface LoyaltyCardItem {
  id: string;
  name: string;
  year: number;
  kind: 'annual' | 'special';
  slots: number;
  /** slot -> prize name. ADMIN ONLY: never return this to a member. */
  prizes: Record<string, string>;
  /**
   * Per-loyalty-card design, as the CSS files made by the loyalty-card-art skill
   * (see @ug-platform/contracts loyalty-card-style). Pictures are inside.
   */
  cardStyle?: string;
  stampStyle?: string;
  /** Older per-loyalty-card design: file names inside the group's assets/. Default: the group theme. */
  stampImage?: string;
  coverImage?: string;
  interiorImage?: string;
  active: boolean;
}

export interface EventItem {
  id: string;
  loyaltyCardId: string;
  name: string;
  kind: 'attendance' | 'activity';
  date: string;
  /** Manual switch from the admin panel */
  open: boolean;
  /** Optional scheduled window, ISO 8601 */
  windowStart?: string;
  windowEnd?: string;
}

export function isWindowOpen(event: EventItem, now: Date): boolean {
  if (event.open) return true;
  if (event.windowStart && event.windowEnd) {
    const t = now.getTime();
    return t >= Date.parse(event.windowStart) && t <= Date.parse(event.windowEnd);
  }
  return false;
}
