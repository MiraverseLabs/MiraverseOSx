import Phaser from 'phaser';
import type { PhaserActivityBridge, PhaserActivityDefinition } from '../types';

export type FormationPreset = 'V' | 'Line' | 'Diamond' | 'Staggered';

export interface ChoreographyInitialData {
  pieceTitle?: string;
  danceStyle?: string;
  formation?: FormationPreset;
  performerCount?: number;
  bpm?: number;
}

const FORMATIONS: Record<FormationPreset, Array<[number, number]>> = {
  V: [
    [380, 120],
    [290, 185], [470, 185],
    [205, 255], [555, 255],
    [130, 325], [630, 325],
  ],
  Line: [
    [120, 210], [206, 210], [293, 210], [380, 210], [466, 210], [553, 210], [640, 210],
  ],
  Diamond: [
    [380, 95],
    [270, 165], [490, 165],
    [180, 235], [380, 235], [580, 235],
    [380, 325],
  ],
  Staggered: [
    [160, 155], [380, 155], [600, 155],
    [250, 265], [510, 265],
    [150, 340], [610, 340],
  ],
};

/**
 * Interactive Phaser 4 Choreography & Formation Stage.
 * Drag dancers across the stage grid, step through an 8-count timeline,
 * test spacing/synchronization, and complete a scored rehearsal.
 */
