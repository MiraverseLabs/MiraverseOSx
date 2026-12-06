import { formatDutyReward, formatDelegationReward } from './WorkRewards';
import { getProfile as INSTITUTIONAL_REGISTRYProfile } from '../game-content/characters/collections/INSTITUTIONAL_REGISTRY';
import {
  Shield, Stethoscope, Landmark, BookOpen, Cpu, Building, Compass, Sparkles, Briefcase, GraduationCap,
  Users, Calendar, Clock, Award, AlertCircle, FileCheck, Coffee, Send, ChevronRight, Activity
} from 'lucide-react';
import type { WorkplaceStationId } from '../apps/JobWorkstationApp';

export interface InstitutionalTheme {
  id: WorkplaceStationId;
  name: string;
  fullName: string;
  shortOrg: string;
  tagline: string;
  focus: string;
  accentColor: string;
  secondaryColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  headerBg: string;
  headerBorder: string;
  cardBorder: string;
  icon: any;
  clearanceRequired: number;
  proceduralTier: "Tier 3: Multi-Stage Technical" | "Tier 2: Field Synthesis & Sampling" | "Tier 1: Agile Civic Dispatch";
  divisions: {
    id: string;
    name: string;
    head: string;
    description: string;
    staffCount: number;
  }[];
  supervisor: {
    id: string;
    name: string;
    title: string;
    department: string;
    avatar: string;
    personality: string;
    expectations: string;
    approvalRate: number;
  };
  coworkers: {
    id: string;
    name: string;
    title: string;
    division: string;
    avatar: string;
    status: 'Desk' | 'In Field' | 'In Meeting' | 'On Break';
    specialty: string;
    quote: string;
    trust: number;
    competence: number;
    familiarity: number;
    cooperation: number;
    conflictHistory: number;
  }[];
  routineDuties: {
    id: string;
    title: string;
    frequency: string;
    estUnits: number;
    description: string;
    rewardCredits: number;
    rewardXP: number;
    readonly rewardDesc: string;
  }[];
  externalApps: {
    id: string;
    title: string;
    description: string;
    appId: string;
  }[];
}

export const DIRECTORY_ONLY_INSTITUTIONS = [
  'armed-forces', 'royal-service', 'chivalric-service', 'professional-sports',
] as const satisfies readonly WorkplaceStationId[];

