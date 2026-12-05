# DGA Institutional Canon Reconciliation

## Goal
Restore the established DGA subunit names and original responsibilities across MiraverseOSx without changing identifiers, relationships, saved progress, or working gameplay. Keep unapproved additions marked provisional. Do not add features or redesign interfaces.

## Context from investigation
- The **only source-code drift** is the static catalog in `LivingWorld/Dga/DgaInstitutionalModels.cs:147-158` (`DgaInstitutionalCatalog.DgaSubunits`). All eight entries carry drifted names and mandates.
- Already canon-correct (no change needed), verified by search:
  - `docs/meridion-world-bible.html:1249` (approved in-repo canon, names + mandates).
  - `frontend/src/db/miraverseDb.ts:280-290` (`DGA_DIVISIONS`).
  - `frontend/src/data/missions.json`, `frontend/src/data/broad-street-assignment.json` (use correct names).
  - `frontend/src/mai/maiActionRegistry.ts:177` (codes only).
  - `frontend/src/data/careers.json` (codes only, e.g. "Senior SIGINT & TRACE Inspector").
  - `docs/dgaos-unified-design-decisions.md:19` (codes only).
  - `data/dga-scenarios.json`, `LivingWorld/Dga/Scenario/*` (codes only: RRB/CIIS/ETG; codes unchanged).
  - `LivingWorld/Dga/DgaInstitutionalService.cs` seed records (store codes `PSD`/`Blackout`, not names).
  - No `.sql` seed stores subunit names; `DgaServiceRecords.Subunit` stores codes. **No DB migration required.**
- `tests/DgaInstitutionalTests/Program.cs` has no canon-name assertions today (gap to close).
- No downstream consumer hardcodes the old mandate strings (grep for "Crisis Containment", "Rapid Response Brigade", "Protective Services Division", "Tactical Logistics Group", "Aetheric Telemetry Intelligence", "Geopolitical Analysis", "Civic Intelligence" found only the model file).

## Decisions
1. **Codes, parent divisions, minClearance, and flags are preserved exactly** (SOC/RRB/PSD/ETG→Shield; SIGINT/HUMINT/RGA/CIIS→Eyes; Blackout unchanged). This protects identifiers, relationships, and saves.
2. **Names** use the exact established names from the task/World Bible.
3. **Mandate text** adopts the World Bible wording (the approved in-repo canon) so there is a single source of truth. The task brief's wording is substantively equivalent; if the brief's phrasing is preferred it is a one-line-per-entry change.
4. **HUMINT name** keeps the dual code in the string to preserve CIVINT: `Human Intelligence / Cultural Intelligence (HUMINT / CIVINT)`.
5. **Out of scope (separate items, not part of this task):** the `DgaInstitutionalService.cs:734-735` query-parameter `clearance`/`isAdmin` authorization fix; CI backend-test expansion; large-file refactors; simulation/data-ownership consolidation; legacy Python review.

## Exact edit (single file)
`LivingWorld/Dga/DgaInstitutionalModels.cs` — replace the `DgaSubunits` array (lines 147-158) with:

```csharp
    public static readonly SubunitCatalogEntry[] DgaSubunits =
    {
        new("SOC", "Strategic Operations Command", "Shield", "Mission planning and cross-realm defense coordination.", 3),
        new("RRB", "Rapid Response Bureau", "Shield", "Mobile strike units for containment breaches and active hazards.", 2),
        new("PSD", "Protective Security Detail", "Shield", "VIP escort, convoy security, and institutional asset defense.", 2),
        new("ETG", "Experimental Tactics Group", "Shield", "Prototype tech integration and non-standard combat protocols.", 2),
        new("SIGINT", "Signals Intelligence", "Eyes", "Terminal traffic decryption and anomaly monitoring.", 3),
        new("HUMINT", "Human Intelligence / Cultural Intelligence (HUMINT / CIVINT)", "Eyes", "Deep-cover operatives and cultural sentiment surveillance.", 3),
        new("RGA", "Research & Analysis", "Eyes", "Strategic threat modeling and cross-realm predictive analysis.", 2),
        new("CIIS", "Counter Intelligence & Internal Security", "Eyes", "Treason suppression and institutional integrity enforcement.", 4),
        new("Blackout", "Blackout Team (Joint Shield + Eyes Special Unit)", "Blackout", "Five-agent joint special operations unit operating under strict compartmentalized authorization.", 5, IsWorkingName: false, IsRestricted: true)
    };
```

