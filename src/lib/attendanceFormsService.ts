import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  ATTENDANCE_STATUS_META,
  REGULER_VISUAL_META,
  SHIFT_VISUAL_META,
  getEffectiveCellStatus,
  type AttendanceDayInfo,
  type AttendanceRosterEntry,
} from './attendanceUtils';
import {
  ORG_ID,
  sanitizeText,
  type AttendanceGroupUnit,
  type AttendanceStatusCode,
  type CollectiveOvertimeEntry,
  type CollectiveOvertimeFormDoc,
  type EmployeePointFormDoc,
  type EmployeePointFormEntry,
  type WeeklyAttendanceCellEntry,
  type WeeklyAttendanceFormDoc,
} from '../types/qmgp';

export const TTRI_LOGO_PATH = '/assets/aistudio/image_b5949b1b.png';

const WEEKLY_COLLECTION = 'weekly_attendance_forms';
const POINT_FORMS_COLLECTION = 'employee_point_forms';
const OVERTIME_FORMS_COLLECTION = 'collective_overtime_forms';

export function getWeeklyFormDocId(
  yearMonth: string,
  groupUnit: AttendanceGroupUnit,
  startDate: string,
  windowDays: number
): string {
  const safeGroup = groupUnit.replace(/\s+/g, '_');
  const safeDate = startDate.replace(/[^0-9-]/g, '');
  return `${yearMonth}_${safeGroup}_${safeDate}_${windowDays}`;
}

export function mapPositionToBilingual(position: string): { id: string; zh: string; stacked: string } {
  const p = (position || '').trim().toLowerCase();
  if (p === 'wakil foreman' || p === 'wakil forman') {
    return { id: 'WAKIL FORMAN', zh: '副班长', stacked: 'WAKIL\nFORMAN' };
  }
  if (p === 'foreman' || p === 'forman') {
    return { id: 'FORMAN', zh: '班长', stacked: 'FORMAN' };
  }
  if (p === 'penanggung jawab') {
    return { id: 'PENANGGUNG JAWAB', zh: '负责人', stacked: 'PENANGGUNG\nJAWAB' };
  }
  if (p === 'wakil penanggung jawab') {
    return { id: 'WAKIL PENANGGUNG JAWAB', zh: '副负责人', stacked: 'WAKIL\nPJ' };
  }
  if (p === 'supervisor') {
    return { id: 'SUPERVISOR', zh: '车间主任', stacked: 'SUPERVISOR' };
  }
  if (p === 'admin statistik' || p === 'admin') {
    return { id: 'ADMIN STATISTIK', zh: '统计文员', stacked: 'ADMIN\nSTATISTIK' };
  }
  if (p === 'sekretaris') {
    return { id: 'SEKRETARIS', zh: '秘书', stacked: 'SEKRETARIS' };
  }
  if (p === 'cadangan keahlian') {
    return { id: 'CADANGAN KEAHLIAN', zh: '技术储备', stacked: 'CADANGAN\nKEAHLIAN' };
  }
  if (p === 'karyawan multitalenta') {
    return { id: 'KARYAWAN MULTITALENTA', zh: '多能工', stacked: 'KARYAWAN\nMULTITALENTA' };
  }
  return { id: 'PENGUJI BILLET', zh: '钢坯检验员', stacked: 'PENGUJI\nBILLET\n钢坯检验员' };
}

export function getDefaultShiftLabel(groupUnit: AttendanceGroupUnit): string {
  if (groupUnit === 'REGULER') {
    return 'Reguler\n常规班';
  }
  return '3 Shift 3\nRegu\n三班三倒';
}

export const NON_WORKING_STATUS_CODES = new Set<string>([
  'OFF',
  'SAKIT',
  'SD',
  'BREAK',
  'IZIN',
  'CFV',
  'CFM',
  'CL',
  'CT',
  'CM',
  'DPP',
  'T',
  'K',
]);

