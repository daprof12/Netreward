/** Where the web app lives. Set VITE_WEB_APP_URL in the .env file of the project to use another address. */
export const WEB_APP: string = (import.meta.env.VITE_WEB_APP_URL || 'https://app.netreward.online').replace(/\/+$/, '');
export const openWeb = (path = '') => void window.open(WEB_APP + path, '_blank', 'noopener');
