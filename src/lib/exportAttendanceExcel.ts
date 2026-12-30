import ExcelJS from 'exceljs';
import type { AttendanceApprovalStatus, AttendanceStatusCode } from '../types/qmgp';
import {
  ATTENDANCE_BOTTOM_WARNINGS,
  ATTENDANCE_LEGEND_PAIRS,
  ATTENDANCE_STATUS_META,
  OVERSHIFT_META,
  REGULER_VISUAL_META,
  SHIFT_VISUAL_META,
  formatCyclePeriodLabel,
  getEffectiveCellStatus,
  groupDaysByMonth,
  type AttendanceDayInfo,
  type AttendanceGroup,
  type AttendanceRangeMode,
  type AttendanceRosterEntry,
} from './attendanceUtils';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF334155' } },
  left: { style: 'thin', color: { argb: 'FF334155' } },
  bottom: { style: 'thin', color: { argb: 'FF334155' } },
  right: { style: 'thin', color: { argb: 'FF334155' } },
};

function solidFill(hexWithoutHash: string): ExcelJS.Fill {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${hexWithoutHash}` },
  };
}

export async function exportMonthlyAttendanceToExcel(params: {
  yearMonth: string;
  rangeMode: AttendanceRangeMode;
  groupUnit: AttendanceGroup;
  members: AttendanceRosterEntry[];
  days: AttendanceDayInfo[];
  records: Record<string, AttendanceStatusCode>;
  employeeAliases: Record<string, string>;
  notes?: string;
  approvalStatus?: AttendanceApprovalStatus;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNotes?: string;
}): Promise<void> {
  const {
    yearMonth,
    rangeMode,
    groupUnit,
    members,
    days,
    records,
    employeeAliases,
    notes,
    approvalStatus,
    approvedByName,
    approvedByRole,
    approvedAt,
    approvalNotes,
  } = params;

  const isReguler = groupUnit === 'REGULER';
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QM-GP Intelligence PT. TTRI';
  wb.created = new Date();

  const sheetName = `${groupUnit.replace(/\s+/g, '')}_${yearMonth}`;
  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }],
  });

  const recapHeaders = ['H', 'OFF', 'SPL', 'SD', 'IZIN', 'CFV', 'CL', 'CT', 'CM', 'HL/M', 'LAIN', 'TDK HADIR'];
  const totalCols = 1 + days.length + recapHeaders.length;
  const monthSpans = groupDaysByMonth(days);

  // Row 1: Top banner matching reference image with spanning month headers (e.g. DESEMBER 2026 | JANUARI 2027)
  ws.getCell(1, 1).value = 'QM. GP';
  ws.getCell(1, 1).fill = solidFill('4ADE80');
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FF052E16' } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(1, 1).border = THIN_BORDER;

  let spanStartCol = 2;
  monthSpans.forEach((span, idx) => {
    const spanEndCol = spanStartCol + span.count - 1;
    if (spanEndCol > spanStartCol) {
      ws.mergeCells(1, spanStartCol, 1, spanEndCol);
    }
    const cell = ws.getCell(1, spanStartCol);
    cell.value = `${span.labelId} · ${span.labelZh}`;
    cell.fill = solidFill(idx % 2 === 0 ? '4ADE80' : '86EFAC');
    cell.font = { bold: true, size: 12, color: { argb: 'FF052E16' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = spanStartCol; c <= spanEndCol; c++) {
      ws.getCell(1, c).border = THIN_BORDER;
    }
    spanStartCol = spanEndCol + 1;
  });

  ws.mergeCells(1, 2 + days.length, 1, totalCols);
  const recapTitle = ws.getCell(1, 2 + days.length);
  recapTitle.value = 'REKAP ABSENSI';
  recapTitle.fill = solidFill('CBD5E1');
  recapTitle.font = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
  recapTitle.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 2 + days.length; c <= totalCols; c++) {
    ws.getCell(1, c).border = THIN_BORDER;
  }
  ws.getRow(1).height = 28;

  // Row 2..5: Group box + Date/Cycle/Day/Shift headers
  ws.mergeCells(2, 1, 5, 1);
  const groupBox = ws.getCell(2, 1);
  groupBox.value = `${groupUnit}\n${formatCyclePeriodLabel(yearMonth, rangeMode, 'id')}\n(${members.length} Org)`;
  groupBox.fill = solidFill('FACC15');
  groupBox.font = { bold: true, size: 10.5, color: { argb: 'FF1E293B' } };
  groupBox.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  for (let r = 2; r <= 5; r++) {
    ws.getCell(r, 1).border = THIN_BORDER;
    ws.getCell(r, 1).fill = solidFill('FACC15');
  }

  days.forEach((d, idx) => {
    const col = 2 + idx;
    const c2 = ws.getCell(2, col);
    c2.value = d.isRedDate ? `${d.day}\nMERAH` : d.day;
    c2.fill = solidFill(d.isRedDate ? 'FEE2E2' : 'FFFFFF');
    c2.font = {
      bold: true,
      size: d.isRedDate ? 8.5 : 10.5,
      color: { argb: d.isRedDate ? 'FFDC2626' : 'FF0F172A' },
    };
    c2.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c2.border = THIN_BORDER;

    const c3 = ws.getCell(3, col);
    c3.value = d.cycleDayNumber;
    c3.fill = solidFill(d.isOvershift ? 'FEF9C3' : 'F8FAFC');
    c3.font = { bold: true, size: 9, color: { argb: 'FF334155' } };
    c3.alignment = { horizontal: 'center', vertical: 'middle' };
    c3.border = THIN_BORDER;

    const c4 = ws.getCell(4, col);
    c4.value = d.dayShortId;
    c4.fill = solidFill(d.isRedDate ? 'FCA5A5' : d.isOvershift ? 'FDE047' : 'F1F5F9');
    c4.font = {
      bold: true,
      size: 10,
      color: { argb: d.isRedDate ? 'FF991B1B' : 'FF0F172A' },
    };
    c4.alignment = { horizontal: 'center', vertical: 'middle' };
    c4.border = THIN_BORDER;

    const c5 = ws.getCell(5, col);
    if (d.isReguler) {
      c5.value = d.isRedDate ? 'LIBUR' : 'REGULER';
      c5.fill = solidFill(d.isRedDate ? 'EF4444' : REGULER_VISUAL_META.excelBgHex);
      c5.font = {
        bold: true,
        size: 7.5,
        color: { argb: d.isRedDate ? 'FFFFFFFF' : `FF${REGULER_VISUAL_META.excelFgHex}` },
      };
    } else {
      const shiftMeta = SHIFT_VISUAL_META[d.baseShift];
      c5.value = d.isOvershift ? 'OVERSHIFT' : shiftMeta.labelId.toUpperCase();
      c5.fill = solidFill(d.isOvershift ? 'FACC15' : shiftMeta.excelBgHex);
      c5.font = {
        bold: true,
        size: 7.5,
        color: { argb: d.isOvershift ? 'FF422006' : `FF${shiftMeta.excelFgHex}` },
      };
    }
    c5.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c5.border = THIN_BORDER;
  });

  recapHeaders.forEach((lbl, idx) => {
    const col = 2 + days.length + idx;
    ws.mergeCells(2, col, 5, col);
    const cell = ws.getCell(2, col);
    cell.value = lbl;
    cell.fill = solidFill(lbl === 'TDK HADIR' ? 'FCA5A5' : 'E2E8F0');
    cell.font = {
      bold: true,
      size: 8.5,
      color: { argb: lbl === 'TDK HADIR' ? 'FF7F1D1D' : 'FF0F172A' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let r = 2; r <= 5; r++) {
      ws.getCell(r, col).border = THIN_BORDER;
    }
  });

  ws.getRow(2).height = 24;
  ws.getRow(3).height = 16;
  ws.getRow(4).height = 18;
  ws.getRow(5).height = 16;

  const absentPerDay = new Array<number>(days.length).fill(0);
  const presentPerDay = new Array<number>(days.length).fill(0);

  let rowIdx = 6;
  members.forEach((m) => {
    const memberId = m.id;
    const alias = employeeAliases[memberId] || '';
    const nameCell = ws.getCell(rowIdx, 1);
    const lines = [m.fullName];
    if (alias) lines.push(alias);
    const idLabel = m.idCardNumber || (m.isManual ? 'MANUAL' : '-');
    lines.push(
      m.isManual
        ? `${idLabel} · ${m.groupUnit || 'LUAR DIVISI'}`
        : isReguler || m.isExtraFromOtherGroup
        ? `${idLabel} · ${m.groupUnit}`
        : `(${idLabel})`
    );
    nameCell.value = lines.join('\n');
    nameCell.fill = solidFill('FDE047');
    nameCell.font = { bold: true, size: 8.5, color: { argb: 'FF0F172A' } };
    nameCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    nameCell.border = THIN_BORDER;

    const counts: Record<AttendanceStatusCode, number> = {
      HADIR: 0,
      OFF: 0,
      SPL: 0,
      SD: 0,
      BREAK: 0,
      NEW: 0,
      IZIN: 0,
      CFV: 0,
      CL: 0,
      CT: 0,
      CM: 0,
      HL: 0,
      HLM: 0,
      HM: 0,
      DPP: 0,
      T: 0,
      K: 0,
      SAKIT: 0,
      CFM: 0,
    };
    let absentTotal = 0;

    days.forEach((d, dIdx) => {
      const col = 2 + dIdx;
      const status = getEffectiveCellStatus(records, memberId, d);
      counts[status]++;
      if (ATTENDANCE_STATUS_META[status].countsAsAbsent) {
        absentTotal++;
        absentPerDay[dIdx]++;
      } else {
        presentPerDay[dIdx]++;
      }

      const cell = ws.getCell(rowIdx, col);
      if (status === 'HADIR') {
        cell.value = `${d.hoursTop}\n${d.hoursBottom}`;
        const bgHex = d.isReguler
          ? REGULER_VISUAL_META.excelBgHex
          : d.isOvershift
          ? OVERSHIFT_META.excelBgHex
          : SHIFT_VISUAL_META[d.baseShift].excelBgHex;
        const fgHex = d.isReguler
          ? REGULER_VISUAL_META.excelFgHex
          : d.isOvershift
          ? OVERSHIFT_META.excelFgHex
          : SHIFT_VISUAL_META[d.baseShift].excelFgHex;
        cell.fill = solidFill(bgHex);
        cell.font = { bold: d.isOvershift, size: 7.5, color: { argb: `FF${fgHex}` } };
      } else {
        const meta = ATTENDANCE_STATUS_META[status];
        cell.value = status;
        cell.fill = solidFill(meta.excelBgHex);
        cell.font = { bold: true, size: 8.5, color: { argb: `FF${meta.excelFgHex}` } };
      }
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;
    });

    const recapVals = [
      counts.HADIR + counts.NEW,
      counts.OFF,
      counts.SPL,
      counts.SD + counts.SAKIT,
      counts.IZIN,
      counts.CFV + counts.CFM,
      counts.CL,
      counts.CT,
      counts.CM,
      counts.HL + counts.HLM + counts.HM,
      counts.BREAK + counts.DPP + counts.T + counts.K,
      absentTotal,
    ];
    recapVals.forEach((val, rIdx) => {
      const col = 2 + days.length + rIdx;
      const cell = ws.getCell(rowIdx, col);
      cell.value = val;
      cell.fill = solidFill(rIdx === recapVals.length - 1 ? 'FEF2F2' : 'F8FAFC');
      cell.font = {
        bold: rIdx === recapVals.length - 1 || val > 0,
        size: 9,
        color: { argb: rIdx === recapVals.length - 1 && val > 0 ? 'FFDC2626' : 'FF0F172A' },
      };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = THIN_BORDER;
    });

    ws.getRow(rowIdx).height = isReguler ? 32 : 28;
    rowIdx++;
  });

  // Footer: TGL
  ws.getCell(rowIdx, 1).value = 'TGL';
  ws.getCell(rowIdx, 1).fill = solidFill('FACC15');
  ws.getCell(rowIdx, 1).font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
  ws.getCell(rowIdx, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(rowIdx, 1).border = THIN_BORDER;
  days.forEach((d, idx) => {
    const c = ws.getCell(rowIdx, 2 + idx);
    c.value = d.day;
    c.fill = solidFill(d.isRedDate ? 'FEE2E2' : 'FFFFFF');
    c.font = { bold: true, size: 10, color: { argb: d.isRedDate ? 'FFDC2626' : 'FF0F172A' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = THIN_BORDER;
  });
  for (let i = 0; i < recapHeaders.length; i++) {
    const c = ws.getCell(rowIdx, 2 + days.length + i);
    c.value = '';
    c.fill = solidFill('F1F5F9');
    c.border = THIN_BORDER;
  }
  ws.getRow(rowIdx).height = 20;
  rowIdx++;

  // Footer: JUMLAH TIDAK HADIR
  ws.getCell(rowIdx, 1).value = 'JUMLAH TIDAK HADIR';
  ws.getCell(rowIdx, 1).fill = solidFill('EC4899');
  ws.getCell(rowIdx, 1).font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
  ws.getCell(rowIdx, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(rowIdx, 1).border = THIN_BORDER;
  absentPerDay.forEach((cnt, idx) => {
    const c = ws.getCell(rowIdx, 2 + idx);
    c.value = cnt;
    c.fill = solidFill('FCE7F3');
    c.font = { bold: true, size: 10, color: { argb: 'FF831843' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = THIN_BORDER;
  });
  for (let i = 0; i < recapHeaders.length; i++) {
    const c = ws.getCell(rowIdx, 2 + days.length + i);
    c.value = i === recapHeaders.length - 1 ? absentPerDay.reduce((a, b) => a + b, 0) : '';
    c.fill = solidFill('FCE7F3');
    c.font = { bold: true, size: 10, color: { argb: 'FF831843' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = THIN_BORDER;
  }
  ws.getRow(rowIdx).height = 22;
  rowIdx++;

  // Footer: Total Karyawan + Hadir Count
  ws.getCell(rowIdx, 1).value = members.length;
  ws.getCell(rowIdx, 1).fill = solidFill('FACC15');
  ws.getCell(rowIdx, 1).font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  ws.getCell(rowIdx, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(rowIdx, 1).border = THIN_BORDER;
  days.forEach((d, idx) => {
    const c = ws.getCell(rowIdx, 2 + idx);
    c.value = `${d.dayShortId}\n(${presentPerDay[idx]})`;
    c.fill = solidFill(d.isOvershift ? 'FEF08A' : 'F8FAFC');
    c.font = { bold: true, size: 9, color: { argb: 'FF0F172A' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  });
  for (let i = 0; i < recapHeaders.length; i++) {
    const c = ws.getCell(rowIdx, 2 + days.length + i);
    c.value = '';
    c.fill = solidFill('E2E8F0');
    c.border = THIN_BORDER;
  }
  ws.getRow(rowIdx).height = 24;
  rowIdx += 2;

  // Legend & ACC stamp
  ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const legCell = ws.getCell(rowIdx, 1);
  legCell.value = isReguler
    ? 'REGULER (08:00–17:00) = Biru Muda | Minggu & Tanggal Merah = MERAH (OFF)'
    : 'PAGI (08:00–16:00) = Biru | SIANG (16:00–24:00) = Hijau | MALAM (24:00–08:00) = Merah Muda | RABU = OVERSHIFT (Kuning) | Hari Minggu bukan tanggal merah otomatis';
  legCell.font = { italic: true, size: 9, color: { argb: 'FF475569' } };
  legCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  rowIdx++;

  ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const accCell = ws.getCell(rowIdx, 1);
  const statusLabel =
    approvalStatus === 'APPROVED'
      ? `SUDAH DI-ACC FINAL SUPERVISOR (${approvedByName || '-'} · ${approvedByRole || 'Supervisor'} · ${approvedAt ? new Date(approvedAt).toLocaleString('id-ID') : '-'})`
      : approvalStatus === 'ADMIN_VERIFIED'
      ? 'TERVERIFIKASI ADMIN — MENUNGGU ACC SUPERVISOR (TERKUNCI)'
      : approvalStatus === 'PJ_SUBMITTED'
      ? 'DISETUJUI PJ — MENUNGGU VERIFIKASI ADMIN (TERKUNCI)'
      : approvalStatus === 'ADMIN_REJECTED'
      ? 'DITOLAK ADMIN — PORTAL TERBUKA UNTUK REVISI PJ'
      : approvalStatus === 'REJECTED'
      ? `DIKEMBALIKAN SUPERVISOR UNTUK REVISI (${approvedByName || '-'}${approvalNotes ? ` · ${approvalNotes}` : ''})`
      : 'TAHAP PERUBAHAN (DRAFT — BELUM DISETUJUI PJ)';
  accCell.value = `Status Persetujuan: ${statusLabel}`;
  accCell.font = {
    bold: true,
    size: 9.5,
    color: {
      argb:
        approvalStatus === 'APPROVED'
          ? 'FF047857'
          : approvalStatus === 'ADMIN_VERIFIED' || approvalStatus === 'PJ_SUBMITTED'
          ? 'FF1D4ED8'
          : approvalStatus === 'REJECTED' || approvalStatus === 'ADMIN_REJECTED'
          ? 'FFB91C1C'
          : 'FF92400E',
    },
  };
  accCell.alignment = { horizontal: 'left', vertical: 'middle' };
  rowIdx++;

  if (notes) {
    ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const noteCell = ws.getCell(rowIdx, 1);
    noteCell.value = `Catatan: ${notes}`;
    noteCell.font = { size: 9.5, color: { argb: 'FF1E293B' } };
    noteCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    rowIdx++;
  }

  rowIdx++;
  // 2-column bilingual abbreviation legend table (exact Image 2 format)
  const midCol = Math.max(4, Math.min(8, Math.floor(totalCols / 3)));
  const rightEndCol = Math.min(totalCols, midCol * 2);
  for (const [leftText, rightText] of ATTENDANCE_LEGEND_PAIRS) {
    ws.mergeCells(rowIdx, 1, rowIdx, midCol);
    const lc = ws.getCell(rowIdx, 1);
    lc.value = leftText;
    lc.font = { bold: true, size: 9, color: { argb: 'FF0F172A' } };
    lc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    for (let c = 1; c <= midCol; c++) {
      ws.getCell(rowIdx, c).border = THIN_BORDER;
    }

    ws.mergeCells(rowIdx, midCol + 1, rowIdx, rightEndCol);
    const rc = ws.getCell(rowIdx, midCol + 1);
    rc.value = rightText;
    rc.font = { bold: true, size: 9, color: { argb: 'FF0F172A' } };
    rc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    for (let c = midCol + 1; c <= rightEndCol; c++) {
      ws.getCell(rowIdx, c).border = THIN_BORDER;
    }
    ws.getRow(rowIdx).height = 18;
    rowIdx++;
  }

  // 5 red bilingual bottom warning notes (exact Image 2 format)
  for (const warning of ATTENDANCE_BOTTOM_WARNINGS) {
    ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const wc = ws.getCell(rowIdx, 1);
    wc.value = warning;
    wc.font = { bold: false, size: 8.5, color: { argb: 'FFDC2626' } };
    wc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    ws.getRow(rowIdx).height = 17;
    rowIdx++;
  }

  ws.getColumn(1).width = 27;
  for (let i = 0; i < days.length; i++) {
    ws.getColumn(2 + i).width = 9.5;
  }
  for (let i = 0; i < recapHeaders.length; i++) {
    ws.getColumn(2 + days.length + i).width = i === recapHeaders.length - 1 ? 10 : 5.5;
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Absensi_${groupUnit.replace(/\s+/g, '_')}_${yearMonth}_${rangeMode === 'CYCLE_20_20' ? '20to20' : 'full'}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
