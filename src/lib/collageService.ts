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
  DEFAULT_COLLAGE_PRESETS,
  ORG_ID,
  generateDocId,
  sanitizeText,
  type CollagePhoto,
} from '../types/qmgp';

interface ActorInfo {
  uid: string;
  name: string;
  role: string;
}

const MAX_COLLAGE_IMAGE_LENGTH = 260000;

async function compressFileToDataUrl(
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

export async function compressCollagePhotoToDataUrl(file: File): Promise<string> {
  let result = await compressFileToDataUrl(file, 1440, 0.78);
  if (result.length > MAX_COLLAGE_IMAGE_LENGTH) {
    result = await compressFileToDataUrl(file, 1280, 0.68);
  }
  if (result.length > MAX_COLLAGE_IMAGE_LENGTH) {
    result = await compressFileToDataUrl(file, 1024, 0.6);
  }
  if (result.length > MAX_COLLAGE_IMAGE_LENGTH) {
    result = await compressFileToDataUrl(file, 840, 0.52);
  }
  if (result.length > 340000) {
    throw new Error(
      'Ukuran foto masih terlalu besar setelah kompresi. Pilih gambar yang lebih ringan.'
    );
  }
  return result;
}

function sortCollagePhotos(items: CollagePhoto[]): CollagePhoto[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (a.title || '').localeCompare(b.title || '');
  });
}

export function resolveCollageNoticeDetail(photo: CollagePhoto): string {
  const custom = photo.noticeDetail?.trim();
  if (custom) return custom;
  const matchedPreset = DEFAULT_COLLAGE_PRESETS.find(
    (p) => p.imageUrl === photo.imageUrl || p.title.toLowerCase() === (photo.title || '').toLowerCase()
  );
  if (matchedPreset?.noticeDetail) return matchedPreset.noticeDetail;
  if (photo.caption?.trim()) {
    return `${photo.caption.trim()}\n\nDokumentasi ini dipublikasikan pada papan kolase foto digital Divisi QM-GP PT. TTRI sebagai referensi informasi, koordinasi kerja, serta pengingat standar mutu dan keselamatan kerja (K3) bagi seluruh anggota tim.`;
  }
  return 'Dokumentasi aktivitas dan area kerja Divisi QM-GP PT. TTRI. Administrator dapat menambahkan penjelasan pemberitahuan khusus untuk foto ini melalui menu Kelola Kolase Foto.';
}

export function resolveEffectiveCollagePhotos(photos: CollagePhoto[]): CollagePhoto[] {
  if (photos.length > 0) return sortCollagePhotos(photos);
  return DEFAULT_COLLAGE_PRESETS.map((p, idx) => ({
    id: `preset-${idx}`,
    organizationId: ORG_ID,
    title: p.title,
    caption: p.caption,
    noticeDetail: p.noticeDetail,
    imageUrl: p.imageUrl,
    sortOrder: idx,
    createdBy: 'system',
    createdByName: 'Divisi QM-GP',
  }));
}

export async function listCollagePhotos(): Promise<CollagePhoto[]> {
  try {
    const q = query(
      collection(db, 'collage_photos'),
      where('organizationId', '==', ORG_ID),
      limit(30)
    );
    const snap = await getDocs(q);
    return sortCollagePhotos(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as CollagePhoto) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'collage_photos');
  }
}

export function subscribeCollagePhotos(
  onData: (items: CollagePhoto[]) => void
): () => void {
  const q = query(
    collection(db, 'collage_photos'),
    where('organizationId', '==', ORG_ID),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        sortCollagePhotos(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as CollagePhoto) }))
        )
      );
    },
    (err) => {
      console.warn('Collage subscription warning:', err);
    }
  );
}

export async function addCollagePhoto(
  input: {
    title: string;
    caption?: string;
    noticeDetail?: string;
    imageUrl: string;
    sortOrder: number;
  },
  actor: ActorInfo
): Promise<CollagePhoto> {
  const id = generateDocId('clg');
  const title = sanitizeText(input.title, 120);
  const caption = input.caption ? sanitizeText(input.caption, 300) : '';
  const noticeDetail = input.noticeDetail ? sanitizeText(input.noticeDetail, 1500) : '';
  const payload = {
    organizationId: ORG_ID,
    title: title || 'Dokumentasi Divisi QM-GP',
    ...(caption ? { caption } : {}),
    ...(noticeDetail ? { noticeDetail } : {}),
    imageUrl: input.imageUrl,
    sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder))),
    createdBy: actor.uid,
    createdByName: sanitizeText(actor.name, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'collage_photos', id), payload);
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'CREATE',
      module: 'Kolase Foto & Screen Saver',
      targetId: id,
      details: `Menambahkan foto kolase "${payload.title}"`,
    });
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `collage_photos/${id}`);
  }
}

export async function updateCollagePhotoMeta(
  photoId: string,
  patch: { title?: string; caption?: string; noticeDetail?: string; sortOrder?: number },
  actor: ActorInfo
): Promise<void> {
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) {
    updateData.title = sanitizeText(patch.title, 120) || 'Dokumentasi Divisi QM-GP';
  }
  if (patch.caption !== undefined) {
    updateData.caption = sanitizeText(patch.caption, 300);
  }
  if (patch.noticeDetail !== undefined) {
    updateData.noticeDetail = sanitizeText(patch.noticeDetail, 1500);
  }
  if (patch.sortOrder !== undefined) {
    updateData.sortOrder = Math.max(0, Math.min(1000, Math.round(patch.sortOrder)));
  }

  try {
    await updateDoc(doc(db, 'collage_photos', photoId), updateData);
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'UPDATE',
      module: 'Kolase Foto & Screen Saver',
      targetId: photoId,
      details: `Memperbarui detail/urutan foto kolase "${patch.title || photoId}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `collage_photos/${photoId}`);
  }
}

export async function deleteCollagePhoto(
  photoId: string,
  title: string,
  actor: ActorInfo
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'collage_photos', photoId));
    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: 'DELETE',
      module: 'Kolase Foto & Screen Saver',
      targetId: photoId,
      details: `Menghapus foto kolase "${title}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `collage_photos/${photoId}`);
  }
}

export async function seedDefaultCollagePresets(actor: ActorInfo): Promise<void> {
  for (let i = 0; i < DEFAULT_COLLAGE_PRESETS.length; i++) {
    const preset = DEFAULT_COLLAGE_PRESETS[i];
    await addCollagePhoto(
      {
        title: preset.title,
        caption: preset.caption,
        noticeDetail: preset.noticeDetail,
        imageUrl: preset.imageUrl,
        sortOrder: i,
      },
      actor
    );
  }
}
