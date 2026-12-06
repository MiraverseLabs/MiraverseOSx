'use client';

import React, { useEffect, useState } from 'react';
import { Shield, Eye, Lock, Layers, ArrowRight, RefreshCw, AlertCircle } from 'lucide-react';
import { fetchDgaOverview, type DgaOverviewResponse } from '@/lib/dga-institutional-client';

interface DgaJointDefenseWorkspaceProps {
  clearanceLevel: number;
  isAdmin: boolean;
  citizenKey?: string;
  onNavigateTab?: (tab: string) => void;
}

export function DgaJointDefenseWorkspace({
  clearanceLevel,
  isAdmin,
  citizenKey,
  onNavigateTab,
}: DgaJointDefenseWorkspaceProps) {
  const [overview, setOverview] = useState<DgaOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDgaOverview({ clearance: clearanceLevel, isAdmin, citizenKey });
      setOverview(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Joint Defense Command backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [clearanceLevel, isAdmin, citizenKey]);

  const shieldUnits = (overview?.subunits ?? []).filter((s) => s.parentDivision === 'Shield');
  const eyesUnits = (overview?.subunits ?? []).filter((s) => s.parentDivision === 'Eyes');
  const blackoutUnit = (overview?.subunits ?? []).find((s) => s.parentDivision === 'Blackout');

  return (
    <div data-dga-theme="operations" className="flex-1 flex flex-col h-full bg-[#202B33] text-[#F4F0E9] overflow-hidden dga-font-ui">
      <div className="h-12 bg-[#192229] border-b border-[#64828F] px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[4px] bg-[#293843] border border-[#64828F] flex items-center justify-center text-[#9CAEA5] shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold tracking-wide truncate text-[#F4F0E9]">
                {overview?.workingNames.jointDefenseCommand?.toUpperCase() || 'JOINT DEFENSE COMMAND'} // DGA STRUCTURE
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#344C5A] text-[#D3CAB9] border border-[#64828F]">
                WORKING NAME
              </span>
            </div>
            <div className="text-[11px] text-[#9CAEA5] truncate">
              Independent peer coordination: Shield Operations • Armed Forces • Eyes Intelligence
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onNavigateTab && (
            <button
              onClick={() => onNavigateTab('armed_forces')}
              className="px-2.5 py-1.5 rounded text-xs font-semibold bg-[#465444] hover:bg-[#556653] border border-[#78846B] text-[#E1DDD1] cursor-pointer flex items-center gap-1"
            >
              <span>Armed Forces</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          <button
            onClick={() => void load()}
            className="p-1.5 rounded border border-[#64828F] bg-[#293843] text-[#D3CAB9] hover:text-[#F4F0E9] cursor-pointer"
            title="Refresh readiness"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs flex items-center gap-2 text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto dga-scroll p-4 max-w-6xl mx-auto w-full space-y-4 text-[#1f1e30]">
        {/* Readiness strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-[#cfcddb] rounded p-3">
            <div className="text-[10px] font-mono uppercase text-[#676582]">Active Service Records</div>
            <div className="text-xl font-bold text-[#1f1e30] mt-0.5">{overview?.counts.activePersonnel ?? 0}</div>
          </div>
          <div className="bg-white border border-[#cfcddb] rounded p-3">
            <div className="text-[10px] font-mono uppercase text-[#676582]">Open Duty Orders</div>
            <div className="text-xl font-bold text-[#1f1e30] mt-0.5">{overview?.counts.openAssignments ?? 0}</div>
          </div>
          <div className="bg-white border border-[#cfcddb] rounded p-3">
            <div className="text-[10px] font-mono uppercase text-[#676582]">Ratified Directives</div>
            <div className="text-xl font-bold text-[#1f1e30] mt-0.5">{overview?.counts.ratifiedDirectives ?? 0}</div>
          </div>
          <div className="bg-white border border-[#cfcddb] rounded p-3">
            <div className="text-[10px] font-mono uppercase text-[#676582]">Blackout Liaison</div>
            <div className="text-sm font-bold mt-1 text-[#4b4372]">
              {overview?.counts.blackoutAccess ? 'AUTHORIZED (L5)' : 'COMPARTMENTALIZED'}
            </div>
          </div>
        </div>

        {/* Peer Charter Notice */}
        <div className="bg-white border border-[#cfcddb] rounded p-3.5 text-xs text-[#3a3852]">
          <strong>Structural Doctrine:</strong> Under the Department of Global Affairs (DGA), <strong>Shield</strong> and the <strong>Armed Forces</strong> coordinate as independent peer pillars under Joint Defense Command — neither is subordinate to the other. <strong>Eyes</strong> provides intelligence and counter-intelligence across both pillars.
        </div>

        {/* Shield & Eyes Pillars */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4b4372]">
              <Shield className="w-4 h-4" />
              <span>DGA Shield — Tactical, Protective & Crisis Subunits</span>
            </div>
            <div className="space-y-2">
              {shieldUnits.map((u) => (
                <div key={u.code} className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{u.code} — {u.name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#cfcddb]">L{u.minClearance}+</span>
                  </div>
                  <div className="text-[11px] text-[#5e5c7a] mt-0.5">{u.mandate}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4b4372]">
              <Eye className="w-4 h-4" />
              <span>DGA Eyes — Intelligence & Counter-Intelligence Subunits</span>
            </div>
            <div className="space-y-2">
              {eyesUnits.map((u) => (
                <div key={u.code} className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{u.code} — {u.name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#cfcddb]">L{u.minClearance}+</span>
                  </div>
                  <div className="text-[11px] text-[#5e5c7a] mt-0.5">{u.mandate}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Armed Forces Peer Pillar */}
        <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-[#4b4372]">
              Armed Forces — Modern-Fantasy Defense Branches
            </div>
            {onNavigateTab && (
              <button
                onClick={() => onNavigateTab('armed_forces')}
                className="text-xs font-semibold text-[#4b4372] hover:underline cursor-pointer"
              >
                Open Enlistment & Duty Orders →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {(overview?.armedForcesBranches ?? []).map((b) => (
              <div key={b.code} className="p-3 rounded bg-[#f8f7fb] border border-[#e0deea] space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold">{b.name}</span>
                  {b.isProposed && (
                    <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-[#edeaf6] text-[#4b4372] border border-[#cfcddb]">
                      PROPOSED
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-[#676582]">{b.domain}</div>
                <div className="text-[11px] text-[#5e5c7a]">{b.description}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Blackout Team — Strictly Clearance Gated */}
        <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1f1e30]">
              <Lock className="w-4 h-4 text-[#4b4372]" />
              <span>Blackout Team — Joint Shield + Eyes Special Operations</span>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1f1e30] text-white">
              TOP SECRET // SAR (L5)
            </span>
          </div>
          {blackoutUnit ? (
            <div className="text-xs text-[#3a3852] space-y-1">
              <p>{blackoutUnit.mandate}</p>
              <p className="text-[11px] text-[#5e5c7a]">
                Authorized L5 view active. Blackout personnel and compartmentalized assignments are visible in the Service Roster and Duty Orders tabs.
              </p>
            </div>
          ) : (
            <div className="text-xs text-[#5e5c7a] bg-[#f8f7fb] border border-[#e0deea] rounded p-3">
              <strong>Access Restricted:</strong> Blackout Team rosters, operational briefings, and joint Shield/Eyes tasking require Clearance Level 5 (Special Access Required) or Command Director authorization.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
