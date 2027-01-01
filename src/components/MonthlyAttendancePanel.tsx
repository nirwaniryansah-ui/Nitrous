import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ClipboardCheck,
  Download,
  Edit3,
  FileWarning,
  Info,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { WeeklyAttendanceFormPanel } from './WeeklyAttendanceFormPanel';
import { EmployeePointFormPanel } from './EmployeePointFormPanel';
import { CollectiveOvertimeFormPanel } from './CollectiveOvertimeFormPanel';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { listOrgMembers } from '../lib/dbService';
import {
  decideMonthlyAttendanceApproval,
  getMonthlyAttendanceSheet,
  reopenMonthlyAttendanceForRevision,
  saveMonthlyAttendanceSheet,
  submitMonthlyAttendanceByPj,
  verifyMonthlyAttendanceByAdmin,
} from '../lib/attendanceService';
import {
  ATTENDANCE_BOTTOM_WARNINGS,
  ATTENDANCE_GROUPS,
  ATTENDANCE_LEGEND_PAIRS,
  ATTENDANCE_STATUS_META,
  NATIONAL_HOLIDAYS,
  OVERSHIFT_META,
  REGULER_VISUAL_META,
  SHIFT_VISUAL_META,
  attendanceCellKey,
  buildAttendanceDays,
  formatCyclePeriodLabel,
  getCurrentYearMonth,
  getEffectiveCellStatus,
  groupDaysByMonth,
  resolveSheetRoster,
  shiftYearMonth,
  stripLegacyShiftSundays,
  type AttendanceDayInfo,
  type AttendanceGroup,
  type AttendanceRangeMode,
  type AttendanceRosterEntry,
} from '../lib/attendanceUtils';
import {
  EMPLOYEE_DOC_PREFIX,
  extractEmployeeDocIdFromEmail,
  normalizeEmployeeIdKey,
} from '../lib/employeeAuth';
import { exportMonthlyAttendanceToExcel } from '../lib/exportAttendanceExcel';
import {
  ATTENDANCE_SELECT_CODES,
  ORG_GROUP_UNITS,
  generateDocId,
  type AttendanceApprovalStatus,
  type AttendanceShiftOverride,
  type AttendanceStatusCode,
  type ManualAttendanceMember,
  type OrgMember,
} from '../types/qmgp';

interface MonthlyAttendancePanelProps {
  canEdit: boolean;
  canAdminVerify: boolean;
  canApprove: boolean;
  isAdminFullAccess?: boolean;
}

