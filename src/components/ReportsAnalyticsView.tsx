import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  PRODUCT_CATEGORIES,
  getInspectionGroupPicLabel,
  type CapaRecord,
  type InspectionRecord,
  type NcrRecord,
  type OperationalCondition,
  type QualityDocument,
} from '../types/qmgp';

type ReportType =
  | 'daily_inspection'
  | 'weekly_quality'
  | 'monthly_quality'
  | 'ncr_report'
  | 'capa_report'
  | 'operational_delay'
  | 'product_analysis';

const REPORT_TYPES: Array<{ id: ReportType; label: string }> = [
  { id: 'daily_inspection', label: 'Daily Inspection Report' },
  { id: 'weekly_quality', label: 'Weekly Quality Report' },
  { id: 'monthly_quality', label: 'Monthly Quality Report' },
  { id: 'ncr_report', label: 'Laporan Prestasi & Pelanggaran Karyawan' },
  { id: 'capa_report', label: 'Evaluasi Tindak Lanjut Pelanggaran Lapangan' },
  { id: 'operational_delay', label: 'Operational Delay Report' },
  { id: 'product_analysis', label: 'Product Quality Analysis' },
];

interface ReportsAnalyticsViewProps {
  inspections: InspectionRecord[];
  operationalConditions: OperationalCondition[];
  ncrs: NcrRecord[];
  capas: CapaRecord[];
  documents: QualityDocument[];
}

