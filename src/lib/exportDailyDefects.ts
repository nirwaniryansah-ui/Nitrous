import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ORG_OPERATIONAL_GROUPS,
  type DailyDefectEntry,
  type InspectionGroupUnit,
  type InspectionPhoto,
} from '../types/qmgp';

export type DefectExportScope = 'ALL' | InspectionGroupUnit;

interface ExportDefectsParams {
  defects: DailyDefectEntry[];
  photos: InspectionPhoto[];
  scope: DefectExportScope;
  lang: 'id' | 'zh';
  dateLocale: string;
  actorName: string;
  actorRole: string;
}

function getCreatedAtMs(entry: DailyDefectEntry): number {
  const ts = entry.createdAt;
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: unknown }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

/**
 * Sort defects strictly in input sequence (oldest first -> newest last)
 * so row numbering matches exact order of data entry ("runtutan seperti data pengisian").
 */
export function sortDefectsByInputSequence(
  defects: DailyDefectEntry[],
  order: 'asc' | 'desc' = 'asc'
): DailyDefectEntry[] {
  const copy = [...defects];
  copy.sort((a, b) => {
    const da = (a.date || '').localeCompare(b.date || '');
    if (da !== 0) return order === 'asc' ? da : -da;
    const ta = getCreatedAtMs(a);
    const tb = getCreatedAtMs(b);
    if (ta !== tb) return order === 'asc' ? ta - tb : tb - ta;
    const na = (a.defectNumber || '').localeCompare(b.defectNumber || '');
    return order === 'asc' ? na : -na;
  });
  return copy;
}

function levelLabelText(level: DailyDefectEntry['level'], lang: 'id' | 'zh'): string {
  if (level === 'H') return lang === 'zh' ? 'H - 严重' : 'H - Parah';
  if (level === 'M') return lang === 'zh' ? 'M - 中度' : 'M - Sedang';
  return lang === 'zh' ? 'L - 轻微/一般' : 'L - Menengah/Ringan';
}

function kindLabelText(kind: DailyDefectEntry['defectKind'], lang: 'id' | 'zh'): string {
  if (kind === 'Cacat Bentuk') return lang === 'zh' ? '形状缺陷' : 'Cacat Bentuk';
  return lang === 'zh' ? '表面缺陷' : 'Cacat Permukaan';
}

function verifierLabelText(entry: DailyDefectEntry, lang: 'id' | 'zh'): string {
  if (!entry.verified) {
    return entry.level === 'H'
      ? lang === 'zh'
        ? '待主管 (Supervisor) 核验'
        : 'Menunggu Supervisor'
      : lang === 'zh'
      ? '待负责人 / 副负责人核验'
      : 'Menunggu PJ / Wakil PJ';
  }
  const by = `${entry.verifiedByName || '-'}${entry.verifiedByRole ? ` (${entry.verifiedByRole})` : ''}`;
  const at = entry.verifiedAt ? ` · ${entry.verifiedAt.slice(0, 10)}` : '';
  const notes = entry.verificationNotes?.trim() ? `\n${entry.verificationNotes.trim()}` : '';
  return `${by}${at}${notes}`;
}

function buildHeaders(lang: 'id' | 'zh'): string[] {
  if (lang === 'zh') {
    return [
      '序号',
      '1. 日期',
      '2. 地点',
      '3. 检验员',
      '4. 钢材编号',
      '5. 缺陷类型',
      '缺陷说明',
      '等级',
      '班组',
      '班次',
      '缺陷编号',
      '照片佐证',
      '核验状态',
      '核验人及备注',
    ];
  }
  return [
    'No',
    '1. Tanggal',
    '2. Lokasi',
    '3. Inspektor',
    '4. Kode Baja',
    '5. Jenis Cacat',
    'Uraian Cacat',
    'Tingkat',
    'Grup',
    'Shift',
    'ID Cacat',
    'Foto Bukti',
    'Status Verifikasi',
    'Verifikator & Catatan',
  ];
}

