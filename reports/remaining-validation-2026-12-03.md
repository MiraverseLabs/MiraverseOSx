# Remaining validation — 2026-12-03

Latest follow-up: [MAI speech and runtime warnings](runtime-readiness-2026-12-03.md)
records working local GPU speech, resolved import/budget and localhost cookie
warnings, and the user's instruction to keep paid cloud calls disabled.

This follow-up supersedes the untested items in the earlier stability report.

## Native Photino window

Launched the compiled application normally. Visually verified the native window,
rendered AURA card, welcome screen, loaded background, and enrollment/sign-in
controls through Windows UI automation. Stopped the test process afterward.
This confirms native rendering, not every native-window interaction.

## VS Code debugger

Opened the actual project window and ran the configured
`Run: MiraverseOSx + Living World + Observatory` profile with F5.
The first attempt competed with the native host for port 5000 and failed.
After stopping the native host and clearing that stale task, the browser debugger
launched successfully and displayed the game. Observed Vite and Observatory
startup in the task terminal. Stopped the debugger and its task afterward.
No launch configuration change was required. Do not start this profile while
another instance already occupies its fixed service ports.

## Browser gameplay suite

Replaced the obsolete login helpers across the existing specs with a shared
test-only administrator fixture. It preserves the original privileged scenario
preconditions without restoring an administrator shortcut to production login.
Reload and backup-restore scenarios now explicitly resume the saved session.
Updated a rest-control assertion to the current full-recovery action.

Final complete-suite result: **50 passed in 2.5 minutes**, exit code 0, with no
retries. Test screenshots now use per-test artifact paths rather than overwriting
shared reference previews. The original reference preview files were restored.

The tests cover banking, academics, university sites, culture/community sites,
entertainment navigation and playback, DGA operations, response scenarios, TRACE,
case intake and backups, process diagnostics, housing/Phaser, window framing,
desktop settings, VerseNet navigation, and other authored scenarios. These are
isolated browser fixtures with intercepted API calls, not an exhaustive test of
every possible gameplay sequence or real external integration.

## Enrollment

Added a five-step enrollment browser regression test with a mocked test-only
MAID allocation. It exposed a real fresh-save crash: assignment dispatch read
`completedWorknetMissionIds.includes(...)`, but newly constructed players lacked
that list. Fresh players now receive empty WorkNet and notice completion arrays,
without inheriting progress from another player.

The regression passes through issuance, desktop entry, identity checks,
reload, and Resume. The existing fresh-save unit test also verifies those empty
arrays. No real citizen was enrolled and no live world was replaced by this test.

## Local MAI voice synthesis

Ran all four existing `mai_tts` tests in the repository's Python environment.
Audio filtering and prerecorded lookup pass. New Chatterbox synthesis and batch
generation fail: neither Torch nor Chatterbox is installed in that environment.
The system Python also lacks both packages; the Python launcher lists only 3.14.
No voice model or replacement Python environment was downloaded or installed.
Dynamic local speech generation is therefore a confirmed missing capability,
not a verified feature. Prerecorded playback and the audio filter are available.

## Cloud model calls

No paid external model calls were made. Existing router tests provide local
coverage of provider selection and fallback, but do not prove live provider
credentials, availability, or model quality.

## Warnings and build checks

The production frontend and backend were rebuilt after the enrollment fix.
443 frontend logic tests and both TypeScript checks pass.
Large-chunk and mixed static/dynamic import warnings remain performance/loading
work, not observed startup failures. The installed Solara implementation falls
back to SameSite=Lax when requested over ordinary HTTP at 127.0.0.1; it still
serves the Observatory. Neither warning was hidden or disabled.

No commit or push was made. The local voice dependency gap and paid-cloud checks
remain explicit limitations; the core application assessment should not be read
as certification of those optional integrations.

Logs and the final browser artifacts are preserved at
`D:\Miraverse Archive\Reports\Remaining checks 2026-12-03`.
