import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { listOrgMembers } from '../lib/dbService';
import {
  getMonthlyAttendanceSheet,
  saveMonthlyAttendanceSheet,
} from '../lib/attendanceService';
import {
  ATTENDANCE_GROUPS,
  ATTENDANCE_STATUS_META,
  NATIONAL_HOLIDAYS,
  OVERSHIFT_META,
  SHIFT_VISUAL_META,
  attendanceCellKey,
  buildAttendanceDays,
  formatYearMonthId,
  formatYearMonthZh,
  getCurrentYearMonth,
  getEffectiveCellStatus,
  getGroupMembersSorted,
  shiftYearMonth,
  type AttendanceDayInfo,
  type AttendanceGroup,
} from '../lib/attendanceUtils';
import { exportMonthlyAttendanceToExcel } from '../lib/exportAttendanceExcel';
import {
  ATTENDANCE_STATUS_CODES,
  type AttendanceShiftOverride,
  type AttendanceStatusCode,
  type OrgMember,
} from '../types/qmgp';

interface MonthlyAttendancePanelProps {
  canEdit: boolean;
}

export function MonthlyAttendancePanel({ canEdit }: MonthlyAttendancePanelProps) {
  const { profile } = useAuth();
  const { tr, lang } = useLanguage();

  const [yearMonth, setYearMonth] = useState<string>(() => getCurrentYearMonth());
  const [groupUnit, setGroupUnit] = useState<AttendanceGroup>('GRUP C');
  const [startDay, setStartDay] = useState<number>(20); // Requirement #1: tanggal 20 sampai akhir bulan

  const [allOrgMembers, setAllOrgMembers] = useState<OrgMember[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Saved snapshot (for cancel/reset)
  const [savedSnapshot, setSavedSnapshot] = useState<{
    cycleOffset: number;
    records: Record<string, AttendanceStatusCode>;
    customRedDates: Record<string, string>;
    removedRedDates: string[];
    shiftOverrides: Record<string, AttendanceShiftOverride>;
    employeeAliases: Record<string, string>;
    notes: string;
    updatedByName: string;
    updatedAtText: string;
  }>({
    cycleOffset: 0,
    records: {},
    customRedDates: {},
    removedRedDates: [],
    shiftOverrides: {},
    employeeAliases: {},
    notes: '',
    updatedByName: '',
    updatedAtText: '',
  });

  // Working draft state
  const [editMode, setEditMode] = useState<boolean>(false);
  const [cycleOffset, setCycleOffset] = useState<number>(0);
  const [records, setRecords] = useState<Record<string, AttendanceStatusCode>>({});
  const [customRedDates, setCustomRedDates] = useState<Record<string, string>>({});
  const [removedRedDates, setRemovedRedDates] = useState<string[]>([]);
  const [shiftOverrides, setShiftOverrides] = useState<Record<string, AttendanceShiftOverride>>({});
  const [employeeAliases, setEmployeeAliases] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<string>('');
  const [dirty, setDirty] = useState<boolean>(false);

  // Date header config modal (in Edit Mode)
  const [activeDateModal, setActiveDateModal] = useState<AttendanceDayInfo | null>(null);
  const [modalIsRed, setModalIsRed] = useState<boolean>(false);
  const [modalRedLabel, setModalRedLabel] = useState<string>('');
  const [modalShiftOverride, setModalShiftOverride] = useState<string>('AUTO');

  // Alias editor modal
  const [aliasTarget, setAliasTarget] = useState<OrgMember | null>(null);
  const [aliasInput, setAliasInput] = useState<string>('');

  const loadRosterAndSheet = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [members, sheet] = await Promise.all([
        listOrgMembers(),
        getMonthlyAttendanceSheet(yearMonth, groupUnit),
      ]);
      setAllOrgMembers(members);

      const nextOffset = sheet?.cycleOffset ?? 0;
      const nextRecords = sheet?.records ?? {};
      const nextCustomRed = sheet?.customRedDates ?? {};
      const nextRemovedRed = sheet?.removedRedDates ?? [];
      const nextOverrides = sheet?.shiftOverrides ?? {};
      const nextAliases = sheet?.employeeAliases ?? {};
      const nextNotes = sheet?.notes ?? '';

      let updatedAtText = '';
      if (sheet?.updatedAt) {
        const ts = sheet.updatedAt as { toDate?: () => Date };
        if (typeof ts.toDate === 'function') {
          updatedAtText = ts.toDate().toLocaleString('id-ID');
        }
      }

      setCycleOffset(nextOffset);
      setRecords(nextRecords);
      setCustomRedDates(nextCustomRed);
      setRemovedRedDates(nextRemovedRed);
      setShiftOverrides(nextOverrides);
      setEmployeeAliases(nextAliases);
      setNotes(nextNotes);
      setDirty(false);
      setSavedSnapshot({
        cycleOffset: nextOffset,
        records: nextRecords,
        customRedDates: nextCustomRed,
        removedRedDates: nextRemovedRed,
        shiftOverrides: nextOverrides,
        employeeAliases: nextAliases,
        notes: nextNotes,
        updatedByName: sheet?.updatedByName || '',
        updatedAtText,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat data absensi bulanan.', '无法加载月度考勤数据。'));
    } finally {
      setLoading(false);
    }
  }, [yearMonth, groupUnit, tr]);

  useEffect(() => {
    loadRosterAndSheet();
  }, [loadRosterAndSheet]);

  const groupMembers = useMemo(
    () => getGroupMembersSorted(allOrgMembers, groupUnit),
    [allOrgMembers, groupUnit]
  );

  const days = useMemo(
    () =>
      buildAttendanceDays({
        yearMonth,
        groupUnit,
        cycleOffset,
        startDay,
        customRedDates,
        removedRedDates,
        shiftOverrides,
      }),
    [yearMonth, groupUnit, cycleOffset, startDay, customRedDates, removedRedDates, shiftOverrides]
  );

  const redDatesInRange = useMemo(
    () => days.filter((d) => d.isRedDate),
    [days]
  );

  // Per-day absent & present counters + per-employee recaps
  const summary = useMemo(() => {
    const absentPerDay: number[] = new Array(days.length).fill(0);
    const presentPerDay: number[] = new Array(days.length).fill(0);
    const splPerDay: number[] = new Array(days.length).fill(0);
    const memberRecap: Record<
      string,
      { counts: Record<AttendanceStatusCode, number>; totalAbsent: number }
    > = {};

    groupMembers.forEach((m) => {
      const mId = m.id || m.idCardNumber;
      const counts: Record<AttendanceStatusCode, number> = {
        HADIR: 0,
        OFF: 0,
        SPL: 0,
        SAKIT: 0,
        IZIN: 0,
        CFM: 0,
        CT: 0,
        CM: 0,
      };
      let totalAbsent = 0;

      days.forEach((d, dIdx) => {
        const status = getEffectiveCellStatus(records, mId, d);
        counts[status]++;
        if (status === 'SPL') splPerDay[dIdx]++;
        if (ATTENDANCE_STATUS_META[status].countsAsAbsent) {
          absentPerDay[dIdx]++;
          totalAbsent++;
        } else {
          presentPerDay[dIdx]++;
        }
      });

      memberRecap[mId] = { counts, totalAbsent };
    });

    const totalAbsentAll = absentPerDay.reduce((a, b) => a + b, 0);
    return { absentPerDay, presentPerDay, splPerDay, memberRecap, totalAbsentAll };
  }, [groupMembers, days, records]);

  // Group days into visual Thu->Wed blocks separated by subtle gaps (just like reference image!)
  const blockFirstDayIndices = useMemo(() => {
    const set = new Set<number>();
    days.forEach((d, idx) => {
      if (idx > 0 && d.blockIndex !== days[idx - 1].blockIndex) {
        set.add(idx);
      }
    });
    return set;
  }, [days]);

  const handleCellChange = (
    memberId: string,
    dayInfo: AttendanceDayInfo,
    nextStatus: AttendanceStatusCode
  ) => {
    if (!editMode || !canEdit) return;
    const key = attendanceCellKey(memberId, dayInfo.dateKey);
    const defaultStatus: AttendanceStatusCode = dayInfo.isTransitionOff ? 'OFF' : 'HADIR';
    setRecords((prev) => {
      const copy = { ...prev };
      if (nextStatus === defaultStatus) {
        delete copy[key];
      } else {
        copy[key] = nextStatus;
      }
      return copy;
    });
    setDirty(true);
  };

  const openDateConfigModal = (dayInfo: AttendanceDayInfo) => {
    if (!editMode || !canEdit) return;
    setActiveDateModal(dayInfo);
    setModalIsRed(dayInfo.isRedDate);
    setModalRedLabel(dayInfo.redDateLabel || NATIONAL_HOLIDAYS[dayInfo.dateKey] || '');
    setModalShiftOverride(shiftOverrides[dayInfo.dateKey] || 'AUTO');
  };

  const handleApplyDateConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDateModal) return;
    const dk = activeDateModal.dateKey;
    const isAutoRed = activeDateModal.isSunday || Boolean(NATIONAL_HOLIDAYS[dk]);

    setCustomRedDates((prev) => {
      const copy = { ...prev };
      if (modalIsRed) {
        copy[dk] = modalRedLabel.trim() || NATIONAL_HOLIDAYS[dk] || (activeDateModal.isSunday ? 'Hari Minggu' : 'Tanggal Merah');
      } else {
        delete copy[dk];
      }
      return copy;
    });

    setRemovedRedDates((prev) => {
      const s = new Set(prev);
      if (!modalIsRed && isAutoRed) {
        s.add(dk);
      } else {
        s.delete(dk);
      }
      return Array.from(s);
    });

    setShiftOverrides((prev) => {
      const copy = { ...prev };
      if (modalShiftOverride === 'AUTO') {
        delete copy[dk];
      } else {
        copy[dk] = modalShiftOverride as AttendanceShiftOverride;
      }
      return copy;
    });

    setDirty(true);
    setActiveDateModal(null);
  };

  const openAliasModal = (member: OrgMember) => {
    if (!editMode || !canEdit) return;
    const mId = member.id || member.idCardNumber;
    setAliasTarget(member);
    setAliasInput(employeeAliases[mId] || '');
  };

  const handleApplyAlias = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aliasTarget) return;
    const mId = aliasTarget.id || aliasTarget.idCardNumber;
    setEmployeeAliases((prev) => {
      const copy = { ...prev };
      const trimmed = aliasInput.trim();
      if (trimmed) {
        copy[mId] = trimmed;
      } else {
        delete copy[mId];
      }
      return copy;
    });
    setDirty(true);
    setAliasTarget(null);
  };

  const handleCancelEdit = () => {
    setCycleOffset(savedSnapshot.cycleOffset);
    setRecords(savedSnapshot.records);
    setCustomRedDates(savedSnapshot.customRedDates);
    setRemovedRedDates(savedSnapshot.removedRedDates);
    setShiftOverrides(savedSnapshot.shiftOverrides);
    setEmployeeAliases(savedSnapshot.employeeAliases);
    setNotes(savedSnapshot.notes);
    setDirty(false);
    setEditMode(false);
  };

  const handleSave = async () => {
    if (!profile || !canEdit) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await saveMonthlyAttendanceSheet({
        yearMonth,
        groupUnit,
        cycleOffset,
        records,
        customRedDates,
        removedRedDates,
        shiftOverrides,
        employeeAliases,
        notes,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFeedback(
        tr(
          `Absensi bulanan ${groupUnit} (${formatYearMonthId(yearMonth)}) berhasil disimpan.`,
          `${groupUnit} ${formatYearMonthZh(yearMonth)} 月度考勤表已保存。`
        )
      );
      setEditMode(false);
      await loadRosterAndSheet();
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menyimpan absensi bulanan.', '保存月度考勤失败。'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await exportMonthlyAttendanceToExcel({
        yearMonth,
        groupUnit,
        members: groupMembers,
        days,
        records,
        employeeAliases,
        notes,
        startDay,
      });
      setFeedback(
        tr(
          `File Excel absensi ${groupUnit} (${formatYearMonthId(yearMonth)}) berhasil diunduh.`,
          `${groupUnit} ${formatYearMonthZh(yearMonth)} 考勤 Excel 文件已下载。`
        )
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengekspor Excel.', '导出 Excel 失败。'));
    } finally {
      setExporting(false);
    }
  };

  const periodRangeLabel =
    days.length > 0
      ? `${days[0].day}–${days[days.length - 1].day} ${
          lang === 'zh' ? formatYearMonthZh(yearMonth) : formatYearMonthId(yearMonth)
        }`
      : yearMonth;

  return (
    <div className="space-y-4">
      {/* Toolbar Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2563A6]" />
              <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43]">
                {tr('ABSENSI BULANAN & JADWAL SHIFT', '月度考勤与排班表')}
              </h3>
              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-200 text-[11px] font-bold font-mono">
                {periodRangeLabel}
              </span>
              {dirty && (
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold">
                  {tr('Belum Disimpan', '未保存更改')}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {tr(
                'Format standar QM-GP: tanggal 20 sampai akhir bulan, label tanggal merah otomatis, setiap hari Rabu Overshift, tersinkron dengan jumlah karyawan per grup.',
                'QM-GP 标准格式：当月 20 日至月底，自动标红节假日，每周三为换班（Overshift），人数与各班组员工自动同步。'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Export Excel */}
            <button
              type="button"
              disabled={exporting || loading || groupMembers.length === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exporting
                  ? tr('Menyiapkan...', '正在导出...')
                  : tr('Unduh Excel', '导出 Excel')}
              </span>
            </button>

            <button
              type="button"
              onClick={loadRosterAndSheet}
              disabled={loading || dirty}
              title={tr('Muat ulang dari server', '从云端刷新')}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium min-h-[38px] disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {canEdit && !editMode && (
              <button
                type="button"
                onClick={() => setEditMode(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-xs font-semibold min-h-[38px] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{tr('Mode Edit', '编辑模式')}</span>
              </button>
            )}

            {canEdit && editMode && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCancelEdit}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold min-h-[38px] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{tr('Batal', '取消')}</span>
                </button>
                <button
                  type="button"
                  disabled={saving || !dirty}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1d4f85] text-white text-xs font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {saving
                      ? tr('Menyimpan...', '保存中...')
                      : tr('Simpan Perubahan', '保存更改')}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Controls Row: Month, Period, Group, Rotation Offset */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          {/* Month selector */}
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              disabled={dirty}
              onClick={() => setYearMonth((ym) => shiftYearMonth(ym, -1))}
              className="px-2 py-2 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title={tr('Bulan sebelumnya', '上个月')}
            >
              <ChevronLeft className="w-4 h-4 text-slate-700" />
            </button>
            <input
              type="month"
              value={yearMonth}
              disabled={dirty}
              onChange={(e) => e.target.value && setYearMonth(e.target.value)}
              className="px-2 py-1.5 text-xs font-mono font-semibold text-[#102A43] border-x border-slate-200 bg-white disabled:opacity-50 focus:outline-none"
            />
            <button
              type="button"
              disabled={dirty}
              onClick={() => setYearMonth((ym) => shiftYearMonth(ym, 1))}
              className="px-2 py-2 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title={tr('Bulan berikutnya', '下个月')}
            >
              <ChevronRight className="w-4 h-4 text-slate-700" />
            </button>
          </div>

          {/* Date range toggle (default 20–Akhir Bulan) */}
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStartDay(20)}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                startDay === 20
                  ? 'bg-[#102A43] text-white'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              {tr('Tgl 20 – Akhir Bulan', '20日 – 月底')}
            </button>
            <button
              type="button"
              onClick={() => setStartDay(1)}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                startDay === 1
                  ? 'bg-[#102A43] text-white'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              {tr('Tgl 1 – Akhir Bulan', '1日 – 月底')}
            </button>
          </div>

          {/* Group Selector */}
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs font-semibold">
            {ATTENDANCE_GROUPS.map((g) => {
              const count = allOrgMembers.filter((m) => m.groupUnit === g).length;
              return (
                <button
                  key={g}
                  type="button"
                  disabled={dirty}
                  onClick={() => setGroupUnit(g)}
                  className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                    groupUnit === g
                      ? 'bg-[#FACC15] text-[#422006] shadow-xs'
                      : 'text-slate-600 hover:text-[#102A43]'
                  }`}
                >
                  <span>{g}</span>
                  <span className="text-[10px] font-mono opacity-80">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Shift rotation offset control in Edit Mode */}
          {editMode && canEdit && (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
              <span>{tr('Geser Rotasi Shift:', '调整轮班偏移:')}</span>
              <select
                value={cycleOffset}
                onChange={(e) => {
                  setCycleOffset(Number(e.target.value));
                  setDirty(true);
                }}
                className="px-1.5 py-0.5 border border-amber-300 rounded bg-white text-xs font-mono font-bold text-[#102A43]"
              >
                <option value={0}>{tr('Standar (+0)', '标准 (+0)')}</option>
                <option value={1}>{tr('Geser +1 minggu', '偏移 +1 周')}</option>
                <option value={2}>{tr('Geser +2 minggu', '偏移 +2 周')}</option>
              </select>
            </label>
          )}
        </div>

        {/* Shift & Status Legends */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
          <span className="font-semibold text-slate-500 mr-1">
            {tr('Warna Shift:', '班次颜色:')}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-sky-500 bg-[#38BDF8] text-[#082F49] font-semibold">
            {tr('Pagi (08:00–16:00)', '早班 (08:00–16:00)')}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-emerald-600 bg-[#4ADE80] text-[#052E16] font-semibold">
            {tr('Siang (16:00–24:00)', '中班 (16:00–24:00)')}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-pink-500 bg-[#F9A8D4] text-[#500724] font-semibold">
            {tr('Malam (24:00–08:00)', '夜班 (24:00–08:00)')}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-amber-500 bg-[#FEF08A] text-[#422006] font-semibold">
            {tr('Rabu = Overshift', '周三 = 换班 (Overshift)')}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-red-400 bg-red-100 text-red-700 font-bold">
            {tr('Tanggal Merah', '红日 / 节假日')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-slate-500 mr-1">
            {tr('Kode Absensi:', '考勤代码:')}
          </span>
          {(['OFF', 'SPL', 'SAKIT', 'IZIN', 'CFM', 'CT', 'CM'] as AttendanceStatusCode[]).map(
            (code) => {
              const meta = ATTENDANCE_STATUS_META[code];
              return (
                <span
                  key={code}
                  title={lang === 'zh' ? meta.shortDescZh : meta.shortDescId}
                  className={`inline-flex items-center px-2 py-0.5 rounded border font-semibold ${meta.badgeClass}`}
                >
                  {code}
                </span>
              );
            }
          )}
        </div>
      </div>

      {/* Feedback & Errors */}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Edit Mode Hint Banner */}
      {editMode && canEdit && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div className="space-y-0.5">
            <div className="font-bold">
              {tr('Mode Edit Aktif', '编辑模式已开启')}
            </div>
            <div>
              {tr(
                '• Klik kotak tanggal karyawan untuk memilih Hadir/Shift, OFF, SPL, SAKIT, IZIN, CFM, CT, atau CM. • Klik angka tanggal di header untuk mengatur Tanggal Merah atau Shift/Overshift. • Klik nama karyawan untuk menambahkan nama Mandarin. • Jangan lupa tekan Simpan Perubahan.',
                '• 点击员工日期格子可选择 出勤/班次、OFF、SPL、SAKIT、IZIN、CFM、CT、CM。• 点击表头日期可设置红日/节假日或手动调整班次/换班。• 点击员工姓名可添加中文别名。• 完成后请点击“保存更改”。'
              )}
            </div>
          </div>
        </div>
      )}

      {/* Attendance Spreadsheet Grid */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-16 text-center text-xs text-slate-500">
            {tr('Memuat jadwal absensi bulanan...', '正在加载月度考勤表...')}
          </div>
        ) : groupMembers.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">
              {tr(
                `Belum ada karyawan terdaftar di ${groupUnit}.`,
                `${groupUnit} 暂无已登记员工。`
              )}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {tr(
                'Tambahkan anggota grup pada menu Struktur Organisasi terlebih dahulu agar tabel absensi otomatis menyesuaikan jumlah karyawan per shift.',
                '请先在“组织架构”菜单中添加班组成员，考勤表将自动同步各班组人数。'
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px] leading-tight select-none">
              <thead>
                {/* Row 1: Top green banner matching reference image */}
                <tr>
                  <th className="sticky left-0 z-20 bg-[#4ADE80] text-[#052E16] font-display font-bold text-sm px-3 py-2 border border-slate-600 min-w-[168px] whitespace-nowrap">
                    QM. GP
                  </th>
                  <th
                    colSpan={days.length + 9}
                    className="bg-[#4ADE80] text-[#052E16] font-display font-bold text-sm sm:text-base px-4 py-2 border border-slate-600 tracking-wide text-center"
                  >
                    {lang === 'zh'
                      ? `${formatYearMonthZh(yearMonth)} ${groupUnit} 印尼员工排班考勤表 (${days[0]?.day}–${days[days.length - 1]?.day}日)`
                      : `ABSENSI BULANAN ${groupUnit} — ${formatYearMonthId(yearMonth).toUpperCase()} (TGL ${days[0]?.day}–${days[days.length - 1]?.day})`}
                  </th>
                </tr>

                {/* Row 2: Tanggal + Red Date Label */}
                <tr>
                  <th
                    rowSpan={4}
                    className="sticky left-0 z-20 bg-[#FACC15] text-[#1E293B] font-display font-bold text-lg px-3 py-2 border border-slate-600 align-middle text-center"
                  >
                    <div>{groupUnit}</div>
                    <div className="text-[11px] font-sans font-semibold text-amber-950 mt-0.5">
                      {groupMembers.length} {tr('Karyawan', '人')}
                    </div>
                  </th>
                  {days.map((d, idx) => (
                    <th
                      key={`date-${d.dateKey}`}
                      onClick={() => openDateConfigModal(d)}
                      title={
                        d.isRedDate
                          ? `${d.redDateLabel}${editMode ? ' · Klik untuk ubah' : ''}`
                          : editMode
                          ? tr('Klik untuk atur tanggal merah / shift', '点击设置红日/班次')
                          : d.dateKey
                      }
                      className={`px-1 py-1.5 border border-slate-600 text-center min-w-[58px] ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${
                        d.isRedDate
                          ? 'bg-red-100 text-red-700 font-bold'
                          : 'bg-white text-slate-900 font-bold'
                      } ${editMode && canEdit ? 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[#2563A6]' : ''}`}
                    >
                      <div className="text-xs font-mono leading-none">{d.day}</div>
                      {d.isRedDate && (
                        <div className="mt-0.5 text-[8.5px] font-extrabold uppercase tracking-tight text-red-700 bg-red-200/80 rounded px-0.5 leading-tight">
                          {tr('MERAH', '红日')}
                        </div>
                      )}
                    </th>
                  ))}
                  {/* Recap headers */}
                  {['H', 'OFF', 'SPL', 'S', 'I', 'CFM', 'CT', 'CM', tr('TDK HDR', '缺勤')].map(
                    (lbl, rIdx) => (
                      <th
                        key={`recap-${rIdx}`}
                        rowSpan={4}
                        className={`px-1.5 py-2 border border-slate-600 text-center font-bold text-[10px] min-w-[36px] ${
                          rIdx === 8
                            ? 'bg-pink-200 text-pink-950 min-w-[46px]'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {lbl}
                      </th>
                    )
                  )}
                </tr>

                {/* Row 3: Cycle Day Number (1..7, Thu..Wed) */}
                <tr>
                  {days.map((d, idx) => (
                    <th
                      key={`cyc-${d.dateKey}`}
                      className={`px-1 py-0.5 border border-slate-600 text-center font-mono text-[10px] font-semibold ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${d.isOvershift ? 'bg-yellow-100 text-amber-900' : 'bg-slate-50 text-slate-600'}`}
                    >
                      {d.cycleDayNumber}
                    </th>
                  ))}
                </tr>

                {/* Row 4: Day abbreviation */}
                <tr>
                  {days.map((d, idx) => (
                    <th
                      key={`dow-${d.dateKey}`}
                      className={`px-1 py-0.5 border border-slate-600 text-center text-[10px] font-bold ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${
                        d.isRedDate
                          ? 'bg-red-200 text-red-900'
                          : d.isOvershift
                          ? 'bg-[#FACC15] text-[#422006]'
                          : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {lang === 'zh' ? d.dayShortZh : d.dayShortId}
                    </th>
                  ))}
                </tr>

                {/* Row 5: Shift Label / OVERSHIFT Badge */}
                <tr>
                  {days.map((d, idx) => {
                    const shiftMeta = SHIFT_VISUAL_META[d.baseShift];
                    return (
                      <th
                        key={`sh-${d.dateKey}`}
                        onClick={() => openDateConfigModal(d)}
                        className={`px-0.5 py-0.5 border border-slate-600 text-center text-[8.5px] font-extrabold tracking-tight uppercase ${
                          blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                        } ${
                          d.isOvershift ? OVERSHIFT_META.headerClass : shiftMeta.headerClass
                        } ${editMode && canEdit ? 'cursor-pointer hover:opacity-90' : ''}`}
                      >
                        {d.isOvershift
                          ? tr('OVERSHIFT', '换班')
                          : lang === 'zh'
                          ? shiftMeta.labelZh
                          : shiftMeta.labelId}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {groupMembers.map((m) => {
                  const memberId = m.id || m.idCardNumber;
                  const alias = employeeAliases[memberId] || '';
                  const recap = summary.memberRecap[memberId];

                  return (
                    <tr key={memberId} className="hover:brightness-[0.98]">
                      {/* Sticky yellow employee name column */}
                      <td
                        onClick={() => openAliasModal(m)}
                        title={
                          editMode
                            ? tr('Klik untuk tambah/ubah nama Mandarin', '点击添加/修改中文名')
                            : `${m.fullName} · ${m.position} (${m.idCardNumber})`
                        }
                        className={`sticky left-0 z-10 bg-[#FDE047] text-[#0F172A] px-2.5 py-1.5 border border-slate-600 text-center font-bold ${
                          editMode && canEdit ? 'cursor-pointer hover:bg-[#FACC15]' : ''
                        }`}
                      >
                        <div className="text-[11px] leading-tight truncate max-w-[160px]">
                          {m.fullName}
                        </div>
                        {alias && (
                          <div className="text-[10px] font-semibold text-amber-950 leading-tight mt-0.5">
                            {alias}
                          </div>
                        )}
                        <div className="text-[9px] font-mono font-medium text-amber-900/80 leading-tight">
                          {m.idCardNumber}
                          {m.position === 'Penanggung Jawab'
                            ? ' · PJ'
                            : m.position === 'Wakil Penanggung Jawab'
                            ? ' · WPJ'
                            : ''}
                        </div>
                      </td>

                      {/* Attendance cells */}
                      {days.map((d, dIdx) => {
                        const status = getEffectiveCellStatus(records, memberId, d);
                        const isHadir = status === 'HADIR';
                        const statusMeta = ATTENDANCE_STATUS_META[status];
                        const bgClass = isHadir
                          ? d.isOvershift
                            ? OVERSHIFT_META.cellClass
                            : SHIFT_VISUAL_META[d.baseShift].cellClass
                          : statusMeta.cellClass;

                        return (
                          <td
                            key={`${memberId}-${d.dateKey}`}
                            className={`p-0 border border-slate-600 text-center align-middle h-[40px] ${
                              blockFirstDayIndices.has(dIdx)
                                ? 'border-l-[3px] border-l-slate-900'
                                : ''
                            } ${bgClass}`}
                          >
                            {editMode && canEdit ? (
                              <select
                                aria-label={`${m.fullName} ${d.dateKey}`}
                                value={status}
                                onChange={(e) =>
                                  handleCellChange(
                                    memberId,
                                    d,
                                    e.target.value as AttendanceStatusCode
                                  )
                                }
                                className="w-full h-full min-h-[38px] bg-transparent text-center text-[10px] font-bold focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#102A43] cursor-pointer px-0.5"
                              >
                                {ATTENDANCE_STATUS_CODES.map((code) => (
                                  <option
                                    key={code}
                                    value={code}
                                    className="bg-white text-slate-900 font-semibold"
                                  >
                                    {code === 'HADIR'
                                      ? `${d.hoursTop}-${d.hoursBottom}`
                                      : code}
                                  </option>
                                ))}
                              </select>
                            ) : isHadir ? (
                              <div className="flex flex-col items-center justify-center leading-[1.05] px-0.5 text-[9.5px] font-mono font-semibold">
                                <span>{d.hoursTop}</span>
                                <span>{d.hoursBottom}</span>
                              </div>
                            ) : (
                              <span className="text-[10.5px] tracking-tight font-extrabold">
                                {status}
                              </span>
                            )}
                          </td>
                        );
                      })}

                      {/* Per-employee recap columns */}
                      {recap && (
                        <>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-sky-50/70 text-slate-800">
                            {recap.counts.HADIR}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-red-50/50 text-red-700 font-semibold">
                            {recap.counts.OFF || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-indigo-50/60 text-indigo-800 font-semibold">
                            {recap.counts.SPL || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-orange-50/50 text-orange-800 font-semibold">
                            {recap.counts.SAKIT || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-amber-50/50 text-amber-800 font-semibold">
                            {recap.counts.IZIN || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-slate-50 text-slate-800 font-semibold">
                            {recap.counts.CFM || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-teal-50/60 text-teal-800 font-semibold">
                            {recap.counts.CT || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-purple-50/60 text-purple-800 font-semibold">
                            {recap.counts.CM || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10.5px] bg-pink-50 text-pink-900 font-extrabold">
                            {recap.totalAbsent}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}

                {/* Footer Row 1: TGL */}
                <tr>
                  <td className="sticky left-0 z-10 bg-[#FACC15] text-[#0F172A] font-display font-bold text-xs px-2 py-1.5 border border-slate-600 text-center">
                    TGL
                  </td>
                  {days.map((d, idx) => (
                    <td
                      key={`ftgl-${d.dateKey}`}
                      className={`py-1 border border-slate-600 text-center font-mono font-bold text-[10.5px] ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${d.isRedDate ? 'bg-red-100 text-red-700' : 'bg-white text-slate-800'}`}
                    >
                      {d.day}
                    </td>
                  ))}
                  <td colSpan={9} className="border border-slate-600 bg-slate-100" />
                </tr>

                {/* Footer Row 2: JUMLAH TIDAK HADIR (matches pink bar in reference photo) */}
                <tr>
                  <td className="sticky left-0 z-10 bg-[#EC4899] text-white font-bold text-[10px] px-2 py-1.5 border border-slate-600 text-center uppercase tracking-wide">
                    {tr('JUMLAH TIDAK HADIR', '缺勤人数')}
                  </td>
                  {summary.absentPerDay.map((cnt, idx) => (
                    <td
                      key={`fabs-${days[idx].dateKey}`}
                      className={`py-1 border border-slate-600 text-center font-mono font-extrabold text-[11px] bg-pink-100 text-pink-950 ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      }`}
                    >
                      {cnt}
                    </td>
                  ))}
                  <td colSpan={8} className="border border-slate-600 bg-pink-100" />
                  <td className="border border-slate-600 bg-pink-200 text-pink-950 font-mono font-extrabold text-center text-[11px]">
                    {summary.totalAbsentAll}
                  </td>
                </tr>

                {/* Footer Row 3: Total Karyawan + Day Abbreviation & Hadir Count */}
                <tr>
                  <td className="sticky left-0 z-10 bg-[#FACC15] text-[#0F172A] font-display font-bold text-base px-2 py-1.5 border border-slate-600 text-center">
                    {groupMembers.length}
                  </td>
                  {days.map((d, idx) => (
                    <td
                      key={`ftot-${d.dateKey}`}
                      className={`py-1 border border-slate-600 text-center font-mono text-[9.5px] leading-tight ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${d.isOvershift ? 'bg-yellow-200 text-amber-950 font-bold' : 'bg-slate-50 text-slate-700'}`}
                    >
                      <div className="font-bold">{lang === 'zh' ? d.dayShortZh : d.dayShortId}</div>
                      <div className="text-[9px] text-emerald-800 font-semibold">
                        {summary.presentPerDay[idx]}
                        {summary.splPerDay[idx] > 0 ? `+${summary.splPerDay[idx]}` : ''}
                      </div>
                    </td>
                  ))}
                  <td
                    colSpan={9}
                    className="border border-slate-600 bg-slate-100 text-[9.5px] text-slate-600 text-center font-medium px-2"
                  >
                    {tr('Total Hadir (incl. SPL)', '出勤总计（含 SPL）')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Red Dates List & Sheet Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="text-xs font-bold text-red-700">
            {tr('Daftar Tanggal Merah pada Periode Ini', '本期红日 / 节假日列表')} (
            {redDatesInRange.length})
          </div>
          {redDatesInRange.length === 0 ? (
            <p className="text-xs text-slate-500">
              {tr('Tidak ada tanggal merah pada rentang tanggal ini.', '当前日期范围内无红日。')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {redDatesInRange.map((d) => (
                <span
                  key={d.dateKey}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-50 border border-red-200 text-red-800 text-[11px] font-medium"
                >
                  <span className="font-mono font-bold">
                    {d.day}/{yearMonth.split('-')[1]}
                  </span>
                  <span>· {d.redDateLabel}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#102A43]">
              {tr('Catatan Absensi Bulanan', '月度考勤备注')}
            </span>
            {savedSnapshot.updatedByName && (
              <span className="text-[10px] text-slate-400">
                {tr('Terakhir diperbarui:', '最后更新:')} {savedSnapshot.updatedByName}
                {savedSnapshot.updatedAtText ? ` · ${savedSnapshot.updatedAtText}` : ''}
              </span>
            )}
          </div>
          {editMode && canEdit ? (
            <textarea
              rows={2}
              value={notes}
              maxLength={1000}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder={tr(
                'Contoh: Penyesuaian jadwal overshift Rabu, lembur khusus akhir bulan...',
                '例如：周三换班安排调整、月底加班说明...'
              )}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
            />
          ) : (
            <p className="text-xs text-slate-600 whitespace-pre-line">
              {notes || tr('Belum ada catatan tambahan untuk periode ini.', '本期暂无补充备注。')}
            </p>
          )}
        </div>
      </div>

      {/* Date Header Edit Modal (Tanggal Merah & Shift Override) */}
      {activeDateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleApplyDateConfig}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-bold text-base text-[#102A43]">
                {tr('Atur Tanggal', '设置日期')} {activeDateModal.dateKey} (
                {lang === 'zh' ? activeDateModal.dayFullZh : activeDateModal.dayFullId})
              </h4>
              <button
                type="button"
                onClick={() => setActiveDateModal(null)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalIsRed}
                  onChange={(e) => setModalIsRed(e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
                <span>{tr('Tandai sebagai Tanggal Merah', '标记为红日 / 节假日')}</span>
              </label>

              {modalIsRed && (
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    {tr('Keterangan Libur / Tanggal Merah', '节假日说明')}
                  </label>
                  <input
                    type="text"
                    value={modalRedLabel}
                    maxLength={80}
                    onChange={(e) => setModalRedLabel(e.target.value)}
                    placeholder={tr('Contoh: Cuti Bersama Natal', '例如：圣诞调休')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {tr('Jadwal Shift / Overshift', '班次 / 换班设置')}
                </label>
                <select
                  value={modalShiftOverride}
                  onChange={(e) => setModalShiftOverride(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="AUTO">
                    {tr(
                      'Otomatis (Ikuti Rotasi Mingguan & Rabu Overshift)',
                      '自动（遵循每周轮班及周三换班）'
                    )}
                  </option>
                  <option value="PAGI">{tr('Pagi — Biru (08:00–16:00)', '早班 — 蓝色 (08:00–16:00)')}</option>
                  <option value="SIANG">{tr('Siang — Hijau (16:00–24:00)', '中班 — 绿色 (16:00–24:00)')}</option>
                  <option value="MALAM">{tr('Malam — Merah Muda (24:00–08:00)', '夜班 — 粉色 (24:00–08:00)')}</option>
                  <option value="OVERSHIFT_PAGI">
                    {tr('Overshift Pagi — Kuning (08:00–20:00)', '早班换班 — 黄色 (08:00–20:00)')}
                  </option>
                  <option value="OVERSHIFT_SIANG">
                    {tr('Overshift Siang — Kuning (20:00–08:00)', '中班换班 — 黄色 (20:00–08:00)')}
                  </option>
                  <option value="OVERSHIFT_OFF">
                    {tr('Overshift Transisi — Kuning (OFF)', '换班过渡 — 黄色 (OFF)')}
                  </option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveDateModal(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {tr('Terapkan', '应用')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Employee Mandarin Alias Modal */}
      {aliasTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleApplyAlias}
            className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-bold text-sm text-[#102A43]">
                {tr('Nama Mandarin / Alias', '中文别名 / 简称')}
              </h4>
              <button
                type="button"
                onClick={() => setAliasTarget(null)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600">
              <span className="font-bold text-[#102A43]">{aliasTarget.fullName}</span> (
              {aliasTarget.idCardNumber})
            </div>
            <input
              type="text"
              value={aliasInput}
              maxLength={60}
              onChange={(e) => setAliasInput(e.target.value)}
              placeholder={tr('Contoh: 阿里发由', '例如：阿里发由')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAliasTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {tr('Simpan Alias', '保存别名')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
