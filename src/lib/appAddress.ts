/** The desktop app opens its files directly, so it has no web address of its own. */
export const isDesktopApp = window.location.protocol === 'file:';

/** Where other websites send people back to: payment pages, sign-in emails. */
export const APP_ADDRESS = isDesktopApp ? 'https://app.netreward.online' : window.location.origin;

const ownDomain = isDesktopApp || /(^|\.)netreward\.online$/.test(window.location.hostname);
/** The website with the landing page and the waitlist. Our test addresses use its test address. */
export const SITE_ADDRESS = ownDomain ? 'https://netreward.online' : 'https://nrt-landing.greatdaprof.workers.dev';