const NON_WORKING_TEXT_COLORS: Record<string, string> = {
  OFF: '#B91C1C',
  SD: '#C2410C',
  SAKIT: '#C2410C',
  IZIN: '#B45309',
  CT: '#0F766E',
  CL: '#BE185D',
  CM: '#6B21A8',
  K: '#7F1D1D',
  BREAK: '#334155',
  DPP: '#0F172A',
  T: '#92400E',
  CFV: '#0F172A',
  CFM: '#0F172A',
};

export function normalizeDisplayStatusCode(code?: string): string {
  const upper = String(code || '').trim().toUpperCase();
  if (upper === 'SAKIT') return 'SD';
  return upper;
}

export function isNonWorkingDisplayValue(val?: string): boolean {
  if (!val) return false;
  return NON_WORKING_STATUS_CODES.has(normalizeDisplayStatusCode(val));
}

export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 24 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function calcShiftDurationHours(
  mulai?: string,
  selesai?: string,
  isReguler = false
): number | null {
  const s = parseTimeToMinutes(mulai);
  const e = parseTimeToMinutes(selesai);
  if (s === null || e === null) return null;
  let diffMin = e - s;
  if (diffMin <= 0) diffMin += 24 * 60;
  let hrs = diffMin / 60;
  // Standard Reguler 08:00-17:00 includes 1 hour unpaid break = 8 effective working hours
  if (isReguler && s === 8 * 60 && e === 17 * 60 && hrs === 9) {
    hrs = 8;
  }
  return Math.round(hrs * 10) / 10;
}

function formatHoursNum(h: number): string {
  if (!Number.isFinite(h) || h <= 0) return '';
  return Number.isInteger(h) ? String(h) : String(Math.round(h * 10) / 10);
}

