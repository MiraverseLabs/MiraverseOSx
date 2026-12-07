import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const root = new URL("../src/dgaos/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    let result;
    const name = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), root).href
      : specifier;
    try {
      result = next(name, context);
    } catch (error) {
      if (!name.startsWith(".") && !name.startsWith("file:")) throw error;
      const base = new URL(name, context.parentURL);
      const candidate = [
        new URL(`${base.href}.ts`),
        new URL(`${base.href}/index.ts`),
      ].find((url) => existsSync(fileURLToPath(url)));
      if (!candidate) throw error;
      result = next(candidate.href, context);
    }
    return result.url.endsWith(".json")
      ? { ...result, importAttributes: { type: "json" } }
      : result;
  },
  load(url, context, next) {
    if (
      url.startsWith("file:") &&
      url.endsWith(".ts") &&
      !url.includes("node_modules")
    ) {
      return {
        format: "module",
        shortCircuit: true,
        source: transformSync(readFileSync(new URL(url), "utf8"), {
          loader: "ts",
          target: "es2022",
          format: "esm",
        }).code,
      };
    }
    return next(url, context);
  },
});

const { applyCommsCommand, communicationsOf, projectComms } = await import(
  "../src/dgaos/lib/comms-engine.ts"
);
const { agencyRecords, classificationFor, caseStatusMatches } = await import(
  "../src/dgaos/lib/agency-records.ts"
);
const { decodeCaesar } = await import(
  "../src/dgaos/lib/intelligence-analysis.ts"
);
const { createDefaultDGAState } = await import("../src/dgaos/lib/dga-store.ts");
const { buildManualIncidentCase } = await import(
  "../src/dgaos/lib/dga-incident.ts"
);
const { resolveDGAAuthority } = await import(
  "../src/dgaos/lib/dga-permissions.ts"
);
const empty = () => ({ contacts: [], channels: [], messages: [], events: [] });
const at = "2026-12-06T12:00:00.000Z";
test("communications preserve authored payloads, draft identity, read/archive state and case threads", () => {
  let s = applyCommsCommand(
    empty(),
    "save-message",
    {
      message: {
        subject: "Exact subject",
        body: "Exact body",
        caseId: "CASE-1",
      },
    },
    at,
  );
  const draft = s.messages[0];
  assert.equal(draft.folder, "drafts");
  s = applyCommsCommand(
    s,
    "send",
    { message: { ...draft, body: "Final authored text" } },
    at,
  );
  assert.equal(s.messages.length, 1);
  assert.equal(s.messages[0].body, "Final authored text");
  assert.equal(s.messages[0].subject, "Exact subject");
  s = applyCommsCommand(
    s,
    "reply",
    { threadId: draft.threadId, message: { body: "Acknowledged" } },
    at,
  );
  assert.equal(s.messages[0].caseId, "CASE-1");
  assert.equal(s.messages[0].threadId, draft.threadId);
  s = applyCommsCommand(s, "archive", { id: draft.id }, at);
  assert.equal(s.messages.find((m) => m.id === draft.id).folder, "archived");
  assert.throws(
    () => applyCommsCommand(s, "unknown-action", {}, at),
    /Unsupported/,
  );
  assert.throws(
    () => applyCommsCommand(s, "send", { message: { body: "" } }, at),
    /Enter a message/,
  );
});
test("contacts and delayed/reply/keyword triggers persist and deliver only once across JSON reloads", () => {
  let s = applyCommsCommand(
    empty(),
    "save-contact",
    { contact: { name: "Case liaison", extension: "441" } },
    at,
  );
  assert.equal(s.contacts[0].extension, "441");
  s = applyCommsCommand(
    s,
    "save-event",
    {
      event: {
        name: "Review response",
        triggerType: "reply",
        enabled: true,
        delaySeconds: 5,
        action: {
          kind: "cable",
          senderName: "Desk",
          subject: "Review ready",
          body: "Recorded response",
        },
      },
    },
    at,
  );
  s = applyCommsCommand(
    s,
    "send",
    { message: { body: "Request", caseId: "CASE-2" } },
    at,
  );
  const threadId = s.messages[0].threadId;
  s = applyCommsCommand(
    s,
    "reply",
    { threadId, message: { body: "Please review" } },
    at,
  );
  assert.equal(s.pending.length, 1);
  s = applyCommsCommand(
    JSON.parse(JSON.stringify(s)),
    "tick",
    {},
    "2026-12-06T12:00:06.000Z",
  );
  assert.equal(
    s.messages.filter((m) => m.subject === "Review ready").length,
    1,
  );
  assert.equal(s.messages[0].caseId, "CASE-2");
  assert.equal(s.messages[0].read, false);
  s = applyCommsCommand(s, "tick", {}, "2026-12-06T12:00:07.000Z");
  assert.equal(
    s.messages.filter((m) => m.subject === "Review ready").length,
    1,
  );
  s = applyCommsCommand(
    s,
    "save-event",
    {
      event: {
        name: "Timed",
        triggerType: "delay",
        enabled: true,
        delaySeconds: 0,
        action: {
          kind: "cable",
          senderName: "Desk",
          subject: "Timed",
          body: "Once",
        },
      },
    },
    at,
  );
  s = applyCommsCommand(s, "tick", {}, at);
  assert.equal(s.messages.filter((m) => m.subject === "Timed").length, 1);
  s = applyCommsCommand(
    s,
    "save-event",
    {
      event: {
        name: "Keyword",
        triggerType: "keyword",
        enabled: true,
        delaySeconds: 0,
        matchKeyword: "review",
        action: {
          kind: "cable",
          senderName: "Desk",
          subject: "Keyword match",
          body: "Source matched",
        },
      },
    },
    at,
  );
  s = applyCommsCommand(s, "send", { message: { body: "Review this" } }, at);
  assert.equal(
    s.messages.filter((m) => m.subject === "Keyword match").length,
    1,
  );
});
test("shared directory projects notifications by stable ID and does not invent separate inbox state", () => {
  let state = createDefaultDGAState();
  state.communications = [];
  const c = buildManualIncidentCase(
    { narrative: "A source-backed incident." },
    "CASE-3",
    "Agent",
  );
  state.cases = [c];
  let s = applyCommsCommand(
    communicationsOf(state),
    "send",
    { message: { subject: "Linked", body: "Case response", caseId: c.id } },
    at,
  );
  state = projectComms(state, s);
  assert.equal(state.communications[0].body, "Case response");
  assert.equal(state.cases[0].communications.length, 1);
  state = projectComms(state, communicationsOf(state));
  assert.equal(state.cases[0].communications.length, 1);
  state.communications[0].read = false;
  assert.equal(communicationsOf(state).messages[0].read, false);
});
test("record index enforces classification for document bodies and includes case-local work", () => {
  const state = createDefaultDGAState();
  state.communications = [];
  const c = buildManualIncidentCase({ narrative: "Case." }, "CASE-4", "Agent");
  c.classification = "SECRET // NOFORN";
  c.documents = [
    {
      id: "DOC-4",
      title: "Accessible report",
      content: "Source details",
      classification: c.classification,
      author: "Agent",
      date: at,
    },
    {
      id: "DOC-5",
      title: "Restricted report",
      content: "Hidden details",
      classification: "TOP SECRET // SPECIAL ACCESS REQUIRED",
      author: "Agent",
      date: at,
    },
  ];
  state.cases = [c];
  const auth = { isAuthorizedAgent: true, clearanceLevel: 3 };
  const records = agencyRecords(state, auth);
  assert.ok(records.some((r) => r.title === "Accessible report"));
  assert.equal(
    records.some((r) => r.content === "Hidden details"),
    false,
  );
  assert.equal(agencyRecords(state, { ...auth, clearanceLevel: 2 }).length, 0);
  assert.equal(
    agencyRecords(state, { ...auth, isAuthorizedAgent: false }).length,
    0,
  );
  assert.equal(caseStatusMatches("Active", "ACTIVE"), true);
  assert.equal(caseStatusMatches("ACTIVE", "ACTIVE"), true);
  assert.equal(caseStatusMatches("Under Review", "REVIEW"), true);
  assert.equal(classificationFor(5), "TOP SECRET // SPECIAL ACCESS REQUIRED");
});
test("cipher transforms preserve punctuation/case and do not modify source evidence", () => {
  assert.equal(decodeCaesar("Khoor, Zruog! 26", 3), "Hello, World! 26");
  assert.throws(() => decodeCaesar("text", 26));
});

