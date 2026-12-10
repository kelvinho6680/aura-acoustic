import { Activity, ChevronRight, Clock, Copy, Cpu, FlaskConical, ShieldCheck, Sliders, Trash2, Waves, X, Zap } from 'lucide-react';
import { useState } from 'react';
import { buildClientVerdict, OCTAVE_BANDS_7 } from '../engine/acoustics';
import { formatCurrency, type BomCalculationResult } from '../engine/bomEngine';
import { GB_STANDARDS } from '../engine/gbStandards';
import type {
  AcousticMetrics,
  BrandConfig,
  FreqBand,
  GbComplianceReport,
  GbStandardId,
  PlacedSpeaker,
  SpeakerModel
} from '../types/acoustic';

interface RightTelemetryProps {
  brand: BrandConfig;
  freq: FreqBand;
  targetSPL: number;
  metrics: AcousticMetrics;
  compliance: GbComplianceReport;
  gbStandardId: GbStandardId;
  usePrecisionISM: boolean;
  coherentPhase: boolean;
  activeSpeakerCount: number;
  selectedSpeaker: PlacedSpeaker | null;
  selectedModel: SpeakerModel | null;
  ghostMode: boolean;
  bom: BomCalculationResult;
  onGbStandardChange: (id: GbStandardId) => void;
  onTogglePrecisionISM: () => void;
  onToggleCoherentPhase: () => void;
  onAutoAlignDelays: () => void;
  onUpdateSpeaker: (id: string, patch: Partial<PlacedSpeaker>) => void;
  onDeselect: () => void;
  onDuplicateSpeaker: (id: string) => void;
  onDeleteSpeaker: (id: string) => void;
  onOpenVerify: () => void;
}

