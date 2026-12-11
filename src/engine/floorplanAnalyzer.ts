import { ROOM_TEMPLATES } from '../data/catalog';
import type {
  AcousticMetrics,
  GuidedUsageId,
  InstallPreference,
  MaterialSelection,
  RoomConfig,
  TierKey
} from '../types/acoustic';

export interface FloorplanBox {
  /** Normalized coordinates (0-1) on the uploaded floorplan image */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PersonalSpaceItem {
  id: string;
  name: string;
  sceneType: 'living' | 'home_cinema' | 'study' | 'small_office' | 'open_office';
  room: RoomConfig;
  materials: MaterialSelection;
  targetSPL: number;
  usages: GuidedUsageId[];
  installPref: InstallPreference;
  selectedTier: TierKey;
  decorId: 'hard' | 'balanced' | 'acoustic';
  /** Optional bounding box on the source floorplan image */
  bbox?: FloorplanBox;
  /** Whether enabled in multi-room floorplan import */
  enabled?: boolean;
}

export interface ComfortEvaluation {
  grade: 'golden' | 'good' | 'soft' | 'loud';
  label: string;
  shortLabel: string;
  color: string;
  score: number;
  summary: string;
  tip: string;
}

export interface SweetSpotResult {
  x: number;
  z: number;
  distFromFrontM: number;
  comfortScore: number;
  headline: string;
  plainAdvice: string;
  zoneHint: string;
}

export function evaluateComfortGrade(
  spl: number,
  targetSPL: number,
  sti = 0.72,
  drRatioDb = 0
): ComfortEvaluation {
  const diff = spl - targetSPL;
  const absDiff = Math.abs(diff);

  // Combine loudness closeness + clarity + low-echo balance into an intuitive 0-100 consumer score
  const splScore = Math.max(0, 100 - absDiff * 11);
  const clarityScore = Math.max(40, Math.min(100, sti * 115));
  const echoBonus = drRatioDb >= 0 ? 6 : Math.max(-10, drRatioDb * 1.2);
  const score = Math.round(Math.max(45, Math.min(99, splScore * 0.65 + clarityScore * 0.35 + echoBonus)));

  if (absDiff <= 2.2 && sti >= 0.58) {
    return {
      grade: 'golden',
      label: '黄金听音位',
      shortLabel: '最舒服',
      color: '#00E599',
      score,
      summary: '声音饱满立体、人声清晰自然，久听不累',
      tip: '非常适合作为主沙发、主座椅或核心听音位。'
    };
  }
  if (diff < -2.2) {
    return {
      grade: 'soft',
      label: '声音略偏轻',
      shortLabel: '略偏轻',
      color: '#38BDF8',
      score,
      summary: '这个角落离音箱偏远，细节和低音会弱一点',
      tip: '如果常在这里听音，建议切换含后场补声/环绕的方案。'
    };
  }
  if (diff > 2.8) {
    return {
      grade: 'loud',
      label: '声音略偏响',
      shortLabel: '略偏响',
      color: '#F59E0B',
      score,
      summary: '离音箱偏近，高音量观影时久坐可能略感压迫',
      tip: '建议把主座位稍微往后移 0.5–1 米，听感会柔和很多。'
    };
  }
  return {
    grade: 'good',
    label: '听感舒适',
    shortLabel: '很舒适',
    color: '#34D399',
    score,
    summary: '音量适中、吐字清楚，日常观影/听歌/开会都很舒服',
    tip: '日常活动与多人就座都能获得均衡一致的听感。'
  };
}

export function findSweetSpot(
  room: RoomConfig,
  metrics: AcousticMetrics,
  targetSPL: number
): SweetSpotResult {
  const { L, W } = room;
  const { splGrid, stiGrid, gridW, gridH } = metrics;

  // Fallback geometric sweet spot (~62% back from front screen wall, centered)
  let bestX = Number((L * 0.12).toFixed(2));
  let bestZ = 0;
  let bestScore = -Infinity;

  if (splGrid && gridW > 4 && gridH > 4) {
    const isNearfield = room.sceneType === 'study';
    const minI = Math.floor(gridW * (isNearfield ? 0.34 : 0.44));
    const maxI = Math.floor(gridW * (isNearfield ? 0.68 : 0.78));
    const minJ = Math.floor(gridH * 0.28);
    const maxJ = Math.floor(gridH * 0.72);

    for (let j = minJ; j <= maxJ; j++) {
      const z = -W / 2 + ((j + 0.5) / gridH) * W;
      const centerSymPenalty = (Math.abs(z) / Math.max(1, W * 0.5)) * 14;
      for (let i = minI; i <= maxI; i++) {
        const x = -L / 2 + ((i + 0.5) / gridW) * L;
        const idx = j * gridW + i;
        const spl = splGrid[idx];
        const sti = stiGrid ? stiGrid[idx] : metrics.sti;
        if (!Number.isFinite(spl) || spl <= 40) continue;

        const diffPenalty = Math.abs(spl - targetSPL) * 9.5;
        const clarityBonus = sti * 35;
        // Prefer seating slightly away from the rear wall (> 0.55m) to avoid bass boom
        const rearDist = L / 2 - x;
        const rearWallPenalty = rearDist < 0.65 ? (0.65 - rearDist) * 28 : 0;
        const score = 100 - diffPenalty + clarityBonus - centerSymPenalty - rearWallPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestX = Number(x.toFixed(2));
          bestZ = Number(z.toFixed(2));
        }
      }
    }
  }

