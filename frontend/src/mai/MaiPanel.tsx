import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Brain,
  Briefcase,
  Calendar,
  Check,
  Coins,
  Edit3,
  FileText,
  Globe,
  GraduationCap,
  Home,
  Mail,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Shield,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useOSStore } from '../store/useOSStore';
import { useCommsStore } from '../store/useCommsStore';
import { hasCreatorAccess } from '../gameplay/localCredentials';
import { gameDate } from '../gameplay/RealTimeClock';
import { weatherForCycle } from '../gameplay/worldWeather';
import { getCelestialState } from '../data/meridionWorld';
import maiSpeech, { type MaiSpeechState } from '../services/maiSpeechService';
import maiMouth, { type MouthSignalState } from '../services/maiMouthSignal';
import MaiEmblem from './MaiEmblem';
import {
  detectMaiActionProposal,
  executeMaiActionProposal,
} from './maiActionRegistry';
import {
  maiAddMemory,
  maiCreateConversation,
  maiDeleteConversation,
  maiDeleteMemory,
  maiFetchBriefing,
  maiFetchTelemetry,
  maiGetMessages,
  maiGetPreferences,
  maiListActionLogs,
  maiListConversations,
  maiListMemories,
  maiLogAction,
  maiReindexWorldBible,
  maiResetWorldScoped,
  maiSavePreferences,
  maiSendChat,
  maiUpdateConversation,
  maiUpdateMemory,
} from './maiClient';
import type {
  AiTelemetrySummary,
  MaiActionLogEntry,
  MaiActionProposal,
  MaiAssistantState,
  MaiAutonomyLevel,
  MaiBriefingResponse,
  MaiConversation,
  MaiManifestationForm,
  MaiMemoryCategory,
  MaiMessage,
  MaiPersonalMemory,
  MaiPreferences,
  MaiViewId,
} from './maiTypes';

interface MaiPanelProps {
  open: boolean;
  onClose: () => void;
  speechState: MaiSpeechState;
  mouthState: MouthSignalState;
  onAssistantStateChange?: (state: MaiAssistantState) => void;
}

const MEMORY_CATEGORIES: MaiMemoryCategory[] = [
  'preference',
  'instruction',
  'goal',
  'routine',
  'relationship',
  'experience',
  'event',
  'commitment',
];

const AUTONOMY_DESCRIPTIONS: Record<MaiAutonomyLevel, string> = {
  manual: 'Responds only when summoned. No proactive prompts.',
  assisted: 'Offers contextual suggestions and prepares actions for your approval.',
  proactive: 'Initiates relevant reminders, briefings, and world-change notices.',
  delegated: 'Performs explicitly authorized routine navigation while keeping consequential actions gated.',
};

function greetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatTime(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function MaiPanel({
  open,
  onClose,
  speechState,
  mouthState,
  onAssistantStateChange,
}: MaiPanelProps) {
  const gameplay = useOSStore(s => s.gameplay);
  const windows = useOSStore(s => s.windows);
  const activeWindowId = useOSStore(s => s.activeWindowId);
  const openAppWorkspace = useOSStore(s => s.openAppWorkspace);
  const emails = useCommsStore(s => s.emails);
  const readEmailIds = useCommsStore(s => s.readEmailIds);
  const trashedEmailIds = useCommsStore(s => s.trashedEmailIds);
  const archivedEmailIds = useCommsStore(s => s.archivedEmailIds);

  const player = gameplay?.player || {};
  const playerName: string = player.name || 'Citizen';
  const maid: string = gameplay?.identity?.maid || gameplay?.identity?.citizenId || '';
  const homeRealm: string = gameplay?.identity?.homeland || gameplay?.identity?.declaredRegion || 'Orynvell';
  const clearanceLevel: number = player.clearanceLevel ?? 1;
  const isAdmin: boolean = hasCreatorAccess(player);
  const citizenKey = (maid || playerName || 'citizen:default').trim().toLowerCase();

  const [view, setView] = useState<MaiViewId>('home');
  const [form, setForm] = useState<MaiManifestationForm>('panel');
  const [highContrast, setHighContrast] = useState(false);

  // Conversations & Messages
  const [conversations, setConversations] = useState<MaiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [messages, setMessages] = useState<MaiMessage[]>([]);
  const [convSearch, setConvSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // Composer, Speech Input & Processing State
  const [draft, setDraft] = useState('');
  const [processing, setProcessing] = useState(false);
  const [listening, setListening] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<any>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const speechRecognitionSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  // Briefing, Memories, Preferences, Telemetry, Action Logs
  const [briefingData, setBriefingData] = useState<MaiBriefingResponse | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [memories, setMemories] = useState<MaiPersonalMemory[]>([]);
  const [memFilter, setMemFilter] = useState<string>('all');
  const [newMemCat, setNewMemCat] = useState<MaiMemoryCategory>('preference');
  const [newMemText, setNewMemText] = useState('');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editingMemText, setEditingMemText] = useState('');

  const [prefs, setPrefs] = useState<MaiPreferences>({
    citizenKey,
    autonomyLevel: 'assisted',
    manifestationMode: 'panel',
    proactiveBriefings: true,
    memoryEnabled: true,
    reducedMotion: false,
    updatedAt: '',
  });
  const [telemetry, setTelemetry] = useState<AiTelemetrySummary | null>(null);
  const [actionLogs, setActionLogs] = useState<MaiActionLogEntry[]>([]);
  const [reindexing, setReindexing] = useState(false);

  // Real-time OS metrics (no fabricated numbers)
  const unreadMailCount = useMemo(
    () =>
      emails.filter(
        m =>
          !m.read &&
          !readEmailIds.includes(m.id) &&
          (m.folder || 'inbox') === 'inbox' &&
          !trashedEmailIds.includes(m.id) &&
          !archivedEmailIds.includes(m.id),
      ).length,
    [emails, readEmailIds, trashedEmailIds, archivedEmailIds],
  );

  const activeMissions = useMemo(
    () => Object.values(player.worknetOrders || {}).filter((o: any) => o.status === 'active') as any[],
    [player.worknetOrders],
  );

  const enrolledCourses = useMemo(
    () => Object.values(player.academics?.enrollments || {}).filter((c: any) => c && c.status !== 'completed') as any[],
    [player.academics],
  );

  const activeWindow = useMemo(
    () => windows.find(w => w.id === activeWindowId && !w.isMinimized) || null,
    [windows, activeWindowId],
  );

  const now = gameDate(gameplay, new Date());
  const cycleCount = gameplay?.timeCycleCount ?? 28;
  const celestial = getCelestialState(cycleCount, gameplay?.realTimeClock ? now : undefined);
  const weather = weatherForCycle(cycleCount);

  // Compute REAL assistant state (never fake listening/speaking/processing)
  const assistantState: MaiAssistantState = useMemo(() => {
    if (backendError) return 'error';
    if (listening) return 'listening';
    if (processing || speechState.generating) return 'processing';
    if (speechState.speaking) return 'speaking';
    if (unreadMailCount > 0 && prefs.autonomyLevel === 'proactive') return 'notifying';
    return 'idle';
  }, [backendError, listening, processing, speechState.generating, speechState.speaking, unreadMailCount, prefs.autonomyLevel]);

  const stopVoiceInput = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const toggleVoiceInput = useCallback(() => {
    if (!speechRecognitionSupported) return;
    if (listening) {
      stopVoiceInput();
      return;
    }
    try {
      const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onstart = () => setListening(true);
      rec.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript || '';
        }
        if (transcript.trim()) setDraft(transcript.trim());
      };
      rec.onerror = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
    }
  }, [speechRecognitionSupported, listening, stopVoiceInput]);

  useEffect(() => {
    if (!open) stopVoiceInput();
    return () => stopVoiceInput();
  }, [open, stopVoiceInput]);

  const speakText = useCallback((text: string) => {
    const clean = (text || '').replace(/\*\*/g, '').replace(/`/g, '').trim();
    if (!clean) return;
    if (!speechState.enabled) maiSpeech.setEnabled(true);
    if (speechState.muted) maiSpeech.setMuted(false);
    maiSpeech.speak(clean, { interrupt: true });
  }, [speechState.enabled, speechState.muted]);

  const handleReadBriefingAloud = useCallback(() => {
    const parts = [
      `${greetingForHour(now.getHours())}, ${playerName}.`,
      `Today is ${celestial.monthName} ${celestial.dayOfMonth}, Cycle ${celestial.cycle}, with ${weather} skies.`,
      `You have ${activeMissions.length} active WORKNET orders, ${enrolledCourses.length} active courses, and ${unreadMailCount} unread AureMail messages.`,
    ];
    if (briefingData?.briefing.livingWorld.connected) {
      parts.push(
        `The Living World Engine is active with ${briefingData.briefing.livingWorld.livingCitizenCount} citizens.`,
      );
      if (briefingData.briefing.livingWorld.offlineBriefingHeadline) {
        parts.push(briefingData.briefing.livingWorld.offlineBriefingHeadline);
      }
    }
    speakText(parts.join(' '));
  }, [now, playerName, celestial, weather, activeMissions.length, enrolledCourses.length, unreadMailCount, briefingData, speakText]);

  useEffect(() => {
    onAssistantStateChange?.(assistantState);
  }, [assistantState, onAssistantStateChange]);

  const buildClientContextSummary = useCallback(() => {
    const parts = [
      `Active app: ${activeWindow?.title || 'Desktop'}`,
      `Cycle ${celestial.cycle} (${celestial.monthName} ${celestial.dayOfMonth}), Weather: ${weather}`,
      `Credits: ${player.credits ?? 0}, Bits: ${player.bits ?? 0}, Bio-Aura: ${player.auraHealth ?? 100}%`,
      `Unread AureMail: ${unreadMailCount}, Active WORKNET missions: ${activeMissions.length}, Active courses: ${enrolledCourses.length}`,
    ];
    return parts.join('; ');
  }, [activeWindow, celestial, weather, player.credits, player.bits, player.auraHealth, unreadMailCount, activeMissions.length, enrolledCourses.length]);

  // Hydrate MAI backend data on open or citizen change
  const refreshConversations = useCallback(async () => {
    try {
      const list = await maiListConversations(citizenKey, convSearch, showArchived);
      setConversations(list);
      setBackendError(null);
      if (!activeConvId && list.length > 0) {
        setActiveConvId(list[0].id);
      }
    } catch {
      setBackendError('MAI backend is offline. Check that the MiraverseOSx .NET host is running.');
    }
  }, [citizenKey, convSearch, showArchived, activeConvId]);

  const refreshBriefing = useCallback(async () => {
    setBriefingLoading(true);
    try {
      const data = await maiFetchBriefing({
        citizenKey,
        name: playerName,
        maid,
        realm: homeRealm,
        clearance: clearanceLevel,
        isAdmin,
      });
      setBriefingData(data);
      setBackendError(null);
    } catch {
      setBriefingData(null);
    } finally {
      setBriefingLoading(false);
    }
  }, [citizenKey, playerName, maid, homeRealm, clearanceLevel, isAdmin]);

  const refreshMemories = useCallback(async () => {
    try {
      const list = await maiListMemories(citizenKey, memFilter === 'all' ? '' : memFilter);
      setMemories(list);
    } catch {
      // Keep existing list
    }
  }, [citizenKey, memFilter]);

  useEffect(() => {
    if (!open) return;
    void refreshConversations();
    void refreshBriefing();
    void refreshMemories();
    void maiGetPreferences(citizenKey)
      .then(p => {
        setPrefs(p);
        if (p.manifestationMode === 'full') setForm('full');
      })
      .catch(() => {});
    void maiFetchTelemetry().then(setTelemetry);
    void maiListActionLogs(citizenKey).then(setActionLogs);
  }, [open, citizenKey]);

  useEffect(() => {
    if (!open) return;
    void refreshConversations();
  }, [convSearch, showArchived]);

  useEffect(() => {
    if (!open || !activeConvId) {
      if (!activeConvId) setMessages([]);
      return;
    }
    void maiGetMessages(citizenKey, activeConvId)
      .then(setMessages)
      .catch(() => {});
  }, [open, citizenKey, activeConvId]);

  useEffect(() => {
    if (!open) return;
    void refreshMemories();
  }, [memFilter]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: prefs.reducedMotion ? 'auto' : 'smooth' });
  }, [messages.length, processing, view]);

  // Escape closes panel cleanly
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleStopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setProcessing(false);
  };

  const handleSendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || processing) return;

    setView('conversations');
    setDraft('');
    setBackendError(null);
    setProcessing(true);

    const proposal = detectMaiActionProposal(clean, player);
    const optimisticUser: MaiMessage = {
      id: `temp-${Date.now()}`,
      conversationId: activeConvId,
      citizenKey,
      role: 'user',
      content: clean,
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimisticUser]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await maiSendChat(
        {
          citizenKey,
          displayName: playerName,
          maid,
          homeRealm,
          clearanceLevel,
          isAdmin,
          conversationId: activeConvId || undefined,
          prompt: clean,
          activeApp: activeWindow?.id || 'desktop',
          clientContextSummary: buildClientContextSummary(),
        },
        controller.signal,
      );

      if (res.conversationId && res.conversationId !== activeConvId) {
        setActiveConvId(res.conversationId);
      }

      // Auto-execute non-consequential navigation if autonomy is delegated; otherwise attach proposal card
      let attachedProposal = proposal;
      if (proposal && !proposal.requiresConfirmation && proposal.status !== 'denied' && prefs.autonomyLevel === 'delegated') {
        const exec = executeMaiActionProposal(proposal);
        attachedProposal = { ...proposal, status: exec.ok ? 'executed' : 'denied', resultMessage: exec.message };
        void maiLogAction({
          citizenKey,
          conversationId: res.conversationId,
          actionId: proposal.actionId,
          label: proposal.label,
          status: exec.ok ? 'executed' : 'failed',
          resultMessage: exec.message,
        });
      }

      const finalAssistant: MaiMessage = {
        ...res.assistantMessage,
        sources: res.sources,
        proposedAction: attachedProposal,
      };

      setMessages(prev => [
        ...prev.filter(m => m.id !== optimisticUser.id),
        res.userMessage,
        finalAssistant,
      ]);

      if (res.savedMemory) {
        setMemories(prev => [res.savedMemory!, ...prev.filter(m => m.id !== res.savedMemory!.id)]);
      }

      void refreshConversations();
      void maiFetchTelemetry().then(setTelemetry);

      if (speechState.enabled && !speechState.muted && finalAssistant.content) {
        maiSpeech.speak(finalAssistant.content.replace(/\*\*/g, ''), { interrupt: true });
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setMessages(prev => [
          ...prev,
          {
            id: `aborted-${Date.now()}`,
            conversationId: activeConvId,
            citizenKey,
            role: 'assistant',
            content: 'Generation stopped.',
            createdAt: new Date().toISOString(),
          },
        ]);
      } else {
        setBackendError(err?.message || 'Unable to reach MAI backend.');
        setMessages(prev => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            conversationId: activeConvId,
            citizenKey,
            role: 'assistant',
            content: 'I could not reach the MAI service to complete that request.',
            createdAt: new Date().toISOString(),
            failed: true,
            retryPrompt: clean,
            proposedAction: proposal,
          },
        ]);
      }
    } finally {
      abortRef.current = null;
      setProcessing(false);
    }
  };

  const handleConfirmAction = async (msgId: string, proposal: MaiActionProposal, approved: boolean) => {
    if (!approved) {
      setMessages(prev =>
        prev.map(m =>
          m.id === msgId && m.proposedAction
            ? { ...m, proposedAction: { ...m.proposedAction, status: 'cancelled', resultMessage: 'Cancelled by citizen.' } }
            : m,
        ),
      );
      await maiLogAction({
        citizenKey,
        conversationId: activeConvId,
        actionId: proposal.actionId,
        label: proposal.label,
        status: 'cancelled',
        resultMessage: 'Cancelled by citizen.',
      });
      return;
    }

    const exec = executeMaiActionProposal(proposal);
    setMessages(prev =>
      prev.map(m =>
        m.id === msgId && m.proposedAction
          ? {
              ...m,
              proposedAction: {
                ...m.proposedAction,
                status: exec.ok ? 'executed' : 'denied',
                resultMessage: exec.message,
              },
            }
          : m,
      ),
    );
    await maiLogAction({
      citizenKey,
      conversationId: activeConvId,
      actionId: proposal.actionId,
      label: proposal.label,
      status: exec.ok ? 'executed' : 'failed',
      resultMessage: exec.message,
    });
    void maiListActionLogs(citizenKey).then(setActionLogs);
  };

  const handleNewConversation = async () => {
    try {
      const conv = await maiCreateConversation(citizenKey, 'New Conversation');
      setConversations(prev => [conv, ...prev]);
      setActiveConvId(conv.id);
      setMessages([]);
      setView('conversations');
    } catch {
      setActiveConvId('');
      setMessages([]);
      setView('conversations');
    }
  };

  const handleSaveRename = async (id: string) => {
    const clean = renameText.trim();
    if (!clean) {
      setRenamingId(null);
      return;
    }
    await maiUpdateConversation(citizenKey, id, { title: clean });
    setRenamingId(null);
    void refreshConversations();
  };

  const handleToggleArchive = async (conv: MaiConversation) => {
    const nextStatus = conv.status === 'archived' ? 'active' : 'archived';
    await maiUpdateConversation(citizenKey, conv.id, { status: nextStatus });
    if (conv.id === activeConvId && nextStatus === 'archived' && !showArchived) {
      setActiveConvId('');
      setMessages([]);
    }
    void refreshConversations();
  };

  const handleDeleteConversation = async (id: string) => {
    await maiDeleteConversation(citizenKey, id);
    if (id === activeConvId) {
      setActiveConvId('');
      setMessages([]);
    }
    void refreshConversations();
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newMemText.trim();
    if (!clean) return;
    try {
      const saved = await maiAddMemory(citizenKey, newMemCat, clean, 'user');
      setMemories(prev => [saved, ...prev.filter(m => m.id !== saved.id)]);
      setNewMemText('');
    } catch {
      setBackendError('Failed to save personal memory.');
    }
  };

  const handleSaveMemoryEdit = async (id: string) => {
    const clean = editingMemText.trim();
    if (!clean) {
      setEditingMemId(null);
      return;
    }
    await maiUpdateMemory(citizenKey, id, { content: clean });
    setEditingMemId(null);
    void refreshMemories();
  };

  const handleDeleteMemory = async (id: string) => {
    await maiDeleteMemory(citizenKey, id);
    setMemories(prev => prev.filter(m => m.id !== id));
  };

  const handleUpdatePref = async (patch: Partial<Omit<MaiPreferences, 'citizenKey' | 'updatedAt'>>) => {
    const optimistic = { ...prefs, ...patch };
    setPrefs(optimistic);
    if (patch.manifestationMode === 'panel' || patch.manifestationMode === 'full') {
      setForm(patch.manifestationMode);
    }
    try {
      const saved = await maiSavePreferences(citizenKey, patch);
      setPrefs(saved);
    } catch {
      // Keep optimistic UI state
    }
  };

  // Dynamic quick actions tied to actual available MiraverseOSx services & live state
  const quickServices = useMemo(() => {
    const items = [
      { id: 'jobs', label: 'WORKNET', meta: `${activeMissions.length} active`, icon: Briefcase, appId: 'jobs' },
      { id: 'mail', label: 'AureMail', meta: `${unreadMailCount} unread`, icon: Mail, appId: 'mail' },
      { id: 'campus', label: 'CAMPUS', meta: `${enrolledCourses.length} courses`, icon: GraduationCap, appId: 'campus' },
      { id: 'files', label: 'Fylo Files', meta: 'Documents', icon: FileText, appId: 'files' },
      { id: 'finance', label: 'ORYN', meta: `${(player.credits ?? 0).toLocaleString()} ₡`, icon: Coins, appId: 'finance' },
      { id: 'passport', label: 'Citizen Hub', meta: `Clearance L${clearanceLevel}`, icon: UserCheck, appId: 'passport' },
      { id: 'browser', label: 'VerseNet', meta: 'Portals & News', icon: Globe, appId: 'browser' },
      { id: 'lore', label: 'Chronology', meta: `Cycle ${celestial.cycle}`, icon: BookOpen, appId: 'lore', section: 'chronology' },
    ];
    return items;
  }, [activeMissions.length, unreadMailCount, enrolledCourses.length, player.credits, clearanceLevel, celestial.cycle]);

  const contextualSuggestions = useMemo(() => {
    const list: string[] = [];
    if (unreadMailCount > 0) list.push(`Show my messages (${unreadMailCount} unread)`);
    if (activeMissions.length > 0) list.push('What WORKNET assignments do I have?');
    list.push(`What is happening in ${homeRealm} today?`);
    list.push('Summarize the Seven Color Houses from the World Bible');
    return list.slice(0, 4);
  }, [unreadMailCount, activeMissions.length, homeRealm]);

  if (!open) return null;

  const isReducedMotion = prefs.reducedMotion;
  const mouthScale = speechState.speaking ? 1 + Math.min(0.03, mouthState.open * 0.035) : 1;

  return (
    <div
      className={`mai-overlay ${form === 'full' ? 'mai-overlay--full' : 'mai-overlay--panel'}`}
      data-reduced-motion={isReducedMotion ? 'true' : undefined}
      data-high-contrast={highContrast ? 'true' : undefined}
    >
      <section
        className={`mai-window mai-window--${form}`}
        role="dialog"
        aria-label="MAI — Miraverse Artificial Intelligence"
      >
        {/* TOP TITLE BAR */}
        <header className="mai-header">
          <div className="mai-header-brand">
            <MaiEmblem size={24} state={assistantState} mouthOpen={mouthState.open} />
            <div className="mai-header-titles">
              <div className="mai-brand-row">
                <h2 className="mai-brand-name">MAI</h2>
                <span className="mai-brand-sub">Miraverse Artificial Intelligence</span>
              </div>
              <p className="mai-brand-tagline">
                Personal Assistant, System Guide, and Connected Companion
              </p>
            </div>
          </div>

          <div className="mai-header-controls">
            <span className={`mai-state-pill mai-state-pill--${assistantState}`} role="status" aria-live="polite">
              <span className="mai-state-dot" aria-hidden="true" />
              <span>{assistantState.toUpperCase()}</span>
            </span>

            {(speechState.speaking || speechState.generating) && (
              <button
                type="button"
                className="mai-icon-btn"
                onClick={() => maiSpeech.stop()}
                title="Stop MAI voice"
                aria-label="Stop MAI voice"
              >
                <Square size={13} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              className="mai-icon-btn"
              onClick={() => maiSpeech.toggleMute()}
              aria-pressed={speechState.muted}
              title={speechState.muted ? 'Unmute MAI voice' : 'Mute MAI voice'}
              aria-label={speechState.muted ? 'Unmute MAI voice' : 'Mute MAI voice'}
            >
              {speechState.muted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="mai-icon-btn"
              onClick={() => setForm(f => (f === 'full' ? 'panel' : 'full'))}
              title={form === 'full' ? 'Switch to Panel Form' : 'Expand to Full Form'}
              aria-label={form === 'full' ? 'Switch to Panel Form' : 'Expand to Full Form'}
            >
              {form === 'full' ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="mai-icon-btn mai-icon-btn--close"
              onClick={onClose}
              title="Close MAI (Esc)"
              aria-label="Close MAI"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* BODY: Left Character Stage + Main Content + Right Vertical Navigation Rail */}
        <div className="mai-body">
          {/* LEFT INTEGRATED CHARACTER ARTWORK STAGE */}
          <aside className="mai-character-stage" aria-label="MAI Manifestation">
            <div className="mai-stage-ornament mai-stage-ornament--top" aria-hidden="true">✦</div>
            <div className="mai-bust-frame">
              <img
                src="/media/mai/mai-bust.png"
                alt="MAI — Miraverse Artificial Intelligence"
                className="mai-bust-img"
                style={{ transform: isReducedMotion ? undefined : `scale(${mouthScale})` }}
              />
            </div>
            <div className="mai-stage-footer">
              <div className="mai-stage-citizen">
                <span className="mai-stage-label">
                  {speechState.generating
                    ? 'SYNTHESIZING VOICE…'
                    : speechState.speaking
                      ? 'SPEAKING'
                      : listening
                        ? 'LISTENING'
                        : 'INSTANCE'}
                </span>
                <strong>{playerName}</strong>
                <span>{homeRealm} · L{clearanceLevel}{isAdmin ? ' · Admin' : ''}</span>
              </div>
              <div className="mai-stage-voice-bar" aria-hidden="true">
                <span
                  className="mai-stage-voice-fill"
                  style={{ width: `${speechState.speaking ? Math.max(12, Math.round(mouthState.open * 100)) : 0}%` }}
                />
              </div>
            </div>
          </aside>

          {/* CENTER ACTIVE VIEW */}
          <div className="mai-main-pane">
            {backendError && (
              <div className="mai-error-banner" role="alert">
                <span>{backendError}</span>
                <button type="button" onClick={() => setBackendError(null)} aria-label="Dismiss notice">
                  <X size={13} />
                </button>
              </div>
            )}

            {/* VIEW 1: HOME */}
            {view === 'home' && (
              <div className="mai-view mai-view-home">
                <div className="mai-greeting-block">
                  <div className="mai-section-head">
                    <div className="mai-eyebrow">✦ {celestial.monthName} {celestial.dayOfMonth} · Cycle {celestial.cycle} · {weather}</div>
                    <button
                      type="button"
                      className="mai-btn-ghost mai-btn-sm"
                      onClick={() =>
                        speakText(
                          `${greetingForHour(now.getHours())}, ${playerName}. Your MiraverseOSx systems are operational. How may I assist you today?`,
                        )
                      }
                      title="Hear MAI speak her greeting"
                    >
                      <Volume2 size={12} aria-hidden="true" /> Speak
                    </button>
                  </div>
                  <h3 className="mai-greeting-title">
                    {greetingForHour(now.getHours())}, {playerName}.
                  </h3>
                  <p className="mai-greeting-copy">
                    {briefingData?.briefing.livingWorld.connected
                      ? `Connected to the Native Living World Engine (${briefingData.briefing.livingWorld.livingCitizenCount} active citizens) and the Meridion World Bible (${briefingData.knowledgeStatus.chapterCount} chapters indexed).`
                      : 'Ready to assist across your workspace, records, and Meridion lore.'}
                  </p>
                </div>

                {/* Contextual Suggestions */}
                <div className="mai-section">
                  <div className="mai-section-head">
                    <h4>Contextual Suggestions</h4>
                  </div>
                  <div className="mai-suggestion-list">
                    {contextualSuggestions.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="mai-suggestion-btn"
                        onClick={() => void handleSendPrompt(s)}
                      >
                        <Sparkles size={13} aria-hidden="true" />
                        <span>{s}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dynamic Available Services Grid */}
                <div className="mai-section">
                  <div className="mai-section-head">
                    <h4>Connected Workspace Services</h4>
                  </div>
                  <div className="mai-service-grid">
                    {quickServices.map(svc => {
                      const Icon = svc.icon;
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          className="mai-service-tile"
                          onClick={() => {
                            openAppWorkspace(svc.appId, svc.section);
                            void maiLogAction({
                              citizenKey,
                              conversationId: activeConvId,
                              actionId: `quick-${svc.id}`,
                              label: `Open ${svc.label}`,
                              status: 'executed',
                              resultMessage: `Opened ${svc.label} from MAI Home.`,
                            });
                          }}
                        >
                          <Icon size={16} aria-hidden="true" />
                          <span className="mai-service-name">{svc.label}</span>
                          <span className="mai-service-meta">{svc.meta}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Ask Composer on Home */}
                <form
                  className="mai-composer mai-composer--home"
                  onSubmit={e => {
                    e.preventDefault();
                    void handleSendPrompt(draft);
                  }}
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    placeholder={listening ? 'Listening… speak now' : 'Ask MAI about Meridion, your briefing, or open an app…'}
                    aria-label="Message MAI"
                  />
                  <button
                    type="button"
                    className={`mai-btn-mic ${listening ? 'is-listening' : ''}`}
                    disabled={!speechRecognitionSupported}
                    aria-pressed={listening}
                    onClick={toggleVoiceInput}
                    title={
                      !speechRecognitionSupported
                        ? 'Voice input unavailable in this browser'
                        : listening
                          ? 'Stop listening'
                          : 'Speak to MAI'
                    }
                    aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                  >
                    {listening ? <MicOff size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}
                  </button>
                  <button type="submit" disabled={!draft.trim() || processing} aria-label="Send message">
                    <Send size={14} aria-hidden="true" />
                  </button>
                </form>
              </div>
            )}

            {/* VIEW 2: CONVERSATIONS */}
            {view === 'conversations' && (
              <div className="mai-view mai-view-conversations">
                <div className="mai-conv-sidebar">
                  <div className="mai-conv-toolbar">
                    <button type="button" className="mai-btn-primary mai-btn-sm" onClick={() => void handleNewConversation()}>
                      <Plus size={13} aria-hidden="true" /> New
                    </button>
                    <button
                      type="button"
                      className="mai-btn-ghost mai-btn-sm"
                      aria-pressed={showArchived}
                      onClick={() => setShowArchived(v => !v)}
                      title="Toggle archived conversations"
                    >
                      <Archive size={13} aria-hidden="true" /> {showArchived ? 'All' : 'Active'}
                    </button>
                  </div>

                  <div className="mai-conv-search">
                    <Search size={12} aria-hidden="true" />
                    <input
                      type="search"
                      value={convSearch}
                      onChange={e => setConvSearch(e.target.value)}
                      placeholder="Search threads…"
                      aria-label="Search conversations"
                    />
                  </div>

                  <div className="mai-conv-list" role="list">
                    {conversations.length === 0 && (
                      <p className="mai-empty-note">No saved conversations yet. Send a message to begin.</p>
                    )}
                    {conversations.map(conv => (
                      <div
                        key={conv.id}
                        role="listitem"
                        className={`mai-conv-item ${conv.id === activeConvId ? 'is-selected' : ''}`}
                      >
                        {renamingId === conv.id ? (
                          <form
                            className="mai-rename-form"
                            onSubmit={e => {
                              e.preventDefault();
                              void handleSaveRename(conv.id);
                            }}
                          >
                            <input
                              type="text"
                              value={renameText}
                              onChange={e => setRenameText(e.target.value)}
                              autoFocus
                              aria-label="Rename conversation"
                            />
                            <button type="submit" aria-label="Save title"><Check size={12} /></button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="mai-conv-select"
                              onClick={() => setActiveConvId(conv.id)}
                            >
                              <span className="mai-conv-title">
                                {conv.status === 'archived' ? '[Archived] ' : ''}
                                {conv.title}
                              </span>
                              <span className="mai-conv-meta">{conv.messageCount} msgs</span>
                            </button>
                            <div className="mai-conv-actions">
                              <button
                                type="button"
                                aria-label="Rename conversation"
                                title="Rename"
                                onClick={() => {
                                  setRenamingId(conv.id);
                                  setRenameText(conv.title);
                                }}
                              >
                                <Edit3 size={11} />
                              </button>
                              <button
                                type="button"
                                aria-label={conv.status === 'archived' ? 'Restore conversation' : 'Archive conversation'}
                                title={conv.status === 'archived' ? 'Restore' : 'Archive'}
                                onClick={() => void handleToggleArchive(conv)}
                              >
                                <Archive size={11} />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete conversation"
                                title="Delete"
                                onClick={() => void handleDeleteConversation(conv.id)}
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mai-thread-pane">
                  <div className="mai-messages-scroll">
                    {messages.length === 0 && (
                      <div className="mai-thread-empty">
                        <MaiEmblem size={34} state="idle" />
                        <h4>Start a conversation with MAI</h4>
                        <p>Ask about World Bible canon, lookup authorized database records, check Living World activity, or launch MiraverseOSx applications.</p>
                      </div>
                    )}

                    {messages.map(msg => (
                      <article key={msg.id} className={`mai-msg mai-msg--${msg.role}`}>
                        <div className="mai-msg-head">
                          <span className="mai-msg-author">{msg.role === 'user' ? playerName : 'MAI'}</span>
                          <div className="mai-msg-meta-right">
                            <span className="mai-msg-time">
                              {formatTime(msg.createdAt)}
                              {msg.provider ? ` · ${msg.provider}` : ''}
                            </span>
                            {msg.role === 'assistant' && msg.content && (
                              <button
                                type="button"
                                className="mai-msg-speak-btn"
                                onClick={() => speakText(msg.content)}
                                title="Read aloud with MAI voice"
                                aria-label="Read message aloud"
                              >
                                <Volume2 size={12} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="mai-msg-body">{msg.content}</div>

                        {/* Source Citations */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="mai-sources-row" aria-label="Sources referenced">
                            {msg.sources.slice(0, 4).map((src, idx) => (
                              <span key={idx} className={`mai-source-chip mai-source-chip--${src.kind}`} title={`${src.location}\n${src.excerpt}`}>
                                {src.kind === 'world-bible' ? 'Bible' : src.kind === 'database' ? 'DB' : src.kind === 'living-world' ? 'World' : 'Memory'}: {src.title}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Validated OS Action Card */}
                        {msg.proposedAction && (
                          <div className={`mai-action-card mai-action-card--${msg.proposedAction.status || 'pending'}`}>
                            <div className="mai-action-card-info">
                              <strong>{msg.proposedAction.label}</strong>
                              <span>{msg.proposedAction.resultMessage || msg.proposedAction.description}</span>
                              {msg.proposedAction.consequenceNote && msg.proposedAction.status === 'pending' && (
                                <small className="mai-consequence-note">{msg.proposedAction.consequenceNote}</small>
                              )}
                            </div>
                            {msg.proposedAction.status === 'pending' && (
                              <div className="mai-action-card-btns">
                                <button
                                  type="button"
                                  className="mai-btn-primary mai-btn-sm"
                                  onClick={() => void handleConfirmAction(msg.id, msg.proposedAction!, true)}
                                >
                                  {msg.proposedAction.requiresConfirmation ? 'Confirm' : 'Run'}
                                </button>
                                <button
                                  type="button"
                                  className="mai-btn-ghost mai-btn-sm"
                                  onClick={() => void handleConfirmAction(msg.id, msg.proposedAction!, false)}
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Retry Failed Response */}
                        {msg.failed && msg.retryPrompt && (
                          <div className="mai-retry-row">
                            <button
                              type="button"
                              className="mai-btn-ghost mai-btn-sm"
                              onClick={() => void handleSendPrompt(msg.retryPrompt!)}
                            >
                              <RotateCcw size={12} aria-hidden="true" /> Retry
                            </button>
                          </div>
                        )}
                      </article>
                    ))}

                    {processing && (
                      <div className="mai-msg mai-msg--assistant mai-msg--thinking">
                        <div className="mai-msg-head">
                          <span className="mai-msg-author">MAI</span>
                          <span className="mai-msg-time">Processing…</span>
                        </div>
                        <div className="mai-msg-body">Consulting World Bible, authorized records, and Living World state…</div>
                      </div>
                    )}
                    <div ref={scrollEndRef} />
                  </div>

                  <form
                    className="mai-composer"
                    onSubmit={e => {
                      e.preventDefault();
                      void handleSendPrompt(draft);
                    }}
                  >
                    <input
                      type="text"
                      value={draft}
                      onChange={e => setDraft(e.target.value)}
                      placeholder={listening ? 'Listening… speak now' : 'Write a message or command to MAI…'}
                      aria-label="Message MAI"
                    />
                    <button
                      type="button"
                      className={`mai-btn-mic ${listening ? 'is-listening' : ''}`}
                      disabled={!speechRecognitionSupported}
                      aria-pressed={listening}
                      onClick={toggleVoiceInput}
                      title={
                        !speechRecognitionSupported
                          ? 'Voice input unavailable in this browser'
                          : listening
                            ? 'Stop listening'
                            : 'Speak to MAI'
                      }
                      aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                    >
                      {listening ? <MicOff size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}
                    </button>
                    {processing ? (
                      <button
                        type="button"
                        className="mai-btn-stop"
                        onClick={handleStopGeneration}
                        title="Stop generation"
                        aria-label="Stop generation"
                      >
                        <Square size={13} aria-hidden="true" />
                      </button>
                    ) : (
                      <button type="submit" disabled={!draft.trim()} aria-label="Send message">
                        <Send size={14} aria-hidden="true" />
                      </button>
                    )}
                  </form>
                </div>
              </div>
            )}

            {/* VIEW 3: DAILY BRIEFING */}
            {view === 'briefing' && (
              <div className="mai-view mai-view-briefing">
                <div className="mai-section-head">
                  <div>
                    <div className="mai-eyebrow">Live Citizen &amp; World Summary</div>
                    <h3 className="mai-view-title">Daily Briefing</h3>
                  </div>
                  <div className="mai-action-card-btns">
                    <button
                      type="button"
                      className="mai-btn-primary mai-btn-sm"
                      onClick={handleReadBriefingAloud}
                      title="Have MAI read your daily briefing aloud"
                    >
                      <Volume2 size={12} aria-hidden="true" /> Read Aloud
                    </button>
                    <button
                      type="button"
                      className="mai-btn-ghost mai-btn-sm"
                      onClick={() => void refreshBriefing()}
                      disabled={briefingLoading}
                    >
                      <RefreshCw size={12} aria-hidden="true" /> Refresh
                    </button>
                  </div>
                </div>

                <div className="mai-briefing-grid">
                  <div className="mai-card">
                    <div className="mai-card-label">World Date &amp; Heavens</div>
                    <strong>{celestial.monthName} {celestial.dayOfMonth} · Cycle {celestial.cycle}</strong>
                    <p>{now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {weather}</p>
                    <p className="mai-muted">Radiance: {celestial.radiance.phaseName} · Echo: {celestial.echo.phaseName}</p>
                  </div>

                  <div className="mai-card">
                    <div className="mai-card-label">Personal Obligations</div>
                    <ul className="mai-plain-list">
                      <li>WORKNET active orders: <strong>{activeMissions.length}</strong></li>
                      <li>Academic enrollments: <strong>{enrolledCourses.length}</strong></li>
                      <li>Unread AureMail: <strong>{unreadMailCount}</strong></li>
                      <li>Treasury: <strong>{(player.credits ?? 0).toLocaleString()} ₡</strong> · <strong>{player.bits ?? 0} BITS</strong></li>
                    </ul>
                  </div>
                </div>

                <div className="mai-card">
                  <div className="mai-card-label">Native Living World Status</div>
                  {briefingData?.briefing.livingWorld.connected ? (
                    <>
                      <p>
                        <strong>Run:</strong> <code>{briefingData.briefing.livingWorld.liveRunId}</code> ·{' '}
                        <strong>{briefingData.briefing.livingWorld.livingCitizenCount}</strong> active simulated citizens ·{' '}
                        <strong>{briefingData.briefing.canonicalCitizenCount}</strong> canonical characters ·{' '}
                        <strong>{briefingData.briefing.speciesCount}</strong> species.
                      </p>
                      {briefingData.briefing.livingWorld.offlineBriefingHeadline && (
                        <p className="mai-highlight-line">{briefingData.briefing.livingWorld.offlineBriefingHeadline}</p>
                      )}
                      {briefingData.briefing.livingWorld.recentEvents.length > 0 ? (
                        <ul className="mai-plain-list">
                          {briefingData.briefing.livingWorld.recentEvents.map((ev, i) => (
                            <li key={i}>{ev}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mai-muted">No recent world events logged in this cycle.</p>
                      )}
                    </>
                  ) : (
                    <p className="mai-muted">Living World Engine telemetry is currently unavailable.</p>
                  )}
                </div>

                <div className="mai-briefing-grid">
                  <div className="mai-card">
                    <div className="mai-card-label">Scheduled Entertainment Events</div>
                    {briefingData && briefingData.briefing.upcomingConcerts.length > 0 ? (
                      <ul className="mai-plain-list">
                        {briefingData.briefing.upcomingConcerts.map(c => (
                          <li key={c.id}><strong>{c.name}</strong> — {c.summary}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mai-muted">No scheduled concerts found in the database.</p>
                    )}
                  </div>

                  <div className="mai-card">
                    <div className="mai-card-label">Open Auditions &amp; Opportunities</div>
                    {briefingData && briefingData.briefing.openAuditions.length > 0 ? (
                      <ul className="mai-plain-list">
                        {briefingData.briefing.openAuditions.map(a => (
                          <li key={a.id}><strong>{a.name}</strong> — {a.summary}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mai-muted">No open auditions currently listed.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 4: MEMORY & PERSONALIZATION */}
            {view === 'memory' && (
              <div className="mai-view mai-view-memory">
                <div className="mai-section-head">
                  <div>
                    <div className="mai-eyebrow">Citizen-Scoped Assistant Memory</div>
                    <h3 className="mai-view-title">Memory &amp; Personalization</h3>
                  </div>
                </div>
                <p className="mai-muted">
                  These memories belong strictly to <strong>{playerName}</strong>’s MAI instance and remain separate from official AURA, ORYN, or institutional database records.
                </p>

                <form className="mai-mem-form" onSubmit={handleAddMemory}>
                  <select
                    value={newMemCat}
                    onChange={e => setNewMemCat(e.target.value as MaiMemoryCategory)}
                    aria-label="Memory category"
                  >
                    {MEMORY_CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newMemText}
                    onChange={e => setNewMemText(e.target.value)}
                    placeholder="Add a personal preference, goal, or instruction…"
                    aria-label="New personal memory"
                  />
                  <button type="submit" className="mai-btn-primary mai-btn-sm" disabled={!newMemText.trim()}>
                    <Plus size={13} aria-hidden="true" /> Save
                  </button>
                </form>

                <div className="mai-filter-row" role="group" aria-label="Filter memories by category">
                  <button
                    type="button"
                    className={`mai-filter-chip ${memFilter === 'all' ? 'is-active' : ''}`}
                    onClick={() => setMemFilter('all')}
                  >
                    All
                  </button>
                  {MEMORY_CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      className={`mai-filter-chip ${memFilter === cat ? 'is-active' : ''}`}
                      onClick={() => setMemFilter(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="mai-mem-list">
                  {memories.length === 0 && (
                    <p className="mai-empty-note">No memories stored in this category yet.</p>
                  )}
                  {memories.map(mem => (
                    <div key={mem.id} className="mai-mem-row">
                      <span className="mai-mem-cat">{mem.category}</span>
                      {editingMemId === mem.id ? (
                        <form
                          className="mai-rename-form"
                          onSubmit={e => {
                            e.preventDefault();
                            void handleSaveMemoryEdit(mem.id);
                          }}
                        >
                          <input
                            type="text"
                            value={editingMemText}
                            onChange={e => setEditingMemText(e.target.value)}
                            autoFocus
                          />
                          <button type="submit" aria-label="Save memory"><Check size={12} /></button>
                        </form>
                      ) : (
                        <>
                          <span className="mai-mem-text">{mem.content}</span>
                          <div className="mai-mem-actions">
                            <button
                              type="button"
                              aria-label="Edit memory"
                              onClick={() => {
                                setEditingMemId(mem.id);
                                setEditingMemText(mem.content);
                              }}
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              type="button"
                              aria-label="Delete memory"
                              onClick={() => void handleDeleteMemory(mem.id)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIEW 5: SETTINGS */}
            {view === 'settings' && (
              <div className="mai-view mai-view-settings">
                <div className="mai-section-head">
                  <div>
                    <div className="mai-eyebrow">Assistant Configuration &amp; Safeguards</div>
                    <h3 className="mai-view-title">MAI Settings</h3>
                  </div>
                </div>

                {/* Autonomy */}
                <div className="mai-card">
                  <div className="mai-card-label">Autonomy Level</div>
                  <div className="mai-autonomy-row" role="group" aria-label="Autonomy level">
                    {(['manual', 'assisted', 'proactive', 'delegated'] as MaiAutonomyLevel[]).map(lvl => (
                      <button
                        key={lvl}
                        type="button"
                        className={`mai-filter-chip ${prefs.autonomyLevel === lvl ? 'is-active' : ''}`}
                        aria-pressed={prefs.autonomyLevel === lvl}
                        onClick={() => void handleUpdatePref({ autonomyLevel: lvl })}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                  <p className="mai-muted">{AUTONOMY_DESCRIPTIONS[prefs.autonomyLevel]}</p>
                </div>

                {/* Voice & Accessibility */}
                <div className="mai-briefing-grid">
                  <div className="mai-card">
                    <div className="mai-card-label">Voice (Chatterbox / Local TTS)</div>
                    <label className="mai-toggle-row">
                      <input
                        type="checkbox"
                        checked={speechState.enabled}
                        onChange={e => maiSpeech.setEnabled(e.target.checked)}
                      />
                      <span>Enable MAI voice playback</span>
                    </label>
                    <label className="mai-toggle-row">
                      <input
                        type="checkbox"
                        checked={speechState.muted}
                        onChange={e => maiSpeech.setMuted(e.target.checked)}
                      />
                      <span>Mute audio output</span>
                    </label>
                    <label className="mai-range-row">
                      <span>Volume ({Math.round(speechState.volume * 100)}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={speechState.volume}
                        onChange={e => maiSpeech.setVolume(Number(e.target.value))}
                      />
                    </label>
                    <div className="mai-action-card-btns">
                      <button
                        type="button"
                        className="mai-btn-ghost mai-btn-sm"
                        onClick={() =>
                          speakText(`Hello ${playerName}. MAI voice synthesis is online and calibrated.`)
                        }
                      >
                        <Volume2 size={12} aria-hidden="true" /> Test MAI Voice
                      </button>
                      {(speechState.speaking || speechState.generating) && (
                        <button
                          type="button"
                          className="mai-btn-ghost mai-btn-sm"
                          onClick={() => maiSpeech.stop()}
                        >
                          <Square size={11} aria-hidden="true" /> Stop
                        </button>
                      )}
                    </div>
                    {speechState.lastError && <p className="mai-muted">{speechState.lastError}</p>}
                  </div>

                  <div className="mai-card">
                    <div className="mai-card-label">Manifestation &amp; Accessibility</div>
                    <label className="mai-toggle-row">
                      <input
                        type="checkbox"
                        checked={prefs.memoryEnabled}
                        onChange={e => void handleUpdatePref({ memoryEnabled: e.target.checked })}
                      />
                      <span>Remember personal preferences &amp; instructions</span>
                    </label>
                    <label className="mai-toggle-row">
                      <input
                        type="checkbox"
                        checked={prefs.reducedMotion}
                        onChange={e => void handleUpdatePref({ reducedMotion: e.target.checked })}
                      />
                      <span>Reduced motion in MAI interface</span>
                    </label>
                    <label className="mai-toggle-row">
                      <input
                        type="checkbox"
                        checked={highContrast}
                        onChange={e => setHighContrast(e.target.checked)}
                      />
                      <span>High-contrast borders &amp; typography</span>
                    </label>
                  </div>
                </div>

                {/* Knowledge Index & Provider Telemetry */}
                <div className="mai-briefing-grid">
                  <div className="mai-card">
                    <div className="mai-card-label">World Bible Knowledge Index</div>
                    {briefingData?.knowledgeStatus ? (
                      <p>
                        <strong>{briefingData.knowledgeStatus.chapterCount}</strong> chapters ·{' '}
                        <strong>{briefingData.knowledgeStatus.chunkCount}</strong> indexed sections.
                      </p>
                    ) : (
                      <p className="mai-muted">Index status unavailable.</p>
                    )}
                    <button
                      type="button"
                      className="mai-btn-ghost mai-btn-sm"
                      disabled={reindexing}
                      onClick={async () => {
                        setReindexing(true);
                        try {
                          const st = await maiReindexWorldBible();
                          setBriefingData(prev => (prev ? { ...prev, knowledgeStatus: st } : prev));
                        } finally {
                          setReindexing(false);
                        }
                      }}
                    >
                      <RefreshCw size={12} aria-hidden="true" /> {reindexing ? 'Reindexing…' : 'Reindex World Bible'}
                    </button>
                  </div>

                  <div className="mai-card">
                    <div className="mai-card-label">AI Provider &amp; Permissions</div>
                    <p>
                      <strong>Provider:</strong> {telemetry?.activeProvider || 'mai-grounded-local'}
                      {telemetry ? ` · $${telemetry.dailySpentUsd.toFixed(4)} / $${telemetry.dailyBudgetUsd.toFixed(2)}` : ''}
                    </p>
                    <p className="mai-muted">
                      <Shield size={11} style={{ display: 'inline', verticalAlign: '-1px' }} /> Clearance L{clearanceLevel}
                      {isAdmin ? ' · Administrator access' : ' · Standard citizen boundary (restricted records withheld)'}
                    </p>
                  </div>
                </div>

                {/* Action History & Reset */}
                <div className="mai-card">
                  <div className="mai-section-head">
                    <div className="mai-card-label">Recent Action Audit ({actionLogs.length})</div>
                    <button
                      type="button"
                      className="mai-btn-ghost mai-btn-sm"
                      onClick={async () => {
                        await maiResetWorldScoped(citizenKey, false);
                        setConversations([]);
                        setActiveConvId('');
                        setMessages([]);
                        setActionLogs([]);
                      }}
                    >
                      Clear World Conversations (Keep Memories)
                    </button>
                  </div>
                  {actionLogs.length > 0 ? (
                    <ul className="mai-plain-list">
                      {actionLogs.slice(0, 5).map(a => (
                        <li key={a.id}>
                          <strong>{a.label}</strong> [{a.status}] — {a.resultMessage}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mai-muted">No executed actions logged yet.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT VERTICAL NAVIGATION RAIL */}
          <nav className="mai-rail" aria-label="MAI views">
            {[
              { id: 'home' as MaiViewId, label: 'Home', icon: Home },
              { id: 'conversations' as MaiViewId, label: 'Chat', icon: MessageSquare },
              { id: 'briefing' as MaiViewId, label: 'Briefing', icon: Calendar },
              { id: 'memory' as MaiViewId, label: 'Memory', icon: Brain },
              { id: 'settings' as MaiViewId, label: 'Settings', icon: Settings },
            ].map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`mai-rail-btn ${view === item.id ? 'is-active' : ''}`}
                  aria-current={view === item.id ? 'page' : undefined}
                  title={item.label}
                  onClick={() => setView(item.id)}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </section>
    </div>
  );
}
