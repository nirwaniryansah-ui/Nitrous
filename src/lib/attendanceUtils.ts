import type {
  AttendanceGroupUnit,
  AttendanceShiftOverride,
  AttendanceShiftType,
  AttendanceStatusCode,
  OrgMember,
} from '../types/qmgp';

export type AttendanceGroup = AttendanceGroupUnit;

export const ATTENDANCE_GROUPS: AttendanceGroup[] = [
  'GRUP A',
  'GRUP B',
  'GRUP C',
  'REGULER',
];

export type AttendanceRangeMode = 'CYCLE_20_20' | 'FULL_MONTH';

export interface AttendanceStatusMeta {
  code: AttendanceStatusCode;
  labelId: string;
  labelZh: string;
  shortDescId: string;
  shortDescZh: string;
  countsAsAbsent: boolean;
  cellClass: string;
  badgeClass: string;
  excelBgHex: string; // RGB without '#'
  excelFgHex: string;
}

export const ATTENDANCE_STATUS_META: Record<AttendanceStatusCode, AttendanceStatusMeta> = {
  HADIR: {
    code: 'HADIR',
    labelId: 'Hadir (Shift)',
    labelZh: '出勤（按班）',
    shortDescId: 'Masuk sesuai jadwal kerja',
    shortDescZh: '按排班正常出勤',
    countsAsAbsent: false,
    cellClass: '',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    excelBgHex: 'FFFFFF',
    excelFgHex: '0F172A',
  },
  OFF: {
    code: 'OFF',
    labelId: 'OFF',
    labelZh: 'OFF 休',
    shortDescId: 'Libur / Off Jadwal',
    shortDescZh: '排班休息',
    countsAsAbsent: true,
    cellClass: 'bg-[#DC2626] text-white font-bold',
    badgeClass: 'bg-[#DC2626] text-white border-[#B91C1C]',
    excelBgHex: 'DC2626',
    excelFgHex: 'FFFFFF',
  },
  SPL: {
    code: 'SPL',
    labelId: 'SPL',
    labelZh: 'SPL 加班',
    shortDescId: 'Surat Perintah Lembur (Hadir)',
    shortDescZh: '加班指令（出勤）',
    countsAsAbsent: false,
    cellClass: 'bg-[#3730A3] text-white font-bold',
    badgeClass: 'bg-[#3730A3] text-white border-[#312E81]',
    excelBgHex: '3730A3',
    excelFgHex: 'FFFFFF',
  },
  SAKIT: {
    code: 'SAKIT',
    labelId: 'SD (Sakit)',
    labelZh: '病假',
    shortDescId: 'Sakit (kode lama)',
    shortDescZh: '病假（旧代码）',
    countsAsAbsent: true,
    cellClass: 'bg-[#EA580C] text-white font-bold',
    badgeClass: 'bg-[#EA580C] text-white border-[#C2410C]',
    excelBgHex: 'EA580C',
    excelFgHex: 'FFFFFF',
  },
  SD: {
    code: 'SD',
    labelId: 'SD',
    labelZh: '病假',
    shortDescId: 'Sakit',
    shortDescZh: '病假',
    countsAsAbsent: true,
    cellClass: 'bg-[#EA580C] text-white font-bold',
    badgeClass: 'bg-[#EA580C] text-white border-[#C2410C]',
    excelBgHex: 'EA580C',
    excelFgHex: 'FFFFFF',
  },
  BREAK: {
    code: 'BREAK',
    labelId: 'BREAK',
    labelZh: '暂停',
    shortDescId: 'Break',
    shortDescZh: '暂停',
    countsAsAbsent: true,
    cellClass: 'bg-[#64748B] text-white font-bold',
    badgeClass: 'bg-[#64748B] text-white border-[#475569]',
    excelBgHex: '64748B',
    excelFgHex: 'FFFFFF',
  },
  NEW: {
    code: 'NEW',
    labelId: 'NEW',
    labelZh: '新员工',
    shortDescId: 'Karyawan Baru',
    shortDescZh: '新员工',
    countsAsAbsent: false,
    cellClass: 'bg-[#0284C7] text-white font-bold',
    badgeClass: 'bg-[#0284C7] text-white border-[#0369A1]',
    excelBgHex: '0284C7',
    excelFgHex: 'FFFFFF',
  },
  IZIN: {
    code: 'IZIN',
    labelId: 'IZIN',
    labelZh: '请假',
    shortDescId: 'Izin',
    shortDescZh: '请假',
    countsAsAbsent: true,
    cellClass: 'bg-[#D97706] text-white font-bold',
    badgeClass: 'bg-[#D97706] text-white border-[#B45309]',
    excelBgHex: 'D97706',
    excelFgHex: 'FFFFFF',
  },
  CFV: {
    code: 'CFV',
    labelId: 'CFV',
    labelZh: '休探亲假',
    shortDescId: 'Cuti Family Visit',
    shortDescZh: '休探亲假',
    countsAsAbsent: true,
    cellClass: 'bg-white text-slate-900 font-bold ring-1 ring-inset ring-slate-500',
    badgeClass: 'bg-white text-slate-900 border-slate-400',
    excelBgHex: 'FFFFFF',
    excelFgHex: '0F172A',
  },
  CFM: {
    code: 'CFM',
    labelId: 'CFM',
    labelZh: 'CFM 假',
    shortDescId: 'Cuti Formasi / Khusus (kode lama)',
    shortDescZh: '特殊休假（旧代码）',
    countsAsAbsent: true,
    cellClass: 'bg-white text-slate-900 font-bold ring-1 ring-inset ring-slate-500',
    badgeClass: 'bg-white text-slate-900 border-slate-400',
    excelBgHex: 'FFFFFF',
    excelFgHex: '0F172A',
  },
  CL: {
    code: 'CL',
    labelId: 'CL',
    labelZh: '休产假',
    shortDescId: 'Cuti Melahirkan',
    shortDescZh: '休产假',
    countsAsAbsent: true,
    cellClass: 'bg-[#EC4899] text-white font-bold',
    badgeClass: 'bg-[#EC4899] text-white border-[#DB2777]',
    excelBgHex: 'EC4899',
    excelFgHex: 'FFFFFF',
  },
  CT: {
    code: 'CT',
    labelId: 'CT',
    labelZh: '休年假',
    shortDescId: 'Cuti Tahunan',
    shortDescZh: '休年假',
    countsAsAbsent: true,
    cellClass: 'bg-[#CCFBF1] text-[#115E59] font-bold ring-1 ring-inset ring-[#0D9488]',
    badgeClass: 'bg-[#CCFBF1] text-[#115E59] border-[#0D9488]',
    excelBgHex: 'CCFBF1',
    excelFgHex: '115E59',
  },
  CM: {
    code: 'CM',
    labelId: 'CM',
    labelZh: '法律规定事假',
    shortDescId: 'Izin Poin A-F',
    shortDescZh: '法律规定事假',
    countsAsAbsent: true,
    cellClass: 'bg-[#7E22CE] text-white font-bold',
    badgeClass: 'bg-[#7E22CE] text-white border-[#6B21A8]',
    excelBgHex: '7E22CE',
    excelFgHex: 'FFFFFF',
  },
  HL: {
    code: 'HL',
    labelId: 'HL',
    labelZh: '节假日上班',
    shortDescId: 'Hari Libur',
    shortDescZh: '节假日上班',
    countsAsAbsent: false,
    cellClass: 'bg-[#15803D] text-white font-bold',
    badgeClass: 'bg-[#15803D] text-white border-[#166534]',
    excelBgHex: '15803D',
    excelFgHex: 'FFFFFF',
  },
  HLM: {
    code: 'HLM',
    labelId: 'HLM',
    labelZh: '节假日晚班',
    shortDescId: 'Hadir Libur Malam',
    shortDescZh: '节假日晚班',
    countsAsAbsent: false,
    cellClass: 'bg-[#0F766E] text-white font-bold',
    badgeClass: 'bg-[#0F766E] text-white border-[#115E59]',
    excelBgHex: '0F766E',
    excelFgHex: 'FFFFFF',
  },
  HM: {
    code: 'HM',
    labelId: 'HM',
    labelZh: '晚班',
    shortDescId: 'Hadir Malam',
    shortDescZh: '晚班',
    countsAsAbsent: false,
    cellClass: 'bg-[#BE185D] text-white font-bold',
    badgeClass: 'bg-[#BE185D] text-white border-[#9D174D]',
    excelBgHex: 'BE185D',
    excelFgHex: 'FFFFFF',
  },
  DPP: {
    code: 'DPP',
    labelId: 'DPP',
    labelZh: '刑事处理',
    shortDescId: 'Dalam Proses Pidana',
    shortDescZh: '刑事处理',
    countsAsAbsent: true,
    cellClass: 'bg-[#1E293B] text-white font-bold',
    badgeClass: 'bg-[#1E293B] text-white border-[#0F172A]',
    excelBgHex: '1E293B',
    excelFgHex: 'FFFFFF',
  },
  T: {
    code: 'T',
    labelId: 'T',
    labelZh: '病假单请假单延后提交',
    shortDescId: 'Sakit/Izin dgn ket. Tunda',
    shortDescZh: '病假单请假单延后提交',
    countsAsAbsent: true,
    cellClass: 'bg-[#FEF3C7] text-[#92400E] font-bold ring-1 ring-inset ring-[#F59E0B]',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]',
    excelBgHex: 'FEF3C7',
    excelFgHex: '92400E',
  },
  K: {
    code: 'K',
    labelId: 'K',
    labelZh: '工伤',
    shortDescId: 'Kecelakaan Kerja',
    shortDescZh: '工伤',
    countsAsAbsent: true,
    cellClass: 'bg-[#991B1B] text-white font-bold',
    badgeClass: 'bg-[#991B1B] text-white border-[#7F1D1D]',
    excelBgHex: '991B1B',
    excelFgHex: 'FFFFFF',
  },
};

