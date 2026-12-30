import {
  collection,
  deleteDoc,
  deleteField,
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
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  getEmployeeAuthDocId,
  mapOrgPositionToLoginRole,
  normalizeEmployeeIdKey,
} from './employeeAuth';
import {
  DAILY_INSPECTION_TARGETS,
  DEFAULT_AUTHORITY_MATRIX,
  DEFAULT_LOCATIONS,
  DIVISION_CODE,
  MAX_ADMIN_STATISTIK,
  MAX_EMPLOYEES_PER_GROUP,
  ORG_ID,
  PENERIMAAN_STOCKPILE_TARGET_PCT,
  extractDefectIdFromDescription,
  formatCodeNumber,
  generateDocId,
  sanitizeText,
  type ActivityLog,
  type ApprovalRecord,
  type AuditRecord,
  type CapaRecord,
  type CustomMadingBulletin,
  type DailyDefectEntry,
  type DefectSeverityLevel,
  type InspectionPhoto,
  type InspectionRecord,
  type NcrRecord,
  type OperationalCondition,
  type OrgMember,
  type OrgSkillLevel,
  type ProductMaster,
  type ProductionLot,
  type QualityDocument,
  type StockpileTarget,
  type SystemSettings,
  type UserPrivateInfo,
  type UserProfile,
  type UserRole,
} from '../types/qmgp';

function extractTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: unknown }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

async function listOrgCollectionOrdered<T extends { id?: string; createdAt?: unknown }>(
  collectionName: string,
  maxDocs = 200
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('organizationId', '==', ORG_ID),
      orderBy('createdAt', 'desc'),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
  } catch (error: any) {
    const msg = String(error?.message || '').toLowerCase();
    const code = String(error?.code || '').toLowerCase();
    if (code === 'failed-precondition' || msg.includes('requires an index')) {
      try {
        const fallbackQ = query(
          collection(db, collectionName),
          where('organizationId', '==', ORG_ID),
          limit(maxDocs)
        );
        const snap = await getDocs(fallbackQ);
        return snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as T) }))
          .sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, collectionName);
      }
    }
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

/**
 * Fetches ALL documents for the organization with NO row-count or date-range cutoff.
 * Falls back cleanly if the composite index is missing.
 */
