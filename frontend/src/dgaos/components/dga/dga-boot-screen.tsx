'use client';

import React, { useState, useEffect } from 'react';
import { Lock, Terminal, CheckCircle2, ChevronRight, Cpu } from 'lucide-react';
import { DGAAgentProfile } from '@/lib/dga-types';

interface DgaBootScreenProps {
  profile: DGAAgentProfile;
  onAuthenticated: () => void;
}

export function DgaBootScreen({ profile, onAuthenticated }: DgaBootScreenProps) {
  const [bootStep, setBootStep] = useState<number>(0);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [securityToken, setSecurityToken] = useState<string>('••••••••••••');

  const bootLogs = [
    'ESTABLISHING HARDWARE CRYPTO-ROOT (TPM 2.4)... SECURE',
    'CONNECTING TO DGA DIPLOMATIC RELAY [MERIDION-SAT-ALPHA]... SYNCED (14ms)',
    'VERIFYING INSTITUTIONAL RECORD ENCLAVES (CASES, PERSONNEL, DIRECTIVES)... VERIFIED',
    'MOUNTING TRACE FORENSIC LABORATORY SUITE API... ACTIVE (PIPE /api/records)',
    `READY FOR OPERATOR HANDSHAKE. CLEARANCE LEVEL ${profile.clearanceLevel} VERIFIED.`,
  ];

  useEffect(() => {
    if (bootStep < bootLogs.length) {
      const timer = setTimeout(() => {
        setBootStep((prev) => prev + 1);
      }, 240);
      return () => clearTimeout(timer);
    }
  }, [bootStep, bootLogs.length]);

  const handleAuthenticate = () => {
    setIsVerifying(true);
    setTimeout(() => {
      onAuthenticated();
    }, 350);
  };

  return (
    <div
      data-dga-theme="workstation"
      className="absolute inset-0 z-50 bg-[#181B20] text-[#DCE1E4] flex flex-col justify-between p-6 md:p-8 dga-font-ui select-none overflow-y-auto dga-scroll"
    >
      {/* Top Institutional Masthead */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#303740] pb-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/media/dgaos/dga-crest.png"
            alt="Department of Global Affairs crest"
            className="w-11 h-11 rounded-[4px] object-cover border border-[#4E626F] bg-[#181B20]"
          />
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.2em] text-[#B4A99A] font-semibold">
              Meridion Institutional Enclave
            </div>
            <div className="dga-font-insignia text-lg font-bold tracking-wide text-[#F4F0E9] flex items-center gap-2.5">
              <span>DEPARTMENT OF GLOBAL AFFAIRS</span>
              <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-[3px] bg-[#222730] text-[#B4A99A] border border-[#303740]">
                DGAOS SECURE WORKSTATION
              </span>
            </div>
          </div>
        </div>

        <div className="text-right text-[11px] font-mono text-[#B4A99A] space-y-0.5">
          <div>
            NODE: <span className="text-[#F4F0E9] font-semibold">HQ-ENCLAVE-04</span>
          </div>
          <div>
            SESSION LINK: <span className="text-[#9CAEA5]">AES-256-GCM / ENCLAVE</span>
          </div>
          <div>
            STATUS: <span className="text-[#D3CAB9]">OPERATOR VERIFICATION</span>
          </div>
        </div>
      </div>

      {/* Main Terminal & Credential Box */}
      <div className="max-w-2xl w-full mx-auto my-auto py-6 space-y-5">
        <div className="bg-[#13161B] border border-[#303740] rounded-[6px] p-5 space-y-2 text-xs font-mono shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
          <div className="flex items-center justify-between border-b border-[#252B34] pb-2 mb-3 text-[#B4A99A]">
            <span className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-[#817F9F]" />
              SYSTEM BOOT &amp; SUBSYSTEM ENUMERATION
            </span>
            <span>SECURE BOOT PASS</span>
          </div>

          <div className="space-y-1.5 text-[#C9D0D6]">
            {bootLogs.slice(0, bootStep).map((log, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <span className="text-[#6E7B85] select-none">[{idx + 1}]</span>
                <span className={idx === bootStep - 1 ? 'text-[#F4F0E9] font-medium' : ''}>{log}</span>
              </div>
            ))}
            {bootStep < bootLogs.length && (
              <div className="flex items-center gap-2 text-[#B4A99A]">
                <Cpu className="w-3 h-3 animate-spin text-[#817F9F]" />
                <span>Verifying institutional modules...</span>
              </div>
            )}
          </div>
        </div>

        {bootStep >= bootLogs.length && (
          <div className="bg-[#22272F] border border-[#4E626F] rounded-[6px] p-6 space-y-5 shadow-[0_18px_42px_rgba(0,0,0,0.55)]">
            <div className="flex items-start justify-between border-b border-[#303740] pb-4 gap-4">
              <div>
                <div className="text-[10.5px] uppercase text-[#B4A99A] font-semibold tracking-[0.14em]">
                  Identified Workstation Operator
                </div>
                <div className="dga-font-display text-xl font-bold text-[#F4F0E9] mt-0.5">
                  {profile.name}
                </div>
                <div className="text-xs text-[#DCE1E4] mt-0.5 dga-font-records">
                  Badge: <span className="font-mono text-[#F4F0E9] font-medium">{profile.badgeNumber}</span> · {profile.title}
                </div>
                <div className="text-[11.5px] text-[#9BA3AC] mt-0.5">
                  Assignment: {profile.division}
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-[#191927] text-[#D1BFA2] border border-[#82769F] text-xs font-mono font-semibold">
                  <Lock className="w-3 h-3" />
                  LEVEL {profile.clearanceLevel}
                </span>
                <div className="text-[10.5px] font-mono text-[#B4A99A] mt-1">{profile.callsign}</div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#B4A99A] mb-1">
                  SECURITY TOKEN / SMART-CARD PIN
                </label>
                <div className="relative">
                  <input
                    type="password"
                    disabled={isVerifying}
                    value={securityToken}
                    onChange={(e) => setSecurityToken(e.target.value)}
                    className="w-full bg-[#181B20] border border-[#303740] rounded-[4px] px-3 py-2 text-sm text-[#F4F0E9] font-mono tracking-widest focus:outline-none focus:border-[#817F9F]"
                  />
                  <div className="absolute right-3 top-2.5 text-[11px] font-mono text-[#9CAEA5] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    HW TOKEN DETECTED
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleAuthenticate}
                  disabled={isVerifying}
                  className="w-full flex items-center justify-center gap-2 bg-[#344C5A] hover:bg-[#415E6F] active:bg-[#293D49] text-[#F4F0E9] border border-[#64828F] font-bold py-2.5 px-4 rounded-[4px] text-sm transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isVerifying ? (
                    <>
                      <div className="w-4 h-4 border-2 border-[#DCE1E4]/40 border-t-[#DCE1E4] rounded-full animate-spin" />
                      INITIALIZING WORKSTATION ENCLAVE...
                    </>
                  ) : (
                    <>
                      <span>UNLOCK DGA COMMAND SHELL</span>
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[#8C96A0] pt-2 border-t border-[#303740]">
              <span>AUTHORIZED INSTITUTIONAL ACCESS ONLY</span>
              <span>NODE: LATENCY 14MS</span>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between text-[11px] font-mono text-[#8C96A0] border-t border-[#303740] pt-3">
        <div>DGAOS SECURE WORKSTATION · MERIDION EDITION</div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#638174]" />
            TRACE LAB DAEMON READY
          </span>
          <span>STATION HQ-04</span>
        </div>
      </div>
    </div>
  );
}
