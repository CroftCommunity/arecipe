// Declared equals recorded (plans/2026-12-04-plan-usage-counts.md, phase 2). A page, a
// feature and one of arecipe's own timings is recorded by a line of app code that names it,
// so its name must appear as a quoted literal somewhere in src/ outside the registry; and
// any quoted string in src/ shaped like a counter name must be declared. The scan looks for
// the literal, not a call: meals.ts picks 'page_meals' or 'page_plan' from the path, and a
// name can pass through a helper.
//
// Not seen here, because the library names them and no app code does: the three common
// timings (time_load, time_fcp, time_lcp), the region (active_day) and the moves (nav_…).
// Each is proven by an e2e instead (tests/e2e/usage-kinds.spec.ts).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REGISTRY } from '../../../src/tally/registry.js';

const SRC = join(__dirname, '..', '..', '..', 'src');
const REGISTRY_FILE = join(SRC, 'tally', 'registry.ts');
const COMMON_TIMINGS = ['time_load', 'time_fcp', 'time_lcp'];

/** Declared, and not yet recorded by any app code. Shrinks to empty by the end of phase 5. */
const NOT_YET_RECORDED: readonly string[] = [
  'page_browse', 'page_cookbook', 'page_recipe', 'page_dish', 'page_plan', 'page_meals', 'page_timers',
  'page_editor', 'page_mine', 'page_archive', 'page_reference', 'page_settings', 'page_account',
  'page_signin', 'page_guide', 'page_changelog', 'page_usage',
  'feature_search', 'feature_filter', 'feature_cook_focus', 'feature_share', 'feature_plan_add',
  'feature_timer_start', 'feature_draft_save', 'feature_publish', 'feature_guide_jump', 'feature_theme_toggle',
  'time_browse_first_result', 'time_recipe_load', 'time_cookbook_load', 'time_meals_load', 'time_mine_load',
];

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return full.endsWith('.ts') && full !== REGISTRY_FILE ? [full] : [];
  });

const COUNTER_LITERAL = /['"`]((?:page|feature|time|nav)_[a-z0-9_]+|active_day(?:__[a-z]+)?)['"`]/g;
const literalsInSource = (): Set<string> =>
  new Set(files(SRC).flatMap((file) => [...readFileSync(file, 'utf8').matchAll(COUNTER_LITERAL)].map((m) => m[1] ?? '')));

const byAppCode = Object.entries(REGISTRY.metrics)
  .filter(([name, meta]) => ['page', 'feature', 'timing'].includes(meta.type) && !COMMON_TIMINGS.includes(name))
  .map(([name]) => name);

describe('what arecipe declares and what its code records', () => {
  it('every declared page, feature and own timing is named by app code, or is on the not-yet list', () => {
    const found = literalsInSource();
    const missing = byAppCode.filter((name) => !found.has(name));
    expect(missing.sort()).toEqual([...NOT_YET_RECORDED].sort());
  });

  it('the not-yet list holds only declared names', () => {
    for (const name of NOT_YET_RECORDED) expect(byAppCode, name).toContain(name);
  });

  it('app code names no counter the registry does not declare', () => {
    const declared = new Set(Object.keys(REGISTRY.metrics));
    expect([...literalsInSource()].filter((name) => !declared.has(name))).toEqual([]);
  });
});
