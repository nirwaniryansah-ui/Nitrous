import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Languages,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  ATTENDANCE_GROUPS,
  type AttendanceDayInfo,
  type AttendanceGroup,
  type AttendanceRosterEntry,
} from '../lib/attendanceUtils';
import {
  DEFAULT_OVERTIME_DEPT_LABEL,
  OVERTIME_REASON_PRESETS,
  TTRI_LOGO_PATH,
  buildHolidayOvertimeReason,
  buildSplOvertimeEntries,
  calcShiftDurationHours,
  deleteCollectiveOvertimeForm,
  formatDurationJamLabel,
  formatOvertimeDotDate,
  listCollectiveOvertimeForms,
  matchOvertimeReasonZh,
  normalizeTimeForInput,
  resolveWorkingShiftHours,
  saveCollectiveOvertimeForm,
} from '../lib/attendanceFormsService';
import { exportCollectiveOvertimeToExcel } from '../lib/exportAttendanceFormsExcel';
import type {
  AttendanceStatusCode,
  CollectiveOvertimeEntry,
  CollectiveOvertimeFormDoc,
  OrgMember,
} from '../types/qmgp';

interface CollectiveOvertimeFormPanelProps {
  yearMonth: string;
  groupUnit: AttendanceGroup;
  onSelectGroup: (g: AttendanceGroup) => void;
  days: AttendanceDayInfo[];
  members: AttendanceRosterEntry[];
  records: Record<string, AttendanceStatusCode>;
  allOrgMembers: OrgMember[];
  canEditGroup: boolean;
}

