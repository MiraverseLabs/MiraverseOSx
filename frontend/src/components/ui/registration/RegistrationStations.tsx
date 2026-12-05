import React, { useEffect, useRef, useState } from 'react';
import {
  Activity, Check, Copy, Cpu, Eye, Fingerprint, KeyRound, Lock, Mail,
  MessageSquare, Mic, Phone, PhoneCall, PhoneOff, RefreshCw, ShieldCheck,
  Sliders, Smartphone, Sparkles, Trash2, UserCheck, Volume2, VolumeX, Wand2,
} from 'lucide-react';
import {
  type InterfacePreferences,
  type InterfaceReducedMotion,
  type InterfaceTextScale,
  type InterfaceTransparency,
} from '../../../store/interfacePreferences';
import { registrationSfx } from './registrationAudio';

const PALETTE = {
  americanBlue: '#474272',
  lavenderPurple: '#8F7FAD',
  pastelPurple: '#ADA2BB',
  operaMauve: '#BE8BA4',
  mountbattenPink: '#9B6C92',
  floralWhite: '#F7F4EA',
  lavender: '#DED9E2',
  periwinkle: '#C0B9DD',
  wisteriaBlue: '#80A1D4',
  pearlAqua: '#75C9C8',
} as const;

export interface SealConfig {
  motif: 'star' | 'blossom' | 'compass' | 'shield' | 'crescent' | 'crown';
  ring: 'double' | 'dotted' | 'laurel';
  color: string;
  monogram: string;
}

export interface BiometricState {
  fingerprintDone: boolean;
  fingerprintHash: string;
  irisDone: boolean;
  irisHue: string;
  irisHash: string;
  bodyDone: boolean;
  heightLabel: string;
  buildLabel: string;
  voiceDone: boolean;
  voiceHash: string;
}

export interface CommsSetupState {
  phoneNumber: string;
  devicePaired: boolean;
  pairingCode: string;
  smsSent: boolean;
  smsCode: string;
  smsVerified: boolean;
  callState: 'idle' | 'ringing' | 'connected' | 'completed';
  emailOpened: boolean;
  emailVerified: boolean;
  maiTone: 'warm' | 'concise' | 'formal' | 'playful';
  maiBriefings: boolean;
  maiVoiceChimes: boolean;
}

export interface SecuritySetupState {
  authMethod: 'fingerprint' | 'pin';
  authPin: string;
  authTested: boolean;
  securityKey: string;
  keyGenerated: boolean;
}

export interface AssessmentState {
  answers: Record<string, string>;
}

const SEAL_MOTIFS: { id: SealConfig['motif']; label: string; path: string }[] = [
  { id: 'star', label: 'Aether Star', path: 'M50 18 L57 40 L80 42 L61 55 L68 78 L50 64 L32 78 L39 55 L20 42 L43 40 Z' },
  { id: 'blossom', label: 'Silver Blossom', path: 'M50 22 C58 32, 72 32, 72 44 C72 52, 62 56, 56 54 C64 62, 62 76, 50 76 C38 76, 36 62, 44 54 C38 56, 28 52, 28 44 C28 32, 42 32, 50 22 Z' },
  { id: 'compass', label: 'Realm Compass', path: 'M50 16 L58 42 L84 50 L58 58 L50 84 L42 58 L16 50 L42 42 Z' },
  { id: 'shield', label: 'Civic Shield', path: 'M50 18 L76 28 V50 C76 66 64 78 50 84 C36 78 24 66 24 50 V28 Z' },
  { id: 'crescent', label: 'Twilight Moon', path: 'M62 22 C44 24 32 38 32 52 C32 68 46 80 64 78 C52 72 46 62 46 50 C46 38 52 28 62 22 Z' },
  { id: 'crown', label: 'Sovereign Crest', path: 'M22 68 L28 34 L42 50 L50 28 L58 50 L72 34 L78 68 Z' },
];

const SEAL_COLORS = ['#474272', '#9B6C92', '#1b5f63', '#3b5998', '#8b2635', '#78350f'] as const;

export function PersonalSealSvg({ seal, size = 76 }: { seal: SealConfig; size?: number }) {
  const motif = SEAL_MOTIFS.find(m => m.id === seal.motif) || SEAL_MOTIFS[0];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label="Personal civic seal">
      <circle cx="50" cy="50" r="46" fill="rgba(247,244,234,0.9)" stroke={seal.color} strokeWidth="3" />
      {seal.ring === 'double' && (
        <circle cx="50" cy="50" r="40" fill="none" stroke={seal.color} strokeWidth="1.5" opacity="0.7" />
      )}
      {seal.ring === 'dotted' && (
        <circle cx="50" cy="50" r="40" fill="none" stroke={seal.color} strokeWidth="2" strokeDasharray="3 4" opacity="0.85" />
      )}
      {seal.ring === 'laurel' && (
        <circle cx="50" cy="50" r="41" fill="none" stroke={seal.color} strokeWidth="3" strokeDasharray="8 3" opacity="0.75" />
      )}
      <path d={motif.path} fill={seal.color} opacity="0.2" stroke={seal.color} strokeWidth="2" strokeLinejoin="round" />
      {seal.monogram && (
        <text
          x="50"
          y="56"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="700"
          fontSize="18"
          fill={seal.color}
        >
          {seal.monogram.slice(0, 3).toUpperCase()}
        </text>
      )}
    </svg>
  );
}

