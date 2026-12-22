// Meals planner — e2e wiring, run against the BUILT bundle.
// Phase 1 (route skeleton): the entry point (meals.html → meals.js → meals.ts
// main()) mounts the shared shell and shows the "Meals" heading. RED until the
// page + build registration exist; GREEN once the route is real and built.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { DEMO_BASE, servePreviewPath } from './helpers/demo-session.js';

// Phase 7: route arecipe's real feed reads to fixtures so the palette's Browse
// source (starter feed), the Cookbook source, and add-a-cook-by-handle all load
// hermetically — any DID resolves to one fake PDS that serves the recorded
// recipe list, re-uri'd per repo so cards are distinct.
const recipeList = () =>
  JSON.parse(
    readFileSync(new URL('../fixtures/atproto/listRecords-exchange.recipe.recipe.json', import.meta.url), 'utf8'),
  ) as { records: { uri: string; cid: string; value: { name: string } }[] };

const routeFeeds = async (page: Page): Promise<void> => {
  await page.route('https://plc.directory/**', async (route) => {
    const did = decodeURIComponent(route.request().url().split('/').pop() ?? '');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: did,
        service: [
          { id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://pds.test' },
        ],
      }),
    });
  });
  await page.route('https://pds.test/**', async (route) => {
    const repo = new URL(route.request().url()).searchParams.get('repo') ?? 'did:plc:x';
    const list = recipeList();
    for (const r of list.records) r.uri = r.uri.replace(/did:plc:[a-z0-9]+/, repo);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) });
  });
  await page.route('https://public.api.bsky.app/**', async (route) => {
    if (route.request().url().includes('resolveHandle')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ did: 'did:plc:handleadd' }) });
    } else {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    }
  });
};

// Phase 5 palette injection: the page reads an optional localStorage seed
// (`arecipe.meals.palette-seed`) as its default provider — inert in production
// (empty until Phase 7 wires the real Cookbook/Browse providers), seeded here.
type SeedItem = { uri: string; cid: string; name: string; cuisine?: string; category?: string };
const PALETTE: SeedItem[] = [
  { uri: 'at://did:plc:cook/exchange.recipe.recipe/lasagna', cid: 'bafylasagna', name: 'Lasagna' },
  { uri: 'at://did:plc:cook/exchange.recipe.recipe/tacos', cid: 'bafytacos', name: 'Tacos' },
];

const seedPalette = async (page: Page, items: SeedItem[] = PALETTE): Promise<void> => {
  await page.addInitScript((seed) => {
    try {
      localStorage.setItem('arecipe.meals.palette-seed', JSON.stringify(seed));
    } catch {
      /* private mode: the palette just stays empty */
    }
  }, items);
};

// UTC date helpers mirroring src/recipes/meal-plan-dates.ts. The start picker
// now enforces today-or-later (via `min`) and grounds the calendar on the exact
// chosen day, so date-anchored assertions compute their expected labels from a
// clock-relative start rather than hardcoding a (now potentially past) date.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const isoOf = (d: Date): string => d.toISOString().slice(0, 10);
const todayIso = (): string => isoOf(new Date());
const addDays = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoOf(d);
};
const shortDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};
const dayMonth = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};
// The next occurrence, on or after today, of a UTC weekday (0=Sun … 6=Sat).
const nextDow = (dow: number): string => {
  const t = todayIso();
  const cur = new Date(`${t}T00:00:00Z`).getUTCDay();
  return addDays(t, (dow - cur + 7) % 7);
};

test('plan.html mounts the shared shell and the plan builder (wiring)', async ({ page }) => {
  await page.goto('/plan.html');

  // Shell chrome came from mountShell: the shared topbar wordmark + tab bar.
  await expect(page.locator('header.topbar h1.wordmark')).toHaveText('arecipe');
  await expect(page.getByTestId('tab-browse')).toBeVisible();

  // Plan is the active tab and the page's own content is the builder.
  await expect(page.getByTestId('tab-plan')).toHaveClass(/tab--active/);
  await expect(page.getByTestId('builder')).toBeVisible();
});

test('meals.html mounts the Menu (published plans) view (wiring)', async ({ page }) => {
  await page.goto('/meals.html');

  // Menu is the active tab; the published-plans surface is the page content
  // (signed out it invites sign-in — asserted in its own test below).
  await expect(page.getByTestId('tab-meals')).toHaveClass(/tab--active/);
  await expect(page.getByTestId('published-plans')).toBeVisible();
});

test('the mobile bottom bar fits a narrow phone without horizontal overflow (Phase 2 risk)', async ({
  page,
}) => {
  // The mobile tab bar is a no-wrap flex row, so the tabs must still fit a
  // small phone. iPhone SE width.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/meals.html');

  // The four primary destinations are present and the active one is Menu.
  // Reference is desktop-only: still in the DOM (it IS a tab on wide screens)
  // but hidden from the mobile thumb row — reached via the open-book quick
  // links on recipe/editor/Alchemy instead.
  for (const id of ['tab-browse', 'tab-cookbook', 'tab-plan', 'tab-meals']) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expect(page.getByTestId('tab-reference')).toBeHidden();
  await expect(page.getByTestId('tab-meals')).toHaveClass(/tab--active/);

  // The tab bar must not overflow its own width (no clipped/scrolled tabs).
  const overflow = await page.locator('nav.tabs').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1); // ≤1px sub-pixel tolerance
});

