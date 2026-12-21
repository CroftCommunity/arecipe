// arecipe's one usage-counting instance (plans/2026-12-04-plan-usage-counts.md, phase 3):
// where a build keeps its counts and where its reports go, decided by where the page is
// running; what a page view records; and what never gets into a counter, a stored event or
// a log line.
import { describe, expect, it } from 'vitest';
import type { Report, StoragePort } from 'croft-pwa/tally';
import { createUsage, pageView, placementFor, shown, used, usedOnce, type UsageWindow } from '../../../src/tally/app.js';

const RECEIVER = 'https://tally.croft.ing/v1/report';

describe('where a build keeps its counts and sends its reports', () => {
  it.each([
    ['production', RECEIVER, { endpoint: RECEIVER, storageName: undefined }],
    ['production', '', { endpoint: '', storageName: undefined }],
    ['preview', RECEIVER, { endpoint: '', storageName: 'preview' }],
    ['preview', '', { endpoint: '', storageName: 'preview' }],
    ['loopback', RECEIVER, { endpoint: '', storageName: 'local' }],
    ['loopback', '', { endpoint: '', storageName: 'local' }],
  ] as const)('on %s, built with the address %j', (origin, endpoint, expected) => {
    expect(placementFor(origin, endpoint)).toEqual(expected);
  });
});

