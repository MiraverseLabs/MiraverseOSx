'use client';

import React, { useMemo, useState } from 'react';
import { Radio, Calendar as CalendarIcon, Clock, PanelRightClose, PanelRightOpen } from 'lucide-react';
import type { DGACase, DGACommunication, ScheduledEvent } from '@/lib/dga-types';
import type { DgaWorkstationAppId } from '@/lib/dga-workstation-store';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import { canAccessDgaWorkspace } from '@/lib/dga-permissions';

interface DgaWorkstationSidebarProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  cases: DGACase[];
  communications: DGACommunication[];
  scheduledEvents: ScheduledEvent[];
  authority: DGAAuthorityContext;
  onOpenApp: (appId: DgaWorkstationAppId) => void;
}

export function DgaWorkstationSidebar({
  isOpen,
  onToggleOpen,
  cases,
  communications,
  scheduledEvents,
  authority,
  onOpenApp,
}: DgaWorkstationSidebarProps) {
  const [commMode, setCommMode] = useState<'channels' | 'dm'>('channels');

  const channels = useMemo(() => {
    const list = [
      { id: 'hq', label: 'HQ Command', app: 'comms' as DgaWorkstationAppId, unread: communications.filter((c) => !c.read).length },
      { id: 'soc', label: 'Shield – SOC', app: 'operations' as DgaWorkstationAppId, unread: 0 },
      { id: 'rga', label: 'Eyes – RGA', app: 'intelligence' as DgaWorkstationAppId, unread: 0 },
      { id: 'jdc', label: 'Armed Forces – JDC', app: 'joint_defense' as DgaWorkstationAppId, unread: 0 },
      { id: 'trace', label: 'TRACE Lab', app: 'trace' as DgaWorkstationAppId, unread: 0 },
      { id: 'royal', label: 'Royal Guard Liaison', app: 'royal_liaison' as DgaWorkstationAppId, unread: 0 },
    ];
    return list.filter((ch) => {
      if (ch.app === 'trace') return authority.canAccessTrace;
      if (ch.app === 'comms') return canAccessDgaWorkspace('comms', authority).allowed;
      if (ch.app === 'operations') return canAccessDgaWorkspace('operations', authority).allowed;
      if (ch.app === 'intelligence') return canAccessDgaWorkspace('intelligence', authority).allowed;
      if (ch.app === 'joint_defense') return canAccessDgaWorkspace('joint_defense', authority).allowed;
      if (ch.app === 'royal_liaison') return canAccessDgaWorkspace('royal_liaison', authority).allowed;
      return true;
    });
  }, [authority, communications]);

  const scheduleItems = useMemo(() => {
    const items: Array<{ time: string; title: string; detail: string }> = [
      { time: '09:00', title: 'Shift Handover & Credential Check', detail: 'Enclave HQ-04' },
    ];
    if (cases[0]) {
      items.push({
        time: '13:00',
        title: `Case Review · ${cases[0].id}`,
        detail: cases[0].leadSystem,
      });
    }
    if (scheduledEvents[0]) {
      const evtTitle =
        typeof scheduledEvents[0].payload?.title === 'string'
          ? scheduledEvents[0].payload.title
          : scheduledEvents[0].caseId
          ? `Event · ${scheduledEvents[0].caseId}`
          : scheduledEvents[0].type.replace(/_/g, ' ');
      items.push({
        time: '16:30',
        title: evtTitle,
        detail: scheduledEvents[0].type,
      });
    }
    items.push({ time: '17:00', title: 'JDC Coordination Briefing', detail: 'Operations Table' });
    return items;
  }, [cases, scheduledEvents]);

  const now = new Date();
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayDate = now.getDate();
  const firstDayOffset = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  if (!isOpen) {
    return (
      <aside className="w-9 shrink-0 bg-[#181B20] border-l border-[#303740] flex flex-col items-center py-2.5 gap-3">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Open workstation sidebar"
          title="Open Communications & Schedule sidebar"
          className="p-1.5 rounded-[4px] text-[#B4A99A] hover:text-[#DCE1E4] hover:bg-[#303740] cursor-pointer"
        >
          <PanelRightOpen className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Workstation communications and schedule"
      className="w-[264px] shrink-0 bg-[#181B20] border-l border-[#303740] text-[#DCE1E4] flex flex-col overflow-hidden dga-font-ui"
    >
      <div className="h-9 px-3 border-b border-[#303740] flex items-center justify-between shrink-0 bg-[#1B1F26]">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#B4A99A]">
          Station Feed
        </span>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Collapse workstation sidebar"
          title="Collapse sidebar"
          className="p-1 rounded-[3px] text-[#B4A99A] hover:text-[#DCE1E4] hover:bg-[#303740] cursor-pointer"
        >
          <PanelRightClose className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto dga-scroll p-2.5 space-y-3">
        {/* 1. Secure Communications */}
        <section className="rounded-[4px] bg-[#20252E] border border-[#303740] overflow-hidden">
          <div className="px-2.5 py-2 border-b border-[#303740] flex items-center gap-1.5 text-[11px] font-semibold text-[#DCE1E4]">
            <Radio className="w-3.5 h-3.5 text-[#817F9F]" />
            <span>Secure Communications</span>
          </div>

          <div className="p-1.5 grid grid-cols-2 gap-1 bg-[#181B20] border-b border-[#303740] text-[10.5px]">
            <button
              type="button"
              onClick={() => setCommMode('channels')}
              className={`py-1 rounded-[3px] font-semibold cursor-pointer ${
                commMode === 'channels' ? 'bg-[#303740] text-[#F4F0E9]' : 'text-[#8C96A0] hover:text-[#DCE1E4]'
              }`}
            >
              Channels
            </button>
            <button
              type="button"
              onClick={() => setCommMode('dm')}
              className={`py-1 rounded-[3px] font-semibold cursor-pointer ${
                commMode === 'dm' ? 'bg-[#303740] text-[#F4F0E9]' : 'text-[#8C96A0] hover:text-[#DCE1E4]'
              }`}
            >
              Messages
            </button>
          </div>

          <div className="p-1.5 space-y-0.5 text-[11.5px]">
            {commMode === 'channels' ? (
              channels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenApp(ch.app)}
                  className="w-full px-2 py-1.5 rounded-[3px] flex items-center justify-between hover:bg-[#303740] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#638174] shrink-0" />
                    <span className="truncate">{ch.label}</span>
                  </span>
                  {ch.unread > 0 && (
                    <span className="px-1.5 rounded-[2px] text-[9.5px] font-mono bg-[#4E626F] text-[#F4F0E9]">
                      {ch.unread}
                    </span>
                  )}
                </button>
              ))
            ) : communications.length === 0 ? (
              <div className="px-2 py-2 text-[11px] text-[#8C96A0]">No direct messages.</div>
            ) : (
              communications.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenApp('comms')}
                  className="w-full px-2 py-1.5 rounded-[3px] hover:bg-[#303740] text-left cursor-pointer"
                >
                  <div className="text-[11px] font-semibold truncate text-[#DCE1E4]">{m.sender}</div>
                  <div className="text-[10.5px] truncate text-[#B4A99A]">{m.subject}</div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* 2. Calendar */}
        <section className="rounded-[4px] bg-[#20252E] border border-[#303740] overflow-hidden">
          <div className="px-2.5 py-2 border-b border-[#303740] flex items-center justify-between text-[11px] font-semibold">
            <span className="flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-[#B4A99A]" />
              <span>Calendar</span>
            </span>
            <span className="text-[10px] font-mono text-[#B4A99A]">{monthLabel}</span>
          </div>
          <div className="p-2.5">
            <div className="grid grid-cols-7 gap-1 text-center text-[9.5px] font-mono text-[#8C96A0] mb-1">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-mono">
              {Array.from({ length: firstDayOffset }).map((_, i) => (
                <div key={`pad-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const isToday = day === todayDate;
                return (
                  <div
                    key={day}
                    className={`py-0.5 rounded-[2px] ${
                      isToday
                        ? 'bg-[#4E626F] text-[#F4F0E9] font-bold'
                        : 'text-[#B4A99A]'
                    }`}
                  >
                    {day}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Today's Schedule */}
        <section className="rounded-[4px] bg-[#20252E] border border-[#303740] overflow-hidden">
          <div className="px-2.5 py-2 border-b border-[#303740] flex items-center gap-1.5 text-[11px] font-semibold">
            <Clock className="w-3.5 h-3.5 text-[#B4A99A]" />
            <span>Today&apos;s Schedule</span>
          </div>
          <div className="p-2 space-y-1.5 text-[11px]">
            {scheduleItems.map((item, idx) => (
              <div
                key={idx}
                className="p-2 rounded-[3px] bg-[#181B20] border border-[#303740] flex items-start gap-2"
              >
                <span className="font-mono text-[10px] font-bold text-[#B4A99A] shrink-0 pt-0.5">
                  {item.time}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[#DCE1E4] leading-snug">{item.title}</div>
                  <div className="text-[10px] text-[#8C96A0]">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}
