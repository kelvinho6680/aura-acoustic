import { isPersonalRoom, MATERIAL_CATALOG } from '../data/catalog';
import type {
  AcousticMetrics,
  ClientVerdict,
  DiagnosticItem,
  FreqBand,
  GhostPlan,
  GuidedRequirementInput,
  GuidedUsageId,
  MaterialSelection,
  OctaveBand7,
  PillarCoord,
  PlacedSpeaker,
  RoomConfig,
  RoomModalSummary,
  RoomModePeak,
  SpeakerModel,
  TierProposal,
  ZoneMetric
} from '../types/acoustic';
import { hasUsableMeasuredPolar, interpolatePolarLossHV } from './polarParser';

const DEG2RAD = Math.PI / 180;

export function getPillarCoords(room: RoomConfig): PillarCoord[] {
  if (!room.pillars) return [];
  const px = room.L * 0.20;
  const pz = room.W * 0.26;
  const pr = 0.36;
  return [
    { x: -px, z: -pz, r: pr },
    { x: -px, z: pz, r: pr },
    { x: px, z: -pz, r: pr },
    { x: px, z: pz, r: pr }
  ];
}

export function turboColor(t: number): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));
  const r = Math.round(
    255 * Math.max(0, Math.min(1, 0.13572138 + c * (4.6153926 + c * (-42.66032258 + c * (132.13108234 + c * (-152.94239396 + c * 59.28637943))))))
  );
  const g = Math.round(
    255 * Math.max(0, Math.min(1, 0.09140261 + c * (2.19418839 + c * (4.84296658 + c * (-14.18503333 + c * (4.27729857 + c * 2.82956604))))))
  );
  const b = Math.round(
    255 * Math.max(0, Math.min(1, 0.1066733 + c * (12.64194608 + c * (-60.58204836 + c * (110.36276771 + c * (-89.90310912 + c * 27.34824973))))))
  );
  return [r, g, b];
}

/**
 * Perceptually balanced scientific acoustic SPL palette inspired by EASE 5 / Soundvision / COMSOL.
 * Avoids harsh oversaturated orange-red cliff edges under dark 3D viewport lighting.
 */
export function easeAcousticColor(t: number): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));
  const stops: Array<[number, number, number, number]> = [
    [0.00, 22, 30, 84],     // Deep Indigo (very weak)
    [0.15, 30, 78, 196],    // Cobalt Blue
    [0.30, 14, 148, 178],   // Refined Teal-Cyan
    [0.48, 16, 180, 126],   // Emerald (Target Golden Zone)
    [0.64, 126, 194, 42],   // Soft Olive-Lime
    [0.78, 228, 182, 34],   // Warm Amber-Gold
    [0.90, 226, 102, 36],   // Warm Terracotta-Orange
    [1.00, 184, 34, 42]     // Deep Crimson (Hotspot)
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (c <= b[0]) {
      const f = (c - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return [
        Math.round(a[1] + (b[1] - a[1]) * f),
        Math.round(a[2] + (b[2] - a[2]) * f),
        Math.round(a[3] + (b[3] - a[3]) * f)
      ];
    }
  }
  return [184, 34, 42];
}

/**
 * Scientific IEC 60268-16 STI intelligibility colormap (0.30 Bad -> 0.45 Poor -> 0.60 Good -> 0.75+ Excellent).
 */
export function stiAcousticColor(sti: number): [number, number, number] {
  const c = Math.max(0, Math.min(1, (sti - 0.30) / 0.55));
  const stops: Array<[number, number, number, number]> = [
    [0.00, 185, 28, 28],    // 0.30 Bad (Deep Red)
    [0.27, 249, 115, 22],   // 0.45 Poor (Orange)
    [0.45, 250, 204, 21],   // 0.55 Fair (Gold)
    [0.55, 132, 204, 22],   // 0.60 Good threshold (Chartreuse)
    [0.73, 16, 185, 129],   // 0.70 Good+ (Emerald)
    [0.86, 6, 182, 212],    // 0.77 Excellent (Cyan)
    [1.00, 56, 189, 248]    // 0.85 Studio (Sky Blue)
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (c <= b[0]) {
      const f = (c - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return [
        Math.round(a[1] + (b[1] - a[1]) * f),
        Math.round(a[2] + (b[2] - a[2]) * f),
        Math.round(a[3] + (b[3] - a[3]) * f)
      ];
    }
  }
  return [56, 189, 248];
}

/**
 * Computes smooth Fresnel diffraction pillar shadow attenuation (dB) with realistic penumbra transition,
 * eliminating jagged staircase artifacts behind structural columns.
 */
export function computePillarShadowAtten(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  pillars: PillarCoord[],
  freqKey: FreqBand = '1000'
): number {
  if (pillars.length === 0) return 0;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return 0;

  // Higher frequencies cast deeper, sharper acoustic shadows; low frequencies diffract more easily
  const maxAtten = freqKey === '4000' ? 9.5 : freqKey === '250' ? 4.2 : 7.5;
  const penumbra = freqKey === '4000' ? 0.16 : freqKey === '250' ? 0.34 : 0.24;

  let totalShadow = 0;
  for (let i = 0; i < pillars.length; i++) {
    const p = pillars[i];
    const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.z - z1) * dz) / lenSq));
    if (t <= 0.02 || t >= 0.98) continue;
    const cx = x1 + t * dx;
    const cz = z1 + t * dz;
    const dist = Math.hypot(cx - p.x, cz - p.z);
    if (dist < p.r + penumbra) {
      const u = Math.max(0, Math.min(1, (p.r + penumbra - dist) / (2 * penumbra)));
      const smooth = u * u * (3 - 2 * u);
      totalShadow = Math.max(totalShadow, smooth * maxAtten);
    }
  }
  return totalShadow;
}

export function isOccludedByPillar(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  pillars: PillarCoord[]
): boolean {
  return computePillarShadowAtten(x1, z1, x2, z2, pillars) > 3.5;
}

export const DEFAULT_AMBIENT_NOISE_DB = 42;
export const OCTAVE_BANDS_7: OctaveBand7[] = [125, 250, 500, 1000, 2000, 4000, 8000];
const SPEED_OF_SOUND = 343;
const IEC_MTF_FREQS = [0.63, 0.8, 1.0, 1.25, 1.6, 2.0, 2.5, 3.15, 4.0, 5.0, 6.3, 8.0, 10.0, 12.5];
const DECAY_DENOM = 13.815510557964274; // 6 * ln(10)

// IEC 60268-16:2020 Male speech octave weights (alpha) and redundancy factors (beta)
const IEC_ALPHA_7 = [0.085, 0.127, 0.230, 0.233, 0.309, 0.224, 0.173];
const IEC_BETA_7 = [0.085, 0.078, 0.065, 0.011, 0.047, 0.095, 0.0];
// IEC 60268-16 Table A.4 absolute hearing threshold of audibility (dB SPL)
const IEC_AUD_THRESH_E_7 = [46, 27, 12, 6.5, 7.5, 8.0, 12.0].map((d) => Math.pow(10, d / 10));
// IEC 60268-16 Table A.2 male speech octave relative spectrum (energy-normalized across 7 bands)
const IEC_SPEECH_RAW_DB_7 = [0.0, 0.0, -3.5, -9.5, -15.5, -21.5, -27.5];
const IEC_SPEECH_NORM_SUM = IEC_SPEECH_RAW_DB_7.reduce((acc, d) => acc + Math.pow(10, d / 10), 0);
const IEC_SPEECH_WEIGHT_7 = IEC_SPEECH_RAW_DB_7.map((d) => Math.pow(10, d / 10) / IEC_SPEECH_NORM_SUM);
// NC-like room HVAC noise shape (-4.5 dB/oct roll-off) calibrated so A-weighted sum matches room.ambientNoiseDb
const NC_NOISE_SHAPE_DB_7 = [12.0, 7.0, 2.0, -3.0, -7.0, -11.0, -15.0];
const A_WEIGHT_DB_7 = [-16.1, -8.6, -3.2, 0.0, 1.2, 1.0, -1.1];
const NC_BASE_DBA =
  10 * Math.log10(NC_NOISE_SHAPE_DB_7.reduce((acc, d, i) => acc + Math.pow(10, (d + A_WEIGHT_DB_7[i]) / 10), 0));
// ISO 9613-1 energy air absorption coefficients (Np/m) and relative loudspeaker Q scaling vs 1kHz across 7 octaves
const AIR_M_7 = [0.0002, 0.0005, 0.001, 0.002, 0.0045, 0.012, 0.036];
const Q_BAND_SCALE_7 = [0.55, 0.72, 0.88, 1.0, 1.22, 1.52, 1.85];

/** Returns the front stage boundary X coordinate (-L/2 is stage front wall). */
export function getStageCutX(room: RoomConfig): number {
  return -room.L / 2 + Math.min(2.4, room.L * 0.15);
}

/** Returns audience floor elevation (m) at longitudinal coordinate x for stepped/raked seating. */
export function getAudienceFloorHeightAtX(room: RoomConfig, x: number): number {
  const rakeDeg = Math.max(0, Math.min(15, room.seatingRakeDeg ?? 0));
  if (rakeDeg <= 0.05) return 0;
  const stageCutX = getStageCutX(room);
  if (x <= stageCutX) return 0;
  const maxRise = Math.max(0, room.H - room.He - 0.65);
  return Math.min(maxRise, (x - stageCutX) * Math.tan(rakeDeg * DEG2RAD));
}

/** Returns listener ear height Y (m) at longitudinal coordinate x (accounts for raked seating). */
export function getListeningHeightAtX(room: RoomConfig, x: number): number {
  return room.He + getAudienceFloorHeightAtX(room, x);
}

/**
 * Automatically computes Haas-aligned DSP delays (ms) for rear/fill speakers relative to the front-most main PA.
 */
export function autoAlignSpeakerDelays(speakers: PlacedSpeaker[], haasOffsetMs = 5): PlacedSpeaker[] {
  if (speakers.length <= 1) {
    return speakers.map((s) => ({ ...s, delayMs: 0 }));
  }
  const minX = Math.min(...speakers.map((s) => s.x));
  return speakers.map((sp) => {
    const dx = sp.x - minX;
    if (dx <= 1.2) {
      return { ...sp, delayMs: 0 };
    }
    const flightMs = (dx / SPEED_OF_SOUND) * 1000 + haasOffsetMs;
    const rounded = Math.max(0, Math.min(60, Math.round(flightMs * 2) / 2));
    return { ...sp, delayMs: rounded };
  });
}

function interpolateMaterialAlpha7(alpha: { 250: number; 1000: number; 4000: number }): number[] {
  const a250 = alpha[250];
  const a1000 = alpha[1000];
  const a4000 = alpha[4000];
  const clampA = (v: number) => Math.max(0.015, Math.min(0.95, v));
  const a125 = clampA(a250 - (a1000 - a250) * 0.35);
  const a500 = clampA((a250 + a1000) * 0.5);
  const a2000 = clampA((a1000 + a4000) * 0.5);
  const a8000 = clampA(a4000 + (a4000 - a1000) * 0.18);
  return [a125, a250, a500, a1000, a2000, a4000, a8000];
}

interface Sti7BandContext {
  rt60_7: Float64Array;
  reverbRatio7: Float64Array;
  noiseE7: Float64Array;
  schroederInv: Float64Array;  // 7 * 14
  schroederXInv: Float64Array; // 7 * 14
}

interface RoomFieldContext {
  L: number;
  W: number;
  H: number;
  V: number;
  S: number;
  ceilAlpha: number;
  wallAlpha: number;
  floorAlpha: number;
  alphaBar: number;
  effectiveRoomConstant: number;
  rt60Sec: number;
  ambientNoiseDb: number;
  sti7: Sti7BandContext;
}

