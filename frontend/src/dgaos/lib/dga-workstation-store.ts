import {
  canAccessDgaWorkspace,
  canAccessTraceLab,
  type DGAAuthorityContext,
  type DgaWorkspaceId,
} from './dga-permissions';
import type { DgaSculpturalIconName } from '../components/dga/dga-icons';

export type DgaWorkstationAppId =
  | 'briefings'
  | 'operations'
  | 'cases'
  | 'intelligence'
  | 'investigation'
  | 'armed_forces'
  | 'joint_defense'
  | 'trace'
  | 'records'
  | 'personnel'
  | 'royal_liaison'
  | 'comms'
  | 'phone'
  | 'directives'
  | 'assignments'
  | 'medstat'
  | 'world'
  | 'extranet'
  | 'services'
  | 'settings';

export type DgaThemeFamily =
  | 'workstation'
  | 'operations'
  | 'intelligence'
  | 'trace'
  | 'executive'
  | 'armed-forces';

export type DgaLauncherCategory =
  | 'Core'
  | 'Command & Military'
  | 'Intelligence & Forensics'
  | 'Communications'
  | 'Administration';

export interface DgaWorkstationAppDefinition {
  id: DgaWorkstationAppId;
  label: string;
  shortLabel: string;
  title: string;
  description: string;
  category: DgaLauncherCategory;
  theme: DgaThemeFamily;
  icon: DgaSculpturalIconName;
  workspaceId?: DgaWorkspaceId;
  requiresTrace?: boolean;
  pinnedInDock?: boolean;
  defaultSize: { width: number; height: number };
  defaultMaximized?: boolean;
}

export interface DgaWindowInstance {
  id: string;
  appId: DgaWorkstationAppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  contextId?: string;
}

export type DgaShiftPhase = 'briefing' | 'active' | 'handover' | 'ended';

export interface DgaWorkstationSessionState {
  windows: DgaWindowInstance[];
  activeWindowId: string | null;
  nextZIndex: number;
  rightRailOpen: boolean;
  density: 'comfortable' | 'compact';
  notificationsMuted: boolean;
  shiftPhase: DgaShiftPhase;
  shiftStartedAt: string;
  shiftHandoverNotes: string;
}

export interface CanvasDimensions {
  width: number;
  height: number;
}

export const WORKSTATION_SESSION_STORAGE_KEY = 'dgaos.workstation.session.v1';
export const DEFAULT_CANVAS_SIZE: CanvasDimensions = { width: 1200, height: 740 };
export const MIN_WINDOW_WIDTH = 420;
export const MIN_WINDOW_HEIGHT = 300;

