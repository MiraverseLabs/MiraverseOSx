import Phaser from 'phaser';
import type { PhaserActivityBridge, PhaserActivityDefinition } from '../types';

export interface BioScanInitialData {
  citizenName?: string;
  speciesName?: string;
}

interface BioNode {
  id: string;
  label: string;
  x: number;
  y: number;
  progress: number;
  locked: boolean;
  ring: Phaser.GameObjects.Graphics;
  dot: Phaser.GameObjects.Arc;
  caption: Phaser.GameObjects.Text;
}

/**
 * Interactive Faith Medical / AURA Bio-Aura Scanner built on Phaser 4.
 * Guide the optical scanner reticle over three harmonic bio-nodes and hold
 * steady until resonance locks to produce structured clinical telemetry.
 */
export const BIO_SCAN_ACTIVITY: PhaserActivityDefinition<BioScanInitialData> = {
  id: 'faith-medical-bio-scan',
  title: 'Faith Medical · Bio-Aura Resonance Scanner',
  subtitle: 'Move your cursor over each glowing harmonic node and hold steady to lock resonance.',
  width: 760,
  height: 420,
  backgroundColor: '#161229',
  createScene(bridge: PhaserActivityBridge, initialData?: BioScanInitialData) {
    class BioScanScene extends Phaser.Scene {
      private nodes: BioNode[] = [];
      private reticle!: Phaser.GameObjects.Container;
      private waveGraphics!: Phaser.GameObjects.Graphics;
      private scanLine!: Phaser.GameObjects.Rectangle;
      private pointerX = 380;
      private pointerY = 210;
      private elapsed = 0;
      private completed = false;
      private offTargetPenalty = 0;

      constructor() {
        super('BioScanScene');
      }

      create() {
        const w = 760;
        const h = 420;

        // Subtle diagnostic grid
        const grid = this.add.graphics();
        grid.lineStyle(1, 0x474272, 0.25);
        for (let x = 0; x <= w; x += 38) {
          grid.lineBetween(x, 0, x, h);
        }
        for (let y = 0; y <= h; y += 38) {
          grid.lineBetween(0, y, w, y);
        }

        // Citizen stylized bio-silhouette in center
        const body = this.add.graphics();
        body.fillStyle(0x474272, 0.35);
        body.lineStyle(2, 0x80a1d4, 0.55);
        body.fillCircle(380, 108, 36);
        body.strokeCircle(380, 108, 36);
        body.fillRoundedRect(326, 152, 108, 138, 36);
        body.strokeRoundedRect(326, 152, 108, 138, 36);
        body.fillRoundedRect(338, 286, 36, 94, 14);
        body.fillRoundedRect(386, 286, 36, 94, 14);

        // Header telemetry text
        const subject = initialData?.citizenName || 'Meridion Citizen';
        const species = initialData?.speciesName || 'Standard Lineage';
        this.add.text(20, 16, `SUBJECT: ${subject.toUpperCase()}`, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#75C9C8',
        });
        this.add.text(20, 34, `LINEAGE: ${species}`, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#C0B9DD',
        });

        // Horizontal sweeping scanner beam
        this.scanLine = this.add.rectangle(w / 2, 0, w, 2, 0x75c9c8, 0.35);

        // Live harmonic waveform box on right
        this.waveGraphics = this.add.graphics();

        // Create 3 interactive bio-nodes
        const defs = [
          { id: 'cranial', label: 'Cranial Aether', x: 380, y: 108 },
          { id: 'cardiac', label: 'Cardiac Pulse', x: 365, y: 205 },
          { id: 'peripheral', label: 'Aura Conduit', x: 405, y: 270 },
        ];

        this.nodes = defs.map((d) => {
          const ring = this.add.graphics();
          const dot = this.add.circle(d.x, d.y, 12, 0xbe8ba4, 0.85);
          dot.setStrokeStyle(2, 0xf7f4ea, 0.9);
          const caption = this.add.text(d.x + 24, d.y - 8, d.label, {
            fontFamily: 'sans-serif',
            fontSize: '11px',
            color: '#F7F4EA',
          });
          return { ...d, progress: 0, locked: false, ring, dot, caption };
        });

        // Optical scanner reticle following pointer
        const outer = this.add.circle(0, 0, 28).setStrokeStyle(2, 0x75c9c8, 0.9);
        const inner = this.add.circle(0, 0, 5, 0x75c9c8, 0.95);
        this.reticle = this.add.container(this.pointerX, this.pointerY, [outer, inner]);

        this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
          this.pointerX = Phaser.Math.Clamp(p.x, 24, w - 24);
          this.pointerY = Phaser.Math.Clamp(p.y, 24, h - 24);
        });
      }

      update(_time: number, delta: number) {
        const dt = delta / 1000;
        this.elapsed += dt;

        // Smooth reticle follow
        this.reticle.x = Phaser.Math.Linear(this.reticle.x, this.pointerX, 0.25);
        this.reticle.y = Phaser.Math.Linear(this.reticle.y, this.pointerY, 0.25);

        // Sweep beam
        this.scanLine.y = ((this.elapsed * 95) % 420);

        // Draw live bio-waveform
        this.waveGraphics.clear();
        this.waveGraphics.lineStyle(2, 0x75c9c8, 0.85);
        this.waveGraphics.beginPath();
        for (let i = 0; i <= 140; i += 4) {
          const wx = 580 + i;
          const wy = 70 + Math.sin(this.elapsed * 6 + i * 0.12) * 16 * Math.cos(i * 0.03);
          if (i === 0) this.waveGraphics.moveTo(wx, wy);
          else this.waveGraphics.lineTo(wx, wy);
        }
        this.waveGraphics.strokePath();

        if (this.completed) return;

        let hoveringAny = false;
        let totalProgress = 0;

        for (const node of this.nodes) {
          const dist = Phaser.Math.Distance.Between(this.reticle.x, this.reticle.y, node.x, node.y);
          if (!node.locked && dist <= 34) {
            hoveringAny = true;
            node.progress = Math.min(100, node.progress + dt * 58);
            if (node.progress >= 100) {
              node.locked = true;
              node.dot.setFillStyle(0x75c9c8, 1);
              node.caption.setText(`${node.label} ✓`);
              node.caption.setColor('#75C9C8');
            }
          }

          node.ring.clear();
          const pulse = 18 + Math.sin(this.elapsed * 4) * 2.5;
          node.ring.lineStyle(2, node.locked ? 0x75c9c8 : 0xc0b9dd, node.locked ? 0.9 : 0.45);
          node.ring.strokeCircle(node.x, node.y, pulse);

          if (node.progress > 0 && !node.locked) {
            node.ring.lineStyle(3.5, 0x75c9c8, 1);
            node.ring.beginPath();
            node.ring.arc(
              node.x,
              node.y,
              24,
              Phaser.Math.DegToRad(-90),
              Phaser.Math.DegToRad(-90 + (node.progress / 100) * 360),
              false,
            );
            node.ring.strokePath();
          }

          totalProgress += node.progress;
        }

        if (!hoveringAny) {
          this.offTargetPenalty = Math.min(18, this.offTargetPenalty + dt * 0.6);
        }

        const pct = totalProgress / this.nodes.length;
        const lockedCount = this.nodes.filter(n => n.locked).length;
        bridge.emitProgress(
          pct,
          lockedCount < this.nodes.length
            ? `Bio-Nodes Locked: ${lockedCount}/${this.nodes.length} · Hold reticle steady over glowing nodes`
            : 'All harmonic nodes locked — compiling clinical telemetry…',
        );

        if (lockedCount === this.nodes.length) {
          this.completed = true;
          const score = Math.max(72, Math.min(100, Math.round(100 - this.offTargetPenalty)));
          const auraFrequencyHz = Number((430 + (score % 27) * 1.4).toFixed(1));
          bridge.emitOutcome({
            activityId: BIO_SCAN_ACTIVITY.id,
            completed: true,
            score,
            summary: `Bio-Aura Scan complete · ${auraFrequencyHz} Hz harmonic · Clarity ${score}%`,
            metrics: {
              auraFrequencyHz,
              stabilityPct: score,
              cellularClarity: score >= 90 ? 'Optimal' : 'Healthy Baseline',
              nodesVerified: this.nodes.length,
            },
          });
        }
      }
    }

    return new BioScanScene();
  },
};
