// Feature B (seasonality) — the pure logic. Seasonality is only ever a boost,
// never a drag (B1): the ranking helper can float in-season recipes up but can
// never remove one or push a boosted one below where it sat, and with the
// setting off it is byte-identical to the unboosted order. Matching is
// curated-alias only (B-D3) — a fuzzy/substring implementation fails test 5.
import { describe, expect, it } from 'vitest';
import type { CachedRecipe } from '../../../src/recipes/cache.js';
import {
  applySeasonBoost,
  inSeasonOptions,
  isInSeason,
  matchesSeasonPick,
  matchProduceLine,
  rankWithSeason,
  seasonBoost,
} from '../../../src/seasonality/season.js';

const cached = (over: { uri?: string; ingredients?: string[] } = {}): CachedRecipe => ({
  uri: over.uri ?? `at://did:plc:x/exchange.recipe.recipe/${over.uri ?? 'r'}`,
  cid: 'cid',
  value: { ingredients: over.ingredients ?? [] },
  verified: true,
  cachedAt: '2026-07-08T00:00:00Z',
});

const uris = (entries: readonly CachedRecipe[]): string[] => entries.map((e) => e.uri);

describe('isInSeason', () => {
  it('is true inside the season set and false outside, and differs by region', () => {
    // Tomato is a northern-summer / southern-summer crop: July (7) is in season
    // in the Northern Hemisphere but out of season in the Southern.
    expect(isInSeason('tomato', 7, 'northern-temperate')).toBe(true);
    expect(isInSeason('tomato', 1, 'northern-temperate')).toBe(false);
    expect(isInSeason('tomato', 7, 'southern-temperate')).toBe(false);
    expect(isInSeason('tomato', 1, 'southern-temperate')).toBe(true);
  });

  it('returns false (not throw) for an unknown produce id', () => {
    expect(isInSeason('unicorn-fruit', 7, 'northern-temperate')).toBe(false);
  });
});

describe('seasonBoost', () => {
  it('is 0 for a recipe with no matching ingredient', () => {
    const value = cached({ ingredients: ['2 cups flour', '1 tsp salt', '3 eggs'] }).value;
    expect(seasonBoost(value, 7, 'northern-temperate')).toBe(0);
  });

  it('is positive for a recipe with a matching in-season ingredient', () => {
    const value = cached({ ingredients: ['2 tomatoes', '1 tsp salt'] }).value;
    expect(seasonBoost(value, 7, 'northern-temperate')).toBeGreaterThan(0);
  });
});

describe('matchProduceLine (curated aliases, read through the ingredient resolver)', () => {
  it('finds the produce in a line the way a cook writes it: quantity, prep and quality words', () => {
    // Measured 2026-12-22 on the live corpus: matching the bare parsed name tagged
    // 37 of 4,113 recipes for December, because none of these lines matched.
    expect(matchProduceLine('2 leeks, chopped')).toEqual(['leek']);
    expect(matchProduceLine('2 ripe tomatoes')).toEqual(['tomato']);
    expect(matchProduceLine('1 leek, white part chopped')).toEqual(['leek']);
    expect(matchProduceLine('½ lemon, juiced')).toEqual(['lemon']);
    expect(matchProduceLine('cherry tomatoes')).toEqual(['tomato']);
  });

  it('finds each produce named in an "or" line', () => {
    expect(matchProduceLine('2 cups diced pumpkin or squash').sort()).toEqual(['pumpkin', 'squash']);
  });

  it('finds produce the ingredient vocabulary does not know, by its head phrase', () => {
    expect(matchProduceLine('500 g brussels sprouts, halved')).toEqual(['brussels-sprout']);
  });

  it('does not match a different ingredient that only contains a produce word', () => {
    expect(matchProduceLine('sun-dried tomato paste')).toEqual([]);
    expect(matchProduceLine('2 tbsp lemon juice')).toEqual([]);
    expect(matchProduceLine('1 cup bean sprouts')).toEqual([]);
    expect(matchProduceLine('2 cups flour')).toEqual([]);
  });

  it('reads a coloured pepper as a bell pepper, and a bare "pepper" as the spice', () => {
    expect(matchProduceLine('1 red pepper, diced')).toEqual(['bell-pepper']);
    expect(matchProduceLine('1 green bell pepper')).toEqual(['bell-pepper']);
    expect(matchProduceLine('salt and pepper')).toEqual([]);
    expect(matchProduceLine('1 tsp black pepper')).toEqual([]);
  });

  it('keeps a variety alias narrow: a french bean is a green bean, a kidney bean is not', () => {
    expect(matchProduceLine('200 g french beans')).toEqual(['green-bean']);
    expect(matchProduceLine('1 can kidney beans')).toEqual([]);
  });
});

