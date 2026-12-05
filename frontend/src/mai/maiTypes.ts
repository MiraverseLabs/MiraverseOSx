export type MaiViewId = 'home' | 'conversations' | 'briefing' | 'memory' | 'settings';

export type MaiManifestationForm = 'icon' | 'panel' | 'full';

export type MaiAutonomyLevel = 'manual' | 'assisted' | 'proactive' | 'delegated';

export type MaiAssistantState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'notifying'
  | 'manifesting'
  | 'dismissing'
  | 'unavailable'
  | 'error';

export type MaiMemoryCategory =
  | 'preference'
  | 'goal'
  | 'instruction'
  | 'relationship'
  | 'routine'
  | 'experience'
  | 'event'
  | 'commitment';

export interface MaiSourceReference {
  kind: 'world-bible' | 'database' | 'living-world' | 'mai-memory' | 'os-state' | string;
  title: string;
  location: string;
  excerpt: string;
}

export interface MaiConversation {
  id: string;
  citizenKey: string;
  title: string;
  status: 'active' | 'archived' | string;
  contextJson: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessagePreview: string;
}

export interface MaiMessage {
  id: string;
  conversationId: string;
  citizenKey: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: string;
  model?: string;
  sources?: MaiSourceReference[];
  sourcesJson?: string;
  actionsJson?: string;
  createdAt: string;
  failed?: boolean;
  retryPrompt?: string;
  proposedAction?: MaiActionProposal | null;
}

export interface MaiPersonalMemory {
  id: string;
  citizenKey: string;
  category: MaiMemoryCategory | string;
  content: string;
  source: string;
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface MaiPreferences {
  citizenKey: string;
  autonomyLevel: MaiAutonomyLevel;
  manifestationMode: MaiManifestationForm;
  proactiveBriefings: boolean;
  memoryEnabled: boolean;
  reducedMotion: boolean;
  updatedAt: string;
}

export interface MaiActionProposal {
  actionId: string;
  label: string;
  description: string;
  appId?: string;
  section?: string;
  requiresConfirmation: boolean;
  consequenceNote?: string;
  status?: 'pending' | 'executed' | 'cancelled' | 'denied';
  resultMessage?: string;
}

export interface MaiActionLogEntry {
  id: string;
  citizenKey: string;
  conversationId: string;
  actionId: string;
  label: string;
  paramsJson: string;
  status: string;
  resultMessage: string;
  createdAt: string;
}

export interface MaiKnowledgeStatus {
  available: boolean;
  sourcePath: string;
  chunkCount: number;
  chapterCount: number;
  indexedAtUtc: string;
}

export interface MaiBriefingResponse {
  briefing: {
    livingWorld: {
      connected: boolean;
      engineMode: string;
      liveRunId: string;
      livingCitizenCount: number;
      worldDateSummary: string;
      offlineBriefingHeadline: string;
      offlineHighlights: string[];
      recentEvents: string[];
    };
    upcomingConcerts: Array<{ id: string; name: string; summary: string }>;
    openAuditions: Array<{ id: string; name: string; summary: string }>;
    canonicalCitizenCount: number;
    activeGeneratedCitizenCount: number;
    speciesCount: number;
  };
  knowledgeStatus: MaiKnowledgeStatus;
}

export interface AiTelemetrySummary {
  dailyBudgetUsd: number;
  dailySpentUsd: number;
  budgetRemainingUsd: number;
  budgetExceeded: boolean;
  totalRequestsToday: number;
  cacheHitsToday: number;
  geminiConfigured: boolean;
  openAiConfigured: boolean;
  groqConfigured: boolean;
  activeProvider: string;
}
