import { Authenticator, translations } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import { config, loadConfig } from '@ug-platform/web-common';
import { I18n } from 'aws-amplify/utils';
import '@ug-platform/web-common/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './app.css';

const root = createRoot(document.getElementById('root')!);

loadConfig('/')
  .then(() => {
    // Sign-in and sign-up screens in the group's language.
    I18n.putVocabularies(translations);
    I18n.setLanguage(config().group.locale);
    root.render(
      <StrictMode>
        <Authenticator.Provider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </Authenticator.Provider>
      </StrictMode>,
    );
  })
  .catch((err: Error) => root.render(<pre>{err.message}</pre>));