// Exact 2-column bilingual legend table displayed at the bottom of attendance sheet & Excel export
export const ATTENDANCE_LEGEND_PAIRS: Array<[string, string]> = [
  ['SD = 病假 Sakit', 'BREAK = 暂停 Break'],
  ['NEW = 新员工 Karyawan Baru', 'IZIN = 请假 Izin'],
  ['CFV = 休探亲假 Cuti Family Visit', 'CL = 休产假 Cuti Melahirkan'],
  ['CT = 休年假 Cuti Tahunan', 'CM = 法律规定事假 Izin Poin A-F'],
  ['HL = 节假日上班 Hari Libur', 'HLM = 节假日晚班 Hadir Libur Malam'],
  ['HM = 晚班 Hadir Malam', 'DPP = 刑事处理 Dalam Proses Pidana'],
  ['T = 病假单请假单延后提交 Sakit/Izin dgn ket. Tunda', 'K = 工伤 Kecelakaan Kerja'],
];

// Exact 5 red bottom warning notes displayed below the legend table
export const ATTENDANCE_BOTTOM_WARNINGS: string[] = [
  '1.KARYAWAN HARUS DENGAN JELAS ISI JAM MASUK DAN PULANG KERJA SERTA DITANDATANGAN KARYAWAN SENDIRI 员工必须要填写清楚自己的上下班时间，并且员工本人签字确认。',
  '2.ATASAN HARUS MEMERIKSA TERLEBIH DAHULU KEHADIRAN KARYAWAN SEBELUM BERTANDATANGAN 领导签字前必须核实员工是否有来上班。',
  '3.ABSENSI DI TANDATANGAN PENGAWAS SETIAP HARI. 管理员必须每天核实考勤表并签字。',
  '4.ABSENSI HARUS DIKUMPULKAN TEPAT WAKTU KEPADA ADMIN 考勤表必须准时提交到文员处。',
  '5.ABSENSI LAPANGAN TIDAK DIPERBOLEHKAN ADA PEMALSUAN, JIKA TERDAPAT ADANYA PEMALSUAN MAKA AKAN DIBERIKAN SANKSI DARI PENANGGUNGJAWAB SAMPAI PENGAWAS YANG BERTANDATANGAN. 现场考勤必属实，若有发现造假将依考核责任人连带签字管理员方式处理。',
];

