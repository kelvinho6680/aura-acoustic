import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSpreadsheet,
  Home,
  MapPin,
  Plus,
  Radio,
  ScanLine,
  Share2,
  Sparkles,
  Volume2,
  Wand2
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatCurrency } from '../engine/bomEngine';
import {
  evaluateComfortGrade,
  findSweetSpot,
  type PersonalSpaceItem
} from '../engine/floorplanAnalyzer';
import type { PinnedProbeInfo } from '../scene/AcousticViewport3D';
import type {
  AcousticMetrics,
  BrandConfig,
  CameraViewMode,
  GuidedUsageId,
  InstallPreference,
  SpeakerModel,
  TierKey,
  TierProposal
} from '../types/acoustic';
import { BrandMark } from './BrandMark';
import { InlineNumberInput } from './InlineNumberInput';

interface PersonalWorkspaceProps {
  brand: BrandConfig;
  spaces: PersonalSpaceItem[];
  activeSpaceId: string;
  activeSpace: PersonalSpaceItem;
  proposals: TierProposal[];
  catalog: SpeakerModel[];
  metrics: AcousticMetrics;
  viewMode: CameraViewMode;
  waveAnimEnabled: boolean;
  showRayTracing: boolean;
  showFurniture: boolean;
  pinnedProbe: PinnedProbeInfo | null;
  allRoomsGrandTotal: number;
  onSelectSpace: (spaceId: string) => void;
  onAddQuickSpace: (sceneType: PersonalSpaceItem['sceneType']) => void;
  onUpdateActiveSpace: (patch: Partial<PersonalSpaceItem>) => void;
  onSelectTier: (tier: TierKey) => void;
  onSwitchToCommercial: () => void;
  onOpenFloorplanUpload: () => void;
  onOpenDeepWizard: () => void;
  onOpenBom: () => void;
  onOpenH5: () => void;
  onViewModeChange: (mode: CameraViewMode) => void;
  onPlaySoundWave: () => void;
  onToggleRayTracing: () => void;
  onToggleFurniture: () => void;
  onPinSweetSpot: (x: number, z: number) => void;
  onClearProbe: () => void;
}

const SIMPLE_USAGES: Array<{ id: GuidedUsageId; label: string }> = [
  { id: 'movie', label: '看电影' },
  { id: 'music', label: '听音乐' },
  { id: 'video_call', label: '视频会议' },
  { id: 'bgm', label: '轻背景音' },
  { id: 'party', label: '聚会氛围' }
];

const SIMPLE_DECOR: Array<{ id: 'hard' | 'balanced' | 'acoustic'; label: string }> = [
  { id: 'hard', label: '简约偏硬' },
  { id: 'balanced', label: '常规精装' },
  { id: 'acoustic', label: '软包吸音' }
];

const QUICK_ADD_TYPES: Array<{ id: PersonalSpaceItem['sceneType']; label: string }> = [
  { id: 'living', label: '+ 客厅' },
  { id: 'home_cinema', label: '+ 影音室' },
  { id: 'study', label: '+ 书房' },
  { id: 'small_office', label: '+ 小会议室' },
  { id: 'open_office', label: '+ 开放办公' }
];

