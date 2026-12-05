import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, ArrowLeft, ArrowRight, Award, BookOpen, Briefcase, Check, Compass,
  Dices, Fingerprint, Home, KeyRound, MapPin, Phone, RefreshCw, Search,
  ShieldCheck, Sparkles, Upload, User, Volume2, VolumeX, Wallet, Wand2, X,
} from 'lucide-react';
import AuraCitizenCard from './AuraCitizenCard';
import { useOSStore } from '../../store/useOSStore';
import {
  readInterfacePreferences,
  saveInterfacePreferences,
  type InterfacePreferences,
} from '../../store/interfacePreferences';
import maiSpeech from '../../services/maiSpeechService';
import { readCharacterPortrait } from '../../gameplay/CharacterProfile';
import { generateProceduralPortrait } from '../../services/portraitService';
import {
  generateCitizenContacts,
  triggerCitizenOnboarding,
  type GeneratedCitizenContacts,
} from '../../gameplay/OnboardingOrchestrator';
import { fetchSpeciesList, type ApiSpeciesRecord } from '../../services/speciesRegistryClient';
import type { SpeciesRecord } from '../../game-content/species/registry';
import {
  AFFILIATION_OPTIONS,
  ANGELIC_CHOIR_RECORDS,
  CAREER_AMBITION_OPTIONS,
  COLOR_HOUSE_OPTIONS,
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
import { registrationSfx } from './registration/registrationAudio';
import {
  AssessmentCenterPanel,
  BiometricLaboratory,
  CommunicationsCenterPanel,
  MagicalResonanceDemo,
  PersonalSealSvg,
  SecurityAndAccessibilityPanel,
  SignatureAndSealStudio,
  type AssessmentState,
  type BiometricState,
  type CommsSetupState,
  type SealConfig,
  type SecuritySetupState,
} from './registration/RegistrationStations';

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
  { first: 'Lyra', middle: 'Aurelia', last: 'Solis', alias: 'lyra.solis' },
  { first: 'Caelum', middle: 'Rowan', last: 'Veyra', alias: 'caelum.v' },
  { first: 'Seraphina', middle: 'Nyx', last: 'Vale', alias: 'sera.vale' },
  { first: 'Kaelen', middle: 'Soren', last: 'Frost', alias: 'kaelen.fr' },
  { first: 'Nyxia', middle: 'Vesper', last: 'Thorne', alias: 'nyxia.th' },
  { first: 'Orin', middle: 'Caspian', last: 'Marlowe', alias: 'orin.tide' },
  { first: 'Elowen', middle: 'Sylva', last: 'Briar', alias: 'elowen.b' },
  { first: 'Dorian', middle: 'Evander', last: 'Sterling', alias: 'dorian.st' },
] as const;

type SpeciesFilterTab = 'all' | LineageClassification | 'angelic_choir';
type DossierTab = 'personality' | 'history' | 'career' | 'archive';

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