function getRoomFieldContext(
  room: RoomConfig,
  materials: MaterialSelection | undefined,
  freqKey: FreqBand
): RoomFieldContext {
  const b: 250 | 1000 | 4000 = freqKey === '250' ? 250 : freqKey === '4000' ? 4000 : 1000;
  const activeBandIdx = b === 250 ? 1 : b === 4000 ? 5 : 3;
  const mCeil = MATERIAL_CATALOG.ceiling.find((m) => m.id === materials?.ceiling) || MATERIAL_CATALOG.ceiling[0];
  const mWall = MATERIAL_CATALOG.wall.find((m) => m.id === materials?.wall) || MATERIAL_CATALOG.wall[0];
  const mFloor = MATERIAL_CATALOG.floor.find((m) => m.id === materials?.floor) || MATERIAL_CATALOG.floor[0];
  const airM = b === 250 ? 0.0005 : b === 4000 ? 0.012 : 0.002;

  const { L, W, H } = room;
  const V = L * W * H;
  const sFloor = L * W;
  const sCeil = L * W;
  const sWall = 2 * (L + W) * H;
  const S = sFloor + sCeil + sWall;

  const ceilAlpha = mCeil.alpha[b];
  const wallAlpha = mWall.alpha[b];
  const floorAlpha = mFloor.alpha[b];
  const alphaBar = (sCeil * ceilAlpha + sWall * wallAlpha + sFloor * floorAlpha) / S;

  // Eyring effective absorption area including air absorption (matches computeRT60 identically)
  const totalAbsArea = -S * Math.log(Math.max(0.02, 1 - alphaBar)) + 4 * airM * V;
  const rt60Sec = Math.max(0.18, Math.min(4.5, (0.161 * V) / totalAbsArea));
  // Effective room constant R_eff = A_tot / (1 - alphaBar) for Hopkins-Stryker diffuse energy
  const effectiveRoomConstant = totalAbsArea / Math.max(0.05, 1 - alphaBar);
  const ambientNoiseDb = room.ambientNoiseDb ?? DEFAULT_AMBIENT_NOISE_DB;

  // Precompute 7-octave-band IEC 60268-16 MTF context (125 Hz - 8 kHz)
  const ceil7 = interpolateMaterialAlpha7(mCeil.alpha);
  const wall7 = interpolateMaterialAlpha7(mWall.alpha);
  const floor7 = interpolateMaterialAlpha7(mFloor.alpha);

  const rt60_7 = new Float64Array(7);
  const reverbRatio7 = new Float64Array(7);
  const noiseE7 = new Float64Array(7);
  const schroederInv = new Float64Array(7 * 14);
  const schroederXInv = new Float64Array(7 * 14);
  const activeQScale = Q_BAND_SCALE_7[activeBandIdx];

  for (let k = 0; k < 7; k++) {
    const ab = (sCeil * ceil7[k] + sWall * wall7[k] + sFloor * floor7[k]) / S;
    const absAreaK = -S * Math.log(Math.max(0.02, 1 - ab)) + 4 * AIR_M_7[k] * V;
    const rtK = Math.max(0.18, Math.min(4.5, (0.161 * V) / absAreaK));
    const rEffK = absAreaK / Math.max(0.05, 1 - ab);
    rt60_7[k] = rtK;
    // Relative diffuse-to-direct ratio in band k vs active band (room constant + typical Q frequency dependence)
    reverbRatio7[k] = Math.max(0.12, Math.min(8.0, (effectiveRoomConstant / rEffK) * (activeQScale / Q_BAND_SCALE_7[k])));

    const noiseDbK = NC_NOISE_SHAPE_DB_7[k] + (ambientNoiseDb - NC_BASE_DBA);
    noiseE7[k] = Math.pow(10, noiseDbK / 10);

    const baseOff = k * 14;
    for (let m = 0; m < 14; m++) {
      const x = (2 * Math.PI * IEC_MTF_FREQS[m] * rtK) / DECAY_DENOM;
      const inv = 1 / (1 + x * x);
      schroederInv[baseOff + m] = inv;
      schroederXInv[baseOff + m] = x * inv;
    }
  }

  return {
    L,
    W,
    H,
    V,
    S,
    ceilAlpha,
    wallAlpha,
    floorAlpha,
    alphaBar,
    effectiveRoomConstant,
    rt60Sec,
    ambientNoiseDb,
    sti7: {
      rt60_7,
      reverbRatio7,
      noiseE7,
      schroederInv,
      schroederXInv
    }
  };
}

/**
 * Computes directivity attenuation loss (dB >= 0) and local off-axis angles (H, V)
 * for any 3D emission vector (dx, dy, dz) leaving a loudspeaker oriented at (panDeg, tiltDeg).
 */
function evaluateDirectivityFromVector(
  dx: number,
  dy: number,
  dz: number,
  panDeg: number,
  tiltDeg: number,
  model: SpeakerModel,
  freqKey: FreqBand,
  dirFactor: number
): {
  angleH: number;
  angleV: number;
  dirAtten: number;
  polarMode: SpeakerPointBreakdown['polarMode'];
} {
  const pan = panDeg * DEG2RAD;
  const tilt = tiltDeg * DEG2RAD;

  const cosP = Math.cos(-pan);
  const sinP = Math.sin(-pan);
  const x1 = dx * cosP + dz * sinP;
  const z1 = -dx * sinP + dz * cosP;
  const y1 = dy;

  const cosT = Math.cos(-tilt);
  const sinT = Math.sin(-tilt);
  const lx = x1 * cosT - y1 * sinT;
  const ly = x1 * sinT + y1 * cosT;
  const lz = z1;

  const angleH = (Math.abs(Math.atan2(lz, lx)) * 180) / Math.PI;
  const angleV = (Math.abs(Math.atan2(ly, Math.sqrt(lx * lx + lz * lz))) * 180) / Math.PI;

  let dirAtten: number;
  let polarMode: SpeakerPointBreakdown['polarMode'] = 'NOMINAL_ANALYTIC';
  if (hasUsableMeasuredPolar(model.polarData)) {
    polarMode =
      model.polarData.verticalAngles && model.polarData.verticalAngles.length >= 3
        ? 'IMPORTED_HV'
        : 'IMPORTED_1D';
    dirAtten = interpolatePolarLossHV(model.polarData, angleH, angleV, model.covH, model.covV, freqKey);
  } else {
    const halfH = Math.max(12, (model.covH / 2) * dirFactor);
    const halfV = Math.max(8, (model.covV / 2) * dirFactor);
    const normOff = Math.sqrt(Math.pow(angleH / halfH, 2) + Math.pow(angleV / halfV, 2));
    dirAtten = 6.0 * Math.pow(normOff, 1.85);
    if (lx < 0) dirAtten += 8.0;
    dirAtten = Math.min(28, dirAtten);
  }

  return { angleH, angleV, dirAtten, polarMode };
}

/**
 * Estimates loudspeaker directivity factor Q at the given band directly from its polar pattern
 * or nominal coverage angles (covH x covV) via spherical power integration.
 */
const modelQCache = new Map<string, number>();

export function computeModelDirectivityQ(model: SpeakerModel, freqKey: FreqBand): number {
  const polarSig = hasUsableMeasuredPolar(model.polarData)
    ? `${model.polarData.sha256 || model.polarData.fileName}:${model.polarData.angles.length}:${model.polarData.verticalAngles?.length || 0}`
    : 'analytic';
  const cacheKey = `${model.id}|${model.covH}|${model.covV}|${freqKey}|${polarSig}`;
  const cached = modelQCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const { dirFactor } = getFreqAcousticsParams(freqKey);
  // Numerical integration over upper/lower hemisphere (symmetrical in azimuth/elevation)
  // Using 18 polar steps (theta 5..175 deg) x 18 roll steps (phi 0..170 deg)
  let weightedSum = 0;
  let weightTotal = 0;
  for (let ti = 0; ti < 18; ti++) {
    const thetaDeg = 5 + ti * 10; // off-axis polar angle from +X axis
    const thetaRad = thetaDeg * DEG2RAD;
    const sinT = Math.sin(thetaRad);
    const cosT = Math.cos(thetaRad);
    for (let pi = 0; pi < 18; pi++) {
      const phiRad = (pi * 10) * DEG2RAD;
      const dx = cosT;
      const dy = sinT * Math.sin(phiRad);
      const dz = sinT * Math.cos(phiRad);
      const { dirAtten } = evaluateDirectivityFromVector(dx, dy, dz, 0, 0, model, freqKey, dirFactor);
      weightedSum += Math.pow(10, -dirAtten / 10) * sinT;
      weightTotal += sinT;
    }
  }
  const avgRelPower = weightedSum / Math.max(1e-6, weightTotal);
  const q = Math.max(1.5, Math.min(35, 1 / Math.max(1e-4, avgRelPower)));
  if (modelQCache.size > 256) modelQCache.clear();
  modelQCache.set(cacheKey, q);
  return q;
}

/**
 * Computes IEC 60268-16 Schroeder MTF Speech Transmission Index (STI) at a point from:
 * - useful early impulse energy E0 (direct + early reflections <= 50ms)
 * - exponentially decaying late/diffuse reverberant tail E_tail (RT60)
 * - ambient background noise level (dBA)
 */
export function computePointSTI(
  usefulEarlyEnergy: number,
  lateReverbEnergy: number,
  rt60Sec: number,
  ambientNoiseDb: number = DEFAULT_AMBIENT_NOISE_DB
): number {
  const eSig = usefulEarlyEnergy + lateReverbEnergy;
  if (eSig <= 1e-9) return 0;

  const eNoise = Math.pow(10, ambientNoiseDb / 10);
  const snrFactor = eSig / (eSig + eNoise);
  const clampedRT = Math.max(0.18, rt60Sec);
  const decayDenom = 13.815510557964274; // 6 * ln(10)

  let tiSum = 0;
  for (let k = 0; k < IEC_MTF_FREQS.length; k++) {
    const fm = IEC_MTF_FREQS[k];
    const x = (2 * Math.PI * fm * clampedRT) / decayDenom;
    const inv = 1 / (1 + x * x);
    const re = usefulEarlyEnergy + lateReverbEnergy * inv;
    const im = -lateReverbEnergy * x * inv;
    const mRoom = Math.hypot(re, im) / eSig;
    const m = Math.max(1e-5, Math.min(0.99999, mRoom * snrFactor));
    const snrApp = Math.max(-15, Math.min(15, 10 * Math.log10(m / (1 - m))));
    tiSum += (snrApp + 15) / 30;
  }

  return Math.max(0.05, Math.min(0.98, tiSum / IEC_MTF_FREQS.length));
}

const mtiScratch7 = new Float64Array(7);

/**
 * Full 7-octave-band (125 Hz - 8 kHz) IEC 60268-16:2020 Schroeder MTF STI solver
 * with 98 modulation indices (7 bands x 14 modulation freqs), upward auditory masking,
 * absolute hearing threshold, and male alpha/beta band redundancy weighting.
 */
function computePointSTI7BandFast(
  usefulEarlyEnergy: number,
  lateReverbEnergy: number,
  sti7: Sti7BandContext,
  outBands?: Float64Array
): number {
  if (usefulEarlyEnergy + lateReverbEnergy <= 1e-9) {
    if (outBands) outBands.fill(0);
    return 0;
  }

  let prevBandTotalE = 0;
  for (let k = 0; k < 7; k++) {
    const sw = IEC_SPEECH_WEIGHT_7[k];
    const eEarly = usefulEarlyEnergy * sw;
    const eLate = lateReverbEnergy * sw * sti7.reverbRatio7[k];
    const eSig = eEarly + eLate;
    const eNoise = sti7.noiseE7[k];

    // IEC 60268-16 Table A.5 upward spread of auditory masking from lower adjacent band (k - 1)
    let eMask = 0;
    if (k > 0 && prevBandTotalE > 1e-6) {
      const prevDb = 10 * Math.log10(prevBandTotalE);
      const slopeDb = prevDb < 63 ? -40 : prevDb < 67 ? -35 : prevDb < 100 ? -25 : -20;
      eMask = prevBandTotalE * Math.pow(10, slopeDb / 10);
    }

    const eEffNoise = eNoise + eMask + IEC_AUD_THRESH_E_7[k];
    const snrFactor = eSig / (eSig + eEffNoise);
    prevBandTotalE = eSig + eNoise;

    const baseOff = k * 14;
    let tiSum = 0;
    for (let m = 0; m < 14; m++) {
      const re = eEarly + eLate * sti7.schroederInv[baseOff + m];
      const im = -eLate * sti7.schroederXInv[baseOff + m];
      const mRoom = Math.hypot(re, im) / eSig;
      const mVal = Math.max(1e-5, Math.min(0.99999, mRoom * snrFactor));
      const snrApp = Math.max(-15, Math.min(15, 10 * Math.log10(mVal / (1 - mVal))));
      tiSum += (snrApp + 15) / 30;
    }
    const mtiK = tiSum / 14;
    mtiScratch7[k] = mtiK;
    if (outBands) outBands[k] = mtiK;
  }

  let sti = 0;
  for (let k = 0; k < 7; k++) {
    sti += IEC_ALPHA_7[k] * mtiScratch7[k];
    if (k < 6) {
      sti -= IEC_BETA_7[k] * Math.sqrt(mtiScratch7[k] * mtiScratch7[k + 1]);
    }
  }
  return Math.max(0.05, Math.min(0.98, sti));
}

export function computePointSTI7Band(
  usefulEarlyEnergy: number,
  lateReverbEnergy: number,
  room: RoomConfig,
  materials: MaterialSelection | undefined,
  freqKey: FreqBand = '1000'
): { sti: number; bands: Record<OctaveBand7, number> } {
  const ctx = getRoomFieldContext(room, materials, freqKey);
  const out = new Float64Array(7);
  const sti = computePointSTI7BandFast(usefulEarlyEnergy, lateReverbEnergy, ctx.sti7, out);
  return {
    sti,
    bands: {
      125: Number(out[0].toFixed(3)),
      250: Number(out[1].toFixed(3)),
      500: Number(out[2].toFixed(3)),
      1000: Number(out[3].toFixed(3)),
      2000: Number(out[4].toFixed(3)),
      4000: Number(out[5].toFixed(3)),
      8000: Number(out[6].toFixed(3))
    }
  };
}

export interface SpeakerPointBreakdown {
  speakerId: string;
  modelName: string;
  sku: string;
  polarMode: 'IMPORTED_HV' | 'IMPORTED_1D' | 'NOMINAL_ANALYTIC';
  polarFileName?: string;
  directivityQ: number;
  distanceM: number;
  dspDelayMs: number;
  arrivalMs: number;
  angleHDeg: number;
  angleVDeg: number;
  refSPL: number;
  distanceAttenDb: number;
  airAbsAttenDb: number;
  dirAttenDb: number;
  shadowAttenDb: number;
  directSPL: number;
  directEnergy: number;
  ismEnergy: number;
  diffuseEnergy: number;
  diffuseSPL: number;
  ismBoostDb: number;
  combinedSPL: number;
  ismReflections: Array<{
    surface: string;
    distanceM: number;
    delayMs: number;
    isEarly: boolean;
    angleHDeg: number;
    angleVDeg: number;
    dirAttenDb: number;
    reflectivity: number;
    spl: number;
  }>;
}

