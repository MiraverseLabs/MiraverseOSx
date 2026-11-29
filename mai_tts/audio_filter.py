"""
Reusable Futuristic AI audio processing pipeline for MAI.

Calibrated by spectral and temporal comparison of the approved benchmark
(`assets/mai-voice/benchmark/mai-futuristic-ai.wav`) against the unfiltered
reference recording (`assets/mai-voice/reference/mai-reference-amber.wav`).

Design principles:
- Zero pitch modification.
- Clean 24 kHz mono WAV output.
- Subtle digital presence (+5 dB around 3.4 kHz), clean sub-bass & ultra-high
  shaping, smooth dynamic range compression, subtle ~9.9 ms digital resonance,
  very light electronic shimmer modulation, short band-limited digital echo,
  RMS/peak normalization, and soft-knee clipping prevention.
- Never applies excessive distortion, heavy vocoding, or telephone filtering.
"""
from __future__ import annotations

import dataclasses
import wave
from pathlib import Path
from typing import Any

import numpy as np
from scipy import signal

FILTER_VERSION = "futuristic-ai-v1.0"
TARGET_SAMPLE_RATE = 24000


@dataclasses.dataclass
class FuturisticAIParams:
    highpass_hz: float = 115.0
    low_shelf_hz: float = 165.0
    low_shelf_db: float = -2.8
    presence_hz: float = 3500.0
    presence_db: float = 5.6
    presence_q: float = 0.82
    air_rolloff_hz: float = 7600.0
    air_rolloff_db: float = -8.5
    comp_threshold_db: float = -18.0
    comp_ratio: float = 2.6
    comp_attack_ms: float = 8.0
    comp_release_ms: float = 85.0
    resonance_delay_ms: float = 9.9
    resonance_mix: float = 0.10
    modulation_rate_hz: float = 2.4
    modulation_depth: float = 0.022
    echo_delay_ms: float = 42.0
    echo_mix: float = 0.085
    target_rms_db: float = -19.5
    ceiling_db: float = -1.2

    def to_dict(self) -> dict[str, float]:
        return dataclasses.asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "FuturisticAIParams":
        if not data:
            return cls()
        valid = {f.name for f in dataclasses.fields(cls)}
        cleaned: dict[str, float] = {}
        for k, v in data.items():
            if k in valid and isinstance(v, (int, float)) and np.isfinite(v):
                cleaned[k] = float(v)
        return cls(**cleaned)


def read_wav_mono(path: str | Path) -> tuple[int, np.ndarray]:
    """Read a PCM WAV file as float64 mono in [-1.0, 1.0]."""
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        frames = wf.readframes(wf.getnframes())
    if sw == 2:
        data = np.frombuffer(frames, dtype=np.int16).astype(np.float64) / 32768.0
    elif sw == 4:
        data = np.frombuffer(frames, dtype=np.int32).astype(np.float64) / 2147483648.0
    else:
        raise ValueError(f"Unsupported WAV sample width: {sw} bytes")
    if ch > 1:
        data = data.reshape(-1, ch).mean(axis=1)
    return sr, data


