'use client';

import { useEffect, useState } from 'react';
import { CommsSnapshot, CommsTrigger, DirectoryMessage, loadComms, saveComms } from '@/lib/comms-client';

const EMPTY: CommsSnapshot = { contacts: [], channels: [], messages: [], events: [] };

export function MessageEventBuilder({initialRecipient='',cases=[]}:{initialRecipient?:string;cases?:import('@/lib/dga-types').DGACase[]}) {
  const [data, setData] = useState<CommsSnapshot>(EMPTY);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<Partial<DirectoryMessage>>({ kind: 'cable', folder: 'drafts', senderName: 'Special Agent', priority: 'Routine',recipient:initialRecipient });
  const [event, setEvent] = useState<Partial<CommsTrigger>>({
    name: 'Reply creates a follow-up',
    triggerType: 'reply',
    delaySeconds: 15,
    enabled: true,
    action: { kind: 'cable', senderName: 'Desk', subject: 'Follow-up', body: 'Received. Standing by for the next instruction.' }
  });

  const refresh = () => loadComms().then(setData).catch((error) => setNotice(error.message));
  useEffect(() => { void refresh(); }, []);

  const saveDraft = async (sendNow: boolean) => {
    const snapshot = await saveComms(sendNow ? 'send' : 'save-message', { message: { ...draft, folder: sendNow ? 'sent' : draft.folder==='templates'?'templates':'drafts' } });
    setData(snapshot);
    setDraft(sendNow?{kind:'cable',folder:'drafts',recipient:initialRecipient,senderName:'Special Agent',priority:'Routine'}:snapshot.messages.find(m=>m.id===draft.id||m.body===draft.body&&m.subject===draft.subject)||draft);
    setNotice(sendNow ? 'Message stored in Sent.' : 'Draft stored.');
  };

  const saveEvent = async () => {
    if (!event.name?.trim() || !event.action?.body?.trim()) return setNotice('A trigger needs a name and the message it will create.');
    const snapshot = await saveComms('save-event', { event });
    setData(snapshot);
    setNotice(event.triggerType === 'delay' ? 'Delay trigger queued.' : 'Reply trigger saved. A reply to that contact will create the follow-up.');
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f0eff5]">
      <div>
        <div className="font-bold text-sm">Message and event builder</div>
        <p className="text-[12px] text-[#5c5a74]">Templates, drafts, and triggers live in the communications database.</p>
      </div>
      {notice && <div className="text-[12px] bg-[#e7f3ec] border border-[#b7d7c4] px-2 py-1">{notice}</div>}
      <section className="bg-white border border-[#d9d7e4] rounded p-3 space-y-2 max-w-3xl">
        <div className="text-[12px] font-bold">Message</div>
        <div className="flex gap-2">
          <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as DirectoryMessage['kind'] })} className="border border-[#d0cedc] rounded px-2 py-1 text-[12px] bg-white">
            <option value="cable">Cable</option>
            <option value="channel">Channel</option>
            <option value="voicemail">Voicemail</option>
          </select>
          <select value={draft.contactId || ''} onChange={(e) => {
            const contact = data.contacts.find((item) => item.id === e.target.value);
            setDraft({ ...draft, contactId: contact?.id, recipient: contact?.email || contact?.name || '', threadId: contact ? `thr-${contact.id}` : draft.threadId });
          }} className="border border-[#d0cedc] rounded px-2 py-1 text-[12px] bg-white flex-1">
            <option value="">Choose contact</option>
            {data.contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
          </select>
        </div>
        <label className="text-sm block">Saved draft or template<select aria-label="Saved draft or template" value={draft.id||''} onChange={e=>{const item=data.messages.find(m=>m.id===e.target.value);if(item)setDraft(item);else setDraft({kind:'cable',folder:'drafts',senderName:'Special Agent',recipient:initialRecipient});}} className="w-full border rounded p-2"><option value="">New message</option>{data.messages.filter(m=>['drafts','templates'].includes(m.folder)).map(m=><option key={m.id} value={m.id}>{m.subject} · {m.folder}</option>)}</select></label>
        <label className="text-sm block">Recipient<input aria-label="Cable recipient" value={draft.recipient||''} onChange={e=>setDraft({...draft,recipient:e.target.value})} className="w-full border rounded p-2"/></label>
        <label className="text-sm block">Linked case<select aria-label="Cable linked case" value={draft.caseId||''} onChange={e=>setDraft({...draft,caseId:e.target.value||undefined})} className="w-full border rounded p-2"><option value="">Agency correspondence</option>{cases.map(c=><option key={c.id} value={c.id}>{c.id} · {c.title}</option>)}</select></label>
        <label className="text-sm"><input type="checkbox" checked={draft.folder==='templates'} onChange={e=>setDraft({...draft,folder:e.target.checked?'templates':'drafts'})}/> Save as reusable template</label>
        <input value={draft.subject || ''} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} placeholder="Subject" className="w-full border border-[#d0cedc] rounded px-2 py-1.5 text-[13px]" />
        <textarea value={draft.body || ''} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="Message" className="w-full min-h-24 border border-[#d0cedc] rounded px-2 py-1.5 text-[13px]" />
        <div className="flex gap-2">
          <button type="button" onClick={() => void saveDraft(false).catch(error => setNotice(error.message))} className="h-8 px-3 rounded border border-[#d0cedc] text-[12px] font-bold cursor-pointer">Save draft</button>
          <button type="button" onClick={() => void saveDraft(true).catch(error => setNotice(error.message))} className="h-8 px-3 rounded bg-[#2c2b3e] text-white text-[12px] font-bold cursor-pointer">Send</button>
        </div>
        <div className="text-[11px] text-[#5c5a74]">Templates: {data.messages.filter((item) => item.folder === 'templates').map((item) => item.subject).join(' · ') || 'none yet'}</div>
      </section>
      <section className="bg-white border border-[#d9d7e4] rounded p-3 space-y-2 max-w-3xl">
        <div className="text-[12px] font-bold">Trigger</div>
        <input value={event.name || ''} onChange={(e) => setEvent({ ...event, name: e.target.value })} placeholder="Trigger name" className="w-full border border-[#d0cedc] rounded px-2 py-1.5 text-[13px]" />
        <div className="flex gap-2">
          <select value={event.triggerType} onChange={(e) => setEvent({ ...event, triggerType: e.target.value as CommsTrigger['triggerType'] })} className="border border-[#d0cedc] rounded px-2 py-1 text-[12px] bg-white">
            <option value="reply">When they are replied to</option>
            <option value="keyword">When a keyword is sent</option>
            <option value="delay">After a delay</option>
          </select>
          <input type="number" min={0} value={event.delaySeconds || 0} onChange={(e) => setEvent({ ...event, delaySeconds: Number(e.target.value) })} className="w-24 border border-[#d0cedc] rounded px-2 py-1 text-[12px]" title="Delay in seconds" />
          <select value={event.matchContactId || ''} onChange={(e) => setEvent({ ...event, matchContactId: e.target.value })} className="border border-[#d0cedc] rounded px-2 py-1 text-[12px] bg-white flex-1">
            <option value="">Any contact</option>
            {data.contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
          </select>
        </div>
        {event.triggerType === 'keyword' && (
          <input value={event.matchKeyword || ''} onChange={(e) => setEvent({ ...event, matchKeyword: e.target.value })} placeholder="Keyword" className="w-full border border-[#d0cedc] rounded px-2 py-1.5 text-[13px]" />
        )}
        <textarea value={event.action?.body || ''} onChange={(e) => setEvent({ ...event, action: { ...event.action!, body: e.target.value } })} placeholder="Message this trigger creates" className="w-full min-h-20 border border-[#d0cedc] rounded px-2 py-1.5 text-[13px]" />
        <button type="button" onClick={() => void saveEvent().catch(error => setNotice(error.message))} className="h-8 px-3 rounded bg-[#2c2b3e] text-white text-[12px] font-bold cursor-pointer">Save trigger</button>
        <ul className="text-[12px] space-y-1">
          {data.events.map((item) => (
            <li key={item.id}>{item.name} · {item.triggerType} · {item.delaySeconds}s</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