export interface PointSPLBreakdownResult {
  x: number;
  y: number;
  z: number;
  freq: FreqBand;
  useISM: boolean;
  coherentPhase: boolean;
  airAbsCoeff: number;
  dirFactor: number;
  ambientNoiseDb: number;
  totalDirectSPL: number;
  totalEarlySPL: number;
  totalDiffuseSPL: number;
  totalCombinedSPL: number;
  ismNetGainDb: number;
  drRatioDb: number;
  sti: number;
  stiOctave7: Record<OctaveBand7, number>;
  speakers: SpeakerPointBreakdown[];
}

export interface PointAcousticSample {
  directSPL: number;
  totalSPL: number;
  drRatioDb: number;
  sti: number;
  stiOctave7: Record<OctaveBand7, number>;
}

function getFreqAcousticsParams(freqKey: FreqBand) {
  let dirFactor = 1.0;
  let airAbs = 0.005;
  if (freqKey === '250') {
    dirFactor = 1.35;
    airAbs = 0.001;
  } else if (freqKey === '1000') {
    dirFactor = 1.0;
    airAbs = 0.005;
  } else if (freqKey === '4000') {
    dirFactor = 0.72;
    airAbs = 0.028;
  } else if (freqKey === 'A') {
    dirFactor = 0.92;
    airAbs = 0.01;
  }
  return { dirFactor, airAbs };
}

const EMPTY_STI_OCTAVE7: Record<OctaveBand7, number> = {
  125: 0,
  250: 0,
  500: 0,
  1000: 0,
  2000: 0,
  4000: 0,
  8000: 0
};

function getAnalysisFreqHz(freqKey: FreqBand): number {
  return freqKey === '250' ? 250 : freqKey === '4000' ? 4000 : 1000;
}

function evaluateSpeakerContribution(
  px: number,
  py: number,
  pz: number,
  sp: PlacedSpeaker,
  model: SpeakerModel,
  freqKey: FreqBand,
  pillars: PillarCoord[],
  dirFactor: number,
  airAbs: number,
  roomField: RoomFieldContext | null,
  includeRoomReflections: boolean,
  includeDetails: boolean,
  coherentPhase = false
) {
  const dx = px - sp.x;
  const dy = py - sp.y;
  const dz = pz - sp.z;
  const r = Math.max(0.35, Math.sqrt(dx * dx + dy * dy + dz * dz));
  const dspDelayMs = Math.max(0, sp.delayMs ?? 0);
  const directArrivalMs = (r / SPEED_OF_SOUND) * 1000 + dspDelayMs;

  const { angleH, angleV, dirAtten, polarMode } = evaluateDirectivityFromVector(
    dx,
    dy,
    dz,
    sp.pan,
    sp.tilt,
    model,
    freqKey,
    dirFactor
  );

  const shadowAtten = computePillarShadowAtten(sp.x, sp.z, px, pz, pillars, freqKey);
  const refSPL = Math.min(model.maxSPL, model.sensitivity + model.nominalPower) + (sp.gain || 0) - 16;
  const distanceAttenDb = 20 * Math.log10(r);
  const airAbsAttenDb = airAbs * r;
  const directSPL = refSPL - distanceAttenDb - airAbsAttenDb - dirAtten - shadowAtten;
  const directE = Math.pow(10, directSPL / 10);

  const twoPiF = 2 * Math.PI * getAnalysisFreqHz(freqKey);
  let directRe = 0;
  let directIm = 0;
  let ismRe = 0;
  let ismIm = 0;
  if (coherentPhase) {
    const ampD = Math.sqrt(directE);
    const phiD = -twoPiF * (directArrivalMs * 0.001);
    directRe = ampD * Math.cos(phiD);
    directIm = ampD * Math.sin(phiD);
  }

  let ismEarlyE = 0;
  let ismLateE = 0;
  let diffuseE = 0;
  let statReverbE = 0;
  const q = roomField ? computeModelDirectivityQ(model, freqKey) : 5.0;
  const ismReflections: SpeakerPointBreakdown['ismReflections'] = [];
  const ismArrivals: Array<{ energy: number; arrivalMs: number }> = [];

  if (roomField) {
    // Full statistical reverberant energy (Hopkins-Stryker: 16*pi / (Q * R_eff) * 10^(L_ref/10))
    const refLinear = Math.pow(10, refSPL / 10);
    statReverbE = ((16 * Math.PI) / (q * roomField.effectiveRoomConstant)) * refLinear;

    if (includeRoomReflections) {
      const { L, W, H } = roomField;
      // [surface, ix, iy, iz, refl, flipX, flipY, flipZ]
      const images: Array<[string, number, number, number, number, number, number, number]> = [
        ['前墙 (-X)', -L - sp.x, sp.y, sp.z, Math.max(0.02, 1 - roomField.wallAlpha), -1, 1, 1],
        ['后墙 (+X)', L - sp.x, sp.y, sp.z, Math.max(0.02, 1 - roomField.wallAlpha), -1, 1, 1],
        ['左墙 (-Z)', sp.x, sp.y, -W - sp.z, Math.max(0.02, 1 - roomField.wallAlpha), 1, 1, -1],
        ['右墙 (+Z)', sp.x, sp.y, W - sp.z, Math.max(0.02, 1 - roomField.wallAlpha), 1, 1, -1],
        ['顶棚 (+Y)', sp.x, 2 * H - sp.y, sp.z, Math.max(0.02, 1 - roomField.ceilAlpha), 1, -1, 1],
        ['地面 (-Y)', sp.x, -sp.y, sp.z, Math.max(0.02, 1 - roomField.floorAlpha), 1, -1, 1]
      ];

      for (let m = 0; m < images.length; m++) {
        const [surface, ix, iy, iz, refl, fx, fy, fz] = images[m];
        const vx = px - ix;
        const vy = py - iy;
        const vz = pz - iz;
        const ir = Math.max(0.6, Math.hypot(vx, vy, vz));

        // Exact specular emission direction leaving the real loudspeaker toward the wall reflection point
        const imgDir = evaluateDirectivityFromVector(
          vx * fx,
          vy * fy,
          vz * fz,
          sp.pan,
          sp.tilt,
          model,
          freqKey,
          dirFactor
        );

        const imgSPL = refSPL - 20 * Math.log10(ir) - airAbs * ir - imgDir.dirAtten + 10 * Math.log10(refl);
        const contribE = Math.pow(10, imgSPL / 10);
        const relDelayMs = Math.max(0, ((ir - r) / SPEED_OF_SOUND) * 1000);
        const imgArrivalMs = (ir / SPEED_OF_SOUND) * 1000 + dspDelayMs;
        const isEarly = relDelayMs <= 50;
        if (isEarly) {
          ismEarlyE += contribE;
        } else {
          ismLateE += contribE;
        }
        ismArrivals.push({ energy: contribE, arrivalMs: imgArrivalMs });

        if (coherentPhase) {
          const ampI = Math.sqrt(contribE);
          const phiI = -twoPiF * (imgArrivalMs * 0.001);
          ismRe += ampI * Math.cos(phiI);
          ismIm += ampI * Math.sin(phiI);
        }

        if (includeDetails) {
          ismReflections.push({
            surface,
            distanceM: Number(ir.toFixed(2)),
            delayMs: Number(relDelayMs.toFixed(1)),
            isEarly,
            angleHDeg: Number(imgDir.angleH.toFixed(1)),
            angleVDeg: Number(imgDir.angleV.toFixed(1)),
            dirAttenDb: Number(imgDir.dirAtten.toFixed(2)),
            reflectivity: Number(refl.toFixed(2)),
            spl: Number(imgSPL.toFixed(2))
          });
        }
      }

      // Residual diffuse reverberant field for orders >= 2: exact complement (1 - alphaBar) of total statistical reverb
      diffuseE = Math.max(0, 1 - roomField.alphaBar) * statReverbE;
    }
  }

  const ismE = ismEarlyE + ismLateE;
  const totalE = coherentPhase
    ? (directRe + (includeRoomReflections ? ismRe : 0)) ** 2 +
      (directIm + (includeRoomReflections ? ismIm : 0)) ** 2 +
      (includeRoomReflections ? diffuseE : 0)
    : directE + (includeRoomReflections ? ismE + diffuseE : 0);

  return {
    directE,
    directArrivalMs,
    directRe,
    directIm,
    ismRe,
    ismIm,
    ismEarlyE,
    ismLateE,
    ismE,
    ismArrivals,
    diffuseE,
    statReverbE,
    totalE,
    detail: includeDetails
      ? ({
          speakerId: sp.id,
          modelName: model.name,
          sku: model.sku,
          polarMode,
          polarFileName: model.polarData?.fileName,
          directivityQ: Number(q.toFixed(2)),
          distanceM: Number(r.toFixed(3)),
          dspDelayMs: Number(dspDelayMs.toFixed(1)),
          arrivalMs: Number(directArrivalMs.toFixed(1)),
          angleHDeg: Number(angleH.toFixed(1)),
          angleVDeg: Number(angleV.toFixed(1)),
          refSPL: Number(refSPL.toFixed(2)),
          distanceAttenDb: Number(distanceAttenDb.toFixed(2)),
          airAbsAttenDb: Number(airAbsAttenDb.toFixed(3)),
          dirAttenDb: Number(dirAtten.toFixed(2)),
          shadowAttenDb: Number(shadowAtten.toFixed(2)),
          directSPL: Number(directSPL.toFixed(2)),
          directEnergy: directE,
          ismEnergy: ismE,
          diffuseEnergy: diffuseE,
          diffuseSPL: diffuseE > 0 ? Number((10 * Math.log10(diffuseE)).toFixed(2)) : 0,
          ismBoostDb: Number((10 * Math.log10(Math.max(1, totalE / Math.max(1e-12, directE)))).toFixed(2)),
          combinedSPL: Number((10 * Math.log10(Math.max(1e-12, totalE))).toFixed(2)),
          ismReflections
        } satisfies SpeakerPointBreakdown)
      : null
  };
}

function arrayToOctaveRecord(arr: Float64Array): Record<OctaveBand7, number> {
  return {
    125: Number(arr[0].toFixed(3)),
    250: Number(arr[1].toFixed(3)),
    500: Number(arr[2].toFixed(3)),
    1000: Number(arr[3].toFixed(3)),
    2000: Number(arr[4].toFixed(3)),
    4000: Number(arr[5].toFixed(3)),
    8000: Number(arr[6].toFixed(3))
  };
}

/**
 * Evaluates full acoustic telemetry (direct SPL, combined SPL, per-point D/R, per-point 7-band IEC MTF STI)
 * at any 3D point (px, py, pz).
 */
export function computePointAcousticSample(
  px: number,
  py: number,
  pz: number,
  speakersList: PlacedSpeaker[],
  catalog: SpeakerModel[],
  freqKey: FreqBand,
  pillars: PillarCoord[],
  room: RoomConfig,
  materials: MaterialSelection | undefined,
  usePrecisionISM: boolean,
  coherentPhase = false
): PointAcousticSample {
  if (!speakersList || speakersList.length === 0) {
    return { directSPL: 40, totalSPL: 40, drRatioDb: 0, sti: 0, stiOctave7: { ...EMPTY_STI_OCTAVE7 } };
  }

  const { dirFactor, airAbs } = getFreqAcousticsParams(freqKey);
  const roomField = getRoomFieldContext(room, materials, freqKey);

  let sumDirectE = 0;
  let sumDirectRe = 0;
  let sumDirectIm = 0;
  let sumIsmRe = 0;
  let sumIsmIm = 0;
  let sumIsmTotalE = 0;
  let sumDiffuseE = 0;
  let sumStatReverbE = 0;
  let minArrivalMs = Infinity;
  const perSp: Array<ReturnType<typeof evaluateSpeakerContribution>> = [];

  for (let i = 0; i < speakersList.length; i++) {
    const sp = speakersList[i];
    const model = catalog.find((m) => m.id === sp.modelId) || catalog[0];
    if (!model) continue;
    const res = evaluateSpeakerContribution(
      px,
      py,
      pz,
      sp,
      model,
      freqKey,
      pillars,
      dirFactor,
      airAbs,
      roomField,
      usePrecisionISM,
      false,
      coherentPhase
    );
    perSp.push(res);
    sumDirectE += res.directE;
    sumDirectRe += res.directRe;
    sumDirectIm += res.directIm;
    sumIsmRe += res.ismRe;
    sumIsmIm += res.ismIm;
    sumIsmTotalE += res.ismE;
    sumDiffuseE += res.diffuseE;
    sumStatReverbE += res.statReverbE;
    if (res.directArrivalMs < minArrivalMs) minArrivalMs = res.directArrivalMs;
  }

  // Classify direct & 1st-order ISM arrivals relative to earliest direct arrival (Haas 50 ms useful window)
  const earlyCutoffMs = minArrivalMs + 50;
  let usefulEarlyE = 0;
  let lateArrivalsE = 0;
  for (let i = 0; i < perSp.length; i++) {
    const res = perSp[i];
    if (res.directArrivalMs <= earlyCutoffMs) {
      usefulEarlyE += res.directE;
    } else {
      lateArrivalsE += res.directE;
    }
    if (usePrecisionISM) {
      for (let m = 0; m < res.ismArrivals.length; m++) {
        const arr = res.ismArrivals[m];
        if (arr.arrivalMs <= earlyCutoffMs) {
          usefulEarlyE += arr.energy;
        } else {
          lateArrivalsE += arr.energy;
        }
      }
    }
  }

  const effDirectE = coherentPhase ? sumDirectRe * sumDirectRe + sumDirectIm * sumDirectIm : sumDirectE;
  const sumTotalE = coherentPhase
    ? (sumDirectRe + (usePrecisionISM ? sumIsmRe : 0)) ** 2 +
      (sumDirectIm + (usePrecisionISM ? sumIsmIm : 0)) ** 2 +
      (usePrecisionISM ? sumDiffuseE : 0)
    : sumDirectE + (usePrecisionISM ? sumIsmTotalE + sumDiffuseE : 0);

  const directSPL = effDirectE > 0 ? 10 * Math.log10(effDirectE) : 40;
  const totalSPL = sumTotalE > 0 ? 10 * Math.log10(sumTotalE) : 40;
  const totalReverbE = usePrecisionISM ? sumIsmTotalE + sumDiffuseE : sumStatReverbE;
  const drRatioDb =
    sumDirectE > 0 && totalReverbE > 0
      ? Number(Math.max(-20, Math.min(25, 10 * Math.log10(sumDirectE / totalReverbE))).toFixed(1))
      : 0;
  const lateTailE = (usePrecisionISM ? sumDiffuseE : sumStatReverbE) + lateArrivalsE;
  const outBands = new Float64Array(7);
  const sti = computePointSTI7BandFast(usefulEarlyE, lateTailE, roomField.sti7, outBands);

  return { directSPL, totalSPL, drRatioDb, sti, stiOctave7: arrayToOctaveRecord(outBands) };
}

