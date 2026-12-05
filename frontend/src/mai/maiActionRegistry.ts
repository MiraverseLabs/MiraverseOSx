import { useOSStore } from '../store/useOSStore';
import { hasCreatorAccess } from '../gameplay/localCredentials';
import type { MaiActionProposal } from './maiTypes';

export interface MaiCommandSpec {
  id: string;
  label: string;
  description: string;
  appId: string;
  section?: string;
  patterns: RegExp[];
  minClearance?: number;
  requiresAdmin?: boolean;
  requiresConfirmation?: boolean;
  consequenceNote?: string;
}

/**
 * Validated natural-language OS command registry.
 * Never permits arbitrary shell commands or raw SQL — maps strictly to authorized MiraverseOSx apps.
 */
export const MAI_COMMAND_REGISTRY: MaiCommandSpec[] = [
  {
    id: 'open-passport',
    label: 'Open Citizen Hub',
    description: 'View your MAID identity, profile, residence, and civic services.',
    appId: 'passport',
    patterns: [/\b(citizen\s*(profile|hub|record|card)|my\s*profile|passport|maid\s*card)\b/i],
  },
  {
    id: 'open-campus',
    label: 'Open University & Academic Records',
    description: 'Open CAMPUS Academic Registrar for university records, admissions, and courses.',
    appId: 'campus',
    patterns: [/\b(university\s*records?|academic\s*records?|campus|courses?|enrollment|admissions?|grades?)\b/i],
  },
  {
    id: 'open-study',
    label: 'Open AureLearn LMS',
    description: 'Open your lessons, coursework, and study desk.',
    appId: 'study',
    patterns: [/\b(aurelearn|lms|study\s*desk|lessons?|coursework)\b/i],
  },
  {
    id: 'open-files',
    label: 'Open Fylo Documents',
    description: 'Browse personal files, briefings, and retained records in Fylo.',
    appId: 'files',
    patterns: [/\b(fylo|my\s*documents?|find\s*my\s*files?|open\s*files?|vault)\b/i],
  },
  {
    id: 'open-mail',
    label: 'Open AureMail',
    description: 'Read personal and institutional correspondence.',
    appId: 'mail',
    patterns: [/\b(auremail|my\s*messages?|my\s*mail|inbox|emails?|correspondence)\b/i],
  },
  {
    id: 'open-comms',
    label: 'Open Comms',
    description: 'Open official institutional and organization channels.',
    appId: 'comms',
    patterns: [/\b(comms|institutional\s*channels?|org\s*chat)\b/i],
  },
  {
    id: 'open-jobs',
    label: 'Open WORKNET',
    description: 'View assignments, work schedule, shifts, and career opportunities.',
    appId: 'jobs',
    patterns: [/\b(worknet|work\s*schedule|assignments?|career\s*opportunit|shifts?|jobs?)\b/i],
  },
  {
    id: 'open-finance',
    label: 'Open ORYN Treasury',
    description: 'Check CREDITS, BITS, savings, and transaction ledger.',
    appId: 'finance',
    patterns: [/\b(oryn|treasury|bank|banking|credits?|balance|finances?|transactions?)\b/i],
  },
  {
    id: 'open-housing',
    label: 'Open My Home',
    description: 'Visit your personal residence, rest, and keepsakes.',
    appId: 'housing',
    patterns: [/\b(my\s*home|housing|residence|suite|dorm|apartment)\b/i],
  },
  {
    id: 'open-browser',
    label: 'Open VerseNet Browser',
    description: 'Browse Meridion portals, The Meridian news, entertainment, and public records.',
    appId: 'browser',
    patterns: [/\b(versenet|browser|news|meridian|entertainment\s*events?|public\s*records|travel)\b/i],
  },
  {
    id: 'open-document-studio',
    label: 'Open Document Studio',
    description: 'Prepare reports, packets, and official documents.',
    appId: 'documentStudio',
    patterns: [/\b(document\s*studio|prepare\s*report|nine[\s-]document|packet)\b/i],
  },
  {
    id: 'open-music-studio',
    label: 'Open Music Studio',
    description: 'Compose beats, record/import audio, render WAV masters, and distribute to Songbird.',
    appId: 'creativeStudio',
    section: 'music',
    patterns: [/\b(music\s*studio|sequencer|compose\s*(music|beat|song)|render\s*wav)\b/i],
  },
  {
    id: 'open-choreography-studio',
    label: 'Open Choreography Studio',
    description: 'Block formations on the 8-count Phaser rehearsal stage and train synchronization.',
    appId: 'creativeStudio',
    section: 'choreography',
    patterns: [/\b(choreography\s*studio|dance\s*(rehearsal|audition|formation)|8[\s-]count)\b/i],
  },
  {
    id: 'open-design-studio',
    label: 'Open Design, Film & Fashion Studio',
    description: 'Design album covers, storyboards, and wardrobe lookbooks in Creative Studio.',
    appId: 'creativeStudio',
    section: 'design',
    patterns: [/\b(design\s*studio|album\s*cover|storyboard|fashion\s*lookbook|film\s*studio)\b/i],
  },
  {
    id: 'open-creative-studio',
    label: 'Open Creative Studio',
    description: 'Open editorial templates, Songbird releases, and media production.',
    appId: 'creativeStudio',
    patterns: [/\b(creative\s*studio|media\s*studio|songbird|manuscript)\b/i],
  },
  {
    id: 'open-lore',
    label: 'Open Royal Archive & Library',
    description: 'Explore Meridion history, chronology, and research archives.',
    appId: 'lore',
    patterns: [/\b(royal\s*archive|library|chronology|calendar|organize\s*my\s*research)\b/i],
  },
  {
    id: 'open-vitals',
    label: 'Open VITALS Bio-Aura Matrix',
    description: 'Review bio-aura integrity, clinical records, and conditions.',
    appId: 'vitals',
    patterns: [/\b(vitals|bio[\s-]aura|health\s*status|aura\s*scan)\b/i],
  },
  {
    id: 'open-post',
    label: 'Open Meridion Post',
    description: 'Track parcels, welcome packets, and physical deliveries.',
    appId: 'post',
    patterns: [/\b(meridion\s*post|parcels?|deliveries|postal)\b/i],
  },
  {
    id: 'open-maispace',
    label: 'Open mai.space',
    description: 'Visit the Meridion social network.',
    appId: 'maispace',
    patterns: [/\b(mai\.space|maispace|social\s*network)\b/i],
  },
  {
    id: 'open-settings',
    label: 'Open System Settings',
    description: 'Manage desktop themes, credentials, and system preferences.',
    appId: 'settings',
    patterns: [/\b(system\s*settings|desktop\s*settings|preferences)\b/i],
  },
  {
    id: 'open-dga-armed-forces',
    label: 'Open DGA Armed Forces',
    description: 'Manage military enlistment, qualifications, duty orders, and multi-affiliation service records.',
    appId: 'dgaos',
    section: 'armed_forces',
    patterns: [/\b(armed\s*forces|military\s*(career|service|orders?|enlist)|dga\s*duty\s*assignments?|duty\s*orders?)\b/i],
  },
  {
    id: 'open-dga-joint-defense',
    label: 'Open Joint Defense Command',
    description: 'Coordinate Shield (SOC/RRB/PSD/ETG), Armed Forces, and Eyes intelligence divisions.',
    appId: 'dgaos',
    section: 'joint_defense',
    minClearance: 2,
    patterns: [/\b(joint\s*defense|shield\s*division|eyes\s*intelligence|blackout\s*team)\b/i],
  },
  {
    id: 'open-dga-royal-liaison',
    label: 'Open Royal & Chivalric Liaison',
    description: 'Browse the Federated 8-Realm Royal Guards, recognized Knight Orders, and Valiant College credentials.',
    appId: 'dgaos',
    section: 'royal_liaison',
    patterns: [/\b(royal\s*(guard|liaison)|chivalric\s*(order|liaison)|knight\s*orders?|valiant\s*college)\b/i],
  },
  {
    id: 'open-dga-government',
    label: 'Open DGA Government Hub',
    description: 'Review cabinet briefings, policy directives, and persisted government administration.',
    appId: 'dgaos',
    section: 'government',
    minClearance: 2,
    patterns: [/\b(government\s*(hub|directives?)|cabinet\s*briefing|executive\s*directives?)\b/i],
  },
  {
    id: 'open-dgaos',
    label: 'Open DGAOS Command Center',
    description: 'Access Department of Global Affairs agency operations (restricted).',
    appId: 'dgaos',
    minClearance: 2,
    patterns: [/\b(dgaos|agency\s*command|trace\s*forensics)\b/i],
  },
  {
    id: 'open-aura-registry',
    label: 'Open AURA Citizen Registry',
    description: 'Open the official AURA Civic Identity Registry.',
    appId: 'meridionRegistry',
    patterns: [/\b(aura\s*registry|citizen\s*registry)\b/i],
  },
];