export const INSTITUTIONAL_REGISTRY: Record<WorkplaceStationId, InstitutionalTheme> = {
  dga: {
    id: 'dga',
    proceduralTier: 'Tier 3: Multi-Stage Technical',
    name: 'Dept. of Global Affairs',
    fullName: 'Meridion Department of Global Affairs (DGA)',
    shortOrg: 'DGA',
    tagline: 'Civil Security, External Intelligence & Resonance Containment',
    focus: 'Investigations, intelligence, government assignments',
    accentColor: '#1e3a5f',
    secondaryColor: '#475569',
    badgeBg: '#f1f5f9',
    badgeBorder: '#cbd5e1',
    badgeText: '#1e293b',
    headerBg: '#0f172a',
    headerBorder: '#334155',
    cardBorder: '#e2e8f0',
    icon: Shield,
    clearanceRequired: 2,
    divisions: [
      { id: 'shield', name: 'Shield Defense Division', head: 'Cmdr. Helena Reyes', description: 'Perimeter fortifications, tactical patrols, and public infrastructure protection.', staffCount: 42 },
      { id: 'eyes', name: 'Eyes Intelligence Bureau', head: 'Director Ronald Sterling', description: 'SIGINT intercept analysis, regional telemetry surveillance, and undercover inquiry.', staffCount: 28 },
      { id: 'blackout', name: 'Blackout Containment Unit', head: 'Amara Okafor', description: 'Deep-layer glitch suppression, PRISM quarantine, and PID anomaly containment.', staffCount: 16 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-dga"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-dga-1"),
      INSTITUTIONAL_REGISTRYProfile("cw-dga-2"),
      INSTITUTIONAL_REGISTRYProfile("cw-dga-3")
    ],
    routineDuties: [
      { id: 'rd-dga-1', title: 'Daily Carrier Telemetry Scan', frequency: 'Daily Shift', estUnits: 1, description: 'Sweep local microwave bands between 80.0 and 92.0 MHz for unauthorized packet bleeds.', rewardCredits: 25, rewardXP: 15, get rewardDesc() { return formatDutyReward(this); } },
      { id: 'rd-dga-2', title: 'Perimeter Seal Health Inspection', frequency: 'Twice Weekly', estUnits: 2, description: 'Verify SealLockCrypt integrity across Transit Junction gates 04 through 12.', rewardCredits: 40, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'process', title: 'Process Monitor', description: 'Shared PRISM diagnostics, evidence, containment and WorkNet reports.', appId: 'process' },
      { id: 'dgaos', title: 'DGAOS Enterprise Console', description: 'Investigative dockets, forensic logs, and departmental operations.', appId: 'dgaos' },
      { id: 'trace', title: 'TRACE Forensics', description: 'Deep packet inspection and acoustic waveform analysis.', appId: 'dgaos' },
      { id: 'vault', title: 'VAULT Records', description: 'Access classified evidence attachments and case filings.', appId: 'files' }
    ]
  },
  faithmed: {
    id: 'faithmed',
    proceduralTier: 'Tier 3: Multi-Stage Technical',
    name: 'Faith Medical Group',
    fullName: 'Faith Medical Clinical & Bio-Resonance Group',
    shortOrg: 'Faith Medical',
    tagline: 'Comprehensive Inpatient Care, Bio-Aura Diagnostics & Veil Research',
    focus: 'Healthcare, medical research, clinical administration',
    accentColor: '#0f766e',
    secondaryColor: '#115e59',
    badgeBg: '#f0fdfa',
    badgeBorder: '#ccfbf1',
    badgeText: '#134e4a',
    headerBg: '#134e4a',
    headerBorder: '#0d9488',
    cardBorder: '#ccfbf1',
    icon: Stethoscope,
    clearanceRequired: 1,
    divisions: [
      { id: 'triage', name: 'Clinical Intake & Urgent Care', head: 'Dr. Aris Thorne', description: 'Acute inpatient stabilization, thermal flux assessment, and vital sign calibration.', staffCount: 36 },
      { id: 'veil', name: 'Veil Exposure Research Laboratory', head: 'Chief Biochemist Katherine Mercer', description: 'Veilwilt desync therapeutics, aura harmonization, and clinical trials.', staffCount: 22 },
      { id: 'records', name: 'Health Informatics & Medical Records', head: 'Admin Soren Lind', description: 'Patient chart archival, prescription verification, and public health telemetry.', staffCount: 18 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-faithmed"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-fm-1"),
      INSTITUTIONAL_REGISTRYProfile("cw-fm-2")
    ],
    routineDuties: [
      { id: 'rd-fm-1', title: 'Ward VITALS Calibration Sweep', frequency: 'Daily Shift', estUnits: 1, description: 'Verify inpatient telemetry transducers in Rooms 101-115.', rewardCredits: 30, rewardXP: 15, get rewardDesc() { return formatDutyReward(this); } },
      { id: 'rd-fm-2', title: 'Bio-Compress Inventory Audit', frequency: 'Weekly', estUnits: 1, description: 'Inspect sterile packaging on cryo and thermal compress kits.', rewardCredits: 25, rewardXP: 10, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'vitals', title: 'VITALS Telemetry', description: 'Live biometric tracking, aura resonance, and health telemetry.', appId: 'vitals' },
      { id: 'docs', title: 'Document Studio', description: 'Clinical reports, discharge forms, and institutional certificates.', appId: 'documentStudio' }
    ]
  },
  finance: {
    id: 'finance',
    proceduralTier: 'Tier 3: Multi-Stage Technical',
    name: 'Oryn Dept. of Finance',
    fullName: 'Oryn Treasury & Municipal Revenue Administration',
    shortOrg: 'Treasury',
    tagline: 'Public Ledgers, Municipal Payroll, Taxation & Regional Grants',
    focus: 'Finance, banking, accounting, administration',
    accentColor: '#b45309',
    secondaryColor: '#78350f',
    badgeBg: '#fffbeb',
    badgeBorder: '#fef3c7',
    badgeText: '#78350f',
    headerBg: '#292524',
    headerBorder: '#d97706',
    cardBorder: '#fef3c7',
    icon: Landmark,
    clearanceRequired: 1,
    divisions: [
      { id: 'audit', name: 'Public Audit & Compliance Division', head: 'Chief Auditor Silas Oryn', description: 'Disbursement reconciliations, municipal ledger balances, and anti-fraud oversight.', staffCount: 30 },
      { id: 'payroll', name: 'Public Payroll & Civic Grants Bureau', head: 'Comptroller Elise Vance', description: 'Citizen stipends, institutional salary distribution, and student scholarship allocations.', staffCount: 24 },
      { id: 'vaults', name: 'Currency Vault & Asset Custody', head: 'Custodian Marcus Vale', description: 'Physical and cryptographic reserve verification, bit token issuance, and reserve audits.', staffCount: 14 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-finance"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-fin-1"),
      INSTITUTIONAL_REGISTRYProfile("cw-fin-2")
    ],
    routineDuties: [
      { id: 'rd-fin-1', title: 'Daily Roll 400 Series Reconciliation', frequency: 'Daily Shift', estUnits: 1, description: 'Reconcile municipal credit outlays against registered citizen receipts.', rewardCredits: 35, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } },
      { id: 'rd-fin-2', title: 'Scholarship Routing Verification', frequency: 'Twice Weekly', estUnits: 1, description: 'Validate that Cyberium Academy tuition subsidies match student enrollment rosters.', rewardCredits: 30, rewardXP: 15, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'finance', title: 'Finance Terminal', description: 'Ledgers, balances, currency rates, and account management.', appId: 'finance' },
      { id: 'docs', title: 'Document Studio', description: 'Disbursement rolls, payment certificates, and tax filings.', appId: 'documentStudio' }
    ]
  },
  archives: {
    id: 'archives',
    proceduralTier: 'Tier 2: Field Synthesis & Sampling',
    name: 'City Library & Royal Society',
    fullName: 'Royal Society Archival Research Node & Historical Conservatory',
    shortOrg: 'Royal Archives',
    tagline: 'Pre-Collapse Manuscripts, Sealed Codices & Cultural Preservation',
    focus: 'Historical research, manuscript restoration, academic preservation',
    accentColor: '#0369a1',
    secondaryColor: '#075985',
    badgeBg: '#f0f9ff',
    badgeBorder: '#e0f2fe',
    badgeText: '#0c4a6e',
    headerBg: '#0f172a',
    headerBorder: '#38bdf8',
    cardBorder: '#e0f2fe',
    icon: BookOpen,
    clearanceRequired: 2,
    divisions: [
      { id: 'restoration', name: 'Physical Restoration Lab', head: 'Isabelle Laurent', description: 'Low-field magnetic foil restoration, parchment stabilization, and ink chemical recovery.', staffCount: 19 },
      { id: 'catalog', name: 'Pre-Collapse Classification Office', head: 'Archivist Julian Thorne', description: 'Cartography, dynastic lineage charters, and council transcript indexing.', staffCount: 22 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-archives"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-arc-1")
    ],
    routineDuties: [
      { id: 'rd-arc-1', title: 'Degraded Foil Micro-Card Pass', frequency: 'Daily Shift', estUnits: 1, description: 'Perform low-field recovery on LN-series batches before cataloging.', rewardCredits: 30, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'lore', title: 'Lore Explorer', description: 'Read historical codices, chronicles, and geographical surveys.', appId: 'lore' }
    ]
  },
  engineer: {
    id: 'engineer',
    proceduralTier: 'Tier 3: Multi-Stage Technical',
    name: 'Tech Labs & Infrastructure',
    fullName: 'Meridion Systems Engineering Deck & Infrastructure Directorate',
    shortOrg: 'Systems Engineering',
    tagline: 'Transit Grid Telemetry, Hardware Diagnostics & Signal Filtration',
    focus: 'Diagnostics, inspection, repair, testing, maintenance',
    accentColor: '#1d4ed8',
    secondaryColor: '#1e40af',
    badgeBg: '#eff6ff',
    badgeBorder: '#dbeafe',
    badgeText: '#1e3a8a',
    headerBg: '#1e293b',
    headerBorder: '#60a5fa',
    cardBorder: '#dbeafe',
    icon: Cpu,
    clearanceRequired: 1,
    divisions: [
      { id: 'transit', name: 'Glassline Telemetry & Relay Deck', head: 'Darius Mensah', description: 'Terminal junctions, capacitor arrays, and civic communication buses.', staffCount: 34 },
      { id: 'firmware', name: 'Firmware Architecture & Firewall Labs', head: 'Mei Lin Zhao', description: 'Bus telemetry revisions, adaptive harmonic firewalls, and hardware flashing.', staffCount: 20 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-engineer"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-eng-1")
    ],
    routineDuties: [
      { id: 'rd-eng-1', title: 'Glassline Terminal Junction 12 Inspection', frequency: 'Daily Shift', estUnits: 2, description: 'Check relay C4 traces, verify packet loss is 0%, and ensure 5.0V output.', rewardCredits: 45, rewardXP: 25, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'process', title: 'Process Monitor', description: 'System performance, CPU/memory telemetry, and daemons.', appId: 'process' }
    ]
  },
  diplomat: {
    id: 'diplomat',
    proceduralTier: 'Tier 2: Field Synthesis & Sampling',
    name: 'Civic Administration & Council',
    fullName: 'High Council of Aureline Civic Administration',
    shortOrg: 'Civic Council',
    tagline: 'Inter-District Treaties, Public Petitions & Diplomatic Accord',
    focus: 'Administration, records, approvals, service coordination',
    accentColor: '#4338ca',
    secondaryColor: '#3730a3',
    badgeBg: '#eef2ff',
    badgeBorder: '#e0e7ff',
    badgeText: '#312e81',
    headerBg: '#1e1b4b',
    headerBorder: '#818cf8',
    cardBorder: '#e0e7ff',
    icon: Building,
    clearanceRequired: 2,
    divisions: [
      { id: 'treaties', name: 'Treaty Bureau & Resource Arbitration', head: 'Samira El-Amin', description: 'Inter-regional parity agreements, resource negotiations, and pact drafting.', staffCount: 22 },
      { id: 'civic', name: 'Citizen Petitions & Public Hearing Office', head: 'Ombudsman Gregory Bell', description: 'Zoning disputes, civil arbitration, and municipal ordinance public sessions.', staffCount: 18 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-diplomat"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-dip-1")
    ],
    routineDuties: [
      { id: 'rd-dip-1', title: 'Inter-District Dispatch Review', frequency: 'Daily Shift', estUnits: 1, description: 'Review public grievances and draft formal acknowledgement dispatches.', rewardCredits: 35, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'mail', title: 'AureMail', description: 'Official inter-agency correspondence and civic dispatches.', appId: 'mail' },
      { id: 'comms', title: 'Comms', description: 'Secure diplomatic conference channels and assembly pings.', appId: 'comms' }
    ]
  },
  warden: {
    id: 'warden',
    proceduralTier: 'Tier 2: Field Synthesis & Sampling',
    name: 'Arcadia Ecological Reserve',
    fullName: 'Arcadia Biosphere Post & Ecological Conservation Ward',
    shortOrg: 'Arcadia Reserve',
    tagline: 'Botanical Dome Assays, Flora Sampling & Soil Ionization Control',
    focus: 'Ecology, biological surveys, environmental remediation',
    accentColor: '#047857',
    secondaryColor: '#065f46',
    badgeBg: '#ecfdf5',
    badgeBorder: '#a7f3d0',
    badgeText: '#064e3b',
    headerBg: '#064e3b',
    headerBorder: '#34d399',
    cardBorder: '#a7f3d0',
    icon: Compass,
    clearanceRequired: 1,
    divisions: [
      { id: 'soil', name: 'Sub-Surface Soil & Hydrology Lab', head: 'Warden Corin Mercer', description: 'Veil ionization mapping, aquifer testing, and chelator dispersal.', staffCount: 17 },
      { id: 'canopy', name: 'Botanical Dome & Canopy Canopy Post', head: 'Ecologist Mara Finch', description: 'Crystalline flora preservation, pollen assays, and biosphere equilibrium.', staffCount: 15 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-warden"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-war-1")
    ],
    routineDuties: [
      { id: 'rd-war-1', title: 'Perimeter C14 Biosphere Assay', frequency: 'Daily Shift', estUnits: 2, description: 'Collect soil, water, and flora specimens to monitor spectral ionization.', rewardCredits: 40, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'field', title: 'Field Operations', description: 'Geographical maps, environmental telemetry, and field logs.', appId: 'fieldOperations' }
    ]
  },
  artist: {
    id: 'artist',
    proceduralTier: 'Tier 2: Field Synthesis & Sampling',
    name: 'Media & Performance Guild',
    fullName: 'The Velvet Cultural Studio & Media Guild',
    shortOrg: 'Velvet Cultural Studio',
    tagline: 'Holographic Arts, Civic Broadcasts, Soundscapes & Cultural Expression',
    focus: 'Arts, media, holographic production, performance',
    accentColor: '#be185d',
    secondaryColor: '#9d174d',
    badgeBg: '#fdf2f8',
    badgeBorder: '#fbcfe8',
    badgeText: '#831843',
    headerBg: '#4c0519',
    headerBorder: '#f472b6',
    cardBorder: '#fbcfe8',
    icon: Sparkles,
    clearanceRequired: 1,
    divisions: [
      { id: 'holo', name: 'Holographic Studio & Visual Stage', head: 'Artistic Director Vivienne Rose', description: 'Resonance lighting, gallery exhibitions, and architectural holos.', staffCount: 20 },
      { id: 'broadcast', name: 'Aureline Civic Broadcast Bureau', head: 'Producer Leo Sterling', description: 'Audio dramatizations, public announcements, and musical recordings.', staffCount: 16 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-artist"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-art-1")
    ],
    routineDuties: [
      { id: 'rd-art-1', title: 'Daily Civic Broadcast Soundcheck', frequency: 'Daily Shift', estUnits: 1, description: 'Calibrate harmonic equalization on the public broadcast array.', rewardCredits: 30, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'creativeStudio', title: 'Creative Studio', description: 'Visual templates, photography, posters, and brand campaigns.', appId: 'creativeStudio' },
      { id: 'maispace', title: 'MAI.SPACE', description: 'Social network, music publishing, and community blog.', appId: 'maispace' }
    ]
  },
  press: {
    id: 'press',
    proceduralTier: 'Tier 2: Field Synthesis & Sampling',
    name: 'Meridian & Rosemont Press',
    fullName: 'Meridian Press House & Rosemont Periodical Syndicate',
    shortOrg: 'Meridian Press',
    tagline: 'Daily Broadsheet Reporting, Society Periodicals & Public Communications',
    focus: 'Journalism, editorial publishing, interviews, copy verification, public relations',
    accentColor: '#506F8A',
    secondaryColor: '#48293D',
    badgeBg: '#F7F9FC',
    badgeBorder: '#9EA7B3',
    badgeText: '#141214',
    headerBg: '#141214',
    headerBorder: '#C6AE73',
    cardBorder: '#CBD5E1',
    icon: BookOpen,
    clearanceRequired: 1,
    divisions: [
      { id: 'meridian-newsroom', name: 'The Meridian Ten-Desk Newsroom', head: 'Managing Editor Clara Sterling', description: 'Daily inter-realm news, economy, science, environment, and civic verification at 18 Meridian Quay.', staffCount: 32 },
      { id: 'social-register-salon', name: 'The Social Register Editorial Salon', head: 'Editor-at-Large Lady Celestine Vane', description: 'Monthly collectible issues, court chronicle, architecture, style, and cultural interviews at 7 Rosemont Terrace.', staffCount: 18 },
      { id: 'public-letters', name: 'Institutional PR & Public Notices Desk', head: 'Press Liaison Henrik Lind', description: 'Official press releases, campaign coordination, and Orynvell Public Records filings.', staffCount: 12 }
    ],
    supervisor: {
      id: 'sup-press',
      name: 'Clara Sterling',
      title: 'Executive Managing Editor',
      department: 'Meridian Press House',
      avatar: '📰',
      personality: 'Incisive, fair-minded, allergic to unverified rumor and purple prose.',
      expectations: 'Check every realm attribution twice, respect citizen privacy boundaries, and never miss print lock.',
      approvalRate: 84
    },
    coworkers: [
      {
        id: 'cw-prs-1',
        name: 'Julian Sterling',
        title: 'Senior Interview & Feature Editor',
        division: 'The Social Register Editorial Salon',
        avatar: '✒️',
        status: 'Desk',
        specialty: 'Long-form cultural interviews and Rosemont issue curation',
        quote: 'Let the subject finish their thought—the real sentence always arrives after the pause.',
        trust: 62,
        competence: 88,
        familiarity: 54,
        cooperation: 78,
        conflictHistory: 4
      },
      {
        id: 'cw-prs-2',
        name: 'Nadia Solis',
        title: 'Wire & Standards Copy Editor',
        division: 'The Meridian Ten-Desk Newsroom',
        avatar: '🔍',
        status: 'In Meeting',
        specialty: 'Inter-realm telemetry verification and headline precision',
        quote: 'If we cannot cite a public source for it, it stays in the notebook until we can.',
        trust: 58,
        competence: 91,
        familiarity: 48,
        cooperation: 80,
        conflictHistory: 2
      }
    ],
    routineDuties: [
      { id: 'rd-prs-1', title: 'Morning Eight-Realm Wire & Stylebook Pass', frequency: 'Daily Shift', estUnits: 1, description: 'Verify realm capitals, lunar dates, and source attributions across incoming desk dispatches.', rewardCredits: 35, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } },
      { id: 'rd-prs-2', title: 'Rosemont Proof & Plate Caption Audit', frequency: 'Twice Weekly', estUnits: 1, description: 'Cross-check photographer provenance credits and department headers before issue lock.', rewardCredits: 30, rewardXP: 18, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'creativeStudio', title: 'Creative Studio', description: 'Assemble articles, covers, social promos, and collectible issues.', appId: 'creativeStudio' },
      { id: 'browser', title: 'VerseNet Publications', description: 'Read meridian.mer and socialregister.mer live editions.', appId: 'browser' },
      { id: 'docs', title: 'Document Studio', description: 'Draft .docx press releases and .pdf proofs for Fylo.', appId: 'documentStudio' }
    ]
  },
  questnotice: {
    id: 'questnotice',
    proceduralTier: 'Tier 1: Agile Civic Dispatch',
    name: 'Meridion Public Commissions',
    fullName: 'Meridion Public Commissions & Field Exchange',
    shortOrg: 'Field Exchange',
    tagline: 'Neighborhood Odd Jobs, Deliveries, Quick Errands & Civic Aid',
    focus: 'Civic notices, neighborhood assistance, rapid assignments',
    accentColor: '#d97706',
    secondaryColor: '#b45309',
    badgeBg: '#fffbeb',
    badgeBorder: '#fde68a',
    badgeText: '#92400e',
    headerBg: '#451a03',
    headerBorder: '#fbbf24',
    cardBorder: '#fde68a',
    icon: Briefcase,
    clearanceRequired: 0,
    divisions: [
      { id: 'errands', name: 'Neighborhood Dispatch Desk', head: 'Coordinator Talia Moss', description: 'Community deliveries, shop deliveries, and domestic assistance.', staffCount: 12 },
      { id: 'urgent', name: 'Civic Rapid Response Office', head: 'Mateo Rivera', description: 'Lost item recovery, street lighting notices, and pet wellness requests.', staffCount: 10 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-questnotice"),
    coworkers: [
      INSTITUTIONAL_REGISTRYProfile("cw-qn-1")
    ],
    routineDuties: [
      { id: 'rd-qn-1', title: 'Morning District Notice Sorting', frequency: 'Daily Shift', estUnits: 1, description: 'Review public bulletin postings and remove expired neighborhood notices.', rewardCredits: 20, rewardXP: 10, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'browser', title: 'VerseNet // Services', description: 'Public services and community trade boards.', appId: 'browser' }
    ]
  },
  'armed-forces': {
    id: 'armed-forces',
    proceduralTier: 'Tier 3: Multi-Stage Technical',
    name: 'Armed Forces Command',
    fullName: 'Meridion Armed Forces Command (Independent Defense Services)',
    shortOrg: 'Armed Forces',
    tagline: 'Army, Naval, Air, Cyber & Cross-Service Defense Operations',
    focus: 'Military logistics, defense readiness, tactical operations',
    accentColor: '#334155',
    secondaryColor: '#1e293b',
    badgeBg: '#f1f5f9',
    badgeBorder: '#cbd5e1',
    badgeText: '#0f172a',
    headerBg: '#0f172a',
    headerBorder: '#475569',
    cardBorder: '#cbd5e1',
    icon: Shield,
    clearanceRequired: 2,
    divisions: [
      { id: 'army', name: 'Army Service Branch', head: 'Command Directorate', description: 'Ground defense, territorial security, and disaster mobilization.', staffCount: 48 },
      { id: 'naval', name: 'Naval Service Branch', head: 'Maritime Command', description: 'Coastal patrol, Angel Bay maritime defense, and sealane security.', staffCount: 32 },
      { id: 'air', name: 'Air Service Branch', head: 'Aerospace Directorate', description: 'Airspace defense, rapid transport, and high-altitude relay.', staffCount: 28 },
      { id: 'cyber', name: 'Military Cyber Service', head: 'Signals Command', description: 'Defensive network integrity and cryptographic communications.', staffCount: 24 },
      { id: 'support', name: 'Cross-Service Military Support', head: 'Logistics Command', description: 'Supply chains, engineering corps, and medical logistics.', staffCount: 30 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-dga"),
    coworkers: [],
    routineDuties: [
      { id: 'rd-af-1', title: 'Readiness & Logistics Roll Check', frequency: 'Daily Shift', estUnits: 1, description: 'Verify cross-service supply manifests and regional garrison readiness status.', rewardCredits: 35, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'dgaos', title: 'Joint Defense Coordination', description: 'Coordinate shared operational briefs with Joint Defense Command.', appId: 'dgaos' }
    ]
  },
  'royal-service': {
    id: 'royal-service',
    proceduralTier: 'Tier 2: Field Synthesis & Sampling',
    name: 'Royal Household & Protocol',
    fullName: 'Royal Household Service & Sovereign Protocol Administration',
    shortOrg: 'Royal Household',
    tagline: 'Court Administration, Diplomatic Protocol & Sovereign Stewardship',
    focus: 'Royal household administration, state protocol, sovereign correspondence',
    accentColor: '#7c3aed',
    secondaryColor: '#5b21b6',
    badgeBg: '#f5f3ff',
    badgeBorder: '#ddd6fe',
    badgeText: '#4c1d95',
    headerBg: '#2e1065',
    headerBorder: '#8b5cf6',
    cardBorder: '#ddd6fe',
    icon: Landmark,
    clearanceRequired: 2,
    divisions: [
      { id: 'stewardship', name: 'Crown Household Stewardship', head: 'Office of the High Steward', description: 'Estate management, ceremonial scheduling, and realm hospitality.', staffCount: 24 },
      { id: 'protocol', name: 'State Ceremonial & Protocol Desk', head: 'Chancery of Ceremonies', description: 'Inter-realm royal audiences, Regent Hall liaison, and formal charters.', staffCount: 18 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-diplomat"),
    coworkers: [],
    routineDuties: [
      { id: 'rd-rs-1', title: 'Audience & Protocol Docket Review', frequency: 'Daily Shift', estUnits: 1, description: 'Verify inter-realm envoy credentials and ceremonial schedule clearances.', rewardCredits: 35, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'docs', title: 'Document Studio', description: 'Draft official household dispatches and ceremonial briefs.', appId: 'documentStudio' }
    ]
  },
  'chivalric-service': {
    id: 'chivalric-service',
    proceduralTier: 'Tier 3: Multi-Stage Technical',
    name: 'Royal Guards & Chivalric Orders',
    fullName: 'Sovereign Royal Guards & Meridion Knightly Orders',
    shortOrg: 'Chivalric Service',
    tagline: 'Sovereign Guard Duty, Honor Protection & Knightly Orders',
    focus: 'Sovereign protection, chivalric service, Regent Hall honor guard',
    accentColor: '#991b1b',
    secondaryColor: '#7f1d1d',
    badgeBg: '#fef2f2',
    badgeBorder: '#fecaca',
    badgeText: '#7f1d1d',
    headerBg: '#450a0a',
    headerBorder: '#dc2626',
    cardBorder: '#fecaca',
    icon: Award,
    clearanceRequired: 2,
    divisions: [
      { id: 'royal-guard', name: 'Sovereign Royal Guard', head: 'Lord Commander of the Guard', description: 'Independent sovereign protection for the Crown and eight royal houses.', staffCount: 36 },
      { id: 'knightly-orders', name: 'Meridion Knightly Orders', head: 'Valiant Chapter', description: 'Chivalric service, ceremonial honor guard, and realm defense liaison.', staffCount: 28 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-dga"),
    coworkers: [],
    routineDuties: [
      { id: 'rd-ch-1', title: 'Sovereign Escort & Vigil Briefing', frequency: 'Daily Shift', estUnits: 1, description: 'Review ceremonial escort routes and Regent Hall / Aureline watch rotations.', rewardCredits: 35, rewardXP: 20, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'dgaos', title: 'Royal Liaison Desk', description: 'Coordinate ceremonial and defense liaison with Joint Defense Command.', appId: 'dgaos' }
    ]
  },
  'professional-sports': {
    id: 'professional-sports',
    proceduralTier: 'Tier 2: Field Synthesis & Sampling',
    name: 'Meridion Athletics & Leagues',
    fullName: 'Meridion Professional Sports & Realm Athletic Directorate',
    shortOrg: 'Pro Sports',
    tagline: 'Game of the 8 (8GAME), Realm Leagues & Athletic Conditioning',
    focus: 'Professional athletics, competition scheduling, sports operations',
    accentColor: '#059669',
    secondaryColor: '#047857',
    badgeBg: '#ecfdf5',
    badgeBorder: '#a7f3d0',
    badgeText: '#065f46',
    headerBg: '#064e3b',
    headerBorder: '#10b981',
    cardBorder: '#a7f3d0',
    icon: Activity,
    clearanceRequired: 0,
    divisions: [
      { id: 'leagues', name: 'Realm League Operations', head: 'Meridion Sports Council', description: 'Tournament scheduling, regional qualifying matches, and official standings.', staffCount: 22 },
      { id: '8game', name: 'Game of the 8 (8GAME) Organizing Committee', head: 'Eight-Realm Athletics Board', description: 'Quadrennial pan-Meridion athletic competition coordination.', staffCount: 16 }
    ],
    supervisor: INSTITUTIONAL_REGISTRYProfile("sup-artist"),
    coworkers: [],
    routineDuties: [
      { id: 'rd-sp-1', title: 'League Fixture & Conditioning Log', frequency: 'Daily Shift', estUnits: 1, description: 'Log match readiness, venue preparation, and athletic recovery metrics.', rewardCredits: 30, rewardXP: 18, get rewardDesc() { return formatDutyReward(this); } }
    ],
    externalApps: [
      { id: 'browser', title: 'VerseNet Sports', description: 'Inspect league fixtures and Game of the 8 standings.', appId: 'browser' }
    ]
  }
};

export interface DynamicWorkplaceEvent {
  id: string;
  stationId: WorkplaceStationId;
  title: string;
  category: 'Staffing Shortage' | 'Telemetry Anomaly' | 'Citizen Surge' | 'Urgent Maintenance';
  severity: 'Moderate' | 'High' | 'Routine';
  description: string;
  actionLabel: string;
  staminaCost: number;
  rewardCredits: number;
  rewardXP: number;
  impactSummary: string;
  consequencesIfIgnored: string;
}

export const CANONICAL_DYNAMIC_EVENTS: DynamicWorkplaceEvent[] = [
  {
    id: 'dyn-dga-01',
    stationId: 'dga',
    title: 'Surge Coverage: Relay 88A Micro-Spike',
    category: 'Telemetry Anomaly',
    severity: 'High',
    description: 'Investigator Mireille is testifying at the Assembly. Eyes Bureau needs an authorized officer to monitor microwave burst packets on 88.2 MHz.',
    actionLabel: 'Cover Monitoring Post (10 min)',
    staminaCost: 5,
    rewardCredits: 40,
    rewardXP: 25,
    impactSummary: 'Deepens cooperation with Eyes Bureau; locks down suspicious carrier packet leaks.',
    consequencesIfIgnored: 'Unmonitored carrier leak could delay case file cross-referencing.'
  },
  {
    id: 'dyn-fm-01',
    stationId: 'faithmed',
    title: 'Emergency Inpatient Intake Surge',
    category: 'Citizen Surge',
    severity: 'High',
    description: 'Three high-load synthesis workers arrived exhibiting acute thermal flux (39.0°C+). Dr. Thorne requests intake prep and VITALS sensor attachment.',
    actionLabel: 'Assist Inpatient Triage (10 min)',
    staminaCost: 6,
    rewardCredits: 50,
    rewardXP: 30,
    impactSummary: 'Increases Faith Medical trust; provides immediate relief to overwhelmed ward staff.',
    consequencesIfIgnored: 'Longer patient wait times and slight dip in department satisfaction rating.'
  },
  {
    id: 'dyn-fin-01',
    stationId: 'finance',
    title: 'Disbursement Roll 402 Balancing Discrepancy',
    category: 'Staffing Shortage',
    severity: 'Moderate',
    description: 'An unexpected 2,400 credit variance surfaced in the civic housing repair ledger. Chief Auditor Silas needs an urgent dual-signature reconciliation pass.',
    actionLabel: 'Reconcile Roll 402 Ledger (8 min)',
    staminaCost: 5,
    rewardCredits: 45,
    rewardXP: 25,
    impactSummary: 'Maintains 100% audit integrity; strengthens Silas’s evaluation of your precision.',
    consequencesIfIgnored: 'End-of-cycle payroll queue may require temporary administrative hold.'
  },
  {
    id: 'dyn-eng-01',
    stationId: 'engineer',
    title: 'Glassline Terminal 14 Grounding Alarm',
    category: 'Urgent Maintenance',
    severity: 'High',
    description: 'Telemetry alerts show intermittent ground faulting along Glassline Terminal 14. Senior Systems Engineer Darius Mensah needs an emergency lockout and continuity check.',
    actionLabel: 'Perform Continuity Check (12 min)',
    staminaCost: 7,
    rewardCredits: 55,
    rewardXP: 30,
    impactSummary: 'Prevents transit system interruption; earns commendation from Infrastructure Directorate.',
    consequencesIfIgnored: 'Transit line speed reductions during evening rush cycle.'
  }
];

export interface ScheduledShiftItem {
  id: string;
  assignmentId: string;
  cycleOffset: number;
  segmentIndex: number;
  day: string;
  timeSlot: string;
  institutionId: WorkplaceStationId;
  institutionName: string;
  dutyTitle: string;
  location: string;
  isMandatory: boolean;
  status: 'Scheduled' | 'Completed' | 'Leave Approved' | 'Pending';
}

export const INITIAL_SCHEDULE_ITEMS: ScheduledShiftItem[] = [
  {
    id: 'sch-01', assignmentId: 'ms-spec-02', cycleOffset: 0, segmentIndex: 0,
    day: 'Today (Cycle Active)',
    timeSlot: '09:00 - 12:00',
    institutionId: 'dga',
    institutionName: 'Department of Global Affairs',
    dutyTitle: 'Tactical Console Briefing & SIGINT Sweep',
    location: 'DGA Building, Floor 4, Suite 402',
    isMandatory: true,
    status: 'Scheduled'
  },
  {
    id: 'sch-02', assignmentId: 'ms-shift-01', cycleOffset: 0, segmentIndex: 1,
    day: 'Today (Cycle Active)',
    timeSlot: '13:30 - 16:30',
    institutionId: 'faithmed',
    institutionName: 'Faith Medical Group',
    dutyTitle: 'Ward Patient Telemetry & Chart Maintenance',
    location: 'Faith Sanctuary Hospital, Ward B',
    isMandatory: false,
    status: 'Scheduled'
  },
  {
    id: 'sch-03', assignmentId: 'ms-shift-03', cycleOffset: 1, segmentIndex: 0,
    day: 'Tomorrow',
    timeSlot: '10:00 - 11:30',
    institutionId: 'finance',
    institutionName: 'Oryn Dept. of Finance',
    dutyTitle: 'Audit Committee Disbursement Sync',
    location: 'Treasury Chambers, Conference Room 2',
    isMandatory: true,
    status: 'Scheduled'
  },
  {
    id: 'sch-04', assignmentId: 'ms-shift-04', cycleOffset: 3, segmentIndex: 1,
    day: 'Cycle Day 4',
    timeSlot: '14:00 - 17:00',
    institutionId: 'engineer',
    institutionName: 'Systems Engineering Deck',
    dutyTitle: 'Relay Maintenance & Power Lockout Testing',
    location: 'Glassline Terminal Junction 12',
    isMandatory: false,
    status: 'Scheduled'
  }
];


export interface DelegationTask {
  id: string;
  stationId: WorkplaceStationId;
  title: string;
  requiredRole: string;
  estUnits: number;
  description: string;
  rewardCredits: number;
  rewardMerit: number;
  readonly rewardDesc: string;
  minCompetence: number;
}

export interface SubordinateLeaveRequest {
  id: string;
  subordinateName: string;
  subordinateId: string;
  stationId: WorkplaceStationId;
  shiftDuty: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Denied';
}

export const INITIAL_DELEGATION_TASKS: DelegationTask[] = [
  {
    id: 'dt-dga-01',
    stationId: 'dga',
    title: 'Archive Carrier Packet Log Audit',
    requiredRole: 'Senior Field Analyst',
    estUnits: 2,
    description: 'Cross-reference 88.2 MHz packet traces against unregistered Netrunner mac-addresses.',
    rewardCredits: 20, rewardMerit: 35, get rewardDesc() { return formatDelegationReward(this); },
    minCompetence: 75
  },
  {
    id: 'dt-dga-02',
    stationId: 'dga',
    title: 'Perimeter Barrier Seal Diagnostics',
    requiredRole: 'Tactical Dispatch Coordinator',
    estUnits: 1,
    description: 'Perform routine cryptographic handshake verification at Gate 07.',
    rewardCredits: 15, rewardMerit: 25, get rewardDesc() { return formatDelegationReward(this); },
    minCompetence: 70
  },
  {
    id: 'dt-fm-01',
    stationId: 'faithmed',
    title: 'Ward Inpatient Triage Log Review',
    requiredRole: 'Resident Bio-Aura Clinician',
    estUnits: 1,
    description: 'Audit 15 inpatient charts for thermal flux calibration and symptom clearance.',
    rewardCredits: 20, rewardMerit: 30, get rewardDesc() { return formatDelegationReward(this); },
    minCompetence: 80
  },
  {
    id: 'dt-fin-01',
    stationId: 'finance',
    title: 'Regional Grant Roll Balancing',
    requiredRole: 'Senior Ledger Analyst',
    estUnits: 2,
    description: 'Reconcile scholarship stipends disbursed to Cyberium Academy against student rosters.',
    rewardCredits: 25, rewardMerit: 40, get rewardDesc() { return formatDelegationReward(this); },
    minCompetence: 80
  },
  {
    id: 'dt-eng-01',
    stationId: 'engineer',
    title: 'Glassline Terminal 12 Firmware Flashing',
    requiredRole: 'Lead Relay Diagnostics Specialist',
    estUnits: 2,
    description: 'Deploy Bus Telemetry v2.4 patch image to secondary junction nodes.',
    rewardCredits: 25, rewardMerit: 45, get rewardDesc() { return formatDelegationReward(this); },
    minCompetence: 85
  }
];

export const INITIAL_SUBORDINATE_LEAVES: SubordinateLeaveRequest[] = [
  {
    id: 'sub-lv-01',
    subordinateName: 'Amara Okafor',
    subordinateId: 'cw-dga-1',
    stationId: 'dga',
    shiftDuty: 'Evening SIGINT Carrier Sweep',
    reason: 'Field acoustic calibration at Seraphima Tower',
    status: 'Pending'
  },
  {
    id: 'sub-lv-02',
    subordinateName: 'Soren Lind',
    subordinateId: 'cw-fm-2',
    stationId: 'faithmed',
    shiftDuty: 'Afternoon Intake Desk Coverage',
    reason: 'Bio-resonance recovery following high-load synthesis intake',
    status: 'Pending'
  },
  {
    id: 'sub-lv-03',
    subordinateName: 'Tobias Gale',
    subordinateId: 'cw-fin-2',
    stationId: 'finance',
    shiftDuty: 'Disbursement Roll Verification',
    reason: 'Annual civic audit testimony before Council',
    status: 'Pending'
  }
];