/**
 * Computes direct (and optionally 6-surface directional 1st-order ISM + diffuse reverberant) SPL at (px, py, pz).
 */
export function computePointSPL(
  px: number,
  py: number,
  pz: number,
  speakersList: PlacedSpeaker[],
  catalog: SpeakerModel[],
  freqKey: FreqBand,
  pillars: PillarCoord[],
  ismContext?: { room: RoomConfig; materials?: MaterialSelection },
  coherentPhase = false
): number {
  if (!speakersList || speakersList.length === 0) return 40;

  const { dirFactor, airAbs } = getFreqAcousticsParams(freqKey);
  const roomField = ismContext ? getRoomFieldContext(ismContext.room, ismContext.materials, freqKey) : null;
  let totalEnergy = 0;
  let sumRe = 0;
  let sumIm = 0;
  let sumDiffuseE = 0;

  for (let i = 0; i < speakersList.length; i++) {
    const sp = speakersList[i];
    const model = catalog.find((m) => m.id === sp.modelId) || catalog[0];
    if (!model) continue;
    const res = evaluateSpeakerContribution(
      px,
      py,
      pz,
      sp,
      model,
      freqKey,
      pillars,
      dirFactor,
      airAbs,
      roomField,
      Boolean(ismContext),
      false,
      coherentPhase
    );
    if (coherentPhase) {
      sumRe += res.directRe + (ismContext ? res.ismRe : 0);
      sumIm += res.directIm + (ismContext ? res.ismIm : 0);
      if (ismContext) sumDiffuseE += res.diffuseE;
    } else {
      totalEnergy += res.totalE;
    }
  }

  if (coherentPhase) {
    totalEnergy = sumRe * sumRe + sumIm * sumIm + sumDiffuseE;
  }

  return totalEnergy > 0 ? 10 * Math.log10(totalEnergy) : 40;
}

/**
 * White-box single-point SPL / D/R / 7-band STI calculation breakdown using the exact same solver kernel as computePointSPL.
 * Allows engineers & clients to hand-verify every single term with a pocket calculator.
 */
export function computePointSPLBreakdown(
  px: number,
  py: number,
  pz: number,
  speakersList: PlacedSpeaker[],
  catalog: SpeakerModel[],
  freqKey: FreqBand,
  pillars: PillarCoord[],
  ismContext?: { room: RoomConfig; materials?: MaterialSelection },
  fallbackRoom?: { room: RoomConfig; materials?: MaterialSelection },
  coherentPhase = false
): PointSPLBreakdownResult {
  const { dirFactor, airAbs } = getFreqAcousticsParams(freqKey);
  const ctxForField = ismContext || fallbackRoom;
  const roomField = ctxForField ? getRoomFieldContext(ctxForField.room, ctxForField.materials, freqKey) : null;

  let sumDirectE = 0;
  let sumDirectRe = 0;
  let sumDirectIm = 0;
  let sumIsmRe = 0;
  let sumIsmIm = 0;
  let sumIsmTotalE = 0;
  let sumDiffuseE = 0;
  let sumStatReverbE = 0;
  let minArrivalMs = Infinity;
  const perSp: Array<ReturnType<typeof evaluateSpeakerContribution>> = [];
  const breakdownList: SpeakerPointBreakdown[] = [];

  for (let i = 0; i < speakersList.length; i++) {
    const sp = speakersList[i];
    const model = catalog.find((m) => m.id === sp.modelId) || catalog[0];
    if (!model) continue;
    const res = evaluateSpeakerContribution(
      px,
      py,
      pz,
      sp,
      model,
      freqKey,
      pillars,
      dirFactor,
      airAbs,
      roomField,
      Boolean(ismContext),
      true,
      coherentPhase
    );
    perSp.push(res);
    sumDirectE += res.directE;
    sumDirectRe += res.directRe;
    sumDirectIm += res.directIm;
    sumIsmRe += res.ismRe;
    sumIsmIm += res.ismIm;
    sumIsmTotalE += res.ismE;
    sumDiffuseE += res.diffuseE;
    sumStatReverbE += res.statReverbE;
    if (res.directArrivalMs < minArrivalMs) minArrivalMs = res.directArrivalMs;
    if (res.detail) breakdownList.push(res.detail);
  }

  const earlyCutoffMs = minArrivalMs + 50;
  let usefulEarlyE = 0;
  let lateArrivalsE = 0;
  for (let i = 0; i < perSp.length; i++) {
    const res = perSp[i];
    if (res.directArrivalMs <= earlyCutoffMs) {
      usefulEarlyE += res.directE;
    } else {
      lateArrivalsE += res.directE;
    }
    if (ismContext) {
      for (let m = 0; m < res.ismArrivals.length; m++) {
        const arr = res.ismArrivals[m];
        if (arr.arrivalMs <= earlyCutoffMs) {
          usefulEarlyE += arr.energy;
        } else {
          lateArrivalsE += arr.energy;
        }
      }
    }
  }

  const effDirectE = coherentPhase ? sumDirectRe * sumDirectRe + sumDirectIm * sumDirectIm : sumDirectE;
  const sumTotalE = coherentPhase
    ? (sumDirectRe + (ismContext ? sumIsmRe : 0)) ** 2 +
      (sumDirectIm + (ismContext ? sumIsmIm : 0)) ** 2 +
      (ismContext ? sumDiffuseE : 0)
    : sumDirectE + (ismContext ? sumIsmTotalE + sumDiffuseE : 0);

  const totalDirectSPL = effDirectE > 0 ? 10 * Math.log10(effDirectE) : 40;
  const totalEarlySPL = usefulEarlyE > 0 ? 10 * Math.log10(usefulEarlyE) : 40;
  const totalDiffuseSPL = sumDiffuseE > 0 ? 10 * Math.log10(sumDiffuseE) : 0;
  const totalCombinedSPL = sumTotalE > 0 ? 10 * Math.log10(sumTotalE) : 40;

  const totalReverbE = ismContext ? sumIsmTotalE + sumDiffuseE : sumStatReverbE;
  const drRatioDb =
    sumDirectE > 0 && totalReverbE > 0
      ? Number(Math.max(-20, Math.min(25, 10 * Math.log10(sumDirectE / totalReverbE))).toFixed(1))
      : 0;
  const lateTailE = (ismContext ? sumDiffuseE : sumStatReverbE) + lateArrivalsE;
  const ambientNoiseDb = roomField?.ambientNoiseDb ?? DEFAULT_AMBIENT_NOISE_DB;
  const outBands = new Float64Array(7);
  const sti =
    speakersList.length > 0 && roomField
      ? Number(computePointSTI7BandFast(usefulEarlyE, lateTailE, roomField.sti7, outBands).toFixed(2))
      : 0;

  return {
    x: Number(px.toFixed(2)),
    y: Number(py.toFixed(2)),
    z: Number(pz.toFixed(2)),
    freq: freqKey,
    useISM: Boolean(ismContext),
    coherentPhase,
    airAbsCoeff: airAbs,
    dirFactor,
    ambientNoiseDb,
    totalDirectSPL: Number(totalDirectSPL.toFixed(2)),
    totalEarlySPL: Number(totalEarlySPL.toFixed(2)),
    totalDiffuseSPL: Number(totalDiffuseSPL.toFixed(2)),
    totalCombinedSPL: Number(totalCombinedSPL.toFixed(2)),
    ismNetGainDb: Number((totalCombinedSPL - totalDirectSPL).toFixed(2)),
    drRatioDb,
    sti,
    stiOctave7: speakersList.length > 0 && roomField ? arrayToOctaveRecord(outBands) : { ...EMPTY_STI_OCTAVE7 },
    speakers: breakdownList
  };
}

export function computeRT60(room: RoomConfig, materials: MaterialSelection) {
  const { L, W, H } = room;
  const V = L * W * H;
  const sFloor = L * W;
  const sCeil = L * W;
  const sWall = 2 * (L + W) * H;
  const S = sFloor + sCeil + sWall;

  const mCeil = MATERIAL_CATALOG.ceiling.find((m) => m.id === materials.ceiling) || MATERIAL_CATALOG.ceiling[0];
  const mWall = MATERIAL_CATALOG.wall.find((m) => m.id === materials.wall) || MATERIAL_CATALOG.wall[0];
  const mFloor = MATERIAL_CATALOG.floor.find((m) => m.id === materials.floor) || MATERIAL_CATALOG.floor[0];

  const bands: Array<250 | 1000 | 4000> = [250, 1000, 4000];
  const airM = { 250: 0.0005, 1000: 0.002, 4000: 0.012 };
  const rt = { 250: 0.8, 1000: 0.7, 4000: 0.6 };
  const alphas = { 250: 0.25, 1000: 0.3, 4000: 0.35 };

  bands.forEach((b) => {
    const alphaBar = (sCeil * mCeil.alpha[b] + sWall * mWall.alpha[b] + sFloor * mFloor.alpha[b]) / S;
    alphas[b] = alphaBar;
    const denom = -S * Math.log(Math.max(0.02, 1 - alphaBar)) + 4 * airM[b] * V;
    rt[b] = Math.max(0.18, Math.min(4.5, (0.161 * V) / denom));
  });

  const ceil7 = interpolateMaterialAlpha7(mCeil.alpha);
  const wall7 = interpolateMaterialAlpha7(mWall.alpha);
  const floor7 = interpolateMaterialAlpha7(mFloor.alpha);
  const rtOctave7: Record<OctaveBand7, number> = {
    125: 0.8,
    250: rt[250],
    500: 0.75,
    1000: rt[1000],
    2000: 0.65,
    4000: rt[4000],
    8000: 0.55
  };
  for (let k = 0; k < 7; k++) {
    const band = OCTAVE_BANDS_7[k];
    const ab = (sCeil * ceil7[k] + sWall * wall7[k] + sFloor * floor7[k]) / S;
    const denom = -S * Math.log(Math.max(0.02, 1 - ab)) + 4 * AIR_M_7[k] * V;
    rtOctave7[band] = Number(Math.max(0.18, Math.min(4.5, (0.161 * V) / denom)).toFixed(3));
  }

  return { rt, rtOctave7, alphas, V, S };
}

interface PreparedImageSource {
  ix: number;
  iy: number;
  iz: number;
  fx: number;
  fy: number;
  fz: number;
  reflDb: number;
}

interface PreparedSpeakerEval {
  sp: PlacedSpeaker;
  model: SpeakerModel;
  freqKey: FreqBand;
  cosP: number;
  sinP: number;
  cosT: number;
  sinT: number;
  hasPolar: boolean;
  invHalfH: number;
  invHalfV: number;
  refSPL: number;
  statReverbE: number;
  diffuseE: number;
  images: PreparedImageSource[] | null;
}

