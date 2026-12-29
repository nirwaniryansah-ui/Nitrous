import ExcelJS from 'exceljs';
import type { AttendanceStatusCode, OrgMember } from '../types/qmgp';
import {
  ATTENDANCE_STATUS_META,
  OVERSHIFT_META,
  SHIFT_VISUAL_META,
  formatYearMonthId,
  formatYearMonthZh,
  getEffectiveCellStatus,
  type AttendanceDayInfo,
  type AttendanceGroup,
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
  groupUnit: AttendanceGroup;
  members: OrgMember[];
  days: AttendanceDayInfo[];
  records: Record<string, AttendanceStatusCode>;
  employeeAliases: Record<string, string>;
  notes?: string;
  startDay: number;
}): Promise<void> {
  const { yearMonth, groupUnit, members, days, records, employeeAliases, notes, startDay } = params;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'QM-GP Intelligence PT. TTRI';
  wb.created = new Date();

  const sheetName = `${groupUnit.replace(/\s+/g, '')}_${yearMonth}`;
  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }],
  });

  const recapHeaders = ['H', 'OFF', 'SPL', 'S', 'I', 'CFM', 'CT', 'CM', 'TDK HADIR'];
  const totalCols = 1 + days.length + recapHeaders.length;

  // Row 1: Top banner matching reference image
  ws.getCell(1, 1).value = 'QM. GP';
  ws.getCell(1, 1).fill = solidFill('4ADE80');
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FF052E16' } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(1, 1).border = THIN_BORDER;

  ws.mergeCells(1, 2, 1, totalCols);
  const titleCell = ws.getCell(1, 2);
  titleCell.value = `ABSENSI BULANAN ${groupUnit} · ${formatYearMonthId(yearMonth).toUpperCase()} (${startDay}–${days[days.length - 1]?.day || ''}) / ${formatYearMonthZh(yearMonth)}印尼员工排班考勤表`;
  titleCell.fill = solidFill('4ADE80');
  titleCell.font = { bold: true, size: 13, color: { argb: 'FF052E16' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 2; c <= totalCols; c++) {
    ws.getCell(1, c).border = THIN_BORDER;
  }
  ws.getRow(1).height = 28;

  // Row 2: Tanggal + Label Merah
  ws.mergeCells(2, 1, 5, 1);
  const groupBox = ws.getCell(2, 1);
  groupBox.value = `${groupUnit}\n(${members.length} Org)`;
  groupBox.fill = solidFill('FACC15');
  groupBox.font = { bold: true, size: 13, color: { argb: 'FF1E293B' } };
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
      size: d.isRedDate ? 9 : 11,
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
    const shiftMeta = SHIFT_VISUAL_META[d.baseShift];
    c5.value = d.isOvershift ? 'OVERSHIFT' : shiftMeta.labelId.toUpperCase();
    c5.fill = solidFill(d.isOvershift ? 'FACC15' : shiftMeta.excelBgHex);
    c5.font = {
      bold: true,
      size: 7.5,
      color: { argb: d.isOvershift ? 'FF422006' : `FF${shiftMeta.excelFgHex}` },
    };
    c5.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c5.border = THIN_BORDER;
  });

  // Recap headers merged rows 2..5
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

  // Employee rows
  const absentPerDay = new Array<number>(days.length).fill(0);
  const presentPerDay = new Array<number>(days.length).fill(0);

  let rowIdx = 6;
  members.forEach((m) => {
    const memberId = m.id || m.idCardNumber;
    const alias = employeeAliases[memberId] || '';
    const nameCell = ws.getCell(rowIdx, 1);
    nameCell.value = alias
      ? `${m.fullName}\n${alias} (${m.idCardNumber})`
      : `${m.fullName}\n(${m.idCardNumber})`;
    nameCell.fill = solidFill('FDE047');
    nameCell.font = { bold: true, size: 9, color: { argb: 'FF0F172A' } };
    nameCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    nameCell.border = THIN_BORDER;

    const counts: Record<AttendanceStatusCode, number> = {
      HADIR: 0,
      OFF: 0,
      SPL: 0,
      SAKIT: 0,
      IZIN: 0,
      CFM: 0,
      CT: 0,
      CM: 0,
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
        const bgHex = d.isOvershift
          ? OVERSHIFT_META.excelBgHex
          : SHIFT_VISUAL_META[d.baseShift].excelBgHex;
        const fgHex = d.isOvershift
          ? OVERSHIFT_META.excelFgHex
          : SHIFT_VISUAL_META[d.baseShift].excelFgHex;
        cell.fill = solidFill(bgHex);
        cell.font = { bold: d.isOvershift, size: 8, color: { argb: `FF${fgHex}` } };
      } else {
        const meta = ATTENDANCE_STATUS_META[status];
        cell.value = status;
        cell.fill = solidFill(meta.excelBgHex);
        cell.font = { bold: true, size: 9, color: { argb: `FF${meta.excelFgHex}` } };
      }
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;
    });

    const recapVals = [
      counts.HADIR,
      counts.OFF,
      counts.SPL,
      counts.SAKIT,
      counts.IZIN,
      counts.CFM,
      counts.CT,
      counts.CM,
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

    ws.getRow(rowIdx).height = 28;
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

  // Footer: JUMLAH TIDAK HADIR (pink bar like reference photo)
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

  // Footer: JUMLAH HADIR / TOTAL KARYAWAN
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

  // Legend row
  ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const legCell = ws.getCell(rowIdx, 1);
  legCell.value =
    'Keterangan Shift: PAGI (08:00–16:00) = Biru | SIANG (16:00–24:00) = Hijau | MALAM (24:00–08:00) = Merah Muda | RABU = OVERSHIFT (Kuning) · Kode Status: OFF, SPL (Lembur/Hadir), SAKIT, IZIN, CFM, CT, CM';
  legCell.font = { italic: true, size: 9, color: { argb: 'FF475569' } };
  legCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  rowIdx++;

  if (notes) {
    ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const noteCell = ws.getCell(rowIdx, 1);
    noteCell.value = `Catatan: ${notes}`;
    noteCell.font = { size: 9.5, color: { argb: 'FF1E293B' } };
    noteCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  }

  // Column widths
  ws.getColumn(1).width = 24;
  for (let i = 0; i < days.length; i++) {
    ws.getColumn(2 + i).width = 10.5;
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
  a.download = `Absensi_Bulanan_${groupUnit.replace(/\s+/g, '_')}_${yearMonth}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
