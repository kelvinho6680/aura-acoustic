import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Home,
  Sparkles,
  Wand2,
  X
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getTemplatesByDomain, PERSONAL_SPEAKER_CATALOG, ROOM_TEMPLATES } from '../data/catalog';
import { computeRoomModes, computeRT60, generateGuidedProposals } from '../engine/acoustics';
import { calculateBom, formatCurrency } from '../engine/bomEngine';
import type {
  AppDomain,
  BomPricingConfig,
  BrandConfig,
  BudgetLevel,
  FreqBand,
  GuidedPriority,
  GuidedUsageId,
  InstallPreference,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SpeakerModel,
  TierKey,
  TierProposal
} from '../types/acoustic';
import { InlineNumberInput } from './InlineNumberInput';
import { ModalShell } from './ModalShell';
import { VenueIllustration } from './VenueIllustration';

interface SalesWizardModalProps {
  open: boolean;
  onClose: () => void;
  domain: AppDomain;
  brand: BrandConfig;
  commercialCatalog: SpeakerModel[];
  initialProjectName: string;
  initialClientName: string;
  initialRoom: RoomConfig;
  initialMaterials: MaterialSelection;
  pricing: BomPricingConfig;
  freq: FreqBand;
  usePrecisionISM?: boolean;
  onApplyProposal: (payload: {
    domain: AppDomain;
    projectName: string;
    clientName: string;
    room: RoomConfig;
    materials: MaterialSelection;
    targetSPL: number;
    speakers: PlacedSpeaker[];
    tierLabel: string;
    openAfter?: 'bom' | 'h5';
  }) => void;
}

const DECOR_STYLES: Array<{
  id: 'hard' | 'balanced' | 'acoustic';
  name: string;
  desc: string;
  materials: MaterialSelection;
}> = [
  {
    id: 'hard',
    name: '偏硬装修（玻璃/瓷砖/乳胶漆）',
    desc: '常见客厅、落地窗办公区或现代展厅，声音反射偏多',
    materials: { ceiling: 'gypsum', wall: 'glass', floor: 'marble' }
  },
  {
    id: 'balanced',
    name: '常规精装（推荐）',
    desc: '木地板/地毯 + 吊顶 + 窗帘或木饰面，日常最常见',
    materials: { ceiling: 'mineral', wall: 'wood_perf', floor: 'carpet' }
  },
  {
    id: 'acoustic',
    name: '专业吸声软装',
    desc: '吸声吊顶 + 布艺软包 + 厚地毯，混响短、声音最干净',
    materials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  }
];

const USAGE_OPTIONS: Record<
  AppDomain,
  Array<{ id: GuidedUsageId; label: string; desc: string; splHint: number }>
> = {
  personal: [
    { id: 'movie', label: '沉浸观影/追剧', desc: '电影临场感与立体包围', splHint: 80 },
    { id: 'music', label: '高保真听歌', desc: '人声细腻、立体声像准', splHint: 76 },
    { id: 'video_call', label: '远程视频会议', desc: '语音清晰、不回声不刺耳', splHint: 78 },
    { id: 'bgm', label: '轻柔背景音乐', desc: '全屋均匀舒适、不打扰交流', splHint: 74 },
    { id: 'party', label: '聚会 / K歌娱乐', desc: '大动态氛围与充沛响度', splHint: 84 }
  ],
  commercial: [
    { id: 'speech', label: '领导演讲 / 汇报', desc: '人声饱满清晰、防啸叫', splHint: 86 },
    { id: 'conference', label: '远程视频会议', desc: '高清晰度 STI 与均匀覆盖', splHint: 82 },
    { id: 'teaching', label: '学校教学授课', desc: '久听不累、控混响无死角', splHint: 80 },
    { id: 'performance', label: '影院 / 演出扩声', desc: '高声压余量与冲击力', splHint: 90 },
    { id: 'commercial_bgm', label: '商业背景广播', desc: '均匀柔和覆盖、隐形美观', splHint: 78 }
  ]
};

const INSTALL_OPTIONS: Array<{ id: InstallPreference; label: string; desc: string }> = [
  { id: 'any', label: 'AI 自动推荐', desc: '按声学效果最优匹配' },
  { id: 'ceiling', label: '吸顶隐形安装', desc: '藏入吊顶，不占空间' },
  { id: 'wall_column', label: '超薄壁挂音柱', desc: '贴墙美观，强抑回声' },
  { id: 'stand_main', label: '落地 / 挂墙主箱', desc: '动态最好，适合观影演出' }
];

