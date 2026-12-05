'use client';

import React, { useEffect, useState } from 'react';
import { Crown, Shield, GraduationCap, RefreshCw, BookOpen, AlertCircle } from 'lucide-react';
import { fetchRoyalLiaison, type RoyalLiaisonResponse } from '@/lib/dga-institutional-client';

interface DgaRoyalLiaisonWorkspaceProps {
  clearanceLevel: number;
  isAdmin: boolean;
  citizenKey?: string;
}

export function DgaRoyalLiaisonWorkspace({
  clearanceLevel,
  isAdmin,
  citizenKey,
}: DgaRoyalLiaisonWorkspaceProps) {
  const [data, setData] = useState<RoyalLiaisonResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRoyalLiaison({ clearance: clearanceLevel, isAdmin, citizenKey });
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Royal & Chivalric Liaison backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [clearanceLevel, isAdmin, citizenKey]);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f0eff5] text-[#1f1e30] overflow-hidden font-sans">
      <div className="h-12 bg-white border-b border-[#cfcddb] px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[4px] bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 shrink-0">
            <Crown className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold tracking-wide truncate">
                ROYAL GUARD & CHIVALRIC LIAISON // FEDERATED 8-REALM DIRECTORY
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#edeaf6] text-[#4b4372] border border-[#cfcddb]">
                LIAISON DESK
              </span>
            </div>
            <div className="text-[11px] text-[#5e5c7a] truncate">
              {data?.royalGuardCouncilLabel || 'Royal Guard Council'} • {data?.chivalricCouncilLabel || 'Council of Chivalric Orders'} • Regent Hall Valiant College
            </div>
          </div>
        </div>

        <button
          onClick={() => void load()}
          className="p-1.5 rounded border border-[#cfcddb] bg-white text-[#5e5c7a] hover:text-[#1f1e30] cursor-pointer"
          title="Refresh directory"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs flex items-center gap-2 text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 max-w-6xl mx-auto w-full space-y-4">
        <div className="bg-white border border-[#cfcddb] rounded p-3.5 text-xs text-[#3a3852]">
          <strong>Federated Sovereignty Principle:</strong>{' '}
          {data?.federatedModelSummary ||
            'Each of the eight realms maintains an independent sovereign Royal Guard. Shared standards are coordinated voluntarily without subordinating realm guards to DGA.'}
        </div>

        {/* 8-Realm Royal Guard Directory */}
        <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4b4372]">
            <Shield className="w-4 h-4" />
            <span>Federated Eight-Realm Royal Guards</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(data?.realmGuards ?? []).map((rg) => (
              <div key={rg.realmCode} className="p-3 rounded bg-[#f8f7fb] border border-[#e0deea] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#1f1e30]">{rg.guardName}</div>
                    <div className="text-[11px] text-[#5e5c7a]">{rg.realmName} ({rg.realmCode}) • {rg.liaisonPosture}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded bg-white border border-[#e5e3ef]">
                    <div className="font-bold text-[#4b4372] mb-0.5">Realm-Retained</div>
                    <ul className="list-disc pl-3.5 text-[#5e5c7a] space-y-0.5">
                      {rg.realmRetainedDuties.map((d) => <li key={d}>{d}</li>)}
                    </ul>
                  </div>
                  <div className="p-2 rounded bg-white border border-[#e5e3ef]">
                    <div className="font-bold text-[#4b4372] mb-0.5">Shared Liaison</div>
                    <ul className="list-disc pl-3.5 text-[#5e5c7a] space-y-0.5">
                      {rg.sharedCoordinationStandards.map((s) => <li key={s}>{s}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Knight Orders & Regent Hall Valiant College */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4b4372]">
              <BookOpen className="w-4 h-4" />
              <span>Recognized Chivalric Knight Orders</span>
            </div>
            <p className="text-[11px] text-[#5e5c7a]">
              Knightly standing is independent of DGA military rank, Royal Guard employment, and magical ability.
            </p>
            <div className="space-y-2">
              {(data?.knightOrders ?? []).map((ko) => (
                <div key={ko.orderId} className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{ko.name}</span>
                    {ko.isWorkingName && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#edeaf6] text-[#4b4372] border border-[#cfcddb]">
                        WORKING NAME
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#4b4372]">{ko.tradition}</div>
                  <div className="text-[11px] text-[#5e5c7a]">{ko.publicMandate}</div>
                  <div className="text-[10px] font-mono text-[#676582]">{ko.regentHallPathway}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4b4372]">
                <GraduationCap className="w-4 h-4" />
                <span>Regent Hall University — {data?.regentHallCollege.name || 'Valiant College of Chivalry'}</span>
              </div>
              <p className="text-[11px] text-[#5e5c7a]">
                Canonical academic pathways aligned with MiraverseOSx enrollment records (`rhu-valiant`).
              </p>
              <div className="space-y-2">
                {(data?.regentHallCollege.schools ?? []).map((sc) => (
                  <div key={sc.pathId} className="p-2.5 rounded bg-[#f8f7fb] border border-[#e0deea]">
                    <div className="text-xs font-bold">{sc.school}</div>
                    <div className="text-[11px] text-[#5e5c7a] mt-0.5">
                      Credentials: {sc.degrees.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#4b4372]">
                Active Liaison & Chivalric Personnel ({data?.liaisonPersonnel.length ?? 0})
              </div>
              {(data?.liaisonPersonnel ?? []).map((p) => (
                <div key={p.id} className="p-2 rounded bg-[#f8f7fb] border border-[#e0deea] text-xs">
                  <div className="font-bold">{p.displayName}</div>
                  <div className="text-[11px] text-[#5e5c7a]">
                    {p.division} / {p.subunit} • {p.rank}
                    {p.knightAffiliation ? ` • ${p.knightAffiliation.orderName} (${p.knightAffiliation.knightlyRank})` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
