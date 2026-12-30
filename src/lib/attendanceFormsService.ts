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
  ORG_ID,
  sanitizeText,
  type AttendanceGroupUnit,
  type EmployeePointFormDoc,
  type EmployeePointFormEntry,
  type WeeklyAttendanceCellEntry,
  type WeeklyAttendanceFormDoc,
} from '../types/qmgp';

export const TTRI_LOGO_PATH = '/assets/aistudio/image_b5949b1b.png';

const WEEKLY_COLLECTION = 'weekly_attendance_forms';
const POINT_FORMS_COLLECTION = 'employee_point_forms';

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
