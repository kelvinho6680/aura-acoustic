import { MATERIAL_CATALOG } from '../data/catalog';
import type {
  AcousticMetrics,
  BenchmarkPoint,
  BenchmarkSourceType,
  FreqBand,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SpeakerModel
} from '../types/acoustic';
import { computePointSPL, computeRT60, getPillarCoords } from './acoustics';
import { hasUsableMeasuredPolar } from './polarParser';

export interface PhysicsVerificationCheck {
  id: string;
  name: string;
  law: string;
  setup: string;
  formula: string;
  expectedDisplay: string;
  actualDisplay: string;
  errorDisplay: string;
  toleranceDisplay: string;
  pass: boolean;
}

export interface PhysicsVerificationReport {
  runAt: string;
  elapsedMs: number;
  passCount: number;
  totalCount: number;
  allPassed: boolean;
  checks: PhysicsVerificationCheck[];
  eyringWalkthrough: {
    V: number;
    S: number;
    sFloor: number;
    sCeil: number;
    sWall: number;
    alphaCeil: number;
    alphaWall: number;
    alphaFloor: number;
    alphaBar1k: number;
    rt1k: number;
    formulaText: string;
  };
}

/**
 * Executes 6 live analytical Verification & Validation (V&V) checks directly against
 * the active acoustics.ts solver kernel so engineers & clients can verify physical correctness on the spot.
 */
