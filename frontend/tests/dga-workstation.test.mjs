import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../src/dgaos/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    const name = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), root).href
      : specifier;
    try {
      return next(name, context);
    } catch (error) {
      if (!name.startsWith('.') && !name.startsWith('file:')) throw error;
      const base = new URL(name, context.parentURL);
      const candidate = [
        new URL(`${base.href}.ts`),
        new URL(`${base.href}.tsx`),
        new URL(`${base.href}/index.ts`),
      ].find((url) => existsSync(fileURLToPath(url)));
      if (!candidate) throw error;
      return next(candidate.href, context);
    }
  },
});

const { resolveDGAAuthority } = await import('../src/dgaos/lib/dga-permissions.ts');
const {
  DGA_WORKSTATION_APPS,
  MIN_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  createDefaultWorkstationSession,
  openOrFocusAppWindow,
  focusWindow,
  closeWindow,
  minimizeWindow,
  toggleMaximizeWindow,
  moveWindow,
  resizeWindow,
  arrangeWindows,
  sanitizeWorkstationSession,
  loadWorkstationSession,
  saveWorkstationSession,
  getWorkstationApp,
} = await import('../src/dgaos/lib/dga-workstation-store.ts');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('default session opens Briefings for authorized command director and preserves Operations E2E title', () => {
  const opsApp = getWorkstationApp('operations');
  assert.equal(opsApp.title, 'Operations workspace');
  assert.equal(opsApp.pinnedInDock, true);
  assert.equal(opsApp.defaultMaximized, true);

  const auth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 5, careers: { dga: { rankIndex: 5 } } },
  });
  const session = createDefaultWorkstationSession(auth);
  assert.equal(session.windows.length, 1);
  assert.equal(session.windows[0].appId, 'briefings');
  assert.equal(session.windows[0].maximized, true);
  assert.equal(session.rightRailOpen, false);
  assert.equal(session.activeWindowId, session.windows[0].id);
});

test('openOrFocusAppWindow deduplicates open windows and increments z-index ordering', () => {
  const auth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 5, careers: { dga: { rankIndex: 5 } } },
  });
  let session = createDefaultWorkstationSession(auth);
  const firstZ = session.windows[0].zIndex;

  const r1 = openOrFocusAppWindow(session, 'intelligence', auth);
  assert.equal(r1.allowed, true);
  session = r1.session;
  assert.equal(session.windows.length, 2);
  assert.ok(session.windows[1].zIndex > firstZ);
  assert.equal(session.activeWindowId, 'win-intelligence');

  // Opening intelligence again focuses without duplicating
  const prevZ = session.windows[1].zIndex;
  const r2 = openOrFocusAppWindow(session, 'briefings', auth);
  session = r2.session;
  assert.equal(session.activeWindowId, 'win-briefings');
  assert.equal(session.windows.length, 2);

  const r3 = openOrFocusAppWindow(session, 'intelligence', auth);
  session = r3.session;
  assert.equal(session.windows.length, 2);
  assert.ok(session.windows.find((w) => w.id === 'win-intelligence').zIndex > prevZ);
});

test('move, resize, minimize, maximize, arrangeWindows, and close preserve geometry bounds', () => {
  const auth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 5, careers: { dga: { rankIndex: 5 } } },
  });
  const canvas = { width: 1200, height: 740 };
  let session = createDefaultWorkstationSession(auth, canvas);
  session = openOrFocusAppWindow(session, 'intelligence', auth, { canvasSize: canvas }).session;

  // Move and clamp negative coordinates
  session = moveWindow(session, 'win-briefings', -50, -20, canvas);
  let briefings = session.windows.find((w) => w.id === 'win-briefings');
  assert.equal(briefings.x, 8);
  assert.equal(briefings.y, 8);

  // Resize clamps below minimums
  session = resizeWindow(session, 'win-briefings', 120, 90, canvas);
  briefings = session.windows.find((w) => w.id === 'win-briefings');
  assert.equal(briefings.width, MIN_WINDOW_WIDTH);
  assert.equal(briefings.height, MIN_WINDOW_HEIGHT);

  // Maximize & restore
  session = toggleMaximizeWindow(session, 'win-briefings');
  assert.equal(session.windows.find((w) => w.id === 'win-briefings').maximized, true);
  session = toggleMaximizeWindow(session, 'win-briefings');
  assert.equal(session.windows.find((w) => w.id === 'win-briefings').maximized, false);

  // Split & cascade arrangements
  session = arrangeWindows(session, 'split', canvas);
  const w1 = session.windows.find((w) => w.id === 'win-briefings');
  const w2 = session.windows.find((w) => w.id === 'win-intelligence');
  assert.ok(w2.x > w1.x);

  session = arrangeWindows(session, 'cascade', canvas);
  assert.equal(session.windows.every((w) => !w.minimized && !w.maximized), true);

  // Minimize switches active window to next visible window
  session = focusWindow(session, 'win-intelligence');
  session = minimizeWindow(session, 'win-intelligence');
  assert.equal(session.windows.find((w) => w.id === 'win-intelligence').minimized, true);
  assert.equal(session.activeWindowId, 'win-briefings');

  // Minimize all clears activeWindowId
  session = arrangeWindows(session, 'minimize_all', canvas);
  assert.equal(session.activeWindowId, null);

  // Close removes window
  session = closeWindow(session, 'win-intelligence');
  assert.equal(session.windows.length, 1);
});

