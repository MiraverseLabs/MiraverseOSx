import type { InstitutionId } from './Academics';

export interface CanonicalCollege {
  id: string;
  institution: InstitutionId;
  name: string;
  motto: string;
  schools: string[];
  focus: string;
}

export interface RegentPathway {
  id: string;
  collegeId: string;
  title: string;
  degree: string;
  laureate: string;
  exclusiveEmpressTrack?: boolean;
  requiresAristocraticConsent?: boolean;
  note?: string;
}

export interface EntranceQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TuitionOption {
  id: string;
  label: string;
  netCostCredits: number;
  summary: string;
}

export interface HousingOption {
  id: string;
  label: string;
  district: string;
  termFeeCredits: number;
  summary: string;
}

export interface CourseTimeSlot {
  days: ('Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri')[];
  startHour: number;
  endHour: number;
  room: string;
}

export const MAX_CREDITS_PER_TERM = 18;

export const CANONICAL_COLLEGES: Record<InstitutionId, CanonicalCollege[]> = {
  cyberium: [
    {
      id: 'cy-astral-nexus',
      institution: 'cyberium',
      name: 'Astral Nexus Collegium',
      motto: 'The Creed of the Unbound',
      schools: ['Cybersorcery & Realmcraft', 'Virtual Thaumaturgy'],
      focus: 'Cyberspace ecosystems, virtual construction, perceptual interfaces, and World Merging.',
    },
    {
      id: 'cy-mechanis-arcana',
      institution: 'cyberium',
      name: 'Mechanis Arcana',
      motto: 'The Creed of the Artificers',
      schools: ['Technomancy & Arcane Conduction', 'Aethercraft & Arcane Engineering', 'Automata & Synthetic Sentience'],
      focus: 'Enchanted machinery, arcane instruments, robotics, and synthetic cognition.',
    },
    {
      id: 'cy-cryptalis-athenaeum',
      institution: 'cyberium',
      name: 'Cryptalis Athenaeum',
      motto: 'The Creed of the Veiled Truth',
      schools: ['Datamancy & Cryptic Arts', 'Technomantic Forensics & Tracecraft'],
      focus: 'Information spellcraft, secure vaults, system trace reconstruction, and forensic testimony.',
    },
  ],
  dawn: [
    {
      id: 'du-sterling',
      institution: 'dawn',
      name: 'Sterling College of Law',
      motto: 'Let Reason Guide Justice.',
      schools: ['Advocacy & Legal Practice', 'Jurisprudence & Judicial Studies', 'Civic & Constitutional Law'],
      focus: 'Statutory reasoning, moot courts, mediation, judicial ethics, and legislative analysis.',
    },
    {
      id: 'du-bellmont',
      institution: 'dawn',
      name: 'Bellmont College of Medicine & Health',
      motto: 'With Knowledge, We Care.',
      schools: ['Medicine', 'Nursing & Clinical Practice', 'Public & Community Health'],
      focus: 'Clinical science, diagnostics, emergency care, and supervised teaching-hospital rotations.',
    },
    {
      id: 'du-kingswell',
      institution: 'dawn',
      name: 'Kingswell College of Justice & Public Service',
      motto: 'To Protect with Honor.',
      schools: ['Law Enforcement', 'Criminal Investigation', 'Public Safety & Administration'],
      focus: 'Incident command, forensics, interviewing, and community protection.',
    },
    {
      id: 'du-ashford',
      institution: 'dawn',
      name: 'Ashford College of Natural & Elemental Sciences',
      motto: 'Through Balance, Understanding.',
      schools: ['Elemental Studies', 'Resonance & Behavioral Sciences', 'Applied Natural Sciences'],
      focus: 'Elemental systems, magical regulation, Power Resonopation, and environmental research.',
    },
  ],
  regent: [
    {
      id: 'rhu-crown-hall',
      institution: 'regent',
      name: 'Crown Hall College of Sovereignty',
      motto: 'Eight Realms, One Duty.',
      schools: ['Dynastic Leadership', 'Succession & Royal Institutions'],
      focus: 'Inter-realm constitutional stewardship, succession custom, and sovereign governance.',
    },
    {
      id: 'rhu-statecraft',
      institution: 'regent',
      name: 'Regent College of Statecraft',
      motto: 'Counsel in Concord.',
      schools: ['Diplomacy & Inter-Realm Relations', 'Royal Counsel & Administration'],
      focus: 'Treaty drafting, policy analysis, negotiation, and cabinet counsel.',
    },
    {
      id: 'rhu-valiant',
      institution: 'regent',
      name: 'Valiant College of Chivalry',
      motto: 'Vigilance, Honor, Shield.',
      schools: ['Knightly Orders', 'Royal Protection & Guard Service'],
      focus: 'Swordsmanship, fencing, archery, staff combat, protective tactics, and defensive magic.',
    },
    {
      id: 'rhu-windsor',
      institution: 'regent',
      name: 'Windsor Court College of Nobility',
      motto: 'Grace in Stewardship.',
      schools: ['Noble Stewardship', 'Court Service & Household Affairs'],
      focus: 'Regional estate governance, ceremonial protocol, and formal court-service appointments.',
    },
  ],
};

