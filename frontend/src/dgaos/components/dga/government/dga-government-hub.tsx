'use client';

import React, { useState, useEffect } from 'react';
import {
  Shield,
  FileText,
  AlertTriangle,
  Radio,
  CheckCircle2,
  Clock,
  Vote,
  Gavel,
  Landmark,
  Building,
  ArrowRight,
  TrendingUp,
  AlertCircle
} from 'lucide-react';
import {
  INITIAL_BRIEFING_BOOK,
  INITIAL_DIPLOMATIC_CABLES,
  INITIAL_RISK_ASSESSMENT,
  INITIAL_EXECUTIVE_DECISIONS,
  CABINET_TRANSCRIPT,
  ExecutivePolicyDecision
} from '@/lib/government-data';
import { getDGAState, emitDgaEvent } from '@/lib/dga-store';
import {
  fetchGovernmentDirectives,
  saveGovernmentDirective,
  type GovernmentDirectiveRecord,
} from '@/lib/dga-institutional-client';

interface DgaGovernmentHubProps {
  onOpenCase?: (caseId: string) => void;
  onNavigateTab?: (tab: string) => void;
}

export function DgaGovernmentHub({ onOpenCase, onNavigateTab }: DgaGovernmentHubProps) {
  const [section, setSection] = useState<'briefing' | 'decisions' | 'cables' | 'risk' | 'transcript'>('briefing');
  const [decisions, setDecisions] = useState<ExecutivePolicyDecision[]>(INITIAL_EXECUTIVE_DECISIONS);
  const [persistedDirectives, setPersistedDirectives] = useState<GovernmentDirectiveRecord[]>([]);
  const [newDirTitle, setNewDirTitle] = useState('');
  const [newDirMinistry, setNewDirMinistry] = useState('Department of Global Affairs');
  const [newDirImpact, setNewDirImpact] = useState('');
  const [distributionTargets, setDistributionTargets] = useState<string[]>(['Shield', 'Armed Forces']);
  const [enactFeedback, setEnactFeedback] = useState<string | null>(null);

  const toggleDistributionTarget = (target: string) => {
    setDistributionTargets((prev) =>
      prev.includes(target) ? prev.filter((t) => t !== target) : [...prev, target]
    );
  };

  useEffect(() => {
    let active = true;
    void fetchGovernmentDirectives()
      .then((rows) => {
        if (!active) return;
        setPersistedDirectives(rows);
        // Hydrate any previously ratified executive decisions from persistent storage
        setDecisions((prev) =>
          prev.map((d) => {
            const match = rows.find((r) => r.id === `exec-${d.id}` && r.status === 'ratified');
            if (!match) return d;
            return {
              ...d,
              selectedOptionId: match.notes || d.selectedOptionId,
              enactedAt: match.updatedAt,
              enactedBy: match.ratifiedBy || 'Authorizing Officer',
            };
          })
        );
      })
      .catch(() => { /* Keep offline UI resilient */ });
    return () => { active = false; };
  }, []);

  const activeDecision = decisions[0];

  const handleEnactPolicy = async (decisionId: string, optionId: string) => {
    const dec = decisions.find((d) => d.id === decisionId);
    if (!dec) return;
    const opt = dec.options.find((o) => o.id === optionId);
    if (!opt) return;

    setDecisions((prev) =>
      prev.map((d) =>
        d.id === decisionId
          ? {
              ...d,
              selectedOptionId: optionId,
              enactedAt: new Date().toISOString(),
              enactedBy: 'Special Agent [Authorizing Officer]',
            }
          : d
      )
    );

    try {
      const saved = await saveGovernmentDirective({
        id: `exec-${decisionId}`,
        code: `NSC-${decisionId.toUpperCase()}`,
        title: `${dec.title}: ${opt.label}`,
        ministry: 'Executive Office / NSC',
        category: opt.doctrine || 'Executive Policy',
        impactSummary: opt.immediateConsequences.join(' '),
        status: 'ratified',
        ratifiedBy: 'Special Agent [Authorizing Officer]',
        notes: optionId,
      });
      setPersistedDirectives((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
    } catch {
      // Non-fatal fallback if backend is restarting
    }

    const state = getDGAState();
    state.alerts.unshift({
      id: `ALT-POL-${Date.now()}`,
      level: 'CRITICAL',
      title: `EXECUTIVE DIRECTIVE ENACTED: ${opt.label}`,
      message: `National Security Council policy implemented. ${opt.immediateConsequences[0]}`,
      source: 'EXECUTIVE OFFICE / NSC',
      timestamp: new Date().toISOString(),
      actionRequired: false,
    });

    setEnactFeedback(`Directive persisted and ratified! World State shift: ${opt.immediateConsequences.join(' ')}`);
    setTimeout(() => setEnactFeedback(null), 8000);
  };

  const handleUpdateDirectiveStatus = async (dir: GovernmentDirectiveRecord, status: 'ratified' | 'deferred') => {
    try {
      const saved = await saveGovernmentDirective({
        ...dir,
        status,
        ratifiedBy: status === 'ratified' ? 'Executive Directorate' : dir.ratifiedBy,
      });
      setPersistedDirectives((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      setEnactFeedback(`Administrative directive "${saved.title}" marked ${status.toUpperCase()} and saved.`);
      setTimeout(() => setEnactFeedback(null), 6000);
    } catch (err: any) {
      setEnactFeedback(`Could not save directive: ${err?.message || 'Backend unavailable.'}`);
      setTimeout(() => setEnactFeedback(null), 6000);
    }
  };

  const handleCreateDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDirTitle.trim()) return;
    try {
      const saved = await saveGovernmentDirective({
        title: newDirTitle.trim(),
        ministry: newDirMinistry.trim() || 'Department of Global Affairs',
        category: 'Administrative Policy',
        impactSummary: newDirImpact.trim() || 'Institutional operational directive ratified via DGAOS Government Hub.',
        status: 'ratified',
        ratifiedBy: 'Executive Directorate',
        notes: `Authorized distribution: ${distributionTargets.join(', ') || 'Originating Office Only'}`,
      });
      setPersistedDirectives((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      setNewDirTitle('');
      setNewDirImpact('');
      setEnactFeedback(`New directive "${saved.title}" ratified and persisted to Living World.`);
      setTimeout(() => setEnactFeedback(null), 6000);
    } catch (err: any) {
      setEnactFeedback(`Could not persist directive: ${err?.message || 'Backend unavailable.'}`);
      setTimeout(() => setEnactFeedback(null), 6000);
    }
  };

  return (
    <div data-dga-theme="executive" className="flex-1 flex flex-col h-full bg-[#191927] text-[#F1EEE8] overflow-hidden select-none dga-font-ui">
      {/* 1. TOP EXECUTIVE HEADER */}
      <div className="min-h-12 bg-[#141420] border-b border-[#82769F] px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[4px] bg-[#252336] border border-[#D1BFA2] flex items-center justify-center text-[#D1BFA2]">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="dga-font-insignia text-[12.5px] font-bold text-[#F1EEE8] tracking-wide">
                GOVERNMENT &amp; EXECUTIVE POLICY DIVISION // SITUATION ROOM
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#343044] text-[#D1BFA2] border border-[#82769F] font-semibold">
                DOCKET GOV-2026-0052
              </span>
            </div>
            <div className="text-[11px] text-[#C2B6D7]">
              Cabinet Briefings • Scoped Directives Distribution • Diplomatic Cables
            </div>
          </div>
        </div>

        {/* Section Navigation */}
        <div className="flex items-center gap-1 bg-[#eae8f2] p-1 rounded border border-[#cfcddb]">
          {[
            { id: 'briefing', label: 'Briefing Book (PDB)', icon: FileText },
            { id: 'decisions', label: 'Policy Directives', icon: Vote },
            { id: 'cables', label: 'Diplomatic Cables', icon: Radio },
            { id: 'risk', label: 'Risk Assessment', icon: AlertTriangle },
            { id: 'transcript', label: 'Cabinet Transcripts', icon: Clock },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id as any)}
                className={`px-2.5 py-1 rounded-[3px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#1f1e30] shadow-2xs font-bold border border-[#cfcddb]'
                    : 'text-[#5e5c7a] hover:text-[#1f1e30] hover:bg-white/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* FEEDBACK TOAST */}
      {enactFeedback && (
        <div className="bg-[#edeaf6] border-b border-[#cfcddb] px-4 py-2 text-xs flex items-center justify-between text-[#362f59]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{enactFeedback}</span>
          </div>
        </div>
      )}

      {/* 2. MAIN SECTION CONTENT */}
      <div className="flex-1 overflow-y-auto p-4 max-w-5xl mx-auto w-full">
        {/* SUBSECTION: BRIEFING BOOK (PDB) */}
        {section === 'briefing' && (
          <div className="space-y-4">
            <div className="bg-white border border-[#cfcddb] rounded p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#cfcddb]">
                <div>
                  <h3 className="text-base font-bold text-[#1f1e30] tracking-wide">
                    {INITIAL_BRIEFING_BOOK.title}
                  </h3>
                  <div className="text-xs text-[#4b4372] font-mono mt-0.5">
                    RECIPIENT: {INITIAL_BRIEFING_BOOK.targetAudience} • {INITIAL_BRIEFING_BOOK.date}
                  </div>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-300">
                  {INITIAL_BRIEFING_BOOK.classification}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#4b4372]">
                  EXECUTIVE SUMMARY & SITUATION APPRAISAL
                </span>
                <p className="text-xs text-[#2c2a3e] leading-relaxed bg-[#f8f7fc] p-3 rounded border border-[#cfcddb]">
                  {INITIAL_BRIEFING_BOOK.executiveSummary}
                </p>
              </div>

              {/* Strategic Options */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5e5c7a]">
                  ACTION RECOMMENDATIONS BEFORE 22:00 UTC CAST-OFF
                </span>
                <div className="space-y-1.5">
                  {INITIAL_BRIEFING_BOOK.strategicOptions.map((opt, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-[#2c2a3e] bg-[#f8f7fc] p-2 rounded border border-[#cfcddb]">
                      <ArrowRight className="w-3.5 h-3.5 text-[#4b4372] mt-0.5 shrink-0" />
                      <span>{opt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUBSECTION: EXECUTIVE POLICY DECISIONS */}
        {section === 'decisions' && (
          <div className="space-y-4">
            <div className="bg-white border border-[#cfcddb] rounded p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#cfcddb]">
                <div>
                  <h3 className="text-base font-bold text-[#1f1e30]">{activeDecision.title}</h3>
                  <div className="text-xs text-[#5e5c7a] mt-0.5">{activeDecision.crisisContext}</div>
                </div>
                <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                  activeDecision.selectedOptionId
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                    : 'bg-amber-50 text-amber-900 border border-amber-300'
                }`}>
                  {activeDecision.selectedOptionId ? 'RATIFIED BY AGENT' : 'DECISION PENDING'}
                </span>
              </div>

              {/* Choice Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDecision.options.map((opt) => {
                  const isSelected = activeDecision.selectedOptionId === opt.id;
                  return (
                    <div
                      key={opt.id}
                      className={`p-4 rounded border flex flex-col justify-between space-y-3 transition-colors ${
                        isSelected
                          ? 'bg-amber-50/60 border-2 border-amber-500 text-[#1f1e30] shadow-xs'
                          : 'bg-[#f8f7fc] border border-[#cfcddb] text-[#2c2a3e]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-[#1f1e30]">{opt.label}</span>
                          <span className="text-[10px] font-mono text-amber-800 font-bold uppercase">{opt.doctrine}</span>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold text-emerald-800 uppercase block mb-1">
                            IMMEDIATE OPERATIONAL DIRECTIVES:
                          </span>
                          <ul className="list-disc list-inside text-xs space-y-0.5 text-[#2c2a3e]">
                            {opt.immediateConsequences.map((c, idx) => (
                              <li key={idx}>{c}</li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold text-amber-900 uppercase block mb-1">
                            DOWNSTREAM NARRATIVE IMPACT:
                          </span>
                          <ul className="list-disc list-inside text-xs space-y-0.5 text-[#5e5c7a]">
                            {opt.downstreamEffects.map((e, idx) => (
                              <li key={idx}>{e}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <button
                        onClick={() => void handleEnactPolicy(activeDecision.id, opt.id)}
                        disabled={isSelected}
                        className={`w-full py-2 rounded text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#4b4372] hover:bg-[#3d365d] text-white shadow-xs'
                        }`}
                      >
                        {isSelected ? 'CURRENT RATIFIED POLICY' : 'AUTHORIZE THIS DIRECTIVE'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Persisted Administrative Directives Ledger */}
            <div className="bg-white border border-[#cfcddb] rounded p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between pb-2 border-b border-[#cfcddb]">
                <div>
                  <h4 className="text-sm font-bold text-[#1f1e30]">Persisted Government Directives & Administrative Ledger</h4>
                  <div className="text-[11px] text-[#5e5c7a]">
                    Saved in local SQLite institutional records and logged to the Living World Engine across reloads.
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#edeaf6] text-[#4b4372] border border-[#cfcddb]">
                  {persistedDirectives.length} RECORDED
                </span>
              </div>

              <div className="space-y-2">
                {persistedDirectives.map((dir) => (
                  <div key={dir.id} className="p-3 rounded bg-[#f8f7fc] border border-[#cfcddb] flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-[#4b4372]">{dir.code}</span>
                        <span className="text-xs font-bold text-[#1f1e30]">{dir.title}</span>
                      </div>
                      <div className="text-[11px] text-[#5e5c7a]">
                        {dir.ministry} • {dir.impactSummary}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                        dir.status === 'ratified'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-amber-50 text-amber-900 border-amber-300'
                      }`}>
                        {dir.status}
                      </span>
                      {dir.status !== 'ratified' && (
                        <button
                          onClick={() => void handleUpdateDirectiveStatus(dir, 'ratified')}
                          className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#4b4372] text-white cursor-pointer"
                        >
                          Ratify
                        </button>
                      )}
                      {dir.status === 'proposed' && (
                        <button
                          onClick={() => void handleUpdateDirectiveStatus(dir, 'deferred')}
                          className="px-2.5 py-1 rounded text-[11px] font-semibold bg-white border border-[#cfcddb] text-[#5e5c7a] cursor-pointer"
                        >
                          Defer
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateDirective} className="pt-3 border-t border-[#e5e3ef] space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#343044]">
                  <span className="font-bold uppercase tracking-wider text-[10px]">
                    Jurisdiction Distribution:
                  </span>
                  {['Shield', 'Armed Forces', 'Eyes', 'TRACE', 'Royal Liaison'].map((target) => (
                    <label key={target} className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={distributionTargets.includes(target)}
                        onChange={() => toggleDistributionTarget(target)}
                      />
                      <span>{target}</span>
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <input
                    value={newDirTitle}
                    onChange={(e) => setNewDirTitle(e.target.value)}
                    placeholder="New administrative directive title..."
                    className="text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                  />
                  <input
                    value={newDirImpact}
                    onChange={(e) => setNewDirImpact(e.target.value)}
                    placeholder="Operational or civic impact summary..."
                    className="text-xs bg-[#faf9fd] border border-[#cfcddb] rounded px-2.5 py-1.5"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded text-xs font-bold bg-[#343044] hover:bg-[#46405C] text-[#F1EEE8] cursor-pointer"
                  >
                    Ratify &amp; Persist Directive
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* SUBSECTION: DIPLOMATIC CABLES */}
        {section === 'cables' && (
          <div className="space-y-3">
            {INITIAL_DIPLOMATIC_CABLES.map((cable) => (
              <div key={cable.id} className="bg-white border border-[#cfcddb] rounded p-4 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between pb-2 border-b border-[#cfcddb]">
                  <div>
                    <span className="text-xs font-bold text-[#4b4372] font-mono">{cable.station}</span>
                    <span className="text-xs text-[#1f1e30] ml-2 font-semibold">[{cable.subject}]</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="text-[#5e5c7a]">{cable.timestamp}</span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.2 rounded bg-rose-50 text-rose-800 border border-rose-300">
                      {cable.precedence}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#2c2a3e] leading-relaxed bg-[#f8f7fc] p-3 rounded border border-[#cfcddb]">
                  {cable.body}
                </p>

                <div className="text-[11px] text-[#5e5c7a]">
                  Signed: <span className="text-[#1f1e30] font-semibold">{cable.sourceOfficial}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* SUBSECTION: RISK ASSESSMENT */}
        {section === 'risk' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INITIAL_RISK_ASSESSMENT.map((risk, i) => (
              <div key={i} className="bg-white border border-[#cfcddb] rounded p-4 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between pb-2 border-b border-[#cfcddb]">
                  <h4 className="text-sm font-bold text-[#1f1e30]">{risk.domain}</h4>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                    risk.currentRiskLevel === 'High' ? 'bg-rose-50 text-rose-800 border border-rose-300' : 'bg-amber-50 text-amber-900 border border-amber-300'
                  }`}>
                    {risk.currentRiskLevel} ({risk.score}/100)
                  </span>
                </div>

                {/* Risk Bar */}
                <div className="w-full h-1.5 bg-[#e4e2ee] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${risk.score > 70 ? 'bg-rose-600' : 'bg-amber-600'}`}
                    style={{ width: `${risk.score}%` }}
                  />
                </div>

                <div className="text-xs space-y-1.5 pt-1">
                  <div>
                    <span className="text-[10px] font-bold text-[#5e5c7a] uppercase block">Primary Vulnerability:</span>
                    <span className="text-[#2c2a3e]">{risk.vulnerabilityFactor}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-emerald-800 uppercase block">Mitigation Measure:</span>
                    <span className="text-[#1f1e30] font-semibold">{risk.mitigationStrategy}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* SUBSECTION: CABINET TRANSCRIPT */}
        {section === 'transcript' && (
          <div className="bg-white border border-[#cfcddb] rounded p-4 space-y-3 shadow-2xs">
            <div className="text-xs text-[#5e5c7a] pb-2 border-b border-[#cfcddb]">
              Official contemporaneous transcript of National Security Council emergency session.
            </div>

            <div className="space-y-3">
              {CABINET_TRANSCRIPT.map((entry, idx) => (
                <div key={idx} className="bg-[#f8f7fc] p-3 rounded border border-[#cfcddb] space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#4b4372]">{entry.speaker}</span>
                      <span className="text-[10px] text-[#5e5c7a]">({entry.role})</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#5e5c7a]">{entry.timestamp}</span>
                  </div>
                  <p className="text-xs text-[#2c2a3e] leading-relaxed italic">{entry.dialogue}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
