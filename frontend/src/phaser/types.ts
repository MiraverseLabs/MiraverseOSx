import type Phaser from 'phaser';

export type ParticipationMode = 'simulated' | 'guided' | 'hands_on';

export interface GuidedDecisionChoice {
  id: string;
  label: string;
  effectNote: string;
  scoreDelta: number;
  syncDelta?: number;
  staminaDelta?: number;
}

export interface GuidedDecisionStep {
  id: string;
  prompt: string;
  choices: GuidedDecisionChoice[];
}

export interface PhaserActivityOutcome {
  activityId: string;
  completed: boolean;
  score: number;
  summary: string;
  participationMode?: ParticipationMode;
  metrics?: Record<string, any>;
}

export interface PhaserActivityBridge {
  emitProgress: (progressPct: number, statusText?: string) => void;
  emitOutcome: (outcome: PhaserActivityOutcome) => void;
  saveSnapshot?: (snapshot: Record<string, unknown>) => void;
  loadSnapshot?: () => Record<string, unknown> | null;
  reducedMotion?: boolean;
}

export interface PhaserActivityDefinition<TData = Record<string, unknown>> {
  id: string;
  title: string;
  subtitle: string;
  width: number;
  height: number;
  backgroundColor: string;
  supportedModes?: ParticipationMode[];
  guidedSteps?: GuidedDecisionStep[];
  simulateOutcome?: (initialData?: TData) => PhaserActivityOutcome;
  createScene: (bridge: PhaserActivityBridge, initialData?: TData) => Phaser.Scene;
}
