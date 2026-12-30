import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type QueryConstraint,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  MAX_CHUNKED_FILE_BYTES,
  deleteCloudFileChunks,
  isChunkedCloudUrl,
  uploadFileAsFirestoreChunks,
} from './cloudFileStore';
import { recordActivityLog, recordApproval } from './dbService';
import {
  GMGP_DIVISION_CODE,
  ORG_ID,
  generateDocId,
  resolveDefaultGmgpDocRole,
  sanitizeText,
  type GmgpDocAccessEntry,
  type GmgpDocAccessRole,
  type GmgpDocCategory,
  type GmgpDocLog,
  type GmgpDocLogAction,
  type GmgpDocNotification,
  type GmgpDocNotificationEvent,
  type GmgpDocRevision,
  type GmgpDocStatus,
  type GmgpDocument,
  type UserRole,
} from '../types/qmgp';

const MAX_STORAGE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB cloud storage limit
const MAX_INLINE_FALLBACK_BYTES = 320 * 1024; // ~320 KB direct inline base64 fallback
let storageUnavailableInSession = false;

function extractTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds: unknown }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export interface GmgpDocActor {
  uid: string;
  name: string;
  systemRole: UserRole;
  docRole: GmgpDocAccessRole;
}

export interface UploadedCloudFile {
  fileName: string;
  fileUrl: string;
  storagePath?: string;
  fileSize: number;
  mimeType: string;
  storageProvider: 'firebase-storage' | 'inline-cloud' | 'firestore-chunks' | 'external-link';
}

export function isUncNetworkPath(url?: string): boolean {
  const s = (url || '').trim();
  return s.startsWith('\\\\') || /^file:\/\//i.test(s);
}

export function buildExternalLinkAttachment(
  rawUrl: string,
  customLabel?: string
): UploadedCloudFile {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    throw new Error(
      'Masukkan tautan dokumen (contoh: https://drive.google.com/... atau path jaringan lokal \\\\10.3.5.53\\...).'
    );
  }

  // Allow local SMB/UNC network folder paths (e.g. \\10.3.5.53\钢坯检验科\PELATIHAN)
  // Browsers block opening SMB paths directly, so UI provides 1-click Copy Path for LAN Explorer.
  if (isUncNetworkPath(trimmed)) {
    const cleanCustom = sanitizeText(customLabel || '', 180);
    const tail = trimmed.split(/[\\/]/).filter(Boolean).pop() || '';
    const inferredLabel =
      cleanCustom ||
      (tail ? `Path Lokal LAN: ${decodeURIComponent(tail).slice(0, 120)}` : 'Path Folder Jaringan Lokal (LAN)');
    return {
      fileName: inferredLabel,
      fileUrl: trimmed.slice(0, 600),
      fileSize: 0,
      mimeType: 'text/plain',
      storageProvider: 'external-link',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'Format tautan tidak valid. Gunakan https://..., http://..., atau path jaringan lokal \\\\IP\\Folder\\...'
    );
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Hanya tautan https://, http://, atau path jaringan lokal (\\\\...) yang diizinkan.');
  }

  const host = parsed.hostname.replace(/^www\./i, '');
  let inferredLabel = sanitizeText(customLabel || '', 180);
  if (!inferredLabel) {
    if (host.includes('drive.google.com') || host.includes('docs.google.com')) {
      inferredLabel = 'Tautan Google Drive / Docs';
    } else if (host.includes('youtube.com') || host.includes('youtu.be')) {
      inferredLabel = 'Tautan Video YouTube';
    } else if (host.includes('onedrive') || host.includes('sharepoint')) {
      inferredLabel = 'Tautan OneDrive / SharePoint';
    } else if (host.includes('dropbox.com')) {
      inferredLabel = 'Tautan Dropbox';
    } else {
      const lastSeg = parsed.pathname.split('/').filter(Boolean).pop();
      inferredLabel = lastSeg && lastSeg.includes('.') ? decodeURIComponent(lastSeg).slice(0, 120) : `Tautan Eksternal (${host})`;
    }
  }

  const lowerPath = parsed.pathname.toLowerCase();
  let mimeType = 'text/uri-list';
  if (lowerPath.endsWith('.pdf')) mimeType = 'application/pdf';
  else if (/\.(mp4|webm|mov|m4v)$/.test(lowerPath)) mimeType = 'video/mp4';
  else if (/\.(png|jpg|jpeg|webp|gif)$/.test(lowerPath)) mimeType = 'image/jpeg';
  else if (lowerPath.endsWith('.docx'))
    mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  else if (lowerPath.endsWith('.xlsx'))
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  else if (lowerPath.endsWith('.pptx'))
    mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

  return {
    fileName: inferredLabel,
    fileUrl: parsed.toString(),
    fileSize: 0,
    mimeType,
    storageProvider: 'external-link',
  };
}

