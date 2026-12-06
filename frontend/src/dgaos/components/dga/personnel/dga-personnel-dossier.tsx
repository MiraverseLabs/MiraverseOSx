'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { UserCheck, Award, FileText, Shield, Clock, BookOpen, RefreshCw } from 'lucide-react';
import type { DGAAgentProfile } from '@/lib/dga-types';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import {
  fetchDgaOverview,
  type CitizenServiceRecord,
  type DgaOverviewResponse,
} from '@/lib/dga-institutional-client';
import {
  buildNpcProfessionalRoutine,
  disciplineFromDivision,
} from '@/lib/dga-living-world-routines';
import { DgaDepartmentInsignia } from '../dga-icons';

interface DgaPersonnelDossierProps {
  citizenKey: string;
  profile: DGAAgentProfile;
  authority: DGAAuthorityContext;
}

const DOCUMENT_TEMPLATES = [
  {
    id: 'correspondence',
    family: 'Correspondence',
    title: 'Official Internal Memorandum',
    fontClass: 'dga-font-records',
    headingClass: 'dga-font-insignia',
    sample: 'MEMORANDUM FOR RECORD — Coordination across Meridian divisions proceeds strictly within authorized clearance lanes.',
  },
  {
    id: 'intelligence',
    family: 'Intelligence',
    title: 'Admiralty Reliability Assessment',
    fontClass: 'dga-font-report',
    headingClass: 'dga-font-display',
    sample: 'ASSESSMENT [A2] — Source corroboration verified against canonical archive records; unverified leads remain isolated.',
  },
  {
    id: 'forensics',
    family: 'Forensics',
    title: 'TRACE Examination Report',
    fontClass: 'dga-font-records',
    headingClass: 'dga-font-display',
    sample: 'EXAMINATION FINDINGS — Recorded spectroscopy and physical comparison results with explicit methodological limitations.',
  },
  {
    id: 'legal',
    family: 'Legal',
    title: 'Judicial Hearing & Disposition Order',
    fontClass: 'dga-font-report',
    headingClass: 'dga-font-prestige',
    sample: 'IN THE MERIDION MAGISTRATE COURT — Independent determination recorded under applicable statutory provisions.',
  },
  {
    id: 'chivalric',
    family: 'Chivalric',
    title: 'Sovereign Order & Laureate Patent',
    fontClass: 'dga-font-history',
    headingClass: 'dga-font-insignia',
    sample: 'BY SOVEREIGN CHARTER — Conferring recognized knightly standing independent of DGA institutional command.',
  },
];

