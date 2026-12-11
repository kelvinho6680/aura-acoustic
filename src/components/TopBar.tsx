import { useLayoutEffect, useRef, useState } from 'react';
import { Building2, FileSpreadsheet, Home, Share2, Wand2 } from 'lucide-react';
import { formatCurrency } from '../engine/bomEngine';
import type { AppDomain, BrandConfig, CameraViewMode } from '../types/acoustic';
import { BrandMark } from './BrandMark';

interface TopBarProps {
  brand: BrandConfig;
  domain: AppDomain;
  onDomainChange: (domain: AppDomain) => void;
  projectName: string;
  onProjectNameChange: (name: string) => void;
  viewMode: CameraViewMode;
  onViewModeChange: (mode: CameraViewMode) => void;
  grandTotal: number;
  onOpenWizard: () => void;
  onOpenBom: () => void;
  onOpenH5: () => void;
  onOpenOem: () => void;
}

export function TopBar({
  brand,
  domain,
  onDomainChange,
  projectName,
  onProjectNameChange,
  viewMode,
  onViewModeChange,
  grandTotal,
  onOpenWizard,
  onOpenBom,
  onOpenH5,
  onOpenOem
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
    <header className="no-print fixed top-0 left-0 right-0 h-[56px] sm:h-[60px] z-30 glass-panel border-t-0 border-x-0 px-3 sm:px-4 flex items-center justify-between gap-2">
      {/* Left: Brand Identity (click to manage OEM/Brand) + Project Name */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0 md:shrink">
        <button
          onClick={onOpenOem}
          title="点击切换品牌白标 / OEM 产品库"
          className="flex items-center gap-2.5 shrink-0 hover:opacity-90 transition text-left group"
        >
          <BrandMark brand={brand} size={32} />
          <div className="leading-tight hidden sm:block">
            <div className="flex items-baseline gap-1.5">
              <span className="font-semibold tracking-wide text-[15px] text-white">{brand.brandName}</span>
              <span style={{ color: accent }} className="text-[11px] font-medium opacity-90 group-hover:opacity-100 transition">
                {brand.brandSub}
              </span>
            </div>
          </div>
        </button>

        <div className="h-4 w-px bg-white/12 hidden sm:block" />

        {/* Dual-Entry Mode Toggle: Personal/Office vs Commercial */}
        <div className="flex items-center bg-[#0D1014] p-0.5 rounded-full border border-white/12 shrink-0">
          {(
            [
              { id: 'personal' as const, label: '个人/办公', icon: Home },
              { id: 'commercial' as const, label: '商业工程', icon: Building2 }
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = domain === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onDomainChange(item.id)}
                style={active ? { backgroundColor: `${accent}24`, color: accent } : undefined}
                className={`px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                  active ? 'shadow-sm' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={projectName}
          onChange={(e) => onProjectNameChange(e.target.value)}
          aria-label="项目名称"
          className="hidden xl:block bg-transparent hover:bg-white/5 focus:bg-[#0B0D0F] focus:outline-none border border-transparent focus:border-white/25 rounded-lg px-2 py-1 text-[13px] font-medium text-[#E5E7EB] focus:text-white w-44 truncate transition"
        />
      </div>

      {/* Center: Clean 3-Way Camera View Switcher ONLY (Freq & Layers moved to Bottom-Left Dock) */}
      <div className="hidden lg:flex items-center">
        <div
          ref={viewTrackRef}
          className="relative flex items-center bg-[#0D1014] p-0.5 rounded-full border border-white/12"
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
            className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full bg-white shadow-[0_1px_6px_rgba(255,255,255,0.18)]"
          />
          {viewModes.map((item) => (
            <button
              key={item.id}
              ref={(el) => {
                viewBtnRefs.current[item.id] = el;
              }}
              onClick={() => onViewModeChange(item.id)}
              className={`relative z-10 px-3.5 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer ${
                viewMode === item.id ? 'text-black font-semibold' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Right: Strictly 3 Non-Duplicate Core Closing Actions (ONLY primary wizard uses brand accent) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          onClick={onOpenWizard}
          style={{ backgroundColor: accent }}
          className="h-8 sm:h-9 px-3 sm:px-4 rounded-full text-black font-semibold text-xs sm:text-[13px] hover:brightness-110 transition flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
        >
          <Wand2 className="w-3.5 h-3.5 shrink-0" />
          <span>AI 选方案</span>
        </button>

        <button
          onClick={onOpenBom}
          className="h-8 sm:h-9 px-3 sm:px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/14 text-white text-xs sm:text-[13px] font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
          <span className="hidden md:inline text-[#D1D5DB]">报价</span>
          <span className="font-mono-num text-xs font-semibold text-white">
            {grandTotal > 0 ? formatCurrency(grandTotal) : '¥0'}
          </span>
        </button>

        <button
          onClick={onOpenH5}
          title="生成甲方手机端 H5 短链接"
          className="h-8 px-2.5 sm:h-9 sm:px-3.5 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs sm:text-[13px] font-semibold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">分享</span>
          <span className="hidden sm:inline">分享给客户</span>
        </button>
      </div>
    </header>
  );
}