async function listAllOrgCollectionOrdered<T extends { id?: string; createdAt?: unknown }>(
  collectionName: string,
  direction: 'asc' | 'desc' = 'asc'
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('organizationId', '==', ORG_ID),
      orderBy('createdAt', direction)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
  } catch (error: any) {
    const msg = String(error?.message || '').toLowerCase();
    const code = String(error?.code || '').toLowerCase();
    if (code === 'failed-precondition' || msg.includes('requires an index')) {
      try {
        const fallbackQ = query(
          collection(db, collectionName),
          where('organizationId', '==', ORG_ID)
        );
        const snap = await getDocs(fallbackQ);
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
        return rows.sort((a, b) =>
          direction === 'asc'
            ? extractTimestampMs(a.createdAt) - extractTimestampMs(b.createdAt)
            : extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt)
        );
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, collectionName);
      }
    }
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function recordActivityLog(params: {
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  module: string;
  targetId?: string;
  details?: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== params.userId) {
    return;
  }
  const id = generateDocId('log');
  const path = `activity_logs/${id}`;
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      organizationId: ORG_ID,
      userId: params.userId,
      userName: sanitizeText(params.userName, 120) || 'System',
      userRole: sanitizeText(params.userRole, 60) || 'User',
      action: sanitizeText(params.action, 120),
      module: sanitizeText(params.module, 60),
      ...(params.targetId ? { targetId: sanitizeText(params.targetId, 128) } : {}),
      ...(params.details ? { details: sanitizeText(params.details, 1000) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordApproval(params: {
  entityType: ApprovalRecord['entityType'];
  entityId: string;
  entityNumber: string;
  category?: string;
  action: string;
  previousStatus?: string;
  newStatus: string;
  approverId: string;
  approverName: string;
  approverRole: UserRole;
  notes?: string;
}): Promise<void> {
  const id = generateDocId('apr');
  const path = `approval_records/${id}`;
  try {
    await setDoc(doc(db, 'approval_records', id), {
      organizationId: ORG_ID,
      entityType: params.entityType,
      entityId: sanitizeText(params.entityId, 128),
      entityNumber: sanitizeText(params.entityNumber, 60),
      ...(params.category ? { category: sanitizeText(params.category, 40) } : {}),
      action: sanitizeText(params.action, 80),
      ...(params.previousStatus ? { previousStatus: sanitizeText(params.previousStatus, 60) } : {}),
      newStatus: sanitizeText(params.newStatus, 60),
      approverId: params.approverId,
      approverName: sanitizeText(params.approverName, 120),
      approverRole: params.approverRole,
      ...(params.notes ? { notes: sanitizeText(params.notes, 1000) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Image Compression & Photo Evidence Upload ---
type DecodedDrawable = {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.readAsDataURL(file);
  });
}

async function decodeFileToDrawable(file: File): Promise<DecodedDrawable> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('File yang dipilih bukan gambar. Pilih file JPG, PNG, atau WebP.');
  }

  // 1) createImageBitmap: lowest memory and most reliable on Android Chrome content:// URIs
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width || 1,
        height: bitmap.height || 1,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // fall through to object URL
    }
  }

  // 2) URL.createObjectURL + Image (avoids duplicating huge base64 strings in memory)
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(objectUrl);
      return {
        source: img,
        width: img.naturalWidth || img.width || 1,
        height: img.naturalHeight || img.height || 1,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  } catch {
    // fall through to FileReader
  }

  // 3) Final fallback: FileReader data URL
  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadImageElement(rawDataUrl);
    return {
      source: img,
      width: img.naturalWidth || img.width || 1,
      height: img.naturalHeight || img.height || 1,
      cleanup: () => {},
    };
  } catch {
    throw new Error(
      'Gagal membaca file gambar. Coba pilih ulang foto (JPG/PNG) dari galeri atau unduh ke penyimpanan lokal terlebih dahulu.'
    );
  }
}

function renderDrawableToJpegDataUrl(drawable: DecodedDrawable, maxDim: number, quality: number): string {
  const scale = Math.min(1, maxDim / Math.max(drawable.width, drawable.height));
  const w = Math.max(1, Math.round(drawable.width * scale));
  const h = Math.max(1, Math.round(drawable.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak tersedia');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(drawable.source, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

async function compressImageToDataUrl(file: File, maxDim = 800, quality = 0.65): Promise<string> {
  const drawable = await decodeFileToDrawable(file);
  try {
    return renderDrawableToJpegDataUrl(drawable, maxDim, quality);
  } finally {
    drawable.cleanup();
  }
}

/**
 * Decodes an image file ONCE into memory and produces a compressed JPEG data URL
 * that fits safely inside Firestore inspection_photos.storageUrl (<= 180,000 chars).
 * Call eagerly on file selection so Android Chrome content:// URIs never expire before submit.
 */
export async function prepareEvidenceImageDataUrl(file: File): Promise<string> {
  const drawable = await decodeFileToDrawable(file);
  try {
    const steps: Array<[number, number]> = [
      [720, 0.6],
      [560, 0.52],
      [440, 0.45],
      [320, 0.38],
      [240, 0.32],
    ];
    let result = '';
    for (const [dim, q] of steps) {
      result = renderDrawableToJpegDataUrl(drawable, dim, q);
      if (result.length <= 175000) {
        return result;
      }
    }
    if (result.length > 178000) {
      throw new Error('Ukuran foto bukti terlalu besar setelah kompresi. Gunakan foto dengan ukuran lebih kecil.');
    }
    return result;
  } finally {
    drawable.cleanup();
  }
}

export async function uploadEvidencePhoto(params: {
  file: File;
  preCompressedDataUrl?: string;
  entityType: InspectionPhoto['entityType'];
  entityId: string;
  caption?: string;
  userId: string;
  userName: string;
}): Promise<InspectionPhoto> {
  const photoId = generateDocId('pho');
  const uploadedAt = new Date().toISOString();
  let storageUrl = '';
  let storagePath = '';

  // storage.rules requires email_verified == true; skip doomed Storage upload for internal Employee ID logins
  if (auth.currentUser?.emailVerified) {
    try {
      const pathRef = `qmgp_evidence/${params.entityType.toLowerCase()}/${params.entityId}/${photoId}_${params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const storageRef = ref(storage, pathRef);
      const snap = await Promise.race([
        uploadBytes(storageRef, params.file),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Storage timeout')), 5000)),
      ]);
      storageUrl = await getDownloadURL(snap.ref);
      storagePath = pathRef;
    } catch {
      // Fallback to eagerly compressed JPEG thumbnail (never re-read stale Android content:// handles)
      storageUrl = '';
      storagePath = '';
    }
  }

  if (!storageUrl) {
    if (params.preCompressedDataUrl && params.preCompressedDataUrl.length <= 178000) {
      storageUrl = params.preCompressedDataUrl;
    } else {
      storageUrl = await prepareEvidenceImageDataUrl(params.file);
    }
  }

  const record: Omit<InspectionPhoto, 'createdAt'> = {
    id: photoId,
    organizationId: ORG_ID,
    entityType: params.entityType,
    entityId: params.entityId,
    fileName: sanitizeText(params.file.name, 200) || 'evidence.jpg',
    storageUrl,
    ...(storagePath ? { storagePath } : {}),
    ...(params.caption ? { caption: sanitizeText(params.caption, 300) } : {}),
    uploadedBy: params.userId,
    uploadedByName: sanitizeText(params.userName, 120),
    uploadedAt,
  };

  try {
    const { id: _id, ...payload } = record;
    await setDoc(doc(db, 'inspection_photos', photoId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `inspection_photos/${photoId}`);
  }
}

export async function listPhotosForEntity(entityId: string): Promise<InspectionPhoto[]> {
  try {
    const q = query(
      collection(db, 'inspection_photos'),
      where('organizationId', '==', ORG_ID),
      where('entityId', '==', entityId),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as InspectionPhoto) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inspection_photos');
  }
}

export async function listAllPhotos(): Promise<InspectionPhoto[]> {
  return listOrgCollectionOrdered<InspectionPhoto>('inspection_photos', 200);
}

export async function listAllInspectionDefectPhotos(): Promise<InspectionPhoto[]> {
  try {
    const q = query(
      collection(db, 'inspection_photos'),
      where('organizationId', '==', ORG_ID),
      where('entityType', '==', 'INSPECTION')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as InspectionPhoto) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inspection_photos');
  }
}

// --- Products Master ---
export async function listProducts(): Promise<ProductMaster[]> {
  try {
    const q = query(
      collection(db, 'products'),
      where('organizationId', '==', ORG_ID),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as ProductMaster) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function saveProduct(
  product: Omit<ProductMaster, 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = product.id || generateDocId('prd');
  const path = `products/${id}`;
  try {
    const { id: _ignore, createdBy: _cb, ...rest } = product;
    const existing = product.id ? await getDoc(doc(db, 'products', id)) : null;
    if (existing?.exists()) {
      await updateDoc(doc(db, 'products', id), {
        ...rest,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'products', id), {
        ...rest,
        organizationId: ORG_ID,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: existing?.exists() ? 'Memperbarui Master Produk' : 'Menambah Master Produk',
      module: 'Settings / Produk',
      targetId: id,
      details: `${product.code} - ${product.name}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Production Lots ---
export async function saveProductionLot(
  lot: Omit<ProductionLot, 'id' | 'createdAt' | 'updatedAt'>,
  actorId: string
): Promise<string> {
  const id = generateDocId('lot');
  try {
    await setDoc(doc(db, 'production_lots', id), {
      ...lot,
      organizationId: ORG_ID,
      createdBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `production_lots/${id}`);
  }
}

// --- Inspections ---
export async function listInspections(): Promise<InspectionRecord[]> {
  return listOrgCollectionOrdered<InspectionRecord>('inspection_records', 200);
}

export async function createInspection(
  data: Omit<InspectionRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  // Check idempotency if clientLocalId is provided (for offline sync)
  if (data.clientLocalId) {
    const dupQ = query(
      collection(db, 'inspection_records'),
      where('organizationId', '==', ORG_ID),
      where('clientLocalId', '==', data.clientLocalId),
      limit(1)
    );
    const dupSnap = await getDocs(dupQ);
    if (!dupSnap.empty) {
      return dupSnap.docs[0].id;
    }
  }

  const id = generateDocId('ins');
  const path = `inspection_records/${id}`;
  try {
    await setDoc(doc(db, 'inspection_records', id), {
      ...data,
      organizationId: ORG_ID,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (data.lotNumber && data.lotNumber !== '-') {
      await saveProductionLot(
        {
          organizationId: ORG_ID,
          lotNumber: data.lotNumber,
          productionNumber: data.productionNumber,
          heatNumber: data.heatNumber,
          ...(data.productId ? { productId: data.productId } : {}),
          productName: data.productName,
          category: data.category,
          quantity: data.quantity,
          ...(data.unit ? { unit: data.unit } : {}),
          location: data.location,
          createdBy: actor.uid,
        },
        actor.uid
      );
    }

    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: `Membuat Inspeksi ${data.category}`,
      module: 'Quality Inspection',
      targetId: id,
      details: `${data.inspectionNumber} | Total: ${data.quantity} ${data.unit || ''} | Status: ${data.evaluationStatus}`,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function evaluateInspection(params: {
  inspectionId: string;
  inspectionNumber: string;
  category: string;
  previousStatus: string;
  newStatus: InspectionRecord['evaluationStatus'];
  notes: string;
  actor: { uid: string; name: string; role: UserRole };
}): Promise<void> {
  const path = `inspection_records/${params.inspectionId}`;
  try {
    await updateDoc(doc(db, 'inspection_records', params.inspectionId), {
      evaluationStatus: params.newStatus,
      evaluationNotes: sanitizeText(params.notes, 1500),
      evaluatedBy: params.actor.uid,
      evaluatedByName: sanitizeText(params.actor.name, 120),
      evaluatedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });

    await recordApproval({
      entityType: 'INSPECTION',
      entityId: params.inspectionId,
      entityNumber: params.inspectionNumber,
      category: params.category,
      action: 'Evaluasi Status Produk',
      previousStatus: params.previousStatus,
      newStatus: params.newStatus,
      approverId: params.actor.uid,
      approverName: params.actor.name,
      approverRole: params.actor.role,
      notes: params.notes,
    });

    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: `Evaluasi Inspeksi -> ${params.newStatus}`,
      module: 'Quality Inspection',
      targetId: params.inspectionId,
      details: `${params.inspectionNumber}: ${params.previousStatus} -> ${params.newStatus}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Operational Conditions ---
export async function listOperationalConditions(): Promise<OperationalCondition[]> {
  return listOrgCollectionOrdered<OperationalCondition>('operational_conditions', 200);
}

export async function createOperationalCondition(
  data: Omit<OperationalCondition, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  if (data.clientLocalId) {
    try {
      const dupQ = query(
        collection(db, 'operational_conditions'),
        where('organizationId', '==', ORG_ID),
        where('clientLocalId', '==', data.clientLocalId),
        limit(1)
      );
      const dupSnap = await getDocs(dupQ);
      if (!dupSnap.empty) {
        return dupSnap.docs[0].id;
      }
    } catch {
      // Proceed with creation if single-field/composite check fails; clientLocalId will still persist
    }
  }

  const id = generateDocId('ops');
  try {
    await setDoc(doc(db, 'operational_conditions', id), {
      ...data,
      organizationId: ORG_ID,
      recordedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'Mencatat Kondisi Operasional',
      module: 'Operational Monitoring',
      targetId: id,
      details: `${data.conditionNumber} | ${data.operationalImpact} (${data.delayMinutes} mnt)`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `operational_conditions/${id}`);
  }
}

// --- NCR ---
export async function listNcrs(): Promise<NcrRecord[]> {
  return listOrgCollectionOrdered<NcrRecord>('ncr_records', 200);
}

export async function createNcr(
  data: Omit<NcrRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = generateDocId('ncr');
  try {
    await setDoc(doc(db, 'ncr_records', id), {
      ...data,
      organizationId: ORG_ID,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: `Membuat Laporan ${data.reportType || 'Pelanggaran'}`,
      module: 'Prestasi & Pelanggaran',
      targetId: id,
      details: `${data.ncrNumber} | ${data.responsiblePerson} | Tingkat: ${data.severity}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ncr_records/${id}`);
  }
}

export async function updateNcrStatus(params: {
  ncrId: string;
  ncrNumber: string;
  previousStatus: string;
  newStatus: NcrRecord['status'];
  verificationNotes?: string;
  rootCause?: string;
  sanctionPhotoIds?: string[];
  actor: { uid: string; name: string; role: UserRole };
}): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      status: params.newStatus,
      updatedAt: serverTimestamp(),
    };
    if (params.rootCause !== undefined) {
      patch.rootCause = sanitizeText(params.rootCause, 2000);
    }
    if (params.verificationNotes !== undefined) {
      patch.verificationNotes = sanitizeText(params.verificationNotes, 1000);
    }
    if (params.sanctionPhotoIds !== undefined) {
      patch.sanctionPhotoIds = params.sanctionPhotoIds.slice(0, 10);
    }
    if (params.newStatus === 'Verified' || params.newStatus === 'Closed') {
      patch.verifiedBy = params.actor.uid;
      patch.verifiedAt = new Date().toISOString();
    }
    await updateDoc(doc(db, 'ncr_records', params.ncrId), patch);
    await recordApproval({
      entityType: 'NCR',
      entityId: params.ncrId,
      entityNumber: params.ncrNumber,
      action: 'Verifikasi Laporan Prestasi/Pelanggaran',
      previousStatus: params.previousStatus,
      newStatus: params.newStatus,
      approverId: params.actor.uid,
      approverName: params.actor.name,
      approverRole: params.actor.role,
      notes: params.verificationNotes,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ncr_records/${params.ncrId}`);
  }
}

// --- CAPA ---
export async function listCapas(): Promise<CapaRecord[]> {
  return listOrgCollectionOrdered<CapaRecord>('capa_records', 200);
}

export async function createCapa(
  data: Omit<CapaRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = generateDocId('cap');
  try {
    await setDoc(doc(db, 'capa_records', id), {
      ...data,
      organizationId: ORG_ID,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'Membuat Evaluasi Tindak Lanjut',
      module: 'Evaluasi Tindak Lanjut',
      targetId: id,
      details: `${data.capaNumber} (Laporan: ${data.ncrNumber})`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `capa_records/${id}`);
  }
}

export async function updateCapa(
  capaId: string,
  capaNumber: string,
  patch: Partial<CapaRecord>,
  actor: { uid: string; name: string; role: UserRole }
): Promise<void> {
  try {
    const { id: _id, createdAt: _c, createdBy: _cb, ...safePatch } = patch;
    const payload: Record<string, unknown> = {
      ...safePatch,
      updatedAt: serverTimestamp(),
    };
    if (patch.status === 'Closed') {
      payload.approvedBy = actor.uid;
      payload.approvedByName = actor.name;
      payload.approvedAt = new Date().toISOString();
    }
    await updateDoc(doc(db, 'capa_records', capaId), payload);
    if (patch.status) {
      await recordApproval({
        entityType: 'CAPA',
        entityId: capaId,
        entityNumber: capaNumber,
        action: `Evaluasi Tindak Lanjut -> ${patch.status}`,
        newStatus: patch.status,
        approverId: actor.uid,
        approverName: actor.name,
        approverRole: actor.role,
        notes: patch.effectivenessResult,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `capa_records/${capaId}`);
  }
}

// --- Audits ---
export async function listAudits(): Promise<AuditRecord[]> {
  return listOrgCollectionOrdered<AuditRecord>('audit_records', 150);
}

export async function createAudit(
  data: Omit<AuditRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = generateDocId('aud');
  try {
    await setDoc(doc(db, 'audit_records', id), {
      ...data,
      organizationId: ORG_ID,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'Menjadwalkan Audit Mutu',
      module: 'Audit Management',
      targetId: id,
      details: `${data.auditNumber} - ${data.title}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audit_records/${id}`);
  }
}

export async function updateAudit(
  auditId: string,
  patch: Partial<AuditRecord>,
  actor: { uid: string; name: string; role: UserRole }
): Promise<void> {
  try {
    const { id: _id, createdAt: _c, createdBy: _cb, ...safePatch } = patch;
    const payload: Record<string, unknown> = {
      ...safePatch,
      updatedAt: serverTimestamp(),
    };
    if (patch.status === 'Closed') {
      payload.closedBy = actor.uid;
      payload.closedAt = new Date().toISOString();
    }
    await updateDoc(doc(db, 'audit_records', auditId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `audit_records/${auditId}`);
  }
}

// --- Documents ---
export async function listDocuments(): Promise<QualityDocument[]> {
  return listOrgCollectionOrdered<QualityDocument>('documents', 150);
}

export async function uploadQualityDocumentFile(file: File): Promise<{ fileUrl: string; fileName: string }> {
  const cleanName = sanitizeText(file.name, 200) || 'dokumen_mutu';
  const docFileId = generateDocId('docfile');
  try {
    const pathRef = `qmgp_documents/${docFileId}_${cleanName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const storageRef = ref(storage, pathRef);
    const snap = await Promise.race([
      uploadBytes(storageRef, file),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Storage timeout')), 5000)),
    ]);
    const fileUrl = await getDownloadURL(snap.ref);
    return { fileUrl, fileName: cleanName };
  } catch {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca file dokumen.'));
      reader.readAsDataURL(file);
    });
    if (dataUrl.length > 440000) {
      throw new Error(
        'Ukuran file melebihi batas penyimpanan langsung (~320 KB). Kompres file PDF/Dokumen terlebih dahulu atau gunakan file lebih kecil.'
      );
    }
    return { fileUrl: dataUrl, fileName: cleanName };
  }
}

export async function createDocument(
  data: Omit<QualityDocument, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string; role: UserRole }
): Promise<string> {
  const id = generateDocId('doc');
  try {
    await setDoc(doc(db, 'documents', id), {
      ...data,
      organizationId: ORG_ID,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: `Mengunggah Dokumen (${data.approvalStatus})`,
      module: 'Document Management',
      targetId: id,
      details: `${data.documentNumber} ${data.revisionNumber} - ${data.title}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `documents/${id}`);
  }
}

export async function updateDocument(
  docId: string,
  docNumber: string,
  patch: Partial<QualityDocument>,
  actor: { uid: string; name: string; role: UserRole }
): Promise<void> {
  try {
    const { id: _id, createdAt: _c, createdBy: _cb, ...safePatch } = patch;
    const payload: Record<string, unknown> = {
      ...safePatch,
      updatedAt: serverTimestamp(),
    };
    if (patch.approvalStatus === 'Approved') {
      payload.approvedBy = actor.uid;
      payload.approvedAt = new Date().toISOString();
    }
    await updateDoc(doc(db, 'documents', docId), payload);
    if (patch.approvalStatus) {
      await recordApproval({
        entityType: 'DOCUMENT',
        entityId: docId,
        entityNumber: docNumber,
        action: `Status Dokumen -> ${patch.approvalStatus}`,
        newStatus: patch.approvalStatus,
        approverId: actor.uid,
        approverName: actor.name,
        approverRole: actor.role,
        notes: patch.revisionNotes,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${docId}`);
  }
}

// --- Users & Admin Management ---
export async function listUsers(isAdminUser: boolean): Promise<Array<UserProfile & { privateInfo?: UserPrivateInfo }>> {
  try {
    const q = query(
      collection(db, 'users'),
      where('division', '==', DIVISION_CODE),
      limit(250)
    );
    const snap = await getDocs(q);
    const profiles = snap.docs.map((d) => d.data() as UserProfile);

    if (!isAdminUser) {
      return profiles;
    }

    const enriched = await Promise.all(
      profiles.map(async (p) => {
        try {
          const privSnap = await getDoc(doc(db, 'users', p.uid, 'private', 'info'));
          return {
            ...p,
            privateInfo: privSnap.exists() ? (privSnap.data() as UserPrivateInfo) : undefined,
          };
        } catch {
          return p;
        }
      })
    );
    return enriched;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleAndStatus(params: {
  targetUid: string;
  role: UserRole;
  status: 'Active' | 'Suspended';
  employeeCode?: string;
  phone?: string;
  email?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', params.targetUid), {
      role: params.role,
      status: params.status,
      updatedAt: serverTimestamp(),
    });

    if (params.employeeCode !== undefined || params.phone !== undefined) {
      const privRef = doc(db, 'users', params.targetUid, 'private', 'info');
      const privSnap = await getDoc(privRef);
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          ...(params.employeeCode !== undefined ? { employeeCode: sanitizeText(params.employeeCode, 40) } : {}),
          ...(params.phone !== undefined ? { phone: sanitizeText(params.phone, 40) } : {}),
          updatedAt: serverTimestamp(),
        });
      } else if (params.email) {
        await setDoc(privRef, {
          uid: params.targetUid,
          email: sanitizeText(params.email, 200),
          ...(params.employeeCode ? { employeeCode: sanitizeText(params.employeeCode, 40) } : {}),
          ...(params.phone ? { phone: sanitizeText(params.phone, 40) } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: `Mengubah Peran Pengguna -> ${params.role} (${params.status})`,
      module: 'User Management',
      targetId: params.targetUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.targetUid}`);
  }
}

// --- Settings & Activity Logs & Approvals ---
export async function getSystemSettings(): Promise<SystemSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'qmgp_main'));
    return snap.exists() ? ({ id: snap.id, ...(snap.data() as SystemSettings) }) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/qmgp_main');
  }
}

export function subscribeSystemSettings(
  onUpdate: (settings: SystemSettings | null) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'qmgp_main'),
    (snap) => {
      onUpdate(snap.exists() ? ({ id: snap.id, ...(snap.data() as SystemSettings) }) : null);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.error('Settings snapshot listener error:', error);
      }
    }
  );
}

export async function compressBrandingImageToDataUrl(
  file: File,
  kind: 'logo' | 'background'
): Promise<string> {
  if (kind === 'logo') {
    let result = await compressImageToDataUrl(file, 360, 0.78);
    if (result.length > 165000) {
      result = await compressImageToDataUrl(file, 240, 0.65);
    }
    if (result.length > 175000) {
      throw new Error('Ukuran gambar logo terlalu besar setelah kompresi. Pilih gambar yang lebih kecil.');
    }
    return result;
  }

  let result = await compressImageToDataUrl(file, 1280, 0.72);
  if (result.length > 168000) {
    result = await compressImageToDataUrl(file, 1024, 0.62);
  }
  if (result.length > 175000) {
    result = await compressImageToDataUrl(file, 800, 0.55);
  }
  if (result.length > 178000) {
    throw new Error('Ukuran gambar latar terlalu besar setelah kompresi. Pilih gambar yang lebih ringan.');
  }
  return result;
}

export async function saveSystemSettings(
  settings: Omit<SystemSettings, 'id' | 'updatedAt' | 'updatedBy'>,
  actor: { uid: string; name: string; role: string }
): Promise<void> {
  try {
    const cleanPayload: Record<string, unknown> = {
      organizationId: ORG_ID,
      companyName: sanitizeText(settings.companyName, 120) || 'PT. TTRI',
      department: sanitizeText(settings.department, 120) || 'Quality Management Department',
      division: sanitizeText(settings.division, 40) || DIVISION_CODE,
      authorityMatrix: settings.authorityMatrix || DEFAULT_AUTHORITY_MATRIX,
      locations: settings.locations || DEFAULT_LOCATIONS,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    };
    if (settings.brandTitle) cleanPayload.brandTitle = sanitizeText(settings.brandTitle, 120);
    if (settings.logoUrl) cleanPayload.logoUrl = settings.logoUrl;
    if (settings.dashboardBgUrl) cleanPayload.dashboardBgUrl = settings.dashboardBgUrl;
    if (settings.madingBulletin) {
      cleanPayload.madingBulletin = {
        title: sanitizeText(settings.madingBulletin.title, 150),
        body: sanitizeText(settings.madingBulletin.body, 1500),
        author: sanitizeText(settings.madingBulletin.author, 120) || 'Pimpinan Divisi QM-GP',
        updatedAt: sanitizeText(settings.madingBulletin.updatedAt, 40) || new Date().toISOString(),
      };
    }
    if (settings.safetyVideo) {
      const sv = settings.safetyVideo;
      cleanPayload.safetyVideo = {
        title: sanitizeText(sv.title, 150) || 'Panduan Shisa Kanko — Keselamatan K3 Divisi QM-GP',
        description: sanitizeText(sv.description, 400),
        videoUrl: sv.videoUrl.trim().slice(0, 1000),
        ...(sv.storagePath ? { storagePath: sanitizeText(sv.storagePath, 300) } : {}),
        updatedByName: sanitizeText(sv.updatedByName, 120) || actor.name,
        updatedAt: sanitizeText(sv.updatedAt, 40) || new Date().toISOString().slice(0, 10),
      };
    }

    await setDoc(doc(db, 'settings', 'qmgp_main'), cleanPayload);
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'Memperbarui Pengaturan & Identitas Divisi',
      module: 'Settings',
      targetId: 'qmgp_main',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/qmgp_main');
  }
}

export async function saveBrandingSettings(
  patch: {
    brandTitle?: string;
    logoUrl?: string | null;
    dashboardBgUrl?: string | null;
  },
  currentSettings: SystemSettings | null,
  actor: { uid: string; name: string; role: string }
): Promise<void> {
  const nextBrandTitle =
    patch.brandTitle !== undefined
      ? sanitizeText(patch.brandTitle, 120)
      : currentSettings?.brandTitle;
  const nextLogoUrl =
    patch.logoUrl === null
      ? undefined
      : patch.logoUrl !== undefined
      ? patch.logoUrl
      : currentSettings?.logoUrl;
  const nextBgUrl =
    patch.dashboardBgUrl === null
      ? undefined
      : patch.dashboardBgUrl !== undefined
      ? patch.dashboardBgUrl
      : currentSettings?.dashboardBgUrl;

  await saveSystemSettings(
    {
      organizationId: ORG_ID,
      companyName: currentSettings?.companyName || 'PT. TTRI',
      department: currentSettings?.department || 'Quality Management Department',
      division: currentSettings?.division || DIVISION_CODE,
      authorityMatrix: currentSettings?.authorityMatrix || DEFAULT_AUTHORITY_MATRIX,
      locations: currentSettings?.locations || DEFAULT_LOCATIONS,
      ...(currentSettings?.madingBulletin ? { madingBulletin: currentSettings.madingBulletin } : {}),
      ...(currentSettings?.safetyVideo ? { safetyVideo: currentSettings.safetyVideo } : {}),
      ...(nextBrandTitle ? { brandTitle: nextBrandTitle } : {}),
      ...(nextLogoUrl ? { logoUrl: nextLogoUrl } : {}),
      ...(nextBgUrl ? { dashboardBgUrl: nextBgUrl } : {}),
    },
    actor
  );
}

export async function saveMadingBulletin(
  bulletin: CustomMadingBulletin,
  currentSettings: SystemSettings | null,
  actor: { uid: string; name: string; role: UserRole }
): Promise<void> {
  const cleanBulletin: CustomMadingBulletin = {
    title: sanitizeText(bulletin.title, 150),
    body: sanitizeText(bulletin.body, 1500),
    author: sanitizeText(bulletin.author, 120) || 'Pimpinan Divisi QM-GP',
    updatedAt: sanitizeText(bulletin.updatedAt, 40) || new Date().toISOString(),
  };

  try {
    const snap = await getDoc(doc(db, 'settings', 'qmgp_main'));
    if (snap.exists()) {
      await updateDoc(doc(db, 'settings', 'qmgp_main'), {
        madingBulletin: cleanBulletin,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
      await recordActivityLog({
        userId: actor.uid,
        userName: actor.name,
        userRole: actor.role,
        action: 'Memperbarui Publikasi Mading Digital',
        module: 'Mading Digital',
        targetId: 'qmgp_main',
        details: cleanBulletin.title || 'Pesan Mading diperbarui',
      });
    } else if (actor.role === 'Administrator') {
      await saveSystemSettings(
        {
          organizationId: ORG_ID,
          companyName: currentSettings?.companyName || 'PT. TTRI',
          department: currentSettings?.department || 'Quality Management Department',
          division: currentSettings?.division || DIVISION_CODE,
          authorityMatrix: currentSettings?.authorityMatrix || DEFAULT_AUTHORITY_MATRIX,
          locations: currentSettings?.locations || DEFAULT_LOCATIONS,
          madingBulletin: cleanBulletin,
        },
        actor
      );
    } else {
      throw new Error(
        'Pengaturan awal sistem belum dibuat oleh Administrator. Minta Administrator menyimpan pengaturan awal terlebih dahulu.'
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('Pengaturan awal sistem')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, 'settings/qmgp_main');
  }
}

export async function listActivityLogs(): Promise<ActivityLog[]> {
  return listOrgCollectionOrdered<ActivityLog>('activity_logs', 100);
}

export async function listApprovalRecords(): Promise<ApprovalRecord[]> {
  return listOrgCollectionOrdered<ApprovalRecord>('approval_records', 100);
}

// --- Explicit Demonstration Data Seeder (Never runs automatically; Admin action only) ---
export async function seedDemonstrationRecords(actor: {
  uid: string;
  name: string;
  role: UserRole;
}): Promise<void> {
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();

  // 3 Standard Steel Products (Demo Master)
  const p1Id = generateDocId('prd');
  const p2Id = generateDocId('prd');
  const p3Id = generateDocId('prd');

  batch.set(doc(db, 'products', p1Id), {
    organizationId: ORG_ID,
    code: 'DEMO-BL-01',
    name: '[DEMO] Pelat Baja Lebar Hot Rolled SS400 (12mm)',
    category: 'BAJA LEBAR',
    specRevision: 'Rev.02',
    customerName: 'PT. Konstruksi Baja Nusantara',
    steelGrade: 'SS400',
    standardReference: 'JIS G3101',
    customerDetail: {
      customerName: 'PT. Konstruksi Baja Nusantara',
      customerCode: 'CUST-DOM-01',
      marketSegment: 'Domestik',
      customerRequirement: 'Stencil heat number & sertifikat mill setiap pengiriman',
    },
    specificationDetail: {
      steelGrade: 'SS400',
      standardReference: 'JIS G3101',
      surfaceFinish: 'Hot Rolled / Mill Finish',
      mechanicalSpec: 'Tensile 400-510 MPa, Yield >= 245 MPa',
    },
    toleranceDetail: {
      lengthToleranceMm: 10,
      widthToleranceMm: 5,
      thicknessToleranceMinMm: 11.6,
      thicknessToleranceMaxMm: 12.4,
      flatnessOrStraightnessMm: 2,
      weightTolerancePct: 2.5,
      notes: 'Toleransi ketebalan mengacu JIS G3193 Kelas A',
    },
    standardLengthMm: 6000,
    standardWidthMm: 1500,
    standardThicknessMm: 12,
    toleranceMinMm: 11.6,
    toleranceMaxMm: 12.4,
    standardWeightKg: 847.8,
    weightTolerancePct: 2.5,
    isActive: true,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'products', p2Id), {
    organizationId: ORG_ID,
    code: 'DEMO-BB-01',
    name: '[DEMO] Baja Balok H-Beam 250x250x9x14',
    category: 'BAJA BALOK',
    specRevision: 'Rev.01',
    customerName: 'Nippon Steel Infrastructure Export',
    steelGrade: 'SM490A',
    standardReference: 'JIS G3192',
    customerDetail: {
      customerName: 'Nippon Steel Infrastructure Export',
      customerCode: 'CUST-EXP-02',
      marketSegment: 'Export',
      customerRequirement: 'Bebas karat skala berat, bundling strap baja 4 titik',
    },
    specificationDetail: {
      steelGrade: 'SM490A',
      standardReference: 'JIS G3192',
      profileSize: 'H-Beam 250x250x9x14',
      flangeWidthMm: 250,
      webThicknessMm: 9,
      flangeThicknessMm: 14,
      surfaceFinish: 'Hot Rolled / Shot Blasted',
      mechanicalSpec: 'Tensile 490-610 MPa, Yield >= 325 MPa',
    },
    toleranceDetail: {
      lengthToleranceMm: 25,
      flangeToleranceMm: 3,
      thicknessToleranceMinMm: 13.3,
      thicknessToleranceMaxMm: 14.7,
      flatnessOrStraightnessMm: 2,
      ovalityOrSquarenessMm: 2,
      weightTolerancePct: 2.5,
      notes: 'Toleransi dimensi profil sesuai JIS G3192',
    },
    standardLengthMm: 12000,
    standardWidthMm: 250,
    standardThicknessMm: 14,
    toleranceMinMm: 13.3,
    toleranceMaxMm: 14.7,
    standardWeightKg: 868.8,
    weightTolerancePct: 2.5,
    isActive: true,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'products', p3Id), {
    organizationId: ORG_ID,
    code: 'DEMO-BU-01',
    name: '[DEMO] Baja Bulat Round Bar S45C Ø32mm',
    category: 'BAJA BULAT',
    specRevision: 'Rev.03',
    customerName: 'PT. Komponen Otomotif Presisi',
    steelGrade: 'S45C',
    standardReference: 'JIS G4051 / JIS G3191',
    customerDetail: {
      customerName: 'PT. Komponen Otomotif Presisi',
      customerCode: 'CUST-OEM-03',
      marketSegment: 'OEM / Proyek',
      customerRequirement: 'Ujung chamfered 45°, oil coating anti korosi',
    },
    specificationDetail: {
      steelGrade: 'S45C',
      standardReference: 'JIS G4051 / JIS G3191',
      profileSize: 'Round Bar / Chamfered End',
      surfaceFinish: 'Bright Drawn / Oiled',
      mechanicalSpec: 'Tensile >= 570 MPa, Hardness 167-229 HB',
    },
    toleranceDetail: {
      lengthToleranceMm: 15,
      diameterToleranceMinMm: 31.6,
      diameterToleranceMaxMm: 32.4,
      flatnessOrStraightnessMm: 1.5,
      ovalityOrSquarenessMm: 0.4,
      weightTolerancePct: 2.0,
      notes: 'Ovalitas maks 0.4 mm pada 3 titik ukur',
    },
    standardLengthMm: 6000,
    standardDiameterMm: 32,
    toleranceMinMm: 31.6,
    toleranceMaxMm: 32.4,
    standardWeightKg: 37.9,
    weightTolerancePct: 2.0,
    isActive: true,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2 Approved Controlled Documents for AI RAG Demo
  const d1Id = generateDocId('doc');
  batch.set(doc(db, 'documents', d1Id), {
    organizationId: ORG_ID,
    documentNumber: 'SOP-QMGP-001 [DEMO]',
    title: '[DEMO] Prosedur Inspeksi Dimensi & Visual Produk Baja',
    category: 'SOP',
    revisionNumber: 'Rev.02',
    effectiveDate: nowIso.slice(0, 10),
    ownerId: actor.uid,
    ownerName: actor.name,
    approvalStatus: 'Approved',
    contentSummary: 'Prosedur standar inspeksi visual, dimensi, dan berat untuk kategori Baja Lebar, Baja Balok, dan Baja Bulat di divisi QM-GP PT. TTRI.',
    fullTextContent: `SOP-QMGP-001 (Rev.02) - PT. TTRI Quality Management Department.\n1. Baja Lebar: Toleransi ketebalan standar +/- 0.4 mm untuk ketebalan 12 mm (11.6 - 12.4 mm). Periksa kerataan permukaan dan bebas karat skala berat.\n2. Baja Balok (H-Beam): Toleransi ketebalan flens +/- 0.7 mm. Periksa kelurusan web dan tidak ada retak las/rolling.\n3. Baja Bulat: Toleransi diameter +/- 0.4 mm untuk Ø32 mm. Pengambilan titik ukur minimal 3 titik (ujung A, tengah, ujung B).\n4. Keputusan OK/NG wajib disahkan oleh Quality Supervisor atau QM-GP Manager sesuai Matriks Otoritas.`,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 1 Initial Settings
  batch.set(doc(db, 'settings', 'qmgp_main'), {
    organizationId: ORG_ID,
    companyName: 'PT. TTRI',
    department: 'Quality Management Department',
    division: DIVISION_CODE,
    authorityMatrix: DEFAULT_AUTHORITY_MATRIX,
    locations: DEFAULT_LOCATIONS,
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  // 2 Demo Inspections
  const ins1Id = generateDocId('ins');
  const ins2Id = generateDocId('ins');
  batch.set(doc(db, 'inspection_records', ins1Id), {
    organizationId: ORG_ID,
    inspectionNumber: `${formatCodeNumber('INS')}-DEMO`,
    inspectionDate: nowIso.slice(0, 16),
    category: 'BAJA LEBAR',
    groupUnit: 'GRUP A',
    productId: p1Id,
    productName: '[DEMO] Pelat Baja Lebar Hot Rolled SS400 (12mm)',
    productionNumber: 'PRD-DEMO-001',
    lotNumber: 'LOT-DEMO-2601',
    heatNumber: 'HT-DEMO-991',
    quantity: 40,
    unit: 'Lembar',
    inspectorId: actor.uid,
    inspectorName: 'GRUP A',
    location: '-',
    productionReference: 'WO-DEMO-01',
    specRevision: 'Rev.02',
    dailyInspection: {
      penerimaan: 25,
      bajaExport: 15,
      totalHarian: 40,
      notes: 'Data demonstrasi Total Inspeksi Harian Baja Lebar',
    },
    defectSummary: {
      tingkatParah: 0,
      keteranganParah: 'Tidak ada temuan',
      parahPhotoIds: [],
      tingkatSedang: 1,
      keteranganSedang: 'Goresan ringan pada tepi lembar',
      tingkatMenengah: 0,
      keteranganMenengah: 'Tidak ada temuan',
      menengahPhotoIds: [],
    },
    evaluationStatus: 'OK',
    evaluatedBy: actor.uid,
    evaluatedByName: actor.name,
    evaluatedAt: nowIso,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'inspection_records', ins2Id), {
    organizationId: ORG_ID,
    inspectionNumber: `${formatCodeNumber('INS')}-DEMO2`,
    inspectionDate: nowIso.slice(0, 16),
    category: 'BAJA BULAT',
    groupUnit: 'GRUP B',
    productId: p3Id,
    productName: '[DEMO] Baja Bulat Round Bar S45C Ø32mm',
    productionNumber: 'PRD-DEMO-002',
    lotNumber: 'LOT-DEMO-2602',
    heatNumber: 'HT-DEMO-992',
    quantity: 60,
    unit: 'Batang',
    inspectorId: actor.uid,
    inspectorName: 'GRUP B',
    location: '-',
    productionReference: 'WO-DEMO-02',
    specRevision: 'Rev.03',
    dailyInspection: {
      penerimaan: 38,
      bajaExport: 22,
      totalHarian: 60,
      notes: 'Data demonstrasi Total Inspeksi Harian Baja Bulat',
    },
    defectSummary: {
      tingkatParah: 1,
      keteranganParah: 'Retak permukaan pada 1 batang [DEMO]',
      parahPhotoIds: [],
      tingkatSedang: 2,
      keteranganSedang: 'Oksidasi permukaan ringan',
      tingkatMenengah: 1,
      keteranganMenengah: 'Ketidakteraturan ujung potongan',
      menengahPhotoIds: [],
    },
    evaluationStatus: 'NG',
    evaluatedBy: actor.uid,
    evaluatedByName: actor.name,
    evaluatedAt: nowIso,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await recordActivityLog({
    userId: actor.uid,
    userName: actor.name,
    userRole: actor.role,
    action: 'Memuat Data Demonstrasi [DEMO]',
    module: 'System',
    details: '3 produk, 1 SOP Approved, 2 inspeksi [DEMO]',
  });
}

export async function deleteCollectionRecord(
  collectionName: string,
  docId: string,
  actor?: { uid: string; name: string; role: string },
  auditContext?: { module: string; details: string; photoIds?: string[] }
): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
    if (auditContext?.photoIds?.length) {
      await Promise.all(
        auditContext.photoIds.map((pid) =>
          deleteDoc(doc(db, 'inspection_photos', pid)).catch(() => {})
        )
      );
    }
    if (actor) {
      await recordActivityLog({
        userId: actor.uid,
        userName: actor.name,
        userRole: actor.role,
        action: `Menghapus Data (${collectionName})`.slice(0, 120),
        module: (auditContext?.module || collectionName).slice(0, 60),
        targetId: docId.slice(0, 128),
        details: (auditContext?.details || `Hapus dokumen ${docId}`).slice(0, 950),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

// --- QM-GP Organization Structure Members ---
export async function compressProfilePhotoToDataUrl(file: File): Promise<string> {
  let result = await compressImageToDataUrl(file, 260, 0.72);
  if (result.length > 110000) {
    result = await compressImageToDataUrl(file, 180, 0.55);
  }
  if (result.length > 118000) {
    throw new Error('Ukuran foto terlalu besar setelah kompresi. Pilih gambar yang lebih kecil.');
  }
  return result;
}

export async function listOrgMembers(): Promise<OrgMember[]> {
  try {
    const q = query(
      collection(db, 'org_members'),
      where('organizationId', '==', ORG_ID),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as OrgMember) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'org_members');
  }
}

export async function saveOrgMember(
  member: Omit<OrgMember, 'createdAt' | 'updatedAt' | 'createdBy'> & { id?: string },
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = member.id || generateDocId('org');
  const path = `org_members/${id}`;
  const fullName = sanitizeText(member.fullName, 120);
  const idCardNumber = sanitizeText(member.idCardNumber, 60);
  const divisionOrigin = sanitizeText(member.divisionOrigin, 100);
  const notes = sanitizeText(member.notes, 300);
  const skillLevel = Math.min(5, Math.max(1, Math.round(Number(member.skillLevel) || 1))) as OrgSkillLevel;

  if (fullName.length < 2) {
    throw new Error('Nama lengkap minimal 2 karakter.');
  }
  if (idCardNumber.length < 2) {
    throw new Error('Nomor ID Card minimal 2 karakter.');
  }
  if (member.photoUrl && member.photoUrl.length > 120000) {
    throw new Error('Ukuran foto melebihi batas maksimal sistem (120 KB).');
  }

  let existingExists = false;
  let others: OrgMember[] = [];
  try {
    const existingDoc = member.id ? await getDoc(doc(db, 'org_members', id)) : null;
    existingExists = Boolean(existingDoc?.exists());

    const currentSnap = await getDocs(
      query(collection(db, 'org_members'), where('organizationId', '==', ORG_ID), limit(120))
    );
    others = currentSnap.docs
      .filter((d) => d.id !== id)
      .map((d) => d.data() as OrgMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  // Enforce operational capacity limits with user-friendly validation errors
  if (member.position === 'Supervisor') {
    const count = others.filter((m) => m.position === 'Supervisor').length;
    if (count >= 1) {
      throw new Error('Kuota Supervisor maksimal 1 orang sudah terpenuhi.');
    }
  }

  if (member.position === 'Sekretaris') {
    const count = others.filter((m) => m.position === 'Sekretaris').length;
    if (count >= 1) {
      throw new Error('Kuota Sekretaris maksimal 1 orang sudah terpenuhi.');
    }
  }

  if (member.position === 'Admin' || member.position === 'Admin Statistik') {
    const adminCount = others.filter(
      (m) => m.position === 'Admin' || m.position === 'Admin Statistik'
    ).length;
    if (adminCount >= MAX_ADMIN_STATISTIK) {
      throw new Error(
        `Kuota Admin / Admin Statistik maksimal ${MAX_ADMIN_STATISTIK} orang sudah terpenuhi.`
      );
    }
  }

  if (member.position === 'Cadangan Keahlian' || member.groupUnit === 'CADANGAN KEAHLIAN') {
    const count = others.filter(
      (m) => m.position === 'Cadangan Keahlian' || m.groupUnit === 'CADANGAN KEAHLIAN'
    ).length;
    if (count >= 1) {
      throw new Error('Kuota Cadangan Keahlian maksimal 1 orang sudah terpenuhi.');
    }
  }

  if (
    member.groupUnit === 'GRUP A' ||
    member.groupUnit === 'GRUP B' ||
    member.groupUnit === 'GRUP C'
  ) {
    if (member.position === 'Penanggung Jawab') {
      const pjCount = others.filter(
        (m) => m.groupUnit === member.groupUnit && m.position === 'Penanggung Jawab'
      ).length;
      if (pjCount >= 1) {
        throw new Error(`${member.groupUnit} sudah memiliki Penanggung Jawab (maks. 1 orang).`);
      }
    } else if (member.position === 'Wakil Penanggung Jawab') {
      const wpjCount = others.filter(
        (m) => m.groupUnit === member.groupUnit && m.position === 'Wakil Penanggung Jawab'
      ).length;
      if (wpjCount >= 1) {
        throw new Error(
          `${member.groupUnit} sudah memiliki Wakil Penanggung Jawab (maks. 1 orang).`
        );
      }
    } else {
      const anggotaCount = others.filter(
        (m) => m.groupUnit === member.groupUnit && m.position === 'Anggota'
      ).length;
      if (anggotaCount >= MAX_EMPLOYEES_PER_GROUP) {
        throw new Error(
          `${member.groupUnit} sudah mencapai batas maksimal ${MAX_EMPLOYEES_PER_GROUP} anggota.`
        );
      }
    }
  }

  try {
    const basePayload: Record<string, unknown> = {
      organizationId: ORG_ID,
      fullName,
      idCardNumber,
      groupUnit: member.groupUnit,
      position: member.position,
      skillLevel,
    };

    if (existingExists) {
      await updateDoc(doc(db, 'org_members', id), {
        ...basePayload,
        divisionOrigin: divisionOrigin ? divisionOrigin : deleteField(),
        photoUrl: member.photoUrl ? member.photoUrl : deleteField(),
        notes: notes ? notes : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'org_members', id), {
        ...basePayload,
        ...(divisionOrigin ? { divisionOrigin } : {}),
        ...(member.photoUrl ? { photoUrl: member.photoUrl } : {}),
        ...(notes ? { notes } : {}),
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Keep non-PII Employee ID login directory in sync (best effort)
    try {
      await upsertEmployeeAuthEntry(idCardNumber, member.position, 'Active', actor, member.groupUnit);
    } catch {
      // Non-blocking: admin/PJ can re-sync manually from Settings
    }

    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: existingExists ? 'Memperbarui Anggota Struktur QM-GP' : 'Menambah Anggota Struktur QM-GP',
      module: 'Struktur Organisasi',
      targetId: id,
      details: `${fullName} (${idCardNumber})${divisionOrigin ? ` | Asal: ${divisionOrigin}` : ''} | ${member.groupUnit} - ${member.position}`.slice(0, 950),
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, isSafeWriteType(member.id), path);
  }
}

export async function upsertEmployeeAuthEntry(
  rawIdCardNumber: string,
  position: OrgMember['position'] | string,
  status: 'Active' | 'Suspended',
  actor: { uid: string; name: string; role: string },
  groupUnit?: OrgMember['groupUnit'] | string
): Promise<boolean> {
  const employeeKey = normalizeEmployeeIdKey(rawIdCardNumber);
  const employeeDocId = getEmployeeAuthDocId(rawIdCardNumber);
  if (!employeeKey || !employeeDocId) return false;

  const refDoc = doc(db, 'employee_auth_directory', employeeDocId);
  const existing = await getDoc(refDoc);
  const defaultRole = mapOrgPositionToLoginRole(position);
  const validGroups = new Set([
    'PIMPINAN',
    'CADANGAN KEAHLIAN',
    'KARYAWAN MULTITALENTA',
    'GRUP A',
    'GRUP B',
    'GRUP C',
    'REGULER',
  ]);
  const cleanGroup = groupUnit && validGroups.has(groupUnit) ? groupUnit : undefined;

  if (existing.exists()) {
    const prev = existing.data();
    await updateDoc(refDoc, {
      organizationId: ORG_ID,
      employeeKey,
      defaultRole,
      ...(cleanGroup ? { groupUnit: cleanGroup } : {}),
      status,
      claimed: Boolean(prev.claimed),
      ...(prev.claimedByUid ? { claimedByUid: prev.claimedByUid } : {}),
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(refDoc, {
      organizationId: ORG_ID,
      employeeKey,
      defaultRole,
      ...(cleanGroup ? { groupUnit: cleanGroup } : {}),
      status,
      claimed: false,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  return true;
}

export interface AttendanceAccessAuditRow {
  memberId: string;
  fullName: string;
  idCardNumber: string;
  groupUnit: string;
  position: string;
  expectedRole: Exclude<UserRole, 'Administrator'>;
  dirRole: string;
  dirGroupUnit: string;
  dirStatus: string;
  claimed: boolean;
  claimedByUid: string;
  userRole: string;
  isSynced: boolean;
}

export async function listAttendanceAccessAudit(): Promise<AttendanceAccessAuditRow[]> {
  const members = await listOrgMembers();
  const keyPositions = new Set([
    'Supervisor',
    'Admin',
    'Admin Statistik',
    'Foreman',
    'Wakil Foreman',
    'Penanggung Jawab',
    'Wakil Penanggung Jawab',
  ]);
  const relevant = members
    .filter((m) => keyPositions.has(String(m.position || '')))
    .sort((a, b) => {
      const rank = (pos: string) => {
        if (pos === 'Supervisor') return 1;
        if (pos === 'Admin' || pos === 'Admin Statistik') return 2;
        if (pos === 'Foreman' || pos === 'Penanggung Jawab') return 3;
        return 4;
      };
      const rDiff = rank(a.position) - rank(b.position);
      if (rDiff !== 0) return rDiff;
      return String(a.groupUnit || '').localeCompare(String(b.groupUnit || ''));
    });

  const rows: AttendanceAccessAuditRow[] = [];
  for (const m of relevant) {
    const idCard = String(m.idCardNumber || '').trim();
    const expectedRole = mapOrgPositionToLoginRole(m.position);
    const empDocId = idCard ? getEmployeeAuthDocId(idCard) : '';
    let dirRole = '';
    let dirGroupUnit = '';
    let dirStatus = '';
    let claimed = false;
    let claimedByUid = '';
    let userRole = '';

    if (empDocId) {
      try {
        const dirSnap = await getDoc(doc(db, 'employee_auth_directory', empDocId));
        if (dirSnap.exists()) {
          const d = dirSnap.data();
          dirRole = String(d.defaultRole || '');
          dirGroupUnit = String(d.groupUnit || '');
          dirStatus = String(d.status || '');
          claimed = Boolean(d.claimed);
          claimedByUid = String(d.claimedByUid || '');
        }
      } catch {
        // leave blank
      }
    }

    if (claimedByUid) {
      try {
        const uSnap = await getDoc(doc(db, 'users', claimedByUid));
        if (uSnap.exists()) {
          userRole = String(uSnap.data()?.role || '');
        }
      } catch {
        // leave blank
      }
    }

    const dirOk =
      Boolean(empDocId) &&
      dirStatus === 'Active' &&
      dirRole === expectedRole &&
      (!m.groupUnit || dirGroupUnit === m.groupUnit);
    const userOk = !claimedByUid || !userRole || userRole === 'Administrator' || userRole === expectedRole;

    rows.push({
      memberId: m.id || idCard || m.fullName,
      fullName: m.fullName,
      idCardNumber: idCard,
      groupUnit: m.groupUnit,
      position: m.position,
      expectedRole,
      dirRole,
      dirGroupUnit,
      dirStatus,
      claimed,
      claimedByUid,
      userRole,
      isSynced: dirOk && userOk,
    });
  }
  return rows;
}

export async function syncEmployeeAuthDirectoryFromMembers(actor: {
  uid: string;
  name: string;
  role: string;
}): Promise<{ synced: number; rolesUpdated: number; skipped: number }> {
  const members = await listOrgMembers();
  const canUpdateUserRoles =
    actor.role === 'Administrator' || actor.role === 'Admin Statistik';
  const canManageElevatedRoles =
    canUpdateUserRoles || actor.role === 'Supervisor';
  const pjAllowedRoles = new Set([
    'Penguji Billet',
    'Penanggung Jawab',
    'Wakil Penanggung Jawab',
  ]);

  let synced = 0;
  let rolesUpdated = 0;
  let skipped = 0;

  for (const m of members) {
    try {
      const targetRole = mapOrgPositionToLoginRole(m.position);
      if (!canManageElevatedRoles && !pjAllowedRoles.has(targetRole)) {
        skipped += 1;
        continue;
      }
      const ok = await upsertEmployeeAuthEntry(
        m.idCardNumber,
        m.position,
        'Active',
        actor,
        m.groupUnit
      );
      if (ok) {
        synced += 1;
        if (canUpdateUserRoles) {
          const empDocId = getEmployeeAuthDocId(m.idCardNumber);
          if (empDocId) {
            try {
              const dirSnap = await getDoc(doc(db, 'employee_auth_directory', empDocId));
              const claimedByUid = String(dirSnap.data()?.claimedByUid || '');
              if (claimedByUid) {
                const uRef = doc(db, 'users', claimedByUid);
                const uSnap = await getDoc(uRef);
                if (uSnap.exists()) {
                  const currentRole = String(uSnap.data()?.role || '');
                  if (currentRole !== 'Administrator' && currentRole !== targetRole) {
                    await updateDoc(uRef, {
                      role: targetRole,
                      status: 'Active',
                      updatedAt: serverTimestamp(),
                    });
                    rolesUpdated += 1;
                  }
                }
              }
            } catch {
              // Non-blocking user profile role sync
            }
          }
        }
      } else {
        skipped += 1;
      }
    } catch {
      skipped += 1;
    }
  }

  try {
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'Sinkronisasi Akses Login ID Karyawan',
      module: 'User Management',
      details: `Berhasil menyinkronkan ${synced} ID Karyawan & memperbarui ${rolesUpdated} peran akun login (dilewati: ${skipped}).`.slice(
        0,
        950
      ),
    });
  } catch {
    // Non-blocking log
  }

  return { synced, rolesUpdated, skipped };
}

function isSafeWriteType(id?: string): OperationType {
  return id ? OperationType.UPDATE : OperationType.CREATE;
}

// --- Stockpile Daily Targets (Admin Input) ---
export async function listStockpileTargets(): Promise<StockpileTarget[]> {
  try {
    const q = query(
      collection(db, 'stockpile_targets'),
      where('organizationId', '==', ORG_ID),
      limit(180)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as StockpileTarget) }))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stockpile_targets');
  }
}

export async function saveStockpileTarget(
  params: {
    date: string;
    totalIncomingBars: number;
    shiftPagiBars?: number;
    shiftSoreBars?: number;
    shiftMalamBars?: number;
    targetShiftPagiExport?: number;
    targetShiftSoreExport?: number;
    targetShiftMalamExport?: number;
    targetShiftPagiBalok?: number;
    targetShiftSoreBalok?: number;
    targetShiftMalamBalok?: number;
    targetShiftPagiBulat?: number;
    targetShiftSoreBulat?: number;
    targetShiftMalamBulat?: number;
    targetBajaExport?: number;
    targetBajaBalok?: number;
    targetBajaBulat?: number;
    notes?: string;
  },
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const cleanDate = sanitizeText(params.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error('Format tanggal target harus YYYY-MM-DD.');
  }
  const hasShiftInput =
    params.shiftPagiBars !== undefined ||
    params.shiftSoreBars !== undefined ||
    params.shiftMalamBars !== undefined;
  const hasPerShiftProductInput =
    params.targetShiftPagiExport !== undefined ||
    params.targetShiftSoreExport !== undefined ||
    params.targetShiftMalamExport !== undefined ||
    params.targetShiftPagiBalok !== undefined ||
    params.targetShiftSoreBalok !== undefined ||
    params.targetShiftMalamBalok !== undefined ||
    params.targetShiftPagiBulat !== undefined ||
    params.targetShiftSoreBulat !== undefined ||
    params.targetShiftMalamBulat !== undefined;

  const clampBars = (v: number | undefined) =>
    Math.min(10000000, Math.max(0, Math.round(Number(v) || 0)));
  const clampTarget = (val: number | undefined, fallback = 0) =>
    val === undefined ? fallback : Math.min(1000000, Math.max(0, Math.round(Number(val) || 0)));

  const shiftPagiBars = clampBars(params.shiftPagiBars);
  const shiftSoreBars = clampBars(params.shiftSoreBars);
  const shiftMalamBars = clampBars(params.shiftMalamBars);
  const totalIncomingBars = hasShiftInput
    ? clampBars(shiftPagiBars + shiftSoreBars + shiftMalamBars)
    : clampBars(params.totalIncomingBars);
  const targetPenerimaanPct = PENERIMAAN_STOCKPILE_TARGET_PCT;
  const calc45 = (bars: number) => Math.round(bars * (targetPenerimaanPct / 100) * 100) / 100;
  const targetShiftPagiBars = calc45(shiftPagiBars);
  const targetShiftSoreBars = calc45(shiftSoreBars);
  const targetShiftMalamBars = calc45(shiftMalamBars);
  const targetPenerimaanBars = calc45(totalIncomingBars);

  const targetShiftPagiExport = clampTarget(params.targetShiftPagiExport, 0);
  const targetShiftSoreExport = clampTarget(params.targetShiftSoreExport, 0);
  const targetShiftMalamExport = clampTarget(params.targetShiftMalamExport, 0);
  const targetShiftPagiBalok = clampTarget(params.targetShiftPagiBalok, 0);
  const targetShiftSoreBalok = clampTarget(params.targetShiftSoreBalok, 0);
  const targetShiftMalamBalok = clampTarget(params.targetShiftMalamBalok, 0);
  const targetShiftPagiBulat = clampTarget(params.targetShiftPagiBulat, 0);
  const targetShiftSoreBulat = clampTarget(params.targetShiftSoreBulat, 0);
  const targetShiftMalamBulat = clampTarget(params.targetShiftMalamBulat, 0);

  const targetBajaExport = hasPerShiftProductInput
    ? clampTarget(targetShiftPagiExport + targetShiftSoreExport + targetShiftMalamExport)
    : clampTarget(params.targetBajaExport, DAILY_INSPECTION_TARGETS.bajaExport);
  const targetBajaBalok = hasPerShiftProductInput
    ? clampTarget(targetShiftPagiBalok + targetShiftSoreBalok + targetShiftMalamBalok)
    : clampTarget(params.targetBajaBalok, DAILY_INSPECTION_TARGETS.bajaBalok);
  const targetBajaBulat = hasPerShiftProductInput
    ? clampTarget(targetShiftPagiBulat + targetShiftSoreBulat + targetShiftMalamBulat)
    : clampTarget(params.targetBajaBulat, DAILY_INSPECTION_TARGETS.bajaBulat);

  const notes = sanitizeText(params.notes, 500);
  const id = `stk_${cleanDate}`;
  const path = `stockpile_targets/${id}`;

  const shiftPayload = hasShiftInput
    ? {
        shiftPagiBars,
        shiftSoreBars,
        shiftMalamBars,
        targetShiftPagiBars,
        targetShiftSoreBars,
        targetShiftMalamBars,
      }
    : {};

  const shiftProductPayload = hasPerShiftProductInput
    ? {
        targetShiftPagiExport,
        targetShiftSoreExport,
        targetShiftMalamExport,
        targetShiftPagiBalok,
        targetShiftSoreBalok,
        targetShiftMalamBalok,
        targetShiftPagiBulat,
        targetShiftSoreBulat,
        targetShiftMalamBulat,
      }
    : {};

  let existingExists = false;
  try {
    const existingSnap = await getDoc(doc(db, 'stockpile_targets', id));
    existingExists = existingSnap.exists();
    if (existingExists) {
      await updateDoc(doc(db, 'stockpile_targets', id), {
        organizationId: ORG_ID,
        date: cleanDate,
        totalIncomingBars,
        targetPenerimaanPct,
        targetPenerimaanBars,
        ...shiftPayload,
        ...shiftProductPayload,
        targetBajaExport,
        targetBajaBalok,
        targetBajaBulat,
        notes: notes ? notes : deleteField(),
        updatedBy: actor.uid,
        updatedByName: sanitizeText(actor.name, 120) || 'Admin',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'stockpile_targets', id), {
        organizationId: ORG_ID,
        date: cleanDate,
        totalIncomingBars,
        targetPenerimaanPct,
        targetPenerimaanBars,
        ...shiftPayload,
        ...shiftProductPayload,
        targetBajaExport,
        targetBajaBalok,
        targetBajaBulat,
        ...(notes ? { notes } : {}),
        createdBy: actor.uid,
        updatedBy: actor.uid,
        updatedByName: sanitizeText(actor.name, 120) || 'Admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: existingExists
        ? 'Memperbarui Target Harian & Stockpile'
        : 'Menginput Target Harian & Stockpile',
      module: 'Quality Inspection',
      targetId: id,
      details:
        hasShiftInput || hasPerShiftProductInput
          ? `Tanggal ${cleanDate}: Pagi [Stk=${shiftPagiBars} (45%=${targetShiftPagiBars}), Exp=${targetShiftPagiExport}, Blk=${targetShiftPagiBalok}, Blt=${targetShiftPagiBulat}] | Sore [Stk=${shiftSoreBars} (45%=${targetShiftSoreBars}), Exp=${targetShiftSoreExport}, Blk=${targetShiftSoreBalok}, Blt=${targetShiftSoreBulat}] | Malam [Stk=${shiftMalamBars} (45%=${targetShiftMalamBars}), Exp=${targetShiftMalamExport}, Blk=${targetShiftMalamBalok}, Blt=${targetShiftMalamBulat}] | Total Stk=${totalIncomingBars} (45%=${targetPenerimaanBars}), Exp=${targetBajaExport}, Blk=${targetBajaBalok}, Blt=${targetBajaBulat}`
          : `Tanggal ${cleanDate}: Stockpile ${totalIncomingBars} btg (45%=${targetPenerimaanBars}) | Export=${targetBajaExport}, Balok=${targetBajaBalok}, Bulat=${targetBajaBulat}`,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, existingExists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

// --- Daily Defect Entries (all active employees can submit; H verified by Supervisor, M/L verified by PJ / Wakil PJ) ---
// Fetches ALL daily_defects with NO time range or row count cutoff.
export async function listDailyDefects(): Promise<DailyDefectEntry[]> {
  return listAllOrgCollectionOrdered<DailyDefectEntry>('daily_defects', 'asc');
}

export async function createDailyDefect(
  data: Omit<DailyDefectEntry, 'id' | 'organizationId' | 'defectNumber' | 'verified' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt' | 'photoUrl'>,
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = generateDocId('def');
  const defectNumber = extractDefectIdFromDescription(data.description) || formatCodeNumber('DEF');
  const path = `daily_defects/${id}`;
  try {
    const payload: Record<string, unknown> = {
      organizationId: ORG_ID,
      defectNumber,
      level: data.level,
      date: sanitizeText(data.date, 40),
      location: sanitizeText(data.location, 120) || '-',
      inspectorName: sanitizeText(data.inspectorName, 120) || sanitizeText(actor.name, 120) || 'Inspektor',
      defectKind: data.defectKind,
      description: sanitizeText(data.description, 1500) || data.defectKind,
      verified: false,
      createdBy: actor.uid,
      createdByName: sanitizeText(actor.name, 120) || 'Karyawan',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (data.steelCode && data.steelCode.trim()) payload.steelCode = sanitizeText(data.steelCode, 80);
    if (data.photoId) payload.photoId = data.photoId;
    if (data.photoFileName) payload.photoFileName = sanitizeText(data.photoFileName, 200);
    if (data.inspectionId) payload.inspectionId = data.inspectionId;
    if (data.inspectionNumber) payload.inspectionNumber = sanitizeText(data.inspectionNumber, 60);
    if (data.groupUnit) payload.groupUnit = data.groupUnit;
    if (data.shift) payload.shift = data.shift;

    await setDoc(doc(db, 'daily_defects', id), payload);

    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: `Input Cacat Harian (Tingkat ${data.level})`,
      module: 'Quality Inspection',
      targetId: id,
      details: `${defectNumber} | ${data.defectKind}${payload.steelCode ? ` | Kode Baja: ${payload.steelCode}` : ''} | Lokasi: ${payload.location} | Inspektor: ${payload.inspectorName}`,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function verifyDailyDefect(params: {
  defectId: string;
  defectNumber: string;
  level: DefectSeverityLevel;
  notes: string;
  actor: { uid: string; name: string; role: string };
}): Promise<void> {
  const path = `daily_defects/${params.defectId}`;
  try {
    await updateDoc(doc(db, 'daily_defects', params.defectId), {
      verified: true,
      verifiedBy: params.actor.uid,
      verifiedByName: sanitizeText(params.actor.name, 120) || 'Verifikator',
      verifiedByRole: sanitizeText(params.actor.role, 60),
      verifiedAt: new Date().toISOString(),
      verificationNotes: sanitizeText(params.notes, 1000),
      updatedAt: serverTimestamp(),
    });

    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: `Verifikasi Cacat Harian (Tingkat ${params.level})`,
      module: 'Quality Inspection',
      targetId: params.defectId,
      details: `${params.defectNumber} diverifikasi oleh ${params.actor.name} (${params.actor.role})${params.notes.trim() ? ` — ${params.notes.trim()}` : ''}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDailyDefect(params: {
  defectId: string;
  defectNumber: string;
  photoId?: string;
  actor: { uid: string; name: string; role: string };
}): Promise<void> {
  const path = `daily_defects/${params.defectId}`;
  try {
    await deleteDoc(doc(db, 'daily_defects', params.defectId));
    if (params.photoId) {
      try {
        await deleteDoc(doc(db, 'inspection_photos', params.photoId));
      } catch {
        // Ignore orphan photo deletion failure (e.g. if photo is linked to an inspection record)
      }
    }
    await recordActivityLog({
      userId: params.actor.uid,
      userName: params.actor.name,
      userRole: params.actor.role,
      action: 'Hapus Cacat Harian',
      module: 'Quality Inspection',
      targetId: params.defectId,
      details: `Hapus entri cacat ${params.defectNumber}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


