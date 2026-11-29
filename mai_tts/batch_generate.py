"""
Batch Speech Generation Utility for MAI (Chatterbox TTS + Futuristic AI filter).

Supports:
- Single phrase generation (--text "...")
- Multiple phrases (--text "..." --text "...")
- Importing dialogue from TXT (one phrase per line) or JSON (array of strings or {text, label} objects)
- Individual 24 kHz WAV output files with descriptive hyphenated filenames (ZERO underscores)
- Automatic application of the approved Futuristic AI filter
- Progress reporting and per-item error handling
- Preserves all existing source recordings
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any, Callable

from mai_tts.engine import ASSETS_ROOT, MaiSpeechEngine, get_engine

DEFAULT_BATCH_OUT = ASSETS_ROOT / "generated"


def descriptive_wav_name(text: str, label: str | None = None, index: int = 1) -> str:
    """Create a descriptive hyphenated WAV filename with ZERO underscores."""
    seed = (label or text or f"mai-line-{index}").strip().lower()
    slug = re.sub(r"[^a-z0-9]+", "-", seed).strip("-")
    slug = slug[:48].rstrip("-") or f"mai-line-{index}"
    name = f"{index:02d}-{slug}.wav"
    assert "_" not in name
    return name


def load_dialogue_file(path: str | Path) -> list[dict[str, str]]:
    """Load dialogue entries from a .txt or .json file."""
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Dialogue file not found: {p}")
    raw = p.read_text(encoding="utf-8")
    if p.suffix.lower() == ".json":
        data = json.loads(raw)
        items: list[dict[str, str]] = []
        if isinstance(data, list):
            for entry in data:
                if isinstance(entry, str) and entry.strip():
                    items.append({"text": entry.strip()})
                elif isinstance(entry, dict) and str(entry.get("text", "")).strip():
                    items.append({
                        "text": str(entry["text"]).strip(),
                        "label": str(entry.get("label") or entry.get("id") or "").strip(),
                    })
        elif isinstance(data, dict) and isinstance(data.get("lines"), list):
            for entry in data["lines"]:
                if isinstance(entry, str) and entry.strip():
                    items.append({"text": entry.strip()})
                elif isinstance(entry, dict) and str(entry.get("text", "")).strip():
                    items.append({
                        "text": str(entry["text"]).strip(),
                        "label": str(entry.get("label") or entry.get("id") or "").strip(),
                    })
        return items
    # Plain TXT: one phrase per non-empty, non-comment line
    return [
        {"text": line.strip()}
        for line in raw.splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]


def generate_batch(
    items: list[dict[str, Any]],
    *,
    output_dir: str | Path = DEFAULT_BATCH_OUT,
    engine: MaiSpeechEngine | None = None,
    exaggeration: float = 0.30,
    cfg_weight: float = 0.50,
    reference_id: str | None = None,
    apply_filter: bool = True,
    filter_params: dict[str, Any] | None = None,
    force_regenerate: bool = False,
    on_progress: Callable[[int, int, dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    eng = engine or get_engine()
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    results: list[dict[str, Any]] = []
    succeeded = 0
    failed = 0
    total = len(items)

    for idx, item in enumerate(items, start=1):
        text = str(item.get("text", "")).strip()
        label = str(item.get("label") or "").strip() or None
        if not text:
            continue
        filename = descriptive_wav_name(text, label=label, index=idx)
        dest_path = out_dir / filename
        try:
            res = eng.synthesize(
                text=text,
                exaggeration=exaggeration,
                cfg_weight=cfg_weight,
                reference_id=reference_id,
                apply_filter=apply_filter,
                filter_params=filter_params,
                force_regenerate=force_regenerate,
                allow_prerecorded=False,
            )
            src_wav = eng.cache.cache_dir / res["filename"]
            if src_wav.exists():
                shutil.copy2(src_wav, dest_path)
            entry = {
                "ok": True,
                "index": idx,
                "text": text,
                "label": label,
                "filename": filename,
                "outputPath": str(dest_path),
                "url": res["url"],
                "durationSec": res.get("durationSec"),
                "generationMs": res.get("generationMs"),
                "cached": res.get("cached", False),
            }
            succeeded += 1
        except Exception as exc:
            entry = {
                "ok": False,
                "index": idx,
                "text": text,
                "label": label,
                "filename": filename,
                "error": str(exc),
            }
            failed += 1
        results.append(entry)
        if on_progress:
            on_progress(idx, total, entry)

    return {
        "ok": failed == 0,
        "total": len(results),
        "succeeded": succeeded,
        "failed": failed,
        "outputDir": str(out_dir),
        "results": results,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="MAI Batch Speech Generator (Chatterbox TTS + Futuristic AI filter)")
    parser.add_argument("--text", action="append", default=[], help="Phrase to synthesize (repeatable)")
    parser.add_argument("--input", type=str, help="Path to TXT or JSON dialogue file")
    parser.add_argument("--output-dir", type=str, default=str(DEFAULT_BATCH_OUT), help="Output directory for WAV files")
    parser.add_argument("--reference", type=str, default=None, help="Reference voice ID")
    parser.add_argument("--exaggeration", type=float, default=0.30)
    parser.add_argument("--cfg-weight", type=float, default=0.50)
    parser.add_argument("--raw", action="store_true", help="Skip Futuristic AI filter")
    parser.add_argument("--force", action="store_true", help="Bypass cache and force regeneration")
    args = parser.parse_args(argv)

    items: list[dict[str, Any]] = [{"text": t} for t in args.text if t.strip()]
    if args.input:
        items.extend(load_dialogue_file(args.input))
    if not items:
        print("Provide at least one --text phrase or --input TXT/JSON file.", file=sys.stderr)
        return 1

    def progress(i: int, total: int, entry: dict[str, Any]) -> None:
        if entry["ok"]:
            print(f"[{i}/{total}] OK  {entry['filename']} ({entry.get('generationMs', 0)} ms, cached={entry.get('cached')})")
        else:
            print(f"[{i}/{total}] ERR {entry['filename']}: {entry.get('error')}", file=sys.stderr)

    summary = generate_batch(
        items,
        output_dir=args.output_dir,
        exaggeration=args.exaggeration,
        cfg_weight=args.cfg_weight,
        reference_id=args.reference,
        apply_filter=not args.raw,
        force_regenerate=args.force,
        on_progress=progress,
    )
    print(json.dumps({k: v for k, v in summary.items() if k != "results"}, indent=2))
    return 0 if summary["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
