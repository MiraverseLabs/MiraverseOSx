'use client';

import React, { useMemo, useState } from 'react';
import {
  FileText,
  AlertTriangle,
  CheckCircle2,
  Check,
  ChevronRight,
  Clock,
  Inbox,
  Layers,
  Shield,
  ArrowUpRight,
  ClipboardList,
} from 'lucide-react';
import type {
  DGACase,
  DgaAlert,
  DGAAgentProfile,
  DGACommunication,
  AgencyActivityItem,
  Task,
} from '@/lib/dga-types';
import {
  getAuthorizedWorkstationApps,
  type DgaShiftPhase,
  type DgaWorkstationAppId,
} from '@/lib/dga-workstation-store';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import { normalizeCaseStatus } from '../../../data/seed/cases';
import { updateDGATask } from '@/lib/dga-store';
import { DgaDepartmentInsignia, DgaSculpturalIcon } from '../dga-icons';
import { DgaTaskDetailModal } from '../work-management/dga-task-detail-modal';

interface DgaBriefingWindowProps {
  handoverNode?:React.ReactNode;
  cases: DGACase[];
  alerts: DgaAlert[];
  profile: DGAAgentProfile;
  authority: DGAAuthorityContext;
  communications: DGACommunication[];
  activityFeed: AgencyActivityItem[];
  shiftPhase: DgaShiftPhase;
  onChangeShiftPhase: (phase: DgaShiftPhase) => void;
  onOpenApp: (appId: DgaWorkstationAppId) => void;
  onSelectCase: (caseId: string) => void;
  onDismissAlert: (alertId: string) => void;
}

type BriefingSection = 'briefing' | 'priorities' | 'tasks' | 'correspondence' | 'platforms';

