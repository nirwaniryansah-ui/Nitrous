import JSZip from 'jszip';

export type PptIconKey =
  | 'shield'
  | 'rocket'
  | 'target'
  | 'users'
  | 'layers'
  | 'globe'
  | 'fileText'
  | 'warning'
  | 'lightbulb'
  | 'checkCircle'
  | 'clock'
  | 'chartBar'
  | 'award'
  | 'cpu'
  | 'lock'
  | 'cloud'
  | 'wifiOff'
  | 'history'
  | 'wrench'
  | 'truck'
  | 'building'
  | 'compass'
  | 'sparkles'
  | 'video'
  | 'zap'
  | 'clipboard'
  | 'trophy'
  | 'settings'
  | 'arrowRight'
  | 'checkShield'
  | 'database'
  | 'eye'
  | 'trendingUp'
  | 'factory'
  | 'hardHat';

export type PptTransitionType =
  | 'fade'
  | 'fadeBlk'
  | 'pushRight'
  | 'pushUp'
  | 'wipeRight'
  | 'wipeLeft'
  | 'coverRight'
  | 'coverUp'
  | 'splitVert'
  | 'splitHorz'
  | 'circle'
  | 'diamond';

export interface SlideMotionConfig {
  transition: PptTransitionType;
  speed?: 'slow' | 'med' | 'fast';
}

// Clean Lucide-compatible 24x24 SVG strokes/primitives for crisp glassmorphic PPTX icon badges
const ICON_PATHS: Record<PptIconKey, string[]> = {
  shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  checkShield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'M9 12l2 2 4-4'],
  rocket: [
    'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z',
    'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z',
    'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0',
    'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
  ],
  target: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
    'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z',
    'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  ],
  users: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    'M22 21v-2a4 4 0 0 0-3-3.87',
    'M16 3.13a4 4 0 0 1 0 7.75',
  ],
  layers: ['M12 2L2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'],
  globe: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
    'M2 12h20',
    'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
  ],
  fileText: [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
    'M14 2v6h6',
    'M16 13H8',
    'M16 17H8',
    'M10 9H8',
  ],
  warning: [
    'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
    'M12 9v4',
    'M12 17h.01',
  ],
  lightbulb: [
    'M9 18h6',
    'M10 22h4',
    'M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z',
  ],
  checkCircle: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'M22 4L12 14.01l-3-3'],
  clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
  chartBar: ['M3 3v18h18', 'M18 17V9', 'M13 17V5', 'M8 17v-3'],
  award: ['M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M8.21 13.89L7 23l5-3 5 3-1.21-9.12'],
  cpu: [
    'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    'M9 9h6v6H9z',
    'M9 1v3',
    'M15 1v3',
    'M9 20v3',
    'M15 20v3',
    'M20 9h3',
    'M20 14h3',
    'M1 9h3',
    'M1 14h3',
  ],
  lock: [
    'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
    'M7 11V7a5 5 0 0 1 10 0v4',
  ],
  cloud: ['M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z'],
  wifiOff: [
    'M1 1l22 22',
    'M16.72 11.06A10.94 10.94 0 0 1 19 12.55',
    'M5 12.55a10.94 10.94 0 0 1 5.17-2.39',
    'M10.71 5.05A16 16 0 0 1 22.58 9',
    'M1.42 9a15.91 15.91 0 0 1 4.7-2.88',
    'M8.53 16.11a6 6 0 0 1 6.95 0',
    'M12 20h.01',
  ],
  history: [
    'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8',
    'M3 3v5h5',
    'M12 7v5l4 2',
  ],
  wrench: [
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  ],
  truck: [
    'M1 3h15v13H1z',
    'M16 8h4l3 3v5h-7V8z',
    'M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    'M18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  ],
  building: [
    'M4 2h16a1 1 0 0 1 1 1v19H3V3a1 1 0 0 1 1-1z',
    'M9 22v-4h6v4',
    'M8 6h.01',
    'M16 6h.01',
    'M12 6h.01',
    'M12 10h.01',
    'M16 10h.01',
    'M8 10h.01',
    'M12 14h.01',
    'M16 14h.01',
    'M8 14h.01',
  ],
  compass: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
    'M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z',
  ],
  sparkles: [
    'M12 3l1.8 4.9L19 9.7l-4.2 3.1 1.4 5.2L12 15l-4.2 3 1.4-5.2L5 9.7l5.2-1.8L12 3z',
    'M19 3l.7 1.8L21.5 5.5l-1.8.7L19 8l-.7-1.8-1.8-.7 1.8-.7L19 3z',
  ],
  video: [
    'M23 7l-7 5 7 5V7z',
    'M3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  ],
  zap: ['M13 2L3 14h9l-1 8 10-12h-9l1-8z'],
  clipboard: [
    'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2',
    'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
    'M9 12l2 2 4-4',
  ],
  trophy: [
    'M6 9H4.5a2.5 2.5 0 0 1 0-5H6',
    'M18 9h1.5a2.5 2.5 0 0 0 0-5H18',
    'M4 22h16',
    'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22',
    'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22',
    'M18 2H6v7a6 6 0 0 0 12 0V2z',
  ],
  settings: [
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  ],
  arrowRight: ['M5 12h14', 'M13 5l7 7-7 7'],
  database: [
    'M12 8c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3z',
    'M21 12c0 1.66-4 3-9 3s-9-1.34-9-3',
    'M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5',
  ],
  eye: [
    'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z',
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  ],
  trendingUp: ['M23 6l-9.5 9.5-5-5L1 18', 'M17 6h6v6'],
  factory: ['M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4H2v16z'],
  hardHat: [
    'M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z',
    'M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5',
    'M4 15v-3a6 6 0 0 1 6-6',
    'M14 6a6 6 0 0 1 6 6v3',
  ],
};

