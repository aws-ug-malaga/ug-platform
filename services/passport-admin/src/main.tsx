import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import { loadConfig } from '@ug-platform/web-common';
import '@ug-platform/web-common/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Admin } from './Admin';

const root = createRoot(document.getElementById('root')!);

loadConfig()
  .then(() =>
    root.render(
      <StrictMode>
        <Authenticator hideSignUp>
          <Admin />
        </Authenticator>
      </StrictMode>,
    ),
  )
  .catch((err: Error) => root.render(<pre>{err.message}</pre>));
