"""
MAI Local Text-to-Speech Engine (Chatterbox TTS + Futuristic AI Filter).

- Detects CUDA GPU (e.g. RTX 5060) vs CPU and loads ChatterboxTTS once per session.
- Serializes inference via a threading Lock to prevent overlapping GPU/CPU exhaustion.
- Checks prerecorded MAI system audio first (zero latency), then persistent cache,
  and synthesizes dynamically only when necessary.
- Default MAI voice configuration:
  * Reference: Azure Amber Neural (assets/mai-voice/reference/mai-reference-amber.wav)
  * Engine: Chatterbox
  * Language: en-US
  * Format: 24 kHz mono 16-bit WAV
  * Exaggeration: 0.30
  * CFG/Pace: 0.50
  * Pitch modification: None
  * Audio filter: Futuristic AI (mai_tts.audio_filter)
"""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

from mai_tts.audio_filter import (
    FILTER_VERSION,
    TARGET_SAMPLE_RATE,
    FuturisticAIParams,
    apply_futuristic_ai_filter,
    resample_to_24k,
    write_wav_mono,
)
from mai_tts.cache import MaiAudioCache, compute_cache_key, normalize_text

REPO_ROOT = Path(__file__).resolve().parent.parent
ASSETS_ROOT = REPO_ROOT / "assets" / "mai-voice"
REFERENCE_DIR = ASSETS_ROOT / "reference"
BENCHMARK_DIR = ASSETS_ROOT / "benchmark"
PRERECORDED_DIR = ASSETS_ROOT / "prerecorded"
CACHE_DIR = ASSETS_ROOT / "cache"

DEFAULT_VOICE_CONFIG = {
    "engine": "chatterbox",
    "language": "en-US",
    "format": "wav",
    "sampleRate": TARGET_SAMPLE_RATE,
    "exaggeration": 0.30,
    "cfgWeight": 0.50,
    "pitchShift": None,
    "audioPreset": "Futuristic AI",
    "filterVersion": FILTER_VERSION,
    "referenceId": "mai-reference-amber",
}