export function ReportsAnalyticsView({
  inspections,
  operationalConditions,
  ncrs,
  capas,
  documents,
}: ReportsAnalyticsViewProps) {
  const { profile, getIdToken } = useAuth();
  const {
    tr,
    dateLocale,
    productCategoryLabel,
    groupUnitLabel,
    ncrStatusLabel,
    capaStatusLabel,
    weatherLabel,
    congestionLabel,
    areaAvailabilityLabel,
    operationalImpactLabel,
    locationLabel,
    violationTitle,
  } = useLanguage();
  const getReportTypeLabel = (id: ReportType): string => {
    switch (id) {
      case 'daily_inspection':
        return tr('Laporan Inspeksi Kualitas Harian', '每日质量检验报告');
      case 'weekly_quality':
        return tr('Laporan Kualitas Mingguan', '每周质量报告');
      case 'monthly_quality':
        return tr('Laporan Kualitas Bulanan', '每月质量报告');
      case 'ncr_report':
        return tr('Laporan Prestasi & Pelanggaran Karyawan', '员工表彰与违规报告');
      case 'capa_report':
        return tr('Evaluasi Tindak Lanjut Pelanggaran Lapangan', '现场违规整改跟进评估报告');
      case 'operational_delay':
        return tr('Laporan Keterlambatan Operasional', '运行延误报告');
      case 'product_analysis':
        return tr('Analisis Kualitas Produk', '产品质量分析');
    }
  };
  const [reportType, setReportType] = useState<ReportType>('daily_inspection');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [inspectorFilter, setInspectorFilter] = useState('ALL');
  const [aiNarrative, setAiNarrative] = useState<string | null>(null);
  const [generatingAi, setGeneratingAi] = useState(false);

  const inspectorOptions = useMemo(() => {
    const names = new Set<string>();
    inspections.forEach((i) => {
      const label = getInspectionGroupPicLabel(i);
      if (label && label !== '-') names.add(label);
    });
    return Array.from(names).sort();
  }, [inspections]);

  const filteredInspections = useMemo(() => {
    return inspections.filter((i) => {
      const d = (i.inspectionDate || '').slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (categoryFilter !== 'ALL' && i.category !== categoryFilter) return false;
      if (inspectorFilter !== 'ALL' && getInspectionGroupPicLabel(i) !== inspectorFilter)
        return false;
      return true;
    });
  }, [inspections, dateFrom, dateTo, categoryFilter, inspectorFilter]);

  const filteredOps = useMemo(() => {
    return operationalConditions.filter((o) => {
      const d = (o.recordedAt || '').slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [operationalConditions, dateFrom, dateTo]);

  const filteredNcrs = useMemo(() => {
    return ncrs.filter((n) => {
      const d = (n.targetDate || '').slice(0, 10);
      if (dateFrom && d && d < dateFrom) return false;
      if (dateTo && d && d > dateTo) return false;
      if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false;
      if (inspectorFilter !== 'ALL') {
        const matchesGroup = Boolean(n.groupUnit && inspectorFilter.startsWith(n.groupUnit));
        const matchesPerson = inspectorFilter
          .toLowerCase()
          .includes((n.responsiblePerson || '').toLowerCase());
        if (!matchesGroup && !matchesPerson) return false;
      }
      return true;
    });
  }, [ncrs, dateFrom, dateTo, categoryFilter, inspectorFilter]);

  const filteredCapas = useMemo(() => {
    return capas.filter((c) => {
      const d = (c.deadline || '').slice(0, 10);
      if (dateFrom && d && d < dateFrom) return false;
      if (dateTo && d && d > dateTo) return false;
      if (inspectorFilter !== 'ALL') {
        const matchesGroup = Boolean(c.capaNumber && inspectorFilter.startsWith(c.capaNumber));
        const matchesPic = inspectorFilter
          .toLowerCase()
          .includes((c.picName || '').toLowerCase());
        if (!matchesGroup && !matchesPic) return false;
      }
      return true;
    });
  }, [capas, dateFrom, dateTo, inspectorFilter]);

  const getIsoWeekKey = (dateStr: string): string => {
    const clean = (dateStr || '').slice(0, 10);
    const parsed = new Date(`${clean}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return 'Tidak Diketahui';
    const dayNum = parsed.getUTCDay() || 7;
    parsed.setUTCDate(parsed.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(parsed.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((parsed.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${parsed.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  };

  const buildPeriodicSummaryRows = (periodMode: 'weekly' | 'monthly') => {
    const grouped = new Map<
      string,
      {
        period: string;
        category: string;
        total: number;
        penerimaan: number;
        bajaExport: number;
        ok: number;
        ng: number;
        hold: number;
      }
    >();

    filteredInspections.forEach((i) => {
      const period =
        periodMode === 'weekly'
          ? getIsoWeekKey(i.inspectionDate)
          : (i.inspectionDate || '').slice(0, 7) || 'Tidak Diketahui';
      const key = `${period}__${i.category}`;
      const existing = grouped.get(key) || {
        period,
        category: i.category,
        total: 0,
        penerimaan: 0,
        bajaExport: 0,
        ok: 0,
        ng: 0,
        hold: 0,
      };
      existing.total += 1;
      existing.penerimaan += i.dailyInspection?.penerimaan ?? 0;
      existing.bajaExport += i.dailyInspection?.bajaExport ?? 0;
      if (i.evaluationStatus === 'OK') existing.ok += 1;
      if (i.evaluationStatus === 'NG') existing.ng += 1;
      if (i.evaluationStatus === 'HOLD') existing.hold += 1;
      grouped.set(key, existing);
    });

    return Array.from(grouped.values())
      .sort((a, b) => b.period.localeCompare(a.period) || a.category.localeCompare(b.category))
      .map((row) => {
        const rate = row.total > 0 ? ((row.ok / row.total) * 100).toFixed(1) : '0.0';
        return [
          row.period,
          row.category,
          String(row.total),
          String(row.penerimaan),
          String(row.bajaExport),
          String(row.ok),
          String(row.ng),
          String(row.hold),
          `${rate}%`,
        ];
      });
  };

  const tableModel = useMemo(() => {
    if (reportType === 'weekly_quality' || reportType === 'monthly_quality') {
      return {
        columns: [
          tr('Periode', '周期'),
          tr('Kategori', '类别'),
          tr('Total Inspeksi', '检验总数'),
          tr('Penerimaan', '入库检验'),
          tr('Baja Export', '出口钢材'),
          'OK',
          'NG',
          'HOLD',
          tr('Tingkat Lulus (%)', '合格率 (%)'),
        ],
        rows: buildPeriodicSummaryRows(reportType === 'weekly_quality' ? 'weekly' : 'monthly').map(
          (row) => [row[0], productCategoryLabel(row[1]), ...row.slice(2)]
        ),
      };
    }
    if (reportType === 'ncr_report') {
      return {
        columns: [
          tr('No. Laporan', '报告编号'),
          tr('Jenis', '类型'),
          tr('Karyawan', '员工'),
          tr('Grup', '班组'),
          tr('Judul', '标题'),
          tr('Klasifikasi', '分级'),
          tr('Tanggal', '日期'),
          tr('Status', '状态'),
        ],
        rows: filteredNcrs.map((n) => [
          n.ncrNumber,
          n.reportType === 'Prestasi' ? tr('Prestasi', '表彰') : tr('Pelanggaran', '违规'),
          n.responsiblePerson,
          n.groupUnit ? groupUnitLabel(n.groupUnit) : '-',
          n.productName,
          n.severity,
          n.targetDate,
          ncrStatusLabel(n.status),
        ]),
      };
    }
    if (reportType === 'capa_report') {
      return {
        columns: [
          tr('GRUB', '班组'),
          tr('No. Pelanggaran', '违规编号'),
          tr('Jenis Pelanggaran', '违规类别'),
          tr('Tindakan Pembinaan', '纠正措施'),
          tr('Pembina (PIC)', '负责人'),
          tr('Deadline', '截止日期'),
          tr('Status', '状态'),
        ],
        rows: filteredCapas.map((c) => [
          c.capaNumber === 'PIMPINAN & STAT'
            ? tr('PIMPINAN & STAT', '管理层与统计行政')
            : groupUnitLabel(c.capaNumber),
          c.ncrNumber,
          c.violationCategory ? violationTitle(c.violationCategory) : '-',
          c.correctiveAction.slice(0, 60),
          c.picName,
          c.deadline,
          capaStatusLabel(c.status),
        ]),
      };
    }
    if (reportType === 'operational_delay') {
      return {
        columns: [
          tr('Kode', '编号'),
          tr('Waktu', '时间'),
          tr('Lokasi', '区域'),
          tr('Cuaca', '天气'),
          tr('Pengiriman', '发货拥堵'),
          tr('Area', '检验场地'),
          tr('Dampak', '运行影响'),
          tr('Delay (mnt)', '延误（分钟）'),
        ],
        rows: filteredOps.map((o) => [
          o.conditionNumber,
          (o.recordedAt || '').replace('T', ' ').slice(0, 16),
          locationLabel(o.location),
          weatherLabel(o.weather),
          congestionLabel(o.deliveryCongestion),
          areaAvailabilityLabel(o.inspectionAreaAvailability),
          operationalImpactLabel(o.operationalImpact),
          String(o.delayMinutes),
        ]),
      };
    }
    if (reportType === 'product_analysis') {
      return {
        columns: [
          tr('Kategori', '产品类别'),
          tr('Total Inspeksi', '检验总数'),
          'OK',
          'NG',
          'HOLD',
          'PENDING',
          tr('Tingkat Lulus (%)', '合格率 (%)'),
        ],
        rows: PRODUCT_CATEGORIES.map((cat) => {
          const list = filteredInspections.filter((i) => i.category === cat);
          const ok = list.filter((i) => i.evaluationStatus === 'OK').length;
          const ng = list.filter((i) => i.evaluationStatus === 'NG').length;
          const hold = list.filter((i) => i.evaluationStatus === 'HOLD').length;
          const pending = list.filter((i) => i.evaluationStatus === 'PENDING').length;
          const rate = list.length > 0 ? ((ok / list.length) * 100).toFixed(1) : '0.0';
          return [
            productCategoryLabel(cat),
            String(list.length),
            String(ok),
            String(ng),
            String(hold),
            String(pending),
            `${rate}%`,
          ];
        }),
      };
    }
    return {
      columns: [
        tr('ID Inspeksi', '检验编号'),
        tr('Tanggal', '日期'),
        tr('Kategori', '产品类别'),
        tr('Status Target / Alasan', '目标状态 / 原因'),
        tr('Penerimaan', '入库检验'),
        tr('Baja Export', '出口钢材'),
        tr('Total Harian', '当日合计'),
        tr('Cacat (P/S/M)', '缺陷 (重/中/轻)'),
        tr('Penanggung Jawab Grup', '班组负责人'),
        tr('Status', '状态'),
      ],
      rows: filteredInspections.map((i) => [
        i.inspectionNumber,
        (i.inspectionDate || '').replace('T', ' ').slice(0, 16),
        productCategoryLabel(i.category),
        i.targetEvaluation
          ? i.targetEvaluation.targetMet
            ? tr('Tercapai', '已达标')
            : i.targetEvaluation.shortfallReason || tr('Belum Mencapai Target', '未达标')
          : '-',
        i.dailyInspection ? `${i.dailyInspection.penerimaan} ${i.unit || ''}` : '-',
        i.dailyInspection ? `${i.dailyInspection.bajaExport} ${i.unit || ''}` : '-',
        i.dailyInspection
          ? `${i.dailyInspection.totalHarian} ${i.unit || ''}`
          : `${i.quantity} ${i.unit || ''}`,
        i.defectSummary
          ? `${tr('P', '重')}:${i.defectSummary.tingkatParah} / ${tr('S', '中')}:${i.defectSummary.tingkatSedang} / ${tr('M', '轻')}:${i.defectSummary.tingkatMenengah}`
          : '-',
        getInspectionGroupPicLabel(i),
        i.evaluationStatus,
      ]),
    };
  }, [
    reportType,
    filteredInspections,
    filteredNcrs,
    filteredCapas,
    filteredOps,
    tr,
    productCategoryLabel,
    groupUnitLabel,
    ncrStatusLabel,
    capaStatusLabel,
    weatherLabel,
    congestionLabel,
    areaAvailabilityLabel,
    operationalImpactLabel,
    locationLabel,
    violationTitle,
  ]);

  const handleExportExcel = () => {
    const label = REPORT_TYPES.find((r) => r.id === reportType)?.label || 'Laporan';
    const ws = XLSX.utils.aoa_to_sheet([tableModel.columns, ...tableModel.rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'QM-GP Report');
    XLSX.writeFile(wb, `PT_TTRI_QMGP_${reportType}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportPdf = () => {
    const label = REPORT_TYPES.find((r) => r.id === reportType)?.label || 'Laporan';
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`PROFIL DIVISI QM-GP | PT. TTRI - ${label}`, 14, 16);
    doc.setFontSize(9);
    doc.text(
      `Dicetak oleh: ${profile?.displayName || 'Staff'} (${profile?.role || ''}) · Tanggal: ${new Date().toLocaleString(dateLocale)}`,
      14,
      23
    );
    autoTable(doc, {
      head: [tableModel.columns],
      body: tableModel.rows,
      startY: 28,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [16, 42, 67] },
    });
    doc.save(`PT_TTRI_QMGP_${reportType}_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const handleGenerateAiSummary = async () => {
    setGeneratingAi(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          taskType: 'quality_report',
          userRole: profile?.role,
          documents: documents.filter((d) => d.approvalStatus === 'Approved').slice(0, 5),
          payload: {
            reportCategory: reportType,
            totalRows: tableModel.rows.length,
            columns: tableModel.columns,
            sampleRows: tableModel.rows.slice(0, 35),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || tr('Gagal menyusun ringkasan AI', '生成 AI 摘要失败'));
      setAiNarrative(json.analysis);
    } catch (err: any) {
      setAiNarrative(`${tr('Gagal membuat ringkasan AI', '生成 AI 摘要失败')}: ${err?.message || ''}`);
    } finally {
      setGeneratingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            {tr('Laporan & Analitik Mutu QM-GP', 'QM-GP 质量报告与分析')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Ekspor PDF, Excel, cetak langsung, serta ringkasan eksekutif berbasis data aktual',
              '支持导出 PDF、Excel、直接打印及基于实际数据的管理层摘要'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAiSummary}
            disabled={generatingAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2563A6] text-[#2563A6] text-xs font-semibold hover:bg-sky-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {generatingAi
                ? tr('Menyusun...', '生成中...')
                : tr('Ringkasan AI', 'AI 摘要')}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-[#102A43] text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>{tr('Ekspor Excel', '导出 Excel')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1a3a5c] cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>{tr('Ekspor PDF', '导出 PDF')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{tr('Cetak', '打印')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
        <label className="block">
          <span className="block text-[11px] font-medium text-slate-500 mb-1">
            {tr('Jenis Laporan', '报表类型')}
          </span>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[40px]"
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {getReportTypeLabel(rt.id)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-[11px] font-medium text-slate-500 mb-1">
            {tr('Dari Tanggal', '开始日期')}
          </span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[40px]"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] font-medium text-slate-500 mb-1">
            {tr('Sampai Tanggal', '结束日期')}
          </span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[40px]"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] font-medium text-slate-500 mb-1">
            {tr('Kategori Produk', '产品类别')}
          </span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[40px]"
          >
            <option value="ALL">{tr('Semua Kategori', '全部类别')}</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {productCategoryLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-[11px] font-medium text-slate-500 mb-1">
            {tr('Penanggung Jawab Grup', '班组负责人')}
          </span>
          <select
            value={inspectorFilter}
            onChange={(e) => setInspectorFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[40px]"
          >
            <option value="ALL">{tr('Semua Grup / PJ', '全部班组 / 负责人')}</option>
            {inspectorOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {aiNarrative && (
        <div className="bg-white border border-[#2563A6]/40 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="font-display font-bold text-sm text-[#102A43]">
              {tr('Ringkasan Eksekutif Laporan (AI)', '报表管理层摘要 (AI)')}
            </div>
            <button
              type="button"
              onClick={() => setAiNarrative(null)}
              className="text-slate-400 hover:text-slate-600 no-print cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
            {aiNarrative}
          </div>
        </div>
      )}

      {/* Printable Report Header & Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">
              {tr('PT. TTRI · Quality Management Department (QM-GP)', 'PT. TTRI · 质量管理部 (QM-GP)')}
            </div>
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {getReportTypeLabel(reportType)}
            </h3>
          </div>
          <div className="text-xs font-mono text-slate-500">
            {tr('Total Baris', '总行数')}: {tableModel.rows.length}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                {tableModel.columns.map((col) => (
                  <th key={col} className="py-3 px-4 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tableModel.rows.length === 0 ? (
                <tr>
                  <td colSpan={tableModel.columns.length} className="py-12 text-center text-slate-500">
                    {tr(
                      'Tidak ada data laporan untuk filter yang dipilih.',
                      '当前筛选条件下暂无报表数据。'
                    )}
                  </td>
                </tr>
              ) : (
                tableModel.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2.5 px-4 text-slate-700 tabular-nums">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
