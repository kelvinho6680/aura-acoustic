import type { FreqBand, PolarDirectivityData } from '../types/acoustic';

/**
 * Computes a real SHA-256 hex digest of raw uploaded file text using Web Crypto API.
 * Falls back to deterministic FNV-1a (explicitly prefixed) only if subtle crypto is unavailable.
 */
export async function computeTextSha256(rawText: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(rawText);
      const hashBuf = await crypto.subtle.digest('SHA-256', data);
      const bytes = Array.from(new Uint8Array(hashBuf));
      return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fall through
  }
  let hash = 2166136261;
  for (let i = 0; i < rawText.length; i++) {
    hash ^= rawText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv32-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function isLikelyBinaryText(rawText: string): boolean {
  const sampleLen = Math.min(rawText.length, 4096);
  if (sampleLen === 0) return false;
  let nonPrintable = 0;
  for (let i = 0; i < sampleLen; i++) {
    const code = rawText.charCodeAt(i);
    if (code === 0) return true;
    if (code < 9 || (code > 13 && code < 32)) {
      nonPrintable++;
    }
  }
  return nonPrintable / sampleLen > 0.08;
}

interface PolarRow {
  angle: number;
  b250: number;
  b1000: number;
  b4000: number;
}

function normalizeRows(rows: PolarRow[]): {
  angles: number[];
  b250: number[];
  b1000: number[];
  b4000: number[];
} {
  const byAngle = new Map<number, PolarRow>();
  for (const r of rows) {
    byAngle.set(r.angle, r);
  }
  const sorted = Array.from(byAngle.values()).sort((x, y) => x.angle - y.angle);
  return {
    angles: sorted.map((i) => i.angle),
    b250: sorted.map((i) => i.b250),
    b1000: sorted.map((i) => i.b1000),
    b4000: sorted.map((i) => i.b4000)
  };
}

/**
 * Parses externally supplied loudspeaker polar directivity data from:
 * 1) Dual-plane CSV: plane(H/V),angle(0~180),250Hz(dB),1000Hz(dB),4000Hz(dB)
 * 2) Single-plane CSV: angle(0~180),250Hz(dB),1000Hz(dB),4000Hz(dB)
 * 3) Standard ASCII CLF/polar text exports containing HORIZONTAL / VERTICAL section headers
 *
 * Rejects binary .cf2/.gll containers explicitly instead of producing fabricated results.
 */
export function parsePolarFile(
  rawText: string,
  fileName: string,
  sha256?: string,
  sourceNote?: string
): PolarDirectivityData {
  if (isLikelyBinaryText(rawText) || fileName.toLowerCase().endsWith('.gll')) {
    throw new Error(
      '检测到二进制 GLL/CF2 文件：浏览器引擎仅解析纯文本极坐标表。请先用免费官方工具 EASE GLL Viewer 或 CLF Viewer 导出水平/垂直极坐标文本 (.csv / .txt) 后再导入。'
    );
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  const hRows: PolarRow[] = [];
  const vRows: PolarRow[] = [];
  let activeSection: 'H' | 'V' = 'H';
  let sawClfSectionHeader = false;
  let sawExplicitPlaneCol = false;

  const normDb = (v: number) => {
    // Accept either negative attenuation (e.g. -6 dB) or positive loss (e.g. 6 dB)
    const val = v > 0.5 ? -v : Math.max(-36, Math.min(0, v));
    return Number(val.toFixed(2));
  };

  for (const line of lines) {
    const upper = line.toUpperCase();

    // Detect CLF ASCII or section headers
    if (/^(\[)?(HORIZONTAL|H-PLANE|H_PLANE|水平)/.test(upper) && !/^[HV][,\t;\s]+\d/.test(upper)) {
      activeSection = 'H';
      sawClfSectionHeader = true;
      continue;
    }
    if (/^(\[)?(VERTICAL|V-PLANE|V_PLANE|垂直)/.test(upper) && !/^[HV][,\t;\s]+\d/.test(upper)) {
      activeSection = 'V';
      sawClfSectionHeader = true;
      continue;
    }

    const tokens = line.split(/[,\t;\s]+/).filter(Boolean);
    if (tokens.length < 2) continue;

    // Check dual-plane format: H, 0, 0, 0, 0  OR  V, 30, -2.1, -4.5, -7.8
    const firstUpper = tokens[0].toUpperCase();
    let targetPlane: 'H' | 'V' = activeSection;
    let numStartIdx = 0;

    if (
      firstUpper === 'H' ||
      firstUpper === 'HORIZONTAL' ||
      firstUpper === '水平'
    ) {
      targetPlane = 'H';
      numStartIdx = 1;
      sawExplicitPlaneCol = true;
    } else if (
      firstUpper === 'V' ||
      firstUpper === 'VERTICAL' ||
      firstUpper === '垂直'
    ) {
      targetPlane = 'V';
      numStartIdx = 1;
      sawExplicitPlaneCol = true;
    } else if (/^[a-zA-Z\u4e00-\u9fa5]/.test(tokens[0])) {
      // Skip non-numeric header/metadata lines
      continue;
    }

    const nums = tokens.slice(numStartIdx).map((v) => parseFloat(v));
    if (nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
      const ang = Number(Math.max(0, Math.min(180, Math.abs(nums[0]))).toFixed(2));
      const d250 = normDb(nums[1]);
      const d1000 = nums.length >= 3 && Number.isFinite(nums[2]) ? normDb(nums[2]) : d250;
      const d4000 = nums.length >= 4 && Number.isFinite(nums[3]) ? normDb(nums[3]) : d1000;
      const row: PolarRow = { angle: ang, b250: d250, b1000: d1000, b4000: d4000 };
      if (targetPlane === 'V') {
        vRows.push(row);
      } else {
        hRows.push(row);
      }
    }
  }

  if (hRows.length < 3) {
    throw new Error(
      '未识别到足够的有效极坐标角度数据（至少需 3 个水平角度点）。请使用格式：angle,250Hz,1kHz,4kHz 或 H/V,angle,250Hz,1kHz,4kHz'
    );
  }

  const hNorm = normalizeRows(hRows);
  const hasValidV = vRows.length >= 3;
  const vNorm = hasValidV ? normalizeRows(vRows) : null;

  const lowerName = fileName.toLowerCase();
  const isClfExt = lowerName.endsWith('.cf1') || lowerName.endsWith('.cf2') || lowerName.endsWith('.clf');
  const sourceFormat: PolarDirectivityData['sourceFormat'] =
    isClfExt || sawClfSectionHeader ? 'CLF' : hasValidV || sawExplicitPlaneCol ? 'CSV_HV' : 'CSV';

  return {
    sourceFormat,
    fileName,
    labCertified: true,
    verifiedAt: new Date().toLocaleDateString('zh-CN'),
    sha256,
    sourceNote: sourceNote?.trim() || undefined,
    angles: hNorm.angles,
    attenuationDb: {
      250: hNorm.b250,
      1000: hNorm.b1000,
      4000: hNorm.b4000
    },
    ...(vNorm
      ? {
          verticalAngles: vNorm.angles,
          verticalAttenuationDb: {
            250: vNorm.b250,
            1000: vNorm.b1000,
            4000: vNorm.b4000
          }
        }
      : {})
  };
}

function interpolate1D(angs: number[], arr: number[], angleDeg: number): number {
  if (!arr || arr.length === 0 || !angs || angs.length === 0) return 0;
  const a = Math.max(0, Math.min(180, Math.abs(angleDeg)));
  if (a <= angs[0]) return Math.abs(arr[0]);
  if (a >= angs[angs.length - 1]) return Math.abs(arr[angs.length - 1]);

  for (let i = 0; i < angs.length - 1; i++) {
    if (a >= angs[i] && a <= angs[i + 1]) {
      const span = Math.max(0.001, angs[i + 1] - angs[i]);
      const t = (a - angs[i]) / span;
      const db = arr[i] * (1 - t) + arr[i + 1] * t;
      return Math.abs(db);
    }
  }
  return Math.abs(arr[arr.length - 1]);
}

/**
 * Single source of truth for whether a speaker model carries usable externally-imported polar data.
 * Prevents stale metadata flags with empty angle arrays from displaying as "measured" while falling back to analytic math.
 */
export function hasUsableMeasuredPolar(polar?: PolarDirectivityData): polar is PolarDirectivityData {
  return Boolean(polar?.labCertified && Array.isArray(polar.angles) && polar.angles.length >= 3);
}

function downsamplePolarSeries(
  angles: number[],
  bands: { 250: number[]; 1000: number[]; 4000: number[] },
  maxPoints: number
): { angles: number[]; bands: { 250: number[]; 1000: number[]; 4000: number[] } } {
  const n = angles.length;
  const round1 = (v: number) => Number(v.toFixed(1));
  if (n <= maxPoints) {
    return {
      angles: angles.map((a) => Number(a.toFixed(1))),
      bands: {
        250: bands[250].map(round1),
        1000: bands[1000].map(round1),
        4000: bands[4000].map(round1)
      }
    };
  }
  const indices: number[] = [];
  for (let k = 0; k < maxPoints; k++) {
    const idx = Math.round((k * (n - 1)) / (maxPoints - 1));
    if (indices[indices.length - 1] !== idx) indices.push(idx);
  }
  return {
    angles: indices.map((i) => Number(angles[i].toFixed(1))),
    bands: {
      250: indices.map((i) => round1(bands[250][i] ?? 0)),
      1000: indices.map((i) => round1(bands[1000][i] ?? 0)),
      4000: indices.map((i) => round1(bands[4000][i] ?? 0))
    }
  };
}

/**
 * Compacts real imported polar data for H5 URL / QR sharing while preserving actual measured H/V curves.
 */
export function compactPolarForShare(polar: PolarDirectivityData, maxPoints = 19): PolarDirectivityData | undefined {
  if (!hasUsableMeasuredPolar(polar)) return undefined;
  const h = downsamplePolarSeries(polar.angles, polar.attenuationDb, maxPoints);
  const hasV = Boolean(
    polar.verticalAngles &&
      polar.verticalAttenuationDb &&
      polar.verticalAngles.length >= 3
  );
  const v =
    hasV && polar.verticalAngles && polar.verticalAttenuationDb
      ? downsamplePolarSeries(polar.verticalAngles, polar.verticalAttenuationDb, maxPoints)
      : null;

  return {
    sourceFormat: polar.sourceFormat,
    fileName: polar.fileName,
    labCertified: true,
    verifiedAt: polar.verifiedAt,
    ...(polar.sha256 ? { sha256: polar.sha256.slice(0, 16) } : {}),
    angles: h.angles,
    attenuationDb: h.bands,
    ...(v
      ? {
          verticalAngles: v.angles,
          verticalAttenuationDb: v.bands
        }
      : {})
  };
}

/**
 * Interpolates attenuation loss (positive dB loss >= 0) at any off-axis angle 0..180 deg
 */
export function interpolatePolarLoss(
  polar: PolarDirectivityData,
  angleDeg: number,
  freqKey: FreqBand
): number {
  const band = freqKey === '250' ? 250 : freqKey === '4000' ? 4000 : 1000;
  return interpolate1D(polar.angles, polar.attenuationDb[band], angleDeg);
}

/**
 * Interpolates 3D off-axis attenuation loss from horizontal & vertical polar planes.
 * Uses separable orthogonal directivity approximation when independent V-plane data is present:
 * Loss(thetaH, thetaV) = Loss_H(thetaH) + Loss_V(thetaV) (clamped to 36 dB).
 */
export function interpolatePolarLossHV(
  polar: PolarDirectivityData,
  angleH: number,
  angleV: number,
  covH: number,
  covV: number,
  freqKey: FreqBand
): number {
  const band = freqKey === '250' ? 250 : freqKey === '4000' ? 4000 : 1000;
  if (polar.verticalAngles && polar.verticalAttenuationDb && polar.verticalAngles.length >= 3) {
    const lossH = interpolate1D(polar.angles, polar.attenuationDb[band], angleH);
    const lossV = interpolate1D(polar.verticalAngles, polar.verticalAttenuationDb[band], angleV);
    return Math.min(36, lossH + lossV);
  }
  const aspectScale = covH / Math.max(15, covV);
  const eqOffAxis = Math.min(180, Math.sqrt(angleH * angleH + Math.pow(angleV * aspectScale, 2)));
  return interpolate1D(polar.angles, polar.attenuationDb[band], eqOffAxis);
}

/**
 * Exports a dual-plane (H/V) CSV template pre-filled with nominal mathematical values as formatting reference.
 * Users should replace the attenuation rows with actual manufacturer datasheet / anechoic measurements before importing.
 */
export function downloadPolarTemplateCsv(sku: string, covH: number, covV = 60): void {
  const halfH = Math.max(15, covH / 2);
  const halfV = Math.max(10, covV / 2);
  const calc = (ang: number, half: number, rearFloor: number) => {
    const ratio = ang / half;
    let loss = 6.0 * Math.pow(ratio, 1.85);
    if (ang > 90) loss += ((ang - 90) / 90) * 8.0;
    return -Number(Math.min(rearFloor, Math.max(0, loss)).toFixed(1));
  };

  const lines: string[] = [
    '# AURA 声场 · 原厂实测双平面 (H/V) 极坐标指向性导入模板',
    '# 使用说明：请将下方示例数字替换为音箱原厂消声室实测或 CLF/GLL Viewer 导出的 0-180° 离轴衰减 (dB，<=0)',
    'plane,angle_deg,250Hz_dB,1000Hz_dB,4000Hz_dB'
  ];

  for (let a = 0; a <= 180; a += 10) {
    lines.push(`H,${a},${calc(a, halfH * 1.35, 18)},${calc(a, halfH, 26)},${calc(a, halfH * 0.72, 32)}`);
  }
  for (let a = 0; a <= 180; a += 10) {
    lines.push(`V,${a},${calc(a, halfV * 1.35, 18)},${calc(a, halfV, 26)},${calc(a, halfV * 0.72, 32)}`);
  }

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sku}_polar_HV_template.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
