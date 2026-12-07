/**
 * Autonomous in-browser API interceptor for DGAOS and TRACE.
 * Intercepts `/api/records` and `/api/comms` so that all laboratory stations,
 * forensic tools, evidence custody, case registry, and communications work
 * 100% client-side with zero external terminal or backend servers required.
 */

import { traceDurableStore } from './traceDurableStore';
import { templates, type LabRecord } from '../lib/records';
import { PHONE_CONTACTS } from '../lib/phone-data';
import { INITIAL_CHANNELS, INITIAL_CHANNEL_MESSAGES } from '../lib/comms-channels-data';
import { initDGAStore, runCommsCommand, getDGAState } from '../lib/dga-store';
import { hasRequiredClearance, resolveDGAAuthority } from '../lib/dga-permissions';
import type { Classification } from '../lib/dga-types';

let isInterceptorInstalled = false;

export function installDgaosApiInterceptor(): void {
  if (isInterceptorInstalled || typeof window === 'undefined') return;
  isInterceptorInstalled = true;

  // Initialize store in the background
  traceDurableStore.init();

  const originalFetch = window.fetch;

  window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    // --- 1. /api/records ---
    if (urlStr.includes('/api/records')) {
      await traceDurableStore.init();
      return handleRecordsRequest(urlStr, init);
    }

    // --- 2. /api/comms ---
    if (urlStr.includes('/api/comms')) {
      return handleCommsRequest(urlStr, init);
    }

    // Normal network fetch for everything else
    return originalFetch.call(window, input, init);
  };
}

