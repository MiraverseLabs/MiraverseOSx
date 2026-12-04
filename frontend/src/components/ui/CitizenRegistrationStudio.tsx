import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Award, Briefcase, Check, Compass, Dices, Home, MapPin, RefreshCw, Search,
  ShieldCheck, Sparkles, Upload, User, Wallet, Wand2, X,
} from 'lucide-react';
import AuraCitizenCard from './AuraCitizenCard';
import { useOSStore } from '../../store/useOSStore';
import maiSpeech from '../../services/maiSpeechService';
import { readCharacterPortrait } from '../../gameplay/CharacterProfile';
import { generateProceduralPortrait } from '../../services/portraitService';
import { triggerCitizenOnboarding, type GeneratedCitizenContacts } from '../../gameplay/OnboardingOrchestrator';
import { fetchSpeciesList, type ApiSpeciesRecord } from '../../services/speciesRegistryClient';
import type { SpeciesRecord } from '../../game-content/species/registry';
import {
  AFFILIATION_OPTIONS,
  ANGELIC_CHOIR_RECORDS,
  CAREER_AMBITION_OPTIONS,
  COLOR_HOUSE_OPTIONS,
  CREATION_LINEAGE_BY_CLASSIFICATION,
  CREATION_LINEAGE_RECORDS,
  CURRENT_JOB_OPTIONS,
  GENDER_OPTIONS,
  HOMELAND_REALM_OPTIONS,
  INHERITANCE_EXPRESSION_OPTIONS,
  LINEAGE_CLASSIFICATION_OPTIONS,
  STARTER_BACKGROUNDS,
  STARTER_RESIDENCES,
  classifyLineageRecord,
  isProvisionalSpecies,
  type InheritanceExpression,
  type LineageClassification,
} from '../../gameplay/FreshPlayerSave';

// User-supplied Meridion Twilight & Pearl Palette
const PALETTE = {
  americanBlue: '#474272',
  lavenderPurple: '#8F7FAD',
  pastelPurple: '#ADA2BB',
  operaMauve: '#BE8BA4',
  mountbattenPink: '#9B6C92',
  floralWhite: '#F7F4EA',
  lavender: '#DED9E2',
  periwinkle: '#C0B9DD',
  wisteriaBlue: '#80A1D4',
  pearlAqua: '#75C9C8',
} as const;

const HOUSE_SWATCH: Record<string, { bg: string; ring: string }> = {
  White: { bg: '#F7F4EA', ring: '#ADA2BB' },
  Red: { bg: '#b91c1c', ring: '#fca5a5' },
  Orange: { bg: '#ea580c', ring: '#fdba74' },
  Yellow: { bg: '#eab308', ring: '#fef08a' },
  Green: { bg: '#15803d', ring: '#86efac' },
  Blue: { bg: '#3b82f6', ring: '#80A1D4' },
  Purple: { bg: '#6d28d9', ring: '#C0B9DD' },
  Black: { bg: '#1e1b2e', ring: '#8F7FAD' },
  Brown: { bg: '#78350f', ring: '#d6a276' },
};

type TraitCategoryId = 'temperament' | 'social' | 'drive' | 'flaws' | 'quirks';

const TRAIT_CATEGORIES: readonly { id: TraitCategoryId; label: string; traits: readonly string[] }[] = [
  {
    id: 'temperament',
    label: 'Temperament & Mind',
    traits: [
      'Analytical', 'Sharp-tongued', 'Calm under fire', 'Idealistic', 'Calculating',
      'Fiercely curious', 'Stoic', 'Spontaneous', 'Romantic', 'Cynical',
      'Strategist', 'Daydreamer',
    ],
  },
  {
    id: 'social',
    label: 'Social & Presence',
    traits: [
      'Charismatic', 'Guarded', 'Magnetically warm', 'Rebellious', 'Diplomatic',
      'Dry-humored', 'Intimidating aura', 'Loyal to a fault', 'Theatrical',
      'Soft-spoken', 'Brutally honest', 'Mysterious',
    ],
  },
  {
    id: 'drive',
    label: 'Drive & Ambition',
    traits: [
      'Perfectionist', 'Thrill-seeker', 'Secretive collector', 'Rule-breaker',
      'Protective', 'Relentless', 'Freedom-loving', 'Scholar-hearted',
      'Status-conscious', 'Altruistic', 'Restless wanderer', 'Quietly ambitious',
    ],
  },
  {
    id: 'flaws',
    label: 'Flaws & Edges',
    traits: [
      'Stubborn', 'Overthinks everything', 'Short fuse', 'Trusts slowly',
      'Easily distracted by mysteries', 'Proud', 'Nocturnal insomniac',
      'Recklessly brave', 'Sarcastic under stress', 'Holds grudges',
    ],
  },
  {
    id: 'quirks',
    label: 'Quirks & Style',
    traits: [
      'Always carries a notebook', 'Hums while thinking', 'Silver-rimmed glasses',
      'Ink-stained fingers', 'Collects rare tea & charms', 'Speaks in metaphors',
      'Impeccably dressed', 'Talks to familiars & strays', 'Warm laugh', 'Formal posture',
    ],
  },
];

const PRONOUN_PRESETS = ['she/her', 'he/him', 'they/them', 'she/they', 'he/they', 'any pronouns'] as const;

const SAMPLE_CITIZEN_NAMES = [
  { name: 'Lyra Solis', alias: 'lyra.solis' },
  { name: 'Caelum Veyra', alias: 'caelum.v' },
  { name: 'Seraphina Vale', alias: 'sera.vale' },
  { name: 'Kaelen Frost', alias: 'kaelen.fr' },
  { name: 'Nyxia Thorne', alias: 'nyxia.th' },
  { name: 'Orin Marlowe', alias: 'orin.tide' },
  { name: 'Elowen Briar', alias: 'elowen.b' },
  { name: 'Dorian Sterling', alias: 'dorian.st' },
] as const;

type SpeciesFilterTab = 'all' | LineageClassification | 'angelic_choir';

interface PersonalityAxis {
  id: 'expressive' | 'idealistic' | 'bold' | 'spontaneous';
  leftLabel: string;
  rightLabel: string;
}

const PERSONALITY_AXES: readonly PersonalityAxis[] = [
  { id: 'expressive', leftLabel: 'Reserved', rightLabel: 'Expressive' },
  { id: 'idealistic', leftLabel: 'Pragmatic', rightLabel: 'Idealistic' },
  { id: 'bold', leftLabel: 'Cautious', rightLabel: 'Bold' },
  { id: 'spontaneous', leftLabel: 'Methodical', rightLabel: 'Spontaneous' },
];

function summarizeSpectrum(spectrum: Record<PersonalityAxis['id'], number>): string[] {
  const notes: string[] = [];
  for (const axis of PERSONALITY_AXES) {
    const val = spectrum[axis.id];
    if (val <= 30) notes.push(`Strongly ${axis.leftLabel}`);
    else if (val <= 44) notes.push(`Leans ${axis.leftLabel}`);
    else if (val >= 70) notes.push(`Strongly ${axis.rightLabel}`);
    else if (val >= 56) notes.push(`Leans ${axis.rightLabel}`);
  }
  return notes;
}

const STEPS = [
  { id: 1, title: 'Identity & Portrait', short: 'Identity', icon: User },
  { id: 2, title: 'Lineage & Traits', short: 'Lineage', icon: Sparkles },
  { id: 3, title: 'Homeland & Houses', short: 'Homeland', icon: Compass },
  { id: 4, title: 'Residence & Life', short: 'Residence', icon: Home },
  { id: 5, title: 'Review & Issue', short: 'Issue Card', icon: ShieldCheck },
] as const;

interface CitizenRegistrationStudioProps {
  onSwitchToSignIn: () => void;
  onBackToLanding?: () => void;
  onCompleteLogin: (userData: any) => void;
}

