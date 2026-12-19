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
import { useLanguage } from '../contexts/LanguageContext';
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
  const { tr, dateLocale, groupUnitLabel, productCategoryLabel } = useLanguage();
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
        text: tr(
          'Masukkan minimal satu target harian atau jumlah batangan masuk stockpile lebih dari 0.',
          '请至少输入一项大于 0 的每日目标或入库料场总支数。'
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
        text: tr(
          `Target harian tanggal ${selectedDate} tersimpan. Pembagian per 3 grup: Baja Export ${round2(exportTotal / 3)} btg/grup, Baja Balok ${round2(balokTotal / 3)} btg/grup, Baja Bulat ${round2(bulatTotal / 3)} btg/grup.`,
          `${selectedDate} 每日目标已保存。3 班组均分：出口钢材 ${round2(exportTotal / 3)} 支/组，型钢 ${round2(balokTotal / 3)} 支/组，圆钢 ${round2(bulatTotal / 3)} 支/组。`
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
          group: ins.groupUnit || tr('Belum Ditentukan', '未指定'),
          category: ins.category,
          reason: ins.targetEvaluation.shortfallReason || tr('Belum ada keterangan alasan.', '暂无未达标原因说明。'),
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
        name: tr('Penerimaan (45% Stockpile)', '入库检验（料场 45%）'),
        shortName: tr('Penerimaan 45%', '入库 45%'),
        actual: totalPenerimaan,
        target: penerimaanTarget,
        pct: totalPenerimaanTargetPct,
        hasTarget: hasStockpile,
        met: hasStockpile && totalPenerimaan >= penerimaanTarget,
        belowHalf: hasStockpile && totalPenerimaanTargetPct < 50,
        unitLabel: tr('btg', '支'),
        extraNote: hasStockpile
          ? tr(
              `${totalPenerimaanSharePct}% dari ${stockpileTotal.toLocaleString(dateLocale)} btg stockpile`,
              `占料场总入库 ${stockpileTotal.toLocaleString(dateLocale)} 支的 ${totalPenerimaanSharePct}%`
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
        extraNote: tr(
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
        extraNote: tr(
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
        extraNote: tr(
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
    const {
      bajaExportPerGroup,
      bajaBalokPerGroup,
      bajaBulatPerGroup,
    } = resolvedTargets;

    return analytics.groupRows.map((row) => {
      if (activeGroupChartMetric === 'penerimaan') {
        return {
          group: groupUnitLabel(row.group),
          actual: row.penerimaanActual,
          target: row.penerimaanTarget,
          pct: row.penerimaanTargetPct,
          hasTarget: analytics.hasStockpile,
          met: Boolean(row.penerimaanMet),
          belowHalf: row.penerimaanBelowHalf,
          extra: analytics.hasStockpile
            ? tr(
                `${row.penerimaanSharePct}% dari Stockpile (Target 45%)`,
                `占料场总入库的 ${row.penerimaanSharePct}%（目标 45%）`
              )
            : tr('Menunggu input Stockpile Admin', '等待管理员录入料场数据'),
        };
      }
      if (activeGroupChartMetric === 'bajaExport') {
        return {
          group: groupUnitLabel(row.group),
          actual: row.bajaExportActual,
          target: bajaExportPerGroup,
          pct: row.bajaExportPct,
          hasTarget: bajaExportPerGroup > 0,
          met: row.bajaExportMet,
          belowHalf: row.bajaExportBelowHalf,
          extra: tr(
            `Target Grup: ${bajaExportPerGroup.toLocaleString(dateLocale)} btg/hr`,
            `班组目标：${bajaExportPerGroup.toLocaleString(dateLocale)} 支/日`
          ),
        };
      }
      if (activeGroupChartMetric === 'bajaBalok') {
        return {
          group: groupUnitLabel(row.group),
          actual: row.bajaBalokActual,
          target: bajaBalokPerGroup,
          pct: row.bajaBalokPct,
          hasTarget: bajaBalokPerGroup > 0,
          met: row.bajaBalokMet,
          belowHalf: row.bajaBalokBelowHalf,
          extra: tr(
            `Target Grup: ${bajaBalokPerGroup.toLocaleString(dateLocale)} btg/hr`,
            `班组目标：${bajaBalokPerGroup.toLocaleString(dateLocale)} 支/日`
          ),
        };
      }
      return {
        group: groupUnitLabel(row.group),
        actual: row.bajaBulatActual,
        target: bajaBulatPerGroup,
        pct: row.bajaBulatPct,
        hasTarget: bajaBulatPerGroup > 0,
        met: row.bajaBulatMet,
        belowHalf: row.bajaBulatBelowHalf,
        extra: tr(
          `Target Grup: ${bajaBulatPerGroup.toLocaleString(dateLocale)} btg/hr`,
          `班组目标：${bajaBulatPerGroup.toLocaleString(dateLocale)} 支/日`
        ),
      };
    });
  }, [analytics, activeGroupChartMetric, resolvedTargets, tr, dateLocale, groupUnitLabel]);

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
                {tr(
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

          {/* Active Daily Targets & Per-Group Split Info */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600">
                {tr('Pembagian Target Harian (÷ 3 Grup)', '每日目标均分 (÷ 3 班组)')}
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
                  {resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)} {tr('btg/grup', '支/组')}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">{tr('Baja Balok', '型钢')}</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaBalokTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)} {tr('btg/grup', '支/组')}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">{tr('Baja Bulat', '圆钢')}</div>
                <div className="font-mono font-bold text-[#102A43]">
                  {resolvedTargets.bajaBulatTotal.toLocaleString(dateLocale)} {tr('btg/hr', '支/日')}
                </div>
                <div className="font-mono text-[10px] font-semibold text-[#2563A6] mt-0.5">
                  {resolvedTargets.bajaBulatPerGroup.toLocaleString(dateLocale)} {tr('btg/grup', '支/组')}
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
                  'Administrator menetapkan jumlah masuk stockpile (target 45%) serta target harian Baja Export, Balok, dan Bulat yang otomatis dibagi merata untuk 3 grup.',
                  '管理员设定料场入库总量（目标 45%）以及出口钢材、型钢与圆钢每日目标，系统自动均分至 3 个班组。'
                )}
              </p>
            </div>
            {currentStockpile && currentStockpile.targetPenerimaanBars > 0 && (
              <div className="text-right shrink-0">
                <span className="inline-block px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-semibold">
                  {tr('Target 45%', '45% 目标')}: {currentStockpile.targetPenerimaanBars.toLocaleString(dateLocale)}{' '}
                  {tr('btg', '支')}
                </span>
              </div>
            )}
          </div>

          {canInputStockpile ? (
            <form onSubmit={handleSaveStockpile} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {tr('Masuk Stockpile (100%)', '料场入库总量 (100%)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={stockpileInput}
                    onChange={(e) => setStockpileInput(e.target.value)}
                    placeholder={tr('Contoh: 1000', '示例：1000')}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[42px]"
                  />
                  <div className="text-[10px] text-[#2563A6] font-mono mt-1">
                    {tr('Target 45%', '45% 目标')}:{' '}
                    <strong>{previewTarget45.toLocaleString(dateLocale)}</strong> {tr('btg', '支')}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {tr('Target Export / Hari *', '出口钢材日目标 *')}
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
                    {tr('÷ 3 Grup:', '÷ 3 组：')}{' '}
                    <strong className="text-[#102A43]">
                      {previewPerGroup.exportPerGroup.toLocaleString(dateLocale)}
                    </strong>
                    {tr('/grup', '/组')}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {tr('Target Balok / Hari *', '型钢日目标 *')}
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
                    {tr('÷ 3 Grup:', '÷ 3 组：')}{' '}
                    <strong className="text-[#102A43]">
                      {previewPerGroup.balokPerGroup.toLocaleString(dateLocale)}
                    </strong>
                    {tr('/grup', '/组')}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {tr('Target Bulat / Hari *', '圆钢日目标 *')}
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
                    {tr('÷ 3 Grup:', '÷ 3 组：')}{' '}
                    <strong className="text-[#102A43]">
                      {previewPerGroup.bulatPerGroup.toLocaleString(dateLocale)}
                    </strong>
                    {tr('/grup', '/组')}
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-1">
                  <button
                    type="submit"
                    disabled={savingStockpile}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-xs font-semibold whitespace-nowrap min-h-[42px] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingStockpile ? tr('Menyimpan...', '保存中...') : tr('Simpan Target', '保存目标')}</span>
                  </button>
                  <div className="text-[10px] text-transparent mt-1 select-none">-</div>
                </div>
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
                <div className="text-[11px] text-slate-500">
                  {tr('Terakhir diperbarui oleh', '最后更新人：')}{' '}
                  <strong>{currentStockpile.updatedByName}</strong> · {tr('Stockpile', '料场')}:{' '}
                  <strong className="font-mono">
                    {currentStockpile.totalIncomingBars.toLocaleString(dateLocale)}
                  </strong>{' '}
                  {tr('btg', '支')} · {tr('Export', '出口')}:{' '}
                  <strong className="font-mono">{resolvedTargets.bajaExportTotal}</strong> ·{' '}
                  {tr('Balok', '型钢')}:{' '}
                  <strong className="font-mono">{resolvedTargets.bajaBalokTotal}</strong> ·{' '}
                  {tr('Bulat', '圆钢')}:{' '}
                  <strong className="font-mono">{resolvedTargets.bajaBulatTotal}</strong>
                </div>
              )}
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <div className="text-slate-500">{tr('Stockpile / Target 45%', '料场 / 45% 目标')}</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {currentStockpile && currentStockpile.totalIncomingBars > 0
                    ? `${currentStockpile.totalIncomingBars.toLocaleString(dateLocale)} → ${currentStockpile.targetPenerimaanBars.toLocaleString(dateLocale)} ${tr('btg', '支')}`
                    : tr('Belum diinput Admin', '管理员尚未录入')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{tr('Baja Export (÷ 3 Grup)', '出口钢材 (÷ 3 组)')}</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {resolvedTargets.bajaExportTotal.toLocaleString(dateLocale)} {tr('btg', '支')} (
                  {resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)}
                  {tr('/grup', '/组')})
                </div>
              </div>
              <div>
                <div className="text-slate-500">{tr('Baja Balok (÷ 3 Grup)', '型钢 (÷ 3 组)')}</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {resolvedTargets.bajaBalokTotal.toLocaleString(dateLocale)} {tr('btg', '支')} (
                  {resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)}
                  {tr('/grup', '/组')})
                </div>
              </div>
              <div>
                <div className="text-slate-500">{tr('Baja Bulat (÷ 3 Grup)', '圆钢 (÷ 3 组)')}</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5 tabular-nums">
                  {resolvedTargets.bajaBulatTotal.toLocaleString(dateLocale)} {tr('btg', '支')} (
                  {resolvedTargets.bajaBulatPerGroup.toLocaleString(dateLocale)}
                  {tr('/grup', '/组')})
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
                    / {item.hasTarget ? item.target.toLocaleString(dateLocale) : '-'} {item.unitLabel}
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

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Overall Target Percentage (Line Chart) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#2563A6]" />
                <span>
                  {tr('Grafik Garis Capaian Target Harian Gabungan', '综合每日目标达成率趋势图')} ({selectedDate})
                </span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  'Garis dan titik grafik berwarna MERAH apabila belum mencapai target (100%), dan merah gelap pada titik < 50% (setengah target).',
                  '未达目标 (100%) 时线条与节点呈红色；低于目标一半 (<50%) 时节点呈深红色。'
                )}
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
                      `${p.pct}% (${p.actual.toLocaleString(dateLocale)} / ${p.target.toLocaleString(dateLocale)} ${tr('btg', '支')})`,
                      p.met
                        ? tr('Tercapai', '已达标')
                        : p.belowHalf
                        ? tr('Di Bawah 50% Target', '低于目标 50%')
                        : tr('Belum Target', '未达标'),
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
                  label={{ value: tr('Target 100%', '目标 100%'), position: 'insideTopRight', fill: '#059669', fontSize: 10 }}
                />
                <ReferenceLine
                  y={50}
                  stroke="#DC2626"
                  strokeDasharray="3 3"
                  label={{ value: tr('Min. 50%', '最低 50%'), position: 'insideBottomRight', fill: '#DC2626', fontSize: 10 }}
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
                <span>
                  {tr(
                    'Grafik Garis Pencapaian Setiap Grup (Target ÷ 3)',
                    '各班组达成率趋势图（目标 ÷ 3）'
                  )}
                </span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  'Membandingkan capaian GRUP A, B, dan C terhadap jatah target masing-masing grup.',
                  '对比 A、B、C 三组各自目标的达成情况。'
                )}
              </p>
            </div>
            <select
              value={activeGroupChartMetric}
              onChange={(e) => setActiveGroupChartMetric(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-slate-50 text-[#102A43]"
            >
              <option value="penerimaan">{tr('Penerimaan (45% Stockpile)', '入库检验（料场 45%）')}</option>
              <option value="bajaExport">
                {tr(
                  `Baja Export (${resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)}/grup)`,
                  `出口钢材（${resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)}/组）`
                )}
              </option>
              <option value="bajaBalok">
                {tr(
                  `Baja Balok (${resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)}/grup)`,
                  `型钢（${resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)}/组）`
                )}
              </option>
              <option value="bajaBulat">
                {tr(
                  `Baja Bulat (${resolvedTargets.bajaBulatPerGroup.toLocaleString(dateLocale)}/grup)`,
                  `圆钢（${resolvedTargets.bajaBulatPerGroup.toLocaleString(dateLocale)}/组）`
                )}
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
                      `${p.pct}% (${p.actual.toLocaleString(dateLocale)} / ${p.target.toLocaleString(dateLocale)} ${tr('btg', '支')})`,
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
                  label={{ value: tr('Target 100%', '目标 100%'), position: 'insideTopRight', fill: '#059669', fontSize: 10 }}
                />
                <ReferenceLine
                  y={50}
                  stroke="#DC2626"
                  strokeDasharray="3 3"
                  label={{ value: tr('Min. 50%', '最低 50%'), position: 'insideBottomRight', fill: '#DC2626', fontSize: 10 }}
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
            {tr('Rekap Pencapaian Target Per Grup (Target Harian ÷ 3)', '各班组目标达成汇总（每日目标 ÷ 3）')} — {selectedDate}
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
                  {tr(
                    `Baja Export (${resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)} btg/grup)`,
                    `出口钢材（${resolvedTargets.bajaExportPerGroup.toLocaleString(dateLocale)} 支/组）`
                  )}
                </th>
                <th className="py-3 px-4">
                  {tr(
                    `Baja Balok (${resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)} btg/grup)`,
                    `型钢（${resolvedTargets.bajaBalokPerGroup.toLocaleString(dateLocale)} 支/组）`
                  )}
                </th>
                <th className="py-3 px-4">
                  {tr(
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
                    {groupUnitLabel(row.group)}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {analytics.hasStockpile ? (
                      <div>
                        <span className="font-bold text-[#102A43]">
                          {row.penerimaanActual.toLocaleString(dateLocale)}
                        </span>{' '}
                        <span className="text-slate-500">
                          / {row.penerimaanTarget.toLocaleString(dateLocale)} {tr('btg', '支')}
                        </span>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span
                            className={`font-bold ${
                              row.penerimaanMet ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {tr(
                              `${row.penerimaanSharePct}% stockpile (${row.penerimaanTargetPct}% target)`,
                              `占料场 ${row.penerimaanSharePct}%（目标达成 ${row.penerimaanTargetPct}%）`
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500">
                        {row.penerimaanActual.toLocaleString(dateLocale)} {tr('btg (menunggu input Admin)', '支（待管理员录入）')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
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
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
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
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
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
                  </td>
                  <td className="py-3 px-4">
                    {row.overallMet ? (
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
                            {row.reasons.map((r) => r.text).join('; ')}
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
                      {tr('Target Belum Tercapai', '未达标项目')}: {item.missedTargets.join(' | ')}
                    </div>
                  )}
                  <div className="text-xs text-slate-700">
                    <strong>{tr('Alasan', '原因')}:</strong> {item.reason}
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