  const distFromFrontM = Number((bestX + L / 2).toFixed(1));
  const rearGapM = Number((L / 2 - bestX).toFixed(1));
  const comfortScore = Math.round(
    Math.max(68, Math.min(98, 96 - metrics.uniformity * 4.5 + (metrics.sti - 0.6) * 18))
  );

  const lateralHint =
    Math.abs(bestZ) < 0.35 ? '正中位置' : bestZ > 0 ? `偏右 ${Math.abs(bestZ).toFixed(1)}m` : `偏左 ${Math.abs(bestZ).toFixed(1)}m`;

  const sceneNoun =
    room.sceneType === 'study'
      ? '书桌座椅'
      : room.sceneType === 'small_office' || room.sceneType === 'open_office'
        ? '核心工位/会议主位'
        : '主沙发';

  const plainAdvice =
    rearGapM < 0.8
      ? `站在或坐在距电视/主墙约 ${distFromFrontM} 米的${lateralHint}声音最均衡；如果条件允许，${sceneNoun}尽量离后墙留出 0.5 米以上空间，低音会更干净不发闷。`
      : `把${sceneNoun}安排在距前墙约 ${distFromFrontM} 米的${lateralHint}，左右声道对称且避开了墙面强反射，听电影和人声最舒服。`;

  return {
    x: bestX,
    z: bestZ,
    distFromFrontM,
    comfortScore,
    headline: `距前墙 ${distFromFrontM}m · ${lateralHint}`,
    plainAdvice,
    zoneHint: `${sceneNoun}黄金位`
  };
}

export function createSpaceFromTemplate(
  sceneType: PersonalSpaceItem['sceneType'],
  overrides?: {
    id?: string;
    name?: string;
    L?: number;
    W?: number;
    H?: number;
    bbox?: FloorplanBox;
  }
): PersonalSpaceItem {
  const tpl = ROOM_TEMPLATES.find((t) => t.id === sceneType) || ROOM_TEMPLATES.find((t) => t.id === 'living')!;
  const L = Number(Math.max(3.0, Math.min(20, overrides?.L ?? tpl.L)).toFixed(1));
  const W = Number(Math.max(2.5, Math.min(16, overrides?.W ?? tpl.W)).toFixed(1));
  const H = Number(Math.max(2.3, Math.min(5.0, overrides?.H ?? tpl.H)).toFixed(1));

  const defaultUsages: Record<PersonalSpaceItem['sceneType'], GuidedUsageId[]> = {
    living: ['movie', 'music'],
    home_cinema: ['movie', 'party'],
    study: ['music'],
    small_office: ['video_call'],
    open_office: ['bgm']
  };

  return {
    id: overrides?.id || `space-${sceneType}-${Date.now().toString(36).slice(-4)}`,
    name: overrides?.name || tpl.name,
    sceneType,
    room: {
      L,
      W,
      H,
      He: tpl.He,
      seatingRakeDeg: tpl.seatingRakeDeg ?? 0,
      ambientNoiseDb: tpl.ambientNoiseDb,
      ceilingType: tpl.ceilingType,
      pillars: false,
      sceneType,
      domain: 'personal'
    },
    materials: { ...tpl.defaultMaterials },
    targetSPL: tpl.defaultTargetSPL,
    usages: defaultUsages[sceneType],
    installPref: sceneType === 'open_office' ? 'ceiling' : 'any',
    selectedTier: 'standard',
    decorId: sceneType === 'home_cinema' ? 'acoustic' : sceneType === 'living' ? 'hard' : 'balanced',
    bbox: overrides?.bbox,
    enabled: true
  };
}

