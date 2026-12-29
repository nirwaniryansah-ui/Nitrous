import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  PauseCircle,
  AlertOctagon,
  WifiOff,
  ChevronLeft,
  ChevronRight,
  X,
  Trash2,
  Download,
  AlertTriangle,
  CheckCircle2,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  createDailyDefect,
  createInspection,
  deleteCollectionRecord,
  evaluateInspection,
  listAllInspectionDefectPhotos,
  listDailyDefects,
  uploadEvidencePhoto,
} from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { AutoText } from './AutoText';
import { normalizeIndustrialTextSync } from '../lib/autoTranslate';
import { InspectionTargetDashboard } from './InspectionTargetDashboard';
import {
  DailyDefectInputModal,
  DailyDefectRegistryPanel,
  DefectLevelEditor,
  defectKindLabel,
  getDefectLevelStyle,
  resolveRowLocation,
  revokeDefectRowPreviews,
  type PendingDefectRow,
} from './DailyDefectSection';
import { createClientLocalId, enqueueOfflineItem } from '../lib/offlineSync';
import {
  ORG_OPERATIONAL_GROUPS,
  PENERIMAAN_STOCKPILE_TARGET_PCT,
  PRODUCT_CATEGORIES,
  STOCKPILE_SHIFT_SCHEDULE,
  detectShiftFromDateTime,
  formatCodeNumber,
  generateDocId,
  getInspectionGroupPicLabel,
  getShiftMeta,
  resolveDailyTargets,
  resolveShiftInspectionTargets,
  resolveShiftStockpileTarget,
  sanitizeText,
  type DailyDefectEntry,
  type DefectItemSnapshot,
  type EvaluationStatus,
  type InspectionGroupUnit,
  type InspectionPhoto,
  type InspectionPicData,
  type InspectionRecord,
  type OrgMember,
  type ProductCategory,
  type StockpileTarget,
  type TargetEvaluationData,
  type WorkShift,
} from '../types/qmgp';

interface QualityInspectionViewProps {
  inspections: InspectionRecord[];
  photos: InspectionPhoto[];
  stockpileTargets: StockpileTarget[];
  orgMembers?: OrgMember[];
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOfflineQueued: () => void;
  onCreateNcrFromInspection: (ins: InspectionRecord) => void;
}

const PAGE_SIZE = 10;

function getLocalDateValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getCurrentLocalShift(): WorkShift {
  const hour = new Date().getHours();
  if (hour >= 8 && hour < 16) return 'PAGI';
  if (hour >= 16 && hour < 24) return 'SORE';
  return 'MALAM';
}

