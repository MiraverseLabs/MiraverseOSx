# DGAOS implementation upgrades — December 6, 2026

Implemented against the existing DGAOS architecture and the [implementation audit](dgaos-implementation-audit-2026-12-06.md). Shield, Eyes, Blackout, the independent Armed Forces branches, and sovereign Royal Guards retain their established structure.

## Delivered changes

| Audit findings | Implemented behavior |
| --- | --- |
| F01–F03: communications actions, authored payloads, persistence and disconnected notifications | A shared communications engine now persists contacts, drafts, templates, sent/incoming cables, channel messages, replies, read/archive state and delayed/reply/keyword triggers in the agency save. Unsupported actions return errors. Sending a reusable template preserves the template. Cable notifications and the inbox project the same stable message IDs; messages retain originating case/thread references. Trigger delivery runs from the agency tick and catches up when communications are reopened. Failed writes retain the preceding saved state. |
| F04: unsafe duty progression and repeat merit | Native duty changes validate transitions, require reports/revision notes, reject overlapping active orders and require independent supervisory approval. Status and merit commit together in an SQLite write transaction. Approval retries and duplicate qualification grants cannot issue repeated merit. HTTP personnel writes cannot grant clearance above the acting officer's authority; self-promotion is rejected. Directive writes require executive authority. |
| F05–F06: narrow archives and inconsistent access copy | Classified Archives now searches authorized records and exposes classification/type filters, a record list, full document details, originating dossiers, authorized text exports, print output, access-review requests and durable retrieval history. Secret/L3, Top Secret/L4 and Special Access/L5 follow the existing rules. Access requests are correspondence; they do not automatically change clearance. |
| F07: inconsistent case statuses | Bureau filters, briefing counts and shell active-case counts use the existing canonical status normalizer. Both legacy `Active` and canonical `ACTIVE` records remain visible. |
| F08: fixture-only intelligence tools | The Intelligence Desk now searches the selected case's recorded documents, evidence, interviews and communications. SIGINT review uses those sources. The cipher workbench transforms recorded text and saves source-linked hypotheses. Watchlists use recorded case subjects, the graph uses the existing relationship board, and the map shows recorded incidents/world advisories rather than claiming live satellite imagery. Assessments reject references outside the case and preserve uncertainty. |
| F09: initial coworker roster | The roster now reads authorized native service records, active duty assignments and availability. For exact canonical citizen/MAID matches, it shows actual Living World activity, realm and energy. Service-only records are identified as such. Existing current institutional character profiles can be registered explicitly; archived/retired subjects are excluded. |
| F10: local activity presented as native world behavior | `/api/dga/work` exposes relevant canonical sources, actual native hazard/security events, personnel, duties and stable source/citizen/case links. Authorized officers can issue linked work. Registered Living World coworkers can perform bounded source reviews on shared world time, submit reports and return to availability; supervisors approve separately. Approval emits a native completion event. The map consumes native source events. Invented ambient completion headlines were removed. |
| F11: limited search and weak record navigation | Global search now includes authorized documents, evidence, interviews, findings, task descriptions, messages, native duty reports, canonical library material and service personnel. A result opens the exact record with its source and dossier link. Entity results select the relevant entity in the registry. |
| F12: transient evidence photos | TRACE photo upload/list/delete now uses the durable evidence record and preserves payload plus metadata across reload. Upload completion waits for the save; failures are surfaced. Concurrent TRACE initialization is deduplicated, and browser module copies share one lab store. |

## Connected professional work and content

Assignments now includes Duty orders, Agency sources, and the existing Case tasks views. Canonical DGA missions/documents, established subunit mandates, branch readiness work, eight sovereign-guard liaison reviews, ratified directives and native world alerts can become source-linked duties. Mandate/branch/liaison reviews are repeatable by world day, while intake retries retain one order for the same source and assignee.

Creating a dossier from a duty retains its source and citizen references and persists the native case link. Subsequent report/status receipts update the linked dossier, case task and communications thread. Reports and supervisory revisions remain available across reloads.

Briefings now includes durable watch handovers, pending supervisory reviews and links to outstanding cases. Ending a shift stores the completed session and handover before starting a new session. Existing work boards, legal stages, TRACE workflows and dispatch remain in place.

The Royal Guard work is liaison and review work, preserving voluntary coordination and realm-retained command. Optional magic remains optional. No player account was created and no Administrator identity or progress was transferred.

## Interface verification

The repaired work surfaces use shared theme tokens, readable controls and record typography, wrapping toolbars, and container-based layouts. Archive-specific controls replace the unrelated dossier toolbar when the archive is selected. The archive uses both columns at 720px and stacks below 600px. Legacy compact heading overrides and inconsistent workstation button backgrounds were corrected; the missing display-font URL now uses the established installed fallback stack.

Browser checks exercised 720px and 1024px archive child windows without horizontal overflow. Captured and inspected previews:

- [720px archive workspace](../output/previews/dga-archives-720.png)
- [1024px archive workspace](../output/previews/dga-archives-1024.png)

