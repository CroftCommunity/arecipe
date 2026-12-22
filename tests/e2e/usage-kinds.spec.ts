// Each kind of counter, on the built app (plans/2026-12-04-plan-usage-counts.md, phase 5):
// a feature moves its counter when it is used; one of arecipe's own timings lands in one
// bucket when its screen's content appears; a declared move counts when a real link is
// followed; and the counters the library names itself (the three common timings, the
// once-a-day region) are recorded too. The suite runs on loopback: counts are stored under
// the `local` name and nothing is sent anywhere.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ANDROID_FIREFOX, ANDROID_FIREFOX_NAMES, DAILY_NAMES, LINUX_CHROME, LISBON } from './helpers/usage-agent.js';

test.use({ timezoneId: LISBON, userAgent: LINUX_CHROME });

const today = (): string => new Date().toISOString().slice(0, 10);

const counted = (page: Page): Promise<Record<string, number>> =>
  page.evaluate((day) => {
    const raw = localStorage.getItem('tally:arecipe:local:counts');
    if (raw === null) return {};
    const stored = JSON.parse(raw) as { periods: Record<string, { counted: Record<string, number>; local: Record<string, number> }> };
    const period = stored.periods[day];
    return { ...(period?.local ?? {}), ...(period?.counted ?? {}) };
  }, today());
const of = async (page: Page, name: string): Promise<number> => (await counted(page))[name] ?? 0;
const buckets = async (page: Page, timing: string): Promise<[string, number][]> =>
  Object.entries(await counted(page)).filter(([name]) => name.startsWith(`${timing}__`));

// A recorded cook and their recipes, as tests/e2e/recipes.spec.ts serves them.
const identityFixture = (name: string): string => readFileSync(new URL(`../fixtures/identity/${name}`, import.meta.url), 'utf8');
const atprotoFixture = (name: string): string => readFileSync(new URL(`../fixtures/atproto/${name}`, import.meta.url), 'utf8');
const AUTHOR_DID = 'did:plc:26tsx5juuss4yealylyfbj4h';
const AUTHOR_PDS = 'https://morel.us-east.host.bsky.network';
const routeFixtures = async (page: Page): Promise<void> => {
  await page.route('https://public.api.bsky.app/**', async (route) => {
    const resolves = route.request().url().includes('resolveHandle') && route.request().url().includes('somechef');
    await route.fulfill({
      status: resolves ? 200 : 400,
      contentType: 'application/json',
      body: resolves ? JSON.stringify({ did: AUTHOR_DID }) : identityFixture('resolveHandle-unresolvable.json'),
    });
  });
  await page.route('https://plc.directory/**', async (route) => {
    const doc = JSON.parse(identityFixture('plc-diddoc-ngvalidation2112.json')) as { id: string; service: { serviceEndpoint: string }[] };
    doc.id = AUTHOR_DID;
    doc.service[0]!.serviceEndpoint = AUTHOR_PDS;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(doc) });
  });
  await page.route(`${AUTHOR_PDS}/**`, async (route) => {
    const single = route.request().url().includes('getRecord');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: atprotoFixture(single ? 'getRecord-exchange.recipe.recipe.json' : 'listRecords-exchange.recipe.recipe.json'),
    });
  });
};
const findCook = async (page: Page): Promise<void> => {
  await page.goto('/');
  await page.getByTestId('add-cook').click();
  await page.getByTestId('add-cook-input').fill('somechef.example.com');
  await page.getByTestId('add-cook-submit').click();
  await expect(page.getByTestId('recipe-item')).toHaveCount(3, { timeout: 15_000 });
};

