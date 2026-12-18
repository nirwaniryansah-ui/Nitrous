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
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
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

const STATUS_LABELS: Record<NcrStatus, string> = {
  Open: 'Dilaporkan',
  'In Review': 'Dalam Tinjauan',
  'CAPA Required': 'Perlu Tindak Lanjut',
  Verified: 'Terverifikasi',
  Closed: 'Selesai',
};

const CAPA_STATUS_LABELS: Record<CapaStatus, string> = {
  Open: 'Terbuka',
  'In Progress': 'Proses Tindak Lanjut',
  Verification: 'Menunggu Evaluasi',
  Closed: 'Selesai / Efektif',
};

function getSeverityLabel(reportType: NcrReportType | undefined, severity: NcrSeverity): string {
  if (reportType === 'Prestasi') {
    if (severity === 'Critical') return 'Prestasi Teladan';
    if (severity === 'Major') return 'Prestasi Menonjol';
    return 'Apresiasi Baik';
  }
  if (severity === 'Critical') return 'Pelanggaran Berat';
  if (severity === 'Major') return 'Pelanggaran Sedang';
  return 'Pelanggaran Ringan';
}

// ==================== LAPORAN PRESTASI & PELANGGARAN KARYAWAN ====================
interface NcrManagementViewProps {
  ncrs: NcrRecord[];
  orgMembers: OrgMember[];
  approvedDocs: QualityDocument[];
  prefillInspection?: InspectionRecord | null;
  onClearPrefill: () => void;
  onRefresh: () => Promise<void>;
  onCreateCapaFromNcr: (ncr: NcrRecord) => void;
}

