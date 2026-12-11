import { Crosshair, X } from 'lucide-react';
import type { HeatmapStyleMode, ImpulseTelemetry, PinnedProbeInfo } from '../scene/AcousticViewport3D';

interface WaveDemoToolbarProps {
  accentColor: string;
  impulseInfo: ImpulseTelemetry;
  pinnedProbe: PinnedProbeInfo | null;
  onClearProbe: () => void;
  // Scientific SPL / STI Colorbar legend (all state switches live unified in the Right Control Deck)
  heatmapStyle: HeatmapStyleMode;
  onHeatmapStyleChange: (mode: HeatmapStyleMode) => void;
  ambientNoiseDb: number;
  targetSPL: number;
  scaleMinSPL: number;
  scaleMaxSPL: number;
  colorbarGradient: string;
  colorbarMarkerPct: number;
}

const HEATMAP_OPTIONS: Array<{ id: HeatmapStyleMode; label: string }> = [
  { id: 'ease', label: '等声压' },
  { id: 'turbo', label: '连续' },
  { id: 'absolute', label: '绝对' },
  { id: 'sti', label: 'STI' }
];

export function WaveDemoToolbar({
  accentColor,
  impulseInfo,
  pinnedProbe,
  onClearProbe,
  heatmapStyle,
  onHeatmapStyleChange,
  ambientNoiseDb,
  targetSPL,
  scaleMinSPL,
  scaleMaxSPL,
  colorbarGradient,
  colorbarMarkerPct
}: WaveDemoToolbarProps) {
  const isStiHeatmap = heatmapStyle === 'sti';

  const spreadStatus =
    !pinnedProbe
      ? null
      : pinnedProbe.delaySpreadMs <= 15
        ? { label: '清晰融合', color: '#10B981' }
        : pinnedProbe.delaySpreadMs <= 35
          ? { label: '建议延时校准', color: '#F59E0B' }
          : { label: '回声风险', color: '#EF4444' };

  return (
    <>
      {/* ===== DESKTOP (>= lg): Slim Scientific SPL / STI Colorbar Legend (Bottom-Left) ===== */}
      <div className="no-print hidden lg:flex fixed left-3 bottom-3.5 z-30 w-[328px] pointer-events-none">
        <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-2.5 border border-white/14 shadow-2xl w-full space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#9CA3AF] font-medium whitespace-nowrap">
              {isStiHeatmap ? `STI 清晰度 (底噪 ${ambientNoiseDb}dBA)` : 'SPL 色阶 (dB)'}
            </span>
            <div className="flex items-center bg-[#0B0D10] p-0.5 rounded-lg border border-white/10 text-[11px] shrink-0">
              {HEATMAP_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onHeatmapStyleChange(opt.id)}
                  className={`px-2 py-0.5 rounded-md font-medium transition whitespace-nowrap cursor-pointer ${
                    heatmapStyle === opt.id
                      ? 'bg-white text-black font-semibold shadow-sm'
                      : 'text-[#8B929E] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full">
            <div className="h-2 w-full rounded-full shadow-inner" style={{ background: colorbarGradient }} />
            <div
              className="absolute -top-0.5 w-0.5 h-3 bg-white shadow"
              style={{ left: `${colorbarMarkerPct}%` }}
              title={isStiHeatmap ? 'IEC 60268-16 良好清晰度参考线 STI 0.60' : `目标声压 ${targetSPL} dB`}
            />
            {isStiHeatmap ? (
              <div className="flex justify-between font-mono-num text-[10px] text-[#9CA3AF] mt-1">
                <span>0.30</span>
                <span>0.45</span>
                <span style={{ color: accentColor }} className="font-semibold">
                  0.60★
                </span>
                <span>0.75</span>
                <span>0.85</span>
              </div>
            ) : (
              <div className="flex justify-between font-mono-num text-[10px] text-[#9CA3AF] mt-1">
                <span>{scaleMinSPL}</span>
                <span>{Math.round(scaleMinSPL + (scaleMaxSPL - scaleMinSPL) * 0.25)}</span>
                <span style={{ color: accentColor }} className="font-semibold">
                  {targetSPL}★
                </span>
                <span>{Math.round(scaleMinSPL + (scaleMaxSPL - scaleMinSPL) * 0.75)}</span>
                <span>{scaleMaxSPL}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===== DYNAMIC ONLY (Desktop & Mobile): Live Impulse Telemetry & Pinned 3D Listening Probe HUD ===== */}
      {(impulseInfo.active || pinnedProbe) && (
        <div className="no-print fixed top-[70px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none w-[calc(100vw-24px)] max-w-[356px]">
          {impulseInfo.active && (
            <div className="pointer-events-none glass-panel rounded-full px-3.5 py-1 border border-cyan-400/45 flex items-center gap-2 text-[11px] shadow-lg max-w-full">
              <span className="w-2 h-2 rounded-full bg-cyan-300 animate-ping shrink-0" />
              <span className="text-cyan-200 font-semibold hidden sm:inline">声波传播中</span>
              <span className="font-mono-num text-white font-bold">t = {impulseInfo.timeMs.toFixed(1)} ms</span>
              <span className="text-white/30">·</span>
              <span className="font-mono-num text-[#D1D5DB]">r = {impulseInfo.radiusM.toFixed(1)} m</span>
            </div>
          )}

          {pinnedProbe && (
            <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-2.5 border border-white/18 shadow-2xl w-full">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Crosshair className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="text-xs font-semibold text-white shrink-0">3D 听音探针</span>
                  <span className="font-mono-num text-[10px] text-[#9CA3AF] truncate">
                    ({pinnedProbe.x.toFixed(1)}m, {pinnedProbe.z.toFixed(1)}m)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-num text-sm font-bold text-white">
                    {pinnedProbe.spl.toFixed(1)} dB
                  </span>
                  {typeof pinnedProbe.sti === 'number' && (
                    <span className="font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white/10 text-emerald-300">
                      STI {pinnedProbe.sti.toFixed(2)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={onClearProbe}
                    title="取消固定探针"
                    className="p-0.5 rounded-full hover:bg-white/10 text-[#9CA3AF] hover:text-white transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-2 text-[11px]">
                <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/8">
                  <div className="text-[10px] text-[#9CA3AF]">首达直达声时间</div>
                  <div className="font-mono-num font-bold text-white mt-0.5">{pinnedProbe.minDelayMs.toFixed(1)} ms</div>
                </div>
                <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/8">
                  <div className="flex items-center justify-between text-[10px] text-[#9CA3AF]">
                    <span>多箱到达差 Δt</span>
                    {spreadStatus && (
                      <span style={{ color: spreadStatus.color }} className="font-semibold">
                        {spreadStatus.label}
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num font-bold text-white mt-0.5">
                    {pinnedProbe.delaySpreadMs.toFixed(1)} ms
                  </div>
                </div>
              </div>

              {pinnedProbe.arrivals.length > 0 && (
                <div className="mt-2 space-y-1 max-h-24 overflow-y-auto pr-1">
                  {pinnedProbe.arrivals.slice(0, 4).map((a, idx) => (
                    <div key={a.speakerId} className="flex items-center justify-between text-[10px] font-mono-num">
                      <span className="text-[#D1D5DB] truncate max-w-[165px]">
                        {idx === 0 ? '● ' : '○ '}
                        {a.modelName}
                      </span>
                      <span className="text-[#9CA3AF] shrink-0">
                        {a.distM.toFixed(1)}m{a.dspDelayMs && a.dspDelayMs > 0 ? ` (+${a.dspDelayMs}ms DSP)` : ''} ·{' '}
                        <span className="text-sky-300 font-semibold">{a.delayMs.toFixed(1)}ms</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
