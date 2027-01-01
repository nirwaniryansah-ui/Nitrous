import ExcelJS from 'exceljs';
import type {
  AttendanceStatusCode,
  CollectiveOvertimeFormDoc,
  EmployeePointFormDoc,
  WeeklyAttendanceCellEntry,
} from '../types/qmgp';
import {
  ATTENDANCE_BOTTOM_WARNINGS,
  ATTENDANCE_LEGEND_PAIRS,
  type AttendanceDayInfo,
  type AttendanceGroup,
  type AttendanceRosterEntry,
} from './attendanceUtils';
import {
  DEFAULT_OVERTIME_DEPT_LABEL,
  TTRI_LOGO_PATH,
  composeMemberRemark,
  formatOvertimeDotDate,
  getDefaultShiftLabel,
  mapPositionToBilingual,
  resolveWeeklyCell,
} from './attendanceFormsService';

const THIN_BLACK: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const MEDIUM_BLACK: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FF000000' } },
  left: { style: 'medium', color: { argb: 'FF000000' } },
  bottom: { style: 'medium', color: { argb: 'FF000000' } },
  right: { style: 'medium', color: { argb: 'FF000000' } },
};

function solidFill(argb: string): ExcelJS.Fill {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

async function fetchLogoBuffer(): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(TTRI_LOGO_PATH);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

function downloadWorkbook(wb: ExcelJS.Workbook, fileName: string): Promise<void> {
  return wb.xlsx.writeBuffer().then((buf) => {
    const blob = new Blob([buf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

function formatSlashDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[0]}/${Number(parts[1])}/${Number(parts[2])}`;
}

export async function exportWeeklyAttendanceToExcel(params: {
  groupUnit: AttendanceGroup;
  days: AttendanceDayInfo[];
  members: AttendanceRosterEntry[];
  companyLabel: string;
  departmentLabel: string;
  divisionLabel: string;
  periodLabel: string;
  pjSignatureName: string;
  spvSignatureName: string;
  redDateMap: Record<string, boolean>;
  jobOverrides: Record<string, string>;
  shiftOverrides: Record<string, string>;
  remarksByMember: Record<string, string>;
  cells: Record<string, WeeklyAttendanceCellEntry>;
  records: Record<string, AttendanceStatusCode>;
  blankMode?: boolean;
  rowsPerPage?: number;
}): Promise<void> {
  const {
    groupUnit,
    days,
    members,
    companyLabel,
    departmentLabel,
    divisionLabel,
    periodLabel,
    pjSignatureName,
    spvSignatureName,
    redDateMap,
    jobOverrides,
    shiftOverrides,
    remarksByMember,
    cells,
    records,
    blankMode = false,
    rowsPerPage = 10,
  } = params;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'QM-GP Intelligence PT. TTRI';
  wb.created = new Date();

  const logoBuf = await fetchLogoBuffer();
  const logoId = logoBuf
    ? wb.addImage({ buffer: logoBuf, extension: 'png' })
    : null;

  const totalCols = 5 + days.length * 3 + 1;
  const lastCol = totalCols;
  const remarkCol = totalCols;
  const dayStartCol = 6;

  const chunks: AttendanceRosterEntry[][] = [];
  if (members.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < members.length; i += rowsPerPage) {
      chunks.push(members.slice(i, i + rowsPerPage));
    }
  }

  chunks.forEach((chunk, pageIdx) => {
    const ws = wb.addWorksheet(
      `${groupUnit.replace(/\s+/g, '')}_P${pageIdx + 1}`,
      {
        pageSetup: {
          paperSize: 9, // A4
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 1,
          margins: { left: 0.2, right: 0.2, top: 0.25, bottom: 0.25, header: 0.1, footer: 0.1 },
        },
        views: [{ showGridLines: false }],
      }
    );

    // Column widths
    ws.getColumn(1).width = 5.5;  // NO
    ws.getColumn(2).width = 13.5; // NO ID (combined cols 1-2 = 19 -> fits "DEPARTEMENT 部" with zero wrap)
    ws.getColumn(3).width = 18;   // NAMA
    ws.getColumn(4).width = 11.5; // Jabatan
    ws.getColumn(5).width = 10;   // Shift
    days.forEach((_, idx) => {
      const c = dayStartCol + idx * 3;
      ws.getColumn(c).width = 8.4;     // Mulai/Selesai
      ws.getColumn(c + 1).width = 4.4; // Lembur vertical
      ws.getColumn(c + 2).width = 9;   // TTD
    });
    ws.getColumn(remarkCol).width = 24;

    // Row 1-2: Logo (floating top-left) + Title centered across FULL sheet width (cols 1..lastCol)
    if (logoId !== null) {
      ws.addImage(logoId, {
        tl: { col: 0.08, row: 0.12 },
        ext: { width: 120, height: 50 },
      });
    }
    ws.mergeCells(1, 1, 1, lastCol);
    const titleCell = ws.getCell(1, 1);
    titleCell.value = 'ABSENSI LAPANGAN KARYAWAN';
    titleCell.font = { name: 'Times New Roman', bold: true, size: 16 };
    titleCell.alignment = { horizontal: 'center', vertical: 'bottom' };

    ws.mergeCells(2, 1, 2, lastCol);
    const zhTitleCell = ws.getCell(2, 1);
    zhTitleCell.value = '员工现场考勤表';
    zhTitleCell.font = { name: 'Times New Roman', bold: true, size: 14 };
    zhTitleCell.alignment = { horizontal: 'center', vertical: 'top' };
    ws.getRow(1).height = 24;
    ws.getRow(2).height = 22;

    // Row 3-4: Meta Header — separate label & ": value" columns; right block balanced with right edge
    const leftValEnd = Math.min(11, Math.max(6, dayStartCol + 5));
    const rightLabelStart = Math.max(leftValEnd + 1, lastCol - 5);
    const rightLabelEnd = Math.max(rightLabelStart, lastCol - 4);
    const rightValStart = rightLabelEnd + 1;

    ws.mergeCells(3, 1, 3, 2);
    ws.getCell(3, 1).value = 'PT 公司';
    ws.getCell(3, 1).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(3, 1).alignment = { horizontal: 'left', vertical: 'middle' };
    ws.mergeCells(3, 3, 3, leftValEnd);
    ws.getCell(3, 3).value = `: ${companyLabel}`;
    ws.getCell(3, 3).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(3, 3).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(3, rightLabelStart, 3, rightLabelEnd);
    ws.getCell(3, rightLabelStart).value = 'DIVISI 车间';
    ws.getCell(3, rightLabelStart).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(3, rightLabelStart).alignment = { horizontal: 'left', vertical: 'middle' };
    ws.mergeCells(3, rightValStart, 3, lastCol);
    ws.getCell(3, rightValStart).value = `: ${divisionLabel} (${groupUnit})`;
    ws.getCell(3, rightValStart).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(3, rightValStart).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(4, 1, 4, 2);
    ws.getCell(4, 1).value = 'DEPARTEMENT 部';
    ws.getCell(4, 1).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(4, 1).alignment = { horizontal: 'left', vertical: 'middle' };
    ws.mergeCells(4, 3, 4, leftValEnd);
    ws.getCell(4, 3).value = `: ${departmentLabel}`;
    ws.getCell(4, 3).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(4, 3).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(4, rightLabelStart, 4, rightLabelEnd);
    ws.getCell(4, rightLabelStart).value = 'PERIODE 周期';
    ws.getCell(4, rightLabelStart).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(4, rightLabelStart).alignment = { horizontal: 'left', vertical: 'middle' };
    ws.mergeCells(4, rightValStart, 4, lastCol);
    ws.getCell(4, rightValStart).value = `: ${periodLabel}`;
    ws.getCell(4, rightValStart).font = { name: 'Times New Roman', bold: true, size: 10 };
    ws.getCell(4, rightValStart).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.getRow(3).height = 18;
    ws.getRow(4).height = 18;

    // Table Headers: Rows 5-8
    const fixedHeaders: Array<{ col: number; text: string }> = [
      { col: 1, text: 'NO\n序号' },
      { col: 2, text: 'NO ID\n工号' },
      { col: 3, text: 'NAMA\n姓名' },
      { col: 4, text: 'Jabatan\n岗位' },
      { col: 5, text: 'Shift\n倒班情况' },
    ];
    fixedHeaders.forEach(({ col, text }) => {
      ws.mergeCells(5, col, 8, col);
      const cell = ws.getCell(5, col);
      cell.value = text;
      cell.font = { name: 'Times New Roman', bold: true, size: 9.5 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      for (let r = 5; r <= 8; r++) {
        ws.getCell(r, col).border = THIN_BLACK;
      }
    });

    days.forEach((day, idx) => {
      const c = dayStartCol + idx * 3;
      const isRed = Boolean(redDateMap[day.dateKey]);
      const bgFill = isRed ? solidFill('FFD99694') : undefined;

      // Row 5: Day name (e.g. 周一 Senin)
      ws.mergeCells(5, c, 5, c + 2);
      const dayNameCell = ws.getCell(5, c);
      dayNameCell.value = `${day.dayFullZh} ${day.dayFullId}`;
      dayNameCell.font = { name: 'Times New Roman', bold: true, size: 9.5 };
      dayNameCell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (bgFill) dayNameCell.fill = bgFill;

      // Row 6: Date (e.g. 2026/12/28)
      ws.mergeCells(6, c, 6, c + 2);
      const dateCell = ws.getCell(6, c);
      dateCell.value = formatSlashDate(day.dateKey);
      dateCell.font = { name: 'Times New Roman', bold: true, size: 9 };
      dateCell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (bgFill) dateCell.fill = bgFill;

      // Row 7: Mulai 上班 | (merged 7-8) JUMLAH JAM LEMBUR | (merged 7-8) TTD 签字
      const mulaiCell = ws.getCell(7, c);
      mulaiCell.value = 'Mulai\n上班';
      mulaiCell.font = { name: 'Times New Roman', bold: true, size: 8.5 };
      mulaiCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (bgFill) mulaiCell.fill = bgFill;

      // Row 8: Selesai 下班
      const selesaiCell = ws.getCell(8, c);
      selesaiCell.value = 'Selesai\n下班';
      selesaiCell.font = { name: 'Times New Roman', bold: true, size: 8.5 };
      selesaiCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (bgFill) selesaiCell.fill = bgFill;

      ws.mergeCells(7, c + 1, 8, c + 1);
      const lemburCell = ws.getCell(7, c + 1);
      lemburCell.value = 'JUMLAH JAM LEMBUR 加班(小时)';
      lemburCell.font = { name: 'Times New Roman', bold: true, size: 6.5 };
      lemburCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true, textRotation: 90 };
      if (bgFill) lemburCell.fill = bgFill;

      ws.mergeCells(7, c + 2, 8, c + 2);
      const ttdCell = ws.getCell(7, c + 2);
      ttdCell.value = 'TTD\n签字';
      ttdCell.font = { name: 'Times New Roman', bold: true, size: 8.5 };
      ttdCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (bgFill) ttdCell.fill = bgFill;

      for (let r = 5; r <= 8; r++) {
        for (let cc = c; cc <= c + 2; cc++) {
          ws.getCell(r, cc).border = THIN_BLACK;
        }
      }
    });

    // Keterangan header
    ws.mergeCells(5, remarkCol, 8, remarkCol);
    const remHeader = ws.getCell(5, remarkCol);
    remHeader.value = 'KETERANGAN\n(ISI TANGGAL & WAKTU TERLAMBAT / PULANG AWAL / LEMBUR)';
    remHeader.font = { name: 'Times New Roman', bold: true, size: 8.5 };
    remHeader.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let r = 5; r <= 8; r++) {
      ws.getCell(r, remarkCol).border = THIN_BLACK;
    }

    ws.getRow(5).height = 20;
    ws.getRow(6).height = 18;
    ws.getRow(7).height = 28;
    ws.getRow(8).height = 28;

    // Employee Rows (each employee = 2 rows: Mulai top, Selesai bottom)
    let curRow = 9;
    const startNumber = pageIdx * rowsPerPage + 1;
    const rowsToRender = chunk.length > 0 ? chunk : [];

    rowsToRender.forEach((m, rIdx) => {
      const topR = curRow;
      const botR = curRow + 1;
      const posInfo = mapPositionToBilingual(m.position);
      const jobText = jobOverrides[m.id] ?? posInfo.stacked;
      const shiftText = shiftOverrides[m.id] ?? getDefaultShiftLabel(groupUnit);
      const manualRemark = remarksByMember[m.id] ?? '';
      const resolvedWeek = days.map((day) => {
        const key = `${m.id}__${day.dateKey}`;
        return resolveWeeklyCell({
          memberId: m.id,
          day,
          records,
          savedCell: cells[key],
          isRedEffective: Boolean(redDateMap[day.dateKey]),
          blankMode,
        });
      });
      const autoOvertimeNotes = blankMode
        ? []
        : resolvedWeek
            .map((rc) => rc.overtimeReason)
            .filter((txt): txt is string => Boolean(txt));
      const remarkText = composeMemberRemark(manualRemark, autoOvertimeNotes);

      ws.mergeCells(topR, 1, botR, 1);
      ws.getCell(topR, 1).value = startNumber + rIdx;
      ws.getCell(topR, 1).font = { name: 'Times New Roman', size: 9.5 };
      ws.getCell(topR, 1).alignment = { horizontal: 'center', vertical: 'middle' };

      ws.mergeCells(topR, 2, botR, 2);
      ws.getCell(topR, 2).value = m.idCardNumber || '';
      ws.getCell(topR, 2).font = { name: 'Times New Roman', size: 9 };
      ws.getCell(topR, 2).alignment = { horizontal: 'center', vertical: 'middle' };

      ws.mergeCells(topR, 3, botR, 3);
      ws.getCell(topR, 3).value = m.fullName;
      ws.getCell(topR, 3).font = { name: 'Times New Roman', bold: true, size: 9 };
      ws.getCell(topR, 3).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

      ws.mergeCells(topR, 4, botR, 4);
      ws.getCell(topR, 4).value = jobText;
      ws.getCell(topR, 4).font = { name: 'Times New Roman', size: 8 };
      ws.getCell(topR, 4).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

      ws.mergeCells(topR, 5, botR, 5);
      ws.getCell(topR, 5).value = shiftText;
      ws.getCell(topR, 5).font = { name: 'Times New Roman', size: 8 };
      ws.getCell(topR, 5).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

      for (let c = 1; c <= 5; c++) {
        ws.getCell(topR, c).border = THIN_BLACK;
        ws.getCell(botR, c).border = THIN_BLACK;
      }

      days.forEach((day, dIdx) => {
        const c = dayStartCol + dIdx * 3;
        const isRed = Boolean(redDateMap[day.dateKey]);
        const bgFill = isRed ? solidFill('FFD99694') : undefined;
        const resolved = resolvedWeek[dIdx];
        const fgArgb = `FF${resolved.textColorHex.replace('#', '').toUpperCase()}`;

        const mulaiC = ws.getCell(topR, c);
        mulaiC.value = resolved.mulai || '';
        mulaiC.font = {
          name: 'Times New Roman',
          size: 8.5,
          bold: resolved.isNonWorking,
          color: { argb: fgArgb },
        };
        mulaiC.alignment = { horizontal: 'center', vertical: 'middle' };
        if (bgFill) mulaiC.fill = bgFill;

        const selesaiC = ws.getCell(botR, c);
        selesaiC.value = resolved.selesai || '';
        selesaiC.font = {
          name: 'Times New Roman',
          size: 8.5,
          bold: resolved.isNonWorking,
          color: { argb: fgArgb },
        };
        selesaiC.alignment = { horizontal: 'center', vertical: 'middle' };
        if (bgFill) selesaiC.fill = bgFill;

        ws.mergeCells(topR, c + 1, botR, c + 1);
        const lemburC = ws.getCell(topR, c + 1);
        const lemburNum = Number(String(resolved.lembur || '').replace(',', '.'));
        lemburC.value =
          resolved.lembur && Number.isFinite(lemburNum) && lemburNum > 0
            ? lemburNum
            : resolved.lembur || '';
        lemburC.font = { name: 'Times New Roman', bold: true, size: 9 };
        lemburC.alignment = { horizontal: 'center', vertical: 'middle' };
        if (bgFill) lemburC.fill = bgFill;

        ws.mergeCells(topR, c + 2, botR, c + 2);
        const ttdC = ws.getCell(topR, c + 2);
        ttdC.value = resolved.showSlashTtd ? '/' : '';
        ttdC.font = {
          name: 'Times New Roman',
          bold: true,
          size: 14,
          color: { argb: 'FF1E293B' },
        };
        ttdC.alignment = { horizontal: 'center', vertical: 'middle' };
        if (bgFill) ttdC.fill = bgFill;

        for (let cc = c; cc <= c + 2; cc++) {
          ws.getCell(topR, cc).border = THIN_BLACK;
          ws.getCell(botR, cc).border = THIN_BLACK;
        }
      });

      ws.mergeCells(topR, remarkCol, botR, remarkCol);
      const remC = ws.getCell(topR, remarkCol);
      remC.value = remarkText;
      remC.font = { name: 'Times New Roman', size: 7.5 };
      remC.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(topR, remarkCol).border = THIN_BLACK;
      ws.getCell(botR, remarkCol).border = THIN_BLACK;

      const remarkLines = remarkText ? remarkText.split('\n').length : 0;
      const minRowH = Math.max(22, Math.ceil((remarkLines * 11) / 2));
      ws.getRow(topR).height = minRowH;
      ws.getRow(botR).height = minRowH;
      curRow += 2;
    });

    // Signature rows at bottom of every page
    const pjRow = curRow;
    ws.mergeCells(pjRow, 1, pjRow, 5);
    ws.getCell(pjRow, 1).value = `TTD Penanggung Jawab Absensi Lapangan\n现场考勤负责人签字:${pjSignatureName ? `\n${pjSignatureName}` : ''}`;
    ws.getCell(pjRow, 1).font = { name: 'Times New Roman', bold: true, size: 8.5 };
    ws.getCell(pjRow, 1).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let c = 1; c <= 5; c++) ws.getCell(pjRow, c).border = THIN_BLACK;
    days.forEach((_, dIdx) => {
      const c = dayStartCol + dIdx * 3;
      ws.mergeCells(pjRow, c, pjRow, c + 2);
      for (let cc = c; cc <= c + 2; cc++) ws.getCell(pjRow, cc).border = THIN_BLACK;
    });
    ws.getCell(pjRow, remarkCol).border = THIN_BLACK;
    ws.getRow(pjRow).height = 30;

    const spvRow = curRow + 1;
    ws.mergeCells(spvRow, 1, spvRow, 5);
    ws.getCell(spvRow, 1).value = `TTD SPV Divisi\n车间主任签字:${spvSignatureName ? `\n${spvSignatureName}` : ''}`;
    ws.getCell(spvRow, 1).font = { name: 'Times New Roman', bold: true, size: 8.5 };
    ws.getCell(spvRow, 1).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let c = 1; c <= 5; c++) ws.getCell(spvRow, c).border = THIN_BLACK;
    days.forEach((_, dIdx) => {
      const c = dayStartCol + dIdx * 3;
      ws.mergeCells(spvRow, c, spvRow, c + 2);
      for (let cc = c; cc <= c + 2; cc++) ws.getCell(spvRow, cc).border = THIN_BLACK;
    });
    ws.getCell(spvRow, remarkCol).border = THIN_BLACK;
    ws.getRow(spvRow).height = 30;

    // Add Legend + 5 Red Warning Notes on EVERY downloaded sheet
    let noteRow = spvRow + 1;
    ATTENDANCE_LEGEND_PAIRS.forEach(([leftText, rightText]) => {
      ws.mergeCells(noteRow, 1, noteRow, 5);
      const lc = ws.getCell(noteRow, 1);
      lc.value = leftText;
      lc.font = { name: 'Times New Roman', bold: true, size: 8 };
      lc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      for (let c = 1; c <= 5; c++) ws.getCell(noteRow, c).border = THIN_BLACK;

      ws.mergeCells(noteRow, 6, noteRow, 11);
      const rc = ws.getCell(noteRow, 6);
      rc.value = rightText;
      rc.font = { name: 'Times New Roman', bold: true, size: 8 };
      rc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      for (let c = 6; c <= 11; c++) ws.getCell(noteRow, c).border = THIN_BLACK;

      ws.getRow(noteRow).height = 14.5;
      noteRow++;
    });

    ATTENDANCE_BOTTOM_WARNINGS.forEach((line) => {
      ws.mergeCells(noteRow, 1, noteRow, lastCol);
      const wc = ws.getCell(noteRow, 1);
      wc.value = line;
      wc.font = { name: 'Times New Roman', size: 8.5, color: { argb: 'FFDC2626' } };
      wc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getRow(noteRow).height = 15;
      noteRow++;
    });
  });

  const safePeriod = periodLabel.replace(/[^0-9a-zA-Z_-]+/g, '_');
  await downloadWorkbook(
    wb,
    `Absensi_Lapangan_Mingguan_${groupUnit.replace(/\s+/g, '_')}_${safePeriod}.xlsx`
  );
}

export async function exportPointFormToExcel(form: EmployeePointFormDoc): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QM-GP Intelligence PT. TTRI';
  wb.created = new Date();

  const logoBuf = await fetchLogoBuffer();
  const logoId = logoBuf
    ? wb.addImage({ buffer: logoBuf, extension: 'png' })
    : null;

  const ws = wb.addWorksheet('Form Penilaian Poin', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.35, right: 0.35, top: 0.35, bottom: 0.35, header: 0.1, footer: 0.1 },
    },
    views: [{ showGridLines: false }],
  });

  ws.getColumn(1).width = 16; // Perusahaan / Jabatan / No
  ws.getColumn(2).width = 16; // TTRI / Jabatan val / Tanggal
  ws.getColumn(3).width = 17; // Nama / Periode
  ws.getColumn(4).width = 24; // Nama val / Periode val
  ws.getColumn(5).width = 24; // No Id / PJ Penilai / +/- poin
  ws.getColumn(6).width = 22; // No Id val / PJ Penilai val / Ttd

  if (logoId !== null) {
    ws.addImage(logoId, {
      tl: { col: 0.05, row: 0.05 },
      ext: { width: 105, height: 42 },
    });
  }

  // Row 1-2: Title
  ws.mergeCells(1, 1, 2, 6);
  const title = ws.getCell(1, 1);
  title.value =
    'Form penilaian kinerja karyawan indonesia Divisi INSPEKSI BILLET Dept Quality Management\n质量管理部-炼钢检验科印尼籍员工绩效评分表';
  title.font = { name: 'Times New Roman', bold: true, size: 12 };
  title.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  for (let c = 1; c <= 6; c++) {
    ws.getCell(1, c).border = MEDIUM_BLACK;
    ws.getCell(2, c).border = MEDIUM_BLACK;
  }
  ws.getRow(1).height = 24;
  ws.getRow(2).height = 24;

  // Row 3: Perusahaan | TTRI | Nama | val | No Id | val
  const setMetaCell = (r: number, c: number, value: string, bold = true) => {
    const cell = ws.getCell(r, c);
    cell.value = value;
    cell.font = { name: 'Times New Roman', bold, size: 10.5 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BLACK;
  };
  setMetaCell(3, 1, 'Perusahaan\n公司');
  setMetaCell(3, 2, form.companyLabel || 'TTRI');
  setMetaCell(3, 3, 'Nama\n姓名');
  setMetaCell(3, 4, form.employeeName || '');
  setMetaCell(3, 5, 'No Id\n工号');
  setMetaCell(3, 6, form.employeeIdCard || '');
  ws.getRow(3).height = 36;

  // Row 4: Jabatan | val | Periode | val | PJ Penilai | val
  const startDisp = (form.periodStart || '').replace(/-/g, '.');
  const endDisp = (form.periodEnd || '').replace(/-/g, '.');
  const periodText = startDisp && endDisp ? `${startDisp} - ${endDisp}` : startDisp || endDisp;

  setMetaCell(4, 1, 'Jabatan\n岗位');
  setMetaCell(4, 2, `${form.positionIdLabel || ''}${form.positionZhLabel ? `\n${form.positionZhLabel}` : ''}`);
  setMetaCell(4, 3, 'Periode Penilaian\n评分期');
  setMetaCell(4, 4, periodText);
  setMetaCell(4, 5, 'Penanggung Jawab Penilai\n评分负责人');
  setMetaCell(4, 6, form.evaluatorName || '');
  ws.getRow(4).height = 42;

  // Row 5: Banner Penilaian (Total 100 Poin)
  ws.mergeCells(5, 1, 5, 6);
  const banner = ws.getCell(5, 1);
  banner.value = `Penilaian (Total ${form.basePoints || 100} Poin)\n评分（共${form.basePoints || 100}分）`;
  banner.font = { name: 'Times New Roman', bold: true, size: 11 };
  banner.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  for (let c = 1; c <= 6; c++) ws.getCell(5, c).border = THIN_BLACK;
  ws.getRow(5).height = 34;

  // Row 6: Table headers
  setMetaCell(6, 1, 'No\n序号', false);
  setMetaCell(6, 2, 'Tanggal\n日期', false);
  ws.mergeCells(6, 3, 6, 4);
  setMetaCell(6, 3, 'Keterangan (Pelanggaran yang dilakukan/Bonus kinerja)\n备注（违规行为/绩效奖金）', false);
  ws.getCell(6, 4).border = THIN_BLACK;
  setMetaCell(6, 5, '+/- poin\n加/减分', false);
  setMetaCell(6, 6, 'Ttd Karyawan\n员工签字', false);
  ws.getRow(6).height = 36;

  // Entries
  const entries = form.entries && form.entries.length > 0
    ? form.entries
    : [{ id: 'empty', date: '', description: '', points: 0 }];
  let row = 7;
  const firstEntryRow = row;
  entries.forEach((entry, idx) => {
    setMetaCell(row, 1, String(idx + 1), false);
    setMetaCell(row, 2, (entry.date || '').replace(/-/g, '/'), false);
    ws.mergeCells(row, 3, row, 4);
    const descCell = ws.getCell(row, 3);
    descCell.value = entry.description || '';
    descCell.font = { name: 'Times New Roman', size: 10.5 };
    descCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    descCell.border = THIN_BLACK;
    ws.getCell(row, 4).border = THIN_BLACK;

    const ptCell = ws.getCell(row, 5);
    ptCell.value = entry.description || entry.points !== 0 ? Number(entry.points || 0) : '';
    ptCell.font = { name: 'Times New Roman', size: 11 };
    ptCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ptCell.border = THIN_BLACK;

    ws.getCell(row, 6).value = '';
    ws.getCell(row, 6).border = THIN_BLACK;

    const lineCount = Math.max(2, Math.ceil((entry.description || '').length / 45) + (entry.description || '').split('\n').length);
    ws.getRow(row).height = Math.max(54, lineCount * 16);
    row++;
  });
  const lastEntryRow = row - 1;

  // Total +/- Poin row
  ws.mergeCells(row, 1, row, 5);
  const totalDeltaLabel = ws.getCell(row, 1);
  totalDeltaLabel.value = 'Total +/- Poin\n加/减(共）';
  totalDeltaLabel.font = { name: 'Times New Roman', bold: true, size: 10.5 };
  totalDeltaLabel.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  for (let c = 1; c <= 5; c++) ws.getCell(row, c).border = THIN_BLACK;

  const totalDeltaCell = ws.getCell(row, 6);
  totalDeltaCell.value = { formula: `SUM(E${firstEntryRow}:E${lastEntryRow})` };
  totalDeltaCell.font = { name: 'Times New Roman', bold: true, size: 11 };
  totalDeltaCell.alignment = { horizontal: 'center', vertical: 'middle' };
  totalDeltaCell.border = THIN_BLACK;
  const totalDeltaRow = row;
  ws.getRow(row).height = 36;
  row++;

  // Total Pendapatan Poin row
  ws.mergeCells(row, 1, row, 5);
  const totalEarnedLabel = ws.getCell(row, 1);
  totalEarnedLabel.value = 'Total Pendapatan Poin\n共得分';
  totalEarnedLabel.font = { name: 'Times New Roman', bold: true, size: 10.5 };
  totalEarnedLabel.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  for (let c = 1; c <= 5; c++) ws.getCell(row, c).border = THIN_BLACK;

  const totalEarnedCell = ws.getCell(row, 6);
  totalEarnedCell.value = form.showTotalEarned
    ? { formula: `${Number(form.basePoints || 100)}+F${totalDeltaRow}` }
    : '';
  totalEarnedCell.font = { name: 'Times New Roman', bold: true, size: 11 };
  totalEarnedCell.alignment = { horizontal: 'center', vertical: 'middle' };
  totalEarnedCell.border = THIN_BLACK;
  ws.getRow(row).height = 36;
  row++;

  // PENANGGUNG JAWAB row
  ws.mergeCells(row, 1, row, 5);
  const pjLabel = ws.getCell(row, 1);
  pjLabel.value = 'PENANGGUNG JAWAB';
  pjLabel.font = { name: 'Times New Roman', bold: true, size: 10.5 };
  pjLabel.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 1; c <= 5; c++) ws.getCell(row, c).border = THIN_BLACK;
  ws.getCell(row, 6).value = '';
  ws.getCell(row, 6).border = THIN_BLACK;
  ws.getRow(row).height = 38;

  const safeName = (form.employeeName || 'Karyawan').replace(/[^0-9a-zA-Z_-]+/g, '_');
  const safePeriod = periodText.replace(/[^0-9a-zA-Z_-]+/g, '_');
  await downloadWorkbook(
    wb,
    `Form_Pemotongan_Poin_${safeName}_${safePeriod || form.groupUnit}.xlsx`
  );
}

export async function exportCollectiveOvertimeToExcel(
  form: CollectiveOvertimeFormDoc
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QM-GP Intelligence PT. TTRI';
  wb.created = new Date();

  const logoBuf = await fetchLogoBuffer();
  const logoId = logoBuf
    ? wb.addImage({ buffer: logoBuf, extension: 'png' })
    : null;

  const ws = wb.addWorksheet('Form Lembur Kolektif', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 },
    },
    views: [{ showGridLines: false }],
  });

  // 11 columns matching reference screenshot (Form Lembur Kolektif / 批量加班单)
  ws.getColumn(1).width = 6;   // No.
  ws.getColumn(2).width = 13;  // No ID
  ws.getColumn(3).width = 20;  // Nama
  ws.getColumn(4).width = 14;  // Tanggal Lembur
  ws.getColumn(5).width = 11;  // Waktu Mulai
  ws.getColumn(6).width = 11;  // Waktu Selesai
  ws.getColumn(7).width = 11;  // Jumlah Jam
  ws.getColumn(8).width = 28;  // Alasan Lembur
  ws.getColumn(9).width = 13;  // TTD Karyawan
  ws.getColumn(10).width = 14; // TTD Pimpinan Langsung
  ws.getColumn(11).width = 14; // TTD Supervisor Divisi

  const MINT_BG = solidFill('FFDCEFD9');

  // Row 1-2: Logo (top-left floating) + Centered Title across cols 1..11
  if (logoId !== null) {
    ws.addImage(logoId, {
      tl: { col: 0.12, row: 0.12 },
      ext: { width: 118, height: 48 },
    });
  }
  ws.mergeCells(1, 1, 1, 11);
  const t1 = ws.getCell(1, 1);
  t1.value = 'Form Lembur Kolektif';
  t1.font = { name: 'Times New Roman', bold: true, size: 16 };
  t1.alignment = { horizontal: 'center', vertical: 'bottom' };
  t1.fill = MINT_BG;

  ws.mergeCells(2, 1, 2, 11);
  const t2 = ws.getCell(2, 1);
  t2.value = '批量加班单';
  t2.font = { name: 'Times New Roman', bold: true, size: 14 };
  t2.alignment = { horizontal: 'center', vertical: 'top' };
  t2.fill = MINT_BG;
  for (let c = 1; c <= 11; c++) {
    ws.getCell(1, c).fill = MINT_BG;
    ws.getCell(2, c).fill = MINT_BG;
    ws.getCell(1, c).border = { top: { style: 'thin' }, left: c === 1 ? { style: 'thin' } : undefined, right: c === 11 ? { style: 'thin' } : undefined };
    ws.getCell(2, c).border = { bottom: { style: 'thin' }, left: c === 1 ? { style: 'thin' } : undefined, right: c === 11 ? { style: 'thin' } : undefined };
  }
  ws.getRow(1).height = 26;
  ws.getRow(2).height = 24;

  const setHeaderCell = (r: number, c: number, value: string, fontSize = 10) => {
    const cell = ws.getCell(r, c);
    cell.value = value;
    cell.font = { name: 'Times New Roman', bold: true, size: fontSize };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.fill = MINT_BG;
    cell.border = THIN_BLACK;
  };

  // Header Row 3-4
  ws.mergeCells(3, 1, 4, 1);
  setHeaderCell(3, 1, 'No.\n序号');
  ws.getCell(4, 1).border = THIN_BLACK;

  ws.mergeCells(3, 2, 4, 2);
  setHeaderCell(3, 2, 'No ID\n工号');
  ws.getCell(4, 2).border = THIN_BLACK;

  ws.mergeCells(3, 3, 4, 3);
  setHeaderCell(3, 3, 'Nama\n姓名');
  ws.getCell(4, 3).border = THIN_BLACK;

  ws.mergeCells(3, 4, 4, 4);
  setHeaderCell(3, 4, 'Tanggal\nLembur\n加班日期');
  ws.getCell(4, 4).border = THIN_BLACK;

  // Cols 5-7 Row 3: Departemen/Divisi
  ws.mergeCells(3, 5, 3, 7);
  setHeaderCell(3, 5, 'Departemen/Divisi\n部门/车间');
  for (let c = 5; c <= 7; c++) ws.getCell(3, c).border = THIN_BLACK;

  // Col 8 Row 3: Quality Management / Inspeksi Billet
  setHeaderCell(3, 8, form.departmentLabel || DEFAULT_OVERTIME_DEPT_LABEL, 9.5);

  // Col 9 Row 3: Periode
  setHeaderCell(3, 9, 'Periode\n周期');

  // Cols 10-11 Row 3: Date Range
  const periodStr =
    form.periodStart && form.periodEnd
      ? `${formatOvertimeDotDate(form.periodStart)} - ${formatOvertimeDotDate(form.periodEnd)}`
      : formatOvertimeDotDate(form.periodStart || form.periodEnd);
  ws.mergeCells(3, 10, 3, 11);
  setHeaderCell(3, 10, periodStr, 10);
  ws.getCell(3, 11).border = THIN_BLACK;

  // Row 4 Sub-headers
  setHeaderCell(4, 5, 'Waktu\nMulai\nLembur\n加班开始\n时间', 9);
  setHeaderCell(4, 6, 'Waktu\nSelesai\nLembur\n加班结束\n时间', 9);
  setHeaderCell(4, 7, 'Jumlah\nJam\nLembur\n加班时长', 9);
  setHeaderCell(4, 8, 'Alasan Lembur\n加班理由', 10);
  setHeaderCell(4, 9, 'TTD\nKaryawan\n员工本人签字', 9.5);
  setHeaderCell(4, 10, 'Tanda\nTangan\nPimpinan\nLangsung\n直接领导签字', 9);
  setHeaderCell(4, 11, 'Tanda\nTangan\nSupervisor\nDivisi\n车间/科室主任签字', 9);

  ws.getRow(3).height = 42;
  ws.getRow(4).height = 68;

  // Data Rows
  const rows =
    form.entries && form.entries.length > 0
      ? form.entries
      : [
          {
            id: 'empty_1',
            employeeName: '',
            employeeIdCard: '',
            date: '',
            startTime: '',
            endTime: '',
            durationHours: 0,
            durationLabel: '',
            reasonId: '',
            reasonZh: '',
            source: 'MANUAL' as const,
          },
        ];

  const startDataRow = 5;
  rows.forEach((entry, idx) => {
    const r = startDataRow + idx;
    const setDataCell = (c: number, value: string, bold = false) => {
      const cell = ws.getCell(r, c);
      cell.value = value;
      cell.font = { name: 'Times New Roman', bold, size: 10 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.fill = MINT_BG;
      cell.border = THIN_BLACK;
    };

    setDataCell(1, entry.employeeName ? String(idx + 1) : '');
    setDataCell(2, entry.employeeIdCard || '');
    setDataCell(3, entry.employeeName || '');
    setDataCell(4, entry.date ? formatOvertimeDotDate(entry.date) : '');
    setDataCell(5, entry.startTime || '');
    setDataCell(6, entry.endTime || '');
    setDataCell(7, entry.durationLabel || '');
    const reasonText = [entry.reasonId, entry.reasonZh].filter(Boolean).join('\n');
    setDataCell(8, reasonText);
    setDataCell(9, '');

    ws.getCell(r, 10).fill = MINT_BG;
    ws.getCell(r, 10).border = THIN_BLACK;
    ws.getCell(r, 11).fill = MINT_BG;
    ws.getCell(r, 11).border = THIN_BLACK;

    ws.getRow(r).height = 38;
  });

  const endDataRow = startDataRow + rows.length - 1;
  // Vertically merge supervisor & direct leader signature columns across all employee rows
  if (endDataRow > startDataRow) {
    ws.mergeCells(startDataRow, 10, endDataRow, 10);
    ws.mergeCells(startDataRow, 11, endDataRow, 11);
  }
  for (let r = startDataRow; r <= endDataRow; r++) {
    ws.getCell(r, 10).border = THIN_BLACK;
    ws.getCell(r, 11).border = THIN_BLACK;
    ws.getCell(r, 10).fill = MINT_BG;
    ws.getCell(r, 11).fill = MINT_BG;
  }

  // Footer Keterangan Row
  const footerRow = endDataRow + 1;
  ws.mergeCells(footerRow, 1, footerRow, 11);
  const footCell = ws.getCell(footerRow, 1);
  footCell.value =
    'Keterangan：Isi sesuai dengan konten yang terkait, penanggung jawab departemen bertanggung jawab untuk mengawasi pekerjaan.\n注意：请准确填写相应内容，部门负责人负责监督工作。';
  footCell.font = { name: 'Times New Roman', bold: true, size: 9.5 };
  footCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  footCell.fill = MINT_BG;
  for (let c = 1; c <= 11; c++) {
    ws.getCell(footerRow, c).border = THIN_BLACK;
    ws.getCell(footerRow, c).fill = MINT_BG;
  }
  ws.getRow(footerRow).height = 36;

  const safePeriod = periodStr.replace(/[^0-9a-zA-Z_-]+/g, '_');
  await downloadWorkbook(
    wb,
    `Form_Lembur_Kolektif_${form.groupUnit.replace(/\s+/g, '_')}_${safePeriod || form.yearMonth}.xlsx`
  );
}
