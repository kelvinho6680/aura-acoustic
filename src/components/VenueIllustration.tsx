interface VenueIllustrationProps {
  sceneType: string;
  active: boolean;
  accent: string;
  compact?: boolean;
}

/**
 * Architectural vector illustrations for venue templates so users immediately
 * recognize room layout, seating geometry, pillars, and acoustic throw patterns.
 */
export function VenueIllustration({ sceneType, active, accent, compact = false }: VenueIllustrationProps) {
  const strokeMain = active ? accent : '#94A3B8';
  const strokeSoft = active ? `${accent}66` : 'rgba(148,163,184,0.28)';
  const fillSoft = active ? `${accent}1A` : 'rgba(148,163,184,0.08)';
  const fillStrong = active ? `${accent}36` : 'rgba(148,163,184,0.18)';

  return (
    <div
      style={
        active
          ? {
              background: `radial-gradient(circle at 50% 20%, ${accent}1C, rgba(9,12,16,0.75) 75%)`,
              borderColor: `${accent}45`
            }
          : undefined
      }
      className={`w-full rounded-xl border overflow-hidden flex items-center justify-center transition ${
        compact ? 'h-[40px] mb-1.5' : 'h-[86px] mb-3'
      } ${active ? '' : 'bg-[#0B0E13]/90 border-white/8'}`}
    >
      <svg viewBox="0 0 180 84" className="w-full h-full" fill="none" aria-hidden="true">
        {/* Subtle architectural reference floor grid */}
        <path
          d="M16 68 L164 68 M28 56 L152 56 M40 44 L140 44 M54 32 L126 32"
          stroke={strokeSoft}
          strokeWidth="0.7"
          strokeDasharray="2 3"
        />

        {sceneType === 'hall' && (
          <g>
            {/* Stage / Main Screen */}
            <polygon points="44,12 136,12 146,28 34,28" fill={fillSoft} stroke={strokeMain} strokeWidth="1.2" />
            <rect x="64" y="15" width="52" height="8" rx="1.5" fill={fillStrong} stroke={strokeMain} strokeWidth="1" />
            {/* Left & Right Main Speakers + Acoustic Throw Arcs */}
            <rect x="38" y="18" width="6" height="9" rx="1.2" fill={strokeMain} />
            <rect x="136" y="18" width="6" height="9" rx="1.2" fill={strokeMain} />
            <path d="M46 27 Q68 38 90 36" stroke={strokeMain} strokeWidth="1.2" strokeOpacity="0.85" />
            <path d="M44 33 Q72 48 102 44" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.45" strokeDasharray="3 2" />
            <path d="M134 27 Q112 38 90 36" stroke={strokeMain} strokeWidth="1.2" strokeOpacity="0.85" />
            <path d="M136 33 Q108 48 78 44" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.45" strokeDasharray="3 2" />
            {/* Audience Rows */}
            {[42, 52, 62, 72].map((y, idx) => (
              <g key={y}>
                <rect x={38 - idx * 3} y={y} width={44 + idx * 2} height="5" rx="2" fill={fillStrong} stroke={strokeSoft} strokeWidth="0.8" />
                <rect x={98 + idx} y={y} width={44 + idx * 2} height="5" rx="2" fill={fillStrong} stroke={strokeSoft} strokeWidth="0.8" />
              </g>
            ))}
          </g>
        )}

        {sceneType === 'meeting' && (
          <g>
            {/* Room outline */}
            <rect x="26" y="12" width="128" height="60" rx="8" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Front Display Screen */}
            <rect x="66" y="10" width="48" height="4.5" rx="2" fill={strokeMain} />
            {/* Executive Oval Conference Table */}
            <rect x="52" y="28" width="76" height="30" rx="14" fill={fillStrong} stroke={strokeMain} strokeWidth="1.4" />
            {/* Chairs around table */}
            {[62, 78, 94, 110].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy={22} r="3.2" fill={fillSoft} stroke={strokeMain} strokeWidth="1" />
                <circle cx={cx} cy={64} r="3.2" fill={fillSoft} stroke={strokeMain} strokeWidth="1" />
              </g>
            ))}
            <circle cx={44} cy={43} r="3.4" fill={fillSoft} stroke={strokeMain} strokeWidth="1" />
            <circle cx={136} cy={43} r="3.4" fill={fillSoft} stroke={strokeMain} strokeWidth="1" />
            {/* Central Acoustic Focus Rings */}
            <circle cx={90} cy={43} r="10" stroke={strokeMain} strokeWidth="1" strokeDasharray="2.5 2" strokeOpacity="0.8" />
            <circle cx={90} cy={43} r="4" fill={strokeMain} fillOpacity="0.75" />
          </g>
        )}

        {sceneType === 'banquet' && (
          <g>
            {/* Grand Hall Frame */}
            <rect x="18" y="10" width="144" height="64" rx="6" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Front Stage */}
            <rect x="58" y="12" width="64" height="10" rx="2" fill={fillStrong} stroke={strokeMain} strokeWidth="1.2" />
            {/* Round Banquet Tables */}
            {[
              [44, 42],
              [90, 42],
              [136, 42],
              [56, 61],
              [124, 61]
            ].map(([cx, cy]) => (
              <g key={`${cx}-${cy}`}>
                <circle cx={cx} cy={cy} r="9" fill={fillSoft} stroke={strokeSoft} strokeWidth="1.1" />
                <circle cx={cx} cy={cy} r="3" fill={fillStrong} />
              </g>
            ))}
            {/* 4 Distinct Structural Pillars (Highlights obstacle-aware acoustics) */}
            {[
              [67, 34],
              [113, 34],
              [67, 56],
              [113, 56]
            ].map(([px, py]) => (
              <rect
                key={`${px}-${py}`}
                x={px - 3.5}
                y={py - 3.5}
                width="7"
                height="7"
                rx="1.5"
                fill={strokeMain}
                stroke="#090C10"
                strokeWidth="1"
              />
            ))}
          </g>
        )}

        {sceneType === 'retail' && (
          <g>
            {/* Open Gallery Floor */}
            <rect x="20" y="12" width="140" height="60" rx="6" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Display Islands / Booths */}
            <rect x="34" y="24" width="26" height="14" rx="2.5" fill={fillStrong} stroke={strokeSoft} strokeWidth="1" />
            <rect x="120" y="24" width="26" height="14" rx="2.5" fill={fillStrong} stroke={strokeSoft} strokeWidth="1" />
            <rect x="74" y="48" width="32" height="14" rx="2.5" fill={fillStrong} stroke={strokeSoft} strokeWidth="1" />
            {/* Uniform Ceiling Speaker Dispersion Grid (4 Nodes) */}
            {[
              [52, 31],
              [128, 31],
              [52, 55],
              [128, 55]
            ].map(([cx, cy]) => (
              <g key={`${cx}-${cy}`}>
                <circle cx={cx} cy={cy} r="13" stroke={strokeMain} strokeWidth="0.9" strokeDasharray="3 2" strokeOpacity="0.65" />
                <circle cx={cx} cy={cy} r="6.5" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.85" />
                <circle cx={cx} cy={cy} r="2.6" fill={strokeMain} />
              </g>
            ))}
          </g>
        )}

        {sceneType === 'classroom' && (
          <g>
            {/* Classroom frame */}
            <rect x="22" y="10" width="136" height="64" rx="6" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Blackboard / Teaching Screen + Teacher Desk */}
            <rect x="52" y="10" width="76" height="4.5" rx="1.5" fill={strokeMain} />
            <rect x="74" y="18" width="32" height="7" rx="2" fill={fillStrong} stroke={strokeMain} strokeWidth="1.1" />
            {/* Wall-mounted Left/Right Classroom Speech Speakers + Throw Arcs */}
            <rect x="28" y="15" width="5.5" height="8" rx="1.2" fill={strokeMain} />
            <rect x="146.5" y="15" width="5.5" height="8" rx="1.2" fill={strokeMain} />
            <path d="M35 23 Q60 34 86 32" stroke={strokeMain} strokeWidth="1.1" strokeOpacity="0.75" strokeDasharray="3 2" />
            <path d="M145 23 Q120 34 94 32" stroke={strokeMain} strokeWidth="1.1" strokeOpacity="0.75" strokeDasharray="3 2" />
            {/* 3 Columns x 3 Rows of Student Desks */}
            {[34, 48, 62].map((y) => (
              <g key={y}>
                {[36, 77, 118].map((x) => (
                  <rect
                    key={`${x}-${y}`}
                    x={x}
                    y={y}
                    width="26"
                    height="7"
                    rx="1.8"
                    fill={fillStrong}
                    stroke={strokeSoft}
                    strokeWidth="0.9"
                  />
                ))}
              </g>
            ))}
          </g>
        )}

        {sceneType === 'cinema' && (
          <g>
            {/* Dark acoustic room side-section */}
            <line x1="18" y1="72" x2="162" y2="72" stroke={strokeSoft} strokeWidth="1.2" />
            {/* Wide Cinema Screen at Front */}
            <rect x="22" y="14" width="5" height="48" rx="1.5" fill={strokeMain} />
            <line x1="27" y1="16" x2="36" y2="16" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.5" />
            <line x1="27" y1="60" x2="36" y2="60" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.5" />
            {/* Screen-Channel Acoustic Throw Beams */}
            <polygon points="28,22 156,18 156,42 28,38" fill={fillSoft} />
            <line x1="28" y1="26" x2="152" y2="23" stroke={strokeMain} strokeWidth="1.2" strokeOpacity="0.9" />
            <line x1="28" y1="33" x2="146" y2="39" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.55" strokeDasharray="3 2" />
            {/* Steep 12° Stadium Cinema Seating Tiers */}
            <path
              d="M52 72 L52 63 L70 63 L70 53 L88 53 L88 43 L106 43 L106 33 L124 33 L124 23 L156 23 L156 72 Z"
              fill={fillStrong}
              stroke={strokeMain}
              strokeWidth="1.2"
            />
            {/* Seat headrests on each tier */}
            {[
              [61, 60],
              [79, 50],
              [97, 40],
              [115, 30],
              [136, 20]
            ].map(([sx, sy]) => (
              <rect key={`${sx}-${sy}`} x={sx} y={sy} width="4" height="3.5" rx="1" fill={strokeMain} fillOpacity="0.85" />
            ))}
          </g>
        )}

        {sceneType === 'living' && (
          <g>
            {/* Living room boundary */}
            <rect x="24" y="10" width="132" height="64" rx="7" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Wall TV & L/R Home Speakers */}
            <rect x="64" y="11" width="52" height="4.5" rx="1.5" fill={strokeMain} />
            <rect x="44" y="12" width="6" height="6" rx="1.2" fill={strokeMain} />
            <rect x="130" y="12" width="6" height="6" rx="1.2" fill={strokeMain} />
            <path d="M50 20 Q72 34 90 36" stroke={strokeMain} strokeWidth="1.1" strokeOpacity="0.8" />
            <path d="M130 20 Q108 34 90 36" stroke={strokeMain} strokeWidth="1.1" strokeOpacity="0.8" />
            {/* Coffee Table */}
            <rect x="70" y="34" width="40" height="10" rx="2.5" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Cozy Living Sofa */}
            <rect x="48" y="50" width="84" height="16" rx="5" fill={fillStrong} stroke={strokeMain} strokeWidth="1.3" />
            <rect x="54" y="59" width="72" height="5" rx="2" fill={fillSoft} />
          </g>
        )}

        {sceneType === 'home_cinema' && (
          <g>
            {/* Dedicated Home Cinema Room */}
            <rect x="24" y="10" width="132" height="64" rx="7" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Wide Projection Screen */}
            <rect x="52" y="11" width="76" height="4.5" rx="1.5" fill={strokeMain} />
            {/* 4-corner Surround + Front L/R Speakers */}
            <rect x="34" y="13" width="6" height="7" rx="1.2" fill={strokeMain} />
            <rect x="140" y="13" width="6" height="7" rx="1.2" fill={strokeMain} />
            <circle cx="32" cy="56" r="3.5" fill={strokeMain} />
            <circle cx="148" cy="56" r="3.5" fill={strokeMain} />
            {/* Surround convergence rings */}
            <circle cx="90" cy="46" r="22" stroke={strokeMain} strokeWidth="1" strokeDasharray="3 2" strokeOpacity="0.6" />
            {/* Dual Home Theater Recliner Rows */}
            <rect x="56" y="35" width="68" height="10" rx="3" fill={fillStrong} stroke={strokeMain} strokeWidth="1.1" />
            <rect x="50" y="52" width="80" height="12" rx="3" fill={fillStrong} stroke={strokeMain} strokeWidth="1.2" />
          </g>
        )}

        {sceneType === 'study' && (
          <g>
            {/* Compact Study / Nearfield Studio */}
            <rect x="36" y="10" width="108" height="64" rx="7" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Studio Desk + Nearfield Monitors */}
            <rect x="56" y="16" width="68" height="16" rx="3" fill={fillStrong} stroke={strokeMain} strokeWidth="1.2" />
            <rect x="60" y="19" width="7" height="7" rx="1.2" fill={strokeMain} />
            <rect x="113" y="19" width="7" height="7" rx="1.2" fill={strokeMain} />
            {/* Equilateral listening triangle to sweet spot */}
            <path d="M65 27 L90 50 L115 27" stroke={strokeMain} strokeWidth="1.1" strokeDasharray="3 2" strokeOpacity="0.85" />
            <circle cx="90" cy="54" r="7.5" fill={fillStrong} stroke={strokeMain} strokeWidth="1.3" />
          </g>
        )}

        {sceneType === 'small_office' && (
          <g>
            {/* Small Video Conference Office */}
            <rect x="28" y="12" width="124" height="60" rx="7" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            <rect x="66" y="11" width="48" height="4.5" rx="1.5" fill={strokeMain} />
            {/* Soundbar / Wall Column below display */}
            <rect x="74" y="18" width="32" height="3.5" rx="1.5" fill={strokeMain} />
            <path d="M74 23 Q90 32 106 23" stroke={strokeMain} strokeWidth="1.1" strokeOpacity="0.7" />
            {/* Compact Conference Table + 6 Chairs */}
            <rect x="56" y="31" width="68" height="24" rx="6" fill={fillStrong} stroke={strokeMain} strokeWidth="1.3" />
            {[68, 90, 112].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy="26" r="3" fill={fillSoft} stroke={strokeMain} strokeWidth="1" />
                <circle cx={cx} cy="60" r="3" fill={fillSoft} stroke={strokeMain} strokeWidth="1" />
              </g>
            ))}
          </g>
        )}

        {sceneType === 'open_office' && (
          <g>
            {/* Open-Plan Office Floor */}
            <rect x="20" y="12" width="140" height="60" rx="6" fill={fillSoft} stroke={strokeSoft} strokeWidth="1" />
            {/* Workstation Desk Islands */}
            {[36, 98].map((x) =>
              [22, 46].map((y) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="46" height="14" rx="2.5" fill={fillStrong} stroke={strokeSoft} strokeWidth="0.9" />
              ))
            )}
            {/* Ceiling BGM Dispersion Nodes */}
            {[
              [59, 29],
              [121, 29],
              [59, 53],
              [121, 53]
            ].map(([cx, cy]) => (
              <g key={`${cx}-${cy}`}>
                <circle cx={cx} cy={cy} r="12" stroke={strokeMain} strokeWidth="0.9" strokeDasharray="3 2" strokeOpacity="0.6" />
                <circle cx={cx} cy={cy} r="2.6" fill={strokeMain} />
              </g>
            ))}
          </g>
        )}

        {(sceneType === 'auditorium' || sceneType === 'theater') && (
          <g>
            {/* Side-section / Sloped Tiered Amphitheater View */}
            <line x1="18" y1="70" x2="162" y2="70" stroke={strokeSoft} strokeWidth="1.2" />
            {/* Front Stage & Screen Wall */}
            <rect x="22" y="18" width="6" height="52" rx="1.5" fill={fillStrong} stroke={strokeMain} strokeWidth="1.2" />
            <rect x="28" y="58" width="24" height="12" rx="1.5" fill={fillStrong} stroke={strokeSoft} strokeWidth="1" />
            {/* Line Array Cluster at Front Ceiling */}
            <rect x="34" y="18" width="6" height="14" rx="1.5" fill={strokeMain} />
            {/* Long-throw Acoustic Coverage Beams to Back Tier */}
            <polygon points="40,21 156,28 156,45 40,29" fill={fillSoft} />
            <line x1="40" y1="22" x2="152" y2="30" stroke={strokeMain} strokeWidth="1.2" strokeOpacity="0.9" />
            <line x1="40" y1="26" x2="148" y2="45" stroke={strokeMain} strokeWidth="1.1" strokeOpacity="0.65" strokeDasharray="3 2" />
            <line x1="40" y1="30" x2="108" y2="57" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.45" strokeDasharray="2 2" />
            {/* Stepped Tiered Seating Rising to Rear */}
            <path
              d="M58 70 L58 63 L76 63 L76 56 L94 56 L94 49 L112 49 L112 42 L130 42 L130 35 L156 35 L156 70 Z"
              fill={fillStrong}
              stroke={strokeMain}
              strokeWidth="1.2"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