export const DGA_WORKSTATION_APPS: DgaWorkstationAppDefinition[] = [
  {
    id: 'briefings',
    label: 'Correspondence & Briefings',
    shortLabel: 'Briefings',
    title: 'Correspondence & Briefings',
    description: 'Shift briefing, operational priorities, tasks, and connected platform directory.',
    category: 'Core',
    theme: 'workstation',
    icon: 'briefings',
    workspaceId: 'dashboard',
    pinnedInDock: true,
    defaultSize: { width: 920, height: 600 },
  },
  {
    id: 'operations',
    label: 'Operations Table',
    shortLabel: 'Operations',
    title: 'Operations workspace',
    description: 'Incident response, emergency calls, dispatch units, agency radio, and scenarios.',
    category: 'Command & Military',
    theme: 'operations',
    icon: 'operations',
    workspaceId: 'operations',
    pinnedInDock: true,
    defaultSize: { width: 1080, height: 660 },
    defaultMaximized: true,
  },
  {
    id: 'cases',
    label: 'Case Registry & Dossiers',
    shortLabel: 'Cases',
    title: 'Case Registry',
    description: 'Manage investigation dockets, evidence exhibits, chronologies, and case tasks.',
    category: 'Intelligence & Forensics',
    theme: 'intelligence',
    icon: 'archives',
    workspaceId: 'cases',
    pinnedInDock: true,
    defaultSize: { width: 1060, height: 650 },
    defaultMaximized: true,
  },
  {
    id: 'intelligence',
    label: 'Intelligence Bureau',
    shortLabel: 'Intelligence',
    title: 'Intelligence Bureau',
    description: 'ORACLE Intel, CIPHER Grid, SIGINT intercepts, watchlists, and link graphs.',
    category: 'Intelligence & Forensics',
    theme: 'intelligence',
    icon: 'intelligence',
    workspaceId: 'intelligence',
    pinnedInDock: true,
    defaultSize: { width: 1020, height: 630 },
  },
  {
    id: 'investigation',
    label: 'Vault & AFIS',
    shortLabel: 'Archives',
    title: 'Vault & AFIS Evidence Archive',
    description: 'Physical custody chain, CCTV surveillance review, AFIS, CODIS, and warrants.',
    category: 'Intelligence & Forensics',
    theme: 'intelligence',
    icon: 'aura',
    workspaceId: 'investigation',
    defaultSize: { width: 1000, height: 620 },
  },
  {
    id: 'trace',
    label: 'TRACE Forensic Lab',
    shortLabel: 'TRACE',
    title: 'TRACE Forensic Sciences',
    description: 'Independent forensic laboratory workstation for exhibit examination and reporting.',
    category: 'Intelligence & Forensics',
    theme: 'trace',
    icon: 'trace',
    requiresTrace: true,
    pinnedInDock: true,
    defaultSize: { width: 1120, height: 680 },
    defaultMaximized: true,
  },
  {
    id: 'records',
    label: 'Records & Legal',
    shortLabel: 'Records',
    title: 'Records & Legal Proceedings',
    description: 'Citizen profiles, vehicles, BOLOs, warrants, charges, hearings, and verdicts.',
    category: 'Intelligence & Forensics',
    theme: 'intelligence',
    icon: 'records',
    workspaceId: 'operations',
    pinnedInDock: true,
    defaultSize: { width: 1040, height: 640 },
    defaultMaximized: true,
  },
  {
    id: 'armed_forces',
    label: 'Armed Forces Command',
    shortLabel: 'Military',
    title: 'Armed Forces Command',
    description: 'Land, Naval, Air, Cyber, Cross-Service Support, enlistment, and duty orders.',
    category: 'Command & Military',
    theme: 'armed-forces',
    icon: 'armed_forces',
    workspaceId: 'armed_forces',
    pinnedInDock: true,
    defaultSize: { width: 1060, height: 650 },
    defaultMaximized: true,
  },
  {
    id: 'joint_defense',
    label: 'Joint Defense Command',
    shortLabel: 'JDC',
    title: 'Joint Defense Command',
    description: 'Shield (SOC, RRB, PSD, ETG), Eyes, Armed Forces peer coordination, and Blackout.',
    category: 'Command & Military',
    theme: 'operations',
    icon: 'joint_defense',
    workspaceId: 'joint_defense',
    defaultSize: { width: 980, height: 600 },
  },
  {
    id: 'personnel',
    label: 'Personnel & Service Records',
    shortLabel: 'Personnel',
    title: 'Personnel & Service Records',
    description: 'Multi-affiliation citizen service dossiers, qualifications, ranks, and merit.',
    category: 'Administration',
    theme: 'executive',
    icon: 'personnel',
    workspaceId: 'armed_forces',
    pinnedInDock: true,
    defaultSize: { width: 1020, height: 630 },
  },
  {
    id: 'royal_liaison',
    label: 'Royal & Chivalric Liaison',
    shortLabel: 'Royal Liaison',
    title: 'Royal Guard & Chivalric Liaison',
    description: 'Eight sovereign Royal Guards, Knight Orders, and Regent Hall Valiant College.',
    category: 'Command & Military',
    theme: 'executive',
    icon: 'royal_liaison',
    workspaceId: 'royal_liaison',
    pinnedInDock: true,
    defaultSize: { width: 980, height: 620 },
  },
  {
    id: 'comms',
    label: 'Agency Comms & Radio',
    shortLabel: 'Comms',
    title: 'Secure Communications & Radio',
    description: 'Departmental dispatches, encrypted mail desk, and operational channels.',
    category: 'Communications',
    theme: 'workstation',
    icon: 'radio',
    workspaceId: 'comms',
    pinnedInDock: true,
    defaultSize: { width: 960, height: 600 },
  },
  {
    id: 'phone',
    label: 'Agency Phone',
    shortLabel: 'Phone',
    title: 'Agency Phone Console',
    description: 'Encrypted voice lines, institutional contacts, and voicemail logs.',
    category: 'Communications',
    theme: 'workstation',
    icon: 'phone',
    workspaceId: 'phone',
    pinnedInDock: true,
    defaultSize: { width: 900, height: 590 },
  },
  {
    id: 'directives',
    label: 'Government Directives',
    shortLabel: 'Directives',
    title: 'Cabinet Briefing & Directives',
    description: 'Executive policy decisions, ratified government directives, and diplomatic cables.',
    category: 'Administration',
    theme: 'executive',
    icon: 'directives',
    workspaceId: 'government',
    pinnedInDock: true,
    defaultSize: { width: 980, height: 620 },
  },
  {
    id: 'assignments',
    label: 'Work Management',
    shortLabel: 'Assignments',
    title: 'Assignments & Work Management',
    description: 'Kanban, calendar, timeline, and automation rules for agency tasks.',
    category: 'Core',
    theme: 'workstation',
    icon: 'work_management',
    workspaceId: 'assignments',
    defaultSize: { width: 1020, height: 630 },
  },
  {
    id: 'medstat',
    label: 'MEDSTAT Clinical',
    shortLabel: 'MEDSTAT',
    title: 'MEDSTAT Clinical Telemetry',
    description: 'Clinical charts, medical requests, and bio-surveillance telemetry.',
    category: 'Intelligence & Forensics',
    theme: 'trace',
    icon: 'medstat',
    workspaceId: 'medstat',
    defaultSize: { width: 1060, height: 650 },
    defaultMaximized: true,
  },
  {
    id: 'world',
    label: 'CIVITAS & AEGIS World',
    shortLabel: 'CIVITAS',
    title: 'CIVITAS & AEGIS Entity Registry',
    description: 'Persistent citizens, organizations, sites, and geopolitical relationship links.',
    category: 'Intelligence & Forensics',
    theme: 'operations',
    icon: 'world',
    workspaceId: 'world',
    defaultSize: { width: 980, height: 620 },
  },
  {
    id: 'extranet',
    label: 'Extranet Research',
    shortLabel: 'Extranet',
    title: 'DGA Extranet Browser',
    description: 'Internal institutional portal, advisories, and linked reference articles.',
    category: 'Communications',
    theme: 'workstation',
    icon: 'extranet',
    workspaceId: 'extranet',
    defaultSize: { width: 960, height: 600 },
  },
  {
    id: 'services',
    label: 'Service Directory',
    shortLabel: 'Directory',
    title: 'DGA Service Directory',
    description: 'Public and internal service portals, affiliations, and institutional filings.',
    category: 'Administration',
    theme: 'workstation',
    icon: 'services',
    workspaceId: 'services',
    defaultSize: { width: 940, height: 590 },
  },
  {
    id: 'settings',
    label: 'Workstation Settings',
    shortLabel: 'Settings',
    title: 'Workstation Preferences & Shift Control',
    description: 'Layout density, sidebar preferences, notifications, and shift handover state.',
    category: 'Core',
    theme: 'workstation',
    icon: 'settings',
    defaultSize: { width: 700, height: 520 },
  },
];