export interface ShiftVisualMeta {
  code: AttendanceShiftType;
  labelId: string;
  labelZh: string;
  hoursTop: string;
  hoursBottom: string;
  cellClass: string;
  headerClass: string;
  excelBgHex: string;
  excelFgHex: string;
}

// Explicit color mapping requested by user:
// Pagi -> Biru (Blue), Siang -> Hijau (Green), Malam -> Merah Muda (Pink)
export const SHIFT_VISUAL_META: Record<AttendanceShiftType, ShiftVisualMeta> = {
  PAGI: {
    code: 'PAGI',
    labelId: 'Pagi',
    labelZh: '早班',
    hoursTop: '08:00',
    hoursBottom: '16:00',
    cellClass: 'bg-[#38BDF8] text-[#082F49]',
    headerClass: 'bg-[#0284C7] text-white',
    excelBgHex: '38BDF8',
    excelFgHex: '082F49',
  },
  SIANG: {
    code: 'SIANG',
    labelId: 'Siang',
    labelZh: '中班',
    hoursTop: '16:00',
    hoursBottom: '24:00',
    cellClass: 'bg-[#4ADE80] text-[#052E16]',
    headerClass: 'bg-[#16A34A] text-white',
    excelBgHex: '4ADE80',
    excelFgHex: '052E16',
  },
  MALAM: {
    code: 'MALAM',
    labelId: 'Malam',
    labelZh: '夜班',
    hoursTop: '24:00',
    hoursBottom: '08:00',
    cellClass: 'bg-[#F9A8D4] text-[#500724]',
    headerClass: 'bg-[#DB2777] text-white',
    excelBgHex: 'F9A8D4',
    excelFgHex: '500724',
  },
};

