// What arecipe counts, held to the tally contract (croft-pwa docs/TALLY-CONTRACT.md §§ 2–3)
// and to the list the owner accepted on 2026-12-07 (plans/2026-12-04-plan-usage-counts.md, Q1).
import { describe, expect, it } from 'vitest';
import { LIMITS, NAME_RE, expandRegistry, parsePeriod } from 'croft-pwa/tally';
import { REGISTRY } from '../../../src/tally/registry.js';

const entries = Object.entries(REGISTRY.metrics);
const namesOf = (type: string): string[] => entries.filter(([, m]) => m.type === type).map(([n]) => n);

describe("arecipe's tally registry", () => {
  it('declares one page counter for each screen the app has', () => {
    expect(namesOf('page')).toEqual([
      'page_browse', 'page_cookbook', 'page_recipe', 'page_dish', 'page_plan', 'page_meals', 'page_timers',
      'page_editor', 'page_mine', 'page_archive', 'page_reference', 'page_settings', 'page_account',
      'page_signin', 'page_guide', 'page_changelog', 'page_usage',
    ]);
  });

  it('declares the ten features the owner accepted', () => {
    expect(namesOf('feature')).toEqual([
      'feature_search', 'feature_filter', 'feature_cook_focus', 'feature_share', 'feature_plan_add',
      'feature_timer_start', 'feature_draft_save', 'feature_publish', 'feature_guide_jump', 'feature_theme_toggle',
    ]);
  });

  it('turns on the three common timings and declares five of its own', () => {
    expect(namesOf('timing')).toEqual([
      'time_load', 'time_fcp', 'time_lcp',
      'time_browse_first_result', 'time_recipe_load', 'time_cookbook_load', 'time_meals_load', 'time_mine_load',
    ]);
  });

  it('no longer declares the six-region counter', () => {
    expect(namesOf('region')).toEqual([]);
    expect(Object.keys(REGISTRY.metrics)).not.toContain('active_day');
  });

  // The owner-approved sentences (croft-pwa plans/2026-12-21-plan-tally-places-and-agents.md,
  // "The words a visitor reads"), exact. Each ends in a full stop there. The registry holds
  // the sentence without it, as every other line here does, because the panel writes the
  // full stop itself when it lists a counter.
  const ONCE_A_DAY: readonly (readonly [name: string, type: string, sentence: string])[] = [
    ['active_place', 'place', 'That the app was used on a given day, and in which of seventeen parts of the world, taken from this device\'s time zone setting (never from its address).'],
    ['active_browser', 'browser', 'That the app was used on a given day, and in which kind of browser (Chrome, Safari, Firefox, Edge or another), with no version.'],
    ['active_engine', 'engine', 'That the app was used on a given day, and on which browser engine (Chromium, WebKit, Gecko or another), with no version.'],
    ['active_system', 'system', 'That the app was used on a given day, and on which kind of system (Android, iOS, Windows, macOS, Linux or another), with no version.'],
    ['active_device', 'device', 'That the app was used on a given day, and whether on a phone, a tablet or a desktop.'],
  ];

  it.each(ONCE_A_DAY)('counts %s once a day, as the one %s counter, in the approved words', (name, type, sentence) => {
    expect(namesOf(type)).toEqual([name]);
    const meta = (REGISTRY.metrics as Record<string, { disclosure: string; expires: string }>)[name];
    expect(`${meta?.disclosure}.`).toBe(sentence);
    expect(meta?.expires).toBe(REGISTRY.metrics.page_browse.expires);
  });

  it('ends no line with a full stop: the Usage data page adds it', () => {
    for (const [name, meta] of entries) expect(meta.disclosure, name).not.toMatch(/\.\s*$/);
  });

  it('declares seven moves, each between two pages it counts', () => {
    const moves = namesOf('move');
    expect(moves).toEqual([
      'nav_browse__to__recipe', 'nav_browse__to__cookbook', 'nav_recipe__to__timers', 'nav_recipe__to__plan',
      'nav_recipe__to__browse', 'nav_cookbook__to__recipe', 'nav_meals__to__recipe',
    ]);
    const pages = new Set(namesOf('page'));
    for (const move of moves) {
      const [, from, to] = /^nav_(.+)__to__(.+)$/.exec(move) ?? [];
      expect(pages.has(`page_${from}`), move).toBe(true);
      expect(pages.has(`page_${to}`), move).toBe(true);
    }
  });

  it('declares nothing else, and expands to 125 names on the wire', () => {
    expect(entries).toHaveLength(17 + 10 + 8 + 5 + 7);
    expect(entries).toHaveLength(47);
    // 17 pages + 10 features + 7 moves + 8 timings x 7 buckets
    // + 17 places + 5 browsers + 4 engines + 6 systems + 3 devices
    expect(expandRegistry(REGISTRY).size).toBe(17 + 10 + 7 + 8 * 7 + 17 + 5 + 4 + 6 + 3);
    expect(expandRegistry(REGISTRY).size).toBe(125);
    expect([...expandRegistry(REGISTRY).keys()].filter((name) => name.startsWith('active_day'))).toEqual([]);
    expect(expandRegistry(REGISTRY).size).toBeLessThanOrEqual(LIMITS.namesPerReport);
  });

  it('names every counter as the contract requires for its kind', () => {
    const prefix: Record<string, RegExp> = { page: /^page_/, feature: /^feature_/, timing: /^time_/, move: /^nav_/, place: /^active_place$/, browser: /^active_browser$/, engine: /^active_engine$/, system: /^active_system$/, device: /^active_device$/ };
    for (const [name, meta] of entries) {
      expect(NAME_RE.test(name), name).toBe(true);
      expect(name.length, name).toBeLessThanOrEqual(LIMITS.nameMaxLength);
      expect(prefix[meta.type]?.test(name), `${name} as ${meta.type}`).toBe(true);
    }
  });

  it('gives every counter a plain-language line and a real day it stops', () => {
    for (const [name, meta] of entries) {
      expect(meta.disclosure.trim().length, name).toBeGreaterThan(10);
      expect(parsePeriod(meta.expires)?.kind, name).toBe('day');
    }
  });

  it('never promises less than it does: no line names a recipe, a cook or what was typed as counted', () => {
    // The lines that touch content say what is NOT kept.
    expect(REGISTRY.metrics.page_recipe.disclosure).toMatch(/not which recipe/);
    expect(REGISTRY.metrics.feature_search.disclosure).toMatch(/not what (you|was) (searched|typed)/);
    expect(REGISTRY.metrics.page_cookbook.disclosure).toMatch(/not whose/);
  });

  it('names its app, its one origin and a daily grain', () => {
    expect(REGISTRY).toMatchObject({ v: 1, app: 'arecipe', grain: 'day', origins: ['https://arecipe.app'] });
    for (const origin of REGISTRY.origins) expect(new URL(origin).origin).toBe(origin);
  });
});
