import { Authenticator, useAuthenticator } from '@aws-amplify/ui-react';
import { assetUrl, config } from '@ug-platform/web-common';
import { Route, Routes } from 'react-router-dom';
import { AccountMenu } from './AccountMenu';
import { Claim } from './pages/Claim';
import { Demo } from './pages/Demo';
import { Home } from './pages/Home';

/**
 * Routes:
 *   /                     my loyalty cards (current and previous years)
 *   /join?p=<id>&t=<tok>  opened by the join QR code
 *   /stamp?e=<id>&t=<tok> opened by an NFC tag
 *
 * QR and NFC links need sign-in first; Authenticator keeps the URL, so the
 * claim continues right after sign-in or sign-up.
 *
 * In development, /demo shows the loyalty cards with fake data, no backend needed.
 */
export function App() {
  const { group } = config();
  const demo = import.meta.env.DEV && window.location.pathname === '/demo';
  const { authStatus, user, signOut } = useAuthenticator((ctx) => [ctx.authStatus, ctx.user]);
  const logo = assetUrl(group.theme.logo);

  return (
    <div className="app">
      <header className="app-top">
        <a className="app-brand" href="/">
          {logo && <img src={logo} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />}
          <strong>{group.name}</strong>
        </a>
        {demo ? (
          <AccountMenu demo who="demo@example.org" onSignOut={() => {}} />
        ) : (
          authStatus === 'authenticated' && (
            <AccountMenu who={user?.signInDetails?.loginId ?? user?.username} onSignOut={signOut} />
          )
        )}
      </header>
      <main className="app-main">
        {demo ? (
          <Demo />
        ) : (
          <Authenticator signUpAttributes={['email']}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/join" element={<Claim kind="join" />} />
              <Route path="/stamp" element={<Claim kind="stamp" />} />
            </Routes>
          </Authenticator>
        )}
      </main>
    </div>
  );
}
