import { useRef, useState } from 'react';

interface InlineNumberInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  maxDecimals?: number;
  unit?: string;
  accent?: string;
  displayScale?: number;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
  onChange: (nextValue: number) => void;
}

function formatDisplay(val: number, minDecimals: number, maxDecimals: number): string {
  const safeMax = Math.max(minDecimals, maxDecimals);
  const fixed = val.toFixed(safeMax);
  if (safeMax <= minDecimals) return fixed;
  const [intPart, fracPart = ''] = fixed.split('.');
  let trimmed = fracPart.replace(/0+$/, '');
  while (trimmed.length < minDecimals) trimmed += '0';
  return trimmed.length > 0 ? `${intPart}.${trimmed}` : intPart;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function InlineNumberInput({
  value,
  min,
  max,
  step = 0.1,
  decimals = 1,
  maxDecimals,
  unit,
  accent = '#00E599',
  displayScale = 1,
  className = '',
  inputClassName = '',
  ariaLabel,
  onChange
}: InlineNumberInputProps) {
  const effectiveMaxDecimals = maxDecimals ?? Math.max(decimals, displayScale === 1 ? 2 : decimals);
  const displayVal = value * displayScale;
  const displayMin = min * displayScale;
  const displayMax = max * displayScale;
  const displayStep = step * displayScale;
  const formatted = formatDisplay(displayVal, decimals, effectiveMaxDecimals);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(formatted);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const selectOnMouseUpRef = useRef(false);
  const skipNextBlurRef = useRef(false);

  const commitValue = (raw: string) => {
    const cleaned = raw.trim().replace(/,/g, '.');
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || cleaned === '') {
      setDraft(formatted);
      return;
    }
    const clampedDisplay = Math.min(displayMax, Math.max(displayMin, parsed));
    const roundedDisplay = roundTo(clampedDisplay, effectiveMaxDecimals);
    const nextRaw = roundTo(roundedDisplay / displayScale, effectiveMaxDecimals + (displayScale > 1 ? 2 : 0));
    const clampedRaw = Math.min(max, Math.max(min, nextRaw));
    setDraft(formatDisplay(clampedRaw * displayScale, decimals, effectiveMaxDecimals));
    if (Math.abs(clampedRaw - value) > 1e-9) {
      onChange(clampedRaw);
    }
  };

  const nudge = (deltaDisplay: number) => {
    const base = editing && Number.isFinite(Number(draft)) ? Number(draft) : displayVal;
    const nextDisplay = Math.min(displayMax, Math.max(displayMin, roundTo(base + deltaDisplay, effectiveMaxDecimals)));
    const nextRaw = Math.min(max, Math.max(min, roundTo(nextDisplay / displayScale, effectiveMaxDecimals + (displayScale > 1 ? 2 : 0))));
    const nextStr = formatDisplay(nextRaw * displayScale, decimals, effectiveMaxDecimals);
    setDraft(nextStr);
    onChange(nextRaw);
  };

  const shownText = editing ? draft : formatted;
  const widthCh = Math.max(shownText.length, 2) + 0.5;

  return (
    <span
      onClick={() => inputRef.current?.focus()}
      style={
        editing
          ? {
              borderColor: accent,
              boxShadow: `0 0 0 1px ${accent}45`
            }
          : undefined
      }
      title="点击直接输入精确数值（回车确认，↑↓ 微调）"
      className={`inline-flex items-baseline justify-end gap-0.5 px-1 -mr-1 rounded-md border transition-colors cursor-text select-none ${
        editing
          ? 'bg-[#0B0E12]'
          : 'border-transparent group-hover:bg-white/[0.07] group-hover:border-white/20 hover:!bg-[#0B0E12]/90 hover:!border-white/35'
      } ${className}`}
    >
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={shownText}
        style={{ width: `${widthCh}ch` }}
        onFocus={(e) => {
          setEditing(true);
          setDraft(formatted);
          selectOnMouseUpRef.current = true;
          e.currentTarget.select();
        }}
        onMouseUp={(e) => {
          if (selectOnMouseUpRef.current) {
            e.preventDefault();
            selectOnMouseUpRef.current = false;
            e.currentTarget.select();
          }
        }}
        onChange={(e) => {
          const v = e.target.value;
          // Allow digits, optional leading minus, and a single decimal separator while typing
          if (/^-?\d*[.,]?\d*$/.test(v)) {
            setDraft(v);
          }
        }}
        onBlur={() => {
          if (skipNextBlurRef.current) {
            skipNextBlurRef.current = false;
            setEditing(false);
            return;
          }
          commitValue(draft);
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            skipNextBlurRef.current = true;
            commitValue(draft);
            setEditing(false);
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            skipNextBlurRef.current = true;
            setDraft(formatted);
            setEditing(false);
            e.currentTarget.blur();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            nudge(displayStep * (e.shiftKey ? 5 : 1));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            nudge(-displayStep * (e.shiftKey ? 5 : 1));
          }
        }}
        className={`bg-transparent outline-none text-right font-mono-num font-semibold text-white p-0 m-0 leading-tight selection:bg-[#00E599]/35 selection:text-white ${inputClassName}`}
      />
      {unit && (
        <span className="font-mono-num text-[10px] font-medium text-[#9CA3AF] leading-none pointer-events-none">
          {unit}
        </span>
      )}
    </span>
  );
}
