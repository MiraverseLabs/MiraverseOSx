/**
 * Fresh-Player Save, Administrator Archival, and Guided Character Onboarding.
 *
 * Ensures starting a new character NEVER leaks Administrator skills, clearance,
 * inventory, or root identity into the new player save, while preserving a
 * restorable archive of the prior world (including Administrator progress).
 */
import { createWorldBackup } from '../backend/worldBackup';
type WorldBackup = ReturnType<typeof createWorldBackup>;
import { CAREER_REGISTRY } from './CareerRegistry';
import { restoreCharacterProfile, type CharacterProfile } from './CharacterProfile';
import { findSpeciesRecord, SPECIES_RECORDS, type SpeciesRecord } from '../game-content/species/registry';

export type LineageClassification =
  | 'elemental_human'
  | 'biological_species'
  | 'regional_subspecies'
  | 'hybrid_ancestry';

export const LINEAGE_CLASSIFICATION_OPTIONS: readonly { id: LineageClassification; label: string; detail: string }[] = [
  { id: 'elemental_human', label: 'Elemental human populations', detail: 'The eight sovereign realm human populations (MR-001 to MR-243).' },
  { id: 'biological_species', label: 'Biological species', detail: 'Distinct sapient and supernatural species across Meridion.' },
  { id: 'regional_subspecies', label: 'Regional subspecies', detail: 'Region-adapted elven, fae, fairy, nymph, dwarven, and sprite lineages.' },
  { id: 'hybrid_ancestry', label: 'Hybrid ancestry', detail: 'Mixed and descendant lineages such as Lightborn, Nephilim, Demi-Angel, and Dhampir.' },
];

const REGIONAL_SUBSPECIES_FAMILIES = new Set([
  'Elven',
  'Fairy',
  'Nymph',
  'Dwarven',
  'Sprite',
  'Dryad',
  'Pixie',
  'Merfolk',
  'Siren',
  'Sylph',
  'Gnome',
]);

export function classifyLineageRecord(record: SpeciesRecord): LineageClassification {
  if (record.category === 'Elemental humans') return 'elemental_human';
  if (record.family === 'Mixed / descendant') return 'hybrid_ancestry';
  if (REGIONAL_SUBSPECIES_FAMILIES.has(record.family)) return 'regional_subspecies';
  return 'biological_species';
}

export const CREATION_LINEAGE_RECORDS: readonly SpeciesRecord[] = SPECIES_RECORDS.filter(
  r =>
    r.category === 'Elemental humans'
    || r.category === 'Sapient & supernatural'
    || (r.category === 'Celestial & ancestry' && r.name !== 'Deity'),
);

export const ANGELIC_CHOIR_RECORDS: readonly SpeciesRecord[] = SPECIES_RECORDS.filter(
  r => r.category === 'Angelic choirs',
);

export const CREATION_LINEAGE_BY_CLASSIFICATION: Record<LineageClassification, readonly SpeciesRecord[]> = {
  elemental_human: CREATION_LINEAGE_RECORDS.filter(r => classifyLineageRecord(r) === 'elemental_human'),
  biological_species: CREATION_LINEAGE_RECORDS.filter(r => classifyLineageRecord(r) === 'biological_species'),
  regional_subspecies: CREATION_LINEAGE_RECORDS.filter(r => classifyLineageRecord(r) === 'regional_subspecies'),
  hybrid_ancestry: CREATION_LINEAGE_RECORDS.filter(r => classifyLineageRecord(r) === 'hybrid_ancestry'),
};

export function isProvisionalSpecies(record: Pick<SpeciesRecord, 'status' | 'profileStatus'> | undefined): boolean {
  if (!record) return false;
  const combined = `${record.status || ''} ${record.profileStatus || ''}`.toLowerCase();
  return combined.includes('provisional') || (!combined.includes('established') && !combined.includes('canonical'));
}

export const GENDER_OPTIONS = [
  'Woman',
  'Man',
  'Non-binary',
  'Genderfluid',
  'Agender',
  'Prefer not to say',
] as const;

export interface ColorHouseOption {
  id: string;
  name: string;
  note: string;
}