export const REGULER_VISUAL_META = {
  labelId: 'Reguler',
  labelZh: '常规班',
  hoursTop: '08:00',
  hoursBottom: '17:00',
  cellClass: 'bg-[#BFDBFE] text-[#1E3A8A]',
  headerClass: 'bg-[#1D4ED8] text-white',
  excelBgHex: 'BFDBFE',
  excelFgHex: '1E3A8A',
};

export const OVERSHIFT_META = {
  cellClass: 'bg-[#FEF08A] text-[#422006]',
  headerClass: 'bg-[#FACC15] text-[#422006]',
  excelBgHex: 'FEF08A',
  excelFgHex: '422006',
  labelId: 'Overshift',
  labelZh: '换班',
};

// Indonesian National Holidays (2025–2027) for automatic Tanggal Merah labeling.
export const NATIONAL_HOLIDAYS: Record<string, string> = {
  // 2025
  '2025-01-01': 'Tahun Baru Masehi',
  '2025-01-27': 'Isra Mikraj',
  '2025-01-29': 'Tahun Baru Imlek',
  '2025-03-29': 'Hari Suci Nyepi',
  '2025-03-31': 'Idul Fitri 1446 H',
  '2025-04-01': 'Idul Fitri 1446 H',
  '2025-04-18': 'Wafat Yesus Kristus',
  '2025-04-20': 'Kebangkitan Yesus Kristus',
  '2025-05-01': 'Hari Buruh Internasional',
  '2025-05-12': 'Hari Raya Waisak',
  '2025-05-29': 'Kenaikan Yesus Kristus',
  '2025-06-01': 'Hari Lahir Pancasila',
  '2025-06-06': 'Idul Adha 1446 H',
  '2025-06-27': 'Tahun Baru Islam 1447 H',
  '2025-08-17': 'HUT Kemerdekaan RI',
  '2025-09-05': 'Maulid Nabi Muhammad SAW',
  '2025-12-25': 'Hari Raya Natal',
  // 2026
  '2026-01-01': 'Tahun Baru Masehi',
  '2026-01-16': 'Isra Mikraj',
  '2026-02-17': 'Tahun Baru Imlek',
  '2026-03-19': 'Hari Suci Nyepi',
  '2026-03-20': 'Idul Fitri 1447 H',
  '2026-03-21': 'Idul Fitri 1447 H',
  '2026-04-03': 'Wafat Yesus Kristus',
  '2026-04-05': 'Kebangkitan Yesus Kristus',
  '2026-05-01': 'Hari Buruh Internasional',
  '2026-05-14': 'Kenaikan Yesus Kristus',
  '2026-05-27': 'Idul Adha 1447 H',
  '2026-05-31': 'Hari Raya Waisak',
  '2026-06-01': 'Hari Lahir Pancasila',
  '2026-06-16': 'Tahun Baru Islam 1448 H',
  '2026-08-17': 'HUT Kemerdekaan RI',
  '2026-08-25': 'Maulid Nabi Muhammad SAW',
  '2026-12-25': 'Hari Raya Natal',
  // 2027
  '2027-01-01': 'Tahun Baru Masehi',
  '2027-01-05': 'Isra Mikraj',
  '2027-02-06': 'Tahun Baru Imlek',
  '2027-03-09': 'Idul Fitri 1448 H',
  '2027-03-10': 'Idul Fitri 1448 H',
  '2027-03-26': 'Wafat Yesus Kristus',
  '2027-03-28': 'Kebangkitan Yesus Kristus',
  '2027-05-01': 'Hari Buruh Internasional',
  '2027-05-06': 'Kenaikan Yesus Kristus',
  '2027-05-16': 'Idul Adha 1448 H',
  '2027-05-20': 'Hari Raya Waisak',
  '2027-06-01': 'Hari Lahir Pancasila',
  '2027-06-06': 'Tahun Baru Islam 1449 H',
  '2027-08-15': 'Maulid Nabi Muhammad SAW',
  '2027-08-17': 'HUT Kemerdekaan RI',
  '2027-12-25': 'Hari Raya Natal',
};

const DAY_SHORT_ID = ['M', 'S', 'S', 'R', 'K', 'J', 'S'];
const DAY_SHORT_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const DAY_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAY_FULL_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatYearMonthId(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return yearMonth;
  return `${MONTH_NAMES_ID[m - 1]} ${y}`;
}