function formatShortDayMonth(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[2])}/${Number(parts[1])}`;
}

export function resolveWorkingShiftHours(
  day: AttendanceDayInfo,
  status: AttendanceStatusCode
): { mulai: string; selesai: string } {
  if (
    day.hoursTop &&
    day.hoursBottom &&
    parseTimeToMinutes(day.hoursTop) !== null &&
    parseTimeToMinutes(day.hoursBottom) !== null
  ) {
    return { mulai: day.hoursTop, selesai: day.hoursBottom };
  }
  // Working on an OFF/TRANS/LIBUR date: derive actual clock times from shift
  if (status === 'HLM' || status === 'HM') {
    return { mulai: '24:00', selesai: '08:00' };
  }
  if (day.isReguler) {
    return { mulai: REGULER_VISUAL_META.hoursTop, selesai: REGULER_VISUAL_META.hoursBottom };
  }
  if (day.isWednesday) {
    if (day.baseShift === 'PAGI') return { mulai: '08:00', selesai: '20:00' };
    if (day.baseShift === 'SIANG') return { mulai: '20:00', selesai: '08:00' };
  }
  const meta = SHIFT_VISUAL_META[day.baseShift] || SHIFT_VISUAL_META.PAGI;
  return { mulai: meta.hoursTop, selesai: meta.hoursBottom };
}

export interface ResolvedWeeklyCell {
  mulai: string;
  selesai: string;
  lembur: string;
  showSlashTtd: boolean;
  isNonWorking: boolean;
  statusCode: AttendanceStatusCode;
  displayCode: string;
  isOvertimeDay: boolean;
  overtimeReason: string;
  textColorHex: string;
}

export function resolveWeeklyCell(params: {
  memberId: string;
  day: AttendanceDayInfo;
  records: Record<string, AttendanceStatusCode>;
  savedCell?: WeeklyAttendanceCellEntry;
  isRedEffective: boolean;
  blankMode?: boolean;
}): ResolvedWeeklyCell {
  const { memberId, day, records, savedCell, isRedEffective, blankMode = false } = params;
  const status = getEffectiveCellStatus(records, memberId, day);

  if (blankMode) {
    return {
      mulai: '',
      selesai: '',
      lembur: '',
      showSlashTtd: false,
      isNonWorking: false,
      statusCode: status,
      displayCode: '',
      isOvertimeDay: false,
      overtimeReason: '',
      textColorHex: '#000000',
    };
  }

  const hasManualTimes = Boolean(
    savedCell && (String(savedCell.mulai || '').trim() || String(savedCell.selesai || '').trim())
  );
  const hasManualLembur = Boolean(savedCell && String(savedCell.lembur || '').trim() !== '');

  // If user saved a manual non-working code (OFF/SD/IZIN/CT/etc.)
  if (hasManualTimes) {
    const mTrim = String(savedCell?.mulai || '').trim();
    const sTrim = String(savedCell?.selesai || '').trim();
    const nonWorkCode = isNonWorkingDisplayValue(mTrim)
      ? normalizeDisplayStatusCode(mTrim)
      : isNonWorkingDisplayValue(sTrim)
        ? normalizeDisplayStatusCode(sTrim)
        : '';

    if (nonWorkCode) {
      return {
        mulai: nonWorkCode,
        selesai: nonWorkCode,
        lembur: '',
        showSlashTtd: true,
        isNonWorking: true,
        statusCode: status,
        displayCode: nonWorkCode,
        isOvertimeDay: false,
        overtimeReason: '',
        textColorHex: NON_WORKING_TEXT_COLORS[nonWorkCode] || '#0F172A',
      };
    }

    const totalHrs = calcShiftDurationHours(mTrim, sTrim, day.isReguler);
    const isHolidayOrSpl =
      isRedEffective || status === 'SPL' || status === 'HL' || status === 'HLM' || day.isTransitionOff;
    let lemburNum = 0;
    if (hasManualLembur) {
      const parsed = Number(String(savedCell?.lembur || '').replace(',', '.'));
      lemburNum = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } else if (totalHrs !== null) {
      lemburNum = isHolidayOrSpl ? totalHrs : totalHrs > 8 ? Math.round((totalHrs - 8) * 10) / 10 : 0;
    }

    const lemburStr = hasManualLembur
      ? String(savedCell?.lembur || '').trim()
      : formatHoursNum(lemburNum);

    let overtimeReason = '';
    if (lemburNum > 0) {
      const dm = formatShortDayMonth(day.dateKey);
      if (isHolidayOrSpl) {
        const reasonTag =
          isRedEffective && day.redDateLabel
            ? day.redDateLabel
            : status === 'HL' || status === 'HLM'
              ? status
              : status === 'SPL'
                ? 'SPL'
                : 'Hari OFF';
        overtimeReason = `${dm}: Bekerja pada hari lembur (${reasonTag}, ${formatHoursNum(lemburNum)} jam)`;
      } else if (day.isOvershift && totalHrs !== null && totalHrs > 8) {
        overtimeReason = `${dm}: Lembur overshift (${formatHoursNum(lemburNum)} jam)`;
      } else {
        overtimeReason = `${dm}: Lembur (${formatHoursNum(lemburNum)} jam)`;
      }
    }

    return {
      mulai: mTrim,
      selesai: sTrim,
      lembur: lemburStr,
      showSlashTtd: false,
      isNonWorking: false,
      statusCode: status,
      displayCode: status,
      isOvertimeDay: lemburNum > 0,
      overtimeReason,
      textColorHex: '#000000',
    };
  }

  // Auto-sync directly from monthly attendance status
  const meta = ATTENDANCE_STATUS_META[status];
  if (NON_WORKING_STATUS_CODES.has(status) || meta?.countsAsAbsent) {
    const displayCode = normalizeDisplayStatusCode(status);
    return {
      mulai: displayCode,
      selesai: displayCode,
      lembur: '',
      showSlashTtd: true,
      isNonWorking: true,
      statusCode: status,
      displayCode,
      isOvertimeDay: false,
      overtimeReason: '',
      textColorHex: NON_WORKING_TEXT_COLORS[displayCode] || '#0F172A',
    };
  }

  const { mulai, selesai } = resolveWorkingShiftHours(day, status);
  const totalHrs = calcShiftDurationHours(mulai, selesai, day.isReguler) ?? 8;
  const isHolidayOrSpl =
    isRedEffective || status === 'SPL' || status === 'HL' || status === 'HLM' || day.isTransitionOff;

  let autoLemburNum = 0;
  let overtimeReason = '';
  const dm = formatShortDayMonth(day.dateKey);

  if (isHolidayOrSpl) {
    autoLemburNum = totalHrs;
    const reasonTag =
      isRedEffective && day.redDateLabel
        ? day.redDateLabel
        : status === 'HL' || status === 'HLM'
          ? status
          : status === 'SPL'
            ? 'SPL'
            : 'Hari OFF';
    overtimeReason = `${dm}: Bekerja pada hari lembur (${reasonTag}, ${formatHoursNum(autoLemburNum)} jam)`;
  } else if (totalHrs > 8) {
    autoLemburNum = Math.round((totalHrs - 8) * 10) / 10;
    overtimeReason = day.isOvershift
      ? `${dm}: Lembur overshift (${formatHoursNum(autoLemburNum)} jam)`
      : `${dm}: Lembur (${formatHoursNum(autoLemburNum)} jam)`;
  }

  const lemburStr = hasManualLembur
    ? String(savedCell?.lembur || '').trim()
    : formatHoursNum(autoLemburNum);

  if (hasManualLembur) {
    const parsed = Number(String(savedCell?.lembur || '').replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0 && !overtimeReason) {
      overtimeReason = `${dm}: Lembur (${formatHoursNum(parsed)} jam)`;
    } else if (!Number.isFinite(parsed) || parsed <= 0) {
      overtimeReason = '';
    }
  }

  return {
    mulai,
    selesai,
    lembur: lemburStr,
    showSlashTtd: false,
    isNonWorking: false,
    statusCode: status,
    displayCode: status,
    isOvertimeDay: Number(String(lemburStr || '0').replace(',', '.')) > 0,
    overtimeReason,
    textColorHex: '#000000',
  };
}

export function composeMemberRemark(
  manualRemark: string | undefined,
  overtimeNotes: string[]
): string {
  const parts: string[] = [];
  if (overtimeNotes.length > 0) {
    parts.push(...overtimeNotes);
  }
  const manual = String(manualRemark || '').trim();
  if (manual) {
    parts.push(manual);
  }
  return parts.join('\n');
}

export async function getWeeklyAttendanceForm(
  yearMonth: string,
  groupUnit: AttendanceGroupUnit,
  startDate: string,
  windowDays: number
): Promise<WeeklyAttendanceFormDoc | null> {
  const id = getWeeklyFormDocId(yearMonth, groupUnit, startDate, windowDays);
  const path = `${WEEKLY_COLLECTION}/${id}`;
  try {
    const snap = await getDoc(doc(db, WEEKLY_COLLECTION, id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as WeeklyAttendanceFormDoc) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function saveWeeklyAttendanceForm(
  params: Omit<WeeklyAttendanceFormDoc, 'id' | 'organizationId' | 'updatedBy' | 'updatedByName' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string }
): Promise<WeeklyAttendanceFormDoc> {
  const id = getWeeklyFormDocId(params.yearMonth, params.groupUnit, params.startDate, params.windowDays);
  const ref = doc(db, WEEKLY_COLLECTION, id);
  const path = `${WEEKLY_COLLECTION}/${id}`;

  const cleanCells: Record<string, WeeklyAttendanceCellEntry> = {};
  let cellCount = 0;
  for (const [k, v] of Object.entries(params.cells || {})) {
    if (cellCount >= 1200) break;
    if (!k || !v) continue;
    const mulai = sanitizeText(v.mulai || '', 20);
    const selesai = sanitizeText(v.selesai || '', 20);
    const lembur = sanitizeText(v.lembur || '', 12);
    if (mulai || selesai || lembur) {
      cleanCells[k.slice(0, 140)] = { mulai, selesai, lembur };
      cellCount++;
    }
  }

  const cleanRedToggles: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(params.redDateToggles || {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
      cleanRedToggles[k] = Boolean(v);
    }
  }

  const cleanMap = (obj: Record<string, string>, maxItems: number, maxValLen: number) => {
    const out: Record<string, string> = {};
    let count = 0;
    for (const [k, v] of Object.entries(obj || {})) {
      if (count >= maxItems) break;
      const trimmed = sanitizeText(v || '', maxValLen);
      if (k && trimmed) {
        out[k.slice(0, 128)] = trimmed;
        count++;
      }
    }
    return out;
  };

  const payload = {
    organizationId: ORG_ID,
    yearMonth: params.yearMonth,
    groupUnit: params.groupUnit,
    startDate: params.startDate,
    windowDays: params.windowDays === 7 ? 7 : 8,
    companyLabel: sanitizeText(params.companyLabel || 'TTRI', 80),
    departmentLabel: sanitizeText(params.departmentLabel || 'QUALITY MANAGEMENT 质量管理部', 120),
    divisionLabel: sanitizeText(params.divisionLabel || 'INSPEKSI BILLET 钢坯检验科', 120),
    periodLabel: sanitizeText(params.periodLabel || '', 80),
    pjSignatureName: sanitizeText(params.pjSignatureName || '', 120),
    spvSignatureName: sanitizeText(params.spvSignatureName || '', 120),
    redDateToggles: cleanRedToggles,
    jobOverrides: cleanMap(params.jobOverrides, 120, 80),
    shiftOverrides: cleanMap(params.shiftOverrides, 120, 80),
    remarksByMember: cleanMap(params.remarksByMember, 120, 260),
    cells: cleanCells,
    updatedBy: actor.uid,
    updatedByName: sanitizeText(actor.name || 'User', 120),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as WeeklyAttendanceFormDoc) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function listEmployeePointForms(
  groupUnit?: AttendanceGroupUnit | 'ALL'
): Promise<EmployeePointFormDoc[]> {
  try {
    const colRef = collection(db, POINT_FORMS_COLLECTION);
    const q = query(colRef, where('organizationId', '==', ORG_ID));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as EmployeePointFormDoc),
    }));
    const filtered =
      groupUnit && groupUnit !== 'ALL'
        ? list.filter((item) => item.groupUnit === groupUnit)
        : list;
    return filtered.sort((a, b) => {
      const aDate = a.periodEnd || a.periodStart || '';
      const bDate = b.periodEnd || b.periodStart || '';
      return bDate.localeCompare(aDate) || (a.employeeName || '').localeCompare(b.employeeName || '', 'id-ID');
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, POINT_FORMS_COLLECTION);
    return [];
  }
}

export async function saveEmployeePointForm(
  form: Omit<EmployeePointFormDoc, 'organizationId' | 'updatedBy' | 'updatedByName' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string }
): Promise<EmployeePointFormDoc> {
  const isNew = !form.id;
  const docId =
    form.id || `ptf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, POINT_FORMS_COLLECTION, docId);
  const path = `${POINT_FORMS_COLLECTION}/${docId}`;

  const cleanEntries: EmployeePointFormEntry[] = (form.entries || [])
    .slice(0, 60)
    .map((e, idx) => ({
      id: sanitizeText(e.id || `row_${idx + 1}`, 64),
      date: sanitizeText(e.date || '', 30),
      description: sanitizeText(e.description || '', 1200),
      points: Number.isFinite(Number(e.points)) ? Number(e.points) : 0,
    }));

  const payload = {
    organizationId: ORG_ID,
    groupUnit: form.groupUnit,
    employeeId: sanitizeText(form.employeeId || '', 128),
    employeeName: sanitizeText(form.employeeName || '', 120),
    employeeIdCard: sanitizeText(form.employeeIdCard || '', 60),
    companyLabel: sanitizeText(form.companyLabel || 'TTRI', 80),
    positionIdLabel: sanitizeText(form.positionIdLabel || 'PENGUJI BILLET', 100),
    positionZhLabel: sanitizeText(form.positionZhLabel || '钢坯检验员', 60),
    periodStart: sanitizeText(form.periodStart || '', 20),
    periodEnd: sanitizeText(form.periodEnd || '', 20),
    evaluatorName: sanitizeText(form.evaluatorName || '', 120),
    basePoints: Number.isFinite(Number(form.basePoints)) ? Number(form.basePoints) : 100,
    showTotalEarned: Boolean(form.showTotalEarned),
    entries: cleanEntries,
    updatedBy: actor.uid,
    updatedByName: sanitizeText(actor.name || 'User', 120),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
    }
    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as EmployeePointFormDoc) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteEmployeePointForm(id: string): Promise<void> {
  const path = `${POINT_FORMS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, POINT_FORMS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ==================== COLLECTIVE OVERTIME FORM (FORM LEMBUR KOLEKTIF / SPL) ====================

export const DEFAULT_OVERTIME_DEPT_LABEL =
  'Quality Management / Inspeksi Billet\n质量管理部 /钢坯检验科';

export const OVERTIME_REASON_PRESETS: Array<{ id: string; zh: string }> = [
  { id: 'Bekerja di hari off', zh: '在休息日工作' },
  { id: 'Rapat', zh: '开会' },
  { id: 'lembur karena banyak pekerjaan', zh: '业务量较大安排加班' },
  { id: 'bekerja sesuai Surat Perintah Lembur (SPL)', zh: '按加班指令单安排加班' },
  { id: 'penyesuaian target inspeksi billet', zh: '钢坯检验任务调整加班' },
  { id: 'lembur overshift pergantian regu', zh: '换班连班加班' },
];

/** Converts '24:00' to '00:00' so HTML <input type="time"> always displays a valid time instead of '--:--'. */
export function normalizeTimeForInput(timeStr?: string): string {
  const s = String(timeStr || '').trim();
  if (s === '24:00') return '00:00';
  if (/^\d{1,2}:\d{2}$/.test(s)) {
    const [hh, mm] = s.split(':');
    const hNum = Math.min(23, Math.max(0, Number(hh)));
    return `${String(hNum).padStart(2, '0')}:${mm}`;
  }
  return '08:00';
}

/** Deterministic instant Indonesian -> Mandarin matcher for common overtime reasons. */
export function matchOvertimeReasonZh(reasonId: string): string | null {
  const clean = String(reasonId || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();

  // Exact preset match
  const preset = OVERTIME_REASON_PRESETS.find((p) => p.id.toLowerCase() === lower);
  if (preset) return preset.zh;

  // Holiday overtime pattern: "Bekerja pada hari lembur (<holiday>, <n> jam)"
  const holidayMatch = clean.match(/bekerja pada hari lembur\s*\(([^,)]+)(?:,\s*([\d.]+)\s*jam)?\)/i);
  if (holidayMatch) {
    const label = holidayMatch[1].trim();
    const hrs = holidayMatch[2] ? Number(holidayMatch[2]) : 8;
    return buildHolidayOvertimeReason(label, Number.isFinite(hrs) ? hrs : 8).zh;
  }

  // Common shop-floor overtime phrases
  const rules: Array<{ re: RegExp; zh: string }> = [
    { re: /\bbekerja\s+di\s+hari\s+off\b|\bmasuk\s+hari\s+off\b|\blembur\s+hari\s+off\b|\bhari\s+off\b/i, zh: '在休息日工作' },
    { re: /\brapat\b|\bmeeting\b/i, zh: '开会' },
    { re: /\bpelatihan\b|\btraining\b/i, zh: '参加培训' },
    { re: /\bbriefing\b|\bbrifing\b|\bapel\b/i, zh: '班前会/早会' },
    { re: /\baudit\b/i, zh: '配合审核/稽核' },
    { re: /\bbanyak\s+pekerjaan\b|\bpekerjaan\s+padat\b|\boverload\b/i, zh: '业务量较大安排加班' },
    { re: /\bspl\b|surat\s+perintah\s+lembur/i, zh: '按加班指令单安排加班' },
    { re: /\bovershift\b|\bpergantian\s+regu\b|\bdouble\s+shift\b/i, zh: '换班连班加班' },
    { re: /\b5s\b|\bpembersihan\b|\bbersih-bersih\b|\bkerapihan\b/i, zh: '5S 现场清理加班' },
    { re: /\binspeksi\b|\bpemeriksaan\b|\bbillet\b/i, zh: '钢坯检验加班' },
    { re: /\bmaintenance\b|\bperbaikan\b|\brepair\b|\bservis\b/i, zh: '设备维修保养加班' },
    { re: /\bganti\b|\bpengganti\b|\bbackup\b|\bback\s*up\b/i, zh: '顶岗替班加班' },
    { re: /\bstock\s*opname\b|\binventaris\b|\brekap\b|\blaporan\b/i, zh: '盘点及报表统计加班' },
    { re: /\btrial\b|\buji\s+coba\b/i, zh: '试生产/测试加班' },
    { re: /\bmuat\b|\bbongkar\b|\bpengiriman\b|\bloading\b/i, zh: '装卸发运加班' },
  ];
  for (const r of rules) {
    if (r.re.test(clean)) return r.zh;
  }
  return null;
}

export function formatDurationJamLabel(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0 JAM';
  const clean = Number.isInteger(hours) ? String(hours) : String(Math.round(hours * 10) / 10);
  return `${clean} JAM`;
}

export function formatOvertimeDotDate(dateKey: string): string {
  const parts = String(dateKey || '').split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[0]}.${Number(parts[1])}.${parts[2].padStart(2, '0')}`;
}

