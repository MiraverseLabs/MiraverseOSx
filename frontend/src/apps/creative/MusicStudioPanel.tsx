import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, Download, Disc, Trash2, Upload, Music } from 'lucide-react';
import type { UnifiedCreativeProject } from './UnifiedProjectModel';
import { useOSStore } from '../../store/useOSStore';

interface MusicStudioPanelProps {
  project: UnifiedCreativeProject;
  onChange: (patch: Partial<UnifiedCreativeProject>) => void;
  onStatus: (msg: string) => void;
}

const TRACK_LABELS = ['Kick', 'Snare', 'Hi-Hat', 'Synth'];
const SYNTH_NOTES = ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'G4', 'E4', 'D4', 'E4', 'G4', 'A4', 'B4', 'A4', 'G4', 'E4'];

/** Encode a mono/stereo AudioBuffer to a downloadable & playable PCM .wav Blob (zero FFmpeg required). */
function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numCh; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export default function MusicStudioPanel({ project, onChange, onStatus }: MusicStudioPanelProps) {
  const [playing, setPlaying] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [rendering, setRendering] = useState(false);
  const [wavUrl, setWavUrl] = useState<string>(project.exportedAudioUrl || '');
  const toneRef = useRef<any>(null);
  const seqRef = useRef<any>(null);
  const synthsRef = useRef<any>(null);
  const waveContainerRef = useRef<HTMLDivElement | null>(null);
  const waveSurferRef = useRef<any>(null);
  const patternRef = useRef(project.pattern);
  patternRef.current = project.pattern;

  useEffect(() => {
    return () => {
      try {
        seqRef.current?.dispose();
        synthsRef.current?.kick?.dispose();
        synthsRef.current?.snare?.dispose();
        synthsRef.current?.hat?.dispose();
        synthsRef.current?.synth?.dispose();
        toneRef.current?.getTransport?.().stop();
      } catch {}
      try {
        waveSurferRef.current?.destroy();
      } catch {}
    };
  }, []);

  // Load WaveSurfer.js lazily whenever a WAV or imported audio URL is ready
  useEffect(() => {
    const el = waveContainerRef.current;
    if (!el || !wavUrl) return;
    let cancelled = false;
    (async () => {
      try {
        const WaveSurfer = (await import('wavesurfer.js')).default;
        if (cancelled) return;
        waveSurferRef.current?.destroy();
        waveSurferRef.current = WaveSurfer.create({
          container: el,
          waveColor: '#8a6fd6',
          progressColor: '#d8c08a',
          cursorColor: '#f4effa',
          height: 64,
          barWidth: 2,
          barGap: 2,
          url: wavUrl,
        });
      } catch {
        // Non-fatal if browser blocks audio decode
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [wavUrl]);

  const togglePlay = async () => {
    if (playing) {
      try {
        toneRef.current?.getTransport?.().stop();
        seqRef.current?.stop();
      } catch {}
      setPlaying(false);
      setActiveStep(-1);
      return;
    }

    try {
      const Tone = await import('tone');
      toneRef.current = Tone;
      await Tone.start();

      if (!synthsRef.current) {
        synthsRef.current = {
          kick: new Tone.MembraneSynth().toDestination(),
          snare: new Tone.NoiseSynth({ envelope: { attack: 0.005, decay: 0.14, sustain: 0 } }).toDestination(),
          hat: new Tone.MetalSynth({ envelope: { attack: 0.001, decay: 0.06, release: 0.01 }, volume: -14 }).toDestination(),
          synth: new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, volume: -8 }).toDestination(),
        };
      }

      Tone.getTransport().bpm.value = project.bpm;
      seqRef.current?.dispose();
      seqRef.current = new Tone.Sequence(
        (time: number, step: number) => {
          const grid = patternRef.current;
          if (grid[0]?.[step]) synthsRef.current.kick.triggerAttackRelease('C1', '8n', time);
          if (grid[1]?.[step]) synthsRef.current.snare.triggerAttackRelease('16n', time);
          if (grid[2]?.[step]) synthsRef.current.hat.triggerAttackRelease('C6', '32n', time);
          if (grid[3]?.[step]) synthsRef.current.synth.triggerAttackRelease(SYNTH_NOTES[step % SYNTH_NOTES.length], '16n', time);
          Tone.getDraw().schedule(() => setActiveStep(step), time);
        },
        Array.from({ length: 16 }, (_, i) => i),
        '16n',
      );
      seqRef.current.start(0);
      Tone.getTransport().start();
      setPlaying(true);
    } catch (err: any) {
      onStatus(`Audio playback unavailable: ${err?.message || 'interaction required'}`);
    }
  };

  const toggleCell = (row: number, col: number) => {
    const next = project.pattern.map((r, ri) => (ri === row ? r.map((v, ci) => (ci === col ? !v : v)) : r));
    onChange({ pattern: next });
  };

  const clearPattern = () => {
    onChange({ pattern: TRACK_LABELS.map(() => Array(16).fill(false)) });
  };

  const renderMasterWav = async () => {
    setRendering(true);
    try {
      const sampleRate = 44100;
      const stepSec = 60 / project.bpm / 4;
      const totalSec = stepSec * 32; // 2 bars
      const offline = new OfflineAudioContext(1, Math.ceil(sampleRate * totalSec), sampleRate);

      for (let bar = 0; bar < 2; bar++) {
        for (let step = 0; step < 16; step++) {
          const t = (bar * 16 + step) * stepSec;
          if (project.pattern[0]?.[step]) {
            const osc = offline.createOscillator();
            const gain = offline.createGain();
            osc.frequency.setValueAtTime(140, t);
            osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
            gain.gain.setValueAtTime(0.6, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
            osc.connect(gain).connect(offline.destination);
            osc.start(t);
            osc.stop(t + 0.15);
          }
          if (project.pattern[1]?.[step]) {
            const osc = offline.createOscillator();
            const gain = offline.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(220, t);
            gain.gain.setValueAtTime(0.28, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
            osc.connect(gain).connect(offline.destination);
            osc.start(t);
            osc.stop(t + 0.11);
          }
          if (project.pattern[3]?.[step]) {
            const osc = offline.createOscillator();
            const gain = offline.createGain();
            osc.type = 'sine';
            const freqs = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
            osc.frequency.setValueAtTime(freqs[step % freqs.length], t);
            gain.gain.setValueAtTime(0.22, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 0.9);
            osc.connect(gain).connect(offline.destination);
            osc.start(t);
            osc.stop(t + stepSec);
          }
        }
      }

      const rendered = await offline.startRendering();
      const blob = audioBufferToWavBlob(rendered);
      const url = URL.createObjectURL(blob);
      setWavUrl(url);
      onChange({ exportedAudioUrl: url });
      onStatus(`Master WAV rendered (${(blob.size / 1024).toFixed(1)} KB) and loaded into waveform deck.`);
    } catch (err: any) {
      onStatus(`WAV render failed: ${err?.message || 'Web Audio unavailable'}`);
    } finally {
      setRendering(false);
    }
  };

  const handleImportAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setWavUrl(url);
    onChange({ exportedAudioUrl: url });
    onStatus(`Imported audio "${file.name}" into Music Studio.`);
  };

  const handleDistributeSongbird = () => {
    const store = useOSStore.getState();
    const res = store.publishEntertainmentRelease({
      title: project.title,
      format: 'Single',
      genre: project.genre,
      audioUrl: wavUrl || 'builtin:starlight',
      coverArtUrl: project.exportedCoverDataUrl,
      distributorOrgId: 'ORG_LUNERUM_DIST',
      masterOwnedByArtist: true,
    });
    if (res.ok && res.releaseId) {
      onChange({ distributedReleaseId: res.releaseId });
    }
    onStatus(res.message);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#483c66] bg-[#1c162b] p-4 text-[#f4effa] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Music size={16} className="text-[#d8c08a]" />
            <div>
              <h3 className="text-sm font-bold">{project.title} — Music Studio</h3>
              <p className="text-[11px] text-[#a69bc2]">Tone.js 16-Step Sequencer · WaveSurfer.js Waveform · Offline WAV Export</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#d4cce6]">
              <span>BPM</span>
              <input
                type="number"
                min={60}
                max={190}
                value={project.bpm}
                onChange={e => onChange({ bpm: Math.max(60, Math.min(190, Number(e.target.value) || 118)) })}
                className="w-16 rounded border border-[#483c66] bg-[#140f1e] px-2 py-1 text-xs font-mono text-white"
              />
            </label>
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold bg-[#8a6fd6] text-white hover:brightness-110"
            >
              {playing ? <Square size={12} /> : <Play size={12} />} {playing ? 'Stop' : 'Play'}
            </button>
            <button
              type="button"
              onClick={clearPattern}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs border border-[#483c66] bg-[#2b2240] text-[#d4cce6] hover:text-white"
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>
        </div>

        {/* 4-Track × 16-Step Sequencer Grid */}
        <div className="space-y-1.5 overflow-x-auto pb-1">
          {TRACK_LABELS.map((label, ri) => (
            <div key={label} className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-[11px] font-mono font-semibold text-[#d4cce6]">{label}</span>
              <div className="grid grid-cols-16 gap-1 flex-1 min-w-[460px]">
                {Array.from({ length: 16 }, (_, ci) => {
                  const on = Boolean(project.pattern[ri]?.[ci]);
                  const isBeatHead = ci % 4 === 0;
                  const isCurrent = activeStep === ci;
                  return (
                    <button
                      key={ci}
                      type="button"
                      aria-label={`${label} step ${ci + 1}`}
                      aria-pressed={on}
                      onClick={() => toggleCell(ri, ci)}
                      className={`h-7 rounded border text-[9px] font-mono transition-colors ${
                        on
                          ? isCurrent
                            ? 'bg-[#d8c08a] border-[#ffffff] text-[#181224]'
                            : 'bg-[#8a6fd6] border-[#b79ff5] text-white'
                          : isCurrent
                            ? 'bg-[#34294d] border-[#8ea7e6]'
                            : isBeatHead
                              ? 'bg-[#261e38] border-[#483c66]'
                              : 'bg-[#171224] border-[#352b4d]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Export, Import & Songbird Distribution */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#483c66]">
          <button
            type="button"
            disabled={rendering}
            onClick={() => void renderMasterWav()}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold bg-[#2b2240] border border-[#67578f] text-[#f4effa] hover:bg-[#34294d]"
          >
            <Download size={12} /> {rendering ? 'Rendering WAV…' : 'Render Master WAV'}
          </button>

          <label className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold bg-[#2b2240] border border-[#483c66] text-[#d4cce6] hover:text-white cursor-pointer">
            <Upload size={12} /> Import Audio
            <input type="file" accept="audio/*" onChange={handleImportAudio} className="hidden" />
          </label>

          <button
            type="button"
            onClick={handleDistributeSongbird}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold bg-[#2f6f5e] text-white hover:brightness-110"
          >
            <Disc size={12} /> Distribute to Songbird (Lunerum)
          </button>
        </div>

        {/* WaveSurfer.js Waveform Deck */}
        {wavUrl && (
          <div className="rounded-lg border border-[#483c66] bg-[#140f1e] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#d8c08a]">
              <span>Master Waveform Preview (WaveSurfer.js)</span>
              <button
                type="button"
                onClick={() => waveSurferRef.current?.playPause?.()}
                className="rounded px-2 py-0.5 bg-[#2b2240] border border-[#483c66] text-[#f4effa]"
              >
                Play / Pause Waveform
              </button>
            </div>
            <div ref={waveContainerRef} className="w-full" />
          </div>
        )}
      </div>

      {/* Lyrics / Songwriting Sheet */}
      <div className="rounded-xl border border-[#483c66] bg-[#1c162b] p-4 text-[#f4effa] space-y-2">
        <label className="text-xs font-bold text-[#d8c08a] block">Lyrics &amp; Songwriting Notes</label>
        <textarea
          rows={4}
          value={project.lyricsOrScript}
          onChange={e => onChange({ lyricsOrScript: e.target.value })}
          className="w-full rounded-md border border-[#483c66] bg-[#140f1e] p-2.5 text-xs text-[#f4effa] font-mono"
        />
      </div>
    </div>
  );
}
