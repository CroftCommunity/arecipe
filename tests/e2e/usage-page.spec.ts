// The Usage data page (plans/2026-12-04-plan-usage-counts.md, phase 4): a cook can read
// everything arecipe has counted on this device, the exact next report, and turn sharing
// off. The roadmap's wiring test: open a recipe, go Settings → Usage data, and find the
// recipe counter at 1 with its plain-language line and in the next-report preview.
import { expect, test, type Page } from '@playwright/test';

test.use({ timezoneId: 'Europe/Lisbon' });

const today = (): string => new Date().toISOString().slice(0, 10);
const part = (page: Page, name: string) => page.locator(`[data-tally="${name}"]`);

/** True once this build's first report (which a local build writes to the console) is confirmed. */
const firstReportConfirmed = (page: Page): Promise<boolean> =>
  page.evaluate(() => (localStorage.getItem('tally:arecipe:local:sends') ?? '').includes('page_recipe'));

test('open a recipe, then Settings → Usage data: the recipe counter is there, described, and in the next report', async ({ page }) => {
  await page.goto('/recipe.html');
  // A page sends what is due as it loads. Wait for that, so what follows does not depend
  // on whether the send finished before the next page was opened.
  await expect.poll(() => firstReportConfirmed(page)).toBe(true);
  await page.goto('/settings.html');
  const link = page.getByTestId('settings-usage-data');
  await expect(link).toHaveText('Usage data');
  await link.click();
  await expect(page).toHaveURL(/usage\.html$/);
  await expect(page.getByRole('heading', { name: 'Usage data', level: 2 })).toBeVisible();

  // Counted once, today. A local build has no receiver: its report is written to the
  // console as the page loads, so the panel says the recipe view was "logged". Only the
  // published site, which delivers to the receiver, says "sent".
  await expect(part(page, `count:${today()}:page_recipe`)).toHaveText(/^page_recipe\s+logged 1$/);
  // Described in plain language, with what is NOT kept.
  await expect(part(page, 'registry:page_recipe')).toContainText('That a recipe was opened (not which recipe)');
  // The exact next report: what has been counted since that send, and nothing else.
  const report = page.locator('.tally-report');
  await expect(report).toContainText('"app": "arecipe"');
  await expect(report).toContainText('"page_settings": 1');
  await expect(report).toContainText('"page_usage": 1');
  await expect(report).not.toContainText('page_recipe');
  // And a report made before the first send carries the recipe view itself.
  await page.evaluate(() => localStorage.clear());
  await page.goto('/recipe.html');
  const sentAtLoad = await page.evaluate(() => {
    const raw = localStorage.getItem('tally:arecipe:local:sends') ?? '{}';
    return JSON.stringify(JSON.parse(raw));
  });
  expect(sentAtLoad).toContain('page_recipe');
});

test('the page says where this build’s reports go: nowhere, on a local build', async ({ page }) => {
  await page.goto('/usage.html');
  await expect(part(page, 'send-now')).toContainText('the console: no receiver is configured');
  await expect(page.locator('.tally-panel')).toContainText('Here no request is made at all.');
  // With no receiver nothing is delivered, so the panel never claims a report was sent.
  await expect(page.locator('.tally-panel')).toContainText('what was logged');
});

test('every declared counter is listed with its description', async ({ page }) => {
  await page.goto('/usage.html');
  await expect(page.locator('[data-tally^="registry:"]')).toHaveCount(43);
  await expect(part(page, 'registry:feature_search')).toContainText('not what was typed');
  await expect(part(page, 'registry:active_day')).toContainText('six broad regions');
});

test('turning sharing off is stored, shown, survives a reload, and marks what was counted as not to be sent', async ({ page }) => {
  await page.goto('/usage.html');
  await expect(part(page, 'sharing-state')).toContainText('Sharing is on. This is the default; you can turn it off.');
  await part(page, 'sharing-toggle').click();
  await expect(part(page, 'sharing-state')).toContainText('Sharing is off');
  expect(await page.evaluate(() => localStorage.getItem('tally:arecipe:local:sharing'))).toBe('off');
  await page.reload();
  await expect(part(page, 'sharing-state')).toContainText('Sharing is off');
  // With sharing off there is no next report at all.
  await expect(part(page, 'next-empty')).toHaveText('Sharing is off: nothing will be sent.');
  await expect(page.locator('.tally-report')).toHaveCount(0);
});

test('clear empties what is stored and keeps the sharing choice', async ({ page }) => {
  await page.goto('/usage.html');
  await part(page, 'sharing-toggle').click();
  await part(page, 'clear').click();
  await expect(part(page, 'counts-empty')).toBeVisible();
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('tally:')));
  expect(keys).toEqual(['tally:arecipe:local:sharing']);
});

test('the page opens with the network off, once it has been visited', async ({ page, context }) => {
  await page.goto('/usage.html');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Usage data', level: 2 })).toBeVisible();
  await expect(page.locator('.tally-panel')).toBeVisible();
});

test('every button on the page is at least 44px tall at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/usage.html');
  const heights = await page.locator('.tally-panel button').evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().height));
  expect(heights.length).toBeGreaterThanOrEqual(3);
  for (const height of heights) expect(height).toBeGreaterThanOrEqual(44);
});

test('every page’s footer links to Usage data', async ({ page }) => {
  for (const path of ['/index.html', '/recipe.html', '/settings.html']) {
    await page.goto(path);
    const link = page.getByTestId('usage-link');
    await expect(link, path).toHaveText('Usage data');
    await expect(link, path).toHaveAttribute('href', './usage.html');
  }
  await page.getByTestId('usage-link').click();
  await expect(page).toHaveURL(/usage\.html$/);
  await expect(page.getByRole('heading', { name: 'Usage data', level: 2 })).toBeVisible();
});

test('the switch that turns sharing off is the page’s main button, and Send now is an ordinary one', async ({ page }) => {
  await page.goto('/usage.html');
  const toggle = part(page, 'sharing-toggle');
  await expect(toggle).toHaveText('Turn sharing off');
  const look = (name: string) =>
    part(page, name).evaluate((b) => {
      const s = getComputedStyle(b);
      return { bg: s.backgroundColor, fg: s.color };
    });
  const off = await look('sharing-toggle');
  const send = await look('send-now');
  const clear = await look('clear');
  // Filled like a primary button: its background is the others' text colour, and the reverse.
  expect(off.bg).toBe(clear.fg);
  expect(off.fg).toBe(clear.bg);
  expect(send).toEqual(clear);
  // It is the first button on the page.
  expect(await page.locator('.tally-panel button').first().getAttribute('data-tally')).toBe('sharing-toggle');
});
