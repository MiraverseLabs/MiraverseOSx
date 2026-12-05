import React, { useEffect, useRef } from 'react';
import {
  Activity,
  BookOpen,
  Cloud,
  CloudFog,
  CloudRain,
  Coins,
  LogOut,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { hasCreatorAccess } from '../../gameplay/localCredentials';
import { weatherForCycle } from '../../gameplay/worldWeather';
import { getCelestialState } from '../../data/meridionWorld';
import { useOSStore } from '../../store/useOSStore';
import { useSystemStore } from '../../store/useSystemStore';
import WorldRealtimeBridge from './WorldRealtimeBridge';
import MAIDock from '../widgets/MAIDock';
import logoIcon from '../../assets/images/logo_icon.png';

interface DesktopTopbarProps {
  now: Date;
  editing: boolean;
  isCasebookOpen: boolean;
  isPhoneOpen: boolean;
  isLauncherOpen: boolean;
  activeMissionCount: number;
  incomingCalls: number;
  onOpenLauncher: () => void;
  onToggleCasebook: () => void;
  onTogglePhone: () => void;
  onLogout: () => void;
}

function WeatherGlyph({ weather }: { weather: string }) {
  const lower = weather.toLowerCase();
  if (lower.includes('rain')) return <CloudRain size={13} aria-hidden="true" />;
  if (lower.includes('haze') || lower.includes('static')) return <CloudFog size={13} aria-hidden="true" />;
  if (lower.includes('drift') || lower.includes('surge')) return <Wind size={13} aria-hidden="true" />;
  if (lower.includes('clear')) return <Sun size={13} aria-hidden="true" />;
  return <Cloud size={13} aria-hidden="true" />;
}

export default function DesktopTopbar({
  now,
  editing,
  isCasebookOpen,
  isPhoneOpen,
  isLauncherOpen,
  activeMissionCount,
  incomingCalls,
  onOpenLauncher,
  onToggleCasebook,
  onTogglePhone,
  onLogout,
}: DesktopTopbarProps) {
  const gameplay = useOSStore(s => s.gameplay);
  const windows = useOSStore(s => s.windows);
  const activeWindowId = useOSStore(s => s.activeWindowId);
  const openAppWorkspace = useOSStore(s => s.openAppWorkspace);
  const { soundEnabled, toggleSound } = useSystemStore();

  const trayRef = useRef<HTMLDivElement>(null);

  // Roving-tabindex fallback for browsers without native `focusgroup` support.
  useEffect(() => {
    const bar = trayRef.current;
    if (!bar || 'focusGroup' in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not([disabled]):not([hidden])')).filter(
        el => !el.closest('.mai-panel'),
      );

    const syncInitial = () => {
      const items = getItems();
      if (!items.length) return;
      const hasZero = items.some(b => b.tabIndex === 0);
      if (!hasZero) {
        items.forEach((b, i) => {
          b.tabIndex = i === 0 ? 0 : -1;
        });
      }
    };
    syncInitial();

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('.mai-panel')) return;
      const items = getItems();
      if (items.includes(target as HTMLButtonElement)) {
        items.forEach(b => {
          b.tabIndex = b === target ? 0 : -1;
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('.mai-panel')) return;
      const items = getItems();
      const idx = items.indexOf(target as HTMLButtonElement);
      if (idx === -1) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIdx: number | null = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + (rtl ? -1 : 1) + items.length) % items.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx + (rtl ? 1 : -1) + items.length) % items.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = items.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        items.forEach((b, i) => {
          b.tabIndex = i === nextIdx ? 0 : -1;
        });
        items[nextIdx].focus();
      }
    };

    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('keydown', onKeyDown);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const player = gameplay?.player || {};
  const playerName: string = player.name || 'Citizen';
  const portrait: string = gameplay?.characterProfile?.portrait || '';
  const maid: string = gameplay?.identity?.maid || gameplay?.identity?.citizenId || '';
  const isAdmin = player.isAdmin === true;
  const creatorOn = hasCreatorAccess(player);
  const credits = typeof player.credits === 'number' ? player.credits : 0;
  const auraHealth = typeof player.auraHealth === 'number' ? Math.max(0, Math.min(100, Math.round(player.auraHealth))) : 100;
  const clearance = player.clearanceLevel ?? 1;

  const cycleCount = gameplay?.timeCycleCount ?? 28;
  const celestial = getCelestialState(cycleCount, gameplay?.realTimeClock ? now : undefined);
  const weather = weatherForCycle(cycleCount);

  const focusedWindow =
    windows.find(w => w.id === activeWindowId && !w.isMinimized) ||
    windows.find(w => !w.isMinimized) ||
    null;

  const contextLabel = editing
    ? 'Editing widgets'
    : focusedWindow
      ? focusedWindow.title
      : 'Aureline Desktop';

  const auraTone = auraHealth >= 70 ? 'good' : auraHealth >= 35 ? 'warn' : 'low';

  return (
    <header className="desktop-menubar hud-topbar" aria-label="Desktop command bar">
      {/* LEFT ZONE: Citizen Identity + Quick Search + Active Window Context */}
      <div className="hud-zone hud-zone-left">
        <button
          type="button"
          className="hud-citizen-pill"
          onClick={() => openAppWorkspace('passport')}
          title={`${playerName}${maid ? ` · ${maid}` : ''} · Clearance L${clearance}${isAdmin ? ' (Root Admin)' : ''} — Open Citizen Hub`}
        >
          <span className="hud-avatar" aria-hidden="true">
            {portrait ? (
              <img src={portrait} alt="" />
            ) : (
              <img src={logoIcon} alt="" className="hud-avatar-logo" />
            )}
          </span>
          <span className="hud-citizen-meta">
            <span className="hud-citizen-name">{playerName}</span>
            <span className="hud-citizen-sub">
              {isAdmin ? 'ADMIN · L5' : `L${clearance}`}
            </span>
          </span>
        </button>

        <button
          type="button"
          className="hud-search-pill"
          aria-expanded={isLauncherOpen}
          aria-label="Quick search and launch apps"
          title="Open App Launcher (Ctrl+Space)"
          onClick={onOpenLauncher}
        >
          <Search size={13} aria-hidden="true" />
          <span className="hud-search-label">Search apps…</span>
          <kbd className="hud-kbd">Ctrl Space</kbd>
        </button>

        <span role="separator" aria-orientation="vertical" className="hud-sep hud-context-sep" />

        <div
          className="hud-context-pill"
          data-editing={editing ? 'true' : undefined}
          title={editing ? 'Widget layout edit mode active' : `Active context: ${contextLabel}`}
        >
          <span className="hud-context-dot" aria-hidden="true" />
          <span className="hud-context-text">{contextLabel}</span>
        </div>
      </div>

      {/* CENTER ZONE: Celestial Clock & Weather Pill */}
      <div className="hud-zone hud-zone-center">
        <button
          type="button"
          className="hud-celestial-hub"
          onClick={() => openAppWorkspace('lore', 'chronology')}
          aria-label="Celestial clock, moons, and weather — Open Chronology"
          title={[
            `Aureline · ${weather}`,
            `Cycle ${celestial.cycle} · ${celestial.monthName} ${celestial.dayOfMonth}${celestial.isFoundingDay ? ' (Founding Day)' : ''}`,
            `Radiance (${celestial.radiance.phaseName}) · Echo (${celestial.echo.phaseName})`,
            celestial.alignment,
            'Click to open Chronology',
          ].join('\n')}
        >
          <time className="hud-clock" dateTime={now.toISOString()}>
            <span className="hud-clock-date">
              {now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </span>
            <span className="hud-clock-time">
              {now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </span>
          </time>

          <span role="separator" aria-orientation="vertical" className="hud-pill-divider" />

          <span className="hud-moons">
            <span className="moon-icon" aria-hidden="true">{celestial.radiance.phaseIcon}</span>
            <span className="moon-icon hud-moon-echo" aria-hidden="true">{celestial.echo.phaseIcon}</span>
            <span className="hud-cycle">C{celestial.cycle}</span>
          </span>

          <span role="separator" aria-orientation="vertical" className="hud-pill-divider hud-weather-divider" />

          <span className="hud-weather">
            <WeatherGlyph weather={weather} />
            <span className="hud-weather-label">{weather}</span>
          </span>
        </button>
      </div>

      {/* RIGHT ZONE: Inline Telemetry + Live Status + System Tray */}
      <div className="hud-zone hud-zone-right">
        <div className="hud-telemetry-group" role="group" aria-label="Citizen telemetry">
          <button
            type="button"
            className="hud-stat-chip hud-stat-credits"
            onClick={() => openAppWorkspace('finance')}
            title={`Credits: ${credits.toLocaleString()} ₢ — Open ORYN Personal Treasury`}
          >
            <Coins size={12} aria-hidden="true" />
            <span className="hud-stat-value">{credits.toLocaleString()}</span>
            <span className="hud-stat-unit" aria-hidden="true">₢</span>
          </button>

          <button
            type="button"
            className="hud-stat-chip hud-stat-aura"
            data-tone={auraTone}
            onClick={() => openAppWorkspace('vitals')}
            title={`Bio-Aura Integrity: ${auraHealth}% — Open VITALS`}
          >
            <Activity size={12} aria-hidden="true" />
            <span className="hud-stat-value">{auraHealth}%</span>
          </button>
        </div>

        <WorldRealtimeBridge />

        {creatorOn && (
          <button
            type="button"
            className="hud-admin-badge"
            title="Open creator tools & credentials settings"
            onClick={() => openAppWorkspace('settings', 'credentials')}
          >
            {isAdmin ? <Shield size={11} aria-hidden="true" /> : <Sparkles size={11} aria-hidden="true" />}
            <span>{isAdmin ? 'Admin' : 'Creator'}</span>
          </button>
        )}

        <span role="separator" aria-orientation="vertical" className="hud-sep" />

        <div
          ref={trayRef}
          className="desktop-system-controls hud-system-tray"
          role="toolbar"
          aria-label="System tray"
          {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
        >
          <MAIDock />
          <button
            type="button"
            className="shell-icon-button hud-tray-btn"
            aria-label="Casebook"
            title="Journal — The Casebook"
            aria-pressed={isCasebookOpen}
            onClick={onToggleCasebook}
          >
            <BookOpen size={15} aria-hidden="true" />
            {activeMissionCount > 0 && <span className="desktop-call-count">{activeMissionCount}</span>}
          </button>
          <button
            type="button"
            className="shell-icon-button hud-tray-btn"
            aria-label="Phone"
            title={incomingCalls ? `${incomingCalls} incoming work call` : 'Phone'}
            aria-pressed={isPhoneOpen}
            onClick={onTogglePhone}
          >
            <Smartphone size={15} aria-hidden="true" />
            {incomingCalls > 0 && <span className="desktop-call-count">{incomingCalls}</span>}
          </button>
          <button
            type="button"
            className="shell-icon-button hud-tray-btn"
            aria-label="Desktop audio"
            title={soundEnabled ? 'Mute desktop audio' : 'Unmute desktop audio'}
            aria-pressed={soundEnabled}
            onClick={toggleSound}
          >
            {soundEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="shell-icon-button hud-tray-btn hud-tray-logout"
            aria-label="Log out"
            title="Log out to boot screen"
            onClick={onLogout}
          >
            <LogOut size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
