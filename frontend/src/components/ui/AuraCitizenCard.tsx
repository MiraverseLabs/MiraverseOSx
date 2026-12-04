import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';

export interface AuraCitizenCardProps {
  name: string;
  maid: string;
  homeland?: string;
  residenceName?: string;
  speciesLabel?: string;
  primaryColorHouse?: string;
  secondaryColorHouse?: string;
  portrait?: string;
  portraitZoom?: number;
  portraitOffsetY?: number;
  compact?: boolean;
  initialFlipped?: boolean;
  flipped?: boolean;
  onFlipChange?: (flipped: boolean) => void;
}

export default function AuraCitizenCard({
  name,
  maid,
  homeland,
  residenceName,
  speciesLabel,
  primaryColorHouse,
  secondaryColorHouse,
  portrait,
  portraitZoom = 1,
  portraitOffsetY = 50,
  compact = false,
  initialFlipped = false,
  flipped: controlledFlipped,
  onFlipChange,
}: AuraCitizenCardProps) {
  const [internalFlipped, setInternalFlipped] = useState(initialFlipped);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const flipped = controlledFlipped !== undefined ? controlledFlipped : internalFlipped;
  const displayName = (name || 'Meridion Citizen').trim();
  const displayMaid = (maid || 'MAID PENDING').trim();
  const initial = displayName.charAt(0).toUpperCase();

  const toggle = () => {
    const next = !flipped;
    if (controlledFlipped === undefined) setInternalFlipped(next);
    onFlipChange?.(next);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 10,
      ry: (px - 0.5) * 12,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  return (
    <div className={`w-full ${compact ? 'max-w-sm' : 'max-w-[460px]'} mx-auto select-none`} style={{ perspective: '1100px' }}>
      <div
        role="button"
        tabIndex={0}
        aria-label={flipped ? 'Show front of AURA Citizen Identity card' : 'Flip AURA Citizen Identity card to back'}
        aria-pressed={flipped}
        onClick={toggle}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        }}
        style={{
          transform: tilt.active
            ? `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) scale(1.015)`
            : 'rotateX(0deg) rotateY(0deg) scale(1)',
          transition: tilt.active ? 'transform 80ms ease-out' : 'transform 350ms ease-out',
          transformStyle: 'preserve-3d',
        }}
        className="relative w-full aspect-[495/300] rounded-[20px] overflow-hidden shadow-[0_18px_48px_rgba(24,8,44,0.65),0_0_24px_rgba(192,132,252,0.22)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-purple-300/70"
      >
        {/* Subtle holographic shimmer following pointer */}
        <div
          className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-200"
          style={{
            opacity: tilt.active ? 0.35 : 0,
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.55) 0%, rgba(192,185,221,0.22) 32%, transparent 68%)`,
            mixBlendMode: 'overlay',
          }}
        />
        {!flipped ? (
          <>
            <img
              src="/media/identity/aura-card-front.png"
              alt="AURA Citizen Identity Card — Front"
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
            {/* Citizen Name & MAID positioned in the lower-right plum field beneath AURA / Citizen identity */}
            <div
              className="absolute flex flex-col justify-center"
              style={{ left: '51%', right: '7%', top: '53%', bottom: '16%' }}
            >
              <div
                className="font-serif font-semibold text-white tracking-wide leading-tight truncate drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]"
                style={{ fontSize: compact ? '15px' : '19px' }}
                title={displayName}
              >
                {displayName}
              </div>
              <div
                className="font-mono font-semibold text-[#e9d5ff] tracking-[0.12em] mt-1 truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                style={{ fontSize: compact ? '10px' : '12px' }}
                title={displayMaid}
              >
                {displayMaid}
              </div>
              {homeland && (
                <div
                  className="text-[#d8b4fe]/85 mt-1 truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
                  style={{ fontSize: compact ? '9px' : '10.5px' }}
                >
                  {homeland}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <img
              src="/media/identity/aura-card-back.png"
              alt="AURA Citizen Identity Card — Back"
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
            {/* Illuminated portrait frame on left */}
            <div
              className="absolute rounded-[12px] overflow-hidden flex items-center justify-center"
              style={{ left: '11.4%', top: '16%', width: '30.5%', height: '66.5%' }}
            >
              {portrait ? (
                <img
                  src={portrait}
                  alt={`${displayName} portrait`}
                  className="h-full w-full object-cover transition-transform duration-150"
                  style={{
                    objectPosition: `50% ${portraitOffsetY}%`,
                    transform: `scale(${portraitZoom})`,
                  }}
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-b from-[#e8dff7]/40 to-[#cbb8eb]/55 text-[#2e1447] px-2 text-center">
                  <span className="font-serif font-bold text-3xl leading-none opacity-80">{initial}</span>
                  <span className="text-[9px] font-mono uppercase tracking-wider mt-1.5 opacity-75">AURA Portrait</span>
                </div>
              )}
            </div>

            {/* Civic details positioned cleanly in upper-middle area without covering the silver blossom */}
            <div
              className="absolute flex flex-col justify-between text-left"
              style={{ left: '47%', right: '16%', top: '12%', bottom: '12%' }}
            >
              <div className="space-y-1 bg-[#1e0b2e]/55 backdrop-blur-[2px] rounded-lg px-2.5 py-1.5 border border-white/15">
                <div className="text-[8.5px] uppercase tracking-widest text-purple-200/80 font-mono">
                  Civic Record
                </div>
                {residenceName && (
                  <div className="text-[10px] text-white font-medium leading-snug truncate" title={residenceName}>
                    {residenceName}
                  </div>
                )}
                {speciesLabel && (
                  <div className="text-[9.5px] text-purple-100/90 leading-snug truncate" title={speciesLabel}>
                    {speciesLabel}
                  </div>
                )}
                {(primaryColorHouse || secondaryColorHouse) && (
                  <div className="text-[9px] text-purple-200/85 leading-snug truncate">
                    House: {primaryColorHouse || 'Unrecorded'}
                    {secondaryColorHouse ? ` · ${secondaryColorHouse}` : ''}
                  </div>
                )}
              </div>
            </div>

            {/* Vertical MAID on the silver metallic strip */}
            <div
              className="absolute flex items-center justify-center pointer-events-none"
              style={{ left: '85.5%', right: '3%', top: '10%', bottom: '10%' }}
            >
              <span
                className="font-mono font-bold text-[#2b183d]/85 tracking-[0.18em] whitespace-nowrap"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontSize: compact ? '8px' : '9.5px' }}
              >
                {displayMaid}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between text-[10.5px] text-[#d8c7ef]/80 px-1">
        <span>{flipped ? 'Reverse — Portrait & Civic Record' : 'Front — AURA Citizen Identity'}</span>
        <button
          type="button"
          onClick={toggle}
          style={{ background: 'transparent', border: 'none', color: '#e9d5ff' }}
          className="inline-flex items-center gap-1 hover:text-white transition font-medium px-1.5 py-0.5 rounded"
        >
          <RefreshCw size={11} /> {flipped ? 'View Front' : 'Flip Card'}
        </button>
      </div>
    </div>
  );
}
