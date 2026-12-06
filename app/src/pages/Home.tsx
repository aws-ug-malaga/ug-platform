import { useAuthenticator } from '@aws-amplify/ui-react';
import { api, assetUrl, config, t } from '@ug-passport/web-common';
import { deleteUser } from 'aws-amplify/auth';
import { useEffect, useState } from 'react';

interface MyPassport {
  id: string;
  name?: string;
  year?: number;
  slots?: number;
  stampImage?: string;
  prizeSlots: number[];
  total: number;
  stamps: { eventId: string; eventName: string; claimedAt: string }[];
  prizes: { slot: number; status: 'pending' | 'delivered' }[];
}

export function Home() {
  const { signOut } = useAuthenticator((ctx) => [ctx.user]);
  const [passports, setPassports] = useState<MyPassport[]>();
  const { group } = config();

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
      <h2>{t('myPassports')}</h2>
      {passports.length === 0 && <p>{t('noPassports')}</p>}
      {passports.map((p) => (
        <section className="card" key={p.id}>
          <h3>
            {p.name} · {p.total}/{p.slots} {group.stamp.plural}
          </h3>
          {p.prizes.some((x) => x.status === 'pending') && <p className="notice">{t('prize')}</p>}
          <div className="slots">
            {Array.from({ length: p.slots ?? group.passport.slots }, (_, i) => i + 1).map((n) => (
              <div key={n} className={`slot ${p.prizeSlots.includes(n) ? 'prize' : ''}`}>
                {n <= p.stamps.length ? (
                  <img src={assetUrl(p.stampImage ?? group.theme.stampImage)} alt={group.stamp.singular} />
                ) : p.prizeSlots.includes(n) ? (
                  '🎁'
                ) : (
                  n
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      <button onClick={signOut}>{t('signOut')}</button>{' '}
      <button onClick={removeAccount}>{t('deleteAccount')}</button>
    </>
  );
}
