import { errors } from './lib/errors'; // first, so it also sees errors while the window starts
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { translateDates } from './lib/i18n';
import { Language, prepareLanguage } from './lib/language';

translateDates();
void prepareLanguage(['https://netreward.greatdaprof.workers.dev', 'https://www.cloudflare.com']).then(() => createRoot(document.getElementById('root')!, {
  onUncaughtError: (error, info) => { console.error(error); errors.report(error, 'crash', info.componentStack); },
}).render(
  <StrictMode>
    <Language><App /></Language>
  </StrictMode>,
));