export function MonthlyAttendancePanel({
  canEdit,
  canAdminVerify,
  canApprove,
  isAdminFullAccess = false,
}: MonthlyAttendancePanelProps) {
  const { user, profile } = useAuth();
  const { tr, lang } = useLanguage();

  const [yearMonth, setYearMonth] = useState<string>(() => getCurrentYearMonth());
  const [rangeMode, setRangeMode] = useState<AttendanceRangeMode>('CYCLE_20_20');
  const [groupUnit, setGroupUnit] = useState<AttendanceGroup>('GRUP C');
  const [regulerUnitFilter, setRegulerUnitFilter] = useState<string>('ALL');
  const [subTab, setSubTab] = useState<'monthly' | 'weekly' | 'overtime' | 'points'>('monthly');

  const [allOrgMembers, setAllOrgMembers] = useState<OrgMember[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [approving, setApproving] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Saved snapshot
  const [savedSnapshot, setSavedSnapshot] = useState<{
    cycleOffset: number;
    records: Record<string, AttendanceStatusCode>;
    includedMemberIds: string[];
    excludedMemberIds: string[];
    manualMembers: ManualAttendanceMember[];
    customRedDates: Record<string, string>;
    removedRedDates: string[];
    shiftOverrides: Record<string, AttendanceShiftOverride>;
    employeeAliases: Record<string, string>;
    notes: string;
    approvalStatus: AttendanceApprovalStatus;
    pjApprovedByName: string;
    pjApprovedByRole: string;
    pjApprovedAt: string;
    pjNotes: string;
    adminVerifiedByName: string;
    adminVerifiedAt: string;
    adminNotes: string;
    approvedByName: string;
    approvedByRole: string;
    approvedAt: string;
    approvalNotes: string;
    updatedByName: string;
    updatedAtText: string;
  }>({
    cycleOffset: 0,
    records: {},
    includedMemberIds: [],
    excludedMemberIds: [],
    manualMembers: [],
    customRedDates: {},
    removedRedDates: [],
    shiftOverrides: {},
    employeeAliases: {},
    notes: '',
    approvalStatus: 'DRAFT',
    pjApprovedByName: '',
    pjApprovedByRole: '',
    pjApprovedAt: '',
    pjNotes: '',
    adminVerifiedByName: '',
    adminVerifiedAt: '',
    adminNotes: '',
    approvedByName: '',
    approvedByRole: '',
    approvedAt: '',
    approvalNotes: '',
    updatedByName: '',
    updatedAtText: '',
  });

  // Draft state
  const [editMode, setEditMode] = useState<boolean>(false);
  const [cycleOffset, setCycleOffset] = useState<number>(0);
  const [records, setRecords] = useState<Record<string, AttendanceStatusCode>>({});
  const [includedMemberIds, setIncludedMemberIds] = useState<string[]>([]);
  const [excludedMemberIds, setExcludedMemberIds] = useState<string[]>([]);
  const [manualMembers, setManualMembers] = useState<ManualAttendanceMember[]>([]);
  const [customRedDates, setCustomRedDates] = useState<Record<string, string>>({});
  const [removedRedDates, setRemovedRedDates] = useState<string[]>([]);
  const [shiftOverrides, setShiftOverrides] = useState<Record<string, AttendanceShiftOverride>>({});
  const [employeeAliases, setEmployeeAliases] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<string>('');
  const [dirty, setDirty] = useState<boolean>(false);

  // Add employee bar (visible in Edit Mode)
  const [addTab, setAddTab] = useState<'registered' | 'manual'>('registered');
  const [empSearch, setEmpSearch] = useState<string>('');
  const [manualName, setManualName] = useState<string>('');
  const [manualIdCard, setManualIdCard] = useState<string>('');
  const [manualUnit, setManualUnit] = useState<string>('');

  // Date header config modal
  const [activeDateModal, setActiveDateModal] = useState<AttendanceDayInfo | null>(null);
  const [modalIsRed, setModalIsRed] = useState<boolean>(false);
  const [modalRedLabel, setModalRedLabel] = useState<string>('');
  const [modalShiftOverride, setModalShiftOverride] = useState<string>('AUTO');

  // Alias editor modal
  const [aliasTarget, setAliasTarget] = useState<AttendanceRosterEntry | null>(null);
  const [aliasInput, setAliasInput] = useState<string>('');

  // PJ Lock/Submit modal
  const [pjSubmitModalOpen, setPjSubmitModalOpen] = useState<boolean>(false);
  const [pjNoteInput, setPjNoteInput] = useState<string>('');
  const [pjSubmitting, setPjSubmitting] = useState<boolean>(false);

  // Admin Verify / Reject modal
  const [adminDecisionModal, setAdminDecisionModal] = useState<
    'ADMIN_VERIFIED' | 'ADMIN_REJECTED' | null
  >(null);
  const [adminNoteInput, setAdminNoteInput] = useState<string>('');
  const [adminVerifying, setAdminVerifying] = useState<boolean>(false);

  // Supervisor ACC modal
  const [accDecisionModal, setAccDecisionModal] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [accNoteInput, setAccNoteInput] = useState<string>('');

  // Portal Perbaikan (Reopen locked sheet by Admin or Supervisor)
  const [reopenModalOpen, setReopenModalOpen] = useState<boolean>(false);
  const [reopenReason, setReopenReason] = useState<string>('');
  const [reopening, setReopening] = useState<boolean>(false);
  const [authDirGroupUnit, setAuthDirGroupUnit] = useState<string | null>(null);
  const [authDirRole, setAuthDirRole] = useState<string | null>(null);
  const didInitGroupRef = useRef<boolean>(false);

  const memberAssignedUnit = useMemo<string | null>(() => {
    if (isAdminFullAccess || allOrgMembers.length === 0) return null;
    const rawDocId = user?.email ? extractEmployeeDocIdFromEmail(user.email) : null;
    const normalizedEmpId = rawDocId
      ? rawDocId.startsWith(EMPLOYEE_DOC_PREFIX)
        ? rawDocId.slice(EMPLOYEE_DOC_PREFIX.length)
        : rawDocId
      : '';
    const displayNameKey = String(profile?.displayName || '').trim().toLowerCase();

    const matched =
      (normalizedEmpId
        ? allOrgMembers.find(
            (m) => normalizeEmployeeIdKey(m.idCardNumber) === normalizedEmpId
          )
        : undefined) ||
      (displayNameKey
        ? allOrgMembers.find(
            (m) => String(m.fullName || '').trim().toLowerCase() === displayNameKey
          )
        : undefined);

    return matched?.groupUnit || null;
  }, [isAdminFullAccess, allOrgMembers, user?.email, profile?.displayName]);

  const userAssignedGroup = useMemo<AttendanceGroup | null>(() => {
    if (isAdminFullAccess) return null;
    // Prefer server-enforced groupUnit from employee_auth_directory so UI matches Firestore rules
    if (authDirGroupUnit !== null) {
      return ATTENDANCE_GROUPS.includes(authDirGroupUnit as AttendanceGroup)
        ? (authDirGroupUnit as AttendanceGroup)
        : null;
    }
    if (memberAssignedUnit && ATTENDANCE_GROUPS.includes(memberAssignedUnit as AttendanceGroup)) {
      return memberAssignedUnit as AttendanceGroup;
    }
    return null;
  }, [isAdminFullAccess, authDirGroupUnit, memberAssignedUnit]);

  const isGroupSyncMismatch = Boolean(
    canEdit &&
      !isAdminFullAccess &&
      authDirGroupUnit &&
      memberAssignedUnit &&
      authDirGroupUnit !== memberAssignedUnit &&
      ATTENDANCE_GROUPS.includes(authDirGroupUnit as AttendanceGroup)
  );

  useEffect(() => {
    if (!didInitGroupRef.current && !isAdminFullAccess && userAssignedGroup) {
      didInitGroupRef.current = true;
      setGroupUnit(userAssignedGroup);
    }
  }, [isAdminFullAccess, userAssignedGroup]);

  const isReguler = groupUnit === 'REGULER';
  const currentStatus: AttendanceApprovalStatus = savedSnapshot.approvalStatus || 'DRAFT';
  const isSheetLocked =
    currentStatus === 'PJ_SUBMITTED' ||
    currentStatus === 'ADMIN_VERIFIED' ||
    currentStatus === 'APPROVED';
  const isGroupRestricted = Boolean(
    canEdit && !isAdminFullAccess && userAssignedGroup && userAssignedGroup !== groupUnit
  );
  const canEditEffective = (isAdminFullAccess || (canEdit && !isGroupRestricted)) && !isSheetLocked;

  const loadRosterAndSheet = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rawDocId = user?.email ? extractEmployeeDocIdFromEmail(user.email) : null;
      const [members, sheet, dirSnap] = await Promise.all([
        listOrgMembers(),
        getMonthlyAttendanceSheet(yearMonth, groupUnit),
        !isAdminFullAccess && rawDocId
          ? getDoc(doc(db, 'employee_auth_directory', rawDocId)).catch(() => null)
          : Promise.resolve(null),
      ]);
      setAllOrgMembers(members);
      if (!isAdminFullAccess && rawDocId) {
        if (dirSnap && dirSnap.exists()) {
          const g = String(dirSnap.data()?.groupUnit || '');
          const r = String(dirSnap.data()?.defaultRole || '');
          setAuthDirGroupUnit(g || '');
          setAuthDirRole(r || '');
        } else {
          setAuthDirGroupUnit('');
          setAuthDirRole('');
        }
      } else if (rawDocId) {
        getDoc(doc(db, 'employee_auth_directory', rawDocId))
          .then((s) => {
            if (s.exists()) {
              setAuthDirGroupUnit(String(s.data()?.groupUnit || ''));
              setAuthDirRole(String(s.data()?.defaultRole || ''));
            }
          })
          .catch(() => {});
      }

      const nextOffset = sheet?.cycleOffset ?? 0;
      const nextRecords = sheet?.records ?? {};
      const nextIncluded = sheet?.includedMemberIds ?? [];
      const nextExcluded = sheet?.excludedMemberIds ?? [];
      const nextManual = sheet?.manualMembers ?? [];
      const nextCustomRed = stripLegacyShiftSundays(sheet?.customRedDates ?? {}, groupUnit);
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
      setIncludedMemberIds(nextIncluded);
      setExcludedMemberIds(nextExcluded);
      setManualMembers(nextManual);
      setCustomRedDates(nextCustomRed);
      setRemovedRedDates(nextRemovedRed);
      setShiftOverrides(nextOverrides);
      setEmployeeAliases(nextAliases);
      setNotes(nextNotes);
      setDirty(false);
      const resolvedStatus: AttendanceApprovalStatus = sheet?.approvalStatus || 'DRAFT';
      setSavedSnapshot({
        cycleOffset: nextOffset,
        records: nextRecords,
        includedMemberIds: nextIncluded,
        excludedMemberIds: nextExcluded,
        manualMembers: nextManual,
        customRedDates: nextCustomRed,
        removedRedDates: nextRemovedRed,
        shiftOverrides: nextOverrides,
        employeeAliases: nextAliases,
        notes: nextNotes,
        approvalStatus: resolvedStatus,
        pjApprovedByName: sheet?.pjApprovedByName || '',
        pjApprovedByRole: sheet?.pjApprovedByRole || '',
        pjApprovedAt: sheet?.pjApprovedAt || '',
        pjNotes: sheet?.pjNotes || '',
        adminVerifiedByName: sheet?.adminVerifiedByName || '',
        adminVerifiedAt: sheet?.adminVerifiedAt || '',
        adminNotes: sheet?.adminNotes || '',
        approvedByName: sheet?.approvedByName || '',
        approvedByRole: sheet?.approvedByRole || '',
        approvedAt: sheet?.approvedAt || '',
        approvalNotes: sheet?.approvalNotes || '',
        updatedByName: sheet?.updatedByName || '',
        updatedAtText,
      });
      // Lock edit mode automatically when sheet is submitted/verified/approved;
      // auto-open edit portal when Admin or Supervisor returns it for revision!
      if (
        resolvedStatus === 'PJ_SUBMITTED' ||
        resolvedStatus === 'ADMIN_VERIFIED' ||
        resolvedStatus === 'APPROVED'
      ) {
        setEditMode(false);
      } else if (
        canEditEffective &&
        (resolvedStatus === 'ADMIN_REJECTED' || resolvedStatus === 'REJECTED')
      ) {
        setEditMode(true);
      } else if (isGroupRestricted) {
        setEditMode(false);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat data absensi bulanan.', '无法加载月度考勤数据。'));
    } finally {
      setLoading(false);
    }
  }, [yearMonth, groupUnit, canEditEffective, isGroupRestricted, isAdminFullAccess, user?.email, tr]);

  useEffect(() => {
    loadRosterAndSheet();
  }, [loadRosterAndSheet]);

  const allGroupMembers = useMemo(
    () =>
      resolveSheetRoster({
        allOrgMembers,
        groupUnit,
        includedMemberIds,
        excludedMemberIds,
        manualMembers,
      }),
    [allOrgMembers, groupUnit, includedMemberIds, excludedMemberIds, manualMembers]
  );

  const visibleMembers = useMemo(() => {
    if (!isReguler || regulerUnitFilter === 'ALL') return allGroupMembers;
    return allGroupMembers.filter((m) => m.groupUnit === regulerUnitFilter);
  }, [allGroupMembers, isReguler, regulerUnitFilter]);

  const activeMemberIds = useMemo(
    () => new Set(allGroupMembers.map((m) => m.id)),
    [allGroupMembers]
  );

  // Live autocomplete matches from org_members (not already on this sheet)
  const searchSuggestions = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return [];
    return allOrgMembers
      .filter((m) => {
        if (!m.id || activeMemberIds.has(m.id)) return false;
        return (
          m.fullName.toLowerCase().includes(q) ||
          (m.idCardNumber || '').toLowerCase().includes(q) ||
          (m.groupUnit || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }, [empSearch, allOrgMembers, activeMemberIds]);

  const days = useMemo(
    () =>
      buildAttendanceDays({
        yearMonth,
        groupUnit,
        cycleOffset,
        rangeMode,
        customRedDates,
        removedRedDates,
        shiftOverrides,
      }),
    [yearMonth, groupUnit, cycleOffset, rangeMode, customRedDates, removedRedDates, shiftOverrides]
  );

  const monthSpans = useMemo(() => groupDaysByMonth(days), [days]);
  const redDatesInRange = useMemo(() => days.filter((d) => d.isRedDate), [days]);

  const summary = useMemo(() => {
    const absentPerDay: number[] = new Array(days.length).fill(0);
    const presentPerDay: number[] = new Array(days.length).fill(0);
    const splPerDay: number[] = new Array(days.length).fill(0);
    const memberRecap: Record<
      string,
      { counts: Record<AttendanceStatusCode, number>; totalAbsent: number }
    > = {};

    visibleMembers.forEach((m) => {
      const counts: Record<AttendanceStatusCode, number> = {
        HADIR: 0,
        OFF: 0,
        SPL: 0,
        SD: 0,
        BREAK: 0,
        NEW: 0,
        IZIN: 0,
        CFV: 0,
        CL: 0,
        CT: 0,
        CM: 0,
        HL: 0,
        HLM: 0,
        HM: 0,
        DPP: 0,
        T: 0,
        K: 0,
        SAKIT: 0,
        CFM: 0,
      };
      let totalAbsent = 0;

      days.forEach((d, dIdx) => {
        const status = getEffectiveCellStatus(records, m.id, d);
        counts[status]++;
        if (status === 'SPL') splPerDay[dIdx]++;
        if (ATTENDANCE_STATUS_META[status].countsAsAbsent) {
          absentPerDay[dIdx]++;
          totalAbsent++;
        } else {
          presentPerDay[dIdx]++;
        }
      });

      memberRecap[m.id] = { counts, totalAbsent };
    });

    const totalAbsentAll = absentPerDay.reduce((a, b) => a + b, 0);
    return { absentPerDay, presentPerDay, splPerDay, memberRecap, totalAbsentAll };
  }, [visibleMembers, days, records]);

  const blockFirstDayIndices = useMemo(() => {
    const set = new Set<number>();
    days.forEach((d, idx) => {
      if (
        idx > 0 &&
        (d.blockIndex !== days[idx - 1].blockIndex || d.yearMonth !== days[idx - 1].yearMonth)
      ) {
        set.add(idx);
      }
    });
    return set;
  }, [days]);

  const handleAddRegisteredMember = (member: OrgMember) => {
    if (!editMode || !canEditEffective || !member.id) return;
    const mid = member.id;
    // Remove from excluded if it was previously hidden from this shift group
    setExcludedMemberIds((prev) => prev.filter((id) => id !== mid));
    if (isReguler || member.groupUnit !== groupUnit) {
      setIncludedMemberIds((prev) => (prev.includes(mid) ? prev : [...prev, mid]));
    }
    setEmpSearch('');
    setDirty(true);
    setFeedback(
      tr(
        `${member.fullName} ditambahkan ke daftar absensi ${groupUnit}. Jangan lupa klik Simpan Perubahan.`,
        `${member.fullName} 已添加到 ${groupUnit} 考勤表，请记得点击保存更改。`
      )
    );
  };

  const handleAddManualMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMode || !canEditEffective) return;
    const trimmedName = manualName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg(tr('Nama karyawan minimal 2 karakter.', '员工姓名至少 2 个字符。'));
      return;
    }
    if (manualMembers.length >= 60) {
      setErrorMsg(tr('Maksimal 60 karyawan manual per lembar.', '每张表最多添加 60 名手动员工。'));
      return;
    }
    const newEntry: ManualAttendanceMember = {
      id: generateDocId('ext'),
      fullName: trimmedName.slice(0, 120),
      idCardNumber: manualIdCard.trim().slice(0, 60),
      unitLabel: (manualUnit.trim() || 'LUAR DIVISI').slice(0, 60),
    };
    setManualMembers((prev) => [...prev, newEntry]);
    setManualName('');
    setManualIdCard('');
    setManualUnit('');
    setDirty(true);
    setFeedback(
      tr(
        `${newEntry.fullName} (Manual) ditambahkan ke daftar absensi ${groupUnit}.`,
        `${newEntry.fullName}（手动录入）已添加到 ${groupUnit} 考勤表。`
      )
    );
  };

  const handleRemoveRosterMember = (entry: AttendanceRosterEntry) => {
    if (!editMode || !canEditEffective) return;
    if (entry.isManual) {
      setManualMembers((prev) => prev.filter((m) => m.id !== entry.id));
    } else if (isReguler || entry.isExtraFromOtherGroup) {
      setIncludedMemberIds((prev) => prev.filter((id) => id !== entry.id));
    } else {
      setExcludedMemberIds((prev) => (prev.includes(entry.id) ? prev : [...prev, entry.id]));
    }
    setDirty(true);
  };

  const handleCellChange = (
    memberId: string,
    dayInfo: AttendanceDayInfo,
    nextStatus: AttendanceStatusCode
  ) => {
    if (!editMode || !canEditEffective) return;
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
    if (!editMode || !canEditEffective) return;
    setActiveDateModal(dayInfo);
    setModalIsRed(dayInfo.isRedDate);
    setModalRedLabel(dayInfo.redDateLabel || NATIONAL_HOLIDAYS[dayInfo.dateKey] || '');
    setModalShiftOverride(shiftOverrides[dayInfo.dateKey] || 'AUTO');
  };

  const handleApplyDateConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDateModal) return;
    const dk = activeDateModal.dateKey;
    const isAutoRed = (isReguler && activeDateModal.isSunday) || Boolean(NATIONAL_HOLIDAYS[dk]);

    setCustomRedDates((prev) => {
      const copy = { ...prev };
      if (modalIsRed) {
        const trimmedLabel = modalRedLabel.trim();
        if (!isReguler && activeDateModal.isSunday && !NATIONAL_HOLIDAYS[dk] && !trimmedLabel) {
          delete copy[dk];
        } else {
          copy[dk] =
            trimmedLabel ||
            NATIONAL_HOLIDAYS[dk] ||
            (isReguler && activeDateModal.isSunday ? 'Hari Minggu' : 'Tanggal Merah');
        }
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

  const openAliasModal = (member: AttendanceRosterEntry) => {
    if (!editMode || !canEditEffective) return;
    setAliasTarget(member);
    setAliasInput(employeeAliases[member.id] || '');
  };

  const handleApplyAlias = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aliasTarget) return;
    setEmployeeAliases((prev) => {
      const copy = { ...prev };
      const trimmed = aliasInput.trim();
      if (trimmed) {
        copy[aliasTarget.id] = trimmed;
      } else {
        delete copy[aliasTarget.id];
      }
      return copy;
    });
    setDirty(true);
    setAliasTarget(null);
  };

  const handleCancelEdit = () => {
    setCycleOffset(savedSnapshot.cycleOffset);
    setRecords(savedSnapshot.records);
    setIncludedMemberIds(savedSnapshot.includedMemberIds);
    setExcludedMemberIds(savedSnapshot.excludedMemberIds);
    setManualMembers(savedSnapshot.manualMembers);
    setCustomRedDates(savedSnapshot.customRedDates);
    setRemovedRedDates(savedSnapshot.removedRedDates);
    setShiftOverrides(savedSnapshot.shiftOverrides);
    setEmployeeAliases(savedSnapshot.employeeAliases);
    setNotes(savedSnapshot.notes);
    setEmpSearch('');
    setManualName('');
    setManualIdCard('');
    setManualUnit('');
    setDirty(false);
    setEditMode(false);
  };

  const handleSave = async () => {
    if (!profile || !canEditEffective) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await saveMonthlyAttendanceSheet({
        yearMonth,
        groupUnit,
        cycleOffset,
        records,
        includedMemberIds,
        excludedMemberIds,
        manualMembers,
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
          `Perubahan absensi ${groupUnit} (${formatCyclePeriodLabel(yearMonth, rangeMode, 'id')}) berhasil disimpan dan masih berada di Tahap Perubahan (Draft). Klik "Setujui & Ajukan ke Admin" jika sudah selesai dibuat.`,
          `${groupUnit} (${formatCyclePeriodLabel(yearMonth, rangeMode, 'zh')}) 考勤更改已保存，当前仍处于修改草稿阶段。完成后请点击“负责人确认并提交管理员”。`
        )
      );
      setEditMode(false);
      await loadRosterAndSheet();
    } catch (err: any) {
      const msg = err?.message || tr('Gagal menyimpan absensi bulanan.', '保存月度考勤失败。');
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPjSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canEditEffective || dirty) return;
    setPjSubmitting(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await submitMonthlyAttendanceByPj({
        yearMonth,
        groupUnit,
        pjNotes: pjNoteInput,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFeedback(
        tr(
          `Absensi ${groupUnit} telah disetujui Penanggung Jawab & DIKUNCI. Menunggu verifikasi Admin.`,
          `${groupUnit} 考勤表已由负责人确认并锁定，等待管理员核验。`
        )
      );
      setPjSubmitModalOpen(false);
      setPjNoteInput('');
      setEditMode(false);
      await loadRosterAndSheet();
    } catch (err: any) {
      const msg = err?.message || tr('Gagal menyetujui & mengunci absensi.', '负责人提交失败。');
      await loadRosterAndSheet();
      setErrorMsg(msg);
    } finally {
      setPjSubmitting(false);
    }
  };

  const handleConfirmAdminVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canAdminVerify || !adminDecisionModal) return;
    setAdminVerifying(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await verifyMonthlyAttendanceByAdmin({
        yearMonth,
        groupUnit,
        decision: adminDecisionModal,
        adminNotes: adminNoteInput,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFeedback(
        adminDecisionModal === 'ADMIN_VERIFIED'
          ? tr(
              `Absensi ${groupUnit} terverifikasi oleh Admin & diteruskan ke tahap ACC Supervisor.`,
              `${groupUnit} 考勤表已由管理员核验通过，已提交主管审批。`
            )
          : tr(
              `Absensi ${groupUnit} tidak disetujui Admin. Portal absensi dibuka otomatis untuk revisi Penanggung Jawab.`,
              `${groupUnit} 考勤表未通过管理员核验，已自动解锁供负责人修改。`
            )
      );
      setAdminDecisionModal(null);
      setAdminNoteInput('');
      await loadRosterAndSheet();
    } catch (err: any) {
      const msg = err?.message || tr('Gagal memproses verifikasi Admin.', '管理员核验失败。');
      await loadRosterAndSheet();
      setErrorMsg(msg);
    } finally {
      setAdminVerifying(false);
    }
  };

  const handleConfirmAcc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canApprove || !accDecisionModal) return;
    if (dirty) {
      setErrorMsg(
        tr(
          'Simpan atau batalkan perubahan edit terlebih dahulu sebelum melakukan ACC.',
          '审批前请先保存或取消当前编辑更改。'
        )
      );
      return;
    }
    setApproving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await decideMonthlyAttendanceApproval({
        yearMonth,
        groupUnit,
        decision: accDecisionModal,
        approvalNotes: accNoteInput,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setFeedback(
        accDecisionModal === 'APPROVED'
          ? tr(
              `Absensi ${groupUnit} (${formatCyclePeriodLabel(yearMonth, rangeMode, 'id')}) telah di-ACC Final oleh Supervisor & terkunci permanen.`,
              `${groupUnit} 月度考勤表已由主管最终批准 (ACC) 并永久锁定。`
            )
          : tr(
              `Absensi ${groupUnit} dikembalikan Supervisor. Portal absensi terbuka untuk revisi.`,
              `${groupUnit} 月度考勤表已由主管退回修改，已解锁。`
            )
      );
      setAccDecisionModal(null);
      setAccNoteInput('');
      await loadRosterAndSheet();
    } catch (err: any) {
      const msg = err?.message || tr('Gagal memproses ACC absensi.', '无法处理考勤审批。');
      await loadRosterAndSheet();
      setErrorMsg(msg);
    } finally {
      setApproving(false);
    }
  };

  const handleConfirmReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || (!canAdminVerify && !canApprove)) return;
    setReopening(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await reopenMonthlyAttendanceForRevision({
        yearMonth,
        groupUnit,
        reason: reopenReason,
        actorType: canAdminVerify ? 'ADMIN' : 'SUPERVISOR',
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setReopenModalOpen(false);
      setReopenReason('');
      await loadRosterAndSheet();
      setEditMode(isAdminFullAccess);
      setFeedback(
        tr(
          `Portal Perbaikan dibuka untuk ${groupUnit}. Lembar kembali ke Tahap Perubahan (Draft) agar dapat diperbaiki.`,
          `已开启 ${groupUnit} 考勤修正通道，考勤表已恢复为修改草稿状态。`
        )
      );
    } catch (err: any) {
      const msg =
        err?.message ||
        tr('Gagal membuka Portal Perbaikan absensi.', '无法开启考勤修正通道。');
      await loadRosterAndSheet();
      setErrorMsg(msg);
    } finally {
      setReopening(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await exportMonthlyAttendanceToExcel({
        yearMonth,
        rangeMode,
        groupUnit,
        members: allGroupMembers,
        days,
        records,
        employeeAliases,
        notes,
        approvalStatus: savedSnapshot.approvalStatus,
        approvedByName: savedSnapshot.approvedByName,
        approvedByRole: savedSnapshot.approvedByRole,
        approvedAt: savedSnapshot.approvedAt,
        approvalNotes: savedSnapshot.approvalNotes,
      });
      setFeedback(
        tr(
          `File Excel absensi ${groupUnit} (${formatCyclePeriodLabel(yearMonth, rangeMode, 'id')}) berhasil diunduh.`,
          `${groupUnit} 考勤 Excel 文件已下载。`
        )
      );
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal mengekspor Excel.', '导出 Excel 失败。'));
    } finally {
      setExporting(false);
    }
  };

  const periodRangeLabel = formatCyclePeriodLabel(yearMonth, rangeMode, lang === 'zh' ? 'zh' : 'id');

  return (
    <div className="space-y-4">
      {/* Sub-Section Switcher (Monthly / Weekly Sign-Off / Point Deduction Form) */}
      <div className="no-print flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1.5">
        <button
          type="button"
          onClick={() => setSubTab('monthly')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
            subTab === 'monthly'
              ? 'bg-[#102A43] text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-[#102A43]'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>{tr('Absensi Bulanan (Siklus)', '月度考勤表（周期）')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('weekly')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
            subTab === 'weekly'
              ? 'bg-[#102A43] text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-[#102A43]'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>{tr('Format Absensi Mingguan Grup', '班组周现场考勤表')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('overtime')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
            subTab === 'overtime'
              ? 'bg-[#102A43] text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-[#102A43]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>{tr('Form Lembur Kolektif (SPL)', '批量加班单 (SPL)')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('points')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
            subTab === 'points'
              ? 'bg-[#102A43] text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-[#102A43]'
          }`}
        >
          <FileWarning className="w-3.5 h-3.5" />
          <span>{tr('Form Pemotongan Poin Karyawan', '员工绩效扣分表')}</span>
        </button>
      </div>

      {subTab === 'weekly' && (
        <WeeklyAttendanceFormPanel
          yearMonth={yearMonth}
          groupUnit={groupUnit}
          onSelectGroup={(g) => {
            setGroupUnit(g);
            setRegulerUnitFilter('ALL');
          }}
          days={days}
          members={allGroupMembers}
          records={records}
          allOrgMembers={allOrgMembers}
          canEditGroup={isAdminFullAccess || canApprove || (canEdit && !isGroupRestricted)}
        />
      )}

      {subTab === 'overtime' && (
        <CollectiveOvertimeFormPanel
          yearMonth={yearMonth}
          groupUnit={groupUnit}
          onSelectGroup={(g) => {
            setGroupUnit(g);
            setRegulerUnitFilter('ALL');
          }}
          days={days}
          members={allGroupMembers}
          records={records}
          allOrgMembers={allOrgMembers}
          canEditGroup={isAdminFullAccess || canApprove || (canEdit && !isGroupRestricted)}
        />
      )}

      {subTab === 'points' && (
        <EmployeePointFormPanel
          groupUnit={groupUnit}
          onSelectGroup={(g) => {
            setGroupUnit(g);
            setRegulerUnitFilter('ALL');
          }}
          days={days}
          allOrgMembers={allOrgMembers}
          isAdminFullAccess={isAdminFullAccess}
          canApprove={canApprove}
          userAssignedGroup={userAssignedGroup}
        />
      )}

      {subTab === 'monthly' && (
      <>
      {/* Toolbar Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2563A6]" />
              <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43]">
                {tr('ABSENSI DAN FORMULIR · JADWAL SHIFT', '考勤与表单 · 排班表')}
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
                'Siklus tanggal 21 bulan berjalan s/d 20 bulan berikutnya. Hak edit: Admin, PJ & Wakil PJ. ACC keseluruhan: Supervisor.',
                '周期为当月 21 日至次月 20 日。编辑权限：管理员、班组负责人及副负责人。总审批 (ACC)：主管。'
              )}
            </p>
            {profile && (
              <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[#102A43]">
                  <ShieldCheck className="w-3 h-3 text-[#2563A6]" />
                  <span>
                    {tr('Akses Anda:', '当前权限:')} {profile.role}
                    {userAssignedGroup ? ` · ${userAssignedGroup}` : isAdminFullAccess ? tr(' · Semua Grup + Reguler', ' · 全部班组+常规班') : canApprove ? tr(' · ACC & Portal Perbaikan', ' · 审批与修正通道') : ''}
                  </span>
                </span>
                {authDirRole && authDirRole !== profile.role && profile.role !== 'Administrator' && (
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900">
                    {tr(
                      `Direktori: ${authDirRole} (login ulang / sinkronkan ID)`,
                      `目录角色: ${authDirRole}（请重新登录或同步工号）`
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting || loading || allGroupMembers.length === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exporting ? tr('Menyiapkan...', '正在导出...') : tr('Unduh Excel', '导出 Excel')}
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

            {canEditEffective && !editMode && (
              <button
                type="button"
                onClick={() => setEditMode(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-xs font-semibold min-h-[38px] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{tr('Mode Edit', '编辑模式')}</span>
              </button>
            )}

            {isGroupRestricted && !isSheetLocked && (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold min-h-[38px]">
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {tr(
                    `Hanya baca — Edit khusus PJ/WPJ ${groupUnit} atau Admin`,
                    `仅只读 — 仅限 ${groupUnit} 负责人或管理员编辑`
                  )}
                </span>
              </span>
            )}

            {canEdit && isSheetLocked && (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 border border-slate-300 text-slate-600 text-xs font-semibold min-h-[38px]">
                <Lock className="w-3.5 h-3.5" />
                <span>{tr('Portal Terkunci', '已锁定')}</span>
              </span>
            )}

            {canEditEffective && editMode && (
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
                      : tr('Simpan Perubahan (Draft)', '保存更改（草稿）')}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4-Stage Approval Progress & Action Strip */}
        <div
          className={`rounded-xl border p-3.5 space-y-3 ${
            currentStatus === 'APPROVED'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : currentStatus === 'ADMIN_REJECTED' || currentStatus === 'REJECTED'
              ? 'bg-red-50 border-red-300 text-red-950'
              : currentStatus === 'PJ_SUBMITTED' || currentStatus === 'ADMIN_VERIFIED'
              ? 'bg-sky-50 border-sky-300 text-sky-950'
              : 'bg-amber-50/75 border-amber-300 text-amber-950'
          }`}
        >
          {/* Visual 4-Step Pipeline */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
            {[
              {
                step: '1',
                title: tr('Tahap Perubahan', '修改草稿'),
                active:
                  currentStatus === 'DRAFT' ||
                  currentStatus === 'ADMIN_REJECTED' ||
                  currentStatus === 'REJECTED',
                done:
                  currentStatus === 'PJ_SUBMITTED' ||
                  currentStatus === 'ADMIN_VERIFIED' ||
                  currentStatus === 'APPROVED',
              },
              {
                step: '2',
                title: tr('Setuju PJ (Kunci)', '负责人确认锁定'),
                active: currentStatus === 'PJ_SUBMITTED',
                done: currentStatus === 'ADMIN_VERIFIED' || currentStatus === 'APPROVED',
              },
              {
                step: '3',
                title: tr('Verifikasi Admin', '管理员核验'),
                active: currentStatus === 'ADMIN_VERIFIED',
                done: currentStatus === 'APPROVED',
              },
              {
                step: '4',
                title: tr('ACC Supervisor', '主管总审批'),
                active: false,
                done: currentStatus === 'APPROVED',
              },
            ].map((st) => (
              <div
                key={st.step}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 ${
                  st.done
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : st.active
                    ? 'bg-[#102A43] text-white border-[#102A43]'
                    : 'bg-white/70 text-slate-600 border-slate-300'
                }`}
              >
                <span className="font-mono text-[10px] opacity-90">{st.step}.</span>
                <span className="truncate">{st.title}</span>
                {st.done && <CheckCircle2 className="w-3 h-3 ml-auto shrink-0" />}
              </div>
            ))}
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              {currentStatus === 'APPROVED' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              ) : currentStatus === 'ADMIN_REJECTED' || currentStatus === 'REJECTED' ? (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              ) : currentStatus === 'PJ_SUBMITTED' || currentStatus === 'ADMIN_VERIFIED' ? (
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#2563A6]" />
              ) : (
                <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              )}
              <div className="space-y-0.5">
                <div className="font-bold flex flex-wrap items-center gap-1.5">
                  <span>
                    {currentStatus === 'APPROVED'
                      ? tr('ACC FINAL SUPERVISOR — TERKUNCI PERMANEN', '主管已最终批准 (ACC) — 永久锁定')
                      : currentStatus === 'ADMIN_VERIFIED'
                      ? tr(
                          'TERVERIFIKASI ADMIN — MENUNGGU ACC SUPERVISOR (TERKUNCI)',
                          '管理员已核验 — 等待主管审批 (已锁定)'
                        )
                      : currentStatus === 'PJ_SUBMITTED'
                      ? tr(
                          'DISETUJUI PJ & DIKUNCI — MENUNGGU VERIFIKASI ADMIN',
                          '负责人已确认锁定 — 等待管理员核验'
                        )
                      : currentStatus === 'ADMIN_REJECTED'
                      ? tr(
                          'DITOLAK ADMIN — PORTAL TERBUKA OTOMATIS UNTUK REVISI PJ',
                          '管理员未通过 — 考勤表已自动解锁供负责人修改'
                        )
                      : currentStatus === 'REJECTED'
                      ? tr(
                          'DIKEMBALIKAN SUPERVISOR — PORTAL TERBUKA UNTUK REVISI PJ',
                          '主管已退回 — 考勤表已解锁供负责人修改'
                        )
                      : tr(
                          'TAHAP PERUBAHAN (DRAFT) — Belum Dikunci oleh PJ',
                          '修改草稿阶段 — 尚未由负责人确认锁定'
                        )}
                  </span>
                </div>

                {savedSnapshot.pjApprovedByName && currentStatus !== 'DRAFT' && (
                  <div className="text-[11px] opacity-90">
                    {tr('PJ:', '负责人:')} <strong>{savedSnapshot.pjApprovedByName}</strong>
                    {savedSnapshot.pjApprovedAt
                      ? ` · ${new Date(savedSnapshot.pjApprovedAt).toLocaleString('id-ID')}`
                      : ''}
                    {savedSnapshot.pjNotes ? ` — “${savedSnapshot.pjNotes}”` : ''}
                  </div>
                )}

                {savedSnapshot.adminVerifiedByName &&
                  (currentStatus === 'ADMIN_VERIFIED' ||
                    currentStatus === 'ADMIN_REJECTED' ||
                    currentStatus === 'APPROVED' ||
                    currentStatus === 'REJECTED') && (
                    <div className="text-[11px] opacity-90">
                      {tr('Admin:', '管理员:')} <strong>{savedSnapshot.adminVerifiedByName}</strong>
                      {savedSnapshot.adminVerifiedAt
                        ? ` · ${new Date(savedSnapshot.adminVerifiedAt).toLocaleString('id-ID')}`
                        : ''}
                      {savedSnapshot.adminNotes ? ` — “${savedSnapshot.adminNotes}”` : ''}
                    </div>
                  )}

                {savedSnapshot.approvedByName &&
                  (currentStatus === 'APPROVED' || currentStatus === 'REJECTED') && (
                    <div className="text-[11px] opacity-90">
                      {tr('Supervisor:', '主管:')} <strong>{savedSnapshot.approvedByName}</strong> (
                      {savedSnapshot.approvedByRole || 'Supervisor'})
                      {savedSnapshot.approvedAt
                        ? ` · ${new Date(savedSnapshot.approvedAt).toLocaleString('id-ID')}`
                        : ''}
                      {savedSnapshot.approvalNotes ? ` — “${savedSnapshot.approvalNotes}”` : ''}
                    </div>
                  )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Stage 1 -> 2: PJ locks & submits to Admin */}
              {canEditEffective && (
                <button
                  type="button"
                  disabled={pjSubmitting || dirty || loading}
                  onClick={() => {
                    setPjNoteInput(savedSnapshot.pjNotes || '');
                    setPjSubmitModalOpen(true);
                  }}
                  title={
                    dirty
                      ? tr(
                          'Simpan perubahan draft terlebih dahulu',
                          '请先保存草稿更改'
                        )
                      : undefined
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#102A43] hover:bg-[#1b3a5c] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{tr('Setujui & Ajukan ke Admin', '负责人确认并提交管理员')}</span>
                </button>
              )}

              {/* Stage 2 -> 3: Admin verifies or rejects (unlocks portal automatically) */}
              {canAdminVerify && currentStatus === 'PJ_SUBMITTED' && (
                <>
                  <button
                    type="button"
                    disabled={adminVerifying || loading}
                    onClick={() => {
                      setAdminNoteInput('');
                      setAdminDecisionModal('ADMIN_REJECTED');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{tr('Tolak & Buka Revisi PJ', '驳回并解锁给负责人')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={adminVerifying || loading}
                    onClick={() => {
                      setAdminNoteInput('');
                      setAdminDecisionModal('ADMIN_VERIFIED');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563A6] hover:bg-[#1d4f85] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{tr('Verifikasi → Lanjut Supervisor', '核验通过 → 提交主管')}</span>
                  </button>
                </>
              )}

              {/* Stage 3 -> 4: Supervisor final ACC */}
              {canApprove && currentStatus === 'ADMIN_VERIFIED' && (
                <>
                  <button
                    type="button"
                    disabled={approving || dirty || loading}
                    onClick={() => {
                      setAccNoteInput('');
                      setAccDecisionModal('REJECTED');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{tr('Kembalikan / Revisi', '退回修改')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={approving || dirty || loading}
                    onClick={() => {
                      setAccNoteInput('');
                      setAccDecisionModal('APPROVED');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{tr('ACC Absensi Keseluruhan', '主管总审批 (ACC)')}</span>
                  </button>
                </>
              )}

              {/* Portal Perbaikan: Admin or Supervisor can reopen ANY locked sheet for correction */}
              {isSheetLocked && (canAdminVerify || canApprove) && (
                <button
                  type="button"
                  disabled={reopening || loading}
                  onClick={() => {
                    setReopenReason('');
                    setReopenModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{tr('Buka Portal Perbaikan', '开启修正通道')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100">
          {/* Cycle Month selector */}
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              disabled={dirty}
              onClick={() => setYearMonth((ym) => shiftYearMonth(ym, -1))}
              className="px-2 py-2 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title={tr('Siklus sebelumnya', '上一周期')}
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
              title={tr('Siklus berikutnya', '下一周期')}
            >
              <ChevronRight className="w-4 h-4 text-slate-700" />
            </button>
          </div>

          {/* Date range toggle */}
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setRangeMode('CYCLE_20_20')}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                rangeMode === 'CYCLE_20_20'
                  ? 'bg-[#102A43] text-white'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              {tr('Tgl 21 – Tgl 20', '21日 – 次月20日')}
            </button>
            <button
              type="button"
              onClick={() => setRangeMode('FULL_MONTH')}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                rangeMode === 'FULL_MONTH'
                  ? 'bg-[#102A43] text-white'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              {tr('1 Bulan Kalender', '自然月 (1–月底)')}
            </button>
          </div>

          {/* Group Selector: GRUP A, GRUP B, GRUP C, REGULER */}
          <div className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs font-semibold">
            {ATTENDANCE_GROUPS.map((g) => {
              const count =
                g === 'REGULER'
                  ? groupUnit === 'REGULER'
                    ? allGroupMembers.length
                    : null
                  : allOrgMembers.filter((m) => m.groupUnit === g).length;
              const restrictedTab = Boolean(
                canEdit && !isAdminFullAccess && userAssignedGroup && userAssignedGroup !== g
              );
              return (
                <button
                  key={g}
                  type="button"
                  disabled={dirty}
                  onClick={() => {
                    setGroupUnit(g);
                    setRegulerUnitFilter('ALL');
                    setEmpSearch('');
                    if (restrictedTab) setEditMode(false);
                  }}
                  title={
                    restrictedTab
                      ? tr('Mode lihat saja (bukan grup tugas Anda)', '仅可查看（非本人负责班组）')
                      : undefined
                  }
                  className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                    groupUnit === g
                      ? g === 'REGULER'
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : 'bg-[#FACC15] text-[#422006] shadow-xs'
                      : 'text-slate-600 hover:text-[#102A43]'
                  }`}
                >
                  {restrictedTab && <Lock className="w-3 h-3 opacity-65" />}
                  <span>{g === 'REGULER' ? tr('REGULER', '常规班') : g}</span>
                  {count !== null && (
                    <span className="text-[10px] font-mono opacity-85">({count})</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Unit filter inside REGULER when members exist */}
          {isReguler && allGroupMembers.length > 0 && (
            <select
              value={regulerUnitFilter}
              onChange={(e) => setRegulerUnitFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 min-h-[34px]"
            >
              <option value="ALL">
                {tr('Filter Unit: Semua', '筛选单位：全部')} ({allGroupMembers.length})
              </option>
              {[...ORG_GROUP_UNITS, 'LUAR DIVISI'].map((u) => {
                const cnt = allGroupMembers.filter((m) => m.groupUnit === u).length;
                if (cnt === 0) return null;
                return (
                  <option key={u} value={u}>
                    {u} ({cnt})
                  </option>
                );
              })}
            </select>
          )}

          {/* Shift rotation offset control in Edit Mode */}
          {editMode && canEditEffective && !isReguler && (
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

        {/* Legends */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
          <span className="font-semibold text-slate-500 mr-1">
            {tr('Warna Shift:', '班次颜色:')}
          </span>
          {isReguler ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-blue-600 bg-[#BFDBFE] text-[#1E3A8A] font-semibold">
              {tr('Reguler (08:00–17:00)', '常规班 (08:00–17:00)')}
            </span>
          ) : (
            <>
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
            </>
          )}
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-red-400 bg-red-100 text-red-700 font-bold">
            {tr('Tanggal Merah', '红日 / 节假日')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-slate-500 mr-1">
            {tr('Kode Absensi:', '考勤代码:')}
          </span>
          {ATTENDANCE_SELECT_CODES.map((code) => {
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
          })}
        </div>
      </div>

      {/* Edit Mode: Add Employee Bar (Autocomplete + Manual External Input) */}
      {editMode && canEditEffective && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#102A43]">
              <UserPlus className="w-4 h-4 text-[#2563A6]" />
              <span>
                {tr(
                  `Tambah Karyawan ke Absensi ${groupUnit}`,
                  `添加员工至 ${groupUnit} 考勤表`
                )}
              </span>
            </div>
            <div className="inline-flex rounded-lg border border-sky-300 bg-white p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setAddTab('registered')}
                className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                  addTab === 'registered'
                    ? 'bg-[#2563A6] text-white'
                    : 'text-slate-600 hover:text-[#102A43]'
                }`}
              >
                {tr('Dari Data Karyawan Divisi', '从部门员工库添加')}
              </button>
              <button
                type="button"
                onClick={() => setAddTab('manual')}
                className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                  addTab === 'manual'
                    ? 'bg-[#2563A6] text-white'
                    : 'text-slate-600 hover:text-[#102A43]'
                }`}
              >
                {tr('Input Manual (Luar Divisi)', '手动输入（外部员工）')}
              </button>
            </div>
          </div>

          {addTab === 'registered' ? (
            <div className="relative max-w-xl">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder={tr(
                    'Ketik nama atau ID karyawan untuk langsung menambahkan...',
                    '输入员工姓名或工号以直接添加...'
                  )}
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-sky-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
                />
              </div>

              {empSearch.trim() !== '' && (
                <div className="mt-1.5 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {searchSuggestions.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-slate-500 flex items-center justify-between gap-2">
                      <span>
                        {tr(
                          'Karyawan tidak ditemukan atau sudah masuk di daftar ini.',
                          '未找到匹配员工，或该员工已在表中。'
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setManualName(empSearch.trim());
                          setAddTab('manual');
                        }}
                        className="text-[#2563A6] font-semibold hover:underline shrink-0 cursor-pointer"
                      >
                        {tr('+ Input Manual', '+ 手动输入')}
                      </button>
                    </div>
                  ) : (
                    searchSuggestions.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleAddRegisteredMember(m)}
                        className="w-full px-3 py-2 text-left hover:bg-sky-50 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#102A43] truncate">
                            {m.fullName}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-500">
                            {m.idCardNumber} · {m.groupUnit} · {m.position}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#2563A6] text-white text-[10px] font-semibold shrink-0">
                          {tr('+ Tambah', '+ 添加')}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleAddManualMember}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {tr('Nama Karyawan Luar Divisi *', '外部员工姓名 *')}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder={tr('Contoh: Budi Santoso', '例如：Budi Santoso')}
                  className="w-full px-3 py-2 text-xs bg-white border border-sky-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {tr('ID Karyawan (Opsional)', '工号（可选）')}
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={manualIdCard}
                  onChange={(e) => setManualIdCard(e.target.value)}
                  placeholder={tr('Contoh: 80519999', '例如：80519999')}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-sky-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {tr('Asal Divisi / Ket.', '所属部门 / 备注')}
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={manualUnit}
                  onChange={(e) => setManualUnit(e.target.value)}
                  placeholder={tr('LUAR DIVISI', '外部门')}
                  className="w-full px-3 py-2 text-xs bg-white border border-sky-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#102A43] hover:bg-[#1b3a5c] text-white text-xs font-semibold min-h-[34px] cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{tr('Tambah', '添加')}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Group Sync Mismatch Warning */}
      {isGroupSyncMismatch && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            {tr(
              `Unit grup pada akun login Anda (${authDirGroupUnit}) berbeda dengan Struktur Organisasi (${memberAssignedUnit}). Klik "Sinkronkan ID Karyawan" di menu Pengaturan agar hak edit absensi mengikuti grup terbaru.`,
              `您登录账号的班组（${authDirGroupUnit}）与组织架构（${memberAssignedUnit}）不一致。请前往“设置 → 同步员工工号”以同步最新班组权限。`
            )}
          </span>
        </div>
      )}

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
      {editMode && canEditEffective && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <strong>{tr('Mode Edit Aktif:', '编辑模式已开启：')}</strong>{' '}
            {tr(
              'Klik kotak tanggal untuk memilih kode (Hadir, OFF, SPL, SD, BREAK, NEW, IZIN, CFV, CL, CT, CM, HL, HLM, HM, DPP, T, K). Hari Minggu pada grup shift tidak otomatis menjadi Tanggal Merah (khusus Reguler atau diatur manual). Klik nama untuk alias Mandarin. Setelah disimpan, data berada di Tahap Perubahan (Draft) hingga PJ menyetujui & mengunci.',
              '点击日期格子选择代码（出勤、OFF、SPL、SD、BREAK、NEW、IZIN、CFV、CL、CT、CM、HL、HLM、HM、DPP、T、K）。倒班班组的周日不会自动标红（仅常规班或手动设置）。点击姓名设置中文别名。保存后仍处于修改草稿阶段，直至负责人确认锁定。'
            )}
          </div>
        </div>
      )}

      {/* Attendance Spreadsheet Grid */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-16 text-center text-xs text-slate-500">
            {tr('Memuat jadwal absensi bulanan...', '正在加载月度考勤表...')}
          </div>
        ) : visibleMembers.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">
              {isReguler
                ? tr(
                    'Belum ada karyawan yang ditambahkan ke absensi REGULER.',
                    '常规班考勤表暂未添加员工。'
                  )
                : tr(
                    `Belum ada karyawan di daftar absensi ${groupUnit}.`,
                    `${groupUnit} 考勤表暂无员工。`
                  )}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {canEdit
                ? tr(
                    'Klik tombol "Mode Edit" lalu ketik nama karyawan untuk langsung menambahkan dari data divisi atau gunakan tab "Input Manual (Luar Divisi)".',
                    '请点击“编辑模式”，然后输入姓名从部门员工库添加，或使用“手动输入（外部员工）”。'
                  )
                : tr(
                    'Daftar ini diisi oleh Admin, Penanggung Jawab, atau Wakil Penanggung Jawab.',
                    '此名单由管理员、负责人或副负责人维护。'
                  )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px] leading-tight select-none">
              <thead>
                {/* Row 1: Spanning Month Headers */}
                <tr>
                  <th className="sticky left-0 z-20 bg-[#4ADE80] text-[#052E16] font-display font-bold text-sm px-3 py-2 border border-slate-600 min-w-[196px] whitespace-nowrap">
                    QM. GP
                  </th>
                  {monthSpans.map((span, sIdx) => (
                    <th
                      key={span.yearMonth}
                      colSpan={span.count}
                      className={`px-3 py-2 border border-slate-600 font-display font-bold text-xs sm:text-sm text-[#052E16] text-center tracking-wide ${
                        sIdx % 2 === 0 ? 'bg-[#4ADE80]' : 'bg-[#86EFAC]'
                      } ${sIdx > 0 ? 'border-l-[3px] border-l-slate-900' : ''}`}
                    >
                      {lang === 'zh'
                        ? `${span.labelZh} (${groupUnit})`
                        : `${span.labelId} — ${groupUnit}`}
                    </th>
                  ))}
                  <th
                    colSpan={12}
                    className="bg-slate-200 text-slate-800 font-display font-bold text-xs px-2 py-2 border border-slate-600 text-center"
                  >
                    {tr('REKAP', '汇总')}
                  </th>
                </tr>

                {/* Row 2: Tanggal + Label Merah */}
                <tr>
                  <th
                    rowSpan={4}
                    className={`sticky left-0 z-20 font-display font-bold text-base px-2.5 py-2 border border-slate-600 align-middle text-center ${
                      isReguler ? 'bg-[#1D4ED8] text-white' : 'bg-[#FACC15] text-[#1E293B]'
                    }`}
                  >
                    <div>{isReguler ? 'REGULER' : groupUnit}</div>
                    <div
                      className={`text-[10.5px] font-sans font-semibold mt-0.5 ${
                        isReguler ? 'text-blue-100' : 'text-amber-950'
                      }`}
                    >
                      {visibleMembers.length} {tr('Karyawan', '人')}
                    </div>
                    <div
                      className={`text-[9.5px] font-mono font-normal mt-0.5 ${
                        isReguler ? 'text-blue-200' : 'text-amber-900'
                      }`}
                    >
                      {days.length} {tr('Hari', '天')}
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
                      className={`px-1 py-1.5 border border-slate-600 text-center min-w-[52px] ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${
                        d.isRedDate
                          ? 'bg-red-100 text-red-700 font-bold'
                          : 'bg-white text-slate-900 font-bold'
                      } ${editMode && canEditEffective ? 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[#2563A6]' : ''}`}
                    >
                      <div className="text-xs font-mono leading-none">{d.day}</div>
                      {d.isRedDate && (
                        <div className="mt-0.5 text-[8px] font-extrabold uppercase tracking-tight text-red-700 bg-red-200/80 rounded px-0.5 leading-tight">
                          {tr('MERAH', '红日')}
                        </div>
                      )}
                    </th>
                  ))}
                  {['H', 'OFF', 'SPL', 'SD', 'IZIN', 'CFV', 'CL', 'CT', 'CM', 'HL/M', 'LAIN', tr('TDK HDR', '缺勤')].map(
                    (lbl, rIdx) => (
                      <th
                        key={`recap-${rIdx}`}
                        rowSpan={4}
                        className={`px-1 py-2 border border-slate-600 text-center font-bold text-[10px] min-w-[34px] ${
                          rIdx === 11
                            ? 'bg-pink-200 text-pink-950 min-w-[44px]'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {lbl}
                      </th>
                    )
                  )}
                </tr>

                {/* Row 3: Cycle day number */}
                <tr>
                  {days.map((d, idx) => (
                    <th
                      key={`cyc-${d.dateKey}`}
                      className={`px-1 py-0.5 border border-slate-600 text-center font-mono text-[9.5px] font-semibold ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${d.isOvershift ? 'bg-yellow-100 text-amber-900' : 'bg-slate-50 text-slate-600'}`}
                    >
                      {d.cycleDayNumber}
                    </th>
                  ))}
                </tr>

                {/* Row 4: Day short name */}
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

                {/* Row 5: Shift / Overshift / Reguler badge */}
                <tr>
                  {days.map((d, idx) => {
                    const cls = d.isReguler
                      ? d.isRedDate
                        ? 'bg-red-600 text-white'
                        : REGULER_VISUAL_META.headerClass
                      : d.isOvershift
                      ? OVERSHIFT_META.headerClass
                      : SHIFT_VISUAL_META[d.baseShift].headerClass;
                    const txt = d.isReguler
                      ? d.isRedDate
                        ? tr('LIBUR', '休')
                        : tr('REG', '常')
                      : d.isOvershift
                      ? tr('OVER', '换班')
                      : lang === 'zh'
                      ? SHIFT_VISUAL_META[d.baseShift].labelZh
                      : SHIFT_VISUAL_META[d.baseShift].labelId;

                    return (
                      <th
                        key={`sh-${d.dateKey}`}
                        onClick={() => openDateConfigModal(d)}
                        title={
                          d.isOvershift
                            ? 'OVERSHIFT (Rabu)'
                            : d.isReguler
                            ? d.isRedDate
                              ? d.redDateLabel
                              : 'Jam Reguler (08:00–17:00)'
                            : SHIFT_VISUAL_META[d.baseShift].labelId
                        }
                        className={`px-0.5 py-0.5 border border-slate-600 text-center text-[8.5px] font-extrabold tracking-tight uppercase ${
                          blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                        } ${cls} ${editMode && canEditEffective ? 'cursor-pointer hover:opacity-90' : ''}`}
                      >
                        {txt}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {visibleMembers.map((m) => {
                  const alias = employeeAliases[m.id] || '';
                  const recap = summary.memberRecap[m.id];

                  return (
                    <tr key={m.id} className="hover:brightness-[0.98]">
                      <td className="sticky left-0 z-10 bg-[#FDE047] text-[#0F172A] px-2 py-1.5 border border-slate-600">
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => openAliasModal(m)}
                            title={
                              editMode && canEditEffective
                                ? tr('Klik untuk tambah/ubah nama Mandarin', '点击添加/修改中文名')
                                : `${m.fullName} · ${m.position} · ${m.groupUnit}`
                            }
                            className={`flex-1 min-w-0 text-center font-bold ${
                              editMode && canEditEffective ? 'cursor-pointer hover:underline' : 'cursor-default'
                            }`}
                          >
                            <div className="text-[11px] leading-tight truncate">
                              {m.fullName}
                            </div>
                            {alias && (
                              <div className="text-[10px] font-semibold text-amber-950 leading-tight mt-0.5">
                                {alias}
                              </div>
                            )}
                            <div className="text-[8.5px] font-mono font-medium text-amber-900/90 leading-tight mt-0.5 truncate">
                              {m.idCardNumber ? m.idCardNumber : m.isManual ? 'MANUAL' : ''}
                              {m.isManual
                                ? ` · ${m.groupUnit}`
                                : isReguler || m.isExtraFromOtherGroup
                                ? `${m.idCardNumber ? ' · ' : ''}${m.groupUnit}`
                                : m.position === 'Penanggung Jawab'
                                ? ' · PJ'
                                : m.position === 'Wakil Penanggung Jawab'
                                ? ' · WPJ'
                                : ''}
                            </div>
                          </button>
                          {editMode && canEditEffective && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRosterMember(m)}
                              title={tr('Hapus karyawan dari daftar absensi ini', '从本表移除该员工')}
                              className="p-1 rounded hover:bg-red-100 text-red-700 shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {days.map((d, dIdx) => {
                        const status = getEffectiveCellStatus(records, m.id, d);
                        const isHadir = status === 'HADIR';
                        const statusMeta = ATTENDANCE_STATUS_META[status];
                        const bgClass = isHadir
                          ? d.isReguler
                            ? REGULER_VISUAL_META.cellClass
                            : d.isOvershift
                            ? OVERSHIFT_META.cellClass
                            : SHIFT_VISUAL_META[d.baseShift].cellClass
                          : statusMeta.cellClass;

                        return (
                          <td
                            key={`${m.id}-${d.dateKey}`}
                            className={`p-0 border border-slate-600 text-center align-middle h-[38px] ${
                              blockFirstDayIndices.has(dIdx)
                                ? 'border-l-[3px] border-l-slate-900'
                                : ''
                            } ${bgClass}`}
                          >
                            {editMode && canEditEffective ? (
                              <select
                                aria-label={`${m.fullName} ${d.dateKey}`}
                                value={status}
                                onChange={(e) =>
                                  handleCellChange(
                                    m.id,
                                    d,
                                    e.target.value as AttendanceStatusCode
                                  )
                                }
                                className="w-full h-full min-h-[36px] bg-transparent text-center text-[9.5px] font-bold focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#102A43] cursor-pointer px-0.5"
                              >
                                <option
                                  value="HADIR"
                                  className="bg-white text-slate-900 font-semibold"
                                >
                                  {d.hoursTop}-{d.hoursBottom}
                                </option>
                                {ATTENDANCE_SELECT_CODES.map((code) => (
                                  <option
                                    key={code}
                                    value={code}
                                    title={
                                      lang === 'zh'
                                        ? ATTENDANCE_STATUS_META[code].shortDescZh
                                        : ATTENDANCE_STATUS_META[code].shortDescId
                                    }
                                    className="bg-white text-slate-900 font-semibold"
                                  >
                                    {code}
                                  </option>
                                ))}
                                {status !== 'HADIR' &&
                                  !ATTENDANCE_SELECT_CODES.includes(status) && (
                                    <option
                                      value={status}
                                      className="bg-white text-slate-900 font-semibold"
                                    >
                                      {status}
                                    </option>
                                  )}
                              </select>
                            ) : isHadir ? (
                              <div className="flex flex-col items-center justify-center leading-[1.05] px-0.5 text-[9px] font-mono font-semibold">
                                <span>{d.hoursTop}</span>
                                <span>{d.hoursBottom}</span>
                              </div>
                            ) : (
                              <span
                                title={
                                  lang === 'zh'
                                    ? statusMeta.shortDescZh
                                    : statusMeta.shortDescId
                                }
                                className="text-[10px] tracking-tight font-extrabold"
                              >
                                {status}
                              </span>
                            )}
                          </td>
                        );
                      })}

                      {recap && (
                        <>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-sky-50/70 text-slate-800">
                            {recap.counts.HADIR + recap.counts.NEW}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-red-50/50 text-red-700 font-semibold">
                            {recap.counts.OFF || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-indigo-50/60 text-indigo-800 font-semibold">
                            {recap.counts.SPL || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-orange-50/50 text-orange-800 font-semibold">
                            {recap.counts.SD + recap.counts.SAKIT || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-amber-50/50 text-amber-800 font-semibold">
                            {recap.counts.IZIN || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-slate-50 text-slate-800 font-semibold">
                            {recap.counts.CFV + recap.counts.CFM || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-pink-50/50 text-pink-800 font-semibold">
                            {recap.counts.CL || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-teal-50/60 text-teal-800 font-semibold">
                            {recap.counts.CT || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-purple-50/60 text-purple-800 font-semibold">
                            {recap.counts.CM || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-emerald-50/60 text-emerald-800 font-semibold">
                            {recap.counts.HL + recap.counts.HLM + recap.counts.HM || ''}
                          </td>
                          <td className="border border-slate-600 text-center font-mono text-[10px] bg-stone-50 text-stone-800 font-semibold">
                            {recap.counts.BREAK +
                              recap.counts.DPP +
                              recap.counts.T +
                              recap.counts.K || ''}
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
                      className={`py-1 border border-slate-600 text-center font-mono font-bold text-[10px] ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      } ${d.isRedDate ? 'bg-red-100 text-red-700' : 'bg-white text-slate-800'}`}
                    >
                      {d.day}
                    </td>
                  ))}
                  <td colSpan={12} className="border border-slate-600 bg-slate-100" />
                </tr>

                {/* Footer Row 2: JUMLAH TIDAK HADIR */}
                <tr>
                  <td className="sticky left-0 z-10 bg-[#EC4899] text-white font-bold text-[10px] px-2 py-1.5 border border-slate-600 text-center uppercase tracking-wide">
                    {tr('JUMLAH TIDAK HADIR', '缺勤人数')}
                  </td>
                  {summary.absentPerDay.map((cnt, idx) => (
                    <td
                      key={`fabs-${days[idx].dateKey}`}
                      className={`py-1 border border-slate-600 text-center font-mono font-extrabold text-[10.5px] bg-pink-100 text-pink-950 ${
                        blockFirstDayIndices.has(idx) ? 'border-l-[3px] border-l-slate-900' : ''
                      }`}
                    >
                      {cnt}
                    </td>
                  ))}
                  <td colSpan={11} className="border border-slate-600 bg-pink-100" />
                  <td className="border border-slate-600 bg-pink-200 text-pink-950 font-mono font-extrabold text-center text-[10.5px]">
                    {summary.totalAbsentAll}
                  </td>
                </tr>

                {/* Footer Row 3: Total Karyawan + Hadir Count */}
                <tr>
                  <td className="sticky left-0 z-10 bg-[#FACC15] text-[#0F172A] font-display font-bold text-base px-2 py-1.5 border border-slate-600 text-center">
                    {visibleMembers.length}
                  </td>
                  {days.map((d, idx) => (
                    <td
                      key={`ftot-${d.dateKey}`}
                      className={`py-1 border border-slate-600 text-center font-mono text-[9px] leading-tight ${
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
                    colSpan={12}
                    className="border border-slate-600 bg-slate-100 text-[9px] text-slate-600 text-center font-medium px-2"
                  >
                    {tr('Total Hadir (incl. SPL)', '出勤总计（含 SPL）')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Red Dates & Notes */}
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
                    {d.day}/{d.yearMonth.split('-')[1]}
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
          {editMode && canEditEffective ? (
            <textarea
              rows={2}
              value={notes}
              maxLength={1000}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder={tr(
                'Contoh: Penyesuaian jadwal overshift Rabu, lembur khusus akhir siklus...',
                '例如：周三换班安排调整、周期末加班说明...'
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

      {/* Bottom Bilingual Attendance Legend Table & 5 Red Warning Notes */}
      <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px] sm:text-xs font-semibold text-slate-900">
            <tbody>
              {ATTENDANCE_LEGEND_PAIRS.map(([leftText, rightText], idx) => (
                <tr key={idx}>
                  <td className="border border-slate-700 px-2.5 py-1.5 w-1/2 bg-white">
                    {leftText}
                  </td>
                  <td className="border border-slate-700 px-2.5 py-1.5 w-1/2 bg-white">
                    {rightText}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-1 pt-1">
          {ATTENDANCE_BOTTOM_WARNINGS.map((line, idx) => (
            <p
              key={idx}
              className="text-[11px] sm:text-xs font-medium text-red-600 leading-snug"
            >
              {line}
            </p>
          ))}
        </div>
      </div>

      {/* Date Header Config Modal */}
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
                    {isReguler
                      ? tr('Otomatis (Reguler 08:00–17:00, Libur di Tanggal Merah)', '自动（常规班，红日休）')
                      : tr('Otomatis (Rotasi Mingguan & Rabu Overshift)', '自动（每周轮班及周三换班）')}
                  </option>
                  <option value="PAGI">{tr('Pagi — Biru (08:00–16:00)', '早班 — 蓝色 (08:00–16:00)')}</option>
                  <option value="SIANG">{tr('Siang — Hijau (16:00–24:00)', '中班 — 绿色 (16:00–24:00)')}</option>
                  <option value="MALAM">{tr('Malam — Merah Muda (24:00–08:00)', '夜班 — 粉色 (24:00–08:00)')}</option>
                  {!isReguler && (
                    <>
                      <option value="OVERSHIFT_PAGI">
                        {tr('Overshift Pagi — Kuning (08:00–20:00)', '早班换班 — 黄色 (08:00–20:00)')}
                      </option>
                      <option value="OVERSHIFT_SIANG">
                        {tr('Overshift Siang — Kuning (20:00–08:00)', '中班换班 — 黄色 (20:00–08:00)')}
                      </option>
                    </>
                  )}
                  <option value="OVERSHIFT_OFF">
                    {tr('Libur / OFF Transisi', '休息 / 过渡 OFF')}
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
              <span className="font-bold text-[#102A43]">{aliasTarget.fullName}</span>
              {aliasTarget.idCardNumber ? ` (${aliasTarget.idCardNumber})` : ''}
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

      {/* PJ Lock & Submit Confirmation Modal (With Irreversible Warning) */}
      {pjSubmitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPjSubmit}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h4 className="font-display font-bold text-base text-[#102A43]">
                  {tr('Persetujuan Penanggung Jawab', '负责人确认并提交')}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPjSubmitModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-xs text-red-900 space-y-1.5">
              <div className="font-bold uppercase tracking-wide flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>{tr('PERINGATAN PENTING', '重要警告')}</span>
              </div>
              <p className="leading-relaxed">
                {tr(
                  'Setelah Anda menyetujui absensi ini, data akan DIKUNCI dan tidak dapat diubah lagi oleh Penanggung Jawab. Perubahan hanya dapat dilakukan jika Admin menolak dan membuka kembali portal untuk revisi.',
                  '一旦您确认提交，考勤表将被锁定且负责人无法再修改。仅当管理员驳回后才会自动解锁供修改。'
                )}
              </p>
            </div>

            <div className="text-xs text-slate-600">
              {groupUnit} · <span className="font-mono font-semibold">{periodRangeLabel}</span> (
              {allGroupMembers.length} {tr('karyawan', '人')})
            </div>

            <textarea
              rows={2}
              value={pjNoteInput}
              maxLength={1000}
              onChange={(e) => setPjNoteInput(e.target.value)}
              placeholder={tr('Catatan pengajuan ke Admin (opsional)...', '提交备注（可选）...')}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={pjSubmitting}
                onClick={() => setPjSubmitModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Periksa Kembali', '返回检查')}
              </button>
              <button
                type="submit"
                disabled={pjSubmitting}
                className="px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1b3a5c] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {pjSubmitting
                  ? tr('Mengunci...', '提交中...')
                  : tr('Ya, Setujui & Kunci Absensi', '确认锁定并提交管理员')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Verification / Reject Modal */}
      {adminDecisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmAdminVerify}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h4
                className={`font-display font-bold text-base ${
                  adminDecisionModal === 'ADMIN_VERIFIED' ? 'text-[#2563A6]' : 'text-red-700'
                }`}
              >
                {adminDecisionModal === 'ADMIN_VERIFIED'
                  ? tr('Verifikasi Admin → Lanjut Supervisor', '管理员核验通过')
                  : tr('Tolak & Buka Portal Revisi PJ', '管理员驳回并解锁')}
              </h4>
              <button
                type="button"
                onClick={() => setAdminDecisionModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {adminDecisionModal === 'ADMIN_VERIFIED'
                ? tr(
                    'Absensi akan diteruskan ke Supervisor untuk ACC final dan tetap dalam kondisi terkunci.',
                    '考勤表将继续保持锁定状态，并提交至主管进行最终审批 (ACC)。'
                  )
                : tr(
                    'Portal absensi akan otomatis terbuka kembali sehingga Penanggung Jawab dapat langsung melakukan revisi.',
                    '考勤表将自动解锁，负责人可以立即进行修订并重新提交。'
                  )}
            </p>

            <textarea
              rows={3}
              value={adminNoteInput}
              maxLength={1000}
              onChange={(e) => setAdminNoteInput(e.target.value)}
              placeholder={
                adminDecisionModal === 'ADMIN_VERIFIED'
                  ? tr('Catatan verifikasi Admin (opsional)...', '核验备注（可选）...')
                  : tr('Wajib tulis alasan penolakan / bagian yang perlu direvisi...', '请填写驳回原因...')
              }
              required={adminDecisionModal === 'ADMIN_REJECTED'}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={adminVerifying}
                onClick={() => setAdminDecisionModal(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={adminVerifying}
                className={`px-4 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  adminDecisionModal === 'ADMIN_VERIFIED'
                    ? 'bg-[#2563A6] hover:bg-[#1d4f85]'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {adminVerifying
                  ? tr('Memproses...', '处理中...')
                  : adminDecisionModal === 'ADMIN_VERIFIED'
                  ? tr('Setujui & Teruskan ke Supervisor', '确认并提交主管')
                  : tr('Tolak & Buka Portal PJ', '确认驳回并解锁')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Supervisor ACC Confirmation Modal */}
      {accDecisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmAcc}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h4
                className={`font-display font-bold text-base ${
                  accDecisionModal === 'APPROVED' ? 'text-emerald-800' : 'text-red-700'
                }`}
              >
                {accDecisionModal === 'APPROVED'
                  ? tr('Konfirmasi ACC Final Supervisor', '确认主管最终批准 (ACC)')
                  : tr('Kembalikan untuk Revisi', '退回修改')}
              </h4>
              <button
                type="button"
                onClick={() => setAccDecisionModal(null)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {groupUnit} · <span className="font-mono font-semibold">{periodRangeLabel}</span> (
              {allGroupMembers.length} {tr('karyawan', '人')})
            </p>
            <textarea
              rows={3}
              value={accNoteInput}
              maxLength={1000}
              onChange={(e) => setAccNoteInput(e.target.value)}
              placeholder={
                accDecisionModal === 'APPROVED'
                  ? tr('Catatan persetujuan (opsional)...', '审批备注（可选）...')
                  : tr('Alasan revisi yang diperlukan...', '请填写需修改的原因...')
              }
              required={accDecisionModal === 'REJECTED'}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAccDecisionModal(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={approving}
                className={`px-4 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  accDecisionModal === 'APPROVED'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {approving
                  ? tr('Memproses...', '处理中...')
                  : accDecisionModal === 'APPROVED'
                  ? tr('Ya, ACC Sekarang', '确认批准 (ACC)')
                  : tr('Kirim Permintaan Revisi', '确认退回')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Portal Perbaikan Modal (Admin & Supervisor) */}
      {reopenModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReopen}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-700">
                <Unlock className="w-5 h-5 shrink-0" />
                <h4 className="font-display font-bold text-base text-[#102A43]">
                  {tr('Buka Portal Perbaikan Absensi', '开启考勤修正通道')}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setReopenModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 leading-relaxed">
              {tr(
                `Lembar ${groupUnit} (${periodRangeLabel}) akan dibuka kembali ke Tahap Perubahan (Draft) agar dapat diperbaiki oleh PJ/WPJ grup terkait atau Admin. Setelah diperbaiki, lembar perlu diajukan & diverifikasi ulang.`,
                `${groupUnit}（${periodRangeLabel}）考勤表将重新解锁为草稿状态，供负责人或管理员修改。修正后需重新提交核验与审批。`
              )}
            </div>

            <textarea
              rows={3}
              value={reopenReason}
              maxLength={1000}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder={tr(
                'Alasan membuka Portal Perbaikan (contoh: salah input status tanggal 22)...',
                '开启修正通道原因（例如：22日考勤状态录入错误）...'
              )}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={reopening}
                onClick={() => setReopenModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={reopening}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {reopening
                  ? tr('Membuka...', '正在解锁...')
                  : tr('Ya, Buka Portal Perbaikan', '确认开启修正通道')}
              </button>
            </div>
          </form>
        </div>
      )}
      </>
      )}
    </div>
  );
}