test('tap-to-place: arm a recipe, place it on a day, persist across reload, clear, add a week', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  // The seeded palette renders as tappable chips.
  const lasagna = page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' });
  await expect(lasagna).toBeVisible();

  // Arm Lasagna, then place it on Tuesday (Mon=0, Tue=1) of week 1.
  await lasagna.click();
  const tue = page.getByTestId('week-row').first().getByTestId('day-slot').nth(1);
  await tue.click();
  await expect(tue.getByTestId('slot-filled')).toHaveText('Lasagna');

  // Persist across reload: the local store is the buffer (the PDS record is P9).
  await page.reload();
  const tueAfter = page.getByTestId('week-row').first().getByTestId('day-slot').nth(1);
  await expect(tueAfter.getByTestId('slot-filled')).toHaveText('Lasagna');

  // Clear the slot with its × control.
  await tueAfter.getByTestId('slot-clear').click();
  await expect(tueAfter.getByTestId('slot-filled')).toHaveCount(0);

  // A single-week plan shows no Remove (you can't remove the only week).
  await expect(page.getByTestId('remove-week')).toHaveCount(0);

  // Add a second week — now Remove appears (on both weeks).
  await page.getByTestId('add-week').click();
  await expect(page.getByTestId('week-row')).toHaveCount(2);
  await expect(page.getByTestId('remove-week')).toHaveCount(2);
});

// Reset-surface v3: the meals reset is a text button reading "Reset", styled
// like Publish (the shared .plan-publish-btn footprint + rust fill). The confirm
// gate is unchanged (covered below); this only pins the control's shape.
test('reset control is a "Reset" text button styled like Publish', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  const reset = page.getByTestId('reset-plan');
  await expect(reset).toBeVisible();
  await expect(reset).toHaveText('Reset');
  await expect(reset).toHaveAttribute('aria-label', 'Reset plan');
  await expect(reset).toHaveAttribute('title', 'Reset plan');
  // Styled like Publish: shares the enamel .button base and the .plan-reset-btn
  // rust footprint, and is no longer the icon-only glyph.
  expect(await reset.evaluate((n) => n.classList.contains('button'))).toBe(true);
  expect(await reset.evaluate((n) => n.classList.contains('plan-reset-btn'))).toBe(true);
  expect(await reset.evaluate((n) => n.classList.contains('reset-icon-btn'))).toBe(false);
  expect(await reset.evaluate((n) => n.querySelector('svg'))).toBeNull();
  // Same rust fill as the Publish button (styled-like-Publish check).
  const publish = page.getByTestId('publish-plan');
  const resetBg = await reset.evaluate((n) => getComputedStyle(n).backgroundColor);
  const publishBg = await publish.evaluate((n) => getComputedStyle(n).backgroundColor);
  expect(resetBg).toBe(publishBg);
});

test('reset: clears the plan back to one empty week (inline confirm; cancel is safe)', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  // Build some state: two weeks with a placed recipe.
  await page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' }).click();
  await page.getByTestId('week-row').first().getByTestId('day-slot').first().click();
  await page.getByTestId('add-week').click();
  await expect(page.getByTestId('week-row')).toHaveCount(2);
  await expect(page.getByTestId('slot-filled').first()).toBeVisible();

  // Reset → Cancel leaves everything intact.
  await page.getByTestId('reset-plan').click();
  await page.getByTestId('reset-cancel').click();
  await expect(page.getByTestId('week-row')).toHaveCount(2);
  await expect(page.getByTestId('slot-filled').first()).toBeVisible();

  // Reset → Confirm clears the plan: one empty week, nothing placed.
  await page.getByTestId('reset-plan').click();
  await page.getByTestId('reset-confirm').click();
  await expect(page.getByTestId('week-row')).toHaveCount(1);
  await expect(page.getByTestId('slot-filled')).toHaveCount(0);
});

test('repeat planned weeks: duplicates the whole plan (meals and all) instead of adding a blank week', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  // Place Lasagna on Monday (day 0) of week 1.
  await page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' }).click();
  await page.getByTestId('week-row').first().getByTestId('day-slot').first().click();
  await expect(
    page.getByTestId('week-row').first().getByTestId('slot-filled'),
  ).toHaveText('Lasagna');

  // "Repeat weeks" appends a copy of the current plan (week 1 → 1 + 2),
  // and the copy carries the same placed meal.
  await page.getByTestId('repeat-weeks').click();
  await expect(page.getByTestId('week-row')).toHaveCount(2);
  await expect(page.getByTestId('week-row').nth(1).getByTestId('slot-filled')).toHaveText(
    'Lasagna',
  );
});