export const CHOREOGRAPHY_STAGE_ACTIVITY: PhaserActivityDefinition<ChoreographyInitialData> = {
  id: 'creative-choreography-stage',
  title: 'Choreography Studio · Formation & 8-Count Rehearsal Stage',
  subtitle: 'Drag performers to block formations, press SPACE to advance the 8-count, or finish rehearsal.',
  width: 760,
  height: 400,
  backgroundColor: '#161124',
  supportedModes: ['simulated', 'guided', 'hands_on'],
  guidedSteps: [
    {
      id: 'style-focus',
      prompt: 'Choose primary rehearsal emphasis:',
      choices: [
        { id: 'precision', label: 'Spacing & Precision', effectNote: '+12 Sync, +8 Score', scoreDelta: 8, syncDelta: 12 },
        { id: 'musicality', label: 'Musicality & Dynamics', effectNote: '+14 Score, -6 Stamina', scoreDelta: 14, staminaDelta: -6 },
        { id: 'endurance', label: 'Full-Out Endurance Run', effectNote: '+10 Score, +6 Sync, -12 Stamina', scoreDelta: 10, syncDelta: 6, staminaDelta: -12 },
      ],
    },
    {
      id: 'formation-transition',
      prompt: 'Select transition complexity:',
      choices: [
        { id: 'clean', label: 'Clean Linear Transitions', effectNote: '+8 Sync, low collision risk', scoreDelta: 6, syncDelta: 8 },
        { id: 'dynamic', label: 'Cross-Stage V → Diamond', effectNote: '+12 Score, high visual impact', scoreDelta: 12, syncDelta: 4 },
        { id: 'solo', label: 'Featured Soloist Spotlight', effectNote: '+10 Score, +6 Artistic flair', scoreDelta: 10, syncDelta: 2 },
      ],
    },
  ],
  simulateOutcome(data) {
    const score = Math.round(70 + Math.random() * 18);
    return {
      activityId: 'creative-choreography-stage',
      completed: true,
      score,
      participationMode: 'simulated',
      summary: `Simulated ${data?.danceStyle || 'Contemporary'} rehearsal for "${data?.pieceTitle || 'Stage Piece'}" (${score}/100).`,
      metrics: { danceStyle: data?.danceStyle || 'Contemporary', synchronization: score, staminaRemaining: 84 },
    };
  },
  createScene(bridge: PhaserActivityBridge, initialData?: ChoreographyInitialData) {
    class ChoreographyScene extends Phaser.Scene {
      private dancers: Array<{ container: Phaser.GameObjects.Container; idx: number }> = [];
      private count = 1;
      private maxCounts = 8;
      private countLabel!: Phaser.GameObjects.Text;
      private syncLabel!: Phaser.GameObjects.Text;
      private completed = false;
      private styleName = initialData?.danceStyle || 'Contemporary';
      private preset: FormationPreset = initialData?.formation || 'V';

      constructor() {
        super('ChoreographyScene');
      }

      create() {
        const w = 760;
        const h = 400;

        // Stage floor grid
        const g = this.add.graphics();
        g.lineStyle(1, 0x483c66, 0.45);
        for (let x = 40; x <= w - 40; x += 40) g.lineBetween(x, 45, x, h - 45);
        for (let y = 45; y <= h - 45; y += 40) g.lineBetween(40, y, w - 40, y);

        // Downstage / Audience edge line
        g.lineStyle(2, 0x8a6fd6, 0.85);
        g.strokeRect(40, 45, w - 80, h - 90);
        this.add.text(w / 2, h - 28, '▲ AUDIENCE / DOWNSTAGE EDGE ▲', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#a69bc2',
        }).setOrigin(0.5);

        this.countLabel = this.add.text(44, 14, `COUNT 1 / 8  ·  ${this.styleName.toUpperCase()} (${this.preset})`, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#d8c08a',
        });

        this.syncLabel = this.add.text(w - 44, 14, 'SYNC: 92%', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#84d9c4',
        }).setOrigin(1, 0);

        const saved = bridge.loadSnapshot?.() as { positions?: Array<[number, number]>; count?: number } | null;
        const baseCoords = saved?.positions?.length ? saved.positions : FORMATIONS[this.preset];
        if (saved?.count) this.count = Math.max(1, Math.min(8, saved.count));

        const num = Math.min(baseCoords.length, Math.max(3, initialData?.performerCount ?? 7));
        for (let i = 0; i < num; i++) {
          const [px, py] = baseCoords[i];
          const circle = this.add.circle(0, 0, 17, i === 0 ? 0xd8c08a : 0x8a6fd6, 1);
          circle.setStrokeStyle(2, 0xf4effa, 0.9);
          const lbl = this.add.text(0, 0, String(i + 1), {
            fontFamily: 'monospace',
            fontSize: '12px',
            color: i === 0 ? '#181224' : '#ffffff',
            fontStyle: 'bold',
          }).setOrigin(0.5);

          const c = this.add.container(px, py, [circle, lbl]);
          c.setSize(36, 36);
          c.setInteractive({ draggable: true, useHandCursor: true });
          this.input.setDraggable(c);
          this.dancers.push({ container: c, idx: i });
        }

        this.input.on('drag', (_ptr: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, dragX: number, dragY: number) => {
          obj.x = Phaser.Math.Clamp(dragX, 60, w - 60);
          obj.y = Phaser.Math.Clamp(dragY, 65, h - 65);
          this.updateMetrics();
          this.persistSnapshot();
        });

        // Interactive button to advance 8-count
        const nextBtn = this.add.text(w - 190, h - 30, '[ SPACE / NEXT COUNT ]', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#f4effa',
          backgroundColor: '#34294d',
          padding: { x: 8, y: 4 },
        }).setInteractive({ useHandCursor: true });

        const stepCount = () => {
          if (this.completed) return;
          if (this.count < this.maxCounts) {
            this.count++;
            const pct = Math.round((this.count / this.maxCounts) * 100);
            this.countLabel.setText(`COUNT ${this.count} / 8  ·  ${this.styleName.toUpperCase()} (${this.preset})`);
            bridge.emitProgress(pct, `Rehearsing Count ${this.count} of 8 (${this.styleName})…`);
            this.persistSnapshot();
            if (this.count === this.maxCounts) {
              this.finishRehearsal();
            }
          }
        };

        nextBtn.on('pointerdown', stepCount);
        this.input.keyboard?.on('keydown-SPACE', stepCount);
        this.updateMetrics();
      }

      private computeSpacingScore(): number {
        let minDist = 999;
        for (let i = 0; i < this.dancers.length; i++) {
          for (let j = i + 1; j < this.dancers.length; j++) {
            const d = Phaser.Math.Distance.Between(
              this.dancers[i].container.x,
              this.dancers[i].container.y,
              this.dancers[j].container.x,
              this.dancers[j].container.y,
            );
            if (d < minDist) minDist = d;
          }
        }
        if (minDist < 34) return 58;
        if (minDist < 55) return 78;
        return 94;
      }

      private updateMetrics() {
        const sync = this.computeSpacingScore();
        this.syncLabel.setText(`SYNC: ${sync}%`);
      }

      private persistSnapshot() {
        bridge.saveSnapshot?.({
          count: this.count,
          positions: this.dancers.map(d => [Math.round(d.container.x), Math.round(d.container.y)]),
        });
      }

      private finishRehearsal() {
        this.completed = true;
        const sync = this.computeSpacingScore();
        const score = Math.min(100, Math.round(sync * 0.7 + 26));
        bridge.emitOutcome({
          activityId: 'creative-choreography-stage',
          completed: true,
          score,
          participationMode: 'hands_on',
          summary: `8-count ${this.styleName} rehearsal completed — Synchronization ${sync}%, Score ${score}/100.`,
          metrics: {
            danceStyle: this.styleName,
            formation: this.preset,
            synchronization: sync,
            staminaRemaining: 78,
            performerCount: this.dancers.length,
          },
        });
      }
    }

    return new ChoreographyScene();
  },
};
