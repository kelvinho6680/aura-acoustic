import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Pause,
  Phone,
  Play,
  Rotate3d,
  ShieldCheck,
  Sparkles,
  Waves
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildClientVerdict, simulateAcousticState } from '../engine/acoustics';
import { calculateBom, formatCurrency } from '../engine/bomEngine';
import { evaluateGbCompliance } from '../engine/gbStandards';
import { AcousticViewport3D } from '../scene/AcousticViewport3D';
import type { CameraViewMode, SharePayload } from '../types/acoustic';

interface ClientH5ViewProps {
  payload: SharePayload;
  embedded?: boolean;
  onExitPreview?: () => void;
}

export function ClientH5View({ payload, embedded = false, onExitPreview }: ClientH5ViewProps) {
  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const vpRef = useRef<AcousticViewport3D | null>(null);

  const [viewMode, setViewMode] = useState<CameraViewMode>('3d');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [waveAnim, setWaveAnim] = useState<boolean>(true);
  const [showBomDetail, setShowBomDetail] = useState<boolean>(true);
  const [showGbTable, setShowGbTable] = useState<boolean>(false);
  const [copiedWx, setCopiedWx] = useState<boolean>(false);

  const accent = payload.brand.accentColor || '#00E599';
  const useISM = payload.usePrecisionISM ?? true;
  const coherentPhase = payload.coherentPhase ?? false;
  const gbStd = payload.gbStandardId ?? 'meeting_1';

  const metrics = useMemo(
    () =>
      simulateAcousticState(
        payload.room,
        payload.materials,
        payload.speakers,
        payload.catalog,
        payload.freq,
        payload.targetSPL,
        useISM,
        coherentPhase
      ),
    [payload, useISM, coherentPhase]
  );

  const verdict = useMemo(
    () => buildClientVerdict(metrics, payload.targetSPL, payload.speakers.length),
    [metrics, payload.targetSPL, payload.speakers.length]
  );

  const compliance = useMemo(
    () =>
      evaluateGbCompliance(
        gbStd,
        payload.room,
        payload.speakers,
        payload.catalog,
        metrics,
        payload.targetSPL,
        useISM,
        payload.materials,
        '1000',
        coherentPhase
      ),
    [gbStd, payload, metrics, useISM, coherentPhase]
  );

  const bom = useMemo(
    () =>
      calculateBom(
        payload.speakers,
        payload.catalog,
        payload.room,
        {
          discountPct: payload.discountPct,
          installFeePct: payload.installFeePct,
          includeMics: payload.includeMics,
          includeInstall: payload.includeInstall,
          clientName: payload.clientName,
          validityDays: 15,
          overrides: payload.overrides ?? {}
        },
        payload.brand.brandName
      ),
    [payload]
  );
  const ratio = payload.discountPct / 100;

  useEffect(() => {
    const el = viewportHostRef.current;
    if (!el) return;
    const vp = new AcousticViewport3D(el, { interactive: false, autoRotate: true });
    vpRef.current = vp;
    return () => {
      vp.dispose();
      vpRef.current = null;
    };
  }, []);

  useEffect(() => {
    vpRef.current?.sync({
      room: payload.room,
      materials: payload.materials,
      speakers: payload.speakers,
      catalog: payload.catalog,
      selectedSpeakerId: null,
      ghostMode: false,
      showCones: true,
      showFurniture: true,
      showContourGrid: true,
      heatOpacity: 0.8,
      freq: payload.freq,
      accentColor: accent,
      brandName: payload.brand.brandName,
      splGrid: metrics.splGrid,
      stiGrid: metrics.stiGrid,
      gridW: metrics.gridW,
      gridH: metrics.gridH,
      diagnostics: [],
      waveAnimEnabled: waveAnim,
      showRayTracing: false,
      waveSpeed: 0.9,
      targetSPL: payload.targetSPL,
      heatmapStyle: 'ease',
      usePrecisionISM: useISM,
      coherentPhase
    });
  }, [payload, metrics, accent, waveAnim, useISM, coherentPhase]);

  const handleSwitchView = (mode: CameraViewMode) => {
    setViewMode(mode);
    vpRef.current?.setCameraView(mode);
    if (mode === '2d') {
      setAutoRotate(false);
      vpRef.current?.setAutoRotate(false);
    }
  };

  const handleToggleRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    vpRef.current?.setAutoRotate(next);
  };

  const handleCopyWechat = async () => {
    try {
      await navigator.clipboard.writeText(payload.brand.salesCard.wechat);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = payload.brand.salesCard.wechat;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedWx(true);
    setTimeout(() => setCopiedWx(false), 2000);
  };

  return (
    <div
      className={
        embedded
          ? 'w-full h-full bg-[#06080B] text-white overflow-y-auto flex flex-col relative'
          : 'min-h-screen w-full bg-[#040608] text-white flex justify-center'
      }
    >
      <div
        className={
          embedded
            ? 'w-full flex flex-col pb-20'
            : 'w-full max-w-[440px] min-h-screen bg-[#07090D] border-x border-white/10 flex flex-col pb-24 relative shadow-2xl'
        }
      >
        {/* Top Branded Mobile Header */}
        <header className="px-4 py-3.5 bg-[#0A0D12] border-b border-white/10 flex items-center justify-between gap-2 sticky top-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <div
              style={{ backgroundColor: `${accent}22`, borderColor: `${accent}66`, color: accent }}
              className="w-8 h-8 rounded-lg border flex items-center justify-center font-mono-num font-bold text-sm shrink-0"
            >
              {payload.brand.brandName.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-wide truncate">{payload.brand.brandName}</span>
                <span
                  style={{ color: accent, backgroundColor: `${accent}1a` }}
                  className="text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0"
                >
                  3D声场提案
                </span>
              </div>
              <div className="text-[11px] text-[#9CA3AF] truncate">
                {payload.clientName ? `致：${payload.clientName}` : payload.projectName}
              </div>
            </div>
          </div>
          {!embedded && onExitPreview && (
            <button
              onClick={onExitPreview}
              className="text-[11px] px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white shrink-0"
            >
              返回工作台
            </button>
          )}
        </header>

        {/* Project Title Hero */}
        <div className="px-4 pt-3.5 pb-2.5">
          <h1 className="text-base font-bold text-white leading-snug">{payload.projectName}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-[#9CA3AF] font-mono-num">
            <span>
              空间 {payload.room.L}×{payload.room.W}×{payload.room.H}m ({Math.round(metrics.V)}m³)
            </span>
            <span>·</span>
            <span>{payload.speakers.length} 只扬声器</span>
            <span>·</span>
            <span>{payload.createdAt}</span>
          </div>
        </div>

        {/* Interactive 3D Acoustic Viewport */}
        <div className="px-4">
          <div className="relative rounded-2xl overflow-hidden border border-white/14 bg-black h-[265px]">
            <div ref={viewportHostRef} className="w-full h-full" />

            {/* Top-left hint badge */}
            <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur border border-white/15 text-[10px] text-[#D1D5DB] flex items-center gap-1 pointer-events-none">
              <Rotate3d className="w-3 h-3" style={{ color: accent }} />
              单指滑动 360° 查看 3D 声场
            </div>

            {/* Bottom-right camera quick controls */}
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1">
              <button
                onClick={() => handleSwitchView('3d')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur border transition ${
                  viewMode === '3d'
                    ? 'bg-white text-black border-white'
                    : 'bg-black/70 text-white border-white/20'
                }`}
              >
                3D
              </button>
              <button
                onClick={() => handleSwitchView('2d')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur border transition ${
                  viewMode === '2d'
                    ? 'bg-white text-black border-white'
                    : 'bg-black/70 text-white border-white/20'
                }`}
              >
                平面
              </button>
              <button
                onClick={() => {
                  const next = !waveAnim;
                  setWaveAnim(next);
                  if (next) vpRef.current?.triggerImpulseBurst();
                }}
                style={waveAnim ? { borderColor: `${accent}88`, color: accent } : undefined}
                className="px-2 py-1 rounded-full text-[11px] font-medium bg-black/70 text-white border border-white/20 backdrop-blur flex items-center gap-1"
                title="切换 3D 声波动态演示"
              >
                <Waves className="w-3 h-3" />
                <span>声波</span>
              </button>
              <button
                onClick={handleToggleRotate}
                className="p-1.5 rounded-full bg-black/70 text-white border border-white/20 backdrop-blur"
                title={autoRotate ? '暂停旋转' : '自动旋转'}
              >
                {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Pro EASE Scientific SPL Legend */}
          <div className="mt-2 flex items-center gap-2 px-1">
            <span className="text-[10px] text-[#9CA3AF] shrink-0">等声压色阶</span>
            <div className="flex-1">
              <div
                className="h-2 rounded-full"
                style={{
                  background:
                    'linear-gradient(90deg, #161e54 0%, #1e4ec4 15%, #0e94b2 30%, #10b47e 48%, #7ec22a 64%, #e4b622 78%, #e26624 90%, #b8222a 100%)'
                }}
              />
              <div className="flex justify-between font-mono-num text-[9px] text-[#9CA3AF] mt-0.5">
                <span>{payload.targetSPL - 10}dB 弱</span>
                <span className="text-white">{payload.targetSPL}dB 目标区</span>
                <span>{payload.targetSPL + 8}dB 强</span>
              </div>
            </div>
          </div>
        </div>

        {/* Client-Friendly Acoustic Verdict Card */}
        <div className="px-4 mt-4">
          <div
            style={{ borderColor: `${accent}44`, backgroundColor: `${accent}0f` }}
            className="rounded-2xl p-3.5 border space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck style={{ color: accent }} className="w-5 h-5" />
                <span className="text-sm font-bold text-white">声学仿真验收结论</span>
              </div>
              <span
                style={{ backgroundColor: accent, color: '#000' }}
                className="font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-full"
              >
                {verdict.grade} 级达标
              </span>
            </div>

            <div className="text-xs font-semibold text-white">{verdict.headline}</div>

            <div className="space-y-1.5 pt-1">
              {verdict.bullets.map((b) => (
                <div key={b.label} className="bg-black/45 rounded-xl px-3 py-2 border border-white/8">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#D1D5DB] flex items-center gap-1.5">
                      <CheckCircle2
                        className="w-3.5 h-3.5"
                        style={{ color: b.status === 'good' ? accent : '#F59E0B' }}
                      />
                      {b.label}
                    </span>
                    <span style={{ color: accent }} className="font-mono-num font-bold">
                      {b.value}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-1">{b.plain}</div>
                </div>
              ))}
            </div>

            {/* Expandable GB/T 28049-2011 Authenticity & Technical Verification */}
            <div className="pt-2 border-t border-white/10">
              <button
                onClick={() => setShowGbTable((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] text-[#D1D5DB] hover:text-white"
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" style={{ color: accent }} />
                  依据 {compliance.standardCode}（{compliance.shortName}）· {compliance.passCount}/{compliance.totalCount} 达标
                </span>
                <span style={{ color: accent }} className="text-[10px]">
                  {showGbTable ? '收起依据' : '查看验真数据'}
                </span>
              </button>

              {showGbTable && (
                <div className="mt-2 space-y-1.5 text-[11px] bg-black/55 rounded-xl p-2.5 border border-white/10">
                  {compliance.checks.map((ck) => (
                    <div key={ck.id} className="flex items-center justify-between gap-2 py-0.5 border-b border-white/6 last:border-0">
                      <span className="text-[#9CA3AF] truncate">{ck.name}</span>
                      <div className="flex items-center gap-2 shrink-0 font-mono-num">
                        <span className="text-white font-semibold">{ck.measured}</span>
                        <span className="text-[#6B7280] text-[10px]">({ck.limit})</span>
                        <span
                          style={{ color: ck.pass ? accent : '#F59E0B' }}
                          className="text-[10px] font-bold"
                        >
                          {ck.pass ? '达标' : '优化'}
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="pt-1.5 text-[10px] text-[#6B7280] font-mono-num flex flex-wrap justify-between gap-1">
                    <span>参数校验码：{compliance.verifyCode}</span>
                    <span>{compliance.allModelsMeasured ? '已导入实测极坐标' : '标称指向性物理估算'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Equipment & Total Quote Card */}
        <div className="px-4 mt-4">
          <div className="rounded-2xl bg-[#0D1015] border border-white/12 overflow-hidden">
            <button
              onClick={() => setShowBomDetail((v) => !v)}
              className="w-full px-3.5 py-3 flex items-center justify-between text-left"
            >
              <div>
                <div className="text-xs text-[#9CA3AF] flex items-center gap-1">
                  <Sparkles className="w-3 h-3" style={{ color: accent }} />
                  全套系统配置与方案总价
                </div>
                <div style={{ color: accent }} className="font-mono-num text-xl font-bold mt-0.5">
                  {formatCurrency(bom.grandTotal)}
                </div>
              </div>
              <div className="flex items-center gap-1 text-xs text-[#9CA3AF]">
                <span>{bom.lines.length} 项清单</span>
                {showBomDetail ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>

            {showBomDetail && (
              <div className="border-t border-white/10 divide-y divide-white/8 px-3.5">
                {bom.lines.map((item) => {
                  const saleUnit =
                    item.category === 'service' ? item.unitListPrice : Math.round(item.unitListPrice * ratio);
                  return (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-white font-medium">{item.name}</div>
                        <div className="text-[10px] text-[#6B7280] mt-0.5 truncate">{item.spec}</div>
                      </div>
                      <div className="text-right shrink-0 font-mono-num">
                        <div className="text-white font-semibold">{formatCurrency(saleUnit * item.qty)}</div>
                        <div className="text-[10px] text-[#9CA3AF]">
                          {item.qty} {item.unit} × {formatCurrency(saleUnit)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Sales Rep Card */}
        <div
          className={
            embedded
              ? 'sticky bottom-0 left-0 right-0 mt-4 bg-[#0B0E14]/95 backdrop-blur border-t border-white/14 px-3.5 py-2.5 flex items-center justify-between gap-2 z-20'
              : 'fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] bg-[#0B0E14]/95 backdrop-blur border-t border-white/14 px-4 py-3 flex items-center justify-between gap-2 z-30'
          }
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={{ backgroundColor: accent }}
              className="w-9 h-9 rounded-full text-black font-bold text-sm flex items-center justify-center shrink-0"
            >
              {payload.brand.salesCard.name.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {payload.brand.salesCard.name}{' '}
                <span className="font-normal text-[#9CA3AF]">{payload.brand.salesCard.title}</span>
              </div>
              <div className="text-[10px] text-[#9CA3AF] truncate">{payload.brand.salesCard.company}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleCopyWechat}
              className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/18 text-white text-[11px] font-medium flex items-center gap-1"
            >
              {copiedWx ? <Check className="w-3 h-3" style={{ color: accent }} /> : <Copy className="w-3 h-3" />}
              {copiedWx ? '已复制' : '微信'}
            </button>
            <a
              href={`tel:${payload.brand.salesCard.phone.replace(/[^0-9+]/g, '')}`}
              style={{ backgroundColor: accent }}
              className="px-3 py-1.5 rounded-full text-black text-[11px] font-bold flex items-center gap-1"
            >
              <Phone className="w-3 h-3" />
              致电沟通
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
