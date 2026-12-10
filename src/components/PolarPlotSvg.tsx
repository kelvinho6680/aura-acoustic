import type { PolarDirectivityData } from '../types/acoustic';

interface PolarPlotSvgProps {
  polar: PolarDirectivityData;
  accentColor: string;
  size?: number;
}

/**
 * Renders a crisp 360-degree symmetrical loudspeaker polar directivity plot (250Hz / 1kHz / 4kHz)
 * with -6dB / -12dB / -18dB / -24dB reference rings.
 */
export function PolarPlotSvg({ polar, accentColor, size = 148 }: PolarPlotSvgProps) {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.4;
  const minDb = -24;

  const buildPath = (band: 250 | 1000 | 4000) => {
    const dbArr = polar.attenuationDb[band];
    const angs = polar.angles;
    if (!dbArr || angs.length === 0) return '';

    // Symmetric 0..180 and 180..360 (0 deg points UP)
    const pts: Array<[number, number]> = [];
    const pushPoint = (deg: number, db: number) => {
      const clamped = Math.max(minDb, Math.min(0, db));
      const r = ((clamped - minDb) / (0 - minDb)) * maxR;
      const rad = ((deg - 90) * Math.PI) / 180;
      pts.push([cx + r * Math.cos(rad), cy + r * Math.sin(rad)]);
    };

    for (let i = 0; i < angs.length; i++) {
      pushPoint(angs[i], dbArr[i]);
    }
    for (let i = angs.length - 2; i >= 0; i--) {
      pushPoint(360 - angs[i], dbArr[i]);
    }

    return pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ') + ' Z';
  };

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        {/* Reference dB Rings */}
        {[0.25, 0.5, 0.75, 1.0].map((frac, idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={maxR * frac}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeDasharray={frac === 0.75 ? '3 2' : undefined}
            strokeWidth={frac === 1 ? 1.2 : 0.8}
          />
        ))}
        {/* Crosshairs */}
        <line x1={cx} y1={cy - maxR} x2={cx} y2={cy + maxR} stroke="rgba(255,255,255,0.12)" strokeWidth={0.8} />
        <line x1={cx - maxR} y1={cy} x2={cx + maxR} y2={cy} stroke="rgba(255,255,255,0.12)" strokeWidth={0.8} />
        {/* Angle labels */}
        <text x={cx} y={cy - maxR - 4} textAnchor="middle" fill="#9CA3AF" fontSize="9" fontFamily="monospace">
          0°
        </text>
        <text x={cx + maxR + 5} y={cy + 3} textAnchor="start" fill="#6B7280" fontSize="8" fontFamily="monospace">
          90°
        </text>
        <text x={cx} y={cy + maxR + 10} textAnchor="middle" fill="#6B7280" fontSize="8" fontFamily="monospace">
          180°
        </text>

        {/* 250Hz / 1kHz / 4kHz Polar Curves */}
        <path d={buildPath(250)} fill="none" stroke="#F59E0B" strokeWidth={1.3} strokeOpacity={0.75} />
        <path d={buildPath(1000)} fill={`${accentColor}22`} stroke={accentColor} strokeWidth={1.8} />
        <path d={buildPath(4000)} fill="none" stroke="#38BDF8" strokeWidth={1.3} strokeDasharray="3 2" />
      </svg>
      <div className="flex items-center gap-2.5 text-[10px] font-mono-num text-[#9CA3AF] mt-1">
        <span className="flex items-center gap-1">
          <span className="w-2 h-0.5 bg-[#F59E0B] inline-block" />
          250Hz
        </span>
        <span className="flex items-center gap-1">
          <span style={{ backgroundColor: accentColor }} className="w-2 h-0.5 inline-block" />
          1kHz
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-0.5 bg-[#38BDF8] inline-block" />
          4kHz
        </span>
      </div>
    </div>
  );
}
