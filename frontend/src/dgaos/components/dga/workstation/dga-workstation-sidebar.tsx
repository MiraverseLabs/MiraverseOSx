'use client';

import React, { useMemo, useState } from 'react';
import { Radio, Calendar as CalendarIcon, Clock, PanelRightClose } from 'lucide-react';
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
    return null;
  }

  return (
    <aside
      aria-label="Workstation communications and schedule"
      className="w-[264px] shrink-0 bg-[#14171D] border-l border-white/10 text-[#EEF1F6] flex flex-col overflow-hidden dga-font-ui"
    >
      <div className="h-10 px-3 border-b border-white/10 flex items-center justify-between shrink-0 bg-[#181C24]">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C6BDB0]">
          Station Feed
        </span>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Collapse workstation sidebar"
          title="Collapse sidebar"
          className="p-1.5 rounded-lg text-[#C6CDD9] hover:text-white hover:bg-white/[0.08] cursor-pointer"
        >
          <PanelRightClose className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto dga-scroll p-3 space-y-3">
        {/* 1. Secure Communications */}
        <section className="rounded-xl bg-white/[0.04] border border-white/[0.07] overflow-hidden">
          <div className="px-3 py-2 border-b border-white/[0.06] flex items-center gap-1.5 text-[11px] font-semibold text-[#EEF1F6]">
            <Radio className="w-3.5 h-3.5 text-[#9896BA]" />
            <span>Secure Communications</span>
          </div>

          <div className="p-1.5 grid grid-cols-2 gap-1 bg-black/20 text-[10.5px]">
            <button
              type="button"
              onClick={() => setCommMode('channels')}
              className={`py-1 rounded-lg font-semibold cursor-pointer ${
                commMode === 'channels' ? 'bg-white/[0.13] text-white' : 'text-[#A8B2C1] hover:text-white'
              }`}
            >
              Channels
            </button>
            <button
              type="button"
              onClick={() => setCommMode('dm')}
              className={`py-1 rounded-lg font-semibold cursor-pointer ${
                commMode === 'dm' ? 'bg-white/[0.13] text-white' : 'text-[#A8B2C1] hover:text-white'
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
                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between hover:bg-white/[0.08] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7A9E8E] shrink-0" />
                    <span className="truncate">{ch.label}</span>
                  </span>
                  {ch.unread > 0 && (
                    <span className="px-1.5 rounded-full text-[9.5px] font-mono bg-[#4E626F] text-white">
                      {ch.unread}
                    </span>
                  )}
                </button>
              ))
            ) : communications.length === 0 ? (
              <div className="px-2.5 py-2 text-[11px] text-[#A8B2C1]">No direct messages.</div>
            ) : (
              communications.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenApp('comms')}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] text-left cursor-pointer"
                >
                  <div className="text-[11px] font-semibold truncate text-[#EEF1F6]">{m.sender}</div>
                  <div className="text-[10.5px] truncate text-[#B6C0CE]">{m.subject}</div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* 2. Calendar */}
        <section className="rounded-xl bg-white/[0.04] border border-white/[0.07] overflow-hidden">
          <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11px] font-semibold">
            <span className="flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-[#C6BDB0]" />
              <span>Calendar</span>
            </span>
            <span className="text-[10px] font-mono text-[#C6BDB0]">{monthLabel}</span>
          </div>
          <div className="p-2.5">
            <div className="grid grid-cols-7 gap-1 text-center text-[9.5px] font-mono text-[#A8B2C1] mb-1">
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
                    className={`py-0.5 rounded-md ${
                      isToday
                        ? 'bg-[#4E626F] text-white font-bold'
                        : 'text-[#C6CDD9]'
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
        <section className="rounded-xl bg-white/[0.04] border border-white/[0.07] overflow-hidden">
          <div className="px-3 py-2 border-b border-white/[0.06] flex items-center gap-1.5 text-[11px] font-semibold">
            <Clock className="w-3.5 h-3.5 text-[#C6BDB0]" />
            <span>Today&apos;s Schedule</span>
          </div>
          <div className="p-2 space-y-1.5 text-[11px]">
            {scheduleItems.map((item, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg bg-black/20 flex items-start gap-2"
              >
                <span className="font-mono text-[10px] font-bold text-[#C6BDB0] shrink-0 pt-0.5">
                  {item.time}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[#EEF1F6] leading-snug">{item.title}</div>
                  <div className="text-[10px] text-[#A8B2C1]">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}
