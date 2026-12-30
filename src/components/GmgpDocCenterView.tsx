import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Archive,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  FolderOpen,
  GraduationCap,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { AutoText } from './AutoText';
import { isChunkedCloudUrl, resolveCloudFileUrl } from '../lib/cloudFileStore';
import { listUsers } from '../lib/dbService';
import {
  deleteGmgpDocument,
  getUserGmgpDocAccess,
  isUncNetworkPath,
  listGmgpDocAccessEntries,
  listGmgpDocLogs,
  listGmgpDocuments,
  markGmgpNotificationRead,
  recordGmgpDocLog,
  saveGmgpDocAccess,
  subscribeGmgpNotifications,
  transitionGmgpDocumentStatus,
  type GmgpDocActor,
} from '../lib/gmgpDocService';
import {
  GMGP_DOC_ACCESS_ROLES,
  GMGP_DOC_CATEGORIES,
  GMGP_DOC_ROLE_DESC,
  GMGP_DOC_STATUSES,
  GMGP_DOC_STATUS_INFO,
  formatFileSize,
  resolveDefaultGmgpDocRole,
  type GmgpDocAccessEntry,
  type GmgpDocAccessRole,
  type GmgpDocCategory,
  type GmgpDocLog,
  type GmgpDocNotification,
  type GmgpDocStatus,
  type GmgpDocument,
  type UserProfile,
} from '../types/qmgp';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { GmgpDocDetailModal, GmgpDocFormModal } from './GmgpDocCenterModals';
import { MonthlyAttendancePanel } from './MonthlyAttendancePanel';
import { TrainingCenterPanel } from './TrainingCenterPanel';

type DocCenterTab =
  | 'dashboard'
  | 'documents'
  | 'attendance'
  | 'training'
  | 'approvals'
  | 'notifications'
  | 'logs'
  | 'access';

function formatLogTime(ts: unknown): string {
  if (!ts) return '-';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: unknown }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleString('id-ID');
  }
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleString('id-ID');
  }
  return '-';
}

