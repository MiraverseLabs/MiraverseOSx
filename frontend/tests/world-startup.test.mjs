import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

registerHooks({ resolve(specifier, context, next) {
  try { return next(specifier, context); }
  catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.')) throw error;
    return next(`${specifier}.ts`, context);
  }
} });

function memory() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
}

test('startup hydrates the restored player before the first autosave', async () => {
  const storage = memory();
  const playerKey = 'miraverse-os-progress';
  let snapshot = {
    serverId: 'startup-world',
    revision: 4,
    updatedAt: null,
    entries: {
      [playerKey]: JSON.stringify({
        state: { gameplay: { player: { name: 'Database citizen', credits: 432 } }, isLoggedIn: true },
        version: 1,
      }),
    },
  };
  const uploads = [];
  const intervals = [];
  let resolveUpload;
  const uploaded = new Promise(resolve => { resolveUpload = resolve; });
  const originals = new Map(['localStorage', 'window', 'document', 'location', 'fetch'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));

  globalThis.localStorage = storage;
  globalThis.window = {
    localStorage: storage,
    setInterval: callback => { intervals.push(callback); return intervals.length; },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    external: {},
  };
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.location = { hostname: 'example.test', reload() {} };
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) !== '/api/world') return new Response('{}', { status: 404 });
    if (options.method === 'GET') return Response.json(snapshot);
    const body = JSON.parse(options.body);
    uploads.push(body);
    resolveUpload();
    snapshot = { ...snapshot, revision: snapshot.revision + 1, entries: body.entries };
    return Response.json(snapshot);
  };

  try {
    const { connectWorld } = await import('../src/backend/worldConnection.ts?startup-restore');
    await connectWorld();

    const { useOSStore } = await import('../src/store/useOSStore.ts');
    assert.equal(useOSStore.getState().gameplay.player.name, 'Database citizen');
    assert.equal(useOSStore.getState().gameplay.player.credits, 432);

    useOSStore.setState(state => ({ gameplay: {
      ...state.gameplay,
      player: { ...state.gameplay.player, credits: state.gameplay.player.credits + 5 },
    } }));
    assert.equal(intervals.length, 1);
    await intervals[0]();
    await uploaded;

    assert.equal(uploads.length, 1);
    const uploadedPlayer = JSON.parse(uploads[0].entries[playerKey]).state.gameplay.player;
    assert.equal(uploadedPlayer.name, 'Database citizen');
    assert.equal(uploadedPlayer.credits, 437);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});