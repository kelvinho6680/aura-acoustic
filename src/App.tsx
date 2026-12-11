import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AICommandBar } from './components/AICommandBar';
import { LeftWorkbench } from './components/LeftWorkbench';
import { RightTelemetry } from './components/RightTelemetry';
import { TopBar } from './components/TopBar';
import { WaveDemoToolbar } from './components/WaveDemoToolbar';
import { EntryPortalModal } from './components/EntryPortalModal';
import { PersonalWorkspace } from './components/PersonalWorkspace';
import {
  createSpaceFromTemplate,
  evaluateComfortGrade,
  type PersonalSpaceItem
} from './engine/floorplanAnalyzer';
import {
  DEFAULT_SPEAKER_CATALOG,
  getTemplatesByDomain,
  OEM_BRAND_PRESETS,
  PERSONAL_SPEAKER_CATALOG,
  ROOM_TEMPLATES
} from './data/catalog';
import { playAcousticImpulse } from './engine/acousticAudio';
import {
  autoAlignSpeakerDelays,
  computeDiagnostics,
  generateCeilingPlan,
  generateGuidedProposals,
  generateMainPALayout,
  nextSpeakerId,
  simulateAcousticState
} from './engine/acoustics';

const BomProposalModal = lazy(() =>
  import('./components/BomProposalModal').then((m) => ({ default: m.BomProposalModal }))
);
const ClientH5View = lazy(() =>
  import('./components/ClientH5View').then((m) => ({ default: m.ClientH5View }))
);
const H5ShareModal = lazy(() =>
  import('./components/H5ShareModal').then((m) => ({ default: m.H5ShareModal }))
);
const OemAdminModal = lazy(() =>
  import('./components/OemAdminModal').then((m) => ({ default: m.OemAdminModal }))
);
const SalesWizardModal = lazy(() =>
  import('./components/SalesWizardModal').then((m) => ({ default: m.SalesWizardModal }))
);
const FloorplanUploadModal = lazy(() =>
  import('./components/FloorplanUploadModal').then((m) => ({ default: m.FloorplanUploadModal }))
);
const VerificationModal = lazy(() =>
  import('./components/VerificationModal').then((m) => ({ default: m.VerificationModal }))
);

function ModalLoadingFallback() {
  return (
    <div className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center">
      <div className="glass-panel rounded-2xl px-5 py-3.5 border border-white/15 flex items-center gap-3 text-xs text-white">
        <span className="w-4 h-4 rounded-full border-2 border-white/25 border-t-white animate-spin" />
        <span>正在加载模块...</span>
      </div>
    </div>
  );
}
import { calculateBom } from './engine/bomEngine';
import { evaluateGbCompliance } from './engine/gbStandards';
import { evaluateBenchmarkSuite } from './engine/verification';
import {
  fetchShortSharePayload,
  parseShareFromLocation,
  parseShortIdFromLocation
} from './engine/shareCodec';
import {
  AcousticViewport3D,
  type HeatmapStyleMode,
  type ImpulseTelemetry,
  type PinnedProbeInfo
} from './scene/AcousticViewport3D';
import type {
  AppDomain,
  BenchmarkPoint,
  BomPricingConfig,
  BrandConfig,
  CameraViewMode,
  DiagnosticItem,
  FreqBand,
  GbStandardId,
  GhostPlan,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SalesCard,
  SharePayload,
  SpeakerModel,
  TierKey
} from './types/acoustic';

const STORAGE_BRAND_KEY = 'aura_oem_brand_v1';
const STORAGE_CATALOG_KEY = 'aura_oem_catalog_v1';
const STORAGE_DOMAIN_KEY = 'aura_domain_v1';
const SESSION_ENTRY_KEY = 'aura_entry_seen_v1';

function loadStoredDomain(): AppDomain {
  try {
    const raw = localStorage.getItem(STORAGE_DOMAIN_KEY);
    if (raw === 'personal' || raw === 'commercial') return raw;
  } catch {
    // ignore
  }
  return 'commercial';
}

function loadStoredBrand(): BrandConfig {
  try {
    const raw = localStorage.getItem(STORAGE_BRAND_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BrandConfig;
      if (parsed && parsed.brandName && parsed.salesCard) {
        // Heal stale accent colors saved by the old brand-switch behavior: preset-based brands
        // always re-anchor to the preset's own accent (mainstream catalogs = AURA green)
        const preset = OEM_BRAND_PRESETS.find((p) => p.brand.id === parsed.id);
        return preset ? { ...parsed, accentColor: preset.brand.accentColor } : parsed;
      }
    }
  } catch {
    // ignore
  }
  return OEM_BRAND_PRESETS[0].brand;
}

