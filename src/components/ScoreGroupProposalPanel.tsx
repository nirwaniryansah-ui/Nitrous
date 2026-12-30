import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  compressScorePhotoToDataUrl,
  createScoreRecord,
  decideScoreProposalBySupervisor,
  deleteScoreRecord,
  updateScoreRecord,
  verifyScoreProposalBySecretary,
} from '../lib/scoreService';
import {
  ATTENDANCE_GROUPS,
  type AttendanceGroup,
} from '../lib/attendanceUtils';
import {
  SCORE_JENIS_CATEGORIES,
  getScoreCategoryMeta,
  type OrgMember,
  type ScoreJenisCategory,
  type ScoreParticipant,
  type ScoreProposalStatus,
  type ScoreRecord,
  type ScoreSubmissionType,
} from '../types/qmgp';

interface ScoreGroupProposalPanelProps {
  records: ScoreRecord[];
  orgMembers: OrgMember[];
  initialGroupFilter?: AttendanceGroup | 'ALL';
  onRefresh: () => Promise<void>;
}

function getLocalToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function normalizeGroupUnit(raw?: string): AttendanceGroup | 'LAINNYA' {
  const upper = (raw || '').trim().toUpperCase();
  if (upper === 'GRUP A') return 'GRUP A';
  if (upper === 'GRUP B') return 'GRUP B';
  if (upper === 'GRUP C') return 'GRUP C';
  if (upper === 'REGULER') return 'REGULER';
  return 'LAINNYA';
}

function resolveStatus(r: ScoreRecord): ScoreProposalStatus {
  // Legacy records created before the proposal workflow default to APPROVED
  return r.approvalStatus || 'APPROVED';
}

