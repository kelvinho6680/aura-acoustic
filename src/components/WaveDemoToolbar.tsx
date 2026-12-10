import {
  Crosshair,
  GitBranch,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap
} from 'lucide-react';
import type { ImpulseTelemetry, PinnedProbeInfo } from '../scene/AcousticViewport3D';

interface WaveDemoToolbarProps {
  accentColor: string;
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
}

export function WaveDemoToolbar({
  accentColor,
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
  onClearProbe
}: WaveDemoToolbarProps) {
  const spreadStatus =
    !pinnedProbe
      ? null
      : pinnedProbe.delaySpreadMs <= 15
        ? { label: '清晰融合', color: accentColor }
        : pinnedProbe.delaySpreadMs <= 35
          ? { label: '建议延时校准', color: '#F59E0B' }
          : { label: '回声风险', color: '#EF4444' };

  return (
    <div className="no-print fixed top-[70px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none max-w-[94vw]">
      {/* Primary Interactive Sound-Field Demo Pill */}
      <div className="pointer-events-auto glass-panel rounded-full px-2 py-1.5 border border-white/15 shadow-2xl flex items-center gap-1 flex-wrap justify-center">
        {/* Continuous Wavefront Toggle */}
        <button
          onClick={onToggleWaveAnim}
          title="开启或暂停 3D 指向性声波扩散动画"
          style={
            waveAnimEnabled
              ? { backgroundColor: `${accentColor}20`, borderColor: `${accentColor}77`, color: accentColor }
              : undefined
          }
          className={`px-2.5 py-1 rounded-full border text-xs font-medium transition flex items-center gap-1.5 ${
            waveAnimEnabled
              ? ''
              : 'bg-[#0F1215] border-white/12 text-[#9CA3AF] hover:text-white'
          }`}
        >
          {waveAnimEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <Waves className="w-3.5 h-3.5" />
          <span>声波波前</span>
        </button>

        {/* ISM 1st-Order Reflection Ray-Tracing Toggle */}
        <button
          onClick={onToggleRayTracing}
          title="显示直达声（绿）与墙面/顶面一阶反射声线及光子脉冲（琥珀色，随吸声材质变化）"
          style={
            showRayTracing
              ? { backgroundColor: 'rgba(245, 158, 11, 0.16)', borderColor: 'rgba(245, 158, 11, 0.55)', color: '#FBBF24' }
              : undefined
          }
          className={`px-2.5 py-1 rounded-full border text-xs font-medium transition flex items-center gap-1.5 ${
            showRayTracing
              ? ''
              : 'bg-[#0F1215] border-white/12 text-[#9CA3AF] hover:text-white'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>反射声线</span>
        </button>

        <div className="h-4 w-px bg-white/12 mx-0.5 hidden sm:block" />

        {/* One-Shot Synchronized Physical Impulse Burst */}
        <button
          onClick={onTriggerImpulse}
          title="发射同步测试声脉冲，按 343 m/s（50× 慢放）实时演示声波到达顺序"
          style={{
            backgroundColor: impulseInfo.active ? '#22D3EE' : accentColor
          }}
          className="px-3 py-1 rounded-full text-black font-semibold text-xs hover:brightness-110 transition flex items-center gap-1.5 shadow-sm"
        >
          <Zap className="w-3.5 h-3.5" />
          <span>{impulseInfo.active ? `脉冲 ${impulseInfo.timeMs.toFixed(1)} ms` : '发射测试脉冲'}</span>
        </button>

        {/* Slow-Motion Speed Selector */}
        <button
          onClick={onCycleSpeed}
          title="切换声波慢放演示倍速"
          className="px-2 py-1 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/14 font-mono-num text-[11px] text-[#D1D5DB] hover:text-white transition"
        >
          {waveSpeed === 0.5 ? '0.5×' : waveSpeed === 1.8 ? '1.8×' : '1.0×'}
        </button>

        {/* Optional Web Audio RT60 Impulse Sound Preview */}
        <button
          onClick={onToggleAudio}
          title={audioEnabled ? '关闭实时 RT60 脉冲试听声效' : '开启实时 RT60 脉冲试听声效（按房间混响时长合成）'}
          style={
            audioEnabled
              ? { borderColor: `${accentColor}77`, color: accentColor, backgroundColor: `${accentColor}16` }
              : undefined
          }
          className={`p-1.5 rounded-full border transition ${
            audioEnabled ? '' : 'bg-[#0F1215] border-white/14 text-[#9CA3AF] hover:text-white'
          }`}
        >
          {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Live Impulse Propagation Telemetry Bar */}
      {impulseInfo.active && (
        <div className="pointer-events-none glass-panel rounded-full px-3.5 py-1 border border-cyan-400/45 flex items-center gap-2.5 text-[11px] shadow-lg">
          <span className="w-2 h-2 rounded-full bg-cyan-300 animate-ping" />
          <span className="text-cyan-200 font-semibold">声波实时传播中</span>
          <span className="font-mono-num text-white font-bold">t = {impulseInfo.timeMs.toFixed(1)} ms</span>
          <span className="text-white/30">·</span>
          <span className="font-mono-num text-[#D1D5DB]">波前半径 {impulseInfo.radiusM.toFixed(1)} m</span>
          <span className="text-[10px] text-[#9CA3AF] hidden sm:inline">(343 m/s · 50×慢放)</span>
        </div>
      )}

      {/* Interactive Pinned 3D Listening Probe HUD */}
      {pinnedProbe && (
        <div
          style={{ borderColor: `${accentColor}55` }}
          className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-2.5 border shadow-2xl w-[320px] sm:w-[360px]"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
            <div className="flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-xs font-semibold text-white">3D 听音探针</span>
              <span className="font-mono-num text-[10px] text-[#9CA3AF]">
                ({pinnedProbe.x.toFixed(1)}m, {pinnedProbe.z.toFixed(1)}m)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span style={{ color: accentColor }} className="font-mono-num text-sm font-bold">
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
                    {a.distM.toFixed(1)}m · <span className="text-sky-300 font-semibold">{a.delayMs.toFixed(1)}ms</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
