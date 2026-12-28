import React, { useMemo, useState } from 'react';
import {
  Award,
  CreditCard,
  Edit3,
  ImagePlus,
  Layers,
  List,
  Network,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  compressProfilePhotoToDataUrl,
  deleteCollectionRecord,
  saveOrgMember,
  upsertEmployeeAuthEntry,
} from '../lib/dbService';
import {
  getValidPositionsForUnit,
  MAX_ADMIN_STATISTIK,
  MAX_CADANGAN_KEAHLIAN,
  MAX_EMPLOYEES_PER_GROUP,
  MAX_SEKRETARIS,
  MAX_SUPERVISOR,
  ORG_LEADERSHIP_POSITIONS,
  ORG_OPERATIONAL_GROUPS,
  ORG_SKILL_LABELS,
  ORG_ID,
  type OrgGroupUnit,
  type OrgMember,
  type OrgPosition,
  type OrgSkillLevel,
} from '../types/qmgp';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { OrgChartDiagram } from './OrgChartDiagram';

interface OrgStructureSectionProps {
  members: OrgMember[];
  onRefresh: () => Promise<void>;
}

type GroupTab =
  | 'ALL'
  | 'PIMPINAN'
  | 'CADANGAN KEAHLIAN'
  | 'KARYAWAN MULTITALENTA'
  | 'GRUP A'
  | 'GRUP B'
  | 'GRUP C';

interface MemberFormState {
  id?: string;
  fullName: string;
  idCardNumber: string;
  groupUnit: OrgGroupUnit;
  position: OrgPosition;
  skillLevel: OrgSkillLevel;
  photoUrl: string;
  notes: string;
}

const INITIAL_FORM: MemberFormState = {
  fullName: '',
  idCardNumber: '',
  groupUnit: 'GRUP A',
  position: 'Anggota',
  skillLevel: 1,
  photoUrl: '',
  notes: '',
};

const SKILL_SHORT_LABELS: Record<OrgSkillLevel, string> = {
  1: 'Pemula',
  2: 'Terbimbing',
  3: 'Mandiri',
  4: 'Mahir',
  5: 'Ahli',
};

