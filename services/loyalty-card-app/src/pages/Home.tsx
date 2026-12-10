import { LoyaltyCard3D, LoyaltyCardShelf3D, api, config, loyaltyCardLook, t, type LoyaltyCardDesign } from '@ug-platform/web-common';
import { useEffect, useState } from 'react';

export interface MyLoyaltyCard extends LoyaltyCardDesign {
  id: string;
  name?: string;
  year?: number;
  slots?: number;
  prizeSlots: number[];
  total: number;
  stamps: { eventId: string; eventName: string; claimedAt: string }[];
  prizes: { slot: number; status: 'pending' | 'delivered' }[];
}

export function Home() {
  const [loyaltyCards, setLoyaltyCards] = useState<MyLoyaltyCard[]>();

  useEffect(() => {
    api<{ loyaltyCards: MyLoyaltyCard[] }>('GET', '/me').then((r) =>
      setLoyaltyCards(r.loyaltyCards.sort((a, b) => (b.year ?? 0) - (a.year ?? 0))),
    );
  }, []);

  if (!loyaltyCards) return <p className="app-loading">…</p>;
  return <LoyaltyCardShelf loyaltyCards={loyaltyCards} />;
}

/** All the member's loyalty cards (every year and special ones), one of them in 3D. */
export function LoyaltyCardShelf({ loyaltyCards }: { loyaltyCards: MyLoyaltyCard[] }) {
  const [selectedId, setSelectedId] = useState(loyaltyCards[0]?.id);
  const { group } = config();
  const theme = group.theme;
  const selected = loyaltyCards.find((p) => p.id === selectedId) ?? loyaltyCards[0];

  if (!selected) return <p className="notice">{t('noLoyaltyCards')}</p>;

  const stamps = [...selected.stamps].sort((a, b) => a.claimedAt.localeCompare(b.claimedAt));
  const pending = selected.prizes.filter((x) => x.status === 'pending').map((x) => x.slot);
  // Its own style (CSS from the loyalty-card-art skill, uploaded in the admin panel) or the group's.
  const look = loyaltyCardLook(selected, theme);

  return (
    <>
      <div className="app-card-head">
        <h1>{selected.name}</h1>
        <p className="app-count">
          <strong>
            {selected.total}/{selected.slots ?? group.loyaltyCard.slots}
          </strong>{' '}
          {group.stamp.plural}
        </p>
        <Progress
          total={selected.slots ?? group.loyaltyCard.slots}
          done={selected.total}
          prizeSlots={selected.prizeSlots}
        />
      </div>
      {pending.length > 0 && <p className="notice prize">{t('prize')}</p>}

      <LoyaltyCard3D
        key={selected.id}
        title={selected.name ?? group.name}
        subtitle={selected.year ? String(selected.year) : undefined}
        coverImage={look.coverImage}
        interiorImage={look.interiorImage}
        layout={look.layout}
        slots={selected.slots ?? look.slots ?? group.loyaltyCard.slots}
        prizeSlots={selected.prizeSlots}
        stamps={stamps}
        pendingPrizeSlots={pending}
        stampImage={look.stampImage}
        locale={group.locale}
        labels={{ open: t('open'), close: t('close'), flip: t('flip'), reset: t('reset'), hint: t('hint3d') }}
      />

      {loyaltyCards.length > 1 && (
        <section className="app-shelf">
          <h2>{t('allLoyaltyCards')}</h2>
          <LoyaltyCardShelf3D
            items={loyaltyCards.map((p) => ({
              id: p.id,
              title: p.name ?? p.id,
              subtitle: p.year ? String(p.year) : undefined,
              coverImage: loyaltyCardLook(p, theme).coverImage,
              count: p.total,
              total: p.slots ?? group.loyaltyCard.slots,
              prize: p.prizes.some((x) => x.status === 'pending'),
            }))}
            selectedId={selected.id}
            onSelect={setSelectedId}
            labels={{ previous: t('previous'), next: t('next'), shelf: t('allLoyaltyCards') }}
          />
        </section>
      )}
    </>
  );
}

/** One square per slot: filled when stamped, a gift mark on prize slots. */
function Progress({ total, done, prizeSlots }: { total: number; done: number; prizeSlots: number[] }) {
  return (
    <ol className="app-progress" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={(i < done ? 'on' : '') + (prizeSlots.includes(i + 1) ? ' gift' : '')} />
      ))}
    </ol>
  );
}
