import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  FileCheck2,
  FlaskConical,
  Plus,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import { ModalShell } from './ModalShell';
import { computePointSPLBreakdown, getListeningHeightAtX, getPillarCoords, OCTAVE_BANDS_7 } from '../engine/acoustics';
import { hasUsableMeasuredPolar } from '../engine/polarParser';
import {
  ALGORITHM_TRANSPARENCY_ITEMS,
  BENCHMARK_SOURCE_LABELS,
  buildStandardProbeGrid,
  downloadBenchmarkCsv,
  downloadEaseCrossCheckPackage,
  evaluateBenchmarkSuite,
  parseBenchmarkCsv,
  runPhysicsVerificationSuite
} from '../engine/verification';
import type {
  AcousticMetrics,
  BenchmarkPoint,
  BenchmarkSourceType,
  BrandConfig,
  FreqBand,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SpeakerModel
} from '../types/acoustic';

interface VerificationModalProps {
  open: boolean;
  onClose: () => void;
  brand: BrandConfig;
  projectName: string;
  room: RoomConfig;
  materials: MaterialSelection;
  speakers: PlacedSpeaker[];
  catalog: SpeakerModel[];
  freq: FreqBand;
  targetSPL: number;
  usePrecisionISM: boolean;
  coherentPhase?: boolean;
  metrics: AcousticMetrics;
  pinnedCoord: { x: number; z: number } | null;
  benchmarkPoints: BenchmarkPoint[];
  onBenchmarkPointsChange: (pts: BenchmarkPoint[]) => void;
  measuredRt60: number | null;
  onMeasuredRt60Change: (val: number | null) => void;
  onOpenOemCatalog: () => void;
  onNotify: (msg: string) => void;
}

type VerifyTab = 'vv' | 'whitebox' | 'benchmark' | 'provenance';