export const REGENT_PATHWAYS: RegentPathway[] = [
  {
    id: 'rhu-path-empress',
    collegeId: 'rhu-crown-hall',
    title: 'Empress (Imperial Sovereignty)',
    degree: 'Imperial Sovereignty',
    laureate: 'Imperial Laureate',
    exclusiveEmpressTrack: true,
    note: 'Reserved solely for the officially designated Empress-in-Training or reigning Empress.',
  },
  { id: 'rhu-path-queen', collegeId: 'rhu-crown-hall', title: 'Queen', degree: 'Queenship', laureate: 'Queen Laureate' },
  { id: 'rhu-path-king', collegeId: 'rhu-crown-hall', title: 'King', degree: 'Kingship', laureate: 'King Laureate' },
  { id: 'rhu-path-princess', collegeId: 'rhu-crown-hall', title: 'Princess', degree: 'Princesshood', laureate: 'Princess Laureate' },
  { id: 'rhu-path-prince', collegeId: 'rhu-crown-hall', title: 'Prince', degree: 'Princehood', laureate: 'Prince Laureate' },
  { id: 'rhu-path-adviser', collegeId: 'rhu-statecraft', title: 'Royal Adviser', degree: 'Royal Counsel', laureate: 'Crown Counselor Laureate' },
  { id: 'rhu-path-knight', collegeId: 'rhu-valiant', title: 'Knight', degree: 'Chivalric Service', laureate: 'Knight Laureate' },
  { id: 'rhu-path-guard', collegeId: 'rhu-valiant', title: 'Royal Guard', degree: 'Royal Protection', laureate: 'Crown Guardian Laureate' },
  { id: 'rhu-path-duchess', collegeId: 'rhu-windsor', title: 'Duchess', degree: 'Duchesshood', laureate: 'Duchess Laureate' },
  { id: 'rhu-path-duke', collegeId: 'rhu-windsor', title: 'Duke', degree: 'Dukedom', laureate: 'Duke Laureate' },
  {
    id: 'rhu-path-lady',
    collegeId: 'rhu-windsor',
    title: 'Lady-in-Waiting',
    degree: 'Courtly Service',
    laureate: 'Lady of the Court Laureate',
    requiresAristocraticConsent: true,
    note: 'Upper-aristocratic+ consent-based court appointment pathway with formal contracts and exit rights.',
  },
];

