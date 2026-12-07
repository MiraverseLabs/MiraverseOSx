'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Shield,
  Award,
  ClipboardCheck,
  UserPlus,
  BookOpen,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Sparkles,
  FileText,
  Compass,
} from 'lucide-react';
import { DgaMilitaryBranchHub } from './dga-military-branch-hub';
import {
  fetchDgaOverview,
  enrollPersonnel,
  patchPersonnel,
  createDutyAssignment,
  advanceDutyAssignment,
  type DgaOverviewResponse,
  type CitizenServiceRecord,
  type DutyAssignmentRecord,
} from '@/lib/dga-institutional-client';

interface DgaArmedForcesWorkspaceProps {
  citizenKey: string;
  citizenName: string;
  homeRealm: string;
  clearanceLevel: number;
  isAdmin: boolean;
}

const CONVENTIONAL_QUALS = [
  'Joint Staff Operations',
  'Field Medical & Triage',
  'Crisis Logistics Certification',
  'Signals & Cryptographic Comms',
  'Maritime & Airspace Coordination',
];

const OPTIONAL_ARCANE_QUALS = [
  'Arcane Ward Safety (Optional)',
  'Aetheric Telemetry Relay (Optional)',
  'Restorative Resonance Field Aid (Optional)',
];

export function DgaArmedForcesWorkspace({
  citizenKey,
  citizenName,
  homeRealm,
  clearanceLevel,
  isAdmin,
}: DgaArmedForcesWorkspaceProps) {
  const [tab, setTab] = useState<'service' | 'branches' | 'orders' | 'training' | 'enlist'>('service');
  const [overview, setOverview] = useState<DgaOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Enlistment / commissioning form
  const [selectedBranch, setSelectedBranch] = useState('Land');
  const [entryTrack, setEntryTrack] = useState<'enlisted' | 'officer'>('enlisted');
  const [occupation, setOccupation] = useState('Infantry & Field Tactics');
  const [arcaneIntegration, setArcaneIntegration] = useState<'None' | 'Support' | 'Specialist'>('None');

  // New order form
  const [newOrderTitle, setNewOrderTitle] = useState('');
  const [newOrderCategory, setNewOrderCategory] = useState('routine');
  const [newOrderBriefing, setNewOrderBriefing] = useState('');
  const [reportDrafts, setReportDrafts] = useState<Record<string, string>>({});

  // Selected record for lifecycle actions
  const [selectedRecordId, setSelectedRecordId] = useState<string>('');
  const [transferBranch, setTransferBranch] = useState('Cyber');
  const [knightOrderInput, setKnightOrderInput] = useState('Order of the Silver Vow');
  const [knightRankInput, setKnightRankInput] = useState('Knight-Errant');

  const auth = { clearance: clearanceLevel, isAdmin, citizenKey };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDgaOverview({ clearance: clearanceLevel, isAdmin, citizenKey });
      setOverview(data);
      setSelectedRecordId((prev) => {
        if (prev && data.personnel.some((p) => p.id === prev)) return prev;
        const own = data.personnel.find((p) => p.citizenKey === citizenKey);
        return own?.id ?? data.personnel[0]?.id ?? '';
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to load Armed Forces backend.');
    } finally {
      setLoading(false);
    }
  }, [clearanceLevel, isAdmin, citizenKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 6000);
  };

  const activeRecord: CitizenServiceRecord | undefined =
    overview?.personnel.find((p) => p.id === selectedRecordId) ??
    overview?.personnel.find((p) => p.citizenKey === citizenKey) ??
    overview?.personnel[0];

  const handleEnlist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const rec = await enrollPersonnel(
        {
          citizenKey,
          displayName: citizenName || 'Active Citizen',
          homeRealm: homeRealm || 'Orynvell',
          employerOrgId: 'org_dga',
          division: 'ArmedForces',
          subunit: selectedBranch,
          occupationalField: occupation,
          rank: entryTrack === 'officer' ? 'Officer Cadet' : 'Recruit',
          clearanceLevel: Math.max(1, clearanceLevel),
          arcaneIntegration,
          status: 'active',
        },
        auth
      );
      setSelectedRecordId(rec.id);
      showNotice(`Enrolled ${rec.displayName} into Armed Forces (${rec.subunit}) as ${rec.rank}.`);
      setTab('service');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Enrollment failed.');
    }
  };

  const handlePatch = async (payload: Record<string, unknown>, successMsg: string) => {
    if (!activeRecord) return;
    try {
      await patchPersonnel({ id: activeRecord.id, ...payload }, auth);
      showNotice(successMsg);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Update failed.');
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrderTitle.trim()) return;
    try {
      await createDutyAssignment(
        {
          citizenKey: activeRecord?.citizenKey || citizenKey,
          assigneeName: activeRecord?.displayName || citizenName,
          division: activeRecord?.division || 'ArmedForces',
          subunit: activeRecord?.subunit || selectedBranch,
          title: newOrderTitle.trim(),
          category: newOrderCategory,
          briefing: newOrderBriefing.trim() || 'Execute standard operational readiness checklist and file an after-action report.',
          minClearance: 2,
        },
        auth
      );
      setNewOrderTitle('');
      setNewOrderBriefing('');
      showNotice('Duty order issued and persisted.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to issue order.');
    }
  };

  const handleAdvanceOrder = async (
    order: DutyAssignmentRecord,
    action: 'start' | 'submit' | 'approve' | 'request_revision'
  ) => {
    try {
      await advanceDutyAssignment(
        {
          id: order.id,
          action,
          reportText: action === 'submit' ? reportDrafts[order.id]?.trim() : undefined,
          supervisorNotes: action === 'approve' ? 'Reviewed for readiness compliance.' : action === 'request_revision' ? window.prompt('What must the assignee revise?') || '' : undefined,
          meritAwarded: 25,
        },
        auth
      );
      showNotice(`Duty order "${order.title}" updated (${action}).`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to update duty order.');
    }
  };

  const branches = overview?.armedForcesBranches ?? [];
  const selectedBranchObj = branches.find((b) => b.code === selectedBranch) ?? branches[0];

  return (
    <div data-dga-theme="armed-forces" className="flex-1 flex flex-col h-full bg-[#252C25] text-[#E1DDD1] overflow-hidden dga-font-ui">
      {/* Header */}
      <div className="min-h-12 bg-[#1D231D] border-b border-[#465444] px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/media/dgaos/armed-forces-emblem.png"
            alt="Armed Forces emblem"
            className="w-8 h-8 rounded-[4px] object-cover border border-[#78846B] shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold tracking-wide truncate text-[#E1DDD1]">
                ARMED FORCES COMMAND // SERVICE, BRANCHES &amp; DUTY ORDERS
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#333E32] text-[#B7AE94] border border-[#78846B]">
                INDEPENDENT PILLAR
              </span>
            </div>
            <div className="text-[11px] text-[#B7AE94] truncate">
              Land • Naval • Air • Cyber • Cross-Service Support • Optional Arcane Integration
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#252C25] p-1 rounded border border-[#465444] shrink-0">
          {[
            { id: 'service', label: 'Service Record', icon: FileText },
            { id: 'branches', label: 'Branch Commands & Life', icon: Compass },
            { id: 'orders', label: 'Duty Orders', icon: ClipboardCheck },
            { id: 'training', label: 'Qualifications', icon: BookOpen },
            { id: 'enlist', label: 'Enlist / Commission', icon: UserPlus },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className={`px-2.5 py-1 rounded-[3px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#465444] text-[#E1DDD1] border border-[#B7AE94]'
                    : 'text-[#B7AE94] hover:text-[#E1DDD1]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => void load()}
            className="p-1.5 rounded-[3px] text-[#B7AE94] hover:text-[#E1DDD1] hover:bg-[#333E32] cursor-pointer"
            title="Refresh records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-[#333E32] border-b border-[#78846B] px-4 py-2 text-xs flex items-center gap-2 text-[#E1DDD1]">
          <CheckCircle2 className="w-4 h-4 text-[#B7AE94] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="bg-[#4B252B] border-b border-[#824858] px-4 py-2 text-xs flex items-center gap-2 text-[#F4EDE2]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto dga-scroll p-4 max-w-6xl mx-auto w-full space-y-4 text-[#1f1e30]">
        {tab === 'branches' && (
          <DgaMilitaryBranchHub
            branches={branches}
            enlistedRanks={overview?.enlistedRanks ?? []}
            officerRanks={overview?.officerRanks ?? []}
            currentRank={activeRecord?.rank}
            currentBranch={activeRecord?.subunit}
          />
        )}
        {tab === 'service' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Roster selector */}
            <div className="bg-white border border-[#cfcddb] rounded p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5e5c7a]">
                Authorized Service Roster ({overview?.personnel.length ?? 0})
              </div>
              <div className="space-y-1.5">
                {(overview?.personnel ?? []).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedRecordId(p.id)}
                    className={`w-full text-left p-2.5 rounded border cursor-pointer transition-colors ${
                      activeRecord?.id === p.id
                        ? 'bg-[#edeaf6] border-[#5d5a86]'
                        : 'bg-[#f8f7fb] border-[#e0deea] hover:bg-[#f0eff5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1f1e30] truncate">{p.displayName}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#cfcddb]">
                        {p.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5e5c7a] mt-0.5">
                      {p.division} / {p.subunit} • {p.rank}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Multi-Affiliation Service Record */}
            <div className="lg:col-span-2 space-y-4">
              {activeRecord ? (
                <>
                  <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#e5e3ef]">
                      <div>
                        <h3 className="text-base font-bold text-[#1f1e30]">{activeRecord.displayName}</h3>
                        <div className="text-xs text-[#5e5c7a]">
                          Realm: {activeRecord.homeRealm} • Employer: {activeRecord.employerOrgId} • Clearance L{activeRecord.clearanceLevel}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold px-2 py-1 rounded bg-[#edeaf6] text-[#3a3363] border border-[#cfcddb]">
                          Merit: {activeRecord.meritPoints}
                        </span>
                        <span className="text-xs font-mono px-2 py-1 rounded bg-[#f4f3f9] text-[#4b4372] border border-[#cfcddb]">
                          Arcane: {activeRecord.arcaneIntegration}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                      <div className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                        <div className="text-[10px] uppercase text-[#676582]">Division</div>
                        <div className="font-bold mt-0.5">{activeRecord.division}</div>
                      </div>
                      <div className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                        <div className="text-[10px] uppercase text-[#676582]">Branch / Subunit</div>
                        <div className="font-bold mt-0.5">{activeRecord.subunit}</div>
                      </div>
                      <div className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                        <div className="text-[10px] uppercase text-[#676582]">Rank</div>
                        <div className="font-bold mt-0.5">{activeRecord.rank}</div>
                      </div>
                      <div className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                        <div className="text-[10px] uppercase text-[#676582]">Occupation</div>
                        <div className="font-bold mt-0.5">{activeRecord.occupationalField}</div>
                      </div>
                    </div>

                    {/* Independent Knightly & Educational Affiliations */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="p-3 rounded bg-[#faf9fd] border border-[#dcd9e8]">
                        <div className="text-[11px] font-bold text-[#4b4372] uppercase mb-1">
                          Independent Knightly Standing
                        </div>
                        {activeRecord.knightAffiliation ? (
                          <div className="text-xs space-y-0.5">
                            <div className="font-bold">{activeRecord.knightAffiliation.orderName}</div>
                            <div className="text-[#5e5c7a]">
                              Standing: {activeRecord.knightAffiliation.knightlyRank} • Status: {activeRecord.knightAffiliation.isActive ? 'Active' : 'Inactive'}
                            </div>
                            <div className="text-[11px] text-[#676582]">
                              Preserved independently across military transfers and retirement.
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-[#676582]">
                            No chivalric order recorded. Military rank does not confer or require knighthood.
                          </div>
                        )}
                      </div>

                      <div className="p-3 rounded bg-[#faf9fd] border border-[#dcd9e8]">
                        <div className="text-[11px] font-bold text-[#4b4372] uppercase mb-1">
                          Qualifications & Academic Credentials
                        </div>
                        <div className="flex flex-wrap gap-1 mb-1.5">
                          {activeRecord.qualifications.length > 0 ? (
                            activeRecord.qualifications.map((q) => (
                              <span key={q} className="text-[11px] px-2 py-0.5 rounded bg-white border border-[#cfcddb]">
                                {q}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-[#676582]">No qualifications recorded yet.</span>
                          )}
                        </div>
                        {activeRecord.educationCredentials.length > 0 && (
                          <div className="text-[11px] text-[#4b4372] pt-1 border-t border-[#e5e3ef]">
                            {activeRecord.educationCredentials.join(' • ')}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Career Lifecycle Controls */}
                    <div className="pt-3 border-t border-[#e5e3ef] flex flex-wrap items-center gap-2">
                      <select
                        value={transferBranch}
                        onChange={(e) => setTransferBranch(e.target.value)}
                        className="text-xs bg-white border border-[#cfcddb] rounded px-2 py-1.5"
                      >
                        {branches.map((b) => (
                          <option key={b.code} value={b.code}>
                            Transfer to {b.name}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() =>
                          void handlePatch(
                            { action: 'transfer', division: 'ArmedForces', subunit: transferBranch },
                            `Transferred to ${transferBranch}; independent affiliations preserved.`
                          )
                        }
                        className="px-3 py-1.5 rounded text-xs font-semibold bg-[#edeaf6] hover:bg-[#e1ddf0] text-[#2d2654] border border-[#cfcddb] cursor-pointer"
                      >
                        Transfer Branch
                      </button>
                      <button
                        onClick={() => void handlePatch({ action: 'promote' }, 'Promotion board recorded next rank.')}
                        className="px-3 py-1.5 rounded text-xs font-semibold bg-[#4f4d6d] hover:bg-[#3f3d59] text-white cursor-pointer"
                      >
                        Promote Rank
                      </button>
                      <button
                        onClick={() =>
                          void handlePatch(
                            { action: 'retire' },
                            'Honorable retirement recorded. Knightly standing and credentials preserved.'
                          )
                        }
                        className="px-3 py-1.5 rounded text-xs font-semibold bg-white hover:bg-[#f4f3f9] text-[#5e5c7a] border border-[#cfcddb] cursor-pointer"
                      >
                        Honorably Retire
                      </button>
                    </div>
                  </div>

                  {/* Service History */}
                  <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5e5c7a]">
                      Service History Audit Log
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {[...activeRecord.serviceHistory].reverse().map((h, i) => (
                        <div key={i} className="text-xs p-2 rounded bg-[#f8f7fb] border border-[#e5e3ef] flex justify-between gap-2">
                          <span>
                            <strong className="uppercase text-[10px] font-mono text-[#4b4372] mr-2">[{h.eventType}]</strong>
                            {h.summary}
                          </span>
                          <span className="text-[10px] font-mono text-[#676582] shrink-0">
                            {new Date(h.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="bg-white border border-[#cfcddb] rounded p-6 text-center text-xs text-[#5e5c7a]">
                  No service record selected. Use the <strong>Enlist / Commission</strong> tab to open a military career.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Issue New Order */}
            <form onSubmit={handleCreateOrder} className="bg-white border border-[#cfcddb] rounded p-4 space-y-3 h-fit">
              <div className="text-xs font-bold uppercase tracking-wider text-[#4b4372]">
                Issue Routine / Training Duty Order
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5e5c7a]">Order Title</label>
                <input
                  value={newOrderTitle}
                  onChange={(e) => setNewOrderTitle(e.target.value)}
                  placeholder="e.g. Harbor Logistics Readiness Inspection"
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5e5c7a]">Category</label>
                <select
                  value={newOrderCategory}
                  onChange={(e) => setNewOrderCategory(e.target.value)}
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                >
                  <option value="routine">Routine Duty</option>
                  <option value="training">Training Exercise</option>
                  <option value="inspection">Readiness Inspection</option>
                  <option value="briefing">Diplomatic / Command Briefing</option>
                  <option value="administrative">Administrative Review</option>
                  <option value="liaison">Inter-Realm Liaison</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5e5c7a]">Briefing Instructions</label>
                <textarea
                  value={newOrderBriefing}
                  onChange={(e) => setNewOrderBriefing(e.target.value)}
                  rows={3}
                  placeholder="Objectives, safety standards, and reporting requirements..."
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded text-xs font-bold bg-[#4f4d6d] hover:bg-[#3f3d59] text-white cursor-pointer"
              >
                Issue Duty Order
              </button>
            </form>

            {/* Active Orders Loop */}
            <div className="lg:col-span-2 space-y-3">
              {(overview?.assignments ?? []).map((order) => (
                <div key={order.id} className="bg-white border border-[#cfcddb] rounded p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#1f1e30]">{order.title}</div>
                      <div className="text-[11px] text-[#5e5c7a]">
                        {order.division} / {order.subunit} • Assignee: {order.assigneeName} • Category: {order.category}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-[#edeaf6] text-[#3a3363] border border-[#cfcddb]">
                      {order.status.replace('_', ' ')}
                    </span>
                  </div>

                  <p className="text-xs text-[#3a3852] leading-relaxed">{order.briefing}</p>

                  {order.reportText && (
                    <div className="text-xs p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                      <strong className="text-[#4b4372]">After-Action Report:</strong> {order.reportText}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#e5e3ef] flex flex-wrap items-center gap-2">
                    {(order.status === 'briefed'||order.status==='revision_requested') && (
                      <button
                        onClick={() => void handleAdvanceOrder(order, 'start')}
                        className="px-3 py-1.5 rounded text-xs font-semibold bg-[#4f4d6d] text-white cursor-pointer flex items-center gap-1"
                      >
                        <span>Begin Duty</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {order.status === 'in_progress' && (
                      <div className="flex-1 flex flex-wrap items-center gap-2">
                        <input
                          value={reportDrafts[order.id] ?? ''}
                          onChange={(e) => setReportDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))}
                          placeholder="Enter after-action report summary..."
                          className="flex-1 min-w-[200px] text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                        />
                        <button
                          onClick={() => void handleAdvanceOrder(order, 'submit')}
                          disabled={!reportDrafts[order.id]?.trim()}
                          className="px-3 py-1.5 rounded text-xs font-semibold bg-[#4f4d6d] text-white cursor-pointer"
                        >
                          Submit Report
                        </button>
                      </div>
                    )}
                    {order.status === 'submitted' && citizenKey !== order.citizenKey && (isAdmin || clearanceLevel >= 4) && (
                      <>
                        <button
                          onClick={() => void handleAdvanceOrder(order, 'approve')}
                          className="px-3 py-1.5 rounded text-xs font-semibold bg-emerald-700 text-white cursor-pointer"
                        >
                          Approve & Award Merit (+25)
                        </button>
                        <button
                          onClick={() => void handleAdvanceOrder(order, 'request_revision')}
                          className="px-3 py-1.5 rounded text-xs font-semibold bg-white border border-[#cfcddb] text-[#5e5c7a] cursor-pointer"
                        >
                          Request Revision
                        </button>
                      </>
                    )}
                    {order.status === 'approved' && (
                      <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" /> Completed (+{order.meritAwarded} merit)
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'training' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#4b4372]">
                Conventional Military Qualifications
              </div>
              <p className="text-xs text-[#5e5c7a]">
                Nonmagical citizens can earn every core leadership and operational qualification and hold senior command.
              </p>
              <div className="space-y-1.5">
                {CONVENTIONAL_QUALS.map((q) => (
                  <div key={q} className="flex items-center justify-between p-2 rounded bg-[#f8f7fb] border border-[#e0deea] text-xs">
                    <span>{q}</span>
                    <button
                      onClick={() => void handlePatch({ action: 'grant_qualification', qualification: q }, `Granted qualification: ${q}`)}
                      className="px-2.5 py-1 rounded bg-white border border-[#cfcddb] hover:bg-[#edeaf6] font-semibold text-[11px] cursor-pointer"
                    >
                      Certify
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#4b4372] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Optional Arcane Specialist Certifications
                </div>
                <p className="text-xs text-[#5e5c7a]">
                  Magic is strictly optional and never replaces rank, doctrine, or professional training.
                </p>
                <div className="space-y-1.5">
                  {OPTIONAL_ARCANE_QUALS.map((q) => (
                    <div key={q} className="flex items-center justify-between p-2 rounded bg-[#f8f7fb] border border-[#e0deea] text-xs">
                      <span>{q}</span>
                      <button
                        onClick={() => void handlePatch({ action: 'grant_qualification', qualification: q }, `Granted optional certification: ${q}`)}
                        className="px-2.5 py-1 rounded bg-white border border-[#cfcddb] hover:bg-[#edeaf6] font-semibold text-[11px] cursor-pointer"
                      >
                        Certify
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#4b4372]">
                  Record Independent Knightly Affiliation
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={knightOrderInput}
                    onChange={(e) => setKnightOrderInput(e.target.value)}
                    className="text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2 py-1.5"
                    placeholder="Knight Order Name"
                  />
                  <input
                    value={knightRankInput}
                    onChange={(e) => setKnightRankInput(e.target.value)}
                    className="text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2 py-1.5"
                    placeholder="Knightly Rank"
                  />
                </div>
                <button
                  onClick={() =>
                    void handlePatch(
                      { action: 'set_knight_affiliation', orderName: knightOrderInput, knightlyRank: knightRankInput },
                      `Recorded independent knightly affiliation: ${knightOrderInput}.`
                    )
                  }
                  className="px-3 py-1.5 rounded text-xs font-semibold bg-[#edeaf6] border border-[#cfcddb] text-[#2d2654] cursor-pointer"
                >
                  Link Independent Knightly Order
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'enlist' && (
          <form onSubmit={handleEnlist} className="bg-white border border-[#cfcddb] rounded p-5 space-y-4 max-w-3xl">
            <div>
              <h3 className="text-sm font-bold text-[#1f1e30]">Enlistment & Officer Commissioning Desk</h3>
              <p className="text-xs text-[#5e5c7a] mt-0.5">
                Enroll into a modern-fantasy Armed Forces branch under Joint Defense Command. Existing academic degrees and independent knightly affiliations remain preserved.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5e5c7a]">Service Branch</label>
                <select
                  value={selectedBranch}
                  onChange={(e) => {
                    const code = e.target.value;
                    setSelectedBranch(code);
                    const found = branches.find((b) => b.code === code);
                    if (found?.coreOccupations[0]) setOccupation(found.coreOccupations[0]);
                  }}
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-2"
                >
                  {branches.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name} ({b.domain}){b.isProposed ? ' [Proposed]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5e5c7a]">Entry Track</label>
                <select
                  value={entryTrack}
                  onChange={(e) => setEntryTrack(e.target.value as 'enlisted' | 'officer')}
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-2"
                >
                  <option value="enlisted">Enlisted Service (Recruit → Master Sergeant)</option>
                  <option value="officer">Officer Commissioning (Officer Cadet → Brigadier)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5e5c7a]">Occupational Specialty</label>
                <select
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-2"
                >
                  {(selectedBranchObj?.coreOccupations ?? ['General Operations']).map((occ) => (
                    <option key={occ} value={occ}>{occ}</option>
                  ))}
                  {(selectedBranchObj?.optionalArcaneRoles ?? []).map((occ) => (
                    <option key={occ} value={occ}>{occ}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#5e5c7a]">Arcane Integration (Optional)</label>
                <select
                  value={arcaneIntegration}
                  onChange={(e) => setArcaneIntegration(e.target.value as any)}
                  className="w-full text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-2"
                >
                  <option value="None">None — Conventional Professional Track</option>
                  <option value="Support">Support — Auxiliary Aetheric Tooling</option>
                  <option value="Specialist">Specialist — Dedicated Arcane Integration</option>
                </select>
              </div>
            </div>

            {selectedBranchObj && (
              <div className="p-3 rounded bg-[#f8f7fb] border border-[#e0deea] text-xs text-[#3a3852]">
                <strong>{selectedBranchObj.name}:</strong> {selectedBranchObj.description}
              </div>
            )}

            <button
              type="submit"
              className="px-4 py-2 rounded text-xs font-bold bg-[#4f4d6d] hover:bg-[#3f3d59] text-white cursor-pointer"
            >
              Confirm Enlistment / Commission
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
