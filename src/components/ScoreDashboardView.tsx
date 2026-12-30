import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit3,
  HeartHandshake,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Plus,
  Presentation,
  Search,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  Upload,
  User,
  UserPlus,
  Users,
  Wrench,
  X,
  HeartPulse,
  Monitor,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  compressScorePhotoToDataUrl,
  createScoreRecord,
  deleteScoreRecord,
  updateScoreRecord,
} from '../lib/scoreService';
import {
  ORG_GROUP_UNITS,
  SCORE_AWARD_CATEGORIES,
  SCORE_JENIS_CATEGORIES,
  getScoreCategoryMeta,
  type OrgMember,
  type ScoreAwardCategory,
  type ScoreJenisCategory,
  type ScoreParticipant,
  type ScoreRecord,
  type ScoreSection,
  type ScoreSubCategory,
  type ScoreSubmissionType,
} from '../types/qmgp';
import { ScoreGroupProposalPanel } from './ScoreGroupProposalPanel';
import { ATTENDANCE_GROUPS, type AttendanceGroup } from '../lib/attendanceUtils';

export type ScoreTabMode = 'dashboard' | 'pengajuan' | 'jenis' | 'penghargaan';

interface ScoreDashboardViewProps {
  initialTab?: ScoreTabMode;
  records: ScoreRecord[];
  orgMembers: OrgMember[];
  onRefresh: () => Promise<void>;
  onOpenScreenSaver?: () => void;
  onChangeTab?: (tab: ScoreTabMode) => void;
}

function getLocalToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function renderJenisIcon(id: ScoreJenisCategory, className = 'w-4 h-4') {
  switch (id) {
    case 'perbaikan_teknis':
      return <Wrench className={className} />;
    case 'resiko_kesehatan':
      return <HeartPulse className={className} />;
    case 'resiko_keselamatan':
      return <ShieldAlert className={className} />;
    case 'manajemen_tetap':
      return <LayoutGrid className={className} />;
    case 'tanda_penanda':
      return <Tag className={className} />;
    case 'perhatian_perempuan':
      return <HeartHandshake className={className} />;
    case 'sop_visual':
      return <BookOpen className={className} />;
    default:
      return <Layers className={className} />;
  }
}

function renderAwardIcon(id: ScoreAwardCategory, className = 'w-4 h-4') {
  switch (id) {
    case 'saran_proyek':
      return <Award className={className} />;
    case 'ide_emas':
      return <Sparkles className={className} />;
    case 'perbaikan_unggulan':
      return <Trophy className={className} />;
    default:
      return <Trophy className={className} />;
  }
}

function getJenisAccent(id: ScoreJenisCategory): string {
  switch (id) {
    case 'perbaikan_teknis':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'resiko_kesehatan':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'resiko_keselamatan':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'manajemen_tetap':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'tanda_penanda':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'perhatian_perempuan':
      return 'bg-pink-50 text-pink-700 border-pink-200';
    case 'sop_visual':
      return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-200';
  }
}

