'use client';

import React, { useState } from 'react';
import {
  Shield,
  Anchor,
  Plane,
  Cpu,
  HeartPulse,
  Flag,
  Award,
  Home,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import type { ArmedForcesBranchEntry } from '@/lib/dga-institutional-client';

interface DgaMilitaryBranchHubProps {
  branches: ArmedForcesBranchEntry[];
  enlistedRanks: string[];
  officerRanks: string[];
  currentRank?: string;
  currentBranch?: string;
}

const BRANCH_DETAILS: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string }>;
    accentBorder: string;
    accentBg: string;
    installations: string[];
    functions: string[];
    eligibilityNote: string;
  }
> = {
  Land: {
    icon: Shield,
    accentBorder: 'border-[#78846B]',
    accentBg: 'bg-[#333E32]',
    installations: ['Fort Meridian Garrison', 'Brisland Engineering Depot', 'Highland Training Grounds'],
    functions: ['Ground service & territorial defense', 'Combat & civil engineering', 'Field medicine & logistics', 'Ceremonial parades & civil assistance'],
    eligibilityNote: 'Conventional & magical roles coexist; Mendari and non-magical citizens share equal advancement.',
  },
  Naval: {
    icon: Anchor,
    accentBorder: 'border-[#64828F]',
    accentBg: 'bg-[#202B33]',
    installations: ['Marlowe Deepwater Dockyard', 'Kaji Littoral Station', 'Coastal Search & Rescue Quay'],
    functions: ['Fleet administration & maritime defense', 'Species-appropriate aquatic facilities', 'Naval engineering & port logistics', 'Maritime rescue & naval academy'],
    eligibilityNote: 'Mendari, merfolk, and all qualified citizens may serve across fleet and shore postings.',
  },
  Air: {
    icon: Plane,
    accentBorder: 'border-[#817F9F]',
    accentBg: 'bg-[#222730]',
    installations: ['Nephele Skyreach Airfield', 'Meridian Hangar Complex 3', 'Aeronautical Test Range'],
    functions: ['Conventional aircraft & skyway transit', 'Aeronautical engineering & maintenance', 'Aerial rescue & flight medicine', 'Optional magical flight wings'],
    eligibilityNote: 'Innate or magical flight is optional and never a universal prerequisite for aviation service.',
  },
  Cyber: {
    icon: Cpu,
    accentBorder: 'border-[#638174]',
    accentBg: 'bg-[#182B29]',
    installations: ['Enclave Grid Operations Center', 'Cryptographic Relay Vault', 'Infrastructure Telemetry Lab'],
    functions: ['Infrastructure health & system integrity', 'Authorized network diagnostics', 'Technical certifications & incident logs', 'Scoped coordination with Eyes SIGINT'],
    eligibilityNote: 'Cyber Forces remain strictly distinct from Eyes Intelligence and compartmentalized Blackout access.',
  },
  Support: {
    icon: HeartPulse,
    accentBorder: 'border-[#B7AE94]',
    accentBg: 'bg-[#363E34]',
    installations: ['Joint Military Hospital', 'Quartermaster General Depot', 'Staff & Readiness Academy'],
    functions: ['Military medicine & rehabilitation', 'Joint engineering & quartermaster supply', 'Administration, education & training', 'Personnel welfare & housing services'],
    eligibilityNote: 'Cross-Service Support sustains every branch as a professional institution.',
  },
  RealmGuard: {
    icon: Flag,
    accentBorder: 'border-[#AC8C58]',
    accentBg: 'bg-[#2E2731]',
    installations: ['Voluntary Inter-Realm Exercise Grounds', 'Joint Civil Disaster Coordination Desk'],
    functions: ['Reserve readiness & disaster relief', 'Voluntary multi-realm standards', 'Non-subordinated sovereign guard liaison'],
    eligibilityNote: 'Proposed Realm Guard Reserve never replaces or commands the eight sovereign Royal Guards.',
  },
};