export const COLOR_HOUSE_OPTIONS: readonly ColorHouseOption[] = [
  { id: 'White', name: 'White House', note: 'White’s governing lineage remains unresolved.' },
  { id: 'Red', name: 'Red House', note: 'Fire, passion, and forge traditions.' },
  { id: 'Orange', name: 'Orange House', note: 'Craft, trade, and civic industry.' },
  { id: 'Yellow', name: 'Yellow House', note: 'Radiance, scholarship, and public arts.' },
  { id: 'Green', name: 'Green House', note: 'Living earth, botany, and stewardship.' },
  { id: 'Blue', name: 'Blue House', note: 'Tides, navigation, and quiet counsel.' },
  { id: 'Purple', name: 'Purple House', note: 'Aether, archives, and diplomatic houses.' },
  { id: 'Black', name: 'Black House', note: 'Night, shadowcraft, and sovereign watch.' },
  { id: 'Brown', name: 'Brown House', note: 'Hearth, stonework, and enduring roots.' },
];

export const CURRENT_JOB_OPTIONS = [
  'New Arrival (Seeking First Post)',
  'Municipal Records Clerk (Part-Time)',
  'Courier & Meridion Post Runner',
  'Cafe & Market Attendant',
  'Library Archival Assistant',
  'Independent Craftsperson',
  'Academy Student',
  'Apprentice Technician',
] as const;

export const CAREER_AMBITION_OPTIONS = [
  'Undecided — Explore Meridion First',
  'AURA Civic Investigator & Archivist',
  'SpellForge Researcher & Arcane Engineer',
  'Faith Medical Clinician & Bio-Aura Specialist',
  'Diplomatic Envoy & Inter-Realm Liaison',
  'Independent Studio Founder & Media Creator',
  'Master Artisan & Guild Proprietor',
  'DGA Intelligence & Security Analyst',
] as const;

export const AFFILIATION_OPTIONS = [
  'Aureline Civic Commons',
  'Dawn University & AureLearn',
  'Cyberium Academy Alumni / Prospect',
  'Aureline Artisans Guild',
  'Royal Archive Readers Circle',
  'Faith Medical Community Volunteers',
  'Meridion Independent Creators',
  'Unaffiliated / Independent',
] as const;

export type InheritanceExpression =
  | 'unassessed'
  | 'dominant'
  | 'dual'
  | 'composite'
  | 'dormant'
  | 'ancestral'
  | 'multiple';

export const INHERITANCE_EXPRESSION_OPTIONS: readonly { id: InheritanceExpression; label: string; detail: string }[] = [
  { id: 'unassessed', label: 'Unassessed / Discover later', detail: 'Leave expression open until explored in play.' },
  { id: 'dominant', label: 'Dominant affinity', detail: 'Primary inherited affinity expressed clearly.' },
  { id: 'dual', label: 'Dual affinity', detail: 'Two distinct affinities carried together.' },
  { id: 'composite', label: 'Composite affinity', detail: 'Blended expression formed from combined lineages.' },
  { id: 'dormant', label: 'Dormant potential', detail: 'Hereditary potential currently unawakened.' },
  { id: 'ancestral', label: 'Ancestral echo', detail: 'Affinity surfacing from an earlier generation.' },
  { id: 'multiple', label: 'Multiple affinities', detail: 'Broad hereditary potential shaped by training.' },
];

export interface HomelandRealmOption {
  realm: string;
  regionCode: string;
  mapUrl: string;
  settlements: readonly string[];
}

export const HOMELAND_REALM_OPTIONS: readonly HomelandRealmOption[] = [
  { realm: 'Orynvell', regionCode: 'OR', mapUrl: '/media/maps/orynvell.jpg', settlements: ['Aureline', 'Clarion Spire', 'Aetherfall Terraces', 'Luminis Isle'] },
  { realm: 'Fross', regionCode: 'FR', mapUrl: '/media/maps/fross.jpg', settlements: ['Northwake', 'Southwake', 'Frostmere Lake', 'Wintergate Keep'] },
  { realm: 'Lumia', regionCode: 'LU', mapUrl: '/media/maps/lumia.jpg', settlements: ['Rhyna', 'Meriport', 'Radiant Harbor', 'Dawnrise Terraces'] },
  { realm: 'Marlowe', regionCode: 'MA', mapUrl: '/media/maps/marlowe.jpg', settlements: ['Marlowe Island City', 'Coralspire Port', 'Tidebloom Port', 'Reefhaven Port'] },
  { realm: 'Brisland', regionCode: 'BR', mapUrl: '/media/maps/brisland.jpg', settlements: ['Elodia', 'Velloran Spire', 'Windcrest Aerie', 'Greenvale'] },
  { realm: 'Kaji', regionCode: 'KA', mapUrl: '/media/maps/kaji.jpg', settlements: ['Balisya', 'Dunashara', 'Sulmark Hot Springs', 'Kailo Atoll'] },
  { realm: 'Nephele', regionCode: 'NE', mapUrl: '/media/maps/nephele.jpg', settlements: ['Serafin', 'Netherspire Citadel', 'Threnwald Forest', 'Sable Headlands'] },
  { realm: 'Ve’Raylia', regionCode: 'VR', mapUrl: '/media/maps/veraylia.jpg', settlements: ['Elmore', 'Sylvanreach', 'Riverfall', 'Mossveil Enclave', 'Leafharbor'] },
];

