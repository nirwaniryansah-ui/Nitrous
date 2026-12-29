import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { prepareEvidenceImageDataUrl, recordActivityLog } from './dbService';
import { uploadGmgpDocumentFile } from './gmgpDocService';
import {
  ORG_ID,
  generateDocId,
  sanitizeText,
  type AttendanceGroupUnit,
  type TrainingMaterial,
  type TrainingMaterialType,
  type TrainingReport,
} from '../types/qmgp';

const MATERIALS_COL = 'training_materials';
const REPORTS_COL = 'training_reports';

export function detectTrainingMaterialType(fileName?: string, mimeType?: string): TrainingMaterialType {
  const ext = ((fileName || '').split('.').pop() || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v', 'ogg', 'avi'].includes(ext)) {
    return 'VIDEO';
  }
  if (['doc', 'docx'].includes(ext) || mime.includes('wordprocessingml') || mime === 'application/msword') {
    return 'WORD';
  }
  if (['xls', 'xlsx', 'csv'].includes(ext) || mime.includes('spreadsheetml') || mime === 'application/vnd.ms-excel') {
    return 'EXCEL';
  }
  if (['ppt', 'pptx'].includes(ext) || mime.includes('presentationml') || mime === 'application/vnd.ms-powerpoint') {
    return 'PPT';
  }
  if (ext === 'pdf' || mime === 'application/pdf') {
    return 'PDF';
  }
  return 'OTHER';
}

function getReportDocId(materialId: string, groupUnit: AttendanceGroupUnit): string {
  return `${materialId}_${groupUnit.replace(/\s+/g, '_')}`;
}

export async function listTrainingMaterials(): Promise<TrainingMaterial[]> {
  try {
    const q = query(
      collection(db, MATERIALS_COL),
      where('organizationId', '==', ORG_ID),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as TrainingMaterial) }));
  } catch (error: any) {
    const msg = String(error?.message || '').toLowerCase();
    const code = String(error?.code || '').toLowerCase();
    if (code === 'failed-precondition' || msg.includes('requires an index')) {
      try {
        const snap = await getDocs(
          query(collection(db, MATERIALS_COL), where('organizationId', '==', ORG_ID))
        );
        return snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as TrainingMaterial) }))
          .sort((a, b) => (b.targetDate || '').localeCompare(a.targetDate || ''));
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, MATERIALS_COL);
      }
    }
    handleFirestoreError(error, OperationType.LIST, MATERIALS_COL);
    return [];
  }
}

export async function listTrainingReports(): Promise<TrainingReport[]> {
  try {
    const snap = await getDocs(
      query(collection(db, REPORTS_COL), where('organizationId', '==', ORG_ID))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as TrainingReport) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, REPORTS_COL);
    return [];
  }
}

