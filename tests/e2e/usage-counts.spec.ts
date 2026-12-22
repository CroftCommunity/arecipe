// Usage counting on the built app (plans/2026-12-04-plan-usage-counts.md, phase 3): opening
// a screen adds one to that screen's counter, on the device. The suite runs on loopback, so
// the build keeps its counts under the `local` storage name and sends nothing anywhere; the
// published site's branch (plain keys, the receiver) is proven by unit tests of
// src/tally/app.ts and by one supervised visit after a deploy, never here.
import { expect, test, type Page } from '@playwright/test';
import { DAILY_NAMES, LINUX_CHROME, LISBON } from './helpers/usage-agent.js';

test.use({ timezoneId: LISBON, userAgent: LINUX_CHROME });

const today = (): string => new Date().toISOString().slice(0, 10);

/** Today's stored counts for this build, by counter name. */
const counted = (page: Page): Promise<Record<string, number>> =>
  page.evaluate((day) => {
    const raw = localStorage.getItem('tally:arecipe:local:counts');
    if (raw === null) return {};
    const stored = JSON.parse(raw) as { periods: Record<string, { counted: Record<string, number>; local: Record<string, number> }> };
    const period = stored.periods[day];
    return { ...(period?.local ?? {}), ...(period?.counted ?? {}) };
  }, today());

const tallyKeys = (page: Page): Promise<string[]> =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('tally:')).sort());

test('opening a recipe adds one to the recipe counter, and nothing names the recipe', async ({ page }) => {
  await page.goto('/recipe.html?u=at%3A%2F%2Fdid%3Aplc%3Aexample%2Fapp.arecipe.recipe%2F3kabc&by=alice.example');
  await expect.poll(async () => (await counted(page))['page_recipe']).toBe(1);
  const counts = await counted(page);
  // The first count of the day also counts one name of each once-a-day kind, and nothing
  // of the kind arecipe no longer declares.
  expect(Object.keys(counts).filter((name) => name.startsWith('active_'))).toEqual([...DAILY_NAMES]);
  for (const name of DAILY_NAMES) expect(counts[name], name).toBe(1);
  // Only this build's own storage name, never the published site's keys.
  expect((await tallyKeys(page)).filter((key) => !key.startsWith('tally:arecipe:local:'))).toEqual([]);
  const everything = await page.evaluate(() =>
    [...Object.entries(localStorage), ...Object.entries(sessionStorage)]
      .filter(([key]) => key.startsWith('tally:'))
      .map(([, value]) => value)
      .join('\n'),
  );
  expect(everything).toContain('/recipe.html');
  expect(everything).not.toMatch(/did%3A|did:plc|alice|3kabc/);
  // Nor the time zone, nor what the browser calls itself: only the five words.
  expect(everything).not.toMatch(/Lisbon|Mozilla|AppleWebKit|X11/);
});

test('every screen counts itself once when opened', async ({ page }) => {
  const screens: [string, string][] = [
    ['/index.html', 'page_browse'],
    ['/cookbook.html', 'page_cookbook'], // signed out it shows its own sign-in page
    ['/dish.html', 'page_dish'],
    ['/plan.html', 'page_plan'],
    ['/meals.html', 'page_meals'],
    ['/timers.html', 'page_timers'],
    ['/archive.html', 'page_archive'],
    ['/reference.html', 'page_reference'],
    ['/settings.html', 'page_settings'],
    ['/signin.html', 'page_signin'],
    ['/user-guide.html', 'page_guide'],
    ['/changelog.html', 'page_changelog'],
  ];
  for (const [path, name] of screens) {
    await page.goto(path);
    await expect.poll(async () => (await counted(page))[name], { message: `${path} → ${name}` }).toBe(1);
  }
  const counts = await counted(page);
  expect(Object.keys(counts).filter((name) => name.startsWith('page_')).sort()).toEqual(screens.map(([, name]) => name).sort());
});

test('a visit that is sent on to another screen is counted there, not where it never showed', async ({ page }) => {
  // A device that was signed in but whose session did not restore: the Cookbook
  // sends the visitor to sign-in before showing anything.
  await page.addInitScript(() => localStorage.setItem('arecipe-session', '1'));
  await page.goto('/cookbook.html');
  await expect(page).toHaveURL(/signin\.html$/, { timeout: 15_000 });
  await expect.poll(async () => (await counted(page))['page_signin']).toBe(1);
  expect((await counted(page))['page_cookbook']).toBeUndefined();
});

test('a link from Browse to a recipe counts the move; reloading the recipe does not count it again', async ({ page }) => {
  await page.goto('/index.html');
  await expect.poll(async () => (await counted(page))['page_browse']).toBe(1);
  await page.goto('/recipe.html', { referer: new URL('/index.html', page.url()).href });
  await expect.poll(async () => (await counted(page))['nav_browse__to__recipe']).toBe(1);
  await page.reload();
  await expect.poll(async () => (await counted(page))['page_recipe']).toBe(2);
  expect((await counted(page))['nav_browse__to__recipe']).toBe(1);
});