const HOLIDAY_ZH_RULES: Array<{ test: RegExp; zh: string }> = [
  { test: /natal/i, zh: '圣诞节' },
  { test: /tahun baru masehi/i, zh: '元旦' },
  { test: /imlek/i, zh: '春节' },
  { test: /isra mikraj/i, zh: '登霄节' },
  { test: /nyepi/i, zh: '安宁日' },
  { test: /idul fitri/i, zh: '开斋节' },
  { test: /idul adha/i, zh: '古尔邦节' },
  { test: /wafat yesus/i, zh: '耶稣受难日' },
  { test: /kebangkitan yesus/i, zh: '复活节' },
  { test: /kenaikan yesus/i, zh: '耶稣升天节' },
  { test: /buruh/i, zh: '国际劳动节' },
  { test: /waisak/i, zh: '卫塞节' },
  { test: /pancasila/i, zh: '建国五项原则日' },
  { test: /tahun baru islam/i, zh: '伊斯兰历新年' },
  { test: /kemerdekaan/i, zh: '印尼独立日' },
  { test: /maulid/i, zh: '先知诞辰' },
  { test: /minggu/i, zh: '周日' },
];

export function getHolidayLabelZh(labelId?: string): string {
  const txt = String(labelId || '').trim();
  for (const rule of HOLIDAY_ZH_RULES) {
    if (rule.test.test(txt)) return rule.zh;
  }
  return '法定节假日';
}