export function getWorkstationApp(appId: DgaWorkstationAppId): DgaWorkstationAppDefinition {
  return DGA_WORKSTATION_APPS.find((a) => a.id === appId) || DGA_WORKSTATION_APPS[0];
}

export function isAppAuthorized(
  app: DgaWorkstationAppDefinition,
  authority: DGAAuthorityContext
): { allowed: boolean; reason?: string } {
  if (app.requiresTrace) {
    const check = canAccessTraceLab(authority);
    return { allowed: check.allowed, reason: check.reason };
  }
  if (app.workspaceId) {
    return canAccessDgaWorkspace(app.workspaceId, authority);
  }
  return { allowed: true };
}

export function getAuthorizedWorkstationApps(authority: DGAAuthorityContext): DgaWorkstationAppDefinition[] {
  return DGA_WORKSTATION_APPS.filter((app) => isAppAuthorized(app, authority).allowed);
}

export function workspaceIdToAppId(workspaceId: DgaWorkspaceId | string): DgaWorkstationAppId {
  switch (workspaceId) {
    case 'dashboard':
      return 'briefings';
    case 'government':
      return 'directives';
    case 'operations':
    case 'cases':
    case 'intelligence':
    case 'investigation':
    case 'armed_forces':
    case 'joint_defense':
    case 'royal_liaison':
    case 'comms':
    case 'phone':
    case 'assignments':
    case 'medstat':
    case 'world':
    case 'extranet':
    case 'services':
      return workspaceId;
    default:
      return 'briefings';
  }
}