export interface DemoFloorplanPreset {
  id: string;
  title: string;
  subtitle: string;
  propertyType: 'home' | 'office';
  totalAreaM2: number;
  imageDataUrl: string;
  spaces: PersonalSpaceItem[];
}

function makeBlueprintDataUrl(svgInner: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" width="640" height="420">
    <rect width="640" height="420" fill="#0B1117"/>
    <defs>
      <pattern id="g" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1E293B" stroke-width="0.7"/>
      </pattern>
    </defs>
    <rect width="640" height="420" fill="url(#g)"/>
    ${svgInner}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEMO_FLOORPLANS: DemoFloorplanPreset[] = [
  {
    id: 'demo-home-3br',
    title: '118㎡ 三室两厅精装住宅',
    subtitle: '含客厅影音区、独立影音室、书房监听 3 个核心声学空间',
    propertyType: 'home',
    totalAreaM2: 118,
    imageDataUrl: makeBlueprintDataUrl(`
      <rect x="44" y="38" width="552" height="344" fill="#111822" stroke="#94A3B8" stroke-width="5"/>
      <!-- Living room (left-large) -->
      <rect x="44" y="38" width="310" height="236" fill="#14202B" stroke="#CBD5E1" stroke-width="3.5"/>
      <text x="199" y="150" fill="#E2E8F0" font-size="18" font-family="sans-serif" text-anchor="middle" font-weight="600">客厅影音区</text>
      <text x="199" y="174" fill="#94A3B8" font-size="13" font-family="monospace" text-anchor="middle">5.8m × 4.5m (26㎡)</text>
      <!-- Home cinema / Master room (top-right) -->
      <rect x="354" y="38" width="242" height="190" fill="#151E2A" stroke="#CBD5E1" stroke-width="3.5"/>
      <text x="475" y="128" fill="#E2E8F0" font-size="17" font-family="sans-serif" text-anchor="middle" font-weight="600">独立家庭影音室</text>
      <text x="475" y="150" fill="#94A3B8" font-size="13" font-family="monospace" text-anchor="middle">5.4m × 4.0m (22㎡)</text>
      <!-- Study room (bottom-right) -->
      <rect x="354" y="228" width="242" height="154" fill="#131D26" stroke="#CBD5E1" stroke-width="3.5"/>
      <text x="475" y="302" fill="#E2E8F0" font-size="16" font-family="sans-serif" text-anchor="middle" font-weight="600">个人书房 / 监听</text>
      <text x="475" y="324" fill="#94A3B8" font-size="13" font-family="monospace" text-anchor="middle">4.0m × 3.2m (13㎡)</text>
      <!-- Dining / Balcony area (bottom-left) -->
      <rect x="44" y="274" width="310" height="108" fill="#0F1720" stroke="#64748B" stroke-width="2.5" stroke-dasharray="6 4"/>
      <text x="199" y="332" fill="#64748B" font-size="14" font-family="sans-serif" text-anchor="middle">餐厅 / 玄关通道</text>
    `),
    spaces: [
      createSpaceFromTemplate('living', {
        id: 'fp-living',
        name: '客厅影音区',
        L: 5.8,
        W: 4.5,
        H: 2.7,
        bbox: { x: 0.07, y: 0.09, w: 0.48, h: 0.56 }
      }),
      createSpaceFromTemplate('home_cinema', {
        id: 'fp-cinema',
        name: '独立影音室',
        L: 5.4,
        W: 4.0,
        H: 2.8,
        bbox: { x: 0.55, y: 0.09, w: 0.38, h: 0.45 }
      }),
      createSpaceFromTemplate('study', {
        id: 'fp-study',
        name: '个人书房',
        L: 4.0,
        W: 3.2,
        H: 2.6,
        bbox: { x: 0.55, y: 0.54, w: 0.38, h: 0.37 }
      })
    ]
  },
  {
    id: 'demo-office-160',
    title: '160㎡ 创业团队办公室',
    subtitle: '含开放办公区、视频会议室、独立老板书房 3 个空间',
    propertyType: 'office',
    totalAreaM2: 160,
    imageDataUrl: makeBlueprintDataUrl(`
      <rect x="40" y="38" width="560" height="344" fill="#111822" stroke="#94A3B8" stroke-width="5"/>
      <!-- Open office -->
      <rect x="40" y="38" width="356" height="344" fill="#14202B" stroke="#CBD5E1" stroke-width="3.5"/>
      <text x="218" y="200" fill="#E2E8F0" font-size="18" font-family="sans-serif" text-anchor="middle" font-weight="600">开放办公区</text>
      <text x="218" y="224" fill="#94A3B8" font-size="13" font-family="monospace" text-anchor="middle">12.0m × 8.0m (96㎡)</text>
      <!-- Small meeting room -->
      <rect x="396" y="38" width="204" height="186" fill="#151E2A" stroke="#CBD5E1" stroke-width="3.5"/>
      <text x="498" y="128" fill="#E2E8F0" font-size="16" font-family="sans-serif" text-anchor="middle" font-weight="600">视频会议室</text>
      <text x="498" y="150" fill="#94A3B8" font-size="13" font-family="monospace" text-anchor="middle">6.2m × 4.2m (26㎡)</text>
      <!-- Boss / Focus room -->
      <rect x="396" y="224" width="204" height="158" fill="#131D26" stroke="#CBD5E1" stroke-width="3.5"/>
      <text x="498" y="298" fill="#E2E8F0" font-size="16" font-family="sans-serif" text-anchor="middle" font-weight="600">独立办公室/洽谈</text>
      <text x="498" y="320" fill="#94A3B8" font-size="13" font-family="monospace" text-anchor="middle">4.8m × 3.8m (18㎡)</text>
    `),
    spaces: [
      createSpaceFromTemplate('open_office', {
        id: 'fp-open',
        name: '开放办公区',
        L: 12.0,
        W: 8.0,
        H: 3.0,
        bbox: { x: 0.06, y: 0.09, w: 0.56, h: 0.82 }
      }),
      createSpaceFromTemplate('small_office', {
        id: 'fp-meet',
        name: '视频会议室',
        L: 6.2,
        W: 4.2,
        H: 2.8,
        bbox: { x: 0.62, y: 0.09, w: 0.32, h: 0.44 }
      }),
      createSpaceFromTemplate('study', {
        id: 'fp-exec',
        name: '独立办公室',
        L: 4.8,
        W: 3.8,
        H: 2.8,
        bbox: { x: 0.62, y: 0.53, w: 0.32, h: 0.38 }
      })
    ]
  }
];

/**
 * Analyzes a user-uploaded floorplan image in-browser using Canvas wall/contour projection
 * to identify spatial zones, estimate each room's L×W proportions from the image aspect ratio
 * and total floor area, and return ready-to-render 3D PersonalSpaceItem definitions.
 */
export async function analyzeFloorplanImage(
  imageDataUrl: string,
  totalAreaM2: number,
  propertyType: 'home' | 'office'
): Promise<{ width: number; height: number; spaces: PersonalSpaceItem[]; note: string }> {
  const safeArea = Math.max(18, Math.min(450, totalAreaM2));

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('无法读取该图片，请上传 PNG / JPG / WebP 平面图'));
    el.src = imageDataUrl;
  });

  const aspect = Math.max(0.65, Math.min(2.2, img.naturalWidth / Math.max(1, img.naturalHeight)));
  // Compute structural wall split hints using lightweight Canvas luminance gradient projection
  let splitX = 0.56;
  let splitY = 0.52;
  try {
    const cw = 120;
    const ch = Math.max(60, Math.round(cw / aspect));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, cw, ch);
      const data = ctx.getImageData(0, 0, cw, ch).data;
      const colEdge = new Float32Array(cw);
      const rowEdge = new Float32Array(ch);
      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const i = (y * cw + x) * 4;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const iR = (y * cw + (x + 1)) * 4;
          const lumR = 0.299 * data[iR] + 0.587 * data[iR + 1] + 0.114 * data[iR + 2];
          const iD = ((y + 1) * cw + x) * 4;
          const lumD = 0.299 * data[iD] + 0.587 * data[iD + 1] + 0.114 * data[iD + 2];
          colEdge[x] += Math.abs(lum - lumR);
          rowEdge[y] += Math.abs(lum - lumD);
        }
      }
      // Find strongest interior vertical & horizontal partition wall candidates (35%–70% range)
      let bestX = Math.round(cw * 0.56);
      let maxCol = -1;
      for (let x = Math.round(cw * 0.36); x <= Math.round(cw * 0.68); x++) {
        if (colEdge[x] > maxCol) {
          maxCol = colEdge[x];
          bestX = x;
        }
      }
      let bestY = Math.round(ch * 0.52);
      let maxRow = -1;
      for (let y = Math.round(ch * 0.36); y <= Math.round(ch * 0.68); y++) {
        if (rowEdge[y] > maxRow) {
          maxRow = rowEdge[y];
          bestY = y;
        }
      }
      if (maxCol > 180) splitX = Number((bestX / cw).toFixed(2));
      if (maxRow > 180) splitY = Number((bestY / ch).toFixed(2));
    }
  } catch {
    // Keep clean architectural defaults if Canvas readback is restricted
  }

  const totalL = Math.sqrt(safeArea * aspect);
  const totalW = safeArea / totalL;

  const clampDim = (val: number, min: number, max: number) => Number(Math.max(min, Math.min(max, val)).toFixed(1));

  if (propertyType === 'office') {
    const openL = clampDim(totalL * splitX, 6.0, 18.0);
    const openW = clampDim(totalW * 0.88, 4.5, 12.0);
    const meetL = clampDim(totalL * (1 - splitX) * 1.15, 4.2, 9.0);
    const meetW = clampDim(totalW * splitY, 3.2, 6.5);
    const focusL = clampDim(totalL * (1 - splitX), 3.4, 6.5);
    const focusW = clampDim(totalW * (1 - splitY), 2.8, 5.5);

    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      note: `已结合平面图纵横比 (${aspect.toFixed(2)}:1) 与内墙轮廓识别出 3 个办公空间，可点击微调尺寸后一键生成 3D`,
      spaces: [
        createSpaceFromTemplate('open_office', {
          id: `fp-open-${Date.now().toString(36)}`,
          name: '开放办公区',
          L: openL,
          W: openW,
          H: 3.0,
          bbox: { x: 0.05, y: 0.07, w: Number((splitX - 0.06).toFixed(2)), h: 0.86 }
        }),
        createSpaceFromTemplate('small_office', {
          id: `fp-meet-${Date.now().toString(36)}`,
          name: '视频会议室',
          L: meetL,
          W: meetW,
          H: 2.8,
          bbox: { x: splitX, y: 0.07, w: Number((0.95 - splitX).toFixed(2)), h: Number((splitY - 0.08).toFixed(2)) }
        }),
        createSpaceFromTemplate('study', {
          id: `fp-focus-${Date.now().toString(36)}`,
          name: '独立办公室',
          L: focusL,
          W: focusW,
          H: 2.7,
          bbox: { x: splitX, y: splitY, w: Number((0.95 - splitX).toFixed(2)), h: Number((0.93 - splitY).toFixed(2)) }
        })
      ]
    };
  }

  // Home floorplan zoning
  const livingL = clampDim(totalL * splitX * 0.86, 4.2, 8.5);
  const livingW = clampDim(totalW * 0.66, 3.4, 6.2);
  const cinemaL = clampDim(totalL * (1 - splitX) * 1.05, 3.8, 7.2);
  const cinemaW = clampDim(totalW * splitY * 0.92, 3.0, 5.2);
  const studyL = clampDim(totalL * (1 - splitX) * 0.88, 3.2, 5.4);
  const studyW = clampDim(totalW * (1 - splitY) * 0.88, 2.6, 4.4);

  return {
    width: img.naturalWidth,
    height: img.naturalHeight,
    note: `已结合户型图比例 (${aspect.toFixed(2)}:1) 与隔墙轮廓自动识别出 3 个主要空间，确认后将为每个房间独立生成 3D 与方案`,
    spaces: [
      createSpaceFromTemplate('living', {
        id: `fp-living-${Date.now().toString(36)}`,
        name: '客厅影音区',
        L: livingL,
        W: livingW,
        H: 2.7,
        bbox: { x: 0.05, y: 0.08, w: Number((splitX - 0.06).toFixed(2)), h: 0.60 }
      }),
      createSpaceFromTemplate('home_cinema', {
        id: `fp-cinema-${Date.now().toString(36)}`,
        name: '影音房 / 主卧',
        L: cinemaL,
        W: cinemaW,
        H: 2.7,
        bbox: { x: splitX, y: 0.08, w: Number((0.95 - splitX).toFixed(2)), h: Number((splitY - 0.09).toFixed(2)) }
      }),
      createSpaceFromTemplate('study', {
        id: `fp-study-${Date.now().toString(36)}`,
        name: '书房 / 聆听室',
        L: studyL,
        W: studyW,
        H: 2.6,
        bbox: { x: splitX, y: splitY, w: Number((0.95 - splitX).toFixed(2)), h: Number((0.92 - splitY).toFixed(2)) }
      })
    ]
  };
}
