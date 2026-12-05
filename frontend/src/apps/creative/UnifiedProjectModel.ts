export type CreativeDepartment =
  | 'music'
  | 'choreography'
  | 'design'
  | 'film_theatre'
  | 'fashion'
  | 'writing';

export interface UnifiedCreativeProject {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  danceStyle: string;
  pattern: boolean[][];
  lyricsOrScript: string;
  storyboardScenes: Array<{ id: string; shot: string; lighting: string; notes: string }>;
  fashionLookbook: Array<{ id: string; lookName: string; palette: string; notes: string }>;
  exportedAudioUrl?: string;
  exportedCoverDataUrl?: string;
  lastRehearsalScore?: number;
  distributedReleaseId?: string;
  updatedAt: string;
}

const STORAGE_KEY = 'miraverse-unified-creative-projects-v1';

export function defaultStepPattern(): boolean[][] {
  return [
    [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false], // Kick
    [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false], // Snare
    [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false], // Hi-hat
    [true, false, false, true, false, false, true, false, false, false, true, false, false, true, false, false], // Synth
  ];
}

export function createDefaultProject(title = 'Midnight Over Glassline'): UnifiedCreativeProject {
  return {
    id: `cprj-${Date.now().toString(36)}`,
    title,
    genre: 'Dream Pop',
    bpm: 118,
    danceStyle: 'Contemporary',
    pattern: defaultStepPattern(),
    lyricsOrScript: 'Verse 1:\nLanterns along the Marlie quay,\nSignals drifting past the bay…',
    storyboardScenes: [
      { id: 'sc-1', shot: 'Wide Establishing — Glassline Promenade at Dusk', lighting: 'Lavender key + warm amber rim', notes: 'Ensemble enters in V formation.' },
      { id: 'sc-2', shot: 'Close-Up — Lead Vocalist on Downstage Mark', lighting: 'Single pearl spotlight', notes: 'Cue synth swell on Count 5.' },
    ],
    fashionLookbook: [
      { id: 'lk-1', lookName: 'Promenade Velvet Capsule', palette: 'Deep Plum · Pearl · Antique Silver', notes: 'Glassline Designs stage silhouette.' },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function loadUnifiedProjects(): UnifiedCreativeProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to default
  }
  return [createDefaultProject()];
}

export function saveUnifiedProjects(projects: UnifiedCreativeProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors
  }
}
