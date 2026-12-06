/**
 * MAI Local Speech Service — Asynchronous playback queue, prerecorded lookup,
 * persistent cache synthesis via /api/mai-tts/*, interruption, volume & mute controls,
 * and silent graceful degradation when TTS is unavailable.
 */

import maiMouth from './maiMouthSignal';

export interface MaiPrerecordedItem {
  id: string;
  filename: string;
  url: string;
  text: string;
  category: string;
}

export interface MaiSpeakOptions {
  interrupt?: boolean;
  priority?: 'normal' | 'high';
  exaggeration?: number;
  cfgWeight?: number;
  referenceId?: string;
  applyFilter?: boolean;
  forceRegenerate?: boolean;
}

export interface MaiSpeechState {
  enabled: boolean;
  muted: boolean;
  volume: number;
  speaking: boolean;
  generating: boolean;
  currentText: string;
  queueLength: number;
  lastError: string | null;
}

type SpeechListener = (state: MaiSpeechState) => void;

interface QueueItem {
  id: number;
  text: string;
  options: MaiSpeakOptions;
}

const PREFS_KEY = 'miraverse-mai-speech-prefs-v1';

function normalizePhrase(text: string): string {
  return (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function loadPrefs(): { enabled: boolean; muted: boolean; volume: number } {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PREFS_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : true,
        volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.85,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { enabled: true, muted: true, volume: 0.85 };
}

class MaiSpeechController {
  private prefs = loadPrefs();
  private speaking = false;
  private generating = false;
  private currentText = '';
  private lastError: string | null = null;
  private queue: QueueItem[] = [];
  private nextId = 1;
  private currentAudio: HTMLAudioElement | null = null;
  private activeAbort: AbortController | null = null;
  private listeners = new Set<SpeechListener>();
  private prerecordedMap: Map<string, MaiPrerecordedItem> | null = null;
  private prerecordedLoading: Promise<void> | null = null;

  private savePrefs(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
      }
    } catch {
      // Ignore storage errors
    }
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((fn) => {
      try { fn(snap); } catch {}
    });
  }

  getState(): MaiSpeechState {
    return {
      enabled: this.prefs.enabled,
      muted: this.prefs.muted,
      volume: this.prefs.volume,
      speaking: this.speaking,
      generating: this.generating,
      currentText: this.currentText,
      queueLength: this.queue.length,
      lastError: this.lastError,
    };
  }

  subscribe(listener: SpeechListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => { this.listeners.delete(listener); };
  }

  setEnabled(enabled: boolean): void {
    this.prefs.enabled = Boolean(enabled);
    if (!this.prefs.enabled) this.stop();
    this.savePrefs();
    this.emit();
  }

  setMuted(muted: boolean): void {
    this.prefs.muted = Boolean(muted);
    if (this.currentAudio) {
      this.currentAudio.muted = this.prefs.muted;
    }
    this.savePrefs();
    this.emit();
  }

  toggleMute(): boolean {
    this.setMuted(!this.prefs.muted);
    return this.prefs.muted;
  }

  setVolume(volume: number): void {
    this.prefs.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
    if (this.currentAudio) {
      this.currentAudio.volume = this.prefs.volume;
    }
    this.savePrefs();
    this.emit();
  }

  stop(): void {
    this.queue = [];
    if (this.activeAbort) {
      try { this.activeAbort.abort(); } catch {}
      this.activeAbort = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        this.currentAudio.src = '';
      } catch {}
      this.currentAudio = null;
    }
    maiMouth.reset();
    this.speaking = false;
    this.generating = false;
    this.currentText = '';
    this.emit();
  }

  private async ensurePrerecordedLoaded(): Promise<void> {
    if (this.prerecordedMap) return;
    if (this.prerecordedLoading) return this.prerecordedLoading;
    this.prerecordedLoading = (async () => {
      const map = new Map<string, MaiPrerecordedItem>();
      if (typeof fetch === 'function' && typeof window !== 'undefined' && /^https?:$/i.test(window.location?.protocol || '')) {
        try {
          const res = await fetch('/media/mai-voice/prerecorded/manifest.json', { cache: 'force-cache' });
          if (res.ok) {
            const list = await res.json();
            if (Array.isArray(list)) {
              for (const item of list) {
                if (item?.text && item?.url) {
                  map.set(normalizePhrase(item.text), item);
                }
              }
            }
          }
        } catch {
          // Graceful fallback if manifest unavailable
        }
      }
      this.prerecordedMap = map;
    })();
    return this.prerecordedLoading;
  }

  /**
   * Queue or immediately speak a MAI line asynchronously.
   * Never throws; if audio synthesis or playback fails, MAI continues through text seamlessly.
   */
  speak(text: string, options: MaiSpeakOptions = {}): void {
    const clean = (text || '').replace(/\s+/g, ' ').trim();
    if (!clean || !this.prefs.enabled || this.prefs.muted || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return;
    }
    if (options.interrupt) {
      this.stop();
    }
    const item: QueueItem = { id: this.nextId++, text: clean, options };
    if (options.priority === 'high') {
      this.queue.unshift(item);
    } else {
      this.queue.push(item);
    }
    this.emit();
    if (!this.speaking && !this.generating) {
      void this.drainQueue();
    }
  }

  /** Play a specific prerecorded clip ID directly (e.g. boot or verification lines). */
  async playPrerecordedById(id: string, interrupt = true): Promise<void> {
    if (!this.prefs.enabled || this.prefs.muted || typeof window === 'undefined' || typeof Audio === 'undefined') return;
    await this.ensurePrerecordedLoaded();
    if (!this.prerecordedMap) return;
    for (const item of this.prerecordedMap.values()) {
      if (item.id === id) {
        this.speak(item.text, { interrupt });
        return;
      }
    }
  }

  private async drainQueue(): Promise<void> {
    while (this.queue.length > 0 && this.prefs.enabled) {
      const next = this.queue.shift()!;
      this.currentText = next.text;
      this.lastError = null;
      this.emit();

      try {
        const audioUrl = await this.resolveAudioUrl(next.text, next.options);
        if (!audioUrl) {
          continue;
        }
        await this.playUrl(audioUrl);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          this.lastError = err?.message || 'MAI speech playback unavailable.';
        }
      } finally {
        this.generating = false;
        this.speaking = false;
        this.currentText = '';
        this.emit();
      }
    }
  }

  private async resolveAudioUrl(text: string, options: MaiSpeakOptions): Promise<string | null> {
    await this.ensurePrerecordedLoaded();
    const norm = normalizePhrase(text);
    const prerecorded = !options.forceRegenerate ? this.prerecordedMap?.get(norm) : undefined;
    if (prerecorded) {
      return prerecorded.url;
    }

    if (typeof fetch !== 'function' || !/^https?:$/i.test(window.location?.protocol || '')) {
      return null;
    }

    this.generating = true;
    this.emit();
    const controller = new AbortController();
    this.activeAbort = controller;

    try {
      const res = await fetch('/api/mai-tts/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text,
          exaggeration: options.exaggeration ?? 0.30,
          cfgWeight: options.cfgWeight ?? 0.50,
          referenceId: options.referenceId,
          applyFilter: options.applyFilter ?? true,
          forceRegenerate: options.forceRegenerate ?? false,
        }),
      });
      if (!res.ok) {
        this.lastError = `TTS service returned HTTP ${res.status}.`;
        return null;
      }
      const data = await res.json();
      return typeof data?.url === 'string' ? data.url : null;
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        this.lastError = 'Local MAI speech service offline (text mode active).';
      }
      return null;
    } finally {
      if (this.activeAbort === controller) this.activeAbort = null;
      this.generating = false;
      this.emit();
    }
  }

  private playUrl(url: string): Promise<void> {
    return new Promise((resolve) => {
      try {
        const audio = new Audio(url);
        audio.volume = this.prefs.volume;
        audio.muted = this.prefs.muted;
        this.currentAudio = audio;
        this.speaking = true;
        this.emit();

        const finish = () => {
          if (this.currentAudio === audio) this.currentAudio = null;
          maiMouth.reset();
          this.speaking = false;
          this.emit();
          resolve();
        };

        audio.onended = finish;
        audio.onerror = finish;
        // Tap the actual playback stream so MAI's mouth follows her voice.
        maiMouth.attachElement(audio);
        audio.play().catch(finish);
      } catch {
        maiMouth.reset();
        this.speaking = false;
        this.emit();
        resolve();
      }
    });
  }
}

export const maiSpeech = new MaiSpeechController();
export default maiSpeech;
