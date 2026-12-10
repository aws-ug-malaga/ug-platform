import { useAuthenticator } from '@aws-amplify/ui-react';
import { LoyaltyCard3D, LoyaltyCardShelf3D, api, config, loyaltyCardLook, t, type LoyaltyCardDesign } from '@ug-platform/web-common';
import { deleteUser } from 'aws-amplify/auth';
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
  const { signOut } = useAuthenticator((ctx) => [ctx.user]);
  const [loyaltyCards, setLoyaltyCards] = useState<MyLoyaltyCard[]>();

  useEffect(() => {
    api<{ loyaltyCards: MyLoyaltyCard[] }>('GET', '/me').then((r) =>
      setLoyaltyCards(r.loyaltyCards.sort((a, b) => (b.year ?? 0) - (a.year ?? 0))),
    );
  }, []);

  async function removeAccount() {
    if (!window.confirm(t('deleteAccount') + '?')) return;
    await api('DELETE', '/me');
    await deleteUser();
  }

  if (!loyaltyCards) return <p>…</p>;
  return (
    <>
      <LoyaltyCardShelf loyaltyCards={loyaltyCards} />
      <button onClick={signOut}>{t('signOut')}</button>{' '}
      <button onClick={removeAccount}>{t('deleteAccount')}</button>
    </>
  );
}

/** All the member's loyalty cards (every year and special ones), one of them in 3D. */
export function LoyaltyCardShelf({ loyaltyCards }: { loyaltyCards: MyLoyaltyCard[] }) {
  const [selectedId, setSelectedId] = useState(loyaltyCards[0]?.id);
  const { group } = config();
  const theme = group.theme;
  const selected = loyaltyCards.find((p) => p.id === selectedId) ?? loyaltyCards[0];

  if (!selected) return <p>{t('noLoyaltyCards')}</p>;

  const stamps = [...selected.stamps].sort((a, b) => a.claimedAt.localeCompare(b.claimedAt));
  const pending = selected.prizes.filter((x) => x.status === 'pending').map((x) => x.slot);
  // Its own style (CSS from the loyalty-card-art skill, uploaded in the admin panel) or the group's.
  const look = loyaltyCardLook(selected, theme);

  return (
    <>
      <h2>
        {selected.name} · {selected.total}/{selected.slots ?? group.loyaltyCard.slots} {group.stamp.plural}
      </h2>
      {pending.length > 0 && <p className="notice">{t('prize')}</p>}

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
        <section>
          <h3>{t('allLoyaltyCards')}</h3>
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
