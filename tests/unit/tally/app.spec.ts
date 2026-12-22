// arecipe's one usage-counting instance (plans/2026-12-04-plan-usage-counts.md, phase 3):
// where a build keeps its counts and where its reports go, decided by where the page is
// running; what a page view records; and what never gets into a counter, a stored event or
// a log line.
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  /** The clock, which a test may move. */
  clock: number;
  /** What the browser says of itself, which a test may change. */
  agent: { userAgent: string; maxTouchPoints: number };
}

// Real descriptions, and the words the contract's rule tables give for each (croft-pwa
// docs/TALLY-CONTRACT.md § 2), worked out by hand and not by calling the library.
//
// Chrome on a Pixel: no `Edg`, no other-browser mark, no `Firefox/`, then `Chrome/` → chrome.
// `Android` → android. Not iOS, no `Gecko/` (only "like Gecko"), `Chrome/` → chromium.
// `Android` and `Mobile` → phone.
const PIXEL_CHROME = {
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  maxTouchPoints: 5,
};
// Safari as an iPad and a Mac both write it: `Safari/` with `Version/` → safari. With more
// than one touch point `Macintosh` is an iPad → ios, so webkit, and a tablet. With none it
// is a Mac → macos, `AppleWebKit/` → webkit, and a desktop.
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
// Firefox on Windows: `Firefox/` → firefox; `Windows` → windows; `Gecko/` and `Firefox/` →
// gecko; none of the phone or tablet marks → desktop.
const WINDOWS_FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

/** What the first count of a day adds for the Pixel, with the time zone America/Chicago (the United States: Northern America). */
const DAILY = {
  active_place__northern_america: 1,
  active_browser__chrome: 1,
  active_engine__chromium: 1,
  active_system__android: 1,
  active_device__phone: 1,
};
const NOON = Date.UTC(2026, 11, 22, 12);
const DAY = 24 * 60 * 60 * 1000;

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
    clock: NOON,
    agent: PIXEL_CHROME,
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
    now: () => rig.clock,
    timeZone: () => 'America/Chicago',
    agent: () => rig.agent,
    write: (_line, report) => rig.written.push(report),
  });

const waiting = (u: ReturnType<typeof usage>) => u.tally.view().periods[0]?.waiting ?? {};

describe('a page view', () => {
  it('on the published site is stored under the keys with no name', () => {
    const rig = page('https://arecipe.app/recipe.html?u=at%3A%2F%2Fdid%3Aplc%3Aabc%2Fapp.arecipe.recipe%2F3k');
    const u = usage(rig, RECEIVER);
    u.pageView('page_recipe');
    expect(waiting(u)).toEqual({ page_recipe: 1, ...DAILY });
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
    // The page view and the five once-a-day counts, each labelled with the path alone.
    expect(u.tally.view().events.map((e) => e.page)).toEqual(Array.from({ length: 6 }, () => '/recipe.html'));
  });
});

const daily = (counts: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(counts).filter(([name]) => name.startsWith('active_')));