export const ARCHIVED_SAVES_INDEX_KEY = 'miraverse-archived-saves-v1';

export interface ArchivedWorldSummary {
  archiveId: string;
  storageKey: string;
  label: string;
  characterName: string;
  wasAdmin: boolean;
  archivedAt: string;
  storeCount: number;
}

export interface StarterResidenceOption {
  id: string;
  name: string;
  building: string;
  unit: string;
  city: string;
  realm: string;
  style?: string;
  formattedAddress: string;
  description: string;
}

export interface StarterBackgroundOption {
  id: string;
  label: string;
  credits: number;
  bits: number;
  tagline: string;
  welcomeNote: string;
}

export const STARTER_RESIDENCES: readonly StarterResidenceOption[] = [
  {
    id: 'vector-4b',
    name: 'Vector House · Suite 4B',
    building: 'Vector House',
    unit: 'Suite 4B',
    city: 'Aureline',
    realm: 'Orynvell',
    style: 'Corner City Suite',
    formattedAddress: 'Suite 4B, Vector House, Aureline, Orynvell OR-1042, Meridion',
    description: 'Fourth-floor corner suite overlooking Broad Street with quiet study light.',
  },
  {
    id: 'glassline-2a',
    name: 'Glassline Lofts · Unit 2A',
    building: 'Glassline Lofts',
    unit: 'Unit 2A',
    city: 'Aureline',
    realm: 'Orynvell',
    style: 'Creative Studio Loft',
    formattedAddress: 'Unit 2A, Glassline Lofts, Glassline District, Aureline, Orynvell OR-1108, Meridion',
    description: 'Bright studio loft near transit relays, studios, and the evening markets.',
  },
  {
    id: 'dawnson-12',
    name: 'Dawnson Scholar Quarters · Room 12',
    building: 'Dawnson Hall',
    unit: 'Room 12',
    city: 'Dawnson',
    realm: 'Orynvell',
    style: 'Collegiate Hall',
    formattedAddress: 'Room 12, Dawnson Hall, Dawnson, Aureline, Orynvell OR-1204, Meridion',
    description: 'Peaceful collegiate room steps from Dawn University and the open reading gardens.',
  },
  {
    id: 'rosemont-3c',
    name: 'Rosemont Conservatory Flat · 3C',
    building: 'Rosemont Terrace',
    unit: 'Flat 3C',
    city: 'Aureline',
    realm: 'Orynvell',
    style: 'Atelier Townhouse',
    formattedAddress: 'Flat 3C, 14 Rosemont Terrace, Crown Terrace, Aureline, Orynvell OR-1052, Meridion',
    description: 'High-ceilinged townhouse flat with bay windows overlooking the editorial galleries and portrait conservatory.',
  },
  {
    id: 'clarion-18f',
    name: 'Clarion Spire Sky-Studio · 18F',
    building: 'Clarion Spire Residences',
    unit: 'Unit 18F',
    city: 'Clarion Spire',
    realm: 'Orynvell',
    style: 'High-Rise Sky Studio',
    formattedAddress: 'Unit 18F, Clarion Spire Residences, Clarion Spire, Orynvell OR-2018, Meridion',
    description: 'Glass-walled skyline residence perched above the aether transit lanes with sweeping twilight views.',
  },
  {
    id: 'frostmere-7',
    name: 'Frostmere Hearth Cottage · No. 7',
    building: 'Frostmere Row',
    unit: 'Cottage 7',
    city: 'Northwake',
    realm: 'Fross',
    style: 'Lakeside Timber Cottage',
    formattedAddress: 'Cottage 7, Frostmere Row, Northwake, Fross FR-3107, Meridion',
    description: 'Warm cedar-and-stone cottage with a sunken hearth, frosted glass skylights, and lakeside pier access.',
  },
  {
    id: 'dawnrise-2b',
    name: 'Dawnrise Sun-Terrace Villa · 2B',
    building: 'Dawnrise Terraces',
    unit: 'Villa 2B',
    city: 'Rhyna',
    realm: 'Lumia',
    style: 'Sunlit Terrace Flat',
    formattedAddress: 'Villa 2B, Dawnrise Terraces, Rhyna, Lumia LU-4022, Meridion',
    description: 'Luminous sandstone apartment with an arched balcony, citrus planters, and golden morning reflections.',
  },
  {
    id: 'coralspire-4',
    name: 'Coralspire Tidal Boathouse · Pier 4',
    building: 'Coralspire Quay',
    unit: 'Loft 4',
    city: 'Marlowe Island City',
    realm: 'Marlowe',
    style: 'Waterfront Loft',
    formattedAddress: 'Loft 4, Pier 4, Coralspire Quay, Marlowe Island City, Marlowe MA-5040, Meridion',
    description: 'Breezy timber loft cantilevered over turquoise harbor water with lantern-lit walkways below.',
  },
  {
    id: 'windcrest-east',
    name: 'Windcrest Canopy Bungalow · East',
    building: 'Windcrest Aeries',
    unit: 'East Bungalow',
    city: 'Elodia',
    realm: 'Brisland',
    style: 'Elevated Wind-House',
    formattedAddress: 'East Bungalow, Windcrest Aeries, Elodia, Brisland BR-6112, Meridion',
    description: 'Open-plan cliffside home suspended among wind-chime walkways and meadow-scented updrafts.',
  },
  {
    id: 'dunashara-5',
    name: 'Dunashara Courtyard Riad · Suite 5',
    building: 'Old Quarter Riad',
    unit: 'Suite 5',
    city: 'Balisya',
    realm: 'Kaji',
    style: 'Courtyard Sanctuary',
    formattedAddress: 'Suite 5, Old Quarter Riad, Balisya, Kaji KA-7015, Meridion',
    description: 'Tiled courtyard residence with shaded colonnades, warm thermal stone floors, and rooftop stargazing.',
  },
  {
    id: 'sable-9b',
    name: 'Sable Lantern Townhouse · 9B',
    building: 'Sable Walk',
    unit: 'Suite 9B',
    city: 'Serafin',
    realm: 'Nephele',
    style: 'Velvet Walk-Up',
    formattedAddress: 'Suite 9B, Sable Walk, Netherspire Ward, Serafin, Nephele NE-8092, Meridion',
    description: 'Atmospheric wrought-iron walk-up with tall gothic casements, dark oak shelving, and quiet mist views.',
  },
  {
    id: 'mossveil-3',
    name: 'Mossveil Greenhouse Loft · Glade 3',
    building: 'Mossveil Enclave',
    unit: 'Loft 3',
    city: 'Elmore',
    realm: 'Ve’Raylia',
    style: 'Botanical Loft',
    formattedAddress: 'Loft 3, Glade 3, Mossveil Enclave, Elmore, Ve’Raylia VR-9033, Meridion',
    description: 'Sun-dappled timber loft wrapped in living ivy, botanical glasshouse panes, and gentle brook acoustics.',
  },
  {
    id: 'wintergate-6',
    name: 'Wintergate Stone Mezzanine · 6A',
    building: 'Wintergate Keep Terraces',
    unit: 'Mezzanine 6A',
    city: 'Wintergate Keep',
    realm: 'Fross',
    style: 'Heated Stone Loft',
    formattedAddress: 'Mezzanine 6A, Wintergate Keep Terraces, Wintergate Keep, Fross FR-3406, Meridion',
    description: 'Vaulted frost-glass mezzanine warmed by geothermal conduits and overlooking the lantern-lit snow bridges.',
  },
  {
    id: 'meriport-11',
    name: 'Meriport Sun-Canal Flat · No. 11',
    building: 'Radiant Quay Apartments',
    unit: 'Flat 11',
    city: 'Meriport',
    realm: 'Lumia',
    style: 'Canalfront Apartment',
    formattedAddress: 'Flat 11, Radiant Quay Apartments, Meriport, Lumia LU-4111, Meridion',
    description: 'Airy alabaster apartment overlooking the mirrored canals with woven sun-screens and harbor chimes.',
  },
  {
    id: 'tidebloom-8',
    name: 'Tidebloom Cliffside Studio · 8C',
    building: 'Seafoam Terraces',
    unit: 'Studio 8C',
    city: 'Tidebloom Port',
    realm: 'Marlowe',
    style: 'Coastal Terrace Studio',
    formattedAddress: 'Studio 8C, Seafoam Terraces, Tidebloom Port, Marlowe MA-5208, Meridion',
    description: 'Salt-breeze artist studio carved above the coral coves with wraparound shutters and tidepool stairs.',
  },
  {
    id: 'threnwald-4',
    name: 'Threnwald Observatory Flat · 4D',
    building: 'Duskwood Spire',
    unit: 'Flat 4D',
    city: 'Threnwald Forest',
    realm: 'Nephele',
    style: 'Forest Spire Flat',
    formattedAddress: 'Flat 4D, Duskwood Spire, Threnwald Forest, Nephele NE-8244, Meridion',
    description: 'Quiet slate-roofed attic flat ringed by silver pines with an arched skylight built for night-sky study.',
  },
];

