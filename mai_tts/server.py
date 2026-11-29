"""
Local HTTP API server for MAI Text-to-Speech (default 127.0.0.1:5015).

- Runs completely separate from the Mesa simulation tick.
- Localhost-only with Origin allowlist validation and 2 MB body cap.
- Supports health/hardware telemetry, speech synthesis (with raw/processed comparison),
  batch generation, reference listing, prerecorded & cached WAV streaming, and cache cleanup.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

# Allow running directly as `python mai_tts/server.py`
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from mai_tts.audio_filter import FILTER_VERSION, FuturisticAIParams
from mai_tts.batch_generate import generate_batch
from mai_tts.engine import BENCHMARK_DIR, DEFAULT_VOICE_CONFIG, PRERECORDED_DIR, REFERENCE_DIR, get_engine

MAX_BODY_BYTES = 2 * 1024 * 1024
SAFE_WAV_RE = re.compile(r"^[a-zA-Z0-9-]{3,120}\.wav$")


def _allowed_origin(origin: str | None) -> bool:
    if not origin:
        return True
    try:
        parsed = urlparse(origin)
        return (
            parsed.scheme == "http"
            and parsed.hostname in ("localhost", "127.0.0.1", "::1")
            and (parsed.port in (5000, 5015) or (parsed.port is not None and 3000 <= parsed.port <= 3099))
        )
    except Exception:
        return False


class MaiTtsRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        # Keep logs compact and readable
        sys.stdout.write(f"[MAI-TTS] {self.address_string()} - {fmt % args}\n")
        sys.stdout.flush()

    def _cors_headers(self) -> None:
        origin = self.headers.get("Origin")
        if origin and _allowed_origin(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("X-Content-Type-Options", "nosniff")

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_wav(self, path: Path) -> None:
        if not path.exists() or not path.is_file():
            self._send_json(404, {"ok": False, "error": "Audio file not found."})
            return
        data = path.read_bytes()
        self.send_response(200)
        self._cors_headers()
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=3600")
        self.end_headers()
        self.wfile.write(data)

    def _check_origin(self) -> bool:
        if not _allowed_origin(self.headers.get("Origin")):
            self._send_json(403, {"ok": False, "error": "MAI TTS API is restricted to the local Miraverse host."})
            return False
        return True

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length > MAX_BODY_BYTES:
            raise ValueError("Request body too large.")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        parsed = json.loads(raw.decode("utf-8"))
        if not isinstance(parsed, dict):
            raise ValueError("JSON object expected.")
        return parsed

    def do_OPTIONS(self) -> None:
        if not self._check_origin():
            return
        self.send_response(204)
        self._cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:
        if not self._check_origin():
            return
        path = unquote(urlparse(self.path).path).rstrip("/")
        eng = get_engine()

        if path == "/api/mai-tts/health":
            self._send_json(200, {
                "ok": True,
                "service": "mai-tts",
                "voiceConfig": DEFAULT_VOICE_CONFIG,
                "defaultFilterParams": FuturisticAIParams().to_dict(),
                "filterVersion": FILTER_VERSION,
                "hardware": eng.hardware_info(),
                "references": eng.list_references(),
                "prerecordedCount": len(eng._prerecorded_list),
                "cache": {k: v for k, v in eng.cache.stats().items() if k != "entries"},
            })
            return

        if path == "/api/mai-tts/cache":
            self._send_json(200, {"ok": True, **eng.cache.stats()})
            return

        if path == "/api/mai-tts/references":
            self._send_json(200, {
                "ok": True,
                "references": eng.list_references(),
                "benchmarkUrl": "/api/mai-tts/audio/benchmark/mai-futuristic-ai.wav",
            })
            return

        if path == "/api/mai-tts/prerecorded":
            self._send_json(200, {"ok": True, "items": eng._prerecorded_list})
            return

        # Stream WAV from cache, prerecorded, reference, or benchmark
        if path.startswith("/api/mai-tts/audio/"):
            rel = path[len("/api/mai-tts/audio/"):]
            parts = rel.split("/")
            if len(parts) != 2 or not SAFE_WAV_RE.match(parts[1]):
                self._send_json(400, {"ok": False, "error": "Invalid audio path."})
                return
            bucket, fname = parts
            roots = {
                "cache": eng.cache.cache_dir,
                "prerecorded": PRERECORDED_DIR,
                "reference": REFERENCE_DIR,
                "benchmark": BENCHMARK_DIR,
            }
            base = roots.get(bucket)
            if not base:
                self._send_json(404, {"ok": False, "error": "Unknown audio bucket."})
                return
            target = (base / fname).resolve()
            if not str(target).startswith(str(base.resolve())):
                self._send_json(403, {"ok": False, "error": "Forbidden path."})
                return
            self._send_wav(target)
            return

        self._send_json(404, {"ok": False, "error": "Unknown MAI TTS route."})

    def do_POST(self) -> None:
        if not self._check_origin():
            return
        path = unquote(urlparse(self.path).path).rstrip("/")
        eng = get_engine()

        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if path == "/api/mai-tts/synthesize":
            try:
                res = eng.synthesize(
                    text=str(body.get("text", "")),
                    exaggeration=float(body.get("exaggeration", 0.30)),
                    cfg_weight=float(body.get("cfgWeight", 0.50)),
                    reference_id=body.get("referenceId"),
                    apply_filter=bool(body.get("applyFilter", True)),
                    filter_params=body.get("filterParams"),
                    force_regenerate=bool(body.get("forceRegenerate", False)),
                    include_raw=bool(body.get("includeRaw", False)),
                    allow_prerecorded=bool(body.get("allowPrerecorded", True)),
                )
                res["hardware"] = eng.hardware_info()
                self._send_json(200, res)
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc), "hardware": eng.hardware_info()})
            return

        if path == "/api/mai-tts/batch":
            items = body.get("items")
            if not isinstance(items, list) or not items:
                self._send_json(400, {"ok": False, "error": "Provide a non-empty items array."})
                return
            normalized = [
                {"text": item} if isinstance(item, str) else item
                for item in items[:50]
                if (isinstance(item, str) and item.strip()) or (isinstance(item, dict) and str(item.get("text", "")).strip())
            ]
            summary = generate_batch(
                normalized,
                engine=eng,
                exaggeration=float(body.get("exaggeration", 0.30)),
                cfg_weight=float(body.get("cfgWeight", 0.50)),
                reference_id=body.get("referenceId"),
                apply_filter=bool(body.get("applyFilter", True)),
                filter_params=body.get("filterParams"),
                force_regenerate=bool(body.get("forceRegenerate", False)),
            )
            self._send_json(200, summary)
            return

        self._send_json(404, {"ok": False, "error": "Unknown MAI TTS route."})

    def do_DELETE(self) -> None:
        if not self._check_origin():
            return
        path = unquote(urlparse(self.path).path).rstrip("/")
        eng = get_engine()

        if path == "/api/mai-tts/cache":
            cleared = eng.cache.clear()
            self._send_json(200, {"ok": True, "cleared": cleared, **eng.cache.stats()})
            return

        if path.startswith("/api/mai-tts/cache/"):
            key = path[len("/api/mai-tts/cache/"):]
            removed = eng.cache.invalidate(key)
            self._send_json(200, {"ok": True, "removed": removed, "cacheKey": key})
            return

        self._send_json(404, {"ok": False, "error": "Unknown MAI TTS route."})


def run_server(host: str = "127.0.0.1", port: int = 5015, preload: bool = False) -> None:
    if preload:
        try:
            get_engine().ensure_model_loaded()
        except Exception as exc:
            print(f"[MAI-TTS] Warning: preload failed ({exc}); will retry on first request.", flush=True)
    server = ThreadingHTTPServer((host, port), MaiTtsRequestHandler)
    print(f"[MAI-TTS] Listening on http://{host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="MAI Local TTS HTTP Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=5015)
    parser.add_argument("--preload", action="store_true", help="Load Chatterbox model immediately at startup")
    args = parser.parse_args()
    run_server(host=args.host, port=args.port, preload=args.preload)
