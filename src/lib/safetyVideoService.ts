import { deleteField, doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { recordActivityLog, saveSystemSettings } from './dbService';
import {
  DEFAULT_AUTHORITY_MATRIX,
  DEFAULT_LOCATIONS,
  DEFAULT_SAFETY_VIDEO_CONFIG,
  DIVISION_CODE,
  ORG_ID,
  sanitizeText,
  type SafetyVideoConfig,
  type SystemSettings,
  type UserRole,
} from '../types/qmgp';

export const MAX_SAFETY_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB (matches storage.rules)

export interface ResolvedVideoSource {
  kind: 'video' | 'iframe';
  src: string;
}

export function isValidSafetyVideoUrl(rawUrl: string): boolean {
  const url = rawUrl.trim();
  if (!url || url.length > 1000) return false;
  return /^(\/assets\/|https:\/\/|http:\/\/).+$/i.test(url);
}

/**
 * Safely converts a video URL into either a direct HTML5 video URL
 * or a sandboxed YouTube / Google Drive embed URL.
 */
export function resolveSafeVideoSource(rawUrl: string): ResolvedVideoSource {
  const trimmed = (rawUrl || '').trim();
  if (!isValidSafetyVideoUrl(trimmed)) {
    return { kind: 'video', src: DEFAULT_SAFETY_VIDEO_CONFIG.videoUrl };
  }

  // Local bundled asset
  if (trimmed.startsWith('/assets/')) {
    return { kind: 'video', src: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    // YouTube links -> privacy-enhanced embed
    if (host === 'youtu.be') {
      const videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'iframe',
          src: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`,
        };
      }
    }
    if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
      const pathParts = parsed.pathname.split('/').filter(Boolean);
      let videoId = parsed.searchParams.get('v') || '';
      if (!videoId && (pathParts[0] === 'embed' || pathParts[0] === 'shorts')) {
        videoId = pathParts[1] || '';
      }
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'iframe',
          src: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`,
        };
      }
    }

    // Google Drive file link -> preview embed
    if (host === 'drive.google.com') {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      const idParam = parsed.searchParams.get('id');
      const fileId = fileMatch?.[1] || idParam || '';
      if (fileId && /^[a-zA-Z0-9_-]{10,80}$/.test(fileId)) {
        return {
          kind: 'iframe',
          src: `https://drive.google.com/file/d/${fileId}/preview`,
        };
      }
    }
  } catch {
    return { kind: 'video', src: DEFAULT_SAFETY_VIDEO_CONFIG.videoUrl };
  }

  return { kind: 'video', src: trimmed };
}

export function resolveEffectiveSafetyVideo(
  settings?: SystemSettings | null
): SafetyVideoConfig {
  const custom = settings?.safetyVideo;
  if (custom?.videoUrl && isValidSafetyVideoUrl(custom.videoUrl)) {
    return custom;
  }
  return DEFAULT_SAFETY_VIDEO_CONFIG;
}

export async function uploadSafetyVideoFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ videoUrl: string; storagePath: string }> {
  const isVideoMime =
    file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
  if (!isVideoMime) {
    throw new Error('Format file harus berupa video (MP4, WebM, atau MOV).');
  }
  if (file.size > MAX_SAFETY_VIDEO_BYTES) {
    throw new Error(
      `Ukuran video ${(file.size / (1024 * 1024)).toFixed(1)} MB melebihi batas maksimal 25 MB. Kompres video terlebih dahulu atau gunakan tautan YouTube / Google Drive.`
    );
  }

  const safeName = (sanitizeText(file.name, 120) || 'safety_video.mp4')
    .replace(/[^\w.\-]+/g, '_')
    .replace(/_+/g, '_');
  const storagePath = `qmgp_documents/safety_videos/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<{ videoUrl: string; storagePath: string }>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'video/mp4',
    });

    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => {
        reject(
          new Error(
            err?.message ||
              'Gagal mengunggah video ke cloud storage. Anda juga dapat menggunakan tautan URL video (MP4 / YouTube / Google Drive).'
          )
        );
      },
      async () => {
        try {
          const videoUrl = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve({ videoUrl, storagePath });
        } catch (urlErr: any) {
          reject(new Error(urlErr?.message || 'Gagal memperoleh URL video dari cloud storage.'));
        }
      }
    );
  });
}

export async function deleteSafetyVideoStorageObject(storagePath?: string): Promise<void> {
  if (!storagePath || !storagePath.startsWith('qmgp_documents/safety_videos/')) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore cleanup errors if object was already removed
  }
}

export async function saveSafetyVideoSettings(
  video: SafetyVideoConfig | null,
  currentSettings: SystemSettings | null,
  actor: { uid: string; name: string; role: UserRole }
): Promise<void> {
  if (actor.role !== 'Administrator') {
    throw new Error('Hanya Administrator yang dapat mengubah video keselamatan K3 Screen Saver.');
  }

  const prevStoragePath = currentSettings?.safetyVideo?.storagePath;

  let cleanVideo: SafetyVideoConfig | null = null;
  if (video) {
    const url = video.videoUrl.trim();
    if (!isValidSafetyVideoUrl(url)) {
      throw new Error(
        'URL video tidak valid. Gunakan tautan https://, http://, atau unggah file video MP4/WebM.'
      );
    }
    cleanVideo = {
      title: sanitizeText(video.title, 150) || DEFAULT_SAFETY_VIDEO_CONFIG.title,
      description: sanitizeText(video.description, 400),
      videoUrl: url,
      ...(video.storagePath ? { storagePath: sanitizeText(video.storagePath, 300) } : {}),
      updatedByName: sanitizeText(actor.name, 120) || 'Administrator',
      updatedAt: new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
    };
  }

  try {
    const docRef = doc(db, 'settings', 'qmgp_main');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        safetyVideo: cleanVideo ?? deleteField(),
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await saveSystemSettings(
        {
          organizationId: ORG_ID,
          companyName: currentSettings?.companyName || 'PT. TTRI',
          department: currentSettings?.department || 'Quality Management Department',
          division: currentSettings?.division || DIVISION_CODE,
          authorityMatrix: currentSettings?.authorityMatrix || DEFAULT_AUTHORITY_MATRIX,
          locations: currentSettings?.locations || DEFAULT_LOCATIONS,
          ...(currentSettings?.brandTitle ? { brandTitle: currentSettings.brandTitle } : {}),
          ...(currentSettings?.logoUrl ? { logoUrl: currentSettings.logoUrl } : {}),
          ...(currentSettings?.dashboardBgUrl
            ? { dashboardBgUrl: currentSettings.dashboardBgUrl }
            : {}),
          ...(currentSettings?.madingBulletin
            ? { madingBulletin: currentSettings.madingBulletin }
            : {}),
          ...(cleanVideo ? { safetyVideo: cleanVideo } : {}),
        },
        actor
      );
    }

    await recordActivityLog({
      userId: actor.uid,
      userName: actor.name,
      userRole: actor.role,
      action: cleanVideo ? 'UPDATE' : 'DELETE',
      module: 'Video Keselamatan K3 Screen Saver',
      targetId: 'qmgp_main',
      details: cleanVideo
        ? `Memperbarui video K3 Screen Saver "${cleanVideo.title}"`
        : 'Mengembalikan video K3 Screen Saver ke video bawaan Shisa Kanko',
    });

    if (prevStoragePath && prevStoragePath !== cleanVideo?.storagePath) {
      await deleteSafetyVideoStorageObject(prevStoragePath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/qmgp_main');
  }
}
