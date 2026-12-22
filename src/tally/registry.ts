// What arecipe counts: its registry in the tally contract's shape (croft-pwa
// docs/TALLY-CONTRACT.md § 3). This is the ONE place a counter is declared. Written
// `as const`, so recording a name that is not declared here fails the typecheck, and the
// library refuses it at run time as well. Every counter carries the plain-language line
// shown on the Usage data page and the day it stops being counted.
//
// A counter is a name and a number. No name may carry content: not which recipe, not whose
// cookbook, not what was typed.
//
// A NEW NAME HERE goes to the receiver's copy first (croft-stack
// tally/deploy/registries/arecipe.json), converged before this app deploys with it: the
// receiver drops a name it does not know. The list was accepted by the owner on 2026-12-07
// (plans/2026-12-04-plan-usage-counts.md, Q1); the five once-a-day counters replaced the
// six-region one on 2026-12-22.
import type { TallyRegistry } from 'croft-pwa/tally';

const UNTIL = '2027-12-31';
const BUCKETS = 'as one of seven broad ranges';

export const REGISTRY = {
  v: 1,
  app: 'arecipe',
  origins: ['https://arecipe.app'],
  grain: 'day',
  metrics: {
    // ── screens ──────────────────────────────────────────────────────────────
    page_browse: { type: 'page', expires: UNTIL, disclosure: 'That the Browse screen was opened' },
    page_cookbook: { type: 'page', expires: UNTIL, disclosure: 'That a cookbook was opened (not whose)' },
    page_recipe: { type: 'page', expires: UNTIL, disclosure: 'That a recipe was opened (not which recipe)' },
    page_dish: { type: 'page', expires: UNTIL, disclosure: 'That the compare-versions screen for a dish was opened (not which dish)' },
    page_plan: { type: 'page', expires: UNTIL, disclosure: 'That the meal plan builder was opened' },
    page_meals: { type: 'page', expires: UNTIL, disclosure: 'That the Menu screen (published meal plans) was opened' },
    page_timers: { type: 'page', expires: UNTIL, disclosure: 'That the Timers screen was opened' },
    page_editor: { type: 'page', expires: UNTIL, disclosure: 'That the recipe editor was opened' },
    page_mine: { type: 'page', expires: UNTIL, disclosure: 'That Alchemy, your drafts workspace, was opened' },
    page_archive: { type: 'page', expires: UNTIL, disclosure: 'That the archive of past meal plans was opened' },
    page_reference: { type: 'page', expires: UNTIL, disclosure: 'That the kitchen reference was opened' },
    page_settings: { type: 'page', expires: UNTIL, disclosure: 'That the Settings screen was opened' },
    page_account: { type: 'page', expires: UNTIL, disclosure: 'That the Account screen was opened' },
    page_signin: { type: 'page', expires: UNTIL, disclosure: 'That the sign-in screen was opened (not who signed in, or with which provider)' },
    page_guide: { type: 'page', expires: UNTIL, disclosure: 'That the user guide was opened' },
    page_changelog: { type: 'page', expires: UNTIL, disclosure: 'That the list of changes was opened' },
    page_usage: { type: 'page', expires: UNTIL, disclosure: 'That this Usage data screen was opened' },

    // ── things done ──────────────────────────────────────────────────────────
    feature_search: { type: 'feature', expires: UNTIL, disclosure: 'That the search box was used during a visit to Browse or a cookbook (not what was typed)' },
    feature_filter: { type: 'feature', expires: UNTIL, disclosure: 'That a filter was turned on while browsing (not which one)' },
    feature_cook_focus: { type: 'feature', expires: UNTIL, disclosure: 'That cook mode was started' },
    feature_share: { type: 'feature', expires: UNTIL, disclosure: 'That the share button was used (not what was shared, or with whom)' },
    feature_plan_add: { type: 'feature', expires: UNTIL, disclosure: 'That a recipe was added to a meal plan' },
    feature_timer_start: { type: 'feature', expires: UNTIL, disclosure: 'That a timer was started (not its length or label)' },
    feature_draft_save: { type: 'feature', expires: UNTIL, disclosure: 'That a draft was saved in the editor' },
    feature_publish: { type: 'feature', expires: UNTIL, disclosure: 'That a recipe was published or updated from the editor' },
    feature_guide_jump: { type: 'feature', expires: UNTIL, disclosure: 'That a section of the user guide was opened (not which)' },
    feature_theme_toggle: { type: 'feature', expires: UNTIL, disclosure: 'That the light or dark theme was switched' },

    // ── how long things took ─────────────────────────────────────────────────
    time_load: { type: 'timing', expires: UNTIL, disclosure: `How long a screen took to finish loading, ${BUCKETS}` },
    time_fcp: { type: 'timing', expires: UNTIL, disclosure: `How long until something first appeared on a screen, ${BUCKETS}` },
    time_lcp: { type: 'timing', expires: UNTIL, disclosure: `How long until the largest part of a screen appeared, ${BUCKETS}` },
    time_browse_first_result: { type: 'timing', expires: UNTIL, disclosure: `How long until the first recipe appeared on Browse, ${BUCKETS}` },
    time_recipe_load: { type: 'timing', expires: UNTIL, disclosure: `How long a recipe took to appear, ${BUCKETS}` },
    time_cookbook_load: { type: 'timing', expires: UNTIL, disclosure: `How long a cookbook took to appear, ${BUCKETS}` },
    time_meals_load: { type: 'timing', expires: UNTIL, disclosure: `How long the published meal plans took to appear on Menu, ${BUCKETS}` },
    time_mine_load: { type: 'timing', expires: UNTIL, disclosure: `How long your drafts took to appear in Alchemy, ${BUCKETS}` },

    // ── once a day ───────────────────────────────────────────────────────────
    // Counted by the library on the first use of a UTC day, one word each (croft-pwa
    // docs/TALLY-CONTRACT.md § 2). The words are the owner's, approved 2026-12-22 (croft-pwa
    // plans/2026-12-21-plan-tally-places-and-agents.md); the panel adds each line's full
    // stop. `active_day` (six regions) was declared here until then: the receiver's copy
    // keeps it for 35 days more, for counts a device made before and has not sent.
    active_place: { type: 'place', expires: UNTIL, disclosure: "That the app was used on a given day, and in which of seventeen parts of the world, taken from this device's time zone setting (never from its address)" },
    active_browser: { type: 'browser', expires: UNTIL, disclosure: 'That the app was used on a given day, and in which kind of browser (Chrome, Safari, Firefox, Edge or another), with no version' },
    active_engine: { type: 'engine', expires: UNTIL, disclosure: 'That the app was used on a given day, and on which browser engine (Chromium, WebKit, Gecko or another), with no version' },
    active_system: { type: 'system', expires: UNTIL, disclosure: 'That the app was used on a given day, and on which kind of system (Android, iOS, Windows, macOS, Linux or another), with no version' },
    active_device: { type: 'device', expires: UNTIL, disclosure: 'That the app was used on a given day, and whether on a phone, a tablet or a desktop' },

    // ── from one screen to the next ──────────────────────────────────────────
    nav_browse__to__recipe: { type: 'move', expires: UNTIL, disclosure: 'That someone went from Browse to a recipe' },
    nav_browse__to__cookbook: { type: 'move', expires: UNTIL, disclosure: 'That someone went from Browse to a cookbook' },
    nav_recipe__to__timers: { type: 'move', expires: UNTIL, disclosure: 'That someone went from a recipe to Timers' },
    nav_recipe__to__plan: { type: 'move', expires: UNTIL, disclosure: 'That someone went from a recipe to the meal plan builder' },
    nav_recipe__to__browse: { type: 'move', expires: UNTIL, disclosure: 'That someone went from a recipe to Browse' },
    nav_cookbook__to__recipe: { type: 'move', expires: UNTIL, disclosure: 'That someone went from a cookbook to a recipe' },
    nav_meals__to__recipe: { type: 'move', expires: UNTIL, disclosure: 'That someone went from Menu to a recipe' },
  },
} as const satisfies TallyRegistry;
