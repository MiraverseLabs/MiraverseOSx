/**
 * Lightweight Web Audio API sound effect synthesizer for the AURA Citizen Registration Studio.
 * Zero external audio dependencies; respects user effects volume and mute preferences.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx) {
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  }
  const Ctor = window.AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

function gainScale(volumePct: number): number {
  const clamped = Math.max(0, Math.min(100, volumePct));
  return (clamped / 100) * 0.22;
}

function playTone(
  freq: number,
  durationSec: number,
  volumePct: number,
  options: {
    type?: OscillatorType;
    delaySec?: number;
    endFreq?: number;
    gainMultiplier?: number;
  } = {},
) {
  if (volumePct <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + (options.delaySec || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = options.type || 'sine';
  osc.frequency.setValueAtTime(freq, now);
  if (options.endFreq && options.endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(options.endFreq, now + durationSec);
  }

  const peak = gainScale(volumePct) * (options.gainMultiplier ?? 1);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const registrationSfx = {
  click(volumePct: number) {
    playTone(540, 0.055, volumePct, { type: 'triangle', endFreq: 720, gainMultiplier: 0.45 });
  },

  scanHum(volumePct: number) {
    playTone(220, 0.32, volumePct, { type: 'sine', endFreq: 480, gainMultiplier: 0.65 });
    playTone(330, 0.28, volumePct, { type: 'triangle', delaySec: 0.08, endFreq: 660, gainMultiplier: 0.35 });
  },

  scanSuccess(volumePct: number) {
    playTone(523.25, 0.14, volumePct, { type: 'sine', gainMultiplier: 0.8 });
    playTone(659.25, 0.16, volumePct, { type: 'sine', delaySec: 0.09, gainMultiplier: 0.85 });
    playTone(783.99, 0.26, volumePct, { type: 'triangle', delaySec: 0.18, gainMultiplier: 0.75 });
  },

  smsPing(volumePct: number) {
    playTone(880, 0.11, volumePct, { type: 'sine', gainMultiplier: 0.75 });
    playTone(1174.66, 0.18, volumePct, { type: 'sine', delaySec: 0.09, gainMultiplier: 0.7 });
  },

  callRing(volumePct: number) {
    playTone(659.25, 0.18, volumePct, { type: 'sine', gainMultiplier: 0.7 });
    playTone(783.99, 0.18, volumePct, { type: 'sine', delaySec: 0.18, gainMultiplier: 0.7 });
    playTone(987.77, 0.24, volumePct, { type: 'sine', delaySec: 0.36, gainMultiplier: 0.65 });
  },

  callConnect(volumePct: number) {
    playTone(440, 0.12, volumePct, { type: 'sine', gainMultiplier: 0.7 });
    playTone(660, 0.2, volumePct, { type: 'sine', delaySec: 0.1, gainMultiplier: 0.8 });
  },

  keyGenTick(volumePct: number) {
    playTone(740 + Math.random() * 280, 0.04, volumePct, { type: 'square', gainMultiplier: 0.25 });
  },

  sealStamp(volumePct: number) {
    playTone(130, 0.22, volumePct, { type: 'triangle', endFreq: 72, gainMultiplier: 1.0 });
    playTone(523.25, 0.28, volumePct, { type: 'sine', delaySec: 0.06, gainMultiplier: 0.6 });
  },

  issuanceFanfare(volumePct: number) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, 0.36, volumePct, { type: 'sine', delaySec: idx * 0.09, gainMultiplier: 0.8 });
    });
  },
};
