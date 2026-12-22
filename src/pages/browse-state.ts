// Browse-state core (pure): the heart of the Browse filtering feature. No DOM,
// no rendering, injectable storage — this is the TDD core consumed by the
// wiring phases (photos-only, view mode, facet dropdowns). Three concerns:
//   1. recipeFacets — derive a recipe's cuisine/category/diet/hasImage, with
//      normalization for the malformed wild records we can't edit (see below).
//   2. matchesFilter — evaluate a recipe against the transient filter state
//      plus the app-wide diet preference. OR within a dimension, AND across.
//   3. createBrowsePrefs — defensive persistence of the transient state.

import { log } from '../log.js';
import type { CachedRecipe } from '../recipes/cache.js';
import type { DietMode } from '../recipes/diet-preference.js';
import { firstImageCid } from '../recipes/present.js';
import { SORT_MODES, type SortMode } from '../recipes/sort.js';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type ViewMode = 'tiles' | 'details';

/** A recipe's filterable facets, normalized for grouping/filtering. */
export type RecipeFacets = {
  cuisine: string | null;
  category: string | null;
  diet: string[];
  hasImage: boolean;
};

/** Transient per-browse state (NOT diet — that's the app-wide preference). */
export type BrowseState = {
  view: ViewMode;
  photosOnly: boolean;
  /** Feed ordering. `default` is the day-seeded daily mix (see recipes/sort). */
  sort: SortMode;
  facets: { cuisine: string[]; category: string[] };
};

// Diet tokens arrive as either `exchange.recipe.defs#dietVegetarian` or a bare
// value; take the part after `#`. Some wild records carry a doubled suffix
// (`dietGlutenFreeDiet`, `dietLowCarbDiet`) — strip a trailing "Diet" so they
// group with the canonical `dietGlutenFree` / `dietLowCarb` tokens.
const normalizeDietToken = (raw: string): string => {
  const afterHash = raw.includes('#') ? raw.slice(raw.lastIndexOf('#') + 1) : raw;
  return afterHash.endsWith('Diet') ? afterHash.slice(0, -'Diet'.length) : afterHash;
};

// One wild record categorizes as "side dish" where the canonical value is
// "side"; canonicalize so it groups correctly (the owned copy is corrected at
// the source in Phase 9; foreign records rely on this normalization).
const normalizeCategory = (raw: string): string => (raw === 'side dish' ? 'side' : raw);

const trimmedString = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  return trimmed === '' ? null : trimmed;
};

export const recipeFacets = (value: Record<string, unknown>): RecipeFacets => {
  const cuisine = trimmedString(value['recipeCuisine']);
  const categoryRaw = trimmedString(value['recipeCategory']);
  const dietRaw = Array.isArray(value['suitableForDiet']) ? value['suitableForDiet'] : [];
  const diet = dietRaw
    .filter((t): t is string => typeof t === 'string' && t.trim() !== '')
    .map(normalizeDietToken);
  return {
    cuisine,
    category: categoryRaw === null ? null : normalizeCategory(categoryRaw),
    diet,
    hasImage: firstImageCid(value) !== null,
  };
};

/**
 * Does a recipe survive the current filter?
 * - photos-only: AND clause (recipe must have an image).
 * - transient facets: OR within a dimension, AND across dimensions.
 * - app-wide diet preference: recipe must satisfy EVERY selected diet token
 *   (dietMode 'all', the default) or AT LEAST ONE (dietMode 'any' — the
 *   Account page's AND/OR toggle for flexible diet setups).
 */
export const matchesFilter = (
  value: Record<string, unknown>,
  opts: { state: BrowseState; diet: string[]; dietMode?: DietMode },
): boolean => {
  const { state, diet, dietMode = 'all' } = opts;
  const facets = recipeFacets(value);

  if (state.photosOnly && !facets.hasImage) return false;

  if (
    state.facets.cuisine.length > 0 &&
    (facets.cuisine === null || !state.facets.cuisine.includes(facets.cuisine))
  ) {
    return false;
  }
  if (
    state.facets.category.length > 0 &&
    (facets.category === null || !state.facets.category.includes(facets.category))
  ) {
    return false;
  }

  if (diet.length > 0) {
    const dietOk =
      dietMode === 'any'
        ? diet.some((token) => facets.diet.includes(token))
        : diet.every((token) => facets.diet.includes(token));
    if (!dietOk) return false;
  }

  return true;
};

