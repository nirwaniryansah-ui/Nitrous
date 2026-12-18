import React, { useMemo, useState } from 'react';
import {
  Award,
  CreditCard,
  Edit3,
  ImagePlus,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  compressProfilePhotoToDataUrl,
  deleteCollectionRecord,
  saveOrgMember,
} from '../lib/dbService';
import {
  MAX_ADMIN_STATISTIK,
  MAX_EMPLOYEES_PER_GROUP,
  ORG_LEADERSHIP_POSITIONS,
  ORG_OPERATIONAL_GROUPS,
  ORG_OPERATIONAL_POSITIONS,
  ORG_SKILL_LABELS,
  ORG_ID,
  type OrgGroupUnit,
  type OrgMember,
  type OrgPosition,
  type OrgSkillLevel,
} from '../types/qmgp';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface OrgStructureSectionProps {
  members: OrgMember[];
  onRefresh: () => Promise<void>;
}

type GroupTab = 'ALL' | 'PIMPINAN' | 'GRUP A' | 'GRUP B' | 'GRUP C';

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
  'Admin Statistik': 2,
  Foreman: 3,
  'Wakil Foreman': 4,
  'Penanggung Jawab': 5,
  'Wakil Penanggung Jawab': 6,
  Anggota: 7,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'QM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function OrgStructureSection({ members, onRefresh }: OrgStructureSectionProps) {
  const { profile, permissions } = useAuth();
  const canManageOrg = permissions.canManageSettings || permissions.canEvaluateInspection;
  const canDelete = permissions.canDeleteRecords;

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
    const adminStatCount = members.filter((m) => m.position === 'Admin Statistik').length;
    const supervisorCount = members.filter((m) => m.position === 'Supervisor').length;
    const foremanCount = members.filter(
      (m) => m.position === 'Foreman' || m.position === 'Wakil Foreman'
    ).length;
    const groupCounts: Record<'GRUP A' | 'GRUP B' | 'GRUP C', number> = {
      'GRUP A': members.filter((m) => m.groupUnit === 'GRUP A').length,
      'GRUP B': members.filter((m) => m.groupUnit === 'GRUP B').length,
      'GRUP C': members.filter((m) => m.groupUnit === 'GRUP C').length,
    };
    return {
      total: members.length,
      adminStatCount,
      supervisorCount,
      foremanCount,
      groupCounts,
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

  const openCreateModal = (presetGroup?: OrgGroupUnit, presetPosition?: OrgPosition) => {
    const groupUnit: OrgGroupUnit = presetGroup || 'GRUP A';
    const defaultPos: OrgPosition =
      presetPosition || (groupUnit === 'PIMPINAN' ? 'Supervisor' : 'Anggota');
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
    const validPositions =
      nextUnit === 'PIMPINAN' ? ORG_LEADERSHIP_POSITIONS : ORG_OPERATIONAL_POSITIONS;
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

  const availablePositions =
    form.groupUnit === 'PIMPINAN' ? ORG_LEADERSHIP_POSITIONS : ORG_OPERATIONAL_POSITIONS;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2563A6]">
            <Users className="w-4 h-4" />
            <span>STRUKTUR ORGANISASI DIVISI QM-GP · PT. TTRI</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#102A43] mt-1">
            Struktur Personel, Grup Operasional & Matriks Skill (1–5)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Supervisor, Admin Statistik (maks. 3 orang), Foreman, Wakil Foreman, serta Grup A, Grup B, dan Grup C (maks. 20 karyawan/grup).
          </p>
        </div>

        {canManageOrg && (
          <button
            type="button"
            onClick={() => openCreateModal('GRUP A', 'Anggota')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] text-white text-xs sm:text-sm font-semibold hover:bg-[#1a3a5c] transition-colors min-h-[42px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Personel QM-GP</span>
          </button>
        )}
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
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/60">
        <SummaryCell
          label="Total Personel"
          value={`${stats.total}`}
          sub="Terdaftar di QM-GP"
        />
        <SummaryCell
          label="Supervisor"
          value={`${stats.supervisorCount}`}
          sub="Pimpinan Divisi"
        />
        <SummaryCell
          label="Admin Statistik"
          value={`${stats.adminStatCount} / ${MAX_ADMIN_STATISTIK}`}
          sub="Kuota 3 orang"
          warn={stats.adminStatCount >= MAX_ADMIN_STATISTIK}
        />
        {ORG_OPERATIONAL_GROUPS.map((grp) => (
          <SummaryCell
            key={grp}
            label={grp}
            value={`${stats.groupCounts[grp]} / ${MAX_EMPLOYEES_PER_GROUP}`}
            sub="Maks. 20 karyawan"
            warn={stats.groupCounts[grp] >= MAX_EMPLOYEES_PER_GROUP}
          />
        ))}
      </div>

      {/* Filter & Navigation Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'ALL', label: 'Semua Struktur' },
              { id: 'PIMPINAN', label: 'Pimpinan & Statistik' },
              { id: 'GRUP A', label: `GRUP A (${stats.groupCounts['GRUP A']}/20)` },
              { id: 'GRUP B', label: `GRUP B (${stats.groupCounts['GRUP B']}/20)` },
              { id: 'GRUP C', label: `GRUP C (${stats.groupCounts['GRUP C']}/20)` },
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
              placeholder="Cari nama / ID Card..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
            />
          </div>
          <select
            value={skillFilter}
            onChange={(e) =>
              setSkillFilter(e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as OrgSkillLevel))
            }
            aria-label="Filter tingkatan skill"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
          >
            <option value="ALL">Semua Skill (1–5)</option>
            <option value="1">Skill Level 1</option>
            <option value="2">Skill Level 2</option>
            <option value="3">Skill Level 3</option>
            <option value="4">Skill Level 4</option>
            <option value="5">Skill Level 5</option>
          </select>
        </div>
      </div>

      {/* Section 1: Jajaran Pimpinan & Admin Statistik */}
      {(activeTab === 'ALL' || activeTab === 'PIMPINAN') && (
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-[#102A43]">
                1–4. Pimpinan & Dukungan Statistik Divisi QM-GP
              </h3>
              <p className="text-[11px] text-slate-500">
                Supervisor · Admin Statistik ({stats.adminStatCount}/3 orang) · Foreman · Wakil Foreman
              </p>
            </div>
            {canManageOrg && (
              <button
                type="button"
                onClick={() => openCreateModal('PIMPINAN', 'Supervisor')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-[#102A43] hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Pimpinan / Admin</span>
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
                      <span className="text-xs font-bold text-[#102A43]">{pos}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {pos === 'Admin Statistik'
                          ? `${slotMembers.length} / ${MAX_ADMIN_STATISTIK} org`
                          : `${slotMembers.length} org`}
                      </span>
                    </div>

                    {slotMembers.length === 0 ? (
                      <div className="py-4 text-center space-y-2">
                        <p className="text-[11px] text-slate-400">Belum diisi</p>
                        {canManageOrg && (
                          <button
                            type="button"
                            onClick={() => openCreateModal('PIMPINAN', pos)}
                            className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                          >
                            + Isi {pos}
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

      {/* Section 2: Grup Operasional (GRUP A, GRUP B, GRUP C) */}
      <div className="space-y-4">
        {ORG_OPERATIONAL_GROUPS.filter(
          (grp) => activeTab === 'ALL' || activeTab === grp
        ).map((grp) => {
          const allGroupMembers = members.filter((m) => m.groupUnit === grp);
          const groupTotalCount = allGroupMembers.length;
          const visibleGroupMembers = filteredMembers.filter((m) => m.groupUnit === grp);
          const pjMembers = visibleGroupMembers.filter((m) => m.position === 'Penanggung Jawab');
          const wpjMembers = visibleGroupMembers.filter(
            (m) => m.position === 'Wakil Penanggung Jawab'
          );
          const regularMembers = visibleGroupMembers.filter((m) => m.position === 'Anggota');
          const isGroupFull = groupTotalCount >= MAX_EMPLOYEES_PER_GROUP;

          return (
            <div key={grp} className="border border-slate-200 rounded-lg overflow-hidden">
              {/* Group Header */}
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <h3 className="font-display font-bold text-sm sm:text-base text-[#102A43]">
                    {grp}
                  </h3>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isGroupFull ? 'text-amber-700' : 'text-slate-600'
                    }`}
                  >
                    Kapasitas: {groupTotalCount} / {MAX_EMPLOYEES_PER_GROUP} Karyawan
                  </span>
                  <span className="text-[11px] text-slate-500">
                    PJ: {allGroupMembers.filter((m) => m.position === 'Penanggung Jawab').length} · Wakil PJ:{' '}
                    {allGroupMembers.filter((m) => m.position === 'Wakil Penanggung Jawab').length}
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
                    <span>{isGroupFull ? `${grp} Penuh (20/20)` : `Tambah ke ${grp}`}</span>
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
                        <span>Penanggung Jawab {grp}</span>
                      </span>
                      {canManageOrg && !isGroupFull && (
                        <button
                          type="button"
                          onClick={() => openCreateModal(grp, 'Penanggung Jawab')}
                          className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                        >
                          + Tetapkan
                        </button>
                      )}
                    </div>
                    {pjMembers.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-2">
                        Belum ada Penanggung Jawab untuk {grp}.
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
                        <span>Wakil Penanggung Jawab {grp}</span>
                      </span>
                      {canManageOrg && !isGroupFull && (
                        <button
                          type="button"
                          onClick={() => openCreateModal(grp, 'Wakil Penanggung Jawab')}
                          className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                        >
                          + Tetapkan
                        </button>
                      )}
                    </div>
                    {wpjMembers.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-2">
                        Belum ada Wakil Penanggung Jawab untuk {grp}.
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
                      Daftar Anggota Karyawan ({regularMembers.length})
                    </span>
                    <span className="text-[11px] text-slate-400">
                      ID Card · Foto · Tingkatan Skill 1–5
                    </span>
                  </div>

                  {regularMembers.length === 0 ? (
                    <div className="border border-dashed border-slate-200 rounded-lg p-5 text-center bg-slate-50/50">
                      <p className="text-xs text-slate-500">
                        {allGroupMembers.length === 0
                          ? `Belum ada anggota karyawan terdaftar di ${grp}.`
                          : 'Tidak ada anggota yang sesuai dengan pencarian / filter skill.'}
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

      {/* Add / Edit Member Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-5 sm:p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {form.id ? 'Edit Personel & Tingkatan Skill' : 'Tambah Personel Struktur QM-GP'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lengkapi nomor ID Card, foto profil, dan tingkatan skill 1–5 oleh Administrator / Administrator Grup.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Tutup modal"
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
                    <span>{compressingPhoto ? 'Memproses Foto...' : 'Upload Foto Karyawan'}</span>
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
                      Otomatis dikompresi agar ringan di server.
                    </span>
                    {form.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, photoUrl: '' }))}
                        className="text-[11px] font-medium text-red-600 hover:underline cursor-pointer"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    Nama Lengkap *
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.fullName}
                    onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="Contoh: Ahmad Hidayat"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    Nomor ID Card *
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={form.idCardNumber}
                    onChange={(e) => setForm((p) => ({ ...p, idCardNumber: e.target.value }))}
                    placeholder="Contoh: TTRI-QM-014"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg min-h-[42px]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    Unit / Grup *
                  </span>
                  <select
                    value={form.groupUnit}
                    onChange={(e) => handleGroupUnitChange(e.target.value as OrgGroupUnit)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                  >
                    <option value="PIMPINAN">Pimpinan & Admin Statistik</option>
                    <option value="GRUP A">
                      GRUP A ({stats.groupCounts['GRUP A']}/{MAX_EMPLOYEES_PER_GROUP})
                    </option>
                    <option value="GRUP B">
                      GRUP B ({stats.groupCounts['GRUP B']}/{MAX_EMPLOYEES_PER_GROUP})
                    </option>
                    <option value="GRUP C">
                      GRUP C ({stats.groupCounts['GRUP C']}/{MAX_EMPLOYEES_PER_GROUP})
                    </option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    Jabatan / Peran *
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
                        {pos}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Skill Level 1 - 5 Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    Tingkatan Skill (1–5) *
                  </span>
                  <span className="text-xs font-semibold text-[#2563A6]">
                    {ORG_SKILL_LABELS[form.skillLevel]}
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
                          {SKILL_SHORT_LABELS[lvl]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  Catatan Kompetensi / Area Tugas (Opsional)
                </span>
                <input
                  type="text"
                  maxLength={300}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Contoh: Sertifikasi inspeksi Baja Balok & G6/G7"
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
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || compressingPhoto}
                  className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1a3a5c] disabled:opacity-50 min-h-[42px] cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : form.id ? 'Simpan Perubahan' : 'Simpan Personel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal (Administrator Only) */}
      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Personel QM-GP"
        itemLabel={
          deleteTarget
            ? `${deleteTarget.fullName} (${deleteTarget.idCardNumber} · ${deleteTarget.groupUnit})`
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
  const skill = Math.min(5, Math.max(1, Number(member.skillLevel) || 1)) as OrgSkillLevel;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-start justify-between gap-2.5">
      <div className="flex items-start gap-2.5 min-w-0">
        <MemberAvatar name={member.fullName} photoUrl={member.photoUrl} />
        <div className="min-w-0 space-y-1">
          <div className="text-xs sm:text-sm font-bold text-[#102A43] truncate">
            {member.fullName}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
            <span className="font-medium">{member.position}</span>
            <span className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700">
              <CreditCard className="w-3 h-3 text-slate-400" />
              {member.idCardNumber}
            </span>
          </div>

          {/* Skill Level 1 - 5 Bar */}
          <div className="flex items-center gap-2 pt-0.5">
            <div className="flex items-center gap-0.5" aria-label={`Skill level ${skill} dari 5`}>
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
              Skill {skill}/5 ({SKILL_SHORT_LABELS[skill]})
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
              title="Edit data / ubah level skill"
              aria-label={`Edit ${member.fullName}`}
              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-[#102A43] cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Hapus anggota"
              aria-label={`Hapus ${member.fullName}`}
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
