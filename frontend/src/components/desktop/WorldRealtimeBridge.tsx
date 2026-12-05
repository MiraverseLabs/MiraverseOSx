import React, { useCallback } from 'react';
import { Radio } from 'lucide-react';
import { useWorldRealtime } from '../../hooks/useWorldRealtime';
import { useToastStore } from '../../store/useToastStore';
import { useCommsStore } from '../../store/useCommsStore';
import type {
  ActivityResultPayload,
  CorrespondencePayload,
  NotificationPayload,
  WorldEventPayload,
} from '../../services/worldRealtimeClient';

/**
 * Connects the MiraverseOSx Desktop shell to the C# SignalR WorldHub (/hubs/world).
 * Delivers real-time world events, notifications, incoming AureMail correspondence,
 * and Phaser activity confirmations directly to Desktop toasts and stores.
 */
export default function WorldRealtimeBridge() {
  const handleWorldEvent = useCallback((payload: WorldEventPayload) => {
    useToastStore.getState().pushToast({
      title: payload.title || 'Meridion World Update',
      message: payload.description || 'A live civic event was recorded.',
      tone: 'info',
      duration: 4200,
    });
  }, []);

  const handleNotification = useCallback((payload: NotificationPayload) => {
    const tone = ['success', 'warning', 'danger', 'info'].includes(payload.severity)
      ? payload.severity
      : 'info';
    useToastStore.getState().pushToast({
      title: payload.title,
      message: payload.message,
      tone,
      duration: 4500,
    });
  }, []);

  const handleCorrespondence = useCallback((payload: CorrespondencePayload) => {
    try {
      useCommsStore.getState().deliverInstitutionalEmail?.({
        id: `RT-MAIL-${payload.timestampUnixMs}`,
        sender: payload.sender || 'Meridion Dispatch',
        senderAddress: `${(payload.sender || 'dispatch').toLowerCase().replace(/[^a-z0-9]+/g, '.')}@auremail.aure`,
        recipientAddress: 'citizen@auremail.aure',
        faction: payload.sender || 'Civic Network',
        subject: payload.subject || 'New Correspondence',
        body: payload.preview || 'Open AureMail to review this message.',
        time: 'Just now',
        read: false,
        folder: 'inbox',
        accountType: 'institutional',
        category: 'institution',
        linkedApp: payload.appId || 'mail',
        verifiedSender: true,
        institutionalSeal: 'SIGNALR-LIVE',
        attachment: null,
      });
    } catch {
      /* Non-fatal if store unavailable */
    }
    useToastStore.getState().pushToast({
      title: `New ${payload.channel || 'AureMail'} · ${payload.sender}`,
      message: payload.subject,
      tone: 'success',
      duration: 4500,
    });
  }, []);

  const handleActivityResult = useCallback((payload: ActivityResultPayload) => {
    useToastStore.getState().pushToast({
      title: 'Activity Synced to Living World',
      message: payload.summary || `${payload.activityId} (${payload.score}/100)`,
      tone: 'success',
      duration: 4000,
    });
  }, []);

  const { connectionState } = useWorldRealtime({
    autoConnect: true,
    onWorldEvent: handleWorldEvent,
    onNotification: handleNotification,
    onCorrespondence: handleCorrespondence,
    onActivityResult: handleActivityResult,
  });

  const live = connectionState === 'connected';
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold select-none"
      title={live ? 'Connected to C# SignalR WorldHub (/hubs/world)' : `SignalR status: ${connectionState}`}
      style={{
        background: live ? 'rgba(117,201,200,0.22)' : 'rgba(255,255,255,0.08)',
        color: live ? '#75C9C8' : 'rgba(255,255,255,0.65)',
        border: live ? '1px solid rgba(117,201,200,0.45)' : '1px solid rgba(255,255,255,0.14)',
      }}
    >
      <Radio size={10} className={live ? 'animate-pulse' : ''} />
      <span>{live ? 'Live' : 'Local'}</span>
    </span>
  );
}
