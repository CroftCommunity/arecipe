// Shared view/filter toolbar, unified to the D7 contract so Browse and Cookbook
// render the identical control structure — two rows:
//   Row 1  — a source slot (Cookbook mounts its Mine | Liked | Both segmented
//            so you pick the context, then search it on the same line; empty
//            and collapsed elsewhere) + the recipe-search input + a
//            page-actions slot (Browse mounts "+ Cook" and export there;
//            Cookbook mounts nothing). Everything on the row stretches to the
//            search input's height.
//   Row 2  — the Tiles | Details view toggle, then three dropdowns of the same
//            popover idiom, each with its own count badge — "Filters ▾",
//            "Cuisine ▾" and "In season ▾" — then Sort, and the honest "N of M
//            shown" count on the right, with the reset control in that same
//            count block (reset-surface v2).
// The Filters popover holds photos-only, the Meal facet group, and the
// diet-preference link (Browse only). Cuisine is its own dropdown (owner ask
// 2026-12-22: the list is long, and in Filters it sat below every meal). "In
// season" lists what is in season in the recipes the page has; a tick filters
// to the recipes that use it. Both hide when they have nothing to offer. Reset does NOT live in the popover:
// it sits in the count block (before the count) and appears only when a filter
// is active, so clearing is one visible tap — not two behind a closed
// disclosure. No control appears twice.
// The toolbar owns only its own DOM + control listeners (wired to callbacks); the
// page owns the feed/list and drives it through the returned controller.

import type { BrowseState, ViewMode } from '../pages/browse-state.js';
import { resetIconButton, sortIcon } from '../icons.js';
import { SORT_LABELS, SORT_MODES, type SortMode } from './sort.js';
import type { SeasonOption } from '../seasonality/season.js';
import { renderFacetGroup } from './view.js';

/** Facet selection/availability: arrays of values per dimension (distinct from
 *  the per-recipe `RecipeFacets`, whose category/cuisine are single values). */
type FacetArrays = BrowseState['facets'];

const el = (tag: string, className?: string, text?: string): HTMLElement => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export type ToolbarCallbacks = {
  onViewChange: (view: ViewMode) => void;
  onPhotosToggle: (photosOnly: boolean) => void;
  onFacetChange: (dimension: 'cuisine' | 'category', value: string, checked: boolean) => void;
  /** An "In season" item was ticked or cleared (by produce id). Optional: a page
   *  that never calls rebuildSeason never shows the dropdown. */
  onSeasonChange?: (id: string, checked: boolean) => void;
  onReset: () => void;
  /** Feed ordering changed (a Sort menu pick). */
  onSortChange: (mode: SortMode) => void;
  /** Text-search query changed (debounced). The raw input value is passed; the
   *  page trims it (empty/whitespace = identity, per D4). */
  onQueryChange: (query: string) => void;
};

// As-you-type debounce (D7): coalesce keystrokes so the pipeline re-runs once the
// user pauses, not on every character.
const SEARCH_DEBOUNCE_MS = 150;

// Phone cutoff for the compact status variant — the stylesheet's 40rem mobile
// breakpoint, so text and layout switch together.
const COMPACT_STATUS_QUERY = '(max-width: 40rem)';

export type ToolbarController = {
  /** The `.browse-toolbar` element to mount. */
  element: HTMLElement;
  /** Row-1 slot at the end of the row — Browse mounts "+ Cook" + export here. */
  actionsSlot: HTMLElement;
  /** Row-1 slot leading the row, before the search input — Cookbook mounts its
   *  Mine | Liked | Both segmented here (collapsed when empty). */
  sourceSlot: HTMLElement;
  /** Reflect the active view on the segmented control (aria-pressed + class). */
  reflectView: (view: ViewMode) => void;
  /** Reflect the photos-only checkbox state (init / reset). */
  setPhotos: (photosOnly: boolean) => void;
  /** Rebuild the Meal group (in Filters) and the Cuisine dropdown from the feed's
   *  available facets. Called when the feed changes — NOT on a facet checkbox
   *  change (so an open popover survives multi-select). */
  rebuildFacets: (available: FacetArrays, selected: FacetArrays) => void;
  /** Rebuild the "In season" dropdown; no options hides it. Same rule: on a feed
   *  change, not on a tick. */
  rebuildSeason: (options: readonly SeasonOption[], selected: readonly string[]) => void;
  /** Set the honest count/status line text (shown OUTSIDE the disclosure).
   *  `compact` is an optional short form ("3/12") shown instead at phone widths,
   *  where the long "X of N recipes" wraps the controls row. */
  setStatus: (text: string, compact?: string) => void;
  /** Show/hide the reset control (only when a filter is active). */
  setResetVisible: (visible: boolean) => void;
  /** Set the active-filter count on the Filters ▾ badge (hidden at zero). */
  setFilterCount: (count: number) => void;
  /** Set the picked-cuisine count on the Cuisine ▾ badge (hidden at zero). */
  setCuisineCount: (count: number) => void;
  /** Set the picked-item count on the In season ▾ badge (hidden at zero). */
  setSeasonCount: (count: number) => void;
  /** Reflect the active sort mode onto the Sort menu (init / persistence). */
  setSort: (mode: SortMode) => void;
  /** Reflect a query value into the search box (init / reset). Display-only — it
   *  does NOT fire onQueryChange (the caller already owns the state change). */
  setSearch: (query: string) => void;
};

