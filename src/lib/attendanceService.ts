import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { recordActivityLog } from './dbService';
import {
  ORG_ID,
  sanitizeText,
  type AttendanceApprovalStatus,
  type AttendanceShiftOverride,
  type AttendanceStatusCode,
  type ManualAttendanceMember,
  type MonthlyAttendanceDoc,
} from '../types/qmgp';
import {
  getAttendanceDocId,
  stripLegacyShiftSundays,
  type AttendanceGroup,
} from './attendanceUtils';
import { extractEmployeeDocIdFromEmail } from './employeeAuth';

const COLLECTION = 'monthly_attendance';

async function throwFriendlyAttendanceWriteError(
  error: unknown,
  path: string,
  actionLabel: string,
  groupUnit: AttendanceGroup,
  extra?: { op?: 'create' | 'update'; actorRole?: string; actorType?: string; sheetStatus?: string }
): Promise<never> {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error);
  const currentUser = auth.currentUser;
  const diag: Record<string, unknown> = {
    path,
    op: extra?.op || null,
    actionLabel,
    groupUnit,
    code,
    msg,
    uid: currentUser?.uid || null,
    email: currentUser?.email || null,
    actorRole: extra?.actorRole || null,
    actorType: extra?.actorType || null,
    sheetStatus: extra?.sheetStatus || null,
  };

  if (currentUser && (code === 'permission-denied' || msg.includes('Missing or insufficient permissions'))) {
    const empDocId = extractEmployeeDocIdFromEmail(currentUser.email);
    const [tokenRes, userSnap, dirSnap, sheetSnap] = await Promise.allSettled([
      currentUser.getIdTokenResult(),
      getDoc(doc(db, 'users', currentUser.uid)),
      empDocId ? getDoc(doc(db, 'employee_auth_directory', empDocId)) : Promise.resolve(null),
      getDoc(doc(db, path)),
    ]);
    if (tokenRes.status === 'fulfilled') {
      diag.provider = tokenRes.value.signInProvider;
      diag.emailVerified = tokenRes.value.claims?.email_verified ?? false;
    }
    if (userSnap.status === 'fulfilled' && userSnap.value?.exists()) {
      const ud = userSnap.value.data();
      diag.dbUserRole = ud?.role ?? null;
      diag.dbUserStatus = ud?.status ?? null;
    } else {
      diag.dbUserExists = false;
    }
    if (dirSnap.status === 'fulfilled' && dirSnap.value && dirSnap.value.exists()) {
      const dd = dirSnap.value.data();
      diag.dirRole = dd?.defaultRole ?? null;
      diag.dirGroup = dd?.groupUnit ?? null;
      diag.dirStatus = dd?.status ?? null;
    } else if (empDocId) {
      diag.dirExists = false;
    }
    if (sheetSnap.status === 'fulfilled' && sheetSnap.value?.exists()) {
      const sd = sheetSnap.value.data();
      diag.sheetExists = true;
      diag.sheetStatus = sd?.approvalStatus ?? 'MISSING';
      diag.sheetOrg = sd?.organizationId ?? 'MISSING';
      diag.sheetYm = sd?.yearMonth ?? 'MISSING';
      diag.sheetGroup = sd?.groupUnit ?? 'MISSING';
    } else {
      diag.sheetExists = false;
    }
  }

  console.error('[AttendanceWriteError]', JSON.stringify(diag));
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    const anomalies: string[] = [];
    if (diag.sheetExists === true && diag.sheetOrg !== ORG_ID) {
      anomalies.push(`org=${diag.sheetOrg}`);
    }
    if (diag.sheetExists === true && typeof diag.sheetYm === 'string' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(diag.sheetYm)) {
      anomalies.push(`ym=${diag.sheetYm}`);
    }
    if (extra?.op && diag.uid && extra?.actorRole && !diag.dbUserRole) {
      anomalies.push('noUserDoc');
    }
    if (diag.dirExists === false) {
      anomalies.push('noDirDoc');
    }
    const summary = [
      extra?.op ? `op=${extra.op}` : '',
      diag.dbUserRole ? `user=${diag.dbUserRole}/${diag.dbUserStatus}` : '',
      diag.dirRole || diag.dirGroup ? `dir=${diag.dirRole || '-'}/${diag.dirGroup || '-'}/${diag.dirStatus || '-'}` : '',
      diag.sheetExists === true ? `sheet=${diag.sheetStatus}/${diag.sheetGroup}` : diag.sheetExists === false ? 'sheet=NEW' : '',
      diag.provider ? `prov=${diag.provider}` : '',
      ...anomalies,
    ]
      .filter(Boolean)
      .join(' · ');
    throw new Error(
      `Tidak dapat ${actionLabel} absensi ${groupUnit} (${code || 'permission-denied'}${summary ? ` · ${summary}` : ''}).`
    );
  }
  handleFirestoreError(error, OperationType.WRITE, path);
  throw error;
}