const iconCache = new Map<string, string>();

function normalizeHex(hex: string): string {
  return hex.startsWith('#') ? hex : `#${hex}`;
}

function adjustBrightness(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Renders a crisp 200x200 glassmorphic vector badge icon PNG for embedding in PowerPoint slides.
 * Uses pure browser Canvas2D + Path2D for 100% compatibility across PowerPoint, WPS, Keynote, and LibreOffice.
 */
export function renderPptIconPng(
  icon: PptIconKey,
  bgHex: string,
  options: { shape?: 'squircle' | 'circle'; strokeHex?: string; size?: number; bare?: boolean } = {}
): string | undefined {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') {
    return undefined;
  }

  const shape = options.shape ?? 'squircle';
  const strokeHex = options.strokeHex ?? '#FFFFFF';
  const size = options.size ?? 192;
  const bare = options.bare ?? false;
  const key = `${icon}|${bgHex}|${shape}|${strokeHex}|${size}|${bare ? 1 : 0}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const pad = size * 0.08;
  const inner = size - pad * 2;
  const cx = size / 2;
  const cy = size / 2;

  if (!bare) {
    // Soft shadow under badge
    ctx.save();
    ctx.shadowColor = 'rgba(11, 29, 46, 0.28)';
    ctx.shadowBlur = size * 0.08;
    ctx.shadowOffsetY = size * 0.035;

    const grad = ctx.createLinearGradient(pad, pad, size - pad, size - pad);
    grad.addColorStop(0, adjustBrightness(bgHex, 1.24));
    grad.addColorStop(0.55, normalizeHex(bgHex));
    grad.addColorStop(1, adjustBrightness(bgHex, 0.78));

    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(cx, cy, inner / 2, 0, Math.PI * 2);
    } else {
      const r = inner * 0.27;
      ctx.roundRect(pad, pad, inner, inner, r);
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Subtle crisp glass rim
    ctx.save();
    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(cx, cy, inner / 2 - 1.5, 0, Math.PI * 2);
    } else {
      const r = inner * 0.265;
      ctx.roundRect(pad + 1.5, pad + 1.5, inner - 3, inner - 3, r);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = Math.max(2, size * 0.018);
    ctx.stroke();

    // Glossy top crescent highlight
    ctx.clip();
    const gloss = ctx.createLinearGradient(0, pad, 0, cy + inner * 0.1);
    gloss.addColorStop(0, 'rgba(255,255,255,0.34)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    ctx.beginPath();
    ctx.ellipse(cx, pad + inner * 0.18, inner * 0.62, inner * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw crisp centered vector icon
  const paths = ICON_PATHS[icon] || ICON_PATHS.sparkles;
  const iconBox = bare ? size * 0.78 : inner * 0.56;
  const scale = iconBox / 24;
  const ox = (size - iconBox) / 2;
  const oy = (size - iconBox) / 2;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = normalizeHex(strokeHex);
  ctx.lineWidth = bare ? 2.6 : 2.25;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const d of paths) {
    const p = new Path2D(d);
    ctx.stroke(p);
  }
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  iconCache.set(key, dataUrl);
  return dataUrl;
}

/**
 * Generates a subtle translucent glowing orb / ring PNG for atmospheric motion accents.
 */
export function renderGlowOrbPng(hex: string, size = 220, ringOnly = false): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const key = `orb|${hex}|${size}|${ringOnly ? 1 : 0}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const c = size / 2;

  if (ringOnly) {
    ctx.beginPath();
    ctx.arc(c, c, size * 0.42, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.32)`;
    ctx.lineWidth = Math.max(3, size * 0.025);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(c, c, size * 0.31, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.18)`;
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = Math.max(2, size * 0.015);
    ctx.stroke();
  } else {
    const grad = ctx.createRadialGradient(c, c, size * 0.02, c, c, size * 0.48);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.38)`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},0.12)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const dataUrl = canvas.toDataURL('image/png');
  iconCache.set(key, dataUrl);
  return dataUrl;
}

// ==================== OOXML SLIDE TRANSITIONS ====================

function buildTransitionXml(config: SlideMotionConfig): string {
  const spd = config.speed ?? 'med';
  let inner = '<p:fade thruBlk="0"/>';

  switch (config.transition) {
    case 'fade':
      inner = '<p:fade thruBlk="0"/>';
      break;
    case 'fadeBlk':
      inner = '<p:fade thruBlk="1"/>';
      break;
    case 'pushRight':
      inner = '<p:push dir="r"/>';
      break;
    case 'pushUp':
      inner = '<p:push dir="u"/>';
      break;
    case 'wipeRight':
      inner = '<p:wipe dir="r"/>';
      break;
    case 'wipeLeft':
      inner = '<p:wipe dir="l"/>';
      break;
    case 'coverRight':
      inner = '<p:cover dir="r"/>';
      break;
    case 'coverUp':
      inner = '<p:cover dir="u"/>';
      break;
    case 'splitVert':
      inner = '<p:split orient="vert" dir="out"/>';
      break;
    case 'splitHorz':
      inner = '<p:split orient="horz" dir="out"/>';
      break;
    case 'circle':
      inner = '<p:circle/>';
      break;
    case 'diamond':
      inner = '<p:diamond/>';
      break;
  }

  return `<p:transition spd="${spd}" advClick="1">${inner}</p:transition>`;
}

// Default choreography across all 13 slides for executive variety
export const DEFAULT_SLIDE_TRANSITIONS: SlideMotionConfig[] = [
  { transition: 'fade', speed: 'slow' },       // Slide 1: Cover
  { transition: 'pushRight', speed: 'med' },   // Slide 2: Challenges
  { transition: 'wipeRight', speed: 'med' },   // Slide 3: 5 Goals
  { transition: 'coverRight', speed: 'med' },  // Slide 4: Prompt Strategy
  { transition: 'splitVert', speed: 'med' },   // Slide 5: Master Prompt
  { transition: 'pushUp', speed: 'med' },      // Slide 6: Roadmap 6 Steps
  { transition: 'wipeLeft', speed: 'med' },    // Slide 7: Modules 1/2
  { transition: 'coverUp', speed: 'med' },     // Slide 8: Modules 2/2
  { transition: 'fade', speed: 'med' },        // Slide 9: RBAC & Security
  { transition: 'pushRight', speed: 'med' },   // Slide 10: Employee Benefits
  { transition: 'wipeRight', speed: 'med' },   // Slide 11: Company Benefits
  { transition: 'splitHorz', speed: 'med' },   // Slide 12: Integration Map
  { transition: 'fadeBlk', speed: 'slow' },    // Slide 13: Closing
];

// ==================== OOXML SHAPE/ICON ANIMATIONS ====================

interface NamedShapeRef {
  spid: string;
  name: string;
  order: number;
}

type AnimKind =
  | 'hero_title'
  | 'logo_in'
  | 'stat_pop'
  | 'slide_in'
  | 'card_3d'
  | 'icon_float'
  | 'icon_pulse'
  | 'icon_rock'
  | 'icon_spin'
  | 'arrow_slide'
  | 'badge_pulse'
  | 'orb_float';

function classifyAnimKind(name: string): AnimKind | null {
  if (name.startsWith('anim_hero_title')) return 'hero_title';
  if (name.startsWith('anim_logo_in')) return 'logo_in';
  if (name.startsWith('anim_stat_pop')) return 'stat_pop';
  if (name.startsWith('anim_slide_in')) return 'slide_in';
  if (name.startsWith('anim_card_3d')) return 'card_3d';
  if (name.startsWith('anim_icon_float')) return 'icon_float';
  if (name.startsWith('anim_icon_pulse')) return 'icon_pulse';
  if (name.startsWith('anim_icon_rock')) return 'icon_rock';
  if (name.startsWith('anim_icon_spin')) return 'icon_spin';
  if (name.startsWith('anim_arrow_slide')) return 'arrow_slide';
  if (name.startsWith('anim_badge_pulse')) return 'badge_pulse';
  if (name.startsWith('anim_orb_float')) return 'orb_float';
  return null;
}

function extractNamedAnimatedShapes(slideXml: string): NamedShapeRef[] {
  const results: NamedShapeRef[] = [];
  const seen = new Set<string>();
  const cNvPrRegex = /<p:cNvPr\b([^>]*?)\/?>/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = cNvPrRegex.exec(slideXml)) !== null) {
    const attrs = match[1];
    const idMatch = attrs.match(/\bid="(\d+)"/);
    const nameMatch = attrs.match(/\bname="([^"]+)"/);
    if (!idMatch || !nameMatch) continue;
    const spid = idMatch[1];
    const name = nameMatch[1];
    if (!classifyAnimKind(name)) continue;
    if (seen.has(spid)) continue;
    seen.add(spid);
    results.push({ spid, name, order: idx++ });
  }

  return results;
}

function buildTimingXml(shapes: NamedShapeRef[]): string {
  if (shapes.length === 0) return '';

  let nextId = 4; // 1=tmRoot, 2=mainSeq, 3=autoClickPar
  const alloc = () => nextId++;

  const entranceNodes: string[] = [];
  const loopNodes: string[] = [];
  const bldEntries: string[] = [];

  // Stagger counters per group for crisp, quick choreography (~1.2s total entrance)
  let cardIdx = 0;
  let iconIdx = 0;
  let statIdx = 0;
  let arrowIdx = 0;
  let orbIdx = 0;

  for (const ref of shapes) {
    const kind = classifyAnimKind(ref.name);
    if (!kind) continue;

    const spid = ref.spid;

    // Register shape in build list so PowerPoint Animation Pane stays clean
    bldEntries.push(`<p:bldP spid="${spid}" grpId="0" animBg="1"/>`);

    // Helper: Fade + Visibility entrance (guaranteed visible once triggered)
    const addFadeEntrance = (delayMs: number, durMs: number, withRise = false, withScalePop = false) => {
      const outerParId = alloc();
      const setId = alloc();
      const fadeId = alloc();

      const behaviors: string[] = [
        `<p:set><p:cBhvr><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`,
        `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${fadeId}" dur="${durMs}" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animEffect>`,
      ];

      if (withRise) {
        const riseId = alloc();
        behaviors.push(
          `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${riseId}" dur="${Math.round(durMs * 1.12)}" decel="60000" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="#ppt_y+0.035"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>`
        );
      }

      if (withScalePop) {
        const scaleId = alloc();
        behaviors.push(
          `<p:animScale><p:cBhvr><p:cTn id="${scaleId}" dur="${durMs}" decel="55000" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr><p:from x="65000" y="65000"/><p:to x="100000" y="100000"/></p:animScale>`
        );
      }

      const presetId = withScalePop ? 23 : withRise ? 2 : 10;
      const presetSubtype = withRise ? 4 : 0;

      entranceNodes.push(
        `<p:par><p:cTn id="${outerParId}" presetID="${presetId}" presetClass="entr" presetSubtype="${presetSubtype}" fill="hold" grpId="0" nodeType="withEffect"><p:stCondLst><p:cond delay="${delayMs}"/></p:stCondLst><p:childTnLst>${behaviors.join('')}</p:childTnLst></p:cTn></p:par>`
      );
    };

    // Helper: Continuous gentle vertical float loop
    const addFloatLoop = (startDelayMs: number, durMs: number, amplitude: number) => {
      const parId = alloc();
      const motId = alloc();
      const path = `M 0 0 L 0 -${amplitude.toFixed(4)} E`;
      loopNodes.push(
        `<p:par><p:cTn id="${parId}" presetID="0" presetClass="path" presetSubtype="0" fill="hold" grpId="0" nodeType="withEffect"><p:stCondLst><p:cond delay="${startDelayMs}"/></p:stCondLst><p:childTnLst><p:animMotion origin="layout" path="${path}" pathEditMode="relative" ptsTypes="AA"><p:cBhvr><p:cTn id="${motId}" dur="${durMs}" autoRev="1" repeatCount="indefinite" accel="45000" decel="45000" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animMotion></p:childTnLst></p:cTn></p:par>`
      );
    };

    // Helper: Continuous gentle breathing pulse loop
    const addPulseLoop = (startDelayMs: number, durMs: number, scalePctThousandths: number) => {
      const parId = alloc();
      const sclId = alloc();
      loopNodes.push(
        `<p:par><p:cTn id="${parId}" presetID="26" presetClass="emph" presetSubtype="0" fill="hold" grpId="0" nodeType="withEffect"><p:stCondLst><p:cond delay="${startDelayMs}"/></p:stCondLst><p:childTnLst><p:animScale><p:cBhvr><p:cTn id="${sclId}" dur="${durMs}" autoRev="1" repeatCount="indefinite" accel="45000" decel="45000" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr><p:by x="${scalePctThousandths}" y="${scalePctThousandths}"/></p:animScale></p:childTnLst></p:cTn></p:par>`
      );
    };

    // Helper: Continuous gentle rocking / swaying loop (angles in 60,000ths of degree)
    const addRockLoop = (startDelayMs: number, durMs: number, degrees = 7) => {
      const parId = alloc();
      const rotId = alloc();
      const by = Math.round(degrees * 60000);
      loopNodes.push(
        `<p:par><p:cTn id="${parId}" presetID="32" presetClass="emph" presetSubtype="0" fill="hold" grpId="0" nodeType="withEffect"><p:stCondLst><p:cond delay="${startDelayMs}"/></p:stCondLst><p:childTnLst><p:animRot by="${by}"><p:cBhvr><p:cTn id="${rotId}" dur="${durMs}" autoRev="1" repeatCount="indefinite" accel="40000" decel="40000" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animRot></p:childTnLst></p:cTn></p:par>`
      );
    };

    // Helper: Continuous slow smooth spin (360 degrees)
    const addSpinLoop = (startDelayMs: number, durMs: number) => {
      const parId = alloc();
      const rotId = alloc();
      loopNodes.push(
        `<p:par><p:cTn id="${parId}" presetID="8" presetClass="emph" presetSubtype="0" fill="hold" grpId="0" nodeType="withEffect"><p:stCondLst><p:cond delay="${startDelayMs}"/></p:stCondLst><p:childTnLst><p:animRot by="21600000"><p:cBhvr><p:cTn id="${rotId}" dur="${durMs}" repeatCount="indefinite" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animRot></p:childTnLst></p:cTn></p:par>`
      );
    };

    // Helper: Continuous horizontal glide nudge for flow arrows
    const addArrowSlideLoop = (startDelayMs: number, durMs: number, distance = 0.011) => {
      const parId = alloc();
      const motId = alloc();
      const path = `M 0 0 L ${distance.toFixed(4)} 0 E`;
      loopNodes.push(
        `<p:par><p:cTn id="${parId}" presetID="0" presetClass="path" presetSubtype="0" fill="hold" grpId="0" nodeType="withEffect"><p:stCondLst><p:cond delay="${startDelayMs}"/></p:stCondLst><p:childTnLst><p:animMotion origin="layout" path="${path}" pathEditMode="relative" ptsTypes="AA"><p:cBhvr><p:cTn id="${motId}" dur="${durMs}" autoRev="1" repeatCount="indefinite" accel="30000" decel="30000" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animMotion></p:childTnLst></p:cTn></p:par>`
      );
    };

    switch (kind) {
      case 'hero_title':
        addFadeEntrance(120, 620, true, false);
        break;
      case 'logo_in':
        addFadeEntrance(80, 480, false, true);
        break;
      case 'stat_pop': {
        const d = 280 + statIdx++ * 110;
        addFadeEntrance(d, 440, false, true);
        break;
      }
      case 'slide_in': {
        const d = 160 + (cardIdx++ % 6) * 95;
        addFadeEntrance(d, 480, true, false);
        break;
      }
      case 'card_3d':
        addFadeEntrance(240, 580, false, true);
        addFloatLoop(900, 2600, 0.014);
        break;
      case 'icon_float': {
        const d = 180 + (iconIdx++ % 8) * 85;
        addFadeEntrance(d, 400, false, true);
        addFloatLoop(d + 480 + (iconIdx % 3) * 180, 2100 + (iconIdx % 2) * 300, 0.011);
        break;
      }
      case 'icon_pulse': {
        const d = 200 + (iconIdx++ % 8) * 85;
        addFadeEntrance(d, 400, false, true);
        addPulseLoop(d + 480 + (iconIdx % 3) * 160, 1450 + (iconIdx % 2) * 250, 111000);
        break;
      }
      case 'icon_rock': {
        const d = 200 + (iconIdx++ % 8) * 85;
        addFadeEntrance(d, 420, false, true);
        addRockLoop(d + 500, 1250 + (iconIdx % 3) * 200, 8);
        break;
      }
      case 'icon_spin': {
        const d = 220 + (iconIdx++ % 8) * 85;
        addFadeEntrance(d, 450, false, true);
        addSpinLoop(d + 500, 8500);
        break;
      }
      case 'arrow_slide': {
        const d = 320 + arrowIdx++ * 120;
        addFadeEntrance(d, 380, false, true);
        addArrowSlideLoop(d + 420, 880, 0.012);
        break;
      }
      case 'badge_pulse':
        addFadeEntrance(420, 480, false, false);
        addPulseLoop(980, 1900, 103000);
        break;
      case 'orb_float': {
        const d = 100 + orbIdx++ * 150;
        addFloatLoop(d, 3600 + (orbIdx % 2) * 700, 0.016);
        break;
      }
    }
  }

  const allChildren = [...entranceNodes, ...loopNodes].join('');
  if (!allChildren) return '';

  return (
    `<p:timing>` +
      `<p:tnLst>` +
        `<p:par>` +
          `<p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot">` +
            `<p:childTnLst>` +
              `<p:seq concurrent="1" nextAc="seek">` +
                `<p:cTn id="2" dur="indefinite" nodeType="mainSeq">` +
                  `<p:childTnLst>` +
                    `<p:par>` +
                      `<p:cTn id="3" fill="hold">` +
                        `<p:stCondLst>` +
                          `<p:cond delay="indefinite"/>` +
                          `<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>` +
                        `</p:stCondLst>` +
                        `<p:childTnLst>${allChildren}</p:childTnLst>` +
                      `</p:cTn>` +
                    `</p:par>` +
                  `</p:childTnLst>` +
                `</p:cTn>` +
                `<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>` +
                `<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>` +
              `</p:seq>` +
            `</p:childTnLst>` +
          `</p:cTn>` +
        `</p:par>` +
      `</p:tnLst>` +
      `<p:bldLst>${bldEntries.join('')}</p:bldLst>` +
    `</p:timing>`
  );
}