// --- Cloud Storage Upload & Delete ---
export async function uploadGmgpDocumentFile(
  file: File,
  documentId: string,
  onProgress?: (pct: number) => void
): Promise<UploadedCloudFile> {
  if (file.size > MAX_STORAGE_FILE_BYTES) {
    throw new Error(
      `Ukuran file ${(file.size / (1024 * 1024)).toFixed(1)} MB melebihi batas maksimal 25 MB.`
    );
  }

  const cleanFileName = (sanitizeText(file.name, 200) || 'dokumen_gmgp').replace(
    /[^\w.\-() ]+/g,
    '_'
  );

  const fallbackToFirestore = async (): Promise<UploadedCloudFile> => {
    if (file.size <= MAX_INLINE_FALLBACK_BYTES) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca berkas dokumen.'));
        reader.readAsDataURL(file);
      });
      if (dataUrl.length <= 480000) {
        onProgress?.(100);
        return {
          fileName: cleanFileName,
          fileUrl: dataUrl,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          storageProvider: 'inline-cloud',
        };
      }
    }

    if (file.size <= MAX_CHUNKED_FILE_BYTES) {
      const chunked = await uploadFileAsFirestoreChunks(file, documentId, onProgress);
      return {
        fileName: chunked.fileName,
        fileUrl: chunked.fileUrl,
        storagePath: chunked.storagePath,
        fileSize: chunked.fileSize,
        mimeType: chunked.mimeType,
        storageProvider: 'firestore-chunks',
      };
    }

    throw new Error(
      `Ukuran file ${(file.size / (1024 * 1024)).toFixed(1)} MB melebihi batas unggah langsung 8 MB. Untuk file besar, unggah ke Google Drive / YouTube lalu tempel tautannya.`
    );
  };

  // Skip repeated doomed Storage attempts once detected as inactive in this session
  if (storageUnavailableInSession) {
    return fallbackToFirestore();
  }

  const safeStorageFileName = `${Date.now()}_${cleanFileName.replace(/\s+/g, '_')}`;
  const storagePath = `gmgp_documents/${documentId}/${safeStorageFileName}`;
  const storageRef = ref(storage, storagePath);

  try {
    const downloadUrl = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, {
        contentType: file.type || 'application/octet-stream',
      });

      const timer = setTimeout(() => {
        try {
          task.cancel();
        } catch {
          // ignore
        }
        reject(new Error('STORAGE_TIMEOUT'));
      }, 10000);

      task.on(
        'state_changed',
        (snap) => {
          if (onProgress && snap.totalBytes > 0) {
            onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        },
        async () => {
          clearTimeout(timer);
          try {
            const url = await getDownloadURL(task.snapshot.ref);
            onProgress?.(100);
            resolve(url);
          } catch (urlErr) {
            reject(urlErr);
          }
        }
      );
    });

    return {
      fileName: cleanFileName,
      fileUrl: downloadUrl,
      storagePath,
      fileSize: file.size,
      mimeType: file.type || 'application/octet-stream',
      storageProvider: 'firebase-storage',
    };
  } catch (err: any) {
    const errCode = String(err?.code || '');
    const errMsg = String(err?.message || '');

    const shouldFallbackToFirestore =
      errMsg === 'STORAGE_TIMEOUT' ||
      errCode === 'storage/unknown' ||
      errCode === 'storage/bucket-not-found' ||
      errCode === 'storage/retry-limit-exceeded' ||
      errCode === 'storage/unauthorized' ||
      errCode === 'storage/unauthenticated';

    if (shouldFallbackToFirestore) {
      storageUnavailableInSession = true;
      return fallbackToFirestore();
    }

    throw new Error(errMsg || 'Gagal mengunggah berkas ke penyimpanan cloud.');
  }
}

