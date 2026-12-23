import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  Lock,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  addCollagePhoto,
  compressCollagePhotoToDataUrl,
  deleteCollagePhoto,
  resolveCollageNoticeDetail,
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
              'Klik salah satu foto untuk langsung membuka Dashboard Pemberitahuan dan penjelasan lengkapnya.',
              '点击任意照片即可直接进入通知看板查看该照片的详细说明。'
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
              <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/65 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity backdrop-blur-xs">
                <Bell className="w-3 h-3 text-sky-300" />
                <span>{tr('Lihat Pemberitahuan', '查看通知说明')}</span>
              </div>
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
        <CollageNoticeDashboardModal
          photos={effectivePhotos}
          initialIndex={lightboxIndex}
          isAdmin={isAdmin}
          onClose={() => setLightboxIndex(null)}
          onOpenManager={() => {
            setLightboxIndex(null);
            onOpenManager();
          }}
        />
      )}
    </section>
  );
}

interface CollageNoticeDashboardModalProps {
  photos: CollagePhoto[];
  initialIndex: number;
  isAdmin?: boolean;
  onClose: () => void;
  onOpenManager?: () => void;
}

export function CollageNoticeDashboardModal({
  photos,
  initialIndex,
  isAdmin = false,
  onClose,
  onOpenManager,
}: CollageNoticeDashboardModalProps) {
  const { tr, collageText } = useLanguage();
  const safeInitial = photos.length > 0 ? Math.max(0, Math.min(initialIndex, photos.length - 1)) : 0;
  const [index, setIndex] = useState(safeInitial);

  useEffect(() => {
    setIndex(safeInitial);
  }, [safeInitial]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        e.stopPropagation();
        setIndex((i) => (i + 1) % photos.length);
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        e.stopPropagation();
        setIndex((i) => (i - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [photos.length, onClose]);

  const current = photos[index];
  if (!current) return null;

  const isPresetItem = Boolean(current.id?.startsWith('preset-'));
  const hasCustomDetail = Boolean(current.noticeDetail?.trim()) && !isPresetItem;
  const noticeExplanation = resolveCollageNoticeDetail(current);
  const customCount = photos.filter(
    (p) => Boolean(p.noticeDetail?.trim()) && !p.id?.startsWith('preset-')
  ).length;

  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={tr('Dashboard Pemberitahuan Kolase Foto', '照片拼图通知看板')}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="relative max-w-6xl w-full max-h-[92vh] bg-slate-50 border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dashboard Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#102A43] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                {tr(
                  'Pemberitahuan Resmi · Divisi QM-GP PT. TTRI',
                  '官方通知 · PT. TTRI QM-GP 部门'
                )}
              </div>
              <h3 className="font-display font-bold text-base sm:text-lg leading-tight truncate">
                {tr('Dashboard Pemberitahuan Kolase Foto', '照片拼图通知看板')}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && onOpenManager && (
              <button
                type="button"
                onClick={onOpenManager}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5 text-sky-300" />
                <span>{tr('Kelola Pemberitahuan', '管理通知内容')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              aria-label={tr('Tutup dashboard pemberitahuan', '关闭通知看板')}
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">{tr('Tutup', '关闭')}</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="px-5 sm:px-6 py-3 bg-white border-b border-slate-200 grid grid-cols-3 gap-3 shrink-0">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-100 text-[#2563A6] flex items-center justify-center shrink-0 hidden sm:flex">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">
                {tr('Total Pemberitahuan', '通知总数')}
              </div>
              <div className="font-display font-bold text-sm sm:text-base text-[#102A43] tabular-nums">
                {photos.length} {tr('Foto', '张')}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 hidden sm:flex">
              <Info className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">
                {tr('Sedang Dibuka', '当前查看')}
              </div>
              <div className="font-display font-bold text-sm sm:text-base text-[#102A43] tabular-nums">
                #{index + 1} / {photos.length}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 hidden sm:flex">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">
                {tr('Status Informasi', '信息状态')}
              </div>
              <div className="font-display font-bold text-xs sm:text-sm text-emerald-800 truncate">
                {customCount > 0
                  ? `${customCount} ${tr('Kustom Admin', '条自定义')}`
                  : tr('Standar Divisi', '部门标准说明')}
              </div>
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Selected Photo & Full Notice Explanation */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-4">
              <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-sm">
                <div className="aspect-[16/9] max-h-[380px] w-full flex items-center justify-center bg-slate-950">
                  <img
                    src={current.imageUrl}
                    alt={collageText(current.title)}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-slate-950/75 text-white text-[11px] font-semibold border border-white/15">
                  {tr('Pemberitahuan', '通知')} #{index + 1}
                </div>
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIndex((i) => (i - 1 + photos.length) % photos.length)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white border border-white/15 cursor-pointer transition-colors"
                      aria-label={tr('Pemberitahuan sebelumnya', '上一条通知')}
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIndex((i) => (i + 1) % photos.length)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white border border-white/15 cursor-pointer transition-colors"
                      aria-label={tr('Pemberitahuan berikutnya', '下一条通知')}
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Notice Explanation Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2563A6]">
                      <FileText className="w-3.5 h-3.5" />
                      <span>
                        {hasCustomDetail
                          ? tr('Pemberitahuan Khusus Administrator', '管理员自定义通知')
                          : tr('Pemberitahuan Resmi Kolase Divisi', '部门拼图官方通知')}
                      </span>
                    </div>
                    <h4 className="font-display font-bold text-lg sm:text-xl text-[#102A43] leading-snug">
                      {collageText(current.title)}
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md shrink-0">
                    {index + 1} / {photos.length}
                  </span>
                </div>

                {current.caption && (
                  <p className="text-sm font-medium text-slate-600 leading-relaxed">
                    {collageText(current.caption)}
                  </p>
                )}

                <div className="rounded-xl bg-sky-50/75 border border-sky-200/80 border-l-4 border-l-[#2563A6] p-4 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#1d4f85]">
                    {tr('Penjelasan Pemberitahuan', '通知详细说明')}
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {collageText(noticeExplanation)}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <div className="inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {tr('Dipublikasikan oleh', '发布者')}:{' '}
                      <strong className="text-slate-700 font-semibold">
                        {current.createdByName || 'Divisi QM-GP'}
                      </strong>
                    </span>
                  </div>

                  {photos.length > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIndex((i) => (i - 1 + photos.length) % photos.length)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>{tr('Sebelumnya', '上一条')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIndex((i) => (i + 1) % photos.length)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#102A43] hover:bg-[#1a3d5e] text-white font-semibold cursor-pointer"
                      >
                        <span>{tr('Berikutnya', '下一条')}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Directory List of ALL Collage Photo Notifications */}
            <aside className="lg:col-span-5 xl:col-span-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h5 className="font-display font-bold text-sm text-[#102A43]">
                  {tr('Daftar Pemberitahuan Kolase Foto', '全部照片通知列表')}
                </h5>
                <span className="text-[11px] font-semibold text-slate-500">
                  {photos.length} {tr('item', '项')}
                </span>
              </div>

              <div className="space-y-2.5 lg:max-h-[580px] lg:overflow-y-auto pr-0.5">
                {photos.map((item, idx) => {
                  const isActive = idx === index;
                  const itemDetail = collageText(resolveCollageNoticeDetail(item));
                  return (
                    <button
                      key={item.id || `notice-item-${idx}`}
                      type="button"
                      onClick={() => setIndex(idx)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-all flex gap-3 cursor-pointer ${
                        isActive
                          ? 'bg-sky-50 border-[#2563A6] ring-1 ring-[#2563A6]/30 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="relative w-20 h-16 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-200">
                        <img
                          src={item.imageUrl}
                          alt={collageText(item.title)}
                          className="w-full h-full object-cover object-[center_20%]"
                        />
                        <span
                          className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                            isActive
                              ? 'bg-[#2563A6] text-white'
                              : 'bg-slate-950/70 text-white'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`text-xs font-bold leading-snug line-clamp-1 ${
                              isActive ? 'text-[#102A43]' : 'text-slate-800'
                            }`}
                          >
                            {collageText(item.title)}
                          </div>
                          {isActive && (
                            <span className="text-[10px] font-bold text-[#2563A6] shrink-0">
                              {tr('Aktif', '查看中')}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                          {itemDetail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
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
  return (
    <CollageNoticeDashboardModal
      photos={photos}
      initialIndex={initialIndex}
      onClose={onClose}
    />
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
  const [noticeDetail, setNoticeDetail] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editNoticeDetail, setEditNoticeDetail] = useState('');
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
          noticeDetail: noticeDetail.trim(),
          imageUrl: previewDataUrl,
          sortOrder: maxOrder + 1,
        },
        actor
      );
      setTitle('');
      setCaption('');
      setNoticeDetail('');
      setPreviewDataUrl('');
      setSuccessMsg('Foto & penjelasan pemberitahuan berhasil ditambahkan ke kolase.');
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
        {
          title: editTitle.trim(),
          caption: editCaption.trim(),
          noticeDetail: editNoticeDetail.trim(),
        },
        actor
      );
      setEditingId(null);
      setSuccessMsg('Judul, keterangan & penjelasan pemberitahuan foto diperbarui.');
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
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    {tr(
                      'Penjelasan Pemberitahuan (Tampil saat foto diklik)',
                      '通知详细说明（点击照片时展示）'
                    )}
                  </span>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={noticeDetail}
                    onChange={(e) => setNoticeDetail(e.target.value)}
                    placeholder={tr(
                      'Tuliskan penjelasan lengkap, arahan kerja, atau informasi pemberitahuan untuk foto kolase ini...',
                      '请输入该照片拼图的详细通知说明、工作要求或公告内容...'
                    )}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white resize-y"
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
                          setNoticeDetail(preset.noticeDetail);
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
                            <textarea
                              rows={3}
                              maxLength={1500}
                              value={editNoticeDetail}
                              onChange={(e) => setEditNoticeDetail(e.target.value)}
                              placeholder={tr(
                                'Penjelasan pemberitahuan saat foto diklik...',
                                '点击照片时显示的通知详细说明...'
                              )}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md resize-y"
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
                            <div className="text-[11px] text-[#2563A6] mt-0.5 line-clamp-1">
                              {item.noticeDetail?.trim()
                                ? `${tr('Pemberitahuan', '通知')}: ${collageText(item.noticeDetail)}`
                                : tr(
                                    'Menggunakan penjelasan pemberitahuan standar',
                                    '使用默认通知说明'
                                  )}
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
                              setEditNoticeDetail(
                                item.noticeDetail || resolveCollageNoticeDetail(item)
                              );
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