const VALID_STATUS_SET = new Set<AttendanceStatusCode>([
  'HADIR',
  'OFF',
  'SPL',
  'SD',
  'BREAK',
  'NEW',
  'IZIN',
  'CFV',
  'CL',
  'CT',
  'CM',
  'HL',
  'HLM',
  'HM',
  'DPP',
  'T',
  'K',
  'SAKIT',
  'CFM',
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
  includedMemberIds: string[];
  excludedMemberIds: string[];
  manualMembers: ManualAttendanceMember[];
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

  const cleanRecords: Record<string, AttendanceStatusCode> = {};
  let recordCount = 0;
  for (const [k, v] of Object.entries(params.records)) {
    if (recordCount >= 2500) break;
    if (k && VALID_STATUS_SET.has(v)) {
      cleanRecords[k.slice(0, 140)] = v;
      recordCount++;
    }
  }

  const cleanIncluded = Array.from(
    new Set(params.includedMemberIds.map((x) => sanitizeText(x, 128)).filter(Boolean))
  ).slice(0, 120);

  const cleanExcluded = Array.from(
    new Set(params.excludedMemberIds.map((x) => sanitizeText(x, 128)).filter(Boolean))
  ).slice(0, 120);

  const seenManual = new Set<string>();
  const cleanManual: ManualAttendanceMember[] = [];
  for (const m of params.manualMembers) {
    if (cleanManual.length >= 60) break;
    const mid = sanitizeText(m.id, 128);
    const fullName = sanitizeText(m.fullName, 120);
    if (!mid || !fullName || seenManual.has(mid)) continue;
    seenManual.add(mid);
    cleanManual.push({
      id: mid,
      fullName,
      idCardNumber: sanitizeText(m.idCardNumber || '', 60),
      unitLabel: sanitizeText(m.unitLabel || '', 60),
    });
  }

  const cleanedInputRed = stripLegacyShiftSundays(params.customRedDates, params.groupUnit);
  const cleanCustomRed: Record<string, string> = {};
  let redCount = 0;
  for (const [k, v] of Object.entries(cleanedInputRed)) {
    if (redCount >= 45) break;
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
      cleanCustomRed[k] = sanitizeText(v || 'Tanggal Merah', 80);
      redCount++;
    }
  }

  const cleanRemovedRed = Array.from(
    new Set(params.removedRedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  ).slice(0, 45);

  const cleanShiftOverrides: Record<string, AttendanceShiftOverride> = {};
  let shiftCount = 0;
  for (const [k, v] of Object.entries(params.shiftOverrides)) {
    if (shiftCount >= 45) break;
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && VALID_SHIFT_OVERRIDES.has(v)) {
      cleanShiftOverrides[k] = v;
      shiftCount++;
    }
  }

  const cleanAliases: Record<string, string> = {};
  let aliasCount = 0;
  for (const [k, v] of Object.entries(params.employeeAliases)) {
    if (aliasCount >= 150) break;
    const trimmed = sanitizeText(v, 60);
    if (k && trimmed) {
      cleanAliases[k.slice(0, 128)] = trimmed;
      aliasCount++;
    }
  }

  const safeOffset = Math.max(0, Math.min(2, Math.floor(params.cycleOffset) || 0));
  const safeNotes = sanitizeText(params.notes || '', 1000);

  // Any edit resets Supervisor ACC back to DRAFT so changes require fresh verification
  const payloadBase = {
    organizationId: ORG_ID,
    yearMonth: params.yearMonth,
    groupUnit: params.groupUnit,
    cycleOffset: safeOffset,
    records: cleanRecords,
    includedMemberIds: cleanIncluded,
    excludedMemberIds: cleanExcluded,
    manualMembers: cleanManual,
    customRedDates: cleanCustomRed,
    removedRedDates: cleanRemovedRed,
    shiftOverrides: cleanShiftOverrides,
    employeeAliases: cleanAliases,
    notes: safeNotes,
    approvalStatus: 'DRAFT' as AttendanceApprovalStatus,
    updatedBy: params.actor.uid,
    updatedByName: sanitizeText(params.actor.name, 120) || 'User',
    updatedAt: serverTimestamp(),
  };

  let op: 'create' | 'update' = 'update';
  try {
    const existing = await getDoc(ref);
    op = existing.exists() ? 'update' : 'create';
    if (existing.exists()) {
      await updateDoc(ref, payloadBase);
    } else {
      await setDoc(ref, {
        ...payloadBase,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await recordActivityLog({
        userId: params.actor.uid,
        userName: params.actor.name,
        userRole: params.actor.role,
        action: existing.exists() ? 'UPDATE_ATTENDANCE' : 'CREATE_ATTENDANCE',
        module: 'gmgp_docs',
        targetId: id,
        details: `Memperbarui Absensi Bulanan ${params.groupUnit} siklus ${params.yearMonth}`,
      });
    } catch (logErr) {
      console.warn('[AttendanceLog] Non-blocking log error:', logErr);
    }

    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as MonthlyAttendanceDoc) };
  } catch (error) {
    return await throwFriendlyAttendanceWriteError(error, path, 'menyimpan perubahan', params.groupUnit, {
      op,
      actorRole: params.actor.role,
    });
  }
}

