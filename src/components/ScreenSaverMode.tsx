import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Film,
  GraduationCap,
  Image as ImageIcon,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  PieChart,
  Play,
  Repeat,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LanguageSwitcher, useLanguage } from '../contexts/LanguageContext';
import { AutoText } from './AutoText';
import { saveMadingBulletin } from '../lib/dbService';
import { listTrainingMaterials, listTrainingReports } from '../lib/trainingService';
import { resolveEffectiveCollagePhotos } from '../lib/collageService';
import { CollageNoticeDashboardModal } from './CollageGallery';
import { PieChart3D } from './PieChart3D';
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
  SCORE_AWARD_CATEGORIES,
  SCORE_JENIS_CATEGORIES,
  detectShiftFromDateTime,
  getScoreCategoryMeta,
  resolveDailyTargets,
  resolveShiftStockpileTarget,
  type CapaRecord,
  type CollagePhoto,
  type CustomMadingBulletin,
  type InspectionGroupUnit,
  type InspectionPhoto,
  type InspectionRecord,
  type NcrRecord,
  type OrgMember,
  type QualityDocument,
  type ScoreRecord,
  type ScoreSubCategory,
  type StockpileTarget,
  type SystemSettings,
  type TrainingMaterial,
  type TrainingReport,
  type WorkShift,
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
  scoreRecords?: ScoreRecord[];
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
  'SCORE & Penghargaan',
  'Kolase Foto Divisi',
  'Video Keselamatan K3',
];

const SLIDE_LABELS_ZH = [
  '员工反思与部门公告',
  '每日目标达成情况',
  '表彰与经验学习',
  '违纪处罚与评估照片',
  '组织架构与班组长',
  'SCORE 改善与表彰',
  '部门照片拼图',
  'K3 安全教育视频',
];