// Unified view: the planner IS the calendar — week and day headers carry the
// real dates, so the old standalone "Calendar" preview (and its empty-state
// placeholder) is gone from the plan page. The shared read-only view keeps its
// own calendar (covered below).
test('plan page has no separate calendar preview section', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  await expect(page.getByTestId('builder')).toBeVisible();
  await expect(page.getByTestId('calendar')).toHaveCount(0);
  await expect(page.getByTestId('calendar-empty')).toHaveCount(0);
  await expect(page.getByTestId('cal-week')).toHaveCount(0);
  // The start-date control moved up: it now lives inside the builder, ABOVE the
  // first week block.
  const startInBuilder = page.getByTestId('builder').getByTestId('plan-start-date');
  await expect(startInBuilder).toBeVisible();
  const startY = (await startInBuilder.boundingBox())?.y ?? Infinity;
  const week1Y = (await page.getByTestId('week-row').first().boundingBox())?.y ?? 0;
  expect(startY).toBeLessThan(week1Y);
});

test('grounded weeks: headers carry the date span, day cards the real dates, continuing week over week', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  const start = nextDow(1); // a Monday on or after today
  await page.getByTestId('plan-start-date').fill(start);
  // Week header reads "Week 1 (Mon-date – Sun-date)".
  await expect(page.locator('.week-name').first()).toHaveText(
    `Week 1 (${shortDate(start)} – ${shortDate(addDays(start, 6))})`,
  );
  // Day cards stamp the day of week AND the date: "Mon M/D", "Tue M/D".
  const week1 = page.getByTestId('week-row').first();
  await expect(week1.getByTestId('day-slot').nth(0)).toContainText(`Mon ${dayMonth(start)}`);
  await expect(week1.getByTestId('day-slot').nth(1)).toContainText(`Tue ${dayMonth(addDays(start, 1))}`);
  await expect(week1.getByTestId('day-slot').nth(6)).toContainText(`Sun ${dayMonth(addDays(start, 6))}`);

  // A second week continues from the start (+7 days), no barrier between weeks.
  await page.getByTestId('add-week').click();
  const w2 = addDays(start, 7);
  await expect(page.locator('.week-name').nth(1)).toHaveText(
    `Week 2 (${shortDate(w2)} – ${shortDate(addDays(start, 13))})`,
  );
  await expect(
    page.getByTestId('week-row').nth(1).getByTestId('day-slot').first(),
  ).toContainText(`Mon ${dayMonth(w2)}`);

  // Clearing the anchor returns the headers to the abstract labels.
  await page.getByTestId('plan-start-date').fill('');
  await expect(page.locator('.week-name').first()).toHaveText('Week 1');
  await expect(week1.getByTestId('day-slot').first()).toContainText('Mon');
  await expect(week1.getByTestId('day-slot').first()).not.toContainText(dayMonth(start));
});

test('start picker uses the exact chosen day (any weekday) and syncs the calendar + URL', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  // Place a recipe FIRST — re-anchoring must never wipe placements.
  await page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' }).click();
  await page.getByTestId('week-row').first().getByTestId('day-slot').nth(1).click();
  await expect(page.getByTestId('slot-filled')).toHaveText('Lasagna');

  // Pick a Wednesday — the calendar now STARTS on that Wednesday (no snapping
  // back to Monday), so day 0 is the Wednesday and day 1 the Thursday after it.
  const wed = nextDow(3);
  await page.getByTestId('plan-start-date').fill(wed);
  await expect(page.getByTestId('plan-start-date')).toHaveValue(wed);
  await expect(page.locator('.week-name').first()).toHaveText(
    `Week 1 (${shortDate(wed)} – ${shortDate(addDays(wed, 6))})`,
  );
  const week1 = page.getByTestId('week-row').first();
  await expect(week1.getByTestId('day-slot').nth(0)).toContainText(`Wed ${dayMonth(wed)}`);
  await expect(week1.getByTestId('day-slot').nth(1)).toContainText(`Thu ${dayMonth(addDays(wed, 1))}`);

  // Non-destructive shift: the placed recipe survives the re-anchor.
  await expect(page.getByTestId('slot-filled')).toHaveText('Lasagna');

  // The chosen start rides the URL (?start=) for shareable/refreshable state…
  await expect(page).toHaveURL(new RegExp(`[?&]start=${wed}`));

  // …and persists locally: a plain reload retains both the date and the meal.
  await page.goto('/plan.html');
  await expect(page.getByTestId('plan-start-date')).toHaveValue(wed);
  await expect(page.getByTestId('slot-filled')).toHaveText('Lasagna');
});

test('?start= in the URL grounds the plan on load, on the exact date (any weekday)', async ({ page }) => {
  await seedPalette(page);
  // A Saturday in the query — the page adopts it verbatim (no Monday snap).
  const sat = nextDow(6);
  await page.goto(`/plan.html?start=${sat}`);
  await expect(page.getByTestId('plan-start-date')).toHaveValue(sat);
  await expect(page.locator('.week-name').first()).toHaveText(
    `Week 1 (${shortDate(sat)} – ${shortDate(addDays(sat, 6))})`,
  );
  await expect(
    page.getByTestId('week-row').first().getByTestId('day-slot').nth(0),
  ).toContainText(`Sat ${dayMonth(sat)}`);
});

test('start picker cannot be set before today (min = today)', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  await expect(page.getByTestId('plan-start-date')).toHaveAttribute('min', todayIso());
});