test('session persistence round-trip and corrupt storage recovery', () => {
  const auth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 5, careers: { dga: { rankIndex: 5 } } },
  });
  const storage = memoryStorage();

  let session = createDefaultWorkstationSession(auth);
  session = {
    ...session,
    windows: session.windows.map((win) => win.appId === 'briefings'
      ? { ...win, x: 63, y: 47, width: 880, height: 540, maximized: false }
      : win),
    rightRailOpen: true,
  };
  session = openOrFocusAppWindow(session, 'trace', auth).session;
  session.shiftPhase = 'active';
  session.shiftHandoverNotes = 'Monitor DGA-26-356 toxicology chain.';
  assert.equal(saveWorkstationSession(session, storage), true);

  const restored = loadWorkstationSession(auth, storage);
  assert.equal(restored.windows.length, 2);
  const restoredBriefing = restored.windows.find((win) => win.appId === 'briefings');
  assert.deepEqual(
    { x: restoredBriefing.x, y: restoredBriefing.y, width: restoredBriefing.width, height: restoredBriefing.height, maximized: restoredBriefing.maximized },
    { x: 63, y: 47, width: 880, height: 540, maximized: false },
  );
  assert.equal(restored.rightRailOpen, true);
  assert.equal(restored.shiftPhase, 'active');
  assert.equal(restored.shiftHandoverNotes, 'Monitor DGA-26-356 toxicology chain.');

  // Corrupt JSON falls back cleanly
  storage.setItem('dgaos.workstation.session.v1', '{broken-json');
  const recovered = loadWorkstationSession(auth, storage);
  assert.equal(recovered.windows.length, 1);
  assert.equal(recovered.windows[0].appId, 'briefings');
  assert.equal(recovered.windows[0].maximized, true);
  assert.equal(recovered.rightRailOpen, false);

  // Unavailable/throwing storage returns false without throwing
  const brokenStorage = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.equal(saveWorkstationSession(session, brokenStorage), false);
  assert.equal(loadWorkstationSession(auth, brokenStorage).windows[0].appId, 'briefings');
});

test('permissions strictly strip TRACE and restricted workspaces for military_officer and civic_observer', () => {
  const directorAuth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 5, careers: { dga: { rankIndex: 5 } } },
  });
  const officerAuth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 3 },
    roleOverride: 'military_officer',
  });
  const civicAuth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { clearanceLevel: 1 },
  });

  // Director opens TRACE, Operations, and Armed Forces
  let session = createDefaultWorkstationSession(directorAuth);
  session = openOrFocusAppWindow(session, 'trace', directorAuth).session;
  session = openOrFocusAppWindow(session, 'operations', directorAuth).session;
  session = openOrFocusAppWindow(session, 'armed_forces', directorAuth).session;
  assert.equal(session.windows.length, 4);

  // Sanitize under military_officer strips TRACE and Operations
  const officerSanitized = sanitizeWorkstationSession(session, officerAuth);
  const officerApps = new Set(officerSanitized.windows.map((w) => w.appId));
  assert.equal(officerApps.has('trace'), false);
  assert.equal(officerApps.has('operations'), false);
  assert.equal(officerApps.has('armed_forces'), true);

  // Direct launch attempt of TRACE by military_officer is denied
  const deniedTrace = openOrFocusAppWindow(officerSanitized, 'trace', officerAuth);
  assert.equal(deniedTrace.allowed, false);

  // Sanitize under civic_observer leaves only public-permitted apps
  const civicSanitized = sanitizeWorkstationSession(session, civicAuth);
  const civicApps = new Set(civicSanitized.windows.map((w) => w.appId));
  assert.equal(civicApps.has('trace'), false);
  assert.equal(civicApps.has('briefings'), false);
  assert.equal(civicApps.has('armed_forces'), true);
  assert.ok(DGA_WORKSTATION_APPS.length >= 18);
});
