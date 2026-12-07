'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import MiniSearch from 'minisearch';
import { Search, X, FolderLock, Globe, AppWindow } from 'lucide-react';
import type { AgencyRecord } from '@/lib/agency-records';
import type {
  DGACase,
  DGAEntityLocation,
  DGAEntityOrganization,
  DGAEntityPerson,
} from '@/lib/dga-types';
import type { DGAAuthorityContext } from '@/lib/dga-permissions';
import {
  getAuthorizedWorkstationApps,
  type DgaWorkstationAppId,
} from '@/lib/dga-workstation-store';

interface SearchDoc {
  id: string;
  kind: 'app' | 'case' | 'person' | 'org' | 'location' | 'record';
  recordId?:string;
  contextId?:string;
  title: string;
  subtitle: string;
  keywords: string;
  targetApp: DgaWorkstationAppId;
  caseId?: string;
}

interface DgaGlobalSearchProps {
  records?:AgencyRecord[];
  onSelectRecord?:(id:string)=>void;
  isOpen: boolean;
  onClose: () => void;
  authority: DGAAuthorityContext;
  cases: DGACase[];
  people: DGAEntityPerson[];
  organizations: DGAEntityOrganization[];
  locations: DGAEntityLocation[];
  onLaunchApp: (appId: DgaWorkstationAppId,contextId?:string) => void;
  onSelectCase: (caseId: string) => void;
}

export function DgaGlobalSearch({
  records=[],
  onSelectRecord,
  isOpen,
  onClose,
  authority,
  cases,
  people,
  organizations,
  locations,
  onLaunchApp,
  onSelectCase,
}: DgaGlobalSearchProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const docs = useMemo<SearchDoc[]>(() => {
    const list: SearchDoc[] = [];

    for (const app of getAuthorizedWorkstationApps(authority)) {
      list.push({
        id: `app:${app.id}`,
        kind: 'app',
        title: app.label,
        subtitle: `${app.category} · ${app.description}`,
        keywords: `${app.shortLabel} ${app.title}`,
        targetApp: app.id,
      });
    }

    // Only authorized cases (already filtered by clearance & authorization)
    for (const c of cases) {
      const evidenceTitles = (c.evidence || []).map((e) => e.title).join(' ');
      const peopleNames = (c.people || []).map((p) => p.name).join(' ');
      list.push({
        id: `case:${c.id}`,
        kind: 'case',
        title: `${c.id} · ${c.title}`,
        subtitle: `${c.status} · ${c.leadSystem} · ${c.classification}`,
        keywords: `${evidenceTitles} ${peopleNames} ${c.incidentLocationText || ''} ${c.department || ''}`,
        targetApp: 'cases',
        caseId: c.id,
      });
    }

    for(const record of records.filter(r=>r.kind!=='case')) list.push({id:`record:${record.id}`,kind:'record',recordId:record.id,title:record.title,subtitle:`${record.kind} · ${record.source} · ${record.classification}`,keywords:record.content,targetApp:record.kind==='duty'?'assignments':'cases',caseId:record.caseId});

    if (authority.isAuthorizedAgent) {
      for (const p of people) {
        if (!authority.canManageAgencyWorld && /blackout/i.test(`${p.affiliation} ${p.role}`)) {
          continue;
        }
        list.push({
          id: `person:${p.id}`,
          kind: 'person',
          title: p.name,
          subtitle: `${p.role} · ${p.affiliation}`,
          keywords: p.bio || '',
          targetApp: 'world',contextId:p.id,
        });
      }
      for (const o of organizations) {
        if (!authority.canManageAgencyWorld && /blackout/i.test(`${o.name} ${o.type}`)) {
          continue;
        }
        list.push({
          id: `org:${o.id}`,
          kind: 'org',
          title: o.name,
          subtitle: `${o.type} · ${o.overview}`,
          keywords: '',
          targetApp: 'world',contextId:o.id,
        });
      }
      for (const loc of locations) {
        list.push({
          id: `loc:${loc.id}`,
          kind: 'location',
          title: loc.name,
          subtitle: `${loc.type} · ${loc.description}`,
          keywords: '',
          targetApp: 'world',contextId:loc.id,
        });
      }
    }

    return list;
  }, [authority, cases, people, organizations, locations, records]);

  const index = useMemo(() => {
    const ms = new MiniSearch<SearchDoc>({
      fields: ['title', 'subtitle', 'keywords'],
      storeFields: ['id', 'kind', 'title', 'subtitle', 'targetApp', 'caseId', 'recordId', 'contextId'],
      searchOptions: { prefix: true, fuzzy: 0.2 },
    });
    ms.addAll(docs);
    return ms;
  }, [docs]);

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) return docs.slice(0, 10);
    return index.search(q).slice(0, 14) as unknown as SearchDoc[];
  }, [query, docs, index]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global DGAOS Search"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 flex items-start justify-center pt-16 px-4 dga-font-ui"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#181B20] border border-[#4E626F] rounded-[6px] shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden text-[#DCE1E4]"
      >
        <div className="px-4 py-3 border-b border-[#303740] flex items-center gap-2.5 bg-[#1B1F26]">
          <Search className="w-4 h-4 text-[#B4A99A] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search authorized cases, personnel, world entities, or applications..."
            className="flex-1 bg-transparent text-[13px] text-[#F4F0E9] placeholder-[#8C96A0] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="p-1 rounded-[3px] text-[#B4A99A] hover:text-white hover:bg-[#303740] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto dga-scroll divide-y divide-[#252B34]">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-[#8C96A0]">
              No matching authorized records found.
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if(item.recordId) onSelectRecord?.(item.recordId);
                  else if (item.caseId) onSelectCase(item.caseId);
                  else onLaunchApp(item.targetApp,item.contextId);
                  onClose();
                }}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#242A33] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[#B4A99A] shrink-0">
                    {item.kind === 'case' ? (
                      <FolderLock className="w-4 h-4" />
                    ) : item.kind === 'app' ? (
                      <AppWindow className="w-4 h-4" />
                    ) : (
                      <Globe className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#F4F0E9] truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#9BA3AC] truncate">{item.subtitle}</div>
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded-[2px] bg-[#222730] border border-[#303740] text-[#B4A99A] shrink-0">
                  {item.kind}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
