'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import ProcessMonitorApp from '../../../apps/ProcessMonitorApp';
import { PROCESS_INCIDENT } from '../../../gameplay/ProcessMonitor';
import { isLocalWorld, hasCreatorAccess } from '../../../gameplay/localCredentials';
import {
  Beaker,
  Lock,
  RotateCcw,
  Send,
  CheckCircle2,
  Cpu,
  Activity,
  Phone,
  PhoneCall,
  Zap,
  FolderLock,
  Grid2X2,
  Search,
  Sliders,
} from 'lucide-react';
import { DGAState } from '@/lib/dga-types';
import {
  getDGAState,
  subscribeDGAState,
  initDGAStore,
  setWorkstationLocked,
  dismissDGAAlert,
  resetDGAWorld,
  setActiveDGACase,
  runSimulationTick,
  acknowledgeSimulationEvents,
  recordMissedCall,
} from '@/lib/dga-store';
import { subscribeDgaEvent } from '@/lib/dga-events';
import { returnTraceResultToDga } from '@/lib/dga-trace-bridge';
import { startSystemExchange } from '@/lib/systems/system-exchange';
import { DgaBootScreen } from './dga-boot-screen';
import { DgaCommsHub } from './comms/dga-comms-hub';
import { DgaMedicalChart } from './medstat/dga-medical-chart';
import { DgaBureauWorkspace } from './intelligence/dga-bureau-workspace';
import { DgaGovernmentHub } from './government/dga-government-hub';
import { DgaJointDefenseWorkspace } from './defense/dga-joint-defense-workspace';
import { DgaArmedForcesWorkspace } from './military/dga-armed-forces-workspace';
import { DgaPersonnelDossier } from './personnel/dga-personnel-dossier';
import { DgaRoyalLiaisonWorkspace } from './liaison/dga-royal-liaison-workspace';
import { DgaExtranetBrowser } from './research/dga-extranet-browser';
import { DgaPhoneConsole } from './phone/dga-phone-console';
import { DgaIncomingCallModal } from './phone/dga-incoming-call-modal';
import { DgaWorldViewer } from './dga-world-viewer';
import { DgaAgentProfileModal } from './dga-agent-profile-modal';
import { DgaSimulationControls } from './dga-simulation-controls';
import { DgaShiftSummaryModal } from './dga-shift-summary-modal';
import { DgaOfflineModal } from './dga-offline-modal';
import { DgaAgencyFeedDrawer } from './dga-agency-feed-drawer';
import { DgaWorkWorkspace } from './work-management/dga-work-workspace';
import DgaServiceWorkspace from './DgaServiceWorkspace';
import { DgaOperationsWorkspace } from './dga-operations-workspace';
import { DgaWorkstationWindow } from './workstation/dga-workstation-window';
import { DgaBriefingWindow } from './workstation/dga-briefing-window';
import { DgaWorkstationSidebar } from './workstation/dga-workstation-sidebar';
import { DgaWorkstationDock } from './workstation/dga-workstation-dock';
import { DgaGlobalSearch } from './workstation/dga-global-search';
import { DgaSettingsWindow } from './workstation/dga-settings-window';
import { useOSStore } from '../../../store/useOSStore';
import {
  canAccessDgaWorkspace,
  canAccessTraceLab,
  filterAuthorizedDgaCases,
  resolveDGAAuthority,
  type DGARole,
} from '@/lib/dga-permissions';
import {
  DEFAULT_CANVAS_SIZE,
  arrangeWindows,
  closeWindow,
  createDefaultWorkstationSession,
  focusWindow,
  loadWorkstationSession,
  minimizeWindow,
  moveWindow,
  openOrFocusAppWindow,
  resizeWindow,
  sanitizeWorkstationSession,
  saveWorkstationSession,
  toggleMaximizeWindow,
  workspaceIdToAppId,
  type CanvasDimensions,
  type DgaWorkstationAppId,
  type DgaWorkstationSessionState,
} from '@/lib/dga-workstation-store';

export type DgaTab =
  | 'operations'
  | 'dashboard'
  | 'cases'
  | 'assignments'
  | 'comms'
  | 'phone'
  | 'medstat'
  | 'investigation'
  | 'intelligence'
  | 'government'
  | 'joint_defense'
  | 'armed_forces'
  | 'royal_liaison'
  | 'extranet'
  | 'services'
  | 'world';

interface DgaShellProps {
  traceWorkbenchNode: React.ReactNode;
  onOpenCaseNotebook?: () => void;
}