export function NcrManagementView({
  ncrs,
  orgMembers,
  approvedDocs,
  prefillInspection,
  onClearPrefill,
  onRefresh,
  onCreateCapaFromNcr,
}: NcrManagementViewProps) {
  const { profile, permissions, getIdToken } = useAuth();
  const [showForm, setShowForm] = useState(Boolean(prefillInspection));
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | NcrReportType>('ALL');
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
          module: 'Prestasi & Pelanggaran Karyawan',
          details: `Hapus ${deleteTargetNcr.ncrNumber} (${deleteTargetNcr.responsiblePerson} · ${deleteTargetNcr.productName}) — ${reason}`,
          photoIds: deleteTargetNcr.photoIds,
        }
      );
      setDeleteTargetNcr(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus laporan prestasi/pelanggaran.');
    } finally {
      setDeletingNcr(false);
    }
  };

  const [reportNumber, setReportNumber] = useState(() => formatCodeNumber('LPP'));
  const [reportType, setReportType] = useState<NcrReportType>('Pelanggaran');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [employeeIdCard, setEmployeeIdCard] = useState('');
  const [groupUnit, setGroupUnit] = useState<string>('GRUP A');
  const [reportTitle, setReportTitle] = useState(prefillInspection?.productName || '');
  const [incidentLocation, setIncidentLocation] = useState(prefillInspection?.location || '');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<NcrSeverity>('Major');
  const [rootCause, setRootCause] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);

  const [verifyModalNcr, setVerifyModalNcr] = useState<NcrRecord | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<NcrStatus>('Verified');
  const [verifyNotes, setVerifyNotes] = useState('');

  useEffect(() => {
    if (prefillInspection) {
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
  }, [prefillInspection]);

  const handleSelectOrgMember = (memberId: string) => {
    setSelectedMemberId(memberId);
    const m = orgMembers.find((item) => item.id === memberId);
    if (m) {
      setEmployeeName(m.fullName);
      setEmployeeIdCard(m.idCardNumber);
      setGroupUnit(m.groupUnit);
    }
  };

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
            karyawan: employeeName,
            idCard: employeeIdCard,
            grup: groupUnit,
            judul: reportTitle,
            lokasiKejadian: incidentLocation,
            uraianAwal: description,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyusun draf laporan');
      setDescription((prev) =>
        (prev ? `${prev}\n\n${json.analysis}` : json.analysis).slice(0, 1900)
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghubungi layanan AI');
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

      await createNcr(
        {
          organizationId: 'PT_TTRI_QMGP',
          ncrNumber: sanitizeText(reportNumber, 60),
          reportType,
          ...(employeeIdCard.trim() ? { employeeIdCard: sanitizeText(employeeIdCard, 60) } : {}),
          ...(groupUnit ? { groupUnit: sanitizeText(groupUnit, 30) } : {}),
          inspectionId: sanitizeText(prefillInspection?.id || selectedMemberId || 'MANUAL', 128),
          inspectionNumber: sanitizeText(incidentLocation, 60),
          productName: sanitizeText(reportTitle, 150),
          category: prefillInspection?.category || 'BAJA LEBAR',
          lotNumber: sanitizeText(employeeIdCard || groupUnit, 60),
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

      setReportNumber(formatCodeNumber('LPP'));
      setSelectedMemberId('');
      setEmployeeName('');
      setEmployeeIdCard('');
      setReportTitle('');
      setIncidentLocation('');
      setDescription('');
      setRootCause('');
      setEvidenceFiles([]);
      setShowForm(false);
      onClearPrefill();
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan laporan prestasi & pelanggaran.');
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
      setErrorMsg(err?.message || 'Gagal memperbarui status verifikasi laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const counts = useMemo(() => {
    const prestasi = ncrs.filter((n) => n.reportType === 'Prestasi').length;
    const pelanggaran = ncrs.filter((n) => n.reportType !== 'Prestasi').length;
    const needFollowUp = ncrs.filter(
      (n) => n.reportType !== 'Prestasi' && n.status !== 'Closed'
    ).length;
    return { total: ncrs.length, prestasi, pelanggaran, needFollowUp };
  }, [ncrs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ncrs.filter((n) => {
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
        n.responsiblePerson.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q)
      );
    });
  }, [ncrs, search, typeFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            Laporan Prestasi dan Pelanggaran Karyawan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pencatatan prestasi kerja karyawan, temuan pelanggaran di lapangan, lokasi kejadian, bukti foto, serta eskalasi tindak lanjut
          </p>
        </div>
        {permissions.canCreateNcr && (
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
            <span>{showForm ? 'Tutup Formulir' : 'Buat Laporan Baru'}</span>
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Total Laporan</div>
          <div className="font-display text-2xl font-bold text-[#102A43] tabular-nums mt-1">
            {counts.total}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-emerald-700 font-medium">Catatan Prestasi</div>
          <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {counts.prestasi}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-red-700 font-medium">Temuan Pelanggaran</div>
          <div className="font-display text-2xl font-bold text-red-700 tabular-nums mt-1">
            {counts.pelanggaran}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-amber-700 font-medium">Pelanggaran Aktif</div>
          <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {counts.needFollowUp}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h3 className="font-display font-bold text-base text-[#102A43]">
              Formulir Laporan Prestasi / Pelanggaran Karyawan
            </h3>
            <button
              type="button"
              onClick={handleAiDraftReport}
              disabled={aiDraftLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2563A6] text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiDraftLoading ? 'Menyusun Draf...' : 'Bantu Susun Uraian (AI)'}</span>
            </button>
          </div>

          {/* Jenis Laporan Toggle */}
          <div>
            <span className="block text-xs font-medium text-slate-600 mb-1.5">
              Jenis Laporan *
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
                <span>Temuan Pelanggaran</span>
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
                <span>Catatan Prestasi</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Nomor Laporan Otomatis *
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

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Pilih dari Struktur Organisasi QM-GP
              </span>
              <select
                value={selectedMemberId}
                onChange={(e) => handleSelectOrgMember(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="">-- Pilih Karyawan (atau isi manual) --</option>
                {orgMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} · {m.idCardNumber} ({m.groupUnit} / {m.position})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Nama Karyawan / Personel *
              </span>
              <input
                type="text"
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
                placeholder="Nama lengkap karyawan"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Nomor ID Card Karyawan
              </span>
              <input
                type="text"
                value={employeeIdCard}
                onChange={(e) => setEmployeeIdCard(e.target.value)}
                placeholder="Contoh: TTRI-QM-014"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Unit / Grup Kerja
              </span>
              <select
                value={groupUnit}
                onChange={(e) => setGroupUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                {ORG_GROUP_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u === 'PIMPINAN' ? 'Pimpinan & Admin Statistik' : u}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Lokasi Kejadian *
              </span>
              <input
                type="text"
                value={incidentLocation}
                onChange={(e) => setIncidentLocation(e.target.value)}
                placeholder="Isi lokasi kejadian (mis. Area Slab G6 / K3 / 3F)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Judul {reportType === 'Prestasi' ? 'Prestasi Kerja' : 'Temuan Pelanggaran'} *
              </span>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder={
                  reportType === 'Prestasi'
                    ? 'Contoh: Deteksi dini cacat kritis & zero-defect shift pagi'
                    : 'Contoh: Tidak menggunakan APD lengkap / melewati prosedur cek area G6'
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {reportType === 'Prestasi' ? 'Tingkat Apresiasi' : 'Tingkat Pelanggaran'}
              </span>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as NcrSeverity)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Minor">{getSeverityLabel(reportType, 'Minor')}</option>
                <option value="Major">{getSeverityLabel(reportType, 'Major')}</option>
                <option value="Critical">{getSeverityLabel(reportType, 'Critical')}</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Tanggal Kejadian / Pencatatan *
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
                Foto Bukti Lapangan
              </span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 cursor-pointer min-h-[42px]">
                <Camera className="w-4 h-4 text-slate-500" />
                <span>
                  {evidenceFiles.length > 0
                    ? `${evidenceFiles.length} file dipilih`
                    : 'Unggah foto bukti'}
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
              Uraian / Kronologi {reportType === 'Prestasi' ? 'Prestasi' : 'Pelanggaran di Lapangan'} *
            </span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              minLength={3}
              placeholder="Jelaskan kejadian secara objektif beserta lokasi dan dampaknya..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Catatan Awal / Faktor Pendukung di Lapangan
            </span>
            <textarea
              rows={2}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              placeholder="Catatan pengawas lapangan atau kondisi awal saat kejadian..."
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
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-sm font-semibold hover:bg-[#1e5088] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Laporan'}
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
            placeholder="Cari no. laporan, nama karyawan, lokasi kejadian, ID Card, atau grup..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | NcrReportType)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
        >
          <option value="ALL">Semua Jenis (Prestasi &amp; Pelanggaran)</option>
          <option value="Pelanggaran">Pelanggaran Saja</option>
          <option value="Prestasi">Prestasi Saja</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
        >
          <option value="ALL">Semua Status</option>
          <option value="Open">Dilaporkan</option>
          <option value="In Review">Dalam Tinjauan</option>
          <option value="CAPA Required">Perlu Tindak Lanjut</option>
          <option value="Verified">Terverifikasi</option>
          <option value="Closed">Selesai</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">No. Laporan</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Karyawan &amp; Grup</th>
                <th className="py-3 px-4">Judul, Lokasi &amp; Uraian</th>
                <th className="py-3 px-4">Klasifikasi</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    Belum ada laporan prestasi atau pelanggaran karyawan tercatat.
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
                      <td className="py-3 px-4 text-xs font-bold whitespace-nowrap">
                        <span className={isPrestasi ? 'text-emerald-700' : 'text-red-700'}>
                          {isPrestasi ? 'Prestasi' : 'Pelanggaran'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <div className="font-semibold text-[#102A43]">{n.responsiblePerson}</div>
                        <div className="font-mono text-slate-500">
                          {idCard}
                          {n.groupUnit ? ` · ${n.groupUnit}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#102A43]">{n.productName}</div>
                        {n.inspectionNumber && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563A6] mt-0.5">
                            <MapPin className="w-3 h-3" />
                            <span>Lokasi: {n.inspectionNumber}</span>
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
                          {getSeverityLabel(n.reportType, n.severity)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {n.targetDate}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        {STATUS_LABELS[n.status] || n.status}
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
                              <span>Tindak Lanjut</span>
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
                              <span>Verifikasi</span>
                            </button>
                          )}
                          {permissions.canDeleteRecords && n.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTargetNcr(n)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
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
                Verifikasi Laporan {verifyModalNcr.ncrNumber}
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
              <span className="block text-xs font-medium text-slate-600 mb-1">Status Baru</span>
              <select
                value={verifyStatus}
                onChange={(e) => setVerifyStatus(e.target.value as NcrStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="In Review">Dalam Tinjauan</option>
                <option value="CAPA Required">Perlu Tindak Lanjut</option>
                <option value="Verified">Terverifikasi</option>
                <option value="Closed">Selesai</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Catatan Verifikasi Pimpinan</span>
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
                Batal
              </button>
              <button
                type="button"
                onClick={handleVerifySubmit}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTargetNcr)}
        title="Hapus Laporan Prestasi / Pelanggaran"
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
      setErrorMsg(err?.message || 'Gagal menghapus catatan evaluasi tindak lanjut.');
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
    prefillNcr?.violationCategory || VIOLATION_CATEGORIES[0].title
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

  const violationReports = useMemo(() => {
    const violations = ncrs.filter((n) => n.reportType !== 'Prestasi');
    return violations.length > 0 ? violations : ncrs;
  }, [ncrs]);

  const handleSelectNcr = (id: string) => {
    setNcrId(id);
    const found = ncrs.find((n) => n.id === id);
    if (found) {
      setNcrNumber(found.ncrNumber);
      if (found.groupUnit && GRUP_OPTIONS.includes(found.groupUnit)) {
        setSelectedGroup(found.groupUnit);
      }
      if (found.violationCategory) {
        setViolationCategory(found.violationCategory);
      }
    } else {
      setNcrNumber('');
    }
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
      if (!res.ok) throw new Error(json.error || 'Gagal menjalankan analisis');
      setAiSuggestion(json.analysis);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghubungi asisten AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!violationCategory) {
      setErrorMsg('Pilih kategori temuan pelanggaran terkait terlebih dahulu.');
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
      setNcrId('');
      setNcrNumber('');
      setShowForm(false);
      onClearPrefill();
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan evaluasi tindak lanjut.');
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
      setErrorMsg(err?.message || 'Gagal memperbarui status evaluasi tindak lanjut.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            Evaluasi Tindak Lanjut Dari Temuan Pelanggaran di Lapangan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Klasifikasi 8 kategori temuan pelanggaran terkait, faktor penyebab lapangan, tindakan pembinaan langsung, pencegahan berulang, dan evaluasi efektivitas
          </p>
        </div>
        {permissions.canManageCapa && (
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
            <span>{showForm ? 'Tutup Formulir' : 'Buat Evaluasi Tindak Lanjut'}</span>
          </button>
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
              Formulir Evaluasi Tindak Lanjut Pelanggaran Lapangan
            </h3>
            <button
              type="button"
              onClick={handleAiAnalyze}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2563A6] text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiLoading ? 'Menyusun Rekomendasi...' : 'Asisten AI Rekomendasi Pembinaan'}</span>
            </button>
          </div>

          {aiSuggestion && (
            <div className="p-4 rounded-lg bg-slate-50 border border-[#2563A6]/30 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              <div className="font-bold text-[#102A43] mb-1">Rekomendasi Analisis AI (Harap Tinjau Lapangan):</div>
              {aiSuggestion}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">GRUB *</span>
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold min-h-[42px]"
                required
              >
                {GRUP_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Referensi Laporan Karyawan (Opsional)
              </span>
              <select
                value={ncrId}
                onChange={(e) => handleSelectNcr(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="">-- Pilih Laporan Pelanggaran (Opsional) --</option>
                {violationReports.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.ncrNumber} · {n.responsiblePerson} · {n.productName}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Penanggung Jawab / Pembina (PIC) *
              </span>
              <input
                type="text"
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                placeholder="Nama Foreman / PJ Grup"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Batas Waktu Evaluasi *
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

          {/* TEMUAN PELANGGARAN TERKAIT (8 Kategori Resmi) */}
          <div className="space-y-3">
            <div>
              <span className="block text-xs font-bold text-[#102A43]">
                Temuan Pelanggaran Terkait * (Pilih Kategori Pelanggaran)
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Klik salah satu dari 8 jenis pelanggaran standar operasional &amp; ketenagakerjaan berikut:
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {VIOLATION_CATEGORIES.map((item, idx) => {
                const isSelected = violationCategory === item.title;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setViolationCategory(item.title)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#2563A6] bg-sky-50/90 ring-1 ring-[#2563A6]'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#102A43]">
                        {idx + 1}. {item.title}
                      </span>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-[#2563A6] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Faktor Penyebab di Lapangan (Pengisian Manual Tanpa Opsi) */}
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Faktor Penyebab di Lapangan (Pengisian Manual) *
            </span>
            <textarea
              rows={3}
              value={fieldCauseManual}
              onChange={(e) => setFieldCauseManual(e.target.value)}
              placeholder="Tuliskan faktor penyebab terjadinya pelanggaran di lapangan secara manual..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Tindakan Pembinaan &amp; Koreksi Langsung *
              </span>
              <textarea
                rows={3}
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                minLength={3}
                placeholder="Contoh: Teguran pembinaan, briefing ulang SOP area kerja, pendampingan PJ grup..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Tindakan Pencegahan Agar Tidak Terulang *
              </span>
              <textarea
                rows={3}
                value={preventiveAction}
                onChange={(e) => setPreventiveAction(e.target.value)}
                minLength={3}
                placeholder="Contoh: Penjadwalan ulang pelatihan skill level, checklist harian sebelum shift..."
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
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-sm font-semibold hover:bg-[#1e5088] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Evaluasi Tindak Lanjut'}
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
                <th className="py-3 px-4">GRUB</th>
                <th className="py-3 px-4">Temuan Pelanggaran Terkait</th>
                <th className="py-3 px-4">Faktor Penyebab &amp; Tindak Lanjut</th>
                <th className="py-3 px-4">Pembina (PIC) &amp; Tenggat</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {capas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Belum ada catatan evaluasi tindak lanjut pelanggaran di lapangan.
                  </td>
                </tr>
              ) : (
                capas.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-[#102A43] whitespace-nowrap">
                      {c.capaNumber}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-red-700">
                        {c.violationCategory || c.ncrNumber}
                      </div>
                      {c.violationCategory && c.ncrNumber && c.ncrNumber !== c.violationCategory && (
                        <div className="font-mono text-[11px] text-[#2563A6] mt-0.5">
                          Ref: {c.ncrNumber}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 max-w-md">
                      {c.rootCauseAnalysis && (
                        <div className="text-slate-600 truncate">
                          Penyebab: {c.rootCauseAnalysis}
                        </div>
                      )}
                      <div className="font-medium truncate">Pembinaan: {c.correctiveAction}</div>
                      <div className="text-slate-500 truncate">Pencegahan: {c.preventiveAction}</div>
                      {c.effectivenessResult && (
                        <div className="text-emerald-700 truncate mt-0.5">
                          Hasil Evaluasi: {c.effectivenessResult}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <div>{c.picName}</div>
                      <div className="font-mono text-slate-500">{c.deadline}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      {CAPA_STATUS_LABELS[c.status] || c.status}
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
                              Evaluasi / Verifikasi
                            </button>
                          )}
                        {permissions.canDeleteRecords && c.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTargetCapa(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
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
                Evaluasi Hasil Tindak Lanjut ({selectedCapa.capaNumber})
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
                Status Tindak Lanjut
              </span>
              <select
                value={verifyStatus}
                onChange={(e) => setVerifyStatus(e.target.value as CapaStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="In Progress">Proses Tindak Lanjut</option>
                <option value="Verification">Menunggu Evaluasi Pimpinan</option>
                {permissions.canApproveCapa && (
                  <option value="Closed">Selesai / Efektif (Ditutup)</option>
                )}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Hasil Evaluasi Efektivitas Pembinaan di Lapangan
              </span>
              <textarea
                rows={3}
                value={verifyEffectiveness}
                onChange={(e) => setVerifyEffectiveness(e.target.value)}
                placeholder="Catat perubahan perilaku kerja karyawan dan kepatuhan SOP setelah tindak lanjut..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedCapa(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleUpdateCapaStatus}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Evaluasi'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTargetCapa)}
        title="Hapus Catatan Evaluasi Tindak Lanjut"
        itemLabel={
          deleteTargetCapa
            ? `${deleteTargetCapa.capaNumber} · ${deleteTargetCapa.violationCategory || deleteTargetCapa.ncrNumber}`
            : ''
        }
        deleting={deletingCapa}
        onCancel={() => setDeleteTargetCapa(null)}
        onConfirm={handleConfirmDeleteCapa}
      />
    </div>
  );
}