describe('inSeasonOptions — what the "In season" dropdown offers', () => {
  const july = { month: 7, region: 'northern-temperate' as const };

  it('lists each in-season produce found in the recipes once, sorted by its label', () => {
    const entries = [
      cached({ uri: 'a', ingredients: ['2 tomatoes', '1 cucumber, sliced'] }),
      cached({ uri: 'b', ingredients: ['3 ripe tomatoes', '1 lemon'] }), // lemon: not July
      cached({ uri: 'c', ingredients: ['2 cups flour'] }),
    ];
    expect(inSeasonOptions(entries, july)).toEqual([
      { id: 'cucumber', label: 'Cucumber' },
      { id: 'tomato', label: 'Tomatoes' },
    ]);
  });

  it('is empty when nothing in the recipes is in season', () => {
    expect(inSeasonOptions([cached({ ingredients: ['2 cups flour'] })], july)).toEqual([]);
  });
});

describe('matchesSeasonPick — filtering by a picked in-season item', () => {
  const july = { month: 7, region: 'northern-temperate' as const };
  const salad = cached({ ingredients: ['2 tomatoes', '1 cucumber'] }).value;
  const soup = cached({ ingredients: ['4 tomatoes'] }).value;
  const pancakes = cached({ ingredients: ['2 cups flour'] }).value;

  it('with nothing picked, every recipe passes', () => {
    expect(matchesSeasonPick(pancakes, [], july)).toBe(true);
  });

  it('keeps only recipes that use a picked item', () => {
    expect(matchesSeasonPick(salad, ['cucumber'], july)).toBe(true);
    expect(matchesSeasonPick(soup, ['cucumber'], july)).toBe(false);
    expect(matchesSeasonPick(pancakes, ['cucumber'], july)).toBe(false);
  });

  it('two picks widen the result: a recipe with either one passes', () => {
    expect(matchesSeasonPick(soup, ['cucumber', 'tomato'], july)).toBe(true);
  });

  it('a pick that is not in season this month matches nothing', () => {
    const tart = cached({ ingredients: ['2 lemons'] }).value;
    expect(matchesSeasonPick(tart, ['lemon'], july)).toBe(false);
  });
});

describe('applySeasonBoost — boost only, never a drag (B-D4)', () => {
  const north = { month: 7, region: 'northern-temperate' as const };

  it('never removes an entry and never demotes a boosted (in-season) entry', () => {
    const a = cached({ uri: 'at://x/1', ingredients: ['flour', 'sugar'] }); // out of season
    const b = cached({ uri: 'at://x/2', ingredients: ['flour'] }); // out of season
    const c = cached({ uri: 'at://x/3', ingredients: ['4 tomatoes'] }); // in season
    const input = [a, b, c];
    const out = applySeasonBoost(input, north);

    // Nothing removed: same multiset of uris.
    expect(new Set(uris(out))).toEqual(new Set(uris(input)));
    expect(out).toHaveLength(input.length);

    // The boosted (in-season) entry never sits lower than it did unboosted.
    const posBefore = uris(input).indexOf('at://x/3');
    const posAfter = uris(out).indexOf('at://x/3');
    expect(posAfter).toBeLessThanOrEqual(posBefore);

    // Stable within groups: the two out-of-season entries keep their order.
    expect(uris(out).filter((u) => u !== 'at://x/3')).toEqual(['at://x/1', 'at://x/2']);
  });

  it('does not mutate its input array', () => {
    const input = [cached({ uri: 'at://x/1', ingredients: ['4 tomatoes'] })];
    const copy = [...input];
    applySeasonBoost(input, north);
    expect(input).toEqual(copy);
  });
});

describe('rankWithSeason — off is byte-identical (B-D6)', () => {
  it('with the setting off, output is deep-equal to the unboosted ranking', () => {
    const input = [
      cached({ uri: 'at://x/1', ingredients: ['4 tomatoes'] }),
      cached({ uri: 'at://x/2', ingredients: ['flour'] }),
    ];
    const off = rankWithSeason(input, { enabled: false, month: 7, region: 'northern-temperate' });
    expect(off).toEqual(input);
  });
});
