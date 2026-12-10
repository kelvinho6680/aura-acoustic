import { useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  Armchair,
  Building2,
  FileSpreadsheet,
  FlaskConical,
  Radio,
  Smartphone,
  Wand2
} from 'lucide-react';
import { formatCurrency } from '../engine/bomEngine';
import type { BrandConfig, CameraViewMode, FreqBand } from '../types/acoustic';
import { BrandMark } from './BrandMark';

interface TopBarProps {
  brand: BrandConfig;
  projectName: string;
  onProjectNameChange: (name: string) => void;
  viewMode: CameraViewMode;
  onViewModeChange: (mode: CameraViewMode) => void;
  freq: FreqBand;
  onFreqChange: (freq: FreqBand) => void;
  showFurniture: boolean;
  onToggleFurniture: () => void;
  showCones: boolean;
  onToggleCones: () => void;
  showDiagnostics: boolean;
  onToggleDiagnostics: () => void;
  grandTotal: number;
  onOpenWizard: () => void;
  onOpenBom: () => void;
  onOpenH5: () => void;
  onOpenOem: () => void;
  onOpenVerify: () => void;
}

export function TopBar({
  brand,
  projectName,
  onProjectNameChange,
  viewMode,
  onViewModeChange,
  freq,
  onFreqChange,
  showFurniture,
  onToggleFurniture,
  showCones,
  onToggleCones,
  showDiagnostics,
  onToggleDiagnostics,
  grandTotal,
  onOpenWizard,
  onOpenBom,
  onOpenH5,
  onOpenOem,
  onOpenVerify
}: TopBarProps) {
  const accent = brand.accentColor;
  const viewModes: Array<{ id: CameraViewMode; label: string }> = [
    { id: '2d', label: '2D' },
    { id: '3d', label: '3D 视口' },
    { id: 'section', label: '剖面' }
  ];
  const viewTrackRef = useRef<HTMLDivElement | null>(null);
  const viewBtnRefs = useRef<Partial<Record<CameraViewMode, HTMLButtonElement | null>>>({});
  const pillInitializedRef = useRef(false);
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; ready: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    ready: false,
    animate: false
  });

  useLayoutEffect(() => {
    const updatePill = (animate: boolean) => {
      const btn = viewBtnRefs.current[viewMode];
      if (!btn || btn.offsetWidth === 0) return;
      setPillStyle({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true, animate });
      pillInitializedRef.current = true;
    };
    updatePill(pillInitializedRef.current);
    const track = viewTrackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => updatePill(false));
    ro.observe(track);
    return () => ro.disconnect();
  }, [viewMode]);

  return (
    <header className="no-print fixed top-0 left-0 right-0 h-[60px] z-30 glass-panel border-t-0 border-x-0 px-3.5 flex items-center justify-between gap-2.5">
      {/* Left: Brand Identity + Editable Project Name */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onOpenOem}
          title="点击切换品牌白标 / OEM 产品库"
          className="flex items-center gap-2 shrink-0 hover:opacity-90 transition text-left"
        >
          <BrandMark brand={brand} size={34} />
          <div className="leading-tight hidden sm:block">
            <div className="flex items-baseline gap-1.5">
              <span className="font-bold tracking-wider text-[15px] text-white">{brand.brandName}</span>
              <span style={{ color: accent }} className="text-[11px] font-semibold">
                {brand.brandSub}
              </span>
            </div>
          </div>
        </button>

        <div className="h-5 w-px bg-white/15 hidden md:block" />

        <input
          type="text"
          value={projectName}
          onChange={(e) => onProjectNameChange(e.target.value)}
          aria-label="项目名称"
          className="bg-transparent hover:bg-white/5 focus:bg-[#0B0D0F] focus:outline-none border border-transparent focus:border-white/30 rounded-lg px-2 py-1 text-[13px] font-medium text-white w-36 sm:w-44 lg:w-52 truncate transition"
        />
      </div>

      {/* Center: View & Frequency Controls */}
      <div className="hidden xl:flex items-center gap-2">
        <div
          ref={viewTrackRef}
          className="relative flex items-center bg-[#0F1215] p-0.5 rounded-full border border-white/15"
        >
          <span
            aria-hidden="true"
            style={{
              width: pillStyle.width,
              transform: `translate3d(${pillStyle.left}px, 0, 0)`,
              opacity: pillStyle.ready ? 1 : 0,
              transition: pillStyle.animate
                ? 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), width 420ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none'
            }}
            className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full bg-white shadow-[0_1px_8px_rgba(255,255,255,0.22)]"
          />
          {viewModes.map((item) => (
            <button
              key={item.id}
              ref={(el) => {
                viewBtnRefs.current[item.id] = el;
              }}
              onClick={() => onViewModeChange(item.id)}
              className={`relative z-10 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer ${
                viewMode === item.id ? 'text-black font-semibold' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center bg-[#0F1215] p-0.5 rounded-full border border-white/15">
          {(
            [
              { id: '250', label: '250Hz' },
              { id: '1000', label: '1kHz' },
              { id: '4000', label: '4kHz' },
              { id: 'A', label: 'A计权' }
            ] as Array<{ id: FreqBand; label: string }>
          ).map((item) => {
            const active = freq === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onFreqChange(item.id)}
                style={
                  active
                    ? { backgroundColor: `${accent}24`, color: accent, borderColor: `${accent}99` }
                    : undefined
                }
                className={`px-2.5 py-1 rounded-full font-mono-num text-xs border transition ${
                  active ? '' : 'border-transparent text-[#9CA3AF] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 ml-1">
          <button
            onClick={onToggleFurniture}
            title="切换座椅/家具"
            style={showFurniture ? { borderColor: `${accent}88`, color: accent, backgroundColor: `${accent}18` } : undefined}
            className={`p-1.5 rounded-full border transition ${
              showFurniture ? '' : 'border-white/15 bg-[#0F1215] text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Armchair className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleCones}
            title="切换声场指向锥"
            style={showCones ? { borderColor: `${accent}88`, color: accent, backgroundColor: `${accent}18` } : undefined}
            className={`p-1.5 rounded-full border transition ${
              showCones ? '' : 'border-white/15 bg-[#0F1215] text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleDiagnostics}
            title="声场诊断气泡"
            style={showDiagnostics ? { borderColor: `${accent}88`, color: accent, backgroundColor: `${accent}18` } : undefined}
            className={`p-1.5 rounded-full border transition ${
              showDiagnostics ? '' : 'border-white/15 bg-[#0F1215] text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: 4 Core Sales-Closing Triggers */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenWizard}
          style={{ backgroundColor: accent }}
          className="px-3.5 py-1.5 rounded-full text-black font-semibold text-xs sm:text-[13px] hover:brightness-110 transition flex items-center gap-1.5 shadow-sm"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>3分钟向导</span>
        </button>

        <button
          onClick={onOpenBom}
          className="px-3 py-1.5 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/20 text-white text-xs sm:text-[13px] font-medium transition flex items-center gap-1.5"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-white/80" />
          <span className="hidden md:inline">配单/PDF</span>
          <span style={{ color: accent }} className="font-mono-num text-xs font-semibold">
            {grandTotal > 0 ? formatCurrency(grandTotal) : '¥0'}
          </span>
        </button>

        <button
          onClick={onOpenH5}
          className="px-3 py-1.5 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs sm:text-[13px] font-semibold transition flex items-center gap-1.5"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">手机H5</span>
        </button>

        <button
          onClick={onOpenVerify}
          title="物理内核自检、白盒单点手算与实测/EASE对标"
          style={{ borderColor: `${accent}55`, color: accent, backgroundColor: `${accent}14` }}
          className="px-2.5 py-1.5 rounded-full border text-xs font-medium hover:brightness-110 transition flex items-center gap-1.5"
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">物理验算</span>
        </button>

        <button
          onClick={onOpenOem}
          title="厂家白标 OEM 与产品库管理"
          className="px-2.5 py-1.5 rounded-full bg-[#0F1215] hover:bg-[#191E24] border border-white/18 text-[#D1D5DB] hover:text-white text-xs font-medium transition flex items-center gap-1.5"
        >
          <Building2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">白标OEM</span>
        </button>
      </div>
    </header>
  );
}