export async function submitMonthlyAttendanceByPj(params: {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  pjNotes?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<MonthlyAttendanceDoc> {
  const id = getAttendanceDocId(params.yearMonth, params.groupUnit);
  const ref = doc(db, COLLECTION, id);
  const path = `${COLLECTION}/${id}`;
  const nowIso = new Date().toISOString();
  const safeNote = sanitizeText(params.pjNotes || '', 1000);

  const payload = {
    approvalStatus: 'PJ_SUBMITTED' as AttendanceApprovalStatus,
    pjApprovedBy: params.actor.uid,
    pjApprovedByName: sanitizeText(params.actor.name, 120) || 'Penanggung Jawab',
    pjApprovedByRole: sanitizeText(params.actor.role, 60) || 'Penanggung Jawab',
    pjApprovedAt: nowIso,
    pjNotes: safeNote,
    updatedBy: params.actor.uid,
    updatedByName: sanitizeText(params.actor.name, 120) || 'Penanggung Jawab',
    updatedAt: serverTimestamp(),
  };

  let op: 'create' | 'update' = 'update';
  try {
    const existing = await getDoc(ref);
    op = existing.exists() ? 'update' : 'create';
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        organizationId: ORG_ID,
        yearMonth: params.yearMonth,
        groupUnit: params.groupUnit,
        cycleOffset: 0,
        records: {},
        customRedDates: {},
        removedRedDates: [],
        shiftOverrides: {},
        employeeAliases: {},
        notes: '',
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await recordActivityLog({
        userId: params.actor.uid,
        userName: params.actor.name,
        userRole: params.actor.role,
        action: 'PJ_SUBMIT_ATTENDANCE',
        module: 'gmgp_docs',
        targetId: id,
        details: `PJ menyetujui & mengunci Absensi Bulanan ${params.groupUnit} siklus ${params.yearMonth} untuk verifikasi Admin${safeNote ? ` — ${safeNote}` : ''}`,
      });
    } catch (logErr) {
      console.warn('[AttendanceLog] Non-blocking log error:', logErr);
    }

    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as MonthlyAttendanceDoc) };
  } catch (error) {
    return await throwFriendlyAttendanceWriteError(error, path, 'menyetujui & mengajukan', params.groupUnit, {
      op,
      actorRole: params.actor.role,
    });
  }
}

