import { ChevronLeft, Crosshair, Home, Layers, Plus, Settings2, Speaker } from 'lucide-react';
import { useState } from 'react';
import { MATERIAL_CATALOG, ROOM_TEMPLATES } from '../data/catalog';
import { DEFAULT_AMBIENT_NOISE_DB } from '../engine/acoustics';
import { formatCurrency } from '../engine/bomEngine';
import { hasUsableMeasuredPolar } from '../engine/polarParser';
import type {
  AcousticMetrics,
  BrandConfig,
  CeilingType,
  MaterialSelection,
  RoomConfig,
  SpeakerModel
} from '../types/acoustic';

type LeftTab = 'room' | 'material' | 'speaker' | 'probe';

interface LeftWorkbenchProps {
  brand: BrandConfig;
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
  onOpenOemCatalog
}: LeftWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<LeftTab>('room');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const accent = brand.accentColor;

  const handleRailClick = (tab: LeftTab) => {
    if (tab === activeTab && drawerOpen) {
      setDrawerOpen(false);
    } else {
      setActiveTab(tab);
      setDrawerOpen(true);
    }
  };

  const railItems: Array<{ id: LeftTab; label: string; icon: typeof Home }> = [
    { id: 'room', label: '空间', icon: Home },
    { id: 'material', label: '材质', icon: Layers },
    { id: 'speaker', label: '音箱', icon: Speaker },
    { id: 'probe', label: '测点', icon: Crosshair }
  ];

  return (
    <aside className="no-print fixed top-[68px] left-3 bottom-[112px] z-30 flex items-start gap-2.5 pointer-events-none">
      {/* Narrow Icon Rail */}
      <div className="w-[62px] glass-panel rounded-2xl py-2 flex flex-col items-center gap-1.5 pointer-events-auto">
        {railItems.map((item) => {
          const Icon = item.icon;
          const active = drawerOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleRailClick(item.id)}
              style={
                active
                  ? { color: accent, backgroundColor: `${accent}1f`, borderColor: `${accent}99` }
                  : undefined
              }
              className={`w-[50px] h-[52px] rounded-xl flex flex-col items-center justify-center gap-1 border transition ${
                active ? '' : 'text-[#9CA3AF] hover:text-white hover:bg-[#181C20] border-transparent'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[11px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Collapsible Secondary Drawer */}
      {drawerOpen && (
        <div className="w-[304px] max-h-full glass-panel rounded-2xl pointer-events-auto flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-white/12 flex items-center justify-between shrink-0">
            <span className="font-semibold text-[14px] text-white tracking-wide">{TAB_TITLES[activeTab]}</span>
            <button
              onClick={() => setDrawerOpen(false)}
              className="text-[#9CA3AF] hover:text-white p-1 rounded-lg hover:bg-[#181C20] transition"
              title="收起面板"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 overflow-y-auto space-y-5 flex-1 min-h-0">
            {/* TAB 1: ROOM */}
            {activeTab === 'room' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-medium text-[#9CA3AF] mb-2">快速行业场地模板</div>
                  <div className="grid grid-cols-2 gap-2">
                    {ROOM_TEMPLATES.slice(0, 4).map((tpl) => {
                      const active = room.sceneType === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          onClick={() => onSelectTemplate(tpl.id)}
                          style={
                            active
                              ? { backgroundColor: `${accent}1c`, borderColor: `${accent}88` }
                              : undefined
                          }
                          className={`text-left p-2.5 rounded-xl border transition ${
                            active
                              ? ''
                              : 'bg-[#0F1215] border-white/15 hover:bg-[#181C20] hover:border-white/30'
                          }`}
                        >
                          <div className="text-[13px] font-medium text-white truncate">{tpl.name}</div>
                          <div
                            style={active ? { color: accent } : undefined}
                            className={`font-mono-num text-[11px] mt-0.5 ${active ? '' : 'text-[#9CA3AF]'}`}
                          >
                            {tpl.L}×{tpl.W}×{tpl.H}m
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3.5 pt-2 border-t border-white/10">
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#9CA3AF]">房间长度 (L)</span>
                      <span style={{ color: accent }} className="font-mono-num font-medium">
                        {room.L.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={32}
                      step={0.5}
                      value={room.L}
                      onChange={(e) => onRoomChange({ L: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#9CA3AF]">房间宽度 (W)</span>
                      <span style={{ color: accent }} className="font-mono-num font-medium">
                        {room.W.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={24}
                      step={0.5}
                      value={room.W}
                      onChange={(e) => onRoomChange({ W: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#9CA3AF]">房间净高 (H)</span>
                      <span style={{ color: accent }} className="font-mono-num font-medium">
                        {room.H.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2.8}
                      max={9.0}
                      step={0.1}
                      value={room.H}
                      onChange={(e) => onRoomChange({ H: parseFloat(e.target.value) })}
                      className="aura-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#9CA3AF]">听音耳高 (He)</span>
                      <span style={{ color: accent }} className="font-mono-num font-medium">
                        {room.He.toFixed(2)} m
                      </span>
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
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#9CA3AF]">环境本底噪声</span>
                      <span style={{ color: accent }} className="font-mono-num font-medium">
                        {room.ambientNoiseDb ?? DEFAULT_AMBIENT_NOISE_DB} dBA
                      </span>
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
                    <div className="flex justify-between text-[10px] text-[#6B7280] mt-1">
                      <span>会议 35</span>
                      <span>报告厅 42</span>
                      <span>展厅 60</span>
                      <span>嘈杂场馆 75+</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#9CA3AF]">吊顶造型</span>
                    <div className="flex bg-[#0F1215] p-0.5 rounded-full border border-white/15">
                      {(
                        [
                          { id: 'flat', label: '平顶' },
                          { id: 'baffle', label: '分段折面' }
                        ] as Array<{ id: CeilingType; label: string }>
                      ).map((c) => (
                        <button
                          key={c.id}
                          onClick={() => onRoomChange({ ceilingType: c.id })}
                          className={`px-3 py-1 rounded-full text-xs transition ${
                            room.ceilingType === c.id ? 'bg-white text-black font-semibold' : 'text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between cursor-pointer py-1">
                    <div>
                      <div className="text-xs text-white font-medium">大厅结构柱</div>
                      <div className="text-[11px] text-[#6B7280] mt-0.5">真实计算柱后声影遮挡衰减</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={room.pillars}
                      onChange={(e) => onRoomChange({ pillars: e.target.checked })}
                      style={{ accentColor: accent }}
                      className="w-4 h-4 rounded cursor-pointer"
                    />
                  </label>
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
                      className="w-full h-9 bg-[#0B0D0F] border border-white/16 rounded-xl px-2.5 text-xs text-white focus:outline-none focus:border-white/40"
                    >
                      {item.options.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}

                <div className="p-3 rounded-xl bg-[#0F1215] border border-white/10 space-y-2">
                  <div className="text-[11px] text-[#9CA3AF]">当前平均吸声系数 (ᾱ)</div>
                  <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
                    {([250, 1000, 4000] as const).map((band) => (
                      <div key={band} className="bg-black/60 rounded-lg px-2 py-1.5 text-center border border-white/5">
                        <div className="text-[10px] text-[#6B7280]">{band === 1000 ? '1kHz' : band === 4000 ? '4kHz' : '250Hz'}</div>
                        <div style={{ color: accent }} className="font-semibold mt-0.5">
                          {metrics.alphas[band].toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: BRAND SPEAKER LIBRARY */}
            {activeTab === 'speaker' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#9CA3AF]">当前品牌：{brand.brandName}</span>
                  <button
                    onClick={onOpenOemCatalog}
                    style={{ color: accent }}
                    className="text-xs font-medium hover:underline flex items-center gap-1"
                  >
                    <Settings2 className="w-3 h-3" />
                    编辑产品库
                  </button>
                </div>

                <div className="space-y-2.5">
                  {catalog.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-[#0F1215] border border-white/12 hover:border-white/30 transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-white truncate">{m.name}</span>
                            {hasUsableMeasuredPolar(m.polarData) && (
                              <span
                                style={{ color: accent, borderColor: `${accent}55`, backgroundColor: `${accent}16` }}
                                className="shrink-0 text-[9px] px-1.5 py-0.5 rounded-full border font-mono-num"
                              >
                                已导入极坐标
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF] mt-0.5 line-clamp-2">{m.desc}</div>
                        </div>
                        <button
                          onClick={() => onAddSpeaker(m.id)}
                          className="shrink-0 px-2.5 py-1 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs font-semibold transition flex items-center gap-0.5"
                        >
                          <Plus className="w-3 h-3" />
                          放置
                        </button>
                      </div>
                      <div className="flex items-center justify-between mt-2.5 font-mono-num text-[11px] text-[#9CA3AF]">
                        <div className="flex items-center gap-1.5">
                          <span
                            style={{ color: accent, borderColor: `${accent}44` }}
                            className="px-1.5 py-0.5 rounded bg-black/70 border"
                          >
                            {m.covH}°×{m.covV}°
                          </span>
                          <span>{m.rmsWatts}W</span>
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
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#9CA3AF]">目标声压级</span>
                    <span style={{ color: accent }} className="font-mono-num font-medium">
                      {targetSPL} dB
                    </span>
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
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#9CA3AF]">热力图透明度</span>
                    <span style={{ color: accent }} className="font-mono-num font-medium">
                      {Math.round(heatOpacity * 100)}%
                    </span>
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
                    className="w-full h-9 rounded-full bg-[#0F1215] border border-red-500/40 text-red-400 hover:bg-red-500/15 text-xs font-medium transition"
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
