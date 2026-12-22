// Feature B (seasonality) — the pure matcher + boost. Seasonality is only ever
// a boost, never a drag (B1): `applySeasonBoost` can float in-season recipes up
// but never removes one and never demotes a boosted one below where it sat.
// Matching is curated-alias only (B-D3): a recipe ingredient matches a produce
// item solely through the curated `aliases` list. Both the alias and the recipe
// line are read by the app's ingredient resolver (`resolveLine`), so "2 leeks,
// chopped" is a leek. No substring matching, no fuzzy tier, no embeddings.
//
// Why the resolver and not the bare parsed name (2026-12-22): the first version
// compared `parseIngredient(line).name` to the alias, so any prep or quality
// word broke the match. Measured on the live corpus for December it tagged 37 of
// 4,113 recipes; through the resolver the same aliases tag 297.

import type { CachedRecipe } from '../recipes/cache.js';
import { resolveLine, type Resolution } from '../recipes/ingredient-key.js';
import { INGREDIENT_VOCABULARY } from '../recipes/ingredient-vocabulary.js';
import { PRODUCE, type RegionId } from './produce.js';

const byId = new Map(PRODUCE.map((prod) => [prod.id, prod]));

// Curated-alias index, two shapes:
//   byKey  — the alias names something the vocabulary knows: its key, plus the
//            variety words the alias itself carries. "french bean" is the key
//            "bean" with variety "french", so it claims only french beans.
//   byHead — the vocabulary does not know it ("brussels sprout"): the head
//            phrase the resolver derives, compared whole.
type KeyedAlias = { variety: readonly string[]; id: string };
const byKey = new Map<string, KeyedAlias[]>();
const byHead = new Map<string, string>();
const firstPart = (raw: string): Resolution | undefined => resolveLine(raw, INGREDIENT_VOCABULARY).parts[0];
for (const prod of PRODUCE) {
  for (const alias of prod.aliases) {
    const part = firstPart(alias);
    if (part === undefined) continue;
    if (part.method === 'unmatched') {
      if (part.head !== '') byHead.set(part.head, prod.id);
      continue;
    }
    const list = byKey.get(part.key) ?? [];
    list.push({ variety: part.variety, id: prod.id });
    byKey.set(part.key, list);
  }
}

const partProduce = (part: Resolution): string | null => {
  if (part.method === 'unmatched') return byHead.get(part.head) ?? null;
  // The alias's own variety words must all be on the line; the line may say more.
  const hit = (byKey.get(part.key) ?? []).find((alias) => alias.variety.every((v) => part.variety.includes(v)));
  return hit?.id ?? null;
};

/** The distinct produce ids one raw ingredient line names — ONLY via the curated
 *  alias list. An "or"/"and" line can name several. */
export const matchProduceLine = (rawLine: string): string[] => {
  const ids = new Set<string>();
  for (const part of resolveLine(rawLine, INGREDIENT_VOCABULARY).parts) {
    const id = partProduce(part);
    if (id !== null) ids.add(id);
  }
  return [...ids];
};

/** Current calendar month, 1-12. Injectable for tests. */
export const currentMonth = (now: Date = new Date()): number => now.getMonth() + 1;

/** Is this produce in season in the given month + region? Unknown id → false. */
export const isInSeason = (produceId: string, month: number, region: RegionId): boolean =>
  (byId.get(produceId)?.seasons[region] ?? []).includes(month);

type RecipeValue = Record<string, unknown>;

const ingredientLines = (value: RecipeValue): string[] => {
  const raw = value['ingredients'];
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
};

// Every produce a recipe names, whatever the month. Memoized on the record
// value: a page asks again on every render and every filter tick, and resolving
// each line of a few thousand recipes each time is the cost worth saving.
const produceMemo = new WeakMap<RecipeValue, readonly string[]>();
const recipeProduce = (value: RecipeValue): readonly string[] => {
  const known = produceMemo.get(value);
  if (known !== undefined) return known;
  const ids = new Set<string>();
  for (const line of ingredientLines(value)) {
    for (const id of matchProduceLine(line)) ids.add(id);
  }
  const found = [...ids];
  produceMemo.set(value, found);
  return found;
};

/** The distinct produce ids in a recipe that are in season now. */
export const recipeSeasonalMatches = (
  value: RecipeValue,
  month: number,
  region: RegionId,
): string[] => recipeProduce(value).filter((id) => isInSeason(id, month, region));

/** Non-negative boost: how many distinct in-season produce a recipe contains.
 *  0 when nothing matches or nothing is in season. */
export const seasonBoost = (value: RecipeValue, month: number, region: RegionId): number =>
  recipeSeasonalMatches(value, month, region).length;

export interface SeasonContext {
  month: number;
  region: RegionId;
}

/** Float in-season recipes toward the front — a STABLE partition, so a boosted
 *  recipe never drops and the relative order within each group is preserved.
 *  Never removes an entry. Pure (does not mutate the input). */
export const applySeasonBoost = (entries: CachedRecipe[], ctx: SeasonContext): CachedRecipe[] => {
  const inSeason: CachedRecipe[] = [];
  const rest: CachedRecipe[] = [];
  for (const entry of entries) {
    (seasonBoost(entry.value, ctx.month, ctx.region) > 0 ? inSeason : rest).push(entry);
  }
  return [...inSeason, ...rest];
};

/** The gated entry point: with the setting off, the ranking is byte-identical
 *  to the unboosted input (B-D6). */
export const rankWithSeason = (
  entries: CachedRecipe[],
  opts: { enabled: boolean } & SeasonContext,
): CachedRecipe[] => (opts.enabled ? applySeasonBoost(entries, opts) : entries);

/** URIs of the entries with at least one in-season ingredient — for badging. */
export const inSeasonUriSet = (
  entries: CachedRecipe[],
  ctx: SeasonContext,
): Set<string> => {
  const set = new Set<string>();
  for (const entry of entries) {
    if (seasonBoost(entry.value, ctx.month, ctx.region) > 0) set.add(entry.uri);
  }
  return set;
};

/** One row of the "In season" dropdown: a produce id and the name to show. */
export type SeasonOption = { id: string; label: string };

/** The in-season produce found across these recipes, sorted by label — what the
 *  "In season" dropdown offers. Surfaces what's good right now (B0). */
export const inSeasonOptions = (entries: readonly CachedRecipe[], ctx: SeasonContext): SeasonOption[] => {
  const ids = new Set<string>();
  for (const entry of entries) {
    for (const id of recipeSeasonalMatches(entry.value, ctx.month, ctx.region)) ids.add(id);
  }
  return [...ids]
    .map((id) => ({ id, label: byId.get(id)?.display ?? id }))
    .sort((a, b) => a.label.localeCompare(b.label));
};

/** Does a recipe use one of the picked in-season items? Nothing picked → every
 *  recipe passes; several picked → any one is enough. */
export const matchesSeasonPick = (value: RecipeValue, picks: readonly string[], ctx: SeasonContext): boolean => {
  if (picks.length === 0) return true;
  const matches = recipeSeasonalMatches(value, ctx.month, ctx.region);
  return picks.some((id) => matches.includes(id));
};
