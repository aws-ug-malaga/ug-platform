import { useAuthenticator } from '@aws-amplify/ui-react';
import { Passport3D, PassportShelf3D, api, assetUrl, config, t } from '@ug-platform/web-common';
import { deleteUser } from 'aws-amplify/auth';
import { useEffect, useState } from 'react';

export interface MyPassport {
  id: string;
  name?: string;
  year?: number;
  slots?: number;
  stampImage?: string;
  coverImage?: string;
  interiorImage?: string;
  prizeSlots: number[];
  total: number;
  stamps: { eventId: string; eventName: string; claimedAt: string }[];
  prizes: { slot: number; status: 'pending' | 'delivered' }[];
}

export function Home() {
  const { signOut } = useAuthenticator((ctx) => [ctx.user]);
  const [passports, setPassports] = useState<MyPassport[]>();

  useEffect(() => {
    api<{ passports: MyPassport[] }>('GET', '/me').then((r) =>
      setPassports(r.passports.sort((a, b) => (b.year ?? 0) - (a.year ?? 0))),
    );
  }, []);

  async function removeAccount() {
    if (!window.confirm(t('deleteAccount') + '?')) return;
    await api('DELETE', '/me');
    await deleteUser();
  }

  if (!passports) return <p>…</p>;
  return (
    <>
      <PassportShelf passports={passports} />
      <button onClick={signOut}>{t('signOut')}</button>{' '}
      <button onClick={removeAccount}>{t('deleteAccount')}</button>
    </>
  );
}

/** All the member's passports (every year and special ones), one of them in 3D. */
export function PassportShelf({ passports }: { passports: MyPassport[] }) {
  const [selectedId, setSelectedId] = useState(passports[0]?.id);
  const { group } = config();
  const theme = group.theme;
  const selected = passports.find((p) => p.id === selectedId) ?? passports[0];

  if (!selected) return <p>{t('noPassports')}</p>;

  const stamps = [...selected.stamps].sort((a, b) => a.claimedAt.localeCompare(b.claimedAt));
  const pending = selected.prizes.filter((x) => x.status === 'pending').map((x) => x.slot);
  // The theme layout matches the theme interior. A passport with its own interior
  // uses the same layout (keep the same print template across years).
  const interior = selected.interiorImage ?? theme.passportInterior;

  return (
    <>
      <h2>
        {selected.name} · {selected.total}/{selected.slots ?? group.passport.slots} {group.stamp.plural}
      </h2>
      {pending.length > 0 && <p className="notice">{t('prize')}</p>}

      <Passport3D
        key={selected.id}
        title={selected.name ?? group.name}
        subtitle={selected.year ? String(selected.year) : undefined}
        coverImage={assetUrl(selected.coverImage ?? theme.passportCover)}
        interiorImage={assetUrl(interior)}
        layout={interior ? theme.passportLayout : undefined}
        slots={selected.slots ?? group.passport.slots}
        prizeSlots={selected.prizeSlots}
        stamps={stamps}
        pendingPrizeSlots={pending}
        stampImage={assetUrl(selected.stampImage ?? theme.stampImage)}
        labels={{ open: t('open'), close: t('close'), flip: t('flip'), reset: t('reset'), hint: t('hint3d') }}
      />

      {passports.length > 1 && (
        <section>
          <h3>{t('allPassports')}</h3>
          <PassportShelf3D
            items={passports.map((p) => ({
              id: p.id,
              title: p.name ?? p.id,
              subtitle: p.year ? String(p.year) : undefined,
              coverImage: assetUrl(p.coverImage ?? theme.passportCover),
              count: p.total,
              total: p.slots ?? group.passport.slots,
              prize: p.prizes.some((x) => x.status === 'pending'),
            }))}
            selectedId={selected.id}
            onSelect={setSelectedId}
            labels={{ previous: t('previous'), next: t('next'), shelf: t('allPassports') }}
          />
        </section>
      )}
    </>
  );
}