## Frontend logic checks

`npm test` from `frontend`: **477 passed, 0 failed**. New checks cover authored communications, durable projections, trigger replay, reusable templates, failed writes, classification, source records and deterministic text transforms.

## Browser workflow checks

`npx playwright test dga-upgrades.spec.ts operations.spec.ts`: **5 passed**:

1. Draft/send/reply/contact/archive persistence after reopening DGAOS.
2. Real archive retrieval, exact-source search and durable handovers, with narrow-window checks.
3. Cipher assessments citing the original exhibit and evidence-photo persistence after reload.
4. Emergency call → investigation → linked interview/legal records.
5. Finalized TRACE report → originating DGA request, retaining exhibit IDs.

These browser checks isolate network services. They validate the active local interceptors and application workflows rather than calling the user's live save backend.

## Native institutional checks

`dotnet run --project tests/DgaInstitutionalTests/DgaInstitutionalTests.csproj --artifacts-path <isolated directory>`: **68 checks passed**.

The integration checks use an SQLite backup of the canonical database in a temporary directory. They register an existing canonical agency citizen, ingest a native security event, issue a coworker review, advance shared world time, receive the source-grounded report, approve it independently, verify one reward/event on retry, and reload the persistent links. They also cover invalid transitions, self-promotion, overlapping duties, restricted sources and repeated qualification awards.

## Native scenario checks

`dotnet run --project tests/DgaScenarioTests/DgaScenarioTests.csproj --artifacts-path <isolated directory>`: **28 checks passed**, including discovery/clearance boundaries, assertions, report evaluation, command idempotency, reload and unattended scenario response.

## TypeScript and production build

`npm run typecheck`: passed. Vite production build: passed within the existing JavaScript budgets. An isolated build is available under `output/dgaos-upgrade-build`; the normal frontend build also updates `wwwroot` for the application build workflow.

Existing build notices remain for chart/vendor chunk circularity and mixed static/dynamic postal imports. The missing DGA display-font asset notice has been removed.

## Runtime boundaries

- Restart/rebuild the native MiraverseOSx app/backend to load the new C# routes, additive `DgaWorkLinks` schema and background work hook. The running backend was preserved while verification used isolated build directories. Rebuilding the native app copies the updated `wwwroot` into its runtime output.
- NPC automation performs explicitly labeled desk reviews. It does not manufacture field inspection evidence, certify forensic findings or complete an unrelated WORKNET mission.
- Directives now feed implementation work and accurate persistence feedback. Budget/strategic outcome text is not silently applied as an invented economic formula.
- Cached native data is labeled when the native service is unavailable. Local casework and durable communications remain usable.
- Existing saves initialize the optional professional-work/directory fields on use. The canonical database inspection/library remains read-only; native work links are additive in the save database. Production account creation and bulk roster replacement are outside these changes.

All changes remain uncommitted for review.

## Government workspace follow-up

The user's screenshot exposed a missed screen: Government still displayed the fixture-based Presidential Daily Brief inside a narrow centered card. The active Government component now receives authorized agency state and uses accepted cases, recorded findings/documents, agency cables, actual directives and handover/action logs. Unrecorded conclusions, fixed tactical options, fabricated risk scores and cabinet dialogue are no longer presented as current operations.

The screen now uses a full-width case index / briefing / next-actions layout, 16px body copy, a high-contrast header, responsive navigation and independent scrolling. Host heading/main resets are explicitly contained. Native ledger failures are visible and preserve authored directive drafts.

TypeScript and the normal production build passed. The expanded focused browser suite passed **6 workflows**, including all Government sections, failed-save draft retention, actual source content, computed font/contrast checks and 720px/1024px layouts. Captured previews: [wide](../output/previews/dga-government-wide.png), [1024px](../output/previews/dga-government-1024.png), [720px](../output/previews/dga-government-720.png).

## Stacked header correction

The user clarified that the main issue was the desktop bar, Agency Command Center titlebar and DGAOS toolbar stacking above the workspace. Maximized DGAOS now removes the outer Agency Command Center row and the persistent DGAOS toolbar. A maximized internal workspace also omits its duplicate title row. Restored windows retain draggable titlebars.

Agency controls are available through **Agency tools** in the existing dock. Internal window restore/minimize/close and split/cascade controls are grouped under **Windows**. The desktop window controls use a shared chrome slot in the same dock. The global desktop bar remains.

The DGA/diagnostics browser suite passed **8 workflows**. A targeted rerun passed both the chrome/window-control lifecycle and the emergency-call investigation workflow. Checks explicitly cover outer and internal maximize/restore, native minimize/reopen/close, keyboard dismissal and tools access. TypeScript, the line-ending-aware diff check and production build passed. A broader exploratory run hit an older Home-layout fixture and a transient emergency-call timeout; the relevant emergency-call rerun passed, and the legacy Home fixture was not counted as successful validation.

[Preview of the reduced header stack](../output/previews/dga-unified-chrome.png).
