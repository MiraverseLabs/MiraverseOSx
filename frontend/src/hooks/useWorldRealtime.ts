import { useEffect, useState } from 'react';
import {
  worldRealtime,
  type ActivityResultPayload,
  type CorrespondencePayload,
  type NotificationPayload,
  type RealtimeConnectionState,
  type WorldEventPayload,
  type WorldTickPayload,
} from '../services/worldRealtimeClient';

export interface UseWorldRealtimeOptions {
  autoConnect?: boolean;
  onWorldTick?: (payload: WorldTickPayload) => void;
  onWorldEvent?: (payload: WorldEventPayload) => void;
  onCorrespondence?: (payload: CorrespondencePayload) => void;
  onNotification?: (payload: NotificationPayload) => void;
  onActivityResult?: (payload: ActivityResultPayload) => void;
}

export function useWorldRealtime(options: UseWorldRealtimeOptions = {}) {
  const {
    autoConnect = true,
    onWorldTick,
    onWorldEvent,
    onCorrespondence,
    onNotification,
    onActivityResult,
  } = options;

  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>(
    () => worldRealtime.getConnectionState(),
  );
  const [lastTick, setLastTick] = useState<WorldTickPayload | null>(null);
  const [lastEvent, setLastEvent] = useState<WorldEventPayload | null>(null);

  useEffect(() => {
    const offState = worldRealtime.onStateChange(setConnectionState);
    const offTick = worldRealtime.onWorldTick((payload) => {
      setLastTick(payload);
      onWorldTick?.(payload);
    });
    const offEvent = worldRealtime.onWorldEvent((payload) => {
      setLastEvent(payload);
      onWorldEvent?.(payload);
    });
    const offCorr = onCorrespondence ? worldRealtime.onCorrespondence(onCorrespondence) : () => {};
    const offNotif = onNotification ? worldRealtime.onNotification(onNotification) : () => {};
    const offAct = onActivityResult ? worldRealtime.onActivityResult(onActivityResult) : () => {};

    if (autoConnect) {
      void worldRealtime.connect();
    }

    return () => {
      offState();
      offTick();
      offEvent();
      offCorr();
      offNotif();
      offAct();
    };
  }, [autoConnect, onWorldTick, onWorldEvent, onCorrespondence, onNotification, onActivityResult]);

  return {
    connectionState,
    isConnected: connectionState === 'connected',
    lastTick,
    lastEvent,
    reportActivityResult: worldRealtime.reportActivityResult.bind(worldRealtime),
  };
}
