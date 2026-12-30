import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FilePlus2,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { ATTENDANCE_GROUPS, type AttendanceDayInfo, type AttendanceGroup } from '../lib/attendanceUtils';
import {
  TTRI_LOGO_PATH,
  deleteEmployeePointForm,
  listEmployeePointForms,
  mapPositionToBilingual,
  saveEmployeePointForm,
} from '../lib/attendanceFormsService';
import { exportPointFormToExcel } from '../lib/exportAttendanceFormsExcel';
import type {
  EmployeePointFormDoc,
  EmployeePointFormEntry,
  OrgMember,
} from '../types/qmgp';

interface EmployeePointFormPanelProps {
  groupUnit: AttendanceGroup;
  onSelectGroup: (g: AttendanceGroup) => void;
  days: AttendanceDayInfo[];
  allOrgMembers: OrgMember[];
  isAdminFullAccess: boolean;
  canApprove: boolean;
  userAssignedGroup: AttendanceGroup | null;
}

function makeEmptyEntry(): EmployeePointFormEntry {
  return {
    id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: new Date().toISOString().slice(0, 10),
    description: '',
    points: -5,
  };
}

export function EmployeePointFormPanel({
  groupUnit,
  onSelectGroup,
  days,
  allOrgMembers,
  isAdminFullAccess,
  canApprove,
  userAssignedGroup,
}: EmployeePointFormPanelProps) {
  const { profile } = useAuth();
  const { tr } = useLanguage();

  const defaultPeriodStart = days[0]?.dateKey || new Date().toISOString().slice(0, 10);
  const defaultPeriodEnd = days[Math.min(6, Math.max(0, days.length - 1))]?.dateKey || defaultPeriodStart;

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formGroup, setFormGroup] = useState<AttendanceGroup>(groupUnit);
  const [employeeId, setEmployeeId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [employeeIdCard, setEmployeeIdCard] = useState('');
  const [companyLabel, setCompanyLabel] = useState('TTRI');
  const [positionIdLabel, setPositionIdLabel] = useState('PENGUJI BILLET');
  const [positionZhLabel, setPositionZhLabel] = useState('钢坯检验员');
  const [periodStart, setPeriodStart] = useState(defaultPeriodStart);
  const [periodEnd, setPeriodEnd] = useState(defaultPeriodEnd);
  const [evaluatorName, setEvaluatorName] = useState('');
  const [basePoints, setBasePoints] = useState<number>(100);
  const [showTotalEarned, setShowTotalEarned] = useState<boolean>(true);
  const [showLogoOnPrint, setShowLogoOnPrint] = useState<boolean>(true);
  const [entries, setEntries] = useState<EmployeePointFormEntry[]>([makeEmptyEntry()]);

  const [savedForms, setSavedForms] = useState<EmployeePointFormDoc[]>([]);
  const [listFilterGroup, setListFilterGroup] = useState<AttendanceGroup | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const [loadingList, setLoadingList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canEditGroup = useCallback(
    (targetGroup: AttendanceGroup) => {
      if (isAdminFullAccess || canApprove) return true;
      if (!userAssignedGroup) return true;
      return userAssignedGroup === targetGroup;
    },
    [isAdminFullAccess, canApprove, userAssignedGroup]
  );

  // Sync default group when switching outside
  useEffect(() => {
    if (!editingId) {
      setFormGroup(groupUnit);
    }
  }, [groupUnit, editingId]);

  const loadForms = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await listEmployeePointForms('ALL');
      setSavedForms(list);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat riwayat form poin.', '加载评分表历史记录失败。'));
    } finally {
      setLoadingList(false);
    }
  }, [tr]);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  // Members matching selected formGroup (for quick auto-fill)
  const groupMemberOptions = useMemo(() => {
    if (formGroup === 'REGULER') {
      return [...allOrgMembers].sort((a, b) => a.fullName.localeCompare(b.fullName, 'id-ID'));
    }
    return allOrgMembers
      .filter((m) => m.groupUnit === formGroup)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id-ID'));
  }, [allOrgMembers, formGroup]);

  const handlePickEmployee = (selectedMemberId: string) => {
    setEmployeeId(selectedMemberId);
    const m = allOrgMembers.find((x) => x.id === selectedMemberId);
    if (!m) return;
    setEmployeeName(m.fullName);
    setEmployeeIdCard(m.idCardNumber || '');
    const pos = mapPositionToBilingual(m.position);
    setPositionIdLabel(pos.id);
    setPositionZhLabel(pos.zh);
    const targetG = (ATTENDANCE_GROUPS.includes(m.groupUnit as AttendanceGroup)
      ? m.groupUnit
      : formGroup) as AttendanceGroup;
    setFormGroup(targetG);

    // Auto-fill evaluator from that group's Foreman/PJ if blank
    const grpPj = allOrgMembers.find(
      (x) =>
        x.groupUnit === targetG &&
        ['Foreman', 'Penanggung Jawab', 'Wakil Foreman', 'Wakil Penanggung Jawab'].includes(x.position)
    );
    if (grpPj) {
      setEvaluatorName(grpPj.fullName);
    } else if (profile?.displayName) {
      setEvaluatorName(profile.displayName);
    }
  };

  const resetNewForm = () => {
    setEditingId(undefined);
    setFormGroup(groupUnit);
    setEmployeeId('');
    setEmployeeName('');
    setEmployeeIdCard('');
    setCompanyLabel('TTRI');
    setPositionIdLabel('PENGUJI BILLET');
    setPositionZhLabel('钢坯检验员');
    setPeriodStart(defaultPeriodStart);
    setPeriodEnd(defaultPeriodEnd);
    const grpPj = allOrgMembers.find(
      (x) =>
        x.groupUnit === groupUnit &&
        ['Foreman', 'Penanggung Jawab', 'Wakil Foreman', 'Wakil Penanggung Jawab'].includes(x.position)
    );
    setEvaluatorName(grpPj?.fullName || profile?.displayName || '');
    setBasePoints(100);
    setShowTotalEarned(true);
    setEntries([makeEmptyEntry()]);
    setFeedback(null);
    setErrorMsg(null);
  };

  const loadExistingForm = (docItem: EmployeePointFormDoc, asDuplicate = false) => {
    setEditingId(asDuplicate ? undefined : docItem.id);
    setFormGroup(docItem.groupUnit);
    setEmployeeId(docItem.employeeId || '');
    setEmployeeName(docItem.employeeName || '');
    setEmployeeIdCard(docItem.employeeIdCard || '');
    setCompanyLabel(docItem.companyLabel || 'TTRI');
    setPositionIdLabel(docItem.positionIdLabel || 'PENGUJI BILLET');
    setPositionZhLabel(docItem.positionZhLabel || '钢坯检验员');
    setPeriodStart(docItem.periodStart || defaultPeriodStart);
    setPeriodEnd(docItem.periodEnd || defaultPeriodEnd);
    setEvaluatorName(docItem.evaluatorName || '');
    setBasePoints(Number.isFinite(Number(docItem.basePoints)) ? Number(docItem.basePoints) : 100);
    setShowTotalEarned(Boolean(docItem.showTotalEarned));
    setEntries(
      docItem.entries && docItem.entries.length > 0
        ? docItem.entries.map((e) => ({ ...e }))
        : [makeEmptyEntry()]
    );
    setFeedback(
      asDuplicate
        ? tr('Form diduplikasi. Silakan ubah data & simpan sebagai form baru.', '已复制表单，请修改后保存。')
        : tr(`Form ${docItem.employeeName} dimuat untuk diedit.`, `已加载 ${docItem.employeeName} 的评分表。`)
    );
    setErrorMsg(null);
  };

  const totalDelta = useMemo(
    () => entries.reduce((sum, e) => sum + (Number.isFinite(Number(e.points)) ? Number(e.points) : 0), 0),
    [entries]
  );

  const totalEarned = basePoints + totalDelta;

  const updateEntry = (id: string, patch: Partial<EmployeePointFormEntry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => (prev.length <= 1 ? prev : prev.filter((e) => e.id !== id)));
  };

  const handleSave = async () => {
    if (!profile) return;
    if (!employeeName.trim()) {
      setErrorMsg(tr('Nama karyawan wajib diisi.', '请填写员工姓名。'));
      return;
    }
    if (!canEditGroup(formGroup)) {
      setErrorMsg(
        tr(
          `Anda tidak memiliki akses edit form poin untuk ${formGroup}.`,
          `您无权编辑 ${formGroup} 的扣分表。`
        )
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const saved = await saveEmployeePointForm(
        {
          id: editingId,
          groupUnit: formGroup,
          employeeId,
          employeeName: employeeName.trim(),
          employeeIdCard: employeeIdCard.trim(),
          companyLabel: companyLabel.trim() || 'TTRI',
          positionIdLabel: positionIdLabel.trim() || 'PENGUJI BILLET',
          positionZhLabel: positionZhLabel.trim(),
          periodStart,
          periodEnd,
          evaluatorName: evaluatorName.trim(),
          basePoints: Number(basePoints) || 100,
          showTotalEarned,
          entries,
        },
        { uid: profile.uid, name: profile.displayName }
      );
      setEditingId(saved.id);
      await loadForms();
      setFeedback(
        tr(
          `Form pemotongan poin ${saved.employeeName} (${saved.groupUnit}) berhasil disimpan.`,
          `${saved.employeeName}（${saved.groupUnit}）的评分扣分表已保存。`
        )
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menyimpan form pemotongan poin.', '保存评分扣分表失败。'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: EmployeePointFormDoc) => {
    if (!item.id || !canEditGroup(item.groupUnit)) return;
    try {
      await deleteEmployeePointForm(item.id);
      if (editingId === item.id) resetNewForm();
      await loadForms();
      setFeedback(tr(`Form ${item.employeeName} telah dihapus.`, `已删除 ${item.employeeName} 的评分表。`));
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghapus form.', '删除表单失败。'));
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await exportPointFormToExcel({
        id: editingId,
        organizationId: 'PT_TTRI_QMGP',
        groupUnit: formGroup,
        employeeId,
        employeeName: employeeName || 'Karyawan',
        employeeIdCard,
        companyLabel,
        positionIdLabel,
        positionZhLabel,
        periodStart,
        periodEnd,
        evaluatorName,
        basePoints: Number(basePoints) || 100,
        showTotalEarned,
        entries,
        updatedBy: profile?.uid || '',
        updatedByName: profile?.displayName || '',
      });
      setFeedback(
        tr('File Excel Form Pemotongan Poin berhasil diunduh.', '员工绩效扣分表 Excel 已下载。')
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengunduh Excel.', '导出 Excel 失败。'));
    } finally {
      setExporting(false);
    }
  };

  const filteredSavedForms = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return savedForms.filter((f) => {
      if (listFilterGroup !== 'ALL' && f.groupUnit !== listFilterGroup) return false;
      if (!q) return true;
      return (
        (f.employeeName || '').toLowerCase().includes(q) ||
        (f.employeeIdCard || '').toLowerCase().includes(q) ||
        (f.evaluatorName || '').toLowerCase().includes(q) ||
        (f.groupUnit || '').toLowerCase().includes(q)
      );
    });
  }, [savedForms, listFilterGroup, searchTerm]);

  const formattedPeriod =
    periodStart && periodEnd
      ? `${periodStart.replace(/-/g, '.')} - ${periodEnd.replace(/-/g, '.')}`
      : (periodStart || periodEnd).replace(/-/g, '.');

  const editable = canEditGroup(formGroup);

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h4 className="font-display font-bold text-sm sm:text-base text-[#102A43]">
              {tr('FORM PEMOTONGAN POIN / PENILAIAN KINERJA KARYAWAN', '员工绩效评分 / 扣分表')}
            </h4>
            <p className="text-xs text-slate-500">
              {tr(
                'Berlaku untuk seluruh GRUP A, GRUP B, GRUP C, dan REGULER. Bisa diedit, disimpan ke cloud, dicetak (PDF), & diunduh sebagai Excel.',
                '适用于 A、B、C 班组及常规班。支持在线编辑、云端保存、打印 (PDF) 与导出 Excel。'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetNewForm}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold min-h-[38px] cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{tr('Form Baru', '新建')}</span>
            </button>
            <button
              type="button"
              disabled={saving || !editable}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1d4f85] text-white text-xs font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? tr('Menyimpan...', '保存中...') : tr('Simpan Form', '保存表单')}</span>
            </button>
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

        {/* Group & Quick Employee Selector */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {ATTENDANCE_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setFormGroup(g);
                  onSelectGroup(g);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  formGroup === g ? 'bg-amber-400 text-[#102A43]' : 'text-slate-600 hover:text-[#102A43]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <select
            value={employeeId}
            onChange={(e) => handlePickEmployee(e.target.value)}
            disabled={!editable}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-[#102A43] min-w-[220px]"
          >
            <option value="">{tr('— Pilih Karyawan dari Grup —', '— 选择班组员工自动填入 —')}</option>
            {groupMemberOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} ({m.idCardNumber}) · {m.groupUnit}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 ml-auto">
            <input
              type="checkbox"
              checked={showTotalEarned}
              onChange={(e) => setShowTotalEarned(e.target.checked)}
              className="rounded"
            />
            <span>{tr('Tampilkan Total Skor', '显示总得分')}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={showLogoOnPrint}
              onChange={(e) => setShowLogoOnPrint(e.target.checked)}
              className="rounded"
            />
            <span>{tr('Logo TTRI', 'TTRI 标志')}</span>
          </label>
        </div>

        {/* Period & Base Score */}
        <div className="flex flex-wrap items-center gap-3 text-xs pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">{tr('Periode Mulai:', '开始日期:')}</span>
            <input
              type="date"
              value={periodStart}
              disabled={!editable}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="px-2 py-1 rounded border border-slate-300 text-xs font-mono"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">{tr('s/d:', '至:')}</span>
            <input
              type="date"
              value={periodEnd}
              disabled={!editable}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="px-2 py-1 rounded border border-slate-300 text-xs font-mono"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">{tr('Poin Dasar:', '基准分:')}</span>
            <input
              type="number"
              min={0}
              max={1000}
              value={basePoints}
              disabled={!editable}
              onChange={(e) => setBasePoints(Number(e.target.value) || 0)}
              className="w-20 px-2 py-1 rounded border border-slate-300 text-xs font-mono text-center"
            />
          </label>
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

      {/* Printable Exact Replica Sheet */}
      <div
        className="print-sheet bg-white border border-slate-300 shadow-sm p-4 sm:p-6 overflow-x-auto print:border-0 print:shadow-none print:p-0 text-black"
        style={{ fontFamily: '"Times New Roman", Times, serif' }}
      >
        <table className="w-full min-w-[780px] border-collapse border-2 border-black text-[12px] print:min-w-0">
          <tbody>
            {/* Title Row */}
            <tr>
              <td colSpan={6} className="border border-black py-2 px-3 text-center relative">
                {showLogoOnPrint && (
                  <img
                    src={TTRI_LOGO_PATH}
                    alt="TTRI"
                    className="h-9 w-auto object-contain absolute left-2 top-1/2 -translate-y-1/2"
                  />
                )}
                <div className="font-bold text-[14px] leading-snug">
                  Form penilaian kinerja karyawan indonesia Divisi INSPEKSI BILLET Dept Quality Management
                </div>
                <div className="font-bold text-[13px] leading-snug">
                  质量管理部-炼钢检验科印尼籍员工绩效评分表
                </div>
              </td>
            </tr>

            {/* Row 1 Info Grid */}
            <tr>
              <td className="border border-black p-2 text-center font-bold w-[12%] leading-tight">
                Perusahaan<br />公司
              </td>
              <td className="border border-black p-1 text-center font-bold w-[16%]">
                {editable ? (
                  <input
                    value={companyLabel}
                    onChange={(e) => setCompanyLabel(e.target.value)}
                    className="w-full text-center font-bold bg-transparent focus:bg-sky-50 outline-none py-1"
                  />
                ) : (
                  companyLabel
                )}
              </td>
              <td className="border border-black p-2 text-center font-bold w-[12%] leading-tight">
                Nama<br />姓名
              </td>
              <td className="border border-black p-1 text-center font-bold w-[22%]">
                {editable ? (
                  <input
                    value={employeeName}
                    onChange={(e) => setEmployeeName(e.target.value)}
                    placeholder="NAMA KARYAWAN"
                    className="w-full text-center font-bold bg-transparent focus:bg-sky-50 outline-none py-1 uppercase"
                  />
                ) : (
                  employeeName
                )}
              </td>
              <td className="border border-black p-2 text-center font-bold w-[20%] leading-tight">
                No Id<br />工号
              </td>
              <td className="border border-black p-1 text-center font-bold w-[18%]">
                {editable ? (
                  <input
                    value={employeeIdCard}
                    onChange={(e) => setEmployeeIdCard(e.target.value)}
                    placeholder="8051xxxx"
                    className="w-full text-center font-bold bg-transparent focus:bg-sky-50 outline-none py-1"
                  />
                ) : (
                  employeeIdCard
                )}
              </td>
            </tr>

            {/* Row 2 Info Grid */}
            <tr>
              <td className="border border-black p-2 text-center font-bold leading-tight">
                Jabatan<br />岗位
              </td>
              <td className="border border-black p-1 text-center font-bold leading-tight">
                {editable ? (
                  <div className="space-y-0.5">
                    <input
                      value={positionIdLabel}
                      onChange={(e) => setPositionIdLabel(e.target.value)}
                      className="w-full text-center font-bold text-[11px] bg-transparent focus:bg-sky-50 outline-none"
                    />
                    <input
                      value={positionZhLabel}
                      onChange={(e) => setPositionZhLabel(e.target.value)}
                      className="w-full text-center font-bold text-[11px] bg-transparent focus:bg-sky-50 outline-none"
                    />
                  </div>
                ) : (
                  <>
                    <div>{positionIdLabel}</div>
                    <div>{positionZhLabel}</div>
                  </>
                )}
              </td>
              <td className="border border-black p-2 text-center font-bold leading-tight">
                Periode Penilaian<br />评分期
              </td>
              <td className="border border-black p-2 text-center font-bold">
                {formattedPeriod}
              </td>
              <td className="border border-black p-2 text-center font-bold leading-tight">
                Penanggung Jawab Penilai<br />评分负责人
              </td>
              <td className="border border-black p-1 text-center font-bold">
                {editable ? (
                  <input
                    value={evaluatorName}
                    onChange={(e) => setEvaluatorName(e.target.value)}
                    placeholder="NAMA PJ PENILAI"
                    className="w-full text-center font-bold bg-transparent focus:bg-sky-50 outline-none py-1 uppercase"
                  />
                ) : (
                  evaluatorName
                )}
              </td>
            </tr>

            {/* Banner Row */}
            <tr>
              <td colSpan={6} className="border border-black py-2 text-center font-bold text-[13px] leading-snug">
                Penilaian (Total {basePoints} Poin)<br />
                评分（共{basePoints}分）
              </td>
            </tr>

            {/* Column Headers */}
            <tr>
              <td className="border border-black p-2 text-center leading-tight">
                No<br />序号
              </td>
              <td className="border border-black p-2 text-center leading-tight">
                Tanggal<br />日期
              </td>
              <td colSpan={2} className="border border-black p-2 text-center leading-tight">
                Keterangan (Pelanggaran yang dilakukan/Bonus kinerja)<br />
                备注（违规行为/绩效奖金）
              </td>
              <td className="border border-black p-2 text-center leading-tight">
                +/- poin<br />加/减分
              </td>
              <td className="border border-black p-2 text-center leading-tight">
                Ttd Karyawan<br />员工签字
              </td>
            </tr>

            {/* Dynamic Entries */}
            {entries.map((entry, idx) => (
              <tr key={entry.id}>
                <td className="border border-black p-2 text-center align-middle relative group">
                  <span>{idx + 1}</span>
                  {editable && entries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      title={tr('Hapus baris', '删除行')}
                      className="no-print absolute top-1 left-1 p-0.5 text-red-500 hover:text-red-700 opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </td>
                <td className="border border-black p-1 text-center align-middle">
                  {editable ? (
                    <input
                      type="text"
                      value={entry.date}
                      onChange={(e) => updateEntry(entry.id, { date: e.target.value })}
                      placeholder="YYYY/MM/DD"
                      className="w-full text-center bg-transparent focus:bg-sky-50 outline-none py-1 text-[11.5px]"
                    />
                  ) : (
                    (entry.date || '').replace(/-/g, '/')
                  )}
                </td>
                <td colSpan={2} className="border border-black p-2 text-center align-middle">
                  {editable ? (
                    <textarea
                      rows={4}
                      value={entry.description}
                      onChange={(e) => updateEntry(entry.id, { description: e.target.value })}
                      placeholder={tr(
                        'Contoh: 2026/12/25 PUNTUNG ROKOK DIDEPAN KONTENER JETTY TIDAK DIBERSIHKAN\n"Menurut sistem penilaian kinerja karyawan" Pemeriksaan internal departemen...\n-5 poin/kali',
                        '例如：填写违规行为或绩效奖金说明及扣分/加分依据'
                      )}
                      className="w-full text-center bg-transparent focus:bg-sky-50 outline-none resize-y text-[11.5px] leading-snug"
                    />
                  ) : (
                    <div className="whitespace-pre-line leading-snug">{entry.description}</div>
                  )}
                </td>
                <td className="border border-black p-1 text-center align-middle">
                  {editable ? (
                    <input
                      type="number"
                      step="0.5"
                      value={entry.points}
                      onChange={(e) => updateEntry(entry.id, { points: Number(e.target.value) })}
                      className="w-full text-center font-bold bg-transparent focus:bg-sky-50 outline-none py-1 text-[13px]"
                    />
                  ) : (
                    <span className="font-bold text-[13px]">{entry.points}</span>
                  )}
                </td>
                <td className="border border-black h-[96px]" />
              </tr>
            ))}

            {/* Add Row button (hidden when printing) */}
            {editable && (
              <tr className="no-print">
                <td colSpan={6} className="border border-black p-1.5 bg-slate-50 text-center">
                  <button
                    type="button"
                    onClick={() => setEntries((prev) => [...prev, makeEmptyEntry()])}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-xs font-sans font-semibold text-[#102A43] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr('Tambah Baris Pelanggaran / Bonus', '添加扣分/加分记录')}</span>
                  </button>
                </td>
              </tr>
            )}

            {/* Total +/- Poin */}
            <tr>
              <td colSpan={5} className="border border-black p-2 text-center font-bold leading-tight">
                Total +/- Poin<br />加/减(共）
              </td>
              <td className="border border-black p-2 text-center font-bold text-[13px]">
                {totalDelta > 0 ? `+${totalDelta}` : totalDelta}
              </td>
            </tr>

            {/* Total Pendapatan Poin */}
            <tr>
              <td colSpan={5} className="border border-black p-2 text-center font-bold leading-tight">
                Total Pendapatan Poin<br />共得分
              </td>
              <td className="border border-black p-2 text-center font-bold text-[13px]">
                {showTotalEarned ? totalEarned : ''}
              </td>
            </tr>

            {/* PENANGGUNG JAWAB */}
            <tr>
              <td colSpan={5} className="border border-black p-3 text-center font-bold">
                PENANGGUNG JAWAB
              </td>
              <td className="border border-black p-2 h-[44px]" />
            </tr>
          </tbody>
        </table>
      </div>

      {/* Saved Forms List (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h5 className="font-display font-bold text-sm text-[#102A43]">
            {tr('Riwayat Form Pemotongan Poin Tersimpan', '已保存的员工扣分表')} ({filteredSavedForms.length})
          </h5>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={tr('Cari nama / ID...', '搜索姓名/工号...')}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs w-[180px]"
              />
            </div>
            <select
              value={listFilterGroup}
              onChange={(e) => setListFilterGroup(e.target.value as AttendanceGroup | 'ALL')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">{tr('Semua Grup', '全部班组')}</option>
              {ATTENDANCE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={loadForms}
              disabled={loadingList}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 text-left">
                <th className="py-2 px-3">{tr('Nama Karyawan', '姓名')}</th>
                <th className="py-2 px-3">{tr('No ID', '工号')}</th>
                <th className="py-2 px-3">{tr('Grup', '班组')}</th>
                <th className="py-2 px-3">{tr('Periode', '评分期')}</th>
                <th className="py-2 px-3 text-center">{tr('Total +/-', '加/减分')}</th>
                <th className="py-2 px-3 text-center">{tr('Skor Akhir', '总得分')}</th>
                <th className="py-2 px-3 text-right">{tr('Aksi', '操作')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredSavedForms.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    {tr('Belum ada form pemotongan poin yang disimpan.', '暂无已保存的扣分表。')}
                  </td>
                </tr>
              ) : (
                filteredSavedForms.map((item) => {
                  const delta = (item.entries || []).reduce(
                    (s, e) => s + (Number.isFinite(Number(e.points)) ? Number(e.points) : 0),
                    0
                  );
                  const earned = (Number(item.basePoints) || 100) + delta;
                  const canDel = canEditGroup(item.groupUnit);
                  return (
                    <tr
                      key={item.id}
                      className={`border-b border-slate-100 hover:bg-slate-50 ${
                        editingId === item.id ? 'bg-sky-50/70' : ''
                      }`}
                    >
                      <td className="py-2 px-3 font-semibold text-[#102A43]">{item.employeeName}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{item.employeeIdCard}</td>
                      <td className="py-2 px-3">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-semibold text-[10.5px]">
                          {item.groupUnit}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600">
                        {(item.periodStart || '').replace(/-/g, '.')} - {(item.periodEnd || '').replace(/-/g, '.')}
                      </td>
                      <td className={`py-2 px-3 text-center font-bold ${delta < 0 ? 'text-red-700' : delta > 0 ? 'text-emerald-700' : 'text-slate-600'}`}>
                        {delta > 0 ? `+${delta}` : delta}
                      </td>
                      <td className="py-2 px-3 text-center font-bold text-[#102A43]">{earned}</td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => loadExistingForm(item, false)}
                            className="px-2 py-1 rounded bg-sky-50 border border-sky-200 text-sky-900 hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
                          >
                            {tr('Buka / Edit', '打开/编辑')}
                          </button>
                          <button
                            type="button"
                            onClick={() => loadExistingForm(item, true)}
                            title={tr('Duplikasi', '复制')}
                            className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportPointFormToExcel(item)}
                            title={tr('Unduh Excel', '导出 Excel')}
                            className="p-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canDel && (
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              title={tr('Hapus', '删除')}
                              className="p-1 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