test.describe('features', () => {
  test('search is counted once per visit, however much is typed, and never while the box is empty', async ({ page }) => {
    await routeFixtures(page);
    await findCook(page);
    expect(await of(page, 'feature_search')).toBe(0);
    const box = page.getByTestId('recipe-search');
    // Spaces alone are not a search.
    await box.fill('   ');
    await page.waitForTimeout(400); // past the box's own typing pause
    expect(await of(page, 'feature_search')).toBe(0);
    await box.fill('bread');
    await expect.poll(() => of(page, 'feature_search')).toBe(1);
    await box.fill('');
    await box.fill('sourdough');
    await page.waitForTimeout(400); // past the box's own typing pause
    await box.fill('white chocolate');
    await page.waitForTimeout(400);
    expect(await of(page, 'feature_search')).toBe(1);
    // What was typed is nowhere in what is stored.
    const stored = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('tally:')).map(([, value]) => value).join('\n'));
    expect(stored).not.toMatch(/bread|sourdough|chocolate/);
    // A new visit to Browse counts again.
    await page.reload();
    await expect(page.getByTestId('recipe-item')).toHaveCount(3, { timeout: 15_000 });
    await page.getByTestId('recipe-search').fill('bread');
    await expect.poll(() => of(page, 'feature_search')).toBe(2);
  });

  test('a filter is counted when it is turned on, not when it is turned off', async ({ page }) => {
    await routeFixtures(page);
    await findCook(page);
    await page.getByTestId('filters-dd').locator('summary').click();
    // Photos only is on when Browse opens: that default is not a use.
    const photos = page.getByTestId('photos-only');
    await expect(photos).toBeChecked();
    await photos.uncheck();
    await page.waitForTimeout(200);
    expect(await of(page, 'feature_filter')).toBe(0);
    await photos.check();
    await expect.poll(() => of(page, 'feature_filter')).toBe(1);
  });

  test('the theme switch is counted at each press', async ({ page }) => {
    await page.goto('/reference.html');
    await page.getByTestId('theme-toggle').click();
    await expect.poll(() => of(page, 'feature_theme_toggle')).toBe(1);
    await page.getByTestId('theme-toggle').click();
    await expect.poll(() => of(page, 'feature_theme_toggle')).toBe(2);
  });

  test('starting a timer is counted; a timer of no length is not', async ({ page }) => {
    await page.goto('/timers.html');
    await page.getByTestId('timer-start').click(); // nothing entered
    await page.getByTestId('timer-minutes').fill('5');
    await page.getByTestId('timer-label').fill('rest the dough');
    await page.getByTestId('timer-start').click();
    await expect(page.getByTestId('timer-item')).toHaveCount(1);
    expect(await of(page, 'feature_timer_start')).toBe(1);
    const stored = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('tally:')).map(([, value]) => value).join('\n'));
    expect(stored).not.toContain('dough');
  });

  test('saving a draft in the editor is counted', async ({ page }) => {
    await page.goto('/editor.html');
    await page.getByTestId('editor-name').fill('Test loaf');
    await page.getByTestId('save-draft').click();
    // Signed out, a saved draft sends the cook on to Alchemy: read the count once there,
    // not while the page is changing under the read.
    await expect(page).toHaveURL(/mine\.html/);
    await expect(page.getByTestId('new-recipe')).toBeVisible();
    expect(await of(page, 'feature_draft_save')).toBe(1);
    expect(await of(page, 'feature_publish')).toBe(0);
  });

  test('jumping to a guide section is counted; opening the guide at a section is not', async ({ page }) => {
    await page.goto('/user-guide.html#guide-entry-meals');
    await expect(page.locator('#guide-entry-meals.guide-target')).toBeVisible();
    expect(await of(page, 'feature_guide_jump')).toBe(0);
    await page.locator('a[href="#guide-entry-browse"]').first().click();
    await expect.poll(() => of(page, 'feature_guide_jump')).toBe(1);
  });

  test('cook mode and the share button are counted on a recipe', async ({ page }) => {
    await routeFixtures(page);
    const uri = `at://${AUTHOR_DID}/exchange.recipe.recipe/01JQJ5RW51ZVEW72XN6GSRWC8D`;
    await page.goto(`/recipe.html?u=${encodeURIComponent(uri)}&by=somechef.example.com`);
    await expect(page.getByTestId('share-recipe')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('share-recipe').click();
    await expect.poll(() => of(page, 'feature_share')).toBe(1);
    await page.getByTestId('focus-btn').click();
    await expect(page.getByTestId('focus-view')).toBeVisible();
    expect(await of(page, 'feature_cook_focus')).toBe(1);
  });
});

test.describe('timings', () => {
  test('a recipe’s own timing lands in exactly one bucket, once; a recipe that does not load is not timed', async ({ page }) => {
    await routeFixtures(page);
    const uri = `at://${AUTHOR_DID}/exchange.recipe.recipe/01JQJ5RW51ZVEW72XN6GSRWC8D`;
    await page.goto(`/recipe.html?u=${encodeURIComponent(uri)}&by=somechef.example.com`);
    await expect(page.locator('h2')).toContainText('White Chocolate', { timeout: 15_000 });
    await expect.poll(async () => (await buckets(page, 'time_recipe_load')).length).toBe(1);
    expect((await buckets(page, 'time_recipe_load'))[0]?.[1]).toBe(1);

    await page.evaluate(() => localStorage.clear());
    await page.goto('/recipe.html'); // no recipe given
    await expect.poll(() => of(page, 'page_recipe')).toBe(1);
    await page.waitForTimeout(300);
    expect(await buckets(page, 'time_recipe_load')).toEqual([]);
  });

  test('the first browse result is timed once, whatever renders after it', async ({ page }) => {
    await routeFixtures(page);
    await page.goto('/');
    await page.waitForTimeout(300);
    const before = (await buckets(page, 'time_browse_first_result')).reduce((sum, [, n]) => sum + n, 0);
    await page.getByTestId('add-cook').click();
    await page.getByTestId('add-cook-input').fill('somechef.example.com');
    await page.getByTestId('add-cook-submit').click();
    await expect(page.getByTestId('recipe-item')).toHaveCount(3, { timeout: 15_000 });
    await page.getByTestId('recipe-search').fill('bread'); // another render
    await page.waitForTimeout(400);
    const after = (await buckets(page, 'time_browse_first_result')).reduce((sum, [, n]) => sum + n, 0);
    expect(after).toBe(1);
    expect(before).toBeLessThanOrEqual(1);
  });

  test('the drafts workspace is timed once its list has been drawn', async ({ page }) => {
    await page.goto('/mine.html');
    await expect(page.getByTestId('new-recipe')).toBeVisible();
    await expect.poll(async () => (await buckets(page, 'time_mine_load')).reduce((sum, [, n]) => sum + n, 0)).toBe(1);
  });

  test('the three timings every Croft app counts are recorded, one bucket each', async ({ page }) => {
    await page.goto('/reference.html');
    await expect.poll(async () => (await buckets(page, 'time_load')).length).toBe(1);
    await expect.poll(async () => (await buckets(page, 'time_fcp')).length).toBe(1);
    // Largest paint is final when the page is first hidden.
    await page.goto('/changelog.html');
    await expect.poll(async () => (await buckets(page, 'time_lcp')).reduce((sum, [, n]) => sum + n, 0)).toBeGreaterThanOrEqual(1);
  });
});

