import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { recordActivityLog } from './dbService';
import {
  ORG_ID,
  sanitizeText,
  type AttendanceShiftOverride,
  type AttendanceStatusCode,
  type MonthlyAttendanceDoc,
} from '../types/qmgp';
import { getAttendanceDocId, type AttendanceGroup } from './attendanceUtils';

const COLLECTION = 'monthly_attendance';

const VALID_STATUS_SET = new Set<AttendanceStatusCode>([
  'HADIR',
  'OFF',
  'SPL',
  'SAKIT',
  'IZIN',
  'CFM',
  'CT',
  'CM',
]);

const VALID_SHIFT_OVERRIDES = new Set<AttendanceShiftOverride>([
  'PAGI',
  'SIANG',
  'MALAM',
  'OVERSHIFT_PAGI',
  'OVERSHIFT_SIANG',
  'OVERSHIFT_OFF',
]);

export async function getMonthlyAttendanceSheet(
  yearMonth: string,
  groupUnit: AttendanceGroup
): Promise<MonthlyAttendanceDoc | null> {
  const id = getAttendanceDocId(yearMonth, groupUnit);
  const path = `${COLLECTION}/${id}`;
  try {
    const snap = await getDoc(doc(db, COLLECTION, id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as MonthlyAttendanceDoc) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function saveMonthlyAttendanceSheet(params: {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  cycleOffset: number;
  records: Record<string, AttendanceStatusCode>;
  customRedDates: Record<string, string>;
  removedRedDates: string[];
  shiftOverrides: Record<string, AttendanceShiftOverride>;
  employeeAliases: Record<string, string>;
  notes?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<MonthlyAttendanceDoc> {
  const id = getAttendanceDocId(params.yearMonth, params.groupUnit);
  const ref = doc(db, COLLECTION, id);
  const path = `${COLLECTION}/${id}`;

  // Clean & bound maps to satisfy Firestore security rules
  const cleanRecords: Record<string, AttendanceStatusCode> = {};
  let recordCount = 0;
  for (const [k, v] of Object.entries(params.records)) {
    if (recordCount >= 1000) break;
    if (k && VALID_STATUS_SET.has(v)) {
      cleanRecords[k.slice(0, 140)] = v;
      recordCount++;
    }
  }

  const cleanCustomRed: Record<string, string> = {};
  let redCount = 0;
  for (const [k, v] of Object.entries(params.customRedDates)) {
    if (redCount >= 40) break;
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
      cleanCustomRed[k] = sanitizeText(v || 'Tanggal Merah', 80);
      redCount++;
    }
  }

  const cleanRemovedRed = Array.from(
    new Set(params.removedRedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  ).slice(0, 40);

  const cleanShiftOverrides: Record<string, AttendanceShiftOverride> = {};
  let shiftCount = 0;
  for (const [k, v] of Object.entries(params.shiftOverrides)) {
    if (shiftCount >= 40) break;
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && VALID_SHIFT_OVERRIDES.has(v)) {
      cleanShiftOverrides[k] = v;
      shiftCount++;
    }
  }

  const cleanAliases: Record<string, string> = {};
  let aliasCount = 0;
  for (const [k, v] of Object.entries(params.employeeAliases)) {
    if (aliasCount >= 100) break;
    const trimmed = sanitizeText(v, 60);
    if (k && trimmed) {
      cleanAliases[k.slice(0, 128)] = trimmed;
      aliasCount++;
    }
  }

  const safeOffset = Math.max(0, Math.min(2, Math.floor(params.cycleOffset) || 0));
  const safeNotes = sanitizeText(params.notes || '', 1000);

  const payloadBase = {
    organizationId: ORG_ID,
    yearMonth: params.yearMonth,
    groupUnit: params.groupUnit,
    cycleOffset: safeOffset,
    records: cleanRecords,
    customRedDates: cleanCustomRed,
    removedRedDates: cleanRemovedRed,
    shiftOverrides: cleanShiftOverrides,
    employeeAliases: cleanAliases,
    ...(safeNotes ? { notes: safeNotes } : { notes: '' }),
    updatedBy: params.actor.uid,
    updatedByName: sanitizeText(params.actor.name, 120) || 'User',
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payloadBase);
    } else {
      await setDoc(ref, {
        ...payloadBase,
        createdAt: serverTimestamp(),
      });
    }

    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: existing.exists() ? 'UPDATE_ATTENDANCE' : 'CREATE_ATTENDANCE',
      module: 'gmgp_docs',
      targetId: id,
      details: `Memperbarui Absensi Bulanan ${params.groupUnit} periode ${params.yearMonth}`,
    });

    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as MonthlyAttendanceDoc) };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      path
    );
    throw error;
  }
}
