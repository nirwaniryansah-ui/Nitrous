import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { recordActivityLog } from './dbService';
import {
  ORG_ID,
  generateDocId,
  sanitizeText,
  type ScoreParticipant,
  type ScoreProposalStatus,
  type ScoreRecord,
  type ScoreSection,
  type ScoreSubCategory,
  type ScoreSubmissionType,
} from '../types/qmgp';

interface ActorInfo {
  uid: string;
  name: string;
  role: string;
}

const MAX_SCORE_PHOTO_LENGTH = 210000;

async function compressFile(
  file: File,
  maxWidth: number,
  quality: number
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });
    const scale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak mendukung kompresi gambar.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressScorePhotoToDataUrl(file: File): Promise<string> {
  let result = await compressFile(file, 1080, 0.72);
  if (result.length > MAX_SCORE_PHOTO_LENGTH) {
    result = await compressFile(file, 900, 0.62);
  }
  if (result.length > MAX_SCORE_PHOTO_LENGTH) {
    result = await compressFile(file, 760, 0.52);
  }
  if (result.length > MAX_SCORE_PHOTO_LENGTH) {
    result = await compressFile(file, 640, 0.44);
  }
  if (result.length > 245000) {
    throw new Error(
      'Ukuran foto terlalu besar setelah kompresi. Gunakan foto yang lebih ringan.'
    );
  }
  return result;
}

function sortScoreRecords(items: ScoreRecord[]): ScoreRecord[] {
  return [...items].sort((a, b) => {
    const dateDiff = (b.eventDate || '').localeCompare(a.eventDate || '');
    if (dateDiff !== 0) return dateDiff;
    return (b.id || '').localeCompare(a.id || '');
  });
}

function normalizeParticipants(raw: ScoreParticipant[]): ScoreParticipant[] {
  return raw
    .map((p) => ({
      name: sanitizeText(p.name, 120),
      idCardNumber: sanitizeText(p.idCardNumber, 40),
      ...(p.groupUnit ? { groupUnit: sanitizeText(p.groupUnit, 60) } : {}),
    }))
    .filter((p) => Boolean(p.name) && Boolean(p.idCardNumber))
    .slice(0, 15);
}

function buildParticipantSummary(participants: ScoreParticipant[]): string {
  return sanitizeText(
    participants.map((p) => `${p.name} (${p.idCardNumber})`).join(', '),
    600
  );
}

export async function listScoreRecords(): Promise<ScoreRecord[]> {
  try {
    const q = query(
      collection(db, 'score_records'),
      where('organizationId', '==', ORG_ID),
      limit(100)
    );
    const snap = await getDocs(q);
    return sortScoreRecords(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as ScoreRecord) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'score_records');
  }
}

export function subscribeScoreRecords(
  onData: (items: ScoreRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'score_records'),
    where('organizationId', '==', ORG_ID),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        sortScoreRecords(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as ScoreRecord) }))
        )
      );
    },
    (err) => {
      console.warn('SCORE subscription warning:', err);
    }
  );
}

export interface ScoreRecordInput {
  section: ScoreSection;
  subCategory: ScoreSubCategory;
  title: string;
  submissionType: ScoreSubmissionType;
  teamName?: string;
  groupUnit?: string;
  participants: ScoreParticipant[];
  description?: string;
  beforeDescription?: string;
  afterDescription?: string;
  approvalStatus?: ScoreProposalStatus;
  eventDate: string;
  beforePhotoUrl: string;
  afterPhotoUrl: string;
  awardPhotoUrl?: string;
}

export async function createScoreRecord(
  input: ScoreRecordInput,
  actor: ActorInfo
): Promise<ScoreRecord> {
  const id = generateDocId('score');
  const participants = normalizeParticipants(input.participants);
  if (participants.length === 0) {
    throw new Error('Minimal satu nama dan nomor ID karyawan wajib dipilih.');
  }
  if (!input.beforePhotoUrl || !input.afterPhotoUrl) {
    throw new Error('Foto sebelum dan sesudah pelaksanaan proyek SCORE wajib diunggah.');
  }
  if (input.section === 'PENGHARGAAN' && !input.awardPhotoUrl) {
    throw new Error('Foto dokumentasi penerimaan penghargaan wajib diunggah.');
  }

  const teamName = input.teamName ? sanitizeText(input.teamName, 100) : '';
  const groupUnit = input.groupUnit ? sanitizeText(input.groupUnit, 60) : '';
  const description = input.description ? sanitizeText(input.description, 1000) : '';
  const beforeDescription = input.beforeDescription ? sanitizeText(input.beforeDescription, 1000) : '';
  const afterDescription = input.afterDescription ? sanitizeText(input.afterDescription, 1000) : '';
  const awardPhotoUrl = input.awardPhotoUrl ? input.awardPhotoUrl : '';

  const payload = {
    organizationId: ORG_ID,
    section: input.section,
    subCategory: input.subCategory,
    title: sanitizeText(input.title, 140),
    submissionType: input.submissionType,
    ...(teamName ? { teamName } : {}),
    ...(groupUnit ? { groupUnit } : {}),
    participants,
    participantSummary: buildParticipantSummary(participants),
    ...(description ? { description } : {}),
    ...(beforeDescription ? { beforeDescription } : {}),
    ...(afterDescription ? { afterDescription } : {}),
    ...(input.approvalStatus ? { approvalStatus: input.approvalStatus } : {}),
    eventDate: sanitizeText(input.eventDate, 10),
    beforePhotoUrl: input.beforePhotoUrl,
    afterPhotoUrl: input.afterPhotoUrl,
    ...(awardPhotoUrl ? { awardPhotoUrl } : {}),
    createdBy: actor.uid,
    createdByName: sanitizeText(actor.name, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'score_records', id), payload);
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'CREATE',
      module: 'SCORE',
      targetId: id,
      details: `Menambahkan ${input.section === 'JENIS' ? 'proyek SCORE' : 'penghargaan SCORE'} "${payload.title}"`,
    });
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `score_records/${id}`);
  }
}

