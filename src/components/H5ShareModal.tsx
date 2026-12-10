import { Check, Copy, ExternalLink, Link2, Loader2, MessageSquareShare, QrCode, Smartphone, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCurrency, type BomCalculationResult } from '../engine/bomEngine';
import { compactPolarForShare } from '../engine/polarParser';
import { buildShareUrl, createShortShareUrl } from '../engine/shareCodec';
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
import { ModalShell } from './ModalShell';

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
  coherentPhase?: boolean;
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
  coherentPhase = false,
  bom,
  pricing,
  onUpdateSalesCard,
  onOpenStandalonePreview
}: H5ShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrOverflow, setQrOverflow] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<'url' | 'pitch' | null>(null);
  const [createdAt] = useState<string>(() => new Date().toLocaleDateString('zh-CN'));
  const [shortState, setShortState] = useState<{
    key: string;
    url: string;
    isShort: boolean;
  }>({ key: '', url: '', isShort: false });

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
        ...(coherentPhase ? { coherentPhase: true } : {}),
        brand: {
          brandName: brand.brandName,
          brandSub: brand.brandSub,
          accentColor: brand.accentColor,
          salesCard: brand.salesCard
        }
      };
    },
    [projectName, pricing, createdAt, room, materials, freq, targetSPL, speakers, catalog, gbStandardId, usePrecisionISM, coherentPhase, brand]
  );

  const payload: SharePayload = useMemo(() => buildPayload(19), [buildPayload]);
  const payloadKey = useMemo(() => (open ? JSON.stringify(payload) : ''), [open, payload]);
  const fallbackUrl = useMemo(() => (open ? buildShareUrl(payload) : ''), [open, payload]);

  // Auto-generate compact /s/xxxxxxx short link via Cloudflare Pages KV (debounced when editing sales card)
  useEffect(() => {
    if (!open || !payloadKey) return;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      createShortShareUrl(payload, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setShortState({ key: payloadKey, url: res.url, isShort: res.isShort });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setShortState({ key: payloadKey, url: fallbackUrl, isShort: false });
          }
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, payloadKey, payload, fallbackUrl]);

  const shortReady = Boolean(payloadKey && shortState.key === payloadKey);
  const shortLoading = Boolean(open && !shortReady);
  const activeShareUrl = shortReady ? shortState.url : shortState.url || fallbackUrl;
  const activeIsShort = shortReady ? shortState.isShort : shortState.isShort;

  useEffect(() => {
    if (!open || !activeShareUrl) return;
    let cancelled = false;
    const qrOpts = {
      width: 220,
      margin: 2,
      errorCorrectionLevel: (activeIsShort ? 'M' : 'L') as 'M' | 'L',
      color: { dark: '#040608', light: '#FFFFFF' }
    };
    QRCode.toDataURL(activeShareUrl, qrOpts)
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrOverflow(false);
        }
      })
      .catch(() => {
        // Fallback retry with coarser 10-point polar curve only when long hash URL overflows QR
        const tighterUrl = buildShareUrl(buildPayload(10));
        return QRCode.toDataURL(tighterUrl, { ...qrOpts, errorCorrectionLevel: 'L' })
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
  }, [open, activeShareUrl, activeIsShort, buildPayload]);

  const wechatPitch = `${pricing.clientName ? pricing.clientName + '领导' : '您好'}，刚帮您做好了【${projectName}】的 3D 声场仿真与全套配置报价（共 ${speakers.length} 只音箱，全场均匀度 ±${metrics.uniformity.toFixed(1)}dB，语言清晰度 STI ${metrics.sti.toFixed(2)}，总预算 ${formatCurrency(bom.grandTotal)}）。\n\n点开下方短链接，手机即可 360° 旋转查看 3D 声场热力图与详细报价：\n${activeShareUrl}`;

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
    <ModalShell open={open} onClose={onClose} panelClassName="max-w-5xl max-h-[92vh]" backdropClassName="no-print p-2.5 sm:p-4">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/14 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">甲方手机端 H5 短链接汇报</h2>
              <p className="text-xs sm:text-[13px] text-[#9CA3AF] mt-0.5 truncate">
                云端超短链 · 微信点开即看 3D 热力图与报价 · 含专属销售名片
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-white p-2 rounded-xl hover:bg-white/10 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content: Mobile shows Share Link & QR first (order-1), Desktop shows iPhone Frame left + Share right */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Interactive Phone Frame */}
          <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[320px] h-[560px] sm:h-[610px] rounded-[36px] border-[8px] border-[#1F242D] bg-black shadow-2xl overflow-hidden flex flex-col relative">
              <div className="h-5 bg-[#0A0D12] flex items-center justify-center shrink-0">
                <div className="w-20 h-3 bg-black rounded-full" />
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <ClientH5View payload={payload} embedded />
              </div>
            </div>
            <div className="text-xs text-[#9CA3AF] mt-2.5 text-center">真实可交互 3D 预览，可直接拖拽旋转测试甲方视角</div>
          </div>

          {/* QR Code + Short URL + Share Actions + Sales Card Editor */}
          <div className="order-1 lg:order-2 lg:col-span-7 space-y-5">
            {/* QR + Quick Copy Actions */}
            <div className="bg-white/[0.03] border border-white/12 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-5 items-center">
              <div className="bg-white p-3 rounded-xl shrink-0">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="甲方 H5 二维码" className="w-36 h-36 block" />
                ) : qrOverflow ? (
                  <div className="w-36 h-36 flex items-center justify-center text-center px-2 text-black text-xs leading-snug">
                    数据量超出离线二维码容量，请点击右侧复制链接发送
                  </div>
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center text-black text-xs">生成中...</div>
                )}
              </div>

              <div className="flex-1 space-y-3 w-full min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-[15px] font-semibold text-white">
                    <QrCode className="w-4 h-4 text-[#D1D5DB]" />
                    扫码或转发微信即可看 3D 方案
                  </div>
                  {shortLoading ? (
                    <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-white/10 text-[#D1D5DB]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      生成短链...
                    </span>
                  ) : activeIsShort ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-300 border border-emerald-500/30">
                      <Link2 className="w-3 h-3" />
                      云端短链 · 180天有效
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
                      离线直连模式
                    </span>
                  )}
                </div>

                {/* Crisp Short URL Readout Box */}
                <div className="bg-[#090B0E] border border-white/12 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[13px] text-white truncate select-all">
                    {shortLoading && !shortState.url ? '正在生成专属短链接...' : activeShareUrl}
                  </span>
                  <button
                    onClick={() => copyText(activeShareUrl, 'url')}
                    disabled={shortLoading && !shortState.url}
                    className="text-xs font-medium text-[#9CA3AF] hover:text-white shrink-0 transition"
                    title="复制链接"
                  >
                    {copiedKey === 'url' ? '已复制' : '复制'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-0.5">
                  <button
                    onClick={() => copyText(activeShareUrl, 'url')}
                    disabled={shortLoading && !shortState.url}
                    style={{ backgroundColor: accent }}
                    className="px-4 py-2.5 rounded-full text-black text-[13px] font-semibold hover:brightness-110 disabled:opacity-60 flex items-center gap-1.5"
                  >
                    {copiedKey === 'url' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedKey === 'url' ? '已复制短链接' : activeIsShort ? '复制短链接' : '复制 H5 链接'}
                  </button>

                  <button
                    onClick={() => copyText(wechatPitch, 'pitch')}
                    disabled={shortLoading && !shortState.url}
                    className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] disabled:opacity-60 text-black text-[13px] font-semibold flex items-center gap-1.5"
                  >
                    {copiedKey === 'pitch' ? <Check className="w-4 h-4" /> : <MessageSquareShare className="w-4 h-4" />}
                    {copiedKey === 'pitch' ? '已复制微信话术' : '复制微信汇报话术'}
                  </button>

                  <button
                    onClick={() => onOpenStandalonePreview(payload)}
                    className="px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/18 text-white text-[13px] font-medium flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    全屏预览
                  </button>
                </div>
              </div>
            </div>

            {/* Editable Sales Rep Business Card */}
            <div className="bg-white/[0.03] border border-white/12 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-white">底部悬浮销售名片（自动同步）</span>
                <span className="text-xs text-[#6B7280] shrink-0">实时生效</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                <div>
                  <label className="block text-[#9CA3AF] mb-1.5">销售/售前姓名</label>
                  <input
                    type="text"
                    value={brand.salesCard.name}
                    onChange={(e) => onUpdateSalesCard({ name: e.target.value })}
                    className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1.5">职位头衔</label>
                  <input
                    type="text"
                    value={brand.salesCard.title}
                    onChange={(e) => onUpdateSalesCard({ title: e.target.value })}
                    className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1.5">联系电话（一键拨号）</label>
                  <input
                    type="text"
                    value={brand.salesCard.phone}
                    onChange={(e) => onUpdateSalesCard({ phone: e.target.value })}
                    className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-[#9CA3AF] mb-1.5">微信号（一键复制）</label>
                  <input
                    type="text"
                    value={brand.salesCard.wechat}
                    onChange={(e) => onUpdateSalesCard({ wechat: e.target.value })}
                    className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[#9CA3AF] mb-1.5">所属公司 / 集成商名称</label>
                  <input
                    type="text"
                    value={brand.salesCard.company}
                    onChange={(e) => onUpdateSalesCard({ company: e.target.value })}
                    className="w-full h-10 bg-[#090B0E] border border-white/15 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-white/40"
                  />
                </div>
              </div>
            </div>

            {/* Ready-to-send Pitch Preview */}
            <div className="bg-[#0B0E12] border border-white/10 rounded-2xl p-4">
              <div className="text-xs text-[#9CA3AF] mb-2">微信转发话术预览</div>
              <pre className="text-[13px] text-[#D1D5DB] whitespace-pre-wrap break-all font-sans leading-relaxed max-h-32 overflow-y-auto">
                {wechatPitch}
              </pre>
            </div>
          </div>
        </div>
    </ModalShell>
  );
}