test.describe('once a day', () => {
  const daily = async (page: Page): Promise<Record<string, number>> =>
    Object.fromEntries(Object.entries(await counted(page)).filter(([name]) => name.startsWith('active_')));

  test('one name of each of the five kinds is counted once in a day, however many screens are opened', async ({ page }) => {
    await page.goto('/reference.html');
    await page.goto('/changelog.html');
    await page.goto('/timers.html');
    await expect.poll(() => of(page, 'page_timers')).toBe(1);
    expect(await daily(page)).toEqual(Object.fromEntries(DAILY_NAMES.map((name) => [name, 1])));
  });

  test.describe('in a browser that calls itself Firefox on an Android phone', () => {
    test.use({ userAgent: ANDROID_FIREFOX });
    test('the words are that browser’s', async ({ page }) => {
      await page.goto('/reference.html');
      await expect.poll(() => of(page, 'page_reference')).toBe(1);
      expect(await daily(page)).toEqual(Object.fromEntries(ANDROID_FIREFOX_NAMES.map((name) => [name, 1])));
    });
  });

  test.describe('with the device’s time zone set to Tokyo', () => {
    // Japan is in the United Nations' Eastern Asia.
    test.use({ timezoneId: 'Asia/Tokyo' });
    test('the place is the one that zone’s country is in', async ({ page }) => {
      await page.goto('/reference.html');
      await expect.poll(() => of(page, 'page_reference')).toBe(1);
      expect(Object.keys(await daily(page)).filter((name) => name.startsWith('active_place__'))).toEqual(['active_place__eastern_asia']);
    });
  });
});

test.describe('moves', () => {
  test('browse → recipe by a card, and recipe → browse by the tab; going back counts no move', async ({ page }) => {
    await routeFixtures(page);
    await findCook(page);
    await page.getByTestId('recipe-item').filter({ hasText: 'White Chocolate Strawberry Sourdough' }).click();
    await expect(page).toHaveURL(/recipe\.html\?u=/);
    await expect.poll(() => of(page, 'nav_browse__to__recipe')).toBe(1);
    await page.getByRole('navigation').getByRole('link', { name: 'Browse', exact: true }).first().click();
    await expect(page).toHaveURL(/index\.html$|\/$/);
    await expect.poll(() => of(page, 'nav_recipe__to__browse')).toBe(1);
    await page.goBack();
    await expect(page).toHaveURL(/recipe\.html\?u=/);
    await expect.poll(() => of(page, 'page_recipe')).toBe(2);
    expect(await of(page, 'nav_browse__to__recipe')).toBe(1);
  });

  test('recipe → plan and recipe → timers by the tab bar', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 }); // Timers is a desktop-only tab
    await page.goto('/recipe.html');
    await page.getByRole('navigation').getByRole('link', { name: 'Plan', exact: true }).first().click();
    await expect(page).toHaveURL(/\/plan\.html/);
    await expect.poll(() => of(page, 'nav_recipe__to__plan')).toBe(1);
    await page.goto('/recipe.html');
    await page.getByRole('navigation').getByRole('link', { name: 'Timers', exact: true }).first().click();
    await expect(page).toHaveURL(/timers\.html$/);
    await expect.poll(() => of(page, 'nav_recipe__to__timers')).toBe(1);
  });

  test('a pair that is not declared is counted nowhere', async ({ page }) => {
    await page.goto('/reference.html');
    await page.getByRole('navigation').getByRole('link', { name: 'Browse', exact: true }).first().click();
    await expect.poll(() => of(page, 'page_browse')).toBe(1);
    expect(Object.keys(await counted(page)).filter((name) => name.startsWith('nav_'))).toEqual([]);
  });
});