function buildRowValues(
  entry: DailyDefectEntry,
  idx: number,
  lang: 'id' | 'zh',
  photo?: InspectionPhoto
): string[] {
  const status = entry.verified
    ? lang === 'zh'
      ? '已核验'
      : 'Terverifikasi'
    : lang === 'zh'
    ? '待核验'
    : 'Menunggu Verifikasi';
  const photoCell = photo
    ? photo.fileName || (lang === 'zh' ? '有照片' : 'Ada Foto')
    : entry.photoFileName || '-';

  return [
    String(idx + 1),
    entry.date || '-',
    entry.location || '-',
    entry.inspectorName || '-',
    entry.steelCode || '-',
    kindLabelText(entry.defectKind, lang),
    entry.description || '-',
    levelLabelText(entry.level, lang),
    entry.groupUnit || '-',
    entry.shift || '-',
    entry.defectNumber || '-',
    photoCell,
    status,
    verifierLabelText(entry, lang),
  ];
}

function scopeDisplayName(scope: DefectExportScope, lang: 'id' | 'zh'): string {
  if (scope === 'ALL') {
    return lang === 'zh' ? '全部班组（全量记录）' : 'Seluruh Grup (Keseluruhan)';
  }
  return scope;
}

function filterByScope(defects: DailyDefectEntry[], scope: DefectExportScope): DailyDefectEntry[] {
  const sorted = sortDefectsByInputSequence(defects, 'asc');
  if (scope === 'ALL') return sorted;
  return sorted.filter((d) => d.groupUnit === scope);
}

function parseDataUrlImage(dataUrl?: string): { base64: string; extension: 'jpeg' | 'png' } | null {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  const match = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i);
  if (!match) return null;
  const fmt = match[1].toLowerCase();
  if (fmt === 'webp') return null;
  return {
    extension: fmt === 'png' ? 'png' : 'jpeg',
    base64: match[2],
  };
}

function computeAutoWidths(headers: string[], rows: string[][]): number[] {
  const mins = [5, 13, 18, 18, 15, 16, 30, 18, 10, 9, 18, 18, 16, 26];
  const maxs = [7, 15, 28, 26, 24, 22, 48, 22, 13, 12, 22, 22, 20, 42];
  return headers.map((h, colIdx) => {
    let best = Math.max(mins[colIdx] ?? 12, h.length + 2);
    rows.forEach((row) => {
      const val = String(row[colIdx] ?? '');
      val.split('\n').forEach((part) => {
        if (part.length + 2 > best) best = part.length + 2;
      });
    });
    return Math.min(maxs[colIdx] ?? 40, Math.max(mins[colIdx] ?? 10, best));
  });
}

function estimateRowHeight(values: string[], colWidths: number[], hasEmbeddedPhoto: boolean): number {
  let maxLines = 1;
  values.forEach((raw, idx) => {
    const text = String(raw ?? '');
    const charsPerLine = Math.max(8, Math.floor((colWidths[idx] || 18) * 0.92));
    const lines = text.split('\n').reduce((sum, part) => {
      return sum + Math.max(1, Math.ceil(part.length / charsPerLine));
    }, 0);
    if (lines > maxLines) maxLines = lines;
  });
  const textHeight = Math.max(24, maxLines * 14.5 + 10);
  return hasEmbeddedPhoto ? Math.max(textHeight, 62) : textHeight;
}

