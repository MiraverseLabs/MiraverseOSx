'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Layers, Minimize2, Minus, Copy, X, PanelRightOpen, PanelRightClose } from 'lucide-react';
import {
  getAuthorizedWorkstationApps,
  type DgaLauncherCategory,
  type DgaWindowInstance,
  type DgaWorkstationAppId,
} from '@/lib/dga-workstation-store';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import { DgaSculpturalIcon } from '../dga-icons';

interface DgaWorkstationDockProps {
  onMinimizeWindow?:(id:string)=>void;
  onToggleMaximizeWindow?:(id:string)=>void;
  onCloseWindow?:(id:string)=>void;
  toolsSlot?:React.ReactNode;
  authority: DGAAuthorityContext;
  windows: DgaWindowInstance[];
  activeWindowId: string | null;
  unreadCommsCount: number;
  activeCasesCount: number;
  onLaunchApp: (appId: DgaWorkstationAppId) => void;
  onArrangeWindows: (mode: 'cascade' | 'split' | 'minimize_all') => void;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

const CATEGORIES: DgaLauncherCategory[] = [
  'Core',
  'Command & Military',
  'Intelligence & Forensics',
  'Communications',
  'Administration',
];

export function DgaWorkstationDock({
  onMinimizeWindow,onToggleMaximizeWindow,onCloseWindow,
  toolsSlot,
  authority,
  windows,
  activeWindowId,
  unreadCommsCount,
  activeCasesCount,
  onLaunchApp,
  onArrangeWindows,
  sidebarOpen = false,
  onToggleSidebar,
}: DgaWorkstationDockProps) {
  const [launcherOpen, setLauncherOpen] = useState(false);
  const launcherRef = useRef<HTMLDivElement>(null);

  const authorizedApps = getAuthorizedWorkstationApps(authority);
  const pinnedApps = authorizedApps.filter((a) => a.pinnedInDock);

  useEffect(() => {
    if (!launcherOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLauncherOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (launcherRef.current && !launcherRef.current.contains(e.target as Node)) {
        setLauncherOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [launcherOpen]);

  const badgeForApp = (id: DgaWorkstationAppId): number => {
    if (id === 'comms') return unreadCommsCount;
    if (id === 'cases') return activeCasesCount;
    return 0;
  };

  return (
    <div ref={launcherRef} className="relative shrink-0 z-30">
      {/* Matte Categorized Application Launcher Popover */}
      {launcherOpen && (
        <div
          role="dialog"
          aria-label="DGAOS Application Launcher"
          className="absolute left-3 bottom-[70px] w-[min(740px,calc(100cqw-24px))] max-h-[min(70cqh,calc(100cqh-88px))] overflow-y-auto dga-scroll bg-[#161921] border border-white/12 rounded-2xl shadow-[0_24px_56px_rgba(0,0,0,0.68)] p-5 text-[#EEF1F6] dga-font-ui"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3.5">
            <div>
              <div className="dga-font-insignia text-[12px] font-bold tracking-[0.14em] text-[#D7CEBE]">
                DGAOS APPLICATION LAUNCHER
              </div>
              <div className="text-[11px] text-[#A8B2C1]">
                {authority.roleLabel} · Clearance Level {authority.clearanceLevel}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLauncherOpen(false)}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-[#D7CEBE] cursor-pointer"
            >
              Esc
            </button>
          </div>

          <div className="space-y-4">
            {CATEGORIES.map((category) => {
              const items = authorizedApps.filter((a) => a.category === category);
              if (items.length === 0) return null;
              return (
                <div key={category} className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#C6BDB0]">
                    {category}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {items.map((app) => {
                      const openWin = windows.find((w) => w.appId === app.id);
                      return (
                        <button
                          key={app.id}
                          type="button"
                          title={app.title}
                          onClick={() => {
                            onLaunchApp(app.id);
                            setLauncherOpen(false);
                          }}
                          className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                            openWin && !openWin.minimized
                              ? 'bg-white/[0.13] border-white/20 text-white'
                              : 'bg-white/[0.04] border-transparent hover:bg-white/[0.09] hover:border-white/10 text-[#E6EBF2]'
                          }`}
                        >
                          <DgaSculpturalIcon name={app.icon} size={26} />
                          <div className="min-w-0">
                            <div className="text-[12px] font-semibold truncate">{app.shortLabel}</div>
                            <div className="text-[10px] text-[#A8B2C1] truncate">{app.label}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Clean Matte Workstation Dock */}
      <footer
        aria-label="Workstation application dock"
        className="h-[62px] bg-[#14171D] border-t border-white/10 px-3 flex items-center justify-between gap-2 select-none dga-font-ui"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto dga-scroll py-1">
          {/* Launcher Trigger */}
          <button
            type="button"
            onClick={() => setLauncherOpen((v) => !v)}
            aria-expanded={launcherOpen}
            title="Open Application Launcher"
            className={`px-2.5 h-[48px] rounded-[10px] flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 cursor-pointer ${
              launcherOpen
                ? 'bg-white/[0.14] text-white'
                : 'hover:bg-white/[0.08] text-[#C6CDD9] hover:text-white'
            }`}
          >
            <DgaSculpturalIcon name="launcher" size={24} />
            <span className="text-[10px] font-semibold tracking-tight">Launcher</span>
          </button>

          <div className="h-6 w-px bg-white/10 mx-1 shrink-0" />

          {/* Pinned Sculptural App Icons */}
          {pinnedApps.map((app) => {
            const win = windows.find((w) => w.appId === app.id);
            const isActive = Boolean(win && win.id === activeWindowId && !win.minimized);
            const isOpen = Boolean(win);
            const badge = badgeForApp(app.id);

            return (
              <button
                key={app.id}
                type="button"
                title={app.id === 'cases' ? `Cases (${activeCasesCount})` : app.title}
                aria-pressed={isActive}
                onClick={() => onLaunchApp(app.id)}
                className={`relative px-2.5 h-[48px] rounded-[10px] flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white/[0.14] text-white'
                    : 'hover:bg-white/[0.08] text-[#C6CDD9] hover:text-white'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <DgaSculpturalIcon name={app.icon} size={24} />
                  {badge > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#924D60] text-white text-[9px] font-mono font-bold flex items-center justify-center border border-[#14171D]">
                      {badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {app.shortLabel}
                </span>
                {isOpen && (
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-1 left-1/2 -translate-x-1/2 h-[2px] rounded-full ${
                      isActive ? 'w-5 bg-[#D4C8B4]' : 'w-1.5 bg-white/40'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="dga-dock-utilities">
        {toolsSlot}
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Collapse workstation sidebar' : 'Open workstation sidebar'}
            aria-pressed={sidebarOpen}
            title={sidebarOpen ? 'Hide Station Feed sidebar' : 'Show Station Feed sidebar'}
            className={`min-h-9 px-2.5 rounded-[10px] border border-white/10 inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
              sidebarOpen
                ? 'bg-[#303A4B] text-white'
                : 'bg-[#20252F] text-[#E8ECF2] hover:bg-[#2B3240] hover:text-white'
            }`}
          >
            {sidebarOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        )}
        <details className="dga-agency-tools dga-window-manager" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}>
          <summary title="Workspace windows"><Layers size={16}/><span>Windows</span></summary>
          <div className="dga-window-list" aria-label="Workspace window controls">
            {windows.map(win=><div key={win.id} className="dga-window-list-row">
              <button type="button" onClick={e=>{onLaunchApp(win.appId);e.currentTarget.closest('details')?.removeAttribute('open');}}>{win.title}</button>
              <button type="button" aria-label={`Minimize ${win.title}`} onClick={e=>{onMinimizeWindow?.(win.id);e.currentTarget.closest('details')?.removeAttribute('open');}}><Minus size={16}/></button>
              <button type="button" aria-label={`${win.maximized?'Restore':'Maximize'} ${win.title}`} onClick={e=>{onToggleMaximizeWindow?.(win.id);e.currentTarget.closest('details')?.removeAttribute('open');}}><Copy size={16}/></button>
              <button type="button" aria-label={`Close ${win.title}`} onClick={e=>{onCloseWindow?.(win.id);e.currentTarget.closest('details')?.removeAttribute('open');}}><X size={16}/></button>
            </div>)}
            {!windows.length&&<p>No open workspaces.</p>}
        {/* Window Layout Quick Actions */}
        <div className="dga-window-layout-actions">
          <button
            type="button"
            onClick={event=>{onArrangeWindows('split');event.currentTarget.closest('details')?.removeAttribute('open');}}
            title="Tile visible windows side by side"
            className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] text-[#C6CDD9] hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={event=>{onArrangeWindows('cascade');event.currentTarget.closest('details')?.removeAttribute('open');}}
            title="Cascade open windows"
            className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] text-[#C6CDD9] hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Cascade</span>
          </button>
          <button
            type="button"
            onClick={event=>{onArrangeWindows('minimize_all');event.currentTarget.closest('details')?.removeAttribute('open');}}
            title="Minimize all windows"
            className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] text-[#C6CDD9] hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>

          </div>
        </details>
        </div>
      </footer>
    </div>
  );
}