export function DgaShell({ traceWorkbenchNode, onOpenCaseNotebook }: DgaShellProps) {
  const workspaceRequest = useOSStore((s) => s.workspaceRequests.dgaos);
  const osPlayer = useOSStore((s) => s.gameplay.player);
  const isLoggedIn = useOSStore((s) => s.isLoggedIn);
  const [roleOverride] = useState<DGARole | null>(null);
  const [accessNotice, setAccessNotice] = useState<string | null>(null);
  const [dgaState, setDgaState] = useState<DGAState | null>(null);
  const [processOpen, setProcessOpen] = useState(false);
  const [sessionState, setSessionState] = useState<DgaWorkstationSessionState | null>(null);
  const [canvasSize, setCanvasSize] = useState<CanvasDimensions>(DEFAULT_CANVAS_SIZE);
  const canvasRef = useRef<HTMLDivElement>(null);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [isFeedDrawerOpen, setIsFeedDrawerOpen] = useState(false);
  const [isOfflineModalDismissed, setIsOfflineModalDismissed] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [bridgeResultModalOpen, setBridgeResultModalOpen] = useState(false);
  const [phoneActiveContactOverride, setPhoneActiveContactOverride] = useState<string | null>(null);
  const [incomingCall, setIncomingCall] = useState<{
    callerName: string;
    callerTitle: string;
    callerDepartment: string;
    callerAvatar: string;
    headlineMessage: string;
    contactId: string;
  } | null>(null);
  const [demoResultSummary, setDemoResultSummary] = useState('');

  useEffect(() => {
    initDGAStore().then((st) => setDgaState(st));
    const unsubscribe = subscribeDGAState((st) => setDgaState(st));
    const stopExchange = startSystemExchange();

    const unsubCall = subscribeDgaEvent('INCOMING_CALL_TRIGGERED', (evt) => {
      if (evt.payload) {
        setIncomingCall({
          callerName: evt.payload.callerName,
          callerTitle: evt.payload.callerTitle,
          callerDepartment: evt.payload.callerDepartment,
          callerAvatar: evt.payload.callerAvatar,
          headlineMessage: evt.payload.headlineMessage,
          contactId: evt.payload.contactId,
        });
      }
    });

    const simInterval = setInterval(() => {
      void runSimulationTick().catch(() =>
        setAccessNotice('Agency updates could not be saved. Check available storage and retry.')
      );
    }, 4000);

    return () => {
      unsubscribe();
      unsubCall();
      stopExchange();
      clearInterval(simInterval);
    };
  }, []);

  // Measure workstation canvas for window geometry bounds
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 100 && rect.height > 100) {
        setCanvasSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [dgaState?.isLocked]);

  // Keyboard shortcut Ctrl+K / Cmd+K for global search
  useEffect(() => {
    if (!dgaState || dgaState.isLocked) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dgaState?.isLocked]);

  const dgaAuthority = resolveDGAAuthority({
    profile: dgaState?.profile,
    player: osPlayer,
    isLoggedIn,
    roleOverride,
  });

  // Load and sanitize persisted workstation session whenever authority or boot state updates
  useEffect(() => {
    if (!dgaState) return;
    setSessionState((prev) => {
      const base = prev ?? loadWorkstationSession(dgaAuthority, undefined, canvasSize);
      return sanitizeWorkstationSession(base, dgaAuthority, canvasSize);
    });
  }, [
    Boolean(dgaState),
    dgaAuthority.role,
    dgaAuthority.clearanceLevel,
    dgaAuthority.canAccessTrace,
  ]);

  // Persist workstation session changes
  useEffect(() => {
    if (!sessionState) return;
    saveWorkstationSession(sessionState);
  }, [sessionState]);

  const launchApp = useCallback(
    (appId: DgaWorkstationAppId, options?: { maximize?: boolean; contextId?: string }) => {
      setSessionState((prev) => {
        const base = prev ?? createDefaultWorkstationSession(dgaAuthority, canvasSize);
        const res = openOrFocusAppWindow(base, appId, dgaAuthority, {
          ...options,
          canvasSize,
        });
        if (!res.allowed) {
          setAccessNotice(res.reason || 'Unauthorized workspace');
          return base;
        }
        setAccessNotice(null);
        return res.session;
      });
    },
    [dgaAuthority, canvasSize]
  );

  // Preserve all MiraverseOSx external workspace deep-link requests
  useEffect(() => {
    if (!workspaceRequest || !dgaState || dgaState.isLocked) return;
    if (workspaceRequest.section.startsWith('broadstreet:')) return;
    if (workspaceRequest.section === `process:${PROCESS_INCIDENT}`) {
      if (canAccessDgaWorkspace('investigation', dgaAuthority).allowed) {
        setProcessOpen(true);
      }
      launchApp('investigation', { maximize: true });
    } else if (workspaceRequest.section === 'trace') {
      launchApp('trace', { maximize: true });
    } else if (workspaceRequest.section === 'services') {
      launchApp('services');
    } else if (workspaceRequest.section === 'armed_forces') {
      launchApp('armed_forces', { maximize: true });
    } else if (workspaceRequest.section === 'joint_defense') {
      launchApp('joint_defense');
    } else if (workspaceRequest.section === 'royal_liaison') {
      launchApp('royal_liaison');
    } else if (workspaceRequest.section === 'government') {
      launchApp('directives');
    }
    useOSStore.getState().consumeWorkspaceRequest('dgaos', workspaceRequest.revision);
  }, [workspaceRequest, dgaState?.isLocked, launchApp]);

  if (!dgaState || !sessionState) {
    return (
      <div className="h-full w-full min-h-[300px] bg-[#181B20] flex items-center justify-center text-[#DCE1E4] font-mono text-xs">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 animate-spin text-[#B4A99A]" />
          <span>INITIALIZING DGAOS SECURE WORKSTATION (NODE HQ-04)...</span>
        </div>
      </div>
    );
  }

  if (dgaState.isLocked) {
    return (
      <DgaBootScreen
        profile={dgaState.profile}
        onAuthenticated={() => setWorkstationLocked(false)}
      />
    );
  }

  const authorizedCases = filterAuthorizedDgaCases(dgaState.cases, dgaAuthority);
  const activeWindow = sessionState.windows.find((w) => w.id === sessionState.activeWindowId) || null;
  const traceWindowOpen = sessionState.windows.some((w) => w.appId === 'trace' && !w.minimized);
  const unreadCommsCount = dgaState.communications.filter((c) => !c.read).length;
  const activeCasesCount = authorizedCases.filter((c) => c.status === 'Active').length;
  const citizenKey =
    (osPlayer as any)?.maid || (osPlayer as any)?.id || dgaState.profile.badgeNumber || 'citizen_active';

  const handleNavigateTab = (tab: string) => {
    launchApp(workspaceIdToAppId(tab));
  };

  const handleLaunchTrace = () => {
    const traceAuth = canAccessTraceLab(dgaAuthority);
    if (!traceAuth.allowed) {
      setAccessNotice(
        traceAuth.reason || 'TRACE Forensic Laboratory access requires verified DGA/TRACE credentials.'
      );
      return;
    }
    setAccessNotice(null);
    launchApp('trace', { maximize: true });
  };

  const handleSelectCase = (caseId: string) => {
    setActiveDGACase(caseId);
    launchApp('cases', { maximize: true, contextId: caseId });
  };

  const handleOpenTraceWithCase = (traceCaseId: string) => {
    const traceAuth = canAccessTraceLab(dgaAuthority);
    if (!traceAuth.allowed) {
      setAccessNotice(
        traceAuth.reason || 'TRACE Forensic Laboratory access requires verified DGA/TRACE credentials.'
      );
      return;
    }
    launchApp('trace', { maximize: true, contextId: traceCaseId });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('trace:open-case', { detail: { caseId: traceCaseId } }));
    }
  };

  const handleTransmitTraceResult = async () => {
    if (!dgaAuthority.canTransmitTraceFindings) {
      setAccessNotice(
        'Transmitting certified TRACE forensic findings requires Forensic Criminalist, Medical Liaison, or Command Director authorization.'
      );
      setBridgeResultModalOpen(false);
      return;
    }
    const activeCase =
      dgaState.cases.find((c) => c.id === dgaState.activeCaseId) || dgaState.cases[0];
    const request = activeCase?.forensicRequests.find(
      (item) => item.linkedTraceCaseId || activeCase.linkedTraceCaseId
    );
    const traceCaseId = request?.linkedTraceCaseId || activeCase?.linkedTraceCaseId;
    if (!activeCase || !request || !traceCaseId || !demoResultSummary.trim()) {
      setAccessNotice(
        'Select a case with a linked TRACE request and enter its report summary before transmitting.'
      );
      return;
    }

    const received = await returnTraceResultToDga(
      activeCase.id,
      request.id,
      demoResultSummary,
      traceCaseId
    );
    if (!received) {
      setAccessNotice('The result does not match the originating case request. Nothing was attached.');
      return;
    }

    setBridgeResultModalOpen(false);
    alert(`Laboratory result transmitted to DGA Case ${activeCase.id}. Case timeline and flash alerts updated.`);
  };

  const handleResetWorld = async () => {
    await resetDGAWorld();
    setIsResetConfirmOpen(false);
  };

  const renderWindowContent = (appId: DgaWorkstationAppId) => {
    switch (appId) {
      case 'briefings':
        return (
          <DgaBriefingWindow
            cases={authorizedCases}
            alerts={dgaState.alerts}
            profile={dgaState.profile}
            authority={dgaAuthority}
            communications={dgaState.communications}
            activityFeed={dgaState.activityFeed}
            shiftPhase={sessionState.shiftPhase}
            onChangeShiftPhase={(phase) =>
              setSessionState((s) => (s ? { ...s, shiftPhase: phase } : s))
            }
            onOpenApp={(id) => launchApp(id)}
            onSelectCase={handleSelectCase}
            onDismissAlert={(id) => dismissDGAAlert(id)}
          />
        );
      case 'operations':
        return (
          <DgaOperationsWorkspace
            state={{ ...dgaState, cases: authorizedCases }}
            authority={dgaAuthority}
            onOpenCase={handleSelectCase}
            onOpenTrace={handleOpenTraceWithCase}
            initialTab="investigation"
          />
        );
      case 'records':
        return (
          <DgaOperationsWorkspace
            state={{ ...dgaState, cases: authorizedCases }}
            authority={dgaAuthority}
            onOpenCase={handleSelectCase}
            onOpenTrace={handleOpenTraceWithCase}
            initialTab="records"
          />
        );
      case 'cases':
        return (
          <DgaBureauWorkspace
            dgaState={dgaState}
            cases={authorizedCases}
            authority={dgaAuthority}
            selectedCaseId={dgaState.activeCaseId}
            initialBureauTab="dossiers"
            onSelectCase={handleSelectCase}
            onOpenTraceWithCase={handleOpenTraceWithCase}
            onNavigateTab={handleNavigateTab}
            onOpenCaseNotebook={onOpenCaseNotebook}
          />
        );
      case 'assignments':
        return (
          <DgaWorkWorkspace
            cases={authorizedCases}
            favoriteTaskIds={dgaState.favoriteTaskIds}
            savedFilters={dgaState.savedFilters}
            automationRules={dgaState.automationRules}
            caseTemplates={dgaState.caseTemplates}
            onSelectCase={handleSelectCase}
          />
        );
      case 'comms':
        return (
          <DgaCommsHub
            messages={dgaState.communications}
            cases={authorizedCases}
            onOpenCase={handleSelectCase}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'phone':
        return (
          <DgaPhoneConsole
            onOpenCase={handleSelectCase}
            onNavigateTab={handleNavigateTab}
            activeContactIdOverride={phoneActiveContactOverride}
          />
        );
      case 'medstat':
        return (
          <DgaMedicalChart
            cases={authorizedCases}
            activeCaseId={dgaState.activeCaseId}
            onOpenCase={handleSelectCase}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'investigation':
        return processOpen ? (
          <div className="h-full min-h-0 flex flex-col">
            <nav className="dga-case-navigation">
              <button type="button" onClick={() => setProcessOpen(false)}>
                Return to investigations
              </button>
            </nav>
            <div className="flex-1 min-h-0">
              <ProcessMonitorApp host="dga" />
            </div>
          </div>
        ) : (
          <DgaBureauWorkspace
            dgaState={dgaState}
            cases={authorizedCases}
            authority={dgaAuthority}
            selectedCaseId={dgaState.activeCaseId}
            initialBureauTab="evidence"
            onSelectCase={handleSelectCase}
            onOpenTraceWithCase={handleOpenTraceWithCase}
            onNavigateTab={handleNavigateTab}
            onOpenCaseNotebook={onOpenCaseNotebook}
          />
        );
      case 'intelligence':
        return (
          <DgaBureauWorkspace
            dgaState={dgaState}
            cases={authorizedCases}
            authority={dgaAuthority}
            selectedCaseId={dgaState.activeCaseId}
            initialBureauTab="intelligence"
            onSelectCase={handleSelectCase}
            onOpenTraceWithCase={handleOpenTraceWithCase}
            onNavigateTab={handleNavigateTab}
            onOpenCaseNotebook={onOpenCaseNotebook}
          />
        );
      case 'directives':
        return (
          <DgaGovernmentHub
            onOpenCase={handleSelectCase}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'joint_defense':
        return (
          <DgaJointDefenseWorkspace
            clearanceLevel={dgaAuthority.clearanceLevel}
            isAdmin={hasCreatorAccess(osPlayer)}
            citizenKey={citizenKey}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'armed_forces':
        return (
          <DgaArmedForcesWorkspace
            citizenKey={citizenKey}
            citizenName={(osPlayer as any)?.name || dgaState.profile.name || 'Active Citizen'}
            homeRealm={(osPlayer as any)?.homeRealm || 'Orynvell'}
            clearanceLevel={dgaAuthority.clearanceLevel}
            isAdmin={hasCreatorAccess(osPlayer)}
          />
        );
      case 'personnel':
        return (
          <DgaPersonnelDossier
            citizenKey={citizenKey}
            profile={dgaState.profile}
            authority={dgaAuthority}
          />
        );
      case 'royal_liaison':
        return (
          <DgaRoyalLiaisonWorkspace
            clearanceLevel={dgaAuthority.clearanceLevel}
            isAdmin={hasCreatorAccess(osPlayer)}
            citizenKey={citizenKey}
          />
        );
      case 'extranet':
        return (
          <DgaExtranetBrowser
            onOpenCase={handleSelectCase}
            onNavigateTab={handleNavigateTab}
          />
        );
      case 'services':
        return <DgaServiceWorkspace />;
      case 'world':
        return (
          <DgaWorldViewer
            people={dgaState.people}
            organizations={dgaState.organizations}
            locations={dgaState.locations}
            relationships={dgaState.relationships}
          />
        );
      case 'trace':
        return <div className="flex-1 min-h-0 w-full h-full overflow-auto">{traceWorkbenchNode}</div>;
      case 'settings':
        return (
          <DgaSettingsWindow
            session={sessionState}
            authority={dgaAuthority}
            onUpdateSession={(updater) => setSessionState((prev) => (prev ? updater(prev) : prev))}
            onResetLayout={() =>
              setSessionState(createDefaultWorkstationSession(dgaAuthority, canvasSize))
            }
            onOpenShiftSummary={() => setIsShiftModalOpen(true)}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div
      data-dga-theme="workstation"
      data-phone-active={activeWindow?.appId === 'phone' && !activeWindow.minimized}
      className="dga-shell h-full w-full flex flex-col bg-[#181B20] text-[#DCE1E4] dga-font-ui antialiased overflow-hidden select-none"
    >
      {/* 1. MATTE INSTITUTIONAL TOP BAR */}
      <header className="bg-[#181B20] text-[#DCE1E4] border-b border-[#303740] flex items-center justify-between gap-2 text-[11px] shrink-0 z-30 whitespace-nowrap">
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => launchApp('briefings')}
            className="flex items-center gap-2 text-left cursor-pointer"
            title="Focus Correspondence & Briefings"
          >
            <img
              src="/media/dgaos/dga-crest.png"
              alt="DGA crest"
              className="w-6 h-6 rounded-[3px] object-cover border border-[#4E626F]"
            />
            <span className="dga-font-insignia text-[12px] font-bold tracking-[0.12em] text-[#F4F0E9]">
              DGAOS
            </span>
            <span className="hidden xl:inline text-[10px] tracking-[0.14em] uppercase text-[#B4A99A]">
              Department of Global Affairs · Secure Workstation
            </span>
          </button>

          <div className="pl-2 border-l border-[#303740] min-w-0 shrink-0">
            <DgaSimulationControls
              simulation={dgaState.simulation}
              session={dgaState.session}
              onOpenShiftSummary={() => setIsShiftModalOpen(true)}
              onCaseCreated={handleSelectCase}
            />
          </div>
        </div>

        {/* Center Quick Launchers & Active TRACE Bridge */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            title="Global Search (Ctrl+K)"
            className="h-[26px] px-2.5 rounded-[4px] bg-[#22272F] hover:bg-[#303740] border border-[#303740] text-[#B4A99A] hover:text-[#F4F0E9] flex items-center gap-1.5 text-[11px] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Search</span>
            <kbd className="hidden lg:inline text-[9.5px] font-mono px-1 rounded bg-[#181B20] border border-[#303740]">
              Ctrl+K
            </kbd>
          </button>

          {dgaAuthority.canAccessTrace && (
            <button
              type="button"
              onClick={handleLaunchTrace}
              aria-pressed={activeWindow?.appId === 'trace'}
              className={`h-[26px] px-2.5 rounded-[4px] text-[10.5px] font-bold font-mono flex items-center gap-1.5 border transition-colors cursor-pointer ${
                activeWindow?.appId === 'trace'
                  ? 'bg-[#30463F] text-[#E9E2D4] border-[#638174]'
                  : 'bg-[#182B29] text-[#A6A98C] border-[#30463F] hover:text-[#E9E2D4]'
              }`}
            >
              <Beaker className="w-3 h-3 shrink-0" />
              <span>TRACE LAB</span>
            </button>
          )}

          {traceWindowOpen && (
            <button
              type="button"
              onClick={() => setBridgeResultModalOpen(true)}
              className="h-[26px] px-2 bg-[#30463F] hover:bg-[#3D584F] text-[#E9E2D4] rounded-[4px] border border-[#638174] text-[10px] font-bold font-mono flex items-center gap-1 cursor-pointer"
              title="Transmit laboratory examination result directly to the originating DGA Case file"
              aria-label="Transmit result"
            >
              <Send className="w-3 h-3 shrink-0" />
              <span className="hidden xl:inline">TRANSMIT RESULT</span>
            </button>
          )}
        </div>

        {/* Right Operator Tools & Session Status */}
        <div className="dga-operator-tools flex items-center gap-1.5 shrink-0">
          {isLocalWorld(location.hostname) && !hasCreatorAccess(osPlayer) && (
            <button
              type="button"
              className="dga-notebook-launch"
              onClick={() => setAccessNotice(useOSStore.getState().grantLocalFullAccess().message)}
            >
              Enable creator tools
            </button>
          )}

          <button
            type="button"
            className="dga-notebook-launch"
            onClick={() => {
              if (canAccessDgaWorkspace('investigation', dgaAuthority).allowed) {
                setProcessOpen(true);
              }
              launchApp('investigation', { maximize: true });
            }}
          >
            <Cpu size={13} />
            <span className="hidden lg:inline">Process Diagnostics</span>
          </button>

          {onOpenCaseNotebook && (
            <button
              type="button"
              className="dga-notebook-launch"
              onClick={onOpenCaseNotebook}
              title="Open Broad Street evidence notebook"
            >
              <FolderLock size={13} className="shrink-0" />
              <span>Case notebook</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => launchApp('phone')}
            className={`h-[26px] px-2 rounded-[4px] flex items-center gap-1 text-[10px] font-mono border transition-colors cursor-pointer ${
              activeWindow?.appId === 'phone'
                ? 'bg-[#30463F] text-[#E9E2D4] border-[#638174] font-bold'
                : 'bg-[#22272F] hover:bg-[#303740] text-[#9CAEA5] hover:text-[#F4F0E9] border-[#303740]'
            }`}
            title="Open Agency Phone & Voicemail Console"
          >
            <Phone className="w-3 h-3 shrink-0" />
            <span className="uppercase font-bold">PHONE</span>
          </button>

          <button
            type="button"
            className="dga-directory-launch"
            title="Open Service Directory"
            aria-pressed={activeWindow?.appId === 'services'}
            onClick={() => launchApp('services')}
          >
            <Grid2X2 size={13} aria-hidden="true" className="shrink-0" />
            <span>Directory</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIncomingCall({
                callerName: 'Special Agent Yumi Tanaka',
                callerTitle: 'Senior Digital Forensics & Video Analyst',
                callerDepartment: 'Homicide / CCTV Analysis',
                callerAvatar: 'YT',
                headlineMessage: 'I found something in the CCTV review. Check your evidence vault.',
                contactId: 'CONT-YUMI',
              });
            }}
            className="hidden 2xl:flex h-[26px] px-2 rounded-[4px] bg-[#362535] hover:bg-[#543247] text-[#F4EDE2] items-center gap-1 text-[10px] font-mono border border-[#824858] transition-colors cursor-pointer"
            title="Simulate priority incoming phone call from Agent Yumi"
          >
            <PhoneCall className="w-3 h-3 shrink-0" />
            <span className="font-bold">CALL (YUMI)</span>
          </button>

          {(dgaState.unacknowledgedSimulationEventCount ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => setIsFeedDrawerOpen(true)}
              className="h-[26px] px-1.5 rounded-[4px] bg-[#543247] hover:bg-[#6A405A] text-[#F4EDE2] border border-[#AC8C58] flex items-center gap-1 text-[9.5px] font-mono font-bold cursor-pointer"
              title={`${dgaState.unacknowledgedSimulationEventCount} new simulation events occurred in background`}
            >
              <Zap className="w-3 h-3 shrink-0" />
              <span>{dgaState.unacknowledgedSimulationEventCount} EVENTS</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFeedDrawerOpen(true)}
            className="h-[26px] px-2 rounded-[4px] bg-[#22272F] hover:bg-[#303740] text-[#DCE1E4] flex items-center gap-1 text-[10px] font-mono border border-[#303740] cursor-pointer"
            title="Open Global Agency Activity Feed"
          >
            <Activity className="w-3 h-3 text-[#B4A99A] shrink-0" />
            <span className="uppercase font-bold">FEED</span>
            <span className="bg-[#303740] text-[#F4F0E9] text-[9px] px-1 rounded font-bold">
              {dgaState.activityFeed.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsProfileModalOpen(true)}
            className="h-[26px] px-2 rounded-[4px] bg-[#22272F] border border-[#4E626F] text-[10.5px] text-[#DCE1E4] flex items-center gap-1.5 hover:bg-[#303740] cursor-pointer"
            title="View Agent Profile & Credentials"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#638174]" />
            <span className="hidden xl:inline font-semibold truncate max-w-[110px]">
              {dgaState.profile.name}
            </span>
            <span className="text-[9.5px] bg-[#191927] text-[#D1BFA2] border border-[#82769F] px-1.5 rounded font-mono font-bold shrink-0">
              CL-{dgaAuthority.clearanceLevel}
            </span>
          </button>

          <div className="flex items-center gap-1 border-l border-[#303740] pl-1.5 shrink-0">
            <button
              type="button"
              onClick={() => launchApp('settings')}
              className="w-[26px] h-[26px] flex items-center justify-center rounded-[4px] bg-[#22272F] hover:bg-[#303740] border border-[#303740] text-[#B4A99A] hover:text-[#F4F0E9] cursor-pointer"
              title="Workstation Settings & Shift Handover"
            >
              <Sliders className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setWorkstationLocked(true)}
              className="w-[26px] h-[26px] flex items-center justify-center rounded-[4px] bg-[#22272F] hover:bg-[#303740] border border-[#303740] text-[#B4A99A] hover:text-[#F4F0E9] cursor-pointer"
              title="Lock Workstation Enclave"
            >
              <Lock className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setIsResetConfirmOpen(true)}
              className="w-[26px] h-[26px] flex items-center justify-center rounded-[4px] bg-[#22272F] hover:bg-[#6D2832] border border-[#303740] text-[#B4A99A] hover:text-white cursor-pointer"
              title="Reset Universe to Seed"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </header>

      {/* Authorization / Storage Banner */}
      {accessNotice && (
        <div
          role="status"
          className="bg-[#543247] text-[#F4EDE2] border-b border-[#AC8C58] px-3 py-1.5 text-xs flex items-center justify-between shrink-0 z-20"
        >
          <span>{accessNotice}</span>
          <button
            type="button"
            onClick={() => setAccessNotice(null)}
            className="text-[#F4EDE2] hover:text-white font-bold px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 2. MAIN SECURE WORKSTATION CANVAS + STATION SIDEBAR */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <main
          ref={canvasRef}
          className="dga-workstation-canvas relative flex-1 min-w-0 min-h-0 overflow-hidden bg-[#181B20]"
        >
          {/* Matte study backdrop image + opaque tonal scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center opacity-35 pointer-events-none"
            style={{ backgroundImage: "url('/media/dgaos/workstation-desk-bg.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#181B20]/85 via-[#181B20]/70 to-[#181B20]/90 pointer-events-none"
          />

          {/* Empty desktop prompt if all windows minimized/closed */}
          {sessionState.windows.every((w) => w.minimized) && (
            <div className="relative z-10 h-full w-full flex flex-col items-center justify-center p-6 text-center">
              <img
                src="/media/dgaos/dga-crest.png"
                alt=""
                className="w-20 h-20 rounded-[6px] border border-[#4E626F] mb-3 opacity-90"
              />
              <h2 className="dga-font-insignia text-base font-bold tracking-[0.16em] text-[#F4F0E9]">
                DGAOS SECURE WORKSTATION
              </h2>
              <p className="text-xs text-[#B4A99A] mt-1 max-w-md">
                Select an application from the bottom dock or press Launcher to open a workspace window.
              </p>
              <button
                type="button"
                onClick={() => launchApp('briefings')}
                className="mt-4 px-4 py-2 rounded-[4px] bg-[#303740] hover:bg-[#3D4754] border border-[#4E626F] text-xs font-semibold text-[#F4F0E9] cursor-pointer"
              >
                Open Correspondence &amp; Briefings
              </button>
            </div>
          )}

          {/* Render Active Workstation Windows */}
          {sessionState.windows.map((win) => (
            <DgaWorkstationWindow
              key={win.id}
              win={win}
              isActive={win.id === sessionState.activeWindowId}
              density={sessionState.density}
              onFocus={(id) => setSessionState((s) => (s ? focusWindow(s, id) : s))}
              onMinimize={(id) => setSessionState((s) => (s ? minimizeWindow(s, id) : s))}
              onToggleMaximize={(id) =>
                setSessionState((s) => (s ? toggleMaximizeWindow(s, id) : s))
              }
              onClose={(id) => setSessionState((s) => (s ? closeWindow(s, id) : s))}
              onMove={(id, x, y) =>
                setSessionState((s) => (s ? moveWindow(s, id, x, y, canvasSize) : s))
              }
              onResize={(id, w, h) =>
                setSessionState((s) => (s ? resizeWindow(s, id, w, h, canvasSize) : s))
              }
            >
              {renderWindowContent(win.appId)}
            </DgaWorkstationWindow>
          ))}
        </main>

        {/* Right Collapsible Station Feed Sidebar */}
        <DgaWorkstationSidebar
          isOpen={sessionState.rightRailOpen}
          onToggleOpen={() =>
            setSessionState((s) => (s ? { ...s, rightRailOpen: !s.rightRailOpen } : s))
          }
          cases={authorizedCases}
          communications={dgaState.communications}
          scheduledEvents={dgaState.scheduledEvents}
          authority={dgaAuthority}
          onOpenApp={(appId) => launchApp(appId)}
        />
      </div>

      {/* 3. BOTTOM WORKSTATION APPLICATION DOCK */}
      <DgaWorkstationDock
        authority={dgaAuthority}
        windows={sessionState.windows}
        activeWindowId={sessionState.activeWindowId}
        unreadCommsCount={unreadCommsCount}
        activeCasesCount={activeCasesCount}
        onLaunchApp={(appId) => launchApp(appId)}
        onArrangeWindows={(mode) =>
          setSessionState((s) => (s ? arrangeWindows(s, mode, canvasSize) : s))
        }
      />

      {/* GLOBAL SEARCH OVERLAY */}
      <DgaGlobalSearch
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        authority={dgaAuthority}
        cases={authorizedCases}
        people={dgaState.people}
        organizations={dgaState.organizations}
        locations={dgaState.locations}
        onLaunchApp={(appId) => launchApp(appId)}
        onSelectCase={handleSelectCase}
      />

      {/* AGENT PROFILE MODAL */}
      <DgaAgentProfileModal
        profile={dgaState.profile}
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      {/* TRANSMIT RESULT MODAL */}
      {bridgeResultModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-[#182B29] border border-[#638174] rounded-[6px] max-w-md w-full p-5 shadow-2xl space-y-3 text-xs text-[#E9E2D4]">
            <div className="font-bold text-sm text-[#E9E2D4] flex items-center gap-2 border-b border-[#30463F] pb-2">
              <Beaker className="w-4 h-4 text-[#A6A98C]" />
              Transmit TRACE Forensic Findings to DGA Case
            </div>

            <div>
              <label className="block font-semibold text-[#A6A98C] mb-1">
                TARGET DGA CASE
              </label>
              <input
                type="text"
                disabled
                value={dgaState.activeCaseId || 'No case selected'}
                className="w-full bg-[#223833] border border-[#30463F] rounded px-3 py-1.5 text-xs font-mono text-[#E9E2D4]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#A6A98C] mb-1">
                LAB EXAMINATION RESULT SUMMARY
              </label>
              <textarea
                rows={4}
                value={demoResultSummary}
                onChange={(e) => setDemoResultSummary(e.target.value)}
                className="w-full bg-[#223833] border border-[#30463F] rounded p-2 text-xs text-[#E9E2D4] focus:outline-none focus:border-[#638174]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#30463F]">
              <button
                type="button"
                onClick={() => setBridgeResultModalOpen(false)}
                className="px-3 py-1 border border-[#30463F] rounded text-[#A6A98C] hover:bg-[#223833] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransmitTraceResult}
                className="px-3.5 py-1 bg-[#30463F] hover:bg-[#3F5C52] border border-[#638174] text-[#E9E2D4] rounded font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>CONFIRM &amp; TRANSMIT TO DGA</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM RESET WORLD STATE MODAL */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-[#181B20] border border-[#824858] rounded-[6px] max-w-sm w-full p-4 shadow-2xl space-y-3 text-xs text-[#DCE1E4]">
            <div className="font-bold text-sm text-[#E5A4AE] flex items-center gap-2">
              <RotateCcw className="w-4 h-4" />
              Reset DGAOS World Universe?
            </div>
            <p className="text-[#B4A99A] leading-relaxed text-[11.5px]">
              This will restore all cases, evidence, dispatches, and world state entities back to the canonical starting seed universe.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#303740]">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-3 py-1 border border-[#303740] rounded text-[#B4A99A] hover:bg-[#22272F] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetWorld}
                className="px-3.5 py-1 bg-[#7A2E3A] hover:bg-[#923847] text-white font-bold rounded cursor-pointer"
              >
                Reset Universe
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHIFT SUMMARY MODAL */}
      <DgaShiftSummaryModal
        session={dgaState.session}
        profile={dgaState.profile}
        isOpen={isShiftModalOpen}
        onClose={() => setIsShiftModalOpen(false)}
      />

      {/* OFFLINE PROGRESSION MODAL */}
      {dgaState.simulation.offlineEventsSummary && !isOfflineModalDismissed && (
        <DgaOfflineModal
          offlineSummary={dgaState.simulation.offlineEventsSummary}
          onClose={() => setIsOfflineModalDismissed(true)}
        />
      )}

      {/* AGENCY ACTIVITY FEED DRAWER */}
      <DgaAgencyFeedDrawer
        activityFeed={dgaState.activityFeed}
        isOpen={isFeedDrawerOpen}
        onClose={() => setIsFeedDrawerOpen(false)}
        onSelectCase={handleSelectCase}
        unacknowledgedCount={dgaState.unacknowledgedSimulationEventCount ?? 0}
        onAcknowledgeAll={async () => {
          await acknowledgeSimulationEvents();
        }}
      />

      {/* INCOMING PRIORITY TELEPHONY CALL MODAL */}
      {incomingCall && (
        <DgaIncomingCallModal
          callerName={incomingCall.callerName}
          callerTitle={incomingCall.callerTitle}
          callerDepartment={incomingCall.callerDepartment}
          callerAvatar={incomingCall.callerAvatar}
          headlineMessage={incomingCall.headlineMessage}
          onAccept={() => {
            const contactId = incomingCall.contactId;
            setIncomingCall(null);
            setPhoneActiveContactOverride(contactId);
            launchApp('phone');
          }}
          onDecline={() => {
            const callData = incomingCall;
            setIncomingCall(null);
            if (callData) {
              void recordMissedCall({
                ...callData,
                caseId: dgaState?.activeCaseId || 'DGA-26-194',
              });
            }
          }}
        />
      )}
    </div>
  );
}
