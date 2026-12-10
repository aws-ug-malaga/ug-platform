import { describe, expect, it } from 'vitest';
import { isWindowOpen, newEventId, validWindow, type EventItem } from '../src/keys.js';

describe('newEventId', () => {
  it('makes a readable id from the name and date', () => {
    expect(newEventId('Meetup de enero', '2027-01-20', 'k3f9')).toBe('meetup-de-enero-2027-01-20-k3f9');
  });
  it('drops accents and symbols, and fits the id rules', () => {
    const id = newEventId('¡Charla Ñandú & Café en Málaga, edición especial!', '2027-06-05');
    expect(id).toMatch(/^[a-z0-9-]{2,40}$/);
    expect(id.startsWith('charla-nandu-cafe-en-2027-06-05-')).toBe(true);
  });
  it('works with a name made only of symbols', () => {
    expect(newEventId('🎉', '2027-01-01', 'abcd')).toBe('event-2027-01-01-abcd');
  });
  it('gives two events with the same name different ids', () => {
    expect(newEventId('Meetup', '2027-01-01')).not.toBe(newEventId('Meetup', '2027-01-01'));
  });
});

describe('scheduled window', () => {
  const ev = (o: Partial<EventItem>): EventItem => ({
    id: 'e', loyaltyCardId: 'c', name: 'E', kind: 'attendance', date: '2027-01-20', open: false, ...o,
  });
  it('accepts no schedule or a full one, and refuses half or reversed ones', () => {
    expect(validWindow()).toBe(true);
    expect(validWindow('2027-01-20T18:00:00Z', '2027-01-20T22:00:00Z')).toBe(true);
    expect(validWindow('2027-01-20T18:00:00Z')).toBe(false);
    expect(validWindow('2027-01-20T22:00:00Z', '2027-01-20T18:00:00Z')).toBe(false);
    expect(validWindow('nope', '2027-01-20T18:00:00Z')).toBe(false);
  });
  it('opens on its own during the schedule, and by hand any time', () => {
    const s = ev({ windowStart: '2027-01-20T18:00:00Z', windowEnd: '2027-01-20T22:00:00Z' });
    expect(isWindowOpen(s, new Date('2027-01-20T19:00:00Z'))).toBe(true);
    expect(isWindowOpen(s, new Date('2027-01-20T23:00:00Z'))).toBe(false);
    expect(isWindowOpen(ev({ open: true }), new Date())).toBe(true);
  });
});
