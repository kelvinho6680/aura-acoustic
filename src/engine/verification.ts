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
import {
  computePointAcousticSample,
  computePointSPL,
  computePointSPLBreakdown,
  computeRT60,
  DEFAULT_AMBIENT_NOISE_DB,
  evaluateLayout,
  getListeningHeightAtX,
  getPillarCoords,
  getStageCutX,
  OCTAVE_BANDS_7
} from './acoustics';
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

  // 5. 1st-order directional ISM + diffuse reverberant energy monotonicity: Hard room > Soft room > Direct only
  const testRoom: RoomConfig = { L: 16, W: 10, H: 4, He: 1.2, ceilingType: 'flat', pillars: false, ambientNoiseDb: 42 };
  const roomSp: PlacedSpeaker = { ...singleSp, x: -6, y: 3.2, z: 0, pan: 0, tilt: -10 };
  const softMat: MaterialSelection = { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' };
  const hardMat: MaterialSelection = { ceiling: 'gypsum', wall: 'glass', floor: 'marble' };
  const splDirect = computePointSPL(2, 1.2, 0, [roomSp], [refModel], '1000', []);
  const splSoftISM = computePointSPL(2, 1.2, 0, [roomSp], [refModel], '1000', [], { room: testRoom, materials: softMat });
  const splHardISM = computePointSPL(2, 1.2, 0, [roomSp], [refModel], '1000', [], { room: testRoom, materials: hardMat });
  const ismMonotonic = splHardISM > splSoftISM && splSoftISM > splDirect && splHardISM - splDirect < 14.0;

  // 6. High-frequency air absorption check at 15m on-axis (250Hz: 0.001 dB/m vs 4kHz: 0.028 dB/m)
  const spl15_250 = computePointSPL(15, 2, 0, [singleSp], [refModel], '250', []);
  const spl15_4k = computePointSPL(15, 2, 0, [singleSp], [refModel], '4000', []);
  const actualAirDiff = spl15_250 - spl15_4k;
  const expectedAirDiff = (0.028 - 0.001) * 15; // 0.405 dB
  const errAir = Math.abs(actualAirDiff - expectedAirDiff);

  // 7. Directional ISM aiming sensitivity: Pan=+45° faces -Z left wall (Three.js +Y right-hand rule) vs Pan=-45° away
  const spTowardWall: PlacedSpeaker = { ...singleSp, x: -3, y: 2.0, z: -2.0, pan: 45, tilt: 0 };
  const spAwayWall: PlacedSpeaker = { ...singleSp, x: -3, y: 2.0, z: -2.0, pan: -45, tilt: 0 };
  const bdToward = computePointSPLBreakdown(1, 2.0, -2.0, [spTowardWall], [refModel], '1000', [], {
    room: testRoom,
    materials: hardMat
  });
  const bdAway = computePointSPLBreakdown(1, 2.0, -2.0, [spAwayWall], [refModel], '1000', [], {
    room: testRoom,
    materials: hardMat
  });
  const leftWallToward = bdToward.speakers[0]?.ismReflections.find((r) => r.surface.includes('-Z'))?.spl ?? 0;
  const leftWallAway = bdAway.speakers[0]?.ismReflections.find((r) => r.surface.includes('-Z'))?.spl ?? 0;
  const ismAimDelta = leftWallToward - leftWallAway;
  const ismAimPass = ismAimDelta > 6.0;

  // 8. IEC 60268-16 Schroeder MTF STI monotonicity with reverberation & ambient noise
  const sampleQuietSoft = computePointAcousticSample(
    2,
    1.2,
    0,
    [roomSp],
    [refModel],
    '1000',
    [],
    { ...testRoom, ambientNoiseDb: 35 },
    softMat,
    true
  );
  const sampleNoisySoft = computePointAcousticSample(
    2,
    1.2,
    0,
    [roomSp],
    [refModel],
    '1000',
    [],
    { ...testRoom, ambientNoiseDb: 75 },
    softMat,
    true
  );
  const sampleQuietHard = computePointAcousticSample(
    2,
    1.2,
    0,
    [roomSp],
    [refModel],
    '1000',
    [],
    { ...testRoom, ambientNoiseDb: 35 },
    hardMat,
    true
  );
  const stiMonotonic = sampleQuietSoft.sti > sampleQuietHard.sti && sampleQuietSoft.sti > sampleNoisySoft.sti;

  // 9. 7-Octave-Band IEC 60268-16 STI completeness & masking spectrum sanity
  const bandVals7 = OCTAVE_BANDS_7.map((b) => sampleQuietSoft.stiOctave7[b]);
  const all7Valid = bandVals7.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
  const sti7Min = Math.min(...bandVals7);
  const sti7Max = Math.max(...bandVals7);
  const sti7Pass = all7Valid && sti7Max > 0.35 && sampleQuietSoft.stiOctave7[2000] > sampleNoisySoft.stiOctave7[2000];

  // 10. Coherent complex-phasor summation & DSP delay interference @ 1kHz (T = 1.0 ms)
  const dualInPhase: PlacedSpeaker[] = [
    { ...singleSp, id: 'vv-c1', x: 0, y: 2, z: -2, pan: 0, tilt: 0, delayMs: 0 },
    { ...singleSp, id: 'vv-c2', x: 0, y: 2, z: 2, pan: 0, tilt: 0, delayMs: 0 }
  ];
  const dualAntiPhase: PlacedSpeaker[] = [
    { ...singleSp, id: 'vv-c1', x: 0, y: 2, z: -2, pan: 0, tilt: 0, delayMs: 0 },
    { ...singleSp, id: 'vv-c2', x: 0, y: 2, z: 2, pan: 0, tilt: 0, delayMs: 0.5 }
  ];
  const splCohSingle = computePointSPL(4, 2, 0, [dualInPhase[0]], [refModel], '1000', [], undefined, true);
  const splCohInPhase = computePointSPL(4, 2, 0, dualInPhase, [refModel], '1000', [], undefined, true);
  const splCohAntiPhase = computePointSPL(4, 2, 0, dualAntiPhase, [refModel], '1000', [], undefined, true);
  const actualCohGain = splCohInPhase - splCohSingle;
  const expectedCohGain = 20 * Math.log10(2); // +6.0206 dB
  const cohErr = Math.abs(actualCohGain - expectedCohGain);
  const cancelDrop = splCohInPhase - splCohAntiPhase;
  const cohPass = cohErr <= 0.02 && cancelDrop > 20;

  // 11. Raked audience seating elevation & 4-zone audience statistics
  const rakedRoom: RoomConfig = { ...testRoom, seatingRakeDeg: 10 };
  const stageCut = getStageCutX(rakedRoom);
  const yStage = getListeningHeightAtX(rakedRoom, stageCut - 0.5);
  const yRearTest = getListeningHeightAtX(rakedRoom, stageCut + 5.0);
  const expectedRearY = rakedRoom.He + 5.0 * Math.tan((10 * Math.PI) / 180);
  const rakeErr = Math.abs(yStage - rakedRoom.He) + Math.abs(yRearTest - expectedRearY);
  const rakedEval = evaluateLayout(rakedRoom, [roomSp], [refModel], '1000', 86, true, softMat, true, { gw: 32, gh: 24 });
  const rakedPass = rakeErr <= 0.005 && rakedEval.zones.length === 4 && rakedEval.zones.every((z) => z.avgSPL > 40);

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
      name: '指向性 ISM + 扩散混响场单调性',
      law: '硬质混响室总声压 > 吸声室总声压 > 纯直达自由场',
      setup: '16×10×4m 空间 8m 处：直达 vs 吸声 ISM+扩散 vs 玻璃大理石 ISM+扩散',
      formula: 'L_hard(ISM+Diff) > L_soft(ISM+Diff) > L_direct',
      expectedDisplay: '严格递增且能量守恒 (<14 dB)',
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
    },
    {
      id: 'ism-directional',
      name: '镜像源真实指向性发射角响应',
      law: '音箱朝向左侧墙 (-Z) 的一阶镜面反射声压显著高于背离侧墙',
      setup: '对称测点对比 Pan=+45° 朝向左侧墙 vs Pan=-45° 背离左侧墙',
      formula: 'L_leftWall(+45°) - L_leftWall(-45°) > 6.0 dB',
      expectedDisplay: 'ΔL > +6.0 dB',
      actualDisplay: `+${ismAimDelta.toFixed(2)} dB`,
      errorDisplay: `朝墙 ${leftWallToward.toFixed(1)} vs ${leftWallAway.toFixed(1)} dB`,
      toleranceDisplay: '指向性生效',
      pass: ismAimPass
    },
    {
      id: 'sti-mtf-physics',
      name: 'IEC 60268-16 MTF 清晰度物理单调性',
      law: '混响增长或本底噪声升高时，逐点 STI 严格下降',
      setup: '8m 测点对比：吸声35dBA vs 吸声75dBA vs 玻璃大理石35dBA',
      formula: 'STI(吸声静音) > max(STI(强底噪), STI(硬质强混响))',
      expectedDisplay: '严格递减',
      actualDisplay: `${sampleQuietSoft.sti.toFixed(2)} → 噪${sampleNoisySoft.sti.toFixed(2)} / 硬${sampleQuietHard.sti.toFixed(2)}`,
      errorDisplay: `噪声降 -${(sampleQuietSoft.sti - sampleNoisySoft.sti).toFixed(2)}`,
      toleranceDisplay: '单调收敛',
      pass: stiMonotonic
    },
    {
      id: 'sti-7band-iec',
      name: 'IEC 60268-16 七倍频带掩蔽 STI',
      law: '125Hz–8kHz 全 7 频带 × 14 调制频率 (98 指标)，含上行掩蔽与听阈修正',
      setup: '吸声安静(35dBA) vs 强底噪(75dBA) 2kHz 主语音带对比',
      formula: 'STI = Σ α_k·MTI_k - Σ β_k·√(MTI_k·MTI_{k+1})',
      expectedDisplay: '7 频带有效 ∈ [0,1]',
      actualDisplay: `范围 ${sti7Min.toFixed(2)}–${sti7Max.toFixed(2)} (2k: ${sampleQuietSoft.stiOctave7[2000].toFixed(2)})`,
      errorDisplay: `2kHz降 -${(sampleQuietSoft.stiOctave7[2000] - sampleNoisySoft.stiOctave7[2000]).toFixed(2)}`,
      toleranceDisplay: '全带收敛',
      pass: sti7Pass
    },
    {
      id: 'coherent-phase-dsp',
      name: '复数相干叠加与 DSP 延时干涉',
      law: '1kHz 同相双声源 +6.02 dB；延时 0.5 ms (半周期 π) 反相抵消',
      setup: '等距双声源对比 delay=0ms 同相 vs delay=0.5ms 反相 @ 1kHz',
      formula: 'ΔL_in = +20·log10(2) = +6.021 dB; ΔL_anti < -20 dB',
      expectedDisplay: `+${expectedCohGain.toFixed(3)} dB / 抵消 >20 dB`,
      actualDisplay: `+${actualCohGain.toFixed(3)} dB / 降 -${cancelDrop.toFixed(1)} dB`,
      errorDisplay: `${cohErr.toFixed(4)} dB`,
      toleranceDisplay: '≤ 0.02 dB',
      pass: cohPass
    },
    {
      id: 'raked-seating-geom',
      name: '阶梯听众席坡度曲面与 4 分区统计',
      law: '舞台区保持 He 水平，听众区按 Δx·tan(θ) 抬升并输出前/中/后/侧翼分区指标',
      setup: '10° 坡度阶梯厅：舞台基准与舞台后 5.0 m 处听音耳高校验 + 4 分区求解',
      formula: `y(x) = He + (x - x_stage)·tan(10°) = ${expectedRearY.toFixed(3)} m`,
      expectedDisplay: `${expectedRearY.toFixed(3)} m · 4 分区`,
      actualDisplay: `${yRearTest.toFixed(3)} m · ${rakedEval.zones.length} 分区`,
      errorDisplay: `${rakeErr.toFixed(4)} m`,
      toleranceDisplay: '≤ 0.005 m',
      pass: rakedPass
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
  const { L, W } = room;
  const pt = (id: string, label: string, x: number, z: number): BenchmarkPoint => ({
    id,
    label,
    x: Number(x.toFixed(2)),
    y: Number(getListeningHeightAtX(room, x).toFixed(2)),
    z: Number(z.toFixed(2)),
    measuredSPL: null,
    source: 'spl_meter'
  });
  return [
    pt('bp-front', 'P1 前排中轴', -L * 0.25, 0),
    pt('bp-mid', 'P2 听众区中心', 0, 0),
    pt('bp-rear', 'P3 后排中轴', L * 0.34, 0),
    pt('bp-left', 'P4 中后排左侧', L * 0.16, -W * 0.34),
    pt('bp-right', 'P5 中后排右侧', L * 0.16, W * 0.34)
  ];
}

