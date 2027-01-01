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
  type AttendanceDayInfo,
  type AttendanceGroup,
  type AttendanceRosterEntry,
} from '../lib/attendanceUtils';
import {
  TTRI_LOGO_PATH,
  composeMemberRemark,
  getDefaultShiftLabel,
  getWeeklyAttendanceForm,
  mapPositionToBilingual,
  resolveWeeklyCell,
  saveWeeklyAttendanceForm,
  type ResolvedWeeklyCell,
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
  const [blankMode, setBlankMode] = useState(false);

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
      setBlankMode(false);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat format absensi mingguan.', '加载周考勤表失败。'));
    } finally {
      setLoading(false);
    }
  }, [yearMonth, groupUnit, startDate, windowDays, weekDays.length, autoPeriodLabel, defaultSigners.pj, defaultSigners.spv, tr]);

  useEffect(() => {
    loadWeeklyForm();
  }, [loadWeeklyForm]);

  const updateCell = (
    memberId: string,
    dateKey: string,
    field: keyof WeeklyAttendanceCellEntry,
    value: string,
    fallback: ResolvedWeeklyCell
  ) => {
    const key = `${memberId}__${dateKey}`;
    setBlankMode(false);
    setCells((prev) => {
      const existing = prev[key] || {
        mulai: fallback.mulai,
        selesai: fallback.selesai,
        lembur: fallback.lembur,
      };
      return {
        ...prev,
        [key]: {
          ...existing,
          [field]: value,
        },
      };
    });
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
    setBlankMode(false);
    const next: Record<string, WeeklyAttendanceCellEntry> = { ...cells };
    members.forEach((m) => {
      weekDays.forEach((day) => {
        const key = `${m.id}__${day.dateKey}`;
        const resolved = resolveWeeklyCell({
          memberId: m.id,
          day,
          records,
          isRedEffective: Boolean(redDateMap[day.dateKey]),
          blankMode: false,
        });
        next[key] = {
          mulai: resolved.mulai,
          selesai: resolved.selesai,
          lembur: resolved.lembur,
        };
      });
    });
    setCells(next);
    setDirty(true);
    setFeedback(
      tr(
        'Data disinkronkan ulang dari Absensi Bulanan: jam masuk/pulang, status OFF/SD/IZIN/Cuti, garis miring (/) TTD, jam lembur, dan keterangan lembur telah diperbarui.',
        '已重新同步月度考勤表：上下班时间、休息/请假代码、签字栏斜线 (/)、加班小时数及加班备注均已更新。'
      )
    );
  };

  const handleClearTimes = () => {
    setBlankMode(true);
    setCells({});
    setDirty(true);
    setFeedback(
      tr(
        'Mode form kosong aktif: isi jam kerja, TTD, dan keterangan dikosongkan untuk dicetak manual. Klik "Sinkronkan Bulanan" untuk mengisi kembali.',
        '已切换为空白表模式：可打印后手动填写。点击“同步月表”可恢复自动数据。'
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
        records,
        blankMode,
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
                  <span>{tr('Sinkronkan Bulanan', '同步月表数据')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearTimes}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold min-h-[38px] cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>{tr('Form Kosong', '空白打印')}</span>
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
              'Mode Edit Aktif: Klik header tanggal (mis. Jumat 2027/1/1) untuk menyalakan/mematikan warna Tanggal Merah. Kolom Mulai/Selesai/Lembur tersinkron otomatis dari Absensi Bulanan (bisa diedit manual). Kode OFF/SD/IZIN/Cuti otomatis menampilkan garis miring (/) di kolom TTD.',
              '编辑模式已开启：点击日期表头可切换红色节假日底色；上下班时间、加班小时数与月表自动同步（可手动修改），休息/请假自动在签字栏显示斜线 (/)。'
            )}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
          <span className="font-semibold text-[#102A43]">
            {tr('Aturan Sinkron Otomatis:', '自动同步规则：')}
          </span>
          <span>{tr('• Jam Masuk/Pulang mengikuti shift Absensi Bulanan', '• 上下班时间同步月度排班')}</span>
          <span>{tr('• OFF/SD/IZIN/Cuti: TTD diberi garis miring (/)', '• OFF/病假/事假/休假：签字栏自动划斜线 (/)')}</span>
          <span>{tr('• Lembur: Overshift Rabu = 4 jam • SPL/HL/HLM/Tanggal Merah/OFF Transisi = 8 jam (12 jam bila overshift)', '• 加班：周三换班 = 4 小时 • SPL/节假日/休息日上班 = 8 小时（换班 12 小时）')}</span>
          {blankMode && (
            <span className="font-bold text-amber-700">
              {tr('• Mode Form Kosong Aktif', '• 当前为空白打印模式')}
            </span>
          )}
        </div>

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

              {/* Meta Row — left block flush left, right block flush right, colons aligned vertically */}
              <div className="flex items-start justify-between gap-8 text-[10.5px] font-bold mb-1.5 leading-snug">
                <table className="w-auto border-collapse">
                  <tbody>
                    <tr>
                      <td className="w-[108px] pr-1 py-0 align-top whitespace-nowrap">PT 公司</td>
                      <td className="w-[10px] py-0 align-top text-center">:</td>
                      <td className="pl-1 py-0 align-top whitespace-nowrap">{companyLabel}</td>
                    </tr>
                    <tr>
                      <td className="w-[108px] pr-1 py-0 align-top whitespace-nowrap">DEPARTEMENT 部</td>
                      <td className="w-[10px] py-0 align-top text-center">:</td>
                      <td className="pl-1 py-0 align-top whitespace-nowrap">{departmentLabel}</td>
                    </tr>
                  </tbody>
                </table>
                <table className="w-auto border-collapse">
                  <tbody>
                    <tr>
                      <td className="w-[96px] pr-1 py-0 align-top whitespace-nowrap">DIVISI 车间</td>
                      <td className="w-[10px] py-0 align-top text-center">:</td>
                      <td className="pl-1 py-0 align-top whitespace-nowrap">
                        {divisionLabel} ({groupUnit})
                      </td>
                    </tr>
                    <tr>
                      <td className="w-[96px] pr-1 py-0 align-top whitespace-nowrap">PERIODE 周期</td>
                      <td className="w-[10px] py-0 align-top text-center">:</td>
                      <td className="pl-1 py-0 align-top whitespace-nowrap">{periodLabel || autoPeriodLabel}</td>
                    </tr>
                  </tbody>
                </table>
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
                    <th rowSpan={4} className="border border-black w-[142px] p-1 text-center font-bold leading-tight text-[8px]">
                      KETERANGAN<br />
                      (ISI TANGGAL &amp; WAKTU TERLAMBAT / PULANG AWAL / LEMBUR)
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
                      const manualRemark = remarksByMember[m.id] ?? '';

                      const resolvedWeek = weekDays.map((day) => {
                        const cellKey = `${m.id}__${day.dateKey}`;
                        return resolveWeeklyCell({
                          memberId: m.id,
                          day,
                          records,
                          savedCell: cells[cellKey],
                          isRedEffective: Boolean(redDateMap[day.dateKey]),
                          blankMode,
                        });
                      });

                      const autoOvertimeNotes = blankMode
                        ? []
                        : resolvedWeek
                            .map((rc) => rc.overtimeReason)
                            .filter((txt): txt is string => Boolean(txt));
                      const combinedRemark = composeMemberRemark(manualRemark, autoOvertimeNotes);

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

                            {weekDays.map((day, dIdx) => {
                              const isRed = Boolean(redDateMap[day.dateKey]);
                              const cellKey = `${m.id}__${day.dateKey}`;
                              const resolved = resolvedWeek[dIdx];
                              const savedEntry = cells[cellKey];
                              const displayMulai = savedEntry?.mulai !== undefined ? savedEntry.mulai : resolved.mulai;
                              const displayLembur = savedEntry?.lembur !== undefined ? savedEntry.lembur : resolved.lembur;
                              return (
                                <React.Fragment key={`r1_${cellKey}`}>
                                  <td className={`border border-black h-[22px] text-center p-0 ${isRed ? 'bg-[#D99694]' : ''}`}>
                                    {editMode && canEditGroup ? (
                                      <input
                                        value={blankMode ? '' : displayMulai}
                                        onChange={(e) => updateCell(m.id, day.dateKey, 'mulai', e.target.value, resolved)}
                                        className="w-full h-full text-center text-[8px] font-medium bg-transparent focus:bg-white outline-none"
                                        style={{ color: resolved.textColorHex }}
                                      />
                                    ) : (
                                      <span
                                        className={`text-[8px] ${resolved.isNonWorking ? 'font-bold' : ''}`}
                                        style={{ color: resolved.textColorHex }}
                                      >
                                        {resolved.mulai}
                                      </span>
                                    )}
                                  </td>
                                  <td rowSpan={2} className={`border border-black text-center p-0 ${isRed ? 'bg-[#D99694]' : ''}`}>
                                    {editMode && canEditGroup ? (
                                      <input
                                        value={blankMode ? '' : displayLembur}
                                        onChange={(e) => updateCell(m.id, day.dateKey, 'lembur', e.target.value, resolved)}
                                        className="w-full h-full text-center text-[8.5px] font-bold bg-transparent focus:bg-white outline-none"
                                      />
                                    ) : (
                                      <span className="text-[8.5px] font-bold">{resolved.lembur}</span>
                                    )}
                                  </td>
                                  <td
                                    rowSpan={2}
                                    className={`border border-black text-center align-middle p-0 ${isRed ? 'bg-[#D99694]' : ''}`}
                                  >
                                    {resolved.showSlashTtd ? (
                                      <span className="font-bold text-[15px] leading-none text-slate-800 select-none">
                                        /
                                      </span>
                                    ) : null}
                                  </td>
                                </React.Fragment>
                              );
                            })}

                            <td rowSpan={2} className="border border-black p-0.5 text-left text-[7px] leading-tight align-middle whitespace-pre-line break-words">
                              {editMode && canEditGroup ? (
                                <div className="space-y-0.5">
                                  {autoOvertimeNotes.length > 0 && (
                                    <div className="text-[6.5px] text-amber-900 bg-amber-50/80 border border-amber-200 rounded px-0.5 py-0.5 whitespace-pre-line">
                                      {autoOvertimeNotes.join('\n')}
                                    </div>
                                  )}
                                  <textarea
                                    rows={autoOvertimeNotes.length > 0 ? 1 : 2}
                                    value={manualRemark}
                                    placeholder={tr('Catatan tambahan...', '补充备注...')}
                                    onChange={(e) => {
                                      setRemarksByMember((p) => ({ ...p, [m.id]: e.target.value }));
                                      setDirty(true);
                                    }}
                                    className="w-full text-[7px] resize-none border border-sky-300 rounded px-0.5 bg-sky-50/40"
                                  />
                                </div>
                              ) : (
                                <div className={combinedRemark ? 'px-0.5' : ''}>{combinedRemark}</div>
                              )}
                            </td>
                          </tr>
                          <tr>
                            {weekDays.map((day, dIdx) => {
                              const isRed = Boolean(redDateMap[day.dateKey]);
                              const cellKey = `${m.id}__${day.dateKey}`;
                              const resolved = resolvedWeek[dIdx];
                              const savedEntry = cells[cellKey];
                              const displaySelesai = savedEntry?.selesai !== undefined ? savedEntry.selesai : resolved.selesai;
                              return (
                                <td
                                  key={`r2_${cellKey}`}
                                  className={`border border-black h-[22px] text-center p-0 ${isRed ? 'bg-[#D99694]' : ''}`}
                                >
                                  {editMode && canEditGroup ? (
                                    <input
                                      value={blankMode ? '' : displaySelesai}
                                      onChange={(e) => updateCell(m.id, day.dateKey, 'selesai', e.target.value, resolved)}
                                      className="w-full h-full text-center text-[8px] font-medium bg-transparent focus:bg-white outline-none"
                                      style={{ color: resolved.textColorHex }}
                                    />
                                  ) : (
                                    <span
                                      className={`text-[8px] ${resolved.isNonWorking ? 'font-bold' : ''}`}
                                      style={{ color: resolved.textColorHex }}
                                    >
                                      {resolved.selesai}
                                    </span>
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