function clampWindowGeometry(
  win: DgaWindowInstance,
  canvasSize: CanvasDimensions
): DgaWindowInstance {
  const safeCanvasW = Math.max(MIN_WINDOW_WIDTH + 40, canvasSize.width || DEFAULT_CANVAS_SIZE.width);
  const safeCanvasH = Math.max(MIN_WINDOW_HEIGHT + 40, canvasSize.height || DEFAULT_CANVAS_SIZE.height);
  const width = Math.max(MIN_WINDOW_WIDTH, Math.min(win.width, safeCanvasW - 16));
  const height = Math.max(MIN_WINDOW_HEIGHT, Math.min(win.height, safeCanvasH - 16));
  const x = Math.max(8, Math.min(win.x, Math.max(8, safeCanvasW - Math.min(width, 180))));
  const y = Math.max(8, Math.min(win.y, Math.max(8, safeCanvasH - 56)));
  return { ...win, x, y, width, height };
}

export function createDefaultWorkstationSession(
  authority: DGAAuthorityContext,
  canvasSize: CanvasDimensions = DEFAULT_CANVAS_SIZE
): DgaWorkstationSessionState {
  const authorized = getAuthorizedWorkstationApps(authority);
  const preferredId = workspaceIdToAppId(authority.defaultWorkspace);
  const defaultApp =
    authorized.find((a) => a.id === 'briefings' && authority.isAuthorizedAgent) ||
    authorized.find((a) => a.id === preferredId) ||
    authorized[0] ||
    getWorkstationApp('services');

  const initialWindow = clampWindowGeometry(
    {
      id: `win-${defaultApp.id}`,
      appId: defaultApp.id,
      title: defaultApp.title,
      x: 24,
      y: 20,
      width: defaultApp.defaultSize.width,
      height: defaultApp.defaultSize.height,
      zIndex: 10,
      minimized: false,
      maximized: Boolean(defaultApp.defaultMaximized),
    },
    canvasSize
  );

  return {
    windows: [initialWindow],
    activeWindowId: initialWindow.id,
    nextZIndex: 11,
    rightRailOpen: true,
    density: 'comfortable',
    notificationsMuted: false,
    shiftPhase: 'briefing',
    shiftStartedAt: new Date().toISOString(),
    shiftHandoverNotes: '',
  };
}

