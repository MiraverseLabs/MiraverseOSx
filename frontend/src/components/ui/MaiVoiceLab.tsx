import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu, Download, Layers, Play, RefreshCw, Sliders, Square, Trash2, Volume2,
} from 'lucide-react';

interface FilterParams {
  presence_db: number;
  resonance_mix: number;
  echo_mix: number;
  modulation_depth: number;
  comp_ratio: number;
  target_rms_db: number;
}

const DEFAULT_FILTER: FilterParams = {
  presence_db: 5.6,
  resonance_mix: 0.10,
  echo_mix: 0.085,
  modulation_depth: 0.022,
  comp_ratio: 2.6,
  target_rms_db: -19.5,
};

export default function MaiVoiceLab() {
  const [health, setHealth] = useState<any>(null);
  const [cacheData, setCacheData] = useState<any>(null);
  const [text, setText] = useState('Welcome back. Your system is fully operational.');
  const [referenceId, setReferenceId] = useState('mai-reference-amber');
  const [exaggeration, setExaggeration] = useState(0.30);
  const [cfgWeight, setCfgWeight] = useState(0.50);
  const [applyFilter, setApplyFilter] = useState(true);
  const [filterParams, setFilterParams] = useState<FilterParams>(DEFAULT_FILTER);
  const [forceRegenerate, setForceRegenerate] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const [statusMsg, setStatusMsg] = useState('');

  // Batch generation state
  const [batchText, setBatchText] = useState(
    'Good morning. Your daily schedule is ready.\nA new civic dispatch has arrived in AureMail.',
  );
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchResult, setBatchResult] = useState<any>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const refreshStatus = async () => {
    try {
      const [hRes, cRes] = await Promise.all([
        fetch('/api/mai-tts/health'),
        fetch('/api/mai-tts/cache'),
      ]);
      if (hRes.ok) {
        const h = await hRes.json();
        setHealth(h);
        if (h.references?.length && !referenceId) {
          setReferenceId(h.references[0].id);
        }
      }
      if (cRes.ok) setCacheData(await cRes.json());
    } catch {
      setStatusMsg('MAI Local TTS service is currently offline on port 5015.');
    }
  };

  useEffect(() => {
    void refreshStatus();
  }, []);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
  };

  const playUrl = (url: string) => {
    stopAudio();
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.play().catch((err) => setStatusMsg(`Playback error: ${err?.message || err}`));
  };

  const handleSynthesize = async () => {
    if (!text.trim() || generating) return;
    setGenerating(true);
    setStatusMsg('Synthesizing locally with Chatterbox TTS…');
    try {
      const res = await fetch('/api/mai-tts/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.trim(),
          exaggeration,
          cfgWeight,
          referenceId,
          applyFilter,
          filterParams,
          forceRegenerate,
          includeRaw: true,
          allowPrerecorded: false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatusMsg(data?.error || `Synthesis failed (HTTP ${res.status}).`);
      } else {
        setLastResult(data);
        setStatusMsg(
          `Ready (${data.source}) · ${data.generationMs} ms · ${data.durationSec ?? '?'}s · ${data.device}`,
        );
        void refreshStatus();
      }
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not reach MAI Local TTS service.');
    } finally {
      setGenerating(false);
    }
  };

  const handleBatchGenerate = async () => {
    const lines = batchText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length || batchRunning) return;
    setBatchRunning(true);
    setStatusMsg(`Generating batch of ${lines.length} phrases…`);
    try {
      const res = await fetch('/api/mai-tts/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: lines.map((line) => ({ text: line })),
          exaggeration,
          cfgWeight,
          referenceId,
          applyFilter,
          filterParams,
        }),
      });
      const data = await res.json();
      setBatchResult(data);
      setStatusMsg(`Batch complete: ${data.succeeded}/${data.total} succeeded.`);
      void refreshStatus();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Batch generation failed.');
    } finally {
      setBatchRunning(false);
    }
  };

  const handleImportBatchFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(raw);
        const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.lines) ? parsed.lines : [];
        const lines = arr.map((x: any) => (typeof x === 'string' ? x : x?.text || '')).filter(Boolean);
        setBatchText(lines.join('\n'));
      } catch {
        setStatusMsg('Could not parse JSON dialogue file.');
      }
    } else {
      setBatchText(raw);
    }
  };

  const handleClearCache = async () => {
    await fetch('/api/mai-tts/cache', { method: 'DELETE' });
    setStatusMsg('Cleared dynamic MAI audio cache (prerecorded assets preserved).');
    void refreshStatus();
  };

  const handleDeleteEntry = async (key: string) => {
    await fetch(`/api/mai-tts/cache/${encodeURIComponent(key)}`, { method: 'DELETE' });
    void refreshStatus();
  };

  const hw = health?.hardware;

  return (
    <section aria-label="MAI Voice Testing Lab" className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300/30 pb-3">
        <div>
          <h3 className="text-base font-bold flex items-center gap-2">
            <Volume2 size={16} /> MAI Local Voice Lab (Chatterbox TTS + Futuristic AI)
          </h3>
          <p className="opacity-75 mt-0.5">
            Development utility for testing synthesis, comparing raw vs. Futuristic AI audio, batch generation, and cache management.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshStatus()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-400/40 px-2.5 py-1.5 font-semibold"
        >
          <RefreshCw size={12} /> Refresh Status
        </button>
      </div>

      {/* Hardware & Engine Telemetry */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-xl border border-slate-400/30 p-2.5">
          <div className="text-[10px] uppercase opacity-70 flex items-center gap-1"><Cpu size={11} /> Device</div>
          <div className="font-mono font-bold mt-0.5">{hw ? (hw.gpuName || hw.device) : 'Checking…'}</div>
        </div>
        <div className="rounded-xl border border-slate-400/30 p-2.5">
          <div className="text-[10px] uppercase opacity-70">Model Status</div>
          <div className="font-mono font-bold mt-0.5">
            {hw?.modelLoaded ? `Loaded (${hw.modelLoadTimeMs} ms)` : hw?.chatterboxInstalled ? 'Ready (lazy)' : 'Installing/Offline'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-400/30 p-2.5">
          <div className="text-[10px] uppercase opacity-70">VRAM / CPUs</div>
          <div className="font-mono font-bold mt-0.5">
            {hw?.vramTotalMb ? `${hw.vramAllocatedMb ?? 0} / ${hw.vramTotalMb} MB` : `${hw?.cpuCount ?? '—'} CPUs`}
          </div>
        </div>
        <div className="rounded-xl border border-slate-400/30 p-2.5">
          <div className="text-[10px] uppercase opacity-70">Cache / Prerecorded</div>
          <div className="font-mono font-bold mt-0.5">
            {cacheData ? `${cacheData.count} cached (${cacheData.totalMb} MB)` : '—'} · {health?.prerecordedCount ?? 12} sys
          </div>
        </div>
      </div>

      {/* Synthesis Input & Controls */}
      <div className="rounded-2xl border border-slate-400/30 p-4 space-y-3">
        <label className="block space-y-1">
          <span className="font-bold">Dialogue Text</span>
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-xl border border-slate-400/40 bg-transparent p-2.5 text-xs"
            placeholder="Enter MAI dialogue to synthesize…"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 block">
            <span className="font-semibold">Reference Voice</span>
            <select
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              className="w-full rounded-lg border border-slate-400/40 bg-transparent px-2.5 py-1.5"
            >
              {(health?.references || [{ id: 'mai-reference-amber', filename: 'mai-reference-amber.wav' }]).map((r: any) => (
                <option key={r.id} value={r.id}>{r.id}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 block">
            <span className="font-semibold">Exaggeration: {exaggeration.toFixed(2)}</span>
            <input type="range" min={0} max={1} step={0.05} value={exaggeration} onChange={(e) => setExaggeration(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1 block">
            <span className="font-semibold">CFG / Pace: {cfgWeight.toFixed(2)}</span>
            <input type="range" min={0.1} max={1} step={0.05} value={cfgWeight} onChange={(e) => setCfgWeight(Number(e.target.value))} className="w-full" />
          </label>
        </div>

        {/* Futuristic AI Filter Sliders */}
        <details className="rounded-xl border border-slate-400/25 p-3">
          <summary className="cursor-pointer font-semibold flex items-center gap-1.5">
            <Sliders size={12} /> Futuristic AI Audio Processing Parameters (24 kHz WAV · Pitch: None)
          </summary>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
            <label className="block">
              <span>Presence EQ ({filterParams.presence_db.toFixed(1)} dB)</span>
              <input type="range" min={0} max={9} step={0.2} value={filterParams.presence_db} onChange={(e) => setFilterParams(p => ({ ...p, presence_db: Number(e.target.value) }))} className="w-full" />
            </label>
            <label className="block">
              <span>Digital Resonance ({(filterParams.resonance_mix * 100).toFixed(0)}%)</span>
              <input type="range" min={0} max={0.25} step={0.01} value={filterParams.resonance_mix} onChange={(e) => setFilterParams(p => ({ ...p, resonance_mix: Number(e.target.value) }))} className="w-full" />
            </label>
            <label className="block">
              <span>Short Echo ({(filterParams.echo_mix * 100).toFixed(1)}%)</span>
              <input type="range" min={0} max={0.22} step={0.005} value={filterParams.echo_mix} onChange={(e) => setFilterParams(p => ({ ...p, echo_mix: Number(e.target.value) }))} className="w-full" />
            </label>
            <label className="block">
              <span>Modulation ({(filterParams.modulation_depth * 100).toFixed(1)}%)</span>
              <input type="range" min={0} max={0.08} step={0.002} value={filterParams.modulation_depth} onChange={(e) => setFilterParams(p => ({ ...p, modulation_depth: Number(e.target.value) }))} className="w-full" />
            </label>
            <label className="block">
              <span>Compression ({filterParams.comp_ratio.toFixed(1)}:1)</span>
              <input type="range" min={1} max={5} step={0.2} value={filterParams.comp_ratio} onChange={(e) => setFilterParams(p => ({ ...p, comp_ratio: Number(e.target.value) }))} className="w-full" />
            </label>
            <label className="block">
              <span>Target RMS ({filterParams.target_rms_db.toFixed(1)} dB)</span>
              <input type="range" min={-26} max={-14} step={0.5} value={filterParams.target_rms_db} onChange={(e) => setFilterParams(p => ({ ...p, target_rms_db: Number(e.target.value) }))} className="w-full" />
            </label>
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={applyFilter} onChange={(e) => setApplyFilter(e.target.checked)} />
            Apply Futuristic AI Filter
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={forceRegenerate} onChange={(e) => setForceRegenerate(e.target.checked)} />
            Force Regenerate
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={generating || !text.trim()}
            onClick={() => void handleSynthesize()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white px-3.5 py-2 font-bold disabled:opacity-50"
          >
            <Play size={13} /> {generating ? 'Synthesizing…' : 'Generate Speech'}
          </button>
          <button
            type="button"
            onClick={stopAudio}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/40 px-3 py-2 font-semibold"
          >
            <Square size={12} /> Stop
          </button>
          <button
            type="button"
            onClick={() => playUrl('/api/mai-tts/audio/benchmark/mai-futuristic-ai.wav')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/40 px-3 py-2 font-semibold"
          >
            <Play size={12} /> Play Approved Benchmark
          </button>
          {lastResult?.url && (
            <>
              <button
                type="button"
                onClick={() => playUrl(lastResult.url)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-2 font-semibold"
              >
                <Play size={12} /> Play Processed
              </button>
              {lastResult.rawUrl && (
                <button
                  type="button"
                  onClick={() => playUrl(lastResult.rawUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/40 px-3 py-2 font-semibold"
                >
                  <Play size={12} /> Play Raw
                </button>
              )}
              <a
                href={lastResult.url}
                download={lastResult.filename}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/40 px-3 py-2 font-semibold"
              >
                <Download size={12} /> Save WAV
              </a>
            </>
          )}
        </div>
        {statusMsg && <p role="status" className="font-mono text-[11px] opacity-85">{statusMsg}</p>}
      </div>

      {/* Batch Generation */}
      <div className="rounded-2xl border border-slate-400/30 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="flex items-center gap-1.5"><Layers size={14} /> Batch Generation (TXT / JSON)</strong>
          <label className="rounded-lg border border-slate-400/40 px-2.5 py-1 cursor-pointer font-semibold">
            Import TXT / JSON
            <input type="file" accept=".txt,.json" className="hidden" onChange={(e) => void handleImportBatchFile(e)} />
          </label>
        </div>
        <textarea
          rows={3}
          value={batchText}
          onChange={(e) => setBatchText(e.target.value)}
          className="w-full rounded-xl border border-slate-400/40 bg-transparent p-2.5 text-xs"
          placeholder="One phrase per line…"
        />
        <button
          type="button"
          disabled={batchRunning}
          onClick={() => void handleBatchGenerate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white px-3.5 py-2 font-bold disabled:opacity-50"
        >
          {batchRunning ? 'Running Batch…' : 'Generate Batch WAVs'}
        </button>
        {batchResult?.results?.length > 0 && (
          <ul className="space-y-1.5 pt-2">
            {batchResult.results.map((item: any) => (
              <li key={item.index} className="flex items-center justify-between gap-2 rounded-lg border border-slate-400/25 px-2.5 py-1.5">
                <span className="truncate">
                  <strong>{item.filename}</strong> — {item.ok ? `${item.generationMs} ms` : item.error}
                </span>
                {item.ok && item.url && (
                  <button type="button" onClick={() => playUrl(item.url)} className="rounded border border-slate-400/40 px-2 py-0.5 font-semibold">
                    Preview
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Cache Inspection */}
      <div className="rounded-2xl border border-slate-400/30 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <strong>Dynamic Audio Cache ({cacheData?.count ?? 0} entries · {cacheData?.totalMb ?? 0} MB)</strong>
          <button
            type="button"
            onClick={() => void handleClearCache()}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/50 px-2.5 py-1 font-semibold text-rose-400"
          >
            <Trash2 size={12} /> Clear Cache
          </button>
        </div>
        {cacheData?.entries?.length > 0 ? (
          <ul className="space-y-1.5 max-h-48 overflow-y-auto">
            {cacheData.entries.map((entry: any) => (
              <li key={entry.cacheKey} className="flex items-center justify-between gap-2 rounded-lg border border-slate-400/25 px-2.5 py-1.5">
                <div className="truncate">
                  <div className="font-semibold truncate">{entry.text}</div>
                  <div className="font-mono text-[10px] opacity-70">
                    {entry.filename} · {entry.durationSec}s · {entry.device} · {entry.hits} hits
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => playUrl(entry.url)} className="rounded border border-slate-400/40 px-2 py-0.5">Play</button>
                  <button type="button" onClick={() => void handleDeleteEntry(entry.cacheKey)} className="rounded border border-rose-400/40 px-2 py-0.5">Del</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="opacity-70">No dynamically cached MAI recordings yet.</p>
        )}
      </div>
    </section>
  );
}