export function PersonalWorkspace({
  brand,
  spaces,
  activeSpaceId,
  activeSpace,
  proposals,
  catalog,
  metrics,
  viewMode,
  waveAnimEnabled,
  showRayTracing,
  showFurniture,
  pinnedProbe,
  allRoomsGrandTotal,
  onSelectSpace,
  onAddQuickSpace,
  onUpdateActiveSpace,
  onSelectTier,
  onSwitchToCommercial,
  onOpenFloorplanUpload,
  onOpenDeepWizard,
  onOpenBom,
  onOpenH5,
  onViewModeChange,
  onPlaySoundWave,
  onToggleRayTracing,
  onToggleFurniture,
  onPinSweetSpot,
  onClearProbe
}: PersonalWorkspaceProps) {
  const accent = brand.accentColor;
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showRoomTweak, setShowRoomTweak] = useState(false);
  const [rightOpen, setRightOpen] = useState(true);

  const sweetSpot = useMemo(
    () => findSweetSpot(activeSpace.room, metrics, activeSpace.targetSPL),
    [activeSpace.room, metrics, activeSpace.targetSPL]
  );

  const pinnedComfort = useMemo(() => {
    if (!pinnedProbe) return null;
    return evaluateComfortGrade(
      pinnedProbe.spl,
      activeSpace.targetSPL,
      pinnedProbe.sti ?? metrics.sti,
      pinnedProbe.drRatioDb ?? metrics.drRatioDb
    );
  }, [pinnedProbe, activeSpace.targetSPL, metrics.sti, metrics.drRatioDb]);

  const summarizePlanGear = (p: TierProposal) => {
    const counts = new Map<string, number>();
    p.speakers.forEach((s) => counts.set(s.modelId, (counts.get(s.modelId) || 0) + 1));
    const parts = Array.from(counts.entries()).map(([id, qty]) => {
      const m = catalog.find((c) => c.id === id);
      const shortName = m
        ? m.name.replace(/^AURA\s+[A-Z0-9]+\s+/, '')
        : '音箱';
      return `${qty}只${shortName}`;
    });
    if (activeSpace.sceneType === 'living' || activeSpace.sceneType === 'home_cinema') {
      parts.push('含低音炮');
    }
    return parts.join(' + ');
  };

  const toggleUsageChip = (u: GuidedUsageId) => {
    const curr = activeSpace.usages;
    const next = curr.includes(u) ? (curr.length > 1 ? curr.filter((x) => x !== u) : curr) : [...curr, u];
    onUpdateActiveSpace({ usages: next });
  };

  const toggleHiddenInstall = () => {
    const nextPref: InstallPreference = activeSpace.installPref === 'ceiling' ? 'any' : 'ceiling';
    onUpdateActiveSpace({ installPref: nextPref });
  };

  return (
    <>
      {/* 1. Minimalist Consumer Top Bar (Zero Technical Jargon) */}
      <header className="no-print fixed top-0 left-0 right-0 h-[58px] z-30 glass-panel border-t-0 border-x-0 px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <BrandMark brand={brand} size={30} />
            <div className="hidden sm:block leading-tight">
              <div className="text-[14px] font-semibold text-white tracking-wide">{brand.brandName}</div>
              <div style={{ color: accent }} className="text-[10px] font-medium">
                居家 / 办公声音体验
              </div>
            </div>
          </div>

          <div className="h-4 w-px bg-white/12 hidden sm:block" />

          {/* Mode Toggle: Stay in Personal/Office OR Switch to Pro Commercial */}
          <div className="flex items-center bg-[#0D1014] p-0.5 rounded-full border border-white/12 shrink-0">
            <span
              style={{ backgroundColor: `${accent}24`, color: accent }}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <Home className="w-3 h-3" />
              <span>个人/办公</span>
            </span>
            <button
              type="button"
              onClick={onSwitchToCommercial}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium text-[#9CA3AF] hover:text-white flex items-center gap-1 whitespace-nowrap transition cursor-pointer"
            >
              <Building2 className="w-3 h-3" />
              <span>商业专业版</span>
            </button>
          </div>
        </div>

        {/* Center: Primary Consumer Hero Action — Upload Floorplan + Simple 2D/3D Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenFloorplanUpload}
            style={{ backgroundColor: accent }}
            className="h-8 sm:h-9 px-3.5 sm:px-4 rounded-full text-black font-semibold text-xs sm:text-[13px] hover:brightness-110 transition flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5 shrink-0" />
            <span>上传户型 / 平面图</span>
          </button>

          <div className="hidden md:flex items-center bg-[#0D1014] p-0.5 rounded-full border border-white/12">
            {(
              [
                { id: '2d' as const, label: '平面俯视' },
                { id: '3d' as const, label: '3D 实景' }
              ]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onViewModeChange(m.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                  viewMode === m.id ? 'bg-white text-black font-semibold' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Simple List + Share */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenBom}
            className="h-8 sm:h-9 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#9CA3AF]" />
            <span className="hidden sm:inline text-[#D1D5DB]">{spaces.length > 1 ? '全屋预算' : '参考预算'}</span>
            <span className="font-mono-num font-semibold">{formatCurrency(allRoomsGrandTotal)}</span>
          </button>
          <button
            type="button"
            onClick={onOpenH5}
            className="h-8 sm:h-9 px-3 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">分享方案</span>
          </button>
        </div>
      </header>

      {/* 2. Left Compact Floating Card: Multi-Room Space Switcher (from Floorplan or Added) */}
      <aside className="no-print fixed top-[68px] left-3 z-30 w-[238px] max-h-[calc(100vh-160px)] flex flex-col gap-2 pointer-events-none">
        <div className="glass-panel rounded-2xl p-3 pointer-events-auto space-y-2.5 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">我的空间（{spaces.length}）</span>
            <button
              type="button"
              onClick={() => setShowAddMenu((v) => !v)}
              style={{ color: accent }}
              className="text-[11px] font-medium flex items-center gap-0.5 hover:brightness-125 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>加房间</span>
            </button>
          </div>

          {showAddMenu && (
            <div className="flex flex-wrap gap-1 pb-1.5 border-b border-white/10">
              {QUICK_ADD_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onAddQuickSpace(t.id);
                    setShowAddMenu(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-[11px] text-[#E5E7EB] cursor-pointer"
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* Room List */}
          <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
            {spaces.map((sp) => {
              const active = sp.id === activeSpaceId;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onSelectSpace(sp.id)}
                  style={
                    active
                      ? { backgroundColor: `${accent}18`, borderColor: `${accent}75` }
                      : undefined
                  }
                  className={`w-full text-left px-2.5 py-2 rounded-xl border transition cursor-pointer ${
                    active ? '' : 'bg-white/[0.03] border-white/8 hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-white truncate">{sp.name}</span>
                    <span style={active ? { color: accent } : undefined} className="font-mono-num text-[11px] text-[#9CA3AF] shrink-0">
                      {Math.round(sp.room.L * sp.room.W)}㎡
                    </span>
                  </div>
                  <div className="text-[10px] text-[#9CA3AF] mt-0.5 flex items-center justify-between">
                    <span>{sp.room.L}×{sp.room.W}m</span>
                    <span className="text-[#D1D5DB]">
                      {sp.selectedTier === 'economy' ? '轻享版' : sp.selectedTier === 'flagship' ? '旗舰版' : '推荐版'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Collapsible Simple Size & Decor Tweaks (Zero Acoustic Jargon) */}
          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowRoomTweak((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] text-[#9CA3AF] hover:text-white cursor-pointer"
            >
              <span>微调本房间大小 / 软装</span>
              {showRoomTweak ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showRoomTweak && (
              <div className="mt-2.5 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-[#9CA3AF] mb-1">
                      <span>长度</span>
                      <InlineNumberInput
                        value={activeSpace.room.L}
                        min={3}
                        max={20}
                        step={0.1}
                        decimals={1}
                        unit="m"
                        accent={accent}
                        onChange={(L) => onUpdateActiveSpace({ room: { ...activeSpace.room, L } })}
                      />
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={20}
                      step={0.1}
                      value={activeSpace.room.L}
                      onChange={(e) => onUpdateActiveSpace({ room: { ...activeSpace.room, L: parseFloat(e.target.value) } })}
                      className="aura-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[#9CA3AF] mb-1">
                      <span>宽度</span>
                      <InlineNumberInput
                        value={activeSpace.room.W}
                        min={2.5}
                        max={16}
                        step={0.1}
                        decimals={1}
                        unit="m"
                        accent={accent}
                        onChange={(W) => onUpdateActiveSpace({ room: { ...activeSpace.room, W } })}
                      />
                    </div>
                    <input
                      type="range"
                      min={2.5}
                      max={16}
                      step={0.1}
                      value={activeSpace.room.W}
                      onChange={(e) => onUpdateActiveSpace({ room: { ...activeSpace.room, W: parseFloat(e.target.value) } })}
                      className="aura-slider"
                    />
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-[#9CA3AF] mb-1">房间装修软硬（影响回声）</div>
                  <div className="grid grid-cols-3 gap-1">
                    {SIMPLE_DECOR.map((d) => {
                      const active = activeSpace.decorId === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onUpdateActiveSpace({ decorId: d.id })}
                          style={active ? { backgroundColor: `${accent}22`, borderColor: `${accent}70`, color: accent } : undefined}
                          className={`py-1 rounded-lg border text-[10px] font-medium transition cursor-pointer ${
                            active ? '' : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleFurniture}
                  className="w-full py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-[#D1D5DB] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showFurniture ? '隐藏房间家具' : '显示房间家具'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* 3. Bottom-Center Consumer Interactive Dock: Comfort Heatmap Scale + Wave / Reflection / Sweet Spot */}
      <div className="no-print fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(660px,calc(100vw-24px))] glass-panel rounded-2xl px-4 py-3 shadow-2xl space-y-2.5">
        {/* Intuitive Comfort Heatmap Bar (Zero dB/STI jargon) */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-[#93C5FD] shrink-0 font-medium">略偏轻</span>
          <div className="relative flex-1 h-2.5 rounded-full overflow-hidden border border-white/15">
            <div
              className="w-full h-full"
              style={{
                background:
                  'linear-gradient(90deg, #1e4ec4 0%, #0e94b2 22%, #00E599 50%, #eab308 78%, #e26624 100%)'
              }}
            />
          </div>
          <span className="text-[11px] text-[#FDBA74] shrink-0 font-medium">略偏响</span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#00E599] font-semibold shrink-0 pl-1">
            <span className="w-2 h-2 rounded-full bg-[#00E599]" />
            绿色 = 最舒服的听音区
          </span>
        </div>

        {/* 3 Direct Visual Experience Controls */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onPlaySoundWave}
            style={
              waveAnimEnabled
                ? { backgroundColor: `${accent}1c`, borderColor: `${accent}70`, color: '#fff' }
                : undefined
            }
            className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              waveAnimEnabled ? '' : 'bg-white/[0.04] border-white/12 text-[#D1D5DB] hover:bg-white/[0.09]'
            }`}
          >
            <Radio style={waveAnimEnabled ? { color: accent } : undefined} className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">看声音怎么传播</span>
          </button>

          <button
            type="button"
            onClick={onToggleRayTracing}
            style={
              showRayTracing
                ? { backgroundColor: `${accent}1c`, borderColor: `${accent}70`, color: '#fff' }
                : undefined
            }
            className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              showRayTracing ? '' : 'bg-white/[0.04] border-white/12 text-[#D1D5DB] hover:bg-white/[0.09]'
            }`}
          >
            <Sparkles style={showRayTracing ? { color: accent } : undefined} className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">看墙面怎么反射</span>
          </button>

          <button
            type="button"
            onClick={() => onPinSweetSpot(sweetSpot.x, sweetSpot.z)}
            style={{ backgroundColor: accent }}
            className="py-2 px-2.5 rounded-xl text-black text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 transition cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">标出最舒服的位置</span>
          </button>
        </div>
      </div>

      {/* 4. Right Consumer Proposal & Sweet-Spot Panel (Clean, Friendly, Zero Jargon) */}
      <aside className="no-print fixed top-[68px] right-3 z-30 w-[min(336px,calc(100vw-24px))] max-h-[calc(100vh-160px)] flex flex-col pointer-events-none">
        <div className="glass-panel rounded-2xl pointer-events-auto flex flex-col overflow-hidden shadow-2xl">
          {/* Panel Header */}
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-white truncate">
                {activeSpace.name} · 专属音响方案
              </div>
              <div className="text-[11px] text-[#9CA3AF]">
                点击房间任意位置可测听感舒适度
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              className="text-[#9CA3AF] hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              {rightOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {rightOpen && (
            <div className="p-3.5 overflow-y-auto space-y-3.5 flex-1">
              {/* Pinned Seat Comfort Feedback OR Optimal Sweet Spot Guidance */}
              {pinnedComfort && pinnedProbe ? (
                <div
                  style={{ borderColor: `${pinnedComfort.color}65`, backgroundColor: `${pinnedComfort.color}12` }}
                  className="rounded-2xl border p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Volume2 style={{ color: pinnedComfort.color }} className="w-4 h-4 shrink-0" />
                      <span className="text-xs font-bold text-white">你选的位置：{pinnedComfort.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onClearProbe}
                      className="text-[10px] text-[#9CA3AF] hover:text-white cursor-pointer"
                    >
                      清除标记
                    </button>
                  </div>
                  <div className="text-xs text-[#E5E7EB] leading-relaxed">{pinnedComfort.summary}</div>
                  <div className="text-[11px] text-[#9CA3AF]">{pinnedComfort.tip}</div>
                </div>
              ) : (
                <div
                  style={{ borderColor: `${accent}45`, backgroundColor: `${accent}0f` }}
                  className="rounded-2xl border p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <MapPin style={{ color: accent }} className="w-3.5 h-3.5" />
                      <span>最舒服的听音位置</span>
                    </span>
                    <span style={{ color: accent }} className="font-mono-num text-xs font-bold">
                      舒适度 {sweetSpot.comfortScore}分
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white">{sweetSpot.headline}</div>
                  <p className="text-[11px] text-[#D1D5DB] leading-relaxed">{sweetSpot.plainAdvice}</p>
                </div>
              )}

              {/* 1-Tap Consumer Requirement Chips */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#9CA3AF] font-medium">这个空间主要用来：</span>
                  <button
                    type="button"
                    onClick={onOpenDeepWizard}
                    style={{ color: accent }}
                    className="flex items-center gap-1 hover:brightness-125 font-medium cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>详细需求定制</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SIMPLE_USAGES.map((u) => {
                    const active = activeSpace.usages.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleUsageChip(u.id)}
                        style={
                          active
                            ? { backgroundColor: `${accent}22`, borderColor: `${accent}75`, color: '#fff' }
                            : undefined
                        }
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-medium transition cursor-pointer ${
                          active ? '' : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        {u.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={toggleHiddenInstall}
                    style={
                      activeSpace.installPref === 'ceiling'
                        ? { backgroundColor: `${accent}22`, borderColor: `${accent}75`, color: '#fff' }
                        : undefined
                    }
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-medium transition cursor-pointer ${
                      activeSpace.installPref === 'ceiling'
                        ? ''
                        : 'bg-white/[0.03] border-white/10 text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    吸顶隐形不占地方
                  </button>
                </div>
              </div>

              {/* 3 Instant-Switch AI Plans */}
              <div className="space-y-2">
                <div className="text-[11px] text-[#9CA3AF] font-medium">点选方案，3D 声场与反射效果实时切换：</div>
                {proposals.map((p) => {
                  const active = activeSpace.selectedTier === p.tier;
                  const comfortPct = Math.round(Math.max(72, Math.min(99, p.coveragePct * 0.45 + p.sti * 55)));
                  return (
                    <button
                      key={p.tier}
                      type="button"
                      onClick={() => onSelectTier(p.tier)}
                      style={
                        active
                          ? {
                              backgroundColor: `${accent}16`,
                              borderColor: `${accent}85`,
                              boxShadow: `0 0 18px ${accent}18`
                            }
                          : undefined
                      }
                      className={`w-full text-left p-3 rounded-2xl border transition space-y-1.5 cursor-pointer ${
                        active ? '' : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[13px] font-bold text-white truncate">{p.label}</span>
                          {p.recommended && (
                            <span
                              style={{ backgroundColor: accent, color: '#000' }}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                            >
                              AI 推荐
                            </span>
                          )}
                        </div>
                        <span
                          style={active ? { color: accent } : undefined}
                          className="font-mono-num text-sm font-bold text-white shrink-0"
                        >
                          {formatCurrency(p.estimatedTotal)}
                        </span>
                      </div>

                      <div className="text-[11px] text-[#D1D5DB] leading-snug">{summarizePlanGear(p)}</div>

                      <div className="flex items-center justify-between text-[11px] pt-0.5">
                        <span className="text-[#9CA3AF]">听感舒适度 <strong className="text-white font-mono-num">{comfortPct}%</strong></span>
                        {active ? (
                          <span style={{ color: accent }} className="flex items-center gap-1 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            当前预览中
                          </span>
                        ) : (
                          <span className="text-[#9CA3AF]">点击试看 3D</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