test('today’s day card carries the is-today highlight', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  // Anchor the plan on today so day 0 IS today (a plan may start on any day).
  await page.getByTestId('plan-start-date').fill(todayIso());
  const days = page.getByTestId('week-row').first().getByTestId('day-slot');
  await expect(days.nth(0)).toHaveClass(/is-today/);
  // Exactly one card is "today".
  await expect(page.locator('.day.is-today')).toHaveCount(1);
});

// Week-actions layout: "+ Add" leads on the left with "⧉ Repeat" right-aligned
// on the same row; the plan Reset now rides the start row, right-aligned beside
// the "Starts" date picker (it used to sit in the week-actions row).
test('week-actions: Add on the left, Repeat right-aligned; Reset rides the start row', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  const add = page.getByTestId('add-week');
  const repeat = page.getByTestId('repeat-weeks');
  await expect(add).toBeVisible();
  await expect(repeat).toBeVisible();
  const [addBox, repeatBox, rowBox] = await Promise.all([
    add.boundingBox(),
    repeat.boundingBox(),
    page.locator('.week-actions').boundingBox(),
  ]);
  // Same line (vertical overlap): Add hugs the row's left edge, Repeat its right.
  expect(addBox!.y).toBeLessThan(repeatBox!.y + repeatBox!.height);
  expect(repeatBox!.y).toBeLessThan(addBox!.y + addBox!.height);
  expect(addBox!.x).toBeLessThan(rowBox!.x + 8);
  expect(repeatBox!.x + repeatBox!.width).toBeGreaterThan(rowBox!.x + rowBox!.width - 8);

  // Reset moved up into the start row (right-aligned, same line as the picker);
  // it's gone from the week-actions and controls rows.
  const reset = page.locator('.plan-start [data-testid="reset-plan"]');
  await expect(reset).toBeVisible();
  await expect(page.locator('.week-actions [data-testid="reset-plan"]')).toHaveCount(0);
  await expect(page.locator('.meals-controls [data-testid="reset-plan"]')).toHaveCount(0);
  const [resetBox, startBox, startRowBox] = await Promise.all([
    reset.boundingBox(),
    page.getByTestId('plan-start-date').boundingBox(),
    page.locator('.plan-start').boundingBox(),
  ]);
  expect(resetBox!.y).toBeLessThan(startBox!.y + startBox!.height);
  expect(startBox!.y).toBeLessThan(resetBox!.y + resetBox!.height);
  expect(resetBox!.x + resetBox!.width).toBeGreaterThan(
    startRowBox!.x + startRowBox!.width - 8,
  );
});

// The start control's label is just "Starts", stacked ABOVE its date input and
// left-justified over it.
test('start control is labeled plainly "Starts", above the date input', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  await expect(page.locator('.plan-start-label')).toHaveText('Starts');
  const [labelBox, inputBox] = await Promise.all([
    page.locator('.plan-start-label').boundingBox(),
    page.getByTestId('plan-start-date').boundingBox(),
  ]);
  // Label bottom is at/above the input top (stacked), and left edges align.
  expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(inputBox!.y + 2);
  expect(Math.abs(labelBox!.x - inputBox!.x)).toBeLessThanOrEqual(2);
});

// The per-day cap moved next to the "Starts" picker and was renamed "Per Day",
// with its label stacked above the dropdown.
test('Per Day cap sits beside the Starts picker, its label above the dropdown', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  await expect(page.locator('.meals-perday-label')).toHaveText('Per Day');
  const select = page.getByTestId('meals-per-day');
  await expect(select).toBeVisible();
  const [selBox, labelBox, startBox] = await Promise.all([
    select.boundingBox(),
    page.locator('.meals-perday-label').boundingBox(),
    page.getByTestId('plan-start-date').boundingBox(),
  ]);
  // Label above the dropdown, left-aligned over it.
  expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(selBox!.y + 2);
  expect(Math.abs(labelBox!.x - selBox!.x)).toBeLessThanOrEqual(2);
  // The dropdown sits to the RIGHT of the Starts date input, on the same row.
  expect(selBox!.x).toBeGreaterThan(startBox!.x);
  expect(selBox!.y).toBeLessThan(startBox!.y + startBox!.height);
  expect(startBox!.y).toBeLessThan(selBox!.y + selBox!.height);
});

// Repeat is now icon-only (⧉) and sized to match the Publish button below it.
test('Repeat button shows only its icon and matches the Publish button size', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  const repeat = page.getByTestId('repeat-weeks');
  await expect(repeat).toHaveText('⧉');
  await expect(repeat).toHaveAttribute('aria-label', /repeat/i);
  const [repeatBox, publishBox] = await Promise.all([
    repeat.boundingBox(),
    page.getByTestId('publish-plan').boundingBox(),
  ]);
  expect(repeatBox).not.toBeNull();
  expect(publishBox).not.toBeNull();
  expect(Math.abs(repeatBox!.width - publishBox!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(repeatBox!.height - publishBox!.height)).toBeLessThanOrEqual(1);
});

