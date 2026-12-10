import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Printer,
  RotateCcw,
  ShieldCheck,
  Table2,
  X
} from 'lucide-react';
import { useState } from 'react';
import { MATERIAL_CATALOG } from '../data/catalog';
import { buildClientVerdict } from '../engine/acoustics';
import { exportBomToCsv, formatCurrency, type BomCalculationResult } from '../engine/bomEngine';
import { BENCHMARK_SOURCE_LABELS, type BenchmarkSummary } from '../engine/verification';
import type {
  AcousticMetrics,
  BomPricingConfig,
  BrandConfig,
  GbComplianceReport,
  MaterialSelection,
  RoomConfig
} from '../types/acoustic';

interface BomProposalModalProps {
  open: boolean;
  onClose: () => void;
  brand: BrandConfig;
  projectName: string;
  room: RoomConfig;
  materials: MaterialSelection;
  targetSPL: number;
  metrics: AcousticMetrics;
  compliance: GbComplianceReport;
  bom: BomCalculationResult;
  pricing: BomPricingConfig;
  snapshots: { perspective: string; plan2d: string } | null;
  benchmarkSummary?: BenchmarkSummary;
  measuredRt60?: number | null;
  onUpdatePricing: (patch: Partial<BomPricingConfig>) => void;
  onOverrideLine: (lineId: string, patch: { qty?: number; unitListPrice?: number }) => void;
  onResetOverrides: () => void;
  onOpenH5: () => void;
}

