import { ArrowLeft, ArrowRight, Check, CheckCircle2, Sparkles, Wand2, X } from 'lucide-react';
import { ModalShell } from './ModalShell';
import { VenueIllustration } from './VenueIllustration';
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

  const handleSelectScene = (tplId: string) => {
    const tpl = ROOM_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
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
      sceneType: tpl.id
    });
    setTargetSPL(tpl.defaultTargetSPL);
    if (tpl.id === 'classroom') setDecorId('hard');
    else if (tpl.id === 'meeting' || tpl.id === 'cinema') setDecorId('acoustic');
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
    <ModalShell open={open} onClose={onClose} panelClassName="max-w-4xl max-h-[92vh]" backdropClassName="no-print p-3 sm:p-5">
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
              <h2 className="text-lg font-bold text-white">快速配置向导</h2>
              <p className="text-[13px] text-[#9CA3AF] mt-0.5">
                三步生成 3D 声场热力图、三档对比方案与全套配单报价
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-white p-2 rounded-xl hover:bg-white/10 transition shrink-0 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* High-Visibility Stepper: Current Step & Completed Progress Clearly Highlighted */}
        <div className="px-6 py-3.5 bg-[#090B0E]/90 border-b border-white/10 flex flex-wrap items-center gap-2 sm:gap-3 text-[13px]">
          {(
            [
              { n: 1 as const, title: '1. 选场地与客户' },
              { n: 2 as const, title: '2. 填尺寸与装修' },
              { n: 3 as const, title: '3. 选方案并交付' }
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
                  className={`flex items-center gap-2.5 px-3 py-1.5 rounded-full border transition ${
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
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono-num font-bold text-xs shrink-0 ${
                      active || done ? '' : 'bg-white/10 text-[#6B7280]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : s.n}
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
                    className={`hidden sm:block w-8 h-0.5 rounded-full transition-colors ${
                      done ? '' : 'bg-white/12'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {step === 1 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#D1D5DB] mb-2">甲方单位名称</label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="例如：华东建设集团 / 高新区管委会"
                    className="w-full h-11 bg-[#0F1215] border border-white/15 rounded-xl px-3.5 text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#D1D5DB] mb-2">项目方案名称</label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="例如：二楼多功能报告厅扩声方案"
                    className="w-full h-11 bg-[#0F1215] border border-white/15 rounded-xl px-3.5 text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-white/40"
                  />
                </div>
              </div>

              <div>
                <div className="text-[13px] font-medium text-[#D1D5DB] mb-3">选择甲方场地类型（自动匹配尺寸与声压标准）</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {ROOM_TEMPLATES.map((tpl) => {
                    const active = sceneId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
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
                            目标 {tpl.defaultTargetSPL} dB · {tpl.pillars ? '含结构柱' : '无柱大厅'}
                          </span>
                          {active && <CheckCircle2 style={{ color: accent }} className="w-4 h-4 shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(
                  [
                    { key: 'L', label: '房间长度 L', min: 6, max: 32, step: 0.5 },
                    { key: 'W', label: '房间宽度 W', min: 5, max: 24, step: 0.5 },
                    { key: 'H', label: '吊顶净高 H', min: 2.8, max: 9.0, step: 0.1 }
                  ] as const
                ).map((dim) => (
                  <div key={dim.key} className="bg-white/[0.03] border border-white/12 rounded-2xl p-4">
                    <div className="flex justify-between items-center text-[13px] mb-3">
                      <span className="text-[#9CA3AF]">{dim.label}</span>
                      <span style={{ color: accent }} className="font-mono-num text-lg font-bold">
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
                <label
                  style={room.pillars ? { backgroundColor: `${accent}12`, borderColor: `${accent}60` } : undefined}
                  className={`border rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer transition ${
                    room.pillars ? '' : 'bg-white/[0.03] border-white/12 hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-white">场地内有承重结构柱</div>
                    <div className="text-[13px] text-[#9CA3AF] mt-1">避开柱体布点并计算柱后声影衰减</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={room.pillars}
                    onChange={(e) => setRoom((r) => ({ ...r, pillars: e.target.checked }))}
                    style={{ accentColor: accent }}
                    className="w-5 h-5 cursor-pointer shrink-0"
                  />
                </label>

                <div className="bg-white/[0.03] border border-white/12 rounded-2xl p-4">
                  <div className="flex justify-between items-center text-[13px] mb-3">
                    <span className="text-[#9CA3AF]">期望响度（会议 82 / 报告厅 86 / 演出 90）</span>
                    <span style={{ color: accent }} className="font-mono-num text-base font-bold shrink-0">{targetSPL} dB</span>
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
                <div className="text-[13px] font-medium text-[#D1D5DB] mb-3">现场装修吸声情况（自动换算混响时间）</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {DECOR_STYLES.map((d) => {
                    const active = decorId === d.id;
                    return (
                      <button
                        key={d.id}
                        onClick={() => setDecorId(d.id)}
                        style={
                          active
                            ? {
                                backgroundColor: `${accent}16`,
                                borderColor: `${accent}75`
                              }
                            : undefined
                        }
                        className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                          active
                            ? ''
                            : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-white">{d.name}</div>
                          {active && <CheckCircle2 style={{ color: accent }} className="w-4 h-4 shrink-0" />}
                        </div>
                        <div className="text-[13px] text-[#9CA3AF] mt-1.5 leading-relaxed">{d.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#9CA3AF]">
                <span>
                  已基于 <strong className="text-white font-mono-num">{room.L}×{room.W}×{room.H}m</strong>（
                  <strong className="text-white font-mono-num">{Math.round(room.L * room.W)}㎡</strong>）及{' '}
                  <strong className="text-white">{brand.brandName}</strong> 产品库仿真出 3 套方案：
                </span>
                <span className="flex items-center gap-1.5 text-[#D1D5DB]">
                  <Sparkles className="w-3.5 h-3.5" />
                  含功放 / DSP / 辅材全套报价
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {proposals.map((p) => {
                  const active = selectedTier === p.tier;
                  return (
                    <button
                      key={p.tier}
                      onClick={() => setSelectedTier(p.tier)}
                      style={
                        active
                          ? {
                              backgroundColor: `${accent}14`,
                              borderColor: `${accent}80`,
                              boxShadow: `0 0 22px ${accent}1a`
                            }
                          : undefined
                      }
                      className={`text-left p-5 rounded-2xl border transition flex flex-col justify-between gap-4 cursor-pointer ${
                        active ? '' : 'bg-white/[0.03] border-white/12 hover:border-white/30'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-bold text-white">{p.label}</span>
                          <span
                            style={p.tier === 'standard' ? { backgroundColor: accent, color: '#000' } : undefined}
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                              p.tier === 'standard' ? '' : 'bg-white/10 text-[#D1D5DB]'
                            }`}
                          >
                            {p.badge}
                          </span>
                        </div>

                        <p className="text-[13px] text-[#9CA3AF] leading-relaxed">{p.summary}</p>

                        <div className="grid grid-cols-2 gap-2.5 pt-1 font-mono-num">
                          <div className="bg-black/45 rounded-xl p-2.5 border border-white/8">
                            <div className="text-[11px] text-[#9CA3AF] font-sans">扬声器数量</div>
                            <div className="text-sm font-bold text-white mt-1">{p.speakers.length} 只</div>
                          </div>
                          <div className="bg-black/45 rounded-xl p-2.5 border border-white/8">
                            <div className="text-[11px] text-[#9CA3AF] font-sans">均匀度 (±dB)</div>
                            <div className="text-sm font-bold text-white mt-1">±{p.uniformity.toFixed(1)} dB</div>
                          </div>
                          <div className="bg-black/45 rounded-xl p-2.5 border border-white/8">
                            <div className="text-[11px] text-[#9CA3AF] font-sans">达标覆盖率</div>
                            <div className="text-sm font-bold text-white mt-1">{p.coveragePct.toFixed(0)}%</div>
                          </div>
                          <div className="bg-black/45 rounded-xl p-2.5 border border-white/8">
                            <div className="text-[11px] text-[#9CA3AF] font-sans">语音清晰度</div>
                            <div className="text-sm font-bold text-white mt-1">STI {p.sti.toFixed(2)}</div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3.5 border-t border-white/10 flex items-end justify-between">
                        <div>
                          <div className="text-xs text-[#9CA3AF]">全套预估成交价</div>
                          <div
                            style={active ? { color: accent } : undefined}
                            className="font-mono-num text-2xl font-bold text-white mt-0.5"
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
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-[13px] font-medium flex items-center gap-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                上一步
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {step < 3 ? (
              <button
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                style={{ backgroundColor: accent }}
                className="px-6 py-2.5 rounded-full text-black font-semibold text-sm hover:brightness-110 transition flex items-center gap-1.5"
              >
                <span>{step === 2 ? '生成三套仿真方案' : '下一步：设置尺寸与装修'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleCommit()}
                  className="px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/18 text-white text-[13px] font-medium transition"
                >
                  应用到 3D 工作台
                </button>
                <button
                  onClick={() => handleCommit('bom')}
                  className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-[13px] font-semibold transition"
                >
                  导出报价 / PDF
                </button>
                <button
                  onClick={() => handleCommit('h5')}
                  style={{ backgroundColor: accent }}
                  className="px-5 py-2.5 rounded-full text-black text-[13px] font-semibold hover:brightness-110 transition"
                >
                  分享给客户
                </button>
              </>
            )}
          </div>
        </div>
    </ModalShell>
  );
}
