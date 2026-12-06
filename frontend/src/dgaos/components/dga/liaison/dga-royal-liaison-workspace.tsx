'use client';

import React, { useEffect, useState } from 'react';
import { Crown, Shield, GraduationCap, RefreshCw, BookOpen, AlertCircle } from 'lucide-react';
import { fetchRoyalLiaison, type RoyalLiaisonResponse } from '@/lib/dga-institutional-client';
import { DgaDepartmentInsignia } from '../dga-icons';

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
    <div data-dga-theme="executive" className="flex-1 flex flex-col h-full bg-[#191927] text-[#F1EEE8] overflow-hidden dga-font-ui">
      <div className="min-h-12 bg-[#141420] border-b border-[#82769F] px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <DgaDepartmentInsignia insignia="RoyalGuard" size={26} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="dga-font-insignia text-[12.5px] font-bold tracking-wide truncate text-[#F1EEE8]">
                ROYAL GUARD &amp; CHIVALRIC LIAISON // FEDERATED 8-REALM DIRECTORY
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#343044] text-[#D1BFA2] border border-[#82769F]">
                VOLUNTARY LIAISON
              </span>
            </div>
            <div className="text-[11px] text-[#C2B6D7] truncate">
              {data?.royalGuardCouncilLabel || 'Royal Guard Council'} • {data?.chivalricCouncilLabel || 'Council of Chivalric Orders'} • Regent Hall Valiant College
            </div>
          </div>
        </div>

        <button
          onClick={() => void load()}
          className="p-1.5 rounded border border-[#82769F] bg-[#252336] text-[#D1BFA2] hover:text-[#F1EEE8] cursor-pointer"
          title="Refresh directory"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="bg-[#4B252B] border-b border-[#824858] px-4 py-2 text-xs flex items-center gap-2 text-[#F4EDE2]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto dga-scroll p-4 max-w-6xl mx-auto w-full space-y-4 text-[#1f1e30]">
        <div className="bg-[#F1EEE8] border border-[#D1BFA2] rounded p-3.5 text-xs text-[#252336]">
          <strong>Federated Sovereignty Principle:</strong>{' '}
          {data?.federatedModelSummary ||
            'Each of the eight realms maintains an independent sovereign Royal Guard. Shared standards are coordinated voluntarily without subordinating realm guards to DGA.'}
        </div>

        {/* Federated Coordination Architecture Diagram (Dashed Liaison Lines, Never Command) */}
        <div className="bg-[#252336] border border-[#82769F] rounded p-4 text-[#F1EEE8] space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-[#D1BFA2]">
            <span>FEDERATED COORDINATION TOPOLOGY</span>
            <span>DASHED = VOLUNTARY LIAISON (NO COMMAND AUTHORITY)</span>
          </div>
          <svg viewBox="0 0 760 120" className="w-full h-28" role="img" aria-label="Federated Royal Guard and Chivalric Coordination Diagram">
            <rect x="20" y="18" width="180" height="42" rx="4" fill="#191927" stroke="#D1BFA2" />
            <text x="110" y="43" textAnchor="middle" fill="#F1EEE8" fontSize="11" fontWeight="700">Eight Sovereign Royal Guards</text>

            <rect x="290" y="18" width="180" height="42" rx="4" fill="#343044" stroke="#C2B6D7" />
            <text x="380" y="43" textAnchor="middle" fill="#F1EEE8" fontSize="11" fontWeight="700">Royal Guard Council</text>

            <rect x="560" y="18" width="180" height="42" rx="4" fill="#202B33" stroke="#9CAEA5" />
            <text x="650" y="43" textAnchor="middle" fill="#F4F0E9" fontSize="11" fontWeight="700">DGA Shield (PSD Liaison)</text>

            <rect x="155" y="76" width="200" height="34" rx="4" fill="#251C29" stroke="#AC8C58" />
            <text x="255" y="97" textAnchor="middle" fill="#F4EDE2" fontSize="10.5" fontWeight="600">Recognized Knight Orders</text>

            <rect x="405" y="76" width="220" height="34" rx="4" fill="#251C29" stroke="#AC8C58" />
            <text x="515" y="97" textAnchor="middle" fill="#F4EDE2" fontSize="10.5" fontWeight="600">Regent Hall Valiant College</text>

            <line x1="200" y1="39" x2="290" y2="39" stroke="#D1BFA2" strokeWidth="1.8" strokeDasharray="5 4" />
            <line x1="470" y1="39" x2="560" y2="39" stroke="#C2B6D7" strokeWidth="1.8" strokeDasharray="5 4" />
            <line x1="350" y1="60" x2="290" y2="76" stroke="#AC8C58" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="410" y1="60" x2="480" y2="76" stroke="#AC8C58" strokeWidth="1.5" strokeDasharray="4 4" />
          </svg>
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