export function ScoreGroupProposalPanel({
  records,
  orgMembers,
  initialGroupFilter = 'ALL',
  onRefresh,
}: ScoreGroupProposalPanelProps) {
  const { profile, permissions } = useAuth();
  const { tr, isZh } = useLanguage();

  const role = profile?.role || '';
  const isAdmin = role === 'Administrator' || role === 'Admin Statistik';
  const isSecretary = role === 'Sekretaris' || isAdmin;
  const isSupervisor = role === 'Supervisor' || role === 'Administrator';
  const canSubmit =
    isAdmin ||
    isSecretary ||
    isSupervisor ||
    permissions.canCreateNcr ||
    role === 'Penanggung Jawab' ||
    role === 'Wakil Penanggung Jawab';

  const [groupFilter, setGroupFilter] = useState<AttendanceGroup | 'ALL'>(initialGroupFilter);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING_SEC' | 'PENDING_SPV' | 'APPROVED' | 'REVISION'>('ALL');
  const [searchText, setSearchText] = useState('');

  React.useEffect(() => {
    setGroupFilter(initialGroupFilter);
  }, [initialGroupFilter]);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<{ title: string; url: string } | null>(null);

  // Proposal create / edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ScoreRecord | null>(null);
  const [formGroup, setFormGroup] = useState<AttendanceGroup>('GRUP A');
  const [formSubCat, setFormSubCat] = useState<ScoreJenisCategory>('perbaikan_teknis');
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<ScoreSubmissionType>('TIM');
  const [formTeamName, setFormTeamName] = useState('');
  const [formDate, setFormDate] = useState(getLocalToday());
  const [formParticipants, setFormParticipants] = useState<ScoreParticipant[]>([]);
  const [memberPickId, setMemberPickId] = useState('');
  const [formBeforeDesc, setFormBeforeDesc] = useState('');
  const [formAfterDesc, setFormAfterDesc] = useState('');
  const [formBeforePhoto, setFormBeforePhoto] = useState('');
  const [formAfterPhoto, setFormAfterPhoto] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState<'before' | 'after' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Verification / ACC modal
  const [decisionModal, setDecisionModal] = useState<{
    record: ScoreRecord;
    stage: 'SECRETARY' | 'SUPERVISOR';
    decision: 'APPROVE' | 'RETURN';
  } | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [processingDecision, setProcessingDecision] = useState(false);

  // Only show JENIS projects here (before/after improvement proposals)
  const proposalRecords = useMemo(
    () => records.filter((r) => r.section === 'JENIS'),
    [records]
  );

  // Per-group summary stats
  const groupStats = useMemo(() => {
    const out: Record<
      AttendanceGroup,
      { total: number; pendingSec: number; pendingSpv: number; approved: number; revision: number }
    > = {
      'GRUP A': { total: 0, pendingSec: 0, pendingSpv: 0, approved: 0, revision: 0 },
      'GRUP B': { total: 0, pendingSec: 0, pendingSpv: 0, approved: 0, revision: 0 },
      'GRUP C': { total: 0, pendingSec: 0, pendingSpv: 0, approved: 0, revision: 0 },
      REGULER: { total: 0, pendingSec: 0, pendingSpv: 0, approved: 0, revision: 0 },
    };
    proposalRecords.forEach((r) => {
      const g = normalizeGroupUnit(r.groupUnit);
      if (g === 'LAINNYA') return;
      const st = resolveStatus(r);
      out[g].total++;
      if (st === 'SUBMITTED') out[g].pendingSec++;
      else if (st === 'SECRETARY_VERIFIED') out[g].pendingSpv++;
      else if (st === 'APPROVED') out[g].approved++;
      else out[g].revision++;
    });
    return out;
  }, [proposalRecords]);

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return proposalRecords.filter((r) => {
      const g = normalizeGroupUnit(r.groupUnit);
      if (groupFilter !== 'ALL' && g !== groupFilter) return false;
      const st = resolveStatus(r);
      if (statusFilter === 'PENDING_SEC' && st !== 'SUBMITTED') return false;
      if (statusFilter === 'PENDING_SPV' && st !== 'SECRETARY_VERIFIED') return false;
      if (statusFilter === 'APPROVED' && st !== 'APPROVED') return false;
      if (statusFilter === 'REVISION' && st !== 'SECRETARY_REJECTED' && st !== 'REJECTED') return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.participantSummary.toLowerCase().includes(q) ||
        (r.groupUnit || '').toLowerCase().includes(q) ||
        (r.beforeDescription || '').toLowerCase().includes(q) ||
        (r.afterDescription || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q)
      );
    });
  }, [proposalRecords, groupFilter, statusFilter, searchText]);

  const openCreateModal = (presetGroup?: AttendanceGroup) => {
    setEditingRecord(null);
    setFormGroup(presetGroup || (groupFilter !== 'ALL' ? groupFilter : 'GRUP A'));
    setFormSubCat('perbaikan_teknis');
    setFormTitle('');
    setFormType('TIM');
    setFormTeamName('');
    setFormDate(getLocalToday());
    setFormParticipants([]);
    setMemberPickId('');
    setFormBeforeDesc('');
    setFormAfterDesc('');
    setFormBeforePhoto('');
    setFormAfterPhoto('');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (r: ScoreRecord) => {
    setEditingRecord(r);
    const g = normalizeGroupUnit(r.groupUnit);
    setFormGroup(g === 'LAINNYA' ? 'GRUP A' : g);
    setFormSubCat(r.subCategory as ScoreJenisCategory);
    setFormTitle(r.title || '');
    setFormType(r.submissionType || 'TIM');
    setFormTeamName(r.teamName || '');
    setFormDate(r.eventDate || getLocalToday());
    setFormParticipants(r.participants || []);
    setMemberPickId('');
    setFormBeforeDesc(r.beforeDescription || '');
    setFormAfterDesc(r.afterDescription || '');
    setFormBeforePhoto(r.beforePhotoUrl || '');
    setFormAfterPhoto(r.afterPhotoUrl || '');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handlePhotoUpload = async (which: 'before' | 'after', file: File | null) => {
    if (!file) return;
    setUploadingPhoto(which);
    setErrorMsg(null);
    try {
      const dataUrl = await compressScorePhotoToDataUrl(file);
      if (which === 'before') setFormBeforePhoto(dataUrl);
      else setFormAfterPhoto(dataUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memproses foto.', '照片处理失败。'));
    } finally {
      setUploadingPhoto(null);
    }
  };

  const handleAddParticipant = () => {
    const m = orgMembers.find((x) => x.id === memberPickId);
    if (!m) return;
    setFormParticipants((prev) => {
      if (prev.some((p) => p.idCardNumber === m.idCardNumber)) return prev;
      return [
        ...prev,
        {
          name: m.fullName,
          idCardNumber: m.idCardNumber,
          groupUnit: m.groupUnit,
        },
      ];
    });
    setMemberPickId('');
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!formTitle.trim()) {
      setErrorMsg(tr('Judul proyek SCORE wajib diisi.', '请填写改善项目标题。'));
      return;
    }
    if (formParticipants.length === 0) {
      setErrorMsg(tr('Pilih minimal satu nama & ID karyawan pengaju.', '请至少选择一名申报员工。'));
      return;
    }
    if (!formBeforePhoto || !formAfterPhoto) {
      setErrorMsg(tr('Foto Sebelum dan Foto Sesudah wajib diunggah.', '必须上传改善前和改善后照片。'));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const combinedDesc = [
        formBeforeDesc.trim() ? `SEBELUM: ${formBeforeDesc.trim()}` : '',
        formAfterDesc.trim() ? `SESUDAH: ${formAfterDesc.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const input = {
        section: 'JENIS' as const,
        subCategory: formSubCat,
        title: formTitle.trim(),
        submissionType: formType,
        teamName: formTeamName.trim(),
        groupUnit: formGroup,
        participants: formParticipants,
        description: combinedDesc,
        beforeDescription: formBeforeDesc.trim(),
        afterDescription: formAfterDesc.trim(),
        approvalStatus: 'SUBMITTED' as const,
        eventDate: formDate,
        beforePhotoUrl: formBeforePhoto,
        afterPhotoUrl: formAfterPhoto,
      };
      const actor = {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      };
      if (editingRecord?.id) {
        await updateScoreRecord(editingRecord.id, input, actor);
        setFeedback(
          tr(
            `Proyek "${input.title}" (${formGroup}) diperbarui & diajukan ulang untuk Verifikasi Sekretaris Divisi.`,
            `项目“${input.title}”（${formGroup}）已重新提交，等待部门秘书核验。`
          )
        );
      } else {
        await createScoreRecord(input, actor);
        setFeedback(
          tr(
            `Proyek "${input.title}" (${formGroup}) berhasil diajukan & menunggu Verifikasi Sekretaris Divisi.`,
            `项目“${input.title}”（${formGroup}）已提交，等待部门秘书核验。`
          )
        );
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengajukan proyek SCORE.', '提交项目失败。'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModal || !profile || !decisionModal.record.id) return;
    setProcessingDecision(true);
    setErrorMsg(null);
    try {
      const actor = {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      };
      if (decisionModal.stage === 'SECRETARY') {
        await verifyScoreProposalBySecretary({
          scoreId: decisionModal.record.id,
          title: decisionModal.record.title,
          decision:
            decisionModal.decision === 'APPROVE'
              ? 'SECRETARY_VERIFIED'
              : 'SECRETARY_REJECTED',
          notes: decisionNotes,
          actor,
        });
        setFeedback(
          decisionModal.decision === 'APPROVE'
            ? tr(
                `Proyek "${decisionModal.record.title}" diverifikasi Sekretaris Divisi & diteruskan ke Supervisor untuk ACC.`,
                `项目“${decisionModal.record.title}”已由部门秘书核验通过，已提交主管审批。`
              )
            : tr(
                `Proyek "${decisionModal.record.title}" dikembalikan oleh Sekretaris Divisi untuk revisi.`,
                `项目“${decisionModal.record.title}”已由部门秘书退回修改。`
              )
        );
      } else {
        await decideScoreProposalBySupervisor({
          scoreId: decisionModal.record.id,
          title: decisionModal.record.title,
          decision: decisionModal.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          notes: decisionNotes,
          actor,
        });
        setFeedback(
          decisionModal.decision === 'APPROVE'
            ? tr(
                `Proyek "${decisionModal.record.title}" resmi mendapat ACC Final Supervisor.`,
                `项目“${decisionModal.record.title}”已获主管最终批准 (ACC)。`
              )
            : tr(
                `Proyek "${decisionModal.record.title}" dikembalikan Supervisor untuk revisi.`,
                `项目“${decisionModal.record.title}”已由主管退回修改。`
              )
        );
      }
      setDecisionModal(null);
      setDecisionNotes('');
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memproses keputusan.', '审批操作失败。'));
    } finally {
      setProcessingDecision(false);
    }
  };

  const handleDelete = async (r: ScoreRecord) => {
    if (!r.id || !profile || !isAdmin) return;
    try {
      await deleteScoreRecord(r.id, r.title, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      setFeedback(tr(`Pengajuan "${r.title}" berhasil dihapus.`, `已删除“${r.title}”。`));
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghapus data.', '删除失败。'));
    }
  };

  const groupMemberOptions = useMemo(() => {
    const inGroup = orgMembers.filter((m) => m.groupUnit === formGroup);
    const others = orgMembers.filter((m) => m.groupUnit !== formGroup);
    return [...inGroup, ...others];
  }, [orgMembers, formGroup]);

  return (
    <div className="space-y-4">
      {/* Header + Action */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-base text-[#102A43]">
            {tr('Dashboard Pengajuan Proyek SCORE per Grup', '各班组 SCORE 改善项目申报看板')}
          </h3>
          <p className="text-xs text-slate-500">
            {tr(
              'Alur resmi: Pengajuan Grup (Format Sebelum & Sesudah) → Verifikasi Sekretaris Divisi → ACC Supervisor.',
              '审批流程：班组提交（改善前/后对比）→ 部门秘书核验 → 主管最终批准 (ACC)。'
            )}
          </p>
        </div>
        {canSubmit && (
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-xs font-semibold min-h-[38px] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{tr('Ajukan Proyek SCORE Baru', '提交新 SCORE 项目')}</span>
          </button>
        )}
      </div>

      {/* Messages */}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Per-Group Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {ATTENDANCE_GROUPS.map((g) => {
          const st = groupStats[g];
          const active = groupFilter === g;
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGroupFilter(active ? 'ALL' : g)}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#102A43] text-white border-[#102A43]'
                  : 'bg-white text-[#102A43] border-slate-200 hover:border-[#2563A6]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-display font-bold text-sm">{g}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-[#102A43]'
                  }`}
                >
                  {st.total}
                </span>
              </div>
              <div className={`grid grid-cols-2 gap-1.5 text-[10.5px] font-semibold ${active ? 'text-slate-200' : 'text-slate-600'}`}>
                <div>{tr('Sekretaris:', '待秘书:')} <strong className={active ? 'text-amber-300' : 'text-amber-700'}>{st.pendingSec}</strong></div>
                <div>{tr('SPV ACC:', '待主管:')} <strong className={active ? 'text-sky-300' : 'text-sky-700'}>{st.pendingSpv}</strong></div>
                <div>{tr('ACC Final:', '已批准:')} <strong className={active ? 'text-emerald-300' : 'text-emerald-700'}>{st.approved}</strong></div>
                <div>{tr('Revisi:', '待修改:')} <strong className={active ? 'text-red-300' : 'text-red-700'}>{st.revision}</strong></div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL' as const, label: tr('Semua Status', '全部状态') },
            { id: 'PENDING_SEC' as const, label: tr('Menunggu Sekretaris', '待秘书核验') },
            { id: 'PENDING_SPV' as const, label: tr('Menunggu ACC SPV', '待主管审批') },
            { id: 'APPROVED' as const, label: tr('ACC Final', '已批准') },
            { id: 'REVISION' as const, label: tr('Perlu Revisi', '退回修改') },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                statusFilter === f.id
                  ? 'bg-[#2563A6] text-white border-[#2563A6]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={tr('Cari judul, grup, nama...', '搜索标题、班组或姓名...')}
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-[#2563A6]"
          />
        </div>
      </div>

      {/* Proposal Cards */}
      {filteredList.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl py-12 px-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-600">
            {tr('Belum ada pengajuan proyek SCORE yang cocok dengan filter.', '暂无符合条件的 SCORE 改善项目申报。')}
          </p>
          {canSubmit && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{tr('Ajukan Proyek Pertama', '提交首个项目')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredList.map((r) => {
            const status = resolveStatus(r);
            const catMeta = getScoreCategoryMeta('JENIS', r.subCategory);
            const secDone = status === 'SECRETARY_VERIFIED' || status === 'APPROVED';
            const secRejected = status === 'SECRETARY_REJECTED';
            const spvDone = status === 'APPROVED';
            const spvRejected = status === 'REJECTED';

            const canEditThis =
              isAdmin ||
              ((status === 'SECRETARY_REJECTED' || status === 'REJECTED' || status === 'SUBMITTED') &&
                (r.createdBy === profile?.uid || role === 'Penanggung Jawab' || role === 'Wakil Penanggung Jawab'));

            return (
              <div
                key={r.id}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
              >
                {/* Top Header */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-bold">
                        {r.groupUnit || 'QM-GP'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 text-[11px] font-semibold">
                        {isZh ? catMeta.zhLabel : catMeta.shortLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Calendar className="w-3 h-3" />
                        {r.eventDate}
                      </span>
                    </div>
                    <h4 className="font-display font-bold text-base text-[#102A43]">
                      {r.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-600">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>{r.participantSummary}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canEditThis && (
                      <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#102A43] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{secRejected || spvRejected ? tr('Revisi & Ajukan Ulang', '修改重提') : tr('Edit', '编辑')}</span>
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(r)}
                        className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                        title={tr('Hapus', '删除')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 3-Stage Verification Pipeline */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                  <div className="px-3 py-2 rounded-lg border bg-emerald-50 border-emerald-200 text-emerald-950 flex items-center gap-2">
                    <Send className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold">1. {tr('Pengajuan Grup', '班组提交')}</div>
                      <div className="truncate opacity-80">{r.createdByName}</div>
                    </div>
                  </div>
                  <div
                    className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                      secDone
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : secRejected
                        ? 'bg-red-50 border-red-200 text-red-950'
                        : 'bg-amber-50 border-amber-200 text-amber-950'
                    }`}
                  >
                    {secDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    ) : secRejected ? (
                      <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold">2. {tr('Verifikasi Sekretaris Divisi', '部门秘书核验')}</div>
                      <div className="truncate opacity-80">
                        {secDone
                          ? r.secretaryVerifiedByName || tr('Terverifikasi', '已核验')
                          : secRejected
                          ? r.secretaryNotes || tr('Perlu revisi', '待修改')
                          : tr('Menunggu verifikasi', '等待核验')}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                      spvDone
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : spvRejected
                        ? 'bg-red-50 border-red-200 text-red-950'
                        : status === 'SECRETARY_VERIFIED'
                        ? 'bg-sky-50 border-sky-200 text-sky-950'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    {spvDone ? (
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    ) : spvRejected ? (
                      <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold">3. {tr('ACC Supervisor', '主管最终审批')}</div>
                      <div className="truncate opacity-90">
                        {spvDone
                          ? r.approvedByName || tr('ACC Final', '已最终批准')
                          : spvRejected
                          ? r.approvalNotes || tr('Perlu revisi', '待修改')
                          : status === 'SECRETARY_VERIFIED'
                          ? tr('Menunggu ACC Supervisor', '等待主管审批')
                          : tr('Menunggu tahap Sekretaris', '等待秘书阶段完成')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Before & After Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2">
                    <div className="text-[11px] font-bold text-rose-900 uppercase tracking-wide">
                      {tr('SEBELUM (Before) · 改善前', '改善前 (Before)')}
                    </div>
                    <img
                      src={r.beforePhotoUrl}
                      alt={`Sebelum ${r.title}`}
                      onClick={() => setLightboxUrl({ title: `SEBELUM — ${r.title}`, url: r.beforePhotoUrl })}
                      className="w-full h-44 object-cover rounded-lg border border-rose-200 cursor-zoom-in bg-white"
                    />
                    <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                      {r.beforeDescription || r.description || tr('Tidak ada catatan kondisi sebelum.', '无改善前说明。')}
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                    <div className="text-[11px] font-bold text-emerald-900 uppercase tracking-wide flex items-center gap-1.5">
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>{tr('SESUDAH (After) · 改善后', '改善后 (After)')}</span>
                    </div>
                    <img
                      src={r.afterPhotoUrl}
                      alt={`Sesudah ${r.title}`}
                      onClick={() => setLightboxUrl({ title: `SESUDAH — ${r.title}`, url: r.afterPhotoUrl })}
                      className="w-full h-44 object-cover rounded-lg border border-emerald-200 cursor-zoom-in bg-white"
                    />
                    <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                      {r.afterDescription || r.description || tr('Tidak ada catatan hasil sesudah.', '无改善后说明。')}
                    </p>
                  </div>
                </div>

                {/* Role Action Buttons */}
                {(isSecretary && status === 'SUBMITTED') ||
                (isSupervisor && status === 'SECRETARY_VERIFIED') ? (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    {isSecretary && status === 'SUBMITTED' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionNotes('');
                            setDecisionModal({ record: r, stage: 'SECRETARY', decision: 'RETURN' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-900 text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{tr('Kembalikan untuk Revisi', '退回修改')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionNotes('');
                            setDecisionModal({ record: r, stage: 'SECRETARY', decision: 'APPROVE' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563A6] hover:bg-[#1e538e] text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{tr('Verifikasi Sekretaris & Teruskan ke SPV', '秘书核验通过并提交主管')}</span>
                        </button>
                      </>
                    )}
                    {isSupervisor && status === 'SECRETARY_VERIFIED' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionNotes('');
                            setDecisionModal({ record: r, stage: 'SUPERVISOR', decision: 'RETURN' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-900 text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{tr('Kembalikan untuk Revisi', '退回修改')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionNotes('');
                            setDecisionModal({ record: r, stage: 'SUPERVISOR', decision: 'APPROVE' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{tr('ACC Final Supervisor', '主管最终批准 (ACC)')}</span>
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Ajukan / Revisi Proyek SCORE (Sebelum & Sesudah) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitProposal}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h4 className="font-display font-bold text-base text-[#102A43]">
                  {editingRecord
                    ? tr('Revisi & Ajukan Ulang Proyek SCORE', '修改并重新提交 SCORE 项目')
                    : tr('Ajukan Proyek SCORE Baru (Sebelum & Sesudah)', '提交新 SCORE 改善项目（改善前/后）')}
                </h4>
                <p className="text-xs text-slate-500">
                  {tr('Setelah diajukan, proyek akan diverifikasi Sekretaris Divisi lalu di-ACC Supervisor.', '提交后将由部门秘书核验，再由主管最终批准 (ACC)。')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">{tr('Grup Pengaju *', '申报班组 *')}</span>
                <select
                  value={formGroup}
                  onChange={(e) => setFormGroup(e.target.value as AttendanceGroup)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {ATTENDANCE_GROUPS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">{tr('Kategori SCORE *', '改善类别 *')}</span>
                <select
                  value={formSubCat}
                  onChange={(e) => setFormSubCat(e.target.value as ScoreJenisCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {SCORE_JENIS_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isZh ? c.zhLabel : c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">{tr('Tanggal Pelaksanaan *', '实施日期 *')}</span>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700">{tr('Judul Proyek SCORE *', '项目标题 *')}</span>
                <input
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={tr('Contoh: Penataan Alat Inspeksi Billet Area Jetty', '例如：优化钢坯检验工具摆放')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">{tr('Jenis Pengajuan', '申报形式')}</span>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as ScoreSubmissionType)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="TIM">{tr('Tim', '团队')}</option>
                  <option value="INDIVIDU">{tr('Individu', '个人')}</option>
                </select>
              </label>
            </div>

            {formType === 'TIM' && (
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('Nama Tim (Opsional)', '团队名称（选填）')}</span>
                <input
                  value={formTeamName}
                  onChange={(e) => setFormTeamName(e.target.value)}
                  placeholder={tr('Contoh: Tim 5S Grup B', '例如：B班 5S 改善小组')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
            )}

            {/* Participants picker */}
            <div className="space-y-2 text-xs">
              <span className="font-semibold text-slate-700">{tr('Nama & ID Karyawan Pengaju *', '申报员工姓名与工号 *')}</span>
              <div className="flex gap-2">
                <select
                  value={memberPickId}
                  onChange={(e) => setMemberPickId(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">{tr('— Pilih karyawan —', '— 选择员工 —')}</option>
                  {groupMemberOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.idCardNumber}) · {m.groupUnit}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddParticipant}
                  disabled={!memberPickId}
                  className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 font-semibold cursor-pointer disabled:opacity-40"
                >
                  {tr('Tambah', '添加')}
                </button>
              </div>
              {formParticipants.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {formParticipants.map((p) => (
                    <span
                      key={p.idCardNumber}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 font-semibold"
                    >
                      {p.name} ({p.idCardNumber})
                      <button
                        type="button"
                        onClick={() =>
                          setFormParticipants((prev) =>
                            prev.filter((x) => x.idCardNumber !== p.idCardNumber)
                          )
                        }
                        className="text-sky-700 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Side-by-side Before / After Upload + Description */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2.5 text-xs">
                <div className="font-bold text-rose-900">{tr('1. SEBELUM (Before) *', '1. 改善前 (Before) *')}</div>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-rose-300 rounded-lg p-3 bg-white cursor-pointer hover:bg-rose-50/50">
                  {formBeforePhoto ? (
                    <img src={formBeforePhoto} alt="Preview Sebelum" className="w-full h-36 object-cover rounded" />
                  ) : (
                    <div className="text-center text-slate-500 py-4 space-y-1">
                      <Upload className="w-5 h-5 mx-auto text-rose-500" />
                      <div>{uploadingPhoto === 'before' ? tr('Mengompres...', '处理中...') : tr('Unggah Foto Sebelum', '上传改善前照片')}</div>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoUpload('before', e.target.files?.[0] || null)}
                  />
                </label>
                <textarea
                  rows={3}
                  value={formBeforeDesc}
                  onChange={(e) => setFormBeforeDesc(e.target.value)}
                  placeholder={tr('Uraikan masalah / kondisi sebelum perbaikan...', '说明改善前的问题与状况...')}
                  className="w-full px-2.5 py-2 border border-rose-200 rounded-lg bg-white text-xs"
                />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5 text-xs">
                <div className="font-bold text-emerald-900">{tr('2. SESUDAH (After) *', '2. 改善后 (After) *')}</div>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-emerald-300 rounded-lg p-3 bg-white cursor-pointer hover:bg-emerald-50/50">
                  {formAfterPhoto ? (
                    <img src={formAfterPhoto} alt="Preview Sesudah" className="w-full h-36 object-cover rounded" />
                  ) : (
                    <div className="text-center text-slate-500 py-4 space-y-1">
                      <Upload className="w-5 h-5 mx-auto text-emerald-600" />
                      <div>{uploadingPhoto === 'after' ? tr('Mengompres...', '处理中...') : tr('Unggah Foto Sesudah', '上传改善后照片')}</div>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoUpload('after', e.target.files?.[0] || null)}
                  />
                </label>
                <textarea
                  rows={3}
                  value={formAfterDesc}
                  onChange={(e) => setFormAfterDesc(e.target.value)}
                  placeholder={tr('Uraikan hasil / dampak positif sesudah perbaikan...', '说明改善后的效果与提升...')}
                  className="w-full px-2.5 py-2 border border-emerald-200 rounded-lg bg-white text-xs"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs">
                {errorMsg}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={submitting || Boolean(uploadingPhoto)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? tr('Mengirim...', '提交中...')
                    : tr('Ajukan ke Sekretaris Divisi', '提交至部门秘书核验')}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Decision Modal (Secretary / Supervisor) */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDecision}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-3"
          >
            <h4 className="font-display font-bold text-base text-[#102A43]">
              {decisionModal.stage === 'SECRETARY'
                ? decisionModal.decision === 'APPROVE'
                  ? tr('Verifikasi Sekretaris Divisi', '部门秘书核验通过')
                  : tr('Kembalikan Proyek (Sekretaris)', '部门秘书退回修改')
                : decisionModal.decision === 'APPROVE'
                ? tr('ACC Final Supervisor', '主管最终批准 (ACC)')
                : tr('Kembalikan Proyek (Supervisor)', '主管退回修改')}
            </h4>
            <p className="text-xs text-slate-600">
              <strong>{decisionModal.record.title}</strong> ({decisionModal.record.groupUnit || 'QM-GP'})
            </p>
            <textarea
              rows={3}
              value={decisionNotes}
              onChange={(e) => setDecisionNotes(e.target.value)}
              placeholder={tr('Catatan verifikasi / alasan revisi (opsional)...', '核验备注或退回修改原因（选填）...')}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={processingDecision}
                className={`px-4 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  decisionModal.decision === 'APPROVE'
                    ? decisionModal.stage === 'SUPERVISOR'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-[#2563A6] hover:bg-[#1e538e]'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {processingDecision ? tr('Memproses...', '处理中...') : tr('Konfirmasi', '确认')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="max-w-4xl w-full space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white text-xs font-bold">
              <span>{lightboxUrl.title}</span>
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={lightboxUrl.url} alt={lightboxUrl.title} className="w-full max-h-[82vh] object-contain rounded-xl bg-black" />
          </div>
        </div>
      )}
    </div>
  );
}
