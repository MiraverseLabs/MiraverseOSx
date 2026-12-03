# MiraverseOSx folder review — 2026-12-02

Reviewed `D:\MiraverseOSx` across its frontend, backend, simulation, scripts,
configuration, assets, documentation, optional prototype project, and local output.
Used a filesystem inventory, tracked-file duplicate hashes, source-reference
searches, Knip analysis, builds, existing tests, and a read-only database audit.
This was a repository maintenance review, not a line-by-line security audit.

## Cleanup completed

- Removed unused root npm dependencies: Bootstrap, React Query, GSAP, and PixiJS.
  The root now installs the `concurrently` launcher. Frontend Bootstrap,
  React Bootstrap, shared component dependencies, and lockfile remain intact.
- Archived standalone `prototypes/`, unused Azure Data Factory `publish_config.json`,
  and the unreferenced EPS source under `frontend/public/icons/Icon set 1/`.
  Archiving the EPS removes about 5.63 MiB from future static deployments.
- Archived both temporary frontend verification builds, the Hypothesis cache,
  and this review's raw analysis/test logs. Added cache ignore rules.
- Corrected all ten editorial font URLs so Vite emits and references the fonts
  in production CSS. The fonts existed; their imported CSS URLs were unresolved.
- Restored the approved species JSON's original LF bytes and added a Git
  attribute preventing line-ending conversion. Its bytes exactly match HEAD
  and the existing approved SHA-256; no species data or manifest hash changed.
- Fixed `npm run test:skills` to locate the validators in their existing bundle.
- Fixed the embedded-content test fixture to name its eight inserted columns;
  the canonical Characters schema now has thirteen columns.
- Corrected the archive utility's printed restore command.
- Updated stale Express metadata and environment port guidance to match the
  .NET host, Vite frontend, Living World, and MAI TTS services.
- Made the visual-media importer's repository root follow its own location
  instead of writing to the obsolete Desktop checkout. The importer was not run.
- Documented root and frontend installation commands in the README.

## Archive and restoration

This review archived **2,379 files / 194.12 MiB** to:

`D:\Miraverse Archive\Archived files\Folder review 2026-12-02`

Files retain their repository-relative paths below `files/`. SHA-256 values were
recorded before each move and verified afterward in `Manifest.jsonl`.
Restore an archived path by copying it back to the same repository-relative path,
or restore the whole batch using the existing utility:

```powershell
python maintenance/project-cleanup.py --restore "D:\Miraverse Archive\Archived files\Folder review 2026-12-02\Manifest.jsonl"
```

The utility skips destinations that already exist. The earlier standalone
Bootstrap archive remains separately at
`D:\Miraverse Archive\Archived files\Bootstrap standalone 2026-12-02` (44 files).

Raw check logs and the Knip JSON report are in the batch's `files/output/` folder.

## Validation

| Check | Result |
| --- | --- |
| Frontend Node tests | 443 passed |
| TypeScript | Passed |
| Strictness ratchet | Passed; 211 implicit anys, baseline 219 |
| Frontend production build | Passed; all ten fonts emitted and referenced |
| Archived EPS excluded from production output | Verified |
| Backend build | Passed; zero warnings/errors |
| AI-routing executable | 15 checks passed |
| Python script tests, including skill validators | 28 passed |
| Standalone `npm run test:skills` | 8 passed |
| Simulation discovery | 70 tests: 62 passed, 8 skipped without proxy harness |
| .NET-to-Python proxy tests, with harness built and configured | All 8 passed |
| Live database read-only audit | Integrity OK; zero foreign-key violations |
| Git whitespace check | Passed |

No browser gameplay walkthrough or MAI voice synthesis test was performed.
Production output was built in an isolated directory and archived afterward.
No commit or push was made.

## Retained deliberately

- Live databases, WAL files, backups, virtual environment, installed application
  dependencies, model artwork, rigging files, and source registries.
- Casepacks, reports, and screenshots referenced by documentation or browser tests.
- The optional terminal orchestrator: the README identifies it as a standalone
  prototype; it is not part of the main startup flow.
- Mirrored voice recordings: source/benchmark files and deployed public copies
  serve separate purposes. Image aliases were also retained to preserve URLs.
- Shared UI components, generated character collections, and authored modules.
  Knip flagged 73 files, 202 exports, 194 types, and 12 duplicate exports; these
  are review candidates, not proof that authored content or reusable primitives
  should be deleted. Its seven dependency flags are imported by retained UI
  source files, so those frontend dependencies remain installed.
- Existing large-chunk and mixed static/dynamic import build warnings. Resolving
  these requires deliberate loading changes beyond routine folder cleanup.
- The media importer's historical upload directory is still specific to its
  original input set; replace it before importing a different source pack.

The largest retained local data group was deliberate database backups
(about 163 MiB). No database migration, data exporter, or asset importer was run.
