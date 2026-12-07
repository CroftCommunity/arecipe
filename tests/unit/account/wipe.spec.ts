// Account danger zone — the data wipe (plan 2026-07-16-5). PDS side: only
// app.arecipe.* collections are enumerated (describeRepo) and deleted
// (listRecords pages → applyWrites batches); exchange.recipe.* and app.bsky.*
// survive BY CONSTRUCTION (prefix filter). Local side: localStorage cleared,
// our two IndexedDB databases deleted, only arecipe-* CacheStorage entries
// dropped. A wipe is not a sign-out — nothing here touches the OAuth store.
import type { Agent } from '@atproto/api';
import { describe, expect, it, vi } from 'vitest';
import { createSharing, createTally } from 'croft-pwa/tally';
import { REGISTRY } from '../../../src/tally/registry.js';
import {
  ARECIPE_DBS,
  ARECIPE_NSID_PREFIX,
  listArecipeCollections,
  wipeLocalData,
  wipePdsArecipeData,
} from '../../../src/account/wipe.js';

const DID = 'did:plc:wipeme000000000000000000';

type ListPage = { records: { uri: string }[]; cursor?: string };

/** Fake agent: describeRepo → the given collections; listRecords serves the
 * given pages per collection; applyWrites/deleteRecord calls are captured. */
const fakeAgent = (
  collections: string[],
  pagesByCollection: Record<string, ListPage[]>,
): {
  agent: Agent;
  applyWrites: ReturnType<typeof vi.fn>;
} => {
  const applyWrites = vi.fn().mockResolvedValue({ data: {} });
  const pageIndex = new Map<string, number>();
  const listRecords = vi.fn().mockImplementation((params: { collection: string }) => {
    const pages = pagesByCollection[params.collection] ?? [{ records: [] }];
    const i = pageIndex.get(params.collection) ?? 0;
    pageIndex.set(params.collection, i + 1);
    const page = pages[Math.min(i, pages.length - 1)] ?? { records: [] };
    return Promise.resolve({ data: page });
  });
  const describeRepo = vi.fn().mockResolvedValue({ data: { collections } });
  const agent = {
    did: DID,
    com: { atproto: { repo: { describeRepo, listRecords, applyWrites } } },
  } as unknown as Agent;
  return { agent, applyWrites };
};

const uris = (collection: string, n: number, from = 0): { uri: string }[] =>
  Array.from({ length: n }, (_, i) => ({ uri: `at://${DID}/${collection}/rkey${from + i}` }));

describe('listArecipeCollections', () => {
  it('keeps only the app.arecipe.* prefix — exchange.recipe and app.bsky survive', async () => {
    const { agent } = fakeAgent(
      [
        'app.arecipe.mealPlan',
        'exchange.recipe.recipe',
        'app.bsky.actor.profile',
        'app.arecipe.draft',
        'app.bsky.graph.follow',
      ],
      {},
    );
    await expect(listArecipeCollections(agent, DID)).resolves.toEqual([
      'app.arecipe.mealPlan',
      'app.arecipe.draft',
    ]);
    expect(ARECIPE_NSID_PREFIX).toBe('app.arecipe.');
  });
});

