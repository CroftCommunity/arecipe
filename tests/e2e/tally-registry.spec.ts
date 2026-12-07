// The built app publishes what it counts (croft-pwa docs/TALLY-CONTRACT.md § 3): the file at
// /tally-registry.json is the registry module, whole and unchanged.
import { expect, test } from '@playwright/test';
import { REGISTRY } from '../../src/tally/registry.js';

test('/tally-registry.json is served and is exactly what the app declares', async ({ request }) => {
  const res = await request.get('/tally-registry.json');
  expect(res.status()).toBe(200);
  const served = (await res.json()) as typeof REGISTRY;
  expect(served).toEqual(JSON.parse(JSON.stringify(REGISTRY)));
  expect(served.app).toBe('arecipe');
  expect(served.origins).toEqual(['https://arecipe.app']);
  expect(Object.keys(served.metrics)).toContain('page_recipe');
});
