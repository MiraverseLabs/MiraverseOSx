import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Beaker,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSearch,
  MessageSquare,
  PhoneCall,
  Radio,
  Shield,
  Terminal,
  Users,
} from 'lucide-react';
import {
  OUTCOME_OPTIONS_BY_PACKAGE,
  executeScenarioCommand,
  fetchScenarioCatalog,
  fetchScenarioInstances,
  type ScenarioCatalogSummary,
  type ScenarioPlayerProjection,
} from '@/lib/response-scenario-catalog';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import { buildInvestigationReview } from '@/lib/investigation-review';

interface DgaScenarioCasePanelProps {
  authority: DGAAuthorityContext;
  operatorKey: string;
  isAdmin: boolean;
  onLaunchTrace?: () => void;
}

const STATE_BADGES: Record<string, string> = {
  unknown: 'bg-[#edeaf6] text-[#4b4372] border-[#cfcddb]',
  affirmed: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  denied: 'bg-sky-50 text-sky-900 border-sky-300',
  conflicted: 'bg-amber-50 text-amber-900 border-amber-400',
};

export function DgaScenarioCasePanel({
  authority,
  operatorKey,
  isAdmin,
  onLaunchTrace,
}: DgaScenarioCasePanelProps) {
  const [catalog, setCatalog] = useState<ScenarioCatalogSummary[]>([]);
  const [instances, setInstances] = useState<ScenarioPlayerProjection[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [callQuestion, setCallQuestion] = useState('');
  const [interviewActorId, setInterviewActorId] = useState('');
  const [interviewQuestion, setInterviewQuestion] = useState('');
  const [presentedRecordIds, setPresentedRecordIds] = useState<string[]>([]);
  const [selectedOutcome, setSelectedOutcome] = useState('authorized_calibration_no_loss');
  const [supportingIds, setSupportingIds] = useState<string[]>([]);
  const [reportSummary, setReportSummary] = useState('');

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [pkgs, insts] = await Promise.all([
        fetchScenarioCatalog(authority.clearanceLevel, isAdmin),
        fetchScenarioInstances(authority.clearanceLevel, isAdmin),
      ]);
      setCatalog(pkgs);
      setInstances(insts);
      if (insts.length > 0 && (!activeId || !insts.some((i) => i.instanceId === activeId))) {
        setActiveId(insts[0].instanceId);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load scenario workspace.');
    }
  }, [authority.clearanceLevel, isAdmin, activeId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const active = instances.find((i) => i.instanceId === activeId) ?? instances[0] ?? null;

  useEffect(() => {
    if (!active) return;
    if (!interviewActorId && active.actors.length > 0) {
      setInterviewActorId(active.actors[active.actors.length > 1 ? 1 : 0].actorId);
    }
    const opts = OUTCOME_OPTIONS_BY_PACKAGE[active.packageId] ?? [];
    if (opts.length > 0 && !opts.some((o) => o.code === selectedOutcome)) {
      setSelectedOutcome(opts[0].code);
    }
    setSupportingIds(active.discoveredRecords.map((r) => r.recordId));
  }, [active?.instanceId]);

  const sendCmd = async (
    commandType: string,
    extra: Record<string, unknown> = {},
    successMsg?: string
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const resp = await executeScenarioCommand({
        commandType,
        instanceId: active?.instanceId,
        expectedRevision: active?.revision,
        clearanceLevel: authority.clearanceLevel,
        isAdmin,
        actorKey: operatorKey,
        ...extra,
      });
      if (resp.projection) {
        const proj = resp.projection;
        setInstances((prev) => [proj, ...prev.filter((x) => x.instanceId !== proj.instanceId)]);
        setActiveId(proj.instanceId);
        setSupportingIds(proj.discoveredRecords.map((r) => r.recordId));
      }
      if (successMsg) setNotice(successMsg);
    } catch (err: any) {
      setError(err?.message || `Command '${commandType}' rejected.`);
    } finally {
      setBusy(false);
    }
  };

  const review = active
    ? buildInvestigationReview({
        exhibits: active.discoveredRecords.map((r) => ({ id: r.recordId, title: r.title, kind: r.kind })),
        findings: active.submittedReportSummary
          ? [{ id: 'final', text: active.submittedReportSummary, supportingRecordIds: supportingIds }]
          : [],
        assertions: active.propositions.flatMap((p) =>
          p.assertions.map((a) => ({
            assertionId: a.assertionId,
            propositionId: a.propositionId,
            label: p.label,
            polarity: a.polarity,
            statement: a.statement,
            provenanceRecordId: a.provenanceRecordId,
            actorId: a.actorId,
            recordedAt: a.recordedAt,
            supersededBy: a.supersededBy,
          }))
        ),
        timeline: active.timelineEvents.map((ev) => ({
          id: ev.eventId,
          timestamp: ev.timestamp,
          label: `${ev.worldClockLabel} · ${ev.eventType}`,
          detail: ev.detail,
        })),
      })
    : null;

  return (
    <div className="space-y-4 font-sans text-[#1f1e30]">
      {/* Header & Launcher */}
      <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#4b4372]" />
              <span>Unified DGAOS Scenario, Dispatch &amp; Investigation Desk</span>
            </h3>
            <p className="text-[11px] text-[#5e5c7a]">
              Server-authoritative scenario lifecycle • Grounded caller &amp; witness dialogue • Provenance-linked assertions (Unknown / Affirmed / Denied / Conflicted)
            </p>
          </div>
          {instances.length > 0 && (
            <select
              aria-label="Active scenario instance"
              value={active?.instanceId || ''}
              onChange={(e) => setActiveId(e.target.value)}
              className="text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
            >
              {instances.map((i) => (
                <option key={i.instanceId} value={i.instanceId}>
                  {i.title} [{i.lifecycleStage}] (rev {i.revision})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {catalog.map((pkg) => (
            <div key={pkg.packageId} className="p-3 rounded bg-[#f8f7fb] border border-[#e0deea] space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold">{pkg.title}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#cfcddb]">
                  {pkg.originatingDivision}/{pkg.originatingSubunit}
                </span>
              </div>
              <div className="text-[11px] text-[#5e5c7a]">{pkg.summary}</div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void sendCmd(
                    'start_scenario',
                    { packageId: pkg.packageId, instanceId: undefined, expectedRevision: undefined },
                    `Queued scenario '${pkg.title}'.`
                  )
                }
                className="w-full py-1.5 rounded text-xs font-semibold bg-[#4f4d6d] hover:bg-[#3f3d59] text-white cursor-pointer disabled:opacity-50"
              >
                Queue Incident Call
              </button>
            </div>
          ))}
        </div>
      </div>

      {notice && (
        <div role="status" className="p-2.5 rounded bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-2.5 rounded bg-rose-50 border border-rose-300 text-xs text-rose-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {active && (
        <div className="space-y-4">
          {/* Status Strip */}
          <div className="bg-white border border-[#cfcddb] rounded p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{active.title}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#edeaf6] text-[#3a3363] border border-[#cfcddb]">
                STAGE: {active.lifecycleStage.toUpperCase()}
              </span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#cfcddb]">
                {active.location}
              </span>
              {active.linkedCaseId && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300">
                  {active.linkedCaseId}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy || active.reviewStatus === 'accepted' || active.reviewStatus === 'npc_resolved'}
                onClick={() => void sendCmd('npc_autonomous_step', {}, 'Off-shift NPC responders resolved the incident.')}
                className="px-2.5 py-1 rounded text-[11px] font-semibold bg-white border border-[#cfcddb] hover:bg-[#f0eff5] cursor-pointer disabled:opacity-50"
              >
                Simulate Off-Shift NPC Resolution
              </button>
            </div>
          </div>

          {/* 1. Intake Call & Response Dispatch Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Emergency Intake & Caller Dialogue */}
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e3ef] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4b4372] flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5" />
                  1. Emergency Intake — {active.initialReport.reportingParty}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f8f7fb] border border-[#cfcddb]">
                  CALL: {active.callStatus.toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-[#3a3852] bg-[#f8f7fb] p-2.5 rounded border border-[#e0deea]">
                {active.initialReport.summary}
              </p>

              <div className="flex flex-wrap gap-2">
                {active.callStatus !== 'connected' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendCmd('answer_call', {}, 'Connected emergency call.')}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#4f4d6d] text-white cursor-pointer"
                  >
                    Answer Call
                  </button>
                )}
                {!active.incidentLogged && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendCmd('log_incident', {}, 'Incident logged to DGA queue.')}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#edeaf6] text-[#2d2654] border border-[#cfcddb] cursor-pointer"
                  >
                    Log Incident
                  </button>
                )}
                {!active.linkedCaseId && (
                  <button
                    type="button"
                    disabled={busy || !active.incidentLogged}
                    onClick={() => void sendCmd('link_case', {}, 'Opened linked investigation case.')}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-white border border-[#cfcddb] hover:bg-[#f0eff5] cursor-pointer disabled:opacity-45"
                  >
                    Open &amp; Link Case
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!callQuestion.trim()) return;
                  void sendCmd('call_dialogue', { question: callQuestion.trim(), targetActorId: active.actors[0]?.actorId });
                  setCallQuestion('');
                }}
                className="flex gap-2"
              >
                <input
                  value={callQuestion}
                  onChange={(e) => setCallQuestion(e.target.value)}
                  placeholder="Ask caller (location, alert, door, repeat earlier)..."
                  disabled={active.callStatus !== 'connected' || busy}
                  className="flex-1 text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={active.callStatus !== 'connected' || busy}
                  className="px-3 py-1.5 rounded text-xs font-semibold bg-[#4f4d6d] text-white cursor-pointer disabled:opacity-50"
                >
                  Ask Caller
                </button>
              </form>
            </div>

            {/* Dispatch & Scene Progression */}
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e3ef] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4b4372] flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" />
                  2. Unit Dispatch &amp; Scene Reports
                </span>
                <span className="text-[10px] font-mono text-[#5e5c7a]">
                  {active.incidentLogged ? 'INCIDENT LOGGED' : 'LOG INCIDENT FIRST'}
                </span>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {active.units.map((u) => (
                  <div key={u.unitId} className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <strong>{u.callsign}</strong> <span className="text-[#5e5c7a]">({u.division})</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white border border-[#cfcddb]">
                          {u.status.replace('_', ' ')}
                        </span>
                        {u.available && u.onDuty && (
                          <button
                            type="button"
                            disabled={busy || !active.incidentLogged}
                            onClick={() => void sendCmd('dispatch_unit', { unitId: u.unitId }, `Dispatched ${u.callsign}.`)}
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-[#4f4d6d] text-white cursor-pointer disabled:opacity-45"
                          >
                            Dispatch
                          </button>
                        )}
                        {u.assignedIncidentId === active.instanceId && u.status !== 'cleared' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void sendCmd('advance_unit', { unitId: u.unitId }, `${u.callsign} status updated.`)}
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-emerald-700 text-white cursor-pointer"
                          >
                            {u.status === 'assigned' ? 'En Route →' : u.status === 'en_route' ? 'Arrive On Scene →' : 'Clear Scene'}
                          </button>
                        )}
                      </div>
                    </div>
                    {u.sceneReport && <div className="text-[11px] text-[#3a3852] italic">{u.sceneReport}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Evidence, Terminal Inspector, TRACE & Witness Interviews */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Evidence & Terminal */}
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e3ef] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4b4372] flex items-center gap-1.5">
                  <FileSearch className="w-3.5 h-3.5" />
                  3. Evidence, Provenance &amp; TRACE Lab
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy || !active.linkedCaseId || active.traceCompleted}
                    onClick={() => void sendCmd('request_trace', {}, 'TRACE examination completed and receipt logged.')}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#edeaf6] text-[#2d2654] border border-[#cfcddb] cursor-pointer disabled:opacity-45 flex items-center gap-1"
                  >
                    <Beaker className="w-3 h-3" />
                    <span>{active.traceCompleted ? 'TRACE Receipt Ready' : 'Request TRACE Exam'}</span>
                  </button>
                  {onLaunchTrace && (
                    <button
                      type="button"
                      onClick={onLaunchTrace}
                      className="px-2 py-1 rounded text-[11px] font-semibold bg-white border border-[#cfcddb] cursor-pointer"
                    >
                      Open TRACE UI
                    </button>
                  )}
                </div>
              </div>

              {active.availableRecordIdsToCollect.length > 0 && (
                <div className="p-2.5 rounded bg-[#faf9fd] border border-[#dcd9e8] space-y-1.5">
                  <div className="text-[11px] font-bold text-[#4b4372]">Available for Collection:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {active.availableRecordIdsToCollect.map((entry) => {
                      const [rid, title] = entry.split('|');
                      return (
                        <button
                          key={rid}
                          type="button"
                          disabled={busy}
                          onClick={() => void sendCmd('collect_record', { recordId: rid }, `Collected '${title}'.`)}
                          className="px-2.5 py-1 rounded text-xs font-semibold bg-[#4f4d6d] text-white cursor-pointer"
                        >
                          + Collect {title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {active.discoveredRecords.map((rec) => (
                  <div key={rec.recordId} className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong>{rec.title}</strong>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#cfcddb]">{rec.kind}</span>
                    </div>
                    <div className="text-[10px] font-mono text-[#676582]">{rec.provenance}</div>
                    <p className="text-[#3a3852]">{rec.summary}</p>
                    <pre className="text-[10px] font-mono bg-[#1f1e30] text-[#e8e6f4] p-2 rounded overflow-x-auto">
                      <Terminal className="w-3 h-3 inline mr-1" />
                      {rec.simulatedContent}
                    </pre>
                  </div>
                ))}
                {active.discoveredRecords.length === 0 && (
                  <p className="text-xs text-[#676582]">
                    No exhibits collected yet. Dispatch a unit to the scene to unlock initial archive logs and work orders.
                  </p>
                )}
              </div>
            </div>

            {/* Witness Interviews & Grounded Transcript */}
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e3ef] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4b4372] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  4. Witness Interviews &amp; Disclosed Statements
                </span>
              </div>

              <div className="flex flex-wrap gap-2 items-center">
                <select
                  aria-label="Interview witness"
                  value={interviewActorId}
                  onChange={(e) => setInterviewActorId(e.target.value)}
                  className="text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                >
                  {active.actors.map((a) => (
                    <option key={a.actorId} value={a.actorId}>
                      {a.name} ({a.role})
                    </option>
                  ))}
                </select>
                {active.discoveredRecords.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {active.discoveredRecords.map((r) => {
                      const checked = presentedRecordIds.includes(r.recordId);
                      return (
                        <button
                          key={r.recordId}
                          type="button"
                          onClick={() =>
                            setPresentedRecordIds((prev) =>
                              checked ? prev.filter((x) => x !== r.recordId) : [...prev, r.recordId]
                            )
                          }
                          className={`text-[10px] px-2 py-0.5 rounded border cursor-pointer ${
                            checked ? 'bg-[#4f4d6d] text-white border-[#4f4d6d]' : 'bg-white border-[#cfcddb]'
                          }`}
                        >
                          Present: {r.recordId}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!interviewQuestion.trim() || !interviewActorId) return;
                  void sendCmd('interview_actor', {
                    targetActorId: interviewActorId,
                    question: interviewQuestion.trim(),
                    presentedRecordIds,
                  });
                  setInterviewQuestion('');
                }}
                className="flex gap-2"
              >
                <input
                  value={interviewQuestion}
                  onChange={(e) => setInterviewQuestion(e.target.value)}
                  placeholder="Ask witness (door, calibration, badge, manifest)..."
                  disabled={busy}
                  className="flex-1 text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                />
                <button type="submit" disabled={busy} className="px-3 py-1.5 rounded text-xs font-semibold bg-[#4f4d6d] text-white cursor-pointer">
                  Question
                </button>
              </form>

              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {[...active.conversationTurns].reverse().map((t) => (
                  <div key={t.turnId} className="p-2 rounded bg-[#f8f7fb] border border-[#e5e3ef] text-xs space-y-0.5">
                    <div className="flex justify-between text-[10px] text-[#5e5c7a]">
                      <span className="font-bold text-[#4b4372]">[{t.channel.toUpperCase()}] {t.actorName}</span>
                      <span className="font-mono">tier: {t.sourceTier}</span>
                    </div>
                    <div className="text-[#5e5c7a]">Q: {t.question}</div>
                    <div className="text-[#1f1e30] font-medium flex items-start gap-1">
                      <MessageSquare className="w-3 h-3 mt-0.5 shrink-0 text-[#4b4372]" />
                      <span>{t.reply}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Four-State Assertion Matrix, Timeline & Formal Report Submission */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e3ef] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4b4372] flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5" />
                  5. Structured Assertions (4-State Review)
                </span>
                {review && (
                  <span className="text-[10px] font-mono text-[#5e5c7a]">
                    {review.conflictCount} conflict(s) · {review.unknownCount} unknown
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {active.propositions.map((p) => (
                  <div key={p.propositionId} className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong>{p.label}</strong>
                      <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${STATE_BADGES[p.state]}`}>
                        {p.state}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5e5c7a]">
                      {p.subject} → {p.relation} → {p.obj} (Affirm: {p.affirmCount}, Deny: {p.denyCount})
                    </div>
                    {p.assertions.map((a) => (
                      <div key={a.assertionId} className="text-[11px] pl-2 border-l-2 border-[#cfcddb] text-[#3a3852]">
                        [{a.polarity.toUpperCase()} · {a.sourceKind} · {a.provenanceRecordId}] {a.statement}
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Chronological Activity */}
              <div className="pt-2 border-t border-[#e5e3ef] space-y-1">
                <div className="text-[11px] font-bold text-[#4b4372] flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Timeline &amp; Audit Events ({active.timelineEvents.length})
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {[...active.timelineEvents].reverse().map((ev) => (
                    <div key={ev.eventId} className="text-[11px] p-1.5 rounded bg-[#faf9fd] border border-[#eceaf4] flex justify-between gap-2">
                      <span><strong>[{ev.eventType}]</strong> {ev.detail}</span>
                      <span className="font-mono text-[10px] text-[#676582] shrink-0">{ev.worldClockLabel}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Formal Findings & Disposition Submission */}
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e3ef] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4b4372]">
                  6. Formal Findings &amp; Case Disposition
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#edeaf6] border border-[#cfcddb]">
                  REVIEW: {active.reviewStatus.toUpperCase()}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <label className="block font-semibold text-[#5e5c7a]">Substantiated Disposition</label>
                <select
                  value={selectedOutcome}
                  onChange={(e) => setSelectedOutcome(e.target.value)}
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-2"
                >
                  {(OUTCOME_OPTIONS_BY_PACKAGE[active.packageId] ?? []).map((opt) => (
                    <option key={opt.code} value={opt.code}>{opt.label}</option>
                  ))}
                </select>

                <label className="block font-semibold text-[#5e5c7a]">Attached Supporting Exhibits</label>
                <div className="flex flex-wrap gap-1.5">
                  {active.discoveredRecords.map((r) => {
                    const checked = supportingIds.includes(r.recordId);
                    return (
                      <button
                        key={r.recordId}
                        type="button"
                        onClick={() =>
                          setSupportingIds((prev) =>
                            checked ? prev.filter((x) => x !== r.recordId) : [...prev, r.recordId]
                          )
                        }
                        className={`text-[11px] px-2 py-1 rounded border cursor-pointer ${
                          checked ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-white border-[#cfcddb]'
                        }`}
                      >
                        {checked ? '✓ ' : ''}{r.title}
                      </button>
                    );
                  })}
                </div>

                <label className="block font-semibold text-[#5e5c7a]">Formal Report Summary</label>
                <textarea
                  rows={3}
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder="Summarize verified evidence, document conflicting witness observations, and state case conclusion..."
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded p-2"
                />

                <button
                  type="button"
                  disabled={busy || active.reviewStatus === 'accepted'}
                  onClick={() =>
                    void sendCmd(
                      'submit_report',
                      {
                        outcomeCode: selectedOutcome,
                        supportingRecordIds: supportingIds,
                        reportSummary,
                      },
                      'Formal report accepted and persisted to DGA records & Living World!'
                    )
                  }
                  className="w-full py-2 rounded text-xs font-bold bg-[#4f4d6d] hover:bg-[#3f3d59] text-white cursor-pointer disabled:opacity-50"
                >
                  {active.reviewStatus === 'accepted' ? 'Report Accepted & Case Resolved' : 'Submit Substantiated Report'}
                </button>
              </div>

              {active.latestShiftSummary && (
                <div className="p-3 rounded bg-emerald-50 border border-emerald-300 text-xs space-y-1">
                  <div className="font-bold text-emerald-900">
                    Persisted Shift Evaluation (+{active.latestShiftSummary.meritAwarded} Institutional Merit)
                  </div>
                  <div className="text-emerald-800">{active.latestShiftSummary.feedback}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
