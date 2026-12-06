import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Match Vite's extensionless TypeScript imports using Node's built-in TS support.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); }
    catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.')) throw error;
      return nextResolve(`${specifier}.ts`, context);
    }
  },
});

const mod = await import('../src/integration/livingWorldLink.ts');
const { segmentsToSteps, stepsToSegments, creditMirrorRequestId, reconcileLink, citizenBalance, runCitizens } = mod;
const bridge = await import('../src/integration/worknetSimulationBridge.ts');

const link = { runId: 'run-1', characterId: 'cit-1', canonicalPersonId: 'P-1', displayName: 'Tester', creditMirrorRevision: 0 };

test('segments map to simulation steps at the default 30-minute step', () => {
  assert.equal(segmentsToSteps(30, 1), 12);
  assert.equal(segmentsToSteps(30, 4), 48);
  assert.equal(segmentsToSteps(60, 1), 6);
});

test('step conversion clamps to the API range', () => {
  assert.equal(segmentsToSteps(30, 0), 1);
  assert.equal(segmentsToSteps(30, 9999), 1440);
  assert.equal(segmentsToSteps(Number.NaN, 1), 12);
});

test('steps convert back to player segments', () => {
  assert.equal(stepsToSegments(30, 12), 1);
  assert.equal(stepsToSegments(30, 144), 12);
  assert.equal(stepsToSegments(60, 6), 1);
});

test('credit mirror request id is stable and revision-scoped', () => {
  const a = creditMirrorRequestId(link, 28);
  const b = creditMirrorRequestId(link, 28);
  assert.equal(a, b);
  assert.notEqual(a, creditMirrorRequestId({ ...link, creditMirrorRevision: 1 }, 28));
  assert.notEqual(a, creditMirrorRequestId(link, 29));
});

test('reconcile derives player time from the authoritative run clock', () => {
  const clock = { elapsed_minutes: 360 * 10, step_minutes: 30, tick_count: 120 };
  const result = reconcileLink(link, clock, 500);
  assert.equal(result.timeCycleCount, 2);
  assert.equal(result.timeSegmentIndex, 2);
  assert.equal(result.creditBaseline, 500);
});

test('reconcile tolerates a missing citizen balance', () => {
  const clock = { elapsed_minutes: 0, step_minutes: 30, tick_count: 0 };
  const result = reconcileLink(link, clock, undefined);
  assert.equal(result.creditBaseline, null);
  assert.equal(result.timeCycleCount, 0);
  assert.equal(result.timeSegmentIndex, 0);
});

test('citizen balance and roster read from a run snapshot', () => {
  const snapshot = {
    run: { run_id: 'run-1', name: 'R', revision: 1, calendar: {}, state: { citizens: {
      'cit-1': { name: 'Tester', balance: 250 },
      'cit-2': { name: 'Other' },
    } } },
    clock: { elapsed_minutes: 0, step_minutes: 30, tick_count: 0 },
    date: 'Year 0',
    transactions: [],
  };
  assert.equal(citizenBalance(snapshot, 'cit-1'), 250);
  assert.equal(citizenBalance(snapshot, 'cit-2'), null);
  const roster = runCitizens(snapshot);
  assert.equal(roster.length, 2);
  assert.equal(roster[0].characterId, 'cit-1');
});

const completion = {
  missionId: 'ms-shift-02',
  track: 'engineer',
  orderId: 'WORK:ms-shift-02:28',
  subject: 'Relay calibration',
  evaluation: 90,
  credits: 350,
  xp: 120,
  institution: 'WORKNET // ENGINEER',
  position: 'Junior Engineer',
};

test('worknet event payload records the order and rewards', () => {
  const event = bridge.buildWorknetEvent(completion);
  assert.equal(event.kind, 'worknet');
  assert.match(event.title, /WORK:ms-shift-02:28/);
  assert.match(event.description, /350 credits/);
  assert.match(event.description, /120 career XP/);
});

test('employment is assigned only when the citizen has no career', () => {
  assert.equal(bridge.shouldAssignCareer([], 'cit-1'), true);
  assert.equal(bridge.shouldAssignCareer([{ characterId: 'cit-1', title: 'Engineer' }], 'cit-1'), false);
  assert.equal(bridge.shouldAssignCareer([{ characterId: 'cit-2' }], 'cit-1'), true);
});

test('credit changes queued before a reply reserve distinct mirror revisions', async () => {
  const values = new Map();
  globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  globalThis.window = { localStorage: globalThis.localStorage, location: { protocol: 'http:' } };
  const { useOSStore } = await import('../src/store/useOSStore.ts');
  const { enqueue } = await import('../src/integration/livingWorldLink.ts');
  const originalFetch = globalThis.fetch;
  const requests = [];
  let releaseFirst;
  const firstReply = new Promise(resolve => { releaseFirst = resolve; });
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    if (requests.length === 1) await firstReply;
    return Response.json({ alreadyApplied: false });
  };
  try {
    const initial = useOSStore.getState();
    useOSStore.setState(state => ({ gameplay: { ...state.gameplay, timeCycleCount: 28, player: { ...state.gameplay.player, credits: 100 }, livingWorldLink: { ...link } } }));
    useOSStore.getState().addCredits(5);
    useOSStore.getState().addCredits(7);
    assert.equal(useOSStore.getState().gameplay.livingWorldLink.creditMirrorRevision, 2);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].requestId, 'player-mirror:run-1:cit-1:28:0');
    const nextLink = { ...link, runId: 'run-2', characterId: 'cit-2', creditMirrorRevision: 9 };
    useOSStore.setState(state => ({ gameplay: { ...state.gameplay, livingWorldLink: nextLink } }));
    releaseFirst();
    await enqueue(() => Promise.resolve());
    assert.equal(requests.length, 2);
    assert.notEqual(requests[0].requestId, requests[1].requestId);
    assert.equal(requests[1].requestId, 'player-mirror:run-1:cit-1:28:1');
    assert.equal(useOSStore.getState().gameplay.livingWorldLink.characterId, 'cit-2');
    assert.equal(useOSStore.getState().gameplay.livingWorldLink.creditMirrorRevision, 9);
    useOSStore.setState(initial, true);
  } finally {
    releaseFirst();
    await enqueue(() => Promise.resolve());
    globalThis.fetch = originalFetch;
  }
});

test('fresh citizen starts without the previous Living World link or postal keepsakes', async () => {
  const values = new Map();
  globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  globalThis.window = { localStorage: globalThis.localStorage, location: { protocol: 'http:' } };
  globalThis.location = { hostname: 'localhost' };
  const { useOSStore } = await import('../src/store/useOSStore.ts');
  const { usePostalStore } = await import('../src/store/usePostalStore.ts');
  const { STARTER_RESIDENCES, STARTER_BACKGROUNDS } = await import('../src/gameplay/FreshPlayerSave.ts');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({});
  try {
    useOSStore.setState(state => ({ gameplay: { ...state.gameplay, livingWorldLink: { ...link } } }));
    usePostalStore.setState({ shipments: [], collectedItems: ['Previous keepsake'] });
    const result = await useOSStore.getState().startFreshPlayerSave({
      displayName: 'New Citizen', homeRealm: 'Orynvell',
      residenceId: STARTER_RESIDENCES[0].id, backgroundId: STARTER_BACKGROUNDS[0].id,
    });
    assert.equal(result.ok, true);
    assert.equal(useOSStore.getState().gameplay.livingWorldLink, null);
    assert.deepEqual(usePostalStore.getState().collectedItems, []);
  } finally { globalThis.fetch = originalFetch; }
});