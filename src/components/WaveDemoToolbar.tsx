import {
  Activity,
  Armchair,
  ChevronUp,
  Crosshair,
  GitBranch,
  Pause,
  Play,
  Radio,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap
} from 'lucide-react';
import { useState } from 'react';
import type { HeatmapStyleMode, ImpulseTelemetry, PinnedProbeInfo } from '../scene/AcousticViewport3D';
import type { CameraViewMode, FreqBand } from '../types/acoustic';

interface WaveDemoToolbarProps {
  accentColor: string;
  viewMode: CameraViewMode;
  onViewModeChange: (mode: CameraViewMode) => void;
  freq: FreqBand;
  onFreqChange: (freq: FreqBand) => void;
  showFurniture: boolean;
  onToggleFurniture: () => void;
  showCones: boolean;
  onToggleCones: () => void;
  showDiagnostics: boolean;
  onToggleDiagnostics: () => void;
  waveAnimEnabled: boolean;
  showRayTracing: boolean;
  waveSpeed: number;
  audioEnabled: boolean;
  impulseInfo: ImpulseTelemetry;
  pinnedProbe: PinnedProbeInfo | null;
  onToggleWaveAnim: () => void;
  onToggleRayTracing: () => void;
  onCycleSpeed: () => void;
  onToggleAudio: () => void;
  onTriggerImpulse: () => void;
  onClearProbe: () => void;
  // Colorbar props unified into the Bottom-Left Viewport Dock
  heatmapStyle: HeatmapStyleMode;
  onHeatmapStyleChange: (mode: HeatmapStyleMode) => void;
  ambientNoiseDb: number;
  targetSPL: number;
  scaleMinSPL: number;
  scaleMaxSPL: number;
  colorbarGradient: string;
  colorbarMarkerPct: number;
}

const FREQ_OPTIONS: Array<{ id: FreqBand; label: string }> = [
  { id: '250', label: '250Hz' },
  { id: '1000', label: '1kHz' },
  { id: '4000', label: '4kHz' },
  { id: 'A', label: 'A计权' }
];

const VIEW_OPTIONS: Array<{ id: CameraViewMode; label: string }> = [
  { id: '2d', label: '2D' },
  { id: '3d', label: '3D 视口' },
  { id: 'section', label: '剖面' }
];

const HEATMAP_OPTIONS: Array<{ id: HeatmapStyleMode; label: string }> = [
  { id: 'ease', label: '等声压' },
  { id: 'turbo', label: '连续' },
  { id: 'absolute', label: '绝对' },
  { id: 'sti', label: 'STI' }
];

