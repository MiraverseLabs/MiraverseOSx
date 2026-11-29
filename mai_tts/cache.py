"""
Persistent local audio cache for MAI dynamically generated speech.

- Strictly separate from prerecorded system audio (`assets/mai-voice/prerecorded/`).
- Uses hyphenated filenames with ZERO underscores (`mai-cache-<hash>.wav`).
- Cache key is derived from normalized dialogue text, voice config, reference ID,
  filter preset, filter version, and filter parameters.
- Supports configurable max entries & max MB cleanup (LRU eviction) and single-entry regeneration.
"""
from __future__ import annotations

import hashlib
import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_CACHE_DIR = Path("assets/mai-voice/cache")


def normalize_text(text: str) -> str:
    return " ".join((text or "").strip().split())


def compute_cache_key(
    *,
    text: str,
    engine: str = "chatterbox",
    language: str = "en-US",
    reference_id: str = "mai-reference-amber",
    exaggeration: float = 0.30,
    cfg_weight: float = 0.50,
    apply_filter: bool = True,
    filter_version: str = "futuristic-ai-v1.0",
    filter_params: dict[str, Any] | None = None,
) -> str:
    payload = {
        "text": normalize_text(text),
        "engine": engine,
        "language": language,
        "referenceId": reference_id,
        "exaggeration": round(float(exaggeration), 3),
        "cfgWeight": round(float(cfg_weight), 3),
        "applyFilter": bool(apply_filter),
        "filterVersion": filter_version if apply_filter else "raw",
        "filterParams": filter_params if apply_filter else {},
    }
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:20]


class MaiAudioCache:
    def __init__(
        self,
        cache_dir: str | Path = DEFAULT_CACHE_DIR,
        max_entries: int = 500,
        max_mb: float = 250.0,
    ) -> None:
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.index_path = self.cache_dir / "index.json"
        self.max_entries = max(10, int(max_entries))
        self.max_bytes = int(max(10.0, float(max_mb)) * 1024 * 1024)
        self._lock = threading.Lock()
        self._entries: dict[str, dict[str, Any]] = self._load_index()

    def _load_index(self) -> dict[str, dict[str, Any]]:
        if not self.index_path.exists():
            return {}
        try:
            data = json.loads(self.index_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                # Prune entries whose WAV file no longer exists
                return {
                    k: v
                    for k, v in data.items()
                    if isinstance(v, dict)
                    and isinstance(v.get("filename"), str)
                    and (self.cache_dir / v["filename"]).exists()
                }
        except Exception:
            pass
        return {}

    def _save_index(self) -> None:
        tmp = self.index_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(self._entries, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.index_path)

    def wav_filename(self, cache_key: str, raw: bool = False) -> str:
        # Strictly hyphenated — NO underscores in audio filenames!
        suffix = "-raw" if raw else ""
        return f"mai-cache-{cache_key}{suffix}.wav"

    def wav_path(self, cache_key: str, raw: bool = False) -> Path:
        return self.cache_dir / self.wav_filename(cache_key, raw=raw)

    def lookup(self, cache_key: str) -> dict[str, Any] | None:
        with self._lock:
            entry = self._entries.get(cache_key)
            if not entry:
                return None
            fpath = self.cache_dir / entry["filename"]
            if not fpath.exists():
                self._entries.pop(cache_key, None)
                self._save_index()
                return None
            entry["lastAccessedAt"] = datetime.now(timezone.utc).isoformat()
            entry["hits"] = int(entry.get("hits", 0)) + 1
            self._save_index()
            return dict(entry)

    def record(
        self,
        *,
        cache_key: str,
        text: str,
        filename: str,
        raw_filename: str | None = None,
        duration_sec: float = 0.0,
        sample_rate: int = 24000,
        voice_config: dict[str, Any] | None = None,
        generation_ms: float = 0.0,
        device: str = "cpu",
    ) -> dict[str, Any]:
        if "_" in filename:
            raise ValueError(f"Audio filename must not contain underscores: {filename}")
        fpath = self.cache_dir / filename
        size_bytes = fpath.stat().st_size if fpath.exists() else 0
        now = datetime.now(timezone.utc).isoformat()
        entry = {
            "cacheKey": cache_key,
            "text": normalize_text(text),
            "filename": filename,
            "rawFilename": raw_filename,
            "url": f"/api/mai-tts/audio/cache/{filename}",
            "rawUrl": f"/api/mai-tts/audio/cache/{raw_filename}" if raw_filename else None,
            "sizeBytes": size_bytes,
            "durationSec": round(float(duration_sec), 3),
            "sampleRate": int(sample_rate),
            "voiceConfig": voice_config or {},
            "generationMs": round(float(generation_ms), 1),
            "device": device,
            "createdAt": now,
            "lastAccessedAt": now,
            "hits": 0,
        }
        with self._lock:
            self._entries[cache_key] = entry
            self._evict_locked()
            self._save_index()
        return dict(entry)

    def invalidate(self, cache_key: str) -> bool:
        with self._lock:
            entry = self._entries.pop(cache_key, None)
            if not entry:
                return False
            for fname in (entry.get("filename"), entry.get("rawFilename")):
                if fname:
                    try:
                        (self.cache_dir / fname).unlink(missing_ok=True)
                    except OSError:
                        pass
            self._save_index()
            return True

    def clear(self) -> int:
        with self._lock:
            count = len(self._entries)
            for entry in list(self._entries.values()):
                for fname in (entry.get("filename"), entry.get("rawFilename")):
                    if fname:
                        try:
                            (self.cache_dir / fname).unlink(missing_ok=True)
                        except OSError:
                            pass
            self._entries.clear()
            self._save_index()
            return count

    def _evict_locked(self) -> None:
        total_bytes = sum(int(e.get("sizeBytes", 0)) for e in self._entries.values())
        if len(self._entries) <= self.max_entries and total_bytes <= self.max_bytes:
            return
        ordered = sorted(
            self._entries.items(),
            key=lambda kv: kv[1].get("lastAccessedAt", kv[1].get("createdAt", "")),
        )
        for key, entry in ordered:
            if len(self._entries) <= self.max_entries and total_bytes <= self.max_bytes:
                break
            total_bytes -= int(entry.get("sizeBytes", 0))
            self._entries.pop(key, None)
            for fname in (entry.get("filename"), entry.get("rawFilename")):
                if fname:
                    try:
                        (self.cache_dir / fname).unlink(missing_ok=True)
                    except OSError:
                        pass

    def stats(self) -> dict[str, Any]:
        with self._lock:
            entries = sorted(
                self._entries.values(),
                key=lambda e: e.get("lastAccessedAt", ""),
                reverse=True,
            )
            total_bytes = sum(int(e.get("sizeBytes", 0)) for e in entries)
            return {
                "count": len(entries),
                "totalBytes": total_bytes,
                "totalMb": round(total_bytes / (1024 * 1024), 2),
                "maxEntries": self.max_entries,
                "maxMb": round(self.max_bytes / (1024 * 1024), 1),
                "entries": entries[:100],
            }
