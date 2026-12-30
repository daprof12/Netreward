import { errors } from './lib/errors'; // first, so it also sees errors while the window starts
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!, {
  onUncaughtError: (error, info) => { console.error(error); errors.report(error, 'crash', info.componentStack); },
}).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
