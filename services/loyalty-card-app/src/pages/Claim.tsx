import { ApiError, api, t } from '@ug-platform/web-common';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

/** Handles both the join QR (/join) and the NFC tag (/stamp). */
export function Claim({ kind }: { kind: 'join' | 'stamp' }) {
  const [params] = useSearchParams();
  const [message, setMessage] = useState<string>();
  const sent = useRef(false); // StrictMode runs effects twice in dev

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const token = params.get('t') ?? '';
    const request =
      kind === 'join'
        ? api('POST', `/loyalty-cards/${encodeURIComponent(params.get('p') ?? '')}/join`, { token }).then(() =>
            t('joined'),
          )
        : api<{ total: number; prize: boolean }>('POST', '/stamps/claim', { eventId: params.get('e'), token }).then(
            (r) => (r.prize ? `${t('claimed')} ${t('prize')}` : t('claimed')),
          );
    request.then(setMessage).catch((e: unknown) => setMessage(t(e instanceof ApiError ? e.code : 'internal')));
  }, [kind, params]);

  return (
    <div className="app-claim">
      <p className="notice">{message ?? '…'}</p>
      <Link className="app-button" to="/">
        {t('myLoyaltyCards')}
      </Link>
    </div>
  );
}