def write_wav_mono(path: str | Path, sample_rate: int, audio: np.ndarray) -> Path:
    """Write float mono audio as 16-bit PCM WAV, preventing clipping."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(np.asarray(audio, dtype=np.float64), -0.999, 0.999)
    pcm = np.round(clipped * 32767.0).astype(np.int16)
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sample_rate))
        wf.writeframes(pcm.tobytes())
    return out_path


def resample_to_24k(audio: np.ndarray, sample_rate: int) -> tuple[int, np.ndarray]:
    """Resample audio cleanly to 24 kHz if needed."""
    if sample_rate == TARGET_SAMPLE_RATE:
        return TARGET_SAMPLE_RATE, audio.astype(np.float64, copy=False)
    from math import gcd
    g = gcd(int(sample_rate), TARGET_SAMPLE_RATE)
    up = TARGET_SAMPLE_RATE // g
    down = int(sample_rate) // g
    resampled = signal.resample_poly(audio.astype(np.float64), up, down)
    return TARGET_SAMPLE_RATE, resampled


def _biquad_peaking(sr: int, freq: float, gain_db: float, q: float) -> tuple[np.ndarray, np.ndarray]:
    if abs(gain_db) < 1e-3:
        return np.array([1.0, 0.0, 0.0]), np.array([1.0, 0.0, 0.0])
    a = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * np.pi * min(freq, sr * 0.45) / sr
    alpha = np.sin(w0) / (2.0 * max(q, 0.1))
    b0 = 1.0 + alpha * a
    b1 = -2.0 * np.cos(w0)
    b2 = 1.0 - alpha * a
    a0 = 1.0 + alpha / a
    a1 = -2.0 * np.cos(w0)
    a2 = 1.0 - alpha / a
    return np.array([b0, b1, b2]) / a0, np.array([1.0, a1 / a0, a2 / a0])


def _biquad_shelf(sr: int, freq: float, gain_db: float, kind: str) -> tuple[np.ndarray, np.ndarray]:
    if abs(gain_db) < 1e-3:
        return np.array([1.0, 0.0, 0.0]), np.array([1.0, 0.0, 0.0])
    a = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * np.pi * min(freq, sr * 0.45) / sr
    cos_w0 = np.cos(w0)
    sin_w0 = np.sin(w0)
    sqrt_a = np.sqrt(a)
    alpha = sin_w0 / 2.0 * np.sqrt(2.0)
    if kind == "low":
        b0 = a * ((a + 1) - (a - 1) * cos_w0 + 2 * sqrt_a * alpha)
        b1 = 2 * a * ((a - 1) - (a + 1) * cos_w0)
        b2 = a * ((a + 1) - (a - 1) * cos_w0 - 2 * sqrt_a * alpha)
        a0 = (a + 1) + (a - 1) * cos_w0 + 2 * sqrt_a * alpha
        a1 = -2 * ((a - 1) + (a + 1) * cos_w0)
        a2 = (a + 1) + (a - 1) * cos_w0 - 2 * sqrt_a * alpha
    else:
        b0 = a * ((a + 1) + (a - 1) * cos_w0 + 2 * sqrt_a * alpha)
        b1 = -2 * a * ((a - 1) + (a + 1) * cos_w0)
        b2 = a * ((a + 1) + (a - 1) * cos_w0 - 2 * sqrt_a * alpha)
        a0 = (a + 1) - (a - 1) * cos_w0 + 2 * sqrt_a * alpha
        a1 = 2 * ((a - 1) - (a + 1) * cos_w0)
        a2 = (a + 1) - (a - 1) * cos_w0 - 2 * sqrt_a * alpha
    return np.array([b0, b1, b2]) / a0, np.array([1.0, a1 / a0, a2 / a0])


def _apply_compressor(x: np.ndarray, sr: int, params: FuturisticAIParams) -> np.ndarray:
    """Smooth feed-forward dynamic range compressor."""
    if params.comp_ratio <= 1.01 or len(x) == 0:
        return x
    # Envelope via smoothed rectified signal (fast vectorized IIR)
    env_coeff = np.exp(-1.0 / max(1.0, sr * (params.comp_release_ms / 1000.0)))
    rect = np.abs(x)
    env = signal.lfilter([1.0 - env_coeff], [1.0, -env_coeff], rect)
    env_db = 20.0 * np.log10(np.maximum(env, 1e-6))
    over_db = np.maximum(0.0, env_db - params.comp_threshold_db)
    gain_reduction_db = over_db * (1.0 - 1.0 / params.comp_ratio)
    gain_lin = 10.0 ** (-gain_reduction_db / 20.0)
    return x * gain_lin


def apply_futuristic_ai_filter(
    audio: np.ndarray,
    sample_rate: int = TARGET_SAMPLE_RATE,
    params: FuturisticAIParams | None = None,
) -> tuple[int, np.ndarray]:
    """
    Apply the approved MAI Futuristic AI processing pipeline.
    Returns (24000, processed_float64_mono).
    """
    p = params or FuturisticAIParams()
    sr, x = resample_to_24k(np.asarray(audio, dtype=np.float64), sample_rate)
    if len(x) == 0:
        return sr, x

    # Remove DC offset
    x = x - np.mean(x)

    # 1. Frequency filtering & EQ (high-pass, low-shelf, presence boost, air smoothing)
    if p.highpass_hz > 20.0:
        sos_hp = signal.butter(2, p.highpass_hz / (sr * 0.5), btype="highpass", output="sos")
        x = signal.sosfilt(sos_hp, x)

    b_ls, a_ls = _biquad_shelf(sr, p.low_shelf_hz, p.low_shelf_db, "low")
    x = signal.lfilter(b_ls, a_ls, x)

    b_pk, a_pk = _biquad_peaking(sr, p.presence_hz, p.presence_db, p.presence_q)
    x = signal.lfilter(b_pk, a_pk, x)

    b_hs, a_hs = _biquad_shelf(sr, p.air_rolloff_hz, p.air_rolloff_db, "high")
    x = signal.lfilter(b_hs, a_hs, x)

    # 2. Dynamic range compression
    x = _apply_compressor(x, sr, p)

    # 3. Subtle digital resonance (band-limited short comb at ~9.9 ms, negative polarity)
    if p.resonance_mix > 0.001 and p.resonance_delay_ms >= 2.0:
        delay_samples = max(1, int(round(sr * (p.resonance_delay_ms / 1000.0))))
        if delay_samples < len(x):
            sos_bp = signal.butter(2, [900.0 / (sr * 0.5), 5800.0 / (sr * 0.5)], btype="bandpass", output="sos")
            band = signal.sosfilt(sos_bp, x)
            delayed = np.zeros_like(band)
            delayed[delay_samples:] = band[:-delay_samples]
            x = x - p.resonance_mix * delayed

    # 4. Light electronic modulation (gentle shimmering amplitude modulation, no pitch shift)
    if p.modulation_depth > 0.0005 and p.modulation_rate_hz > 0.0:
        t = np.arange(len(x), dtype=np.float64) / sr
        lfo = 1.0 - (p.modulation_depth * 0.5) * (1.0 - np.cos(2.0 * np.pi * p.modulation_rate_hz * t))
        x = x * lfo

    # 5. Short digital echo (clean, subtle, band-limited)
    if p.echo_mix > 0.001 and p.echo_delay_ms >= 10.0:
        d1 = max(1, int(round(sr * (p.echo_delay_ms / 1000.0))))
        d2 = d1 * 2
        sos_echo = signal.butter(2, [1100.0 / (sr * 0.5), 6200.0 / (sr * 0.5)], btype="bandpass", output="sos")
        echo_src = signal.sosfilt(sos_echo, x)
        wet = np.zeros_like(x)
        if d1 < len(x):
            wet[d1:] += p.echo_mix * echo_src[:-d1]
        if d2 < len(x):
            wet[d2:] += (p.echo_mix * 0.38) * echo_src[:-d2]
        x = x + wet

    # 6. Volume normalization (RMS target on active speech frames)
    active = np.abs(x) > 0.008
    rms = float(np.sqrt(np.mean(x[active] ** 2))) if np.any(active) else float(np.sqrt(np.mean(x ** 2)))
    if rms > 1e-6:
        target_rms = 10.0 ** (p.target_rms_db / 20.0)
        gain = min(target_rms / rms, 10.0 ** (12.0 / 20.0))
        x = x * gain

    # 7. Clipping prevention (soft-knee limiter at ceiling)
    ceiling = 10.0 ** (p.ceiling_db / 20.0)
    peak = float(np.max(np.abs(x)))
    if peak > ceiling:
        x = ceiling * np.tanh(x / ceiling)

    return sr, x


def process_wav_file(
    input_path: str | Path,
    output_path: str | Path,
    params: FuturisticAIParams | None = None,
) -> dict[str, Any]:
    """Process an input WAV file and write the 24 kHz Futuristic AI WAV output."""
    sr, raw = read_wav_mono(input_path)
    out_sr, processed = apply_futuristic_ai_filter(raw, sr, params)
    write_wav_mono(output_path, out_sr, processed)
    rms_db = float(20.0 * np.log10(np.sqrt(np.mean(processed ** 2)) + 1e-12))
    peak_db = float(20.0 * np.log10(np.max(np.abs(processed)) + 1e-12))
    return {
        "inputPath": str(input_path),
        "outputPath": str(output_path),
        "sampleRate": out_sr,
        "durationSec": round(len(processed) / out_sr, 3),
        "rmsDb": round(rms_db, 2),
        "peakDb": round(peak_db, 2),
        "filterVersion": FILTER_VERSION,
    }
