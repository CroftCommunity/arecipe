// A hermetic signed-in page: the preview-only demo session
// (src/auth/preview-session.ts). It activates on a `/pr-preview/` path with
// `?demo`, carries a synthetic DID, and rejects every network call, so it can
// read or write nothing. The dev server serves the build at the root, so this
// maps a preview path onto it for one page.
import type { Page } from '@playwright/test';

export const DEMO_BASE = '/pr-preview/pr-0';

/** Serve the built app under DEMO_BASE for this page, and keep the demo
 *  account's identity lookup off the network (it resolves to nothing). */
export const servePreviewPath = async (page: Page): Promise<void> => {
  await page.route(`**${DEMO_BASE}/**`, async (route) => {
    const url = new URL(route.request().url());
    url.pathname = url.pathname.slice(DEMO_BASE.length);
    const response = await route.fetch({ url: url.toString() });
    await route.fulfill({ response });
  });
  await page.route('https://plc.directory/**', (route) => route.fulfill({ status: 404, body: '{}' }));
};