test('drag (desktop): drag a palette chip onto a day places it; drag a filled slot moves it', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  const lasagna = page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' });
  const week1 = page.getByTestId('week-row').first();
  const mon = week1.getByTestId('day-slot').nth(0);
  const wed = week1.getByTestId('day-slot').nth(2);

  // Drag the palette chip onto Monday — same placement as tapping.
  await lasagna.dragTo(mon);
  await expect(mon.getByTestId('slot-filled')).toHaveText('Lasagna');

  // Drag the placed meal from Monday onto Wednesday — a move (source clears).
  await mon.getByTestId('day-meal').dragTo(wed);
  await expect(wed.getByTestId('slot-filled')).toHaveText('Lasagna');
  await expect(mon.getByTestId('slot-filled')).toHaveCount(0);
});

test('multi-meal: several recipes stack on one day and all show on the calendar', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  const mon = page.getByTestId('week-row').first().getByTestId('day-slot').first();

  // Arm + place Lasagna, then arm + place Tacos on the SAME day — both stack.
  await page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' }).click();
  await mon.click();
  await page.getByTestId('palette-chip').filter({ hasText: 'Tacos' }).click();
  await mon.click();
  await expect(mon.getByTestId('slot-filled')).toHaveCount(2);

  // Both survive a reload (the local buffer holds the meals list).
  await page.reload();
  const monAfter = page.getByTestId('week-row').first().getByTestId('day-slot').first();
  await expect(monAfter.getByTestId('slot-filled')).toHaveCount(2);
  await expect(monAfter).toContainText('Lasagna');
  await expect(monAfter).toContainText('Tacos');
});

// Per-week day-layout toggle: each week header carries a switch on its LEFT
// edge that flips THAT week's days between the horizontal 7-column grid and a
// vertical stack. The glyph reflects the current mode; tapping swaps it.
test('week layout toggle flips a single week between columns and stacked rows', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  const week1 = page.getByTestId('week-row').first();
  const toggle = week1.getByTestId('week-layout-toggle');
  await expect(toggle).toBeVisible();

  // It sits on the LEFT of the week head, at/left of the "Week 1" name.
  const [toggleBox, nameBox] = await Promise.all([
    toggle.boundingBox(),
    week1.locator('.week-name').boundingBox(),
  ]);
  expect(toggleBox!.x).toBeLessThanOrEqual(nameBox!.x + 1);

  const dayBoxes = async (): Promise<[NonNullable<Awaited<ReturnType<typeof toggle.boundingBox>>>, NonNullable<Awaited<ReturnType<typeof toggle.boundingBox>>>]> => {
    const days = week1.getByTestId('day-slot');
    const [a, b] = await Promise.all([days.nth(0).boundingBox(), days.nth(1).boundingBox()]);
    return [a!, b!];
  };

  // Default = horizontal columns: Mon and Tue sit side by side on one row.
  let [mon, tue] = await dayBoxes();
  expect(tue.x).toBeGreaterThan(mon.x + 4); // Tue to the right of Mon
  expect(tue.y).toBeLessThan(mon.y + mon.height); // same row (vertical overlap)
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // Tap → the week's days stack vertically (Tue below Mon, left edges aligned).
  await toggle.click();
  [mon, tue] = await dayBoxes();
  expect(tue.y).toBeGreaterThan(mon.y + mon.height - 1); // Tue below Mon
  expect(Math.abs(tue.x - mon.x)).toBeLessThanOrEqual(2); // left edges align
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // Tap again → back to columns.
  await toggle.click();
  [mon, tue] = await dayBoxes();
  expect(tue.x).toBeGreaterThan(mon.x + 4);
  expect(tue.y).toBeLessThan(mon.y + mon.height);
});

test('each week block has its own toggle — flipping one leaves the other in columns', async ({
  page,
}) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  // Add a second week so there are two independent blocks.
  await page.getByTestId('add-week').click();
  const weeks = page.getByTestId('week-row');
  await expect(weeks).toHaveCount(2);

  const isStacked = async (week: ReturnType<typeof weeks.nth>): Promise<boolean> => {
    const days = week.getByTestId('day-slot');
    const [a, b] = await Promise.all([days.nth(0).boundingBox(), days.nth(1).boundingBox()]);
    return b!.y > a!.y + a!.height - 1;
  };

  // Flip only week 1 to stacked; week 2 stays in columns.
  await weeks.nth(0).getByTestId('week-layout-toggle').click();
  expect(await isStacked(weeks.nth(0))).toBe(true);
  expect(await isStacked(weeks.nth(1))).toBe(false);
});

test('meals/day cap: lowering it to 1 blocks adding a second meal', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');

  // Set the cap to 1 up front.
  await page.getByTestId('meals-per-day').selectOption('1');

  const mon = page.getByTestId('week-row').first().getByTestId('day-slot').first();
  await page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' }).click();
  await mon.click();
  await expect(mon.getByTestId('slot-filled')).toHaveCount(1);

  // A second placement on the full day is a no-op (still one meal).
  await page.getByTestId('palette-chip').filter({ hasText: 'Tacos' }).click();
  await mon.click();
  await expect(mon.getByTestId('slot-filled')).toHaveCount(1);
  await expect(mon.getByTestId('slot-filled')).toHaveText('Lasagna');

  // The cap survives a reload (persisted on the plan).
  await page.reload();
  await expect(page.getByTestId('meals-per-day')).toHaveValue('1');
});

