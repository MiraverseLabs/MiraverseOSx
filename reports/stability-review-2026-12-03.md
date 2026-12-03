# Startup and stability review — 2026-12-03

Follow-up: [Remaining validation](remaining-validation-2026-12-03.md) records
native-window and VS Code browser-debugger verification, the enrollment crash
fix, a complete 50-test browser pass, and the confirmed local TTS dependency gap.
Its results supersede the corresponding untested items below.

**Assessment:** Ready for normal local startup and continued development using
`run.bat` or `npm start`. No blocker was found in the startup, core desktop,
VerseNet reopening, or save/reload checks performed here. This is not a complete
gameplay or release certification.

## Startup and shutdown

- Ran the actual root `npm start` command, including its backend build.
- Backend build passed with zero warnings and errors.
- Frontend responded at `http://localhost:3000/`.
- Backend health and production HTML responded at `http://localhost:5000/`.
- Living World responded both directly on port 5010 and through the backend proxy.
- Observatory responded at `http://127.0.0.1:8768/`.
- Stopped the test launcher with Ctrl+C. Ports 3000, 5000, and 8768 were released.
  The pre-existing Living World process on port 5010 was left running.

The generated frontend was initially missing from both `wwwroot/` and the build
directory. Rebuilt it with `npm run build:frontend`; the normal backend prestart
build then copied it into `bin/Debug/net8.0/wwwroot/`. The desktop host now has
production HTML and assets to serve. Keep these generated files locally;
they remain ignored by Git.

## Checks

| Check | Result |
| --- | --- |
| Frontend logic tests | 443 passed |
| TypeScript | Passed |
| Strictness ratchet | Passed; 211 implicit anys against baseline 219 |
| Production frontend build | Passed |
| Python environment (`pip check`) | No broken requirements |
| Python script tests | 28 passed |
| AI routing | 15 checks passed |
| Backend save integration | 22 checks passed, using temporary save data |
| Development browser smoke tests | 2 passed: desktop/settings and VerseNet persistence |
| Production browser smoke | Passed: resume, Settings, reload/resume, six font families |
| Production JavaScript errors / failed static requests | None in the smoke test |
| Canonical, world-save, AI-memory, and media databases | Integrity OK; zero foreign-key violations |
| Git whitespace check | Passed |

Browser tests used fresh browser contexts, synthetic citizen fixtures, and
intercepted API calls. They did not edit the user's saved world or enroll a real
character. Live service connectivity was checked separately with read-only HTTP
requests. Save writes were tested only in the backend harness's temporary data
directory. Database integrity checks opened all four databases in read-only mode.

## Test maintenance

The two selected desktop browser tests initially failed because their helper
expected obsolete login labels and assumed reload bypassed the welcome screen.
Updated `frontend/e2e/desktop.spec.ts` to use the current sign-in form, an isolated
returning-citizen fixture, and the explicit Resume action after reload.
Both selected scenarios then passed. No production login or account behavior
was changed.

## Remaining limits

- The native Photino window and VS Code debugger were not opened. The production
  web bundle and the same .NET HTTP host were exercised headlessly.
- Only the two selected browser scenarios were run. Other browser specs still
  contain older login labels; the full end-to-end suite is not certified green.
- This check did not exercise every gameplay system, enrollment, paid cloud
  model calls, or local MAI voice synthesis.
- Existing large-bundle/mixed-import warnings remain. Observatory logs an HTTP
  cookie SameSite fallback warning; its page still responds successfully.
- Cleanup and test changes remain uncommitted. No commit or push was made.

Review logs and screenshots, with a hash manifest, are preserved outside the
application at:

`D:\Miraverse Archive\Reports\Stability review 2026-12-03`

The test launcher has been stopped. To use the application, run `run.bat` from
`D:\MiraverseOSx`, or run `npm start` there and open `http://localhost:3000`.