const STATIONS = [
  { id: 1, title: 'Identity Studio', short: 'Identity', subtitle: 'Name, Portrait, Signature & Seal', icon: User },
  { id: 2, title: 'Biometric Laboratory', short: 'Biometrics', subtitle: 'Fingerprint, Iris, Body & Voice', icon: Fingerprint },
  { id: 3, title: 'Biological Registry', short: 'Species', subtitle: 'Species & Lineage Verification', icon: Sparkles },
  { id: 4, title: 'Magical Assessment Center', short: 'Aura', subtitle: 'Aura, Energy & Color Houses', icon: Activity },
  { id: 5, title: 'World Atlas', short: 'Atlas', subtitle: 'Homeland & Starter Residence', icon: Compass },
  { id: 6, title: 'Personal Archives', short: 'Dossier', subtitle: 'Character Dossier & History', icon: BookOpen },
  { id: 7, title: 'Assessment Center', short: 'Aptitude', subtitle: 'Competencies & Civic Activities', icon: Award },
  { id: 8, title: 'Communications Center', short: 'Comms', subtitle: 'Phone, Device, SMS, Call & MAI', icon: Phone },
  { id: 9, title: 'Security & Calibration', short: 'Security', subtitle: 'Auth, Key & Accessibility', icon: KeyRound },
  { id: 10, title: 'Civil Registry', short: 'Issue Card', subtitle: 'Authorization & Issuance', icon: ShieldCheck },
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

  // Interface / Accessibility & Sound Effects Preferences
  const [interfacePrefs, setInterfacePrefs] = useState<InterfacePreferences>(() => readInterfacePreferences());
  const updatePrefs = (next: InterfacePreferences) => {
    setInterfacePrefs(next);
    saveInterfacePreferences(next);
  };
  const sfxVolume = interfacePrefs.effectsVolume;

  // Station 1: Identity Studio (First, Middle, Last Name, Portrait, Signature, Seal)
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [alias, setAlias] = useState('');
  const [gender, setGender] = useState('');
  const [pronouns, setPronouns] = useState('');
  const [portrait, setPortrait] = useState('');
  const [portraitError, setPortraitError] = useState('');
  const [portraitDragOver, setPortraitDragOver] = useState(false);
  const [portraitZoom, setPortraitZoom] = useState(1);
  const [portraitOffsetY, setPortraitOffsetY] = useState(50);
  const [portraitSeed, setPortraitSeed] = useState(42);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [seal, setSeal] = useState<SealConfig>({
    motif: 'star',
    ring: 'double',
    color: PALETTE.americanBlue,
    monogram: 'MC',
  });

  const displayName = useMemo(
    () => [firstName.trim(), middleName.trim(), lastName.trim()].filter(Boolean).join(' '),
    [firstName, middleName, lastName],
  );

  // Auto-sync seal monogram from initials when user types their name
  useEffect(() => {
    const initials = [firstName.trim()[0], middleName.trim()[0], lastName.trim()[0]]
      .filter(Boolean)
      .join('')
      .toUpperCase();
    if (initials) {
      setSeal(prev => (prev.monogram === initials ? prev : { ...prev, monogram: initials }));
    }
  }, [firstName, middleName, lastName]);

  // Station 2: Biometric Laboratory
  const [biometrics, setBiometrics] = useState<BiometricState>({
    fingerprintDone: false,
    fingerprintHash: '',
    irisDone: false,
    irisHue: '#75C9C8',
    irisHash: '',
    bodyDone: false,
    heightLabel: 'Average (5\'4"–5\'8")',
    buildLabel: 'Balanced',
    voiceDone: false,
    voiceHash: '',
  });

  // Station 3: Biological Registry
  const [lineageClass, setLineageClass] = useState<LineageClassification>('elemental_human');
  const [speciesTab, setSpeciesTab] = useState<SpeciesFilterTab>('all');
  const [speciesRealmFilter, setSpeciesRealmFilter] = useState<string>('all');
  const [speciesId, setSpeciesId] = useState('MR-211');
  const [speciesSearch, setSpeciesSearch] = useState('');
  const [ancestryNote, setAncestryNote] = useState('');
  const [liveSpeciesRegistry, setLiveSpeciesRegistry] = useState<ApiSpeciesRecord[]>([]);

  // Station 4: Magical Assessment Center
  const [expression, setExpression] = useState<InheritanceExpression>('unassessed');
  const [auraReading, setAuraReading] = useState('');
  const [primaryColorHouse, setPrimaryColorHouse] = useState('');
  const [secondaryColorHouse, setSecondaryColorHouse] = useState('');

  // Station 5: World Atlas & Starter Houses
  const [homeRealm, setHomeRealm] = useState('Orynvell');
  const [homelandSettlement, setHomelandSettlement] = useState('Aureline');
  const [residenceId, setResidenceId] = useState('');
  const [residenceRealmFilter, setResidenceRealmFilter] = useState<string>('all');

  // Station 6: Personal Archives (Character Dossier)
  const [dossierTab, setDossierTab] = useState<DossierTab>('personality');
  const [personalTraits, setPersonalTraits] = useState('');
  const [traitCategory, setTraitCategory] = useState<TraitCategoryId>('temperament');
  const [personalitySpectrum, setPersonalitySpectrum] = useState<Record<PersonalityAxis['id'], number>>({
    expressive: 50,
    idealistic: 50,
    bold: 50,
    spontaneous: 50,
  });
  const [earlyLifeNote, setEarlyLifeNote] = useState('');
  const [definingMoment, setDefiningMoment] = useState('');
  const [personalMotto, setPersonalMotto] = useState('');
  const [keepsakeNote, setKeepsakeNote] = useState('');
  const [archivePrivacy, setArchivePrivacy] = useState<'civic' | 'private'>('civic');
  const [currentJob, setCurrentJob] = useState<string>(CURRENT_JOB_OPTIONS[0]);
  const [careerAmbition, setCareerAmbition] = useState<string>(CAREER_AMBITION_OPTIONS[0]);
  const [affiliation, setAffiliation] = useState<string>(AFFILIATION_OPTIONS[0]);
  const [backgroundId, setBackgroundId] = useState<string>(STARTER_BACKGROUNDS[0].id);

  // Station 7: Assessment Center
  const [assessment, setAssessment] = useState<AssessmentState>({ answers: {} });

  // Station 8: Communications Center
  const [comms, setComms] = useState<CommsSetupState>(() => ({
    phoneNumber: '',
    devicePaired: false,
    pairingCode: `${Math.floor(100 + Math.random() * 900)}-${Math.floor(100 + Math.random() * 900)}`,
    smsSent: false,
    smsCode: String(100000 + Math.floor(Math.random() * 899999)),
    smsVerified: false,
    callState: 'idle',
    emailOpened: false,
    emailVerified: false,
    maiTone: 'warm',
    maiBriefings: true,
    maiVoiceChimes: true,
  }));

  // Station 9: Security Center
  const [security, setSecurity] = useState<SecuritySetupState>({
    authMethod: 'fingerprint',
    authPin: '',
    authTested: false,
    securityKey: '',
    keyGenerated: false,
  });

  // Issuance state
  const [isIssuing, setIsIssuing] = useState(false);
  const [issueError, setIssueError] = useState('');
  const [issuedMaid, setIssuedMaid] = useState<string | null>(null);
  const [issuedContacts, setIssuedContacts] = useState<GeneratedCitizenContacts | null>(null);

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

  const personalEmailPreview = useMemo(
    () => generateCitizenContacts(displayName || 'Citizen', homeRealm, `MAID-${selectedHomeland.regionCode}-PREVIEW`).personalEmail,
    [displayName, homeRealm, selectedHomeland.regionCode],
  );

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
    registrationSfx.click(sfxVolume);
  };

  const handleRandomSpecies = () => {
    const pool = filteredSpecies.length > 0 ? filteredSpecies : allSelectableSpecies;
    if (!pool.length) return;
    handleSelectSpecies(pool[Math.floor(Math.random() * pool.length)]);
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
      registrationSfx.scanSuccess(sfxVolume);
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
        name: displayName || 'Meridion Citizen',
        species: selectedSpecies?.name || 'Orynvellian',
        ancestry: ancestryNote.trim() || selectedSpecies?.family || 'Meridion',
        eyes: 'Luminous',
        hair: 'Twilight',
        build: biometrics.buildLabel || 'Balanced',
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
    registrationSfx.scanSuccess(sfxVolume);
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
    registrationSfx.click(sfxVolume);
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
    registrationSfx.scanSuccess(sfxVolume);
  };

  const inspireName = () => {
    const pick = SAMPLE_CITIZEN_NAMES[Math.floor(Math.random() * SAMPLE_CITIZEN_NAMES.length)];
    setFirstName(pick.first);
    setMiddleName(pick.middle);
    setLastName(pick.last);
    if (!alias.trim()) setAlias(pick.alias);
    registrationSfx.click(sfxVolume);
  };

  const spectrumSummary = useMemo(() => summarizeSpectrum(personalitySpectrum), [personalitySpectrum]);

  const combinedTraitsForSave = useMemo(
    () => [...selectedTraitList, ...spectrumSummary].join(', '),
    [selectedTraitList, spectrumSummary],
  );

  const combinedDossierBio = useMemo(() => {
    const parts: string[] = [];
    if (earlyLifeNote.trim()) parts.push(`Background: ${earlyLifeNote.trim()}`);
    if (definingMoment.trim()) parts.push(`Defining Moment: ${definingMoment.trim()}`);
    if (personalMotto.trim()) parts.push(`Motto: “${personalMotto.trim()}”`);
    if (keepsakeNote.trim()) parts.push(`Keepsake: ${keepsakeNote.trim()}`);
    if (auraReading) parts.push(`Aura Baseline: ${auraReading}`);
    return parts.join('\n');
  }, [earlyLifeNote, definingMoment, personalMotto, keepsakeNote, auraReading]);

  const residenceRealms = useMemo(
    () => ['all', ...Array.from(new Set(STARTER_RESIDENCES.map(r => r.realm)))],
    [],
  );

  const filteredResidences = useMemo(() => {
    if (residenceRealmFilter === 'all') return STARTER_RESIDENCES;
    if (residenceRealmFilter === 'homeland') {
      const exact = STARTER_RESIDENCES.filter(r => r.realm === homeRealm);
      return exact.length > 0 ? exact : STARTER_RESIDENCES;
    }
    return STARTER_RESIDENCES.filter(r => r.realm === residenceRealmFilter);
  }, [residenceRealmFilter, homeRealm]);

  const stationDone = useMemo<Record<number, boolean>>(() => ({
    1: Boolean(displayName.trim()),
    2: biometrics.fingerprintDone && biometrics.irisDone && biometrics.bodyDone && biometrics.voiceDone,
    3: Boolean(selectedSpecies),
    4: Boolean(auraReading || primaryColorHouse || expression !== 'unassessed'),
    5: Boolean(residenceId),
    6: Boolean(selectedTraitList.length > 0 || earlyLifeNote.trim()),
    7: Object.keys(assessment.answers).length >= 3,
    8: Boolean(comms.phoneNumber && comms.devicePaired && comms.smsVerified && comms.emailVerified),
    9: Boolean(security.authTested && security.keyGenerated),
    10: Boolean(issuedMaid),
  }), [displayName, biometrics, selectedSpecies, auraReading, primaryColorHouse, expression, residenceId, selectedTraitList.length, earlyLifeNote, assessment.answers, comms, security, issuedMaid]);

  const maiCompanionLine = useMemo(() => {
    const who = displayName || 'New citizen';
    switch (step) {
      case 1:
        return portrait
          ? `Identity Studio ready, ${who}. Draw your civic signature and customize your seal below — tilt your live AURA Card to preview the shimmer.`
          : `Welcome to the Identity Studio, ${who}. Enter your first, middle, and last name, add a portrait, and sign your official civic record.`;
      case 2:
        return `Biometric Laboratory online. Run your fingerprint, iris, full-body, and voiceprint scans to lock your personal identity profile.`;
      case 3:
        return selectedSpecies
          ? `${selectedSpecies.name} (${selectedSpecies.id}) from ${selectedSpecies.realm} selected. Browse all ${allSelectableSpecies.length} lineages and choirs anytime.`
          : 'Browse the full Biological Registry to verify your species or celestial choir.';
      case 4:
        return auraReading
          ? `Aura baseline logged (${auraReading}). Declare your elemental expression and Color House affiliation below.`
          : 'Run the Aura & Energy baseline demonstration and select your Color House affiliation.';
      case 5:
        return selectedResidence
          ? `${selectedResidence.name} in ${selectedResidence.city}, ${selectedResidence.realm} is reserved for your arrival.`
          : `Explore the Eight-Realm Atlas and pick one of ${STARTER_RESIDENCES.length} starter residences across Meridion.`;
      case 6:
        return `Personal Archives open. Customize your Character Dossier across Personality, History, Career, and Keepsakes.`;
      case 7:
        return `Assessment Center active. Complete the 3 quick civic scenarios to generate your Meridion Readiness Profile.`;
      case 8:
        return `Communications Center ready. Pick your phone number, pair your virtual devices, test MAI’s SMS & incoming call, and confirm AureMail.`;
      case 9:
        return `Security & Accessibility Calibration. Test your authentication, mint your citizen security key, and tune sound effects & comfort settings.`;
      default:
        return !residenceId
          ? `Almost ready, ${who}! Select a Starter Residence in Station 5 (World Atlas) so AURA can route your welcome parcel.`
          : `Civil Registry authorization ready, ${who}. Mint your official AURA Citizen Card whenever you’re ready!`;
    }
  }, [step, displayName, portrait, selectedSpecies, allSelectableSpecies.length, auraReading, selectedResidence, residenceId]);

  const canAdvance = (currentStep: number): boolean => {
    if (currentStep === 1) return displayName.trim().length > 0;
    return true;
  };

  const goStep = (nextStep: number) => {
    if (nextStep > 1 && !displayName.trim()) return;
    setStep(nextStep);
    registrationSfx.click(sfxVolume);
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
          bio: combinedDossierBio || undefined,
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
          residenceId,
          backgroundId,
        },
        { deferLogin: true },
      );

      // Persist extended registration artifacts (signature, seal, biometrics, comms, security key)
      try {
        localStorage.setItem(
          `miraverse-registration-dossier-${result.maid}`,
          JSON.stringify({
            firstName: firstName.trim(),
            middleName: middleName.trim(),
            lastName: lastName.trim(),
            signatureDataUrl,
            seal,
            biometrics,
            auraReading,
            dossier: { earlyLifeNote, definingMoment, personalMotto, keepsakeNote, archivePrivacy },
            assessment,
            comms,
            securityKey: security.securityKey,
          }),
        );
      } catch {
        // Non-fatal if storage quota is tight
      }

      const contacts = triggerCitizenOnboarding({
        maid: result.maid,
        displayName: displayName.trim(),
        homeRealm,
        settlement: homelandSettlement || undefined,
        speciesLabel: selectedSpecies ? `${selectedSpecies.id} · ${selectedSpecies.name}` : undefined,
        residentialAddress: selectedResidence ? `${selectedResidence.name}, ${selectedResidence.city}` : null,
        preferredPhoneNumber: comms.phoneNumber || undefined,
      });
      setIssuedContacts(contacts);
      setIssuedMaid(result.maid);
      setCardFlipped(false);
      registrationSfx.issuanceFanfare(sfxVolume);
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
              Welcome to Meridion, {displayName}
            </h1>
            <p className="text-xs max-w-lg mx-auto" style={{ color: '#5d557d' }}>
              Your independent citizen save is active and any prior session has been archived safely. Click your card below to inspect both sides.
            </p>
          </div>

          <AuraCitizenCard
            name={displayName}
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

          <div className="flex flex-wrap items-center justify-center gap-6 py-2">
            {signatureDataUrl && (
              <div className="text-center">
                <img src={signatureDataUrl} alt="Citizen signature" className="h-12 object-contain mx-auto" />
                <div className="text-[10px] font-mono uppercase opacity-70">Verified Signature</div>
              </div>
            )}
            <div className="text-center">
              <PersonalSealSvg seal={seal} size={56} />
              <div className="text-[10px] font-mono uppercase opacity-70 mt-1">Personal Seal</div>
            </div>
          </div>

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
                <div className="text-[10px] uppercase font-mono opacity-75">Security Credential</div>
                <strong className="font-mono">{security.securityKey || 'AURA-VERIFIED'}</strong>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              onCompleteLogin({
                name: displayName,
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
            <span>Enter Meridion Desktop as {displayName}</span>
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
      {/* ── TOP STUDIO HEADER & 10-STATION RAIL ── */}
      <header
        style={{ background: 'rgba(247,244,234,0.92)', borderBottom: `1px solid ${PALETTE.periwinkle}` }}
        className="shrink-0 backdrop-blur-xl px-4 sm:px-7 py-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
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
              <div className="text-[10px] font-mono uppercase tracking-[0.18em]" style={{ color: PALETTE.mountbattenPink }}>
                Meridion 10-Station Civic Enrollment · Fresh Citizen Save
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={sfxVolume > 0 ? 'Mute registration sound effects' : 'Enable registration sound effects'}
              onClick={() => updatePrefs({ ...interfacePrefs, effectsVolume: sfxVolume > 0 ? 0 : 70 })}
              style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:brightness-95 transition"
            >
              {sfxVolume > 0 ? <Volume2 size={13} /> : <VolumeX size={13} />}
              <span className="hidden sm:inline">{sfxVolume > 0 ? 'SFX On' : 'Muted'}</span>
            </button>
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
        </div>

        {/* Scrollable 10-Station Navigation Rail */}
        <nav aria-label="Registration stations" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {STATIONS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = stationDone[s.id];
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goStep(s.id)}
                disabled={s.id > 1 && !displayName.trim()}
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
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition shrink-0 disabled:opacity-45"
              >
                {done && !active ? <Check size={11} /> : <Icon size={11} />}
                <span>{s.id}. {s.short}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* ── MAIN TWO-COLUMN STUDIO WORKSPACE ── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* LEFT: SPACIOUS FLORAL WHITE & LAVENDER STATION AREA */}
        <main
          className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0"
          style={{ background: 'rgba(247,244,234,0.9)', backdropFilter: 'blur(18px)' }}
        >
          <div className="flex-1 overflow-y-auto px-5 sm:px-9 py-6">
            <div className="max-w-3xl mx-auto">
              <AnimatePresence mode="wait">
                {/* ── STATION 1: IDENTITY STUDIO ── */}
                {step === 1 && (
                  <motion.section key="st-1" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                          Station 1 of 10 · Identity Studio
                        </span>
                        <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                          Identity, Portrait, Signature &amp; Seal
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={inspireName}
                        style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold hover:brightness-95 transition"
                      >
                        <Dices size={13} /> Inspire Name
                      </button>
                    </div>

                    {/* First, Middle, Last Name Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>First Name *</span>
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="e.g. Lyra"
                          style={inputStyle}
                          className="w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Middle Name(s)</span>
                        <input
                          type="text"
                          value={middleName}
                          onChange={(e) => setMiddleName(e.target.value)}
                          placeholder="Optional middle name"
                          style={inputStyle}
                          className="w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Last / Family Name</span>
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="e.g. Solis"
                          style={inputStyle}
                          className="w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Comms &amp; Social Handle</span>
                        <input
                          type="text"
                          value={alias}
                          onChange={(e) => setAlias(e.target.value)}
                          placeholder="@lyra.solis (optional)"
                          style={inputStyle}
                          className="w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                        />
                      </label>
                      <div className="space-y-1.5">
                        <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>Gender</span>
                        <div className="flex flex-wrap gap-1.5">
                          {GENDER_OPTIONS.map((g) => {
                            const selected = gender === g;
                            return (
                              <button
                                key={g}
                                type="button"
                                onClick={() => {
                                  setGender(selected ? '' : g);
                                  registrationSfx.click(sfxVolume);
                                }}
                                style={{
                                  background: selected ? PALETTE.americanBlue : PALETTE.lavender,
                                  color: selected ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: selected ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                                }}
                                className="rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition"
                              >
                                {g}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                      <div className="space-y-2">
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Pronouns</span>
                          <input
                            type="text"
                            value={pronouns}
                            onChange={(e) => setPronouns(e.target.value)}
                            placeholder="e.g. she/her, he/him, they/them"
                            style={inputStyle}
                            className="w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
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
                                className="rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold transition"
                              >
                                {p}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>AURA Card Portrait (Up to 20 MB)</span>
                        <div
                          onDragOver={(e) => { e.preventDefault(); setPortraitDragOver(true); }}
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
                              <div className="h-14 w-11 rounded-lg overflow-hidden shrink-0" style={{ border: `1.5px solid ${PALETTE.americanBlue}` }}>
                                <img
                                  src={portrait}
                                  alt="Portrait preview"
                                  className="h-full w-full object-cover"
                                  style={{ objectPosition: `50% ${portraitOffsetY}%`, transform: `scale(${portraitZoom})` }}
                                />
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <label style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer hover:brightness-110 transition">
                                <Upload size={13} />
                                <span>{portrait ? 'Replace' : 'Upload Portrait'}</span>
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
                                  onClick={() => { setPortrait(''); setPortraitZoom(1); setPortraitOffsetY(50); }}
                                  style={{ background: 'rgba(190,139,164,0.28)', color: PALETTE.americanBlue, border: `1px solid ${PALETTE.operaMauve}` }}
                                  className="inline-flex items-center rounded-lg px-2 py-2 text-xs font-semibold"
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          </div>
                          {portrait ? (
                            <div className="grid grid-cols-2 gap-3 pt-1" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
                              <label className="text-[10.5px] font-semibold flex flex-col gap-0.5">
                                <span>Zoom ({Math.round(portraitZoom * 100)}%)</span>
                                <input type="range" min={1} max={1.8} step={0.05} value={portraitZoom} onChange={(e) => { setPortraitZoom(Number(e.target.value)); setCardFlipped(true); }} className="w-full accent-[#474272]" />
                              </label>
                              <label className="text-[10.5px] font-semibold flex flex-col gap-0.5">
                                <span>Vertical Frame ({portraitOffsetY}%)</span>
                                <input type="range" min={0} max={100} step={2} value={portraitOffsetY} onChange={(e) => { setPortraitOffsetY(Number(e.target.value)); setCardFlipped(true); }} className="w-full accent-[#474272]" />
                              </label>
                            </div>
                          ) : (
                            <div className="text-[11px]" style={{ color: '#5c557d' }}>
                              Drag &amp; drop PNG, JPEG, or WebP up to 20 MB — or generate stylized art.
                            </div>
                          )}
                        </div>
                        {portraitError && <p className="text-xs text-rose-700">{portraitError}</p>}
                      </div>
                    </div>

                    {/* Signature Pad & Personal Seal Studio */}
                    <SignatureAndSealStudio
                      displayName={displayName}
                      signatureDataUrl={signatureDataUrl}
                      onSignatureChange={setSignatureDataUrl}
                      seal={seal}
                      onSealChange={setSeal}
                      sfxVolume={sfxVolume}
                    />
                  </motion.section>
                )}

                {/* ── STATION 2: BIOMETRIC LABORATORY ── */}
                {step === 2 && (
                  <motion.section key="st-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 2 of 10 · Biometric Laboratory
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Fingerprint, Iris, Full Body &amp; Voice Scans
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Register your physical and vocal biometric templates for secure MiraverseOSx sign-in and official dossiers.
                      </p>
                    </div>
                    <BiometricLaboratory biometrics={biometrics} onChange={setBiometrics} sfxVolume={sfxVolume} />
                  </motion.section>
                )}

                {/* ── STATION 3: BIOLOGICAL REGISTRY ── */}
                {step === 3 && (
                  <motion.section key="st-3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 3 of 10 · Biological Registry
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Species &amp; Biological Verification
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Browse all {allSelectableSpecies.length} playable Meridion lineages and celestial choirs from the <span className="font-mono font-semibold">MR-*</span> registry.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { id: 'all' as SpeciesFilterTab, label: 'All Species & Lineages' },
                        ...LINEAGE_CLASSIFICATION_OPTIONS.map(o => ({ id: o.id as SpeciesFilterTab, label: o.label })),
                        { id: 'angelic_choir' as SpeciesFilterTab, label: 'Angelic Choirs' },
                      ].map((tab) => {
                        const active = speciesTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => { setSpeciesTab(tab.id); setSpeciesSearch(''); registrationSfx.click(sfxVolume); }}
                            style={{
                              background: active ? PALETTE.americanBlue : PALETTE.lavender,
                              color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                              border: active ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                            }}
                            className="rounded-xl px-3 py-2 text-left transition"
                          >
                            <div className="text-xs font-bold leading-snug">{tab.label}</div>
                            <div className="text-[10px] opacity-80 font-mono">{speciesCounts[tab.id]} available</div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: PALETTE.lavenderPurple }} />
                          <input
                            type="search"
                            value={speciesSearch}
                            onChange={(e) => setSpeciesSearch(e.target.value)}
                            placeholder={`Search all ${allSelectableSpecies.length} species by MR ID, name, realm, family, or affinity…`}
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
                              <div className="font-bold text-sm mt-1 flex items-center justify-between gap-2">
                                <span>{sp.name}</span>
                                {selected && <Check size={14} className="shrink-0" />}
                              </div>
                              <div className="text-[11px] mt-0.5" style={{ color: '#645c85' }}>
                                {sp.realm} · {sp.family}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {selectedSpecies && (
                        <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-2.5 shadow-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-mono uppercase font-bold tracking-wider" style={{ color: PALETTE.mountbattenPink }}>
                                Biological Registry Codex · {selectedSpecies.id}
                              </span>
                              <h3 className="font-serif text-lg font-bold leading-tight">{selectedSpecies.name}</h3>
                            </div>
                            <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                              <span style={{ background: PALETTE.lavender }} className="rounded-full px-2.5 py-0.5 font-semibold">{selectedSpecies.realm}</span>
                              <span style={{ background: 'rgba(117,201,200,0.22)', color: '#1b5f63' }} className="rounded-full px-2.5 py-0.5 font-semibold">{selectedSpecies.affinity || selectedSpecies.family}</span>
                              {selectedSpecies.lifespan && (
                                <span style={{ background: 'rgba(192,185,221,0.35)' }} className="rounded-full px-2.5 py-0.5 font-semibold">Lifespan: {selectedSpecies.lifespan}</span>
                              )}
                            </div>
                          </div>
                          {selectedSpecies.description && <p className="text-xs leading-relaxed" style={{ color: '#4c4569' }}>{selectedSpecies.description}</p>}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] pt-1" style={{ borderTop: `1px solid ${PALETTE.lavender}` }}>
                            {selectedSpecies.physiology && <div><span className="font-bold block text-[10px] uppercase" style={{ color: PALETTE.mountbattenPink }}>Physiology</span><span style={{ color: '#5c557d' }}>{selectedSpecies.physiology}</span></div>}
                            {selectedSpecies.habitat && <div><span className="font-bold block text-[10px] uppercase" style={{ color: PALETTE.mountbattenPink }}>Native Habitat</span><span style={{ color: '#5c557d' }}>{selectedSpecies.habitat}</span></div>}
                          </div>
                        </div>
                      )}

                      <label className="space-y-1 block">
                        <span className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Mixed / Ancestral Heritage Note (Optional)</span>
                        <input
                          type="text"
                          value={ancestryNote}
                          onChange={(e) => setAncestryNote(e.target.value)}
                          placeholder="e.g. Maternal Northwake Frossian heritage with distant Lumian ancestry…"
                          style={inputStyle}
                          className="w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none"
                        />
                      </label>
                    </div>
                  </motion.section>
                )}

                {/* ── STATION 4: MAGICAL ASSESSMENT CENTER ── */}
                {step === 4 && (
                  <motion.section key="st-4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 4 of 10 · Magical Assessment Center
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Aura, Energy &amp; Color Houses
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Demonstrate your ambient aura baseline, record your inherited elemental expression, and declare your Color House affiliation.
                      </p>
                    </div>

                    <MagicalResonanceDemo
                      calibrated={Boolean(auraReading)}
                      resonanceReading={auraReading}
                      onCalibrate={setAuraReading}
                      sfxVolume={sfxVolume}
                    />

                    <div className="space-y-2">
                      <span className="text-xs font-bold block" style={{ color: PALETTE.americanBlue }}>Inherited Elemental Expression</span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {INHERITANCE_EXPRESSION_OPTIONS.map((opt) => {
                          const selected = expression === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => { setExpression(opt.id); registrationSfx.click(sfxVolume); }}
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

                    {/* Color Houses */}
                    <div className="space-y-3 pt-2" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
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
                                onClick={() => { setPrimaryColorHouse(active ? '' : h.id); registrationSfx.click(sfxVolume); }}
                                style={{
                                  background: active ? PALETTE.americanBlue : '#ffffff',
                                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: active ? `1.5px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                                }}
                                className="rounded-xl p-2.5 flex items-center gap-2 text-left transition"
                              >
                                <span className="h-4 w-4 rounded-full shrink-0" style={{ background: sw.bg, boxShadow: `0 0 0 2px ${sw.ring}` }} />
                                <span className="text-xs font-semibold truncate">{h.id}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Secondary Color House (Optional)</div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSecondaryColorHouse('')}
                            style={{
                              background: !secondaryColorHouse ? PALETTE.americanBlue : PALETTE.lavender,
                              color: !secondaryColorHouse ? PALETTE.floralWhite : PALETTE.americanBlue,
                              border: `1px solid ${PALETTE.periwinkle}`,
                            }}
                            className="rounded-lg px-2.5 py-1 text-xs font-semibold"
                          >
                            None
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
                                  border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                                }}
                                className="rounded-lg px-2.5 py-1 flex items-center gap-1.5 text-xs font-semibold"
                              >
                                <span className="h-3 w-3 rounded-full" style={{ background: sw.bg, boxShadow: `0 0 0 1.5px ${sw.ring}` }} />
                                {h.id}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {(primaryColorHouse || secondaryColorHouse) && (
                        <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-xl px-4 py-3 text-xs space-y-1">
                          {primaryColorHouse && (
                            <div>
                              <strong>{COLOR_HOUSE_OPTIONS.find(h => h.id === primaryColorHouse)?.name}:</strong>{' '}
                              <span style={{ color: '#5c557d' }}>{COLOR_HOUSE_OPTIONS.find(h => h.id === primaryColorHouse)?.note}</span>
                            </div>
                          )}
                          {secondaryColorHouse && (
                            <div>
                              <strong>Secondary ({COLOR_HOUSE_OPTIONS.find(h => h.id === secondaryColorHouse)?.name}):</strong>{' '}
                              <span style={{ color: '#5c557d' }}>{COLOR_HOUSE_OPTIONS.find(h => h.id === secondaryColorHouse)?.note}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.section>
                )}

                {/* ── STATION 5: WORLD ATLAS & STARTER RESIDENCES ── */}
                {step === 5 && (
                  <motion.section key="st-5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 5 of 10 · World Atlas
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Geographic Origins, Citizenship &amp; Starter Home
                      </h2>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {HOMELAND_REALM_OPTIONS.map((h) => {
                        const active = homeRealm === h.realm;
                        return (
                          <button
                            key={h.realm}
                            type="button"
                            onClick={() => { setHomeRealm(h.realm); setHomelandSettlement(h.settlements[0]); registrationSfx.click(sfxVolume); }}
                            style={{
                              background: active ? PALETTE.americanBlue : '#ffffff',
                              color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                              border: active ? `2px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                            }}
                            className="overflow-hidden rounded-xl text-left transition"
                          >
                            <img src={h.mapUrl} alt={`${h.realm} atlas`} className="h-16 w-full object-cover" />
                            <div className="px-2.5 py-1.5 flex items-center justify-between">
                              <span className="text-xs font-bold">{h.realm}</span>
                              <span className="font-mono text-[10px] opacity-80">{h.regionCode}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl overflow-hidden">
                      <img src={selectedHomeland.mapUrl} alt={`${selectedHomeland.realm} map`} className="w-full h-36 object-cover" />
                      <div className="p-3.5 space-y-2">
                        <div className="text-xs font-bold">Home Settlement in <span style={{ color: PALETTE.mountbattenPink }}>{selectedHomeland.realm}</span></div>
                        <div className="flex flex-wrap gap-1.5">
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
                                  border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                                }}
                                className="rounded-lg px-3 py-1 text-xs font-semibold"
                              >
                                {s}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* 16 Starter Houses Across All 8 Realms */}
                    <div className="space-y-3 pt-2" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <Home size={13} style={{ color: PALETTE.mountbattenPink }} /> Choose Your Starter Residence * ({STARTER_RESIDENCES.length} homes)
                        </div>
                        <span className="text-[10.5px] font-mono font-semibold" style={{ color: PALETTE.mountbattenPink }}>
                          Showing {filteredResidences.length} of {STARTER_RESIDENCES.length}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setResidenceRealmFilter('all')}
                          style={{
                            background: residenceRealmFilter === 'all' ? PALETTE.americanBlue : '#ffffff',
                            color: residenceRealmFilter === 'all' ? PALETTE.floralWhite : PALETTE.americanBlue,
                            border: `1px solid ${PALETTE.periwinkle}`,
                          }}
                          className="rounded-full px-3 py-1 text-[11px] font-semibold"
                        >
                          All Realms ({STARTER_RESIDENCES.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setResidenceRealmFilter('homeland')}
                          style={{
                            background: residenceRealmFilter === 'homeland' ? PALETTE.americanBlue : 'rgba(117,201,200,0.22)',
                            color: residenceRealmFilter === 'homeland' ? PALETTE.floralWhite : '#1b5f63',
                            border: `1px solid ${PALETTE.pearlAqua}`,
                          }}
                          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold"
                        >
                          <MapPin size={11} /> My Homeland ({homeRealm})
                        </button>
                        {residenceRealms.filter(r => r !== 'all').map((realm) => (
                          <button
                            key={realm}
                            type="button"
                            onClick={() => setResidenceRealmFilter(realm)}
                            style={{
                              background: residenceRealmFilter === realm ? PALETTE.americanBlue : PALETTE.lavender,
                              color: residenceRealmFilter === realm ? PALETTE.floralWhite : PALETTE.americanBlue,
                              border: `1px solid ${PALETTE.periwinkle}`,
                            }}
                            className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                          >
                            {realm}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                        {filteredResidences.map((res) => {
                          const active = residenceId === res.id;
                          return (
                            <button
                              key={res.id}
                              type="button"
                              onClick={() => { setResidenceId(res.id); registrationSfx.click(sfxVolume); }}
                              style={{
                                background: active ? 'rgba(117,201,200,0.22)' : '#ffffff',
                                color: PALETTE.americanBlue,
                                border: active ? `2px solid ${PALETTE.americanBlue}` : `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-2xl p-3.5 text-left transition flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-bold text-sm leading-snug">{res.name}</div>
                                  {active && <span style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold shrink-0"><Check size={10} /> Chosen</span>}
                                </div>
                                <div className="flex flex-wrap gap-1.5 mt-1">
                                  <span style={{ background: PALETTE.lavender }} className="rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold">{res.city}, {res.realm}</span>
                                  {res.style && <span style={{ background: 'rgba(190,139,164,0.2)', color: '#6b3352' }} className="rounded-full px-2 py-0.5 text-[10px] font-semibold">{res.style}</span>}
                                </div>
                                <div className="text-[11.5px] mt-1.5 leading-relaxed" style={{ color: '#5c557d' }}>{res.description}</div>
                              </div>
                              <div className="text-[10px] font-mono mt-2 pt-1.5" style={{ color: PALETTE.mountbattenPink, borderTop: `1px solid ${PALETTE.lavender}` }}>
                                {res.formattedAddress}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* ── STATION 6: PERSONAL ARCHIVES (CHARACTER DOSSIER) ── */}
                {step === 6 && (
                  <motion.section key="st-6" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 6 of 10 · Personal Archives
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Character Dossier &amp; Personal Archive
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Open and customize different sections of your personal archive: personality, history, career &amp; finances, and keepsakes.
                      </p>
                    </div>

                    {/* Dossier Section Tabs */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {([
                        { id: 'personality', label: 'Personality & Traits' },
                        { id: 'history', label: 'Personal History' },
                        { id: 'career', label: 'Career & Finances' },
                        { id: 'archive', label: 'Keepsakes & Privacy' },
                      ] as const).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => { setDossierTab(t.id); registrationSfx.click(sfxVolume); }}
                          style={{
                            background: dossierTab === t.id ? PALETTE.americanBlue : PALETTE.lavender,
                            color: dossierTab === t.id ? PALETTE.floralWhite : PALETTE.americanBlue,
                            border: `1.5px solid ${dossierTab === t.id ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                          }}
                          className="rounded-xl px-3 py-2 text-xs font-bold transition"
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {dossierTab === 'personality' && (
                      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold">5-Dimension Trait Studio &amp; Temperament Spectrum</div>
                          <button
                            type="button"
                            onClick={rollPersonalityMix}
                            style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
                            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
                          >
                            <Dices size={13} /> Roll Personality Mix
                          </button>
                        </div>

                        {selectedTraitList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl" style={{ background: PALETTE.lavender }}>
                            {selectedTraitList.map((t) => (
                              <span key={t} style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold">
                                {t}
                                <button type="button" onClick={() => toggleTraitChip(t)} style={{ background: 'transparent', border: 'none', color: 'inherit', padding: 0 }}>
                                  <X size={11} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          {TRAIT_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setTraitCategory(cat.id)}
                              style={{
                                background: traitCategory === cat.id ? PALETTE.americanBlue : PALETTE.lavender,
                                color: traitCategory === cat.id ? PALETTE.floralWhite : PALETTE.americanBlue,
                                border: `1px solid ${PALETTE.periwinkle}`,
                              }}
                              className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>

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
                                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold"
                              >
                                {active ? <Check size={11} /> : <span>+</span>} {t}
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2" style={{ borderTop: `1px solid ${PALETTE.lavender}` }}>
                          {PERSONALITY_AXES.map((axis) => {
                            const val = personalitySpectrum[axis.id];
                            return (
                              <div key={axis.id} className="space-y-1">
                                <div className="flex items-center justify-between text-[11px] font-semibold">
                                  <span style={{ opacity: val <= 45 ? 1 : 0.6 }}>{axis.leftLabel}</span>
                                  <span className="font-mono text-[10px]" style={{ color: PALETTE.mountbattenPink }}>{val}%</span>
                                  <span style={{ opacity: val >= 55 ? 1 : 0.6 }}>{axis.rightLabel}</span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={val}
                                  onChange={(e) => setPersonalitySpectrum(prev => ({ ...prev, [axis.id]: Number(e.target.value) }))}
                                  className="w-full accent-[#474272]"
                                />
                              </div>
                            );
                          })}
                        </div>

                        <label className="space-y-1 block">
                          <span className="text-xs font-bold">Custom Traits (Comma-Separated)</span>
                          <input
                            type="text"
                            value={personalTraits}
                            onChange={(e) => setPersonalTraits(e.target.value)}
                            placeholder="Add any custom traits, demeanor, or habits…"
                            style={inputStyle}
                            className="w-full rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                          />
                        </label>
                      </div>
                    )}

                    {dossierTab === 'history' && (
                      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3.5">
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold">Early Life &amp; Upbringing</span>
                          <textarea rows={3} value={earlyLifeNote} onChange={(e) => setEarlyLifeNote(e.target.value)} placeholder="Where did you grow up, and what shaped your worldview?" style={inputStyle} className="w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none" />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold">Defining Moment Before Arrival</span>
                          <textarea rows={2} value={definingMoment} onChange={(e) => setDefiningMoment(e.target.value)} placeholder="What brought you to start this new chapter in Meridion?" style={inputStyle} className="w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none" />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold">Personal Motto / Guiding Words</span>
                          <input type="text" value={personalMotto} onChange={(e) => setPersonalMotto(e.target.value)} placeholder="e.g. Steady light outlasts the storm." style={inputStyle} className="w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none" />
                        </label>
                      </div>
                    )}

                    {dossierTab === 'career' && (
                      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold flex items-center gap-1.5"><Briefcase size={12} style={{ color: PALETTE.mountbattenPink }} /> Current Job / Day-One Status</span>
                            <select value={currentJob} onChange={(e) => setCurrentJob(e.target.value)} style={inputStyle} className="w-full rounded-xl px-3 py-2.5 text-xs">
                              {CURRENT_JOB_OPTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
                            </select>
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold">Career Ambition</span>
                            <select value={careerAmbition} onChange={(e) => setCareerAmbition(e.target.value)} style={inputStyle} className="w-full rounded-xl px-3 py-2.5 text-xs">
                              {CAREER_AMBITION_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                            </select>
                          </label>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-xs font-bold block">Civic / Community Affiliation</span>
                          <div className="flex flex-wrap gap-1.5">
                            {AFFILIATION_OPTIONS.map((aff) => (
                              <button
                                key={aff}
                                type="button"
                                onClick={() => setAffiliation(aff)}
                                style={{
                                  background: affiliation === aff ? PALETTE.americanBlue : PALETTE.lavender,
                                  color: affiliation === aff ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: `1px solid ${PALETTE.periwinkle}`,
                                }}
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold"
                              >
                                {aff}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2 pt-2" style={{ borderTop: `1px solid ${PALETTE.lavender}` }}>
                          <div className="text-xs font-bold flex items-center gap-1.5"><Wallet size={13} style={{ color: PALETTE.mountbattenPink }} /> Starting Financial Allocation</div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {STARTER_BACKGROUNDS.map((bg) => {
                              const active = backgroundId === bg.id;
                              return (
                                <button
                                  key={bg.id}
                                  type="button"
                                  onClick={() => setBackgroundId(bg.id)}
                                  style={{
                                    background: active ? PALETTE.americanBlue : PALETTE.floralWhite,
                                    color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                                    border: `1.5px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                                  }}
                                  className="rounded-xl p-3 text-left transition"
                                >
                                  <div className="font-bold text-xs">{bg.label}</div>
                                  <div className="font-mono text-xs font-bold mt-0.5" style={{ color: active ? PALETTE.pearlAqua : PALETTE.mountbattenPink }}>
                                    {bg.credits} ₢ · {bg.bits} bits
                                  </div>
                                  <div className="text-[10px] mt-1 opacity-80">{bg.tagline}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {dossierTab === 'archive' && (
                      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3.5">
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold">Personal Keepsake / Carried Item</span>
                          <input type="text" value={keepsakeNote} onChange={(e) => setKeepsakeNote(e.target.value)} placeholder="e.g. A silver pocket compass engraved with my family crest…" style={inputStyle} className="w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none" />
                        </label>
                        <div className="space-y-1.5">
                          <span className="text-xs font-bold block">Personal Archive Visibility</span>
                          <div className="grid grid-cols-2 gap-2.5">
                            {([
                              { id: 'civic', label: 'Civic Directory Visible', desc: 'Basic biography visible to trusted Meridion contacts.' },
                              { id: 'private', label: 'Sealed Personal Vault', desc: 'Encrypted dossier accessible only with your security key.' },
                            ] as const).map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => setArchivePrivacy(v.id)}
                                style={{
                                  background: archivePrivacy === v.id ? PALETTE.americanBlue : PALETTE.floralWhite,
                                  color: archivePrivacy === v.id ? PALETTE.floralWhite : PALETTE.americanBlue,
                                  border: `1.5px solid ${archivePrivacy === v.id ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                                }}
                                className="rounded-xl p-3 text-left"
                              >
                                <div className="text-xs font-bold">{v.label}</div>
                                <div className="text-[10.5px] mt-0.5 opacity-80">{v.desc}</div>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.section>
                )}

                {/* ── STATION 7: ASSESSMENT CENTER ── */}
                {step === 7 && (
                  <motion.section key="st-7" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 7 of 10 · Assessment Center
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Competencies &amp; Interactive Activities
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Respond to three Meridion civic scenarios to shape your verified readiness profile.
                      </p>
                    </div>
                    <AssessmentCenterPanel assessment={assessment} onChange={setAssessment} sfxVolume={sfxVolume} />
                  </motion.section>
                )}

                {/* ── STATION 8: COMMUNICATIONS CENTER ── */}
                {step === 8 && (
                  <motion.section key="st-8" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 8 of 10 · Communications Center
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Phone, Device Pairing, SMS, Call &amp; MAI Sync
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Select your Meridion phone number, pair your virtual handset, test MAI’s SMS &amp; voice call, and confirm AureMail.
                      </p>
                    </div>
                    <CommunicationsCenterPanel
                      displayName={displayName}
                      regionCode={selectedHomeland.regionCode}
                      personalEmailPreview={personalEmailPreview}
                      comms={comms}
                      onChange={setComms}
                      sfxVolume={sfxVolume}
                    />
                  </motion.section>
                )}

                {/* ── STATION 9: SECURITY CENTER & ACCESSIBILITY CALIBRATION ── */}
                {step === 9 && (
                  <motion.section key="st-9" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 9 of 10 · Security &amp; Accessibility Calibration
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Credentials, Authentication &amp; Comfort
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Test your biometric login, generate your citizen security key, and calibrate audio, text scale, and motion preferences.
                      </p>
                    </div>
                    <SecurityAndAccessibilityPanel
                      biometrics={biometrics}
                      security={security}
                      onSecurityChange={setSecurity}
                      prefs={interfacePrefs}
                      onPrefsChange={updatePrefs}
                    />
                  </motion.section>
                )}

                {/* ── STATION 10: CIVIL REGISTRY (FINAL AUTHORIZATION & ISSUANCE) ── */}
                {step === 10 && (
                  <motion.section key="st-10" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-5">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-[0.22em] font-bold" style={{ color: PALETTE.mountbattenPink }}>
                        Station 10 of 10 · Civil Registry
                      </span>
                      <h2 className="font-serif text-3xl font-bold mt-0.5" style={{ color: PALETTE.americanBlue }}>
                        Official Authorization &amp; Document Issuance
                      </h2>
                      <p className="text-sm mt-1" style={{ color: '#5c557d' }}>
                        Review your complete Meridion dossier below before issuing your official AURA Citizen Card and starting your fresh save.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Identity &amp; Seal</span>
                          <button type="button" onClick={() => goStep(1)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-bold text-sm">{displayName}</div>
                        <div style={{ color: '#5c557d' }}>{[alias ? `@${alias.replace(/^@/, '')}` : '', gender, pronouns].filter(Boolean).join(' · ') || 'Standard profile'}</div>
                        <div className="flex items-center gap-3 pt-1">
                          <PersonalSealSvg seal={seal} size={42} />
                          {signatureDataUrl ? <img src={signatureDataUrl} alt="Signature" className="h-9 object-contain" /> : <span className="text-[10.5px] opacity-65">No signature drawn</span>}
                        </div>
                      </div>

                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Biometrics &amp; Species</span>
                          <button type="button" onClick={() => goStep(3)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-bold text-sm">{previewSpeciesLabel}</div>
                        <div style={{ color: '#5c557d' }}>
                          Scans: {[biometrics.fingerprintDone && 'Fingerprint', biometrics.irisDone && 'Iris', biometrics.bodyDone && 'Body', biometrics.voiceDone && 'Voice'].filter(Boolean).join(', ') || 'Pending'}
                        </div>
                        {auraReading && <div className="font-mono text-[10.5px]" style={{ color: '#1b5f63' }}>{auraReading}</div>}
                      </div>

                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Atlas &amp; Starter Home</span>
                          <button type="button" onClick={() => goStep(5)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-bold text-sm">{homelandSettlement}, {homeRealm}</div>
                        <div style={{ color: '#5c557d' }}>Residence: <strong>{selectedResidence?.name || 'Not selected'}</strong></div>
                        <div style={{ color: '#6b638a' }}>Color Houses: {primaryColorHouse || 'Unrecorded'}{secondaryColorHouse ? ` / ${secondaryColorHouse}` : ''}</div>
                      </div>

                      <div style={{ background: '#ffffff', border: `1px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>Comms &amp; Security</span>
                          <button type="button" onClick={() => goStep(8)} style={{ background: 'transparent', border: 'none', color: PALETTE.wisteriaBlue }} className="text-[11px] font-bold underline">Edit</button>
                        </div>
                        <div className="font-mono font-bold text-xs">{comms.phoneNumber || 'Auto-assigned'}</div>
                        <div style={{ color: '#5c557d' }}>
                          {[comms.devicePaired && 'Paired', comms.smsVerified && 'SMS OK', comms.callState === 'completed' && 'Call OK', comms.emailVerified && 'Email OK'].filter(Boolean).join(' · ') || 'Default activation'}
                        </div>
                        <div className="font-mono text-[10.5px]" style={{ color: PALETTE.mountbattenPink }}>{security.securityKey || 'Key auto-provisioned on issue'}</div>
                      </div>
                    </div>

                    {!residenceId && (
                      <div style={{ background: 'rgba(254,240,138,0.35)', border: '1px solid #d97706', color: '#78350f' }} className="rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span>Choose a Starter Residence in Station 5 (World Atlas) before issuing your AURA Citizen Card.</span>
                        <button type="button" onClick={() => goStep(5)} style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }} className="rounded-lg px-3 py-1.5 text-[11px] font-bold">
                          Pick Residence in Station 5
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
                      <span>{isIssuing ? 'Issuing Official AURA Citizen Card…' : 'Authorize Civil Registry & Issue Official AURA Citizen Card'}</span>
                    </button>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* STICKY FOOTER */}
          <footer
            style={{ background: 'rgba(247,244,234,0.95)', borderTop: `1px solid ${PALETTE.periwinkle}` }}
            className="shrink-0 backdrop-blur-xl px-5 sm:px-9 py-3 flex items-center justify-between gap-3"
          >
            <button
              type="button"
              disabled={step === 1}
              onClick={() => goStep(Math.max(1, step - 1))}
              style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-35 transition"
            >
              <ArrowLeft size={14} /> Previous
            </button>

            <div className="text-[11px] font-mono font-semibold text-center" style={{ color: PALETTE.mountbattenPink }}>
              Station {step} of {STATIONS.length} · {STATIONS[step - 1].title}
            </div>

            {step < STATIONS.length ? (
              <button
                type="button"
                disabled={!canAdvance(step)}
                onClick={() => goStep(Math.min(STATIONS.length, step + 1))}
                style={{
                  background: canAdvance(step) ? PALETTE.americanBlue : PALETTE.pastelPurple,
                  color: PALETTE.floralWhite,
                  border: 'none',
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-55 transition"
              >
                <span>Continue</span> <ArrowRight size={14} />
              </button>
            ) : (
              <span className="text-[11px] font-mono font-bold" style={{ color: PALETTE.americanBlue }}>Civil Registry</span>
            )}
          </footer>
        </main>

        {/* RIGHT: ETHEREAL TWILIGHT LIVE AURA CARD & MAI GUIDE SIDEBAR */}
        <aside
          style={{
            background: 'linear-gradient(180deg, rgba(71,66,114,0.9) 0%, rgba(143,127,173,0.84) 55%, rgba(155,108,146,0.88) 100%)',
            borderLeft: `1px solid rgba(247,244,234,0.35)`,
          }}
          className="hidden lg:flex lg:col-span-5 xl:col-span-4 flex-col justify-center backdrop-blur-xl px-6 py-5 space-y-4 overflow-y-auto text-white"
        >
          <div className="space-y-0.5 text-center">
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] font-bold" style={{ color: PALETTE.floralWhite }}>
              Live Citizen Identity Preview
            </span>
            <p className="text-[11px]" style={{ color: 'rgba(247,244,234,0.82)' }}>
              Hover for 3D holographic tilt — click to flip front &amp; back.
            </p>
          </div>

          <AuraCitizenCard
            flipped={cardFlipped}
            onFlipChange={setCardFlipped}
            name={displayName || 'Your Citizen Name'}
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

          {/* Guided MAI Companion Banner */}
          <div style={{ background: 'rgba(26,20,46,0.45)', border: '1px solid rgba(247,244,234,0.28)' }} className="rounded-2xl p-3.5 text-xs backdrop-blur-md space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider font-bold" style={{ color: '#d6f7f6' }}>
                <Sparkles size={12} /> MAI Registry Guide
              </span>
              <button
                type="button"
                onClick={() => setCardFlipped(f => !f)}
                style={{ background: 'rgba(247,244,234,0.16)', color: '#ffffff', border: '1px solid rgba(247,244,234,0.28)' }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
              >
                <RefreshCw size={10} /> {cardFlipped ? 'Front' : 'Back'}
              </button>
            </div>
            <p className="leading-relaxed" style={{ color: 'rgba(247,244,234,0.92)' }}>
              {maiCompanionLine}
            </p>
          </div>

          {/* Live Enrollment Telemetry */}
          <div style={{ background: 'rgba(247,244,234,0.14)', border: '1px solid rgba(247,244,234,0.28)' }} className="rounded-2xl p-3.5 space-y-2 text-xs backdrop-blur-md">
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Lineage</span>
              <span className="font-semibold text-white text-right truncate max-w-[62%]">{previewSpeciesLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Starter Home</span>
              <span className="font-semibold text-right truncate max-w-[62%]" style={{ color: selectedResidence ? '#ffffff' : '#fef08a' }}>
                {selectedResidence ? selectedResidence.name : 'Pick in Station 5'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Biometrics</span>
              <span className="font-mono font-bold text-right" style={{ color: '#d6f7f6' }}>
                {[biometrics.fingerprintDone, biometrics.irisDone, biometrics.bodyDone, biometrics.voiceDone].filter(Boolean).length}/4 Scans
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'rgba(247,244,234,0.78)' }}>Phone Line</span>
              <span className="font-mono font-semibold text-white text-right">{comms.phoneNumber || 'Station 8'}</span>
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