describe('the once-a-day counters', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('the first page view of a day counts one name of each of the five kinds, and the six-region name not at all', () => {
    const u = usage(page('https://arecipe.app/index.html'), RECEIVER);
    u.pageView('page_browse');
    expect(daily(waiting(u))).toEqual(DAILY);
    expect(Object.keys(waiting(u)).filter((name) => name.startsWith('active_day'))).toEqual([]);
  });

  it('nothing more is counted for them that day, on this page or the next, and once more the day after', () => {
    const browse = page('https://arecipe.app/index.html');
    const first = usage(browse);
    first.pageView('page_browse');
    first.used('feature_share');
    browse.clock = NOON + 11 * 60 * 60 * 1000 + 59 * 60 * 1000; // 23:59 UTC, the same day
    const recipe = page('https://arecipe.app/recipe.html', 'https://arecipe.app/index.html', browse);
    recipe.clock = browse.clock;
    const second = usage(recipe);
    second.pageView('page_recipe');
    expect(daily(waiting(second))).toEqual(DAILY);

    recipe.clock = NOON + DAY;
    second.used('feature_share');
    const periods = second.tally.view().periods;
    expect(periods.map((p) => p.period).sort()).toEqual(['2026-12-22', '2026-12-23']);
    for (const period of periods) expect(daily(period.waiting), period.period).toEqual(DAILY);
  });

  it.each([
    ['an iPad, which calls itself a Macintosh', { userAgent: MAC_SAFARI, maxTouchPoints: 5 }, ['safari', 'webkit', 'ios', 'tablet']],
    ['a Mac', { userAgent: MAC_SAFARI, maxTouchPoints: 0 }, ['safari', 'webkit', 'macos', 'desktop']],
    ['Firefox on Windows', { userAgent: WINDOWS_FIREFOX, maxTouchPoints: 0 }, ['firefox', 'gecko', 'windows', 'desktop']],
  ] as const)('the words are those of the browser it is given: %s', (_what, agent, [browser, engine, system, device]) => {
    const rig = page('https://arecipe.app/index.html');
    rig.agent = agent;
    const u = usage(rig);
    u.pageView('page_browse');
    expect(daily(waiting(u))).toEqual({
      active_place__northern_america: 1,
      [`active_browser__${browser}`]: 1,
      [`active_engine__${engine}`]: 1,
      [`active_system__${system}`]: 1,
      [`active_device__${device}`]: 1,
    });
  });

  it('nothing of the description is kept: only the five words are stored', () => {
    const rig = page('https://arecipe.app/index.html');
    const u = usage(rig, RECEIVER);
    u.pageView('page_browse');
    const stored = [...rig.local.data.values(), ...rig.session.data.values()].join('\n');
    expect(stored).not.toMatch(/Mozilla|Pixel|AppleWebKit|537|131|Chicago|America\//);
    expect(JSON.stringify(rig.lines)).not.toMatch(/Mozilla|Pixel|AppleWebKit|Chicago/);
  });

  it('the published site’s report carries them to the receiver', async () => {
    const posted: { url: string; body: string }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      posted.push({ url: String(url), body: init.body });
      return new Response(null, { status: 204 });
    });
    const rig = page('https://arecipe.app/index.html');
    const u = usage(rig, RECEIVER);
    u.pageView('page_browse');
    await u.tally.flushNow();
    expect(posted.map((p) => p.url)).toEqual([RECEIVER]);
    const report = JSON.parse(posted[0]?.body ?? '{}') as Report;
    expect(report.counts).toEqual({ page_browse: 1, ...DAILY });
    expect(rig.written).toEqual([]);
  });

  it.each([
    ['a PR preview', 'https://arecipe.app/pr-preview/pr-121/index.html', 'tally:arecipe:preview:counts'],
    ['a local build', 'http://localhost:4173/index.html', 'tally:arecipe:local:counts'],
  ])('%s counts them on the device and sends nothing', async (_what, href, key) => {
    const requests: unknown[] = [];
    vi.stubGlobal('fetch', async (...args: unknown[]) => {
      requests.push(args);
      return new Response(null, { status: 204 });
    });
    const rig = page(href);
    const u = usage(rig, RECEIVER);
    u.pageView('page_browse');
    expect(daily(waiting(u))).toEqual(DAILY);
    for (const name of Object.keys(DAILY)) expect(rig.local.data.get(key), name).toContain(`"${name}":1`);
    await u.tally.flushNow();
    expect(requests).toEqual([]);
    // Its report went to this build's own writer (the console), with the same names.
    expect(rig.written.map((r) => r.counts)).toEqual([{ page_browse: 1, ...DAILY }]);
  });
});

describe('a move from one screen to the next', () => {
  it('is counted for a declared pair inside the app', () => {
    const browse = page('https://arecipe.app/index.html');
    usage(browse).pageView('page_browse');
    const recipe = page('https://arecipe.app/recipe.html?u=x', 'https://arecipe.app/index.html', browse);
    const u = usage(recipe);
    u.pageView('page_recipe');
    expect(waiting(u)).toEqual({ page_browse: 1, ...DAILY, page_recipe: 1, nav_browse__to__recipe: 1 });
  });

  it('is not counted when the visit came from a PR preview, though the address starts the same', () => {
    const browse = page('https://arecipe.app/index.html');
    usage(browse).pageView('page_browse');
    const recipe = page('https://arecipe.app/recipe.html?u=x', 'https://arecipe.app/pr-preview/pr-7/index.html', browse);
    const u = usage(recipe);
    u.pageView('page_recipe');
    expect(waiting(u)).toEqual({ page_browse: 1, ...DAILY, page_recipe: 1 });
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
    expect(JSON.stringify(loud)).not.toMatch(/page_|feature_|time_|nav_|active_/);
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