export function formatYearMonthZh(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  if (!yStr || !mStr) return yearMonth;
  return `${yStr}/${mStr.padStart(2, '0')}月`;
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  // Default to previous month if today is before the 21st so active cycle 21→20 includes today
  if (now.getDate() < 21) {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftYearMonth(yearMonth: string, delta: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatCyclePeriodLabel(
  yearMonth: string,
  rangeMode: AttendanceRangeMode,
  lang: 'id' | 'zh'
): string {
  if (rangeMode === 'FULL_MONTH') {
    const [y, m] = yearMonth.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    return lang === 'zh'
      ? `${formatYearMonthZh(yearMonth)} (1–${last}日)`
      : `1–${last} ${formatYearMonthId(yearMonth)}`;
  }
  const nextYm = shiftYearMonth(yearMonth, 1);
  const [y1, m1] = yearMonth.split('-').map(Number);
  const [y2, m2] = nextYm.split('-').map(Number);
  if (lang === 'zh') {
    return `${y1}/${String(m1).padStart(2, '0')}/21 – ${y2}/${String(m2).padStart(2, '0')}/20`;
  }
  return `21 ${MONTH_SHORT_ID[m1 - 1]} ${y1} – 20 ${MONTH_SHORT_ID[m2 - 1]} ${y2}`;
}

export interface AttendanceMonthSpan {
  yearMonth: string;
  labelId: string;
  labelZh: string;
  count: number;
}

export function groupDaysByMonth(days: AttendanceDayInfo[]): AttendanceMonthSpan[] {
  const spans: AttendanceMonthSpan[] = [];
  for (const d of days) {
    const last = spans[spans.length - 1];
    if (last && last.yearMonth === d.yearMonth) {
      last.count++;
    } else {
      spans.push({
        yearMonth: d.yearMonth,
        labelId: formatYearMonthId(d.yearMonth).toUpperCase(),
        labelZh: `${formatYearMonthZh(d.yearMonth)}份印尼员工排班表`,
        count: 1,
      });
    }
  }
  return spans;
}

export interface AttendanceDayInfo {
  dateKey: string; // YYYY-MM-DD
  yearMonth: string; // YYYY-MM
  day: number; // 1..31
  dayOfWeek: number; // 0=Sun..6=Sat
  dayShortId: string;
  dayShortZh: string;
  dayFullId: string;
  dayFullZh: string;
  cycleDayNumber: number; // 1..7 (Thu=1 .. Wed=7) for shift groups, or ISO 1..7 Mon..Sun for REGULER
  isWednesday: boolean;
  isSunday: boolean;
  isOvershift: boolean;
  isRedDate: boolean;
  redDateLabel: string;
  isReguler: boolean;
  baseShift: AttendanceShiftType;
  hoursTop: string;
  hoursBottom: string;
  isTransitionOff: boolean;
  blockIndex: number;
}

// Reference Thursday anchor aligned with the attached schedule photo (GRUP C):
// 2026-12-17..2026-12-23 -> PAGI (Wed 23: 08:00-20:00)
// 2026-12-24..2026-12-30 -> SIANG (Wed 30: 20:00-08:00)
// 2026-12-31..2027-01-06 -> MALAM (Wed 06: OFF transition)
const ANCHOR_UTC_MS = Date.UTC(2026, 11, 17); // 2026-12-17 (Thursday)
const MS_PER_DAY = 86400000;
const CYCLE_ORDER: AttendanceShiftType[] = ['PAGI', 'SIANG', 'MALAM'];

const GROUP_BASE_OFFSET: Record<'GRUP A' | 'GRUP B' | 'GRUP C', number> = {
  'GRUP C': 0,
  'GRUP B': 1,
  'GRUP A': 2,
};

export function resolveCycleShift(
  dateKey: string,
  groupUnit: 'GRUP A' | 'GRUP B' | 'GRUP C',
  customOffset = 0
): { shift: AttendanceShiftType; cycleDayNumber: number; blockIndex: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const currentUtcMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((currentUtcMs - ANCHOR_UTC_MS) / MS_PER_DAY);
  const blockIndex = Math.floor(diffDays / 7);
  const cycleDayNumber = (((diffDays % 7) + 7) % 7) + 1; // 1=Thu .. 7=Wed
  const rawIdx = (blockIndex + GROUP_BASE_OFFSET[groupUnit] + customOffset) % 3;
  const shiftIdx = (rawIdx + 3) % 3;
  return {
    shift: CYCLE_ORDER[shiftIdx],
    cycleDayNumber,
    blockIndex,
  };
}

export function isLegacyAutoSundayEntry(
  dateKey: string,
  label?: string | null
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getDay() !== 0) return false;
  if (NATIONAL_HOLIDAYS[dateKey]) return false;
  const trimmed = String(label || '').trim();
  return !trimmed || /^(hari\s+minggu|minggu|sunday|星期日|周日)$/i.test(trimmed);
}

export function stripLegacyShiftSundays(
  customRedDates: Record<string, string>,
  groupUnit: AttendanceGroup
): Record<string, string> {
  if (groupUnit === 'REGULER') return customRedDates;
  const out: Record<string, string> = {};
  for (const [dk, lbl] of Object.entries(customRedDates || {})) {
    if (isLegacyAutoSundayEntry(dk, lbl)) continue;
    out[dk] = lbl;
  }
  return out;
}

export function buildAttendanceDays(params: {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  cycleOffset?: number;
  rangeMode?: AttendanceRangeMode; // Default 'CYCLE_20_20' (tgl 21 bulan berjalan s/d tgl 20 bulan selanjutnya)
  customRedDates?: Record<string, string>;
  removedRedDates?: string[];
  shiftOverrides?: Record<string, AttendanceShiftOverride>;
}): AttendanceDayInfo[] {
  const {
    yearMonth,
    groupUnit,
    cycleOffset = 0,
    rangeMode = 'CYCLE_20_20',
    customRedDates = {},
    removedRedDates = [],
    shiftOverrides = {},
  } = params;

  const isReguler = groupUnit === 'REGULER';
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr); // 1..12

  const dateList: Date[] = [];
  if (rangeMode === 'CYCLE_20_20') {
    const start = new Date(year, month - 1, 21);
    const end = new Date(year, month, 20); // 20th of next month (handles Dec -> Jan automatically)
    for (let dt = new Date(start); dt <= end; dt.setDate(dt.getDate() + 1)) {
      dateList.push(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()));
    }
  } else {
    const lastDay = new Date(year, month, 0).getDate();
    for (let d = 1; d <= lastDay; d++) {
      dateList.push(new Date(year, month - 1, d));
    }
  }

  const removedSet = new Set(removedRedDates);
  const days: AttendanceDayInfo[] = [];

  for (const dt of dateList) {
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    const day = dt.getDate();
    const ymKey = `${y}-${String(m).padStart(2, '0')}`;
    const dateKey = `${ymKey}-${String(day).padStart(2, '0')}`;
    const dayOfWeek = dt.getDay(); // 0=Sun..6=Sat
    const isSunday = dayOfWeek === 0;
    const isWednesday = dayOfWeek === 3;

    const autoHolidayLabel = NATIONAL_HOLIDAYS[dateKey] || '';
    const customLabel = customRedDates[dateKey];
    const hasCustomRed = Object.prototype.hasOwnProperty.call(customRedDates, dateKey);
    const isRemoved = removedSet.has(dateKey);

    // On shift groups (GRUP A/B/C), Sundays are NEVER Tanggal Merah unless they are a national holiday
    // or explicitly marked with a custom holiday label (ignoring legacy auto-saved "Hari Minggu").
    const ignoreLegacySunday = !isReguler && isLegacyAutoSundayEntry(dateKey, customLabel);

    let isRedDate = false;
    let redDateLabel = '';
    if (hasCustomRed && !ignoreLegacySunday) {
      isRedDate = true;
      redDateLabel = customLabel || autoHolidayLabel || (isSunday ? 'Hari Minggu' : 'Tanggal Merah');
    } else if (!isRemoved && (autoHolidayLabel || (isReguler && isSunday))) {
      isRedDate = true;
      redDateLabel = autoHolidayLabel || 'Hari Minggu';
    }

    const override = shiftOverrides[dateKey];

    if (isReguler) {
      // ISO weekday: Mon=1 .. Sun=7
      const isoDow = dayOfWeek === 0 ? 7 : dayOfWeek;
      const utcMs = Date.UTC(y, m - 1, day);
      const weekBlock = Math.floor((utcMs - Date.UTC(2026, 0, 5)) / (7 * MS_PER_DAY));
      let baseShift: AttendanceShiftType = 'PAGI';
      let hoursTop = REGULER_VISUAL_META.hoursTop;
      let hoursBottom = REGULER_VISUAL_META.hoursBottom;
      let isOvershift = false;
      let isTransitionOff = isRedDate;

      if (override === 'PAGI' || override === 'SIANG' || override === 'MALAM') {
        baseShift = override;
        hoursTop = SHIFT_VISUAL_META[override].hoursTop;
        hoursBottom = SHIFT_VISUAL_META[override].hoursBottom;
        isTransitionOff = false;
      } else if (override === 'OVERSHIFT_OFF') {
        isTransitionOff = true;
        hoursTop = 'OFF';
        hoursBottom = 'LIBUR';
      } else if (isRedDate) {
        hoursTop = 'OFF';
        hoursBottom = 'LIBUR';
      }

      days.push({
        dateKey,
        yearMonth: ymKey,
        day,
        dayOfWeek,
        dayShortId: DAY_SHORT_ID[dayOfWeek],
        dayShortZh: DAY_SHORT_ZH[dayOfWeek],
        dayFullId: DAY_FULL_ID[dayOfWeek],
        dayFullZh: DAY_FULL_ZH[dayOfWeek],
        cycleDayNumber: isoDow,
        isWednesday,
        isSunday,
        isOvershift,
        isRedDate,
        redDateLabel,
        isReguler: true,
        baseShift,
        hoursTop,
        hoursBottom,
        isTransitionOff,
        blockIndex: weekBlock,
      });
      continue;
    }

    const cycle = resolveCycleShift(dateKey, groupUnit, cycleOffset);
    let baseShift: AttendanceShiftType = cycle.shift;
    let isOvershift = isWednesday;
    let isTransitionOff = false;
    let hoursTop = SHIFT_VISUAL_META[baseShift].hoursTop;
    let hoursBottom = SHIFT_VISUAL_META[baseShift].hoursBottom;

    if (override) {
      if (override === 'PAGI' || override === 'SIANG' || override === 'MALAM') {
        baseShift = override;
        isOvershift = isWednesday;
        hoursTop = SHIFT_VISUAL_META[override].hoursTop;
        hoursBottom = SHIFT_VISUAL_META[override].hoursBottom;
      } else if (override === 'OVERSHIFT_PAGI') {
        baseShift = 'PAGI';
        isOvershift = true;
        hoursTop = '08:00';
        hoursBottom = '20:00';
      } else if (override === 'OVERSHIFT_SIANG') {
        baseShift = 'SIANG';
        isOvershift = true;
        hoursTop = '20:00';
        hoursBottom = '08:00';
      } else if (override === 'OVERSHIFT_OFF') {
        baseShift = 'MALAM';
        isOvershift = true;
        isTransitionOff = true;
        hoursTop = 'OFF';
        hoursBottom = 'TRANS';
      }
    } else if (isWednesday) {
      if (baseShift === 'PAGI') {
        hoursTop = '08:00';
        hoursBottom = '20:00';
      } else if (baseShift === 'SIANG') {
        hoursTop = '20:00';
        hoursBottom = '08:00';
      } else {
        isTransitionOff = true;
        hoursTop = 'OFF';
        hoursBottom = 'TRANS';
      }
    }

    days.push({
      dateKey,
      yearMonth: ymKey,
      day,
      dayOfWeek,
      dayShortId: DAY_SHORT_ID[dayOfWeek],
      dayShortZh: DAY_SHORT_ZH[dayOfWeek],
      dayFullId: DAY_FULL_ID[dayOfWeek],
      dayFullZh: DAY_FULL_ZH[dayOfWeek],
      cycleDayNumber: cycle.cycleDayNumber,
      isWednesday,
      isSunday,
      isOvershift,
      isRedDate,
      redDateLabel,
      isReguler: false,
      baseShift,
      hoursTop,
      hoursBottom,
      isTransitionOff,
      blockIndex: cycle.blockIndex,
    });
  }

  return days;
}

