import { Authenticator } from '@aws-amplify/ui-react';
import { config } from '@ug-platform/web-common';
import { Route, Routes } from 'react-router-dom';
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
  return (
    <main>
      <h1>{group.name}</h1>
      {import.meta.env.DEV && window.location.pathname === '/demo' ? (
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
  );
}
