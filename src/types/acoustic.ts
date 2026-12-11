export type SpeakerType = 'ceiling' | 'point' | 'column';
export type AppDomain = 'personal' | 'commercial';
export type FreqBand = '250' | '1000' | '4000' | 'A';
export type OctaveBand7 = 125 | 250 | 500 | 1000 | 2000 | 4000 | 8000;
export type CeilingType = 'flat' | 'baffle';
export type CameraViewMode = '2d' | '3d' | 'section';
export type TierKey = 'economy' | 'standard' | 'flagship';
export type GbStandardId = 'meeting_1' | 'meeting_2' | 'multi_1' | 'show_1';

export type GuidedUsageId =
  | 'movie'
  | 'music'
  | 'video_call'
  | 'bgm'
  | 'party'
  | 'speech'
  | 'conference'
  | 'teaching'
  | 'performance'
  | 'commercial_bgm';

export type InstallPreference = 'any' | 'ceiling' | 'wall_column' | 'stand_main';
export type BudgetLevel = 'entry' | 'balanced' | 'premium';
export type GuidedPriority = 'clarity' | 'immersion' | 'minimal' | 'budget';

export interface GuidedRequirementInput {
  domain: AppDomain;
  sceneId: string;
  usages: GuidedUsageId[];
  installPref: InstallPreference;
  budgetLevel: BudgetLevel;
  decorId: 'hard' | 'balanced' | 'acoustic';
  priority: GuidedPriority;
  room: RoomConfig;
  targetSPL: number;
}

export interface RoomModePeak {
  freqHz: number;
  axis: 'L' | 'W' | 'H';
  order: number;
  label: string;
  severity: 'high' | 'medium';
}

export interface RoomModalSummary {
  schroederHz: number;
  isSmallRoom: boolean;
  peaks: RoomModePeak[];
  advice: string;
}

export interface PolarDirectivityData {
  sourceFormat: 'CLF' | 'CSV' | 'CSV_HV';
  fileName: string;
  /** True ONLY when parsed from an externally uploaded polar measurement file */
  labCertified: boolean;
  verifiedAt: string;
  /** SHA-256 fingerprint of the uploaded raw file text for traceability */
  sha256?: string;
  /** Optional manufacturer datasheet or lab report reference */
  sourceNote?: string;
  angles: number[];
  /** Horizontal (or omnidirectional symmetric) off-axis attenuation in dB (<= 0) */
  attenuationDb: {
    250: number[];
    1000: number[];
    4000: number[];
  };
  /** Optional independent Vertical off-axis attenuation in dB (<= 0) */
  verticalAngles?: number[];
  verticalAttenuationDb?: {
    250: number[];
    1000: number[];
    4000: number[];
  };
}

export type BenchmarkSourceType = 'spl_meter' | 'ease5' | 'odeon' | 'cma_report';

export interface BenchmarkPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  measuredSPL: number | null;
  source: BenchmarkSourceType;
  note?: string;
}

export interface GbComplianceCheck {
  id: string;
  name: string;
  clause: string;
  measured: string;
  limit: string;
  pass: boolean;
}

export interface GbComplianceReport {
  standardId: GbStandardId;
  standardCode: string;
  standardName: string;
  shortName: string;
  passCount: number;
  totalCount: number;
  allPassed: boolean;
  checks: GbComplianceCheck[];
  verifyCode: string;
  engineMode: 'DIRECT_FAST' | 'ISM_HYBRID';
  measuredDataCoverage: string;
  allModelsMeasured: boolean;
}

export interface SpeakerModel {
  id: string;
  sku: string;
  name: string;
  type: SpeakerType;
  sensitivity: number;   // dB @ 1W/1m
  maxSPL: number;        // dB @ 1m
  nominalPower: number;  // dB over 1W
  rmsWatts: number;      // RMS power in Watts
  impedance: string;     // e.g. '8Ω' | '100V'
  covH: number;          // Horizontal coverage degrees
  covV: number;          // Vertical coverage degrees
  listPrice: number;     // 刊例价 (RMB)
  costPrice: number;     // 渠道成本价 (RMB)
  desc: string;
  polarData?: PolarDirectivityData;
}

export interface AuxiliaryProduct {
  id: string;
  sku: string;
  category: 'amp' | 'dsp' | 'mic' | 'rack' | 'cable';
  name: string;
  spec: string;
  channels?: number;
  wattsPerChannel?: number;
  unit: string;
  listPrice: number;
  costPrice: number;
}

export interface PlacedSpeaker {
  id: string;
  modelId: string;
  x: number;
  y: number;
  z: number;
  pan: number;
  tilt: number;
  gain: number;
  /** Optional DSP time-alignment delay in milliseconds (0-60 ms, default 0) */
  delayMs?: number;
}