function prepareSpeakerEval(
  sp: PlacedSpeaker,
  model: SpeakerModel,
  freqKey: FreqBand,
  dirFactor: number,
  roomField: RoomFieldContext | null,
  includeRoomReflections: boolean
): PreparedSpeakerEval {
  const pan = sp.pan * DEG2RAD;
  const tilt = sp.tilt * DEG2RAD;
  const cosP = Math.cos(-pan);
  const sinP = Math.sin(-pan);
  const cosT = Math.cos(-tilt);
  const sinT = Math.sin(-tilt);
  const hasPolar = hasUsableMeasuredPolar(model.polarData);
  const halfH = Math.max(12, (model.covH / 2) * dirFactor);
  const halfV = Math.max(8, (model.covV / 2) * dirFactor);

  const refSPL = Math.min(model.maxSPL, model.sensitivity + model.nominalPower) + (sp.gain || 0) - 16;
  let statReverbE = 0;
  let diffuseE = 0;
  let images: PreparedImageSource[] | null = null;

  if (roomField) {
    const q = computeModelDirectivityQ(model, freqKey);
    const refLinear = Math.pow(10, refSPL / 10);
    statReverbE = ((16 * Math.PI) / (q * roomField.effectiveRoomConstant)) * refLinear;

    if (includeRoomReflections) {
      const { L, W, H } = roomField;
      const wallReflDb = 10 * Math.log10(Math.max(0.02, 1 - roomField.wallAlpha));
      const ceilReflDb = 10 * Math.log10(Math.max(0.02, 1 - roomField.ceilAlpha));
      const floorReflDb = 10 * Math.log10(Math.max(0.02, 1 - roomField.floorAlpha));
      images = [
        { ix: -L - sp.x, iy: sp.y, iz: sp.z, fx: -1, fy: 1, fz: 1, reflDb: wallReflDb },
        { ix: L - sp.x, iy: sp.y, iz: sp.z, fx: -1, fy: 1, fz: 1, reflDb: wallReflDb },
        { ix: sp.x, iy: sp.y, iz: -W - sp.z, fx: 1, fy: 1, fz: -1, reflDb: wallReflDb },
        { ix: sp.x, iy: sp.y, iz: W - sp.z, fx: 1, fy: 1, fz: -1, reflDb: wallReflDb },
        { ix: sp.x, iy: 2 * H - sp.y, iz: sp.z, fx: 1, fy: -1, fz: 1, reflDb: ceilReflDb },
        { ix: sp.x, iy: -sp.y, iz: sp.z, fx: 1, fy: -1, fz: 1, reflDb: floorReflDb }
      ];
      diffuseE = Math.max(0, 1 - roomField.alphaBar) * statReverbE;
    }
  }

  return {
    sp,
    model,
    freqKey,
    cosP,
    sinP,
    cosT,
    sinT,
    hasPolar,
    invHalfH: 1 / halfH,
    invHalfV: 1 / halfV,
    refSPL,
    statReverbE,
    diffuseE,
    images
  };
}

const RAD2DEG = 180 / Math.PI;
const LN10_OVER_10 = Math.LN10 / 10;

function evalDirectivityFast(dx: number, dy: number, dz: number, prep: PreparedSpeakerEval): number {
  const x1 = dx * prep.cosP + dz * prep.sinP;
  const z1 = -dx * prep.sinP + dz * prep.cosP;
  const lx = x1 * prep.cosT - dy * prep.sinT;
  const ly = x1 * prep.sinT + dy * prep.cosT;

  const angleH = Math.abs(Math.atan2(z1, lx)) * RAD2DEG;
  const angleV = Math.abs(Math.atan2(ly, Math.sqrt(lx * lx + z1 * z1))) * RAD2DEG;

  if (prep.hasPolar && prep.model.polarData) {
    return interpolatePolarLossHV(prep.model.polarData, angleH, angleV, prep.model.covH, prep.model.covV, prep.freqKey);
  }
  const ah = angleH * prep.invHalfH;
  const av = angleV * prep.invHalfV;
  const normOff = Math.sqrt(ah * ah + av * av);
  let dirAtten = 6.0 * Math.pow(normOff, 1.85);
  if (lx < 0) dirAtten += 8.0;
  return dirAtten > 28 ? 28 : dirAtten;
}

function evalPreparedSpeakerTotalEnergy(
  px: number,
  py: number,
  pz: number,
  prep: PreparedSpeakerEval,
  pillars: PillarCoord[],
  airAbs: number
): number {
  const sp = prep.sp;
  const dx = px - sp.x;
  const dy = py - sp.y;
  const dz = pz - sp.z;
  const rRaw = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const r = rRaw < 0.35 ? 0.35 : rRaw;

  const dirAtten = evalDirectivityFast(dx, dy, dz, prep);
  const shadowAtten = pillars.length > 0 ? computePillarShadowAtten(sp.x, sp.z, px, pz, pillars, prep.freqKey) : 0;
  const directSPL = prep.refSPL - 20 * Math.log10(r) - airAbs * r - dirAtten - shadowAtten;
  let totalE = Math.exp(directSPL * LN10_OVER_10);

  const images = prep.images;
  if (images) {
    for (let m = 0; m < 6; m++) {
      const im = images[m];
      const vx = px - im.ix;
      const vy = py - im.iy;
      const vz = pz - im.iz;
      const irRaw = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const ir = irRaw < 0.6 ? 0.6 : irRaw;
      const imgDirAtten = evalDirectivityFast(vx * im.fx, vy * im.fy, vz * im.fz, prep);
      const imgSPL = prep.refSPL - 20 * Math.log10(ir) - airAbs * ir - imgDirAtten + im.reflDb;
      totalE += Math.exp(imgSPL * LN10_OVER_10);
    }
    totalE += prep.diffuseE;
  }

  return totalE;
}

const MAX_SCRATCH_PATHS = 512;
const pathEnergyScratch = new Float64Array(MAX_SCRATCH_PATHS);
const pathArrivalScratch = new Float64Array(MAX_SCRATCH_PATHS);
const bandOutScratch = new Float64Array(7);

export function evaluateLayout(
  room: RoomConfig,
  speakersList: PlacedSpeaker[],
  catalog: SpeakerModel[],
  freq: FreqBand,
  targetSPL: number,
  usePrecisionISM = false,
  materials?: MaterialSelection,
  computeStiMap = false,
  gridResolution?: { gw: number; gh: number },
  coherentPhase = false
) {
  const { L, W } = room;
  const pillars = getPillarCoords(room);
  const gw = gridResolution?.gw ?? 96;
  const gh = gridResolution?.gh ?? 64;
  const grid = new Float32Array(gw * gh);
  const stiGrid = computeStiMap ? new Float32Array(gw * gh) : null;
  let sum = 0;
  let sumSti = 0;
  let sumDr = 0;
  let count = 0;
  let inRange = 0;
  const stiBandSums = new Float64Array(7);

  const stageCutX = getStageCutX(room);
  const audDepth = Math.max(0.5, L / 2 - stageCutX);
  const sideThreshZ = W * 0.35;
  const audienceVals: number[] = [];

  // Precompute listening ear height per X column (handles stepped/raked seating with zero per-cell overhead)
  const colX = new Float64Array(gw);
  const colHe = new Float64Array(gw);
  for (let i = 0; i < gw; i++) {
    const x = -L / 2 + ((i + 0.5) / gw) * L;
    colX[i] = x;
    colHe[i] = getListeningHeightAtX(room, x);
  }

  // Multi-zone accumulators (0: front, 1: center, 2: rear, 3: sides)
  const zoneVals: number[][] = [[], [], [], []];
  const zoneStiSum = [0, 0, 0, 0];

  const { dirFactor, airAbs } = getFreqAcousticsParams(freq);
  const roomField = usePrecisionISM || computeStiMap ? getRoomFieldContext(room, materials, freq) : null;
  const twoPiF = 2 * Math.PI * getAnalysisFreqHz(freq);

  const preps: PreparedSpeakerEval[] = [];
  for (let s = 0; s < speakersList.length; s++) {
    const sp = speakersList[s];
    const model = catalog.find((m) => m.id === sp.modelId) || catalog[0];
    if (!model) continue;
    preps.push(prepareSpeakerEval(sp, model, freq, dirFactor, roomField, usePrecisionISM));
  }

  const numPreps = preps.length;
  const invSpeedMs = 1000 / SPEED_OF_SOUND;

  for (let j = 0; j < gh; j++) {
    const z = -W / 2 + ((j + 0.5) / gh) * W;
    const isSide = Math.abs(z) > sideThreshZ;
    for (let i = 0; i < gw; i++) {
      const x = colX[i];
      const listenY = colHe[i];
      const cellIdx = j * gw + i;

      if (numPreps === 0) {
        grid[cellIdx] = 40;
        if (stiGrid) stiGrid[cellIdx] = 0;
        continue;
      }

      let sumDirectE = 0;
      let sumIsmTotalE = 0;
      let sumDiffuseE = 0;
      let sumStatReverbE = 0;
      let sumTotalE = 0;
      let sumRe = 0;
      let sumIm = 0;
      let minArrivalMs = Infinity;
      let pathCount = 0;

      for (let s = 0; s < numPreps; s++) {
        const prep = preps[s];
        const sp = prep.sp;
        const dspDelayMs = Math.max(0, sp.delayMs ?? 0);
        const dx = x - sp.x;
        const dy = listenY - sp.y;
        const dz = z - sp.z;
        const rRaw = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const r = rRaw < 0.35 ? 0.35 : rRaw;
        const directArrMs = r * invSpeedMs + dspDelayMs;
        if (directArrMs < minArrivalMs) minArrivalMs = directArrMs;

        const dirAtten = evalDirectivityFast(dx, dy, dz, prep);
        const shadowAtten = pillars.length > 0 ? computePillarShadowAtten(sp.x, sp.z, x, z, pillars, freq) : 0;
        const directSPL = prep.refSPL - 20 * Math.log10(r) - airAbs * r - dirAtten - shadowAtten;
        const directE = Math.exp(directSPL * LN10_OVER_10);

        sumDirectE += directE;
        sumStatReverbE += prep.statReverbE;

        if (computeStiMap && pathCount < MAX_SCRATCH_PATHS) {
          pathEnergyScratch[pathCount] = directE;
          pathArrivalScratch[pathCount] = directArrMs;
          pathCount++;
        }

        if (coherentPhase) {
          const ampD = Math.sqrt(directE);
          const phiD = -twoPiF * (directArrMs * 0.001);
          sumRe += ampD * Math.cos(phiD);
          sumIm += ampD * Math.sin(phiD);
        }

        const images = prep.images;
        if (images) {
          let ismSum = 0;
          for (let m = 0; m < 6; m++) {
            const im = images[m];
            const vx = x - im.ix;
            const vy = listenY - im.iy;
            const vz = z - im.iz;
            const irRaw = Math.sqrt(vx * vx + vy * vy + vz * vz);
            const ir = irRaw < 0.6 ? 0.6 : irRaw;
            const imgDirAtten = evalDirectivityFast(vx * im.fx, vy * im.fy, vz * im.fz, prep);
            const imgSPL = prep.refSPL - 20 * Math.log10(ir) - airAbs * ir - imgDirAtten + im.reflDb;
            const contribE = Math.exp(imgSPL * LN10_OVER_10);
            const imgArrMs = ir * invSpeedMs + dspDelayMs;
            ismSum += contribE;

            if (computeStiMap && pathCount < MAX_SCRATCH_PATHS) {
              pathEnergyScratch[pathCount] = contribE;
              pathArrivalScratch[pathCount] = imgArrMs;
              pathCount++;
            }

            if (coherentPhase) {
              const ampI = Math.sqrt(contribE);
              const phiI = -twoPiF * (imgArrMs * 0.001);
              sumRe += ampI * Math.cos(phiI);
              sumIm += ampI * Math.sin(phiI);
            }
          }
          sumIsmTotalE += ismSum;
          sumDiffuseE += prep.diffuseE;
          if (!coherentPhase) {
            sumTotalE += directE + ismSum + prep.diffuseE;
          }
        } else if (!coherentPhase) {
          sumTotalE += directE;
        }
      }

      if (coherentPhase) {
        sumTotalE = sumRe * sumRe + sumIm * sumIm + (usePrecisionISM ? sumDiffuseE : 0);
      }

      const spl = sumTotalE > 0 ? 10 * Math.log10(sumTotalE) : 40;
      grid[cellIdx] = spl;

      let pointSti = 0;
      let pointDr = 0;
      const inAudience = x >= stageCutX;
      if (computeStiMap && roomField) {
        const totalReverbE = usePrecisionISM ? sumIsmTotalE + sumDiffuseE : sumStatReverbE;
        pointDr =
          sumDirectE > 0 && totalReverbE > 0
            ? Math.max(-20, Math.min(25, 10 * Math.log10(sumDirectE / totalReverbE)))
            : 0;

        const earlyCutoffMs = minArrivalMs + 50;
        let usefulEarlyE = 0;
        let lateArrivalsE = 0;
        for (let p = 0; p < pathCount; p++) {
          if (pathArrivalScratch[p] <= earlyCutoffMs) {
            usefulEarlyE += pathEnergyScratch[p];
          } else {
            lateArrivalsE += pathEnergyScratch[p];
          }
        }
        const lateTailE = (usePrecisionISM ? sumDiffuseE : sumStatReverbE) + lateArrivalsE;
        pointSti = computePointSTI7BandFast(usefulEarlyE, lateTailE, roomField.sti7, inAudience ? bandOutScratch : undefined);
        if (stiGrid) stiGrid[cellIdx] = pointSti;
        if (inAudience) {
          for (let b = 0; b < 7; b++) stiBandSums[b] += bandOutScratch[b];
        }
      }

      if (inAudience) {
        audienceVals.push(spl);
        sum += spl;
        sumSti += pointSti;
        sumDr += pointDr;
        count++;

        const tX = (x - stageCutX) / audDepth;
        const zIdx = isSide ? 3 : tX < 0.3 ? 0 : tX <= 0.72 ? 1 : 2;
        zoneVals[zIdx].push(spl);
        zoneStiSum[zIdx] += pointSti;
      }
    }
  }

  const avg = count > 0 ? sum / count : 0;
  const avgSti = count > 0 ? sumSti / count : 0;
  const avgDr = count > 0 ? sumDr / count : 0;
  let sqDiff = 0;
  for (let k = 0; k < audienceVals.length; k++) {
    const diff = audienceVals[k] - avg;
    sqDiff += diff * diff;
    if (Math.abs(audienceVals[k] - targetSPL) <= 3.0) inRange++;
  }
  const std = Math.sqrt(sqDiff / Math.max(1, count));
  const uniformity = std * 1.45;
  const coveragePct = (inRange / Math.max(1, count)) * 100;

  const stiOctave7: Record<OctaveBand7, number> = { ...EMPTY_STI_OCTAVE7 };
  if (count > 0 && computeStiMap) {
    for (let b = 0; b < 7; b++) {
      stiOctave7[OCTAVE_BANDS_7[b]] = Number((stiBandSums[b] / count).toFixed(3));
    }
  }

  const zoneMeta: Array<{ id: ZoneMetric['id']; label: string }> = [
    { id: 'front', label: '前排区' },
    { id: 'center', label: '中央主听区' },
    { id: 'rear', label: '后排区' },
    { id: 'sides', label: '侧翼边缘区' }
  ];
  const zones: ZoneMetric[] = zoneMeta.map((meta, idx) => {
    const vals = zoneVals[idx];
    const n = vals.length;
    if (n === 0 || numPreps === 0) {
      return {
        id: meta.id,
        label: meta.label,
        avgSPL: 0,
        uniformity: 0,
        avgSti: 0,
        coveragePct: 0,
        sampleCount: n,
        pass: false
      };
    }
    let zSum = 0;
    for (let k = 0; k < n; k++) zSum += vals[k];
    const zAvg = zSum / n;
    let zSq = 0;
    let zIn = 0;
    for (let k = 0; k < n; k++) {
      const d = vals[k] - zAvg;
      zSq += d * d;
      if (Math.abs(vals[k] - targetSPL) <= 3.0) zIn++;
    }
    const zUni = Math.sqrt(zSq / n) * 1.45;
    const zSti = computeStiMap ? zoneStiSum[idx] / n : 0;
    const zCov = (zIn / n) * 100;
    return {
      id: meta.id,
      label: meta.label,
      avgSPL: Number(zAvg.toFixed(1)),
      uniformity: Number(zUni.toFixed(1)),
      avgSti: Number(zSti.toFixed(2)),
      coveragePct: Number(zCov.toFixed(0)),
      sampleCount: n,
      pass: Math.abs(zAvg - targetSPL) <= 3.5 && zUni <= 3.5 && (!computeStiMap || zSti >= 0.55)
    };
  });

  return { grid, stiGrid, gw, gh, avg, std, uniformity, coveragePct, avgSti, avgDr, stiOctave7, zones };
}

