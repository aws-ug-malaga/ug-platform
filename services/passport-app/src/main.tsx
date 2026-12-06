import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import { loadConfig } from '@ug-platform/web-common';
import '@ug-platform/web-common/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';

const root = createRoot(document.getElementById('root')!);

loadConfig('/')
  .then(() =>
    root.render(
      <StrictMode>
        <Authenticator.Provider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </Authenticator.Provider>
      </StrictMode>,
    ),
  )
  .catch((err: Error) => root.render(<pre>{err.message}</pre>));
