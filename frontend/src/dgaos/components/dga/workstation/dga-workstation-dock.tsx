'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Layers, Minimize2 } from 'lucide-react';
import {
  getAuthorizedWorkstationApps,
  type DgaLauncherCategory,
  type DgaWindowInstance,
  type DgaWorkstationAppId,
} from '@/lib/dga-workstation-store';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import { DgaSculpturalIcon } from '../dga-icons';

interface DgaWorkstationDockProps {
  authority: DGAAuthorityContext;
  windows: DgaWindowInstance[];
  activeWindowId: string | null;
  unreadCommsCount: number;
  activeCasesCount: number;
  onLaunchApp: (appId: DgaWorkstationAppId) => void;
  onArrangeWindows: (mode: 'cascade' | 'split' | 'minimize_all') => void;
}

const CATEGORIES: DgaLauncherCategory[] = [
  'Core',
  'Command & Military',
  'Intelligence & Forensics',
  'Communications',
  'Administration',
];

export function DgaWorkstationDock({
  authority,
  windows,
  activeWindowId,
  unreadCommsCount,
  activeCasesCount,
  onLaunchApp,
  onArrangeWindows,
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
          className="absolute left-3 bottom-[68px] w-[min(740px,calc(100cqw-24px))] max-h-[min(70cqh,calc(100cqh-88px))] overflow-y-auto dga-scroll bg-[#181B20] border border-[#4E626F] rounded-[6px] shadow-[0_20px_48px_rgba(0,0,0,0.72)] p-4 text-[#DCE1E4] dga-font-ui"
        >
          <div className="flex items-center justify-between border-b border-[#303740] pb-2.5 mb-3">
            <div>
              <div className="dga-font-insignia text-[12px] font-bold tracking-[0.14em] text-[#B4A99A]">
                DGAOS APPLICATION LAUNCHER
              </div>
              <div className="text-[11px] text-[#8C96A0]">
                {authority.roleLabel} · Clearance Level {authority.clearanceLevel}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLauncherOpen(false)}
              className="px-2 py-1 rounded-[3px] bg-[#222730] hover:bg-[#303740] border border-[#303740] text-[11px] text-[#B4A99A] cursor-pointer"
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
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#B4A99A]">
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
                          className={`p-2.5 rounded-[4px] border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                            openWin && !openWin.minimized
                              ? 'bg-[#303740] border-[#B4A99A] text-[#F4F0E9]'
                              : 'bg-[#20252E] border-[#303740] hover:bg-[#2B323D] hover:border-[#4E626F] text-[#DCE1E4]'
                          }`}
                        >
                          <DgaSculpturalIcon name={app.icon} size={26} />
                          <div className="min-w-0">
                            <div className="text-[12px] font-semibold truncate">{app.shortLabel}</div>
                            <div className="text-[10px] text-[#9BA3AC] truncate">{app.label}</div>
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

      {/* Solid Matte Workstation Dock */}
      <footer
        aria-label="Workstation application dock"
        className="h-[62px] bg-[#181B20] border-t border-[#303740] px-3 flex items-center justify-between gap-2 select-none dga-font-ui"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto dga-scroll py-1">
          {/* Launcher Trigger */}
          <button
            type="button"
            onClick={() => setLauncherOpen((v) => !v)}
            aria-expanded={launcherOpen}
            title="Open Application Launcher"
            className={`px-2.5 h-[48px] rounded-[4px] flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 cursor-pointer ${
              launcherOpen
                ? 'bg-[#303740] text-[#F4F0E9]'
                : 'hover:bg-[#242A33] text-[#B4A99A] hover:text-[#DCE1E4]'
            }`}
          >
            <DgaSculpturalIcon name="launcher" size={24} />
            <span className="text-[10px] font-semibold tracking-tight">Launcher</span>
          </button>

          <div className="h-7 w-px bg-[#303740] mx-1 shrink-0" />

          {/* Pinned Sculptural App Icons (unframed, zero surrounding tiles) */}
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
                className={`relative px-2.5 h-[48px] rounded-[4px] flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#303740] text-[#F4F0E9]'
                    : 'hover:bg-[#242A33] text-[#B4A99A] hover:text-[#DCE1E4]'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <DgaSculpturalIcon name={app.icon} size={24} />
                  {badge > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#824858] text-[#F4EDE2] text-[9px] font-mono font-bold flex items-center justify-center border border-[#181B20]">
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
                    className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] rounded-full ${
                      isActive ? 'w-5 bg-[#B4A99A]' : 'w-1.5 bg-[#4E626F]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Window Layout Quick Actions */}
        <div className="hidden md:flex items-center gap-1 border-l border-[#303740] pl-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onArrangeWindows('split')}
            title="Tile visible windows side by side"
            className="px-2 py-1.5 rounded-[3px] bg-[#222730] hover:bg-[#303740] border border-[#303740] text-[10.5px] text-[#B4A99A] hover:text-[#DCE1E4] flex items-center gap-1 cursor-pointer"
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={() => onArrangeWindows('cascade')}
            title="Cascade open windows"
            className="px-2 py-1.5 rounded-[3px] bg-[#222730] hover:bg-[#303740] border border-[#303740] text-[10.5px] text-[#B4A99A] hover:text-[#DCE1E4] flex items-center gap-1 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Cascade</span>
          </button>
          <button
            type="button"
            onClick={() => onArrangeWindows('minimize_all')}
            title="Minimize all windows"
            className="px-2 py-1.5 rounded-[3px] bg-[#222730] hover:bg-[#303740] border border-[#303740] text-[10.5px] text-[#B4A99A] hover:text-[#DCE1E4] flex items-center gap-1 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
