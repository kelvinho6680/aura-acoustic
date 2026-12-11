import { ArrowRight, Building2, Check, Home, Sparkles, Wand2, X } from 'lucide-react';
import { ModalShell } from './ModalShell';
import type { AppDomain, BrandConfig } from '../types/acoustic';

interface EntryPortalModalProps {
  open: boolean;
  currentDomain: AppDomain;
  brand: BrandConfig;
  onClose: () => void;
  onChooseDomain: (domain: AppDomain, action: 'floorplan' | 'wizard' | 'workbench') => void;
}

const ENTRY_CARDS: Array<{
  domain: AppDomain;
  title: string;
  subtitle: string;
  badge: string;
  icon: typeof Home;
  scenes: string[];
  highlights: string[];
  ctaText: string;
}> = [
  {
    domain: 'personal',
    title: '个人 / 办公室',
    subtitle: '极简消费级界面 · 上传户型/平面图识别生成 3D · 直观查看声音传播、反射与最舒服听音位',
    badge: '零术语 · 极简直观',
    icon: Home,
    scenes: ['上传平面图识别', '客厅影音', '独立影音室', '书房监听', '小型会议室', '开放办公区'],
    highlights: [
      '上传户型/办公平面图，自动切分多个房间生成 3D 与各空间专属方案',
      '零专业术语：只看听感舒适度热力图、声波传播动画、墙面反射与最佳坐姿位',
      '轻量民用/办公设备清单（合并功放 / 5.1 影院功放 / 低音炮）'
    ],
    ctaText: '上传户型 / 平面图生成 3D'
  },
  {
    domain: 'commercial',
    title: '商业 / 工程项目',
    subtitle: '政企报告厅 · 高管会议室 · 学校教室 · 影院 · 演艺剧院 · 酒店宴会厅',
    badge: '专业工程 · 国标验收',
    icon: Building2,
    scenes: ['报告厅', '高管会议室', '标准教室', '影院放映厅', '演艺剧院', '宴会厅'],
    highlights: [
      '按用途、安装偏好与预算一键生成经济 / 标准 / 旗舰三档方案',
      '支持阶梯看台、结构柱声影、7 频带 STI 与 GB/T 28049 核验',
      '自动匹配工程功放、DSP 矩阵、话筒与可导出 PDF / H5 报价'
    ],
    ctaText: 'AI 需求生成工程方案'
  }
];

export function EntryPortalModal({
  open,
  currentDomain,
  brand,
  onClose,
  onChooseDomain
}: EntryPortalModalProps) {
  const accent = brand.accentColor;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      panelClassName="max-w-4xl max-h-[92vh]"
      backdropClassName="no-print p-3 sm:p-5"
    >
      {/* Header */}
      <div className="px-6 py-5 border-b border-white/10 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-medium text-[#D1D5DB] mb-2">
            <Sparkles style={{ color: accent }} className="w-3.5 h-3.5" />
            <span>{brand.brandName} AI 智能音响选型与 3D 声场仿真</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            请选择你的使用场景入口
          </h2>
          <p className="text-[13px] text-[#9CA3AF] mt-1">
            无需懂声学参数，点选需求选项即可由 AI 自动生成多套音响方案并实时 3D 预览效果
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="直接进入 3D 工作台"
          className="text-[#9CA3AF] hover:text-white p-2 rounded-xl hover:bg-white/10 transition shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Dual Entry Cards */}
      <div className="p-5 sm:p-6 overflow-y-auto flex-1">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ENTRY_CARDS.map((card) => {
            const Icon = card.icon;
            const isActive = currentDomain === card.domain;
            return (
              <div
                key={card.domain}
                style={
                  isActive
                    ? {
                        borderColor: `${accent}66`,
                        background: `linear-gradient(160deg, ${accent}14 0%, rgba(15,18,22,0.92) 55%)`
                      }
                    : undefined
                }
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 transition ${
                  isActive
                    ? 'shadow-[0_0_28px_rgba(0,229,153,0.10)]'
                    : 'bg-white/[0.03] border-white/12 hover:border-white/25'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        style={{
                          backgroundColor: `${accent}1a`,
                          borderColor: `${accent}4a`,
                          color: accent
                        }}
                        className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0"
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-white leading-tight">{card.title}</h3>
                        <span className="inline-block mt-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/[0.07] text-[#D1D5DB]">
                          {card.badge}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[13px] text-[#9CA3AF] leading-relaxed">{card.subtitle}</p>

                  {/* Scene chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {card.scenes.map((sc) => (
                      <span
                        key={sc}
                        className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-[11px] text-[#E5E7EB]"
                      >
                        {sc}
                      </span>
                    ))}
                  </div>

                  {/* Highlights */}
                  <ul className="space-y-2 pt-1">
                    {card.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2 text-xs text-[#D1D5DB] leading-relaxed">
                        <Check style={{ color: accent }} className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Actions */}
                <div className="space-y-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onChooseDomain(card.domain, card.domain === 'personal' ? 'floorplan' : 'wizard')}
                    style={{ backgroundColor: accent }}
                    className="w-full py-2.5 px-4 rounded-xl text-black font-semibold text-[13px] hover:brightness-110 transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>{card.ctaText}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChooseDomain(card.domain, 'workbench')}
                    className="w-full py-2 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/12 text-[#E5E7EB] text-xs font-medium transition cursor-pointer"
                  >
                    {card.domain === 'personal' ? '直接体验极简 3D 空间' : '直接进入商业工程 3D 工作台'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="px-6 py-3.5 border-t border-white/10 bg-[#07090C] flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF]">
        <span>随时可在顶部导航栏一键切换「个人/办公」与「商业工程」模式</span>
        <button
          type="button"
          onClick={onClose}
          className="text-[#D1D5DB] hover:text-white underline underline-offset-4 cursor-pointer"
        >
          暂不配置，直接浏览 3D 视口
        </button>
      </div>
    </ModalShell>
  );
}