export const renderToolbar = (opts: {
  /** Browse shows the "preference ↗" diet link inside Filters; Cookbook does not. */
  showDietLink?: boolean;
  /** Extra sort modes appended after the base set (RUN-LAST-PLANNED D6 — the
   *  planned-history pair, offered only when a planned-index cache exists). */
  extraSortModes?: readonly SortMode[];
  callbacks: ToolbarCallbacks;
}): ToolbarController => {
  const { callbacks } = opts;
  const showDietLink = opts.showDietLink ?? false;
  const sortModes: readonly SortMode[] = [...SORT_MODES, ...(opts.extraSortModes ?? [])];

  const toolbar = el('div', 'browse-toolbar');

  // --- Row 1: source slot + search + page actions. The source slot leads the
  // row, the input follows (pick the context, then search it — one line) and
  // collapses when empty (CSS); Browse mounts nothing there. ---
  const rowSearch = el('div', 'toolbar-row toolbar-row--search');
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'recipe-search';
  searchInput.placeholder = 'search recipes…';
  searchInput.dataset['testid'] = 'recipe-search';
  searchInput.setAttribute('aria-label', 'Search recipes');
  const sourceSlot = el('div', 'toolbar-source-slot');
  sourceSlot.dataset['testid'] = 'toolbar-source';
  const actionsSlot = el('div', 'toolbar-actions');
  actionsSlot.dataset['testid'] = 'toolbar-actions';
  rowSearch.append(sourceSlot, searchInput, actionsSlot);

  // --- Row 2: view toggle + Filters ▾ + honest count ---
  const rowControls = el('div', 'toolbar-row toolbar-row--controls');

  const viewSegmented = el('div', 'segmented');
  const viewTiles = el('button', 'segmented-option', 'Tiles') as HTMLButtonElement;
  viewTiles.type = 'button';
  viewTiles.dataset['testid'] = 'view-tiles';
  const viewDetails = el('button', 'segmented-option', 'Details') as HTMLButtonElement;
  viewDetails.type = 'button';
  viewDetails.dataset['testid'] = 'view-details';
  viewSegmented.append(viewTiles, viewDetails);

  // The single Filters disclosure (the facet-dd popover idiom). One popover, so
  // no exclusive-accordion `name` is needed to avoid stacking.
  const filtersDd = el('details', 'facet-dd filters-dd') as HTMLDetailsElement;
  filtersDd.dataset['testid'] = 'filters-dd';
  const filtersSummary = el('summary', 'facet-dd-summary');
  const filtersBadge = el('span', 'facet-count');
  filtersBadge.dataset['testid'] = 'filters-count';
  filtersBadge.hidden = true;
  filtersSummary.append(document.createTextNode('Filters '), filtersBadge, document.createTextNode(' ▾'));
  const filtersPanel = el('div', 'facet-dd-panel filters-panel');

  // Photos-only toggle (inside the popover).
  const photosToggleLabel = el('label', 'browse-toggle');
  const photosToggle = document.createElement('input');
  photosToggle.type = 'checkbox';
  photosToggle.dataset['testid'] = 'photos-only';
  photosToggleLabel.append(photosToggle, document.createTextNode('Photos only'));

  // Meal facet group container (rebuilt from the feed's facets).
  const facetsContainer = el('div', 'browse-facets');

  filtersPanel.append(photosToggleLabel, facetsContainer);

  // Diet link (Browse only) inside the popover.
  if (showDietLink) {
    const dietLink = el('a', 'diet-pref-link', 'preference ↗') as HTMLAnchorElement;
    dietLink.href = './account.html#diet-preference';
    filtersPanel.append(dietLink);
  }

  filtersDd.append(filtersSummary, filtersPanel);

  // A labelled dropdown with a count badge, hidden until it has options.
  const badgedDropdown = (opts: { label: string; testid: string; countTestid: string }) => {
    const dd = el('details', 'facet-dd') as HTMLDetailsElement;
    dd.dataset['testid'] = opts.testid;
    dd.hidden = true;
    const summary = el('summary', 'facet-dd-summary');
    const badge = el('span', 'facet-count');
    badge.dataset['testid'] = opts.countTestid;
    badge.hidden = true;
    summary.append(document.createTextNode(`${opts.label} `), badge, document.createTextNode(' ▾'));
    const panel = el('div', 'facet-dd-panel');
    dd.append(summary, panel);
    // These sit mid-row, and on a phone toward the right edge: when the popover
    // would run past the screen, hang it from the control's right edge instead.
    // Decided on the click, BEFORE it opens (from the panel's minimum width), so
    // it never paints off-screen first; `toggle` then corrects against the real
    // width, which a long name can stretch.
    const PANEL_MIN_PX = 160; // .facet-dd-panel min-width: 10rem
    const viewportWidth = (): number => document.documentElement.clientWidth;
    summary.addEventListener('click', () => {
      if (dd.open) return; // closing
      panel.classList.toggle('facet-dd-panel--end', dd.getBoundingClientRect().left + PANEL_MIN_PX > viewportWidth());
    });
    dd.addEventListener('toggle', () => {
      if (dd.open && panel.getBoundingClientRect().right > viewportWidth()) {
        panel.classList.add('facet-dd-panel--end');
      }
    });
    return { dd, badge, panel };
  };
  const setBadge = (badge: HTMLElement, count: number, noun: string): void => {
    badge.textContent = String(count);
    badge.hidden = count <= 0;
    badge.setAttribute('aria-label', `${count} ${noun}${count === 1 ? '' : 's'}`);
  };

  const cuisine = badgedDropdown({ label: 'Cuisine', testid: 'cuisine-dd', countTestid: 'cuisine-count' });
  const season = badgedDropdown({ label: 'In season', testid: 'season-dd', countTestid: 'season-count' });

  // The Sort control (owner ask 2026-07-23): an icon-only disclosure squeezed
  // between Filters ▾ and the count. The same facet-dd popover idiom, but the
  // panel is a single-select radio list (one active order, unlike the
  // multi-select facets). The summary is a "symbol button" — a sort glyph +
  // caret, the accessible name on aria-label/title — and gains an "active"
  // marker when the order is anything but the daily-mix default, so a chosen
  // sort reads at a glance without opening (mirrors the Filters count badge).
  const sortDd = el('details', 'facet-dd sort-dd') as HTMLDetailsElement;
  sortDd.dataset['testid'] = 'sort-dd';
  const sortSummary = el('summary', 'facet-dd-summary sort-dd-summary');
  sortSummary.setAttribute('aria-label', 'Sort recipes');
  sortSummary.title = 'Sort recipes';
  sortSummary.append(sortIcon(), document.createTextNode(' ▾'));
  const sortPanel = el('div', 'facet-dd-panel sort-panel');
  const sortRadios = new Map<SortMode, HTMLInputElement>();
  for (const mode of sortModes) {
    const option = el('label', 'facet-dd-option');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'sort-mode';
    radio.dataset['sort'] = mode;
    radio.checked = mode === 'default';
    sortRadios.set(mode, radio);
    option.append(radio, document.createTextNode(SORT_LABELS[mode]));
    sortPanel.append(option);
  }
  sortDd.append(sortSummary, sortPanel);
  const reflectSortSummary = (mode: SortMode): void => {
    sortSummary.classList.toggle('facet-dd-summary--active', mode !== 'default');
  };

  // Honest count OUTSIDE the disclosure, right-aligned — with the reset control
  // (reset-surface v2, D4). Reset is the shared icon button (src/icons.ts), sits
  // BEFORE the count so it reads "reset · N of M shown", and shows only when a
  // filter is active (setResetVisible) — the contextual appearance is the
  // discoverability mitigation for going icon-only.
  const countBlock = el('div', 'browse-count');
  const resetBtn = resetIconButton('reset filters');
  resetBtn.dataset['testid'] = 'reset-filters';
  resetBtn.hidden = true;
  const recipesStatus = el('p', 'status');
  recipesStatus.dataset['testid'] = 'recipes-status';
  countBlock.append(resetBtn, recipesStatus);

  // Compact-status plumbing: keep both variants and re-pick when the viewport
  // crosses the phone breakpoint (rotation, window resize), so the shown text
  // always matches the width — not the width at last render.
  let statusText = '';
  let statusCompact: string | undefined;
  const compactMq = window.matchMedia(COMPACT_STATUS_QUERY);
  const applyStatus = (): void => {
    recipesStatus.textContent = compactMq.matches && statusCompact !== undefined ? statusCompact : statusText;
  };
  compactMq.addEventListener('change', applyStatus);

  rowControls.append(viewSegmented, filtersDd, cuisine.dd, season.dd, sortDd, countBlock);

  toolbar.append(rowSearch, rowControls);

  // --- control listeners → callbacks ---
  viewTiles.addEventListener('click', () => callbacks.onViewChange('tiles'));
  viewDetails.addEventListener('click', () => callbacks.onViewChange('details'));
  photosToggle.addEventListener('change', () => callbacks.onPhotosToggle(photosToggle.checked));
  resetBtn.addEventListener('click', () => callbacks.onReset());

  // Debounced search: coalesce keystrokes, then report the latest value once.
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  searchInput.addEventListener('input', () => {
    if (searchTimer !== undefined) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => callbacks.onQueryChange(searchInput.value), SEARCH_DEBOUNCE_MS);
  });

  // Facet checkbox change (event-delegated): report the change; the page updates
  // state + re-renders, leaving the Filters popover open and intact.
  const onFacetTick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'checkbox') return;
    const dimension = target.dataset['dimension'];
    const value = target.dataset['value'];
    if ((dimension !== 'cuisine' && dimension !== 'category') || value === undefined) return;
    callbacks.onFacetChange(dimension, value, target.checked);
  };
  facetsContainer.addEventListener('change', onFacetTick);
  cuisine.panel.addEventListener('change', onFacetTick);

  season.panel.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'checkbox') return;
    const id = target.dataset['season'];
    if (id === undefined) return;
    callbacks.onSeasonChange?.(id, target.checked);
  });

  // Sort pick (event-delegated): reflect it, close the popover (single-select —
  // the choice is made), and report it. The page updates state + re-renders.
  sortPanel.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'radio') return;
    const mode = target.dataset['sort'];
    if (mode === undefined) return;
    reflectSortSummary(mode as SortMode);
    sortDd.removeAttribute('open');
    callbacks.onSortChange(mode as SortMode);
  });

  // Close any popover when clicking outside it (scoped to this bar). A click on
  // another dropdown's summary is outside this one, so only one is ever open.
  document.addEventListener('click', (event) => {
    const node = event.target as Node;
    for (const dd of [filtersDd, cuisine.dd, season.dd, sortDd]) {
      if (dd.open && !dd.contains(node)) dd.removeAttribute('open');
    }
  });

  return {
    element: toolbar,
    actionsSlot,
    sourceSlot,
    reflectView: (view) => {
      for (const [btn, mode] of [
        [viewTiles, 'tiles'],
        [viewDetails, 'details'],
      ] as const) {
        const active = view === mode;
        btn.classList.toggle('segmented-option--active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
    },
    setPhotos: (photosOnly) => {
      photosToggle.checked = photosOnly;
    },
    rebuildFacets: (available, selected) => {
      const meal = renderFacetGroup({
        dimension: 'category',
        label: 'Meal',
        available: available.category,
        selected: selected.category,
      });
      facetsContainer.replaceChildren(...(meal === null ? [] : [meal]));
      const cuisines = renderFacetGroup({
        dimension: 'cuisine',
        available: available.cuisine,
        selected: selected.cuisine,
      });
      cuisine.panel.replaceChildren(...(cuisines === null ? [] : [cuisines]));
      cuisine.dd.hidden = cuisines === null;
      if (cuisines === null) cuisine.dd.removeAttribute('open');
    },
    rebuildSeason: (options, selected) => {
      const rows = options.map((option) => {
        const row = el('label', 'facet-dd-option');
        row.dataset['testid'] = 'season-option';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.dataset['season'] = option.id;
        box.checked = selected.includes(option.id);
        row.append(box, document.createTextNode(option.label));
        return row;
      });
      season.panel.replaceChildren(...rows);
      season.dd.hidden = rows.length === 0;
      if (rows.length === 0) season.dd.removeAttribute('open');
    },
    setStatus: (text, compact) => {
      statusText = text;
      statusCompact = compact;
      applyStatus();
    },
    setResetVisible: (visible) => {
      resetBtn.hidden = !visible;
    },
    setFilterCount: (count) => setBadge(filtersBadge, count, 'active filter'),
    setCuisineCount: (count) => setBadge(cuisine.badge, count, 'cuisine'),
    setSeasonCount: (count) => setBadge(season.badge, count, 'in-season item'),
    setSort: (mode) => {
      for (const [m, radio] of sortRadios) radio.checked = m === mode;
      reflectSortSummary(mode);
    },
    setSearch: (q) => {
      // Cancel any pending debounced fire so a programmatic clear can't echo back.
      if (searchTimer !== undefined) clearTimeout(searchTimer);
      searchInput.value = q;
    },
  };
};
