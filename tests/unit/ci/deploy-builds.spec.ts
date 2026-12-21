// The two jobs that replace the live site (the deploy on main, and the daily snapshot
// refresh) must build the same way. The refresh once built without the signing seed, and
// nothing noticed. Behaviors:
// - each of the two builds is signed, must be signed, and is given the usage receiver
// - the receiver's address is the same in both, and is the real one
// - no other workflow gives a build the receiver's address or the signing seed
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = '.github/workflows';
const read = (name: string): string => readFileSync(`${DIR}/${name}`, 'utf8');

/** The `env:` keys and values of the step that runs `npm run build`, up to the next step. */
const buildEnv = (name: string): Record<string, string> => {
  const text = read(name);
  const start = text.indexOf('- run: npm run build\n');
  if (start === -1) return {};
  const rest = text.slice(start + 1);
  const next = rest.search(/\n {6}- /);
  const step = next === -1 ? rest : rest.slice(0, next);
  const env: Record<string, string> = {};
  for (const m of step.matchAll(/^ {10}([A-Z_]+): (.+)$/gm)) env[m[1] as string] = (m[2] as string).trim();
  return env;
};

const LIVE = ['ci.yml', 'snapshot-refresh.yml'];

describe('the builds that replace the live site', () => {
  it.each(LIVE)('%s signs, must sign, and sends usage counts to the receiver', (name) => {
    expect(read(name)).toContain('pages-deploy.sh root dist');
    expect(buildEnv(name)).toEqual({
      ARECIPE_SIGNING_SEED: '${{ secrets.ARECIPE_SIGNING_SEED }}',
      ARECIPE_REQUIRE_SIGNED: "'1'",
      TALLY_ENDPOINT: 'https://tally.croft.ing/v1/report',
    });
  });

  it('no other workflow is given the receiver or the seed', () => {
    const others = readdirSync(DIR).filter((f) => f.endsWith('.yml') && !LIVE.includes(f));
    expect(others.length).toBeGreaterThan(0);
    for (const name of others) {
      expect(read(name), name).not.toContain('TALLY_ENDPOINT');
      expect(read(name), name).not.toContain('ARECIPE_SIGNING_SEED');
    }
  });

  it('each live workflow names them once, in its build step only', () => {
    for (const name of LIVE) {
      expect(read(name).match(/^\s+TALLY_ENDPOINT:/gm), name).toHaveLength(1);
      expect(read(name).match(/^\s+ARECIPE_SIGNING_SEED:/gm), name).toHaveLength(1);
    }
  });
});