const PRIORITY_OPTIONS: Array<{ id: GuidedPriority; label: string; desc: string }> = [
  { id: 'clarity', label: '人声最清晰', desc: '优先控混响与语音 STI' },
  { id: 'immersion', label: '沉浸包围感', desc: '优先环绕/补声临场体验' },
  { id: 'minimal', label: '极简颜值', desc: '尽量隐形、不破坏装修' },
  { id: 'budget', label: '性价比优先', desc: '够用且控制总预算' }
];

const BUDGET_OPTIONS: Array<{ id: BudgetLevel; label: string; rangePersonal: string; rangeCommercial: string }> = [
  { id: 'entry', label: '入门实用', rangePersonal: '约 ¥4k – ¥8k', rangeCommercial: '预算精简控成本' },
  { id: 'balanced', label: '均衡性价比', rangePersonal: '约 ¥8k – ¥1.6万', rangeCommercial: '标准中标配置' },
  { id: 'premium', label: '旗舰一步到位', rangePersonal: '¥1.6万以上', rangeCommercial: '标杆级零死角' }
];

const QUICK_SIZES: Record<AppDomain, Array<{ label: string; L: number; W: number; H: number }>> = {
  personal: [
    { label: '13㎡ 书房', L: 4.0, W: 3.2, H: 2.6 },
    { label: '23㎡ 客厅', L: 5.5, W: 4.2, H: 2.7 },
    { label: '28㎡ 影音/会议', L: 6.2, W: 4.5, H: 2.8 },
    { label: '96㎡ 开放办公', L: 12.0, W: 8.0, H: 3.0 }
  ],
  commercial: [
    { label: '70㎡ 会议/教室', L: 10.0, W: 7.0, H: 3.2 },
    { label: '160㎡ 影院/中型厅', L: 16.0, W: 10.0, H: 5.0 },
    { label: '216㎡ 报告厅', L: 18.0, W: 12.0, H: 4.5 },
    { label: '468㎡ 大礼堂', L: 26.0, W: 18.0, H: 7.5 }
  ]
};

function defaultUsagesForScene(domain: AppDomain, sceneId: string): GuidedUsageId[] {
  if (domain === 'personal') {
    if (sceneId === 'living') return ['movie', 'music'];
    if (sceneId === 'home_cinema') return ['movie', 'party'];
    if (sceneId === 'study') return ['music'];
    if (sceneId === 'small_office') return ['video_call'];
    if (sceneId === 'open_office') return ['bgm'];
    return ['movie', 'music'];
  }
  if (sceneId === 'meeting') return ['conference', 'speech'];
  if (sceneId === 'classroom') return ['teaching'];
  if (sceneId === 'cinema' || sceneId === 'theater' || sceneId === 'banquet') return ['performance'];
  return ['speech', 'conference'];
}

