import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Files,
  GraduationCap,
  Link as LinkIcon,
  Loader2,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { MAX_CHUNKED_FILE_BYTES, resolveCloudFileUrl } from '../lib/cloudFileStore';
import { prepareEvidenceImageDataUrl } from '../lib/dbService';
import {
  exportCombinedTrainingPhotosPdf,
  getReportPhotoNames,
  getReportPhotos,
  MAX_TRAINING_PHOTOS_PER_GROUP,
} from '../lib/exportTrainingPhotosPdf';
import { isUncNetworkPath } from '../lib/gmgpDocService';
import {
  createTrainingMaterial,
  deleteTrainingMaterial,
  detectTrainingMaterialType,
  listTrainingMaterials,
  listTrainingReports,
  submitTrainingReport,
  verifyTrainingReport,
} from '../lib/trainingService';
import {
  formatFileSize,
  type AttendanceGroupUnit,
  type TrainingMaterial,
  type TrainingMaterialType,
  type TrainingReport,
} from '../types/qmgp';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { DocumentFullPreview } from './DocumentFullPreview';

const ALL_TARGET_GROUPS: AttendanceGroupUnit[] = ['GRUP A', 'GRUP B', 'GRUP C', 'REGULER'];

const TYPE_META: Record<
  TrainingMaterialType,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  WORD: { label: 'WORD', badgeClass: 'bg-blue-100 text-blue-900 border-blue-300', icon: FileText },
  EXCEL: { label: 'EXCEL', badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300', icon: FileSpreadsheet },
  PPT: { label: 'PPT', badgeClass: 'bg-orange-100 text-orange-900 border-orange-300', icon: Presentation },
  VIDEO: { label: 'VIDEO', badgeClass: 'bg-purple-100 text-purple-900 border-purple-300', icon: Video },
  PDF: { label: 'PDF', badgeClass: 'bg-red-100 text-red-900 border-red-300', icon: FileText },
  OTHER: { label: 'FILE', badgeClass: 'bg-slate-100 text-slate-800 border-slate-300', icon: FileText },
};

function calcMaterialProgress(
  material: TrainingMaterial,
  reportMap: Map<string, TrainingReport>
): { pct: number; verified: number; submitted: number; reported: number; total: number } {
  const groups = material.targetGroups || [];
  if (groups.length === 0) return { pct: 0, verified: 0, submitted: 0, reported: 0, total: 0 };
  let score = 0;
  let verified = 0;
  let submitted = 0;
  let reported = 0;
  for (const g of groups) {
    const r = reportMap.get(`${material.id}_${g}`);
    if (r && getReportPhotos(r).length > 0) {
      reported++;
    }
    if (r?.status === 'VERIFIED') {
      score += 100;
      verified++;
    } else if (r?.status === 'SUBMITTED') {
      score += 50;
      submitted++;
    }
  }
  return {
    pct: Math.round(score / groups.length),
    verified,
    submitted,
    reported,
    total: groups.length,
  };
}

