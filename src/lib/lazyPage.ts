import { lazy, type ComponentType } from 'react';

const KEY = 'nrt_reloaded_for_update';
const WAIT = 5 * 60_000;

/**
 * A page that loads when it is opened. After an update the old files are gone from the server: reload to get the new ones,
 * but at most once in five minutes. A file that keeps failing then shows an error instead of reloading for ever.
 */
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(KEY)) < WAIT) throw error;
      sessionStorage.setItem(KEY, String(Date.now()));
      window.location.reload();
      return new Promise<never>(() => {});
    }
  });
}
