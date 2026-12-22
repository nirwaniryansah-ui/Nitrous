import PptxGenJS from 'pptxgenjs';
import {
  DEFAULT_SLIDE_TRANSITIONS,
  enhancePptxWithTransitionsAndAnimations,
  renderGlowOrbPng,
  renderPptIconPng,
  type PptIconKey,
} from './pptxMotionAndIcons';

export interface PptAssetMap {
  bgDark?: string;
  bgLight?: string;
  logoTtri?: string;
  logoImip?: string;
  cardHero3d?: string;
  cardThumbsup?: string;
  cardAlarmed?: string;
  cardIdea?: string;
  cardPointleft?: string;
  cardPointdown?: string;
  cardConfident?: string;
  cardStopx?: string;
  cardWave?: string;
}

export interface InnovationPptxOptions {
  lang?: 'id' | 'zh';
  stats?: {
    totalPersonel: number;
    prestasiCount: number;
    pelanggaranCount: number;
    activeFollowUps: number;
  };
  assets?: PptAssetMap;
}

const PPT_ASSET_FILES: Record<keyof PptAssetMap, string> = {
  bgDark: '/assets/ppt/bg_dark.jpg',
  bgLight: '/assets/ppt/bg_light.jpg',
  logoTtri: '/assets/ppt/logo_ttri.png',
  logoImip: '/assets/ppt/logo_imip.png',
  cardHero3d: '/assets/ppt/card_hero_3d.png',
  cardThumbsup: '/assets/ppt/card_thumbsup.png',
  cardAlarmed: '/assets/ppt/card_alarmed.png',
  cardIdea: '/assets/ppt/card_idea.png',
  cardPointleft: '/assets/ppt/card_pointleft.png',
  cardPointdown: '/assets/ppt/card_pointdown.png',
  cardConfident: '/assets/ppt/card_confident.png',
  cardStopx: '/assets/ppt/card_stopx.png',
  cardWave: '/assets/ppt/card_wave.png',
};

let cachedAssets: PptAssetMap | null = null;