export const ENTRANCE_EXAMS: Record<InstitutionId, EntranceQuestion[]> = {
  dawn: [], // Open collegiate merit admission — no entrance exam required
  cyberium: [
    {
      id: 'cy-q1',
      prompt: 'Before executing a high-gain SpellForge module on a shared municipal relay, what is the first mandatory safety step?',
      options: [
        'Run it directly in production to observe live latency',
        'Verify independent safety interlocks and test inside a bounded simulation sandbox',
        'Disable logging so aura draw stays lower',
      ],
      correctIndex: 1,
      explanation: 'Cyberium laboratory standards always verify interlocks and run bounded simulations first.',
    },
    {
      id: 'cy-q2',
      prompt: 'During a Cryptalis Athenaeum forensic trace, you discover a tampered packet log. What must be preserved?',
      options: [
        'Only your final summary note',
        'The original unaltered payload, chain-of-custody timestamp, and authorization scope',
        'A manually edited clean copy of the log',
      ],
      correctIndex: 1,
      explanation: 'Forensic integrity requires preserving the original payload and verifiable chain of custody.',
    },
    {
      id: 'cy-q3',
      prompt: 'In Astral Nexus virtual-realm engineering, why are physical and virtual environments taught together?',
      options: [
        'Because magical energy integration, interfaces, and human safety span both physical hardware and virtual space',
        'Because Cyberium has no physical laboratories',
        'Purely for ceremonial tradition',
      ],
      correctIndex: 0,
      explanation: 'Digital magic and arcane engineering operate across both physical labs and persistent virtual realms.',
    },
  ],
  regent: [
    {
      id: 'rhu-q1',
      prompt: 'Regent Hall serves all eight realms of Meridion. What is the foundational duty of a Regent Hall scholar?',
      options: [
        'Prioritize their home realm over inter-realm charters',
        'Uphold accountable stewardship, charter law, and neutral concord across all eight realms',
        'Replace the Royal Council with university administrators',
      ],
      correctIndex: 1,
      explanation: 'Regent Hall’s motto is “Eight Realms, One Duty” — neutral inter-realm stewardship.',
    },
    {
      id: 'rhu-q2',
      prompt: 'During a diplomatic or protective crisis, what principle governs both Royal Counsel and Valiant College officers?',
      options: [
        'Proportionality, verified evidence, confidentiality, and ethical duty of office',
        'Immediate unilateral escalation without briefing',
        'Deferring all decisions to informal rumor',
      ],
      correctIndex: 0,
      explanation: 'Ethics of Office, proportionality, and verified briefing anchor all Regent Hall pathways.',
    },
    {
      id: 'rhu-q3',
      prompt: 'Regarding Regent Hall’s Imperial Sovereignty Track, which statement reflects locked canon?',
      options: [
        'Earning the degree automatically grants sovereign authority',
        'Early coronation replaces all required coursework',
        'It is reserved solely for the designated Empress-in-Training or reigning Empress, and coursework remains mandatory',
      ],
      correctIndex: 2,
      explanation: 'Neither coronation nor degree substitutes for the other; the track is exclusive to the Empress-in-Training or reigning Empress.',
    },
  ],
};

export const TUITION_OPTIONS: Record<InstitutionId, TuitionOption[]> = {
  cyberium: [
    { id: 'cy-merit-grant', label: 'Aureline Innovation Merit Grant (Full Tuition Waiver)', netCostCredits: 0, summary: 'Covers 100% of term lab & virtual-studio fees for qualified MAID scholars.' },
    { id: 'cy-workstudy', label: 'Nexus Lab Assistantship (50% Grant)', netCostCredits: 120, summary: 'Reduced term fee of 120 ₡ paired with lab bench priority.' },
    { id: 'cy-standard', label: 'Standard Term Tuition', netCostCredits: 240, summary: 'Full self-funded term tuition (240 ₡) billed via ORYN.' },
  ],
  dawn: [
    { id: 'du-civic-fellowship', label: 'Dawnson Civic Opportunity Grant (Full Waiver)', netCostCredits: 0, summary: 'Public-service tuition waiver ensuring open access to all four colleges.' },
    { id: 'du-partial', label: 'Collegiate Merit Stipend', netCostCredits: 90, summary: 'Reduced term fee of 90 ₡ with Concord Reading Hall study carrel.' },
    { id: 'du-standard', label: 'Standard Term Tuition', netCostCredits: 180, summary: 'Full self-funded term tuition (180 ₡) billed via ORYN.' },
  ],
  regent: [
    { id: 'rhu-crown-stipend', label: 'Eight-Realm Crown Fellowship (Full Stipend)', netCostCredits: 0, summary: 'Full inter-realm sponsorship covering tuition, ceremonial regalia, and archives access.' },
    { id: 'rhu-house-grant', label: 'Noble & Chivalric Patronage Grant', netCostCredits: 150, summary: 'Shared realm patronage (150 ₡ term contribution).' },
    { id: 'rhu-standard', label: 'Standard Residential Tuition', netCostCredits: 320, summary: 'Full self-funded residential tuition (320 ₡) billed via ORYN.' },
  ],
};

