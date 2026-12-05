# DGAOS Unified Gameplay — Reference & Design Decisions Record

**Baseline Project:** `D:\MiraverseOSx` (MiraverseLabs/MiraverseOSx, inspected December 5, 2026)  
**Scope:** Original MiraverseOSx implementation adapting architectural and gameplay patterns inspired by **OFFSET**, **OpenCase**, and **Console 911**. Zero third-party source code, assets, fictional characters, UI clones, or external package dependencies were copied or vendored.

## Design Adaptations & Boundaries

1. **OFFSET-Inspired Interconnected Investigation Workspace**
   - Adapted into DGAOS Operations (`frontend/src/dgaos/components/dga/dga-operations-workspace.tsx` and `investigation/dga-scenario-case-panel.tsx`) and existing **TRACE** lab integration.
   - Provides evidence collection with explicit provenance/chain-of-custody, terminal log & simulated record inspection, timeline tracking, 4-state assertion review (`investigation-review.ts`), and formal substantiated report submission.
2. **OpenCase-Inspired Scenario Authority, Validation & Four-State Assertions**
   - Implemented natively on the server in C#/.NET (`LivingWorld/Dga/Scenario/DgaScenarioModels.cs`, `DgaScenarioValidator.cs`, `DgaScenarioEngine.cs`) backed by `data/dga-scenarios.json` and SQLite persistence in `%LOCALAPPDATA%\MiraverseOSx\world-saves.db`.
   - Enforces strict **player-safe projections**: private canonical truth, unrevealed actor facts, and locked exhibits never leave the server in API DTOs or logs.
   - Evaluates propositions deterministically into four states (`unknown`, `affirmed`, `denied`, `conflicted`), ensuring `unknown` is never conflated with `denied` and conflicting witness accounts remain preserved in history.
3. **Console 911-Inspired Persistent Dispatch & Three-Tier Grounded Dialogue**
   - Connects intake calls, unit availability (`onDuty`, `available`, `assigned`, `en_route`, `on_scene`, `cleared`), autonomous off-shift NPC unit resolution (`npc_autonomous_step`), and shift evaluation summaries logged to the Native Living World Engine.
   - Implements a shared 3-tier dialogue router (`frontend/src/dgaos/lib/dialogue-selection.ts` integrated via `operations-dialogue.ts`): narrow scripted intents & repeat consistency -> bounded isolated expiring cache -> grounded AI fact-ID selection with deterministic local fallback.
4. **DGA Institutional Continuity**
   - Preserves existing DGAOS roles, clearances, TRACE lab views, **Shield** (`SOC`, `RRB`, `PSD`, `ETG`), **Eyes** (`SIGINT`, `HUMINT/CIVINT`, `RGA`, `CIIS`), **Blackout Team**, **Joint Defense Command**, **Armed Forces**, and **Federated Royal Guard & Chivalric Liaison**.