export interface RoomConfig {
  L: number;
  W: number;
  H: number;
  He: number;
  ceilingType: CeilingType;
  pillars: boolean;
  sceneType?: string;
  /** Product entry domain: personal/office vs commercial engineering */
  domain?: AppDomain;
  /** Background ambient noise level in dBA (default 42 dBA for standard conference rooms) */
  ambientNoiseDb?: number;
  /** Audience tiered/raked floor slope angle in degrees (0 = flat, up to 15 deg) */
  seatingRakeDeg?: number;
}

export interface MaterialOption {
  id: string;
  name: string;
  alpha: { 250: number; 1000: number; 4000: number };
}

export interface MaterialSelection {
  ceiling: string;
  wall: string;
  floor: string;
}

export interface PillarCoord {
  x: number;
  z: number;
  r: number;
}

export interface ZoneMetric {
  id: 'front' | 'center' | 'rear' | 'sides';
  label: string;
  avgSPL: number;
  uniformity: number;
  avgSti: number;
  coveragePct: number;
  sampleCount: number;
  pass: boolean;
}

export interface AcousticMetrics {
  avgSPL: number;
  uniformity: number;
  coveragePct: number;
  rt60: { 250: number; 1000: number; 4000: number };
  rt60Octave7: Record<OctaveBand7, number>;
  alphas: { 250: number; 1000: number; 4000: number };
  V: number;
  sti: number;
  stiOctave7: Record<OctaveBand7, number>;
  gridW: number;
  gridH: number;
  splGrid: Float32Array | null;
  stiGrid: Float32Array | null;
  drRatioDb: number;
  ambientNoiseDb: number;
  engineMode: 'DIRECT_FAST' | 'ISM_HYBRID';
  coherentPhase: boolean;
  zones: ZoneMetric[];
}

export interface DiagnosticItem {
  id: string;
  type: 'blind' | 'rt60' | 'ok';
  x: number;
  y: number;
  z: number;
  title: string;
  desc: string;
  fixLabel: string | null;
}

export interface BomLineItem {
  id: string;
  category: 'speaker' | 'amp' | 'dsp' | 'mic' | 'rack' | 'cable' | 'service';
  categoryLabel: string;
  sku: string;
  name: string;
  spec: string;
  qty: number;
  unit: string;
  unitListPrice: number;
  unitCostPrice: number;
  remark: string;
}

export interface BomPricingConfig {
  discountPct: number;        // 100 = 刊例价不打折, 85 = 85折
  installFeePct: number;      // 安装调试费占比 %, default 12%
  includeMics: boolean;
  includeInstall: boolean;
  clientName: string;
  validityDays: number;
  overrides: Record<string, { qty?: number; unitListPrice?: number }>;
}

export interface SalesCard {
  name: string;
  title: string;
  phone: string;
  wechat: string;
  company: string;
}

export interface BrandConfig {
  id: string;
  brandName: string;
  brandSub: string;
  slogan: string;
  accentColor: string;
  logoDataUrl: string | null;
  salesCard: SalesCard;
}

export interface TierProposal {
  tier: TierKey;
  label: string;
  badge: string;
  summary: string;
  speakers: PlacedSpeaker[];
  avgSPL: number;
  uniformity: number;
  coveragePct: number;
  sti: number;
  estimatedTotal: number;
  /** AI-generated rationale tailored to user's guided requirement selections */
  aiReason?: string;
  /** Matched requirement tags highlighted on the proposal card */
  matchTags?: string[];
  /** True when this proposal is the top AI match for the user's selected priorities & budget */
  recommended?: boolean;
}

export interface GhostPlan {
  speakers: PlacedSpeaker[];
  count: number;
  uniformity: number;
  avg: number;
  estimatedTotal: number;
}

export interface ClientVerdict {
  grade: 'S' | 'A' | 'B' | 'C';
  headline: string;
  bullets: Array<{ label: string; value: string; status: 'good' | 'warn' | 'bad'; plain: string }>;
  clientPitch: string;
}

export interface SharePayload {
  v: number;
  projectName: string;
  clientName: string;
  createdAt: string;
  room: RoomConfig;
  materials: MaterialSelection;
  freq: FreqBand;
  targetSPL: number;
  speakers: PlacedSpeaker[];
  catalog: SpeakerModel[];
  discountPct: number;
  includeMics: boolean;
  includeInstall: boolean;
  installFeePct: number;
  overrides?: BomPricingConfig['overrides'];
  gbStandardId?: GbStandardId;
  usePrecisionISM?: boolean;
  coherentPhase?: boolean;
  brand: {
    brandName: string;
    brandSub: string;
    accentColor: string;
    salesCard: SalesCard;
  };
}