export function sanitizeWorkstationSession(
  session: DgaWorkstationSessionState,
  authority: DGAAuthorityContext,
  canvasSize: CanvasDimensions = DEFAULT_CANVAS_SIZE
): DgaWorkstationSessionState {
  const validIds = new Set(DGA_WORKSTATION_APPS.map((a) => a.id));
  const filteredWindows: DgaWindowInstance[] = [];
  const seenApps = new Set<DgaWorkstationAppId>();

  for (const w of session.windows || []) {
    if (!w || !validIds.has(w.appId) || seenApps.has(w.appId)) continue;
    const def = getWorkstationApp(w.appId);
    if (!isAppAuthorized(def, authority).allowed) continue;
    seenApps.add(w.appId);
    filteredWindows.push(
      clampWindowGeometry(
        {
          id: typeof w.id === 'string' && w.id ? w.id : `win-${w.appId}`,
          appId: w.appId,
          title: def.title,
          x: Number.isFinite(w.x) ? w.x : 28,
          y: Number.isFinite(w.y) ? w.y : 24,
          width: Number.isFinite(w.width) ? w.width : def.defaultSize.width,
          height: Number.isFinite(w.height) ? w.height : def.defaultSize.height,
          zIndex: Number.isFinite(w.zIndex) ? w.zIndex : 10,
          minimized: Boolean(w.minimized),
          maximized: Boolean(w.maximized),
          contextId: typeof w.contextId === 'string' ? w.contextId : undefined,
        },
        canvasSize
      )
    );
  }

  if (filteredWindows.length === 0) {
    const fallback = createDefaultWorkstationSession(authority, canvasSize);
    return {
      ...fallback,
      rightRailOpen: typeof session.rightRailOpen === 'boolean' ? session.rightRailOpen : true,
      density: session.density === 'compact' ? 'compact' : 'comfortable',
      notificationsMuted: Boolean(session.notificationsMuted),
      shiftPhase: session.shiftPhase || 'briefing',
      shiftStartedAt: session.shiftStartedAt || fallback.shiftStartedAt,
      shiftHandoverNotes: typeof session.shiftHandoverNotes === 'string' ? session.shiftHandoverNotes : '',
    };
  }

  const topVisible = [...filteredWindows]
    .filter((w) => !w.minimized)
    .sort((a, b) => b.zIndex - a.zIndex)[0];
  const activeValid =
    session.activeWindowId && filteredWindows.some((w) => w.id === session.activeWindowId && !w.minimized)
      ? session.activeWindowId
      : topVisible?.id ?? null;
  const maxZ = filteredWindows.reduce((acc, w) => Math.max(acc, w.zIndex), 10);

  return {
    windows: filteredWindows,
    activeWindowId: activeValid,
    nextZIndex: Math.max(session.nextZIndex || 11, maxZ + 1),
    rightRailOpen: typeof session.rightRailOpen === 'boolean' ? session.rightRailOpen : true,
    density: session.density === 'compact' ? 'compact' : 'comfortable',
    notificationsMuted: Boolean(session.notificationsMuted),
    shiftPhase:
      session.shiftPhase === 'active' ||
      session.shiftPhase === 'handover' ||
      session.shiftPhase === 'ended'
        ? session.shiftPhase
        : 'briefing',
    shiftStartedAt: session.shiftStartedAt || new Date().toISOString(),
    shiftHandoverNotes: typeof session.shiftHandoverNotes === 'string' ? session.shiftHandoverNotes : '',
  };
}

