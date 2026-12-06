export type InstitutionalDiscipline =
  | 'trace_scientist'
  | 'army_officer'
  | 'intel_analyst'
  | 'shield_liaison'
  | 'royal_guard';

export interface RoutineBlock {
  time: string;
  activity: string;
  location: string;
  category: 'shift' | 'examination' | 'coordination' | 'training' | 'welfare';
}

export interface NpcProfessionalRoutine {
  discipline: InstitutionalDiscipline;
  npcName: string;
  workStyle: string;
  ambition: string;
  workLifeBalance: string;
  welfarePosture: string;
  schedule: RoutineBlock[];
}

export interface WorldEventInput {
  id: string;
  title: string;
  category?: string;
  realm?: string;
}

export interface InstitutionalWorldAdvisory {
  id: string;
  sourceEventId: string;
  title: string;
  realm: string;
  recommendedDivision: 'Shield (PSD)' | 'Shield (RRB)' | 'MEDSTAT' | 'TRACE' | 'Joint Defense';
  summary: string;
  priority: 'Routine' | 'Priority' | 'High';
}

export function disciplineFromDivision(division: string, subunit?: string): InstitutionalDiscipline {
  const div = (division || '').toLowerCase();
  const sub = (subunit || '').toLowerCase();
  if (div.includes('trace') || sub.includes('lab')) return 'trace_scientist';
  if (div.includes('armed') || sub === 'land' || sub === 'naval' || sub === 'air' || sub === 'cyber') {
    return 'army_officer';
  }
  if (div.includes('eyes') || sub.includes('sigint') || sub.includes('rga') || sub.includes('humint')) {
    return 'intel_analyst';
  }
  if (div.includes('royal')) return 'royal_guard';
  return 'shield_liaison';
}

export function buildNpcProfessionalRoutine(
  discipline: InstitutionalDiscipline,
  npcName: string
): NpcProfessionalRoutine {
  switch (discipline) {
    case 'trace_scientist':
      return {
        discipline,
        npcName,
        workStyle: 'Methodical bench verification, peer QA review, and strict custody documentation',
        ambition: 'Lead Forensic Specialist · Cross-realm material standardization',
        workLifeBalance: 'Protected lab hours with rotational evening botanical conservatory study',
        welfarePosture: 'PPE & arcane-residue screening current; 12 days accrued leave',
        schedule: [
          { time: '08:00', activity: 'Exhibit intake & seal integrity audit', location: 'TRACE Vault', category: 'shift' },
          { time: '10:30', activity: 'Instrumental run & spectral calibration', location: 'Analytical Suite', category: 'examination' },
          { time: '14:00', activity: 'Technical peer review & report sign-off', location: 'TRACE QA Desk', category: 'coordination' },
          { time: '16:30', activity: 'Continuing chemical/elemental research', location: 'Botanical Wing', category: 'training' },
        ],
      };

    case 'army_officer':
      return {
        discipline,
        npcName,
        workStyle: 'Structured readiness command, unit welfare oversight, and joint logistics',
        ambition: 'Battalion Staff Qualification · Joint Defense Command liaison',
        workLifeBalance: 'On-post quarters with scheduled garrison leave & family dinner block',
        welfarePosture: 'Medical readiness Class A; housing allowance active',
        schedule: [
          { time: '06:30', activity: 'Morning garrison muster & readiness check', location: 'Parade & Garrison HQ', category: 'shift' },
          { time: '09:00', activity: 'Logistics, convoy & equipment administration', location: 'Command S-4', category: 'coordination' },
          { time: '13:30', activity: 'Field qualification drill & officer seminar', location: 'Training Grounds', category: 'training' },
          { time: '17:00', activity: 'Personnel welfare review & off-duty release', location: 'Base Quarters', category: 'welfare' },
        ],
      };

    case 'intel_analyst':
      return {
        discipline,
        npcName,
        workStyle: 'Source corroboration, Admiralty grading, and compartmentalized reporting',
        ambition: 'Senior RGA Estimator · Inter-realm predictive modeling',
        workLifeBalance: 'Quiet reading hours after shift; strict scrambler disconnect off-duty',
        welfarePosture: 'Stress resilience check nominal; clearance renewal valid',
        schedule: [
          { time: '08:30', activity: 'Overnight SIGINT & diplomatic cable digest', location: 'ORACLE Desk', category: 'shift' },
          { time: '11:00', activity: 'Cross-realm dossier linking & hypothesis review', location: 'Intelligence Bureau', category: 'examination' },
          { time: '14:30', activity: 'Cabinet / Eyes intelligence brief preparation', location: 'Briefing Room 2', category: 'coordination' },
          { time: '17:15', activity: 'Cipher tradecraft & language study', location: 'Bureau Library', category: 'training' },
        ],
      };

    case 'royal_guard':
      return {
        discipline,
        npcName,
        workStyle: 'Sovereign protocol precision paired with voluntary Shield PSD coordination',
        ambition: 'Crown Guardian Laureate · Regent Hall Valiant College distinction',
        workLifeBalance: 'Rotating palace watch shifts with chivalric guild fellowship',
        welfarePosture: 'Ceremonial & protective kit issued; sovereign stipend active',
        schedule: [
          { time: '07:00', activity: 'Sovereign watch turnover & perimeter inspection', location: 'Realm Citadel', category: 'shift' },
          { time: '10:00', activity: 'Shield PSD diplomatic escort frequency check', location: 'Liaison Desk', category: 'coordination' },
          { time: '14:00', activity: 'Ceremonial drill & protective escort exercise', location: 'Valiant Courtyard', category: 'training' },
          { time: '18:00', activity: 'Off-watch rest & chivalric order correspondence', location: 'Order Chapterhouse', category: 'welfare' },
        ],
      };

    case 'shield_liaison':
    default:
      return {
        discipline: 'shield_liaison',
        npcName,
        workStyle: 'Multi-agency dispatch coordination, incident triage, and rapid handoff',
        ambition: 'Strategic Operations Watch Commander',
        workLifeBalance: 'Fixed 8-hour watch rotation with mandatory handover overlap',
        welfarePosture: 'Active watch standing; fatigue monitor green',
        schedule: [
          { time: '08:00', activity: 'Shift handover & Operations Table map check', location: 'Operations Table', category: 'shift' },
          { time: '11:00', activity: 'Active dispatch & unit readiness monitoring', location: 'SOC Watch Floor', category: 'coordination' },
          { time: '14:30', activity: 'Interagency incident review & case referrals', location: 'Operations Desk', category: 'examination' },
          { time: '16:30', activity: 'End-of-watch log & relief briefing', location: 'Operations Table', category: 'welfare' },
        ],
      };
  }
}