function loadStoredCatalog(): SpeakerModel[] {
  try {
    const raw = localStorage.getItem(STORAGE_CATALOG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SpeakerModel[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Strip legacy synthetic sample polar data so only genuine user-uploaded polar files show as imported
        return parsed.map((m) => {
          if (m.polarData && m.polarData.fileName.endsWith('_anechoic_measured.cf2') && !m.polarData.sha256) {
            const { polarData: _removed, ...rest } = m;
            void _removed;
            return rest;
          }
          return m;
        });
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_SPEAKER_CATALOG;
}

export default function App() {
  // Check if opened via short link (/s/xxxxxxx) or legacy hash link (#h5=...)
  const [sharedH5Payload, setSharedH5Payload] = useState<SharePayload | null>(() => parseShareFromLocation());
  const [shortId, setShortId] = useState<string | null>(() => parseShortIdFromLocation());
  const [resolvedShort, setResolvedShort] = useState<{
    id: string;
    payload: SharePayload | null;
  } | null>(null);

  useEffect(() => {
    const onRouteChange = () => {
      const nextHashPayload = parseShareFromLocation();
      if (nextHashPayload) {
        setSharedH5Payload(nextHashPayload);
        setShortId(null);
        setResolvedShort(null);
        return;
      }
      const nextShortId = parseShortIdFromLocation();
      setShortId(nextShortId);
      if (!nextShortId) {
        setSharedH5Payload(null);
        setResolvedShort(null);
      }
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, []);

  useEffect(() => {
    if (!shortId) return;
    const controller = new AbortController();

    fetchShortSharePayload(shortId, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        setResolvedShort({ id: shortId, payload });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setResolvedShort({ id: shortId, payload: null });
      });

    return () => controller.abort();
  }, [shortId]);

  const shortLoading = Boolean(shortId && resolvedShort?.id !== shortId);
  const shortNotFound = Boolean(shortId && resolvedShort?.id === shortId && !resolvedShort.payload);
  const activeSharedPayload = shortId
    ? resolvedShort?.id === shortId
      ? resolvedShort.payload
      : null
    : sharedH5Payload;

  const exitToWorkbench = () => {
    window.history.replaceState(null, '', '/');
    setShortId(null);
    setResolvedShort(null);
    setSharedH5Payload(null);
  };

  if (shortLoading) {
    return (
      <div className="min-h-screen w-screen bg-[#040608] text-white flex flex-col items-center justify-center px-6 text-center gap-3">
        <div className="w-9 h-9 rounded-full border-2 border-[#00E599]/30 border-t-[#00E599] animate-spin" />
        <div className="text-sm font-semibold tracking-wide">正在加载 3D 声场汇报方案...</div>
        <div className="text-xs text-[#9CA3AF]">AURA 声场签单 · 移动端交互式声场预览</div>
      </div>
    );
  }

  if (shortNotFound) {
    return (
      <div className="min-h-screen w-screen bg-[#040608] text-white flex flex-col items-center justify-center px-6 text-center gap-4">
        <div className="text-base font-bold">该 H5 方案短链接已失效或不存在</div>
        <p className="text-xs text-[#9CA3AF] max-w-xs leading-relaxed">
          请联系您的音视频售前顾问重新生成分享链接，或直接进入 AURA 3D 声场工作台新建方案。
        </p>
        <button
          onClick={exitToWorkbench}
          className="px-5 py-2.5 rounded-full bg-[#00E599] text-black text-xs font-semibold hover:brightness-110 transition"
        >
          进入 AURA 3D 工作台
        </button>
      </div>
    );
  }

  if (activeSharedPayload) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen w-screen bg-[#040608] text-white flex flex-col items-center justify-center px-6 text-center gap-3">
            <div className="w-9 h-9 rounded-full border-2 border-[#00E599]/30 border-t-[#00E599] animate-spin" />
            <div className="text-sm font-semibold tracking-wide">正在渲染 3D 声场 H5 方案...</div>
          </div>
        }
      >
        <ClientH5View payload={activeSharedPayload} onExitPreview={exitToWorkbench} />
      </Suspense>
    );
  }

  return <WorkbenchApp onEnterStandaloneH5={(payload) => setSharedH5Payload(payload)} />;
}

function WorkbenchApp({ onEnterStandaloneH5 }: { onEnterStandaloneH5: (payload: SharePayload) => void }) {
  const [brand, setBrand] = useState<BrandConfig>(loadStoredBrand);
  const [catalog, setCatalog] = useState<SpeakerModel[]>(loadStoredCatalog);
  const [domain, setDomain] = useState<AppDomain>(loadStoredDomain);
  const [entryPortalOpen, setEntryPortalOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_ENTRY_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const activeCatalog = useMemo(
    () => (domain === 'personal' ? PERSONAL_SPEAKER_CATALOG : catalog),
    [domain, catalog]
  );

  const initialBootstrap = useMemo(() => {
    const d = loadStoredDomain();
    const tpl = getTemplatesByDomain(d)[0];
    const cat = d === 'personal' ? PERSONAL_SPEAKER_CATALOG : loadStoredCatalog();
    const r: RoomConfig = {
      L: tpl.L,
      W: tpl.W,
      H: tpl.H,
      He: tpl.He,
      seatingRakeDeg: tpl.seatingRakeDeg ?? 0,
      ambientNoiseDb: tpl.ambientNoiseDb,
      ceilingType: tpl.ceilingType,
      pillars: tpl.pillars,
      sceneType: tpl.id,
      domain: d
    };
    return {
      tpl,
      room: r,
      materials: tpl.defaultMaterials,
      targetSPL: tpl.defaultTargetSPL,
      gbStandardId: tpl.defaultGbStandardId ?? ('multi_1' as GbStandardId),
      projectName: `${tpl.name}_3D声场方案`,
      speakers: generateMainPALayout(r, cat, '1000', tpl.defaultTargetSPL, {
        preferCompactPoint: d === 'personal',
        usePrecisionISM: true,
        materials: tpl.defaultMaterials
      }).speakers
    };
  }, []);

  const [projectName, setProjectName] = useState<string>(initialBootstrap.projectName);
  const [room, setRoom] = useState<RoomConfig>(initialBootstrap.room);
  const [materials, setMaterials] = useState<MaterialSelection>(initialBootstrap.materials);
  const [freq, setFreq] = useState<FreqBand>('1000');
  const [targetSPL, setTargetSPL] = useState<number>(initialBootstrap.targetSPL);
  const [gbStandardId, setGbStandardId] = useState<GbStandardId>(initialBootstrap.gbStandardId);
  const [usePrecisionISM, setUsePrecisionISM] = useState<boolean>(true);
  const [coherentPhase, setCoherentPhase] = useState<boolean>(false);
  const [heatOpacity, setHeatOpacity] = useState<number>(0.84);
  const [heatmapStyle, setHeatmapStyle] = useState<HeatmapStyleMode>('ease');
  const [viewMode, setViewMode] = useState<CameraViewMode>('3d');
  const [showFurniture, setShowFurniture] = useState<boolean>(true);
  const [showCones, setShowCones] = useState<boolean>(true);
  const [showContourGrid, setShowContourGrid] = useState<boolean>(true);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);

  // Interactive Dynamic Sound-Field Demo state
  const [waveAnimEnabled, setWaveAnimEnabled] = useState<boolean>(() => loadStoredDomain() !== 'personal');
  const [showRayTracing, setShowRayTracing] = useState<boolean>(() => loadStoredDomain() !== 'personal');
  const [waveSpeed, setWaveSpeed] = useState<number>(1.0);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [impulseInfo, setImpulseInfo] = useState<ImpulseTelemetry>({ active: false, timeMs: 0, radiusM: 0 });
  const [pinnedProbe, setPinnedProbe] = useState<PinnedProbeInfo | null>(null);

  const [speakers, setSpeakers] = useState<PlacedSpeaker[]>(initialBootstrap.speakers);
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string | null>(null);

  // Ghost A/B comparison state
  const [ghostMode, setGhostMode] = useState<boolean>(false);
  const [ghostPlans, setGhostPlans] = useState<{ A: GhostPlan | null; B: GhostPlan | null }>({ A: null, B: null });
  const [activeGhostPlan, setActiveGhostPlan] = useState<'A' | 'B'>('A');

  // Pricing & BOM config
  const [pricing, setPricing] = useState<BomPricingConfig>({
    discountPct: 88,
    installFeePct: 12,
    includeMics: true,
    includeInstall: true,
    clientName: '华东科创中心（示例甲方）',
    validityDays: 15,
    overrides: {}
  });

  // Modals
  const [wizardOpen, setWizardOpen] = useState<boolean>(false);
  const [bomOpen, setBomOpen] = useState<boolean>(false);
  const [h5Open, setH5Open] = useState<boolean>(false);
  const [oemOpen, setOemOpen] = useState<boolean>(false);
  const [verifyOpen, setVerifyOpen] = useState<boolean>(false);
  const [benchmarkPoints, setBenchmarkPoints] = useState<BenchmarkPoint[]>([]);
  const [measuredRt60, setMeasuredRt60] = useState<number | null>(null);
  const [snapshots, setSnapshots] = useState<{ perspective: string; plan2d: string } | null>(null);

  // Hover SPL/STI probe & 3D diagnostic overlay screen coordinates
  const [hoverInfo, setHoverInfo] = useState<{
    spl: number;
    sti?: number;
    drRatioDb?: number;
    x: number;
    z: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const diagElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const diagPosRef = useRef<Record<string, { x: number; y: number; visible: boolean }>>({});
  const lastHoverKeyRef = useRef<string>('');

  // Toast notifications
  const [toastMsg, setToastMsg] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 2800);
  }, []);

  // Sync OEM brand accent CSS variable & document title + localStorage
  useEffect(() => {
    document.documentElement.style.setProperty('--brand-accent', brand.accentColor);
    document.title = `${brand.brandName} ${brand.brandSub} · AV 3D 智能售前签单系统`;
    try {
      localStorage.setItem(STORAGE_BRAND_KEY, JSON.stringify(brand));
    } catch {
      // ignore
    }
  }, [brand]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CATALOG_KEY, JSON.stringify(catalog));
    } catch {
      // ignore
    }
  }, [catalog]);

  // Active speakers (real or ghost preview)
  const activeSpeakers = useMemo(() => {
    if (ghostMode) {
      return ghostPlans[activeGhostPlan]?.speakers ?? [];
    }
    return speakers;
  }, [ghostMode, ghostPlans, activeGhostPlan, speakers]);

  // Acoustic Physics Simulation (7-band IEC STI + directional ISM + diffuse field + optional coherent phase)
  const metrics = useMemo(
    () => simulateAcousticState(room, materials, activeSpeakers, activeCatalog, freq, targetSPL, usePrecisionISM, coherentPhase),
    [room, materials, activeSpeakers, activeCatalog, freq, targetSPL, usePrecisionISM, coherentPhase]
  );

  // GB/T 28049-2011 Compliance Verification Report
  const compliance = useMemo(
    () =>
      evaluateGbCompliance(
        gbStandardId,
        room,
        activeSpeakers,
        activeCatalog,
        metrics,
        targetSPL,
        usePrecisionISM,
        materials,
        freq,
        coherentPhase
      ),
    [gbStandardId, room, activeSpeakers, activeCatalog, metrics, targetSPL, usePrecisionISM, materials, freq, coherentPhase]
  );

  // Real-measurement / EASE 5 benchmark summary (only populated when user enters genuine readings)
  const benchmarkSummary = useMemo(
    () =>
      evaluateBenchmarkSuite(
        benchmarkPoints,
        room,
        materials,
        activeSpeakers,
        activeCatalog,
        freq,
        usePrecisionISM,
        coherentPhase
      ),
    [benchmarkPoints, room, materials, activeSpeakers, activeCatalog, freq, usePrecisionISM, coherentPhase]
  );

  // Auto-BOM & Quoting Engine
  const bom = useMemo(
    () => calculateBom(activeSpeakers, activeCatalog, room, pricing, brand.brandName),
    [activeSpeakers, activeCatalog, room, pricing, brand.brandName]
  );

  // Mount Three.js 3D Viewport refs (declared before callbacks that access them)
  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const vpRef = useRef<AcousticViewport3D | null>(null);

  // Personal / Office consumer multi-room state (used when domain === 'personal')
  const [personalSpaces, setPersonalSpaces] = useState<PersonalSpaceItem[]>(() => [
    createSpaceFromTemplate('living', { id: 'default-living', name: '客厅影音区' })
  ]);
  const [activePersonalSpaceId, setActivePersonalSpaceId] = useState<string>('default-living');
  const [floorplanOpen, setFloorplanOpen] = useState<boolean>(false);

  const activePersonalSpace = useMemo(
    () => personalSpaces.find((s) => s.id === activePersonalSpaceId) || personalSpaces[0],
    [personalSpaces, activePersonalSpaceId]
  );

  const personalDecorMaterials = (decorId: 'hard' | 'balanced' | 'acoustic'): MaterialSelection => {
    if (decorId === 'hard') return { ceiling: 'gypsum', wall: 'glass', floor: 'wood' };
    if (decorId === 'acoustic') return { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' };
    return { ceiling: 'mineral', wall: 'wood_perf', floor: 'carpet' };
  };

  const personalProposals = useMemo(() => {
    if (domain !== 'personal' || !activePersonalSpace) return [];
    const mats = personalDecorMaterials(activePersonalSpace.decorId);
    return generateGuidedProposals(
      {
        domain: 'personal',
        sceneId: activePersonalSpace.sceneType,
        usages: activePersonalSpace.usages,
        installPref: activePersonalSpace.installPref,
        budgetLevel: 'balanced',
        decorId: activePersonalSpace.decorId,
        priority: activePersonalSpace.installPref === 'ceiling' ? 'minimal' : 'immersion',
        room: activePersonalSpace.room,
        targetSPL: activePersonalSpace.targetSPL
      },
      mats,
      PERSONAL_SPEAKER_CATALOG,
      '1000',
      (sps) => calculateBom(sps, PERSONAL_SPEAKER_CATALOG, activePersonalSpace.room, pricing, brand.brandName).grandTotal,
      true
    );
  }, [domain, activePersonalSpace, pricing, brand.brandName]);

  const applyPersonalSpaceToViewport = useCallback(
    (space: PersonalSpaceItem, nextTier?: TierKey) => {
      const tier = nextTier ?? space.selectedTier;
      const mats = personalDecorMaterials(space.decorId);
      const props = generateGuidedProposals(
        {
          domain: 'personal',
          sceneId: space.sceneType,
          usages: space.usages,
          installPref: space.installPref,
          budgetLevel: 'balanced',
          decorId: space.decorId,
          priority: space.installPref === 'ceiling' ? 'minimal' : 'immersion',
          room: space.room,
          targetSPL: space.targetSPL
        },
        mats,
        PERSONAL_SPEAKER_CATALOG,
        '1000',
        (sps) => calculateBom(sps, PERSONAL_SPEAKER_CATALOG, space.room, pricing, brand.brandName).grandTotal,
        true
      );
      const chosen = props.find((p) => p.tier === tier) || props[1] || props[0];
      setGhostMode(false);
      setRoom(space.room);
      setMaterials(mats);
      setTargetSPL(space.targetSPL);
      setProjectName(`${space.name}_音响方案`);
      if (chosen) {
        setSpeakers(chosen.speakers);
      }
      setSelectedSpeakerId(null);
      setPricing((p) => ({ ...p, overrides: {} }));
      vpRef.current?.clearPinnedProbe();
    },
    [pricing, brand.brandName]
  );

  const allPersonalRoomsGrandTotal = useMemo(() => {
    if (domain !== 'personal') return bom.grandTotal;
    if (personalSpaces.length <= 1) return bom.grandTotal;
    return personalSpaces.reduce((acc, sp) => {
      if (sp.id === activePersonalSpace.id) return acc + bom.grandTotal;
      const mats = personalDecorMaterials(sp.decorId);
      const props = generateGuidedProposals(
        {
          domain: 'personal',
          sceneId: sp.sceneType,
          usages: sp.usages,
          installPref: sp.installPref,
          budgetLevel: 'balanced',
          decorId: sp.decorId,
          priority: sp.installPref === 'ceiling' ? 'minimal' : 'immersion',
          room: sp.room,
          targetSPL: sp.targetSPL
        },
        mats,
        PERSONAL_SPEAKER_CATALOG,
        '1000',
        (sps) => calculateBom(sps, PERSONAL_SPEAKER_CATALOG, sp.room, pricing, brand.brandName).grandTotal,
        false
      );
      const chosen = props.find((p) => p.tier === sp.selectedTier) || props[1] || props[0];
      return acc + (chosen?.estimatedTotal ?? 0);
    }, 0);
  }, [domain, personalSpaces, activePersonalSpace, bom.grandTotal, pricing, brand.brandName]);

  // Diagnostics list
  const diagnostics: DiagnosticItem[] = useMemo(() => {
    if (!showDiagnostics) return [];
    return computeDiagnostics(room, metrics, activeSpeakers.length, targetSPL);
  }, [showDiagnostics, room, metrics, activeSpeakers.length, targetSPL]);

  // Mount Three.js 3D Viewport
  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;
    const vp = new AcousticViewport3D(host, {
      interactive: true,
      callbacks: {
        onSelectSpeaker: (id) => setSelectedSpeakerId(id),
        onMoveSpeaker: (id, x, z) => {
          setSpeakers((prev) => prev.map((s) => (s.id === id ? { ...s, x, z } : s)));
        },
        onHoverSPL: (info) => {
          // Skip React re-render unless the readout or tooltip position meaningfully changed
          const key = info
            ? `${info.spl.toFixed(1)}|${(info.sti ?? 0).toFixed(2)}|${info.x.toFixed(1)}|${info.z.toFixed(1)}|${Math.round(info.clientX / 4)}|${Math.round(info.clientY / 4)}`
            : '';
          if (key === lastHoverKeyRef.current) return;
          lastHoverKeyRef.current = key;
          setHoverInfo(info);
        },
        onPinnedProbeChange: (probe) => setPinnedProbe(probe),
        onImpulseProgress: (info) => setImpulseInfo(info),
        onDiagnosticProjections: (coords) => {
          coords.forEach((c) => {
            const el = diagElsRef.current[c.id];
            if (!el) return;
            const prev = diagPosRef.current[c.id];
            const rx = Math.round(c.x * 2) * 0.5;
            const ry = Math.round(c.y * 2) * 0.5;
            if (prev && prev.visible === c.visible && prev.x === rx && prev.y === ry) return;
            diagPosRef.current[c.id] = { x: rx, y: ry, visible: c.visible };
            if (!c.visible) {
              el.style.opacity = '0';
            } else {
              el.style.opacity = '1';
              el.style.left = `${rx}px`;
              el.style.top = `${ry}px`;
            }
          });
        }
      }
    });
    vpRef.current = vp;
    return () => {
      vp.dispose();
      vpRef.current = null;
    };
  }, []);

  // Push reactive state into 3D viewport
  useEffect(() => {
    vpRef.current?.sync({
      room,
      materials,
      speakers: activeSpeakers,
      catalog: activeCatalog,
      selectedSpeakerId,
      ghostMode,
      showCones,
      showFurniture,
      showContourGrid,
      heatOpacity,
      heatmapVisible: domain === 'commercial',
      freq,
      accentColor: brand.accentColor,
      brandName: brand.brandName,
      splGrid: metrics.splGrid,
      stiGrid: metrics.stiGrid,
      gridW: metrics.gridW,
      gridH: metrics.gridH,
      diagnostics,
      waveAnimEnabled,
      showRayTracing,
      waveSpeed,
      targetSPL,
      heatmapStyle,
      usePrecisionISM,
      coherentPhase
    });
  }, [
    room,
    materials,
    activeSpeakers,
    activeCatalog,
    selectedSpeakerId,
    ghostMode,
    domain,
    showCones,
    showFurniture,
    showContourGrid,
    heatOpacity,
    freq,
    brand.accentColor,
    brand.brandName,
    metrics.splGrid,
    metrics.stiGrid,
    metrics.gridW,
    metrics.gridH,
    diagnostics,
    waveAnimEnabled,
    showRayTracing,
    waveSpeed,
    targetSPL,
    heatmapStyle,
    usePrecisionISM,
    coherentPhase
  ]);

  const handleTriggerImpulse = useCallback(() => {
    vpRef.current?.triggerImpulseBurst();
    if (audioEnabled) {
      playAcousticImpulse(metrics.rt60[1000], metrics.avgSPL);
    }
  }, [audioEnabled, metrics.rt60, metrics.avgSPL]);

  const handleViewModeChange = (mode: CameraViewMode) => {
    setViewMode(mode);
    vpRef.current?.setCameraView(mode);
  };

  const handleOpenBom = () => {
    if (vpRef.current) {
      setSnapshots(vpRef.current.captureSnapshots());
    }
    setBomOpen(true);
  };

  const handleEnterGhostAB = useCallback(() => {
    const rawA = generateCeilingPlan(room, activeCatalog, freq, targetSPL, 'A', usePrecisionISM, materials);
    const rawB = generateCeilingPlan(room, activeCatalog, freq, targetSPL, 'B', usePrecisionISM, materials);
    const planA: GhostPlan = {
      ...rawA,
      estimatedTotal: calculateBom(rawA.speakers, activeCatalog, room, pricing, brand.brandName).grandTotal
    };
    const planB: GhostPlan = {
      ...rawB,
      estimatedTotal: calculateBom(rawB.speakers, activeCatalog, room, pricing, brand.brandName).grandTotal
    };
    setGhostPlans({ A: planA, B: planB });
    setActiveGhostPlan('A');
    setSelectedSpeakerId(null);
    setGhostMode(true);
    showToast('已生成 AI 吸顶 A/B 幽灵态对比方案，含全套预算差异');
  }, [room, activeCatalog, freq, targetSPL, usePrecisionISM, materials, pricing, brand.brandName, showToast]);

  const handleApplyGhostPlan = () => {
    const plan = ghostPlans[activeGhostPlan];
    if (!plan) return;
    setSpeakers(plan.speakers.map((s) => ({ ...s, id: nextSpeakerId('sp') })));
    setGhostMode(false);
    setPricing((p) => ({ ...p, overrides: {} }));
    showToast(`已应用方案 ${activeGhostPlan}（共 ${plan.count} 只音箱），报价单已自动重算`);
  };

  const handleRunMainPA = useCallback(
    (
      targetRoom: RoomConfig = room,
      targetMaterials: MaterialSelection = materials,
      nextTargetSPL: number = targetSPL,
      overrideCatalog?: SpeakerModel[]
    ) => {
      setGhostMode(false);
      const cat = overrideCatalog || activeCatalog;
      const res = generateMainPALayout(targetRoom, cat, freq, nextTargetSPL, {
        preferCompactPoint: targetRoom.domain === 'personal',
        usePrecisionISM,
        materials: targetMaterials
      });
      setSpeakers(res.speakers);
      setSelectedSpeakerId(null);
      setPricing((p) => ({ ...p, overrides: {} }));
      showToast(`主扩自动对准完成：俯仰 ${res.bestTilt}° · 偏转 ±${res.bestPan}°`);
    },
    [room, materials, activeCatalog, freq, targetSPL, usePrecisionISM, showToast]
  );

  const handleSwitchDomain = useCallback(
    (nextDomain: AppDomain, action: 'floorplan' | 'wizard' | 'workbench' = 'workbench') => {
      try {
        localStorage.setItem(STORAGE_DOMAIN_KEY, nextDomain);
        sessionStorage.setItem(SESSION_ENTRY_KEY, '1');
      } catch {
        // ignore
      }
      setDomain(nextDomain);
      setEntryPortalOpen(false);
      if (nextDomain === 'personal') {
        const sp = activePersonalSpace || createSpaceFromTemplate('living', { id: 'default-living', name: '客厅影音区' });
        applyPersonalSpaceToViewport(sp);
        setShowCones(false);
        setWaveAnimEnabled(false);
        setShowRayTracing(false);
        setHeatmapStyle('ease');
        setViewMode('3d');
        setTimeout(() => vpRef.current?.setCameraView('3d'), 40);
        if (action === 'floorplan') {
          setFloorplanOpen(true);
        } else if (action === 'wizard') {
          setWizardOpen(true);
        } else {
          showToast('已进入极简「个人 / 办公」空间，可上传户型图或直接点击房间测舒适度');
        }
        return;
      }

      const defaultTpl = getTemplatesByDomain('commercial')[0];
      if (defaultTpl) {
        const nextRoom: RoomConfig = {
          L: defaultTpl.L,
          W: defaultTpl.W,
          H: defaultTpl.H,
          He: defaultTpl.He,
          seatingRakeDeg: defaultTpl.seatingRakeDeg ?? 0,
          ambientNoiseDb: defaultTpl.ambientNoiseDb,
          ceilingType: defaultTpl.ceilingType,
          pillars: defaultTpl.pillars,
          sceneType: defaultTpl.id,
          domain: 'commercial'
        };
        setRoom(nextRoom);
        setMaterials(defaultTpl.defaultMaterials);
        setTargetSPL(defaultTpl.defaultTargetSPL);
        if (defaultTpl.defaultGbStandardId) {
          setGbStandardId(defaultTpl.defaultGbStandardId);
        }
        setProjectName(`${defaultTpl.name}_3D声场方案`);
        setGhostMode(false);
        setShowCones(true);
        setWaveAnimEnabled(true);
        setShowRayTracing(true);
        const layout = generateMainPALayout(nextRoom, catalog, freq, defaultTpl.defaultTargetSPL, {
          usePrecisionISM,
          materials: defaultTpl.defaultMaterials
        });
        setSpeakers(layout.speakers);
        setSelectedSpeakerId(null);
        setPricing((p) => ({ ...p, overrides: {} }));
        vpRef.current?.clearPinnedProbe();
        setViewMode('3d');
        setTimeout(() => vpRef.current?.setCameraView('3d'), 40);
      }
      if (action === 'wizard') {
        setWizardOpen(true);
      } else {
        showToast('已切换至「商业 / 工程」专业工作台');
      }
    },
    [activePersonalSpace, applyPersonalSpaceToViewport, catalog, freq, usePrecisionISM, showToast]
  );

  const handleSelectTemplate = (tplId: string) => {
    const tpl = ROOM_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const nextCat = tpl.domain === 'personal' ? PERSONAL_SPEAKER_CATALOG : catalog;
    if (tpl.domain !== domain) {
      setDomain(tpl.domain);
      try {
        localStorage.setItem(STORAGE_DOMAIN_KEY, tpl.domain);
      } catch {
        // ignore
      }
    }
    const nextRoom: RoomConfig = {
      L: tpl.L,
      W: tpl.W,
      H: tpl.H,
      He: tpl.He,
      seatingRakeDeg: tpl.seatingRakeDeg ?? 0,
      ambientNoiseDb: tpl.ambientNoiseDb,
      ceilingType: tpl.ceilingType,
      pillars: tpl.pillars,
      sceneType: tpl.id,
      domain: tpl.domain
    };
    setRoom(nextRoom);
    setMaterials(tpl.defaultMaterials);
    setTargetSPL(tpl.defaultTargetSPL);
    if (tpl.defaultGbStandardId) {
      setGbStandardId(tpl.defaultGbStandardId);
    }
    setProjectName(`${tpl.name}_3D声场方案`);
    vpRef.current?.clearPinnedProbe();
    handleRunMainPA(nextRoom, tpl.defaultMaterials, tpl.defaultTargetSPL, nextCat);
    setViewMode('3d');
    setTimeout(() => vpRef.current?.setCameraView('3d'), 40);
  };

  const handleAddSpeaker = (modelId: string) => {
    setGhostMode(false);
    const model = activeCatalog.find((m) => m.id === modelId) || activeCatalog[0];
    if (!model) return;
    const newSp: PlacedSpeaker = {
      id: nextSpeakerId('sp'),
      modelId: model.id,
      x: Number(((Math.random() - 0.5) * room.L * 0.4).toFixed(2)),
      y: Number((model.type === 'ceiling' ? room.H - 0.08 : room.H * 0.75).toFixed(2)),
      z: Number(((Math.random() - 0.5) * room.W * 0.4).toFixed(2)),
      pan: 0,
      tilt: model.type === 'ceiling' ? -90 : -18,
      gain: 0
    };
    setSpeakers((prev) => [...prev, newSp]);
    setSelectedSpeakerId(newSp.id);
    showToast(`已放置 ${model.name}`);
  };

  const handleApplyDiagnosticFix = (diag: DiagnosticItem) => {
    if (diag.type === 'blind') {
      const fillModel = activeCatalog.find((m) => m.type === 'point' && m.rmsWatts <= 250) || activeCatalog[activeCatalog.length - 1] || activeCatalog[0];
      setSpeakers((prev) => [
        ...prev,
        {
          id: nextSpeakerId('fix'),
          modelId: fillModel.id,
          x: Number(diag.x.toFixed(2)),
          y: Number((room.H - 0.25).toFixed(2)),
          z: Number(diag.z.toFixed(2)),
          pan: 0,
          tilt: -75,
          gain: -2.0
        }
      ]);
      showToast(`AI 已在盲区补充 ${fillModel.name}，配单与报价已同步更新`);
    } else if (diag.type === 'rt60') {
      setMaterials({ ceiling: 'mineral', wall: 'fabric', floor: 'carpet' });
      showToast('AI 已优化空间高吸声材质，RT60 混响时间显著降低');
    }
  };

  const handleExecuteAICommand = (rawText: string) => {
    const cmd = rawText.trim();
    if (!cmd) return;

    const dimMatch =
      cmd.match(/长\s*(\d+(?:\.\d+)?).*?宽\s*(\d+(?:\.\d+)?)(?:.*?高\s*(\d+(?:\.\d+)?))?/) ||
      cmd.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*[x×*]\s*(\d+(?:\.\d+)?))?/i);

    if (dimMatch) {
      const nextRoom: RoomConfig = {
        ...room,
        L: Math.max(3, Math.min(32, parseFloat(dimMatch[1]))),
        W: Math.max(2.5, Math.min(24, parseFloat(dimMatch[2]))),
        H: dimMatch[3] ? Math.max(2.3, Math.min(9, parseFloat(dimMatch[3]))) : room.H
      };
      setRoom(nextRoom);
      handleRunMainPA(nextRoom);
      showToast(`AI 已重构 ${nextRoom.L}×${nextRoom.W}×${nextRoom.H}m 空间并完成自动对准`);
      return;
    }

    const splMatch = cmd.match(/(\d{2})\s*dB/i);
    if (splMatch) {
      const val = Math.max(75, Math.min(95, parseInt(splMatch[1], 10)));
      setTargetSPL(val);
      showToast(`目标声压级已调整为 ${val} dB`);
      return;
    }

    if (cmd.includes('报价') || cmd.includes('配单') || cmd.includes('PDF') || cmd.includes('方案书')) {
      handleOpenBom();
    } else if (cmd.includes('H5') || cmd.includes('h5') || cmd.includes('分享') || cmd.includes('二维码')) {
      setH5Open(true);
    } else if (cmd.includes('白标') || cmd.includes('OEM') || cmd.includes('oem') || cmd.includes('品牌')) {
      setOemOpen(true);
    } else if (cmd.includes('向导') || cmd.includes('三套') || cmd.includes('预算')) {
      setWizardOpen(true);
    } else if (cmd.includes('吸顶') || cmd.includes('对比') || cmd.includes('自动布点')) {
      handleEnterGhostAB();
    } else if (cmd.includes('延时') || cmd.toLowerCase().includes('haas')) {
      setSpeakers((prev) => autoAlignSpeakerDelays(prev));
      showToast('已根据音箱纵深自动完成全厅 Haas 延时对齐 (+5ms)');
    } else if (cmd.includes('相干') || cmd.includes('梳状') || cmd.includes('相位')) {
      setCoherentPhase((v) => {
        const next = !v;
        showToast(next ? '已开启复数相干相位模式（实时显示延时与梳状滤波干涉）' : '已切换为非相干能量叠加模式');
        return next;
      });
    } else if (cmd.includes('坡度') || cmd.includes('阶梯')) {
      const rakeMatch = cmd.match(/(\d+(?:\.\d+)?)\s*(?:度|°)/);
      const nextRake = rakeMatch ? Math.max(0, Math.min(15, Math.round(parseFloat(rakeMatch[1])))) : 8;
      setRoom((r) => ({ ...r, seatingRakeDeg: nextRake }));
      showToast(`已设置阶梯听众席坡度为 ${nextRake}°`);
    } else if (cmd.includes('主扩') || cmd.includes('对准')) {
      handleRunMainPA();
    } else if (cmd.includes('降混响') || cmd.includes('吸声') || cmd.includes('混响')) {
      setMaterials({ ceiling: 'mineral', wall: 'fabric', floor: 'carpet' });
      showToast('AI 已切换高吸声材质组合，RT60 已显著降低');
    } else if (cmd.includes('脉冲') || cmd.includes('声波') || cmd.includes('动画')) {
      setWaveAnimEnabled(true);
      handleTriggerImpulse();
      showToast('已发射 3D 同步声波测试脉冲');
    } else if (cmd.includes('反射') || cmd.includes('声线')) {
      setShowRayTracing((v) => !v);
      showToast('已切换 ISM 一阶反射声线追踪');
    } else if (cmd.includes('诊断')) {
      setShowDiagnostics(true);
      showToast('已开启 3D 声场问题诊断气泡');
    } else if (cmd.includes('柱')) {
      const enable = !cmd.includes('关');
      setRoom((r) => ({ ...r, pillars: enable }));
      showToast(enable ? '已开启结构柱声影遮挡' : '已关闭结构柱');
    } else if (cmd.includes('清空')) {
      setGhostMode(false);
      setSpeakers([]);
      setSelectedSpeakerId(null);
      showToast('已清空全部音箱');
    } else {
      handleRunMainPA();
    }
  };

  const handleApplyOemPreset = (presetId: string) => {
    const preset = OEM_BRAND_PRESETS.find((p) => p.brand.id === presetId);
    if (!preset) return;
    const nextCatalog = preset.catalog.map((m) => ({ ...m }));
    // Preset accent is the single source of truth (mainstream catalogs are pinned to AURA green);
    // only the user's uploaded custom logo carries over between brand catalogs
    setBrand({ ...preset.brand, logoDataUrl: brand.logoDataUrl });
    setCatalog(nextCatalog);
    setPricing((p) => ({ ...p, overrides: {} }));
    // Ensure any previously placed custom modelId maps cleanly to a matching speaker type in the new brand catalog
    setSpeakers((prev) =>
      prev.map((sp) => {
        if (nextCatalog.some((m) => m.id === sp.modelId)) return sp;
        const oldModel = catalog.find((m) => m.id === sp.modelId);
        const fallback =
          nextCatalog.find((m) => m.type === (oldModel?.type || 'point')) || nextCatalog[0];
        return fallback ? { ...sp, modelId: fallback.id } : sp;
      })
    );
    showToast(`已切换至「${preset.brand.brandName}」产品库（${nextCatalog.length}款型号），声场与报价已实时同步`);
  };

  const selectedSpeaker = speakers.find((s) => s.id === selectedSpeakerId) || null;
  const selectedModel = selectedSpeaker ? activeCatalog.find((m) => m.id === selectedSpeaker.modelId) || activeCatalog[0] : null;
  const isStiHeatmap = heatmapStyle === 'sti';
  const scaleMinSPL = heatmapStyle === 'absolute' ? 70 : targetSPL - 10;
  const scaleMaxSPL = heatmapStyle === 'absolute' ? 102 : targetSPL + 8;
  const colorbarMarkerPct = isStiHeatmap
    ? ((0.6 - 0.3) / 0.55) * 100
    : Math.max(0, Math.min(100, ((targetSPL - scaleMinSPL) / Math.max(1, scaleMaxSPL - scaleMinSPL)) * 100));
  const colorbarGradient = isStiHeatmap
    ? 'linear-gradient(90deg, #b91c1c 0%, #f97316 27%, #facc15 45%, #84cc16 55%, #10b981 73%, #06b6d4 86%, #38bdf8 100%)'
    : heatmapStyle === 'turbo'
      ? 'linear-gradient(90deg, #30123b 0%, #4662d7 18%, #36aaf9 35%, #1ae4b6 50%, #72fe5e 65%, #faba39 80%, #f66b19 92%, #7a0403 100%)'
      : 'linear-gradient(90deg, #161e54 0%, #1e4ec4 15%, #0e94b2 30%, #10b47e 48%, #7ec22a 64%, #e4b622 78%, #e26624 90%, #b8222a 100%)';

  return (
    <div className="w-screen h-screen overflow-hidden relative text-white text-sm select-none">
      {/* 3D Full-Screen Viewport */}
      <div className="no-print fixed inset-0 w-full h-full z-0 viewport-grid-bg">
        <div ref={viewportHostRef} className="w-full h-full" />
      </div>

      {/* 3D Diagnostic Overlay Pins */}
      {showDiagnostics && (
        <div className="no-print fixed inset-0 pointer-events-none z-20 overflow-hidden">
          {diagnostics.map((d) => (
            <div
              key={d.id}
              ref={(el) => {
                diagElsRef.current[d.id] = el;
              }}
              style={{
                borderColor: d.type === 'ok' ? `${brand.accentColor}88` : 'rgba(245,158,11,0.55)'
              }}
              className="diag-pin glass-panel rounded-2xl px-3.5 py-2.5 border max-w-[260px]"
            >
              <div className="flex items-center gap-2">
                <span
                  style={{ backgroundColor: d.type === 'ok' ? brand.accentColor : '#F59E0B' }}
                  className="w-2 h-2 rounded-full"
                />
                <span className="font-semibold text-xs text-white">{d.title}</span>
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-1">{d.desc}</div>
              {d.fixLabel && (
                <button
                  onClick={() => handleApplyDiagnosticFix(d)}
                  style={{ backgroundColor: brand.accentColor }}
                  className="mt-2 w-full py-1.5 rounded-full text-black text-xs font-semibold hover:brightness-110 transition"
                >
                  {d.fixLabel}
                </button>
              )}
              <div className="diag-dot" />
            </div>
          ))}
        </div>
      )}

      {/* Hover Tooltip: Zero-Jargon Comfort Badge in Personal Mode, Full Technical Readout in Commercial Mode */}
      {hoverInfo &&
        (domain === 'personal' ? (
          (() => {
            const c = evaluateComfortGrade(hoverInfo.spl, targetSPL, hoverInfo.sti ?? metrics.sti, hoverInfo.drRatioDb ?? 0);
            return (
              <div
                style={{
                  left: Math.min(window.innerWidth - 210, hoverInfo.clientX + 16),
                  top: Math.max(66, hoverInfo.clientY - 56),
                  borderColor: `${c.color}70`
                }}
                className="no-print fixed pointer-events-none z-30 glass-panel rounded-xl px-3 py-2 border max-w-[210px]"
              >
                <div className="flex items-center gap-2">
                  <span style={{ backgroundColor: c.color }} className="w-2.5 h-2.5 rounded-full shrink-0" />
                  <span className="text-xs font-bold text-white">{c.label}</span>
                  <span style={{ color: c.color }} className="font-mono-num text-[11px] font-semibold ml-auto">
                    {c.score}分
                  </span>
                </div>
                <div className="text-[10px] text-[#D1D5DB] mt-1 leading-snug">{c.summary}</div>
                <div className="text-[10px] text-[#9CA3AF] mt-0.5">点击固定此处查看听感建议</div>
              </div>
            );
          })()
        ) : (
          <div
            style={{
              left: Math.min(window.innerWidth - 185, hoverInfo.clientX + 16),
              top: Math.max(66, hoverInfo.clientY - 56),
              borderColor: `${brand.accentColor}66`
            }}
            className="no-print fixed pointer-events-none z-30 glass-panel rounded-xl px-3 py-1.5 border"
          >
            <div className="flex items-center gap-2">
              <span style={{ backgroundColor: brand.accentColor }} className="w-2 h-2 rounded-full" />
              {isStiHeatmap && typeof hoverInfo.sti === 'number' ? (
                <span className="font-mono-num text-sm font-bold text-white">STI {hoverInfo.sti.toFixed(2)}</span>
              ) : (
                <span className="font-mono-num text-sm font-bold text-white">{hoverInfo.spl.toFixed(1)} dB</span>
              )}
            </div>
            {typeof hoverInfo.sti === 'number' && typeof hoverInfo.drRatioDb === 'number' && (
              <div className="font-mono-num text-[11px] text-[#D1D5DB] mt-0.5">
                {isStiHeatmap ? `${hoverInfo.spl.toFixed(1)} dB` : `STI ${hoverInfo.sti.toFixed(2)}`} · D/R{' '}
                {hoverInfo.drRatioDb > 0 ? '+' : ''}
                {hoverInfo.drRatioDb.toFixed(1)} dB
              </div>
            )}
            <div className="font-mono-num text-[11px] text-[#9CA3AF]">
              X: {hoverInfo.x.toFixed(1)}m · Z: {hoverInfo.z.toFixed(1)}m
            </div>
            <div className="text-[10px] text-[#6B7280] mt-0.5">点击固定 3D 听音探针</div>
          </div>
        ))}

      {domain === 'personal' ? (
        <PersonalWorkspace
          brand={brand}
          spaces={personalSpaces}
          activeSpaceId={activePersonalSpace.id}
          activeSpace={activePersonalSpace}
          proposals={personalProposals}
          catalog={PERSONAL_SPEAKER_CATALOG}
          metrics={metrics}
          viewMode={viewMode}
          waveAnimEnabled={waveAnimEnabled}
          showRayTracing={showRayTracing}
          showFurniture={showFurniture}
          pinnedProbe={pinnedProbe}
          allRoomsGrandTotal={allPersonalRoomsGrandTotal}
          onSelectSpace={(spaceId) => {
            const sp = personalSpaces.find((s) => s.id === spaceId);
            if (!sp) return;
            setActivePersonalSpaceId(sp.id);
            applyPersonalSpaceToViewport(sp);
            setViewMode('3d');
            setTimeout(() => vpRef.current?.setCameraView('3d'), 40);
          }}
          onAddQuickSpace={(sceneType) => {
            const created = createSpaceFromTemplate(sceneType);
            setPersonalSpaces((prev) => [...prev, created]);
            setActivePersonalSpaceId(created.id);
            applyPersonalSpaceToViewport(created);
            showToast(`已新增「${created.name}」并生成 3 套推荐音响方案`);
          }}
          onUpdateActiveSpace={(patch) => {
            const updated: PersonalSpaceItem = { ...activePersonalSpace, ...patch };
            setPersonalSpaces((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            applyPersonalSpaceToViewport(updated);
          }}
          onSelectTier={(tier) => {
            const updated: PersonalSpaceItem = { ...activePersonalSpace, selectedTier: tier };
            setPersonalSpaces((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            applyPersonalSpaceToViewport(updated, tier);
          }}
          onSwitchToCommercial={() => handleSwitchDomain('commercial', 'workbench')}
          onOpenFloorplanUpload={() => setFloorplanOpen(true)}
          onOpenDeepWizard={() => setWizardOpen(true)}
          onOpenBom={handleOpenBom}
          onOpenH5={() => setH5Open(true)}
          onViewModeChange={handleViewModeChange}
          onPlaySoundWave={() => {
            const next = !waveAnimEnabled;
            setWaveAnimEnabled(next);
            if (next) {
              handleTriggerImpulse();
              showToast('正在演示声音从音箱向房间扩散的路径，再按一次可暂停');
            } else {
              showToast('已暂停声音传播动画');
            }
          }}
          onToggleRayTracing={() => {
            setShowRayTracing((v) => {
              const next = !v;
              showToast(next ? '已显示声音碰到墙面和吊顶的反射路径' : '已隐藏墙面反射线');
              return next;
            });
          }}
          onToggleFurniture={() => setShowFurniture((v) => !v)}
          onPinSweetSpot={(x, z) => {
            vpRef.current?.pinProbeAt(x, z);
            showToast('已在 3D 房间中标出最舒服的黄金听音位');
          }}
          onClearProbe={() => vpRef.current?.clearPinnedProbe()}
        />
      ) : (
        <>
          {/* 1. Top Branded Action Bar (Commercial Engineering Workbench) */}
          <TopBar
            brand={brand}
            domain={domain}
            onDomainChange={(d) => handleSwitchDomain(d, 'workbench')}
        projectName={projectName}
        onProjectNameChange={setProjectName}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        grandTotal={bom.grandTotal}
        onOpenWizard={() => setWizardOpen(true)}
        onOpenBom={handleOpenBom}
        onOpenH5={() => setH5Open(true)}
        onOpenOem={() => setOemOpen(true)}
      />

      {/* 2. Left Tool Rail & Collapsible Drawer */}
      <LeftWorkbench
        brand={brand}
        domain={domain}
        onDomainChange={(d) => handleSwitchDomain(d, 'workbench')}
        room={room}
        materials={materials}
        metrics={metrics}
        catalog={activeCatalog}
        targetSPL={targetSPL}
        heatOpacity={heatOpacity}
        showContourGrid={showContourGrid}
        onSelectTemplate={handleSelectTemplate}
        onRoomChange={(patch) => setRoom((r) => ({ ...r, ...patch }))}
        onMaterialChange={(patch) => setMaterials((m) => ({ ...m, ...patch }))}
        onAddSpeaker={handleAddSpeaker}
        onTargetSPLChange={setTargetSPL}
        onHeatOpacityChange={setHeatOpacity}
        onToggleContourGrid={setShowContourGrid}
        onClearSpeakers={() => {
          setGhostMode(false);
          setSpeakers([]);
          setSelectedSpeakerId(null);
          showToast('已清空全部音箱');
        }}
        onApplyBrandPreset={handleApplyOemPreset}
        onOpenOemCatalog={() => setOemOpen(true)}
      />

      {/* 3. Slim Scientific SPL / STI Colorbar Legend (Bottom-Left) + Live Impulse / Probe HUD */}
      <WaveDemoToolbar
        accentColor={brand.accentColor}
        impulseInfo={impulseInfo}
        pinnedProbe={pinnedProbe}
        onClearProbe={() => vpRef.current?.clearPinnedProbe()}
        heatmapStyle={heatmapStyle}
        onHeatmapStyleChange={setHeatmapStyle}
        ambientNoiseDb={metrics.ambientNoiseDb}
        targetSPL={targetSPL}
        scaleMinSPL={scaleMinSPL}
        scaleMaxSPL={scaleMaxSPL}
        colorbarGradient={colorbarGradient}
        colorbarMarkerPct={colorbarMarkerPct}
      />

      {/* 4. Unified Right Real-Time Acoustic Telemetry & Zero-Scroll Control Deck */}
      <RightTelemetry
        brand={brand}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        heatmapStyle={heatmapStyle}
        onHeatmapStyleChange={setHeatmapStyle}
        freq={freq}
        onFreqChange={setFreq}
        targetSPL={targetSPL}
        onTargetSPLChange={setTargetSPL}
        heatOpacity={heatOpacity}
        onHeatOpacityChange={setHeatOpacity}
        showFurniture={showFurniture}
        onToggleFurniture={() => setShowFurniture((v) => !v)}
        showCones={showCones}
        onToggleCones={() => setShowCones((v) => !v)}
        showDiagnostics={showDiagnostics}
        onToggleDiagnostics={() => setShowDiagnostics((v) => !v)}
        waveAnimEnabled={waveAnimEnabled}
        showRayTracing={showRayTracing}
        waveSpeed={waveSpeed}
        audioEnabled={audioEnabled}
        impulseInfo={impulseInfo}
        onToggleWaveAnim={() => {
          setWaveAnimEnabled((v) => {
            const next = !v;
            showToast(next ? '已开启 3D 声波波前扩散演示' : '已暂停声波扩散动画');
            return next;
          });
        }}
        onToggleRayTracing={() => {
          setShowRayTracing((v) => {
            const next = !v;
            showToast(next ? '已开启直达声 + 一阶反射声线追踪' : '已隐藏反射声线');
            return next;
          });
        }}
        onCycleSpeed={() => {
          setWaveSpeed((s) => (s === 1.0 ? 1.8 : s === 1.8 ? 0.5 : 1.0));
        }}
        onToggleAudio={() => {
          setAudioEnabled((v) => {
            const next = !v;
            if (next) {
              playAcousticImpulse(metrics.rt60[1000], metrics.avgSPL);
              showToast(`已开启 RT60 声效试听（当前混响 ${metrics.rt60[1000].toFixed(2)}s）`);
            } else {
              showToast('已静音测试脉冲声效');
            }
            return next;
          });
        }}
        onTriggerImpulse={handleTriggerImpulse}
        metrics={metrics}
        compliance={compliance}
        gbStandardId={gbStandardId}
        usePrecisionISM={usePrecisionISM}
        coherentPhase={coherentPhase}
        activeSpeakers={activeSpeakers}
        catalog={activeCatalog}
        selectedSpeaker={selectedSpeaker}
        selectedModel={selectedModel}
        ghostMode={ghostMode}
        onSelectSpeaker={(id) => setSelectedSpeakerId(id)}
        onGbStandardChange={(id) => {
          setGbStandardId(id);
          showToast(`已切换核验国标：GB/T 28049 (${id})`);
        }}
        onTogglePrecisionISM={() => {
          setUsePrecisionISM((v) => {
            const next = !v;
            showToast(next ? '已开启 ISM 6面一阶镜像反射精算引擎' : '已切换至直达声极速交互模式');
            return next;
          });
        }}
        onToggleCoherentPhase={() => {
          setCoherentPhase((v) => {
            const next = !v;
            showToast(next ? '已开启相干相位模式（含 DSP 延时与梳状滤波干涉）' : '已切换为非相干能量叠加模式');
            return next;
          });
        }}
        onAutoAlignDelays={() => {
          setSpeakers((prev) => autoAlignSpeakerDelays(prev));
          showToast('已按音箱前后纵深自动完成 Haas 延时对齐 (+5ms 优先效应)');
        }}
        onUpdateSpeaker={(id, patch) => {
          setSpeakers((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
        }}
        onDeselect={() => setSelectedSpeakerId(null)}
        onDuplicateSpeaker={(id) => {
          const sp = speakers.find((s) => s.id === id);
          if (!sp) return;
          const copy = { ...sp, id: nextSpeakerId('sp'), x: Number((sp.x + 1.2).toFixed(2)) };
          setSpeakers((prev) => [...prev, copy]);
          setSelectedSpeakerId(copy.id);
        }}
        onDeleteSpeaker={(id) => {
          setSpeakers((prev) => prev.filter((s) => s.id !== id));
          setSelectedSpeakerId(null);
        }}
        onOpenVerify={() => setVerifyOpen(true)}
      />

      {/* 5. Bottom Floating AI Command Bar */}
      <AICommandBar
        accentColor={brand.accentColor}
        ghostMode={ghostMode}
        ghostPlans={ghostPlans}
        activeGhostPlan={activeGhostPlan}
        onSelectGhostPlan={setActiveGhostPlan}
        onApplyGhostPlan={handleApplyGhostPlan}
        onCancelGhost={() => setGhostMode(false)}
        onExecuteCommand={handleExecuteAICommand}
        onTriggerCeilingAB={handleEnterGhostAB}
        onTriggerMainPA={() => handleRunMainPA()}
      />
        </>
      )}

      {/* First-Visit Dual-Entry Portal (Personal/Office vs Commercial) */}
      <EntryPortalModal
        open={entryPortalOpen}
        currentDomain={domain}
        brand={brand}
        onClose={() => {
          try {
            sessionStorage.setItem(SESSION_ENTRY_KEY, '1');
          } catch {
            // ignore
          }
          setEntryPortalOpen(false);
        }}
        onChooseDomain={(nextDomain, action) => handleSwitchDomain(nextDomain, action)}
      />

      {/* ==================== LAZY-LOADED FLAGSHIP MODALS ==================== */}
      <Suspense fallback={<ModalLoadingFallback />}>
        {floorplanOpen && (
          <FloorplanUploadModal
            open={floorplanOpen}
            brand={brand}
            onClose={() => setFloorplanOpen(false)}
            onApplySpaces={(recognizedSpaces, planTitle) => {
              setPersonalSpaces(recognizedSpaces);
              const first = recognizedSpaces[0];
              if (first) {
                setActivePersonalSpaceId(first.id);
                applyPersonalSpaceToViewport(first);
                setProjectName(`${planTitle} · ${first.name}`);
                setViewMode('3d');
                setTimeout(() => vpRef.current?.setCameraView('3d'), 50);
              }
              showToast(`已识别并生成 ${recognizedSpaces.length} 个独立 3D 空间与专属音响方案`);
            }}
          />
        )}
        {wizardOpen && (
          <SalesWizardModal
            open={wizardOpen}
            onClose={() => setWizardOpen(false)}
            domain={domain}
            brand={brand}
            commercialCatalog={catalog}
            initialProjectName={projectName}
            initialClientName={pricing.clientName}
            initialRoom={room}
            initialMaterials={materials}
            pricing={pricing}
            freq={freq}
            usePrecisionISM={usePrecisionISM}
            onApplyProposal={(p) => {
              setGhostMode(false);
              if (p.domain !== domain) {
                setDomain(p.domain);
                try {
                  localStorage.setItem(STORAGE_DOMAIN_KEY, p.domain);
                } catch {
                  // ignore
                }
              }
              setProjectName(p.projectName);
              setPricing((prev) => ({ ...prev, clientName: p.clientName, overrides: {} }));
              setRoom(p.room);
              setMaterials(p.materials);
              setTargetSPL(p.targetSPL);
              setSpeakers(p.speakers);
              setSelectedSpeakerId(null);
              showToast(`已生成「${p.tierLabel}」（共 ${p.speakers.length} 只音箱），全套清单与 3D 热力图已就绪`);
              setTimeout(() => {
                vpRef.current?.setCameraView('3d');
                if (p.openAfter === 'bom') {
                  if (vpRef.current) setSnapshots(vpRef.current.captureSnapshots());
                  setBomOpen(true);
                } else if (p.openAfter === 'h5') {
                  setH5Open(true);
                }
              }, 80);
            }}
          />
        )}

        {bomOpen && (
          <BomProposalModal
            open={bomOpen}
            onClose={() => setBomOpen(false)}
            brand={brand}
            projectName={projectName}
            room={room}
            materials={materials}
            targetSPL={targetSPL}
            metrics={metrics}
            compliance={compliance}
            bom={bom}
            pricing={pricing}
            snapshots={snapshots}
            benchmarkSummary={benchmarkSummary}
            measuredRt60={measuredRt60}
            onUpdatePricing={(patch) => setPricing((prev) => ({ ...prev, ...patch }))}
            onOverrideLine={(lineId, patch) => {
              setPricing((prev) => ({
                ...prev,
                overrides: {
                  ...prev.overrides,
                  [lineId]: { ...prev.overrides[lineId], ...patch }
                }
              }));
            }}
            onResetOverrides={() => {
              setPricing((prev) => ({ ...prev, overrides: {} }));
              showToast('已恢复 AI 自动配单数量与单价');
            }}
            onOpenH5={() => {
              setBomOpen(false);
              setH5Open(true);
            }}
          />
        )}

        {h5Open && (
          <H5ShareModal
            open={h5Open}
            onClose={() => setH5Open(false)}
            brand={brand}
            projectName={projectName}
            room={room}
            materials={materials}
            freq={freq}
            targetSPL={targetSPL}
            speakers={activeSpeakers}
            catalog={activeCatalog}
            metrics={metrics}
            gbStandardId={gbStandardId}
            usePrecisionISM={usePrecisionISM}
            coherentPhase={coherentPhase}
            bom={bom}
            pricing={pricing}
            onUpdateSalesCard={(patch: Partial<SalesCard>) => {
              setBrand((prev) => ({ ...prev, salesCard: { ...prev.salesCard, ...patch } }));
            }}
            onOpenStandalonePreview={(payload) => {
              setH5Open(false);
              onEnterStandaloneH5(payload);
            }}
          />
        )}

        {oemOpen && (
          <OemAdminModal
            open={oemOpen}
            onClose={() => setOemOpen(false)}
            brand={brand}
            catalog={catalog}
            onApplyPreset={handleApplyOemPreset}
            onUpdateBrand={(patch) => setBrand((prev) => ({ ...prev, ...patch }))}
            onUpdateCatalog={(nextCat) => setCatalog(nextCat)}
            onNotify={showToast}
          />
        )}

        {verifyOpen && (
          <VerificationModal
            open={verifyOpen}
            onClose={() => setVerifyOpen(false)}
            brand={brand}
            projectName={projectName}
            room={room}
            materials={materials}
            speakers={activeSpeakers}
            catalog={activeCatalog}
            freq={freq}
            targetSPL={targetSPL}
            usePrecisionISM={usePrecisionISM}
            coherentPhase={coherentPhase}
            metrics={metrics}
            pinnedCoord={pinnedProbe ? { x: pinnedProbe.x, z: pinnedProbe.z } : null}
            benchmarkPoints={benchmarkPoints}
            onBenchmarkPointsChange={setBenchmarkPoints}
            measuredRt60={measuredRt60}
            onMeasuredRt60Change={setMeasuredRt60}
            onOpenOemCatalog={() => setOemOpen(true)}
            onNotify={showToast}
          />
        )}
      </Suspense>

      {/* Toast Notification */}
      <div
        className={`no-print fixed top-[118px] sm:top-[122px] left-1/2 -translate-x-1/2 z-50 pointer-events-none max-w-[92vw] transition-opacity duration-200 ${
          toastMsg ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          style={{ borderColor: `${brand.accentColor}77` }}
          className="glass-panel border text-white px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm shadow-lg text-center truncate"
        >
          {toastMsg}
        </div>
      </div>
    </div>
  );
}