test('a placed meal is labelled with the recipe’s own category ("Breakfast: …")', async ({ page }) => {
  await seedPalette(page, [
    { uri: 'at://did:plc:cook/exchange.recipe.recipe/oatmeal', cid: 'bafyo', name: 'Oatmeal', category: 'breakfast' },
  ]);
  await page.goto('/plan.html');

  await page.getByTestId('palette-chip').filter({ hasText: 'Oatmeal' }).click();
  await page.getByTestId('week-row').first().getByTestId('day-slot').first().click();

  // The placed slot reads "Breakfast: Oatmeal" (label from recipeCategory).
  await expect(page.getByTestId('slot-filled')).toHaveText('Breakfast: Oatmeal');
});

test('mobile: expand a day by its header, then Clear day removes its meals', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await seedPalette(page);
  await page.goto('/plan.html');

  const mon = page.getByTestId('week-row').first().getByTestId('day-slot').first();
  await page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' }).click();
  await mon.click();
  await expect(mon.getByTestId('slot-filled')).toHaveCount(1);

  // Nothing armed → tapping the day toggles the expanded editing panel, where
  // "Clear day" appears and wipes the day in one tap.
  await expect(mon.getByTestId('clear-day')).toHaveCount(0);
  await mon.click();
  await expect(mon.getByTestId('clear-day')).toBeVisible();
  await mon.getByTestId('clear-day').click();
  await expect(mon.getByTestId('slot-filled')).toHaveCount(0);
});

test('palette: Browse loads capped, type-ahead searches the full set, switch toggles', async ({
  page,
}) => {
  await routeFeeds(page);
  await page.goto('/plan.html'); // signed out → Browse is the default source

  // Browse populates the palette, but the display is BOUNDED so it can't run
  // down half the page; the routed fixtures exceed the cap, so a hint shows the
  // total and points at the filter.
  const chips = page.getByTestId('palette-chip');
  await expect(chips.first()).toBeVisible();
  const initialCount = await chips.count();
  expect(initialCount).toBeGreaterThan(0);
  expect(initialCount).toBeLessThanOrEqual(10);
  // The pager hint shows the current window ("Showing 1–10 of N") with arrows.
  await expect(page.getByTestId('palette-hint')).toContainText(/Showing 1[–-]\d+ of \d+/);

  // Forward arrow advances to the next page (a browser can cycle the set).
  await page.getByTestId('palette-next').click();
  await expect(page.getByTestId('palette-hint')).toContainText(/Showing 11[–-]\d+ of \d+/);
  // Back arrow returns to the first page.
  await page.getByTestId('palette-prev').click();
  await expect(page.getByTestId('palette-hint')).toContainText(/Showing 1[–-]\d+ of \d+/);

  // Type-ahead searches the whole loaded set (beyond the capped display); while
  // filtering, the pager hides (the query already narrows).
  const filter = page.getByTestId('palette-filter');
  await filter.fill('zzzznomatch');
  await expect(chips).toHaveCount(0);
  await filter.fill('Ham');
  await expect(chips.first()).toBeVisible();
  await expect(page.getByTestId('palette-next')).toBeHidden();
  await filter.fill('');

  // Source switch: Browse active by default; clicking My Cookbook toggles it.
  await expect(page.getByTestId('source-browse')).toHaveClass(/src-btn--active/);
  await page.getByTestId('source-cookbook').click();
  await expect(page.getByTestId('source-cookbook')).toHaveClass(/src-btn--active/);
  await expect(page.getByTestId('source-browse')).not.toHaveClass(/src-btn--active/);
  // Signed out there is no cookbook to plan from: say so, with the way in.
  await expect(page.getByTestId('palette-signin')).toBeVisible();
  await expect(page.getByTestId('palette-signin').getByRole('link')).toHaveAttribute('href', /signin\.html$/);
  // Back on Browse the prompt is gone and the recipes are back.
  await page.getByTestId('source-browse').click();
  await expect(page.getByTestId('palette-signin')).toHaveCount(0);
  await expect(chips.first()).toBeVisible();

  // Add-a-cook moved to the Browse tab — the palette carries no handle input.
  await expect(page.getByTestId('palette-handle-input')).toHaveCount(0);
  await expect(page.getByTestId('palette-handle-add')).toHaveCount(0);
});

