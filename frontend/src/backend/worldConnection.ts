import { WorldSyncClient, type WorldEntries } from './worldSync';
import { applyWorldEntries, inspectWorldRecords, worldStorageKeys } from './worldRecords';
import { mirrorWorldEntries } from './worldMirrors';

export async function restoreWorldEntries(entries: WorldEntries) {
  const previous = inspectWorldRecords(localStorage);
  const previousRaw = { ...previous.entries, ...previous.damagedRecords };
  // Never replace existing progress without first making a restorable device backup.
  if (Object.keys(previousRaw).length) {
    localStorage.setItem(`miraverse-world-backup-${crypto.randomUUID()}`, JSON.stringify({
      source: 'device', savedAt: new Date().toISOString(), entries: previous.entries,
      ...(Object.keys(previous.damagedRecords).length ? { damagedRecords: previous.damagedRecords } : {}),
    }));
  }
  const apply = (records: WorldEntries) => applyWorldEntries(localStorage, records);
  try {
    apply(entries);
    await mirrorWorldEntries(entries);
  } catch (error) {
    const keys = new Set([...worldStorageKeys(localStorage), ...Object.keys(previousRaw)]);
    for (const key of keys) {
      if (previousRaw[key] === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, previousRaw[key]);
    }
    await mirrorWorldEntries(previous.entries);
    throw error;
  }
}
export const worldConnection = new WorldSyncClient({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value), removeItem: key => localStorage.removeItem(key), get length() { return localStorage.length; }, key: index => localStorage.key(index) }, (...args) => fetch(...args), restoreWorldEntries, () => location.reload());
export async function connectWorld() {
  await worldConnection.start();
  const { useOSStore } = await import('../store/useOSStore');
  // Reconcile the optional player <-> Living World link after the saved world loads.
  void useOSStore.getState().reconcileLivingWorldLink();
  // App stores keep their existing offline persistence. Capture their records together
  // after synchronous WorkNet → mail → file changes have finished.
  window.setInterval(() => { if (!document.hidden) void worldConnection.sync(); }, 1500);
  window.addEventListener('online', () => void worldConnection.sync(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) void worldConnection.sync(); });
}
