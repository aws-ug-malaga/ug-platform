import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import { loadConfig } from '@ug-passport/web-common';
import '@ug-passport/web-common/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Admin } from './Admin';

const root = createRoot(document.getElementById('root')!);

loadConfig('/admin/')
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
