import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Database,
  Save,
  Target,
  TrendingDown,
  TrendingUp,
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
import { saveStockpileTarget } from '../lib/dbService';
import {
  DAILY_INSPECTION_TARGETS,
  ORG_OPERATIONAL_GROUPS,
  PENERIMAAN_STOCKPILE_TARGET_PCT,
  resolveDailyTargets,
  type InspectionGroupUnit,
  type InspectionRecord,
  type StockpileTarget,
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
  pct: number;
  hasTarget: boolean;
  met: boolean;
  belowHalf: boolean;
  unitLabel: string;
  extraNote?: string;
}

interface GroupPerformanceRow {
  group: InspectionGroupUnit;
  penerimaanActual: number;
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

function resolveBarColor(pct: number, hasTarget: boolean): string {
  if (!hasTarget) return '#94A3B8';
  if (pct >= 100) return '#10B981'; // Hijau: Mencapai target
  if (pct < 50) return '#B91C1C'; // Merah gelap: Di bawah setengah target (<50%)
  return '#EF4444'; // Merah: Tidak mencapai target (<100%)
}

export function InspectionTargetDashboard({
  inspections,
  stockpileTargets,
  canInputStockpile,
  onRefresh,
}: InspectionTargetDashboardProps) {
  const { profile } = useAuth();
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [stockpileInput, setStockpileInput] = useState('');
  const [targetExportInput, setTargetExportInput] = useState(String(DAILY_INSPECTION_TARGETS.bajaExport));
  const [targetBalokInput, setTargetBalokInput] = useState(String(DAILY_INSPECTION_TARGETS.bajaBalok));
  const [targetBulatInput, setTargetBulatInput] = useState(String(DAILY_INSPECTION_TARGETS.bajaBulat));
  const [stockpileNotes, setStockpileNotes] = useState('');
  const [savingStockpile, setSavingStockpile] = useState(false);
  const [stockpileMsg, setStockpileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeGroupChartMetric, setActiveGroupChartMetric] = useState<
    'penerimaan' | 'bajaExport' | 'bajaBalok' | 'bajaBulat'
  >('penerimaan');

  const currentStockpile = useMemo(
    () => stockpileTargets.find((s) => s.date === selectedDate) || null,
    [stockpileTargets, selectedDate]
  );

  const resolvedTargets = useMemo(
    () => resolveDailyTargets(currentStockpile),
    [currentStockpile]
  );

  useEffect(() => {
    if (currentStockpile) {
      setStockpileInput(
        currentStockpile.totalIncomingBars > 0 ? String(currentStockpile.totalIncomingBars) : ''
      );
      setTargetExportInput(
        String(
          typeof currentStockpile.targetBajaExport === 'number'
            ? currentStockpile.targetBajaExport
            : DAILY_INSPECTION_TARGETS.bajaExport
        )
      );
      setTargetBalokInput(
        String(
          typeof currentStockpile.targetBajaBalok === 'number'
            ? currentStockpile.targetBajaBalok
            : DAILY_INSPECTION_TARGETS.bajaBalok
        )
      );
      setTargetBulatInput(
        String(
          typeof currentStockpile.targetBajaBulat === 'number'
            ? currentStockpile.targetBajaBulat
            : DAILY_INSPECTION_TARGETS.bajaBulat
        )
      );
      setStockpileNotes(currentStockpile.notes || '');
    } else {
      setStockpileInput('');
      setTargetExportInput(String(DAILY_INSPECTION_TARGETS.bajaExport));
      setTargetBalokInput(String(DAILY_INSPECTION_TARGETS.bajaBalok));
      setTargetBulatInput(String(DAILY_INSPECTION_TARGETS.bajaBulat));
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

  const previewTarget45 = useMemo(() => {
    const num = Math.max(0, Number(stockpileInput) || 0);
    return round2(num * (PENERIMAAN_STOCKPILE_TARGET_PCT / 100));
  }, [stockpileInput]);

  const previewPerGroup = useMemo(() => {
    const exp = Math.max(0, Math.round(Number(targetExportInput) || 0));
    const blk = Math.max(0, Math.round(Number(targetBalokInput) || 0));
    const blt = Math.max(0, Math.round(Number(targetBulatInput) || 0));
    return {
      exportPerGroup: round2(exp / 3),
      balokPerGroup: round2(blk / 3),
      bulatPerGroup: round2(blt / 3),
    };
  }, [targetExportInput, targetBalokInput, targetBulatInput]);

  const handleSaveStockpile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canInputStockpile) return;
    const totalBars = Math.max(0, Math.round(Number(stockpileInput) || 0));
    const exportTotal = Math.max(0, Math.round(Number(targetExportInput) || 0));
    const balokTotal = Math.max(0, Math.round(Number(targetBalokInput) || 0));
    const bulatTotal = Math.max(0, Math.round(Number(targetBulatInput) || 0));

    if (totalBars <= 0 && exportTotal <= 0 && balokTotal <= 0 && bulatTotal <= 0) {
      setStockpileMsg({
        type: 'err',
        text: 'Masukkan minimal satu target harian atau jumlah batangan masuk stockpile lebih dari 0.',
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
          targetBajaExport: exportTotal,
          targetBajaBalok: balokTotal,
          targetBajaBulat: bulatTotal,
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
        text: `Target harian tanggal ${selectedDate} tersimpan. Pembagian per 3 grup: Baja Export ${round2(exportTotal / 3)} btg/grup, Baja Balok ${round2(balokTotal / 3)} btg/grup, Baja Bulat ${round2(bulatTotal / 3)} btg/grup.`,
      });
      await onRefresh();
    } catch (err: any) {
      setStockpileMsg({
        type: 'err',
        text: err?.message || 'Gagal menyimpan target harian & stockpile.',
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
        penerimaanActual: 0,
        penerimaanTarget,
        penerimaanSharePct: 0,
        penerimaanTargetPct: 0,
        penerimaanMet: hasStockpile ? false : null,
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

      totalPenerimaan += penerimaanVal;
      totalExport += exportVal;
      if (ins.category === 'BAJA BALOK') totalBalok += totalVal;
      if (ins.category === 'BAJA BULAT') totalBulat += totalVal;

      const grp = ins.groupUnit;
      if (grp && groupMap.has(grp)) {
        const row = groupMap.get(grp)!;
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
          group: ins.groupUnit || 'Belum Ditentukan',
          category: ins.category,
          reason: ins.targetEvaluation.shortfallReason || 'Belum ada keterangan alasan.',
          missedTargets: ins.targetEvaluation.missedTargets || [],
          belowHalf: Boolean(ins.targetEvaluation.hasBelowHalfTarget),
        });
      }
    });

    const groupRows: GroupPerformanceRow[] = ORG_OPERATIONAL_GROUPS.map((grp) => {
      const row = groupMap.get(grp)!;
      const pSharePct = stockpileTotal > 0 ? roundPct(row.penerimaanActual, stockpileTotal) : 0;
      const pTargetPct = hasStockpile ? roundPct(row.penerimaanActual, penerimaanTarget) : 0;
      const ePct = roundPct(row.bajaExportActual, bajaExportPerGroup);
      const blkPct = roundPct(row.bajaBalokActual, bajaBalokPerGroup);
      const bltPct = roundPct(row.bajaBulatActual, bajaBulatPerGroup);

      const pMet = hasStockpile ? row.penerimaanActual >= penerimaanTarget : null;
      const eMet = bajaExportPerGroup <= 0 || row.bajaExportActual >= bajaExportPerGroup;
      const blkMet = bajaBalokPerGroup <= 0 || row.bajaBalokActual >= bajaBalokPerGroup;
      const bltMet = bajaBulatPerGroup <= 0 || row.bajaBulatActual >= bajaBulatPerGroup;

      return {
        ...row,
        penerimaanSharePct: pSharePct,
        penerimaanTargetPct: pTargetPct,
        penerimaanMet: pMet,
        penerimaanBelowHalf: hasStockpile ? pTargetPct < 50 : false,
        bajaExportPct: ePct,
        bajaExportMet: eMet,
        bajaExportBelowHalf: bajaExportPerGroup > 0 && ePct < 50,
        bajaBalokPct: blkPct,
        bajaBalokMet: blkMet,
        bajaBalokBelowHalf: bajaBalokPerGroup > 0 && blkPct < 50,
        bajaBulatPct: bltPct,
        bajaBulatMet: bltMet,
        bajaBulatBelowHalf: bajaBulatPerGroup > 0 && bltPct < 50,
        overallMet: (pMet === null ? true : pMet) && eMet && blkMet && bltMet,
      };
    });

    const totalPenerimaanSharePct = stockpileTotal > 0 ? roundPct(totalPenerimaan, stockpileTotal) : 0;
    const totalPenerimaanTargetPct = hasStockpile ? roundPct(totalPenerimaan, penerimaanTarget) : 0;
    const totalExportPct = roundPct(totalExport, bajaExportTotal);
    const totalBalokPct = roundPct(totalBalok, bajaBalokTotal);
    const totalBulatPct = roundPct(totalBulat, bajaBulatTotal);

    const overallBars: TargetBarDatum[] = [
      {
        name: 'Penerimaan (45% Stockpile)',
        shortName: 'Penerimaan 45%',
        actual: totalPenerimaan,
        target: penerimaanTarget,
        pct: totalPenerimaanTargetPct,
        hasTarget: hasStockpile,
        met: hasStockpile && totalPenerimaan >= penerimaanTarget,
        belowHalf: hasStockpile && totalPenerimaanTargetPct < 50,
        unitLabel: 'btg',
        extraNote: hasStockpile
          ? `${totalPenerimaanSharePct}% dari ${stockpileTotal.toLocaleString('id-ID')} btg stockpile`
          : 'Menunggu input stockpile Admin',
      },
      {
        name: `Baja Export (${bajaExportTotal.toLocaleString('id-ID')}/hr)`,
        shortName: 'Baja Export',
        actual: totalExport,
        target: bajaExportTotal,
        pct: totalExportPct,
        hasTarget: bajaExportTotal > 0,
        met: bajaExportTotal <= 0 || totalExport >= bajaExportTotal,
        belowHalf: bajaExportTotal > 0 && totalExportPct < 50,
        unitLabel: 'btg',
        extraNote: `Target per grup (÷3): ${bajaExportPerGroup.toLocaleString('id-ID')} btg`,
      },
      {
        name: `Baja Balok (${bajaBalokTotal.toLocaleString('id-ID')}/hr)`,
        shortName: 'Baja Balok',
        actual: totalBalok,
        target: bajaBalokTotal,
        pct: totalBalokPct,
        hasTarget: bajaBalokTotal > 0,
        met: bajaBalokTotal <= 0 || totalBalok >= bajaBalokTotal,
        belowHalf: bajaBalokTotal > 0 && totalBalokPct < 50,
        unitLabel: 'btg',
        extraNote: `Target per grup (÷3): ${bajaBalokPerGroup.toLocaleString('id-ID')} btg`,
      },
      {
        name: `Baja Bulat (${bajaBulatTotal.toLocaleString('id-ID')}/hr)`,
        shortName: 'Baja Bulat',
        actual: totalBulat,
        target: bajaBulatTotal,
        pct: totalBulatPct,
        hasTarget: bajaBulatTotal > 0,
        met: bajaBulatTotal <= 0 || totalBulat >= bajaBulatTotal,
        belowHalf: bajaBulatTotal > 0 && totalBulatPct < 50,
        unitLabel: 'btg',
        extraNote: `Target per grup (÷3): ${bajaBulatPerGroup.toLocaleString('id-ID')} btg`,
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
  }, [currentStockpile, dayInspections, resolvedTargets]);

  const groupChartData = useMemo(() => {
    const {
      bajaExportPerGroup,
      bajaBalokPerGroup,
      bajaBulatPerGroup,
    } = resolvedTargets;

    return analytics.groupRows.map((row) => {
      if (activeGroupChartMetric === 'penerimaan') {
        return {
          group: row.group,
          actual: row.penerimaanActual,
          target: row.penerimaanTarget,
          pct: row.penerimaanTargetPct,
          hasTarget: analytics.hasStockpile,
          met: Boolean(row.penerimaanMet),
          belowHalf: row.penerimaanBelowHalf,
          extra: analytics.hasStockpile
            ? `${row.penerimaanSharePct}% dari Stockpile (Target 45%)`
            : 'Menunggu input Stockpile Admin',
        };
      }
      if (activeGroupChartMetric === 'bajaExport') {
        return {
          group: row.group,
          actual: row.bajaExportActual,
          target: bajaExportPerGroup,
          pct: row.bajaExportPct,
          hasTarget: bajaExportPerGroup > 0,
          met: row.bajaExportMet,
          belowHalf: row.bajaExportBelowHalf,
          extra: `Target Grup: ${bajaExportPerGroup.toLocaleString('id-ID')} btg/hr`,
        };
      }
      if (activeGroupChartMetric === 'bajaBalok') {
        return {
          group: row.group,
          actual: row.bajaBalokActual,
          target: bajaBalokPerGroup,
          pct: row.bajaBalokPct,
          hasTarget: bajaBalokPerGroup > 0,
          met: row.bajaBalokMet,
          belowHalf: row.bajaBalokBelowHalf,
          extra: `Target Grup: ${bajaBalokPerGroup.toLocaleString('id-ID')} btg/hr`,
        };
      }
      return {
        group: row.group,
        actual: row.bajaBulatActual,
        target: bajaBulatPerGroup,
        pct: row.bajaBulatPct,
        hasTarget: bajaBulatPerGroup > 0,
        met: row.bajaBulatMet,
        belowHalf: row.bajaBulatBelowHalf,
        extra: `Target Grup: ${bajaBulatPerGroup.toLocaleString('id-ID')} btg/hr`,
      };
    });
  }, [analytics, activeGroupChartMetric, resolvedTargets]);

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
                <span>Pemantauan Target Harian &amp; Stockpile</span>
              </div>
              <h3 className="font-display font-bold text-base text-[#102A43] mt-1">
                Target Harian Dibagi Per 3 Grup (GRUP A, B, C)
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
              <span className="text-[11px] text-slate-500 mr-1">Tanggal cepat:</span>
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

          {/* Active Daily Targets & Per-Group Split Info */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600">Pembagian Target Harian (÷ 3 Grup)</span>
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  resolvedTargets.isConfiguredByAdmin
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {resolvedTargets.isConfiguredByAdmin ? 'Ditetapkan Admin' : 'Default Sistem'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Penerimaan</div>
                <div className="font-mono font-bold text-[#102A43]">45% Stockpile</div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {analytics.hasStockpile
                    ? `${analytics.penerimaanTarget.toLocaleString('id-ID')} btg`
                    : 'Menunggu input'}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Baja Export</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaExportTotal.toLocaleString('id-ID')} btg/hr
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')} btg/grup
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Baja Balok</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaBalokTotal.toLocaleString('id-ID')} btg/hr
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.bajaBalokPerGroup.toLocaleString('id-ID')} btg/grup
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Baja Bulat</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaBulatTotal.toLocaleString('id-ID')} btg/hr
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.bajaBulatPerGroup.toLocaleString('id-ID')} btg/grup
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
                <span>Pengaturan Target Harian &amp; Stockpile ({selectedDate})</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Administrator menetapkan jumlah masuk stockpile (target 45%) serta target harian Baja Export, Balok, dan Bulat yang otomatis dibagi merata untuk 3 grup.
              </p>
            </div>
            {currentStockpile && currentStockpile.targetPenerimaanBars > 0 && (
              <div className="text-right shrink-0">
                <span className="inline-block px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-semibold">
                  Target 45%: {currentStockpile.targetPenerimaanBars.toLocaleString('id-ID')} btg
                </span>
              </div>
            )}
          </div>

          {canInputStockpile ? (
            <form onSubmit={handleSaveStockpile} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Masuk Stockpile (100%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={stockpileInput}
                    onChange={(e) => setStockpileInput(e.target.value)}
                    placeholder="Contoh: 1000"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[42px]"
                  />
                  <div className="text-[10px] text-[#2563A6] font-mono mt-1">
                    Target 45%: <strong>{previewTarget45.toLocaleString('id-ID')}</strong> btg
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Target Export / Hari *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={targetExportInput}
                    onChange={(e) => setTargetExportInput(e.target.value)}
                    placeholder="100"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[42px]"
                    required
                  />
                  <div className="text-[10px] text-slate-600 font-mono mt-1">
                    ÷ 3 Grup: <strong className="text-[#102A43]">{previewPerGroup.exportPerGroup.toLocaleString('id-ID')}</strong>/grup
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Target Balok / Hari *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={targetBalokInput}
                    onChange={(e) => setTargetBalokInput(e.target.value)}
                    placeholder="600"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[42px]"
                    required
                  />
                  <div className="text-[10px] text-slate-600 font-mono mt-1">
                    ÷ 3 Grup: <strong className="text-[#102A43]">{previewPerGroup.balokPerGroup.toLocaleString('id-ID')}</strong>/grup
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Target Bulat / Hari *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={targetBulatInput}
                    onChange={(e) => setTargetBulatInput(e.target.value)}
                    placeholder="200"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[42px]"
                    required
                  />
                  <div className="text-[10px] text-slate-600 font-mono mt-1">
                    ÷ 3 Grup: <strong className="text-[#102A43]">{previewPerGroup.bulatPerGroup.toLocaleString('id-ID')}</strong>/grup
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-1">
                  <button
                    type="submit"
                    disabled={savingStockpile}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-xs font-semibold whitespace-nowrap min-h-[42px] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingStockpile ? 'Menyimpan...' : 'Simpan Target'}</span>
                  </button>
                  <div className="text-[10px] text-transparent mt-1 select-none">-</div>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={stockpileNotes}
                  onChange={(e) => setStockpileNotes(e.target.value)}
                  placeholder="Catatan Admin terkait target harian atau sumber material stockpile (opsional)..."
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
                <div className="text-[11px] text-slate-500">
                  Terakhir diperbarui oleh <strong>{currentStockpile.updatedByName}</strong> · Stockpile:{' '}
                  <strong className="font-mono">{currentStockpile.totalIncomingBars.toLocaleString('id-ID')}</strong> btg · Export:{' '}
                  <strong className="font-mono">{resolvedTargets.bajaExportTotal}</strong> · Balok:{' '}
                  <strong className="font-mono">{resolvedTargets.bajaBalokTotal}</strong> · Bulat:{' '}
                  <strong className="font-mono">{resolvedTargets.bajaBulatTotal}</strong>
                </div>
              )}
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <div className="text-slate-500">Stockpile / Target 45%</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {currentStockpile && currentStockpile.totalIncomingBars > 0
                    ? `${currentStockpile.totalIncomingBars.toLocaleString('id-ID')} btg → ${currentStockpile.targetPenerimaanBars.toLocaleString('id-ID')} btg`
                    : 'Belum diinput Admin'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Baja Export (÷ 3 Grup)</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {resolvedTargets.bajaExportTotal.toLocaleString('id-ID')} btg ({resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')}/grup)
                </div>
              </div>
              <div>
                <div className="text-slate-500">Baja Balok (÷ 3 Grup)</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {resolvedTargets.bajaBalokTotal.toLocaleString('id-ID')} btg ({resolvedTargets.bajaBalokPerGroup.toLocaleString('id-ID')}/grup)
                </div>
              </div>
              <div>
                <div className="text-slate-500">Baja Bulat (÷ 3 Grup)</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {resolvedTargets.bajaBulatTotal.toLocaleString('id-ID')} btg ({resolvedTargets.bajaBulatPerGroup.toLocaleString('id-ID')}/grup)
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
                      <span>Tercapai</span>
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
                      <span>{item.belowHalf ? '< 50% Target' : 'Belum Target'}</span>
                    </span>
                  )
                ) : (
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600">
                    Menunggu Admin
                  </span>
                )}
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <div>
                  <span className="font-mono text-2xl font-bold text-[#102A43] tabular-nums">
                    {item.actual.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs text-slate-500 ml-1">
                    / {item.hasTarget ? item.target.toLocaleString('id-ID') : '-'} {item.unitLabel}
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
                    backgroundColor: resolveBarColor(item.pct, item.hasTarget),
                  }}
                />
              </div>

              <div className="mt-2 text-[11px] text-slate-600 flex items-center justify-between gap-2">
                <span>
                  {item.extraNote
                    ? item.extraNote
                    : `Min. 50%: ${round2(item.target / 2).toLocaleString('id-ID')} ${item.unitLabel}`}
                </span>
                {item.hasTarget && !item.met && (
                  <span className="font-mono font-semibold text-red-700">
                    Kurang {round2(Math.max(0, item.target - item.actual)).toLocaleString('id-ID')} btg
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Overall Target Percentage (Line Chart) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#2563A6]" />
                <span>Grafik Garis Capaian Target Harian Gabungan ({selectedDate})</span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Garis dan titik grafik berwarna <strong className="text-red-600">MERAH</strong> apabila belum mencapai target (100%), dan merah gelap pada titik &lt; 50% (setengah target).
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={analytics.overallBars}
                margin={{ top: 14, right: 20, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                  padding={{ left: 16, right: 16 }}
                />
                <YAxis
                  domain={[0, (dataMax: number) => Math.max(120, Math.ceil(dataMax / 20) * 20)]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip
                  formatter={(_val: any, _name: any, props: any) => {
                    const p = props?.payload as TargetBarDatum;
                    return [
                      `${p.pct}% (${p.actual.toLocaleString('id-ID')} / ${p.target.toLocaleString('id-ID')} btg)`,
                      p.met ? 'Tercapai' : p.belowHalf ? 'Di Bawah 50% Target' : 'Belum Target',
                    ];
                  }}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={100}
                  stroke="#059669"
                  strokeDasharray="4 4"
                  label={{ value: 'Target 100%', position: 'insideTopRight', fill: '#059669', fontSize: 10 }}
                />
                <ReferenceLine
                  y={50}
                  stroke="#DC2626"
                  strokeDasharray="3 3"
                  label={{ value: 'Min. 50%', position: 'insideBottomRight', fill: '#DC2626', fontSize: 10 }}
                />
                <Line
                  type="monotone"
                  dataKey="pct"
                  stroke={
                    analytics.overallBars.some((b) => b.hasTarget && !b.met)
                      ? '#EF4444'
                      : analytics.overallBars.some((b) => b.hasTarget)
                      ? '#10B981'
                      : '#94A3B8'
                  }
                  strokeWidth={3}
                  dot={(dotProps: any) => {
                    const { cx, cy, payload, index } = dotProps;
                    if (typeof cx !== 'number' || typeof cy !== 'number') return <g key={index} />;
                    const fill = resolveBarColor(payload.pct, payload.hasTarget);
                    return (
                      <circle
                        key={`overall-dot-${index}`}
                        cx={cx}
                        cy={cy}
                        r={6}
                        fill={fill}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    );
                  }}
                  activeDot={{ r: 8, stroke: '#102A43', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Per-Group Comparison against Divided-by-3 Targets (Line Chart) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#2563A6]" />
                <span>Grafik Garis Pencapaian Setiap Grup (Target ÷ 3)</span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Membandingkan capaian GRUP A, B, dan C terhadap jatah target masing-masing grup.
              </p>
            </div>
            <select
              value={activeGroupChartMetric}
              onChange={(e) => setActiveGroupChartMetric(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-slate-50 text-[#102A43]"
            >
              <option value="penerimaan">Penerimaan (45% Stockpile)</option>
              <option value="bajaExport">
                Baja Export ({resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')}/grup)
              </option>
              <option value="bajaBalok">
                Baja Balok ({resolvedTargets.bajaBalokPerGroup.toLocaleString('id-ID')}/grup)
              </option>
              <option value="bajaBulat">
                Baja Bulat ({resolvedTargets.bajaBulatPerGroup.toLocaleString('id-ID')}/grup)
              </option>
            </select>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={groupChartData}
                margin={{ top: 14, right: 20, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="group"
                  tick={{ fontSize: 12, fill: '#102A43', fontWeight: 700 }}
                  padding={{ left: 24, right: 24 }}
                />
                <YAxis
                  domain={[0, (dataMax: number) => Math.max(120, Math.ceil(dataMax / 20) * 20)]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip
                  formatter={(_val: any, _name: any, props: any) => {
                    const p = props?.payload;
                    return [
                      `${p.pct}% (${p.actual.toLocaleString('id-ID')} / ${p.target.toLocaleString('id-ID')} btg)`,
                      p.group,
                    ];
                  }}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={100}
                  stroke="#059669"
                  strokeDasharray="4 4"
                  label={{ value: 'Target 100%', position: 'insideTopRight', fill: '#059669', fontSize: 10 }}
                />
                <ReferenceLine
                  y={50}
                  stroke="#DC2626"
                  strokeDasharray="3 3"
                  label={{ value: 'Min. 50%', position: 'insideBottomRight', fill: '#DC2626', fontSize: 10 }}
                />
                <Line
                  type="monotone"
                  dataKey="pct"
                  stroke={
                    groupChartData.some((g) => g.hasTarget && !g.met)
                      ? '#EF4444'
                      : groupChartData.some((g) => g.hasTarget)
                      ? '#10B981'
                      : '#94A3B8'
                  }
                  strokeWidth={3}
                  dot={(dotProps: any) => {
                    const { cx, cy, payload, index } = dotProps;
                    if (typeof cx !== 'number' || typeof cy !== 'number') return <g key={index} />;
                    const fill = resolveBarColor(payload.pct, payload.hasTarget);
                    return (
                      <circle
                        key={`group-dot-${index}`}
                        cx={cx}
                        cy={cy}
                        r={6}
                        fill={fill}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    );
                  }}
                  activeDot={{ r: 8, stroke: '#102A43', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Group Comparison Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
          <div className="text-xs font-bold text-[#102A43]">
            Rekap Pencapaian Target Per Grup (Target Harian ÷ 3) — Tanggal {selectedDate}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Tercapai (&ge; 100%)
            </span>
            <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              Tidak Mencapai Target (&lt; 100%)
            </span>
            <span className="inline-flex items-center gap-1 text-red-800 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-red-700" />
              Di Bawah Setengah Target (&lt; 50%)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Grup</th>
                <th className="py-3 px-4">Penerimaan (45% Stockpile)</th>
                <th className="py-3 px-4">
                  Baja Export ({resolvedTargets.bajaExportPerGroup.toLocaleString('id-ID')} btg/grup)
                </th>
                <th className="py-3 px-4">
                  Baja Balok ({resolvedTargets.bajaBalokPerGroup.toLocaleString('id-ID')} btg/grup)
                </th>
                <th className="py-3 px-4">
                  Baja Bulat ({resolvedTargets.bajaBulatPerGroup.toLocaleString('id-ID')} btg/grup)
                </th>
                <th className="py-3 px-4">Status Target &amp; Alasan Grup</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {analytics.groupRows.map((row) => (
                <tr key={row.group} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-display font-bold text-[#102A43] whitespace-nowrap">
                    {row.group}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {analytics.hasStockpile ? (
                      <div>
                        <span className="font-bold text-[#102A43]">
                          {row.penerimaanActual.toLocaleString('id-ID')}
                        </span>{' '}
                        <span className="text-slate-500">
                          / {row.penerimaanTarget.toLocaleString('id-ID')} btg
                        </span>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span
                            className={`font-bold ${
                              row.penerimaanMet ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {row.penerimaanSharePct}% stockpile ({row.penerimaanTargetPct}% target)
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500">
                        {row.penerimaanActual.toLocaleString('id-ID')} btg (menunggu input Admin)
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    <span className="font-bold text-[#102A43]">
                      {row.bajaExportActual.toLocaleString('id-ID')}
                    </span>{' '}
                    <span className="text-slate-500">
                      / {row.bajaExportTargetGroup.toLocaleString('id-ID')} btg
                    </span>
                    <div
                      className={`font-bold mt-0.5 ${
                        row.bajaExportMet ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {row.bajaExportPct}% {row.bajaExportBelowHalf ? '(< 50%)' : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    <span className="font-bold text-[#102A43]">
                      {row.bajaBalokActual.toLocaleString('id-ID')}
                    </span>{' '}
                    <span className="text-slate-500">
                      / {row.bajaBalokTargetGroup.toLocaleString('id-ID')} btg
                    </span>
                    <div
                      className={`font-bold mt-0.5 ${
                        row.bajaBalokMet ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {row.bajaBalokPct}% {row.bajaBalokBelowHalf ? '(< 50%)' : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    <span className="font-bold text-[#102A43]">
                      {row.bajaBulatActual.toLocaleString('id-ID')}
                    </span>{' '}
                    <span className="text-slate-500">
                      / {row.bajaBulatTargetGroup.toLocaleString('id-ID')} btg
                    </span>
                    <div
                      className={`font-bold mt-0.5 ${
                        row.bajaBulatMet ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {row.bajaBulatPct}% {row.bajaBulatBelowHalf ? '(< 50%)' : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    {row.overallMet ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Semua Target Tercapai</span>
                      </span>
                    ) : (
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-700 font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Ada Target Tidak Tercapai</span>
                        </span>
                        {row.reasons.length > 0 ? (
                          <div className="text-[11px] text-slate-700 max-w-xs">
                            <strong>Alasan:</strong> {row.reasons.map((r) => r.text).join('; ')}
                          </div>
                        ) : (
                          <div className="text-[11px] text-red-700 font-medium">
                            Wajib menyertakan alasan pada formulir inspeksi grup ini.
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
            <span>Catatan Alasan Grup Tidak Mencapai Target ({selectedDate})</span>
          </div>

          {analytics.groupsMissingReason.length > 0 && (
            <div className="p-3 rounded-lg bg-white border border-red-300 text-xs text-red-800">
              <strong>Grup Belum Mencapai Target &amp; Belum Ada Alasan Tercatat:</strong>{' '}
              {analytics.groupsMissingReason.map((g) => g.group).join(', ')}. Saat mengisi inspeksi harian, grup tersebut wajib menyertakan alasan mengapa target tidak tercapai.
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
                      {item.inspectionNumber} · {item.group}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                        item.belowHalf ? 'bg-red-700 text-white' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {item.category}
                    </span>
                  </div>
                  {item.missedTargets.length > 0 && (
                    <div className="text-[11px] font-medium text-red-700">
                      Target Belum Tercapai: {item.missedTargets.join(' | ')}
                    </div>
                  )}
                  <div className="text-xs text-slate-700">
                    <strong>Alasan:</strong> {item.reason}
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