/**
 * Derives realistic DGAOS operational advisories strictly from active Living World events.
 * Returns empty list when no world events are supplied so DGAOS never fabricates events on open.
 */
export function deriveInstitutionalWorldEvents(input: {
  activeWorldEvents?: WorldEventInput[];
}): InstitutionalWorldAdvisory[] {
  const events = input.activeWorldEvents || [];
  if (events.length === 0) return [];

  const advisories: InstitutionalWorldAdvisory[] = [];
  for (const evt of events) {
    const title = evt.title || 'World Event';
    const cat = (evt.category || '').toLowerCase();
    const realm = evt.realm || 'Orynvell';

    if (cat.includes('entertainment') || /game of the 8|festival|concert|summit/i.test(title)) {
      advisories.push({
        id: `adv-${evt.id}-psd`,
        sourceEventId: evt.id,
        title: `${title} — Crowd, Transit & Protective Coordination`,
        realm,
        recommendedDivision: 'Shield (PSD)',
        summary: 'Coordinate venue perimeter security, skyway/rail transit flow, and MEDSTAT standby medical coverage.',
        priority: 'Priority',
      });
      advisories.push({
        id: `adv-${evt.id}-med`,
        sourceEventId: evt.id,
        title: `${title} — MEDSTAT First-Aid & Triage Readiness`,
        realm,
        recommendedDivision: 'MEDSTAT',
        summary: 'Stage field medical units along primary spectator transit corridors.',
        priority: 'Routine',
      });
    } else if (cat.includes('elemental') || cat.includes('weather') || /anomaly|storm|leyline|corruption/i.test(title)) {
      advisories.push({
        id: `adv-${evt.id}-rrb`,
        sourceEventId: evt.id,
        title: `${title} — Hazard Containment & TRACE Sampling`,
        realm,
        recommendedDivision: 'Shield (RRB)',
        summary: 'Deploy Rapid Response Bureau hazard assessment and collect non-destructive TRACE residue samples.',
        priority: 'High',
      });
    } else {
      advisories.push({
        id: `adv-${evt.id}-jdc`,
        sourceEventId: evt.id,
        title: `${title} — Regional Situational Monitoring`,
        realm,
        recommendedDivision: 'Joint Defense',
        summary: 'Maintain standard regional awareness and voluntary Royal Guard liaison channel readiness.',
        priority: 'Routine',
      });
    }
  }

  return advisories;
}
