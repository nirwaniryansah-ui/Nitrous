import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eraser,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  ATTENDANCE_BOTTOM_WARNINGS,
  ATTENDANCE_GROUPS,
  ATTENDANCE_LEGEND_PAIRS,
  getEffectiveCellStatus,
  type AttendanceDayInfo,
  type AttendanceGroup,
  type AttendanceRosterEntry,
} from '../lib/attendanceUtils';
import {
  TTRI_LOGO_PATH,
  getDefaultShiftLabel,
  getWeeklyAttendanceForm,
  mapPositionToBilingual,
  saveWeeklyAttendanceForm,
} from '../lib/attendanceFormsService';
import { exportWeeklyAttendanceToExcel } from '../lib/exportAttendanceFormsExcel';
import type {
  AttendanceStatusCode,
  OrgMember,
  WeeklyAttendanceCellEntry,
} from '../types/qmgp';

interface WeeklyAttendanceFormPanelProps {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  onSelectGroup: (g: AttendanceGroup) => void;
  days: AttendanceDayInfo[];
  members: AttendanceRosterEntry[];
  records: Record<string, AttendanceStatusCode>;
  allOrgMembers: OrgMember[];
  canEditGroup: boolean;
}

const ROWS_PER_PAGE = 10;

function formatDotDate(dateKey: string): string {
  return dateKey.replace(/-/g, '.');
}

function formatSlashDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[0]}/${Number(parts[1])}/${Number(parts[2])}`;
}

export function WeeklyAttendanceFormPanel({
  yearMonth,
  groupUnit,
  onSelectGroup,
  days,
  members,
  records,
  allOrgMembers,
  canEditGroup,
}: WeeklyAttendanceFormPanelProps) {
  const { profile } = useAuth();
  const { tr } = useLanguage();

  const [windowDays, setWindowDays] = useState<7 | 8>(8);
  const [startDate, setStartDate] = useState<string>('');
  const [editMode, setEditMode] = useState(false);

  const [companyLabel, setCompanyLabel] = useState('TTRI');
  const [departmentLabel, setDepartmentLabel] = useState('QUALITY MANAGEMENT 质量管理部');
  const [divisionLabel, setDivisionLabel] = useState('INSPEKSI BILLET 钢坯检验科');
  const [periodLabel, setPeriodLabel] = useState('');
  const [pjSignatureName, setPjSignatureName] = useState('');
  const [spvSignatureName, setSpvSignatureName] = useState('');
  const [redDateToggles, setRedDateToggles] = useState<Record<string, boolean>>({});
  const [jobOverrides, setJobOverrides] = useState<Record<string, string>>({});
  const [shiftOverrides, setShiftOverrides] = useState<Record<string, string>>({});
  const [remarksByMember, setRemarksByMember] = useState<Record<string, string>>({});
  const [cells, setCells] = useState<Record<string, WeeklyAttendanceCellEntry>>({});

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Build weekly presets aligned with Absensi Bulanan cycle days
  const weekPresets = useMemo(() => {
    if (days.length === 0) return [];
    const presets: Array<{ label: string; startDate: string; endDate: string }> = [];
    for (let i = 0; i < days.length; i += 7) {
      const start = days[i];
      const end = days[Math.min(i + windowDays - 1, days.length - 1)];
      if (!start || !end) continue;
      presets.push({
        label: `Minggu ${presets.length + 1}`,
        startDate: start.dateKey,
        endDate: end.dateKey,
      });
    }
    return presets;
  }, [days, windowDays]);

  // Keep startDate valid inside active cycle days
  useEffect(() => {
    if (days.length === 0) return;
    const valid = days.some((d) => d.dateKey === startDate);
    if (!valid) {
      // Pick first Monday in cycle if available, otherwise first day
      const firstMonday = days.find((d) => d.dayOfWeek === 1);
      setStartDate((firstMonday || days[0]).dateKey);
    }
  }, [days, startDate]);

  // Active 7 or 8 day slice synced directly from Absensi Bulanan
  const weekDays = useMemo(() => {
    if (days.length === 0 || !startDate) return [];
    const idx = days.findIndex((d) => d.dateKey === startDate);
    if (idx < 0) return days.slice(0, windowDays);
    return days.slice(idx, idx + windowDays);
  }, [days, startDate, windowDays]);

  // Effective red-date map: synced from Absensi Bulanan (no auto Sunday on shift groups) + optional manual toggle
  const redDateMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    weekDays.forEach((d) => {
      if (Object.prototype.hasOwnProperty.call(redDateToggles, d.dateKey)) {
        map[d.dateKey] = Boolean(redDateToggles[d.dateKey]);
      } else {
        map[d.dateKey] = d.isRedDate;
      }
    });
    return map;
  }, [weekDays, redDateToggles]);

  const autoPeriodLabel = useMemo(() => {
    if (weekDays.length === 0) return '';
    return `${formatDotDate(weekDays[0].dateKey)}-${formatDotDate(weekDays[weekDays.length - 1].dateKey)}`;
  }, [weekDays]);

  // Auto default signer names from OrgMembers
  const defaultSigners = useMemo(() => {
    const groupPj = allOrgMembers.find(
      (m) =>
        m.groupUnit === groupUnit &&
        ['Foreman', 'Penanggung Jawab', 'Wakil Foreman', 'Wakil Penanggung Jawab'].includes(
          m.position
        )
    );
    const spv = allOrgMembers.find((m) => m.position === 'Supervisor');
    return {
      pj: groupPj?.fullName || '',
      spv: spv?.fullName || '',
    };
  }, [allOrgMembers, groupUnit]);

  const loadWeeklyForm = useCallback(async () => {
    if (!startDate || weekDays.length === 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const saved = await getWeeklyAttendanceForm(yearMonth, groupUnit, startDate, windowDays);
      if (saved) {
        setCompanyLabel(saved.companyLabel || 'TTRI');
        setDepartmentLabel(saved.departmentLabel || 'QUALITY MANAGEMENT 质量管理部');
        setDivisionLabel(saved.divisionLabel || 'INSPEKSI BILLET 钢坯检验科');
        setPeriodLabel(saved.periodLabel || autoPeriodLabel);
        setPjSignatureName(saved.pjSignatureName ?? defaultSigners.pj);
        setSpvSignatureName(saved.spvSignatureName ?? defaultSigners.spv);
        setRedDateToggles(saved.redDateToggles || {});
        setJobOverrides(saved.jobOverrides || {});
        setShiftOverrides(saved.shiftOverrides || {});
        setRemarksByMember(saved.remarksByMember || {});
        setCells(saved.cells || {});
      } else {
        setCompanyLabel('TTRI');
        setDepartmentLabel('QUALITY MANAGEMENT 质量管理部');
        setDivisionLabel('INSPEKSI BILLET 钢坯检验科');
        setPeriodLabel(autoPeriodLabel);
        setPjSignatureName(defaultSigners.pj);
        setSpvSignatureName(defaultSigners.spv);
        setRedDateToggles({});
        setJobOverrides({});
        setShiftOverrides({});
        setRemarksByMember({});
        setCells({});
      }
      setDirty(false);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat format absensi mingguan.', '加载周考勤表失败。'));
    } finally {
      setLoading(false);
    }
  }, [yearMonth, groupUnit, startDate, windowDays, weekDays.length, autoPeriodLabel, defaultSigners.pj, defaultSigners.spv, tr]);

  useEffect(() => {
    loadWeeklyForm();
  }, [loadWeeklyForm]);

  const updateCell = (memberId: string, dateKey: string, field: keyof WeeklyAttendanceCellEntry, value: string) => {
    const key = `${memberId}__${dateKey}`;
    setCells((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        [field]: value,
      },
    }));
    setDirty(true);
  };

  const handleToggleRedDate = (dateKey: string) => {
    if (!editMode || !canEditGroup) return;
    setRedDateToggles((prev) => ({
      ...prev,
      [dateKey]: !redDateMap[dateKey],
    }));
    setDirty(true);
  };

  const handleAutoFillFromMonthly = () => {
    const next: Record<string, WeeklyAttendanceCellEntry> = { ...cells };
    members.forEach((m) => {
      weekDays.forEach((day) => {
        const key = `${m.id}__${day.dateKey}`;
        const status = getEffectiveCellStatus(records, m.id, day);
        if (status === 'HADIR' || status === 'SPL' || status === 'HL' || status === 'HLM' || status === 'HM' || status === 'NEW') {
          next[key] = {
            mulai: day.hoursTop,
            selesai: day.hoursBottom,
            lembur: next[key]?.lembur || '',
          };
        } else {
          next[key] = {
            mulai: status,
            selesai: status,
            lembur: '',
          };
        }
      });
    });
    setCells(next);
    setDirty(true);
    setFeedback(
      tr(
        'Jam masuk & pulang berhasil diisi otomatis dari jadwal Absensi Bulanan. Kolom TTD tetap kosong untuk tanda tangan karyawan.',
        '已从月度考勤表自动填入上下班时间，签字栏保持空白供员工手签。'
      )
    );
  };

  const handleClearTimes = () => {
    setCells({});
    setDirty(true);
    setFeedback(
      tr(
        'Isi jam kerja dikosongkan. Anda dapat mencetak lembar absensi kosong untuk diisi manual di lapangan.',
        '已清空考勤时间，可直接打印空白表供现场手写。'
      )
    );
  };

  const handleSave = async () => {
    if (!profile || !canEditGroup || !startDate) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await saveWeeklyAttendanceForm(
        {
          yearMonth,
          groupUnit,
          startDate,
          windowDays,
          companyLabel,
          departmentLabel,
          divisionLabel,
          periodLabel: periodLabel || autoPeriodLabel,
          pjSignatureName,
          spvSignatureName,
          redDateToggles,
          jobOverrides,
          shiftOverrides,
          remarksByMember,
          cells,
        },
        { uid: profile.uid, name: profile.displayName }
      );
      setDirty(false);
      setEditMode(false);
      setFeedback(
        tr(
          `Format Absensi Mingguan ${groupUnit} (${periodLabel || autoPeriodLabel}) berhasil disimpan.`,
          `${groupUnit} 周考勤表（${periodLabel || autoPeriodLabel}）已保存。`
        )
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menyimpan absensi mingguan.', '保存周考勤表失败。'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await exportWeeklyAttendanceToExcel({
        groupUnit,
        days: weekDays,
        members,
        companyLabel,
        departmentLabel,
        divisionLabel,
        periodLabel: periodLabel || autoPeriodLabel,
        pjSignatureName,
        spvSignatureName,
        redDateMap,
        jobOverrides,
        shiftOverrides,
        remarksByMember,
        cells,
        rowsPerPage: ROWS_PER_PAGE,
      });
      setFeedback(
        tr(
          `Excel Absensi Lapangan Mingguan ${groupUnit} (dengan logo TTRI) berhasil diunduh.`,
          `${groupUnit} 周现场考勤表 Excel（含 TTRI 标志）已下载。`
        )
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengunduh Excel.', '导出 Excel 失败。'));
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Paginate 10 rows per printed page (matching reference screenshots 1-10, 11-16)
  const pages = useMemo(() => {
    if (members.length === 0) return [[] as AttendanceRosterEntry[]];
    const chunks: AttendanceRosterEntry[][] = [];
    for (let i = 0; i < members.length; i += ROWS_PER_PAGE) {
      chunks.push(members.slice(i, i + ROWS_PER_PAGE));
    }
    return chunks;
  }, [members]);

  return (
    <div className="space-y-4">
      {/* Control Toolbar (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h4 className="font-display font-bold text-sm sm:text-base text-[#102A43]">
              {tr('FORMAT ABSENSI MINGGUAN GRUP (TTD KARYAWAN)', '班组周现场考勤表（员工签字版）')}
            </h4>
            <p className="text-xs text-slate-500">
              {tr(
                'Tersinkronisasi otomatis dengan tanggal siklus & daftar karyawan Absensi Bulanan. Siap cetak (10 karyawan/halaman) & unduh Excel berlogo TTRI.',
                '自动同步月度考勤周期日期与班组名单。支持分页打印（每页10人）及导出带 TTRI 标志的 Excel。'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditGroup && !editMode && (
              <button
                type="button"
                onClick={() => setEditMode(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-xs font-semibold min-h-[38px] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{tr('Edit Format', '编辑表格')}</span>
              </button>
            )}

            {canEditGroup && editMode && (
              <>
                <button
                  type="button"
                  onClick={handleAutoFillFromMonthly}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-900 text-xs font-semibold min-h-[38px] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{tr('Isi Jam dari Bulanan', '同步月表时间')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearTimes}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold min-h-[38px] cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>{tr('Kosongkan', '清空时间')}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1d4f85] text-white text-xs font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? tr('Menyimpan...', '保存中...') : tr('Simpan Draft', '保存草稿')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditMode(false)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold min-h-[38px] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handlePrint}
              disabled={weekDays.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#102A43] text-xs font-semibold min-h-[38px] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tr('Cetak / PDF', '打印 / PDF')}</span>
            </button>

            <button
              type="button"
              disabled={exporting || weekDays.length === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? tr('Menyiapkan...', '导出中...') : tr('Unduh Excel', '导出 Excel')}</span>
            </button>

            <button
              type="button"
              onClick={loadWeeklyForm}
              disabled={loading || dirty}
              title={tr('Muat ulang', '刷新')}
              className="inline-flex items-center justify-center px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 min-h-[38px] disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Group + Week Picker Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {ATTENDANCE_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onSelectGroup(g)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  groupUnit === g
                    ? 'bg-amber-400 text-[#102A43]'
                    : 'text-slate-600 hover:text-[#102A43]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {([8, 7] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setWindowDays(d)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  windowDays === d
                    ? 'bg-[#102A43] text-white'
                    : 'text-slate-600 hover:text-[#102A43]'
                }`}
              >
                {d === 8 ? tr('8 Hari (Sen→Sen)', '8天（含次周一）') : tr('7 Hari', '7天')}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {weekPresets.map((p) => (
              <button
                key={p.startDate}
                type="button"
                onClick={() => setStartDate(p.startDate)}
                className={`px-2.5 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                  startDate === p.startDate
                    ? 'bg-[#2563A6] text-white border-[#2563A6]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {p.label} ({p.startDate.slice(5)})
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 ml-auto">
            <span className="font-semibold">{tr('Mulai:', '起始日期:')}</span>
            <select
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-mono text-[#102A43]"
            >
              {days.map((d) => (
                <option key={d.dateKey} value={d.dateKey}>
                  {d.dateKey} ({d.dayFullId})
                </option>
              ))}
            </select>
          </label>
        </div>

        {editMode && (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-slate-100 text-xs">
            <input
              value={companyLabel}
              onChange={(e) => { setCompanyLabel(e.target.value); setDirty(true); }}
              placeholder="PT 公司"
              className="px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
            <input
              value={departmentLabel}
              onChange={(e) => { setDepartmentLabel(e.target.value); setDirty(true); }}
              placeholder="DEPARTEMENT 部"
              className="px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
            <input
              value={divisionLabel}
              onChange={(e) => { setDivisionLabel(e.target.value); setDirty(true); }}
              placeholder="DIVISI 车间"
              className="px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
            <input
              value={periodLabel}
              onChange={(e) => { setPeriodLabel(e.target.value); setDirty(true); }}
              placeholder={autoPeriodLabel}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
            />
            <input
              value={pjSignatureName}
              onChange={(e) => { setPjSignatureName(e.target.value); setDirty(true); }}
              placeholder="Nama PJ Lapangan"
              className="px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
            <input
              value={spvSignatureName}
              onChange={(e) => { setSpvSignatureName(e.target.value); setDirty(true); }}
              placeholder="Nama SPV Divisi"
              className="px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
          </div>
        )}

        {editMode && (
          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            {tr(
              'Mode Edit Aktif: Klik header tanggal (mis. Jumat 2027/1/1) untuk menyalakan/mematikan warna Tanggal Merah di lembar cetak. Kolom TTD selalu dibiarkan kosong untuk tanda tangan basah.',
              '编辑模式已开启：点击日期表头可切换打印表格中的红色节假日底色；签字栏保持空白供手签。'
            )}
          </p>
        )}

        {feedback && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {feedback}
            </span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Printable / Preview Sheets (10 rows per page) */}
      <div className="space-y-6 overflow-x-auto pb-2 print:space-y-0 print:overflow-visible print:pb-0">
        {pages.map((chunk, pageIdx) => {
          const isLastPage = pageIdx === pages.length - 1;
          const startNo = pageIdx * ROWS_PER_PAGE + 1;
          return (
            <div
              key={pageIdx}
              className={`print-sheet bg-white border border-slate-300 shadow-sm p-3 min-w-[1180px] text-black print:border-0 print:shadow-none print:p-0 print:min-w-0 ${
                !isLastPage ? 'print-page-break' : ''
              }`}
              style={{ fontFamily: '"Times New Roman", Times, serif' }}
            >
              {/* Header with TTRI Logo */}
              <div className="relative flex items-center justify-center mb-1.5 min-h-[48px]">
                <img
                  src={TTRI_LOGO_PATH}
                  alt="Tsingjian Technology Research Indonesia"
                  className="h-11 w-auto object-contain absolute left-0 top-0"
                />
                <div className="text-center leading-tight">
                  <div className="text-[17px] font-bold tracking-wide">
                    ABSENSI LAPANGAN KARYAWAN
                  </div>
                  <div className="text-[14px] font-bold">员工现场考勤表</div>
                </div>
                <div className="no-print absolute right-0 top-1 text-[10px] font-sans font-semibold text-slate-500">
                  Hal {pageIdx + 1}/{pages.length} · {groupUnit}
                </div>
              </div>

              {/* Meta Row */}
              <div className="grid grid-cols-2 gap-x-8 text-[10.5px] font-bold mb-1 leading-snug">
                <div className="space-y-0.5">
                  <div>
                    PT 公司 <span className="ml-8">: {companyLabel}</span>
                  </div>
                  <div>
                    DEPARTEMENT 部 : {departmentLabel}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div>
                    DIVISI 车间 <span className="ml-6">: {divisionLabel} ({groupUnit})</span>
                  </div>
                  <div>
                    PERIODE 周期 <span className="ml-3">: {periodLabel || autoPeriodLabel}</span>
                  </div>
                </div>
              </div>

              {/* Main Weekly Sign-Off Table */}
              <table className="w-full border-collapse border border-black text-[9px] table-fixed">
                <thead>
                  <tr>
                    <th rowSpan={4} className="border border-black w-[28px] p-0.5 text-center font-bold leading-tight">
                      NO<br />序号
                    </th>
                    <th rowSpan={4} className="border border-black w-[60px] p-0.5 text-center font-bold leading-tight">
                      NO ID<br />工号
                    </th>
                    <th rowSpan={4} className="border border-black w-[108px] p-0.5 text-center font-bold leading-tight">
                      NAMA<br />姓名
                    </th>
                    <th rowSpan={4} className="border border-black w-[68px] p-0.5 text-center font-bold leading-tight">
                      Jabatan<br />岗位
                    </th>
                    <th rowSpan={4} className="border border-black w-[58px] p-0.5 text-center font-bold leading-tight">
                      Shift<br />倒班情况
                    </th>
                    {weekDays.map((day) => {
                      const isRed = Boolean(redDateMap[day.dateKey]);
                      return (
                        <th
                          key={`day_${day.dateKey}`}
                          colSpan={3}
                          onClick={() => handleToggleRedDate(day.dateKey)}
                          title={editMode ? tr('Klik untuk toggle Tanggal Merah', '点击切换红底节假日') : undefined}
                          className={`border border-black p-0.5 text-center font-bold ${
                            isRed ? 'bg-[#D99694]' : 'bg-white'
                          } ${editMode && canEditGroup ? 'cursor-pointer hover:opacity-80' : ''}`}
                        >
                          {day.dayFullZh} {day.dayFullId}
                        </th>
                      );
                    })}
                    <th rowSpan={4} className="border border-black w-[116px] p-1 text-center font-bold leading-tight text-[8.5px]">
                      KETERANGAN<br />
                      (ISI TANGGAL DAN WAKTU TERLAMBAT ATAU PULANG AWAL)
                    </th>
                  </tr>
                  <tr>
                    {weekDays.map((day) => {
                      const isRed = Boolean(redDateMap[day.dateKey]);
                      return (
                        <th
                          key={`date_${day.dateKey}`}
                          colSpan={3}
                          onClick={() => handleToggleRedDate(day.dateKey)}
                          className={`border border-black p-0.5 text-center font-bold text-[8.5px] ${
                            isRed ? 'bg-[#D99694]' : 'bg-white'
                          } ${editMode && canEditGroup ? 'cursor-pointer' : ''}`}
                        >
                          {formatSlashDate(day.dateKey)}
                        </th>
                      );
                    })}
                  </tr>
                  <tr>
                    {weekDays.map((day) => {
                      const isRed = Boolean(redDateMap[day.dateKey]);
                      return (
                        <React.Fragment key={`sub1_${day.dateKey}`}>
                          <th className={`border border-black w-[42px] py-1 px-0.5 text-center font-bold leading-tight text-[8px] ${isRed ? 'bg-[#D99694]' : ''}`}>
                            Mulai<br />上班
                          </th>
                          <th
                            rowSpan={2}
                            className={`border border-black w-[22px] p-0 text-center font-bold ${isRed ? 'bg-[#D99694]' : ''}`}
                          >
                            <div
                              className="mx-auto text-[6px] leading-[1.05] font-bold"
                              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                            >
                              JUMLAH JAM LEMBUR 加班(小时)
                            </div>
                          </th>
                          <th
                            rowSpan={2}
                            className={`border border-black w-[46px] p-0.5 text-center font-bold leading-tight text-[8px] ${isRed ? 'bg-[#D99694]' : ''}`}
                          >
                            TTD<br />签字
                          </th>
                        </React.Fragment>
                      );
                    })}
                  </tr>
                  <tr>
                    {weekDays.map((day) => {
                      const isRed = Boolean(redDateMap[day.dateKey]);
                      return (
                        <th
                          key={`sub2_${day.dateKey}`}
                          className={`border border-black py-1 px-0.5 text-center font-bold leading-tight text-[8px] ${isRed ? 'bg-[#D99694]' : ''}`}
                        >
                          Selesai<br />下班
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {chunk.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6 + weekDays.length * 3}
                        className="border border-black py-8 text-center text-slate-500 font-sans text-xs"
                      >
                        {tr(
                          `Belum ada karyawan di daftar ${groupUnit}. Tambahkan karyawan pada tab Absensi Bulanan terlebih dahulu.`,
                          `${groupUnit} 暂无人员名单，请先在月度考勤表中添加员工。`
                        )}
                      </td>
                    </tr>
                  ) : (
                    chunk.map((m, rIdx) => {
                      const posInfo = mapPositionToBilingual(m.position);
                      const jobVal = jobOverrides[m.id] ?? posInfo.stacked;
                      const shiftVal = shiftOverrides[m.id] ?? getDefaultShiftLabel(groupUnit);
                      const remVal = remarksByMember[m.id] ?? '';

                      return (
                        <React.Fragment key={m.id}>
                          <tr>
                            <td rowSpan={2} className="border border-black text-center font-medium text-[9px]">
                              {startNo + rIdx}
                            </td>
                            <td rowSpan={2} className="border border-black text-center font-medium text-[8.5px]">
                              {m.idCardNumber}
                            </td>
                            <td rowSpan={2} className="border border-black text-center font-bold text-[8.5px] px-0.5 break-words">
                              {m.fullName}
                            </td>
                            <td rowSpan={2} className="border border-black text-center text-[7.5px] leading-tight p-0.5 whitespace-pre-line">
                              {editMode && canEditGroup ? (
                                <textarea
                                  rows={2}
                                  value={jobVal}
                                  onChange={(e) => {
                                    setJobOverrides((p) => ({ ...p, [m.id]: e.target.value }));
                                    setDirty(true);
                                  }}
                                  className="w-full text-center text-[7.5px] leading-tight resize-none border border-sky-300 rounded px-0.5 bg-sky-50/40"
                                />
                              ) : (
                                jobVal
                              )}
                            </td>
                            <td rowSpan={2} className="border border-black text-center text-[7.5px] leading-tight p-0.5 whitespace-pre-line">
                              {editMode && canEditGroup ? (
                                <textarea
                                  rows={2}
                                  value={shiftVal}
                                  onChange={(e) => {
                                    setShiftOverrides((p) => ({ ...p, [m.id]: e.target.value }));
                                    setDirty(true);
                                  }}
                                  className="w-full text-center text-[7.5px] leading-tight resize-none border border-sky-300 rounded px-0.5 bg-sky-50/40"
                                />
                              ) : (
                                shiftVal
                              )}
                            </td>

                            {weekDays.map((day) => {
                              const isRed = Boolean(redDateMap[day.dateKey]);
                              const cellKey = `${m.id}__${day.dateKey}`;
                              const entry = cells[cellKey] || {};
                              return (
                                <React.Fragment key={`r1_${cellKey}`}>
                                  <td className={`border border-black h-[22px] text-center p-0 ${isRed ? 'bg-[#D99694]' : ''}`}>
                                    {editMode && canEditGroup ? (
                                      <input
                                        value={entry.mulai || ''}
                                        onChange={(e) => updateCell(m.id, day.dateKey, 'mulai', e.target.value)}
                                        className="w-full h-full text-center text-[8px] bg-transparent focus:bg-white outline-none"
                                      />
                                    ) : (
                                      <span className="text-[8px]">{entry.mulai || ''}</span>
                                    )}
                                  </td>
                                  <td rowSpan={2} className={`border border-black text-center p-0 ${isRed ? 'bg-[#D99694]' : ''}`}>
                                    {editMode && canEditGroup ? (
                                      <input
                                        value={entry.lembur || ''}
                                        onChange={(e) => updateCell(m.id, day.dateKey, 'lembur', e.target.value)}
                                        className="w-full h-full text-center text-[8px] bg-transparent focus:bg-white outline-none"
                                      />
                                    ) : (
                                      <span className="text-[8px]">{entry.lembur || ''}</span>
                                    )}
                                  </td>
                                  <td rowSpan={2} className={`border border-black ${isRed ? 'bg-[#D99694]' : ''}`} />
                                </React.Fragment>
                              );
                            })}

                            <td rowSpan={2} className="border border-black p-0.5 text-center text-[8px] align-middle">
                              {editMode && canEditGroup ? (
                                <textarea
                                  rows={2}
                                  value={remVal}
                                  onChange={(e) => {
                                    setRemarksByMember((p) => ({ ...p, [m.id]: e.target.value }));
                                    setDirty(true);
                                  }}
                                  className="w-full h-full text-[8px] resize-none border border-sky-300 rounded px-0.5 bg-sky-50/40"
                                />
                              ) : (
                                remVal
                              )}
                            </td>
                          </tr>
                          <tr>
                            {weekDays.map((day) => {
                              const isRed = Boolean(redDateMap[day.dateKey]);
                              const cellKey = `${m.id}__${day.dateKey}`;
                              const entry = cells[cellKey] || {};
                              return (
                                <td
                                  key={`r2_${cellKey}`}
                                  className={`border border-black h-[22px] text-center p-0 ${isRed ? 'bg-[#D99694]' : ''}`}
                                >
                                  {editMode && canEditGroup ? (
                                    <input
                                      value={entry.selesai || ''}
                                      onChange={(e) => updateCell(m.id, day.dateKey, 'selesai', e.target.value)}
                                      className="w-full h-full text-center text-[8px] bg-transparent focus:bg-white outline-none"
                                    />
                                  ) : (
                                    <span className="text-[8px]">{entry.selesai || ''}</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        </React.Fragment>
                      );
                    })
                  )}

                  {/* Signature rows */}
                  <tr>
                    <td colSpan={5} className="border border-black py-1.5 px-1 text-center font-bold text-[8px] leading-tight">
                      TTD Penanggung Jawab Absensi Lapangan<br />
                      现场考勤负责人签字:
                      {pjSignatureName ? <div className="font-normal text-[7.5px] mt-0.5">({pjSignatureName})</div> : null}
                    </td>
                    {weekDays.map((d) => (
                      <td key={`sig_pj_${d.dateKey}`} colSpan={3} className="border border-black h-[32px]" />
                    ))}
                    <td className="border border-black" />
                  </tr>
                  <tr>
                    <td colSpan={5} className="border border-black py-1.5 px-1 text-center font-bold text-[8px] leading-tight">
                      TTD SPV Divisi<br />
                      车间主任签字:
                      {spvSignatureName ? <div className="font-normal text-[7.5px] mt-0.5">({spvSignatureName})</div> : null}
                    </td>
                    {weekDays.map((d) => (
                      <td key={`sig_spv_${d.dateKey}`} colSpan={3} className="border border-black h-[32px]" />
                    ))}
                    <td className="border border-black" />
                  </tr>
                </tbody>
              </table>

              {/* Legend + 5 Red Warning Notes on Final Page */}
              {isLastPage && (
                <div className="mt-1 space-y-1">
                  <table className="w-[460px] border-collapse border border-black text-[8px] font-bold">
                    <tbody>
                      {ATTENDANCE_LEGEND_PAIRS.map(([leftText, rightText], i) => (
                        <tr key={i}>
                          <td className="border border-black px-1.5 py-0.5 w-[55%]">{leftText}</td>
                          <td className="border border-black px-1.5 py-0.5 w-[45%]">{rightText}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="text-[8px] leading-snug text-[#DC2626] font-medium space-y-0.5">
                    {ATTENDANCE_BOTTOM_WARNINGS.map((line, idx) => (
                      <div key={idx}>{line}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