export async function deleteGmgpStorageFile(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore if already removed or unavailable
  }
}

// --- Access Control (gmgp_doc_access) ---
export async function getUserGmgpDocAccess(
  uid: string,
  systemRole: UserRole
): Promise<GmgpDocAccessEntry | null> {
  try {
    const snap = await getDoc(doc(db, 'gmgp_doc_access', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as GmgpDocAccessEntry) };
  } catch {
    return {
      uid,
      organizationId: ORG_ID,
      division: GMGP_DIVISION_CODE,
      displayName: '',
      docRole: resolveDefaultGmgpDocRole(systemRole),
      canDownload: true,
      updatedBy: uid,
      updatedByName: 'System',
    };
  }
}

export async function listGmgpDocAccessEntries(): Promise<GmgpDocAccessEntry[]> {
  try {
    const q = query(
      collection(db, 'gmgp_doc_access'),
      where('organizationId', '==', ORG_ID),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as GmgpDocAccessEntry) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'gmgp_doc_access');
  }
}

export async function saveGmgpDocAccess(
  params: {
    targetUid: string;
    targetDisplayName: string;
    docRole: GmgpDocAccessRole;
    canDownload: boolean;
    allowedCategories?: GmgpDocCategory[];
  },
  actor: GmgpDocActor
): Promise<void> {
  const path = `gmgp_doc_access/${params.targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      organizationId: ORG_ID,
      division: GMGP_DIVISION_CODE,
      uid: params.targetUid,
      displayName: sanitizeText(params.targetDisplayName, 120) || 'Personel GM-GP',
      docRole: params.docRole,
      canDownload: Boolean(params.canDownload),
      updatedBy: actor.uid,
      updatedByName: sanitizeText(actor.name, 120),
      updatedAt: serverTimestamp(),
    };
    if (params.allowedCategories && params.allowedCategories.length > 0) {
      payload.allowedCategories = params.allowedCategories.slice(0, 10);
    }

    await setDoc(doc(db, 'gmgp_doc_access', params.targetUid), payload);
    await recordGmgpDocLog({
      actionType: 'ACCESS_CHANGE',
      details: `Ubah hak akses ${params.targetDisplayName} -> ${params.docRole} (Unduh: ${
        params.canDownload ? 'Ya' : 'Tidak'
      })`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Activity Logs (gmgp_doc_logs) ---
export async function recordGmgpDocLog(params: {
  actionType: GmgpDocLogAction;
  documentId?: string;
  documentCode?: string;
  documentTitle?: string;
  category?: string;
  details: string;
  actor: GmgpDocActor;
}): Promise<void> {
  const id = generateDocId('gdlog');
  try {
    await setDoc(doc(db, 'gmgp_doc_logs', id), {
      organizationId: ORG_ID,
      division: GMGP_DIVISION_CODE,
      actionType: params.actionType,
      ...(params.documentId ? { documentId: sanitizeText(params.documentId, 128) } : {}),
      ...(params.documentCode ? { documentCode: sanitizeText(params.documentCode, 60) } : {}),
      ...(params.documentTitle ? { documentTitle: sanitizeText(params.documentTitle, 200) } : {}),
      ...(params.category ? { category: sanitizeText(params.category, 60) } : {}),
      details: sanitizeText(params.details, 1000) || params.actionType,
      userId: params.actor.uid,
      userName: sanitizeText(params.actor.name, 120) || 'Personel GM-GP',
      userDocRole: sanitizeText(params.actor.docRole, 60),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `gmgp_doc_logs/${id}`);
  }
}

export async function listGmgpDocLogs(maxDocs = 150): Promise<GmgpDocLog[]> {
  try {
    const q = query(
      collection(db, 'gmgp_doc_logs'),
      where('organizationId', '==', ORG_ID),
      where('division', '==', GMGP_DIVISION_CODE),
      orderBy('createdAt', 'desc'),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as GmgpDocLog) }));
  } catch (error: any) {
    const code = String(error?.code || '').toLowerCase();
    const msg = String(error?.message || '').toLowerCase();
    if (code === 'failed-precondition' || msg.includes('requires an index')) {
      const fbQ = query(
        collection(db, 'gmgp_doc_logs'),
        where('organizationId', '==', ORG_ID),
        where('division', '==', GMGP_DIVISION_CODE),
        limit(maxDocs)
      );
      const snap = await getDocs(fbQ);
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as GmgpDocLog) }))
        .sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
    }
    handleFirestoreError(error, OperationType.LIST, 'gmgp_doc_logs');
  }
}

// --- Notifications (gmgp_doc_notifications) ---
export async function createGmgpNotification(params: {
  eventType: GmgpDocNotificationEvent;
  title: string;
  message: string;
  documentId: string;
  documentCode: string;
  targetRoles: GmgpDocAccessRole[];
  actor: GmgpDocActor;
}): Promise<void> {
  const id = generateDocId('gdntf');
  try {
    await setDoc(doc(db, 'gmgp_doc_notifications', id), {
      organizationId: ORG_ID,
      division: GMGP_DIVISION_CODE,
      eventType: params.eventType,
      title: sanitizeText(params.title, 160),
      message: sanitizeText(params.message, 500),
      documentId: sanitizeText(params.documentId, 128),
      documentCode: sanitizeText(params.documentCode, 60),
      targetRoles: params.targetRoles.slice(0, 4),
      actorId: params.actor.uid,
      actorName: sanitizeText(params.actor.name, 120),
      readBy: [params.actor.uid],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification create warning:', err);
  }
}

export async function listGmgpNotifications(maxDocs = 80): Promise<GmgpDocNotification[]> {
  try {
    const q = query(
      collection(db, 'gmgp_doc_notifications'),
      where('organizationId', '==', ORG_ID),
      where('division', '==', GMGP_DIVISION_CODE),
      orderBy('createdAt', 'desc'),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as GmgpDocNotification) }));
  } catch (error: any) {
    const code = String(error?.code || '').toLowerCase();
    const msg = String(error?.message || '').toLowerCase();
    if (code === 'failed-precondition' || msg.includes('requires an index')) {
      const fbQ = query(
        collection(db, 'gmgp_doc_notifications'),
        where('organizationId', '==', ORG_ID),
        where('division', '==', GMGP_DIVISION_CODE),
        limit(maxDocs)
      );
      const snap = await getDocs(fbQ);
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as GmgpDocNotification) }))
        .sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
    }
    handleFirestoreError(error, OperationType.LIST, 'gmgp_doc_notifications');
  }
}

export function subscribeGmgpNotifications(
  onUpdate: (items: GmgpDocNotification[]) => void
): () => void {
  const q = query(
    collection(db, 'gmgp_doc_notifications'),
    where('organizationId', '==', ORG_ID),
    where('division', '==', GMGP_DIVISION_CODE),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as GmgpDocNotification) }))
        .sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onUpdate(items);
    },
    (err) => {
      console.warn('GM-GP notification listener warning:', err);
    }
  );
}

export async function markGmgpNotificationRead(
  notifId: string,
  uid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'gmgp_doc_notifications', notifId), {
      readBy: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Mark notification read warning:', err);
  }
}

// --- Documents CRUD & Workflow ---
export async function listGmgpDocuments(
  docRole: GmgpDocAccessRole,
  maxDocs = 250
): Promise<GmgpDocument[]> {
  const buildConstraints = (withOrder: boolean, publishedOnly: boolean): QueryConstraint[] => {
    const parts: QueryConstraint[] = [
      where('organizationId', '==', ORG_ID),
      where('division', '==', GMGP_DIVISION_CODE),
    ];
    if (publishedOnly) {
      parts.push(where('status', '==', 'Published'));
    }
    if (withOrder) {
      parts.push(orderBy('createdAt', 'desc'));
    }
    parts.push(limit(maxDocs));
    return parts;
  };

  const runQuery = async (publishedOnly: boolean): Promise<GmgpDocument[]> => {
    try {
      const snap = await getDocs(
        query(collection(db, 'gmgp_documents'), ...buildConstraints(true, publishedOnly))
      );
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as GmgpDocument) }));
    } catch (error: any) {
      const code = String(error?.code || '').toLowerCase();
      const msg = String(error?.message || '').toLowerCase();
      if (code === 'failed-precondition' || msg.includes('requires an index')) {
        const snap = await getDocs(
          query(collection(db, 'gmgp_documents'), ...buildConstraints(false, publishedOnly))
        );
        return snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as GmgpDocument) }))
          .sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      }
      throw error;
    }
  };

  const isViewerOnly = docRole === 'Viewer';
  try {
    return await runQuery(isViewerOnly);
  } catch (error: any) {
    const code = String(error?.code || '').toLowerCase();
    // If client role state briefly lags behind Firestore role rules, safely fall back to Published documents
    if (!isViewerOnly && code === 'permission-denied') {
      try {
        return await runQuery(true);
      } catch (fbErr) {
        handleFirestoreError(fbErr, OperationType.LIST, 'gmgp_documents');
      }
    }
    handleFirestoreError(error, OperationType.LIST, 'gmgp_documents');
  }
}

export async function createGmgpDocument(params: {
  documentId?: string;
  documentCode: string;
  title: string;
  category: GmgpDocCategory;
  subCategory?: string;
  issueDate: string;
  version: string;
  responsiblePerson: string;
  description: string;
  status: GmgpDocStatus;
  file?: UploadedCloudFile | null;
  actor: GmgpDocActor;
}): Promise<string> {
  const id = params.documentId || generateDocId('gmgpdoc');
  const code = sanitizeText(params.documentCode, 60).toUpperCase();
  const title = sanitizeText(params.title, 200);
  const responsiblePerson = sanitizeText(params.responsiblePerson, 120);
  const description = sanitizeText(params.description, 2000);
  const version = sanitizeText(params.version, 20) || 'v1.0';

  if (code.length < 3) throw new Error('Kode dokumen minimal 3 karakter.');
  if (title.length < 3) throw new Error('Nama dokumen minimal 3 karakter.');
  if (description.length < 3) throw new Error('Keterangan / deskripsi minimal 3 karakter.');

  // Only Admin can immediately create as Approved/Published; others start as Draft or Pending Review
  const safeStatus: GmgpDocStatus =
    params.actor.docRole === 'Administrator'
      ? params.status
      : params.status === 'Pending Review'
      ? 'Pending Review'
      : 'Draft';

  const nowIso = new Date().toISOString();
  const initialRevision: GmgpDocRevision = {
    version,
    date: params.issueDate || nowIso.slice(0, 10),
    updatedBy: sanitizeText(params.actor.name, 120),
    notes: 'Unggah awal dokumen ke GM-GP Document Center',
    ...(params.file?.fileName ? { fileName: params.file.fileName } : {}),
    ...(params.file?.fileUrl &&
    (params.file.storageProvider === 'firebase-storage' ||
      params.file.storageProvider === 'external-link')
      ? { fileUrl: params.file.fileUrl }
      : {}),
    ...(params.file?.storagePath ? { storagePath: params.file.storagePath } : {}),
  };

  const payload: Record<string, unknown> = {
    organizationId: ORG_ID,
    division: GMGP_DIVISION_CODE,
    documentCode: code,
    title,
    category: params.category,
    ...(params.subCategory ? { subCategory: sanitizeText(params.subCategory, 120) } : {}),
    issueDate: params.issueDate || nowIso.slice(0, 10),
    version,
    revisionCount: 0,
    isUnderRevision: false,
    uploaderId: params.actor.uid,
    uploaderName: sanitizeText(params.actor.name, 120),
    responsiblePerson: responsiblePerson || params.actor.name,
    description,
    status: safeStatus,
    storageProvider: params.file?.storageProvider || 'none',
    revisionHistory: [initialRevision],
    createdBy: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.file) {
    payload.fileName = params.file.fileName;
    payload.fileUrl = params.file.fileUrl;
    payload.fileSize = params.file.fileSize;
    payload.mimeType = params.file.mimeType;
    if (params.file.storagePath) payload.storagePath = params.file.storagePath;
  }

  if (safeStatus === 'Approved' || safeStatus === 'Published') {
    payload.approvedBy = params.actor.uid;
    payload.approvedByName = sanitizeText(params.actor.name, 120);
    payload.approvedAt = nowIso;
  }
  if (safeStatus === 'Published') {
    payload.publishedBy = params.actor.uid;
    payload.publishedByName = sanitizeText(params.actor.name, 120);
    payload.publishedAt = nowIso;
  }

  try {
    await setDoc(doc(db, 'gmgp_documents', id), payload);

    await recordGmgpDocLog({
      actionType: 'UPLOAD',
      documentId: id,
      documentCode: code,
      documentTitle: title,
      category: params.category,
      details: `Mengunggah ${code} (${version}) · Status: ${safeStatus}${
        params.file ? ` · File: ${params.file.fileName}` : ''
      }`,
      actor: params.actor,
    });

    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.systemRole,
      action: `Upload GM-GP Doc (${safeStatus})`,
      module: 'GM-GP Document Center',
      targetId: id,
      details: `${code} - ${title}`,
    });

    await createGmgpNotification({
      eventType: safeStatus === 'Pending Review' ? 'PENDING_REVIEW' : 'NEW_DOC',
      title:
        safeStatus === 'Pending Review'
          ? `Dokumen Menunggu Pemeriksaan`
          : `Dokumen Baru: ${code}`,
      message: `${params.actor.name} mengunggah "${title}" pada kategori ${params.category}.`,
      documentId: id,
      documentCode: code,
      targetRoles:
        safeStatus === 'Pending Review'
          ? ['Administrator', 'Approver']
          : ['Administrator', 'Approver', 'Pengelola Dokumen'],
      actor: params.actor,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `gmgp_documents/${id}`);
  }
}

export async function updateGmgpDocumentMetadataOrRevision(params: {
  doc: GmgpDocument;
  isRevision: boolean;
  updates: {
    documentCode: string;
    title: string;
    category: GmgpDocCategory;
    subCategory?: string;
    issueDate: string;
    version: string;
    responsiblePerson: string;
    description: string;
    status: GmgpDocStatus;
    revisionNotes?: string;
  };
  newFile?: UploadedCloudFile | null;
  actor: GmgpDocActor;
}): Promise<void> {
  if (!params.doc.id) throw new Error('ID dokumen tidak valid.');
  const docId = params.doc.id;
  const code = sanitizeText(params.updates.documentCode, 60).toUpperCase();
  const title = sanitizeText(params.updates.title, 200);
  const version = sanitizeText(params.updates.version, 20) || params.doc.version;
  const description = sanitizeText(params.updates.description, 2000);
  const notes =
    sanitizeText(params.updates.revisionNotes, 400) ||
    (params.isRevision ? 'Pembaruan revisi dokumen' : 'Pembaruan metadata dokumen');

  const safeStatus: GmgpDocStatus =
    params.actor.docRole === 'Administrator'
      ? params.updates.status
      : params.updates.status === 'Pending Review'
      ? 'Pending Review'
      : 'Draft';

  const nextRevisionCount = params.isRevision
    ? (params.doc.revisionCount || 0) + 1
    : params.doc.revisionCount || 0;

  const isUnderRevision =
    params.isRevision && ['Draft', 'Pending Review', 'Rejected'].includes(safeStatus);

  const historyItem: GmgpDocRevision = {
    version,
    date: new Date().toISOString().slice(0, 10),
    updatedBy: sanitizeText(params.actor.name, 120),
    notes,
    ...(params.newFile?.fileName
      ? { fileName: params.newFile.fileName }
      : params.doc.fileName
      ? { fileName: params.doc.fileName }
      : {}),
    ...(params.newFile?.fileUrl &&
    (params.newFile.storageProvider === 'firebase-storage' ||
      params.newFile.storageProvider === 'external-link')
      ? { fileUrl: params.newFile.fileUrl }
      : params.doc.fileUrl &&
        (params.doc.storageProvider === 'firebase-storage' ||
          params.doc.storageProvider === 'external-link')
      ? { fileUrl: params.doc.fileUrl }
      : {}),
    ...(params.newFile?.storagePath
      ? { storagePath: params.newFile.storagePath }
      : params.doc.storagePath
      ? { storagePath: params.doc.storagePath }
      : {}),
  };

  const nextHistory = [...(params.doc.revisionHistory || []), historyItem].slice(-28);

  const patch: Record<string, unknown> = {
    documentCode: code,
    title,
    category: params.updates.category,
    ...(params.updates.subCategory !== undefined
      ? { subCategory: sanitizeText(params.updates.subCategory, 120) }
      : {}),
    issueDate: params.updates.issueDate,
    version,
    revisionCount: nextRevisionCount,
    isUnderRevision,
    responsiblePerson: sanitizeText(params.updates.responsiblePerson, 120),
    description,
    status: safeStatus,
    revisionHistory: nextHistory,
    updatedAt: serverTimestamp(),
  };

  if (params.newFile) {
    patch.fileName = params.newFile.fileName;
    patch.fileUrl = params.newFile.fileUrl;
    patch.fileSize = params.newFile.fileSize;
    patch.mimeType = params.newFile.mimeType;
    patch.storageProvider = params.newFile.storageProvider;
    if (params.newFile.storagePath) {
      patch.storagePath = params.newFile.storagePath;
    }
  }

  if (safeStatus === 'Pending Review' && params.doc.rejectionReason) {
    patch.rejectionReason = '';
  }

  try {
    await updateDoc(doc(db, 'gmgp_documents', docId), patch);

    if (
      params.newFile &&
      (params.doc.storageProvider === 'firestore-chunks' || isChunkedCloudUrl(params.doc.fileUrl)) &&
      params.doc.fileUrl !== params.newFile.fileUrl
    ) {
      await deleteCloudFileChunks(params.doc.fileUrl);
    }

    await recordGmgpDocLog({
      actionType: params.isRevision ? 'REVISION' : 'EDIT',
      documentId: docId,
      documentCode: code,
      documentTitle: title,
      category: params.updates.category,
      details: `${params.isRevision ? `Revisi ${version}` : 'Edit informasi'} — ${notes} (Status: ${safeStatus})`,
      actor: params.actor,
    });

    await createGmgpNotification({
      eventType: params.isRevision
        ? 'REVISION'
        : safeStatus === 'Pending Review'
        ? 'PENDING_REVIEW'
        : 'UPDATED',
      title: params.isRevision
        ? `Revisi Dokumen: ${code} (${version})`
        : `Pembaruan Dokumen: ${code}`,
      message: `${params.actor.name}: ${notes}`,
      documentId: docId,
      documentCode: code,
      targetRoles: ['Administrator', 'Approver', 'Pengelola Dokumen'],
      actor: params.actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gmgp_documents/${docId}`);
  }
}

