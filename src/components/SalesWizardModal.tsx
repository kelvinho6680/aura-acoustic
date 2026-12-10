import { ArrowLeft, ArrowRight, Check, CheckCircle2, Sparkles, Wand2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROOM_TEMPLATES } from '../data/catalog';
import { generateThreeTierProposals } from '../engine/acoustics';
import { calculateBom, formatCurrency } from '../engine/bomEngine';
import type {
  BomPricingConfig,
  BrandConfig,
  FreqBand,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SpeakerModel,
  TierKey,
  TierProposal
} from '../types/acoustic';

interface SalesWizardModalProps {
  open: boolean;
  onClose: () => void;
  brand: BrandConfig;
  catalog: SpeakerModel[];
  initialProjectName: string;
  initialClientName: string;
  initialRoom: RoomConfig;
  initialMaterials: MaterialSelection;
  pricing: BomPricingConfig;
  freq: FreqBand;
  usePrecisionISM?: boolean;
  onApplyProposal: (payload: {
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
  id: string;
  name: string;
  desc: string;
  materials: MaterialSelection;
}> = [
  {
    id: 'hard',
    name: '玻璃/大理石偏硬装修',
    desc: '现代展厅、石膏顶或幕墙大厅，回声较重',
    materials: { ceiling: 'gypsum', wall: 'glass', floor: 'marble' }
  },
  {
    id: 'balanced',
    name: '标准商务精装（推荐）',
    desc: '矿棉吊顶 + 穿孔木墙面 + 地毯，常见报告厅配置',
    materials: { ceiling: 'mineral', wall: 'wood_perf', floor: 'carpet' }
  },
  {
    id: 'acoustic',
    name: '专业声学软包装修',
    desc: '吸声板 + 布艺软包 + 地毯，语言清晰度极佳',
    materials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  }
];

export function SalesWizardModal({
  open,
  onClose,
  brand,
  catalog,
  initialProjectName,
  initialClientName,
  initialRoom,
  pricing,
  freq,
  usePrecisionISM = true,
  onApplyProposal
}: SalesWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sceneId, setSceneId] = useState<string>(initialRoom.sceneType || 'hall');
  const [projectName, setProjectName] = useState<string>(initialProjectName);
  const [clientName, setClientName] = useState<string>(initialClientName);
  const [room, setRoom] = useState<RoomConfig>(initialRoom);
  const [decorId, setDecorId] = useState<string>('balanced');
  const [targetSPL, setTargetSPL] = useState<number>(86);
  const [selectedTier, setSelectedTier] = useState<TierKey>('standard');

  const accent = brand.accentColor;

  const selectedDecor = DECOR_STYLES.find((d) => d.id === decorId) || DECOR_STYLES[1];

  const proposals: TierProposal[] = useMemo(() => {
    if (!open || step !== 3) return [];
    return generateThreeTierProposals(
      room,
      selectedDecor.materials,
      catalog,
      freq,
      targetSPL,
      (speakers) => {
        return calculateBom(speakers, catalog, room, pricing, brand.brandName).grandTotal;
      },
      usePrecisionISM
    );
  }, [open, step, room, selectedDecor.materials, catalog, freq, targetSPL, pricing, brand.brandName, usePrecisionISM]);

  if (!open) return null;

  const handleSelectScene = (tplId: string) => {
    const tpl = ROOM_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setSceneId(tpl.id);
    setRoom({
      L: tpl.L,
      W: tpl.W,
      H: tpl.H,
      He: tpl.He,
      ceilingType: tpl.ceilingType,
      pillars: tpl.pillars,
      sceneType: tpl.id
    });
    setTargetSPL(tpl.defaultTargetSPL);
    if (tpl.id === 'retail') setDecorId('hard');
    else if (tpl.id === 'meeting') setDecorId('acoustic');
    else setDecorId('balanced');
    if (!projectName || projectName.includes('方案')) {
      setProjectName(`${clientName ? clientName + '_' : ''}${tpl.name}扩声方案`);
    }
  };

  const activeProposal = proposals.find((p) => p.tier === selectedTier) || proposals[1] || proposals[0];

  const handleCommit = (openAfter?: 'bom' | 'h5') => {
    if (!activeProposal) return;
    onApplyProposal({
      projectName: projectName.trim() || '智能声场扩声方案',
      clientName: clientName.trim(),
      room,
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
    <div className="no-print fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel rounded-2xl w-full max-w-4xl border border-white/15 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              style={{ backgroundColor: `${accent}20`, color: accent, borderColor: `${accent}55` }}
              className="w-9 h-9 rounded-xl border flex items-center justify-center"
            >
              <Wand2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">3 分钟智能售前签单向导</h2>
              <p className="text-xs text-[#9CA3AF]">不懂声学软件也能一键给甲方出 3D 热力图 + 三档对比方案 + 全套报价</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-white p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 bg-[#090B0E] border-b border-white/10 flex items-center gap-4 text-xs">
          {[
            { n: 1, title: '1. 选场地与客户' },
            { n: 2, title: '2. 填尺寸与装修' },
            { n: 3, title: '3. 挑三档 3D 方案并交付' }
          ].map((s) => {
            const active = step === s.n;
            const done = step > s.n;
            return (
              <div key={s.n} className="flex items-center gap-2">
                <span
                  style={
                    active || done
                      ? { backgroundColor: accent, color: '#000' }
                      : undefined
                  }
                  className={`w-5 h-5 rounded-full flex items-center justify-center font-mono-num font-bold text-[11px] ${
                    active || done ? '' : 'bg-white/10 text-[#9CA3AF]'
                  }`}
                >
                  {done ? <Check className="w-3 h-3" /> : s.n}
                </span>
                <span className={active ? 'text-white font-semibold' : done ? 'text-[#D1D5DB]' : 'text-[#6B7280]'}>
                  {s.title}
                </span>
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1.5">甲方单位名称（将写入方案书与 H5 抬头）</label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="例如：华东建设集团 / 某市高新区管委会"
                    className="w-full h-10 bg-[#0F1215] border border-white/16 rounded-xl px-3 text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1.5">项目方案名称</label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="例如：二楼多功能报告厅扩声方案"
                    className="w-full h-10 bg-[#0F1215] border border-white/16 rounded-xl px-3 text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-white/40"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#9CA3AF] mb-2.5">选择甲方场地类型（自动匹配典型尺寸与声压标准）</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {ROOM_TEMPLATES.map((tpl) => {
                    const active = sceneId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        onClick={() => handleSelectScene(tpl.id)}
                        style={
                          active
                            ? { borderColor: accent, backgroundColor: `${accent}16` }
                            : undefined
                        }
                        className={`text-left p-3.5 rounded-xl border transition ${
                          active ? '' : 'bg-[#0F1215] border-white/12 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-white">{tpl.name}</span>
                          <span
                            style={active ? { color: accent } : undefined}
                            className="font-mono-num text-[11px] text-[#9CA3AF]"
                          >
                            {tpl.L}×{tpl.W}×{tpl.H}m
                          </span>
                        </div>
                        <p className="text-xs text-[#9CA3AF] mt-1.5">{tpl.subtitle}</p>
                        <div className="mt-2.5 text-[11px] font-mono-num text-[#6B7280]">
                          建议声压 {tpl.defaultTargetSPL} dB · {tpl.pillars ? '含结构柱' : '无柱大厅'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(
                  [
                    { key: 'L', label: '房间长度 L (米)', min: 6, max: 32, step: 0.5 },
                    { key: 'W', label: '房间宽度 W (米)', min: 5, max: 24, step: 0.5 },
                    { key: 'H', label: '吊顶净高 H (米)', min: 2.8, max: 9.0, step: 0.1 }
                  ] as const
                ).map((dim) => (
                  <div key={dim.key} className="bg-[#0F1215] border border-white/12 rounded-xl p-3.5">
                    <div className="flex justify-between items-center text-xs mb-2">
                      <span className="text-[#9CA3AF]">{dim.label}</span>
                      <span style={{ color: accent }} className="font-mono-num text-base font-bold">
                        {room[dim.key].toFixed(1)} m
                      </span>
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#0F1215] border border-white/12 rounded-xl p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-white">场地内有承重结构柱</div>
                    <div className="text-xs text-[#9CA3AF] mt-0.5">开启后系统将避开柱体布点并计算柱后遮挡</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={room.pillars}
                    onChange={(e) => setRoom((r) => ({ ...r, pillars: e.target.checked }))}
                    style={{ accentColor: accent }}
                    className="w-5 h-5 cursor-pointer"
                  />
                </div>

                <div className="bg-[#0F1215] border border-white/12 rounded-xl p-3.5">
                  <div className="flex justify-between items-center text-xs mb-2">
                    <span className="text-[#9CA3AF]">期望扩声响度（会议 82dB / 报告厅 86dB / 演出 90dB）</span>
                    <span style={{ color: accent }} className="font-mono-num text-sm font-bold">
                      {targetSPL} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={78}
                    max={94}
                    step={1}
                    value={targetSPL}
                    onChange={(e) => setTargetSPL(parseInt(e.target.value, 10))}
                    className="aura-slider"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#9CA3AF] mb-2">现场装修吸声情况（用大白话选即可，后台自动换算混响）</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {DECOR_STYLES.map((d) => {
                    const active = decorId === d.id;
                    return (
                      <button
                        key={d.id}
                        onClick={() => setDecorId(d.id)}
                        style={active ? { borderColor: accent, backgroundColor: `${accent}18` } : undefined}
                        className={`text-left p-3.5 rounded-xl border transition ${
                          active ? '' : 'bg-[#0F1215] border-white/12 hover:border-white/30'
                        }`}
                      >
                        <div className="text-sm font-semibold text-white">{d.name}</div>
                        <div className="text-xs text-[#9CA3AF] mt-1">{d.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF]">
                <span>
                  已基于 <strong className="text-white font-mono-num">{room.L}×{room.W}×{room.H}m</strong>（面积{' '}
                  <strong className="text-white font-mono-num">{Math.round(room.L * room.W)}㎡</strong>）及{' '}
                  <strong className="text-white">{brand.brandName}</strong> 品牌产品库实时仿真出 3 套签单方案：
                </span>
                <span style={{ color: accent }} className="flex items-center gap-1 font-medium">
                  <Sparkles className="w-3.5 h-3.5" />
                  含功放 / DSP / 辅材全套预估报价
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {proposals.map((p) => {
                  const active = selectedTier === p.tier;
                  return (
                    <button
                      key={p.tier}
                      onClick={() => setSelectedTier(p.tier)}
                      style={
                        active
                          ? { borderColor: accent, backgroundColor: `${accent}14` }
                          : undefined
                      }
                      className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                        active ? '' : 'bg-[#0F1215] border-white/14 hover:border-white/30'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-base font-bold text-white">{p.label}</span>
                          <span
                            style={
                              p.tier === 'standard'
                                ? { backgroundColor: accent, color: '#000' }
                                : { backgroundColor: 'rgba(255,255,255,0.08)', color: '#D1D5DB' }
                            }
                            className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                          >
                            {p.badge}
                          </span>
                        </div>

                        <p className="text-xs text-[#9CA3AF] leading-relaxed">{p.summary}</p>

                        <div className="grid grid-cols-2 gap-2 pt-1 font-mono-num">
                          <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                            <div className="text-[10px] text-[#6B7280] font-sans">扬声器数量</div>
                            <div className="text-sm font-bold text-white mt-0.5">{p.speakers.length} 只</div>
                          </div>
                          <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                            <div className="text-[10px] text-[#6B7280] font-sans">均匀度 (±dB)</div>
                            <div style={{ color: accent }} className="text-sm font-bold mt-0.5">
                              ±{p.uniformity.toFixed(1)} dB
                            </div>
                          </div>
                          <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                            <div className="text-[10px] text-[#6B7280] font-sans">达标覆盖率</div>
                            <div className="text-sm font-bold text-white mt-0.5">{p.coveragePct.toFixed(0)}%</div>
                          </div>
                          <div className="bg-black/50 rounded-lg p-2 border border-white/8">
                            <div className="text-[10px] text-[#6B7280] font-sans">语音清晰度</div>
                            <div className="text-sm font-bold text-white mt-0.5">STI {p.sti.toFixed(2)}</div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-white/10 flex items-end justify-between">
                        <div>
                          <div className="text-[11px] text-[#9CA3AF]">全套预估成交价</div>
                          <div style={{ color: active ? accent : '#fff' }} className="font-mono-num text-xl font-bold">
                            {formatCurrency(p.estimatedTotal)}
                          </div>
                        </div>
                        {active && <CheckCircle2 style={{ color: accent }} className="w-5 h-5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-white/12 bg-[#07090C] flex flex-wrap items-center justify-between gap-2">
          <div>
            {step > 1 && (
              <button
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-4 py-2 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/20 text-white text-xs font-medium flex items-center gap-1.5 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                上一步
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                style={{ backgroundColor: accent }}
                className="px-5 py-2 rounded-full text-black font-semibold text-xs sm:text-sm hover:brightness-110 transition flex items-center gap-1.5"
              >
                <span>{step === 2 ? 'AI 实时仿真三套方案' : '下一步：设置尺寸与装修'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleCommit()}
                  className="px-4 py-2 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/22 text-white text-xs font-medium transition"
                >
                  应用到 3D 工作台
                </button>
                <button
                  onClick={() => handleCommit('bom')}
                  className="px-4 py-2 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs font-semibold transition"
                >
                  应用并导出报价/PDF
                </button>
                <button
                  onClick={() => handleCommit('h5')}
                  style={{ backgroundColor: accent }}
                  className="px-4 py-2 rounded-full text-black text-xs font-semibold hover:brightness-110 transition"
                >
                  应用并生成甲方 H5
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