export function openOrFocusAppWindow(
  session: DgaWorkstationSessionState,
  appId: DgaWorkstationAppId,
  authority: DGAAuthorityContext,
  options?: {
    maximize?: boolean;
    contextId?: string;
    canvasSize?: CanvasDimensions;
  }
): { session: DgaWorkstationSessionState; allowed: boolean; reason?: string } {
  const def = getWorkstationApp(appId);
  const auth = isAppAuthorized(def, authority);
  if (!auth.allowed) {
    return { session, allowed: false, reason: auth.reason };
  }

  const canvasSize = options?.canvasSize ?? DEFAULT_CANVAS_SIZE;
  const existing = session.windows.find((w) => w.appId === appId);
  const nextZ = session.nextZIndex;

  if (existing) {
    const updated = session.windows.map((w) =>
      w.id === existing.id
        ? {
            ...w,
            minimized: false,
            maximized: options?.maximize !== undefined ? options.maximize : w.maximized,
            zIndex: nextZ,
            contextId: options?.contextId ?? w.contextId,
          }
        : w
    );
    return {
      allowed: true,
      session: {
        ...session,
        windows: updated,
        activeWindowId: existing.id,
        nextZIndex: nextZ + 1,
      },
    };
  }

  const offset = (session.windows.length % 6) * 26;
  const created = clampWindowGeometry(
    {
      id: `win-${appId}`,
      appId,
      title: def.title,
      x: 24 + offset,
      y: 20 + offset,
      width: def.defaultSize.width,
      height: def.defaultSize.height,
      zIndex: nextZ,
      minimized: false,
      maximized: options?.maximize !== undefined ? options.maximize : Boolean(def.defaultMaximized),
      contextId: options?.contextId,
    },
    canvasSize
  );

  return {
    allowed: true,
    session: {
      ...session,
      windows: [...session.windows, created],
      activeWindowId: created.id,
      nextZIndex: nextZ + 1,
    },
  };
}

export function focusWindow(
  session: DgaWorkstationSessionState,
  windowId: string
): DgaWorkstationSessionState {
  const target = session.windows.find((w) => w.id === windowId);
  if (!target) return session;
  const nextZ = session.nextZIndex;
  return {
    ...session,
    windows: session.windows.map((w) =>
      w.id === windowId ? { ...w, minimized: false, zIndex: nextZ } : w
    ),
    activeWindowId: windowId,
    nextZIndex: nextZ + 1,
  };
}

export function closeWindow(
  session: DgaWorkstationSessionState,
  windowId: string
): DgaWorkstationSessionState {
  const remaining = session.windows.filter((w) => w.id !== windowId);
  const top = [...remaining].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
  return {
    ...session,
    windows: remaining,
    activeWindowId: session.activeWindowId === windowId ? top?.id ?? null : session.activeWindowId,
  };
}

export function minimizeWindow(
  session: DgaWorkstationSessionState,
  windowId: string
): DgaWorkstationSessionState {
  const updated = session.windows.map((w) =>
    w.id === windowId ? { ...w, minimized: true } : w
  );
  const top = [...updated].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
  return {
    ...session,
    windows: updated,
    activeWindowId: session.activeWindowId === windowId ? top?.id ?? null : session.activeWindowId,
  };
}

export function toggleMaximizeWindow(
  session: DgaWorkstationSessionState,
  windowId: string
): DgaWorkstationSessionState {
  const nextZ = session.nextZIndex;
  return {
    ...session,
    windows: session.windows.map((w) =>
      w.id === windowId ? { ...w, minimized: false, maximized: !w.maximized, zIndex: nextZ } : w
    ),
    activeWindowId: windowId,
    nextZIndex: nextZ + 1,
  };
}

export function moveWindow(
  session: DgaWorkstationSessionState,
  windowId: string,
  x: number,
  y: number,
  canvasSize: CanvasDimensions = DEFAULT_CANVAS_SIZE
): DgaWorkstationSessionState {
  return {
    ...session,
    windows: session.windows.map((w) =>
      w.id === windowId ? clampWindowGeometry({ ...w, x, y, maximized: false }, canvasSize) : w
    ),
  };
}

export function resizeWindow(
  session: DgaWorkstationSessionState,
  windowId: string,
  width: number,
  height: number,
  canvasSize: CanvasDimensions = DEFAULT_CANVAS_SIZE
): DgaWorkstationSessionState {
  return {
    ...session,
    windows: session.windows.map((w) =>
      w.id === windowId
        ? clampWindowGeometry({ ...w, width, height, maximized: false }, canvasSize)
        : w
    ),
  };
}