export function DgaMilitaryBranchHub({
  branches,
  enlistedRanks,
  officerRanks,
  currentRank,
  currentBranch,
}: DgaMilitaryBranchHubProps) {
  const [selectedCode, setSelectedCode] = useState<string>(currentBranch || branches[0]?.code || 'Land');
  const activeBranch = branches.find((b) => b.code === selectedCode) || branches[0];
  const meta = BRANCH_DETAILS[activeBranch?.code || 'Land'] || BRANCH_DETAILS.Land;
  const BranchIcon = meta.icon;

  return (
    <div className="space-y-4 dga-font-ui text-[#E1DDD1]">
      {/* Branch Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {branches.map((b) => {
          const info = BRANCH_DETAILS[b.code] || BRANCH_DETAILS.Land;
          const Icon = info.icon;
          const active = b.code === activeBranch?.code;
          return (
            <button
              key={b.code}
              type="button"
              onClick={() => setSelectedCode(b.code)}
              className={`p-2.5 rounded-[4px] border text-left transition-colors cursor-pointer ${
                active
                  ? `${info.accentBg} border-[#B7AE94] text-[#E1DDD1]`
                  : 'bg-[#1D231D] border-[#384336] text-[#B7AE94] hover:border-[#78846B]'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className="w-4 h-4" />
                {b.isProposed && (
                  <span className="text-[8.5px] font-mono px-1 rounded bg-[#252C25] border border-[#78846B]">
                    PROPOSED
                  </span>
                )}
              </div>
              <div className="text-xs font-bold mt-1.5 truncate">{b.code}</div>
              <div className="text-[10px] opacity-80 truncate">{b.domain}</div>
            </button>
          );
        })}
      </div>

      {/* Selected Branch Command Brief */}
      {activeBranch && (
        <div className={`p-4 rounded-[4px] border ${meta.accentBorder} ${meta.accentBg} space-y-3`}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#465444] pb-3">
            <div className="flex items-center gap-2.5">
              <BranchIcon className="w-5 h-5 text-[#B7AE94]" />
              <div>
                <h3 className="text-sm font-bold text-[#E1DDD1]">{activeBranch.name}</h3>
                <div className="text-[11px] text-[#B7AE94]">{activeBranch.domain}</div>
              </div>
            </div>
            <span className="text-[10.5px] font-mono px-2 py-0.5 rounded bg-[#252C25] border border-[#78846B] text-[#B7AE94]">
              INDEPENDENT MILITARY PILLAR
            </span>
          </div>

          <p className="text-xs text-[#E1DDD1] dga-font-records">{activeBranch.description}</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-[3px] bg-[#1F261F] border border-[#465444] space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#B7AE94]">
                Installations &amp; Commands
              </div>
              <ul className="space-y-1 list-disc pl-4 text-[#E1DDD1]">
                {meta.installations.map((inst) => (
                  <li key={inst}>{inst}</li>
                ))}
              </ul>
            </div>

            <div className="p-3 rounded-[3px] bg-[#1F261F] border border-[#465444] space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#B7AE94]">
                Core &amp; Optional Arcane Roles
              </div>
              <ul className="space-y-1 list-disc pl-4 text-[#E1DDD1]">
                {activeBranch.coreOccupations.map((occ) => (
                  <li key={occ}>{occ}</li>
                ))}
                {activeBranch.optionalArcaneRoles.map((arc) => (
                  <li key={arc} className="text-[#B7AE94]">
                    {arc}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3 rounded-[3px] bg-[#1F261F] border border-[#465444] space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#B7AE94]">
                Operational Scope
              </div>
              <ul className="space-y-1 list-disc pl-4 text-[#E1DDD1]">
                {meta.functions.map((fn) => (
                  <li key={fn}>{fn}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-2.5 rounded-[3px] bg-[#252C25] border border-[#465444] text-[11px] text-[#B7AE94] flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{meta.eligibilityNote}</span>
          </div>
        </div>
      )}

      {/* Career Progression Ladder + Everyday Military Life */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-[4px] bg-[#1F261F] border border-[#465444] space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B7AE94]">
            <Award className="w-4 h-4" />
            <span>Career Progression Tracks</span>
          </div>
          <div className="space-y-2 text-[11px]">
            <div>
              <div className="font-semibold text-[#E1DDD1] mb-1">Enlisted Pathway</div>
              <div className="flex flex-wrap gap-1">
                {enlistedRanks.map((r) => (
                  <span
                    key={r}
                    className={`px-2 py-0.5 rounded-[2px] border font-mono ${
                      currentRank === r
                        ? 'bg-[#465444] border-[#B7AE94] text-white font-bold'
                        : 'bg-[#252C25] border-[#384336] text-[#B7AE94]'
                    }`}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold text-[#E1DDD1] mb-1">Officer Pathway</div>
              <div className="flex flex-wrap gap-1">
                {officerRanks.map((r) => (
                  <span
                    key={r}
                    className={`px-2 py-0.5 rounded-[2px] border font-mono ${
                      currentRank === r
                        ? 'bg-[#465444] border-[#B7AE94] text-white font-bold'
                        : 'bg-[#252C25] border-[#384336] text-[#B7AE94]'
                    }`}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-[4px] bg-[#1F261F] border border-[#465444] space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B7AE94]">
            <Home className="w-4 h-4" />
            <span>Everyday Military Life &amp; Welfare</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
            <div className="p-2.5 rounded bg-[#252C25] border border-[#384336]">
              <div className="font-bold text-[#E1DDD1] flex items-center gap-1">
                <Calendar className="w-3 h-3 text-[#B7AE94]" />
                <span>Garrison Schedule</span>
              </div>
              <p className="text-[#B7AE94] mt-1">
                Standard 06:30–17:00 duty rotation, weekly professional education, and protected personal leave.
              </p>
            </div>
            <div className="p-2.5 rounded bg-[#252C25] border border-[#384336]">
              <div className="font-bold text-[#E1DDD1]">Housing, Pay &amp; Honors</div>
              <p className="text-[#B7AE94] mt-1">
                Billeting &amp; family housing stipends, ceremonial parade duty, civil disaster support, and retirement transition.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
