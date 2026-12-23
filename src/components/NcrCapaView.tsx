import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Camera,
  Sparkles,
  CheckCircle2,
  GitPullRequest,
  X,
  Trash2,
  Award,
  AlertTriangle,
  MapPin,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  createCapa,
  createNcr,
  deleteCollectionRecord,
  updateCapa,
  updateNcrStatus,
  uploadEvidencePhoto,
} from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  ORG_GROUP_UNITS,
  VIOLATION_CATEGORIES,
  formatCodeNumber,
  generateDocId,
  sanitizeText,
  type CapaRecord,
  type CapaStatus,
  type InspectionRecord,
  type NcrRecord,
  type NcrReportType,
  type NcrSeverity,
  type NcrStatus,
  type OrgMember,
  type QualityDocument,
} from '../types/qmgp';

// ==================== LAPORAN PRESTASI & PELANGGARAN KARYAWAN ====================
interface NcrManagementViewProps {
  mode?: 'all' | 'prestasi' | 'pelanggaran';
  ncrs: NcrRecord[];
  orgMembers: OrgMember[];
  approvedDocs: QualityDocument[];
  prefillInspection?: InspectionRecord | null;
  onClearPrefill: () => void;
  onRefresh: () => Promise<void>;
  onCreateCapaFromNcr: (ncr: NcrRecord) => void;
}

