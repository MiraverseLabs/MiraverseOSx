# MAI local speech

The app uses the dedicated `.venv-tts` environment automatically. Simulation and
Observatory continue to use `.venv`; their packages are not changed by speech setup.

From the repository root on Windows:

```powershell
powershell -NoProfile -File scripts/setup_mai_tts.ps1 -TestSpeech
```

Setup installs the pinned environment manager if needed, creates a Python 3.14
speech environment, installs the locked packages with CUDA 12.8 Torch wheels,
and checks dependency compatibility. `-TestSpeech` runs the four existing audio,
synthesis, cache, and batch checks. The first synthesis downloads the public
Chatterbox model weights; inference then runs locally. No paid cloud provider
is needed. Setup can take several minutes and requires several GB of disk space.

The tested versions are Torch/Torchaudio 2.9.1+cu128 and Chatterbox 0.1.7. Perth's
watermarker needs `pkg_resources`, so Setuptools is pinned at 80.9.0 rather than
removing or bypassing watermarking. All transitive versions are recorded in
`requirements.lock.txt` for Windows/Python 3.14.

An existing environment can be selected with `MIRAVERSE_MAI_TTS_PYTHON` in `.env`.
Otherwise the proxy tries `.venv-tts/Scripts/python.exe`, the older `.venv`
interpreter, then `python`. The service starts on demand. Its owner stops it
when the app shuts down, releasing model/GPU memory. Prerecorded audio remains
available before the model is loaded.

Generated speech lives in `assets/mai-voice/cache/` and is ignored by Git.
Model downloads use the normal Hugging Face cache outside application source.
Upstream dependencies still emit deprecation notices; these are not hidden.

Sources: [Chatterbox](https://github.com/resemble-ai/chatterbox),
[PyTorch installation](https://pytorch.org/get-started/locally/).
