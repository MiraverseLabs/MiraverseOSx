import React, { useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import { RefreshCw, Radio, Play, Sliders, Gamepad2, Save, Accessibility } from 'lucide-react';
import { worldRealtime } from '../services/worldRealtimeClient';
import { useWorldRealtime } from '../hooks/useWorldRealtime';
import type {
  ParticipationMode,
  PhaserActivityBridge,
  PhaserActivityDefinition,
  PhaserActivityOutcome,
} from './types';

export interface PhaserActivityHostProps<TData = Record<string, unknown>> {
  activity: PhaserActivityDefinition<TData>;
  initialData?: TData;
  characterId?: string | null;
  artistId?: string | null;
  defaultMode?: ParticipationMode;
  broadcastToSignalR?: boolean;
  reportToEntertainmentBackend?: boolean;
  onOutcome?: (outcome: PhaserActivityOutcome) => void;
  className?: string;
}

function snapshotKey(activityId: string): string {
  return `miraverse-phaser-snap:${activityId}`;
}

/**
 * Reusable React host for the MiraverseOSx Interactive Experience Engine (Phaser 4).
 * Supports Simulated, Guided, and Hands-On participation modes, save/resume snapshots,
 * reduced-motion accessibility, and authoritative backend + SignalR outcome reporting.
 */
export default function PhaserActivityHost<TData = Record<string, unknown>>({
  activity,
  initialData,
  characterId = null,
  artistId = 'art-player',
  defaultMode = 'hands_on',
  broadcastToSignalR = true,
  reportToEntertainmentBackend = false,
  onOutcome,
  className = '',
}: PhaserActivityHostProps<TData>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onOutcomeRef = useRef(onOutcome);
  onOutcomeRef.current = onOutcome;

  const supportedModes = useMemo<ParticipationMode[]>(
    () => activity.supportedModes || ['simulated', 'guided', 'hands_on'],
    [activity.supportedModes],
  );

  const [mode, setMode] = useState<ParticipationMode>(
    supportedModes.includes(defaultMode) ? defaultMode : supportedModes[0],
  );
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [sessionNonce, setSessionNonce] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [statusText, setStatusText] = useState(activity.subtitle);
  const [outcome, setOutcome] = useState<PhaserActivityOutcome | null>(null);
  const [hasSavedSnap, setHasSavedSnap] = useState(() => {
    try {
      return Boolean(localStorage.getItem(snapshotKey(activity.id)));
    } catch {
      return false;
    }
  });

  // Guided mode state
  const guidedSteps = activity.guidedSteps || [];
  const [guidedChoices, setGuidedChoices] = useState<Record<string, string>>({});

  const { connectionState } = useWorldRealtime({ autoConnect: broadcastToSignalR });

  const submitFinalOutcome = (raw: PhaserActivityOutcome) => {
    const finalResult: PhaserActivityOutcome = {
      ...raw,
      participationMode: raw.participationMode || mode,
    };
    setOutcome(finalResult);
    setProgressPct(100);
    setStatusText(finalResult.summary);
    onOutcomeRef.current?.(finalResult);

    if (broadcastToSignalR) {
      void worldRealtime.reportActivityResult({
        activityId: finalResult.activityId,
        characterId,
        completed: finalResult.completed,
        score: finalResult.score,
        summary: finalResult.summary,
        metrics: { ...finalResult.metrics, participationMode: finalResult.participationMode },
      });
    }

    if (reportToEntertainmentBackend) {
      void fetch('/api/livingworld/entertainment/activity-result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activityId: finalResult.activityId,
          participationMode: finalResult.participationMode,
          artistId: artistId || 'art-player',
          score: finalResult.score,
          synchronization: Number(finalResult.metrics?.synchronization ?? finalResult.score),
          staminaRemaining: Number(finalResult.metrics?.staminaRemaining ?? 80),
          summary: finalResult.summary,
        }),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    if (mode !== 'hands_on') return;
    const parent = containerRef.current;
    if (!parent) return;

    setProgressPct(0);
    setStatusText(activity.subtitle);
    setOutcome(null);

    const bridge: PhaserActivityBridge = {
      reducedMotion,
      emitProgress(pct, text) {
        setProgressPct(Math.max(0, Math.min(100, Math.round(pct))));
        if (text) setStatusText(text);
      },
      emitOutcome(result) {
        submitFinalOutcome({ ...result, participationMode: 'hands_on' });
      },
      saveSnapshot(snap) {
        try {
          localStorage.setItem(snapshotKey(activity.id), JSON.stringify(snap));
          setHasSavedSnap(true);
        } catch {
          // Ignore quota errors
        }
      },
      loadSnapshot() {
        try {
          const raw = localStorage.getItem(snapshotKey(activity.id));
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null;
        }
      },
    };

    const scene = activity.createScene(bridge, initialData);
    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      width: activity.width,
      height: activity.height,
      backgroundColor: activity.backgroundColor,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: activity.width,
        height: activity.height,
      },
      scene: [scene],
    });

    return () => {
      try {
        game.destroy(true);
      } catch {
        /* Safe teardown */
      }
    };
  }, [activity, initialData, characterId, broadcastToSignalR, sessionNonce, mode, reducedMotion]);

  const handleRunSimulated = () => {
    const simResult = activity.simulateOutcome
      ? activity.simulateOutcome(initialData)
      : {
          activityId: activity.id,
          completed: true,
          score: Math.round(66 + Math.random() * 20),
          participationMode: 'simulated' as const,
          summary: `${activity.title} resolved via Living World simulation.`,
          metrics: { mode: 'simulated', synchronization: 74, staminaRemaining: 88 },
        };
    submitFinalOutcome({ ...simResult, participationMode: 'simulated' });
  };

  const handleCompleteGuided = () => {
    let score = 62;
    let sync = 68;
    let stamina = 82;
    for (const step of guidedSteps) {
      const picked = step.choices.find(c => c.id === guidedChoices[step.id]) || step.choices[0];
      if (picked) {
        score += picked.scoreDelta;
        sync += picked.syncDelta ?? 0;
        stamina += picked.staminaDelta ?? 0;
      }
    }
    const clampedScore = Math.max(20, Math.min(100, Math.round(score)));
    submitFinalOutcome({
      activityId: activity.id,
      completed: true,
      score: clampedScore,
      participationMode: 'guided',
      summary: `Guided direction completed (${clampedScore}/100 · Sync ${Math.min(100, sync)}%).`,
      metrics: {
        mode: 'guided',
        decisions: guidedChoices,
        synchronization: Math.max(0, Math.min(100, sync)),
        staminaRemaining: Math.max(0, Math.min(100, stamina)),
      },
    });
  };

  return (
    <div className={`rounded-xl overflow-hidden border border-[#483c66] bg-[#181224] text-[#f4effa] ${className}`}>
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#221b33] border-b border-[#483c66] text-xs">
        <div>
          <div className="font-bold tracking-wide text-[#f4effa]">{activity.title}</div>
          <div className="text-[11px] text-[#a69bc2]">{statusText}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {/* 3 Participation Modes */}
          <div className="inline-flex rounded-md border border-[#483c66] bg-[#181224] p-0.5" role="group" aria-label="Participation mode">
            {supportedModes.includes('simulated') && (
              <button
                type="button"
                onClick={() => { setMode('simulated'); setOutcome(null); }}
                aria-pressed={mode === 'simulated'}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10.5px] font-semibold ${
                  mode === 'simulated' ? 'bg-[#8a6fd6] text-white' : 'text-[#a69bc2] hover:text-white'
                }`}
              >
                <Play size={10} /> Simulated
              </button>
            )}
            {supportedModes.includes('guided') && (
              <button
                type="button"
                onClick={() => { setMode('guided'); setOutcome(null); }}
                aria-pressed={mode === 'guided'}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10.5px] font-semibold ${
                  mode === 'guided' ? 'bg-[#8a6fd6] text-white' : 'text-[#a69bc2] hover:text-white'
                }`}
              >
                <Sliders size={10} /> Guided
              </button>
            )}
            {supportedModes.includes('hands_on') && (
              <button
                type="button"
                onClick={() => { setMode('hands_on'); setOutcome(null); }}
                aria-pressed={mode === 'hands_on'}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10.5px] font-semibold ${
                  mode === 'hands_on' ? 'bg-[#8a6fd6] text-white' : 'text-[#a69bc2] hover:text-white'
                }`}
              >
                <Gamepad2 size={10} /> Hands-On
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setReducedMotion(v => !v)}
            aria-pressed={reducedMotion}
            title="Toggle reduced motion"
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10.5px] font-semibold border ${
              reducedMotion ? 'bg-[#8a6fd6] border-[#8a6fd6] text-white' : 'bg-[#2b2240] border-[#483c66] text-[#d4cce6]'
            }`}
          >
            <Accessibility size={11} /> {reducedMotion ? 'Reduced' : 'Motion'}
          </button>

          <span
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-mono font-semibold border border-[#483c66] bg-[#2b2240]"
            style={{ color: connectionState === 'connected' ? '#84d9c4' : '#a69bc2' }}
          >
            <Radio size={10} /> {connectionState === 'connected' ? 'SignalR Live' : 'Local'}
          </span>

          {mode === 'hands_on' && (
            <button
              type="button"
              onClick={() => setSessionNonce(n => n + 1)}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[10.5px] font-semibold bg-[#2b2240] border border-[#483c66] text-[#f4effa] hover:bg-[#34294d]"
            >
              <RefreshCw size={11} /> Restart
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1 w-full bg-[#140f1e]">
        <div className="h-full bg-[#8a6fd6] transition-all duration-150" style={{ width: `${progressPct}%` }} />
      </div>

      {/* Mode Body */}
      {mode === 'hands_on' && (
        <div className="relative bg-[#140f1e] p-2">
          {hasSavedSnap && (
            <div className="mb-1.5 flex items-center justify-between px-2 py-1 rounded bg-[#221b33] border border-[#483c66] text-[11px] text-[#d4cce6]">
              <span className="inline-flex items-center gap-1.5"><Save size={11} /> Saved stage state available (auto-loaded).</span>
              <button
                type="button"
                onClick={() => {
                  try { localStorage.removeItem(snapshotKey(activity.id)); } catch {}
                  setHasSavedSnap(false);
                  setSessionNonce(n => n + 1);
                }}
                className="underline text-[#d8c08a]"
              >
                Clear Save
              </button>
            </div>
          )}
          <div ref={containerRef} className="w-full overflow-hidden rounded-lg" />
        </div>
      )}

      {mode === 'simulated' && (
        <div className="p-5 space-y-3 bg-[#181224]">
          <p className="text-xs text-[#d4cce6] leading-relaxed">
            <strong>Simulated Participation:</strong> Assign this activity to your team and let the Native Living World Engine evaluate the outcome using your skills, preparation, and Math.NET probability models.
          </p>
          <button
            type="button"
            onClick={handleRunSimulated}
            className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold bg-[#8a6fd6] text-white hover:brightness-110"
          >
            <Play size={13} /> Run Simulated Resolution
          </button>
        </div>
      )}

      {mode === 'guided' && (
        <div className="p-5 space-y-4 bg-[#181224]">
          <p className="text-xs text-[#d4cce6]">
            <strong>Guided Direction:</strong> Make the key artistic and operational calls while your supporting crew handles execution.
          </p>
          {guidedSteps.length > 0 ? (
            <div className="space-y-3">
              {guidedSteps.map(step => (
                <div key={step.id} className="rounded-lg border border-[#483c66] bg-[#221b33] p-3 space-y-2">
                  <div className="text-xs font-semibold text-[#f4effa]">{step.prompt}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {step.choices.map(ch => {
                      const selected = (guidedChoices[step.id] || step.choices[0]?.id) === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setGuidedChoices(prev => ({ ...prev, [step.id]: ch.id }))}
                          className={`rounded-md border p-2 text-left text-[11px] ${
                            selected
                              ? 'bg-[#34294d] border-[#8a6fd6] text-white'
                              : 'bg-[#181224] border-[#483c66] text-[#d4cce6]'
                          }`}
                        >
                          <div className="font-semibold">{ch.label}</div>
                          <div className="text-[10px] text-[#a69bc2] mt-0.5">{ch.effectNote}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#a69bc2]">Standard creative direction profile ready.</p>
          )}
          <button
            type="button"
            onClick={handleCompleteGuided}
            className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold bg-[#8a6fd6] text-white hover:brightness-110"
          >
            <Sliders size={13} /> Commit Guided Direction
          </button>
        </div>
      )}

      {/* Outcome Banner */}
      {outcome && (
        <div className="px-4 py-2.5 bg-[#221b33] border-t border-[#483c66] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <strong className="text-[#d8c08a]">Outcome ({outcome.participationMode}):</strong>{' '}
            <span className="text-[#f4effa]">{outcome.summary}</span>
          </div>
          <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#2b2240] border border-[#67578f] text-[#f4effa]">
            Score {outcome.score}/100
          </span>
        </div>
      )}
    </div>
  );
}
