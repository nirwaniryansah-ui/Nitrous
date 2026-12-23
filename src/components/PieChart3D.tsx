import React, { useId, useState } from 'react';

export interface PieChart3DProps {
  label: string;
  subLabel?: string;
  pct: number;
  actual: number;
  denominator: number;
  unitLabel?: string;
  hasTarget: boolean;
  met: boolean;
  belowHalf: boolean;
  targetPct?: number;
  targetBars?: number;
  extraNote?: string;
  badgeText?: string;
  size?: 'md' | 'lg';
  theme?: 'light' | 'dark';
}

interface Palette3D {
  topLight: string;
  topDark: string;
  sideLight: string;
  sideDark: string;
  cutFace: string;
  text: string;
  badgeBg: string;
  badgeText: string;
  ringBorder: string;
}

function getPalette(
  hasTarget: boolean,
  met: boolean,
  belowHalf: boolean,
  isDark: boolean
): Palette3D {
  if (!hasTarget) {
    return isDark
      ? {
          topLight: '#64748B',
          topDark: '#475569',
          sideLight: '#334155',
          sideDark: '#1E293B',
          cutFace: '#334155',
          text: 'text-slate-300',
          badgeBg: 'bg-white/10 border-white/15',
          badgeText: 'text-slate-300',
          ringBorder: 'hover:border-white/30',
        }
      : {
          topLight: '#CBD5E1',
          topDark: '#94A3B8',
          sideLight: '#64748B',
          sideDark: '#475569',
          cutFace: '#64748B',
          text: 'text-slate-500',
          badgeBg: 'bg-slate-100 border-slate-200',
          badgeText: 'text-slate-600',
          ringBorder: 'hover:border-slate-300',
        };
  }
  if (met) {
    return isDark
      ? {
          topLight: '#34D399',
          topDark: '#059669',
          sideLight: '#047857',
          sideDark: '#064E3B',
          cutFace: '#065F46',
          text: 'text-emerald-300',
          badgeBg: 'bg-emerald-500/20 border-emerald-400/40',
          badgeText: 'text-emerald-200',
          ringBorder: 'hover:border-emerald-400/50',
        }
      : {
          topLight: '#34D399',
          topDark: '#059669',
          sideLight: '#047857',
          sideDark: '#064E3B',
          cutFace: '#065F46',
          text: 'text-emerald-700',
          badgeBg: 'bg-emerald-50 border-emerald-200',
          badgeText: 'text-emerald-800',
          ringBorder: 'hover:border-emerald-300',
        };
  }
  if (belowHalf) {
    return isDark
      ? {
          topLight: '#EF4444',
          topDark: '#991B1B',
          sideLight: '#7F1D1D',
          sideDark: '#450A0A',
          cutFace: '#7F1D1D',
          text: 'text-red-400',
          badgeBg: 'bg-red-700/80 border-red-400/40',
          badgeText: 'text-white',
          ringBorder: 'hover:border-red-400/60',
        }
      : {
          topLight: '#DC2626',
          topDark: '#991B1B',
          sideLight: '#7F1D1D',
          sideDark: '#450A0A',
          cutFace: '#7F1D1D',
          text: 'text-red-800',
          badgeBg: 'bg-red-700 border-red-800',
          badgeText: 'text-white',
          ringBorder: 'hover:border-red-400',
        };
  }
  return isDark
    ? {
        topLight: '#F87171',
        topDark: '#DC2626',
        sideLight: '#B91C1C',
        sideDark: '#7F1D1D',
        cutFace: '#991B1B',
        text: 'text-red-300',
        badgeBg: 'bg-red-500/20 border-red-400/40',
        badgeText: 'text-red-200',
        ringBorder: 'hover:border-red-400/50',
      }
    : {
        topLight: '#F87171',
        topDark: '#DC2626',
        sideLight: '#B91C1C',
        sideDark: '#7F1D1D',
        cutFace: '#991B1B',
        text: 'text-red-700',
        badgeBg: 'bg-red-50 border-red-200',
        badgeText: 'text-red-700',
        ringBorder: 'hover:border-red-300',
      };
}

