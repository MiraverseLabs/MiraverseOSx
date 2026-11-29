/**
 * MAI mouth signal — turns the audio actually being played into a normalized
 * mouth-opening value (0..1) suitable for a Cubism `ParamMouthOpenY` parameter.
 *
 * The Web SDK model is not loaded yet; this service is the integration seam the
 * rig plan specifies. A future MAI panel subscribes and writes `open` into the
 * model each frame. When speech stops the value returns to neutral (0).
 *
 * Two Web Audio constraints are handled here:
 *  - An AudioContext must be created/resumed from a user gesture. The dock click
 *    and the prompt submit are gestures; a one-time global listener also resumes
 *    the context if the first speak() happens outside a gesture.
 *  - createMediaElementSource can only be called once per element. Each utterance
 *    creates a fresh Audio element, so each is tapped exactly once (WeakSet guard).
 */

export interface MouthSignalState {
  /** Smoothed mouth opening, 0 (closed) .. 1 (open). */
  open: number;
  /** True while an utterance is actively playing. */
  speaking: boolean;
}

export interface MouthSignalOptions {
  /** RMS below this is treated as silence and removed. Default 0.02. */
  silenceFloor?: number;
  /** Gain applied after the floor is subtracted. Default 2.2. */
  gain?: number;
  /** Attack/release smoothing in 0..1 (0 = none, 1 = very slow). Default 0.35. */
  smoothing?: number;
  /** Analyser FFT size. Default 1024. */
  fftSize?: number;
}

type MouthListener = (state: MouthSignalState) => void;

const DEFAULTS: Required<MouthSignalOptions> = {
  silenceFloor: 0.02,
  gain: 2.2,
  smoothing: 0.35,
  fftSize: 1024,
};

/** Root-mean-square of `length` samples starting at `startIndex` (range 0..1). */
export function rmsFromSamples(
  samples: ArrayLike<number>,
  startIndex = 0,
  length = samples.length,
): number {
  const n = Math.max(0, Math.min(length, samples.length - startIndex));
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[startIndex + i];
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

/** Map a raw RMS to a clamped [0,1] mouth opening after floor subtraction + gain. */
export function mouthOpenFromRms(rms: number, options: MouthSignalOptions = {}): number {
  const { silenceFloor, gain } = { ...DEFAULTS, ...options };
  if (!Number.isFinite(rms) || rms <= silenceFloor) return 0;
  const scaled = (rms - silenceFloor) * gain;
  return scaled <= 0 ? 0 : scaled >= 1 ? 1 : scaled;
}

/** One smoothing step toward `target` (attack fast, release slower). */
export function smoothMouth(previous: number, target: number, smoothing: number): number {
  const s = Math.max(0, Math.min(1, smoothing));
  const next = previous + (target - previous) * (1 - s);
  return next <= 0 ? 0 : next >= 1 ? 1 : next;
}

class MaiMouthSignal {
  private opts: Required<MouthSignalOptions>;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Float32Array = new Float32Array(0);
  private raf: number | null = null;
  private currentOpen = 0;
  private speaking = false;
  private listeners = new Set<MouthListener>();
  private tapped = new WeakSet<HTMLAudioElement>();
  private gestureBound = false;

  constructor(options: MouthSignalOptions = {}) {
    this.opts = { ...DEFAULTS, ...options };
  }

  getState(): MouthSignalState {
    return { open: this.currentOpen, speaking: this.speaking };
  }

  subscribe(listener: MouthListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => { this.listeners.delete(listener); };
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((fn) => { try { fn(snap); } catch {} });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext
        || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = this.opts.fftSize;
        this.analyser.smoothingTimeConstant = 0;
        this.analyser.connect(this.ctx.destination);
        this.data = new Float32Array(this.analyser.fftSize);
      } catch {
        this.ctx = null;
        this.analyser = null;
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.bindGesture();
    return this.ctx;
  }

  private bindGesture(): void {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;
    const resume = () => {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    };
    window.addEventListener('pointerdown', resume, { passive: true });
    window.addEventListener('keydown', resume);
  }

  /** Tap a freshly created Audio element exactly once and start the meter loop. */
  attachElement(audio: HTMLAudioElement): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.analyser || this.tapped.has(audio)) {
      this.speaking = true;
      this.emit();
      return;
    }
    this.tapped.add(audio);
    try {
      const source = ctx.createMediaElementSource(audio);
      source.connect(this.analyser);
      // analyser already connected to destination in ensureContext.
    } catch {
      // If tapping fails, still mark speaking so the meter resets cleanly.
    }
    this.speaking = true;
    this.emit();
    this.startLoop();
  }

  /** Return the mouth to neutral and stop metering (call when speech ends). */
  reset(): void {
    this.speaking = false;
    this.currentOpen = 0;
    this.stopLoop();
    this.emit();
  }

  private startLoop(): void {
    if (this.raf !== null) return;
    const tick = () => {
      this.raf = null;
      if (!this.analyser || !this.speaking) return;
      if (typeof requestAnimationFrame === 'function') {
        this.raf = requestAnimationFrame(tick);
      }
      this.analyser.getFloatTimeDomainData(this.data as Float32Array<ArrayBuffer>);
      const rms = rmsFromSamples(this.data);
      const target = mouthOpenFromRms(rms, this.opts);
      this.currentOpen = smoothMouth(this.currentOpen, target, this.opts.smoothing);
      this.emit();
    };
    this.raf = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.raf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.raf);
    }
    this.raf = null;
  }

  dispose(): void {
    this.stopLoop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.analyser = null;
    }
    this.listeners.clear();
  }
}

export const maiMouth = new MaiMouthSignal();
export default maiMouth;