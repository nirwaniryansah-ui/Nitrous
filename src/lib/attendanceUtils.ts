import type {
  AttendanceShiftOverride,
  AttendanceShiftType,
  AttendanceStatusCode,
  OrgMember,
} from '../types/qmgp';

export type AttendanceGroup = 'GRUP A' | 'GRUP B' | 'GRUP C';

export const ATTENDANCE_GROUPS: AttendanceGroup[] = ['GRUP A', 'GRUP B', 'GRUP C'];

export interface AttendanceStatusMeta {
  code: AttendanceStatusCode;
  labelId: string;
  labelZh: string;
  shortDescId: string;
  shortDescZh: string;
  countsAsAbsent: boolean;
  cellClass: string;
  badgeClass: string;
  excelBgHex: string; // ARGB without '#'
  excelFgHex: string;
}

export const ATTENDANCE_STATUS_META: Record<AttendanceStatusCode, AttendanceStatusMeta> = {
  HADIR: {
    code: 'HADIR',
    labelId: 'Hadir (Shift)',
    labelZh: '出勤（按班）',
    shortDescId: 'Masuk sesuai jadwal shift',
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
    labelId: 'SAKIT',
    labelZh: '病假',
    shortDescId: 'Izin Sakit',
    shortDescZh: '病假',
    countsAsAbsent: true,
    cellClass: 'bg-[#EA580C] text-white font-bold',
    badgeClass: 'bg-[#EA580C] text-white border-[#C2410C]',
    excelBgHex: 'EA580C',
    excelFgHex: 'FFFFFF',
  },
  IZIN: {
    code: 'IZIN',
    labelId: 'IZIN',
    labelZh: '事假',
    shortDescId: 'Izin Pribadi',
    shortDescZh: '事假',
    countsAsAbsent: true,
    cellClass: 'bg-[#D97706] text-white font-bold',
    badgeClass: 'bg-[#D97706] text-white border-[#B45309]',
    excelBgHex: 'D97706',
    excelFgHex: 'FFFFFF',
  },
  CFM: {
    code: 'CFM',
    labelId: 'CFM',
    labelZh: 'CFM 假',
    shortDescId: 'Cuti Formasi / Khusus',
    shortDescZh: '特殊/专项休假',
    countsAsAbsent: true,
    cellClass: 'bg-white text-slate-900 font-bold ring-1 ring-inset ring-slate-500',
    badgeClass: 'bg-white text-slate-900 border-slate-400',
    excelBgHex: 'FFFFFF',
    excelFgHex: '0F172A',
  },
  CT: {
    code: 'CT',
    labelId: 'CT',
    labelZh: 'CT 年假',
    shortDescId: 'Cuti Tahunan',
    shortDescZh: '年假',
    countsAsAbsent: true,
    cellClass: 'bg-[#CCFBF1] text-[#115E59] font-bold ring-1 ring-inset ring-[#0D9488]',
    badgeClass: 'bg-[#CCFBF1] text-[#115E59] border-[#0D9488]',
    excelBgHex: 'CCFBF1',
    excelFgHex: '115E59',
  },
  CM: {
    code: 'CM',
    labelId: 'CM',
    labelZh: 'CM 产/婚假',
    shortDescId: 'Cuti Melahirkan / Mendesak',
    shortDescZh: '产假/紧急假',
    countsAsAbsent: true,
    cellClass: 'bg-[#7E22CE] text-white font-bold',
    badgeClass: 'bg-[#7E22CE] text-white border-[#6B21A8]',
    excelBgHex: '7E22CE',
    excelFgHex: 'FFFFFF',
  },
};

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

export const OVERSHIFT_META = {
  cellClass: 'bg-[#FEF08A] text-[#422006]',
  headerClass: 'bg-[#FACC15] text-[#422006]',
  excelBgHex: 'FEF08A',
  excelFgHex: '422006',
  labelId: 'Overshift',
  labelZh: '换班',
};

// Indonesian National Holidays (2025–2027) for automatic Tanggal Merah labeling.
// Users can also toggle/add custom tanggal merah per month directly in Edit mode.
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