export function DgaBriefingWindow({
  handoverNode,
  cases,
  alerts,
  profile,
  authority,
  communications,
  activityFeed,
  shiftPhase,
  onChangeShiftPhase,
  onOpenApp,
  onSelectCase,
  onDismissAlert,
}: DgaBriefingWindowProps) {
  const [section, setSection] = useState<BriefingSection>('briefing');
  const [completedTaskIds, setCompletedTaskIds] = useState<Set<string>>(new Set());
  const [inspectingTask, setInspectingTask] = useState<Task | null>(null);

  const activeCases = useMemo(() => cases.filter((c) => normalizeCaseStatus(c.status) === 'ACTIVE'), [cases]);
  const unreadComms = useMemo(() => communications.filter((c) => !c.read), [communications]);
  const authorizedApps = useMemo(
    () => getAuthorizedWorkstationApps(authority).filter((a) => a.id !== 'briefings' && a.id !== 'settings'),
    [authority]
  );

  const allTasks = useMemo(() => {
    const items: Array<{
      id: string;
      caseId: string;
      title: string;
      priority: string;
      completed: boolean;
      phase?: string;
      raw: Task;
    }> = [];
    for (const c of activeCases) {
      for (const t of c.tasks || []) {
        items.push({
          id: t.id,
          caseId: c.id,
          title: t.title,
          priority: t.priority || c.priority,
          completed: completedTaskIds.has(t.id) || t.completed,
          phase: t.phase,
          raw: t,
        });
      }
    }
    return items;
  }, [activeCases, completedTaskIds]);

  const forensicRequests = useMemo(
    () => activeCases.flatMap((c) => (c.forensicRequests || []).map((r) => ({ ...r, caseId: c.id }))),
    [activeCases]
  );

  const handleToggleTask = (caseId: string, taskId: string, currentlyCompleted: boolean) => {
    setCompletedTaskIds((prev) => {
      const next = new Set(prev);
      if (currentlyCompleted) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
    if (caseId && caseId !== 'CORE') {
      void updateDGATask(caseId, taskId, {
        completed: !currentlyCompleted,
        status: !currentlyCompleted ? 'completed' : 'in_progress',
        completedAt: !currentlyCompleted ? new Date().toISOString() : undefined,
      });
    }
  };

  const navItems: Array<{ id: BriefingSection; label: string; badge?: number; icon: React.ReactNode }> = [
    { id: 'briefing', label: 'Shift Briefing', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'priorities', label: 'Priorities', badge: activeCases.length, icon: <AlertTriangle className="w-3.5 h-3.5" /> },
    { id: 'tasks', label: 'Assignments', badge: allTasks.filter((t) => !t.completed).length, icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { id: 'correspondence', label: 'Correspondence', badge: unreadComms.length, icon: <Inbox className="w-3.5 h-3.5" /> },
    { id: 'platforms', label: 'Platforms', badge: authorizedApps.length, icon: <Layers className="w-3.5 h-3.5" /> },
  ];

  const priorityBadgeClass = (priority: string) => {
    if (priority === 'Critical') return 'bg-[#6D2832] text-[#F4F0E9] border-[#8E3B46]';
    if (priority === 'High') return 'bg-[#7A5928] text-[#F4F0E9] border-[#A67C3B]';
    return 'bg-[#30463F] text-[#E9E2D4] border-[#4E6B61]';
  };

  return (
    <div className="dga-briefing-layout flex-1 min-h-0 flex bg-[#181B20] text-[#DCE1E4] dga-font-ui overflow-hidden">
      {/* Left Matte Correspondence Navigation */}
      <nav
        aria-label="Briefing sections"
        className="dga-briefing-navigation w-48 shrink-0 bg-[#1B1F26] border-r border-[#303740] p-2.5 flex flex-col justify-between gap-3"
      >
        <div className="dga-briefing-nav-list space-y-1">
          <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#B4A99A]">
            Desk Folio
          </div>
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full px-2.5 py-2 rounded-[4px] flex items-center justify-between text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#303740] text-[#F4F0E9] font-semibold border border-[#4E626F]'
                    : 'text-[#B4A99A] hover:bg-[#242A33] hover:text-[#DCE1E4] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono bg-[#181B20] text-[#B4A99A] border border-[#303740]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Shift Lifecycle Box */}
        <div className="p-2.5 rounded-[4px] bg-[#222730] border border-[#303740] space-y-2 text-[12px]">
          <div className="flex items-center justify-between text-[#B4A99A]">
            <span className="uppercase tracking-wider text-[10.5px] font-bold">Shift Status</span>
            <span className="font-mono text-[#DCE1E4] uppercase">{shiftPhase}</span>
          </div>
          <div className="grid grid-cols-1 gap-1">
            {shiftPhase === 'briefing' && (
              <button
                type="button"
                onClick={() => onChangeShiftPhase('active')}
                className="w-full py-1.5 px-2 rounded-[3px] bg-[#344C5A] hover:bg-[#415E6F] text-[#F4F0E9] font-semibold text-[11px] cursor-pointer"
              >
                Begin Active Shift
              </button>
            )}
            {shiftPhase === 'active' && (
              <button
                type="button"
                onClick={() => onChangeShiftPhase('handover')}
                className="w-full py-1.5 px-2 rounded-[3px] bg-[#543247] hover:bg-[#6A405A] text-[#F4EDE2] font-semibold text-[11px] cursor-pointer"
              >
                Prepare Handover
              </button>
            )}
            {(shiftPhase === 'handover' || shiftPhase === 'ended') && (
              <button
                type="button"
                onClick={() => onChangeShiftPhase('briefing')}
                className="w-full py-1.5 px-2 rounded-[3px] bg-[#303740] hover:bg-[#3E4752] text-[#DCE1E4] font-semibold text-[11px] cursor-pointer"
              >
                Resume Shift Briefing
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Main Warm Parchment Document Surface */}
      <div className="flex-1 min-w-0 overflow-y-auto dga-scroll bg-[#F4F0E9]">
        <div className="min-h-full w-full max-w-[1200px] mx-auto bg-[#F4F0E9] text-[#181B20] overflow-hidden">
          {/* Official Masthead */}
          <div className="dga-briefing-masthead px-5 md:px-8 py-4 bg-[#EAE3D5] border-b border-[#C9B6A4] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <DgaDepartmentInsignia insignia="DGA" size={34} />
              <div>
                <div className="dga-font-insignia text-[14px] font-bold tracking-[0.14em] text-[#2A241E]">
                  DEPARTMENT OF GLOBAL AFFAIRS
                </div>
                <div className="text-[12px] uppercase tracking-[0.16em] text-[#665B4D] font-semibold">
                  Internal Correspondence · Secure Enclave HQ-04
                </div>
              </div>
            </div>
            <div className="text-right font-mono text-[12px] text-[#4C4338]">
              <div>OPERATOR: <strong className="text-[#181B20]">{profile.name}</strong></div>
              <div>{authority.roleLabel} · CLEARANCE L{authority.clearanceLevel}</div>
            </div>
          </div>

          <div className="p-5 md:p-8 space-y-7 dga-font-records">
            {section === 'briefing' && (
              <>
                {handoverNode}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D9CFBE] pb-4">
                  <div>
                    <h1 className="dga-font-display text-3xl font-bold text-[#181B20] tracking-tight">
                      Shift Briefing
                    </h1>
                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-[13px] text-[#4C4338]">
                      <dt className="font-semibold">From:</dt>
                      <dd>Executive Operations, DGA HQ</dd>
                      <dt className="font-semibold">To:</dt>
                      <dd>{profile.name} ({authority.department})</dd>
                      <dt className="font-semibold">Shift Phase:</dt>
                      <dd className="uppercase font-mono text-[12px] text-[#202B33]">{shiftPhase}</dd>
                    </dl>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenApp('operations')}
                      className="px-3 py-1.5 rounded-[3px] bg-[#202B33] hover:bg-[#344C5A] text-[#F4F0E9] text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Open Operations Table</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    {authority.canAccessTrace && (
                      <button
                        type="button"
                        onClick={() => onOpenApp('trace')}
                        className="px-3 py-1.5 rounded-[3px] bg-[#182B29] hover:bg-[#30463F] text-[#E9E2D4] text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Open TRACE Lab</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Active Alerts */}
                {alerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#6D2832]">
                      Active Advisories ({alerts.length})
                    </div>
                    {alerts.slice(0, 3).map((al) => (
                      <div
                        key={al.id}
                        className="px-3 py-2 rounded-[3px] bg-[#EAE1DA] border border-[#C59B95] flex items-center justify-between gap-3 text-[13px]"
                      >
                        <div>
                          <span className="font-bold text-[#6D2832] mr-2">{al.title}</span>
                          <span className="text-[#3C332C]">{al.message}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDismissAlert(al.id)}
                          className="text-[11px] font-mono text-[#6D2832] hover:underline shrink-0 cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Current Operational Priorities */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#4C4338]">
                      Current Operational Priorities
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('priorities')}
                      className="text-[12px] font-semibold text-[#344C5A] hover:underline cursor-pointer"
                    >
                      View all ({activeCases.length})
                    </button>
                  </div>

                  {activeCases.length === 0 ? (
                    <div className="p-4 rounded-[3px] bg-[#EAE3D5] border border-[#D4C7B2] text-[14px] leading-relaxed text-[#4C4338]">
                      No active dockets assigned for your current clearance level. Open Operations Table or Service Directory to review new intake.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#D9CFBE] border border-[#D4C7B2] rounded-[3px] bg-[#FBF8F3]">
                      {activeCases.slice(0, 4).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onSelectCase(c.id)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-[#EFE9DC] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex items-center gap-3">
                            <span className="font-mono text-[11.5px] font-bold text-[#202B33] shrink-0">
                              {c.id}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[14px] font-bold text-[#181B20] truncate">
                                {c.title}
                              </div>
                              <div className="text-[12.5px] text-[#5D5346] truncate">
                                {c.leadSystem} · {c.incidentLocationText || c.department || 'Inter-Realm'} · {c.tasks.filter((t) => !t.completed).length} open tasks
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-[2px] text-[10px] font-mono font-bold uppercase border shrink-0 ${priorityBadgeClass(
                              c.priority
                            )}`}
                          >
                            {c.priority}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Additional Briefing Items */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div className="p-3.5 rounded-[3px] bg-[#EAE3D5] border border-[#D4C7B2] space-y-2">
                    <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#4C4338]">
                      Additional Items
                    </div>
                    <ul className="space-y-1.5 text-[14px] text-[#2B251E] list-disc pl-4">
                      <li>{unreadComms.length} unread institutional message(s) in Secure Comms</li>
                      <li>{forensicRequests.length} active TRACE examination request(s) across dockets</li>
                      <li>{allTasks.filter((t) => !t.completed).length} pending case assignment(s)</li>
                      <li>{activityFeed.length} logged institutional world event(s)</li>
                    </ul>
                  </div>

                  <div className="p-3.5 rounded-[3px] bg-[#EAE3D5] border border-[#D4C7B2] space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#4C4338]">
                      Duty Continuity Note
                    </div>
                    <p className="text-[14px] text-[#3B332A] leading-relaxed">
                      Work across investigation dossiers, forensic submissions, military personnel orders, and sovereign liaison remains optional per shift and persists automatically across sessions.
                    </p>
                  </div>
                </div>
              </>
            )}

            {section === 'priorities' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#D9CFBE] pb-2">
                  <h2 className="dga-font-display text-lg font-bold">Authorized Case Dockets</h2>
                  <button
                    type="button"
                    onClick={() => onOpenApp('cases')}
                    className="px-2.5 py-1 rounded-[3px] bg-[#251C29] text-[#F4EDE2] text-[11px] font-semibold cursor-pointer"
                  >
                    Open Case Registry
                  </button>
                </div>
                <div className="space-y-2">
                  {cases.map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-[3px] border border-[#D4C7B2] bg-[#FBF8F3] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#543247]">{c.id}</span>
                          <span className="text-[13px] font-bold truncate">{c.title}</span>
                        </div>
                        <div className="text-[11.5px] text-[#5D5346]">
                          Status: {c.status} · Classification: {c.classification} · {c.evidence.length} exhibits
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectCase(c.id)}
                        className="px-2.5 py-1 rounded-[3px] bg-[#303740] text-[#DCE1E4] text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        Open Dossier
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'tasks' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#D9CFBE] pb-2">
                  <h2 className="dga-font-display text-lg font-bold">Personal Work & Assignments</h2>
                  <button
                    type="button"
                    onClick={() => onOpenApp('assignments')}
                    className="px-2.5 py-1 rounded-[3px] bg-[#202B33] text-[#F4F0E9] text-[11px] font-semibold cursor-pointer"
                  >
                    Open Work Management
                  </button>
                </div>
                {allTasks.length === 0 ? (
                  <p className="text-[12.5px] text-[#5D5346]">No active case tasks pending.</p>
                ) : (
                  <div className="divide-y divide-[#D9CFBE] border border-[#D4C7B2] rounded-[3px] bg-[#FBF8F3]">
                    {allTasks.map((t) => (
                      <div key={`${t.caseId}-${t.id}`} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(t.caseId, t.id, t.completed)}
                            aria-label={`Toggle task ${t.title}`}
                            className={`w-4 h-4 rounded-[2px] border flex items-center justify-center shrink-0 cursor-pointer ${
                              t.completed
                                ? 'bg-[#30463F] border-[#30463F] text-white'
                                : 'bg-white border-[#8C7E6D]'
                            }`}
                          >
                            {t.completed && <Check className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectingTask(t.raw)}
                            className={`text-left text-[12.5px] truncate cursor-pointer ${
                              t.completed ? 'line-through text-[#7A6F61]' : 'font-semibold text-[#181B20]'
                            }`}
                          >
                            {t.title}
                          </button>
                        </div>
                        <span className="font-mono text-[10.5px] text-[#5D5346] shrink-0">{t.caseId}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'correspondence' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#D9CFBE] pb-2">
                  <h2 className="dga-font-display text-lg font-bold">Recent Correspondence</h2>
                  <button
                    type="button"
                    onClick={() => onOpenApp('comms')}
                    className="px-2.5 py-1 rounded-[3px] bg-[#202B33] text-[#F4F0E9] text-[11px] font-semibold cursor-pointer"
                  >
                    Open Full Comms
                  </button>
                </div>
                <div className="space-y-2">
                  {communications.slice(0, 8).map((msg) => (
                    <div
                      key={msg.id}
                      className="p-3 rounded-[3px] border border-[#D4C7B2] bg-[#FBF8F3] space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#202B33]">{msg.sender}</span>
                        <span className="font-mono text-[#665B4D]">{msg.timestamp}</span>
                      </div>
                      <div className="text-[12.5px] font-semibold">{msg.subject}</div>
                      <div className="text-[12px] text-[#5D5346] line-clamp-2">{msg.body}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'platforms' && (
              <div className="space-y-3">
                <div className="border-b border-[#D9CFBE] pb-2">
                  <h2 className="dga-font-display text-lg font-bold">Authorized Institutional Applications</h2>
                  <p className="text-[12px] text-[#5D5346]">
                    Applications available to your current role ({authority.roleLabel}) and clearance level (L{authority.clearanceLevel}).
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {authorizedApps.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => onOpenApp(app.id)}
                      className="p-3 rounded-[3px] border border-[#D4C7B2] bg-[#FBF8F3] hover:bg-[#EAE3D5] text-left flex items-start gap-2.5 transition-colors cursor-pointer"
                    >
                      <DgaSculpturalIcon name={app.icon} size={26} />
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-bold text-[#181B20] truncate">{app.label}</div>
                        <div className="text-[11px] text-[#5D5346] line-clamp-2">{app.description}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {inspectingTask && (
        <DgaTaskDetailModal
          task={inspectingTask}
          cases={cases}
          isOpen={Boolean(inspectingTask)}
          onClose={() => setInspectingTask(null)}
          onSelectCase={onSelectCase}
        />
      )}
    </div>
  );
}
