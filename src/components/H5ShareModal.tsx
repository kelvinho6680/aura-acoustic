import { Check, Copy, ExternalLink, MessageSquareShare, QrCode, Smartphone, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCurrency, type BomCalculationResult } from '../engine/bomEngine';
import { compactPolarForShare } from '../engine/polarParser';
import { buildShareUrl } from '../engine/shareCodec';
import type {
  AcousticMetrics,
  BomPricingConfig,
  BrandConfig,
  FreqBand,
  GbStandardId,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SalesCard,
  SharePayload,
  SpeakerModel
} from '../types/acoustic';
import { ClientH5View } from './ClientH5View';

interface H5ShareModalProps {
  open: boolean;
  onClose: () => void;
  brand: BrandConfig;
  projectName: string;
  room: RoomConfig;
  materials: MaterialSelection;
  freq: FreqBand;
  targetSPL: number;
  speakers: PlacedSpeaker[];
  catalog: SpeakerModel[];
  metrics: AcousticMetrics;
  gbStandardId: GbStandardId;
  usePrecisionISM: boolean;
  bom: BomCalculationResult;
  pricing: BomPricingConfig;
  onUpdateSalesCard: (patch: Partial<SalesCard>) => void;
  onOpenStandalonePreview: (payload: SharePayload) => void;
}