export function BomProposalModal({
  open,
  onClose,
  brand,
  projectName,
  room,
  materials,
  targetSPL,
  metrics,
  compliance,
  bom,
  pricing,
  snapshots,
  benchmarkSummary,
  measuredRt60,
  onUpdatePricing,
  onOverrideLine,
  onResetOverrides,
  onOpenH5
}: BomProposalModalProps) {
  const [tab, setTab] = useState<'bom' | 'pdf'>('bom');
  const [hideCost, setHideCost] = useState<boolean>(false);
  const [todayStr] = useState<string>(() =>
    new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
  );

  if (!open) return null;

  const accent = brand.accentColor;
  const verdict = buildClientVerdict(metrics, targetSPL, bom.totalSpeakerCount);
  const ratio = pricing.discountPct / 100;

  const matName = (cat: 'ceiling' | 'wall' | 'floor', id: string) =>
    MATERIAL_CATALOG[cat].find((m) => m.id === id)?.name.split(' ')[0] || id;

  const handlePrintPdf = () => {
    setTab('pdf');
    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print:static print:p-0 print:bg-white">
      <div className="glass-panel rounded-2xl w-full max-w-6xl border border-white/15 overflow-hidden flex flex-col max-h-[92vh] print-only-sheet">
        {/* Top Modal Header (Hidden on Print) */}
        <div className="no-print px-5 py-3.5 border-b border-white/12 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('bom')}
              style={tab === 'bom' ? { backgroundColor: accent, color: '#000' } : undefined}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                tab === 'bom' ? '' : 'bg-[#0F1215] text-[#D1D5DB] hover:text-white border border-white/15'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              自动配单与毛利报价
            </button>
            <button
              onClick={() => setTab('pdf')}
              style={tab === 'pdf' ? { backgroundColor: accent, color: '#000' } : undefined}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                tab === 'pdf' ? '' : 'bg-[#0F1215] text-[#D1D5DB] hover:text-white border border-white/15'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              A4 甲方方案书预览 (PDF)
            </button>
          </div>

          <div className="flex items-center gap-2">
            {tab === 'bom' && (
              <button
                onClick={() => setHideCost((v) => !v)}
                className="px-3 py-1.5 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/18 text-xs text-[#D1D5DB] flex items-center gap-1.5"
                title="当着甲方演示时隐藏渠道成本与毛利"
              >
                {hideCost ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {hideCost ? '显示成本/毛利' : '客户在场：隐藏底价'}
              </button>
            )}
            <button
              onClick={() => exportBomToCsv(projectName, pricing.clientName, bom, pricing.discountPct)}
              className="px-3 py-1.5 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/20 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              导出 Excel (CSV)
            </button>
            <button
              onClick={handlePrintPdf}
              style={{ backgroundColor: accent }}
              className="px-3.5 py-1.5 rounded-full text-black text-xs font-semibold hover:brightness-110 flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              打印 / 另存为 PDF
            </button>
            <button onClick={onClose} className="text-[#9CA3AF] hover:text-white p-1.5 rounded-lg hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* TAB 1: INTERACTIVE BOM & MARGIN WORKBENCH */}
        {tab === 'bom' && (
          <div className="no-print p-5 overflow-y-auto flex-1 space-y-4">
            {/* Top Pricing KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-[#0F1215] border border-white/12 rounded-xl p-3.5">
                <div className="text-xs text-[#9CA3AF]">甲方成交总报价（含税/服务）</div>
                <div style={{ color: accent }} className="font-mono-num text-2xl font-bold mt-1">
                  {formatCurrency(bom.grandTotal)}
                </div>
                <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
                  刊例合计 {formatCurrency(bom.equipmentListTotal)} · {pricing.discountPct}% 折扣
                </div>
              </div>

              <div className="bg-[#0F1215] border border-white/12 rounded-xl p-3.5">
                <div className="text-xs text-[#9CA3AF]">系统总功率与配置规模</div>
                <div className="font-mono-num text-2xl font-bold text-white mt-1">
                  {bom.totalSpeakerCount} 只 · {bom.totalPowerWatts}W
                </div>
                <div className="text-[11px] text-[#6B7280] mt-0.5">
                  已按 1.35× 功率余量自动匹配功放与 DSP
                </div>
              </div>

              {!hideCost ? (
                <>
                  <div className="bg-[#0F1215] border border-white/12 rounded-xl p-3.5">
                    <div className="text-xs text-[#9CA3AF]">渠道拿货及施工成本估算</div>
                    <div className="font-mono-num text-2xl font-bold text-white mt-1">
                      {formatCurrency(bom.totalCost)}
                    </div>
                    <div className="text-[11px] text-[#6B7280] mt-0.5">内部可见，导出 PDF 时自动隐藏</div>
                  </div>
                  <div className="bg-[#0F1215] border border-white/12 rounded-xl p-3.5">
                    <div className="text-xs text-[#9CA3AF]">预估项目毛利 / 毛利率</div>
                    <div className="font-mono-num text-2xl font-bold text-amber-400 mt-1">
                      {formatCurrency(bom.grossProfit)}{' '}
                      <span className="text-sm font-semibold">({bom.grossMarginPct.toFixed(1)}%)</span>
                    </div>
                    <div className="text-[11px] text-[#6B7280] mt-0.5">拖动下方折扣实时测算利润空间</div>
                  </div>
                </>
              ) : (
                <div className="col-span-2 bg-[#0F1215] border border-white/12 rounded-xl p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">已开启「客户在场保护模式」</div>
                    <div className="text-xs text-[#9CA3AF] mt-0.5">所有渠道成本与毛利率已隐藏，可放心向甲方展示报价明细</div>
                  </div>
                  <button
                    onClick={onOpenH5}
                    style={{ backgroundColor: accent }}
                    className="px-3.5 py-1.5 rounded-full text-black text-xs font-semibold shrink-0"
                  >
                    同步生成手机 H5
                  </button>
                </div>
              )}
            </div>

            {/* Pricing Controls Bar */}
            <div className="bg-[#0B0E12] border border-white/12 rounded-xl p-3.5 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
              <div>
                <label className="block text-[11px] text-[#9CA3AF] mb-1">甲方单位名称</label>
                <input
                  type="text"
                  value={pricing.clientName}
                  onChange={(e) => onUpdatePricing({ clientName: e.target.value })}
                  placeholder="填写客户公司/单位名称"
                  className="w-full h-8 bg-[#12161C] border border-white/15 rounded-lg px-2.5 text-xs text-white focus:outline-none focus:border-white/40"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9CA3AF]">设备报价折扣</span>
                  <span style={{ color: accent }} className="font-mono-num font-semibold">
                    {pricing.discountPct === 100 ? '无折扣 (100%)' : `${(pricing.discountPct / 10).toFixed(1)} 折`}
                  </span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={100}
                  step={1}
                  value={pricing.discountPct}
                  onChange={(e) => onUpdatePricing({ discountPct: parseInt(e.target.value, 10) })}
                  className="aura-slider"
                />
              </div>

              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer text-white">
                  <input
                    type="checkbox"
                    checked={pricing.includeMics}
                    onChange={(e) => onUpdatePricing({ includeMics: e.target.checked })}
                    style={{ accentColor: accent }}
                    className="w-4 h-4"
                  />
                  含无线话筒
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-white">
                  <input
                    type="checkbox"
                    checked={pricing.includeInstall}
                    onChange={(e) => onUpdatePricing({ includeInstall: e.target.checked })}
                    style={{ accentColor: accent }}
                    className="w-4 h-4"
                  />
                  含安装调试 ({pricing.installFeePct}%)
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={onResetOverrides}
                  className="px-3 py-1.5 rounded-lg bg-[#14181E] hover:bg-[#1E242D] border border-white/15 text-xs text-[#D1D5DB] flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  恢复 AI 自动配单数量
                </button>
              </div>
            </div>

            {/* Editable BOM Table */}
            <div className="border border-white/12 rounded-xl overflow-x-auto bg-[#0A0C0F]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/12 text-[#9CA3AF] bg-[#0F1215]">
                    <th className="py-2.5 px-3 font-medium">分类</th>
                    <th className="py-2.5 px-3 font-medium">设备名称与核心规格</th>
                    <th className="py-2.5 px-3 font-medium text-center w-24">数量</th>
                    <th className="py-2.5 px-3 font-medium text-right w-28">刊例单价</th>
                    <th className="py-2.5 px-3 font-medium text-right w-28">折后单价</th>
                    <th className="py-2.5 px-3 font-medium text-right w-28">小计</th>
                    <th className="py-2.5 px-3 font-medium">AI 选型依据</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {bom.lines.map((line) => {
                    const isService = line.category === 'service';
                    const saleUnit = isService ? line.unitListPrice : Math.round(line.unitListPrice * ratio);
                    const subtotal = saleUnit * line.qty;
                    return (
                      <tr key={line.id} className="hover:bg-white/[0.025]">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-white/8 text-[#D1D5DB] text-[11px]">
                            {line.categoryLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-white">{line.name}</div>
                          <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
                            {line.sku} · {line.spec}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {isService ? (
                            <span className="font-mono-num text-white">1 项</span>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={line.qty}
                                onChange={(e) =>
                                  onOverrideLine(line.id, { qty: Math.max(0, parseInt(e.target.value, 10) || 0) })
                                }
                                className="w-14 h-7 bg-[#14181F] border border-white/16 rounded text-center font-mono-num text-white focus:outline-none focus:border-white/40"
                              />
                              <span className="text-[#9CA3AF]">{line.unit}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {isService ? (
                            <span className="text-[#9CA3AF]">--</span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              step={50}
                              value={line.unitListPrice}
                              onChange={(e) =>
                                onOverrideLine(line.id, {
                                  unitListPrice: Math.max(0, parseInt(e.target.value, 10) || 0)
                                })
                              }
                              className="w-24 h-7 bg-[#14181F] border border-white/16 rounded px-2 text-right font-mono-num text-white focus:outline-none focus:border-white/40"
                            />
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-[#D1D5DB]">
                          {formatCurrency(saleUnit)}
                        </td>
                        <td style={{ color: accent }} className="py-2.5 px-3 text-right font-mono-num font-semibold">
                          {formatCurrency(subtotal)}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-[#9CA3AF]">{line.remark}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: FORMAL A4 PROPOSAL DOCUMENT (PRINT / PDF READY) */}
        {tab === 'pdf' && (
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-[#14171D] print:p-0 print:bg-white">
            <div className="mx-auto max-w-[820px] bg-white text-[#111827] rounded-xl shadow-2xl p-8 sm:p-10 space-y-6 print:shadow-none print:rounded-none print:p-0">
              {/* Document Header */}
              <div className="flex items-start justify-between border-b-2 border-[#111827] pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    {brand.logoDataUrl ? (
                      <img src={brand.logoDataUrl} alt={brand.brandName} className="w-9 h-9 object-contain" />
                    ) : (
                      <div
                        style={{ backgroundColor: accent }}
                        className="w-8 h-8 rounded-lg flex items-center justify-center font-mono-num font-bold text-black text-base"
                      >
                        {brand.brandName.slice(0, 1)}
                      </div>
                    )}
                    <div>
                      <div className="text-lg font-bold tracking-wider text-[#111827]">
                        {brand.brandName} <span className="font-normal text-sm text-[#4B5563]">{brand.brandSub}</span>
                      </div>
                      <div className="text-[11px] text-[#6B7280]">{brand.slogan}</div>
                    </div>
                  </div>
                </div>
                <div className="text-right text-xs text-[#4B5563]">
                  <div className="font-bold text-sm text-[#111827]">3D 声场仿真技术方案与报价书</div>
                  <div className="font-mono-num mt-0.5">日期：{todayStr} · 有效期 {pricing.validityDays} 天</div>
                  <div className="font-mono-num text-[10px] text-[#059669] mt-0.5 font-semibold">
                    参数校验码：{compliance.verifyCode} · {compliance.engineMode === 'ISM_HYBRID' ? 'ISM 指向性反射+扩散场' : '直达声仿真'} · 底噪 {metrics.ambientNoiseDb} dBA
                  </div>
                </div>
              </div>

              {/* Project Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3.5 text-xs">
                <div>
                  <div className="text-[#6B7280]">甲方单位</div>
                  <div className="font-semibold text-[#111827] mt-0.5">{pricing.clientName || '尊贵客户项目'}</div>
                </div>
                <div>
                  <div className="text-[#6B7280]">方案名称</div>
                  <div className="font-semibold text-[#111827] mt-0.5">{projectName}</div>
                </div>
                <div>
                  <div className="text-[#6B7280]">空间尺寸 / 容积</div>
                  <div className="font-mono-num font-semibold text-[#111827] mt-0.5">
                    {room.L}×{room.W}×{room.H}m ({Math.round(metrics.V)}m³)
                  </div>
                </div>
                <div>
                  <div className="text-[#6B7280]">界面建声配置</div>
                  <div className="font-medium text-[#111827] mt-0.5">
                    {matName('ceiling', materials.ceiling)} / {matName('wall', materials.wall)} / {matName('floor', materials.floor)}
                  </div>
                </div>
              </div>

              {/* Dual 3D + 2D Acoustic Simulation Visuals */}
              <div className="space-y-2 avoid-break">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#111827]">一、3D 物理声场仿真与覆盖热力图</h3>
                  <span className="text-[11px] font-mono-num text-[#4B5563]">
                    听音平面高度 {room.He.toFixed(2)}m · 目标声压 {targetSPL} dB · 等声压间距 3dB
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-[#E5E7EB] rounded-lg overflow-hidden bg-[#040608]">
                    {snapshots?.perspective ? (
                      <img src={snapshots.perspective} alt="3D声场透视热力图" className="w-full h-44 object-cover" />
                    ) : (
                      <div className="h-44 flex items-center justify-center text-xs text-gray-400">3D 视图捕获中</div>
                    )}
                    <div className="bg-[#F3F4F6] px-2.5 py-1 text-[11px] text-[#374151] font-medium">
                      图 1：三维空间建筑剖切与声场覆盖透视图
                    </div>
                  </div>
                  <div className="border border-[#E5E7EB] rounded-lg overflow-hidden bg-[#040608]">
                    {snapshots?.plan2d ? (
                      <img src={snapshots.plan2d} alt="2D平面声压热力图" className="w-full h-44 object-cover" />
                    ) : (
                      <div className="h-44 flex items-center justify-center text-xs text-gray-400">2D 视图捕获中</div>
                    )}
                    <div className="bg-[#F3F4F6] px-2.5 py-1 text-[11px] text-[#374151] font-medium">
                      图 2：听众区平面 SPL 等声压热力分布图 (65–100 dB)
                    </div>
                  </div>
                </div>
              </div>

              {/* Acoustic Verification & GB/T 28049-2011 Compliance Table */}
              <div className="space-y-2.5 avoid-break">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#111827]">
                    二、国家扩声标准模拟核验（{compliance.standardCode} · {compliance.shortName}）
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {compliance.allModelsMeasured ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        已导入外部实测极坐标 ({compliance.measuredDataCoverage})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] border border-[#D1D5DB] text-[11px] font-medium">
                        标称指向性模型 (导入极坐标 {compliance.measuredDataCoverage})
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        compliance.allPassed
                          ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                          : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                      }`}
                    >
                      {compliance.allPassed ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      国标核验 {compliance.passCount}/{compliance.totalCount} 项达标 · 综合 {verdict.grade} 级
                    </span>
                  </div>
                </div>

                <table className="w-full text-left border-collapse text-xs border border-[#E5E7EB]">
                  <thead>
                    <tr className="bg-[#F3F4F6] text-[#374151] border-b border-[#E5E7EB]">
                      <th className="py-1.5 px-2.5 font-semibold">核验指标项</th>
                      <th className="py-1.5 px-2.5 font-semibold">依据标准条款</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right">3D 仿真预测值</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right">国标达标限值</th>
                      <th className="py-1.5 px-2.5 font-semibold text-center">判定</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {compliance.checks.map((ck) => (
                      <tr key={ck.id}>
                        <td className="py-1.5 px-2.5 font-medium text-[#111827]">{ck.name}</td>
                        <td className="py-1.5 px-2.5 text-[#6B7280] font-mono-num text-[11px]">{ck.clause}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-num font-bold text-[#111827]">{ck.measured}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-num text-[#4B5563]">{ck.limit}</td>
                        <td className="py-1.5 px-2.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ck.pass ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FEF3C7] text-[#B45309]'
                            }`}
                          >
                            {ck.pass ? '达标' : '建议优化'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <p className="text-xs text-[#374151] leading-relaxed bg-[#F9FAFB] p-3 rounded-lg border border-[#E5E7EB]">
                  {verdict.clientPitch}
                </p>

                {benchmarkSummary && benchmarkSummary.filledCount > 0 && (
                  <div className="mt-2.5 border border-[#D1D5DB] rounded-lg p-3 bg-[#F9FAFB] space-y-2 avoid-break">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#111827]">
                        实测 / 第三方复核误差对标记录（共 {benchmarkSummary.filledCount} 个有效测点）
                      </div>
                      <div className="font-mono-num text-[11px] text-[#047857] font-semibold">
                        原始MAE ±{benchmarkSummary.maeDb?.toFixed(2)} dB · 平均偏差 Bias{' '}
                        {benchmarkSummary.biasDb !== null
                          ? `${benchmarkSummary.biasDb > 0 ? '+' : ''}${benchmarkSummary.biasDb.toFixed(2)}`
                          : '--'}{' '}
                        dB · 去偏空间MAE ±{benchmarkSummary.calibratedMaeDb?.toFixed(2)} dB · RMSE{' '}
                        {benchmarkSummary.calibratedRmseDb?.toFixed(2)} dB
                        {measuredRt60 !== null && measuredRt60 !== undefined
                          ? ` · 实测RT60 ${measuredRt60.toFixed(2)}s (预测 ${metrics.rt60[1000].toFixed(2)}s)`
                          : ''}
                      </div>
                    </div>
                    <table className="w-full text-left border-collapse text-[11px] border border-[#E5E7EB] bg-white">
                      <thead>
                        <tr className="bg-[#F3F4F6] text-[#374151] border-b border-[#E5E7EB]">
                          <th className="py-1 px-2">测点</th>
                          <th className="py-1 px-2">坐标 (m)</th>
                          <th className="py-1 px-2">对标来源</th>
                          <th className="py-1 px-2 text-right">仿真预测</th>
                          <th className="py-1 px-2 text-right">实测/复核值</th>
                          <th className="py-1 px-2 text-right">原始偏差</th>
                          <th className="py-1 px-2 text-right">去偏空间偏差</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] font-mono-num">
                        {benchmarkSummary.evaluations
                          .filter((e) => e.measuredSPL !== null)
                          .map((e) => (
                            <tr key={e.id}>
                              <td className="py-1 px-2 font-sans text-[#111827]">{e.label}</td>
                              <td className="py-1 px-2 text-[#6B7280]">
                                ({e.x}, {e.y}, {e.z})
                              </td>
                              <td className="py-1 px-2 font-sans text-[#4B5563]">{BENCHMARK_SOURCE_LABELS[e.source]}</td>
                              <td className="py-1 px-2 text-right text-[#111827]">{e.simulatedSPL.toFixed(1)} dB</td>
                              <td className="py-1 px-2 text-right font-semibold text-[#111827]">
                                {e.measuredSPL?.toFixed(1)} dB
                              </td>
                              <td className="py-1 px-2 text-right text-[#4B5563]">
                                {e.errorDb !== null ? `${e.errorDb > 0 ? '+' : ''}${e.errorDb.toFixed(2)} dB` : '--'}
                              </td>
                              <td className="py-1 px-2 text-right font-semibold text-[#047857]">
                                {e.calibratedErrorDb !== null
                                  ? `${e.calibratedErrorDb > 0 ? '+' : ''}${e.calibratedErrorDb.toFixed(2)} dB`
                                  : '--'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Equipment BOM Table */}
              <div className="space-y-2 avoid-break">
                <h3 className="text-sm font-bold text-[#111827]">三、系统设备配置与报价清单</h3>
                <table className="w-full text-left border-collapse text-xs border border-[#E5E7EB]">
                  <thead>
                    <tr className="bg-[#F3F4F6] text-[#374151] border-b border-[#E5E7EB]">
                      <th className="py-2 px-2.5 font-semibold">序号</th>
                      <th className="py-2 px-2.5 font-semibold">设备名称与规格</th>
                      <th className="py-2 px-2.5 font-semibold text-center">数量</th>
                      <th className="py-2 px-2.5 font-semibold text-right">单价 (元)</th>
                      <th className="py-2 px-2.5 font-semibold text-right">小计 (元)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {bom.lines.map((line, i) => {
                      const saleUnit = line.category === 'service' ? line.unitListPrice : Math.round(line.unitListPrice * ratio);
                      return (
                        <tr key={line.id}>
                          <td className="py-2 px-2.5 font-mono-num text-[#6B7280]">{i + 1}</td>
                          <td className="py-2 px-2.5">
                            <div className="font-semibold text-[#111827]">{line.name}</div>
                            <div className="text-[10px] text-[#6B7280]">{line.spec}</div>
                          </td>
                          <td className="py-2 px-2.5 text-center font-mono-num">
                            {line.qty} {line.unit}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono-num">{formatCurrency(saleUnit)}</td>
                          <td className="py-2 px-2.5 text-right font-mono-num font-semibold">
                            {formatCurrency(saleUnit * line.qty)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#F9FAFB] border-t-2 border-[#111827]">
                      <td colSpan={3} className="py-2.5 px-2.5 text-xs text-[#4B5563]">
                        项目方案含 3D 声场仿真验证及全套配套设备{pricing.includeInstall ? '与现场调试验收' : ''}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-bold text-[#111827]">方案总报价</td>
                      <td className="py-2.5 px-2.5 text-right font-mono-num text-base font-bold text-[#059669]">
                        {formatCurrency(bom.grandTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Authenticity Disclaimer & Sales Rep Signature Footer */}
              <div className="pt-3 border-t border-[#E5E7EB] space-y-2 text-xs text-[#4B5563] avoid-break">
                <div className="text-[10px] text-[#6B7280] leading-relaxed bg-[#F9FAFB] px-3 py-2 rounded border border-[#E5E7EB]">
                  <strong>物理模型与溯源边界声明：</strong>本报告采用自由场球面扩散、艾润混响公式及六面一阶镜像源反射模型实时计算（非 AFMG EASE 原生求解，参数快照校验码：<span className="font-mono-num text-[#111827]">{compliance.verifyCode}</span>，外部极坐标导入覆盖率 {compliance.measuredDataCoverage}），适用于售前快速选型与方案对比；不含相位干涉、高阶声线散射及 IEC 60268-16 完整 MTF 求解。正式深化阶段可导出参数单至正版 EASE 复核，竣工验收以具备 CMA/CNAS 资质的第三方现场实测数据为准。
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div>
                    <span className="font-bold text-[#111827]">{brand.salesCard.company}</span> · 方案工程师：
                    <span className="font-semibold text-[#111827]">
                      {brand.salesCard.name}（{brand.salesCard.title}）
                    </span>
                  </div>
                  <div className="font-mono-num">
                    电话：{brand.salesCard.phone} · 微信：{brand.salesCard.wechat}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