export function attendanceCellKey(memberId: string, dateKey: string): string {
  return `${memberId}__${dateKey}`;
}

export function getEffectiveCellStatus(
  records: Record<string, AttendanceStatusCode>,
  memberId: string,
  dayInfo: AttendanceDayInfo
): AttendanceStatusCode {
  const key = attendanceCellKey(memberId, dayInfo.dateKey);
  const saved = records[key];
  if (saved) return saved;
  return dayInfo.isTransitionOff ? 'OFF' : 'HADIR';
}

const UNIT_SORT_ORDER: Record<string, number> = {
  PIMPINAN: 0,
  'CADANGAN KEAHLIAN': 1,
  'KARYAWAN MULTITALENTA': 2,
  'GRUP A': 3,
  'GRUP B': 4,
  'GRUP C': 5,
};

const POSITION_SORT_ORDER: Record<string, number> = {
  Supervisor: 0,
  Sekretaris: 1,
  Admin: 2,
  'Admin Statistik': 3,
  Foreman: 4,
  'Wakil Foreman': 5,
  'Cadangan Keahlian': 6,
  'Karyawan Multitalenta': 7,
  'Penanggung Jawab': 8,
  'Wakil Penanggung Jawab': 9,
  Anggota: 10,
};

export function getGroupMembersSorted(members: OrgMember[], groupUnit: AttendanceGroup): OrgMember[] {
  const filtered =
    groupUnit === 'REGULER'
      ? members.filter((m) => Boolean(m.id))
      : members.filter((m) => m.groupUnit === groupUnit && Boolean(m.id));

  return filtered.sort((a, b) => {
    if (groupUnit === 'REGULER') {
      const uDiff = (UNIT_SORT_ORDER[a.groupUnit] ?? 99) - (UNIT_SORT_ORDER[b.groupUnit] ?? 99);
      if (uDiff !== 0) return uDiff;
    }
    const pDiff = (POSITION_SORT_ORDER[a.position] ?? 99) - (POSITION_SORT_ORDER[b.position] ?? 99);
    if (pDiff !== 0) return pDiff;
    return a.fullName.localeCompare(b.fullName, 'id-ID');
  });
}

