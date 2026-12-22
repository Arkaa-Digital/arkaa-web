import { DestroyRef, inject, type Signal, signal } from '@angular/core';

/** Tablet and phone widths of the approved designs (DOC-007 design.css). */
export const TABLET = '(max-width: 1100px)';
export const PHONE = '(max-width: 640px)';

/** A signal that follows a CSS media query for the lifetime of the injecting component. */
export function mediaQuery(query: string): Signal<boolean> {
  const list = window.matchMedia(query);
  const matches = signal(list.matches);
  const listener = (event: MediaQueryListEvent) => matches.set(event.matches);
  list.addEventListener('change', listener);
  inject(DestroyRef).onDestroy(() => list.removeEventListener('change', listener));
  return matches.asReadonly();
}
