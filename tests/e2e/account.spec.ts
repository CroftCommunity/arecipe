// Account page — hermetic (no auth). The Taste section is device-local, so it
// renders and persists without a session. It holds two buckets: "Only show me"
// (the app-wide dietary preference, moved here from Settings — written here,
// read by Browse) above "Never show me" (exclusions by meal + cuisine), a
// titled block with two Browse-style dropdowns (Meals ▾ / Cuisines ▾), each
// carrying a count bubble. This guards the account taste UI: both buckets
// mount, choices persist across reloads, and Browse honors the diet whitelist
// cross-page (fed the mixed fixture — Greek Salad, American Pancakes [no diet],
// Italian Minestrone, Greek Vegan Lunch Bowl — so only Pancakes is
// non-vegetarian).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { withPhotosOff } from './helpers/browse.js';

// Not about Browse's photos-only default: start with every recipe on screen.
test.beforeEach(async ({ page }) => {
  await withPhotosOff(page);
});

const atprotoFixture = (name: string): string =>
  readFileSync(new URL(`../fixtures/atproto/${name}`, import.meta.url), 'utf8');
const identityFixture = (name: string): string =>
  readFileSync(new URL(`../fixtures/identity/${name}`, import.meta.url), 'utf8');

const AUTHORS = [
  { did: 'did:plc:spfl4xaktvvchr2cqp2r2xvp', pds: 'https://pds0.test', records: true },
  { did: 'did:plc:26tsx5juuss4yealylyfbj4h', pds: 'https://pds1.test', records: false },
  { did: 'did:plc:4cx7ts7lqgjtsfquo53qo3sz', pds: 'https://pds2.test', records: false },
  { did: 'did:plc:vspq46f5zmrlesaszlyfliy2', pds: 'https://pds3.test', records: false },
];

const routeMixedFeed = async (page: Page): Promise<void> => {
  const template = JSON.parse(identityFixture('plc-diddoc-ngvalidation2112.json')) as {
    id: string;
    service: { serviceEndpoint: string }[];
  };
  await page.route('https://plc.directory/**', async (route) => {
    const did = decodeURIComponent(route.request().url().split('/').pop() ?? '');
    const author = AUTHORS.find((a) => a.did === did);
    if (author === undefined) return route.fulfill({ status: 404, body: '{}' });
    const doc = { ...template, id: author.did, service: [{ ...template.service[0]!, serviceEndpoint: author.pds }] };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(doc) });
  });
  for (const author of AUTHORS) {
    await page.route(`${author.pds}/**`, async (route) => {
      const body = author.records
        ? atprotoFixture('listRecords-browse-mixed.json')
        : JSON.stringify({ records: [] });
      await route.fulfill({ status: 200, contentType: 'application/json', body });
    });
  }
};

test('diet preference persists and filters Browse to matching recipes (wiring)', async ({
  page,
}) => {
  await routeMixedFeed(page);
  await page.goto('/account.html');

  // The "Only show me" bucket sits in the Taste section, above "Never show me",
  // with the anchor the Browse link targets.
  const section = page.locator('#diet-preference');
  await expect(section).toBeVisible({ timeout: 15_000 });
  const taste = page.getByTestId('taste-prefs');
  await expect(taste).toContainText('Only show me');
  await expect(taste.locator('.taste-only-block + .taste-never-block')).toBeVisible();
  const veg = section.locator('input[data-token=dietVegetarian]');
  await veg.check();

  // Persists across reload.
  await page.reload();
  await expect(page.locator('#diet-preference input[data-token=dietVegetarian]')).toBeChecked();

  // Cross-page: Browse now hides the one non-vegetarian recipe (Pancakes). A
  // standing preference redefines the eligible pool, so the count is the plain
  // "3 recipes" — not "3 of 4", which would read as eligible recipes withheld.
  await page.goto('/');
  await expect(page.getByTestId('recipe-item').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('recipe-item')).toHaveCount(3);
  await expect(page.getByTestId('recipes-status')).toHaveText('3 recipes');
  // The facet dropdowns offer only the eligible pool: Pancakes (the sole
  // American recipe) is out, so no dead "american" option remains.
  await page.getByTestId('filters-dd').locator('summary').click();
  await expect(page.locator('input[data-dimension=cuisine][data-value=american]')).toHaveCount(0);
  await expect(page.locator('input[data-dimension=cuisine][data-value=greek]')).toHaveCount(1);
});

