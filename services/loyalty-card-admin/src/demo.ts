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
      { id: 'meetup-2026-11', name: 'Meetup de noviembre', date: '2026-11-18', kind: 'attendance', open: false },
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

  // Members and their stamps, per loyalty card
  type Stamp = { eventId: string; eventName: string; claimedAt: string; byOrganizer?: boolean };
  const people = [
    ['u1', 'ana@example.org'],
    ['u2', 'luis@example.org'],
    ['u3', 'marta@example.org'],
    ['u4', 'javi@example.org'],
    ['u5', 'laura@example.org'],
    ['u6', 'lucas@example.org'],
  ] as const;
  const stamps: Record<string, Record<string, Stamp[]>> = { 'espetos-2027': {}, 'community-day-2027': {} };
  const s = (eventId: string, eventName: string, claimedAt: string): Stamp => ({ eventId, eventName, claimedAt });
  stamps['espetos-2027'] = {
    u1: [s('meetup-2027-01', 'Meetup de enero', '2027-01-20T19:10:00Z'), s('meetup-2027-02', 'Meetup de febrero', '2027-02-17T19:05:00Z'),
      s('taller-cdk', 'Taller de CDK', '2027-03-10T18:30:00Z'), { ...s('manual-a', 'Charla en el meetup', '2027-03-24T19:00:00Z'), byOrganizer: true }],
    u2: [s('meetup-2027-01', 'Meetup de enero', '2027-01-20T19:20:00Z'), s('meetup-2027-02', 'Meetup de febrero', '2027-02-17T19:00:00Z'),
      s('taller-cdk', 'Taller de CDK', '2027-03-10T18:40:00Z'), { ...s('manual-b', 'Ayuda en la organización', '2027-03-24T19:00:00Z'), byOrganizer: true }],
    u3: [s('meetup-2027-02', 'Meetup de febrero', '2027-02-17T19:30:00Z')],
    u4: [],
  };
  stamps['community-day-2027'] = { u1: [s('cd-keynote', 'Keynote', '2027-06-05T09:00:00Z')], u3: [] };
  const memberList = (card: string) =>
    Object.entries(stamps[card] ?? {}).map(([userId, list]) => ({
      userId,
      userEmail: people.find((x) => x[0] === userId)?.[1],
      total: list.length,
      joinedAt: '2027-01-20T19:00:00Z',
    }));
  const memberDetail = (card: string, userId: string) => {
    const list = [...(stamps[card]?.[userId] ?? [])].sort((a, b) => a.claimedAt.localeCompare(b.claimedAt));
    return {
      total: list.length,
      stamps: list,
      prizes: prizes.filter((p) => p.loyaltyCardId === card && p.userId === userId).map((p) => ({ slot: p.slot, status: 'pending' })),
    };
  };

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
      if (method === 'POST') {
        if (!body.name || !body.date) return ok({ error: 'invalid-event' }, 400);
        const slug = String(body.name).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        list.push({ ...body, id: body.id ?? `${slug}-${body.date}-${Math.random().toString(36).slice(2, 6)}`, open: false });
      }
      return ok({ events: list });
    }
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/prizes$/)))
      return ok({ prizes: prizes.filter((p) => p.loyaltyCardId === m![1]) });
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/join-link$/)))
      return ok({ url: `https://app.example.org/join?t=demo-${m[1]}` });
    if ((m = path.match(/^\/admin\/events\/([^/]+)\/window$/))) {
      for (const list of Object.values(events))
        for (const ev of list)
          if (ev.id === m[1]) {
            ev.open = body.open;
            if (!body.open) delete ev.windowStart, delete ev.windowEnd;
          }
      return ok({});
    }
    if ((m = path.match(/^\/admin\/events\/([^/]+)\/tag-link$/))) return ok({ url: `https://app.example.org/c?t=demo-${m[1]}` });
    if (path === '/admin/users') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      return ok({ users: people.filter(([, e]) => e.startsWith(q)).map(([userId, userEmail]) => ({ userId, userEmail })) });
    }
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/members$/))) {
      if (method === 'POST') {
        (stamps[m[1]!] ??= {})[body.userId] ??= [];
        return ok({ joined: true }, 201);
      }
      return ok({ members: memberList(m[1]!) });
    }
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/members\/([^/]+)$/))) {
      if (method === 'DELETE') {
        delete stamps[m[1]!]![m[2]!];
        prizes = prizes.filter((p) => !(p.loyaltyCardId === m![1] && p.userId === m![2]));
        return ok({});
      }
      return ok(memberDetail(m[1]!, m[2]!));
    }
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/members\/([^/]+)\/stamps$/))) {
      const list = (stamps[m[1]!]![m[2]!] ??= []);
      const eventId = body.eventId ?? `manual-${Date.now().toString(36)}`;
      if (list.some((x) => x.eventId === eventId)) return ok({ error: 'already-claimed' }, 409);
      const ev = events[m[1]!]?.find((e) => e.id === body.eventId);
      list.push({ eventId, eventName: String(ev?.name ?? body.eventName), claimedAt: body.claimedAt, byOrganizer: true });
      return ok({ total: list.length }, 201);
    }
    if ((m = path.match(/^\/admin\/loyalty-cards\/([^/]+)\/members\/([^/]+)\/stamps\/([^/]+)$/))) {
      const list = stamps[m[1]!]![m[2]!] ?? [];
      if (method === 'DELETE') stamps[m[1]!]![m[2]!] = list.filter((x) => x.eventId !== m![3]);
      else for (const x of list) if (x.eventId === m[3]) x.claimedAt = body.claimedAt;
      return ok({});
    }
    if (path === '/admin/prizes/deliver') {
      prizes = prizes.filter((p) => !(p.userId === body.userId && p.slot === body.slot && p.loyaltyCardId === body.loyaltyCardId));
      return ok({});
    }
    return ok({ error: 'not-found' }, 404);
  };
}