test("sending a template keeps the reusable template and failures retain the saved agency state", async () => {
  let data = applyCommsCommand(
    empty(),
    "save-message",
    {
      message: {
        folder: "templates",
        subject: "Reusable",
        body: "Source review request",
      },
    },
    at,
  );
  const template = data.messages[0];
  data = applyCommsCommand(data, "send", { message: template }, at);
  assert.equal(data.messages.length, 2);
  assert.equal(
    data.messages.find((m) => m.id === template.id).folder,
    "templates",
  );
  const entries = new Map();
  let fail = false;
  globalThis.localStorage = {
    getItem: (k) => entries.get(k) || null,
    setItem: (k, v) => {
      if (fail) throw new Error("Disk full");
      entries.set(k, v);
    },
    removeItem: (k) => entries.delete(k),
  };
  globalThis.window = {
    localStorage,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
  };
  const store = await import("../src/dgaos/lib/dga-store.ts");
  await store.initDGAStore();
  store.runCommsCommand("send", {
    message: { subject: "Durable send", body: "A real saved cable" },
  });
  const before = JSON.stringify(store.getDGAState());
  const disk = localStorage.getItem("DGAOS_WORKSTATION_STATE_V3");
  fail = true;
  assert.throws(
    () => store.runCommsCommand("send", { message: { body: "Cannot save" } }),
    /Disk full/,
  );
  assert.equal(JSON.stringify(store.getDGAState()), before);
  assert.equal(localStorage.getItem("DGAOS_WORKSTATION_STATE_V3"), disk);
  fail = false;
});
