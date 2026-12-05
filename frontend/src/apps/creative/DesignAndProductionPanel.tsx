import React, { useEffect, useRef, useState } from 'react';
import { Palette, Download, Film, Shirt, Plus } from 'lucide-react';
import type { UnifiedCreativeProject } from './UnifiedProjectModel';

interface DesignAndProductionPanelProps {
  project: UnifiedCreativeProject;
  onChange: (patch: Partial<UnifiedCreativeProject>) => void;
  onStatus: (msg: string) => void;
}

export default function DesignAndProductionPanel({
  project,
  onChange,
  onStatus,
}: DesignAndProductionPanelProps) {
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricCanvasRef = useRef<any>(null);
  const [accentHex, setAccentHex] = useState('#8a6fd6');
  const [newShot, setNewShot] = useState('');
  const [newLook, setNewLook] = useState('');

  // Lazy-load Fabric.js for album cover / poster composition
  useEffect(() => {
    const el = canvasElRef.current;
    if (!el) return;
    let disposed = false;

    (async () => {
      try {
        const fabric = await import('fabric');
        if (disposed) return;
        const canvas = new fabric.Canvas(el, {
          width: 340,
          height: 340,
          backgroundColor: '#1b1528',
        });
        fabricCanvasRef.current = canvas;

        const border = new fabric.Rect({
          left: 16,
          top: 16,
          width: 308,
          height: 308,
          fill: 'transparent',
          stroke: '#d8c08a',
          strokeWidth: 2,
          selectable: false,
        });
        const orb = new fabric.Circle({
          left: 115,
          top: 86,
          radius: 55,
          fill: accentHex,
          opacity: 0.85,
        });
        const title = new fabric.Textbox(project.title, {
          left: 28,
          top: 222,
          width: 284,
          fontSize: 22,
          fontFamily: 'Georgia',
          fill: '#f4effa',
          textAlign: 'center',
        });
        const sub = new fabric.Textbox(`${project.genre.toUpperCase()} · MERIDION EDITION`, {
          left: 28,
          top: 280,
          width: 284,
          fontSize: 11,
          fontFamily: 'monospace',
          fill: '#d8c08a',
          textAlign: 'center',
        });
        canvas.add(border, orb, title, sub);
        canvas.renderAll();
      } catch {
        // Non-fatal fallback
      }
    })();

    return () => {
      disposed = true;
      try {
        fabricCanvasRef.current?.dispose?.();
      } catch {}
      fabricCanvasRef.current = null;
    };
  }, [project.id]);

  const handleAddShape = async () => {
    const c = fabricCanvasRef.current;
    if (!c) return;
    const fabric = await import('fabric');
    const diamond = new fabric.Rect({
      left: 140,
      top: 120,
      width: 48,
      height: 48,
      angle: 45,
      fill: accentHex,
      stroke: '#f4effa',
      strokeWidth: 1.5,
    });
    c.add(diamond);
    c.setActiveObject(diamond);
    c.renderAll();
  };

  const handleExportCover = () => {
    const c = fabricCanvasRef.current;
    if (!c) return;
    const dataUrl = c.toDataURL({ format: 'png', multiplier: 2 });
    onChange({ exportedCoverDataUrl: dataUrl });
    onStatus(`Exported "${project.title}" cover artwork (Fabric.js PNG) and attached to project.`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[#f4effa]">
      {/* Design Studio (Fabric.js) */}
      <div className="rounded-xl border border-[#483c66] bg-[#1c162b] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette size={15} className="text-[#d8c08a]" />
            <div>
              <h3 className="text-sm font-bold">Design Studio (Fabric.js)</h3>
              <p className="text-[11px] text-[#a69bc2]">Drag elements on canvas to compose album covers &amp; posters</p>
            </div>
          </div>
          <input
            type="color"
            value={accentHex}
            onChange={e => setAccentHex(e.target.value)}
            aria-label="Accent color"
            className="h-7 w-9 rounded border border-[#483c66] bg-[#140f1e]"
          />
        </div>

        <div className="flex justify-center bg-[#140f1e] rounded-lg p-3 border border-[#483c66]">
          <canvas ref={canvasElRef} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleAddShape()}
            className="inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold bg-[#2b2240] border border-[#483c66] text-[#f4effa] hover:bg-[#34294d]"
          >
            <Plus size={12} /> Add Crystal Motif
          </button>
          <button
            type="button"
            onClick={handleExportCover}
            className="inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-bold bg-[#8a6fd6] text-white hover:brightness-110"
          >
            <Download size={12} /> Attach Cover to Project
          </button>
        </div>
      </div>

      {/* Film / Theatre Storyboard + Fashion Lookbook */}
      <div className="space-y-4">
        <div className="rounded-xl border border-[#483c66] bg-[#1c162b] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Film size={15} className="text-[#8ea7e6]" />
            <h3 className="text-sm font-bold">Film &amp; Theatre Storyboard</h3>
          </div>
          <div className="space-y-2">
            {project.storyboardScenes.map(sc => (
              <div key={sc.id} className="rounded border border-[#483c66] bg-[#140f1e] p-2.5 text-xs">
                <div className="font-semibold text-[#f4effa]">{sc.shot}</div>
                <div className="text-[11px] text-[#d8c08a]">{sc.lighting}</div>
                <div className="text-[11px] text-[#a69bc2]">{sc.notes}</div>
              </div>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={e => {
              e.preventDefault();
              if (!newShot.trim()) return;
              onChange({
                storyboardScenes: [
                  ...project.storyboardScenes,
                  { id: `sc-${Date.now()}`, shot: newShot.trim(), lighting: 'Stage key', notes: 'Added in Creative Studio.' },
                ],
              });
              setNewShot('');
            }}
          >
            <input
              type="text"
              value={newShot}
              onChange={e => setNewShot(e.target.value)}
              placeholder="Add shot / stage cue…"
              className="flex-1 rounded border border-[#483c66] bg-[#140f1e] px-2.5 py-1.5 text-xs text-white"
            />
            <button type="submit" className="rounded px-3 py-1.5 text-xs font-bold bg-[#2b2240] border border-[#67578f] text-white">
              Add
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-[#483c66] bg-[#1c162b] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Shirt size={15} className="text-[#d8c08a]" />
            <h3 className="text-sm font-bold">Fashion &amp; Wardrobe Lookbook</h3>
          </div>
          <div className="space-y-2">
            {project.fashionLookbook.map(lk => (
              <div key={lk.id} className="rounded border border-[#483c66] bg-[#140f1e] p-2.5 text-xs">
                <div className="font-semibold text-[#f4effa]">{lk.lookName}</div>
                <div className="text-[11px] text-[#a69bc2]">{lk.palette} · {lk.notes}</div>
              </div>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={e => {
              e.preventDefault();
              if (!newLook.trim()) return;
              onChange({
                fashionLookbook: [
                  ...project.fashionLookbook,
                  { id: `lk-${Date.now()}`, lookName: newLook.trim(), palette: 'Glassline Atelier', notes: 'Runway / stage look.' },
                ],
              });
              setNewLook('');
            }}
          >
            <input
              type="text"
              value={newLook}
              onChange={e => setNewLook(e.target.value)}
              placeholder="Add wardrobe / campaign look…"
              className="flex-1 rounded border border-[#483c66] bg-[#140f1e] px-2.5 py-1.5 text-xs text-white"
            />
            <button type="submit" className="rounded px-3 py-1.5 text-xs font-bold bg-[#2b2240] border border-[#67578f] text-white">
              Add
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
