export interface DialogueKnowledgeFact {
  id: string;
  text: string;
  intentKeywords?: string[];
}

export interface DialogueSelectionInput {
  worldScope: string;
  targetId: string;
  characterId: string;
  characterName: string;
  packageVersion?: number;
  question: string;
  facts: DialogueKnowledgeFact[];
  memory: Array<{ speaker?: string; text?: string; factIds?: string[] }>;
  knowledgeSignature: string;
  connected?: boolean;
  fetchImpl?: typeof fetch;
  nowMs?: number;
  cacheTtlMs?: number;
}

export interface DialogueSelectionOutput {
  factIds: string[];
  source: string;
  tier: 'scripted' | 'cached' | 'ai' | 'fallback';
}

interface CacheEntry {
  factIds: string[];
  source: string;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 120;
const dialogueCache = new Map<string, CacheEntry>();

export function clearDialogueSelectionCache() {
  dialogueCache.clear();
}

function normalizeQuestion(q: string): string {
  return q.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildCacheKey(input: DialogueSelectionInput): string {
  return [
    input.worldScope || 'default',
    input.targetId,
    input.characterId,
    input.packageVersion ?? 1,
    input.knowledgeSignature,
    normalizeQuestion(input.question),
  ].join('::');
}

export function localFactMatch(facts: DialogueKnowledgeFact[], question: string): string[] {
  const norm = normalizeQuestion(question);
  if (!norm || facts.length === 0) return [];
  const words = new Set(norm.split(' ').filter((w) => w.length >= 3));
  if (words.size === 0) return [];

  const scored = facts
    .map((f) => {
      const explicitHits = (f.intentKeywords ?? []).filter((k) => norm.includes(k.toLowerCase())).length;
      const textWords = normalizeQuestion(f.text).split(' ');
      const overlap = textWords.filter((w) => words.has(w)).length;
      return { id: f.id, score: explicitHits * 3 + overlap };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2).map((x) => x.id);
}

/**
 * Shared 3-tier grounded dialogue router:
 * Tier 1: Repeat consistency + narrow scripted/keyword match
 * Tier 2: Bounded expiring cache isolated by world, character, version, and knowledge signature
 * Tier 3: Grounded AI fact-ID selection with strict validation & deterministic local fallback
 */
export async function selectGroundedDialogueFacts(
  input: DialogueSelectionInput
): Promise<DialogueSelectionOutput> {
  const now = input.nowMs ?? Date.now();
  const ttl = input.cacheTtlMs ?? 5 * 60 * 1000;
  const validFactSet = new Set(input.facts.map((f) => f.id));

  // Tier 1a: Explicit repeat question returns previously disclosed facts consistently
  if (/\b(again|repeat|earlier|remember|previous|say that)\b/i.test(input.question) && Array.isArray(input.memory)) {
    const previous = [...input.memory]
      .reverse()
      .find((t) => (Array.isArray(t.factIds) && t.factIds.length > 0) || t.speaker === 'Caller');
    if (previous) {
      const prevIds = Array.isArray(previous.factIds)
        ? previous.factIds.filter((id) => validFactSet.has(id)).slice(0, 3)
        : input.facts.filter((f) => f.text === previous.text).map((f) => f.id).slice(0, 3);
      if (prevIds.length > 0) {
        return { factIds: prevIds, source: 'Scripted repeat memory', tier: 'scripted' };
      }
    }
  }

  // Tier 2: Bounded, isolated expiring cache
  const cacheKey = buildCacheKey(input);
  const cached = dialogueCache.get(cacheKey);
  if (cached) {
    if (cached.expiresAt > now) {
      const revalidated = cached.factIds.filter((id) => validFactSet.has(id));
      if (revalidated.length > 0) {
        return { factIds: revalidated, source: `${cached.source} (cached)`, tier: 'cached' };
      }
    }
    dialogueCache.delete(cacheKey);
  }

  // Tier 1b: High-confidence narrow scripted intent (explicit keyword hits >= 2)
  const norm = normalizeQuestion(input.question);
  const highConfScripted = input.facts
    .filter((f) => (f.intentKeywords ?? []).filter((k) => norm.includes(k.toLowerCase())).length >= 2)
    .map((f) => f.id)
    .slice(0, 2);

  if (highConfScripted.length > 0) {
    storeBoundedCache(cacheKey, highConfScripted, 'Scripted intent matcher', now + ttl);
    return { factIds: highConfScripted, source: 'Scripted intent matcher', tier: 'scripted' };
  }

  const fallbackIds = localFactMatch(input.facts, input.question);

  // Tier 3: Grounded AI fact-ID selection when connected and facts exist
  if (input.connected && input.facts.length > 0) {
    const fetcher = input.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
    if (fetcher) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetcher('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            npc: input.characterName,
            prompt: input.question,
            activeApp: 'dga-operations',
            contextScope: `${input.worldScope}:${input.targetId}:${input.characterId}`,
            context: JSON.stringify({ facts: input.facts, memory: input.memory.slice(-8) }),
            maxTokens: 160,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (['openai', 'google-gemini', 'groq'].includes(data?.provider)) {
            const cleaned = String(data.text || '').replace(/^```(?:json)?\s*|\s*```$/g, '');
            const parsed = JSON.parse(cleaned);
            if (
              Array.isArray(parsed?.factIds) &&
              parsed.factIds.length <= 3 &&
              parsed.factIds.every((id: unknown) => typeof id === 'string' && validFactSet.has(id))
            ) {
              const unique = [...new Set(parsed.factIds)] as string[];
              const src = `${data.provider} · grounded in character records`;
              storeBoundedCache(cacheKey, unique, src, now + ttl);
              return { factIds: unique, source: src, tier: 'ai' };
            }
          }
        }
      } catch {
        // Fall back safely to local deterministic matching
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (fallbackIds.length > 0) {
    storeBoundedCache(cacheKey, fallbackIds, 'Local record engine', now + ttl);
  }
  return { factIds: fallbackIds, source: 'Local record engine', tier: 'fallback' };
}

function storeBoundedCache(key: string, factIds: string[], source: string, expiresAt: number) {
  if (dialogueCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = dialogueCache.keys().next().value;
    if (oldest) dialogueCache.delete(oldest);
  }
  dialogueCache.set(key, { factIds, source, expiresAt });
}