export async function createTrainingMaterial(params: {
  title: string;
  description: string;
  materialType: TrainingMaterialType;
  targetGroups: AttendanceGroupUnit[];
  targetDate: string;
  file?: File | null;
  externalUrl?: string;
  onProgress?: (pct: number) => void;
  actor: { uid: string; name: string; role: string };
}): Promise<TrainingMaterial> {
  const id = generateDocId('trn');
  const path = `${MATERIALS_COL}/${id}`;

  let fileName = '';
  let fileUrl = '';
  let storagePath = '';
  let fileSize = 0;
  let mimeType = '';
  let storageProvider: TrainingMaterial['storageProvider'] = 'external-link';

  if (params.file) {
    const uploaded = await uploadGmgpDocumentFile(params.file, id, params.onProgress);
    fileName = uploaded.fileName;
    fileUrl = uploaded.fileUrl;
    storagePath = uploaded.storagePath || '';
    fileSize = uploaded.fileSize;
    mimeType = uploaded.mimeType;
    storageProvider = uploaded.storageProvider;
  } else if (params.externalUrl && params.externalUrl.trim()) {
    const cleaned = params.externalUrl.trim();
    if (!/^https?:\/\//i.test(cleaned)) {
      throw new Error('Tautan materi harus diawali dengan https:// atau http://');
    }
    fileUrl = cleaned;
    fileName = cleaned;
    mimeType = params.materialType === 'VIDEO' ? 'video/link' : 'text/uri-list';
    storageProvider = 'external-link';
  } else {
    throw new Error('Pilih file materi (Word/Excel/PPT/Video/PDF) atau masukkan tautan video.');
  }

  const cleanGroups = Array.from(new Set(params.targetGroups)).slice(0, 4);
  if (cleanGroups.length === 0) {
    throw new Error('Pilih minimal 1 grup target pelatihan.');
  }

  const payload = {
    organizationId: ORG_ID,
    title: sanitizeText(params.title, 200),
    description: sanitizeText(params.description, 2000) || '-',
    materialType: params.materialType,
    targetGroups: cleanGroups,
    targetDate: sanitizeText(params.targetDate, 40) || new Date().toISOString().slice(0, 10),
    ...(fileName ? { fileName: sanitizeText(fileName, 220) } : {}),
    fileUrl,
    ...(storagePath ? { storagePath: sanitizeText(storagePath, 400) } : {}),
    ...(fileSize ? { fileSize } : {}),
    ...(mimeType ? { mimeType: sanitizeText(mimeType, 150) } : {}),
    storageProvider,
    createdBy: params.actor.uid,
    createdByName: sanitizeText(params.actor.name, 120) || 'Admin',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, MATERIALS_COL, id), payload);
    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: 'UPLOAD_TRAINING',
      module: 'gmgp_docs',
      targetId: id,
      details: `Mengunggah materi pelatihan (${params.materialType}): ${payload.title}`,
    });
    const saved = await getDoc(doc(db, MATERIALS_COL, id));
    return { id: saved.id, ...(saved.data() as TrainingMaterial) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function deleteTrainingMaterial(
  material: TrainingMaterial,
  actor: { uid: string; name: string; role: string }
): Promise<void> {
  if (!material.id) return;
  const path = `${MATERIALS_COL}/${material.id}`;
  try {
    if (material.storagePath && material.storageProvider === 'firebase-storage') {
      try {
        await deleteObject(ref(storage, material.storagePath));
      } catch {
        // ignore missing storage object
      }
    }
    await deleteDoc(doc(db, MATERIALS_COL, material.id));
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'DELETE_TRAINING',
      module: 'gmgp_docs',
      targetId: material.id,
      details: `Menghapus materi pelatihan: ${material.title}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function submitTrainingReport(params: {
  material: TrainingMaterial;
  groupUnit: AttendanceGroupUnit;
  trainingDate: string;
  participantCount: number;
  trainerName: string;
  notes?: string;
  photoFile?: File | null;
  preCompressedPhotoUrl?: string;
  photoFileName?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<TrainingReport> {
  if (!params.material.id) throw new Error('ID materi pelatihan tidak valid.');

  let photoUrl = params.preCompressedPhotoUrl || '';
  let photoFileName = params.photoFileName || '';
  if (!photoUrl && params.photoFile) {
    photoUrl = await prepareEvidenceImageDataUrl(params.photoFile);
    photoFileName = params.photoFile.name;
  }
  if (!photoUrl || photoUrl.length < 10) {
    throw new Error('Foto bukti pelatihan wajib dilampirkan.');
  }
  if (photoUrl.length > 450000) {
    throw new Error('Ukuran foto terlalu besar setelah kompresi. Gunakan foto lain.');
  }

  const id = getReportDocId(params.material.id, params.groupUnit);
  const refDoc = doc(db, REPORTS_COL, id);
  const path = `${REPORTS_COL}/${id}`;

  const basePayload = {
    organizationId: ORG_ID,
    materialId: params.material.id,
    materialTitle: sanitizeText(params.material.title, 200),
    groupUnit: params.groupUnit,
    trainingDate: sanitizeText(params.trainingDate, 40) || new Date().toISOString().slice(0, 10),
    participantCount: Math.max(0, Math.min(500, Math.round(Number(params.participantCount) || 0))),
    trainerName: sanitizeText(params.trainerName || params.actor.name, 120),
    notes: sanitizeText(params.notes || '', 1000),
    photoUrl,
    photoFileName: sanitizeText(photoFileName || 'foto_pelatihan.jpg', 200),
    status: 'SUBMITTED' as const,
    submittedBy: params.actor.uid,
    submittedByName: sanitizeText(params.actor.name, 120) || 'PJ',
    submittedByRole: sanitizeText(params.actor.role, 60) || 'Penanggung Jawab',
    submittedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(refDoc);
    if (existing.exists()) {
      await updateDoc(refDoc, basePayload);
    } else {
      await setDoc(refDoc, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    }

    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: 'SUBMIT_TRAINING_PHOTO',
      module: 'gmgp_docs',
      targetId: id,
      details: `Mengirim foto pelaksanaan pelatihan ${params.groupUnit} untuk materi: ${params.material.title}`,
    });

    const refreshed = await getDoc(refDoc);
    return { id: refreshed.id, ...(refreshed.data() as TrainingReport) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function verifyTrainingReport(params: {
  report: TrainingReport;
  decision: 'VERIFIED' | 'REJECTED';
  verificationNotes?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<TrainingReport> {
  if (!params.report.id) throw new Error('ID laporan pelatihan tidak valid.');
  const refDoc = doc(db, REPORTS_COL, params.report.id);
  const path = `${REPORTS_COL}/${params.report.id}`;
  const note = sanitizeText(params.verificationNotes || '', 1000);

  try {
    await updateDoc(refDoc, {
      status: params.decision,
      verifiedBy: params.actor.uid,
      verifiedByName: sanitizeText(params.actor.name, 120) || 'Admin',
      verifiedAt: new Date().toISOString(),
      verificationNotes: note,
      updatedAt: serverTimestamp(),
    });

    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: params.decision === 'VERIFIED' ? 'VERIFY_TRAINING' : 'REJECT_TRAINING',
      module: 'gmgp_docs',
      targetId: params.report.id,
      details: `${params.decision === 'VERIFIED' ? 'Memverifikasi selesai' : 'Menolak/minta ulang'} pelatihan ${params.report.groupUnit}: ${params.report.materialTitle}${note ? ` — ${note}` : ''}`,
    });

    const refreshed = await getDoc(refDoc);
    return { id: refreshed.id, ...(refreshed.data() as TrainingReport) };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}
