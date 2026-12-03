# MAI speech and runtime warnings — 2026-12-03

This follow-up resolves the local speech dependency gap and the original
build/cookie warnings recorded in the earlier reports. Paid cloud calls remain
disabled at the user's explicit request.

## MAI speech

- Installed a separate Python 3.14 environment at `.venv-tts` without changing
  simulation dependencies. Torch 2.9.1+cu128 recognizes the RTX 5060 Laptop GPU
  and includes its `sm_120` architecture.
- Installed Chatterbox 0.1.7 and retained its Perth watermarking implementation.
  Pinned Setuptools 80.9.0 because Perth 1.0 imports `pkg_resources`.
- All 116 installed packages pass the dependency compatibility check.
- Added a reproducible setup script, direct requirements, transitive lockfile,
  and speech setup documentation. The setup script was itself run successfully.
- The .NET proxy prefers the speech environment and supports the optional
  `MIRAVERSE_MAI_TTS_PYTHON` override.
- All four existing speech tests pass: audio filter matching, prerecorded
  lookup, new synthesis with persistent cache reuse, and two-item batch output.
- Through the actual .NET HTTP route, generated a 2.9-second, 24 kHz WAV on CUDA.
  A second identical request returned from cache with zero synthesis time.
  This is real local inference, not a mocked success.
- Added owner-process cleanup. After stopping the test host, both its HTTP port
  and the owned speech service port were released, and GPU memory usage dropped.

## Build warnings

- Made store imports consistent where the same stores were already statically
  loaded by the shell. Mixed static/dynamic import warnings are gone.
- Split shared dependencies and read-only content, and load TRACE when opened.
  Main JavaScript dropped from 2,041 kB to 993 kB; DGA from 1,523 kB to 802 kB.
- All application chunks are below 1,200 kB. The prebuilt Phaser runtime remains
  1,685 kB and has an explicit 1,800 kB allowance. The build now enforces these
  budgets with an error on regression. The Phaser allowance is explicit;
  its monolithic runtime was not claimed to have become smaller.
- Final frontend build has no original bundle/import warnings; backend build
  has zero warnings and errors.

## Observatory cookies

The launcher now binds to and advertises `http://localhost:8768`. This stays on
loopback and uses Solara's existing localhost cookie handling. HTTP returns 200,
Chromium accepts its secure session cookie, and the HTTP/IP SameSite fallback
warning is absent. No browser security protection or cookie warning filter was
disabled. Manually using the numeric IP may still trigger upstream fallback.

## Verification

| Check | Result |
| --- | --- |
| Frontend logic tests | 443 passed |
| TypeScript and strictness ratchet | Passed |
| Full browser suite after the import/loading changes | 50 passed |
| Production bundle: boot, DGA, lazy TRACE | Passed; no page errors or failed assets |
| Frontend and backend builds | Passed |
| Backend persistence integration | 22 checks passed |
| MAI speech tests | 4 passed |
| Real HTTP synthesis, WAV validation, and cache reuse | Passed |
| Dependency check and setup-script replay | Passed |
| Observatory browser cookie check | Passed |
| Owned speech-process shutdown | Verified |

HTTP synthesis and production UI checks used a temporary backend data directory;
browser tests used synthetic isolated fixtures. No real citizen was enrolled.
No paid model request was made. Public model weights were downloaded for local
inference. Upstream speech libraries still print deprecation notices; those
notices are distinct from the resolved build and Observatory cookie warnings.

Evidence and the generated sample are preserved at
`D:\Miraverse Archive\Reports\MAI runtime 2026-12-03`.
Test services were stopped afterward. Changes remain uncommitted.