export function DgaPersonnelDossier({
  citizenKey,
  profile,
  authority,
}: DgaPersonnelDossierProps) {
  const [overview, setOverview] = useState<DgaOverviewResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dossier' | 'routine' | 'templates'>('dossier');
  const [selectedTemplate, setSelectedTemplate] = useState(DOCUMENT_TEMPLATES[0].id);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchDgaOverview({
        clearance: authority.clearanceLevel,
        isAdmin: authority.canManageAgencyWorld,
        citizenKey,
      });
      setOverview(res);
      const match = res.personnel.find((p) => p.citizenKey === citizenKey) || res.personnel[0];
      if (match) setSelectedId((prev) => prev || match.id);
    } catch {
      // Offline / isolated fallback uses local profile
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [citizenKey, authority.clearanceLevel]);

  const personnelList: CitizenServiceRecord[] = useMemo(() => {
    if (overview?.personnel && overview.personnel.length > 0) return overview.personnel;
    return [
      {
        id: 'local-profile',
        citizenKey,
        displayName: profile.name,
        homeRealm: 'Orynvell',
        employerOrgId: 'org_dga',
        division: profile.division || 'DGA Command',
        subunit: authority.department,
        occupationalField: profile.title,
        rank: authority.roleLabel,
        clearanceLevel: authority.clearanceLevel,
        arcaneIntegration: 'Optional',
        qualifications: ['Enclave Security Orientation', 'Case Integrity & Provenance'],
        knightAffiliation: null,
        educationCredentials: ['Meridian Institutional Academy'],
        status: 'active',
        meritPoints: 100,
        serviceHistory: [
          {
            timestamp: new Date().toISOString().slice(0, 10),
            eventType: 'POSTING',
            summary: `Active duty posting at Station HQ-04 (${authority.roleLabel})`,
          },
        ],
        updatedAt: new Date().toISOString(),
      },
    ];
  }, [overview, citizenKey, profile, authority]);

  const activeRecord =
    personnelList.find((p) => p.id === selectedId) || personnelList[0];

  const routine = useMemo(
    () =>
      buildNpcProfessionalRoutine(
        disciplineFromDivision(activeRecord.division, activeRecord.subunit),
        activeRecord.displayName
      ),
    [activeRecord]
  );

  const template =
    DOCUMENT_TEMPLATES.find((t) => t.id === selectedTemplate) || DOCUMENT_TEMPLATES[0];

  return (
    <div
      data-dga-theme="executive"
      className="flex-1 flex flex-col h-full bg-[#191927] text-[#F1EEE8] overflow-hidden dga-font-ui"
    >
      {/* Celestial Editorial Header */}
      <div className="min-h-12 bg-[#141420] border-b border-[#82769F] px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <DgaDepartmentInsignia insignia="DGA" size={26} />
          <div>
            <div className="dga-font-insignia text-[12.5px] font-bold tracking-[0.12em] text-[#F1EEE8]">
              PERSONNEL DOSSIER &amp; INSTITUTIONAL CREDENTIALS
            </div>
            <div className="text-[11px] text-[#D1BFA2]">
              Persistent MAID Identity · Multi-Affiliation Records · Professional Routines
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              ['dossier', 'Service Dossier', UserCheck],
              ['routine', 'Professional Routine', Clock],
              ['templates', 'Document Library', FileText],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-2.5 py-1 rounded-[3px] text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                activeTab === id
                  ? 'bg-[#343044] border-[#D1BFA2] text-[#F1EEE8]'
                  : 'bg-[#211F30] border-[#453F5E] text-[#C2B6D7] hover:text-[#F1EEE8]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            className="p-1.5 rounded border border-[#453F5E] bg-[#211F30] text-[#C2B6D7] hover:text-[#F1EEE8] cursor-pointer"
            title="Refresh personnel records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Roster Rail */}
        <aside className="w-60 shrink-0 bg-[#141420] border-r border-[#343044] p-2.5 overflow-y-auto dga-scroll space-y-1.5">
          <div className="px-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#D1BFA2]">
            Service Roster ({personnelList.length})
          </div>
          {personnelList.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`w-full p-2.5 rounded-[3px] text-left border transition-colors cursor-pointer ${
                activeRecord.id === p.id
                  ? 'bg-[#343044] border-[#D1BFA2] text-[#F1EEE8]'
                  : 'bg-[#1D1C2B] border-transparent hover:border-[#453F5E] text-[#C2B6D7]'
              }`}
            >
              <div className="text-xs font-bold truncate">{p.displayName}</div>
              <div className="text-[10.5px] opacity-85 truncate">
                {p.division} / {p.subunit} · {p.rank}
              </div>
            </button>
          ))}
        </aside>

        {/* Active Record View */}
        <div className="flex-1 overflow-y-auto dga-scroll p-5">
          <div className="max-w-4xl mx-auto space-y-5">
            {/* Credential Card */}
            <div className="p-4 rounded-[4px] bg-[#252336] border border-[#82769F] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src="/media/dgaos/dga-crest.png"
                  alt="Credential seal"
                  className="w-14 h-14 rounded-[4px] object-cover border border-[#D1BFA2]"
                />
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#D1BFA2]">
                    DEPARTMENT OF GLOBAL AFFAIRS · SERVICE CREDENTIAL
                  </div>
                  <div className="dga-font-display text-lg font-bold text-[#F1EEE8]">
                    {activeRecord.displayName}
                  </div>
                  <div className="text-xs text-[#C2B6D7]">
                    MAID: <span className="font-mono">{activeRecord.citizenKey}</span> · Realm: {activeRecord.homeRealm} · Status:{' '}
                    <span className="uppercase font-mono">{activeRecord.status}</span>
                  </div>
                </div>
              </div>

              <div className="text-right space-y-1">
                <div className="inline-block px-2.5 py-0.5 rounded bg-[#191927] border border-[#D1BFA2] text-xs font-mono font-bold text-[#D1BFA2]">
                  BACKEND CLEARANCE L{activeRecord.clearanceLevel}
                </div>
                <div className="text-[10px] text-[#C2B6D7]">
                  Clearance is verified exclusively by backend service records.
                </div>
                {/* Decorative credential barcode */}
                <div aria-hidden="true" className="flex justify-end gap-0.5 pt-1">
                  {[2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2].map((w, i) => (
                    <span
                      key={i}
                      style={{ width: `${w * 2}px` }}
                      className="h-3 bg-[#D1BFA2] inline-block opacity-80"
                    />
                  ))}
                </div>
              </div>
            </div>

            {activeTab === 'dossier' && (
              <div className="bg-[#F1EEE8] text-[#191927] border border-[#D1BFA2] rounded-[4px] p-5 space-y-5 dga-font-records">
                {/* Multi-Affiliation Matrix */}
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#343044] mb-2">
                    Independently Maintained Institutional Affiliations
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-[3px] bg-[#E6E0D6] border border-[#C9BFA9]">
                      <div className="font-bold text-[#343044] flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" />
                        <span>Primary Service</span>
                      </div>
                      <div className="mt-1 font-semibold">{activeRecord.division} / {activeRecord.subunit}</div>
                      <div className="text-[#4B465A]">Rank: {activeRecord.rank} · {activeRecord.occupationalField}</div>
                    </div>

                    <div className="p-3 rounded-[3px] bg-[#E6E0D6] border border-[#C9BFA9]">
                      <div className="font-bold text-[#343044] flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5" />
                        <span>Chivalric Standing</span>
                      </div>
                      <div className="mt-1 font-semibold">
                        {activeRecord.knightAffiliation
                          ? activeRecord.knightAffiliation.orderName
                          : 'No independent knightly order'}
                      </div>
                      <div className="text-[#4B465A]">
                        {activeRecord.knightAffiliation
                          ? activeRecord.knightAffiliation.knightlyRank
                          : 'Independent of military rank'}
                      </div>
                    </div>

                    <div className="p-3 rounded-[3px] bg-[#E6E0D6] border border-[#C9BFA9]">
                      <div className="font-bold text-[#343044] flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Academic Credentials</span>
                      </div>
                      <div className="mt-1">
                        {activeRecord.educationCredentials.length > 0
                          ? activeRecord.educationCredentials.join(', ')
                          : 'None recorded'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Qualifications & Service History */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-[3px] bg-white border border-[#C9BFA9] space-y-2">
                    <div className="font-bold text-[#343044] uppercase text-[10.5px] tracking-wider">
                      Qualifications &amp; Merit ({activeRecord.meritPoints} pts)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeRecord.qualifications.map((q) => (
                        <span key={q} className="px-2 py-0.5 rounded bg-[#E6E0D6] border border-[#C9BFA9] text-[11px]">
                          {q}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[3px] bg-white border border-[#C9BFA9] space-y-2">
                    <div className="font-bold text-[#343044] uppercase text-[10.5px] tracking-wider">
                      Service History
                    </div>
                    <div className="space-y-1.5">
                      {activeRecord.serviceHistory.map((h, i) => (
                        <div key={i} className="border-b border-[#E6E0D6] pb-1 last:border-0">
                          <span className="font-mono text-[10px] text-[#5E5870] mr-2">{h.timestamp}</span>
                          <span className="font-semibold">{h.eventType}:</span> {h.summary}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'routine' && (
              <div className="bg-[#F1EEE8] text-[#191927] border border-[#D1BFA2] rounded-[4px] p-5 space-y-4">
                <div className="border-b border-[#C9BFA9] pb-3">
                  <h3 className="dga-font-display text-base font-bold text-[#343044]">
                    Autonomous Institutional Routine — {routine.npcName}
                  </h3>
                  <p className="text-xs text-[#4B465A] mt-0.5">{routine.workStyle}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded bg-[#E6E0D6] border border-[#C9BFA9]">
                    <div className="font-bold text-[#343044]">Professional Ambition</div>
                    <div className="mt-1">{routine.ambition}</div>
                  </div>
                  <div className="p-3 rounded bg-[#E6E0D6] border border-[#C9BFA9]">
                    <div className="font-bold text-[#343044]">Work-Life Balance</div>
                    <div className="mt-1">{routine.workLifeBalance}</div>
                  </div>
                  <div className="p-3 rounded bg-[#E6E0D6] border border-[#C9BFA9]">
                    <div className="font-bold text-[#343044]">Welfare &amp; Accommodations</div>
                    <div className="mt-1">{routine.welfarePosture}</div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  {routine.schedule.map((block, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded bg-white border border-[#C9BFA9] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-[#343044]">{block.time}</span>
                        <span className="font-semibold">{block.activity}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#5E5870]">{block.location}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'templates' && (
              <div className="bg-[#F1EEE8] text-[#191927] border border-[#D1BFA2] rounded-[4px] p-5 space-y-4">
                <div className="flex flex-wrap gap-1.5 border-b border-[#C9BFA9] pb-3">
                  {DOCUMENT_TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTemplate(t.id)}
                      className={`px-2.5 py-1 rounded-[3px] text-xs font-semibold cursor-pointer border ${
                        t.id === template.id
                          ? 'bg-[#343044] border-[#343044] text-[#F1EEE8]'
                          : 'bg-[#E6E0D6] border-[#C9BFA9] text-[#191927]'
                      }`}
                    >
                      {t.family}
                    </button>
                  ))}
                </div>

                <div className="p-6 rounded-[3px] bg-[#FBF9F5] border border-[#C9BFA9] space-y-4">
                  <div className={`${template.headingClass} text-lg font-bold text-[#191927] border-b border-[#D9D0C1] pb-2`}>
                    {template.title}
                  </div>
                  <p className={`${template.fontClass} text-sm leading-relaxed text-[#2A2636]`}>
                    {template.sample}
                  </p>
                  <div className="pt-4 flex items-center justify-between text-xs">
                    <span className="font-mono text-[#5E5870]">FAMILY: {template.family.toUpperCase()}</span>
                    <span className="dga-font-signature text-2xl text-[#343044]">
                      {activeRecord.displayName}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
