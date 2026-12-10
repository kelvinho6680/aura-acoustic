import { Scale, Sparkles, Target } from 'lucide-react';
import { useState } from 'react';
import { formatCurrency } from '../engine/bomEngine';
import type { GhostPlan } from '../types/acoustic';

interface AICommandBarProps {
  accentColor: string;
  ghostMode: boolean;
  ghostPlans: { A: GhostPlan | null; B: GhostPlan | null };
  activeGhostPlan: 'A' | 'B';
  onSelectGhostPlan: (plan: 'A' | 'B') => void;
  onApplyGhostPlan: () => void;
  onCancelGhost: () => void;
  onExecuteCommand: (cmd: string) => void;
  onTriggerCeilingAB: () => void;
  onTriggerMainPA: () => void;
}

export function AICommandBar({
  accentColor,
  ghostMode,
  ghostPlans,
  activeGhostPlan,
  onSelectGhostPlan,
  onApplyGhostPlan,
  onCancelGhost,
  onExecuteCommand,
  onTriggerCeilingAB,
  onTriggerMainPA
}: AICommandBarProps) {
  const [textVal, setTextVal] = useState('');

  const handleSubmit = () => {
    if (!textVal.trim()) return;
    onExecuteCommand(textVal);
    setTextVal('');
  };

  return (
    <div className="no-print fixed bottom-2.5 sm:bottom-3.5 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-16px)] sm:w-[92vw] max-w-[600px] flex flex-col items-center gap-2 pointer-events-none">
      {/* Ghost Preview A/B Confirmation Bar */}
      {ghostMode && ghostPlans.A && ghostPlans.B && (
        <div className="w-full glass-panel rounded-2xl px-3.5 py-2.5 border border-white/20 pointer-events-auto flex flex-wrap items-center justify-between gap-2 shadow-2xl">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/10 text-white border border-white/15">
              A/B 对比
            </span>

            {(['A', 'B'] as const).map((key) => {
              const plan = ghostPlans[key]!;
              const active = activeGhostPlan === key;
              return (
                <button
                  key={key}
                  onClick={() => onSelectGhostPlan(key)}
                  className={`px-2.5 sm:px-3 py-1 rounded-full text-xs font-medium border transition ${
                    active
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-[#0F1215] border-white/15 text-[#D1D5DB] hover:text-white'
                  }`}
                >
                  方案 {key} ·{' '}
                  <span className="font-mono-num">
                    {plan.count}只 · ±{plan.uniformity.toFixed(1)}dB · {formatCurrency(plan.estimatedTotal)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onCancelGhost}
              className="px-3 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[#D1D5DB] hover:text-white text-xs transition"
            >
              取消
            </button>
            <button
              onClick={onApplyGhostPlan}
              style={{ backgroundColor: accentColor }}
              className="px-3.5 py-1 rounded-full text-black font-semibold text-xs hover:brightness-110 transition"
            >
              应用方案 {activeGhostPlan}
            </button>
          </div>
        </div>
      )}

      {/* Compact AI Command Capsule (strictly non-duplicate quick layout actions) */}
      <div className="w-full glass-panel rounded-2xl p-1.5 sm:p-2 border border-white/12 pointer-events-auto shadow-2xl">
        <div className="flex items-center gap-2 px-1.5">
          <div className="w-7 h-7 rounded-full bg-white/[0.07] border border-white/12 text-[#D1D5DB] flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <input
            type="text"
            value={textVal}
            onChange={(e) => setTextVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmit();
            }}
            placeholder="输入需求指令：如 16×10m、吸顶布点、降混响、目标88dB..."
            className="w-full min-w-0 bg-transparent text-xs sm:text-[13px] text-white placeholder-[#6B7280] focus:outline-none py-1"
          />
          <button
            onClick={handleSubmit}
            className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs font-semibold shrink-0 transition"
          >
            执行
          </button>
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-white/8 px-1 overflow-x-auto">
          <button
            onClick={onTriggerCeilingAB}
            className="shrink-0 px-3 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/12 text-xs text-[#D1D5DB] hover:text-white transition flex items-center gap-1.5"
          >
            <Scale className="w-3 h-3 text-[#9CA3AF]" />
            吸顶 A/B 对比
          </button>
          <button
            onClick={onTriggerMainPA}
            className="shrink-0 px-3 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/12 text-xs text-[#D1D5DB] hover:text-white transition flex items-center gap-1.5"
          >
            <Target className="w-3 h-3 text-[#9CA3AF]" />
            主扩对称 + 自动对准
          </button>
        </div>
      </div>
    </div>
  );
}