export function buildHolidayOvertimeReason(
  labelId: string | undefined,
  hours: number
): { id: string; zh: string } {
  const cleanLabel = String(labelId || '').trim() || 'Tanggal Merah';
  const hrsText = Number.isInteger(hours)
    ? String(hours)
    : String(Math.round(hours * 10) / 10);
  const zhLabel = getHolidayLabelZh(cleanLabel);
  return {
    id: `Bekerja pada hari lembur (${cleanLabel}, ${hrsText} jam)`,
    zh: `法定节假日加班（${zhLabel}，${hrsText}小时）`,
  };
}

export function buildSplOvertimeEntries(params: {
  days: AttendanceDayInfo[];
  members: AttendanceRosterEntry[];
  records: Record<string, AttendanceStatusCode>;
  periodStart: string;
  periodEnd: string;
  excludeRedDates: boolean;
  defaultReasonId?: string;
  defaultReasonZh?: string;
}): CollectiveOvertimeEntry[] {
  const {
    days,
    members,
    records,
    periodStart,
    periodEnd,
    excludeRedDates,
    defaultReasonId = 'bekerja sesuai Surat Perintah Lembur (SPL)',
    defaultReasonZh = '按加班指令单安排加班',
  } = params;

  const entries: CollectiveOvertimeEntry[] = [];
  const filteredDays = days.filter((d) => {
    if (periodStart && d.dateKey < periodStart) return false;
    if (periodEnd && d.dateKey > periodEnd) return false;
    if (excludeRedDates && d.isRedDate) return false;
    return true;
  });

  for (const day of filteredDays) {
    for (const m of members) {
      const status = getEffectiveCellStatus(records, m.id, day);
      if (status !== 'SPL') continue;
      const shiftHours = resolveWorkingShiftHours(day, status);
      const hrs = calcShiftDurationHours(shiftHours.mulai, shiftHours.selesai, day.isReguler) ?? 8;
      const reasonPair = day.isRedDate
        ? buildHolidayOvertimeReason(day.redDateLabel, hrs)
        : { id: defaultReasonId, zh: defaultReasonZh };
      entries.push({
        id: `spl_${m.id}_${day.dateKey}`,
        memberId: m.id,
        employeeName: m.fullName,
        employeeIdCard: m.idCardNumber || '',
        date: day.dateKey,
        startTime: shiftHours.mulai,
        endTime: shiftHours.selesai,
        durationHours: hrs,
        durationLabel: formatDurationJamLabel(hrs),
        reasonId: reasonPair.id,
        reasonZh: reasonPair.zh,
        source: 'SPL',
      });
    }
  }

  return entries.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.employeeName.localeCompare(b.employeeName, 'id-ID')
  );
}

