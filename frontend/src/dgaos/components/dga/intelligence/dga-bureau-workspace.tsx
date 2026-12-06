'use client';

import React, { useMemo, useState } from 'react';
import {
  FolderLock,
  Search,
  Plus,
  Users,
  Clock,
  Beaker,
  MessageSquare,
  Network,
  ShieldAlert,
  Scale,
  BookOpen,
  CheckSquare,
  FileCheck2,
  History,
  Lock,
  Archive,
  Eye,
  ArrowUpRight,
  Check,
  Edit3,
  FileText,
} from 'lucide-react';
import type { DGACase, DGAState, FindingKind, Task } from '@/lib/dga-types';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import { operationsOf } from '@/lib/operations';
import { buildInvestigationReview } from '@/lib/investigation-review';
import { canCloseCase } from '@/lib/dga-case-engine';
import {
  addDGACaseNote,
  addDGACaseTimelineEvent,
  recordInvestigativeFinding,
  submitCaseFinalReport,
  toggleDGATask,
} from '@/lib/dga-store';
import { DgaDepartmentInsignia } from '../dga-icons';
import { DgaCaseCreationWizard } from '../dga-case-creation-wizard';
import { DgaCaseRegistry } from '../dga-case-registry';
import { DgaTaskDetailModal } from '../work-management/dga-task-detail-modal';
import { DgaIntelligenceHub } from './dga-intelligence-hub';
import { DgaInvestigationHub } from '../investigation/dga-investigation-hub';
import { DgaRelationshipBoard } from './dga-relationship-board';

export type BureauTopTab = 'dossiers' | 'intelligence' | 'evidence' | 'legal' | 'classified';

type DossierSection =
  | 'overview'
  | 'people'
  | 'chronology'
  | 'evidence'
  | 'trace'
  | 'interviews'
  | 'board'
  | 'assessments'
  | 'legal'
  | 'notebook'
  | 'assignments'
  | 'final_report'
  | 'revisions';

type CaseFilterKey = 'ALL' | 'ACTIVE' | 'PRIORITY' | 'CONNECTED' | 'REVIEW' | 'CLOSED';

interface DgaBureauWorkspaceProps {
  dgaState: DGAState;
  cases: DGACase[];
  authority: DGAAuthorityContext;
  selectedCaseId: string | null;
  initialBureauTab?: BureauTopTab;
  onSelectCase: (caseId: string) => void;
  onOpenTraceWithCase?: (traceCaseId: string) => void;
  onNavigateTab?: (tab: string) => void;
  onOpenCaseNotebook?: () => void;
}

