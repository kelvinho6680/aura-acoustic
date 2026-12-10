import { evaluateLayout } from './acoustics';
import { hasUsableMeasuredPolar } from './polarParser';
import type {
  AcousticMetrics,
  FreqBand,
  GbComplianceReport,
  GbStandardId,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SpeakerModel
} from '../types/acoustic';

export interface GbStandardSpec {
  id: GbStandardId;
  code: string;
  name: string;
  shortName: string;
  desc: string;
  minMaxSPL: number;       // 最大声压级要求 (dB)
  maxUni1k: number;        // 1kHz 声场不均匀度上限 (±dB)
  maxUni4k: number;        // 4kHz 声场不均匀度上限 (±dB)
  minSTI: number;          // 语言清晰度 STI 下限 (IEC 60268-16)
  rtMultiplier: number;    // 推荐 RT60 中心基准系数
}

export const GB_STANDARDS: GbStandardSpec[] = [
  {
    id: 'meeting_1',
    code: 'GB/T 28049-2011',
    name: '会议类扩声 · 国家一级标准',
    shortName: '会议一级',
    desc: '政企报告厅、重要会议室高清晰度扩声验收标准',
    minMaxSPL: 98,
    maxUni1k: 3.0,
    maxUni4k: 4.0,
    minSTI: 0.65,
    rtMultiplier: 1.0
  },
  {
    id: 'meeting_2',
    code: 'GB/T 28049-2011',
    name: '会议类扩声 · 国家二级标准',
    shortName: '会议二级',
    desc: '常规会议室、阶梯教室、企业培训室标准',
    minMaxSPL: 94,
    maxUni1k: 4.0,
    maxUni4k: 5.0,
    minSTI: 0.55,
    rtMultiplier: 1.05
  },
  {
    id: 'multi_1',
    code: 'GB/T 28049-2011',
    name: '多功能厅扩声 · 国家一级标准',
    shortName: '多功能一级',
    desc: '兼顾会议演讲与文艺活动的大型报告厅/多功能厅',
    minMaxSPL: 103,
    maxUni1k: 3.0,
    maxUni4k: 4.0,
    minSTI: 0.60,
    rtMultiplier: 1.1
  },
  {
    id: 'show_1',
    code: 'GB/T 28049-2011',
    name: '文艺演出/宴会厅 · 国家一级标准',
    shortName: '演出一级',
    desc: '酒店宴会厅、小型剧场、礼堂高声压扩声标准',
    minMaxSPL: 106,
    maxUni1k: 3.0,
    maxUni4k: 4.0,
    minSTI: 0.55,
    rtMultiplier: 1.2
  }
];

/**
 * Evaluates current 3D acoustic simulation against GB/T 28049-2011 & IEC 60268-16.
 */