export function RightTelemetry({
  brand,
  freq,
  targetSPL,
  metrics,
  compliance,
  gbStandardId,
  usePrecisionISM,
  coherentPhase,
  activeSpeakerCount,
  selectedSpeaker,
  selectedModel,
  ghostMode,
  bom,
  onGbStandardChange,
  onTogglePrecisionISM,
  onToggleCoherentPhase,
  onAutoAlignDelays,
  onUpdateSpeaker,
  onDeselect,
  onDuplicateSpeaker,
  onDeleteSpeaker,
  onOpenVerify
}: RightTelemetryProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const accent = brand.accentColor;

  const dispRT = freq === '250' ? metrics.rt60[250] : freq === '4000' ? metrics.rt60[4000] : metrics.rt60[1000];
  const verdict = buildClientVerdict(metrics, targetSPL, activeSpeakerCount);
  const freqLabel = freq === 'A' ? 'A计权' : freq === '1000' ? '1kHz' : freq === '4000' ? '4kHz' : '250Hz';

  // Restrained semantic status colors (only small indicator dots & pass/warn tags)
  const PASS_COLOR = '#10B981';
  const WARN_COLOR = '#F59E0B';
  const ALERT_COLOR = '#EF4444';

  const stiLabel = !activeSpeakerCount ? '' : metrics.sti >= 0.65 ? '优' : metrics.sti >= 0.5 ? '良' : '弱';
  const stiColor = metrics.sti >= 0.65 ? PASS_COLOR : metrics.sti >= 0.5 ? WARN_COLOR : ALERT_COLOR;

  const dotSpl = Math.abs(metrics.avgSPL - targetSPL) <= 2.5 ? PASS_COLOR : WARN_COLOR;
  const dotUni = metrics.uniformity <= 2.5 ? PASS_COLOR : metrics.uniformity <= 4.0 ? WARN_COLOR : ALERT_COLOR;
  const dotRt = dispRT <= 1.0 ? PASS_COLOR : dispRT <= 1.4 ? WARN_COLOR : ALERT_COLOR;
  const dotSti = metrics.sti >= 0.6 ? PASS_COLOR : metrics.sti >= 0.45 ? WARN_COLOR : ALERT_COLOR;

  const telemetryCards = (
    <>
      {/* Top: Real-time Acoustic Telemetry HUD */}
      <div className="glass-panel rounded-2xl p-3.5 pointer-events-auto space-y-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              style={{ backgroundColor: accent, boxShadow: `0 0 8px ${accent}` }}
              className="w-2 h-2 rounded-full"
            />
            <span className="text-[14px] font-semibold tracking-wide text-white">实时声学遥测</span>
          </div>
          <span
            style={{ color: accent, borderColor: `${accent}45`, backgroundColor: `${accent}14` }}
            className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full border"
          >
            {freqLabel}
          </span>
        </div>

        {/* GB/T 28049 Standard Verification + Clear Engine Mode Switcher & Physics Verify CTA */}
        <div className="bg-white/[0.03] border border-white/12 rounded-xl p-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <ShieldCheck
                style={{ color: compliance.allPassed ? PASS_COLOR : WARN_COLOR }}
                className="w-4 h-4 shrink-0"
              />
              <select
                value={gbStandardId}
                onChange={(e) => onGbStandardChange(e.target.value as GbStandardId)}
                aria-label="选择国家扩声标准"
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer truncate"
              >
                {GB_STANDARDS.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#0B0D0F] text-white">
                    GB/T 28049 · {s.shortName}
                  </option>
                ))}
              </select>
            </div>
            <span
              className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                compliance.allPassed
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
              }`}
            >
              {compliance.passCount}/{compliance.totalCount} 达标
            </span>
          </div>

          {/* Explicit 2-Way Computation Engine Toggle */}
          <div className="pt-2 border-t border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#9CA3AF]">声场计算引擎</span>
              <span className="text-[10px] text-[#6B7280]">点击切换模式</span>
            </div>
            <div
              role="group"
              aria-label="切换声场计算引擎"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B0E12] border border-white/12"
            >
              <button
                type="button"
                onClick={() => {
                  if (usePrecisionISM) onTogglePrecisionISM();
                }}
                style={
                  !usePrecisionISM
                    ? { backgroundColor: `${accent}22`, borderColor: `${accent}70`, color: accent }
                    : undefined
                }
                className={`h-8 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  !usePrecisionISM
                    ? 'shadow-sm'
                    : 'border-transparent text-[#8B929E] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>直达声极速</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!usePrecisionISM) onTogglePrecisionISM();
                }}
                style={
                  usePrecisionISM
                    ? { backgroundColor: `${accent}22`, borderColor: `${accent}70`, color: accent }
                    : undefined
                }
                className={`h-8 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  usePrecisionISM
                    ? 'shadow-sm'
                    : 'border-transparent text-[#8B929E] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 shrink-0" />
                <span>ISM 反射精算</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#9CA3AF]">多箱波场叠加</span>
              <button
                type="button"
                onClick={onToggleCoherentPhase}
                style={
                  coherentPhase
                    ? { backgroundColor: `${accent}20`, borderColor: `${accent}66`, color: accent }
                    : undefined
                }
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
                  coherentPhase
                    ? ''
                    : 'bg-white/[0.04] border-white/14 text-[#D1D5DB] hover:text-white hover:border-white/28'
                }`}
                title="开启复数相干相位叠加（含 DSP 延时与梳状滤波干涉）；关闭为非相干能量叠加"
              >
                <Waves className="w-3 h-3 shrink-0" />
                <span>{coherentPhase ? '相干相位 (含梳状)' : '非相干能量叠加'}</span>
              </button>
            </div>
          </div>

          {/* Clear Full-Width Tactile Physics Verification Center Button */}
          <button
            type="button"
            onClick={onOpenVerify}
            className="w-full h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/16 hover:border-white/30 text-xs font-semibold text-white flex items-center justify-between transition group cursor-pointer"
            title="打开物理内核自检、白盒单点手算与实测/EASE对标中心"
          >
            <span className="flex items-center gap-2">
              <FlaskConical style={{ color: accent }} className="w-4 h-4 shrink-0" />
              <span>物理验算与实测对标</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-white/[0.03] border border-white/8 rounded-xl p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>平均声压</span>
              <span style={{ backgroundColor: dotSpl }} className="w-1.5 h-1.5 rounded-full" />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-mono-num text-xl font-bold text-white leading-none">
                {activeSpeakerCount ? metrics.avgSPL.toFixed(1) : '--'}
              </span>
              <span className="font-mono-num text-[11px] text-[#9CA3AF]">dB</span>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/8 rounded-xl p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>覆盖均匀度</span>
              <span style={{ backgroundColor: dotUni }} className="w-1.5 h-1.5 rounded-full" />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-mono-num text-xl font-bold text-white leading-none">
                {activeSpeakerCount ? `±${metrics.uniformity.toFixed(1)}` : '--'}
              </span>
              <span className="font-mono-num text-[11px] text-[#9CA3AF]">dB</span>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/8 rounded-xl p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>混响 RT60</span>
              <span style={{ backgroundColor: dotRt }} className="w-1.5 h-1.5 rounded-full" />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-mono-num text-xl font-bold text-white leading-none">{dispRT.toFixed(2)}</span>
              <span className="font-mono-num text-[11px] text-[#9CA3AF]">s</span>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/8 rounded-xl p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>清晰度 STI</span>
              <span style={{ backgroundColor: dotSti }} className="w-1.5 h-1.5 rounded-full" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono-num text-xl font-bold text-white leading-none">
                {activeSpeakerCount ? metrics.sti.toFixed(2) : '--'}
              </span>
              <span style={{ color: stiColor }} className="text-[11px] font-semibold">
                {stiLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Coverage Bar */}
        <div>
          <div className="flex justify-between text-[11px] mb-1.5">
            <span className="text-[#9CA3AF]">±3dB 黄金听音区占比</span>
            <span className="font-mono-num font-semibold text-white">
              {activeSpeakerCount ? `${metrics.coveragePct.toFixed(1)}%` : '0%'}
            </span>
          </div>
          <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <div
              style={{
                width: `${activeSpeakerCount ? metrics.coveragePct : 0}%`,
                backgroundColor: accent
              }}
              className="h-full rounded-full transition-all duration-200"
            />
          </div>
        </div>

        {/* 3-Band RT60 Mini Bar Chart */}
        <div className="pt-1.5 border-t border-white/8">
          <div className="grid grid-cols-3 gap-2 items-end h-11 bg-white/[0.03] rounded-xl p-1.5 border border-white/8">
            {(
              [
                { band: 250 as const, label: '250', op: 0.5 },
                { band: 1000 as const, label: '1k', op: 0.9 },
                { band: 4000 as const, label: '4k', op: 0.4 }
              ]
            ).map((b) => (
              <div key={b.band} className="flex flex-col items-center h-full justify-end">
                <div className="w-full bg-white/8 rounded-sm h-4 flex items-end overflow-hidden">
                  <div
                    style={{
                      height: `${Math.min(100, (metrics.rt60[b.band] / 2.0) * 100)}%`,
                      backgroundColor: b.band === 1000 ? accent : '#FFFFFF',
                      opacity: b.band === 1000 ? 0.92 : b.op
                    }}
                    className="w-full transition-all duration-200"
                  />
                </div>
                <div className="flex justify-between w-full font-mono-num text-[10px] mt-0.5 px-0.5">
                  <span className="text-[#6B7280]">{b.label}</span>
                  <span className="text-[#E5E7EB]">{metrics.rt60[b.band].toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom: Context Property Inspector OR Calm Overview (no duplicate TopBar CTAs) */}
      <div className="glass-panel rounded-2xl p-3.5 pointer-events-auto overflow-y-auto flex-1 min-h-0">
        {!selectedSpeaker || !selectedModel || ghostMode ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-white">当前方案概览</span>
              <span className="font-mono-num text-[11px] text-[#9CA3AF]">极坐标 {compliance.measuredDataCoverage}</span>
            </div>

            <div className="rounded-xl p-3 bg-white/[0.04] border border-white/10 space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#9CA3AF]">预估总预算</span>
                <span style={{ color: accent }} className="font-mono-num text-xl font-bold">
                  {formatCurrency(bom.grandTotal)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#6B7280]">
                <span>含音箱 / 功放 / DSP / 调试</span>
                <span className="font-mono-num text-[#D1D5DB]">毛利 {bom.grossMarginPct.toFixed(0)}%</span>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between py-1.5 border-b border-white/8">
                <span className="text-[#9CA3AF]">空间容积</span>
                <span className="font-mono-num text-white font-medium">{Math.round(metrics.V || 0)} m³</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/8">
                <span className="text-[#9CA3AF]">已布音箱 / 总功率</span>
                <span className="font-mono-num text-white font-medium">
                  {activeSpeakerCount} 只 · {bom.totalPowerWatts}W
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#9CA3AF]">验收结论</span>
                <span className="text-[#E5E7EB] font-medium truncate max-w-[175px]">
                  {verdict.headline.split('·')[0]}
                </span>
              </div>
            </div>

            {/* 4-Zone Audience Independent Telemetry */}
            {activeSpeakerCount > 0 && metrics.zones && metrics.zones.length > 0 && (
              <div className="pt-2 border-t border-white/8 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                  <span>听音分区独立遥测</span>
                  <span className="font-mono-num text-[10px]">SPL · 均匀度 · STI</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {metrics.zones.map((z) => (
                    <div
                      key={z.id}
                      className="rounded-lg bg-white/[0.03] border border-white/8 px-2 py-1.5 font-mono-num"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#9CA3AF] font-sans">{z.label}</span>
                        <span
                          style={{
                            color: z.avgSti >= 0.6 ? PASS_COLOR : z.avgSti >= 0.45 ? WARN_COLOR : ALERT_COLOR
                          }}
                        >
                          {z.avgSti.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between mt-0.5 text-[11px]">
                        <span className="text-white font-semibold">{z.avgSPL.toFixed(1)}dB</span>
                        <span className="text-[#9CA3AF] text-[10px]">±{z.uniformity.toFixed(1)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7-Octave-Band IEC 60268-16 STI Spectrum */}
            {activeSpeakerCount > 0 && metrics.stiOctave7 && (
              <div className="pt-2 border-t border-white/8 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                  <span>IEC 7倍频带 STI (125–8kHz)</span>
                  <span className="font-mono-num text-[10px] text-[#D1D5DB]">上行掩蔽</span>
                </div>
                <div className="grid grid-cols-7 gap-1 items-end h-12 bg-white/[0.03] rounded-xl p-1.5 border border-white/8">
                  {OCTAVE_BANDS_7.map((b) => {
                    const v = metrics.stiOctave7?.[b] ?? 0;
                    const label = b >= 1000 ? `${b / 1000}k` : `${b}`;
                    return (
                      <div key={b} className="flex flex-col items-center h-full justify-end">
                        <div className="w-full bg-white/8 rounded-sm h-5 flex items-end overflow-hidden">
                          <div
                            style={{
                              height: `${Math.min(100, v * 100)}%`,
                              backgroundColor: b === 1000 || b === 2000 ? accent : '#FFFFFF',
                              opacity: b === 1000 || b === 2000 ? 0.9 : 0.45 + v * 0.45
                            }}
                            className="w-full transition-all duration-200"
                          />
                        </div>
                        <span className="font-mono-num text-[9px] text-[#9CA3AF] mt-0.5 leading-none">{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-white truncate">{selectedModel.name}</div>
                <div className="font-mono-num text-[11px] text-[#9CA3AF] mt-0.5">
                  {selectedModel.covH}°×{selectedModel.covV}° · {selectedModel.rmsWatts}W · {formatCurrency(selectedModel.listPrice)}
                </div>
              </div>
              <button onClick={onDeselect} className="text-[#9CA3AF] hover:text-white p-1 rounded-lg hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  { key: 'x', label: '位置 X (前后)', min: -15, max: 15, step: 0.1, suffix: ' m' },
                  { key: 'z', label: '位置 Z (左右)', min: -12, max: 12, step: 0.1, suffix: ' m' },
                  { key: 'y', label: '安装高度 Y', min: 1.5, max: 8.5, step: 0.1, suffix: ' m' },
                  { key: 'pan', label: '水平偏转 (Pan)', min: -180, max: 180, step: 1, suffix: '°' },
                  { key: 'tilt', label: '垂直俯仰 (Tilt)', min: -90, max: 30, step: 1, suffix: '°' },
                  { key: 'gain', label: '输入增益 (Gain)', min: -18, max: 6, step: 0.5, suffix: ' dB' }
                ] as const
              ).map((item) => (
                <div key={item.key}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#9CA3AF]">{item.label}</span>
                    <span className="font-mono-num text-white">
                      {selectedSpeaker[item.key]}
                      {item.suffix}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={item.min}
                    max={item.max}
                    step={item.step}
                    value={selectedSpeaker[item.key]}
                    onChange={(e) => onUpdateSpeaker(selectedSpeaker.id, { [item.key]: parseFloat(e.target.value) })}
                    className="aura-slider"
                  />
                </div>
              ))}

              {/* DSP Time-Alignment Delay */}
              <div className="pt-1 border-t border-white/8">
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="text-[#9CA3AF] flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    DSP 延时 (Delay)
                  </span>
                  <span className="font-mono-num text-white">{(selectedSpeaker.delayMs ?? 0).toFixed(1)} ms</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={0.5}
                  value={selectedSpeaker.delayMs ?? 0}
                  onChange={(e) => onUpdateSpeaker(selectedSpeaker.id, { delayMs: parseFloat(e.target.value) })}
                  className="aura-slider"
                />
                <button
                  type="button"
                  onClick={onAutoAlignDelays}
                  className="mt-2 w-full h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-[#E5E7EB] text-[11px] font-medium transition flex items-center justify-center gap-1 cursor-pointer"
                  title="依据音箱前后纵深距离自动计算全厅补声音箱的 Haas 延时 (+5ms 优先效应)"
                >
                  <Clock className="w-3 h-3" />
                  一键 Haas 延时对齐全部补声
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => onDuplicateSpeaker(selectedSpeaker.id)}
                className="h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-xs font-medium transition flex items-center justify-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                复制音箱
              </button>
              <button
                onClick={() => onDeleteSpeaker(selectedSpeaker.id)}
                className="h-8 rounded-full bg-white/[0.04] hover:bg-red-500/15 border border-red-500/35 text-red-400 text-xs font-medium transition flex items-center justify-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                删除
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      {/* Desktop (>= md): Fixed Right Rail */}
      <aside className="no-print fixed top-[68px] right-3 bottom-[106px] w-[308px] z-30 hidden md:flex flex-col gap-2.5 pointer-events-none">
        {telemetryCards}
      </aside>

      {/* Mobile (< md): Collapsed Compact Telemetry Pill at Startup + Expandable Sheet */}
      {!mobileOpen ? (
        <button
          onClick={() => setMobileOpen(true)}
          className="no-print md:hidden fixed top-[102px] right-2.5 z-20 glass-panel rounded-full px-3 h-8 border border-white/15 shadow-lg flex items-center gap-1.5 text-[11px] font-semibold text-white"
        >
          {selectedSpeaker && selectedModel && !ghostMode ? (
            <>
              <Sliders className="w-3.5 h-3.5 shrink-0 text-white" />
              <span>调节音箱</span>
            </>
          ) : (
            <>
              <span style={{ backgroundColor: dotSpl }} className="w-2 h-2 rounded-full shrink-0" />
              <span className="font-mono-num">
                {activeSpeakerCount ? `${metrics.avgSPL.toFixed(1)}dB` : '--'}
              </span>
              <span className="text-white/30">·</span>
              <span className="font-mono-num text-[#D1D5DB]">
                {activeSpeakerCount ? `±${metrics.uniformity.toFixed(1)}` : '--'}
              </span>
              <Activity className="w-3 h-3 text-[#9CA3AF]" />
            </>
          )}
        </button>
      ) : (
        <div className="no-print md:hidden fixed inset-0 z-40 bg-[#060A10]/45 backdrop-blur-md flex flex-col justify-end p-2.5">
          <div className="w-full max-h-[82vh] flex flex-col gap-2 overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 glass-panel rounded-2xl border border-white/15 shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                <span>{selectedSpeaker && selectedModel && !ghostMode ? '音箱微调与声学遥测' : '实时声学遥测与预算'}</span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="关闭遥测面板"
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pb-1">
              {telemetryCards}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