export async function exportDailyDefectsToExcel(params: ExportDefectsParams): Promise<void> {
  const { defects, photos, scope, lang, dateLocale, actorName, actorRole } = params;
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'QM-GP PT. TTRI';
  workbook.created = new Date();

  const photoMap = new Map<string, InspectionPhoto>();
  photos.forEach((p) => {
    if (p.id) photoMap.set(p.id, p);
  });

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  };

  const headers = buildHeaders(lang);
  const colCount = headers.length;
  const photoColIndex = 11; // 0-based index of "Foto Bukti" column

  const populateSheet = (sheetName: string, sheetDefects: DailyDefectEntry[], label: string) => {
    const safeName = sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
    const sheet = workbook.addWorksheet(safeName, {
      views: [{ state: 'frozen', ySplit: 3 }],
    });

    const rowData = sheetDefects.map((entry, idx) =>
      buildRowValues(entry, idx, lang, entry.photoId ? photoMap.get(entry.photoId) : undefined)
    );
    const colWidths = computeAutoWidths(headers, rowData);
    sheet.columns = headers.map((_, idx) => ({
      width: colWidths[idx],
    }));

    // Title Row
    sheet.mergeCells(1, 1, 1, colCount);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value =
      lang === 'zh'
        ? `PT. TTRI · QM-GP 每日缺陷检查完整清单 — ${label}`
        : `PT. TTRI · QM-GP DAFTAR LENGKAP CACAT HARIAN — ${label}`;
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF102A43' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(1).height = 28;
    for (let c = 1; c <= colCount; c += 1) sheet.getCell(1, c).border = thinBorder;

    // Metadata Row (explicitly states NO time range cutoff)
    sheet.mergeCells(2, 1, 2, colCount);
    const metaCell = sheet.getCell(2, 1);
    metaCell.value =
      lang === 'zh'
        ? `时间范围：全部历史数据（无时间限制）  |  总计：${sheetDefects.length} 条  |  导出人：${actorName} (${actorRole})  |  导出时间：${new Date().toLocaleString(dateLocale)}`
        : `Rentang Waktu: Seluruh Data (Tanpa Batas Waktu)  |  Total: ${sheetDefects.length} Cacat  |  Diunduh oleh: ${actorName} (${actorRole})  |  Waktu Unduh: ${new Date().toLocaleString(dateLocale)}`;
    metaCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF334155' } };
    metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
    sheet.getRow(2).height = 20;
    for (let c = 1; c <= colCount; c += 1) sheet.getCell(2, c).border = thinBorder;

    // Header Row (exact input order)
    const headerRow = sheet.addRow(headers);
    headerRow.height = 30;
    headerRow.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = thinBorder;
    });

    sheet.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: 3, column: colCount },
    };

    if (sheetDefects.length === 0) {
      sheet.mergeCells(4, 1, 4, colCount);
      const emptyCell = sheet.getCell(4, 1);
      emptyCell.value =
        lang === 'zh' ? '暂无缺陷记录。' : 'Belum ada data cacat untuk cakupan ini.';
      emptyCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
      emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
      sheet.getRow(4).height = 26;
      for (let c = 1; c <= colCount; c += 1) sheet.getCell(4, c).border = thinBorder;
      return;
    }

    sheetDefects.forEach((entry, rIdx) => {
      const photo = entry.photoId ? photoMap.get(entry.photoId) : undefined;
      const parsedImg = parseDataUrlImage(photo?.storageUrl);
      const values = rowData[rIdx];
      const displayValues = parsedImg
        ? values.map((v, i) => (i === photoColIndex ? '' : v))
        : values;

      const excelRow = sheet.addRow(displayValues);
      excelRow.height = estimateRowHeight(values, colWidths, Boolean(parsedImg));
      const rowNum = excelRow.number;

      const baseBg = rIdx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
      excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const isLeftAlign =
          colNumber === 3 || colNumber === 4 || colNumber === 5 || colNumber === 7 || colNumber === 14;
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };

        // Subtle tint for severity level cell (column 8)
        if (colNumber === 8) {
          if (entry.level === 'H') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
          } else if (entry.level === 'M') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF92400E' } };
          } else {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF075985' } };
          }
        }

        // Subtle tint for verification status cell (column 13)
        if (colNumber === 13) {
          if (entry.verified) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
            cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF166534' } };
          } else {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
            cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF854D0E' } };
          }
        }

        cell.alignment = {
          vertical: 'middle',
          horizontal: isLeftAlign ? 'left' : 'center',
          wrapText: true,
        };
        cell.border = thinBorder;
      });

      if (parsedImg) {
        try {
          const imgId = workbook.addImage({
            base64: parsedImg.base64,
            extension: parsedImg.extension,
          });
          sheet.addImage(imgId, {
            tl: { col: photoColIndex + 0.12, row: rowNum - 1 + 0.1 },
            ext: { width: 72, height: 54 },
            editAs: 'oneCell',
          });
        } catch {
          excelRow.getCell(photoColIndex + 1).value = values[photoColIndex];
        }
      }
    });
  };

  if (scope === 'ALL') {
    const allSorted = filterByScope(defects, 'ALL');
    populateSheet(
      lang === 'zh' ? '全部班组' : 'Semua Grup',
      allSorted,
      scopeDisplayName('ALL', lang)
    );
    ORG_OPERATIONAL_GROUPS.forEach((grp) => {
      const grpRows = allSorted.filter((d) => d.groupUnit === grp);
      populateSheet(grp, grpRows, grp);
    });
    const ungrouped = allSorted.filter((d) => !d.groupUnit);
    if (ungrouped.length > 0) {
      populateSheet(
        lang === 'zh' ? '未指定班组' : 'Tanpa Grup',
        ungrouped,
        lang === 'zh' ? '未指定班组' : 'Tanpa Grup'
      );
    }
  } else {
    const scoped = filterByScope(defects, scope);
    populateSheet(scope, scoped, scope);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const scopeSlug = scope === 'ALL' ? 'SEMUA_GRUP' : scope.replace(/\s+/g, '_');
  a.download = `PT_TTRI_QMGP_CACAT_HARIAN_${scopeSlug}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportDailyDefectsToPdf(params: ExportDefectsParams): void {
  const { defects, photos, scope, lang, dateLocale, actorName, actorRole } = params;
  const scoped = filterByScope(defects, scope);
  const photoMap = new Map<string, InspectionPhoto>();
  photos.forEach((p) => {
    if (p.id) photoMap.set(p.id, p);
  });

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const label = scopeDisplayName(scope, lang);

  doc.setFontSize(13);
  doc.text(
    lang === 'zh'
      ? `PT. TTRI · QM-GP 每日缺陷检查完整清单 — ${label}`
      : `PT. TTRI · QM-GP DAFTAR LENGKAP CACAT HARIAN — ${label}`,
    12,
    14
  );
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    lang === 'zh'
      ? `时间范围：全部历史数据（无时间限制） | 总计：${scoped.length} 条 | 导出人：${actorName} (${actorRole}) | ${new Date().toLocaleString(dateLocale)}`
      : `Rentang Waktu: Seluruh Data (Tanpa Batas Waktu) | Total: ${scoped.length} Cacat | Diunduh oleh: ${actorName} (${actorRole}) | ${new Date().toLocaleString(dateLocale)}`,
    12,
    20
  );

  const headers = buildHeaders(lang);
  const body = scoped.map((entry, idx) =>
    buildRowValues(entry, idx, lang, entry.photoId ? photoMap.get(entry.photoId) : undefined)
  );

  autoTable(doc, {
    head: [headers],
    body: body.length > 0 ? body : [[lang === 'zh' ? '暂无数据' : 'Belum ada data cacat']],
    startY: 24,
    theme: 'grid',
    styles: {
      fontSize: 6.8,
      cellPadding: 2,
      overflow: 'linebreak',
      valign: 'middle',
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [16, 42, 67],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${lang === 'zh' ? '第' : 'Halaman'} ${data.pageNumber} / ${pageCount}`,
        doc.internal.pageSize.getWidth() - 28,
        doc.internal.pageSize.getHeight() - 6
      );
    },
  });

  const scopeSlug = scope === 'ALL' ? 'SEMUA_GRUP' : scope.replace(/\s+/g, '_');
  doc.save(`PT_TTRI_QMGP_CACAT_HARIAN_${scopeSlug}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
