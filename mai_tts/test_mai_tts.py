"""Independent end-to-end verification tests for the MAI Local TTS engine, filter, cache, and batch utility."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from scipy import signal

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from mai_tts.audio_filter import apply_futuristic_ai_filter, read_wav_mono
from mai_tts.batch_generate import descriptive_wav_name, generate_batch, load_dialogue_file
from mai_tts.engine import BENCHMARK_DIR, REFERENCE_DIR, MaiSpeechEngine


class MaiTtsIndependentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp = tempfile.TemporaryDirectory()
        cls.cache_dir = Path(cls.tmp.name) / "cache"
        cls.batch_dir = Path(cls.tmp.name) / "batch"
        cls.engine = MaiSpeechEngine(cache_dir=cls.cache_dir)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.tmp.cleanup()

    def test_01_futuristic_ai_filter_matches_benchmark_closely(self) -> None:
        sr, raw = read_wav_mono(REFERENCE_DIR / "mai-reference-amber.wav")
        _, bench = read_wav_mono(BENCHMARK_DIR / "mai-futuristic-ai.wav")
        out_sr, proc = apply_futuristic_ai_filter(raw, sr)
        self.assertEqual(out_sr, 24000)
        self.assertLess(float(np.max(np.abs(proc))), 1.0)

        def profile(x: np.ndarray) -> list[float]:
            xn = x / (np.sqrt(np.mean(x ** 2)) + 1e-12)
            f, P = signal.welch(xn, 24000, nperseg=4096)
            bands = [(60, 150), (150, 300), (300, 600), (600, 1200), (1200, 2500), (2500, 5000), (5000, 8000), (8000, 11500)]
            return [float(10 * np.log10(np.mean(P[(f >= lo) & (f < hi)]) + 1e-15)) for lo, hi in bands]

        mae = float(np.mean(np.abs(np.array(profile(proc)) - np.array(profile(bench)))))
        print(f"\n[FILTER] Mean spectral error vs MAI-Futuristic-AI.wav: {mae:.2f} dB")
        self.assertLess(mae, 2.0)

    def test_02_prerecorded_lookup_is_instant(self) -> None:
        res = self.engine.synthesize(
            text="You have a new message from your workplace.",
            allow_prerecorded=True,
        )
        self.assertTrue(res["ok"])
        self.assertEqual(res["source"], "prerecorded")
        self.assertEqual(res["generationMs"], 0.0)
        self.assertNotIn("_", res["filename"])

    def test_03_chatterbox_local_synthesis_and_persistent_cache(self) -> None:
        hw_before = self.engine.hardware_info()
        print(f"\n[HARDWARE] {json.dumps(hw_before)}")
        self.assertTrue(hw_before["chatterboxInstalled"])

        phrase = "Aureline municipal relays are operating within nominal parameters."
        res1 = self.engine.synthesize(
            text=phrase,
            exaggeration=0.30,
            cfg_weight=0.50,
            apply_filter=True,
            include_raw=True,
            allow_prerecorded=False,
        )
        print(f"[SYNTHESIS-1] source={res1['source']} device={res1['device']} genMs={res1['generationMs']} dur={res1['durationSec']}s file={res1['filename']}")
        self.assertTrue(res1["ok"])
        self.assertEqual(res1["source"], "synthesized")
        self.assertEqual(res1["sampleRate"], 24000)
        self.assertNotIn("_", res1["filename"])
        self.assertGreater(res1["durationSec"], 0.8)
        self.assertTrue((self.cache_dir / res1["filename"]).exists())
        self.assertTrue(res1["rawUrl"] is not None)

        # Second identical request must hit persistent cache with 0 ms synthesis time
        res2 = self.engine.synthesize(
            text=phrase,
            exaggeration=0.30,
            cfg_weight=0.50,
            apply_filter=True,
            allow_prerecorded=False,
        )
        self.assertTrue(res2["cached"])
        self.assertEqual(res2["source"], "cache")
        self.assertEqual(res2["generationMs"], 0.0)
        self.assertEqual(res2["filename"], res1["filename"])

    def test_04_batch_generation_from_txt_and_descriptive_filenames(self) -> None:
        txt_file = Path(self.tmp.name) / "dialogue.txt"
        txt_file.write_text(
            "# MAI batch test\nSystem calibration complete.\nAll civic records synchronized.\n",
            encoding="utf-8",
        )
        items = load_dialogue_file(txt_file)
        self.assertEqual(len(items), 2)
        summary = generate_batch(items, output_dir=self.batch_dir, engine=self.engine)
        print(f"\n[BATCH] {summary['succeeded']}/{summary['total']} succeeded -> {[r['filename'] for r in summary['results']]}")
        self.assertTrue(summary["ok"])
        self.assertEqual(summary["succeeded"], 2)
        for r in summary["results"]:
            self.assertNotIn("_", r["filename"])
            self.assertTrue(Path(r["outputPath"]).exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