export interface BenchmarkPointEvaluation extends BenchmarkPoint {
  simulatedSPL: number;
  errorDb: number | null; // simulated - measured
  absErrorDb: number | null;
  calibratedErrorDb: number | null; // (simulated - measured) - mean bias (spatial shape error)
  calibratedAbsErrorDb: number | null;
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
  calibratedMaeDb: number | null;
  calibratedRmseDb: number | null;
  calibratedMaxAbsErrorDb: number | null;
  calibratedWithin2DbPct: number | null;
  grade: 'EXCELLENT' | 'GOOD' | 'REVIEW' | 'EMPTY';
  spatialGrade: 'EXCELLENT' | 'GOOD' | 'REVIEW' | 'EMPTY';
  evaluations: BenchmarkPointEvaluation[];
}

export function evaluateBenchmarkSuite(
  points: BenchmarkPoint[],
  room: RoomConfig,
  materials: MaterialSelection,
  speakers: PlacedSpeaker[],
  catalog: SpeakerModel[],
  freq: FreqBand,
  usePrecisionISM: boolean,
  coherentPhase = false
): BenchmarkSummary {
  const pillars = getPillarCoords(room);
  const ismContext = usePrecisionISM ? { room, materials } : undefined;

  const rawEvaluations = points.map((pt) => {
    const sim = Number(
      computePointSPL(pt.x, pt.y, pt.z, speakers, catalog, freq, pillars, ismContext, coherentPhase).toFixed(2)
    );
    const hasMeas = pt.measuredSPL !== null && Number.isFinite(pt.measuredSPL);
    const err = hasMeas ? Number((sim - (pt.measuredSPL as number)).toFixed(2)) : null;
    return {
      ...pt,
      simulatedSPL: sim,
      errorDb: err,
      absErrorDb: err !== null ? Number(Math.abs(err).toFixed(2)) : null,
      calibratedErrorDb: null as number | null,
      calibratedAbsErrorDb: null as number | null
    };
  });

  const valid = rawEvaluations.filter((e) => e.errorDb !== null && e.absErrorDb !== null);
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
      calibratedMaeDb: null,
      calibratedRmseDb: null,
      calibratedMaxAbsErrorDb: null,
      calibratedWithin2DbPct: null,
      grade: 'EMPTY',
      spatialGrade: 'EMPTY',
      evaluations: rawEvaluations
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
  const meanBias = sumSigned / n;
  const maeDb = Number((sumAbs / n).toFixed(2));
  const rmseDb = Number(Math.sqrt(sumSq / n).toFixed(2));
  const biasDb = Number(meanBias.toFixed(2));
  const maxAbsErrorDb = Number(maxAbs.toFixed(2));
  const within2DbPct = Number(((w2 / n) * 100).toFixed(0));
  const within3DbPct = Number(((w3 / n) * 100).toFixed(0));

  // Offset-calibrated spatial distribution error (separates overall amp/gain offset from 3D spatial accuracy)
  let calSumAbs = 0;
  let calSumSq = 0;
  let calMaxAbs = 0;
  let calW2 = 0;

  const evaluations: BenchmarkPointEvaluation[] = rawEvaluations.map((ev) => {
    if (ev.errorDb === null) return ev;
    const calErr = Number((ev.errorDb - meanBias).toFixed(2));
    const calAbs = Number(Math.abs(calErr).toFixed(2));
    calSumAbs += calAbs;
    calSumSq += calErr * calErr;
    if (calAbs > calMaxAbs) calMaxAbs = calAbs;
    if (calAbs <= 2.0) calW2++;
    return {
      ...ev,
      calibratedErrorDb: calErr,
      calibratedAbsErrorDb: calAbs
    };
  });

  const calibratedMaeDb = Number((calSumAbs / n).toFixed(2));
  const calibratedRmseDb = Number(Math.sqrt(calSumSq / n).toFixed(2));
  const calibratedMaxAbsErrorDb = Number(calMaxAbs.toFixed(2));
  const calibratedWithin2DbPct = Number(((calW2 / n) * 100).toFixed(0));

  const grade: BenchmarkSummary['grade'] =
    maeDb <= 1.5 && maxAbsErrorDb <= 3.0
      ? 'EXCELLENT'
      : maeDb <= 3.0
        ? 'GOOD'
        : 'REVIEW';

  const spatialGrade: BenchmarkSummary['spatialGrade'] =
    calibratedMaeDb <= 1.5 && calibratedMaxAbsErrorDb <= 3.0
      ? 'EXCELLENT'
      : calibratedMaeDb <= 3.0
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
    calibratedMaeDb,
    calibratedRmseDb,
    calibratedMaxAbsErrorDb,
    calibratedWithin2DbPct,
    grade,
    spatialGrade,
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
    `# 项目: ${projectName} | 频段: ${freq} | 求解模式: ${usePrecisionISM ? 'ISM指向性一阶反射+扩散混响场' : '直达声'} | 生成时间: ${new Date().toLocaleString('zh-CN')}`,
    `# 汇总: 有效点=${summary.filledCount}/${summary.totalPoints}, 原始MAE=${summary.maeDb ?? '--'} dB, 平均增益偏差Bias=${summary.biasDb ?? '--'} dB, 去偏空间MAE=${summary.calibratedMaeDb ?? '--'} dB, 去偏RMSE=${summary.calibratedRmseDb ?? '--'} dB, 原始RMSE=${summary.rmseDb ?? '--'} dB, MaxErr=${summary.maxAbsErrorDb ?? '--'} dB`,
    '测点名称,X(m),Y(m),Z(m),基准来源,AURA仿真(dB),实测/复核值(dB),原始误差(dB),原始绝对误差(dB),去偏空间误差(dB),去偏绝对误差(dB)'
  ];
  for (const e of summary.evaluations) {
    lines.push(
      `${e.label},${e.x},${e.y},${e.z},${BENCHMARK_SOURCE_LABELS[e.source]},${e.simulatedSPL},${e.measuredSPL ?? ''},${e.errorDb ?? ''},${e.absErrorDb ?? ''},${e.calibratedErrorDb ?? ''},${e.calibratedAbsErrorDb ?? ''}`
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
  coherentPhase?: boolean;
  metrics: AcousticMetrics;
  format: 'txt' | 'json';
}): void {
  const { projectName, room, materials, speakers, catalog, freq, targetSPL, usePrecisionISM, coherentPhase = false, metrics, format } = params;
  const mCeil = MATERIAL_CATALOG.ceiling.find((m) => m.id === materials.ceiling) || MATERIAL_CATALOG.ceiling[0];
  const mWall = MATERIAL_CATALOG.wall.find((m) => m.id === materials.wall) || MATERIAL_CATALOG.wall[0];
  const mFloor = MATERIAL_CATALOG.floor.find((m) => m.id === materials.floor) || MATERIAL_CATALOG.floor[0];
  const pillars = getPillarCoords(room);
  const ismContext = usePrecisionISM ? { room, materials } : undefined;
  const ambientNoiseDb = room.ambientNoiseDb ?? DEFAULT_AMBIENT_NOISE_DB;
  const probes = buildStandardProbeGrid(room).map((p) => {
    const sample1k = computePointAcousticSample(
      p.x,
      p.y,
      p.z,
      speakers,
      catalog,
      '1000',
      pillars,
      room,
      materials,
      usePrecisionISM,
      coherentPhase
    );
    return {
      label: p.label,
      x: p.x,
      y: p.y,
      z: p.z,
      auraSPL_1kHz: Number(sample1k.totalSPL.toFixed(2)),
      auraSPL_4kHz: Number(computePointSPL(p.x, p.y, p.z, speakers, catalog, '4000', pillars, ismContext, coherentPhase).toFixed(2)),
      auraDR_1kHz_dB: sample1k.drRatioDb,
      auraSTI_1kHz: Number(sample1k.sti.toFixed(3))
    };
  });

  const payload = {
    schema: 'AURA-ACOUSTIC-CROSSCHECK-V3',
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
      engineMode: usePrecisionISM ? 'DIRECT + DIRECTIONAL_1ST_ORDER_ISM + DIFFUSE_REVERB_FIELD' : 'DIRECT_FREE_FIELD',
      activeFreqBand: freq,
      targetSPL_dB: targetSPL,
      ambientNoise_dBA: ambientNoiseDb,
      phaseMode: coherentPhase
        ? 'Coherent complex-phasor summation (includes DSP delay & comb-filtering)'
        : 'Incoherent energy summation (no comb-filtering/phase)'
    },
    room: {
      length_m: room.L,
      width_m: room.W,
      height_m: room.H,
      earHeight_m: room.He,
      seatingRakeDeg: room.seatingRakeDeg ?? 0,
      ambientNoise_dBA: ambientNoiseDb,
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
        dspDelay_ms: sp.delayMs ?? 0,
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
      sti_estimated: Number(metrics.sti.toFixed(3)),
      stiOctave7: metrics.stiOctave7,
      zones: metrics.zones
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
      .map(
        (p) =>
          `  ${p.label} (${p.x}, ${p.y}, ${p.z})m -> 1kHz: ${p.auraSPL_1kHz} dB | 4kHz: ${p.auraSPL_4kHz} dB | D/R: ${p.auraDR_1kHz_dB > 0 ? '+' : ''}${p.auraDR_1kHz_dB} dB | STI: ${p.auraSTI_1kHz}`
      )
      .join('\n');

    content = [
      '========================================================================',
      `AURA 声学仿真 · 第三方软件 (EASE 5 / Odeon) 交叉复核工程数据包`,
      '========================================================================',
      `项目名称: ${projectName}`,
      `导出时间: ${new Date().toLocaleString('zh-CN')}`,
      `求解模式: ${usePrecisionISM ? '直达声 + 6面指向性一阶镜像源反射(ISM) + 稳态扩散混响声场' : '纯直达自由场'} | 本底噪声: ${ambientNoiseDb} dBA | 叠加方式: 非相干能量叠加`,
      '',
      '[1. 房间几何与坐标系]',
      `  长(L)×宽(W)×高(H) = ${room.L}m × ${room.W}m × ${room.H}m (容积 V = ${payload.room.volume_m3} m³)`,
      `  听音面高度 He = ${room.He} m | 环境本底噪声 = ${ambientNoiseDb} dBA | 结构柱数量 = ${pillars.length}`,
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
      `  逐点平均 D/R = ${payload.predictedSummary.drRatio_dB} dB | 逐点 IEC MTF STI = ${payload.predictedSummary.sti_estimated}`,
      '',
      '[5. 标准交叉复核测点 (供在 EASE 5 / 现场声级计逐点比对)]',
      probeLines,
      '',
      '[6. 模型边界说明]',
      '  本软件为售前 3D 物理快速仿真引擎，基于球面波反平方律、指向性 1 阶镜像反射 (ISM)、Hopkins-Stryker 扩散混响场与逐点 14 调制频率 Schroeder MTF STI 模型。',
      '  不含相位干涉/梳状滤波、高阶散射光线追踪 (Ray Tracing)、不规则曲面漫反射及完整 7 倍频带 IEC 60268-16 加权。',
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
    module: '直达声、DSP 延时与可选相干叠加',
    formula: 'L_d = L_ref - 20·log10(r) - α_air·r - D(θ_H, θ_V) - L_shadow；开启相干模式时按 φ = -2πf·(r/c + τ_DSP) 复数矢量合成',
    scope: '96×64 听音曲面实时求解，支持双平面 H/V 极坐标、单箱 DSP 延时对齐 (0–60ms) 及梳状滤波演示',
    limitation: '相干模式按单中心频率评估稳态相位干涉，未做宽带 1/3 倍频程多频平均与线阵近场耦合'
  },
  {
    module: '指向性一阶反射 (ISM)',
    formula: '6 面长方体精确镜面发射向量 → 评估音箱 Pan/Tilt 与实测 H/V 指向性 D(θ_H, θ_V) + (1 - α) 反射衰减，按相对首达声 50 ms 区分早/迟反射',
    scope: '真实响应音箱摆位、指向角朝向、Haas 延时与墙/顶/地装修材质对局部反射声与清晰度的影响',
    limitation: '一阶离散镜像反射，未包含二阶及以上几何追踪或不规则曲面散射'
  },
  {
    module: '稳态扩散混响声场',
    formula: 'Hopkins-Stryker 扩散项 E_diff = (1 - ᾱ) · E_ref · 16π / (Q · R_eff)，指向性因数 Q 由球面数值积分自动求解',
    scope: '真实刻画远场混响声压抬升与临界距离效应，避免高混响大厅后排声压偏低失真',
    limitation: '基于长方体均匀扩散统计假设，未考虑耦合空间或局部强吸声非对称扩散'
  },
  {
    module: '完整 7 倍频带 IEC 60268-16 STI',
    formula: '125Hz–8kHz 共 7 倍频带 × 14 调制频率 (98 指标)，联立 ISO 9613-1 空气吸收、IEC Table A.5 上行听觉掩蔽、Table A.4 听阈与男声 α/β 冗余加权',
    scope: '逐格生成 3D STI 清晰度热力图与 7 频带清晰度谱，精准反映本底噪声与频域混响差异',
    limitation: '语音长时谱与 NC 本底噪声采用标准 IEC/ANSI 典型频谱模板，未支持自定义实测 1/1 倍频程底噪曲线'
  },
  {
    module: '阶梯听众席地形与 4 分区独立遥测',
    formula: '听众区地面按 Δx·tan(θ_rake) 逐排抬升，自动统计前排 / 中区 / 后排 / 侧翼 4 个独立听音区 SPL、均匀度与 STI',
    scope: '3D 阶梯看台、曲面热力图与物理求解面完全一致，辅助报告厅与阶梯教室后排覆盖优化',
    limitation: '暂按连续直坡阶梯建模，未包含二层楼座 (Balcony) 挑台遮挡几何'
  },
  {
    module: '实测对标去偏误差分析',
    formula: '分离平均增益偏差 Bias = mean(ΔL) 与去偏空间误差 ΔL_cal = ΔL - Bias',
    scope: '区分功放电平标定差与 3D 空间衰减分布准确度，客观评估仿真一致性',
    limitation: '需配合现场校准声级计或正版 EASE 5 复算结果逐点录入核验'
  }
];