export function DgaBureauWorkspace({
  dgaState,
  cases,
  authority,
  selectedCaseId,
  initialBureauTab = 'dossiers',
  onSelectCase,
  onOpenTraceWithCase,
  onNavigateTab,
  onOpenCaseNotebook,
}: DgaBureauWorkspaceProps) {
  const [topTab, setTopTab] = useState<BureauTopTab>(initialBureauTab);
  const [dossierMode, setDossierMode] = useState<'archival' | 'editor'>('archival');
  const [dossierSection, setDossierSection] = useState<DossierSection>('overview');
  const [filter, setFilter] = useState<CaseFilterKey>('ACTIVE');
  const [query, setQuery] = useState('');
  const [wizardOpen, setWizardOpen] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    selectedCaseId ? [selectedCaseId] : cases[0]?.id ? [cases[0].id] : []
  );
  const [inspectingTask, setInspectingTask] = useState<Task | null>(null);

  // Inline dossier forms
  const [timelineDesc, setTimelineDesc] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [findingKind, setFindingKind] = useState<FindingKind>('Investigator Observation');
  const [findingText, setFindingText] = useState('');
  const [findingRefs, setFindingRefs] = useState<string[]>([]);
  const [finalSummary, setFinalSummary] = useState('');
  const [finalDetermination, setFinalDetermination] = useState<'CLOSED' | 'REFERRED'>('CLOSED');
  const [feedback, setFeedback] = useState<string | null>(null);

  const ops = useMemo(() => operationsOf(dgaState), [dgaState]);

  const activeCase = useMemo(
    () =>
      cases.find((c) => c.id === selectedCaseId) ||
      cases.find((c) => c.status === 'Active') ||
      cases[0] ||
      null,
    [cases, selectedCaseId]
  );

  const handleChooseCase = (id: string) => {
    onSelectCase(id);
    setRecentIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 5));
    setFeedback(null);
  };

  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases.filter((c) => {
      if (q && !`${c.id} ${c.title} ${c.leadSystem} ${c.summary}`.toLowerCase().includes(q)) {
        return false;
      }
      switch (filter) {
        case 'ACTIVE':
          return c.status === 'Active';
        case 'PRIORITY':
          return c.priority === 'Critical' || c.priority === 'High';
        case 'CONNECTED':
          return Boolean(c.linkedTraceCaseId || (c.crossLinks && c.crossLinks.length > 0) || c.forensicRequests.length > 0);
        case 'REVIEW':
          return c.status === 'Under Review' || c.status === 'Awaiting Acceptance';
        case 'CLOSED':
          return c.status === 'Closed' || c.status === 'CLOSED';
        default:
          return true;
      }
    });
  }, [cases, filter, query]);

  const caseCounts = useMemo(
    () => ({
      ALL: cases.length,
      ACTIVE: cases.filter((c) => c.status === 'Active').length,
      PRIORITY: cases.filter((c) => c.priority === 'Critical' || c.priority === 'High').length,
      CONNECTED: cases.filter((c) => Boolean(c.linkedTraceCaseId || (c.crossLinks && c.crossLinks.length > 0) || c.forensicRequests.length > 0)).length,
      REVIEW: cases.filter((c) => c.status === 'Under Review' || c.status === 'Awaiting Acceptance').length,
      CLOSED: cases.filter((c) => c.status === 'Closed' || c.status === 'CLOSED').length,
    }),
    [cases]
  );

  const caseInterviews = useMemo(
    () => (activeCase ? ops.interviews.filter((i) => i.caseId === activeCase.id) : []),
    [ops.interviews, activeCase]
  );

  const caseWarrants = useMemo(
    () => (activeCase ? ops.warrants.filter((w) => w.caseId === activeCase.id) : []),
    [ops.warrants, activeCase]
  );

  const caseProceedings = useMemo(
    () => (activeCase ? ops.proceedings.filter((p) => p.caseId === activeCase.id) : []),
    [ops.proceedings, activeCase]
  );

  const caseInmates = useMemo(
    () => (activeCase ? ops.inmates.filter((m) => m.caseId === activeCase.id) : []),
    [ops.inmates, activeCase]
  );

  const reviewSummary = useMemo(() => {
    if (!activeCase) return null;
    return buildInvestigationReview({
      exhibits: [
        ...(activeCase.evidence || []).map((e) => ({ id: e.id, title: e.title, kind: e.category })),
        ...(activeCase.documents || []).map((d) => ({ id: d.id, title: d.title, kind: d.sourceSystem || d.classification })),
      ],
      findings: (activeCase.findings || []).map((f) => ({
        id: f.id,
        text: f.statement,
        supportingRecordIds: f.supportingRecordIds,
        createdAt: f.recordedAt,
      })),
      assertions: caseInterviews.map((iv) => ({
        assertionId: iv.id,
        propositionId: `statement:${iv.personId}`,
        label: `Recorded statement (${iv.personId})`,
        polarity: 'affirm',
        statement: iv.transcript,
        provenanceRecordId: iv.id,
        actorId: iv.personId,
        recordedAt: iv.recordedAt,
      })),
      timeline: (activeCase.timeline || []).map((t) => ({
        id: t.id,
        timestamp: t.timestamp,
        label: t.type,
        detail: t.description,
      })),
      externalAuthorizedIds: [
        ...caseInterviews.map((i) => i.id),
        ...ops.records.filter((r) => r.caseId === activeCase.id).map((r) => r.id),
      ],
    });
  }, [activeCase, caseInterviews, ops.records]);

  const classifiedDockets = useMemo(() => {
    if (authority.clearanceLevel < 4) return [];
    return cases.filter(
      (c) =>
        c.classification === 'TOP SECRET // NOFORN' ||
        c.classification === 'TOP SECRET // SPECIAL ACCESS REQUIRED'
    );
  }, [cases, authority.clearanceLevel]);

  const dossierNav: Array<{ id: DossierSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Case Overview', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'people', label: 'People & Roles', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'chronology', label: 'Chronology', icon: <Clock className="w-3.5 h-3.5" /> },
    { id: 'evidence', label: 'Evidence Register', icon: <FolderLock className="w-3.5 h-3.5" /> },
    { id: 'trace', label: 'TRACE Reports', icon: <Beaker className="w-3.5 h-3.5" /> },
    { id: 'interviews', label: 'Interviews & Statements', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'board', label: 'Relationship Board', icon: <Network className="w-3.5 h-3.5" /> },
    { id: 'assessments', label: 'Intelligence Assessments', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
    { id: 'legal', label: 'Legal Proceedings', icon: <Scale className="w-3.5 h-3.5" /> },
    { id: 'notebook', label: 'Investigative Notebook', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'assignments', label: 'Assignments', icon: <CheckSquare className="w-3.5 h-3.5" /> },
    { id: 'final_report', label: 'Final Report', icon: <FileCheck2 className="w-3.5 h-3.5" /> },
    { id: 'revisions', label: 'Revision History', icon: <History className="w-3.5 h-3.5" /> },
  ];

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 5000);
  };

  return (
    <div
      data-dga-theme="intelligence"
      className="flex-1 min-h-0 flex flex-col bg-[#251C29] text-[#F4EDE2] dga-font-ui overflow-hidden"
    >
      {/* Royal Modernism Bureau Sub-Header */}
      <div className="bg-[#1D1521] border-b border-[#543247] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <DgaDepartmentInsignia insignia="Eyes" size={26} />
          <div className="min-w-0">
            <div className="dga-font-insignia text-[12px] font-bold tracking-[0.12em] text-[#F4EDE2] truncate">
              INTELLIGENCE BUREAU
            </div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-[#C9B6A4] truncate">
              Investigation · Analysis · Records · Liaison
            </div>
          </div>
        </div>

        {/* Sub-workspace Navigation */}
        <nav aria-label="Intelligence Bureau views" className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'dossiers', label: 'Case Dossiers', icon: FolderLock },
              { id: 'intelligence', label: 'Intelligence Desk', icon: Eye },
              { id: 'evidence', label: 'Evidence Archive', icon: Archive },
              { id: 'legal', label: 'Records & Legal', icon: Scale },
              { id: 'classified', label: 'Classified Archives', icon: Lock },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = topTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTopTab(tab.id)}
                className={`px-2.5 py-1.5 rounded-[3px] text-[11.5px] font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#543247] border-[#AC8C58] text-[#F4EDE2]'
                    : 'bg-[#2B1F30] border-[#422B3D] text-[#C9B6A4] hover:text-[#F4EDE2] hover:bg-[#362535]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Search + NEW CASE + TRACE Quick Action */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#C9B6A4]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cases, persons, records..."
              className="w-48 lg:w-56 bg-[#2B1F30] border border-[#543247] rounded-[3px] pl-8 pr-2.5 py-1 text-[11.5px] text-[#F4EDE2] placeholder-[#9D898E] focus:outline-none focus:border-[#AC8C58]"
            />
          </div>

          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="px-2.5 py-1.5 rounded-[3px] bg-[#543247] hover:bg-[#6A405A] border border-[#AC8C58] text-[#F4EDE2] text-[11px] font-bold tracking-wider flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>NEW CASE</span>
          </button>

          {authority.canAccessTrace && onOpenTraceWithCase && (
            <button
              type="button"
              onClick={() =>
                onOpenTraceWithCase(activeCase?.linkedTraceCaseId || activeCase?.id || '')
              }
              className="px-2.5 py-1.5 rounded-[3px] bg-[#182B29] hover:bg-[#30463F] border border-[#638174] text-[#E9E2D4] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Beaker className="w-3.5 h-3.5" />
              <span>TRACE</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div role="status" className="bg-[#362535] border-b border-[#AC8C58] px-4 py-1.5 text-xs text-[#F4EDE2]">
          {feedback}
        </div>
      )}

      {/* TAB 1: CASE DOSSIERS */}
      {topTab === 'dossiers' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Mode Bar: Archival Dossier vs Full Case Editor */}
          <div className="px-3 py-1.5 bg-[#2B1F30] border-b border-[#543247] flex items-center justify-between text-[11px] shrink-0">
            <div className="text-[#C9B6A4]">
              {activeCase ? (
                <span>
                  Active Docket: <strong className="font-mono text-[#AC8C58]">{activeCase.id}</strong> —{' '}
                  {activeCase.title}
                </span>
              ) : (
                <span>No case docket selected</span>
              )}
            </div>
            <div className="flex items-center gap-1 bg-[#1D1521] p-0.5 rounded-[3px] border border-[#543247]">
              <button
                type="button"
                onClick={() => setDossierMode('archival')}
                className={`px-2.5 py-1 rounded-[2px] font-semibold cursor-pointer ${
                  dossierMode === 'archival'
                    ? 'bg-[#543247] text-[#F4EDE2]'
                    : 'text-[#C9B6A4] hover:text-[#F4EDE2]'
                }`}
              >
                Archival Dossier
              </button>
              <button
                type="button"
                onClick={() => setDossierMode('editor')}
                className={`px-2.5 py-1 rounded-[2px] font-semibold flex items-center gap-1 cursor-pointer ${
                  dossierMode === 'editor'
                    ? 'bg-[#543247] text-[#F4EDE2]'
                    : 'text-[#C9B6A4] hover:text-[#F4EDE2]'
                }`}
              >
                <Edit3 className="w-3 h-3" />
                <span>Full Case Editor</span>
              </button>
            </div>
          </div>

          {dossierMode === 'editor' ? (
            <div className="flex-1 min-h-0 overflow-hidden bg-[#ebe9f3] text-[#0f0d1a]">
              <DgaCaseRegistry
                cases={cases}
                selectedCaseId={selectedCaseId}
                onSelectCase={handleChooseCase}
                onOpenTraceWithCase={onOpenTraceWithCase}
                onNavigateTab={onNavigateTab}
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex overflow-hidden">
              {/* LEFT SIDEBAR: CASE REGISTRY */}
              <aside className="w-60 shrink-0 bg-[#211826] border-r border-[#543247] flex flex-col overflow-hidden">
                <div className="p-2.5 border-b border-[#3E2A3C] space-y-1">
                  <div className="px-1.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#AC8C58]">
                    Case Registry
                  </div>
                  {(
                    [
                      ['ALL', 'All Cases', caseCounts.ALL],
                      ['ACTIVE', 'Active', caseCounts.ACTIVE],
                      ['PRIORITY', 'Priority', caseCounts.PRIORITY],
                      ['CONNECTED', 'Connected', caseCounts.CONNECTED],
                      ['REVIEW', 'Under Review', caseCounts.REVIEW],
                      ['CLOSED', 'Closed', caseCounts.CLOSED],
                    ] as const
                  ).map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`w-full px-2.5 py-1.5 rounded-[3px] flex items-center justify-between text-[11.5px] cursor-pointer ${
                        filter === key
                          ? 'bg-[#543247] text-[#F4EDE2] font-semibold'
                          : 'text-[#C9B6A4] hover:bg-[#2F2135] hover:text-[#F4EDE2]'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-mono text-[10.5px] opacity-85">{count}</span>
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto dga-scroll p-2.5 space-y-4">
                  <div className="space-y-1">
                    <div className="px-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#AC8C58]">
                      My Cases
                    </div>
                    {filteredCases.length === 0 ? (
                      <div className="px-2 py-3 text-[11px] text-[#9D898E]">No matching dockets.</div>
                    ) : (
                      filteredCases.map((c) => {
                        const isSelected = activeCase?.id === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleChooseCase(c.id)}
                            className={`w-full px-2.5 py-2 rounded-[3px] text-left border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#543247] border-[#AC8C58] text-[#F4EDE2]'
                                : 'bg-[#291E2E] border-transparent hover:border-[#543247] text-[#C9B6A4] hover:text-[#F4EDE2]'
                            }`}
                          >
                            <div className="font-mono text-[11px] font-bold">{c.id}</div>
                            <div className="text-[11px] truncate opacity-90">{c.title}</div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {recentIds.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9D898E]">
                        Recently Accessed
                      </div>
                      {recentIds.map((id) => {
                        const item = cases.find((c) => c.id === id);
                        if (!item) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleChooseCase(id)}
                            className="w-full px-2 py-1 rounded-[3px] text-left font-mono text-[10.5px] text-[#C9B6A4] hover:bg-[#2F2135] truncate cursor-pointer"
                          >
                            {item.id}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </aside>

              {/* CENTER: ARCHIVAL PARCHMENT CASE DOSSIER */}
              <div className="flex-1 min-w-0 overflow-y-auto dga-scroll bg-[#251C29] p-4">
                {!activeCase ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-[#C9B6A4] p-8">
                    <FolderLock className="w-10 h-10 mb-3 text-[#AC8C58]" />
                    <div className="text-sm font-bold text-[#F4EDE2]">No Authorized Cases Available</div>
                    <p className="text-xs mt-1 max-w-md">
                      Create a new case or review intake in Operations Table.
                    </p>
                  </div>
                ) : (
                  <div className="max-w-4xl mx-auto bg-[#F4EDE2] text-[#251C29] border border-[#AC8C58] rounded-[4px] shadow-[0_16px_38px_rgba(0,0,0,0.48)] overflow-hidden">
                    {/* Dossier Header Banner */}
                    <div className="px-5 py-4 bg-[#EAE0D0] border-b border-[#C9B6A4] flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="p-2 rounded-[3px] bg-[#543247] border border-[#AC8C58] shrink-0">
                          <DgaDepartmentInsignia insignia="Eyes" size={30} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono text-xl font-bold text-[#251C29] tracking-tight">
                            {activeCase.id}
                          </div>
                          <h1 className="dga-font-history text-lg font-bold text-[#543247] leading-snug">
                            {activeCase.title}
                          </h1>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5D4B52] font-mono">
                            <span>Lead: {activeCase.leadSystem}</span>
                            <span>·</span>
                            <span>Status: {activeCase.status}</span>
                            {activeCase.linkedTraceCaseId && (
                              <>
                                <span>·</span>
                                <span>TRACE: {activeCase.linkedTraceCaseId}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right space-y-1 shrink-0">
                        <span className="inline-block px-2.5 py-0.5 rounded-[2px] border-2 border-[#824858] text-[#824858] font-mono text-[10.5px] font-bold uppercase tracking-wider">
                          {activeCase.classification}
                        </span>
                        <div className="text-[10.5px] font-mono text-[#5D4B52]">
                          CLEARANCE CL-{authority.clearanceLevel}
                        </div>
                      </div>
                    </div>

                    {/* Inner Dossier Split: 13-Section Rail + Active Section Body */}
                    <div className="flex flex-col md:flex-row min-h-[520px]">
                      <nav
                        aria-label="Case dossier sections"
                        className="w-full md:w-52 shrink-0 bg-[#ECE2D3] border-b md:border-b-0 md:border-r border-[#C9B6A4] p-2 space-y-0.5"
                      >
                        {dossierNav.map((sec) => {
                          const active = dossierSection === sec.id;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => setDossierSection(sec.id)}
                              className={`w-full px-2.5 py-2 rounded-[3px] flex items-center gap-2 text-left text-[11.5px] transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#543247] text-[#F4EDE2] font-semibold'
                                  : 'text-[#3F3139] hover:bg-[#DFD2C0]'
                              }`}
                            >
                              {sec.icon}
                              <span className="truncate">{sec.label}</span>
                            </button>
                          );
                        })}
                      </nav>

                      <div className="flex-1 min-w-0 p-5 space-y-5 dga-font-records">
                        {dossierSection === 'overview' && (
                          <>
                            <div className="space-y-1.5">
                              <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#543247]">
                                Executive Case Summary
                              </div>
                              <p className="text-[13px] leading-relaxed text-[#251C29]">
                                {activeCase.summary}
                              </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="p-3 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4] space-y-1.5">
                                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#543247]">
                                  Current Status &amp; Priority
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-[2px] bg-[#30463F] text-[#E9E2D4] text-[11px] font-semibold">
                                    {activeCase.status}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-[2px] bg-[#824858] text-[#F4EDE2] text-[11px] font-bold">
                                    {activeCase.priority}
                                  </span>
                                </div>
                              </div>

                              <div className="p-3 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4] space-y-1">
                                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#543247]">
                                  Objectives ({activeCase.objectives.filter((o) => o.completed).length}/{activeCase.objectives.length})
                                </div>
                                <ul className="space-y-1 text-[12px] list-disc pl-4">
                                  {activeCase.objectives.slice(0, 4).map((obj) => (
                                    <li key={obj.id} className={obj.completed ? 'line-through opacity-65' : ''}>
                                      {obj.description}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#543247]">
                                Case Links
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11.5px]">
                                <button
                                  type="button"
                                  onClick={() => setDossierSection('board')}
                                  className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] hover:border-[#543247] text-left cursor-pointer"
                                >
                                  <div className="font-mono text-base font-bold text-[#543247]">
                                    {(activeCase.crossLinks || []).length}
                                  </div>
                                  <div className="text-[#5D4B52]">Connected Cases</div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDossierSection('trace')}
                                  className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] hover:border-[#543247] text-left cursor-pointer"
                                >
                                  <div className="font-mono text-base font-bold text-[#543247]">
                                    {activeCase.forensicRequests.length}
                                  </div>
                                  <div className="text-[#5D4B52]">TRACE Requests</div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDossierSection('legal')}
                                  className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] hover:border-[#543247] text-left cursor-pointer"
                                >
                                  <div className="font-mono text-base font-bold text-[#543247]">
                                    {caseWarrants.length + caseProceedings.length}
                                  </div>
                                  <div className="text-[#5D4B52]">Legal Actions</div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDossierSection('people')}
                                  className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] hover:border-[#543247] text-left cursor-pointer"
                                >
                                  <div className="font-mono text-base font-bold text-[#543247]">
                                    {activeCase.people.length}
                                  </div>
                                  <div className="text-[#5D4B52]">Linked Persons</div>
                                </button>
                              </div>
                            </div>
                          </>
                        )}

                        {dossierSection === 'people' && (
                          <div className="space-y-3">
                            <div className="text-[11px] text-[#5D4B52] bg-[#ECE2D3] p-2.5 rounded-[3px] border border-[#C9B6A4]">
                              Case-local roles remain isolated to <strong>{activeCase.id}</strong> and never overwrite persistent citizen identities.
                            </div>
                            {activeCase.people.length === 0 ? (
                              <p className="text-xs text-[#5D4B52]">No people linked to this docket yet.</p>
                            ) : (
                              <div className="space-y-2">
                                {activeCase.people.map((p) => (
                                  <div key={p.personId} className="p-3 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] flex items-center justify-between gap-3">
                                    <div>
                                      <div className="font-bold text-[13px]">{p.name}</div>
                                      <div className="text-[11.5px] text-[#5D4B52]">
                                        {p.affiliation} · Threat: {p.threatLevel} · {p.status}
                                      </div>
                                      {p.notes && <div className="text-[11px] text-[#3F3139] mt-1">{p.notes}</div>}
                                    </div>
                                    <span className="px-2 py-0.5 rounded-[2px] bg-[#543247] text-[#F4EDE2] text-[10.5px] font-semibold shrink-0">
                                      {p.role}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {dossierSection === 'chronology' && (
                          <div className="space-y-3">
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (!timelineDesc.trim()) return;
                                await addDGACaseTimelineEvent(activeCase.id, {
                                  timestamp: new Date().toISOString(),
                                  type: 'NOTE_ADDED',
                                  actor: dgaState.profile.name,
                                  description: timelineDesc.trim(),
                                });
                                setTimelineDesc('');
                                notify('Chronology entry recorded.');
                              }}
                              className="flex gap-2"
                            >
                              <input
                                type="text"
                                value={timelineDesc}
                                onChange={(e) => setTimelineDesc(e.target.value)}
                                placeholder="Record established chronology event..."
                                className="flex-1 rounded-[3px] bg-white border border-[#C9B6A4] px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1.5 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-semibold cursor-pointer"
                              >
                                Add Event
                              </button>
                            </form>
                            <div className="space-y-2">
                              {(activeCase.timeline || []).map((ev) => (
                                <div key={ev.id} className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] text-xs">
                                  <div className="flex items-center justify-between font-mono text-[10.5px] text-[#5D4B52]">
                                    <span>{ev.type} · {ev.actor}</span>
                                    <span>{ev.timestamp}</span>
                                  </div>
                                  <div className="mt-1 text-[#251C29]">{ev.description}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {dossierSection === 'evidence' && (
                          <div className="space-y-2.5">
                            {activeCase.evidence.length === 0 ? (
                              <p className="text-xs text-[#5D4B52]">No exhibits logged yet.</p>
                            ) : (
                              activeCase.evidence.map((ev) => (
                                <div key={ev.id} className="p-3 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-[13px]">{ev.title}</span>
                                    <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-[#ECE2D3] border border-[#C9B6A4]">
                                      {ev.id} · {ev.custodyStatus}
                                    </span>
                                  </div>
                                  <div className="text-[11.5px] text-[#5D4B52]">
                                    {ev.category} · Recovered: {ev.locationFound} ({ev.dateRecovered})
                                  </div>
                                  <div className="text-[12px] text-[#251C29]">{ev.description}</div>
                                </div>
                              ))
                            )}
                          </div>
                        )}

                        {dossierSection === 'trace' && (
                          <div className="space-y-3">
                            {activeCase.forensicRequests.length === 0 ? (
                              <p className="text-xs text-[#5D4B52]">No TRACE examination requests submitted for this case.</p>
                            ) : (
                              activeCase.forensicRequests.map((req) => (
                                <div key={req.id} className="p-3 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-xs">
                                      {(req.targetModules || []).join(', ') || 'Forensics'} ({req.id})
                                    </span>
                                    <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#30463F] text-[#E9E2D4]">
                                      {req.status}
                                    </span>
                                  </div>
                                  <div className="text-[11.5px] text-[#5D4B52]">
                                    Exhibits: {req.evidenceIds.join(', ') || 'None'} · Requested: {req.dateRequested}
                                  </div>
                                  {req.resultSummary && (
                                    <div className="p-2 rounded bg-[#ECE2D3] text-xs">{req.resultSummary}</div>
                                  )}
                                </div>
                              ))
                            )}
                            {authority.canAccessTrace && onOpenTraceWithCase && (
                              <button
                                type="button"
                                onClick={() => onOpenTraceWithCase(activeCase.linkedTraceCaseId || activeCase.id)}
                                className="px-3 py-1.5 rounded-[3px] bg-[#182B29] text-[#E9E2D4] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Beaker className="w-3.5 h-3.5" />
                                <span>Open Linked Docket in TRACE Lab</span>
                              </button>
                            )}
                          </div>
                        )}

                        {dossierSection === 'interviews' && (
                          <div className="space-y-3">
                            <div className="p-2.5 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4] text-[11.5px] text-[#3F3139]">
                              Case-aware dialogue records are stored as statements grounded in permitted canonical fact IDs. Generated dialogue prose never automatically becomes canonical evidence.
                            </div>
                            {caseInterviews.length === 0 ? (
                              <p className="text-xs text-[#5D4B52]">No interviews recorded for this docket yet.</p>
                            ) : (
                              caseInterviews.map((iv) => (
                                <div key={iv.id} className="p-3 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] space-y-1 text-xs">
                                  <div className="flex items-center justify-between font-mono text-[10.5px] text-[#5D4B52]">
                                    <span>Subject: {iv.personId}</span>
                                    <span>{iv.recordedAt}</span>
                                  </div>
                                  <div className="text-[#251C29] whitespace-pre-wrap">{iv.transcript}</div>
                                </div>
                              ))
                            )}
                            {onNavigateTab && (
                              <button
                                type="button"
                                onClick={() => onNavigateTab('operations')}
                                className="px-3 py-1.5 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-semibold cursor-pointer"
                              >
                                Conduct Interview in Operations Table
                              </button>
                            )}
                          </div>
                        )}

                        {dossierSection === 'board' && (
                          <DgaRelationshipBoard docket={activeCase} interviews={caseInterviews} />
                        )}

                        {dossierSection === 'assessments' && (
                          <div className="space-y-4">
                            {reviewSummary && (
                              <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                                <div className="p-2.5 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4]">
                                  <div className="font-mono text-base font-bold text-[#30463F]">
                                    {reviewSummary.linkedRecordIds.length}
                                  </div>
                                  <div className="text-[11px] text-[#5D4B52]">Cited Exhibits</div>
                                </div>
                                <div className="p-2.5 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4]">
                                  <div className="font-mono text-base font-bold text-[#824858]">
                                    {reviewSummary.conflictCount}
                                  </div>
                                  <div className="text-[11px] text-[#5D4B52]">Conflicted Assertions</div>
                                </div>
                                <div className="p-2.5 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4]">
                                  <div className="font-mono text-base font-bold text-[#543247]">
                                    {reviewSummary.unknownCount}
                                  </div>
                                  <div className="text-[11px] text-[#5D4B52]">Unknown Propositions</div>
                                </div>
                              </div>
                            )}

                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (!findingText.trim()) return;
                                await recordInvestigativeFinding(activeCase.id, {
                                  kind: findingKind,
                                  statement: findingText.trim(),
                                  supportingRecordIds: findingRefs,
                                });
                                setFindingText('');
                                setFindingRefs([]);
                                notify('Investigative assessment recorded.');
                              }}
                              className="p-3 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4] space-y-2 text-xs"
                            >
                              <div className="font-bold text-[#543247]">Record Intelligence / Investigative Assessment</div>
                              <select
                                value={findingKind}
                                onChange={(e) => setFindingKind(e.target.value as FindingKind)}
                                className="rounded-[3px] bg-white border border-[#C9B6A4] px-2 py-1 text-xs"
                              >
                                <option value="Investigator Observation">Investigator Observation</option>
                                <option value="Documentary Information">Documentary Information</option>
                                <option value="Laboratory Finding">Laboratory Finding</option>
                                <option value="Inference or Hypothesis">Inference or Hypothesis</option>
                                <option value="Verified Fact">Verified Fact</option>
                                <option value="Disputed Information">Disputed Information</option>
                              </select>
                              <textarea
                                rows={2}
                                value={findingText}
                                onChange={(e) => setFindingText(e.target.value)}
                                placeholder="Document analytical finding grounded in case records..."
                                className="w-full rounded-[3px] bg-white border border-[#C9B6A4] p-2 text-xs"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1.5 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-semibold cursor-pointer"
                              >
                                Save Assessment
                              </button>
                            </form>

                            <div className="space-y-2">
                              {(activeCase.findings || []).map((f) => (
                                <div key={f.id} className="p-3 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] text-xs">
                                  <div className="flex items-center justify-between font-mono text-[10.5px] text-[#543247]">
                                    <span>{f.kind} · {f.recordedBy}</span>
                                    <span>{f.recordedAt}</span>
                                  </div>
                                  <div className="mt-1">{f.statement}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {dossierSection === 'legal' && (
                          <div className="space-y-3 text-xs">
                            <div className="p-2.5 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4] text-[#3F3139]">
                              Warrants, hearings, verdicts, sentences, and inmate admissions remain independent legal actions under Meridion&apos;s penal code.
                            </div>
                            <div>
                              <div className="font-bold text-[#543247] mb-1">Warrants ({caseWarrants.length})</div>
                              {caseWarrants.map((w) => (
                                <div key={w.id} className="p-2.5 mb-1.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] flex justify-between">
                                  <span>{w.id} · {w.scope}</span>
                                  <span className="font-mono uppercase font-bold text-[#543247]">{w.status}</span>
                                </div>
                              ))}
                            </div>
                            <div>
                              <div className="font-bold text-[#543247] mb-1">Proceedings ({caseProceedings.length})</div>
                              {caseProceedings.map((p) => (
                                <div key={p.id} className="p-2.5 mb-1.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] flex justify-between">
                                  <span>{p.id} · {p.offenses.map((o) => o.title).join(', ')}</span>
                                  <span className="font-mono uppercase font-bold text-[#543247]">{p.status}</span>
                                </div>
                              ))}
                            </div>
                            <div>
                              <div className="font-bold text-[#543247] mb-1">Inmate Custody Records ({caseInmates.length})</div>
                              {caseInmates.map((m) => (
                                <div key={m.id} className="p-2.5 mb-1.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] flex justify-between">
                                  <span>{m.id} · {m.facility}</span>
                                  <span className="font-mono uppercase font-bold">{m.status}</span>
                                </div>
                              ))}
                            </div>
                            {onNavigateTab && (
                              <button
                                type="button"
                                onClick={() => onNavigateTab('records')}
                                className="px-3 py-1.5 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-semibold cursor-pointer"
                              >
                                Manage in Records &amp; Legal
                              </button>
                            )}
                          </div>
                        )}

                        {dossierSection === 'notebook' && (
                          <div className="space-y-3">
                            {onOpenCaseNotebook && (
                              <button
                                type="button"
                                onClick={onOpenCaseNotebook}
                                className="px-3 py-1.5 rounded-[3px] bg-[#251C29] text-[#F4EDE2] text-xs font-semibold cursor-pointer"
                              >
                                Open Broad Street Case Notebook
                              </button>
                            )}
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (!noteInput.trim()) return;
                                await addDGACaseNote(activeCase.id, noteInput.trim());
                                setNoteInput('');
                                notify('Investigative note saved.');
                              }}
                              className="flex gap-2"
                            >
                              <input
                                type="text"
                                value={noteInput}
                                onChange={(e) => setNoteInput(e.target.value)}
                                placeholder="Add private working note..."
                                className="flex-1 rounded-[3px] bg-white border border-[#C9B6A4] px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1.5 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-semibold cursor-pointer"
                              >
                                Save Note
                              </button>
                            </form>
                            <div className="space-y-2">
                              {(activeCase.notes || []).map((n) => (
                                <div key={n.id} className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] text-xs">
                                  <div className="font-mono text-[10px] text-[#5D4B52]">{n.agentName} · {n.timestamp}</div>
                                  <div className="mt-1">{n.content}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {dossierSection === 'assignments' && (
                          <div className="space-y-2">
                            {activeCase.tasks.map((t) => (
                              <div key={t.id} className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => void toggleDGATask(activeCase.id, t.id)}
                                    className={`w-4 h-4 rounded-[2px] border flex items-center justify-center cursor-pointer ${
                                      t.completed ? 'bg-[#30463F] border-[#30463F] text-white' : 'bg-white border-[#824858]'
                                    }`}
                                  >
                                    {t.completed && <Check className="w-3 h-3" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setInspectingTask(t)}
                                    className={`text-left truncate cursor-pointer ${t.completed ? 'line-through opacity-60' : 'font-semibold'}`}
                                  >
                                    {t.title}
                                  </button>
                                </div>
                                <span className="font-mono text-[10.5px] text-[#5D4B52] shrink-0">{t.phase}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {dossierSection === 'final_report' && (
                          <div className="space-y-3 text-xs">
                            {(() => {
                              const check = canCloseCase(activeCase);
                              return (
                                <div className={`p-3 rounded-[3px] border ${check.allowed ? 'bg-[#E3ECE6] border-[#638174]' : 'bg-[#EFE0DF] border-[#824858]'}`}>
                                  {check.allowed ? 'Case fulfills readiness checks for formal disposition.' : check.reason}
                                </div>
                              );
                            })()}
                            <select
                              value={finalDetermination}
                              onChange={(e) => setFinalDetermination(e.target.value as 'CLOSED' | 'REFERRED')}
                              className="rounded-[3px] bg-white border border-[#C9B6A4] px-2.5 py-1.5 text-xs"
                            >
                              <option value="CLOSED">Close Docket</option>
                              <option value="REFERRED">Refer for Prosecution / External Action</option>
                            </select>
                            <textarea
                              rows={4}
                              value={finalSummary}
                              onChange={(e) => setFinalSummary(e.target.value)}
                              placeholder="Enter authorized final disposition summary..."
                              className="w-full rounded-[3px] bg-white border border-[#C9B6A4] p-2.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!finalSummary.trim()) return;
                                await submitCaseFinalReport(activeCase.id, finalSummary.trim(), finalDetermination);
                                notify('Final report submitted.');
                              }}
                              className="px-3.5 py-1.5 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-bold cursor-pointer"
                            >
                              Submit Final Report
                            </button>
                          </div>
                        )}

                        {dossierSection === 'revisions' && (
                          <div className="space-y-2 text-xs">
                            <div className="p-2.5 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4]">
                              Primary Investigator: <strong>{activeCase.primaryInvestigator || 'Unassigned'}</strong> · Signed: {activeCase.signedAt || 'Pending'}
                            </div>
                            {(activeCase.incidentRevisions || []).map((rev) => (
                              <div key={rev.id} className="p-2.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4]">
                                <div className="font-mono text-[10.5px] text-[#5D4B52]">{rev.actor} · {rev.timestamp}</div>
                                <div className="mt-1">{rev.newValue}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT SIDEBAR: INVESTIGATION BOARD PREVIEW + KEY INFO */}
              {activeCase && (
                <aside className="hidden xl:flex w-72 shrink-0 bg-[#211826] border-l border-[#543247] p-3 flex-col gap-3 overflow-y-auto dga-scroll">
                  <DgaRelationshipBoard
                    docket={activeCase}
                    interviews={caseInterviews}
                    compact
                    onExpand={() => setDossierSection('board')}
                  />

                  <div className="bg-[#F4EDE2] text-[#251C29] border border-[#AC8C58] rounded-[4px] overflow-hidden">
                    <div className="px-3 py-2 bg-[#EAE0D0] border-b border-[#C9B6A4] text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#543247]">
                      Key Information
                    </div>
                    <div className="divide-y divide-[#D9CBB8] text-[11.5px]">
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#5D4B52]">Primary Subject(s)</span>
                        <span className="font-semibold">{activeCase.people.length} identified</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#5D4B52]">Evidence Items</span>
                        <span className="font-semibold">{activeCase.evidence.length}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#5D4B52]">TRACE Requests</span>
                        <span className="font-semibold">{activeCase.forensicRequests.length}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#5D4B52]">Legal Actions</span>
                        <span className="font-semibold">{caseWarrants.length + caseProceedings.length}</span>
                      </div>
                      <div className="px-3 py-2 flex justify-between gap-2">
                        <span className="text-[#5D4B52]">Lead Division</span>
                        <span className="font-semibold">{activeCase.leadSystem}</span>
                      </div>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTELLIGENCE DESK */}
      {topTab === 'intelligence' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <DgaIntelligenceHub onOpenCase={handleChooseCase} onNavigateTab={onNavigateTab} />
        </div>
      )}

      {/* TAB 3: EVIDENCE ARCHIVE */}
      {topTab === 'evidence' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <DgaInvestigationHub
            onOpenCase={handleChooseCase}
            onLaunchTrace={onOpenTraceWithCase ? () => onOpenTraceWithCase(activeCase?.id || '') : undefined}
          />
        </div>
      )}

      {/* TAB 4: RECORDS & LEGAL */}
      {topTab === 'legal' && (
        <div className="flex-1 overflow-y-auto dga-scroll p-6">
          <div className="max-w-4xl mx-auto bg-[#F4EDE2] text-[#251C29] border border-[#AC8C58] rounded-[4px] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#C9B6A4] pb-3">
              <div>
                <h2 className="dga-font-history text-lg font-bold text-[#543247]">
                  Records &amp; Legal Proceedings Overview
                </h2>
                <p className="text-xs text-[#5D4B52]">
                  Authorized warrants ({ops.warrants.length}), proceedings ({ops.proceedings.length}), and inmate records ({ops.inmates.length}) across accessible dockets.
                </p>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('records')}
                  className="px-3 py-1.5 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Open Full Records &amp; Legal</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4]">
                <div className="font-bold text-[#543247]">Citizens Registered</div>
                <div className="font-mono text-xl font-bold mt-1">{ops.citizens.length}</div>
              </div>
              <div className="p-3 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4]">
                <div className="font-bold text-[#543247]">Active Warrants</div>
                <div className="font-mono text-xl font-bold mt-1">{ops.warrants.length}</div>
              </div>
              <div className="p-3 rounded-[3px] bg-[#ECE2D3] border border-[#C9B6A4]">
                <div className="font-bold text-[#543247]">Judicial Proceedings</div>
                <div className="font-mono text-xl font-bold mt-1">{ops.proceedings.length}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CLASSIFIED ARCHIVES */}
      {topTab === 'classified' && (
        <div className="flex-1 overflow-y-auto dga-scroll p-6">
          <div className="max-w-4xl mx-auto space-y-4">
            {authority.clearanceLevel < 4 ? (
              <div className="p-6 rounded-[4px] bg-[#362535] border border-[#824858] text-[#F4EDE2] space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm text-[#AC8C58]">
                  <Lock className="w-4 h-4" />
                  <span>Clearance Level 4+ Required for Classified Archives</span>
                </div>
                <p className="text-xs text-[#C9B6A4]">
                  Secret, Top Secret, and compartmentalized Blackout records are strictly excluded below Clearance Level 4 (current: L{authority.clearanceLevel}).
                </p>
              </div>
            ) : (
              <div className="bg-[#F4EDE2] text-[#251C29] border border-[#AC8C58] rounded-[4px] p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#C9B6A4] pb-2">
                  <div className="font-bold text-sm text-[#543247]">
                    Classified &amp; Compartmentalized Archives ({classifiedDockets.length})
                  </div>
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#251C29] text-[#AC8C58]">
                    {authority.clearanceLevel >= 5 ? 'BLACKOUT ACCESS AUTHORIZED' : 'LEVEL 4 ENCLAVE'}
                  </span>
                </div>
                {classifiedDockets.length === 0 ? (
                  <p className="text-xs text-[#5D4B52]">No Top Secret dockets currently held in archive.</p>
                ) : (
                  classifiedDockets.map((c) => (
                    <div key={c.id} className="p-3 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] flex items-center justify-between">
                      <div>
                        <div className="font-mono text-xs font-bold text-[#543247]">{c.id} · {c.classification}</div>
                        <div className="text-xs font-semibold">{c.title}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleChooseCase(c.id);
                          setTopTab('dossiers');
                        }}
                        className="px-2.5 py-1 rounded-[3px] bg-[#543247] text-[#F4EDE2] text-xs font-semibold cursor-pointer"
                      >
                        Open Dossier
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Existing Case Creation Wizard (Preserves "NEW CASE" -> #incident-narrative -> Create Case File) */}
      <DgaCaseCreationWizard
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCaseCreated={(newId) => {
          handleChooseCase(newId);
          setTopTab('dossiers');
        }}
      />

      {inspectingTask && (
        <DgaTaskDetailModal
          task={inspectingTask}
          cases={cases}
          isOpen={Boolean(inspectingTask)}
          onClose={() => setInspectingTask(null)}
          onSelectCase={handleChooseCase}
        />
      )}
    </div>
  );
}