test('AND/OR mode toggle widens a multi-diet preference from all-of to any-of on Browse', async ({
  page,
}) => {
  await routeMixedFeed(page);
  await page.goto('/account.html');

  // The toggle sits in the "Only show me" heading row and defaults to AND.
  const toggle = page.getByTestId('diet-mode-toggle');
  await expect(toggle).toBeVisible({ timeout: 15_000 });
  await expect(toggle).toHaveText('Match all (and)');

  // Vegetarian + Vegan under AND: only the Greek Vegan Lunch Bowl carries both.
  await page.locator('#diet-preference input[data-token=dietVegetarian]').check();
  await page.locator('#diet-preference input[data-token=dietVegan]').check();
  await page.goto('/');
  await expect(page.getByTestId('recipe-item').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('recipe-item')).toHaveCount(1);

  // Flip to OR — persists across reload — and Browse now admits any recipe
  // matching either diet (3 of the 4; Pancakes carries no diet at all).
  await page.goto('/account.html');
  await toggle.click();
  await expect(toggle).toHaveText('Match any (or)');
  await page.reload();
  await expect(page.getByTestId('diet-mode-toggle')).toHaveText('Match any (or)');
  await page.goto('/');
  await expect(page.getByTestId('recipe-item').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('recipe-item')).toHaveCount(3);
  await expect(page.getByTestId('recipes-status')).toHaveText('3 recipes');
});

test('clearing the diet preference restores all recipes on Browse', async ({ page }) => {
  await routeMixedFeed(page);
  await page.goto('/account.html');
  const veg = page.locator('#diet-preference input[data-token=dietVegetarian]');
  await veg.check();
  await veg.uncheck();
  await page.goto('/');
  await expect(page.getByTestId('recipe-item').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('recipe-item')).toHaveCount(4);
  await expect(page.getByTestId('recipes-status')).toHaveText('4 recipes');
});

test('account taste "Never show me" excludes via per-dimension dropdowns with persistent counts', async ({
  page,
}) => {
  await page.goto('/account.html');

  const section = page.getByTestId('taste-prefs');
  await expect(section).toBeVisible({ timeout: 15_000 });
  await expect(section).toContainText('Never show me');

  // Two separate dropdowns — Meals ▾ and Cuisines ▾ (the Browse facet idiom).
  await expect(page.getByTestId('taste-never-category')).toBeVisible();
  const cuisines = page.getByTestId('taste-never-cuisine');
  await expect(cuisines).toBeVisible();

  const openCuisines = async (): Promise<void> => {
    await cuisines.locator('summary').click();
    await expect(page.getByTestId('taste-never-cuisine-thai')).toBeVisible();
  };
  const cuisineCount = page.getByTestId('taste-never-cuisine-count');

  // No exclusions yet → no count bubble.
  await expect(cuisineCount).toBeHidden();

  // Exclude a cuisine — the count bubble appears and persists across a reload,
  // visible without opening the dropdown.
  await openCuisines();
  await page.getByTestId('taste-never-cuisine-thai').check();
  await expect(cuisineCount).toHaveText('1');

  await page.reload();
  await expect(cuisineCount).toHaveText('1');
  await openCuisines();
  await expect(page.getByTestId('taste-never-cuisine-thai')).toBeChecked();

  // Unchecking clears it (and the bubble), persisted across a reload.
  await page.getByTestId('taste-never-cuisine-thai').uncheck();
  await page.reload();
  await expect(cuisineCount).toBeHidden();
  await openCuisines();
  await expect(page.getByTestId('taste-never-cuisine-thai')).not.toBeChecked();
});

test('shopping prefs: staples add/remove and AI instructions persist (device-local)', async ({
  page,
}) => {
  await page.goto('/account.html');
  const section = page.getByTestId('shopping-prefs');
  await expect(section).toBeVisible({ timeout: 15_000 });
  await expect(section).toContainText('Staples');

  // Add two staples via the chip input (Enter commits; blanks/dupes are dropped).
  const input = page.getByTestId('staples-input');
  await input.fill('salt');
  await input.press('Enter');
  await input.fill('Pepper');
  await page.getByTestId('staples-add').click();
  await input.fill('salt'); // duplicate (case-insensitive) — no new chip
  await input.press('Enter');
  await expect(page.getByTestId('staple-chip')).toHaveCount(2);

  // AI instructions persist too.
  await page.getByTestId('ai-instructions').fill('prefer versions we have bought before');
  await page.getByTestId('ai-instructions').blur();

  // Both survive a reload (device-local storage).
  await page.reload();
  await expect(page.getByTestId('staple-chip')).toHaveCount(2);
  await expect(page.getByTestId('shopping-prefs')).toContainText('salt');
  await expect(page.getByTestId('ai-instructions')).toHaveValue('prefer versions we have bought before');

  // Remove one staple → one chip remains, persisted.
  await page.getByTestId('staple-chip').filter({ hasText: 'salt' }).getByRole('button').click();
  await expect(page.getByTestId('staple-chip')).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId('staple-chip')).toHaveCount(1);
  await expect(page.getByTestId('staple-chip')).toContainText('Pepper');
});

