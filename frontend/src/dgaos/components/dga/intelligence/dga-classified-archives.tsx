"use client";
import React, { useMemo, useState } from "react";
import type { DGAState } from "@/lib/dga-types";
import type { DGAAuthorityContext } from "@/lib/dga-permissions";
import { agencyRecords, professionalWorkOf } from "@/lib/agency-records";
import { recordAgencyRetrieval } from "@/lib/dga-store";
import { saveComms } from "@/lib/comms-client";
import { printElement } from "@/lib/print";

export function DgaClassifiedArchives({
  state,
  authority,
  onSelectCase,
  contextId,
}: {
  state: DGAState;
  authority: DGAAuthorityContext;
  onSelectCase: (id: string) => void;
  contextId?: string;
}) {
  const [query, setQuery] = useState("");
  const [classification, setClassification] = useState("ALL");
  const [kind, setKind] = useState("ALL");
  const [selected, setSelected] = useState(contextId || "");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const records = useMemo(
    () =>
      agencyRecords(state, authority).filter((r) =>
        r.classification.includes("SECRET"),
      ),
    [state, authority],
  );
  const filtered = records.filter(
    (r) =>
      (classification === "ALL" || r.classification === classification) &&
      (kind === "ALL" || r.kind === kind) &&
      `${r.title} ${r.content} ${r.source} ${r.caseId || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const active = filtered.find((r) => r.id === selected) || filtered[0];
  const retrieve = (id: string) => {
    try {
      recordAgencyRetrieval(id);
      setSelected(id);
      setNotice("Retrieval saved to the archive access history.");
    } catch (e) {
      setNotice(String(e));
    }
  };
  const download = () => {
    if (!active) return;
    try {
      recordAgencyRetrieval(active.id);
      const blob = new Blob(
        [
          `${active.title}\n${active.classification}\n${active.source}\n${active.caseId || ""}\n\n${active.content}`,
        ],
        { type: "text/plain;charset=utf-8" },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${active.title.replace(/[^a-z0-9]+/gi, "-")}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Authorized record exported.");
    } catch (e) {
      setNotice(String(e));
    }
  };
  return (
    <section
      className="dga-record-workspace flex-1 min-h-0 flex flex-col"
      aria-label="Classified archive workspace"
    >
      <header className="p-4 border-b">
        <h2 className="text-xl font-bold">Classified Archives</h2>
        <p className="text-sm">
          Authorized records · L{authority.clearanceLevel} · Secret L3 / Top
          Secret L4 / Special Access L5
        </p>
        <div className="dga-record-toolbar mt-3">
          <label>
            Search archives
            <input
              aria-label="Search archives"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Case, document, source or text"
            />
          </label>
          <label>
            Classification
            <select
              aria-label="Archive classification"
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
            >
              <option value="ALL">All authorized classifications</option>
              {[...new Set(records.map((r) => r.classification))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Record type
            <select
              aria-label="Archive record type"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="ALL">All record types</option>
              {[...new Set(records.map((r) => r.kind))].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
      </header>
      {notice && (
        <p role="status" className="px-4 py-2 text-sm">
          {notice}
        </p>
      )}
      <div className="dga-archive-columns flex-1 min-h-0">
        <aside
          className="overflow-auto border-r p-3 space-y-2"
          aria-label="Archive records"
        >
          <p className="text-sm">{filtered.length} authorized records</p>
          {filtered.map((r) => (
            <button
              type="button"
              key={r.id}
              aria-pressed={r.id === active?.id}
              className="dga-record-card w-full text-left"
              onClick={() => retrieve(r.id)}
            >
              <span className="text-sm block">
                {r.kind} · {r.classification}
              </span>
              <strong>{r.title}</strong>
              <span className="text-sm block">{r.caseId || r.source}</span>
            </button>
          ))}
          {!filtered.length && (
            <p className="text-sm">
              No authorized records match these filters. Restricted record
              titles are not disclosed.
            </p>
          )}
        </aside>
        <div className="overflow-auto p-4 space-y-4">
          {active ? (
            <>
              <article id="dga-archive-document" className="dga-record-card">
                <p className="text-sm">
                  {active.classification} · {active.kind}
                </p>
                <h3 className="text-xl font-bold">{active.title}</h3>
                <p className="text-sm">
                  Source: {active.source} {active.date && `· ${active.date}`}
                </p>
                <p className="whitespace-pre-wrap leading-relaxed mt-4">
                  {active.content || "No document body recorded."}
                </p>
              </article>
              <div className="dga-record-toolbar">
                <button onClick={download}>Export authorized copy</button>
                <button
                  onClick={() => {
                    try {
                      recordAgencyRetrieval(active.id);
                      printElement("dga-archive-document", {
                        title: active.title,
                        format: "report",
                        paperMode: "sheet",
                      });
                    } catch (e) {
                      setNotice(String(e));
                    }
                  }}
                >
                  Print record
                </button>
                {active.caseId && (
                  <button onClick={() => onSelectCase(active.caseId!)}>
                    Open dossier {active.caseId}
                  </button>
                )}
              </div>
            </>
          ) : (
            <p>Select an authorized archive record.</p>
          )}
          <details>
            <summary>Request access review</summary>
            <p className="text-sm">
              A request is sent to Enclave Security. It does not change your
              clearance.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveComms("send", {
                  message: {
                    kind: "cable",
                    recipient: "Enclave Security & Identity Operations",
                    subject: "Archive access review request",
                    body: reason,
                    classification: "UNCLASSIFIED // FOUO",
                  },
                })
                  .then(() => {
                    setReason("");
                    setNotice("Access review request saved in Sent.");
                  })
                  .catch((e) => setNotice(e.message));
              }}
            >
              <label>
                Operational reason
                <textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button type="submit">Send access review request</button>
            </form>
          </details>
          <details>
            <summary>Retrieval history</summary>
            {professionalWorkOf(state)
              .retrievals.filter((r) =>
                records.some((d) => d.id === r.recordId),
              )
              .slice(0, 30)
              .map((r) => (
                <p key={r.id} className="text-sm">
                  {r.timestamp} · {r.actor} · {r.title}
                </p>
              ))}
          </details>
        </div>
      </div>
    </section>
  );
}
