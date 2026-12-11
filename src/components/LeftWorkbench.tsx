import { ChevronLeft, Crosshair, Home, Layers, Plus, Settings2, Speaker } from 'lucide-react';
import { useState } from 'react';
import { getTemplatesByDomain, MATERIAL_CATALOG, OEM_BRAND_PRESETS } from '../data/catalog';
import { DEFAULT_AMBIENT_NOISE_DB } from '../engine/acoustics';
import { formatCurrency } from '../engine/bomEngine';
import { hasUsableMeasuredPolar } from '../engine/polarParser';
import { InlineNumberInput } from './InlineNumberInput';
import { VenueIllustration } from './VenueIllustration';
import type {
  AcousticMetrics,
  AppDomain,
  BrandConfig,
  CeilingType,
  MaterialSelection,
  RoomConfig,
  SpeakerModel
} from '../types/acoustic';

type LeftTab = 'room' | 'material' | 'speaker' | 'probe';

interface LeftWorkbenchProps {
  brand: BrandConfig;
  domain: AppDomain;
  onDomainChange: (domain: AppDomain) => void;
  room: RoomConfig;
  materials: MaterialSelection;
  metrics: AcousticMetrics;
  catalog: SpeakerModel[];
  targetSPL: number;
  heatOpacity: number;
  showContourGrid: boolean;
  onSelectTemplate: (templateId: string) => void;
  onRoomChange: (patch: Partial<RoomConfig>) => void;
  onMaterialChange: (patch: Partial<MaterialSelection>) => void;
  onAddSpeaker: (modelId: string) => void;
  onTargetSPLChange: (spl: number) => void;
  onHeatOpacityChange: (opacity: number) => void;
  onToggleContourGrid: (checked: boolean) => void;
  onClearSpeakers: () => void;
  onApplyBrandPreset: (presetId: string) => void;
  onOpenOemCatalog: () => void;
}

const TAB_TITLES: Record<LeftTab, string> = {
  room: '空间建模',
  material: '声学材质库',
  speaker: '品牌音箱产品库',
  probe: '热力图与测点'
};

