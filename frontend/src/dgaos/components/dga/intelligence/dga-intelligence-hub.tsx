"use client";
import React, { useState } from "react";
import type { DGAState } from "@/lib/dga-types";
import type { DGAAuthorityContext } from "@/lib/dga-permissions";
import { agencyRecords, professionalWorkOf } from "@/lib/agency-records";
import { decodeCaesar } from "@/lib/intelligence-analysis";
import { recordInvestigativeFinding } from "@/lib/dga-store";
import { saveComms } from "@/lib/comms-client";
import { DgaRelationshipBoard } from "./dga-relationship-board";
import { DgaOperationalMap } from "../operations/dga-operational-map";

export function DgaIntelligenceHub({
  state,
  authority,
  selectedCaseId,
  onOpenCase,
  onNavigateTab,
}: {
  state: DGAState;
  authority: DGAAuthorityContext;
  selectedCaseId?: string | null;
  onOpenCase?: (id: string) => void;
  onNavigateTab?: (id: string) => void;
}) {
  const [tab, setTab] = useState("osint");
  const [query, setQuery] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [shift, setShift] = useState(0);
  const [assessment, setAssessment] = useState("");
  const [refs, setRefs] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const c = state.cases.find((c) => c.id === selectedCaseId) || state.cases[0];
  const records = agencyRecords(state, authority).filter(
    (r) =>
      r.caseId === c?.id &&
      ["document", "evidence", "interview", "message"].includes(r.kind),
  );
  const filtered = records.filter((r) =>
    `${r.title} ${r.content} ${r.source}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const source = records.find((r) => r.id === sourceId);
  const referenceId = (r: (typeof records)[number]) =>
    r.kind === "document" || r.kind === "evidence"
      ? r.id.split(":").slice(2).join(":")
      : r.id.slice(r.id.indexOf(":") + 1);
  const perform = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setNotice("Saved to the selected case.");
    } catch (e) {
      setNotice(String(e));
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    perform(async () => {
      if (!c || !assessment.trim() || !refs.length)
        throw new Error(
          "Enter an assessment and select at least one case source.",
        );
      await recordInvestigativeFinding(c.id, {
        kind: "Inference or Hypothesis",
        statement: assessment,
        supportingRecordIds: refs,
      });
      setAssessment("");
    });
  return (
    <section
      data-dga-theme="intelligence"
      className="dga-record-workspace flex-1 flex flex-col min-h-0 h-full"
    >
      <header className="p-4 border-b">
        <h2 className="text-xl font-bold">Intelligence Desk</h2>
        <label>
          Working case
          <select
            aria-label="Intelligence working case"
            value={c?.id || ""}
            onChange={(e) => {
              onOpenCase?.(e.target.value);
              setSourceId("");
              setRefs([]);
              setAssessment("");
            }}
          >
            {state.cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} · {c.title}
              </option>
            ))}
          </select>
        </label>
        <nav
          aria-label="Intelligence tools"
          className="dga-record-toolbar mt-3"
        >
          {[
            ["osint", "OSINT records"],
            ["sigint", "SIGINT review"],
            ["ciphers", "Cipher workbench"],
            ["satellite", "Operational map"],
            ["watchlist", "Watchlist"],
            ["graph", "Relationship graph"],
          ].map(([id, label]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      {notice && (
        <p role="status" className="p-3">
          {notice}
        </p>
      )}
      {!c ? (
        <p className="p-4">
          Select or create a case before beginning intelligence work.
        </p>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto p-4 space-y-4">
          {["osint", "sigint"].includes(tab) && (
            <>
              <p>
                {tab === "osint"
                  ? "Search the records actually held in this case."
                  : "Review case communications and documentary sources. Findings remain unverified until corroborated."}
              </p>
              <label>
                Search case sources
                <input
                  aria-label="Search intelligence sources"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {filtered
                .filter(
                  (r) =>
                    tab !== "sigint" ||
                    ["message", "document"].includes(r.kind),
                )
                .map((r) => (
                  <article key={r.id} className="dga-record-card">
                    <h3 className="font-bold">{r.title}</h3>
                    <p className="text-sm">
                      {r.kind} · {r.source}
                    </p>
                    <p className="whitespace-pre-wrap">{r.content}</p>
                    <label>
                      <input
                        type="checkbox"
                        checked={refs.includes(referenceId(r))}
                        onChange={(e) =>
                          setRefs(
                            e.target.checked
                              ? [...refs, referenceId(r)]
                              : refs.filter((id) => id !== referenceId(r)),
                          )
                        }
                      />{" "}
                      Cite this source
                    </label>
                  </article>
                ))}
              {!filtered.length && (
                <p>
                  No recorded case sources match. Collect evidence or link a
                  document before analysing it.
                </p>
              )}
            </>
          )}
          {tab === "ciphers" && (
            <>
              <p>
                Rotate recorded text to explore a substitution cipher. Output is
                a working hypothesis, and never certifies a decoded intercept.
              </p>
              <label>
                Source record
                <select
                  aria-label="Cipher source record"
                  value={sourceId}
                  onChange={(e) => {
                    setSourceId(e.target.value);
                    setRefs([]);
                  }}
                >
                  <option value="">Select a recorded source</option>
                  {records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Rotation
                <input
                  aria-label="Cipher rotation"
                  type="number"
                  min={0}
                  max={25}
                  value={shift}
                  onChange={(e) =>
                    setShift(Math.max(0, Math.min(25, Number(e.target.value))))
                  }
                />
              </label>
              {source && (
                <article className="dga-record-card">
                  <h3>
                    {source.title} · rotation {shift}
                  </h3>
                  <pre className="whitespace-pre-wrap">
                    {decodeCaesar(source.content, shift)}
                  </pre>
                  <button
                    onClick={() => {
                      setAssessment(
                        `Working Caesar rotation ${shift} of ${source.title}:\n${decodeCaesar(source.content, shift)}\nInterpretation requires corroboration.`,
                      );
                      setRefs([referenceId(source)]);
                    }}
                  >
                    Use as assessment draft
                  </button>
                </article>
              )}
            </>
          )}
          {tab === "watchlist" && (
            <>
              {c.people.map((p) => (
                <article key={p.personId} className="dga-record-card">
                  <h3 className="font-bold">{p.name}</h3>
                  <p>
                    {p.role} · {p.status} · recorded threat: {p.threatLevel}
                  </p>
                  <p>{p.affiliation}</p>
                  <button
                    onClick={() => {
                      setAssessment(
                        `Review requested for ${p.name} (${p.personId}). Recorded case role: ${p.role}; no additional allegation established.`,
                      );
                      setRefs([]);
                    }}
                  >
                    Draft review
                  </button>
                </article>
              ))}
              {!c.people.length && (
                <p>
                  No case subjects recorded. Add people through the dossier.
                </p>
              )}
            </>
          )}
          {tab === "graph" && (
            <div className="h-[480px]">
              <DgaRelationshipBoard
                docket={c}
                interviews={state.operations?.interviews.filter(
                  (i) => i.caseId === c.id,
                )}
              />
            </div>
          )}
          {tab === "satellite" && (
            <>
              <p>
                Recorded incident map. Markers are schematic; live satellite
                imagery is not available.
              </p>
              <div className="min-h-[420px] flex">
                <DgaOperationalMap
                  incidents={
                    state.operations?.incidents.filter(
                      (i) => i.caseId === c.id,
                    ) || []
                  }
                  units={[]}
                  activityFeed={
                    professionalWorkOf(state).native?.events.map((e) => ({
                      id: e.id,
                      title: e.title,
                      category: e.source,
                    })) || []
                  }
                />
              </div>
            </>
          )}
          {tab !== "graph" && tab !== "satellite" && (
            <form
              className="dga-record-card"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <h3 className="font-bold">Source-linked assessment</h3>
              <label>
                Assessment
                <textarea
                  aria-label="Intelligence assessment"
                  required
                  value={assessment}
                  onChange={(e) => setAssessment(e.target.value)}
                />
              </label>
              <p className="text-sm">
                {refs.length} source references selected · saved as Inference or
                Hypothesis
              </p>
              <div className="dga-record-toolbar">
                <button disabled={busy || !refs.length} type="submit">
                  Save case assessment
                </button>
                <button
                  disabled={busy || !assessment.trim()}
                  type="button"
                  onClick={() =>
                    void perform(() =>
                      saveComms("send", {
                        message: {
                          kind: "cable",
                          caseId: c.id,
                          classification: c.classification,
                          recipient: "Executive Operations",
                          subject: `Intelligence review · ${c.id}`,
                          body: `Assessment draft — unverified\n${assessment}\nSource references: ${refs.join(", ")}`,
                        },
                      }),
                    )
                  }
                >
                  Send for executive review
                </button>
                <button type="button" onClick={() => onNavigateTab?.("cases")}>
                  Open case dossier
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
