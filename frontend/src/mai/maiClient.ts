import type {
  AiTelemetrySummary,
  MaiActionLogEntry,
  MaiBriefingResponse,
  MaiConversation,
  MaiKnowledgeStatus,
  MaiMemoryCategory,
  MaiMessage,
  MaiPersonalMemory,
  MaiPreferences,
  MaiSourceReference,
} from './maiTypes';

export interface MaiChatPayload {
  citizenKey: string;
  displayName: string;
  maid: string;
  homeRealm: string;
  clearanceLevel: number;
  isAdmin: boolean;
  conversationId?: string;
  prompt: string;
  activeApp: string;
  clientContextSummary: string;
  preferredProvider?: string;
}

export interface MaiChatResult {
  conversationId: string;
  createdNewConversation: boolean;
  userMessage: MaiMessage;
  assistantMessage: MaiMessage;
  sources: MaiSourceReference[];
  savedMemory?: MaiPersonalMemory | null;
  provider: string;
  model: string;
}

function parseSources(msg: MaiMessage): MaiMessage {
  if (Array.isArray(msg.sources)) return msg;
  try {
    const parsed = msg.sourcesJson ? JSON.parse(msg.sourcesJson) : [];
    return { ...msg, sources: Array.isArray(parsed) ? parsed : [] };
  } catch {
    return { ...msg, sources: [] };
  }
}

export async function maiSendChat(payload: MaiChatPayload, signal?: AbortSignal): Promise<MaiChatResult> {
  const res = await fetch('/api/mai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `MAI request failed (${res.status})`);
  }
  const data = await res.json();
  return {
    ...data,
    userMessage: parseSources(data.userMessage),
    assistantMessage: parseSources(data.assistantMessage),
  };
}

export async function maiListConversations(citizenKey: string, search = '', includeArchived = false): Promise<MaiConversation[]> {
  const qs = new URLSearchParams({
    citizenKey,
    search,
    includeArchived: includeArchived ? 'true' : 'false',
  });
  const res = await fetch(`/api/mai/conversations?${qs.toString()}`);
  if (!res.ok) throw new Error('Failed to load conversations');
  const data = await res.json();
  return data.conversations || [];
}

export async function maiCreateConversation(citizenKey: string, title = 'New Conversation'): Promise<MaiConversation> {
  const res = await fetch('/api/mai/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ citizenKey, title }),
  });
  if (!res.ok) throw new Error('Failed to create conversation');
  const data = await res.json();
  return data.conversation;
}

export async function maiUpdateConversation(
  citizenKey: string,
  conversationId: string,
  patch: { title?: string; status?: 'active' | 'archived' },
): Promise<boolean> {
  const res = await fetch(`/api/mai/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ citizenKey, ...patch }),
  });
  return res.ok;
}

export async function maiDeleteConversation(citizenKey: string, conversationId: string): Promise<boolean> {
  const qs = new URLSearchParams({ citizenKey });
  const res = await fetch(`/api/mai/conversations/${encodeURIComponent(conversationId)}?${qs.toString()}`, {
    method: 'DELETE',
  });
  return res.ok;
}

export async function maiGetMessages(citizenKey: string, conversationId: string): Promise<MaiMessage[]> {
  const qs = new URLSearchParams({ citizenKey });
  const res = await fetch(`/api/mai/conversations/${encodeURIComponent(conversationId)}/messages?${qs.toString()}`);
  if (!res.ok) throw new Error('Failed to load messages');
  const data = await res.json();
  return (data.messages || []).map(parseSources);
}

export async function maiListMemories(citizenKey: string, category = ''): Promise<MaiPersonalMemory[]> {
  const qs = new URLSearchParams({ citizenKey, category });
  const res = await fetch(`/api/mai/memories?${qs.toString()}`);
  if (!res.ok) throw new Error('Failed to load memories');
  const data = await res.json();
  return data.memories || [];
}

export async function maiAddMemory(
  citizenKey: string,
  category: MaiMemoryCategory,
  content: string,
  source = 'user',
): Promise<MaiPersonalMemory> {
  const res = await fetch('/api/mai/memories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ citizenKey, category, content, source }),
  });
  if (!res.ok) throw new Error('Failed to save memory');
  const data = await res.json();
  return data.memory;
}

export async function maiUpdateMemory(
  citizenKey: string,
  memoryId: string,
  patch: { content?: string; category?: MaiMemoryCategory },
): Promise<boolean> {
  const res = await fetch(`/api/mai/memories/${encodeURIComponent(memoryId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ citizenKey, ...patch }),
  });
  return res.ok;
}

export async function maiDeleteMemory(citizenKey: string, memoryId: string): Promise<boolean> {
  const qs = new URLSearchParams({ citizenKey });
  const res = await fetch(`/api/mai/memories/${encodeURIComponent(memoryId)}?${qs.toString()}`, {
    method: 'DELETE',
  });
  return res.ok;
}

export async function maiGetPreferences(citizenKey: string): Promise<MaiPreferences> {
  const qs = new URLSearchParams({ citizenKey });
  const res = await fetch(`/api/mai/preferences?${qs.toString()}`);
  if (!res.ok) throw new Error('Failed to load preferences');
  const data = await res.json();
  return data.preferences;
}

export async function maiSavePreferences(
  citizenKey: string,
  patch: Partial<Omit<MaiPreferences, 'citizenKey' | 'updatedAt'>>,
): Promise<MaiPreferences> {
  const res = await fetch('/api/mai/preferences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ citizenKey, ...patch }),
  });
  if (!res.ok) throw new Error('Failed to save preferences');
  const data = await res.json();
  return data.preferences;
}

export async function maiFetchBriefing(params: {
  citizenKey: string;
  name: string;
  maid: string;
  realm: string;
  clearance: number;
  isAdmin: boolean;
}): Promise<MaiBriefingResponse> {
  const qs = new URLSearchParams({
    citizenKey: params.citizenKey,
    name: params.name,
    maid: params.maid,
    realm: params.realm,
    clearance: String(params.clearance),
    isAdmin: params.isAdmin ? 'true' : 'false',
  });
  const res = await fetch(`/api/mai/briefing?${qs.toString()}`);
  if (!res.ok) throw new Error('Failed to load briefing');
  return res.json();
}

export async function maiReindexWorldBible(): Promise<MaiKnowledgeStatus> {
  const res = await fetch('/api/mai/knowledge/reindex', { method: 'POST' });
  if (!res.ok) throw new Error('Failed to reindex World Bible');
  const data = await res.json();
  return data.status;
}

export async function maiFetchTelemetry(): Promise<AiTelemetrySummary | null> {
  try {
    const res = await fetch('/api/ai/telemetry');
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function maiLogAction(entry: {
  citizenKey: string;
  conversationId: string;
  actionId: string;
  label: string;
  paramsJson?: string;
  status: string;
  resultMessage: string;
}): Promise<MaiActionLogEntry | null> {
  try {
    const res = await fetch('/api/mai/actions/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.action || null;
  } catch {
    return null;
  }
}

export async function maiListActionLogs(citizenKey: string): Promise<MaiActionLogEntry[]> {
  try {
    const qs = new URLSearchParams({ citizenKey });
    const res = await fetch(`/api/mai/actions?${qs.toString()}`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.actions || [];
  } catch {
    return [];
  }
}

export async function maiResetWorldScoped(citizenKey: string, clearPersonalMemories = false): Promise<boolean> {
  const res = await fetch('/api/mai/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ citizenKey, clearPersonalMemories }),
  });
  return res.ok;
}
