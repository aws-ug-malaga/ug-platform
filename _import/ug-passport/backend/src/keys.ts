/**
 * Single-table design. See docs/architecture.md for the full model.
 *
 * Everything a member owns hangs from USER#<sub>, so the app loads all their
 * passports, stamps and prizes, from every year, with one Query.
 */
export const keys = {
  passport: (passportId: string) => ({ PK: `PASSPORT#${passportId}`, SK: 'META' }),
  passportIndex: (year: number, passportId: string) => ({ GSI1PK: 'PASSPORTS', GSI1SK: `${year}#${passportId}` }),

  event: (eventId: string) => ({ PK: `EVENT#${eventId}`, SK: 'META' }),
  eventIndex: (passportId: string, date: string) => ({ GSI1PK: `PASSPORT#${passportId}`, GSI1SK: `EVENT#${date}` }),

  enrollment: (userId: string, passportId: string) => ({ PK: `USER#${userId}`, SK: `PASSPORT#${passportId}` }),
  enrollmentIndex: (passportId: string, userId: string) => ({ GSI1PK: `PASSPORT#${passportId}`, GSI1SK: `USER#${userId}` }),

  stamp: (userId: string, passportId: string, eventId: string) => ({
    PK: `USER#${userId}`,
    SK: `STAMP#${passportId}#${eventId}`,
  }),
  stampIndex: (eventId: string, userId: string) => ({ GSI1PK: `EVENT#${eventId}`, GSI1SK: `USER#${userId}` }),

  prize: (userId: string, passportId: string, slot: number) => ({
    PK: `USER#${userId}`,
    SK: `PRIZE#${passportId}#${String(slot).padStart(2, '0')}`,
  }),
  prizeIndex: (passportId: string, status: PrizeStatus, date: string) => ({
    GSI1PK: `PRIZES#${passportId}`,
    GSI1SK: `${status}#${date}`,
  }),

  user: (userId: string) => `USER#${userId}`,
};

export type PrizeStatus = 'pending' | 'delivered';

export interface PassportItem {
  id: string;
  name: string;
  year: number;
  kind: 'annual' | 'special';
  slots: number;
  /** slot -> prize name. ADMIN ONLY: never return this to a member. */
  prizes: Record<string, string>;
  stampImage?: string;
  /** Per-passport design, file names inside the group's assets/. Default: the group theme. */
  coverImage?: string;
  interiorImage?: string;
  active: boolean;
}

export interface EventItem {
  id: string;
  passportId: string;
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