function store(): StoragePort & { readonly data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

interface Rig {
  readonly win: UsageWindow;
  readonly local: ReturnType<typeof store>;
  readonly session: ReturnType<typeof store>;
  readonly lines: { level: string; component: string; message: string; data?: Record<string, unknown> }[];
  readonly written: Report[];
  elapsed: number;
}

/** A page of the app at `href`, reached from `referrer`, sharing the given storages. */
function page(href: string, referrer = '', shared?: Pick<Rig, 'local' | 'session'>): Rig {
  const url = new URL(href);
  const local = shared?.local ?? store();
  const session = shared?.session ?? store();
  const rig: Rig = {
    local,
    session,
    lines: [],
    written: [],
    elapsed: 0,
    win: {
      location: { origin: url.origin, hostname: url.hostname, pathname: url.pathname, href: url.href },
      document: { referrer, visibilityState: 'visible', readyState: 'complete', addEventListener: () => undefined },
      performance: { getEntriesByType: () => [{ type: 'navigate' }], now: () => rig.elapsed },
      addEventListener: () => undefined,
      setTimeout: () => undefined,
      localStorage: local,
      sessionStorage: session,
    },
  };
  return rig;
}

const usage = (rig: Rig, endpoint = '') =>
  createUsage({
    win: rig.win,
    endpoint,
    log: {
      debug: (component, message, data) => rig.lines.push({ level: 'debug', component, message, ...(data ? { data } : {}) }),
      info: (component, message, data) => rig.lines.push({ level: 'info', component, message, ...(data ? { data } : {}) }),
      warn: (component, message, data) => rig.lines.push({ level: 'warn', component, message, ...(data ? { data } : {}) }),
      error: (component, message, data) => rig.lines.push({ level: 'error', component, message, ...(data ? { data } : {}) }),
    },
    now: () => Date.UTC(2026, 11, 7, 12),
    timeZone: () => 'America/Chicago',
    write: (_line, report) => rig.written.push(report),
  });

const waiting = (u: ReturnType<typeof usage>) => u.tally.view().periods[0]?.waiting ?? {};

describe('a page view', () => {
  it('on the published site is stored under the keys with no name', () => {
    const rig = page('https://arecipe.app/recipe.html?u=at%3A%2F%2Fdid%3Aplc%3Aabc%2Fapp.arecipe.recipe%2F3k');
    const u = usage(rig, RECEIVER);
    u.pageView('page_recipe');
    expect(waiting(u)).toEqual({ page_recipe: 1, active_day__americas: 1 });
    expect([...rig.local.data.keys()].sort()).toEqual(['tally:arecipe:counts', 'tally:arecipe:day']);
    expect([...rig.session.data.keys()]).toEqual(['tally:arecipe:previous']);
    expect(u.destination.label).toBe('tally.croft.ing');
    // Reports here reach the receiver, so the Usage data page may say "sent".
    expect(u.destination.delivers).toBe(true);
  });

  it('on a PR preview is stored under its own name, and its reports go to the console', () => {
    const rig = page('https://arecipe.app/pr-preview/pr-116/recipe.html');
    const u = usage(rig, RECEIVER);
    u.pageView('page_recipe');
    expect([...rig.local.data.keys()].sort()).toEqual(['tally:arecipe:preview:counts', 'tally:arecipe:preview:day']);
    expect([...rig.session.data.keys()]).toEqual(['tally:arecipe:preview:previous']);
    expect(u.destination.label).toBe('the console: no receiver is configured');
    // Nothing leaves the device, so the Usage data page says "logged", not "sent".
    expect(u.destination.delivers).toBe(false);
  });

  it('on a local build is stored under its own name, and its reports go to the console', async () => {
    const rig = page('http://localhost:4173/recipe.html');
    const u = usage(rig, RECEIVER);
    u.pageView('page_recipe');
    expect([...rig.local.data.keys()].sort()).toEqual(['tally:arecipe:local:counts', 'tally:arecipe:local:day']);
    expect(u.destination.label).toBe('the console: no receiver is configured');
    // Nothing leaves the device, so the Usage data page says "logged", not "sent".
    expect(u.destination.delivers).toBe(false);
    expect(await u.destination.transport({ v: 2, app: 'arecipe', period: '2026-12-07', ticket: 'AAAAAAAAAAAAAAAAAAAAAA', counts: { page_recipe: 1 } })).toEqual({ action: 'mark-sent' });
    expect(rig.written).toHaveLength(1);
  });

  it('keeps the page’s path and never its query: a recipe address carries its author', () => {
    const rig = page('https://arecipe.app/recipe.html?u=at%3A%2F%2Fdid%3Aplc%3Aabc%2Fapp.arecipe.recipe%2F3k&by=alice.example');
    const u = usage(rig);
    u.pageView('page_recipe');
    const stored = [...rig.local.data.values(), ...rig.session.data.values()].join('\n');
    expect(stored).toContain('/recipe.html');
    expect(stored).not.toMatch(/did|plc|alice|at%3A|\?/);
    expect(u.tally.view().events.map((e) => e.page)).toEqual(['/recipe.html', '/recipe.html']);
  });
});

describe('a move from one screen to the next', () => {
  it('is counted for a declared pair inside the app', () => {
    const browse = page('https://arecipe.app/index.html');
    usage(browse).pageView('page_browse');
    const recipe = page('https://arecipe.app/recipe.html?u=x', 'https://arecipe.app/index.html', browse);
    const u = usage(recipe);
    u.pageView('page_recipe');
    expect(waiting(u)).toEqual({ page_browse: 1, active_day__americas: 1, page_recipe: 1, nav_browse__to__recipe: 1 });
  });

  it('is not counted when the visit came from a PR preview, though the address starts the same', () => {
    const browse = page('https://arecipe.app/index.html');
    usage(browse).pageView('page_browse');
    const recipe = page('https://arecipe.app/recipe.html?u=x', 'https://arecipe.app/pr-preview/pr-7/index.html', browse);
    const u = usage(recipe);
    u.pageView('page_recipe');
    expect(waiting(u)).toEqual({ page_browse: 1, active_day__americas: 1, page_recipe: 1 });
  });

  it('is not counted when the visit came from another site', () => {
    const browse = page('https://arecipe.app/index.html');
    usage(browse).pageView('page_browse');
    const recipe = page('https://arecipe.app/recipe.html?u=x', 'https://elsewhere.example/', browse);
    const u = usage(recipe);
    u.pageView('page_recipe');
    expect(waiting(u)['nav_browse__to__recipe']).toBeUndefined();
  });

  it('inside a preview is counted there, under the preview’s own name', () => {
    const browse = page('https://arecipe.app/pr-preview/pr-7/index.html');
    usage(browse).pageView('page_browse');
    const recipe = page('https://arecipe.app/pr-preview/pr-7/recipe.html', 'https://arecipe.app/pr-preview/pr-7/index.html', browse);
    const u = usage(recipe);
    u.pageView('page_recipe');
    expect(waiting(u)['nav_browse__to__recipe']).toBe(1);
    // …and a neighbouring preview is another build.
    const other = page('https://arecipe.app/pr-preview/pr-7/recipe.html', 'https://arecipe.app/pr-preview/pr-8/index.html', browse);
    const o = usage(other);
    o.pageView('page_recipe');
    expect(waiting(o)['nav_browse__to__recipe']).toBe(1);
  });
});

describe('things done and how long things took', () => {
  it('a feature is counted each time it is used', () => {
    const u = usage(page('https://arecipe.app/timers.html'));
    u.used('feature_timer_start');
    u.used('feature_timer_start');
    expect(waiting(u)['feature_timer_start']).toBe(2);
  });

  it('a feature counted once per visit is counted once, however often it fires on the page', () => {
    const u = usage(page('https://arecipe.app/index.html'));
    u.usedOnce('feature_search');
    u.usedOnce('feature_search');
    u.usedOnce('feature_search');
    u.usedOnce('feature_filter');
    expect(waiting(u)).toMatchObject({ feature_search: 1, feature_filter: 1 });
  });

  it('a screen’s own timing is the time since the page began, counted once, in its bucket', () => {
    const rig = page('https://arecipe.app/recipe.html?u=x');
    const u = usage(rig);
    rig.elapsed = 840;
    u.shown('time_recipe_load');
    rig.elapsed = 5000;
    u.shown('time_recipe_load');
    expect(waiting(u)).toMatchObject({ time_recipe_load__le_1000: 1 });
    expect(waiting(u)['time_recipe_load__gt_8000']).toBeUndefined();
    expect(Object.keys(waiting(u)).filter((name) => name.startsWith('time_recipe_load'))).toEqual(['time_recipe_load__le_1000']);
  });
});

describe('what the console is told', () => {
  it('one line says where this build counts and sends, and no line above debug names a counter', () => {
    const rig = page('https://arecipe.app/pr-preview/pr-116/index.html');
    const u = usage(rig);
    u.pageView('page_browse');
    u.used('feature_share');
    const started = rig.lines.filter((l) => l.component === 'tally' && l.message === 'started');
    expect(started).toEqual([{ level: 'info', component: 'tally', message: 'started', data: { origin: 'preview', storage: 'preview', destination: 'the console: no receiver is configured' } }]);
    const loud = rig.lines.filter((l) => l.level !== 'debug');
    expect(JSON.stringify(loud)).not.toMatch(/page_|feature_|time_|nav_|active_day/);
  });
});

describe('counting never breaks the page', () => {
  it('where there is no usable window at all, every call is a quiet no-op', () => {
    // This suite runs without a DOM: `window` does not exist here.
    expect(typeof window).toBe('undefined');
    expect(() => pageView('page_browse')).not.toThrow();
    expect(() => used('feature_share')).not.toThrow();
    expect(() => usedOnce('feature_search')).not.toThrow();
    expect(() => shown('time_recipe_load')).not.toThrow();
  });
});