async function handleRecordsRequest(urlStr: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const url = new URL(urlStr, window.location.origin);
  const actionParam = url.searchParams.get('action');

  if (method === 'GET') {
    if (actionParam === 'templates') {
      return Response.json(templates, { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (actionParam === 'attachments') {
      const recordId = url.searchParams.get('recordId');
      const filtered = recordId ? traceDurableStore.getRecord(recordId)?.data.attachmentPayloads || [] : [];
      return Response.json(filtered, { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    // Return all records
    const all = traceDurableStore.getRecords();
    return Response.json(all, { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  if (method === 'POST') {
    try {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      const { action, id, revision } = body;
      const d = body.data || {};

      // 1. Create record
      if (action === 'create') {
        const kind = body.kind;
        const prefixMap: Record<string, string> = { case: 'FS', evidence: 'EV', examination: 'EX', report: 'RP' };
        const prefix = prefixMap[kind] || 'REC';
        const newId = `${prefix}-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

        let caseId = body.caseId || null;
        let data: Record<string, any> = { title: d.title?.trim() || 'Untitled', tags: d.tags || [] };

        if (kind === 'case') {
          data = {
            ...data,
            summary: d.summary || '',
            submitter: d.submitter || 'Investigator',
            module: d.module || 'trace',
            category: d.category || 'General examination',
            priority: d.priority === 'Priority' ? 'Priority' : 'Routine',
            status: d.status || 'Active',
          };
        } else if (kind === 'evidence') {
          data = {
            ...data,
            type: d.type || 'Physical artifact',
            description: d.description || '',
            seal: d.seal || 'Intact',
            location: d.location || 'Secure Storage',
            custodian: d.custodian || 'TRACE Evidence Officer',
            attachments: [],
            custody: [
              {
                at: new Date().toISOString(),
                from: d.from || 'Investigator',
                to: d.custodian || 'TRACE Evidence Officer',
                location: d.location || 'Secure Storage',
                seal: d.seal || 'Intact',
                reason: 'Initial intake',
              },
            ],
          };
        } else if (kind === 'examination') {
          data = {
            ...data,
            evidenceId: d.evidenceId || '',
            module: d.module || 'trace',
            method: d.method || 'Comparative microscopy',
            analyst: d.analyst || 'Lab analyst',
            templateId: d.templateId || '',
            worksheetValues: d.worksheetValues || {},
            status: 'Planned',
            observations: '',
            conclusion: '',
            limitations: '',
            suggestions: [],
            history: [],
          };
        } else if (kind === 'report') {
          data = {
            ...data,
            examinationId: d.examinationId || '',
            author: d.author || 'Lab analyst',
            summary: d.summary || '',
            limitations: d.limitations || '',
            status: 'Draft',
            history: [],
            examinationSnapshot: d.examinationSnapshot || {},
          };
        }

        const newRecord: LabRecord = {
          id: newId,
          kind,
          caseId,
          revision: 1,
          created: new Date().toISOString(),
          data,
        };

        await traceDurableStore.saveRecord(newRecord);
        return Response.json(newRecord, { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      // 2. Autosave Draft
      if (action === 'autosave-draft') {
        const examId = body.id;
        await traceDurableStore.saveDraft({
          id: examId,
          caseId: body.caseId || 'UNKNOWN',
          kind: body.kind || 'examination',
          data: d,
          worksheetValues: body.worksheetValues,
          updatedAt: new Date().toISOString(),
        });
        return Response.json({ success: true, id: examId, status: 'Draft Saved' }, { status: 200 });
      }

      // 3. Finalize Examination (Stage B)
      if (action === 'finalize-examination') {
        const report = await traceDurableStore.finalizeExamination(
          body.id,
          d.analyst || 'Lab analyst',
          d.conclusion || '',
          d.limitations || ''
        );
        return Response.json(report, { status: 200 });
      }

      // 4. Transmit Findings (Stage C)
      if (action === 'transmit-findings') {
        const result = await traceDurableStore.transmitFindings(
          body.reportId,
          body.authorizedBy || 'Authorized Investigator',
          body.dgaCaseId
        );
        return Response.json(result, { status: 200 });
      }

      // 5. Existing record modifications
      const record = traceDurableStore.getRecord(id || body.recordId);
      if (!record) {
        return Response.json({ error: `Record ${id} not found.` }, { status: 404 });
      }

      let data = { ...record.data };

      if (action === 'upload-attachment') {
        if(record.kind!=='evidence')throw new Error('Attach photos to an evidence record.');
        if(typeof body.data!=='string'||!/^data:image\/(png|jpeg|webp);base64,/.test(body.data))throw new Error('Use a PNG, JPEG or WebP image.');
        if(body.data.length>7*1024*1024)throw new Error('Photo exceeds the 5 MB upload limit.');
        const attachment={id:crypto.randomUUID(),record_id:record.id,filename:String(body.filename||'Evidence photo'),mime_type:body.mimeType,data:body.data,size:Math.floor(body.data.split(',')[1].length*3/4),uploaded_at:new Date().toISOString()};
        data.attachmentPayloads=[...(data.attachmentPayloads||[]),attachment];
        data.attachments=[...(data.attachments||[]),{id:attachment.id,filename:attachment.filename,mimeType:attachment.mime_type}];
      } else if(action==='delete-attachment') {
        if(!(data.attachmentPayloads||[]).some((a:any)=>a.id===body.attachmentId))throw new Error('Photo not found.');
        data.attachmentPayloads=data.attachmentPayloads.filter((a:any)=>a.id!==body.attachmentId);
        data.attachments=(data.attachments||[]).filter((a:any)=>a.id!==body.attachmentId);
      } else if (action === 'transfer' && record.kind === 'evidence') {
        data = {
          ...data,
          custodian: d.to,
          location: d.location,
          seal: d.seal,
          custody: [
            ...(data.custody || []),
            {
              at: new Date().toISOString(),
              from: data.custodian,
              to: d.to,
              location: d.location,
              reason: d.reason,
              seal: d.seal,
            },
          ],
        };
      } else if (action === 'examine' && record.kind === 'examination') {
        data = {
          ...data,
          observations: d.observations ?? data.observations,
          conclusion: d.conclusion ?? data.conclusion,
          limitations: d.limitations ?? data.limitations,
          status: d.status === 'Completed' ? 'Completed' : 'In progress',
          templateId: d.templateId !== undefined ? d.templateId : data.templateId,
          worksheetValues: d.worksheetValues !== undefined ? d.worksheetValues : data.worksheetValues,
        };
      } else if (action === 'reopen-examination' && record.kind === 'examination') {
        data = {
          ...data,
          status: 'In progress',
          history: [
            ...(data.history || []),
            {
              action: 'reopened',
              reason: d.reason || 'Reopened for additional analysis',
              reopenedBy: d.reopenedBy || 'Lab analyst',
              at: new Date().toISOString(),
            },
          ],
        };
      } else if (action === 'report' && record.kind === 'report') {
        data = {
          ...data,
          status: d.status,
          history: [
            ...(data.history || []),
            {
              at: new Date().toISOString(),
              status: d.status,
              reviewer: d.reviewer,
              note: d.note,
            },
          ],
        };
      } else if (action === 'edit-report' && record.kind === 'report') {
        data = {
          ...data,
          summary: d.summary ?? data.summary,
          limitations: d.limitations ?? data.limitations,
        };
      } else if ((action === 'case-status' || action === 'sign-case') && record.kind === 'case') {
        data.status = d.status || data.status;
        if (d.primaryInvestigator) data.primaryInvestigator = d.primaryInvestigator;
        if (d.primaryInvestigatorSignature) data.primaryInvestigatorSignature = d.primaryInvestigatorSignature;
        if (d.acceptedAt) data.acceptedAt = d.acceptedAt;
      } else if (action === 'add-tag') {
        if (!data.tags) data.tags = [];
        if (!data.tags.includes(d.tag)) data.tags.push(d.tag);
      } else if (action === 'remove-tag') {
        if (data.tags) data.tags = data.tags.filter((t: string) => t !== d.tag);
      } else throw new Error(`Unsupported records action: ${action}`);

      const updatedRecord: LabRecord = {
        ...record,
        data,
        revision: record.revision + 1,
      };

      await traceDurableStore.saveRecord(updatedRecord);
      return Response.json(updatedRecord, { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch (err) {
      console.error('Error handling /api/records POST:', err);
      return Response.json({ error: err instanceof Error ? err.message : 'Unable to save record.' }, { status: 400 });
    }
  }

  return Response.json({ error: 'Method not allowed' }, { status: 405 });
}

async function handleCommsRequest(_url: string, init?: RequestInit): Promise<Response> {
  try {
    await initDGAStore();
    const method=(init?.method || 'GET').toUpperCase();
    let data;
    if(method==='GET') data=runCommsCommand('tick',{});
    else if(method==='POST') {
      const body=typeof init?.body==='string'?JSON.parse(init.body):{};
      data=runCommsCommand(body.action,body);
    } else return Response.json({error:'Method not allowed'},{status:405});
    const state=getDGAState();
    const auth=resolveDGAAuthority({profile:state.profile});
    const allowed=(m:{caseId?:string;classification?:string}) => {
      const c=state.cases.find(c=>c.id===m.caseId);
      return (!m.caseId||!!c&&hasRequiredClearance(auth,c.classification)) &&
        (!m.classification||hasRequiredClearance(auth,m.classification as Classification));
    };
    return Response.json({...data, messages:data.messages.filter(allowed),
      contacts:data.contacts.filter(c=>auth.clearanceLevel>=5||!/blackout/i.test(c.name+' '+c.title)),
      events:data.events.filter(e=>allowed(e.action)),pending:undefined});
  } catch(error) {
    return Response.json({error:error instanceof Error?error.message:'Communications could not be saved.'},{status:400});
  }
}
