import Phaser from 'phaser';
import type { PhaserActivityBridge, PhaserActivityDefinition } from '../types';

export interface PerformanceAuditionData {
  auditionTitle?: string;
  organizationName?: string;
  discipline?: string;
}

/**
 * Reusable Phaser 4 Stage Cue & Audition Scene.
 * Used for Open Call Casting auditions, live music/theatre cues, and runway walks.
 * Click or press SPACE when the harmonic ring aligns with the golden cue zone.
 */
export const PERFORMANCE_AUDITION_ACTIVITY: PhaserActivityDefinition<PerformanceAuditionData> = {
  id: 'entertainment-performance-audition',
  title: 'Live Stage Audition & Cue Evaluation',
  subtitle: 'Click the stage or press SPACE as each spotlight ring crosses the golden cue zone (5 cues).',
  width: 720,
  height: 360,
  backgroundColor: '#161124',
  supportedModes: ['simulated', 'guided', 'hands_on'],
  guidedSteps: [
    {
      id: 'audition-approach',
      prompt: 'Choose your audition interpretation:',
      choices: [
        { id: 'composed', label: 'Composed Technical Delivery', effectNote: '+10 Consistency, +8 Sync', scoreDelta: 10, syncDelta: 8 },
        { id: 'bold', label: 'Bold Artistic Interpretation', effectNote: '+15 Ceiling, higher variance', scoreDelta: 14, syncDelta: 2 },
        { id: 'ensemble', label: 'Collaborative Ensemble Chemistry', effectNote: '+11 Score, +10 Sync', scoreDelta: 11, syncDelta: 10 },
      ],
    },
  ],
  simulateOutcome(data) {
    const score = Math.round(64 + Math.random() * 24);
    return {
      activityId: 'entertainment-performance-audition',
      completed: true,
      score,
      participationMode: 'simulated',
      summary: `Simulated audition for "${data?.auditionTitle || 'Open Call'}" (${score}/100).`,
      metrics: { discipline: data?.discipline || 'performance', synchronization: score, staminaRemaining: 86 },
    };
  },
  createScene(bridge: PhaserActivityBridge, initialData?: PerformanceAuditionData) {
    class AuditionScene extends Phaser.Scene {
      private cueIndex = 0;
      private totalCues = 5;
      private scores: number[] = [];
      private markerX = 80;
      private direction = 1;
      private speed = 340;
      private marker!: Phaser.GameObjects.Arc;
      private targetX = 360;
      private statusLabel!: Phaser.GameObjects.Text;
      private finished = false;

      constructor() {
        super('AuditionScene');
      }

      create() {
        const w = 720;
        const h = 360;
        this.targetX = w / 2;

        this.add.text(w / 2, 34, `${initialData?.auditionTitle || 'Open Call Audition'} · ${initialData?.organizationName || 'Open Call Casting'}`, {
          fontFamily: 'Georgia, serif',
          fontSize: '16px',
          color: '#f4effa',
        }).setOrigin(0.5);

        // Cue track
        const g = this.add.graphics();
        g.lineStyle(4, 0x483c66, 1);
        g.lineBetween(70, h / 2, w - 70, h / 2);

        // Golden target zone
        g.fillStyle(0xd8c08a, 0.28);
        g.fillRoundedRect(this.targetX - 38, h / 2 - 26, 76, 52, 8);
        g.lineStyle(2, 0xd8c08a, 0.95);
        g.strokeRoundedRect(this.targetX - 38, h / 2 - 26, 76, 52, 8);

        this.marker = this.add.circle(this.markerX, h / 2, 14, 0x8a6fd6, 1);
        this.marker.setStrokeStyle(2, 0xffffff, 1);

        this.statusLabel = this.add.text(w / 2, h - 54, 'Cue 1 of 5 — Click or press SPACE in the golden zone', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#d8c08a',
        }).setOrigin(0.5);

        const triggerCue = () => {
          if (this.finished) return;
          const dist = Math.abs(this.markerX - this.targetX);
          const cueScore = dist <= 18 ? 100 : dist <= 40 ? 85 : dist <= 80 ? 68 : 48;
          this.scores.push(cueScore);
          this.cueIndex++;
          bridge.emitProgress(Math.round((this.cueIndex / this.totalCues) * 100), `Cue ${this.cueIndex}/${this.totalCues}: ${cueScore}/100`);

          if (this.cueIndex >= this.totalCues) {
            this.finished = true;
            const avg = Math.round(this.scores.reduce((a, b) => a + b, 0) / this.scores.length);
            this.statusLabel.setText(`Audition Complete · Composite Score ${avg}/100`);
            bridge.emitOutcome({
              activityId: 'entertainment-performance-audition',
              completed: true,
              score: avg,
              participationMode: 'hands_on',
              summary: `Completed "${initialData?.auditionTitle || 'Audition'}" hands-on (${avg}/100 across ${this.totalCues} cues).`,
              metrics: {
                discipline: initialData?.discipline || 'performance',
                cueScores: this.scores,
                synchronization: avg,
                staminaRemaining: 80,
              },
            });
          } else {
            this.speed = bridge.reducedMotion ? 210 : 320 + this.cueIndex * 32;
            this.statusLabel.setText(`Cue ${this.cueIndex + 1} of ${this.totalCues} (Last: ${cueScore}/100)`);
          }
        };

        this.input.on('pointerdown', triggerCue);
        this.input.keyboard?.on('keydown-SPACE', triggerCue);
      }

      update(_time: number, delta: number) {
        if (this.finished) return;
        const step = (this.speed * delta) / 1000;
        this.markerX += step * this.direction;
        if (this.markerX >= 640) {
          this.markerX = 640;
          this.direction = -1;
        } else if (this.markerX <= 80) {
          this.markerX = 80;
          this.direction = 1;
        }
        this.marker.x = this.markerX;
      }
    }

    return new AuditionScene();
  },
};
