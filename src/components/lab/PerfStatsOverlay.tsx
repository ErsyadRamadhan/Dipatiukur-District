import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import {
  formatPerfReportText,
  type PerfHeavyGroupEntry,
  type PerfLogLevel,
  type PerfSnapshot,
} from '../../lab3d/perfProfiler';

interface PerfStatsOverlayProps {
  getPerfSnapshot: () => PerfSnapshot | null;
  onSetProfilerEnabled: (enabled: boolean) => void;
  onForceScan: () => PerfHeavyGroupEntry[];
  onClearLogs: () => void;
}

function getFpsColorClass(fps: number): string {
  if (fps >= 45) return 'text-emerald-400';
  if (fps >= 25) return 'text-amber-300';
  return 'text-rose-400';
}

function getBottleneckBadge(kind: PerfSnapshot['bottleneck']): { label: string; cls: string } {
  switch (kind) {
    case 'SMOOTH':
      return { label: 'LANCAR', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
    case 'HIGH_DRAW_CALLS':
      return { label: 'DRAW CALLS', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
    case 'HIGH_TRIANGLES':
      return { label: 'HIGH TRIS', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
    case 'CPU_BOUND':
      return { label: 'CPU BERAT', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
    case 'GPU_BOUND':
    default:
      return { label: 'GPU BERAT', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' };
  }
}

function getLogLevelClass(level: PerfLogLevel): string {
  if (level === 'SPIKE') return 'text-rose-300 bg-rose-500/20 border-rose-500/40';
  if (level === 'WARN') return 'text-amber-200 bg-amber-500/20 border-amber-500/40';
  return 'text-sky-300 bg-sky-500/15 border-sky-500/35';
}

export const PerfStatsOverlay: React.FC<PerfStatsOverlayProps> = ({
  getPerfSnapshot,
  onSetProfilerEnabled,
  onForceScan,
  onClearLogs,
}) => {
  const perfStatsOpen = useLabStore((s) => s.perfStatsOpen);
  const togglePerfStatsOpen = useLabStore((s) => s.togglePerfStatsOpen);
  const setPerfStatsOpen = useLabStore((s) => s.setPerfStatsOpen);

  const [snapshot, setSnapshot] = useState<PerfSnapshot | null>(null);
  const [compact, setCompact] = useState(false);
  const [paused, setPaused] = useState(false);
  const [logFilter, setLogFilter] = useState<'ALL' | 'SPIKE' | 'WARN'>('ALL');
  const [copied, setCopied] = useState(false);

  // Global F3 shortcut to toggle Performance Stats & Profiler Logs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'F3') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      togglePerfStatsOpen();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePerfStatsOpen]);

  // Enable/disable engine profiler hooks only when panel is open (0 overhead when closed!)
  useEffect(() => {
    onSetProfilerEnabled(perfStatsOpen);
    if (perfStatsOpen) {
      setSnapshot(getPerfSnapshot());
    }
    return () => {
      if (perfStatsOpen) {
        onSetProfilerEnabled(false);
      }
    };
  }, [perfStatsOpen, onSetProfilerEnabled, getPerfSnapshot]);

  // Poll live telemetry at 4 Hz while open and unpaused
  useEffect(() => {
    if (!perfStatsOpen || paused) return;
    const id = window.setInterval(() => {
      const next = getPerfSnapshot();
      if (next) setSnapshot(next);
    }, 250);
    return () => window.clearInterval(id);
  }, [perfStatsOpen, paused, getPerfSnapshot]);

  const handleCopyReport = useCallback(() => {
    const snap = getPerfSnapshot() ?? snapshot;
    if (!snap) return;
    const report = formatPerfReportText(snap);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(report).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }).catch(() => {});
    }
  }, [getPerfSnapshot, snapshot]);

  const handleForceScan = useCallback(() => {
    onForceScan();
    const next = getPerfSnapshot();
    if (next) setSnapshot(next);
  }, [onForceScan, getPerfSnapshot]);

  const handleClearLogs = useCallback(() => {
    onClearLogs();
    const next = getPerfSnapshot();
    if (next) setSnapshot(next);
  }, [onClearLogs, getPerfSnapshot]);

  if (!perfStatsOpen || !snapshot) return null;

  const badge = getBottleneckBadge(snapshot.bottleneck);
  const filteredLogs = snapshot.logs
    .filter((l) => (logFilter === 'ALL' ? true : l.level === logFilter))
    .slice()
    .reverse();

  const phaseRows: Array<{ label: string; ms: number; color: string }> = [
    { label: 'Move/Col', ms: snapshot.phases.moveMs, color: 'bg-cyan-400' },
    { label: 'Lab/PC', ms: snapshot.phases.labMs, color: 'bg-blue-400' },
    { label: 'Courtyard', ms: snapshot.phases.courtyardMs, color: 'bg-emerald-400' },
    { label: 'Betuah', ms: snapshot.phases.betuahMs, color: 'bg-amber-400' },
    { label: 'WebGL', ms: snapshot.phases.renderMs, color: 'bg-sky-300' },
    { label: 'CSS3D', ms: snapshot.phases.css3dMs, color: 'bg-orange-400' },
  ];
  const maxPhaseScale = Math.max(16.7, snapshot.avgFrameMs, snapshot.phases.totalCpuMs);

  return (
    <aside
      data-testid="perf-stats-overlay"
      aria-label="Performance Stats & Profiler Logs"
      className="du-profiler app-ui"
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 p-2 bg-tarmac border-l-4 border-traffic shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          <span className={`font-bold text-[12px] ${getFpsColorClass(snapshot.fps)}`}>
            {snapshot.fps.toFixed(1)} FPS
          </span>
          <span className="text-slate-300 text-[11.5px]">
            (1%: {snapshot.low1PctFps.toFixed(0)})
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-[2px] border text-[11px] font-bold tracking-wide ${badge.cls}`}
          >
            {badge.label}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title={paused ? 'Lanjutkan update' : 'Pause update'}
            aria-label={paused ? 'Lanjutkan update' : 'Pause update'}
            onClick={() => setPaused((p) => !p)}
            className="p-1 rounded-[2px] hover:bg-slate-700/80 text-slate-300 hover:text-white active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
          >
            {paused ? <Play className="w-3 h-3" aria-hidden="true" /> : <Pause className="w-3 h-3" aria-hidden="true" />}
          </button>
          <button
            type="button"
            title="Scan objek 3D terberat sekarang"
            aria-label="Scan objek 3D terberat sekarang"
            onClick={handleForceScan}
            className="p-1 rounded-[2px] hover:bg-slate-700/80 text-slate-300 hover:text-sky-300 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Salin laporan perf & logs ke clipboard"
            aria-label="Salin laporan perf & logs ke clipboard"
            onClick={handleCopyReport}
            className="p-1 rounded-[2px] hover:bg-slate-700/80 text-slate-300 hover:text-emerald-300 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
          </button>
          <button
            type="button"
            title={compact ? 'Tampilkan detail lengkap' : 'Mode ringkas'}
            aria-label={compact ? 'Tampilkan detail lengkap' : 'Mode ringkas'}
            onClick={() => setCompact((c) => !c)}
            className="p-1 rounded-[2px] hover:bg-slate-700/80 text-slate-300 hover:text-white active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
          >
            {compact ? <ChevronDown className="w-3 h-3" aria-hidden="true" /> : <ChevronUp className="w-3 h-3" aria-hidden="true" />}
          </button>
          <button
            type="button"
            title="Tutup Perf Stats (F3)"
            aria-label="Tutup Perf Stats (F3)"
            onClick={() => setPerfStatsOpen(false)}
            className="p-1 rounded-[2px] hover:bg-rose-500/30 text-slate-300 hover:text-rose-200 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Compact Quick Line */}
      <div className="px-2.5 py-1 bg-[#0b1526]/90 border-b border-slate-800 flex items-center justify-between text-[11.5px] text-slate-300 shrink-0">
        <span>
          FT <strong className="text-white">{snapshot.avgFrameMs.toFixed(1)}ms</strong> (p95:{' '}
          {snapshot.p95FrameMs.toFixed(1)})
        </span>
        <span>
          CPU <strong className="text-sky-300">{snapshot.phases.totalCpuMs.toFixed(1)}ms</strong>
        </span>
        <span>
          Calls{' '}
          <strong className={snapshot.render.calls >= 300 ? 'text-rose-400' : 'text-emerald-300'}>
            {snapshot.render.calls}
          </strong>
        </span>
        <span>
          Tris{' '}
          <strong
            className={snapshot.render.triangles >= 400_000 ? 'text-rose-400' : 'text-amber-200'}
          >
            {(snapshot.render.triangles / 1000).toFixed(0)}K
          </strong>
        </span>
      </div>

      {!compact && (
        <div className="overflow-y-auto p-2.5 space-y-2.5">
          {/* Diagnosis Banner */}
          <div className={`px-2 py-1.5 rounded-[3px] border text-[11.5px] leading-snug ${badge.cls}`}>
            {snapshot.bottleneckReason}
          </div>

          {/* Frame-Time Sparkline (last 60 frames) */}
          <div className="rounded-[3px] bg-slate-950/70 border border-slate-800 p-1.5">
            <div className="flex items-center justify-between text-[9.5px] text-slate-300 mb-1">
              <span>FRAME TIME GRAPH (60f)</span>
              <span>
                {snapshot.viewport.width}x{snapshot.viewport.height} @
                {snapshot.viewport.pixelRatio.toFixed(2)}x · {snapshot.viewport.quality}
              </span>
            </div>
            <div className="h-[34px] flex items-end gap-[1.5px] relative">
              {/* 16.7ms (60 FPS) & 33.3ms (30 FPS) reference lines */}
              <div
                className="absolute inset-x-0 border-t border-dashed border-emerald-500/35 pointer-events-none"
                style={{ bottom: `${Math.min(100, (16.7 / 66) * 100)}%` }}
              />
              <div
                className="absolute inset-x-0 border-t border-dashed border-amber-500/35 pointer-events-none"
                style={{ bottom: `${Math.min(100, (33.3 / 66) * 100)}%` }}
              />
              {snapshot.frameHistory.map((ft, idx) => {
                const hPct = Math.max(4, Math.min(100, (ft / 66) * 100));
                const barCls =
                  ft <= 20 ? 'bg-emerald-400/90' : ft <= 35 ? 'bg-amber-400/90' : 'bg-rose-500/90';
                return (
                  <div
                    key={idx}
                    className={`flex-1 min-w-[2px] rounded-t-[1px] ${barCls}`}
                    style={{ height: `${hPct}%` }}
                  />
                );
              })}
            </div>
          </div>

          {/* WebGL & Memory Grid */}
          <div className="grid grid-cols-3 gap-1 text-[11.5px]">
            <div className="rounded bg-slate-900/80 border border-slate-800 px-1.5 py-1">
              <div className="text-slate-300 text-[11px]">GEOS / TEX</div>
              <div className="text-slate-100 font-semibold">
                {snapshot.render.geometries} / {snapshot.render.textures}
              </div>
            </div>
            <div className="rounded bg-slate-900/80 border border-slate-800 px-1.5 py-1">
              <div className="text-slate-300 text-[11px]">SHADERS / SHD</div>
              <div className="text-slate-100 font-semibold">
                {snapshot.render.programs} / {snapshot.render.shadowUpdatesPerSec}/s
              </div>
            </div>
            <div className="rounded bg-slate-900/80 border border-slate-800 px-1.5 py-1">
              <div className="text-slate-300 text-[11px]">JS HEAP</div>
              <div className="text-slate-100 font-semibold">
                {snapshot.memory.heapUsedMb !== null
                  ? `${snapshot.memory.heapUsedMb.toFixed(0)} MB`
                  : 'N/A'}
              </div>
            </div>
          </div>

          {/* CPU Phase Breakdown */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] text-slate-300">
              <span>CPU PHASE BREAKDOWN</span>
              <span>
                POS ({snapshot.player.x.toFixed(0)}, {snapshot.player.z.toFixed(0)})
              </span>
            </div>
            <div className="space-y-1">
              {phaseRows.map((row) => {
                const pct = Math.min(100, (row.ms / maxPhaseScale) * 100);
                return (
                  <div key={row.label} className="flex items-center gap-1.5 text-[11.5px]">
                    <span className="w-[62px] text-slate-300 shrink-0">{row.label}</span>
                    <div className="flex-1 h-2 rounded-[2px] bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-[2px] ${row.color}`}
                        style={{ width: `${Math.max(row.ms > 0.05 ? 3 : 0, pct)}%` }}
                      />
                    </div>
                    <span className="w-[40px] text-right text-slate-200 tabular-nums shrink-0">
                      {row.ms.toFixed(1)}ms
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Zone Culling Status */}
          <div className="space-y-1">
            <div className="text-[9.5px] text-slate-300">ZONA CULLING</div>
            <div className="flex flex-wrap gap-1">
              {snapshot.zones.map((z) => (
                <span
                  key={z.name}
                  className={`px-1.5 py-0.5 rounded-[2px] border text-[9.5px] ${
                    z.visible
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-300'
                  }`}
                >
                  {z.name}: {z.visible ? 'ON' : 'CULLED'}
                  {z.detail ? ` (${z.detail})` : ''}
                </span>
              ))}
            </div>
          </div>

          {/* Top 6 Heaviest Visible 3D Groups */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] text-slate-300">
              <span>TOP OBJEK TERBERAT (VISIBLE)</span>
              <span>TRIS / MESH</span>
            </div>
            <div className="rounded-[3px] bg-slate-950/70 border border-slate-800 divide-y divide-slate-800/80">
              {snapshot.heavyGroups.length === 0 ? (
                <div className="px-2 py-1.5 text-[11.5px] text-slate-300">
                  Klik tombol Scan untuk analisis mesh...
                </div>
              ) : (
                snapshot.heavyGroups.map((g, i) => (
                  <div
                    key={`${g.name}-${i}`}
                    className="px-2 py-1 flex items-center justify-between gap-2 text-[11.5px]"
                  >
                    <span className="truncate text-slate-200" title={g.name}>
                      {i + 1}. {g.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-amber-200">
                      {(g.triangles / 1000).toFixed(1)}K · {g.meshes}m
                      {g.shadowCasters > 0 ? (
                        <span className="text-rose-300"> · S:{g.shadowCasters}</span>
                      ) : null}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Live Profiler & Bottleneck Logs */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <span className="text-[9.5px] text-slate-300">LOGS ({filteredLogs.length})</span>
                {(['ALL', 'SPIKE', 'WARN'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLogFilter(tab)}
                    className={`px-1.5 py-0.5 rounded-[2px] text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer ${
                      logFilter === tab
                        ? 'bg-sky-500/30 text-sky-200 border border-sky-400/50'
                        : 'bg-slate-800/80 text-slate-300 border border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <button
                type="button"
                title="Bersihkan logs"
                aria-label="Bersihkan logs"
                onClick={handleClearLogs}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-[2px] bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
              >
                <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                Clear
              </button>
            </div>
            <div
              data-testid="perf-logs-list"
              className="max-h-[135px] overflow-y-auto rounded-[3px] bg-slate-950/85 border border-slate-800 p-1.5 space-y-1 text-[9.5px]"
            >
              {filteredLogs.length === 0 ? (
                <div className="text-slate-300 py-1 text-center">
                  Belum ada log {logFilter === 'ALL' ? '' : logFilter}, performa berjalan normal.
                </div>
              ) : (
                filteredLogs.map((log) => (
                  <div key={log.id} className="leading-snug break-words">
                    <span className="text-slate-300 mr-1">{log.timeStr}</span>
                    <span
                      className={`inline-block px-1 rounded-[2px] border text-[8.5px] font-bold mr-1 ${getLogLevelClass(log.level)}`}
                    >
                      {log.level}
                    </span>
                    <span className="text-sky-300 mr-1">[{log.tag}]</span>
                    <span className="text-slate-200">{log.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