class MaiSpeechEngine:
    def __init__(
        self,
        *,
        cache_dir: Path = CACHE_DIR,
        reference_dir: Path = REFERENCE_DIR,
        prerecorded_dir: Path = PRERECORDED_DIR,
        max_cache_entries: int = 500,
        max_cache_mb: float = 250.0,
    ) -> None:
        self.reference_dir = Path(reference_dir)
        self.prerecorded_dir = Path(prerecorded_dir)
        self.cache = MaiAudioCache(cache_dir, max_entries=max_cache_entries, max_mb=max_cache_mb)
        self._model = None
        self._model_device: str | None = None
        self._model_error: str | None = None
        self._load_time_ms: float | None = None
        self._inference_lock = threading.Lock()
        self._load_lock = threading.Lock()
        self._prerecorded_by_text: dict[str, dict[str, Any]] = {}
        self._prerecorded_list: list[dict[str, Any]] = []
        self._load_prerecorded_manifest()

    def _load_prerecorded_manifest(self) -> None:
        manifest_path = self.prerecorded_dir / "manifest.json"
        if not manifest_path.exists():
            return
        try:
            items = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(items, list):
                self._prerecorded_list = items
                self._prerecorded_by_text = {
                    normalize_text(item.get("text", "")).lower(): item
                    for item in items
                    if isinstance(item, dict) and item.get("text") and item.get("filename")
                }
        except Exception:
            pass

    def list_references(self) -> list[dict[str, Any]]:
        refs: list[dict[str, Any]] = []
        if self.reference_dir.exists():
            for wav in sorted(self.reference_dir.glob("*.wav")):
                refs.append({
                    "id": wav.stem,
                    "filename": wav.name,
                    "path": str(wav),
                    "url": f"/api/mai-tts/audio/reference/{wav.name}",
                    "isDefault": wav.stem == DEFAULT_VOICE_CONFIG["referenceId"],
                })
        return refs

    def resolve_reference_path(self, reference_id: str | None = None) -> tuple[str, Path]:
        target = (reference_id or DEFAULT_VOICE_CONFIG["referenceId"]).strip()
        if target.endswith(".wav"):
            target = target[:-4]
        # Safe single-segment lookup only
        for ref in self.list_references():
            if ref["id"] == target:
                return ref["id"], Path(ref["path"])
        default_path = self.reference_dir / f"{DEFAULT_VOICE_CONFIG['referenceId']}.wav"
        if default_path.exists():
            return DEFAULT_VOICE_CONFIG["referenceId"], default_path
        raise FileNotFoundError(f"Reference audio not found for '{target}' in {self.reference_dir}")

    def hardware_info(self) -> dict[str, Any]:
        info: dict[str, Any] = {
            "device": self._model_device or "unloaded",
            "cudaAvailable": False,
            "gpuName": None,
            "vramAllocatedMb": None,
            "vramTotalMb": None,
            "cpuCount": os.cpu_count() or 1,
            "torchInstalled": False,
            "chatterboxInstalled": False,
            "modelLoaded": self._model is not None,
            "modelLoadTimeMs": self._load_time_ms,
            "modelError": self._model_error,
        }
        try:
            import torch
            info["torchInstalled"] = True
            info["torchVersion"] = getattr(torch, "__version__", "")
            cuda_ok = bool(torch.cuda.is_available())
            info["cudaAvailable"] = cuda_ok
            if cuda_ok:
                props = torch.cuda.get_device_properties(0)
                info["gpuName"] = props.name
                info["vramTotalMb"] = round(props.total_memory / (1024 * 1024), 1)
                info["vramAllocatedMb"] = round(torch.cuda.memory_allocated(0) / (1024 * 1024), 1)
        except Exception:
            pass
        try:
            import chatterbox.tts  # noqa: F401
            info["chatterboxInstalled"] = True
        except Exception:
            pass
        return info

    def select_device(self) -> str:
        forced = os.environ.get("MAI_TTS_DEVICE", "").strip().lower()
        if forced in ("cuda", "cpu"):
            return forced
        try:
            import torch
            if torch.cuda.is_available():
                return "cuda"
        except Exception:
            pass
        return "cpu"

    def ensure_model_loaded(self) -> Any:
        if self._model is not None:
            return self._model
        with self._load_lock:
            if self._model is not None:
                return self._model
            t0 = time.perf_counter()
            device = self.select_device()
            try:
                from chatterbox.tts import ChatterboxTTS
                self._model = ChatterboxTTS.from_pretrained(device=device)
                self._model_device = device
                self._model_error = None
                self._load_time_ms = round((time.perf_counter() - t0) * 1000.0, 1)
                return self._model
            except Exception as exc:
                # If CUDA fails (e.g. unsupported kernel or OOM), fall back cleanly to CPU once.
                if device == "cuda":
                    try:
                        from chatterbox.tts import ChatterboxTTS
                        self._model = ChatterboxTTS.from_pretrained(device="cpu")
                        self._model_device = "cpu"
                        self._model_error = f"CUDA fallback to CPU: {exc}"
                        self._load_time_ms = round((time.perf_counter() - t0) * 1000.0, 1)
                        return self._model
                    except Exception as cpu_exc:
                        self._model_error = f"{exc} | CPU fallback failed: {cpu_exc}"
                        raise RuntimeError(self._model_error) from cpu_exc
                self._model_error = str(exc)
                raise

    def lookup_prerecorded(self, text: str) -> dict[str, Any] | None:
        key = normalize_text(text).lower()
        return self._prerecorded_by_text.get(key)

    def synthesize(
        self,
        *,
        text: str,
        exaggeration: float = 0.30,
        cfg_weight: float = 0.50,
        reference_id: str | None = None,
        apply_filter: bool = True,
        filter_params: dict[str, Any] | None = None,
        force_regenerate: bool = False,
        include_raw: bool = False,
        allow_prerecorded: bool = True,
    ) -> dict[str, Any]:
        clean_text = normalize_text(text)
        if not clean_text:
            raise ValueError("Dialogue text is required.")

        # 1. Check prerecorded system audio first (zero latency, preserves approved lines)
        if allow_prerecorded and not force_regenerate and apply_filter and not include_raw and not filter_params:
            pre = self.lookup_prerecorded(clean_text)
            if pre:
                return {
                    "ok": True,
                    "source": "prerecorded",
                    "cached": True,
                    "text": clean_text,
                    "filename": pre["filename"],
                    "url": pre["url"],
                    "rawUrl": None,
                    "sampleRate": TARGET_SAMPLE_RATE,
                    "generationMs": 0.0,
                    "device": "prerecorded",
                    "voiceConfig": DEFAULT_VOICE_CONFIG,
                }

        ref_id, ref_path = self.resolve_reference_path(reference_id)
        f_params = FuturisticAIParams.from_dict(filter_params)
        exag = max(0.0, min(1.5, float(exaggeration)))
        cfg = max(0.0, min(1.5, float(cfg_weight)))

        cache_key = compute_cache_key(
            text=clean_text,
            engine="chatterbox",
            language="en-US",
            reference_id=ref_id,
            exaggeration=exag,
            cfg_weight=cfg,
            apply_filter=apply_filter,
            filter_version=FILTER_VERSION,
            filter_params=f_params.to_dict() if apply_filter else None,
        )

        # 2. Check persistent cache
        if not force_regenerate:
            hit = self.cache.lookup(cache_key)
            if hit and (not include_raw or hit.get("rawUrl")):
                return {
                    "ok": True,
                    "source": "cache",
                    "cached": True,
                    "cacheKey": cache_key,
                    "text": clean_text,
                    "filename": hit["filename"],
                    "url": hit["url"],
                    "rawUrl": hit.get("rawUrl"),
                    "durationSec": hit.get("durationSec"),
                    "sampleRate": hit.get("sampleRate", TARGET_SAMPLE_RATE),
                    "generationMs": 0.0,
                    "device": hit.get("device", self._model_device or "cache"),
                    "voiceConfig": hit.get("voiceConfig", DEFAULT_VOICE_CONFIG),
                }

        # 3. Synthesize dynamically via Chatterbox TTS (serialized via lock)
        model = self.ensure_model_loaded()
        t0 = time.perf_counter()
        with self._inference_lock:
            wav_tensor = model.generate(
                clean_text,
                audio_prompt_path=str(ref_path),
                exaggeration=exag,
                cfg_weight=cfg,
            )
            raw_np = wav_tensor.squeeze().detach().cpu().numpy().astype(np.float64)
            model_sr = int(getattr(model, "sr", TARGET_SAMPLE_RATE))

        sr_24k, raw_24k = resample_to_24k(raw_np, model_sr)
        out_filename = self.cache.wav_filename(cache_key, raw=False)
        out_path = self.cache.wav_path(cache_key, raw=False)
        raw_filename: str | None = None

        if include_raw or not apply_filter:
            raw_filename = self.cache.wav_filename(cache_key, raw=True)
            write_wav_mono(self.cache.wav_path(cache_key, raw=True), sr_24k, raw_24k)

        if apply_filter:
            _, final_audio = apply_futuristic_ai_filter(raw_24k, sr_24k, f_params)
            write_wav_mono(out_path, sr_24k, final_audio)
        else:
            final_audio = raw_24k
            write_wav_mono(out_path, sr_24k, final_audio)

        gen_ms = round((time.perf_counter() - t0) * 1000.0, 1)
        duration_sec = round(len(final_audio) / sr_24k, 3)

        voice_cfg = {
            **DEFAULT_VOICE_CONFIG,
            "referenceId": ref_id,
            "exaggeration": exag,
            "cfgWeight": cfg,
            "applyFilter": apply_filter,
            "filterParams": f_params.to_dict() if apply_filter else None,
        }
        entry = self.cache.record(
            cache_key=cache_key,
            text=clean_text,
            filename=out_filename,
            raw_filename=raw_filename,
            duration_sec=duration_sec,
            sample_rate=sr_24k,
            voice_config=voice_cfg,
            generation_ms=gen_ms,
            device=self._model_device or "unknown",
        )
        return {
            "ok": True,
            "source": "synthesized",
            "cached": False,
            "cacheKey": cache_key,
            "text": clean_text,
            "filename": entry["filename"],
            "url": entry["url"],
            "rawUrl": entry.get("rawUrl"),
            "durationSec": duration_sec,
            "sampleRate": sr_24k,
            "generationMs": gen_ms,
            "device": self._model_device or "unknown",
            "voiceConfig": voice_cfg,
        }


_ENGINE_SINGLETON: MaiSpeechEngine | None = None
_ENGINE_LOCK = threading.Lock()


def get_engine() -> MaiSpeechEngine:
    global _ENGINE_SINGLETON
    if _ENGINE_SINGLETON is None:
        with _ENGINE_LOCK:
            if _ENGINE_SINGLETON is None:
                _ENGINE_SINGLETON = MaiSpeechEngine()
    return _ENGINE_SINGLETON