export const HOUSING_OPTIONS: Record<InstitutionId, HousingOption[]> = {
  cyberium: [
    { id: 'cy-towers-astral', label: 'Residential Towers — Astral Cluster', district: 'Lower Plateau Towers', termFeeCredits: 0, summary: 'Skybridge-linked residential suite near the lavender decompression garden.' },
    { id: 'cy-towers-maker', label: 'Residential Towers — Artificer Loft', district: 'Tech Row Annex', termFeeCredits: 0, summary: 'Workbench-equipped dorm suite close to Mechanis Arcana & Maker Market.' },
    { id: 'cy-commuter', label: 'Aureline Off-Campus Commuter', district: 'Aureline Transit Ring', termFeeCredits: 0, summary: 'Live in your own Aureline residence and commute via the plateau transit hub.' },
  ],
  dawn: [
    { id: 'du-historic-hall', label: 'Dawn Court Residence Hall', district: 'Historic Core', termFeeCredits: 0, summary: 'Collegiate Gothic dormitory steps from Concord Reading Hall and campus cafés.' },
    { id: 'du-bellmont-apts', label: 'Bellmont Wellness Apartments', district: 'Bellmont Medical District', termFeeCredits: 0, summary: 'Modern biophilic apartments overlooking the Bellmont wellness garden.' },
    { id: 'du-dawnson-town', label: 'Dawnson College-Town Commuter', district: 'Dawnson Main Street', termFeeCredits: 0, summary: 'Live off-campus along Dawnson’s cafés, bookshops, and residential avenues.' },
  ],
  regent: [
    { id: 'rhu-cliffside', label: 'Mixed-Realm Cliffside Residences', district: 'Angel Bay Cliffs', termFeeCredits: 0, summary: 'Inter-realm residential college overlooking Angel Bay Promenade.' },
    { id: 'rhu-valiant', label: 'Valiant Chivalry Quarters', district: 'Western Training Precinct', termFeeCredits: 0, summary: 'Residential wing adjacent to the martial training yard and equestrian stables.' },
    { id: 'rhu-commuter', label: 'Royal Household / Delegation Commuter', district: 'Aureline & Angel Bay Landing', termFeeCredits: 0, summary: 'Reside with your realm delegation or private estate and arrive via Angel Bay Pier.' },
  ],
};

const SLOT_TEMPLATES: CourseTimeSlot[] = [
  { days: ['Mon', 'Wed'], startHour: 9, endHour: 11, room: 'Hall 101' },
  { days: ['Tue', 'Thu'], startHour: 10, endHour: 12, room: 'Seminar 204' },
  { days: ['Mon', 'Wed', 'Fri'], startHour: 13, endHour: 14, room: 'Lab Complex B' },
  { days: ['Tue', 'Thu'], startHour: 14, endHour: 16, room: 'Studio 3B' },
  { days: ['Mon', 'Wed'], startHour: 16, endHour: 18, room: 'Observatory Wing' },
  { days: ['Fri'], startHour: 10, endHour: 13, room: 'Practicum Court' },
];

export function getCourseTimeSlot(courseId: string, indexHint: number): CourseTimeSlot {
  let hash = indexHint;
  for (let i = 0; i < courseId.length; i++) hash = (hash * 31 + courseId.charCodeAt(i)) % 997;
  return SLOT_TEMPLATES[Math.abs(hash) % SLOT_TEMPLATES.length];
}
