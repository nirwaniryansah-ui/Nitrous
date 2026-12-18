import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  Award,
  Building2,
  GitPullRequest,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { compressBrandingImageToDataUrl, saveBrandingSettings } from '../lib/dbService';
import {
  DASHBOARD_BG_PRESETS,
  DEFAULT_BRAND_TITLE,
  DEFAULT_DASHBOARD_BG_URL,
  DEFAULT_LOGO_URL,
  type CapaRecord,
  type NcrRecord,
  type OrgMember,
  type SystemSettings,
} from '../types/qmgp';
import type { NavModuleId } from './Layout';
import { OrgStructureSection } from './OrgStructureSection';

interface DashboardViewProps {
  ncrs: NcrRecord[];
  capas: CapaRecord[];
  orgMembers: OrgMember[];
  settings?: SystemSettings | null;
  loading: boolean;
  isAdmin: boolean;
  onNavigate: (module: NavModuleId) => void;
  onRefresh: () => Promise<void>;
}

const SKILL_BAR_COLORS = ['#94A3B8', '#64748B', '#2563A6', '#1D4ED8', '#102A43'];

export function DashboardView({
  ncrs,
  capas,
  orgMembers,
  settings,
  loading,
  isAdmin,
  onNavigate,
  onRefresh,
}: DashboardViewProps) {
  const { profile } = useAuth();
  const [showAppearanceModal, setShowAppearanceModal] = useState(false);
  const [brandTitleDraft, setBrandTitleDraft] = useState('');
  const [logoDraft, setLogoDraft] = useState('');
  const [bgDraft, setBgDraft] = useState('');
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);

  const brandTitle = settings?.brandTitle || DEFAULT_BRAND_TITLE;
  const logoSrc = settings?.logoUrl || DEFAULT_LOGO_URL;
  const bgImageUrl = settings?.dashboardBgUrl || DEFAULT_DASHBOARD_BG_URL;

  const openAppearanceModal = () => {
    setBrandTitleDraft(settings?.brandTitle || DEFAULT_BRAND_TITLE);
    setLogoDraft(settings?.logoUrl || DEFAULT_LOGO_URL);
    setBgDraft(settings?.dashboardBgUrl || DEFAULT_DASHBOARD_BG_URL);
    setAppearanceError(null);
    setShowAppearanceModal(true);
  };

  const handleUploadLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAppearanceError(null);
    try {
      const compressed = await compressBrandingImageToDataUrl(file, 'logo');
      setLogoDraft(compressed);
    } catch (err: any) {
      setAppearanceError(err?.message || 'Gagal memproses gambar logo.');
    }
  };

  const handleUploadBgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAppearanceError(null);
    try {
      const compressed = await compressBrandingImageToDataUrl(file, 'background');
      setBgDraft(compressed);
    } catch (err: any) {
      setAppearanceError(err?.message || 'Gagal memproses gambar background.');
    }
  };

  const handleSaveAppearance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isAdmin) return;
    setSavingAppearance(true);
    setAppearanceError(null);
    try {
      await saveBrandingSettings(
        {
          brandTitle: brandTitleDraft.trim() || DEFAULT_BRAND_TITLE,
          logoUrl: logoDraft === DEFAULT_LOGO_URL ? null : logoDraft,
          dashboardBgUrl: bgDraft === DEFAULT_DASHBOARD_BG_URL ? null : bgDraft,
        },
        settings || null,
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setShowAppearanceModal(false);
      await onRefresh();
    } catch (err: any) {
      setAppearanceError(err?.message || 'Gagal menyimpan tampilan dashboard.');
    } finally {
      setSavingAppearance(false);
    }
  };

  const kpis = useMemo(() => {
    const totalPersonel = orgMembers.length;
    const leadershipCount = orgMembers.filter((m) => m.groupUnit === 'PIMPINAN').length;
    const groupCount = orgMembers.filter(
      (m) => m.groupUnit === 'GRUP A' || m.groupUnit === 'GRUP B' || m.groupUnit === 'GRUP C'
    ).length;

    const avgSkill =
      totalPersonel > 0
        ? (
            orgMembers.reduce((sum, m) => sum + (Number(m.skillLevel) || 1), 0) /
            totalPersonel
          ).toFixed(1)
        : '0.0';

    const prestasiCount = ncrs.filter((n) => n.reportType === 'Prestasi').length;
    const pelanggaranCount = ncrs.filter((n) => n.reportType !== 'Prestasi').length;
    const activeFollowUps = capas.filter((c) => c.status !== 'Closed').length;

    return {
      totalPersonel,
      leadershipCount,
      groupCount,
      avgSkill,
      prestasiCount,
      pelanggaranCount,
      totalReports: ncrs.length,
      activeFollowUps,
      closedFollowUps: capas.filter((c) => c.status === 'Closed').length,
    };
  }, [orgMembers, ncrs, capas]);

  const skillDistributionData = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    orgMembers.forEach((m) => {
      const lvl = Math.min(5, Math.max(1, Math.round(Number(m.skillLevel) || 1)));
      counts[lvl] += 1;
    });
    return [
      { level: 'Level 1', jumlah: counts[1] },
      { level: 'Level 2', jumlah: counts[2] },
      { level: 'Level 3', jumlah: counts[3] },
      { level: 'Level 4', jumlah: counts[4] },
      { level: 'Level 5', jumlah: counts[5] },
    ];
  }, [orgMembers]);

  const unitDistributionData = useMemo(() => {
    return [
      {
        unit: 'Pimpinan & Stat',
        jumlah: orgMembers.filter((m) => m.groupUnit === 'PIMPINAN').length,
      },
      {
        unit: 'GRUP A',
        jumlah: orgMembers.filter((m) => m.groupUnit === 'GRUP A').length,
      },
      {
        unit: 'GRUP B',
        jumlah: orgMembers.filter((m) => m.groupUnit === 'GRUP B').length,
      },
      {
        unit: 'GRUP C',
        jumlah: orgMembers.filter((m) => m.groupUnit === 'GRUP C').length,
      },
    ];
  }, [orgMembers]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 h-40 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
          <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Profil Divisi QM-GP Hero Banner with PT IMIP Slab Inspection Background */}
      <section className="relative rounded-2xl overflow-hidden border border-[#102A43]/20 bg-[#102A43] text-white">
        <img
          src={bgImageUrl}
          alt="Kawasan PT IMIP Bagian Pemeriksaan Slab Baja"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#102A43]/95 via-[#102A43]/80 to-[#102A43]/55"
        />

        <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 max-w-3xl">
            <img
              src={logoSrc}
              alt={brandTitle}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-contain p-1.5 bg-white border border-white/30 shrink-0 shadow-sm"
            />
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
                <Building2 className="w-4 h-4 shrink-0" />
                <span>{brandTitle} · PT. TTRI (KAWASAN PT IMIP — PEMERIKSAAN SLAB BAJA)</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                Pusat Profil Organisasi, Kompetensi Skill &amp; Pembinaan Personel QM-GP
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Memetakan struktur organisasi Divisi QM-GP (Supervisor, Admin Statistik, Foreman, Wakil Foreman, serta Grup A, Grup B, dan Grup C), tingkat kompetensi skill 1–5 setiap karyawan, serta rekapitulasi prestasi, pelanggaran, dan evaluasi tindak lanjut lapangan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('ncr')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563A6] text-white text-xs sm:text-sm font-medium hover:bg-[#1e5088] transition-colors min-h-[42px] whitespace-nowrap cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>Prestasi &amp; Pelanggaran</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('capa')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/30 bg-white/10 text-white text-xs sm:text-sm font-medium hover:bg-white/20 transition-colors min-h-[42px] whitespace-nowrap cursor-pointer"
            >
              <GitPullRequest className="w-4 h-4 text-sky-300" />
              <span>Evaluasi Tindak Lanjut</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={openAppearanceModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#102A43] text-xs sm:text-sm font-semibold hover:bg-slate-100 transition-colors min-h-[42px] whitespace-nowrap cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-[#2563A6]" />
                <span>Ubah Background &amp; Logo</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 6 Division Profile KPIs */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          title="Total Personel QM-GP"
          value={kpis.totalPersonel}
          subtitle="Terdaftar di struktur divisi"
          icon={Users}
          accent="text-[#102A43]"
        />
        <KpiCard
          title="Pimpinan & Statistik"
          value={kpis.leadershipCount}
          subtitle="Supervisor, Admin, Foreman"
          icon={ShieldCheck}
          accent="text-[#2563A6]"
        />
        <KpiCard
          title="Personel Grup A / B / C"
          value={kpis.groupCount}
          subtitle="Kapasitas maks. 60 orang"
          icon={Layers}
          accent="text-[#2563A6]"
        />
        <KpiCard
          title="Rata-rata Level Skill"
          value={kpis.avgSkill}
          subtitle="Skala kompetensi 1–5"
          icon={TrendingUp}
          accent="text-emerald-600"
        />
        <KpiCard
          title="Prestasi / Pelanggaran"
          value={`${kpis.prestasiCount} / ${kpis.pelanggaranCount}`}
          subtitle={`${kpis.totalReports} total laporan tercatat`}
          icon={Award}
          accent="text-amber-600"
        />
        <KpiCard
          title="Tindak Lanjut Aktif"
          value={kpis.activeFollowUps}
          subtitle={`${kpis.closedFollowUps} evaluasi selesai`}
          icon={GitPullRequest}
          accent="text-red-600"
        />
      </section>

      {/* 2 Division Profile Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard
          title="Distribusi Tingkatan Skill Personel (Level 1–5)"
          subtitle="Profil kompetensi karyawan Divisi QM-GP"
          isEmpty={orgMembers.length === 0}
          emptyText="Tambahkan personel pada Struktur Organisasi di bawah untuk melihat distribusi skill."
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={skillDistributionData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="level" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip />
              <Bar dataKey="jumlah" name="Jumlah Personel" radius={[6, 6, 0, 0]}>
                {skillDistributionData.map((entry, idx) => (
                  <Cell key={entry.level} fill={SKILL_BAR_COLORS[idx] || '#2563A6'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Komposisi Personel per Unit Divisi QM-GP"
          subtitle="Sebaran Pimpinan/Statistik serta Grup A, Grup B, dan Grup C"
          isEmpty={orgMembers.length === 0}
          emptyText="Tambahkan personel pada Struktur Organisasi di bawah untuk melihat komposisi unit."
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={unitDistributionData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="unit" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip />
              <Bar dataKey="jumlah" name="Jumlah Personel" fill="#102A43" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      {/* Struktur Organisasi Divisi QM-GP */}
      <OrgStructureSection members={orgMembers} onRefresh={onRefresh} />

      {/* Modal Ubah Logo & Background Dashboard (Administrator Only) */}
      {showAppearanceModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAppearance}
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  Pengaturan Logo &amp; Background Dashboard (Administrator)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perubahan akan langsung tersimpan dan tampil pada semua dashboard &amp; header pengguna.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAppearanceModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {appearanceError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {appearanceError}
              </div>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Judul Header Utama
              </span>
              <input
                type="text"
                value={brandTitleDraft}
                onChange={(e) => setBrandTitleDraft(e.target.value)}
                placeholder="PROFIL DIVISI QM-GP"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            {/* Logo Config */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#102A43]">Logo Divisi Bagian Atas</span>
                <button
                  type="button"
                  onClick={() => setLogoDraft(DEFAULT_LOGO_URL)}
                  className="inline-flex items-center gap-1 text-xs text-[#2563A6] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Logo Default</span>
                </button>
              </div>
              <div className="flex items-center gap-4">
                <img
                  src={logoDraft || DEFAULT_LOGO_URL}
                  alt="Pratinjau Logo"
                  className="w-14 h-14 rounded-lg object-contain p-1 bg-white border border-slate-300 shrink-0"
                />
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-[#102A43] cursor-pointer">
                  <Upload className="w-4 h-4 text-[#2563A6]" />
                  <span>Unggah Gambar Logo Baru</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadLogoFile}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Background Image Config */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#102A43]">
                  Gambar Background Dashboard (Kawasan PT IMIP Pemeriksaan Slab Baja)
                </span>
                <button
                  type="button"
                  onClick={() => setBgDraft(DEFAULT_DASHBOARD_BG_URL)}
                  className="inline-flex items-center gap-1 text-xs text-[#2563A6] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>
              </div>

              <div className="relative h-36 rounded-lg overflow-hidden border border-slate-300 bg-[#102A43]">
                <img
                  src={bgDraft || DEFAULT_DASHBOARD_BG_URL}
                  alt="Pratinjau Background Dashboard"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded bg-slate-950/70 text-[11px] text-white">
                  Pratinjau Latar Dashboard Aktif
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DASHBOARD_BG_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setBgDraft(preset.url)}
                    className={`flex items-center gap-2.5 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      bgDraft === preset.url
                        ? 'border-[#2563A6] bg-sky-50'
                        : 'border-slate-200 bg-white hover:bg-slate-100'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="w-16 h-10 rounded object-cover shrink-0"
                    />
                    <span className="text-[11px] font-medium text-[#102A43] leading-snug">
                      {preset.label}
                    </span>
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-[#102A43] cursor-pointer">
                <Upload className="w-4 h-4 text-[#2563A6]" />
                <span>Unggah Foto Background Sendiri (Dari Perangkat)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadBgFile}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAppearanceModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingAppearance}
                className="px-5 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1b3c5c] disabled:opacity-50 cursor-pointer"
              >
                {savingAppearance ? 'Menyimpan...' : 'Simpan Tampilan Dashboard'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent,
}: {
  title: string;
  value: number | string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="bg-white/95 border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-600 leading-snug">{title}</span>
        <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
      </div>
      <div className="mt-3">
        <div className="font-display text-2xl sm:text-3xl font-bold text-[#102A43] tabular-nums">
          {value}
        </div>
        <div className="text-[11px] text-slate-500 mt-1 truncate">{subtitle}</div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  isEmpty,
  emptyText,
  children,
}: {
  title: string;
  subtitle: string;
  isEmpty: boolean;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white/95 border border-slate-200 rounded-xl p-5 flex flex-col">
      <div className="mb-4">
        <h3 className="font-display font-bold text-sm sm:text-base text-[#102A43]">{title}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      {isEmpty ? (
        <div className="h-[240px] flex flex-col items-center justify-center text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-lg p-6">
          <p className="text-sm font-medium text-slate-600">Belum ada data personel</p>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">{emptyText}</p>
        </div>
      ) : (
        <div className="w-full h-[240px]">{children}</div>
      )}
    </div>
  );
}