function getAwardAccent(id: ScoreAwardCategory): string {
  switch (id) {
    case 'saran_proyek':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'ide_emas':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'perbaikan_unggulan':
      return 'bg-emerald-50 text-emerald-900 border-emerald-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

export function ScoreDashboardView({
  initialTab = 'dashboard',
  records,
  orgMembers,
  onRefresh,
  onOpenScreenSaver,
  onChangeTab,
}: ScoreDashboardViewProps) {
  const { profile, permissions } = useAuth();
  const { tr, isZh, groupUnitLabel } = useLanguage();

  const canWrite =
    permissions.canCreateNcr ||
    permissions.canManageSettings ||
    profile?.role === 'Sekretaris';
  const isAdmin = permissions.canManageSettings;

  const [activeTab, setActiveTab] = useState<ScoreTabMode>(initialTab);
  const [selectedJenisFilter, setSelectedJenisFilter] = useState<'ALL' | ScoreJenisCategory>('ALL');
  const [selectedAwardFilter, setSelectedAwardFilter] = useState<'ALL' | ScoreAwardCategory>('ALL');
  const [proposalGroupFilter, setProposalGroupFilter] = useState<AttendanceGroup | 'ALL'>('ALL');
  const [searchText, setSearchText] = useState('');

  // Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ScoreRecord | null>(null);
  const [previewRecord, setPreviewRecord] = useState<ScoreRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Sync tab when sidebar switches
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const switchTab = (next: ScoreTabMode) => {
    setActiveTab(next);
    onChangeTab?.(next);
  };

  // Counts & analytics
  const stats = useMemo(() => {
    const jenisList = records.filter((r) => r.section === 'JENIS');
    const awardList = records.filter((r) => r.section === 'PENGHARGAAN');
    const uniqueIds = new Set<string>();
    records.forEach((r) => {
      (r.participants || []).forEach((p) => {
        if (p.idCardNumber) uniqueIds.add(p.idCardNumber.trim().toLowerCase());
      });
    });

    const jenisCounts = new Map<ScoreJenisCategory, number>();
    SCORE_JENIS_CATEGORIES.forEach((c) => jenisCounts.set(c.id, 0));
    jenisList.forEach((r) => {
      jenisCounts.set(
        r.subCategory as ScoreJenisCategory,
        (jenisCounts.get(r.subCategory as ScoreJenisCategory) || 0) + 1
      );
    });

    const awardCounts = new Map<ScoreAwardCategory, number>();
    SCORE_AWARD_CATEGORIES.forEach((c) => awardCounts.set(c.id, 0));
    awardList.forEach((r) => {
      awardCounts.set(
        r.subCategory as ScoreAwardCategory,
        (awardCounts.get(r.subCategory as ScoreAwardCategory) || 0) + 1
      );
    });

    return {
      jenisList,
      awardList,
      uniqueParticipants: uniqueIds.size,
      jenisCounts,
      awardCounts,
    };
  }, [records]);

  const filteredJenis = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return stats.jenisList.filter((r) => {
      if (selectedJenisFilter !== 'ALL' && r.subCategory !== selectedJenisFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.participantSummary.toLowerCase().includes(q) ||
        (r.teamName || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q)
      );
    });
  }, [stats.jenisList, selectedJenisFilter, searchText]);

  const filteredAwards = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return stats.awardList.filter((r) => {
      if (selectedAwardFilter !== 'ALL' && r.subCategory !== selectedAwardFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.participantSummary.toLowerCase().includes(q) ||
        (r.teamName || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q)
      );
    });
  }, [stats.awardList, selectedAwardFilter, searchText]);

  // Preset form opener
  const [formPreset, setFormPreset] = useState<{
    section: ScoreSection;
    subCategory: ScoreSubCategory;
  }>({ section: 'JENIS', subCategory: 'perbaikan_teknis' });

  const openCreateForm = (section: ScoreSection, subCategory?: ScoreSubCategory) => {
    setEditingRecord(null);
    setFormPreset({
      section,
      subCategory:
        subCategory || (section === 'JENIS' ? 'perbaikan_teknis' : 'saran_proyek'),
    });
    setFormOpen(true);
    setActionMsg(null);
  };

  const openEditForm = (record: ScoreRecord) => {
    setEditingRecord(record);
    setFormPreset({
      section: record.section,
      subCategory: record.subCategory,
    });
    setFormOpen(true);
    setActionMsg(null);
  };

  const handleDelete = async (item: ScoreRecord) => {
    if (!item.id || !profile) return;
    try {
      await deleteScoreRecord(item.id, item.title, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      setConfirmDeleteId(null);
      setActionMsg({
        type: 'ok',
        text: tr(
          `Data SCORE "${item.title}" berhasil dihapus.`,
          `SCORE 记录“${item.title}”已删除。`
        ),
      });
      await onRefresh();
    } catch (err: any) {
      setActionMsg({
        type: 'err',
        text: err?.message || tr('Gagal menghapus data SCORE.', '删除 SCORE 记录失败。'),
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#102A43] via-[#163a5c] to-[#1d4f7a] text-white p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
            <Presentation className="w-4 h-4" />
            <span>
              {tr(
                'Program Inovasi & Penghargaan · Divisi QM-GP PT. TTRI',
                '持续改进创新与表彰计划 · PT. TTRI QM-GP 部门'
              )}
            </span>
          </div>
          <h2 className="font-display font-bold text-xl sm:text-2xl leading-tight">
            {tr('Dashboard SCORE (Jenis & Penghargaan)', 'SCORE 看板（类别与表彰）')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-200 max-w-2xl">
            {tr(
              'Dokumentasi lengkap 7 jenis perbaikan SCORE dan 3 kategori penghargaan beserta nama & nomor ID karyawan serta foto sebelum, sesudah, dan penerimaan penghargaan yang tersinkron ke Screen Saver.',
              '完整记录 7 大 SCORE 改善类别与 3 大表彰奖项，包含员工姓名与工号及改善前后与颁奖照片，并自动同步至屏保展示。'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenScreenSaver && (
            <button
              type="button"
              onClick={onOpenScreenSaver}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white cursor-pointer min-h-[38px]"
            >
              <Monitor className="w-3.5 h-3.5 text-sky-300" />
              <span>{tr('Lihat di Screen Saver', '屏保展示预览')}</span>
            </button>
          )}
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => openCreateForm('JENIS')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e538e] text-xs font-semibold text-white cursor-pointer min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tr('Tambah Jenis SCORE', '新增 SCORE 改善')}</span>
              </button>
              <button
                type="button"
                onClick={() => openCreateForm('PENGHARGAAN')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer min-h-[38px]"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>{tr('Tambah Penghargaan', '新增表彰奖项')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {actionMsg && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            actionMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{actionMsg.text}</span>
          <button
            type="button"
            onClick={() => setActionMsg(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#2563A6] flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              {tr('Total Proyek Jenis SCORE', 'SCORE 改善项目总数')}
            </div>
            <div className="font-display font-bold text-xl text-[#102A43] tabular-nums">
              {stats.jenisList.length}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              {tr('Total Penghargaan SCORE', 'SCORE 表彰奖项总数')}
            </div>
            <div className="font-display font-bold text-xl text-[#102A43] tabular-nums">
              {stats.awardList.length}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              {tr('Karyawan Terlibat (ID Unik)', '参与员工（唯一工号）')}
            </div>
            <div className="font-display font-bold text-xl text-[#102A43] tabular-nums">
              {stats.uniqueParticipants}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              {tr('Kategori Aktif', '涵盖分类数量')}
            </div>
            <div className="font-display font-bold text-sm sm:text-base text-[#102A43]">
              {tr('7 Jenis · 3 Penghargaan', '7 类别 · 3 奖项')}
            </div>
          </div>
        </div>
      </div>

      {/* Main Navigation Tabs + Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'dashboard' as ScoreTabMode, label: tr('Ringkasan Dashboard', '看板总览'), count: records.length },
            {
              id: 'pengajuan' as ScoreTabMode,
              label: tr('Pengajuan Proyek Grup', '各班组项目申报'),
              count: stats.jenisList.filter(
                (r) => r.approvalStatus === 'SUBMITTED' || r.approvalStatus === 'SECRETARY_VERIFIED'
              ).length,
            },
            { id: 'jenis' as ScoreTabMode, label: tr('1. Jenis SCORE (7)', '1. 改善类别 (7)'), count: stats.jenisList.length },
            { id: 'penghargaan' as ScoreTabMode, label: tr('2. Penghargaan (3)', '2. 表彰奖项 (3)'), count: stats.awardList.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#102A43] text-white'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                  activeTab === tab.id
                    ? 'bg-white/20 text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {activeTab !== 'dashboard' && activeTab !== 'pengajuan' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={tr('Cari judul, nama, atau ID...', '搜索标题、姓名或工号...')}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-[#2563A6]"
            />
          </div>
        )}
      </div>

      {/* TAB 1.5: PENGAJUAN PROYEK SCORE PER GRUP */}
      {activeTab === 'pengajuan' && (
        <ScoreGroupProposalPanel
          records={records}
          orgMembers={orgMembers}
          initialGroupFilter={proposalGroupFilter}
          onRefresh={onRefresh}
        />
      )}

      {/* TAB 1: DASHBOARD OVERVIEW */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Compact Per-Group Submission Summary */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-sm sm:text-base text-[#102A43]">
                  {tr('Pengajuan Proyek SCORE per Grup (Sebelum & Sesudah)', '各班组 SCORE 改善申报（改善前/后）')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Verifikasi bertingkat: Pengajuan Grup → Sekretaris Divisi → ACC Supervisor.',
                    '审批流程：班组提交 → 部门秘书核验 → 主管最终批准 (ACC)。'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProposalGroupFilter('ALL');
                  switchTab('pengajuan');
                }}
                className="text-xs font-semibold text-[#2563A6] hover:underline cursor-pointer"
              >
                {tr('Buka Dashboard Pengajuan →', '进入项目申报看板 →')}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {ATTENDANCE_GROUPS.map((g) => {
                const list = stats.jenisList.filter(
                  (r) => (r.groupUnit || '').trim().toUpperCase() === g
                );
                const pendingSec = list.filter((r) => r.approvalStatus === 'SUBMITTED').length;
                const pendingSpv = list.filter((r) => r.approvalStatus === 'SECRETARY_VERIFIED').length;
                const approved = list.filter((r) => !r.approvalStatus || r.approvalStatus === 'APPROVED').length;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setProposalGroupFilter(g);
                      switchTab('pengajuan');
                    }}
                    className="text-left rounded-lg border border-slate-200 bg-slate-50 hover:border-[#2563A6] hover:bg-sky-50/40 p-3 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-[#102A43]">{g}</span>
                      <span className="text-[11px] font-mono font-bold text-slate-700">{list.length}</span>
                    </div>
                    <div className="text-[10.5px] text-slate-600 space-y-0.5">
                      <div>{tr('Sekretaris:', '待秘书:')} <strong className="text-amber-700">{pendingSec}</strong> · {tr('SPV:', '待主管:')} <strong className="text-sky-700">{pendingSpv}</strong></div>
                      <div>{tr('ACC Final:', '已批准:')} <strong className="text-emerald-700">{approved}</strong></div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 7 Jenis Categories Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {tr('1. Jenis SCORE (7 Kategori Perbaikan)', '1. SCORE 改善类别（7 大分类）')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Setiap proyek menyertakan nama & nomor ID pengaju (individu/tim) serta foto sebelum & sesudah pelaksanaan.',
                    '每个项目均需包含申请人姓名及工号（个人或团队）以及改善前后对比照片。'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchTab('jenis')}
                className="text-xs font-semibold text-[#2563A6] hover:underline cursor-pointer"
              >
                {tr('Lihat semua Jenis →', '查看全部改善类别 →')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {SCORE_JENIS_CATEGORIES.map((cat) => {
                const count = stats.jenisCounts.get(cat.id) || 0;
                const latest = stats.jenisList.find((r) => r.subCategory === cat.id);
                return (
                  <div
                    key={cat.id}
                    className="bg-white border border-slate-200 hover:border-[#2563A6]/60 rounded-xl p-4 flex flex-col justify-between gap-3 transition-all shadow-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${getJenisAccent(
                            cat.id
                          )}`}
                        >
                          {renderJenisIcon(cat.id, 'w-4 h-4')}
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#102A43] font-mono text-xs font-bold tabular-nums">
                          {count} {tr('proyek', '项')}
                        </span>
                      </div>
                      <h4 className="font-display font-bold text-sm text-[#102A43] leading-snug">
                        {isZh ? cat.zhLabel : cat.label}
                      </h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-2">
                        {isZh ? cat.zhDescription : cat.description}
                      </p>
                    </div>

                    {latest ? (
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(latest)}
                        className="grid grid-cols-2 gap-1.5 rounded-lg overflow-hidden border border-slate-200 p-1 bg-slate-50 hover:bg-sky-50 cursor-pointer"
                      >
                        <div className="relative h-14 rounded overflow-hidden">
                          <img
                            src={latest.beforePhotoUrl}
                            alt={tr('Sebelum', '改善前')}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-0.5 left-0.5 px-1 py-0.2 rounded bg-slate-950/75 text-[9px] text-white font-semibold">
                            {tr('Sebelum', '前')}
                          </span>
                        </div>
                        <div className="relative h-14 rounded overflow-hidden">
                          <img
                            src={latest.afterPhotoUrl}
                            alt={tr('Sesudah', '改善后')}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-0.5 left-0.5 px-1 py-0.2 rounded bg-emerald-700/90 text-[9px] text-white font-semibold">
                            {tr('Sesudah', '后')}
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div className="h-[64px] rounded-lg border border-dashed border-slate-200 bg-slate-50/70 flex items-center justify-center text-[11px] text-slate-400">
                        {tr('Belum ada dokumentasi', '暂无改善记录')}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJenisFilter(cat.id);
                          switchTab('jenis');
                        }}
                        className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                      >
                        {tr('Buka Kategori', '进入类别')}
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openCreateForm('JENIS', cat.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-[#102A43] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{tr('Input', '录入')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3 Penghargaan Categories Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {tr('2. Penghargaan SCORE (3 Kategori Apresiasi)', '2. SCORE 表彰奖项（3 大奖项）')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Wajib menyertakan nama & nomor ID penerima, dokumentasi karya sebelum & sesudah, serta foto penerimaan penghargaan.',
                    '需包含获奖者姓名与工号、改善前后作品对比照及颁奖仪式照片。'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchTab('penghargaan')}
                className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
              >
                {tr('Lihat semua Penghargaan →', '查看全部表彰奖项 →')}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SCORE_AWARD_CATEGORIES.map((cat) => {
                const count = stats.awardCounts.get(cat.id) || 0;
                const latest = stats.awardList.find((r) => r.subCategory === cat.id);
                return (
                  <div
                    key={cat.id}
                    className="bg-white border border-slate-200 hover:border-amber-400/70 rounded-xl p-4 flex flex-col justify-between gap-3 transition-all shadow-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${getAwardAccent(
                            cat.id
                          )}`}
                        >
                          {renderAwardIcon(cat.id, 'w-5 h-5')}
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-mono text-xs font-bold tabular-nums">
                          {count} {tr('penghargaan', '项')}
                        </span>
                      </div>
                      <h4 className="font-display font-bold text-sm text-[#102A43] leading-snug">
                        {isZh ? cat.zhLabel : cat.label}
                      </h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-2">
                        {isZh ? cat.zhDescription : cat.description}
                      </p>
                    </div>

                    {latest ? (
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(latest)}
                        className="grid grid-cols-3 gap-1.5 rounded-lg overflow-hidden border border-amber-200/80 p-1 bg-amber-50/40 hover:bg-amber-50 cursor-pointer"
                      >
                        <div className="relative h-14 rounded overflow-hidden">
                          <img src={latest.beforePhotoUrl} alt="" className="w-full h-full object-cover" />
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-slate-950/75 text-[8px] text-white font-semibold">
                            {tr('Sebelum', '前')}
                          </span>
                        </div>
                        <div className="relative h-14 rounded overflow-hidden">
                          <img src={latest.afterPhotoUrl} alt="" className="w-full h-full object-cover" />
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-emerald-700/90 text-[8px] text-white font-semibold">
                            {tr('Sesudah', '后')}
                          </span>
                        </div>
                        <div className="relative h-14 rounded overflow-hidden">
                          <img
                            src={latest.awardPhotoUrl || latest.afterPhotoUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-amber-600/90 text-[8px] text-white font-semibold">
                            {tr('Penghargaan', '颁奖')}
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div className="h-[64px] rounded-lg border border-dashed border-amber-200 bg-amber-50/30 flex items-center justify-center text-[11px] text-amber-700/70">
                        {tr('Belum ada penghargaan tercatat', '暂无表彰记录')}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAwardFilter(cat.id);
                          switchTab('penghargaan');
                        }}
                        className="text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                      >
                        {tr('Buka Kategori', '进入奖项')}
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openCreateForm('PENGHARGAAN', cat.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-[11px] font-semibold text-amber-900 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{tr('Input', '录入')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Latest Showcase Feed */}
          <section className="space-y-3">
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {tr('Dokumentasi SCORE Terbaru', '最新 SCORE 记录展示')}
            </h3>
            {records.length === 0 ? (
              <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-2">
                <Presentation className="w-8 h-8 mx-auto text-slate-300" />
                <div className="text-sm font-bold text-[#102A43]">
                  {tr('Belum ada proyek atau penghargaan SCORE', '尚未录入 SCORE 改善项目或表彰记录')}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {canWrite
                    ? tr(
                        'Klik tombol "Tambah Jenis SCORE" atau "Tambah Penghargaan" untuk mulai mendokumentasikan proyek beserta foto sebelum, sesudah, dan penerimaan penghargaan.',
                        '请点击上方“新增 SCORE 改善”或“新增表彰奖项”按钮开始录入。'
                      )
                    : tr(
                        'Pengisian data SCORE hanya dapat dilakukan oleh Administrator, Penanggung Jawab, dan Wakil Penanggung Jawab.',
                        'SCORE 数据仅限管理员、负责人及副负责人录入。'
                      )}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {records.slice(0, 6).map((item) => (
                  <ScoreRecordCard
                    key={item.id}
                    item={item}
                    canEdit={canWrite}
                    canDelete={isAdmin}
                    confirmDeleteId={confirmDeleteId}
                    onPreview={() => setPreviewRecord(item)}
                    onEdit={() => openEditForm(item)}
                    onAskDelete={() => setConfirmDeleteId(item.id || null)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={() => handleDelete(item)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: JENIS SCORE (7 Categories) */}
      {activeTab === 'jenis' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedJenisFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                selectedJenisFilter === 'ALL'
                  ? 'bg-[#2563A6] text-white border-[#2563A6]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tr('Semua (7 Jenis)', '全部（7 类）')} ({stats.jenisList.length})
            </button>
            {SCORE_JENIS_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedJenisFilter(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                  selectedJenisFilter === cat.id
                    ? 'bg-[#2563A6] text-white border-[#2563A6]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {isZh ? cat.zhLabel : cat.label} ({stats.jenisCounts.get(cat.id) || 0})
              </button>
            ))}
          </div>

          {filteredJenis.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
              {tr(
                'Belum ada proyek SCORE pada filter kategori ini.',
                '当前筛选类别下暂无 SCORE 改善项目。'
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredJenis.map((item) => (
                <ScoreRecordCard
                  key={item.id}
                  item={item}
                  canEdit={canWrite}
                  canDelete={isAdmin}
                  confirmDeleteId={confirmDeleteId}
                  onPreview={() => setPreviewRecord(item)}
                  onEdit={() => openEditForm(item)}
                  onAskDelete={() => setConfirmDeleteId(item.id || null)}
                  onCancelDelete={() => setConfirmDeleteId(null)}
                  onConfirmDelete={() => handleDelete(item)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PENGHARGAAN SCORE (3 Categories) */}
      {activeTab === 'penghargaan' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedAwardFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                selectedAwardFilter === 'ALL'
                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tr('Semua Penghargaan', '全部表彰奖项')} ({stats.awardList.length})
            </button>
            {SCORE_AWARD_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedAwardFilter(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                  selectedAwardFilter === cat.id
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {isZh ? cat.zhLabel : cat.label} ({stats.awardCounts.get(cat.id) || 0})
              </button>
            ))}
          </div>

          {filteredAwards.length === 0 ? (
            <div className="bg-white border border-dashed border-amber-300 rounded-xl p-8 text-center text-xs text-slate-500">
              {tr(
                'Belum ada data penghargaan SCORE pada filter kategori ini.',
                '当前筛选奖项下暂无 SCORE 表彰记录。'
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAwards.map((item) => (
                <ScoreRecordCard
                  key={item.id}
                  item={item}
                  canEdit={canWrite}
                  canDelete={isAdmin}
                  confirmDeleteId={confirmDeleteId}
                  onPreview={() => setPreviewRecord(item)}
                  onEdit={() => openEditForm(item)}
                  onAskDelete={() => setConfirmDeleteId(item.id || null)}
                  onCancelDelete={() => setConfirmDeleteId(null)}
                  onConfirmDelete={() => handleDelete(item)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && profile && (
        <ScoreFormModal
          initialSection={formPreset.section}
          initialSubCategory={formPreset.subCategory}
          editing={editingRecord}
          orgMembers={orgMembers}
          actor={{
            uid: profile.uid,
            name: profile.displayName,
            role: profile.role,
          }}
          onClose={() => {
            setFormOpen(false);
            setEditingRecord(null);
          }}
          onSaved={async (msg) => {
            setFormOpen(false);
            setEditingRecord(null);
            setActionMsg({ type: 'ok', text: msg });
            await onRefresh();
          }}
        />
      )}

      {/* Full Comparison Preview Lightbox */}
      {previewRecord && (
        <ScorePreviewModal
          item={previewRecord}
          onClose={() => setPreviewRecord(null)}
        />
      )}
    </div>
  );
}

interface ScoreRecordCardProps {
  item: ScoreRecord;
  canEdit: boolean;
  canDelete: boolean;
  confirmDeleteId: string | null;
  onPreview: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}

function ScoreRecordCard({
  item,
  canEdit,
  canDelete,
  confirmDeleteId,
  onPreview,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: ScoreRecordCardProps) {
  const { tr, isZh, groupUnitLabel } = useLanguage();
  const meta = getScoreCategoryMeta(item.section, item.subCategory);
  const isAward = item.section === 'PENGHARGAAN';
  const isConfirming = confirmDeleteId === item.id;

  return (
    <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow">
      <div>
        {/* Photos Area */}
        <button
          type="button"
          onClick={onPreview}
          className={`w-full grid gap-0.5 bg-slate-900 cursor-pointer group ${
            isAward ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <div className="relative h-36 overflow-hidden">
            <img
              src={item.beforePhotoUrl}
              alt={tr('Sebelum', '改善前')}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-bold">
              {tr('Sebelum', '改善前')}
            </span>
          </div>
          <div className="relative h-36 overflow-hidden">
            <img
              src={item.afterPhotoUrl}
              alt={tr('Sesudah', '改善后')}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-emerald-700/90 text-white text-[10px] font-bold">
              {tr('Sesudah', '改善后')}
            </span>
          </div>
          {isAward && (
            <div className="relative h-36 overflow-hidden">
              <img
                src={item.awardPhotoUrl || item.afterPhotoUrl}
                alt={tr('Penerimaan Penghargaan', '颁奖照片')}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold">
                {tr('Award', '颁奖')}
              </span>
            </div>
          )}
        </button>

        {/* Body */}
        <div className="p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                isAward
                  ? getAwardAccent(item.subCategory as ScoreAwardCategory)
                  : getJenisAccent(item.subCategory as ScoreJenisCategory)
              }`}
            >
              {isAward
                ? renderAwardIcon(item.subCategory as ScoreAwardCategory, 'w-3 h-3')
                : renderJenisIcon(item.subCategory as ScoreJenisCategory, 'w-3 h-3')}
              <span>{isZh ? meta.zhLabel : meta.shortLabel}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
              <Calendar className="w-3 h-3" />
              {item.eventDate}
            </span>
          </div>

          <button
            type="button"
            onClick={onPreview}
            className="text-left block w-full cursor-pointer"
          >
            <h4 className="font-display font-bold text-sm text-[#102A43] leading-snug line-clamp-2 hover:text-[#2563A6]">
              {item.title}
            </h4>
          </button>

          {item.description && (
            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
              {item.description}
            </p>
          )}

          {/* Participants with Name & ID */}
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1">
                {item.submissionType === 'TIM' ? (
                  <Users className="w-3 h-3 text-[#2563A6]" />
                ) : (
                  <User className="w-3 h-3 text-[#2563A6]" />
                )}
                <span>
                  {item.submissionType === 'TIM'
                    ? item.teamName
                      ? `${tr('Tim', '团队')}: ${item.teamName}`
                      : tr('Pengajuan Tim', '团队提交')
                    : tr('Individu', '个人')}
                </span>
              </span>
              {item.groupUnit && <span>{groupUnitLabel(item.groupUnit)}</span>}
            </div>
            <div className="flex flex-wrap gap-1">
              {(item.participants || []).slice(0, 4).map((p, idx) => (
                <span
                  key={`${p.idCardNumber}-${idx}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-700"
                >
                  <span className="truncate max-w-[120px]">{p.name}</span>
                  <span className="font-mono text-[#2563A6] font-bold">
                    {p.idCardNumber}
                  </span>
                </span>
              ))}
              {(item.participants || []).length > 4 && (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-500">
                  +{(item.participants || []).length - 4}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Card Footer */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPreview}
          className="text-xs font-semibold text-[#2563A6] hover:underline cursor-pointer"
        >
          {tr('Lihat Dokumentasi →', '查看对比详情 →')}
        </button>
        {(canEdit || canDelete) && (
          <div className="flex items-center gap-1.5">
            {canEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-[#2563A6] hover:bg-sky-50 cursor-pointer"
                title={tr('Ubah data', '编辑')}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
            {canDelete && (
              isConfirming ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onConfirmDelete}
                    className="px-2 py-1 rounded bg-red-700 text-white text-[10px] font-bold cursor-pointer"
                  >
                    {tr('Hapus', '确认')}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelDelete}
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-[10px] text-slate-600 cursor-pointer"
                  >
                    {tr('Batal', '取消')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onAskDelete}
                  className="p-1.5 rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50 cursor-pointer"
                  title={tr('Hapus data', '删除')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        )}
      </div>
    </article>
  );
}

interface ScoreFormModalProps {
  initialSection: ScoreSection;
  initialSubCategory: ScoreSubCategory;
  editing: ScoreRecord | null;
  orgMembers: OrgMember[];
  actor: { uid: string; name: string; role: string };
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

function ScoreFormModal({
  initialSection,
  initialSubCategory,
  editing,
  orgMembers,
  actor,
  onClose,
  onSaved,
}: ScoreFormModalProps) {
  const { tr, isZh, groupUnitLabel } = useLanguage();

  const [section, setSection] = useState<ScoreSection>(editing?.section || initialSection);
  const [subCategory, setSubCategory] = useState<ScoreSubCategory>(
    editing?.subCategory || initialSubCategory
  );
  const [title, setTitle] = useState(editing?.title || '');
  const [submissionType, setSubmissionType] = useState<ScoreSubmissionType>(
    editing?.submissionType || 'INDIVIDU'
  );
  const [teamName, setTeamName] = useState(editing?.teamName || '');
  const [groupFilter, setGroupFilter] = useState<string>(editing?.groupUnit || 'ALL');
  const [participants, setParticipants] = useState<ScoreParticipant[]>(
    editing?.participants || []
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualId, setManualId] = useState('');

  const [description, setDescription] = useState(editing?.description || '');
  const [eventDate, setEventDate] = useState(editing?.eventDate || getLocalToday());
  const [beforePhotoUrl, setBeforePhotoUrl] = useState(editing?.beforePhotoUrl || '');
  const [afterPhotoUrl, setAfterPhotoUrl] = useState(editing?.afterPhotoUrl || '');
  const [awardPhotoUrl, setAwardPhotoUrl] = useState(editing?.awardPhotoUrl || '');

  const [busy, setBusy] = useState(false);
  const [compressing, setCompressing] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const availableMembers = useMemo(() => {
    const filtered =
      groupFilter === 'ALL'
        ? orgMembers
        : orgMembers.filter((m) => m.groupUnit === groupFilter);
    return [...filtered].sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [orgMembers, groupFilter]);

  const handleSwitchSection = (next: ScoreSection) => {
    setSection(next);
    setSubCategory(next === 'JENIS' ? 'perbaikan_teknis' : 'saran_proyek');
  };

  const handlePickMember = (memberId: string) => {
    const m = orgMembers.find((x) => (x.id || `${x.fullName}-${x.idCardNumber}`) === memberId);
    if (!m) return;
    const entry: ScoreParticipant = {
      name: m.fullName,
      idCardNumber: m.idCardNumber || '-',
      groupUnit: m.groupUnit,
    };
    if (submissionType === 'INDIVIDU') {
      setParticipants([entry]);
    } else {
      const exists = participants.some(
        (p) => p.idCardNumber === entry.idCardNumber && p.name === entry.name
      );
      if (!exists && participants.length < 15) {
        setParticipants([...participants, entry]);
      }
    }
    if (groupFilter === 'ALL' && m.groupUnit) {
      setGroupFilter(m.groupUnit);
    }
  };

  const handleAddManualParticipant = () => {
    if (!manualName.trim() || !manualId.trim()) return;
    const entry: ScoreParticipant = {
      name: manualName.trim(),
      idCardNumber: manualId.trim(),
      groupUnit: groupFilter !== 'ALL' ? groupFilter : undefined,
    };
    if (submissionType === 'INDIVIDU') {
      setParticipants([entry]);
    } else if (participants.length < 15) {
      setParticipants([...participants, entry]);
    }
    setManualName('');
    setManualId('');
    setManualOpen(false);
  };

  const handleUpload = async (
    kind: 'before' | 'after' | 'award',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setCompressing(kind);
    try {
      const url = await compressScorePhotoToDataUrl(file);
      if (kind === 'before') setBeforePhotoUrl(url);
      if (kind === 'after') setAfterPhotoUrl(url);
      if (kind === 'award') setAwardPhotoUrl(url);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memproses gambar.', '处理图片失败。'));
    } finally {
      setCompressing(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg(tr('Judul proyek/karya SCORE wajib diisi.', '请填写 SCORE 项目/作品标题。'));
      return;
    }
    if (participants.length === 0) {
      setErrorMsg(
        tr(
          'Pilih minimal 1 nama & nomor ID karyawan dari daftar.',
          '请至少选择 1 名员工姓名及工号。'
        )
      );
      return;
    }
    if (!beforePhotoUrl || !afterPhotoUrl) {
      setErrorMsg(
        tr(
          'Dokumentasi foto Sebelum dan Sesudah pelaksanaan wajib diunggah.',
          '必须上传改善前与改善后照片。'
        )
      );
      return;
    }
    if (section === 'PENGHARGAAN' && !awardPhotoUrl) {
      setErrorMsg(
        tr(
          'Dokumentasi foto Penerimaan Penghargaan wajib diunggah untuk kategori Penghargaan.',
          '表彰奖项类别必须上传颁奖照片。'
        )
      );
      return;
    }

    setBusy(true);
    try {
      const payload = {
        section,
        subCategory,
        title: title.trim(),
        submissionType,
        teamName: submissionType === 'TIM' ? teamName.trim() : '',
        groupUnit: groupFilter !== 'ALL' ? groupFilter : '',
        participants,
        description: description.trim(),
        eventDate,
        beforePhotoUrl,
        afterPhotoUrl,
        awardPhotoUrl: section === 'PENGHARGAAN' ? awardPhotoUrl : '',
      };
      if (editing?.id) {
        await updateScoreRecord(editing.id, payload, actor);
        await onSaved(
          tr('Data SCORE berhasil diperbarui.', 'SCORE 记录已成功更新。')
        );
      } else {
        await createScoreRecord(payload, actor);
        await onSaved(
          tr(
            'Data SCORE berhasil disimpan dan otomatis tampil di Screen Saver.',
            'SCORE 记录已保存并自动同步至屏保。'
          )
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menyimpan data SCORE.', '保存 SCORE 记录失败。'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/75 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-4 bg-[#102A43] text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="font-display font-bold text-base sm:text-lg">
              {editing
                ? tr('Edit Data SCORE', '编辑 SCORE 记录')
                : section === 'JENIS'
                ? tr('Tambah Proyek Jenis SCORE', '新增 SCORE 改善项目')
                : tr('Tambah Penghargaan SCORE', '新增 SCORE 表彰奖项')}
            </h3>
            <p className="text-[11px] text-sky-200">
              {tr(
                'Sertakan nama & ID karyawan serta dokumentasi foto lengkap.',
                '请填写员工姓名及工号并上传完整对比照片。'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Section Toggle */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSwitchSection('JENIS')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                section === 'JENIS'
                  ? 'border-[#2563A6] bg-sky-50 ring-1 ring-[#2563A6]'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-bold text-[#102A43] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#2563A6]" />
                <span>{tr('1. Jenis SCORE (7 Kategori)', '1. SCORE 改善类别 (7 类)')}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {tr('Wajib foto Sebelum & Sesudah', '需上传改善前与改善后照片')}
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchSection('PENGHARGAAN')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                section === 'PENGHARGAAN'
                  ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-400'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-bold text-[#102A43] flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-600" />
                <span>{tr('2. Penghargaan SCORE (3)', '2. SCORE 表彰奖项 (3 类)')}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {tr('Wajib foto Sebelum, Sesudah & Penerimaan', '需上传前、后及颁奖照片')}
              </div>
            </button>
          </div>

          {/* Sub Category & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <label className="sm:col-span-8 block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {section === 'JENIS'
                  ? tr('Pilih Jenis SCORE *', '选择改善类别 *')
                  : tr('Pilih Kategori Penghargaan *', '选择奖项类别 *')}
              </span>
              <select
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value as ScoreSubCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {(section === 'JENIS' ? SCORE_JENIS_CATEGORIES : SCORE_AWARD_CATEGORIES).map(
                  (c) => (
                    <option key={c.id} value={c.id}>
                      {isZh ? c.zhLabel : c.label}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="sm:col-span-4 block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {section === 'JENIS'
                  ? tr('Tanggal Pelaksanaan *', '实施日期 *')
                  : tr('Tanggal Penghargaan *', '颁奖日期 *')}
              </span>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700 mb-1">
              {section === 'JENIS'
                ? tr('Judul Proyek Perbaikan SCORE *', 'SCORE 改善项目标题 *')
                : tr('Judul Karya / Inovasi Penerima Penghargaan *', '获奖作品/创新标题 *')}
            </span>
            <input
              type="text"
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr(
                'Contoh: Pemasangan Rambu Jalur Aman di Area Crane G6',
                '例如：在 G6 行车区域增设安全通道标识'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              required
            />
          </label>

          {/* Participant Picker (Individu / Tim synced with orgMembers) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#102A43]">
                {section === 'JENIS'
                  ? tr('Pengaju Proyek (Nama & Nomor ID Karyawan) *', '项目申请人（员工姓名与工号）*')
                  : tr('Penerima Penghargaan (Nama & Nomor ID Karyawan) *', '获奖者（员工姓名与工号）*')}
              </span>
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setSubmissionType('INDIVIDU');
                    if (participants.length > 1) setParticipants(participants.slice(0, 1));
                  }}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    submissionType === 'INDIVIDU'
                      ? 'bg-[#102A43] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  {tr('Individu', '个人')}
                </button>
                <button
                  type="button"
                  onClick={() => setSubmissionType('TIM')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    submissionType === 'TIM'
                      ? 'bg-[#102A43] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  {tr('Tim / Kolektif', '团队/集体')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="sm:col-span-4 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">{tr('Semua Grup / Unit', '全部班组/部门')}</option>
                {ORG_GROUP_UNITS.map((g) => (
                  <option key={g} value={g}>
                    {groupUnitLabel(g)}
                  </option>
                ))}
              </select>

              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) handlePickMember(e.target.value);
                }}
                className="sm:col-span-8 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">
                  {availableMembers.length > 0
                    ? tr(
                        '-- Pilih Nama & ID Karyawan dari Data Struktur Organisasi --',
                        '-- 从组织架构员工名单选择姓名与工号 --'
                      )
                    : tr('-- Belum ada data karyawan di grup ini --', '-- 该班组暂无员工名单 --')}
                </option>
                {availableMembers.map((m) => {
                  const val = m.id || `${m.fullName}-${m.idCardNumber}`;
                  return (
                    <option key={val} value={val}>
                      {m.fullName} — ID: {m.idCardNumber} ({groupUnitLabel(m.groupUnit)})
                    </option>
                  );
                })}
              </select>
            </div>

            {submissionType === 'TIM' && (
              <input
                type="text"
                maxLength={100}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder={tr(
                  'Nama Tim (opsional, contoh: Tim Inovasi Grup A)',
                  '团队名称（选填，例如：A 组创新小组）'
                )}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
            )}

            {/* Selected participants chips */}
            {participants.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {participants.map((p, idx) => (
                  <span
                    key={`${p.idCardNumber}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-xs text-[#102A43]"
                  >
                    <span className="font-semibold">{p.name}</span>
                    <span className="font-mono text-[11px] text-[#2563A6] font-bold">
                      ID: {p.idCardNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setParticipants(participants.filter((_, i) => i !== idx))
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-amber-700">
                {tr(
                  'Belum ada karyawan dipilih. Pilih dari dropdown di atas.',
                  '尚未选择员工，请在上方下拉菜单中选择。'
                )}
              </div>
            )}

            <div>
              <button
                type="button"
                onClick={() => setManualOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
              >
                <UserPlus className="w-3 h-3" />
                <span>{tr('Tambah manual jika belum terdaftar', '若未录入名单可手动添加')}</span>
                {manualOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              {manualOpen && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder={tr('Nama lengkap', '姓名')}
                    className="sm:col-span-5 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  />
                  <input
                    type="text"
                    value={manualId}
                    onChange={(e) => setManualId(e.target.value)}
                    placeholder={tr('Nomor ID Card', '工号 ID')}
                    className="sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddManualParticipant}
                    className="sm:col-span-3 px-3 py-1.5 rounded-md bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
                  >
                    {tr('Tambahkan', '添加')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Description */}
          <label className="block">
            <span className="block text-xs font-semibold text-slate-700 mb-1">
              {tr('Penjelasan Perbaikan / Dampak Proyek (Opsional)', '改善说明与效果（选填）')}
            </span>
            <textarea
              rows={2}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tr(
                'Jelaskan kondisi sebelum perbaikan, tindakan yang dilakukan, dan manfaat sesudahnya...',
                '说明改善前存在的问题、采取的措施以及改善后的效果...'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white resize-y"
            />
          </label>

          {/* Mandatory Photo Uploads */}
          <div
            className={`grid grid-cols-1 gap-3.5 ${
              section === 'PENGHARGAAN' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            <PhotoUploadBox
              label={tr('Foto Sebelum Pelaksanaan *', '改善前照片 *')}
              value={beforePhotoUrl}
              busy={compressing === 'before'}
              accent="slate"
              onChange={(e) => handleUpload('before', e)}
              onClear={() => setBeforePhotoUrl('')}
            />
            <PhotoUploadBox
              label={tr('Foto Sesudah Pelaksanaan *', '改善后照片 *')}
              value={afterPhotoUrl}
              busy={compressing === 'after'}
              accent="emerald"
              onChange={(e) => handleUpload('after', e)}
              onClear={() => setAfterPhotoUrl('')}
            />
            {section === 'PENGHARGAAN' && (
              <PhotoUploadBox
                label={tr('Foto Penerimaan Penghargaan *', '颁奖仪式照片 *')}
                value={awardPhotoUrl}
                busy={compressing === 'award'}
                accent="amber"
                onChange={(e) => handleUpload('award', e)}
                onClear={() => setAwardPhotoUrl('')}
              />
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {tr('Batal', '取消')}
          </button>
          <button
            type="submit"
            disabled={busy || Boolean(compressing)}
            className="px-5 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3d5e] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? tr('Menyimpan...', '保存中...')
              : editing
              ? tr('Simpan Perubahan', '保存修改')
              : tr('Simpan Data SCORE', '保存 SCORE 记录')}
          </button>
        </div>
      </form>
    </div>
  );
}

function PhotoUploadBox({
  label,
  value,
  busy,
  accent,
  onChange,
  onClear,
}: {
  label: string;
  value: string;
  busy: boolean;
  accent: 'slate' | 'emerald' | 'amber';
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
}) {
  const { tr } = useLanguage();
  const borderClass =
    accent === 'emerald'
      ? 'border-emerald-300 bg-emerald-50/40'
      : accent === 'amber'
      ? 'border-amber-300 bg-amber-50/40'
      : 'border-slate-300 bg-slate-50';

  return (
    <div className={`rounded-xl border border-dashed p-3 space-y-2 ${borderClass}`}>
      <div className="text-[11px] font-bold text-[#102A43]">{label}</div>
      <div className="relative h-32 rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
        {value ? (
          <>
            <img src={value} alt={label} className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={onClear}
              className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-950/75 text-white hover:bg-red-700 cursor-pointer"
              aria-label={tr('Hapus foto', '移除照片')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <div className="text-center text-[11px] text-slate-400 p-2">
            <ImageIcon className="w-6 h-6 mx-auto mb-1 text-slate-300" />
            <span>{busy ? tr('Mengompres...', '压缩中...') : tr('Belum ada foto', '暂无照片')}</span>
          </div>
        )}
      </div>
      <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#102A43] cursor-pointer">
        <Upload className="w-3 h-3 text-[#2563A6]" />
        <span>{value ? tr('Ganti Foto', '更换照片') : tr('Unggah Foto', '上传照片')}</span>
        <input type="file" accept="image/*" onChange={onChange} className="hidden" />
      </label>
    </div>
  );
}

function ScorePreviewModal({
  item,
  onClose,
}: {
  item: ScoreRecord;
  onClose: () => void;
}) {
  const { tr, isZh, groupUnitLabel } = useLanguage();
  const meta = getScoreCategoryMeta(item.section, item.subCategory);
  const isAward = item.section === 'PENGHARGAAN';

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-950/85 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#102A43] text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-sky-300">
              {isAward
                ? tr('Penghargaan SCORE', 'SCORE 表彰奖项')
                : tr('Proyek Jenis SCORE', 'SCORE 改善项目')}{' '}
              · {isZh ? meta.zhLabel : meta.label} · {item.eventDate}
            </div>
            <h3 className="font-display font-bold text-base sm:text-lg leading-snug">
              {item.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Side-by-Side Documentation Photos */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              isAward ? 'md:grid-cols-3' : 'md:grid-cols-2'
            }`}
          >
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
              <div className="px-3 py-2 bg-slate-800 text-white text-xs font-bold">
                {tr('Dokumentasi Sebelum Pelaksanaan', '改善前照片记录')}
              </div>
              <img
                src={item.beforePhotoUrl}
                alt={tr('Sebelum', '改善前')}
                className="w-full h-60 object-contain bg-slate-950"
              />
            </div>

            <div className="rounded-xl overflow-hidden border border-emerald-200 bg-slate-900">
              <div className="px-3 py-2 bg-emerald-700 text-white text-xs font-bold">
                {tr('Dokumentasi Sesudah Pelaksanaan', '改善后照片记录')}
              </div>
              <img
                src={item.afterPhotoUrl}
                alt={tr('Sesudah', '改善后')}
                className="w-full h-60 object-contain bg-slate-950"
              />
            </div>

            {isAward && (
              <div className="rounded-xl overflow-hidden border border-amber-300 bg-slate-900">
                <div className="px-3 py-2 bg-amber-500 text-slate-950 text-xs font-bold">
                  {tr('Dokumentasi Penerimaan Penghargaan', '颁奖仪式照片记录')}
                </div>
                <img
                  src={item.awardPhotoUrl || item.afterPhotoUrl}
                  alt={tr('Penerimaan Penghargaan', '颁奖照片')}
                  className="w-full h-60 object-contain bg-slate-950"
                />
              </div>
            )}
          </div>

          {item.description && (
            <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {item.description}
            </div>
          )}

          {/* Participants */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-xs font-bold text-[#102A43] flex items-center gap-2">
              {item.submissionType === 'TIM' ? (
                <Users className="w-4 h-4 text-[#2563A6]" />
              ) : (
                <User className="w-4 h-4 text-[#2563A6]" />
              )}
              <span>
                {isAward
                  ? tr('Penerima Penghargaan', '获奖人员')
                  : tr('Pengaju Proyek', '项目申请人')}
                {item.submissionType === 'TIM' && item.teamName ? ` — ${item.teamName}` : ''}
                {item.groupUnit ? ` (${groupUnitLabel(item.groupUnit)})` : ''}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(item.participants || []).map((p, idx) => (
                <div
                  key={`${p.idCardNumber}-${idx}`}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs flex items-center gap-2"
                >
                  <span className="font-semibold text-[#102A43]">{p.name}</span>
                  <span className="font-mono font-bold text-[#2563A6]">
                    ID: {p.idCardNumber}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
