import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  PieChart,
  Save,
  Target,
  TrendingDown,
} from 'lucide-react';
import { PieChart3D } from './PieChart3D';
import { AutoText } from './AutoText';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { saveStockpileTarget } from '../lib/dbService';
import {
  DAILY_INSPECTION_TARGETS,
  ORG_OPERATIONAL_GROUPS,
  PENERIMAAN_STOCKPILE_TARGET_PCT,
  STOCKPILE_SHIFT_SCHEDULE,
  detectShiftFromDateTime,
  hasPerShiftProductTargets,
  resolveDailyTargets,
  resolveShiftStockpileTarget,
  type InspectionGroupUnit,
  type InspectionRecord,
  type StockpileTarget,
  type WorkShift,
} from '../types/qmgp';

interface InspectionTargetDashboardProps {
  inspections: InspectionRecord[];
  stockpileTargets: StockpileTarget[];
  canInputStockpile: boolean;
  onRefresh: () => Promise<void>;
}

interface TargetBarDatum {
  name: string;
  shortName: string;
  actual: number;
  target: number;
  denominator?: number;
  targetPct?: number;
  pct: number;
  hasTarget: boolean;
  met: boolean;
  belowHalf: boolean;
  unitLabel: string;
  extraNote?: string;
}

interface GroupPerformanceRow {
  group: InspectionGroupUnit;
  shiftsWorked: WorkShift[];
  penerimaanActual: number;
  penerimaanStockpileBase: number;
  penerimaanTarget: number;
  penerimaanSharePct: number;
  penerimaanTargetPct: number;
  penerimaanMet: boolean | null;
  penerimaanBelowHalf: boolean;
  bajaExportActual: number;
  bajaExportTargetGroup: number;
  bajaExportPct: number;
  bajaExportMet: boolean;
  bajaExportBelowHalf: boolean;
  bajaBalokActual: number;
  bajaBalokTargetGroup: number;
  bajaBalokPct: number;
  bajaBalokMet: boolean;
  bajaBalokBelowHalf: boolean;
  bajaBulatActual: number;
  bajaBulatTargetGroup: number;
  bajaBulatPct: number;
  bajaBulatMet: boolean;
  bajaBulatBelowHalf: boolean;
  overallMet: boolean;
  reasons: Array<{ id: string; text: string; category: string }>;
}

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

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function resolveBarColor(pct: number, hasTarget: boolean, targetPct = 100): string {
  if (!hasTarget) return '#94A3B8';
  if (pct >= targetPct) return '#10B981'; // Hijau: Mencapai target
  if (pct < targetPct / 2) return '#B91C1C'; // Merah gelap: Di bawah setengah target
  return '#EF4444'; // Merah: Tidak mencapai target
}

