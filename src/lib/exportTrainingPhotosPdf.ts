import jsPDF from 'jspdf';
import type {
  AttendanceGroupUnit,
  TrainingMaterial,
  TrainingReport,
} from '../types/qmgp';

export const MAX_TRAINING_PHOTOS_PER_GROUP = 3;

export function getReportPhotos(report?: TrainingReport | null): string[] {
  if (!report) return [];
  if (Array.isArray(report.photoUrls) && report.photoUrls.length > 0) {
    return report.photoUrls.filter((u) => typeof u === 'string' && u.length >= 10).slice(0, MAX_TRAINING_PHOTOS_PER_GROUP);
  }
  if (typeof report.photoUrl === 'string' && report.photoUrl.length >= 10) {
    return [report.photoUrl];
  }
  return [];
}

export function getReportPhotoNames(report?: TrainingReport | null): string[] {
  if (!report) return [];
  if (Array.isArray(report.photoFileNames) && report.photoFileNames.length > 0) {
    return report.photoFileNames.slice(0, MAX_TRAINING_PHOTOS_PER_GROUP);
  }
  if (report.photoFileName) {
    return [report.photoFileName];
  }
  return getReportPhotos(report).map((_, i) => `foto_pelatihan_${i + 1}.jpg`);
}

const CJK_FONT_STACK =
  '"Inter", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", Arial, sans-serif';

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const lines: string[] = [];
  let current = '';

  // Support wrapping both space-separated Latin words and continuous CJK characters
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const test = current + ch;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      // Prefer breaking at last space for Latin phrases if available near end
      const lastSpace = current.lastIndexOf(' ');
      if (lastSpace > current.length * 0.45) {
        lines.push(current.slice(0, lastSpace).trim());
        current = (current.slice(lastSpace + 1) + ch).trimStart();
      } else {
        lines.push(current.trim());
        current = ch.trimStart();
      }
      if (lines.length === maxLines - 1) {
        // Fill final line and truncate with ellipsis if overflow
        const rest = (current + clean.slice(i + 1)).trim();
        let finalLine = rest;
        if (ctx.measureText(finalLine).width > maxWidth) {
          while (finalLine.length > 0 && ctx.measureText(finalLine + '…').width > maxWidth) {
            finalLine = finalLine.slice(0, -1);
          }
          finalLine = finalLine.trimEnd() + '…';
        }
        lines.push(finalLine);
        return lines;
      }
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines.slice(0, maxLines);
}