export function LeftWorkbench({
  brand,
  domain,
  onDomainChange,
  room,
  materials,
  metrics,
  catalog,
  targetSPL,
  heatOpacity,
  showContourGrid,
  onSelectTemplate,
  onRoomChange,
  onMaterialChange,
  onAddSpeaker,
  onTargetSPLChange,
  onHeatOpacityChange,
  onToggleContourGrid,
  onClearSpeakers,
  onApplyBrandPreset,
  onOpenOemCatalog
}: LeftWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<LeftTab>('room');
  // Collapsed at startup on mobile/tablet (< 1024px) so the 3D room opens unobstructed
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const handleRailClick = (tab: LeftTab) => {
    if (tab === activeTab && drawerOpen) {
      setDrawerOpen(false);
    } else {
      setActiveTab(tab);
      setDrawerOpen(true);
    }
  };

  const accent = brand.accentColor;

  const handlePickTemplate = (tplId: string) => {
    onSelectTemplate(tplId);
    // Auto-close only on mobile/tablet (< 1024px); desktop keeps the panel open for continuous editing
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setDrawerOpen(false);
    }
  };

  const railItems: Array<{ id: LeftTab; label: string; icon: typeof Home }> = [
    { id: 'room', label: '空间', icon: Home },
    { id: 'material', label: '材质', icon: Layers },
    { id: 'speaker', label: '音箱', icon: Speaker },
    { id: 'probe', label: '测点', icon: Crosshair }
  ];

  return (
    <aside className={`no-print fixed top-[64px] sm:top-[68px] left-2 sm:left-3 bottom-[84px] lg:bottom-[108px] ${drawerOpen ? 'z-40 lg:z-30' : 'z-30'} flex items-start gap-2 sm:gap-2.5 pointer-events-none`}>
      {/* Narrow Icon Rail with Clear Brand Accent Active State */}
      <div className="w-[48px] sm:w-[60px] glass-panel rounded-2xl py-1.5 sm:py-2 flex flex-col items-center gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
        {railItems.map((item) => {
          const Icon = item.icon;
          const active = drawerOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleRailClick(item.id)}
              style={
                active
                  ? {
                      backgroundColor: `${accent}1f`,
                      borderColor: `${accent}70`,
                      color: accent
                    }
                  : undefined
              }
              className={`w-[40px] h-[44px] sm:w-[48px] sm:h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 sm:gap-1 border transition cursor-pointer ${
                active
                  ? 'shadow-[0_0_16px_rgba(0,229,153,0.12)]'
                  : 'text-[#8B929E] hover:text-white hover:bg-white/[0.06] border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-[17px] sm:h-[17px]" />
              <span className="text-[10px] sm:text-[11px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Collapsible Secondary Drawer */}
      {drawerOpen && (
        <div className="w-[min(304px,calc(100vw-68px))] max-h-full glass-panel bg-[#0B0E12]/95 lg:bg-transparent rounded-2xl pointer-events-auto flex flex-col overflow-hidden shadow-2xl">
          <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0">
            <span className="font-semibold text-[13px] text-white tracking-wide">{TAB_TITLES[activeTab]}</span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="text-[#9CA3AF] hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer"
              title="收起面板"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 overflow-y-auto flex-1 min-h-0">
            {/* TAB 1: ROOM (Zero-Scroll Compact Architectural Layout) */}
            {activeTab === 'room' && (
              <div className="space-y-3">
                {/* Dual-Domain Venue Templates */}
                <div>
                  <div className="flex items-center justify-between gap-1.5 text-[11px] mb-1.5">
                    <div className="flex items-center bg-[#0B0E12] p-0.5 rounded-lg border border-white/10">
                      <button
                        type="button"
                        onClick={() => onDomainChange('personal')}
                        style={domain === 'personal' ? { backgroundColor: `${accent}26`, color: accent } : undefined}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                          domain === 'personal' ? '' : 'text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        个人/办公
                      </button>
                      <button
                        type="button"
                        onClick={() => onDomainChange('commercial')}
                        style={domain === 'commercial' ? { backgroundColor: `${accent}26`, color: accent } : undefined}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                          domain === 'commercial' ? '' : 'text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        商业工程
                      </button>
                    </div>
                    <span className="font-mono-num text-[10px] text-[#6B7280]">
                      {Number(room.L.toFixed(2))}×{Number(room.W.toFixed(2))}×{Number(room.H.toFixed(2))}m
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {getTemplatesByDomain(domain).map((tpl) => {
                      const active = room.sceneType === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handlePickTemplate(tpl.id)}
                          style={
                            active
                              ? {
                                  backgroundColor: `${accent}18`,
                                  borderColor: `${accent}75`
                                }
                              : undefined
                          }
                          className={`text-left p-1.5 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'text-white shadow-[0_0_12px_rgba(0,229,153,0.08)]'
                              : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.08] hover:border-white/25'
                          }`}
                        >
                          <VenueIllustration sceneType={tpl.id} active={active} accent={accent} compact />
                          <div className="text-[11px] font-semibold text-white truncate px-0.5 leading-tight">
                            {tpl.name}
                          </div>
                          <div
                            style={active ? { color: accent } : undefined}
                            className={`font-mono-num text-[10px] mt-0.5 px-0.5 flex items-center justify-between gap-1 leading-none ${
                              active ? 'font-medium' : 'text-[#9CA3AF]'
                            }`}
                          >
                            <span>
                              {tpl.L}×{tpl.W}×{tpl.H}m
                            </span>
                            {(tpl.seatingRakeDeg ?? 0) > 0 && (
                              <span className="text-[9px] opacity-85">{tpl.seatingRakeDeg}°坡</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Compact 2-Column Geometry & Acoustic Parameters Grid (All 6 sliders visible with ZERO scrolling) */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 pt-2.5 border-t border-white/10">
                  <div className="group">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#9CA3AF]">长度 L</span>
                      <InlineNumberInput
                        value={room.L}
                        min={3}
                        max={32}
                        step={0.1}
                        decimals={1}
                        maxDecimals={2}
                        unit="m"
                        accent={accent}
                        ariaLabel="房间长度 L (米)"
                        onChange={(L) => onRoomChange({ L })}
                      />
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={32}
                      step={0.1}
                      value={room.L}
                      onChange={(e) => onRoomChange({ L: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>

                  <div className="group">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#9CA3AF]">宽度 W</span>
                      <InlineNumberInput
                        value={room.W}
                        min={2.5}
                        max={24}
                        step={0.1}
                        decimals={1}
                        maxDecimals={2}
                        unit="m"
                        accent={accent}
                        ariaLabel="房间宽度 W (米)"
                        onChange={(W) => onRoomChange({ W })}
                      />
                    </div>
                    <input
                      type="range"
                      min={2.5}
                      max={24}
                      step={0.1}
                      value={room.W}
                      onChange={(e) => onRoomChange({ W: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>

                  <div className="group">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#9CA3AF]">净高 H</span>
                      <InlineNumberInput
                        value={room.H}
                        min={2.3}
                        max={9.0}
                        step={0.1}
                        decimals={1}
                        maxDecimals={2}
                        unit="m"
                        accent={accent}
                        ariaLabel="房间净高 H (米)"
                        onChange={(H) => onRoomChange({ H })}
                      />
                    </div>
                    <input
                      type="range"
                      min={2.3}
                      max={9.0}
                      step={0.1}
                      value={room.H}
                      onChange={(e) => onRoomChange({ H: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>

                  <div className="group">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#9CA3AF]">耳高 He</span>
                      <InlineNumberInput
                        value={room.He}
                        min={0.8}
                        max={1.8}
                        step={0.05}
                        decimals={2}
                        maxDecimals={2}
                        unit="m"
                        accent={accent}
                        ariaLabel="听众耳高 He (米)"
                        onChange={(He) => onRoomChange({ He })}
                      />
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={1.8}
                      step={0.05}
                      value={room.He}
                      onChange={(e) => onRoomChange({ He: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>

                  <div className="group" title="0° 平地 · 6° 报告厅 · 10° 阶梯 · 15° 剧场">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#9CA3AF]">听众坡度</span>
                      <InlineNumberInput
                        value={room.seatingRakeDeg ?? 0}
                        min={0}
                        max={15}
                        step={0.5}
                        decimals={0}
                        maxDecimals={1}
                        unit="°"
                        accent={accent}
                        ariaLabel="听众坡度 (度)"
                        onChange={(seatingRakeDeg) => onRoomChange({ seatingRakeDeg })}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={15}
                      step={1}
                      value={room.seatingRakeDeg ?? 0}
                      onChange={(e) => onRoomChange({ seatingRakeDeg: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>

                  <div className="group" title="会议 35 · 报告厅 42 · 展厅 60 · 场馆 75+ dBA">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#9CA3AF]">环境底噪</span>
                      <InlineNumberInput
                        value={room.ambientNoiseDb ?? DEFAULT_AMBIENT_NOISE_DB}
                        min={30}
                        max={80}
                        step={1}
                        decimals={0}
                        maxDecimals={0}
                        unit="dBA"
                        accent={accent}
                        ariaLabel="环境底噪 (dBA)"
                        onChange={(ambientNoiseDb) => onRoomChange({ ambientNoiseDb: Math.round(ambientNoiseDb) })}
                      />
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={80}
                      step={1}
                      value={room.ambientNoiseDb ?? DEFAULT_AMBIENT_NOISE_DB}
                      onChange={(e) => onRoomChange({ ambientNoiseDb: parseInt(e.target.value, 10) })}
                      className="aura-slider"
                    />
                  </div>
                </div>

                {/* Compact Structural Row: Ceiling Shape + Hall Pillars (100% visible, no longer hidden below fold!) */}
                <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/10">
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#9CA3AF]">吊顶造型</div>
                    <div className="grid grid-cols-2 gap-0.5 bg-[#0B0E12] p-0.5 rounded-xl border border-white/10">
                      {(
                        [
                          { id: 'flat', label: '平顶' },
                          { id: 'baffle', label: '折面' }
                        ] as Array<{ id: CeilingType; label: string }>
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onRoomChange({ ceilingType: c.id })}
                          style={room.ceilingType === c.id ? { backgroundColor: accent, color: '#05070A' } : undefined}
                          className={`h-7 rounded-lg text-[11px] transition cursor-pointer whitespace-nowrap ${
                            room.ceilingType === c.id ? 'font-semibold shadow-sm' : 'text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] text-[#9CA3AF]">结构柱声影</div>
                    <div className="grid grid-cols-2 gap-0.5 bg-[#0B0E12] p-0.5 rounded-xl border border-white/10">
                      <button
                        type="button"
                        onClick={() => onRoomChange({ pillars: false })}
                        style={
                          !room.pillars
                            ? { backgroundColor: `${accent}24`, borderColor: `${accent}70`, color: accent }
                            : undefined
                        }
                        className={`h-7 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                          !room.pillars ? '' : 'border-transparent text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        无柱
                      </button>
                      <button
                        type="button"
                        onClick={() => onRoomChange({ pillars: true })}
                        style={
                          room.pillars
                            ? { backgroundColor: `${accent}24`, borderColor: `${accent}70`, color: accent }
                            : undefined
                        }
                        className={`h-7 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                          room.pillars ? '' : 'border-transparent text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        有柱
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: MATERIALS */}
            {activeTab === 'material' && (
              <div className="space-y-4">
                <div className="text-xs text-[#9CA3AF] leading-relaxed">
                  调整天花/墙面/地面装修材质，实时核算艾润混响时间 RT60 与语言清晰度 STI。
                </div>

                {(
                  [
                    { key: 'ceiling', label: '吊顶材质', options: MATERIAL_CATALOG.ceiling },
                    { key: 'wall', label: '墙面材质', options: MATERIAL_CATALOG.wall },
                    { key: 'floor', label: '地面材质', options: MATERIAL_CATALOG.floor }
                  ] as const
                ).map((item) => (
                  <div key={item.key}>
                    <label className="block text-xs text-white font-medium mb-1.5">{item.label}</label>
                    <select
                      value={materials[item.key]}
                      onChange={(e) => onMaterialChange({ [item.key]: e.target.value })}
                      className="w-full h-9 bg-[#0B0D0F] border border-white/14 rounded-xl px-2.5 text-xs text-white focus:outline-none focus:border-white/35"
                    >
                      {item.options.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}

                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                  <div className="text-[11px] text-[#9CA3AF]">当前平均吸声系数 (ᾱ)</div>
                  <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
                    {([250, 1000, 4000] as const).map((band) => (
                      <div key={band} className="bg-black/50 rounded-lg px-2 py-1.5 text-center border border-white/6">
                        <div className="text-[10px] text-[#6B7280]">{band === 1000 ? '1kHz' : band === 4000 ? '4kHz' : '250Hz'}</div>
                        <div className="font-semibold text-white mt-0.5">{metrics.alphas[band].toFixed(2)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: BRAND SPEAKER LIBRARY */}
            {activeTab === 'speaker' && (
              <div className="space-y-2.5">
                {domain === 'personal' ? (
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-white">个人 / 办公轻量设备库</div>
                      <div className="text-[10px] text-[#9CA3AF] mt-0.5">适配书架、壁挂音柱、吸顶与客厅主箱</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDomainChange('commercial')}
                      style={{ color: accent }}
                      className="text-[10px] font-semibold shrink-0 hover:brightness-125 transition cursor-pointer"
                    >
                      切工程库
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#9CA3AF]">快速切换主流品牌库</span>
                      <button
                        type="button"
                        onClick={onOpenOemCatalog}
                        style={{ color: accent }}
                        className="text-[11px] font-medium hover:brightness-125 flex items-center gap-1 transition cursor-pointer"
                      >
                        <Settings2 className="w-3 h-3" />
                        自定义 / 极坐标
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1 bg-[#0B0E12] p-1 rounded-xl border border-white/10">
                      {OEM_BRAND_PRESETS.map((preset) => {
                        const active = brand.id === preset.brand.id;
                        return (
                          <button
                            key={preset.brand.id}
                            type="button"
                            onClick={() => onApplyBrandPreset(preset.brand.id)}
                            title={`一键切换至 ${preset.brand.brandName}（${preset.brand.brandSub}）产品库`}
                            style={
                              active
                                ? {
                                    backgroundColor: `${accent}26`,
                                    borderColor: `${accent}80`,
                                    color: accent
                                  }
                                : undefined
                            }
                            className={`h-7 px-1 rounded-lg border text-[10px] font-semibold truncate transition cursor-pointer ${
                              active
                                ? 'shadow-sm'
                                : 'border-transparent text-[#9CA3AF] hover:text-white hover:bg-white/[0.05]'
                            }`}
                          >
                            {preset.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Speaker Models in Active Brand Catalog */}
                <div className="space-y-1.5">
                  {catalog.map((m) => (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 hover:border-white/25 transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">{m.name}</span>
                            {hasUsableMeasuredPolar(m.polarData) && (
                              <span className="shrink-0 text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono-num">
                                实测
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF] mt-0.5 truncate">{m.desc}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAddSpeaker(m.id)}
                          style={{ backgroundColor: accent }}
                          className="shrink-0 px-2 py-1 rounded-lg hover:brightness-110 text-black text-[11px] font-semibold transition flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          放置
                        </button>
                      </div>
                      <div className="flex items-center justify-between mt-1.5 font-mono-num text-[10px] text-[#9CA3AF]">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-black/60 border border-white/12 text-[#D1D5DB]">
                            {m.covH}°×{m.covV}°
                          </span>
                          <span>{m.rmsWatts}W</span>
                          <span>{m.maxSPL}dB</span>
                        </div>
                        <span className="text-white font-semibold">{formatCurrency(m.listPrice)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: PROBE / HEATMAP */}
            {activeTab === 'probe' && (
              <div className="space-y-4">
                <div className="group">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#9CA3AF]">目标声压级</span>
                    <InlineNumberInput
                      value={targetSPL}
                      min={75}
                      max={95}
                      step={1}
                      decimals={0}
                      maxDecimals={0}
                      unit="dB"
                      accent={accent}
                      ariaLabel="目标声压级 (dB)"
                      onChange={(v) => onTargetSPLChange(Math.round(v))}
                    />
                  </div>
                  <input
                    type="range"
                    min={75}
                    max={95}
                    step={1}
                    value={targetSPL}
                    onChange={(e) => onTargetSPLChange(parseInt(e.target.value, 10))}
                    className="aura-slider"
                  />
                </div>
                <div className="group">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#9CA3AF]">热力图透明度</span>
                    <InlineNumberInput
                      value={heatOpacity}
                      min={0.2}
                      max={1}
                      step={0.02}
                      decimals={0}
                      maxDecimals={0}
                      displayScale={100}
                      unit="%"
                      accent={accent}
                      ariaLabel="热力图透明度 (%)"
                      onChange={onHeatOpacityChange}
                    />
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.02}
                    value={heatOpacity}
                    onChange={(e) => onHeatOpacityChange(parseFloat(e.target.value))}
                    className="aura-slider"
                  />
                </div>
                <label className="flex items-center justify-between cursor-pointer py-1">
                  <span className="text-xs text-white">显示等声压参考网格</span>
                  <input
                    type="checkbox"
                    checked={showContourGrid}
                    onChange={(e) => onToggleContourGrid(e.target.checked)}
                    style={{ accentColor: accent }}
                    className="w-4 h-4 rounded cursor-pointer"
                  />
                </label>
                <div className="pt-3 border-t border-white/10">
                  <button
                    onClick={onClearSpeakers}
                    className="w-full h-9 rounded-full bg-white/[0.04] border border-red-500/35 text-red-400 hover:bg-red-500/15 text-xs font-medium transition"
                  >
                    清空全部音箱
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
