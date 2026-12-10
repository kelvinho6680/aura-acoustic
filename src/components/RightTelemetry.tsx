import { Copy, Cpu, FileSpreadsheet, FlaskConical, ShieldCheck, Smartphone, Trash2, X } from 'lucide-react';
import { buildClientVerdict } from '../engine/acoustics';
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
  activeSpeakerCount: number;
  selectedSpeaker: PlacedSpeaker | null;
  selectedModel: SpeakerModel | null;
  ghostMode: boolean;
  bom: BomCalculationResult;
  onGbStandardChange: (id: GbStandardId) => void;
  onTogglePrecisionISM: () => void;
  onUpdateSpeaker: (id: string, patch: Partial<PlacedSpeaker>) => void;
  onDeselect: () => void;
  onDuplicateSpeaker: (id: string) => void;
  onDeleteSpeaker: (id: string) => void;
  onOpenBom: () => void;
  onOpenH5: () => void;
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
  activeSpeakerCount,
  selectedSpeaker,
  selectedModel,
  ghostMode,
  bom,
  onGbStandardChange,
  onTogglePrecisionISM,
  onUpdateSpeaker,
  onDeselect,
  onDuplicateSpeaker,
  onDeleteSpeaker,
  onOpenBom,
  onOpenH5,
  onOpenVerify
}: RightTelemetryProps) {
  const accent = brand.accentColor;
  const dispRT = freq === '250' ? metrics.rt60[250] : freq === '4000' ? metrics.rt60[4000] : metrics.rt60[1000];
  const verdict = buildClientVerdict(metrics, targetSPL, activeSpeakerCount);

  const freqLabel = freq === 'A' ? 'A计权' : freq === '1000' ? '1kHz' : freq === '4000' ? '4kHz' : '250Hz';

  const stiLabel = !activeSpeakerCount ? '' : metrics.sti >= 0.65 ? '优' : metrics.sti >= 0.5 ? '良' : '弱';
  const stiColor = metrics.sti >= 0.65 ? accent : metrics.sti >= 0.5 ? '#F59E0B' : '#EF4444';

  const dotSpl = Math.abs(metrics.avgSPL - targetSPL) <= 2.5 ? accent : '#F59E0B';
  const dotUni = metrics.uniformity <= 2.5 ? accent : metrics.uniformity <= 4.0 ? '#F59E0B' : '#EF4444';
  const dotRt = dispRT <= 1.0 ? accent : dispRT <= 1.4 ? '#F59E0B' : '#EF4444';
  const dotSti = metrics.sti >= 0.6 ? accent : metrics.sti >= 0.45 ? '#F59E0B' : '#EF4444';

  const gbBadgeStyle = compliance.allPassed
    ? { backgroundColor: `${accent}20`, color: accent, borderColor: `${accent}55` }
    : { backgroundColor: 'rgba(245,158,11,0.16)', color: '#F59E0B', borderColor: 'rgba(245,158,11,0.45)' };

  return (
    <aside className="no-print fixed top-[68px] right-3 bottom-[112px] w-[316px] z-30 hidden md:flex flex-col gap-2.5 pointer-events-none">
      {/* Top: Real-time Acoustic Telemetry HUD */}
      <div className="glass-panel rounded-2xl p-3.5 pointer-events-auto space-y-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span style={{ backgroundColor: accent }} className="w-2 h-2 rounded-full" />
            <span className="text-[14px] font-semibold tracking-wide text-white">实时声学遥测</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              style={{ backgroundColor: `${accent}18`, color: accent, borderColor: `${accent}44` }}
              className="font-mono-num text-[11px] px-2 py-0.5 rounded-full border"
            >
              {freqLabel}
            </span>
          </div>
        </div>

        {/* GB/T 28049 Standard Verification + ISM Precision Engine Strip */}
        <div className="bg-[#0B0E12] border border-white/12 rounded-xl p-2 space-y-2">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 min-w-0">
              <ShieldCheck style={{ color: compliance.allPassed ? accent : '#F59E0B' }} className="w-3.5 h-3.5 shrink-0" />
              <select
                value={gbStandardId}
                onChange={(e) => onGbStandardChange(e.target.value as GbStandardId)}
                aria-label="选择国家扩声标准"
                className="bg-transparent text-[11px] font-semibold text-white focus:outline-none cursor-pointer truncate"
              >
                {GB_STANDARDS.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#0B0D0F] text-white">
                    GB/T 28049 · {s.shortName}
                  </option>
                ))}
              </select>
            </div>
            <span style={gbBadgeStyle} className="font-mono-num text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0">
              {compliance.passCount}/{compliance.totalCount} 达标
            </span>
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-white/8 text-[10px]">
            <button
              onClick={onTogglePrecisionISM}
              style={
                usePrecisionISM
                  ? { color: accent, borderColor: `${accent}55`, backgroundColor: `${accent}14` }
                  : undefined
              }
              className={`px-2 py-0.5 rounded-full border flex items-center gap-1 transition ${
                usePrecisionISM ? 'font-semibold' : 'border-white/15 text-[#9CA3AF] hover:text-white'
              }`}
              title="切换 6 面指向性一阶镜像源 (ISM) + 稳态扩散混响精算引擎"
            >
              <Cpu className="w-3 h-3" />
              {usePrecisionISM ? 'ISM 反射+扩散精算' : '直达声极速模式'}
            </button>
            <button
              onClick={onOpenVerify}
              className="px-2 py-0.5 rounded-full bg-white/8 hover:bg-white/16 text-[#D1D5DB] hover:text-white flex items-center gap-1 transition"
              title="打开物理自检、白盒单点手算与实测对标中心"
            >
              <FlaskConical className="w-3 h-3" style={{ color: accent }} />
              <span>真伪验算</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-[#0F1215] border border-white/10 rounded-xl p-2">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>平均声压</span>
              <span style={{ backgroundColor: dotSpl }} className="w-2 h-2 rounded-full" />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-mono-num text-xl font-bold text-white leading-none">
                {activeSpeakerCount ? metrics.avgSPL.toFixed(1) : '--'}
              </span>
              <span className="font-mono-num text-[11px] text-[#9CA3AF]">dB</span>
            </div>
          </div>

          <div className="bg-[#0F1215] border border-white/10 rounded-xl p-2">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>覆盖均匀度</span>
              <span style={{ backgroundColor: dotUni }} className="w-2 h-2 rounded-full" />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-mono-num text-xl font-bold text-white leading-none">
                {activeSpeakerCount ? `±${metrics.uniformity.toFixed(1)}` : '--'}
              </span>
              <span className="font-mono-num text-[11px] text-[#9CA3AF]">dB</span>
            </div>
          </div>

          <div className="bg-[#0F1215] border border-white/10 rounded-xl p-2">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>混响 RT60</span>
              <span style={{ backgroundColor: dotRt }} className="w-2 h-2 rounded-full" />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-mono-num text-xl font-bold text-white leading-none">{dispRT.toFixed(2)}</span>
              <span className="font-mono-num text-[11px] text-[#9CA3AF]">s</span>
            </div>
          </div>

          <div className="bg-[#0F1215] border border-white/10 rounded-xl p-2">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>清晰度 STI</span>
              <span style={{ backgroundColor: dotSti }} className="w-2 h-2 rounded-full" />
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
          <div className="flex justify-between text-[11px] mb-1">
            <span className="text-[#9CA3AF]">±3dB 黄金听音区占比</span>
            <span style={{ color: accent }} className="font-mono-num font-semibold">
              {activeSpeakerCount ? `${metrics.coveragePct.toFixed(1)}%` : '0%'}
            </span>
          </div>
          <div className="h-1.5 w-full bg-[#14171B] rounded-full overflow-hidden">
            <div
              style={{ width: `${activeSpeakerCount ? metrics.coveragePct : 0}%`, backgroundColor: accent }}
              className="h-full rounded-full transition-all duration-200"
            />
          </div>
        </div>

        {/* 3-Band RT60 Mini Bar Chart */}
        <div className="pt-1.5 border-t border-white/10">
          <div className="grid grid-cols-3 gap-2 items-end h-11 bg-[#0F1215] rounded-xl p-1.5 border border-white/10">
            {(
              [
                { band: 250 as const, label: '250', op: 0.6 },
                { band: 1000 as const, label: '1k', op: 1.0 },
                { band: 4000 as const, label: '4k', op: 0.45 }
              ]
            ).map((b) => (
              <div key={b.band} className="flex flex-col items-center h-full justify-end">
                <div className="w-full bg-[#181C20] rounded-sm h-4 flex items-end overflow-hidden">
                  <div
                    style={{
                      height: `${Math.min(100, (metrics.rt60[b.band] / 2.0) * 100)}%`,
                      backgroundColor: accent,
                      opacity: b.op
                    }}
                    className="w-full transition-all duration-200"
                  />
                </div>
                <div className="flex justify-between w-full font-mono-num text-[10px] mt-0.5 px-0.5">
                  <span className="text-[#6B7280]">{b.label}</span>
                  <span className="text-white">{metrics.rt60[b.band].toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom: Context Property Inspector OR Live Sales Quoting Overview */}
      <div className="glass-panel rounded-2xl p-3.5 pointer-events-auto overflow-y-auto flex-1 min-h-0">
        {!selectedSpeaker || !selectedModel || ghostMode ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-semibold text-white">实时配单与签单概览</span>
              <span className="font-mono-num text-[10px] text-[#9CA3AF]">导入极坐标 {compliance.measuredDataCoverage}</span>
            </div>

            <div
              style={{ borderColor: `${accent}44`, backgroundColor: `${accent}0d` }}
              className="rounded-xl p-3 border space-y-1.5"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#D1D5DB]">自动配单预估总价</span>
                <span style={{ color: accent }} className="font-mono-num text-xl font-bold">
                  {formatCurrency(bom.grandTotal)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                <span>含音箱 / 功放 / DSP / 辅材及调试</span>
                <span className="font-mono-num text-white/80">毛利率 {bom.grossMarginPct.toFixed(0)}%</span>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between py-1.5 border-b border-white/10">
                <span className="text-[#9CA3AF]">空间容积</span>
                <span className="font-mono-num text-white font-medium">{Math.round(metrics.V || 0)} m³</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/10">
                <span className="text-[#9CA3AF]">已布音箱 / 总功率</span>
                <span style={{ color: accent }} className="font-mono-num font-medium">
                  {activeSpeakerCount} 只 · {bom.totalPowerWatts}W
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/10">
                <span className="text-[#9CA3AF]">甲方白话评语</span>
                <span className="text-white font-medium truncate max-w-[165px]">{verdict.headline.split('·')[0]}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={onOpenBom}
                className="h-9 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/20 text-white text-xs font-medium transition flex items-center justify-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                报价与 PDF
              </button>
              <button
                onClick={onOpenH5}
                style={{ backgroundColor: accent }}
                className="h-9 rounded-full text-black text-xs font-semibold hover:brightness-110 transition flex items-center justify-center gap-1.5"
              >
                <Smartphone className="w-3.5 h-3.5" />
                发给甲方 H5
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-white/12 pb-2">
              <div className="min-w-0">
                <div style={{ color: accent }} className="text-[14px] font-semibold truncate">
                  {selectedModel.name}
                </div>
                <div className="font-mono-num text-[11px] text-[#9CA3AF] mt-0.5">
                  {selectedModel.covH}°×{selectedModel.covV}° · {selectedModel.rmsWatts}W · {formatCurrency(selectedModel.listPrice)}
                </div>
              </div>
              <button onClick={onDeselect} className="text-[#9CA3AF] hover:text-white p-1 rounded-lg hover:bg-[#181C20]">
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
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => onDuplicateSpeaker(selectedSpeaker.id)}
                className="h-8 rounded-full bg-[#0F1215] hover:bg-[#181C20] border border-white/20 text-white text-xs font-medium transition flex items-center justify-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                复制音箱
              </button>
              <button
                onClick={() => onDeleteSpeaker(selectedSpeaker.id)}
                className="h-8 rounded-full bg-[#0F1215] hover:bg-red-500/15 border border-red-500/40 text-red-400 text-xs font-medium transition flex items-center justify-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                删除
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
