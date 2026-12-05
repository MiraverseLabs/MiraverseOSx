import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Grid2X2,
  PanelsTopLeft,
  SlidersHorizontal,
} from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { useSystemStore } from '../../store/useSystemStore';
import { SoundFX } from '../../utils/audio';
import { APPS_DIRECTORY, launchDesktopApp } from './appDirectory';
import AppIcon from '../ui/AppIcon';

export interface DesktopTaskbarProps {
  onOpenLauncher: () => void;
  isLauncherOpen: boolean;
  editing?: boolean;
  onToggleEditing?: () => void;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
}

export default function DesktopTaskbar({
  onOpenLauncher,
  isLauncherOpen,
  editing = false,
  onToggleEditing,
  collapsed: controlledCollapsed,
  onCollapsedChange,
}: DesktopTaskbarProps) {
  const taskbarRef = useRef<HTMLElement>(null);
  const revealRef = useRef<HTMLButtonElement>(null);
  const utilityRef = useRef<HTMLDivElement>(null);
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number } | null>(null);

  const isManuallyCollapsed = controlledCollapsed ?? internalCollapsed;
  const setManuallyCollapsed = (next: boolean) => {
    setInternalCollapsed(next);
    onCollapsedChange?.(next);
  };

  const collapsed = !editing && !isLauncherOpen && isManuallyCollapsed;

  const { windows, toggleApp, activeWindowId, desktopPreferences, toggleShowDesktop, hiddenDesktopWindows } = useOSStore();
  const { soundEnabled } = useSystemStore();

  // Roving-tabindex fallback for browsers without native `focusgroup` support.
  useEffect(() => {
    const bar = utilityRef.current;
    if (!bar || collapsed || 'focusGroup' in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not([disabled]):not([hidden])'));

    const items = getItems();
    if (items.length && !items.some(b => b.tabIndex === 0)) {
      items.forEach((b, i) => {
        b.tabIndex = i === 0 ? 0 : -1;
      });
    }

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLButtonElement | null;
      const list = getItems();
      if (target && list.includes(target)) {
        list.forEach(b => {
          b.tabIndex = b === target ? 0 : -1;
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLButtonElement | null;
      const list = getItems();
      const idx = target ? list.indexOf(target) : -1;
      if (idx === -1) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIdx: number | null = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + (rtl ? -1 : 1) + list.length) % list.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx + (rtl ? 1 : -1) + list.length) % list.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = list.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        list.forEach((b, i) => {
          b.tabIndex = i === nextIdx ? 0 : -1;
        });
        list[nextIdx].focus();
      }
    };

    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('keydown', onKeyDown);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('keydown', onKeyDown);
    };
  }, [collapsed]);

  const showTooltip = (event: React.SyntheticEvent<HTMLButtonElement>, text: string) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({
      text,
      x: Math.max(90, Math.min(window.innerWidth - 90, rect.left + rect.width / 2)),
      y: rect.top - 8,
    });
  };

  const playClick = () => {
    if (soundEnabled) SoundFX.playSnap();
  };

  const pins = desktopPreferences.dockPins.map(id => ({ id, icon: Grid2X2 }));
  const runningUnpinned = windows
    .filter(win => !desktopPreferences.dockPins.includes(win.id))
    .map(win => ({ id: win.id, icon: Grid2X2 }));
  const apps = [...pins, ...runningUnpinned];

  return (
    <nav
      ref={taskbarRef}
      className="desktop-taskbar flat-taskbar"
      aria-label="Desktop taskbar"
      data-collapsed={collapsed}
    >
      {collapsed ? (
        <div className="flat-taskbar-corner">
          <button
            type="button"
            className="flat-taskbar-corner-btn"
            aria-label="Open Orbit"
            aria-haspopup="dialog"
            aria-expanded={isLauncherOpen}
            title="Orbit (Ctrl+Space)"
            onClick={() => {
              playClick();
              onOpenLauncher();
            }}
          >
            <Grid2X2 size={15} aria-hidden="true" />
          </button>
          <span role="separator" aria-orientation="vertical" className="flat-tb-sep" />
          <button
            ref={revealRef}
            type="button"
            className="flat-taskbar-corner-btn"
            aria-label="Show taskbar"
            aria-expanded={false}
            title="Show taskbar"
            onClick={() => {
              playClick();
              setManuallyCollapsed(false);
              requestAnimationFrame(() =>
                taskbarRef.current?.querySelector<HTMLButtonElement>('.flat-tb-orbit')?.focus(),
              );
            }}
          >
            <ChevronUp size={15} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flat-taskbar-bar" id="desktop-dock">
          {/* LEFT: Orbit Launcher */}
          <div className="flat-tb-zone flat-tb-left">
            <button
              type="button"
              className="flat-tb-orbit"
              aria-label="Open Orbit"
              aria-haspopup="dialog"
              aria-expanded={isLauncherOpen}
              title="Orbit App Launcher (Ctrl+Space)"
              onClick={() => {
                setTooltip(null);
                playClick();
                onOpenLauncher();
              }}
            >
              <Grid2X2 size={15} aria-hidden="true" />
              <span className="flat-tb-orbit-label">Orbit</span>
            </button>
          </div>

          {/* CENTER: Pinned & Running Apps */}
          <div
            className="flat-tb-zone flat-tb-center"
            role="group"
            aria-label="Pinned and running apps"
            onScroll={() => setTooltip(null)}
          >
            {apps.map(app => {
              const meta = APPS_DIRECTORY.find(candidate => candidate.id === app.id);
              const Icon = meta?.icon || app.icon;
              const win = windows.find(candidate => candidate.id === app.id);
              const active = Boolean(win && activeWindowId === app.id && !win.isMinimized);
              const name = meta?.label || win?.title || app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  className={`flat-tb-app ${active ? 'is-active' : ''} ${win ? 'is-running' : ''}`}
                  aria-label={`${win ? 'Toggle' : 'Open'} ${name}`}
                  aria-pressed={active}
                  onMouseEnter={event => showTooltip(event, name)}
                  onMouseLeave={() => setTooltip(null)}
                  onFocus={event => showTooltip(event, name)}
                  onBlur={() => setTooltip(null)}
                  onClick={() => {
                    setTooltip(null);
                    playClick();
                    win ? toggleApp(win) : launchDesktopApp(app.id);
                  }}
                >
                  <AppIcon appId={app.id} icon={Icon} size={19} strokeWidth={1.65} />
                  {win && (
                    <span
                      aria-hidden="true"
                      className={`flat-tb-indicator ${active ? 'is-active' : ''}`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* RIGHT: Utilities & Collapse */}
          <div
            ref={utilityRef}
            className="flat-tb-zone flat-tb-right"
            role="toolbar"
            aria-label="Taskbar utilities"
            {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
          >
            {onToggleEditing && (
              <button
                type="button"
                className="flat-tb-util"
                aria-label={editing ? 'Finish customizing desktop' : 'Customize Desktop'}
                title={editing ? 'Finish customizing desktop' : 'Customize Desktop'}
                aria-pressed={editing}
                onMouseEnter={event => showTooltip(event, editing ? 'Done Customizing' : 'Customize Desktop')}
                onMouseLeave={() => setTooltip(null)}
                onFocus={event => showTooltip(event, editing ? 'Done Customizing' : 'Customize Desktop')}
                onBlur={() => setTooltip(null)}
                onClick={() => {
                  setTooltip(null);
                  playClick();
                  onToggleEditing();
                }}
              >
                {editing ? <Check size={16} aria-hidden="true" /> : <SlidersHorizontal size={16} aria-hidden="true" />}
              </button>
            )}

            <button
              type="button"
              className="flat-tb-util"
              aria-label="Show Desktop"
              title="Show Desktop"
              aria-pressed={Boolean(hiddenDesktopWindows.length)}
              onMouseEnter={event => showTooltip(event, 'Show Desktop')}
              onMouseLeave={() => setTooltip(null)}
              onFocus={event => showTooltip(event, 'Show Desktop')}
              onBlur={() => setTooltip(null)}
              onClick={() => {
                setTooltip(null);
                playClick();
                toggleShowDesktop();
              }}
            >
              <PanelsTopLeft size={16} aria-hidden="true" />
            </button>

            <span role="separator" aria-orientation="vertical" className="flat-tb-sep" />

            <button
              type="button"
              className="flat-tb-util"
              aria-label="Hide taskbar"
              title="Hide taskbar"
              onMouseEnter={event => showTooltip(event, 'Hide Taskbar')}
              onMouseLeave={() => setTooltip(null)}
              onFocus={event => showTooltip(event, 'Hide Taskbar')}
              onBlur={() => setTooltip(null)}
              onClick={() => {
                setTooltip(null);
                playClick();
                setManuallyCollapsed(true);
                requestAnimationFrame(() => revealRef.current?.focus());
              }}
            >
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {!collapsed && tooltip &&
        createPortal(
          <div
            className="flat-taskbar-tooltip"
            role="tooltip"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            {tooltip.text}
          </div>,
          document.body,
        )}
    </nav>
  );
}
