import { Activity, Scale, Sparkles, Target, Wand2 } from 'lucide-react';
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
  onOpenWizard: () => void;
  onTriggerCeilingAB: () => void;
  onTriggerMainPA: () => void;
  onTriggerDiagnose: () => void;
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
  onOpenWizard,
  onTriggerCeilingAB,
  onTriggerMainPA,
  onTriggerDiagnose
}: AICommandBarProps) {
  const [textVal, setTextVal] = useState('');

  const handleSubmit = () => {
    if (!textVal.trim()) return;
    onExecuteCommand(textVal);
    setTextVal('');
  };

  return (
    <div className="no-print fixed bottom-3.5 left-1/2 -translate-x-1/2 z-30 w-[94vw] max-w-[760px] flex flex-col items-center gap-2 pointer-events-none">
      {/* Ghost Preview A/B Confirmation Bar */}
      {ghostMode && ghostPlans.A && ghostPlans.B && (
        <div
          style={{ borderColor: `${accentColor}77` }}
          className="w-full glass-panel rounded-2xl px-3.5 py-2.5 border pointer-events-auto flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span
              style={{ color: accentColor, backgroundColor: `${accentColor}20`, borderColor: `${accentColor}55` }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-full border"
            >
              幽灵态 A/B 对比
            </span>

            {(['A', 'B'] as const).map((key) => {
              const plan = ghostPlans[key]!;
              const active = activeGhostPlan === key;
              return (
                <button
                  key={key}
                  onClick={() => onSelectGhostPlan(key)}
                  style={
                    active
                      ? { backgroundColor: `${accentColor}22`, borderColor: accentColor, color: accentColor }
                      : undefined
                  }
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
                    active ? '' : 'bg-[#0F1215] border-white/20 text-white hover:bg-[#181C20]'
                  }`}
                >
                  {key === 'A' ? '方案 A 经济型' : '方案 B 高均匀'} ·{' '}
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
              className="px-3 py-1 rounded-full bg-[#0F1215] hover:bg-[#181C20] border border-white/20 text-white text-xs transition"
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

      {/* AI Command Capsule */}
      <div className="w-full glass-panel rounded-2xl p-2 border border-white/15 pointer-events-auto">
        <div className="flex items-center gap-2 px-1.5">
          <div
            style={{ backgroundColor: `${accentColor}20`, borderColor: `${accentColor}55`, color: accentColor }}
            className="w-7 h-7 rounded-full border flex items-center justify-center shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <input
            type="text"
            value={textVal}
            onChange={(e) => setTextVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmit();
            }}
            placeholder="输入需求指令，如：长16米宽10米高4米、吸顶自动布点、降混响、目标88dB、预算5万..."
            className="w-full bg-transparent text-[13px] sm:text-sm text-white placeholder-[#6B7280] focus:outline-none py-1"
          />
          <button
            onClick={handleSubmit}
            className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#E5E7EB] text-black text-xs font-semibold shrink-0 transition"
          >
            执行
          </button>
        </div>

        <div className="flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-white/10 px-1 overflow-x-auto">
          <button
            onClick={onOpenWizard}
            style={{ borderColor: `${accentColor}66`, color: accentColor, backgroundColor: `${accentColor}14` }}
            className="shrink-0 px-3 py-1 rounded-full border text-xs font-medium hover:brightness-110 transition flex items-center gap-1"
          >
            <Wand2 className="w-3 h-3" />
            3分钟出三套方案
          </button>
          <button
            onClick={onTriggerCeilingAB}
            className="shrink-0 px-3 py-1 rounded-full bg-[#0F1215] hover:bg-[#181C20] border border-white/18 text-xs text-white transition flex items-center gap-1"
          >
            <Scale className="w-3 h-3 text-[#9CA3AF]" />
            AI 吸顶 A/B 对比
          </button>
          <button
            onClick={onTriggerMainPA}
            className="shrink-0 px-3 py-1 rounded-full bg-[#0F1215] hover:bg-[#181C20] border border-white/18 text-xs text-white transition flex items-center gap-1"
          >
            <Target className="w-3 h-3 text-[#9CA3AF]" />
            主扩对称+自动对准
          </button>
          <button
            onClick={onTriggerDiagnose}
            className="shrink-0 px-3 py-1 rounded-full bg-[#0F1215] hover:bg-[#181C20] border border-white/18 text-xs text-white transition flex items-center gap-1"
          >
            <Activity className="w-3 h-3 text-[#9CA3AF]" />
            AI 声场诊断
          </button>
        </div>
      </div>
    </div>
  );
}