const EVIDENCE_SLIDE_INDEX = 3;
const SCORE_SLIDE_INDEX = 5;
const COLLAGE_SLIDE_INDEX = 6;
const VIDEO_SLIDE_INDEX = 7;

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
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const sizeClass =
    size === 'lg'
      ? 'w-14 h-14 sm:w-16 sm:h-16 text-lg'
      : size === 'sm'
      ? 'w-10 h-10 text-sm'
      : 'w-12 h-12 sm:w-14 sm:h-14 text-base';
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
  scoreRecords = [],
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
  const [zoomedScore, setZoomedScore] = useState<ScoreRecord | null>(null);
  const [scoreInfoModal, setScoreInfoModal] = useState<{
    section: 'JENIS' | 'PENGHARGAAN';
    subCategory?: ScoreSubCategory;
  } | null>(null);
  const [scoreJenisIdx, setScoreJenisIdx] = useState(0);
  const [scoreAwardIdx, setScoreAwardIdx] = useState(0);
  const [collageNoticeIndex, setCollageNoticeIndex] = useState<number | null>(null);
  const [slide1ChartMode, setSlide1ChartMode] = useState<'overall' | 'group'>('overall');
  const [slide1GroupMetric, setSlide1GroupMetric] = useState<
    'penerimaan' | 'bajaExport' | 'bajaBalok' | 'bajaBulat'
  >('penerimaan');
  const [now, setNow] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [trainingMaterials, setTrainingMaterials] = useState<TrainingMaterial[]>([]);
  const [trainingReports, setTrainingReports] = useState<TrainingReport[]>([]);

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
      Promise.all([listTrainingMaterials(), listTrainingReports()])
        .then(([mats, reps]) => {
          setTrainingMaterials(mats);
          setTrainingReports(reps);
        })
        .catch(() => {
          // Non-blocking: display remains usable if training fetch is unavailable
        });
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
    if (
      !open ||
      !isPlaying ||
      editingBulletin ||
      zoomedEvidence ||
      zoomedScore ||
      scoreInfoModal ||
      collageNoticeIndex !== null ||
      activeSlide === VIDEO_SLIDE_INDEX
    ) {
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
  }, [
    open,
    isPlaying,
    intervalSec,
    editingBulletin,
    zoomedEvidence,
    zoomedScore,
    scoreInfoModal,
    collageNoticeIndex,
    activeSlide,
  ]);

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
      if (editingBulletin || collageNoticeIndex !== null) return;
      if (e.key === 'Escape') {
        if (zoomedScore) {
          setZoomedScore(null);
          return;
        }
        if (scoreInfoModal) {
          setScoreInfoModal(null);
          return;
        }
        if (zoomedEvidence) {
          setZoomedEvidence(null);
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onClose();
      } else if (zoomedEvidence || zoomedScore || scoreInfoModal) {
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
  }, [open, onClose, editingBulletin, zoomedEvidence, zoomedScore, scoreInfoModal, collageNoticeIndex]);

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
        shiftsWorked: WorkShift[];
        penerimaan: number;
        bajaExport: number;
        bajaBalok: number;
        bajaBulat: number;
        reasons: string[];
      }
    >();
    ORG_OPERATIONAL_GROUPS.forEach((g) => {
      groupStats.set(g, {
        shiftsWorked: [],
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
      const insShift: WorkShift = ins.shift || detectShiftFromDateTime(ins.inspectionDate);
      totalPenerimaan += pVal;
      totalExport += eVal;
      if (ins.category === 'BAJA BALOK') totalBalok += tVal;
      if (ins.category === 'BAJA BULAT') totalBulat += tVal;

      if (ins.groupUnit && groupStats.has(ins.groupUnit)) {
        const row = groupStats.get(ins.groupUnit)!;
        if (!row.shiftsWorked.includes(insShift)) {
          row.shiftsWorked.push(insShift);
        }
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
    const stockpileIncoming = stockpile?.totalIncomingBars ?? 0;
    const penerimaanTarget = stockpile?.targetPenerimaanBars ?? 0;

    const overallChart = [
      {
        name: tr('Penerimaan 45%', '来料检验 45%'),
        actual: totalPenerimaan,
        target: penerimaanTarget,
        denominator: stockpileIncoming,
        targetPct: 45,
        pct: hasStockpile ? roundPct(totalPenerimaan, stockpileIncoming) : 0,
        hasTarget: hasStockpile,
        met: hasStockpile && totalPenerimaan >= penerimaanTarget,
      },
      {
        name: tr('Baja Export', '出口钢材'),
        actual: totalExport,
        target: resolvedTargets.bajaExportTotal,
        denominator: resolvedTargets.bajaExportTotal,
        targetPct: 100,
        pct: roundPct(totalExport, resolvedTargets.bajaExportTotal),
        hasTarget: resolvedTargets.bajaExportTotal > 0,
        met: totalExport >= resolvedTargets.bajaExportTotal,
      },
      {
        name: tr('Baja Balok', '型钢'),
        actual: totalBalok,
        target: resolvedTargets.bajaBalokTotal,
        denominator: resolvedTargets.bajaBalokTotal,
        targetPct: 100,
        pct: roundPct(totalBalok, resolvedTargets.bajaBalokTotal),
        hasTarget: resolvedTargets.bajaBalokTotal > 0,
        met: totalBalok >= resolvedTargets.bajaBalokTotal,
      },
      {
        name: tr('Baja Bulat', '圆钢'),
        actual: totalBulat,
        target: resolvedTargets.bajaBulatTotal,
        denominator: resolvedTargets.bajaBulatTotal,
        targetPct: 100,
        pct: roundPct(totalBulat, resolvedTargets.bajaBulatTotal),
        hasTarget: resolvedTargets.bajaBulatTotal > 0,
        met: totalBulat >= resolvedTargets.bajaBulatTotal,
      },
    ];

    const hasPerShiftStockpile = Boolean(
      stockpile &&
        (typeof stockpile.shiftPagiBars === 'number' ||
          typeof stockpile.shiftSoreBars === 'number' ||
          typeof stockpile.shiftMalamBars === 'number')
    );
    const sumForShifts = (
      mapObj: { pagi: number; sore: number; malam: number },
      shifts: WorkShift[]
    ) =>
      Math.round(
        shifts.reduce(
          (acc, sh) => acc + (sh === 'PAGI' ? mapObj.pagi : sh === 'SORE' ? mapObj.sore : mapObj.malam),
          0
        ) * 100
      ) / 100;

    const groupSummaries = ORG_OPERATIONAL_GROUPS.map((grp) => {
      const s = groupStats.get(grp)!;
      const unlogged =
        s.shiftsWorked.length === 0 &&
        (hasPerShiftStockpile || resolvedTargets.isPerShiftConfigured);

      let pBase = 0;
      let pTarget = 0;
      if (hasPerShiftStockpile && stockpile) {
        if (s.shiftsWorked.length > 0) {
          s.shiftsWorked.forEach((sh) => {
            const st = resolveShiftStockpileTarget(stockpile, sh);
            pBase += st.incomingBars;
            pTarget += st.targetBars;
          });
          pBase = Math.round(pBase * 100) / 100;
          pTarget = Math.round(pTarget * 100) / 100;
        }
      } else if (stockpileIncoming > 0) {
        const sc = Math.max(1, s.shiftsWorked.length);
        pBase = Math.round((stockpileIncoming / 3) * sc * 100) / 100;
        pTarget = Math.round((penerimaanTarget / 3) * sc * 100) / 100;
      }

      const expTarget = unlogged
        ? 0
        : resolvedTargets.isPerShiftConfigured && s.shiftsWorked.length > 0
        ? sumForShifts(resolvedTargets.shiftExport, s.shiftsWorked)
        : resolvedTargets.bajaExportPerGroup;
      const blkTarget = unlogged
        ? 0
        : resolvedTargets.isPerShiftConfigured && s.shiftsWorked.length > 0
        ? sumForShifts(resolvedTargets.shiftBalok, s.shiftsWorked)
        : resolvedTargets.bajaBalokPerGroup;
      const bltTarget = unlogged
        ? 0
        : resolvedTargets.isPerShiftConfigured && s.shiftsWorked.length > 0
        ? sumForShifts(resolvedTargets.shiftBulat, s.shiftsWorked)
        : resolvedTargets.bajaBulatPerGroup;

      const pPct = !unlogged && pBase > 0 ? roundPct(s.penerimaan, pBase) : 0;
      const pMet = !unlogged && pBase > 0 && pTarget > 0 ? s.penerimaan >= pTarget : true;
      const ePct = roundPct(s.bajaExport, expTarget);
      const blkPct = roundPct(s.bajaBalok, blkTarget);
      const bltPct = roundPct(s.bajaBulat, bltTarget);
      const metAll =
        unlogged ||
        (pMet &&
          (expTarget <= 0 || s.bajaExport >= expTarget) &&
          (blkTarget <= 0 || s.bajaBalok >= blkTarget) &&
          (bltTarget <= 0 || s.bajaBulat >= bltTarget));

      return {
        group: grp,
        ...s,
        unlogged,
        pBase,
        pTarget,
        pPct,
        pMet,
        expTarget,
        blkTarget,
        bltTarget,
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
    const cadanganMembers = orgMembers.filter(
      (m) => m.groupUnit === 'CADANGAN KEAHLIAN' || m.position === 'Cadangan Keahlian'
    );
    const multitalentaMembers = orgMembers.filter(
      (m) => m.groupUnit === 'KARYAWAN MULTITALENTA' || m.position === 'Karyawan Multitalenta'
    );
    const groupCards = ORG_OPERATIONAL_GROUPS.map((grp) => {
      const members = orgMembers.filter((m) => m.groupUnit === grp);
      const pj = members.find((m) => m.position === 'Penanggung Jawab') || null;
      const wpj = members.find((m) => m.position === 'Wakil Penanggung Jawab') || null;
      const anggotaCount = members.filter((m) => m.position === 'Anggota').length;
      return {
        group: grp,
        count: anggotaCount,
        total: members.length,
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
      cadanganMembers,
      multitalentaMembers,
      groupCards,
      photoMap,
      sanctionPhotos,
      evaluationPhotos,
      openCapaCount: capas.filter((c) => c.status !== 'Closed').length,
    };
  }, [inspections, stockpileTargets, ncrs, capas, documents, orgMembers, photos, tr, violationTitle]);

  const trainingStats = useMemo(() => {
    const reportMap = new Map<string, TrainingReport>();
    trainingReports.forEach((r) => {
      reportMap.set(`${r.materialId}_${r.groupUnit}`, r);
    });

    let totalSessions = 0;
    let verifiedSessions = 0;
    let submittedSessions = 0;
    let scoreSum = 0;

    const perGroup: Record<string, { verified: number; submitted: number; total: number; scoreSum: number; pct: number }> = {
      'GRUP A': { verified: 0, submitted: 0, total: 0, scoreSum: 0, pct: 0 },
      'GRUP B': { verified: 0, submitted: 0, total: 0, scoreSum: 0, pct: 0 },
      'GRUP C': { verified: 0, submitted: 0, total: 0, scoreSum: 0, pct: 0 },
      REGULER: { verified: 0, submitted: 0, total: 0, scoreSum: 0, pct: 0 },
    };

    trainingMaterials.forEach((m) => {
      (m.targetGroups || []).forEach((g) => {
        totalSessions++;
        if (!perGroup[g]) {
          perGroup[g] = { verified: 0, submitted: 0, total: 0, scoreSum: 0, pct: 0 };
        }
        perGroup[g].total++;
        const r = reportMap.get(`${m.id}_${g}`);
        if (r?.status === 'VERIFIED') {
          verifiedSessions++;
          scoreSum += 100;
          perGroup[g].verified++;
          perGroup[g].scoreSum += 100;
        } else if (r?.status === 'SUBMITTED') {
          submittedSessions++;
          scoreSum += 50;
          perGroup[g].submitted++;
          perGroup[g].scoreSum += 50;
        }
      });
    });

    Object.keys(perGroup).forEach((k) => {
      const g = perGroup[k];
      g.pct = g.total > 0 ? Math.round(g.scoreSum / g.total) : 0;
    });

    return {
      totalMaterials: trainingMaterials.length,
      totalSessions,
      verifiedSessions,
      submittedSessions,
      overallPct: totalSessions > 0 ? Math.round(scoreSum / totalSessions) : 0,
      verifiedPct: totalSessions > 0 ? Math.round((verifiedSessions / totalSessions) * 100) : 0,
      perGroup,
    };
  }, [trainingMaterials, trainingReports]);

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
    if (!open || !isPlaying || editingBulletin || zoomedEvidence || collageNoticeIndex !== null) return;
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
    collageNoticeIndex,
    activeSlide,
    madingData.sanctionPhotos.length,
    madingData.evaluationPhotos.length,
  ]);

  const scoreJenisItems = useMemo(
    () => scoreRecords.filter((r) => r.section === 'JENIS'),
    [scoreRecords]
  );
  const scoreAwardItems = useMemo(
    () => scoreRecords.filter((r) => r.section === 'PENGHARGAAN'),
    [scoreRecords]
  );

  useEffect(() => {
    setScoreJenisIdx((idx) => (scoreJenisItems.length > 0 ? idx % scoreJenisItems.length : 0));
  }, [scoreJenisItems.length]);

  useEffect(() => {
    setScoreAwardIdx((idx) => (scoreAwardItems.length > 0 ? idx % scoreAwardItems.length : 0));
  }, [scoreAwardItems.length]);

  useEffect(() => {
    if (
      !open ||
      !isPlaying ||
      editingBulletin ||
      zoomedEvidence ||
      zoomedScore ||
      scoreInfoModal ||
      collageNoticeIndex !== null
    )
      return;
    if (activeSlide !== SCORE_SLIDE_INDEX) return;
    if (scoreJenisItems.length <= 1 && scoreAwardItems.length <= 1) return;
    const cycle = window.setInterval(() => {
      if (scoreJenisItems.length > 1) {
        setScoreJenisIdx((i) => (i + 1) % scoreJenisItems.length);
      }
      if (scoreAwardItems.length > 1) {
        setScoreAwardIdx((i) => (i + 1) % scoreAwardItems.length);
      }
    }, 6000);
    return () => window.clearInterval(cycle);
  }, [
    open,
    isPlaying,
    editingBulletin,
    zoomedEvidence,
    zoomedScore,
    scoreInfoModal,
    collageNoticeIndex,
    activeSlide,
    scoreJenisItems.length,
    scoreAwardItems.length,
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
      <header className="relative z-10 border-b border-white/12 bg-[#081320]/80 backdrop-blur-sm">
        <div className="px-4 sm:px-6 lg:px-10 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={logoSrc}
            alt={brandTitle}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg object-contain p-1 bg-white border border-white/20 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-medium text-sky-300 truncate">
              {tr(
                'Mading Digital & Refleksi Karyawan · Kawasan PT IMIP',
                '电子看板与员工反思 · PT IMIP 园区'
              )}
            </div>
            <h1 className="font-display font-bold text-base sm:text-lg lg:text-xl tracking-tight text-white truncate">
              {brandTitle} · PT. TTRI
            </h1>
          </div>
        </div>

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
        </div>

        {/* Dedicated Responsive Slide Switcher Bar */}
        <nav className="px-4 sm:px-6 lg:px-10 py-1.5 border-t border-white/10 bg-[#07111c]/60 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {activeSlideLabels.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setActiveSlide(idx)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeSlide === idx
                    ? 'bg-[#2563A6] text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                0{idx + 1}. {label}
              </button>
            ))}
          </div>
        </nav>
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
                          'Seluruh personel GRUP A, GRUP B, GRUP C, Karyawan Multitalenta, dan tim Reguler diharapkan menjaga disiplin Absensi Bulanan, menyelesaikan modul Pusat Pelatihan, serta menjalankan inspeksi Baja Lebar, Balok, dan Bulat sesuai SOP PT. TTRI.',
                          '请 A、B、C 班组、多能工及常白班全体人员遵守月度考勤制度，完成培训中心课程，并严格按照 PT. TTRI SOP 执行宽幅钢、型钢和圆钢检验标准。'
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

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300">
                      {tr('Personel Divisi', '在册人员')}
                    </div>
                    <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                      {orgMembers.length}
                    </div>
                    <div className="text-[10px] text-teal-300 mt-0.5">
                      {madingData.multitalentaMembers.length} {tr('Multitalenta', '多能工')}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.06] border border-white/12">
                    <div className="text-[11px] text-slate-300 flex items-center gap-1">
                      <GraduationCap className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">{tr('Pelatihan', '培训进度')}</span>
                    </div>
                    <div className="font-mono text-2xl font-bold text-cyan-300 mt-1 tabular-nums">
                      {trainingStats.totalSessions > 0 ? `${trainingStats.overallPct}%` : '—'}
                    </div>
                    <div className="text-[10px] text-slate-300 mt-0.5">
                      {trainingStats.totalMaterials > 0
                        ? `${trainingStats.verifiedSessions}/${trainingStats.totalSessions} ${tr('terverifikasi', '已核验')}`
                        : tr('Belum ada materi', '暂无课程')}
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
                {/* 3D Pie Charts Panel (Matches Daily Quality Inspection Dashboard) */}
                <div className="lg:col-span-7 p-5 sm:p-6 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-between gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-white">
                        <PieChart className="w-4 h-4 text-sky-300 shrink-0" />
                        <span>
                          {slide1ChartMode === 'overall'
                            ? tr(
                                'Grafik Lingkaran 3D Capaian Target Harian Gabungan',
                                '综合每日目标达成率 3D 饼图'
                              )
                            : tr(
                                'Grafik Lingkaran 3D Pencapaian Setiap Grup (Target Per Shift)',
                                '各班组达成率 3D 饼图（按班次目标）'
                              )}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        {slide1ChartMode === 'overall'
                          ? tr(
                              'Berwarna HIJAU jika mencapai target, MERAH jika belum tercapai, dan merah gelap jika di bawah setengah target.',
                              '达到目标显示绿色，未达标显示红色，低于目标一半显示深红色。'
                            )
                          : tr(
                              'Menampilkan persentase capaian GRUP A, B, dan C terhadap target harian per shift masing-masing grup.',
                              '展示 A、B、C 三组相对于各自单班次目标的达成百分比。'
                            )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="inline-flex rounded-lg bg-slate-950/60 border border-white/15 p-0.5 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => setSlide1ChartMode('overall')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                            slide1ChartMode === 'overall'
                              ? 'bg-[#2563A6] text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {tr('Gabungan', '综合')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSlide1ChartMode('group')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                            slide1ChartMode === 'group'
                              ? 'bg-[#2563A6] text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {tr('Per Grup', '各班组')}
                        </button>
                      </div>
                      {slide1ChartMode === 'group' && (
                        <select
                          value={slide1GroupMetric}
                          onChange={(e) => setSlide1GroupMetric(e.target.value as any)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold border border-white/20 rounded-lg bg-slate-900/90 text-white"
                        >
                          <option value="penerimaan">
                            {tr('Penerimaan (45% Stockpile)', '入库检验（料场 45%）')}
                          </option>
                          <option value="bajaExport">
                            {tr('Baja Export (Per Shift)', '出口钢材（按班次）')}
                          </option>
                          <option value="bajaBalok">
                            {tr('Baja Balok (Per Shift)', '型钢（按班次）')}
                          </option>
                          <option value="bajaBulat">
                            {tr('Baja Bulat (Per Shift)', '圆钢（按班次）')}
                          </option>
                        </select>
                      )}
                    </div>
                  </div>

                  {slide1ChartMode === 'overall' ? (
                    <div className="grid grid-cols-2 gap-3">
                      {madingData.overallChart.map((item) => {
                        const targetPct = item.targetPct ?? 100;
                        const belowHalf = item.hasTarget && item.pct < targetPct / 2;
                        return (
                          <PieChart3D
                            key={item.name}
                            label={item.name}
                            pct={item.pct}
                            actual={item.actual}
                            denominator={item.denominator ?? item.target}
                            unitLabel={tr('btg', '支')}
                            hasTarget={item.hasTarget}
                            met={item.met}
                            belowHalf={belowHalf}
                            targetPct={targetPct}
                            targetBars={targetPct === 45 ? item.target : undefined}
                            badgeText={
                              !item.hasTarget
                                ? tr('Menunggu', '待设定')
                                : item.met
                                ? tr('Tercapai', '达标')
                                : tr('Kurang', '未达')
                            }
                            size="md"
                            theme="dark"
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-auto">
                      {madingData.groupSummaries.map((g) => {
                        const isPenerimaan = slide1GroupMetric === 'penerimaan';
                        const actual = isPenerimaan
                          ? g.penerimaan
                          : slide1GroupMetric === 'bajaExport'
                          ? g.bajaExport
                          : slide1GroupMetric === 'bajaBalok'
                          ? g.bajaBalok
                          : g.bajaBulat;
                        const denom = isPenerimaan
                          ? g.pBase
                          : slide1GroupMetric === 'bajaExport'
                          ? g.expTarget
                          : slide1GroupMetric === 'bajaBalok'
                          ? g.blkTarget
                          : g.bltTarget;
                        const pct = isPenerimaan
                          ? g.pPct
                          : slide1GroupMetric === 'bajaExport'
                          ? g.ePct
                          : slide1GroupMetric === 'bajaBalok'
                          ? g.blkPct
                          : g.bltPct;
                        const hasTarget = !g.unlogged && denom > 0;
                        const targetPct = isPenerimaan ? 45 : 100;
                        const met = hasTarget && (isPenerimaan ? g.pMet : actual >= denom);
                        const belowHalf = hasTarget && pct < targetPct / 2;
                        const shiftText =
                          g.shiftsWorked.length > 0
                            ? g.shiftsWorked
                                .map((sh) =>
                                  sh === 'PAGI'
                                    ? tr('Shift Pagi', '早班')
                                    : sh === 'SORE'
                                    ? tr('Shift Sore', '中班')
                                    : tr('Shift Malam', '夜班')
                                )
                                .join(' + ')
                            : tr('Belum ada input shift', '暂未录入班次');

                        return (
                          <PieChart3D
                            key={g.group}
                            label={groupUnitLabel(g.group)}
                            subLabel={shiftText}
                            pct={pct}
                            actual={actual}
                            denominator={denom}
                            unitLabel={tr('btg', '支')}
                            hasTarget={hasTarget}
                            met={met}
                            belowHalf={belowHalf}
                            targetPct={targetPct}
                            targetBars={isPenerimaan && hasTarget ? g.pTarget : undefined}
                            badgeText={
                              !hasTarget
                                ? tr('Kosong', '待录入')
                                : met
                                ? tr('Tercapai', '达标')
                                : tr('Kurang', '未达')
                            }
                            size="lg"
                            theme="dark"
                          />
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-white/10 text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                      {tr('Tercapai', '已达标')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                      {tr('Belum Target', '未达标')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-700" />
                      {tr('< 50% dari Target', '< 目标 50%')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-emerald-400 rounded" />
                      {tr(
                        'Garis hijau = batas target 45% stockpile',
                        '绿线 = 料场 45% 目标线'
                      )}
                    </span>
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
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-base text-white">
                            {groupUnitLabel(g.group)}
                          </span>
                          {g.shiftsWorked.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/35 text-[10px] font-mono text-sky-200">
                              {g.shiftsWorked
                                .map((sh) =>
                                  sh === 'PAGI'
                                    ? tr('Pagi', '早班')
                                    : sh === 'SORE'
                                    ? tr('Sore', '中班')
                                    : tr('Malam', '夜班')
                                )
                                .join(' + ')}
                            </span>
                          )}
                        </div>
                        {g.unlogged ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{tr('Menunggu Shift', '待录入班次')}</span>
                          </span>
                        ) : g.metAll ? (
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
                      {g.unlogged ? (
                        <div className="text-xs text-slate-400">
                          {tr('Belum ada data inspeksi shift untuk grup ini.', '该班组尚无班次检验数据。')}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums text-slate-200">
                          <div>
                            <span className="text-slate-400 block text-[10px]">
                              {tr('Penerimaan', '入库')}
                            </span>
                            <span className={g.pBase <= 0 ? 'text-slate-300 font-bold' : g.pMet ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                              {g.penerimaan} ({g.pBase > 0 ? `${g.pPct}%` : '-'})
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">
                              {tr('Export', '出口钢')}
                            </span>
                            <span className={g.expTarget <= 0 || g.ePct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                              {g.bajaExport} ({g.ePct}%)
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">
                              {tr('Balok', '型钢')}
                            </span>
                            <span className={g.blkTarget <= 0 || g.blkPct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                              {g.bajaBalok} ({g.blkPct}%)
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">
                              {tr('Bulat', '圆钢')}
                            </span>
                            <span className={g.bltTarget <= 0 || g.bltPct >= 100 ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                              {g.bajaBulat} ({g.bltPct}%)
                            </span>
                          </div>
                        </div>
                      )}
                      {g.reasons.length > 0 && (
                        <div className="text-[11px] text-amber-200 pt-1 border-t border-white/10">
                          {tr('Refleksi kendala', '未达标原因')}: <AutoText text={g.reasons[0]} />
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
                        <div className="font-mono text-[11px] text-slate-300 truncate">
                          {tr('ID', '工号')}: {m.idCardNumber}
                        </div>
                        {m.divisionOrigin && (
                          <div className="inline-flex items-center gap-1 text-[10px] text-teal-300 truncate max-w-full mt-0.5">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span className="truncate">{m.divisionOrigin}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 3 Groups Roster Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {madingData.groupCards.map((card) => {
                  const grpTrn = trainingStats.perGroup[card.group];
                  return (
                    <div
                      key={card.group}
                      className="p-5 rounded-2xl bg-white/[0.06] border border-white/12 space-y-4"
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
                              {tr('ID Card', '工牌号')}: {card.pj.idCardNumber}
                              {card.pj.divisionOrigin ? ` · ${card.pj.divisionOrigin}` : ''}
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
                              {tr('ID Card', '工牌号')}: {card.wpj.idCardNumber}
                              {card.wpj.divisionOrigin ? ` · ${card.wpj.divisionOrigin}` : ''}
                            </div>
                          )}
                        </div>

                        {grpTrn && grpTrn.total > 0 && (
                          <div className="pt-2 border-t border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-300 inline-flex items-center gap-1">
                                <GraduationCap className="w-3.5 h-3.5 text-cyan-300" />
                                {tr('Progres Pelatihan', '培训进度')}
                              </span>
                              <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                                {grpTrn.pct}% ({grpTrn.verified}/{grpTrn.total})
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-cyan-400 transition-all"
                                style={{ width: `${grpTrn.pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cadangan Keahlian & Unit Karyawan Multitalenta */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-300/25 space-y-3">
                  <div className="flex items-center justify-between border-b border-amber-300/20 pb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200 uppercase tracking-wide">
                      <Sparkles className="w-3.5 h-3.5" />
                      {tr('Cadangan Keahlian', '技能储备')}
                    </span>
                    <span className="font-mono text-[11px] text-amber-200/80 tabular-nums">
                      {madingData.cadanganMembers.length} / 1
                    </span>
                  </div>
                  {madingData.cadanganMembers.length === 0 ? (
                    <div className="text-xs text-slate-300/80 py-2">
                      {tr('Belum ada personel terdaftar.', '暂未登记人员。')}
                    </div>
                  ) : (
                    madingData.cadanganMembers.slice(0, 2).map((m) => (
                      <div key={m.id || m.idCardNumber} className="flex items-center gap-3">
                        <EmployeeAvatar photoUrl={m.photoUrl} name={m.fullName} tone="amber" size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-white truncate">{m.fullName}</div>
                          <div className="font-mono text-[11px] text-amber-200 truncate">
                            {m.idCardNumber}
                          </div>
                          {m.divisionOrigin && (
                            <div className="text-[10px] text-slate-200/90 inline-flex items-center gap-1 truncate max-w-full">
                              <Building2 className="w-2.5 h-2.5 shrink-0 text-amber-300" />
                              <span className="truncate">{m.divisionOrigin}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="lg:col-span-8 p-4 rounded-2xl bg-teal-500/10 border border-teal-300/25 space-y-3">
                  <div className="flex items-center justify-between border-b border-teal-300/20 pb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-200 uppercase tracking-wide">
                      <Layers className="w-3.5 h-3.5" />
                      {tr('Unit Karyawan Multitalenta (Lintas Grup)', '多能工 / 复合人才库（跨班组）')}
                    </span>
                    <span className="font-mono text-[11px] text-teal-200/90 tabular-nums">
                      {madingData.multitalentaMembers.length} {tr('org', '人')}
                    </span>
                  </div>
                  {madingData.multitalentaMembers.length === 0 ? (
                    <div className="text-xs text-slate-300/80 py-2">
                      {tr(
                        'Belum ada personel di unit Karyawan Multitalenta.',
                        '多能工 / 复合人才单元暂未登记人员。'
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {madingData.multitalentaMembers.slice(0, 6).map((m) => (
                        <div
                          key={m.id || m.idCardNumber}
                          className="p-2.5 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5"
                        >
                          <EmployeeAvatar photoUrl={m.photoUrl} name={m.fullName} tone="emerald" size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-xs text-white truncate">{m.fullName}</div>
                            <div className="font-mono text-[10px] text-teal-200 truncate">
                              {m.idCardNumber}
                            </div>
                            {m.divisionOrigin && (
                              <div className="text-[10px] text-slate-200/85 inline-flex items-center gap-1 truncate max-w-full">
                                <Building2 className="w-2.5 h-2.5 shrink-0 text-teal-300" />
                                <span className="truncate">{m.divisionOrigin}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                      {madingData.multitalentaMembers.length > 6 && (
                        <div className="p-2.5 rounded-xl bg-white/[0.04] border border-dashed border-teal-300/30 flex items-center justify-center text-xs font-medium text-teal-200">
                          +{madingData.multitalentaMembers.length - 6} {tr('lainnya', '人')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 5: SCORE & Penghargaan (Before/After + Award Documentation) */}
          {activeSlide === SCORE_SLIDE_INDEX && (() => {
            const currentJenis = scoreJenisItems[scoreJenisIdx] || null;
            const currentAward = scoreAwardItems[scoreAwardIdx] || null;

            return (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      <span>
                        {tr(
                          'Program Inovasi & Apresiasi · Divisi QM-GP PT. TTRI',
                          '持续改进创新与表彰计划 · PT. TTRI QM-GP 部门'
                        )}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-2xl lg:text-3xl text-white mt-1">
                      {tr('SCORE — 7 Jenis Perbaikan & 3 Penghargaan', 'SCORE — 7 大改善类别与 3 大表彰奖项')}
                    </h2>
                    <p className="text-xs text-slate-300/90 mt-1 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>
                        {tr(
                          'Klik bagan atau kategori di bawah untuk membaca deskripsi & penjelasan',
                          '点击上方卡片或下方任意类别即可查看详细说明与要求'
                        )}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() => setScoreInfoModal({ section: 'JENIS' })}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-sky-200 font-semibold transition-colors cursor-pointer"
                    >
                      {scoreJenisItems.length} {tr('Proyek Jenis', '项改善')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScoreInfoModal({ section: 'PENGHARGAAN' })}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 font-semibold transition-colors cursor-pointer"
                    >
                      {scoreAwardItems.length} {tr('Penghargaan', '项表彰')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                  {/* Left: Jenis SCORE Spotlight (Before & After) */}
                  <div className="p-5 rounded-2xl bg-white/[0.06] border border-sky-400/25 hover:border-sky-300/60 transition-colors flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setScoreInfoModal({ section: 'JENIS' })}
                        className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
                        title={tr('Baca penjelasan 7 Jenis SCORE', '查看 7 大改善类别说明')}
                      >
                        <Layers className="w-4 h-4 text-sky-300 shrink-0" />
                        <span className="font-display font-bold text-sm sm:text-base text-white group-hover:text-sky-200 transition-colors truncate">
                          {tr('Proyek Jenis SCORE (Sebelum & Sesudah)', 'SCORE 改善项目（改善前 / 改善后）')}
                        </span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setScoreInfoModal({ section: 'JENIS' });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/30 text-[10px] font-semibold text-sky-200 transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{tr('Penjelasan', '说明')}</span>
                        </button>
                        {scoreJenisItems.length > 1 && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setScoreJenisIdx(
                                  (i) => (i - 1 + scoreJenisItems.length) % scoreJenisItems.length
                                );
                              }}
                              className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[11px] font-mono text-slate-300 px-1">
                              {scoreJenisIdx + 1}/{scoreJenisItems.length}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setScoreJenisIdx((i) => (i + 1) % scoreJenisItems.length);
                              }}
                              className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {currentJenis ? (
                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={() => setZoomedScore(currentJenis)}
                          className="w-full grid grid-cols-2 gap-2.5 cursor-pointer group"
                        >
                          <div className="relative h-44 sm:h-52 rounded-xl overflow-hidden bg-slate-950 border border-white/15">
                            <img
                              src={currentJenis.beforePhotoUrl}
                              alt={tr('Sebelum', '改善前')}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-bold border border-white/15">
                              {tr('SEBELUM', '改善前')}
                            </span>
                          </div>
                          <div className="relative h-44 sm:h-52 rounded-xl overflow-hidden bg-slate-950 border border-emerald-400/40">
                            <img
                              src={currentJenis.afterPhotoUrl}
                              alt={tr('Sesudah', '改善后')}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                              {tr('SESUDAH', '改善后')}
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setScoreInfoModal({
                              section: 'JENIS',
                              subCategory: currentJenis.subCategory,
                            })
                          }
                          className="w-full text-left space-y-1.5 rounded-xl p-2 -mx-2 hover:bg-white/[0.06] transition-colors cursor-pointer group"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/35 text-[10px] font-bold text-sky-200 group-hover:bg-sky-500/30">
                              {isZh
                                ? getScoreCategoryMeta(currentJenis.section, currentJenis.subCategory).zhLabel
                                : getScoreCategoryMeta(currentJenis.section, currentJenis.subCategory).label}
                            </span>
                            <span className="text-[11px] font-mono text-slate-300">
                              {currentJenis.eventDate}
                            </span>
                            <span className="ml-auto text-[10px] text-sky-300 font-semibold group-hover:underline">
                              {tr('Baca deskripsi →', '查看说明 →')}
                            </span>
                          </div>
                          <div className="font-display font-bold text-base text-white line-clamp-1">
                            {currentJenis.title}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(currentJenis.participants || []).slice(0, 4).map((p, idx) => (
                              <span
                                key={`${p.idCardNumber}-${idx}`}
                                className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[11px] text-slate-100"
                              >
                                {p.name}{' '}
                                <span className="font-mono text-sky-300 font-bold">
                                  ({p.idCardNumber})
                                </span>
                              </span>
                            ))}
                          </div>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setScoreInfoModal({ section: 'JENIS' })}
                        className="h-60 w-full rounded-xl border border-dashed border-sky-300/35 hover:border-sky-300/75 bg-white/[0.03] hover:bg-sky-500/[0.08] transition-all flex flex-col items-center justify-center text-center p-6 text-slate-300 text-xs cursor-pointer group"
                      >
                        <Layers className="w-7 h-7 text-sky-300/80 group-hover:scale-110 transition-transform mb-2" />
                        <span className="text-slate-200 font-medium">
                          {tr(
                            'Belum ada dokumentasi Jenis SCORE yang diinput.',
                            '暂无已录入的 SCORE 改善项目记录。'
                          )}
                        </span>
                        <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/35 text-sky-200 text-[11px] font-semibold">
                          <BookOpen className="w-3 h-3" />
                          <span>
                            {tr(
                              'Klik untuk membaca deskripsi 7 Jenis Perbaikan',
                              '点击查看 7 大改善类别详细说明'
                            )}
                          </span>
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Right: Penghargaan SCORE Spotlight (Before, After & Award Photo) */}
                  <div className="p-5 rounded-2xl bg-white/[0.06] border border-amber-400/30 hover:border-amber-300/70 transition-colors flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setScoreInfoModal({ section: 'PENGHARGAAN' })}
                        className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
                        title={tr('Baca penjelasan 3 Penghargaan SCORE', '查看 3 大表彰奖项说明')}
                      >
                        <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                        <span className="font-display font-bold text-sm sm:text-base text-white group-hover:text-amber-200 transition-colors truncate">
                          {tr('Penghargaan SCORE (Karya & Penerimaan)', 'SCORE 表彰奖项（作品与颁奖）')}
                        </span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setScoreInfoModal({ section: 'PENGHARGAAN' });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-[10px] font-semibold text-amber-200 transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{tr('Penjelasan', '说明')}</span>
                        </button>
                        {scoreAwardItems.length > 1 && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setScoreAwardIdx(
                                  (i) => (i - 1 + scoreAwardItems.length) % scoreAwardItems.length
                                );
                              }}
                              className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[11px] font-mono text-slate-300 px-1">
                              {scoreAwardIdx + 1}/{scoreAwardItems.length}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setScoreAwardIdx((i) => (i + 1) % scoreAwardItems.length);
                              }}
                              className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {currentAward ? (
                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={() => setZoomedScore(currentAward)}
                          className="w-full grid grid-cols-12 gap-2 cursor-pointer group"
                        >
                          <div className="col-span-6 relative h-44 sm:h-52 rounded-xl overflow-hidden bg-slate-950 border border-amber-400/50">
                            <img
                              src={currentAward.awardPhotoUrl || currentAward.afterPhotoUrl}
                              alt={tr('Penerimaan Penghargaan', '颁奖照片')}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold">
                              {tr('PENGHARGAAN', '颁奖现场')}
                            </span>
                          </div>
                          <div className="col-span-6 grid grid-rows-2 gap-2 h-44 sm:h-52">
                            <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-white/15">
                              <img
                                src={currentAward.beforePhotoUrl}
                                alt={tr('Sebelum', '改善前')}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[9px] font-bold">
                                {tr('Sebelum', '前')}
                              </span>
                            </div>
                            <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-emerald-400/40">
                              <img
                                src={currentAward.afterPhotoUrl}
                                alt={tr('Sesudah', '改善后')}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">
                                {tr('Sesudah', '后')}
                              </span>
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setScoreInfoModal({
                              section: 'PENGHARGAAN',
                              subCategory: currentAward.subCategory,
                            })
                          }
                          className="w-full text-left space-y-1.5 rounded-xl p-2 -mx-2 hover:bg-white/[0.06] transition-colors cursor-pointer group"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[10px] font-bold text-amber-200 group-hover:bg-amber-500/30">
                              {isZh
                                ? getScoreCategoryMeta(currentAward.section, currentAward.subCategory).zhLabel
                                : getScoreCategoryMeta(currentAward.section, currentAward.subCategory).label}
                            </span>
                            <span className="text-[11px] font-mono text-slate-300">
                              {currentAward.eventDate}
                            </span>
                            <span className="ml-auto text-[10px] text-amber-300 font-semibold group-hover:underline">
                              {tr('Baca deskripsi →', '查看说明 →')}
                            </span>
                          </div>
                          <div className="font-display font-bold text-base text-white line-clamp-1">
                            {currentAward.title}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(currentAward.participants || []).slice(0, 4).map((p, idx) => (
                              <span
                                key={`${p.idCardNumber}-${idx}`}
                                className="px-2 py-0.5 rounded bg-white/10 border border-amber-300/25 text-[11px] text-slate-100"
                              >
                                {p.name}{' '}
                                <span className="font-mono text-amber-300 font-bold">
                                  ({p.idCardNumber})
                                </span>
                              </span>
                            ))}
                          </div>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setScoreInfoModal({ section: 'PENGHARGAAN' })}
                        className="h-60 w-full rounded-xl border border-dashed border-amber-400/35 hover:border-amber-300/80 bg-white/[0.03] hover:bg-amber-500/[0.08] transition-all flex flex-col items-center justify-center text-center p-6 text-slate-300 text-xs cursor-pointer group"
                      >
                        <Trophy className="w-7 h-7 text-amber-300/80 group-hover:scale-110 transition-transform mb-2" />
                        <span className="text-slate-200 font-medium">
                          {tr(
                            'Belum ada dokumentasi Penghargaan SCORE yang diinput.',
                            '暂无已录入的 SCORE 表彰奖项记录。'
                          )}
                        </span>
                        <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold">
                          <BookOpen className="w-3 h-3" />
                          <span>
                            {tr(
                              'Klik untuk membaca deskripsi 3 Penghargaan SCORE',
                              '点击查看 3 大表彰奖项详细说明'
                            )}
                          </span>
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Clickable Category Counter Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
                  {SCORE_JENIS_CATEGORIES.map((c) => {
                    const cnt = scoreJenisItems.filter((r) => r.subCategory === c.id).length;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setScoreInfoModal({ section: 'JENIS', subCategory: c.id })
                        }
                        title={isZh ? c.zhDescription : c.description}
                        className="px-2.5 py-2 rounded-lg bg-white/[0.05] hover:bg-sky-500/20 border border-white/10 hover:border-sky-400/60 focus:outline-none focus:ring-2 focus:ring-sky-400/60 text-center transition-all cursor-pointer group"
                      >
                        <div className="font-mono text-sm font-bold text-sky-300 group-hover:text-sky-200 tabular-nums">
                          {cnt}
                        </div>
                        <div className="text-[9px] text-slate-300 group-hover:text-white leading-tight line-clamp-2 mt-0.5">
                          {isZh ? c.zhLabel : c.shortLabel}
                        </div>
                      </button>
                    );
                  })}
                  {SCORE_AWARD_CATEGORIES.map((c) => {
                    const cnt = scoreAwardItems.filter((r) => r.subCategory === c.id).length;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setScoreInfoModal({ section: 'PENGHARGAAN', subCategory: c.id })
                        }
                        title={isZh ? c.zhDescription : c.description}
                        className="px-2.5 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/25 border border-amber-400/25 hover:border-amber-300/75 focus:outline-none focus:ring-2 focus:ring-amber-300/60 text-center transition-all cursor-pointer group"
                      >
                        <div className="font-mono text-sm font-bold text-amber-300 group-hover:text-amber-200 tabular-nums">
                          {cnt}
                        </div>
                        <div className="text-[9px] text-amber-100 group-hover:text-white leading-tight line-clamp-2 mt-0.5">
                          {isZh ? c.zhLabel : c.shortLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* SLIDE 6: Kolase Foto Divisi (Screen Saver Showcase) */}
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
                <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2">
                  <span>
                    {effectiveCollage.length} {tr('Foto Ditampilkan', '张照片展示中')}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/30 text-sky-200 font-semibold">
                    <Bell className="w-3 h-3" />
                    <span>
                      {tr(
                        'Klik foto untuk membuka Dashboard Pemberitahuan',
                        '点击照片打开通知看板查看详细说明'
                      )}
                    </span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 auto-rows-[160px] sm:auto-rows-[205px]">
                {effectiveCollage.slice(0, 6).map((photo, idx, arr) => {
                  const isSixLayout = arr.length === 6;
                  const isHero = isSixLayout ? idx < 2 : idx === 0;
                  const isWide = !isSixLayout && arr.length === 3 && idx === 2;
                  return (
                    <button
                      key={photo.id || `ss-clg-${idx}`}
                      type="button"
                      onClick={() => setCollageNoticeIndex(idx)}
                      className={`group relative rounded-2xl overflow-hidden border border-white/15 hover:border-sky-400/70 bg-slate-900 shadow-xl text-left cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-sky-400 ${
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
                        className="w-full h-full object-cover object-[center_22%] transition-transform duration-500 group-hover:scale-105"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent"
                      />
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-950/70 border border-white/15 text-sky-200 text-[11px] font-semibold opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity backdrop-blur-xs">
                        <Bell className="w-3 h-3" />
                        <span>{tr('Lihat Pemberitahuan', '查看通知说明')}</span>
                      </div>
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
                    </button>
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
      {/* Zoom Lightbox for SCORE Documentation */}
      {zoomedScore && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/92 flex items-center justify-center p-4"
          onClick={() => setZoomedScore(null)}
        >
          <div
            className="bg-[#0B1726] border border-white/15 rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/12 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-amber-300">
                  {zoomedScore.section === 'PENGHARGAAN'
                    ? tr('Penghargaan SCORE', 'SCORE 表彰奖项')
                    : tr('Proyek Jenis SCORE', 'SCORE 改善项目')}{' '}
                  ·{' '}
                  {isZh
                    ? getScoreCategoryMeta(zoomedScore.section, zoomedScore.subCategory).zhLabel
                    : getScoreCategoryMeta(zoomedScore.section, zoomedScore.subCategory).label}{' '}
                  · {zoomedScore.eventDate}
                </div>
                <div className="text-sm sm:text-base font-bold text-white truncate">
                  {zoomedScore.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setZoomedScore(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div
                className={`grid grid-cols-1 gap-3 ${
                  zoomedScore.section === 'PENGHARGAAN' ? 'md:grid-cols-3' : 'md:grid-cols-2'
                }`}
              >
                <div className="rounded-xl overflow-hidden border border-white/15 bg-black">
                  <div className="px-3 py-1.5 bg-slate-800 text-[11px] font-bold text-white">
                    {tr('Sebelum Pelaksanaan', '改善前')}
                  </div>
                  <img
                    src={zoomedScore.beforePhotoUrl}
                    alt=""
                    className="w-full max-h-[52vh] object-contain"
                  />
                </div>
                <div className="rounded-xl overflow-hidden border border-emerald-400/40 bg-black">
                  <div className="px-3 py-1.5 bg-emerald-700 text-[11px] font-bold text-white">
                    {tr('Sesudah Pelaksanaan', '改善后')}
                  </div>
                  <img
                    src={zoomedScore.afterPhotoUrl}
                    alt=""
                    className="w-full max-h-[52vh] object-contain"
                  />
                </div>
                {zoomedScore.section === 'PENGHARGAAN' && (
                  <div className="rounded-xl overflow-hidden border border-amber-400/50 bg-black">
                    <div className="px-3 py-1.5 bg-amber-500 text-[11px] font-bold text-slate-950">
                      {tr('Penerimaan Penghargaan', '颁奖现场')}
                    </div>
                    <img
                      src={zoomedScore.awardPhotoUrl || zoomedScore.afterPhotoUrl}
                      alt=""
                      className="w-full max-h-[52vh] object-contain"
                    />
                  </div>
                )}
              </div>
              {zoomedScore.description && (
                <div className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-white/5 border border-white/10 rounded-xl p-3">
                  {zoomedScore.description}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {(zoomedScore.participants || []).map((p, idx) => (
                  <span
                    key={`${p.idCardNumber}-${idx}`}
                    className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs text-white"
                  >
                    {p.name}{' '}
                    <span className="font-mono text-sky-300 font-bold">
                      (ID: {p.idCardNumber})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* SCORE Description & Explanation Modal */}
      {scoreInfoModal && (() => {
        const isJenis = scoreInfoModal.section === 'JENIS';
        const pool = isJenis ? SCORE_JENIS_CATEGORIES : SCORE_AWARD_CATEGORIES;
        const sectionRecords = isJenis ? scoreJenisItems : scoreAwardItems;
        const activeMeta = scoreInfoModal.subCategory
          ? pool.find((c) => c.id === scoreInfoModal.subCategory) || null
          : null;
        const matchingRecords = activeMeta
          ? sectionRecords.filter((r) => r.subCategory === activeMeta.id)
          : [];

        return (
          <div
            className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setScoreInfoModal(null)}
          >
            <div
              className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-[#0B1726] border border-white/15 shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-white/10 bg-[#07111D] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                      isJenis
                        ? 'bg-sky-500/20 border-sky-400/40 text-sky-300'
                        : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                    }`}
                  >
                    {isJenis ? <Layers className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        isJenis ? 'text-sky-300' : 'text-amber-300'
                      }`}
                    >
                      {isJenis
                        ? tr('Deskripsi & Penjelasan · 7 Jenis SCORE', '说明与要求 · 7 大改善类别')
                        : tr('Deskripsi & Penjelasan · 3 Penghargaan SCORE', '说明与要求 · 3 大表彰奖项')}
                    </div>
                    <h3 className="font-display font-bold text-base sm:text-lg text-white truncate">
                      {activeMeta
                        ? isZh
                          ? activeMeta.zhLabel
                          : activeMeta.label
                        : isJenis
                          ? tr('Semua Jenis Perbaikan SCORE', '全部 SCORE 改善类别总览')
                          : tr('Semua Kategori Penghargaan SCORE', '全部 SCORE 表彰奖项总览')}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="inline-flex rounded-lg border border-white/15 bg-white/[0.04] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setScoreInfoModal({ section: 'JENIS' })}
                      className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                        isJenis
                          ? 'bg-sky-500/30 text-sky-100'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {tr('7 Jenis', '7 大类别')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScoreInfoModal({ section: 'PENGHARGAAN' })}
                      className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                        !isJenis
                          ? 'bg-amber-500/30 text-amber-100'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {tr('3 Penghargaan', '3 大奖项')}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScoreInfoModal(null)}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    aria-label={tr('Tutup', '关闭')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Quick Category Switcher Pills */}
              <div className="px-5 py-2.5 border-b border-white/10 bg-white/[0.02] flex items-center gap-1.5 overflow-x-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setScoreInfoModal({ section: scoreInfoModal.section })}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    !activeMeta
                      ? isJenis
                        ? 'bg-sky-500/25 border-sky-400/60 text-white'
                        : 'bg-amber-500/25 border-amber-400/60 text-white'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {tr('Semua', '全部')} ({sectionRecords.length})
                </button>
                {pool.map((c) => {
                  const cnt = sectionRecords.filter((r) => r.subCategory === c.id).length;
                  const selected = activeMeta?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setScoreInfoModal({
                          section: scoreInfoModal.section,
                          subCategory: c.id,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                        selected
                          ? isJenis
                            ? 'bg-sky-500/25 border-sky-400/60 text-white'
                            : 'bg-amber-500/25 border-amber-400/60 text-white'
                          : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {isZh ? c.zhLabel : c.shortLabel}{' '}
                      <span className="font-mono opacity-80">({cnt})</span>
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Required Documentation Rules */}
                <div
                  className={`rounded-xl border p-4 ${
                    isJenis
                      ? 'bg-sky-500/10 border-sky-400/30'
                      : 'bg-amber-500/10 border-amber-400/30'
                  }`}
                >
                  <div
                    className={`text-xs font-bold flex items-center gap-1.5 mb-2 ${
                      isJenis ? 'text-sky-200' : 'text-amber-200'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {tr('Persyaratan Dokumentasi Wajib', '必须提交的资料要求')}
                    </span>
                  </div>
                  {isJenis ? (
                    <ul className="text-xs text-slate-200 space-y-1.5 list-disc list-inside leading-relaxed">
                      <li>
                        {tr(
                          'Nama lengkap dan Nomor ID karyawan yang mengajukan (individu atau tim, sesuai data karyawan QM-GP).',
                          '提交改善的个人或团队成员姓名与工牌号（与 QM-GP 员工档案一致）。'
                        )}
                      </li>
                      <li>
                        {tr(
                          'Dokumentasi foto SEBELUM dan SESUDAH pelaksanaan proyek SCORE.',
                          'SCORE 改善项目实施前与实施后的对比照片记录。'
                        )}
                      </li>
                    </ul>
                  ) : (
                    <ul className="text-xs text-slate-200 space-y-1.5 list-disc list-inside leading-relaxed">
                      <li>
                        {tr(
                          'Nama lengkap dan Nomor ID karyawan penerima penghargaan (individu atau tim, sesuai data karyawan QM-GP).',
                          '获奖个人或团队成员姓名与工牌号（与 QM-GP 员工档案一致）。'
                        )}
                      </li>
                      <li>
                        {tr(
                          'Dokumentasi foto karya SEBELUM dan SESUDAH pelaksanaan proyek SCORE.',
                          'SCORE 获奖作品实施前与实施后的对比照片记录。'
                        )}
                      </li>
                      <li>
                        {tr(
                          'Dokumentasi foto momen PENERIMAAN PENGHARGAAN.',
                          '颁奖现场与获奖合影照片记录。'
                        )}
                      </li>
                    </ul>
                  )}
                </div>

                {activeMeta ? (
                  <>
                    {/* Focused Category Explanation */}
                    <div className="rounded-xl bg-white/[0.04] border border-white/10 p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                            isJenis
                              ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                              : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                          }`}
                        >
                          {isJenis
                            ? tr('Kategori Proyek Jenis', '改善项目类别')
                            : tr('Kategori Penghargaan', '表彰奖项类别')}
                        </span>
                        <span className="font-mono text-xs text-slate-300">
                          {matchingRecords.length}{' '}
                          {tr('dokumentasi tersimpan', '条已录入记录')}
                        </span>
                      </div>
                      <h4 className="font-display font-bold text-xl text-white">
                        {isZh ? activeMeta.zhLabel : activeMeta.label}
                      </h4>
                      <p className="text-sm sm:text-[15px] text-slate-100 leading-relaxed">
                        {isZh ? activeMeta.zhDescription : activeMeta.description}
                      </p>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {isZh ? activeMeta.description : activeMeta.zhDescription}
                      </p>
                    </div>

                    {/* Saved Submissions for this Category */}
                    <div className="space-y-3">
                      <div className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                        {tr('Daftar Dokumentasi pada Kategori Ini', '该类别已录入记录')}
                      </div>
                      {matchingRecords.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {matchingRecords.map((rec, idx) => (
                            <button
                              key={rec.id || `${rec.subCategory}-${idx}`}
                              type="button"
                              onClick={() => setZoomedScore(rec)}
                              className="text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 p-3 transition-all cursor-pointer group space-y-2.5"
                            >
                              <div
                                className={`grid gap-1.5 ${
                                  rec.section === 'PENGHARGAAN' ? 'grid-cols-3' : 'grid-cols-2'
                                }`}
                              >
                                <div className="relative h-24 rounded-lg overflow-hidden bg-slate-950 border border-white/10">
                                  <img
                                    src={rec.beforePhotoUrl}
                                    alt={tr('Sebelum', '改善前')}
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[9px] font-bold">
                                    {tr('Sebelum', '前')}
                                  </span>
                                </div>
                                <div className="relative h-24 rounded-lg overflow-hidden bg-slate-950 border border-emerald-400/35">
                                  <img
                                    src={rec.afterPhotoUrl}
                                    alt={tr('Sesudah', '改善后')}
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">
                                    {tr('Sesudah', '后')}
                                  </span>
                                </div>
                                {rec.section === 'PENGHARGAAN' && (
                                  <div className="relative h-24 rounded-lg overflow-hidden bg-slate-950 border border-amber-400/40">
                                    <img
                                      src={rec.awardPhotoUrl || rec.afterPhotoUrl}
                                      alt={tr('Penghargaan', '颁奖')}
                                      className="w-full h-full object-cover"
                                    />
                                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-bold">
                                      {tr('Award', '颁奖')}
                                    </span>
                                  </div>
                                )}
                              </div>
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-sm text-white group-hover:text-sky-200 line-clamp-1">
                                    {rec.title}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                    {rec.eventDate}
                                  </span>
                                </div>
                                {rec.description && (
                                  <p className="text-xs text-slate-300 line-clamp-2 mt-1">
                                    {rec.description}
                                  </p>
                                )}
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {(rec.participants || []).slice(0, 3).map((p, pIdx) => (
                                    <span
                                      key={`${p.idCardNumber}-${pIdx}`}
                                      className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-slate-100"
                                    >
                                      {p.name}{' '}
                                      <span className="font-mono text-sky-300">
                                        ({p.idCardNumber})
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-6 text-center text-xs text-slate-300">
                          {tr(
                            'Belum ada dokumentasi yang diinput untuk kategori ini.',
                            '该类别暂时还没有已录入的记录。'
                          )}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  /* Overview Grid of all 7 Jenis or all 3 Penghargaan */
                  <div
                    className={`grid grid-cols-1 gap-3 ${
                      isJenis ? 'md:grid-cols-2' : 'md:grid-cols-3'
                    }`}
                  >
                    {pool.map((c) => {
                      const cnt = sectionRecords.filter((r) => r.subCategory === c.id).length;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setScoreInfoModal({
                              section: scoreInfoModal.section,
                              subCategory: c.id,
                            })
                          }
                          className={`text-left rounded-xl p-4 border transition-all cursor-pointer group flex flex-col justify-between gap-2.5 ${
                            isJenis
                              ? 'bg-white/[0.04] hover:bg-sky-500/[0.12] border-white/10 hover:border-sky-400/50'
                              : 'bg-amber-500/[0.06] hover:bg-amber-500/[0.15] border-amber-400/25 hover:border-amber-300/70'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="font-display font-bold text-sm text-white group-hover:text-sky-100 leading-snug">
                                {isZh ? c.zhLabel : c.label}
                              </h4>
                              <span
                                className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold shrink-0 ${
                                  isJenis
                                    ? 'bg-sky-500/20 text-sky-200'
                                    : 'bg-amber-500/25 text-amber-200'
                                }`}
                              >
                                {cnt}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 leading-relaxed">
                              {isZh ? c.zhDescription : c.description}
                            </p>
                          </div>
                          <div
                            className={`text-[11px] font-semibold flex items-center justify-between pt-2 border-t border-white/10 ${
                              isJenis ? 'text-sky-300' : 'text-amber-300'
                            }`}
                          >
                            <span>{tr('Lihat detail & dokumentasi', '查看详情与记录')}</span>
                            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {/* Collage Photo Notice Dashboard */}
      {collageNoticeIndex !== null && (
        <CollageNoticeDashboardModal
          photos={effectiveCollage}
          initialIndex={collageNoticeIndex}
          isAdmin={isAdmin}
          onClose={() => setCollageNoticeIndex(null)}
          onOpenManager={
            onOpenCollageManager
              ? () => {
                  setCollageNoticeIndex(null);
                  onOpenCollageManager();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
