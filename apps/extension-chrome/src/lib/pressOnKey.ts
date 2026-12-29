import type { KeyboardEvent } from 'react';

/** For clickable boxes that can't be a <button>: Enter and Space press them, as they do a button. */
export function pressOnKey(e: KeyboardEvent<HTMLElement>) {
  if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  e.currentTarget.click();
}
