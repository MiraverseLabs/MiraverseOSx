'use client';

import React, { useState } from 'react';
import {
  Mail,
  Radio,
  PhoneCall,
  Users,
  Shield,
  Sparkles,
  Phone,
  Voicemail
} from 'lucide-react';
import { DgaDepartmentChannels } from './dga-department-channels';
import { DgaPhoneConsole } from '../phone/dga-phone-console';
import { ContactManager } from './contact-manager';
import { MessageEventBuilder } from './message-builder';
import { MailDesk } from './mail-desk';
import { professionalWorkOf } from '@/lib/agency-records';
import type { DGAState } from '@/lib/dga-types';
import { DGACommunication, DGACase } from '@/lib/dga-types';

interface DgaCommsHubProps {
  state: DGAState;
  nativeNotice?:string;
  messages: DGACommunication[];
  cases: DGACase[];
  onOpenCase?: (caseId: string) => void;
  onNavigateTab?: (tab: string) => void;
  initialMode?: 'mail' | 'channels' | 'phone' | 'roster' | 'contacts' | 'builder';
}

export function DgaCommsHub({
  messages,
  state,
  nativeNotice,
  cases,
  onOpenCase,
  onNavigateTab,
  initialMode = 'mail'
}: DgaCommsHubProps) {
  const [activeMode, setActiveMode] = useState<'mail' | 'channels' | 'phone' | 'roster' | 'contacts' | 'builder'>(initialMode);
  const [composeRecipient,setComposeRecipient]=useState('');
  const personnel=professionalWorkOf(state).native?.personnel || [];
  const unreadMails = messages.filter((m) => !m.read).length;

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f0eff5] text-[#1f1e30] overflow-hidden select-none font-sans">
      {/* TOP COMMUNICATIONS MASTER NAVIGATION STRIP */}
      <div className="min-h-11 bg-white border-b border-[#cfcddb] px-4 py-2 flex flex-wrap gap-3 items-center justify-between shrink-0 shadow-2xs">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-[#5d5a86]" />
          <span className="text-[12px] font-bold text-[#1f1e30] tracking-wide uppercase">
            AGENCY COMMUNICATIONS SUITE
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#f0eef6] text-[#4b4372] border border-[#cfcddb] font-semibold">
            NODE COMMS-HQ
          </span>
        </div>

        {/* Pillar Switcher Buttons */}
        <div className="flex flex-wrap items-center gap-1 bg-[#f0eef6] p-1 rounded border border-[#cfcddb]">
          <button
            onClick={() => setActiveMode('mail')}
            className={`px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === 'mail'
                ? 'bg-[#4b4372] text-white shadow-2xs font-bold'
                : 'text-[#555370] hover:text-[#1f1e30] hover:bg-[#e4e2ee]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Secure Cables</span>
            {unreadMails > 0 && (
              <span className="text-[9px] font-mono font-bold bg-purple-100 text-purple-900 px-1 py-0.2 rounded border border-purple-300">
                {unreadMails}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveMode('channels')}
            className={`px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === 'channels'
                ? 'bg-[#4b4372] text-white shadow-2xs font-bold'
                : 'text-[#555370] hover:text-[#1f1e30] hover:bg-[#e4e2ee]'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Department Channels</span>
          </button>

          <button
            onClick={() => setActiveMode('phone')}
            className={`px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === 'phone'
                ? 'bg-[#4b4372] text-white shadow-2xs font-bold'
                : 'text-[#555370] hover:text-[#1f1e30] hover:bg-[#e4e2ee]'
            }`}
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Phone & Voicemail</span>
          </button>

          <button
            onClick={() => setActiveMode('roster')}
            className={`px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === 'roster'
                ? 'bg-[#4b4372] text-white shadow-2xs font-bold'
                : 'text-[#555370] hover:text-[#1f1e30] hover:bg-[#e4e2ee]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Agent Coworker Roster</span>
          </button>
          <button type="button" onClick={() => setActiveMode('contacts')} className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${activeMode === 'contacts' ? 'bg-[#4b4372] text-white' : 'text-[#555370]'}`}>Contacts</button>
          <button type="button" onClick={() => setActiveMode('builder')} className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${activeMode === 'builder' ? 'bg-[#4b4372] text-white' : 'text-[#555370]'}`}>Builder</button>
        </div>
      </div>

      {/* PILLAR CONTENT */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activeMode === 'mail' && <MailDesk onOpenCase={onOpenCase} />}

        {activeMode === 'channels' && (
          <DgaDepartmentChannels onOpenCase={onOpenCase} onNavigateTab={onNavigateTab} />
        )}

        {activeMode === 'phone' && (
          <DgaPhoneConsole onOpenCase={onOpenCase} onNavigateTab={onNavigateTab} />
        )}

        {activeMode === 'contacts' && <ContactManager />}
        {activeMode === 'builder' && <MessageEventBuilder initialRecipient={composeRecipient} cases={cases} />}

        {activeMode === 'roster' && (
          <section className="overflow-auto p-4 space-y-3 dga-professional-desk" aria-label="Agency personnel roster">
            {nativeNotice&&<p role="status">{nativeNotice}</p>}
            <h2 className="text-lg font-bold">Agency Personnel · {personnel.length} authorized service records</h2>
            <p className="text-sm">Availability follows active duty orders. Live activity and energy are shown only for citizens linked to the Living World.</p>
            {!personnel.length&&<p>No native personnel are available at your service clearance. Open Service Records to review enrollment or retry the native connection.</p>}
            {personnel.map(({record,activity,energy,realm,isLivingCitizen,available})=><article key={record.id} className="dga-record-card">
              <h3 className="font-bold">{record.displayName}</h3><p>{record.rank} · {record.division}/{record.subunit} · {record.status}</p>
              <p className="text-sm">{realm} · {available?'Available for duty':'Assigned or unavailable'} · {record.citizenKey}</p>
              {isLivingCitizen?<p>Live activity: {activity} · Energy: {Math.round(energy||0)}</p>:<p className="text-sm">Service record only; no live population identity linked.</p>}
              {professionalWorkOf(state).native?.assignments.filter(a=>a.citizenKey===record.citizenKey&&a.status!=='approved').map(a=><p key={a.id} className="text-sm">{a.title} · {a.status.replaceAll('_',' ')}</p>)}
              <div className="dga-record-toolbar"><button type="button" onClick={()=>onNavigateTab?.('assignments')}>Open duty orders</button><button type="button" onClick={()=>{setComposeRecipient(record.displayName);setActiveMode('builder');}}>Compose service cable</button></div>
            </article>)}
          </section>
        )}
      </div>
    </div>
  );
}
