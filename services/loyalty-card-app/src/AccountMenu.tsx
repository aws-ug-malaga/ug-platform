import { api, t } from '@ug-platform/web-common';
import { deleteUser } from 'aws-amplify/auth';
import { useEffect, useRef, useState } from 'react';

/**
 * The ☰ menu in the top bar: who is signed in, sign out, and delete the account.
 * Deleting asks again inside the menu before it removes anything.
 */
export function AccountMenu({ who, onSignOut, demo }: { who?: string; onSignOut: () => void; demo?: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) {
        setOpen(false);
        setConfirming(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  async function removeAccount() {
    setBusy(true);
    try {
      if (!demo) {
        await api('DELETE', '/me');
        await deleteUser();
      }
      setOpen(false);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="app-menu" ref={box}>
      <button
        className="app-menu-button"
        aria-label={t('menu')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          setOpen(!open);
          setConfirming(false);
        }}
      >
        <span aria-hidden="true" className="burger">
          <i />
          <i />
          <i />
        </span>
      </button>
      {open && (
        <div className="app-menu-panel" role="menu">
          {who && (
            <p className="app-menu-who">
              <span>{t('signedInAs')}</span>
              <strong>{who}</strong>
            </p>
          )}
          {!confirming ? (
            <>
              <button role="menuitem" onClick={onSignOut}>
                {t('signOut')}
              </button>
              <button role="menuitem" className="danger-link" onClick={() => setConfirming(true)}>
                {t('deleteAccount')}
              </button>
            </>
          ) : (
            <div className="app-menu-confirm">
              <p>{t('deleteConfirm')}</p>
              <button className="danger" disabled={busy} onClick={removeAccount}>
                {t('deleteYes')}
              </button>
              <button className="ghost" onClick={() => setConfirming(false)}>
                {t('cancel')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