export function H5ShareModal({
  open,
  onClose,
  brand,
  projectName,
  room,
  materials,
  freq,
  targetSPL,
  speakers,
  catalog,
  metrics,
  gbStandardId,
  usePrecisionISM,
  bom,
  pricing,
  onUpdateSalesCard,
  onOpenStandalonePreview
}: H5ShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrOverflow, setQrOverflow] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<'url' | 'pitch' | null>(null);
  const [createdAt] = useState<string>(() => new Date().toLocaleDateString('zh-CN'));

  const accent = brand.accentColor;

  const buildPayload = useCallback(
    (polarMaxPoints: number): SharePayload => {
      const usedIds = new Set(speakers.map((s) => s.modelId));
      // Keep actual imported H/V polar curves (compacted) so H5 simulation metrics & verifyCode match workbench & PDF
      const compactForShare = (m: SpeakerModel): SpeakerModel => ({
        ...m,
        desc: '',
        polarData: m.polarData ? compactPolarForShare(m.polarData, polarMaxPoints) : undefined
      });
      const compactCatalog = catalog.filter((m) => usedIds.has(m.id)).map(compactForShare);
      const hasOverrides = Object.keys(pricing.overrides || {}).length > 0;
      return {
        v: 1,
        projectName,
        clientName: pricing.clientName,
        createdAt,
        room,
        materials,
        freq,
        targetSPL,
        speakers,
        catalog: compactCatalog.length > 0 ? compactCatalog : catalog.slice(0, 1).map(compactForShare),
        discountPct: pricing.discountPct,
        includeMics: pricing.includeMics,
        includeInstall: pricing.includeInstall,
        installFeePct: pricing.installFeePct,
        ...(hasOverrides ? { overrides: pricing.overrides } : {}),
        gbStandardId,
        usePrecisionISM,
        brand: {
          brandName: brand.brandName,
          brandSub: brand.brandSub,
          accentColor: brand.accentColor,
          salesCard: brand.salesCard
        }
      };
    },
    [projectName, pricing, createdAt, room, materials, freq, targetSPL, speakers, catalog, gbStandardId, usePrecisionISM, brand]
  );

  const payload: SharePayload = useMemo(() => buildPayload(19), [buildPayload]);

  const shareUrl = useMemo(() => (open ? buildShareUrl(payload) : ''), [open, payload]);

  useEffect(() => {
    if (!open || !shareUrl) return;
    let cancelled = false;
    const qrOpts = {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'L' as const,
      color: { dark: '#040608', light: '#FFFFFF' }
    };
    QRCode.toDataURL(shareUrl, qrOpts)
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrOverflow(false);
        }
      })
      .catch(() => {
        // Retry QR with coarser 10-point measured polar curves before reporting QR capacity overflow
        const tighterUrl = buildShareUrl(buildPayload(10));
        return QRCode.toDataURL(tighterUrl, qrOpts)
          .then((url) => {
            if (!cancelled) {
              setQrDataUrl(url);
              setQrOverflow(false);
            }
          })
          .catch(() => {
            if (!cancelled) {
              setQrDataUrl('');
              setQrOverflow(true);
            }
          });
      });
    return () => {
      cancelled = true;
    };
  }, [open, shareUrl, buildPayload]);

  if (!open) return null;

  const wechatPitch = `${pricing.clientName ? pricing.clientName + '领导' : '您好'}，刚帮您做好了【${projectName}】的 3D 声场仿真与全套配置报价（共 ${speakers.length} 只音箱，全场均匀度 ±${metrics.uniformity.toFixed(1)}dB，语言清晰度 STI ${metrics.sti.toFixed(2)}，总预算 ${formatCurrency(bom.grandTotal)}）。\n\n点开下方链接，手机即可 360° 旋转查看 3D 声场热力图与详细报价：\n${shareUrl}`;

  const copyText = async (val: string, key: 'url' | 'pitch') => {
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="glass-panel rounded-2xl w-full max-w-5xl border border-white/15 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/12 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              style={{ backgroundColor: `${accent}20`, color: accent, borderColor: `${accent}55` }}
              className="w-8 h-8 rounded-xl border flex items-center justify-center"
            >
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">甲方手机端 H5 沉浸式汇报链接</h2>
              <p className="text-xs text-[#9CA3AF]">零登录点开即看 · 支持手机单指旋转 3D 热力图 + 白话验收结论 + 您的专属名片</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-white p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content: Left Mobile Phone Frame + Right QR & Sales Card */}
        <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Real Live Interactive iPhone Frame */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-[320px] h-[610px] rounded-[36px] border-[8px] border-[#1F242D] bg-black shadow-2xl overflow-hidden flex flex-col relative">
              <div className="h-5 bg-[#0A0D12] flex items-center justify-center shrink-0">
                <div className="w-20 h-3 bg-black rounded-full" />
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <ClientH5View payload={payload} embedded />
              </div>
            </div>
            <div className="text-[11px] text-[#9CA3AF] mt-2">左侧为真实可交互 3D 预览，可直接拖拽旋转测试甲方视角</div>
          </div>

          {/* Right: QR Code + Share Actions + Sales Card Editor */}
          <div className="lg:col-span-7 space-y-4">
            {/* QR + Quick Copy Actions */}
            <div className="bg-[#0F1215] border border-white/12 rounded-2xl p-4 flex flex-col sm:flex-row gap-4 items-center">
              <div className="bg-white p-2.5 rounded-xl shrink-0">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="甲方 H5 二维码" className="w-36 h-36 block" />
                ) : qrOverflow ? (
                  <div className="w-36 h-36 flex items-center justify-center text-center px-2 text-black text-[11px] leading-snug">
                    实测极坐标数据量超出二维码容量，请点击右侧「复制 H5 链接」发送
                  </div>
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center text-black text-xs">生成中...</div>
                )}
              </div>

              <div className="flex-1 space-y-2.5 w-full min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <QrCode className="w-4 h-4" style={{ color: accent }} />
                  扫码或转发微信即可看 3D 方案
                </div>
                <p className="text-xs text-[#9CA3AF] leading-relaxed">
                  所有 3D 房间模型、音箱点位、品牌与报价已压缩编码进独立链接，无需账号登录，甲方在微信里点开就能看。
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => copyText(shareUrl, 'url')}
                    style={{ backgroundColor: accent }}
                    className="px-3.5 py-2 rounded-full text-black text-xs font-semibold hover:brightness-110 flex items-center gap-1.5"
                  >
                    {copiedKey === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'url' ? '已复制 H5 链接' : '复制 H5 链接'}
                  </button>

                  <button
                    onClick={() => copyText(wechatPitch, 'pitch')}
                    className="px-3.5 py-2 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs font-semibold flex items-center gap-1.5"
                  >
                    {copiedKey === 'pitch' ? <Check className="w-3.5 h-3.5" /> : <MessageSquareShare className="w-3.5 h-3.5" />}
                    {copiedKey === 'pitch' ? '已复制微信话术' : '复制微信汇报话术'}
                  </button>

                  <button
                    onClick={() => onOpenStandalonePreview(payload)}
                    className="px-3.5 py-2 rounded-full bg-[#161B22] hover:bg-[#1F2630] border border-white/20 text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    全屏模拟甲方打开
                  </button>
                </div>
              </div>
            </div>

            {/* Editable Sales Rep Business Card */}
            <div className="bg-[#0F1215] border border-white/12 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">底部悬浮销售名片（自动同步至 H5 与 PDF）</span>
                <span className="text-[11px] text-[#6B7280]">实时生效</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[#9CA3AF] mb-1">销售/售前姓名</label>
                  <input
                    type="text"
                    value={brand.salesCard.name}
                    onChange={(e) => onUpdateSalesCard({ name: e.target.value })}
                    className="w-full h-9 bg-[#090B0E] border border-white/15 rounded-xl px-3 text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">职位头衔</label>
                  <input
                    type="text"
                    value={brand.salesCard.title}
                    onChange={(e) => onUpdateSalesCard({ title: e.target.value })}
                    className="w-full h-9 bg-[#090B0E] border border-white/15 rounded-xl px-3 text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">联系电话（甲方点击一键拨号）</label>
                  <input
                    type="text"
                    value={brand.salesCard.phone}
                    onChange={(e) => onUpdateSalesCard({ phone: e.target.value })}
                    className="w-full h-9 bg-[#090B0E] border border-white/15 rounded-xl px-3 font-mono-num text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1">微信号（甲方点击一键复制）</label>
                  <input
                    type="text"
                    value={brand.salesCard.wechat}
                    onChange={(e) => onUpdateSalesCard({ wechat: e.target.value })}
                    className="w-full h-9 bg-[#090B0E] border border-white/15 rounded-xl px-3 font-mono-num text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[#9CA3AF] mb-1">所属公司 / 集成商名称</label>
                  <input
                    type="text"
                    value={brand.salesCard.company}
                    onChange={(e) => onUpdateSalesCard({ company: e.target.value })}
                    className="w-full h-9 bg-[#090B0E] border border-white/15 rounded-xl px-3 text-white focus:outline-none focus:border-white/40"
                  />
                </div>
              </div>
            </div>

            {/* Ready-to-send Pitch Preview */}
            <div className="bg-[#0B0E12] border border-white/10 rounded-xl p-3.5">
              <div className="text-[11px] text-[#9CA3AF] mb-1.5">微信转发话术预览</div>
              <pre className="text-xs text-[#D1D5DB] whitespace-pre-wrap font-sans leading-relaxed max-h-24 overflow-y-auto">
                {wechatPitch}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
