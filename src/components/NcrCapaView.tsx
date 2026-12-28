import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Link2,
  Image as ImageIcon,
  ShieldAlert,
  Clock,
  IdCard,
  Upload,
  Eye,
  FileText,
  Calendar,
  ShieldCheck,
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
import { AutoText } from './AutoText';
import { postAiJson } from '../lib/aiSearchContext';
import {
  ORG_GROUP_UNITS,
  VIOLATION_CATEGORIES,
  formatCodeNumber,
  generateDocId,
  sanitizeText,
  type CapaRecord,
  type CapaStatus,
  type InspectionPhoto,
  type InspectionRecord,
  type NcrRecord,
  type NcrReportType,
  type NcrSeverity,
  type NcrStatus,
  type OrgMember,
  type QualityDocument,
} from '../types/qmgp';

interface PendingPhotoItem {
  file: File;
  preview: string;
}

function PhotoLightboxModal({
  title,
  items,
  onClose,
}: {
  title: string;
  items: InspectionPhoto[];
  onClose: () => void;
}) {
  if (items.length === 0) return null;
  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="font-display font-bold text-base text-[#102A43]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {items.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
              <img
                src={p.storageUrl}
                alt={p.caption || p.fileName}
                className="w-full max-h-80 object-contain bg-slate-900"
              />
              <div className="p-2.5 text-xs space-y-0.5">
                <div className="font-semibold text-[#102A43] truncate">
                  <AutoText text={p.caption || p.fileName} />
                </div>
                <div className="text-[11px] text-slate-500">
                  {p.uploadedByName} · {(p.uploadedAt || '').slice(0, 16).replace('T', ' ')}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ==================== FULL DETAIL MODAL (PAPAN APRESIASI STYLE) ====================
function RecordChronologyModal({
  ncr,
  capa,
  orgMembers,
  photoMap,
  onClose,
  onOpenPhotos,
}: {
  ncr?: NcrRecord | null;
  capa?: CapaRecord | null;
  orgMembers: OrgMember[];
  photoMap: Map<string, InspectionPhoto>;
  onClose: () => void;
  onOpenPhotos: (title: string, items: InspectionPhoto[]) => void;
}) {
  const {
    tr,
    ncrStatusLabel,
    capaStatusLabel,
    severityLabel,
    groupUnitLabel,
    violationTitle,
    locationLabel,
  } = useLanguage();

  const formatAwardLevel = (val?: string) => {
    const up = String(val || '').toUpperCase();
    if (up === 'DIVISI' || up === 'DIVIS') return tr('Divisi', '部门级');
    if (up === 'DEPARTEMEN') return tr('Departemen', '公司部门级');
    if (up === 'KAWASAN') return tr('Kawasan', '园区级');
    return val || '-';
  };

  if (!ncr && !capa) return null;

  const isPrestasi = ncr?.reportType === 'Prestasi';
  const idCard = ncr?.employeeIdCard || ncr?.lotNumber || capa?.employeeIdCard || '-';
  const isTeam =
    String(idCard || '').trim().toUpperCase().startsWith('TIM') ||
    Boolean(String(ncr?.teamMembers || capa?.teamMembers || '').trim());
  const personName = ncr?.responsiblePerson || capa?.employeeName || capa?.picName || '-';
  const teamMembers = ncr?.teamMembers || capa?.teamMembers || '';
  const groupUnit =
    ncr?.groupUnit || (capa?.capaNumber && capa.capaNumber !== 'PIMPINAN & STAT' ? capa.capaNumber : '');
  const refNumber = ncr?.ncrNumber || capa?.ncrNumber || '-';
  const dateStr = ncr?.targetDate || capa?.deadline || '-';
  const violationCat = ncr?.violationCategory || capa?.violationCategory || '';
  const isAward =
    isPrestasi &&
    ['DIVISI', 'DIVIS', 'DEPARTEMEN', 'KAWASAN'].includes(
      String(ncr?.inspectionNumber || '').toUpperCase()
    );

  const member = !isTeam
    ? orgMembers.find(
        (m) =>
          (idCard && idCard !== '-' && m.idCardNumber === idCard) ||
          (personName && m.fullName.trim().toLowerCase() === personName.trim().toLowerCase())
      )
    : undefined;

  const initials = personName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?';

  const evidencePhotos = Array.from(new Set(ncr?.photoIds || []))
    .map((pid) => photoMap.get(pid))
    .filter(Boolean) as InspectionPhoto[];
  const sanctionPhotos = Array.from(
    new Set([...(ncr?.sanctionPhotoIds || []), ...(capa?.sanctionPhotoIds || [])])
  )
    .map((pid) => photoMap.get(pid))
    .filter(Boolean) as InspectionPhoto[];
  const evalPhotos = Array.from(new Set(capa?.evaluationPhotoIds || []))
    .map((pid) => photoMap.get(pid))
    .filter(Boolean) as InspectionPhoto[];

  const renderPhotoSection = (
    title: string,
    items: InspectionPhoto[],
    accent: 'slate' | 'red' | 'sky'
  ) => {
    if (items.length === 0) return null;
    const borderCls =
      accent === 'red'
        ? 'border-red-200 bg-red-50/40'
        : accent === 'sky'
        ? 'border-sky-200 bg-sky-50/40'
        : 'border-slate-200 bg-slate-50/60';
    const titleCls =
      accent === 'red'
        ? 'text-red-800'
        : accent === 'sky'
        ? 'text-[#2563A6]'
        : 'text-slate-700';
    return (
      <div className={`p-4 rounded-xl border ${borderCls} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <h5 className={`text-xs font-bold uppercase tracking-wide ${titleCls}`}>
            {title} ({items.length})
          </h5>
          <button
            type="button"
            onClick={() => onOpenPhotos(`${title} · ${refNumber}`, items)}
            className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
          >
            {tr('Perbesar Semua', '放大查看')}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {items.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpenPhotos(`${title} · ${refNumber}`, items)}
              className="group rounded-lg overflow-hidden border border-slate-200 bg-white text-left hover:shadow-md transition-all cursor-pointer"
            >
              <img
                src={p.storageUrl}
                alt={p.caption || p.fileName}
                className="w-full h-28 object-cover bg-slate-900 group-hover:scale-[1.02] transition-transform"
              />
              <div className="p-2 text-[11px] text-slate-700 truncate font-medium">
                <AutoText text={p.caption || p.fileName} />
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Papan Apresiasi-style Navy Hero Header */}
        <div
          className={`px-6 py-5 text-white relative ${
            isPrestasi
              ? 'bg-gradient-to-br from-[#0d3b2e] via-[#102A43] to-[#102A43]'
              : 'bg-gradient-to-br from-[#102A43] via-[#1b3650] to-[#3f1d27]'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-wrap items-center gap-2 mb-3 pr-10">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                isPrestasi
                  ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                  : 'bg-red-500/25 border border-red-400/50 text-red-200'
              }`}
            >
              {isPrestasi ? <Award className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
              <span>
                {isPrestasi
                  ? tr('Prestasi & Penghargaan', '表彰与奖励')
                  : tr('Pelanggaran & Tindak Lanjut', '违规与整改跟进')}
              </span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 font-mono text-[11px] text-slate-200">
              {refNumber}
            </span>
            {ncr && (
              <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-[11px] font-semibold text-white">
                {severityLabel(ncr.reportType, ncr.severity)}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-300/35 text-[11px] font-semibold text-cyan-100">
              {capa ? capaStatusLabel(capa.status) : ncr ? ncrStatusLabel(ncr.status) : '-'}
            </span>
          </div>

          <div className="flex items-start gap-4 pr-8">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              {member?.photoUrl ? (
                <img src={member.photoUrl} alt={personName} className="w-full h-full object-cover" />
              ) : isTeam ? (
                <Users className="w-8 h-8 text-cyan-200" />
              ) : (
                <span className="font-display font-bold text-xl text-white">{initials}</span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="font-display font-bold text-lg sm:text-xl text-white leading-snug">
                {ncr ? (
                  <AutoText text={ncr.productName} />
                ) : (
                  violationTitle(violationCat || refNumber)
                )}
              </h3>
              <div className="text-sm font-semibold text-cyan-100 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>{personName}</span>
                {idCard && idCard !== '-' && (
                  <span className="font-mono text-xs text-slate-200/90">
                    ({isTeam ? (isPrestasi ? tr('Tim', '团队') : tr('Pelanggaran Tim', '团队违规')) : idCard})
                  </span>
                )}
                {groupUnit && (
                  <span className="text-xs text-slate-200">· {groupUnitLabel(groupUnit)}</span>
                )}
              </div>
              {teamMembers && (
                <div className="text-xs text-slate-200/90">
                  {tr('Anggota', '成员')}: {teamMembers}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 pt-1">
                <span className="inline-flex items-center gap-1 font-mono">
                  <Calendar className="w-3.5 h-3.5 text-cyan-300" />
                  <span>{dateStr}</span>
                </span>
                {ncr?.inspectionNumber && (
                  <span className="inline-flex items-center gap-1">
                    {isAward ? (
                      <Award className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <MapPin className="w-3.5 h-3.5 text-cyan-300" />
                    )}
                    <span>
                      {isAward ? (
                        formatAwardLevel(ncr.inspectionNumber)
                      ) : (
                        <AutoText text={locationLabel(ncr.inspectionNumber)} />
                      )}
                    </span>
                  </span>
                )}
                {violationCat && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
                    <span>{violationTitle(violationCat)}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Detail Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* 1. Complete Chronology */}
          <div className="space-y-1.5">
            <h5 className="text-xs font-bold uppercase tracking-wide text-[#102A43] inline-flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#2563A6]" />
              <span>
                {isPrestasi
                  ? tr('Uraian & Kronologi Prestasi', '表彰详情与经过')
                  : tr('Kronologi Kejadian Lengkap', '完整事件经过')}
              </span>
            </h5>
            <div className="p-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
              <AutoText
                text={ncr?.description || capa?.correctiveAction}
                fallback={tr('Belum ada uraian kronologi tercatat.', '暂无事件经过记录。')}
              />
            </div>
          </div>

          {/* 2. Root Cause / Supporting Factors */}
          {(ncr?.rootCause?.trim() || capa?.rootCauseAnalysis?.trim()) && (
            <div className="space-y-1.5">
              <h5 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                {isPrestasi
                  ? tr('Faktor Pendukung / Dampak Positif', '支持因素 / 积极影响')
                  : tr('Faktor Penyebab / Akar Masalah', '原因分析 / 根本原因')}
              </h5>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap space-y-1.5">
                {ncr?.rootCause?.trim() && (
                  <div>
                    <AutoText text={ncr.rootCause} />
                  </div>
                )}
                {capa?.rootCauseAnalysis?.trim() &&
                  capa.rootCauseAnalysis.trim() !== ncr?.rootCause?.trim() && (
                    <div>
                      <AutoText text={capa.rootCauseAnalysis} />
                    </div>
                  )}
              </div>
            </div>
          )}

          {/* 3. Follow-Up & Corrective/Preventive Steps */}
          {capa && (
            <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs font-bold uppercase tracking-wide text-[#102A43] inline-flex items-center gap-1.5">
                  <GitPullRequest className="w-4 h-4 text-[#2563A6]" />
                  <span>{tr('Langkah Tindak Lanjut yang Dilakukan', '已采取的整改跟进措施')}</span>
                </h5>
                <span className="text-[11px] font-mono text-[#2563A6]">
                  {tr('Target Evaluasi', '评估日期')}: {capa.deadline}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
                <div className="p-3 rounded-lg bg-white border border-sky-100 space-y-1">
                  <div className="text-[11px] font-bold text-[#2563A6] uppercase">
                    {tr('Tindakan Pembinaan / Korektif', '纠正与辅导措施')}
                  </div>
                  <div className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                    <AutoText text={capa.correctiveAction} fallback="-" />
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white border border-sky-100 space-y-1">
                  <div className="text-[11px] font-bold text-[#2563A6] uppercase">
                    {tr('Tindakan Pencegahan', '预防措施')}
                  </div>
                  <div className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                    <AutoText text={capa.preventiveAction} fallback="-" />
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <strong>PJ:</strong> {capa.picName}
                  {capa.picIdCard ? ` (${capa.picIdCard})` : ''}
                </span>
                {capa.wakilPicName && (
                  <span>
                    <strong>{tr('Wakil PJ', '副负责人')}:</strong> {capa.wakilPicName}
                    {capa.wakilPicIdCard ? ` (${capa.wakilPicIdCard})` : ''}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 4. Evaluation Result & Leadership Verification */}
          {(capa?.effectivenessResult?.trim() || ncr?.verificationNotes?.trim()) && (
            <div className="space-y-1.5">
              <h5 className="text-xs font-bold uppercase tracking-wide text-emerald-800 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{tr('Hasil Evaluasi & Verifikasi Pimpinan', '评估结果与领导核实意见')}</span>
              </h5>
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-950 leading-relaxed whitespace-pre-wrap space-y-2">
                {capa?.effectivenessResult?.trim() && (
                  <div>
                    <AutoText text={capa.effectivenessResult} />
                  </div>
                )}
                {ncr?.verificationNotes?.trim() && (
                  <div>
                    <AutoText text={ncr.verificationNotes} />
                    {ncr.verifiedBy && (
                      <div className="text-[11px] text-emerald-800/80 mt-1 font-medium">
                        — {ncr.verifiedBy}
                        {ncr.verifiedAt ? ` · ${ncr.verifiedAt}` : ''}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Complete Photo Evidence & Follow-Up Galleries */}
          {renderPhotoSection(
            tr('Foto Dokumentasi Evaluasi Tindak Lanjut', '整改跟进评估照片'),
            evalPhotos,
            'sky'
          )}
          {renderPhotoSection(
            tr('Foto Sanksi Indisipliner', '违纪处分照片'),
            sanctionPhotos,
            'red'
          )}
          {renderPhotoSection(
            isPrestasi
              ? tr('Foto Bukti Prestasi', '表彰佐证照片')
              : tr('Foto Bukti Temuan Pelanggaran', '违规佐证照片'),
            evidencePhotos,
            'slate'
          )}

          {evalPhotos.length === 0 && sanctionPhotos.length === 0 && evidencePhotos.length === 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
              {tr(
                'Belum ada foto dokumentasi terlampir pada catatan ini.',
                '该记录暂无附件照片。'
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1b3c5c] cursor-pointer"
          >
            {tr('Tutup Detail', '关闭详情')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ==================== LAPORAN PRESTASI & PELANGGARAN KARYAWAN ====================
interface NcrManagementViewProps {
  mode?: 'all' | 'prestasi' | 'pelanggaran';
  ncrs: NcrRecord[];
  capas?: CapaRecord[];
  photos?: InspectionPhoto[];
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
  capas = [],
  photos = [],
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
  const { lang, tr, ncrStatusLabel, severityLabel, groupUnitLabel, orgPositionLabel, locationLabel } =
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
          photoIds: [
            ...(deleteTargetNcr.photoIds || []),
            ...(deleteTargetNcr.sanctionPhotoIds || []),
          ],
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
  const [sanctionFiles, setSanctionFiles] = useState<PendingPhotoItem[]>([]);
  const sanctionFilesRef = useRef<PendingPhotoItem[]>([]);
  sanctionFilesRef.current = sanctionFiles;

  const [verifyModalNcr, setVerifyModalNcr] = useState<NcrRecord | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<NcrStatus>('Verified');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifySanctionFiles, setVerifySanctionFiles] = useState<PendingPhotoItem[]>([]);
  const verifySanctionFilesRef = useRef<PendingPhotoItem[]>([]);
  verifySanctionFilesRef.current = verifySanctionFiles;

  const [lightboxData, setLightboxData] = useState<{ title: string; items: InspectionPhoto[] } | null>(null);
  const [detailRecord, setDetailRecord] = useState<NcrRecord | null>(null);

  useEffect(() => {
    return () => {
      sanctionFilesRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
      verifySanctionFilesRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
    };
  }, []);

  const photoMap = useMemo(() => {
    const map = new Map<string, InspectionPhoto>();
    photos.forEach((p) => {
      if (p.id) map.set(p.id, p);
    });
    return map;
  }, [photos]);

  const linkedCapaByNcrId = useMemo(() => {
    const map = new Map<string, CapaRecord>();
    capas.forEach((c) => {
      if (c.ncrId && c.ncrId !== 'MANUAL') {
        map.set(c.ncrId, c);
      }
    });
    return map;
  }, [capas]);

  const handleSanctionFilesSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setSanctionFiles((prev) => {
      const remain = Math.max(0, 4 - prev.length);
      const next = files.slice(0, remain).map((file) => ({
        file,
        preview: URL.createObjectURL(file),
      }));
      return [...prev, ...next];
    });
    e.target.value = '';
  };

  const removeSanctionFile = (index: number) => {
    setSanctionFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleVerifySanctionFilesSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setVerifySanctionFiles((prev) => {
      const remain = Math.max(0, 4 - prev.length);
      const next = files.slice(0, remain).map((file) => ({
        file,
        preview: URL.createObjectURL(file),
      }));
      return [...prev, ...next];
    });
    e.target.value = '';
  };

  const removeVerifySanctionFile = (index: number) => {
    setVerifySanctionFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== index);
    });
  };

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
      const json = await postAiJson<{ analysis?: string }>('/api/ai/analyze', token || '', {
        taskType: 'ncr_draft',
        userRole: profile?.role,
        lang,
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
      });
      const analysisText = json.analysis || '';
      setDescription((prev) =>
        (prev ? `${prev}\n\n${analysisText}` : analysisText).slice(0, 1900)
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

      const sanctionPhotoIds: string[] = [];
      if (reportType === 'Pelanggaran') {
        for (const item of sanctionFiles.slice(0, 4)) {
          const up = await uploadEvidencePhoto({
            file: item.file,
            entityType: 'NCR',
            entityId: tempId,
            caption: `[Sanksi Indisipliner] ${reportNumber}`,
            userId: profile.uid,
            userName: profile.displayName,
          });
          if (up.id) sanctionPhotoIds.push(up.id);
        }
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
          ...(sanctionPhotoIds.length > 0 ? { sanctionPhotoIds } : {}),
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
      sanctionFiles.forEach((f) => URL.revokeObjectURL(f.preview));
      setSanctionFiles([]);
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
      const mergedSanctionIds = [...(verifyModalNcr.sanctionPhotoIds || [])];
      for (const item of verifySanctionFiles.slice(0, 4)) {
        const up = await uploadEvidencePhoto({
          file: item.file,
          entityType: 'NCR',
          entityId: verifyModalNcr.id,
          caption: `[Sanksi Indisipliner] ${verifyModalNcr.ncrNumber}`,
          userId: profile.uid,
          userName: profile.displayName,
        });
        if (up.id) mergedSanctionIds.push(up.id);
      }

      await updateNcrStatus({
        ncrId: verifyModalNcr.id,
        ncrNumber: verifyModalNcr.ncrNumber,
        previousStatus: verifyModalNcr.status,
        newStatus: verifyStatus,
        verificationNotes: verifyNotes,
        ...(verifySanctionFiles.length > 0 ? { sanctionPhotoIds: mergedSanctionIds } : {}),
        actor: { uid: profile.uid, name: profile.displayName, role: profile.role },
      });
      verifySanctionFiles.forEach((f) => URL.revokeObjectURL(f.preview));
      setVerifySanctionFiles([]);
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

            <label className="block sm:col-span-2 lg:col-span-1">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Foto Bukti Lapangan', '现场照片佐证')}
              </span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 cursor-pointer min-h-[42px] hover:bg-slate-100">
                <Camera className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="truncate">
                  {evidenceFiles.length > 0
                    ? tr(`${evidenceFiles.length} foto dipilih`, `已选择 ${evidenceFiles.length} 张照片`)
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

            {reportType === 'Pelanggaran' && (
              <div className="block sm:col-span-2 lg:col-span-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-red-800 mb-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{tr('Upload Foto Sanksi Indisipliner (Maks. 4 Foto)', '上传违纪处分照片（最多 4 张）')}</span>
                </span>
                <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-red-300 rounded-lg bg-red-50/60 text-red-800 cursor-pointer min-h-[42px] hover:bg-red-50">
                  <Upload className="w-4 h-4 text-red-600 shrink-0" />
                  <span>
                    {sanctionFiles.length > 0
                      ? tr(`${sanctionFiles.length}/4 foto sanksi dipilih`, `已选择 ${sanctionFiles.length}/4 张处分照片`)
                      : tr('Klik untuk unggah foto surat teguran / sanksi indisipliner', '点击上传警告单 / 违纪处分照片')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={sanctionFiles.length >= 4}
                    onChange={handleSanctionFilesSelect}
                    className="hidden"
                  />
                </label>
                {sanctionFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {sanctionFiles.map((item, idx) => (
                      <div
                        key={item.preview}
                        className="relative w-16 h-16 rounded-lg overflow-hidden border border-red-200 bg-white group"
                      >
                        <img
                          src={item.preview}
                          alt={`Sanksi ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeSanctionFile(idx)}
                          className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-red-700 text-white hover:bg-red-800 cursor-pointer"
                          aria-label={tr('Hapus foto sanksi', '移除处分照片')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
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
                    <tr
                      key={n.id}
                      onClick={() => setDetailRecord(n)}
                      className="hover:bg-sky-50/40 cursor-pointer transition-colors"
                    >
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
                        <div className="font-medium text-[#102A43]">
                          <AutoText text={n.productName} />
                        </div>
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
                                  {tr('Lokasi', '地点')}:{' '}
                                  <AutoText text={locationLabel(n.inspectionNumber)} />
                                </span>
                              </>
                            )}
                          </div>
                        )}
                        <div className="text-xs text-slate-500 truncate max-w-md">
                          <AutoText text={n.description} />
                        </div>
                        <div
                          className="flex flex-wrap items-center gap-1.5 mt-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(n.photoIds?.length || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const items = (n.photoIds || [])
                                  .map((pid) => photoMap.get(pid))
                                  .filter(Boolean) as InspectionPhoto[];
                                if (items.length > 0) {
                                  setLightboxData({
                                    title: `${tr('Foto Bukti', '佐证照片')} · ${n.ncrNumber}`,
                                    items,
                                  });
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                              <ImageIcon className="w-3 h-3" />
                              <span>{tr('Bukti', '佐证')} ({n.photoIds?.length})</span>
                            </button>
                          )}
                          {(n.sanctionPhotoIds?.length || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const items = (n.sanctionPhotoIds || [])
                                  .map((pid) => photoMap.get(pid))
                                  .filter(Boolean) as InspectionPhoto[];
                                if (items.length > 0) {
                                  setLightboxData({
                                    title: `${tr('Foto Sanksi Indisipliner', '违纪处分照片')} · ${n.ncrNumber}`,
                                    items,
                                  });
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[10px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <ShieldAlert className="w-3 h-3" />
                              <span>{tr('Foto Sanksi', '处分照片')} ({n.sanctionPhotoIds?.length})</span>
                            </button>
                          )}
                          {!isPrestasi && n.id && linkedCapaByNcrId.has(n.id) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                              <Link2 className="w-3 h-3" />
                              <span>{tr('Tersinkron ke Evaluasi', '已同步至整改评估')}</span>
                            </span>
                          )}
                        </div>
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
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailRecord(n)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#102A43] hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{tr('Detail', '详情')}</span>
                          </button>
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
            {verifyModalNcr.reportType !== 'Prestasi' && (
              <div className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{tr('Tambah Foto Sanksi Indisipliner (Opsional)', '补充违纪处分照片（可选）')}</span>
                </span>
                <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-red-300 rounded-lg bg-red-50/50 text-red-800 cursor-pointer">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    {verifySanctionFiles.length > 0
                      ? tr(`${verifySanctionFiles.length}/4 foto sanksi siap diunggah`, `已选择 ${verifySanctionFiles.length}/4 张处分照片`)
                      : tr('Unggah foto sanksi indisipliner', '上传违纪处分照片')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={verifySanctionFiles.length >= 4}
                    onChange={handleVerifySanctionFilesSelect}
                    className="hidden"
                  />
                </label>
                {verifySanctionFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {verifySanctionFiles.map((item, idx) => (
                      <div key={item.preview} className="relative w-14 h-14 rounded-lg overflow-hidden border border-red-200">
                        <img src={item.preview} alt={`Sanksi ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeVerifySanctionFile(idx)}
                          className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-red-700 text-white cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  verifySanctionFiles.forEach((f) => URL.revokeObjectURL(f.preview));
                  setVerifySanctionFiles([]);
                  setVerifyModalNcr(null);
                }}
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

      {detailRecord && (
        <RecordChronologyModal
          ncr={detailRecord}
          capa={detailRecord.id ? linkedCapaByNcrId.get(detailRecord.id) || null : null}
          orgMembers={orgMembers}
          photoMap={photoMap}
          onClose={() => setDetailRecord(null)}
          onOpenPhotos={(title, items) => setLightboxData({ title, items })}
        />
      )}

      {lightboxData && (
        <PhotoLightboxModal
          title={lightboxData.title}
          items={lightboxData.items}
          onClose={() => setLightboxData(null)}
        />
      )}
    </div>
  );
}

// ==================== EVALUASI TINDAK LANJUT TEMUAN PELANGGARAN LAPANGAN ====================
interface CapaManagementViewProps {
  capas: CapaRecord[];
  ncrs: NcrRecord[];
  orgMembers?: OrgMember[];
  photos?: InspectionPhoto[];
  approvedDocs: QualityDocument[];
  prefillNcr?: NcrRecord | null;
  onClearPrefill: () => void;
  onRefresh: () => Promise<void>;
}

const GRUP_OPTIONS = ['GRUP A', 'GRUP B', 'GRUP C', 'PIMPINAN & STAT'];

function mapGroupUnitToCapaGroup(rawUnit?: string | null): string {
  if (!rawUnit) return 'GRUP A';
  if (rawUnit === 'PIMPINAN' || rawUnit === 'PIMPINAN & STAT') return 'PIMPINAN & STAT';
  if (GRUP_OPTIONS.includes(rawUnit)) return rawUnit;
  return 'GRUP A';
}

function mapCapaGroupToOrgUnit(capaGroup: string): string {
  return capaGroup === 'PIMPINAN & STAT' ? 'PIMPINAN' : capaGroup;
}

export function CapaManagementView({
  capas,
  ncrs,
  orgMembers = [],
  photos = [],
  approvedDocs,
  prefillNcr,
  onClearPrefill,
  onRefresh,
}: CapaManagementViewProps) {
  const { profile, permissions, getIdToken } = useAuth();
  const { lang, tr, capaStatusLabel, violationTitle, violationDesc, groupUnitLabel, orgPositionLabel } =
    useLanguage();
  const [showForm, setShowForm] = useState(Boolean(prefillNcr));
  const [submitting, setSubmitting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTargetCapa, setDeleteTargetCapa] = useState<CapaRecord | null>(null);
  const [deletingCapa, setDeletingCapa] = useState(false);
  const [detailCapa, setDetailCapa] = useState<CapaRecord | null>(null);
  const [lightboxData, setLightboxData] = useState<{ title: string; items: InspectionPhoto[] } | null>(
    null
  );

  const photoMap = useMemo(() => {
    const map = new Map<string, InspectionPhoto>();
    photos.forEach((p) => {
      if (p.id) map.set(p.id, p);
    });
    return map;
  }, [photos]);

  // All violation reports (Pelanggaran) from Laporan Pelanggaran Karyawan
  const violationReports = useMemo(
    () => ncrs.filter((n) => n.reportType !== 'Prestasi'),
    [ncrs]
  );

  const ncrById = useMemo(() => {
    const map = new Map<string, NcrRecord>();
    ncrs.forEach((n) => {
      if (n.id) map.set(n.id, n);
    });
    return map;
  }, [ncrs]);

  const linkedNcrIds = useMemo(() => {
    const set = new Set<string>();
    capas.forEach((c) => {
      if (c.ncrId && c.ncrId !== 'MANUAL') set.add(c.ncrId);
    });
    return set;
  }, [capas]);

  const unlinkedViolations = useMemo(
    () => violationReports.filter((n) => n.id && !linkedNcrIds.has(n.id) && n.status !== 'Closed'),
    [violationReports, linkedNcrIds]
  );

  // Leadership lookup helpers
  const allPjCandidates = useMemo(
    () =>
      orgMembers.filter((m) =>
        ['Penanggung Jawab', 'Foreman', 'Supervisor'].includes(m.position)
      ),
    [orgMembers]
  );

  const allWpjCandidates = useMemo(
    () =>
      orgMembers.filter((m) =>
        ['Wakil Penanggung Jawab', 'Wakil Foreman', 'Admin Statistik', 'Admin'].includes(
          m.position
        )
      ),
    [orgMembers]
  );

  const findLeadershipForGroup = (grp: string) => {
    const orgUnit = mapCapaGroupToOrgUnit(grp);
    const members = orgMembers.filter((m) => m.groupUnit === orgUnit);
    if (orgUnit === 'PIMPINAN') {
      const pj =
        members.find((m) => m.position === 'Foreman') ||
        members.find((m) => m.position === 'Supervisor') ||
        null;
      const wpj =
        members.find((m) => m.position === 'Wakil Foreman') ||
        members.find((m) => m.position === 'Admin Statistik') ||
        members.find((m) => m.position === 'Admin') ||
        null;
      return { pj, wpj };
    }
    const pj = members.find((m) => m.position === 'Penanggung Jawab') || null;
    const wpj = members.find((m) => m.position === 'Wakil Penanggung Jawab') || null;
    return { pj, wpj };
  };

  const handleConfirmDeleteCapa = async (reason: string) => {
    if (!deleteTargetCapa?.id || !profile || !permissions.canDeleteRecords) return;
    setDeletingCapa(true);
    setErrorMsg(null);
    try {
      const ownPhotoIds = [
        ...(deleteTargetCapa.evaluationPhotoIds || []),
        ...(deleteTargetCapa.sanctionPhotoIds || []),
      ].filter((pid) => photoMap.get(pid)?.entityType === 'CAPA');
      await deleteCollectionRecord(
        'capa_records',
        deleteTargetCapa.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module: 'Evaluasi Tindak Lanjut Pelanggaran',
          details: `Hapus ${deleteTargetCapa.capaNumber} (Terkait ${deleteTargetCapa.violationCategory || deleteTargetCapa.ncrNumber}) — ${reason}`,
          photoIds: ownPhotoIds,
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
    prefillNcr ? mapGroupUnitToCapaGroup(prefillNcr.groupUnit) : 'GRUP A'
  );
  const [violationCategory, setViolationCategory] = useState<string>(
    prefillNcr?.violationCategory || ''
  );
  const [ncrId, setNcrId] = useState(prefillNcr?.id || '');
  const [ncrNumber, setNcrNumber] = useState(prefillNcr?.ncrNumber || '');
  const [fieldCauseManual, setFieldCauseManual] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [preventiveAction, setPreventiveAction] = useState('');

  // PJ & Wakil PJ state (synced with orgMembers per group)
  const [picName, setPicName] = useState('');
  const [picIdCard, setPicIdCard] = useState('');
  const [wakilPicName, setWakilPicName] = useState('');
  const [wakilPicIdCard, setWakilPicIdCard] = useState('');

  // Employee selection state (strictly filtered by selectedGroup)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [selectedMultiEmployeeIds, setSelectedMultiEmployeeIds] = useState<string[]>([]);
  const [employeeName, setEmployeeName] = useState('');
  const [employeeIdCard, setEmployeeIdCard] = useState('');

  // Waktu Evaluasi (renamed from Batas Waktu Evaluasi)
  const [deadline, setDeadline] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Evaluation documentation & disciplinary sanction photos
  const [evalPhotoFiles, setEvalPhotoFiles] = useState<PendingPhotoItem[]>([]);
  const [sanctionPhotoFiles, setSanctionPhotoFiles] = useState<PendingPhotoItem[]>([]);
  const evalFilesRef = useRef<PendingPhotoItem[]>([]);
  const sanctionFilesRef = useRef<PendingPhotoItem[]>([]);
  evalFilesRef.current = evalPhotoFiles;
  sanctionFilesRef.current = sanctionPhotoFiles;

  // Verify / Update modal state
  const [selectedCapa, setSelectedCapa] = useState<CapaRecord | null>(null);
  const [verifyEffectiveness, setVerifyEffectiveness] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<CapaStatus>('Verification');
  const [verifyEvalFiles, setVerifyEvalFiles] = useState<PendingPhotoItem[]>([]);
  const [verifySanctionFiles, setVerifySanctionFiles] = useState<PendingPhotoItem[]>([]);
  const verifyEvalRef = useRef<PendingPhotoItem[]>([]);
  const verifySanctionRef = useRef<PendingPhotoItem[]>([]);
  verifyEvalRef.current = verifyEvalFiles;
  verifySanctionRef.current = verifySanctionFiles;

  useEffect(() => {
    return () => {
      evalFilesRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
      sanctionFilesRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
      verifyEvalRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
      verifySanctionRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
    };
  }, []);

  const groupEmployees = useMemo(() => {
    const orgUnit = mapCapaGroupToOrgUnit(selectedGroup);
    return orgMembers
      .filter((m) => m.groupUnit === orgUnit)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [orgMembers, selectedGroup]);

  const linkedNcr = useMemo(
    () => (ncrId && ncrId !== 'MANUAL' ? ncrById.get(ncrId) || null : null),
    [ncrId, ncrById]
  );

  // Sync PJ & Wakil PJ defaults whenever selectedGroup or orgMembers changes
  const applyGroupLeadership = (grp: string, overwrite = true) => {
    const { pj, wpj } = findLeadershipForGroup(grp);
    if (overwrite || !picName) {
      setPicName(pj ? pj.fullName : '');
      setPicIdCard(pj ? pj.idCardNumber : '');
    }
    if (overwrite || !wakilPicName) {
      setWakilPicName(wpj ? wpj.fullName : '');
      setWakilPicIdCard(wpj ? wpj.idCardNumber : '');
    }
  };

  useEffect(() => {
    if (orgMembers.length > 0 && !picName && !wakilPicName) {
      applyGroupLeadership(selectedGroup, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgMembers]);

  const handleGroupChange = (nextGroup: string) => {
    setSelectedGroup(nextGroup);
    applyGroupLeadership(nextGroup, true);
    setSelectedEmployeeId('');
    setSelectedMultiEmployeeIds([]);
    if (!linkedNcr || mapGroupUnitToCapaGroup(linkedNcr.groupUnit) !== nextGroup) {
      setEmployeeName('');
      setEmployeeIdCard('');
    }
  };

  const applyViolationReportSync = (ncr: NcrRecord | null) => {
    if (!ncr) {
      setNcrId('');
      setNcrNumber('');
      return;
    }
    const nextGroup = mapGroupUnitToCapaGroup(ncr.groupUnit);
    setNcrId(ncr.id || '');
    setNcrNumber(ncr.ncrNumber || '');
    setSelectedGroup(nextGroup);
    applyGroupLeadership(nextGroup, true);
    if (ncr.violationCategory) {
      setViolationCategory(ncr.violationCategory);
    }
    setEmployeeName(ncr.responsiblePerson || '');
    setEmployeeIdCard(ncr.employeeIdCard || ncr.lotNumber || '');

    // Match employee in orgMembers of that group if possible
    const matched = orgMembers.find(
      (m) =>
        (ncr.employeeIdCard && m.idCardNumber === ncr.employeeIdCard) ||
        m.fullName.toLowerCase() === (ncr.responsiblePerson || '').toLowerCase()
    );
    setSelectedEmployeeId(matched?.id || '');
    setSelectedMultiEmployeeIds([]);

    if (!fieldCauseManual.trim()) {
      setFieldCauseManual(
        ncr.rootCause?.trim() || ncr.description?.trim() || ''
      );
    }
    setShowForm(true);
  };

  useEffect(() => {
    if (prefillNcr) {
      applyViolationReportSync(prefillNcr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillNcr]);

  const handleSelectSingleEmployee = (memberId: string) => {
    setSelectedEmployeeId(memberId);
    const m = groupEmployees.find((item) => item.id === memberId);
    if (m) {
      setEmployeeName(m.fullName);
      setEmployeeIdCard(m.idCardNumber);
    }
  };

  const toggleMultiEmployee = (memberId?: string) => {
    if (!memberId) return;
    setSelectedMultiEmployeeIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const selectedMultiEmployeeObjects = useMemo(() => {
    const idSet = new Set(selectedMultiEmployeeIds);
    return groupEmployees.filter((m) => m.id && idSet.has(m.id));
  }, [groupEmployees, selectedMultiEmployeeIds]);

  const appendPendingPhotos = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<PendingPhotoItem[]>>,
    maxCount = 4
  ) => {
    const files = Array.from(e.target.files || []);
    setter((prev) => {
      const remain = Math.max(0, maxCount - prev.length);
      const next = files.slice(0, remain).map((file) => ({
        file,
        preview: URL.createObjectURL(file),
      }));
      return [...prev, ...next];
    });
    e.target.value = '';
  };

  const removePendingPhoto = (
    index: number,
    setter: React.Dispatch<React.SetStateAction<PendingPhotoItem[]>>
  ) => {
    setter((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSelectViolationPoint = (value: string) => {
    setViolationCategory(value);
  };

  const handleAiAnalyze = async () => {
    setAiLoading(true);
    setErrorMsg(null);
    try {
      const token = await getIdToken();
      const json = await postAiJson<{ analysis?: string }>('/api/ai/analyze', token || '', {
        taskType: 'five_why',
        userRole: profile?.role,
        lang,
        documents: approvedDocs.slice(0, 5),
        payload: linkedNcr || {
          grup: selectedGroup,
          penanggungJawab: picName ? `${picName}${picIdCard ? ` (${picIdCard})` : ''}` : '-',
          wakilPenanggungJawab: wakilPicName
            ? `${wakilPicName}${wakilPicIdCard ? ` (${wakilPicIdCard})` : ''}`
            : '-',
          karyawan: employeeName ? `${employeeName}${employeeIdCard ? ` (${employeeIdCard})` : ''}` : '-',
          temuanPelanggaranTerkait: violationCategory,
          faktorPenyebabLapangan: fieldCauseManual,
        },
      });
      setAiSuggestion(json.analysis || '');
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghubungi asisten AI.', '连接智能助手失败。'));
    } finally {
      setAiLoading(false);
    }
  };

  const resetForm = () => {
    setFieldCauseManual('');
    setCorrectiveAction('');
    setPreventiveAction('');
    setViolationCategory('');
    setNcrId('');
    setNcrNumber('');
    setSelectedEmployeeId('');
    setSelectedMultiEmployeeIds([]);
    setEmployeeName('');
    setEmployeeIdCard('');
    evalPhotoFiles.forEach((f) => URL.revokeObjectURL(f.preview));
    sanctionPhotoFiles.forEach((f) => URL.revokeObjectURL(f.preview));
    setEvalPhotoFiles([]);
    setSanctionPhotoFiles([]);
    applyGroupLeadership(selectedGroup, true);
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
    if (!picName.trim()) {
      setErrorMsg(
        tr(
          'Nama Penanggung Jawab (PJ) wajib diisi.',
          '请填写负责人 (PJ) 姓名。'
        )
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const tempCapaId = generateDocId('cap');
      const evaluationPhotoIds: string[] = [];
      for (const item of evalPhotoFiles.slice(0, 4)) {
        const up = await uploadEvidencePhoto({
          file: item.file,
          entityType: 'CAPA',
          entityId: tempCapaId,
          caption: `[Dokumentasi Evaluasi] ${selectedGroup}${ncrNumber ? ` · ${ncrNumber}` : ''}`,
          userId: profile.uid,
          userName: profile.displayName,
        });
        if (up.id) evaluationPhotoIds.push(up.id);
      }

      const uploadedSanctionIds: string[] = [];
      for (const item of sanctionPhotoFiles.slice(0, 4)) {
        const up = await uploadEvidencePhoto({
          file: item.file,
          entityType: 'CAPA',
          entityId: tempCapaId,
          caption: `[Sanksi Indisipliner] ${selectedGroup}${employeeName ? ` · ${employeeName}` : ''}`,
          userId: profile.uid,
          userName: profile.displayName,
        });
        if (up.id) uploadedSanctionIds.push(up.id);
      }

      // Sync existing sanction photos from linked Laporan Pelanggaran
      const mergedSanctionIds = Array.from(
        new Set([...(linkedNcr?.sanctionPhotoIds || []), ...uploadedSanctionIds])
      ).slice(0, 10);

      const resolvedNcrId = ncrId || 'MANUAL';
      const resolvedNcrNumber = sanitizeText(ncrNumber || violationCategory, 60);
      const formattedTeamMembers =
        selectedMultiEmployeeObjects.length > 0
          ? sanitizeText(
              selectedMultiEmployeeObjects
                .map((m) => `${m.fullName} (${m.idCardNumber})`)
                .join(', '),
              1500
            )
          : sanitizeText(linkedNcr?.teamMembers || '', 1500);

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
          ...(picIdCard.trim() ? { picIdCard: sanitizeText(picIdCard, 60) } : {}),
          ...(wakilPicName.trim() ? { wakilPicName: sanitizeText(wakilPicName, 120) } : {}),
          ...(wakilPicIdCard.trim() ? { wakilPicIdCard: sanitizeText(wakilPicIdCard, 60) } : {}),
          ...(employeeName.trim() ? { employeeName: sanitizeText(employeeName, 150) } : {}),
          ...(employeeIdCard.trim() ? { employeeIdCard: sanitizeText(employeeIdCard, 60) } : {}),
          ...(formattedTeamMembers ? { teamMembers: formattedTeamMembers } : {}),
          deadline,
          ...(evaluationPhotoIds.length > 0 ? { evaluationPhotoIds } : {}),
          ...(mergedSanctionIds.length > 0 ? { sanctionPhotoIds: mergedSanctionIds } : {}),
          status: 'In Progress',
          createdBy: profile.uid,
          createdByName: profile.displayName,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );

      resetForm();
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
      const mergedEvalIds = [...(selectedCapa.evaluationPhotoIds || [])];
      for (const item of verifyEvalFiles.slice(0, 4)) {
        const up = await uploadEvidencePhoto({
          file: item.file,
          entityType: 'CAPA',
          entityId: selectedCapa.id,
          caption: `[Dokumentasi Evaluasi] ${selectedCapa.capaNumber}`,
          userId: profile.uid,
          userName: profile.displayName,
        });
        if (up.id) mergedEvalIds.push(up.id);
      }

      const mergedSanctionIds = [...(selectedCapa.sanctionPhotoIds || [])];
      for (const item of verifySanctionFiles.slice(0, 4)) {
        const up = await uploadEvidencePhoto({
          file: item.file,
          entityType: 'CAPA',
          entityId: selectedCapa.id,
          caption: `[Sanksi Indisipliner] ${selectedCapa.capaNumber}`,
          userId: profile.uid,
          userName: profile.displayName,
        });
        if (up.id) mergedSanctionIds.push(up.id);
      }

      await updateCapa(
        selectedCapa.id,
        selectedCapa.capaNumber,
        {
          status: verifyStatus,
          effectivenessResult: sanitizeText(verifyEffectiveness, 2000),
          ...(verifyEvalFiles.length > 0 ? { evaluationPhotoIds: mergedEvalIds.slice(0, 10) } : {}),
          ...(verifySanctionFiles.length > 0
            ? { sanctionPhotoIds: mergedSanctionIds.slice(0, 10) }
            : {}),
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      verifyEvalFiles.forEach((f) => URL.revokeObjectURL(f.preview));
      verifySanctionFiles.forEach((f) => URL.revokeObjectURL(f.preview));
      setVerifyEvalFiles([]);
      setVerifySanctionFiles([]);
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

  const openPhotoGroup = (title: string, ids?: string[]) => {
    const items = (ids || [])
      .map((pid) => photoMap.get(pid))
      .filter(Boolean) as InspectionPhoto[];
    if (items.length > 0) {
      setLightboxData({ title, items });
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
              'Tersinkron dengan Laporan Pelanggaran Karyawan, PJ & Wakil PJ setiap grup beserta ID Card, waktu evaluasi, serta dokumentasi foto evaluasi & sanksi indisipliner',
              '与员工违规报告同步，自动关联各组负责人/副负责人及工牌号、评估时间、评估照片与违纪处分照片'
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
                applyGroupLeadership(selectedGroup, !picName && !wakilPicName);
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

      {/* Synchronized Unlinked Field Violations Strip */}
      {unlinkedViolations.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
              <Link2 className="w-4 h-4 text-amber-700" />
              <span>
                {tr(
                  `Sinkronisasi Data: ${unlinkedViolations.length} Laporan Pelanggaran Karyawan Belum Dievaluasi`,
                  `数据同步：尚有 ${unlinkedViolations.length} 条员工违规报告待跟进评估`
                )}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {unlinkedViolations.slice(0, 6).map((v) => (
              <div
                key={v.id}
                className="bg-white border border-amber-200/80 rounded-lg p-3 flex flex-col justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#102A43] truncate">
                      {v.ncrNumber}
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 shrink-0">
                      {v.groupUnit ? groupUnitLabel(v.groupUnit) : '-'}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-800 truncate">
                    {v.responsiblePerson}{' '}
                    {v.employeeIdCard && v.employeeIdCard !== 'TIM' && (
                      <span className="font-mono text-[11px] text-slate-500">
                        ({v.employeeIdCard})
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">{v.productName}</div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                    <span>{v.targetDate}</span>
                    {(v.sanctionPhotoIds?.length || 0) > 0 && (
                      <span className="text-red-700 font-semibold">
                        · {tr('Foto Sanksi', '处分照')} ({v.sanctionPhotoIds?.length})
                      </span>
                    )}
                  </div>
                </div>
                {permissions.canManageCapa && (
                  <button
                    type="button"
                    onClick={() => applyViolationReportSync(v)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#102A43] text-white text-[11px] font-semibold hover:bg-[#1a3a5c] cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>{tr('Sinkronkan ke Formulir', '同步至评估表单')}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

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
              <AutoText text={aiSuggestion} />
            </div>
          )}

          {/* Row 1: GRUB, Synced Laporan Pelanggaran, Kategori 8 Poin, Waktu Evaluasi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('GRUB *', '班组 *')}
              </span>
              <select
                value={selectedGroup}
                onChange={(e) => handleGroupChange(e.target.value)}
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
              <span className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1">
                <Link2 className="w-3.5 h-3.5 text-[#2563A6]" />
                <span>{tr('Sinkron Laporan Pelanggaran', '同步员工违规报告')}</span>
              </span>
              <select
                value={ncrId}
                onChange={(e) => {
                  const chosen = violationReports.find((n) => n.id === e.target.value) || null;
                  applyViolationReportSync(chosen);
                }}
                className="w-full px-3 py-2 text-sm border border-sky-300 rounded-lg bg-sky-50/40 min-h-[42px]"
              >
                <option value="">
                  {tr('-- Pilih Laporan Pelanggaran (Opsional) --', '-- 选择关联违规报告（可选）--')}
                </option>
                {violationReports.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.ncrNumber} · {n.responsiblePerson}
                    {n.employeeIdCard ? ` (${n.employeeIdCard})` : ''} — {n.groupUnit || '-'} ({n.targetDate})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Referensi Laporan Karyawan (8 Poin) *', '违规类别（8 项参考）*')}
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
            </label>

            <label className="block">
              <span className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1">
                <Clock className="w-3.5 h-3.5 text-[#102A43]" />
                <span>{tr('Waktu Evaluasi *', '评估时间 *')}</span>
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

          {/* Synced Violation Report Preview Card */}
          {linkedNcr && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-[#102A43]">
                  <Link2 className="w-4 h-4 text-[#2563A6]" />
                  <span>
                    {tr('Tersinkron dengan Laporan Pelanggaran:', '已同步违规报告：')}{' '}
                    <span className="font-mono text-[#2563A6]">{linkedNcr.ncrNumber}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNcrId('');
                    setNcrNumber('');
                  }}
                  className="text-[11px] font-semibold text-slate-600 hover:text-red-700 cursor-pointer"
                >
                  {tr('Lepas Tautan', '取消关联')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-700">
                <div>
                  <span className="text-slate-500">{tr('Karyawan / Tim', '员工/团队')}:</span>{' '}
                  <span className="font-semibold">{linkedNcr.responsiblePerson}</span>{' '}
                  {linkedNcr.employeeIdCard && (
                    <span className="font-mono text-[11px]">({linkedNcr.employeeIdCard})</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500">{tr('Lokasi', '地点')}:</span>{' '}
                  <span className="font-semibold">
                    <AutoText text={linkedNcr.inspectionNumber} fallback="-" />
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">{tr('Tanggal Kejadian', '发生日期')}:</span>{' '}
                  <span className="font-mono font-semibold">{linkedNcr.targetDate}</span>
                </div>
              </div>
              <div className="text-slate-700">
                <span className="font-semibold text-[#102A43]">
                  <AutoText text={linkedNcr.productName} />
                </span>{' '}
                — <AutoText text={linkedNcr.description} />
              </div>
              {((linkedNcr.photoIds?.length || 0) > 0 || (linkedNcr.sanctionPhotoIds?.length || 0) > 0) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {(linkedNcr.photoIds?.length || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        openPhotoGroup(
                          `${tr('Foto Bukti Laporan', '报告佐证照片')} · ${linkedNcr.ncrNumber}`,
                          linkedNcr.photoIds
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>
                        {tr('Lihat Foto Bukti', '查看佐证照片')} ({linkedNcr.photoIds?.length})
                      </span>
                    </button>
                  )}
                  {(linkedNcr.sanctionPhotoIds?.length || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        openPhotoGroup(
                          `${tr('Foto Sanksi Indisipliner', '违纪处分照片')} · ${linkedNcr.ncrNumber}`,
                          linkedNcr.sanctionPhotoIds
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>
                        {tr('Lihat Foto Sanksi', '查看处分照片')} ({linkedNcr.sanctionPhotoIds?.length})
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PJ & Wakil PJ Setiap Grup beserta Nomor ID Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#102A43]">
                <IdCard className="w-4 h-4 text-[#2563A6]" />
                <span>
                  {tr(
                    `Penanggung Jawab & Wakil Penanggung Jawab (${selectedGroup === 'PIMPINAN & STAT' ? 'PIMPINAN & STAT' : selectedGroup})`,
                    `负责人与副负责人（${selectedGroup === 'PIMPINAN & STAT' ? '管理层与统计行政' : groupUnitLabel(selectedGroup)}）`
                  )}
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                {tr(
                  'Otomatis diambil dari Struktur Organisasi setiap grup beserta Nomor ID',
                  '自动从各组组织架构读取姓名与工牌号'
                )}
              </span>
            </div>

            {/* Quick PJ/WPJ Directory Strip for ALL Groups */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {GRUP_OPTIONS.map((grp) => {
                const { pj, wpj } = findLeadershipForGroup(grp);
                const isActive = grp === selectedGroup;
                return (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => handleGroupChange(grp)}
                    className={`text-left p-2.5 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#102A43] text-white border-[#102A43]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#2563A6]'
                    }`}
                  >
                    <div className={`font-bold ${isActive ? 'text-sky-200' : 'text-[#2563A6]'}`}>
                      {grp === 'PIMPINAN & STAT' ? tr('PIMPINAN & STAT', '管理层与统计') : groupUnitLabel(grp)}
                    </div>
                    <div className="truncate mt-0.5">
                      <span className="opacity-75">PJ:</span>{' '}
                      <span className="font-semibold">{pj ? pj.fullName : '-'}</span>
                      {pj?.idCardNumber ? (
                        <span className="font-mono opacity-80"> ({pj.idCardNumber})</span>
                      ) : null}
                    </div>
                    <div className="truncate">
                      <span className="opacity-75">{tr('Wakil', '副')}:</span>{' '}
                      <span className="font-semibold">{wpj ? wpj.fullName : '-'}</span>
                      {wpj?.idCardNumber ? (
                        <span className="font-mono opacity-80"> ({wpj.idCardNumber})</span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
              {/* 1. Penanggung Jawab (PJ) */}
              <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#102A43]">
                    {tr('1. Penanggung Jawab (PJ) / Pembina *', '1. 负责人 (PJ) *')}
                  </span>
                  <select
                    value=""
                    onChange={(e) => {
                      const m = allPjCandidates.find((x) => x.id === e.target.value);
                      if (m) {
                        setPicName(m.fullName);
                        setPicIdCard(m.idCardNumber);
                      }
                    }}
                    className="text-[11px] px-2 py-1 border border-slate-300 rounded-md bg-slate-50 max-w-[230px]"
                  >
                    <option value="">{tr('Pilih PJ semua grup...', '选择各组负责人...')}</option>
                    {allPjCandidates.map((m) => (
                      <option key={m.id} value={m.id}>
                        {groupUnitLabel(m.groupUnit)} · {m.fullName} ({m.idCardNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={picName}
                    onChange={(e) => setPicName(e.target.value)}
                    placeholder={tr('Nama Penanggung Jawab', '负责人姓名')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg min-h-[38px]"
                    required
                  />
                  <input
                    type="text"
                    value={picIdCard}
                    onChange={(e) => setPicIdCard(e.target.value)}
                    placeholder={tr('Nomor ID Card PJ', '负责人工牌号')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono min-h-[38px]"
                  />
                </div>
              </div>

              {/* 2. Wakil Penanggung Jawab (WPJ) */}
              <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#102A43]">
                    {tr('2. Wakil Penanggung Jawab (WPJ)', '2. 副负责人 (WPJ)')}
                  </span>
                  <select
                    value=""
                    onChange={(e) => {
                      const m = allWpjCandidates.find((x) => x.id === e.target.value);
                      if (m) {
                        setWakilPicName(m.fullName);
                        setWakilPicIdCard(m.idCardNumber);
                      }
                    }}
                    className="text-[11px] px-2 py-1 border border-slate-300 rounded-md bg-slate-50 max-w-[230px]"
                  >
                    <option value="">{tr('Pilih Wakil PJ semua grup...', '选择各组副负责人...')}</option>
                    {allWpjCandidates.map((m) => (
                      <option key={m.id} value={m.id}>
                        {groupUnitLabel(m.groupUnit)} · {m.fullName} ({m.idCardNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={wakilPicName}
                    onChange={(e) => setWakilPicName(e.target.value)}
                    placeholder={tr('Nama Wakil Penanggung Jawab', '副负责人姓名')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg min-h-[38px]"
                  />
                  <input
                    type="text"
                    value={wakilPicIdCard}
                    onChange={(e) => setWakilPicIdCard(e.target.value)}
                    placeholder={tr('Nomor ID Card Wakil PJ', '副负责人工牌号')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono min-h-[38px]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Pilihan Nama Karyawan beserta ID Card sesuai GRUB */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#102A43]">
                <Users className="w-4 h-4 text-[#2563A6]" />
                <span>
                  {tr(
                    `Pilihan Nama Karyawan & ID Card (${selectedGroup === 'PIMPINAN & STAT' ? 'PIMPINAN & STAT' : selectedGroup})`,
                    `选择该班组员工姓名与工牌号（${selectedGroup === 'PIMPINAN & STAT' ? '管理层与统计行政' : groupUnitLabel(selectedGroup)}）`
                  )}
                </span>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                {tr(
                  `${groupEmployees.length} karyawan terdaftar di grup ini`,
                  `本组共 ${groupEmployees.length} 名注册员工`
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="block text-[11px] font-medium text-slate-600 mb-1">
                  {tr('Pilih dari Daftar Karyawan Grup', '从本组员工名单选择')}
                </span>
                <select
                  value={selectedEmployeeId}
                  onChange={(e) => handleSelectSingleEmployee(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[40px]"
                >
                  <option value="">
                    {tr(
                      `-- Pilih Karyawan ${selectedGroup === 'PIMPINAN & STAT' ? 'PIMPINAN' : selectedGroup} --`,
                      `-- 选择 ${selectedGroup === 'PIMPINAN & STAT' ? '管理层' : groupUnitLabel(selectedGroup)} 员工 --`
                    )}
                  </option>
                  {groupEmployees.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} · {m.idCardNumber} ({orgPositionLabel(m.position)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-slate-600 mb-1">
                  {tr('Nama Karyawan Terkait', '相关员工姓名')}
                </span>
                <input
                  type="text"
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                  placeholder={tr('Otomatis terisi atau ketik manual', '自动填入或手动输入')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg min-h-[40px]"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-slate-600 mb-1">
                  {tr('Nomor ID Card Karyawan', '员工工牌号')}
                </span>
                <input
                  type="text"
                  value={employeeIdCard}
                  onChange={(e) => setEmployeeIdCard(e.target.value)}
                  placeholder={tr('Otomatis sesuai pilihan grup', '根据所选员工自动填入')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono min-h-[40px]"
                />
              </label>
            </div>

            {/* Optional Multi-employee selector for team evaluations */}
            {groupEmployees.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] text-slate-500">
                  {tr(
                    'Atau centang beberapa karyawan dari grup ini jika evaluasi mencakup lebih dari 1 orang:',
                    '若涉及多名员工，可勾选以下本组成员：'
                  )}
                </div>
                <div className="max-h-32 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 pr-1">
                  {groupEmployees.map((m) => {
                    const checked = Boolean(m.id && selectedMultiEmployeeIds.includes(m.id));
                    return (
                      <label
                        key={m.id}
                        className={`flex items-start gap-1.5 p-1.5 rounded-md border text-[11px] cursor-pointer transition-colors ${
                          checked
                            ? 'bg-sky-50 border-[#2563A6] text-[#102A43]'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMultiEmployee(m.id)}
                          className="mt-0.5 rounded border-slate-300 cursor-pointer"
                        />
                        <div className="min-w-0 leading-tight">
                          <div className="font-semibold truncate">{m.fullName}</div>
                          <div className="font-mono text-[10px] text-slate-500 truncate">
                            {m.idCardNumber}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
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
                  '以下官方说明仅作参考指引；请在上方“违规类别（8 项参考）”下拉栏中选择对应条款。'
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

          {/* Bottom Photo Upload Section: Dokumentasi Evaluasi & Sanksi Indisipliner */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
            <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/40 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#102A43]">
                <Camera className="w-4 h-4 text-[#2563A6]" />
                <span>
                  {tr(
                    'Upload Foto Dokumentasi Evaluasi (Maks. 4 Foto)',
                    '上传评估现场记录照片（最多 4 张）'
                  )}
                </span>
              </div>
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold border border-sky-300 rounded-lg bg-white text-[#2563A6] cursor-pointer hover:bg-sky-50 min-h-[42px]">
                <Upload className="w-4 h-4" />
                <span>
                  {evalPhotoFiles.length > 0
                    ? tr(
                        `${evalPhotoFiles.length}/4 foto dokumentasi dipilih`,
                        `已选择 ${evalPhotoFiles.length}/4 张评估照片`
                      )
                    : tr('Pilih Foto Dokumentasi Evaluasi', '选择评估记录照片')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={evalPhotoFiles.length >= 4}
                  onChange={(e) => appendPendingPhotos(e, setEvalPhotoFiles, 4)}
                  className="hidden"
                />
              </label>
              {evalPhotoFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {evalPhotoFiles.map((item, idx) => (
                    <div
                      key={item.preview}
                      className="relative w-16 h-16 rounded-lg overflow-hidden border border-sky-200 bg-white"
                    >
                      <img
                        src={item.preview}
                        alt={`Evaluasi ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePendingPhoto(idx, setEvalPhotoFiles)}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-[#102A43] text-white cursor-pointer"
                        aria-label={tr('Hapus foto evaluasi', '移除评估照片')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-dashed border-red-300 bg-red-50/40 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-red-900">
                <ShieldAlert className="w-4 h-4 text-red-700" />
                <span>
                  {tr(
                    'Upload Foto Sanksi Indisipliner (Maks. 4 Foto)',
                    '上传违纪处分照片（最多 4 张）'
                  )}
                </span>
              </div>
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold border border-red-300 rounded-lg bg-white text-red-700 cursor-pointer hover:bg-red-50 min-h-[42px]">
                <Upload className="w-4 h-4" />
                <span>
                  {sanctionPhotoFiles.length > 0
                    ? tr(
                        `${sanctionPhotoFiles.length}/4 foto sanksi dipilih`,
                        `已选择 ${sanctionPhotoFiles.length}/4 张处分照片`
                      )
                    : tr('Pilih Foto Sanksi Indisipliner', '选择违纪处分照片')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={sanctionPhotoFiles.length >= 4}
                  onChange={(e) => appendPendingPhotos(e, setSanctionPhotoFiles, 4)}
                  className="hidden"
                />
              </label>
              {(sanctionPhotoFiles.length > 0 || (linkedNcr?.sanctionPhotoIds?.length || 0) > 0) && (
                <div className="flex flex-wrap gap-2">
                  {(linkedNcr?.sanctionPhotoIds || []).map((pid) => {
                    const p = photoMap.get(pid);
                    if (!p) return null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() =>
                          openPhotoGroup(
                            `${tr('Foto Sanksi (Dari Laporan)', '处分照片（来自报告）')} · ${linkedNcr?.ncrNumber}`,
                            linkedNcr?.sanctionPhotoIds
                          )
                        }
                        className="relative w-16 h-16 rounded-lg overflow-hidden border border-red-300 bg-white cursor-pointer"
                        title={tr('Tersinkron dari Laporan Pelanggaran', '已从违规报告同步')}
                      >
                        <img
                          src={p.storageUrl}
                          alt={p.caption || 'Sanksi'}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-0 inset-x-0 bg-red-700/90 text-[9px] text-white font-semibold py-0.5 text-center">
                          {tr('Laporan', '报告')}
                        </span>
                      </button>
                    );
                  })}
                  {sanctionPhotoFiles.map((item, idx) => (
                    <div
                      key={item.preview}
                      className="relative w-16 h-16 rounded-lg overflow-hidden border border-red-200 bg-white"
                    >
                      <img
                        src={item.preview}
                        alt={`Sanksi ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePendingPhoto(idx, setSanctionPhotoFiles)}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-red-700 text-white cursor-pointer"
                        aria-label={tr('Hapus foto sanksi', '移除处分照片')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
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
                <th className="py-3 px-4">{tr('Temuan & Karyawan (ID)', '相关违规与员工 (ID)')}</th>
                <th className="py-3 px-4">{tr('Faktor Penyebab, Tindak Lanjut & Foto', '原因、措施与照片')}</th>
                <th className="py-3 px-4">{tr('PJ / Wakil PJ (ID) & Waktu Evaluasi', '负责人/副负责人与评估时间')}</th>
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
                capas.map((c) => {
                  const sourceNcr = c.ncrId && c.ncrId !== 'MANUAL' ? ncrById.get(c.ncrId) : null;
                  const sanctionIds = Array.from(
                    new Set([...(sourceNcr?.sanctionPhotoIds || []), ...(c.sanctionPhotoIds || [])])
                  );
                  const evalIds = c.evaluationPhotoIds || [];
                  const evidenceIds = sourceNcr?.photoIds || [];
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setDetailCapa(c)}
                      className="hover:bg-sky-50/40 cursor-pointer transition-colors"
                    >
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
                          <div className="inline-flex items-center gap-1 font-mono text-[11px] text-[#2563A6] mt-0.5">
                            <Link2 className="w-3 h-3" />
                            <span>
                              {tr('Ref', '参考')}: {c.ncrNumber}
                            </span>
                          </div>
                        )}
                        {(c.employeeName || sourceNcr?.responsiblePerson) && (
                          <div className="text-slate-800 font-semibold mt-1">
                            {c.employeeName || sourceNcr?.responsiblePerson}
                            {(c.employeeIdCard || sourceNcr?.employeeIdCard) && (
                              <span className="font-mono text-[11px] text-slate-500 ml-1">
                                ({c.employeeIdCard || sourceNcr?.employeeIdCard})
                              </span>
                            )}
                          </div>
                        )}
                        {c.teamMembers && (
                          <div className="text-[10px] text-slate-500 max-w-xs truncate mt-0.5">
                            {tr('Anggota', '成员')}: {c.teamMembers}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 max-w-md">
                        {c.rootCauseAnalysis && (
                          <div className="text-slate-600 truncate">
                            {tr('Penyebab', '原因')}: <AutoText text={c.rootCauseAnalysis} />
                          </div>
                        )}
                        <div className="font-medium truncate">
                          {tr('Pembinaan', '纠正措施')}: <AutoText text={c.correctiveAction} />
                        </div>
                        <div className="text-slate-500 truncate">
                          {tr('Pencegahan', '预防措施')}: <AutoText text={c.preventiveAction} />
                        </div>
                        {c.effectivenessResult && (
                          <div className="text-emerald-700 truncate mt-0.5">
                            {tr('Hasil Evaluasi', '评估结果')}: <AutoText text={c.effectivenessResult} />
                          </div>
                        )}
                        <div
                          className="flex flex-wrap items-center gap-1.5 mt-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {evalIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openPhotoGroup(
                                  `${tr('Foto Dokumentasi Evaluasi', '评估记录照片')} · ${c.capaNumber}`,
                                  evalIds
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] font-semibold text-[#2563A6] hover:bg-sky-100 cursor-pointer"
                            >
                              <Camera className="w-3 h-3" />
                              <span>
                                {tr('Evaluasi', '评估照')} ({evalIds.length})
                              </span>
                            </button>
                          )}
                          {sanctionIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openPhotoGroup(
                                  `${tr('Foto Sanksi Indisipliner', '违纪处分照片')} · ${c.ncrNumber}`,
                                  sanctionIds
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[10px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <ShieldAlert className="w-3 h-3" />
                              <span>
                                {tr('Foto Sanksi', '处分照')} ({sanctionIds.length})
                              </span>
                            </button>
                          )}
                          {evidenceIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openPhotoGroup(
                                  `${tr('Foto Bukti Laporan', '报告佐证照片')} · ${c.ncrNumber}`,
                                  evidenceIds
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                              <ImageIcon className="w-3 h-3" />
                              <span>
                                {tr('Bukti Laporan', '报告佐证')} ({evidenceIds.length})
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <div className="font-semibold text-[#102A43]">
                          PJ: {c.picName}
                          {c.picIdCard && (
                            <span className="font-mono text-[10px] text-slate-500 ml-1">
                              ({c.picIdCard})
                            </span>
                          )}
                        </div>
                        {c.wakilPicName && (
                          <div className="text-[11px] text-slate-600">
                            {tr('Wakil PJ', '副负责人')}: {c.wakilPicName}
                            {c.wakilPicIdCard && (
                              <span className="font-mono text-[10px] text-slate-500 ml-1">
                                ({c.wakilPicIdCard})
                              </span>
                            )}
                          </div>
                        )}
                        <div className="font-mono text-[11px] text-[#2563A6] mt-0.5 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{c.deadline}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        {capaStatusLabel(c.status)}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailCapa(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#102A43] hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{tr('Detail', '详情')}</span>
                          </button>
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCapa && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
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
                onClick={() => {
                  verifyEvalFiles.forEach((f) => URL.revokeObjectURL(f.preview));
                  verifySanctionFiles.forEach((f) => URL.revokeObjectURL(f.preview));
                  setVerifyEvalFiles([]);
                  setVerifySanctionFiles([]);
                  setSelectedCapa(null);
                }}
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
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#102A43]">
                <Camera className="w-3.5 h-3.5 text-[#2563A6]" />
                <span>{tr('Tambah Foto Dokumentasi Evaluasi (Opsional)', '补充评估记录照片（可选）')}</span>
              </span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-sky-300 rounded-lg bg-sky-50/50 text-[#2563A6] cursor-pointer">
                <Upload className="w-4 h-4 shrink-0" />
                <span>
                  {verifyEvalFiles.length > 0
                    ? tr(`${verifyEvalFiles.length}/4 foto siap diunggah`, `已选择 ${verifyEvalFiles.length}/4 张照片`)
                    : tr('Unggah foto dokumentasi evaluasi', '上传评估记录照片')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={verifyEvalFiles.length >= 4}
                  onChange={(e) => appendPendingPhotos(e, setVerifyEvalFiles, 4)}
                  className="hidden"
                />
              </label>
              {verifyEvalFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {verifyEvalFiles.map((item, idx) => (
                    <div key={item.preview} className="relative w-14 h-14 rounded-lg overflow-hidden border border-sky-200">
                      <img src={item.preview} alt={`Evaluasi ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePendingPhoto(idx, setVerifyEvalFiles)}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-[#102A43] text-white cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{tr('Tambah Foto Sanksi Indisipliner (Opsional)', '补充违纪处分照片（可选）')}</span>
              </span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-red-300 rounded-lg bg-red-50/50 text-red-700 cursor-pointer">
                <Upload className="w-4 h-4 shrink-0" />
                <span>
                  {verifySanctionFiles.length > 0
                    ? tr(`${verifySanctionFiles.length}/4 foto sanksi siap diunggah`, `已选择 ${verifySanctionFiles.length}/4 张处分照片`)
                    : tr('Unggah foto sanksi indisipliner', '上传违纪处分照片')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={verifySanctionFiles.length >= 4}
                  onChange={(e) => appendPendingPhotos(e, setVerifySanctionFiles, 4)}
                  className="hidden"
                />
              </label>
              {verifySanctionFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {verifySanctionFiles.map((item, idx) => (
                    <div key={item.preview} className="relative w-14 h-14 rounded-lg overflow-hidden border border-red-200">
                      <img src={item.preview} alt={`Sanksi ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePendingPhoto(idx, setVerifySanctionFiles)}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-red-700 text-white cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  verifyEvalFiles.forEach((f) => URL.revokeObjectURL(f.preview));
                  verifySanctionFiles.forEach((f) => URL.revokeObjectURL(f.preview));
                  setVerifyEvalFiles([]);
                  setVerifySanctionFiles([]);
                  setSelectedCapa(null);
                }}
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

      {detailCapa && (
        <RecordChronologyModal
          ncr={
            detailCapa.ncrId && detailCapa.ncrId !== 'MANUAL'
              ? ncrById.get(detailCapa.ncrId) || null
              : null
          }
          capa={detailCapa}
          orgMembers={orgMembers}
          photoMap={photoMap}
          onClose={() => setDetailCapa(null)}
          onOpenPhotos={(title, items) => setLightboxData({ title, items })}
        />
      )}

      {lightboxData && (
        <PhotoLightboxModal
          title={lightboxData.title}
          items={lightboxData.items}
          onClose={() => setLightboxData(null)}
        />
      )}
    </div>
  );
}
