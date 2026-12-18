import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { saveMadingBulletin } from '../lib/dbService';
import {
  DEFAULT_BRAND_TITLE,
  DEFAULT_DASHBOARD_BG_URL,
  DEFAULT_LOGO_URL,
  ORG_OPERATIONAL_GROUPS,
  resolveDailyTargets,
  type CapaRecord,
  type CustomMadingBulletin,
  type InspectionGroupUnit,
  type InspectionRecord,
  type NcrRecord,
  type OrgMember,
  type QualityDocument,
  type StockpileTarget,
  type SystemSettings,
} from '../types/qmgp';

interface ScreenSaverModeProps {
  open: boolean;
  onClose: () => void;
  settings?: SystemSettings | null;
  orgMembers: OrgMember[];
  inspections: InspectionRecord[];
  stockpileTargets: StockpileTarget[];
  ncrs: NcrRecord[];
  capas: CapaRecord[];
  documents: QualityDocument[];
  canEditMading?: boolean;
  onRefresh?: () => Promise<void>;
}

interface ReflectionMessage {
  pillar: string;
  headline: string;
  message: string;
  actionFocus: string;
}

const REFLECTION_PILLARS: ReflectionMessage[] = [
  {
    pillar: 'Integritas & Kejujuran Data Inspeksi',
    headline: 'Setiap angka inspeksi adalah cermin tanggung jawab kita.',
    message:
      'Hasil pemeriksaan baja lebar, balok, dan bulat menentukan kepercayaan pelanggan terhadap kualitas PT. TTRI. Jangan pernah memanipulasi hasil ukur atau mengabaikan cacat sekecil apa pun.',
    actionFocus: 'Periksa aktual lapangan · Catat temuan secara objektif · Laporkan apa adanya.',
  },
  {
    pillar: 'Keselamatan & Kesehatan Kerja (K3)',
    headline: 'Keluarga menunggu kita pulang dengan selamat hari ini.',
    message:
      'Area pemeriksaan slab baja di kawasan PT IMIP memiliki risiko alat berat dan material bersuhu tinggi. Gunakan APD lengkap, patuhi jalur aman, dan saling mengingatkan rekan satu grup.',
    actionFocus: 'Helm, sepatu safety, sarung tangan, dan kacamata pelindung wajib terpasang.',
  },
  {
    pillar: 'Kepatuhan SOP & Disiplin Kerja',
    headline: 'Disiplin adalah fondasi tim yang tangguh dan dipercaya.',
    message:
      'Hadir tepat waktu, menjalankan serah terima shift dengan jelas, dan mengikuti instruksi kerja standar menghindarkan grup dari kesalahan berulang maupun keterlambatan operasional.',
    actionFocus: 'Briefing awal shift · Ikuti instruksi kerja · Selesaikan tugas hingga tuntas.',
  },
  {
    pillar: 'Kebersamaan & Kepemimpinan Grup',
    headline: 'Target harian tercapai ketika GRUP A, B, dan C saling menopang.',
    message:
      'Penanggung Jawab, Wakil PJ, dan seluruh anggota grup memiliki peran penting. Ketika target tidak tercapai, evaluasi penyebabnya secara jujur agar hari esok berjalan lebih baik.',
    actionFocus: 'Komunikasi terbuka · Evaluasi kendala lapangan · Saling bantu antar personel.',
  },
  {
    pillar: 'Etika Kerja & Saling Menghormati',
    headline: 'Lingkungan kerja yang sehat melahirkan kualitas terbaik.',
    message:
      'Jaga tutur kata, hindari sikap intimidasi, dan bangun rasa saling menghargai antara supervisor, foreman, admin statistik, dan anggota di lapangan.',
    actionFocus: 'Saling menghargai · Jaga etika komunikasi · Jaga aset perusahaan.',
  },
];

const MADING_STORAGE_KEY = 'qmgp_mading_custom_bulletin_v1';