describe('wipePdsArecipeData', () => {
  it('deletes every record of every app.arecipe.* collection and nothing else', async () => {
    const { agent, applyWrites } = fakeAgent(
      ['app.arecipe.mealPlan', 'exchange.recipe.recipe', 'app.arecipe.interaction'],
      {
        'app.arecipe.mealPlan': [{ records: uris('app.arecipe.mealPlan', 2) }],
        'app.arecipe.interaction': [{ records: uris('app.arecipe.interaction', 1) }],
        'exchange.recipe.recipe': [{ records: uris('exchange.recipe.recipe', 3) }],
      },
    );
    const total = await wipePdsArecipeData(agent);
    expect(total).toBe(3);
    const calls = applyWrites.mock.calls as [
      { repo: string; writes: { collection: string; rkey: string }[] },
    ][];
    const written = calls.flatMap(([params]) => {
      expect(params.repo).toBe(DID);
      return params.writes;
    });
    expect(written.map((w) => w.collection).sort()).toEqual([
      'app.arecipe.interaction',
      'app.arecipe.mealPlan',
      'app.arecipe.mealPlan',
    ]);
    expect(written.every((w) => w.collection.startsWith(ARECIPE_NSID_PREFIX))).toBe(true);
  });

  it('follows listRecords cursors to the end of a collection', async () => {
    const { agent, applyWrites } = fakeAgent(['app.arecipe.comment'], {
      'app.arecipe.comment': [
        { records: uris('app.arecipe.comment', 2), cursor: 'page2' },
        { records: uris('app.arecipe.comment', 2, 2) },
      ],
    });
    const total = await wipePdsArecipeData(agent);
    expect(total).toBe(4);
    const calls = applyWrites.mock.calls as [{ writes: { rkey: string }[] }][];
    const rkeys = calls.flatMap(([params]) => params.writes.map((w) => w.rkey));
    expect(rkeys).toEqual(['rkey0', 'rkey1', 'rkey2', 'rkey3']);
  });

  it('chunks deletes into applyWrites batches of at most 200', async () => {
    const { agent, applyWrites } = fakeAgent(['app.arecipe.draft'], {
      'app.arecipe.draft': [{ records: uris('app.arecipe.draft', 250) }],
    });
    await wipePdsArecipeData(agent);
    const calls = applyWrites.mock.calls as [{ writes: unknown[] }][];
    const sizes = calls.map(([params]) => params.writes.length);
    expect(sizes).toEqual([200, 50]);
  });

  it('reports progress and skips applyWrites entirely for an empty repo', async () => {
    const { agent, applyWrites } = fakeAgent(['app.arecipe.mealPlan'], {
      'app.arecipe.mealPlan': [{ records: [] }],
    });
    const onProgress = vi.fn();
    await expect(wipePdsArecipeData(agent, onProgress)).resolves.toBe(0);
    expect(applyWrites).not.toHaveBeenCalled();

    const { agent: agent2 } = fakeAgent(['app.arecipe.mealPlan'], {
      'app.arecipe.mealPlan': [{ records: uris('app.arecipe.mealPlan', 1) }],
    });
    await wipePdsArecipeData(agent2, onProgress);
    expect(onProgress).toHaveBeenCalled();
  });

  it('fails loud without a signed-in DID', async () => {
    const agent = { com: { atproto: { repo: {} } } } as unknown as Agent;
    await expect(wipePdsArecipeData(agent)).rejects.toThrow(/signed-in/);
  });
});

describe('wipeLocalData', () => {
  it('clears storage, deletes our IndexedDB databases, and drops only arecipe-* caches', async () => {
    const clear = vi.fn();
    const deleted: string[] = [];
    const indexedDb = {
      deleteDatabase: (name: string) => {
        deleted.push(name);
        const req = { onsuccess: null as null | (() => void), onerror: null, onblocked: null };
        queueMicrotask(() => req.onsuccess?.());
        return req as unknown as IDBOpenDBRequest;
      },
    };
    const dropped: string[] = [];
    const cacheStore = {
      keys: () => Promise.resolve(['arecipe-v3', 'other-app-v1', 'arecipe-v2']),
      delete: (name: string) => {
        dropped.push(name);
        return Promise.resolve(true);
      },
    };
    const storage = { clear, length: 0, key: () => null, getItem: () => null, setItem: vi.fn() };
    await wipeLocalData({ storage, indexedDb, cacheStore });
    expect(clear).toHaveBeenCalledOnce();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(deleted).toEqual([...ARECIPE_DBS]);
    expect(deleted).toContain('arecipe');
    expect(deleted).toContain('arecipe-drafts');
    expect(dropped.sort()).toEqual(['arecipe-v2', 'arecipe-v3']);
  });

  it('does not hang when a database deletion is blocked by another tab', async () => {
    const indexedDb = {
      deleteDatabase: () => {
        const req = { onsuccess: null, onerror: null, onblocked: null as null | (() => void) };
        queueMicrotask(() => req.onblocked?.());
        return req as unknown as IDBOpenDBRequest;
      },
    };
    await expect(
      wipeLocalData({
        storage: { clear: vi.fn(), length: 0, key: () => null, getItem: () => null, setItem: vi.fn() },
        indexedDb,
        cacheStore: { keys: () => Promise.resolve([]), delete: () => Promise.resolve(true) },
      }),
    ).resolves.toBeUndefined();
  });
});

