import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Camera,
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
import {
  createInspection,
  deleteCollectionRecord,
  evaluateInspection,
  uploadEvidencePhoto,
} from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { InspectionTargetDashboard } from './InspectionTargetDashboard';
import { createClientLocalId, enqueueOfflineItem } from '../lib/offlineSync';
import {
  ORG_OPERATIONAL_GROUPS,
  PENERIMAAN_STOCKPILE_TARGET_PCT,
  PRODUCT_CATEGORIES,
  formatCodeNumber,
  generateDocId,
  getInspectionGroupPicLabel,
  resolveDailyTargets,
  sanitizeText,
  type EvaluationStatus,
  type InspectionGroupUnit,
  type InspectionPhoto,
  type InspectionPicData,
  type InspectionRecord,
  type OrgMember,
  type ProductCategory,
  type StockpileTarget,
  type TargetEvaluationData,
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

interface PendingDefectPhoto {
  file: File;
  preview: string;
}

const STATUS_LABELS: Record<EvaluationStatus, string> = {
  OK: 'OK – Sesuai spesifikasi',
  NG: 'NG – Tidak sesuai spesifikasi',
  HOLD: 'HOLD – Menunggu pemeriksaan lanjutan',
  PENDING: 'PENDING – Belum dievaluasi',
};

const PAGE_SIZE = 10;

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
  const [inspectionDate, setInspectionDate] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [category, setCategory] = useState<ProductCategory>('BAJA LEBAR');
  const [groupUnit, setGroupUnit] = useState<InspectionGroupUnit>('GRUP A');
  const [unit, setUnit] = useState('Lembar');
  const [penanggungJawabName, setPenanggungJawabName] = useState('');
  const [penanggungJawabIdCard, setPenanggungJawabIdCard] = useState('');
  const [wakilPenanggungJawabName, setWakilPenanggungJawabName] = useState('');
  const [wakilPenanggungJawabIdCard, setWakilPenanggungJawabIdCard] = useState('');
  const [penerimaan, setPenerimaan] = useState('0');
  const [bajaExport, setBajaExport] = useState('0');
  const [evaluateExportTarget, setEvaluateExportTarget] = useState(false);
  const [shortfallReason, setShortfallReason] = useState('');
  const [dailyNotes, setDailyNotes] = useState('');

  // B. Bagian Cacat (1. Cacat Tingkat Parah + Foto, 2. Cacat Tingkat Sedang, 3. Cacat Tingkat Menengah + Foto)
  const [tingkatParah, setTingkatParah] = useState('0');
  const [keteranganParah, setKeteranganParah] = useState('');
  const [severeDefectFiles, setSevereDefectFiles] = useState<PendingDefectPhoto[]>([]);

  const [tingkatSedang, setTingkatSedang] = useState('0');
  const [keteranganSedang, setKeteranganSedang] = useState('');

  const [tingkatMenengah, setTingkatMenengah] = useState('0');
  const [keteranganMenengah, setKeteranganMenengah] = useState('');
  const [mediumDefectFiles, setMediumDefectFiles] = useState<PendingDefectPhoto[]>([]);

  const severeFilesRef = useRef<PendingDefectPhoto[]>([]);
  const mediumFilesRef = useRef<PendingDefectPhoto[]>([]);
  severeFilesRef.current = severeDefectFiles;
  mediumFilesRef.current = mediumDefectFiles;

  useEffect(() => {
    return () => {
      severeFilesRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
      mediumFilesRef.current.forEach((f) => URL.revokeObjectURL(f.preview));
    };
  }, []);

  // C. Evaluasi Status
  const [initialEvaluation, setInitialEvaluation] = useState<EvaluationStatus>('PENDING');
  const [evaluationNotes, setEvaluationNotes] = useState('');

  const totalHarian = useMemo(() => {
    const p = Math.max(0, Number(penerimaan) || 0);
    const e = Math.max(0, Number(bajaExport) || 0);
    return p + e;
  }, [penerimaan, bajaExport]);

  const liveTargetEval = useMemo(() => {
    const dateKey = (inspectionDate || '').slice(0, 10);
    const stockpile = stockpileTargets.find((s) => s.date === dateKey) || null;
    const resolvedTargets = resolveDailyTargets(stockpile);
    const pInput = Math.max(0, Number(penerimaan) || 0);
    const eInput = Math.max(0, Number(bajaExport) || 0);

    let prevPenerimaan = 0;
    let prevExport = 0;
    let prevBalok = 0;
    let prevBulat = 0;

    inspections.forEach((ins) => {
      if ((ins.inspectionDate || '').slice(0, 10) !== dateKey) return;
      if (ins.groupUnit !== groupUnit) return;
      prevPenerimaan += ins.dailyInspection?.penerimaan ?? 0;
      prevExport += ins.dailyInspection?.bajaExport ?? 0;
      if (ins.category === 'BAJA BALOK') {
        prevBalok += ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0;
      }
      if (ins.category === 'BAJA BULAT') {
        prevBulat += ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0;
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
    if (stockpile && stockpile.totalIncomingBars > 0 && stockpile.targetPenerimaanBars > 0) {
      penerimaanSharePct = Math.round((accPenerimaan / stockpile.totalIncomingBars) * 1000) / 10;
      penerimaanTargetPct = Math.round((accPenerimaan / stockpile.targetPenerimaanBars) * 1000) / 10;
      if (accPenerimaan < stockpile.targetPenerimaanBars) {
        missedTargets.push(
          `Penerimaan ${groupUnit}: ${accPenerimaan} / ${stockpile.targetPenerimaanBars} btg (${penerimaanTargetPct}% dari target ${PENERIMAAN_STOCKPILE_TARGET_PCT}% stockpile)`
        );
        if (penerimaanTargetPct < 50) {
          belowHalfTargets.push(`Penerimaan (${penerimaanTargetPct}%)`);
        }
      }
    }

    const expGroupTarget = resolvedTargets.bajaExportPerGroup;
    let bajaExportPct: number | undefined;
    const shouldCheckExport = (eInput > 0 || evaluateExportTarget) && expGroupTarget > 0;
    if (shouldCheckExport) {
      bajaExportPct = Math.round((accExport / expGroupTarget) * 1000) / 10;
      if (accExport < expGroupTarget) {
        missedTargets.push(
          `Baja Export ${groupUnit}: ${accExport} / ${expGroupTarget} btg (${bajaExportPct}% dari jatah grup)`
        );
        if (bajaExportPct < 50) {
          belowHalfTargets.push(`Baja Export (${bajaExportPct}%)`);
        }
      }
    }

    const blkGroupTarget = resolvedTargets.bajaBalokPerGroup;
    let bajaBalokPct: number | undefined;
    if (category === 'BAJA BALOK' && blkGroupTarget > 0) {
      bajaBalokPct = Math.round((accBalok / blkGroupTarget) * 1000) / 10;
      if (accBalok < blkGroupTarget) {
        missedTargets.push(
          `Baja Balok ${groupUnit}: ${accBalok} / ${blkGroupTarget} btg (${bajaBalokPct}% dari jatah grup)`
        );
        if (bajaBalokPct < 50) {
          belowHalfTargets.push(`Baja Balok (${bajaBalokPct}%)`);
        }
      }
    }

    const bltGroupTarget = resolvedTargets.bajaBulatPerGroup;
    let bajaBulatPct: number | undefined;
    if (category === 'BAJA BULAT' && bltGroupTarget > 0) {
      bajaBulatPct = Math.round((accBulat / bltGroupTarget) * 1000) / 10;
      if (accBulat < bltGroupTarget) {
        missedTargets.push(
          `Baja Bulat ${groupUnit}: ${accBulat} / ${bltGroupTarget} btg (${bajaBulatPct}% dari jatah grup)`
        );
        if (bajaBulatPct < 50) {
          belowHalfTargets.push(`Baja Bulat (${bajaBulatPct}%)`);
        }
      }
    }

    return {
      stockpile,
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
    stockpileTargets,
    inspections,
    groupUnit,
    category,
    penerimaan,
    bajaExport,
    totalHarian,
    evaluateExportTarget,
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

  const handleSeverePhotoFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const newItems = files.slice(0, 6 - severeDefectFiles.length).map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setSevereDefectFiles((prev) => [...prev, ...newItems]);
    e.target.value = '';
  };

  const handleMediumPhotoFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const newItems = files.slice(0, 6 - mediumDefectFiles.length).map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setMediumDefectFiles((prev) => [...prev, ...newItems]);
    e.target.value = '';
  };

  const resetForm = () => {
    severeDefectFiles.forEach((f) => URL.revokeObjectURL(f.preview));
    mediumDefectFiles.forEach((f) => URL.revokeObjectURL(f.preview));
    setInspectionDate(new Date().toISOString().slice(0, 16));
    setPenanggungJawabName('');
    setPenanggungJawabIdCard('');
    setWakilPenanggungJawabName('');
    setWakilPenanggungJawabIdCard('');
    setPenerimaan('0');
    setBajaExport('0');
    setEvaluateExportTarget(false);
    setShortfallReason('');
    setDailyNotes('');
    setTingkatParah('0');
    setKeteranganParah('');
    setSevereDefectFiles([]);
    setTingkatSedang('0');
    setKeteranganSedang('');
    setTingkatMenengah('0');
    setKeteranganMenengah('');
    setMediumDefectFiles([]);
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
        'Pengisian inspeksi harian wajib dilakukan oleh Penanggung Jawab dan Wakil Penanggung Jawab beserta Nomor ID Card masing-masing (minimal 2 karakter).'
      );
      return;
    }

    if (!liveTargetEval.targetMet && sanitizeText(shortfallReason, 1000).length < 3) {
      setFormError(
        'Target harian belum tercapai. Anda wajib mengisi "Alasan Tidak Mencapai Target" minimal 3 karakter.'
      );
      return;
    }

    const generatedInspectionNumber = formatCodeNumber('INS');

    const penerimaanVal = Math.max(0, Number(penerimaan) || 0);
    const bajaExportVal = Math.max(0, Number(bajaExport) || 0);
    const totalHarianVal = penerimaanVal + bajaExportVal;

    const parahVal = Math.max(0, Number(tingkatParah) || 0);
    const sedangVal = Math.max(0, Number(tingkatSedang) || 0);
    const menengahVal = Math.max(0, Number(tingkatMenengah) || 0);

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
      ...(liveTargetEval.stockpile && liveTargetEval.stockpile.totalIncomingBars > 0
        ? {
            stockpileTotalBars: liveTargetEval.stockpile.totalIncomingBars,
            penerimaanTargetBars: liveTargetEval.stockpile.targetPenerimaanBars,
          }
        : {}),
      bajaExportTargetGroup: liveTargetEval.resolvedTargets.bajaExportPerGroup,
      bajaBalokTargetGroup: liveTargetEval.resolvedTargets.bajaBalokPerGroup,
      bajaBulatTargetGroup: liveTargetEval.resolvedTargets.bajaBulatPerGroup,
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
      const menengahPhotoIds: string[] = [];

      if (isOnline) {
        for (const item of severeDefectFiles) {
          const uploaded = await uploadEvidencePhoto({
            file: item.file,
            entityType: 'INSPECTION',
            entityId: entityTempId,
            caption: `[Cacat Tingkat Parah] ${generatedInspectionNumber}${keteranganParah.trim() ? ` - ${keteranganParah.trim()}` : ''}`,
            userId: profile.uid,
            userName: profile.displayName,
          });
          if (uploaded.id) parahPhotoIds.push(uploaded.id);
        }

        for (const item of mediumDefectFiles) {
          const uploaded = await uploadEvidencePhoto({
            file: item.file,
            entityType: 'INSPECTION',
            entityId: entityTempId,
            caption: `[Cacat Tingkat Menengah] ${generatedInspectionNumber}${keteranganMenengah.trim() ? ` - ${keteranganMenengah.trim()}` : ''}`,
            userId: profile.uid,
            userName: profile.displayName,
          });
          if (uploaded.id) menengahPhotoIds.push(uploaded.id);
        }
      }

      const uploadedPhotoIds = [...parahPhotoIds, ...menengahPhotoIds];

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
          tingkatMenengah: menengahVal,
          keteranganMenengah: sanitizeText(keteranganMenengah, 400),
          menengahPhotoIds,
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
          `Koneksi terputus. Total Inspeksi Harian ${payload.inspectionNumber} disimpan sementara di perangkat dan akan disinkronkan otomatis saat online.`
        );
        resetForm();
        setShowForm(false);
        return;
      }

      await createInspection(payload, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });

      setFormSuccess(`Total Inspeksi Harian ${payload.inspectionNumber} (${category}) berhasil disimpan.`);
      resetForm();
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan catatan inspeksi.');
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
      setFormSuccess(`Status inspeksi ${selectedInspection.inspectionNumber} diperbarui menjadi ${evalModalStatus}.`);
      setSelectedInspection(null);
      setEvalModalNotes('');
      await onRefresh();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal mengesahkan status evaluasi inspeksi.');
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
      setFormSuccess(`Catatan inspeksi ${deleteTarget.inspectionNumber} berhasil dihapus.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menghapus catatan inspeksi.');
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
        (p.caption || '').startsWith('[Cacat Tingkat Parah]')
    );
  }, [selectedInspection, selectedPhotos]);

  const mediumModalPhotos = useMemo(() => {
    if (!selectedInspection) return [];
    const menengahIds = new Set(selectedInspection.defectSummary?.menengahPhotoIds || []);
    return selectedPhotos.filter(
      (p) =>
        (p.id && menengahIds.has(p.id)) ||
        (p.caption || '').startsWith('[Cacat Tingkat Menengah]')
    );
  }, [selectedInspection, selectedPhotos]);

  const otherModalPhotos = useMemo(() => {
    const used = new Set([
      ...severeModalPhotos.map((p) => p.id),
      ...mediumModalPhotos.map((p) => p.id),
    ]);
    return selectedPhotos.filter((p) => !used.has(p.id));
  }, [selectedPhotos, severeModalPhotos, mediumModalPhotos]);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            Total Inspeksi Harian Produksi Baja
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pencatatan Total Inspeksi Harian (Penerimaan &amp; Baja Export) serta Data Cacat untuk Baja Lebar, Baja Balok, dan Baja Bulat
          </p>
        </div>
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
            <span>{showForm ? 'Tutup Formulir' : 'Buat Inspeksi Harian'}</span>
          </button>
        )}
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
              <span>Anda sedang offline. Data inspeksi akan disimpan di perangkat hingga koneksi kembali (foto baru memerlukan koneksi online).</span>
            </div>
          )}

          {/* Category & Group Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Pilih Kategori Produk Baja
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
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Pilih Grup Pelaksana *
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
                    {grp}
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
                  Wajib Diisi: Penanggung Jawab &amp; Wakil Penanggung Jawab ({category} · {groupUnit})
                </h4>
              </div>
              <span className="text-[11px] font-medium text-[#2563A6]">
                Berlaku untuk Baja Lebar, Baja Balok &amp; Baja Bulat
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Penanggung Jawab */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#102A43]">
                    1. Penanggung Jawab (PJ) *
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
                      <option value="">Pilih dari {groupUnit}...</option>
                      {groupPjOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.idCardNumber})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Nama Penanggung Jawab *">
                    <input
                      type="text"
                      value={penanggungJawabName}
                      onChange={(e) => setPenanggungJawabName(e.target.value)}
                      placeholder="Nama lengkap PJ"
                      className="input-field"
                      required
                    />
                  </Field>
                  <Field label="Nomor ID Card PJ *">
                    <input
                      type="text"
                      value={penanggungJawabIdCard}
                      onChange={(e) => setPenanggungJawabIdCard(e.target.value)}
                      placeholder="Contoh: IMIP-12345"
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
                    2. Wakil Penanggung Jawab *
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
                      <option value="">Pilih dari {groupUnit}...</option>
                      {groupWakilPjOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.idCardNumber})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Nama Wakil Penanggung Jawab *">
                    <input
                      type="text"
                      value={wakilPenanggungJawabName}
                      onChange={(e) => setWakilPenanggungJawabName(e.target.value)}
                      placeholder="Nama lengkap Wakil PJ"
                      className="input-field"
                      required
                    />
                  </Field>
                  <Field label="Nomor ID Card Wakil PJ *">
                    <input
                      type="text"
                      value={wakilPenanggungJawabIdCard}
                      onChange={(e) => setWakilPenanggungJawabIdCard(e.target.value)}
                      placeholder="Contoh: IMIP-12346"
                      className="input-field font-mono"
                      required
                    />
                  </Field>
                </div>
              </div>
            </div>
          </div>

          {/* A. Total Inspeksi Harian */}
          <FormSection title={`A. Total Inspeksi Harian (${category} · ${groupUnit})`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field label="Tanggal & Waktu Inspeksi">
                <input
                  type="datetime-local"
                  value={inspectionDate}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  className="input-field font-mono"
                  required
                />
              </Field>
              <Field label="Satuan">
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Lembar / Batang / Ton"
                  className="input-field"
                />
              </Field>
              <Field label="Total Inspeksi Harian">
                <input
                  type="text"
                  value={`${totalHarian} ${unit}`}
                  readOnly
                  className="input-field font-mono font-bold bg-sky-50 border-sky-200 text-[#102A43] tabular-nums"
                />
              </Field>
              <Field label="1. Penerimaan (Target 45% Stockpile) *">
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
                label={`2. Baja Export (Jatah ${groupUnit}: ${liveTargetEval.resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')} btg/grup) *`}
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
                  Hitung evaluasi target Baja Export {groupUnit} ({liveTargetEval.resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')} btg/grup dari total {liveTargetEval.resolvedTargets.bajaExportTotal.toLocaleString('id-ID')} btg ÷ 3 grup)
                </span>
              </label>
            </div>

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
                        Evaluasi Target {groupUnit} ({inspectionDate.slice(0, 10)}): Tercapai
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-red-700" />
                      <span className="text-red-900">
                        Peringatan: {groupUnit} Belum Mencapai Target Harian
                        {liveTargetEval.hasBelowHalfTarget ? ' (Ada Kategori < 50% Setengah Target!)' : ''}
                      </span>
                    </>
                  )}
                </div>
                {(!liveTargetEval.stockpile || liveTargetEval.stockpile.totalIncomingBars <= 0) && (
                  <span className="text-[11px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded font-medium">
                    Data stockpile tanggal {inspectionDate.slice(0, 10)} belum diinput Admin
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Penerimaan {groupUnit} (45% Stockpile)</div>
                  <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                    {liveTargetEval.accPenerimaan.toLocaleString('id-ID')}
                    {liveTargetEval.stockpile && liveTargetEval.stockpile.totalIncomingBars > 0
                      ? ` / ${liveTargetEval.stockpile.targetPenerimaanBars.toLocaleString('id-ID')} btg (${liveTargetEval.penerimaanTargetPct}%)`
                      : ' btg'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                  <div className="text-[11px] text-slate-500">
                    Baja Export {groupUnit} ({liveTargetEval.resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')}/grup)
                  </div>
                  <div
                    className={`font-mono font-bold mt-0.5 tabular-nums ${
                      liveTargetEval.bajaExportPct !== undefined && liveTargetEval.bajaExportPct < 100
                        ? 'text-red-700'
                        : 'text-[#102A43]'
                    }`}
                  >
                    {liveTargetEval.accExport.toLocaleString('id-ID')} / {liveTargetEval.resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')} btg
                    {liveTargetEval.bajaExportPct !== undefined
                      ? ` (${liveTargetEval.bajaExportPct}%)`
                      : ''}
                  </div>
                </div>
                {category === 'BAJA BALOK' && (
                  <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                    <div className="text-[11px] text-slate-500">
                      Baja Balok {groupUnit} ({liveTargetEval.resolvedTargets.bajaBalokPerGroup.toLocaleString('id-ID')}/grup)
                    </div>
                    <div
                      className={`font-mono font-bold mt-0.5 tabular-nums ${
                        (liveTargetEval.bajaBalokPct ?? 0) < 100 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {liveTargetEval.accBalok.toLocaleString('id-ID')} / {liveTargetEval.resolvedTargets.bajaBalokPerGroup.toLocaleString('id-ID')} btg ({liveTargetEval.bajaBalokPct ?? 0}%)
                    </div>
                  </div>
                )}
                {category === 'BAJA BULAT' && (
                  <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200">
                    <div className="text-[11px] text-slate-500">
                      Baja Bulat {groupUnit} ({liveTargetEval.resolvedTargets.bajaBulatPerGroup.toLocaleString('id-ID')}/grup)
                    </div>
                    <div
                      className={`font-mono font-bold mt-0.5 tabular-nums ${
                        (liveTargetEval.bajaBulatPct ?? 0) < 100 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {liveTargetEval.accBulat.toLocaleString('id-ID')} / {liveTargetEval.resolvedTargets.bajaBulatPerGroup.toLocaleString('id-ID')} btg ({liveTargetEval.bajaBulatPct ?? 0}%)
                    </div>
                  </div>
                )}
              </div>

              {!liveTargetEval.targetMet && (
                <div className="space-y-2 pt-1">
                  <ul className="list-disc pl-5 text-xs text-red-800 space-y-0.5">
                    {liveTargetEval.missedTargets.map((m, idx) => (
                      <li key={idx}>{m}</li>
                    ))}
                  </ul>
                  <label className="block">
                    <span className="block text-xs font-bold text-red-900 mb-1">
                      Alasan Tidak Mencapai Target (Wajib Diisi) *
                    </span>
                    <textarea
                      rows={2}
                      value={shortfallReason}
                      onChange={(e) => setShortfallReason(e.target.value)}
                      placeholder="Jelaskan penyebab target tidak tercapai (mis. kendala crane, hujan, antrean pengiriman, mesin, kekurangan material)..."
                      className="w-full px-3 py-2 text-sm border border-red-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                      required
                    />
                  </label>
                </div>
              )}
            </div>

            <Field label="Catatan Total Inspeksi Harian (Opsional)">
              <input
                type="text"
                value={dailyNotes}
                onChange={(e) => setDailyNotes(e.target.value)}
                placeholder="Keterangan tambahan inspeksi harian penerimaan dan baja export..."
                className="input-field"
              />
            </Field>
          </FormSection>

          {/* B. Bagian Cacat */}
          <FormSection title="B. Laporan Cacat Produk">
            <div className="space-y-4">
              {/* 1. Cacat Tingkat Parah + Upload Foto */}
              <div className="p-4 rounded-xl border border-red-200 bg-red-50/40 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-red-900">1. Cacat Tingkat Parah</h4>
                    <p className="text-xs text-red-700">Wajib sertakan foto bukti apabila ditemukan cacat tingkat parah.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field label="Jumlah Cacat Tingkat Parah">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={tingkatParah}
                      onChange={(e) => setTingkatParah(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Keterangan Cacat Tingkat Parah">
                      <input
                        type="text"
                        value={keteranganParah}
                        onChange={(e) => setKeteranganParah(e.target.value)}
                        placeholder="Deskripsi temuan cacat tingkat parah..."
                        className="input-field"
                      />
                    </Field>
                  </div>
                </div>

                {/* Photo Upload for Cacat Tingkat Parah */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-xs font-semibold text-red-900 cursor-pointer min-h-[44px]">
                      <Camera className="w-4 h-4" />
                      <span>Unggah Foto Cacat Tingkat Parah (Maks 6)</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        capture="environment"
                        onChange={handleSeverePhotoFiles}
                        className="hidden"
                      />
                    </label>
                    <span className="text-xs text-slate-500">
                      Mendukung kamera ponsel langsung atau galeri.
                    </span>
                  </div>
                  {severeDefectFiles.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                      {severeDefectFiles.map((item, idx) => (
                        <div key={idx} className="relative border border-red-200 rounded-lg overflow-hidden bg-white">
                          <img
                            src={item.preview}
                            alt={item.file.name}
                            className="w-full h-24 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSevereDefectFiles((prev) => {
                                const removed = prev[idx];
                                if (removed) URL.revokeObjectURL(removed.preview);
                                return prev.filter((_, i) => i !== idx);
                              })
                            }
                            className="absolute top-1 right-1 p-1 rounded bg-slate-900/70 text-white hover:bg-red-600 cursor-pointer"
                            aria-label="Hapus foto cacat parah"
                          >
                            <X className="w-3 h-3" />
                          </button>
                          <div className="p-1.5 text-[10px] text-slate-600 truncate">
                            {item.file.name}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Cacat Tingkat Sedang */}
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
                <div>
                  <h4 className="text-sm font-bold text-amber-900">2. Cacat Tingkat Sedang</h4>
                  <p className="text-xs text-amber-800">Catat jumlah dan keterangan cacat tingkat sedang yang ditemukan.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field label="Jumlah Cacat Tingkat Sedang">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={tingkatSedang}
                      onChange={(e) => setTingkatSedang(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Keterangan Cacat Tingkat Sedang">
                      <input
                        type="text"
                        value={keteranganSedang}
                        onChange={(e) => setKeteranganSedang(e.target.value)}
                        placeholder="Deskripsi temuan cacat tingkat sedang..."
                        className="input-field"
                      />
                    </Field>
                  </div>
                </div>
              </div>

              {/* 3. Cacat Tingkat Menengah + Upload Foto */}
              <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/40 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-[#102A43]">3. Cacat Tingkat Menengah</h4>
                  <p className="text-xs text-slate-600">Catat jumlah, keterangan, dan unggah foto dokumentasi cacat tingkat menengah.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field label="Jumlah Cacat Tingkat Menengah">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={tingkatMenengah}
                      onChange={(e) => setTingkatMenengah(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Keterangan Cacat Tingkat Menengah">
                      <input
                        type="text"
                        value={keteranganMenengah}
                        onChange={(e) => setKeteranganMenengah(e.target.value)}
                        placeholder="Deskripsi temuan cacat tingkat menengah..."
                        className="input-field"
                      />
                    </Field>
                  </div>
                </div>

                {/* Photo Upload for Cacat Tingkat Menengah */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#2563A6]/40 bg-white hover:bg-sky-50 text-xs font-semibold text-[#102A43] cursor-pointer min-h-[44px]">
                      <Camera className="w-4 h-4 text-[#2563A6]" />
                      <span>Unggah Foto Cacat Tingkat Menengah (Maks 6)</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        capture="environment"
                        onChange={handleMediumPhotoFiles}
                        className="hidden"
                      />
                    </label>
                    <span className="text-xs text-slate-500">
                      Mendukung kamera ponsel langsung atau galeri.
                    </span>
                  </div>
                  {mediumDefectFiles.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                      {mediumDefectFiles.map((item, idx) => (
                        <div key={idx} className="relative border border-sky-200 rounded-lg overflow-hidden bg-white">
                          <img
                            src={item.preview}
                            alt={item.file.name}
                            className="w-full h-24 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setMediumDefectFiles((prev) => {
                                const removed = prev[idx];
                                if (removed) URL.revokeObjectURL(removed.preview);
                                return prev.filter((_, i) => i !== idx);
                              })
                            }
                            className="absolute top-1 right-1 p-1 rounded bg-slate-900/70 text-white hover:bg-red-600 cursor-pointer"
                            aria-label="Hapus foto cacat menengah"
                          >
                            <X className="w-3 h-3" />
                          </button>
                          <div className="p-1.5 text-[10px] text-slate-600 truncate">
                            {item.file.name}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </FormSection>

          {/* C. Evaluasi Status Inspeksi */}
          <FormSection title="C. Evaluasi Status Inspeksi">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Status Evaluasi Awal">
                <select
                  value={initialEvaluation}
                  onChange={(e) => setInitialEvaluation(e.target.value as EvaluationStatus)}
                  className="input-field"
                >
                  <option value="PENDING">PENDING – Belum dievaluasi</option>
                  <option value="HOLD">HOLD – Menunggu pemeriksaan lanjutan</option>
                  {permissions.canEvaluateInspection && (
                    <>
                      <option value="OK">OK – Sesuai spesifikasi</option>
                      <option value="NG">NG – Tidak sesuai spesifikasi</option>
                    </>
                  )}
                </select>
                {!permissions.canEvaluateInspection && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Keputusan final OK/NG disahkan oleh Quality Supervisor atau QM-GP Manager sesuai Matriks Otoritas.
                  </p>
                )}
              </Field>
              <Field label="Catatan Evaluasi">
                <input
                  type="text"
                  value={evaluationNotes}
                  onChange={(e) => setEvaluationNotes(e.target.value)}
                  placeholder="Keterangan keputusan inspeksi"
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
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-sm font-semibold transition-colors disabled:opacity-50 min-h-[44px] cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : isOnline ? 'Simpan Inspeksi Harian' : 'Simpan ke Antrean Offline'}
            </button>
          </div>
        </form>
      )}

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
            placeholder="Cari ID inspeksi, grup, nama/ID PJ & Wakil PJ, atau kategori..."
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
            <option value="ALL">Semua Kategori</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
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
            <option value="ALL">Semua Status</option>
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
                <th className="py-3 px-4">ID Inspeksi</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Grup &amp; Kategori</th>
                <th className="py-3 px-4">Penanggung Jawab &amp; Wakil PJ</th>
                <th className="py-3 px-4 text-right">Total Harian</th>
                <th className="py-3 px-4">Capaian Target</th>
                <th className="py-3 px-4">Cacat (P / S / M)</th>
                <th className="py-3 px-4">Penanggung Jawab Grup</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    Tidak ada catatan inspeksi yang sesuai filter.
                  </td>
                </tr>
              ) : (
                paged.map((ins) => (
                  <tr key={ins.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#102A43] whitespace-nowrap">
                      {ins.inspectionNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {(ins.inspectionDate || '').replace('T', ' ').slice(0, 16)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      <div>{ins.category}</div>
                      {ins.groupUnit && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-[#102A43]">
                          {ins.groupUnit}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {ins.picData ? (
                        <div className="space-y-0.5">
                          <div>
                            <span className="font-semibold text-[#102A43]">PJ:</span>{' '}
                            {ins.picData.penanggungJawabName}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({ins.picData.penanggungJawabIdCard})
                            </span>
                          </div>
                          <div>
                            <span className="font-semibold text-[#2563A6]">W.PJ:</span>{' '}
                            {ins.picData.wakilPenanggungJawabName}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({ins.picData.wakilPenanggungJawabIdCard})
                            </span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">
                          {ins.location && ins.location !== '-' ? ins.location : '-'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {ins.dailyInspection ? (
                        <div>
                          <div className="font-mono font-semibold text-[#102A43] tabular-nums">
                            {ins.dailyInspection.totalHarian} {ins.unit || ''}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            P: {ins.dailyInspection.penerimaan} · E: {ins.dailyInspection.bajaExport}
                          </div>
                        </div>
                      ) : (
                        <span className="font-mono tabular-nums">
                          {ins.quantity} {ins.unit || ''}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {ins.targetEvaluation ? (
                        ins.targetEvaluation.targetMet ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                            Tercapai
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                              ins.targetEvaluation.hasBelowHalfTarget
                                ? 'bg-red-700 text-white'
                                : 'bg-red-100 text-red-800 border border-red-200'
                            }`}
                            title={ins.targetEvaluation.shortfallReason || ''}
                          >
                            {ins.targetEvaluation.hasBelowHalfTarget ? '< 50% Target' : 'Belum Target'}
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
                            P:{ins.defectSummary.tingkatParah}
                          </span>
                          <span className="text-slate-300">/</span>
                          <span className="text-amber-700 font-semibold">
                            S:{ins.defectSummary.tingkatSedang}
                          </span>
                          <span className="text-slate-300">/</span>
                          <span className="text-[#2563A6] font-semibold">
                            M:{ins.defectSummary.tingkatMenengah}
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
                            {ins.groupUnit}
                          </span>
                          {ins.picData?.penanggungJawabName && (
                            <div className="text-[11px] font-medium text-slate-700">
                              PJ: {ins.picData.penanggungJawabName}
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
                          <span>Detail</span>
                        </button>
                        {(ins.evaluationStatus === 'NG' || ins.evaluationStatus === 'HOLD') &&
                          permissions.canCreateNcr && (
                            <button
                              type="button"
                              onClick={() => onCreateNcrFromInspection(ins)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <AlertOctagon className="w-3.5 h-3.5" />
                              <span>Buat NCR</span>
                            </button>
                          )}
                        {permissions.canDeleteRecords && ins.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ins)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                            title="Hapus Data (Khusus Administrator)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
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
            Menampilkan {paged.length} dari {filtered.length} catatan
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
                  {selectedInspection.inspectionNumber} · {selectedInspection.category}
                </div>
                <h3 className="font-display font-bold text-lg text-[#102A43] mt-0.5">
                  Total Inspeksi Harian · {selectedInspection.category}
                  {selectedInspection.groupUnit ? ` (${selectedInspection.groupUnit})` : ''}
                </h3>
                <div className="text-xs text-slate-500 mt-1">
                  Tanggal: {(selectedInspection.inspectionDate || '').replace('T', ' ').slice(0, 16)}
                  {selectedInspection.groupUnit ? ` · Grup: ${selectedInspection.groupUnit}` : ''}
                  {selectedInspection.location && selectedInspection.location !== '-' ? ` · Arsip Lokasi: ${selectedInspection.location}` : ''}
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
                  <span className="text-slate-500 block">Penanggung Jawab (PJ)</span>
                  <span className="font-bold text-[#102A43]">
                    {selectedInspection.picData.penanggungJawabName}
                  </span>{' '}
                  <span className="font-mono text-[#2563A6]">
                    (ID Card: {selectedInspection.picData.penanggungJawabIdCard})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Wakil Penanggung Jawab</span>
                  <span className="font-bold text-[#102A43]">
                    {selectedInspection.picData.wakilPenanggungJawabName}
                  </span>{' '}
                  <span className="font-mono text-[#2563A6]">
                    (ID Card: {selectedInspection.picData.wakilPenanggungJawabIdCard})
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
                  Status Target Harian:{' '}
                  {selectedInspection.targetEvaluation.targetMet
                    ? 'Tercapai'
                    : selectedInspection.targetEvaluation.hasBelowHalfTarget
                    ? 'Tidak Mencapai Setengah Target (< 50%)'
                    : 'Tidak Mencapai Target'}
                </div>
                {selectedInspection.targetEvaluation.missedTargets &&
                  selectedInspection.targetEvaluation.missedTargets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-0.5">
                      {selectedInspection.targetEvaluation.missedTargets.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  )}
                {selectedInspection.targetEvaluation.shortfallReason && (
                  <div>
                    <strong>Alasan Tidak Mencapai Target:</strong>{' '}
                    {selectedInspection.targetEvaluation.shortfallReason}
                  </div>
                )}
              </div>
            )}

            {/* Daily Inspection & Defect Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-semibold text-[#102A43]">Total Inspeksi Harian</div>
                {selectedInspection.dailyInspection ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-600">1. Penerimaan:</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {selectedInspection.dailyInspection.penerimaan} {selectedInspection.unit || ''}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">2. Baja Export:</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {selectedInspection.dailyInspection.bajaExport} {selectedInspection.unit || ''}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-200">
                      <span className="font-semibold text-[#102A43]">Total Harian:</span>
                      <span className="font-mono font-bold text-[#2563A6] tabular-nums">
                        {selectedInspection.dailyInspection.totalHarian} {selectedInspection.unit || ''}
                      </span>
                    </div>
                    {selectedInspection.dailyInspection.notes && (
                      <div className="text-slate-600 pt-1">
                        Catatan: {selectedInspection.dailyInspection.notes}
                      </div>
                    )}
                  </>
                ) : (
                  <div>
                    Kuantitas: <span className="font-mono font-semibold">{selectedInspection.quantity} {selectedInspection.unit || ''}</span>
                  </div>
                )}
                <div className="text-slate-500 pt-1">
                  Revisi Spec: {selectedInspection.specRevision || '-'} · Penanggung Jawab Grup:{' '}
                  {getInspectionGroupPicLabel(selectedInspection)}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-semibold text-[#102A43]">Rincian Cacat Produk</div>
                {selectedInspection.defectSummary ? (
                  <>
                    <div>
                      <span className="font-semibold text-red-700">1. Tingkat Parah:</span>{' '}
                      <span className="font-mono font-bold tabular-nums">{selectedInspection.defectSummary.tingkatParah}</span>
                      {selectedInspection.defectSummary.keteranganParah && (
                        <span className="text-slate-600"> ({selectedInspection.defectSummary.keteranganParah})</span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-amber-700">2. Tingkat Sedang:</span>{' '}
                      <span className="font-mono font-bold tabular-nums">{selectedInspection.defectSummary.tingkatSedang}</span>
                      {selectedInspection.defectSummary.keteranganSedang && (
                        <span className="text-slate-600"> ({selectedInspection.defectSummary.keteranganSedang})</span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-[#2563A6]">3. Tingkat Menengah:</span>{' '}
                      <span className="font-mono font-bold tabular-nums">{selectedInspection.defectSummary.tingkatMenengah}</span>
                      {selectedInspection.defectSummary.keteranganMenengah && (
                        <span className="text-slate-600"> ({selectedInspection.defectSummary.keteranganMenengah})</span>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-slate-500">Data ringkasan cacat tidak tercatat (catatan lama).</div>
                )}
              </div>
            </div>

            {/* Photos for Cacat Tingkat Parah */}
            {severeModalPhotos.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-red-800 mb-2">
                  Foto Cacat Tingkat Parah ({severeModalPhotos.length})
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
                          <span>Lihat</span>
                        </button>
                        <a
                          href={p.storageUrl}
                          download={p.fileName || 'foto-cacat-parah.jpg'}
                          className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>Unduh</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Photos for Cacat Tingkat Menengah */}
            {mediumModalPhotos.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#102A43] mb-2">
                  Foto Cacat Tingkat Menengah ({mediumModalPhotos.length})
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
                          <span>Lihat</span>
                        </button>
                        <a
                          href={p.storageUrl}
                          download={p.fileName || 'foto-cacat-menengah.jpg'}
                          className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>Unduh</span>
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
                  Dokumentasi Foto ({otherModalPhotos.length})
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
                          <span>Lihat</span>
                        </button>
                        <a
                          href={p.storageUrl}
                          download={p.fileName || 'dokumentasi-foto.jpg'}
                          className="inline-flex items-center gap-1 font-medium text-[#2563A6] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>Unduh</span>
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
                    <div className="font-semibold text-[#102A43]">Inspeksi Visual (Arsip)</div>
                    <div>Permukaan: {selectedInspection.visualInspection.surfaceCondition || '-'}</div>
                    <div>Hasil Visual: {selectedInspection.visualInspection.visualResult || '-'}</div>
                  </div>
                )}
                {selectedInspection.weightInspection && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="font-semibold text-[#102A43]">Inspeksi Berat (Arsip)</div>
                    <div>
                      Berat Aktual: {selectedInspection.weightInspection.actualWeight} {selectedInspection.weightInspection.unit}
                    </div>
                    <div>Evaluasi Berat: {selectedInspection.weightInspection.evaluation}</div>
                  </div>
                )}
              </div>
            )}

            {/* Official Evaluation Action (Supervisor / Manager / Admin Only) */}
            {permissions.canEvaluateInspection ? (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-[#102A43]">
                  Pengesahan Evaluasi Mutu Produk (Otoritas Supervisor / Manager)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={evalModalStatus}
                    onChange={(e) => setEvalModalStatus(e.target.value as EvaluationStatus)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="OK">{STATUS_LABELS.OK}</option>
                    <option value="NG">{STATUS_LABELS.NG}</option>
                    <option value="HOLD">{STATUS_LABELS.HOLD}</option>
                    <option value="PENDING">{STATUS_LABELS.PENDING}</option>
                  </select>
                  <input
                    type="text"
                    value={evalModalNotes}
                    onChange={(e) => setEvalModalNotes(e.target.value)}
                    placeholder="Catatan pengesahan..."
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
                    {submitting ? 'Menyimpan...' : 'Sahkan Status Evaluasi'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Status Saat Ini: <strong>{STATUS_LABELS[selectedInspection.evaluationStatus]}</strong>
                {selectedInspection.evaluatedByName && (
                  <span>
                    {' '}
                    · Disahkan oleh{' '}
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
        title="Hapus Catatan Inspeksi"
        itemLabel={
          deleteTarget
            ? `${deleteTarget.inspectionNumber} · ${deleteTarget.category}${
                deleteTarget.groupUnit
                  ? ` (${deleteTarget.groupUnit})`
                  : deleteTarget.location && deleteTarget.location !== '-'
                    ? ` (${deleteTarget.location})`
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
                  {previewPhoto.fileName || 'Pratinjau Foto Dokumentasi'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {previewPhoto.caption || 'Dokumentasi'} · {previewPhoto.uploadedByName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewPhoto.storageUrl}
                  download={previewPhoto.fileName || 'foto-inspeksi.jpg'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563A6] text-white text-xs font-semibold hover:bg-[#1e528c]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Foto</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Tutup"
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