export async function transitionGmgpDocumentStatus(params: {
  doc: GmgpDocument;
  newStatus: GmgpDocStatus;
  notes?: string;
  actor: GmgpDocActor;
}): Promise<void> {
  if (!params.doc.id) throw new Error('ID dokumen tidak valid.');
  const docId = params.doc.id;
  const nowIso = new Date().toISOString();
  const cleanNotes = sanitizeText(params.notes, 1000);

  const patch: Record<string, unknown> = {
    status: params.newStatus,
    updatedAt: serverTimestamp(),
  };

  let logAction: GmgpDocLogAction = 'EDIT';
  let notifEvent: GmgpDocNotificationEvent = 'UPDATED';
  let targetRoles: GmgpDocAccessRole[] = ['Administrator', 'Pengelola Dokumen', 'Approver'];

  if (params.newStatus === 'Pending Review') {
    logAction = 'SUBMIT_REVIEW';
    notifEvent = 'PENDING_REVIEW';
    targetRoles = ['Administrator', 'Approver'];
    patch.rejectionReason = '';
  } else if (params.newStatus === 'Approved') {
    logAction = 'APPROVE';
    notifEvent = 'APPROVED';
    patch.approvedBy = params.actor.uid;
    patch.approvedByName = sanitizeText(params.actor.name, 120);
    patch.approvedAt = nowIso;
    patch.rejectionReason = '';
    patch.isUnderRevision = false;
  } else if (params.newStatus === 'Rejected') {
    logAction = 'REJECT';
    notifEvent = 'REJECTED';
    patch.rejectionReason = cleanNotes || 'Perlu perbaikan sebelum disetujui.';
  } else if (params.newStatus === 'Published') {
    logAction = 'PUBLISH';
    notifEvent = 'PUBLISHED';
    patch.publishedBy = params.actor.uid;
    patch.publishedByName = sanitizeText(params.actor.name, 120);
    patch.publishedAt = nowIso;
    patch.isUnderRevision = false;
    targetRoles = ['Administrator', 'Pengelola Dokumen', 'Approver', 'Viewer'];
  } else if (params.newStatus === 'Archived') {
    logAction = 'ARCHIVE';
    notifEvent = 'ARCHIVED';
    patch.archivedBy = params.actor.uid;
    patch.archivedAt = nowIso;
    patch.isUnderRevision = false;
  } else if (params.newStatus === 'Draft' && params.doc.status === 'Archived') {
    logAction = 'RESTORE';
    notifEvent = 'UPDATED';
  }

  try {
    await updateDoc(doc(db, 'gmgp_documents', docId), patch);

    await recordGmgpDocLog({
      actionType: logAction,
      documentId: docId,
      documentCode: params.doc.documentCode,
      documentTitle: params.doc.title,
      category: params.doc.category,
      details: `${params.doc.status} → ${params.newStatus}${cleanNotes ? ` · Catatan: ${cleanNotes}` : ''}`,
      actor: params.actor,
    });

    await recordApproval({
      entityType: 'DOCUMENT',
      entityId: docId,
      entityNumber: params.doc.documentCode,
      category: params.doc.category,
      action: `GM-GP Doc -> ${params.newStatus}`,
      previousStatus: params.doc.status,
      newStatus: params.newStatus,
      approverId: params.actor.uid,
      approverName: params.actor.name,
      approverRole: params.actor.systemRole,
      notes: cleanNotes,
    });

    await createGmgpNotification({
      eventType: notifEvent,
      title: `Status ${params.newStatus}: ${params.doc.documentCode}`,
      message: `${params.actor.name} mengubah status "${params.doc.title}" menjadi ${params.newStatus}.${
        cleanNotes ? ` (${cleanNotes})` : ''
      }`,
      documentId: docId,
      documentCode: params.doc.documentCode,
      targetRoles,
      actor: params.actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gmgp_documents/${docId}`);
  }
}

export async function deleteGmgpDocument(
  docItem: GmgpDocument,
  reason: string,
  actor: GmgpDocActor
): Promise<void> {
  if (!docItem.id) throw new Error('ID dokumen tidak valid.');
  try {
    await deleteDoc(doc(db, 'gmgp_documents', docItem.id));
    if (docItem.storageProvider === 'firestore-chunks' || isChunkedCloudUrl(docItem.fileUrl)) {
      await deleteCloudFileChunks(docItem.fileUrl);
    } else if (docItem.storagePath) {
      await deleteGmgpStorageFile(docItem.storagePath);
    }
    await recordGmgpDocLog({
      actionType: 'DELETE',
      documentId: docItem.id,
      documentCode: docItem.documentCode,
      documentTitle: docItem.title,
      category: docItem.category,
      details: `Hapus dokumen ${docItem.documentCode} (${docItem.title}) — ${sanitizeText(reason, 400)}`,
      actor,
    });
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.systemRole,
      action: 'Menghapus Dokumen GM-GP',
      module: 'GM-GP Document Center',
      targetId: docItem.id,
      details: `${docItem.documentCode} - ${docItem.title} (${reason})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `gmgp_documents/${docItem.id}`);
  }
}