export async function verifyMonthlyAttendanceByAdmin(params: {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  decision: 'ADMIN_VERIFIED' | 'ADMIN_REJECTED';
  adminNotes?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<MonthlyAttendanceDoc> {
  const id = getAttendanceDocId(params.yearMonth, params.groupUnit);
  const ref = doc(db, COLLECTION, id);
  const path = `${COLLECTION}/${id}`;
  const nowIso = new Date().toISOString();
  const safeNote = sanitizeText(params.adminNotes || '', 1000);

  const payload = {
    approvalStatus: params.decision as AttendanceApprovalStatus,
    adminVerifiedBy: params.actor.uid,
    adminVerifiedByName: sanitizeText(params.actor.name, 120) || 'Administrator',
    adminVerifiedAt: nowIso,
    adminNotes: safeNote,
    updatedBy: params.actor.uid,
    updatedByName: sanitizeText(params.actor.name, 120) || 'Administrator',
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      throw new Error('Dokumen absensi belum ditemukan. Minta Penanggung Jawab menyimpan dan mengajukan terlebih dahulu.');
    }
    await updateDoc(ref, payload);

    try {
      await recordActivityLog({
        userId: params.actor.uid,
        userName: params.actor.name,
        userRole: params.actor.role,
        action:
          params.decision === 'ADMIN_VERIFIED'
            ? 'ADMIN_VERIFY_ATTENDANCE'
            : 'ADMIN_REJECT_ATTENDANCE',
        module: 'gmgp_docs',
        targetId: id,
        details: `${
          params.decision === 'ADMIN_VERIFIED'
            ? 'Admin memverifikasi & meneruskan ke Supervisor'
            : 'Admin menolak & membuka kembali portal revisi PJ untuk'
        } Absensi Bulanan ${params.groupUnit} siklus ${params.yearMonth}${safeNote ? ` — ${safeNote}` : ''}`,
      });
    } catch (logErr) {
      console.warn('[AttendanceLog] Non-blocking log error:', logErr);
    }

    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as MonthlyAttendanceDoc) };
  } catch (error) {
    return await throwFriendlyAttendanceWriteError(error, path, 'memproses verifikasi Admin', params.groupUnit, {
      op: 'update',
      actorRole: params.actor.role,
    });
  }
}

export async function decideMonthlyAttendanceApproval(params: {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  decision: 'APPROVED' | 'REJECTED';
  approvalNotes?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<MonthlyAttendanceDoc> {
  const id = getAttendanceDocId(params.yearMonth, params.groupUnit);
  const ref = doc(db, COLLECTION, id);
  const path = `${COLLECTION}/${id}`;
  const nowIso = new Date().toISOString();
  const safeNote = sanitizeText(params.approvalNotes || '', 1000);

  const approvalPayload = {
    approvalStatus: params.decision as AttendanceApprovalStatus,
    approvedBy: params.actor.uid,
    approvedByName: sanitizeText(params.actor.name, 120) || 'Supervisor',
    approvedByRole: sanitizeText(params.actor.role, 60) || 'Supervisor',
    approvedAt: nowIso,
    approvalNotes: safeNote,
    updatedBy: params.actor.uid,
    updatedByName: sanitizeText(params.actor.name, 120) || 'Supervisor',
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      throw new Error(
        'Dokumen absensi belum ditemukan. Minta Penanggung Jawab menyimpan dan Admin memverifikasi terlebih dahulu.'
      );
    }
    await updateDoc(ref, approvalPayload);

    try {
      await recordActivityLog({
        userId: params.actor.uid,
        userName: params.actor.name,
        userRole: params.actor.role,
        action: params.decision === 'APPROVED' ? 'ACC_ATTENDANCE' : 'REJECT_ATTENDANCE',
        module: 'gmgp_docs',
        targetId: id,
        details: `${params.decision === 'APPROVED' ? 'Menyetujui (ACC Final)' : 'Mengembalikan untuk revisi'} Absensi Bulanan ${params.groupUnit} siklus ${params.yearMonth}${safeNote ? ` — ${safeNote}` : ''}`,
      });
    } catch (logErr) {
      console.warn('[AttendanceLog] Non-blocking log error:', logErr);
    }

    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as MonthlyAttendanceDoc) };
  } catch (error) {
    return await throwFriendlyAttendanceWriteError(error, path, 'memproses ACC Supervisor', params.groupUnit, {
      op: 'update',
      actorRole: params.actor.role,
    });
  }
}

