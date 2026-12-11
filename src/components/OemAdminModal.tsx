import {
  Building2,
  Check,
  Download,
  FileSpreadsheet,
  Package,
  Palette,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { DEFAULT_SPEAKER_CATALOG, OEM_BRAND_PRESETS } from '../data/catalog';
import { formatCurrency } from '../engine/bomEngine';
import { computeTextSha256, downloadPolarTemplateCsv, hasUsableMeasuredPolar, parsePolarFile } from '../engine/polarParser';
import type { BrandConfig, SpeakerModel, SpeakerType } from '../types/acoustic';
import { BrandMark } from './BrandMark';
import { ModalShell } from './ModalShell';
import { PolarPlotSvg } from './PolarPlotSvg';

interface OemAdminModalProps {
  open: boolean;
  onClose: () => void;
  brand: BrandConfig;
  catalog: SpeakerModel[];
  onApplyPreset: (presetId: string) => void;
  onUpdateBrand: (patch: Partial<BrandConfig>) => void;
  onUpdateCatalog: (nextCatalog: SpeakerModel[]) => void;
  onNotify: (msg: string) => void;
}

const ACCENT_SWATCHES = ['#00E599', '#38BDF8', '#F59E0B', '#A855F7', '#F43F5E', '#22C55E'];

export function OemAdminModal({
  open,
  onClose,
  brand,
  catalog,
  onApplyPreset,
  onUpdateBrand,
  onUpdateCatalog,
  onNotify
}: OemAdminModalProps) {
  const [tab, setTab] = useState<'brand' | 'catalog'>('brand');
  const [editing, setEditing] = useState<SpeakerModel | null>(null);

  const accent = brand.accentColor;

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      onNotify('Logo 文件请控制在 512KB 以内');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateBrand({ logoDataUrl: reader.result });
        onNotify('已上传品牌 Logo，工作台与 PDF 方案书已同步更新');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportCatalogJson = () => {
    const data = JSON.stringify({ brand, catalog }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${brand.brandName}_OEM产品库配置.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('已导出品牌白标与产品库 JSON');
  };

  const handleImportCatalogJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.catalog) && parsed.catalog.length > 0) {
          onUpdateCatalog(parsed.catalog);
        }
        if (parsed.brand) {
          onUpdateBrand(parsed.brand);
        }
        onNotify('已成功导入 OEM 品牌与产品库配置');
      } catch {
        onNotify('JSON 格式解析失败，请检查文件内容');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleStartAddModel = () => {
    setEditing({
      id: `custom-${Date.now().toString(36)}`,
      sku: `${brand.brandName.slice(0, 2).toUpperCase()}-PRO10`,
      name: `${brand.brandName} 新型号全频音箱`,
      type: 'point',
      sensitivity: 96,
      maxSPL: 126,
      nominalPower: 23,
      rmsWatts: 300,
      impedance: '8Ω',
      covH: 90,
      covV: 60,
      listPrice: 4980,
      costPrice: 2300,
      desc: '自有品牌定制型号 · 经销商自助选型'
    });
  };

  const handlePolarUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    const currentEditing = editing;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const rawText = String(reader.result || '');
        const sha256 = await computeTextSha256(rawText);
        const parsed = parsePolarFile(rawText, file.name, sha256, currentEditing.polarData?.sourceNote);
        setEditing((prev) => (prev ? { ...prev, polarData: parsed } : prev));
        const planeText = parsed.verticalAngles?.length
          ? `H ${parsed.angles.length}点 + V ${parsed.verticalAngles.length}点`
          : `${parsed.angles.length} 个角度采样点`;
        onNotify(`已成功解析并验证极坐标文件（${planeText} · SHA-256 ${sha256.slice(0, 8)}）`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '极坐标文件解析失败');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveModel = () => {
    if (!editing) return;
    const exists = catalog.some((m) => m.id === editing.id);
    const next = exists ? catalog.map((m) => (m.id === editing.id ? editing : m)) : [...catalog, editing];
    onUpdateCatalog(next);
    setEditing(null);
    onNotify(`已保存型号：${editing.name}`);
  };

  const handleDeleteModel = (id: string) => {
    if (catalog.length <= 1) {
      onNotify('至少需要保留 1 款音箱型号');
      return;
    }
    onUpdateCatalog(catalog.filter((m) => m.id !== id));
    onNotify('已删除该型号');
  };

  return (
    <ModalShell open={open} onClose={onClose} panelClassName="max-w-5xl max-h-[90vh]" backdropClassName="no-print p-3 sm:p-4">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/14 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">厂家白标 OEM 与品牌产品库</h2>
              <p className="text-xs sm:text-[13px] text-[#9CA3AF] mt-0.5">
                换装自有品牌视觉与音箱产品库，同步至工作台、PDF 方案书与手机 H5
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-white p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 sm:px-6 py-3 bg-[#090B0E] border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('brand')}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold flex items-center gap-1.5 transition ${
                tab === 'brand'
                  ? 'bg-white text-black'
                  : 'bg-white/[0.05] text-[#D1D5DB] hover:text-white border border-white/12'
              }`}
            >
              <Palette className="w-4 h-4" />
              品牌白标设置
            </button>
            <button
              onClick={() => setTab('catalog')}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold flex items-center gap-1.5 transition ${
                tab === 'catalog'
                  ? 'bg-white text-black'
                  : 'bg-white/[0.05] text-[#D1D5DB] hover:text-white border border-white/12'
              }`}
            >
              <Package className="w-4 h-4" />
              自有音箱库 ({catalog.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/15 text-[13px] text-white cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              导入 JSON
              <input type="file" accept=".json" onChange={handleImportCatalogJson} className="hidden" />
            </label>
            <button
              onClick={handleExportCatalogJson}
              className="px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/15 text-[13px] text-white flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              导出 JSON
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {tab === 'brand' && (
            <>
              {/* 1-Click Mainstream Pro-Audio Brands & OEM Presets */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13px] font-medium text-[#D1D5DB]">
                    主流专业音响品牌产品库（一键切换型号、典型声学规格与参考报价）
                  </div>
                  <span className="text-[11px] text-[#9CA3AF]">
                    基于公开手册典型参数 · 可在「自有音箱库」导入 CLF / CSV 实测极坐标
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {OEM_BRAND_PRESETS.map((preset) => {
                    const active = brand.id === preset.brand.id;
                    return (
                      <button
                        key={preset.brand.id}
                        type="button"
                        onClick={() => onApplyPreset(preset.brand.id)}
                        style={
                          active
                            ? {
                                backgroundColor: `${accent}16`,
                                borderColor: `${accent}85`
                              }
                            : undefined
                        }
                        className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                          active
                            ? 'shadow-sm'
                            : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <BrandMark brand={preset.brand} size={30} />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">{preset.brand.brandName}</div>
                              <div className="text-[11px] text-[#9CA3AF] truncate">{preset.brand.brandSub}</div>
                            </div>
                          </div>
                          {active ? (
                            <Check style={{ color: accent }} className="w-4 h-4 shrink-0" />
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-[#9CA3AF] shrink-0">
                              {preset.tierTag}
                            </span>
                          )}
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {preset.catalog.slice(0, 3).map((m) => (
                            <span
                              key={m.sku}
                              className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-black/45 border border-white/8 text-[#D1D5DB] truncate max-w-[115px]"
                            >
                              {m.sku}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Brand Identity Form */}
              <div className="bg-white/[0.03] border border-white/12 rounded-2xl p-5 space-y-5">
                <div className="text-[15px] font-semibold text-white">自定义白标视觉</div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                  <div>
                    <label className="block text-[#9CA3AF] mb-1.5">品牌主名称</label>
                    <input
                      type="text"
                      value={brand.brandName}
                      onChange={(e) => onUpdateBrand({ id: 'custom-oem', brandName: e.target.value })}
                      className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <div>
                    <label className="block text-[#9CA3AF] mb-1.5">副标题 / 业务线</label>
                    <input
                      type="text"
                      value={brand.brandSub}
                      onChange={(e) => onUpdateBrand({ id: 'custom-oem', brandSub: e.target.value })}
                      className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <div>
                    <label className="block text-[#9CA3AF] mb-1.5">上传企业 Logo (PNG / SVG)</label>
                    <div className="flex items-center gap-2">
                      <label className="flex-1 h-10 bg-[#090B0E] hover:bg-[#141820] border border-white/15 rounded-xl px-3.5 flex items-center justify-center gap-1.5 cursor-pointer text-sm text-white">
                        <Upload className="w-4 h-4" />
                        {brand.logoDataUrl ? '更换 Logo' : '选择本地图片'}
                        <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                      </label>
                      {brand.logoDataUrl && (
                        <button
                          onClick={() => onUpdateBrand({ logoDataUrl: null })}
                          className="h-10 px-3 rounded-xl bg-red-500/15 text-red-400 border border-red-500/30 text-xs"
                        >
                          清除
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                  <div>
                    <label className="block text-[#9CA3AF] mb-1.5">品牌 Slogan（显示在 PDF 与 H5 顶部）</label>
                    <input
                      type="text"
                      value={brand.slogan}
                      onChange={(e) => onUpdateBrand({ id: 'custom-oem', slogan: e.target.value })}
                      className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <div>
                    <label className="block text-[#9CA3AF] mb-1.5">品牌主高亮色（仅用于主按钮与品牌标识）</label>
                    <div className="flex items-center gap-2.5 h-10">
                      {ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          onClick={() => onUpdateBrand({ id: 'custom-oem', accentColor: hex })}
                          style={{ backgroundColor: hex }}
                          className={`w-7 h-7 rounded-full border-2 transition ${
                            brand.accentColor.toLowerCase() === hex.toLowerCase()
                              ? 'border-white scale-110'
                              : 'border-transparent opacity-80 hover:opacity-100'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={brand.accentColor}
                        onChange={(e) => onUpdateBrand({ id: 'custom-oem', accentColor: e.target.value })}
                        className="w-8 h-7 rounded bg-transparent cursor-pointer border border-white/20"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'catalog' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#9CA3AF]">
                  录入贵司音箱声学参数与价格体系后，AI 向导、自动配单与报价单将全部自动调用以下型号。
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      onUpdateCatalog(DEFAULT_SPEAKER_CATALOG);
                      onNotify('已恢复默认 AURA 产品库');
                    }}
                    className="px-3 py-1.5 rounded-full bg-[#0F1215] border border-white/18 text-xs text-[#D1D5DB] flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    恢复默认
                  </button>
                  <button
                    onClick={handleStartAddModel}
                    style={{ backgroundColor: accent }}
                    className="px-3.5 py-1.5 rounded-full text-black text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增音箱型号
                  </button>
                </div>
              </div>

              {/* Editor Form Drawer when adding/editing a model */}
              {editing && (
                <div
                  style={{ borderColor: `${accent}66` }}
                  className="bg-[#0B0F14] border rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">编辑产品参数与价格体系</span>
                    <button onClick={() => setEditing(null)} className="text-[#9CA3AF] hover:text-white text-xs">
                      取消
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="col-span-2">
                      <label className="block text-[#9CA3AF] mb-1">产品名称</label>
                      <input
                        type="text"
                        value={editing.name}
                        onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">型号 SKU</label>
                      <input
                        type="text"
                        value={editing.sku}
                        onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">形态类型</label>
                      <select
                        value={editing.type}
                        onChange={(e) => setEditing({ ...editing, type: e.target.value as SpeakerType })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2 text-white"
                      >
                        <option value="point">全频/补声点声源</option>
                        <option value="ceiling">同轴吸顶音箱</option>
                        <option value="column">线阵音柱</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">刊例价 (元)</label>
                      <input
                        type="number"
                        value={editing.listPrice}
                        onChange={(e) => setEditing({ ...editing, listPrice: parseInt(e.target.value, 10) || 0 })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">渠道成本价 (元)</label>
                      <input
                        type="number"
                        value={editing.costPrice}
                        onChange={(e) => setEditing({ ...editing, costPrice: parseInt(e.target.value, 10) || 0 })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">额定功率 (W)</label>
                      <input
                        type="number"
                        value={editing.rmsWatts}
                        onChange={(e) => setEditing({ ...editing, rmsWatts: parseInt(e.target.value, 10) || 60 })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">最大声压 (dB)</label>
                      <input
                        type="number"
                        value={editing.maxSPL}
                        onChange={(e) => setEditing({ ...editing, maxSPL: parseInt(e.target.value, 10) || 120 })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">水平覆盖角 (°)</label>
                      <input
                        type="number"
                        value={editing.covH}
                        onChange={(e) => setEditing({ ...editing, covH: parseInt(e.target.value, 10) || 90 })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[#9CA3AF] mb-1">垂直覆盖角 (°)</label>
                      <input
                        type="number"
                        value={editing.covV}
                        onChange={(e) => setEditing({ ...editing, covV: parseInt(e.target.value, 10) || 60 })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 font-mono-num text-white"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[#9CA3AF] mb-1">卖点简述</label>
                      <input
                        type="text"
                        value={editing.desc}
                        onChange={(e) => setEditing({ ...editing, desc: e.target.value })}
                        className="w-full h-8 bg-[#12161E] border border-white/16 rounded-lg px-2.5 text-white"
                      />
                    </div>
                  </div>
                  {/* Real Anechoic Polar Directivity Data Import (CLF / CSV) */}
                  <div className="mt-2 pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5 flex justify-center bg-black/50 rounded-xl p-3 border border-white/10">
                      {editing.polarData ? (
                        <PolarPlotSvg polar={editing.polarData} accentColor={accent} size={142} />
                      ) : (
                        <div className="h-[156px] flex flex-col items-center justify-center text-center text-xs text-[#6B7280] px-2">
                          <span>未导入实测极坐标文件</span>
                          <span className="text-[10px] mt-1">当前使用标准指向角解析估算</span>
                        </div>
                      )}
                    </div>
                    <div className="sm:col-span-7 space-y-2 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-white">
                        <ShieldCheck style={{ color: accent }} className="w-4 h-4" />
                        <span>原厂实测极坐标数据包 (CLF ASCII / H-V 双平面 CSV)</span>
                      </div>
                      <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
                        导入厂家消声室实测或经 EASE GLL Viewer / CLF Viewer 导出的 0°–180° 衰减文本后，物理引擎将直接按实测角度插值，并自动生成文件 SHA-256 指纹供甲方核验。未导入时按标称覆盖角理论估算。
                      </p>
                      {editing.polarData && (
                        <div className="text-[11px] font-mono-num px-2.5 py-2 rounded-lg bg-black/60 border border-white/10 text-[#D1D5DB] space-y-1">
                          <div>
                            已绑定：{editing.polarData.fileName}（{editing.polarData.sourceFormat} ·{' '}
                            {editing.polarData.verticalAngles?.length
                              ? `H:${editing.polarData.angles.length}点 / V:${editing.polarData.verticalAngles.length}点`
                              : `${editing.polarData.angles.length} 采样点`}
                            ）
                          </div>
                          {editing.polarData.sha256 && (
                            <div className="text-[10px] text-[#9CA3AF] truncate">
                              SHA-256：{editing.polarData.sha256}
                            </div>
                          )}
                          <input
                            type="text"
                            placeholder="可选：填写原厂规格书 / 消声室检测报告编号（供甲方溯源）"
                            value={editing.polarData.sourceNote || ''}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                polarData: editing.polarData
                                  ? { ...editing.polarData, sourceNote: e.target.value }
                                  : undefined
                              })
                            }
                            className="w-full h-7 bg-[#12161E] border border-white/15 rounded px-2 text-[11px] font-sans text-white mt-1"
                          />
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <label
                          style={{ borderColor: `${accent}88`, color: accent, backgroundColor: `${accent}14` }}
                          className="px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer flex items-center gap-1.5 hover:brightness-110"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          导入原厂 .csv / .txt 极坐标
                          <input type="file" accept=".csv,.txt,.cf1,.cf2,.clf,.gll" onChange={handlePolarUpload} className="hidden" />
                        </label>
                        <button
                          type="button"
                          onClick={() => downloadPolarTemplateCsv(editing.sku, editing.covH, editing.covV)}
                          className="px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 text-[#D1D5DB] text-xs flex items-center gap-1"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          下载 H/V 模板 (.csv)
                        </button>
                        {editing.polarData && (
                          <button
                            type="button"
                            onClick={() => setEditing({ ...editing, polarData: undefined })}
                            className="px-2.5 py-1.5 rounded-full bg-red-500/12 text-red-400 text-xs"
                          >
                            清除
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      onClick={() => setEditing(null)}
                      className="px-3.5 py-1.5 rounded-full bg-white/10 text-white text-xs"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleSaveModel}
                      style={{ backgroundColor: accent }}
                      className="px-4 py-1.5 rounded-full text-black text-xs font-semibold"
                    >
                      保存至品牌库
                    </button>
                  </div>
                </div>
              )}

              {/* Catalog List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {catalog.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-[#0F1215] border border-white/12 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-white truncate">{m.name}</span>
                        <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[#D1D5DB]">
                          {m.sku}
                        </span>
                        {hasUsableMeasuredPolar(m.polarData) && (
                          <span
                            style={{ color: accent, backgroundColor: `${accent}1c`, borderColor: `${accent}55` }}
                            className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full border font-medium"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            已导入极坐标 ({m.polarData.sourceFormat})
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#9CA3AF]">{m.desc}</div>
                      <div className="flex flex-wrap items-center gap-2 pt-1 font-mono-num text-[11px]">
                        <span style={{ color: accent }}>
                          {m.covH}°×{m.covV}°
                        </span>
                        <span className="text-[#9CA3AF]">{m.rmsWatts}W · Max {m.maxSPL}dB</span>
                        <span className="text-white font-semibold">刊例 {formatCurrency(m.listPrice)}</span>
                        <span className="text-[#6B7280]">成本 {formatCurrency(m.costPrice)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => setEditing({ ...m })}
                        className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/16 text-xs text-white"
                      >
                        编辑
                      </button>
                      <button
                        onClick={() => handleDeleteModel(m.id)}
                        className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400"
                        title="删除型号"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
    </ModalShell>
  );
}
