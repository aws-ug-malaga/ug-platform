import { config, loyaltyCardLook } from '@ug-platform/web-common';
import { LoyaltyCardShelf, type MyLoyaltyCard } from './Home';
// A special loyalty card with its own style, made with the loyalty-card-art skill:
//   art.py css groups/malaga/art.json --year 2027 --id community-day --year-color B \
//     --set coverSubtitle="COMMUNITY DAY" --set slots=10 --set "prizeSlots=[4]"   (10 slots, one prize)
import cdStamp from '@ug-platform/web-common/demo/espeto_2027_community-day.css?raw';
import cdCard from '@ug-platform/web-common/demo/cartilla_community-day_2027.css?raw';

/** Fake data to try the 3D loyalty card locally: npm run dev -w app, then /demo. Dev builds only. */
const loyaltyCards: MyLoyaltyCard[] = [
  {
    id: 'espetos-2027',
    name: 'Espetos 2027',
    year: 2027,
    slots: 7,
    prizeSlots: [4, 7],
    total: 5,
    stamps: [
      { eventId: 'e1', eventName: 'Meetup enero', claimedAt: '2027-01-20T19:00:00Z' },
      { eventId: 'e2', eventName: 'Meetup febrero', claimedAt: '2027-02-17T19:00:00Z' },
      { eventId: 'e3', eventName: 'Taller de CDK', claimedAt: '2027-03-10T18:00:00Z' },
      { eventId: 'e4', eventName: 'Meetup marzo', claimedAt: '2027-03-24T19:00:00Z' },
      { eventId: 'e5', eventName: 'Meetup abril', claimedAt: '2027-04-21T19:00:00Z' },
    ],
    prizes: [{ slot: 4, status: 'pending' }],
  },
  {
    id: 'community-day-2027',
    name: 'Community Day 2027',
    cardStyle: cdCard,
    stampStyle: cdStamp,
    year: 2027,
    slots: 10,
    prizeSlots: [4],
    total: 5,
    stamps: [
      { eventId: 'cd1', eventName: 'Keynote', claimedAt: '2027-06-05T09:00:00Z' },
      { eventId: 'cd2', eventName: 'Workshop', claimedAt: '2027-06-05T12:00:00Z' },
      { eventId: 'cd3', eventName: 'Charla serverless', claimedAt: '2027-06-05T13:00:00Z' },
      { eventId: 'cd4', eventName: 'Charla IA', claimedAt: '2027-06-05T16:00:00Z' },
      { eventId: 'cd5', eventName: 'Cierre', claimedAt: '2027-06-05T18:00:00Z' },
    ],
    prizes: [{ slot: 4, status: 'pending' }],
  },
  {
    id: 'espetos-2026',
    name: 'Espetos 2026',
    year: 2026,
    slots: 7,
    prizeSlots: [4, 7],
    total: 7,
    stamps: Array.from({ length: 7 }, (_, i) => ({
      eventId: `old${i}`,
      eventName: `Meetup ${i + 1}`,
      claimedAt: `2026-0${i + 1}-15T19:00:00Z`,
    })),
    prizes: [
      { slot: 4, status: 'delivered' },
      { slot: 7, status: 'delivered' },
    ],
  },
];

export function Demo() {
  // Use this group's slots and prizes so the demo matches its printed layout.
  const { group } = config();
  const list = loyaltyCards.map((p) => {
    // A loyalty card with its own style brings its own slots.
    const own = loyaltyCardLook(p, group.theme);
    const slots = own.slots ?? group.loyaltyCard.slots;
    const prizeSlots = own.prizeSlots ?? group.loyaltyCard.prizeSlots;
    const stamps = p.stamps.slice(0, slots);
    // Prizes this demo member has unlocked: the last one is still pending, older ones delivered.
    const won = prizeSlots.filter((s) => s <= stamps.length);
    const prizes = won.map((slot, i) => ({
      slot,
      status: (i === won.length - 1 && p.prizes.some((x) => x.status === 'pending') ? 'pending' : 'delivered') as
        | 'pending'
        | 'delivered',
    }));
    return { ...p, slots, prizeSlots, total: stamps.length, stamps, prizes };
  });
  return (
    <>
      <p className="app-demo">Demo</p>
      <LoyaltyCardShelf loyaltyCards={list} />
    </>
  );
}
