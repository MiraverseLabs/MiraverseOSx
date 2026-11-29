import React, { useState, useSyncExternalStore } from 'react';
import { CheckCircle2, CloudOff, RefreshCw } from 'lucide-react';
import { worldConnection, restoreWorldEntries } from '../backend/worldConnection';
import { createWorldBackup, parseWorldBackup } from '../backend/worldBackup';
import type { WorldEntries } from '../backend/worldSync';
import {
  listArchivedSaves,
  readArchivedSavePayload,
  deleteArchivedSave,
  type ArchivedWorldSummary,
} from '../gameplay/FreshPlayerSave';
import '../styles/apps/WorldSaveSettings.css';

export default function WorldSaveSettings() {
  const status = useSyncExternalStore(worldConnection.subscribe, worldConnection.getStatus);
  const remote = worldConnection.getRemoteSummary();
  const Icon = status.state === 'saved' ? CheckCircle2 : status.state === 'offline' || status.state === 'conflict' ? CloudOff : RefreshCw;
  const busy = status.state === 'loading' || status.state === 'saving';
  const [backup, setBackup] = useState<WorldEntries | null>(null);
  const [backupMessage, setBackupMessage] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [confirmResetWorld, setConfirmResetWorld] = useState(false);
  const [resettingWorld, setResettingWorld] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [archives, setArchives] = useState<ArchivedWorldSummary[]>(() => listArchivedSaves());
  const handleResetWorld = async () => {
    setResettingWorld(true);
    setResetMessage('');
    try {
      const res = await fetch('/api/livingworld/clock/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`Reset service returned HTTP ${res.status}.`);
      const data = await res.json().catch(() => ({}));
      setResetMessage(
        data?.message
          || 'Meridion world clock, citizen activity, events, and simulated populations have been returned to Day 1 · 08:00. Your MAID, home, funds, records, and personal progress are preserved.',
      );
      setConfirmResetWorld(false);
    } catch (error) {
      setResetMessage(error instanceof Error ? error.message : 'Could not reset the Meridion world clock.');
    } finally {
      setResettingWorld(false);
    }
  };
  const download = () => {
    try {
      const snapshot = createWorldBackup(localStorage);
      const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url;
      link.download = `miraverse-world-${new Date().toISOString().slice(0, 10)}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupMessage(`Backup downloaded with ${Object.keys(snapshot.entries).length} saved stores.`);
    } catch (error) { setBackupMessage(error instanceof Error ? error.message : 'Could not create a backup.'); }
  };
  return <section className="world-save-settings" aria-labelledby="world-save-title">
    <h3 id="world-save-title">Your saved world</h3>
    <p className="world-save-state" data-state={status.state} role="status"><Icon size={18} aria-hidden="true" />{status.message}</p>
    <p>Your progress saves automatically, including mail, files, browser records, and agency work. Offline changes stay on this device until the connection returns.</p>
    {status.state === 'conflict' ? <>
      <p>This browser and the database have different progress. Choose which copy to continue with. A backup is kept before either copy is replaced.</p>
      <p>Database save: {remote?.updatedAt ? new Date(remote.updatedAt).toLocaleString() : 'Not yet dated'} · Revision {remote?.revision ?? '—'}</p>
      <div className="world-save-actions"><button onClick={() => void worldConnection.keepDeviceCopy()}>Keep this browser’s progress</button><button onClick={() => void worldConnection.loadDatabaseCopy()}>Load database save</button></div>
    </> : <>
      {status.updatedAt && <p className="world-save-timestamp">Last database save: {new Date(status.updatedAt).toLocaleString()}</p>}
      <button disabled={busy} onClick={() => void worldConnection.sync(true)}>{busy ? status.message : 'Save now'}</button>
    </>}
    <h3>Backup and restore</h3>
    <p>Download your saved world, including agency cases, TRACE records, drafts, reports, citizen identities, and issued documents.</p>
    <div className="world-save-actions"><button onClick={download} disabled={restoring}>Download world backup</button><label>Choose world backup<input aria-label="Choose world backup" type="file" accept=".json,application/json" disabled={restoring} onChange={async event => {
      const file = event.target.files?.[0]; setBackup(null); setBackupMessage('');
      if (!file) return;
      if (file.size > 16 * 1024 * 1024) { setBackupMessage('Choose a backup smaller than 16 MB.'); return; }
      try { const entries = parseWorldBackup(await file.text()); setBackup(entries); setBackupMessage(`Ready to restore ${Object.keys(entries).length} saved stores. Your current world will be backed up first.`); }
      catch (error) { setBackupMessage(error instanceof Error ? error.message : 'Could not read this backup.'); }
    }}/></label></div>
    {backup && <div className="world-save-actions"><button disabled={restoring} onClick={async () => {
      setRestoring(true);
      try { await restoreWorldEntries(backup); location.reload(); }
      catch (error) { setBackupMessage(error instanceof Error ? error.message : 'Could not restore this backup.'); setRestoring(false); }
    }}>{restoring ? 'Restoring…' : 'Restore selected backup'}</button><button disabled={restoring} onClick={() => { setBackup(null); setBackupMessage(''); }}>Cancel restore</button></div>}
    {backupMessage && <p role="status">{backupMessage}</p>}
    <h3>Reset World</h3>
    <p>Return the world clock, citizen activity, events, and simulated populations to their starting conditions (Day 1 · 08:00). Canonical lore remains intact, and your MAID, home, funds, records, and personal progress are preserved. After a reset, boot still offers Resume.</p>
    {!confirmResetWorld ? (
      <div className="world-save-actions">
        <button type="button" disabled={resettingWorld} onClick={() => setConfirmResetWorld(true)}>
          Reset World to Starting Conditions
        </button>
      </div>
    ) : (
      <div className="world-save-actions" role="alertdialog" aria-label="Confirm Reset World">
        <button type="button" disabled={resettingWorld} onClick={() => void handleResetWorld()}>
          {resettingWorld ? 'Resetting Meridion…' : 'Confirm Reset World'}
        </button>
        <button type="button" disabled={resettingWorld} onClick={() => setConfirmResetWorld(false)}>
          Cancel
        </button>
      </div>
    )}
    {resetMessage && <p role="status">{resetMessage}</p>}
    <h3>Archived worlds &amp; Administrator saves</h3>
    <p>When you start a fresh player save, your prior Administrator or citizen world is archived here so you can return to it anytime.</p>
    {archives.length === 0 ? (
      <p>No archived worlds on this device yet.</p>
    ) : (
      <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '8px' }}>
        {archives.map(item => (
          <li key={item.archiveId} style={{ border: '1px solid rgba(148,163,184,0.35)', borderRadius: '10px', padding: '10px 12px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div>
              <strong>{item.label}</strong>
              <div style={{ fontSize: '12px', opacity: 0.78 }}>
                {item.characterName}{item.wasAdmin ? ' · Administrator' : ''} · {new Date(item.archivedAt).toLocaleString()} · {item.storeCount} stores
              </div>
            </div>
            <div className="world-save-actions">
              <button
                type="button"
                disabled={restoring}
                onClick={async () => {
                  const payload = readArchivedSavePayload(item.storageKey);
                  if (!payload) { setBackupMessage('Archive payload could not be read.'); return; }
                  setRestoring(true);
                  try { await restoreWorldEntries(payload.entries); location.reload(); }
                  catch (error) { setBackupMessage(error instanceof Error ? error.message : 'Restore failed.'); setRestoring(false); }
                }}
              >
                Restore archive
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={() => {
                  setArchives(deleteArchivedSave(item.archiveId));
                  setBackupMessage(`Removed archive "${item.label}".`);
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    )}
  </section>;
}