function pointOnEllipse(cx: number, cy: number, rx: number, ry: number, angle: number) {
  return {
    x: cx + rx * Math.cos(angle),
    y: cy + ry * Math.sin(angle),
  };
}

function normalizeFrontSegments(startAngle: number, endAngle: number): Array<[number, number]> {
  // Visible front hemisphere of the cylinder wall is angles where sin(a) >= 0, i.e., [0, π] mod 2π.
  // Our angles run clockwise starting from -π/2 up to 3π/2.
  const segments: Array<[number, number]> = [];
  const windows: Array<[number, number]> = [
    [0, Math.PI],
    [2 * Math.PI, 3 * Math.PI],
  ];
  for (const [wStart, wEnd] of windows) {
    const s = Math.max(startAngle, wStart);
    const e = Math.min(endAngle, wEnd);
    if (e - s > 0.001) {
      segments.push([s, e]);
    }
  }
  return segments;
}

function buildWallPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  depth: number,
  a1: number,
  a2: number
): string {
  const topStart = pointOnEllipse(cx, cy, rx, ry, a1);
  const topEnd = pointOnEllipse(cx, cy, rx, ry, a2);
  const botEnd = { x: topEnd.x, y: topEnd.y + depth };
  const botStart = { x: topStart.x, y: topStart.y + depth };
  const largeArc = a2 - a1 > Math.PI ? 1 : 0;
  return [
    `M ${topStart.x.toFixed(2)} ${topStart.y.toFixed(2)}`,
    `A ${rx} ${ry} 0 ${largeArc} 1 ${topEnd.x.toFixed(2)} ${topEnd.y.toFixed(2)}`,
    `L ${botEnd.x.toFixed(2)} ${botEnd.y.toFixed(2)}`,
    `A ${rx} ${ry} 0 ${largeArc} 0 ${botStart.x.toFixed(2)} ${botStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function buildTopSlicePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a1: number,
  a2: number
): string {
  const p1 = pointOnEllipse(cx, cy, rx, ry, a1);
  const p2 = pointOnEllipse(cx, cy, rx, ry, a2);
  const largeArc = a2 - a1 > Math.PI ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rx} ${ry} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function buildCutFacePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  depth: number,
  angle: number
): string {
  const p = pointOnEllipse(cx, cy, rx, ry, angle);
  return [
    `M ${cx} ${cy}`,
    `L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`,
    `L ${p.x.toFixed(2)} ${(p.y + depth).toFixed(2)}`,
    `L ${cx} ${cy + depth}`,
    'Z',
  ].join(' ');
}

export function PieChart3D({
  label,
  subLabel,
  pct,
  actual,
  denominator,
  unitLabel = 'btg',
  hasTarget,
  met,
  belowHalf,
  targetPct = 100,
  targetBars,
  extraNote,
  badgeText,
  size = 'md',
  theme = 'light',
}: PieChart3DProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [hovered, setHovered] = useState(false);
  const isDark = theme === 'dark';

  const palette = getPalette(hasTarget, met, belowHalf, isDark);
  const clampedRatio = Math.min(1, Math.max(0, pct / 100));

  const cx = 90;
  const cy = size === 'lg' ? 54 : 52;
  const rx = size === 'lg' ? 66 : 62;
  const ry = size === 'lg' ? 35 : 33;
  const depth = size === 'lg' ? 24 : 21;

  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + clampedRatio * Math.PI * 2;
  const isFull = clampedRatio >= 0.9999;
  const hasSlice = clampedRatio > 0.001;

  const frontWallSegments = hasSlice && !isFull ? normalizeFrontSegments(startAngle, endAngle) : [];
  const startOuterPt = pointOnEllipse(cx, cy, rx, ry, startAngle);
  const endOuterPt = pointOnEllipse(cx, cy, rx, ry, endAngle);

  // Target marker position on the elliptical rim (especially useful for 45% stockpile target)
  const showTargetMarker = hasTarget && targetPct > 0 && targetPct < 100;
  const markerAngle = startAngle + (targetPct / 100) * Math.PI * 2;
  const markerInner = pointOnEllipse(cx, cy, rx - 5, ry - 3, markerAngle);
  const markerOuter = pointOnEllipse(cx, cy, rx + 6, ry + 3.5, markerAngle);

  // Format percentage nicely (keep 1 decimal when needed)
  const pctFormatted = `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;

  // Mid-angle for top highlight label placement (only for readable non-tiny slices)
  const activeMidAngle = startAngle + (clampedRatio * Math.PI * 2) / 2;
  const sliceLabelPt = pointOnEllipse(cx, cy, rx * 0.56, ry * 0.56, activeMidAngle);

  // Slight elevation lift on hover
  const liftY = hovered ? -3 : 0;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative rounded-xl border p-3 flex flex-col items-center transition-all duration-200 ${
        isDark
          ? 'border-white/12 bg-gradient-to-b from-white/[0.08] to-white/[0.03]'
          : 'border-slate-200 bg-gradient-to-b from-white to-slate-50/90 hover:shadow-md'
      } ${palette.ringBorder}`}
    >
      {/* Card Header */}
      <div className="w-full flex items-center justify-between gap-1.5 mb-1">
        <span
          className={`text-xs font-display font-bold truncate ${
            isDark ? 'text-white' : 'text-[#102A43]'
          }`}
        >
          {label}
        </span>
        {badgeText && (
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border shrink-0 ${palette.badgeBg} ${palette.badgeText}`}
          >
            {badgeText}
          </span>
        )}
      </div>

      {subLabel && (
        <div
          className={`w-full text-[10px] truncate -mt-0.5 mb-1 ${
            isDark ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          {subLabel}
        </div>
      )}

      {/* 3D Extruded SVG Pie Chart */}
      <div className="relative w-full max-w-[190px] aspect-[180/118] flex items-center justify-center">
        <svg
          viewBox="0 0 180 118"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`${label}: ${pctFormatted}`}
        >
          <defs>
            {/* Soft contact shadow under cylinder */}
            <radialGradient id={`shadow-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isDark ? '#020617' : '#0F172A'} stopOpacity={isDark ? '0.52' : '0.24'} />
              <stop offset="70%" stopColor={isDark ? '#020617' : '#0F172A'} stopOpacity={isDark ? '0.22' : '0.08'} />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>

            {/* Unfilled base cylinder gradients */}
            <linearGradient id={`baseTop-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={isDark ? '#334155' : '#F8FAFC'} />
              <stop offset="100%" stopColor={isDark ? '#1E293B' : '#E2E8F0'} />
            </linearGradient>
            <linearGradient id={`baseSide-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isDark ? '#0F172A' : '#94A3B8'} />
              <stop offset="35%" stopColor={isDark ? '#334155' : '#CBD5E1'} />
              <stop offset="75%" stopColor={isDark ? '#1E293B' : '#94A3B8'} />
              <stop offset="100%" stopColor={isDark ? '#0F172A' : '#64748B'} />
            </linearGradient>

            {/* Active slice gradients */}
            <linearGradient id={`actTop-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.topLight} />
              <stop offset="100%" stopColor={palette.topDark} />
            </linearGradient>
            <linearGradient id={`actSide-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={palette.sideDark} />
              <stop offset="45%" stopColor={palette.sideLight} />
              <stop offset="100%" stopColor={palette.sideDark} />
            </linearGradient>

            {/* Specular highlight sheen */}
            <linearGradient id={`gloss-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.38" />
              <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Ground Contact Shadow */}
          <ellipse
            cx={cx}
            cy={cy + depth + 6}
            rx={rx * (hovered ? 1.03 : 0.98)}
            ry={ry * 0.96}
            fill={`url(#shadow-${uid})`}
            className="transition-all duration-200"
          />

          <g
            style={{
              transform: `translateY(${liftY}px)`,
              transition: 'transform 200ms ease-out',
            }}
          >
            {/* 1. Base Unfilled Cylinder Side Wall (Front Hemisphere 0 -> π) */}
            <path
              d={buildWallPath(cx, cy, rx, ry, depth, 0, Math.PI)}
              fill={`url(#baseSide-${uid})`}
              stroke={isDark ? 'rgba(148,163,184,0.35)' : '#94A3B8'}
              strokeWidth="0.6"
            />

            {/* 2. Base Unfilled Top Ellipse */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              fill={`url(#baseTop-${uid})`}
              stroke={isDark ? 'rgba(148,163,184,0.45)' : '#CBD5E1'}
              strokeWidth="0.8"
            />

            {/* 3. Active Slice Extruded 3D Side Faces & Outer Front Walls */}
            {hasSlice && !isFull && (
              <>
                {/* Internal cut face along startAngle (12 o'clock) */}
                {Math.sin(startAngle) <= 0.1 && (
                  <path
                    d={buildCutFacePath(cx, cy, rx, ry, depth, startAngle)}
                    fill={palette.cutFace}
                    opacity="0.7"
                  />
                )}

                {/* Visible carved edge along endAngle */}
                <path
                  d={buildCutFacePath(cx, cy, rx, ry, depth, endAngle)}
                  fill={palette.cutFace}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="0.6"
                />

                {/* Visible front outer cylinder walls for the active slice */}
                {frontWallSegments.map(([s, e], i) => (
                  <path
                    key={`wall-${i}`}
                    d={buildWallPath(cx, cy, rx, ry, depth, s, e)}
                    fill={`url(#actSide-${uid})`}
                    stroke="rgba(0,0,0,0.08)"
                    strokeWidth="0.5"
                  />
                ))}
              </>
            )}

            {/* 4. Full 3D Active Wall when >= 100% */}
            {isFull && (
              <path
                d={buildWallPath(cx, cy, rx, ry, depth, 0, Math.PI)}
                fill={`url(#actSide-${uid})`}
                stroke="rgba(0,0,0,0.08)"
                strokeWidth="0.5"
              />
            )}

            {/* 5. Top Active Pie Surface */}
            {isFull ? (
              <ellipse
                cx={cx}
                cy={cy}
                rx={rx}
                ry={ry}
                fill={`url(#actTop-${uid})`}
                stroke="rgba(255,255,255,0.5)"
                strokeWidth="1"
              />
            ) : hasSlice ? (
              <path
                d={buildTopSlicePath(cx, cy, rx, ry, startAngle, endAngle)}
                fill={`url(#actTop-${uid})`}
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="0.9"
              />
            ) : null}

            {/* 6. Subtle Glossy Specular Highlight across top oval */}
            <ellipse
              cx={cx}
              cy={cy - 4}
              rx={rx * 0.82}
              ry={ry * 0.65}
              fill={`url(#gloss-${uid})`}
              pointerEvents="none"
            />

            {/* 7. Vertical edge seam highlight for carved clarity */}
            {hasSlice && !isFull && (
              <>
                <line
                  x1={startOuterPt.x}
                  y1={startOuterPt.y}
                  x2={startOuterPt.x}
                  y2={startOuterPt.y + (Math.sin(startAngle) >= 0 ? depth : 0)}
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="0.8"
                />
                {Math.sin(endAngle) >= 0 && (
                  <line
                    x1={endOuterPt.x}
                    y1={endOuterPt.y}
                    x2={endOuterPt.x}
                    y2={endOuterPt.y + depth}
                    stroke="rgba(255,255,255,0.5)"
                    strokeWidth="0.9"
                  />
                )}
              </>
            )}

            {/* 8. Target Threshold Marker on Rim (e.g. 45% for Stockpile) */}
            {showTargetMarker && (
              <g>
                <line
                  x1={markerInner.x}
                  y1={markerInner.y}
                  x2={markerOuter.x}
                  y2={markerOuter.y}
                  stroke={isDark ? '#34D399' : '#059669'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle
                  cx={markerOuter.x}
                  cy={markerOuter.y}
                  r="3"
                  fill={isDark ? '#34D399' : '#059669'}
                  stroke="#FFFFFF"
                  strokeWidth="1"
                />
              </g>
            )}

            {/* 9. Percentage Label Pill directly on the active wedge when large enough */}
            {hasSlice && clampedRatio >= 0.14 && !isFull && (
              <g pointerEvents="none">
                <text
                  x={sliceLabelPt.x}
                  y={sliceLabelPt.y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill="#FFFFFF"
                  style={{
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))',
                  }}
                >
                  {pctFormatted}
                </text>
              </g>
            )}

            {/* Center % text when full (100%+) or empty */}
            {(isFull || !hasSlice) && (
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                fontSize={isFull ? '13' : '12'}
                fontWeight="800"
                fill={isFull ? '#FFFFFF' : isDark ? '#CBD5E1' : '#64748B'}
                style={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  filter: isFull ? 'drop-shadow(0 1px 2px rgba(0,0,0,0.4))' : undefined,
                }}
              >
                {hasTarget ? pctFormatted : '-'}
              </text>
            )}
          </g>
        </svg>
      </div>

      {/* Prominent Percentage + Numeric Breakdown */}
      <div className="w-full text-center mt-0.5 space-y-0.5">
        <div className={`font-mono text-lg font-extrabold leading-tight tabular-nums ${palette.text}`}>
          {hasTarget ? pctFormatted : '-'}
        </div>
        <div
          className={`font-mono text-[11px] tabular-nums ${
            isDark ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          <span className={`font-bold ${isDark ? 'text-white' : 'text-[#102A43]'}`}>
            {actual.toLocaleString()}
          </span>
          {' / '}
          <span>{hasTarget ? denominator.toLocaleString() : '-'}</span> {unitLabel}
        </div>
        {targetBars !== undefined && targetPct < 100 && hasTarget && (
          <div
            className={`text-[10px] font-semibold tabular-nums ${
              isDark ? 'text-emerald-300' : 'text-emerald-700'
            }`}
          >
            Target {targetPct}%: {targetBars.toLocaleString()} {unitLabel}
          </div>
        )}
        {extraNote && !targetBars && (
          <div
            className={`text-[10px] line-clamp-1 ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {extraNote}
          </div>
        )}
      </div>

      {/* Hover Detail Tooltip */}
      {hovered && (
        <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 min-w-[175px] rounded-lg bg-[#102A43] text-white px-3 py-2 text-[11px] shadow-xl border border-white/15">
          <div className="font-bold text-white">{label}</div>
          {subLabel && <div className="text-sky-200 text-[10px]">{subLabel}</div>}
          <div className="font-mono mt-1 tabular-nums">
            {hasTarget ? `${pctFormatted} (${actual.toLocaleString()} / ${denominator.toLocaleString()} ${unitLabel})` : `${actual.toLocaleString()} ${unitLabel}`}
          </div>
          {typeof targetBars === 'number' && hasTarget && targetPct < 100 && (
            <div className="text-emerald-300 text-[10px] font-mono">
              Target {targetPct}%: {targetBars.toLocaleString()} {unitLabel}
            </div>
          )}
          <div className="text-[10px] mt-0.5 text-slate-300">
            {!hasTarget
              ? 'Belum ada target / data shift'
              : met
              ? 'Status: Target Tercapai'
              : belowHalf
              ? `Status: Di Bawah ${targetPct / 2}%`
              : `Status: Belum Target (${targetPct}%)`}
          </div>
        </div>
      )}
    </div>
  );
}
