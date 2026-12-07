"use client";
import React, { useState } from "react";
import type { DGAState } from "@/lib/dga-types";
import { professionalWorkOf } from "@/lib/agency-records";
import { saveAgencyHandover } from "@/lib/dga-store";
export function DgaShiftHandover({
  state,
  onOpenCase,
}: {
  state: DGAState;
  onOpenCase: (id: string) => void;
}) {
  const [notes, setNotes] = useState("");
  const [notice, setNotice] = useState("");
  const work = professionalWorkOf(state);
  const pending =
    work.native?.assignments.filter((a) =>
      ["submitted", "revision_requested"].includes(a.status),
    ) || [];
  return (
    <section className="dga-professional-desk dga-record-card">
      <h2 className="font-bold text-lg">Watch handover & pending reviews</h2>
      {pending.map((a) => (
        <p key={a.id} className="text-sm">
          {a.title} · {a.assigneeName} · {a.status.replaceAll("_", " ")}
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            saveAgencyHandover(notes);
            setNotes("");
            setNotice(
              "Handover saved with outstanding cases and request counts.",
            );
          } catch (error) {
            setNotice(String(error));
          }
        }}
      >
        <label>
          Handover notes
          <textarea
            required
            aria-label="Agency handover notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <button type="submit">Save watch handover</button>
      </form>
      {notice && <p role="status">{notice}</p>}
      {work.handovers.slice(0, 3).map((h) => (
        <article key={h.id} className="mt-3 border-t pt-3">
          <p className="text-sm">
            {h.timestamp} · {h.actor} · {h.pendingRequests} pending requests
          </p>
          <p className="whitespace-pre-wrap">{h.notes}</p>
          <div className="dga-record-toolbar">
            {h.caseIds
              .filter((id) => state.cases.some((c) => c.id === id))
              .map((id) => (
                <button key={id} onClick={() => onOpenCase(id)}>
                  {id}
                </button>
              ))}
          </div>
        </article>
      ))}
    </section>
  );
}