// Phase 9: publishing corrections to the account needs a session — signed out,
// the block does not exist (never a dead control); the round trip is @live.
test('ingredient corrections: the publish/pull block is absent signed out', async ({ page }) => {
  await page.goto('/account.html');
  await expect(page.getByTestId('shopping-prefs')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('ingredient-alias-sync')).toHaveCount(0);
});

test('shopping prefs: substitutions add/remove, always-apply toggle persist (device-local)', async ({
  page,
}) => {
  await page.goto('/account.html');
  const section = page.getByTestId('shopping-prefs');
  await expect(section).toBeVisible({ timeout: 15_000 });
  await expect(section).toContainText('Substitutions');

  // Add a substitution via the from/to inputs (Enter on the second commits).
  await page.getByTestId('substitution-from').fill('ground hamburger');
  await page.getByTestId('substitution-to').fill('ground turkey');
  await page.getByTestId('substitution-add').click();
  // A blank side is dropped (no new chip).
  await page.getByTestId('substitution-from').fill('milk');
  await page.getByTestId('substitution-to').fill('');
  await page.getByTestId('substitution-to').press('Enter');
  await expect(page.getByTestId('substitution-chip')).toHaveCount(1);
  await expect(page.getByTestId('substitution-chip')).toContainText('ground turkey');
  // An ingredient the vocabulary does not know is refused WITH WORDS — a rule
  // keyed on nothing could never match, so it is never stored (no chip).
  await page.getByTestId('substitution-from').fill('xyzzy powder');
  await page.getByTestId('substitution-to').fill('anything');
  await page.getByTestId('substitution-add').click();
  await expect(page.getByTestId('substitution-unknown')).toBeVisible();
  await expect(page.getByTestId('substitution-unknown')).toContainText('doesn’t know “xyzzy powder”');
  await expect(page.getByTestId('substitution-chip')).toHaveCount(1);

  // Turn on "always apply".
  await page.getByTestId('substitutions-always').check();

  // Both survive a reload (device-local storage).
  await page.reload();
  await expect(page.getByTestId('substitution-chip')).toHaveCount(1);
  await expect(page.getByTestId('substitutions-always')).toBeChecked();

  // Remove the substitution → gone, persisted.
  await page.getByTestId('substitution-chip').getByRole('button').click();
  await expect(page.getByTestId('substitution-chip')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('substitution-chip')).toHaveCount(0);
});

// Danger zone (plan 2026-07-16-5): sign out + "Delete all arecipe data" both
// need a session, so the signed-out page renders NEITHER control (the flows
// themselves are unit-tested; the signed-in mount is proven @live).
test('signed-out account page shows no sign-out or delete-data controls', async ({ page }) => {
  await page.goto('/account.html');
  await expect(page.getByTestId('account-signed-out')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('account-danger')).toHaveCount(0);
  await expect(page.getByTestId('sign-out')).toHaveCount(0);
  await expect(page.getByTestId('delete-data')).toHaveCount(0);
});

test('calendar-publish section renders for everyone; enabling reveals config and persists', async ({
  page,
}) => {
  await page.goto('/account.html');
  const section = page.getByTestId('calendar-publish');
  await expect(section).toBeVisible({ timeout: 15_000 });
  await section.locator('summary').click(); // expand the <details>

  // The intro copy links "setup guide" before the feature is even enabled.
  const introGuide = page.getByTestId('calendar-guide-link-intro');
  await expect(introGuide).toBeVisible();
  await expect(introGuide).toHaveAttribute('href', './calendar-setup.html');

  // Config body stays hidden until the feature is enabled on this device.
  await expect(page.getByTestId('calendar-config')).toBeHidden();
  await page.getByTestId('calendar-enabled').check();
  await expect(page.getByTestId('calendar-config')).toBeVisible();
  await expect(page.getByTestId('calendar-repo')).toBeVisible();
  await expect(page.getByTestId('calendar-guide-link')).toBeVisible();

  // The enable toggle is device-local and survives a reload.
  await page.reload();
  await page.getByTestId('calendar-publish').locator('summary').click();
  await expect(page.getByTestId('calendar-enabled')).toBeChecked();
});
