import {
  Activity,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Eye,
  FlaskConical,
  GitBranch,
  Pause,
  Play,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Speaker,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap
} from 'lucide-react';
import { useState } from 'react';
import { GB_STANDARDS } from '../engine/gbStandards';
import { formatCurrency } from '../engine/bomEngine';
import { InlineNumberInput } from './InlineNumberInput';
import type { HeatmapStyleMode, ImpulseTelemetry } from '../scene/AcousticViewport3D';
import type {
  AcousticMetrics,
  BrandConfig,
  CameraViewMode,
  FreqBand,
  GbComplianceReport,
  GbStandardId,
  PlacedSpeaker,
  SpeakerModel
} from '../types/acoustic';

type RightDeckTab = 'controls' | 'analysis' | 'speakers';
type MobileSheetTab = 'telemetry' | 'controls' | 'analysis' | 'speakers';

interface RightTelemetryProps {
  brand: BrandConfig;
  viewMode: CameraViewMode;
  onViewModeChange: (mode: CameraViewMode) => void;
  heatmapStyle: HeatmapStyleMode;
  onHeatmapStyleChange: (mode: HeatmapStyleMode) => void;
  freq: FreqBand;
  onFreqChange: (freq: FreqBand) => void;
  targetSPL: number;
  onTargetSPLChange: (spl: number) => void;
  heatOpacity: number;
  onHeatOpacityChange: (opacity: number) => void;
  showFurniture: boolean;
  onToggleFurniture: () => void;
  showCones: boolean;
  onToggleCones: () => void;
  showDiagnostics: boolean;
  onToggleDiagnostics: () => void;
  // Unified Wave Demo Controls (moved into the same right-side control card)
  waveAnimEnabled: boolean;
  showRayTracing: boolean;
  waveSpeed: number;
  audioEnabled: boolean;
  impulseInfo: ImpulseTelemetry;
  onToggleWaveAnim: () => void;
  onToggleRayTracing: () => void;
  onCycleSpeed: () => void;
  onToggleAudio: () => void;
  onTriggerImpulse: () => void;
  // Telemetry & Physics Engine
  metrics: AcousticMetrics;
  compliance: GbComplianceReport;
  gbStandardId: GbStandardId;
  usePrecisionISM: boolean;
  coherentPhase: boolean;
  activeSpeakers: PlacedSpeaker[];
  catalog: SpeakerModel[];
  selectedSpeaker: PlacedSpeaker | null;
  selectedModel: SpeakerModel | null;
  ghostMode: boolean;
  onSelectSpeaker: (id: string) => void;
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

const PASS_COLOR = '#34D399';
const WARN_COLOR = '#FBBF24';
const ALERT_COLOR = '#F87171';

const OCTAVE_BANDS_7 = [125, 250, 500, 1000, 2000, 4000, 8000] as const;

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

export function RightTelemetry({
  brand,
  viewMode,
  onViewModeChange,
  heatmapStyle,
  onHeatmapStyleChange,
  freq,
  onFreqChange,
  targetSPL,
  onTargetSPLChange,
  heatOpacity,
  onHeatOpacityChange,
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
  onToggleWaveAnim,
  onToggleRayTracing,
  onCycleSpeed,
  onToggleAudio,
  onTriggerImpulse,
  metrics,
  compliance,
  gbStandardId,
  usePrecisionISM,
  coherentPhase,
  activeSpeakers,
  catalog,
  selectedSpeaker,
  selectedModel,
  ghostMode,
  onSelectSpeaker,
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
  const [deckTab, setDeckTab] = useState<RightDeckTab>('controls');
  const [mobileTab, setMobileTab] = useState<MobileSheetTab>('telemetry');

  const accent = brand.accentColor;
  const activeSpeakerCount = activeSpeakers.length;
  const speedLabel = waveSpeed === 0.5 ? '0.5×' : waveSpeed === 1.8 ? '1.8×' : '1.0×';

  const unifColor = metrics.uniformity <= 3.5 ? PASS_COLOR : metrics.uniformity <= 5.0 ? WARN_COLOR : ALERT_COLOR;
  const stiColor = metrics.sti >= 0.6 ? PASS_COLOR : metrics.sti >= 0.45 ? WARN_COLOR : ALERT_COLOR;
  const rtColor = metrics.rt60[1000] <= 1.2 ? PASS_COLOR : metrics.rt60[1000] <= 1.6 ? WARN_COLOR : ALERT_COLOR;

  const isMobileSheetVisible = mobileOpen || Boolean(selectedSpeaker);

  const handleCloseMobile = () => {
    setMobileOpen(false);
    if (selectedSpeaker) onDeselect();
  };

  // =========================================================================
  // 1. UNIFIED REAL-TIME TELEMETRY SECTION (compact, zero-scroll)
  // =========================================================================
  const telemetryBlock = (
    <div className="space-y-2.5">
      {/* Header + GB/T 28049 Standard Selector + Compliance Pill */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span style={{ backgroundColor: accent }} className="w-2 h-2 rounded-full animate-pulse shrink-0" />
          <span className="text-[13px] font-semibold tracking-tight text-white shrink-0">实时声学遥测</span>
          {activeSpeakerCount > 0 && (
            <span className="font-mono-num text-[10px] text-[#9CA3AF] truncate">· {activeSpeakerCount}只</span>
          )}
        </div>
        <span
          className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${
            compliance.allPassed
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
          }`}
        >
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          {compliance.passCount}/{compliance.totalCount} 达标
        </span>
      </div>

      {/* Compact GB Standard Selector Row */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/10">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <ShieldCheck style={{ color: accent }} className="w-3.5 h-3.5 shrink-0" />
          <select
            value={gbStandardId}
            onChange={(e) => onGbStandardChange(e.target.value as GbStandardId)}
            aria-label="选择国标核验等级"
            className="bg-transparent text-[11px] font-medium text-[#E5E7EB] focus:outline-none cursor-pointer truncate w-full"
          >
            {GB_STANDARDS.map((s) => (
              <option key={s.id} value={s.id} className="bg-[#11151B] text-white">
                GB/T 28049 · {s.shortName}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={onOpenVerify}
          className="text-[11px] font-semibold flex items-center gap-0.5 shrink-0 transition hover:brightness-125 cursor-pointer"
          style={{ color: accent }}
          title="打开物理内核自检、白盒单点手算与实测/EASE对标中心"
        >
          <FlaskConical className="w-3 h-3" />
          <span>物理验算</span>
          <ChevronRight className="w-3 h-3" />
        </button>
      </div>

      {/* Core 2x2 Acoustic KPIs */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded-xl bg-white/[0.035] border border-white/10 px-2.5 py-2">
          <div className="text-[11px] text-[#9CA3AF]">平均声压级</div>
          <div className="font-mono-num text-[20px] font-bold text-white leading-tight mt-0.5">
            {activeSpeakerCount ? metrics.avgSPL.toFixed(1) : '--'}
            <span className="text-[11px] font-normal text-[#9CA3AF] ml-1">dB</span>
          </div>
        </div>
        <div className="rounded-xl bg-white/[0.035] border border-white/10 px-2.5 py-2">
          <div className="text-[11px] text-[#9CA3AF]">覆盖均匀度</div>
          <div
            style={{ color: activeSpeakerCount ? unifColor : '#9CA3AF' }}
            className="font-mono-num text-[20px] font-bold leading-tight mt-0.5"
          >
            {activeSpeakerCount ? `±${metrics.uniformity.toFixed(1)}` : '--'}
            <span className="text-[11px] font-normal text-[#9CA3AF] ml-1">dB</span>
          </div>
        </div>
        <div className="rounded-xl bg-white/[0.035] border border-white/10 px-2.5 py-2">
          <div className="text-[11px] text-[#9CA3AF]">中频混响 RT60</div>
          <div style={{ color: rtColor }} className="font-mono-num text-[20px] font-bold leading-tight mt-0.5">
            {metrics.rt60[1000].toFixed(2)}
            <span className="text-[11px] font-normal text-[#9CA3AF] ml-1">s</span>
          </div>
        </div>
        <div className="rounded-xl bg-white/[0.035] border border-white/10 px-2.5 py-2">
          <div className="text-[11px] text-[#9CA3AF]">语言清晰度 STI</div>
          <div
            style={{ color: activeSpeakerCount ? stiColor : '#9CA3AF' }}
            className="font-mono-num text-[20px] font-bold leading-tight mt-0.5"
          >
            {activeSpeakerCount ? metrics.sti.toFixed(2) : '--'}
          </div>
        </div>
      </div>

      {/* Compact Golden Zone Bar + 3-Band RT60 Strip */}
      <div className="rounded-xl bg-white/[0.025] border border-white/8 px-2.5 py-2 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#9CA3AF]">±3dB 黄金听音区</span>
          <span style={{ color: accent }} className="font-mono-num font-semibold">
            {Math.round(metrics.coveragePct)}%
          </span>
        </div>
        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div
            style={{ width: `${metrics.coveragePct}%`, backgroundColor: accent }}
            className="h-full rounded-full transition-all duration-300"
          />
        </div>
        <div className="flex items-center justify-between font-mono-num text-[10px] text-[#9CA3AF] pt-0.5">
          <span>250Hz {metrics.rt60[250].toFixed(2)}s</span>
          <span style={{ color: accent }} className="font-semibold">
            1kHz {metrics.rt60[1000].toFixed(2)}s
          </span>
          <span>4kHz {metrics.rt60[4000].toFixed(2)}s</span>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // 2. UNIFIED STATE CONTROLS DECK (ALL toggles in ONE card — ZERO mouse travel!)
  // =========================================================================
  const controlsTabContent = (isMobileView: boolean) => (
    <div className="space-y-2.5">
      {/* Mobile-only Camera View + Colorbar Mode (desktop has these in TopBar & Bottom-Left) */}
      {isMobileView && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="text-[11px] text-[#9CA3AF]">视口视角</div>
            <div className="grid grid-cols-3 gap-0.5 bg-[#0B0E12] p-0.5 rounded-xl border border-white/10">
              {VIEW_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onViewModeChange(item.id)}
                  style={viewMode === item.id ? { backgroundColor: accent, color: '#05070A' } : undefined}
                  className={`h-7 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    viewMode === item.id ? '' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {item.id === '3d' ? '3D' : item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-[#9CA3AF]">云图模式</div>
            <div className="grid grid-cols-3 gap-0.5 bg-[#0B0E12] p-0.5 rounded-xl border border-white/10">
              {HEATMAP_OPTIONS.filter((opt) => opt.id !== 'absolute').map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onHeatmapStyleChange(opt.id)}
                  style={heatmapStyle === opt.id ? { backgroundColor: accent, color: '#05070A' } : undefined}
                  className={`h-7 rounded-lg text-[10px] font-semibold transition cursor-pointer whitespace-nowrap ${
                    heatmapStyle === opt.id ? '' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 1. Simulation Frequency Band */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#9CA3AF] flex items-center gap-1">
            <Radio className="w-3 h-3" style={{ color: accent }} />
            仿真频段
          </span>
          <span className="font-mono-num text-[10px] text-[#6B7280]">
            {freq === 'A' ? 'IEC A-计权' : `${freq} Hz 中心频带`}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 bg-[#0B0E12] p-1 rounded-xl border border-white/10">
          {FREQ_OPTIONS.map((item) => {
            const active = freq === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onFreqChange(item.id)}
                style={active ? { backgroundColor: accent, color: '#05070A' } : undefined}
                className={`h-7 rounded-lg font-mono-num text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                  active ? 'shadow-sm' : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Computation Engine (Explicit 2-Way Segmented Switch) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#9CA3AF] flex items-center gap-1">
            <Cpu className="w-3 h-3" style={{ color: accent }} />
            计算引擎
          </span>
          <span className="text-[10px] text-[#6B7280]">
            {usePrecisionISM ? '6面一阶镜像反射' : '直达声实时交互'}
          </span>
        </div>
        <div
          role="group"
          aria-label="切换声场计算引擎"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B0E12] border border-white/10"
        >
          <button
            type="button"
            onClick={() => {
              if (usePrecisionISM) onTogglePrecisionISM();
            }}
            style={
              !usePrecisionISM
                ? { backgroundColor: `${accent}24`, borderColor: `${accent}75`, color: accent }
                : undefined
            }
            className={`h-7 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
              !usePrecisionISM
                ? 'shadow-sm'
                : 'border-transparent text-[#8B929E] hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Zap className="w-3 h-3 shrink-0" />
            <span>直达声极速</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!usePrecisionISM) onTogglePrecisionISM();
            }}
            style={
              usePrecisionISM
                ? { backgroundColor: `${accent}24`, borderColor: `${accent}75`, color: accent }
                : undefined
            }
            className={`h-7 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
              usePrecisionISM
                ? 'shadow-sm'
                : 'border-transparent text-[#8B929E] hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Cpu className="w-3 h-3 shrink-0" />
            <span>ISM 反射精算</span>
          </button>
        </div>
      </div>

      {/* 3. Multi-Speaker Wave Superposition (Explicit 2-Way Segmented Switch — fixes discoverability!) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#9CA3AF] flex items-center gap-1">
            <Waves className="w-3 h-3" style={{ color: accent }} />
            多箱波场叠加
          </span>
          {coherentPhase ? (
            <button
              type="button"
              onClick={onAutoAlignDelays}
              style={{ color: accent }}
              className="text-[10px] font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
              title="按音箱前后纵深自动计算 Haas 延时 (+5ms 优先效应)"
            >
              <Clock className="w-2.5 h-2.5" />
              <span>一键延时对齐</span>
            </button>
          ) : (
            <span className="text-[10px] text-[#6B7280]">点击切换干涉模式</span>
          )}
        </div>
        <div
          role="group"
          aria-label="切换多箱波场叠加模式"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B0E12] border border-white/10"
        >
          <button
            type="button"
            onClick={() => {
              if (coherentPhase) onToggleCoherentPhase();
            }}
            style={
              !coherentPhase
                ? { backgroundColor: `${accent}24`, borderColor: `${accent}75`, color: accent }
                : undefined
            }
            className={`h-7 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
              !coherentPhase
                ? 'shadow-sm'
                : 'border-transparent text-[#8B929E] hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <span>能量叠加</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!coherentPhase) onToggleCoherentPhase();
            }}
            style={
              coherentPhase
                ? { backgroundColor: `${accent}24`, borderColor: `${accent}75`, color: accent }
                : undefined
            }
            className={`h-7 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
              coherentPhase
                ? 'shadow-sm'
                : 'border-transparent text-[#8B929E] hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Waves className="w-3 h-3 shrink-0" />
            <span>相干相位</span>
          </button>
        </div>
      </div>

      {/* 4. 3D Scene Layer Toggles */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#9CA3AF] flex items-center gap-1">
            <Eye className="w-3 h-3" style={{ color: accent }} />
            3D 视口图层
          </span>
          <span className="text-[10px] text-[#6B7280]">可多选叠加</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: '家具', active: showFurniture, onClick: onToggleFurniture },
            { label: '指向锥', active: showCones, onClick: onToggleCones },
            { label: '诊断', active: showDiagnostics, onClick: onToggleDiagnostics }
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              style={
                btn.active
                  ? { backgroundColor: `${accent}20`, borderColor: `${accent}66`, color: accent }
                  : undefined
              }
              className={`h-7 rounded-lg border text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                btn.active
                  ? ''
                  : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white hover:border-white/25'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* 5. Dynamic Wave Demo Controls (Unified right here — zero bottom-left mouse travel!) */}
      <div className="space-y-1.5 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#9CA3AF] flex items-center gap-1">
            <Activity className="w-3 h-3" style={{ color: accent }} />
            3D 声波动态演示
          </span>
          <span className="font-mono-num text-[10px] text-[#6B7280]">343 m/s · {speedLabel}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTriggerImpulse}
            title="发射同步测试声脉冲，按 343 m/s（50× 慢放）演示声波到达顺序"
            style={!impulseInfo.active ? { backgroundColor: accent } : undefined}
            className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold transition flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              impulseInfo.active ? 'bg-cyan-300 text-black' : 'text-black hover:brightness-110 shadow-sm'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>{impulseInfo.active ? `${impulseInfo.timeMs.toFixed(0)}ms` : '测试脉冲'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleWaveAnim}
            title="开启或暂停 3D 指向性声波扩散动画"
            style={
              waveAnimEnabled
                ? { backgroundColor: `${accent}20`, borderColor: `${accent}66`, color: accent }
                : undefined
            }
            className={`h-8 flex-1 rounded-xl border text-[11px] font-medium transition flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              waveAnimEnabled
                ? ''
                : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white hover:border-white/25'
            }`}
          >
            {waveAnimEnabled ? <Pause className="w-3 h-3 shrink-0" /> : <Play className="w-3 h-3 shrink-0" />}
            <span>波前</span>
          </button>

          <button
            type="button"
            onClick={onToggleRayTracing}
            title="显示直达声与墙面/顶面一阶反射声线"
            style={
              showRayTracing
                ? { backgroundColor: `${accent}20`, borderColor: `${accent}66`, color: accent }
                : undefined
            }
            className={`h-8 flex-1 rounded-xl border text-[11px] font-medium transition flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              showRayTracing
                ? ''
                : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white hover:border-white/25'
            }`}
          >
            <GitBranch className="w-3 h-3 shrink-0" />
            <span>反射</span>
          </button>

          <button
            type="button"
            onClick={onCycleSpeed}
            title="切换声波慢放倍速"
            className="h-8 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/12 font-mono-num text-[11px] text-[#E5E7EB] transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            {speedLabel}
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            title={audioEnabled ? '关闭 RT60 脉冲试听声效' : '开启 RT60 脉冲试听声效'}
            style={
              audioEnabled
                ? { backgroundColor: `${accent}20`, borderColor: `${accent}66`, color: accent }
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
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // 3. DEEP ACOUSTIC ANALYSIS TAB (4-Zone Telemetry + 7-Octave STI + Display Sliders)
  // =========================================================================
  const analysisTabContent = (
    <div className="space-y-3">
      {/* 4-Zone Audience Independent Telemetry */}
      {activeSpeakerCount > 0 && metrics.zones && metrics.zones.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
            <span>听音分区独立遥测</span>
            <span className="font-mono-num text-[10px]">SPL · 均匀度 · STI</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {metrics.zones.map((z) => (
              <div
                key={z.id}
                className="rounded-xl bg-white/[0.03] border border-white/10 px-2.5 py-1.5 font-mono-num"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#9CA3AF] font-sans">{z.label}</span>
                  <span
                    style={{
                      color: z.avgSti >= 0.6 ? PASS_COLOR : z.avgSti >= 0.45 ? WARN_COLOR : ALERT_COLOR
                    }}
                  >
                    STI {z.avgSti.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between mt-0.5 text-[12px]">
                  <span className="text-white font-semibold">{z.avgSPL.toFixed(1)} dB</span>
                  <span className="text-[#9CA3AF] text-[10px]">±{z.uniformity.toFixed(1)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 text-center text-xs text-[#9CA3AF]">
          请先放置音箱以查看 4 分区实时遥测数据
        </div>
      )}

      {/* 7-Octave-Band IEC 60268-16 STI Spectrum */}
      {activeSpeakerCount > 0 && metrics.stiOctave7 && (
        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
            <span>IEC 7倍频带 STI (125–8kHz)</span>
            <span className="font-mono-num text-[10px] text-[#D1D5DB]">上行掩蔽</span>
          </div>
          <div className="grid grid-cols-7 gap-1 items-end h-16 bg-white/[0.03] rounded-xl p-2 border border-white/10">
            {OCTAVE_BANDS_7.map((b) => {
              const v = metrics.stiOctave7?.[b] ?? 0;
              const label = b >= 1000 ? `${b / 1000}k` : `${b}`;
              return (
                <div key={b} className="flex flex-col items-center h-full justify-end">
                  <div className="w-full bg-white/8 rounded-sm h-8 flex items-end overflow-hidden">
                    <div
                      style={{
                        height: `${Math.min(100, v * 100)}%`,
                        backgroundColor: b === 1000 || b === 2000 ? accent : '#FFFFFF',
                        opacity: b === 1000 || b === 2000 ? 0.92 : 0.45 + v * 0.45
                      }}
                      className="w-full transition-all duration-200"
                    />
                  </div>
                  <span className="font-mono-num text-[9px] text-[#9CA3AF] mt-1 leading-none">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Target SPL & Heatmap Opacity Sliders */}
      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
        <div className="group">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-[#9CA3AF]">目标声压</span>
            <InlineNumberInput
              value={targetSPL}
              min={72}
              max={105}
              step={1}
              decimals={0}
              maxDecimals={0}
              unit="dB"
              accent={accent}
              ariaLabel="目标声压 (dB)"
              onChange={(v) => onTargetSPLChange(Math.round(v))}
            />
          </div>
          <input
            type="range"
            min={72}
            max={105}
            step={1}
            value={targetSPL}
            onChange={(e) => onTargetSPLChange(parseInt(e.target.value, 10))}
            className="aura-slider"
          />
        </div>
        <div className="group">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-[#9CA3AF]">云图透明</span>
            <InlineNumberInput
              value={heatOpacity}
              min={0.15}
              max={1}
              step={0.05}
              decimals={0}
              maxDecimals={0}
              displayScale={100}
              unit="%"
              accent={accent}
              ariaLabel="云图透明度 (%)"
              onChange={onHeatOpacityChange}
            />
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={heatOpacity}
            onChange={(e) => onHeatOpacityChange(parseFloat(e.target.value))}
            className="aura-slider"
          />
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // 4. SPEAKERS LIST TAB (Click any speaker -> jump straight into tuning)
  // =========================================================================
  const speakersTabContent = (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#9CA3AF]">已布音箱 · 点选即进入微调</span>
        <button
          type="button"
          onClick={onAutoAlignDelays}
          disabled={activeSpeakerCount === 0}
          style={activeSpeakerCount > 0 ? { color: accent } : undefined}
          className="text-[11px] font-semibold flex items-center gap-1 hover:underline disabled:opacity-40 cursor-pointer"
          title="依据音箱前后纵深自动计算 Haas 延时 (+5ms 优先效应)"
        >
          <Clock className="w-3 h-3" />
          <span>Haas 延时对齐</span>
        </button>
      </div>

      {!ghostMode && activeSpeakers.length > 0 ? (
        <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
          {activeSpeakers.map((sp, idx) => {
            const model = catalog.find((m) => m.id === sp.modelId);
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => onSelectSpeaker(sp.id)}
                className="w-full px-2.5 py-2 rounded-xl bg-white/[0.035] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-left flex items-center justify-between gap-2 transition group cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: `${accent}20`, color: accent }}
                    className="w-5 h-5 rounded-md font-mono-num text-[10px] font-bold flex items-center justify-center shrink-0"
                  >
                    {idx + 1}
                  </span>
                  <span className="text-xs text-[#E5E7EB] group-hover:text-white truncate font-medium">
                    {model?.name || sp.modelId}
                  </span>
                </span>
                <span className="font-mono-num text-[10px] text-[#9CA3AF] shrink-0">
                  {sp.tilt}° · {sp.gain >= 0 ? `+${sp.gain}` : sp.gain}dB
                  {sp.delayMs ? ` · ${sp.delayMs.toFixed(1)}ms` : ''}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 text-center text-xs text-[#9CA3AF]">
          {ghostMode ? '当前处于 AI A/B 方案预览，应用方案后即可微调单只音箱' : '尚未放置音箱，请从左侧音箱库添加'}
        </div>
      )}
    </div>
  );

  // =========================================================================
  // 5. SELECTED SPEAKER INSPECTOR (Compact 2-Column Sliders — Zero Scroll!)
  // =========================================================================
  const speakerInspectorContent =
    selectedSpeaker && selectedModel ? (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
          <button
            type="button"
            onClick={onDeselect}
            className="flex items-center gap-1 text-[11px] font-medium text-[#9CA3AF] hover:text-white transition shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回</span>
          </button>
          <div className="min-w-0 text-right flex-1">
            <div className="text-xs font-semibold text-white truncate">{selectedModel.name}</div>
            <div className="font-mono-num text-[10px] text-[#9CA3AF]">
              {selectedModel.covH}°×{selectedModel.covV}° · {formatCurrency(selectedModel.listPrice)}
            </div>
          </div>
        </div>

        {/* Compact 2-Column Grid for X/Z/Y/Pan/Tilt/Gain */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {(
            [
              { key: 'x', label: '位置 X', min: -15, max: 15, step: 0.1, decimals: 1, maxDecimals: 2, suffix: 'm' },
              { key: 'z', label: '位置 Z', min: -12, max: 12, step: 0.1, decimals: 1, maxDecimals: 2, suffix: 'm' },
              { key: 'y', label: '高度 Y', min: 1.5, max: 8.5, step: 0.1, decimals: 1, maxDecimals: 2, suffix: 'm' },
              { key: 'pan', label: '水平 Pan', min: -180, max: 180, step: 1, decimals: 0, maxDecimals: 1, suffix: '°' },
              { key: 'tilt', label: '俯仰 Tilt', min: -90, max: 30, step: 1, decimals: 0, maxDecimals: 1, suffix: '°' },
              { key: 'gain', label: '增益 Gain', min: -18, max: 6, step: 0.5, decimals: 1, maxDecimals: 1, suffix: 'dB' }
            ] as const
          ).map((item) => (
            <div key={item.key} className="group">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-[#9CA3AF]">{item.label}</span>
                <InlineNumberInput
                  value={selectedSpeaker[item.key]}
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  decimals={item.decimals}
                  maxDecimals={item.maxDecimals}
                  unit={item.suffix}
                  accent={accent}
                  ariaLabel={item.label}
                  onChange={(val) => onUpdateSpeaker(selectedSpeaker.id, { [item.key]: val })}
                />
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

        {/* DSP Time-Alignment Delay */}
        <div className="group pt-1.5 border-t border-white/10">
          <div className="flex justify-between items-center text-[11px] mb-1">
            <span className="text-[#9CA3AF] flex items-center gap-1">
              <Clock className="w-3 h-3" style={{ color: accent }} />
              DSP 延时 (Delay)
            </span>
            <div className="flex items-center gap-2">
              <InlineNumberInput
                value={selectedSpeaker.delayMs ?? 0}
                min={0}
                max={60}
                step={0.1}
                decimals={1}
                maxDecimals={2}
                unit="ms"
                accent={accent}
                ariaLabel="DSP 延时 (ms)"
                onChange={(delayMs) => onUpdateSpeaker(selectedSpeaker.id, { delayMs })}
              />
              <button
                type="button"
                onClick={onAutoAlignDelays}
                style={{ color: accent }}
                className="text-[10px] font-semibold hover:underline cursor-pointer"
              >
                自动对齐
              </button>
            </div>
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
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onDuplicateSpeaker(selectedSpeaker.id)}
            className="h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-xs font-medium transition flex items-center justify-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            复制音箱
          </button>
          <button
            type="button"
            onClick={() => onDeleteSpeaker(selectedSpeaker.id)}
            className="h-8 rounded-xl bg-white/[0.04] hover:bg-red-500/15 border border-red-500/35 text-red-400 text-xs font-medium transition flex items-center justify-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            删除
          </button>
        </div>
      </div>
    ) : null;

  return (
    <>
      {/* ===== DESKTOP (>= lg): Unified Zero-Scroll Right Telemetry + Control Deck ===== */}
      <aside className="no-print hidden lg:flex fixed top-[68px] right-3 bottom-3.5 w-[328px] z-30 flex-col gap-2.5 pointer-events-none">
        {/* Card 1: Always-Visible Unified Real-Time Acoustic Telemetry */}
        <div className="glass-panel rounded-2xl p-3 pointer-events-auto shrink-0">{telemetryBlock}</div>

        {/* Card 2: Unified Zero-Scroll Tabbed Control & Deep Analysis Deck */}
        <div className="glass-panel rounded-2xl p-3 pointer-events-auto flex flex-col min-h-0">
          {speakerInspectorContent ? (
            speakerInspectorContent
          ) : (
            <div className="flex flex-col gap-2.5 min-h-0">
              {/* Crisp 3-Tab Switcher — Nothing hidden below an invisible scroll fold */}
              <div
                role="tablist"
                aria-label="右侧调试与分析切换"
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B0E12] border border-white/10 shrink-0"
              >
                {(
                  [
                    { id: 'controls', label: '控制台', icon: SlidersHorizontal },
                    { id: 'analysis', label: '声场分析', icon: BarChart3 },
                    { id: 'speakers', label: `音箱 (${activeSpeakerCount})`, icon: Speaker }
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = deckTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDeckTab(t.id)}
                      style={
                        active
                          ? { backgroundColor: `${accent}24`, borderColor: `${accent}70`, color: accent }
                          : undefined
                      }
                      className={`h-7 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'shadow-sm'
                          : 'border-transparent text-[#8B929E] hover:text-white hover:bg-white/[0.04]'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Tab Panel (Sized to fit 100% cleanly without scrolling) */}
              <div className="overflow-y-auto min-h-0">
                {deckTab === 'controls' && controlsTabContent(false)}
                {deckTab === 'analysis' && analysisTabContent}
                {deckTab === 'speakers' && speakersTabContent}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* ===== MOBILE & TABLET (< lg): Single Unified Floating HUD Pill -> Compact Tabbed Bottom Sheet ===== */}
      <div className="no-print lg:hidden fixed top-[64px] right-2.5 z-30 pointer-events-auto">
        {!isMobileSheetVisible && (
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="glass-panel rounded-full pl-2.5 pr-3 h-8 border border-white/16 shadow-lg flex items-center gap-2 text-[11px] font-semibold text-white cursor-pointer"
          >
            <span
              style={{ backgroundColor: compliance.allPassed ? PASS_COLOR : WARN_COLOR }}
              className="w-2 h-2 rounded-full shrink-0"
            />
            <span className="font-mono-num">
              {activeSpeakerCount ? `${metrics.avgSPL.toFixed(1)}dB` : '--'}
            </span>
            <span className="text-white/25">|</span>
            <span style={{ color: accent }} className="flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" />
              <span>遥测·控制</span>
            </span>
          </button>
        )}
      </div>

      {isMobileSheetVisible && (
        <div className="no-print lg:hidden fixed inset-x-2.5 bottom-2.5 z-40 bg-[#0B0E12]/95 backdrop-blur-xl rounded-2xl border border-white/18 shadow-2xl flex flex-col max-h-[72vh] overflow-hidden pointer-events-auto">
          {/* Mobile Sheet Header */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                style={{ backgroundColor: compliance.allPassed ? PASS_COLOR : WARN_COLOR }}
                className="w-2 h-2 rounded-full shrink-0"
              />
              <span className="text-xs font-semibold text-white truncate">
                {speakerInspectorContent ? `音箱微调 · ${selectedModel?.name}` : '声场遥测与控制台'}
              </span>
              {!speakerInspectorContent && (
                <span className="font-mono-num text-[11px] text-[#9CA3AF] shrink-0">
                  {activeSpeakerCount ? `${metrics.avgSPL.toFixed(1)}dB · ±${metrics.uniformity.toFixed(1)}` : ''}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleCloseMobile}
              aria-label="收起声场遥测与控制面板"
              className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10 transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile 4-Tab Bar (Only when not editing a single speaker) */}
          {!speakerInspectorContent && (
            <div className="px-3 pt-2.5 shrink-0">
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0B0E12] border border-white/10">
                {(
                  [
                    { id: 'telemetry', label: '遥测' },
                    { id: 'controls', label: '控制' },
                    { id: 'analysis', label: '分析' },
                    { id: 'speakers', label: `音箱(${activeSpeakerCount})` }
                  ] as const
                ).map((t) => {
                  const active = mobileTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setMobileTab(t.id)}
                      style={active ? { backgroundColor: accent, color: '#05070A' } : undefined}
                      className={`h-7 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                        active ? 'shadow-sm' : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mobile Sheet Active Body (Compact, thumb-friendly, zero deep scrolling) */}
          <div className="overflow-y-auto px-3.5 py-3">
            {speakerInspectorContent ? (
              speakerInspectorContent
            ) : (
              <>
                {mobileTab === 'telemetry' && telemetryBlock}
                {mobileTab === 'controls' && controlsTabContent(true)}
                {mobileTab === 'analysis' && analysisTabContent}
                {mobileTab === 'speakers' && speakersTabContent}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