export function TrainingCenterPanel() {
  const { profile } = useAuth();
  const { tr, lang } = useLanguage();

  const isAdmin =
    profile?.role === 'Administrator' || profile?.role === 'Admin Statistik';
  const canSubmitPhoto =
    isAdmin ||
    profile?.role === 'Penanggung Jawab' ||
    profile?.role === 'Wakil Penanggung Jawab';

  const [materials, setMaterials] = useState<TrainingMaterial[]>([]);
  const [reports, setReports] = useState<TrainingReport[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [search, setSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TrainingMaterialType>('ALL');

  // Upload material modal (Admin)
  const [uploadOpen, setUploadOpen] = useState<boolean>(false);
  const [upSource, setUpSource] = useState<'file' | 'link'>('file');
  const [upTitle, setUpTitle] = useState<string>('');
  const [upDesc, setUpDesc] = useState<string>('');
  const [upType, setUpType] = useState<TrainingMaterialType>('PPT');
  const [upDate, setUpDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [upGroups, setUpGroups] = useState<AttendanceGroupUnit[]>(['GRUP A', 'GRUP B', 'GRUP C']);
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upLink, setUpLink] = useState<string>('');
  const [upOversizeNotice, setUpOversizeNotice] = useState<string | null>(null);
  const [upPct, setUpPct] = useState<number>(0);
  const [uploading, setUploading] = useState<boolean>(false);

  // Preview modal (Full content)
  const [previewMaterial, setPreviewMaterial] = useState<TrainingMaterial | null>(null);

  // Combined photo document viewer modal & PDF export loading ID
  const [combinedDocMaterial, setCombinedDocMaterial] = useState<TrainingMaterial | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);

  // PJ Report / Photo Upload modal (up to 3 photos per group)
  const [reportTarget, setReportTarget] = useState<{
    material: TrainingMaterial;
    groupUnit: AttendanceGroupUnit;
    existing?: TrainingReport;
  } | null>(null);
  const [repDate, setRepDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [repParticipants, setRepParticipants] = useState<string>('15');
  const [repTrainer, setRepTrainer] = useState<string>('');
  const [repNotes, setRepNotes] = useState<string>('');
  const [repPhotoPreviews, setRepPhotoPreviews] = useState<string[]>([]);
  const [repPhotoNames, setRepPhotoNames] = useState<string[]>([]);
  const [repProcessingPhoto, setRepProcessingPhoto] = useState<boolean>(false);
  const [repSubmitting, setRepSubmitting] = useState<boolean>(false);

  // Admin Verify modal
  const [verifyTarget, setVerifyTarget] = useState<{
    material: TrainingMaterial;
    report: TrainingReport;
  } | null>(null);
  const [activeVerifyPhotoIdx, setActiveVerifyPhotoIdx] = useState<number>(0);
  const [verifyNote, setVerifyNote] = useState<string>('');
  const [verifying, setVerifying] = useState<boolean>(false);

  // Admin Delete modal
  const [deleteTarget, setDeleteTarget] = useState<TrainingMaterial | null>(null);
  const [deletingMaterial, setDeletingMaterial] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [mats, reps] = await Promise.all([listTrainingMaterials(), listTrainingReports()]);
      setMaterials(mats);
      setReports(reps);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat Pusat Pelatihan.', '无法加载培训中心数据。'));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const reportMap = useMemo(() => {
    const map = new Map<string, TrainingReport>();
    reports.forEach((r) => {
      map.set(`${r.materialId}_${r.groupUnit}`, r);
    });
    return map;
  }, [reports]);

  const overallStats = useMemo(() => {
    let totalSessions = 0;
    let verifiedSessions = 0;
    let submittedSessions = 0;
    let scoreSum = 0;

    materials.forEach((m) => {
      const groups = m.targetGroups || [];
      totalSessions += groups.length;
      groups.forEach((g) => {
        const r = reportMap.get(`${m.id}_${g}`);
        if (r?.status === 'VERIFIED') {
          verifiedSessions++;
          scoreSum += 100;
        } else if (r?.status === 'SUBMITTED') {
          submittedSessions++;
          scoreSum += 50;
        }
      });
    });

    const overallPct = totalSessions > 0 ? Math.round(scoreSum / totalSessions) : 0;
    const verifiedPct = totalSessions > 0 ? Math.round((verifiedSessions / totalSessions) * 100) : 0;
    return {
      totalMaterials: materials.length,
      totalSessions,
      verifiedSessions,
      submittedSessions,
      pendingSessions: Math.max(0, totalSessions - verifiedSessions - submittedSessions),
      overallPct,
      verifiedPct,
    };
  }, [materials, reportMap]);

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (typeFilter !== 'ALL' && m.materialType !== typeFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        (m.fileName || '').toLowerCase().includes(q)
      );
    });
  }, [materials, search, typeFilter]);

  const handleToggleTargetGroup = (g: AttendanceGroupUnit) => {
    setUpGroups((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isAdmin) return;
    if (upGroups.length === 0) {
      setErrorMsg(tr('Pilih minimal 1 grup target pelatihan.', '请至少选择一个目标班组。'));
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    setUpPct(0);
    try {
      await createTrainingMaterial({
        title: upTitle,
        description: upDesc,
        materialType: upType,
        targetGroups: upGroups,
        targetDate: upDate,
        file: upSource === 'file' ? upFile : null,
        externalUrl: upSource === 'link' ? upLink : undefined,
        onProgress: setUpPct,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFeedback(
        tr(
          `Materi pelatihan "${upTitle}" berhasil diunggah dan dapat dilihat oleh seluruh karyawan.`,
          `培训资料“${upTitle}”已上传，全体员工均可查看。`
        )
      );
      setUploadOpen(false);
      setUpTitle('');
      setUpDesc('');
      setUpFile(null);
      setUpLink('');
      setUpOversizeNotice(null);
      setUpPct(0);
      await loadData();
    } catch (err: any) {
      const msg = String(err?.message || tr('Gagal mengunggah materi pelatihan.', '上传培训资料失败。'));
      setErrorMsg(msg);
      if (/melebihi batas|storage|8 mb|kapasitas|terlalu besar/i.test(msg)) {
        setUpSource('link');
        setUpFile(null);
        setUpOversizeNotice(
          tr(
            'File melebihi kapasitas unggah langsung. Unggah file ke Google Drive / YouTube / OneDrive lalu tempel tautannya di bawah agar dapat diakses.',
            '文件超过直传上限。请上传至 Google Drive / YouTube / OneDrive，并在下方粘贴可访问链接。'
          )
        );
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMaterial = (m: TrainingMaterial) => {
    if (!profile || !isAdmin) return;
    setDeleteTarget(m);
  };

  const handleConfirmDeleteMaterial = async () => {
    if (!profile || !isAdmin || !deleteTarget) return;
    const m = deleteTarget;
    setDeletingMaterial(true);
    setErrorMsg(null);
    try {
      await deleteTrainingMaterial(m, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      setFeedback(tr(`Materi "${m.title}" telah dihapus.`, `资料“${m.title}”已删除。`));
      setDeleteTarget(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghapus materi.', '删除失败。'));
    } finally {
      setDeletingMaterial(false);
    }
  };

  const openReportModal = (
    material: TrainingMaterial,
    groupUnit: AttendanceGroupUnit,
    existing?: TrainingReport
  ) => {
    setReportTarget({ material, groupUnit, existing });
    setRepDate(existing?.trainingDate || new Date().toISOString().slice(0, 10));
    setRepParticipants(String(existing?.participantCount ?? 15));
    setRepTrainer(existing?.trainerName || profile?.displayName || '');
    setRepNotes(existing?.notes || '');
    setRepPhotoPreviews(getReportPhotos(existing));
    setRepPhotoNames(getReportPhotoNames(existing));
  };

  const handlePhotoFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;
    const remainingSlots = MAX_TRAINING_PHOTOS_PER_GROUP - repPhotoPreviews.length;
    if (remainingSlots <= 0) {
      setErrorMsg(
        tr(
          `Maksimal ${MAX_TRAINING_PHOTOS_PER_GROUP} foto pelatihan per grup.`,
          `每个班组最多上传 ${MAX_TRAINING_PHOTOS_PER_GROUP} 张培训照片。`
        )
      );
      return;
    }

    const toProcess = fileList.slice(0, remainingSlots);
    setRepProcessingPhoto(true);
    setErrorMsg(null);
    try {
      const nextUrls: string[] = [];
      const nextNames: string[] = [];
      for (const file of toProcess) {
        const compressed = await prepareEvidenceImageDataUrl(file);
        nextUrls.push(compressed);
        nextNames.push(file.name);
      }
      setRepPhotoPreviews((prev) => [...prev, ...nextUrls].slice(0, MAX_TRAINING_PHOTOS_PER_GROUP));
      setRepPhotoNames((prev) => [...prev, ...nextNames].slice(0, MAX_TRAINING_PHOTOS_PER_GROUP));
      if (fileList.length > remainingSlots) {
        setFeedback(
          tr(
            `Hanya ${remainingSlots} foto tambahan yang diambil karena batas maksimal ${MAX_TRAINING_PHOTOS_PER_GROUP} foto per grup.`,
            `由于每组最多 ${MAX_TRAINING_PHOTOS_PER_GROUP} 张，已添加前 ${remainingSlots} 张照片。`
          )
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal membaca foto pelatihan.', '无法读取培训照片。'));
    } finally {
      setRepProcessingPhoto(false);
    }
  };

  const handleRemoveReportPhoto = (idx: number) => {
    setRepPhotoPreviews((prev) => prev.filter((_, i) => i !== idx));
    setRepPhotoNames((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !reportTarget || !canSubmitPhoto) return;
    if (repPhotoPreviews.length === 0) {
      setErrorMsg(
        tr(
          'Minimal 1 foto bukti pelaksanaan pelatihan wajib dilampirkan.',
          '至少须上传 1 张培训现场照片。'
        )
      );
      return;
    }
    setRepSubmitting(true);
    setErrorMsg(null);
    try {
      await submitTrainingReport({
        material: reportTarget.material,
        groupUnit: reportTarget.groupUnit,
        trainingDate: repDate,
        participantCount: Number(repParticipants) || 0,
        trainerName: repTrainer,
        notes: repNotes,
        preCompressedPhotoUrls: repPhotoPreviews,
        photoFileNames: repPhotoNames,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFeedback(
        tr(
          `${repPhotoPreviews.length} foto pelatihan ${reportTarget.groupUnit} terkirim. Menunggu verifikasi Admin.`,
          `${reportTarget.groupUnit} 的 ${repPhotoPreviews.length} 张培训照片已提交，等待管理员审核。`
        )
      );
      setReportTarget(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengirim laporan pelatihan.', '提交培训报告失败。'));
    } finally {
      setRepSubmitting(false);
    }
  };

  const getMaterialGroupReports = useCallback(
    (m: TrainingMaterial) =>
      (m.targetGroups || [])
        .map((g) => {
          const rep = reportMap.get(`${m.id}_${g}`);
          return rep && getReportPhotos(rep).length > 0 ? { groupUnit: g, report: rep } : null;
        })
        .filter((x): x is { groupUnit: AttendanceGroupUnit; report: TrainingReport } => Boolean(x)),
    [reportMap]
  );

  const handleExportCombinedPdf = async (m: TrainingMaterial) => {
    const items = getMaterialGroupReports(m);
    if (items.length === 0) return;
    setExportingPdfId(m.id || m.title);
    setErrorMsg(null);
    try {
      await exportCombinedTrainingPhotosPdf({
        material: m,
        reportsByGroup: items,
        lang,
      });
      setFeedback(
        tr(
          `Dokumen gabungan foto pelatihan "${m.title}" berhasil diunduh (PDF).`,
          `培训照片汇总文档“${m.title}”已导出为 PDF。`
        )
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr('Gagal membuat dokumen gabungan foto pelatihan.', '生成培训照片汇总 PDF 失败。')
      );
    } finally {
      setExportingPdfId(null);
    }
  };

  const handleVerifyDecision = async (decision: 'VERIFIED' | 'REJECTED') => {
    if (!profile || !isAdmin || !verifyTarget) return;
    setVerifying(true);
    setErrorMsg(null);
    try {
      await verifyTrainingReport({
        report: verifyTarget.report,
        decision,
        verificationNotes: verifyNote,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFeedback(
        decision === 'VERIFIED'
          ? tr(
              `Pelatihan ${verifyTarget.report.groupUnit} terverifikasi selesai (100%).`,
              `${verifyTarget.report.groupUnit} 培训已审核完成 (100%)。`
            )
          : tr(
              `Laporan pelatihan ${verifyTarget.report.groupUnit} diminta untuk diulang/diperbaiki.`,
              `${verifyTarget.report.groupUnit} 培训报告已退回补交。`
            )
      );
      setVerifyTarget(null);
      setVerifyNote('');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memverifikasi pelatihan.', '审核失败。'));
    } finally {
      setVerifying(false);
    }
  };

  const handleDownloadMaterial = async (m: TrainingMaterial) => {
    if (!m.fileUrl) return;
    if (isUncNetworkPath(m.fileUrl)) {
      try {
        await navigator.clipboard?.writeText(m.fileUrl);
        setFeedback(
          tr(
            'Path jaringan lokal disalin. Tempel di Address Bar Windows File Explorer saat terhubung ke LAN perusahaan.',
            '局域网路径已复制。请在连接公司内网时粘贴到 Windows 文件资源管理器地址栏打开。'
          )
        );
      } catch {
        setErrorMsg(
          tr(
            `Gagal menyalin otomatis. Salin manual: ${m.fileUrl}`,
            `自动复制失败，请手动复制：${m.fileUrl}`
          )
        );
      }
      return;
    }
    try {
      const targetUrl = await resolveCloudFileUrl(m.fileUrl, m.mimeType);
      const a = document.createElement('a');
      a.href = targetUrl;
      a.download = m.fileName || `${m.title}.file`;
      if (!targetUrl.startsWith('blob:') && !targetUrl.startsWith('data:')) {
        a.target = '_blank';
        a.rel = 'noreferrer';
      }
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengunduh materi pelatihan.', '下载培训资料失败。'));
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Overall Percentage Dashboard */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <GraduationCap className="w-5 h-5 text-[#2563A6]" />
              <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43]">
                {tr('PUSAT PELATIHAN DIVISI (MODE PERSENTASE)', '部门培训中心（完成率看板）')}
              </h3>
            </div>
            <p className="text-xs text-slate-500 max-w-2xl">
              {tr(
                'Admin mengunggah materi Word, Excel, PPT, PDF, atau Video. Seluruh karyawan dapat membaca & memantau persentase pelatihan. Penanggung Jawab wajib melampirkan foto pelaksanaan, lalu Admin memverifikasi penyelesaiannya.',
                '管理员上传 Word、Excel、PPT、PDF 或视频资料。全体员工可预览并查看完成率。负责人须提交培训照片，由管理员最终核验。'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              title={tr('Muat ulang', '刷新')}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setUpOversizeNotice(null);
                  setUploadOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1d3e5e] text-white text-xs font-semibold min-h-[40px] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{tr('Unggah Materi Pelatihan', '上传培训资料')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Big Overall Percentage Bar */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                {tr('Capaian Pelatihan Divisi Keseluruhan', '部门培训总体完成率')}
              </div>
              <div className="font-display font-bold text-3xl text-[#102A43] tabular-nums leading-tight">
                {overallStats.overallPct}%
                <span className="ml-2 text-xs font-sans font-semibold text-emerald-700">
                  ({overallStats.verifiedPct}% {tr('Terverifikasi Selesai', '已核验完成')})
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 font-semibold text-[#102A43]">
                {overallStats.totalMaterials} {tr('Materi', '份资料')}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
                {overallStats.verifiedSessions} {tr('Terverifikasi', '已核验')}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 font-semibold text-amber-800">
                {overallStats.submittedSessions} {tr('Menunggu Verifikasi', '待核验')}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 font-semibold text-slate-600">
                {overallStats.pendingSessions} {tr('Belum Dilatih', '未培训')}
              </span>
            </div>
          </div>
          <div className="h-3 w-full bg-slate-200 rounded-full overflow-hidden flex">
            {overallStats.totalSessions > 0 && (
              <>
                <div
                  className="h-full bg-emerald-600 transition-all duration-500"
                  style={{
                    width: `${(overallStats.verifiedSessions / overallStats.totalSessions) * 100}%`,
                  }}
                />
                <div
                  className="h-full bg-amber-400 transition-all duration-500"
                  style={{
                    width: `${(overallStats.submittedSessions / overallStats.totalSessions) * 100}%`,
                  }}
                />
              </>
            )}
          </div>
        </div>

        {/* Search & Type Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr('Cari judul materi pelatihan...', '搜索培训资料标题...')}
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'WORD', 'EXCEL', 'PPT', 'VIDEO', 'PDF'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  typeFilter === t
                    ? 'bg-[#102A43] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t === 'ALL' ? tr('Semua', '全部') : t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Feedback & Error */}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Material Cards List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl py-16 text-center text-xs text-slate-500">
          {tr('Memuat daftar materi pelatihan...', '正在加载培训资料...')}
        </div>
      ) : filteredMaterials.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl py-14 px-4 text-center space-y-2">
          <GraduationCap className="w-9 h-9 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">
            {tr('Belum ada materi pelatihan yang tersedia.', '暂无可用培训资料。')}
          </div>
          {isAdmin && (
            <p className="text-xs text-slate-500">
              {tr(
                'Klik tombol "Unggah Materi Pelatihan" untuk menambahkan dokumen Word, Excel, PPT, PDF, atau Video.',
                '点击“上传培训资料”添加 Word、Excel、PPT、PDF 或视频资料。'
              )}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMaterials.map((m) => {
            const tMeta = TYPE_META[m.materialType] || TYPE_META.OTHER;
            const TypeIcon = tMeta.icon;
            const prog = calcMaterialProgress(m, reportMap);

            return (
              <div
                key={m.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs"
              >
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Top Row */}
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-bold ${tMeta.badgeClass}`}
                        >
                          <TypeIcon className="w-3 h-3" />
                          {tMeta.label}
                        </span>
                        <span className="font-mono text-slate-500">
                          {tr('Target:', '计划日期:')} {m.targetDate}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">
                          {tr('Oleh', '上传人')} {m.createdByName}
                        </span>
                        {m.fileSize ? (
                          <span className="text-slate-400 font-mono">
                            ({formatFileSize(m.fileSize)})
                          </span>
                        ) : null}
                      </div>
                      <h4 className="font-display font-bold text-base text-[#102A43]">
                        {m.title}
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{m.description}</p>
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewMaterial(m)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1d4f85] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{tr('Pratinjau Penuh', '全文预览')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadMaterial(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        {m.storageProvider === 'external-link' ? (
                          isUncNetworkPath(m.fileUrl) ? (
                            <Copy className="w-3.5 h-3.5" />
                          ) : (
                            <LinkIcon className="w-3.5 h-3.5" />
                          )
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {m.storageProvider === 'external-link'
                            ? isUncNetworkPath(m.fileUrl)
                              ? tr('Salin Path', '复制路径')
                              : tr('Buka Link', '打开链接')
                            : tr('Unduh', '下载')}
                        </span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(m)}
                          className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          title={tr('Hapus materi', '删除资料')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-material Progress Percentage Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {tr('Progres Pelaksanaan Pelatihan', '培训完成进度')}
                      </span>
                      <span className="font-display font-bold text-[#102A43] tabular-nums">
                        {prog.pct}%{' '}
                        <span className="font-sans font-normal text-slate-500">
                          ({prog.verified}/{prog.total} {tr('grup terverifikasi', '组已核验')})
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          prog.pct === 100
                            ? 'bg-emerald-600'
                            : prog.pct > 0
                            ? 'bg-amber-500'
                            : 'bg-slate-300'
                        }`}
                        style={{ width: `${prog.pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Target Groups Status Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    {m.targetGroups.map((g) => {
                      const rep = reportMap.get(`${m.id}_${g}`);
                      const repPhotos = getReportPhotos(rep);
                      const isVerified = rep?.status === 'VERIFIED';
                      const isSubmitted = rep?.status === 'SUBMITTED';
                      const isRejected = rep?.status === 'REJECTED';

                      return (
                        <div
                          key={g}
                          className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 text-xs ${
                            isVerified
                              ? 'bg-emerald-50 border-emerald-300'
                              : isSubmitted
                              ? 'bg-amber-50 border-amber-300'
                              : isRejected
                              ? 'bg-red-50 border-red-300'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-[#102A43]">{g}</span>
                              <span
                                className={`font-mono font-extrabold text-[11px] ${
                                  isVerified
                                    ? 'text-emerald-700'
                                    : isSubmitted
                                    ? 'text-amber-700'
                                    : isRejected
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {isVerified ? '100%' : isSubmitted ? '50%' : '0%'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 text-[11px] font-semibold">
                              {isVerified ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                  <span className="text-emerald-800">
                                    {tr('Sudah Dilatih (ACC Admin)', '已培训并核验')}
                                  </span>
                                </>
                              ) : isSubmitted ? (
                                <>
                                  <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                  <span className="text-amber-800">
                                    {tr('Menunggu Verifikasi Admin', '待管理员核验')}
                                  </span>
                                </>
                              ) : isRejected ? (
                                <>
                                  <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                                  <span className="text-red-800">
                                    {tr('Perlu Pelatihan Ulang', '需补拍/重训')}
                                  </span>
                                </>
                              ) : (
                                <span className="text-slate-500">
                                  {tr('Belum Dilatih', '尚未开展培训')}
                                </span>
                              )}
                            </div>

                            {rep && repPhotos.length > 0 && (
                              <div className="space-y-1">
                                <div
                                  className={`grid gap-1 ${
                                    repPhotos.length === 1
                                      ? 'grid-cols-1'
                                      : repPhotos.length === 2
                                      ? 'grid-cols-2'
                                      : 'grid-cols-3'
                                  }`}
                                >
                                  {repPhotos.map((src, idx) => (
                                    <button
                                      key={`${g}-photo-${idx}`}
                                      type="button"
                                      onClick={() => {
                                        setActiveVerifyPhotoIdx(idx);
                                        setVerifyNote(rep.verificationNotes || '');
                                        setVerifyTarget({ material: m, report: rep });
                                      }}
                                      className="block w-full rounded-lg overflow-hidden border border-slate-300 hover:opacity-90 cursor-pointer bg-slate-100"
                                      title={`${tr('Lihat foto', '查看照片')} ${idx + 1}/${repPhotos.length}`}
                                    >
                                      <img
                                        src={src}
                                        alt={`Foto pelatihan ${g} ${idx + 1}`}
                                        className={`w-full object-cover ${
                                          repPhotos.length === 1 ? 'h-24' : 'h-16'
                                        }`}
                                      />
                                    </button>
                                  ))}
                                </div>
                                <div className="text-[10px] font-mono font-semibold text-slate-500 text-right">
                                  {repPhotos.length}/{MAX_TRAINING_PHOTOS_PER_GROUP}{' '}
                                  {tr('foto', '张照片')}
                                </div>
                              </div>
                            )}

                            {rep && (
                              <div className="text-[10.5px] text-slate-600 leading-snug">
                                <div>
                                  {rep.trainingDate} · {rep.participantCount}{' '}
                                  {tr('peserta', '人')}
                                </div>
                                <div className="truncate">
                                  {tr('PJ:', '负责人:')} {rep.trainerName}
                                </div>
                                {rep.verificationNotes && (
                                  <div className="text-[10px] italic mt-0.5 text-slate-700">
                                    “{rep.verificationNotes}”
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {isAdmin && rep && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveVerifyPhotoIdx(0);
                                  setVerifyNote(rep.verificationNotes || '');
                                  setVerifyTarget({ material: m, report: rep });
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#102A43] hover:bg-[#1b3a5c] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>{tr('Verifikasi', '核验')}</span>
                              </button>
                            )}
                            {canSubmitPhoto && (!isVerified || isAdmin) && (
                              <button
                                type="button"
                                onClick={() => openReportModal(m, g, rep)}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[#102A43] text-[11px] font-semibold cursor-pointer"
                              >
                                <Camera className="w-3 h-3" />
                                <span>
                                  {rep
                                    ? repPhotos.length < MAX_TRAINING_PHOTOS_PER_GROUP
                                      ? tr(
                                          `Tambah/Ubah Foto (${repPhotos.length}/3)`,
                                          `补充/修改 (${repPhotos.length}/3)`
                                        )
                                      : tr('Ubah Foto (3/3)', '修改照片 (3/3)')
                                    : tr('Upload Foto PJ (maks 3)', '上传照片 (最多3张)')}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Combined All-Groups Photo Document Banner */}
                  {prog.total > 0 && prog.reported === prog.total ? (
                    <div
                      className={`mt-1 rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        prog.verified === prog.total
                          ? 'bg-emerald-50/90 border-emerald-300'
                          : 'bg-sky-50/90 border-sky-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Files
                          className={`w-5 h-5 shrink-0 mt-0.5 ${
                            prog.verified === prog.total ? 'text-emerald-700' : 'text-[#2563A6]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#102A43]">
                            {prog.verified === prog.total
                              ? tr(
                                  'Dokumen Gabungan Foto Semua Grup Siap (100% Terverifikasi)',
                                  '全部班组培训照片汇总文档已就绪（100% 已核验）'
                                )
                              : tr(
                                  `Dokumen Gabungan Foto Semua Grup Siap (${prog.verified}/${prog.total} Terverifikasi Admin)`,
                                  `全部班组培训照片汇总文档已就绪（${prog.verified}/${prog.total} 已核验）`
                                )}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {tr(
                              'Seluruh foto dari semua grup tergabung dalam 1 file dokumen PDF dengan judul pelatihan di bagian atas.',
                              '所有班组的培训照片已整合为 1 份 PDF 文档，顶部附完整培训标题。'
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCombinedDocMaterial(m)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#102A43] text-xs font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{tr('Lihat Dokumen', '查看汇总')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={exportingPdfId === (m.id || m.title)}
                          onClick={() => handleExportCombinedPdf(m)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                            prog.verified === prog.total
                              ? 'bg-emerald-700 hover:bg-emerald-800'
                              : 'bg-[#102A43] hover:bg-[#1b3a5c]'
                          }`}
                        >
                          {exportingPdfId === (m.id || m.title) ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {exportingPdfId === (m.id || m.title)
                              ? tr('Membuat PDF...', '正在生成...')
                              : tr('Unduh PDF Gabungan', '导出汇总 PDF')}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-0.5">
                      <Files className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {tr(
                          `Dokumen gabungan foto semua grup otomatis tersedia setelah seluruh grup mengunggah foto (${prog.reported}/${prog.total} grup sudah mengunggah).`,
                          `全部目标班组上传培训照片后，系统将自动生成含培训标题的汇总 PDF 文档（当前 ${prog.reported}/${prog.total} 组已上传）。`
                        )}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADMIN: Upload Training Material Modal */}
      {uploadOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleUploadSubmit}
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-[#102A43]">
                {tr('Unggah Materi Pelatihan Baru', '上传新培训资料')}
              </h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}
              {upOversizeNotice && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
                  {upOversizeNotice}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Judul Materi Pelatihan *', '培训资料标题 *')}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={200}
                  value={upTitle}
                  onChange={(e) => setUpTitle(e.target.value)}
                  placeholder={tr('Contoh: SOP Inspeksi Visual Baja Balok', '例如：型钢外观检验 SOP')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Deskripsi / Tujuan Pelatihan *', '培训说明 / 目标 *')}
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={2000}
                  value={upDesc}
                  onChange={(e) => setUpDesc(e.target.value)}
                  placeholder={tr('Jelaskan ringkasan materi yang wajib dilatihkan...', '简要说明培训要点...')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Format Materi', '资料格式')}
                  </label>
                  <select
                    value={upType}
                    onChange={(e) => setUpType(e.target.value as TrainingMaterialType)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="WORD">Word (.docx)</option>
                    <option value="EXCEL">Excel (.xlsx)</option>
                    <option value="PPT">PowerPoint (.pptx)</option>
                    <option value="VIDEO">Video (.mp4 / Link)</option>
                    <option value="PDF">PDF (.pdf)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Tanggal Target', '计划日期')}
                  </label>
                  <input
                    type="date"
                    value={upDate}
                    onChange={(e) => setUpDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  {tr('Sumber Materi', '资料来源')}
                </label>
                <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 mb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUpSource('file');
                      setUpOversizeNotice(null);
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                      upSource === 'file' ? 'bg-[#102A43] text-white' : 'text-slate-600'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{tr('Upload File (maks. 8 MB)', '上传文件（最大 8 MB）')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpSource('link')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                      upSource === 'link' ? 'bg-[#102A43] text-white' : 'text-slate-600'
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>{tr('Tautan Video / Drive', '视频/网盘链接')}</span>
                  </button>
                </div>

                {upSource === 'file' ? (
                  <input
                    type="file"
                    required
                    accept=".doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.pdf,.mp4,.webm,.mov,.m4v,.png,.jpg,.jpeg"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (!f) {
                        setUpFile(null);
                        return;
                      }
                      setUpType(detectTrainingMaterialType(f.name, f.type));
                      if (f.size > MAX_CHUNKED_FILE_BYTES) {
                        const mb = (f.size / (1024 * 1024)).toFixed(1);
                        e.target.value = '';
                        setUpFile(null);
                        setUpSource('link');
                        setUpOversizeNotice(
                          tr(
                            `Ukuran "${f.name}" (${mb} MB) melebihi kapasitas unggah langsung 8 MB. Unggah ke Google Drive / YouTube / OneDrive lalu tempel tautannya di bawah agar dapat diakses semua karyawan.`,
                            `文件“${f.name}”（${mb} MB）超过 8 MB 直传上限。请先上传至 Google Drive / YouTube / OneDrive，然后在下方粘贴可访问链接。`
                          )
                        );
                        return;
                      }
                      setUpOversizeNotice(null);
                      setUpFile(f);
                    }}
                    className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-slate-50"
                  />
                ) : (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      required
                      value={upLink}
                      onChange={(e) => {
                        setUpLink(e.target.value);
                        if (/youtube|youtu\.be|mp4|webm/i.test(e.target.value)) setUpType('VIDEO');
                      }}
                      placeholder="https://drive.google.com/... atau \\\\10.3.5.53\\folder\\..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                    <p className="text-[11px] text-slate-500">
                      {tr(
                        'Mendukung tautan cloud (Google Drive / YouTube untuk video 200–500 MB) maupun path jaringan lokal LAN (\\\\10.3.5.53\\...). Path lokal dapat disalin 1-klik lalu ditempel di Windows File Explorer.',
                        '支持云端链接（Google Drive / YouTube，适合 200–500 MB 视频）及局域网共享路径 (\\\\10.3.5.53\\...)。本地路径支持一键复制后粘贴到 Windows 文件资源管理器打开。'
                      )}
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  {tr('Grup Target Wajib Pelatihan *', '目标培训班组 *')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_TARGET_GROUPS.map((g) => (
                    <label
                      key={g}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        upGroups.includes(g)
                          ? 'bg-sky-50 border-[#2563A6] text-[#102A43]'
                          : 'bg-white border-slate-300 text-slate-500'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={upGroups.includes(g)}
                        onChange={() => handleToggleTargetGroup(g)}
                        className="accent-[#2563A6]"
                      />
                      <span>{g}</span>
                    </label>
                  ))}
                </div>
              </div>

              {uploading && upPct > 0 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#2563A6]">
                    <span>{tr('Mengunggah...', '上传中...')}</span>
                    <span>{upPct}%</span>
                  </div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div className="h-full bg-[#2563A6]" style={{ width: `${upPct}%` }} />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => setUploadOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="px-5 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {uploading ? tr('Mengunggah...', '上传中...') : tr('Simpan & Publikasikan', '保存并发布')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full-Content Preview Modal */}
      {previewMaterial && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#2563A6]">
                  {tr('MATERI PELATIHAN', '培训资料')} · {previewMaterial.materialType}
                </div>
                <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43] truncate">
                  {previewMaterial.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMaterial(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700">{previewMaterial.description}</p>
              <DocumentFullPreview
                title={previewMaterial.title}
                fileName={previewMaterial.fileName}
                fileUrl={previewMaterial.fileUrl}
                mimeType={previewMaterial.mimeType}
                canDownload
                defaultExpanded
                onDownload={() => handleDownloadMaterial(previewMaterial)}
              />
            </div>
          </div>
        </div>
      )}

      {/* PJ: Submit Training Photo Modal */}
      {reportTarget && canSubmitPhoto && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-[#102A43]">
                {tr('Bukti Foto Pelatihan', '提交培训照片证明')} — {reportTarget.groupUnit}
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs text-slate-600 font-medium">
              {reportTarget.material.title}
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Tanggal Pelatihan *', '培训日期 *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={repDate}
                    onChange={(e) => setRepDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Jumlah Peserta *', '参训人数 *')}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500}
                    value={repParticipants}
                    onChange={(e) => setRepParticipants(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Nama Penanggung Jawab / Pemateri *', '负责人 / 讲师姓名 *')}
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={repTrainer}
                  onChange={(e) => setRepTrainer(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-700">
                    {tr(
                      `Foto Pelaksanaan Pelatihan (1–${MAX_TRAINING_PHOTOS_PER_GROUP} foto) *`,
                      `培训现场照片（1–${MAX_TRAINING_PHOTOS_PER_GROUP} 张）*`
                    )}
                  </label>
                  <span className="font-mono text-[11px] font-semibold text-[#2563A6]">
                    {repPhotoPreviews.length}/{MAX_TRAINING_PHOTOS_PER_GROUP}
                  </span>
                </div>

                {repPhotoPreviews.length < MAX_TRAINING_PHOTOS_PER_GROUP && (
                  <label className="flex items-center justify-center gap-2 w-full border-2 border-dashed border-slate-300 hover:border-[#2563A6] bg-slate-50 hover:bg-sky-50/50 rounded-xl px-3 py-3 text-xs font-semibold text-[#102A43] cursor-pointer transition-colors">
                    <Camera className="w-4 h-4 text-[#2563A6]" />
                    <span>
                      {repProcessingPhoto
                        ? tr('Memproses foto...', '正在压缩处理照片...')
                        : tr(
                            `Pilih Foto dari Galeri / Dokumen (sisa ${MAX_TRAINING_PHOTOS_PER_GROUP - repPhotoPreviews.length})`,
                            `从相册/文件选择照片（还可添加 ${MAX_TRAINING_PHOTOS_PER_GROUP - repPhotoPreviews.length} 张）`
                          )}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={repProcessingPhoto || repSubmitting}
                      onChange={handlePhotoFilesChange}
                      className="hidden"
                    />
                  </label>
                )}

                {repPhotoPreviews.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 mt-2.5">
                    {repPhotoPreviews.map((src, idx) => (
                      <div
                        key={`rep-preview-${idx}`}
                        className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100 group"
                      >
                        <img
                          src={src}
                          alt={`Pratinjau foto ${idx + 1}`}
                          className="w-full h-24 object-cover"
                        />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/70 text-white text-[10px] font-mono">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveReportPhoto(idx)}
                          title={tr('Hapus foto ini', '移除此照片')}
                          className="absolute top-1 right-1 p-1 rounded-full bg-red-600 text-white hover:bg-red-700 cursor-pointer shadow-sm"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Catatan Pelaksanaan (Opsional)', '培训备注（可选）')}
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={repNotes}
                  onChange={(e) => setRepNotes(e.target.value)}
                  placeholder={tr('Contoh: Seluruh anggota hadir saat briefing...', '例如：班组成员均已参加交接班培训...')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={repSubmitting}
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={repSubmitting || repProcessingPhoto || repPhotoPreviews.length === 0}
                className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {repSubmitting
                  ? tr('Mengirim...', '提交中...')
                  : tr(
                      `Kirim Bukti (${repPhotoPreviews.length} Foto)`,
                      `提交证明 (${repPhotoPreviews.length} 张)`
                    )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Viewer & Admin Verification Modal */}
      {verifyTarget && (() => {
        const photos = getReportPhotos(verifyTarget.report);
        const safeIdx = Math.min(activeVerifyPhotoIdx, Math.max(0, photos.length - 1));
        const activePhoto = photos[safeIdx] || '';

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-[#2563A6]">
                    {verifyTarget.report.groupUnit} ·{' '}
                    {tr('Laporan Pelatihan', '培训报告')} · {photos.length}/
                    {MAX_TRAINING_PHOTOS_PER_GROUP} {tr('Foto', '张照片')}
                  </div>
                  <h3 className="font-display font-bold text-base text-[#102A43]">
                    {verifyTarget.material.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {activePhoto && (
                <div className="space-y-2">
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex justify-center relative">
                    <img
                      src={activePhoto}
                      alt={`Foto pelatihan ${verifyTarget.report.groupUnit} ${safeIdx + 1}`}
                      className="max-h-[48vh] object-contain"
                    />
                    {photos.length > 1 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-[11px] font-mono">
                        {safeIdx + 1} / {photos.length}
                      </span>
                    )}
                  </div>
                  {photos.length > 1 && (
                    <div className="flex items-center justify-center gap-2">
                      {photos.map((src, idx) => (
                        <button
                          key={`verify-thumb-${idx}`}
                          type="button"
                          onClick={() => setActiveVerifyPhotoIdx(idx)}
                          className={`rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                            idx === safeIdx
                              ? 'border-[#2563A6] ring-2 ring-[#2563A6]/30'
                              : 'border-slate-200 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={src}
                            alt={`Thumb ${idx + 1}`}
                            className="w-20 h-14 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10.5px] text-slate-500">{tr('Tanggal', '日期')}</div>
                  <div className="font-mono font-bold">{verifyTarget.report.trainingDate}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10.5px] text-slate-500">{tr('Peserta', '人数')}</div>
                  <div className="font-mono font-bold">
                    {verifyTarget.report.participantCount} {tr('Org', '人')}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 col-span-2">
                  <div className="text-[10.5px] text-slate-500">{tr('Penanggung Jawab', '负责人')}</div>
                  <div className="font-bold truncate">{verifyTarget.report.trainerName}</div>
                </div>
              </div>

              {verifyTarget.report.notes && (
                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  {verifyTarget.report.notes}
                </p>
              )}

              {verifyTarget.report.verifiedByName && (
                <div className="text-xs text-slate-600">
                  {tr('Terakhir diverifikasi oleh:', '审核人:')} <strong>{verifyTarget.report.verifiedByName}</strong>{' '}
                  ({verifyTarget.report.status})
                </div>
              )}

              {isAdmin && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <textarea
                    rows={2}
                    value={verifyNote}
                    maxLength={1000}
                    onChange={(e) => setVerifyNote(e.target.value)}
                    placeholder={tr(
                      'Catatan verifikasi Admin (opsional untuk ACC, disarankan saat minta ulang)...',
                      '管理员审核备注...'
                    )}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={verifying}
                      onClick={() => handleVerifyDecision('REJECTED')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>{tr('Belum Sesuai / Minta Ulang', '退回重训')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={verifying}
                      onClick={() => handleVerifyDecision('VERIFIED')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{tr('Verifikasi Sudah Dilatih (100%)', '确认已完成培训 (100%)')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Unified Combined Photo Document Modal (All Groups Merged Under Training Title) */}
      {combinedDocMaterial && (() => {
        const items = getMaterialGroupReports(combinedDocMaterial);
        const totalParticipants = items.reduce(
          (sum, x) => sum + (Number(x.report.participantCount) || 0),
          0
        );
        const totalPhotos = items.reduce((sum, x) => sum + getReportPhotos(x.report).length, 0);
        const verifiedGroups = items.filter((x) => x.report.status === 'VERIFIED').length;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3 sm:p-5">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
              {/* Top Modal Toolbar */}
              <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#102A43]">
                  <Files className="w-4 h-4 text-[#2563A6]" />
                  <span>
                    {tr(
                      'Pratinjau Dokumen Gabungan Foto Pelatihan',
                      '全部班组培训照片汇总文档预览'
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={exportingPdfId === (combinedDocMaterial.id || combinedDocMaterial.title)}
                    onClick={() => handleExportCombinedPdf(combinedDocMaterial)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#102A43] hover:bg-[#1b3a5c] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {exportingPdfId === (combinedDocMaterial.id || combinedDocMaterial.title) ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{tr('Unduh PDF Gabungan', '导出汇总 PDF')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCombinedDocMaterial(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Unified Document Sheet */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm max-w-3xl mx-auto">
                  {/* Document Title Header at Top */}
                  <div className="bg-gradient-to-r from-[#0B1F33] via-[#102A43] to-[#19456E] border-b-4 border-sky-400 p-5 sm:p-6 text-white space-y-2.5">
                    <div className="text-[11px] font-bold tracking-wider text-sky-300 uppercase">
                      {tr(
                        'PT. TTRI · DIVISI QM-GP — DOKUMENTASI GABUNGAN FOTO PELATIHAN',
                        'PT. TTRI · QM-GP 部门 — 各班组培训照片汇总档案'
                      )}
                    </div>
                    <h2 className="font-display font-bold text-lg sm:text-xl leading-snug">
                      {combinedDocMaterial.title}
                    </h2>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-200 bg-white/10 rounded-lg px-3 py-2">
                      <span>
                        {tr('Target', '计划日期')}: <strong>{combinedDocMaterial.targetDate}</strong>
                      </span>
                      <span>
                        {tr('Grup', '班组')}: <strong>{items.length}/{combinedDocMaterial.targetGroups.length}</strong>
                      </span>
                      <span>
                        {tr('Terverifikasi', '已核验')}: <strong>{verifiedGroups}/{combinedDocMaterial.targetGroups.length}</strong>
                      </span>
                      <span>
                        {tr('Total Peserta', '总人数')}: <strong>{totalParticipants}</strong>
                      </span>
                      <span>
                        {tr('Total Foto', '照片总数')}: <strong>{totalPhotos}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Every Group's Section & Photos */}
                  <div className="p-4 sm:p-6 space-y-5">
                    {items.map(({ groupUnit, report }) => {
                      const photos = getReportPhotos(report);
                      const isVerified = report.status === 'VERIFIED';
                      return (
                        <div
                          key={groupUnit}
                          className="border border-slate-200 rounded-xl overflow-hidden"
                        >
                          <div
                            className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
                              isVerified
                                ? 'bg-emerald-50 border-emerald-200 border-l-4 border-l-emerald-600'
                                : 'bg-amber-50 border-amber-200 border-l-4 border-l-amber-500'
                            }`}
                          >
                            <div>
                              <div className="font-display font-bold text-sm text-[#102A43]">
                                {groupUnit}
                              </div>
                              <div className="text-[11px] text-slate-600">
                                {report.trainingDate} · {report.participantCount} {tr('Org', '人')} ·{' '}
                                {tr('PJ:', '负责人:')} {report.trainerName}
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold text-white ${
                                isVerified ? 'bg-emerald-600' : 'bg-amber-600'
                              }`}
                            >
                              {isVerified
                                ? tr(`TERVERIFIKASI · ${photos.length} Foto`, `已核验 · ${photos.length} 张`)
                                : tr(`MENUNGGU ACC · ${photos.length} Foto`, `待核验 · ${photos.length} 张`)}
                            </span>
                          </div>

                          {report.notes && (
                            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                              {tr('Catatan', '备注')}: {report.notes}
                            </div>
                          )}

                          <div
                            className={`p-3 grid gap-3 ${
                              photos.length === 1
                                ? 'grid-cols-1 max-w-md mx-auto'
                                : photos.length === 2
                                ? 'grid-cols-1 sm:grid-cols-2'
                                : 'grid-cols-1 sm:grid-cols-3'
                            }`}
                          >
                            {photos.map((src, idx) => (
                              <figure
                                key={`${groupUnit}-doc-img-${idx}`}
                                className="rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
                              >
                                <img
                                  src={src}
                                  alt={`${groupUnit} Foto ${idx + 1}`}
                                  className="w-full h-44 object-contain bg-slate-100"
                                />
                                <figcaption className="text-[10.5px] text-center text-slate-500 py-1 font-mono bg-white border-t border-slate-100">
                                  {groupUnit} · {tr('Foto', '照片')} {idx + 1}/{photos.length}
                                </figcaption>
                              </figure>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={tr('Hapus Materi Pelatihan', '删除培训资料')}
        itemLabel={deleteTarget ? `${deleteTarget.title} (${deleteTarget.materialType})` : ''}
        deleting={deletingMaterial}
        onCancel={() => {
          if (!deletingMaterial) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDeleteMaterial}
      />
    </div>
  );
}
