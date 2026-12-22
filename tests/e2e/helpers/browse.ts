// Browse opens on photos only (owner ask 2026-12-22). Most hermetic fixtures
// carry no photo at all, so a spec that is not about that default starts the
// visit with the box already unchecked — the same store a signed-out visitor's
// own uncheck is kept in (sessionStorage, for the visit).
import type { Page } from '@playwright/test';

/** Start every load of this page with "Photos only" unchecked. */
export const withPhotosOff = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('browse-photos-choice', 'false');
    } catch {
      /* storage blocked: the page falls back to its default */
    }
  });
};