export function SalesWizardModal({
  open,
  onClose,
  domain: initialDomain,
  brand,
  commercialCatalog,
  initialProjectName,
  initialClientName,
  initialRoom,
  pricing,
  freq,
  usePrecisionISM = true,
  onApplyProposal
}: SalesWizardModalProps) {
  const initDomain = initialDomain;
  const initTemplates = getTemplatesByDomain(initDomain);
  const initTpl = initTemplates.find((t) => t.id === initialRoom.sceneType) || initTemplates[0];
  const initRoom: RoomConfig = initTpl
    ? {
        L: initTpl.id === initialRoom.sceneType ? initialRoom.L : initTpl.L,
        W: initTpl.id === initialRoom.sceneType ? initialRoom.W : initTpl.W,
        H: initTpl.id === initialRoom.sceneType ? initialRoom.H : initTpl.H,
        He: initTpl.He,
        seatingRakeDeg: initTpl.seatingRakeDeg ?? 0,
        ambientNoiseDb: initTpl.ambientNoiseDb,
        ceilingType: initTpl.ceilingType,
        pillars: initTpl.pillars,
        sceneType: initTpl.id,
        domain: initDomain
      }
    : initialRoom;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [domain, setDomain] = useState<AppDomain>(initDomain);
  const [sceneId, setSceneId] = useState<string>(initTpl?.id || initialRoom.sceneType || (initDomain === 'personal' ? 'living' : 'hall'));
  const [projectName, setProjectName] = useState<string>(initialProjectName);
  const [clientName, setClientName] = useState<string>(initialClientName);
  const [room, setRoom] = useState<RoomConfig>(initRoom);
  const [decorId, setDecorId] = useState<'hard' | 'balanced' | 'acoustic'>(() => {
    const id = initTpl?.id;
    if (id === 'classroom' || id === 'living') return 'hard';
    if (id === 'meeting' || id === 'cinema' || id === 'home_cinema') return 'acoustic';
    return 'balanced';
  });
  const [targetSPL, setTargetSPL] = useState<number>(initTpl?.defaultTargetSPL ?? (initDomain === 'personal' ? 78 : 86));

  // Guided AI requirement selections
  const [usages, setUsages] = useState<GuidedUsageId[]>(() => defaultUsagesForScene(initDomain, initTpl?.id || 'hall'));
  const [installPref, setInstallPref] = useState<InstallPreference>(initTpl?.id === 'open_office' ? 'ceiling' : 'any');
  const [priority, setPriority] = useState<GuidedPriority>(initDomain === 'personal' ? 'immersion' : 'clarity');
  const [budgetLevel, setBudgetLevel] = useState<BudgetLevel>('balanced');
  const [pickedTier, setPickedTier] = useState<TierKey | null>(null);

  const accent = brand.accentColor;
  const activeTemplates = useMemo(() => getTemplatesByDomain(domain), [domain]);
  const activeCatalog = domain === 'personal' ? PERSONAL_SPEAKER_CATALOG : commercialCatalog;
  const selectedDecor = DECOR_STYLES.find((d) => d.id === decorId) || DECOR_STYLES[1];

  const handleSwitchDomain = (nextDomain: AppDomain) => {
    if (nextDomain === domain) return;
    setDomain(nextDomain);
    const firstTpl = getTemplatesByDomain(nextDomain)[0];
    if (firstTpl) {
      handleSelectScene(firstTpl.id, nextDomain);
    }
    setPriority(nextDomain === 'personal' ? 'immersion' : 'clarity');
  };

  const handleSelectScene = (tplId: string, forcedDomain?: AppDomain) => {
    const tpl = ROOM_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const effDomain = forcedDomain ?? tpl.domain;
    setSceneId(tpl.id);
    setRoom({
      L: tpl.L,
      W: tpl.W,
      H: tpl.H,
      He: tpl.He,
      seatingRakeDeg: tpl.seatingRakeDeg ?? 0,
      ambientNoiseDb: tpl.ambientNoiseDb,
      ceilingType: tpl.ceilingType,
      pillars: tpl.pillars,
      sceneType: tpl.id,
      domain: effDomain
    });
    setTargetSPL(tpl.defaultTargetSPL);
    setUsages(defaultUsagesForScene(effDomain, tpl.id));
    if (tpl.id === 'classroom' || tpl.id === 'living') setDecorId('hard');
    else if (tpl.id === 'meeting' || tpl.id === 'cinema' || tpl.id === 'home_cinema') setDecorId('acoustic');
    else setDecorId('balanced');
    setInstallPref(tpl.id === 'open_office' ? 'ceiling' : 'any');
    setProjectName(`${clientName ? clientName + '_' : ''}${tpl.name}音响方案`);
  };

  const toggleUsage = (id: GuidedUsageId) => {
    setUsages((prev) => {
      const next = prev.includes(id)
        ? prev.length > 1
          ? prev.filter((u) => u !== id)
          : prev
        : [...prev, id];
      const opts = USAGE_OPTIONS[domain];
      const matchedSpls = next
        .map((uid) => opts.find((o) => o.id === uid)?.splHint)
        .filter((v): v is number => typeof v === 'number');
      if (matchedSpls.length > 0) {
        setTargetSPL(Math.max(...matchedSpls));
      }
      return next;
    });
  };

  const proposals: TierProposal[] = useMemo(() => {
    if (!open || step !== 3) return [];
    const effectiveRoom: RoomConfig = { ...room, domain, sceneType: sceneId };
    return generateGuidedProposals(
      {
        domain,
        sceneId,
        usages,
        installPref,
        budgetLevel,
        decorId,
        priority,
        room: effectiveRoom,
        targetSPL
      },
      selectedDecor.materials,
      activeCatalog,
      freq,
      (speakers) => calculateBom(speakers, activeCatalog, effectiveRoom, pricing, brand.brandName).grandTotal,
      usePrecisionISM
    );
  }, [
    open,
    step,
    room,
    domain,
    sceneId,
    usages,
    installPref,
    budgetLevel,
    decorId,
    priority,
    targetSPL,
    selectedDecor.materials,
    activeCatalog,
    freq,
    pricing,
    brand.brandName,
    usePrecisionISM
  ]);

  const recommendedTier: TierKey = proposals.find((p) => p.recommended)?.tier || 'standard';
  const selectedTier: TierKey = pickedTier ?? recommendedTier;

  const modalInfo = useMemo(() => {
    if (!open || step !== 3) return null;
    const rt = computeRT60({ ...room, domain, sceneType: sceneId }, selectedDecor.materials).rt[1000];
    return computeRoomModes({ ...room, domain, sceneType: sceneId }, rt);
  }, [open, step, room, domain, sceneId, selectedDecor.materials]);

  const activeProposal = proposals.find((p) => p.tier === selectedTier) || proposals[1] || proposals[0];

  const summarizeSpeakers = (speakers: PlacedSpeaker[]) => {
    const map = new Map<string, number>();
    speakers.forEach((s) => map.set(s.modelId, (map.get(s.modelId) || 0) + 1));
    return Array.from(map.entries())
      .map(([id, qty]) => {
        const m = activeCatalog.find((c) => c.id === id);
        return `${qty}× ${m ? m.name.replace(/^AURA\s+/, '') : id}`;
      })
      .join(' + ');
  };

  const handleCommit = (openAfter?: 'bom' | 'h5') => {
    if (!activeProposal) return;
    onApplyProposal({
      domain,
      projectName: projectName.trim() || 'AI 智能音响方案',
      clientName: clientName.trim(),
      room: { ...room, domain, sceneType: sceneId },
      materials: selectedDecor.materials,
      targetSPL,
      speakers: activeProposal.speakers,
      tierLabel: activeProposal.label,
      openAfter
    });
    setStep(1);
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      panelClassName="max-w-4xl max-h-[92vh]"
      backdropClassName="no-print p-3 sm:p-5"
    >
      {/* Header */}
      <div className="px-6 py-4 sm:py-5 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            style={{ backgroundColor: `${accent}1c`, borderColor: `${accent}55`, color: accent }}
            className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
          >
            <Wand2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white">AI 智能音响选型向导</h2>
            <p className="text-[13px] text-[#9CA3AF] mt-0.5">
              勾选你的空间与听音需求，AI 自动仿真并生成 3 套差异化音响配置方案
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-[#9CA3AF] hover:text-white p-2 rounded-xl hover:bg-white/10 transition shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Stepper */}
      <div className="px-6 py-3 bg-[#090B0E]/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {(
            [
              { n: 1 as const, title: '1. 选入口与场景' },
              { n: 2 as const, title: '2. 勾选需求与房间' },
              { n: 3 as const, title: '3. AI 多方案对比' }
            ]
          ).map((s, idx) => {
            const active = step === s.n;
            const done = step > s.n;
            return (
              <div key={s.n} className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  disabled={s.n > step}
                  onClick={() => {
                    if (s.n < step) setStep(s.n);
                  }}
                  style={
                    active
                      ? {
                          backgroundColor: `${accent}1f`,
                          borderColor: `${accent}85`,
                          boxShadow: `0 0 18px ${accent}24`
                        }
                      : done
                        ? {
                            backgroundColor: `${accent}10`,
                            borderColor: `${accent}40`
                          }
                        : undefined
                  }
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-full border transition ${
                    active
                      ? ''
                      : done
                        ? 'cursor-pointer hover:brightness-110'
                        : 'bg-white/[0.02] border-white/8 cursor-default'
                  }`}
                >
                  <span
                    style={
                      active
                        ? { backgroundColor: accent, color: '#000' }
                        : done
                          ? { backgroundColor: `${accent}30`, color: accent }
                          : undefined
                    }
                    className={`w-5 h-5 rounded-full flex items-center justify-center font-mono-num font-bold text-xs shrink-0 ${
                      active || done ? '' : 'bg-white/10 text-[#6B7280]'
                    }`}
                  >
                    {done ? <Check className="w-3 h-3" /> : s.n}
                  </span>
                  <span
                    style={active ? { color: accent } : undefined}
                    className={
                      active
                        ? 'font-bold whitespace-nowrap'
                        : done
                          ? 'text-white font-medium whitespace-nowrap'
                          : 'text-[#6B7280] whitespace-nowrap'
                    }
                  >
                    {s.title}
                  </span>
                </button>
                {idx < 2 && (
                  <div
                    style={done ? { backgroundColor: accent } : undefined}
                    className={`hidden sm:block w-6 h-0.5 rounded-full transition-colors ${
                      done ? '' : 'bg-white/12'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[#D1D5DB]">
          {domain === 'personal' ? <Home className="w-3.5 h-3.5" style={{ color: accent }} /> : <Building2 className="w-3.5 h-3.5" style={{ color: accent }} />}
          <span>{domain === 'personal' ? '个人 / 办公室模式' : '商业 / 工程模式'}</span>
        </span>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
        {step === 1 && (
          <div className="space-y-5">
            {/* Domain Switcher */}
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'personal' as const,
                    title: '个人 / 办公室',
                    sub: '客厅影音 · 书房监听 · 小会议室 · 开放办公',
                    icon: Home
                  },
                  {
                    id: 'commercial' as const,
                    title: '商业 / 工程项目',
                    sub: '报告厅 · 高管会议 · 教室 · 影院 · 剧院 · 宴会厅',
                    icon: Building2
                  }
                ]
              ).map((item) => {
                const Icon = item.icon;
                const active = domain === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSwitchDomain(item.id)}
                    style={
                      active
                        ? {
                            backgroundColor: `${accent}16`,
                            borderColor: `${accent}85`,
                            boxShadow: `0 0 20px ${accent}18`
                          }
                        : undefined
                    }
                    className={`text-left p-3.5 rounded-2xl border transition flex items-center gap-3 cursor-pointer ${
                      active
                        ? ''
                        : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div
                      style={
                        active
                          ? { backgroundColor: accent, color: '#000' }
                          : undefined
                      }
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? '' : 'bg-white/[0.07] text-[#9CA3AF]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <span>{item.title}</span>
                        {active && <CheckCircle2 style={{ color: accent }} className="w-4 h-4 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] truncate mt-0.5">{item.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Scene Picker */}
            <div>
              <div className="text-[13px] font-medium text-[#D1D5DB] mb-3">
                {domain === 'personal'
                  ? '选择你的居家或办公空间（自动匹配尺寸、3D 家具与轻量设备库）'
                  : '选择商业工程场地类型（自动匹配尺寸、阶梯坡度与国标验收要求）'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {activeTemplates.map((tpl) => {
                  const active = sceneId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectScene(tpl.id)}
                      style={
                        active
                          ? {
                              backgroundColor: `${accent}14`,
                              borderColor: `${accent}80`,
                              boxShadow: `0 0 20px ${accent}18`
                            }
                          : undefined
                      }
                      className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                        active
                          ? ''
                          : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                      }`}
                    >
                      <VenueIllustration sceneType={tpl.id} active={active} accent={accent} />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-semibold text-white truncate">{tpl.name}</span>
                        <span
                          style={active ? { color: accent } : undefined}
                          className={`font-mono-num text-xs shrink-0 ${active ? 'font-semibold' : 'text-[#D1D5DB]'}`}
                        >
                          {tpl.L}×{tpl.W}×{tpl.H}m
                        </span>
                      </div>
                      <p className="text-xs text-[#9CA3AF] mt-1.5 leading-relaxed">{tpl.subtitle}</p>
                      <div className="mt-2.5 flex items-center justify-between text-xs font-mono-num">
                        <span className="text-[#8B929E]">
                          约 {Math.round(tpl.L * tpl.W)}㎡ · 目标 {tpl.defaultTargetSPL} dB
                        </span>
                        {active && <CheckCircle2 style={{ color: accent }} className="w-4 h-4 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Naming */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-white/10">
              <div>
                <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  {domain === 'personal' ? '房间 / 称呼备注（选填）' : '甲方单位名称（选填）'}
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={domain === 'personal' ? '例如：我家客厅 / 3楼研发会议室' : '例如：华东建设集团 / 高新区管委会'}
                  className="w-full h-10 bg-[#0F1215] border border-white/15 rounded-xl px-3.5 text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-white/40"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">方案名称</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder={domain === 'personal' ? '例如：客厅沉浸影院音响方案' : '例如：二楼多功能报告厅扩声方案'}
                  className="w-full h-10 bg-[#0F1215] border border-white/15 rounded-xl px-3.5 text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-white/40"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            {/* 1. Core Usage Multi-Select */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[13px] font-semibold text-white">1. 你主要用来做什么？（可多选）</span>
                <span className="text-xs text-[#9CA3AF]">AI 将据此自动决定音箱形态与声压目标</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {USAGE_OPTIONS[domain].map((u) => {
                  const active = usages.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleUsage(u.id)}
                      style={
                        active
                          ? { backgroundColor: `${accent}18`, borderColor: `${accent}80` }
                          : undefined
                      }
                      className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                        active
                          ? ''
                          : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-white">{u.label}</span>
                        {active && <Check style={{ color: accent }} className="w-3.5 h-3.5 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] mt-1 leading-snug">{u.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Install Pref + Priority + Budget */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Install Preference */}
              <div className="bg-white/[0.025] border border-white/10 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-white">2. 安装方式偏好</div>
                <div className="grid grid-cols-2 gap-2">
                  {INSTALL_OPTIONS.map((opt) => {
                    const active = installPref === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setInstallPref(opt.id)}
                        style={
                          active
                            ? { backgroundColor: `${accent}18`, borderColor: `${accent}78`, color: '#fff' }
                            : undefined
                        }
                        className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                          active ? '' : 'bg-black/30 border-white/10 text-[#D1D5DB] hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                        <div className="text-[10px] text-[#9CA3AF] mt-0.5 leading-snug">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Priority */}
              <div className="bg-white/[0.025] border border-white/10 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-white">3. 最看重哪一点？</div>
                <div className="grid grid-cols-2 gap-2">
                  {PRIORITY_OPTIONS.map((opt) => {
                    const active = priority === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPriority(opt.id)}
                        style={
                          active
                            ? { backgroundColor: `${accent}18`, borderColor: `${accent}78`, color: '#fff' }
                            : undefined
                        }
                        className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                          active ? '' : 'bg-black/30 border-white/10 text-[#D1D5DB] hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                        <div className="text-[10px] text-[#9CA3AF] mt-0.5 leading-snug">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Budget */}
              <div className="bg-white/[0.025] border border-white/10 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-white">4. 期望预算档位</div>
                <div className="space-y-1.5">
                  {BUDGET_OPTIONS.map((opt) => {
                    const active = budgetLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBudgetLevel(opt.id)}
                        style={
                          active
                            ? { backgroundColor: `${accent}18`, borderColor: `${accent}78` }
                            : undefined
                        }
                        className={`w-full text-left px-3 py-2 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                          active ? '' : 'bg-black/30 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <span className="text-xs font-semibold text-white">{opt.label}</span>
                        <span style={active ? { color: accent } : undefined} className="text-[11px] font-mono-num text-[#9CA3AF]">
                          {domain === 'personal' ? opt.rangePersonal : opt.rangeCommercial}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 5. Room Dimensions + Quick Size Chips */}
            <div className="space-y-3 pt-1 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-white">
                  5. 房间尺寸（当前约 <span style={{ color: accent }} className="font-mono-num">{Math.round(room.L * room.W)}㎡</span>）
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_SIZES[domain].map((qs) => (
                    <button
                      key={qs.label}
                      type="button"
                      onClick={() => setRoom((r) => ({ ...r, L: qs.L, W: qs.W, H: qs.H }))}
                      className="px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/12 text-[11px] text-[#D1D5DB] transition cursor-pointer"
                    >
                      {qs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {(
                  [
                    { key: 'L', label: '房间长度 L', min: 3.0, max: 32, step: 0.2 },
                    { key: 'W', label: '房间宽度 W', min: 2.5, max: 24, step: 0.2 },
                    { key: 'H', label: '房间净高 H', min: 2.3, max: 9.0, step: 0.1 }
                  ] as const
                ).map((dim) => (
                  <div key={dim.key} className="group bg-white/[0.03] border border-white/12 rounded-2xl p-3.5">
                    <div className="flex justify-between items-center text-xs mb-2.5">
                      <span className="text-[#9CA3AF]">{dim.label}</span>
                      <InlineNumberInput
                        value={room[dim.key]}
                        min={dim.min}
                        max={dim.max}
                        step={0.1}
                        decimals={1}
                        maxDecimals={2}
                        unit="m"
                        accent={accent}
                        inputClassName="text-base font-bold"
                        ariaLabel={dim.label}
                        onChange={(val) => setRoom((r) => ({ ...r, [dim.key]: val }))}
                      />
                    </div>
                    <input
                      type="range"
                      min={dim.min}
                      max={dim.max}
                      step={dim.step}
                      value={room[dim.key]}
                      onChange={(e) => setRoom((r) => ({ ...r, [dim.key]: parseFloat(e.target.value) }))}
                      className="aura-slider"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 6. Decor & Target SPL */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-white">6. 现场装修软硬程度（影响回声）</span>
                <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                  <span>目标响度</span>
                  <InlineNumberInput
                    value={targetSPL}
                    min={68}
                    max={94}
                    step={1}
                    decimals={0}
                    maxDecimals={0}
                    unit="dB"
                    accent={accent}
                    inputClassName="text-sm font-bold"
                    ariaLabel="目标响度 (dB)"
                    onChange={(val) => setTargetSPL(Math.round(val))}
                  />
                  {domain === 'commercial' && (
                    <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-[#D1D5DB] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={room.pillars}
                        onChange={(e) => setRoom((r) => ({ ...r, pillars: e.target.checked }))}
                        style={{ accentColor: accent }}
                        className="w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>含承重柱</span>
                    </label>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {DECOR_STYLES.map((d) => {
                  const active = decorId === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDecorId(d.id)}
                      style={
                        active
                          ? { backgroundColor: `${accent}16`, borderColor: `${accent}75` }
                          : undefined
                      }
                      className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                        active
                          ? ''
                          : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-white">{d.name}</div>
                        {active && <CheckCircle2 style={{ color: accent }} className="w-4 h-4 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] mt-1 leading-relaxed">{d.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#9CA3AF]">
              <span>
                AI 已基于 <strong className="text-white font-mono-num">{room.L}×{room.W}×{room.H}m</strong>（
                <strong className="text-white font-mono-num">{Math.round(room.L * room.W)}㎡</strong>）及你勾选的需求，在{' '}
                <strong className="text-white">{domain === 'personal' ? '个人/办公轻量设备库' : `${brand.brandName} 工程产品库`}</strong>{' '}
                中完成 3 套声场仿真：
              </span>
              <span className="flex items-center gap-1.5 text-xs text-[#D1D5DB]">
                <Sparkles style={{ color: accent }} className="w-3.5 h-3.5" />
                {domain === 'personal' ? '含功放 / 低音炮 / 线材预估价' : '含功放 / DSP / 机柜辅材全套报价'}
              </span>
            </div>

            {/* Small Room Low-Frequency Modal Hint */}
            {modalInfo && modalInfo.isSmallRoom && (
              <div className="rounded-2xl bg-amber-500/[0.08] border border-amber-400/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Activity className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-[#E5E7EB]">
                    <span className="font-semibold text-amber-200">小空间低频驻波提醒：</span>
                    <span>{modalInfo.advice}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0 font-mono-num">
                  {modalInfo.peaks.slice(0, 3).map((pk) => (
                    <span
                      key={`${pk.axis}-${pk.order}`}
                      className="px-2 py-0.5 rounded-md bg-black/45 border border-amber-400/30 text-[11px] text-amber-200"
                    >
                      {pk.freqHz}Hz ({pk.label})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 3 AI Proposal Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {proposals.map((p) => {
                const active = selectedTier === p.tier;
                return (
                  <button
                    key={p.tier}
                    type="button"
                    onClick={() => setPickedTier(p.tier)}
                    style={
                      active
                        ? {
                            backgroundColor: `${accent}14`,
                            borderColor: `${accent}85`,
                            boxShadow: `0 0 24px ${accent}1c`
                          }
                        : undefined
                    }
                    className={`text-left p-4 sm:p-5 rounded-2xl border transition flex flex-col justify-between gap-3.5 cursor-pointer ${
                      active ? '' : 'bg-white/[0.03] border-white/12 hover:border-white/30'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold text-white">{p.label}</span>
                        <span
                          style={p.recommended ? { backgroundColor: accent, color: '#000' } : undefined}
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                            p.recommended ? '' : 'bg-white/10 text-[#D1D5DB]'
                          }`}
                        >
                          {p.badge}
                        </span>
                      </div>

                      {p.matchTags && p.matchTags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {p.matchTags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-md bg-white/[0.07] text-[10px] font-medium text-[#E5E7EB]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-xs text-[#9CA3AF] leading-relaxed">{p.summary}</p>

                      {p.aiReason && (
                        <div className="rounded-xl bg-black/45 border border-white/10 p-2.5 text-[11px] text-[#D1D5DB] leading-relaxed">
                          <span style={{ color: accent }} className="font-semibold">AI 推荐理由：</span>
                          {p.aiReason}
                        </div>
                      )}

                      <div className="text-[11px] font-mono-num text-[#9CA3AF] truncate" title={summarizeSpeakers(p.speakers)}>
                        配置：{summarizeSpeakers(p.speakers)}
                      </div>

                      <div className="grid grid-cols-2 gap-2 font-mono-num">
                        <div className="bg-black/45 rounded-xl p-2 border border-white/8">
                          <div className="text-[10px] text-[#9CA3AF] font-sans">扬声器数量</div>
                          <div className="text-sm font-bold text-white mt-0.5">{p.speakers.length} 只</div>
                        </div>
                        <div className="bg-black/45 rounded-xl p-2 border border-white/8">
                          <div className="text-[10px] text-[#9CA3AF] font-sans">均匀度 (±dB)</div>
                          <div className="text-sm font-bold text-white mt-0.5">±{p.uniformity.toFixed(1)} dB</div>
                        </div>
                        <div className="bg-black/45 rounded-xl p-2 border border-white/8">
                          <div className="text-[10px] text-[#9CA3AF] font-sans">达标覆盖率</div>
                          <div className="text-sm font-bold text-white mt-0.5">{p.coveragePct.toFixed(0)}%</div>
                        </div>
                        <div className="bg-black/45 rounded-xl p-2 border border-white/8">
                          <div className="text-[10px] text-[#9CA3AF] font-sans">语音清晰度</div>
                          <div className="text-sm font-bold text-white mt-0.5">STI {p.sti.toFixed(2)}</div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-end justify-between">
                      <div>
                        <div className="text-[11px] text-[#9CA3AF]">
                          {domain === 'personal' ? '整套参考预算' : '全套预估成交价'}
                        </div>
                        <div
                          style={active ? { color: accent } : undefined}
                          className="font-mono-num text-xl sm:text-2xl font-bold text-white mt-0.5"
                        >
                          {formatCurrency(p.estimatedTotal)}
                        </div>
                      </div>
                      {active && <CheckCircle2 style={{ color: accent }} className="w-5 h-5 shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-white/10 bg-[#07090C] flex flex-wrap items-center justify-between gap-2.5">
        <div>
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-[13px] font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              上一步
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              style={{ backgroundColor: accent }}
              className="px-6 py-2.5 rounded-full text-black font-semibold text-sm hover:brightness-110 transition flex items-center gap-1.5 cursor-pointer"
            >
              <span>{step === 2 ? 'AI 生成三套音响方案' : '下一步：勾选听音需求'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleCommit()}
                className="px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/18 text-white text-[13px] font-medium transition cursor-pointer"
              >
                应用到 3D 工作台
              </button>
              <button
                type="button"
                onClick={() => handleCommit('bom')}
                className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-[13px] font-semibold transition cursor-pointer"
              >
                {domain === 'personal' ? '查看设备清单' : '导出报价 / PDF'}
              </button>
              <button
                type="button"
                onClick={() => handleCommit('h5')}
                style={{ backgroundColor: accent }}
                className="px-5 py-2.5 rounded-full text-black text-[13px] font-semibold hover:brightness-110 transition cursor-pointer"
              >
                {domain === 'personal' ? '生成分享链接' : '分享给客户'}
              </button>
            </>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
