import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import { loadConfig } from '@ug-platform/web-common';
import '@ug-platform/web-common/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Admin } from './Admin';

const root = createRoot(document.getElementById('root')!);

// /demo in development: the panel with a fake backend and no sign-in (see demo.ts).
const demo = import.meta.env.DEV && location.pathname === '/demo';

loadConfig()
  .then(async () => {
    if (demo) {
      (await import('./demo')).installDemoBackend();
      root.render(
        <StrictMode>
          <Authenticator.Provider>
            <Admin />
          </Authenticator.Provider>
        </StrictMode>,
      );
      return;
    }
    root.render(
      <StrictMode>
        <Authenticator hideSignUp>
          <Admin />
        </Authenticator>
      </StrictMode>,
    );
  })
  .catch((err: Error) => root.render(<pre>{err.message}</pre>));