export function InspectionTargetDashboard({
  inspections,
  stockpileTargets,
  canInputStockpile,
  onRefresh,
}: InspectionTargetDashboardProps) {
  const { profile } = useAuth();
  const { tr, dateLocale, groupUnitLabel, productCategoryLabel } = useLanguage();
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [shiftPagiInput, setShiftPagiInput] = useState('');
  const [shiftSoreInput, setShiftSoreInput] = useState('');
  const [shiftMalamInput, setShiftMalamInput] = useState('');
  const [shiftPagiExport, setShiftPagiExport] = useState('');
  const [shiftSoreExport, setShiftSoreExport] = useState('');
  const [shiftMalamExport, setShiftMalamExport] = useState('');
  const [shiftPagiBalok, setShiftPagiBalok] = useState('');
  const [shiftSoreBalok, setShiftSoreBalok] = useState('');
  const [shiftMalamBalok, setShiftMalamBalok] = useState('');
  const [shiftPagiBulat, setShiftPagiBulat] = useState('');
  const [shiftSoreBulat, setShiftSoreBulat] = useState('');
  const [shiftMalamBulat, setShiftMalamBulat] = useState('');
  const [stockpileNotes, setStockpileNotes] = useState('');
  const [savingStockpile, setSavingStockpile] = useState(false);
  const [stockpileMsg, setStockpileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeGroupChartMetric, setActiveGroupChartMetric] = useState<
    'penerimaan' | 'bajaExport' | 'bajaBalok' | 'bajaBulat'
  >('penerimaan');
  const [selectedGroupShift, setSelectedGroupShift] = useState<'ALL' | WorkShift>('ALL');

  const currentStockpile = useMemo(
    () => stockpileTargets.find((s) => s.date === selectedDate) || null,
    [stockpileTargets, selectedDate]
  );

  const resolvedTargets = useMemo(
    () => resolveDailyTargets(currentStockpile),
    [currentStockpile]
  );

  useEffect(() => {
    const toStr = (val?: number) => (typeof val === 'number' && val >= 0 ? String(val) : '');
    const splitLegacyEven = (total: number): [string, string, string] => {
      const base = Math.floor(total / 3);
      const rem = total - base * 3;
      return [String(base + rem), String(base), String(base)];
    };

    if (currentStockpile) {
      setShiftPagiInput(
        typeof currentStockpile.shiftPagiBars === 'number' && currentStockpile.shiftPagiBars > 0
          ? String(currentStockpile.shiftPagiBars)
          : ''
      );
      setShiftSoreInput(
        typeof currentStockpile.shiftSoreBars === 'number' && currentStockpile.shiftSoreBars > 0
          ? String(currentStockpile.shiftSoreBars)
          : ''
      );
      setShiftMalamInput(
        typeof currentStockpile.shiftMalamBars === 'number' && currentStockpile.shiftMalamBars > 0
          ? String(currentStockpile.shiftMalamBars)
          : ''
      );

      if (hasPerShiftProductTargets(currentStockpile)) {
        setShiftPagiExport(toStr(currentStockpile.targetShiftPagiExport));
        setShiftSoreExport(toStr(currentStockpile.targetShiftSoreExport));
        setShiftMalamExport(toStr(currentStockpile.targetShiftMalamExport));
        setShiftPagiBalok(toStr(currentStockpile.targetShiftPagiBalok));
        setShiftSoreBalok(toStr(currentStockpile.targetShiftSoreBalok));
        setShiftMalamBalok(toStr(currentStockpile.targetShiftMalamBalok));
        setShiftPagiBulat(toStr(currentStockpile.targetShiftPagiBulat));
        setShiftSoreBulat(toStr(currentStockpile.targetShiftSoreBulat));
        setShiftMalamBulat(toStr(currentStockpile.targetShiftMalamBulat));
      } else {
        const expTotal =
          typeof currentStockpile.targetBajaExport === 'number'
            ? currentStockpile.targetBajaExport
            : DAILY_INSPECTION_TARGETS.bajaExport;
        const blkTotal =
          typeof currentStockpile.targetBajaBalok === 'number'
            ? currentStockpile.targetBajaBalok
            : DAILY_INSPECTION_TARGETS.bajaBalok;
        const bltTotal =
          typeof currentStockpile.targetBajaBulat === 'number'
            ? currentStockpile.targetBajaBulat
            : DAILY_INSPECTION_TARGETS.bajaBulat;
        const [eP, eS, eM] = splitLegacyEven(expTotal);
        const [bP, bS, bM] = splitLegacyEven(blkTotal);
        const [rP, rS, rM] = splitLegacyEven(bltTotal);
        setShiftPagiExport(eP);
        setShiftSoreExport(eS);
        setShiftMalamExport(eM);
        setShiftPagiBalok(bP);
        setShiftSoreBalok(bS);
        setShiftMalamBalok(bM);
        setShiftPagiBulat(rP);
        setShiftSoreBulat(rS);
        setShiftMalamBulat(rM);
      }
      setStockpileNotes(currentStockpile.notes || '');
    } else {
      setShiftPagiInput('');
      setShiftSoreInput('');
      setShiftMalamInput('');
      setShiftPagiExport('');
      setShiftSoreExport('');
      setShiftMalamExport('');
      setShiftPagiBalok('');
      setShiftSoreBalok('');
      setShiftMalamBalok('');
      setShiftPagiBulat('');
      setShiftSoreBulat('');
      setShiftMalamBulat('');
      setStockpileNotes('');
    }
    setStockpileMsg(null);
  }, [currentStockpile, selectedDate]);

  const recentDates = useMemo(() => {
    const set = new Set<string>([getTodayDateString()]);
    stockpileTargets.forEach((s) => s.date && set.add(s.date));
    inspections.forEach((ins) => {
      const d = (ins.inspectionDate || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) set.add(d);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a)).slice(0, 7);
  }, [inspections, stockpileTargets]);

  const dayInspections = useMemo(
    () => inspections.filter((ins) => (ins.inspectionDate || '').slice(0, 10) === selectedDate),
    [inspections, selectedDate]
  );

  const shiftPreview = useMemo(() => {
    const parseIntVal = (v: string) => Math.max(0, Math.round(Number(v) || 0));
    const pagi = parseIntVal(shiftPagiInput);
    const sore = parseIntVal(shiftSoreInput);
    const malam = parseIntVal(shiftMalamInput);
    const total = pagi + sore + malam;
    const pct45 = (n: number) => round2(n * (PENERIMAAN_STOCKPILE_TARGET_PCT / 100));

    const pagiExport = parseIntVal(shiftPagiExport);
    const soreExport = parseIntVal(shiftSoreExport);
    const malamExport = parseIntVal(shiftMalamExport);
    const pagiBalok = parseIntVal(shiftPagiBalok);
    const soreBalok = parseIntVal(shiftSoreBalok);
    const malamBalok = parseIntVal(shiftMalamBalok);
    const pagiBulat = parseIntVal(shiftPagiBulat);
    const soreBulat = parseIntVal(shiftSoreBulat);
    const malamBulat = parseIntVal(shiftMalamBulat);

    return {
      pagi,
      sore,
      malam,
      total,
      pagiTarget: pct45(pagi),
      soreTarget: pct45(sore),
      malamTarget: pct45(malam),
      totalTarget: pct45(total),
      pagiExport,
      soreExport,
      malamExport,
      totalExport: pagiExport + soreExport + malamExport,
      pagiBalok,
      soreBalok,
      malamBalok,
      totalBalok: pagiBalok + soreBalok + malamBalok,
      pagiBulat,
      soreBulat,
      malamBulat,
      totalBulat: pagiBulat + soreBulat + malamBulat,
    };
  }, [
    shiftPagiInput,
    shiftSoreInput,
    shiftMalamInput,
    shiftPagiExport,
    shiftSoreExport,
    shiftMalamExport,
    shiftPagiBalok,
    shiftSoreBalok,
    shiftMalamBalok,
    shiftPagiBulat,
    shiftSoreBulat,
    shiftMalamBulat,
  ]);

  const handleSaveStockpile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canInputStockpile) return;
    const {
      pagi: pagiBars,
      sore: soreBars,
      malam: malamBars,
      total: totalBars,
      pagiExport,
      soreExport,
      malamExport,
      totalExport,
      pagiBalok,
      soreBalok,
      malamBalok,
      totalBalok,
      pagiBulat,
      soreBulat,
      malamBulat,
      totalBulat,
    } = shiftPreview;

    if (totalBars <= 0 && totalExport <= 0 && totalBalok <= 0 && totalBulat <= 0) {
      setStockpileMsg({
        type: 'err',
        text: tr(
          'Masukkan minimal satu target per shift (Stockpile, Export, Balok, atau Bulat) lebih dari 0.',
          '请至少输入一项大于 0 的各班次目标（入库、出口、型钢或圆钢）。'
        ),
      });
      return;
    }

    setSavingStockpile(true);
    setStockpileMsg(null);
    try {
      await saveStockpileTarget(
        {
          date: selectedDate,
          totalIncomingBars: totalBars,
          shiftPagiBars: pagiBars,
          shiftSoreBars: soreBars,
          shiftMalamBars: malamBars,
          targetShiftPagiExport: pagiExport,
          targetShiftSoreExport: soreExport,
          targetShiftMalamExport: malamExport,
          targetShiftPagiBalok: pagiBalok,
          targetShiftSoreBalok: soreBalok,
          targetShiftMalamBalok: malamBalok,
          targetShiftPagiBulat: pagiBulat,
          targetShiftSoreBulat: soreBulat,
          targetShiftMalamBulat: malamBulat,
          targetBajaExport: totalExport,
          targetBajaBalok: totalBalok,
          targetBajaBulat: totalBulat,
          notes: stockpileNotes,
        },
        {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        }
      );
      setStockpileMsg({
        type: 'ok',
        text: tr(
          `Target per shift tanggal ${selectedDate} tersimpan. Total harian — Stockpile 45%: ${shiftPreview.totalTarget} btg, Export: ${totalExport} btg, Balok: ${totalBalok} btg, Bulat: ${totalBulat} btg.`,
          `${selectedDate} 各班次目标已保存。当日合计 — 入库 45%：${shiftPreview.totalTarget} 支，出口：${totalExport} 支，型钢：${totalBalok} 支，圆钢：${totalBulat} 支。`
        ),
      });
      await onRefresh();
    } catch (err: any) {
      setStockpileMsg({
        type: 'err',
        text: err?.message || tr('Gagal menyimpan target harian & stockpile.', '保存每日目标与料场数据失败。'),
      });
    } finally {
      setSavingStockpile(false);
    }
  };

  // Aggregate Overall Day Totals & Per-3-Group Breakdown
  const analytics = useMemo(() => {
    const stockpileTotal = currentStockpile?.totalIncomingBars ?? 0;
    const penerimaanTarget = currentStockpile?.targetPenerimaanBars ?? 0;
    const hasStockpile = stockpileTotal > 0 && penerimaanTarget > 0;

    const {
      bajaExportTotal,
      bajaBalokTotal,
      bajaBulatTotal,
      bajaExportPerGroup,
      bajaBalokPerGroup,
      bajaBulatPerGroup,
    } = resolvedTargets;

    let totalPenerimaan = 0;
    let totalExport = 0;
    let totalBalok = 0;
    let totalBulat = 0;

    const groupMap = new Map<InspectionGroupUnit, GroupPerformanceRow>();
    ORG_OPERATIONAL_GROUPS.forEach((grp) => {
      groupMap.set(grp, {
        group: grp,
        shiftsWorked: [],
        penerimaanActual: 0,
        penerimaanStockpileBase: 0,
        penerimaanTarget: 0,
        penerimaanSharePct: 0,
        penerimaanTargetPct: 0,
        penerimaanMet: null,
        penerimaanBelowHalf: false,
        bajaExportActual: 0,
        bajaExportTargetGroup: bajaExportPerGroup,
        bajaExportPct: 0,
        bajaExportMet: bajaExportPerGroup <= 0,
        bajaExportBelowHalf: bajaExportPerGroup > 0,
        bajaBalokActual: 0,
        bajaBalokTargetGroup: bajaBalokPerGroup,
        bajaBalokPct: 0,
        bajaBalokMet: bajaBalokPerGroup <= 0,
        bajaBalokBelowHalf: bajaBalokPerGroup > 0,
        bajaBulatActual: 0,
        bajaBulatTargetGroup: bajaBulatPerGroup,
        bajaBulatPct: 0,
        bajaBulatMet: bajaBulatPerGroup <= 0,
        bajaBulatBelowHalf: bajaBulatPerGroup > 0,
        overallMet: false,
        reasons: [],
      });
    });

    const allReasons: Array<{
      id: string;
      inspectionNumber: string;
      group: string;
      category: string;
      reason: string;
      missedTargets: string[];
      belowHalf: boolean;
    }> = [];

    dayInspections.forEach((ins) => {
      const penerimaanVal = ins.dailyInspection?.penerimaan ?? 0;
      const exportVal = ins.dailyInspection?.bajaExport ?? 0;
      const totalVal = ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0;
      const insShift: WorkShift = ins.shift || detectShiftFromDateTime(ins.inspectionDate);

      totalPenerimaan += penerimaanVal;
      totalExport += exportVal;
      if (ins.category === 'BAJA BALOK') totalBalok += totalVal;
      if (ins.category === 'BAJA BULAT') totalBulat += totalVal;

      const grp = ins.groupUnit;
      if (grp && groupMap.has(grp)) {
        const row = groupMap.get(grp)!;
        if (!row.shiftsWorked.includes(insShift)) {
          row.shiftsWorked.push(insShift);
        }
        row.penerimaanActual += penerimaanVal;
        row.bajaExportActual += exportVal;
        if (ins.category === 'BAJA BALOK') row.bajaBalokActual += totalVal;
        if (ins.category === 'BAJA BULAT') row.bajaBulatActual += totalVal;
        if (ins.targetEvaluation?.shortfallReason) {
          row.reasons.push({
            id: ins.id || ins.inspectionNumber,
            text: ins.targetEvaluation.shortfallReason,
            category: ins.category,
          });
        }
      }

      if (ins.targetEvaluation && !ins.targetEvaluation.targetMet) {
        allReasons.push({
          id: ins.id || ins.inspectionNumber,
          inspectionNumber: ins.inspectionNumber,
          group: ins.groupUnit || tr('Belum Ditentukan', '未指定'),
          category: ins.category,
          reason: ins.targetEvaluation.shortfallReason || tr('Belum ada keterangan alasan.', '暂无未达标原因说明。'),
          missedTargets: ins.targetEvaluation.missedTargets || [],
          belowHalf: Boolean(ins.targetEvaluation.hasBelowHalfTarget),
        });
      }
    });

    const sumForShifts = (
      mapObj: { pagi: number; sore: number; malam: number },
      shifts: WorkShift[]
    ) =>
      round2(
        shifts.reduce(
          (acc, sh) => acc + (sh === 'PAGI' ? mapObj.pagi : sh === 'SORE' ? mapObj.sore : mapObj.malam),
          0
        )
      );

    const hasPerShiftStockpile = Boolean(
      currentStockpile &&
        (typeof currentStockpile.shiftPagiBars === 'number' ||
          typeof currentStockpile.shiftSoreBars === 'number' ||
          typeof currentStockpile.shiftMalamBars === 'number')
    );

    const groupRows: GroupPerformanceRow[] = ORG_OPERATIONAL_GROUPS.map((grp) => {
      const row = groupMap.get(grp)!;
      const useShiftTarget = resolvedTargets.isPerShiftConfigured && row.shiftsWorked.length > 0;
      const expTarget = useShiftTarget
        ? sumForShifts(resolvedTargets.shiftExport, row.shiftsWorked)
        : bajaExportPerGroup;
      const blkTarget = useShiftTarget
        ? sumForShifts(resolvedTargets.shiftBalok, row.shiftsWorked)
        : bajaBalokPerGroup;
      const bltTarget = useShiftTarget
        ? sumForShifts(resolvedTargets.shiftBulat, row.shiftsWorked)
        : bajaBulatPerGroup;

      let groupStockpileBase = 0;
      let groupPenerimaanTarget = 0;
      if (hasPerShiftStockpile && currentStockpile) {
        if (row.shiftsWorked.length > 0) {
          row.shiftsWorked.forEach((sh) => {
            const s = resolveShiftStockpileTarget(currentStockpile, sh);
            groupStockpileBase += s.incomingBars;
            groupPenerimaanTarget += s.targetBars;
          });
          groupStockpileBase = round2(groupStockpileBase);
          groupPenerimaanTarget = round2(groupPenerimaanTarget);
        }
      } else if (stockpileTotal > 0) {
        // Legacy daily-only stockpile record: divide evenly by 3 shifts per shift worked
        const shiftCount = Math.max(1, row.shiftsWorked.length);
        groupStockpileBase = round2((stockpileTotal / 3) * shiftCount);
        groupPenerimaanTarget = round2((penerimaanTarget / 3) * shiftCount);
      }

      const unloggedPerShift =
        row.shiftsWorked.length === 0 &&
        (hasPerShiftStockpile || resolvedTargets.isPerShiftConfigured);

      const finalExpTarget = unloggedPerShift ? 0 : expTarget;
      const finalBlkTarget = unloggedPerShift ? 0 : blkTarget;
      const finalBltTarget = unloggedPerShift ? 0 : bltTarget;

      const hasGroupStockpile = !unloggedPerShift && groupStockpileBase > 0 && groupPenerimaanTarget > 0;
      const pSharePct =
        !unloggedPerShift && groupStockpileBase > 0
          ? roundPct(row.penerimaanActual, groupStockpileBase)
          : 0;
      const pTargetPct = hasGroupStockpile
        ? roundPct(row.penerimaanActual, groupPenerimaanTarget)
        : 0;
      const ePct = roundPct(row.bajaExportActual, finalExpTarget);
      const blkPct = roundPct(row.bajaBalokActual, finalBlkTarget);
      const bltPct = roundPct(row.bajaBulatActual, finalBltTarget);

      const pMet = hasGroupStockpile ? row.penerimaanActual >= groupPenerimaanTarget : null;
      const eMet = finalExpTarget <= 0 || row.bajaExportActual >= finalExpTarget;
      const blkMet = finalBlkTarget <= 0 || row.bajaBalokActual >= finalBlkTarget;
      const bltMet = finalBltTarget <= 0 || row.bajaBulatActual >= finalBltTarget;

      return {
        ...row,
        penerimaanStockpileBase: unloggedPerShift ? 0 : groupStockpileBase,
        penerimaanTarget: unloggedPerShift ? 0 : groupPenerimaanTarget,
        bajaExportTargetGroup: finalExpTarget,
        bajaBalokTargetGroup: finalBlkTarget,
        bajaBulatTargetGroup: finalBltTarget,
        penerimaanSharePct: pSharePct,
        penerimaanTargetPct: pTargetPct,
        penerimaanMet: pMet,
        penerimaanBelowHalf: hasGroupStockpile ? pTargetPct < 50 : false,
        bajaExportPct: ePct,
        bajaExportMet: eMet,
        bajaExportBelowHalf: finalExpTarget > 0 && ePct < 50,
        bajaBalokPct: blkPct,
        bajaBalokMet: blkMet,
        bajaBalokBelowHalf: finalBlkTarget > 0 && blkPct < 50,
        bajaBulatPct: bltPct,
        bajaBulatMet: bltMet,
        bajaBulatBelowHalf: finalBltTarget > 0 && bltPct < 50,
        overallMet: unloggedPerShift ? true : (pMet === null ? true : pMet) && eMet && blkMet && bltMet,
      };
    });

    const totalPenerimaanSharePct = stockpileTotal > 0 ? roundPct(totalPenerimaan, stockpileTotal) : 0;
    const totalPenerimaanTargetPct = hasStockpile ? roundPct(totalPenerimaan, penerimaanTarget) : 0;
    const totalExportPct = roundPct(totalExport, bajaExportTotal);
    const totalBalokPct = roundPct(totalBalok, bajaBalokTotal);
    const totalBulatPct = roundPct(totalBulat, bajaBulatTotal);

    const overallBars: TargetBarDatum[] = [
      {
        name: tr('Penerimaan (45% Stockpile)', '入库检验（料场 45%）'),
        shortName: tr('Penerimaan 45%', '入库 45%'),
        actual: totalPenerimaan,
        target: penerimaanTarget,
        denominator: stockpileTotal,
        targetPct: 45,
        pct: totalPenerimaanSharePct,
        hasTarget: hasStockpile,
        met: hasStockpile && totalPenerimaan >= penerimaanTarget,
        belowHalf: hasStockpile && totalPenerimaanTargetPct < 50,
        unitLabel: tr('btg', '支'),
        extraNote: hasStockpile
          ? tr(
              `Target 45%: ${penerimaanTarget.toLocaleString(dateLocale)} btg · Rumus: Penerimaan ÷ Stockpile`,
              `目标 45%：${penerimaanTarget.toLocaleString(dateLocale)} 支 · 公式：入库÷料场`
            )
          : tr('Menunggu input stockpile Admin', '等待管理员录入料场数据'),
      },
      {
        name: tr(
          `Baja Export (${bajaExportTotal.toLocaleString(dateLocale)}/hr)`,
          `出口钢材（${bajaExportTotal.toLocaleString(dateLocale)}/日）`
        ),
        shortName: tr('Baja Export', '出口钢材'),
        actual: totalExport,
        target: bajaExportTotal,
        pct: totalExportPct,
        hasTarget: bajaExportTotal > 0,
        met: bajaExportTotal <= 0 || totalExport >= bajaExportTotal,
        belowHalf: bajaExportTotal > 0 && totalExportPct < 50,
        unitLabel: tr('btg', '支'),
        extraNote: resolvedTargets.isPerShiftConfigured
          ? tr(
              `Per shift — P: ${resolvedTargets.shiftExport.pagi.toLocaleString(dateLocale)} · S: ${resolvedTargets.shiftExport.sore.toLocaleString(dateLocale)} · M: ${resolvedTargets.shiftExport.malam.toLocaleString(dateLocale)}`,
              `按班次 — 早: ${resolvedTargets.shiftExport.pagi.toLocaleString(dateLocale)} · 中: ${resolvedTargets.shiftExport.sore.toLocaleString(dateLocale)} · 夜: ${resolvedTargets.shiftExport.malam.toLocaleString(dateLocale)}`
            )
          : tr(
              `Target per grup (÷3): ${bajaExportPerGroup.toLocaleString(dateLocale)} btg`,
              `每组目标 (÷3)：${bajaExportPerGroup.toLocaleString(dateLocale)} 支`
            ),
      },
      {
        name: tr(
          `Baja Balok (${bajaBalokTotal.toLocaleString(dateLocale)}/hr)`,
          `型钢（${bajaBalokTotal.toLocaleString(dateLocale)}/日）`
        ),
        shortName: tr('Baja Balok', '型钢'),
        actual: totalBalok,
        target: bajaBalokTotal,
        pct: totalBalokPct,
        hasTarget: bajaBalokTotal > 0,
        met: bajaBalokTotal <= 0 || totalBalok >= bajaBalokTotal,
        belowHalf: bajaBalokTotal > 0 && totalBalokPct < 50,
        unitLabel: tr('btg', '支'),
        extraNote: resolvedTargets.isPerShiftConfigured
          ? tr(
              `Per shift — P: ${resolvedTargets.shiftBalok.pagi.toLocaleString(dateLocale)} · S: ${resolvedTargets.shiftBalok.sore.toLocaleString(dateLocale)} · M: ${resolvedTargets.shiftBalok.malam.toLocaleString(dateLocale)}`,
              `按班次 — 早: ${resolvedTargets.shiftBalok.pagi.toLocaleString(dateLocale)} · 中: ${resolvedTargets.shiftBalok.sore.toLocaleString(dateLocale)} · 夜: ${resolvedTargets.shiftBalok.malam.toLocaleString(dateLocale)}`
            )
          : tr(
              `Target per grup (÷3): ${bajaBalokPerGroup.toLocaleString(dateLocale)} btg`,
              `每组目标 (÷3)：${bajaBalokPerGroup.toLocaleString(dateLocale)} 支`
            ),
      },
      {
        name: tr(
          `Baja Bulat (${bajaBulatTotal.toLocaleString(dateLocale)}/hr)`,
          `圆钢（${bajaBulatTotal.toLocaleString(dateLocale)}/日）`
        ),
        shortName: tr('Baja Bulat', '圆钢'),
        actual: totalBulat,
        target: bajaBulatTotal,
        pct: totalBulatPct,
        hasTarget: bajaBulatTotal > 0,
        met: bajaBulatTotal <= 0 || totalBulat >= bajaBulatTotal,
        belowHalf: bajaBulatTotal > 0 && totalBulatPct < 50,
        unitLabel: tr('btg', '支'),
        extraNote: resolvedTargets.isPerShiftConfigured
          ? tr(
              `Per shift — P: ${resolvedTargets.shiftBulat.pagi.toLocaleString(dateLocale)} · S: ${resolvedTargets.shiftBulat.sore.toLocaleString(dateLocale)} · M: ${resolvedTargets.shiftBulat.malam.toLocaleString(dateLocale)}`,
              `按班次 — 早: ${resolvedTargets.shiftBulat.pagi.toLocaleString(dateLocale)} · 中: ${resolvedTargets.shiftBulat.sore.toLocaleString(dateLocale)} · 夜: ${resolvedTargets.shiftBulat.malam.toLocaleString(dateLocale)}`
            )
          : tr(
              `Target per grup (÷3): ${bajaBulatPerGroup.toLocaleString(dateLocale)} btg`,
              `每组目标 (÷3)：${bajaBulatPerGroup.toLocaleString(dateLocale)} 支`
            ),
      },
    ];

    const groupsMissingReason = groupRows.filter((r) => !r.overallMet && r.reasons.length === 0);

    return {
      hasStockpile,
      stockpileTotal,
      penerimaanTarget,
      totalPenerimaan,
      totalPenerimaanSharePct,
      totalPenerimaanTargetPct,
      totalExport,
      totalExportPct,
      totalBalok,
      totalBalokPct,
      totalBulat,
      totalBulatPct,
      overallBars,
      groupRows,
      allReasons,
      groupsMissingReason,
    };
  }, [currentStockpile, dayInspections, resolvedTargets, tr, dateLocale]);

  const groupChartData = useMemo(() => {
    const isPerShift = resolvedTargets.isPerShiftConfigured;
    const shiftShort = (sh: WorkShift) =>
      sh === 'PAGI'
        ? tr('Shift Pagi', '早班')
        : sh === 'SORE'
        ? tr('Shift Sore', '中班')
        : tr('Shift Malam', '夜班');

    const getShiftProductTarget = (
      mapObj: { pagi: number; sore: number; malam: number },
      sh: WorkShift
    ) => (sh === 'PAGI' ? mapObj.pagi : sh === 'SORE' ? mapObj.sore : mapObj.malam);

    return ORG_OPERATIONAL_GROUPS.map((grp) => {
      const row = analytics.groupRows.find((r) => r.group === grp)!;
      const isFilteredShift = selectedGroupShift !== 'ALL';

      const shiftIns = isFilteredShift
        ? dayInspections.filter(
            (ins) =>
              ins.groupUnit === grp &&
              (ins.shift || detectShiftFromDateTime(ins.inspectionDate)) === selectedGroupShift
          )
        : [];

      const actualPenerimaan = isFilteredShift
        ? shiftIns.reduce((acc, ins) => acc + (ins.dailyInspection?.penerimaan ?? 0), 0)
        : row.penerimaanActual;
      const actualExport = isFilteredShift
        ? shiftIns.reduce((acc, ins) => acc + (ins.dailyInspection?.bajaExport ?? 0), 0)
        : row.bajaExportActual;
      const actualBalok = isFilteredShift
        ? shiftIns
            .filter((ins) => ins.category === 'BAJA BALOK')
            .reduce((acc, ins) => acc + (ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0), 0)
        : row.bajaBalokActual;
      const actualBulat = isFilteredShift
        ? shiftIns
            .filter((ins) => ins.category === 'BAJA BULAT')
            .reduce((acc, ins) => acc + (ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0), 0)
        : row.bajaBulatActual;

      const shiftBadgeLabel = isFilteredShift
        ? shiftShort(selectedGroupShift)
        : row.shiftsWorked.length > 0
        ? row.shiftsWorked.map(shiftShort).join(' + ')
        : tr('Belum ada shift', '暂无班次数据');

      if (activeGroupChartMetric === 'penerimaan') {
        const shiftStk = isFilteredShift
          ? resolveShiftStockpileTarget(currentStockpile, selectedGroupShift)
          : {
              incomingBars: row.penerimaanStockpileBase,
              targetBars: row.penerimaanTarget,
              isPerShift: true,
            };
        const hasBase = shiftStk.incomingBars > 0 && shiftStk.targetBars > 0;
        const pct = hasBase ? roundPct(actualPenerimaan, shiftStk.incomingBars) : 0;
        const targetPct45 = hasBase ? roundPct(actualPenerimaan, shiftStk.targetBars) : 0;

        return {
          group: groupUnitLabel(grp),
          shiftLabel: shiftBadgeLabel,
          actual: actualPenerimaan,
          target: shiftStk.incomingBars,
          targetBars: shiftStk.targetBars,
          targetPct: 45,
          pct,
          hasTarget: hasBase,
          met: hasBase && actualPenerimaan >= shiftStk.targetBars,
          belowHalf: hasBase && targetPct45 < 50,
          extra: hasBase
            ? tr(
                `Target 45%: ${shiftStk.targetBars.toLocaleString(dateLocale)} btg (${shiftBadgeLabel})`,
                `目标 45%：${shiftStk.targetBars.toLocaleString(dateLocale)} 支（${shiftBadgeLabel}）`
              )
            : row.shiftsWorked.length === 0 && !isFilteredShift
            ? tr('Belum ada input shift grup ini', '该班组尚未录入班次数据')
            : tr('Menunggu input Stockpile shift Admin', '等待管理员录入班次料场数据'),
        };
      }

      if (activeGroupChartMetric === 'bajaExport') {
        const targetVal = isFilteredShift
          ? isPerShift
            ? getShiftProductTarget(resolvedTargets.shiftExport, selectedGroupShift)
            : resolvedTargets.bajaExportPerGroup
          : row.bajaExportTargetGroup;
        const pct = roundPct(actualExport, targetVal);
        return {
          group: groupUnitLabel(grp),
          shiftLabel: shiftBadgeLabel,
          actual: actualExport,
          target: targetVal,
          pct,
          hasTarget: targetVal > 0,
          met: targetVal <= 0 || actualExport >= targetVal,
          belowHalf: targetVal > 0 && pct < 50,
          extra: tr(
            `Target ${isPerShift ? shiftBadgeLabel : 'Grup'}: ${targetVal.toLocaleString(dateLocale)} btg`,
            `${isPerShift ? shiftBadgeLabel : '班组'}目标：${targetVal.toLocaleString(dateLocale)} 支`
          ),
        };
      }

      if (activeGroupChartMetric === 'bajaBalok') {
        const targetVal = isFilteredShift
          ? isPerShift
            ? getShiftProductTarget(resolvedTargets.shiftBalok, selectedGroupShift)
            : resolvedTargets.bajaBalokPerGroup
          : row.bajaBalokTargetGroup;
        const pct = roundPct(actualBalok, targetVal);
        return {
          group: groupUnitLabel(grp),
          shiftLabel: shiftBadgeLabel,
          actual: actualBalok,
          target: targetVal,
          pct,
          hasTarget: targetVal > 0,
          met: targetVal <= 0 || actualBalok >= targetVal,
          belowHalf: targetVal > 0 && pct < 50,
          extra: tr(
            `Target ${isPerShift ? shiftBadgeLabel : 'Grup'}: ${targetVal.toLocaleString(dateLocale)} btg`,
            `${isPerShift ? shiftBadgeLabel : '班组'}目标：${targetVal.toLocaleString(dateLocale)} 支`
          ),
        };
      }

      const targetVal = isFilteredShift
        ? isPerShift
          ? getShiftProductTarget(resolvedTargets.shiftBulat, selectedGroupShift)
          : resolvedTargets.bajaBulatPerGroup
        : row.bajaBulatTargetGroup;
      const pct = roundPct(actualBulat, targetVal);
      return {
        group: groupUnitLabel(grp),
        shiftLabel: shiftBadgeLabel,
        actual: actualBulat,
        target: targetVal,
        pct,
        hasTarget: targetVal > 0,
        met: targetVal <= 0 || actualBulat >= targetVal,
        belowHalf: targetVal > 0 && pct < 50,
        extra: tr(
          `Target ${isPerShift ? shiftBadgeLabel : 'Grup'}: ${targetVal.toLocaleString(dateLocale)} btg`,
          `${isPerShift ? shiftBadgeLabel : '班组'}目标：${targetVal.toLocaleString(dateLocale)} 支`
        ),
      };
    });
  }, [
    analytics,
    activeGroupChartMetric,
    selectedGroupShift,
    currentStockpile,
    dayInspections,
    resolvedTargets,
    tr,
    dateLocale,
    groupUnitLabel,
  ]);

  return (
    <div className="space-y-5">
      {/* Top Bar: Monitoring Date & Admin Target/Stockpile Configuration */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Date & Active Target Reference Card */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2563A6]">
                <Target className="w-3.5 h-3.5" />
                <span>{tr('Pemantauan Target Harian & Stockpile', '每日目标与料场监控')}</span>
              </div>
              <h3 className="font-display font-bold text-base text-[#102A43] mt-1">
                {resolvedTargets.isPerShiftConfigured
                  ? tr(
                      'Target Harian Per Shift (Pagi, Sore, Malam)',
                      '每日目标按三班设定（早班、中班、夜班）'
                    )
                  : tr(
                      'Target Harian Dibagi Per 3 Grup (GRUP A, B, C)',
                      '每日目标按 3 个班组均分（A、B、C 组）'
                    )}
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Calendar className="w-4 h-4 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || getTodayDateString())}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:border-[#2563A6]"
              />
            </div>
          </div>

          {/* Quick date chips */}
          {recentDates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 mr-1">
                {tr('Tanggal cepat:', '快捷日期：')}
              </span>
              {recentDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`px-2 py-1 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                    selectedDate === d
                      ? 'bg-[#102A43] text-white font-semibold'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}

          {/* Active Daily Targets & Per-Shift / Per-Group Info */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600">
                {resolvedTargets.isPerShiftConfigured
                  ? tr('Rincian Target Harian Per Shift (Admin)', '按班次每日目标明细（管理员）')
                  : tr('Pembagian Target Harian (÷ 3 Grup)', '每日目标均分 (÷ 3 班组)')}
              </span>
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  resolvedTargets.isConfiguredByAdmin
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {resolvedTargets.isConfiguredByAdmin
                  ? tr('Ditetapkan Admin', '管理员设定')
                  : tr('Default Sistem', '系统默认')}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">{tr('Penerimaan', '入库检验')}</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {tr('45% Stockpile', '料场 45%')}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {analytics.hasStockpile
                    ? `${analytics.penerimaanTarget.toLocaleString(dateLocale)} ${tr('btg', '支')}`
                    : tr('Menunggu input', '等待录入')}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">{tr('Baja Export', '出口钢材')}</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.isPerShiftConfigured
                    ? `P:${resolvedTargets.shiftExport.pagi} · S:${resolvedTargets.shiftExport.sore} · M:${resolvedTargets.shiftExport.malam}`
                    : `${resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)} ${tr('btg/grup', '支/组')}`}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">{tr('Baja Balok', '型钢')}</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaBalokTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.isPerShiftConfigured
                    ? `P:${resolvedTargets.shiftBalok.pagi} · S:${resolvedTargets.shiftBalok.sore} · M:${resolvedTargets.shiftBalok.malam}`
                    : `${resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)} ${tr('btg/grup', '支/组')}`}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">{tr('Baja Bulat', '圆钢')}</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaBulatTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.isPerShiftConfigured
                    ? `P:${resolvedTargets.shiftBulat.pagi} · S:${resolvedTargets.shiftBulat.sore} · M:${resolvedTargets.shiftBulat.malam}`
                    : `${resolvedTargets.bajaBulatPerGroup.toLocaleString(dateLocale)} ${tr('btg/grup', '支/组')}`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Admin Daily Target & Stockpile Incoming Input */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                <Database className="w-3.5 h-3.5" />
                <span>
                  {tr('Pengaturan Target Harian & Stockpile', '每日目标与料场配置')} ({selectedDate})
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  'Admin memasukkan target harian per shift (Pagi, Sore, Malam) untuk penerimaan stockpile (45%), Baja Export, Baja Balok, dan Baja Bulat. Total harian dihitung otomatis.',
                  '管理员按三班（早班、中班、夜班）录入料场入库（45%）、出口钢材、型钢与圆钢目标，当日总目标自动汇总。'
                )}
              </p>
            </div>
            {currentStockpile && currentStockpile.targetPenerimaanBars > 0 && (
              <div className="text-right shrink-0">
                <span className="inline-block px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-semibold">
                  {tr('Total Target 45%', '合计 45% 目标')}:{' '}
                  {currentStockpile.targetPenerimaanBars.toLocaleString(dateLocale)}{' '}
                  {tr('btg', '支')}
                </span>
              </div>
            )}
          </div>

          {canInputStockpile ? (
            <form onSubmit={handleSaveStockpile} className="space-y-3.5">
              {/* Unified Per-Shift Daily Target Form: Stockpile (45%), Export, Balok, Bulat */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#102A43]">
                    <Clock className="w-3.5 h-3.5 text-[#2563A6]" />
                    <span>
                      {tr(
                        'Target Harian per Shift: Stockpile (45%), Export, Balok & Bulat',
                        '各班次每日目标：料场入库 (45%)、出口、型钢与圆钢'
                      )}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600">
                    {tr('Total 3 Shift (100%):', '三班合计 (100%)：')}{' '}
                    <strong className="text-[#102A43]">
                      {shiftPreview.total.toLocaleString(dateLocale)}
                    </strong>{' '}
                    {tr('btg', '支')} · {tr('Target 45%:', '45% 目标：')}{' '}
                    <strong className="text-emerald-700">
                      {shiftPreview.totalTarget.toLocaleString(dateLocale)}
                    </strong>{' '}
                    {tr('btg', '支')}
                  </div>
                </div>

                {currentStockpile && !hasPerShiftProductTargets(currentStockpile) && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    {tr(
                      'Data lama belum dirinci per shift. Nilai Export, Balok & Bulat dibagi rata sebagai awal — silakan sesuaikan per shift lalu simpan.',
                      '历史记录未按班次细分。出口、型钢与圆钢已默认均分至三班，请按需调整后保存。'
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {STOCKPILE_SHIFT_SCHEDULE.map((shift) => {
                    const stkVal =
                      shift.key === 'pagi'
                        ? shiftPagiInput
                        : shift.key === 'sore'
                        ? shiftSoreInput
                        : shiftMalamInput;
                    const setStkVal =
                      shift.key === 'pagi'
                        ? setShiftPagiInput
                        : shift.key === 'sore'
                        ? setShiftSoreInput
                        : setShiftMalamInput;
                    const target45 =
                      shift.key === 'pagi'
                        ? shiftPreview.pagiTarget
                        : shift.key === 'sore'
                        ? shiftPreview.soreTarget
                        : shiftPreview.malamTarget;

                    const expVal =
                      shift.key === 'pagi'
                        ? shiftPagiExport
                        : shift.key === 'sore'
                        ? shiftSoreExport
                        : shiftMalamExport;
                    const setExpVal =
                      shift.key === 'pagi'
                        ? setShiftPagiExport
                        : shift.key === 'sore'
                        ? setShiftSoreExport
                        : setShiftMalamExport;

                    const blkVal =
                      shift.key === 'pagi'
                        ? shiftPagiBalok
                        : shift.key === 'sore'
                        ? shiftSoreBalok
                        : shiftMalamBalok;
                    const setBlkVal =
                      shift.key === 'pagi'
                        ? setShiftPagiBalok
                        : shift.key === 'sore'
                        ? setShiftSoreBalok
                        : setShiftMalamBalok;

                    const bltVal =
                      shift.key === 'pagi'
                        ? shiftPagiBulat
                        : shift.key === 'sore'
                        ? shiftSoreBulat
                        : shiftMalamBulat;
                    const setBltVal =
                      shift.key === 'pagi'
                        ? setShiftPagiBulat
                        : shift.key === 'sore'
                        ? setShiftSoreBulat
                        : setShiftMalamBulat;

                    return (
                      <div
                        key={shift.key}
                        className="p-3 rounded-lg bg-white border border-slate-200 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-slate-100">
                          <span className="text-xs font-bold text-[#102A43]">
                            {tr(shift.labelId, shift.labelZh)}
                          </span>
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#2563A6]">
                            {shift.hours}
                          </span>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            {tr('Masuk Stockpile (btg)', '料场入库 (支)')}
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={stkVal}
                            onChange={(e) => setStkVal(e.target.value)}
                            placeholder="0"
                            className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#2563A6]"
                          />
                          <div className="text-[10px] text-[#2563A6] font-mono mt-0.5">
                            {tr('Target 45%:', '45% 目标：')}{' '}
                            <strong className="text-emerald-700">
                              {target45.toLocaleString(dateLocale)}
                            </strong>{' '}
                            {tr('btg', '支')}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2 pt-1 border-t border-slate-100">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                              {tr('Target Export (btg)', '出口钢材目标 (支)')}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={expVal}
                              onChange={(e) => setExpVal(e.target.value)}
                              placeholder="0"
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#2563A6]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                              {tr('Target Balok (btg)', '型钢目标 (支)')}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={blkVal}
                              onChange={(e) => setBlkVal(e.target.value)}
                              placeholder="0"
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#2563A6]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                              {tr('Target Bulat (btg)', '圆钢目标 (支)')}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={bltVal}
                              onChange={(e) => setBltVal(e.target.value)}
                              placeholder="0"
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#2563A6]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daily Auto-Summed Totals + Save Button */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-center">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500">
                    {tr('Total Export / Hari', '出口日合计')}
                  </div>
                  <div className="font-mono font-bold text-sm text-[#102A43] tabular-nums">
                    {shiftPreview.totalExport.toLocaleString(dateLocale)} {tr('btg', '支')}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500">
                    {tr('Total Balok / Hari', '型钢日合计')}
                  </div>
                  <div className="font-mono font-bold text-sm text-[#102A43] tabular-nums">
                    {shiftPreview.totalBalok.toLocaleString(dateLocale)} {tr('btg', '支')}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500">
                    {tr('Total Bulat / Hari', '圆钢日合计')}
                  </div>
                  <div className="font-mono font-bold text-sm text-[#102A43] tabular-nums">
                    {shiftPreview.totalBulat.toLocaleString(dateLocale)} {tr('btg', '支')}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingStockpile}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-xs font-semibold whitespace-nowrap min-h-[46px] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingStockpile ? tr('Menyimpan...', '保存中...') : tr('Simpan Target', '保存目标')}</span>
                </button>
              </div>

              <div>
                <input
                  type="text"
                  value={stockpileNotes}
                  onChange={(e) => setStockpileNotes(e.target.value)}
                  placeholder={tr(
                    'Catatan Admin terkait target harian atau sumber material stockpile (opsional)...',
                    '管理员关于每日目标或料场来料的备注（可选）...'
                  )}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6]"
                />
              </div>

              {stockpileMsg && (
                <div
                  className={`p-2.5 rounded-lg text-xs border ${
                    stockpileMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {stockpileMsg.text}
                </div>
              )}
              {currentStockpile && (
                <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    {tr('Terakhir diperbarui oleh', '最后更新人：')}{' '}
                    <strong>{currentStockpile.updatedByName}</strong>
                  </span>
                  <span className="font-mono">
                    · {tr('Total Export', '出口合计')} {resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} ·{' '}
                    {tr('Balok', '型钢')} {resolvedTargets.bajaBalokTotal.toLocaleString(dateLocale)} ·{' '}
                    {tr('Bulat', '圆钢')} {resolvedTargets.bajaBulatTotal.toLocaleString(dateLocale)} {tr('btg', '支')}
                  </span>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-3">
              {/* Read-only 3-shift Stockpile & Product Targets breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {STOCKPILE_SHIFT_SCHEDULE.map((shift) => {
                  const incoming =
                    shift.key === 'pagi'
                      ? currentStockpile?.shiftPagiBars
                      : shift.key === 'sore'
                      ? currentStockpile?.shiftSoreBars
                      : currentStockpile?.shiftMalamBars;
                  const target45 =
                    shift.key === 'pagi'
                      ? currentStockpile?.targetShiftPagiBars
                      : shift.key === 'sore'
                      ? currentStockpile?.targetShiftSoreBars
                      : currentStockpile?.targetShiftMalamBars;
                  const expT = resolvedTargets.shiftExport[shift.key];
                  const blkT = resolvedTargets.shiftBalok[shift.key];
                  const bltT = resolvedTargets.shiftBulat[shift.key];
                  return (
                    <div
                      key={shift.key}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#102A43]">
                          {tr(shift.labelId, shift.labelZh)}
                        </span>
                        <span className="font-mono text-[10px] text-[#2563A6] font-semibold">
                          {shift.hours}
                        </span>
                      </div>
                      <div className="font-mono font-bold text-[#102A43] tabular-nums text-[11px]">
                        {typeof incoming === 'number'
                          ? `${tr('Stk', '入库')}: ${incoming.toLocaleString(dateLocale)} → ${(target45 ?? round2(incoming * 0.45)).toLocaleString(dateLocale)} ${tr('btg', '支')}`
                          : tr('Stockpile belum diinput', '料场尚未录入')}
                      </div>
                      <div className="pt-1 border-t border-slate-200/80 grid grid-cols-3 gap-1 font-mono text-[10px] tabular-nums">
                        <div>
                          <div className="text-slate-500">{tr('Export', '出口')}</div>
                          <div className="font-bold text-[#102A43]">{expT.toLocaleString(dateLocale)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">{tr('Balok', '型钢')}</div>
                          <div className="font-bold text-[#102A43]">{blkT.toLocaleString(dateLocale)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">{tr('Bulat', '圆钢')}</div>
                          <div className="font-bold text-[#102A43]">{bltT.toLocaleString(dateLocale)}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500">{tr('Total 3 Shift / Target 45%', '三班合计 / 45% 目标')}</div>
                  <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                    {currentStockpile && currentStockpile.totalIncomingBars > 0
                      ? `${currentStockpile.totalIncomingBars.toLocaleString(dateLocale)} → ${currentStockpile.targetPenerimaanBars.toLocaleString(dateLocale)} ${tr('btg', '支')}`
                      : tr('Belum diinput Admin', '管理员尚未录入')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{tr('Total Baja Export', '出口钢材合计')}</div>
                  <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                    {resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{tr('Total Baja Balok', '型钢合计')}</div>
                  <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                    {resolvedTargets.bajaBalokTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{tr('Total Baja Bulat', '圆钢合计')}</div>
                  <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                    {resolvedTargets.bajaBulatTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4 Summary Cards for Selected Date (Combined 3 Groups vs Admin Total Target) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {analytics.overallBars.map((item) => {
          const isRed = item.hasTarget && !item.met;
          const isGreen = item.hasTarget && item.met;
          return (
            <div
              key={item.shortName}
              className={`rounded-xl border p-4 transition-colors ${
                isRed
                  ? 'bg-red-50/70 border-red-300'
                  : isGreen
                  ? 'bg-emerald-50/60 border-emerald-300'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#102A43]">{item.name}</span>
                {item.hasTarget ? (
                  item.met ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{tr('Tercapai', '已达标')}</span>
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                        item.belowHalf
                          ? 'bg-red-700 text-white'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      <TrendingDown className="w-3 h-3" />
                      <span>
                        {item.belowHalf
                          ? tr('< 50% Target', '< 目标 50%')
                          : tr('Belum Target', '未达标')}
                      </span>
                    </span>
                  )
                ) : (
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600">
                    {tr('Menunggu Admin', '待管理员设置')}
                  </span>
                )}
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <div>
                  <span className="font-mono text-2xl font-bold text-[#102A43] tabular-nums">
                    {item.actual.toLocaleString(dateLocale)}
                  </span>
                  <span className="text-xs text-slate-500 ml-1">
                    / {item.hasTarget ? (item.denominator ?? item.target).toLocaleString(dateLocale) : '-'} {item.unitLabel}
                  </span>
                </div>
                <span
                  className={`font-mono text-lg font-extrabold tabular-nums ${
                    !item.hasTarget
                      ? 'text-slate-400'
                      : item.met
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {item.hasTarget ? `${item.pct}%` : '-'}
                </span>
              </div>

              {/* Progress bar */}
              <div className="mt-2.5 h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(0, item.pct))}%`,
                    backgroundColor: resolveBarColor(item.pct, item.hasTarget, item.targetPct ?? 100),
                  }}
                />
              </div>

              <div className="mt-2 text-[11px] text-slate-600 flex items-center justify-between gap-2">
                <span>
                  {item.extraNote
                    ? item.extraNote
                    : `${tr('Min. 50%', '最低 50%')}: ${round2(item.target / 2).toLocaleString(dateLocale)} ${item.unitLabel}`}
                </span>
                {item.hasTarget && !item.met && (
                  <span className="font-mono font-semibold text-red-700">
                    {tr('Kurang', '缺口')}{' '}
                    {round2(Math.max(0, item.target - item.actual)).toLocaleString(dateLocale)}{' '}
                    {tr('btg', '支')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 3D Pie Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Chart 1: Overall Target Percentage (3D Pie Charts) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-2">
                <PieChart className="w-4 h-4 text-[#2563A6]" />
                <span>
                  {tr('Grafik Lingkaran 3D Capaian Target Harian Gabungan', '综合每日目标达成率 3D 饼图')} ({selectedDate})
                </span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  'Berwarna HIJAU jika mencapai target, MERAH jika belum tercapai, dan merah gelap jika di bawah setengah target.',
                  '达到目标显示绿色，未达标显示红色，低于目标一半显示深红色。'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {analytics.overallBars.map((item) => (
              <PieChart3D
                key={item.shortName}
                label={item.shortName}
                pct={item.pct}
                actual={item.actual}
                denominator={item.denominator ?? item.target}
                unitLabel={item.unitLabel}
                hasTarget={item.hasTarget}
                met={item.met}
                belowHalf={item.belowHalf}
                targetPct={item.targetPct ?? 100}
                targetBars={item.targetPct === 45 ? item.target : undefined}
                badgeText={
                  !item.hasTarget
                    ? tr('Menunggu', '待设定')
                    : item.met
                    ? tr('Tercapai', '达标')
                    : tr('Kurang', '未达')
                }
                extraNote={item.extraNote}
                size="md"
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              {tr('Tercapai', '已达标')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              {tr('Belum Target', '未达标')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-800" />
              {tr('< 50% dari Target', '< 目标 50%')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-600 rounded" />
              {tr('Garis hijau = batas target 45% stockpile', '绿线 = 料场 45% 目标线')}
            </span>
          </div>
        </div>

        {/* Chart 2: Per-Group Comparison against Per-Shift Targets (3D Pie Charts) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div>
                <h4 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[#2563A6]" />
                  <span>
                    {tr(
                      'Grafik Lingkaran 3D Pencapaian Setiap Grup (Target Per Shift)',
                      '各班组达成率 3D 饼图（按班次目标）'
                    )}
                  </span>
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr(
                    'Menampilkan persentase capaian GRUP A, B, dan C terhadap target harian per shift masing-masing grup.',
                    '展示 A、B、C 三组相对于各自单班次目标的达成百分比。'
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedGroupShift}
                onChange={(e) => setSelectedGroupShift(e.target.value as 'ALL' | WorkShift)}
                aria-label={tr('Pilih filter shift grafik grup', '选择班组图表班次')}
                className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-[#102A43]"
              >
                <option value="ALL">{tr('Sesuai Shift Grup', '按班组实际班次')}</option>
                <option value="PAGI">{tr('Shift Pagi (08.00–16.00)', '早班 (08.00–16.00)')}</option>
                <option value="SORE">{tr('Shift Sore (16.00–24.00)', '中班 (16.00–24.00)')}</option>
                <option value="MALAM">{tr('Shift Malam (24.00–08.00)', '夜班 (24.00–08.00)')}</option>
              </select>
              <select
                value={activeGroupChartMetric}
                onChange={(e) => setActiveGroupChartMetric(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-slate-50 text-[#102A43]"
              >
                <option value="penerimaan">{tr('Penerimaan (45% Stockpile)', '入库检验（料场 45%）')}</option>
                <option value="bajaExport">{tr('Baja Export (Per Shift)', '出口钢材（按班次）')}</option>
                <option value="bajaBalok">{tr('Baja Balok (Per Shift)', '型钢（按班次）')}</option>
                <option value="bajaBulat">{tr('Baja Bulat (Per Shift)', '圆钢（按班次）')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-auto">
            {groupChartData.map((g: any) => (
              <PieChart3D
                key={g.group}
                label={g.group}
                subLabel={g.shiftLabel}
                pct={g.pct}
                actual={g.actual}
                denominator={g.target}
                unitLabel={tr('btg', '支')}
                hasTarget={g.hasTarget}
                met={g.met}
                belowHalf={g.belowHalf}
                targetPct={g.targetPct ?? 100}
                targetBars={g.targetBars}
                badgeText={
                  !g.hasTarget
                    ? tr('Kosong', '待录入')
                    : g.met
                    ? tr('Tercapai', '达标')
                    : tr('Kurang', '未达')
                }
                extraNote={g.extra}
                size="lg"
              />
            ))}
          </div>

          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
            {activeGroupChartMetric === 'penerimaan'
              ? tr(
                  'Rumus persentase per grup: (Hasil Penerimaan Grup ÷ Jumlah Penerimaan Stockpile Shift Grup) × 100%.',
                  '各组百分比公式：（班组入库检验数 ÷ 班组对应料场入库量）× 100%。'
                )
              : tr(
                  'Rumus persentase per grup: (Hasil Inspeksi Grup ÷ Target Shift Grup) × 100%.',
                  '各组百分比公式：（班组检验数 ÷ 班组对应班次目标）× 100%。'
                )}
          </div>
        </div>
      </div>

      {/* Group Comparison Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
          <div className="text-xs font-bold text-[#102A43]">
            {resolvedTargets.isPerShiftConfigured
              ? tr('Rekap Pencapaian Target Per Grup (Sesuai Target Shift Admin)', '各班组目标达成汇总（按管理员班次目标）')
              : tr('Rekap Pencapaian Target Per Grup (Target Harian ÷ 3)', '各班组目标达成汇总（每日目标 ÷ 3）')} — {selectedDate}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              {tr('Tercapai (≥ 100%)', '已达标 (≥ 100%)')}
            </span>
            <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              {tr('Tidak Mencapai Target (< 100%)', '未达标 (< 100%)')}
            </span>
            <span className="inline-flex items-center gap-1 text-red-800 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-red-700" />
              {tr('Di Bawah Setengah Target (< 50%)', '低于目标一半 (< 50%)')}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{tr('Grup', '班组')}</th>
                <th className="py-3 px-4">{tr('Penerimaan (45% Stockpile)', '入库检验（料场 45%）')}</th>
                <th className="py-3 px-4">
                  {resolvedTargets.isPerShiftConfigured
                    ? tr('Baja Export (Target Shift)', '出口钢材（班次目标）')
                    : tr(
                        `Baja Export (${resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)} btg/grup)`,
                        `出口钢材（${resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)} 支/组）`
                      )}
                </th>
                <th className="py-3 px-4">
                  {resolvedTargets.isPerShiftConfigured
                    ? tr('Baja Balok (Target Shift)', '型钢（班次目标）')
                    : tr(
                        `Baja Balok (${resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)} btg/grup)`,
                        `型钢（${resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)} 支/组）`
                      )}
                </th>
                <th className="py-3 px-4">
                  {resolvedTargets.isPerShiftConfigured
                    ? tr('Baja Bulat (Target Shift)', '圆钢（班次目标）')
                    : tr(
                        `Baja Bulat (${resolvedTargets.bajaBulatPerGroup.toLocaleString(dateLocale)} btg/grup)`,
                        `圆钢（${resolvedTargets.bajaBulatPerGroup.toLocaleString(dateLocale)} 支/组）`
                      )}
                </th>
                <th className="py-3 px-4">{tr('Status Target & Alasan Grup', '目标状态与班组说明')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {analytics.groupRows.map((row) => (
                <tr key={row.group} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-display font-bold text-[#102A43] whitespace-nowrap">
                    <div>{groupUnitLabel(row.group)}</div>
                    {row.shiftsWorked.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {row.shiftsWorked.map((sh) => (
                          <span
                            key={sh}
                            className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-sky-50 border border-sky-200 text-[#2563A6]"
                          >
                            {sh === 'PAGI'
                              ? tr('Pagi', '早班')
                              : sh === 'SORE'
                              ? tr('Sore', '中班')
                              : tr('Malam', '夜班')}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {row.penerimaanStockpileBase > 0 ? (
                      <div>
                        <span className="font-bold text-[#102A43]">
                          {row.penerimaanActual.toLocaleString(dateLocale)}
                        </span>{' '}
                        <span className="text-slate-500">
                          / {row.penerimaanStockpileBase.toLocaleString(dateLocale)} {tr('btg', '支')}
                        </span>
                        <div className="mt-0.5 flex flex-col gap-0.5">
                          <span
                            className={`font-bold ${
                              row.penerimaanMet ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {row.penerimaanSharePct}%{' '}
                            {row.penerimaanBelowHalf ? '(< 22.5%)' : ''}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {tr(
                              `Target 45% shift: ${row.penerimaanTarget.toLocaleString(dateLocale)} btg`,
                              `班次 45% 目标：${row.penerimaanTarget.toLocaleString(dateLocale)} 支`
                            )}
                          </span>
                        </div>
                      </div>
                    ) : analytics.hasStockpile ? (
                      <span className="text-slate-400">
                        {tr('Belum ada input shift', '暂无班次数据')}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        {row.penerimaanActual.toLocaleString(dateLocale)} {tr('btg (menunggu input Admin)', '支（待管理员录入）')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {row.shiftsWorked.length === 0 && resolvedTargets.isPerShiftConfigured ? (
                      <span className="text-slate-400">{tr('Belum ada input shift', '暂无班次数据')}</span>
                    ) : (
                      <>
                        <span className="font-bold text-[#102A43]">
                          {row.bajaExportActual.toLocaleString(dateLocale)}
                        </span>{' '}
                        <span className="text-slate-500">
                          / {row.bajaExportTargetGroup.toLocaleString(dateLocale)} {tr('btg', '支')}
                        </span>
                        <div
                          className={`font-bold mt-0.5 ${
                            row.bajaExportMet ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {row.bajaExportPct}% {row.bajaExportBelowHalf ? '(< 50%)' : ''}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {row.shiftsWorked.length === 0 && resolvedTargets.isPerShiftConfigured ? (
                      <span className="text-slate-400">{tr('Belum ada input shift', '暂无班次数据')}</span>
                    ) : (
                      <>
                        <span className="font-bold text-[#102A43]">
                          {row.bajaBalokActual.toLocaleString(dateLocale)}
                        </span>{' '}
                        <span className="text-slate-500">
                          / {row.bajaBalokTargetGroup.toLocaleString(dateLocale)} {tr('btg', '支')}
                        </span>
                        <div
                          className={`font-bold mt-0.5 ${
                            row.bajaBalokMet ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {row.bajaBalokPct}% {row.bajaBalokBelowHalf ? '(< 50%)' : ''}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {row.shiftsWorked.length === 0 && resolvedTargets.isPerShiftConfigured ? (
                      <span className="text-slate-400">{tr('Belum ada input shift', '暂无班次数据')}</span>
                    ) : (
                      <>
                        <span className="font-bold text-[#102A43]">
                          {row.bajaBulatActual.toLocaleString(dateLocale)}
                        </span>{' '}
                        <span className="text-slate-500">
                          / {row.bajaBulatTargetGroup.toLocaleString(dateLocale)} {tr('btg', '支')}
                        </span>
                        <div
                          className={`font-bold mt-0.5 ${
                            row.bajaBulatMet ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {row.bajaBulatPct}% {row.bajaBulatBelowHalf ? '(< 50%)' : ''}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {row.shiftsWorked.length === 0 && resolvedTargets.isPerShiftConfigured ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-600 font-semibold whitespace-nowrap">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{tr('Menunggu Input Shift', '等待班次录入')}</span>
                      </span>
                    ) : row.overallMet ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{tr('Semua Target Tercapai', '全部目标已达标')}</span>
                      </span>
                    ) : (
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-700 font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{tr('Ada Target Tidak Tercapai', '存在未达标项目')}</span>
                        </span>
                        {row.reasons.length > 0 ? (
                          <div className="text-[11px] text-slate-700 max-w-xs">
                            <strong>{tr('Alasan', '原因')}:</strong>{' '}
                            {row.reasons.map((r, idx) => (
                              <React.Fragment key={`${r.id}-${idx}`}>
                                {idx > 0 ? '; ' : ''}
                                <AutoText text={r.text} />
                              </React.Fragment>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-red-700 font-medium">
                            {tr(
                              'Wajib menyertakan alasan pada formulir inspeksi grup ini.',
                              '该班组须在检验表单中填写未达标原因。'
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reasons Summary List when Targets Missed */}
      {(analytics.allReasons.length > 0 || analytics.groupsMissingReason.length > 0) && (
        <div className="bg-red-50/70 border border-red-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-red-900 font-display font-bold text-sm">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <span>
              {tr('Catatan Alasan Grup Tidak Mencapai Target', '各班组未达标原因汇总')} ({selectedDate})
            </span>
          </div>

          {analytics.groupsMissingReason.length > 0 && (
            <div className="p-3 rounded-lg bg-white border border-red-300 text-xs text-red-800">
              <strong>
                {tr(
                  'Grup Belum Mencapai Target & Belum Ada Alasan Tercatat:',
                  '尚未达标且未填写原因的班组：'
                )}
              </strong>{' '}
              {analytics.groupsMissingReason.map((g) => groupUnitLabel(g.group)).join(', ')}.{' '}
              {tr(
                'Saat mengisi inspeksi harian, grup tersebut wajib menyertakan alasan mengapa target tidak tercapai.',
                '录入每日检验时，上述班组必须补充说明未达标原因。'
              )}
            </div>
          )}

          {analytics.allReasons.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analytics.allReasons.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-red-200 rounded-lg p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-[#102A43]">
                      {item.inspectionNumber} · {groupUnitLabel(item.group)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                        item.belowHalf ? 'bg-red-700 text-white' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {productCategoryLabel(item.category)}
                    </span>
                  </div>
                  {item.missedTargets.length > 0 && (
                    <div className="text-[11px] font-medium text-red-700">
                      {tr('Target Belum Tercapai', '未达标项目')}:{' '}
                      {item.missedTargets.map((mt, idx) => (
                        <React.Fragment key={idx}>
                          {idx > 0 ? ' | ' : ''}
                          <AutoText text={mt} />
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                  <div className="text-xs text-slate-700">
                    <strong>{tr('Alasan', '原因')}:</strong> <AutoText text={item.reason} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