export default function CitizenRegistrationStudio({
  onSwitchToSignIn,
  onBackToLanding,
  onCompleteLogin,
}: CitizenRegistrationStudioProps) {
  const [step, setStep] = useState<number>(1);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Step 1: Identity & Portrait
  const [displayName, setDisplayName] = useState('');
  const [alias, setAlias] = useState('');
  const [gender, setGender] = useState('');
  const [pronouns, setPronouns] = useState('');
  const [portrait, setPortrait] = useState('');
  const [portraitError, setPortraitError] = useState('');
  const [portraitDragOver, setPortraitDragOver] = useState(false);
  const [portraitZoom, setPortraitZoom] = useState(1);
  const [portraitOffsetY, setPortraitOffsetY] = useState(50);
  const [portraitSeed, setPortraitSeed] = useState(42);

  // Step 2: Lineage, Expression & Personality Studio
  const [lineageClass, setLineageClass] = useState<LineageClassification>('elemental_human');
  const [speciesTab, setSpeciesTab] = useState<SpeciesFilterTab>('all');
  const [speciesRealmFilter, setSpeciesRealmFilter] = useState<string>('all');
  const [speciesId, setSpeciesId] = useState('MR-211');
  const [speciesSearch, setSpeciesSearch] = useState('');
  const [expression, setExpression] = useState<InheritanceExpression>('unassessed');
  const [ancestryNote, setAncestryNote] = useState('');
  const [personalTraits, setPersonalTraits] = useState('');
  const [traitCategory, setTraitCategory] = useState<TraitCategoryId>('temperament');
  const [personalitySpectrum, setPersonalitySpectrum] = useState<Record<PersonalityAxis['id'], number>>({
    expressive: 50,
    idealistic: 50,
    bold: 50,
    spontaneous: 50,
  });

  // Step 3: Homeland Atlas & Color Houses
  const [homeRealm, setHomeRealm] = useState('Orynvell');
  const [homelandSettlement, setHomelandSettlement] = useState('Aureline');
  const [primaryColorHouse, setPrimaryColorHouse] = useState('');
  const [secondaryColorHouse, setSecondaryColorHouse] = useState('');

  // Step 4: Residence, Career & Finances (NO preselected Suite 4B!)
  const [residenceId, setResidenceId] = useState('');
  const [residenceRealmFilter, setResidenceRealmFilter] = useState<string>('all');
  const [currentJob, setCurrentJob] = useState<string>(CURRENT_JOB_OPTIONS[0]);
  const [careerAmbition, setCareerAmbition] = useState<string>(CAREER_AMBITION_OPTIONS[0]);
  const [affiliation, setAffiliation] = useState<string>(AFFILIATION_OPTIONS[0]);
  const [backgroundId, setBackgroundId] = useState<string>(STARTER_BACKGROUNDS[0].id);

  // Issuance state
  const [isIssuing, setIsIssuing] = useState(false);
  const [issueError, setIssueError] = useState('');
  const [issuedMaid, setIssuedMaid] = useState<string | null>(null);
  const [issuedContacts, setIssuedContacts] = useState<GeneratedCitizenContacts | null>(null);
  const [liveSpeciesRegistry, setLiveSpeciesRegistry] = useState<ApiSpeciesRecord[]>([]);

  useEffect(() => {
    let alive = true;
    fetchSpeciesList({ limit: 500 })
      .then(res => {
        if (alive && Array.isArray(res?.records)) {
          setLiveSpeciesRegistry(res.records);
        }
      })
      .catch(() => {
        /* Fallback to static lineage catalog if backend unavailable */
      });
    return () => {
      alive = false;
    };
  }, []);

  // Merge all 150 playable lineages + 9 Angelic Choirs + any live backend sapient/celestial records
  const allSelectableSpecies = useMemo<SpeciesRecord[]>(() => {
    const base: SpeciesRecord[] = [...CREATION_LINEAGE_RECORDS, ...ANGELIC_CHOIR_RECORDS];
    const seen = new Set(base.map(r => r.id));
    const extras: SpeciesRecord[] = liveSpeciesRegistry.filter(sp => {
      if (seen.has(sp.id)) return false;
      if (sp.isFauna === true) return false;
      if (sp.name === 'Deity') return false;
      if (sp.category === 'Practices & statuses' || sp.category === 'Magical fauna' || sp.category === 'Ordinary fauna') return false;
      return true;
    });
    return [...base, ...extras];
  }, [liveSpeciesRegistry]);

  const speciesCounts = useMemo(() => {
    const counts: Record<SpeciesFilterTab, number> = {
      all: allSelectableSpecies.length,
      elemental_human: 0,
      biological_species: 0,
      regional_subspecies: 0,
      hybrid_ancestry: 0,
      angelic_choir: 0,
    };
    for (const sp of allSelectableSpecies) {
      if (sp.category === 'Angelic choirs') counts.angelic_choir++;
      else counts[classifyLineageRecord(sp)]++;
    }
    return counts;
  }, [allSelectableSpecies]);

  const speciesRealms = useMemo(() => {
    const set = new Set<string>();
    for (const sp of allSelectableSpecies) {
      if (sp.realm) set.add(sp.realm);
    }
    return ['all', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [allSelectableSpecies]);

  const selectedHomeland = HOMELAND_REALM_OPTIONS.find(h => h.realm === homeRealm) || HOMELAND_REALM_OPTIONS[0];
  const selectedSpecies = useMemo(
    () => allSelectableSpecies.find(sp => sp.id === speciesId) || allSelectableSpecies[0],
    [allSelectableSpecies, speciesId],
  );
  const selectedResidence = STARTER_RESIDENCES.find(r => r.id === residenceId);
  const selectedBackground = STARTER_BACKGROUNDS.find(b => b.id === backgroundId) || STARTER_BACKGROUNDS[0];

  const filteredSpecies = useMemo(() => {
    const q = speciesSearch.trim().toLowerCase();
    return allSelectableSpecies.filter(sp => {
      if (speciesTab === 'angelic_choir') {
        if (sp.category !== 'Angelic choirs') return false;
      } else if (speciesTab !== 'all') {
        if (sp.category === 'Angelic choirs' || classifyLineageRecord(sp) !== speciesTab) return false;
      }
      if (speciesRealmFilter !== 'all' && sp.realm !== speciesRealmFilter) return false;
      if (!q) return true;
      return `${sp.id} ${sp.name} ${sp.realm} ${sp.family} ${sp.affinity} ${sp.category} ${sp.description || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [allSelectableSpecies, speciesTab, speciesRealmFilter, speciesSearch]);

  const handleSelectSpecies = (sp: SpeciesRecord) => {
    setSpeciesId(sp.id);
    setLineageClass(classifyLineageRecord(sp));
  };

  const handleRandomSpecies = () => {
    const pool = filteredSpecies.length > 0 ? filteredSpecies : allSelectableSpecies;
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    handleSelectSpecies(pick);
  };

  const processPortraitFile = async (file?: File) => {
    setPortraitError('');
    if (!file) return;
    try {
      const dataUrl = await readCharacterPortrait(file);
      setPortrait(dataUrl);
      setPortraitZoom(1);
      setPortraitOffsetY(50);
      setCardFlipped(true);
    } catch (err: any) {
      setPortraitError(err?.message || 'Could not load portrait image.');
    }
  };

  const handlePortraitChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processPortraitFile(file);
  };

  const handleGeneratePortrait = () => {
    const nextSeed = portraitSeed + 17;
    setPortraitSeed(nextSeed);
    setPortraitError('');
    const svgUri = generateProceduralPortrait(
      {
        name: displayName.trim() || 'Meridion Citizen',
        species: selectedSpecies?.name || 'Orynvellian',
        ancestry: ancestryNote.trim() || selectedSpecies?.family || 'Meridion',
        eyes: 'Luminous',
        hair: 'Twilight',
        build: 'Average',
        home: homeRealm,
        affinity: selectedSpecies?.affinity || 'Adaptive',
        powerSource: 'Aether',
        category: selectedSpecies?.category || 'Elemental humans',
      },
      nextSeed,
    );
    setPortrait(svgUri);
    setPortraitZoom(1);
    setPortraitOffsetY(50);
    setCardFlipped(true);
  };

  const selectedTraitList = useMemo(
    () => personalTraits.split(',').map(s => s.trim()).filter(Boolean),
    [personalTraits],
  );

  const toggleTraitChip = (trait: string) => {
    const exists = selectedTraitList.some(p => p.toLowerCase() === trait.toLowerCase());
    if (exists) {
      setPersonalTraits(selectedTraitList.filter(p => p.toLowerCase() !== trait.toLowerCase()).join(', '));
    } else {
      setPersonalTraits([...selectedTraitList, trait].join(', '));
    }
  };

  const rollPersonalityMix = () => {
    const pickOne = (arr: readonly string[]) => arr[Math.floor(Math.random() * arr.length)];
    const rolled = [
      pickOne(TRAIT_CATEGORIES[0].traits),
      pickOne(TRAIT_CATEGORIES[1].traits),
      pickOne(TRAIT_CATEGORIES[2].traits),
      pickOne(TRAIT_CATEGORIES[3].traits),
      pickOne(TRAIT_CATEGORIES[4].traits),
    ];
    setPersonalTraits(rolled.join(', '));
    setPersonalitySpectrum({
      expressive: 15 + Math.floor(Math.random() * 71),
      idealistic: 15 + Math.floor(Math.random() * 71),
      bold: 15 + Math.floor(Math.random() * 71),
      spontaneous: 15 + Math.floor(Math.random() * 71),
    });
  };

  const inspireName = () => {
    const pick = SAMPLE_CITIZEN_NAMES[Math.floor(Math.random() * SAMPLE_CITIZEN_NAMES.length)];
    setDisplayName(pick.name);
    if (!alias.trim()) setAlias(pick.alias);
  };

  const spectrumSummary = useMemo(() => summarizeSpectrum(personalitySpectrum), [personalitySpectrum]);

  const combinedTraitsForSave = useMemo(() => {
    const all = [...selectedTraitList, ...spectrumSummary];
    return all.join(', ');
  }, [selectedTraitList, spectrumSummary]);

  const residenceRealms = useMemo(() => {
    const realms = Array.from(new Set(STARTER_RESIDENCES.map(r => r.realm)));
    return ['all', ...realms];
  }, []);

  const filteredResidences = useMemo(() => {
    if (residenceRealmFilter === 'all') return STARTER_RESIDENCES;
    if (residenceRealmFilter === 'homeland') {
      const exact = STARTER_RESIDENCES.filter(r => r.realm === homeRealm);
      return exact.length > 0 ? exact : STARTER_RESIDENCES;
    }
    return STARTER_RESIDENCES.filter(r => r.realm === residenceRealmFilter);
  }, [residenceRealmFilter, homeRealm]);

  const maiCompanionLine = useMemo(() => {
    const who = displayName.trim() ? `${displayName.trim()}` : 'New citizen';
    if (step === 1) {
      if (portrait) return `Portrait framed, ${who}. You can fine-tune zoom or vertical framing below, or tilt your live AURA Card to inspect the holographic seal.`;
      return `Welcome to the AURA Registry, ${who}. Enter your name and drop in a portrait — or let me synthesize a stylized Meridion portrait for you.`;
    }
    if (step === 2) {
      if (selectedSpecies?.category === 'Angelic choirs') {
        return `${selectedSpecies.name} is recorded under the Celestial Choir registry. Pair it with personality spectrums and traits that define how you move through Meridion.`;
      }
      if (selectedSpecies) {
        return `${selectedSpecies.name} (${selectedSpecies.id}) from ${selectedSpecies.realm}. ${selectedTraitList.length > 0 ? `Your ${selectedTraitList.slice(0, 2).join(' & ').toLowerCase()} traits give this profile real presence.` : 'Explore the trait tabs or adjust your personality sliders to give your citizen depth.'}`;
      }
      return 'Browse all 159 playable lineages and choirs across Meridion, then shape your temperament, flaws, and quirks.';
    }
    if (step === 3) {
      if (primaryColorHouse) {
        const house = COLOR_HOUSE_OPTIONS.find(h => h.id === primaryColorHouse);
        return `Hailing from ${homelandSettlement}, ${homeRealm} under ${house?.name || primaryColorHouse}. ${house?.note || ''}`;
      }
      return `${homelandSettlement} in ${homeRealm} is marked on your atlas. You may also declare a birth Color House below.`;
    }
    if (step === 4) {
      if (selectedResidence) {
        return `${selectedResidence.name} in ${selectedResidence.city}, ${selectedResidence.realm} is reserved for your arrival. Mail, transit, and civic records will route there.`;
      }
      return `Choose from ${STARTER_RESIDENCES.length} starter residences across all eight realms — filter by your homeland (${homeRealm}) or settle somewhere new.`;
    }
    if (!residenceId) {
      return `Almost ready, ${who}! Pick a starter residence in Step 4 so AURA can route your welcome parcel and issue your official MAID.`;
    }
    return `Everything is verified, ${who}. Ready to mint your official AURA Citizen Card and open your fresh Meridion world.`;
  }, [step, displayName, portrait, selectedSpecies, selectedTraitList, homelandSettlement, homeRealm, primaryColorHouse, selectedResidence, residenceId]);

  const canAdvance = (currentStep: number): boolean => {
    if (currentStep === 1) return displayName.trim().length > 0;
    return true;
  };

  const handleIssueCard = async () => {
    if (!displayName.trim() || !residenceId || isIssuing) return;
    setIsIssuing(true);
    setIssueError('');
    try {
      const result = await useOSStore.getState().startFreshPlayerSave(
        {
          displayName: displayName.trim(),
          alias: alias.trim() || undefined,
          gender: gender || undefined,
          pronouns: pronouns.trim() || undefined,
          portrait: portrait || undefined,
          homeRealm,
          homelandSettlement: homelandSettlement || undefined,
          lineageClassification: lineageClass,
          speciesId: speciesId || undefined,
          subspeciesId: lineageClass === 'regional_subspecies' ? speciesId : undefined,
          hybridAncestryId: lineageClass === 'hybrid_ancestry' ? speciesId : undefined,
          ancestry: ancestryNote.trim() || undefined,
          inheritanceExpression: expression,
          personalTraits: combinedTraitsForSave || undefined,
          currentJob,
          careerAmbition,
          affiliations: affiliation ? [affiliation] : [],
          primaryColorHouse: primaryColorHouse || undefined,
          secondaryColorHouse: secondaryColorHouse || undefined,
          residenceId: residenceId || undefined,
          backgroundId,
        },
        { deferLogin: true },
      );
      const contacts = triggerCitizenOnboarding({
        maid: result.maid,
        displayName: displayName.trim(),
        homeRealm,
        settlement: homelandSettlement || undefined,
        speciesLabel: selectedSpecies ? `${selectedSpecies.id} · ${selectedSpecies.name}` : undefined,
        residentialAddress: selectedResidence ? `${selectedResidence.name}, ${selectedResidence.city}` : null,
      });
      setIssuedContacts(contacts);
      setIssuedMaid(result.maid);
      setCardFlipped(false);
      void maiSpeech.playPrerecordedById('identity-verified-proceed', true);
    } catch (err: any) {
      setIssueError(err?.message || 'Could not issue your AURA Citizen Card.');
    } finally {
      setIsIssuing(false);
    }
  };

  const previewSpeciesLabel = selectedSpecies
    ? `${selectedSpecies.id} · ${selectedSpecies.name}${isProvisionalSpecies(selectedSpecies) ? ' [Provisional]' : ''}`
    : 'Unrecorded';

  const studioBackdrop =
    'linear-gradient(135deg, #474272 0%, #8F7FAD 38%, #BE8BA4 72%, #80A1D4 100%)';

  const inputStyle: React.CSSProperties = {
    background: PALETTE.floralWhite,
    color: PALETTE.americanBlue,
    border: `1.5px solid ${PALETTE.periwinkle}`,
  };

  // ISSUED CEREMONY VIEW
  if (issuedMaid) {
    return (
      <div
        className="relative flex h-full w-full items-center justify-center overflow-y-auto p-6 font-sans"
        style={{ background: studioBackdrop, color: PALETTE.americanBlue }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          style={{ background: 'rgba(247,244,234,0.94)', border: `1.5px solid ${PALETTE.periwinkle}` }}
          className="w-full max-w-2xl rounded-3xl backdrop-blur-2xl p-8 shadow-[0_30px_80px_rgba(71,66,114,0.35)] space-y-6"
        >
          <div className="text-center space-y-2">
            <span
              style={{ background: 'rgba(117,201,200,0.22)', color: '#1b5f63', border: `1px solid ${PALETTE.pearlAqua}` }}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-mono font-bold tracking-wider"
            >
              <ShieldCheck size={13} /> AURA CITIZEN IDENTITY ISSUED
            </span>
            <h1 className="font-serif text-3xl font-bold tracking-wide" style={{ color: PALETTE.americanBlue }}>
              Welcome to Meridion, {displayName.trim()}
            </h1>
            <p className="text-xs max-w-lg mx-auto" style={{ color: '#5d557d' }}>
              Your independent citizen save is active and any prior session has been archived safely. Click your card below to inspect both sides.
            </p>
          </div>

          <AuraCitizenCard
            name={displayName.trim()}
            maid={issuedMaid}
            homeland={`${homelandSettlement}, ${homeRealm}`}
            residenceName={selectedResidence?.name}
            speciesLabel={previewSpeciesLabel}
            primaryColorHouse={primaryColorHouse || 'Unrecorded'}
            secondaryColorHouse={secondaryColorHouse || undefined}
            portrait={portrait}
            portraitZoom={portraitZoom}
            portraitOffsetY={portraitOffsetY}
          />

          {issuedContacts && (
            <div
              style={{ background: PALETTE.lavender, border: `1px solid ${PALETTE.periwinkle}` }}
              className="rounded-xl p-3.5 text-xs grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <div>
                <div className="text-[10px] uppercase font-mono opacity-75">Phone Number</div>
                <strong className="font-mono">{issuedContacts.phoneNumber}</strong>
              </div>
              <div>
                <div className="text-[10px] uppercase font-mono opacity-75">Personal AureMail</div>
                <strong className="font-mono">{issuedContacts.personalEmail}</strong>
              </div>
              <div>
                <div className="text-[10px] uppercase font-mono opacity-75">Welcome Collection</div>
                <strong>{selectedResidence ? 'Dispatched to Residence' : 'Held Pending Housing'}</strong>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {[
              { step: '1 · AURA Desk', title: 'Citizen Card Delivered', desc: 'Inspect your official MAID record anytime in Citizen Hub.' },
              { step: '2 · ORYN Vault', title: 'Open Your Account', desc: `Your MAID is autofilled to record ${selectedBackground.credits.toLocaleString()} ₢ once.` },
              { step: '3 · Faith Medical', title: 'Arrange First Visit', desc: 'Book your 0 ₡ civic intake slot in AureMail → Faith Medical.' },
            ].map((item) => (
              <div
                key={item.step}
                style={{ background: PALETTE.lavender, border: `1px solid ${PALETTE.periwinkle}` }}
                className="rounded-xl p-3"
              >
                <div className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>
                  {item.step}
                </div>
                <div className="font-semibold mt-0.5" style={{ color: PALETTE.americanBlue }}>{item.title}</div>
                <div className="text-[11px] mt-1" style={{ color: '#5a5278' }}>{item.desc}</div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onCompleteLogin({
                name: displayName.trim(),
                isAdmin: false,
                freshSave: true,
                maid: issuedMaid,
              })
            }
            style={{
              background: `linear-gradient(90deg, ${PALETTE.americanBlue}, ${PALETTE.wisteriaBlue}, ${PALETTE.pearlAqua})`,
              color: '#ffffff',
              border: 'none',
            }}
            className="w-full rounded-2xl py-4 font-bold text-sm shadow-xl hover:brightness-105 transition flex items-center justify-center gap-2"
          >
            <span>Enter Meridion Desktop as {displayName.trim()}</span>
            <ArrowRight size={16} />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div
      className="relative flex flex-col h-full w-full overflow-hidden font-sans select-none"
      style={{ background: studioBackdrop, color: PALETTE.americanBlue }}
    >
      {/* ── TOP STUDIO HEADER & STEPPER ── */}
      <header
        style={{ background: 'rgba(247,244,234,0.9)', borderBottom: `1px solid ${PALETTE.periwinkle}` }}
        className="shrink-0 backdrop-blur-xl px-5 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3">
          <div
            style={{
              background: `linear-gradient(135deg, ${PALETTE.americanBlue}, ${PALETTE.wisteriaBlue})`,
              color: PALETTE.floralWhite,
            }}
            className="h-9 w-9 rounded-xl flex items-center justify-center shadow-sm"
          >
            <Sparkles size={18} />
          </div>
          <div>
            <div className="font-serif text-lg font-bold tracking-wide leading-tight" style={{ color: PALETTE.americanBlue }}>
              AURA Citizen Registration Studio
            </div>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em]" style={{ color: PALETTE.mountbattenPink }}>
              Meridion Civic Enrollment · Fresh Citizen Save
            </div>
          </div>
        </div>

        {/* 5-Step Progress Bar */}
        <nav aria-label="Registration steps" className="hidden lg:flex items-center gap-1.5">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id <= step || (s.id === step + 1 && canAdvance(step))) setStep(s.id);
                }}
                style={{
                  background: active
                    ? PALETTE.americanBlue
                    : done
                      ? 'rgba(117,201,200,0.28)'
                      : PALETTE.lavender,
                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                  border: active
                    ? `1px solid ${PALETTE.americanBlue}`
                    : done
                      ? `1px solid ${PALETTE.pearlAqua}`
                      : `1px solid ${PALETTE.periwinkle}`,
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition"
              >
                {done ? <Check size={12} /> : <Icon size={12} />}
                <span>{s.id}. {s.short}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSwitchToSignIn}
            style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold hover:brightness-95 transition"
          >
            Sign In with MAID
          </button>
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              style={{ background: 'transparent', color: PALETTE.americanBlue, border: `1px solid ${PALETTE.pastelPurple}` }}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold hover:brightness-95 transition"
            >
              Exit
            </button>
          )}
        </div>
      </header>

      {/* ── MAIN TWO-COLUMN STUDIO WORKSPACE ── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* LEFT: SPACIOUS FLORAL WHITE & LAVENDER STEP AREA */}
        <main
          className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0"
          style={{ background: 'rgba(247,244,234,0.88)', backdropFilter: 'blur(18px)' }}
        >
          <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-7">
            <div className="max-w-3xl mx-auto">
              <AnimatePresence mode="wait">
                {/* ── STEP 1: IDENTITY & PORTRAIT ── */}
                {step === 1 && (
                  <motion.section
                    key="step-1"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Step 1 of 5
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-1" style={{ color: PALETTE.americanBlue }}>
                        Identity &amp; Portrait
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Establish your citizen name, handle, and optional portrait. Your live AURA Citizen Card on the right updates as you go.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="space-y-1.5 block">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Citizen Full Name *</span>
                          <button
                            type="button"
                            onClick={inspireName}
                            style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold hover:brightness-95 transition"
                          >
                            <Dices size={11} /> Inspire Name
                          </button>
                        </div>
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="e.g. Lyra Solis"
                          style={inputStyle}
                          className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1.5 block">
                        <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>Comms &amp; Social Handle</span>
                        <input
                          type="text"
                          value={alias}
                          onChange={(e) => setAlias(e.target.value)}
                          placeholder="@lyra.solis (optional)"
                          style={inputStyle}
                          className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>Gender</span>
                      <div className="flex flex-wrap gap-2">
                        {GENDER_OPTIONS.map((g) => {
                          const selected = gender === g;
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => setGender(selected ? '' : g)}
                              style={{
                                background: selected ? PALETTE.americanBlue : PALETTE.lavender,
                                color: selected ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: selected ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-xl px-3.5 py-2 text-xs font-semibold transition"
                            >
                              {g}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                      <div className="space-y-2">
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Pronouns</span>
                          <input
                            type="text"
                            value={pronouns}
                            onChange={(e) => setPronouns(e.target.value)}
                            placeholder="e.g. she/her, he/him, they/them"
                            style={inputStyle}
                            className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
                          />
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {PRONOUN_PRESETS.map((p) => {
                            const active = pronouns.toLowerCase() === p;
                            return (
                              <button
                                key={p}
                                type="button"
                                onClick={() => setPronouns(active ? '' : p)}
                                style={{
                                  background: active ? PALETTE.americanBlue : PALETTE.lavender,
                                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                                }}
                                className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition"
                              >
                                {p}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>AURA Card Portrait (Optional)</span>
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setPortraitDragOver(true);
                          }}
                          onDragLeave={() => setPortraitDragOver(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setPortraitDragOver(false);
                            void processPortraitFile(e.dataTransfer.files?.[0]);
                          }}
                          style={{
                            background: portraitDragOver ? 'rgba(117,201,200,0.22)' : PALETTE.lavender,
                            border: `1.5px dashed ${portraitDragOver ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                          }}
                          className="rounded-xl p-3 space-y-2.5 transition"
                        >
                          <div className="flex items-center gap-3">
                            {portrait && (
                              <div
                                className="h-14 w-11 rounded-lg overflow-hidden shrink-0 shadow-xs"
                                style={{ border: `1.5px solid ${PALETTE.americanBlue}` }}
                              >
                                <img
                                  src={portrait}
                                  alt="Portrait preview"
                                  className="h-full w-full object-cover"
                                  style={{
                                    objectPosition: `50% ${portraitOffsetY}%`,
                                    transform: `scale(${portraitZoom})`,
                                  }}
                                />
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
                                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer hover:brightness-110 transition"
                              >
                                <Upload size={13} />
                                <span>{portrait ? 'Replace Photo' : 'Upload Portrait'}</span>
                                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handlePortraitChange} />
                              </label>
                              <button
                                type="button"
                                onClick={handleGeneratePortrait}
                                style={{ background: '#ffffff', color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
                                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold hover:brightness-95 transition"
                              >
                                <Wand2 size={12} /> {portrait ? 'Regenerate' : 'Generate Art'}
                              </button>
                              {portrait && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPortrait('');
                                    setPortraitZoom(1);
                                    setPortraitOffsetY(50);
                                  }}
                                  style={{ background: 'rgba(190,139,164,0.28)', color: PALETTE.americanBlue, border: `1px solid ${PALETTE.operaMauve}` }}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold"
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          </div>

                          {portrait ? (
                            <div className="grid grid-cols-2 gap-3 pt-1" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
                              <label className="text-[10.5px] font-semibold flex flex-col gap-1" style={{ color: PALETTE.americanBlue }}>
                                <span>Zoom ({Math.round(portraitZoom * 100)}%)</span>
                                <input
                                  type="range"
                                  min={1}
                                  max={1.8}
                                  step={0.05}
                                  value={portraitZoom}
                                  onChange={(e) => {
                                    setPortraitZoom(Number(e.target.value));
                                    setCardFlipped(true);
                                  }}
                                  className="w-full accent-[#474272]"
                                />
                              </label>
                              <label className="text-[10.5px] font-semibold flex flex-col gap-1" style={{ color: PALETTE.americanBlue }}>
                                <span>Vertical Frame ({portraitOffsetY}%)</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={2}
                                  value={portraitOffsetY}
                                  onChange={(e) => {
                                    setPortraitOffsetY(Number(e.target.value));
                                    setCardFlipped(true);
                                  }}
                                  className="w-full accent-[#474272]"
                                />
                              </label>
                            </div>
                          ) : (
                            <div className="text-[11px]" style={{ color: '#5c557d' }}>
                              Drag &amp; drop or upload PNG, JPEG, or WebP up to 20 MB — or generate stylized Meridion art instantly.
                            </div>
                          )}
                        </div>
                        {portraitError && <p className="text-xs text-rose-700">{portraitError}</p>}
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* ── STEP 2: LINEAGE, EXPRESSION & TRAITS ── */}
                {step === 2 && (
                  <motion.section
                    key="step-2"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Step 2 of 5
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-1" style={{ color: PALETTE.americanBlue }}>
                        Lineage, Expression &amp; Personal Traits
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Drawn directly from Meridion’s <span className="font-mono font-semibold">MR-*</span> Species Registry.
                      </p>
                    </div>

                    <div
                      style={{ background: 'rgba(192,185,221,0.32)', border: `1px solid ${PALETTE.periwinkle}`, color: PALETTE.americanBlue }}
                      className="rounded-2xl p-4 text-xs leading-relaxed"
                    >
                      <strong>Three distinct layers:</strong> <em>Inherited characteristics</em> come from your species or ancestry record; <em>personal traits</em> describe your appearance and demeanor; <em>skills and arcane abilities</em> develop through play rather than being auto-granted at registration.
                    </div>

                    {/* Species Classification Tabs (All 159 playable lineages + Angelic Choirs) */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { id: 'all' as SpeciesFilterTab, label: 'All Species & Lineages' },
                        ...LINEAGE_CLASSIFICATION_OPTIONS.map(o => ({ id: o.id as SpeciesFilterTab, label: o.label })),
                        { id: 'angelic_choir' as SpeciesFilterTab, label: 'Angelic Choirs' },
                      ].map((tab) => {
                        const active = speciesTab === tab.id;
                        const count = speciesCounts[tab.id];
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setSpeciesTab(tab.id);
                              setSpeciesSearch('');
                            }}
                            style={{
                              background: active ? PALETTE.americanBlue : PALETTE.lavender,
                              color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                              border: active ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                            }}
                            className="rounded-xl px-3 py-2.5 text-left transition"
                          >
                            <div className="text-xs font-bold leading-snug">{tab.label}</div>
                            <div className="text-[10px] opacity-80 mt-0.5 font-mono">{count} available</div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Search, Realm Filter Pills & Surprise Me */}
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: PALETTE.lavenderPurple }} />
                          <input
                            type="search"
                            value={speciesSearch}
                            onChange={(e) => setSpeciesSearch(e.target.value)}
                            placeholder="Search all 159 species by MR ID, name, realm, family, or affinity…"
                            style={inputStyle}
                            className="w-full rounded-xl pl-9 pr-4 py-2.5 text-xs focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleRandomSpecies}
                          style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold hover:brightness-95 transition shrink-0"
                        >
                          <Dices size={14} /> Surprise Me
                        </button>
                      </div>

                      {/* Realm Filter Bar */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {speciesRealms.map((realm) => {
                          const active = speciesRealmFilter === realm;
                          return (
                            <button
                              key={realm}
                              type="button"
                              onClick={() => setSpeciesRealmFilter(realm)}
                              style={{
                                background: active ? PALETTE.americanBlue : '#ffffff',
                                color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                              }}
                              className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition"
                            >
                              {realm === 'all' ? 'All Realms' : realm}
                            </button>
                          );
                        })}
                        <span className="ml-auto text-[10.5px] font-mono font-semibold" style={{ color: PALETTE.mountbattenPink }}>
                          Showing {filteredSpecies.length} of {allSelectableSpecies.length}
                        </span>
                      </div>

                      {/* Full Scrollable Species Grid (no 60-item cap!) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                        {filteredSpecies.map((sp) => {
                          const selected = speciesId === sp.id;
                          const prov = isProvisionalSpecies(sp);
                          return (
                            <button
                              key={sp.id}
                              type="button"
                              onClick={() => handleSelectSpecies(sp)}
                              style={{
                                background: selected ? 'rgba(128,161,212,0.22)' : '#ffffff',
                                color: PALETTE.americanBlue,
                                border: selected ? `2px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-xl p-3 text-left transition hover:shadow-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-bold" style={{ color: PALETTE.mountbattenPink }}>{sp.id}</span>
                                <span
                                  style={
                                    sp.category === 'Angelic choirs'
                                      ? { background: 'rgba(128,161,212,0.28)', color: '#273a6b', border: `1px solid ${PALETTE.wisteriaBlue}` }
                                      : prov
                                        ? { background: 'rgba(190,139,164,0.25)', color: '#6b3352', border: `1px solid ${PALETTE.operaMauve}` }
                                        : { background: 'rgba(117,201,200,0.28)', color: '#1b5f63', border: `1px solid ${PALETTE.pearlAqua}` }
                                  }
                                  className="rounded-full px-2 py-0.5 text-[9.5px] font-semibold"
                                >
                                  {sp.category === 'Angelic choirs' ? 'Celestial Choir' : prov ? 'Provisional lore' : 'Established'}
                                </span>
                              </div>
                              <div className="font-bold text-sm mt-1 flex items-center justify-between gap-2" style={{ color: PALETTE.americanBlue }}>
                                <span>{sp.name}</span>
                                {selected && <Check size={14} className="shrink-0" />}
                              </div>
                              <div className="text-[11px] mt-0.5" style={{ color: '#645c85' }}>
                                {sp.realm} · {sp.family}
                              </div>
                            </button>
                          );
                        })}
                        {filteredSpecies.length === 0 && (
                          <div className="col-span-full rounded-xl p-5 text-center text-xs" style={{ background: PALETTE.lavender, color: '#5c557d' }}>
                            No species match that search and realm filter. Try clearing the search or switching to All Realms.
                          </div>
                        )}
                      </div>

                      {/* Interactive Species Codex Inspector */}
                      {selectedSpecies && (
                        <div
                          style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }}
                          className="rounded-2xl p-4 space-y-2.5 shadow-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-mono uppercase font-bold tracking-wider" style={{ color: PALETTE.mountbattenPink }}>
                                Selected Species Codex · {selectedSpecies.id}
                              </span>
                              <h3 className="font-serif text-lg font-bold leading-tight" style={{ color: PALETTE.americanBlue }}>
                                {selectedSpecies.name}
                              </h3>
                            </div>
                            <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                              <span style={{ background: PALETTE.lavender, color: PALETTE.americanBlue }} className="rounded-full px-2.5 py-0.5 font-semibold">
                                {selectedSpecies.realm}
                              </span>
                              <span style={{ background: 'rgba(117,201,200,0.22)', color: '#1b5f63' }} className="rounded-full px-2.5 py-0.5 font-semibold">
                                {selectedSpecies.affinity || selectedSpecies.family}
                              </span>
                              {selectedSpecies.lifespan && (
                                <span style={{ background: 'rgba(192,185,221,0.35)', color: PALETTE.americanBlue }} className="rounded-full px-2.5 py-0.5 font-semibold">
                                  Lifespan: {selectedSpecies.lifespan}
                                </span>
                              )}
                            </div>
                          </div>
                          {selectedSpecies.description && (
                            <p className="text-xs leading-relaxed" style={{ color: '#4c4569' }}>
                              {selectedSpecies.description}
                            </p>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] pt-1" style={{ borderTop: `1px solid ${PALETTE.lavender}` }}>
                            {selectedSpecies.physiology && (
                              <div>
                                <span className="font-bold block text-[10px] uppercase tracking-wider" style={{ color: PALETTE.mountbattenPink }}>Physiology</span>
                                <span style={{ color: '#5c557d' }}>{selectedSpecies.physiology}</span>
                              </div>
                            )}
                            {selectedSpecies.habitat && (
                              <div>
                                <span className="font-bold block text-[10px] uppercase tracking-wider" style={{ color: PALETTE.mountbattenPink }}>Native Habitat</span>
                                <span style={{ color: '#5c557d' }}>{selectedSpecies.habitat}</span>
                              </div>
                            )}
                          </div>
                          {selectedSpecies.abilityConstraints && (
                            <div className="text-[11px] rounded-lg px-3 py-2" style={{ background: PALETTE.lavender, color: PALETTE.americanBlue }}>
                              <strong>Registry Note:</strong> {selectedSpecies.abilityConstraints}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Inherited Expression */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>Inherited Elemental Expression</span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {INHERITANCE_EXPRESSION_OPTIONS.map((opt) => {
                          const selected = expression === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setExpression(opt.id)}
                              style={{
                                background: selected ? PALETTE.americanBlue : '#ffffff',
                                color: selected ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: selected ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-xl p-2.5 text-left transition"
                            >
                              <div className="text-xs font-bold">{opt.label}</div>
                              <div className="text-[10.5px] mt-0.5 leading-snug opacity-80">{opt.detail}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Personality Studio: Categorized Traits + Interactive Spectrum Sliders */}
                    <div
                      style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }}
                      className="rounded-2xl p-4 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>
                            Personality &amp; Character Traits Studio
                          </div>
                          <div className="text-[11px]" style={{ color: '#5c557d' }}>
                            Toggle traits across five dimensions, tune your temperament sliders, or write your own.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={rollPersonalityMix}
                          style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:brightness-95 transition"
                        >
                          <Dices size={13} /> Roll Personality Mix
                        </button>
                      </div>

                      {/* Selected Traits Pill Bar */}
                      {selectedTraitList.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl" style={{ background: PALETTE.lavender }}>
                          {selectedTraitList.map((t) => (
                            <span
                              key={t}
                              style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                            >
                              {t}
                              <button
                                type="button"
                                aria-label={`Remove ${t}`}
                                onClick={() => toggleTraitChip(t)}
                                className="opacity-80 hover:opacity-100"
                                style={{ background: 'transparent', border: 'none', color: 'inherit', padding: 0 }}
                              >
                                <X size={11} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* 5 Trait Category Tabs */}
                      <div className="flex flex-wrap gap-1.5">
                        {TRAIT_CATEGORIES.map((cat) => {
                          const active = traitCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setTraitCategory(cat.id)}
                              style={{
                                background: active ? PALETTE.americanBlue : PALETTE.lavender,
                                color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                              }}
                              className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition"
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Toggleable Trait Chips for Active Category */}
                      <div className="flex flex-wrap gap-1.5">
                        {(TRAIT_CATEGORIES.find(c => c.id === traitCategory)?.traits || []).map((t) => {
                          const active = selectedTraitList.some(p => p.toLowerCase() === t.toLowerCase());
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleTraitChip(t)}
                              style={{
                                background: active ? 'rgba(117,201,200,0.28)' : PALETTE.floralWhite,
                                color: PALETTE.americanBlue,
                                border: active ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold hover:brightness-95 transition"
                            >
                              {active ? <Check size={11} /> : <span>+</span>} {t}
                            </button>
                          );
                        })}
                      </div>

                      {/* 4 Interactive Personality Spectrum Sliders */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2" style={{ borderTop: `1px solid ${PALETTE.lavender}` }}>
                        {PERSONALITY_AXES.map((axis) => {
                          const val = personalitySpectrum[axis.id];
                          return (
                            <div key={axis.id} className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: PALETTE.americanBlue }}>
                                <span style={{ opacity: val <= 45 ? 1 : 0.6 }}>{axis.leftLabel}</span>
                                <span className="font-mono text-[10px]" style={{ color: PALETTE.mountbattenPink }}>{val}%</span>
                                <span style={{ opacity: val >= 55 ? 1 : 0.6 }}>{axis.rightLabel}</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={val}
                                onChange={(e) =>
                                  setPersonalitySpectrum(prev => ({ ...prev, [axis.id]: Number(e.target.value) }))
                                }
                                className="w-full accent-[#474272]"
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Custom Traits & Ancestry Note */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2" style={{ borderTop: `1px solid ${PALETTE.lavender}` }}>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Custom Traits (Comma-Separated)</span>
                          <input
                            type="text"
                            value={personalTraits}
                            onChange={(e) => setPersonalTraits(e.target.value)}
                            placeholder="Add any custom demeanor, habits, or details…"
                            style={inputStyle}
                            className="w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Mixed / Ancestral Heritage Note (Optional)</span>
                          <textarea
                            rows={2}
                            value={ancestryNote}
                            onChange={(e) => setAncestryNote(e.target.value)}
                            placeholder="e.g. Maternal Northwake Frossian heritage with distant Lumian ancestry…"
                            style={inputStyle}
                            className="w-full rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                          />
                        </label>
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* ── STEP 3: HOMELAND ATLAS & COLOR HOUSES ── */}
                {step === 3 && (
                  <motion.section
                    key="step-3"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Step 3 of 5
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-1" style={{ color: PALETTE.americanBlue }}>
                        Homeland Atlas &amp; Color Houses
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Choose where you hail from using the Eight-Realm Illustrated Atlas. Homeland is independent of your starter address, genetics, and Color House.
                      </p>
                    </div>

                    {/* 8 Illustrated Realm Tiles */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {HOMELAND_REALM_OPTIONS.map((h) => {
                        const active = homeRealm === h.realm;
                        return (
                          <button
                            key={h.realm}
                            type="button"
                            onClick={() => {
                              setHomeRealm(h.realm);
                              setHomelandSettlement(h.settlements[0]);
                            }}
                            style={{
                              background: active ? PALETTE.americanBlue : '#ffffff',
                              color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                              border: active ? `2px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                            }}
                            className="group relative overflow-hidden rounded-xl text-left transition hover:scale-[1.01] shadow-xs"
                          >
                            <img src={h.mapUrl} alt={`${h.realm} atlas`} className="h-20 w-full object-cover" />
                            <div className="px-2.5 py-2 flex items-center justify-between">
                              <span className="text-xs font-bold">{h.realm}</span>
                              <span className="font-mono text-[10px] opacity-80">{h.regionCode}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Realm Map Banner + Settlement Chips */}
                    <div
                      style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }}
                      className="rounded-2xl overflow-hidden shadow-xs"
                    >
                      <img src={selectedHomeland.mapUrl} alt={`${selectedHomeland.realm} illustrated map`} className="w-full h-44 object-cover" />
                      <div className="p-4 space-y-2.5">
                        <div className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>
                          Choose City / Region in <span style={{ color: PALETTE.mountbattenPink }}>{selectedHomeland.realm}</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {selectedHomeland.settlements.map((s) => {
                            const active = homelandSettlement === s;
                            return (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setHomelandSettlement(s)}
                                style={{
                                  background: active ? PALETTE.americanBlue : PALETTE.lavender,
                                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: active ? `1px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                                }}
                                className="rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                              >
                                {s}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {homeRealm === 'Nephele' && (
                      <div
                        style={{ background: 'rgba(190,139,164,0.22)', border: `1px solid ${PALETTE.operaMauve}`, color: PALETTE.americanBlue }}
                        className="rounded-xl px-4 py-3 text-xs"
                      >
                        Choosing <strong>Nephele</strong> as your homeland never automatically grants pure Nether Manipulation — the 5% figure describes the realm’s overall population.
                      </div>
                    )}

                    {/* Color Houses */}
                    <div className="space-y-4 pt-2" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
                      <div className="space-y-2">
                        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
                          <Award size={13} style={{ color: PALETTE.mountbattenPink }} /> Primary Color House (Fixed at Birth)
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                          {COLOR_HOUSE_OPTIONS.map((h) => {
                            const active = primaryColorHouse === h.id;
                            const sw = HOUSE_SWATCH[h.id] || HOUSE_SWATCH.Purple;
                            return (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() => setPrimaryColorHouse(active ? '' : h.id)}
                                style={{
                                  background: active ? PALETTE.americanBlue : '#ffffff',
                                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: active ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                                }}
                                className="rounded-xl p-2.5 flex items-center gap-2 text-left transition"
                              >
                                <span
                                  className="h-4 w-4 rounded-full shrink-0"
                                  style={{ background: sw.bg, boxShadow: `0 0 0 2px ${sw.ring}` }}
                                />
                                <span className="text-xs font-semibold truncate">{h.id}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>
                          Secondary Color House (Current Legal Affiliation · Optional)
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setSecondaryColorHouse('')}
                            style={{
                              background: !secondaryColorHouse ? PALETTE.americanBlue : PALETTE.lavender,
                              color: !secondaryColorHouse ? PALETTE.floralWhite : PALETTE.americanBlue,
                              border: `1px solid ${PALETTE.periwinkle}`,
                            }}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold"
                          >
                            None / Same as Primary
                          </button>
                          {COLOR_HOUSE_OPTIONS.map((h) => {
                            const active = secondaryColorHouse === h.id;
                            const sw = HOUSE_SWATCH[h.id] || HOUSE_SWATCH.Purple;
                            return (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() => setSecondaryColorHouse(h.id)}
                                style={{
                                  background: active ? PALETTE.americanBlue : '#ffffff',
                                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: active ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                                }}
                                className="rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold"
                              >
                                <span className="h-3 w-3 rounded-full" style={{ background: sw.bg, boxShadow: `0 0 0 1.5px ${sw.ring}` }} />
                                {h.id}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {(primaryColorHouse || secondaryColorHouse) && (
                        <div
                          style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}`, color: PALETTE.americanBlue }}
                          className="rounded-xl px-4 py-3 text-xs space-y-1"
                        >
                          {primaryColorHouse && (
                            <div>
                              <strong>{COLOR_HOUSE_OPTIONS.find(h => h.id === primaryColorHouse)?.name}:</strong>{' '}
                              <span style={{ color: '#5c557d' }}>
                                {COLOR_HOUSE_OPTIONS.find(h => h.id === primaryColorHouse)?.note}
                              </span>
                            </div>
                          )}
                          {secondaryColorHouse && (
                            <div>
                              <strong>Secondary ({COLOR_HOUSE_OPTIONS.find(h => h.id === secondaryColorHouse)?.name}):</strong>{' '}
                              <span style={{ color: '#5c557d' }}>
                                {COLOR_HOUSE_OPTIONS.find(h => h.id === secondaryColorHouse)?.note}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.section>
                )}

                {/* ── STEP 4: STARTER RESIDENCE, CAREER & FINANCES ── */}
                {step === 4 && (
                  <motion.section
                    key="step-4"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Step 4 of 5
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-1" style={{ color: PALETTE.americanBlue }}>
                        Starter Residence, Career &amp; Finances
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Explicitly choose your starting home — housing, mail, maps, and civic records will all use this address.
                      </p>
                    </div>

                    {/* Explicit Starter Residence Cards (16 Homes across all 8 realms) */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
                          <Home size={13} style={{ color: PALETTE.mountbattenPink }} /> Choose Your Starter Residence * ({STARTER_RESIDENCES.length} homes across all 8 realms)
                        </div>
                        <span className="text-[10.5px] font-mono font-semibold" style={{ color: PALETTE.mountbattenPink }}>
                          Showing {filteredResidences.length} of {STARTER_RESIDENCES.length}
                        </span>
                      </div>

                      {/* Residence Realm Filter Pills */}
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setResidenceRealmFilter('all')}
                          style={{
                            background: residenceRealmFilter === 'all' ? PALETTE.americanBlue : '#ffffff',
                            color: residenceRealmFilter === 'all' ? PALETTE.floralWhite : PALETTE.americanBlue,
                            border: `1px solid ${residenceRealmFilter === 'all' ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                          }}
                          className="rounded-full px-3 py-1 text-[11px] font-semibold transition"
                        >
                          All Realms ({STARTER_RESIDENCES.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setResidenceRealmFilter('homeland')}
                          style={{
                            background: residenceRealmFilter === 'homeland' ? PALETTE.americanBlue : 'rgba(117,201,200,0.22)',
                            color: residenceRealmFilter === 'homeland' ? PALETTE.floralWhite : '#1b5f63',
                            border: `1px solid ${residenceRealmFilter === 'homeland' ? PALETTE.americanBlue : PALETTE.pearlAqua}`,
                          }}
                          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition"
                        >
                          <MapPin size={11} /> My Homeland ({homeRealm})
                        </button>
                        {residenceRealms.filter(r => r !== 'all').map((realm) => {
                          const active = residenceRealmFilter === realm;
                          return (
                            <button
                              key={realm}
                              type="button"
                              onClick={() => setResidenceRealmFilter(realm)}
                              style={{
                                background: active ? PALETTE.americanBlue : PALETTE.lavender,
                                color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                              }}
                              className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition"
                            >
                              {realm}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                        {filteredResidences.map((res) => {
                          const active = residenceId === res.id;
                          return (
                            <button
                              key={res.id}
                              type="button"
                              onClick={() => setResidenceId(res.id)}
                              style={{
                                background: active ? 'rgba(117,201,200,0.22)' : '#ffffff',
                                color: PALETTE.americanBlue,
                                border: active ? `2px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-2xl p-4 text-left transition shadow-xs hover:shadow-sm flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-bold text-sm leading-snug">{res.name}</div>
                                  {active && (
                                    <span
                                      style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
                                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold shrink-0"
                                    >
                                      <Check size={10} /> Chosen
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                  <span
                                    style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
                                    className="rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold"
                                  >
                                    {res.city}, {res.realm}
                                  </span>
                                  {res.style && (
                                    <span
                                      style={{ background: 'rgba(190,139,164,0.2)', color: '#6b3352' }}
                                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                    >
                                      {res.style}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs mt-2 leading-relaxed" style={{ color: '#5c557d' }}>{res.description}</div>
                              </div>
                              <div className="text-[10.5px] font-mono mt-2.5 pt-2" style={{ color: PALETTE.mountbattenPink, borderTop: `1px solid ${PALETTE.lavender}` }}>
                                {res.formattedAddress}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Current Job vs Career Ambition */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
                      <label className="space-y-1.5 block">
                        <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
                          <Briefcase size={12} style={{ color: PALETTE.mountbattenPink }} /> Current Job / Day-One Status
                        </span>
                        <select
                          value={currentJob}
                          onChange={(e) => setCurrentJob(e.target.value)}
                          style={inputStyle}
                          className="w-full rounded-xl px-3.5 py-3 text-xs focus:outline-none"
                        >
                          {CURRENT_JOB_OPTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
                        </select>
                      </label>
                      <label className="space-y-1.5 block">
                        <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Career Ambition (Long-Term Goal)</span>
                        <select
                          value={careerAmbition}
                          onChange={(e) => setCareerAmbition(e.target.value)}
                          style={inputStyle}
                          className="w-full rounded-xl px-3.5 py-3 text-xs focus:outline-none"
                        >
                          {CAREER_AMBITION_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                        </select>
                      </label>
                    </div>

                    {/* Affiliations */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>Civic / Community Affiliation</span>
                      <div className="flex flex-wrap gap-2">
                        {AFFILIATION_OPTIONS.map((aff) => {
                          const active = affiliation === aff;
                          return (
                            <button
                              key={aff}
                              type="button"
                              onClick={() => setAffiliation(aff)}
                              style={{
                                background: active ? PALETTE.americanBlue : PALETTE.lavender,
                                color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: active ? `1px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                            >
                              {aff}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Starting Finances */}
                    <div className="space-y-2.5 pt-2" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
                      <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
                        <Wallet size={13} style={{ color: PALETTE.mountbattenPink }} /> Starting Financial Allocation (Recorded once in ORYN Vault)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {STARTER_BACKGROUNDS.map((bg) => {
                          const active = backgroundId === bg.id;
                          return (
                            <button
                              key={bg.id}
                              type="button"
                              onClick={() => setBackgroundId(bg.id)}
                              style={{
                                background: active ? PALETTE.americanBlue : '#ffffff',
                                color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: active ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-xl p-3.5 text-left transition"
                            >
                              <div className="font-bold text-xs">{bg.label}</div>
                              <div
                                className="font-mono text-xs font-bold mt-1"
                                style={{ color: active ? PALETTE.pearlAqua : PALETTE.mountbattenPink }}
                              >
                                {bg.credits} ₢ · {bg.bits} bits
                              </div>
                              <div className="text-[10.5px] mt-1 leading-snug opacity-80">{bg.tagline}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* ── STEP 5: REVIEW & ISSUE ── */}
                {step === 5 && (
                  <motion.section
                    key="step-5"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Step 5 of 5
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-1" style={{ color: PALETTE.americanBlue }}>
                        Review &amp; Issue AURA Citizen Card
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Confirm your citizen record below. Issuing your card archives any prior session safely, allocates your official MAID, and delivers your AURA, ORYN Vault, and Faith Medical first-day emails.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Identity</span>
                          <button type="button" onClick={() => setStep(1)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-bold text-sm" style={{ color: PALETTE.americanBlue }}>{displayName}</div>
                        <div style={{ color: '#5c557d' }}>{[alias ? `@${alias.replace(/^@/, '')}` : '', gender, pronouns].filter(Boolean).join(' · ') || 'Standard citizen profile'}</div>
                      </div>

                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Lineage &amp; Traits</span>
                          <button type="button" onClick={() => setStep(2)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-bold text-sm" style={{ color: PALETTE.americanBlue }}>{previewSpeciesLabel}</div>
                        <div style={{ color: '#5c557d' }}>Expression: {INHERITANCE_EXPRESSION_OPTIONS.find(o => o.id === expression)?.label}</div>
                        {combinedTraitsForSave && <div style={{ color: '#6b638a' }}>Personality: {combinedTraitsForSave}</div>}
                      </div>

                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Homeland &amp; Houses</span>
                          <button type="button" onClick={() => setStep(3)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-bold text-sm" style={{ color: PALETTE.americanBlue }}>{homelandSettlement}, {homeRealm}</div>
                        <div style={{ color: '#5c557d' }}>
                          Primary House: {primaryColorHouse || 'Unrecorded'} · Secondary: {secondaryColorHouse || 'None'}
                        </div>
                      </div>

                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Residence &amp; Career</span>
                          <button type="button" onClick={() => setStep(4)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-bold text-sm" style={{ color: PALETTE.americanBlue }}>{selectedResidence?.name || 'Not selected'}</div>
                        <div style={{ color: '#5c557d' }}>{currentJob} → {careerAmbition}</div>
                        <div style={{ color: '#6b638a' }}>ORYN Opening Allocation: {selectedBackground.credits} ₢ · {selectedBackground.bits} bits</div>
                      </div>
                    </div>

                    {!residenceId && (
                      <div
                        style={{ background: 'rgba(254,240,138,0.35)', border: '1px solid #d97706', color: '#78350f' }}
                        className="rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>Choose a Starter Residence before issuing your AURA Citizen Card.</span>
                        <button
                          type="button"
                          onClick={() => setStep(4)}
                          style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
                          className="rounded-lg px-3 py-1.5 text-[11px] font-bold"
                        >
                          Pick Residence in Step 4
                        </button>
                      </div>
                    )}

                    {issueError && (
                      <div className="rounded-xl border border-rose-400 bg-rose-50 px-4 py-3 text-xs text-rose-900">
                        {issueError}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isIssuing || !displayName.trim() || !residenceId}
                      onClick={handleIssueCard}
                      style={{
                        background: `linear-gradient(90deg, ${PALETTE.americanBlue}, ${PALETTE.wisteriaBlue}, ${PALETTE.pearlAqua})`,
                        color: '#ffffff',
                        border: 'none',
                      }}
                      className="w-full rounded-2xl py-4 font-bold text-sm shadow-xl hover:brightness-105 disabled:opacity-45 transition flex items-center justify-center gap-2"
                    >
                      <ShieldCheck size={17} />
                      <span>{isIssuing ? 'Issuing Official AURA Citizen Card…' : 'Issue Official AURA Citizen Card & Start Fresh Save'}</span>
                    </button>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* STICKY STEP FOOTER */}
          <footer
            style={{ background: 'rgba(247,244,234,0.95)', borderTop: `1px solid ${PALETTE.periwinkle}` }}
            className="shrink-0 backdrop-blur-xl px-6 sm:px-10 py-3.5 flex items-center justify-between gap-3"
          >
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep(s => Math.max(1, s - 1))}
              style={{
                background: PALETTE.lavender,
                color: PALETTE.americanBlue,
                border: `1px solid ${PALETTE.periwinkle}`,
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-35 transition"
            >
              <ArrowLeft size={14} /> Previous
            </button>

            <div className="text-[11px] font-mono font-semibold" style={{ color: PALETTE.mountbattenPink }}>
              Step {step} of 5 · {STEPS[step - 1].title}
            </div>

            {step < 5 ? (
              <button
                type="button"
                disabled={!canAdvance(step)}
                onClick={() => setStep(s => Math.min(5, s + 1))}
                style={{
                  background: canAdvance(step) ? PALETTE.americanBlue : PALETTE.pastelPurple,
                  color: PALETTE.floralWhite,
                  border: 'none',
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold disabled:opacity-55 transition"
              >
                <span>Continue</span> <ArrowRight size={14} />
              </button>
            ) : (
              <span className="text-[11px] font-mono font-bold" style={{ color: PALETTE.americanBlue }}>Ready to issue</span>
            )}
          </footer>
        </main>

        {/* RIGHT: ETHEREAL TWILIGHT LIVE AURA CARD SIDEBAR */}
        <aside
          style={{
            background: 'linear-gradient(180deg, rgba(71,66,114,0.88) 0%, rgba(143,127,173,0.82) 55%, rgba(155,108,146,0.86) 100%)',
            borderLeft: `1px solid rgba(247,244,234,0.35)`,
          }}
          className="hidden lg:flex lg:col-span-5 xl:col-span-4 flex-col justify-center backdrop-blur-xl px-7 py-6 space-y-6 overflow-y-auto text-white"
        >
          <div className="space-y-1 text-center">
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] font-bold" style={{ color: PALETTE.floralWhite }}>
              Live Citizen Identity Preview
            </span>
            <p className="text-xs" style={{ color: 'rgba(247,244,234,0.82)' }}>
              Move your cursor across the card for holographic tilt — click to flip.
            </p>
          </div>

          <AuraCitizenCard
            flipped={cardFlipped}
            onFlipChange={setCardFlipped}
            name={displayName.trim() || 'Your Citizen Name'}
            maid={`MAID-${selectedHomeland.regionCode}-PENDING`}
            homeland={`${homelandSettlement}, ${homeRealm}`}
            residenceName={selectedResidence?.name || 'Residence not yet chosen'}
            speciesLabel={previewSpeciesLabel}
            primaryColorHouse={primaryColorHouse || undefined}
            secondaryColorHouse={secondaryColorHouse || undefined}
            portrait={portrait}
            portraitZoom={portraitZoom}
            portraitOffsetY={portraitOffsetY}
          />

          {/* Guided MAI Companion Reaction Banner */}
          <div
            style={{ background: 'rgba(26,20,46,0.45)', border: '1px solid rgba(247,244,234,0.28)' }}
            className="rounded-2xl p-3.5 text-xs backdrop-blur-md space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider font-bold" style={{ color: '#d6f7f6' }}>
                <Sparkles size={12} /> MAI Registry Guide
              </span>
              <button
                type="button"
                onClick={() => setCardFlipped(f => !f)}
                style={{ background: 'rgba(247,244,234,0.16)', color: '#ffffff', border: '1px solid rgba(247,244,234,0.28)' }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold hover:brightness-110 transition"
              >
                <RefreshCw size={10} /> {cardFlipped ? 'Show Front' : 'Show Back'}
              </button>
            </div>
            <p className="leading-relaxed" style={{ color: 'rgba(247,244,234,0.92)' }}>
              {maiCompanionLine}
            </p>
          </div>

          <div
            style={{ background: 'rgba(247,244,234,0.14)', border: '1px solid rgba(247,244,234,0.28)' }}
            className="rounded-2xl p-4 space-y-2.5 text-xs backdrop-blur-md"
          >
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Homeland</span>
              <span className="font-semibold text-white text-right">{homelandSettlement}, {homeRealm}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Starter Residence</span>
              <span className="font-semibold text-right" style={{ color: selectedResidence ? '#ffffff' : '#fef08a' }}>
                {selectedResidence ? selectedResidence.name : 'Choose in Step 4'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Lineage</span>
              <span className="font-semibold text-white text-right truncate max-w-[60%]">{previewSpeciesLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Color Houses</span>
              <span className="font-semibold text-white text-right">
                {primaryColorHouse || '—'}{secondaryColorHouse ? ` / ${secondaryColorHouse}` : ''}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Opening Funds</span>
              <span className="font-mono font-bold text-right" style={{ color: '#d6f7f6' }}>
                {selectedBackground.credits} ₢ · {selectedBackground.bits} bits
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