export async function listCollectiveOvertimeForms(
  groupUnit?: AttendanceGroupUnit | 'ALL'
): Promise<CollectiveOvertimeFormDoc[]> {
  try {
    const colRef = collection(db, OVERTIME_FORMS_COLLECTION);
    const q = query(colRef, where('organizationId', '==', ORG_ID));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as CollectiveOvertimeFormDoc),
    }));
    const filtered =
      groupUnit && groupUnit !== 'ALL'
        ? list.filter((item) => item.groupUnit === groupUnit)
        : list;
    return filtered.sort((a, b) => {
      const aDate = a.periodEnd || a.periodStart || '';
      const bDate = b.periodEnd || b.periodStart || '';
      return bDate.localeCompare(aDate) || (a.groupUnit || '').localeCompare(b.groupUnit || '');
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, OVERTIME_FORMS_COLLECTION);
    return [];
  }
}

export async function saveCollectiveOvertimeForm(
  form: Omit<CollectiveOvertimeFormDoc, 'organizationId' | 'updatedBy' | 'updatedByName' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string }
): Promise<CollectiveOvertimeFormDoc> {
  const isNew = !form.id;
  const docId =
    form.id || `otf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, OVERTIME_FORMS_COLLECTION, docId);
  const path = `${OVERTIME_FORMS_COLLECTION}/${docId}`;

  const cleanEntries: CollectiveOvertimeEntry[] = (form.entries || [])
    .slice(0, 200)
    .map((e, idx) => {
      const hrs = Number.isFinite(Number(e.durationHours))
        ? Math.max(0, Number(e.durationHours))
        : 0;
      return {
        id: sanitizeText(e.id || `row_${idx + 1}`, 120),
        memberId: sanitizeText(e.memberId || '', 128),
        employeeName: sanitizeText(e.employeeName || '', 120),
        employeeIdCard: sanitizeText(e.employeeIdCard || '', 60),
        date: sanitizeText(e.date || '', 20),
        startTime: sanitizeText(e.startTime || '', 16),
        endTime: sanitizeText(e.endTime || '', 16),
        durationHours: hrs,
        durationLabel: sanitizeText(e.durationLabel || formatDurationJamLabel(hrs), 30),
        reasonId: sanitizeText(e.reasonId || '', 260),
        reasonZh: sanitizeText(e.reasonZh || '', 260),
        source: e.source === 'SPL' ? 'SPL' : 'MANUAL',
      };
    });

  const payload = {
    organizationId: ORG_ID,
    yearMonth: sanitizeText(form.yearMonth || '', 7),
    groupUnit: form.groupUnit,
    departmentLabel: sanitizeText(form.departmentLabel || DEFAULT_OVERTIME_DEPT_LABEL, 160),
    periodStart: sanitizeText(form.periodStart || '', 20),
    periodEnd: sanitizeText(form.periodEnd || '', 20),
    excludeRedDates: form.excludeRedDates !== false,
    entries: cleanEntries,
    updatedBy: actor.uid,
    updatedByName: sanitizeText(actor.name || 'User', 120),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
    }
    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as CollectiveOvertimeFormDoc) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteCollectiveOvertimeForm(id: string): Promise<void> {
  const path = `${OVERTIME_FORMS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, OVERTIME_FORMS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