export function evaluateGbCompliance(
  standardId: GbStandardId,
  room: RoomConfig,
  speakers: PlacedSpeaker[],
  catalog: SpeakerModel[],
  metrics: AcousticMetrics,
  targetSPL: number,
  usePrecisionISM: boolean,
  materials?: MaterialSelection,
  currentFreq?: FreqBand,
  coherentPhase = false
): GbComplianceReport {
  const spec = GB_STANDARDS.find((s) => s.id === standardId) || GB_STANDARDS[0];
  const V = Math.max(50, room.L * room.W * room.H);

  // Volume-dependent recommended RT60 envelope (GB/T 28049 & GB 50356 curve approximation)
  const rtIdealCenter = (0.38 + 0.16 * Math.log10(V / 100)) * spec.rtMultiplier;
  const rtMin = Number(Math.max(0.35, rtIdealCenter * 0.72).toFixed(2));
  const rtMax = Number(Math.min(1.55, rtIdealCenter * 1.38).toFixed(2));

  // Reuse already-simulated grid metrics when currentFreq matches 1kHz or 4kHz to avoid redundant 96x64 passes
  const eval1k =
    currentFreq === '1000'
      ? { avg: metrics.avgSPL, uniformity: metrics.uniformity }
      : evaluateLayout(room, speakers, catalog, '1000', targetSPL, usePrecisionISM, materials, false, undefined, coherentPhase);
  const eval4k =
    currentFreq === '4000'
      ? { avg: metrics.avgSPL, uniformity: metrics.uniformity }
      : evaluateLayout(room, speakers, catalog, '4000', targetSPL, usePrecisionISM, materials, false, undefined, coherentPhase);

  // Estimate achievable Max SPL at audience plane (accounting for +16dB peak headroom above nominal program level)
  const headroomBoost = speakers.length > 0 ? 16 : 0;
  const maxAchievableSPL = speakers.length > 0 ? eval1k.avg + headroomBoost : 0;

  const rt1k = metrics.rt60[1000];
  const uni1k = speakers.length > 0 ? eval1k.uniformity : 99;
  const uni4k = speakers.length > 0 ? eval4k.uniformity : 99;
  const sti = metrics.sti;

  const checks: GbComplianceReport['checks'] = [
    {
      id: 'max_spl',
      name: '最大声压级 (Max SPL)',
      clause: `${spec.code} 第4.1条`,
      measured: speakers.length > 0 ? `${maxAchievableSPL.toFixed(1)} dB` : '--',
      limit: `≥ ${spec.minMaxSPL} dB`,
      pass: speakers.length > 0 && maxAchievableSPL >= spec.minMaxSPL
    },
    {
      id: 'uni_1k',
      name: '声场不均匀度 (1kHz)',
      clause: `${spec.code} 第4.3条`,
      measured: speakers.length > 0 ? `±${uni1k.toFixed(1)} dB` : '--',
      limit: `≤ ±${spec.maxUni1k.toFixed(1)} dB`,
      pass: speakers.length > 0 && uni1k <= spec.maxUni1k
    },
    {
      id: 'uni_4k',
      name: '声场不均匀度 (4kHz)',
      clause: `${spec.code} 第4.3条`,
      measured: speakers.length > 0 ? `±${uni4k.toFixed(1)} dB` : '--',
      limit: `≤ ±${spec.maxUni4k.toFixed(1)} dB`,
      pass: speakers.length > 0 && uni4k <= spec.maxUni4k
    },
    {
      id: 'rt60',
      name: '中频混响时间 (1kHz RT60)',
      clause: `按容积 ${Math.round(V)}m³ 查表`,
      measured: `${rt1k.toFixed(2)} s`,
      limit: `${rtMin} – ${rtMax} s`,
      pass: rt1k >= rtMin && rt1k <= rtMax
    },
    {
      id: 'sti',
      name: '语言传输指数 (STI)',
      clause: 'IEC 60268-16',
      measured: speakers.length > 0 ? sti.toFixed(2) : '--',
      limit: `≥ ${spec.minSTI.toFixed(2)}`,
      pass: speakers.length > 0 && sti >= spec.minSTI
    }
  ];

  const passCount = checks.filter((c) => c.pass).length;
  const usedModelIds = Array.from(new Set(speakers.map((s) => s.modelId))).sort();
  const verifiedModelsCount = catalog.filter(
    (m) => hasUsableMeasuredPolar(m.polarData) && usedModelIds.includes(m.id)
  ).length;
  const usedModelCount = usedModelIds.length;

  // Deterministic report authenticity fingerprint (FNV-1a 32-bit hex)
  const rawSeed = JSON.stringify({
    std: standardId,
    room: [room.L, room.W, room.H, room.He, room.pillars, room.ambientNoiseDb ?? 42, room.seatingRakeDeg ?? 0],
    mat: materials ? [materials.ceiling, materials.wall, materials.floor] : null,
    sp: speakers.map((s) => [s.modelId, s.x, s.y, s.z, s.pan, s.tilt, s.gain, s.delayMs ?? 0]),
    models: usedModelIds.map((id) => {
      const m = catalog.find((c) => c.id === id);
      if (!m) return [id, null];
      const polarKey = hasUsableMeasuredPolar(m.polarData)
        ? m.polarData.sha256?.slice(0, 12) || `${m.polarData.fileName}:${m.polarData.angles.length}`
        : 'analytic';
      return [m.id, m.maxSPL, m.covH, m.covV, polarKey];
    }),
    ism: usePrecisionISM,
    coh: coherentPhase,
    max: maxAchievableSPL.toFixed(1),
    rt: rt1k.toFixed(2),
    uni: uni1k.toFixed(1),
    uni4: uni4k.toFixed(1),
    sti: sti.toFixed(2)
  });
  let hash = 2166136261;
  for (let i = 0; i < rawSeed.length; i++) {
    hash ^= rawSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const verifyCode = `AU-${standardId.toUpperCase()}-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;

  return {
    standardId,
    standardCode: spec.code,
    standardName: spec.name,
    shortName: spec.shortName,
    passCount,
    totalCount: checks.length,
    allPassed: passCount === checks.length,
    checks,
    verifyCode,
    engineMode: usePrecisionISM ? 'ISM_HYBRID' : 'DIRECT_FAST',
    measuredDataCoverage: usedModelCount > 0 ? `${verifiedModelsCount}/${usedModelCount}` : '0/0',
    allModelsMeasured: usedModelCount > 0 && verifiedModelsCount === usedModelCount
  };
}
