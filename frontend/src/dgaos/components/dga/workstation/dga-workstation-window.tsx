'use client';

import React, { useRef } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';
import {
  getWorkstationApp,
  type DgaWindowInstance,
} from '@/lib/dga-workstation-store';
import { DgaSculpturalIcon } from '../dga-icons';

interface DgaWorkstationWindowProps {
  win: DgaWindowInstance;
  isActive: boolean;
  density: 'comfortable' | 'compact';
  onFocus: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onClose: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  children: React.ReactNode;
}

export function DgaWorkstationWindow({
  win,
  isActive,
  density,
  onFocus,
  onMinimize,
  onToggleMaximize,
  onClose,
  onMove,
  onResize,
  children,
}: DgaWorkstationWindowProps) {
  const appDef = getWorkstationApp(win.appId);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  if (win.minimized) return null;

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    if (win.maximized || e.button !== 0) return;

    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };
  };

  const handleTitlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    onMove(win.id, dragRef.current.origX + dx, dragRef.current.origY + dy);
  };

  const handleTitlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture already released
      }
      dragRef.current = null;
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onFocus(win.id);
    if (win.maximized || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: win.width,
      origH: win.height,
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    const dx = e.clientX - resizeRef.current.startX;
    const dy = e.clientY - resizeRef.current.startY;
    onResize(win.id, resizeRef.current.origW + dx, resizeRef.current.origH + dy);
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizeRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      resizeRef.current = null;
    }
  };

  const headerH = density === 'compact' ? 'h-7' : 'h-8';

  return (
    <section
      data-dga-theme={appDef.theme}
      data-window-app={win.appId}
      data-window-active={isActive ? 'true' : 'false'}
      aria-label={win.title}
      onMouseDown={() => {
        if (!isActive) onFocus(win.id);
      }}
      style={
        win.maximized
          ? { inset: 0, zIndex: win.zIndex }
          : {
              left: `${win.x}px`,
              top: `${win.y}px`,
              width: `${win.width}px`,
              height: `${win.height}px`,
              zIndex: win.zIndex,
            }
      }
      className={`dga-wm-window absolute flex flex-col overflow-hidden bg-[var(--dga-bg-surface)] text-[var(--dga-ink)] transition-shadow duration-150 ${
        win.maximized
          ? 'rounded-none border-0 shadow-none'
          : isActive
            ? 'rounded-2xl border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.48)]'
            : 'rounded-2xl border border-white/[0.07] shadow-[0_12px_32px_rgba(0,0,0,0.34)]'
      }`}
    >
      {/* Matte Window Titlebar */}
      <div
        data-dga-titlebar
        style={{display:win.maximized?'none':undefined}}
        onPointerDown={handleTitlePointerDown}
        onPointerMove={handleTitlePointerMove}
        onPointerUp={handleTitlePointerUp}
        onDoubleClick={() => onToggleMaximize(win.id)}
        className={`${headerH} shrink-0 px-3 flex items-center justify-between gap-2 select-none border-b ${
          isActive
            ? 'bg-[var(--dga-bg-canvas)] border-white/10'
            : 'bg-[var(--dga-bg-surface)] border-white/[0.06]'
        } ${win.maximized ? 'cursor-default' : 'cursor-move'}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <DgaSculpturalIcon name={appDef.icon} size={18} />
          <span className="dga-font-ui text-[12px] font-semibold tracking-wide truncate text-[var(--dga-ink)]">
            {win.title}
          </span>
          {win.contextId && (
            <span className="px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono bg-[var(--dga-bg-elevated)] text-[var(--dga-accent-warm)] border border-[var(--dga-border-subtle)] shrink-0">
              {win.contextId}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onMinimize(win.id)}
            aria-label={`Minimize ${win.title}`}
            title="Minimize window"
            className="w-6 h-6 rounded-md bg-transparent flex items-center justify-center text-[var(--dga-ink-muted)] hover:text-[var(--dga-ink)] hover:bg-[var(--dga-bg-elevated)] transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleMaximize(win.id)}
            aria-label={win.maximized ? `Restore ${win.title}` : `Maximize ${win.title}`}
            title={win.maximized ? 'Restore window' : 'Maximize window'}
            className="w-6 h-6 rounded-md bg-transparent flex items-center justify-center text-[var(--dga-ink-muted)] hover:text-[var(--dga-ink)] hover:bg-[var(--dga-bg-elevated)] transition-colors cursor-pointer"
          >
            {win.maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => onClose(win.id)}
            aria-label={`Close ${win.title}`}
            title="Close window"
            className="w-6 h-6 rounded-md bg-transparent flex items-center justify-center text-[var(--dga-ink-muted)] hover:text-white hover:bg-[#7A2E3A] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Container-query aware matte body */}
      <div className="dga-wm-window-body dga-scroll flex-1 min-h-0 flex flex-col overflow-auto bg-[var(--dga-bg-surface)]">
        {children}
      </div>

      {/* Resize handle when floating */}
      {!win.maximized && (
        <div
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          title="Resize window"
          aria-hidden="true"
          className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-20 flex items-end justify-end p-0.5"
        >
          <span className="w-2 h-2 border-r-2 border-b-2 border-[var(--dga-accent-warm)] opacity-70" />
        </div>
      )}
    </section>
  );
}