/**
 * Portal Perbaikan (Repair Portal): allows Supervisor or Admin to unlock a
 * locked attendance sheet (PJ_SUBMITTED, ADMIN_VERIFIED, or APPROVED) back to
 * DRAFT so mistakes can be corrected and resubmitted.
 */
export async function reopenMonthlyAttendanceForRevision(params: {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  reason?: string;
  actor: { uid: string; name: string; role: string };
  actorType: 'ADMIN' | 'SUPERVISOR';
}): Promise<MonthlyAttendanceDoc> {
  const id = getAttendanceDocId(params.yearMonth, params.groupUnit);
  const ref = doc(db, COLLECTION, id);
  const path = `${COLLECTION}/${id}`;
  const nowIso = new Date().toISOString();
  const safeReason = sanitizeText(
    params.reason || 'Portal perbaikan dibuka untuk koreksi absensi',
    950
  );

  const payload =
    params.actorType === 'ADMIN'
      ? {
          approvalStatus: 'DRAFT' as AttendanceApprovalStatus,
          adminVerifiedBy: params.actor.uid,
          adminVerifiedByName: sanitizeText(params.actor.name, 120) || 'Administrator',
          adminVerifiedAt: nowIso,
          adminNotes: `[PORTAL PERBAIKAN] ${safeReason}`,
          updatedBy: params.actor.uid,
          updatedByName: sanitizeText(params.actor.name, 120) || 'Administrator',
          updatedAt: serverTimestamp(),
        }
      : {
          approvalStatus: 'DRAFT' as AttendanceApprovalStatus,
          approvedBy: params.actor.uid,
          approvedByName: sanitizeText(params.actor.name, 120) || 'Supervisor',
          approvedByRole: sanitizeText(params.actor.role, 60) || 'Supervisor',
          approvedAt: nowIso,
          approvalNotes: `[PORTAL PERBAIKAN] ${safeReason}`,
          updatedBy: params.actor.uid,
          updatedByName: sanitizeText(params.actor.name, 120) || 'Supervisor',
          updatedAt: serverTimestamp(),
        };

  let existingStatus = '';
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      throw new Error('Dokumen absensi belum ditemukan.');
    }
    existingStatus = String(existing.data()?.approvalStatus || 'DRAFT');
    await updateDoc(ref, payload);

    try {
      await recordActivityLog({
        userId: params.actor.uid,
        userName: params.actor.name,
        userRole: params.actor.role,
        action: 'REOPEN_ATTENDANCE',
        module: 'gmgp_docs',
        targetId: id,
        details: `${params.actorType === 'ADMIN' ? 'Admin' : 'Supervisor'} membuka Portal Perbaikan Absensi ${params.groupUnit} siklus ${params.yearMonth} — ${safeReason}`,
      });
    } catch (logErr) {
      console.warn('[AttendanceLog] Non-blocking log error:', logErr);
    }

    const refreshed = await getDoc(ref);
    return { id: refreshed.id, ...(refreshed.data() as MonthlyAttendanceDoc) };
  } catch (error) {
    return await throwFriendlyAttendanceWriteError(error, path, 'membuka Portal Perbaikan', params.groupUnit, {
      op: 'update',
      actorRole: params.actor.role,
      actorType: params.actorType,
      sheetStatus: existingStatus || undefined,
    });
  }
}