// ── 1. IDENTITY STUDIO: SIGNATURE PAD & PERSONAL SEAL ──
export function SignatureAndSealStudio({
  displayName,
  signatureDataUrl,
  onSignatureChange,
  seal,
  onSealChange,
  sfxVolume,
}: {
  displayName: string;
  signatureDataUrl: string;
  onSignatureChange: (dataUrl: string) => void;
  seal: SealConfig;
  onSealChange: (next: SealConfig) => void;
  sfxVolume: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [inkColor, setInkColor] = useState<string>(PALETTE.americanBlue);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      onSignatureChange(canvas.toDataURL('image/png'));
      registrationSfx.click(sfxVolume);
    }
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    onSignatureChange('');
    registrationSfx.click(sfxVolume);
  };

  const generateScriptSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = inkColor;
    ctx.font = 'italic 34px Georgia, "Times New Roman", serif';
    ctx.textBaseline = 'middle';
    const text = (displayName || 'Meridion Citizen').trim();
    ctx.fillText(text, 24, canvas.height / 2 - 4);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(22, canvas.height / 2 + 20);
    ctx.quadraticCurveTo(canvas.width * 0.45, canvas.height / 2 + 10, Math.min(canvas.width - 20, 40 + text.length * 15), canvas.height / 2 + 24);
    ctx.stroke();
    onSignatureChange(canvas.toDataURL('image/png'));
    registrationSfx.sealStamp(sfxVolume);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2" style={{ borderTop: `1px solid ${PALETTE.periwinkle}` }}>
      {/* Signature Pad */}
      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Official Civic Signature</div>
            <div className="text-[10.5px]" style={{ color: '#5c557d' }}>Draw with mouse/touch or generate calligraphic script.</div>
          </div>
          {signatureDataUrl && (
            <span style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }} className="rounded-full px-2 py-0.5 text-[10px] font-bold inline-flex items-center gap-1">
              <Check size={10} /> Signed
            </span>
          )}
        </div>
        <canvas
          ref={canvasRef}
          width={380}
          height={110}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          style={{ background: PALETTE.floralWhite, border: `1px dashed ${PALETTE.periwinkle}`, touchAction: 'none' }}
          className="w-full h-28 rounded-xl cursor-crosshair"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {[PALETTE.americanBlue, '#1e1b2e', '#6b3352', '#1b5f63'].map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Ink color ${c}`}
                onClick={() => setInkColor(c)}
                className="h-5 w-5 rounded-full transition"
                style={{
                  background: c,
                  boxShadow: inkColor === c ? `0 0 0 2px #fff, 0 0 0 3.5px ${c}` : 'none',
                  border: 'none',
                }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={generateScriptSignature}
              style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
            >
              <Wand2 size={11} /> Auto-Sign
            </button>
            <button
              type="button"
              onClick={clearSignature}
              style={{ background: 'rgba(190,139,164,0.22)', color: PALETTE.americanBlue, border: `1px solid ${PALETTE.operaMauve}` }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
            >
              <Trash2 size={11} /> Clear
            </button>
          </div>
        </div>
      </div>

      {/* Personal Seal Creator */}
      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold" style={{ color: PALETTE.americanBlue }}>Personal Civic Seal</div>
            <div className="text-[10.5px]" style={{ color: '#5c557d' }}>Stamped onto your official dossier and correspondence.</div>
          </div>
          <PersonalSealSvg seal={seal} size={64} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SEAL_MOTIFS.map((m) => {
            const active = seal.motif === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSealChange({ ...seal, motif: m.id });
                  registrationSfx.click(sfxVolume);
                }}
                style={{
                  background: active ? PALETTE.americanBlue : PALETTE.lavender,
                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                  border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                }}
                className="rounded-lg px-2 py-1 text-[10.5px] font-semibold transition"
              >
                {m.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(['double', 'dotted', 'laurel'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  onSealChange({ ...seal, ring: r });
                  registrationSfx.click(sfxVolume);
                }}
                style={{
                  background: seal.ring === r ? PALETTE.americanBlue : '#ffffff',
                  color: seal.ring === r ? PALETTE.floralWhite : PALETTE.americanBlue,
                  border: `1px solid ${PALETTE.periwinkle}`,
                }}
                className="rounded-md px-2 py-0.5 text-[10px] font-semibold capitalize"
              >
                {r}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {SEAL_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Seal color ${c}`}
                onClick={() => {
                  onSealChange({ ...seal, color: c });
                  registrationSfx.click(sfxVolume);
                }}
                className="h-4 w-4 rounded-full"
                style={{
                  background: c,
                  boxShadow: seal.color === c ? `0 0 0 2px #fff, 0 0 0 3.5px ${c}` : 'none',
                  border: 'none',
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 2. BIOMETRIC LABORATORY (FINGERPRINT, IRIS, FULL BODY, VOICE) ──
export function BiometricLaboratory({
  biometrics,
  onChange,
  sfxVolume,
}: {
  biometrics: BiometricState;
  onChange: (next: BiometricState) => void;
  sfxVolume: number;
}) {
  const [scanning, setScanning] = useState<'none' | 'fingerprint' | 'iris' | 'body' | 'voice'>('none');
  const [progress, setProgress] = useState(0);

  const runScan = (kind: 'fingerprint' | 'iris' | 'body' | 'voice') => {
    if (scanning !== 'none') return;
    setScanning(kind);
    setProgress(12);
    registrationSfx.scanHum(sfxVolume);

    let tick = 1;
    const timer = window.setInterval(() => {
      tick++;
      setProgress(Math.min(100, tick * 22));
      if (tick >= 5) {
        window.clearInterval(timer);
        setScanning('none');
        setProgress(0);
        registrationSfx.scanSuccess(sfxVolume);
        const randHex = () => Math.floor(0x100000 + Math.random() * 0x8fffff).toString(16).toUpperCase();
        if (kind === 'fingerprint') {
          onChange({ ...biometrics, fingerprintDone: true, fingerprintHash: `FP-${randHex()}` });
        } else if (kind === 'iris') {
          onChange({ ...biometrics, irisDone: true, irisHash: `IRIS-${randHex()}` });
        } else if (kind === 'body') {
          onChange({ ...biometrics, bodyDone: true });
        } else if (kind === 'voice') {
          onChange({ ...biometrics, voiceDone: true, voiceHash: `VOX-${randHex()}` });
        }
      }
    }, 180);
  };

  const completedCount = [
    biometrics.fingerprintDone,
    biometrics.irisDone,
    biometrics.bodyDone,
    biometrics.voiceDone,
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs" style={{ background: PALETTE.lavender, border: `1px solid ${PALETTE.periwinkle}` }}>
        <span>
          <strong>Biometric Calibration:</strong> {completedCount} of 4 scans captured
        </span>
        <span className="font-mono text-[11px] font-bold" style={{ color: completedCount === 4 ? '#1b5f63' : PALETTE.mountbattenPink }}>
          {completedCount === 4 ? 'ALL BIOMETRICS VERIFIED' : 'TAP EACH SENSOR TO SCAN'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Fingerprint Sensor */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${biometrics.fingerprintDone ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Fingerprint size={15} style={{ color: PALETTE.mountbattenPink }} /> Fingerprint Scan
            </span>
            {biometrics.fingerprintDone && (
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>
                {biometrics.fingerprintHash}
              </span>
            )}
          </div>
          <div className="relative h-24 rounded-xl flex flex-col items-center justify-center overflow-hidden" style={{ background: 'linear-gradient(145deg, #272245, #474272)' }}>
            <Fingerprint size={44} className={scanning === 'fingerprint' ? 'animate-pulse text-[#75C9C8]' : biometrics.fingerprintDone ? 'text-[#75C9C8]' : 'text-[#C0B9DD]/70'} />
            {scanning === 'fingerprint' && (
              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20">
                <div className="h-full bg-[#75C9C8] transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}
            <span className="text-[10px] font-mono text-white/80 mt-1">
              {scanning === 'fingerprint' ? `Reading dermal ridges… ${progress}%` : biometrics.fingerprintDone ? 'Ten-print ridge map locked' : 'Place thumb on optical pad'}
            </span>
          </div>
          <button
            type="button"
            disabled={scanning !== 'none'}
            onClick={() => runScan('fingerprint')}
            style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
            className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 disabled:opacity-50 transition"
          >
            {biometrics.fingerprintDone ? 'Re-scan Fingerprint' : 'Start Fingerprint Scan'}
          </button>
        </div>

        {/* Iris Scanner */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${biometrics.irisDone ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Eye size={15} style={{ color: PALETTE.mountbattenPink }} /> Iris Reticle Scan
            </span>
            {biometrics.irisDone && (
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>
                {biometrics.irisHash}
              </span>
            )}
          </div>
          <div className="relative h-24 rounded-xl flex flex-col items-center justify-center overflow-hidden" style={{ background: 'linear-gradient(145deg, #272245, #474272)' }}>
            <div
              className={`h-12 w-12 rounded-full flex items-center justify-center border-2 ${scanning === 'iris' ? 'animate-spin' : ''}`}
              style={{ borderColor: biometrics.irisHue, boxShadow: `0 0 14px ${biometrics.irisHue}` }}
            >
              <div className="h-5 w-5 rounded-full bg-[#120d21] border border-white/40" />
            </div>
            <span className="text-[10px] font-mono text-white/80 mt-1.5">
              {scanning === 'iris' ? `Mapping ocular pattern… ${progress}%` : biometrics.irisDone ? 'Ocular signature verified' : 'Select iris tone & scan'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {['#75C9C8', '#80A1D4', '#BE8BA4', '#eab308', '#4ade80', '#94a3b8'].map((hue) => (
                <button
                  key={hue}
                  type="button"
                  aria-label={`Iris hue ${hue}`}
                  onClick={() => onChange({ ...biometrics, irisHue: hue })}
                  className="h-4 w-4 rounded-full"
                  style={{
                    background: hue,
                    boxShadow: biometrics.irisHue === hue ? `0 0 0 2px #fff, 0 0 0 3.5px ${hue}` : 'none',
                    border: 'none',
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              disabled={scanning !== 'none'}
              onClick={() => runScan('iris')}
              style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
              className="rounded-xl px-3.5 py-2 text-xs font-bold hover:brightness-110 disabled:opacity-50 transition"
            >
              {biometrics.irisDone ? 'Re-scan' : 'Scan Iris'}
            </button>
          </div>
        </div>

        {/* Full Body Scan */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${biometrics.bodyDone ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <UserCheck size={15} style={{ color: PALETTE.mountbattenPink }} /> Full Body Scan
            </span>
            {biometrics.bodyDone && (
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>
                BASELINE OK
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Height profile"
              value={biometrics.heightLabel}
              onChange={(e) => onChange({ ...biometrics, heightLabel: e.target.value })}
              style={{ background: PALETTE.floralWhite, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
              className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
            >
              {['Petite (5\'0"–5\'3")', 'Average (5\'4"–5\'8")', 'Tall (5\'9"–6\'1")', 'Towering (6\'2"+)'].map(h => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
            <select
              aria-label="Build profile"
              value={biometrics.buildLabel}
              onChange={(e) => onChange({ ...biometrics, buildLabel: e.target.value })}
              style={{ background: PALETTE.floralWhite, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
              className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
            >
              {['Slender', 'Athletic', 'Balanced', 'Broad / Sturdy', 'Lithe'].map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={scanning !== 'none'}
            onClick={() => runScan('body')}
            style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
            className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 disabled:opacity-50 transition"
          >
            {scanning === 'body' ? `Running Full-Body Silhouette Sweep… ${progress}%` : biometrics.bodyDone ? 'Re-run Full Body Scan' : 'Run Full Body Scan'}
          </button>
        </div>

        {/* Voice Scan */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${biometrics.voiceDone ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Mic size={15} style={{ color: PALETTE.mountbattenPink }} /> Voiceprint Calibration
            </span>
            {biometrics.voiceDone && (
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>
                {biometrics.voiceHash}
              </span>
            )}
          </div>
          <div className="h-14 rounded-xl flex items-center justify-center gap-1 px-4" style={{ background: 'linear-gradient(145deg, #272245, #474272)' }}>
            {[28, 52, 74, 42, 88, 60, 36, 78, 56, 30, 66, 44].map((h, i) => (
              <span
                key={i}
                className="w-1.5 rounded-full transition-all duration-150"
                style={{
                  height: scanning === 'voice' ? `${20 + ((h + progress * 3 + i * 17) % 70)}%` : biometrics.voiceDone ? `${Math.max(25, h * 0.65)}%` : '22%',
                  background: biometrics.voiceDone || scanning === 'voice' ? '#75C9C8' : 'rgba(192,185,221,0.45)',
                }}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={scanning !== 'none'}
            onClick={() => runScan('voice')}
            style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
            className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 disabled:opacity-50 transition"
          >
            {scanning === 'voice' ? `Capturing Vocal Harmonics… ${progress}%` : biometrics.voiceDone ? 'Recalibrate Voiceprint' : 'Record Voice Passphrase'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 3. MAGICAL ASSESSMENT CENTER: AURA RESONANCE DEMONSTRATION ──
export function MagicalResonanceDemo({
  calibrated,
  resonanceReading,
  onCalibrate,
  sfxVolume,
}: {
  calibrated: boolean;
  resonanceReading: string;
  onCalibrate: (reading: string) => void;
  sfxVolume: number;
}) {
  const [attuning, setAttuning] = useState(false);

  const runDemo = () => {
    if (attuning) return;
    setAttuning(true);
    registrationSfx.scanHum(sfxVolume);
    window.setTimeout(() => {
      setAttuning(false);
      registrationSfx.scanSuccess(sfxVolume);
      const readings = [
        '432.8 Hz · Clear Twilight Harmonic (Balanced Baseline)',
        '518.4 Hz · Luminescent Silver Resonance (High Clarity)',
        '396.2 Hz · Grounded Hearth Pulse (Steady Output)',
        '612.0 Hz · Crisp Aether Overtones (Sensitive Reception)',
      ];
      onCalibrate(readings[Math.floor(Math.random() * readings.length)]);
    }, 650);
  };

  return (
    <div style={{ background: '#ffffff', border: `1.5px solid ${calibrated ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
            <Activity size={14} style={{ color: PALETTE.mountbattenPink }} /> Aura &amp; Energy Baseline Demonstration
          </div>
          <div className="text-[11px]" style={{ color: '#5c557d' }}>
            Measure your ambient aura signature for the Meridion registry (descriptive baseline — abilities still grow through play).
          </div>
        </div>
        <button
          type="button"
          onClick={runDemo}
          disabled={attuning}
          style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:brightness-110 disabled:opacity-50 transition"
        >
          <Sparkles size={13} /> {attuning ? 'Attuning Crystal…' : calibrated ? 'Re-measure Aura' : 'Run Aura Demonstration'}
        </button>
      </div>
      {resonanceReading && (
        <div className="rounded-xl px-3.5 py-2.5 text-xs font-mono font-semibold flex items-center justify-between" style={{ background: 'rgba(117,201,200,0.2)', color: '#1b5f63', border: `1px solid ${PALETTE.pearlAqua}` }}>
          <span>Measured Signature: {resonanceReading}</span>
          <Check size={14} />
        </div>
      )}
    </div>
  );
}

// ── 4. ASSESSMENT CENTER: COMPETENCIES & INTERACTIVE ACTIVITIES ──
const COMPETENCY_SCENARIOS = [
  {
    id: 'logic',
    title: 'Civic Verification & Logic',
    prompt: 'A courier hands you an AURA notice stamped with tomorrow’s date and a mismatched realm code. What is your first move?',
    options: [
      { id: 'verify', label: 'Cross-check the MAID & archive header before acting', trait: 'Methodical Analyst' },
      { id: 'question', label: 'Question the courier calmly to trace who dispatched it', trait: 'Field Investigator' },
      { id: 'escalate', label: 'Flag the discrepancy directly to the Civic Registry desk', trait: 'Protocol Guardian' },
    ],
  },
  {
    id: 'diplomacy',
    title: 'Inter-Realm Etiquette',
    prompt: 'Two merchants from Fross and Kaji are arguing over a misrouted parcel outside Vector House. How do you step in?',
    options: [
      { id: 'mediate', label: 'Listen to both sides and broker a fair delivery split', trait: 'Natural Mediator' },
      { id: 'solve', label: 'Check the postal tracking seal and resolve the root error', trait: 'Pragmatic Problem-Solver' },
      { id: 'defuse', label: 'Use warmth and humor to cool tempers before sorting it out', trait: 'Charismatic Envoy' },
    ],
  },
  {
    id: 'arcane',
    title: 'Arcane & Technical Safety',
    prompt: 'A neighborhood lantern conduit begins humming with unstable aether feedback during twilight.',
    options: [
      { id: 'isolate', label: 'Clear bystanders first and alert municipal engineers', trait: 'Safety-First Responder' },
      { id: 'diagnose', label: 'Observe the harmonic pattern from a safe distance to log it', trait: 'Arcane Researcher' },
      { id: 'improvise', label: 'Ground the stray charge with an insulated charm or tool', trait: 'Resourceful Tinkerer' },
    ],
  },
] as const;

export function AssessmentCenterPanel({
  assessment,
  onChange,
  sfxVolume,
}: {
  assessment: AssessmentState;
  onChange: (next: AssessmentState) => void;
  sfxVolume: number;
}) {
  const badges = COMPETENCY_SCENARIOS
    .map((s) => s.options.find(o => o.id === assessment.answers[s.id])?.trait)
    .filter(Boolean) as string[];

  return (
    <div className="space-y-4">
      {badges.length > 0 && (
        <div className="rounded-xl px-4 py-3 flex flex-wrap items-center gap-2 text-xs" style={{ background: 'rgba(117,201,200,0.2)', border: `1px solid ${PALETTE.pearlAqua}`, color: '#1b5f63' }}>
          <strong>Civic Readiness Profile:</strong>
          {badges.map(b => (
            <span key={b} className="rounded-full px-2.5 py-0.5 font-semibold" style={{ background: '#ffffff', color: PALETTE.americanBlue }}>
              {b}
            </span>
          ))}
        </div>
      )}

      {COMPETENCY_SCENARIOS.map((sc, idx) => {
        const picked = assessment.answers[sc.id];
        return (
          <div key={sc.id} style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-2.5">
            <div className="text-[10px] font-mono uppercase font-bold" style={{ color: PALETTE.mountbattenPink }}>
              Activity {idx + 1} · {sc.title}
            </div>
            <p className="text-xs font-semibold" style={{ color: PALETTE.americanBlue }}>{sc.prompt}</p>
            <div className="grid grid-cols-1 gap-2">
              {sc.options.map((opt) => {
                const active = picked === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange({ answers: { ...assessment.answers, [sc.id]: opt.id } });
                      registrationSfx.click(sfxVolume);
                    }}
                    style={{
                      background: active ? PALETTE.americanBlue : PALETTE.floralWhite,
                      color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                      border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                    }}
                    className="rounded-xl px-3.5 py-2.5 text-left text-xs font-medium flex items-center justify-between gap-2 transition"
                  >
                    <span>{opt.label}</span>
                    <span className="text-[10px] font-mono opacity-80 shrink-0">{opt.trait}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── 5. COMMUNICATIONS CENTER (PHONE NUMBER, PAIRING, SMS, CALL, EMAIL, MAI SYNC) ──
export function CommunicationsCenterPanel({
  displayName,
  regionCode,
  personalEmailPreview,
  comms,
  onChange,
  sfxVolume,
}: {
  displayName: string;
  regionCode: string;
  personalEmailPreview: string;
  comms: CommsSetupState;
  onChange: (next: CommsSetupState) => void;
  sfxVolume: number;
}) {
  const [poolSeed, setPoolSeed] = useState(1);

  const availableNumbers = React.useMemo(() => {
    const list: string[] = [];
    for (let i = 0; i < 6; i++) {
      const exch = 210 + ((poolSeed * 73 + i * 137) % 740);
      const line = 1000 + ((poolSeed * 919 + i * 1453) % 8900);
      list.push(`+1 (${regionCode}) ${exch}-${line}`);
    }
    return list;
  }, [regionCode, poolSeed]);

  useEffect(() => {
    if (!comms.phoneNumber && availableNumbers[0]) {
      onChange({ ...comms, phoneNumber: availableNumbers[0] });
    }
  }, [availableNumbers, comms, onChange]);

  const handleTriggerCall = () => {
    registrationSfx.callRing(sfxVolume);
    onChange({ ...comms, callState: 'ringing' });
  };

  return (
    <div className="space-y-4">
      {/* Phone Number Selection */}
      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Phone size={14} style={{ color: PALETTE.mountbattenPink }} /> Meridion Phone Number Selection
            </div>
            <div className="text-[11px]" style={{ color: '#5c557d' }}>Accept your assigned number or pick from available lines in region <span className="font-mono font-bold">{regionCode}</span>.</div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPoolSeed(s => s + 1);
              registrationSfx.click(sfxVolume);
            }}
            style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
          >
            <RefreshCw size={11} /> New Numbers
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {availableNumbers.map((num) => {
            const active = comms.phoneNumber === num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => {
                  onChange({ ...comms, phoneNumber: num });
                  registrationSfx.click(sfxVolume);
                }}
                style={{
                  background: active ? PALETTE.americanBlue : PALETTE.floralWhite,
                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                  border: `1.5px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                }}
                className="rounded-xl px-3 py-2 text-xs font-mono font-bold flex items-center justify-between transition"
              >
                <span>{num}</span>
                {active && <Check size={12} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Device Pairing & SMS Test */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Virtual Phone <-> Computer Pairing */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${comms.devicePaired ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Smartphone size={14} style={{ color: PALETTE.mountbattenPink }} /> Device Pairing
            </span>
            {comms.devicePaired && <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>LINKED</span>}
          </div>
          <p className="text-[11px]" style={{ color: '#5c557d' }}>
            Pair your virtual Meridion handset with your MiraverseOSx desktop terminal.
          </p>
          <div className="rounded-xl px-3 py-2 font-mono text-xs text-center font-bold tracking-[0.2em]" style={{ background: PALETTE.lavender, color: PALETTE.americanBlue }}>
            PAIR CODE: {comms.pairingCode}
          </div>
          <button
            type="button"
            onClick={() => {
              onChange({ ...comms, devicePaired: true });
              registrationSfx.scanSuccess(sfxVolume);
            }}
            style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
            className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 transition"
          >
            {comms.devicePaired ? 'Devices Paired ✓' : 'Pair Virtual Phone & Computer'}
          </button>
        </div>

        {/* SMS Verification from MAI */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${comms.smsVerified ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <MessageSquare size={14} style={{ color: PALETTE.mountbattenPink }} /> Communications Test (SMS)
            </span>
            {comms.smsVerified && <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>VERIFIED</span>}
          </div>
          {!comms.smsSent ? (
            <>
              <p className="text-[11px]" style={{ color: '#5c557d' }}>Send a live verification text from MAI to {comms.phoneNumber || 'your new line'}.</p>
              <button
                type="button"
                onClick={() => {
                  onChange({ ...comms, smsSent: true });
                  registrationSfx.smsPing(sfxVolume);
                }}
                style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
                className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 transition"
              >
                Send Verification SMS from MAI
              </button>
            </>
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl p-2.5 text-[11px]" style={{ background: PALETTE.floralWhite, border: `1px solid ${PALETTE.periwinkle}`, color: PALETTE.americanBlue }}>
                <strong>MAI:</strong> “Hello {displayName.trim() || 'Citizen'}! Your AURA verification code is <span className="font-mono font-bold">{comms.smsCode}</span>.”
              </div>
              {!comms.smsVerified && (
                <button
                  type="button"
                  onClick={() => {
                    onChange({ ...comms, smsVerified: true });
                    registrationSfx.scanSuccess(sfxVolume);
                  }}
                  style={{ background: '#1b5f63', color: '#ffffff' }}
                  className="w-full rounded-xl py-1.5 text-xs font-bold"
                >
                  Confirm Code {comms.smsCode}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Test Call & Email Verification */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Simulated Incoming Test Call */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${comms.callState === 'completed' ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <PhoneCall size={14} style={{ color: PALETTE.mountbattenPink }} /> Simulated Test Call
            </span>
            {comms.callState === 'completed' && <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>TESTED</span>}
          </div>
          {comms.callState === 'idle' && (
            <>
              <p className="text-[11px]" style={{ color: '#5c557d' }}>Receive and answer your first simulated voice call from the AURA switchboard.</p>
              <button
                type="button"
                onClick={handleTriggerCall}
                style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
                className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 transition"
              >
                Ring My Virtual Phone
              </button>
            </>
          )}
          {comms.callState === 'ringing' && (
            <div className="rounded-xl p-3 space-y-2 text-center" style={{ background: 'linear-gradient(135deg, #474272, #8F7FAD)', color: '#fff' }}>
              <div className="text-xs font-bold animate-pulse">Incoming Call · MAI Civic Switchboard</div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onChange({ ...comms, callState: 'connected' });
                    registrationSfx.callConnect(sfxVolume);
                  }}
                  style={{ background: '#16a34a', color: '#fff', border: 'none' }}
                  className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold"
                >
                  <PhoneCall size={12} /> Answer
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...comms, callState: 'idle' })}
                  style={{ background: '#dc2626', color: '#fff', border: 'none' }}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"
                >
                  <PhoneOff size={12} /> Decline
                </button>
              </div>
            </div>
          )}
          {comms.callState === 'connected' && (
            <div className="rounded-xl p-3 space-y-2" style={{ background: PALETTE.floralWhite, border: `1px solid ${PALETTE.pearlAqua}` }}>
              <div className="text-[11px] font-semibold" style={{ color: '#1b5f63' }}>Connected · Audio Clear</div>
              <p className="text-[11px] italic" style={{ color: PALETTE.americanBlue }}>
                “Welcome to Meridion, {displayName.trim() || 'Citizen'}. Your voice relay is crystal clear and ready for desktop calls.”
              </p>
              <button
                type="button"
                onClick={() => {
                  onChange({ ...comms, callState: 'completed' });
                  registrationSfx.scanSuccess(sfxVolume);
                }}
                style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
                className="w-full rounded-lg py-1.5 text-xs font-bold"
              >
                End Call &amp; Confirm Line
              </button>
            </div>
          )}
          {comms.callState === 'completed' && (
            <div className="text-[11px] flex items-center justify-between" style={{ color: '#1b5f63' }}>
              <span>Voice relay verified on {comms.phoneNumber}.</span>
              <button type="button" onClick={handleTriggerCall} className="underline font-semibold" style={{ background: 'transparent', border: 'none', color: PALETTE.americanBlue }}>Replay</button>
            </div>
          )}
        </div>

        {/* Email Verification */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${comms.emailVerified ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Mail size={14} style={{ color: PALETTE.mountbattenPink }} /> AureMail Verification
            </span>
            {comms.emailVerified && <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>CONFIRMED</span>}
          </div>
          <div className="text-[11px] font-mono truncate" style={{ color: '#5c557d' }}>{personalEmailPreview}</div>
          {!comms.emailOpened ? (
            <button
              type="button"
              onClick={() => {
                onChange({ ...comms, emailOpened: true });
                registrationSfx.click(sfxVolume);
              }}
              style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
              className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 transition"
            >
              Open Verification Email
            </button>
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl p-2.5 text-[11px]" style={{ background: PALETTE.floralWhite, border: `1px solid ${PALETTE.periwinkle}`, color: PALETTE.americanBlue }}>
                <strong>Subject:</strong> Confirm your AureMail Citizen Inbox<br />
                Click below to activate mail routing for {displayName.trim() || 'your account'}.
              </div>
              {!comms.emailVerified && (
                <button
                  type="button"
                  onClick={() => {
                    onChange({ ...comms, emailVerified: true });
                    registrationSfx.scanSuccess(sfxVolume);
                  }}
                  style={{ background: '#1b5f63', color: '#ffffff' }}
                  className="w-full rounded-xl py-1.5 text-xs font-bold"
                >
                  Confirm AureMail Account
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MAI Synchronization Preferences */}
      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
          <Sparkles size={14} style={{ color: PALETTE.mountbattenPink }} /> MAI Synchronization &amp; Assistant Style
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {([
            { id: 'warm', label: 'Warm & Guiding' },
            { id: 'concise', label: 'Crisp & Concise' },
            { id: 'formal', label: 'Formal Archivist' },
            { id: 'playful', label: 'Playful & Curious' },
          ] as const).map((t) => {
            const active = comms.maiTone === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onChange({ ...comms, maiTone: t.id });
                  registrationSfx.click(sfxVolume);
                }}
                style={{
                  background: active ? PALETTE.americanBlue : PALETTE.lavender,
                  color: active ? PALETTE.floralWhite : PALETTE.americanBlue,
                  border: `1px solid ${active ? PALETTE.americanBlue : PALETTE.periwinkle}`,
                }}
                className="rounded-xl px-2.5 py-2 text-xs font-semibold transition"
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-4 text-xs" style={{ color: PALETTE.americanBlue }}>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={comms.maiBriefings} onChange={(e) => onChange({ ...comms, maiBriefings: e.target.checked })} />
            <span>Morning civic briefings</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={comms.maiVoiceChimes} onChange={(e) => onChange({ ...comms, maiVoiceChimes: e.target.checked })} />
            <span>MAI voice chimes &amp; greetings</span>
          </label>
        </div>
      </div>
    </div>
  );
}

// ── 6. SECURITY CENTER & ACCESSIBILITY CALIBRATION ──
export function SecurityAndAccessibilityPanel({
  biometrics,
  security,
  onSecurityChange,
  prefs,
  onPrefsChange,
}: {
  biometrics: BiometricState;
  security: SecuritySetupState;
  onSecurityChange: (next: SecuritySetupState) => void;
  prefs: InterfacePreferences;
  onPrefsChange: (next: InterfacePreferences) => void;
}) {
  const [generatingKey, setGeneratingKey] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleGenerateKey = () => {
    if (generatingKey) return;
    setGeneratingKey(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks++;
      registrationSfx.keyGenTick(prefs.effectsVolume);
      if (ticks >= 6) {
        window.clearInterval(timer);
        setGeneratingKey(false);
        const seg = () => Math.random().toString(36).slice(2, 6).toUpperCase();
        onSecurityChange({
          ...security,
          keyGenerated: true,
          securityKey: `AURA-KEY-${seg()}-${seg()}-${seg()}`,
        });
        registrationSfx.scanSuccess(prefs.effectsVolume);
      }
    }, 110);
  };

  const handleTestAuth = () => {
    if (security.authMethod === 'pin' && security.authPin.trim().length < 4) return;
    onSecurityChange({ ...security, authTested: true });
    registrationSfx.scanSuccess(prefs.effectsVolume);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Biometric Authentication Test */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${security.authTested ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Lock size={14} style={{ color: PALETTE.mountbattenPink }} /> Biometric Auth Test
            </span>
            {security.authTested && <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>UNLOCKED</span>}
          </div>
          <div className="flex gap-2">
            {(['fingerprint', 'pin'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSecurityChange({ ...security, authMethod: m, authTested: false })}
                style={{
                  background: security.authMethod === m ? PALETTE.americanBlue : PALETTE.lavender,
                  color: security.authMethod === m ? PALETTE.floralWhite : PALETTE.americanBlue,
                  border: `1px solid ${PALETTE.periwinkle}`,
                }}
                className="flex-1 rounded-lg py-1.5 text-[11px] font-semibold"
              >
                {m === 'fingerprint' ? 'Registered Fingerprint' : '4-Digit Passcode'}
              </button>
            ))}
          </div>
          {security.authMethod === 'pin' ? (
            <input
              type="password"
              maxLength={8}
              value={security.authPin}
              onChange={(e) => onSecurityChange({ ...security, authPin: e.target.value })}
              placeholder="Enter 4+ digit fallback PIN"
              style={{ background: PALETTE.floralWhite, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
              className="w-full rounded-xl px-3 py-2 text-xs font-mono"
            />
          ) : (
            <div className="text-[11px]" style={{ color: '#5c557d' }}>
              {biometrics.fingerprintDone
                ? `Using registered dermal template ${biometrics.fingerprintHash}.`
                : 'Quick-verify with simulated fingerprint sensor (or scan in Biometric Lab).'}
            </div>
          )}
          <button
            type="button"
            disabled={security.authMethod === 'pin' && security.authPin.trim().length < 4}
            onClick={handleTestAuth}
            style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
            className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 disabled:opacity-45 transition"
          >
            {security.authTested ? 'Authentication Verified ✓' : 'Test Sign-In Authentication'}
          </button>
        </div>

        {/* Secure Key Generation */}
        <div style={{ background: '#ffffff', border: `1.5px solid ${security.keyGenerated ? PALETTE.pearlAqua : PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <KeyRound size={14} style={{ color: PALETTE.mountbattenPink }} /> Secure Key Generation
            </span>
            {security.keyGenerated && <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(117,201,200,0.25)', color: '#1b5f63' }}>MINTED</span>}
          </div>
          <p className="text-[11px]" style={{ color: '#5c557d' }}>
            Generate your personal cryptographic credential for ORYN Vault and encrypted civic records.
          </p>
          {security.securityKey && (
            <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 font-mono text-[11px] font-bold" style={{ background: PALETTE.lavender, color: PALETTE.americanBlue }}>
              <span className="truncate">{security.securityKey}</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(security.securityKey).catch(() => {});
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1200);
                }}
                style={{ background: 'transparent', border: 'none', color: PALETTE.americanBlue }}
                className="inline-flex items-center gap-1 text-[10px] shrink-0"
              >
                <Copy size={11} /> {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={generatingKey}
            onClick={handleGenerateKey}
            style={{ background: PALETTE.americanBlue, color: PALETTE.floralWhite }}
            className="w-full rounded-xl py-2 text-xs font-bold hover:brightness-110 disabled:opacity-50 transition flex items-center justify-center gap-1.5"
          >
            <Cpu size={13} /> {generatingKey ? 'Synthesizing Entropy…' : security.keyGenerated ? 'Rotate Security Key' : 'Generate Citizen Security Key'}
          </button>
        </div>
      </div>

      {/* Accessibility & Audio Calibration */}
      <div style={{ background: '#ffffff', border: `1.5px solid ${PALETTE.periwinkle}` }} className="rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: PALETTE.americanBlue }}>
              <Sliders size={14} style={{ color: PALETTE.mountbattenPink }} /> Accessibility &amp; Audio Calibration
            </div>
            <div className="text-[11px]" style={{ color: '#5c557d' }}>Saved directly to your MiraverseOSx device comfort preferences.</div>
          </div>
          <button
            type="button"
            onClick={() => registrationSfx.scanSuccess(prefs.effectsVolume || 70)}
            style={{ background: PALETTE.lavender, color: PALETTE.americanBlue, border: `1px solid ${PALETTE.periwinkle}` }}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
          >
            {prefs.effectsVolume > 0 ? <Volume2 size={12} /> : <VolumeX size={12} />} Test Sound
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs font-semibold block" style={{ color: PALETTE.americanBlue }}>
            <div className="flex justify-between">
              <span>Sound Effects Volume</span>
              <span className="font-mono text-[11px]" style={{ color: PALETTE.mountbattenPink }}>{prefs.effectsVolume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={prefs.effectsVolume}
              onChange={(e) => onPrefsChange({ ...prefs, effectsVolume: Number(e.target.value) })}
              className="w-full accent-[#474272]"
            />
          </label>

          <div className="space-y-1">
            <span className="text-xs font-semibold block" style={{ color: PALETTE.americanBlue }}>Text Scale</span>
            <div className="flex gap-1.5">
              {(['small', 'default', 'large', 'xlarge'] as InterfaceTextScale[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => onPrefsChange({ ...prefs, textScale: sc })}
                  style={{
                    background: prefs.textScale === sc ? PALETTE.americanBlue : PALETTE.lavender,
                    color: prefs.textScale === sc ? PALETTE.floralWhite : PALETTE.americanBlue,
                    border: `1px solid ${PALETTE.periwinkle}`,
                  }}
                  className="flex-1 rounded-lg py-1 text-[10.5px] font-semibold capitalize"
                >
                  {sc === 'xlarge' ? 'XL' : sc}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-semibold block" style={{ color: PALETTE.americanBlue }}>Motion &amp; Animations</span>
            <div className="flex gap-1.5">
              {(['full', 'system', 'reduce'] as InterfaceReducedMotion[]).map((rm) => (
                <button
                  key={rm}
                  type="button"
                  onClick={() => onPrefsChange({ ...prefs, reducedMotion: rm })}
                  style={{
                    background: prefs.reducedMotion === rm ? PALETTE.americanBlue : PALETTE.lavender,
                    color: prefs.reducedMotion === rm ? PALETTE.floralWhite : PALETTE.americanBlue,
                    border: `1px solid ${PALETTE.periwinkle}`,
                  }}
                  className="flex-1 rounded-lg py-1 text-[10.5px] font-semibold capitalize"
                >
                  {rm === 'reduce' ? 'Reduced' : rm}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-semibold block" style={{ color: PALETTE.americanBlue }}>Glass Transparency</span>
            <div className="flex gap-1.5">
              {(['full', 'reduced', 'solid'] as InterfaceTransparency[]).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => onPrefsChange({ ...prefs, transparency: tr })}
                  style={{
                    background: prefs.transparency === tr ? PALETTE.americanBlue : PALETTE.lavender,
                    color: prefs.transparency === tr ? PALETTE.floralWhite : PALETTE.americanBlue,
                    border: `1px solid ${PALETTE.periwinkle}`,
                  }}
                  className="flex-1 rounded-lg py-1 text-[10.5px] font-semibold capitalize"
                >
                  {tr}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl px-4 py-2.5 text-xs flex items-center gap-2" style={{ background: PALETTE.lavender, color: PALETTE.americanBlue }}>
        <ShieldCheck size={14} style={{ color: PALETTE.mountbattenPink }} />
        <span>All security credentials and comfort settings carry directly into your MiraverseOSx session.</span>
      </div>
    </div>
  );
}