test('shared view: ?mealplan=&user= renders a read-only, dated calendar linking each meal', async ({
  page,
}) => {
  const OWNER = 'did:plc:planowner00000000000000';
  await page.route('https://plc.directory/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: OWNER,
        service: [
          { id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://pds.test' },
        ],
      }),
    }),
  );
  await page.route('https://pds.test/**', async (route) => {
    if (new URL(route.request().url()).pathname.includes('getRecord')) {
      const value = {
        $type: 'app.arecipe.mealPlan',
        name: 'Shared Week',
        startDate: '2026-07-13',
        createdAt: '2026-07-10T00:00:00.000Z',
        updatedAt: '2026-07-10T00:00:00.000Z',
        weeks: [
          {
            repeat: 1,
            days: [
              {
                recipe: { uri: 'at://did:plc:cook/exchange.recipe.recipe/lasagna', cid: 'bafylasagna' },
                name: 'Lasagna',
              },
              ...Array.from({ length: 6 }, () => ({})),
            ],
          },
        ],
      };
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ uri: `at://${OWNER}/app.arecipe.mealPlan/plan-1`, value }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ records: [] }) });
  });

  await page.goto(`/meals.html?mealplan=plan-1&user=${encodeURIComponent(OWNER)}`);

  // The shared, read-only surface: the plan titled by its DATE RANGE (not the
  // generic name) + calendar, and NO planner.
  await expect(page.getByTestId('shared-plan')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Jul 13 – Jul 19' })).toBeVisible();
  await expect(page.getByTestId('palette')).toHaveCount(0);
  await expect(page.getByTestId('builder')).toHaveCount(0);

  // Anchored on 2026-07-13 → the week label carries real dates.
  await expect(page.getByTestId('cal-week').first()).toContainText('Jul 13');

  // Each placed meal links to its recipe.
  const meal = page.getByTestId('shared-meal').filter({ hasText: 'Lasagna' });
  await expect(meal).toHaveCount(1);
  await expect(meal).toHaveAttribute('href', /recipe\.html\?u=/);
});

test('shared view: a link without a user param explains what is missing', async ({ page }) => {
  await page.goto('/meals.html?mealplan=plan-1');
  await expect(page.getByTestId('shared-plan')).toContainText('needs a “user”', { timeout: 15_000 });
});

test('Menu (published), signed out: a Sign in button, and a way straight to Plan', async ({ page }) => {
  // Menu is the default meals.html view and its own top-level tab. Signed out
  // it can't list plans, so it says what the tab is, carries a real Sign in
  // button (owner report 2026-12-22: it said "sign in" with nothing to press),
  // and offers the Plan builder so a signed-out cook doesn't hit a dead end.
  await page.goto('/meals.html');
  const gate = page.getByTestId('menu-signed-out');
  await expect(gate).toBeVisible({ timeout: 15_000 });
  await expect(gate.getByTestId('menu-signin')).toHaveAttribute('href', /signin\.html$/);
  await expect(page.getByTestId('start-planning')).toHaveAttribute('href', /plan\.html$/);
  // Centred in its box, like the Cookbook's signed-out page.
  const [button, box] = await Promise.all([gate.getByTestId('menu-signin').boundingBox(), gate.boundingBox()]);
  const boxCentre = box!.x + box!.width / 2;
  expect(button!.x).toBeLessThan(boxCentre);
  expect(button!.x + button!.width).toBeGreaterThan(box!.x + box!.width * 0.3);
});

test('edit route lives on plan.html; signed out it invites sign-in and links back to Menu', async ({
  page,
}) => {
  // ?edit=<rkey> is the staged-edit entry point (the builder) — signed-in only
  // (publishing back needs the account). Signed out it explains and offers the
  // way back to Menu instead of mounting the planner.
  await page.goto('/plan.html?edit=some-rkey');
  await expect(page.getByTestId('edit-plan')).toContainText('Sign in', { timeout: 15_000 });
  await expect(page.getByTestId('plans-back')).toHaveAttribute('href', /meals\.html$/);
});

test('a staged edit copy never becomes the plain planner working plan', async ({ page }) => {
  // A staged copy (editOf set) exists in the local store, newer than anything
  // else. The plain planner must NOT adopt it — otherwise its write-through
  // would live-edit the published record. It opens a fresh working plan instead.
  await seedPalette(page);
  await page.addInitScript(() => {
    const staged = {
      id: 'staged-1',
      name: 'My meal plan',
      editOf: 'pub-1',
      mealsPerDay: 3,
      updatedAt: new Date().toISOString(),
      weeks: [
        {
          repeat: 1,
          days: [
            { meals: [{ recipe: { uri: 'at://did:plc:cook/exchange.recipe.recipe/x', cid: 'bafyx', name: 'Staged Dish' } }] },
            ...Array.from({ length: 6 }, () => ({ meals: [] })),
          ],
        },
      ],
    };
    try {
      localStorage.setItem('arecipe.mealplans.v1', JSON.stringify({ 'staged-1': staged }));
    } catch {
      /* private mode */
    }
  });
  await page.goto('/plan.html');
  await expect(page.getByTestId('builder')).toBeVisible();
  await expect(page.getByTestId('slot-filled')).toHaveCount(0); // fresh plan, not the staged copy
});

test('taste preference: a "never" cuisine hides matching palette recipes (Meals)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'taste-preference',
      JSON.stringify({ only: { cuisine: [], category: [] }, never: { cuisine: ['mexican'], category: [] } }),
    );
  });
  await seedPalette(page, [
    { uri: 'at://did:plc:cook/exchange.recipe.recipe/lasagna', cid: 'bafylasagna', name: 'Lasagna', cuisine: 'italian' },
    { uri: 'at://did:plc:cook/exchange.recipe.recipe/tacos', cid: 'bafytacos', name: 'Tacos', cuisine: 'mexican' },
  ]);
  await page.goto('/plan.html');
  await expect(page.getByTestId('palette-chip').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('palette-chip').filter({ hasText: 'Lasagna' })).toHaveCount(1);
  // "Never: Mexican" hides the taco chip from the placeable palette.
  await expect(page.getByTestId('palette-chip').filter({ hasText: 'Tacos' })).toHaveCount(0);
});