export function QualityInspectionView({
  inspections,
  photos,
  stockpileTargets,
  orgMembers = [],
  isOnline,
  onRefresh,
  onOfflineQueued,
  onCreateNcrFromInspection,
}: QualityInspectionViewProps) {
  const { profile, permissions } = useAuth();
  const { lang, tr, dateLocale, productCategoryLabel, groupUnitLabel, evalStatusLabel, locationLabel } =
    useLanguage();
  const unitLabel = (raw?: string | null) =>
    raw ? normalizeIndustrialTextSync(raw, lang) : '';
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [selectedInspection, setSelectedInspection] = useState<InspectionRecord | null>(null);
  const [evalModalStatus, setEvalModalStatus] = useState<EvaluationStatus>('OK');
  const [evalModalNotes, setEvalModalNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InspectionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<InspectionPhoto | null>(null);

  // A. Total Inspeksi Harian (1. Penerimaan, 2. Baja Export)
  const [inspectionDate, setInspectionDate] = useState(() => getLocalDateValue());
  const [shift, setShift] = useState<WorkShift>(() => getCurrentLocalShift());
  const [category, setCategory] = useState<ProductCategory>('BAJA LEBAR');
  const [groupUnit, setGroupUnit] = useState<InspectionGroupUnit>('GRUP A');
  const [unit, setUnit] = useState('Lembar');
  const [penanggungJawabName, setPenanggungJawabName] = useState('');
  const [penanggungJawabIdCard, setPenanggungJawabIdCard] = useState('');
  const [wakilPenanggungJawabName, setWakilPenanggungJawabName] = useState('');
  const [wakilPenanggungJawabIdCard, setWakilPenanggungJawabIdCard] = useState('');
  const [penerimaan, setPenerimaan] = useState('0');
  const [bajaExport, setBajaExport] = useState('0');
  const [jumlahPemeriksaan, setJumlahPemeriksaan] = useState('0');
  const [evaluateExportTarget, setEvaluateExportTarget] = useState(false);
  const [shortfallReason, setShortfallReason] = useState('');
  const [dailyNotes, setDailyNotes] = useState('');

  // Standalone Daily Defect registry & input modal (accessible to ALL active employees)
  const [showDefectModal, setShowDefectModal] = useState(false);
  const [dailyDefects, setDailyDefects] = useState<DailyDefectEntry[]>([]);
  const [defectPhotos, setDefectPhotos] = useState<InspectionPhoto[]>([]);
  const [defectsLoading, setDefectsLoading] = useState(false);

  const loadDailyDefects = async () => {
    setDefectsLoading(true);
    try {
      const [list, allDefPhotos] = await Promise.all([
        listDailyDefects(),
        listAllInspectionDefectPhotos().catch(() => [] as InspectionPhoto[]),
      ]);
      setDailyDefects(list);
      if (allDefPhotos.length > 0) setDefectPhotos(allDefPhotos);
    } catch {
      // Keep previous list on transient error
    } finally {
      setDefectsLoading(false);
    }
  };

  const mergedPhotos = useMemo(() => {
    if (defectPhotos.length === 0) return photos;
    const map = new Map<string, InspectionPhoto>();
    photos.forEach((p) => {
      if (p.id) map.set(p.id, p);
    });
    defectPhotos.forEach((p) => {
      if (p.id) map.set(p.id, p);
    });
    return Array.from(map.values());
  }, [photos, defectPhotos]);

  useEffect(() => {
    loadDailyDefects();
  }, []);

  // B. Bagian Cacat (H = Tingkat Parah, M = Tingkat Sedang, L = Tingkat Menengah/Ringan; maks 10 cacat per tingkat)
  const [tingkatParah, setTingkatParah] = useState('0');
  const [keteranganParah, setKeteranganParah] = useState('');
  const [defectRowsH, setDefectRowsH] = useState<PendingDefectRow[]>([]);

  const [tingkatSedang, setTingkatSedang] = useState('0');
  const [keteranganSedang, setKeteranganSedang] = useState('');
  const [defectRowsM, setDefectRowsM] = useState<PendingDefectRow[]>([]);

  const [tingkatMenengah, setTingkatMenengah] = useState('0');
  const [keteranganMenengah, setKeteranganMenengah] = useState('');
  const [defectRowsL, setDefectRowsL] = useState<PendingDefectRow[]>([]);

  const rowsHRef = useRef<PendingDefectRow[]>([]);
  const rowsMRef = useRef<PendingDefectRow[]>([]);
  const rowsLRef = useRef<PendingDefectRow[]>([]);
  rowsHRef.current = defectRowsH;
  rowsMRef.current = defectRowsM;
  rowsLRef.current = defectRowsL;

  useEffect(() => {
    return () => {
      revokeDefectRowPreviews(rowsHRef.current);
      revokeDefectRowPreviews(rowsMRef.current);
      revokeDefectRowPreviews(rowsLRef.current);
    };
  }, []);

  // C. Evaluasi Status
  const [initialEvaluation, setInitialEvaluation] = useState<EvaluationStatus>('PENDING');
  const [evaluationNotes, setEvaluationNotes] = useState('');

  const totalHarian = useMemo(() => {
    if (category === 'BAJA LEBAR') {
      const p = Math.max(0, Number(penerimaan) || 0);
      const e = Math.max(0, Number(bajaExport) || 0);
      return p + e;
    }
    return Math.max(0, Number(jumlahPemeriksaan) || 0);
  }, [category, penerimaan, bajaExport, jumlahPemeriksaan]);

  const shiftMeta = useMemo(() => getShiftMeta(shift), [shift]);

  const formattedShiftDay = useMemo(() => {
    const raw = (inspectionDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const [y, m, d] = raw.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(dateLocale, {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }, [inspectionDate, dateLocale]);

  const liveTargetEval = useMemo(() => {
    const dateKey = (inspectionDate || '').slice(0, 10);
    const stockpile = stockpileTargets.find((s) => s.date === dateKey) || null;
    const shiftStockpile = resolveShiftStockpileTarget(stockpile, shift);
    const shiftTargets = resolveShiftInspectionTargets(stockpile, shift);
    const resolvedTargets = resolveDailyTargets(stockpile);
    const isBajaLebar = category === 'BAJA LEBAR';
    const pInput = isBajaLebar ? Math.max(0, Number(penerimaan) || 0) : 0;
    const eInput = isBajaLebar ? Math.max(0, Number(bajaExport) || 0) : 0;

    let prevPenerimaan = 0;
    let prevExport = 0;
    let prevBalok = 0;
    let prevBulat = 0;

    inspections.forEach((ins) => {
      if ((ins.inspectionDate || '').slice(0, 10) !== dateKey) return;
      if (ins.groupUnit !== groupUnit) return;
      const insShift = ins.shift || detectShiftFromDateTime(ins.inspectionDate);
      if (!shiftStockpile.isPerShift || insShift === shift) {
        prevPenerimaan += ins.dailyInspection?.penerimaan ?? 0;
      }
      if (!shiftTargets.isPerShift || insShift === shift) {
        prevExport += ins.dailyInspection?.bajaExport ?? 0;
        if (ins.category === 'BAJA BALOK') {
          prevBalok += ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0;
        }
        if (ins.category === 'BAJA BULAT') {
          prevBulat += ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0;
        }
      }
    });

    const accPenerimaan = prevPenerimaan + pInput;
    const accExport = prevExport + eInput;
    const accBalok = prevBalok + (category === 'BAJA BALOK' ? totalHarian : 0);
    const accBulat = prevBulat + (category === 'BAJA BULAT' ? totalHarian : 0);

    const missedTargets: string[] = [];
    const belowHalfTargets: string[] = [];

    let penerimaanSharePct: number | undefined;
    let penerimaanTargetPct: number | undefined;
    if (isBajaLebar && shiftStockpile.incomingBars > 0 && shiftStockpile.targetBars > 0) {
      penerimaanSharePct = Math.round((accPenerimaan / shiftStockpile.incomingBars) * 1000) / 10;
      penerimaanTargetPct = Math.round((accPenerimaan / shiftStockpile.targetBars) * 1000) / 10;
      if (accPenerimaan < shiftStockpile.targetBars) {
        missedTargets.push(
          tr(
            `Penerimaan ${groupUnit} (${shiftMeta.labelId}): ${accPenerimaan} / ${shiftStockpile.incomingBars} btg = ${penerimaanSharePct}% (target ${PENERIMAAN_STOCKPILE_TARGET_PCT}% = ${shiftStockpile.targetBars} btg dari stockpile ${shiftStockpile.isPerShift ? shiftMeta.labelId.toLowerCase() : 'harian'})`,
            `入库检验 ${groupUnitLabel(groupUnit)}（${shiftMeta.labelZh}）：${accPenerimaan} / ${shiftStockpile.incomingBars} 支 = ${penerimaanSharePct}%（${shiftStockpile.isPerShift ? shiftMeta.labelZh : '当日'}料场 ${PENERIMAAN_STOCKPILE_TARGET_PCT}% 目标为 ${shiftStockpile.targetBars} 支）`
          )
        );
        if (penerimaanTargetPct < 50) {
          belowHalfTargets.push(`${tr('Penerimaan', '入库检验')} (${penerimaanSharePct}%)`);
        }
      }
    }

    const expGroupTarget = shiftTargets.bajaExport;
    let bajaExportPct: number | undefined;
    const shouldCheckExport = isBajaLebar && (eInput > 0 || evaluateExportTarget) && expGroupTarget > 0;
    if (shouldCheckExport) {
      bajaExportPct = Math.round((accExport / expGroupTarget) * 1000) / 10;
      if (accExport < expGroupTarget) {
        missedTargets.push(
          tr(
            `Baja Export ${groupUnit}${shiftTargets.isPerShift ? ` (${shiftMeta.labelId})` : ''}: ${accExport} / ${expGroupTarget} btg (${bajaExportPct}% dari target ${shiftTargets.isPerShift ? shiftMeta.labelId.toLowerCase() : 'grup'})`,
            `出口钢材 ${groupUnitLabel(groupUnit)}${shiftTargets.isPerShift ? `（${shiftMeta.labelZh}）` : ''}：${accExport} / ${expGroupTarget} 支（占${shiftTargets.isPerShift ? shiftMeta.labelZh : '班组'}目标 ${bajaExportPct}%）`
          )
        );
        if (bajaExportPct < 50) {
          belowHalfTargets.push(`${tr('Baja Export', '出口钢材')} (${bajaExportPct}%)`);
        }
      }
    }

    const blkGroupTarget = shiftTargets.bajaBalok;
    let bajaBalokPct: number | undefined;
    if (category === 'BAJA BALOK' && blkGroupTarget > 0) {
      bajaBalokPct = Math.round((accBalok / blkGroupTarget) * 1000) / 10;
      if (accBalok < blkGroupTarget) {
        missedTargets.push(
          tr(
            `Baja Balok ${groupUnit}${shiftTargets.isPerShift ? ` (${shiftMeta.labelId})` : ''}: ${accBalok} / ${blkGroupTarget} btg (${bajaBalokPct}% dari target ${shiftTargets.isPerShift ? shiftMeta.labelId.toLowerCase() : 'grup'})`,
            `型钢 ${groupUnitLabel(groupUnit)}${shiftTargets.isPerShift ? `（${shiftMeta.labelZh}）` : ''}：${accBalok} / ${blkGroupTarget} 支（占${shiftTargets.isPerShift ? shiftMeta.labelZh : '班组'}目标 ${bajaBalokPct}%）`
          )
        );
        if (bajaBalokPct < 50) {
          belowHalfTargets.push(`${tr('Baja Balok', '型钢')} (${bajaBalokPct}%)`);
        }
      }
    }

    const bltGroupTarget = shiftTargets.bajaBulat;
    let bajaBulatPct: number | undefined;
    if (category === 'BAJA BULAT' && bltGroupTarget > 0) {
      bajaBulatPct = Math.round((accBulat / bltGroupTarget) * 1000) / 10;
      if (accBulat < bltGroupTarget) {
        missedTargets.push(
          tr(
            `Baja Bulat ${groupUnit}${shiftTargets.isPerShift ? ` (${shiftMeta.labelId})` : ''}: ${accBulat} / ${bltGroupTarget} btg (${bajaBulatPct}% dari target ${shiftTargets.isPerShift ? shiftMeta.labelId.toLowerCase() : 'grup'})`,
            `圆钢 ${groupUnitLabel(groupUnit)}${shiftTargets.isPerShift ? `（${shiftMeta.labelZh}）` : ''}：${accBulat} / ${bltGroupTarget} 支（占${shiftTargets.isPerShift ? shiftMeta.labelZh : '班组'}目标 ${bajaBulatPct}%）`
          )
        );
        if (bajaBulatPct < 50) {
          belowHalfTargets.push(`${tr('Baja Bulat', '圆钢')} (${bajaBulatPct}%)`);
        }
      }
    }

    return {
      stockpile,
      shiftStockpile,
      shiftTargets,
      resolvedTargets,
      accPenerimaan,
      accExport,
      accBalok,
      accBulat,
      penerimaanSharePct,
      penerimaanTargetPct,
      bajaExportPct,
      bajaBalokPct,
      bajaBulatPct,
      missedTargets,
      belowHalfTargets,
      targetMet: missedTargets.length === 0,
      hasBelowHalfTarget: belowHalfTargets.length > 0,
    };
  }, [
    inspectionDate,
    shift,
    shiftMeta,
    stockpileTargets,
    inspections,
    groupUnit,
    category,
    penerimaan,
    bajaExport,
    totalHarian,
    evaluateExportTarget,
    tr,
    groupUnitLabel,
  ]);

  const groupPjOptions = useMemo(
    () =>
      orgMembers.filter(
        (m) => m.groupUnit === groupUnit && m.position === 'Penanggung Jawab'
      ),
    [orgMembers, groupUnit]
  );

  const groupWakilPjOptions = useMemo(
    () =>
      orgMembers.filter(
        (m) => m.groupUnit === groupUnit && m.position === 'Wakil Penanggung Jawab'
      ),
    [orgMembers, groupUnit]
  );

  const applyGroupDefaults = (grp: InspectionGroupUnit) => {
    setGroupUnit(grp);
    const pj = orgMembers.find(
      (m) => m.groupUnit === grp && m.position === 'Penanggung Jawab'
    );
    const wpj = orgMembers.find(
      (m) => m.groupUnit === grp && m.position === 'Wakil Penanggung Jawab'
    );
    if (pj) {
      setPenanggungJawabName(pj.fullName);
      setPenanggungJawabIdCard(pj.idCardNumber);
    }
    if (wpj) {
      setWakilPenanggungJawabName(wpj.fullName);
      setWakilPenanggungJawabIdCard(wpj.idCardNumber);
    }
  };

  const handleCategoryChange = (cat: ProductCategory) => {
    setCategory(cat);
    setUnit(cat === 'BAJA LEBAR' ? 'Lembar' : 'Batang');
  };

  const resetForm = () => {
    revokeDefectRowPreviews(defectRowsH);
    revokeDefectRowPreviews(defectRowsM);
    revokeDefectRowPreviews(defectRowsL);
    setInspectionDate(getLocalDateValue());
    setShift(getCurrentLocalShift());
    setPenanggungJawabName('');
    setPenanggungJawabIdCard('');
    setWakilPenanggungJawabName('');
    setWakilPenanggungJawabIdCard('');
    setPenerimaan('0');
    setBajaExport('0');
    setJumlahPemeriksaan('0');
    setEvaluateExportTarget(false);
    setShortfallReason('');
    setDailyNotes('');
    setTingkatParah('0');
    setKeteranganParah('');
    setDefectRowsH([]);
    setTingkatSedang('0');
    setKeteranganSedang('');
    setDefectRowsM([]);
    setTingkatMenengah('0');
    setKeteranganMenengah('');
    setDefectRowsL([]);
    setInitialEvaluation('PENDING');
    setEvaluationNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);
    setFormSuccess(null);

    const pjName = sanitizeText(penanggungJawabName, 120);
    const pjId = sanitizeText(penanggungJawabIdCard, 60);
    const wpjName = sanitizeText(wakilPenanggungJawabName, 120);
    const wpjId = sanitizeText(wakilPenanggungJawabIdCard, 60);

    if (pjName.length < 2 || pjId.length < 2 || wpjName.length < 2 || wpjId.length < 2) {
      setFormError(
        tr(
          'Pengisian inspeksi harian wajib dilakukan oleh Penanggung Jawab dan Wakil Penanggung Jawab beserta Nomor ID Card masing-masing (minimal 2 karakter).',
          '每日检验须由负责人及副负责人共同填写，并提供各自工牌号（至少 2 个字符）。'
        )
      );
      return;
    }

    if (!liveTargetEval.targetMet && sanitizeText(shortfallReason, 1000).length < 3) {
      setFormError(
        tr(
          'Target harian belum tercapai. Anda wajib mengisi "Alasan Tidak Mencapai Target" minimal 3 karakter.',
          '每日目标尚未达成，请至少填写 3 个字符的“未达标原因”。'
        )
      );
      return;
    }

    const generatedInspectionNumber = formatCodeNumber('INS');

    const isBajaLebar = category === 'BAJA LEBAR';
    const penerimaanVal = isBajaLebar ? Math.max(0, Number(penerimaan) || 0) : 0;
    const bajaExportVal = isBajaLebar ? Math.max(0, Number(bajaExport) || 0) : 0;
    const totalHarianVal = isBajaLebar
      ? penerimaanVal + bajaExportVal
      : Math.max(0, Number(jumlahPemeriksaan) || 0);

    const allDefectRows = [...defectRowsH, ...defectRowsM, ...defectRowsL];
    if (allDefectRows.some((r) => r.photoProcessing)) {
      setFormError(
        tr(
          'Tunggu sebentar, foto cacat sedang diproses sebelum menyimpan.',
          '缺陷照片正在处理中，请稍候再保存。'
        )
      );
      return;
    }
    for (const row of allDefectRows) {
      const loc = resolveRowLocation(row);
      if (!row.date || !loc || !row.inspectorName.trim() || !row.description.trim()) {
        setFormError(
          tr(
            `Formulir cacat tingkat ${row.level} belum lengkap. Pastikan Tanggal, Lokasi, Inspektor, dan Uraian Cacat telah diisi.`,
            `${row.level} 级缺陷表单未填写完整，请确保日期、地点、检验员和缺陷说明均已填写。`
          )
        );
        return;
      }
    }

    const parahVal = Math.max(Math.max(0, Number(tingkatParah) || 0), defectRowsH.length);
    const sedangVal = Math.max(Math.max(0, Number(tingkatSedang) || 0), defectRowsM.length);
    const menengahVal = Math.max(Math.max(0, Number(tingkatMenengah) || 0), defectRowsL.length);

    const finalEval: EvaluationStatus =
      permissions.canEvaluateInspection
        ? initialEvaluation
        : initialEvaluation === 'HOLD'
        ? 'HOLD'
        : 'PENDING';

    const targetEvalPayload: TargetEvaluationData = {
      targetMet: liveTargetEval.targetMet,
      hasBelowHalfTarget: liveTargetEval.hasBelowHalfTarget,
      ...(liveTargetEval.targetMet
        ? {}
        : { shortfallReason: sanitizeText(shortfallReason, 1000) }),
      ...(isBajaLebar &&
      liveTargetEval.shiftStockpile.incomingBars > 0 &&
      liveTargetEval.shiftStockpile.targetBars > 0
        ? {
            stockpileTotalBars: liveTargetEval.shiftStockpile.incomingBars,
            penerimaanTargetBars: liveTargetEval.shiftStockpile.targetBars,
          }
        : {}),
      bajaExportTargetGroup: liveTargetEval.shiftTargets.bajaExport,
      bajaBalokTargetGroup: liveTargetEval.shiftTargets.bajaBalok,
      bajaBulatTargetGroup: liveTargetEval.shiftTargets.bajaBulat,
      ...(liveTargetEval.penerimaanSharePct !== undefined
        ? { penerimaanSharePct: liveTargetEval.penerimaanSharePct }
        : {}),
      ...(liveTargetEval.penerimaanTargetPct !== undefined
        ? { penerimaanTargetPct: liveTargetEval.penerimaanTargetPct }
        : {}),
      ...(liveTargetEval.bajaExportPct !== undefined
        ? { bajaExportPct: liveTargetEval.bajaExportPct }
        : {}),
      ...(liveTargetEval.bajaBalokPct !== undefined
        ? { bajaBalokPct: liveTargetEval.bajaBalokPct }
        : {}),
      ...(liveTargetEval.bajaBulatPct !== undefined
        ? { bajaBulatPct: liveTargetEval.bajaBulatPct }
        : {}),
      missedTargets: liveTargetEval.missedTargets,
      belowHalfTargets: liveTargetEval.belowHalfTargets,
    };

    setSubmitting(true);
    try {
      const entityTempId = generateDocId('ins');
      const parahPhotoIds: string[] = [];
      const sedangPhotoIds: string[] = [];
      const menengahPhotoIds: string[] = [];
      const defectSnapshots: DefectItemSnapshot[] = [];

      const uploadedRowsMeta: Array<{
        row: PendingDefectRow;
        photoId?: string;
        photoFileName?: string;
      }> = [];

      if (isOnline) {
        for (const row of allDefectRows) {
          let photoId: string | undefined;
          let photoFileName: string | undefined;
          if (row.file) {
            const label =
              row.level === 'H'
                ? 'Cacat Tingkat Parah'
                : row.level === 'M'
                ? 'Cacat Tingkat Sedang'
                : 'Cacat Tingkat Menengah';
            const uploaded = await uploadEvidencePhoto({
              file: row.file,
              preCompressedDataUrl: row.compressedDataUrl,
              entityType: 'INSPECTION',
              entityId: entityTempId,
              caption: `[${label} - ${row.defectKind}] ${generatedInspectionNumber} - ${row.description.trim()}`,
              userId: profile.uid,
              userName: profile.displayName,
            });
            if (uploaded.id) {
              photoId = uploaded.id;
              photoFileName = uploaded.fileName;
              if (row.level === 'H') parahPhotoIds.push(uploaded.id);
              else if (row.level === 'M') sedangPhotoIds.push(uploaded.id);
              else menengahPhotoIds.push(uploaded.id);
            }
          }
          uploadedRowsMeta.push({ row, photoId, photoFileName });
          defectSnapshots.push({
            id: row.localId,
            level: row.level,
            date: row.date,
            location: resolveRowLocation(row),
            inspectorName: sanitizeText(row.inspectorName, 120),
            ...(row.steelCode.trim() ? { steelCode: sanitizeText(row.steelCode, 80) } : {}),
            defectKind: row.defectKind,
            description: sanitizeText(row.description, 1500),
            ...(photoId ? { photoId } : {}),
          });
        }
      } else {
        for (const row of allDefectRows) {
          defectSnapshots.push({
            id: row.localId,
            level: row.level,
            date: row.date,
            location: resolveRowLocation(row),
            inspectorName: sanitizeText(row.inspectorName, 120),
            ...(row.steelCode.trim() ? { steelCode: sanitizeText(row.steelCode, 80) } : {}),
            defectKind: row.defectKind,
            description: sanitizeText(row.description, 1500),
          });
        }
      }

      const uploadedPhotoIds = [...parahPhotoIds, ...sedangPhotoIds, ...menengahPhotoIds];

      const picPayload: InspectionPicData = {
        penanggungJawabName: pjName,
        penanggungJawabIdCard: pjId,
        wakilPenanggungJawabName: wpjName,
        wakilPenanggungJawabIdCard: wpjId,
      };

      const payload: Omit<InspectionRecord, 'id' | 'createdAt' | 'updatedAt'> = {
        organizationId: 'PT_TTRI_QMGP',
        inspectionNumber: sanitizeText(generatedInspectionNumber, 60),
        inspectionDate: sanitizeText(inspectionDate, 40),
        category,
        groupUnit,
        shift,
        picData: picPayload,
        productName: sanitizeText(`Inspeksi Harian ${category}`, 150),
        productionNumber: '-',
        lotNumber: '-',
        heatNumber: '-',
        quantity: totalHarianVal,
        unit: sanitizeText(unit, 20) || (category === 'BAJA LEBAR' ? 'Lembar' : 'Batang'),
        inspectorId: profile.uid,
        inspectorName: sanitizeText(`${groupUnit} - ${pjName}`, 120),
        location: '-',
        dailyInspection: {
          penerimaan: penerimaanVal,
          bajaExport: bajaExportVal,
          totalHarian: totalHarianVal,
          notes: sanitizeText(dailyNotes, 500),
        },
        defectSummary: {
          tingkatParah: parahVal,
          keteranganParah: sanitizeText(keteranganParah, 400),
          parahPhotoIds,
          tingkatSedang: sedangVal,
          keteranganSedang: sanitizeText(keteranganSedang, 400),
          sedangPhotoIds,
          tingkatMenengah: menengahVal,
          keteranganMenengah: sanitizeText(keteranganMenengah, 400),
          menengahPhotoIds,
          ...(defectSnapshots.length > 0 ? { items: defectSnapshots } : {}),
        },
        targetEvaluation: targetEvalPayload,
        photoIds: uploadedPhotoIds,
        evaluationStatus: finalEval,
        evaluationNotes: sanitizeText(evaluationNotes, 1500),
        ...(finalEval === 'OK' || finalEval === 'NG'
          ? {
              evaluatedBy: profile.uid,
              evaluatedByName: sanitizeText(`${groupUnit} - ${pjName}`, 120),
              evaluatedAt: new Date().toISOString(),
            }
          : {}),
        syncOrigin: isOnline ? 'online' : 'offline-sync',
        clientLocalId: createClientLocalId('ins'),
        createdBy: profile.uid,
      };

      if (!isOnline) {
        enqueueOfflineItem({
          localId: payload.clientLocalId!,
          type: 'INSPECTION',
          payload,
          queuedAt: new Date().toISOString(),
          status: 'pending',
        });
        onOfflineQueued();
        setFormSuccess(
          tr(
            `Koneksi terputus. Total Inspeksi Harian ${payload.inspectionNumber} disimpan sementara di perangkat dan akan disinkronkan otomatis saat online.`,
            `网络已断开。每日检验记录 ${payload.inspectionNumber} 已暂存本地，联网后将自动同步。`
          )
        );
        resetForm();
        setShowForm(false);
        return;
      }

      const inspectionId = await createInspection(payload, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });

      // Mirror each structured defect row into daily_defects for tiered verification (H=Supervisor, M/L=PJ/Wakil PJ)
      for (const item of uploadedRowsMeta) {
        await createDailyDefect(
          {
            level: item.row.level,
            date: item.row.date,
            location: resolveRowLocation(item.row),
            inspectorName: sanitizeText(item.row.inspectorName, 120),
            steelCode: item.row.steelCode.trim()
              ? sanitizeText(item.row.steelCode, 80)
              : undefined,
            defectKind: item.row.defectKind,
            description: sanitizeText(item.row.description, 1500),
            photoId: item.photoId,
            photoFileName: item.photoFileName,
            inspectionId,
            inspectionNumber: payload.inspectionNumber,
            groupUnit,
            shift,
          },
          {
            uid: profile.uid,
            name: profile.displayName,
            role: profile.role,
          }
        );
      }

      setFormSuccess(
        tr(
          `Total Inspeksi Harian ${payload.inspectionNumber} (${category}) berhasil disimpan${uploadedRowsMeta.length > 0 ? ` beserta ${uploadedRowsMeta.length} rincian cacat untuk verifikasi berjenjang.` : '.'}`,
          `每日检验记录 ${payload.inspectionNumber}（${productCategoryLabel(category)}）已成功保存${uploadedRowsMeta.length > 0 ? `，并登记 ${uploadedRowsMeta.length} 条缺陷待分级核验。` : '。'}`
        )
      );
      resetForm();
      setShowForm(false);
      await Promise.all([onRefresh(), loadDailyDefects()]);
    } catch (err: any) {
      setFormError(err?.message || tr('Gagal menyimpan catatan inspeksi.', '保存检验记录失败。'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEvaluate = async () => {
    if (!selectedInspection?.id || !profile) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await evaluateInspection({
        inspectionId: selectedInspection.id,
        inspectionNumber: selectedInspection.inspectionNumber,
        category: selectedInspection.category,
        previousStatus: selectedInspection.evaluationStatus,
        newStatus: evalModalStatus,
        notes: evalModalNotes,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFormSuccess(
        tr(
          `Status inspeksi ${selectedInspection.inspectionNumber} diperbarui menjadi ${evalModalStatus}.`,
          `检验单 ${selectedInspection.inspectionNumber} 状态已更新为 ${evalModalStatus}。`
        )
      );
      setSelectedInspection(null);
      setEvalModalNotes('');
      await onRefresh();
    } catch (err: any) {
      setFormError(
        err?.message || tr('Gagal mengesahkan status evaluasi inspeksi.', '确认检验评估状态失败。')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (reason: string) => {
    if (!deleteTarget?.id || !profile || !permissions.canDeleteRecords) return;
    setDeleting(true);
    setFormError(null);
    try {
      const photoIds = Array.from(
        new Set([
          ...(deleteTarget.photoIds || []),
          ...(deleteTarget.defectSummary?.parahPhotoIds || []),
          ...(deleteTarget.defectSummary?.sedangPhotoIds || []),
          ...(deleteTarget.defectSummary?.menengahPhotoIds || []),
        ])
      );
      await deleteCollectionRecord(
        'inspection_records',
        deleteTarget.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module: 'Quality Inspection',
          details: `Hapus ${deleteTarget.inspectionNumber} (${deleteTarget.category}) — ${reason}`,
          photoIds,
        }
      );
      if (selectedInspection?.id === deleteTarget.id) {
        setSelectedInspection(null);
      }
      setFormSuccess(
        tr(
          `Catatan inspeksi ${deleteTarget.inspectionNumber} berhasil dihapus.`,
          `检验记录 ${deleteTarget.inspectionNumber} 已删除。`
        )
      );
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      setFormError(err?.message || tr('Gagal menghapus catatan inspeksi.', '删除检验记录失败。'));
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && item.evaluationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        item.inspectionNumber.toLowerCase().includes(q) ||
        (item.groupUnit || '').toLowerCase().includes(q) ||
        (item.picData?.penanggungJawabName || '').toLowerCase().includes(q) ||
        (item.picData?.penanggungJawabIdCard || '').toLowerCase().includes(q) ||
        (item.picData?.wakilPenanggungJawabName || '').toLowerCase().includes(q) ||
        (item.picData?.wakilPenanggungJawabIdCard || '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.productName.toLowerCase().includes(q) ||
        item.lotNumber.toLowerCase().includes(q) ||
        item.heatNumber.toLowerCase().includes(q) ||
        getInspectionGroupPicLabel(item).toLowerCase().includes(q)
      );
    });
  }, [inspections, search, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const selectedPhotos = useMemo(() => {
    if (!selectedInspection) return [];
    const ids = new Set([
      ...(selectedInspection.photoIds || []),
      ...(selectedInspection.defectSummary?.parahPhotoIds || []),
      ...(selectedInspection.defectSummary?.sedangPhotoIds || []),
      ...(selectedInspection.defectSummary?.menengahPhotoIds || []),
    ]);
    return photos.filter(
      (p) => (p.id && ids.has(p.id)) || p.entityId === selectedInspection.id
    );
  }, [selectedInspection, photos]);

  const severeModalPhotos = useMemo(() => {
    if (!selectedInspection) return [];
    const parahIds = new Set(selectedInspection.defectSummary?.parahPhotoIds || []);
    return selectedPhotos.filter(
      (p) =>
        (p.id && parahIds.has(p.id)) ||
        (p.caption || '').startsWith('[Cacat Tingkat Parah')
    );
  }, [selectedInspection, selectedPhotos]);

  const moderateModalPhotos = useMemo(() => {
    if (!selectedInspection) return [];
    const sedangIds = new Set(selectedInspection.defectSummary?.sedangPhotoIds || []);
    return selectedPhotos.filter(
      (p) =>
        (p.id && sedangIds.has(p.id)) ||
        (p.caption || '').startsWith('[Cacat Tingkat Sedang')
    );
  }, [selectedInspection, selectedPhotos]);

  const mediumModalPhotos = useMemo(() => {
    if (!selectedInspection) return [];
    const menengahIds = new Set(selectedInspection.defectSummary?.menengahPhotoIds || []);
    return selectedPhotos.filter(
      (p) =>
        (p.id && menengahIds.has(p.id)) ||
        (p.caption || '').startsWith('[Cacat Tingkat Menengah')
    );
  }, [selectedInspection, selectedPhotos]);

  const otherModalPhotos = useMemo(() => {
    const used = new Set([
      ...severeModalPhotos.map((p) => p.id),
      ...moderateModalPhotos.map((p) => p.id),
      ...mediumModalPhotos.map((p) => p.id),
    ]);
    return selectedPhotos.filter((p) => !used.has(p.id));
  }, [selectedPhotos, severeModalPhotos, moderateModalPhotos, mediumModalPhotos]);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            {tr('Inspeksi Kualitas Harian Produksi Baja', '钢材生产每日质量检验')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Pencatatan Total Inspeksi Harian (Penerimaan & Baja Export) serta Data Cacat untuk Baja Lebar, Baja Balok, dan Baja Bulat',
              '记录每日检验总量（入库及出口钢材）以及宽钢、型钢和圆钢的缺陷数据'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canSubmitDailyDefect && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setFormSuccess(null);
                setShowDefectModal(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-sm font-medium transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('Input Cacat Harian', '填报每日缺陷')}</span>
            </button>
          )}
          {permissions.canCreateInspection && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setFormSuccess(null);
                if (!showForm) {
                  applyGroupDefaults(groupUnit);
                }
                setShowForm(!showForm);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-sm font-medium transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {showForm
                  ? tr('Tutup Formulir', '关闭表单')
                  : tr('Buat Inspeksi Harian', '新建每日检验')}
              </span>
            </button>
          )}
        </div>
      </div>

      {formSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
          {formSuccess}
        </div>
      )}
      {formError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {formError}
        </div>
      )}

      {/* Target Stockpile & Daily Charts Dashboard */}
      <InspectionTargetDashboard
        inspections={inspections}
        stockpileTargets={stockpileTargets}
        canInputStockpile={permissions.canManageSettings}
        onRefresh={onRefresh}
      />

      {/* Daily Inspection Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-8">
          {!isOnline && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                {tr(
                  'Anda sedang offline. Data inspeksi akan disimpan di perangkat hingga koneksi kembali (foto baru memerlukan koneksi online).',
                  '当前处于离线状态。检验数据将暂存本机，联网后自动同步（上传新照片需联网）。'
                )}
              </span>
            </div>
          )}

          {/* Category & Group Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                {tr('Pilih Kategori Produk Baja', '选择钢材产品类别')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {PRODUCT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`px-4 py-3 rounded-lg border text-sm font-semibold transition-colors min-h-[46px] cursor-pointer ${
                      category === cat
                        ? 'bg-[#2563A6] border-[#2563A6] text-white'
                        : 'bg-slate-50 border-slate-200 text-[#102A43] hover:bg-slate-100'
                    }`}
                  >
                    {productCategoryLabel(cat)}
                  </button>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                {tr('Pilih Grup Pelaksana *', '选择执行班组 *')}
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {ORG_OPERATIONAL_GROUPS.map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => applyGroupDefaults(grp)}
                    className={`px-3 py-3 rounded-lg border text-sm font-semibold transition-colors min-h-[46px] cursor-pointer ${
                      groupUnit === grp
                        ? 'bg-[#102A43] border-[#102A43] text-white'
                        : 'bg-slate-50 border-slate-200 text-[#102A43] hover:bg-slate-100'
                    }`}
                  >
                    {groupUnitLabel(grp)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mandatory Data Filler: Penanggung Jawab & Wakil Penanggung Jawab + ID Card */}
          <div className="p-4 sm:p-5 rounded-xl border border-sky-200 bg-sky-50/50 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#102A43]">
                <UserCheck className="w-4 h-4 text-[#2563A6]" />
                <h4 className="font-display font-bold text-sm">
                  {tr(
                    `Wajib Diisi: Penanggung Jawab & Wakil Penanggung Jawab (${category} · ${groupUnit})`,
                    `必填：负责人与副负责人（${productCategoryLabel(category)} · ${groupUnitLabel(groupUnit)}）`
                  )}
                </h4>
              </div>
              <span className="text-[11px] font-medium text-[#2563A6]">
                {tr(
                  'Berlaku untuk Baja Lebar, Baja Balok & Baja Bulat',
                  '适用于宽钢、型钢及圆钢'
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Penanggung Jawab */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#102A43]">
                    {tr('1. Penanggung Jawab (PJ) *', '1. 负责人 (PJ) *')}
                  </span>
                  {groupPjOptions.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const found = groupPjOptions.find((m) => m.id === e.target.value);
                        if (found) {
                          setPenanggungJawabName(found.fullName);
                          setPenanggungJawabIdCard(found.idCardNumber);
                        }
                      }}
                      className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-slate-50 text-[#102A43]"
                    >
                      <option value="">
                        {tr(`Pilih dari ${groupUnit}...`, `从 ${groupUnitLabel(groupUnit)} 选择...`)}
                      </option>
                      {groupPjOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.idCardNumber})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label={tr('Nama Penanggung Jawab *', '负责人姓名 *')}>
                    <input
                      type="text"
                      value={penanggungJawabName}
                      onChange={(e) => setPenanggungJawabName(e.target.value)}
                      placeholder={tr('Nama lengkap PJ', '填写负责人全名')}
                      className="input-field"
                      required
                    />
                  </Field>
                  <Field label={tr('Nomor ID Card PJ *', '负责人工牌号 *')}>
                    <input
                      type="text"
                      value={penanggungJawabIdCard}
                      onChange={(e) => setPenanggungJawabIdCard(e.target.value)}
                      placeholder={tr('Contoh: IMIP-12345', '示例：IMIP-12345')}
                      className="input-field font-mono"
                      required
                    />
                  </Field>
                </div>
              </div>

              {/* Wakil Penanggung Jawab */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#102A43]">
                    {tr('2. Wakil Penanggung Jawab *', '2. 副负责人 *')}
                  </span>
                  {groupWakilPjOptions.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const found = groupWakilPjOptions.find((m) => m.id === e.target.value);
                        if (found) {
                          setWakilPenanggungJawabName(found.fullName);
                          setWakilPenanggungJawabIdCard(found.idCardNumber);
                        }
                      }}
                      className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-slate-50 text-[#102A43]"
                    >
                      <option value="">
                        {tr(`Pilih dari ${groupUnit}...`, `从 ${groupUnitLabel(groupUnit)} 选择...`)}
                      </option>
                      {groupWakilPjOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.idCardNumber})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label={tr('Nama Wakil Penanggung Jawab *', '副负责人姓名 *')}>
                    <input
                      type="text"
                      value={wakilPenanggungJawabName}
                      onChange={(e) => setWakilPenanggungJawabName(e.target.value)}
                      placeholder={tr('Nama lengkap Wakil PJ', '填写副负责人全名')}
                      className="input-field"
                      required
                    />
                  </Field>
                  <Field label={tr('Nomor ID Card Wakil PJ *', '副负责人工牌号 *')}>
                    <input
                      type="text"
                      value={wakilPenanggungJawabIdCard}
                      onChange={(e) => setWakilPenanggungJawabIdCard(e.target.value)}
                      placeholder={tr('Contoh: IMIP-12346', '示例：IMIP-12346')}
                      className="input-field font-mono"
                      required
                    />
                  </Field>
                </div>
              </div>
            </div>
          </div>

          {/* A. Total Inspeksi Harian */}
          <FormSection
            title={tr(
              `A. Total Inspeksi Harian (${category} · ${groupUnit})`,
              `A. 每日检验总量（${productCategoryLabel(category)} · ${groupUnitLabel(groupUnit)}）`
            )}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field label={tr('Tanggal Inspeksi', '检验日期')}>
                <input
                  type="date"
                  value={inspectionDate.slice(0, 10)}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  className="input-field font-mono"
                  required
                />
              </Field>
              <Field label={tr('Satuan', '单位')}>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder={tr('Lembar / Batang / Ton', '张 / 支 / 吨')}
                  className="input-field"
                />
              </Field>
              <Field label={tr('Total Inspeksi Harian', '当日检验合计')}>
                <input
                  type="text"
                  value={`${totalHarian} ${unit}`}
                  readOnly
                  className="input-field font-mono font-bold bg-sky-50 border-sky-200 text-[#102A43] tabular-nums"
                />
              </Field>
            </div>

            {/* Auto-Detected / Selectable Work Shift for this Group & Date */}
            <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <div className="inline-flex items-center gap-1.5 font-bold text-[#102A43]">
                  <Clock className="w-3.5 h-3.5 text-[#2563A6]" />
                  <span>
                    {tr(
                      `Jadwal Shift ${groupUnit} · ${formattedShiftDay}`,
                      `${groupUnitLabel(groupUnit)} 班次判定 · ${formattedShiftDay}`
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {tr(
                    `Shift terpilih: ${shiftMeta.labelId} (${shiftMeta.hours}). Pilih shift sesuai jadwal kerja grup.`,
                    `当前选择班次：${shiftMeta.labelZh}（${shiftMeta.hours}）。请根据班组排班选择对应班次。`
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {STOCKPILE_SHIFT_SCHEDULE.map((s) => {
                  const active = shift === s.code;
                  return (
                    <button
                      key={s.code}
                      type="button"
                      onClick={() => setShift(s.code)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#102A43] text-white border-[#102A43]'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-[#2563A6] hover:text-[#2563A6]'
                      }`}
                    >
                      <span>{tr(s.labelId, s.labelZh)}</span>{' '}
                      <span className={`font-mono text-[10px] ${active ? 'text-sky-200' : 'text-slate-400'}`}>
                        {s.hours}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {category === 'BAJA LEBAR' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <Field
                    label={tr(
                      `1. Penerimaan ${shiftMeta.labelId} (Target 45% Stockpile) *`,
                      `1. ${shiftMeta.labelZh}入库检验（目标：料场 45%）*`
                    )}
                  >
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={penerimaan}
                      onChange={(e) => setPenerimaan(e.target.value)}
                      className="input-field font-mono tabular-nums"
                      required
                    />
                  </Field>
                  <Field
                    label={tr(
                      liveTargetEval.shiftTargets.isPerShift
                        ? `2. Baja Export ${shiftMeta.labelId} (Target: ${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} btg) *`
                        : `2. Baja Export (Jatah ${groupUnit}: ${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} btg/grup) *`,
                      liveTargetEval.shiftTargets.isPerShift
                        ? `2. 出口钢材 ${shiftMeta.labelZh}（目标：${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} 支）*`
                        : `2. 出口钢材（${groupUnitLabel(groupUnit)} 目标：${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} 支/组）*`
                    )}
                  >
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={bajaExport}
                      onChange={(e) => setBajaExport(e.target.value)}
                      className="input-field font-mono tabular-nums"
                      required
                    />
                  </Field>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={evaluateExportTarget || (Number(bajaExport) || 0) > 0}
                      onChange={(e) => setEvaluateExportTarget(e.target.checked)}
                      disabled={(Number(bajaExport) || 0) > 0}
                      className="rounded border-slate-300 text-[#2563A6]"
                    />
                    <span>
                      {tr(
                        liveTargetEval.shiftTargets.isPerShift
                          ? `Hitung evaluasi target Baja Export ${groupUnit} · ${shiftMeta.labelId} (${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} btg dari total harian ${liveTargetEval.resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} btg)`
                          : `Hitung evaluasi target Baja Export ${groupUnit} (${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} btg/grup dari total ${liveTargetEval.resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} btg ÷ 3 grup)`,
                        liveTargetEval.shiftTargets.isPerShift
                          ? `计入 ${groupUnitLabel(groupUnit)} ${shiftMeta.labelZh}出口钢材目标考核（班次目标 ${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} 支 / 当日总目标 ${liveTargetEval.resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} 支）`
                          : `计入 ${groupUnitLabel(groupUnit)} 出口钢材目标考核（总目标 ${liveTargetEval.resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} 支 ÷ 3 组 = ${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} 支/组）`
                      )}
                    </span>
                  </label>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Field
                  label={tr(
                    `Jumlah Pemeriksaan ${category} · ${shiftMeta.labelId} (Target: ${(category === 'BAJA BALOK'
                      ? liveTargetEval.shiftTargets.bajaBalok
                      : liveTargetEval.shiftTargets.bajaBulat
                    ).toLocaleString(dateLocale)} btg) *`,
                    `${category === 'BAJA BALOK' ? '型钢' : '圆钢'}检验数量 · ${shiftMeta.labelZh}（目标：${(category === 'BAJA BALOK'
                      ? liveTargetEval.shiftTargets.bajaBalok
                      : liveTargetEval.shiftTargets.bajaBulat
                    ).toLocaleString(dateLocale)} 支）*`
                  )}
                >
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={jumlahPemeriksaan}
                    onChange={(e) => setJumlahPemeriksaan(e.target.value)}
                    className="input-field font-mono tabular-nums"
                    required
                  />
                </Field>
              </div>
            )}

            {/* Live Target Evaluation Preview Panel */}
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                liveTargetEval.targetMet
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-red-50/80 border-red-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  {liveTargetEval.targetMet ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span className="text-emerald-900">
                        {tr(
                          `Evaluasi Target ${category} · ${groupUnit} · ${shiftMeta.labelId} (${inspectionDate.slice(0, 10)}): Tercapai`,
                          `${category === 'BAJA LEBAR' ? '宽钢' : category === 'BAJA BALOK' ? '型钢' : '圆钢'}目标评估 · ${groupUnitLabel(groupUnit)} ${shiftMeta.labelZh}（${inspectionDate.slice(0, 10)}）：已达标`
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-red-700" />
                      <span className="text-red-900">
                        {tr(
                          `Peringatan: Target ${category} ${groupUnit} (${shiftMeta.labelId}) Belum Tercapai${liveTargetEval.hasBelowHalfTarget ? ' (< 50% Setengah Target!)' : ''}`,
                          `预警：${category === 'BAJA LEBAR' ? '宽钢' : category === 'BAJA BALOK' ? '型钢' : '圆钢'}目标未达成 · ${groupUnitLabel(groupUnit)}（${shiftMeta.labelZh}）${liveTargetEval.hasBelowHalfTarget ? '（低于一半目标 <50%！）' : ''}`
                        )}
                      </span>
                    </>
                  )}
                </div>
                {category === 'BAJA LEBAR' && liveTargetEval.shiftStockpile.incomingBars <= 0 && (
                  <span className="text-[11px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded font-medium">
                    {tr(
                      `Data stockpile ${shiftMeta.labelId} (${inspectionDate.slice(0, 10)}) belum diinput Admin`,
                      `${inspectionDate.slice(0, 10)} ${shiftMeta.labelZh}料场入库数据尚未由管理员录入`
                    )}
                  </span>
                )}
              </div>

              <div
                className={`grid grid-cols-1 ${
                  category === 'BAJA LEBAR' ? 'sm:grid-cols-2' : 'sm:grid-cols-1 max-w-sm'
                } gap-2.5 text-xs`}
              >
                {category === 'BAJA LEBAR' && (
                  <>
                    <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                      <div className="text-[11px] text-slate-500">
                        {tr(
                          `Penerimaan ${groupUnit} · ${shiftMeta.labelId} (Target ${PENERIMAAN_STOCKPILE_TARGET_PCT}%)`,
                          `${groupUnitLabel(groupUnit)} ${shiftMeta.labelZh}入库（目标 ${PENERIMAAN_STOCKPILE_TARGET_PCT}%）`
                        )}
                      </div>
                      <div
                        className={`font-mono font-bold mt-0.5 tabular-nums ${
                          liveTargetEval.penerimaanSharePct !== undefined &&
                          liveTargetEval.penerimaanSharePct < PENERIMAAN_STOCKPILE_TARGET_PCT
                            ? 'text-red-700'
                            : liveTargetEval.penerimaanSharePct !== undefined
                            ? 'text-emerald-700'
                            : 'text-[#102A43]'
                        }`}
                      >
                        {liveTargetEval.accPenerimaan.toLocaleString(dateLocale)}
                        {liveTargetEval.shiftStockpile.incomingBars > 0
                          ? ` / ${liveTargetEval.shiftStockpile.incomingBars.toLocaleString(dateLocale)} ${tr('btg', '支')} (${liveTargetEval.penerimaanSharePct ?? 0}%)`
                          : ` ${tr('btg', '支')}`}
                      </div>
                      {liveTargetEval.shiftStockpile.incomingBars > 0 && liveTargetEval.shiftStockpile.targetBars > 0 && (
                        <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                          {tr(
                            `Target ${PENERIMAAN_STOCKPILE_TARGET_PCT}%: ${liveTargetEval.shiftStockpile.targetBars.toLocaleString(dateLocale)} btg · Rumus: Grup ÷ Stockpile`,
                            `目标 ${PENERIMAAN_STOCKPILE_TARGET_PCT}%：${liveTargetEval.shiftStockpile.targetBars.toLocaleString(dateLocale)} 支 · 公式：班组÷料场`
                          )}
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                      <div className="text-[11px] text-slate-500">
                        {tr(
                          liveTargetEval.shiftTargets.isPerShift
                            ? `Baja Export · ${shiftMeta.labelId} (${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} btg)`
                            : `Baja Export ${groupUnit} (${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)}/grup)`,
                          liveTargetEval.shiftTargets.isPerShift
                            ? `出口钢材 · ${shiftMeta.labelZh}（${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)} 支）`
                            : `${groupUnitLabel(groupUnit)} 出口钢材（${liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)}/组）`
                        )}
                      </div>
                      <div
                        className={`font-mono font-bold mt-0.5 tabular-nums ${
                          liveTargetEval.bajaExportPct !== undefined && liveTargetEval.bajaExportPct < 100
                            ? 'text-red-700'
                            : 'text-[#102A43]'
                        }`}
                      >
                        {liveTargetEval.accExport.toLocaleString(dateLocale)} /{' '}
                        {liveTargetEval.shiftTargets.bajaExport.toLocaleString(dateLocale)}{' '}
                        {tr('btg', '支')}
                        {liveTargetEval.bajaExportPct !== undefined
                          ? ` (${liveTargetEval.bajaExportPct}%)`
                          : ''}
                      </div>
                    </div>
                  </>
                )}
                {category === 'BAJA BALOK' && (
                  <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                    <div className="text-[11px] text-slate-500">
                      {tr(
                        liveTargetEval.shiftTargets.isPerShift
                          ? `Baja Balok · ${shiftMeta.labelId} (${liveTargetEval.shiftTargets.bajaBalok.toLocaleString(dateLocale)} btg)`
                          : `Baja Balok ${groupUnit} (${liveTargetEval.shiftTargets.bajaBalok.toLocaleString(dateLocale)}/grup)`,
                        liveTargetEval.shiftTargets.isPerShift
                          ? `型钢 · ${shiftMeta.labelZh}（${liveTargetEval.shiftTargets.bajaBalok.toLocaleString(dateLocale)} 支）`
                          : `${groupUnitLabel(groupUnit)} 型钢（${liveTargetEval.shiftTargets.bajaBalok.toLocaleString(dateLocale)}/组）`
                      )}
                    </div>
                    <div
                      className={`font-mono font-bold mt-0.5 tabular-nums ${
                        (liveTargetEval.bajaBalokPct ?? 0) < 100 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {liveTargetEval.accBalok.toLocaleString(dateLocale)} /{' '}
                      {liveTargetEval.shiftTargets.bajaBalok.toLocaleString(dateLocale)}{' '}
                      {tr('btg', '支')} ({liveTargetEval.bajaBalokPct ?? 0}%)
                    </div>
                  </div>
                )}
                {category === 'BAJA BULAT' && (
                  <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                    <div className="text-[11px] text-slate-500">
                      {tr(
                        liveTargetEval.shiftTargets.isPerShift
                          ? `Baja Bulat · ${shiftMeta.labelId} (${liveTargetEval.shiftTargets.bajaBulat.toLocaleString(dateLocale)} btg)`
                          : `Baja Bulat ${groupUnit} (${liveTargetEval.shiftTargets.bajaBulat.toLocaleString(dateLocale)}/grup)`,
                        liveTargetEval.shiftTargets.isPerShift
                          ? `圆钢 · ${shiftMeta.labelZh}（${liveTargetEval.shiftTargets.bajaBulat.toLocaleString(dateLocale)} 支）`
                          : `${groupUnitLabel(groupUnit)} 圆钢（${liveTargetEval.shiftTargets.bajaBulat.toLocaleString(dateLocale)}/组）`
                      )}
                    </div>
                    <div
                      className={`font-mono font-bold mt-0.5 tabular-nums ${
                        (liveTargetEval.bajaBulatPct ?? 0) < 100 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {liveTargetEval.accBulat.toLocaleString(dateLocale)} /{' '}
                      {liveTargetEval.shiftTargets.bajaBulat.toLocaleString(dateLocale)}{' '}
                      {tr('btg', '支')} ({liveTargetEval.bajaBulatPct ?? 0}%)
                    </div>
                  </div>
                )}
              </div>

              {!liveTargetEval.targetMet && (
                <div className="space-y-2 pt-1">
                  <ul className="list-disc pl-5 text-xs text-red-800 space-y-0.5">
                    {liveTargetEval.missedTargets.map((m, idx) => (
                      <li key={idx}>
                        <AutoText text={m} />
                      </li>
                    ))}
                  </ul>
                  <label className="block">
                    <span className="block text-xs font-bold text-red-900 mb-1">
                      {tr(
                        'Alasan Tidak Mencapai Target (Wajib Diisi) *',
                        '未达标原因（必填）*'
                      )}
                    </span>
                    <textarea
                      rows={2}
                      value={shortfallReason}
                      onChange={(e) => setShortfallReason(e.target.value)}
                      placeholder={tr(
                        'Jelaskan penyebab target tidak tercapai (mis. kendala crane, hujan, antrean pengiriman, mesin, kekurangan material)...',
                        '请说明未达标原因（如天车受限、降雨、发货排队、设备故障或来料不足等）...'
                      )}
                      className="w-full px-3 py-2 text-sm border border-red-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                      required
                    />
                  </label>
                </div>
              )}
            </div>

            <Field label={tr('Catatan Total Inspeksi Harian (Opsional)', '每日检验备注（可选）')}>
              <input
                type="text"
                value={dailyNotes}
                onChange={(e) => setDailyNotes(e.target.value)}
                placeholder={tr(
                  'Keterangan tambahan inspeksi harian penerimaan dan baja export...',
                  '入库检验与出口钢材补充说明...'
                )}
                className="input-field"
              />
            </Field>
          </FormSection>

          {/* B. Bagian Cacat (H / M / L — maks 10 cacat per tingkat, galeri/dokumen, verifikasi berjenjang) */}
          <FormSection title={tr('B. Laporan Cacat Produk (H / M / L — Maks 10 Cacat per Bagian)', 'B. 产品缺陷记录 (H / M / L — 每级最多 10 条)')}>
            <div className="space-y-4">
              <DefectLevelEditor
                level="H"
                sectionIndex={1}
                rows={defectRowsH}
                onChange={setDefectRowsH}
                defaultDate={(inspectionDate || getLocalDateValue()).slice(0, 10)}
                defaultInspector={profile?.displayName || ''}
                countValue={tingkatParah}
                onCountChange={setTingkatParah}
                notesValue={keteranganParah}
                onNotesChange={setKeteranganParah}
              />
              <DefectLevelEditor
                level="M"
                sectionIndex={2}
                rows={defectRowsM}
                onChange={setDefectRowsM}
                defaultDate={(inspectionDate || getLocalDateValue()).slice(0, 10)}
                defaultInspector={profile?.displayName || ''}
                countValue={tingkatSedang}
                onCountChange={setTingkatSedang}
                notesValue={keteranganSedang}
                onNotesChange={setKeteranganSedang}
              />
              <DefectLevelEditor
                level="L"
                sectionIndex={3}
                rows={defectRowsL}
                onChange={setDefectRowsL}
                defaultDate={(inspectionDate || getLocalDateValue()).slice(0, 10)}
                defaultInspector={profile?.displayName || ''}
                countValue={tingkatMenengah}
                onCountChange={setTingkatMenengah}
                notesValue={keteranganMenengah}
                onNotesChange={setKeteranganMenengah}
              />
            </div>
          </FormSection>

          {/* C. Evaluasi Status Inspeksi */}
          <FormSection title={tr('C. Evaluasi Status Inspeksi', 'C. 检验状态评估')}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label={tr('Status Evaluasi Awal', '初始评估状态')}>
                <select
                  value={initialEvaluation}
                  onChange={(e) => setInitialEvaluation(e.target.value as EvaluationStatus)}
                  className="input-field"
                >
                  <option value="PENDING">{evalStatusLabel('PENDING')}</option>
                  <option value="HOLD">{evalStatusLabel('HOLD')}</option>
                  {permissions.canEvaluateInspection && (
                    <>
                      <option value="OK">{evalStatusLabel('OK')}</option>
                      <option value="NG">{evalStatusLabel('NG')}</option>
                    </>
                  )}
                </select>
                {!permissions.canEvaluateInspection && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    {tr(
                      'Keputusan final OK/NG disahkan oleh Quality Supervisor atau QM-GP Manager sesuai Matriks Otoritas.',
                      '根据权限矩阵，OK/NG 最终判定由质量主管或 QM-GP 经理核准。'
                    )}
                  </p>
                )}
              </Field>
              <Field label={tr('Catatan Evaluasi', '评估备注')}>
                <input
                  type="text"
                  value={evaluationNotes}
                  onChange={(e) => setEvaluationNotes(e.target.value)}
                  placeholder={tr('Keterangan keputusan inspeksi', '填写检验判定说明')}
                  className="input-field"
                />
              </Field>
            </div>
          </FormSection>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[44px] cursor-pointer"
            >
              {tr('Batal', '取消')}
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                [...defectRowsH, ...defectRowsM, ...defectRowsL].some((r) => r.photoProcessing)
              }
              className="px-6 py-2.5 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-sm font-semibold transition-colors disabled:opacity-50 min-h-[44px] cursor-pointer"
            >
              {submitting
                ? tr('Menyimpan...', '保存中...')
                : [...defectRowsH, ...defectRowsM, ...defectRowsL].some((r) => r.photoProcessing)
                ? tr('Memproses foto...', '正在处理照片...')
                : isOnline
                ? tr('Simpan Inspeksi Harian', '保存每日检验')
                : tr('Simpan ke Antrean Offline', '存入离线队列')}
            </button>
          </div>
        </form>
      )}

      {/* Daily Defects & Tiered Verification Registry (H=Supervisor, M/L=PJ/Wakil PJ) */}
      <DailyDefectRegistryPanel
        defects={dailyDefects}
        photos={mergedPhotos}
        loading={defectsLoading}
        onRefresh={async () => {
          await Promise.all([onRefresh(), loadDailyDefects()]);
        }}
        onPreviewPhoto={setPreviewPhoto}
        onOpenInputModal={() => {
          setFormError(null);
          setFormSuccess(null);
          setShowDefectModal(true);
        }}
        onNotice={(msg) => setFormSuccess(msg)}
        onError={(msg) => setFormError(msg)}
      />

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr(
              'Cari ID inspeksi, grup, nama/ID PJ & Wakil PJ, atau kategori...',
              '搜索检验编号、班组、负责人/副负责人姓名或工牌号、产品类别...'
            )}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[42px]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
          >
            <option value="ALL">{tr('Semua Kategori', '全部类别')}</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {productCategoryLabel(c)}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
          >
            <option value="ALL">{tr('Semua Status', '全部状态')}</option>
            <option value="OK">OK</option>
            <option value="NG">NG</option>
            <option value="HOLD">HOLD</option>
            <option value="PENDING">PENDING</option>
          </select>
        </div>
      </div>

      {/* Inspection Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{tr('ID Inspeksi', '检验编号')}</th>
                <th className="py-3 px-4">{tr('Tanggal', '日期')}</th>
                <th className="py-3 px-4">{tr('Grup & Kategori', '班组与类别')}</th>
                <th className="py-3 px-4">{tr('Penanggung Jawab & Wakil PJ', '负责人与副负责人')}</th>
                <th className="py-3 px-4 text-right">{tr('Total Harian', '当日合计')}</th>
                <th className="py-3 px-4">{tr('Capaian Target', '目标达成')}</th>
                <th className="py-3 px-4">{tr('Cacat (P / S / M)', '缺陷 (重/中/轻)')}</th>
                <th className="py-3 px-4">{tr('Penanggung Jawab Grup', '班组负责人')}</th>
                <th className="py-3 px-4">{tr('Status', '状态')}</th>
                <th className="py-3 px-4 text-right">{tr('Aksi', '操作')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    {tr(
                      'Tidak ada catatan inspeksi yang sesuai filter.',
                      '当前筛选条件下暂无检验记录。'
                    )}
                  </td>
                </tr>
              ) : (
                paged.map((ins) => (
                  <tr key={ins.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#102A43] whitespace-nowrap">
                      {ins.inspectionNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      <div>{(ins.inspectionDate || '').slice(0, 10)}</div>
                      {(() => {
                        const s = getShiftMeta(ins.shift || detectShiftFromDateTime(ins.inspectionDate));
                        return (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] font-sans font-semibold text-[#2563A6]">
                            {tr(s.labelId, s.labelZh)} ({s.hours})
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      <div>{productCategoryLabel(ins.category)}</div>
                      {ins.groupUnit && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-[#102A43]">
                          {groupUnitLabel(ins.groupUnit)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {ins.picData ? (
                        <div className="space-y-0.5">
                          <div>
                            <span className="font-semibold text-[#102A43]">
                              {tr('PJ:', '负责人：')}
                            </span>{' '}
                            {ins.picData.penanggungJawabName}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({ins.picData.penanggungJawabIdCard})
                            </span>
                          </div>
                          <div>
                            <span className="font-semibold text-[#2563A6]">
                              {tr('W.PJ:', '副责：')}
                            </span>{' '}
                            {ins.picData.wakilPenanggungJawabName}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({ins.picData.wakilPenanggungJawabIdCard})
                            </span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">
                          {ins.location && ins.location !== '-' ? locationLabel(ins.location) : '-'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {ins.dailyInspection ? (
                        <div>
                          <div className="font-mono font-semibold text-[#102A43] tabular-nums">
                            {ins.dailyInspection.totalHarian} {unitLabel(ins.unit)}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {tr('P', '入')}: {ins.dailyInspection.penerimaan} · {tr('E', '出')}: {ins.dailyInspection.bajaExport}
                          </div>
                        </div>
                      ) : (
                        <span className="font-mono tabular-nums">
                          {ins.quantity} {unitLabel(ins.unit)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {ins.targetEvaluation ? (
                        ins.targetEvaluation.targetMet ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                            {tr('Tercapai', '已达标')}
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                              ins.targetEvaluation.hasBelowHalfTarget
                                ? 'bg-red-700 text-white'
                                : 'bg-red-100 text-red-800 border border-red-200'
                            }`}
                            title={normalizeIndustrialTextSync(
                              ins.targetEvaluation.shortfallReason || '',
                              lang
                            )}
                          >
                            {ins.targetEvaluation.hasBelowHalfTarget
                              ? tr('< 50% Target', '< 目标 50%')
                              : tr('Belum Target', '未达标')}
                          </span>
                        )
                      ) : (
                        <span className="text-slate-400 text-[11px]">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                      {ins.defectSummary ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-red-700 font-semibold">
                            {tr('P', '重')}:{ins.defectSummary.tingkatParah}
                          </span>
                          <span className="text-slate-300">/</span>
                          <span className="text-amber-700 font-semibold">
                            {tr('S', '中')}:{ins.defectSummary.tingkatSedang}
                          </span>
                          <span className="text-slate-300">/</span>
                          <span className="text-[#2563A6] font-semibold">
                            {tr('M', '轻')}:{ins.defectSummary.tingkatMenengah}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {ins.groupUnit ? (
                        <div className="space-y-0.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-[#102A43]/10 text-[#102A43] font-bold text-[11px]">
                            {groupUnitLabel(ins.groupUnit)}
                          </span>
                          {ins.picData?.penanggungJawabName && (
                            <div className="text-[11px] font-medium text-slate-700">
                              {tr('PJ:', '负责人：')} {ins.picData.penanggungJawabName}
                            </div>
                          )}
                        </div>
                      ) : ins.picData?.penanggungJawabName ? (
                        <span className="font-medium text-slate-700">
                          {ins.picData.penanggungJawabName}
                        </span>
                      ) : ins.inspectorName && /^GRUP\s+[ABC]/i.test(ins.inspectorName.trim()) ? (
                        <span className="font-semibold text-[#102A43]">
                          {ins.inspectorName}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <EvaluationBadge status={ins.evaluationStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInspection(ins);
                            setEvalModalStatus(ins.evaluationStatus);
                            setEvalModalNotes(ins.evaluationNotes || '');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#102A43] hover:bg-slate-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{tr('Detail', '详情')}</span>
                        </button>
                        {(ins.evaluationStatus === 'NG' || ins.evaluationStatus === 'HOLD') &&
                          permissions.canCreateNcr && (
                            <button
                              type="button"
                              onClick={() => onCreateNcrFromInspection(ins)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <AlertOctagon className="w-3.5 h-3.5" />
                              <span>{tr('Buat NCR', '转违规单')}</span>
                            </button>
                          )}
                        {permissions.canDeleteRecords && ins.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ins)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            title={tr('Hapus Data (Khusus Administrator)', '删除数据（仅管理员）')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{tr('Hapus', '删除')}</span>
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

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>
            {tr(
              `Menampilkan ${paged.length} dari ${filtered.length} catatan`,
              `显示第 ${paged.length} 条，共 ${filtered.length} 条记录`
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Inspection Detail & Evaluation Modal */}
      {selectedInspection && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="font-mono text-xs text-[#2563A6] font-semibold">
                  {selectedInspection.inspectionNumber} · {productCategoryLabel(selectedInspection.category)}
                </div>
                <h3 className="font-display font-bold text-lg text-[#102A43] mt-0.5">
                  {tr('Total Inspeksi Harian', '每日检验总量')} · {productCategoryLabel(selectedInspection.category)}
                  {selectedInspection.groupUnit ? ` (${groupUnitLabel(selectedInspection.groupUnit)})` : ''}
                </h3>
                <div className="text-xs text-slate-500 mt-1">
                  {tr('Tanggal', '日期')}: {(selectedInspection.inspectionDate || '').slice(0, 10)}
                  {(() => {
                    const s = getShiftMeta(
                      selectedInspection.shift || detectShiftFromDateTime(selectedInspection.inspectionDate)
                    );
                    return ` · ${tr(s.labelId, s.labelZh)} (${s.hours})`;
                  })()}
                  {selectedInspection.groupUnit ? ` · ${tr('Grup', '班组')}: ${groupUnitLabel(selectedInspection.groupUnit)}` : ''}
                  {selectedInspection.location && selectedInspection.location !== '-'
                    ? ` · ${tr('Arsip Lokasi', '历史区域')}: ${locationLabel(selectedInspection.location)}`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInspection(null)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedInspection.picData && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-3.5 rounded-lg bg-sky-50/60 border border-sky-200">
                <div>
                  <span className="text-slate-500 block">{tr('Penanggung Jawab (PJ)', '负责人 (PJ)')}</span>
                  <span className="font-bold text-[#102A43]">
                    {selectedInspection.picData.penanggungJawabName}
                  </span>{' '}
                  <span className="font-mono text-[#2563A6]">
                    ({tr('ID Card', '工牌号')}: {selectedInspection.picData.penanggungJawabIdCard})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{tr('Wakil Penanggung Jawab', '副负责人')}</span>
                  <span className="font-bold text-[#102A43]">
                    {selectedInspection.picData.wakilPenanggungJawabName}
                  </span>{' '}
                  <span className="font-mono text-[#2563A6]">
                    ({tr('ID Card', '工牌号')}: {selectedInspection.picData.wakilPenanggungJawabIdCard})
                  </span>
                </div>
              </div>
            )}

            {selectedInspection.targetEvaluation && (
              <div
                className={`p-3.5 rounded-lg border text-xs space-y-1.5 ${
                  selectedInspection.targetEvaluation.targetMet
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="font-bold">
                  {tr('Status Target Harian', '每日目标状态')}:{' '}
                  {selectedInspection.targetEvaluation.targetMet
                    ? tr('Tercapai', '已达标')
                    : selectedInspection.targetEvaluation.hasBelowHalfTarget
                    ? tr('Tidak Mencapai Setengah Target (< 50%)', '未达一半目标 (< 50%)')
                    : tr('Tidak Mencapai Target', '未达标')}
                </div>
                {selectedInspection.targetEvaluation.missedTargets &&
                  selectedInspection.targetEvaluation.missedTargets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-0.5">
                      {selectedInspection.targetEvaluation.missedTargets.map((t, i) => (
                        <li key={i}>
                          <AutoText text={t} />
                        </li>
                      ))}
                    </ul>
                  )}
                {selectedInspection.targetEvaluation.shortfallReason && (
                  <div>
                    <strong>{tr('Alasan Tidak Mencapai Target', '未达标原因')}:</strong>{' '}
                    <AutoText text={selectedInspection.targetEvaluation.shortfallReason} />
                  </div>
                )}
              </div>
            )}

            {/* Daily Inspection & Defect Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-semibold text-[#102A43]">{tr('Total Inspeksi Harian', '每日检验总量')}</div>
                {selectedInspection.dailyInspection ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{tr('1. Penerimaan:', '1. 入库检验：')}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {selectedInspection.dailyInspection.penerimaan} {unitLabel(selectedInspection.unit)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{tr('2. Baja Export:', '2. 出口钢材：')}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {selectedInspection.dailyInspection.bajaExport} {unitLabel(selectedInspection.unit)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-200">
                      <span className="font-semibold text-[#102A43]">{tr('Total Harian:', '当日合计：')}</span>
                      <span className="font-mono font-bold text-[#2563A6] tabular-nums">
                        {selectedInspection.dailyInspection.totalHarian} {unitLabel(selectedInspection.unit)}
                      </span>
                    </div>
                    {selectedInspection.dailyInspection.notes && (
                      <div className="text-slate-600 pt-1">
                        {tr('Catatan', '备注')}: <AutoText text={selectedInspection.dailyInspection.notes} />
                      </div>
                    )}
                  </>
                ) : (
                  <div>
                    {tr('Kuantitas', '数量')}:{' '}
                    <span className="font-mono font-semibold">
                      {selectedInspection.quantity} {unitLabel(selectedInspection.unit)}
                    </span>
                  </div>
                )}
                <div className="text-slate-500 pt-1">
                  {tr('Revisi Spec', '规格版本')}: {selectedInspection.specRevision || '-'} ·{' '}
                  {tr('Penanggung Jawab Grup', '班组负责人')}:{' '}
                  {getInspectionGroupPicLabel(selectedInspection)}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-semibold text-[#102A43]">{tr('Rincian Cacat Produk', '产品缺陷明细')}</div>
                {selectedInspection.defectSummary ? (
                  <>
                    <div>
                      <span className="font-semibold text-red-700">{tr('1. Tingkat Parah:', '1. 严重缺陷：')}</span>{' '}
                      <span className="font-mono font-bold tabular-nums">{selectedInspection.defectSummary.tingkatParah}</span>
                      {selectedInspection.defectSummary.keteranganParah && (
                        <span className="text-slate-600"> ({selectedInspection.defectSummary.keteranganParah})</span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-amber-700">{tr('2. Tingkat Sedang:', '2. 中度缺陷：')}</span>{' '}
                      <span className="font-mono font-bold tabular-nums">{selectedInspection.defectSummary.tingkatSedang}</span>
                      {selectedInspection.defectSummary.keteranganSedang && (
                        <span className="text-slate-600"> ({selectedInspection.defectSummary.keteranganSedang})</span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-[#2563A6]">{tr('3. Tingkat Menengah:', '3. 一般缺陷：')}</span>{' '}
                      <span className="font-mono font-bold tabular-nums">{selectedInspection.defectSummary.tingkatMenengah}</span>
                      {selectedInspection.defectSummary.keteranganMenengah && (
                        <span className="text-slate-600"> ({selectedInspection.defectSummary.keteranganMenengah})</span>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-slate-500">
                    {tr(
                      'Data ringkasan cacat tidak tercatat (catatan lama).',
                      '未记录缺陷汇总数据（历史记录）。'
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Structured Defect Items (H / M / L) */}
            {selectedInspection.defectSummary?.items &&
              selectedInspection.defectSummary.items.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#102A43]">
                    {tr('Rincian Formulir Cacat per Item', '逐条缺陷明细')} (
                    {selectedInspection.defectSummary.items.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {selectedInspection.defectSummary.items.map((item, idx) => {
                      const st = getDefectLevelStyle(item.level);
                      const photo = item.photoId
                        ? mergedPhotos.find((p) => p.id === item.photoId)
                        : undefined;
                      return (
                        <div
                          key={item.id || idx}
                          className={`p-3 rounded-lg border ${st.border} ${st.bg} space-y-1.5`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${st.badge}`}>
                              {tr(st.shortId, st.shortZh)}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {item.date}
                            </span>
                          </div>
                          <div className="font-semibold text-[#102A43]">
                            {defectKindLabel(item.defectKind, tr)}
                          </div>
                          <div className="text-slate-700">
                            <AutoText text={item.description} />
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {tr('Lokasi', '地点')}: {locationLabel(item.location)} ·{' '}
                            {tr('Inspektor', '检验员')}: {item.inspectorName} ·{' '}
                            {tr('Kode Baja', '钢材编号')}:{' '}
                            <span className="font-mono font-semibold text-[#102A43]">
                              {item.steelCode || '-'}
                            </span>
                          </div>
                          {photo && (
                            <button
                              type="button"
                              onClick={() => setPreviewPhoto(photo)}
                              className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{tr('Lihat Foto Cacat', '查看缺陷照片')}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* Photos for Cacat Tingkat Parah (H) */}
            {severeModalPhotos.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-red-800 mb-2">
                  {tr('Foto Cacat Tingkat Parah (H)', '严重缺陷照片 (H)')} ({severeModalPhotos.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {severeModalPhotos.map((p) => (
                    <div
                      key={p.id}
                      className="border border-red-200 rounded-lg overflow-hidden bg-white flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(p)}
                        className="block w-full h-24 overflow-hidden cursor-pointer group relative"
                      >
                        <img
                          src={p.storageUrl}
                          alt={p.fileName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                      <div className="flex items-center justify-between px-2 py-1.5 bg-red-50/70 border-t border-red-100 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(p)}
                          className="inline-flex items-center gap-1 font-medium text-red-800 hover:underline cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{tr('Lihat', '查看')}</span>
                        </button>
                        <a
                          href={p.storageUrl}
                          download={p.fileName || 'foto-cacat-parah.jpg'}
                          className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>{tr('Unduh', '下载')}</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Photos for Cacat Tingkat Sedang (M) */}
            {moderateModalPhotos.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-amber-800 mb-2">
                  {tr('Foto Cacat Tingkat Sedang (M)', '中度缺陷照片 (M)')} ({moderateModalPhotos.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {moderateModalPhotos.map((p) => (
                    <div
                      key={p.id}
                      className="border border-amber-200 rounded-lg overflow-hidden bg-white flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(p)}
                        className="block w-full h-24 overflow-hidden cursor-pointer group relative"
                      >
                        <img
                          src={p.storageUrl}
                          alt={p.fileName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                      <div className="flex items-center justify-between px-2 py-1.5 bg-amber-50/70 border-t border-amber-100 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(p)}
                          className="inline-flex items-center gap-1 font-medium text-amber-900 hover:underline cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{tr('Lihat', '查看')}</span>
                        </button>
                        <a
                          href={p.storageUrl}
                          download={p.fileName || 'foto-cacat-sedang.jpg'}
                          className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>{tr('Unduh', '下载')}</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Photos for Cacat Tingkat Menengah / Ringan (L) */}
            {mediumModalPhotos.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#102A43] mb-2">
                  {tr('Foto Cacat Tingkat Menengah / Ringan (L)', '一般/轻微缺陷照片 (L)')} ({mediumModalPhotos.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {mediumModalPhotos.map((p) => (
                    <div
                      key={p.id}
                      className="border border-sky-200 rounded-lg overflow-hidden bg-white flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(p)}
                        className="block w-full h-24 overflow-hidden cursor-pointer group relative"
                      >
                        <img
                          src={p.storageUrl}
                          alt={p.fileName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                      <div className="flex items-center justify-between px-2 py-1.5 bg-sky-50/70 border-t border-sky-100 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(p)}
                          className="inline-flex items-center gap-1 font-medium text-[#102A43] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{tr('Lihat', '查看')}</span>
                        </button>
                        <a
                          href={p.storageUrl}
                          download={p.fileName || 'foto-cacat-menengah.jpg'}
                          className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>{tr('Unduh', '下载')}</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Legacy / Other Photos */}
            {otherModalPhotos.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#102A43] mb-2">
                  {tr('Dokumentasi Foto', '照片记录')} ({otherModalPhotos.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {otherModalPhotos.map((p) => (
                    <div
                      key={p.id}
                      className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(p)}
                        className="block w-full h-24 overflow-hidden cursor-pointer group relative"
                      >
                        <img
                          src={p.storageUrl}
                          alt={p.fileName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                      <div className="flex items-center justify-between px-2 py-1.5 bg-slate-50 border-t border-slate-100 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(p)}
                          className="inline-flex items-center gap-1 font-medium text-[#102A43] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{tr('Lihat', '查看')}</span>
                        </button>
                        <a
                          href={p.storageUrl}
                          download={p.fileName || 'dokumentasi-foto.jpg'}
                          className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>{tr('Unduh', '下载')}</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Legacy Data (Shown only if present on older records) */}
            {(selectedInspection.visualInspection || selectedInspection.weightInspection) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {selectedInspection.visualInspection && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="font-semibold text-[#102A43]">{tr('Inspeksi Visual (Arsip)', '外观检验（历史）')}</div>
                    <div>{tr('Permukaan', '表面状态')}: {selectedInspection.visualInspection.surfaceCondition || '-'}</div>
                    <div>{tr('Hasil Visual', '外观结果')}: {selectedInspection.visualInspection.visualResult || '-'}</div>
                  </div>
                )}
                {selectedInspection.weightInspection && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="font-semibold text-[#102A43]">{tr('Inspeksi Berat (Arsip)', '重量检验（历史）')}</div>
                    <div>
                      {tr('Berat Aktual', '实测重量')}: {selectedInspection.weightInspection.actualWeight} {selectedInspection.weightInspection.unit}
                    </div>
                    <div>{tr('Evaluasi Berat', '重量判定')}: {selectedInspection.weightInspection.evaluation}</div>
                  </div>
                )}
              </div>
            )}

            {/* Official Evaluation Action (Supervisor / Manager / Admin Only) */}
            {permissions.canEvaluateInspection ? (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-[#102A43]">
                  {tr(
                    'Pengesahan Evaluasi Mutu Produk (Otoritas Supervisor / Manager)',
                    '产品质量评估核准（主管/经理权限）'
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={evalModalStatus}
                    onChange={(e) => setEvalModalStatus(e.target.value as EvaluationStatus)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="OK">{evalStatusLabel('OK')}</option>
                    <option value="NG">{evalStatusLabel('NG')}</option>
                    <option value="HOLD">{evalStatusLabel('HOLD')}</option>
                    <option value="PENDING">{evalStatusLabel('PENDING')}</option>
                  </select>
                  <input
                    type="text"
                    value={evalModalNotes}
                    onChange={(e) => setEvalModalNotes(e.target.value)}
                    placeholder={tr('Catatan pengesahan...', '填写核准意见...')}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleEvaluate}
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1b3c5c] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting
                      ? tr('Menyimpan...', '保存中...')
                      : tr('Sahkan Status Evaluasi', '确认评估状态')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                {tr('Status Saat Ini', '当前状态')}:{' '}
                <strong>{evalStatusLabel(selectedInspection.evaluationStatus)}</strong>
                {selectedInspection.evaluatedByName && (
                  <span>
                    {' '}
                    · {tr('Disahkan oleh', '核准人：')}{' '}
                    {selectedInspection.evaluatedBy === selectedInspection.createdBy &&
                    (selectedInspection.groupUnit || selectedInspection.picData?.penanggungJawabName)
                      ? getInspectionGroupPicLabel(selectedInspection)
                      : selectedInspection.evaluatedByName}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={tr('Hapus Catatan Inspeksi', '删除检验记录')}
        itemLabel={
          deleteTarget
            ? `${deleteTarget.inspectionNumber} · ${productCategoryLabel(deleteTarget.category)}${
                deleteTarget.groupUnit
                  ? ` (${groupUnitLabel(deleteTarget.groupUnit)})`
                  : deleteTarget.location && deleteTarget.location !== '-'
                    ? ` (${locationLabel(deleteTarget.location)})`
                    : ''
              }`
            : ''
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {previewPhoto && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-3xl w-full overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#102A43] truncate">
                  {previewPhoto.fileName || tr('Pratinjau Foto Dokumentasi', '照片记录预览')}
                </div>
                <div className="text-[11px] text-slate-500">
                  <AutoText text={previewPhoto.caption} fallback={tr('Dokumentasi', '记录照片')} /> · {previewPhoto.uploadedByName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewPhoto.storageUrl}
                  download={previewPhoto.fileName || 'foto-inspeksi.jpg'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563A6] text-white text-xs font-semibold hover:bg-[#1e528c]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{tr('Unduh Foto', '下载照片')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={tr('Tutup', '关闭')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="bg-slate-950 flex items-center justify-center p-4 max-h-[75vh] overflow-auto">
              <img
                src={previewPhoto.storageUrl}
                alt={previewPhoto.fileName}
                className="max-w-full max-h-[68vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
      <DailyDefectInputModal
        open={showDefectModal}
        isOnline={isOnline}
        onClose={() => setShowDefectModal(false)}
        onSaved={async (msg) => {
          setFormSuccess(msg);
          await Promise.all([onRefresh(), loadDailyDefects()]);
        }}
      />
    </div>
  );
}

export function EvaluationBadge({ status }: { status: EvaluationStatus }) {
  if (status === 'OK') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
        <CheckCircle className="w-3.5 h-3.5" />
        <span>OK</span>
      </span>
    );
  }
  if (status === 'NG') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
        <XCircle className="w-3.5 h-3.5" />
        <span>NG</span>
      </span>
    );
  }
  if (status === 'HOLD') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
        <PauseCircle className="w-3.5 h-3.5" />
        <span>HOLD</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
      <Clock className="w-3.5 h-3.5" />
      <span>PENDING</span>
    </span>
  );
}

function FormSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 pt-2 border-t border-slate-100 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display font-bold text-sm text-[#102A43]">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>
      <div className="[&>.input-field]:w-full [&>.input-field]:px-3 [&>.input-field]:py-2 [&>.input-field]:text-sm [&>.input-field]:border [&>.input-field]:border-slate-300 [&>.input-field]:rounded-lg [&>.input-field]:bg-white [&>.input-field]:focus:outline-none [&>.input-field]:focus:border-[#2563A6] [&>.input-field]:min-h-[42px]">
        {children}
      </div>
    </label>
  );
}
