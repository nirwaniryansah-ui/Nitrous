import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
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
import { LanguageSwitcher, useLanguage } from '../contexts/LanguageContext';
import { saveMadingBulletin } from '../lib/dbService';
import { resolveEffectiveCollagePhotos } from '../lib/collageService';
import {
  resolveEffectiveSafetyVideo,
  resolveSafeVideoSource,
} from '../lib/safetyVideoService';
import {
  DEFAULT_BRAND_TITLE,
  DEFAULT_DASHBOARD_BG_URL,
  DEFAULT_LOGO_URL,
  DEFAULT_SAFETY_VIDEO_URL,
  ORG_OPERATIONAL_GROUPS,
  resolveDailyTargets,
  type CapaRecord,
  type CollagePhoto,
  type CustomMadingBulletin,
  type InspectionGroupUnit,
  type InspectionPhoto,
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
  photos?: InspectionPhoto[];
  collagePhotos?: CollagePhoto[];
  isAdmin?: boolean;
  canEditMading?: boolean;
  onOpenCollageManager?: () => void;
  onOpenSafetyVideoManager?: () => void;
  onRefresh?: () => Promise<void>;
}

interface EvidenceSlideItem {
  id: string;
  imageUrl: string;
  kind: 'sanction' | 'evaluation';
  title: string;
  description: string;
  personName: string;
  idCard: string;
  groupUnit: string;
  picName: string;
  dateLabel: string;
  refNumber: string;
  caption: string;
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

const REFLECTION_PILLARS_ZH: ReflectionMessage[] = [
  {
    pillar: '诚信与检验数据真实性',
    headline: '每一个检验数据，都是我们责任心的体现。',
    message:
      '宽幅钢、型钢和圆钢的检验结果直接决定客户对 PT. TTRI 的信任。严禁篡改测量数据或隐瞒任何细微缺陷。',
    actionFocus: '核查现场实际 · 客观记录问题 · 如实向上汇报。',
  },
  {
    pillar: '职业健康与安全生产 (K3)',
    headline: '家人正在平安等我们今天下班回家。',
    message:
      'PT IMIP 钢坯检验区存在重型设备及高温物料风险。请全程正确佩戴劳保用品，遵守安全通道规定，相互提醒班组同事。',
    actionFocus: '安全帽、劳保鞋、手套及护目镜必须规范佩戴。',
  },
  {
    pillar: '遵守 SOP 与工作纪律',
    headline: '严明纪律是打造可靠高效团队的基石。',
    message:
      '准时上岗、清晰交接班并严格执行标准作业程序，有助于避免班组重复失误和作业延误。',
    actionFocus: '班前早会沟通 · 严格执行作业指导 · 善始善终完成任务。',
  },
  {
    pillar: '团队协作与班组担当',
    headline: 'A、B、C 班组齐心协力，每日目标方能圆满达成。',
    message:
      '班组长、副班组长及每位成员都肩负重要职责。未达成目标时应客观分析原因，持续改进次日工作。',
    actionFocus: '保持开放沟通 · 复盘现场障碍 · 成员间互帮互助。',
  },
  {
    pillar: '职业道德与相互尊重',
    headline: '健康和谐的工作环境才能孕育卓越品质。',
    message:
      '注意沟通方式，杜绝不当言行，在主管、班组长、统计员和现场员工之间建立相互尊重的工作氛围。',
    actionFocus: '相互尊重 · 礼貌沟通 · 爱护公司资产。',
  },
];

const SLIDE_LABELS = [
  'Refleksi & Publikasi Divisi',
  'Capaian Target Harian',
  'Prestasi & Pembelajaran',
  'Foto Sanksi & Evaluasi',
  'Struktur & PJ Grup',
  'Kolase Foto Divisi',
  'Video Keselamatan K3',
];

const SLIDE_LABELS_ZH = [
  '员工反思与部门公告',
  '每日目标达成情况',
  '表彰与经验学习',
  '违纪处罚与评估照片',
  '组织架构与班组长',
  '部门照片拼图',
  'K3 安全教育视频',
];

const EVIDENCE_SLIDE_INDEX = 3;
const COLLAGE_SLIDE_INDEX = 5;
const VIDEO_SLIDE_INDEX = 6;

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

function findMemberForNcr(item: NcrRecord, members: OrgMember[]): OrgMember | null {
  const idCandidates = [item.employeeIdCard, item.lotNumber]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);

  if (idCandidates.length > 0) {
    const byId = members.find((m) =>
      idCandidates.includes(String(m.idCardNumber || '').trim().toLowerCase())
    );
    if (byId) return byId;
  }

  const targetName = String(item.responsiblePerson || '').trim().toLowerCase();
  if (targetName) {
    const byName = members.find(
      (m) => String(m.fullName || '').trim().toLowerCase() === targetName
    );
    if (byName) return byName;
  }

  return null;
}

