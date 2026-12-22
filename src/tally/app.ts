// arecipe's one usage-counting instance (the library is `croft-pwa/tally`; what is counted
// is `./registry.ts`; the plan is plans/2026-12-04-plan-usage-counts.md).
//
// Counting happens on the device and is shown in full on the Usage data page. Where a
// build keeps its counts, and whether its reports leave the device, depends on where the
// page is running (src/release/origin.ts):
//   - the published site: the library's plain keys, and the receiver IF the build was given
//     its address (only the main-branch deploy is);
//   - a PR preview or a local build: its own storage name, and the console. A preview is
//     served from the published site's own origin, so without the name a visit to it would
//     be sent by the published site.
//
// Nothing here may put content into a counter, a stored event or a log line: the page label
// is the path alone, because a recipe's address carries its author in the query.
import {
  commonTimings,
  createSharing,
  createTally,
  destinationFor,
  watchPage,
  type AgentInput,
  type Destination,
  type PageName,
  type PageWindow,
  type Report,
  type Sharing,
  type StoragePort,
  type Tally,
  type TimingName,
} from 'croft-pwa/tally';
import { log as appLog, type Logger } from '../log.js';
import { classifyOrigin, type OriginClass } from '../release/origin.js';
import { REGISTRY } from './registry.js';

declare const __TALLY_ENDPOINT__: string | undefined;

/** The receiver's report address this build was made with, or '' for none. */
export const TALLY_ENDPOINT: string = typeof __TALLY_ENDPOINT__ === 'string' ? __TALLY_ENDPOINT__ : '';

type Registry = typeof REGISTRY;
type MetricsOfType<T extends string> = {
  [K in keyof Registry['metrics']]: Registry['metrics'][K]['type'] extends T ? K : never;
}[keyof Registry['metrics']];
export type UsagePage = PageName<Registry>;
export type UsageFeature = MetricsOfType<'feature'>;
/** arecipe's own timings: the common three are recorded by the library itself. */
export type UsageTiming = Exclude<TimingName<Registry>, 'time_load' | 'time_fcp' | 'time_lcp'>;

export interface Placement {
  /** The receiver's address, or '' when this build's reports stay on the device. */
  readonly endpoint: string;
  /** The storage name that keeps this build's counts apart; none on the published site. */
  readonly storageName: string | undefined;
}

/** Where a build counts and sends, from where it runs and the address it was built with. */
export const placementFor = (origin: OriginClass, endpoint: string): Placement => {
  if (origin === 'production') return { endpoint, storageName: undefined };
  return { endpoint: '', storageName: origin === 'preview' ? 'preview' : 'local' };
};

/** The part of `window` usage counting touches. */
export interface UsageWindow extends PageWindow {
  readonly location: { readonly origin: string; readonly hostname: string; readonly pathname: string; readonly href: string };
  readonly performance: PageWindow['performance'] & { now(): number };
  readonly localStorage: StoragePort;
  readonly sessionStorage: StoragePort;
}

export interface UsageDeps {
  readonly win: UsageWindow;
  readonly endpoint: string;
  readonly log: Logger;
  readonly now?: () => number;
  readonly timeZone?: () => string;
  /**
   * The browser's own description and its touch points, from which the library works out
   * the browser, engine, system and device words. Default: the library reads `navigator`.
   * Neither value is stored, logged or sent.
   */
  readonly agent?: () => AgentInput;
  /** Where a report is written when it does not leave the device. */
  readonly write?: (line: string, report: Report) => void;
}

export interface Usage {
  readonly tally: Tally<Registry>;
  readonly sharing: Sharing;
  readonly destination: Destination;
  /** Count this screen, and the move to it from the screen before when that pair is declared. */
  readonly pageView: (name: UsagePage) => void;
  /** Count one use of a feature. */
  readonly used: (name: UsageFeature) => void;
  /** Count a feature at most once while this page is open (a search box fires on every pause). */
  readonly usedOnce: (name: UsageFeature) => void;
  /** Count how long this screen's content took to appear, since the page began; once per page. */
  readonly shown: (name: UsageTiming) => void;
}