const DAY_SHORT_ID = ['M', 'S', 'S', 'R', 'K', 'J', 'S']; // Sun..Sat -> M S S R K J S
const DAY_SHORT_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const DAY_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAY_FULL_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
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
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftYearMonth(yearMonth: string, delta: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface AttendanceDayInfo {
  dateKey: string; // YYYY-MM-DD
  day: number; // 1..31
  dayOfWeek: number; // 0=Sun..6=Sat
  dayShortId: string;
  dayShortZh: string;
  dayFullId: string;
  dayFullZh: string;
  cycleDayNumber: number; // 1..7 (Thu=1, Fri=2, Sat=3, Sun=4, Mon=5, Tue=6, Wed=7)
  isWednesday: boolean;
  isSunday: boolean;
  isOvershift: boolean;
  isRedDate: boolean;
  redDateLabel: string;
  baseShift: AttendanceShiftType;
  hoursTop: string;
  hoursBottom: string;
  isTransitionOff: boolean;
  blockIndex: number; // rotation block index starting Thu
}

// Reference Thursday anchor aligned with the attached schedule photo (GRUP C):
// 2026-12-17..2026-12-23 -> PAGI (Wed 23: 08:00-20:00)
// 2026-12-24..2026-12-30 -> SIANG (Wed 30: 20:00-08:00)
// 2026-12-31..2027-01-06 -> MALAM (Wed 06: OFF transition)
const ANCHOR_UTC_MS = Date.UTC(2026, 11, 17); // 2026-12-17 (Thursday)
const MS_PER_DAY = 86400000;
const CYCLE_ORDER: AttendanceShiftType[] = ['PAGI', 'SIANG', 'MALAM'];

const GROUP_BASE_OFFSET: Record<AttendanceGroup, number> = {
  'GRUP C': 0, // PAGI on 2026-12-17..23
  'GRUP B': 1, // SIANG on 2026-12-17..23
  'GRUP A': 2, // MALAM on 2026-12-17..23
};

export function resolveCycleShift(
  dateKey: string,
  groupUnit: AttendanceGroup,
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

export function buildAttendanceDays(params: {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  cycleOffset?: number;
  startDay?: number; // Default 20 per requirement #1
  customRedDates?: Record<string, string>;
  removedRedDates?: string[];
  shiftOverrides?: Record<string, AttendanceShiftOverride>;
}): AttendanceDayInfo[] {
  const {
    yearMonth,
    groupUnit,
    cycleOffset = 0,
    startDay = 20,
    customRedDates = {},
    removedRedDates = [],
    shiftOverrides = {},
  } = params;

  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr); // 1..12
  const lastDay = new Date(year, month, 0).getDate();
  const safeStart = Math.max(1, Math.min(startDay, lastDay));
  const removedSet = new Set(removedRedDates);

  const days: AttendanceDayInfo[] = [];

  for (let day = safeStart; day <= lastDay; day++) {
    const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dt = new Date(year, month - 1, day);
    const dayOfWeek = dt.getDay(); // 0=Sun .. 6=Sat
    const isSunday = dayOfWeek === 0;
    const isWednesday = dayOfWeek === 3;

    const autoHolidayLabel = NATIONAL_HOLIDAYS[dateKey] || '';
    const customLabel = customRedDates[dateKey];
    const hasCustomRed = Object.prototype.hasOwnProperty.call(customRedDates, dateKey);
    const isRemoved = removedSet.has(dateKey);

    let isRedDate = false;
    let redDateLabel = '';
    if (hasCustomRed) {
      isRedDate = true;
      redDateLabel = customLabel || autoHolidayLabel || (isSunday ? 'Hari Minggu' : 'Tanggal Merah');
    } else if (!isRemoved && (autoHolidayLabel || isSunday)) {
      isRedDate = true;
      redDateLabel = autoHolidayLabel || 'Hari Minggu';
    }

    const cycle = resolveCycleShift(dateKey, groupUnit, cycleOffset);
    const override = shiftOverrides[dateKey];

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
      // Every Wednesday is Overshift (matches reference photo: Pagi 08-20, Siang 20-08, Malam OFF)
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

export function getGroupMembersSorted(members: OrgMember[], groupUnit: AttendanceGroup): OrgMember[] {
  const rank = (pos: string): number => {
    if (pos === 'Penanggung Jawab') return 0;
    if (pos === 'Wakil Penanggung Jawab') return 1;
    return 2;
  };
  return members
    .filter((m) => m.groupUnit === groupUnit && Boolean(m.id))
    .sort((a, b) => {
      const rDiff = rank(a.position) - rank(b.position);
      if (rDiff !== 0) return rDiff;
      return a.fullName.localeCompare(b.fullName, 'id-ID');
    });
}

export function getAttendanceDocId(yearMonth: string, groupUnit: AttendanceGroup): string {
  return `${yearMonth}_${groupUnit.replace(/\s+/g, '_')}`;
}
