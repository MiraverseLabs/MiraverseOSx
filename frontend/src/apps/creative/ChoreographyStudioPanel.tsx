import React, { useMemo, useState } from 'react';
import PhaserActivityHost from '../../phaser/PhaserActivityHost';
import {
  CHOREOGRAPHY_STAGE_ACTIVITY,
  type FormationPreset,
} from '../../phaser/scenes/ChoreographyStageScene';
import type { UnifiedCreativeProject } from './UnifiedProjectModel';

interface ChoreographyStudioPanelProps {
  project: UnifiedCreativeProject;
  artistId?: string;
  onChange: (patch: Partial<UnifiedCreativeProject>) => void;
  onStatus: (msg: string) => void;
}

const DANCE_STYLES = [
  'Contemporary',
  'Hip-Hop',
  'Majorette',
  'Jazz',
  'Ballet',
  'Lyrical',
  'Cultural / Ceremonial',
];

const FORMATION_PRESETS: FormationPreset[] = ['V', 'Line', 'Diamond', 'Staggered'];

export default function ChoreographyStudioPanel({
  project,
  artistId,
  onChange,
  onStatus,
}: ChoreographyStudioPanelProps) {
  const [formation, setFormation] = useState<FormationPreset>('V');
  const [performerCount, setPerformerCount] = useState(7);

  const initialData = useMemo(
    () => ({
      pieceTitle: project.title,
      danceStyle: project.danceStyle,
      formation,
      performerCount,
      bpm: project.bpm,
    }),
    [project.title, project.danceStyle, formation, performerCount, project.bpm],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#483c66] bg-[#1c162b] p-4 text-[#f4effa] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold">{project.title} — Choreography Studio</h3>
          <p className="text-[11px] text-[#a69bc2]">
            Multi-style dance formation editor &amp; 8-count rehearsal stage (Phaser 4)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5">
            <span className="text-[#a69bc2]">Style</span>
            <select
              value={project.danceStyle}
              onChange={e => onChange({ danceStyle: e.target.value })}
              className="rounded border border-[#483c66] bg-[#140f1e] px-2 py-1 text-xs text-white"
            >
              {DANCE_STYLES.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <div className="inline-flex rounded border border-[#483c66] bg-[#140f1e] p-0.5" role="group" aria-label="Formation presets">
            {FORMATION_PRESETS.map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setFormation(p)}
                className={`px-2 py-1 rounded text-[11px] font-semibold ${
                  formation === p ? 'bg-[#8a6fd6] text-white' : 'text-[#a69bc2] hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5">
            <span className="text-[#a69bc2]">Dancers</span>
            <input
              type="number"
              min={3}
              max={7}
              value={performerCount}
              onChange={e => setPerformerCount(Math.max(3, Math.min(7, Number(e.target.value) || 7)))}
              className="w-12 rounded border border-[#483c66] bg-[#140f1e] px-2 py-1 text-xs font-mono text-white"
            />
          </label>
        </div>
      </div>

      <PhaserActivityHost
        activity={CHOREOGRAPHY_STAGE_ACTIVITY}
        initialData={initialData}
        artistId={artistId || 'art-player'}
        reportToEntertainmentBackend
        onOutcome={outcome => {
          onChange({ lastRehearsalScore: outcome.score });
          onStatus(outcome.summary);
        }}
      />
    </div>
  );
}