async function fetchAsDataUrl(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

export async function loadBrowserPptAssets(): Promise<PptAssetMap> {
  if (cachedAssets) return cachedAssets;
  const entries = Object.entries(PPT_ASSET_FILES) as Array<[keyof PptAssetMap, string]>;
  const results = await Promise.all(
    entries.map(async ([key, url]) => [key, await fetchAsDataUrl(url)] as const)
  );
  const map: PptAssetMap = {};
  for (const [key, data] of results) {
    if (data) map[key] = data;
  }
  cachedAssets = map;
  return map;
}

const COLORS = {
  navy: '102A43',
  navyDark: '0B1D2E',
  blue: '2563A6',
  sky: '38BDF8',
  skyLight: 'E0F2FE',
  skyBorder: 'BAE6FD',
  surface: 'F4F7FB',
  white: 'FFFFFF',
  slateText: '334155',
  slateZh: '1E4E79',
  slateMuted: '64748B',
  slateBorder: 'CBD5E1',
  emerald: '059669',
  emeraldBg: 'ECFDF5',
  emeraldBorder: 'A7F3D0',
  amber: 'D97706',
  amberBg: 'FFFBEB',
  red: 'B91C1C',
  indigo: '4338CA',
  teal: '0F766E',
};

const FONT = 'Calibri';

let animSeqCounter = 0;
function resetAnimCounter() {
  animSeqCounter = 0;
}
function nextAnimName(prefix: string): string {
  return `${prefix}_${++animSeqCounter}`;
}

type IconMotionKind = 'anim_icon_float' | 'anim_icon_pulse' | 'anim_icon_rock' | 'anim_icon_spin';

function addAnimatedIcon(
  slide: PptxGenJS.Slide,
  icon: PptIconKey,
  bgHex: string,
  x: number,
  y: number,
  size: number,
  motion: IconMotionKind = 'anim_icon_float',
  shape: 'squircle' | 'circle' = 'squircle'
) {
  const objName = nextAnimName(motion);
  const data = renderPptIconPng(icon, bgHex, { shape, size: 192 });
  if (data) {
    slide.addImage({
      data,
      x,
      y,
      w: size,
      h: size,
      objectName: objName,
    });
  } else {
    slide.addShape(shape === 'circle' ? 'ellipse' : 'roundRect', {
      x,
      y,
      w: size,
      h: size,
      rectRadius: shape === 'circle' ? undefined : 0.08,
      fill: { color: bgHex },
      line: { color: COLORS.white, width: 1.0 },
      objectName: objName,
    });
  }
}

function addAnimatedArrow(
  slide: PptxGenJS.Slide,
  x: number,
  y: number,
  size: number,
  colorHex: string
) {
  const objName = nextAnimName('anim_arrow_slide');
  const data = renderPptIconPng('arrowRight', colorHex, { bare: true, strokeHex: `#${colorHex}`, size: 128 });
  if (data) {
    slide.addImage({
      data,
      x,
      y,
      w: size,
      h: size,
      objectName: objName,
    });
  } else {
    slide.addText('▶', {
      x,
      y,
      w: size,
      h: size,
      fontFace: FONT,
      fontSize: 13,
      bold: true,
      color: colorHex,
      align: 'center',
      valign: 'middle',
      objectName: objName,
    });
  }
}

function addFloatingOrb(
  slide: PptxGenJS.Slide,
  hex: string,
  x: number,
  y: number,
  size: number,
  ringOnly = false
) {
  const data = renderGlowOrbPng(hex, 220, ringOnly);
  if (!data) return;
  slide.addImage({
    data,
    x,
    y,
    w: size,
    h: size,
    objectName: nextAnimName('anim_orb_float'),
  });
}

function addDualLogoPill(
  slide: PptxGenJS.Slide,
  assets: PptAssetMap,
  x: number,
  y: number,
  h: number,
  showTextLabel: boolean
) {
  const pillW = showTextLabel ? 3.92 : 2.68;
  slide.addShape('roundRect', {
    x,
    y,
    w: pillW,
    h,
    rectRadius: 0.1,
    fill: { color: COLORS.white },
    line: { color: COLORS.slateBorder, width: 0.75 },
    shadow: { type: 'outer', color: '0F172A', blur: 6, offset: 2, angle: 90, opacity: 0.14 },
    objectName: showTextLabel ? nextAnimName('anim_logo_in') : undefined,
  });

  // PT. TTRI Logo + label
  if (assets.logoTtri) {
    const iconSize = h * 0.72;
    slide.addImage({
      data: assets.logoTtri,
      x: x + 0.14,
      y: y + (h - iconSize) / 2,
      w: iconSize * 1.12,
      h: iconSize,
    });
    if (showTextLabel) {
      slide.addText('PT. TTRI', {
        x: x + 0.14 + iconSize * 1.12 + 0.06,
        y,
        w: 0.96,
        h,
        fontFace: FONT,
        fontSize: 10.5,
        bold: true,
        color: COLORS.navy,
        valign: 'middle',
      });
    } else {
      slide.addText('TTRI', {
        x: x + 0.12 + iconSize * 1.12 + 0.03,
        y,
        w: 0.52,
        h,
        fontFace: FONT,
        fontSize: 8.6,
        bold: true,
        color: COLORS.navy,
        valign: 'middle',
      });
    }
  }

  // Divider
  const divX = showTextLabel ? x + 1.82 : x + 1.12;
  slide.addShape('rect', {
    x: divX,
    y: y + h * 0.2,
    w: 0.015,
    h: h * 0.6,
    fill: { color: COLORS.slateBorder },
    line: { color: COLORS.slateBorder, width: 0 },
  });

  // PT IMIP Official Wordmark Logo
  if (assets.logoImip) {
    const imipH = h * 0.66;
    const imipW = imipH * 2.92;
    slide.addImage({
      data: assets.logoImip,
      x: divX + 0.14,
      y: y + (h - imipH) / 2,
      w: Math.min(imipW, showTextLabel ? 1.82 : 1.32),
      h: imipH,
      sizing: { type: 'contain', w: Math.min(imipW, showTextLabel ? 1.82 : 1.32), h: imipH },
    });
  } else {
    slide.addText('PT IMIP', {
      x: divX + 0.12,
      y,
      w: 1.2,
      h,
      fontFace: FONT,
      fontSize: 9.5,
      bold: true,
      color: '16A34A',
      valign: 'middle',
    });
  }
}

function add3DCardPanel(
  slide: PptxGenJS.Slide,
  cardData: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  badgeColor: string,
  labelId: string,
  labelZh: string
) {
  if (cardData) {
    const imgH = h - 0.62;
    slide.addImage({
      data: cardData,
      x,
      y,
      w,
      h: imgH,
      sizing: { type: 'contain', w, h: imgH },
      objectName: nextAnimName('anim_card_3d'),
    });
  }
  const pillY = y + h - 0.56;
  slide.addShape('roundRect', {
    x: x + 0.12,
    y: pillY,
    w: w - 0.24,
    h: 0.52,
    rectRadius: 0.08,
    fill: { color: badgeColor },
    line: { color: COLORS.white, width: 0.8 },
    shadow: { type: 'outer', color: '0F172A', blur: 5, offset: 2, angle: 90, opacity: 0.18 },
    objectName: nextAnimName('anim_badge_pulse'),
  });
  slide.addText(
    [
      { text: labelId, options: { fontFace: FONT, fontSize: 8.6, bold: true, color: COLORS.white, breakLine: true } },
      { text: labelZh, options: { fontFace: FONT, fontSize: 8.2, color: 'E0F2FE' } },
    ],
    {
      x: x + 0.16,
      y: pillY + 0.03,
      w: w - 0.32,
      h: 0.46,
      align: 'center',
      valign: 'middle',
      lineSpacingMultiple: 1.08,
    }
  );
}

function addHeader(
  slide: PptxGenJS.Slide,
  assets: PptAssetMap,
  kicker: string,
  titleId: string,
  titleZh: string,
  slideNum: number,
  totalSlides: number
) {
  if (assets.bgLight) {
    slide.addImage({
      data: assets.bgLight,
      x: 0,
      y: 0,
      w: 13.333,
      h: 7.5,
    });
  } else {
    slide.background = { color: COLORS.surface };
  }

  // Top accent bar
  slide.addShape('rect', {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.075,
    fill: { color: COLORS.blue },
    line: { color: COLORS.blue, width: 0 },
  });

  // Kicker pill
  slide.addText(kicker, {
    x: 0.58,
    y: 0.18,
    w: 9.0,
    h: 0.24,
    fontFace: FONT,
    fontSize: 9.0,
    bold: true,
    color: COLORS.blue,
  });

  // Subtle atmospheric corner accent orb on content slides
  addFloatingOrb(slide, COLORS.sky, 11.75, 5.4, 2.1, true);

  // Dual title
  slide.addText(
    [
      {
        text: titleId,
        options: { fontFace: FONT, fontSize: 17.5, bold: true, color: COLORS.navy, breakLine: true },
      },
      {
        text: titleZh,
        options: { fontFace: FONT, fontSize: 12.2, bold: true, color: COLORS.slateZh },
      },
    ],
    {
      x: 0.58,
      y: 0.41,
      w: 9.25,
      h: 0.68,
      lineSpacingMultiple: 1.06,
      objectName: nextAnimName('anim_hero_title'),
    }
  );

  // Top-right Official Dual-Logo Badge (PT. TTRI + PT IMIP)
  addDualLogoPill(slide, assets, 10.05, 0.28, 0.62, false);

  // Header divider line
  slide.addShape('rect', {
    x: 0.58,
    y: 1.12,
    w: 12.17,
    h: 0.022,
    fill: { color: COLORS.slateBorder },
    line: { color: COLORS.slateBorder, width: 0 },
  });
  slide.addShape('rect', {
    x: 0.58,
    y: 1.11,
    w: 1.6,
    h: 0.04,
    fill: { color: COLORS.sky },
    line: { color: COLORS.sky, width: 0 },
  });

  // Footer
  slide.addShape('rect', {
    x: 0.58,
    y: 7.05,
    w: 12.17,
    h: 0.015,
    fill: { color: COLORS.slateBorder },
    line: { color: COLORS.slateBorder, width: 0 },
  });

  slide.addText(
    'Blueprint Platform Resmi PT. TTRI · Pilot Divisi QM-GP (Kawasan PT IMIP)   |   PT. TTRI 官方企业平台蓝图 · QM-GP 试点部门',
    {
      x: 0.58,
      y: 7.11,
      w: 10.8,
      h: 0.26,
      fontFace: FONT,
      fontSize: 8.1,
      color: COLORS.slateMuted,
    }
  );

  slide.addShape('roundRect', {
    x: 11.98,
    y: 7.11,
    w: 0.77,
    h: 0.27,
    rectRadius: 0.05,
    fill: { color: COLORS.navy },
    line: { color: COLORS.navy, width: 0 },
  });
  slide.addText(`${slideNum} / ${totalSlides}`, {
    x: 11.98,
    y: 7.11,
    w: 0.77,
    h: 0.27,
    fontFace: FONT,
    fontSize: 8.4,
    bold: true,
    align: 'center',
    valign: 'middle',
    color: COLORS.white,
  });
}

function addCard(
  slide: PptxGenJS.Slide,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor?: string
) {
  slide.addShape('roundRect', {
    x,
    y,
    w,
    h,
    rectRadius: 0.09,
    fill: { color: COLORS.white, transparency: 4 },
    line: { color: COLORS.slateBorder, width: 0.75 },
    shadow: { type: 'outer', color: '0F172A', blur: 6, offset: 2, angle: 90, opacity: 0.08 },
  });
  if (accentColor) {
    slide.addShape('rect', {
      x: x + 0.04,
      y,
      w: w - 0.08,
      h: 0.055,
      fill: { color: accentColor },
      line: { color: accentColor, width: 0 },
    });
  }
}

export function buildInnovationPptx(options: InnovationPptxOptions = {}): PptxGenJS {
  resetAnimCounter();
  const totalSlides = 13;
  const assets = options.assets || {};
  const stats = options.stats || {
    totalPersonel: 53,
    prestasiCount: 0,
    pelanggaranCount: 0,
    activeFollowUps: 0,
  };

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.author = 'Divisi QM-GP PT. TTRI';
  pptx.company = 'PT. TTRI — Kawasan Industri PT IMIP';
  pptx.title = 'Blueprint Platform Terpadu PT. TTRI — QM-GP Intelligence (ID / 中文)';
  pptx.subject =
    'Ringkasan Prompt & Rencana Integrasi Platform Resmi Perusahaan PT. TTRI | PT. TTRI 官方企业平台整合方案';

  // ==================== SLIDE 1: COVER (DARK MODERN + DUAL LOGOS + 3D HERO CARD) ====================
  {
    const s = pptx.addSlide();
    if (assets.bgDark) {
      s.addImage({ data: assets.bgDark, x: 0, y: 0, w: 13.333, h: 7.5 });
    } else {
      s.background = { color: COLORS.navyDark };
    }

    // Left sleek vertical cyan accent strip
    s.addShape('rect', {
      x: 0,
      y: 0,
      w: 0.16,
      h: 7.5,
      fill: { color: COLORS.sky },
      line: { color: COLORS.sky, width: 0 },
    });

    // Atmospheric glowing orbs & rings
    addFloatingOrb(s, COLORS.sky, 7.6, -0.6, 3.6, false);
    addFloatingOrb(s, COLORS.blue, 10.6, 4.4, 3.4, false);
    addFloatingOrb(s, COLORS.sky, 8.2, 0.25, 2.2, true);

    // Top-left Official Dual-Logo Showcase Pill (PT. TTRI & PT IMIP)
    addDualLogoPill(s, assets, 0.72, 0.56, 0.74, true);

    // Theme Badge
    s.addShape('roundRect', {
      x: 0.72,
      y: 1.56,
      w: 7.25,
      h: 0.56,
      rectRadius: 0.08,
      fill: { color: COLORS.blue },
      line: { color: COLORS.sky, width: 0.6 },
      objectName: nextAnimName('anim_slide_in'),
    });
    s.addText(
      [
        {
          text: 'BLUEPRINT PLATFORM RESMI PERUSAHAAN  |  PT. TTRI TERPADU',
          options: { fontFace: FONT, fontSize: 10, bold: true, color: COLORS.white, breakLine: true },
        },
        {
          text: '企业级官方平台整合蓝图  |  面向 PT. TTRI 全员与各部门（中印尼双语版）',
          options: { fontFace: FONT, fontSize: 9.2, color: COLORS.skyLight },
        },
      ],
      { x: 0.9, y: 1.59, w: 6.9, h: 0.5, valign: 'middle' }
    );

    // Hero Title
    s.addText('QM-GP INTELLIGENCE', {
      x: 0.72,
      y: 2.34,
      w: 7.9,
      h: 0.86,
      fontFace: FONT,
      fontSize: 38,
      bold: true,
      color: COLORS.white,
      objectName: nextAnimName('anim_hero_title'),
    });

    s.addText(
      [
        {
          text: 'Platform Digital Terpadu Mutu, K3, Dokumen & SDM — Siap Diintegrasikan ke Seluruh Divisi PT. TTRI',
          options: { fontFace: FONT, fontSize: 14.8, bold: true, color: COLORS.skyLight, breakLine: true },
        },
        {
          text: '质量、安全(K3)、文件与人员协同数字化平台 —— 支持接入公司官方平台覆盖全员',
          options: { fontFace: FONT, fontSize: 12.6, color: 'CBD5E1' },
        },
      ],
      { x: 0.72, y: 3.24, w: 7.8, h: 1.05, lineSpacingMultiple: 1.28 }
    );

    s.addShape('rect', {
      x: 0.72,
      y: 4.44,
      w: 2.4,
      h: 0.055,
      fill: { color: COLORS.sky },
      line: { color: COLORS.sky, width: 0 },
    });

    s.addText(
      [
        {
          text: 'Disusun oleh: Karyawan Divisi QM-GP   |   编制团队：QM-GP 部门员工',
          options: { fontFace: FONT, fontSize: 11.2, bold: true, color: COLORS.white, breakLine: true },
        },
        {
          text: 'PT. TTRI — Kawasan Industri PT IMIP (Area Pemeriksaan Slab Baja)',
          options: { fontFace: FONT, fontSize: 10.6, color: 'CBD5E1', breakLine: true },
        },
        {
          text: 'PT. TTRI — PT IMIP 工业园区（钢坯质量检验区） · Dual Bahasa ID / 中文 · 2026',
          options: { fontFace: FONT, fontSize: 9.8, color: '94A3B8' },
        },
      ],
      { x: 0.72, y: 4.66, w: 7.8, h: 1.12, lineSpacingMultiple: 1.42 }
    );

    // Bottom 4-stat glass strip with animated icons
    const stripStats: Array<{ val: string; id: string; zh: string; icon: PptIconKey; color: string; motion: IconMotionKind }> = [
      { val: `${stats.totalPersonel}`, id: 'Personel Pilot QM-GP', zh: '试点部门员工', icon: 'users', color: COLORS.blue, motion: 'anim_icon_float' },
      { val: '11', id: 'Modul Siap Pakai', zh: '核心功能模块', icon: 'layers', color: COLORS.indigo, motion: 'anim_icon_pulse' },
      { val: '6', id: 'Slide Layar & K3', zh: '看板与安全视频', icon: 'video', color: COLORS.emerald, motion: 'anim_icon_rock' },
      { val: '2', id: 'Bahasa ID | 中文', zh: '实时双语切换', icon: 'globe', color: COLORS.amber, motion: 'anim_icon_spin' },
    ];
    stripStats.forEach((st, i) => {
      const sx = 0.72 + i * 1.94;
      s.addShape('roundRect', {
        x: sx,
        y: 6.02,
        w: 1.82,
        h: 0.94,
        rectRadius: 0.08,
        fill: { color: '153450', transparency: 14 },
        line: { color: COLORS.sky, width: 0.75 },
        objectName: nextAnimName('anim_stat_pop'),
      });
      addAnimatedIcon(s, st.icon, st.color, sx + 0.11, 6.09, 0.38, st.motion, 'circle');
      s.addText(st.val, {
        x: sx + 0.44,
        y: 6.07,
        w: 1.24,
        h: 0.42,
        fontFace: FONT,
        fontSize: 22,
        bold: true,
        color: COLORS.sky,
        align: 'center',
      });
      s.addText(
        [
          { text: st.id, options: { fontFace: FONT, fontSize: 8.6, bold: true, color: COLORS.white, breakLine: true } },
          { text: st.zh, options: { fontFace: FONT, fontSize: 8.0, color: COLORS.skyLight } },
        ],
        { x: sx + 0.06, y: 6.49, w: 1.7, h: 0.42, align: 'center', valign: 'middle' }
      );
    });

    // Right Zone: Floating 3D Employee Hero Card!
    add3DCardPanel(
      s,
      assets.cardHero3d,
      8.78,
      0.72,
      3.92,
      6.16,
      COLORS.blue,
      'INOVATOR DIVISI QM-GP · PT. TTRI',
      'QM-GP 部门一线员工创新代表'
    );
  }

  // ==================== SLIDE 2: LATAR BELAKANG ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '01 · LATAR BELAKANG  /  项目背景',
      'Tantangan Operasional Sebelum Transformasi AI',
      '数字化转型前 QM-GP 部门面临的核心管理痛点',
      2,
      totalSlides
    );

    const challenges: Array<{
      num: string;
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      dId: string;
      dZh: string;
    }> = [
      {
        num: '01',
        color: COLORS.red,
        icon: 'fileText',
        motion: 'anim_icon_rock',
        tId: 'Pencatatan Manual & Tersebar',
        tZh: '手工记录分散且低效',
        dId: 'Laporan inspeksi baja lebar, balok, bulat, kondisi operasional serta catatan prestasi & pelanggaran tersebar di banyak file.',
        dZh: '宽幅钢、型钢、圆钢检验数据、现场运行状况及奖惩记录分散于多个文档表格中，汇总耗时且难以追溯。',
      },
      {
        num: '02',
        color: COLORS.amber,
        icon: 'globe',
        motion: 'anim_icon_spin',
        tId: 'Hambatan Lintas Bahasa',
        tZh: '跨语言管理沟通障碍',
        dId: 'Sebagian pimpinan berasal dari Tiongkok. Laporan satu bahasa memperlambat pemeriksaan, persetujuan & arahan.',
        dZh: '部分高层与主管来自中国，仅印尼语界面增加了审阅、审批及现场工作指令传达的理解成本。',
      },
      {
        num: '03',
        color: COLORS.blue,
        icon: 'lock',
        motion: 'anim_icon_pulse',
        tId: 'Arsip Belum Terkendali',
        tZh: '内部文件缺乏统一管控',
        dId: 'Surat internal, SOP, WI, notulen rapat & foto belum memiliki kode unik, riwayat versi serta alur persetujuan.',
        dZh: '行政公文、SOP/WI、会议纪要及影像资料缺乏统一编码、版本修订历史、审批流与权限隔离。',
      },
      {
        num: '04',
        color: COLORS.indigo,
        icon: 'layers',
        motion: 'anim_icon_float',
        tId: 'Belum Terpadu Lintas Divisi',
        tZh: '跨部门信息孤岛与追溯慢',
        dId: 'Target per-shift, kendala area, prestasi & pelanggaran tim perlu satu platform resmi yang dapat diakses seluruh karyawan.',
        dZh: '各班次目标、现场障碍、团队表彰与违规经过亟需统一官方平台实现全公司透明访问与闭环管理。',
      },
    ];

    challenges.forEach((c, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 0.58 + col * 4.42;
      const y = 1.36 + row * 2.18;
      addCard(s, x, y, 4.2, 1.98, c.color);

      addAnimatedIcon(s, c.icon, c.color, x + 0.18, y + 0.16, 0.54, c.motion, 'squircle');

      s.addText(
        [
          { text: `${c.num} · ${c.tId}`, options: { fontFace: FONT, fontSize: 10.9, bold: true, color: COLORS.navy, breakLine: true } },
          { text: c.tZh, options: { fontFace: FONT, fontSize: 9.5, bold: true, color: c.color } },
        ],
        { x: x + 0.82, y: y + 0.14, w: 3.2, h: 0.56, valign: 'middle' }
      );

      s.addText(
        [
          { text: c.dId, options: { fontFace: FONT, fontSize: 9.0, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 4 } },
          { text: c.dZh, options: { fontFace: FONT, fontSize: 8.6, color: COLORS.slateZh } },
        ],
        { x: x + 0.18, y: y + 0.78, w: 3.84, h: 1.08, lineSpacingMultiple: 1.2 }
      );
    });

    // Bottom takeaway
    s.addShape('roundRect', {
      x: 0.58,
      y: 5.84,
      w: 8.62,
      h: 0.98,
      rectRadius: 0.08,
      fill: { color: COLORS.navy },
      line: { color: COLORS.sky, width: 0.5 },
    });
    s.addText(
      [
        {
          text: 'GAGASAN UTAMA: Satu platform Cloud & AI yang dimulai dari pilot QM-GP dan siap diintegrasikan ke platform resmi PT. TTRI untuk seluruh divisi.',
          options: { fontFace: FONT, fontSize: 9.8, bold: true, color: COLORS.white, breakLine: true, paraSpaceAfter: 3 },
        },
        {
          text: '核心思路：以 QM-GP 为试点打造标准化云端平台，支持接入公司官方系统，服务 PT. TTRI 全体部门与员工。',
          options: { fontFace: FONT, fontSize: 9.2, color: COLORS.skyLight },
        },
      ],
      { x: 0.8, y: 5.92, w: 8.18, h: 0.82, valign: 'middle' }
    );

    // 3D Employee Card (Alarmed — Pain Points)
    add3DCardPanel(
      s,
      assets.cardAlarmed,
      9.46,
      1.36,
      3.28,
      5.46,
      COLORS.red,
      'PERLU SOLUSI CEPAT',
      '亟需数字化解决方案'
    );
  }

  // ==================== SLIDE 3: TUJUAN PROYEK ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '02 · TUJUAN PROYEK  /  项目目标',
      'Lima Tujuan Strategis QM-GP Intelligence',
      'QM-GP 智能管理平台五大战略目标',
      3,
      totalSlides
    );

    const goals: Array<{
      code: string;
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      dId: string;
      dZh: string;
    }> = [
      {
        code: '01',
        color: COLORS.blue,
        icon: 'users',
        motion: 'anim_icon_float',
        tId: 'Digitalisasi SDM & Organisasi',
        tZh: '组织架构与技能数字化',
        dId: 'Struktur resmi QM-GP (Pimpinan, Admin Statistik, Grup A/B/C) & matriks skill 1–5.',
        dZh: '清晰呈现管理层、统计行政与 A/B/C 三个班组架构及 1–5 级技能矩阵。',
      },
      {
        code: '02',
        color: COLORS.navy,
        icon: 'fileText',
        motion: 'anim_icon_rock',
        tId: 'Pusat Dokumen Terkendali',
        tZh: '受控部门文件中心',
        dId: '10 kategori utama khusus GM-GP dengan kode unik, cloud nyata, revisi & approval.',
        dZh: '10 大主分类部门专属文件库，实现云端真实存取、版本控制与审批流。',
      },
      {
        code: '03',
        color: COLORS.emerald,
        icon: 'target',
        motion: 'anim_icon_pulse',
        tId: 'Monitoring Mutu & Evaluasi',
        tZh: '质量监控与客观评估',
        dId: 'Integrasi Inspeksi Harian, Operasi, pisah Prestasi vs Pelanggaran & 8 poin baku.',
        dZh: '打通每日质量检验、运行报告、奖惩分栏管理及 8 项标准条款整改跟进。',
      },
      {
        code: '04',
        color: COLORS.amber,
        icon: 'globe',
        motion: 'anim_icon_spin',
        tId: 'Standarisasi Dwibahasa',
        tZh: '全面双语协同（ID | 中文）',
        dId: 'Ganti bahasa instan untuk menu, catatan, kategori dokumen, 8 poin & mading.',
        dZh: '一键切换简体中文，覆盖菜单、备注、功能说明、文档分类与电子看板。',
      },
      {
        code: '05',
        color: COLORS.indigo,
        icon: 'rocket',
        motion: 'anim_icon_float',
        tId: 'Integrasi Platform Resmi PT. TTRI',
        tZh: '接入公司官方平台全员可用',
        dId: 'Arsitektur modular, RBAC & ekspor standar agar mudah direplikasi dan diakses semua divisi/departemen.',
        dZh: '采用模块化架构与标准权限体系，便于快速推广并整合至 PT. TTRI 官方门户供全体员工使用。',
      },
    ];

    goals.forEach((g, idx) => {
      const y = 1.32 + idx * 1.1;
      addCard(s, 0.58, y, 8.68, 0.96);

      s.addShape('rect', {
        x: 0.58,
        y,
        w: 0.13,
        h: 0.96,
        fill: { color: g.color },
        line: { color: g.color, width: 0 },
      });
      addAnimatedIcon(s, g.icon, g.color, 0.82, y + 0.21, 0.54, g.motion, 'circle');
      s.addText(
        [
          { text: `${g.code} · ${g.tId}`, options: { fontFace: FONT, fontSize: 10.6, bold: true, color: COLORS.navy, breakLine: true } },
          { text: g.tZh, options: { fontFace: FONT, fontSize: 9.2, bold: true, color: g.color } },
        ],
        { x: 1.46, y: y + 0.08, w: 2.74, h: 0.8, valign: 'middle' }
      );
      s.addShape('rect', {
        x: 4.24,
        y: y + 0.18,
        w: 0.015,
        h: 0.6,
        fill: { color: COLORS.slateBorder },
        line: { color: COLORS.slateBorder, width: 0 },
      });
      s.addText(
        [
          { text: g.dId, options: { fontFace: FONT, fontSize: 9.2, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 2 } },
          { text: g.dZh, options: { fontFace: FONT, fontSize: 8.8, color: COLORS.slateZh } },
        ],
        { x: 4.4, y: y + 0.08, w: 4.68, h: 0.8, valign: 'middle', lineSpacingMultiple: 1.16 }
      );
    });

    // 3D Employee Card (Idea)
    add3DCardPanel(
      s,
      assets.cardIdea,
      9.48,
      1.32,
      3.26,
      5.5,
      COLORS.blue,
      '5 TUJUAN STRATEGIS',
      '聚焦五大核心建设目标'
    );
  }

  // ==================== SLIDE 4: STRATEGI PROMPT AI ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '03 · STRATEGI PROMPT AI  /  AI 提示词策略',
      'Rekayasa Prompt Terstruktur untuk Hasil Perusahaan',
      '面向企业级应用的结构化提示词设计方法',
      4,
      totalSlides
    );

    const layers: Array<{ id: string; zh: string; sub: string; color: string; icon: PptIconKey; motion: IconMotionKind }> = [
      { id: '1. KONTEKS DIVISI', zh: '1. 业务背景', sub: 'QM-GP PT. TTRI\n专属部门场景', color: COLORS.navy, icon: 'building', motion: 'anim_icon_float' },
      { id: '2. STRUKTUR FITUR', zh: '2. 功能结构', sub: '10 kategori & 8 poin\n10分类与8条款', color: COLORS.blue, icon: 'layers', motion: 'anim_icon_pulse' },
      { id: '3. KEAMANAN & CLOUD', zh: '3. 安全与云端', sub: 'RBAC & Audit Log\n真实云端存储', color: COLORS.emerald, icon: 'checkShield', motion: 'anim_icon_rock' },
      { id: '4. UX & DWIBAHASA', zh: '4. 体验与双语', sub: 'ID ↔ 简体中文\n全屏看板展示', color: COLORS.amber, icon: 'globe', motion: 'anim_icon_spin' },
    ];

    layers.forEach((l, i) => {
      const x = 0.58 + i * 3.12;
      s.addShape('roundRect', {
        x,
        y: 1.3,
        w: 2.82,
        h: 0.98,
        rectRadius: 0.08,
        fill: { color: l.color },
        line: { color: l.color, width: 0 },
        shadow: { type: 'outer', color: '0F172A', blur: 5, offset: 2, angle: 90, opacity: 0.14 },
        objectName: nextAnimName('anim_slide_in'),
      });
      addAnimatedIcon(s, l.icon, COLORS.sky, x + 0.1, 1.54, 0.48, l.motion, 'circle');
      s.addText(
        [
          { text: l.id, options: { fontFace: FONT, fontSize: 9.2, bold: true, color: COLORS.white, breakLine: true } },
          { text: l.zh, options: { fontFace: FONT, fontSize: 9.0, bold: true, color: COLORS.skyLight, breakLine: true } },
          { text: l.sub, options: { fontFace: FONT, fontSize: 8.1, color: 'E2E8F0' } },
        ],
        { x: x + 0.62, y: 1.35, w: 2.1, h: 0.88, align: 'left', valign: 'middle', lineSpacingMultiple: 1.13 }
      );
      if (i < 3) {
        addAnimatedArrow(s, x + 2.83, 1.64, 0.28, COLORS.blue);
      }
    });

    const rows: PptxGenJS.TableRow[] = [
      [
        { text: 'Tahap / 阶段', options: { bold: true, color: COLORS.white, fill: { color: COLORS.navy }, fontSize: 9.1, align: 'center' } },
        { text: 'Fokus Instruksi (ID / 中文)\n向 AI 下达的核心需求', options: { bold: true, color: COLORS.white, fill: { color: COLORS.navy }, fontSize: 9.1 } },
        { text: 'Hasil Nyata\n落地成果', options: { bold: true, color: COLORS.white, fill: { color: COLORS.navy }, fontSize: 9.1 } },
      ],
      [
        { text: 'Inspeksi & Shift\n班次检验与目标', options: { bold: true, color: COLORS.navy, fontSize: 8.6, align: 'center' } },
        {
          text: 'ID: Deteksi shift otomatis (Pagi/Sore/Malam), target 45% stockpile/shift, PJ & Wakil PJ.\n中文：自动识别早/中/夜班，设定每班 45% 入库目标，记录负责人与副负责人。',
          options: { fontSize: 8.3, color: COLORS.slateText },
        },
        { text: 'Kontrol target real-time.\n实时精准追踪各班次。', options: { fontSize: 8.2, color: COLORS.slateZh } },
      ],
      [
        { text: 'Prestasi & Tim\n团队表彰与违规', options: { bold: true, color: COLORS.navy, fontSize: 8.6, align: 'center' } },
        {
          text: 'ID: Individu/Tim multi-pilih karyawan+ID Card, Tingkat Penghargaan, galeri & baca kronologi.\n中文：支持个人/团队多选工牌录入、表彰级别，部门主页图文点击阅读完整经过。',
          options: { fontSize: 8.3, color: COLORS.slateText },
        },
        { text: 'Transparan & terukur.\n公开透明、可追溯。', options: { fontSize: 8.2, color: COLORS.slateZh } },
      ],
      [
        { text: 'Operasi & Excel\n运行报告与报表', options: { bold: true, color: COLORS.navy, fontSize: 8.6, align: 'center' } },
        {
          text: 'ID: Area baku KM2/G7/G9/G6/GMI, 3 status dampak, ekspor ExcelJS 1 tabel berborder rapi.\n中文：统一现场区域与 3 种影响状态，ExcelJS 导出单表带边框且内容不截断。',
          options: { fontSize: 8.3, color: COLORS.slateText },
        },
        { text: 'Laporan siap direksi.\n管理层即看即用报表。', options: { fontSize: 8.2, color: COLORS.slateZh } },
      ],
      [
        { text: 'Visual, K3 & Dual\n看板、K3 与双语', options: { bold: true, color: COLORS.navy, fontSize: 8.6, align: 'center' } },
        {
          text: 'ID: Tema korporat modern & K3 warna logo PT. TTRI, 6 slide Screen Saver + Video Shisa Kanko.\n中文：融合 PT. TTRI 标志色与 K3 安全背景，6 页全屏轮播含安全教育视频。',
          options: { fontSize: 8.3, color: COLORS.slateText },
        },
        { text: 'Toggle ID | 中文 instan.\n全系统实时中印尼切换。', options: { fontSize: 8.2, color: COLORS.slateZh } },
      ],
    ];

    s.addTable(rows, {
      x: 0.58,
      y: 2.48,
      w: 8.85,
      colW: [1.65, 4.95, 2.25],
      rowH: [0.54, 0.94, 0.94, 0.94, 0.94],
      border: { type: 'solid', pt: 0.7, color: COLORS.slateBorder },
      fill: { color: COLORS.white },
      valign: 'middle',
      margin: 0.06,
    });

    // 3D Employee Card (Pointing Left at Table)
    add3DCardPanel(
      s,
      assets.cardPointleft,
      9.64,
      2.44,
      3.1,
      4.38,
      COLORS.blue,
      'PROMPT TERSTRUKTUR',
      '结构化指令精准落地'
    );
  }

  // ==================== SLIDE 5: MASTER PROMPT BLUEPRINT ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '04 · MASTER PROMPT BLUEPRINT  /  平台总提示词蓝本',
      'Ringkasan Prompt Utama Platform (Siap Replikasi Lintas Divisi)',
      '完整平台核心提示词摘要（可直接用于全公司各部门推广复制）',
      5,
      totalSlides
    );

    // Master Prompt Card 1 — Core Modules & Operations
    addCard(s, 0.58, 1.32, 4.3, 4.62, COLORS.blue);
    addAnimatedIcon(s, 'cpu', COLORS.blue, 4.3, 1.46, 0.42, 'anim_icon_spin', 'squircle');
    s.addText(
      [
        { text: 'BAGIAN A · IDENTITAS, OPERASI & DOKUMEN', options: { fontFace: FONT, fontSize: 9.3, bold: true, color: COLORS.blue, breakLine: true } },
        { text: '第一部分 · 架构、运营与文档中心', options: { fontFace: FONT, fontSize: 8.9, bold: true, color: COLORS.slateZh } },
      ],
      { x: 0.78, y: 1.48, w: 3.46, h: 0.44 }
    );
    s.addShape('roundRect', {
      x: 0.78,
      y: 2.0,
      w: 3.9,
      h: 3.74,
      rectRadius: 0.06,
      fill: { color: 'F8FAFC' },
      line: { color: COLORS.slateBorder, width: 0.6 },
    });
    s.addText(
      [
        { text: 'Ringkasan Prompt (ID):\n', options: { fontFace: FONT, fontSize: 8.8, bold: true, color: COLORS.navy } },
        {
          text:
            '“Bangun aplikasi web/PWA Enterprise PT. TTRI (pilot QM-GP) dwibahasa ID | 简体中文 dengan React+Vite+Express+Firebase. Sediakan: (1) Bagan Struktur Organisasi foto+ID Card & skill 1–5; (2) Inspeksi Harian deteksi shift otomatis (08-16/16-24/24-08), target 45% stockpile/shift, PJ & Wakil PJ; (3) Laporan Operasi area KM2/G7/G9/G6/GMI & 3 dampak; (4) Pusat Dokumen 10 kategori + RBAC + revisi.”\n\n',
          options: { fontFace: FONT, fontSize: 8.15, color: COLORS.slateText },
        },
        { text: '简体中文摘要：\n', options: { fontFace: FONT, fontSize: 8.8, bold: true, color: COLORS.blue } },
        {
          text:
            '“构建 PT. TTRI 双语企业 Web/PWA 平台：包含带照片工牌的组织架构与 1–5 级技能矩阵；自动识别班次并按 45% 设定入库目标的每日检验（含正副负责人）；统一区域与 3 种影响状态的运行报告；以及支持 10 大分类、版本控制与审批流的文档中心。”',
          options: { fontFace: FONT, fontSize: 8.0, color: COLORS.slateZh },
        },
      ],
      { x: 0.9, y: 2.1, w: 3.66, h: 3.54, lineSpacingMultiple: 1.15 }
    );

    // Master Prompt Card 2 — Recognition, Reports, K3 & Visuals
    addCard(s, 5.08, 1.32, 4.3, 4.62, COLORS.emerald);
    addAnimatedIcon(s, 'sparkles', COLORS.emerald, 8.8, 1.46, 0.42, 'anim_icon_pulse', 'squircle');
    s.addText(
      [
        { text: 'BAGIAN B · SDM, LAPORAN, K3 & VISUAL', options: { fontFace: FONT, fontSize: 9.3, bold: true, color: COLORS.emerald, breakLine: true } },
        { text: '第二部分 · 奖惩、报表、K3 与视觉体验', options: { fontFace: FONT, fontSize: 8.9, bold: true, color: COLORS.slateZh } },
      ],
      { x: 5.28, y: 1.48, w: 3.46, h: 0.44 }
    );
    s.addShape('roundRect', {
      x: 5.28,
      y: 2.0,
      w: 3.9,
      h: 3.74,
      rectRadius: 0.06,
      fill: { color: 'F8FAFC' },
      line: { color: COLORS.slateBorder, width: 0.6 },
    });
    s.addText(
      [
        { text: 'Ringkasan Prompt (ID):\n', options: { fontFace: FONT, fontSize: 8.8, bold: true, color: COLORS.navy } },
        {
          text:
            '“(5) Prestasi & Pelanggaran terpisah, mode Individu/Tim (multi-pilih nama+ID Card), Tingkat Penghargaan (Divisi/Departemen/Kawasan) & Evaluasi 8 poin; (6) Galeri interaktif di Profil Divisi agar karyawan klik & baca kronologi lengkap; (7) Reports & Analytics ekspor ExcelJS 1 tabel berborder rapi tidak terpotong + PDF + AI Assistant; (8) Screen Saver 6 slide + Video K3 Shisa Kanko & tema modern K3 warna logo PT. TTRI.”\n\n',
          options: { fontFace: FONT, fontSize: 8.1, color: COLORS.slateText },
        },
        { text: '简体中文摘要：\n', options: { fontFace: FONT, fontSize: 8.8, bold: true, color: COLORS.emerald } },
        {
          text:
            '“独立的个人/团队表彰与违规管理（多选工牌、分级表彰及 8 项整改条款）；部门主页图文点击阅读完整经过；ExcelJS 单表带边框无截断导出与 AI 分析；6 页全屏看板含 K3 安全视频，统一 PT. TTRI 现代企业与安全视觉主题。”',
          options: { fontFace: FONT, fontSize: 8.0, color: COLORS.slateZh },
        },
      ],
      { x: 5.4, y: 2.1, w: 3.66, h: 3.54, lineSpacingMultiple: 1.15 }
    );

    // Bottom Tip
    s.addShape('roundRect', {
      x: 0.58,
      y: 6.12,
      w: 8.8,
      h: 0.72,
      rectRadius: 0.08,
      fill: { color: COLORS.skyLight },
      line: { color: COLORS.skyBorder, width: 0.75 },
    });
    s.addText(
      [
        {
          text: 'Standar Produksi: RBAC 6 peran Firestore · Offline Sync · Cloud Run + GEMINI_API_KEY Secret · Multi-Divisi siap pakai.',
          options: { fontFace: FONT, fontSize: 9.4, bold: true, color: COLORS.navy, breakLine: true },
        },
        {
          text: '生产级标准：六级权限规则 · 弱网离线同步 · Cloud Run 密钥安全部署 · 支持快速扩展至全公司各部门。',
          options: { fontFace: FONT, fontSize: 8.9, color: COLORS.slateZh },
        },
      ],
      { x: 0.8, y: 6.16, w: 8.36, h: 0.64, valign: 'middle' }
    );

    // 3D Employee Card (Wave — Attention / Key Tips)
    add3DCardPanel(
      s,
      assets.cardWave,
      9.6,
      1.32,
      3.14,
      5.52,
      COLORS.amber,
      'SIAP REPLIKASI PERUSAHAAN',
      '全公司部门可复制蓝本'
    );
  }

  // ==================== SLIDE 6: LANGKAH PENGEMBANGAN ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '05 · LANGKAH PENGEMBANGAN  /  实施步骤',
      'Roadmap 6 Langkah Menuju Aplikasi Siap Pakai',
      '从员工创意构想到企业落地的 6 步实施路线图',
      6,
      totalSlides
    );

    const steps: Array<{ n: string; color: string; icon: PptIconKey; motion: IconMotionKind; tId: string; tZh: string; dId: string; dZh: string }> = [
      { n: '1', color: COLORS.navy, icon: 'eye', motion: 'anim_icon_pulse', tId: 'Identifikasi Masalah', tZh: '痛点调研', dId: 'Kendala inspeksi slab baja, arsip & komunikasi ID–中文.', dZh: '梳理钢坯检验、归档与中印尼沟通痛点。' },
      { n: '2', color: COLORS.blue, icon: 'lightbulb', motion: 'anim_icon_rock', tId: 'Perancangan Prompt', tZh: '提示词设计', dId: 'Susun kategori, status, peran & aturan evaluasi untuk AI.', dZh: '编写分类、状态、权限及评估规则提示词。' },
      { n: '3', color: COLORS.blue, icon: 'cloud', motion: 'anim_icon_float', tId: 'Integrasi Cloud', tZh: '开发与云端', dId: 'Aplikasi web/PWA terhubung nyata ke Firebase Cloud.', dZh: '构建 Web/PWA 应用并接入真实云端存储。' },
      { n: '4', color: COLORS.emerald, icon: 'checkShield', motion: 'anim_icon_pulse', tId: 'Uji & Keamanan', tZh: '测试与加固', dId: 'Validasi 6 peran RBAC, mode offline & UI desktop/HP.', dZh: '验证六级权限、离线队列与跨端显示。' },
      { n: '5', color: COLORS.amber, icon: 'hardHat', motion: 'anim_icon_rock', tId: 'Dwibahasa & K3', tZh: '双语与安全看板', dId: 'ID–中文 penuh, Screen Saver 6 slide, Video K3 & tema TTRI.', dZh: '深度双语、6 页全屏看板、K3 安全视频与品牌视觉。' },
      { n: '6', color: COLORS.indigo, icon: 'rocket', motion: 'anim_icon_float', tId: 'Integrasi Perusahaan', tZh: '接入官方平台', dId: 'Deploy Cloud Run, SSO/IT review & buka untuk semua divisi.', dZh: '云端部署、IT 审核接入并面向全公司部门开放。' },
    ];

    steps.forEach((st, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 0.58 + col * 2.99;
      const y = 1.36 + row * 2.2;
      addCard(s, x, y, 2.8, 1.98, st.color);

      addAnimatedIcon(s, st.icon, st.color, x + 0.16, y + 0.16, 0.5, st.motion, 'circle');
      s.addText(
        [
          { text: `${st.n}. ${st.tId}`, options: { fontFace: FONT, fontSize: 10.2, bold: true, color: COLORS.navy, breakLine: true } },
          { text: st.tZh, options: { fontFace: FONT, fontSize: 9.0, bold: true, color: st.color } },
        ],
        { x: x + 0.72, y: y + 0.14, w: 1.94, h: 0.54, valign: 'middle' }
      );
      s.addText(
        [
          { text: st.dId, options: { fontFace: FONT, fontSize: 8.8, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 4 } },
          { text: st.dZh, options: { fontFace: FONT, fontSize: 8.5, color: COLORS.slateZh } },
        ],
        { x: x + 0.18, y: y + 0.8, w: 2.44, h: 1.06, lineSpacingMultiple: 1.2 }
      );
    });

    // Bottom continuous iteration strip
    s.addShape('roundRect', {
      x: 0.58,
      y: 5.9,
      w: 8.78,
      h: 0.9,
      rectRadius: 0.08,
      fill: { color: COLORS.navy },
      line: { color: COLORS.sky, width: 0.5 },
    });
    s.addText(
      [
        {
          text: 'Alur Berkelanjutan: Masukan Lapangan ▶ Perbarui Prompt ▶ Uji & Verifikasi ▶ Sinkron GitHub ▶ Rilis',
          options: { fontFace: FONT, fontSize: 9.7, bold: true, color: COLORS.white, breakLine: true, paraSpaceAfter: 3 },
        },
        {
          text: '持续迭代机制：现场需求反馈 ▶ 优化 AI 提示词 ▶ 编译测试校验 ▶ 同步 GitHub ▶ 推送全员使用',
          options: { fontFace: FONT, fontSize: 9.2, color: COLORS.skyLight },
        },
      ],
      { x: 0.76, y: 5.98, w: 8.42, h: 0.74, align: 'center', valign: 'middle' }
    );

    // 3D Employee Card (Point Down at Cycle Bar)
    add3DCardPanel(
      s,
      assets.cardPointdown,
      9.6,
      1.36,
      3.14,
      5.44,
      COLORS.indigo,
      'SIKLUS ITERASI NYATA',
      '持续优化 · 闭环推进'
    );
  }

  // ==================== SLIDE 7: MODUL APLIKASI 1/2 ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '06 · MODUL APLIKASI (1/2)  /  应用核心模块 (1/2)',
      'Modul Operasional, SDM & Pembinaan QM-GP',
      'QM-GP 人员组织、现场检验与奖惩跟进模块',
      7,
      totalSlides
    );

    const modules: Array<{
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      items: Array<[string, string]>;
    }> = [
      {
        color: COLORS.navy,
        icon: 'users',
        motion: 'anim_icon_float',
        tId: 'Profil Divisi & Galeri Kronologi',
        tZh: '部门主页与奖惩图文看板',
        items: [
          ['Bagan struktur foto+ID Card berlatar PT. TTRI', '带照片工牌的现代工业风组织架构图'],
          ['Galeri interaktif Prestasi & Pelanggaran', '点击卡片直接阅读个人/团队完整经过'],
          ['Matriks kompetensi skill level 1–5 & logo kustom', '1–5 级技能矩阵及管理员品牌配置'],
        ],
      },
      {
        color: COLORS.blue,
        icon: 'clipboard',
        motion: 'anim_icon_pulse',
        tId: 'Inspeksi Kualitas Harian',
        tZh: '每日质量检验（按班次）',
        items: [
          ['Baja Lebar, Balok & Bulat + foto cacat', '覆盖宽幅钢、型钢、圆钢及缺陷拍照'],
          ['Deteksi Shift otomatis (Pagi/Sore/Malam)', '按时间自动匹配早/中/夜班次'],
          ['Target 45% stockpile/shift, PJ & Wakil PJ', '每班 45% 入库目标，记录正副负责人'],
        ],
      },
      {
        color: COLORS.amber,
        icon: 'clock',
        motion: 'anim_icon_spin',
        tId: 'Laporan Operasi Harian',
        tZh: '每日运行报告',
        items: [
          ['Input per-shift & per-grup (A/B/C)', '按班次及 A/B/C 班组精准记录'],
          ['Lokasi baku KM2, G7, G9, G6 & GMI', '标准现场区域选项（KM2/G7/G9/G6/GMI）'],
          ['3 dampak baku + antrean offline otomatis', '3 类运行影响状态与弱网离线同步'],
        ],
      },
      {
        color: COLORS.red,
        icon: 'award',
        motion: 'anim_icon_rock',
        tId: 'Prestasi, Pelanggaran & Evaluasi',
        tZh: '个人/团队表彰、违规与整改',
        items: [
          ['Mode Individu & Tim (multi-pilih + ID Card)', '支持个人及多选员工工牌的团队记录'],
          ['Tingkat Penghargaan: Divisi/Dept./Kawasan', '表彰级别覆盖部门、科室及园区'],
          ['Lokasi Kejadian & 8 poin baku evaluasi', '保留违规发生地点与 8 项整改条款'],
        ],
      },
    ];

    modules.forEach((m, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 0.58 + col * 4.46;
      const y = 1.34 + row * 2.74;
      addCard(s, x, y, 4.24, 2.52, m.color);

      addAnimatedIcon(s, m.icon, m.color, x + 3.56, y + 0.14, 0.5, m.motion, 'squircle');

      s.addText(
        [
          { text: m.tId, options: { fontFace: FONT, fontSize: 11.7, bold: true, color: COLORS.navy, breakLine: true } },
          { text: m.tZh, options: { fontFace: FONT, fontSize: 9.8, bold: true, color: m.color } },
        ],
        { x: x + 0.2, y: y + 0.15, w: 3.3, h: 0.5 }
      );

      const runs: PptxGenJS.TextProps[] = [];
      m.items.forEach(([idLine, zhLine], idx) => {
        runs.push({
          text: `• ${idLine}`,
          options: { fontFace: FONT, fontSize: 8.9, bold: true, color: COLORS.slateText, breakLine: true },
        });
        runs.push({
          text: `   ${zhLine}`,
          options: {
            fontFace: FONT,
            fontSize: 8.4,
            color: COLORS.slateZh,
            breakLine: idx < m.items.length - 1,
            paraSpaceAfter: idx < m.items.length - 1 ? 5 : 0,
          },
        });
      });

      s.addText(runs, { x: x + 0.2, y: y + 0.72, w: 3.84, h: 1.66, lineSpacingMultiple: 1.14 });
    });

    // 3D Employee Card (Stop X — Zero Tolerance / Strict Discipline)
    add3DCardPanel(
      s,
      assets.cardStopx,
      9.54,
      1.34,
      3.2,
      5.26,
      COLORS.red,
      'DISIPLIN & ANTI-PELANGGARAN',
      '严守 8 项红线制度'
    );
  }

  // ==================== SLIDE 8: MODUL APLIKASI 2/2 ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '06 · MODUL APLIKASI (2/2)  /  应用核心模块 (2/2)',
      'Pusat Dokumen Divisi, AI Assistant & Screen Saver',
      '部门文件中心、AI 智能助手、全屏看板与双语体验',
      8,
      totalSlides
    );

    addCard(s, 0.58, 1.3, 12.17, 2.28, COLORS.blue);
    s.addText(
      'PUSAT DOKUMEN DIVISI — 10 KATEGORI UTAMA GM-GP   |   部门文件中心 — 10 大主分类',
      { x: 0.82, y: 1.44, w: 11.6, h: 0.28, fontFace: FONT, fontSize: 10.6, bold: true, color: COLORS.blue }
    );

    const cats: Array<[string, string]> = [
      ['1. Administrasi', '行政管理'],
      ['2. Kebijakan & Peraturan', '政策与规章'],
      ['3. SOP & Instruksi Kerja', 'SOP 与作业指导'],
      ['4. Program Kerja', '工作计划'],
      ['5. Laporan Kegiatan', '活动与工作报告'],
      ['6. Evaluasi & Monitoring', '评估与监控'],
      ['7. Meeting & Koordinasi', '会议与协调'],
      ['8. Data & Analisis', '数据分析'],
      ['9. Project & Improvement', '项目与持续改进'],
      ['10. Arsip & Dokumentasi', '档案与资料'],
    ];
    cats.forEach(([idCat, zhCat], idx) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const x = 0.82 + col * 2.38;
      const y = 1.82 + row * 0.78;
      s.addShape('roundRect', {
        x,
        y,
        w: 2.22,
        h: 0.64,
        rectRadius: 0.06,
        fill: { color: COLORS.skyLight },
        line: { color: COLORS.skyBorder, width: 0.6 },
      });
      s.addText(
        [
          { text: idCat, options: { fontFace: FONT, fontSize: 8.6, bold: true, color: COLORS.navy, breakLine: true } },
          { text: zhCat, options: { fontFace: FONT, fontSize: 8.6, color: COLORS.slateZh } },
        ],
        { x: x + 0.05, y: y + 0.03, w: 2.12, h: 0.58, align: 'center', valign: 'middle' }
      );
    });

    const bottomCards: Array<{
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      dId: string;
      dZh: string;
    }> = [
      {
        color: COLORS.indigo,
        icon: 'chartBar',
        motion: 'anim_icon_pulse',
        tId: 'Reports ExcelJS & AI',
        tZh: 'ExcelJS 报表与 AI 分析',
        dId: 'Ekspor Excel 1 tabel berborder rapi (Status Target/Alasan utuh, kolom Wakil PJ), PDF & ringkasan AI.',
        dZh: 'ExcelJS 导出单表带边框无截断（含副负责人与目标原因）、PDF 与 AI 摘要。',
      },
      {
        color: COLORS.navy,
        icon: 'video',
        motion: 'anim_icon_rock',
        tId: 'Screen Saver 6 Slide & K3',
        tZh: '6 页全屏看板与 K3 视频',
        dId: 'Tampil penuh tanpa tertutup: refleksi, target, prestasi/pelanggaran (foto+tim), PJ, kolase & Video K3 Shisa Kanko.',
        dZh: '无遮挡全屏轮播：反思、目标、带照片奖惩、负责人、拼图及指差确认 K3 视频。',
      },
      {
        color: COLORS.emerald,
        icon: 'globe',
        motion: 'anim_icon_spin',
        tId: 'Dwibahasa & Tema PT. TTRI',
        tZh: '双语体验与企业视觉主题',
        dId: 'Toggle ID | 简体中文 instan di seluruh UI, disertai latar modern korporat & K3 senada warna logo PT. TTRI.',
        dZh: '一键中印尼双语切换，搭配与 PT. TTRI 标志色统一的现代企业与安全背景。',
      },
    ];

    bottomCards.forEach((bc, i) => {
      const x = 0.58 + i * 3.04;
      addCard(s, x, 3.82, 2.86, 2.98, bc.color);
      addAnimatedIcon(s, bc.icon, bc.color, x + 0.18, 3.98, 0.48, bc.motion, 'squircle');
      s.addText(
        [
          { text: bc.tId, options: { fontFace: FONT, fontSize: 10.6, bold: true, color: COLORS.navy, breakLine: true } },
          { text: bc.tZh, options: { fontFace: FONT, fontSize: 9.0, bold: true, color: bc.color } },
        ],
        { x: x + 0.74, y: 3.96, w: 1.96, h: 0.54, valign: 'middle' }
      );
      s.addText(
        [
          { text: bc.dId, options: { fontFace: FONT, fontSize: 9.0, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 6 } },
          { text: bc.dZh, options: { fontFace: FONT, fontSize: 8.6, color: COLORS.slateZh } },
        ],
        { x: x + 0.18, y: 4.68, w: 2.5, h: 1.92, lineSpacingMultiple: 1.24 }
      );
    });

    // 3D Employee Card (Point Left — Smart Features)
    add3DCardPanel(
      s,
      assets.cardPointleft,
      9.76,
      3.72,
      2.96,
      3.16,
      COLORS.blue,
      'FITUR PINTAR & LENGKAP',
      '智能协同 · 一站式体验'
    );
  }

  // ==================== SLIDE 9: KEAMANAN & RBAC ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '07 · KEAMANAN & TATA KELOLA  /  安全与权限治理',
      'Kontrol Akses (RBAC) & Keandalan Data Cloud',
      '六级角色权限控制 (RBAC) 与云端数据安全保障',
      9,
      totalSlides
    );

    const rbacRows: PptxGenJS.TableRow[] = [
      [
        { text: 'Peran / 角色', options: { bold: true, color: COLORS.white, fill: { color: COLORS.navy }, fontSize: 9.0 } },
        { text: 'Kewenangan Utama / 核心权限范围', options: { bold: true, color: COLORS.white, fill: { color: COLORS.navy }, fontSize: 9.0 } },
      ],
      [
        { text: 'Administrator\n管理员', options: { bold: true, color: COLORS.navy, fontSize: 8.4 } },
        { text: 'Kendali penuh sistem, akun, logo, kolase/screen saver & hapus data.\n全系统配置、账号管理、品牌拼图维护及删除权限。', options: { fontSize: 8.1, color: COLORS.slateText } },
      ],
      [
        { text: 'QM-GP Manager\nQM-GP 经理', options: { bold: true, color: COLORS.navy, fontSize: 8.4 } },
        { text: 'Setujui evaluasi, dokumen divisi, mading digital & pantau kinerja.\n审批评估、部门文件、编辑公告并监控全局绩效。', options: { fontSize: 8.1, color: COLORS.slateText } },
      ],
      [
        { text: 'Quality Supervisor\n质量主管', options: { bold: true, color: COLORS.navy, fontSize: 8.4 } },
        { text: 'Periksa inspeksi harian, status OK/NG/HOLD & tindak lanjut.\n审核日常检验、判定 OK/NG/HOLD 并督办整改闭环。', options: { fontSize: 8.1, color: COLORS.slateText } },
      ],
      [
        { text: 'Quality Analyst\n质量分析员', options: { bold: true, color: COLORS.navy, fontSize: 8.4 } },
        { text: 'Kelola dokumen, analisis laporan & AI Assistant.\n管理文档、分析报表数据并使用 AI 智能助手。', options: { fontSize: 8.1, color: COLORS.slateText } },
      ],
      [
        { text: 'Auditor\n内审员', options: { bold: true, color: COLORS.navy, fontSize: 8.4 } },
        { text: 'Akses baca, verifikasi riwayat revisi & log aktivitas audit.\n只读查验历史数据、版本修订记录及操作审计日志。', options: { fontSize: 8.1, color: COLORS.slateText } },
      ],
      [
        { text: 'Quality Inspector\n检验员', options: { bold: true, color: COLORS.navy, fontSize: 8.4 } },
        { text: 'Input inspeksi, operasi harian & unduh SOP berlaku.\n录入日常检验与运行记录，查阅下载现行 SOP。', options: { fontSize: 8.1, color: COLORS.slateText } },
      ],
    ];

    s.addTable(rbacRows, {
      x: 0.58,
      y: 1.36,
      w: 6.38,
      colW: [1.72, 4.66],
      rowH: [0.46, 0.82, 0.82, 0.82, 0.82, 0.82, 0.82],
      border: { type: 'solid', pt: 0.65, color: COLORS.slateBorder },
      fill: { color: COLORS.white },
      valign: 'middle',
      margin: 0.06,
    });

    const pillars: Array<{
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      dId: string;
      dZh: string;
    }> = [
      {
        color: COLORS.blue,
        icon: 'cloud',
        motion: 'anim_icon_float',
        tId: 'Cloud Nyata',
        tZh: '真实云端存储',
        dId: 'Data & file tersimpan di Cloud Firestore & Storage.',
        dZh: '数据与文件真实存云端，跨端同步。',
      },
      {
        color: COLORS.emerald,
        icon: 'wifiOff',
        motion: 'anim_icon_pulse',
        tId: 'Offline-Ready',
        tZh: '离线队列保障',
        dId: 'Tetap tersimpan saat sinyal lemah & sinkron otomatis.',
        dZh: '弱网暂存，恢复网络一键同步。',
      },
      {
        color: COLORS.amber,
        icon: 'history',
        motion: 'anim_icon_spin',
        tId: 'Audit Permanen',
        tZh: '全链路审计追踪',
        dId: 'Upload, edit, approval & hapus tercatat rapi.',
        dZh: '全操作均记录操作人及时间。',
      },
    ];
    pillars.forEach((p, idx) => {
      const y = 1.36 + idx * 1.84;
      addCard(s, 7.18, y, 2.32, 1.66, p.color);
      addAnimatedIcon(s, p.icon, p.color, 7.34, y + 0.15, 0.44, p.motion, 'circle');
      s.addText(
        [
          { text: p.tId, options: { fontFace: FONT, fontSize: 10.2, bold: true, color: COLORS.navy, breakLine: true } },
          { text: p.tZh, options: { fontFace: FONT, fontSize: 8.6, bold: true, color: p.color } },
        ],
        { x: 7.84, y: y + 0.14, w: 1.54, h: 0.48, valign: 'middle' }
      );
      s.addText(
        [
          { text: p.dId, options: { fontFace: FONT, fontSize: 8.6, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 3 } },
          { text: p.dZh, options: { fontFace: FONT, fontSize: 8.3, color: COLORS.slateZh } },
        ],
        { x: 7.34, y: y + 0.72, w: 2.0, h: 0.84, lineSpacingMultiple: 1.18 }
      );
    });

    // 3D Employee Card (Confident — Security & Authority)
    add3DCardPanel(
      s,
      assets.cardConfident,
      9.68,
      1.36,
      3.06,
      5.4,
      COLORS.teal,
      'KEAMANAN DATA TERJAMIN',
      '严格权限 · 云端可追溯'
    );
  }

  // ==================== SLIDE 10: MANFAAT BAGI KARYAWAN ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '08 · MANFAAT PROYEK (1/2)  /  项目价值 (1/2)',
      'Manfaat Nyata bagi Karyawan Divisi QM-GP',
      'QM-GP 部门员工获得的切实收益',
      10,
      totalSlides
    );

    const empBenefits: Array<{
      num: string;
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      dId: string;
      dZh: string;
    }> = [
      {
        num: '01',
        color: COLORS.blue,
        icon: 'zap',
        motion: 'anim_icon_pulse',
        tId: 'Kerja Lapangan Cepat',
        tZh: '现场作业提效减负',
        dId: 'Mengurangi tulis ulang & rekap manual; input laporan & foto langsung dari HP.',
        dZh: '减少纸质填写与二次汇总，检验记录与缺陷照片手机端直录。',
      },
      {
        num: '02',
        color: COLORS.emerald,
        icon: 'trophy',
        motion: 'anim_icon_rock',
        tId: 'Target & Prestasi Jelas',
        tZh: '目标透明与正向激励',
        dId: 'Target Grup A/B/C jelas dengan grafik %; kinerja baik tercatat resmi di Prestasi.',
        dZh: '三班组目标与达成率清晰可见，优秀表现独立建档表彰。',
      },
      {
        num: '03',
        color: COLORS.navy,
        icon: 'fileText',
        motion: 'anim_icon_float',
        tId: 'Akses Cepat SOP & 8 Poin',
        tZh: '制度文件随时可查',
        dId: 'SOP, instruksi kerja, notulen & 8 poin pedoman tersimpan rapi dalam satu aplikasi.',
        dZh: '现行 SOP、作业指导书与 8 项规则集中归档、一键检索。',
      },
      {
        num: '04',
        color: COLORS.amber,
        icon: 'globe',
        motion: 'anim_icon_spin',
        tId: 'Komunikasi ID – 中文',
        tZh: '中印尼沟通顺畅无碍',
        dId: 'Mode Mandarin Sederhana memudahkan koordinasi & laporan ke atasan Tiongkok.',
        dZh: '简体中文界面消除语言障碍，向中方管理层汇报更高效准确。',
      },
      {
        num: '05',
        color: COLORS.indigo,
        icon: 'sparkles',
        motion: 'anim_icon_pulse',
        tId: 'Literasi Digital & AI',
        tZh: '提升数字与 AI 素养',
        dId: 'Mendorong karyawan operasional menjadi inovator berbasis data & AI.',
        dZh: '培养一线员工运用 AI 工具与数据分析解决管理问题的能力。',
      },
    ];

    empBenefits.forEach((b, i) => {
      const y = 1.32 + i * 1.1;
      addCard(s, 0.58, y, 8.68, 0.96, b.color);

      addAnimatedIcon(s, b.icon, b.color, 0.78, y + 0.21, 0.54, b.motion, 'squircle');
      s.addText(
        [
          { text: `${b.num} · ${b.tId}`, options: { fontFace: FONT, fontSize: 10.7, bold: true, color: COLORS.navy, breakLine: true } },
          { text: b.tZh, options: { fontFace: FONT, fontSize: 9.2, bold: true, color: b.color } },
        ],
        { x: 1.42, y: y + 0.08, w: 2.66, h: 0.8, valign: 'middle' }
      );
      s.addShape('rect', {
        x: 4.16,
        y: y + 0.18,
        w: 0.015,
        h: 0.6,
        fill: { color: COLORS.slateBorder },
        line: { color: COLORS.slateBorder, width: 0 },
      });
      s.addText(
        [
          { text: b.dId, options: { fontFace: FONT, fontSize: 9.1, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 2 } },
          { text: b.dZh, options: { fontFace: FONT, fontSize: 8.7, color: COLORS.slateZh } },
        ],
        { x: 4.32, y: y + 0.08, w: 4.76, h: 0.8, valign: 'middle', lineSpacingMultiple: 1.16 }
      );
    });

    // 3D Employee Card (Thumbs Up — Happy & Empowered!)
    add3DCardPanel(
      s,
      assets.cardThumbsup,
      9.48,
      1.32,
      3.26,
      5.5,
      COLORS.emerald,
      'KARYAWAN LEBIH PRODUKTIF',
      '一线员工更高效、更满意'
    );
  }

  // ==================== SLIDE 11: MANFAAT BAGI PERUSAHAAN ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '08 · MANFAAT PROYEK (2/2)  /  项目价值 (2/2)',
      'Manfaat Strategis bagi Perusahaan (PT. TTRI)',
      '为公司 (PT. TTRI) 创造的战略管理价值',
      11,
      totalSlides
    );

    const coBenefits: Array<{
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      dId: string;
      dZh: string;
    }> = [
      {
        color: COLORS.blue,
        icon: 'eye',
        motion: 'anim_icon_pulse',
        tId: 'Visibilitas Real-Time',
        tZh: '管理层实时掌握全局',
        dId: 'Pantau kualitas inspeksi, delay, rasio prestasi vs pelanggaran & tindak lanjut dalam dua bahasa.',
        dZh: '管理层随时以双语查看检验达成率、延误瓶颈、奖惩与整改进度。',
      },
      {
        color: COLORS.navy,
        icon: 'checkShield',
        motion: 'anim_icon_float',
        tId: 'Kepatuhan & Siap Audit',
        tZh: '标准化与审计可追溯',
        dId: '10 kategori dokumen, riwayat versi, persetujuan & log aktivitas tercatat rapi di cloud.',
        dZh: '10 大类受控文档、版本修订、审批记录与操作日志云端留痕备查。',
      },
      {
        color: COLORS.emerald,
        icon: 'trendingUp',
        motion: 'anim_icon_rock',
        tId: 'Hemat Biaya Vendor',
        tZh: '自主研发降本增效',
        dId: 'Dibangun mandiri oleh karyawan QM-GP dengan AI, mempercepat rilis & menekan biaya luar.',
        dZh: '由员工借助 AI 自主构建迭代，大幅节省外部软件定制采购成本。',
      },
      {
        color: COLORS.amber,
        icon: 'hardHat',
        motion: 'anim_icon_float',
        tId: 'Budaya Mutu & K3',
        tZh: '强化纪律与跨国协同',
        dId: 'Screen Saver & kolase foto memperkuat disiplin SOP, K3 serta kolaborasi tim lokal & Tiongkok.',
        dZh: '全屏电子看板与照片墙增强安全质量意识及跨国团队凝聚力。',
      },
    ];

    coBenefits.forEach((c, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 0.58 + col * 4.42;
      const y = 1.36 + row * 2.18;
      addCard(s, x, y, 4.2, 1.98, c.color);

      addAnimatedIcon(s, c.icon, c.color, x + 0.18, y + 0.16, 0.52, c.motion, 'squircle');

      s.addText(
        [
          { text: c.tId, options: { fontFace: FONT, fontSize: 11.6, bold: true, color: COLORS.navy, breakLine: true } },
          { text: c.tZh, options: { fontFace: FONT, fontSize: 9.6, bold: true, color: c.color } },
        ],
        { x: x + 0.8, y: y + 0.16, w: 3.22, h: 0.52, valign: 'middle' }
      );
      s.addText(
        [
          { text: c.dId, options: { fontFace: FONT, fontSize: 9.1, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 4 } },
          { text: c.dZh, options: { fontFace: FONT, fontSize: 8.7, color: COLORS.slateZh } },
        ],
        { x: x + 0.2, y: y + 0.76, w: 3.8, h: 1.06, lineSpacingMultiple: 1.2 }
      );
    });

    s.addShape('roundRect', {
      x: 0.58,
      y: 5.84,
      w: 8.62,
      h: 0.96,
      rectRadius: 0.08,
      fill: { color: COLORS.emeraldBg },
      line: { color: COLORS.emeraldBorder, width: 1 },
    });
    s.addText(
      [
        {
          text: 'NILAI TAMBAH: Model QM-GP Intelligence terdokumentasi di GitHub & siap direplikasi ke divisi lain di PT. TTRI.',
          options: { fontFace: FONT, fontSize: 9.9, bold: true, color: COLORS.navy, breakLine: true, paraSpaceAfter: 3 },
        },
        {
          text: '企业示范价值：架构清晰、代码可追溯且易于复制推广，可作为公司其他部门数字化管理创新标杆。',
          options: { fontFace: FONT, fontSize: 9.3, color: COLORS.emerald },
        },
      ],
      { x: 0.8, y: 5.92, w: 8.18, h: 0.8, valign: 'middle' }
    );

    // 3D Employee Card (Idea — Strategic Impact)
    add3DCardPanel(
      s,
      assets.cardIdea,
      9.46,
      1.36,
      3.28,
      5.44,
      COLORS.emerald,
      'NILAI TAMBAH PERUSAHAAN',
      '可复制推广的创新标杆'
    );
  }

  // ==================== SLIDE 12: INTEGRASI PLATFORM RESMI PT. TTRI ====================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      assets,
      '09 · INTEGRASI PLATFORM RESMI  /  接入公司官方平台方案',
      'Peta Integrasi Lintas Divisi & Departemen PT. TTRI',
      '面向 PT. TTRI 全公司部门与全体员工的平台整合路线',
      12,
      totalSlides
    );

    // Top Ecosystem Ribbon (Divisions that can plug into 1 Official Platform)
    addCard(s, 0.58, 1.32, 12.17, 1.56, COLORS.blue);
    s.addText(
      'SATU PORTAL RESMI PT. TTRI — MODUL DAPAT DIAKTIFKAN PER DIVISI / DEPARTEMEN   |   PT. TTRI 统一官方门户 — 各部门模块化接入',
      { x: 0.82, y: 1.46, w: 11.7, h: 0.28, fontFace: FONT, fontSize: 10.2, bold: true, color: COLORS.blue }
    );
    const divisions: Array<[string, string, string, PptIconKey]> = [
      ['QM-GP (Pilot ✓)', '质量检验试点', COLORS.emerald, 'checkCircle'],
      ['Produksi', '生产制造', COLORS.navy, 'factory'],
      ['PPIC / Stockpile', '计划与堆场', COLORS.blue, 'layers'],
      ['Maintenance', '设备维修', COLORS.indigo, 'wrench'],
      ['HSE / K3', '安全环保', COLORS.teal, 'hardHat'],
      ['Logistik & Kirim', '物流发运', COLORS.amber, 'truck'],
      ['HRD & Admin', '人事行政', COLORS.blue, 'users'],
      ['IT & Manajemen', '信息与管理层', COLORS.navy, 'cpu'],
    ];
    divisions.forEach(([dId, dZh, clr, iconKey], idx) => {
      const x = 0.8 + idx * 1.48;
      s.addShape('roundRect', {
        x,
        y: 1.88,
        w: 1.38,
        h: 0.82,
        rectRadius: 0.07,
        fill: { color: clr },
        line: { color: COLORS.white, width: 0.6 },
        objectName: nextAnimName('anim_slide_in'),
      });
      addAnimatedIcon(
        s,
        iconKey,
        clr,
        x + 0.5,
        1.78,
        0.38,
        idx % 2 === 0 ? 'anim_icon_float' : 'anim_icon_pulse',
        'circle'
      );
      s.addText(
        [
          { text: dId, options: { fontFace: FONT, fontSize: 8.1, bold: true, color: COLORS.white, breakLine: true } },
          { text: dZh, options: { fontFace: FONT, fontSize: 7.7, color: COLORS.skyLight } },
        ],
        { x: x + 0.04, y: 2.18, w: 1.3, h: 0.48, align: 'center', valign: 'middle' }
      );
    });

    // 4 Integration Architecture Pillars
    const pillars: Array<{
      num: string;
      color: string;
      icon: PptIconKey;
      motion: IconMotionKind;
      tId: string;
      tZh: string;
      dId: string;
      dZh: string;
    }> = [
      {
        num: '01',
        color: COLORS.navy,
        icon: 'shield',
        motion: 'anim_icon_pulse',
        tId: 'Akses Terpusat & SSO',
        tZh: '统一门户与单点登录',
        dId: 'Tautkan URL platform ke intranet/portal resmi PT. TTRI dengan login email/ID Card perusahaan untuk seluruh karyawan (Web & PWA HP).',
        dZh: '挂接至公司内网与官方门户，支持企业邮箱/工牌统一登录，覆盖手机端与桌面端全体员工。',
      },
      {
        num: '02',
        color: COLORS.blue,
        icon: 'database',
        motion: 'anim_icon_float',
        tId: 'Isolasi Data per Divisi',
        tZh: '多部门数据隔离与共享',
        dId: 'Struktur organizationId & divisionCode memisahkan data tiap departemen secara aman; direksi & auditor lintas divisi dapat melihat ringkasan.',
        dZh: '通过部门编码与六级 RBAC 保障各部门数据独立安全，高层与审计可跨部门查看汇总看板。',
      },
      {
        num: '03',
        color: COLORS.emerald,
        icon: 'settings',
        motion: 'anim_icon_spin',
        tId: 'Konfigurasi Mandiri',
        tZh: '零代码灵活配置',
        dId: 'Setiap divisi dapat menyesuaikan nama unit, lokasi area, jadwal shift, kategori dokumen, logo, latar K3, dan video safety dari menu Settings.',
        dZh: '各部门可在后台自行配置部门名称、作业区域、班次、文档分类、背景与 K3 安全视频。',
      },
      {
        num: '04',
        color: COLORS.teal,
        icon: 'cloud',
        motion: 'anim_icon_rock',
        tId: 'Standar Cloud & API',
        tZh: '标准云部署与安全运维',
        dId: 'Build produksi siap jalan di Google Cloud Run / server internal (Node.js + Firestore), dengan GEMINI_API_KEY aman sebagai Secret.',
        dZh: '基于 Node.js 与 Firestore 标准生产构建，密钥采用 Secret 安全托管，便于 IT 团队长期运维。',
      },
    ];

    pillars.forEach((p, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 0.58 + col * 6.2;
      const y = 3.12 + row * 1.46;
      addCard(s, x, y, 5.97, 1.3, p.color);
      addAnimatedIcon(s, p.icon, p.color, x + 0.16, y + 0.18, 0.48, p.motion, 'squircle');
      s.addText(
        [
          { text: `${p.num} · ${p.tId}`, options: { fontFace: FONT, fontSize: 10.4, bold: true, color: COLORS.navy, breakLine: true } },
          { text: p.tZh, options: { fontFace: FONT, fontSize: 8.8, bold: true, color: p.color } },
        ],
        { x: x + 0.74, y: y + 0.14, w: 5.02, h: 0.46 }
      );
      s.addText(
        [
          { text: p.dId, options: { fontFace: FONT, fontSize: 8.4, color: COLORS.slateText, breakLine: true, paraSpaceAfter: 2 } },
          { text: p.dZh, options: { fontFace: FONT, fontSize: 8.0, color: COLORS.slateZh } },
        ],
        { x: x + 0.74, y: y + 0.62, w: 5.02, h: 0.6, lineSpacingMultiple: 1.12 }
      );
    });

    // Bottom 3-Phase Rollout Bar with animated directional arrows
    s.addShape('roundRect', {
      x: 0.58,
      y: 6.1,
      w: 12.17,
      h: 0.74,
      rectRadius: 0.08,
      fill: { color: COLORS.navy },
      line: { color: COLORS.sky, width: 0.75 },
      objectName: nextAnimName('anim_badge_pulse'),
    });
    const phaseSpecs: Array<[number, string, string, string]> = [
      [0.76, '① Pilot QM-GP Selesai', 'QM-GP 试点就绪', COLORS.emerald],
      [4.76, '② Integrasi IT & SSO', 'IT 对接域名与统一认证', COLORS.blue],
      [8.76, '③ Aktivasi Semua Divisi', '分批覆盖 PT. TTRI 全员', COLORS.sky],
    ];
    phaseSpecs.forEach(([px, idTxt, zhTxt, clr], idx) => {
      s.addText(
        [
          { text: idTxt, options: { fontFace: FONT, fontSize: 9.8, bold: true, color: COLORS.white, breakLine: true } },
          { text: zhTxt, options: { fontFace: FONT, fontSize: 8.6, color: COLORS.skyLight } },
        ],
        { x: px, y: 6.17, w: 3.45, h: 0.6, align: 'center', valign: 'middle' }
      );
      if (idx < 2) {
        addAnimatedArrow(s, px + 3.55, 6.32, 0.3, clr === COLORS.emerald ? '38BDF8' : 'FFFFFF');
      }
    });
  }

  // ==================== SLIDE 13: PENUTUP (DARK MODERN + DUAL LOGOS + 3D HERO CARD) ====================
  {
    const s = pptx.addSlide();
    if (assets.bgDark) {
      s.addImage({ data: assets.bgDark, x: 0, y: 0, w: 13.333, h: 7.5 });
    } else {
      s.background = { color: COLORS.navyDark };
    }

    s.addShape('rect', {
      x: 0,
      y: 0,
      w: 0.16,
      h: 7.5,
      fill: { color: COLORS.sky },
      line: { color: COLORS.sky, width: 0 },
    });

    // Atmospheric glowing orbs & rings
    addFloatingOrb(s, COLORS.sky, 8.0, -0.5, 3.6, false);
    addFloatingOrb(s, COLORS.emerald, 10.6, 4.4, 3.2, false);
    addFloatingOrb(s, COLORS.sky, 0.3, 4.8, 2.3, true);

    // Top-right Official Dual Logos
    addDualLogoPill(s, assets, 8.78, 0.5, 0.68, true);

    s.addText('10 · LANGKAH SELANJUTNYA & PENUTUP   /   未来规划与结语', {
      x: 0.72,
      y: 0.66,
      w: 7.8,
      h: 0.34,
      fontFace: FONT,
      fontSize: 10.2,
      bold: true,
      color: COLORS.sky,
    });

    s.addText(
      [
        {
          text: 'Satu Platform Terpadu dari Karyawan\nuntuk Seluruh Divisi & Departemen PT. TTRI',
          options: { fontFace: FONT, fontSize: 22.5, bold: true, color: COLORS.white, breakLine: true },
        },
        {
          text: '源自一线员工的标准化平台，助力 PT. TTRI 全员高效协同与高质量发展',
          options: { fontFace: FONT, fontSize: 14.0, color: COLORS.skyLight },
        },
      ],
      { x: 0.72, y: 1.12, w: 7.85, h: 1.48, lineSpacingMultiple: 1.24, objectName: nextAnimName('anim_hero_title') }
    );

    const nextSteps: Array<{ num: string; icon: PptIconKey; color: string; motion: IconMotionKind; tId: string; tZh: string; dId: string; dZh: string }> = [
      {
        num: '01',
        icon: 'target',
        color: COLORS.blue,
        motion: 'anim_icon_pulse',
        tId: 'Adopsi Penuh',
        tZh: '全面推广评估',
        dId: 'Pastikan Grup A/B/C aktif setiap hari & pantau kepatuhan.',
        dZh: '推动三个班组常态化使用并定期评估数据质量。',
      },
      {
        num: '02',
        icon: 'cpu',
        color: COLORS.indigo,
        motion: 'anim_icon_spin',
        tId: 'Analitik AI',
        tZh: '深化智能分析',
        dId: 'Ringkasan bulanan otomatis & deteksi dini tren kendala.',
        dZh: '拓展月度智能简报及延误、违规预警。',
      },
      {
        num: '03',
        icon: 'rocket',
        color: COLORS.emerald,
        motion: 'anim_icon_float',
        tId: 'Replikasi Divisi',
        tZh: '跨部门推广',
        dId: 'Bagikan pola prompt, RBAC & dwibahasa ke divisi lain.',
        dZh: '将方法论、权限体系与双语模式推广至兄弟部门。',
      },
    ];

    nextSteps.forEach((ns, i) => {
      const x = 0.72 + i * 2.66;
      s.addShape('roundRect', {
        x,
        y: 2.94,
        w: 2.48,
        h: 2.4,
        rectRadius: 0.08,
        fill: { color: '173654', transparency: 10 },
        line: { color: COLORS.sky, width: 0.75 },
        objectName: nextAnimName('anim_slide_in'),
      });
      addAnimatedIcon(s, ns.icon, ns.color, x + 0.18, 3.1, 0.5, ns.motion, 'circle');
      s.addText(ns.num, {
        x: x + 1.66,
        y: 3.12,
        w: 0.64,
        h: 0.38,
        fontFace: FONT,
        fontSize: 16,
        bold: true,
        color: COLORS.sky,
        align: 'right',
      });
      s.addText(
        [
          { text: ns.tId, options: { fontFace: FONT, fontSize: 11.4, bold: true, color: COLORS.white, breakLine: true } },
          { text: ns.tZh, options: { fontFace: FONT, fontSize: 9.8, bold: true, color: COLORS.skyLight } },
        ],
        { x: x + 0.18, y: 3.68, w: 2.12, h: 0.48 }
      );
      s.addText(
        [
          { text: ns.dId, options: { fontFace: FONT, fontSize: 8.9, color: 'E2E8F0', breakLine: true, paraSpaceAfter: 4 } },
          { text: ns.dZh, options: { fontFace: FONT, fontSize: 8.5, color: COLORS.skyLight } },
        ],
        { x: x + 0.18, y: 4.24, w: 2.12, h: 0.96, lineSpacingMultiple: 1.22 }
      );
    });

    s.addShape('rect', {
      x: 0.72,
      y: 5.74,
      w: 7.8,
      h: 0.025,
      fill: { color: COLORS.blue },
      line: { color: COLORS.blue, width: 0 },
    });

    s.addText('TERIMA KASIH   ·   谢谢观看', {
      x: 0.72,
      y: 5.94,
      w: 7.8,
      h: 0.52,
      fontFace: FONT,
      fontSize: 22,
      bold: true,
      color: COLORS.white,
    });
    s.addText(
      'Karyawan Divisi QM-GP  |  PT. TTRI — Kawasan Industri PT IMIP   |   QM-GP 部门员工 · 2026',
      {
        x: 0.72,
        y: 6.48,
        w: 7.8,
        h: 0.34,
        fontFace: FONT,
        fontSize: 9.6,
        color: COLORS.skyLight,
      }
    );

    // Floating 3D Hero Card on Closing Slide!
    add3DCardPanel(
      s,
      assets.cardHero3d,
      8.9,
      1.38,
      3.72,
      5.48,
      COLORS.emerald,
      'TERIMA KASIH · 谢谢支持',
      'QM-GP INTELLIGENCE · 2026'
    );
  }

  return pptx;
}

export async function generateEnhancedInnovationPptxBuffer(
  options: InnovationPptxOptions = {}
): Promise<ArrayBuffer> {
  const assets = options.assets || (await loadBrowserPptAssets());
  const pptx = buildInnovationPptx({ ...options, assets });
  const rawBuffer = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  return await enhancePptxWithTransitionsAndAnimations(rawBuffer, DEFAULT_SLIDE_TRANSITIONS);
}

export async function downloadInnovationPptx(options: InnovationPptxOptions = {}): Promise<void> {
  const fileName = 'Blueprint_Platform_Terpadu_PT_TTRI_QM-GP_ID_ZH.pptx';
  const enhancedBuffer = await generateEnhancedInnovationPptxBuffer(options);
  const blob = new Blob([enhancedBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
