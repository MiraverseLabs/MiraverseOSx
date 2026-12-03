import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { restoreHomePersonalization } from '../src/gameplay/Housing.ts';
import {
  normalizeInterfacePreferences,
  resolveReducedMotion,
} from '../src/store/interfacePreferences.ts';

const tmpDir = mkdtempSync(join(tmpdir(), 'miraverse-fresh-save-'));
const bundlePath = join(tmpDir, 'fresh-save.mjs');
const bankingBundlePath = join(tmpDir, 'banking.mjs');
await Promise.all([
  build({
    entryPoints: [new URL('../src/gameplay/FreshPlayerSave.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')],
    outfile: bundlePath,
    bundle: true,
    format: 'esm',
    platform: 'node',
  }),
  build({
    entryPoints: [new URL('../src/gameplay/Banking.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')],
    outfile: bankingBundlePath,
    bundle: true,
    format: 'esm',
    platform: 'node',
  }),
]);
const {
  archiveCurrentWorld,
  listArchivedSaves,
  readArchivedSavePayload,
  deleteArchivedSave,
  buildFreshGameplayPatch,
  CREATION_LINEAGE_RECORDS,
  CREATION_LINEAGE_BY_CLASSIFICATION,
  STARTER_RESIDENCES,
  STARTER_BACKGROUNDS,
} = await import(pathToFileURL(bundlePath).href);
const { openOrynBankAccount } = await import(pathToFileURL(bankingBundlePath).href);
test.after(() => { try { rmSync(tmpDir, { recursive: true, force: true }); } catch {} });

function memoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
}

test('fresh player save requires explicit residence, isolates Administrator progress, and seeds AURA/ORYN/Faith Medical inbox', () => {
  assert.throws(
    () => buildFreshGameplayPatch({
      displayName: 'No Home',
      homeRealm: 'Fross',
      residenceId: '',
      backgroundId: STARTER_BACKGROUNDS[0].id,
    }, 'MAID-FR-00512344'),
    /starter residence/i,
  );

  const fresh = buildFreshGameplayPatch({
    displayName: 'Lyra Solis',
    alias: '@lyra.solis',
    gender: 'Woman',
    pronouns: 'she/her',
    homeRealm: 'Fross',
    homelandSettlement: 'Southwake',
    speciesId: 'MR-001',
    inheritanceExpression: 'dormant',
    personalTraits: 'Observant, quiet voice',
    currentJob: 'Library Archival Assistant',
    careerAmbition: 'AURA Civic Investigator & Archivist',
    affiliations: ['Royal Archive Readers Circle'],
    primaryColorHouse: 'White',
    secondaryColorHouse: 'Blue',
    residenceId: STARTER_RESIDENCES[1].id,
    backgroundId: STARTER_BACKGROUNDS[1].id,
  }, 'MAID-FR-00512345');

  assert.equal(fresh.player.isAdmin, false);
  assert.equal(fresh.player.clearanceLevel, 1);
  assert.equal(fresh.player.level, 1);
  assert.deepEqual(fresh.player.rewardItems, []);
  assert.deepEqual(fresh.player.completedWorknetMissionIds, []);
  assert.deepEqual(fresh.player.completedNoticeIds, []);
  assert.equal(fresh.player.skills.Programming.level, 1);
  assert.equal(fresh.identity.maid, 'MAID-FR-00512345');
  assert.equal(fresh.identity.homeland, 'Southwake, Fross');
  assert.equal(fresh.identity.residenceId, STARTER_RESIDENCES[1].id);
  assert.equal(fresh.identity.primaryColorHouse, 'White');
  assert.equal(fresh.identity.secondaryColorHouse, 'Blue');
  assert.equal(fresh.identity.currentJob, 'Library Archival Assistant');
  assert.equal(fresh.identity.careerAmbition, 'AURA Civic Investigator & Archivist');
  assert.equal(fresh.characterProfile.affinity, 'Dormant potential');
  assert.equal(fresh.player.credits, 0);
  assert.equal(fresh.player.banking.accountOpened, false);
  assert.equal(fresh.player.banking.openingFundsAmount, STARTER_BACKGROUNDS[1].credits);
  assert.equal(fresh.firstDayEmails.length, 3);
  assert.equal(fresh.firstDayEmails[0].serviceAction.appId, 'passport');
  assert.equal(fresh.firstDayEmails[1].serviceAction.appId, 'bank');
  assert.equal(fresh.firstDayEmails[2].serviceAction.url, 'https://faithmed.aure/appointments');

  // Opening ORYN Vault records opening funds exactly once (idempotent)
  const opened1 = openOrynBankAccount(fresh.player, 'MAID-FR-00512345');
  assert.equal(opened1.ok, true);
  assert.equal(opened1.player.credits, STARTER_BACKGROUNDS[1].credits);
  assert.equal(opened1.player.banking.accountOpened, true);
  const opened2 = openOrynBankAccount(opened1.player, 'MAID-FR-00512345');
  assert.equal(opened2.ok, true);
  assert.equal(opened2.player, undefined);
});