export function runPhysicsVerificationSuite(
  room: RoomConfig,
  materials: MaterialSelection
): PhysicsVerificationReport {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const refModel: SpeakerModel = {
    id: 'vv-ref',
    sku: 'VV-REF',
    name: '标准参考点声源',
    type: 'point',
    sensitivity: 96,
    maxSPL: 126,
    nominalPower: 20, // 96 + 20 = 116 -> refSPL = 100 dB @ 1m
    rmsWatts: 100,
    impedance: '8Ω',
    covH: 90,
    covV: 60,
    listPrice: 0,
    costPrice: 0,
    desc: 'V&V 基准参考模型'
  };

  const singleSp: PlacedSpeaker = {
    id: 'vv-sp-1',
    modelId: refModel.id,
    x: 0,
    y: 2,
    z: 0,
    pan: 0,
    tilt: 0,
    gain: 0
  };

  // 1. Inverse-square law: 1m vs 4m on-axis @ 1kHz (airAbs = 0.005 dB/m)
  const spl1m = computePointSPL(1, 2, 0, [singleSp], [refModel], '1000', []);
  const spl4m = computePointSPL(4, 2, 0, [singleSp], [refModel], '1000', []);
  const actualDeltaDist = spl4m - spl1m;
  const expectedDeltaDist = -20 * Math.log10(4) - 0.005 * (4 - 1); // -12.0562 dB
  const errDist = Math.abs(actualDeltaDist - expectedDeltaDist);

  // 2. Dual incoherent equal-source energy summation: +3.010 dB
  const dualSp: PlacedSpeaker[] = [
    { ...singleSp, id: 'vv-a', x: 0, y: 2, z: -2, pan: 0, tilt: 0 },
    { ...singleSp, id: 'vv-b', x: 0, y: 2, z: 2, pan: 0, tilt: 0 }
  ];
  const splSingleAtMid = computePointSPL(4, 2, 0, [dualSp[0]], [refModel], '1000', []);
  const splDualAtMid = computePointSPL(4, 2, 0, dualSp, [refModel], '1000', []);
  const actualSumGain = splDualAtMid - splSingleAtMid;
  const expectedSumGain = 10 * Math.log10(2); // +3.0103 dB
  const errSum = Math.abs(actualSumGain - expectedSumGain);

  // 3. Nominal -6 dB coverage angle boundary check (covH = 90° -> halfH = 45° @ 1kHz)
  const rTest = 4;
  const splAxis = computePointSPL(rTest, 2, 0, [singleSp], [refModel], '1000', []);
  const rad45 = (45 * Math.PI) / 180;
  const splEdge45 = computePointSPL(
    rTest * Math.cos(rad45),
    2,
    rTest * Math.sin(rad45),
    [singleSp],
    [refModel],
    '1000',
    []
  );
  const actualOffAxisDrop = splEdge45 - splAxis;
  const expectedOffAxisDrop = -6.0;
  const errEdge = Math.abs(actualOffAxisDrop - expectedOffAxisDrop);

  // 4. Independent Eyring RT60 verification for the active room
  const { L, W, H } = room;
  const V = L * W * H;
  const sFloor = L * W;
  const sCeil = L * W;
  const sWall = 2 * (L + W) * H;
  const S = sFloor + sCeil + sWall;
  const mCeil = MATERIAL_CATALOG.ceiling.find((m) => m.id === materials.ceiling) || MATERIAL_CATALOG.ceiling[0];
  const mWall = MATERIAL_CATALOG.wall.find((m) => m.id === materials.wall) || MATERIAL_CATALOG.wall[0];
  const mFloor = MATERIAL_CATALOG.floor.find((m) => m.id === materials.floor) || MATERIAL_CATALOG.floor[0];
  const alphaBar1k = (sCeil * mCeil.alpha[1000] + sWall * mWall.alpha[1000] + sFloor * mFloor.alpha[1000]) / S;
  const expectedRt1k = Math.max(
    0.18,
    Math.min(4.5, (0.161 * V) / (-S * Math.log(Math.max(0.02, 1 - alphaBar1k)) + 4 * 0.002 * V))
  );
  const solverRt = computeRT60(room, materials);
  const errRt = Math.abs(solverRt.rt[1000] - expectedRt1k);

  // 5. 1st-order ISM boundary reflection energy monotonicity: Hard room > Soft room > Direct only
  const testRoom: RoomConfig = { L: 16, W: 10, H: 4, He: 1.2, ceilingType: 'flat', pillars: false };
  const roomSp: PlacedSpeaker = { ...singleSp, x: -6, y: 3.2, z: 0, pan: 0, tilt: -10 };
  const softMat: MaterialSelection = { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' };
  const hardMat: MaterialSelection = { ceiling: 'gypsum', wall: 'glass', floor: 'marble' };
  const splDirect = computePointSPL(2, 1.2, 0, [roomSp], [refModel], '1000', []);
  const splSoftISM = computePointSPL(2, 1.2, 0, [roomSp], [refModel], '1000', [], { room: testRoom, materials: softMat });
  const splHardISM = computePointSPL(2, 1.2, 0, [roomSp], [refModel], '1000', [], { room: testRoom, materials: hardMat });
  const ismMonotonic = splHardISM > splSoftISM && splSoftISM > splDirect && splHardISM - splDirect < 6.0;

  // 6. High-frequency air absorption check at 15m on-axis (250Hz: 0.001 dB/m vs 4kHz: 0.028 dB/m)
  const spl15_250 = computePointSPL(15, 2, 0, [singleSp], [refModel], '250', []);
  const spl15_4k = computePointSPL(15, 2, 0, [singleSp], [refModel], '4000', []);
  const actualAirDiff = spl15_250 - spl15_4k;
  const expectedAirDiff = (0.028 - 0.001) * 15; // 0.405 dB
  const errAir = Math.abs(actualAirDiff - expectedAirDiff);

  const checks: PhysicsVerificationCheck[] = [
    {
      id: 'inv-square',
      name: '自由场反平方衰减定律',
      law: '球面波扩散 -20·log10(r) + 空气吸收',
      setup: '参考点声源轴向 1.0 m 与 4.0 m 处 @ 1kHz',
      formula: 'ΔL = -20·log10(4/1) - 0.005×(4-1)',
      expectedDisplay: `${expectedDeltaDist.toFixed(3)} dB`,
      actualDisplay: `${actualDeltaDist.toFixed(3)} dB`,
      errorDisplay: `${errDist.toFixed(4)} dB`,
      toleranceDisplay: '≤ 0.01 dB',
      pass: errDist <= 0.01
    },
    {
      id: 'energy-sum',
      name: '双等声源非相干能量叠加',
      law: '功率相加 L_total = 10·log10(10^(L1/10) + 10^(L2/10))',
      setup: '2 只相同声源在等距对称点叠加 @ 1kHz',
      formula: 'ΔL = +10·log10(2) = +3.010 dB',
      expectedDisplay: `+${expectedSumGain.toFixed(3)} dB`,
      actualDisplay: `+${actualSumGain.toFixed(3)} dB`,
      errorDisplay: `${errSum.toFixed(4)} dB`,
      toleranceDisplay: '≤ 0.01 dB',
      pass: errSum <= 0.01
    },
    {
      id: 'coverage-6db',
      name: '标称指向性 -6 dB 覆盖角边界',
      law: '标称水平覆盖角 H=90° 时，±45° 离轴衰减 = -6.0 dB',
      setup: '距声源 4.0 m 处，0° 轴向与 45° 离轴对比 @ 1kHz',
      formula: 'ΔL(H/2) = -6.0 × (45°/45°)^1.85',
      expectedDisplay: `${expectedOffAxisDrop.toFixed(2)} dB`,
      actualDisplay: `${actualOffAxisDrop.toFixed(2)} dB`,
      errorDisplay: `${errEdge.toFixed(4)} dB`,
      toleranceDisplay: '≤ 0.05 dB',
      pass: errEdge <= 0.05
    },
    {
      id: 'eyring-rt60',
      name: '艾润 (Eyring) 混响公式解析校核',
      law: 'RT60 = 0.161·V / (-S·ln(1-ᾱ) + 4mV)',
      setup: `当前房间 ${L}×${W}×${H}m (V=${Math.round(V)}m³, S=${Math.round(S)}m², ᾱ=${alphaBar1k.toFixed(3)})`,
      formula: `0.161×${V.toFixed(1)} / (-${S.toFixed(1)}×ln(1-${alphaBar1k.toFixed(3)}) + ${(4 * 0.002 * V).toFixed(2)})`,
      expectedDisplay: `${expectedRt1k.toFixed(4)} s`,
      actualDisplay: `${solverRt.rt[1000].toFixed(4)} s`,
      errorDisplay: `${errRt.toFixed(5)} s`,
      toleranceDisplay: '≤ 0.001 s',
      pass: errRt <= 0.001
    },
    {
      id: 'ism-monotonic',
      name: '一阶镜像源 (ISM) 反射物理单调性',
      law: '硬质反射面能量增量 > 吸声材质 > 纯直达声',
      setup: '16×10×4m 空间 8m 处：直达 vs 吸声 ISM vs 玻璃大理石 ISM',
      formula: 'L_hardISM > L_softISM > L_direct',
      expectedDisplay: '严格递增且增幅 < 6 dB',
      actualDisplay: `${splDirect.toFixed(1)} → ${splSoftISM.toFixed(1)} → ${splHardISM.toFixed(1)} dB`,
      errorDisplay: `硬质 +${(splHardISM - splDirect).toFixed(2)} dB`,
      toleranceDisplay: '单调且守恒',
      pass: ismMonotonic
    },
    {
      id: 'air-absorption',
      name: '高频空气吸收物理衰减差',
      law: '远场 4kHz 空气吸收显著高于 250Hz',
      setup: '轴向 15.0 m 处对比 250Hz 与 4kHz 衰减差',
      formula: 'ΔL_air = (0.028 - 0.001) × 15 m',
      expectedDisplay: `${expectedAirDiff.toFixed(3)} dB`,
      actualDisplay: `${actualAirDiff.toFixed(3)} dB`,
      errorDisplay: `${errAir.toFixed(4)} dB`,
      toleranceDisplay: '≤ 0.01 dB',
      pass: errAir <= 0.01
    }
  ];

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const passCount = checks.filter((c) => c.pass).length;

  return {
    runAt: new Date().toLocaleTimeString('zh-CN'),
    elapsedMs: Number(Math.max(0.1, t1 - t0).toFixed(2)),
    passCount,
    totalCount: checks.length,
    allPassed: passCount === checks.length,
    checks,
    eyringWalkthrough: {
      V: Number(V.toFixed(1)),
      S: Number(S.toFixed(1)),
      sFloor: Number(sFloor.toFixed(1)),
      sCeil: Number(sCeil.toFixed(1)),
      sWall: Number(sWall.toFixed(1)),
      alphaCeil: mCeil.alpha[1000],
      alphaWall: mWall.alpha[1000],
      alphaFloor: mFloor.alpha[1000],
      alphaBar1k: Number(alphaBar1k.toFixed(4)),
      rt1k: Number(solverRt.rt[1000].toFixed(3)),
      formulaText: `RT60(1kHz) = 0.161 × ${V.toFixed(1)} / [ -${S.toFixed(1)} × ln(1 - ${alphaBar1k.toFixed(4)}) + 4 × 0.002 × ${V.toFixed(1)} ] = ${solverRt.rt[1000].toFixed(3)} s`
    }
  };
}

export const BENCHMARK_SOURCE_LABELS: Record<BenchmarkSourceType, string> = {
  spl_meter: '现场声级计实测',
  ease5: 'AFMG EASE 5 复算',
  odeon: 'Odeon / Soundvision',
  cma_report: 'CMA/CNAS 验收报告'
};

export function buildStandardProbeGrid(room: RoomConfig): BenchmarkPoint[] {
  const { L, W, He } = room;
  const y = Number(He.toFixed(2));
  return [
    { id: 'bp-front', label: 'P1 前排中轴', x: Number((-L * 0.25).toFixed(2)), y, z: 0, measuredSPL: null, source: 'spl_meter' },
    { id: 'bp-mid', label: 'P2 听众区中心', x: 0, y, z: 0, measuredSPL: null, source: 'spl_meter' },
    { id: 'bp-rear', label: 'P3 后排中轴', x: Number((L * 0.34).toFixed(2)), y, z: 0, measuredSPL: null, source: 'spl_meter' },
    { id: 'bp-left', label: 'P4 中后排左侧', x: Number((L * 0.16).toFixed(2)), y, z: Number((-W * 0.34).toFixed(2)), measuredSPL: null, source: 'spl_meter' },
    { id: 'bp-right', label: 'P5 中后排右侧', x: Number((L * 0.16).toFixed(2)), y, z: Number((W * 0.34).toFixed(2)), measuredSPL: null, source: 'spl_meter' }
  ];
}

export interface BenchmarkPointEvaluation extends BenchmarkPoint {
  simulatedSPL: number;
  errorDb: number | null; // simulated - measured
  absErrorDb: number | null;
}

export interface BenchmarkSummary {
  totalPoints: number;
  filledCount: number;
  maeDb: number | null;
  rmseDb: number | null;
  biasDb: number | null;
  maxAbsErrorDb: number | null;
  within2DbPct: number | null;
  within3DbPct: number | null;
  grade: 'EXCELLENT' | 'GOOD' | 'REVIEW' | 'EMPTY';
  evaluations: BenchmarkPointEvaluation[];
}

export function evaluateBenchmarkSuite(
  points: BenchmarkPoint[],
  room: RoomConfig,
  materials: MaterialSelection,
  speakers: PlacedSpeaker[],
  catalog: SpeakerModel[],
  freq: FreqBand,
  usePrecisionISM: boolean
): BenchmarkSummary {
  const pillars = getPillarCoords(room);
  const ismContext = usePrecisionISM ? { room, materials } : undefined;

  const evaluations: BenchmarkPointEvaluation[] = points.map((pt) => {
    const sim = Number(
      computePointSPL(pt.x, pt.y, pt.z, speakers, catalog, freq, pillars, ismContext).toFixed(2)
    );
    const hasMeas = pt.measuredSPL !== null && Number.isFinite(pt.measuredSPL);
    const err = hasMeas ? Number((sim - (pt.measuredSPL as number)).toFixed(2)) : null;
    return {
      ...pt,
      simulatedSPL: sim,
      errorDb: err,
      absErrorDb: err !== null ? Number(Math.abs(err).toFixed(2)) : null
    };
  });

  const valid = evaluations.filter((e) => e.errorDb !== null && e.absErrorDb !== null);
  if (valid.length === 0) {
    return {
      totalPoints: points.length,
      filledCount: 0,
      maeDb: null,
      rmseDb: null,
      biasDb: null,
      maxAbsErrorDb: null,
      within2DbPct: null,
      within3DbPct: null,
      grade: 'EMPTY',
      evaluations
    };
  }

  let sumAbs = 0;
  let sumSq = 0;
  let sumSigned = 0;
  let maxAbs = 0;
  let w2 = 0;
  let w3 = 0;

  for (const v of valid) {
    const e = v.errorDb as number;
    const ae = v.absErrorDb as number;
    sumAbs += ae;
    sumSq += e * e;
    sumSigned += e;
    if (ae > maxAbs) maxAbs = ae;
    if (ae <= 2.0) w2++;
    if (ae <= 3.0) w3++;
  }

  const n = valid.length;
  const maeDb = Number((sumAbs / n).toFixed(2));
  const rmseDb = Number(Math.sqrt(sumSq / n).toFixed(2));
  const biasDb = Number((sumSigned / n).toFixed(2));
  const maxAbsErrorDb = Number(maxAbs.toFixed(2));
  const within2DbPct = Number(((w2 / n) * 100).toFixed(0));
  const within3DbPct = Number(((w3 / n) * 100).toFixed(0));

  const grade: BenchmarkSummary['grade'] =
    maeDb <= 1.5 && maxAbsErrorDb <= 3.0
      ? 'EXCELLENT'
      : maeDb <= 3.0
        ? 'GOOD'
        : 'REVIEW';

  return {
    totalPoints: points.length,
    filledCount: n,
    maeDb,
    rmseDb,
    biasDb,
    maxAbsErrorDb,
    within2DbPct,
    within3DbPct,
    grade,
    evaluations
  };
}

export function parseBenchmarkCsv(rawText: string, defaultY: number): BenchmarkPoint[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const result: BenchmarkPoint[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(/[,\t;]+/).map((c) => c.trim());
    if (cols.length < 4) continue;
    // Skip header row
    if (i === 0 && Number.isNaN(parseFloat(cols[1]))) continue;

    const label = cols[0] || `P${result.length + 1}`;
    const x = parseFloat(cols[1]);
    const y = cols.length >= 5 ? parseFloat(cols[2]) : defaultY;
    const z = cols.length >= 5 ? parseFloat(cols[3]) : parseFloat(cols[2]);
    const splRaw = cols.length >= 5 ? cols[4] : cols[3];
    const measuredSPL = splRaw === '' || splRaw === '-' ? null : parseFloat(splRaw);
    const srcCol = (cols[5] || '').toLowerCase();
    const source: BenchmarkSourceType = srcCol.includes('ease')
      ? 'ease5'
      : srcCol.includes('odeon') || srcCol.includes('soundvision')
        ? 'odeon'
        : srcCol.includes('cma')
          ? 'cma_report'
          : 'spl_meter';

    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      result.push({
        id: `csv-${Date.now().toString(36)}-${i}`,
        label,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
        measuredSPL: measuredSPL !== null && Number.isFinite(measuredSPL) ? Number(measuredSPL.toFixed(1)) : null,
        source
      });
    }
  }
  return result;
}