/**
 * Injects real native PowerPoint slide transitions (<p:transition>) and shape/icon animations (<p:timing>)
 * into a generated .pptx ArrayBuffer while preserving strict ECMA-376 element order.
 */
export async function enhancePptxWithTransitionsAndAnimations(
  rawBuffer: ArrayBuffer,
  slideConfigs: SlideMotionConfig[] = DEFAULT_SLIDE_TRANSITIONS
): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(rawBuffer);

  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml$/)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml$/)?.[1] || '0', 10);
      return na - nb;
    });

  for (const slidePath of slidePaths) {
    const file = zip.file(slidePath);
    if (!file) continue;
    let xml = await file.async('string');

    const slideNum = parseInt(slidePath.match(/slide(\d+)\.xml$/)?.[1] || '1', 10);
    const config =
      slideConfigs[(slideNum - 1) % slideConfigs.length] || { transition: 'fade', speed: 'med' };

    // Remove any existing transition / timing blocks to guarantee zero duplication
    xml = xml.replace(/<p:transition\b[^>]*\/>/g, '');
    xml = xml.replace(/<p:transition\b[\s\S]*?<\/p:transition>/g, '');
    xml = xml.replace(/<p:timing\b[\s\S]*?<\/p:timing>/g, '');

    const transitionXml = buildTransitionXml(config);
    const animatedShapes = extractNamedAnimatedShapes(xml);
    const timingXml = buildTimingXml(animatedShapes);
    const injection = `${transitionXml}${timingXml}`;

    // Strict ECMA-376 CT_Slide order: cSld -> clrMapOvr? -> transition? -> timing? -> extLst?
    if (xml.includes('<p:extLst')) {
      xml = xml.replace('<p:extLst', `${injection}<p:extLst`);
    } else if (xml.includes('</p:sld>')) {
      xml = xml.replace('</p:sld>', `${injection}</p:sld>`);
    }

    zip.file(slidePath, xml);
  }

  return await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}