export function NcrManagementView({
  mode = 'all',
  ncrs,
  orgMembers,
  approvedDocs,
  prefillInspection,
  onClearPrefill,
  onRefresh,
  onCreateCapaFromNcr,
}: NcrManagementViewProps) {
  const lockedType: NcrReportType | null =
    mode === 'prestasi' ? 'Prestasi' : mode === 'pelanggaran' ? 'Pelanggaran' : null;
  const codePrefix =
    mode === 'prestasi' ? 'LPR' : mode === 'pelanggaran' ? 'LPL' : 'LPP';

  const { profile, permissions, getIdToken } = useAuth();
  const { tr, ncrStatusLabel, severityLabel, groupUnitLabel, orgPositionLabel, locationLabel } =
    useLanguage();
  const [showForm, setShowForm] = useState(Boolean(prefillInspection && mode !== 'prestasi'));
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | NcrReportType>(lockedType || 'ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [aiDraftLoading, setAiDraftLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTargetNcr, setDeleteTargetNcr] = useState<NcrRecord | null>(null);
  const [deletingNcr, setDeletingNcr] = useState(false);

  const handleConfirmDeleteNcr = async (reason: string) => {
    if (!deleteTargetNcr?.id || !profile || !permissions.canDeleteRecords) return;
    setDeletingNcr(true);
    setErrorMsg(null);
    try {
      await deleteCollectionRecord(
        'ncr_records',
        deleteTargetNcr.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module:
            mode === 'prestasi'
              ? 'Laporan Prestasi Karyawan'
              : mode === 'pelanggaran'
              ? 'Laporan Pelanggaran Karyawan'
              : 'Prestasi & Pelanggaran Karyawan',
          details: `Hapus ${deleteTargetNcr.ncrNumber} (${deleteTargetNcr.responsiblePerson} · ${deleteTargetNcr.productName}) — ${reason}`,
          photoIds: deleteTargetNcr.photoIds,
        }
      );
      setDeleteTargetNcr(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghapus laporan.', '删除报告失败。'));
    } finally {
      setDeletingNcr(false);
    }
  };

  const [reportNumber, setReportNumber] = useState(() => formatCodeNumber(codePrefix));
  const [reportType, setReportType] = useState<NcrReportType>(lockedType || 'Pelanggaran');
  const [recipientScope, setRecipientScope] = useState<'INDIVIDU' | 'TIM'>('INDIVIDU');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedTeamMemberIds, setSelectedTeamMemberIds] = useState<string[]>([]);
  const [teamMemberSearch, setTeamMemberSearch] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [employeeIdCard, setEmployeeIdCard] = useState('');
  const [groupUnit, setGroupUnit] = useState<string>('GRUP A');
  const [awardLevel, setAwardLevel] = useState<'DIVISI' | 'DEPARTEMEN' | 'KAWASAN'>('DIVISI');
  const [reportTitle, setReportTitle] = useState(
    prefillInspection && mode !== 'prestasi' ? prefillInspection.productName || '' : ''
  );
  const [incidentLocation, setIncidentLocation] = useState(
    prefillInspection && mode !== 'prestasi' ? prefillInspection.location || '' : ''
  );
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<NcrSeverity>('Major');
  const [rootCause, setRootCause] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);

  const [verifyModalNcr, setVerifyModalNcr] = useState<NcrRecord | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<NcrStatus>('Verified');
  const [verifyNotes, setVerifyNotes] = useState('');

  useEffect(() => {
    setTypeFilter(lockedType || 'ALL');
    setReportType(lockedType || 'Pelanggaran');
    setReportNumber(formatCodeNumber(codePrefix));
    setStatusFilter('ALL');
    setSearch('');
    setShowForm(Boolean(prefillInspection && mode !== 'prestasi'));
  }, [mode, lockedType, codePrefix, prefillInspection]);

  useEffect(() => {
    if (prefillInspection && mode !== 'prestasi') {
      setShowForm(true);
      setReportType('Pelanggaran');
      setReportTitle(prefillInspection.productName || '');
      if (prefillInspection.location && prefillInspection.location !== '-') {
        setIncidentLocation(prefillInspection.location);
      }
      if (prefillInspection.groupUnit) {
        setGroupUnit(prefillInspection.groupUnit);
      }
      if (prefillInspection.picData?.penanggungJawabName) {
        setEmployeeName(prefillInspection.picData.penanggungJawabName);
        setEmployeeIdCard(prefillInspection.picData.penanggungJawabIdCard || '');
      }
    }
  }, [prefillInspection, mode]);

  const handleSelectOrgMember = (memberId: string) => {
    setSelectedMemberId(memberId);
    const m = orgMembers.find((item) => item.id === memberId);
    if (m) {
      setEmployeeName(m.fullName);
      setEmployeeIdCard(m.idCardNumber);
      setGroupUnit(m.groupUnit);
    }
  };

  const handleSelectRecipientScope = (nextScope: 'INDIVIDU' | 'TIM') => {
    setRecipientScope(nextScope);
    if (nextScope === 'TIM') {
      setSelectedMemberId('');
      setEmployeeIdCard('TIM');
      if (!employeeName.trim() || orgMembers.some((m) => m.fullName === employeeName)) {
        setEmployeeName(
          groupUnit === 'PIMPINAN'
            ? 'Tim Pimpinan & Admin Statistik'
            : `Tim ${groupUnit}`
        );
      }
    } else {
      setSelectedTeamMemberIds([]);
      setTeamMemberSearch('');
      if (employeeIdCard === 'TIM') {
        setEmployeeIdCard('');
      }
      if (employeeName.startsWith('Tim ')) {
        setEmployeeName('');
      }
    }
  };

  const selectedTeamMemberObjects = useMemo(() => {
    const idSet = new Set(selectedTeamMemberIds);
    return orgMembers.filter((m) => m.id && idSet.has(m.id));
  }, [orgMembers, selectedTeamMemberIds]);

  const filteredTeamMemberCandidates = useMemo(() => {
    const q = teamMemberSearch.trim().toLowerCase();
    return orgMembers.filter((m) => {
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.idCardNumber.toLowerCase().includes(q) ||
        m.groupUnit.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q)
      );
    });
  }, [orgMembers, teamMemberSearch]);

  const toggleTeamMember = (memberId?: string) => {
    if (!memberId) return;
    setSelectedTeamMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const selectAllMembersInCurrentUnit = () => {
    const matches =
      groupUnit === 'DIVISI QM-GP'
        ? orgMembers
        : orgMembers.filter((m) => m.groupUnit === groupUnit);
    const ids = matches.map((m) => m.id).filter(Boolean) as string[];
    setSelectedTeamMemberIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const awardLevelLabel = (val?: string) => {
    const upper = String(val || '').toUpperCase();
    if (upper === 'DIVISI' || upper === 'DIVIS') return tr('Divisi', '部门组级');
    if (upper === 'DEPARTEMEN') return tr('Departemen', '部级');
    if (upper === 'KAWASAN') return tr('Kawasan', '园区级');
    return val || '-';
  };

  const isAwardLevelValue = (val?: string) =>
    ['DIVISI', 'DIVIS', 'DEPARTEMEN', 'KAWASAN'].includes(String(val || '').toUpperCase());

  const handleAiDraftReport = async () => {
    setAiDraftLoading(true);
    setErrorMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          taskType: 'ncr_draft',
          userRole: profile?.role,
          documents: approvedDocs.slice(0, 5),
          payload: prefillInspection || {
            jenisLaporan: reportType,
            kategoriPenerima:
              recipientScope === 'TIM'
                ? reportType === 'Prestasi'
                  ? 'Prestasi Tim'
                  : 'Pelanggaran Tim'
                : reportType === 'Prestasi'
                ? 'Prestasi Karyawan'
                : 'Pelanggaran Karyawan',
            ...(reportType === 'Prestasi'
              ? { tingkatPenghargaan: awardLevel }
              : { lokasiKejadian: incidentLocation }),
            penerima: employeeName,
            idCard: employeeIdCard,
            anggotaTim:
              recipientScope === 'TIM' && selectedTeamMemberObjects.length > 0
                ? selectedTeamMemberObjects.map((m) => `${m.fullName} (${m.idCardNumber})`).join(', ')
                : undefined,
            grup: groupUnit,
            judul: reportTitle,
            uraianAwal: description,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || tr('Gagal menyusun draf laporan', '生成报告草稿失败'));
      setDescription((prev) =>
        (prev ? `${prev}\n\n${json.analysis}` : json.analysis).slice(0, 1900)
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghubungi layanan AI', '连接智能助手服务失败'));
    } finally {
      setAiDraftLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const tempId = generateDocId('ncr');
      const photoIds: string[] = [];
      for (const file of evidenceFiles.slice(0, 4)) {
        const up = await uploadEvidencePhoto({
          file,
          entityType: 'NCR',
          entityId: tempId,
          caption: `Bukti ${reportType} ${reportNumber}`,
          userId: profile.uid,
          userName: profile.displayName,
        });
        if (up.id) photoIds.push(up.id);
      }

      const isTeamMode = recipientScope === 'TIM';
      const finalIdCard = isTeamMode ? 'TIM' : employeeIdCard.trim();
      const finalInspectionNumber =
        reportType === 'Prestasi' ? awardLevel : incidentLocation;
      const formattedTeamMembers =
        isTeamMode && selectedTeamMemberObjects.length > 0
          ? sanitizeText(
              selectedTeamMemberObjects
                .map((m) => `${m.fullName} (${m.idCardNumber})`)
                .join(', '),
              1500
            )
          : '';

      await createNcr(
        {
          organizationId: 'PT_TTRI_QMGP',
          ncrNumber: sanitizeText(reportNumber, 60),
          reportType,
          ...(finalIdCard ? { employeeIdCard: sanitizeText(finalIdCard, 60) } : {}),
          ...(groupUnit ? { groupUnit: sanitizeText(groupUnit, 30) } : {}),
          ...(formattedTeamMembers ? { teamMembers: formattedTeamMembers } : {}),
          inspectionId: sanitizeText(
            isTeamMode ? 'TIM' : prefillInspection?.id || selectedMemberId || 'MANUAL',
            128
          ),
          inspectionNumber: sanitizeText(finalInspectionNumber, 60),
          productName: sanitizeText(reportTitle, 150),
          category: prefillInspection?.category || 'BAJA LEBAR',
          lotNumber: sanitizeText(finalIdCard || groupUnit, 60),
          description: sanitizeText(description, 2000),
          severity,
          rootCause: sanitizeText(rootCause, 2000),
          responsiblePerson: sanitizeText(employeeName, 120),
          targetDate: eventDate,
          status: reportType === 'Pelanggaran' ? 'CAPA Required' : 'Open',
          photoIds,
          createdBy: profile.uid,
          createdByName: profile.displayName,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );

      setReportNumber(formatCodeNumber(codePrefix));
      setRecipientScope('INDIVIDU');
      setSelectedMemberId('');
      setSelectedTeamMemberIds([]);
      setTeamMemberSearch('');
      setEmployeeName('');
      setEmployeeIdCard('');
      setAwardLevel('DIVISI');
      setReportTitle('');
      setIncidentLocation('');
      setDescription('');
      setRootCause('');
      setEvidenceFiles([]);
      setShowForm(false);
      onClearPrefill();
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (mode === 'prestasi'
            ? tr('Gagal menyimpan catatan prestasi.', '保存表彰记录失败。')
            : mode === 'pelanggaran'
            ? tr('Gagal menyimpan laporan pelanggaran.', '保存违规报告失败。')
            : tr('Gagal menyimpan laporan prestasi & pelanggaran.', '保存表彰与违规报告失败。'))
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySubmit = async () => {
    if (!verifyModalNcr?.id || !profile) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await updateNcrStatus({
        ncrId: verifyModalNcr.id,
        ncrNumber: verifyModalNcr.ncrNumber,
        previousStatus: verifyModalNcr.status,
        newStatus: verifyStatus,
        verificationNotes: verifyNotes,
        actor: { uid: profile.uid, name: profile.displayName, role: profile.role },
      });
      setVerifyModalNcr(null);
      setVerifyNotes('');
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memperbarui status verifikasi laporan.', '更新报告核验状态失败。'));
    } finally {
      setSubmitting(false);
    }
  };

  const scopedNcrs = useMemo(() => {
    if (mode === 'prestasi') return ncrs.filter((n) => n.reportType === 'Prestasi');
    if (mode === 'pelanggaran') return ncrs.filter((n) => n.reportType !== 'Prestasi');
    return ncrs;
  }, [ncrs, mode]);

  const counts = useMemo(() => {
    const prestasi = scopedNcrs.filter((n) => n.reportType === 'Prestasi').length;
    const pelanggaran = scopedNcrs.filter((n) => n.reportType !== 'Prestasi').length;
    const needFollowUp = scopedNcrs.filter(
      (n) => n.reportType !== 'Prestasi' && n.status !== 'Closed'
    ).length;
    const criticalCount = scopedNcrs.filter((n) => n.severity === 'Critical').length;
    const majorCount = scopedNcrs.filter((n) => n.severity === 'Major').length;
    const minorCount = scopedNcrs.filter((n) => n.severity === 'Minor').length;
    return {
      total: scopedNcrs.length,
      prestasi,
      pelanggaran,
      needFollowUp,
      criticalCount,
      majorCount,
      minorCount,
    };
  }, [scopedNcrs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedNcrs.filter((n) => {
      const resolvedType: NcrReportType = n.reportType === 'Prestasi' ? 'Prestasi' : 'Pelanggaran';
      if (typeFilter !== 'ALL' && resolvedType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      if (!q) return true;
      return (
        n.ncrNumber.toLowerCase().includes(q) ||
        n.productName.toLowerCase().includes(q) ||
        (n.inspectionNumber || '').toLowerCase().includes(q) ||
        (n.employeeIdCard || n.lotNumber || '').toLowerCase().includes(q) ||
        (n.groupUnit || '').toLowerCase().includes(q) ||
        (n.teamMembers || '').toLowerCase().includes(q) ||
        n.responsiblePerson.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q)
      );
    });
  }, [scopedNcrs, search, typeFilter, statusFilter]);

  const headerTitle =
    mode === 'prestasi'
      ? tr('Laporan Prestasi Karyawan', '员工表彰与绩效记录')
      : mode === 'pelanggaran'
      ? tr('Laporan Pelanggaran Karyawan', '员工违规行为报告')
      : tr('Laporan Prestasi dan Pelanggaran Karyawan', '员工表彰与违规记录');

  const headerSubtitle =
    mode === 'prestasi'
      ? tr(
          'Pencatatan pencapaian kerja, apresiasi keteladanan, lokasi, bukti foto, dan verifikasi prestasi personel Divisi QM-GP',
          '记录 QM-GP 部门员工工作成就、模范表彰、地点、照片佐证及核验情况'
        )
      : mode === 'pelanggaran'
      ? tr(
          'Pencatatan temuan pelanggaran di lapangan, lokasi kejadian, bukti foto, verifikasi, serta eskalasi evaluasi tindak lanjut',
          '记录现场违规问题、发生地点、照片佐证、核验及整改跟进升级'
        )
      : tr(
          'Pencatatan prestasi kerja karyawan, temuan pelanggaran di lapangan, lokasi kejadian, bukti foto, serta eskalasi tindak lanjut',
          '记录员工表彰、现场违规问题、发生地点、照片佐证及跟进处理'
        );

  const newButtonLabel =
    mode === 'prestasi'
      ? tr('Catat Prestasi Baru', '新增表彰记录')
      : mode === 'pelanggaran'
      ? tr('Buat Laporan Pelanggaran', '新建违规报告')
      : tr('Buat Laporan Baru', '新建报告');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {mode === 'prestasi' && (
            <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-emerald-700" />
            </div>
          )}
          {mode === 'pelanggaran' && (
            <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-red-700" />
            </div>
          )}
          <div>
            <h2 className="font-display font-bold text-lg text-[#102A43]">{headerTitle}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{headerSubtitle}</p>
          </div>
        </div>
        {permissions.canCreateNcr ? (
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                onClearPrefill();
              } else {
                if (lockedType) setReportType(lockedType);
                setShowForm(true);
              }
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-medium min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'prestasi'
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : mode === 'pelanggaran'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[#102A43] hover:bg-[#1a3a5c]'
            }`}
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? tr('Tutup Formulir', '关闭表单') : newButtonLabel}</span>
          </button>
        ) : (
          <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-600 font-medium shrink-0">
            {tr(
              'Input hanya untuk Admin, Penanggung Jawab & Wakil PJ',
              '仅管理员、负责人及副负责人可填报'
            )}
          </div>
        )}
      </div>

      {/* Summary Strip */}
      {mode === 'prestasi' ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs text-slate-500">{tr('Total Prestasi', '表彰总数')}</div>
            <div className="font-display text-2xl font-bold text-[#102A43] tabular-nums mt-1">
              {counts.total}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-emerald-700 font-medium">{tr('Prestasi Teladan', '典范表彰 (特等)')}</div>
            <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1">
              {counts.criticalCount}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-[#2563A6] font-medium">{tr('Prestasi Menonjol', '突出表现 (一等)')}</div>
            <div className="font-display text-2xl font-bold text-[#2563A6] tabular-nums mt-1">
              {counts.majorCount}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-600 font-medium">{tr('Apresiasi Baik', '良好表扬')}</div>
            <div className="font-display text-2xl font-bold text-slate-700 tabular-nums mt-1">
              {counts.minorCount}
            </div>
          </div>
        </div>
      ) : mode === 'pelanggaran' ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs text-slate-500">{tr('Total Pelanggaran', '违规总数')}</div>
            <div className="font-display text-2xl font-bold text-[#102A43] tabular-nums mt-1">
              {counts.total}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-red-700 font-medium">{tr('Pelanggaran Berat', '严重违规')}</div>
            <div className="font-display text-2xl font-bold text-red-700 tabular-nums mt-1">
              {counts.criticalCount}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-amber-700 font-medium">{tr('Pelanggaran Sedang', '中度违规')}</div>
            <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-1">
              {counts.majorCount}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-[#2563A6] font-medium">{tr('Pelanggaran Aktif', '待处理违规')}</div>
            <div className="font-display text-2xl font-bold text-[#2563A6] tabular-nums mt-1">
              {counts.needFollowUp}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs text-slate-500">{tr('Total Laporan', '报告总数')}</div>
            <div className="font-display text-2xl font-bold text-[#102A43] tabular-nums mt-1">
              {counts.total}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-emerald-700 font-medium">{tr('Catatan Prestasi', '表彰记录')}</div>
            <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1">
              {counts.prestasi}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-red-700 font-medium">{tr('Temuan Pelanggaran', '违规问题')}</div>
            <div className="font-display text-2xl font-bold text-red-700 tabular-nums mt-1">
              {counts.pelanggaran}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-amber-700 font-medium">{tr('Pelanggaran Aktif', '待处理违规')}</div>
            <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-1">
              {counts.needFollowUp}
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {mode === 'prestasi'
                ? tr('Formulir Catatan Prestasi Karyawan', '员工表彰记录表单')
                : mode === 'pelanggaran'
                ? tr('Formulir Laporan Pelanggaran Karyawan', '员工违规报告表单')
                : tr('Formulir Laporan Prestasi / Pelanggaran Karyawan', '员工表彰 / 违规报告表单')}
            </h3>
            <button
              type="button"
              onClick={handleAiDraftReport}
              disabled={aiDraftLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2563A6] text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {aiDraftLoading
                  ? tr('Menyusun Draf...', '正在起草...')
                  : tr('Bantu Susun Uraian (AI)', '智能起草描述 (AI)')}
              </span>
            </button>
          </div>

          {/* Jenis Laporan Toggle (only shown in combined mode) */}
          {!lockedType && (
            <div>
              <span className="block text-xs font-medium text-slate-600 mb-1.5">
                {tr('Jenis Laporan *', '报告类型 *')}
              </span>
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <button
                  type="button"
                  onClick={() => setReportType('Pelanggaran')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[44px] ${
                    reportType === 'Pelanggaran'
                      ? 'bg-red-700 border-red-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>{tr('Temuan Pelanggaran', '违规问题')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportType('Prestasi')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[44px] ${
                    reportType === 'Prestasi'
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Award className="w-4 h-4" />
                  <span>{tr('Catatan Prestasi', '表彰记录')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Recipient / Subject Scope Toggle (for BOTH Prestasi & Pelanggaran) */}
          <div
            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              reportType === 'Prestasi'
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-red-50/70 border-red-200'
            }`}
          >
            <div className="text-xs">
              <div
                className={`font-bold ${
                  reportType === 'Prestasi' ? 'text-emerald-900' : 'text-red-900'
                }`}
              >
                {reportType === 'Prestasi'
                  ? tr('Kategori Penerima Prestasi', '表彰对象类别')
                  : tr('Kategori Pihak Terkait Pelanggaran', '违规对象类别')}
              </div>
              <div
                className={`text-[11px] ${
                  reportType === 'Prestasi' ? 'text-emerald-800' : 'text-red-800'
                }`}
              >
                {reportType === 'Prestasi'
                  ? tr(
                      'Pilih prestasi perorangan (karyawan) atau penghargaan untuk satu tim/grup kerja.',
                      '请选择个人（员工）表彰或团队/班组表彰。'
                    )
                  : tr(
                      'Pilih pelanggaran perorangan (karyawan) atau temuan untuk satu tim/grup kerja.',
                      '请选择个人（员工）违规或团队/班组违规。'
                    )}
              </div>
            </div>
            <div
              className={`inline-flex p-1 rounded-lg bg-white border shrink-0 ${
                reportType === 'Prestasi' ? 'border-emerald-200' : 'border-red-200'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectRecipientScope('INDIVIDU')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  recipientScope === 'INDIVIDU'
                    ? reportType === 'Prestasi'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-red-700 text-white'
                    : reportType === 'Prestasi'
                    ? 'text-slate-600 hover:text-emerald-800'
                    : 'text-slate-600 hover:text-red-800'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{tr('Karyawan / Individu', '个人员工')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectRecipientScope('TIM')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  recipientScope === 'TIM'
                    ? reportType === 'Prestasi'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-red-700 text-white'
                    : reportType === 'Prestasi'
                    ? 'text-slate-600 hover:text-emerald-800'
                    : 'text-slate-600 hover:text-red-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {reportType === 'Prestasi'
                    ? tr('Prestasi Tim', '团队表彰')
                    : tr('Pelanggaran Tim', '团队违规')}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Nomor Laporan Otomatis *', '自动生成报告编号 *')}
              </span>
              <input
                type="text"
                value={reportNumber}
                onChange={(e) => setReportNumber(e.target.value)}
                minLength={3}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>

            {recipientScope === 'TIM' ? (
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  {tr('Pilih Tim / Unit Kerja QM-GP', '选择 QM-GP 团队 / 班组')}
                </span>
                <select
                  value={groupUnit}
                  onChange={(e) => {
                    const nextUnit = e.target.value;
                    setGroupUnit(nextUnit);
                    setEmployeeName(
                      nextUnit === 'PIMPINAN'
                        ? 'Tim Pimpinan & Admin Statistik'
                        : `Tim ${nextUnit}`
                    );
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                >
                  <option value="DIVISI QM-GP">{tr('Tim Divisi QM-GP', 'QM-GP 部门团队')}</option>
                  {ORG_GROUP_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u === 'PIMPINAN'
                        ? tr('Tim Pimpinan & Admin Statistik', '管理层与统计行政团队')
                        : `${tr('Tim', '团队')} ${groupUnitLabel(u)}`}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  {tr('Pilih dari Struktur Organisasi QM-GP', '从 QM-GP 组织架构中选择')}
                </span>
                <select
                  value={selectedMemberId}
                  onChange={(e) => handleSelectOrgMember(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                >
                  <option value="">
                    {tr('-- Pilih Karyawan (atau isi manual) --', '-- 选择员工（或手动填写）--')}
                  </option>
                  {orgMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} · {m.idCardNumber} ({groupUnitLabel(m.groupUnit)} / {orgPositionLabel(m.position)})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {recipientScope === 'TIM'
                  ? tr('Nama Tim / Kelompok *', '团队 / 班组名称 *')
                  : tr('Nama Karyawan / Personel *', '员工姓名 *')}
              </span>
              <input
                type="text"
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
                placeholder={
                  recipientScope === 'TIM'
                    ? tr('Contoh: Tim Inspeksi Grup C', '示例：C 组检验团队')
                    : tr('Nama lengkap karyawan', '请输入员工全名')
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            {recipientScope === 'TIM' ? (
              <div className="sm:col-span-2 lg:col-span-3 space-y-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-semibold text-[#102A43]">
                      {tr(
                        'Identitas Penerima — Pilih Karyawan & ID Card dari Database QM-GP',
                        '对象身份 — 从 QM-GP 数据库选择员工与工牌号'
                      )}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      {selectedTeamMemberObjects.length > 0
                        ? tr(
                            `${selectedTeamMemberObjects.length} karyawan dipilih (beserta nomor ID Card).`,
                            `已选择 ${selectedTeamMemberObjects.length} 名员工（含工牌号）。`
                          )
                        : tr(
                            'Opsional: pilih satu atau lebih karyawan dari database, atau biarkan kosong untuk mencakup seluruh anggota unit.',
                            '可选：从数据库选择一名或多名员工，或留空以涵盖全体成员。'
                          )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllMembersInCurrentUnit}
                      className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-300 text-[#102A43] hover:bg-slate-100 cursor-pointer"
                    >
                      {tr('Pilih Semua Unit', '全选当前单位')}
                    </button>
                    {selectedTeamMemberIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTeamMemberIds([])}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        {tr('Bersihkan', '清空')}
                      </button>
                    )}
                  </div>
                </div>

                {/* Selected Employee Chips */}
                {selectedTeamMemberObjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTeamMemberObjects.map((m) => (
                      <span
                        key={m.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                          reportType === 'Prestasi'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-red-50 border-red-200 text-red-900'
                        }`}
                      >
                        <span>{m.fullName}</span>
                        <span className="font-mono opacity-80">({m.idCardNumber})</span>
                        <button
                          type="button"
                          onClick={() => toggleTeamMember(m.id)}
                          className="hover:opacity-70 cursor-pointer"
                          aria-label={tr('Hapus karyawan', '移除员工')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Search + Checkbox List */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={teamMemberSearch}
                    onChange={(e) => setTeamMemberSearch(e.target.value)}
                    placeholder={tr(
                      'Cari nama karyawan, nomor ID Card, atau grup...',
                      '搜索员工姓名、工牌号或班组...'
                    )}
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
                  {filteredTeamMemberCandidates.length === 0 ? (
                    <div className="col-span-full py-4 text-center text-xs text-slate-500">
                      {tr(
                        'Tidak ada karyawan ditemukan di database.',
                        '数据库中未找到匹配的员工。'
                      )}
                    </div>
                  ) : (
                    filteredTeamMemberCandidates.map((m) => {
                      const checked = Boolean(m.id && selectedTeamMemberIds.includes(m.id));
                      return (
                        <label
                          key={m.id}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? reportType === 'Prestasi'
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : 'bg-red-50 border-red-300 text-red-950'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTeamMember(m.id)}
                            className="mt-0.5 rounded border-slate-300 cursor-pointer"
                          />
                          <div className="min-w-0 leading-tight">
                            <div className="font-semibold truncate">{m.fullName}</div>
                            <div className="font-mono text-[10px] text-slate-500 mt-0.5 truncate">
                              {m.idCardNumber} · {groupUnitLabel(m.groupUnit)}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  {tr('Nomor ID Card Karyawan', '员工工牌号')}
                </span>
                <input
                  type="text"
                  value={employeeIdCard}
                  onChange={(e) => setEmployeeIdCard(e.target.value)}
                  placeholder={tr('Contoh: TTRI-QM-014', '示例：TTRI-QM-014')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                />
              </label>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Unit / Grup Kerja', '所属班组/单位')}
              </span>
              <select
                value={groupUnit}
                onChange={(e) => setGroupUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                {recipientScope === 'TIM' && (
                  <option value="DIVISI QM-GP">{tr('Divisi QM-GP', 'QM-GP 部门')}</option>
                )}
                {ORG_GROUP_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u === 'PIMPINAN' ? tr('Pimpinan & Admin Statistik', '管理层与统计行政') : groupUnitLabel(u)}
                  </option>
                ))}
              </select>
            </label>

            {reportType === 'Prestasi' ? (
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  {tr('Tingkat Penghargaan *', '获奖级别 *')}
                </span>
                <select
                  value={awardLevel}
                  onChange={(e) =>
                    setAwardLevel(e.target.value as 'DIVISI' | 'DEPARTEMEN' | 'KAWASAN')
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px] font-medium text-[#102A43]"
                  required
                >
                  <option value="DIVISI">{tr('Divisi', '部门组级 (Divisi)')}</option>
                  <option value="DEPARTEMEN">{tr('Departemen', '部级 (Departemen)')}</option>
                  <option value="KAWASAN">{tr('Kawasan', '园区级 (Kawasan)')}</option>
                </select>
              </label>
            ) : (
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  {tr('Lokasi Kejadian *', '发生地点 *')}
                </span>
                <input
                  type="text"
                  value={incidentLocation}
                  onChange={(e) => setIncidentLocation(e.target.value)}
                  placeholder={tr(
                    'Isi lokasi kejadian (mis. Area Slab G6 / K3 / 3F)',
                    '填写发生地点（如 G6 钢坯区 / K3 / 3F）'
                  )}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                  required
                />
              </label>
            )}

            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {reportType === 'Prestasi'
                  ? tr('Judul Prestasi Kerja *', '表彰事迹标题 *')
                  : tr('Judul Temuan Pelanggaran *', '违规问题标题 *')}
              </span>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder={
                  reportType === 'Prestasi'
                    ? tr(
                        'Contoh: Deteksi dini cacat kritis & zero-defect shift pagi',
                        '示例：早班提前发现严重缺陷，实现零不良发货'
                      )
                    : tr(
                        'Contoh: Tidak menggunakan APD lengkap / melewati prosedur cek area G6',
                        '示例：未完整佩戴劳保用品 / 跳过 G6 区域检验流程'
                      )
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {reportType === 'Prestasi'
                  ? tr('Tingkat Apresiasi', '表彰等级')
                  : tr('Tingkat Pelanggaran', '违规等级')}
              </span>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as NcrSeverity)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Minor">{severityLabel(reportType, 'Minor')}</option>
                <option value="Major">{severityLabel(reportType, 'Major')}</option>
                <option value="Critical">{severityLabel(reportType, 'Critical')}</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Tanggal Kejadian / Pencatatan *', '发生/记录日期 *')}
              </span>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Foto Bukti Lapangan', '现场照片佐证')}
              </span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 cursor-pointer min-h-[42px]">
                <Camera className="w-4 h-4 text-slate-500" />
                <span>
                  {evidenceFiles.length > 0
                    ? tr(`${evidenceFiles.length} file dipilih`, `已选择 ${evidenceFiles.length} 张照片`)
                    : tr('Unggah foto bukti', '上传佐证照片')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setEvidenceFiles(Array.from(e.target.files || []))}
                  className="hidden"
                />
              </label>
            </label>
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              {reportType === 'Prestasi'
                ? tr('Uraian / Kronologi Prestasi *', '表彰事迹经过描述 *')
                : tr('Uraian / Kronologi Pelanggaran di Lapangan *', '现场违规经过描述 *')}
            </span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              minLength={3}
              placeholder={tr(
                'Jelaskan kejadian secara objektif beserta lokasi dan dampaknya...',
                '请客观描述事件经过、具体地点及相关影响...'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              {tr('Catatan Awal / Faktor Pendukung di Lapangan', '初步说明 / 现场相关因素')}
            </span>
            <textarea
              rows={2}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              placeholder={tr(
                'Catatan pengawas lapangan atau kondisi awal saat kejadian...',
                '现场主管说明或事发时的初始情况...'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                onClearPrefill();
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer"
            >
              {tr('Batal', '取消')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-sm font-semibold hover:bg-[#1e5088] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? tr('Menyimpan...', '保存中...') : tr('Simpan Laporan', '保存报告')}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr(
              'Cari no. laporan, nama karyawan, lokasi kejadian, ID Card, atau grup...',
              '搜索报告编号、员工姓名、发生地点、工牌号或班组...'
            )}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
          />
        </div>
        {!lockedType && (
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | NcrReportType)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
          >
            <option value="ALL">{tr('Semua Jenis (Prestasi & Pelanggaran)', '全部类型（表彰与违规）')}</option>
            <option value="Pelanggaran">{tr('Pelanggaran Saja', '仅违规记录')}</option>
            <option value="Prestasi">{tr('Prestasi Saja', '仅表彰记录')}</option>
          </select>
        )}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
        >
          <option value="ALL">{tr('Semua Status', '全部状态')}</option>
          <option value="Open">{ncrStatusLabel('Open')}</option>
          <option value="In Review">{ncrStatusLabel('In Review')}</option>
          {mode !== 'prestasi' && <option value="CAPA Required">{ncrStatusLabel('CAPA Required')}</option>}
          <option value="Verified">{ncrStatusLabel('Verified')}</option>
          <option value="Closed">{ncrStatusLabel('Closed')}</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{tr('No. Laporan', '报告编号')}</th>
                {!lockedType && <th className="py-3 px-4">{tr('Jenis', '类型')}</th>}
                <th className="py-3 px-4">{tr('Karyawan & Grup', '员工与班组')}</th>
                <th className="py-3 px-4">{tr('Judul, Lokasi & Uraian', '标题、地点与说明')}</th>
                <th className="py-3 px-4">
                  {mode === 'prestasi'
                    ? tr('Tingkat Apresiasi', '表彰等级')
                    : mode === 'pelanggaran'
                    ? tr('Tingkat Pelanggaran', '违规等级')
                    : tr('Klasifikasi', '分级类别')}
                </th>
                <th className="py-3 px-4">{tr('Tanggal', '日期')}</th>
                <th className="py-3 px-4">{tr('Status', '状态')}</th>
                <th className="py-3 px-4 text-right">{tr('Aksi', '操作')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={lockedType ? 7 : 8} className="py-12 text-center text-slate-500">
                    {mode === 'prestasi'
                      ? tr('Belum ada catatan prestasi karyawan tercatat.', '暂无员工表彰记录。')
                      : mode === 'pelanggaran'
                      ? tr('Belum ada laporan pelanggaran karyawan tercatat.', '暂无员工违规报告记录。')
                      : tr('Belum ada laporan prestasi atau pelanggaran karyawan tercatat.', '暂无员工表彰或违规报告记录。')}
                  </td>
                </tr>
              ) : (
                filtered.map((n) => {
                  const isPrestasi = n.reportType === 'Prestasi';
                  const idCard = n.employeeIdCard || n.lotNumber || '-';
                  return (
                    <tr key={n.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#102A43] whitespace-nowrap">
                        {n.ncrNumber}
                      </td>
                      {!lockedType && (
                        <td className="py-3 px-4 text-xs font-bold whitespace-nowrap">
                          <span className={isPrestasi ? 'text-emerald-700' : 'text-red-700'}>
                            {isPrestasi ? tr('Prestasi', '表彰') : tr('Pelanggaran', '违规')}
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <div className="font-semibold text-[#102A43] inline-flex items-center gap-1.5 whitespace-nowrap">
                          {idCard === 'TIM' && (
                            <Users
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isPrestasi ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            />
                          )}
                          <span>{n.responsiblePerson}</span>
                        </div>
                        <div className="font-mono text-slate-500 whitespace-nowrap">
                          {idCard === 'TIM'
                            ? isPrestasi
                              ? tr('Prestasi Tim', '团队表彰')
                              : tr('Pelanggaran Tim', '团队违规')
                            : idCard}
                          {n.groupUnit ? ` · ${groupUnitLabel(n.groupUnit)}` : ''}
                        </div>
                        {n.teamMembers && (
                          <div className="text-[11px] text-slate-600 mt-1 max-w-xs whitespace-normal break-words leading-snug">
                            <span className="font-semibold">{tr('Anggota', '成员')}:</span>{' '}
                            {n.teamMembers}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#102A43]">{n.productName}</div>
                        {n.inspectionNumber && (
                          <div
                            className={`inline-flex items-center gap-1 text-[11px] font-medium mt-0.5 ${
                              isPrestasi && isAwardLevelValue(n.inspectionNumber)
                                ? 'text-emerald-700'
                                : 'text-[#2563A6]'
                            }`}
                          >
                            {isPrestasi && isAwardLevelValue(n.inspectionNumber) ? (
                              <>
                                <Award className="w-3 h-3" />
                                <span>
                                  {tr('Tingkat Penghargaan', '获奖级别')}:{' '}
                                  {awardLevelLabel(n.inspectionNumber)}
                                </span>
                              </>
                            ) : (
                              <>
                                <MapPin className="w-3 h-3" />
                                <span>
                                  {tr('Lokasi', '地点')}: {locationLabel(n.inspectionNumber)}
                                </span>
                              </>
                            )}
                          </div>
                        )}
                        <div className="text-xs text-slate-500 truncate max-w-md">{n.description}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            isPrestasi
                              ? 'text-emerald-700'
                              : n.severity === 'Critical'
                              ? 'text-red-700'
                              : n.severity === 'Major'
                              ? 'text-amber-700'
                              : 'text-[#2563A6]'
                          }
                        >
                          {severityLabel(n.reportType, n.severity)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {n.targetDate}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        {ncrStatusLabel(n.status)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {permissions.canManageCapa && !isPrestasi && n.status !== 'Closed' && (
                            <button
                              type="button"
                              onClick={() => onCreateCapaFromNcr(n)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
                            >
                              <GitPullRequest className="w-3.5 h-3.5" />
                              <span>{tr('Tindak Lanjut', '跟进整改')}</span>
                            </button>
                          )}
                          {permissions.canCloseNcr && n.status !== 'Closed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyModalNcr(n);
                                setVerifyStatus(n.status === 'Verified' ? 'Closed' : 'Verified');
                                setVerifyNotes(n.verificationNotes || '');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#102A43] text-white text-xs font-medium hover:bg-[#1b3c5c] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{tr('Verifikasi', '核验')}</span>
                            </button>
                          )}
                          {permissions.canDeleteRecords && n.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTargetNcr(n)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{tr('Hapus', '删除')}</span>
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

      {/* Verify / Close Modal */}
      {verifyModalNcr && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#102A43]">
                {tr('Verifikasi Laporan', '核验报告')} {verifyModalNcr.ncrNumber}
              </h3>
              <button
                type="button"
                onClick={() => setVerifyModalNcr(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Status Baru', '新状态')}
              </span>
              <select
                value={verifyStatus}
                onChange={(e) => setVerifyStatus(e.target.value as NcrStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="In Review">{ncrStatusLabel('In Review')}</option>
                <option value="CAPA Required">{ncrStatusLabel('CAPA Required')}</option>
                <option value="Verified">{ncrStatusLabel('Verified')}</option>
                <option value="Closed">{ncrStatusLabel('Closed')}</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Catatan Verifikasi Pimpinan', '主管核验意见')}
              </span>
              <textarea
                rows={3}
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyModalNcr(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="button"
                onClick={handleVerifySubmit}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? tr('Menyimpan...', '保存中...') : tr('Simpan Status', '保存状态')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTargetNcr)}
        title={
          mode === 'prestasi'
            ? tr('Hapus Catatan Prestasi', '删除表彰记录')
            : mode === 'pelanggaran'
            ? tr('Hapus Laporan Pelanggaran', '删除违规报告')
            : tr('Hapus Laporan Prestasi / Pelanggaran', '删除表彰/违规报告')
        }
        itemLabel={
          deleteTargetNcr
            ? `${deleteTargetNcr.ncrNumber} · ${deleteTargetNcr.responsiblePerson} (${deleteTargetNcr.productName})`
            : ''
        }
        deleting={deletingNcr}
        onCancel={() => setDeleteTargetNcr(null)}
        onConfirm={handleConfirmDeleteNcr}
      />
    </div>
  );
}

// ==================== EVALUASI TINDAK LANJUT TEMUAN PELANGGARAN LAPANGAN ====================
interface CapaManagementViewProps {
  capas: CapaRecord[];
  ncrs: NcrRecord[];
  approvedDocs: QualityDocument[];
  prefillNcr?: NcrRecord | null;
  onClearPrefill: () => void;
  onRefresh: () => Promise<void>;
}

const GRUP_OPTIONS = ['GRUP A', 'GRUP B', 'GRUP C', 'PIMPINAN & STAT'];

export function CapaManagementView({
  capas,
  ncrs,
  approvedDocs,
  prefillNcr,
  onClearPrefill,
  onRefresh,
}: CapaManagementViewProps) {
  const { profile, permissions, getIdToken } = useAuth();
  const { tr, capaStatusLabel, violationTitle, violationDesc, groupUnitLabel } = useLanguage();
  const [showForm, setShowForm] = useState(Boolean(prefillNcr));
  const [submitting, setSubmitting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTargetCapa, setDeleteTargetCapa] = useState<CapaRecord | null>(null);
  const [deletingCapa, setDeletingCapa] = useState(false);

  const handleConfirmDeleteCapa = async (reason: string) => {
    if (!deleteTargetCapa?.id || !profile || !permissions.canDeleteRecords) return;
    setDeletingCapa(true);
    setErrorMsg(null);
    try {
      await deleteCollectionRecord(
        'capa_records',
        deleteTargetCapa.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module: 'Evaluasi Tindak Lanjut Pelanggaran',
          details: `Hapus ${deleteTargetCapa.capaNumber} (Terkait ${deleteTargetCapa.violationCategory || deleteTargetCapa.ncrNumber}) — ${reason}`,
        }
      );
      setDeleteTargetCapa(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message || tr('Gagal menghapus catatan evaluasi tindak lanjut.', '删除整改跟进评估记录失败。')
      );
    } finally {
      setDeletingCapa(false);
    }
  };

  const [selectedGroup, setSelectedGroup] = useState(
    prefillNcr?.groupUnit === 'PIMPINAN'
      ? 'PIMPINAN & STAT'
      : prefillNcr?.groupUnit && GRUP_OPTIONS.includes(prefillNcr.groupUnit)
      ? prefillNcr.groupUnit
      : 'GRUP A'
  );
  const [violationCategory, setViolationCategory] = useState<string>(
    prefillNcr?.violationCategory || ''
  );
  const [ncrId, setNcrId] = useState(prefillNcr?.id || '');
  const [ncrNumber, setNcrNumber] = useState(prefillNcr?.ncrNumber || '');
  const [fieldCauseManual, setFieldCauseManual] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [preventiveAction, setPreventiveAction] = useState('');
  const [picName, setPicName] = useState('');
  const [deadline, setDeadline] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );

  const [selectedCapa, setSelectedCapa] = useState<CapaRecord | null>(null);
  const [verifyEffectiveness, setVerifyEffectiveness] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<CapaStatus>('Verification');

  useEffect(() => {
    if (prefillNcr) {
      setShowForm(true);
      setNcrId(prefillNcr.id || '');
      setNcrNumber(prefillNcr.ncrNumber || '');
      if (prefillNcr.groupUnit === 'PIMPINAN') {
        setSelectedGroup('PIMPINAN & STAT');
      } else if (prefillNcr.groupUnit && GRUP_OPTIONS.includes(prefillNcr.groupUnit)) {
        setSelectedGroup(prefillNcr.groupUnit);
      }
      if (prefillNcr.violationCategory) {
        setViolationCategory(prefillNcr.violationCategory);
      }
      if (prefillNcr.rootCause) {
        setFieldCauseManual(prefillNcr.rootCause);
      }
    }
  }, [prefillNcr]);

  const handleSelectViolationPoint = (value: string) => {
    setViolationCategory(value);
  };

  const handleAiAnalyze = async () => {
    const linkedNcr = ncrs.find((n) => n.id === ncrId);
    setAiLoading(true);
    setErrorMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          taskType: 'five_why',
          userRole: profile?.role,
          documents: approvedDocs.slice(0, 5),
          payload: linkedNcr || {
            grup: selectedGroup,
            temuanPelanggaranTerkait: violationCategory,
            faktorPenyebabLapangan: fieldCauseManual,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || tr('Gagal menjalankan analisis', '分析执行失败'));
      setAiSuggestion(json.analysis);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghubungi asisten AI.', '连接智能助手失败。'));
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!violationCategory) {
      setErrorMsg(
        tr(
          'Pilih kategori temuan pelanggaran terkait terlebih dahulu.',
          '请先选择相关的违规问题类别。'
        )
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resolvedNcrId = ncrId || 'MANUAL';
      const resolvedNcrNumber = sanitizeText(ncrNumber || violationCategory, 60);

      await createCapa(
        {
          organizationId: 'PT_TTRI_QMGP',
          capaNumber: sanitizeText(selectedGroup, 60),
          ncrId: resolvedNcrId,
          ncrNumber: resolvedNcrNumber,
          violationCategory: sanitizeText(violationCategory, 150),
          rootCauseAnalysis: sanitizeText(fieldCauseManual, 3000),
          correctiveAction: sanitizeText(correctiveAction, 2000),
          preventiveAction: sanitizeText(preventiveAction, 2000),
          picName: sanitizeText(picName, 120),
          deadline,
          status: 'In Progress',
          createdBy: profile.uid,
          createdByName: profile.displayName,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setFieldCauseManual('');
      setCorrectiveAction('');
      setPreventiveAction('');
      setPicName('');
      setViolationCategory('');
      setNcrId('');
      setNcrNumber('');
      setShowForm(false);
      onClearPrefill();
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menyimpan evaluasi tindak lanjut.', '保存整改跟进评估失败。'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCapaStatus = async () => {
    if (!selectedCapa?.id || !profile) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await updateCapa(
        selectedCapa.id,
        selectedCapa.capaNumber,
        {
          status: verifyStatus,
          effectivenessResult: sanitizeText(verifyEffectiveness, 2000),
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setSelectedCapa(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr('Gagal memperbarui status evaluasi tindak lanjut.', '更新整改评估状态失败。')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            {tr(
              'Evaluasi Tindak Lanjut Dari Temuan Pelanggaran di Lapangan',
              '现场违规问题整改与后续评估'
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Klasifikasi 8 kategori temuan pelanggaran terkait, faktor penyebab lapangan, tindakan pembinaan langsung, pencegahan berulang, dan evaluasi efektivitas',
              '包含 8 类相关违规事项分类、现场原因分析、即时纠正措施、预防再发及有效性评估'
            )}
          </p>
        </div>
        {permissions.canManageCapa ? (
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                onClearPrefill();
              } else {
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] text-white text-sm font-medium hover:bg-[#1a3a5c] min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {showForm
                ? tr('Tutup Formulir', '关闭表单')
                : tr('Buat Evaluasi Tindak Lanjut', '新建整改评估')}
            </span>
          </button>
        ) : (
          <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-600 font-medium shrink-0">
            {tr(
              'Input hanya untuk Admin, Penanggung Jawab & Wakil PJ',
              '仅管理员、负责人及副负责人可填报'
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {tr(
                'Formulir Evaluasi Tindak Lanjut Pelanggaran Lapangan',
                '现场违规问题整改评估表单'
              )}
            </h3>
            <button
              type="button"
              onClick={handleAiAnalyze}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2563A6] text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {aiLoading
                  ? tr('Menyusun Rekomendasi...', '正在生成建议...')
                  : tr('Asisten AI Rekomendasi Pembinaan', 'AI 辅导整改建议')}
              </span>
            </button>
          </div>

          {aiSuggestion && (
            <div className="p-4 rounded-lg bg-slate-50 border border-[#2563A6]/30 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              <div className="font-bold text-[#102A43] mb-1">
                {tr(
                  'Rekomendasi Analisis AI (Harap Tinjau Lapangan):',
                  'AI 分析建议（请结合现场实际复核）：'
                )}
              </div>
              {aiSuggestion}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('GRUB *', '班组 *')}
              </span>
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold min-h-[42px]"
                required
              >
                {GRUP_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g === 'PIMPINAN & STAT' ? tr('PIMPINAN & STAT', '管理层与统计行政') : groupUnitLabel(g)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Referensi Laporan Karyawan *', '员工报告参考（违规类别）*')}
              </span>
              <select
                value={violationCategory}
                onChange={(e) => handleSelectViolationPoint(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                required
              >
                <option value="">
                  {tr('-- Pilih 1 dari 8 Poin Pelanggaran --', '-- 请从 8 项违规类别中选择 --')}
                </option>
                {VIOLATION_CATEGORIES.map((item, idx) => (
                  <option key={item.id} value={item.title}>
                    {idx + 1}. {violationTitle(item.title)}
                  </option>
                ))}
              </select>
              {ncrNumber && ncrId && ncrId !== 'MANUAL' && (
                <span className="block text-[11px] font-mono text-[#2563A6] mt-1">
                  {tr('Terkait laporan', '关联报告')}: {ncrNumber}
                </span>
              )}
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Penanggung Jawab / Pembina (PIC) *', '跟进负责人 (PIC) *')}
              </span>
              <input
                type="text"
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                placeholder={tr('Nama Foreman / PJ Grup', '填写班组长 / 负责人姓名')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Batas Waktu Evaluasi *', '评估截止日期 *')}
              </span>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
          </div>

          {/* Catatan Referensi 8 Poin Pelanggaran (Bukan Pilihan) */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <span className="block text-xs font-bold text-[#102A43]">
                {tr('Catatan Referensi 8 Poin Pelanggaran', '8 项违规类别参考说明')}
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {tr(
                  'Daftar penjelasan resmi berikut bersifat sebagai catatan panduan. Pemilihan poin dilakukan pada kolom Referensi Laporan Karyawan di atas.',
                  '以下官方说明仅作参考指引；请在上方“员工报告参考（违规类别）”下拉栏中选择对应条款。'
                )}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {VIOLATION_CATEGORIES.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-slate-200 bg-white text-left"
                >
                  <div className="text-xs font-bold text-[#102A43]">
                    {idx + 1}. {violationTitle(item.title)}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    {violationDesc(item.title, item.description)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Faktor Penyebab di Lapangan (Pengisian Manual Tanpa Opsi) */}
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              {tr('Faktor Penyebab di Lapangan (Pengisian Manual) *', '现场原因分析（手动填写）*')}
            </span>
            <textarea
              rows={3}
              value={fieldCauseManual}
              onChange={(e) => setFieldCauseManual(e.target.value)}
              placeholder={tr(
                'Tuliskan faktor penyebab terjadinya pelanggaran di lapangan secara manual...',
                '请手动填写导致现场违规发生的原因...'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Tindakan Pembinaan & Koreksi Langsung *', '即时辅导与纠正措施 *')}
              </span>
              <textarea
                rows={3}
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                minLength={3}
                placeholder={tr(
                  'Contoh: Teguran pembinaan, briefing ulang SOP area kerja, pendampingan PJ grup...',
                  '示例：口头辅导、重申区域 SOP、班组负责人现场帮带...'
                )}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Tindakan Pencegahan Agar Tidak Terulang *', '防止再发预防措施 *')}
              </span>
              <textarea
                rows={3}
                value={preventiveAction}
                onChange={(e) => setPreventiveAction(e.target.value)}
                minLength={3}
                placeholder={tr(
                  'Contoh: Penjadwalan ulang pelatihan skill level, checklist harian sebelum shift...',
                  '示例：安排技能等级复训、落实班前每日点检表...'
                )}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                onClearPrefill();
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer"
            >
              {tr('Batal', '取消')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-sm font-semibold hover:bg-[#1e5088] disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? tr('Menyimpan...', '保存中...')
                : tr('Simpan Evaluasi Tindak Lanjut', '保存整改评估')}
            </button>
          </div>
        </form>
      )}

      {/* Evaluasi Tindak Lanjut Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{tr('GRUB', '班组')}</th>
                <th className="py-3 px-4">{tr('Temuan Pelanggaran Terkait', '相关违规问题')}</th>
                <th className="py-3 px-4">{tr('Faktor Penyebab & Tindak Lanjut', '原因与整改措施')}</th>
                <th className="py-3 px-4">{tr('Pembina (PIC) & Tenggat', '负责人与截止日期')}</th>
                <th className="py-3 px-4">{tr('Status', '状态')}</th>
                <th className="py-3 px-4 text-right">{tr('Aksi', '操作')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {capas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    {tr(
                      'Belum ada catatan evaluasi tindak lanjut pelanggaran di lapangan.',
                      '暂无现场违规整改跟进评估记录。'
                    )}
                  </td>
                </tr>
              ) : (
                capas.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-[#102A43] whitespace-nowrap">
                      {c.capaNumber === 'PIMPINAN & STAT'
                        ? tr('PIMPINAN & STAT', '管理层与统计行政')
                        : groupUnitLabel(c.capaNumber)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-red-700">
                        {violationTitle(c.violationCategory || c.ncrNumber)}
                      </div>
                      {c.violationCategory && c.ncrNumber && c.ncrNumber !== c.violationCategory && (
                        <div className="font-mono text-[11px] text-[#2563A6] mt-0.5">
                          {tr('Ref', '参考')}: {c.ncrNumber}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 max-w-md">
                      {c.rootCauseAnalysis && (
                        <div className="text-slate-600 truncate">
                          {tr('Penyebab', '原因')}: {c.rootCauseAnalysis}
                        </div>
                      )}
                      <div className="font-medium truncate">
                        {tr('Pembinaan', '纠正措施')}: {c.correctiveAction}
                      </div>
                      <div className="text-slate-500 truncate">
                        {tr('Pencegahan', '预防措施')}: {c.preventiveAction}
                      </div>
                      {c.effectivenessResult && (
                        <div className="text-emerald-700 truncate mt-0.5">
                          {tr('Hasil Evaluasi', '评估结果')}: {c.effectivenessResult}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <div>{c.picName}</div>
                      <div className="font-mono text-slate-500">{c.deadline}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      {capaStatusLabel(c.status)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {c.status !== 'Closed' &&
                          (permissions.canApproveCapa || permissions.canManageCapa) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCapa(c);
                                setVerifyStatus(
                                  permissions.canApproveCapa ? 'Closed' : 'Verification'
                                );
                                setVerifyEffectiveness(c.effectivenessResult || '');
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-[#102A43] text-white text-xs font-medium hover:bg-[#1b3c5c] cursor-pointer"
                            >
                              {tr('Evaluasi / Verifikasi', '评估 / 核验')}
                            </button>
                          )}
                        {permissions.canDeleteRecords && c.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTargetCapa(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{tr('Hapus', '删除')}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCapa && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#102A43]">
                {tr('Evaluasi Hasil Tindak Lanjut', '评估整改跟进结果')} (
                {selectedCapa.capaNumber === 'PIMPINAN & STAT'
                  ? tr('PIMPINAN & STAT', '管理层与统计行政')
                  : groupUnitLabel(selectedCapa.capaNumber)}
                )
              </h3>
              <button
                type="button"
                onClick={() => setSelectedCapa(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Status Tindak Lanjut', '跟进状态')}
              </span>
              <select
                value={verifyStatus}
                onChange={(e) => setVerifyStatus(e.target.value as CapaStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="In Progress">{capaStatusLabel('In Progress')}</option>
                <option value="Verification">{capaStatusLabel('Verification')}</option>
                {permissions.canApproveCapa && (
                  <option value="Closed">{capaStatusLabel('Closed')}</option>
                )}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr(
                  'Hasil Evaluasi Efektivitas Pembinaan di Lapangan',
                  '现场辅导与整改有效性评估结果'
                )}
              </span>
              <textarea
                rows={3}
                value={verifyEffectiveness}
                onChange={(e) => setVerifyEffectiveness(e.target.value)}
                placeholder={tr(
                  'Catat perubahan perilaku kerja karyawan dan kepatuhan SOP setelah tindak lanjut...',
                  '记录跟进后员工行为改善情况及 SOP 执行合规性...'
                )}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedCapa(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="button"
                onClick={handleUpdateCapaStatus}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? tr('Menyimpan...', '保存中...') : tr('Simpan Evaluasi', '保存评估')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTargetCapa)}
        title={tr('Hapus Catatan Evaluasi Tindak Lanjut', '删除整改跟进评估记录')}
        itemLabel={
          deleteTargetCapa
            ? `${
                deleteTargetCapa.capaNumber === 'PIMPINAN & STAT'
                  ? tr('PIMPINAN & STAT', '管理层与统计行政')
                  : groupUnitLabel(deleteTargetCapa.capaNumber)
              } · ${violationTitle(deleteTargetCapa.violationCategory || deleteTargetCapa.ncrNumber)}`
            : ''
        }
        deleting={deletingCapa}
        onCancel={() => setDeleteTargetCapa(null)}
        onConfirm={handleConfirmDeleteCapa}
      />
    </div>
  );
}