Before → after (name / mandate):
- SOC: `Special Operations & Crisis Containment` → `Strategic Operations Command`; mandate → `Mission planning and cross-realm defense coordination.`
- RRB: `Rapid Response Brigade` → `Rapid Response Bureau`; mandate → `Mobile strike units for containment breaches and active hazards.`
- PSD: `Protective Services Division` → `Protective Security Detail`; mandate → `VIP escort, convoy security, and institutional asset defense.`
- ETG: `Emergency & Tactical Logistics Group` → `Experimental Tactics Group`; mandate → `Prototype tech integration and non-standard combat protocols.`
- SIGINT: `Signals & Aetheric Telemetry Intelligence` → `Signals Intelligence`; mandate → `Terminal traffic decryption and anomaly monitoring.`
- HUMINT: `Human & Civic Intelligence (HUMINT / CIVINT)` → `Human Intelligence / Cultural Intelligence (HUMINT / CIVINT)`; mandate → `Deep-cover operatives and cultural sentiment surveillance.`
- RGA: `Realm Geopolitical Analysis` → `Research & Analysis`; mandate → `Strategic threat modeling and cross-realm predictive analysis.`
- CIIS: `Counter-Intelligence & Internal Security` → `Counter Intelligence & Internal Security`; mandate → `Treason suppression and institutional integrity enforcement.`

## Regression tests (lock the canon)
Add a canon-lock block near the top of `tests/DgaInstitutionalTests/Program.cs` (before the clearance-gate checks), asserting via `DgaInstitutionalCatalog.DgaSubunits`:
- Count is 9 (8 subunits + Blackout).
- For each code, `Name` and `Mandate` equal the exact strings above.
- Parent divisions and `MinClearance` unchanged (SOC 3, RRB 2, PSD 2, ETG 2, SIGINT 3, HUMINT 3, RGA 2, CIIS 4, Blackout 5).
- Blackout remains `IsRestricted == true` and `IsWorkingName == false`.
- Royal Guard / knight-order entries remain untouched (no name changes there).

Optional (frontend guard, only if desired): a small `frontend/tests/*.test.mjs` asserting `DGA_DIVISIONS` in `miraverseDb.ts` matches the same eight names. Not required for this task.

## Validation
Run from repo root (backend is a console app; use `dotnet run`):
1. `dotnet run --project tests/DgaInstitutionalTests` → all pass (includes new canon-lock).
2. `dotnet run --project tests/DgaScenarioTests` → all pass (codes unchanged).
3. `dotnet run --project tests/MaiBackendTests` → passes (it compiles the shared model).
4. Frontend (no source change, regression only): `cd frontend; npm run typecheck; npm test`.
5. `git diff` review confirms only the model file + test file changed.

## Risks
- Minimal. Catalog is static and served via API; no persistence or schema impact.
- Only theoretical risk is an external consumer parsing the old mandate strings; search found none in-repo.

## Reconciliation report (to produce after implementation)
- List the 8 corrected entries (code, old→new name).
- Confirm 0 changes to codes, divisions, clearances, flags, DB schema, saved data.
- Confirm all other reviewed surfaces were already canon-compliant.
- State test results and that only two files changed.

## Open questions
- None blocking. Only minor: mandate wording source (World Bible chosen as default; switch to task-brief phrasing on request).