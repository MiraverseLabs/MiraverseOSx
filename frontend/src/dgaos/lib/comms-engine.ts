import type {
  CommsSnapshot,
  DirectoryMessage,
  CommsTrigger,
} from "./comms-client";
import type { DGAState } from "./dga-types";
import { PHONE_CONTACTS } from "./phone-data";
import { INITIAL_CHANNELS } from "./comms-channels-data";
import { createRecordId } from "./record-id";

/** One durable directory, with legacy agency cables projected by stable ID. */
export function communicationsOf(state: DGAState): CommsSnapshot {
  const data: CommsSnapshot = structuredClone(
    state.commsDirectory || {
      contacts: PHONE_CONTACTS.map((c) => ({
        id: c.id,
        name: c.name,
        title: c.title,
        department: c.department,
        extension: c.phoneExtension,
        email: "",
        status: c.status,
        avatar: c.avatarInitials,
        dialable: c.directDialable,
        priorityLine: !!c.priorityLine,
      })),
      channels: INITIAL_CHANNELS.map(({ id, name, topic, department }) => ({
        id,
        name,
        topic,
        department,
      })),
      messages: [],
      events: [],
    },
  );
  for (const cable of state.communications) {
    const existing = data.messages.find((m) => m.id === cable.id);
    if (existing) {
      existing.read = cable.read;
      if (cable.status === "ARCHIVED") existing.folder = "archived";
      existing.caseId = cable.caseId;
    } else
      data.messages.push({
        id: cable.id,
        kind: "cable",
        folder: cable.status === "ARCHIVED" ? "archived" : "inbox",
        threadId: cable.threadId,
        senderName: cable.sender,
        recipient: cable.recipient,
        subject: cable.subject,
        body: cable.body,
        createdAt: cable.timestamp,
        read: cable.read,
        priority: cable.priority,
        caseId: cable.caseId,
        classification: cable.classification,
        attachments: cable.attachments,
      });
  }
  return data;
}

function message(
  input: Partial<DirectoryMessage>,
  folder: DirectoryMessage["folder"],
  now: string,
): DirectoryMessage {
  if (!input.body?.trim() && folder !== "drafts")
    throw new Error("Enter a message before sending.");
  if (
    !["cable", "channel", "voicemail", "template", "call"].includes(
      input.kind || "cable",
    )
  )
    throw new Error("Unknown message kind.");
  return {
    ...input,
    id: input.id || createRecordId("MSG"),
    kind: input.kind || "cable",
    folder,
    threadId: input.threadId || createRecordId("THREAD"),
    senderName: input.senderName || "Special Agent",
    recipient: input.recipient || "Central Dispatch",
    subject: input.subject?.trim() || "Agency correspondence",
    body: input.body?.trim() || "",
    createdAt: input.createdAt || now,
    read: folder !== "inbox",
    priority: input.priority || "Routine",
  };
}