export function GmgpDocumentCenterView() {
  const { profile, permissions } = useAuth();
  const {
    tr,
    docCategoryLabel,
    docCategoryShortLabel,
    docCategoryDesc,
    docSubCategoryLabel,
    docStatusLabel,
    docRoleLabel,
    docRoleDesc,
    docLogActionLabel,
    userRoleLabel,
  } = useLanguage();
  const [activeTab, setActiveTab] = useState<DocCenterTab>('dashboard');
  const [myAccess, setMyAccess] = useState<GmgpDocAccessEntry | null>(null);
  const [documents, setDocuments] = useState<GmgpDocument[]>([]);
  const [logs, setLogs] = useState<GmgpDocLog[]>([]);
  const [notifications, setNotifications] = useState<GmgpDocNotification[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [accessEntries, setAccessEntries] = useState<GmgpDocAccessEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | GmgpDocCategory>('ALL');
  const [subCategoryFilter, setSubCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | GmgpDocStatus>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [picFilter, setPicFilter] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('ALL');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit' | 'revision'>('create');
  const [formDoc, setFormDoc] = useState<GmgpDocument | null>(null);
  const [previewDoc, setPreviewDoc] = useState<GmgpDocument | null>(null);
  const [rejectTarget, setRejectTarget] = useState<GmgpDocument | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<GmgpDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [savingAccessUid, setSavingAccessUid] = useState<string | null>(null);

  const effectiveDocRole: GmgpDocAccessRole = useMemo(() => {
    if (profile?.role === 'Administrator' || profile?.role === 'Admin Statistik') {
      return 'Administrator';
    }
    return myAccess?.docRole || resolveDefaultGmgpDocRole(profile?.role);
  }, [profile?.role, myAccess?.docRole]);

  const canDownload = effectiveDocRole === 'Administrator' || myAccess?.canDownload !== false;
  const canUploadEdit =
    effectiveDocRole === 'Administrator' || effectiveDocRole === 'Pengelola Dokumen';
  const canApprove =
    effectiveDocRole === 'Administrator' || effectiveDocRole === 'Approver';
  const canDelete = effectiveDocRole === 'Administrator';
  const canManageAccess = profile?.role === 'Administrator';
  const canEditAttendance =
    profile?.role === 'Administrator' ||
    profile?.role === 'Admin Statistik' ||
    profile?.role === 'Penanggung Jawab' ||
    profile?.role === 'Wakil Penanggung Jawab';
  const canAdminVerifyAttendance =
    profile?.role === 'Administrator' ||
    profile?.role === 'Admin Statistik';
  const canApproveAttendance =
    profile?.role === 'Administrator' ||
    profile?.role === 'Supervisor';

  const actor: GmgpDocActor | null = useMemo(() => {
    if (!profile) return null;
    return {
      uid: profile.uid,
      name: profile.displayName,
      systemRole: profile.role,
      docRole: effectiveDocRole,
    };
  }, [profile, effectiveDocRole]);

  const loadWorkspace = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const accessDoc = await getUserGmgpDocAccess(profile.uid, profile.role);
      setMyAccess(accessDoc);
      const resolvedRole: GmgpDocAccessRole =
        profile.role === 'Administrator' || profile.role === 'Admin Statistik'
          ? 'Administrator'
          : accessDoc?.docRole || resolveDefaultGmgpDocRole(profile.role);

      const tasks: Promise<unknown>[] = [
        listGmgpDocuments(resolvedRole),
        listGmgpDocLogs(150),
      ];
      if (permissions.canManageUsers) {
        tasks.push(listUsers(false), listGmgpDocAccessEntries());
      }

      const res = await Promise.allSettled(tasks);
      if (res[0].status === 'fulfilled') {
        setDocuments(res[0].value as GmgpDocument[]);
      } else {
        setErrorMsg('Gagal memuat daftar dokumen GM-GP. Pastikan aturan Firestore terbaru sudah aktif.');
      }
      if (res[1].status === 'fulfilled') {
        setLogs(res[1].value as GmgpDocLog[]);
      }
      if (permissions.canManageUsers) {
        if (res[2]?.status === 'fulfilled') {
          setAllUsers(res[2].value as UserProfile[]);
        }
        if (res[3]?.status === 'fulfilled') {
          setAccessEntries(res[3].value as GmgpDocAccessEntry[]);
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat modul Pusat Dokumen Divisi.');
    } finally {
      setLoading(false);
    }
  }, [profile, permissions.canManageUsers]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!profile) return;
    const unsub = subscribeGmgpNotifications((items) => {
      setNotifications(items);
    });
    return unsub;
  }, [profile]);

  const visibleNotifications = useMemo(() => {
    return notifications.filter(
      (n) => n.targetRoles.includes(effectiveDocRole) || n.actorId === profile?.uid
    );
  }, [notifications, effectiveDocRole, profile?.uid]);

  const unreadCount = useMemo(() => {
    if (!profile) return 0;
    return visibleNotifications.filter((n) => !(n.readBy || []).includes(profile.uid)).length;
  }, [visibleNotifications, profile]);

  const stats = useMemo(() => {
    const byCategory = GMGP_DOC_CATEGORIES.map((c) => ({
      category: c.id,
      short: docCategoryShortLabel(c.id, c.shortLabel),
      label: docCategoryLabel(c.id),
      count: documents.filter((d) => d.category === c.id).length,
    }));
    return {
      total: documents.length,
      approved: documents.filter((d) => d.status === 'Approved' || d.status === 'Published').length,
      published: documents.filter((d) => d.status === 'Published').length,
      pendingReview: documents.filter((d) => d.status === 'Pending Review').length,
      underRevision: documents.filter((d) => d.isUnderRevision || d.status === 'Rejected').length,
      archived: documents.filter((d) => d.status === 'Archived').length,
      byCategory,
    };
  }, [documents, docCategoryLabel, docCategoryShortLabel]);

  const pendingQueue = useMemo(
    () => documents.filter((d) => d.status === 'Pending Review'),
    [documents]
  );

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const picQ = picFilter.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (subCategoryFilter !== 'ALL' && (d.subCategory || '') !== subCategoryFilter) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (dateFrom && d.issueDate < dateFrom) return false;
      if (dateTo && d.issueDate > dateTo) return false;
      if (picQ && !d.responsiblePerson.toLowerCase().includes(picQ)) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.documentCode.toLowerCase().includes(q) ||
        d.responsiblePerson.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.subCategory || '').toLowerCase().includes(q) ||
        (d.fileName || '').toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
      );
    });
  }, [documents, search, categoryFilter, subCategoryFilter, statusFilter, dateFrom, dateTo, picFilter]);

  const filteredLogs = useMemo(() => {
    if (logActionFilter === 'ALL') return logs;
    return logs.filter((l) => l.actionType === logActionFilter);
  }, [logs, logActionFilter]);

  const handleDownload = async (
    docItem: GmgpDocument,
    overrideUrl?: string,
    overrideName?: string
  ) => {
    if (!canDownload || !actor) {
      setErrorMsg('Anda tidak memiliki hak akses unduh untuk dokumen ini.');
      return;
    }
    const targetUrl = overrideUrl || docItem.fileUrl;
    const targetName =
      overrideName ||
      docItem.fileName ||
      `${docItem.documentCode}_${docItem.version}.txt`.replace(/[^\w.\-()]+/g, '_');

    try {
      if (targetUrl) {
        const resolvedUrl = isChunkedCloudUrl(targetUrl)
          ? await resolveCloudFileUrl(targetUrl, docItem.mimeType)
          : targetUrl;

        if (isUncNetworkPath(resolvedUrl)) {
          await navigator.clipboard?.writeText(resolvedUrl);
          setFeedback(
            tr(
              'Path jaringan lokal disalin. Tempel di Address Bar Windows File Explorer saat terhubung ke LAN.',
              '局域网路径已复制。请在连接公司内网时粘贴到 Windows 文件资源管理器地址栏打开。'
            )
          );
          return;
        } else if (resolvedUrl.startsWith('data:') || resolvedUrl.startsWith('blob:')) {
          const a = document.createElement('a');
          a.href = resolvedUrl;
          a.download = targetName;
          document.body.appendChild(a);
          a.click();
          a.remove();
        } else if (
          docItem.storageProvider === 'external-link' &&
          /^https?:\/\//i.test(resolvedUrl) &&
          (!overrideUrl || overrideUrl === docItem.fileUrl)
        ) {
          const a = document.createElement('a');
          a.href = resolvedUrl;
          a.target = '_blank';
          a.rel = 'noreferrer';
          document.body.appendChild(a);
          a.click();
          a.remove();
        } else {
          try {
            const res = await fetch(resolvedUrl);
            if (!res.ok) throw new Error('HTTP error');
            const blob = await res.blob();
            const objUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = objUrl;
            a.download = targetName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
          } catch {
            const a = document.createElement('a');
            a.href = resolvedUrl;
            a.download = targetName;
            a.target = '_blank';
            a.rel = 'noreferrer';
            document.body.appendChild(a);
            a.click();
            a.remove();
          }
        }
      } else {
        const textBody = [
          'PUSAT DOKUMEN DIVISI — DIVISI GM-GP',
          `Kode Dokumen     : ${docItem.documentCode}`,
          `Nama Dokumen     : ${docItem.title}`,
          `Kategori         : ${docItem.category}`,
          `Sub-Kategori     : ${docItem.subCategory || '-'}`,
          `Versi            : ${docItem.version}`,
          `Tanggal Terbit   : ${docItem.issueDate}`,
          `Pengunggah       : ${docItem.uploaderName}`,
          `Penanggung Jawab : ${docItem.responsiblePerson}`,
          `Status           : ${docItem.status}`,
          '',
          'DESKRIPSI:',
          docItem.description,
        ].join('\n');
        const blob = new Blob([textBody], { type: 'text/plain;charset=utf-8' });
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = targetName.endsWith('.txt') ? targetName : `${targetName}.txt`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
      }

      await recordGmgpDocLog({
        actionType: 'DOWNLOAD',
        documentId: docItem.id,
        documentCode: docItem.documentCode,
        documentTitle: docItem.title,
        category: docItem.category,
        details: `Mengunduh berkas ${targetName} (${docItem.version})`,
        actor,
      });
      setFeedback(`Dokumen ${docItem.documentCode} berhasil diunduh.`);
      listGmgpDocLogs(150).then(setLogs).catch(() => {});
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunduh dokumen.');
    }
  };

  const handleWorkflowAction = async (docItem: GmgpDocument, nextStatus: GmgpDocStatus) => {
    if (!actor) return;
    if (nextStatus === 'Rejected') {
      setRejectTarget(docItem);
      setRejectReason('');
      return;
    }
    setWorkflowBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await transitionGmgpDocumentStatus({
        doc: docItem,
        newStatus: nextStatus,
        actor,
      });
      setFeedback(`Status ${docItem.documentCode} berhasil diubah menjadi ${nextStatus}.`);
      setPreviewDoc(null);
      await loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses perubahan status dokumen.');
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !actor) return;
    if (rejectReason.trim().length < 3) {
      setErrorMsg('Alasan penolakan minimal 3 karakter.');
      return;
    }
    setWorkflowBusy(true);
    setErrorMsg(null);
    try {
      await transitionGmgpDocumentStatus({
        doc: rejectTarget,
        newStatus: 'Rejected',
        notes: rejectReason.trim(),
        actor,
      });
      setFeedback(`Dokumen ${rejectTarget.documentCode} ditolak dan dikembalikan untuk perbaikan.`);
      setRejectTarget(null);
      setPreviewDoc(null);
      await loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menolak dokumen.');
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleConfirmDelete = async (reason: string) => {
    if (!deleteTarget || !actor || !canDelete) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteGmgpDocument(deleteTarget, reason, actor);
      setFeedback(`Dokumen ${deleteTarget.documentCode} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus dokumen.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveAccess = async (
    targetUser: UserProfile,
    nextRole: GmgpDocAccessRole,
    nextDownload: boolean
  ) => {
    if (!actor || !canManageAccess) return;
    setSavingAccessUid(targetUser.uid);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await saveGmgpDocAccess(
        {
          targetUid: targetUser.uid,
          targetDisplayName: targetUser.displayName,
          docRole: nextRole,
          canDownload: nextDownload,
        },
        actor
      );
      setFeedback(
        `Hak akses ${targetUser.displayName} di Pusat Dokumen Divisi diperbarui menjadi ${nextRole}.`
      );
      const updated = await listGmgpDocAccessEntries();
      setAccessEntries(updated);
      listGmgpDocLogs(150).then(setLogs).catch(() => {});
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan pengaturan hak akses.');
    } finally {
      setSavingAccessUid(null);
    }
  };

  const activeSubCats =
    categoryFilter === 'ALL'
      ? []
      : GMGP_DOC_CATEGORIES.find((c) => c.id === categoryFilter)?.subCategories || [];

  const existingCodes = useMemo(() => documents.map((d) => d.documentCode), [documents]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="no-print bg-[#102A43] text-white rounded-2xl p-5 sm:p-6 border border-[#1b3a5c] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
            <Lock className="w-3.5 h-3.5" />
            <span>
              {tr(
                'KHUSUS INTERNAL DIVISI GM-GP · PENYIMPANAN CLOUD TERKENDALI',
                '仅限 GM-GP 部门内部 · 受控云端存储'
              )}
            </span>
          </div>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-white">
            {tr('PUSAT DOKUMEN DIVISI', '部门文件中心')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            {tr(
              'Pusat pengelolaan dokumen resmi internal Divisi GM-GP dengan 10 kategori utama, manajemen versi, persetujuan bertingkat, notifikasi, dan log aktivitas.',
              'GM-GP 部门官方内部文件中心，包含 10 大主分类、版本管理、多级审批、实时通知及活动日志。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-xs">
            <span className="text-sky-200">{tr('Hak Akses Anda', '您的权限')}:</span>{' '}
            <span className="font-bold text-white">{docRoleLabel(effectiveDocRole)}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold cursor-pointer min-h-[40px]"
          >
            <Bell className="w-4 h-4" />
            <span>{tr('Notifikasi', '通知')}</span>
            {unreadCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={loadWorkspace}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium cursor-pointer min-h-[40px]"
            title={tr('Muat ulang data dokumen', '刷新文件数据')}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canUploadEdit && (
            <button
              type="button"
              onClick={() => {
                setFormMode('create');
                setFormDoc(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e538e] text-white text-xs sm:text-sm font-semibold min-h-[40px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('Unggah Dokumen', '上传文件')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-1.5">
        {[
          { id: 'dashboard', label: tr('Dashboard', '总览看板'), icon: FolderOpen },
          { id: 'documents', label: `${tr('Dokumen', '文件列表')} (${documents.length})`, icon: FileText },
          { id: 'attendance', label: tr('Absensi dan Formulir', '考勤与表单'), icon: CalendarDays },
          { id: 'training', label: tr('Pusat Pelatihan', '培训中心'), icon: GraduationCap },
          { id: 'approvals', label: `${tr('Persetujuan', '待审批')} (${pendingQueue.length})`, icon: FileCheck2 },
          { id: 'notifications', label: `${tr('Notifikasi', '通知')} (${unreadCount})`, icon: Bell },
          { id: 'logs', label: tr('Riwayat Aktivitas', '活动日志'), icon: History },
          ...(canManageAccess ? [{ id: 'access', label: tr('Hak Akses', '权限管理'), icon: Shield }] : []),
        ].map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as DocCenterTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
                isActive
                  ? 'bg-[#102A43] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#102A43]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
            <StatCard title={tr('Total Dokumen', '文件总数')} value={stats.total} note={tr('Seluruh 10 kategori GM-GP', '全部 10 个部门分类')} accent="text-[#102A43]" icon={FileText} />
            <StatCard title={tr('Disetujui / Terbit', '已批准 / 已发布')} value={stats.approved} note={`${stats.published} ${tr('berstatus Published', '份已发布')}`} accent="text-emerald-700" icon={CheckCircle2} />
            <StatCard title={tr('Menunggu Persetujuan', '待审批文件')} value={stats.pendingReview} note={tr('Status Pending Review', '待审核状态')} accent="text-amber-700" icon={Clock} />
            <StatCard title={tr('Sedang Direvisi', '修订中')} value={stats.underRevision} note={tr('Revisi aktif / ditolak', '修订中或已驳回')} accent="text-[#2563A6]" icon={History} />
            <StatCard title={tr('Diarsipkan', '已归档')} value={stats.archived} note={tr('Status Archived', '已归档状态')} accent="text-slate-600" icon={Archive} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {tr('Distribusi Dokumen per Kategori (Divisi GM-GP)', '各分类文件数量分布（GM-GP 部门）')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr('Klik salah satu kartu kategori di bawah untuk membuka daftar dokumennya.', '点击下方任意分类卡片可查看该类文件列表。')}
                </p>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart
                    data={stats.byCategory}
                    margin={{ top: 8, right: 12, left: -16, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="short"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      angle={-25}
                      textAnchor="end"
                      interval={0}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="count" name={tr('Jumlah Dokumen', '文件数')} fill="#2563A6" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {tr('Aktivitas Terbaru', '最新活动记录')}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('logs')}
                  className="text-xs font-semibold text-[#2563A6] hover:underline cursor-pointer"
                >
                  {tr('Lihat Semua', '查看全部')}
                </button>
              </div>
              <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[260px]">
                {logs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    {tr(
                      'Belum ada aktivitas pengelolaan dokumen tercatat.',
                      '暂无文件管理活动记录。'
                    )}
                  </p>
                ) : (
                  logs.slice(0, 8).map((l) => (
                    <div key={l.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#2563A6] text-[10px]">
                          {docLogActionLabel(l.actionType)}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {formatLogTime(l.createdAt)}
                        </span>
                      </div>
                      <div className="text-[#102A43] font-medium mt-0.5 line-clamp-2">
                        <AutoText text={l.details} />
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {tr('Oleh', '操作人')}: {l.userName} ({docRoleLabel(l.userDocRole as GmgpDocAccessRole)})
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 10 Category Cards */}
          <div>
            <h3 className="font-display font-bold text-base text-[#102A43] mb-3">
              {tr('10 Kategori Utama Dokumen DIVISI GM-GP', 'GM-GP 部门 10 大文件主分类')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {GMGP_DOC_CATEGORIES.map((cat) => {
                const count = documents.filter((d) => d.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat.id);
                      setSubCategoryFilter('ALL');
                      setActiveTab('documents');
                    }}
                    className="text-left p-4 bg-white border border-slate-200 hover:border-[#2563A6] hover:bg-sky-50/40 rounded-xl transition-colors cursor-pointer flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-[#2563A6]">
                          {cat.codePrefix}
                        </span>
                        <span className="font-display font-bold text-lg text-[#102A43] tabular-nums">
                          {count}
                        </span>
                      </div>
                      <div className="font-semibold text-xs text-[#102A43] mt-2 leading-snug">
                        {docCategoryLabel(cat.id)}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                        {docCategoryDesc(cat.id, cat.description)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENTS LIST & SEARCH */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative md:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr(
                    'Cari nama dokumen, kode dokumen, kategori, nama file...',
                    '搜索文件名称、文件编号、分类或文件名...'
                  )}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                />
              </div>
              <input
                type="text"
                value={picFilter}
                onChange={(e) => setPicFilter(e.target.value)}
                placeholder={tr('Filter penanggung jawab...', '按负责人筛选...')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as 'ALL' | GmgpDocCategory);
                  setSubCategoryFilter('ALL');
                }}
                className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white min-h-[40px]"
              >
                <option value="ALL">{tr('Semua 10 Kategori', '全部 10 大分类')}</option>
                {GMGP_DOC_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {docCategoryLabel(c.id)}
                  </option>
                ))}
              </select>

              <select
                value={subCategoryFilter}
                onChange={(e) => setSubCategoryFilter(e.target.value)}
                disabled={categoryFilter === 'ALL'}
                className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white min-h-[40px] disabled:opacity-50"
              >
                <option value="ALL">{tr('Semua Sub-Kategori', '全部子分类')}</option>
                {activeSubCats.map((s) => (
                  <option key={s} value={s}>
                    {docSubCategoryLabel(s)}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | GmgpDocStatus)}
                className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white min-h-[40px]"
              >
                <option value="ALL">{tr('Semua Status', '全部状态')}</option>
                {GMGP_DOC_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {docStatusLabel(st)}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title={tr('Dari tanggal', '起始日期')}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono min-h-[40px]"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                title={tr('Sampai tanggal', '结束日期')}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono min-h-[40px]"
              />
            </div>

            {(search || categoryFilter !== 'ALL' || statusFilter !== 'ALL' || dateFrom || dateTo || picFilter) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('ALL');
                    setSubCategoryFilter('ALL');
                    setStatusFilter('ALL');
                    setDateFrom('');
                    setDateTo('');
                    setPicFilter('');
                  }}
                  className="text-xs font-medium text-[#2563A6] hover:underline cursor-pointer"
                >
                  {tr('Reset semua filter', '重置全部筛选')}
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{tr('Kode & Versi', '编号与版本')}</th>
                    <th className="py-3 px-4">{tr('Dokumen & Kategori', '文件与分类')}</th>
                    <th className="py-3 px-4">{tr('Terbit / PIC', '发布日期 / 负责人')}</th>
                    <th className="py-3 px-4">{tr('Status', '状态')}</th>
                    <th className="py-3 px-4 text-right">{tr('Aksi', '操作')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500 text-xs">
                        {tr('Memuat dokumen GM-GP...', '正在加载 GM-GP 文件...')}
                      </td>
                    </tr>
                  ) : filteredDocs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500 text-xs">
                        {tr(
                          'Tidak ada dokumen yang sesuai filter saat ini.',
                          '当前筛选条件下暂无符合的文件。'
                        )}
                        {effectiveDocRole === 'Viewer' &&
                          tr(
                            ' (Viewer hanya menampilkan dokumen berstatus Published.)',
                            '（仅查看权限仅显示已发布文件。）'
                          )}
                      </td>
                    </tr>
                  ) : (
                    filteredDocs.map((d) => {
                      const st = GMGP_DOC_STATUS_INFO[d.status];
                      return (
                        <tr key={d.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs font-bold text-[#102A43]">
                              {d.documentCode}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {d.version}
                              {d.revisionCount > 0 ? ` · Rev ${d.revisionCount}x` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 min-w-[240px]">
                            <div className="font-semibold text-[#102A43] text-sm">{d.title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {docCategoryLabel(d.category)}
                              {d.subCategory ? ` · ${docSubCategoryLabel(d.subCategory)}` : ''}
                            </div>
                            {d.storageProvider === 'external-link' && d.fileUrl ? (
                              isUncNetworkPath(d.fileUrl) ? (
                                <button
                                  type="button"
                                  onClick={() => handleDownload(d)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline mt-0.5 cursor-pointer text-left"
                                >
                                  <Copy className="w-3 h-3 shrink-0" />
                                  <span>{d.fileName || tr('Path Lokal LAN', '局域网路径')}</span>
                                </button>
                              ) : (
                                <a
                                  href={d.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563A6] hover:underline mt-0.5"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                  <span>{d.fileName || tr('Tautan Eksternal', '外部云端链接')}</span>
                                </a>
                              )
                            ) : d.fileName ? (
                              <div className="text-[11px] font-mono text-[#2563A6] mt-0.5">
                                {d.fileName} ({formatFileSize(d.fileSize)})
                              </div>
                            ) : null}
                          </td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            <div className="font-mono text-slate-700">{d.issueDate}</div>
                            <div className="text-slate-500">{d.responsiblePerson}</div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${st.badgeClass}`}>
                              {docStatusLabel(d.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(d)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#102A43] hover:bg-slate-100 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{tr('Lihat', '查看')}</span>
                              </button>
                              {canDownload && (
                                <button
                                  type="button"
                                  onClick={() => handleDownload(d)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                >
                                  {d.storageProvider === 'external-link' ? (
                                    isUncNetworkPath(d.fileUrl) ? (
                                      <Copy className="w-3.5 h-3.5" />
                                    ) : (
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    )
                                  ) : (
                                    <Download className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {d.storageProvider === 'external-link'
                                      ? isUncNetworkPath(d.fileUrl)
                                        ? tr('Salin Path', '复制路径')
                                        : tr('Buka Link', '打开链接')
                                      : tr('Unduh', '下载')}
                                  </span>
                                </button>
                              )}
                              {canUploadEdit && d.status !== 'Archived' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormMode('edit');
                                    setFormDoc(d);
                                    setFormOpen(true);
                                  }}
                                  className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  title={tr('Edit metadata', '编辑信息')}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(d)}
                                  className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                  title={tr('Hapus dokumen', '删除文件')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2.5: MONTHLY ATTENDANCE (ABSENSI BULANAN) */}
      {activeTab === 'attendance' && (
        <MonthlyAttendancePanel
          canEdit={canEditAttendance}
          canAdminVerify={canAdminVerifyAttendance}
          canApprove={canApproveAttendance}
          isAdminFullAccess={canAdminVerifyAttendance}
        />
      )}

      {/* TAB 2.6: TRAINING CENTER (PUSAT PELATIHAN) */}
      {activeTab === 'training' && <TrainingCenterPanel />}

      {/* TAB 3: APPROVAL QUEUE */}
      {activeTab === 'approvals' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {tr('Antrean Persetujuan Dokumen', '文件待审批队列')} ({pendingQueue.length})
            </h3>
            <p className="text-xs text-slate-500">
              {tr(
                'Dokumen berstatus Pending Review yang menunggu pemeriksaan dan keputusan Approver / Administrator.',
                '状态为“待审核”的文件，等待审批人或管理员检查并作出决定。'
              )}
            </p>
          </div>
          {pendingQueue.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              {tr(
                'Tidak ada dokumen yang sedang menunggu persetujuan saat ini.',
                '当前暂无等待审批的文件。'
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {pendingQueue.map((d) => (
                <div
                  key={d.id}
                  className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#102A43]">{d.documentCode}</span>
                      <span className="font-mono text-slate-500">{d.version}</span>
                      <span className="text-slate-600">{docCategoryLabel(d.category)}</span>
                    </div>
                    <div className="font-bold text-sm text-[#102A43]">{d.title}</div>
                    <div className="text-xs text-slate-600">
                      {tr('Diajukan oleh', '提交人')} {d.uploaderName} ·{' '}
                      {tr('Penanggung jawab', '负责人')}: {d.responsiblePerson}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(d)}
                      className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102A43] cursor-pointer"
                    >
                      {tr('Periksa', '审查')}
                    </button>
                    {canApprove && (
                      <>
                        <button
                          type="button"
                          disabled={workflowBusy}
                          onClick={() => handleWorkflowAction(d, 'Rejected')}
                          className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {tr('Tolak', '驳回')}
                        </button>
                        <button
                          type="button"
                          disabled={workflowBusy}
                          onClick={() => handleWorkflowAction(d, 'Approved')}
                          className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          {tr('Setujui', '批准')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#102A43]">
                {tr('Notifikasi Pusat Dokumen Divisi', '部门文件中心通知')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  'Pemberitahuan otomatis untuk dokumen baru, pengajuan persetujuan, revisi, dan pembaruan status.',
                  '新文件上传、审批提交、版本修订及状态更新的自动通知提醒。'
                )}
              </p>
            </div>
          </div>
          {visibleNotifications.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              {tr('Belum ada notifikasi baru.', '暂无新通知。')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleNotifications.map((n) => {
                const isRead = profile ? (n.readBy || []).includes(profile.uid) : true;
                return (
                  <div
                    key={n.id}
                    className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isRead ? 'bg-white border-slate-200' : 'bg-sky-50 border-sky-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        {!isRead && <span className="w-2 h-2 rounded-full bg-[#2563A6]" />}
                        <span className="font-bold text-[#102A43]">{n.title}</span>
                        <span className="text-[11px] text-slate-400">
                          {formatLogTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5">{n.message}</p>
                    </div>
                    {!isRead && n.id && profile && (
                      <button
                        type="button"
                        onClick={() => markGmgpNotificationRead(n.id!, profile.uid)}
                        className="px-3 py-1.5 rounded-lg border border-[#2563A6]/30 text-[#2563A6] font-semibold hover:bg-sky-100 shrink-0 cursor-pointer"
                      >
                        {tr('Tandai Dibaca', '标为已读')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ACTIVITY LOG */}
      {activeTab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base text-[#102A43]">
                {tr('Riwayat Aktivitas (Activity Log)', '操作活动日志 (Activity Log)')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  'Catatan permanen seluruh aktivitas upload, download, perubahan, revisi, persetujuan, penolakan, dan penghapusan.',
                  '永久记录所有上传、下载、修改、修订、批准、驳回及删除等操作。'
                )}
              </p>
            </div>
            <select
              value={logActionFilter}
              onChange={(e) => setLogActionFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">{tr('Semua Aktivitas', '全部操作')}</option>
              {[
                'UPLOAD',
                'DOWNLOAD',
                'EDIT',
                'REVISION',
                'SUBMIT_REVIEW',
                'APPROVE',
                'REJECT',
                'PUBLISH',
                'ARCHIVE',
                'DELETE',
                'ACCESS_CHANGE',
              ].map((act) => (
                <option key={act} value={act}>
                  {docLogActionLabel(act as any)}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-3">{tr('Waktu', '时间')}</th>
                  <th className="py-2.5 px-3">{tr('Aksi', '操作类型')}</th>
                  <th className="py-2.5 px-3">{tr('Pengguna & Peran', '用户与角色')}</th>
                  <th className="py-2.5 px-3">{tr('Dokumen / Keterangan', '文件 / 详细说明')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      {tr(
                        'Belum ada riwayat aktivitas untuk filter ini.',
                        '当前筛选条件下暂无活动日志。'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {formatLogTime(l.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#2563A6] whitespace-nowrap">
                        {docLogActionLabel(l.actionType)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-[#102A43]">{l.userName}</div>
                        <div className="text-slate-500">
                          {docRoleLabel(l.userDocRole as GmgpDocAccessRole)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <AutoText text={l.details} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: ACCESS CONTROL (ADMIN ONLY) */}
      {activeTab === 'access' && canManageAccess && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {tr(
                'Pengaturan Hak Akses Pusat Dokumen Divisi',
                '部门文件中心权限管理'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {tr(
                'Atur kewenangan khusus pengguna internal pada modul dokumen Divisi GM-GP.',
                '配置内部用户在 GM-GP 部门文件模块中的专属访问权限。'
              )}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {GMGP_DOC_ACCESS_ROLES.map((r) => (
              <div key={r} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-bold text-[#102A43]">{docRoleLabel(r)}</div>
                <div className="text-slate-600 mt-0.5 leading-snug">
                  {docRoleDesc(r, GMGP_DOC_ROLE_DESC[r])}
                </div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-3">{tr('Nama Pengguna', '用户姓名')}</th>
                  <th className="py-2.5 px-3">{tr('Jabatan Sistem', '系统角色')}</th>
                  <th className="py-2.5 px-3">{tr('Hak Akses Dokumen GM-GP', 'GM-GP 文件权限')}</th>
                  <th className="py-2.5 px-3">{tr('Izin Unduh', '允许下载')}</th>
                  <th className="py-2.5 px-3 text-right">{tr('Simpan', '保存')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allUsers.map((u) => {
                  const override = accessEntries.find((a) => a.uid === u.uid);
                  return (
                    <AccessRow
                      key={u.uid}
                      user={u}
                      initialRole={
                        u.role === 'Administrator'
                          ? 'Administrator'
                          : override?.docRole || resolveDefaultGmgpDocRole(u.role)
                      }
                      initialCanDownload={override ? override.canDownload : true}
                      saving={savingAccessUid === u.uid}
                      onSave={handleSaveAccess}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload / Edit / Revision Modal */}
      {actor && (
        <GmgpDocFormModal
          open={formOpen}
          mode={formMode}
          initialDoc={formDoc}
          defaultCategory={categoryFilter === 'ALL' ? 'ADMINISTRASI' : categoryFilter}
          existingCodes={existingCodes}
          actor={actor}
          onClose={() => setFormOpen(false)}
          onSaved={loadWorkspace}
        />
      )}

      {/* Detail / Preview / Workflow Modal */}
      <GmgpDocDetailModal
        docItem={previewDoc}
        docRole={effectiveDocRole}
        canDownload={canDownload}
        busy={workflowBusy}
        onClose={() => setPreviewDoc(null)}
        onDownload={handleDownload}
        onWorkflow={handleWorkflowAction}
        onOpenRevision={(d) => {
          setPreviewDoc(null);
          setFormMode('revision');
          setFormDoc(d);
          setFormOpen(true);
        }}
      />

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display font-bold text-base text-red-700">
              {tr('Tolak Dokumen', '驳回文件')} {rejectTarget.documentCode}
            </h3>
            <p className="text-xs text-slate-600">
              {tr(
                'Berikan alasan penolakan agar pengelola dapat memperbaiki dokumen ini.',
                '请填写驳回原因，以便文件管理员据此修订并重新提交。'
              )}
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              minLength={3}
              required
              placeholder={tr(
                'Contoh: Lampiran belum lengkap atau nomor surat belum sesuai...',
                '例如：附件不完整或文件编号格式有误...'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={workflowBusy}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {workflowBusy
                  ? tr('Memproses...', '处理中...')
                  : tr('Konfirmasi Tolak', '确认驳回')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Modal */}
      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={tr('Hapus Dokumen GM-GP', '删除 GM-GP 文件')}
        itemLabel={
          deleteTarget ? `${deleteTarget.documentCode} · ${deleteTarget.title}` : ''
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

function StatCard({
  title,
  value,
  note,
  accent,
  icon: Icon,
}: {
  title: string;
  value: number;
  note: string;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-600">{title}</span>
        <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
      </div>
      <div className="mt-2">
        <div className={`font-display text-2xl sm:text-3xl font-bold tabular-nums ${accent}`}>
          {value}
        </div>
        <div className="text-[11px] text-slate-500 mt-0.5">{note}</div>
      </div>
    </div>
  );
}

function AccessRow({
  user,
  initialRole,
  initialCanDownload,
  saving,
  onSave,
}: {
  user: UserProfile;
  initialRole: GmgpDocAccessRole;
  initialCanDownload: boolean;
  saving: boolean;
  onSave: (u: UserProfile, role: GmgpDocAccessRole, canDownload: boolean) => Promise<void>;
}) {
  const { tr, docRoleLabel, userRoleLabel } = useLanguage();
  const [role, setRole] = useState<GmgpDocAccessRole>(initialRole);
  const [canDl, setCanDl] = useState<boolean>(initialCanDownload);
  const isSysAdmin = user.role === 'Administrator';

  useEffect(() => {
    setRole(initialRole);
    setCanDl(initialCanDownload);
  }, [initialRole, initialCanDownload]);

  return (
    <tr className="hover:bg-slate-50">
      <td className="py-2.5 px-3">
        <div className="font-semibold text-[#102A43]">{user.displayName}</div>
        <div className="font-mono text-[10px] text-slate-400">{user.uid}</div>
      </td>
      <td className="py-2.5 px-3 text-slate-600">{userRoleLabel(user.role)}</td>
      <td className="py-2.5 px-3">
        <select
          value={role}
          disabled={isSysAdmin}
          onChange={(e) => setRole(e.target.value as GmgpDocAccessRole)}
          className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white disabled:opacity-60"
        >
          {GMGP_DOC_ACCESS_ROLES.map((r) => (
            <option key={r} value={r}>
              {docRoleLabel(r)}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2.5 px-3">
        <input
          type="checkbox"
          checked={isSysAdmin ? true : canDl}
          disabled={isSysAdmin}
          onChange={(e) => setCanDl(e.target.checked)}
          className="w-4 h-4 accent-[#2563A6] cursor-pointer"
        />
      </td>
      <td className="py-2.5 px-3 text-right">
        <button
          type="button"
          disabled={saving || isSysAdmin || (role === initialRole && canDl === initialCanDownload)}
          onClick={() => onSave(user, role, canDl)}
          className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white font-semibold disabled:opacity-40 cursor-pointer"
        >
          {isSysAdmin
            ? tr('Penuh', '全部权限')
            : saving
            ? tr('Menyimpan...', '保存中...')
            : tr('Simpan', '保存')}
        </button>
      </td>
    </tr>
  );
}
