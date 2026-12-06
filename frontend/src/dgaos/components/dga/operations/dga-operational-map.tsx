'use client';

import React, { useMemo, useState } from 'react';
import { MapPin, Shield, Radio, Crown, Globe, AlertTriangle } from 'lucide-react';
import {
  MERIDION_REALMS,
  projectOperationalMarkers,
  type OperationalMarker,
} from '@/lib/dga-operational-map';
import { deriveInstitutionalWorldEvents } from '@/lib/dga-living-world-routines';

interface DgaOperationalMapProps {
  incidents: Array<{ id: string; location: string; description: string; priority: string; status: string }>;
  units: Array<{ id: string; callsign: string; agency: string; status: string; panic?: boolean }>;
  activityFeed?: Array<{ id: string; title: string; detail?: string; category?: string }>;
  onJumpToTab?: (tab: 'calls' | 'response' | 'scenarios') => void;
}

export function DgaOperationalMap({
  incidents,
  units,
  activityFeed = [],
  onJumpToTab,
}: DgaOperationalMapProps) {
  const [selectedRealm, setSelectedRealm] = useState<string>('OR');
  const [selectedMarker, setSelectedMarker] = useState<OperationalMarker | null>(null);

  const worldAdvisories = useMemo(
    () =>
      deriveInstitutionalWorldEvents({
        activeWorldEvents: activityFeed.slice(0, 4).map((a) => ({
          id: a.id,
          title: a.title,
          category: a.category || 'world',
        })),
      }),
    [activityFeed]
  );

  const markers = useMemo(
    () =>
      projectOperationalMarkers({
        incidents,
        units,
        advisories: worldAdvisories.map((w) => ({
          id: w.id,
          title: w.title,
          realm: w.realm,
          priority: w.priority,
        })),
      }),
    [incidents, units, worldAdvisories]
  );

  const realm = MERIDION_REALMS.find((r) => r.realmCode === selectedRealm) || MERIDION_REALMS[0];
  const realmMarkers = markers.filter((m) => m.realmCode === realm.realmCode);

  const markerStyle = (m: OperationalMarker) => {
    if (m.kind === 'unit') {
      return m.severity === 'panic'
        ? 'bg-[#824858] border-[#F4F0E9] text-[#F4F0E9]'
        : 'bg-[#344C5A] border-[#9CAEA5] text-[#F4F0E9]';
    }
    if (m.kind === 'advisory') {
      return 'bg-[#465444] border-[#D3CAB9] text-[#F4F0E9]';
    }
    return m.severity === 'critical'
      ? 'bg-[#7A2E3A] border-[#F4F0E9] text-white'
      : 'bg-[#8F652D] border-[#F4F0E9] text-white';
  };

  const openIncidents = incidents.filter((i) => i.status !== 'closed');
  const activeUnits = units.filter((u) => u.status !== 'off_duty');

  return (
    <div
      data-dga-theme="operations"
      className="bg-[#202B33] text-[#F4F0E9] border border-[#64828F] rounded-[4px] overflow-hidden dga-font-ui"
    >
      {/* Top Meridian Modern Status Strip */}
      <div className="px-4 py-2.5 bg-[#192229] border-b border-[#344C5A] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#9CAEA5]" />
          <span className="text-xs font-bold tracking-wider uppercase text-[#F4F0E9]">
            Operations Table // Interactive Realm Canvas
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span className="px-2 py-0.5 rounded bg-[#293843] border border-[#64828F] text-[#D3CAB9]">
            OPEN INCIDENTS: {openIncidents.length}
          </span>
          <span className="px-2 py-0.5 rounded bg-[#293843] border border-[#64828F] text-[#9CAEA5]">
            DUTY UNITS: {activeUnits.length}
          </span>
          {onJumpToTab && (
            <>
              <button
                type="button"
                onClick={() => onJumpToTab('calls')}
                className="px-2 py-0.5 rounded bg-[#344C5A] hover:bg-[#426072] text-[#F4F0E9] cursor-pointer"
              >
                Emergency Calls
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab('response')}
                className="px-2 py-0.5 rounded bg-[#344C5A] hover:bg-[#426072] text-[#F4F0E9] cursor-pointer"
              >
                Dispatch &amp; Radio
              </button>
            </>
          )}
        </div>
      </div>

      {/* 8-Realm Selector */}
      <div className="px-3 py-2 bg-[#25323B] border-b border-[#344C5A] flex flex-wrap gap-1.5">
        {MERIDION_REALMS.map((r) => {
          const count = markers.filter((m) => m.realmCode === r.realmCode).length;
          const active = r.realmCode === selectedRealm;
          return (
            <button
              key={r.realmCode}
              type="button"
              onClick={() => {
                setSelectedRealm(r.realmCode);
                setSelectedMarker(null);
              }}
              className={`px-2.5 py-1 rounded-[3px] text-[11px] font-semibold flex items-center gap-1.5 border cursor-pointer ${
                active
                  ? 'bg-[#344C5A] border-[#D3CAB9] text-[#F4F0E9]'
                  : 'bg-[#1C262E] border-[#344C5A] text-[#9CAEA5] hover:text-[#F4F0E9]'
              }`}
            >
              <span>{r.realmName}</span>
              {count > 0 && (
                <span className="px-1 rounded bg-[#202B33] text-[9.5px] font-mono text-[#D3CAB9]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Map Canvas + Right Coordination Strips */}
      <div className="grid grid-cols-1 lg:grid-cols-3">
        <div className="lg:col-span-2 relative min-h-[340px] bg-[#161F26] border-b lg:border-b-0 lg:border-r border-[#344C5A] overflow-hidden">
          <img
            src={realm.mapImageUrl}
            alt={`${realm.realmName} operational sector map`}
            className="w-full h-[340px] object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#161F26]/45 pointer-events-none"
          />

          {/* Realm Label Overlay */}
          <div className="absolute top-3 left-3 px-2.5 py-1.5 rounded-[3px] bg-[#192229] border border-[#64828F] text-[11px]">
            <div className="font-bold text-[#F4F0E9]">
              {realm.realmName} ({realm.realmCode}) · {realm.capitalHub}
            </div>
            <div className="text-[10px] text-[#9CAEA5]">Liaison: {realm.guardName}</div>
          </div>

          {/* Operational Markers */}
          {realmMarkers.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMarker(m)}
              style={{ left: `${m.xPct}%`, top: `${m.yPct}%` }}
              title={`${m.label} — ${m.detail}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded-[3px] border text-[10.5px] font-semibold flex items-center gap-1 shadow-md cursor-pointer ${markerStyle(
                m
              )}`}
            >
              {m.kind === 'unit' ? (
                <Radio className="w-3 h-3" />
              ) : m.kind === 'advisory' ? (
                <AlertTriangle className="w-3 h-3" />
              ) : (
                <MapPin className="w-3 h-3" />
              )}
              <span className="max-w-[120px] truncate">{m.label}</span>
            </button>
          ))}

          {selectedMarker && (
            <div className="absolute bottom-3 left-3 right-3 p-3 rounded-[3px] bg-[#192229] border border-[#D3CAB9] text-xs flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-[#F4F0E9]">{selectedMarker.label}</div>
                <div className="text-[11px] text-[#D3CAB9]">{selectedMarker.detail}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMarker(null)}
                className="px-2 py-1 rounded bg-[#344C5A] text-[10.5px] cursor-pointer"
              >
                Close
              </button>
            </div>
          )}
        </div>

        {/* Right Side: JDC + Royal Guard Liaison + World Monitor */}
        <div className="p-3 space-y-3 bg-[#1E2830] text-[11.5px]">
          <div className="p-2.5 rounded-[3px] bg-[#293843] border border-[#64828F] space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10.5px] text-[#D3CAB9]">
              <Shield className="w-3.5 h-3.5" />
              <span>Joint Defense Command</span>
            </div>
            <div className="text-[11px] text-[#F4F0E9]">
              Shield (SOC · RRB · PSD · ETG): <strong className="text-[#9CAEA5]">READY</strong>
            </div>
            <div className="text-[11px] text-[#F4F0E9]">
              Armed Forces (Land · Naval · Air · Cyber · Support):{' '}
              <strong className="text-[#9CAEA5]">PEER STANDBY</strong>
            </div>
          </div>

          <div className="p-2.5 rounded-[3px] bg-[#293843] border border-[#64828F] space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10.5px] text-[#D3CAB9]">
              <Crown className="w-3.5 h-3.5" />
              <span>Royal Guard Liaison (Voluntary)</span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[10.5px]">
              {MERIDION_REALMS.slice(0, 6).map((rg) => (
                <div key={rg.realmCode} className="truncate text-[#D3CAB9]">
                  • {rg.guardName}
                </div>
              ))}
            </div>
          </div>

          <div className="p-2.5 rounded-[3px] bg-[#293843] border border-[#64828F] space-y-1.5">
            <div className="font-bold uppercase tracking-wider text-[10.5px] text-[#D3CAB9]">
              World Monitor ({worldAdvisories.length})
            </div>
            {worldAdvisories.length === 0 ? (
              <div className="text-[11px] text-[#9CAEA5]">
                No active Living World operational advisories.
              </div>
            ) : (
              worldAdvisories.slice(0, 3).map((adv) => (
                <div key={adv.id} className="p-1.5 rounded bg-[#202B33] border border-[#344C5A]">
                  <div className="font-semibold text-[#F4F0E9] truncate">{adv.title}</div>
                  <div className="text-[10px] text-[#9CAEA5]">
                    {adv.realm} · {adv.recommendedDivision}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