export function applyCommsCommand(
  snapshot: CommsSnapshot,
  action: string,
  payload: Record<string, any>,
  now = new Date().toISOString(),
): CommsSnapshot {
  const data = structuredClone(snapshot);
  const put = (m: DirectoryMessage) => {
    const i = data.messages.findIndex((x) => x.id === m.id);
    if (i < 0) data.messages.unshift(m);
    else data.messages[i] = m;
  };
  let sent: DirectoryMessage | undefined;
  switch (action) {
    case "send":
    case "send-cable":
    case "save-message": {
      const input = payload.message || payload;
      const prior = data.messages.find((m) => m.id === input.id);
      if (prior && prior.folder !== "drafts" && prior.folder !== "templates")
        throw new Error("Only drafts and templates can be edited.");
      sent = message(
        prior?.folder === "templates" && action !== "save-message"
          ? { ...input, id: undefined }
          : input,
        action === "save-message"
          ? input.folder === "templates"
            ? "templates"
            : "drafts"
          : "sent",
        now,
      );
      put(sent);
      break;
    }
    case "reply": {
      const original = data.messages.find(
        (m) => m.threadId === payload.threadId,
      );
      if (!original) throw new Error("This thread no longer exists.");
      sent = message(
        {
          ...payload.message,
          id: undefined,
          threadId: original.threadId,
          contactId: original.contactId,
          caseId: original.caseId,
          classification: original.classification,
          inReplyTo: payload.message?.inReplyTo || original.id,
        },
        "sent",
        now,
      );
      put(sent);
      break;
    }
    case "archive":
    case "mark-read":
    case "link-case": {
      const item = data.messages.find((m) => m.id === payload.id);
      if (!item) throw new Error("Message not found.");
      if (action === "archive") item.folder = "archived";
      if (action === "link-case") item.caseId = payload.caseId;
      item.read = true;
      break;
    }
    case "save-contact": {
      const c = payload.contact;
      if (!c?.name?.trim()) throw new Error("A contact needs a name.");
      const contact = {
        ...c,
        id: c.id || createRecordId("CONTACT"),
        name: c.name.trim(),
        title: c.title || "",
        department: c.department || "Operations",
        extension: c.extension || "",
        email: c.email || "",
        status: c.status || "Available",
        avatar: c.avatar || c.name.slice(0, 2).toUpperCase(),
        dialable: !!c.dialable,
        priorityLine: !!c.priorityLine,
      };
      const i = data.contacts.findIndex((x) => x.id === contact.id);
      if (i < 0) data.contacts.push(contact);
      else data.contacts[i] = contact;
      break;
    }
    case "save-event": {
      const e = payload.event as CommsTrigger;
      if (!e?.name?.trim() || !e.action?.body?.trim())
        throw new Error("A trigger needs a name and message.");
      if (!["reply", "delay", "keyword"].includes(e.triggerType))
        throw new Error("Unknown trigger type.");
      if (!Number.isFinite(e.delaySeconds) || e.delaySeconds < 0)
        throw new Error("Delay must be zero or more seconds.");
      const event = {
        ...e,
        id: e.id || createRecordId("TRIGGER"),
        createdAt: now,
        dueAt:
          e.triggerType === "delay"
            ? new Date(Date.parse(now) + e.delaySeconds * 1000).toISOString()
            : undefined,
      };
      const i = data.events.findIndex((x) => x.id === event.id);
      if (i < 0) data.events.push(event);
      else data.events[i] = event;
      break;
    }
    case "tick":
      break;
    default:
      throw new Error(`Unsupported communications action: ${action}`);
  }
  if (sent && action !== "save-message") {
    for (const e of data.events) {
      if (
        !e.enabled ||
        e.triggerType === "delay" ||
        (e.matchContactId && e.matchContactId !== sent.contactId) ||
        (e.matchThreadId && e.matchThreadId !== sent.threadId)
      )
        continue;
      if (e.triggerType === "reply" && action !== "reply") continue;
      if (
        e.triggerType === "keyword" &&
        (!e.matchKeyword?.trim() ||
          !sent.body.toLowerCase().includes(e.matchKeyword.toLowerCase()))
      )
        continue;
      const id = `followup:${e.id}:${sent.id}`;
      if (
        data.pending?.some((p) => p.id === id) ||
        data.messages.some((m) => m.id === id)
      )
        continue;
      (data.pending ||= []).push({
        id,
        dueAt: new Date(Date.parse(now) + e.delaySeconds * 1000).toISOString(),
        threadId: sent.threadId,
        input: {
          ...e.action,
          caseId: e.action.caseId || sent.caseId,
          classification: sent.classification,
          contactId: e.action.contactId || sent.contactId,
        },
      });
    }
  }
  for (const e of data.events)
    if (e.enabled && e.triggerType === "delay" && e.dueAt && e.dueAt <= now) {
      const id = `followup:${e.id}:${e.createdAt}`;
      if (!data.messages.some((m) => m.id === id))
        put(message({ ...e.action, id }, e.action.folder || "inbox", now));
      e.enabled = false;
    }
  for (const p of data.pending || [])
    if (p.dueAt <= now && !data.messages.some((m) => m.id === p.id))
      put(
        message(
          { ...p.input, id: p.id, threadId: p.threadId },
          p.input.folder || "inbox",
          now,
        ),
      );
  data.pending = data.pending?.filter((p) => p.dueAt > now);
  return data;
}

export function projectComms(state: DGAState, data: CommsSnapshot): DGAState {
  const next = structuredClone(state);
  next.commsDirectory = data;
  next.communications = data.messages
    .filter(
      (m) =>
        m.kind === "cable" && m.folder !== "drafts" && m.folder !== "templates",
    )
    .map((m) => ({
      id: m.id,
      sender: m.senderName,
      recipient: m.recipient,
      subject: m.subject,
      body: m.body,
      timestamp: m.createdAt,
      read: m.read,
      status:
        m.folder === "archived" ? "ARCHIVED" : m.read ? "RESPONDED" : "UNREAD",
      priority: m.priority === "Routine" ? "Routine" : "Priority",
      classification: m.classification || "UNCLASSIFIED // FOUO",
      threadId: m.threadId,
      caseId: m.caseId,
      attachments: m.attachments,
    }));
  for (const m of next.communications) {
    const c = next.cases.find((c) => c.id === m.caseId);
    if (c && !c.communications.some((x) => x.communicationId === m.id))
      c.communications.push({
        communicationId: m.id,
        subject: m.subject,
        sender: m.sender,
        timestamp: m.timestamp,
      });
  }
  return next;
}
