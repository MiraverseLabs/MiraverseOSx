'use client';

import React from 'react';
import { RotateCcw, Sliders, BellOff, Bell, LogOut } from 'lucide-react';
import type { DgaShiftPhase, DgaWorkstationSessionState } from '@/lib/dga-workstation-store';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';

interface DgaSettingsWindowProps {
  session: DgaWorkstationSessionState;
  authority: DGAAuthorityContext;
  onUpdateSession: (updater: (prev: DgaWorkstationSessionState) => DgaWorkstationSessionState) => void;
  onResetLayout: () => void;
  onOpenShiftSummary: () => void;
}

export function DgaSettingsWindow({
  session,
  authority,
  onUpdateSession,
  onResetLayout,
  onOpenShiftSummary,
}: DgaSettingsWindowProps) {
  return (
    <div className="flex-1 overflow-y-auto dga-scroll bg-[#181B20] text-[#DCE1E4] p-5 dga-font-ui">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="border-b border-[#303740] pb-3 flex items-center justify-between">
          <div>
            <h1 className="dga-font-display text-lg font-bold text-[#F4F0E9]">
              Workstation Preferences & Shift Continuity
            </h1>
            <p className="text-[12px] text-[#B4A99A]">
              {authority.roleLabel} · Clearance Level {authority.clearanceLevel}
            </p>
          </div>
          <Sliders className="w-5 h-5 text-[#B4A99A]" />
        </div>

        {/* Layout & Interface Controls */}
        <section className="p-4 rounded-[4px] bg-[#22272F] border border-[#303740] space-y-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B4A99A]">
            Workspace Behavior
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[13px] font-semibold">Window Density</div>
              <div className="text-[11px] text-[#9BA3AC]">Adjust titlebar height and window spacing</div>
            </div>
            <div className="flex rounded-[4px] border border-[#303740] bg-[#181B20] p-0.5 text-[11px]">
              {(['comfortable', 'compact'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSession((s) => ({ ...s, density: mode }))}
                  className={`px-3 py-1 rounded-[3px] capitalize cursor-pointer ${
                    session.density === mode ? 'bg-[#303740] text-[#F4F0E9] font-semibold' : 'text-[#9BA3AC]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[13px] font-semibold">Station Communications & Calendar Sidebar</div>
              <div className="text-[11px] text-[#9BA3AC]">Show or collapse the right-hand station strip</div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSession((s) => ({ ...s, rightRailOpen: !s.rightRailOpen }))}
              className="px-3 py-1.5 rounded-[3px] bg-[#303740] hover:bg-[#3F4854] text-[11.5px] font-semibold cursor-pointer"
            >
              {session.rightRailOpen ? 'Visible' : 'Collapsed'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[13px] font-semibold">Ambient Alert Notifications</div>
              <div className="text-[11px] text-[#9BA3AC]">Mute non-critical toast banners during focused analysis</div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSession((s) => ({ ...s, notificationsMuted: !s.notificationsMuted }))
              }
              className="px-3 py-1.5 rounded-[3px] bg-[#303740] hover:bg-[#3F4854] text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {session.notificationsMuted ? (
                <>
                  <BellOff className="w-3.5 h-3.5 text-[#B4A99A]" />
                  <span>Muted</span>
                </>
              ) : (
                <>
                  <Bell className="w-3.5 h-3.5 text-[#9CAEA5]" />
                  <span>Active</span>
                </>
              )}
            </button>
          </div>

          <div className="pt-2 border-t border-[#303740] flex items-center justify-between">
            <span className="text-[11.5px] text-[#9BA3AC]">
              Restore default workstation window arrangement
            </span>
            <button
              type="button"
              onClick={onResetLayout}
              className="px-3 py-1.5 rounded-[3px] bg-[#181B20] hover:bg-[#303740] border border-[#4E626F] text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Layout</span>
            </button>
          </div>
        </section>

        {/* Shift Continuity & Handover */}
        <section className="p-4 rounded-[4px] bg-[#22272F] border border-[#303740] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B4A99A]">
              Shift Lifecycle & Handover Notes
            </h2>
            <span className="text-[10.5px] font-mono uppercase px-2 py-0.5 rounded bg-[#181B20] border border-[#303740]">
              {session.shiftPhase}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['briefing', 'active', 'handover', 'ended'] as DgaShiftPhase[]).map((phase) => (
              <button
                key={phase}
                type="button"
                onClick={() => onUpdateSession((s) => ({ ...s, shiftPhase: phase }))}
                className={`px-2.5 py-1 rounded-[3px] text-[11px] uppercase font-mono cursor-pointer border ${
                  session.shiftPhase === phase
                    ? 'bg-[#344C5A] border-[#64828F] text-[#F4F0E9] font-bold'
                    : 'bg-[#181B20] border-[#303740] text-[#9BA3AC] hover:text-[#DCE1E4]'
                }`}
              >
                {phase}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#B4A99A] mb-1">
              Shift Handover Notes (Persisted)
            </label>
            <textarea
              rows={3}
              value={session.shiftHandoverNotes}
              onChange={(e) =>
                onUpdateSession((s) => ({ ...s, shiftHandoverNotes: e.target.value }))
              }
              placeholder="Record outstanding case actions, pending TRACE submissions, or dispatch relief notes..."
              className="w-full rounded-[3px] bg-[#181B20] border border-[#303740] p-2.5 text-[12px] text-[#DCE1E4] focus:outline-none focus:border-[#4E626F]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onOpenShiftSummary}
              className="px-3 py-1.5 rounded-[3px] bg-[#543247] hover:bg-[#6A405A] text-[#F4EDE2] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>End Shift & Open Summary</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