const CONSEQUENTIAL_INTENT_REGEX = /\b(send\s+(an?\s+)?(email|message|reply)|spend|transfer\s+\d+|pay\s+\d+|submit\s+application|sign\s+agreement|delete\s+(file|document)|accept\s+employment|change\s+permissions?)\b/i;

export function detectMaiActionProposal(
  prompt: string,
  player: { clearanceLevel?: number; isAdmin?: boolean },
): MaiActionProposal | null {
  const clean = (prompt || '').trim();
  if (!clean) return null;

  // Check if user requested a consequential action that must be confirmed first
  if (CONSEQUENTIAL_INTENT_REGEX.test(clean)) {
    const matchedCmd = MAI_COMMAND_REGISTRY.find(c => c.patterns.some(p => p.test(clean)));
    return {
      actionId: matchedCmd?.id || 'consequential-review',
      label: matchedCmd ? `${matchedCmd.label} (Confirm)` : 'Confirm Consequential Action',
      description: matchedCmd
        ? `Open ${matchedCmd.label} so you can review and explicitly authorize this action.`
        : 'Consequential actions (sending messages, transferring funds, submitting applications, or modifying records) require explicit confirmation inside the owning application.',
      appId: matchedCmd?.appId,
      section: matchedCmd?.section,
      requiresConfirmation: true,
      consequenceNote: 'MAI will not execute irreversible financial, communication, or record mutations without your explicit confirmation.',
      status: 'pending',
    };
  }

  // Only propose direct navigation when the prompt expresses an action verb or explicit app lookup
  const hasActionVerb = /\b(open|launch|show|go\s+to|take\s+me|check|find|view|organize|prepare|summarize)\b/i.test(clean);
  if (!hasActionVerb) return null;

  for (const cmd of MAI_COMMAND_REGISTRY) {
    if (!cmd.patterns.some(p => p.test(clean))) continue;
    const clearance = player?.clearanceLevel ?? 1;
    const isAdmin = hasCreatorAccess(player);
    if ((cmd.requiresAdmin && !isAdmin) || (cmd.minClearance && clearance < cmd.minClearance && !isAdmin)) {
      return {
        actionId: cmd.id,
        label: cmd.label,
        description: `Restricted: requires Clearance Level ${cmd.minClearance || 5} or Administrator authority.`,
        requiresConfirmation: false,
        status: 'denied',
        resultMessage: 'Insufficient clearance for this workspace.',
      };
    }
    return {
      actionId: cmd.id,
      label: cmd.label,
      description: cmd.description,
      appId: cmd.appId,
      section: cmd.section,
      requiresConfirmation: Boolean(cmd.requiresConfirmation),
      consequenceNote: cmd.consequenceNote,
      status: 'pending',
    };
  }
  return null;
}

export function executeMaiActionProposal(proposal: MaiActionProposal): { ok: boolean; message: string } {
  if (proposal.status === 'denied') {
    return { ok: false, message: proposal.resultMessage || 'Access denied.' };
  }
  if (!proposal.appId) {
    return { ok: true, message: 'Action noted. No workspace navigation required.' };
  }
  try {
    useOSStore.getState().openAppWorkspace(proposal.appId, proposal.section);
    return { ok: true, message: `Opened ${proposal.label}.` };
  } catch {
    return { ok: false, message: `Unable to open ${proposal.label}.` };
  }
}
