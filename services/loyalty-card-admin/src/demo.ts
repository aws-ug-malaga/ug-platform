import cdCard from '@ug-platform/web-common/demo/cartilla_community-day_2027.css?raw';
import cdStamp from '@ug-platform/web-common/demo/espeto_2027_community-day.css?raw';

/**
 * A fake backend to try the panel locally: npm run dev -w services/loyalty-card-admin,
 * then /demo. Development builds only. Replaces fetch for the admin API with an
 * in-memory copy, so everything (create loyalty cards and events, open windows,
 * deliver prizes) works until you reload.
 */
export function installDemoBackend(): void {
  const cards: Record<string, unknown>[] = [
    { id: 'espetos-2027', name: 'Espetos 2027', year: 2027, kind: 'annual', slots: 7, prizes: { '4': 'Camiseta', '7': 'Vaso de cerveza' } },
    {
      id: 'community-day-2027',
      name: 'Community Day 2027',
      year: 2027,
      kind: 'special',
      slots: 10,
      prizes: { '4': 'Sudadera' },
      cardStyle: cdCard,
      stampStyle: cdStamp,
    },
  ];
  const events: Record<string, Record<string, unknown>[]> = {
    'espetos-2027': [
      { id: 'meetup-2027-01', name: 'Meetup de enero', date: '2027-01-20', kind: 'attendance', open: false },
      { id: 'meetup-2027-02', name: 'Meetup de febrero', date: '2027-02-17', kind: 'attendance', open: true },
      { id: 'taller-cdk', name: 'Taller de CDK', date: '2027-03-10', kind: 'activity', open: false },
    ],
    'community-day-2027': [{ id: 'cd-keynote', name: 'Keynote', date: '2027-06-05', kind: 'attendance', open: false }],
  };
  let prizes = [
    { userId: 'u1', userEmail: 'ana@example.org', loyaltyCardId: 'espetos-2027', slot: 4, unlockedAt: '2027-03-10T19:00:00Z' },
    { userId: 'u2', userEmail: 'luis@example.org', loyaltyCardId: 'espetos-2027', slot: 4, unlockedAt: '2027-03-24T19:00:00Z' },
  ];

  const ok = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const realFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
    const path = url.pathname;
    if (!path.startsWith('/admin/')) return realFetch(input, init);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    let m: RegExpMatchArray | null;
    await new Promise((r) => setTimeout(r, 150));

    if (path === '/admin/loyalty-cards' && method === 'GET') return ok({ loyaltyCards: cards });
    if (path === '/admin/loyalty-cards' && method === 'POST') {
      if (cards.some((c) => c.id === body.id)) return ok({ error: 'conflict' }, 409);
      cards.push({ ...body, slots: body.slots ?? 7 });
      events[body.id] = [];
      return ok(body, 201);
    }
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/events$/))) {
      const list = (events[m[1]!] ??= []);
      if (method === 'POST') list.push({ ...body, open: false });
      return ok({ events: list });
    }
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/prizes$/)))
      return ok({ prizes: prizes.filter((p) => p.loyaltyCardId === m![1]) });
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/join-link$/)))
      return ok({ url: `https://app.example.org/join?t=demo-${m[1]}` });
    if ((m = path.match(/^\/admin\/events\/([^/]+)\/window$/))) {
      for (const list of Object.values(events)) for (const ev of list) if (ev.id === m[1]) ev.open = body.open;
      return ok({});
    }
    if ((m = path.match(/^\/admin\/events\/([^/]+)\/tag-link$/))) return ok({ url: `https://app.example.org/c?t=demo-${m[1]}` });
    if (path === '/admin/prizes/deliver') {
      prizes = prizes.filter((p) => !(p.userId === body.userId && p.slot === body.slot && p.loyaltyCardId === body.loyaltyCardId));
      return ok({});
    }
    return ok({ error: 'not-found' }, 404);
  };
}