/** Distinct, sorted cuisine/category values present in the given entries. */
export const availableFacets = (
  entries: readonly CachedRecipe[],
): { cuisine: string[]; category: string[] } => {
  const cuisine = new Set<string>();
  const category = new Set<string>();
  for (const entry of entries) {
    const facets = recipeFacets(entry.value);
    if (facets.cuisine !== null) cuisine.add(facets.cuisine);
    if (facets.category !== null) category.add(facets.category);
  }
  return { cuisine: [...cuisine].sort(), category: [...category].sort() };
};

// Keys are prefixed per consumer so Browse and Cookbook persist independently
// (OQ11): a Details/facet choice on one page does not bleed into the other. The
// default prefix 'browse' keeps Browse's existing keys unchanged (no migration).
const keysFor = (prefix: string) => ({
  VIEW_KEY: `${prefix}-view-mode`,
  PHOTOS_KEY: `${prefix}-photos-only`,
  SORT_KEY: `${prefix}-sort`,
  FACETS_KEY: `${prefix}-facets`,
});

// Browse's photos choice has its own key. The first key was written on every
// save (a view change, a sort), so a stored "false" there was never a choice —
// reading it would keep the new default from ever reaching those devices.
const photosChoiceKey = (prefix: string): string => `${prefix}-photos-choice`;

const defaultState = (view: ViewMode = 'tiles', photosOnly = false): BrowseState => ({
  view,
  photosOnly,
  sort: 'default',
  facets: { cuisine: [], category: [] },
});

const toStringArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

export type BrowsePrefs = {
  load: () => BrowseState;
  save: (state: BrowseState) => void;
};

export const createBrowsePrefs = (
  opts: {
    storage?: StorageLike;
    prefix?: string;
    defaultView?: ViewMode;
    /** Open on photos only (Browse). The choice then lives under its own key in
     *  `photosStorage`, so the page decides how long an uncheck lasts. */
    photosDefault?: boolean;
    /** Where the photos choice is kept when `photosDefault` is set (default: `storage`). */
    photosStorage?: StorageLike;
  } = {},
): BrowsePrefs => {
  const storage = opts.storage ?? window.localStorage;
  const prefix = opts.prefix ?? 'browse';
  const { VIEW_KEY, PHOTOS_KEY, SORT_KEY, FACETS_KEY } = keysFor(prefix);
  const fallbackView = opts.defaultView ?? 'tiles';
  const photosDefault = opts.photosDefault ?? false;
  const photos = photosDefault
    ? { key: photosChoiceKey(prefix), storage: opts.photosStorage ?? storage }
    : { key: PHOTOS_KEY, storage };
  const readItem = (key: string, from: StorageLike = storage): string | null => {
    try {
      return from.getItem(key);
    } catch (err) {
      log.warn('browse', 'prefs load failed', { key, error: String(err) });
      return null;
    }
  };
  return {
    load: () => {
      const state = defaultState(fallbackView, photosDefault);
      const view = readItem(VIEW_KEY);
      if (view === 'tiles' || view === 'details') state.view = view;
      const storedPhotos = readItem(photos.key, photos.storage);
      if (storedPhotos !== null) state.photosOnly = storedPhotos === 'true';
      const sort = readItem(SORT_KEY);
      if (sort !== null && (SORT_MODES as readonly string[]).includes(sort)) state.sort = sort as SortMode;
      const facetsRaw = readItem(FACETS_KEY);
      if (facetsRaw !== null) {
        try {
          const parsed = JSON.parse(facetsRaw) as { cuisine?: unknown; category?: unknown };
          state.facets.cuisine = toStringArray(parsed.cuisine);
          state.facets.category = toStringArray(parsed.category);
        } catch (err) {
          log.warn('browse', 'facets parse failed', { key: FACETS_KEY, error: String(err) });
        }
      }
      return state;
    },
    save: (state) => {
      try {
        photos.storage.setItem(photos.key, String(state.photosOnly));
      } catch (err) {
        log.warn('browse', 'photos choice save failed', { error: String(err) });
      }
      try {
        storage.setItem(VIEW_KEY, state.view);
        storage.setItem(SORT_KEY, state.sort);
        if (state.facets.cuisine.length === 0 && state.facets.category.length === 0) {
          storage.removeItem(FACETS_KEY);
        } else {
          storage.setItem(FACETS_KEY, JSON.stringify(state.facets));
        }
      } catch (err) {
        log.warn('browse', 'prefs save failed', { error: String(err) });
      }
    },
  };
};
