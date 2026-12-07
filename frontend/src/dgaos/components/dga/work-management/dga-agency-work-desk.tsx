"use client";
import React, { useState } from "react";
import type { DGAState } from "@/lib/dga-types";
import type { DGAAuthorityContext } from "@/lib/dga-permissions";
import { professionalWorkOf } from "@/lib/agency-records";
import { advanceDutyAssignment } from "@/lib/dga-institutional-client";
import { linkAgencyDuty, synchronizeAgencyWork } from "@/lib/dga-store";

export function DgaAgencyWorkDesk({
  state,
  authority,
  onSelectCase,
  children,
  nativeNotice,
}: {
  state: DGAState;
  authority: DGAAuthorityContext;
  onSelectCase: (id: string) => void;
  children: React.ReactNode;
  nativeNotice?: string;
}) {
  const [view, setView] = useState("duties");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reports, setReports] = useState<Record<string, string>>({});
  const [reviews, setReviews] = useState<Record<string, string>>({});
  const data = professionalWorkOf(state).native;
  const [assignee, setAssignee] = useState("");
  const [automatic, setAutomatic] = useState(false);
  const actor = data?.authorization;
  const refresh = async () => {
    const r = await fetch(
      `/api/dga/work${actor ? `?citizenKey=${encodeURIComponent(actor.citizenKey)}` : ""}`,
    );
    const s = await r.json();
    if (!r.ok) throw new Error(s.error);
    synchronizeAgencyWork(s);
  };
  const perform = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await fn();
      await refresh();
      setNotice("Saved to the agency service record.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const issue = (sourceId: string, sourceKind: string) =>
    perform(async () => {
      const response = await fetch(
        `/api/dga/work?citizenKey=${encodeURIComponent(actor!.citizenKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceId,
            sourceKind,
            assigneeKey: assignee || actor!.citizenKey,
            caseId: state.activeCaseId || "",
            autonomous: automatic,
          }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
    });
  return (
    <div className="dga-professional-desk flex flex-col flex-1 min-h-0 h-full">
      <nav aria-label="Agency work views" className="dga-record-toolbar">
        {["duties", "sources", "case tasks"].map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
          >
            {v}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => void perform(refresh)}
        >
          Refresh agency work
        </button>
      </nav>
      {nativeNotice && (
        <p role="status" className="p-3 text-sm">
          {nativeNotice}
        </p>
      )}
      {notice && (
        <p role="status" className="p-3 text-sm">
          {notice}
        </p>
      )}
      {view === "case tasks" ? (
        children
      ) : (
        <div className="overflow-auto flex-1 min-h-0 p-4 space-y-4">
          <h2 className="text-lg font-bold">
            {view === "duties"
              ? "Duty orders & supervisor review"
              : "Agency source library & world intake"}
          </h2>
          {!data ? (
            <p role="status">
              Native agency service is unavailable. Existing case tasks remain
              available in the Case tasks tab.
            </p>
          ) : (
            <>
              <p className="text-sm">
                Acting service record: {actor?.citizenKey} ·{" "}
                {data.runId
                  ? `Living World minute ${data.worldMinute}`
                  : "Native personnel records"}
                .
              </p>
              {view === "sources" && (
                <>
                  {!!data.candidates?.length && (
                    <section className="dga-record-card">
                      <h3 className="font-bold">
                        Canonical agency personnel awaiting service registration
                      </h3>
                      {data.candidates.map((p) => (
                        <div key={p.citizenKey} className="my-3">
                          <p>
                            {p.name} · {p.division}/{p.subunit} · {p.title}
                          </p>
                          <p className="text-sm">
                            {p.specialty} · {p.source}
                          </p>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void perform(async () => {
                                const r = await fetch(
                                  `/api/dga/work?citizenKey=${encodeURIComponent(actor!.citizenKey)}`,
                                  {
                                    method: "POST",
                                    headers: {
                                      "Content-Type": "application/json",
                                    },
                                    body: JSON.stringify({
                                      action: "register-canonical",
                                      canonicalCitizenKey: p.citizenKey,
                                    }),
                                  },
                                );
                                const body = await r.json();
                                if (!r.ok) throw new Error(body.error);
                              })
                            }
                          >
                            Register existing agency service profile
                          </button>
                        </div>
                      ))}
                    </section>
                  )}
                  <div className="dga-record-toolbar">
                    <label>
                      Assign to{" "}
                      <select
                        aria-label="Duty assignee"
                        value={assignee}
                        onChange={(e) => {
                          setAssignee(e.target.value);
                          setAutomatic(false);
                        }}
                      >
                        <option value="">Current service record</option>
                        {data.personnel
                          .filter((p) => p.record.status === "active")
                          .map((p) => (
                            <option
                              key={p.record.id}
                              value={p.record.citizenKey}
                            >
                              {p.record.displayName} ·{" "}
                              {p.available ? "available" : "assigned"}
                            </option>
                          ))}
                      </select>
                    </label>
                    {data.personnel.some(
                      (p) =>
                        p.record.citizenKey === assignee &&
                        p.isLivingCitizen &&
                        assignee !== actor?.citizenKey,
                    ) && (
                      <label>
                        <input
                          type="checkbox"
                          checked={automatic}
                          onChange={(e) => setAutomatic(e.target.checked)}
                        />{" "}
                        Coworker desk review on the world clock
                      </label>
                    )}
                  </div>
                  {[...data.events, ...data.library].map((source) => (
                    <article
                      key={`${source.kind}:${source.id}`}
                      className="dga-record-card"
                    >
                      <div className="text-sm opacity-75">
                        {source.kind} · {source.source} · L{source.minClearance}{" "}
                        · {source.id}
                      </div>
                      <h3 className="font-bold">{source.title}</h3>
                      <p className="whitespace-pre-wrap text-sm">
                        {source.content}
                      </p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void issue(source.id, source.kind)}
                      >
                        Issue linked duty order
                      </button>
                    </article>
                  ))}
                  {!data.library.length && !data.events.length && (
                    <p>
                      No authorized DGA sources or active world hazards are
                      available.
                    </p>
                  )}
                </>
              )}
              {view === "duties" &&
                data.assignments.map((order) => {
                  const linked = state.cases.find(
                    (c) => c.customFields?.nativeDutyId === order.id,
                  );
                  const own =
                    actor?.citizenKey === order.citizenKey || actor?.isAdmin;
                  const canReview =
                    data.supervisor && actor?.citizenKey !== order.citizenKey;
                  const advance = (
                    action: "start" | "submit" | "approve" | "request_revision",
                  ) =>
                    perform(() =>
                      advanceDutyAssignment(
                        {
                          id: order.id,
                          action,
                          reportText: reports[order.id],
                          supervisorNotes: reviews[order.id],
                          meritAwarded: 25,
                        },
                        {
                          citizenKey: actor!.citizenKey,
                          clearance: actor!.clearanceLevel,
                          isAdmin: actor!.isAdmin,
                        },
                      ),
                    );
                  return (
                    <article key={order.id} className="dga-record-card">
                      <div className="text-sm">
                        {order.id} · {order.division}/{order.subunit} ·{" "}
                        {order.status.replaceAll("_", " ")}
                      </div>
                      <h3 className="font-bold">{order.title}</h3>
                      <p className="text-sm">
                        Assigned to {order.assigneeName}
                      </p>
                      <p className="whitespace-pre-wrap text-sm">
                        {order.briefing}
                      </p>
                      {order.reportText && (
                        <blockquote className="whitespace-pre-wrap border-l-2 pl-3">
                          {order.reportText}
                        </blockquote>
                      )}
                      {order.supervisorNotes && (
                        <p>Supervisor: {order.supervisorNotes}</p>
                      )}
                      {order.status === "approved" && (
                        <p>
                          Approved receipt · {order.meritAwarded} merit ·{" "}
                          {order.updatedAt}
                        </p>
                      )}
                      <div className="dga-record-toolbar">
                        <button
                          type="button"
                          onClick={() =>
                            void perform(async () => {
                              const id = linked?.id || linkAgencyDuty(order.id);
                              const r = await fetch(
                                `/api/dga/work?citizenKey=${encodeURIComponent(actor!.citizenKey)}`,
                                {
                                  method: "POST",
                                  headers: {
                                    "Content-Type": "application/json",
                                  },
                                  body: JSON.stringify({
                                    action: "link-case",
                                    assignmentId: order.id,
                                    caseId: id,
                                  }),
                                },
                              );
                              const result = await r.json();
                              if (!r.ok) throw new Error(result.error);
                              onSelectCase(id);
                            })
                          }
                        >
                          {linked
                            ? "Open linked dossier"
                            : "Create linked dossier"}
                        </button>
                        {own &&
                          ["briefed", "revision_requested"].includes(
                            order.status,
                          ) && (
                            <button
                              disabled={busy}
                              onClick={() => void advance("start")}
                            >
                              Start duty
                            </button>
                          )}
                      </div>
                      {own && order.status === "in_progress" && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void advance("submit");
                          }}
                        >
                          <label>
                            Duty report
                            <textarea
                              aria-label={`Duty report ${order.id}`}
                              required
                              value={reports[order.id] || ""}
                              onChange={(e) =>
                                setReports({
                                  ...reports,
                                  [order.id]: e.target.value,
                                })
                              }
                            />
                          </label>
                          <button disabled={busy} type="submit">
                            Submit duty report
                          </button>
                        </form>
                      )}
                      {canReview && order.status === "submitted" && (
                        <div>
                          <label>
                            Supervisor notes
                            <textarea
                              aria-label={`Supervisor notes ${order.id}`}
                              value={reviews[order.id] || ""}
                              onChange={(e) =>
                                setReviews({
                                  ...reviews,
                                  [order.id]: e.target.value,
                                })
                              }
                            />
                          </label>
                          <div className="dga-record-toolbar">
                            <button
                              disabled={busy}
                              onClick={() => void advance("approve")}
                            >
                              Approve report
                            </button>
                            <button
                              disabled={busy || !reviews[order.id]?.trim()}
                              onClick={() => void advance("request_revision")}
                            >
                              Request revision
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              {view === "duties" && !data.assignments.length && (
                <p>
                  No duty orders at your current service clearance. Case tasks
                  remain available.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