export function WaveDemoToolbar({
  accentColor,
  viewMode,
  onViewModeChange,
  freq,
  onFreqChange,
  showFurniture,
  onToggleFurniture,
  showCones,
  onToggleCones,
  showDiagnostics,
  onToggleDiagnostics,
  waveAnimEnabled,
  showRayTracing,
  waveSpeed,
  audioEnabled,
  impulseInfo,
  pinnedProbe,
  onToggleWaveAnim,
  onToggleRayTracing,
  onCycleSpeed,
  onToggleAudio,
  onTriggerImpulse,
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
  // Mobile starts collapsed into a single unobtrusive pill; Desktop layer popover starts closed
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopMoreOpen, setDesktopMoreOpen] = useState(false);

  const isStiHeatmap = heatmapStyle === 'sti';
  const freqLabel = FREQ_OPTIONS.find((f) => f.id === freq)?.label || '1kHz';
  const speedLabel = waveSpeed === 0.5 ? '0.5×' : waveSpeed === 1.8 ? '1.8×' : '1.0×';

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
      {/* ===== DESKTOP (>= lg): Unified Bottom-Left Dock (Wave Controls + Freq/Layers Popover + Colorbar) ===== */}
      <div className="no-print hidden lg:flex fixed left-3 bottom-3.5 z-30 flex-col gap-2 w-[388px] pointer-events-none">
        {/* Upward Popover for Frequency Band & 3D Scene Layers */}
        {desktopMoreOpen && (
          <div className="pointer-events-auto glass-panel rounded-2xl p-3.5 border border-white/15 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">仿真频段与场景图层</span>
              <button
                onClick={() => setDesktopMoreOpen(false)}
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="收起频段与图层"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-[#9CA3AF]">声场计算频段</div>
              <div className="grid grid-cols-4 gap-1 bg-[#0D1014] p-0.5 rounded-xl border border-white/10">
                {FREQ_OPTIONS.map((item) => {
                  const active = freq === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onFreqChange(item.id)}
                      style={active ? { backgroundColor: accentColor, color: '#000' } : undefined}
                      className={`py-1.5 rounded-lg font-mono-num text-[11px] transition cursor-pointer ${
                        active ? 'font-semibold' : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-[#9CA3AF]">3D 辅助图层</div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={onToggleFurniture}
                  style={
                    showFurniture
                      ? { backgroundColor: `${accentColor}1c`, borderColor: `${accentColor}65`, color: accentColor }
                      : undefined
                  }
                  className={`h-8 rounded-xl border text-[11px] font-medium transition flex items-center justify-center gap-1 cursor-pointer ${
                    showFurniture
                      ? ''
                      : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  <Armchair className="w-3.5 h-3.5" />
                  <span>家具</span>
                </button>
                <button
                  onClick={onToggleCones}
                  style={
                    showCones
                      ? { backgroundColor: `${accentColor}1c`, borderColor: `${accentColor}65`, color: accentColor }
                      : undefined
                  }
                  className={`h-8 rounded-xl border text-[11px] font-medium transition flex items-center justify-center gap-1 cursor-pointer ${
                    showCones
                      ? ''
                      : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>指向锥</span>
                </button>
                <button
                  onClick={onToggleDiagnostics}
                  style={
                    showDiagnostics
                      ? { backgroundColor: `${accentColor}1c`, borderColor: `${accentColor}65`, color: accentColor }
                      : undefined
                  }
                  className={`h-8 rounded-xl border text-[11px] font-medium transition flex items-center justify-center gap-1 cursor-pointer ${
                    showDiagnostics
                      ? ''
                      : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>诊断</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Unified Bottom-Left Control Card */}
        <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-3 border border-white/14 shadow-2xl space-y-3">
          {/* Row 1: Single-Line Tactile Wave & Layer Controls */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              onClick={onTriggerImpulse}
              title="发射同步测试声脉冲，按 343 m/s（50× 慢放）演示声波到达顺序"
              style={!impulseInfo.active ? { backgroundColor: accentColor } : undefined}
              className={`h-8 px-3 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                impulseInfo.active
                  ? 'bg-cyan-300 text-black'
                  : 'text-black hover:brightness-110 shadow-sm'
              }`}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>{impulseInfo.active ? `${impulseInfo.timeMs.toFixed(0)}ms` : '脉冲'}</span>
            </button>

            <button
              onClick={onToggleWaveAnim}
              title="开启或暂停 3D 指向性声波扩散动画"
              style={
                waveAnimEnabled
                  ? { backgroundColor: `${accentColor}1a`, borderColor: `${accentColor}60`, color: accentColor }
                  : undefined
              }
              className={`h-8 px-2.5 rounded-xl border text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                waveAnimEnabled
                  ? ''
                  : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white hover:border-white/25'
              }`}
            >
              {waveAnimEnabled ? <Pause className="w-3 h-3 shrink-0" /> : <Play className="w-3 h-3 shrink-0" />}
              <span>波前</span>
            </button>

            <button
              onClick={onToggleRayTracing}
              title="显示直达声与墙面/顶面一阶反射声线"
              style={
                showRayTracing
                  ? { backgroundColor: `${accentColor}1a`, borderColor: `${accentColor}60`, color: accentColor }
                  : undefined
              }
              className={`h-8 px-2.5 rounded-xl border text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                showRayTracing
                  ? ''
                  : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white hover:border-white/25'
              }`}
            >
              <GitBranch className="w-3 h-3 shrink-0" />
              <span>反射</span>
            </button>

            <button
              onClick={onCycleSpeed}
              title="切换声波慢放倍速"
              className="h-8 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/12 font-mono-num text-[11px] text-[#E5E7EB] transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              {speedLabel}
            </button>

            <button
              onClick={onToggleAudio}
              title={audioEnabled ? '关闭 RT60 脉冲试听声效' : '开启 RT60 脉冲试听声效'}
              style={
                audioEnabled
                  ? { backgroundColor: `${accentColor}1a`, borderColor: `${accentColor}60`, color: accentColor }
                  : undefined
              }
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition shrink-0 cursor-pointer ${
                audioEnabled
                  ? ''
                  : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white hover:border-white/25'
              }`}
            >
              {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={() => setDesktopMoreOpen((v) => !v)}
              title="切换仿真频段与 3D 辅助图层"
              style={
                desktopMoreOpen
                  ? { backgroundColor: `${accentColor}1a`, borderColor: `${accentColor}65`, color: accentColor }
                  : undefined
              }
              className={`h-8 px-2.5 rounded-xl border text-xs font-medium transition flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                desktopMoreOpen
                  ? ''
                  : 'bg-white/[0.04] border-white/12 text-[#E5E7EB] hover:text-white hover:border-white/25'
              }`}
            >
              <span className="font-mono-num">{freqLabel}</span>
              <ChevronUp className={`w-3 h-3 shrink-0 transition-transform ${desktopMoreOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Row 2: Scientific SPL / STI Colorbar */}
          <div className="pt-2.5 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#9CA3AF] font-medium whitespace-nowrap">
                {isStiHeatmap ? `STI 清晰度 (底噪 ${ambientNoiseDb}dBA)` : 'SPL 色阶 (dB)'}
              </span>
              <div className="flex items-center bg-[#0B0D10] p-0.5 rounded-lg border border-white/10 text-[11px] shrink-0">
                {HEATMAP_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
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
                  <span style={{ color: accentColor }} className="font-semibold">0.60★</span>
                  <span>0.75</span>
                  <span>0.85</span>
                </div>
              ) : (
                <div className="flex justify-between font-mono-num text-[10px] text-[#9CA3AF] mt-1">
                  <span>{scaleMinSPL}</span>
                  <span>{Math.round(scaleMinSPL + (scaleMaxSPL - scaleMinSPL) * 0.25)}</span>
                  <span style={{ color: accentColor }} className="font-semibold">{targetSPL}★</span>
                  <span>{Math.round(scaleMinSPL + (scaleMaxSPL - scaleMinSPL) * 0.75)}</span>
                  <span>{scaleMaxSPL}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ===== MOBILE & TABLET (< lg): Single Collapsed Trigger Pill + Clean Rounded-2xl Popover ===== */}
      <div className="no-print lg:hidden fixed top-[64px] right-2.5 z-20 flex flex-col items-end gap-1.5 pointer-events-none">
        {!mobileOpen ? (
          <button
            onClick={() => setMobileOpen(true)}
            className="pointer-events-auto glass-panel rounded-full px-3 h-8 border border-white/15 shadow-lg flex items-center gap-1.5 text-[11px] font-semibold text-white"
          >
            {impulseInfo.active ? (
              <>
                <Waves className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="font-mono-num text-cyan-200">{impulseInfo.timeMs.toFixed(0)}ms</span>
              </>
            ) : (
              <>
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#D1D5DB] shrink-0" />
                <span>声波·频段</span>
              </>
            )}
          </button>
        ) : (
          <div className="pointer-events-auto glass-panel rounded-2xl p-3 border border-white/15 shadow-2xl w-[min(276px,calc(100vw-68px))] space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Waves className="w-3.5 h-3.5 text-[#D1D5DB]" />
                <span>声波、频段与图层</span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="收起声波演示面板"
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* View Mode */}
            <div className="grid grid-cols-3 gap-1 bg-[#0D1014] p-0.5 rounded-xl border border-white/10">
              {VIEW_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onViewModeChange(item.id)}
                  className={`py-1 rounded-lg text-[11px] transition ${
                    viewMode === item.id ? 'bg-white text-black font-semibold' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Frequency */}
            <div className="grid grid-cols-4 gap-1 bg-[#0D1014] p-0.5 rounded-xl border border-white/10">
              {FREQ_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onFreqChange(item.id)}
                  className={`py-1 rounded-lg font-mono-num text-[11px] transition ${
                    freq === item.id ? 'bg-white text-black font-semibold' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Wave Animation Controls */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={onToggleWaveAnim}
                className={`h-8 px-2 rounded-xl border text-[11px] font-medium transition flex items-center justify-center gap-1 ${
                  waveAnimEnabled
                    ? 'bg-white/12 border-white/30 text-white'
                    : 'bg-white/[0.03] border-white/10 text-[#9CA3AF]'
                }`}
              >
                {waveAnimEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>声波波前</span>
              </button>

              <button
                onClick={onToggleRayTracing}
                className={`h-8 px-2 rounded-xl border text-[11px] font-medium transition flex items-center justify-center gap-1 ${
                  showRayTracing
                    ? 'bg-white/12 border-white/30 text-white'
                    : 'bg-white/[0.03] border-white/10 text-[#9CA3AF]'
                }`}
              >
                <GitBranch className="w-3 h-3" />
                <span>反射声线</span>
              </button>
            </div>

            <button
              onClick={onTriggerImpulse}
              className={`w-full h-8 rounded-xl font-semibold text-xs transition flex items-center justify-center gap-1.5 ${
                impulseInfo.active ? 'bg-cyan-300 text-black' : 'bg-white text-black hover:bg-[#E5E7EB]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{impulseInfo.active ? `脉冲 ${impulseInfo.timeMs.toFixed(1)} ms` : '发射测试脉冲'}</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={onToggleFurniture}
                className={`h-7 rounded-xl border text-[11px] transition ${
                  showFurniture ? 'bg-white/12 border-white/25 text-white' : 'bg-white/[0.03] border-white/10 text-[#9CA3AF]'
                }`}
              >
                家具
              </button>
              <button
                onClick={onToggleCones}
                className={`h-7 rounded-xl border text-[11px] transition ${
                  showCones ? 'bg-white/12 border-white/25 text-white' : 'bg-white/[0.03] border-white/10 text-[#9CA3AF]'
                }`}
              >
                指向锥
              </button>
              <button
                onClick={onToggleDiagnostics}
                className={`h-7 rounded-xl border text-[11px] transition ${
                  showDiagnostics ? 'bg-white/12 border-white/25 text-white' : 'bg-white/[0.03] border-white/10 text-[#9CA3AF]'
                }`}
              >
                诊断
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={onCycleSpeed}
                className="h-7 px-2 rounded-xl bg-white/[0.04] border border-white/12 font-mono-num text-[11px] text-[#D1D5DB] flex items-center justify-center"
              >
                慢放 {speedLabel}
              </button>
              <button
                onClick={onToggleAudio}
                className={`h-7 px-2 rounded-xl border text-[11px] flex items-center justify-center gap-1 transition ${
                  audioEnabled ? 'bg-white/12 border-white/25 text-white' : 'bg-white/[0.04] border-white/12 text-[#9CA3AF]'
                }`}
              >
                {audioEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                <span>{audioEnabled ? '试听开' : '静音'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===== DYNAMIC ONLY: Live Impulse Telemetry & Pinned 3D Listening Probe HUD ===== */}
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