const POSITION_ORDER: Record<OrgPosition, number> = {
  Supervisor: 1,
  Sekretaris: 2,
  Admin: 3,
  'Admin Statistik': 4,
  'Cadangan Keahlian': 5,
  'Karyawan Multitalenta': 6,
  Foreman: 7,
  'Wakil Foreman': 8,
  'Penanggung Jawab': 9,
  'Wakil Penanggung Jawab': 10,
  Anggota: 11,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'QM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function OrgStructureSection({ members, onRefresh }: OrgStructureSectionProps) {
  const { profile, permissions } = useAuth();
  const { tr, groupUnitLabel, orgPositionLabel, orgSkillLabel } = useLanguage();
  const canManageOrg =
    permissions.canManageSettings ||
    permissions.canEvaluateInspection ||
    permissions.canPublishDocuments;
  const canDelete = permissions.canDeleteRecords;

  const [viewMode, setViewMode] = useState<'chart' | 'list'>('chart');
  const [activeTab, setActiveTab] = useState<GroupTab>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [skillFilter, setSkillFilter] = useState<'ALL' | OrgSkillLevel>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<MemberFormState>(INITIAL_FORM);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<OrgMember | null>(null);
  const [deleting, setDeleting] = useState(false);

  const stats = useMemo(() => {
    const supervisorCount = members.filter((m) => m.position === 'Supervisor').length;
    const sekretarisCount = members.filter((m) => m.position === 'Sekretaris').length;
    const adminStatCount = members.filter(
      (m) => m.position === 'Admin' || m.position === 'Admin Statistik'
    ).length;
    const cadanganCount = members.filter(
      (m) => m.groupUnit === 'CADANGAN KEAHLIAN' || m.position === 'Cadangan Keahlian'
    ).length;
    const multitalentaCount = members.filter(
      (m) => m.groupUnit === 'KARYAWAN MULTITALENTA' || m.position === 'Karyawan Multitalenta'
    ).length;
    const groupCounts: Record<'GRUP A' | 'GRUP B' | 'GRUP C', number> = {
      'GRUP A': members.filter((m) => m.groupUnit === 'GRUP A').length,
      'GRUP B': members.filter((m) => m.groupUnit === 'GRUP B').length,
      'GRUP C': members.filter((m) => m.groupUnit === 'GRUP C').length,
    };
    const groupAnggotaCounts: Record<'GRUP A' | 'GRUP B' | 'GRUP C', number> = {
      'GRUP A': members.filter((m) => m.groupUnit === 'GRUP A' && m.position === 'Anggota').length,
      'GRUP B': members.filter((m) => m.groupUnit === 'GRUP B' && m.position === 'Anggota').length,
      'GRUP C': members.filter((m) => m.groupUnit === 'GRUP C' && m.position === 'Anggota').length,
    };
    return {
      total: members.length,
      supervisorCount,
      sekretarisCount,
      adminStatCount,
      cadanganCount,
      multitalentaCount,
      groupCounts,
      groupAnggotaCounts,
    };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...members]
      .filter((m) => {
        if (skillFilter !== 'ALL' && Number(m.skillLevel) !== skillFilter) return false;
        if (q) {
          const hit =
            m.fullName.toLowerCase().includes(q) ||
            m.idCardNumber.toLowerCase().includes(q) ||
            m.position.toLowerCase().includes(q) ||
            m.groupUnit.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const orderDiff = (POSITION_ORDER[a.position] || 99) - (POSITION_ORDER[b.position] || 99);
        if (orderDiff !== 0) return orderDiff;
        return a.fullName.localeCompare(b.fullName, 'id');
      });
  }, [members, searchTerm, skillFilter]);

  const leadershipMembers = useMemo(
    () => filteredMembers.filter((m) => m.groupUnit === 'PIMPINAN'),
    [filteredMembers]
  );

  const cadanganMembers = useMemo(
    () =>
      filteredMembers.filter(
        (m) => m.groupUnit === 'CADANGAN KEAHLIAN' || m.position === 'Cadangan Keahlian'
      ),
    [filteredMembers]
  );

  const multitalentaMembers = useMemo(
    () =>
      filteredMembers.filter(
        (m) => m.groupUnit === 'KARYAWAN MULTITALENTA' || m.position === 'Karyawan Multitalenta'
      ),
    [filteredMembers]
  );

  const openCreateModal = (presetGroup?: OrgGroupUnit, presetPosition?: OrgPosition) => {
    const groupUnit: OrgGroupUnit = presetGroup || 'GRUP A';
    const valid = getValidPositionsForUnit(groupUnit);
    const defaultPos: OrgPosition = presetPosition || valid[0];
    setForm({
      ...INITIAL_FORM,
      groupUnit,
      position: defaultPos,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (member: OrgMember) => {
    setForm({
      id: member.id,
      fullName: member.fullName,
      idCardNumber: member.idCardNumber,
      groupUnit: member.groupUnit,
      position: member.position,
      skillLevel: member.skillLevel,
      photoUrl: member.photoUrl || '',
      notes: member.notes || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleGroupUnitChange = (nextUnit: OrgGroupUnit) => {
    const validPositions = getValidPositionsForUnit(nextUnit);
    const nextPosition = validPositions.includes(form.position)
      ? form.position
      : validPositions[0];
    setForm((prev) => ({
      ...prev,
      groupUnit: nextUnit,
      position: nextPosition,
    }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    setCompressingPhoto(true);
    try {
      const dataUrl = await compressProfilePhotoToDataUrl(file);
      setForm((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch (err: any) {
      setFormError(err?.message || 'Gagal memproses foto karyawan.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canManageOrg) return;
    setFormError(null);
    setSaving(true);
    try {
      await saveOrgMember(
        {
          id: form.id,
          organizationId: ORG_ID,
          fullName: form.fullName,
          idCardNumber: form.idCardNumber,
          groupUnit: form.groupUnit,
          position: form.position,
          skillLevel: form.skillLevel,
          photoUrl: form.photoUrl || undefined,
          notes: form.notes || undefined,
        },
        {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        }
      );
      setModalOpen(false);
      setFeedback({
        type: 'ok',
        text: form.id
          ? `Data ${form.fullName} berhasil diperbarui.`
          : `${form.fullName} berhasil ditambahkan ke struktur ${form.groupUnit}.`,
      });
      await onRefresh();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan data struktur organisasi.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (reason: string) => {
    if (!deleteTarget?.id || !profile || !canDelete) return;
    setDeleting(true);
    try {
      await deleteCollectionRecord(
        'org_members',
        deleteTarget.id,
        {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
        {
          module: 'Struktur Organisasi',
          details: `Hapus ${deleteTarget.fullName} (${deleteTarget.idCardNumber}) dari ${deleteTarget.groupUnit} - Alasan: ${reason}`,
        }
      );
      await upsertEmployeeAuthEntry(
        deleteTarget.idCardNumber,
        deleteTarget.position,
        'Suspended',
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      ).catch(() => {});
      setFeedback({
        type: 'ok',
        text: `${deleteTarget.fullName} (${deleteTarget.idCardNumber}) telah dihapus dari struktur organisasi.`,
      });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Gagal menghapus anggota struktur organisasi.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const availablePositions = getValidPositionsForUnit(form.groupUnit);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2563A6]">
            <Users className="w-4 h-4" />
            <span>
              {tr(
                'STRUKTUR ORGANISASI DIVISI QM-GP · PT. TTRI',
                'QM-GP 部门组织架构 · PT. TTRI'
              )}
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#102A43] mt-1">
            {tr(
              'Struktur Personel, Grup Operasional & Matriks Skill (1–5)',
              '人员架构、作业班组与技能矩阵（1–5 级）'
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Supervisor (1), Sekretaris (1), Admin (3), Cadangan Keahlian (1), Karyawan Multitalenta, serta Grup A, B, C (PJ, Wakil PJ & 20 Anggota/grup).',
              '主管 (1)、秘书 (1)、行政/统计 (3)、技能储备 (1)、多能工，以及 A/B/C 组（每组负责人、副负责人及 20 名成员）。'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('chart')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'chart'
                  ? 'bg-white text-[#102A43] border border-slate-200'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>{tr('Bagan Struktur', '架构图')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-[#102A43] border border-slate-200'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{tr('Daftar & Filter', '列表与筛选')}</span>
            </button>
          </div>

          {canManageOrg && (
            <button
              type="button"
              onClick={() => openCreateModal('GRUP A', 'Anggota')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] text-white text-xs sm:text-sm font-semibold hover:bg-[#1a3a5c] transition-colors min-h-[42px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('Tambah Personel QM-GP', '添加 QM-GP 人员')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Notice */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quota Summary Strip (Flat single-elevation cells) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/60">
        <SummaryCell
          label={tr('Total', '总人数')}
          value={`${stats.total}`}
          sub={tr('Personel QM-GP', 'QM-GP 在册')}
        />
        <SummaryCell
          label={tr('Supervisor', '主管')}
          value={`${stats.supervisorCount} / ${MAX_SUPERVISOR}`}
          sub={tr('Kuota 1', '上限 1 人')}
          warn={stats.supervisorCount >= MAX_SUPERVISOR}
        />
        <SummaryCell
          label={tr('Sekretaris', '秘书')}
          value={`${stats.sekretarisCount} / ${MAX_SEKRETARIS}`}
          sub={tr('Kuota 1', '上限 1 人')}
          warn={stats.sekretarisCount >= MAX_SEKRETARIS}
        />
        <SummaryCell
          label={tr('Admin', '行政/统计')}
          value={`${stats.adminStatCount} / ${MAX_ADMIN_STATISTIK}`}
          sub={tr('Kuota 3', '上限 3 人')}
          warn={stats.adminStatCount >= MAX_ADMIN_STATISTIK}
        />
        <SummaryCell
          label={tr('Cadangan', '技能储备')}
          value={`${stats.cadanganCount} / ${MAX_CADANGAN_KEAHLIAN}`}
          sub={tr('Keahlian', '上限 1 人')}
          warn={stats.cadanganCount >= MAX_CADANGAN_KEAHLIAN}
        />
        {ORG_OPERATIONAL_GROUPS.map((grp) => (
          <SummaryCell
            key={grp}
            label={groupUnitLabel(grp)}
            value={`${stats.groupAnggotaCounts[grp]} / ${MAX_EMPLOYEES_PER_GROUP}`}
            sub={tr('Anggota (+PJ/WPJ)', '成员 (+正副组长)')}
            warn={stats.groupAnggotaCounts[grp] >= MAX_EMPLOYEES_PER_GROUP}
          />
        ))}
      </div>

      {/* Visual Organizational Chart View */}
      {viewMode === 'chart' && (
        <OrgChartDiagram
          members={members}
          canManage={canManageOrg}
          onAddPreset={(unit, pos) => openCreateModal(unit, pos)}
          onEditMember={(member) => openEditModal(member)}
        />
      )}

      {/* Filter & Navigation Tabs (List View) */}
      {viewMode === 'list' && (
      <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'ALL', label: tr('Semua Struktur', '全部架构') },
              { id: 'PIMPINAN', label: tr('Pimpinan & Admin', '管理与行政') },
              { id: 'CADANGAN KEAHLIAN', label: `${tr('Cadangan Keahlian', '技能储备')} (${stats.cadanganCount}/1)` },
              { id: 'KARYAWAN MULTITALENTA', label: `${tr('Multitalenta', '多能工')} (${stats.multitalentaCount})` },
              { id: 'GRUP A', label: `${groupUnitLabel('GRUP A')} (${stats.groupAnggotaCounts['GRUP A']}/20)` },
              { id: 'GRUP B', label: `${groupUnitLabel('GRUP B')} (${stats.groupAnggotaCounts['GRUP B']}/20)` },
              { id: 'GRUP C', label: `${groupUnitLabel('GRUP C')} (${stats.groupAnggotaCounts['GRUP C']}/20)` },
            ] as Array<{ id: GroupTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-[#102A43] border border-slate-200'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={tr('Cari nama / ID Card...', '搜索姓名 / 工号...')}
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
            />
          </div>
          <select
            value={skillFilter}
            onChange={(e) =>
              setSkillFilter(e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as OrgSkillLevel))
            }
            aria-label={tr('Filter tingkatan skill', '筛选技能等级')}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
          >
            <option value="ALL">{tr('Semua Skill (1–5)', '全部技能 (1–5级)')}</option>
            <option value="1">{tr('Skill Level 1', '技能 1 级')}</option>
            <option value="2">{tr('Skill Level 2', '技能 2 级')}</option>
            <option value="3">{tr('Skill Level 3', '技能 3 级')}</option>
            <option value="4">{tr('Skill Level 4', '技能 4 级')}</option>
            <option value="5">{tr('Skill Level 5', '技能 5 级')}</option>
          </select>
        </div>
      </div>

      {/* Section 1: Jajaran Pimpinan & Admin Statistik */}
      {(activeTab === 'ALL' || activeTab === 'PIMPINAN') && (
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-[#102A43]">
                {tr(
                  '1–4. Pimpinan & Dukungan Statistik Divisi QM-GP',
                  '1–4. QM-GP 部门管理层与统计支持'
                )}
              </h3>
              <p className="text-[11px] text-slate-500">
                {tr('Supervisor', '主管')} · {tr('Admin Statistik', '统计文员')} ({stats.adminStatCount}/3) · {tr('Foreman', '班组长')} · {tr('Wakil Foreman', '副班组长')}
              </p>
            </div>
            {canManageOrg && (
              <button
                type="button"
                onClick={() => openCreateModal('PIMPINAN', 'Supervisor')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#102A43] hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tr('Tambah Pimpinan / Admin', '添加管理/统计人员')}</span>
              </button>
            )}
          </div>

          <div className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
              {ORG_LEADERSHIP_POSITIONS.map((pos) => {
                const slotMembers = leadershipMembers.filter((m) => m.position === pos);
                return (
                  <div
                    key={pos}
                    className="border border-slate-200 rounded-lg p-3 bg-slate-50/40 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <span className="text-xs font-bold text-[#102A43]">
                        {orgPositionLabel(pos)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {pos === 'Admin Statistik'
                          ? `${slotMembers.length} / ${MAX_ADMIN_STATISTIK} ${tr('org', '人')}`
                          : `${slotMembers.length} ${tr('org', '人')}`}
                      </span>
                    </div>

                    {slotMembers.length === 0 ? (
                      <div className="py-4 text-center space-y-2">
                        <p className="text-[11px] text-slate-400">
                          {tr('Belum diisi', '暂未配置')}
                        </p>
                        {canManageOrg && (
                          <button
                            type="button"
                            onClick={() => openCreateModal('PIMPINAN', pos)}
                            className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                          >
                            + {tr(`Isi ${pos}`, `添加${orgPositionLabel(pos)}`)}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {slotMembers.map((member) => (
                          <MemberCompactRow
                            key={member.id || member.idCardNumber}
                            member={member}
                            canEdit={canManageOrg}
                            canDelete={canDelete}
                            onEdit={() => openEditModal(member)}
                            onDelete={() => setDeleteTarget(member)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Section 1b: Cadangan Keahlian & Karyawan Multitalenta */}
      {(activeTab === 'ALL' ||
        activeTab === 'CADANGAN KEAHLIAN' ||
        activeTab === 'KARYAWAN MULTITALENTA') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(activeTab === 'ALL' || activeTab === 'CADANGAN KEAHLIAN') && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#102A43]">
                      {groupUnitLabel('CADANGAN KEAHLIAN')}
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {tr(`Kuota: ${stats.cadanganCount} / 1 orang`, `编制：${stats.cadanganCount} / 1 人`)}
                    </p>
                  </div>
                </div>
                {canManageOrg && stats.cadanganCount < MAX_CADANGAN_KEAHLIAN && (
                  <button
                    type="button"
                    onClick={() => openCreateModal('CADANGAN KEAHLIAN', 'Cadangan Keahlian')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-300 bg-white text-xs font-medium text-[#102A43] hover:bg-amber-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr('Tambah', '添加')}</span>
                  </button>
                )}
              </div>
              <div className="p-3 space-y-2">
                {cadanganMembers.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    {tr('Belum ada personel Cadangan Keahlian.', '暂无技能储备人员。')}
                  </p>
                ) : (
                  cadanganMembers.map((m) => (
                    <MemberCompactRow
                      key={m.id || m.idCardNumber}
                      member={m}
                      canEdit={canManageOrg}
                      canDelete={canDelete}
                      onEdit={() => openEditModal(m)}
                      onDelete={() => setDeleteTarget(m)}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {(activeTab === 'ALL' || activeTab === 'KARYAWAN MULTITALENTA') && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="bg-teal-50 border-b border-teal-200 px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-700" />
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#102A43]">
                      {groupUnitLabel('KARYAWAN MULTITALENTA')}
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {tr(`Terdaftar: ${stats.multitalentaCount} orang`, `已登记：${stats.multitalentaCount} 人`)}
                    </p>
                  </div>
                </div>
                {canManageOrg && (
                  <button
                    type="button"
                    onClick={() => openCreateModal('KARYAWAN MULTITALENTA', 'Karyawan Multitalenta')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-teal-300 bg-white text-xs font-medium text-[#102A43] hover:bg-teal-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr('Tambah', '添加')}</span>
                  </button>
                )}
              </div>
              <div className="p-3 space-y-2">
                {multitalentaMembers.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    {tr('Belum ada Karyawan Multitalenta.', '暂无多能工人员。')}
                  </p>
                ) : (
                  multitalentaMembers.map((m) => (
                    <MemberCompactRow
                      key={m.id || m.idCardNumber}
                      member={m}
                      canEdit={canManageOrg}
                      canDelete={canDelete}
                      onEdit={() => openEditModal(m)}
                      onDelete={() => setDeleteTarget(m)}
                    />
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section 2: Grup Operasional (GRUP A, GRUP B, GRUP C) */}
      <div className="space-y-4">
        {ORG_OPERATIONAL_GROUPS.filter(
          (grp) => activeTab === 'ALL' || activeTab === grp
        ).map((grp) => {
          const allGroupMembers = members.filter((m) => m.groupUnit === grp);
          const anggotaTotalCount = allGroupMembers.filter((m) => m.position === 'Anggota').length;
          const visibleGroupMembers = filteredMembers.filter((m) => m.groupUnit === grp);
          const pjMembers = visibleGroupMembers.filter((m) => m.position === 'Penanggung Jawab');
          const wpjMembers = visibleGroupMembers.filter(
            (m) => m.position === 'Wakil Penanggung Jawab'
          );
          const regularMembers = visibleGroupMembers.filter((m) => m.position === 'Anggota');
          const isGroupFull = anggotaTotalCount >= MAX_EMPLOYEES_PER_GROUP;

          return (
            <div key={grp} className="border border-slate-200 rounded-lg overflow-hidden">
              {/* Group Header */}
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <h3 className="font-display font-bold text-sm sm:text-base text-[#102A43]">
                    {groupUnitLabel(grp)}
                  </h3>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isGroupFull ? 'text-amber-700' : 'text-slate-600'
                    }`}
                  >
                    {tr('Anggota', '成员')}: {anggotaTotalCount} / {MAX_EMPLOYEES_PER_GROUP}{' '}
                    {tr('orang', '人')}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {tr('PJ', '负责人')}:{' '}
                    {allGroupMembers.filter((m) => m.position === 'Penanggung Jawab').length}/1 ·{' '}
                    {tr('Wakil PJ', '副负责人')}:{' '}
                    {allGroupMembers.filter((m) => m.position === 'Wakil Penanggung Jawab').length}/1
                  </span>
                </div>

                {canManageOrg && (
                  <button
                    type="button"
                    disabled={isGroupFull}
                    onClick={() => openCreateModal(grp, 'Anggota')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#102A43] hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {isGroupFull
                        ? tr(`${grp} Penuh (20/20)`, `${groupUnitLabel(grp)} 已满 (20/20)`)
                        : tr(`Tambah ke ${grp}`, `添加至 ${groupUnitLabel(grp)}`)}
                    </span>
                  </button>
                )}
              </div>

              <div className="p-4 space-y-4">
                {/* Penanggung Jawab & Wakil Penanggung Jawab Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/40 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#102A43]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#2563A6]" />
                        <span>
                          {tr(`Penanggung Jawab ${grp}`, `${groupUnitLabel(grp)} 负责人`)}
                        </span>
                      </span>
                      {canManageOrg && pjMembers.length === 0 && (
                        <button
                          type="button"
                          onClick={() => openCreateModal(grp, 'Penanggung Jawab')}
                          className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                        >
                          + {tr('Tetapkan', '指定')}
                        </button>
                      )}
                    </div>
                    {pjMembers.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-2">
                        {tr(
                          `Belum ada Penanggung Jawab untuk ${grp}.`,
                          `${groupUnitLabel(grp)} 暂未指定负责人。`
                        )}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {pjMembers.map((m) => (
                          <MemberCompactRow
                            key={m.id || m.idCardNumber}
                            member={m}
                            canEdit={canManageOrg}
                            canDelete={canDelete}
                            onEdit={() => openEditModal(m)}
                            onDelete={() => setDeleteTarget(m)}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/40 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#102A43]">
                        <UserCheck className="w-3.5 h-3.5 text-[#2563A6]" />
                        <span>
                          {tr(`Wakil Penanggung Jawab ${grp}`, `${groupUnitLabel(grp)} 副负责人`)}
                        </span>
                      </span>
                      {canManageOrg && wpjMembers.length === 0 && (
                        <button
                          type="button"
                          onClick={() => openCreateModal(grp, 'Wakil Penanggung Jawab')}
                          className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                        >
                          + {tr('Tetapkan', '指定')}
                        </button>
                      )}
                    </div>
                    {wpjMembers.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-2">
                        {tr(
                          `Belum ada Wakil Penanggung Jawab untuk ${grp}.`,
                          `${groupUnitLabel(grp)} 暂未指定副负责人。`
                        )}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {wpjMembers.map((m) => (
                          <MemberCompactRow
                            key={m.id || m.idCardNumber}
                            member={m}
                            canEdit={canManageOrg}
                            canDelete={canDelete}
                            onEdit={() => openEditModal(m)}
                            onDelete={() => setDeleteTarget(m)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Anggota Karyawan Table/Grid */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-600">
                      {tr('Daftar Anggota Karyawan', '班组成员名单')} ({regularMembers.length})
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {tr(
                        'ID Card · Foto · Tingkatan Skill 1–5',
                        '工号 · 照片 · 技能等级 1–5'
                      )}
                    </span>
                  </div>

                  {regularMembers.length === 0 ? (
                    <div className="border border-dashed border-slate-200 rounded-lg p-5 text-center bg-slate-50/50">
                      <p className="text-xs text-slate-500">
                        {allGroupMembers.length === 0
                          ? tr(
                              `Belum ada anggota karyawan terdaftar di ${grp}.`,
                              `${groupUnitLabel(grp)} 暂无已登记员工。`
                            )
                          : tr(
                              'Tidak ada anggota yang sesuai dengan pencarian / filter skill.',
                              '未找到符合搜索或技能筛选条件的成员。'
                            )}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {regularMembers.map((m) => (
                        <MemberCompactRow
                          key={m.id || m.idCardNumber}
                          member={m}
                          canEdit={canManageOrg}
                          canDelete={canDelete}
                          onEdit={() => openEditModal(m)}
                          onDelete={() => setDeleteTarget(m)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      </div>
      )}

      {/* Add / Edit Member Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-5 sm:p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {form.id
                    ? tr('Edit Personel & Tingkatan Skill', '编辑人员信息与技能等级')
                    : tr('Tambah Personel Struktur QM-GP', '添加 QM-GP 组织成员')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr(
                    'Lengkapi nomor ID Card, foto profil, dan tingkatan skill 1–5 oleh Administrator / Administrator Grup.',
                    '请由管理员完善工号、头像及 1–5 级技能评定。'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={tr('Tutup modal', '关闭弹窗')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              {/* Photo Upload + Preview */}
              <div className="flex items-center gap-4">
                <MemberAvatar name={form.fullName || 'QM GP'} photoUrl={form.photoUrl} size="lg" />
                <div className="space-y-1.5">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102A43] hover:bg-slate-50 cursor-pointer min-h-[40px]">
                    <ImagePlus className="w-4 h-4 text-[#2563A6]" />
                    <span>
                      {compressingPhoto
                        ? tr('Memproses Foto...', '处理照片中...')
                        : tr('Upload Foto Karyawan', '上传员工照片')}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                      disabled={compressingPhoto || saving}
                    />
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-slate-400">
                      {tr(
                        'Otomatis dikompresi agar ringan di server.',
                        '自动压缩以减轻服务器存储负担。'
                      )}
                    </span>
                    {form.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, photoUrl: '' }))}
                        className="text-[11px] font-medium text-red-600 hover:underline cursor-pointer"
                      >
                        {tr('Hapus Foto', '移除照片')}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    {tr('Nama Lengkap *', '姓名 *')}
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.fullName}
                    onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder={tr('Contoh: Ahmad Hidayat', '例如：张三')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    {tr('Nomor ID Card *', '工号 / ID 卡号 *')}
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={form.idCardNumber}
                    onChange={(e) => setForm((p) => ({ ...p, idCardNumber: e.target.value }))}
                    placeholder={tr('Contoh: TTRI-QM-014', '例如：TTRI-QM-014')}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg min-h-[42px]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    {tr('Unit / Grup *', '所属部门/班组 *')}
                  </span>
                  <select
                    value={form.groupUnit}
                    onChange={(e) => handleGroupUnitChange(e.target.value as OrgGroupUnit)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                  >
                    <option value="PIMPINAN">{groupUnitLabel('PIMPINAN')}</option>
                    <option value="CADANGAN KEAHLIAN">
                      {tr('Cadangan Keahlian', '技能储备')} ({stats.cadanganCount}/1)
                    </option>
                    <option value="KARYAWAN MULTITALENTA">
                      {tr('Karyawan Multitalenta', '多能工 / 复合人才')} ({stats.multitalentaCount})
                    </option>
                    <option value="GRUP A">
                      {groupUnitLabel('GRUP A')} ({stats.groupAnggotaCounts['GRUP A']}/{MAX_EMPLOYEES_PER_GROUP})
                    </option>
                    <option value="GRUP B">
                      {groupUnitLabel('GRUP B')} ({stats.groupAnggotaCounts['GRUP B']}/{MAX_EMPLOYEES_PER_GROUP})
                    </option>
                    <option value="GRUP C">
                      {groupUnitLabel('GRUP C')} ({stats.groupAnggotaCounts['GRUP C']}/{MAX_EMPLOYEES_PER_GROUP})
                    </option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    {tr('Jabatan / Peran *', '职位 / 岗位 *')}
                  </span>
                  <select
                    value={form.position}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, position: e.target.value as OrgPosition }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                  >
                    {availablePositions.map((pos) => (
                      <option key={pos} value={pos}>
                        {orgPositionLabel(pos)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Skill Level 1 - 5 Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    {tr('Tingkatan Skill (1–5) *', '技能等级 (1–5 级) *')}
                  </span>
                  <span className="text-xs font-semibold text-[#2563A6]">
                    {orgSkillLabel(form.skillLevel, ORG_SKILL_LABELS[form.skillLevel])}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {([1, 2, 3, 4, 5] as OrgSkillLevel[]).map((lvl) => {
                    const selected = form.skillLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, skillLevel: lvl }))}
                        className={`py-2.5 px-2 rounded-lg border text-center transition-colors cursor-pointer min-h-[44px] ${
                          selected
                            ? 'bg-[#102A43] border-[#102A43] text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-mono text-sm font-bold tabular-nums">{lvl}</div>
                        <div className="text-[10px] opacity-85 truncate">
                          {tr(
                            SKILL_SHORT_LABELS[lvl],
                            lvl === 1
                              ? '初级'
                              : lvl === 2
                              ? '辅导'
                              : lvl === 3
                              ? '独立'
                              : lvl === 4
                              ? '熟练'
                              : '专家'
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  {tr(
                    'Catatan Kompetensi / Area Tugas (Opsional)',
                    '能力备注 / 负责区域（选填）'
                  )}
                </span>
                <input
                  type="text"
                  maxLength={300}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder={tr(
                    'Contoh: Sertifikasi inspeksi Baja Balok & G6/G7',
                    '例如：型钢检验资质及 G6/G7 区域负责人'
                  )}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[42px] cursor-pointer"
                >
                  {tr('Batal', '取消')}
                </button>
                <button
                  type="submit"
                  disabled={saving || compressingPhoto}
                  className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1a3a5c] disabled:opacity-50 min-h-[42px] cursor-pointer"
                >
                  {saving
                    ? tr('Menyimpan...', '保存中...')
                    : form.id
                    ? tr('Simpan Perubahan', '保存修改')
                    : tr('Simpan Personel', '保存人员')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal (Administrator Only) */}
      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={tr('Hapus Data Personel QM-GP', '删除 QM-GP 人员档案')}
        itemLabel={
          deleteTarget
            ? `${deleteTarget.fullName} (${deleteTarget.idCardNumber} · ${groupUnitLabel(deleteTarget.groupUnit)})`
            : ''
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}

function SummaryCell({
  label,
  value,
  sub,
  warn,
}: {
  label: string;
  value: string;
  sub: string;
  warn?: boolean;
}) {
  return (
    <div className="p-3">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div
        className={`font-mono text-base font-bold tabular-nums mt-0.5 ${
          warn ? 'text-amber-700' : 'text-[#102A43]'
        }`}
      >
        {value}
      </div>
      <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>
    </div>
  );
}

function MemberAvatar({
  name,
  photoUrl,
  size = 'md',
}: {
  name: string;
  photoUrl?: string;
  size?: 'md' | 'lg';
}) {
  const [imgError, setImgError] = useState(false);
  const dim = size === 'lg' ? 'w-16 h-16 text-base' : 'w-11 h-11 text-xs';

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={`Foto ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dim} rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-lg bg-[#102A43] text-white font-display font-bold flex items-center justify-center shrink-0 border border-slate-200`}
    >
      {getInitials(name)}
    </div>
  );
}

function MemberCompactRow({
  member,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  member: OrgMember;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { tr, orgPositionLabel } = useLanguage();
  const skill = Math.min(5, Math.max(1, Number(member.skillLevel) || 1)) as OrgSkillLevel;
  const skillShort = tr(
    SKILL_SHORT_LABELS[skill],
    skill === 1
      ? '初级'
      : skill === 2
      ? '辅导'
      : skill === 3
      ? '独立'
      : skill === 4
      ? '熟练'
      : '专家'
  );

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-start justify-between gap-2.5">
      <div className="flex items-start gap-2.5 min-w-0">
        <MemberAvatar name={member.fullName} photoUrl={member.photoUrl} />
        <div className="min-w-0 space-y-1">
          <div className="text-xs sm:text-sm font-bold text-[#102A43] truncate">
            {member.fullName}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
            <span className="font-medium">{orgPositionLabel(member.position)}</span>
            <span className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700">
              <CreditCard className="w-3 h-3 text-slate-400" />
              {member.idCardNumber}
            </span>
          </div>

          {/* Skill Level 1 - 5 Bar */}
          <div className="flex items-center gap-2 pt-0.5">
            <div
              className="flex items-center gap-0.5"
              aria-label={tr(`Skill level ${skill} dari 5`, `技能等级 ${skill}/5`)}
            >
              {[1, 2, 3, 4, 5].map((step) => (
                <span
                  key={step}
                  className={`w-3.5 h-1.5 rounded-xs ${
                    step <= skill ? 'bg-[#2563A6]' : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#102A43] tabular-nums">
              <Award className="w-3 h-3 text-[#2563A6]" />
              {tr('Skill', '技能')} {skill}/5 ({skillShort})
            </span>
          </div>

          {member.notes && (
            <p className="text-[11px] text-slate-400 truncate">{member.notes}</p>
          )}
        </div>
      </div>

      {(canEdit || canDelete) && (
        <div className="flex items-center gap-1 shrink-0">
          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              title={tr('Edit data / ubah level skill', '编辑资料 / 修改技能等级')}
              aria-label={`${tr('Edit', '编辑')} ${member.fullName}`}
              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-[#102A43] cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              title={tr('Hapus anggota', '删除成员')}
              aria-label={`${tr('Hapus', '删除')} ${member.fullName}`}
              className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