export function CollectiveOvertimeFormPanel({
  yearMonth,
  groupUnit,
  onSelectGroup,
  days,
  members,
  records,
  allOrgMembers,
  canEditGroup,
}: CollectiveOvertimeFormPanelProps) {
  const { user, profile } = useAuth();
  const { tr } = useLanguage();

  const [savedForms, setSavedForms] = useState<CollectiveOvertimeFormDoc[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [activeDocId, setActiveDocId] = useState<string | undefined>(undefined);
  const [departmentLabel, setDepartmentLabel] = useState(DEFAULT_OVERTIME_DEPT_LABEL);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [excludeRedDates, setExcludeRedDates] = useState(true);
  const [entries, setEntries] = useState<CollectiveOvertimeEntry[]>([]);
  const [editMode, setEditMode] = useState(false);

  // Manual employee add state
  const [pickerScope, setPickerScope] = useState<'GROUP' | 'ALL'>('GROUP');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [addDate, setAddDate] = useState('');
  const [addStartTime, setAddStartTime] = useState('16:00');
  const [addEndTime, setAddEndTime] = useState('17:00');
  const [addReasonId, setAddReasonId] = useState(OVERTIME_REASON_PRESETS[0].id);
  const [addReasonZh, setAddReasonZh] = useState(OVERTIME_REASON_PRESETS[0].zh);
  const [translatingAdd, setTranslatingAdd] = useState(false);
  const [translatingRowId, setTranslatingRowId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Weekly presets synced to active monthly cycle (21 -> 20)
  const periodPresets = useMemo(() => {
    if (days.length === 0) return [];
    const presets: Array<{ label: string; start: string; end: string }> = [
      {
        label: tr('1 Siklus Penuh', '整周期'),
        start: days[0].dateKey,
        end: days[days.length - 1].dateKey,
      },
    ];
    for (let i = 0; i < days.length; i += 7) {
      const s = days[i];
      const e = days[Math.min(i + 6, days.length - 1)];
      if (s && e) {
        presets.push({
          label: `Minggu ${Math.floor(i / 7) + 1}`,
          start: s.dateKey,
          end: e.dateKey,
        });
      }
    }
    return presets;
  }, [days, tr]);

  // Keep periodStart/periodEnd valid inside active cycle
  useEffect(() => {
    if (days.length === 0) return;
    const startValid = days.some((d) => d.dateKey === periodStart);
    const endValid = days.some((d) => d.dateKey === periodEnd);
    if (!startValid || !endValid) {
      setPeriodStart(days[0].dateKey);
      setPeriodEnd(days[days.length - 1].dateKey);
    }
  }, [days, periodStart, periodEnd]);

  // Active red dates (Tanggal Merah) synced automatically from calendar / period
  const periodRedDates = useMemo(() => {
    const inPeriod = days.filter((d) => {
      if (!d.isRedDate) return false;
      if (periodStart && d.dateKey < periodStart) return false;
      if (periodEnd && d.dateKey > periodEnd) return false;
      return true;
    });
    // Fallback to all red dates in the active cycle if chosen sub-range has none
    const source = inPeriod.length > 0 ? inPeriod : days.filter((d) => d.isRedDate);
    // Deduplicate by dateKey while preserving chronological order
    const seen = new Set<string>();
    return source.filter((d) => {
      if (seen.has(d.dateKey)) return false;
      seen.add(d.dateKey);
      return true;
    });
  }, [days, periodStart, periodEnd]);

  // Selectable dates for manual add (non-red dates when excludeRedDates is enabled)
  const availableAddDates = useMemo(() => {
    return days.filter((d) => {
      if (periodStart && d.dateKey < periodStart) return false;
      if (periodEnd && d.dateKey > periodEnd) return false;
      if (excludeRedDates && d.isRedDate) return false;
      return true;
    });
  }, [days, periodStart, periodEnd, excludeRedDates]);

  useEffect(() => {
    if (availableAddDates.length === 0) {
      setAddDate('');
      return;
    }
    if (!availableAddDates.some((d) => d.dateKey === addDate)) {
      setAddDate(availableAddDates[0].dateKey);
    }
  }, [availableAddDates, addDate]);

  // Selectable employees for manual add
  const selectableMembers = useMemo(() => {
    if (pickerScope === 'ALL') {
      return allOrgMembers
        .filter((m) => Boolean(m.id))
        .map((m) => ({
          id: m.id!,
          fullName: m.fullName,
          idCardNumber: m.idCardNumber || '',
          groupUnit: m.groupUnit,
        }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id-ID'));
    }
    return members.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      idCardNumber: m.idCardNumber || '',
      groupUnit: m.groupUnit,
    }));
  }, [pickerScope, allOrgMembers, members]);

  useEffect(() => {
    if (selectableMembers.length === 0) {
      setSelectedMemberId('');
      return;
    }
    if (!selectableMembers.some((m) => m.id === selectedMemberId)) {
      setSelectedMemberId(selectableMembers[0].id);
    }
  }, [selectableMembers, selectedMemberId]);

  const loadSavedList = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await listCollectiveOvertimeForms(groupUnit);
      setSavedForms(list);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat arsip form lembur.', '加载加班单记录失败。'));
    } finally {
      setLoadingList(false);
    }
  }, [groupUnit, tr]);

  useEffect(() => {
    loadSavedList();
  }, [loadSavedList]);

  // Auto-sync SPL entries when switching group/period if no saved form is loaded
  const splEntriesPreview = useMemo(() => {
    return buildSplOvertimeEntries({
      days,
      members,
      records,
      periodStart,
      periodEnd,
      excludeRedDates,
    });
  }, [days, members, records, periodStart, periodEnd, excludeRedDates]);

  const handleResetToNew = useCallback(() => {
    setActiveDocId(undefined);
    setDepartmentLabel(DEFAULT_OVERTIME_DEPT_LABEL);
    setEntries(splEntriesPreview);
    setEditMode(false);
    setErrorMsg(null);
  }, [splEntriesPreview]);

  // Automatically populate from SPL when group or cycle changes and no saved doc is selected
  useEffect(() => {
    if (!activeDocId) {
      setEntries(splEntriesPreview);
    }
  }, [activeDocId, splEntriesPreview]);

  const handleSyncSpl = () => {
    const manualRows = entries.filter((e) => e.source === 'MANUAL');
    const filteredManual = excludeRedDates
      ? manualRows.filter((e) => {
          const day = days.find((d) => d.dateKey === e.date);
          return !day || !day.isRedDate;
        })
      : manualRows;
    const merged = [...splEntriesPreview, ...filteredManual].sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.employeeName.localeCompare(b.employeeName, 'id-ID')
    );
    setEntries(merged);
    setFeedback(
      tr(
        `Tersinkronisasi otomatis dengan jadwal SPL: ${splEntriesPreview.length} baris SPL${
          excludeRedDates ? ' (khusus bukan Tanggal Merah)' : ''
        }.`,
        `已自动同步 SPL 排班：共 ${splEntriesPreview.length} 条记录${
          excludeRedDates ? '（仅限非节假日）' : ''
        }。`
      )
    );
    setErrorMsg(null);
  };

  const addDurationHours = useMemo(() => {
    return calcShiftDurationHours(addStartTime, addEndTime, groupUnit === 'REGULER') ?? 0;
  }, [addStartTime, addEndTime, groupUnit]);

  const translateReasonToZh = useCallback(
    async (textId: string): Promise<string> => {
      const trimmed = textId.trim();
      if (!trimmed) return '';
      const instant = matchOvertimeReasonZh(trimmed);
      if (instant) return instant;
      if (!user) return '';
      try {
        const token = await user.getIdToken();
        if (!token) return '';
        const res = await fetch('/api/ai/translate', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ targetLang: 'zh', texts: [trimmed] }),
        });
        if (!res.ok) return '';
        const json = (await res.json()) as { results?: unknown };
        const first = Array.isArray(json?.results) ? json.results[0] : '';
        return typeof first === 'string' ? first.trim() : '';
      } catch {
        return '';
      }
    },
    [user]
  );

  const handleReasonIdChange = (val: string) => {
    setAddReasonId(val);
    const instant = matchOvertimeReasonZh(val);
    if (instant !== null) {
      setAddReasonZh(instant);
    }
  };

  const handleTranslateAddReason = async () => {
    if (!addReasonId.trim()) return;
    setTranslatingAdd(true);
    try {
      const zh = await translateReasonToZh(addReasonId);
      if (zh) {
        setAddReasonZh(zh);
      } else {
        setErrorMsg(
          tr(
            'Terjemahan Mandarin otomatis belum tersedia saat ini. Anda dapat mengisinya secara manual.',
            '当前暂时无法自动翻译，请手动填写中文理由。'
          )
        );
      }
    } finally {
      setTranslatingAdd(false);
    }
  };

  const handleTranslateRowReason = async (row: CollectiveOvertimeEntry) => {
    if (!row.reasonId.trim()) return;
    setTranslatingRowId(row.id);
    try {
      const zh = await translateReasonToZh(row.reasonId);
      if (zh) {
        updateRowField(row.id, 'reasonZh', zh);
      }
    } finally {
      setTranslatingRowId(null);
    }
  };

  const handleAddManualEntry = async () => {
    setErrorMsg(null);
    const chosen = selectableMembers.find((m) => m.id === selectedMemberId);
    if (!chosen) {
      setErrorMsg(tr('Pilih nama karyawan terlebih dahulu.', '请先选择员工姓名。'));
      return;
    }
    if (!addDate) {
      setErrorMsg(
        tr(
          'Tidak ada tanggal bukan Tanggal Merah yang tersedia pada periode ini.',
          '当前周期内无可用的非节假日日期。'
        )
      );
      return;
    }
    const dayObj = days.find((d) => d.dateKey === addDate);
    if (excludeRedDates && dayObj?.isRedDate) {
      setErrorMsg(
        tr(
          'Tanggal yang dipilih adalah Tanggal Merah. Matikan filter "Hanya Bukan Tanggal Merah" jika tetap ingin menambahkan.',
          '所选日期为红底节假日。如需添加请关闭“仅限非节假日”筛选。'
        )
      );
      return;
    }
    const hrs = calcShiftDurationHours(addStartTime, addEndTime, groupUnit === 'REGULER') ?? 1;
    let finalReasonZh = addReasonZh.trim();
    if (!finalReasonZh && addReasonId.trim()) {
      finalReasonZh = await translateReasonToZh(addReasonId);
      if (finalReasonZh) setAddReasonZh(finalReasonZh);
    }
    const newRow: CollectiveOvertimeEntry = {
      id: `man_${chosen.id}_${addDate}_${Date.now().toString(36)}`,
      memberId: chosen.id,
      employeeName: chosen.fullName,
      employeeIdCard: chosen.idCardNumber,
      date: addDate,
      startTime: addStartTime,
      endTime: addEndTime,
      durationHours: hrs,
      durationLabel: formatDurationJamLabel(hrs),
      reasonId: addReasonId.trim(),
      reasonZh: finalReasonZh,
      source: 'MANUAL',
    };
    setEntries((prev) =>
      [...prev, newRow].sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.employeeName.localeCompare(b.employeeName, 'id-ID')
      )
    );
    setFeedback(
      tr(
        `${chosen.fullName} (${formatOvertimeDotDate(addDate)}, ${formatDurationJamLabel(hrs)}) ditambahkan ke Form Lembur Kolektif.`,
        `已将 ${chosen.fullName}（${formatOvertimeDotDate(addDate)}，${formatDurationJamLabel(hrs)}）添加到批量加班单。`
      )
    );
  };

  const updateRowField = (
    rowId: string,
    field: keyof CollectiveOvertimeEntry,
    value: string
  ) => {
    setEntries((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const next: CollectiveOvertimeEntry = { ...row, [field]: value } as CollectiveOvertimeEntry;
        if (field === 'startTime' || field === 'endTime') {
          const hrs =
            calcShiftDurationHours(next.startTime, next.endTime, groupUnit === 'REGULER') ??
            next.durationHours;
          next.durationHours = hrs;
          next.durationLabel = formatDurationJamLabel(hrs);
        }
        return next;
      })
    );
  };

  const removeRow = (rowId: string) => {
    setEntries((prev) => prev.filter((r) => r.id !== rowId));
  };

  const handleLoadSaved = (docItem: CollectiveOvertimeFormDoc) => {
    setActiveDocId(docItem.id);
    setDepartmentLabel(docItem.departmentLabel || DEFAULT_OVERTIME_DEPT_LABEL);
    setPeriodStart(docItem.periodStart || periodStart);
    setPeriodEnd(docItem.periodEnd || periodEnd);
    setExcludeRedDates(docItem.excludeRedDates !== false);
    setEntries(docItem.entries || []);
    setEditMode(false);
    setFeedback(
      tr(
        `Draft Form Lembur Kolektif (${formatOvertimeDotDate(docItem.periodStart)} - ${formatOvertimeDotDate(docItem.periodEnd)}) dimuat.`,
        `已加载批量加班单草稿（${formatOvertimeDotDate(docItem.periodStart)} - ${formatOvertimeDotDate(docItem.periodEnd)}）。`
      )
    );
  };

  const handleSave = async () => {
    if (!profile || !canEditGroup) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const saved = await saveCollectiveOvertimeForm(
        {
          id: activeDocId,
          yearMonth,
          groupUnit,
          departmentLabel,
          periodStart,
          periodEnd,
          excludeRedDates,
          entries,
        },
        { uid: profile.uid, name: profile.displayName }
      );
      setActiveDocId(saved.id);
      setEditMode(false);
      await loadSavedList();
      setFeedback(
        tr(
          `Form Lembur Kolektif ${groupUnit} (${entries.length} baris) berhasil disimpan.`,
          `${groupUnit} 批量加班单（${entries.length} 条记录）已保存。`
        )
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menyimpan Form Lembur Kolektif.', '保存批量加班单失败。'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteCollectiveOvertimeForm(id);
      if (activeDocId === id) {
        handleResetToNew();
      }
      setConfirmDeleteId(null);
      await loadSavedList();
      setFeedback(tr('Arsip Form Lembur Kolektif berhasil dihapus.', '已删除该批量加班单。'));
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghapus arsip.', '删除失败。'));
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await exportCollectiveOvertimeToExcel({
        organizationId: 'PT_TTRI_QMGP',
        yearMonth,
        groupUnit,
        departmentLabel,
        periodStart,
        periodEnd,
        excludeRedDates,
        entries,
        updatedBy: profile?.uid || '',
        updatedByName: profile?.displayName || '',
      });
      setFeedback(
        tr(
          `Excel Form Lembur Kolektif ${groupUnit} (dengan logo TTRI) berhasil diunduh.`,
          `${groupUnit} 批量加班单 Excel（含 TTRI 标志）已下载。`
        )
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengunduh Excel.', '导出 Excel 失败。'));
    } finally {
      setExporting(false);
    }
  };

  const periodDisplay =
    periodStart && periodEnd
      ? `${formatOvertimeDotDate(periodStart)} - ${formatOvertimeDotDate(periodEnd)}`
      : formatOvertimeDotDate(periodStart || periodEnd);

  const displayRows: Array<CollectiveOvertimeEntry | null> =
    entries.length > 0 ? entries : [null];

  return (
    <div className="space-y-4">
      {/* Control Toolbar (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h4 className="font-display font-bold text-sm sm:text-base text-[#102A43]">
              {tr('FORM LEMBUR KOLEKTIF / SPL (批量加班单)', '批量加班单（SPL 联动）')}
            </h4>
            <p className="text-xs text-slate-500">
              {tr(
                'Tersinkronisasi otomatis dengan jadwal Surat Perintah Lembur (SPL) di Absensi Bulanan serta mendukung pemilihan karyawan lembur manual (khusus bukan Tanggal Merah).',
                '自动同步月度考勤中的 SPL 加班排班，并支持手动添加非节假日加班员工。'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditGroup && (
              <>
                <button
                  type="button"
                  onClick={handleSyncSpl}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-900 text-xs font-semibold min-h-[38px] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{tr(`Tarik SPL (${splEntriesPreview.length})`, `同步 SPL (${splEntriesPreview.length})`)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold min-h-[38px] cursor-pointer ${
                    editMode
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'bg-[#102A43] hover:bg-[#1a3a5c] text-white'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{editMode ? tr('Selesai Edit', '完成编辑') : tr('Edit Baris', '编辑内容')}</span>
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
              </>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#102A43] text-xs font-semibold min-h-[38px] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tr('Cetak / PDF', '打印 / PDF')}</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? tr('Menyiapkan...', '导出中...') : tr('Unduh Excel', '导出 Excel')}</span>
            </button>
          </div>
        </div>

        {/* Group + Period + Non-Red-Date Filter */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {ATTENDANCE_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setActiveDocId(undefined);
                  onSelectGroup(g);
                }}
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

          <div className="flex flex-wrap items-center gap-1">
            {periodPresets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setPeriodStart(p.start);
                  setPeriodEnd(p.end);
                }}
                className={`px-2.5 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                  periodStart === p.start && periodEnd === p.end
                    ? 'bg-[#2563A6] text-white border-[#2563A6]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={excludeRedDates}
              onChange={(e) => setExcludeRedDates(e.target.checked)}
              className="accent-emerald-700"
            />
            <span>{tr('Hanya Bukan Tanggal Merah', '仅限非节假日')}</span>
          </label>
        </div>

        {/* Period Date Inputs & Dept Label */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <label className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600 shrink-0">{tr('Dari:', '起始:')}</span>
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 font-mono text-xs"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600 shrink-0">{tr('Sampai:', '截止:')}</span>
            <input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 font-mono text-xs"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600 shrink-0">{tr('Divisi:', '部门:')}</span>
            <input
              value={departmentLabel.replace(/\n/g, ' | ')}
              onChange={(e) => setDepartmentLabel(e.target.value.replace(/\s*\|\s*/g, '\n'))}
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 text-xs"
            />
          </label>
        </div>

        {/* Manual Employee Overtime Picker (especially for non-red dates) */}
        {canEditGroup && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#102A43]">
                <UserPlus className="w-3.5 h-3.5 text-[#2563A6]" />
                <span>
                  {tr(
                    'Tambah Karyawan Lembur Manual (Khusus Bukan Tanggal Merah)',
                    '手动选择加班员工（仅限非节假日）'
                  )}
                </span>
              </div>
              <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPickerScope('GROUP')}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                    pickerScope === 'GROUP' ? 'bg-[#102A43] text-white' : 'text-slate-600'
                  }`}
                >
                  {groupUnit}
                </button>
                <button
                  type="button"
                  onClick={() => setPickerScope('ALL')}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                    pickerScope === 'ALL' ? 'bg-[#102A43] text-white' : 'text-slate-600'
                  }`}
                >
                  {tr('Semua Karyawan', '全部员工')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
              <label className="md:col-span-5 space-y-0.5">
                <span className="block text-[10.5px] font-semibold text-slate-500">
                  {tr('Nama Karyawan', '员工姓名')}
                </span>
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white font-medium text-[#102A43]"
                >
                  {selectableMembers.length === 0 && (
                    <option value="">{tr('Belum ada data karyawan', '暂无员工')}</option>
                  )}
                  {selectableMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.idCardNumber || m.groupUnit})
                    </option>
                  ))}
                </select>
              </label>

              <label className="md:col-span-3 space-y-0.5">
                <span className="block text-[10.5px] font-semibold text-slate-500">
                  {tr('Tanggal Lembur', '加班日期')}
                </span>
                <select
                  value={addDate}
                  onChange={(e) => setAddDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white font-mono"
                >
                  {availableAddDates.length === 0 && (
                    <option value="">{tr('Tidak ada tanggal', '无可用日期')}</option>
                  )}
                  {availableAddDates.map((d) => (
                    <option key={d.dateKey} value={d.dateKey}>
                      {d.dateKey} ({d.dayFullId}){d.isRedDate ? ' [MERAH]' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="md:col-span-1 space-y-0.5">
                <span className="block text-[10.5px] font-semibold text-slate-500">
                  {tr('Mulai', '开始')}
                </span>
                <input
                  type="time"
                  value={normalizeTimeForInput(addStartTime)}
                  onChange={(e) => setAddStartTime(e.target.value)}
                  title={tr('Waktu Mulai Lembur', '加班开始时间')}
                  className="w-full px-1 py-1.5 rounded-md border border-slate-300 bg-white font-mono text-[11px]"
                />
              </label>
              <label className="md:col-span-1 space-y-0.5">
                <span className="block text-[10.5px] font-semibold text-slate-500">
                  {tr('Selesai', '结束')}
                </span>
                <input
                  type="time"
                  value={normalizeTimeForInput(addEndTime)}
                  onChange={(e) => setAddEndTime(e.target.value)}
                  title={tr('Waktu Selesai Lembur', '加班结束时间')}
                  className="w-full px-1 py-1.5 rounded-md border border-slate-300 bg-white font-mono text-[11px]"
                />
              </label>
              <div className="md:col-span-2 space-y-0.5">
                <span className="block text-[10.5px] font-semibold text-slate-500">
                  {tr('Durasi', '时长')}
                </span>
                <div className="h-[30px] flex items-center justify-center rounded-md border border-slate-200 bg-white font-bold text-[#102A43] px-2">
                  {formatDurationJamLabel(addDurationHours)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 text-xs items-end">
              <label className="md:col-span-5 space-y-0.5">
                <span className="block text-[10.5px] font-semibold text-slate-600">
                  {tr('Alasan / Keterangan Lembur (Manual - Indonesia)', '加班理由/备注（可手动填写 - 印尼语）')}
                </span>
                <input
                  value={addReasonId}
                  onChange={(e) => handleReasonIdChange(e.target.value)}
                  onBlur={() => {
                    if (addReasonId.trim() && !addReasonZh.trim()) {
                      void handleTranslateAddReason();
                    }
                  }}
                  placeholder={tr('Contoh: Bekerja di hari off, Rapat, atau keterangan lain...', '例：在休息日工作、开会或其他说明...')}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-xs text-[#102A43]"
                />
              </label>
              <div className="md:col-span-5 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold text-slate-600">
                    {tr('Terjemahan Mandarin (Otomatis menyesuaikan perihal)', '中文翻译（按事由自动匹配）')}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleTranslateAddReason()}
                    disabled={translatingAdd || !addReasonId.trim()}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 hover:bg-sky-100 border border-sky-300 text-[10px] font-semibold text-sky-900 disabled:opacity-50 cursor-pointer"
                  >
                    <Languages className="w-3 h-3" />
                    <span>{translatingAdd ? tr('Menerjemahkan...', '翻译中...') : tr('Translate ZH', '翻译中文')}</span>
                  </button>
                </div>
                <input
                  value={addReasonZh}
                  onChange={(e) => setAddReasonZh(e.target.value)}
                  placeholder={tr('Terjemahan Mandarin otomatis...', '自动生成的中文理由...')}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-xs text-[#102A43]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleAddManualEntry()}
                className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-xs font-semibold min-h-[34px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tr('Tambah ke Form', '添加至表格')}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span className="text-[10.5px] font-semibold text-slate-500 mr-0.5">
                {tr('Template alasan:', '快捷理由:')}
              </span>
              {OVERTIME_REASON_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setAddReasonId(preset.id);
                    setAddReasonZh(preset.zh);
                  }}
                  className={`px-2 py-0.5 rounded border text-[10.5px] cursor-pointer ${
                    addReasonId.toLowerCase() === preset.id.toLowerCase()
                      ? 'border-sky-400 bg-sky-100 text-sky-950 font-semibold'
                      : 'border-slate-200 bg-white hover:bg-sky-50 text-slate-700'
                  }`}
                >
                  {preset.id}
                </button>
              ))}
              {periodRedDates.map((rd) => {
                const shiftTimes = resolveWorkingShiftHours(rd, 'HL');
                const safeStart = normalizeTimeForInput(shiftTimes.mulai);
                const safeEnd = normalizeTimeForInput(shiftTimes.selesai);
                const shiftHrs =
                  calcShiftDurationHours(safeStart, safeEnd, rd.isReguler) ?? 8;
                const holidayReason = buildHolidayOvertimeReason(rd.redDateLabel, shiftHrs);
                return (
                  <button
                    key={`rd_${rd.dateKey}`}
                    type="button"
                    title={`${rd.dateKey} (${rd.dayFullId}) · ${safeStart}–${safeEnd}`}
                    onClick={() => {
                      setExcludeRedDates(false);
                      setAddDate(rd.dateKey);
                      setAddStartTime(safeStart);
                      setAddEndTime(safeEnd);
                      setAddReasonId(holidayReason.id);
                      setAddReasonZh(holidayReason.zh);
                    }}
                    className="px-2 py-0.5 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-[10.5px] font-semibold text-rose-800 cursor-pointer"
                  >
                    {holidayReason.id}
                  </button>
                );
              })}
              {periodRedDates.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const hrs = addDurationHours > 0 ? addDurationHours : 8;
                    const holidayReason = buildHolidayOvertimeReason('Tanggal Merah', hrs);
                    setExcludeRedDates(false);
                    setAddReasonId(holidayReason.id);
                    setAddReasonZh(holidayReason.zh);
                  }}
                  className="px-2 py-0.5 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-[10.5px] font-semibold text-rose-800 cursor-pointer"
                >
                  {`Bekerja pada hari lembur (Tanggal Merah, ${addDurationHours > 0 ? addDurationHours : 8} jam)`}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Saved Forms History */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="font-semibold text-slate-600">
            {tr(`Arsip Draft (${groupUnit}):`, `已保存草稿 (${groupUnit}):`)}
          </span>
          <button
            type="button"
            onClick={handleResetToNew}
            className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
              !activeDocId
                ? 'bg-[#102A43] text-white border-[#102A43]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {tr('+ Baru (Sinkron SPL)', '+ 新建（同步SPL）')}
          </button>
          {savedForms.map((docItem) => (
            <div key={docItem.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleLoadSaved(docItem)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                  activeDocId === docItem.id
                    ? 'bg-sky-100 text-sky-900 border-sky-400 font-bold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {formatOvertimeDotDate(docItem.periodStart)}–{formatOvertimeDotDate(docItem.periodEnd)} ({docItem.entries?.length || 0})
              </button>
              {canEditGroup && docItem.id && (
                confirmDeleteId === docItem.id ? (
                  <span className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(docItem.id!)}
                      className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {tr('Hapus', '确认')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-1 py-0.5 rounded border text-[10px] cursor-pointer"
                    >
                      {tr('Batal', '取消')}
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(docItem.id!)}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    title={tr('Hapus draft', '删除草稿')}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={loadSavedList}
            disabled={loadingList}
            className="p-1 text-slate-500 hover:text-[#102A43] cursor-pointer"
            title={tr('Muat ulang arsip', '刷新列表')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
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

      {/* Printable Form Lembur Kolektif Sheet (Exact Bilingual Replica of reference image) */}
      <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
        <div
          className="print-sheet mx-auto bg-[#DCEFD9] border border-black shadow-sm p-3 min-w-[1040px] max-w-[1280px] text-black print:border-0 print:shadow-none print:p-0 print:min-w-0 print:max-w-none"
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {/* Header Row with TTRI Logo + Centered Title */}
          <div className="relative flex items-center justify-center border border-black border-b-0 min-h-[60px] bg-[#DCEFD9] px-2 py-1.5">
            <img
              src={TTRI_LOGO_PATH}
              alt="Tsingjian Technology Research Indonesia"
              className="h-12 w-auto object-contain bg-white px-1 py-0.5 absolute left-2 top-1.5"
            />
            <div className="text-center leading-tight">
              <div className="text-[19px] font-bold tracking-wide">
                Form Lembur Kolektif
              </div>
              <div className="text-[16px] font-bold mt-0.5">批量加班单</div>
            </div>
            <div className="no-print absolute right-2 top-2 text-[10px] font-sans font-semibold text-slate-600">
              {groupUnit} · {entries.length} {tr('baris', '条')}
            </div>
          </div>

          <table className="w-full border-collapse border border-black text-[11px] bg-[#DCEFD9] table-fixed">
            <thead>
              <tr>
                <th rowSpan={2} className="border border-black w-[42px] p-1 text-center font-bold leading-snug">
                  No.<br />序号
                </th>
                <th rowSpan={2} className="border border-black w-[88px] p-1 text-center font-bold leading-snug">
                  No ID<br />工号
                </th>
                <th rowSpan={2} className="border border-black w-[138px] p-1 text-center font-bold leading-snug">
                  Nama<br />姓名
                </th>
                <th rowSpan={2} className="border border-black w-[92px] p-1 text-center font-bold leading-snug">
                  Tanggal<br />Lembur<br />加班日期
                </th>
                <th colSpan={3} className="border border-black p-1 text-center font-bold leading-snug">
                  Departemen/Divisi<br />部门/车间
                </th>
                <th className="border border-black w-[196px] p-1 text-center font-bold leading-snug whitespace-pre-line text-[10.5px]">
                  {departmentLabel}
                </th>
                <th className="border border-black w-[86px] p-1 text-center font-bold leading-snug">
                  Periode<br />周期
                </th>
                <th colSpan={2} className="border border-black w-[190px] p-1 text-center font-bold leading-snug text-[10.5px]">
                  {periodDisplay}
                </th>
              </tr>
              <tr>
                <th className="border border-black w-[66px] p-1 text-center font-bold leading-tight text-[10px]">
                  Waktu<br />Mulai<br />Lembur<br />加班开始<br />时间
                </th>
                <th className="border border-black w-[66px] p-1 text-center font-bold leading-tight text-[10px]">
                  Waktu<br />Selesai<br />Lembur<br />加班结束<br />时间
                </th>
                <th className="border border-black w-[66px] p-1 text-center font-bold leading-tight text-[10px]">
                  Jumlah<br />Jam<br />Lembur<br />加班时长
                </th>
                <th className="border border-black p-1 text-center font-bold leading-snug text-[10.5px]">
                  Alasan Lembur<br />加班理由
                </th>
                <th className="border border-black p-1 text-center font-bold leading-tight text-[10px]">
                  TTD<br />Karyawan<br />员工本人签<br />字
                </th>
                <th className="border border-black w-[95px] p-1 text-center font-bold leading-tight text-[9.5px]">
                  Tanda<br />Tangan<br />Pimpinan<br />Langsung<br />直接领导<br />签字
                </th>
                <th className="border border-black w-[95px] p-1 text-center font-bold leading-tight text-[9.5px]">
                  Tanda<br />Tangan<br />Supervisor<br />Divisi<br />车间/科室<br />主任签字
                </th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map((entry, idx) => {
                if (!entry) {
                  return (
                    <tr key="empty_row">
                      <td colSpan={9} className="border border-black py-8 text-center text-slate-600 font-sans text-xs">
                        {tr(
                          `Belum ada jadwal lembur SPL${
                            excludeRedDates ? ' (bukan Tanggal Merah)' : ''
                          } pada periode ini untuk ${groupUnit}. Pilih nama karyawan di atas untuk menambahkan lembur manual.`,
                          `当前周期内 ${groupUnit} 暂无 SPL 加班排班${
                            excludeRedDates ? '（非节假日）' : ''
                          }，可在上方手动添加员工。`
                        )}
                      </td>
                      <td className="border border-black" />
                      <td className="border border-black" />
                    </tr>
                  );
                }

                return (
                  <tr key={entry.id}>
                    <td className="border border-black py-2 px-1 text-center align-middle">
                      <div>{idx + 1}</div>
                      {editMode && canEditGroup && (
                        <button
                          type="button"
                          onClick={() => removeRow(entry.id)}
                          className="no-print mt-1 p-0.5 text-red-700 hover:bg-red-100 rounded cursor-pointer"
                          title={tr('Hapus baris', '删除行')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                    <td className="border border-black py-2 px-1 text-center align-middle">
                      {entry.employeeIdCard}
                    </td>
                    <td className="border border-black py-2 px-1.5 text-center align-middle break-words">
                      <div className="font-medium">{entry.employeeName}</div>
                      <div className="no-print mt-0.5">
                        <span
                          className={`inline-block px-1 py-0 rounded text-[9px] font-sans font-bold ${
                            entry.source === 'SPL'
                              ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                              : 'bg-white text-slate-700 border border-slate-300'
                          }`}
                        >
                          {entry.source === 'SPL' ? 'SPL' : 'Manual'}
                        </span>
                      </div>
                    </td>
                    <td className="border border-black py-2 px-1 text-center align-middle">
                      {editMode && canEditGroup ? (
                        <input
                          type="date"
                          value={entry.date}
                          onChange={(e) => updateRowField(entry.id, 'date', e.target.value)}
                          className="w-full text-[9.5px] font-mono bg-white border border-sky-300 rounded px-0.5"
                        />
                      ) : (
                        formatOvertimeDotDate(entry.date)
                      )}
                    </td>
                    <td className="border border-black py-2 px-1 text-center align-middle">
                      {editMode && canEditGroup ? (
                        <input
                          type="time"
                          value={normalizeTimeForInput(entry.startTime)}
                          onChange={(e) => updateRowField(entry.id, 'startTime', e.target.value)}
                          className="w-full text-[9.5px] font-mono bg-white border border-sky-300 rounded px-0.5"
                        />
                      ) : (
                        entry.startTime
                      )}
                    </td>
                    <td className="border border-black py-2 px-1 text-center align-middle">
                      {editMode && canEditGroup ? (
                        <input
                          type="time"
                          value={normalizeTimeForInput(entry.endTime)}
                          onChange={(e) => updateRowField(entry.id, 'endTime', e.target.value)}
                          className="w-full text-[9.5px] font-mono bg-white border border-sky-300 rounded px-0.5"
                        />
                      ) : (
                        entry.endTime
                      )}
                    </td>
                    <td className="border border-black py-2 px-1 text-center align-middle font-bold">
                      {editMode && canEditGroup ? (
                        <input
                          value={entry.durationLabel}
                          onChange={(e) => updateRowField(entry.id, 'durationLabel', e.target.value)}
                          className="w-full text-center text-[9.5px] bg-white border border-sky-300 rounded px-0.5"
                        />
                      ) : (
                        entry.durationLabel
                      )}
                    </td>
                    <td className="border border-black py-1.5 px-1.5 text-center align-middle leading-tight text-[10.5px]">
                      {editMode && canEditGroup ? (
                        <div className="space-y-1">
                          <input
                            value={entry.reasonId}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateRowField(entry.id, 'reasonId', val);
                              const instant = matchOvertimeReasonZh(val);
                              if (instant !== null) {
                                updateRowField(entry.id, 'reasonZh', instant);
                              }
                            }}
                            className="w-full text-[9.5px] bg-white border border-sky-300 rounded px-1 py-0.5"
                            placeholder="Alasan ID"
                          />
                          <div className="flex items-center gap-0.5">
                            <input
                              value={entry.reasonZh}
                              onChange={(e) => updateRowField(entry.id, 'reasonZh', e.target.value)}
                              className="w-full text-[9.5px] bg-white border border-sky-300 rounded px-1 py-0.5"
                              placeholder="理由 ZH"
                            />
                            <button
                              type="button"
                              onClick={() => void handleTranslateRowReason(entry)}
                              disabled={translatingRowId === entry.id || !entry.reasonId.trim()}
                              title={tr('Terjemahkan ke Mandarin', '翻译为中文')}
                              className="no-print shrink-0 p-1 rounded bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-900 disabled:opacity-50 cursor-pointer"
                            >
                              <Languages className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {entry.reasonId ? <div>{entry.reasonId}</div> : null}
                          {entry.reasonZh ? <div>{entry.reasonZh}</div> : null}
                        </>
                      )}
                    </td>
                    <td className="border border-black min-h-[44px]" />
                    {idx === 0 && (
                      <>
                        <td
                          rowSpan={displayRows.length}
                          className="border border-black align-middle"
                        />
                        <td
                          rowSpan={displayRows.length}
                          className="border border-black align-middle"
                        />
                      </>
                    )}
                  </tr>
                );
              })}

              {/* Footer Keterangan Row */}
              <tr>
                <td
                  colSpan={11}
                  className="border border-black px-2 py-2 text-left text-[10.5px] font-bold leading-relaxed"
                >
                  <div>
                    Keterangan： Isi sesuai dengan konten yang terkait, penanggung jawab departemen bertanggung jawab untuk mengawasi pekerjaan.
                  </div>
                  <div>
                    注意：请准确填写相应内容，部门负责人负责监督工作。
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