export function arrangeWindows(
  session: DgaWorkstationSessionState,
  mode: 'cascade' | 'split' | 'minimize_all',
  canvasSize: CanvasDimensions = DEFAULT_CANVAS_SIZE
): DgaWorkstationSessionState {
  if (mode === 'minimize_all') {
    return {
      ...session,
      windows: session.windows.map((w) => ({ ...w, minimized: true })),
      activeWindowId: null,
    };
  }

  const visible = session.windows.filter((w) => !w.minimized);
  const targets = visible.length > 0 ? visible : session.windows;
  if (targets.length === 0) return session;

  let z = session.nextZIndex;
  const safeW = Math.max(MIN_WINDOW_WIDTH * 2 + 36, canvasSize.width || DEFAULT_CANVAS_SIZE.width);
  const safeH = Math.max(MIN_WINDOW_HEIGHT + 40, canvasSize.height || DEFAULT_CANVAS_SIZE.height);

  if (mode === 'split') {
    const visibleIds = targets.slice(-2).map((w) => w.id);
    const halfW = Math.max(MIN_WINDOW_WIDTH, Math.floor((safeW - 36) / 2));
    const fullH = Math.max(MIN_WINDOW_HEIGHT, safeH - 28);
    const nextWindows = session.windows.map((w) => {
      const slot = visibleIds.indexOf(w.id);
      if (slot === -1) return w;
      return clampWindowGeometry(
        {
          ...w,
          minimized: false,
          maximized: false,
          x: slot === 0 ? 12 : halfW + 24,
          y: 12,
          width: visibleIds.length === 1 ? safeW - 24 : halfW,
          height: fullH,
          zIndex: z++,
        },
        canvasSize
      );
    });
    return {
      ...session,
      windows: nextWindows,
      activeWindowId: visibleIds[visibleIds.length - 1] ?? session.activeWindowId,
      nextZIndex: z,
    };
  }

  // cascade
  const targetIds = new Set(targets.map((w) => w.id));
  let idx = 0;
  const nextWindows = session.windows.map((w) => {
    if (!targetIds.has(w.id)) return w;
    const step = (idx % 6) * 32;
    idx += 1;
    return clampWindowGeometry(
      {
        ...w,
        minimized: false,
        maximized: false,
        x: 20 + step,
        y: 16 + step,
        width: Math.min(920, safeW - 60),
        height: Math.min(580, safeH - 50),
        zIndex: z++,
      },
      canvasSize
    );
  });
  return {
    ...session,
    windows: nextWindows,
    activeWindowId: targets[targets.length - 1]?.id ?? session.activeWindowId,
    nextZIndex: z,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function resolveStorage(storage?: StorageLike): StorageLike | undefined {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
    return (globalThis as any).localStorage;
  }
  return undefined;
}

export function loadWorkstationSession(
  authority: DGAAuthorityContext,
  storage?: StorageLike,
  canvasSize: CanvasDimensions = DEFAULT_CANVAS_SIZE
): DgaWorkstationSessionState {
  const store = resolveStorage(storage);
  if (!store) return createDefaultWorkstationSession(authority, canvasSize);

  try {
    const raw = store.getItem(WORKSTATION_SESSION_STORAGE_KEY);
    if (!raw) return createDefaultWorkstationSession(authority, canvasSize);
    const parsed = JSON.parse(raw) as Partial<DgaWorkstationSessionState>;
    if (!parsed || !Array.isArray(parsed.windows)) {
      return createDefaultWorkstationSession(authority, canvasSize);
    }
    return sanitizeWorkstationSession(
      parsed as DgaWorkstationSessionState,
      authority,
      canvasSize
    );
  } catch {
    return createDefaultWorkstationSession(authority, canvasSize);
  }
}

export function saveWorkstationSession(
  session: DgaWorkstationSessionState,
  storage?: StorageLike
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.setItem(WORKSTATION_SESSION_STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}