export async function updateScoreRecord(
  scoreId: string,
  input: ScoreRecordInput,
  actor: ActorInfo
): Promise<void> {
  const participants = normalizeParticipants(input.participants);
  if (participants.length === 0) {
    throw new Error('Minimal satu nama dan nomor ID karyawan wajib dipilih.');
  }
  if (!input.beforePhotoUrl || !input.afterPhotoUrl) {
    throw new Error('Foto sebelum dan sesudah pelaksanaan proyek SCORE wajib diunggah.');
  }
  if (input.section === 'PENGHARGAAN' && !input.awardPhotoUrl) {
    throw new Error('Foto dokumentasi penerimaan penghargaan wajib diunggah.');
  }

  const updateData: Record<string, unknown> = {
    section: input.section,
    subCategory: input.subCategory,
    title: sanitizeText(input.title, 140),
    submissionType: input.submissionType,
    teamName: input.teamName ? sanitizeText(input.teamName, 100) : '',
    groupUnit: input.groupUnit ? sanitizeText(input.groupUnit, 60) : '',
    participants,
    participantSummary: buildParticipantSummary(participants),
    description: input.description ? sanitizeText(input.description, 1000) : '',
    ...(input.beforeDescription !== undefined
      ? { beforeDescription: sanitizeText(input.beforeDescription, 1000) }
      : {}),
    ...(input.afterDescription !== undefined
      ? { afterDescription: sanitizeText(input.afterDescription, 1000) }
      : {}),
    ...(input.approvalStatus ? { approvalStatus: input.approvalStatus } : {}),
    eventDate: sanitizeText(input.eventDate, 10),
    beforePhotoUrl: input.beforePhotoUrl,
    afterPhotoUrl: input.afterPhotoUrl,
    awardPhotoUrl: input.awardPhotoUrl || '',
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'score_records', scoreId), updateData);
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'UPDATE',
      module: 'SCORE',
      targetId: scoreId,
      details: `Memperbarui data SCORE "${sanitizeText(input.title, 140)}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `score_records/${scoreId}`);
  }
}

export async function deleteScoreRecord(
  scoreId: string,
  title: string,
  actor: ActorInfo
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'score_records', scoreId));
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'DELETE',
      module: 'SCORE',
      targetId: scoreId,
      details: `Menghapus data SCORE "${title}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `score_records/${scoreId}`);
  }
}

export async function verifyScoreProposalBySecretary(params: {
  scoreId: string;
  title: string;
  decision: 'SECRETARY_VERIFIED' | 'SECRETARY_REJECTED';
  notes?: string;
  actor: ActorInfo;
}): Promise<void> {
  const safeNotes = sanitizeText(params.notes || '', 800);
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'score_records', params.scoreId), {
      approvalStatus: params.decision,
      secretaryVerifiedBy: params.actor.uid,
      secretaryVerifiedByName: sanitizeText(params.actor.name, 120),
      secretaryVerifiedAt: nowIso,
      secretaryNotes: safeNotes,
      updatedAt: serverTimestamp(),
    });
    try {
      await recordActivityLog({
        userId: params.actor.uid,
        userName: params.actor.name,
        userRole: params.actor.role,
        action: params.decision === 'SECRETARY_VERIFIED' ? 'VERIFY_SCORE' : 'RETURN_SCORE',
        module: 'SCORE',
        targetId: params.scoreId,
        details: `${
          params.decision === 'SECRETARY_VERIFIED'
            ? 'Sekretaris Divisi memverifikasi proyek SCORE'
            : 'Sekretaris Divisi mengembalikan proyek SCORE untuk revisi'
        } "${params.title}"${safeNotes ? ` — ${safeNotes}` : ''}`,
      });
    } catch (logErr) {
      console.warn('[ScoreLog] Non-blocking log error:', logErr);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `score_records/${params.scoreId}`);
  }
}

export async function decideScoreProposalBySupervisor(params: {
  scoreId: string;
  title: string;
  decision: 'APPROVED' | 'REJECTED';
  notes?: string;
  actor: ActorInfo;
}): Promise<void> {
  const safeNotes = sanitizeText(params.notes || '', 800);
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'score_records', params.scoreId), {
      approvalStatus: params.decision,
      approvedBy: params.actor.uid,
      approvedByName: sanitizeText(params.actor.name, 120),
      approvedByRole: sanitizeText(params.actor.role, 60),
      approvedAt: nowIso,
      approvalNotes: safeNotes,
      updatedAt: serverTimestamp(),
    });
    try {
      await recordActivityLog({
        userId: params.actor.uid,
        userName: params.actor.name,
        userRole: params.actor.role,
        action: params.decision === 'APPROVED' ? 'ACC_SCORE' : 'REJECT_SCORE',
        module: 'SCORE',
        targetId: params.scoreId,
        details: `${
          params.decision === 'APPROVED'
            ? 'Supervisor memberikan ACC Final proyek SCORE'
            : 'Supervisor mengembalikan proyek SCORE untuk revisi'
        } "${params.title}"${safeNotes ? ` — ${safeNotes}` : ''}`,
      });
    } catch (logErr) {
      console.warn('[ScoreLog] Non-blocking log error:', logErr);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `score_records/${params.scoreId}`);
  }
}
