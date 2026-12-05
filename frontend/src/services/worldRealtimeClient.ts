import * as signalR from '@microsoft/signalr';

export type RealtimeConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface WorldTickPayload {
  runId: string;
  clock: Record<string, unknown>;
  date: string;
  livingCitizens: number;
  briefing?: unknown;
  timestampUnixMs: number;
}

export interface WorldEventPayload {
  runId: string;
  kind: string;
  title: string;
  description: string;
  characterId?: string | null;
  timestampUnixMs: number;
}

export interface CorrespondencePayload {
  channel: string;
  sender: string;
  subject: string;
  preview: string;
  appId?: string | null;
  timestampUnixMs: number;
}

export interface NotificationPayload {
  id: string;
  severity: string;
  title: string;
  message: string;
  appId?: string | null;
  timestampUnixMs: number;
}

export interface ActivityResultPayload {
  activityId: string;
  characterId?: string | null;
  completed: boolean;
  score: number;
  summary: string;
  metrics?: Record<string, unknown> | null;
  timestampUnixMs: number;
}

type Listener<T> = (payload: T) => void;

function resolveHubUrl(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:5005/hubs/world';
  const { protocol, hostname, port } = window.location;
  // Under Vite dev server (3000), use the Vite WebSocket proxy `/hubs/world`.
  if (port === '3000') return '/hubs/world';
  // Under Photino / port 5000 local host, connect directly to the embedded Kestrel SignalR port.
  if (protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1')) {
    return 'http://127.0.0.1:5005/hubs/world';
  }
  return '/hubs/world';
}

class WorldRealtimeClient {
  private connection: signalR.HubConnection | null = null;
  private state: RealtimeConnectionState = 'disconnected';
  private startPromise: Promise<void> | null = null;

  private readonly stateListeners = new Set<Listener<RealtimeConnectionState>>();
  private readonly tickListeners = new Set<Listener<WorldTickPayload>>();
  private readonly eventListeners = new Set<Listener<WorldEventPayload>>();
  private readonly correspondenceListeners = new Set<Listener<CorrespondencePayload>>();
  private readonly notificationListeners = new Set<Listener<NotificationPayload>>();
  private readonly activityListeners = new Set<Listener<ActivityResultPayload>>();

  public getConnectionState(): RealtimeConnectionState {
    return this.state;
  }

  private setState(next: RealtimeConnectionState) {
    if (this.state === next) return;
    this.state = next;
    for (const fn of this.stateListeners) fn(next);
  }

  private ensureConnection(): signalR.HubConnection {
    if (this.connection) return this.connection;
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(resolveHubUrl())
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    conn.onreconnecting(() => this.setState('reconnecting'));
    conn.onreconnected(() => this.setState('connected'));
    conn.onclose(() => this.setState('disconnected'));

    conn.on('WorldTick', (payload: WorldTickPayload) => {
      for (const fn of this.tickListeners) fn(payload);
    });
    conn.on('WorldEvent', (payload: WorldEventPayload) => {
      for (const fn of this.eventListeners) fn(payload);
    });
    conn.on('Correspondence', (payload: CorrespondencePayload) => {
      for (const fn of this.correspondenceListeners) fn(payload);
    });
    conn.on('Notification', (payload: NotificationPayload) => {
      for (const fn of this.notificationListeners) fn(payload);
    });
    conn.on('ActivityResult', (payload: ActivityResultPayload) => {
      for (const fn of this.activityListeners) fn(payload);
    });

    this.connection = conn;
    return conn;
  }

  public async connect(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const conn = this.ensureConnection();
    if (conn.state === signalR.HubConnectionState.Connected) {
      this.setState('connected');
      return true;
    }
    if (this.startPromise) {
      await this.startPromise;
      return this.state === 'connected';
    }
    this.setState('connecting');
    this.startPromise = conn
      .start()
      .then(() => {
        this.setState('connected');
      })
      .catch(() => {
        this.setState('disconnected');
      })
      .finally(() => {
        this.startPromise = null;
      });
    await this.startPromise;
    return this.state === 'connected';
  }

  public async disconnect(): Promise<void> {
    if (!this.connection) return;
    try {
      await this.connection.stop();
    } catch {
      /* Ignore stop errors */
    }
    this.setState('disconnected');
  }

  public async subscribeToRun(runId: string): Promise<void> {
    if (!runId) return;
    const ok = await this.connect();
    if (!ok || !this.connection) return;
    try {
      await this.connection.invoke('SubscribeToRun', runId);
    } catch {
      /* Non-fatal when offline */
    }
  }

  public async reportActivityResult(input: {
    activityId: string;
    characterId?: string | null;
    completed: boolean;
    score: number;
    summary: string;
    metrics?: Record<string, unknown>;
  }): Promise<ActivityResultPayload | null> {
    const ok = await this.connect();
    if (!ok || !this.connection) return null;
    try {
      return await this.connection.invoke<ActivityResultPayload>(
        'ReportActivityResult',
        input.activityId,
        input.characterId ?? null,
        input.completed,
        input.score,
        input.summary,
        input.metrics ?? null,
      );
    } catch {
      return null;
    }
  }

  public onStateChange(listener: Listener<RealtimeConnectionState>): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  public onWorldTick(listener: Listener<WorldTickPayload>): () => void {
    this.tickListeners.add(listener);
    return () => this.tickListeners.delete(listener);
  }

  public onWorldEvent(listener: Listener<WorldEventPayload>): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  public onCorrespondence(listener: Listener<CorrespondencePayload>): () => void {
    this.correspondenceListeners.add(listener);
    return () => this.correspondenceListeners.delete(listener);
  }

  public onNotification(listener: Listener<NotificationPayload>): () => void {
    this.notificationListeners.add(listener);
    return () => this.notificationListeners.delete(listener);
  }

  public onActivityResult(listener: Listener<ActivityResultPayload>): () => void {
    this.activityListeners.add(listener);
    return () => this.activityListeners.delete(listener);
  }
}

export const worldRealtime = new WorldRealtimeClient();