export const STARTER_BACKGROUNDS: readonly StarterBackgroundOption[] = [
  {
    id: 'citizen',
    label: 'Aureline Resident',
    credits: 500,
    bits: 25,
    tagline: 'Balanced starting stipend for everyday city life, transit, and local work.',
    welcomeNote: 'Your municipal stipend and Aureline citizen transit pass are active.',
  },
  {
    id: 'scholar',
    label: 'Academy Scholar',
    credits: 420,
    bits: 40,
    tagline: 'Modest credits with extra Research Bits for SpellForge and academic coursework.',
    welcomeNote: 'Your AureLearn study desk and initial research bit allocation are ready.',
  },
  {
    id: 'artisan',
    label: 'Independent Artisan',
    credits: 650,
    bits: 20,
    tagline: 'Higher starting savings for suite furnishings, supplies, and guild contracts.',
    welcomeNote: 'Your workshop ledger and WORKNET independent contractor profile are active.',
  },
];

export const REALM_REGION_CODES: Record<string, string> = {
  Orynvell: 'OR',
  Fross: 'FR',
  Lumia: 'LU',
  Marlowe: 'MA',
  Brisland: 'BR',
  Kaji: 'KA',
  Nephele: 'NE',
  'Ve’Raylia': 'VR',
};

export interface FreshCharacterOnboardingInput {
  displayName: string;
  alias?: string;
  pronouns?: string;
  gender?: string;
  homeRealm: string;
  homelandSettlement?: string;
  lineageClassification?: LineageClassification;
  speciesId?: string;
  subspeciesId?: string;
  hybridAncestryId?: string;
  ancestry?: string;
  inheritanceExpression?: InheritanceExpression;
  affinity?: string;
  personalTraits?: string;
  currentJob?: string;
  careerAmbition?: string;
  affiliations?: string[];
  primaryColorHouse?: string;
  secondaryColorHouse?: string;
  portrait?: string;
  bio?: string;
  residenceId: string;
  backgroundId: string;
}

