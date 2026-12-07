"use client";
import "../../../styles/government-workspace.css";
import React, { useEffect, useState } from "react";
import {
  Landmark,
  FileText,
  Vote,
  Radio,
  Shield,
  History,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import type { DGAState } from "@/lib/dga-types";
import type { DGAAuthorityContext } from "@/lib/dga-permissions";
import { hasRequiredClearance } from "@/lib/dga-permissions";
import { normalizeCaseStatus } from "../../../data/seed/cases";
import { professionalWorkOf } from "@/lib/agency-records";
import {
  fetchGovernmentDirectives,
  saveGovernmentDirective,
  type GovernmentDirectiveRecord,
} from "@/lib/dga-institutional-client";

type Section = "briefing" | "decisions" | "cables" | "risk" | "transcript";
interface DgaGovernmentHubProps {
  state: DGAState;
  authority: DGAAuthorityContext;
  citizenKey?: string;
  onOpenCase?: (caseId: string) => void;
  onNavigateTab?: (tab: string) => void;
}
export function DgaGovernmentHub({
  state,
  authority,
  citizenKey,
  onOpenCase,
  onNavigateTab,
}: DgaGovernmentHubProps) {
  const [section, setSection] = useState<Section>("briefing");
  const [selectedId, setSelectedId] = useState(state.activeCaseId || "");
  const [directives, setDirectives] = useState<GovernmentDirectiveRecord[]>([]);
  const [connection, setConnection] = useState("Loading directive ledger…");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [ministry, setMinistry] = useState("Department of Global Affairs");
  const [impact, setImpact] = useState("");
  const [targets, setTargets] = useState<string[]>(["Shield", "Armed Forces"]);
  const cases = state.cases
    .filter((c) => normalizeCaseStatus(c.status) !== "AVAILABLE")
    .map((c) => ({
      ...c,
      documents: c.documents.filter((d) =>
        hasRequiredClearance(authority, d.classification),
      ),
    }));
  const selected =
    cases.find((c) => c.id === selectedId) ||
    cases.find((c) => c.id === state.activeCaseId) ||
    cases[0];
  const pending = cases.flatMap((c) =>
    c.tasks.filter((t) => !t.completed).map((t) => ({ ...t, caseId: c.id })),
  );
  const cables = state.communications.filter((m) => m.status !== "ARCHIVED");
  const work = professionalWorkOf(state);
  const logs = [
    ...cases.flatMap((c) =>
      c.timeline.map((t) => ({
        id: t.id,
        timestamp: t.timestamp,
        title: t.description,
        actor: t.actor,
        source: c.id,
        caseId: c.id,
      })),
    ),
    ...work.handovers.map((h) => ({
      id: h.id,
      timestamp: h.timestamp,
      title: h.notes,
      actor: h.actor,
      source: "Watch handover",
      caseId: "",
    })),
  ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const refresh = async () => {
    try {
      const rows = await fetchGovernmentDirectives();
      setDirectives(rows);
      setConnection("Native directive ledger connected");
    } catch {
      setConnection(
        "Directive ledger unavailable · showing last loaded records",
      );
    }
  };
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const rows = await fetchGovernmentDirectives();
        if (active) {
          setDirectives(rows);
          setConnection("Native directive ledger connected");
        }
      } catch {
        if (active)
          setConnection(
            "Directive ledger unavailable · case briefings remain available",
          );
      }
    };
    void load();
    const timer = setInterval(() => void load(), 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const save = async (record: Partial<GovernmentDirectiveRecord>) => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const saved = await saveGovernmentDirective(record, { citizenKey });
      setDirectives((prev) => [
        saved,
        ...prev.filter((d) => d.id !== saved.id),
      ]);
      setConnection("Native directive ledger connected");
      setNotice(`Saved: ${saved.title} · ${saved.status}`);
      return saved;
    } catch (error) {
      setNotice(
        `Not saved: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      setBusy(false);
    }
  };
  const tabs = [
    { id: "briefing", label: "Briefing Book", icon: FileText },
    { id: "decisions", label: "Policy Directives", icon: Vote },
    { id: "cables", label: "Agency Cables", icon: Radio },
    { id: "risk", label: "Operational Review", icon: Shield },
    { id: "transcript", label: "Decision & Handover Log", icon: History },
  ] as const;
  return (
    <section
      data-dga-theme="executive"
      className="dga-government"
      aria-label="Government and executive workspace"
    >
      <header className="dga-government-header">
        <div className="dga-government-heading">
          <Landmark size={28} />
          <div>
            <div className="dga-government-eyebrow">
              Department of Global Affairs · Executive Operations
            </div>
            <h1>Government & Executive Policy</h1>
            <p>Case briefings, policy records and agency coordination</p>
          </div>
        </div>
        <div className="dga-government-status">
          <span>Clearance L{authority.clearanceLevel}</span>
          <span>{connection}</span>
          <button
            type="button"
            aria-label="Refresh directive ledger"
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <nav aria-label="Government workspace sections">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={section === id ? "page" : undefined}
              onClick={() => setSection(id)}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
      </header>
      {notice && (
        <div className="dga-government-notice" role="status">
          {notice}
        </div>
      )}
      <div className="dga-government-layout">
        <aside
          className="dga-government-index"
          aria-label="Executive case index"
        >
          <h2>Agency casework</h2>
          <p className="dga-government-muted">
            {cases.length} accepted cases · {pending.length} open tasks
          </p>
          {cases.map((c) => (
            <button
              className="dga-government-case"
              key={c.id}
              type="button"
              aria-pressed={selected?.id === c.id}
              onClick={() => {
                setSelectedId(c.id);
                setSection("briefing");
              }}
            >
              <span>
                {c.id} · {normalizeCaseStatus(c.status)}
              </span>
              <strong>{c.title}</strong>
              <span>
                {c.priority} · {c.leadSystem}
              </span>
            </button>
          ))}
          {!cases.length && (
            <p>
              No accepted cases. Accept an assignment or create a case to
              prepare a briefing.
            </p>
          )}
          <button type="button" onClick={() => onNavigateTab?.("cases")}>
            Open case registry <ArrowUpRight size={16} />
          </button>
          <div className="dga-government-index-summary">
            <h3>Policy ledger</h3>
            <p>
              {directives.filter((d) => d.status === "ratified").length}{" "}
              ratified
            </p>
            <p>
              {directives.filter((d) => d.status === "proposed").length}{" "}
              awaiting decision
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab?.("assignments")}
            >
              Open agency work
            </button>
          </div>
        </aside>
        <main className="dga-government-content">
          {section === "briefing" &&
            (selected ? (
              <>
                <div className="dga-government-document-heading">
                  <div>
                    <div className="dga-government-eyebrow">
                      Executive case briefing · {selected.id}
                    </div>
                    <h2>{selected.title}</h2>
                  </div>
                  <span className="dga-government-classification">
                    {selected.classification}
                  </span>
                </div>
                <div className="dga-government-metrics">
                  <div>
                    <strong>{selected.evidence.length}</strong>
                    <span>Recorded exhibits</span>
                  </div>
                  <div>
                    <strong>{selected.documents.length}</strong>
                    <span>Source documents</span>
                  </div>
                  <div>
                    <strong>
                      {
                        selected.forensicRequests.filter(
                          (r) =>
                            !["COMPLETE", "Completed", "CANCELLED"].includes(
                              r.status,
                            ),
                        ).length
                      }
                    </strong>
                    <span>Pending lab requests</span>
                  </div>
                </div>
                <article className="dga-government-paper">
                  <h3>Recorded incident summary</h3>
                  <p>{selected.summary || "No incident summary recorded."}</p>
                  <div className="dga-government-source">
                    Source: {selected.id} · {selected.leadSystem} ·{" "}
                    {normalizeCaseStatus(selected.status)}
                  </div>
                </article>
                <section className="dga-government-paper">
                  <h3>Findings & assessments</h3>
                  {selected.findings?.length ? (
                    selected.findings.map((f) => (
                      <article className="dga-government-finding" key={f.id}>
                        <span>
                          {f.kind} · {f.recordedBy}
                        </span>
                        <p>{f.statement}</p>
                        <div className="dga-government-source">
                          {f.id} · Source references:{" "}
                          {f.supportingRecordIds.join(", ") || "none recorded"}
                        </div>
                      </article>
                    ))
                  ) : (
                    <p>
                      No findings have been recorded. The incident summary is
                      reported information, not a confirmed attribution.
                    </p>
                  )}
                </section>
                <section className="dga-government-paper">
                  <h3>Documents in this dossier</h3>
                  {selected.documents.length ? (
                    selected.documents.map((d) => (
                      <details key={d.id}>
                        <summary>{d.title}</summary>
                        <p className="dga-government-source">
                          {d.id} · {d.author} · {d.classification}
                        </p>
                        <p>{d.content}</p>
                      </details>
                    ))
                  ) : (
                    <p>No source documents have been filed.</p>
                  )}
                </section>
                <div className="dga-government-actions">
                  <button
                    type="button"
                    onClick={() => onOpenCase?.(selected.id)}
                  >
                    Open originating dossier <ArrowUpRight size={16} />
                  </button>
                  <button type="button" onClick={() => setSection("cables")}>
                    Review agency correspondence
                  </button>
                </div>
              </>
            ) : (
              <section className="dga-government-empty">
                <FileText size={34} />
                <h2>No executive case briefing yet</h2>
                <p>
                  Briefings are prepared from accepted cases and their recorded
                  sources. Start with the case registry to establish the current
                  situation.
                </p>
                <button onClick={() => onNavigateTab?.("cases")}>
                  Open case registry
                </button>
              </section>
            ))}
          {section === "decisions" && (
            <>
              <div className="dga-government-document-heading">
                <div>
                  <div className="dga-government-eyebrow">
                    Native institutional records
                  </div>
                  <h2>Policy Directives</h2>
                </div>
              </div>
              {authority.clearanceLevel >= 4 && (
                <form
                  className="dga-government-paper dga-government-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save({
                      title: title.trim(),
                      ministry: ministry.trim(),
                      impactSummary: impact.trim(),
                      category: "Administrative Policy",
                      status: "proposed",
                      notes: `Authorized distribution: ${targets.join(", ") || "Originating office"}`,
                    }).then((saved) => {
                      if (saved) {
                        setTitle("");
                        setImpact("");
                      }
                    });
                  }}
                >
                  <h3>Prepare a directive</h3>
                  <label>
                    Directive title
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </label>
                  <label>
                    Issuing office
                    <input
                      required
                      value={ministry}
                      onChange={(e) => setMinistry(e.target.value)}
                    />
                  </label>
                  <label>
                    Purpose and requested action
                    <textarea
                      required
                      value={impact}
                      onChange={(e) => setImpact(e.target.value)}
                    />
                  </label>
                  <fieldset>
                    <legend>Authorized distribution</legend>
                    <div className="dga-government-actions">
                      {[
                        "Shield",
                        "Eyes",
                        "Armed Forces",
                        "Royal Guard Liaison",
                      ].map((t) => (
                        <label key={t}>
                          <input
                            type="checkbox"
                            checked={targets.includes(t)}
                            onChange={(e) =>
                              setTargets(
                                e.target.checked
                                  ? [...targets, t]
                                  : targets.filter((x) => x !== t),
                              )
                            }
                          />
                          {t}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <button disabled={busy} type="submit">
                    {busy ? "Saving…" : "Save proposed directive"}
                  </button>
                </form>
              )}
              {!directives.length && (
                <p>No directives loaded from the native ledger.</p>
              )}
              {directives.map((d) => (
                <article key={d.id} className="dga-government-paper">
                  <div className="dga-government-eyebrow">
                    {d.code} · {d.status}
                  </div>
                  <h3>{d.title}</h3>
                  <p>{d.impactSummary}</p>
                  <p className="dga-government-source">
                    {d.ministry} · Updated {d.updatedAt} ·{" "}
                    {d.ratifiedBy || "Awaiting authorization"}
                  </p>
                  {d.notes && <p>{d.notes}</p>}
                  {authority.clearanceLevel >= 4 && (
                    <div className="dga-government-actions">
                      {d.status !== "ratified" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void save({ ...d, status: "ratified" })
                          }
                        >
                          Ratify directive
                        </button>
                      )}
                      {d.status !== "deferred" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void save({ ...d, status: "deferred" })
                          }
                        >
                          Defer directive
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </>
          )}
          {section === "cables" && (
            <>
              <div className="dga-government-document-heading">
                <h2>Agency Cables</h2>
                <button onClick={() => onNavigateTab?.("comms")}>
                  Open communications
                </button>
              </div>
              {cables.length ? (
                cables.map((m) => (
                  <article className="dga-government-paper" key={m.id}>
                    <div className="dga-government-eyebrow">
                      {m.sender} → {m.recipient}
                    </div>
                    <h3>{m.subject}</h3>
                    <p>{m.body}</p>
                    <div className="dga-government-source">
                      {m.timestamp} · {m.classification}
                    </div>
                    {m.caseId && (
                      <button onClick={() => onOpenCase?.(m.caseId!)}>
                        Open linked case {m.caseId}
                      </button>
                    )}
                  </article>
                ))
              ) : (
                <p>No authorized agency cables are available.</p>
              )}
            </>
          )}
          {section === "risk" && (
            <>
              <div className="dga-government-document-heading">
                <h2>Operational Review</h2>
              </div>
              <p className="dga-government-intro">
                Outstanding work derived from current case records.
              </p>
              {cases.map((c) => (
                <article key={c.id} className="dga-government-paper">
                  <div className="dga-government-eyebrow">
                    {c.id} · Recorded priority: {c.priority}
                  </div>
                  <h3>{c.title}</h3>
                  <ul>
                    <li>
                      {c.tasks.filter((t) => !t.completed).length} unfinished
                      tasks
                    </li>
                    <li>
                      {
                        c.forensicRequests.filter(
                          (r) =>
                            !["COMPLETE", "Completed", "CANCELLED"].includes(
                              r.status,
                            ),
                        ).length
                      }{" "}
                      pending laboratory requests
                    </li>
                    <li>
                      {c.findings?.length || 0} recorded findings ·{" "}
                      {c.documents.length} source documents
                    </li>
                  </ul>
                  <button onClick={() => onOpenCase?.(c.id)}>
                    Review dossier
                  </button>
                </article>
              ))}
              {!cases.length && <p>No accepted casework to review.</p>}
            </>
          )}
          {section === "transcript" && (
            <>
              <div className="dga-government-document-heading">
                <h2>Decision & Handover Log</h2>
              </div>
              <p className="dga-government-intro">
                Recorded case actions and watch handovers, in reverse
                chronological order.
              </p>
              {logs.slice(0, 100).map((l) => (
                <article
                  key={`${l.source}:${l.id}`}
                  className="dga-government-paper"
                >
                  <div className="dga-government-eyebrow">
                    {l.actor} · {l.source}
                  </div>
                  <p>{l.title}</p>
                  <time className="dga-government-source">{l.timestamp}</time>
                  {l.caseId && (
                    <button onClick={() => onOpenCase?.(l.caseId)}>
                      Open case
                    </button>
                  )}
                </article>
              ))}
              {!logs.length && <p>No case actions or handovers recorded.</p>}
            </>
          )}
        </main>
        <aside
          className="dga-government-context"
          aria-label="Executive work context"
        >
          <h2>Next actions</h2>
          {(selected
            ? pending.filter((t) => t.caseId === selected.id)
            : pending
          )
            .slice(0, 6)
            .map((t) => (
              <div key={t.id}>
                <strong>{t.title}</strong>
                <p>{t.description}</p>
                <button onClick={() => onNavigateTab?.("assignments")}>
                  Open assignment
                </button>
              </div>
            ))}
          {!(
            selected ? pending.filter((t) => t.caseId === selected.id) : pending
          ).length && <p>No outstanding tasks in this briefing.</p>}
          <div>
            <h3>Supervisory review</h3>
            <p>
              {work.native?.assignments.filter((a) => a.status === "submitted")
                .length || 0}{" "}
              duty reports awaiting review
            </p>
            <button onClick={() => onNavigateTab?.("assignments")}>
              Review duty orders
            </button>
          </div>
          <div>
            <h3>Source integrity</h3>
            <p>
              Findings retain their recorded type and source references. Open
              the dossier to inspect evidence, uncertainty and custody records.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