function renderHeaderBannerDataUrl(params: {
  material: TrainingMaterial;
  totalGroups: number;
  completedGroups: number;
  verifiedGroups: number;
  totalParticipants: number;
  totalPhotos: number;
  lang: 'id' | 'zh';
}): { dataUrl: string; heightMm: number } {
  const {
    material,
    totalGroups,
    completedGroups,
    verifiedGroups,
    totalParticipants,
    totalPhotos,
    lang,
  } = params;

  const isZh = lang === 'zh';
  const widthPx = 1860;
  const paddingX = 56;
  const innerW = widthPx - paddingX * 2;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = `700 44px ${CJK_FONT_STACK}`;
  const titleLines = wrapTextLines(mctx, material.title, innerW, 3);

  const heightPx = 136 + titleLines.length * 56 + 76;
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d')!;

  // Navy gradient background
  const grad = ctx.createLinearGradient(0, 0, widthPx, heightPx);
  grad.addColorStop(0, '#0B1F33');
  grad.addColorStop(0.65, '#102A43');
  grad.addColorStop(1, '#19456E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Cyan bottom accent stripe
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(0, heightPx - 10, widthPx, 10);

  // Kicker label
  ctx.fillStyle = '#7DD3FC';
  ctx.font = `700 22px ${CJK_FONT_STACK}`;
  ctx.fillText(
    isZh
      ? 'PT. TTRI · QM-GP 部门  |  各班组培训照片汇总档案'
      : 'PT. TTRI · DIVISI QM-GP  |  DOKUMEN GABUNGAN FOTO PELATIHAN',
    paddingX,
    58
  );

  // Full Training Title (Latin + CJK crisp rendering)
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 44px ${CJK_FONT_STACK}`;
  let y = 114;
  for (const line of titleLines) {
    ctx.fillText(line, paddingX, y);
    y += 56;
  }

  // Metadata bar at bottom of banner
  const barY = heightPx - 78;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(paddingX, barY, innerW, 48);

  const allVerified = totalGroups > 0 && verifiedGroups === totalGroups;
  const metaParts = isZh
    ? [
        `计划日期: ${material.targetDate || '-'}`,
        `完成班组: ${completedGroups}/${totalGroups}`,
        `已核验: ${verifiedGroups}/${totalGroups}`,
        `总参训人数: ${totalParticipants} 人`,
        `照片总数: ${totalPhotos} 张`,
        allVerified ? '状态: 全部已核验' : '状态: 含待核验班组',
      ]
    : [
        `Target: ${material.targetDate || '-'}`,
        `Grup Selesai: ${completedGroups}/${totalGroups}`,
        `Terverifikasi: ${verifiedGroups}/${totalGroups}`,
        `Total Peserta: ${totalParticipants} Org`,
        `Total Foto: ${totalPhotos}`,
        allVerified ? 'Status: 100% ACC Admin' : 'Status: Menunggu ACC Admin',
      ];

  ctx.fillStyle = '#E2E8F0';
  ctx.font = `600 22px ${CJK_FONT_STACK}`;
  ctx.fillText(metaParts.join('   ·   '), paddingX + 22, barY + 32);

  // Convert to mm for 186mm content width
  const heightMm = (heightPx / widthPx) * 186;
  return {
    dataUrl: canvas.toDataURL('image/png'),
    heightMm,
  };
}

function renderMiniHeaderDataUrl(title: string, lang: 'id' | 'zh'): { dataUrl: string; heightMm: number } {
  const widthPx = 1860;
  const heightPx = 88;
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#102A43';
  ctx.fillRect(0, 0, widthPx, heightPx);
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(0, heightPx - 6, widthPx, 6);

  ctx.fillStyle = '#7DD3FC';
  ctx.font = `700 20px ${CJK_FONT_STACK}`;
  const prefix = lang === 'zh' ? '培训照片汇总  |  ' : 'FOTO PELATIHAN  |  ';
  const prefixW = ctx.measureText(prefix).width;
  ctx.fillText(prefix, 36, 52);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 26px ${CJK_FONT_STACK}`;
  const [line] = wrapTextLines(ctx, title, widthPx - 72 - prefixW, 1);
  ctx.fillText(line, 36 + prefixW, 52);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    heightMm: (heightPx / widthPx) * 186,
  };
}

