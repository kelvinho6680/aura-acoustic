import type { BrandConfig } from '../types/acoustic';

interface BrandMarkProps {
  brand: Pick<BrandConfig, 'brandName' | 'accentColor' | 'logoDataUrl'>;
  size?: number;
}

export function BrandMark({ brand, size = 34 }: BrandMarkProps) {
  if (brand.logoDataUrl) {
    return (
      <div
        style={{ width: size, height: size, borderColor: `${brand.accentColor}66` }}
        className="rounded-lg bg-black/70 border flex items-center justify-center overflow-hidden shrink-0"
      >
        <img src={brand.logoDataUrl} alt={brand.brandName} className="w-full h-full object-contain p-0.5" />
      </div>
    );
  }

  const initial = (brand.brandName || 'A').trim().slice(0, 1).toUpperCase();

  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: `${brand.accentColor}1f`,
        borderColor: `${brand.accentColor}66`,
        color: brand.accentColor
      }}
      className="rounded-lg border flex items-center justify-center shrink-0 font-mono-num font-bold"
    >
      {initial === 'A' ? (
        <svg width={Math.round(size * 0.56)} height={Math.round(size * 0.56)} viewBox="0 0 24 24" fill="none">
          <rect x="3" y="3" width="18" height="18" rx="3" stroke={brand.accentColor} strokeWidth="2.2" />
          <path d="M8.5 16V8L15.5 16V8" stroke={brand.accentColor} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <span style={{ fontSize: Math.round(size * 0.45) }}>{initial}</span>
      )}
    </div>
  );
}