export const createUsage = (deps: UsageDeps): Usage => {
  const { win, log } = deps;
  const origin = classifyOrigin(win.location);
  const placement = placementFor(origin, deps.endpoint);
  const named = placement.storageName === undefined ? {} : { storageName: placement.storageName };

  // Reaching for storage can itself throw when it is blocked; inside the port the library
  // sees the throw and counts in memory for this page instead.
  const storage: StoragePort = {
    getItem: (key) => win.localStorage.getItem(key),
    setItem: (key, value) => win.localStorage.setItem(key, value),
    removeItem: (key) => win.localStorage.removeItem(key),
  };
  // The tab's own storage: where the previous screen is remembered, for a declared move.
  const session: StoragePort = {
    getItem: (key) => win.sessionStorage.getItem(key),
    setItem: (key, value) => win.sessionStorage.setItem(key, value),
    removeItem: (key) => win.sessionStorage.removeItem(key),
  };

  const detail = (value: unknown): Record<string, unknown> | undefined =>
    value === undefined ? undefined : { detail: value };
  const sharing = createSharing({ app: REGISTRY.app, storage, ...named });
  const destination = destinationFor(
    placement.endpoint,
    deps.write ?? ((line, report) => log.debug('tally', line, { report })),
  );
  const tally = createTally({
    registry: REGISTRY,
    storage,
    session,
    transport: destination.transport,
    sharing: sharing.on,
    // The path only, never the query: a recipe's address names its author.
    page: () => win.location.pathname,
    // The library's own lines, level for level. Only its debug lines name a counter; a
    // warning about a refused report carries that report's counts, and should be seen.
    log: {
      debug: (line, value) => log.debug('tally', line, detail(value)),
      info: (line, value) => log.info('tally', line, detail(value)),
      warn: (line, value) => log.warn('tally', line, detail(value)),
    },
    ...(deps.now ? { now: deps.now } : {}),
    ...(deps.timeZone ? { timeZone: deps.timeZone } : {}),
    ...(deps.agent ? { agent: deps.agent } : {}),
    elapsed: () => win.performance.now(),
    ...named,
  });
  log.info('tally', 'started', {
    origin,
    storage: placement.storageName ?? 'published',
    destination: destination.label,
  });

  // Every screen of this build sits in one directory. Previews are served from a directory
  // inside the published site's, so a visit from one is not a move within this build.
  const scope = new URL('.', win.location.href).href;
  const previews = `${scope}pr-preview/`;
  const once = new Set<string>();
  const firstTime = (name: string): boolean => {
    if (once.has(name)) return false;
    once.add(name);
    return true;
  };

  return {
    tally,
    sharing,
    destination,
    pageView: (name) => watchPage(tally, name, win, { scope, except: [previews] }),
    used: (name) => tally.record(name),
    usedOnce: (name) => {
      if (firstTime(name)) tally.record(name);
    },
    shown: (name) => {
      if (firstTime(name)) tally.time(name, win.performance.now());
    },
  };
};

let running: Usage | undefined;

/** This page's instance, made on first use: counting starts, and what is due is sent. */
export const usage = (): Usage => {
  if (running === undefined) {
    const win = window as unknown as UsageWindow;
    running = createUsage({ win, endpoint: TALLY_ENDPOINT, log: appLog });
    void running.tally.start(document);
    // Load, first paint and largest paint, which every Croft app counts.
    commonTimings(running.tally, win);
  }
  return running;
};

/**
 * Counting must never break the screen it counts: if the instance cannot be made (no
 * window, a page address the classifier cannot read) the call is dropped with one warning.
 */
let warned = false;
const safely = (count: (u: Usage) => void): void => {
  try {
    count(usage());
  } catch (err) {
    if (!warned) appLog.warn('tally', 'usage counting is unavailable on this page', { error: String(err) });
    warned = true;
  }
};

export const pageView = (name: UsagePage): void => safely((u) => u.pageView(name));
export const used = (name: UsageFeature): void => safely((u) => u.used(name));
export const usedOnce = (name: UsageFeature): void => safely((u) => u.usedOnce(name));
export const shown = (name: UsageTiming): void => safely((u) => u.shown(name));