function renderGroupHeaderDataUrl(params: {
  groupUnit: AttendanceGroupUnit;
  report: TrainingReport;
  photoCount: number;
  lang: 'id' | 'zh';
}): { dataUrl: string; heightMm: number } {
  const { groupUnit, report, photoCount, lang } = params;
  const isZh = lang === 'zh';
  const widthPx = 1860;
  const hasNotes = Boolean(report.notes && report.notes.trim());
  const notesMeasure = document.createElement('canvas').getContext('2d')!;
  notesMeasure.font = `500 22px ${CJK_FONT_STACK}`;
  const noteLines = hasNotes
    ? wrapTextLines(notesMeasure, `${isZh ? '备注' : 'Catatan'}: ${report.notes!.trim()}`, widthPx - 64, 2)
    : [];

  const headerH = 104;
  const notesH = noteLines.length > 0 ? 18 + noteLines.length * 30 : 0;
  const heightPx = headerH + notesH;

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d')!;

  const isVerified = report.status === 'VERIFIED';
  const isSubmitted = report.status === 'SUBMITTED';

  // Background strip
  ctx.fillStyle = isVerified ? '#ECFDF5' : isSubmitted ? '#FFFBEB' : '#FEF2F2';
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Left accent bar
  ctx.fillStyle = isVerified ? '#059669' : isSubmitted ? '#D97706' : '#DC2626';
  ctx.fillRect(0, 0, 12, heightPx);

  // Bottom divider
  ctx.fillStyle = isVerified ? '#A7F3D0' : isSubmitted ? '#FDE68A' : '#FECACA';
  ctx.fillRect(0, heightPx - 2, widthPx, 2);

  // Group name
  ctx.fillStyle = '#102A43';
  ctx.font = `800 34px ${CJK_FONT_STACK}`;
  ctx.fillText(groupUnit, 34, 48);

  // Sub-info line
  ctx.fillStyle = '#334155';
  ctx.font = `500 22px ${CJK_FONT_STACK}`;
  const subText = isZh
    ? `日期: ${report.trainingDate}   ·   人数: ${report.participantCount} 人   ·   负责人/讲师: ${report.trainerName}`
    : `Tanggal: ${report.trainingDate}   ·   Peserta: ${report.participantCount} Org   ·   PJ / Pemateri: ${report.trainerName}`;
  ctx.fillText(subText, 34, 84);

  // Status badge on right
  const statusLabel = isVerified
    ? isZh
      ? `已核验完成 · ${photoCount} 张照片`
      : `TERVERIFIKASI · ${photoCount} Foto`
    : isSubmitted
    ? isZh
      ? `待核验 · ${photoCount} 张照片`
      : `MENUNGGU ACC · ${photoCount} Foto`
    : isZh
    ? `需补交 · ${photoCount} 张照片`
    : `PERLU ULANG · ${photoCount} Foto`;

  ctx.font = `700 22px ${CJK_FONT_STACK}`;
  const badgeW = ctx.measureText(statusLabel).width + 44;
  const badgeX = widthPx - 28 - badgeW;
  ctx.fillStyle = isVerified ? '#059669' : isSubmitted ? '#D97706' : '#DC2626';
  ctx.beginPath();
  ctx.roundRect(badgeX, 28, badgeW, 46, 10);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(statusLabel, badgeX + 22, 59);

  // Notes lines
  if (noteLines.length > 0) {
    ctx.fillStyle = '#475569';
    ctx.font = `500 22px ${CJK_FONT_STACK}`;
    let ny = headerH + 26;
    for (const line of noteLines) {
      ctx.fillText(line, 34, ny);
      ny += 30;
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    heightMm: (heightPx / widthPx) * 186,
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar pelatihan.'));
    img.src = src;
  });
}

function imageToJpegDataUrl(img: HTMLImageElement): { dataUrl: string; width: number; height: number } {
  const maxDim = 1100;
  let w = img.naturalWidth || img.width || 800;
  let h = img.naturalHeight || img.height || 600;
  if (w > maxDim || h > maxDim) {
    const scale = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.82),
    width: w,
    height: h,
  };
}