export interface AttendanceRosterEntry {
  id: string;
  fullName: string;
  idCardNumber: string;
  groupUnit: string;
  position: string;
  isManual: boolean;
  isExtraFromOtherGroup: boolean;
}

/**
 * Resolves the active employee rows for an attendance sheet:
 * - For REGULER: starts EMPTY and only includes explicitly added org_members (`includedMemberIds`)
 *   plus any manually entered external employees (`manualMembers`).
 * - For GRUP A/B/C: starts with that group's org_members (minus `excludedMemberIds`),
 *   plus any borrowed/extra org_members (`includedMemberIds`), plus `manualMembers`.
 */
export function resolveSheetRoster(params: {
  allOrgMembers: OrgMember[];
  groupUnit: AttendanceGroup;
  includedMemberIds: string[];
  excludedMemberIds: string[];
  manualMembers: Array<{ id: string; fullName: string; idCardNumber?: string; unitLabel?: string }>;
}): AttendanceRosterEntry[] {
  const { allOrgMembers, groupUnit, includedMemberIds, excludedMemberIds, manualMembers } = params;
  const includedSet = new Set(includedMemberIds);
  const excludedSet = new Set(excludedMemberIds);
  const byId = new Map<string, OrgMember>();
  allOrgMembers.forEach((m) => {
    if (m.id) byId.set(m.id, m);
  });

  const rows: AttendanceRosterEntry[] = [];
  const addedIds = new Set<string>();

  if (groupUnit === 'REGULER') {
    // Only show registered employees explicitly added by editor
    const picked: OrgMember[] = [];
    for (const id of includedMemberIds) {
      const m = byId.get(id);
      if (m && m.id && !addedIds.has(m.id)) {
        picked.push(m);
        addedIds.add(m.id);
      }
    }
    picked.sort((a, b) => {
      const uDiff = (UNIT_SORT_ORDER[a.groupUnit] ?? 99) - (UNIT_SORT_ORDER[b.groupUnit] ?? 99);
      if (uDiff !== 0) return uDiff;
      const pDiff = (POSITION_SORT_ORDER[a.position] ?? 99) - (POSITION_SORT_ORDER[b.position] ?? 99);
      if (pDiff !== 0) return pDiff;
      return a.fullName.localeCompare(b.fullName, 'id-ID');
    });
    picked.forEach((m) => {
      rows.push({
        id: m.id!,
        fullName: m.fullName,
        idCardNumber: m.idCardNumber,
        groupUnit: m.groupUnit,
        position: m.position,
        isManual: false,
        isExtraFromOtherGroup: false,
      });
    });
  } else {
    // Base group roster minus excluded
    const baseGroup = getGroupMembersSorted(allOrgMembers, groupUnit).filter(
      (m) => m.id && !excludedSet.has(m.id)
    );
    baseGroup.forEach((m) => {
      addedIds.add(m.id!);
      rows.push({
        id: m.id!,
        fullName: m.fullName,
        idCardNumber: m.idCardNumber,
        groupUnit: m.groupUnit,
        position: m.position,
        isManual: false,
        isExtraFromOtherGroup: false,
      });
    });
    // Extra org members explicitly added from other groups
    for (const id of includedSet) {
      if (addedIds.has(id) || excludedSet.has(id)) continue;
      const m = byId.get(id);
      if (!m || !m.id) continue;
      addedIds.add(m.id);
      rows.push({
        id: m.id,
        fullName: m.fullName,
        idCardNumber: m.idCardNumber,
        groupUnit: m.groupUnit,
        position: m.position,
        isManual: false,
        isExtraFromOtherGroup: m.groupUnit !== groupUnit,
      });
    }
  }

  // Append manual (unregistered / external) employees
  for (const mm of manualMembers) {
    if (!mm.id || addedIds.has(mm.id)) continue;
    addedIds.add(mm.id);
    rows.push({
      id: mm.id,
      fullName: mm.fullName,
      idCardNumber: mm.idCardNumber || '',
      groupUnit: mm.unitLabel || 'LUAR DIVISI',
      position: 'Manual',
      isManual: true,
      isExtraFromOtherGroup: false,
    });
  }

  return rows;
}

export function getAttendanceDocId(yearMonth: string, groupUnit: AttendanceGroup): string {
  return `${yearMonth}_${groupUnit.replace(/\s+/g, '_')}`;
}

