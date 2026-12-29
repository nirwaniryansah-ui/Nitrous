import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Film,
  Link2,
  Lock,
  RotateCcw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  MAX_SAFETY_VIDEO_BYTES,
  isValidSafetyVideoUrl,
  resolveEffectiveSafetyVideo,
  resolveSafeVideoSource,
  saveSafetyVideoSettings,
  uploadSafetyVideoFile,
} from '../lib/safetyVideoService';
import {
  DEFAULT_SAFETY_VIDEO_CONFIG,
  DEFAULT_SAFETY_VIDEO_URL,
  type SystemSettings,
} from '../types/qmgp';

interface SafetyVideoManagerModalProps {
  open: boolean;
  settings?: SystemSettings | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function SafetyVideoManagerModal({
  open,
  settings,
  onClose,
  onRefresh,
}: SafetyVideoManagerModalProps) {
  const { profile, permissions } = useAuth();
  const { tr } = useLanguage();
  const isAdmin = permissions.canManageSettings;

  const currentVideo = resolveEffectiveSafetyVideo(settings);

  const [sourceMode, setSourceMode] = useState<'upload' | 'url'>('upload');
  const [title, setTitle] = useState(currentVideo.title);
  const [description, setDescription] = useState(currentVideo.description);
  const [videoUrl, setVideoUrl] = useState(currentVideo.videoUrl);
  const [storagePath, setStoragePath] = useState<string | undefined>(currentVideo.storagePath);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    if (!open) return;
    const latest = resolveEffectiveSafetyVideo(settings);
    setTitle(latest.title);
    setDescription(latest.description);
    setVideoUrl(latest.videoUrl);
    setStoragePath(latest.storagePath);
    setSourceMode(latest.videoUrl.startsWith('http') ? 'url' : 'upload');
    setErrorMsg(null);
    setSuccessMsg(null);
    setPreviewError(false);
    setUploadPct(0);
  }, [open, settings]);

  useEffect(() => {
    setPreviewError(false);
  }, [videoUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, uploading, saving, onClose]);

  if (!open || !isAdmin) return null;

  const actor = profile
    ? { uid: profile.uid, name: profile.displayName, role: profile.role }
    : null;

  const previewSource = resolveSafeVideoSource(videoUrl);
  const isUsingDefault = videoUrl.trim() === DEFAULT_SAFETY_VIDEO_URL;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (file.size > MAX_SAFETY_VIDEO_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      const maxMb = Math.round(MAX_SAFETY_VIDEO_BYTES / (1024 * 1024));
      setSourceMode('url');
      setErrorMsg(
        tr(
          `Ukuran video "${file.name}" (${mb} MB) melebihi batas unggah langsung ${maxMb} MB. Unggah ke YouTube / Google Drive lalu tempel tautannya di kolom di bawah.`,
          `视频“${file.name}”（${mb} MB）超过 ${maxMb} MB 直传上限。请上传至 YouTube / Google Drive，并在下方粘贴可访问链接。`
        )
      );
      return;
    }

    setUploadPct(0);
    setUploading(true);
    try {
      const uploaded = await uploadSafetyVideoFile(file, (pct) => setUploadPct(pct));
      setVideoUrl(uploaded.videoUrl);
      setStoragePath(uploaded.storagePath);
      if (!title.trim() || title === DEFAULT_SAFETY_VIDEO_CONFIG.title) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 120));
      }
      setSuccessMsg(
        tr(
          'Video berhasil diunggah ke cloud. Klik "Simpan Video K3" untuk menerapkannya ke Screen Saver.',
          '视频已上传至云端。点击“保存 K3 视频”即可应用到屏保模式。'
        )
      );
    } catch (err: any) {
      const rawMsg = String(err?.message || tr('Gagal mengunggah file video.', '上传视频文件失败。'));
      if (/melebihi|batas|ukuran|kapasitas|storage|size|too large/i.test(rawMsg)) {
        setSourceMode('url');
        setErrorMsg(
          tr(
            `${rawMsg} Silakan gunakan tab Tautan / URL Video untuk menempel link Google Drive / YouTube.`,
            `${rawMsg} 请使用“视频链接 / URL”标签粘贴 Google Drive / YouTube 链接。`
          )
        );
      } else {
        setErrorMsg(rawMsg);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    const trimmedUrl = videoUrl.trim();
    if (!isValidSafetyVideoUrl(trimmedUrl)) {
      setErrorMsg(
        tr(
          'URL video tidak valid. Unggah file MP4/WebM atau masukkan tautan https:// yang valid (MP4, YouTube, atau Google Drive).',
          '视频链接无效。请上传 MP4/WebM 文件，或输入有效的 https:// 链接（MP4、YouTube 或 Google Drive）。'
        )
      );
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await saveSafetyVideoSettings(
        {
          title: title.trim() || DEFAULT_SAFETY_VIDEO_CONFIG.title,
          description: description.trim(),
          videoUrl: trimmedUrl,
          ...(storagePath ? { storagePath } : {}),
          updatedByName: actor.name,
          updatedAt: new Date().toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          }),
        },
        settings || null,
        actor
      );
      setSuccessMsg(
        tr(
          'Video keselamatan K3 Screen Saver berhasil diperbarui & disinkronkan.',
          '屏保 K3 安全教育视频已更新并同步至云端。'
        )
      );
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr('Gagal menyimpan pengaturan video K3.', '保存 K3 视频设置失败。')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefault = async () => {
    if (!actor) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await saveSafetyVideoSettings(null, settings || null, actor);
      setTitle(DEFAULT_SAFETY_VIDEO_CONFIG.title);
      setDescription(DEFAULT_SAFETY_VIDEO_CONFIG.description);
      setVideoUrl(DEFAULT_SAFETY_VIDEO_CONFIG.videoUrl);
      setStoragePath(undefined);
      setSuccessMsg(
        tr(
          'Video Screen Saver dikembalikan ke video resmi Shisa Kanko Divisi QM-GP.',
          '屏保视频已恢复为官方 QM-GP 指差呼称安全教育视频。'
        )
      );
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr('Gagal mengembalikan video bawaan.', '恢复默认视频失败。')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[135] bg-slate-950/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!uploading && !saving) onClose();
      }}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-[#102A43]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              <Lock className="w-3.5 h-3.5" />
              <span>
                {tr(
                  'Khusus Administrator · Tersinkron Cloud',
                  '仅限管理员 · 云端同步'
                )}
              </span>
            </div>
            <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43] mt-0.5 flex items-center gap-2">
              <Film className="w-5 h-5 text-[#2563A6]" />
              <span>
                {tr(
                  'Kelola Video Keselamatan K3 Screen Saver',
                  '管理屏保 K3 安全教育视频'
                )}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                'Unggah video keselamatan K3 baru (MP4/WebM/MOV maks. 50 MB) atau tempel tautan YouTube / Google Drive / URL video langsung.',
                '上传新的 K3 安全教育视频（MP4/WebM/MOV 最大 50 MB），或粘贴 YouTube / Google Drive / 视频直链。'
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={uploading || saving}
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer disabled:opacity-40"
            aria-label={tr('Tutup pengelola video K3', '关闭 K3 视频管理器')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {successMsg}
            </div>
          )}

          {/* Live Video Preview */}
          <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 aspect-video relative">
            {previewSource.kind === 'iframe' ? (
              <iframe
                src={previewSource.src}
                title={title || 'Pratinjau Video K3'}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; fullscreen"
                allowFullScreen
              />
            ) : previewError ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-6 text-center bg-slate-900 text-slate-200">
                <AlertTriangle className="w-8 h-8 text-amber-400" />
                <div className="text-sm font-semibold text-white">
                  {tr(
                    'Pratinjau video gagal dimuat atau format tidak didukung browser.',
                    '视频预览加载失败或浏览器不支持该格式。'
                  )}
                </div>
                <p className="text-xs text-slate-400 max-w-md">
                  {tr(
                    'Pastikan file berformat MP4 (H.264)/WebM, tautan dapat diakses publik, atau unggah ulang video.',
                    '请确认文件为 MP4 (H.264)/WebM 格式、链接可公开访问，或重新上传视频。'
                  )}
                </p>
                {!isUsingDefault && (
                  <button
                    type="button"
                    disabled={uploading || saving}
                    onClick={handleRestoreDefault}
                    className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{tr('Pakai Video Default', '使用默认视频')}</span>
                  </button>
                )}
              </div>
            ) : (
              <video
                key={previewSource.src}
                src={previewSource.src}
                controls
                playsInline
                preload="metadata"
                onError={() => setPreviewError(true)}
                onLoadedMetadata={() => setPreviewError(false)}
                className="w-full h-full object-contain bg-black"
              />
            )}
          </div>

          {/* Source Switcher */}
          <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-1 rounded-lg bg-slate-200/80">
                <button
                  type="button"
                  onClick={() => setSourceMode('upload')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    sourceMode === 'upload'
                      ? 'bg-white text-[#102A43] shadow-sm'
                      : 'text-slate-600 hover:text-[#102A43]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{tr('Unggah File Video', '上传视频文件')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('url')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    sourceMode === 'url'
                      ? 'bg-white text-[#102A43] shadow-sm'
                      : 'text-slate-600 hover:text-[#102A43]'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{tr('Tautan / URL Video', '视频链接 / URL')}</span>
                </button>
              </div>

              {!isUsingDefault && (
                <button
                  type="button"
                  disabled={uploading || saving}
                  onClick={handleRestoreDefault}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563A6] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {tr('Kembalikan Video Default (Shisa Kanko)', '恢复默认指差呼称视频')}
                  </span>
                </button>
              )}
            </div>

            {sourceMode === 'upload' ? (
              <div className="space-y-2.5">
                <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 border-dashed border-slate-300 bg-white hover:border-[#2563A6] hover:bg-sky-50/40 text-xs font-semibold text-[#102A43] cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#2563A6]" />
                  <span>
                    {uploading
                      ? `${tr('Mengunggah ke cloud...', '正在上传至云端...')} ${uploadPct}%`
                      : tr(
                          `Pilih File Video (MP4 / WebM / MOV, maks. ${Math.round(MAX_SAFETY_VIDEO_BYTES / (1024 * 1024))} MB)`,
                          `选择视频文件（MP4 / WebM / MOV，最大 ${Math.round(MAX_SAFETY_VIDEO_BYTES / (1024 * 1024))} MB）`
                        )}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                    disabled={uploading || saving}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                {uploading && (
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[#2563A6] transition-all duration-200"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                )}

                <div className="text-[11px] text-slate-500">
                  {isUsingDefault
                    ? tr(
                        'Aktif saat ini: Video resmi bawaan Shisa Kanko Divisi QM-GP (9 poin keselamatan stockpile & gudang).',
                        '当前启用：官方内置 QM-GP 部门指差呼称 K3 安全视频（9 项堆场与仓库安全要点）。'
                      )
                    : `${tr('Sumber video aktif:', '当前视频来源：')} ${videoUrl.slice(0, 72)}${videoUrl.length > 72 ? '...' : ''}`}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-600">
                  {tr(
                    'URL Video (Link langsung .mp4/.webm, YouTube, atau Google Drive)',
                    '视频链接（.mp4/.webm 直链、YouTube 或 Google Drive 链接）'
                  )}
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={videoUrl}
                  onChange={(e) => {
                    setVideoUrl(e.target.value);
                    setStoragePath(undefined);
                  }}
                  placeholder="https://www.youtube.com/watch?v=... atau https://.../video-k3.mp4"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#2563A6]"
                />
                <p className="text-[11px] text-slate-500">
                  {tr(
                    'Pastikan video Google Drive / YouTube disetel dapat diakses (publik / tidak dibatasi).',
                    '请确保 Google Drive / YouTube 视频已开启可访问权限。'
                  )}
                </p>
              </div>
            )}
          </div>

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 gap-3.5">
            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Judul Video Keselamatan K3 *', 'K3 安全教育视频标题 *')}
              </span>
              <input
                type="text"
                maxLength={150}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={DEFAULT_SAFETY_VIDEO_CONFIG.title}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#2563A6]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Deskripsi / Catatan Singkat', '简短说明 / 提示')}
              </span>
              <textarea
                rows={2}
                maxLength={400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={DEFAULT_SAFETY_VIDEO_CONFIG.description}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#2563A6]"
              />
            </label>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <div className="text-[11px] text-slate-400">
              {tr('Terakhir diperbarui oleh', '最后更新者')}:{' '}
              <span className="font-medium text-slate-600">{currentVideo.updatedByName}</span> ·{' '}
              {currentVideo.updatedAt}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={uploading || saving}
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                {tr('Tutup', '关闭')}
              </button>
              <button
                type="submit"
                disabled={uploading || saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3d5e] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? tr('Menyimpan...', '保存中...')
                    : tr('Simpan Video K3', '保存 K3 视频')}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
