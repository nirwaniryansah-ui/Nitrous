import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Lock,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  addCollagePhoto,
  compressCollagePhotoToDataUrl,
  deleteCollagePhoto,
  resolveEffectiveCollagePhotos,
  seedDefaultCollagePresets,
  updateCollagePhotoMeta,
} from '../lib/collageService';
import { DEFAULT_COLLAGE_PRESETS, type CollagePhoto } from '../types/qmgp';

interface CollageGallerySectionProps {
  photos: CollagePhoto[];
  isAdmin: boolean;
  onOpenManager: () => void;
  onOpenSafetyVideoManager?: () => void;
  onOpenScreenSaver?: () => void;
}

export function CollageGallerySection({
  photos,
  isAdmin,
  onOpenManager,
  onOpenSafetyVideoManager,
  onOpenScreenSaver,
}: CollageGallerySectionProps) {
  const { tr, collageText } = useLanguage();
  const effectivePhotos = resolveEffectiveCollagePhotos(photos);
  const displayPhotos = effectivePhotos.slice(0, 6);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  return (
    <section className="bg-white/95 border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563A6]">
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{tr('Galeri Visual & Screen Saver Divisi', '部门视觉画廊与屏保')}</span>
          </div>
          <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43] mt-0.5">
            {tr(
              'Kolase Foto Aktivitas & Area Kerja Divisi QM-GP',
              'QM-GP 部门工作与现场照片拼图'
            )}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Menampilkan dokumentasi pilihan pada halaman utama dan mode Screen Saver.',
              '在主页与屏保模式中展示精选部门活动与现场照片。'
            )}
            {!isAdmin &&
              tr(
                ' (Perubahan hanya dapat dilakukan oleh Administrator)',
                '（仅管理员可修改）'
              )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenScreenSaver && (
            <button
              type="button"
              onClick={onOpenScreenSaver}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#102A43] transition-colors cursor-pointer min-h-[38px]"
            >
              <Monitor className="w-3.5 h-3.5 text-[#2563A6]" />
              <span>{tr('Tampilkan Screen Saver', '打开屏保展示')}</span>
            </button>
          )}
          {isAdmin && onOpenSafetyVideoManager && (
            <button
              type="button"
              onClick={onOpenSafetyVideoManager}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-600/40 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-900 transition-colors cursor-pointer min-h-[38px]"
            >
              <Film className="w-3.5 h-3.5 text-emerald-700" />
              <span>{tr('Video K3', 'K3 视频')}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenManager}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3d5e] text-white text-xs font-semibold transition-colors cursor-pointer min-h-[38px]"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{tr('Atur Kolase Foto', '管理照片拼图')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Editorial Asymmetric Collage Grid */}
      <div
        className={
          displayPhotos.length === 6
            ? 'grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4'
            : 'grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 auto-rows-[150px] sm:auto-rows-[175px]'
        }
      >
        {displayPhotos.map((photo, idx) => {
          const isSixLayout = displayPhotos.length === 6;
          const isHeroPair = isSixLayout && idx < 2;
          const isLead = !isSixLayout && idx === 0;
          const isWide = displayPhotos.length === 3 && idx === 2;
          const spanClass = isHeroPair
            ? 'col-span-2 h-[200px] sm:h-[235px] lg:h-[245px]'
            : isSixLayout
            ? 'col-span-1 h-[150px] sm:h-[175px]'
            : isLead
            ? 'col-span-2 row-span-2'
            : isWide
            ? 'col-span-2'
            : 'col-span-1 row-span-1';

          return (
            <button
              key={photo.id || `${photo.imageUrl}-${idx}`}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className={`group relative rounded-xl overflow-hidden border border-slate-200 bg-[#102A43] text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#2563A6] ${spanClass}`}
            >
              <img
                src={photo.imageUrl}
                alt={collageText(photo.title)}
                loading="lazy"
                className="w-full h-full object-cover object-[center_22%] transition-transform duration-500 group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4 text-white">
                <div
                  className={`font-display font-bold leading-snug ${
                    isLead || isHeroPair ? 'text-sm sm:text-lg' : 'text-xs sm:text-sm'
                  }`}
                >
                  {collageText(photo.title)}
                </div>
                {photo.caption && (
                  <p
                    className={`text-slate-200 mt-0.5 leading-snug ${
                      isLead || isHeroPair
                        ? 'text-xs line-clamp-2'
                        : 'text-[11px] line-clamp-1 hidden sm:block'
                    }`}
                  >
                    {collageText(photo.caption)}
                  </p>
                )}
              </div>
              {idx === displayPhotos.length - 1 && effectivePhotos.length > displayPhotos.length && (
                <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md bg-slate-950/75 text-white text-[11px] font-semibold">
                  +{effectivePhotos.length - displayPhotos.length}{' '}
                  {tr('Foto Lainnya', '张更多照片')}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {lightboxIndex !== null && (
        <CollageLightboxModal
          photos={effectivePhotos}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </section>
  );
}

interface CollageLightboxModalProps {
  photos: CollagePhoto[];
  initialIndex: number;
  onClose: () => void;
}

export function CollageLightboxModal({
  photos,
  initialIndex,
  onClose,
}: CollageLightboxModalProps) {
  const { tr, collageText } = useLanguage();
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % photos.length);
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photos.length, onClose]);

  const current = photos[index];
  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/90 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="relative max-w-5xl w-full flex flex-col items-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between text-white text-xs sm:text-sm">
          <div className="min-w-0">
            <div className="font-display font-bold truncate">{collageText(current.title)}</div>
            {current.caption && (
              <div className="text-slate-300 text-xs truncate">{collageText(current.caption)}</div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-4">
            <span className="font-mono text-slate-300">
              {index + 1} / {photos.length}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label={tr('Tutup pratinjau', '关闭预览')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="relative w-full max-h-[75vh] flex items-center justify-center rounded-xl overflow-hidden bg-slate-900 border border-white/15">
          <img
            src={current.imageUrl}
            alt={collageText(current.title)}
            className="max-h-[75vh] w-auto object-contain"
          />
          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex((i) => (i - 1 + photos.length) % photos.length)}
                className="absolute left-3 p-2.5 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white cursor-pointer"
                aria-label={tr('Foto sebelumnya', '上一张')}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((i) => (i + 1) % photos.length)}
                className="absolute right-3 p-2.5 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white cursor-pointer"
                aria-label={tr('Foto berikutnya', '下一张')}
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface CollageManagerModalProps {
  open: boolean;
  photos: CollagePhoto[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function CollageManagerModal({
  open,
  photos,
  onClose,
  onRefresh,
}: CollageManagerModalProps) {
  const { profile, permissions } = useAuth();
  const { tr, collageText } = useLanguage();
  const isAdmin = permissions.canManageSettings;

  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!open || !isAdmin) return null;

  const actor = profile
    ? { uid: profile.uid, name: profile.displayName, role: profile.role }
    : null;

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const compressed = await compressCollagePhotoToDataUrl(file);
      setPreviewDataUrl(compressed);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses file foto.');
    }
  };

  const handleAddPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !previewDataUrl) {
      setErrorMsg('Pilih foto dari perangkat atau pilih salah satu foto preset terlebih dahulu.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const maxOrder = photos.reduce((m, p) => Math.max(m, p.sortOrder ?? 0), -1);
      await addCollagePhoto(
        {
          title: title.trim() || 'Dokumentasi Divisi QM-GP',
          caption: caption.trim(),
          imageUrl: previewDataUrl,
          sortOrder: maxOrder + 1,
        },
        actor
      );
      setTitle('');
      setCaption('');
      setPreviewDataUrl('');
      setSuccessMsg('Foto berhasil ditambahkan ke kolase & screen saver.');
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menambahkan foto kolase.');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (!actor) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await seedDefaultCollagePresets(actor);
      setSuccessMsg(`${DEFAULT_COLLAGE_PRESETS.length} foto kolase standar berhasil dimuat.`);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat foto standar.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (item: CollagePhoto) => {
    if (!actor || !item.id) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await updateCollagePhotoMeta(
        item.id,
        { title: editTitle.trim(), caption: editCaption.trim() },
        actor
      );
      setEditingId(null);
      setSuccessMsg('Judul & keterangan foto diperbarui.');
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memperbarui foto.');
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    if (!actor) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= photos.length) return;
    const a = photos[index];
    const b = photos[targetIdx];
    if (!a.id || !b.id) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const orderA = a.sortOrder ?? index;
      const orderB = b.sortOrder ?? targetIdx;
      const resolvedA = orderA === orderB ? index : orderA;
      const resolvedB = orderA === orderB ? targetIdx : orderB;
      await Promise.all([
        updateCollagePhotoMeta(a.id, { sortOrder: resolvedB }, actor),
        updateCollagePhotoMeta(b.id, { sortOrder: resolvedA }, actor),
      ]);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengubah urutan foto.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: CollagePhoto) => {
    if (!actor || !item.id) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteCollagePhoto(item.id, item.title, actor);
      setConfirmDeleteId(null);
      setSuccessMsg(`Foto "${item.title}" dihapus dari kolase.`);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus foto.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#2563A6]">
              <Lock className="w-3.5 h-3.5" />
              <span>
                {tr(
                  'Khusus Administrator · Tersinkron Cloud',
                  '仅限管理员 · 云端同步'
                )}
              </span>
            </div>
            <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43] mt-0.5">
              {tr(
                'Kelola Kolase Foto & Galeri Screen Saver',
                '管理照片拼贴与屏保画廊'
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                'Tambahkan, beri judul, atur urutan, atau hapus foto yang tampil pada halaman utama dan mode Screen Saver.',
                '添加、编辑标题、调整顺序或删除显示在首页及屏保模式中的照片。'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            aria-label={tr('Tutup pengelola kolase', '关闭拼贴管理器')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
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

          {/* Add New Photo Form */}
          <form
            onSubmit={handleAddPhoto}
            className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#2563A6]" />
                <span>{tr('Tambah Foto Baru ke Kolase', '向拼图添加新照片')}</span>
              </h4>
              {photos.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSeedDefaults}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563A6] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {tr(
                      `Simpan ${DEFAULT_COLLAGE_PRESETS.length} Foto Default`,
                      `载入 ${DEFAULT_COLLAGE_PRESETS.length} 张默认照片`
                    )}
                  </span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-5 space-y-2">
                <div className="relative h-36 rounded-lg overflow-hidden border border-dashed border-slate-300 bg-white flex items-center justify-center">
                  {previewDataUrl ? (
                    <img
                      src={previewDataUrl}
                      alt={tr('Pratinjau foto kolase', '拼图照片预览')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-xs text-slate-400 p-4">
                      <ImageIcon className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                      <span>{tr('Belum ada foto dipilih', '尚未选择照片')}</span>
                    </div>
                  )}
                </div>
                <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#102A43] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#2563A6]" />
                  <span>{tr('Unggah Foto dari Perangkat', '从设备上传照片')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSelectFile}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="md:col-span-7 space-y-3">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    {tr('Judul Foto *', '照片标题 *')}
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={tr(
                      'Contoh: Apel Pagi Keselamatan Grup A',
                      '例如：A 组早班安全交底会'
                    )}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    required
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    {tr('Keterangan Singkat (Opsional)', '简短说明（选填）')}
                  </span>
                  <input
                    type="text"
                    maxLength={300}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder={tr(
                      'Contoh: Dokumentasi kegiatan pemeriksaan slab baja di area G6',
                      '例如：G6 区域钢坯质量检验活动记录'
                    )}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-slate-500">
                    {tr('Atau pilih cepat dari foto preset resmi:', '或快速选择官方预设照片：')}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {DEFAULT_COLLAGE_PRESETS.map((preset) => (
                      <button
                        key={preset.imageUrl}
                        type="button"
                        onClick={() => {
                          setPreviewDataUrl(preset.imageUrl);
                          setTitle(preset.title);
                          setCaption(preset.caption);
                        }}
                        className={`rounded-lg overflow-hidden border bg-white text-left p-0.5 transition-colors cursor-pointer ${
                          previewDataUrl === preset.imageUrl
                            ? 'border-[#2563A6] ring-1 ring-[#2563A6]'
                            : 'border-slate-200 hover:border-slate-400'
                        }`}
                        title={collageText(preset.title)}
                      >
                        <img
                          src={preset.imageUrl}
                          alt={collageText(preset.title)}
                          className="w-full h-12 object-cover object-[center_20%] rounded"
                        />
                        <div className="px-1 py-1 text-[10px] font-medium text-slate-700 truncate">
                          {collageText(preset.title)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={busy || !previewDataUrl}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {busy
                        ? tr('Menyimpan...', '保存中...')
                        : tr('Tambahkan ke Kolase', '添加至拼图')}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Existing Photos List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-sm text-[#102A43]">
                {tr('Daftar Foto Aktif', '当前启用照片列表')} ({photos.length})
              </h4>
              {photos.length === 0 && (
                <span className="text-[11px] text-slate-500">
                  {tr(
                    `Saat ini menampilkan ${DEFAULT_COLLAGE_PRESETS.length} foto default bawaan aplikasi.`,
                    `当前显示系统内置的 ${DEFAULT_COLLAGE_PRESETS.length} 张默认照片。`
                  )}
                </span>
              )}
            </div>

            {photos.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500">
                {tr(
                  `Belum ada foto kustom tersimpan. Unggah foto baru di atas atau klik "Simpan ${DEFAULT_COLLAGE_PRESETS.length} Foto Default" untuk mulai mengatur urutan dan keterangan.`,
                  `尚未保存自定义照片。请在上方上传新照片，或点击“载入 ${DEFAULT_COLLAGE_PRESETS.length} 张默认照片”以开始调整顺序和说明。`
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {photos.map((item, idx) => {
                  const isEditing = editingId === item.id;
                  const isConfirmDelete = confirmDeleteId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <img
                        src={item.imageUrl}
                        alt={collageText(item.title)}
                        className="w-full sm:w-28 h-20 rounded-lg object-cover shrink-0 border border-slate-200"
                      />

                      <div className="flex-1 min-w-0">
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              maxLength={120}
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                            />
                            <input
                              type="text"
                              maxLength={300}
                              value={editCaption}
                              onChange={(e) => setEditCaption(e.target.value)}
                              placeholder={tr('Keterangan singkat...', '简短说明...')}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSaveEdit(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
                              >
                                <Save className="w-3 h-3" />
                                <span>{tr('Simpan', '保存')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-2.5 py-1 rounded border border-slate-300 text-xs text-slate-600 cursor-pointer"
                              >
                                {tr('Batal', '取消')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="font-semibold text-sm text-[#102A43] truncate">
                              {idx + 1}. {collageText(item.title)}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                              {item.caption
                                ? collageText(item.caption)
                                : tr('Tanpa keterangan tambahan', '无附加说明')}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                              {tr('Diunggah oleh', '上传者')} {item.createdByName}
                            </div>
                          </>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy || idx === 0}
                            onClick={() => handleMove(idx, -1)}
                            className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title={tr('Geser naik', '上移')}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || idx === photos.length - 1}
                            onClick={() => handleMove(idx, 1)}
                            className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title={tr('Geser turun', '下移')}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingId(item.id || null);
                              setEditTitle(item.title);
                              setEditCaption(item.caption || '');
                            }}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
                          >
                            {tr('Ubah', '编辑')}
                          </button>
                          {isConfirmDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDelete(item)}
                                className="px-2.5 py-1.5 rounded-md bg-red-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                {tr('Hapus', '确认删除')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-md border border-slate-200 text-xs text-slate-600 cursor-pointer"
                              >
                                {tr('Batal', '取消')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(item.id || null)}
                              className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                              title={tr('Hapus foto', '删除照片')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1a3d5e] cursor-pointer"
          >
            {tr('Selesai', '完成')}
          </button>
        </div>
      </div>
    </div>
  );
}