export function listArchivedSaves(storage: Storage = localStorage): ArchivedWorldSummary[] {
  try {
    const raw = JSON.parse(storage.getItem(ARCHIVED_SAVES_INDEX_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function readArchivedSavePayload(storageKey: string, storage: Storage = localStorage): WorldBackup | null {
  try {
    const raw = JSON.parse(storage.getItem(storageKey) || 'null');
    return raw && typeof raw === 'object' && raw.entries ? (raw as WorldBackup) : null;
  } catch {
    return null;
  }
}

export function deleteArchivedSave(archiveId: string, storage: Storage = localStorage): ArchivedWorldSummary[] {
  const list = listArchivedSaves(storage);
  const target = list.find(item => item.archiveId === archiveId);
  if (target) {
    try { storage.removeItem(target.storageKey); } catch {}
  }
  const next = list.filter(item => item.archiveId !== archiveId);
  try { storage.setItem(ARCHIVED_SAVES_INDEX_KEY, JSON.stringify(next)); } catch {}
  return next;
}

/**
 * Snapshots the current browser world (including Administrator progress) into a named,
 * restorable archive before starting a fresh player save.
 */
export function archiveCurrentWorld(
  label: string,
  characterName: string,
  wasAdmin: boolean,
  storage: Storage = localStorage,
): ArchivedWorldSummary | null {
  try {
    const backup = createWorldBackup(storage);
    const storeCount = Object.keys(backup.entries).length;
    if (storeCount === 0) return null;
    const archiveId = `archive-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const storageKey = `miraverse-world-archive-${archiveId}`;
    storage.setItem(storageKey, JSON.stringify(backup));
    const entry: ArchivedWorldSummary = {
      archiveId,
      storageKey,
      label,
      characterName: characterName || (wasAdmin ? 'ADMINISTRATOR' : 'Previous Citizen'),
      wasAdmin,
      archivedAt: new Date().toISOString(),
      storeCount,
    };
    const existing = listArchivedSaves(storage);
    const updated = [entry, ...existing].slice(0, 12);
    storage.setItem(ARCHIVED_SAVES_INDEX_KEY, JSON.stringify(updated));
    return entry;
  } catch {
    return null;
  }
}

export async function allocateFreshMaid(homeRealm: string): Promise<string> {
  const code = REALM_REGION_CODES[homeRealm] || 'OR';
  if (typeof fetch === 'function' && typeof window !== 'undefined' && /^https?:$/i.test(window.location?.protocol || '')) {
    try {
      const res = await fetch('/api/canonical/maids/allocate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ regionCode: code, notes: 'Fresh player onboarding allocation' }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.maid === 'string' && data.maid.startsWith('MAID-')) {
          return data.maid;
        }
      }
    } catch {
      // Fall back cleanly to deterministic offline MAID
    }
  }
  const serial = String(Math.floor(50000000 + Math.random() * 49999999));
  return `MAID-${code}-${serial}`;
}

export function buildFreshGameplayPatch(
  input: FreshCharacterOnboardingInput,
  allocatedMaid: string,
) {
  const displayName = input.displayName.trim() || 'New Citizen';
  const alias = (input.alias || '').trim().replace(/^@/, '') || displayName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
  const residence = STARTER_RESIDENCES.find(r => r.id === input.residenceId);
  if (!residence) {
    throw new Error('Please explicitly choose an available starter residence before completing registration.');
  }
  const background = STARTER_BACKGROUNDS.find(b => b.id === input.backgroundId) || STARTER_BACKGROUNDS[0];
  const species = input.speciesId ? findSpeciesRecord(input.speciesId) : undefined;
  const lineageClassification: LineageClassification =
    input.lineageClassification || (species ? classifyLineageRecord(species) : 'elemental_human');
  const subspeciesId =
    input.subspeciesId
    || (species && lineageClassification === 'regional_subspecies' ? species.id : undefined);
  const hybridAncestryId =
    input.hybridAncestryId
    || (species && lineageClassification === 'hybrid_ancestry' ? species.id : undefined);
  const expression: InheritanceExpression = input.inheritanceExpression || 'unassessed';
  const homelandSettlement = (input.homelandSettlement || '').trim();
  const homelandLabel = homelandSettlement ? `${homelandSettlement}, ${input.homeRealm}` : input.homeRealm;
  const primaryColorHouse = (input.primaryColorHouse || '').trim();
  const secondaryColorHouse = (input.secondaryColorHouse || '').trim();
  const currentJob = (input.currentJob || '').trim() || CURRENT_JOB_OPTIONS[0];
  const careerAmbition = (input.careerAmbition || '').trim() || CAREER_AMBITION_OPTIONS[0];
  const affiliations = Array.isArray(input.affiliations) ? input.affiliations.filter(Boolean) : [];
  // Choosing Nephele as a homeland NEVER automatically grants pure Nether Manipulation (5% realm population figure).
  const rawAffinity = (input.affinity || '').trim();
  const defaultSpeciesAffinity =
    expression === 'dormant'
      ? 'Dormant potential'
      : input.homeRealm === 'Nephele' && !rawAffinity
        ? 'Unassessed (homeland does not auto-grant pure Nether Manipulation)'
        : species?.affinity && !species.affinity.toLowerCase().includes('pure nether')
          ? species.affinity
          : 'Unassessed';
  const affinity = rawAffinity || defaultSpeciesAffinity;

  const characterProfile: CharacterProfile = restoreCharacterProfile({
    displayName,
    alias,
    pronouns: (input.pronouns || '').trim(),
    gender: (input.gender || '').trim(),
    speciesId: species?.id || '',
    ancestry: (input.ancestry || '').trim(),
    affinity,
    bio: (input.bio || '').trim(),
    homeDescription: residence.description,
    practiceIds: [],
    interests: [],
    currentJob,
    careerAmbition,
    affiliations,
    primaryColorHouse,
    secondaryColorHouse,
    appearance: (input.personalTraits || '').trim(),
    portrait: (input.portrait || '').trim(),
  });

  const freshSkills = {
    Programming: { level: 1, xp: 0 },
    Networking: { level: 1, xp: 0 },
    Spellcasting: { level: 1, xp: 0 },
    Engineering: { level: 1, xp: 0 },
    Communication: { level: 1, xp: 0 },
    Creativity: { level: 1, xp: 0 },
    Research: { level: 1, xp: 0 },
    CyberSecurity: { level: 1, xp: 0 },
    Cryptography: { level: 1, xp: 0 },
  };

  const freshCareers = Object.fromEntries(
    Object.values(CAREER_REGISTRY).map(c => [c.id, { rankIndex: 0, xp: 0, title: c.tierTitles[0] }]),
  );

  const freshIdentity = {
    fingerprint: true,
    facial: true,
    auraBaseline: true,
    citizenId: allocatedMaid,
    maid: allocatedMaid,
    profileDisplayName: displayName,
    profileAlias: alias,
    gender: (input.gender || '').trim(),
    barcode: `AURE-${allocatedMaid.slice(-8)}`,
    signalSignature: `${affinity} · Citizen Baseline`,
    profileTags: [`#${input.homeRealm.replace(/[^A-Za-z0-9]/g, '')}`, `#${background.id}`],
    declaredRegion: input.homeRealm,
    homeland: homelandLabel,
    lineageClassification,
    speciesId: species?.id || '',
    subspeciesId: subspeciesId || null,
    hybridAncestryId: hybridAncestryId || null,
    inheritanceExpression: expression,
    currentJob,
    careerAmbition,
    affiliations,
    primaryColorHouse,
    secondaryColorHouse,
    registeredAddress: residence.formattedAddress,
    residenceId: residence.id,
    residenceName: residence.name,
  };

  const freshPlayer = {
    name: displayName,
    alias,
    isAdmin: false,
    creatorMode: false,
    clearanceLevel: 1,
    level: 1,
    xp: 0,
    credits: 0,
    bits: background.bits,
    banking: {
      version: 1 as const,
      savings: 0,
      entries: [] as {
        id: string; at: string; kind: 'deposit' | 'withdraw' | 'transfer' | 'gameplay'; memo: string;
        credits: number; savings: number; bits: number;
        balanceAfter: { credits: number; savings: number; bits: number };
      }[],
      recipientBalances: {} as Record<string, number>,
      accountOpened: false,
      openingDepositRecorded: false,
      openingFundsAmount: background.credits,
      accountMaid: allocatedMaid,
    },
    stamina: 95,
    auraHealth: 100,
    conditions: [] as string[],
    dgaVerified: false,
    lineageDecrypted: false,
    hackedNodes: 0,
    starterPhase: 1,
    roomComfort: 50,
    dormComfort: 50,
    unlockedHousingUpgrades: ['banner'],
    residenceId: residence.id,
    residenceAddress: residence.formattedAddress,
    residenceLabel: residence.name,
    backgroundId: background.id,
    dreamLogs: [] as string[],
    forgedSpells: [] as string[],
    rewardItems: [] as string[],
    completedMissions: [] as string[],
    completedWorknetMissionIds: [] as string[],
    completedNoticeIds: [] as string[],
    discoveredShrines: [] as string[],
    worknetOrders: {},
    reputation: {
      campus: 10,
      dga: 10,
      faith: 10,
      archive: 10,
      vector: 5,
      delegation: 10,
      orynvell: 15,
    },
    skills: freshSkills,
    careers: freshCareers,
    npcVectors: {},
  };

  const welcomeEvent = {
    id: `EVT-ONBOARD-${Date.now()}`,
    category: 'civic' as const,
    title: `AURA Citizen Onboarding Completed — ${displayName}`,
    summary: `Issued ${allocatedMaid}, registered residence at ${residence.name}, prepared ORYN Vault opening funds (${background.credits} cr / ${background.bits} bits, ${background.label}), and connected personal communications (@${alias}).`,
    institution: 'Orynvell Civic Registry & AURA',
    cycle: 1,
    timestamp: new Date().toISOString(),
    tags: ['onboarding', 'aura', 'fresh-save'],
  };

  const nowIso = new Date().toISOString();
  const auraCardEmail = {
    id: `MAIL-ONBOARD-AURA-${Date.now()}`,
    sender: 'AURA Civic Identity Office',
    senderAddress: 'registry@orynvell.gov',
    faction: 'AURA Citizen Registry',
    subject: `Your AURA Citizen Card Is Issued — ${displayName} (${allocatedMaid})`,
    preview: `Your official AURA identity card (${allocatedMaid}) and registered address at ${residence.name} are active.`,
    body: [
      `Welcome to Meridion, ${displayName} (@${alias}).`,
      '',
      `Your official AURA Citizen Card has been issued:`,
      `• MAID: ${allocatedMaid}`,
      `• Homeland: ${homelandLabel}`,
      `• Registered Residence: ${residence.formattedAddress}`,
      primaryColorHouse ? `• Primary Color House (Birth): ${primaryColorHouse}${primaryColorHouse === 'White' ? ' (White’s governing lineage remains unresolved)' : ''}` : '• Primary Color House (Birth): Unrecorded',
      secondaryColorHouse ? `• Secondary Color House (Current Legal Affiliation): ${secondaryColorHouse}` : '• Secondary Color House: None recorded',
      `• Current Role: ${currentJob} · Career Ambition: ${careerAmbition}`,
      species ? `• Recorded Lineage: ${species.name} (${species.id})${isProvisionalSpecies(species) ? ' [Provisional lore]' : ''}` : '• Recorded Lineage: Open to update in Settings → My Character.',
      '',
      'Open your AURA Citizen Card below to inspect your civic record anytime.',
    ].join('\n'),
    time: 'Day 1 · 08:00',
    timestamp: nowIso,
    read: false,
    folder: 'inbox' as const,
    accountType: 'institutional' as const,
    category: 'institution' as const,
    institutionalSeal: 'AURA-CIVIC-ID',
    linkedApp: 'passport',
    serviceAction: {
      label: 'Open AURA Citizen Card',
      appId: 'passport',
      section: 'identity',
    },
  };

  const orynVaultEmail = {
    id: `MAIL-ONBOARD-ORYN-${Date.now() + 1}`,
    sender: 'ORYN Vault Personal Treasury',
    senderAddress: 'accounts@orynvault.aure',
    faction: 'ORYN Vault',
    subject: `Open Your ORYN Vault Account (${allocatedMaid})`,
    preview: `Your MAID is pre-verified. Open your personal treasury account to record your ${background.credits.toLocaleString()} ₢ opening funds.`,
    body: [
      `Greetings ${displayName},`,
      '',
      `ORYN Vault has received your civic registration under ${allocatedMaid}.`,
      `Your starting allocation of ${background.credits.toLocaleString()} ₢ (${background.label}) is ready to be recorded once when you activate your account.`,
      '',
      `• Autofilled MAID: ${allocatedMaid}`,
      `• Registered Residence: ${residence.name}`,
      `• Opening Allocation: ${background.credits.toLocaleString()} ₢ (recorded once upon activation)`,
      '',
      'Use the button above to open ORYN Vault and activate your account.',
    ].join('\n'),
    time: 'Day 1 · 08:02',
    timestamp: nowIso,
    read: false,
    folder: 'inbox' as const,
    accountType: 'institutional' as const,
    category: 'institution' as const,
    institutionalSeal: 'ORYN-VAULT',
    linkedApp: 'bank',
    serviceAction: {
      label: 'Open ORYN Vault (MAID Autofilled)',
      appId: 'bank',
    },
  };

  const faithMedicalEmail = {
    id: `MAIL-ONBOARD-FAITH-${Date.now() + 2}`,
    sender: 'Faith Medical Patient Intake',
    senderAddress: 'intake@faithmed.aure',
    faction: 'Faith Medical Group',
    subject: `Arrange Your First Civic Visit — Faith Medical Group`,
    preview: `Routine bio-aura intake is covered at 0 ₢ under ${allocatedMaid}. Choose an appointment slot to schedule your visit.`,
    body: [
      `Welcome to Aureline, ${displayName}.`,
      '',
      `Under your MAID civic coverage (${allocatedMaid}), your first baseline bio-aura visit at Faith Medical Group is covered at 0 ₢.`,
      `Please arrange your first visit by selecting a clinician and time slot in our appointment portal. Booking your slot and attending your visit are separate steps.`,
      '',
      `• Clinic Address: 88 Lantern Boulevard, Aureline`,
      `• Coverage: Active (${allocatedMaid})`,
      '',
      'Use the button above to choose your appointment slot at Faith Medical Group.',
    ].join('\n'),
    time: 'Day 1 · 08:05',
    timestamp: nowIso,
    read: false,
    folder: 'inbox' as const,
    accountType: 'institutional' as const,
    category: 'institution' as const,
    institutionalSeal: 'FAITH-MED-CLINICAL',
    linkedApp: 'browser',
    serviceAction: {
      label: 'Arrange First Visit at Faith Medical',
      appId: 'browser',
      url: 'https://faithmed.aure/appointments',
    },
  };

  return {
    characterProfile,
    identity: freshIdentity,
    player: freshPlayer,
    residence,
    background,
    welcomeEvent,
    firstDayEmails: [auraCardEmail, orynVaultEmail, faithMedicalEmail],
    welcomeEmail: auraCardEmail,
  };
}