test('lineage records expose all 4 classifications, exclude fauna/Deity, and Nephele homeland never auto-grants pure Nether Manipulation', () => {
  assert.ok(CREATION_LINEAGE_RECORDS.length > 0);
  assert.equal(CREATION_LINEAGE_BY_CLASSIFICATION.elemental_human.length, 8);
  assert.ok(CREATION_LINEAGE_BY_CLASSIFICATION.biological_species.length > 0);
  assert.ok(CREATION_LINEAGE_BY_CLASSIFICATION.regional_subspecies.length > 0);
  assert.equal(CREATION_LINEAGE_BY_CLASSIFICATION.hybrid_ancestry.length, 6);
  assert.equal(CREATION_LINEAGE_RECORDS.some(r => r.name === 'Deity'), false);
  assert.equal(CREATION_LINEAGE_RECORDS.some(r => r.category === 'Practices & statuses'), false);

  const sub = CREATION_LINEAGE_BY_CLASSIFICATION.regional_subspecies[0];
  const subCitizen = buildFreshGameplayPatch({
    displayName: 'Elowen Frost',
    homeRealm: 'Fross',
    homelandSettlement: 'Northwake',
    lineageClassification: 'regional_subspecies',
    speciesId: sub.id,
    residenceId: STARTER_RESIDENCES[0].id,
    backgroundId: STARTER_BACKGROUNDS[0].id,
  }, 'MAID-FR-00588888');
  assert.equal(subCitizen.identity.lineageClassification, 'regional_subspecies');
  assert.equal(subCitizen.identity.subspeciesId, sub.id);

  const hyb = CREATION_LINEAGE_BY_CLASSIFICATION.hybrid_ancestry[0];
  const hybCitizen = buildFreshGameplayPatch({
    displayName: 'Caelum Dawn',
    homeRealm: 'Orynvell',
    homelandSettlement: 'Aureline',
    lineageClassification: 'hybrid_ancestry',
    speciesId: hyb.id,
    residenceId: STARTER_RESIDENCES[0].id,
    backgroundId: STARTER_BACKGROUNDS[0].id,
  }, 'MAID-OR-00577777');
  assert.equal(hybCitizen.identity.lineageClassification, 'hybrid_ancestry');
  assert.equal(hybCitizen.identity.hybridAncestryId, hyb.id);

  const nepheleCitizen = buildFreshGameplayPatch({
    displayName: 'Soren Vale',
    homeRealm: 'Nephele',
    homelandSettlement: 'Serafin',
    speciesId: 'MR-153',
    residenceId: STARTER_RESIDENCES[0].id,
    backgroundId: STARTER_BACKGROUNDS[0].id,
  }, 'MAID-NE-00599999');
  assert.doesNotMatch(nepheleCitizen.characterProfile.affinity, /^pure nether manipulation$/i);
});

test('archiving Administrator world preserves a restorable snapshot before fresh save', () => {
  const store = memoryStorage();
  store.setItem('miraverse-os-progress', JSON.stringify({ state: { gameplay: { player: { name: 'ADMINISTRATOR', isAdmin: true } } } }));
  const archived = archiveCurrentWorld('Administrator Archive', 'ADMINISTRATOR', true, store);
  assert.ok(archived);
  assert.equal(archived.wasAdmin, true);
  assert.equal(listArchivedSaves(store).length, 1);
  const payload = readArchivedSavePayload(archived.storageKey, store);
  assert.ok(payload && payload.entries['miraverse-os-progress']);
  const remaining = deleteArchivedSave(archived.archiveId, store);
  assert.equal(remaining.length, 0);
});

test('home personalization restores palettes, placements, framed photos, and keepsakes safely', () => {
  const restored = restoreHomePersonalization({
    palette: 'sage',
    suiteNickname: 'Fourth-Floor Conservatory',
    doorplateNote: 'Tea is on',
    placements: { desk: 'Bedroom', invalid: 'NotAZone' },
    photos: [
      { id: 'p1', dataUrl: 'data:image/png;base64,AAAA', caption: 'Harbor dusk' },
      { id: 'bad', dataUrl: 'javascript:alert(1)', caption: 'Blocked' },
    ],
    customKeepsakes: [{ id: 'k1', title: 'Frost crystal', story: 'From Northwake' }],
  });
  assert.equal(restored.palette, 'sage');
  assert.equal(restored.suiteNickname, 'Fourth-Floor Conservatory');
  assert.equal(restored.placements.desk, 'Bedroom');
  assert.equal(restored.photos.length, 1);
  assert.equal(restored.photos[0].caption, 'Harbor dusk');
  assert.equal(restored.customKeepsakes.length, 1);
});

test('comfort preferences normalize text scale, reduced motion, transparency, separate audio volumes, and notifications', () => {
  const prefs = normalizeInterfacePreferences({
    appearance: 'dark',
    density: 'comfortable',
    textScale: 'large',
    reducedMotion: 'reduce',
    transparency: 'solid',
    musicVolume: 130,
    effectsVolume: -10,
    notifications: 'important',
  });
  assert.equal(prefs.textScale, 'large');
  assert.equal(prefs.reducedMotion, 'reduce');
  assert.equal(prefs.transparency, 'solid');
  assert.equal(prefs.musicVolume, 100);
  assert.equal(prefs.effectsVolume, 0);
  assert.equal(prefs.notifications, 'important');
  assert.equal(resolveReducedMotion('reduce', false), true);
  assert.equal(resolveReducedMotion('full', true), false);
  assert.equal(resolveReducedMotion('system', true), true);
});