// "Delete my data" clears everything this device holds — but sharing of usage counts is ON
// by default, so clearing a cook's "off" would silently turn sharing back on. The refusal
// is kept; everything else usage counting stored goes. The choice is written and read back
// here with the library itself, so the key's name and value are the library's, not this
// test's (plans/2026-12-04-plan-usage-counts.md, phase 6).
describe('wipeLocalData and the usage-sharing choice', () => {
  const noDb = {
    deleteDatabase: () => {
      const req = { onsuccess: null as null | (() => void), onerror: null, onblocked: null };
      queueMicrotask(() => req.onsuccess?.());
      return req as unknown as IDBOpenDBRequest;
    },
  };
  const noCaches = { keys: () => Promise.resolve([]), delete: () => Promise.resolve(true) };

  /** A Storage backed by a Map, as much of it as the wipe and the library use. */
  const fakeStorage = () => {
    const data = new Map<string, string>();
    return {
      data,
      get length() {
        return data.size;
      },
      key: (index: number) => [...data.keys()][index] ?? null,
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
      clear: () => data.clear(),
    };
  };
  const sharingOf = (storage: ReturnType<typeof fakeStorage>, storageName?: string) =>
    createSharing({ app: REGISTRY.app, storage, privacySignal: () => false, ...(storageName ? { storageName } : {}) });
  const countSomething = (storage: ReturnType<typeof fakeStorage>, storageName?: string): void => {
    createTally({
      registry: REGISTRY,
      storage,
      transport: () => Promise.resolve({ action: 'mark-sent' as const }),
      sharing: sharingOf(storage, storageName).on,
      timeZone: () => 'Europe/Lisbon',
      log: { debug: () => undefined, info: () => undefined, warn: () => undefined },
      ...(storageName ? { storageName } : {}),
    }).record('page_recipe');
  };

  it('a cook who turned sharing off still has it off after the wipe, and nothing else of the counts remains', async () => {
    const storage = fakeStorage();
    storage.setItem('theme', 'dark');
    sharingOf(storage).choose(false);
    countSomething(storage);
    expect([...storage.data.keys()].filter((key) => key.startsWith('tally:')).length).toBeGreaterThan(1);

    await wipeLocalData({ storage, indexedDb: noDb, cacheStore: noCaches });

    expect(sharingOf(storage).state()).toEqual({ on: false, because: 'you', saved: true });
    expect([...storage.data.keys()]).toHaveLength(1);
    expect(storage.getItem('theme')).toBeNull();
  });

  it('keeps an "off" made on a preview or a local build under that build’s own name', async () => {
    const storage = fakeStorage();
    sharingOf(storage, 'preview').choose(false);
    sharingOf(storage, 'local').choose(false);
    countSomething(storage, 'preview');
    await wipeLocalData({ storage, indexedDb: noDb, cacheStore: noCaches });
    expect(sharingOf(storage, 'preview').state().on).toBe(false);
    expect(sharingOf(storage, 'local').state().on).toBe(false);
    expect(sharingOf(storage).state()).toEqual({ on: true, because: 'default', saved: true });
    expect([...storage.data.keys()]).toHaveLength(2);
  });

  it('keeps nothing when sharing was chosen on: the default is on, and a wipe is a wipe', async () => {
    const storage = fakeStorage();
    sharingOf(storage).choose(true);
    countSomething(storage);
    await wipeLocalData({ storage, indexedDb: noDb, cacheStore: noCaches });
    expect([...storage.data.keys()]).toEqual([]);
    expect(sharingOf(storage).state()).toEqual({ on: true, because: 'default', saved: true });
  });

  it('keeps nothing when no choice was ever made', async () => {
    const storage = fakeStorage();
    countSomething(storage);
    await wipeLocalData({ storage, indexedDb: noDb, cacheStore: noCaches });
    expect([...storage.data.keys()]).toEqual([]);
  });

  it('does not keep another app’s choice, or a key that merely looks similar', async () => {
    const storage = fakeStorage();
    storage.setItem('tally:croft-pwa:sharing', 'off');
    storage.setItem('tally:arecipe-other:sharing', 'off');
    storage.setItem('tally:arecipe:sharing:extra', 'off');
    storage.setItem('xtally:arecipe:sharing', 'off');
    await wipeLocalData({ storage, indexedDb: noDb, cacheStore: noCaches });
    expect([...storage.data.keys()]).toEqual([]);
  });
});