function sanitizeFileName(name: string): string {
  return (name || 'pelatihan')
    .replace(/[^\w\u4e00-\u9fa5\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60) || 'pelatihan';
}

export async function exportCombinedTrainingPhotosPdf(params: {
  material: TrainingMaterial;
  reportsByGroup: Array<{ groupUnit: AttendanceGroupUnit; report: TrainingReport }>;
  lang: 'id' | 'zh';
}): Promise<void> {
  const { material, reportsByGroup, lang } = params;
  const isZh = lang === 'zh';

  if (reportsByGroup.length === 0) {
    throw new Error(
      isZh ? '暂无可导出的培训照片。' : 'Belum ada foto pelatihan yang dapat digabungkan.'
    );
  }

  const totalGroups = material.targetGroups?.length || reportsByGroup.length;
  const completedGroups = reportsByGroup.length;
  const verifiedGroups = reportsByGroup.filter((x) => x.report.status === 'VERIFIED').length;
  const totalParticipants = reportsByGroup.reduce(
    (sum, x) => sum + (Number(x.report.participantCount) || 0),
    0
  );
  const totalPhotos = reportsByGroup.reduce(
    (sum, x) => sum + getReportPhotos(x.report).length,
    0
  );

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const marginX = 12;
  const contentW = pageW - marginX * 2; // 186mm
  const bottomLimit = pageH - 14; // reserve footer space

  // Render Page 1 main title header banner
  const mainHeader = renderHeaderBannerDataUrl({
    material,
    totalGroups,
    completedGroups,
    verifiedGroups,
    totalParticipants,
    totalPhotos,
    lang,
  });
  doc.addImage(mainHeader.dataUrl, 'PNG', marginX, 10, contentW, mainHeader.heightMm);
  let cursorY = 10 + mainHeader.heightMm + 6;

  // Mini header for continuation pages
  const miniHeader = renderMiniHeaderDataUrl(material.title, lang);

  for (const item of reportsByGroup) {
    const photoSources = getReportPhotos(item.report);
    const count = photoSources.length;

    const grpHeader = renderGroupHeaderDataUrl({
      groupUnit: item.groupUnit,
      report: item.report,
      photoCount: count,
      lang,
    });

    // Determine photo row height based on photo count (fits 2 groups cleanly on A4)
    const maxPhotoAreaH = count <= 1 ? 74 : count === 2 ? 64 : 52;
    const captionH = 6;
    const blockPadding = 4;
    const estimatedBlockH = grpHeader.heightMm + blockPadding + maxPhotoAreaH + captionH + 6;

    if (cursorY + estimatedBlockH > bottomLimit) {
      doc.addPage();
      doc.addImage(miniHeader.dataUrl, 'PNG', marginX, 8, contentW, miniHeader.heightMm);
      cursorY = 8 + miniHeader.heightMm + 6;
    }

    const blockStartY = cursorY;

    // Outer card border drawn after header/photos
    doc.addImage(grpHeader.dataUrl, 'PNG', marginX, cursorY, contentW, grpHeader.heightMm);
    cursorY += grpHeader.heightMm + 3;

    // Draw photos in clean proportional grid (1, 2, or 3 columns)
    const gap = count === 3 ? 3 : 4;
    const innerPad = 3;
    const availW = contentW - innerPad * 2;
    const slotW =
      count === 1
        ? Math.min(132, availW)
        : (availW - gap * (count - 1)) / count;
    const startX =
      count === 1
        ? marginX + (contentW - slotW) / 2
        : marginX + innerPad;

    for (let i = 0; i < count; i++) {
      const slotX = startX + i * (slotW + gap);

      // Frame background
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(slotX, cursorY, slotW, maxPhotoAreaH, 1.5, 1.5, 'FD');

      try {
        const imgEl = await loadImageElement(photoSources[i]);
        const normalized = imageToJpegDataUrl(imgEl);
        const aspect = normalized.width / normalized.height;
        const pad = 1.5;
        const boxW = slotW - pad * 2;
        const boxH = maxPhotoAreaH - pad * 2;
        let drawW = boxW;
        let drawH = drawW / aspect;
        if (drawH > boxH) {
          drawH = boxH;
          drawW = drawH * aspect;
        }
        const drawX = slotX + (slotW - drawW) / 2;
        const drawY = cursorY + (maxPhotoAreaH - drawH) / 2;
        doc.addImage(normalized.dataUrl, 'JPEG', drawX, drawY, drawW, drawH);
      } catch {
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(
          isZh ? '图片加载失败' : 'Foto gagal dimuat',
          slotX + slotW / 2,
          cursorY + maxPhotoAreaH / 2,
          { align: 'center' }
        );
      }

      // Caption beneath each photo frame
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        isZh ? `${item.groupUnit} · 照片 ${i + 1}/${count}` : `${item.groupUnit} · Foto ${i + 1}/${count}`,
        slotX + slotW / 2,
        cursorY + maxPhotoAreaH + 4,
        { align: 'center' }
      );
    }

    cursorY += maxPhotoAreaH + captionH + 2;

    // Group outer card border
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, blockStartY, contentW, cursorY - blockStartY, 2, 2, 'S');

    cursorY += 6;
  }

  // Footers on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageH - 10, pageW - marginX, pageH - 10);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('QM-GP INTELLIGENCE · PT. TTRI', marginX, pageH - 5.5);
    doc.text(
      isZh ? `第 ${p} 页 / 共 ${pageCount} 页` : `Halaman ${p} / ${pageCount}`,
      pageW - marginX,
      pageH - 5.5,
      { align: 'right' }
    );
  }

  const safeTitle = sanitizeFileName(material.title);
  const datePart = material.targetDate || new Date().toISOString().slice(0, 10);
  doc.save(`Dokumentasi_Pelatihan_${safeTitle}_${datePart}.pdf`);
}
