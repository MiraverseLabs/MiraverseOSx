'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { FlaskConical, Sparkles, Microscope, ShieldAlert, FileText, Cpu } from 'lucide-react';
import type { LabRecord } from '@/lib/records';
import { modules } from '@/lib/modules';
import {
  TRACE_WORKFLOW_STAGES,
  deriveInstrumentReadings,
  deriveTraceWorkflowStage,
} from '@/lib/dga-trace-analytics';

interface DgaTraceAnalyticalPanelProps {
  selectedRecordId: string | null;
  onSelectModule?: (moduleId: string) => void;
}

const LAB_ENVIRONMENTS = [
  { id: 'toxicology', label: 'Chemical & Toxicological', icon: FlaskConical },
  { id: 'biology', label: 'Biological Sciences', icon: Microscope },
  { id: 'digital', label: 'Digital Forensics', icon: Cpu },
  { id: 'arcane', label: 'Magical & Elemental', icon: Sparkles },
  { id: 'documents', label: 'Document Examination', icon: FileText },
  { id: 'trace', label: 'Physical Evidence', icon: ShieldAlert },
];

export function DgaTraceAnalyticalPanel({
  selectedRecordId,
  onSelectModule,
}: DgaTraceAnalyticalPanelProps) {
  const [records, setRecords] = useState<LabRecord[]>([]);
  const [activeDiscipline, setActiveDiscipline] = useState<string>('toxicology');

  useEffect(() => {
    let ignore = false;
    fetch('/api/records')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (!ignore && Array.isArray(rows)) setRecords(rows);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [selectedRecordId]);

  const activeExam = useMemo(() => {
    const exams = records.filter((r) => r.kind === 'examination');
    if (selectedRecordId) {
      const exact = exams.find(
        (e) => e.id === selectedRecordId || e.caseId === selectedRecordId
      );
      if (exact) return exact;
    }
    return exams.find((e) => e.data?.module === activeDiscipline) || exams[0] || null;
  }, [records, selectedRecordId, activeDiscipline]);

  const activeRecord = useMemo(
    () => records.find((r) => r.id === selectedRecordId) || activeExam,
    [records, selectedRecordId, activeExam]
  );

  const currentStage = deriveTraceWorkflowStage(activeRecord);
  const telemetry = useMemo(() => deriveInstrumentReadings(activeExam), [activeExam]);
  const activeMod = modules.find((m) => m.id === activeDiscipline) || modules[0];

  return (
    <div
      data-dga-theme="trace"
      className="bg-[#182B29] border-b border-[#638174] text-[#E9E2D4] p-4 space-y-4 dga-font-ui"
    >
      {/* Top Banner + 6 Lab Environment Selectors */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/media/dgaos/trace-lab-header.jpg"
            alt="TRACE Forensic Laboratory"
            className="w-20 h-11 rounded-[4px] object-cover border border-[#638174] hidden sm:block"
          />
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#A6A98C]">
              TRACE Analytical Instrument Suite · Botanical Futurism
            </div>
            <div className="text-sm font-bold text-[#E9E2D4]">
              {activeMod.name} ({activeMod.instrument})
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {LAB_ENVIRONMENTS.map((env) => {
            const Icon = env.icon;
            const active = activeDiscipline === env.id;
            return (
              <button
                key={env.id}
                type="button"
                onClick={() => {
                  setActiveDiscipline(env.id);
                  onSelectModule?.(env.id);
                }}
                className={`px-2.5 py-1 rounded-[3px] text-[11px] font-semibold flex items-center gap-1.5 border cursor-pointer ${
                  active
                    ? 'bg-[#30463F] border-[#A6A98C] text-[#E9E2D4]'
                    : 'bg-[#223833] border-[#30463F] text-[#A6A98C] hover:text-[#E9E2D4]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{env.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 7-Stage Laboratory Workflow Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
        {TRACE_WORKFLOW_STAGES.map((stage, idx) => {
          const reached = idx <= currentStage;
          return (
            <div
              key={stage.id}
              className={`px-2.5 py-2 rounded-[3px] border text-[10.5px] ${
                reached
                  ? 'bg-[#30463F] border-[#638174] text-[#E9E2D4]'
                  : 'bg-[#142321] border-[#293D37] text-[#8DA096]'
              }`}
            >
              <div className="font-mono text-[9.5px] text-[#BE967E]">STEP {idx + 1}</div>
              <div className="font-semibold truncate">{stage.label}</div>
            </div>
          );
        })}
      </div>

      {/* Grounded Instrument Readouts */}
      {!telemetry.hasRecordedData ? (
        <div className="p-4 rounded-[4px] bg-[#223833] border border-[#638174] text-xs text-[#E9E2D4] flex items-center justify-between gap-3">
          <span>{telemetry.notice}</span>
          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#182B29] border border-[#30463F] text-[#A6A98C] shrink-0">
            STRICT DATA GROUNDING
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Spectral Analysis */}
          <div className="lg:col-span-1 p-3 rounded-[4px] bg-[#132220] border border-[#30463F] space-y-2">
            <div className="text-[11px] font-bold text-[#A6A98C] uppercase tracking-wider">
              Spectral Analysis (nm)
            </div>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={telemetry.spectralSeries}>
                  <CartesianGrid stroke="#293D37" strokeDasharray="3 3" />
                  <XAxis dataKey="wavelengthNm" stroke="#A6A98C" fontSize={10} />
                  <YAxis stroke="#A6A98C" fontSize={10} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#182B29',
                      borderColor: '#638174',
                      color: '#E9E2D4',
                      fontSize: '11px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="intensity"
                    stroke="#A6A98C"
                    fill="#30463F"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Elemental Composition (EDS) */}
          <div className="p-3 rounded-[4px] bg-[#E9E2D4] text-[#182B29] border border-[#A6A98C] space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#30463F]">
              Elemental Composition (EDS)
            </div>
            <div className="divide-y divide-[#CFC6B4] text-xs font-mono">
              {telemetry.elementalComposition.map((row) => (
                <div key={row.element} className="py-1.5 flex items-center justify-between">
                  <span className="font-bold">{row.element}</span>
                  <span>{row.weightPercent}% w/w</span>
                </div>
              ))}
            </div>
          </div>

          {/* Energetic / Arcane Signature */}
          <div className="p-3 rounded-[4px] bg-[#132220] border border-[#30463F] space-y-2 flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#A6A98C] uppercase tracking-wider">
              Energetic Resonance Lattice
            </div>
            <div className="flex items-center justify-center py-2">
              <svg width="140" height="120" viewBox="0 0 140 120" aria-label="Energetic signature lattice">
                <circle cx="70" cy="60" r="46" stroke="#30463F" fill="none" strokeWidth="1" />
                <circle cx="70" cy="60" r="28" stroke="#638174" fill="none" strokeWidth="1" />
                <polygon
                  points={telemetry.energeticHarmonic
                    .map((val, idx) => {
                      const angle = (idx / telemetry.energeticHarmonic.length) * Math.PI * 2 - Math.PI / 2;
                      const r = 16 + val * 30;
                      return `${(70 + Math.cos(angle) * r).toFixed(1)},${(60 + Math.sin(angle) * r).toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="#638174"
                  fillOpacity="0.35"
                  stroke="#A6A98C"
                  strokeWidth="1.5"
                />
              </svg>
            </div>
            <div className="text-[10px] font-mono text-[#A6A98C] truncate">
              {telemetry.notice}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