export function VerificationModal({
  open,
  onClose,
  brand,
  projectName,
  room,
  materials,
  speakers,
  catalog,
  freq,
  targetSPL,
  usePrecisionISM,
  coherentPhase = false,
  metrics,
  pinnedCoord,
  benchmarkPoints,
  onBenchmarkPointsChange,
  measuredRt60,
  onMeasuredRt60Change,
  onOpenOemCatalog,
  onNotify
}: VerificationModalProps) {
  const accent = brand.accentColor;
  const [tab, setTab] = useState<VerifyTab>('vv');
  const [vvNonce, setVvNonce] = useState<number>(0);

  // White-box single-point calculator coordinates (defaults Y to current room listening plane height He)
  const [probeX, setProbeX] = useState<number>(0);
  const [customProbeY, setCustomProbeY] = useState<number | null>(null);
  const [probeZ, setProbeZ] = useState<number>(0);
  const [expandedSpeakerId, setExpandedSpeakerId] = useState<string | null>(null);
  const probeY = customProbeY ?? Number(getListeningHeightAtX(room, probeX).toFixed(2));

  const vvReport = useMemo(() => {
    void vvNonce;
    return runPhysicsVerificationSuite(room, materials);
  }, [room, materials, vvNonce]);

  const pillars = useMemo(() => getPillarCoords(room), [room]);

  const breakdown = useMemo(
    () =>
      computePointSPLBreakdown(
        probeX,
        probeY,
        probeZ,
        speakers,
        catalog,
        freq,
        pillars,
        usePrecisionISM ? { room, materials } : undefined,
        { room, materials },
        coherentPhase
      ),
    [probeX, probeY, probeZ, speakers, catalog, freq, pillars, usePrecisionISM, room, materials, coherentPhase]
  );

  const benchmarkSummary = useMemo(
    () => evaluateBenchmarkSuite(benchmarkPoints, room, materials, speakers, catalog, freq, usePrecisionISM, coherentPhase),
    [benchmarkPoints, room, materials, speakers, catalog, freq, usePrecisionISM, coherentPhase]
  );

  const usedModels = useMemo(() => {
    const ids = new Set(speakers.map((s) => s.modelId));
    return catalog.filter((m) => ids.has(m.id));
  }, [speakers, catalog]);

  const handleLoadStandardProbes = () => {
    onBenchmarkPointsChange(buildStandardProbeGrid(room));
    onNotify('已生成 5 个标准验收测点框架，请在「实测/复核值」列填入真实数据');
  };

  const handleAddProbeRow = () => {
    const nextIdx = benchmarkPoints.length + 1;
    onBenchmarkPointsChange([
      ...benchmarkPoints,
      {
        id: `bp-${Date.now().toString(36)}`,
        label: `P${nextIdx} 自定义测点`,
        x: pinnedCoord ? Number(pinnedCoord.x.toFixed(2)) : 0,
        y: Number(room.He.toFixed(2)),
        z: pinnedCoord ? Number(pinnedCoord.z.toFixed(2)) : 0,
        measuredSPL: null,
        source: 'spl_meter'
      }
    ]);
  };

  const handleUpdatePoint = (id: string, patch: Partial<BenchmarkPoint>) => {
    onBenchmarkPointsChange(benchmarkPoints.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleDeletePoint = (id: string) => {
    onBenchmarkPointsChange(benchmarkPoints.filter((p) => p.id !== id));
  };

  const handleCsvImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseBenchmarkCsv(String(reader.result || ''), room.He);
      if (parsed.length === 0) {
        onNotify('未解析到有效测点，CSV 格式：名称,X,Y,Z,实测SPL,来源(spl_meter/ease5)');
      } else {
        onBenchmarkPointsChange(parsed);
        onNotify(`已导入 ${parsed.length} 个实测/复核对标测点`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const rtDiff =
    measuredRt60 !== null && Number.isFinite(measuredRt60)
      ? Number((metrics.rt60[1000] - measuredRt60).toFixed(2))
      : null;

  return (
    <ModalShell open={open} onClose={onClose} panelClassName="max-w-5xl max-h-[90vh]" backdropClassName="no-print p-3 sm:p-4">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/14 text-white flex items-center justify-center shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-white">声学物理验算与实测对标中心</h2>
                <span
                  className={`font-mono-num text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    vvReport.allPassed
                      ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'
                      : 'bg-red-500/15 text-red-400 border-red-500/35'
                  }`}
                >
                  V&V {vvReport.passCount}/{vvReport.totalCount} PASS
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#9CA3AF] mt-0.5">
                公开物理公式 · 当场手算核对 · 实测/EASE 误差对标与第三方复核数据包导出
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-white p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-5 sm:px-6 py-3 border-b border-white/10 flex flex-wrap items-center gap-2 bg-[#0A0D11]">
          {(
            [
              { id: 'vv', label: '1. 物理内核自检 (V&V)', icon: ShieldCheck },
              { id: 'whitebox', label: '2. 白盒单点手算器', icon: Calculator },
              {
                id: 'benchmark',
                label: `3. 实测 / EASE 对标${benchmarkSummary.filledCount > 0 ? ` (${benchmarkSummary.filledCount}点)` : ''}`,
                icon: Ruler
              },
              { id: 'provenance', label: '4. 数据溯源 & 复核导出', icon: Database }
            ] as Array<{ id: VerifyTab; label: string; icon: typeof ShieldCheck }>
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-full text-[13px] font-medium transition flex items-center gap-1.5 ${
                  active
                    ? 'bg-white text-black font-semibold'
                    : 'bg-white/[0.05] text-[#D1D5DB] hover:text-white border border-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* ==================== TAB 1: PHYSICS V&V SELF-TEST ==================== */}
          {tab === 'vv' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-white/[0.03] border border-white/12 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[15px] font-semibold text-white">
                    <CheckCircle2
                      className={`w-4 h-4 ${vvReport.allPassed ? 'text-emerald-400' : 'text-red-400'}`}
                    />
                    <span>
                      浏览器求解器已通过 {vvReport.passCount}/{vvReport.totalCount} 项经典声学解析解校验
                    </span>
                  </div>
                  <div className="text-xs text-[#9CA3AF] font-mono-num">
                    直接调用运行中的 acoustics.ts 核心求解函数 · 执行时间 {vvReport.runAt}（{vvReport.elapsedMs} ms）
                  </div>
                </div>
                <button
                  onClick={() => {
                    setVvNonce((n) => n + 1);
                    onNotify(`已实时重新运行 ${vvReport.totalCount} 项声学物理定理自检`);
                  }}
                  style={{ backgroundColor: accent }}
                  className="px-4 py-2 rounded-full text-black text-[13px] font-semibold flex items-center gap-1.5 hover:brightness-110"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  现场重跑验证
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/12 bg-[#0B0E13]">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-white/[0.04] text-[#9CA3AF] border-b border-white/10">
                      <th className="py-3 px-3.5 font-semibold">校验项目与物理定律</th>
                      <th className="py-3 px-3.5 font-semibold">解析公式 / 测试条件</th>
                      <th className="py-3 px-3.5 font-semibold text-right">理论解析值</th>
                      <th className="py-3 px-3.5 font-semibold text-right">求解器实算</th>
                      <th className="py-3 px-3.5 font-semibold text-right">绝对误差</th>
                      <th className="py-3 px-3.5 font-semibold text-center">判定</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {vvReport.checks.map((ck) => (
                      <tr key={ck.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-3.5">
                          <div className="font-semibold text-white">{ck.name}</div>
                          <div className="text-xs text-[#9CA3AF] mt-0.5">{ck.law}</div>
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-mono-num text-xs text-[#D1D5DB]">{ck.formula}</div>
                          <div className="text-[11px] text-[#6B7280] mt-0.5">{ck.setup}</div>
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-num text-[#D1D5DB]">{ck.expectedDisplay}</td>
                        <td className="py-3 px-3.5 text-right font-mono-num font-bold text-white">{ck.actualDisplay}</td>
                        <td className="py-3 px-3.5 text-right font-mono-num">
                          <div className={`font-semibold ${ck.pass ? 'text-emerald-300' : 'text-red-400'}`}>
                            {ck.errorDisplay}
                          </div>
                          <div className="text-[11px] text-[#6B7280]">限值 {ck.toleranceDisplay}</div>
                        </td>
                        <td className="py-3 px-3.5 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full font-mono-num text-[11px] font-bold ${
                              ck.pass
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-red-500/18 text-red-400'
                            }`}
                          >
                            {ck.pass ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Current Room Eyring Hand-Calculation Walkthrough */}
              <div className="rounded-xl bg-[#0D1117] border border-white/12 p-3.5 space-y-2">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ClipboardCheck style={{ color: accent }} className="w-4 h-4" />
                  <span>当前空间艾润 (Eyring) 混响时间代入明细（客户可当场拿计算器手算核验）</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-num">
                  <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">空间容积 V</div>
                    <div className="text-white font-semibold mt-0.5">{vvReport.eyringWalkthrough.V} m³</div>
                  </div>
                  <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">总内表面积 S</div>
                    <div className="text-white font-semibold mt-0.5">{vvReport.eyringWalkthrough.S} m²</div>
                  </div>
                  <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">面积加权平均吸声 ᾱ (1kHz)</div>
                    <div className="text-white font-semibold mt-0.5">{vvReport.eyringWalkthrough.alphaBar1k}</div>
                  </div>
                  <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">计算结果 RT60 (1kHz)</div>
                    <div style={{ color: accent }} className="font-bold mt-0.5">
                      {vvReport.eyringWalkthrough.rt1k} s
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono-num text-[#D1D5DB] bg-black/60 px-3 py-2 rounded-lg border border-white/10 overflow-x-auto">
                  {vvReport.eyringWalkthrough.formulaText}
                </div>
                <div className="text-[11px] text-[#9CA3AF]">
                  各面参数：顶棚 {vvReport.eyringWalkthrough.sCeil} m² (α={vvReport.eyringWalkthrough.alphaCeil}) · 四周墙面{' '}
                  {vvReport.eyringWalkthrough.sWall} m² (α={vvReport.eyringWalkthrough.alphaWall}) · 地面{' '}
                  {vvReport.eyringWalkthrough.sFloor} m² (α={vvReport.eyringWalkthrough.alphaFloor}) · 空气吸收系数 m=0.002 m⁻¹
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 2: WHITE-BOX SINGLE-POINT CALCULATOR ==================== */}
          {tab === 'whitebox' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0D1117] border border-white/12 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white">
                    任意测点白盒声压拆解（与 3D 热力图共用同一求解内核，无黑盒估算）
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {pinnedCoord && (
                      <button
                        onClick={() => {
                          setProbeX(Number(pinnedCoord.x.toFixed(2)));
                          setCustomProbeY(null);
                          setProbeZ(Number(pinnedCoord.z.toFixed(2)));
                        }}
                        style={{ borderColor: `${accent}77`, color: accent, backgroundColor: `${accent}14` }}
                        className="px-2.5 py-1 rounded-full border text-[11px] font-medium"
                      >
                        读取3D钉选探针 ({pinnedCoord.x.toFixed(1)}, {pinnedCoord.z.toFixed(1)})
                      </button>
                    )}
                    {[
                      { label: '前排中轴', x: Number((-room.L * 0.25).toFixed(2)), z: 0 },
                      { label: '房间中心', x: 0, z: 0 },
                      { label: '后排中轴', x: Number((room.L * 0.35).toFixed(2)), z: 0 },
                      { label: '后排角落', x: Number((room.L * 0.35).toFixed(2)), z: Number((room.W * 0.38).toFixed(2)) }
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() => {
                          setProbeX(preset.x);
                          setCustomProbeY(null);
                          setProbeZ(preset.z);
                        }}
                        className="px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/15 text-[11px] text-[#D1D5DB]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#9CA3AF]">测点 X (前后 m)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={probeX}
                      onChange={(e) => setProbeX(parseFloat(e.target.value) || 0)}
                      className="w-full h-8 bg-black/70 border border-white/15 rounded-lg px-2.5 font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#9CA3AF]">测点 Y (高度 m)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={probeY}
                      onChange={(e) => setCustomProbeY(parseFloat(e.target.value) || 0)}
                      className="w-full h-8 bg-black/70 border border-white/15 rounded-lg px-2.5 font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#9CA3AF]">测点 Z (左右 m)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={probeZ}
                      onChange={(e) => setProbeZ(parseFloat(e.target.value) || 0)}
                      className="w-full h-8 bg-black/70 border border-white/15 rounded-lg px-2.5 font-mono-num text-white"
                    />
                  </label>
                  <div className="bg-black/50 rounded-lg px-2.5 py-1.5 border border-white/10">
                    <div className="text-[10px] text-[#9CA3AF]">直达声合成</div>
                    <div className="font-mono-num text-base font-bold text-white mt-0.5">
                      {breakdown.totalDirectSPL.toFixed(2)} dB
                    </div>
                  </div>
                  <div className="bg-black/50 rounded-lg px-2.5 py-1.5 border border-white/10">
                    <div className="text-[10px] text-[#9CA3AF]">反射+扩散净增益</div>
                    <div className="font-mono-num text-base font-bold text-[#38BDF8] mt-0.5">
                      {usePrecisionISM ? `+${breakdown.ismNetGainDb.toFixed(2)} dB` : '未开启'}
                    </div>
                  </div>
                  <div
                    style={{ borderColor: `${accent}55`, backgroundColor: `${accent}14` }}
                    className="rounded-lg px-2.5 py-1.5 border"
                  >
                    <div className="text-[10px] text-[#D1D5DB]">最终合成总声压 ({freq})</div>
                    <div style={{ color: accent }} className="font-mono-num text-base font-bold mt-0.5">
                      {breakdown.totalCombinedSPL.toFixed(2)} dB
                    </div>
                  </div>
                </div>

                {/* Secondary per-point acoustic field telemetry (Early / Diffuse / D/R / IEC MTF STI) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1 border-t border-white/8">
                  <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">早期有用声 (直达+≤50ms)</div>
                    <div className="font-mono-num text-sm font-semibold text-white mt-0.5">
                      {breakdown.totalEarlySPL.toFixed(2)} dB
                    </div>
                  </div>
                  <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">稳态扩散混响声压</div>
                    <div className="font-mono-num text-sm font-semibold text-[#38BDF8] mt-0.5">
                      {usePrecisionISM && breakdown.totalDiffuseSPL > 0
                        ? `${breakdown.totalDiffuseSPL.toFixed(2)} dB`
                        : '仅直达模式'}
                    </div>
                  </div>
                  <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">该点直达/混响比 (D/R)</div>
                    <div className="font-mono-num text-sm font-semibold text-white mt-0.5">
                      {breakdown.drRatioDb > 0 ? '+' : ''}
                      {breakdown.drRatioDb.toFixed(1)} dB
                    </div>
                  </div>
                  <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/8">
                    <div className="text-[10px] text-[#9CA3AF]">
                      IEC MTF 清晰度 (底噪 {breakdown.ambientNoiseDb} dBA)
                    </div>
                    <div
                      style={{
                        color: breakdown.sti >= 0.6 ? accent : breakdown.sti >= 0.45 ? '#F59E0B' : '#F87171'
                      }}
                      className="font-mono-num text-sm font-bold mt-0.5"
                    >
                      STI {breakdown.sti.toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* 7-Octave-Band IEC STI Spectrum at this exact point */}
                <div className="grid grid-cols-7 gap-1.5 pt-2 border-t border-white/8 text-center font-mono-num text-[10px]">
                  {OCTAVE_BANDS_7.map((b) => {
                    const val = breakdown.stiOctave7[b];
                    const lbl = b >= 1000 ? `${b / 1000}kHz` : `${b}Hz`;
                    return (
                      <div key={b} className="bg-black/40 rounded-lg py-1 px-1 border border-white/8">
                        <div className="text-[9px] text-[#9CA3AF]">{lbl}</div>
                        <div
                          style={{ color: val >= 0.6 ? accent : val >= 0.45 ? '#F59E0B' : '#F87171' }}
                          className="font-semibold mt-0.5"
                        >
                          {val.toFixed(2)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {breakdown.speakers.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#0B0E13] p-8 text-center text-xs text-[#9CA3AF]">
                  当前场景尚未放置扬声器，请先放置音箱后再进行逐箱声压拆解。
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#0B0E13]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-white/5 text-[#9CA3AF] border-b border-white/10">
                        <th className="py-2 px-2.5 font-semibold">音箱 / 指向源</th>
                        <th className="py-2 px-2.5 font-semibold text-right">距离 r</th>
                        <th className="py-2 px-2.5 font-semibold text-right">离轴 H / V</th>
                        <th className="py-2 px-2.5 font-semibold text-right">参考 L_ref</th>
                        <th className="py-2 px-2.5 font-semibold text-right">距离衰减</th>
                        <th className="py-2 px-2.5 font-semibold text-right">空气吸收</th>
                        <th className="py-2 px-2.5 font-semibold text-right">指向衰减</th>
                        <th className="py-2 px-2.5 font-semibold text-right">柱影遮挡</th>
                        <th className="py-2 px-2.5 font-semibold text-right">直达 SPL</th>
                        <th className="py-2 px-2.5 font-semibold text-right">含ISM合成</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 font-mono-num">
                      {breakdown.speakers.map((sp, idx) => {
                        const isExpanded = expandedSpeakerId === sp.speakerId;
                        return (
                          <tr
                            key={sp.speakerId}
                            onClick={() => setExpandedSpeakerId(isExpanded ? null : sp.speakerId)}
                            className="hover:bg-white/[0.03] cursor-pointer"
                            title="点击展开/收起 6 面镜像源反射明细"
                          >
                            <td className="py-2 px-2.5 font-sans">
                              <div className="font-semibold text-white">
                                #{idx + 1} {sp.modelName}
                              </div>
                              <div className="text-[10px] text-[#9CA3AF]">
                                {sp.polarMode === 'IMPORTED_HV'
                                  ? `实测双平面 H/V (${sp.polarFileName})`
                                  : sp.polarMode === 'IMPORTED_1D'
                                    ? `实测极坐标 (${sp.polarFileName})`
                                    : '标称覆盖角理论模型'}
                              </div>
                              {isExpanded && (
                                <div className="mt-2 pt-2 border-t border-white/10 space-y-1.5 font-mono-num text-[10px]">
                                  <div className="flex flex-wrap items-center gap-2 text-[#9CA3AF]">
                                    <span>
                                      指向性因数 <strong className="text-white">Q = {sp.directivityQ}</strong>
                                    </span>
                                    <span>·</span>
                                    <span>
                                      DSP 延时 <strong className="text-white">{sp.dspDelayMs.toFixed(1)} ms</strong> · 总到达{' '}
                                      <strong className="text-sky-300">{sp.arrivalMs.toFixed(1)} ms</strong>
                                    </span>
                                    <span>·</span>
                                    <span>
                                      稳态扩散混响贡献{' '}
                                      <strong className="text-[#38BDF8]">
                                        {sp.diffuseSPL > 0 ? `${sp.diffuseSPL.toFixed(1)} dB` : '--'}
                                      </strong>
                                    </span>
                                  </div>
                                  {sp.ismReflections.length > 0 && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                                      {sp.ismReflections.map((ref) => (
                                        <div key={ref.surface} className="bg-black/60 px-2 py-1 rounded border border-white/8">
                                          <div className="flex items-center justify-between gap-1">
                                            <span className="text-[#D1D5DB]">{ref.surface}</span>
                                            <span className={ref.isEarly ? 'text-emerald-400' : 'text-amber-400'}>
                                              +{ref.delayMs}ms ({ref.isEarly ? '早期' : '迟到'})
                                            </span>
                                          </div>
                                          <div className="text-[#9CA3AF] mt-0.5">
                                            {ref.distanceM}m · 离轴 {ref.angleHDeg}°/{ref.angleVDeg}° (-{ref.dirAttenDb}dB) · R=
                                            {ref.reflectivity} · <span className="text-[#38BDF8]">{ref.spl}dB</span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right text-white">{sp.distanceM.toFixed(2)}m</td>
                            <td className="py-2 px-2.5 text-right text-[#D1D5DB]">
                              {sp.angleHDeg}° / {sp.angleVDeg}°
                            </td>
                            <td className="py-2 px-2.5 text-right text-[#D1D5DB]">{sp.refSPL.toFixed(1)}</td>
                            <td className="py-2 px-2.5 text-right text-[#F59E0B]">-{sp.distanceAttenDb.toFixed(2)}</td>
                            <td className="py-2 px-2.5 text-right text-[#9CA3AF]">-{sp.airAbsAttenDb.toFixed(2)}</td>
                            <td className="py-2 px-2.5 text-right text-[#F59E0B]">-{sp.dirAttenDb.toFixed(2)}</td>
                            <td className="py-2 px-2.5 text-right text-[#9CA3AF]">
                              {sp.shadowAttenDb > 0 ? `-${sp.shadowAttenDb.toFixed(1)}` : '0.0'}
                            </td>
                            <td className="py-2 px-2.5 text-right font-semibold text-white">{sp.directSPL.toFixed(2)}</td>
                            <td style={{ color: accent }} className="py-2 px-2.5 text-right font-bold">
                              {sp.combinedSPL.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="text-[11px] text-[#9CA3AF] bg-[#0D1117] border border-white/10 rounded-xl px-3.5 py-2.5 leading-relaxed">
                <strong className="text-white">手算验证公式：</strong>
                单箱直达声压{' '}
                <code className="font-mono-num text-[#D1D5DB]">
                  L_d = L_ref - 20·log10(r) - {breakdown.airAbsCoeff}·r - D(θ_H, θ_V) - L_shadow
                </code>
                ；开启 ISM 精算时同步叠加 6 面指向性镜面反射（含发射角指向性 D 与 50ms 早/迟分界）及 Hopkins-Stryker 稳态扩散混响{' '}
                <code className="font-mono-num text-[#D1D5DB]">E_diff = (1-ᾱ)·E_ref·16π/(Q·R_eff)</code>
                ；清晰度按 IEC 60268-16 14 调制频率 Schroeder MTF 联立底噪 {breakdown.ambientNoiseDb} dBA 求解。点击任意音箱行可展开明细。
              </div>
            </div>
          )}

          {/* ==================== TAB 3: REAL MEASUREMENT / EASE BENCHMARK ==================== */}
          {tab === 'benchmark' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0D1117] border border-white/12 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 max-w-2xl">
                  <div className="text-xs font-bold text-white">
                    现场声级计实测 / AFMG EASE 5 复算逐点误差对标（只采信用户真实录入数据，绝不预填假数）
                  </div>
                  <div className="text-[11px] text-[#9CA3AF]">
                    在下方录入同一坐标处的声级计实测值或 EASE 5 计算值，系统实时计算平均绝对误差 (MAE) 与均方根误差 (RMSE)，并可附入 PDF 方案书。
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={handleLoadStandardProbes}
                    className="px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 text-xs text-white"
                  >
                    生成 5 个标准测点框架
                  </button>
                  <button
                    onClick={handleAddProbeRow}
                    style={{ borderColor: `${accent}77`, color: accent, backgroundColor: `${accent}14` }}
                    className="px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增测点
                  </button>
                  <label className="px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 text-xs text-[#D1D5DB] cursor-pointer flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" />
                    导入 CSV
                    <input type="file" accept=".csv,.txt" onChange={handleCsvImport} className="hidden" />
                  </label>
                  {benchmarkPoints.length > 0 && (
                    <button
                      onClick={() => downloadBenchmarkCsv(projectName, benchmarkSummary, freq, usePrecisionISM)}
                      className="px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      导出对标 CSV
                    </button>
                  )}
                </div>
              </div>

              {/* Error KPI Cards (Raw vs Gain-Offset Calibrated Spatial Fit) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#0B0E13] border border-white/12 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">有效对标点数</div>
                  <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                    {benchmarkSummary.filledCount} / {benchmarkSummary.totalPoints}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0B0E13] border border-white/12 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">原始绝对误差 (MAE)</div>
                  <div
                    style={{
                      color:
                        benchmarkSummary.maeDb === null
                          ? '#9CA3AF'
                          : benchmarkSummary.maeDb <= 1.5
                            ? accent
                            : benchmarkSummary.maeDb <= 3.0
                              ? '#F59E0B'
                              : '#F87171'
                    }}
                    className="font-mono-num text-lg font-bold mt-0.5"
                  >
                    {benchmarkSummary.maeDb !== null ? `±${benchmarkSummary.maeDb.toFixed(2)} dB` : '--'}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#6B7280] mt-0.5">
                    RMSE {benchmarkSummary.rmseDb !== null ? `${benchmarkSummary.rmseDb.toFixed(2)} dB` : '--'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0B0E13] border border-white/12 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">平均增益偏差 (Bias)</div>
                  <div className="font-mono-num text-lg font-bold text-[#38BDF8] mt-0.5">
                    {benchmarkSummary.biasDb !== null
                      ? `${benchmarkSummary.biasDb > 0 ? '+' : ''}${benchmarkSummary.biasDb.toFixed(2)} dB`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-[#6B7280] mt-0.5">功放/基准电平偏移</div>
                </div>
                <div
                  style={{
                    borderColor:
                      benchmarkSummary.calibratedMaeDb !== null && benchmarkSummary.calibratedMaeDb <= 1.5
                        ? `${accent}66`
                        : 'rgba(255,255,255,0.12)'
                  }}
                  className="rounded-xl bg-[#0B0E13] border p-3"
                >
                  <div className="text-[11px] text-[#D1D5DB]">去偏空间误差 (MAE)</div>
                  <div
                    style={{
                      color:
                        benchmarkSummary.calibratedMaeDb === null
                          ? '#9CA3AF'
                          : benchmarkSummary.calibratedMaeDb <= 1.5
                            ? accent
                            : benchmarkSummary.calibratedMaeDb <= 3.0
                              ? '#F59E0B'
                              : '#F87171'
                    }}
                    className="font-mono-num text-lg font-bold mt-0.5"
                  >
                    {benchmarkSummary.calibratedMaeDb !== null ? `±${benchmarkSummary.calibratedMaeDb.toFixed(2)} dB` : '--'}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#6B7280] mt-0.5">
                    RMSE{' '}
                    {benchmarkSummary.calibratedRmseDb !== null ? `${benchmarkSummary.calibratedRmseDb.toFixed(2)} dB` : '--'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0B0E13] border border-white/12 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">去偏最大偏差</div>
                  <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                    {benchmarkSummary.calibratedMaxAbsErrorDb !== null
                      ? `${benchmarkSummary.calibratedMaxAbsErrorDb.toFixed(2)} dB`
                      : '--'}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#6B7280] mt-0.5">
                    原始最大 {benchmarkSummary.maxAbsErrorDb !== null ? `${benchmarkSummary.maxAbsErrorDb.toFixed(2)} dB` : '--'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0B0E13] border border-white/12 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">±2 dB 空间命中率</div>
                  <div style={{ color: accent }} className="font-mono-num text-lg font-bold mt-0.5">
                    {benchmarkSummary.calibratedWithin2DbPct !== null ? `${benchmarkSummary.calibratedWithin2DbPct}%` : '--'}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#6B7280] mt-0.5">
                    原始命中 {benchmarkSummary.within2DbPct !== null ? `${benchmarkSummary.within2DbPct}%` : '--'}
                  </div>
                </div>
              </div>

              {/* RT60 Real Measurement Comparison Row */}
              <div className="rounded-xl bg-[#0B0E13] border border-white/12 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-white">1kHz 混响时间 (RT60) 实测对标：</span>
                  <span className="text-[#9CA3AF]">
                    AURA 艾润预测 <strong className="font-mono-num text-white">{metrics.rt60[1000].toFixed(2)} s</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#9CA3AF]">填入实测 / EASE RT60 (s)：</span>
                  <input
                    type="number"
                    step={0.01}
                    placeholder="如 0.72"
                    value={measuredRt60 ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      onMeasuredRt60Change(raw === '' ? null : parseFloat(raw));
                    }}
                    className="w-24 h-7 bg-black/70 border border-white/18 rounded-lg px-2 font-mono-num text-white text-xs"
                  />
                  {rtDiff !== null && (
                    <span
                      style={{ color: Math.abs(rtDiff) <= 0.15 ? accent : '#F59E0B' }}
                      className="font-mono-num font-bold"
                    >
                      偏差 {rtDiff > 0 ? `+${rtDiff}` : rtDiff} s
                    </span>
                  )}
                </div>
              </div>

              {/* Interactive Benchmark Table */}
              {benchmarkPoints.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/20 bg-[#0B0E13] p-8 text-center space-y-2">
                  <div className="text-sm font-semibold text-white">尚未录入实测或 EASE 5 对标点</div>
                  <p className="text-xs text-[#9CA3AF] max-w-lg mx-auto">
                    点击上方「生成 5 个标准测点框架」即可获取本房间前/中/后/左右标准坐标，拿着声级计现场测完或在 EASE 5 跑完后把数值填进来，即可生成具备说服力的误差对标报告。
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#0B0E13]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-white/5 text-[#9CA3AF] border-b border-white/10">
                        <th className="py-2 px-2.5 font-semibold">测点名称</th>
                        <th className="py-2 px-2 font-semibold">X (m)</th>
                        <th className="py-2 px-2 font-semibold">Y (m)</th>
                        <th className="py-2 px-2 font-semibold">Z (m)</th>
                        <th className="py-2 px-2 font-semibold">对标来源</th>
                        <th className="py-2 px-2.5 font-semibold text-right">AURA 预测</th>
                        <th className="py-2 px-2.5 font-semibold text-right">实测 / EASE 值 (dB)</th>
                        <th className="py-2 px-2.5 font-semibold text-right">原始 ΔdB</th>
                        <th className="py-2 px-2.5 font-semibold text-right">去偏空间 ΔdB</th>
                        <th className="py-2 px-2 text-center">删</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {benchmarkSummary.evaluations.map((pt) => (
                        <tr key={pt.id}>
                          <td className="py-1.5 px-2.5">
                            <input
                              type="text"
                              value={pt.label}
                              onChange={(e) => handleUpdatePoint(pt.id, { label: e.target.value })}
                              className="w-28 bg-black/60 border border-white/12 rounded px-2 py-1 text-white text-xs"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="number"
                              step={0.1}
                              value={pt.x}
                              onChange={(e) => handleUpdatePoint(pt.id, { x: parseFloat(e.target.value) || 0 })}
                              className="w-16 bg-black/60 border border-white/12 rounded px-1.5 py-1 font-mono-num text-white text-xs"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="number"
                              step={0.1}
                              value={pt.y}
                              onChange={(e) => handleUpdatePoint(pt.id, { y: parseFloat(e.target.value) || 0 })}
                              className="w-14 bg-black/60 border border-white/12 rounded px-1.5 py-1 font-mono-num text-white text-xs"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="number"
                              step={0.1}
                              value={pt.z}
                              onChange={(e) => handleUpdatePoint(pt.id, { z: parseFloat(e.target.value) || 0 })}
                              className="w-16 bg-black/60 border border-white/12 rounded px-1.5 py-1 font-mono-num text-white text-xs"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <select
                              value={pt.source}
                              onChange={(e) => handleUpdatePoint(pt.id, { source: e.target.value as BenchmarkSourceType })}
                              className="bg-black/60 border border-white/12 rounded px-1.5 py-1 text-[#D1D5DB] text-[11px]"
                            >
                              {Object.entries(BENCHMARK_SOURCE_LABELS).map(([k, v]) => (
                                <option key={k} value={k} className="bg-[#0B0D0F]">
                                  {v}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono-num font-bold text-white">
                            {pt.simulatedSPL.toFixed(1)} dB
                          </td>
                          <td className="py-1.5 px-2.5 text-right">
                            <input
                              type="number"
                              step={0.1}
                              placeholder="待填入"
                              value={pt.measuredSPL ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                handleUpdatePoint(pt.id, {
                                  measuredSPL: raw === '' ? null : parseFloat(raw)
                                });
                              }}
                              className="w-20 text-right bg-black/80 border border-white/25 focus:border-white rounded px-2 py-1 font-mono-num text-white text-xs"
                            />
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">
                            {pt.errorDb === null ? (
                              <span className="text-[#6B7280]">--</span>
                            ) : (
                              <span
                                style={{
                                  color:
                                    Math.abs(pt.errorDb) <= 1.5
                                      ? accent
                                      : Math.abs(pt.errorDb) <= 3.0
                                        ? '#F59E0B'
                                        : '#F87171'
                                }}
                              >
                                {pt.errorDb > 0 ? `+${pt.errorDb.toFixed(2)}` : pt.errorDb.toFixed(2)}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">
                            {pt.calibratedErrorDb === null ? (
                              <span className="text-[#6B7280]">--</span>
                            ) : (
                              <span
                                style={{
                                  color:
                                    Math.abs(pt.calibratedErrorDb) <= 1.5
                                      ? accent
                                      : Math.abs(pt.calibratedErrorDb) <= 3.0
                                        ? '#F59E0B'
                                        : '#F87171'
                                }}
                              >
                                {pt.calibratedErrorDb > 0
                                  ? `+${pt.calibratedErrorDb.toFixed(2)}`
                                  : pt.calibratedErrorDb.toFixed(2)}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <button
                              onClick={() => handleDeletePoint(pt.id)}
                              className="p-1 rounded text-red-400 hover:bg-red-500/15"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 4: PROVENANCE, EASE EXPORT & BOUNDARY ==================== */}
          {tab === 'provenance' && (
            <div className="space-y-4">
              {/* Speaker Data Provenance */}
              <div className="rounded-xl bg-[#0D1117] border border-white/12 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <FileCheck2 style={{ color: accent }} className="w-4 h-4" />
                      <span>当前方案音箱指向性数据源溯源状态</span>
                    </div>
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                      系统严格区分「标称覆盖角理论模型」与「外部导入原厂极坐标实测文件（带 SHA-256 指纹）」，绝不伪造实测认证。
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      onClose();
                      onOpenOemCatalog();
                    }}
                    style={{ borderColor: `${accent}77`, color: accent, backgroundColor: `${accent}14` }}
                    className="px-3 py-1.5 rounded-full border text-xs font-medium hover:brightness-110"
                  >
                    前往产品库导入真实极坐标
                  </button>
                </div>

                {usedModels.length === 0 ? (
                  <div className="text-xs text-[#9CA3AF] py-3">当前场景尚未配置音箱。</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {usedModels.map((m) => {
                      const imported = hasUsableMeasuredPolar(m.polarData);
                      return (
                        <div
                          key={m.id}
                          className="rounded-xl bg-black/50 border border-white/10 p-3 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {m.name} <span className="font-mono-num text-[11px] text-[#9CA3AF]">({m.sku})</span>
                            </span>
                            {imported ? (
                              <span
                                style={{ backgroundColor: `${accent}20`, color: accent, borderColor: `${accent}55` }}
                                className="px-2 py-0.5 rounded-full border text-[10px] font-semibold"
                              >
                                已导入外部极坐标
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35 text-[10px] font-medium">
                                标称覆盖角理论模型
                              </span>
                            )}
                          </div>
                          {imported && m.polarData ? (
                            <div className="font-mono-num text-[11px] text-[#D1D5DB] space-y-0.5">
                              <div>
                                文件：{m.polarData.fileName}（{m.polarData.sourceFormat} ·{' '}
                                {m.polarData.verticalAngles?.length ? 'H/V 双平面' : '单平面'} · {m.polarData.angles.length} 点）
                              </div>
                              {m.polarData.sha256 && (
                                <div className="text-[10px] text-[#9CA3AF] truncate">
                                  SHA-256：{m.polarData.sha256}
                                </div>
                              )}
                              {m.polarData.sourceNote && (
                                <div className="text-[10px] text-[#9CA3AF]">备注：{m.polarData.sourceNote}</div>
                              )}
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#9CA3AF]">
                              当前依据规格书标称参数（灵敏度 {m.sensitivity}dB · 覆盖角 {m.covH}°×{m.covV}°）做解析衰减估算；导入厂家实测 CSV/CLF 文本后将自动切换为实测插值。
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Export to EASE 5 / Odeon Cross-Check Package */}
              <div className="rounded-xl bg-[#0D1117] border border-white/12 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl">
                  <div className="text-xs font-bold text-white">
                    导出第三方 EASE 5 / Odeon 独立交叉复核数据包
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
                    导出当前完整的房间三维尺寸、各面吸声系数、每只音箱精确坐标/俯仰偏航角/增益，以及 5 个参考测点的 AURA 预测声压。客户或第三方声学工程师可在正版 EASE 5 中按完全一致的参数独立建模复算。
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      downloadEaseCrossCheckPackage({
                        projectName,
                        room,
                        materials,
                        speakers,
                        catalog,
                        freq,
                        targetSPL,
                        usePrecisionISM,
                        coherentPhase,
                        metrics,
                        format: 'txt'
                      });
                      onNotify('已导出可读版 EASE 交叉复核工程参数单 (.txt)');
                    }}
                    style={{ backgroundColor: accent }}
                    className="px-3.5 py-2 rounded-full text-black text-xs font-semibold flex items-center gap-1.5 hover:brightness-110"
                  >
                    <Download className="w-3.5 h-3.5" />
                    导出复核参数单 (.txt)
                  </button>
                  <button
                    onClick={() => {
                      downloadEaseCrossCheckPackage({
                        projectName,
                        room,
                        materials,
                        speakers,
                        catalog,
                        freq,
                        targetSPL,
                        usePrecisionISM,
                        coherentPhase,
                        metrics,
                        format: 'json'
                      });
                      onNotify('已导出结构化交叉复核数据包 (.json)');
                    }}
                    className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/18 text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    导出结构化 JSON
                  </button>
                </div>
              </div>

              {/* Algorithm Transparency & Engineering Boundary Table */}
              <div className="rounded-xl bg-[#0B0E13] border border-white/12 overflow-hidden">
                <div className="px-4 py-2.5 bg-white/5 border-b border-white/10 flex items-center gap-2 text-xs font-bold text-white">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  <span>物理引擎算法透明清单与明确能力边界（主动向客户披露）</span>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-[#9CA3AF] border-b border-white/10 bg-black/40">
                      <th className="py-2 px-3 font-semibold">计算模块</th>
                      <th className="py-2 px-3 font-semibold">采用物理模型 / 公式</th>
                      <th className="py-2 px-3 font-semibold">适用价值</th>
                      <th className="py-2 px-3 font-semibold">明确边界（不做过度承诺）</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {ALGORITHM_TRANSPARENCY_ITEMS.map((item) => (
                      <tr key={item.module}>
                        <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">{item.module}</td>
                        <td className="py-2.5 px-3 font-mono-num text-[11px] text-[#D1D5DB]">{item.formula}</td>
                        <td className="py-2.5 px-3 text-[#9CA3AF]">{item.scope}</td>
                        <td className="py-2.5 px-3 text-amber-200/90">{item.limitation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
    </ModalShell>
  );
}