export function downloadBenchmarkCsv(
  projectName: string,
  summary: BenchmarkSummary,
  freq: FreqBand,
  usePrecisionISM: boolean
): void {
  const lines = [
    `# AURA 声场仿真 vs 实测/第三方复核误差对标报表`,
    `# 项目: ${projectName} | 频段: ${freq} | 求解模式: ${usePrecisionISM ? 'ISM_6面一阶反射' : '直达声'} | 生成时间: ${new Date().toLocaleString('zh-CN')}`,
    `# 汇总: 有效点=${summary.filledCount}/${summary.totalPoints}, MAE=${summary.maeDb ?? '--'} dB, RMSE=${summary.rmseDb ?? '--'} dB, Bias=${summary.biasDb ?? '--'} dB, MaxErr=${summary.maxAbsErrorDb ?? '--'} dB`,
    '测点名称,X(m),Y(m),Z(m),基准来源,AURA仿真(dB),实测/复核值(dB),误差(dB),绝对误差(dB)'
  ];
  for (const e of summary.evaluations) {
    lines.push(
      `${e.label},${e.x},${e.y},${e.z},${BENCHMARK_SOURCE_LABELS[e.source]},${e.simulatedSPL},${e.measuredSPL ?? ''},${e.errorDb ?? ''},${e.absErrorDb ?? ''}`
    );
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName}_实测误差对标表.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a complete, transparent engineering cross-check package so a third-party acoustic engineer
 * can rebuild the exact room geometry, absorption alphas, speaker coordinates/aiming, and probe points
 * inside AFMG EASE 5 / Odeon / Soundvision for independent verification.
 */
export function downloadEaseCrossCheckPackage(params: {
  projectName: string;
  room: RoomConfig;
  materials: MaterialSelection;
  speakers: PlacedSpeaker[];
  catalog: SpeakerModel[];
  freq: FreqBand;
  targetSPL: number;
  usePrecisionISM: boolean;
  metrics: AcousticMetrics;
  format: 'txt' | 'json';
}): void {
  const { projectName, room, materials, speakers, catalog, freq, targetSPL, usePrecisionISM, metrics, format } = params;
  const mCeil = MATERIAL_CATALOG.ceiling.find((m) => m.id === materials.ceiling) || MATERIAL_CATALOG.ceiling[0];
  const mWall = MATERIAL_CATALOG.wall.find((m) => m.id === materials.wall) || MATERIAL_CATALOG.wall[0];
  const mFloor = MATERIAL_CATALOG.floor.find((m) => m.id === materials.floor) || MATERIAL_CATALOG.floor[0];
  const pillars = getPillarCoords(room);
  const ismContext = usePrecisionISM ? { room, materials } : undefined;
  const probes = buildStandardProbeGrid(room).map((p) => ({
    label: p.label,
    x: p.x,
    y: p.y,
    z: p.z,
    auraSPL_1kHz: Number(computePointSPL(p.x, p.y, p.z, speakers, catalog, '1000', pillars, ismContext).toFixed(2)),
    auraSPL_4kHz: Number(computePointSPL(p.x, p.y, p.z, speakers, catalog, '4000', pillars, ismContext).toFixed(2))
  }));

  const payload = {
    schema: 'AURA-ACOUSTIC-CROSSCHECK-V1',
    exportedAt: new Date().toISOString(),
    projectName,
    coordinateSystem: {
      origin: 'Room floor center (0, 0, 0)',
      xAxis: 'Length (-L/2 Front Stage -> +L/2 Rear)',
      yAxis: 'Height (0 Floor -> +H Ceiling)',
      zAxis: 'Width (-W/2 Left -> +W/2 Right)',
      aimingConvention: 'Pan=0 faces +X; Tilt=-90 faces straight down (-Y)'
    },
    solverConfig: {
      engineMode: usePrecisionISM ? 'DIRECT + 1ST_ORDER_ISM_6_SURFACES' : 'DIRECT_FREE_FIELD',
      activeFreqBand: freq,
      targetSPL_dB: targetSPL,
      phaseMode: 'Incoherent energy summation (no comb-filtering/phase)'
    },
    room: {
      length_m: room.L,
      width_m: room.W,
      height_m: room.H,
      earHeight_m: room.He,
      volume_m3: Number((room.L * room.W * room.H).toFixed(2)),
      pillars
    },
    materials: {
      ceiling: { id: mCeil.id, name: mCeil.name, alpha: mCeil.alpha },
      wall: { id: mWall.id, name: mWall.name, alpha: mWall.alpha },
      floor: { id: mFloor.id, name: mFloor.name, alpha: mFloor.alpha }
    },
    speakers: speakers.map((sp, idx) => {
      const m = catalog.find((c) => c.id === sp.modelId) || catalog[0];
      return {
        index: idx + 1,
        id: sp.id,
        sku: m?.sku || sp.modelId,
        modelName: m?.name || sp.modelId,
        position_m: { x: sp.x, y: sp.y, z: sp.z },
        aiming_deg: { pan: sp.pan, tilt: sp.tilt },
        inputGain_dB: sp.gain,
        nominalSpec: m
          ? {
              sensitivity_1W1m: m.sensitivity,
              maxSPL_1m: m.maxSPL,
              nominalPower_dB: m.nominalPower,
              rmsWatts: m.rmsWatts,
              covH_deg: m.covH,
              covV_deg: m.covV
            }
          : null,
        polarDataSource: hasUsableMeasuredPolar(m?.polarData)
          ? {
              type: 'IMPORTED_EXTERNAL_POLAR',
              format: m.polarData.sourceFormat,
              fileName: m.polarData.fileName,
              sha256: m.polarData.sha256 || null,
              hasVerticalPlane: Boolean(m.polarData.verticalAngles?.length)
            }
          : {
              type: 'NOMINAL_COVERAGE_ANALYTIC_MODEL'
            }
      };
    }),
    predictedSummary: {
      avgSPL_dB: Number(metrics.avgSPL.toFixed(2)),
      uniformity_dB: Number(metrics.uniformity.toFixed(2)),
      rt60_s: {
        '250Hz': Number(metrics.rt60[250].toFixed(3)),
        '1000Hz': Number(metrics.rt60[1000].toFixed(3)),
        '4000Hz': Number(metrics.rt60[4000].toFixed(3))
      },
      drRatio_dB: metrics.drRatioDb,
      sti_estimated: Number(metrics.sti.toFixed(3))
    },
    referenceProbePoints: probes
  };

  let content: string;
  let mime: string;
  let ext: string;

  if (format === 'json') {
    content = JSON.stringify(payload, null, 2);
    mime = 'application/json;charset=utf-8;';
    ext = 'json';
  } else {
    const spLines = payload.speakers
      .map(
        (s) =>
          `  #${s.index} [${s.sku}] ${s.modelName} | 坐标(${s.position_m.x}, ${s.position_m.y}, ${s.position_m.z})m | 指向 Pan=${s.aiming_deg.pan}° Tilt=${s.aiming_deg.tilt}° | Gain=${s.inputGain_dB}dB | 指向数据源=${s.polarDataSource.type === 'IMPORTED_EXTERNAL_POLAR' ? `${s.polarDataSource.fileName} (${s.polarDataSource.sha256?.slice(0, 12) || 'N/A'})` : '标称覆盖角理论模型'}`
      )
      .join('\n');

    const probeLines = probes
      .map((p) => `  ${p.label} (${p.x}, ${p.y}, ${p.z})m -> 1kHz: ${p.auraSPL_1kHz} dB | 4kHz: ${p.auraSPL_4kHz} dB`)
      .join('\n');

    content = [
      '========================================================================',
      `AURA 声学仿真 · 第三方软件 (EASE 5 / Odeon) 交叉复核工程数据包`,
      '========================================================================',
      `项目名称: ${projectName}`,
      `导出时间: ${new Date().toLocaleString('zh-CN')}`,
      `求解模式: ${usePrecisionISM ? '直达声 + 6面一阶镜像源反射 (ISM)' : '纯直达自由场'} | 叠加方式: 非相干能量叠加`,
      '',
      '[1. 房间几何与坐标系]',
      `  长(L)×宽(W)×高(H) = ${room.L}m × ${room.W}m × ${room.H}m (容积 V = ${payload.room.volume_m3} m³)`,
      `  听音面高度 He = ${room.He} m | 结构柱数量 = ${pillars.length}`,
      '  坐标系说明: 原点(0,0,0)位于地面几何中心；X向(-L/2舞台 -> +L/2后排)；Y向上；Z向(-W/2左 -> +W/2右)',
      '',
      '[2. 界面建声吸声系数 (250Hz / 1kHz / 4kHz)]',
      `  天花: ${mCeil.name} -> α = ${mCeil.alpha[250]} / ${mCeil.alpha[1000]} / ${mCeil.alpha[4000]}`,
      `  墙面: ${mWall.name} -> α = ${mWall.alpha[250]} / ${mWall.alpha[1000]} / ${mWall.alpha[4000]}`,
      `  地面: ${mFloor.name} -> α = ${mFloor.alpha[250]} / ${mFloor.alpha[1000]} / ${mFloor.alpha[4000]}`,
      '',
      `[3. 扬声器点位与指向清单 (共 ${speakers.length} 只)]`,
      spLines || '  (未放置扬声器)',
      '',
      '[4. AURA 仿真汇总指标]',
      `  平均声压 (${freq}): ${payload.predictedSummary.avgSPL_dB} dB | 均匀度: ±${payload.predictedSummary.uniformity_dB} dB`,
      `  艾润混响 RT60: 250Hz=${payload.predictedSummary.rt60_s['250Hz']}s | 1kHz=${payload.predictedSummary.rt60_s['1000Hz']}s | 4kHz=${payload.predictedSummary.rt60_s['4000Hz']}s`,
      `  临界距离推算 D/R = ${payload.predictedSummary.drRatio_dB} dB | 估算 STI = ${payload.predictedSummary.sti_estimated}`,
      '',
      '[5. 标准交叉复核测点 (供在 EASE 5 / 现场声级计逐点比对)]',
      probeLines,
      '',
      '[6. 模型边界说明]',
      '  本软件为售前 3D 物理快速估算引擎，基于球面波反平方律、艾润混响与 1 阶镜像反射。',
      '  不含相位干涉/梳状滤波、高阶散射光线追踪及完整 IEC 60268-16 MTF 计算。',
      '  建议在正式施工深化或招投标定标阶段，按上述完全一致的参数在正版 EASE 5 + 厂家真实 .gll 中复算，',
      '  竣工验收以具备 CMA/CNAS 资质的第三方现场实测报告为准。',
      '========================================================================'
    ].join('\n');
    mime = 'text/plain;charset=utf-8;';
    ext = 'txt';
  }

  const blob = new Blob(['\uFEFF' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName}_EASE复核数据包.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

export interface AlgorithmTransparencyItem {
  module: string;
  formula: string;
  scope: string;
  limitation: string;
}

export const ALGORITHM_TRANSPARENCY_ITEMS: AlgorithmTransparencyItem[] = [
  {
    module: '直达声压与距离衰减',
    formula: 'L_d = L_ref - 20·log10(r) - α_air·r - D(θ_H, θ_V) - L_shadow',
    scope: '96×64 听音面网格实时物理求解，支持导入双平面 H/V 实测极坐标插值',
    limitation: '多只音箱采用非相干能量叠加，不含相位干涉、梳状滤波与线阵耦合'
  },
  {
    module: '早期反射 (ISM)',
    formula: '6 面长方体一阶镜像源，按反射率 (1 - α) 衰减并叠加早反射能量',
    scope: '反映墙面/顶棚/地面装修材质改变对声压与清晰度的趋势影响',
    limitation: '仅计算 1 阶镜像源，未包含高阶反射、声线追踪 (Ray Tracing) 与不规则曲面散射'
  },
  {
    module: '混响时间 (RT60)',
    formula: '艾润公式：RT60 = 0.161·V / (-S·ln(1 - ᾱ) + 4mV)',
    scope: '严格按当前房间容积、表面积和 250Hz / 1kHz / 4kHz 吸声系数解析计算',
    limitation: '假定室内为均匀扩散声场，未考虑声能分布不均、耦合空间或低频驻波模式'
  },
  {
    module: '语言传输指数 (STI)',
    formula: '基于 RT60、临界距离 D/R 比及声压分布标准差的工程估算模型',
    scope: '快速评估不同方案与建声材质对语言清晰度的改善方向',
    limitation: '并非 IEC 60268-16 标准 7 频带×14 调制频率 MTF 完整求解，未计入现场本底噪声'
  },
  {
    module: '声场热力图色阶',
    formula: '每 1.5 dB 分段色带 + 3 dB 等声压线（参考行业主流可视化色标）',
    scope: '直观呈现前后排声压落差、覆盖盲区和过强热点',
    limitation: '本引擎为独立自研前端物理求解器，并非 AFMG EASE 5 原生内核计算输出'
  }
];