function EmployeeAvatar({
  photoUrl,
  name,
  tone,
  size = 'md',
}: {
  photoUrl?: string;
  name: string;
  tone: 'emerald' | 'amber';
  size?: 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const sizeClass =
    size === 'lg' ? 'w-14 h-14 sm:w-16 sm:h-16 text-lg' : 'w-12 h-12 sm:w-14 sm:h-14 text-base';
  const toneClass =
    tone === 'emerald'
      ? 'border-emerald-400/45 bg-emerald-900/60 text-emerald-100'
      : 'border-amber-400/45 bg-amber-900/50 text-amber-100';
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-xl object-cover object-top border ${toneClass} shrink-0 shadow-md`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl border ${toneClass} flex items-center justify-center font-display font-bold shrink-0 shadow-md`}
      aria-label={name}
    >
      {initial}
    </div>
  );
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
  photos = [],
  collagePhotos = [],
  isAdmin = false,
  canEditMading = false,
  onOpenCollageManager,
  onOpenSafetyVideoManager,
  onRefresh,
}: ScreenSaverModeProps) {
  const effectiveCollage = useMemo(
    () => resolveEffectiveCollagePhotos(collagePhotos),
    [collagePhotos]
  );
  const safetyVideo = useMemo(
    () => resolveEffectiveSafetyVideo(settings),
    [settings]
  );
  const [useFallbackVideo, setUseFallbackVideo] = useState(false);
  const resolvedVideoSrc = useMemo(
    () =>
      resolveSafeVideoSource(
        useFallbackVideo ? DEFAULT_SAFETY_VIDEO_URL : safetyVideo.videoUrl
      ),
    [safetyVideo.videoUrl, useFallbackVideo]
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoMuted, setVideoMuted] = useState(false);
  const videoMutedRef = useRef(videoMuted);
  videoMutedRef.current = videoMuted;
  const [videoLoop, setVideoLoop] = useState(false);
  const [videoPaused, setVideoPaused] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [autoplayMutedNotice, setAutoplayMutedNotice] = useState(false);

  useEffect(() => {
    setUseFallbackVideo(false);
    setVideoError(false);
  }, [safetyVideo.videoUrl]);
  const { profile } = useAuth();
  const {
    tr,
    isZh,
    dateLocale,
    collageText,
    brandTitleLabel,
    groupUnitLabel,
    orgPositionLabel,
    violationTitle,
  } = useLanguage();
  const activeSlideLabels = isZh ? SLIDE_LABELS_ZH : SLIDE_LABELS;
  const activePillars = isZh ? REFLECTION_PILLARS_ZH : REFLECTION_PILLARS;
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [intervalSec, setIntervalSec] = useState<10 | 15 | 30>(15);
  const [reflectionIdx, setReflectionIdx] = useState(0);
  const [sanctionIdx, setSanctionIdx] = useState(0);
  const [evalIdx, setEvalIdx] = useState(0);
  const [zoomedEvidence, setZoomedEvidence] = useState<EvidenceSlideItem | null>(null);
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

  const brandTitle = brandTitleLabel(settings?.brandTitle || DEFAULT_BRAND_TITLE);
  const logoSrc = settings?.logoUrl || DEFAULT_LOGO_URL;
  const bgImageUrl =
    activeSlide === COLLAGE_SLIDE_INDEX && effectiveCollage[0]?.imageUrl
      ? effectiveCollage[0].imageUrl
      : settings?.dashboardBgUrl || DEFAULT_DASHBOARD_BG_URL;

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

  // Prevent background page scroll while Screen Saver overlay is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Auto-advance slides (let K3 video play fully until onEnded when on Video slide)
  useEffect(() => {
    if (!open || !isPlaying || editingBulletin || zoomedEvidence || activeSlide === VIDEO_SLIDE_INDEX) {
      return;
    }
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
  }, [open, isPlaying, intervalSec, editingBulletin, zoomedEvidence, activeSlide]);

  // Attempt smooth autoplay when entering the K3 Safety Video slide
  useEffect(() => {
    if (!open || activeSlide !== VIDEO_SLIDE_INDEX || resolvedVideoSrc.kind !== 'video') return;
    setVideoError(false);
    setAutoplayMutedNotice(false);
    setVideoPaused(false);
    const el = videoRef.current;
    if (!el) return;
    try {
      if (el.readyState >= 1) {
        el.currentTime = 0;
      }
    } catch {
      // Ignore seek error before metadata loads
    }
    el.muted = videoMutedRef.current;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        el.muted = true;
        setVideoMuted(true);
        setAutoplayMutedNotice(true);
        el.play().catch(() => {
          setVideoPaused(true);
        });
      });
    }
  }, [open, activeSlide, resolvedVideoSrc.kind, resolvedVideoSrc.src]);

  // Keyboard shortcuts (Esc, Left, Right, Space)
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (editingBulletin) return;
      if (e.key === 'Escape') {
        if (zoomedEvidence) {
          setZoomedEvidence(null);
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onClose();
      } else if (zoomedEvidence) {
        return;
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
  }, [open, onClose, editingBulletin, zoomedEvidence]);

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
        name: tr('Penerimaan 45%', '来料检验 45%'),
        actual: totalPenerimaan,
        target: penerimaanTarget,
        pct: hasStockpile ? roundPct(totalPenerimaan, penerimaanTarget) : 0,
        hasTarget: hasStockpile,
        met: hasStockpile && totalPenerimaan >= penerimaanTarget,
      },
      {
        name: tr('Baja Export', '出口钢材'),
        actual: totalExport,
        target: resolvedTargets.bajaExportTotal,
        pct: roundPct(totalExport, resolvedTargets.bajaExportTotal),
        hasTarget: resolvedTargets.bajaExportTotal > 0,
        met: totalExport >= resolvedTargets.bajaExportTotal,
      },
      {
        name: tr('Baja Balok', '型钢'),
        actual: totalBalok,
        target: resolvedTargets.bajaBalokTotal,
        pct: roundPct(totalBalok, resolvedTargets.bajaBalokTotal),
        hasTarget: resolvedTargets.bajaBalokTotal > 0,
        met: totalBalok >= resolvedTargets.bajaBalokTotal,
      },
      {
        name: tr('Baja Bulat', '圆钢'),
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

    const photoMap = new Map<string, InspectionPhoto>();
    photos.forEach((p) => {
      if (p.id) photoMap.set(p.id, p);
    });

    const sanctionPhotos: EvidenceSlideItem[] = [];
    const seenSanctionIds = new Set<string>();
    const evaluationPhotos: EvidenceSlideItem[] = [];
    const seenEvalIds = new Set<string>();

    // 1. Collect sanction photos from Violation NCR records
    ncrs
      .filter((n) => n.reportType !== 'Prestasi')
      .forEach((n) => {
        (n.sanctionPhotoIds || []).forEach((pid) => {
          if (seenSanctionIds.has(pid)) return;
          const p = photoMap.get(pid);
          if (!p?.storageUrl) return;
          seenSanctionIds.add(pid);
          sanctionPhotos.push({
            id: pid,
            imageUrl: p.storageUrl,
            kind: 'sanction',
            title: n.violationCategory
              ? violationTitle(n.violationCategory)
              : n.productName || tr('Sanksi Indisipliner', '违纪处罚'),
            description: n.productName || n.description || '',
            personName: n.responsiblePerson || '-',
            idCard: n.employeeIdCard || n.lotNumber || '',
            groupUnit: n.groupUnit || '',
            picName: n.createdByName || '',
            dateLabel: n.targetDate || p.uploadedAt || '',
            refNumber: n.ncrNumber,
            caption: p.caption || tr('Foto Sanksi Indisipliner', '违纪处罚照片'),
          });
        });
      });

    // 2. Collect sanction & evaluation photos from CAPA Follow-up Evaluation records
    const ncrById = new Map<string, NcrRecord>();
    ncrs.forEach((n) => {
      if (n.id) ncrById.set(n.id, n);
    });

    capas.forEach((c) => {
      const linkedNcr = c.ncrId ? ncrById.get(c.ncrId) : undefined;
      const personName = c.employeeName || linkedNcr?.responsiblePerson || '-';
      const idCard = c.employeeIdCard || linkedNcr?.employeeIdCard || '';
      const groupUnit = linkedNcr?.groupUnit || '';
      const picLabel = c.picName
        ? c.picIdCard
          ? `${c.picName} (${c.picIdCard})`
          : c.picName
        : '';

      (c.sanctionPhotoIds || []).forEach((pid) => {
        if (seenSanctionIds.has(pid)) return;
        const p = photoMap.get(pid);
        if (!p?.storageUrl) return;
        seenSanctionIds.add(pid);
        sanctionPhotos.push({
          id: pid,
          imageUrl: p.storageUrl,
          kind: 'sanction',
          title: c.violationCategory
            ? violationTitle(c.violationCategory)
            : tr('Sanksi Indisipliner', '违纪处罚'),
          description: c.correctiveAction || linkedNcr?.productName || '',
          personName,
          idCard,
          groupUnit,
          picName: picLabel,
          dateLabel: c.deadline || p.uploadedAt || '',
          refNumber: c.capaNumber || c.ncrNumber,
          caption: p.caption || tr('Foto Sanksi Indisipliner', '违纪处罚照片'),
        });
      });

      (c.evaluationPhotoIds || []).forEach((pid) => {
        if (seenEvalIds.has(pid)) return;
        const p = photoMap.get(pid);
        if (!p?.storageUrl) return;
        seenEvalIds.add(pid);
        evaluationPhotos.push({
          id: pid,
          imageUrl: p.storageUrl,
          kind: 'evaluation',
          title: c.violationCategory
            ? violationTitle(c.violationCategory)
            : tr('Dokumentasi Evaluasi Tindak Lanjut', '跟进评估记录'),
          description: c.correctiveAction || c.effectivenessResult || c.preventiveAction || '',
          personName,
          idCard,
          groupUnit,
          picName: picLabel,
          dateLabel: c.deadline || p.uploadedAt || '',
          refNumber: c.capaNumber || c.ncrNumber,
          caption: p.caption || tr('Foto Dokumentasi Evaluasi', '评估记录照片'),
        });
      });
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
      photoMap,
      sanctionPhotos,
      evaluationPhotos,
      openCapaCount: capas.filter((c) => c.status !== 'Closed').length,
    };
  }, [inspections, stockpileTargets, ncrs, capas, documents, orgMembers, photos, tr, violationTitle]);

  // Keep spotlight indices in bounds & auto-cycle photos on Evidence slide
  useEffect(() => {
    setSanctionIdx((idx) =>
      madingData.sanctionPhotos.length > 0 ? idx % madingData.sanctionPhotos.length : 0
    );
  }, [madingData.sanctionPhotos.length]);

  useEffect(() => {
    setEvalIdx((idx) =>
      madingData.evaluationPhotos.length > 0 ? idx % madingData.evaluationPhotos.length : 0
    );
  }, [madingData.evaluationPhotos.length]);

  useEffect(() => {
    if (!open || !isPlaying || editingBulletin || zoomedEvidence) return;
    if (activeSlide !== EVIDENCE_SLIDE_INDEX) return;
    if (madingData.sanctionPhotos.length <= 1 && madingData.evaluationPhotos.length <= 1) return;
    const cycle = window.setInterval(() => {
      if (madingData.sanctionPhotos.length > 1) {
        setSanctionIdx((i) => (i + 1) % madingData.sanctionPhotos.length);
      }
      if (madingData.evaluationPhotos.length > 1) {
        setEvalIdx((i) => (i + 1) % madingData.evaluationPhotos.length);
      }
    }, 5000);
    return () => window.clearInterval(cycle);
  }, [
    open,
    isPlaying,
    editingBulletin,
    zoomedEvidence,
    activeSlide,
    madingData.sanctionPhotos.length,
    madingData.evaluationPhotos.length,
  ]);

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
      setBulletinError(
        err?.message ||
          tr(
            'Gagal menyimpan publikasi Mading Digital.',
            '保存电子看板公告失败。'
          )
      );
    } finally {
      setSavingBulletin(false);
    }
  };

  if (!open) return null;

  const currentReflection = activePillars[reflectionIdx];
  const timeFormatted = now.toLocaleTimeString(dateLocale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const dateFormatted = now.toLocaleDateString(dateLocale, {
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
      aria-label={tr(
        'Mode Layar Mading Digital & Screen Saver Divisi QM-GP',
        'QM-GP 部门电子看板与屏保展示模式'
      )}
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
              {tr(
                'Mading Digital & Refleksi Karyawan · Kawasan PT IMIP',
                '电子看板与员工反思 · PT IMIP 园区'
              )}
            </div>
            <h1 className="font-display font-bold text-lg lg:text-xl tracking-tight text-white truncate">
              {brandTitle} · PT. TTRI
            </h1>
          </div>
        </div>

        {/* Slide Switcher Tabs */}
        <nav className="hidden xl:flex items-center gap-1 p-1 rounded-lg bg-white/8 border border-white/10">
          {activeSlideLabels.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setActiveSlide(idx)}
              className={`px-2.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:block text-right pr-3 border-r border-white/15">
            <div className="font-mono text-lg font-bold text-white tabular-nums leading-tight">
              {timeFormatted}
            </div>
            <div className="text-[11px] text-slate-300">{dateFormatted}</div>
          </div>

          <LanguageSwitcher variant="dark" />

          {isAdmin && onOpenCollageManager && (
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onOpenCollageManager();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563A6]/80 hover:bg-[#2563A6] text-xs font-medium text-white transition-colors cursor-pointer"
              title={tr(
                'Kelola Kolase Foto & Screen Saver (Khusus Administrator)',
                '管理照片拼图与屏保（仅管理员）'
              )}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{tr('Kelola Kolase', '管理拼图')}</span>
            </button>
          )}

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
              title={tr(
                'Ubah Pesan Pengumuman / Refleksi Mading',
                '编辑电子看板公告 / 反思内容'
              )}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{tr('Tulis Mading', '编辑公告')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white transition-colors cursor-pointer"
            title={
              isPlaying
                ? tr('Jeda rotasi slide', '暂停幻灯片轮播')
                : tr('Lanjutkan rotasi slide', '继续幻灯片轮播')
            }
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {isPlaying ? tr('Jeda', '暂停') : tr('Putar', '播放')}
            </span>
          </button>

          <select
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value) as 10 | 15 | 30)}
            aria-label={tr('Durasi pergantian slide', '幻灯片切换间隔')}
            className="px-2.5 py-2 rounded-lg bg-white/10 border border-white/15 text-xs font-mono text-white focus:outline-none cursor-pointer"
          >
            <option value={10} className="bg-[#102A43] text-white">
              {tr('10 dtk', '10 秒')}
            </option>
            <option value={15} className="bg-[#102A43] text-white">
              {tr('15 dtk', '15 秒')}
            </option>
            <option value={30} className="bg-[#102A43] text-white">
              {tr('30 dtk', '30 秒')}
            </option>
          </select>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/18 text-white transition-colors cursor-pointer"
            title={
              isFullscreen
                ? tr('Keluar layar penuh', '退出全屏')
                : tr('Layar penuh (TV / Monitor)', '全屏显示（电视/显示器）')
            }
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
            <span>{tr('Keluar', '退出')}</span>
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
                    <span>{tr('Refleksi Karyawan QM-GP', 'QM-GP 员工反思')}</span>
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
                      {tr('Pesan Sebelumnya', '上一条')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReflectionIdx((r) => (r + 1) % REFLECTION_PILLARS.length)
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
                    >
                      {tr('Pesan Berikutnya', '下一条')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Custom Division Bulletin & Quick Publication Stats */}
              <div className="lg:col-span-4 flex flex-col justify-between gap-5">
                <div className="flex-1 p-6 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-amber-300">
                      {tr('Papan Publikasi Resmi Divisi', '部门官方公告栏')}
                    </div>
                    <h3 className="font-display font-bold text-xl text-white">
                      {bulletin?.title ||
                        tr(
                          'Komitmen Mutu & Keselamatan Area Slab Baja',
                          '钢坯检验区质量与安全承诺'
                        )}
                    </h3>
                    <p className="text-sm text-slate-200 leading-relaxed">
                      {bulletin?.body ||
                        tr(
                          'Seluruh personel GRUP A, GRUP B, dan GRUP C diharapkan melakukan verifikasi ID Card sebelum pengisian laporan harian serta menjaga standar pemeriksaan Baja Lebar, Balok, dan Bulat sesuai SOP PT. TTRI.',
                          '请 A、B、C 班组全体人员在填写日报前完成工牌核验，并严格按照 PT. TTRI SOP 执行宽幅钢、型钢和圆钢检验标准。'
                        )}
                    </p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-white/10 text-xs text-slate-300 flex items-center justify-between">
                    <span>
                      {bulletin?.author || tr('Divisi QM-GP PT. TTRI', 'PT. TTRI QM-GP 部门')}
                    </span>
                    <span>{bulletin?.updatedAt || madingData.activeDate}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300">
                      {tr('Personel', '在册人员')}
                    </div>
                    <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                      {orgMembers.length}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300">
                      {tr('Prestasi', '表彰记录')}
                    </div>
                    <div className="font-mono text-2xl font-bold text-emerald-400 mt-1 tabular-nums">
                      {ncrs.filter((n) => n.reportType === 'Prestasi').length}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300">
                      {tr('Tindak Lanjut', '待跟进')}
                    </div>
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
                    {tr(
                      `Publikasi Kinerja Harian · Tanggal Data ${madingData.activeDate}`,
                      `每日绩效发布 · 数据日期 ${madingData.activeDate}`
                    )}
                  </div>
                  <h2 className="font-display font-bold text-2xl lg:text-3xl text-white mt-1">
                    {tr(
                      'Capaian Target Pemeriksaan Baja (Dibagi 3 Grup)',
                      '钢材检验目标达成情况（分 3 个班组）'
                    )}
                  </h2>
                </div>
                <div className="text-xs text-slate-300 font-mono tabular-nums">
                  {tr('Export', '出口')}: {madingData.resolvedTargets.bajaExportPerGroup}
                  {tr('/grup', '/组')} · {tr('Balok', '型钢')}:{' '}
                  {madingData.resolvedTargets.bajaBalokPerGroup}
                  {tr('/grup', '/组')} · {tr('Bulat', '圆钢')}:{' '}
                  {madingData.resolvedTargets.bajaBulatPerGroup}
                  {tr('/grup', '/组')}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Line Chart Panel */}
                <div className="lg:col-span-7 p-6 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <TrendingUp className="w-4 h-4 text-sky-300" />
                      <span>
                        {tr(
                          'Grafik Garis Capaian Target Gabungan (%)',
                          '综合目标达成率折线图 (%)'
                        )}
                      </span>
                    </div>
                    <span className="text-xs text-slate-300">
                      {tr(
                        'Merah = Belum Target · Hijau = Tercapai',
                        '红色 = 未达标 · 绿色 = 已达标'
                      )}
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
                              `${p.pct}% (${p.actual.toLocaleString(dateLocale)} / ${p.target.toLocaleString(dateLocale)} ${tr('btg', '根')})`,
                              p.met ? tr('Tercapai', '已达标') : tr('Belum Target', '未达标'),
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
                          label={{
                            value: tr('Target 100%', '目标 100%'),
                            position: 'insideTopRight',
                            fill: '#34D399',
                            fontSize: 11,
                          }}
                        />
                        <ReferenceLine
                          y={50}
                          stroke="#F87171"
                          strokeDasharray="3 3"
                          label={{
                            value: tr('Min. 50%', '最低 50%'),
                            position: 'insideBottomRight',
                            fill: '#F87171',
                            fontSize: 11,
                          }}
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
                          {groupUnitLabel(g.group)}
                        </span>
                        {g.metAll ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{tr('Target Tercapai', '目标已达成')}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-300">
                            <TrendingDown className="w-4 h-4" />
                            <span>{tr('Belum Mencapai Target', '尚未达成目标')}</span>
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-slate-200">
                        <div>
                          <span className="text-slate-400 block text-[10px]">
                            {tr('Export', '出口钢')}
                          </span>
                          <span className={g.ePct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                            {g.bajaExport} ({g.ePct}%)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">
                            {tr('Balok', '型钢')}
                          </span>
                          <span className={g.blkPct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                            {g.bajaBalok} ({g.blkPct}%)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">
                            {tr('Bulat', '圆钢')}
                          </span>
                          <span className={g.bltPct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                            {g.bajaBulat} ({g.bltPct}%)
                          </span>
                        </div>
                      </div>
                      {g.reasons.length > 0 && (
                        <div className="text-[11px] text-amber-200 pt-1 border-t border-white/10">
                          {tr('Refleksi kendala', '未达标原因')}: {g.reasons[0]}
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
                      {tr('Apresiasi Kinerja Personel', '人员优秀绩效表彰')}
                    </div>
                    <h2 className="font-display font-bold text-2xl text-white mt-1 flex items-center gap-2">
                      <Award className="w-6 h-6 text-emerald-400" />
                      <span>{tr('Catatan Prestasi Karyawan', '员工表彰记录')}</span>
                    </h2>
                  </div>
                </div>

                {madingData.prestasiList.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-300 border border-dashed border-white/15 rounded-xl">
                    {tr(
                      'Belum ada catatan prestasi tercatat. Terus berikan kinerja terbaik di lapangan!',
                      '暂无表彰记录，请在现场继续保持优异表现！'
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {madingData.prestasiList.map((item) => {
                      const isTeam =
                        String(item.employeeIdCard || item.lotNumber || '').toUpperCase() === 'TIM';
                      const matched = isTeam ? null : findMemberForNcr(item, orgMembers);
                      const displayName = matched?.fullName || item.responsiblePerson || '-';
                      const idCard =
                        matched?.idCardNumber || item.employeeIdCard || item.lotNumber || '';
                      const unit = matched?.groupUnit || item.groupUnit || '';
                      const levelRaw = String(item.inspectionNumber || '').toUpperCase();
                      const awardLevelText =
                        levelRaw === 'DIVISI' || levelRaw === 'DIVIS'
                          ? tr('Tingkat Divisi', '部门组级')
                          : levelRaw === 'DEPARTEMEN'
                          ? tr('Tingkat Departemen', '部级')
                          : levelRaw === 'KAWASAN'
                          ? tr('Tingkat Kawasan', '园区级')
                          : '';
                      return (
                        <div
                          key={item.id || item.ncrNumber}
                          className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-start gap-3.5"
                        >
                          {isTeam ? (
                            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-emerald-400/45 bg-emerald-900/60 text-emerald-100 flex items-center justify-center shrink-0 shadow-md">
                              <Users className="w-7 h-7" />
                            </div>
                          ) : (
                            <EmployeeAvatar
                              photoUrl={matched?.photoUrl}
                              name={displayName}
                              tone="emerald"
                              size="lg"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-display font-bold text-sm sm:text-base text-white truncate">
                                  {displayName}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-emerald-300 mt-0.5">
                                  {isTeam ? (
                                    <span className="font-semibold text-emerald-200">
                                      {tr('Prestasi Tim', '团队表彰')}
                                    </span>
                                  ) : (
                                    idCard && (
                                      <span className="font-mono font-semibold text-emerald-200">
                                        {tr('ID', '工号')}: {idCard}
                                      </span>
                                    )
                                  )}
                                  {matched?.position && (
                                    <span>· {orgPositionLabel(matched.position)}</span>
                                  )}
                                  <span>
                                    · {unit ? groupUnitLabel(unit) : tr('Divisi QM-GP', 'QM-GP 部门')}
                                  </span>
                                  {awardLevelText && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 font-semibold text-[10px]">
                                      {awardLevelText}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="font-mono text-xs text-emerald-300 shrink-0">
                                {item.targetDate}
                              </span>
                            </div>
                            <div className="text-sm font-semibold text-white pt-1 border-t border-emerald-500/20">
                              {item.productName}
                            </div>
                            {item.teamMembers && (
                              <div className="text-[11px] text-emerald-200/90 line-clamp-2">
                                {tr('Anggota', '成员')}: {item.teamMembers}
                              </div>
                            )}
                            <p className="text-xs text-slate-200 line-clamp-2">{item.description}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Workplace Reflection & Controlled Docs */}
              <div className="p-6 lg:p-8 rounded-2xl bg-white/[0.06] border border-white/12 space-y-5">
                <div>
                  <div className="text-xs font-semibold text-amber-300">
                    {tr(
                      'Bahan Refleksi Bersama & Tindak Lanjut',
                      '共同反思与改进跟进'
                    )}
                  </div>
                  <h2 className="font-display font-bold text-2xl text-white mt-1 flex items-center gap-2">
                    <ShieldCheck className="w-6 h-6 text-sky-300" />
                    <span>
                      {tr('Pembelajaran Temuan & SOP Aktif', '问题警示与现行 SOP')}
                    </span>
                  </h2>
                </div>

                {madingData.pelanggaranList.length > 0 ? (
                  <div className="space-y-3">
                    {madingData.pelanggaranList.slice(0, 3).map((item) => {
                      const isTeam =
                        (item.employeeIdCard || item.lotNumber || '').toUpperCase() === 'TIM';
                      const matched = isTeam ? null : findMemberForNcr(item, orgMembers);
                      const displayName = matched?.fullName || item.responsiblePerson || '-';
                      const idCard =
                        matched?.idCardNumber || item.employeeIdCard || item.lotNumber || '';
                      const unit = matched?.groupUnit || item.groupUnit || '';
                      return (
                        <div
                          key={item.id || item.ncrNumber}
                          className="p-4 rounded-xl bg-white/[0.04] border border-white/10 flex items-start gap-3.5"
                        >
                          {isTeam ? (
                            <div className="w-11 h-11 rounded-xl border border-amber-400/45 bg-amber-900/50 text-amber-100 flex items-center justify-center shrink-0">
                              <Users className="w-5 h-5" />
                            </div>
                          ) : (
                            <EmployeeAvatar
                              photoUrl={matched?.photoUrl}
                              name={displayName}
                              tone="amber"
                              size="md"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-amber-300">
                                  <span className="font-semibold">
                                    {item.violationCategory
                                      ? violationTitle(item.violationCategory)
                                      : item.severity}
                                  </span>
                                  <span>
                                    · {unit ? groupUnitLabel(unit) : tr('Lapangan', '现场')}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mt-0.5">
                                  <span className="font-semibold text-white">{displayName}</span>
                                  {isTeam ? (
                                    <span className="text-[11px] font-semibold text-amber-200">
                                      {tr('Pelanggaran Tim', '团队违规')}
                                    </span>
                                  ) : (
                                    idCard && (
                                      <span className="font-mono text-[11px] text-sky-300">
                                        {tr('ID', '工号')}: {idCard}
                                      </span>
                                    )
                                  )}
                                  {matched?.position && (
                                    <span className="text-[11px] text-slate-300">
                                      · {orgPositionLabel(matched.position)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="font-mono text-xs text-slate-300 shrink-0">
                                {item.targetDate}
                              </span>
                            </div>
                            <div className="text-sm font-semibold text-white pt-1 border-t border-white/10">
                              {item.productName}
                            </div>
                            {item.teamMembers && (
                              <div className="text-[11px] text-amber-200/90 line-clamp-2">
                                {tr('Anggota', '成员')}: {item.teamMembers}
                              </div>
                            )}
                            <p className="text-xs text-slate-300 line-clamp-2">
                              {tr('Lokasi', '地点')}: {item.inspectionNumber || '-'} —{' '}
                              {item.description}
                            </p>
                            {(item.sanctionPhotoIds || []).length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {(item.sanctionPhotoIds || []).slice(0, 3).map((pid, pIdx) => {
                                  const photo = madingData.photoMap.get(pid);
                                  if (!photo?.storageUrl) return null;
                                  return (
                                    <button
                                      key={pid}
                                      type="button"
                                      onClick={() =>
                                        setZoomedEvidence({
                                          id: pid,
                                          imageUrl: photo.storageUrl,
                                          kind: 'sanction',
                                          title: item.violationCategory
                                            ? violationTitle(item.violationCategory)
                                            : tr('Sanksi Indisipliner', '违纪处罚'),
                                          description: item.productName || item.description || '',
                                          personName: displayName,
                                          idCard,
                                          groupUnit: unit,
                                          picName: item.createdByName || '',
                                          dateLabel: item.targetDate || '',
                                          refNumber: item.ncrNumber,
                                          caption:
                                            photo.caption ||
                                            `${tr('Foto Sanksi', '处罚照片')} ${pIdx + 1}`,
                                        })
                                      }
                                      className="relative group w-11 h-11 rounded-lg overflow-hidden border border-red-400/50 bg-slate-900 shrink-0 cursor-pointer hover:border-red-300 transition-colors"
                                      title={tr(
                                        'Klik untuk perbesar foto sanksi indisipliner',
                                        '点击放大查看违纪处罚照片'
                                      )}
                                    >
                                      <img
                                        src={photo.storageUrl}
                                        alt={photo.caption || tr('Foto Sanksi', '处罚照片')}
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  );
                                })}
                                <span className="text-[10px] font-semibold text-red-300 flex items-center gap-1">
                                  <ShieldAlert className="w-3 h-3" />
                                  {tr('Foto Sanksi', '处罚照片')} ({(item.sanctionPhotoIds || []).length})
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-5 rounded-xl bg-sky-950/30 border border-sky-400/20 text-sm text-sky-100">
                    {tr(
                      'Nihil temuan pelanggaran terbaru. Pertahankan kepatuhan K3, kedisiplinan kerja, dan standar mutu inspeksi di seluruh lini pemeriksaan.',
                      '近期无违规记录，请继续保持各检验线的安全环保 (K3) 合规、工作纪律与检验质量标准。'
                    )}
                  </div>
                )}

                {madingData.approvedDocs.length > 0 && (
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <div className="text-xs font-semibold text-sky-300">
                      {tr('Dokumen SOP / Standar Mutu Berlaku', '现行有效 SOP / 质量标准文件')}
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

          {/* SLIDE 3: Foto Sanksi Indisipliner & Dokumentasi Evaluasi (Otomatis dari Laporan & Evaluasi) */}
          {activeSlide === EVIDENCE_SLIDE_INDEX && (() => {
            const sanctionItems = madingData.sanctionPhotos;
            const evalItems = madingData.evaluationPhotos;
            const activeSanction = sanctionItems[sanctionIdx] || null;
            const activeEval = evalItems[evalIdx] || null;

            return (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>
                        {tr(
                          'Sinkronisasi Otomatis · Laporan Pelanggaran & Evaluasi Tindak Lanjut',
                          '自动同步 · 违规报告与跟进评估'
                        )}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-2xl lg:text-3xl text-white mt-1">
                      {tr(
                        'Dokumentasi Foto Sanksi Indisipliner & Evaluasi',
                        '违纪处罚与跟进评估照片展示'
                      )}
                    </h2>
                  </div>
                  <div className="text-xs font-mono text-slate-300 tabular-nums">
                    {tr('Foto Sanksi', '处罚照片')}: {sanctionItems.length} ·{' '}
                    {tr('Foto Evaluasi', '评估照片')}: {evalItems.length}
                  </div>
                </div>

                {sanctionItems.length === 0 && evalItems.length === 0 ? (
                  <div className="p-12 rounded-2xl bg-white/[0.06] border border-dashed border-white/20 text-center space-y-2">
                    <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
                    <div className="font-display font-bold text-lg text-white">
                      {tr(
                        'Belum ada foto sanksi indisipliner atau dokumentasi evaluasi',
                        '暂无违纪处罚照片或评估记录照片'
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
                      {tr(
                        'Setiap foto yang diunggah pada menu Laporan Pelanggaran maupun Evaluasi Tindak Lanjut akan tampil secara otomatis di layar Screen Saver ini.',
                        '在“违规报告”或“跟进评估”中上传的所有照片将自动同步展示于此屏保页面。'
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                    {/* Left Panel: Foto Sanksi Indisipliner */}
                    <div className="p-5 rounded-2xl bg-red-950/25 border border-red-400/30 flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                          <div className="min-w-0">
                            <h3 className="font-display font-bold text-base sm:text-lg text-white truncate">
                              {tr('Foto Sanksi Indisipliner', '违纪处罚照片')}
                            </h3>
                            <p className="text-[11px] text-red-200/80">
                              {sanctionItems.length > 0
                                ? `${sanctionIdx + 1} / ${sanctionItems.length} ${tr('dokumentasi', '张照片')}`
                                : tr('Belum ada foto sanksi', '暂无处罚照片')}
                            </p>
                          </div>
                        </div>
                        {sanctionItems.length > 1 && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setSanctionIdx(
                                  (i) => (i - 1 + sanctionItems.length) % sanctionItems.length
                                )
                              }
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                              aria-label={tr('Foto sanksi sebelumnya', '上一张处罚照片')}
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSanctionIdx((i) => (i + 1) % sanctionItems.length)
                              }
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                              aria-label={tr('Foto sanksi berikutnya', '下一张处罚照片')}
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {activeSanction ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setZoomedEvidence(activeSanction)}
                            className="relative w-full aspect-[16/10] max-h-[340px] rounded-xl overflow-hidden border border-red-400/35 bg-slate-950/80 cursor-pointer group"
                            title={tr('Klik untuk memperbesar foto', '点击放大查看')}
                          >
                            <img
                              src={activeSanction.imageUrl}
                              alt={activeSanction.caption || activeSanction.title}
                              className="w-full h-full object-contain bg-slate-950"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/90 to-transparent"
                            />
                            <div className="absolute inset-x-0 bottom-0 p-3.5 text-left">
                              <div className="text-sm font-bold text-white line-clamp-1">
                                {activeSanction.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-red-200 mt-0.5">
                                <span className="font-semibold text-white">
                                  {activeSanction.personName}
                                </span>
                                {activeSanction.idCard && (
                                  <span className="font-mono">
                                    ID: {activeSanction.idCard}
                                  </span>
                                )}
                                {activeSanction.groupUnit && (
                                  <span>· {groupUnitLabel(activeSanction.groupUnit)}</span>
                                )}
                                {activeSanction.dateLabel && (
                                  <span className="font-mono text-slate-300">
                                    · {activeSanction.dateLabel}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="text-xs text-slate-200 space-y-1">
                            {activeSanction.description && (
                              <p className="line-clamp-2 text-slate-200">
                                {activeSanction.description}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span>
                                {tr('Ref', '编号')}: {activeSanction.refNumber}
                              </span>
                              {activeSanction.picName && (
                                <span>
                                  {tr('PJ/Pelapor', '负责人')}: {activeSanction.picName}
                                </span>
                              )}
                            </div>
                          </div>

                          {sanctionItems.length > 1 && (
                            <div className="flex items-center gap-2 overflow-x-auto pb-1">
                              {sanctionItems.map((item, idx) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setSanctionIdx(idx)}
                                  className={`w-14 h-11 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                                    idx === sanctionIdx
                                      ? 'border-red-400 scale-105'
                                      : 'border-white/15 opacity-65 hover:opacity-100'
                                  }`}
                                >
                                  <img
                                    src={item.imageUrl}
                                    alt={item.caption}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex-1 min-h-[240px] rounded-xl border border-dashed border-red-400/25 flex items-center justify-center p-6 text-center text-xs text-slate-300">
                          {tr(
                            'Foto sanksi indisipliner yang diunggah pada Laporan Pelanggaran atau Evaluasi Tindak Lanjut akan otomatis tampil di sini.',
                            '在违规报告或跟进评估中上传的违纪处罚照片将自动显示在此处。'
                          )}
                        </div>
                      )}
                    </div>

                    {/* Right Panel: Foto Dokumentasi Evaluasi */}
                    <div className="p-5 rounded-2xl bg-sky-950/25 border border-sky-400/30 flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <h3 className="font-display font-bold text-base sm:text-lg text-white truncate">
                              {tr('Foto Dokumentasi Evaluasi', '跟进评估记录照片')}
                            </h3>
                            <p className="text-[11px] text-sky-200/80">
                              {evalItems.length > 0
                                ? `${evalIdx + 1} / ${evalItems.length} ${tr('dokumentasi', '张照片')}`
                                : tr('Belum ada foto evaluasi', '暂无评估照片')}
                            </p>
                          </div>
                        </div>
                        {evalItems.length > 1 && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setEvalIdx(
                                  (i) => (i - 1 + evalItems.length) % evalItems.length
                                )
                              }
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                              aria-label={tr('Foto evaluasi sebelumnya', '上一张评估照片')}
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEvalIdx((i) => (i + 1) % evalItems.length)
                              }
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                              aria-label={tr('Foto evaluasi berikutnya', '下一张评估照片')}
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {activeEval ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setZoomedEvidence(activeEval)}
                            className="relative w-full aspect-[16/10] max-h-[340px] rounded-xl overflow-hidden border border-sky-400/35 bg-slate-950/80 cursor-pointer group"
                            title={tr('Klik untuk memperbesar foto', '点击放大查看')}
                          >
                            <img
                              src={activeEval.imageUrl}
                              alt={activeEval.caption || activeEval.title}
                              className="w-full h-full object-contain bg-slate-950"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/90 to-transparent"
                            />
                            <div className="absolute inset-x-0 bottom-0 p-3.5 text-left">
                              <div className="text-sm font-bold text-white line-clamp-1">
                                {activeEval.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-sky-200 mt-0.5">
                                <span className="font-semibold text-white">
                                  {activeEval.personName}
                                </span>
                                {activeEval.idCard && (
                                  <span className="font-mono">ID: {activeEval.idCard}</span>
                                )}
                                {activeEval.groupUnit && (
                                  <span>· {groupUnitLabel(activeEval.groupUnit)}</span>
                                )}
                                {activeEval.dateLabel && (
                                  <span className="font-mono text-slate-300">
                                    · {activeEval.dateLabel}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="text-xs text-slate-200 space-y-1">
                            {activeEval.description && (
                              <p className="line-clamp-2 text-slate-200">
                                {activeEval.description}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span>
                                {tr('Ref', '编号')}: {activeEval.refNumber}
                              </span>
                              {activeEval.picName && (
                                <span>
                                  {tr('PJ', '负责人')}: {activeEval.picName}
                                </span>
                              )}
                            </div>
                          </div>

                          {evalItems.length > 1 && (
                            <div className="flex items-center gap-2 overflow-x-auto pb-1">
                              {evalItems.map((item, idx) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setEvalIdx(idx)}
                                  className={`w-14 h-11 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                                    idx === evalIdx
                                      ? 'border-sky-400 scale-105'
                                      : 'border-white/15 opacity-65 hover:opacity-100'
                                  }`}
                                >
                                  <img
                                    src={item.imageUrl}
                                    alt={item.caption}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex-1 min-h-[240px] rounded-xl border border-dashed border-sky-400/25 flex items-center justify-center p-6 text-center text-xs text-slate-300">
                          {tr(
                            'Foto dokumentasi evaluasi yang diunggah pada Evaluasi Tindak Lanjut akan otomatis tampil di sini.',
                            '在跟进评估中上传的评估记录照片将自动显示在此处。'
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* SLIDE 4: Struktur & Penanggung Jawab Grup QM-GP */}
          {activeSlide === 4 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-sky-300">
                    {tr(
                      'Profil Organisasi · Divisi QM-GP PT. TTRI',
                      '组织简介 · PT. TTRI QM-GP 部门'
                    )}
                  </div>
                  <h2 className="font-display font-bold text-2xl lg:text-3xl text-white mt-1 flex items-center gap-2.5">
                    <Users className="w-7 h-7 text-sky-300" />
                    <span>
                      {tr(
                        'Pimpinan & Penanggung Jawab Grup Operasional',
                        '管理层与作业班组负责人'
                      )}
                    </span>
                  </h2>
                </div>
                <div className="text-xs text-slate-300 font-mono tabular-nums">
                  {tr('Total Personel Terdaftar', '在册员工总数')}: {orgMembers.length}{' '}
                  {tr('Karyawan', '人')}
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
                          {orgPositionLabel(m.position)}
                        </div>
                        <div className="font-display font-bold text-sm text-white truncate">
                          {m.fullName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-300">
                          {tr('ID', '工号')}: {m.idCardNumber} · {tr('Skill Lv.', '技能等级')}{m.skillLevel}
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
                        {groupUnitLabel(card.group)}
                      </span>
                      <span className="font-mono text-xs text-sky-300 tabular-nums">
                        {card.count} / 20 {tr('Anggota', '人')}
                      </span>
                    </div>

                    <div className="space-y-3 text-sm">
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {tr('Penanggung Jawab (PJ)', '班组负责人 (PJ)')}
                        </div>
                        <div className="font-semibold text-white mt-0.5">
                          {card.pj ? card.pj.fullName : tr('Belum ditentukan', '暂未指定')}
                        </div>
                        {card.pj && (
                          <div className="font-mono text-xs text-sky-300">
                            {tr('ID Card', '工牌号')}: {card.pj.idCardNumber} · {tr('Skill Lv.', '技能等级')}{card.pj.skillLevel}
                          </div>
                        )}
                      </div>
                      <div className="pt-2 border-t border-white/10">
                        <div className="text-[11px] text-slate-400">
                          {tr('Wakil Penanggung Jawab', '副负责人')}
                        </div>
                        <div className="font-semibold text-white mt-0.5">
                          {card.wpj ? card.wpj.fullName : tr('Belum ditentukan', '暂未指定')}
                        </div>
                        {card.wpj && (
                          <div className="font-mono text-xs text-sky-300">
                            {tr('ID Card', '工牌号')}: {card.wpj.idCardNumber} · {tr('Skill Lv.', '技能等级')}{card.wpj.skillLevel}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 5: Kolase Foto Divisi (Screen Saver Showcase) */}
          {activeSlide === COLLAGE_SLIDE_INDEX && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>
                      {tr(
                        'Galeri Visual & Dokumentasi · Divisi QM-GP PT. TTRI',
                        '视觉画廊与工作记录 · PT. TTRI QM-GP 部门'
                      )}
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-2xl lg:text-3xl text-white mt-1">
                    {tr(
                      'Kolase Foto Aktivitas & Area Kerja Divisi',
                      '部门工作与现场活动照片拼图'
                    )}
                  </h2>
                </div>
                <div className="text-xs text-slate-300">
                  {effectiveCollage.length} {tr('Foto Ditampilkan', '张照片展示中')}
                  {!isAdmin &&
                    tr(' · Hanya Administrator yang dapat mengubah', ' · 仅管理员可修改')}
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 auto-rows-[160px] sm:auto-rows-[205px]">
                {effectiveCollage.slice(0, 6).map((photo, idx, arr) => {
                  const isSixLayout = arr.length === 6;
                  const isHero = isSixLayout ? idx < 2 : idx === 0;
                  const isWide = !isSixLayout && arr.length === 3 && idx === 2;
                  return (
                    <div
                      key={photo.id || `ss-clg-${idx}`}
                      className={`relative rounded-2xl overflow-hidden border border-white/15 bg-slate-900 shadow-xl ${
                        isSixLayout
                          ? isHero
                            ? 'col-span-2 row-span-1 sm:row-span-2'
                            : 'col-span-1 row-span-1'
                          : isHero
                          ? 'col-span-2 row-span-2'
                          : isWide
                          ? 'col-span-2'
                          : 'col-span-1 row-span-1'
                      }`}
                    >
                      <img
                        src={photo.imageUrl}
                        alt={collageText(photo.title)}
                        className="w-full h-full object-cover object-[center_22%]"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                        <div
                          className={`font-display font-bold leading-snug ${
                            isHero ? 'text-lg lg:text-xl' : 'text-sm'
                          }`}
                        >
                          {collageText(photo.title)}
                        </div>
                        {photo.caption && (
                          <p
                            className={`text-slate-200 mt-0.5 leading-snug ${
                              isHero ? 'text-xs sm:text-sm line-clamp-2' : 'text-[11px] line-clamp-1'
                            }`}
                          >
                            {collageText(photo.caption)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SLIDE 6: Video Keselamatan K3 (Shisa Kanko — Updatable by Admin) */}
          {activeSlide === VIDEO_SLIDE_INDEX && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {tr(
                        'Edukasi Keselamatan Kerja (K3) · Divisi QM-GP PT. TTRI',
                        '职业健康与安全教育 (K3) · PT. TTRI QM-GP 部门'
                      )}
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl text-white mt-0.5 truncate">
                    {isZh &&
                    safetyVideo.title === 'Panduan Shisa Kanko — Keselamatan K3 Divisi QM-GP'
                      ? '指差呼称安全指南 — QM-GP 部门 K3 安全生产'
                      : safetyVideo.title}
                  </h2>
                  {safetyVideo.description && (
                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5 line-clamp-1">
                      {isZh &&
                      safetyVideo.description.includes('Metode Lihat, Tunjuk, dan Ucapkan')
                        ? 'PT. TTRI 堆场与钢材仓库“一看二指三口呼”9 项安全确认要点。'
                        : safetyVideo.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {resolvedVideoSrc.kind === 'video' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const el = videoRef.current;
                          if (!el) return;
                          if (el.paused) {
                            el.play().catch(() => {});
                            setVideoPaused(false);
                          } else {
                            el.pause();
                            setVideoPaused(true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                      >
                        {videoPaused ? (
                          <Play className="w-3.5 h-3.5" />
                        ) : (
                          <Pause className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {videoPaused ? tr('Putar', '播放') : tr('Jeda', '暂停')}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const nextMuted = !videoMuted;
                          setVideoMuted(nextMuted);
                          setAutoplayMutedNotice(false);
                          if (videoRef.current) {
                            videoRef.current.muted = nextMuted;
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                          autoplayMutedNotice
                            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                      >
                        {videoMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {videoMuted
                            ? tr('Aktifkan Suara', '开启声音')
                            : tr('Suara Aktif', '声音已开')}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setVideoLoop((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                          videoLoop
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                        title={tr(
                          'Ulangi video terus-menerus',
                          '循环播放视频'
                        )}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {videoLoop ? tr('Loop Aktif', '循环中') : tr('Loop', '循环')}
                        </span>
                      </button>
                    </>
                  )}

                  {isAdmin && onOpenSafetyVideoManager && (
                    <button
                      type="button"
                      onClick={() => {
                        videoRef.current?.pause();
                        setVideoPaused(true);
                        onOpenSafetyVideoManager();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-xs font-semibold text-white cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>{tr('Ganti Video K3', '更换 K3 视频')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative mx-auto w-full max-w-5xl rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl aspect-video max-h-[66vh]">
                {resolvedVideoSrc.kind === 'iframe' ? (
                  <iframe
                    src={resolvedVideoSrc.src}
                    title={safetyVideo.title}
                    className="w-full h-full border-0"
                    allow="autoplay; encrypted-media; fullscreen"
                    allowFullScreen
                  />
                ) : videoError ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-900/95 text-slate-200">
                    <AlertTriangle className="w-10 h-10 text-amber-400" />
                    <div className="font-display font-bold text-base sm:text-lg text-white">
                      {tr(
                        'Video keselamatan K3 tidak dapat dimuat',
                        '无法加载 K3 安全教育视频'
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 max-w-md">
                      {tr(
                        'File video mungkin telah dipindahkan, formatnya tidak didukung browser, atau tautan tidak dapat diakses.',
                        '视频文件可能已被移动、浏览器不支持该格式，或链接暂时无法访问。'
                      )}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                      {resolvedVideoSrc.src !== DEFAULT_SAFETY_VIDEO_URL && (
                        <button
                          type="button"
                          onClick={() => {
                            setUseFallbackVideo(true);
                            setVideoError(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            {tr(
                              'Putar Video Default (Shisa Kanko)',
                              '播放默认视频（指差呼称）'
                            )}
                          </span>
                        </button>
                      )}
                      {isAdmin && onOpenSafetyVideoManager && (
                        <button
                          type="button"
                          onClick={() => onOpenSafetyVideoManager()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-xs font-semibold text-white cursor-pointer"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                          <span>{tr('Ganti Video K3', '更换 K3 视频')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    key={resolvedVideoSrc.src}
                    src={resolvedVideoSrc.src}
                    controls
                    playsInline
                    loop={videoLoop}
                    muted={videoMuted}
                    onPlay={() => setVideoPaused(false)}
                    onPause={() => setVideoPaused(true)}
                    onError={() => {
                      setVideoError(true);
                      setVideoPaused(true);
                    }}
                    onLoadedData={() => setVideoError(false)}
                    onVolumeChange={(e) => {
                      const el = e.currentTarget;
                      setVideoMuted(el.muted || el.volume === 0);
                      if (!el.muted && el.volume > 0) setAutoplayMutedNotice(false);
                    }}
                    onEnded={() => {
                      if (!videoLoop && isPlaying) {
                        setActiveSlide(0);
                        setReflectionIdx((r) => (r + 1) % REFLECTION_PILLARS.length);
                      }
                    }}
                    className="w-full h-full object-contain bg-black"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 max-w-5xl mx-auto">
                <span>
                  {resolvedVideoSrc.kind === 'video'
                    ? tr(
                        'Setelah video selesai, Screen Saver akan lanjut otomatis ke slide berikutnya.',
                        '视频播放结束后，屏保将自动切换至下一页面。'
                      )
                    : tr(
                        'Gunakan tombol panah untuk berpindah slide setelah selesai menonton video.',
                        '观看结束后，请使用方向键切换幻灯片。'
                      )}
                </span>
                <span className="text-slate-400">
                  {tr('Diperbarui oleh', '更新者')}: {safetyVideo.updatedByName} ·{' '}
                  {safetyVideo.updatedAt}
                </span>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Navigation & Progress Bar */}
      <footer className="relative z-10 px-6 lg:px-10 py-3.5 border-t border-white/12 bg-[#081320]/75 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <Monitor className="w-3.5 h-3.5 text-sky-300" />
          <span>{tr('Mode Mading Digital QM-GP', 'QM-GP 电子看板模式')}</span>
          <span aria-hidden="true">·</span>
          <span>
            {tr('Slide', '幻灯片')} {activeSlide + 1} / {activeSlideLabels.length}:{' '}
            <strong className="text-white">{activeSlideLabels[activeSlide]}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setActiveSlide((prev) => (prev - 1 + SLIDE_LABELS.length) % SLIDE_LABELS.length)
            }
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label={tr('Slide sebelumnya', '上一页')}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5">
            {activeSlideLabels.map((lbl, i) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setActiveSlide(i)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  activeSlide === i ? 'w-7 bg-[#2563A6]' : 'w-2 bg-white/25 hover:bg-white/45'
                }`}
                aria-label={`${tr('Buka slide', '切换至幻灯片')} ${lbl}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setActiveSlide((prev) => (prev + 1) % SLIDE_LABELS.length)}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label={tr('Slide berikutnya', '下一页')}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-400">
          <Clock className="w-3.5 h-3.5" />
          <span>
            {tr(
              'Panah Kiri/Kanan: Pindah Slide · Spasi: Jeda · Esc: Keluar',
              '左右方向键：切换页面 · 空格：暂停 · Esc：退出'
            )}
          </span>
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
                {tr('Edit Pesan Publikasi Mading Digital', '编辑电子看板公告内容')}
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
                {tr('Judul Publikasi / Pengumuman', '公告 / 发布标题')}
              </label>
              <input
                type="text"
                maxLength={150}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={tr(
                  'Contoh: Fokus Keselamatan & Kualitas Pekan Ini',
                  '示例：本周安全与质量重点'
                )}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tr(
                  'Isi Pesan Refleksi / Pengumuman Mading',
                  '反思寄语 / 看板公告正文'
                )}
              </label>
              <textarea
                rows={4}
                maxLength={1500}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder={tr(
                  'Tuliskan pesan refleksi, arahan pimpinan, atau informasi publikasi divisi... (Kosongkan untuk reset ke pesan default)',
                  '输入员工反思、领导指示或部门公告...（留空将恢复默认文案）'
                )}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Penandatangan / Sumber Pesan', '署名 / 发布来源')}
              </label>
              <input
                type="text"
                maxLength={120}
                value={draftAuthor}
                onChange={(e) => setDraftAuthor(e.target.value)}
                placeholder={tr('Pimpinan Divisi QM-GP', 'QM-GP 部门负责人')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingBulletin(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={savingBulletin}
                className="px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingBulletin
                  ? tr('Menyimpan...', '保存中...')
                  : tr('Simpan ke Mading', '保存至电子看板')}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Zoom Lightbox for Sanction & Evaluation Evidence Photos */}
      {zoomedEvidence && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setZoomedEvidence(null)}
        >
          <div
            className="bg-[#0B1726] border border-white/15 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/12 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {zoomedEvidence.kind === 'sanction' ? (
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {zoomedEvidence.kind === 'sanction'
                      ? tr('Foto Sanksi Indisipliner', '违纪处罚照片')
                      : tr('Foto Dokumentasi Evaluasi', '跟进评估记录照片')}{' '}
                    · {zoomedEvidence.title}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {zoomedEvidence.personName}
                    {zoomedEvidence.idCard ? ` (ID: ${zoomedEvidence.idCard})` : ''}
                    {zoomedEvidence.groupUnit
                      ? ` · ${groupUnitLabel(zoomedEvidence.groupUnit)}`
                      : ''}
                    {zoomedEvidence.dateLabel ? ` · ${zoomedEvidence.dateLabel}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setZoomedEvidence(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                aria-label={tr('Tutup pratinjau foto', '关闭图片预览')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[70vh]">
              <img
                src={zoomedEvidence.imageUrl}
                alt={zoomedEvidence.caption || zoomedEvidence.title}
                className="max-h-[70vh] w-full object-contain"
              />
            </div>
            <div className="px-5 py-3 border-t border-white/12 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span className="line-clamp-2">
                {zoomedEvidence.description || zoomedEvidence.caption}
              </span>
              <span className="font-mono text-[11px] text-slate-400 shrink-0">
                {zoomedEvidence.refNumber}
                {zoomedEvidence.picName ? ` · ${zoomedEvidence.picName}` : ''}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