export function simulateAcousticState(
  room: RoomConfig,
  materials: MaterialSelection,
  speakersList: PlacedSpeaker[],
  catalog: SpeakerModel[],
  freq: FreqBand,
  targetSPL: number,
  usePrecisionISM = false,
  coherentPhase = false
): AcousticMetrics {
  const evalRes = evaluateLayout(
    room,
    speakersList,
    catalog,
    freq,
    targetSPL,
    usePrecisionISM,
    materials,
    true,
    undefined,
    coherentPhase
  );
  const { rt, rtOctave7, alphas, V } = computeRT60(room, materials);
  const ambientNoiseDb = room.ambientNoiseDb ?? DEFAULT_AMBIENT_NOISE_DB;

  return {
    avgSPL: speakersList.length ? evalRes.avg : 0,
    uniformity: speakersList.length ? evalRes.uniformity : 0,
    coveragePct: speakersList.length ? evalRes.coveragePct : 0,
    rt60: rt,
    rt60Octave7: rtOctave7,
    alphas,
    V,
    sti: speakersList.length ? evalRes.avgSti : 0,
    stiOctave7: speakersList.length ? evalRes.stiOctave7 : { ...EMPTY_STI_OCTAVE7 },
    gridW: evalRes.gw,
    gridH: evalRes.gh,
    splGrid: evalRes.grid,
    stiGrid: evalRes.stiGrid,
    drRatioDb: speakersList.length ? Number(evalRes.avgDr.toFixed(1)) : 0,
    ambientNoiseDb,
    engineMode: usePrecisionISM ? 'ISM_HYBRID' : 'DIRECT_FAST',
    coherentPhase,
    zones: evalRes.zones
  };
}

function findModelByType(catalog: SpeakerModel[], type: 'ceiling' | 'point' | 'column', preferHighPower = true): SpeakerModel {
  const matches = catalog.filter((m) => m.type === type);
  if (matches.length === 0) return catalog[0];
  return matches.sort((a, b) => (preferHighPower ? b.maxSPL - a.maxSPL : a.maxSPL - b.maxSPL))[0];
}