// The reset-on-publish toggle is gone — publishing always starts a fresh plan
// (the old default). Publish stands alone, right-aligned on its row.
test('publish row: no reset-on-publish toggle, Publish right-aligned', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  await expect(page.getByTestId('reset-on-publish')).toHaveCount(0);
  const publish = page.getByTestId('publish-plan');
  await expect(publish).toBeVisible();
  const [pubBox, rowBox] = await Promise.all([
    publish.boundingBox(),
    page.locator('.plan-publish-row').boundingBox(),
  ]);
  expect(pubBox!.x + pubBox!.width).toBeGreaterThan(rowBox!.x + rowBox!.width - 8);
});

// Symmetry: the shopping-list cart sits directly below "+ Add" and mirrors its
// size — same width, same height.
test('shopping cart button matches the Add button box', async ({ page }) => {
  await seedPalette(page);
  await page.goto('/plan.html');
  const [cartBox, addBox] = await Promise.all([
    page.getByTestId('shopping-list-open').boundingBox(),
    page.getByTestId('add-week').boundingBox(),
  ]);
  expect(cartBox).not.toBeNull();
  expect(addBox).not.toBeNull();
  expect(Math.abs(cartBox!.width - addBox!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(cartBox!.height - addBox!.height)).toBeLessThanOrEqual(1);
});

test('planner start-date defaults to the next Monday for a fresh plan (D7)', async ({ page }) => {
  await page.goto('/plan.html');
  const value = await page.getByTestId('plan-start-date').inputValue();
  expect(value).not.toBe('');
  // The default is always a Monday (UTC day 1).
  expect(new Date(`${value}T00:00:00Z`).getUTCDay()).toBe(1);
});

// The "resume your plan" notice is for an account with plans to resume. With
// nothing to offer it must take no space: its flex layout used to defeat the
// hidden attribute and leave an empty bordered bar at the top of the Plan page.
test('the Plan page shows no resume notice when there is nothing to resume', async ({ page }) => {
  await page.goto('/plan.html');
  await expect(page.getByTestId('builder')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('recovery-notice')).toBeHidden();
});

// The chip mirrors YOUR published plans to a calendar, so it needs a session.
// Signed out it used to read "Calendar: synced ✓" beside a Resync button that
// had nothing to sync (owner report 2026-12-22).
test('calendar sync chip: never shown signed out, even when enabled on this device (D9)', async ({ page }) => {
  await page.goto('/meals.html');
  await expect(page.getByTestId('menu-signed-out')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('calendar-sync-status')).toBeHidden();

  await page.addInitScript(() => {
    localStorage.setItem(
      'arecipe.calendar-publish.v1',
      JSON.stringify({ enabled: true, repo: 'me/cal', path: 'meals.ics' }),
    );
  });
  await page.reload();
  await expect(page.getByTestId('menu-signed-out')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('calendar-sync-status')).toBeHidden();
  await expect(page.getByTestId('calendar-resync')).toHaveCount(0);
});

test('calendar sync chip: with a session and the feature on, it sits upper right of the Menu header (D9)', async ({
  page,
}) => {
  // Signed in through the preview-only demo session (helpers/demo-session.ts).
  await servePreviewPath(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'arecipe.calendar-publish.v1',
      JSON.stringify({ enabled: true, repo: 'me/cal', path: 'meals.ics' }),
    );
  });
  await page.goto(`${DEMO_BASE}/meals.html?demo`);
  const chip = page.getByTestId('calendar-sync-status');
  await expect(chip).toBeVisible({ timeout: 15_000 });
  await expect(chip).toContainText('Calendar');
  await expect(page.getByTestId('calendar-resync')).toBeVisible();
  await expect(page.getByTestId('menu-signed-out')).toHaveCount(0);
  const [chipBox, headerBox] = await Promise.all([
    chip.boundingBox(),
    page.locator('.meals-header').boundingBox(),
  ]);
  // Upper right: the chip's right edge sits at the header's right edge.
  expect(chipBox!.x + chipBox!.width).toBeGreaterThan(headerBox!.x + headerBox!.width - 8);
});

test('calendar sync chip: a session alone does not show it; the feature must be on (D9)', async ({ page }) => {
  await servePreviewPath(page);
  await page.goto(`${DEMO_BASE}/meals.html?demo`);
  await expect(page.getByTestId('published-plans')).not.toContainText('loading', { timeout: 15_000 });
  await expect(page.getByTestId('menu-signed-out')).toHaveCount(0);
  await expect(page.getByTestId('calendar-sync-status')).toBeHidden();
});

test('calendar sync chip no longer rides the Plan builder header (moved to Menu)', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'arecipe.calendar-publish.v1',
      JSON.stringify({ enabled: true, repo: 'me/cal', path: 'meals.ics' }),
    ),
  );
  await page.goto('/plan.html');
  await expect(page.getByTestId('builder')).toBeVisible();
  await expect(page.getByTestId('calendar-sync-status')).toHaveCount(0);
});