const SLIDE_LABELS = [
  'Refleksi & Publikasi Divisi',
  'Capaian Target Harian',
  'Prestasi & Pembelajaran',
  'Struktur & PJ Grup',
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function roundPct(actual: number, target: number): number {
  if (target <= 0) return actual > 0 ? 100 : 0;
  return Math.round((actual / target) * 1000) / 10;
}

function resolveStatusColor(pct: number, hasTarget: boolean): string {
  if (!hasTarget) return '#94A3B8';
  if (pct >= 100) return '#10B981';
  if (pct < 50) return '#B91C1C';
  return '#EF4444';
}

export function ScreenSaverMode({
  open,
  onClose,
  settings,
  orgMembers,
  inspections,
  stockpileTargets,
  ncrs,
  capas,
  documents,
  canEditMading = false,
  onRefresh,
}: ScreenSaverModeProps) {
  const { profile } = useAuth();
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [intervalSec, setIntervalSec] = useState<10 | 15 | 30>(15);
  const [reflectionIdx, setReflectionIdx] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [editingBulletin, setEditingBulletin] = useState(false);
  const [savingBulletin, setSavingBulletin] = useState(false);
  const [bulletinError, setBulletinError] = useState<string | null>(null);
  const [bulletin, setBulletin] = useState<CustomMadingBulletin | null>(() => {
    if (settings?.madingBulletin?.body) {
      return settings.madingBulletin;
    }
    try {
      const raw = localStorage.getItem(MADING_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CustomMadingBulletin) : null;
    } catch {
      return null;
    }
  });
  const [draftTitle, setDraftTitle] = useState(bulletin?.title || '');
  const [draftBody, setDraftBody] = useState(bulletin?.body || '');
  const [draftAuthor, setDraftAuthor] = useState(bulletin?.author || 'Pimpinan Divisi QM-GP');

  const brandTitle = settings?.brandTitle || DEFAULT_BRAND_TITLE;
  const logoSrc = settings?.logoUrl || DEFAULT_LOGO_URL;
  const bgImageUrl = settings?.dashboardBgUrl || DEFAULT_DASHBOARD_BG_URL;

  useEffect(() => {
    if (settings?.madingBulletin) {
      if (settings.madingBulletin.body) {
        setBulletin(settings.madingBulletin);
        try {
          localStorage.setItem(MADING_STORAGE_KEY, JSON.stringify(settings.madingBulletin));
        } catch {
          // Ignore storage quota errors
        }
      } else {
        setBulletin(null);
        try {
          localStorage.removeItem(MADING_STORAGE_KEY);
        } catch {
          // Ignore
        }
      }
    }
  }, [settings?.madingBulletin]);

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      onRefresh?.().catch(() => {});
    }
    wasOpenRef.current = open;
  }, [open, onRefresh]);

  // Live clock tick (1s)
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  // Auto-advance slides
  useEffect(() => {
    if (!open || !isPlaying || editingBulletin) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => {
        const next = (prev + 1) % SLIDE_LABELS.length;
        if (next === 0) {
          setReflectionIdx((r) => (r + 1) % REFLECTION_PILLARS.length);
        }
        return next;
      });
    }, intervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [open, isPlaying, intervalSec, editingBulletin]);

  // Keyboard shortcuts (Esc, Left, Right, Space)
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (editingBulletin) return;
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onClose();
      } else if (e.key === 'ArrowRight') {
        setActiveSlide((prev) => (prev + 1) % SLIDE_LABELS.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveSlide((prev) => (prev - 1 + SLIDE_LABELS.length) % SLIDE_LABELS.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, editingBulletin]);

  // Track fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside some embedded preview iframes
    }
  };

  // Compute live division analytics for the Mading slides
  const madingData = useMemo(() => {
    const today = getTodayDateString();
    // Use today's date if there are records/targets for today, else fall back to most recent active inspection/target date
    const hasTodayIns = inspections.some((i) => (i.inspectionDate || '').slice(0, 10) === today);
    const hasTodayTarget = stockpileTargets.some((s) => s.date === today);
    let activeDate = today;
    if (!hasTodayIns && !hasTodayTarget) {
      const latestIns = inspections[0]?.inspectionDate?.slice(0, 10);
      const latestStk = stockpileTargets[0]?.date;
      activeDate = [latestIns, latestStk].filter(Boolean).sort((a, b) => (b || '').localeCompare(a || ''))[0] || today;
    }

    const stockpile = stockpileTargets.find((s) => s.date === activeDate) || null;
    const resolvedTargets = resolveDailyTargets(stockpile);
    const dayIns = inspections.filter((i) => (i.inspectionDate || '').slice(0, 10) === activeDate);

    let totalPenerimaan = 0;
    let totalExport = 0;
    let totalBalok = 0;
    let totalBulat = 0;

    const groupStats = new Map<
      InspectionGroupUnit,
      {
        penerimaan: number;
        bajaExport: number;
        bajaBalok: number;
        bajaBulat: number;
        reasons: string[];
      }
    >();
    ORG_OPERATIONAL_GROUPS.forEach((g) => {
      groupStats.set(g, {
        penerimaan: 0,
        bajaExport: 0,
        bajaBalok: 0,
        bajaBulat: 0,
        reasons: [],
      });
    });

    dayIns.forEach((ins) => {
      const pVal = ins.dailyInspection?.penerimaan ?? 0;
      const eVal = ins.dailyInspection?.bajaExport ?? 0;
      const tVal = ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0;
      totalPenerimaan += pVal;
      totalExport += eVal;
      if (ins.category === 'BAJA BALOK') totalBalok += tVal;
      if (ins.category === 'BAJA BULAT') totalBulat += tVal;

      if (ins.groupUnit && groupStats.has(ins.groupUnit)) {
        const row = groupStats.get(ins.groupUnit)!;
        row.penerimaan += pVal;
        row.bajaExport += eVal;
        if (ins.category === 'BAJA BALOK') row.bajaBalok += tVal;
        if (ins.category === 'BAJA BULAT') row.bajaBulat += tVal;
        if (ins.targetEvaluation?.shortfallReason) {
          row.reasons.push(ins.targetEvaluation.shortfallReason);
        }
      }
    });

    const hasStockpile = Boolean(stockpile && stockpile.totalIncomingBars > 0 && stockpile.targetPenerimaanBars > 0);
    const penerimaanTarget = stockpile?.targetPenerimaanBars ?? 0;

    const overallChart = [
      {
        name: 'Penerimaan 45%',
        actual: totalPenerimaan,
        target: penerimaanTarget,
        pct: hasStockpile ? roundPct(totalPenerimaan, penerimaanTarget) : 0,
        hasTarget: hasStockpile,
        met: hasStockpile && totalPenerimaan >= penerimaanTarget,
      },
      {
        name: 'Baja Export',
        actual: totalExport,
        target: resolvedTargets.bajaExportTotal,
        pct: roundPct(totalExport, resolvedTargets.bajaExportTotal),
        hasTarget: resolvedTargets.bajaExportTotal > 0,
        met: totalExport >= resolvedTargets.bajaExportTotal,
      },
      {
        name: 'Baja Balok',
        actual: totalBalok,
        target: resolvedTargets.bajaBalokTotal,
        pct: roundPct(totalBalok, resolvedTargets.bajaBalokTotal),
        hasTarget: resolvedTargets.bajaBalokTotal > 0,
        met: totalBalok >= resolvedTargets.bajaBalokTotal,
      },
      {
        name: 'Baja Bulat',
        actual: totalBulat,
        target: resolvedTargets.bajaBulatTotal,
        pct: roundPct(totalBulat, resolvedTargets.bajaBulatTotal),
        hasTarget: resolvedTargets.bajaBulatTotal > 0,
        met: totalBulat >= resolvedTargets.bajaBulatTotal,
      },
    ];

    const groupSummaries = ORG_OPERATIONAL_GROUPS.map((grp) => {
      const s = groupStats.get(grp)!;
      const ePct = roundPct(s.bajaExport, resolvedTargets.bajaExportPerGroup);
      const blkPct = roundPct(s.bajaBalok, resolvedTargets.bajaBalokPerGroup);
      const bltPct = roundPct(s.bajaBulat, resolvedTargets.bajaBulatPerGroup);
      const metAll =
        (!hasStockpile || s.penerimaan >= penerimaanTarget) &&
        (resolvedTargets.bajaExportPerGroup <= 0 || s.bajaExport >= resolvedTargets.bajaExportPerGroup) &&
        (resolvedTargets.bajaBalokPerGroup <= 0 || s.bajaBalok >= resolvedTargets.bajaBalokPerGroup) &&
        (resolvedTargets.bajaBulatPerGroup <= 0 || s.bajaBulat >= resolvedTargets.bajaBulatPerGroup);

      return {
        group: grp,
        ...s,
        ePct,
        blkPct,
        bltPct,
        metAll,
      };
    });

    const prestasiList = ncrs.filter((n) => n.reportType === 'Prestasi').slice(0, 4);
    const pelanggaranList = ncrs.filter((n) => n.reportType !== 'Prestasi').slice(0, 4);
    const approvedDocs = documents.filter((d) => d.approvalStatus === 'Approved').slice(0, 3);

    const leaders = orgMembers.filter((m) => m.groupUnit === 'PIMPINAN');
    const groupCards = ORG_OPERATIONAL_GROUPS.map((grp) => {
      const members = orgMembers.filter((m) => m.groupUnit === grp);
      const pj = members.find((m) => m.position === 'Penanggung Jawab') || null;
      const wpj = members.find((m) => m.position === 'Wakil Penanggung Jawab') || null;
      return {
        group: grp,
        count: members.length,
        pj,
        wpj,
      };
    });

    return {
      activeDate,
      resolvedTargets,
      hasStockpile,
      penerimaanTarget,
      stockpileTotal: stockpile?.totalIncomingBars ?? 0,
      overallChart,
      groupSummaries,
      prestasiList,
      pelanggaranList,
      approvedDocs,
      leaders,
      groupCards,
      openCapaCount: capas.filter((c) => c.status !== 'Closed').length,
    };
  }, [inspections, stockpileTargets, ncrs, capas, documents, orgMembers]);

  const handleSaveBulletin = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasBody = Boolean(draftBody.trim());
    const next: CustomMadingBulletin = hasBody
      ? {
          title: draftTitle.trim() || 'Pesan Publikasi & Refleksi Divisi QM-GP',
          body: draftBody.trim(),
          author: draftAuthor.trim() || 'Pimpinan Divisi QM-GP',
          updatedAt: new Date().toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          }),
        }
      : {
          title: '',
          body: '',
          author: '',
          updatedAt: '',
        };

    setSavingBulletin(true);
    setBulletinError(null);
    try {
      if (profile) {
        await saveMadingBulletin(next, settings || null, {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        });
      }
      if (!hasBody) {
        localStorage.removeItem(MADING_STORAGE_KEY);
        setBulletin(null);
      } else {
        localStorage.setItem(MADING_STORAGE_KEY, JSON.stringify(next));
        setBulletin(next);
      }
      await onRefresh?.();
      setEditingBulletin(false);
    } catch (err: any) {
      setBulletinError(err?.message || 'Gagal menyimpan publikasi Mading Digital.');
    } finally {
      setSavingBulletin(false);
    }
  };

  if (!open) return null;

  const currentReflection = REFLECTION_PILLARS[reflectionIdx];
  const timeFormatted = now.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const dateFormatted = now.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#0B1726] text-white flex flex-col overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Mode Layar Mading Digital & Screen Saver Divisi QM-GP"
    >
      {/* Atmospheric Industrial Background Image + High-Contrast Dark Scrim */}
      <img
        src={bgImageUrl}
        alt="Area Pemeriksaan Slab Baja PT IMIP"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#07121F]/92 via-[#0B1A2C]/88 to-[#102A43]/90"
      />

      {/* Top Broadcast Header */}
      <header className="relative z-10 px-6 lg:px-10 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-4 bg-[#081320]/70 backdrop-blur-sm">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={logoSrc}
            alt={brandTitle}
            className="w-11 h-11 rounded-lg object-contain p-1 bg-white border border-white/20 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-medium text-sky-300 truncate">
              Mading Digital &amp; Refleksi Karyawan · Kawasan PT IMIP
            </div>
            <h1 className="font-display font-bold text-lg lg:text-xl tracking-tight text-white truncate">
              {brandTitle} · PT. TTRI
            </h1>
          </div>
        </div>

        {/* Slide Switcher Tabs */}
        <nav className="hidden xl:flex items-center gap-1 p-1 rounded-lg bg-white/8 border border-white/10">
          {SLIDE_LABELS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setActiveSlide(idx)}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSlide === idx
                  ? 'bg-[#2563A6] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              0{idx + 1}. {label}
            </button>
          ))}
        </nav>

        {/* Live Clock & Playback Controls */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:block text-right pr-3 border-r border-white/15">
            <div className="font-mono text-lg font-bold text-white tabular-nums leading-tight">
              {timeFormatted}
            </div>
            <div className="text-[11px] text-slate-300">{dateFormatted}</div>
          </div>

          {canEditMading && (
            <button
              type="button"
              onClick={() => {
                setDraftTitle(bulletin?.title || '');
                setDraftBody(bulletin?.body || '');
                setDraftAuthor(bulletin?.author || 'Pimpinan Divisi QM-GP');
                setBulletinError(null);
                setEditingBulletin(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white transition-colors cursor-pointer"
              title="Ubah Pesan Pengumuman / Refleksi Mading"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Tulis Mading</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white transition-colors cursor-pointer"
            title={isPlaying ? 'Jeda rotasi slide' : 'Lanjutkan rotasi slide'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isPlaying ? 'Jeda' : 'Putar'}</span>
          </button>

          <select
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value) as 10 | 15 | 30)}
            aria-label="Durasi pergantian slide"
            className="px-2.5 py-2 rounded-lg bg-white/10 border border-white/15 text-xs font-mono text-white focus:outline-none cursor-pointer"
          >
            <option value={10} className="bg-[#102A43] text-white">10 dtk</option>
            <option value={15} className="bg-[#102A43] text-white">15 dtk</option>
            <option value={30} className="bg-[#102A43] text-white">30 dtk</option>
          </select>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/18 text-white transition-colors cursor-pointer"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh (TV / Monitor)'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              }
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600/90 hover:bg-red-600 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Main Slide Canvas */}
      <main className="relative z-10 flex-1 overflow-y-auto px-6 lg:px-12 py-6 lg:py-8 flex items-center justify-center">
        <div className="w-full max-w-[1380px]">
          {/* SLIDE 0: Refleksi Karyawan & Publikasi Utama Divisi */}
          {activeSlide === 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-8 flex flex-col justify-between p-8 lg:p-10 rounded-2xl bg-white/[0.06] border border-white/12 backdrop-blur-sm">
                <div className="space-y-5">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-sky-300">
                    <span>Refleksi Karyawan QM-GP</span>
                    <span aria-hidden="true">·</span>
                    <span>{currentReflection.pillar}</span>
                  </div>

                  <h2
                    className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl text-white leading-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    “{currentReflection.headline}”
                  </h2>

                  <p className="text-base sm:text-lg lg:text-xl text-slate-200 leading-relaxed max-w-3xl">
                    {currentReflection.message}
                  </p>
                </div>

                <div className="mt-8 pt-6 border-t border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="text-sm text-sky-200 font-medium">
                    {currentReflection.actionFocus}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setReflectionIdx(
                          (r) => (r - 1 + REFLECTION_PILLARS.length) % REFLECTION_PILLARS.length
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
                    >
                      Pesan Sebelumnya
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReflectionIdx((r) => (r + 1) % REFLECTION_PILLARS.length)
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
                    >
                      Pesan Berikutnya
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Custom Division Bulletin & Quick Publication Stats */}
              <div className="lg:col-span-4 flex flex-col justify-between gap-5">
                <div className="flex-1 p-6 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-amber-300">
                      Papan Publikasi Resmi Divisi
                    </div>
                    <h3 className="font-display font-bold text-xl text-white">
                      {bulletin?.title || 'Komitmen Mutu & Keselamatan Area Slab Baja'}
                    </h3>
                    <p className="text-sm text-slate-200 leading-relaxed">
                      {bulletin?.body ||
                        'Seluruh personel GRUP A, GRUP B, dan GRUP C diharapkan melakukan verifikasi ID Card sebelum pengisian laporan harian serta menjaga standar pemeriksaan Baja Lebar, Balok, dan Bulat sesuai SOP PT. TTRI.'}
                    </p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-white/10 text-xs text-slate-300 flex items-center justify-between">
                    <span>{bulletin?.author || 'Divisi QM-GP PT. TTRI'}</span>
                    <span>{bulletin?.updatedAt || madingData.activeDate}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300">Personel</div>
                    <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                      {orgMembers.length}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300">Prestasi</div>
                    <div className="font-mono text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                      {ncrs.filter((n) => n.reportType === 'Prestasi').length}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300">Tindak Lanjut</div>
                    <div className="font-mono text-2xl font-bold text-sky-300 mt-1 tabular-nums">
                      {madingData.openCapaCount}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 1: Capaian Target Harian & Grafik Garis */}
          {activeSlide === 1 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-sky-300">
                    Publikasi Kinerja Harian · Tanggal Data {madingData.activeDate}
                  </div>
                  <h2 className="font-display font-bold text-2xl lg:text-3xl text-white mt-1">
                    Capaian Target Pemeriksaan Baja (Dibagi 3 Grup)
                  </h2>
                </div>
                <div className="text-xs text-slate-300 font-mono tabular-nums">
                  Export: {madingData.resolvedTargets.bajaExportPerGroup}/grup · Balok:{' '}
                  {madingData.resolvedTargets.bajaBalokPerGroup}/grup · Bulat:{' '}
                  {madingData.resolvedTargets.bajaBulatPerGroup}/grup
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Line Chart Panel */}
                <div className="lg:col-span-7 p-6 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <TrendingUp className="w-4 h-4 text-sky-300" />
                      <span>Grafik Garis Capaian Target Gabungan (%)</span>
                    </div>
                    <span className="text-xs text-slate-300">
                      Merah = Belum Target · Hijau = Tercapai
                    </span>
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={madingData.overallChart}
                        margin={{ top: 14, right: 20, left: 0, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 12, fill: '#E2E8F0', fontWeight: 600 }}
                          padding={{ left: 20, right: 20 }}
                        />
                        <YAxis
                          domain={[0, (max: number) => Math.max(120, Math.ceil(max / 20) * 20)]}
                          tickFormatter={(v) => `${v}%`}
                          tick={{ fontSize: 11, fill: '#CBD5E1' }}
                        />
                        <Tooltip
                          formatter={(_v: any, _n: any, props: any) => {
                            const p = props?.payload;
                            return [
                              `${p.pct}% (${p.actual.toLocaleString('id-ID')} / ${p.target.toLocaleString('id-ID')} btg)`,
                              p.met ? 'Tercapai' : 'Belum Target',
                            ];
                          }}
                          contentStyle={{
                            backgroundColor: '#0F172A',
                            borderColor: 'rgba(255,255,255,0.2)',
                            borderRadius: '0.5rem',
                            color: '#FFFFFF',
                            fontSize: '12px',
                          }}
                        />
                        <ReferenceLine
                          y={100}
                          stroke="#34D399"
                          strokeDasharray="4 4"
                          label={{ value: 'Target 100%', position: 'insideTopRight', fill: '#34D399', fontSize: 11 }}
                        />
                        <ReferenceLine
                          y={50}
                          stroke="#F87171"
                          strokeDasharray="3 3"
                          label={{ value: 'Min. 50%', position: 'insideBottomRight', fill: '#F87171', fontSize: 11 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="pct"
                          stroke={
                            madingData.overallChart.some((b) => b.hasTarget && !b.met)
                              ? '#EF4444'
                              : madingData.overallChart.some((b) => b.hasTarget)
                              ? '#10B981'
                              : '#94A3B8'
                          }
                          strokeWidth={3}
                          dot={(dotProps: any) => {
                            const { cx, cy, payload, index } = dotProps;
                            if (typeof cx !== 'number' || typeof cy !== 'number') return <g key={index} />;
                            const fill = resolveStatusColor(payload.pct, payload.hasTarget);
                            return (
                              <circle
                                key={`mading-dot-${index}`}
                                cx={cx}
                                cy={cy}
                                r={7}
                                fill={fill}
                                stroke="#0B1726"
                                strokeWidth={2}
                              />
                            );
                          }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Per-Group Status Cards */}
                <div className="lg:col-span-5 space-y-3">
                  {madingData.groupSummaries.map((g) => (
                    <div
                      key={g.group}
                      className="p-4 rounded-xl bg-white/[0.06] border border-white/12 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-base text-white">
                          {g.group}
                        </span>
                        {g.metAll ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Target Tercapai</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-300">
                            <TrendingDown className="w-4 h-4" />
                            <span>Belum Mencapai Target</span>
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-slate-200">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Export</span>
                          <span className={g.ePct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                            {g.bajaExport} ({g.ePct}%)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Balok</span>
                          <span className={g.blkPct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                            {g.bajaBalok} ({g.blkPct}%)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Bulat</span>
                          <span className={g.bltPct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                            {g.bajaBulat} ({g.bltPct}%)
                          </span>
                        </div>
                      </div>
                      {g.reasons.length > 0 && (
                        <div className="text-[11px] text-amber-200 pt-1 border-t border-white/10">
                          Refleksi kendala: {g.reasons[0]}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 2: Apresiasi Prestasi & Pembelajaran Pelanggaran */}
          {activeSlide === 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* Left: Employee Achievements */}
              <div className="p-6 lg:p-8 rounded-2xl bg-white/[0.06] border border-white/12 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-emerald-300">
                      Apresiasi Kinerja Personel
                    </div>
                    <h2 className="font-display font-bold text-2xl text-white mt-1 flex items-center gap-2">
                      <Award className="w-6 h-6 text-emerald-400" />
                      <span>Catatan Prestasi Karyawan</span>
                    </h2>
                  </div>
                </div>

                {madingData.prestasiList.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-300 border border-dashed border-white/15 rounded-xl">
                    Belum ada catatan prestasi tercatat. Terus berikan kinerja terbaik di lapangan!
                  </div>
                ) : (
                  <div className="space-y-3">
                    {madingData.prestasiList.map((item) => (
                      <div
                        key={item.id || item.ncrNumber}
                        className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-emerald-300">
                          <span className="font-bold">
                            {item.responsiblePerson} · {item.groupUnit || 'Divisi QM-GP'}
                          </span>
                          <span className="font-mono">{item.targetDate}</span>
                        </div>
                        <div className="text-sm font-semibold text-white">{item.productName}</div>
                        <p className="text-xs text-slate-200 line-clamp-2">{item.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Workplace Reflection & Controlled Docs */}
              <div className="p-6 lg:p-8 rounded-2xl bg-white/[0.06] border border-white/12 space-y-5">
                <div>
                  <div className="text-xs font-semibold text-amber-300">
                    Bahan Refleksi Bersama &amp; Tindak Lanjut
                  </div>
                  <h2 className="font-display font-bold text-2xl text-white mt-1 flex items-center gap-2">
                    <ShieldCheck className="w-6 h-6 text-sky-300" />
                    <span>Pembelajaran Temuan &amp; SOP Aktif</span>
                  </h2>
                </div>

                {madingData.pelanggaranList.length > 0 ? (
                  <div className="space-y-3">
                    {madingData.pelanggaranList.slice(0, 3).map((item) => (
                      <div
                        key={item.id || item.ncrNumber}
                        className="p-4 rounded-xl bg-white/[0.04] border border-white/10 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-amber-300">
                          <span className="font-semibold">
                            {item.violationCategory || item.severity} · {item.groupUnit || 'Lapangan'}
                          </span>
                          <span className="font-mono text-slate-300">{item.targetDate}</span>
                        </div>
                        <div className="text-sm font-semibold text-white">{item.productName}</div>
                        <p className="text-xs text-slate-300 line-clamp-2">
                          Lokasi: {item.inspectionNumber || '-'} — {item.description}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 rounded-xl bg-sky-950/30 border border-sky-400/20 text-sm text-sky-100">
                    Nihil temuan pelanggaran terbaru. Pertahankan kepatuhan K3, kedisiplinan kerja, dan standar mutu inspeksi di seluruh lini pemeriksaan.
                  </div>
                )}

                {madingData.approvedDocs.length > 0 && (
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <div className="text-xs font-semibold text-sky-300">
                      Dokumen SOP / Standar Mutu Berlaku
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-200">
                      {madingData.approvedDocs.map((doc) => (
                        <div
                          key={doc.id || doc.documentNumber}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate">
                            {doc.documentNumber} · {doc.title}
                          </span>
                          <span className="font-mono text-slate-400 shrink-0">
                            {doc.revisionNumber}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SLIDE 3: Struktur & Penanggung Jawab Grup QM-GP */}
          {activeSlide === 3 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-sky-300">
                    Profil Organisasi · Divisi QM-GP PT. TTRI
                  </div>
                  <h2 className="font-display font-bold text-2xl lg:text-3xl text-white mt-1 flex items-center gap-2.5">
                    <Users className="w-7 h-7 text-sky-300" />
                    <span>Pimpinan &amp; Penanggung Jawab Grup Operasional</span>
                  </h2>
                </div>
                <div className="text-xs text-slate-300 font-mono tabular-nums">
                  Total Personel Terdaftar: {orgMembers.length} Karyawan
                </div>
              </div>

              {/* Pimpinan Strip */}
              {madingData.leaders.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {madingData.leaders.slice(0, 4).map((m) => (
                    <div
                      key={m.id || m.idCardNumber}
                      className="p-4 rounded-xl bg-white/[0.06] border border-white/12 flex items-center gap-3.5"
                    >
                      {m.photoUrl ? (
                        <img
                          src={m.photoUrl}
                          alt={m.fullName}
                          className="w-12 h-12 rounded-lg object-cover border border-white/20 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-[#2563A6]/40 border border-white/15 flex items-center justify-center font-display font-bold text-lg text-white shrink-0">
                          {m.fullName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-sky-300 truncate">
                          {m.position}
                        </div>
                        <div className="font-display font-bold text-sm text-white truncate">
                          {m.fullName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-300">
                          ID: {m.idCardNumber} · Skill Lv.{m.skillLevel}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 3 Groups Roster Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {madingData.groupCards.map((card) => (
                  <div
                    key={card.group}
                    className="p-6 rounded-2xl bg-white/[0.06] border border-white/12 space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <span className="font-display font-bold text-xl text-white">
                        {card.group}
                      </span>
                      <span className="font-mono text-xs text-sky-300 tabular-nums">
                        {card.count} / 20 Anggota
                      </span>
                    </div>

                    <div className="space-y-3 text-sm">
                      <div>
                        <div className="text-[11px] text-slate-400">Penanggung Jawab (PJ)</div>
                        <div className="font-semibold text-white mt-0.5">
                          {card.pj ? card.pj.fullName : 'Belum ditentukan'}
                        </div>
                        {card.pj && (
                          <div className="font-mono text-xs text-sky-300">
                            ID Card: {card.pj.idCardNumber} · Skill Lv.{card.pj.skillLevel}
                          </div>
                        )}
                      </div>
                      <div className="pt-2 border-t border-white/10">
                        <div className="text-[11px] text-slate-400">Wakil Penanggung Jawab</div>
                        <div className="font-semibold text-white mt-0.5">
                          {card.wpj ? card.wpj.fullName : 'Belum ditentukan'}
                        </div>
                        {card.wpj && (
                          <div className="font-mono text-xs text-sky-300">
                            ID Card: {card.wpj.idCardNumber} · Skill Lv.{card.wpj.skillLevel}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Navigation & Progress Bar */}
      <footer className="relative z-10 px-6 lg:px-10 py-3.5 border-t border-white/12 bg-[#081320]/75 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <Monitor className="w-3.5 h-3.5 text-sky-300" />
          <span>Mode Mading Digital QM-GP</span>
          <span aria-hidden="true">·</span>
          <span>
            Slide {activeSlide + 1} / {SLIDE_LABELS.length}:{' '}
            <strong className="text-white">{SLIDE_LABELS[activeSlide]}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setActiveSlide((prev) => (prev - 1 + SLIDE_LABELS.length) % SLIDE_LABELS.length)
            }
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Slide sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5">
            {SLIDE_LABELS.map((lbl, i) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setActiveSlide(i)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  activeSlide === i ? 'w-7 bg-[#2563A6]' : 'w-2 bg-white/25 hover:bg-white/45'
                }`}
                aria-label={`Buka slide ${lbl}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setActiveSlide((prev) => (prev + 1) % SLIDE_LABELS.length)}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Slide berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-400">
          <Clock className="w-3.5 h-3.5" />
          <span>Panah Kiri/Kanan: Pindah Slide · Spasi: Jeda · Esc: Keluar</span>
        </div>
      </footer>

      {/* Custom Bulletin Editor Modal (Admin/Supervisor) */}
      {editingBulletin && (
        <div className="fixed inset-0 z-[110] bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBulletin}
            className="bg-white text-[#102A43] rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display font-bold text-base">
                Edit Pesan Publikasi Mading Digital
              </h3>
              <button
                type="button"
                onClick={() => setEditingBulletin(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {bulletinError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {bulletinError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Judul Publikasi / Pengumuman
              </label>
              <input
                type="text"
                maxLength={150}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Contoh: Fokus Keselamatan & Kualitas Pekan Ini"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Isi Pesan Refleksi / Pengumuman Mading
              </label>
              <textarea
                rows={4}
                maxLength={1500}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder="Tuliskan pesan refleksi, arahan pimpinan, atau informasi publikasi divisi... (Kosongkan untuk reset ke pesan default)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Penandatangan / Sumber Pesan
              </label>
              <input
                type="text"
                maxLength={120}
                value={draftAuthor}
                onChange={(e) => setDraftAuthor(e.target.value)}
                placeholder="Pimpinan Divisi QM-GP"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingBulletin(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingBulletin}
                className="px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingBulletin ? 'Menyimpan...' : 'Simpan ke Mading'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