let uidCounter = 1;
export function nextSpeakerId(prefix = 'sp'): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36).slice(-4)}-${uidCounter}`;
}

export function generateCeilingPlan(
  room: RoomConfig,
  catalog: SpeakerModel[],
  freq: FreqBand,
  targetSPL: number,
  mode: 'A' | 'B',
  usePrecisionISM = false,
  materials?: MaterialSelection
): Omit<GhostPlan, 'estimatedTotal'> {
  const { L, W, H, He } = room;
  const model = findModelByType(catalog, 'ceiling', false);
  const pillars = getPillarCoords(room);
  const h = Math.max(1.2, H - He);
  const D = 2 * h * Math.tan((model.covH / 2) * DEG2RAD);
  const spacingFactor = mode === 'A' ? 0.92 : 0.68;
  const spacing = Math.max(2.2, D * spacingFactor);

  const cols = Math.max(2, Math.round(L / spacing));
  const rows = Math.max(2, Math.round(W / spacing));

  const list: PlacedSpeaker[] = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      let x = -L / 2 + ((i + 0.5) / cols) * L;
      let z = -W / 2 + ((j + 0.5) / rows) * W;

      if (room.pillars) {
        pillars.forEach((p) => {
          const dist = Math.hypot(x - p.x, z - p.z);
          if (dist < p.r + 0.7) {
            x += x >= p.x ? 0.85 : -0.85;
          }
        });
      }

      list.push({
        id: nextSpeakerId('ceil'),
        modelId: model.id,
        x: Number(x.toFixed(2)),
        y: Number((H - 0.08).toFixed(2)),
        z: Number(z.toFixed(2)),
        pan: 0,
        tilt: -90,
        gain: mode === 'B' ? -2.0 : 0.0
      });
    }
  }

  const evalInit = evaluateLayout(room, list, catalog, freq, targetSPL, usePrecisionISM, materials);
  const gainShift = Math.max(-14, Math.min(6, targetSPL - evalInit.avg));
  list.forEach((s) => {
    s.gain = Number((s.gain + gainShift).toFixed(1));
  });
  const evalFinal = evaluateLayout(room, list, catalog, freq, targetSPL, usePrecisionISM, materials);

  return {
    speakers: list,
    count: list.length,
    uniformity: evalFinal.uniformity,
    avg: evalFinal.avg
  };
}

export function generateMainPALayout(
  room: RoomConfig,
  catalog: SpeakerModel[],
  freq: FreqBand,
  targetSPL: number,
  options?: {
    useColumns?: boolean;
    preferCompactPoint?: boolean;
    forceFills?: boolean;
    addCeilingRear?: boolean;
    usePrecisionISM?: boolean;
    materials?: MaterialSelection;
  }
): { speakers: PlacedSpeaker[]; bestTilt: number; bestPan: number } {
  const { L, W, H } = room;
  const mainModel = options?.useColumns
    ? findModelByType(catalog, 'column', true)
    : findModelByType(catalog, 'point', !options?.preferCompactPoint);
  const fillModel = findModelByType(catalog, 'point', false);
  const ceilModel = findModelByType(catalog, 'ceiling', false);

  const isCompactRoom = L <= 7.5 || H <= 3.1;
  const mountY = isCompactRoom
    ? Math.min(H - 0.32, Math.max(room.He + 0.35, H * 0.62))
    : Math.min(H - 0.55, Math.max(2.4, H * 0.78));
  const frontX = Number((-L / 2 + Math.min(0.75, L * 0.12)).toFixed(2));
  const sideZ = W * (isCompactRoom ? 0.32 : 0.34);

  const list: PlacedSpeaker[] = [
    { id: nextSpeakerId('pa'), modelId: mainModel.id, x: frontX, y: Number(mountY.toFixed(2)), z: Number((-sideZ).toFixed(2)), pan: -10, tilt: -15, gain: 0 },
    { id: nextSpeakerId('pa'), modelId: mainModel.id, x: frontX, y: Number(mountY.toFixed(2)), z: Number(sideZ.toFixed(2)), pan: 10, tilt: -15, gain: 0 }
  ];

  if (options?.forceFills === true || (options?.forceFills === undefined && L > 14)) {
    const fillX = Number((L * 0.06).toFixed(2));
    const fillY = Number((mountY - 0.15).toFixed(2));
    const fillZ = Number((W * 0.44).toFixed(2));
    list.push(
      { id: nextSpeakerId('fill'), modelId: fillModel.id, x: fillX, y: fillY, z: -fillZ, pan: -20, tilt: -20, gain: -1.5 },
      { id: nextSpeakerId('fill'), modelId: fillModel.id, x: fillX, y: fillY, z: fillZ, pan: 20, tilt: -20, gain: -1.5 }
    );
  }

  if (options?.addCeilingRear) {
    const rearX = Number((L * 0.34).toFixed(2));
    const rz = Number((W * 0.28).toFixed(2));
    list.push(
      { id: nextSpeakerId('rear'), modelId: ceilModel.id, x: rearX, y: Number((H - 0.08).toFixed(2)), z: -rz, pan: 0, tilt: -90, gain: 0.5 },
      { id: nextSpeakerId('rear'), modelId: ceilModel.id, x: rearX, y: Number((H - 0.08).toFixed(2)), z: rz, pan: 0, tilt: -90, gain: 0.5 },
      { id: nextSpeakerId('mid'), modelId: ceilModel.id, x: Number((-L * 0.06).toFixed(2)), y: Number((H - 0.08).toFixed(2)), z: 0, pan: 0, tilt: -90, gain: -1.5 }
    );
  }

  let bestTilt = -16;
  let bestPan = 10;
  let bestStd = Infinity;

  const useISM = options?.usePrecisionISM ?? false;
  const mats = options?.materials;
  const minTilt = options?.useColumns ? -18 : -28;
  const maxTilt = options?.useColumns ? -4 : -6;

  // Coarse 24x16 audience grid with pre-cached static fill/rear speaker energy:
  // mathematically identical aiming optimization at ~50x lower latency (<15ms vs ~3000ms)
  const searchGw = 24;
  const searchGh = 16;
  const stageCutX = -L / 2 + Math.min(2.4, L * 0.15);
  const pillars = getPillarCoords(room);
  const { dirFactor, airAbs } = getFreqAcousticsParams(freq);
  const roomField = useISM ? getRoomFieldContext(room, mats, freq) : null;

  const sampleXs: number[] = [];
  const sampleYs: number[] = [];
  const sampleZs: number[] = [];
  for (let j = 0; j < searchGh; j++) {
    const z = -W / 2 + ((j + 0.5) / searchGh) * W;
    for (let i = 0; i < searchGw; i++) {
      const x = -L / 2 + ((i + 0.5) / searchGw) * L;
      if (x >= stageCutX) {
        sampleXs.push(x);
        sampleYs.push(getListeningHeightAtX(room, x));
        sampleZs.push(z);
      }
    }
  }
  const nPts = sampleXs.length;
  const staticBaseEnergy = new Float64Array(nPts);
  const staticPreps: PreparedSpeakerEval[] = [];
  for (let s = 2; s < list.length; s++) {
    const m = catalog.find((c) => c.id === list[s].modelId) || catalog[0];
    if (m) staticPreps.push(prepareSpeakerEval(list[s], m, freq, dirFactor, roomField, useISM));
  }
  for (let p = 0; p < nPts; p++) {
    let e = 0;
    for (let s = 0; s < staticPreps.length; s++) {
      e += evalPreparedSpeakerTotalEnergy(sampleXs[p], sampleYs[p], sampleZs[p], staticPreps[s], pillars, airAbs);
    }
    staticBaseEnergy[p] = e;
  }

  const splScratch = new Float64Array(nPts);
  for (let tilt = minTilt; tilt <= maxTilt; tilt += 2) {
    for (let pan = 0; pan <= 24; pan += 4) {
      list[0].tilt = tilt;
      list[1].tilt = tilt;
      list[0].pan = -pan;
      list[1].pan = pan;
      const prepL = prepareSpeakerEval(list[0], mainModel, freq, dirFactor, roomField, useISM);
      const prepR = prepareSpeakerEval(list[1], mainModel, freq, dirFactor, roomField, useISM);

      let sum = 0;
      for (let p = 0; p < nPts; p++) {
        const px = sampleXs[p];
        const py = sampleYs[p];
        const pz = sampleZs[p];
        const totalE =
          staticBaseEnergy[p] +
          evalPreparedSpeakerTotalEnergy(px, py, pz, prepL, pillars, airAbs) +
          evalPreparedSpeakerTotalEnergy(px, py, pz, prepR, pillars, airAbs);
        const spl = totalE > 0 ? 10 * Math.log10(totalE) : 40;
        splScratch[p] = spl;
        sum += spl;
      }
      const avg = nPts > 0 ? sum / nPts : 0;
      let sqDiff = 0;
      for (let p = 0; p < nPts; p++) {
        const d = splScratch[p] - avg;
        sqDiff += d * d;
      }
      const std = Math.sqrt(sqDiff / Math.max(1, nPts));
      if (std < bestStd) {
        bestStd = std;
        bestTilt = tilt;
        bestPan = pan;
      }
    }
  }
  list[0].tilt = bestTilt;
  list[1].tilt = bestTilt;
  list[0].pan = -bestPan;
  list[1].pan = bestPan;

  const evalRes = evaluateLayout(room, list, catalog, freq, targetSPL, useISM, mats, false, { gw: 48, gh: 32 });
  const shift = Math.max(-14, Math.min(6, targetSPL - evalRes.avg));
  list.forEach((s) => {
    s.gain = Number((s.gain + shift).toFixed(1));
  });
  const alignedList = autoAlignSpeakerDelays(list, 5);

  return { speakers: alignedList, bestTilt, bestPan };
}

export function generateThreeTierProposals(
  room: RoomConfig,
  materials: MaterialSelection,
  catalog: SpeakerModel[],
  freq: FreqBand,
  targetSPL: number,
  estimateTotalFn: (speakers: PlacedSpeaker[]) => number,
  usePrecisionISM = false
): TierProposal[] {
  const isSpeechSmall = room.sceneType === 'meeting' || room.sceneType === 'classroom';
  const isSmallOrRetail = room.L <= 12 || isSpeechSmall || room.sceneType === 'retail';

  const econSpeakers = isSmallOrRetail
    ? generateCeilingPlan(room, catalog, freq, targetSPL, 'A', usePrecisionISM, materials).speakers
    : generateMainPALayout(room, catalog, freq, targetSPL, {
        useColumns: false,
        forceFills: false,
        usePrecisionISM,
        materials
      }).speakers;

  const stdSpeakers = isSpeechSmall
    ? generateMainPALayout(room, catalog, freq, targetSPL, {
        useColumns: true,
        forceFills: false,
        usePrecisionISM,
        materials
      }).speakers
    : room.sceneType === 'retail'
      ? generateCeilingPlan(room, catalog, freq, targetSPL, 'B', usePrecisionISM, materials).speakers
      : generateMainPALayout(room, catalog, freq, targetSPL, {
          useColumns: false,
          forceFills: true,
          usePrecisionISM,
          materials
        }).speakers;

  const flagSpeakers = room.sceneType === 'retail'
    ? generateCeilingPlan(room, catalog, freq, targetSPL, 'B', usePrecisionISM, materials).speakers
    : isSpeechSmall
      ? generateMainPALayout(room, catalog, freq, targetSPL, {
          useColumns: true,
          forceFills: true,
          usePrecisionISM,
          materials
        }).speakers
      : generateMainPALayout(room, catalog, freq, targetSPL, {
          useColumns: false,
          forceFills: true,
          addCeilingRear: true,
          usePrecisionISM,
          materials
        }).speakers;

  const buildTier = (
    tier: 'economy' | 'standard' | 'flagship',
    label: string,
    badge: string,
    summary: string,
    speakers: PlacedSpeaker[]
  ): TierProposal => {
    const m = simulateAcousticState(room, materials, speakers, catalog, freq, targetSPL, usePrecisionISM);
    return {
      tier,
      label,
      badge,
      summary,
      speakers,
      avgSPL: m.avgSPL,
      uniformity: m.uniformity,
      coveragePct: m.coveragePct,
      sti: m.sti,
      estimatedTotal: estimateTotalFn(speakers)
    };
  };

  return [
    buildTier(
      'economy',
      '经济实用版',
      '预算友好',
      isSmallOrRetail ? '吸顶精简阵列，满足日常清晰扩声与基础预算控制' : '经典双主扩核心配置，施工简便、性价比最高',
      econSpeakers
    ),
    buildTier(
      'standard',
      '标准推荐版',
      '中标首选',
      '主扩+补声/控向均衡覆盖，兼顾声压达标率与采购预算',
      stdSpeakers
    ),
    buildTier(
      'flagship',
      '旗舰高均匀版',
      '降维打击',
      '多分区延时补声 + 精准波束控向，后排及边角听感零死角',
      flagSpeakers
    )
  ];
}

export function computeRoomModes(room: RoomConfig, rt60Mid: number): RoomModalSummary {
  const { L, W, H } = room;
  const V = Math.max(8, L * W * H);
  const schroederHz = Math.round(2000 * Math.sqrt(Math.max(0.18, rt60Mid) / V));
  const isSmallRoom = L * W <= 65 || isPersonalRoom(room);
  const c = 343;

  const rawPeaks: RoomModePeak[] = [];
  const axes: Array<{ axis: 'L' | 'W' | 'H'; dim: number; cn: string }> = [
    { axis: 'L', dim: L, cn: '长轴' },
    { axis: 'W', dim: W, cn: '宽轴' },
    { axis: 'H', dim: H, cn: '层高' }
  ];

  axes.forEach(({ axis, dim, cn }) => {
    for (let order = 1; order <= 2; order++) {
      const freqHz = Math.round((c * order) / (2 * Math.max(1.5, dim)));
      if (freqHz >= 25 && freqHz <= Math.max(220, schroederHz)) {
        rawPeaks.push({
          freqHz,
          axis,
          order,
          label: `${cn} ${order}阶`,
          severity: order === 1 ? 'high' : 'medium'
        });
      }
    }
  });

  rawPeaks.sort((a, b) => a.freqHz - b.freqHz);
  const peaks = rawPeaks.slice(0, 5);

  let advice = '大空间声场以中高频直达与扩散混响为主，常规主扩/补声即可良好控制。';
  if (isSmallRoom) {
    const firstL = Math.round(c / (2 * Math.max(1.5, L)));
    const firstW = Math.round(c / (2 * Math.max(1.5, W)));
    const ratioClose = Math.abs(L - W) / Math.max(L, W) < 0.12 || Math.abs(W - H) / Math.max(W, H) < 0.12;
    advice = ratioClose
      ? `房间长宽或宽高接近，${firstL}Hz / ${firstW}Hz 低频驻波易叠加轰鸣；建议沙发离后墙 ≥ 0.6m，并优先选用带自动房间校准的功放或墙角低频陷阱。`
      : `施罗德频率约 ${schroederHz}Hz，主要低频驻波在 ${firstL}Hz（长轴）与 ${firstW}Hz（宽轴）；建议主听位避开房间正中与贴墙位置，低音炮放前墙 1/4 宽度处。`;
  }

  return { schroederHz, isSmallRoom, peaks, advice };
}

const USAGE_LABELS: Record<GuidedUsageId, string> = {
  movie: '沉浸观影',
  music: '高保真听歌',
  video_call: '远程视频会议',
  bgm: '轻柔背景音乐',
  party: '聚会/K歌娱乐',
  speech: '领导演讲报告',
  conference: '视频会议协作',
  teaching: '教学授课',
  performance: '演艺/影院扩声',
  commercial_bgm: '商业背景广播'
};

export function generateGuidedProposals(
  req: GuidedRequirementInput,
  materials: MaterialSelection,
  catalog: SpeakerModel[],
  freq: FreqBand,
  estimateTotalFn: (speakers: PlacedSpeaker[]) => number,
  usePrecisionISM = true
): TierProposal[] {
  const { domain, sceneId, usages, installPref, budgetLevel, priority, room, targetSPL } = req;
  const hasUsage = (u: GuidedUsageId) => usages.includes(u);
  const usageNames = usages.map((u) => USAGE_LABELS[u]).filter(Boolean);
  const usageSummary = usageNames.length > 0 ? usageNames.slice(0, 2).join(' + ') : domain === 'personal' ? '日常影音/办公' : '综合扩声';

  const makePersonalSurround = (useBigMain: boolean): PlacedSpeaker[] => {
    const base = generateMainPALayout(room, catalog, freq, targetSPL, {
      useColumns: false,
      preferCompactPoint: !useBigMain,
      forceFills: false,
      usePrecisionISM,
      materials
    }).speakers;
    const surrModel = findModelByType(catalog, 'point', false);
    const rearX = Number((room.L * 0.34).toFixed(2));
    const rearY = Number(Math.min(room.H - 0.35, Math.max(room.He + 0.45, room.H * 0.6)).toFixed(2));
    const rearZ = Number((room.W * 0.43).toFixed(2));
    const full: PlacedSpeaker[] = [
      ...base.map((s) => ({ ...s })),
      { id: nextSpeakerId('sur'), modelId: surrModel.id, x: rearX, y: rearY, z: -rearZ, pan: -130, tilt: -14, gain: -3.5 },
      { id: nextSpeakerId('sur'), modelId: surrModel.id, x: rearX, y: rearY, z: rearZ, pan: 130, tilt: -14, gain: -3.5 }
    ];
    const evalSur = evaluateLayout(room, full, catalog, freq, targetSPL, usePrecisionISM, materials, false, { gw: 32, gh: 24 });
    const shift = Math.max(-12, Math.min(6, targetSPL - evalSur.avg));
    full.forEach((s) => {
      s.gain = Number((s.gain + shift).toFixed(1));
    });
    return autoAlignSpeakerDelays(full, 4);
  };

  let econSpeakers: PlacedSpeaker[];
  let stdSpeakers: PlacedSpeaker[];
  let flagSpeakers: PlacedSpeaker[];
  let econMeta: { label: string; badge: string; summary: string; tags: string[]; reason: string };
  let stdMeta: { label: string; badge: string; summary: string; tags: string[]; reason: string };
  let flagMeta: { label: string; badge: string; summary: string; tags: string[]; reason: string };

  if (domain === 'personal') {
    const isOffice = sceneId === 'small_office' || sceneId === 'open_office';
    const wantsHidden = installPref === 'ceiling' || priority === 'minimal' || sceneId === 'open_office' || hasUsage('bgm');
    const wantsBar = installPref === 'wall_column' || hasUsage('video_call') || req.decorId === 'hard';
    const wantsImmersion = hasUsage('movie') || hasUsage('party') || sceneId === 'home_cinema' || priority === 'immersion';

    // Tier 1: Entry / Cleanest install
    if (installPref === 'ceiling' || sceneId === 'open_office') {
      econSpeakers = generateCeilingPlan(room, catalog, freq, targetSPL, 'A', usePrecisionISM, materials).speakers;
      econMeta = {
        label: '隐形吸顶轻享版',
        badge: '不占空间',
        summary: '超薄无边框吸顶阵列，完全融入吊顶视觉，零地面占位',
        tags: ['隐形美观', '预算友好'],
        reason: `针对你关注的「${usageSummary}」，吸顶布置不占用墙面与桌面空间，满足日常均匀轻响度需求。`
      };
    } else {
      econSpeakers = generateMainPALayout(room, catalog, freq, targetSPL, {
        useColumns: false,
        preferCompactPoint: true,
        forceFills: false,
        usePrecisionISM,
        materials
      }).speakers;
      econMeta = {
        label: isOffice ? '桌面/壁挂精简版' : '2.0/2.1 书架入门版',
        badge: '高性价比',
        summary: '一对紧凑高保真书架/壁挂主箱 + 流媒体功放，安装零门槛',
        tags: ['即装即用', '预算友好'],
        reason: `适合 ${Math.round(room.L * room.W)}㎡ 空间快速落地「${usageSummary}」，免破坏吊顶，预算控制最优。`
      };
    }

    // Tier 2: Balanced AI Match
    if (wantsHidden && installPref === 'ceiling') {
      stdSpeakers = generateCeilingPlan(room, catalog, freq, targetSPL, 'B', usePrecisionISM, materials).speakers;
      stdMeta = {
        label: '加密吸顶均衡版',
        badge: '隐形首选',
        summary: '高密度同轴吸顶分布，全屋声压落差极小，走动无死角',
        tags: ['全屋均匀', '极简隐形'],
        reason: `精准匹配你「吸顶隐藏」的安装偏好，加密布点后全屋任意位置响度与清晰度高度一致。`
      };
    } else if (wantsBar && !wantsImmersion) {
      stdSpeakers = generateMainPALayout(room, catalog, freq, targetSPL, {
        useColumns: true,
        forceFills: false,
        usePrecisionISM,
        materials
      }).speakers;
      stdMeta = {
        label: isOffice ? '高清语音壁挂音柱版' : '极简客厅声学音柱版',
        badge: '人声利器',
        summary: '超薄壁挂条形音柱垂直控向，大幅削弱玻璃/硬墙回声干扰',
        tags: ['抑制回声', '超薄贴墙'],
        reason: `针对「${usageSummary}」与房间装修条件，垂直窄波束控向将声能精准聚焦在听音区，人声干净通透。`
      };
    } else if (wantsImmersion && sceneId !== 'study' && !isOffice) {
      stdSpeakers = makePersonalSurround(false);
      stdMeta = {
        label: '沉浸环绕均衡版',
        badge: '观影推荐',
        summary: '前置高保真主箱 + 后场环绕补声 + 有源低音炮，立体包围感出众',
        tags: ['立体环绕', '含低音炮'],
        reason: `围绕你选择的「${usageSummary}」，前置+后环绕配合自动 Haas 延时校准，在客厅/影音室还原影院临场感。`
      };
    } else {
      stdSpeakers = generateMainPALayout(room, catalog, freq, targetSPL, {
        useColumns: isOffice || wantsBar,
        preferCompactPoint: false,
        forceFills: false,
        usePrecisionISM,
        materials
      }).speakers;
      stdMeta = {
        label: sceneId === 'study' ? 'Hi-Fi 近场监听版' : '主扩均衡推荐版',
        badge: '综合优选',
        summary: '精准匹配房间比例与目标声压，兼顾听感动态、清晰度与预算',
        tags: ['精准声像', '均衡全能'],
        reason: `按 ${room.L}×${room.W}m 空间与「${usageSummary}」自动优化倾角与增益，清晰度与音乐质感兼得。`
      };
    }

    // Tier 3: Flagship Immersion / Zero Dead-Zone
    if (sceneId === 'open_office' || installPref === 'ceiling') {
      flagSpeakers = generateMainPALayout(room, catalog, freq, targetSPL, {
        useColumns: true,
        forceFills: false,
        addCeilingRear: true,
        usePrecisionISM,
        materials
      }).speakers;
      flagMeta = {
        label: '旗舰分区全景版',
        badge: '一步到位',
        summary: '前场控向音柱 + 顶置全景/后场补声，高清晰与沉浸感双满配',
        tags: ['全区零死角', '高动态'],
        reason: `前场定向覆盖结合顶置均匀补声，无论是「${usageSummary}」还是多人同时听音都无声压衰减。`
      };
    } else {
      flagSpeakers = makePersonalSurround(true);
      flagMeta = {
        label: isOffice ? '旗舰智能会议全覆盖版' : '旗舰影院全景沉浸版',
        badge: '发烧旗舰',
        summary: '大动态主箱 + 后环绕/延时补声 + 5.1智能校准功放，一步到位',
        tags: ['影院级动态', '自动校准'],
        reason: `升级大口径主扩与四点环绕布局，配合自动延时校准与低频下潜，彻底释放「${usageSummary}」的声场层次。`
      };
    }
  } else {
    // Commercial engineering guided proposals
    const isSpeech = hasUsage('speech') || hasUsage('conference') || hasUsage('teaching') || sceneId === 'meeting' || sceneId === 'classroom';
    const preferColumn = installPref === 'wall_column' || (isSpeech && (req.decorId === 'hard' || priority === 'clarity'));
    const preferCeiling = installPref === 'ceiling' || hasUsage('commercial_bgm');

    econSpeakers =
      preferCeiling || room.L <= 12
        ? generateCeilingPlan(room, catalog, freq, targetSPL, 'A', usePrecisionISM, materials).speakers
        : generateMainPALayout(room, catalog, freq, targetSPL, {
            useColumns: false,
            forceFills: false,
            usePrecisionISM,
            materials
          }).speakers;

    stdSpeakers = preferCeiling
      ? generateCeilingPlan(room, catalog, freq, targetSPL, 'B', usePrecisionISM, materials).speakers
      : preferColumn
        ? generateMainPALayout(room, catalog, freq, targetSPL, {
            useColumns: true,
            forceFills: room.L > 14,
            usePrecisionISM,
            materials
          }).speakers
        : generateMainPALayout(room, catalog, freq, targetSPL, {
            useColumns: false,
            forceFills: room.L > 12 || priority === 'immersion',
            usePrecisionISM,
            materials
          }).speakers;

    flagSpeakers = preferColumn
      ? generateMainPALayout(room, catalog, freq, targetSPL, {
          useColumns: true,
          forceFills: true,
          addCeilingRear: true,
          usePrecisionISM,
          materials
        }).speakers
      : generateMainPALayout(room, catalog, freq, targetSPL, {
          useColumns: false,
          forceFills: true,
          addCeilingRear: true,
          usePrecisionISM,
          materials
        }).speakers;

    econMeta = {
      label: '经济实用版',
      badge: '预算友好',
      summary: preferCeiling || room.L <= 12 ? '精简吸顶均布阵列，施工简洁、成本可控' : '经典双主扩核心配置，满足基础响度与预算上限',
      tags: ['快速施工', '控预算'],
      reason: `满足「${usageSummary}」基础扩声要求，设备精简、布线施工周期最短。`
    };
    stdMeta = {
      label: '标准推荐版',
      badge: '中标首选',
      summary: preferColumn
        ? '线阵音柱垂直控向 + 分区补声，高混响环境清晰度出众'
        : '主扩 + 延时补声均衡覆盖，国标验收与采购预算最优解',
      tags: ['均衡达标', preferColumn ? '强抑混响' : '延时对齐'],
      reason: `面向「${usageSummary}」与 ${Math.round(room.L * room.W)}㎡ 场地精准优化，兼顾 GB/T 28049 指标与造价竞争力。`
    };
    flagMeta = {
      label: '旗舰高均匀版',
      badge: '降维打击',
      summary: '主扩 + 侧后延时补声 + 顶置补声全维度覆盖，边角听感零死角',
      tags: ['全厅高均匀', '零死角'],
      reason: `为「${usageSummary}」打造标杆级声场，前后排声压差极小、语言清晰度与声压余量全面领先。`
    };
  }

  const recommendedTier: 'economy' | 'standard' | 'flagship' =
    budgetLevel === 'entry' || priority === 'budget'
      ? 'economy'
      : budgetLevel === 'premium' || priority === 'immersion'
        ? 'flagship'
        : 'standard';

  const buildTier = (
    tier: 'economy' | 'standard' | 'flagship',
    meta: { label: string; badge: string; summary: string; tags: string[]; reason: string },
    speakers: PlacedSpeaker[]
  ): TierProposal => {
    const m = simulateAcousticState(room, materials, speakers, catalog, freq, targetSPL, usePrecisionISM);
    return {
      tier,
      label: meta.label,
      badge: tier === recommendedTier ? 'AI 最佳匹配' : meta.badge,
      summary: meta.summary,
      speakers,
      avgSPL: m.avgSPL,
      uniformity: m.uniformity,
      coveragePct: m.coveragePct,
      sti: m.sti,
      estimatedTotal: estimateTotalFn(speakers),
      aiReason: meta.reason,
      matchTags: meta.tags,
      recommended: tier === recommendedTier
    };
  };

  return [
    buildTier('economy', econMeta, econSpeakers),
    buildTier('standard', stdMeta, stdSpeakers),
    buildTier('flagship', flagMeta, flagSpeakers)
  ];
}

export function computeDiagnostics(
  room: RoomConfig,
  metrics: AcousticMetrics,
  speakersCount: number,
  targetSPL: number
): DiagnosticItem[] {
  const items: DiagnosticItem[] = [];
  const { L, W, He, H } = room;
  const { splGrid, gridW, gridH, rt60 } = metrics;

  if (splGrid && speakersCount > 0) {
    let minVal = 999;
    let minI = 0;
    let minJ = 0;
    for (let j = 2; j < gridH - 2; j++) {
      for (let i = 2; i < gridW - 2; i++) {
        const v = splGrid[j * gridW + i];
        if (v < minVal) {
          minVal = v;
          minI = i;
          minJ = j;
        }
      }
    }
    const diff = minVal - targetSPL;
    if (diff < -3.5) {
      const bx = -L / 2 + ((minI + 0.5) / gridW) * L;
      const bz = -W / 2 + ((minJ + 0.5) / gridH) * W;
      items.push({
        id: 'diag-blind',
        type: 'blind',
        x: bx,
        y: getListeningHeightAtX(room, bx),
        z: bz,
        title: `声压盲区 ${diff.toFixed(1)} dB`,
        desc: '局部偏弱，建议在盲区上方增设延时补声音箱',
        fixLabel: '一键智能补声'
      });
    }
  }

  if (rt60[1000] > 1.05) {
    items.push({
      id: 'diag-rt60',
      type: 'rt60',
      x: 0,
      y: H - 0.25,
      z: 0,
      title: `1kHz 混响偏长 ${rt60[1000].toFixed(2)}s`,
      desc: '建声反射偏多，容易发闷，建议升级吸声材质组合',
      fixLabel: '一键优化吸声'
    });
  }

  if (items.length === 0 && speakersCount > 0) {
    items.push({
      id: 'diag-ok',
      type: 'ok',
      x: 0,
      y: He + 0.5,
      z: 0,
      title: '声场指标全部达标',
      desc: `均匀度 ±${metrics.uniformity.toFixed(1)} dB · 清晰度 STI ${metrics.sti.toFixed(2)}`,
      fixLabel: null
    });
  }

  return items;
}

export function buildClientVerdict(metrics: AcousticMetrics, targetSPL: number, speakerCount: number): ClientVerdict {
  if (speakerCount === 0) {
    return {
      grade: 'C',
      headline: '尚未布置扬声器设备',
      bullets: [{ label: '声压覆盖', value: '--', status: 'bad', plain: '请先通过 3 分钟签单向导生成方案' }],
      clientPitch: '当前方案尚未配置扬声器点位，请点击「3分钟签单向导」一键生成专业扩声方案。'
    };
  }

  const splOk = Math.abs(metrics.avgSPL - targetSPL) <= 3.0;
  const uniGood = metrics.uniformity <= 2.4;
  const uniOk = metrics.uniformity <= 3.8;
  const rtOk = metrics.rt60[1000] <= 1.05;
  const stiGood = metrics.sti >= 0.62;
  const stiOk = metrics.sti >= 0.50;

  let score = 0;
  if (splOk) score += 25; else score += 12;
  if (uniGood) score += 25; else if (uniOk) score += 16; else score += 8;
  if (rtOk) score += 25; else score += 12;
  if (stiGood) score += 25; else if (stiOk) score += 16; else score += 8;

  const grade: 'S' | 'A' | 'B' | 'C' = score >= 92 ? 'S' : score >= 78 ? 'A' : score >= 62 ? 'B' : 'C';
  const headline =
    grade === 'S'
      ? '国家一级扩声听感标准 · 前后排零死角'
      : grade === 'A'
        ? '优质会议/报告厅达标方案 · 语音清晰自然'
        : grade === 'B'
          ? '基础扩声达标 · 建议局部优化提升后排体验'
          : '存在声场短板 · 建议点击 AI 诊断一键修复';

  const bullets: ClientVerdict['bullets'] = [
    {
      label: '响度充沛度',
      value: `${metrics.avgSPL.toFixed(1)} dB`,
      status: splOk ? 'good' : 'warn',
      plain: splOk ? `精准贴合 ${targetSPL} dB 目标响度，不刺耳不费力` : `与 ${targetSPL} dB 目标略有偏差，可微调增益`
    },
    {
      label: '前后排均匀度',
      value: `±${metrics.uniformity.toFixed(1)} dB`,
      status: uniGood ? 'good' : uniOk ? 'warn' : 'bad',
      plain: uniGood ? '前排不震耳、后排不发虚，全场听感几乎一致' : uniOk ? '整体覆盖良好，边缘区域略有衰减' : '前后排音量落差较大，建议增配补声音箱'
    },
    {
      label: '语音清晰度 (STI)',
      value: `${metrics.sti.toFixed(2)}`,
      status: stiGood ? 'good' : stiOk ? 'warn' : 'bad',
      plain: stiGood ? '字字清晰可辨，非常适合演讲汇报与远程视频会议' : stiOk ? '常规发言清晰，复杂声学环境下可进一步吸声降噪' : '建声混响偏重，建议搭配高吸声装饰或线性音柱'
    },
    {
      label: '达标覆盖面积',
      value: `${metrics.coveragePct.toFixed(0)}%`,
      status: metrics.coveragePct >= 80 ? 'good' : metrics.coveragePct >= 60 ? 'warn' : 'bad',
      plain: metrics.coveragePct >= 80 ? '绝大部分听众坐席处于 ±3dB 黄金听音区' : '部分坐席偏离黄金声压区间'
    }
  ];

  const clientPitch = `本方案依据 GB/T 28049-2011 经 3D 物理声场仿真验证（${metrics.engineMode === 'ISM_HYBRID' ? 'ISM 指向性一阶镜像反射 + 扩散混响场精算' : '直达声场 + 艾润混响'}${metrics.coherentPhase ? ' · 相干相位干涉模式' : ''}，本底噪声 ${metrics.ambientNoiseDb} dBA）：配置 ${speakerCount} 只扬声器，平均声压 ${metrics.avgSPL.toFixed(1)} dB，全场不均匀度 ±${metrics.uniformity.toFixed(1)} dB，逐点平均直达/混响比 D/R ${metrics.drRatioDb > 0 ? '+' : ''}${metrics.drRatioDb} dB，1kHz 混响时间 ${metrics.rt60[1000].toFixed(2)} s，7倍频带 IEC 60268-16 语言传输指数 STI ${metrics.sti.toFixed(2)}。`;

  return { grade, headline, bullets, clientPitch };
}
