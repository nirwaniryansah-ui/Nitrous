import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { ORG_ID, generateDocId, sanitizeText } from '../types/qmgp';

export const CHUNK_URL_PREFIX = 'firestore-chunk://';
export const MAX_CHUNKED_FILE_BYTES = 8 * 1024 * 1024; // 8 MB max via Firestore chunks
const CHUNK_CHAR_SIZE = 450_000; // ~450 KB ASCII base64 per doc (well below 1 MiB limit)
const CHUNKS_COLLECTION = 'cloud_file_chunks';

const blobUrlCache = new Map<string, string>();

export function isChunkedCloudUrl(url?: string): boolean {
  return Boolean(url && url.startsWith(CHUNK_URL_PREFIX));
}

export function extractChunkFileId(url: string): string {
  return url.slice(CHUNK_URL_PREFIX.length).split('?')[0].trim();
}

function readFileAsBase64Body(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

function base64ToBlob(base64Body: string, mimeType: string): Blob {
  const binaryStr = atob(base64Body);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

export interface ChunkedUploadResult {
  fileId: string;
  fileUrl: string;
  storagePath: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  totalChunks: number;
}

/**
 * Splits a file up to 8 MB into Firestore chunk documents so uploads work
 * reliably even when Firebase Storage is not enabled on the project.
 */
export async function uploadFileAsFirestoreChunks(
  file: File,
  ownerId: string,
  onProgress?: (pct: number) => void
): Promise<ChunkedUploadResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk ulang terlebih dahulu.');
  }
  if (file.size > MAX_CHUNKED_FILE_BYTES) {
    throw new Error(
      `Ukuran file ${(file.size / (1024 * 1024)).toFixed(1)} MB melebihi batas unggah langsung 8 MB (Firebase Storage tidak aktif pada proyek ini). Kompres file atau gunakan tautan Google Drive / YouTube.`
    );
  }

  onProgress?.(5);
  const base64Body = await readFileAsBase64Body(file);
  if (!base64Body) {
    throw new Error('Isi file kosong atau tidak dapat dibaca.');
  }

  const fileId = generateDocId('cfile');
  const cleanFileName = (sanitizeText(file.name, 200) || 'dokumen').replace(/[^\w.\-() ]+/g, '_');
  const mimeType = sanitizeText(file.type || 'application/octet-stream', 150);
  const totalChunks = Math.ceil(base64Body.length / CHUNK_CHAR_SIZE);

  if (totalChunks > 30) {
    throw new Error(
      'Ukuran file setelah encoding terlalu besar (maksimal 8 MB). Gunakan tautan Google Drive / YouTube.'
    );
  }

  const uploadedDocIds: string[] = [];
  const BATCH_SIZE = 3;

  try {
    for (let i = 0; i < totalChunks; i += BATCH_SIZE) {
      const sliceEnd = Math.min(i + BATCH_SIZE, totalChunks);
      const promises: Promise<void>[] = [];

      for (let idx = i; idx < sliceEnd; idx++) {
        const chunkDocId = `${fileId}__${idx}`;
        const data = base64Body.slice(idx * CHUNK_CHAR_SIZE, (idx + 1) * CHUNK_CHAR_SIZE);
        uploadedDocIds.push(chunkDocId);
        promises.push(
          setDoc(doc(db, CHUNKS_COLLECTION, chunkDocId), {
            organizationId: ORG_ID,
            fileId,
            ownerId: sanitizeText(ownerId, 128),
            chunkIndex: idx,
            totalChunks,
            fileName: cleanFileName,
            mimeType,
            data,
            uploadedBy: currentUser.uid,
            createdAt: serverTimestamp(),
          })
        );
      }

      await Promise.all(promises);
      onProgress?.(Math.min(98, Math.round((sliceEnd / totalChunks) * 95) + 3));
    }

    onProgress?.(100);
    return {
      fileId,
      fileUrl: `${CHUNK_URL_PREFIX}${fileId}`,
      storagePath: `firestore:${fileId}`,
      fileName: cleanFileName,
      fileSize: file.size,
      mimeType,
      totalChunks,
    };
  } catch (error) {
    // Best-effort cleanup of partial chunks
    await Promise.allSettled(
      uploadedDocIds.map((docId) => deleteDoc(doc(db, CHUNKS_COLLECTION, docId)))
    );
    handleFirestoreError(error, OperationType.CREATE, `${CHUNKS_COLLECTION}/${fileId}`);
    throw error;
  }
}

/**
 * Resolves a `firestore-chunk://<fileId>` URL into a cached browser Blob URL.
 * Non-chunk URLs (https://, data:, blob:) are returned unchanged.
 */
export async function resolveCloudFileUrl(fileUrl?: string, mimeType?: string): Promise<string> {
  if (!fileUrl) return '';
  if (!isChunkedCloudUrl(fileUrl)) return fileUrl;

  const cached = blobUrlCache.get(fileUrl);
  if (cached) return cached;

  const fileId = extractChunkFileId(fileUrl);
  if (!fileId) throw new Error('ID file cloud tidak valid.');

  try {
    const q = query(
      collection(db, CHUNKS_COLLECTION),
      where('organizationId', '==', ORG_ID),
      where('fileId', '==', fileId)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error('Berkas cloud tidak ditemukan atau sudah dihapus.');
    }

    const chunks = snap.docs
      .map((d) => d.data() as { chunkIndex: number; totalChunks: number; data: string; mimeType?: string })
      .sort((a, b) => a.chunkIndex - b.chunkIndex);

    const expectedTotal = chunks[0].totalChunks || chunks.length;
    if (chunks.length < expectedTotal) {
      throw new Error('Berkas cloud belum lengkap di database. Silakan unggah ulang.');
    }

    const fullBase64 = chunks.map((c) => c.data).join('');
    const resolvedMime = mimeType || chunks[0].mimeType || 'application/octet-stream';
    const blob = base64ToBlob(fullBase64, resolvedMime);
    const blobUrl = URL.createObjectURL(blob);
    blobUrlCache.set(fileUrl, blobUrl);
    return blobUrl;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${CHUNKS_COLLECTION}/${fileId}`);
    throw error;
  }
}

export async function deleteCloudFileChunks(fileUrl?: string): Promise<void> {
  if (!isChunkedCloudUrl(fileUrl) || !fileUrl) return;
  const cached = blobUrlCache.get(fileUrl);
  if (cached) {
    URL.revokeObjectURL(cached);
    blobUrlCache.delete(fileUrl);
  }
  const fileId = extractChunkFileId(fileUrl);
  if (!fileId) return;
  try {
    const q = query(
      collection(db, CHUNKS_COLLECTION),
      where('organizationId', '==', ORG_ID),
      where('fileId', '==', fileId)
    );
    const snap = await getDocs(q);
    await Promise.allSettled(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // Ignore cleanup errors if already deleted or lacking permission
  }
}
