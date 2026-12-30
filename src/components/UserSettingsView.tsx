import React, { useEffect, useState } from 'react';
import {
  Shield,
  Plus,
  Download,
  Check,
  Database,
  Clock,
  Share2,
  Trash2,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  deleteCollectionRecord,
  listActivityLogs,
  listApprovalRecords,
  listAttendanceAccessAudit,
  listOrgMembers,
  listUsers,
  saveProduct,
  saveSystemSettings,
  syncEmployeeAuthDirectoryFromMembers,
  updateUserRoleAndStatus,
  type AttendanceAccessAuditRow,
} from '../lib/dbService';
import {
  EMPLOYEE_DOC_PREFIX,
  extractEmployeeDocIdFromEmail,
  isInternalEmployeeEmail,
} from '../lib/employeeAuth';
import { AutoText } from './AutoText';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  DEFAULT_AUTHORITY_MATRIX,
  DEFAULT_LOCATIONS,
  PRODUCT_CATEGORIES,
  USER_ROLE_DESCRIPTIONS,
  USER_ROLES,
  normalizeUserRole,
  sanitizeText,
  type ActivityLog,
  type ApprovalRecord,
  type AuthorityMatrixConfig,
  type ProductCategory,
  type ProductMaster,
  type SystemSettings,
  type UserPrivateInfo,
  type UserProfile,
  type UserRole,
} from '../types/qmgp';

// ==================== USER MANAGEMENT ====================
export function UserManagementView() {
  const { profile, permissions, isEmployeeAccount, changeEmployeePassword } = useAuth();
  const { tr, userRoleLabel } = useLanguage();
  const [users, setUsers] = useState<Array<UserProfile & { privateInfo?: UserPrivateInfo }>>([]);
  const [orgMemberIdByName, setOrgMemberIdByName] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [syncingDirectory, setSyncingDirectory] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, members] = await Promise.all([
        listUsers(profile?.role === 'Administrator'),
        listOrgMembers().catch(() => []),
      ]);
      const idMap = new Map<string, string>();
      for (const m of members) {
        const key = String(m.fullName || '').trim().toLowerCase();
        const code = String(m.idCardNumber || '').trim();
        if (key && code && !idMap.has(key)) {
          idMap.set(key, code);
        }
      }
      setOrgMemberIdByName(idMap);
      setUsers(data);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal memuat daftar pengguna.', '加载用户列表失败。'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [profile?.role]);

  const resolveEmployeeId = (u: UserProfile & { privateInfo?: UserPrivateInfo }): string => {
    const direct = String(u.privateInfo?.employeeCode || '').trim();
    if (direct) return direct;
    const email = u.privateInfo?.email;
    if (email && isInternalEmployeeEmail(email)) {
      const docId = extractEmployeeDocIdFromEmail(email);
      if (docId) {
        return docId.startsWith(EMPLOYEE_DOC_PREFIX)
          ? docId.slice(EMPLOYEE_DOC_PREFIX.length).toUpperCase()
          : docId.toUpperCase();
      }
    }
    const nameKey = String(u.displayName || '').trim().toLowerCase();
    if (nameKey && orgMemberIdByName.has(nameKey)) {
      return orgMemberIdByName.get(nameKey) || '';
    }
    return '';
  };

  const handleUpdateUser = async (
    target: UserProfile & { privateInfo?: UserPrivateInfo },
    newRole: UserRole,
    newStatus: 'Active' | 'Suspended'
  ) => {
    if (!profile || !permissions.canManageUsers) return;
    setSavingUid(target.uid);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await updateUserRoleAndStatus({
        targetUid: target.uid,
        role: newRole,
        status: newStatus,
        email: target.privateInfo?.email,
        actor: { uid: profile.uid, name: profile.displayName, role: profile.role },
      });
      setFeedback(
        tr(
          `Hak akses ${target.displayName} diperbarui menjadi ${newRole} (${newStatus}).`,
          `${target.displayName} 的权限已更新为 ${userRoleLabel(newRole)}（${
            newStatus === 'Active' ? '启用' : '已停用'
          }）。`
        )
      );
      await load();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr(
            `Gagal memperbarui hak akses ${target.displayName}.`,
            `更新 ${target.displayName} 权限失败。`
          )
      );
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            {tr(
              'Manajemen Pengguna & Kontrol Akses (RBAC)',
              '用户管理与访问控制 (RBAC)'
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Pengaturan 7 peran resmi Divisi QM-GP yang diberlakukan di aplikasi dan aturan keamanan Cloud Firestore. Administrator Google memiliki akses tertinggi penuh; Admin Statistik memiliki akses operasional penuh.',
              '管理 QM-GP 部门的 7 个官方角色（在应用层及 Cloud Firestore 安全规则中同时生效）。Google 管理员拥有最高权限；统计管理员拥有完整业务操作权限。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-[#102A43]">
            {users.length} {tr('Akun Terdaftar', '个已登录账号')}
          </span>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#102A43] hover:bg-slate-50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#2563A6] ${loading ? 'animate-spin' : ''}`} />
            <span>{tr('Muat Ulang', '刷新')}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const url = window.location.origin;
              try {
                await navigator.clipboard.writeText(url);
                setFeedback(
                  tr(
                    `Tautan login karyawan berhasil disalin: ${url}`,
                    `员工登录链接已复制：${url}`
                  )
                );
              } catch {
                setFeedback(
                  tr(
                    `Bagikan tautan login perusahaan ini: ${url}`,
                    `请分享以下公司登录链接：${url}`
                  )
                );
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#102A43] hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <Share2 className="w-4 h-4 text-[#2563A6]" />
            <span>{tr('Salin Link Login Karyawan', '复制员工登录链接')}</span>
          </button>
        </div>
      </div>

      {(permissions.canManageUsers ||
        profile?.role === 'Penanggung Jawab' ||
        profile?.role === 'Wakil Penanggung Jawab') && (
        <div className="p-4 rounded-xl bg-sky-50/80 border border-sky-200 text-xs text-[#102A43] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="leading-relaxed">
              <div className="font-semibold text-sm mb-1 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#2563A6]" />
                <span>{tr('Aktivasi Login ID Karyawan (Tanpa Akun Google)', '员工工号登录启用（无需 Google 账号）')}</span>
              </div>
              <p>
                {tr(
                  'Sinkronkan seluruh data ID Karyawan dari Struktur Organisasi agar karyawan dapat langsung masuk menggunakan ID Karyawan & sandi. Pastikan metode Email/Password telah aktif di Firebase Console (Authentication → Sign-in method). Anda juga dapat mengatur sandi standar aktivasi awal melalui variabel server EMPLOYEE_DEFAULT_PASSWORD di menu Settings > Secrets.',
                  '将组织架构中的所有员工工号同步至登录白名单，员工即可使用工号与密码直接登录。请确保已在 Firebase 控制台启用 Email/Password 登录方式，并可在 Settings > Secrets 中设置初始激活密码 EMPLOYEE_DEFAULT_PASSWORD。'
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={syncingDirectory}
              onClick={async () => {
                if (!profile) return;
                setSyncingDirectory(true);
                setFeedback(null);
                setErrorMsg(null);
                try {
                  const res = await syncEmployeeAuthDirectoryFromMembers({
                    uid: profile.uid,
                    name: profile.displayName,
                    role: profile.role,
                  });
                  setFeedback(
                    tr(
                      `Sinkronisasi selesai: ${res.synced} ID Karyawan aktif${res.rolesUpdated > 0 ? `, ${res.rolesUpdated} peran akun diperbarui` : ''}${res.skipped > 0 ? ` (${res.skipped} dilewati)` : ''}.`,
                      `同步完成：已启用 ${res.synced} 个员工工号登录${res.rolesUpdated > 0 ? `，已更新 ${res.rolesUpdated} 个账号角色` : ''}${res.skipped > 0 ? `（跳过 ${res.skipped} 个）` : ''}。`
                    )
                  );
                } catch (err: any) {
                  setErrorMsg(
                    err?.message ||
                      tr('Gagal menyinkronkan direktori ID Karyawan.', '同步员工工号登录名单失败。')
                  );
                } finally {
                  setSyncingDirectory(false);
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#193b5c] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingDirectory ? 'animate-spin' : ''}`} />
              <span>
                {syncingDirectory
                  ? tr('Menyinkronkan...', '同步中...')
                  : tr('Sinkronkan ID Karyawan', '同步员工工号')}
              </span>
            </button>
          </div>
          <p className="text-[11px] text-slate-600 border-t border-sky-200/80 pt-2">
            {tr(
              'Pemetaan otomatis jabatan saat login ID Karyawan: Supervisor → Supervisor, Sekretaris → Sekretaris, Admin / Admin Statistik → Admin Statistik (akses operasional penuh), Penanggung Jawab → Penanggung Jawab, Wakil Penanggung Jawab → Wakil Penanggung Jawab. Peran Administrator tetap khusus akun Google terverifikasi.',
              '工号登录自动角色映射：主管 → Supervisor，秘书 → Sekretaris，统计文员 → Admin Statistik（完整业务权限），负责人 → Penanggung Jawab，副负责人 → Wakil Penanggung Jawab。Administrator 仅限已验证 Google 管理员账号。'
            )}
          </p>
        </div>
      )}

      {isEmployeeAccount && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-2 mb-1">
            <KeyRound className="w-4 h-4 text-[#2563A6]" />
            <span>{tr('Ganti Sandi Login Saya', '修改我的登录密码')}</span>
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            {tr(
              'Demi keamanan akun Anda, ganti sandi standar awal dengan sandi pribadi minimal 6 karakter.',
              '为保障账号安全，请将初始密码修改为至少 6 位的个人密码。'
            )}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              setErrorMsg(null);
              if (newPassword.trim().length < 6) {
                setErrorMsg(tr('Sandi baru minimal 6 karakter.', '新密码至少 6 位。'));
                return;
              }
              if (newPassword !== confirmPassword) {
                setErrorMsg(tr('Konfirmasi sandi tidak sama.', '两次输入的密码不一致。'));
                return;
              }
              setChangingPassword(true);
              try {
                await changeEmployeePassword(newPassword);
                setNewPassword('');
                setConfirmPassword('');
                setFeedback(tr('Sandi login berhasil diperbarui.', '登录密码已成功更新。'));
              } catch (err: any) {
                setErrorMsg(err?.message || tr('Gagal mengganti sandi.', '修改密码失败。'));
              } finally {
                setChangingPassword(false);
              }
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={tr('Sandi baru (min. 6 karakter)', '新密码（至少 6 位）')}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
              minLength={6}
              required
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={tr('Ulangi sandi baru', '确认新密码')}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2563A6]"
              minLength={6}
              required
            />
            <button
              type="submit"
              disabled={changingPassword}
              className="px-4 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e5086] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 shrink-0"
            >
              {changingPassword ? tr('Menyimpan...', '保存中...') : tr('Simpan Sandi', '保存密码')}
            </button>
          </form>
        </div>
      )}

      {/* Keterangan Masing-Masing Peran dalam Platform */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-sm text-[#102A43] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#2563A6]" />
              <span>
                {tr(
                  'Keterangan Peran & Hak Akses dalam Platform PT. TTRI (QM-GP)',
                  'PT. TTRI (QM-GP) 平台各角色说明与权限边界'
                )}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {tr(
                'Pengisian Laporan Pelanggaran, Catatan Prestasi, Evaluasi Tindak Lanjut, Buat Inspeksi Harian, dan Catat Kondisi tersedia untuk Administrator, Admin Statistik, Penanggung Jawab, dan Wakil Penanggung Jawab. Sekretaris mengelola Dokumen GM-GP, Struktur Organisasi, Mading, serta SCORE.',
                '违规报告、表彰记录、整改跟进评估、新建每日检验与记录现场状况开放给系统管理员、统计管理员、负责人与副负责人。秘书负责文档中心、组织架构、电子看板与 SCORE。'
              )}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {USER_ROLE_DESCRIPTIONS.map((item) => (
            <div
              key={item.role}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-bold ${item.badgeClass}`}
                >
                  {userRoleLabel(item.role)}
                </span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                    item.canFillForms
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {item.canFillForms
                    ? tr('Bisa Isi Laporan', '可填报表单')
                    : tr('Tidak Isi Input Harian', '不可填报日常表单')}
                </span>
              </div>
              <div className="text-xs font-semibold text-[#102A43]">
                {tr(item.titleId, item.titleZh)}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {tr(item.descId, item.descZh)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {!permissions.canManageUsers && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#2563A6]" />
          <span>
            {tr(
              'Mode lihat daftar personel. Perubahan peran dan status akun hanya tersedia untuk Administrator.',
              '当前为人员列表只读模式。仅管理员可修改角色与账号状态。'
            )}
          </span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{tr('Nama Personel', '人员姓名')}</th>
                {profile?.role === 'Administrator' && (
                  <th className="py-3 px-4">{tr('Email Terverifikasi', '已验证邮箱')}</th>
                )}
                <th className="py-3 px-4">{tr('Peran (Role)', '角色 (Role)')}</th>
                <th className="py-3 px-4">{tr('Status Akun', '账号状态')}</th>
                {permissions.canManageUsers && (
                  <th className="py-3 px-4 text-right">{tr('Simpan', '保存')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    {tr('Memuat data pengguna...', '正在加载用户数据...')}
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    {tr('Belum ada pengguna terdaftar.', '暂无已注册用户。')}
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <UserRow
                    key={u.uid}
                    user={u}
                    employeeId={resolveEmployeeId(u)}
                    canManage={permissions.canManageUsers}
                    isSuperAdmin={profile?.role === 'Administrator'}
                    showEmailCol={profile?.role === 'Administrator'}
                    saving={savingUid === u.uid}
                    onSave={handleUpdateUser}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function UserRow({
  user,
  employeeId,
  canManage,
  isSuperAdmin,
  showEmailCol,
  saving,
  onSave,
}: {
  user: UserProfile & { privateInfo?: UserPrivateInfo };
  employeeId: string;
  canManage: boolean;
  isSuperAdmin: boolean;
  showEmailCol: boolean;
  saving: boolean;
  onSave: (
    u: UserProfile & { privateInfo?: UserPrivateInfo },
    role: UserRole,
    status: 'Active' | 'Suspended'
  ) => Promise<void>;
}) {
  const { tr, userRoleLabel } = useLanguage();
  const normalizedRole = normalizeUserRole(user.role);
  const [role, setRole] = useState<UserRole>(normalizedRole);
  const [status, setStatus] = useState<'Active' | 'Suspended'>(user.status);
  const rowLocked = normalizedRole === 'Administrator' && !isSuperAdmin;
  const editable = canManage && !rowLocked;
  const assignableRoles = isSuperAdmin
    ? USER_ROLES
    : USER_ROLES.filter((r) => r !== 'Administrator');

  useEffect(() => {
    setRole(normalizeUserRole(user.role));
    setStatus(user.status);
  }, [user.role, user.status]);

  return (
    <tr className="hover:bg-slate-50">
      <td className="py-3 px-4">
        <div className="font-medium text-[#102A43]">{user.displayName}</div>
        <div className="text-[11px] font-mono text-slate-500">
          {employeeId
            ? `${tr('ID Karyawan', '工号')}: ${employeeId}`
            : tr('ID belum terhubung', '未绑定工号')}
        </div>
      </td>
      {showEmailCol && (
        <td className="py-3 px-4 text-xs text-slate-600">
          {user.privateInfo?.email || tr('(Terkunci / Privat)', '（已锁定 / 私密）')}
        </td>
      )}
      <td className="py-3 px-4">
        {editable ? (
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {assignableRoles.map((r) => (
              <option key={r} value={r}>
                {userRoleLabel(r)}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs font-semibold text-[#2563A6]">
            {userRoleLabel(user.role)}
          </span>
        )}
      </td>
      <td className="py-3 px-4">
        {editable ? (
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'Active' | 'Suspended')}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="Active">{tr('Active (Aktif)', '启用')}</option>
            <option value="Suspended">{tr('Suspended (Nonaktif)', '已停用')}</option>
          </select>
        ) : (
          <span
            className={`text-xs font-semibold ${
              user.status === 'Active' ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {user.status === 'Active' ? tr('Active', '启用') : tr('Suspended', '已停用')}
          </span>
        )}
      </td>
      {canManage && (
        <td className="py-3 px-4 text-right">
          {editable ? (
            <button
              type="button"
              disabled={saving || (role === user.role && status === user.status)}
              onClick={() => onSave(user, role, status)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {saving ? tr('Menyimpan...', '保存中...') : tr('Simpan', '保存')}
              </span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">
              {tr('Terkunci', '已锁定')}
            </span>
          )}
        </td>
      )}
    </tr>
  );
}

// ==================== SETTINGS VIEW ====================
interface SettingsViewProps {
  products: ProductMaster[];
  settings: SystemSettings | null;
  backupPayload: Record<string, unknown>;
  onRefresh: () => Promise<void>;
  onSeedDemo: () => Promise<void>;
}

export function SettingsView({
  products,
  settings,
  backupPayload,
  onRefresh,
  onSeedDemo,
}: SettingsViewProps) {
  const { profile, permissions } = useAuth();
  const { tr, userRoleLabel, productCategoryLabel } = useLanguage();
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [tab, setTab] = useState<'products' | 'authority' | 'logs'>('products');
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canSyncEmployeeDirectory =
    permissions.canManageUsers ||
    profile?.role === 'Penanggung Jawab' ||
    profile?.role === 'Wakil Penanggung Jawab';
  const [syncingEmployees, setSyncingEmployees] = useState(false);
  const [empStats, setEmpStats] = useState<{
    total: number;
    withId: number;
    missingNames: string[];
  } | null>(null);
  const [accessAuditRows, setAccessAuditRows] = useState<AttendanceAccessAuditRow[]>([]);

  const loadEmpStats = async () => {
    try {
      const [members, auditRows] = await Promise.all([
        listOrgMembers(),
        listAttendanceAccessAudit().catch(() => [] as AttendanceAccessAuditRow[]),
      ]);
      const withId = members.filter((m) => String(m.idCardNumber || '').trim().length > 0).length;
      const missingNames = members
        .filter((m) => String(m.idCardNumber || '').trim().length === 0)
        .map((m) => m.fullName)
        .slice(0, 8);
      setEmpStats({ total: members.length, withId, missingNames });
      setAccessAuditRows(auditRows);
    } catch {
      // Non-fatal preview stat
    }
  };

  useEffect(() => {
    if (canSyncEmployeeDirectory) {
      loadEmpStats();
    }
  }, [canSyncEmployeeDirectory]);

  // Product Master Form (1. Pelanggan, 2. Spesifikasi, 3. Toleransi)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('ALL');
  const [selectedProductDetail, setSelectedProductDetail] = useState<ProductMaster | null>(null);
  const [deleteTargetProduct, setDeleteTargetProduct] = useState<ProductMaster | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const marketSegmentLabel = (seg: string) => {
    if (seg === 'Domestik') return tr('Domestik', '国内市场');
    if (seg === 'Export') return tr('Export', '出口市场');
    if (seg === 'OEM / Proyek') return tr('OEM / Proyek', 'OEM / 工程项目');
    return seg;
  };

  const handleConfirmDeleteProduct = async (reason: string) => {
    if (!deleteTargetProduct?.id || !profile || !permissions.canDeleteRecords) return;
    setDeletingProduct(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      await deleteCollectionRecord(
        'products',
        deleteTargetProduct.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module: 'Master Produk Baja',
          details: `Hapus ${deleteTargetProduct.code} (${deleteTargetProduct.name}) — ${reason}`,
        }
      );
      if (editingProductId === deleteTargetProduct.id) {
        resetProductForm();
      }
      setMessage(
        tr(
          `Master produk ${deleteTargetProduct.code} berhasil dihapus.`,
          `产品主数据 ${deleteTargetProduct.code} 已删除。`
        )
      );
      setDeleteTargetProduct(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message || tr('Gagal menghapus master produk baja.', '删除钢材产品主数据失败。')
      );
    } finally {
      setDeletingProduct(false);
    }
  };

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('BAJA LEBAR');
  const [specRevision, setSpecRevision] = useState('Rev.01');

  // 1. Pelanggan
  const [customerName, setCustomerName] = useState('');
  const [customerCode, setCustomerCode] = useState('');
  const [marketSegment, setMarketSegment] = useState<'Domestik' | 'Export' | 'OEM / Proyek'>('Domestik');
  const [customerRequirement, setCustomerRequirement] = useState('');

  // 2. Spesifikasi
  const [steelGrade, setSteelGrade] = useState('SS400');
  const [standardReference, setStandardReference] = useState('JIS G3101');
  const [profileSize, setProfileSize] = useState('');
  const [stdLength, setStdLength] = useState('6000');
  const [stdWidth, setStdWidth] = useState('1500');
  const [stdThick, setStdThick] = useState('12');
  const [flangeWidth, setFlangeWidth] = useState('250');
  const [webThick, setWebThick] = useState('9');
  const [flangeThick, setFlangeThick] = useState('14');
  const [stdDia, setStdDia] = useState('32');
  const [stdWeight, setStdWeight] = useState('847.8');
  const [surfaceFinish, setSurfaceFinish] = useState('Hot Rolled / Mill Finish');
  const [mechanicalSpec, setMechanicalSpec] = useState('');

  // 3. Toleransi
  const [tolMin, setTolMin] = useState('11.6');
  const [tolMax, setTolMax] = useState('12.4');
  const [lengthTol, setLengthTol] = useState('10');
  const [widthTol, setWidthTol] = useState('5');
  const [flangeTol, setFlangeTol] = useState('3');
  const [flatnessTol, setFlatnessTol] = useState('2');
  const [ovalityTol, setOvalityTol] = useState('0.4');
  const [weightTol, setWeightTol] = useState('2.5');
  const [toleranceNotes, setToleranceNotes] = useState('');

  // Authority Matrix
  const [matrix, setMatrix] = useState<AuthorityMatrixConfig>(
    settings?.authorityMatrix || DEFAULT_AUTHORITY_MATRIX
  );

  useEffect(() => {
    if (settings?.authorityMatrix) {
      setMatrix(settings.authorityMatrix);
    }
  }, [settings?.authorityMatrix]);

  useEffect(() => {
    if (permissions.canViewActivityLogs) {
      Promise.all([listActivityLogs(), listApprovalRecords()])
        .then(([l, a]) => {
          setLogs(l);
          setApprovals(a);
        })
        .catch((err: any) => {
          setErrorMsg(
            err?.message ||
              tr(
                'Gagal memuat log aktivitas & riwayat persetujuan.',
                '加载活动日志与审批记录失败。'
              )
          );
        });
    }
  }, [permissions.canViewActivityLogs]);

  const applyCategoryDefaults = (cat: ProductCategory, force = false) => {
    setCategory(cat);
    if (editingProductId && !force) return;
    if (cat === 'BAJA LEBAR') {
      setSteelGrade('SS400');
      setStandardReference('JIS G3101 / ASTM A36');
      setProfileSize('');
      setStdLength('6000');
      setStdWidth('1500');
      setStdThick('12');
      setStdWeight('847.8');
      setTolMin('11.6');
      setTolMax('12.4');
      setLengthTol('10');
      setWidthTol('5');
      setFlatnessTol('2');
      setWeightTol('2.5');
    } else if (cat === 'BAJA BALOK') {
      setSteelGrade('SS400 / SM490');
      setStandardReference('JIS G3192 / SNI 07-7178');
      setProfileSize('H-Beam 250x250x9x14');
      setStdLength('12000');
      setFlangeWidth('250');
      setWebThick('9');
      setFlangeThick('14');
      setStdWeight('868.8');
      setTolMin('13.3');
      setTolMax('14.7');
      setLengthTol('25');
      setFlangeTol('3');
      setFlatnessTol('2');
      setOvalityTol('2');
      setWeightTol('2.5');
    } else {
      setSteelGrade('S45C / BJTS 420');
      setStandardReference('JIS G4051 / JIS G3191');
      setProfileSize('Round Bar / Chamfered End');
      setStdLength('6000');
      setStdDia('32');
      setStdWeight('37.9');
      setTolMin('31.6');
      setTolMax('32.4');
      setLengthTol('15');
      setOvalityTol('0.4');
      setFlatnessTol('1.5');
      setWeightTol('2.0');
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setCode('');
    setName('');
    setSpecRevision('Rev.01');
    setCustomerName('');
    setCustomerCode('');
    setMarketSegment('Domestik');
    setCustomerRequirement('');
    setMechanicalSpec('');
    setToleranceNotes('');
    applyCategoryDefaults(category, true);
  };

  const handleEditProduct = (p: ProductMaster) => {
    setEditingProductId(p.id || null);
    setCode(p.code);
    setName(p.name);
    setCategory(p.category);
    setSpecRevision(p.specRevision || 'Rev.01');
    setCustomerName(p.customerDetail?.customerName || p.customerName || '');
    setCustomerCode(p.customerDetail?.customerCode || '');
    setMarketSegment(p.customerDetail?.marketSegment || 'Domestik');
    setCustomerRequirement(p.customerDetail?.customerRequirement || '');

    setSteelGrade(p.specificationDetail?.steelGrade || p.steelGrade || 'SS400');
    setStandardReference(p.specificationDetail?.standardReference || p.standardReference || '');
    setProfileSize(p.specificationDetail?.profileSize || '');
    setStdLength(String(p.standardLengthMm ?? 6000));
    setStdWidth(String(p.standardWidthMm ?? 1500));
    setStdThick(String(p.standardThicknessMm ?? 12));
    setFlangeWidth(String(p.specificationDetail?.flangeWidthMm ?? p.standardWidthMm ?? 250));
    setWebThick(String(p.specificationDetail?.webThicknessMm ?? 9));
    setFlangeThick(String(p.specificationDetail?.flangeThicknessMm ?? p.standardThicknessMm ?? 14));
    setStdDia(String(p.standardDiameterMm ?? 32));
    setStdWeight(String(p.standardWeightKg ?? 0));
    setSurfaceFinish(p.specificationDetail?.surfaceFinish || 'Hot Rolled / Mill Finish');
    setMechanicalSpec(p.specificationDetail?.mechanicalSpec || '');

    setTolMin(String(p.toleranceMinMm ?? 0));
    setTolMax(String(p.toleranceMaxMm ?? 0));
    setLengthTol(String(p.toleranceDetail?.lengthToleranceMm ?? 10));
    setWidthTol(String(p.toleranceDetail?.widthToleranceMm ?? 5));
    setFlangeTol(String(p.toleranceDetail?.flangeToleranceMm ?? 3));
    setFlatnessTol(String(p.toleranceDetail?.flatnessOrStraightnessMm ?? 2));
    setOvalityTol(String(p.toleranceDetail?.ovalityOrSquarenessMm ?? 0.4));
    setWeightTol(String(p.toleranceDetail?.weightTolerancePct ?? p.weightTolerancePct ?? 2.5));
    setToleranceNotes(p.toleranceDetail?.notes || '');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      const cleanCustomer = sanitizeText(customerName, 150);
      const cleanGrade = sanitizeText(steelGrade, 60);
      const cleanStdRef = sanitizeText(standardReference, 80);

      await saveProduct(
        {
          ...(editingProductId ? { id: editingProductId } : {}),
          organizationId: 'PT_TTRI_QMGP',
          code: sanitizeText(code, 40),
          name: sanitizeText(name, 150),
          category,
          specRevision: sanitizeText(specRevision, 40) || 'Rev.01',
          ...(cleanCustomer ? { customerName: cleanCustomer } : {}),
          ...(cleanGrade ? { steelGrade: cleanGrade } : {}),
          ...(cleanStdRef ? { standardReference: cleanStdRef } : {}),
          customerDetail: {
            customerName: cleanCustomer || '-',
            ...(customerCode.trim() ? { customerCode: sanitizeText(customerCode, 40) } : {}),
            marketSegment,
            ...(customerRequirement.trim()
              ? { customerRequirement: sanitizeText(customerRequirement, 300) }
              : {}),
          },
          specificationDetail: {
            steelGrade: cleanGrade,
            standardReference: cleanStdRef,
            ...(profileSize.trim() ? { profileSize: sanitizeText(profileSize, 100) } : {}),
            ...(category === 'BAJA BALOK'
              ? {
                  flangeWidthMm: Number(flangeWidth) || 0,
                  webThicknessMm: Number(webThick) || 0,
                  flangeThicknessMm: Number(flangeThick) || 0,
                }
              : {}),
            ...(surfaceFinish.trim() ? { surfaceFinish: sanitizeText(surfaceFinish, 120) } : {}),
            ...(mechanicalSpec.trim() ? { mechanicalSpec: sanitizeText(mechanicalSpec, 300) } : {}),
          },
          toleranceDetail: {
            lengthToleranceMm: Number(lengthTol) || 0,
            ...(category === 'BAJA LEBAR' ? { widthToleranceMm: Number(widthTol) || 0 } : {}),
            ...(category === 'BAJA BALOK' ? { flangeToleranceMm: Number(flangeTol) || 0 } : {}),
            ...(category !== 'BAJA BULAT'
              ? {
                  thicknessToleranceMinMm: Number(tolMin) || 0,
                  thicknessToleranceMaxMm: Number(tolMax) || 0,
                }
              : {
                  diameterToleranceMinMm: Number(tolMin) || 0,
                  diameterToleranceMaxMm: Number(tolMax) || 0,
                }),
            flatnessOrStraightnessMm: Number(flatnessTol) || 0,
            ...(category !== 'BAJA LEBAR' ? { ovalityOrSquarenessMm: Number(ovalityTol) || 0 } : {}),
            weightTolerancePct: Number(weightTol) || 0,
            ...(toleranceNotes.trim() ? { notes: sanitizeText(toleranceNotes, 300) } : {}),
          },
          standardLengthMm: Number(stdLength) || 0,
          standardWidthMm:
            category === 'BAJA LEBAR'
              ? Number(stdWidth) || 0
              : category === 'BAJA BALOK'
              ? Number(flangeWidth) || 0
              : 0,
          standardThicknessMm:
            category === 'BAJA LEBAR'
              ? Number(stdThick) || 0
              : category === 'BAJA BALOK'
              ? Number(flangeThick) || 0
              : 0,
          standardDiameterMm: category === 'BAJA BULAT' ? Number(stdDia) || 0 : 0,
          toleranceMinMm: Number(tolMin) || 0,
          toleranceMaxMm: Number(tolMax) || 0,
          standardWeightKg: Number(stdWeight) || 0,
          weightTolerancePct: Number(weightTol) || 0,
          isActive: true,
          createdBy: profile.uid,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setMessage(
        editingProductId
          ? tr(
              'Spesifikasi master produk baja berhasil diperbarui.',
              '钢材产品主数据规格已更新。'
            )
          : tr(
              'Spesifikasi master produk baja berhasil ditambahkan.',
              '钢材产品主数据规格已添加。'
            )
      );
      resetProductForm();
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr(
            'Gagal menyimpan spesifikasi master produk baja.',
            '保存钢材产品主数据规格失败。'
          )
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    if (productCategoryFilter !== 'ALL' && p.category !== productCategoryFilter) return false;
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    const cust = (p.customerDetail?.customerName || p.customerName || '').toLowerCase();
    const grade = (p.specificationDetail?.steelGrade || p.steelGrade || '').toLowerCase();
    const std = (p.specificationDetail?.standardReference || p.standardReference || '').toLowerCase();
    return (
      p.code.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      cust.includes(q) ||
      grade.includes(q) ||
      std.includes(q)
    );
  });

  const handleSaveAuthority = async () => {
    if (!profile || !permissions.canManageSettings) return;
    setSaving(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      await saveSystemSettings(
        {
          organizationId: 'PT_TTRI_QMGP',
          companyName: 'PT. TTRI',
          department: 'Quality Management Department',
          division: 'QM-GP',
          ...(settings?.brandTitle ? { brandTitle: settings.brandTitle } : {}),
          ...(settings?.logoUrl ? { logoUrl: settings.logoUrl } : {}),
          ...(settings?.dashboardBgUrl ? { dashboardBgUrl: settings.dashboardBgUrl } : {}),
          ...(settings?.madingBulletin ? { madingBulletin: settings.madingBulletin } : {}),
          ...(settings?.safetyVideo ? { safetyVideo: settings.safetyVideo } : {}),
          authorityMatrix: matrix,
          locations: settings?.locations || DEFAULT_LOCATIONS,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setMessage(
        tr('Matriks otoritas persetujuan berhasil diperbarui.', '审批权限矩阵已更新。')
      );
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr('Gagal memperbarui matriks otoritas.', '更新审批权限矩阵失败。')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `QMGP_PT_TTRI_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            {tr(
              'Pengaturan Sistem, Master Produk & Log Audit',
              '系统设置、产品主数据与审计日志'
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Konfigurasi master produk baja, matriks otoritas PT. TTRI, cadangan data, dan riwayat aktivitas',
              '配置钢材产品主数据、PT. TTRI 权限矩阵、数据备份及活动记录'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const url = window.location.origin;
              try {
                await navigator.clipboard.writeText(url);
                setMessage(
                  tr(`Tautan aplikasi berhasil disalin: ${url}`, `应用链接已复制：${url}`)
                );
              } catch {
                setMessage(
                  tr(`Bagikan tautan aplikasi ini: ${url}`, `请分享以下应用链接：${url}`)
                );
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#102A43] hover:bg-slate-50 cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#2563A6]" />
            <span>{tr('Salin Link Aplikasi', '复制应用链接')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#102A43] hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{tr('Cadangkan Data (JSON)', '备份数据 (JSON)')}</span>
          </button>
          {permissions.canManageSettings && (
            <button
              type="button"
              onClick={async () => {
                setMessage(null);
                setErrorMsg(null);
                try {
                  await onSeedDemo();
                  setMessage(
                    tr(
                      'Data demonstrasi [DEMO] berhasil dimuat.',
                      '演示数据 [DEMO] 已加载。'
                    )
                  );
                } catch (err: any) {
                  setErrorMsg(
                    err?.message ||
                      tr('Gagal memuat data demonstrasi.', '加载演示数据失败。')
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2563A6] text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>{tr('Muat Data [DEMO]', '加载演示数据')}</span>
            </button>
          )}
        </div>
      </div>

      {message && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
          {message}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {!settings && permissions.canManageSettings && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="font-semibold">
              {tr(
                'Konfigurasi awal sistem belum tersimpan di basis data.',
                '系统初始配置尚未保存至数据库。'
              )}
            </span>{' '}
            {tr(
              'Klik inisialisasi agar pengaturan matriks otoritas, lokasi pemeriksaan, dan publikasi Mading Digital langsung aktif untuk seluruh tim.',
              '点击初始化以立即启用权限矩阵、检验区域及电子看板设置，供全员使用。'
            )}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAuthority}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1a3a5c] disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>
              {saving
                ? tr('Menyimpan...', '保存中...')
                : tr('Inisialisasi Pengaturan Awal', '初始化系统设置')}
            </span>
          </button>
        </div>
      )}

      {canSyncEmployeeDirectory && (
        <div className="bg-sky-50/80 border border-sky-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 text-xs text-[#102A43]">
              <div className="font-display font-bold text-sm flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#2563A6]" />
                <span>
                  {tr(
                    'Data Karyawan & Sinkronisasi ID Karyawan',
                    '员工数据与工号同步'
                  )}
                </span>
              </div>
              <p className="text-slate-600 leading-relaxed max-w-2xl">
                {tr(
                  'Pastikan seluruh karyawan (Supervisor, Admin, PJ, WPJ, dan Anggota) memiliki Nomor ID Card dan unit grup yang benar di Struktur Organisasi. Klik sinkronisasi agar semua ID terdaftar, peran login sesuai jabatan, dan hak akses absensi per grup terhubung otomatis.',
                  '请确保所有员工（主管、管理员、负责人、副负责人及成员）在组织架构中已填写正确的工号与所属班组。点击同步即可注册全部员工工号、匹配对应登录角色并自动绑定各班组考勤权限。'
                )}
              </p>
              {empStats && (
                <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2 py-0.5 rounded bg-white border border-sky-200 text-[#102A43]">
                    {tr('Total Karyawan', '员工总数')}: {empStats.total}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                    {tr('ID Terdata', '已登记工号')}: {empStats.withId}
                  </span>
                  {empStats.total - empStats.withId > 0 && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900">
                      {tr('Belum ada ID', '未填工号')}: {empStats.total - empStats.withId}
                      {empStats.missingNames.length > 0
                        ? ` (${empStats.missingNames.join(', ')})`
                        : ''}
                    </span>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={syncingEmployees}
              onClick={async () => {
                if (!profile) return;
                setSyncingEmployees(true);
                setMessage(null);
                setErrorMsg(null);
                try {
                  const res = await syncEmployeeAuthDirectoryFromMembers({
                    uid: profile.uid,
                    name: profile.displayName,
                    role: profile.role,
                  });
                  await loadEmpStats();
                  setMessage(
                    tr(
                      `Sinkronisasi selesai: ${res.synced} ID Karyawan & unit grup berhasil disinkronkan${res.rolesUpdated > 0 ? `, ${res.rolesUpdated} peran akun login diperbarui` : ''}${res.skipped > 0 ? ` (${res.skipped} dilewati)` : ''}.`,
                      `同步完成：已同步 ${res.synced} 名员工工号与班组${res.rolesUpdated > 0 ? `，已更新 ${res.rolesUpdated} 个账号角色` : ''}${res.skipped > 0 ? `（跳过 ${res.skipped} 名）` : ''}。`
                    )
                  );
                } catch (err: any) {
                  setErrorMsg(
                    err?.message ||
                      tr(
                        'Gagal menyinkronkan data & ID Karyawan.',
                        '同步员工数据与工号失败。'
                      )
                  );
                } finally {
                  setSyncingEmployees(false);
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#193b5c] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingEmployees ? 'animate-spin' : ''}`} />
              <span>
                {syncingEmployees
                  ? tr('Menyinkronkan...', '同步中...')
                  : tr('Sinkronkan ID & Peran Akses', '同步工号与权限')}
              </span>
            </button>
          </div>

          {accessAuditRows.length > 0 && (
            <div className="bg-white border border-sky-200 rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-sky-100/70 border-b border-sky-200 flex items-center justify-between text-[11px] font-bold text-[#102A43]">
                <span>
                  {tr(
                    'Status ID Akses Absensi (Supervisor, Admin, PJ & WPJ per Grup)',
                    '考勤权限工号状态（主管、管理员、各班组负责人与副负责人）'
                  )}
                </span>
                <span className="font-mono text-slate-600">
                  {accessAuditRows.filter((r) => r.isSynced).length}/{accessAuditRows.length}{' '}
                  {tr('Sinkron', '已同步')}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 text-left">
                      <th className="px-3 py-1.5 font-semibold">{tr('Nama', '姓名')}</th>
                      <th className="px-3 py-1.5 font-semibold">{tr('ID Card', '工号')}</th>
                      <th className="px-3 py-1.5 font-semibold">{tr('Unit Grup', '所属班组')}</th>
                      <th className="px-3 py-1.5 font-semibold">{tr('Peran Akses', '访问角色')}</th>
                      <th className="px-3 py-1.5 font-semibold">{tr('Status', '状态')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {accessAuditRows.map((row) => (
                      <tr key={row.memberId} className="hover:bg-slate-50/70">
                        <td className="px-3 py-1.5 font-semibold text-[#102A43]">
                          {row.fullName}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-slate-700">
                          {row.idCardNumber || (
                            <span className="text-red-600 font-sans font-semibold">
                              {tr('Belum diisi', '未填写')}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-slate-700">{row.groupUnit || '-'}</td>
                        <td className="px-3 py-1.5 text-slate-700">
                          <span className="font-semibold">{row.expectedRole}</span>
                          {row.userRole && row.userRole !== row.expectedRole && row.userRole !== 'Administrator' && (
                            <span className="ml-1.5 text-[10px] text-amber-700 font-medium">
                              ({tr('akun:', '当前:')} {row.userRole})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {!row.idCardNumber ? (
                            <span className="px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 font-semibold">
                              {tr('ID Kosong', '缺工号')}
                            </span>
                          ) : row.isSynced ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                              {tr('Aktif & Sinkron', '已同步')}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900 font-semibold">
                              {tr('Perlu Sinkronisasi', '待同步')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('products')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'products' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-600'
          }`}
        >
          {tr('Master Produk Baja', '钢材产品主数据')}
        </button>
        <button
          type="button"
          onClick={() => setTab('authority')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'authority' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-600'
          }`}
        >
          {tr('Matriks Otoritas', '审批权限矩阵')}
        </button>
        {permissions.canViewActivityLogs && (
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              tab === 'logs' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-600'
            }`}
          >
            {tr('Log Aktivitas & Persetujuan', '活动与审批日志')}
          </button>
        )}
      </div>

      {/* Tab 1: Product Master */}
      {tab === 'products' && (
        <div className="space-y-6">
          {(permissions.canManageSettings || permissions.canEvaluateInspection) && (
            <form onSubmit={handleSaveProduct} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-base text-[#102A43]">
                    {editingProductId
                      ? tr('Perbarui Spesifikasi Master Produk Baja', '更新钢材产品主数据规格')
                      : tr('Tambah Spesifikasi Master Produk Baja', '新增钢材产品主数据规格')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr(
                      `Lengkapi data Pelanggan, Spesifikasi teknis, dan Toleransi khusus untuk kategori ${category}`,
                      `完善 ${productCategoryLabel(category)} 类别的客户信息、技术规格与公差标准`
                    )}
                  </p>
                </div>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    {tr('Batal Edit', '取消编辑')}
                  </button>
                )}
              </div>

              {/* Category Tabs */}
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-2">
                  {tr('Kategori Produk Baja', '钢材产品类别')}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PRODUCT_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => applyCategoryDefaults(c)}
                      className={`px-4 py-2.5 rounded-lg border text-sm font-semibold transition-colors min-h-[44px] cursor-pointer ${
                        category === c
                          ? 'bg-[#2563A6] border-[#2563A6] text-white'
                          : 'bg-slate-50 border-slate-200 text-[#102A43] hover:bg-slate-100'
                      }`}
                    >
                      {productCategoryLabel(c)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Identitas Produk */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <ProductField label={tr('Kode Produk *', '产品编码 *')}>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    minLength={2}
                    placeholder={
                      category === 'BAJA LEBAR'
                        ? 'BL-SS400-12'
                        : category === 'BAJA BALOK'
                        ? 'BB-HB250'
                        : 'BU-S45C-32'
                    }
                    className="input-field font-mono"
                    required
                  />
                </ProductField>
                <div className="sm:col-span-2">
                  <ProductField label={tr('Nama Produk Lengkap *', '产品全称 *')}>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      minLength={2}
                      placeholder={
                        category === 'BAJA LEBAR'
                          ? tr(
                              'Contoh: Pelat Baja Lebar Hot Rolled SS400 12mm',
                              '示例：热轧宽幅钢板 SS400 12mm'
                            )
                          : category === 'BAJA BALOK'
                          ? tr(
                              'Contoh: Baja Balok H-Beam 250x250x9x14',
                              '示例：H型钢 250x250x9x14'
                            )
                          : tr(
                              'Contoh: Baja Bulat Round Bar S45C Ø32mm',
                              '示例：圆钢 S45C Ø32mm'
                            )
                      }
                      className="input-field"
                      required
                    />
                  </ProductField>
                </div>
                <ProductField label={tr('Revisi Spesifikasi', '规格版本')}>
                  <input
                    type="text"
                    value={specRevision}
                    onChange={(e) => setSpecRevision(e.target.value)}
                    placeholder="Rev.01"
                    className="input-field font-mono"
                    required
                  />
                </ProductField>
              </div>

              {/* 1. PELANGGAN */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h4 className="font-display font-bold text-sm text-[#102A43]">
                  {tr(`1. Pelanggan (${category})`, `1. 客户信息（${productCategoryLabel(category)}）`)}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <ProductField label={tr('Nama Pelanggan / Buyer *', '客户 / 买方名称 *')}>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={tr('PT / Buyer / Proyek', '公司 / 买方 / 项目')}
                      className="input-field"
                      required
                    />
                  </ProductField>
                  <ProductField label={tr('Kode Pelanggan', '客户编码')}>
                    <input
                      type="text"
                      value={customerCode}
                      onChange={(e) => setCustomerCode(e.target.value)}
                      placeholder="CUST-001"
                      className="input-field font-mono"
                    />
                  </ProductField>
                  <ProductField label={tr('Segmen / Tujuan Pasar', '市场分区')}>
                    <select
                      value={marketSegment}
                      onChange={(e) =>
                        setMarketSegment(e.target.value as 'Domestik' | 'Export' | 'OEM / Proyek')
                      }
                      className="input-field"
                    >
                      <option value="Domestik">{marketSegmentLabel('Domestik')}</option>
                      <option value="Export">{marketSegmentLabel('Export')}</option>
                      <option value="OEM / Proyek">{marketSegmentLabel('OEM / Proyek')}</option>
                    </select>
                  </ProductField>
                  <ProductField label={tr('Persyaratan Khusus Pelanggan', '客户特殊要求')}>
                    <input
                      type="text"
                      value={customerRequirement}
                      onChange={(e) => setCustomerRequirement(e.target.value)}
                      placeholder={tr(
                        'Marking, bundling, sertifikat mill...',
                        '喷码、打捆、材质证明书等...'
                      )}
                      className="input-field"
                    />
                  </ProductField>
                </div>
              </div>

              {/* 2. SPESIFIKASI */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h4 className="font-display font-bold text-sm text-[#102A43]">
                  {tr(
                    `2. Spesifikasi Teknis (${category})`,
                    `2. 技术规格（${productCategoryLabel(category)}）`
                  )}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <ProductField label={tr('Grade / Mutu Baja *', '钢种牌号 *')}>
                    <input
                      type="text"
                      value={steelGrade}
                      onChange={(e) => setSteelGrade(e.target.value)}
                      placeholder="SS400 / SM490 / S45C"
                      className="input-field font-mono"
                      required
                    />
                  </ProductField>
                  <ProductField label={tr('Standar Acuan', '执行标准')}>
                    <input
                      type="text"
                      value={standardReference}
                      onChange={(e) => setStandardReference(e.target.value)}
                      placeholder="JIS / ASTM / SNI"
                      className="input-field"
                    />
                  </ProductField>
                  <ProductField label={tr('Panjang Standar (mm)', '标准长度 (mm)')}>
                    <input
                      type="number"
                      step="any"
                      value={stdLength}
                      onChange={(e) => setStdLength(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>
                  <ProductField label={tr('Berat Standar (kg)', '标准重量 (kg)')}>
                    <input
                      type="number"
                      step="any"
                      value={stdWeight}
                      onChange={(e) => setStdWeight(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>

                  {category === 'BAJA LEBAR' && (
                    <>
                      <ProductField label={tr('Lebar Standar (mm)', '标准宽度 (mm)')}>
                        <input
                          type="number"
                          step="any"
                          value={stdWidth}
                          onChange={(e) => setStdWidth(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label={tr('Ketebalan Standar (mm)', '标准厚度 (mm)')}>
                        <input
                          type="number"
                          step="any"
                          value={stdThick}
                          onChange={(e) => setStdThick(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                    </>
                  )}

                  {category === 'BAJA BALOK' && (
                    <>
                      <ProductField label={tr('Ukuran Profil (H-Beam / WF / IWF)', '型钢规格 (H-Beam / WF / IWF)')}>
                        <input
                          type="text"
                          value={profileSize}
                          onChange={(e) => setProfileSize(e.target.value)}
                          placeholder="H-Beam 250x250x9x14"
                          className="input-field font-mono"
                        />
                      </ProductField>
                      <ProductField label={tr('Lebar Flens (mm)', '翼缘宽度 (mm)')}>
                        <input
                          type="number"
                          step="any"
                          value={flangeWidth}
                          onChange={(e) => setFlangeWidth(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label={tr('Tebal Web (mm)', '腹板厚度 (mm)')}>
                        <input
                          type="number"
                          step="any"
                          value={webThick}
                          onChange={(e) => setWebThick(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label={tr('Tebal Flens (mm)', '翼缘厚度 (mm)')}>
                        <input
                          type="number"
                          step="any"
                          value={flangeThick}
                          onChange={(e) => setFlangeThick(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                    </>
                  )}

                  {category === 'BAJA BULAT' && (
                    <>
                      <ProductField label={tr('Diameter Standar (mm)', '标准直径 (mm)')}>
                        <input
                          type="number"
                          step="any"
                          value={stdDia}
                          onChange={(e) => setStdDia(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label={tr('Tipe Penampang / Ujung', '截面 / 端部类型')}>
                        <input
                          type="text"
                          value={profileSize}
                          onChange={(e) => setProfileSize(e.target.value)}
                          placeholder="Round Bar / Chamfered"
                          className="input-field"
                        />
                      </ProductField>
                    </>
                  )}

                  <ProductField label={tr('Kondisi Permukaan / Finishing', '表面状态 / 处理工艺')}>
                    <input
                      type="text"
                      value={surfaceFinish}
                      onChange={(e) => setSurfaceFinish(e.target.value)}
                      placeholder="Hot Rolled / Pickled"
                      className="input-field"
                    />
                  </ProductField>
                  <div className={category === 'BAJA BALOK' ? 'sm:col-span-2 lg:col-span-3' : 'sm:col-span-2'}>
                    <ProductField label={tr('Spesifikasi Mekanis & Catatan Teknis', '力学性能与技术备注')}>
                      <input
                        type="text"
                        value={mechanicalSpec}
                        onChange={(e) => setMechanicalSpec(e.target.value)}
                        placeholder={tr(
                          'Tensile 400-510 MPa, Yield >= 245 MPa, Elongation >= 17%',
                          '抗拉 400-510 MPa，屈服 >= 245 MPa，延伸率 >= 17%'
                        )}
                        className="input-field"
                      />
                    </ProductField>
                  </div>
                </div>
              </div>

              {/* 3. TOLERANSI */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h4 className="font-display font-bold text-sm text-[#102A43]">
                  {tr(
                    `3. Toleransi (${category})`,
                    `3. 公差标准（${productCategoryLabel(category)}）`
                  )}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <ProductField
                    label={
                      category === 'BAJA BULAT'
                        ? tr('Toleransi Diameter Min (mm)', '最小直径公差 (mm)')
                        : category === 'BAJA BALOK'
                        ? tr('Toleransi Tebal Flens Min (mm)', '最小翼缘厚度公差 (mm)')
                        : tr('Toleransi Ketebalan Min (mm)', '最小厚度公差 (mm)')
                    }
                  >
                    <input
                      type="number"
                      step="any"
                      value={tolMin}
                      onChange={(e) => setTolMin(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>
                  <ProductField
                    label={
                      category === 'BAJA BULAT'
                        ? tr('Toleransi Diameter Maks (mm)', '最大直径公差 (mm)')
                        : category === 'BAJA BALOK'
                        ? tr('Toleransi Tebal Flens Maks (mm)', '最大翼缘厚度公差 (mm)')
                        : tr('Toleransi Ketebalan Maks (mm)', '最大厚度公差 (mm)')
                    }
                  >
                    <input
                      type="number"
                      step="any"
                      value={tolMax}
                      onChange={(e) => setTolMax(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>
                  <ProductField label={tr('Toleransi Panjang (± mm)', '长度公差 (± mm)')}>
                    <input
                      type="number"
                      step="any"
                      value={lengthTol}
                      onChange={(e) => setLengthTol(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>

                  {category === 'BAJA LEBAR' && (
                    <ProductField label={tr('Toleransi Lebar (± mm)', '宽度公差 (± mm)')}>
                      <input
                        type="number"
                        step="any"
                        value={widthTol}
                        onChange={(e) => setWidthTol(e.target.value)}
                        className="input-field font-mono tabular-nums"
                      />
                    </ProductField>
                  )}

                  {category === 'BAJA BALOK' && (
                    <ProductField label={tr('Toleransi Lebar Flens (± mm)', '翼缘宽度公差 (± mm)')}>
                      <input
                        type="number"
                        step="any"
                        value={flangeTol}
                        onChange={(e) => setFlangeTol(e.target.value)}
                        className="input-field font-mono tabular-nums"
                      />
                    </ProductField>
                  )}

                  <ProductField
                    label={
                      category === 'BAJA LEBAR'
                        ? tr('Toleransi Kerataan / Flatness (mm/m)', '平整度公差 (mm/m)')
                        : tr('Toleransi Kelurusan / Camber (mm/m)', '弯曲度/直线度公差 (mm/m)')
                    }
                  >
                    <input
                      type="number"
                      step="any"
                      value={flatnessTol}
                      onChange={(e) => setFlatnessTol(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>

                  {category !== 'BAJA LEBAR' && (
                    <ProductField
                      label={
                        category === 'BAJA BULAT'
                          ? tr('Toleransi Ovalitas (mm)', '不圆度/椭圆度公差 (mm)')
                          : tr('Toleransi Kesikuan / Squareness (mm)', '垂直度公差 (mm)')
                      }
                    >
                      <input
                        type="number"
                        step="any"
                        value={ovalityTol}
                        onChange={(e) => setOvalityTol(e.target.value)}
                        className="input-field font-mono tabular-nums"
                      />
                    </ProductField>
                  )}

                  <ProductField label={tr('Toleransi Berat (%)', '重量公差 (%)')}>
                    <input
                      type="number"
                      step="any"
                      value={weightTol}
                      onChange={(e) => setWeightTol(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>

                  <div className={category === 'BAJA LEBAR' ? 'sm:col-span-2' : ''}>
                    <ProductField label={tr('Catatan Toleransi', '公差备注')}>
                      <input
                        type="text"
                        value={toleranceNotes}
                        onChange={(e) => setToleranceNotes(e.target.value)}
                        placeholder={tr(
                          'Kelas toleransi khusus pelanggan / standar...',
                          '客户或标准特殊公差等级说明...'
                        )}
                        className="input-field"
                      />
                    </ProductField>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-xs font-semibold min-h-[42px] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {saving
                      ? tr('Menyimpan...', '保存中...')
                      : editingProductId
                      ? tr('Simpan Perubahan Produk', '保存产品修改')
                      : tr('Simpan Master Produk', '保存产品主数据')}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Filter & Table */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder={tr(
                'Cari kode produk, nama, pelanggan, grade, atau standar...',
                '搜索产品编码、名称、客户、牌号或标准...'
              )}
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[40px]"
            />
            <select
              value={productCategoryFilter}
              onChange={(e) => setProductCategoryFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[40px]"
            >
              <option value="ALL">{tr('Semua Kategori', '全部类别')}</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {productCategoryLabel(c)}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{tr('Kode & Kategori', '编码与类别')}</th>
                    <th className="py-3 px-4">{tr('1. Pelanggan', '1. 客户')}</th>
                    <th className="py-3 px-4">{tr('2. Spesifikasi', '2. 技术规格')}</th>
                    <th className="py-3 px-4">{tr('3. Toleransi', '3. 公差')}</th>
                    <th className="py-3 px-4 text-right">{tr('Aksi', '操作')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        {tr(
                          'Belum ada master produk baja yang sesuai.',
                          '暂无匹配的钢材产品主数据。'
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const custName = p.customerDetail?.customerName || p.customerName || '-';
                      const seg = p.customerDetail?.marketSegment;
                      const grade = p.specificationDetail?.steelGrade || p.steelGrade || '-';
                      const stdRef = p.specificationDetail?.standardReference || p.standardReference || '';
                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs font-semibold text-[#102A43]">{p.code}</div>
                            <div className="text-[11px] font-medium text-[#2563A6]">
                              {productCategoryLabel(p.category)}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">{p.specRevision}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-semibold text-[#102A43]">{custName}</div>
                            {seg && (
                              <div className="text-slate-500">{marketSegmentLabel(seg)}</div>
                            )}
                            {p.customerDetail?.customerCode && (
                              <div className="font-mono text-[11px] text-slate-400">
                                {p.customerDetail.customerCode}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-medium text-[#102A43]">{p.name}</div>
                            <div className="text-slate-600 font-mono">
                              {tr('Grade', '牌号')}: {grade}
                              {stdRef ? ` · ${stdRef}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {p.category === 'BAJA LEBAR' &&
                                `${tr('P', '长')}:${p.standardLengthMm ?? '-'} × ${tr('L', '宽')}:${p.standardWidthMm ?? '-'} × ${tr('T', '厚')}:${p.standardThicknessMm ?? '-'} mm`}
                              {p.category === 'BAJA BALOK' &&
                                `${p.specificationDetail?.profileSize || tr('Profil', '型材')} · ${tr('P', '长')}:${p.standardLengthMm ?? '-'} mm · ${tr('Flens', '翼缘')}:${p.specificationDetail?.flangeWidthMm ?? p.standardWidthMm ?? '-'} mm`}
                              {p.category === 'BAJA BULAT' &&
                                `Ø:${p.standardDiameterMm ?? '-'} mm × ${tr('P', '长')}:${p.standardLengthMm ?? '-'} mm`}
                              {` · ${p.standardWeightKg ?? '-'} kg`}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">
                            <div className="text-[#102A43] font-semibold">
                              {p.category === 'BAJA BULAT' ? 'Ø ' : tr('Tebal ', '厚度 ')}
                              {p.toleranceMinMm ?? '-'} – {p.toleranceMaxMm ?? '-'} mm
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {tr('Panjang', '长度')}: ±{p.toleranceDetail?.lengthToleranceMm ?? 0} mm ·{' '}
                              {tr('Berat', '重量')}: ±
                              {p.toleranceDetail?.weightTolerancePct ?? p.weightTolerancePct ?? 0}%
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedProductDetail(p)}
                                className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#102A43] hover:bg-slate-100 cursor-pointer"
                              >
                                {tr('Detail', '详情')}
                              </button>
                              {(permissions.canManageSettings || permissions.canEvaluateInspection) && (
                                <button
                                  type="button"
                                  onClick={() => handleEditProduct(p)}
                                  className="px-2.5 py-1.5 rounded-md border border-[#2563A6]/30 text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
                                >
                                  {tr('Edit', '编辑')}
                                </button>
                              )}
                              {permissions.canDeleteRecords && p.id && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetProduct(p)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{tr('Hapus', '删除')}</span>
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

          {/* Product Detail Modal */}
          {selectedProductDetail && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
              <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#2563A6]">
                      {selectedProductDetail.code} ·{' '}
                      {productCategoryLabel(selectedProductDetail.category)} ·{' '}
                      {selectedProductDetail.specRevision}
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#102A43] mt-0.5">
                      {selectedProductDetail.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProductDetail(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    {tr('Tutup', '关闭')}
                  </button>
                </div>

                <div className="space-y-4 text-xs">
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-[#102A43]">
                      {tr('1. Pelanggan', '1. 客户信息')}
                    </div>
                    <div>
                      {tr('Nama Pelanggan', '客户名称')}:{' '}
                      <strong>
                        {selectedProductDetail.customerDetail?.customerName ||
                          selectedProductDetail.customerName ||
                          '-'}
                      </strong>
                    </div>
                    <div>
                      {tr('Kode Pelanggan', '客户编码')}:{' '}
                      <span className="font-mono">
                        {selectedProductDetail.customerDetail?.customerCode || '-'}
                      </span>
                    </div>
                    <div>
                      {tr('Segmen Pasar', '市场分区')}:{' '}
                      {selectedProductDetail.customerDetail?.marketSegment
                        ? marketSegmentLabel(selectedProductDetail.customerDetail.marketSegment)
                        : '-'}
                    </div>
                    <div>
                      {tr('Persyaratan Khusus', '客户特殊要求')}:{' '}
                      {selectedProductDetail.customerDetail?.customerRequirement || '-'}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-[#102A43]">
                      {tr(
                        `2. Spesifikasi (${selectedProductDetail.category})`,
                        `2. 技术规格（${productCategoryLabel(selectedProductDetail.category)}）`
                      )}
                    </div>
                    <div>
                      {tr('Grade / Mutu Baja', '钢种牌号')}:{' '}
                      <strong className="font-mono">
                        {selectedProductDetail.specificationDetail?.steelGrade ||
                          selectedProductDetail.steelGrade ||
                          '-'}
                      </strong>
                    </div>
                    <div>
                      {tr('Standar Acuan', '执行标准')}:{' '}
                      {selectedProductDetail.specificationDetail?.standardReference ||
                        selectedProductDetail.standardReference ||
                        '-'}
                    </div>
                    <div>
                      {tr('Panjang Standar', '标准长度')}:{' '}
                      <span className="font-mono">
                        {selectedProductDetail.standardLengthMm ?? '-'} mm
                      </span>
                    </div>
                    {selectedProductDetail.category === 'BAJA LEBAR' && (
                      <>
                        <div>
                          {tr('Lebar Standar', '标准宽度')}:{' '}
                          <span className="font-mono">
                            {selectedProductDetail.standardWidthMm ?? '-'} mm
                          </span>
                        </div>
                        <div>
                          {tr('Ketebalan Standar', '标准厚度')}:{' '}
                          <span className="font-mono">
                            {selectedProductDetail.standardThicknessMm ?? '-'} mm
                          </span>
                        </div>
                      </>
                    )}
                    {selectedProductDetail.category === 'BAJA BALOK' && (
                      <>
                        <div>
                          {tr('Ukuran Profil', '型钢规格')}:{' '}
                          <span className="font-mono">
                            {selectedProductDetail.specificationDetail?.profileSize || '-'}
                          </span>
                        </div>
                        <div>
                          {tr('Lebar Flens', '翼缘宽度')}:{' '}
                          <span className="font-mono">
                            {selectedProductDetail.specificationDetail?.flangeWidthMm ??
                              selectedProductDetail.standardWidthMm ??
                              '-'}{' '}
                            mm
                          </span>
                        </div>
                        <div>
                          {tr('Tebal Web / Flens', '腹板 / 翼缘厚度')}:{' '}
                          <span className="font-mono">
                            {selectedProductDetail.specificationDetail?.webThicknessMm ?? '-'} /{' '}
                            {selectedProductDetail.specificationDetail?.flangeThicknessMm ??
                              selectedProductDetail.standardThicknessMm ??
                              '-'}{' '}
                            mm
                          </span>
                        </div>
                      </>
                    )}
                    {selectedProductDetail.category === 'BAJA BULAT' && (
                      <>
                        <div>
                          {tr('Diameter Standar', '标准直径')}:{' '}
                          <span className="font-mono">
                            {selectedProductDetail.standardDiameterMm ?? '-'} mm
                          </span>
                        </div>
                        <div>
                          {tr('Penampang / Ujung', '截面 / 端部')}:{' '}
                          {selectedProductDetail.specificationDetail?.profileSize || '-'}
                        </div>
                      </>
                    )}
                    <div>
                      {tr('Berat Standar', '标准重量')}:{' '}
                      <span className="font-mono">
                        {selectedProductDetail.standardWeightKg ?? '-'} kg
                      </span>
                    </div>
                    <div>
                      {tr('Finishing Permukaan', '表面处理')}:{' '}
                      {selectedProductDetail.specificationDetail?.surfaceFinish || '-'}
                    </div>
                    <div>
                      {tr('Spesifikasi Mekanis', '力学性能')}:{' '}
                      {selectedProductDetail.specificationDetail?.mechanicalSpec || '-'}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-[#102A43]">
                      {tr(
                        `3. Toleransi (${selectedProductDetail.category})`,
                        `3. 公差标准（${productCategoryLabel(selectedProductDetail.category)}）`
                      )}
                    </div>
                    <div>
                      {selectedProductDetail.category === 'BAJA BULAT'
                        ? tr('Toleransi Diameter', '直径公差')
                        : selectedProductDetail.category === 'BAJA BALOK'
                        ? tr('Toleransi Tebal Flens', '翼缘厚度公差')
                        : tr('Toleransi Ketebalan', '厚度公差')}
                      :{' '}
                      <strong className="font-mono">
                        {selectedProductDetail.toleranceMinMm ?? '-'} –{' '}
                        {selectedProductDetail.toleranceMaxMm ?? '-'} mm
                      </strong>
                    </div>
                    <div>
                      {tr('Toleransi Panjang', '长度公差')}:{' '}
                      <span className="font-mono">
                        ±{selectedProductDetail.toleranceDetail?.lengthToleranceMm ?? '-'} mm
                      </span>
                    </div>
                    {selectedProductDetail.category === 'BAJA LEBAR' && (
                      <div>
                        {tr('Toleransi Lebar', '宽度公差')}:{' '}
                        <span className="font-mono">
                          ±{selectedProductDetail.toleranceDetail?.widthToleranceMm ?? '-'} mm
                        </span>
                      </div>
                    )}
                    {selectedProductDetail.category === 'BAJA BALOK' && (
                      <div>
                        {tr('Toleransi Lebar Flens', '翼缘宽度公差')}:{' '}
                        <span className="font-mono">
                          ±{selectedProductDetail.toleranceDetail?.flangeToleranceMm ?? '-'} mm
                        </span>
                      </div>
                    )}
                    <div>
                      {selectedProductDetail.category === 'BAJA LEBAR'
                        ? tr('Kerataan / Flatness', '平整度')
                        : tr('Kelurusan / Camber', '弯曲度 / 直线度')}
                      :{' '}
                      <span className="font-mono">
                        {selectedProductDetail.toleranceDetail?.flatnessOrStraightnessMm ?? '-'}{' '}
                        mm/m
                      </span>
                    </div>
                    {selectedProductDetail.category !== 'BAJA LEBAR' && (
                      <div>
                        {selectedProductDetail.category === 'BAJA BULAT'
                          ? tr('Ovalitas', '不圆度')
                          : tr('Kesikuan / Squareness', '垂直度')}
                        :{' '}
                        <span className="font-mono">
                          {selectedProductDetail.toleranceDetail?.ovalityOrSquarenessMm ?? '-'} mm
                        </span>
                      </div>
                    )}
                    <div>
                      {tr('Toleransi Berat', '重量公差')}:{' '}
                      <span className="font-mono">
                        ±
                        {selectedProductDetail.toleranceDetail?.weightTolerancePct ??
                          selectedProductDetail.weightTolerancePct ??
                          0}
                        %
                      </span>
                    </div>
                    {selectedProductDetail.toleranceDetail?.notes && (
                      <div>
                        {tr('Catatan Toleransi', '公差备注')}:{' '}
                        {selectedProductDetail.toleranceDetail.notes}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <ConfirmDeleteModal
            open={Boolean(deleteTargetProduct)}
            title={tr('Hapus Master Produk Baja', '删除钢材产品主数据')}
            itemLabel={
              deleteTargetProduct ? `${deleteTargetProduct.code} · ${deleteTargetProduct.name}` : ''
            }
            deleting={deletingProduct}
            onCancel={() => setDeleteTargetProduct(null)}
            onConfirm={handleConfirmDeleteProduct}
          />
        </div>
      )}

      {/* Tab 2: Authority Matrix */}
      {tab === 'authority' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {tr(
                'Matriks Otoritas Persetujuan Resmi PT. TTRI (QM-GP)',
                'PT. TTRI 官方审批权限矩阵 (QM-GP)'
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Menentukan kebijakan referensi peran yang berwenang mengesahkan evaluasi produk, menutup laporan pelanggaran, dan menerbitkan dokumen terkendali. Penegakan izin keamanan server mengunci pengesahan hanya untuk Administrator dan Supervisor.',
                '用于配置负责产品评估批准、违规结案和受控文件发布的参考角色。服务器安全规则仅允许系统管理员与主管执行审批。'
              )}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[
              {
                key: 'bajaLebarApproverRoles' as const,
                label: tr('Pengesahan Inspeksi BAJA LEBAR', '宽幅钢检验审批'),
              },
              {
                key: 'bajaBalokApproverRoles' as const,
                label: tr('Pengesahan Inspeksi BAJA BALOK', '型钢检验审批'),
              },
              {
                key: 'bajaBulatApproverRoles' as const,
                label: tr('Pengesahan Inspeksi BAJA BULAT', '圆钢检验审批'),
              },
              {
                key: 'ncrCloserRoles' as const,
                label: tr('Verifikasi & Penutupan NCR', 'NCR 核查与结案'),
              },
              {
                key: 'capaApproverRoles' as const,
                label: tr('Persetujuan Efektivitas CAPA', 'CAPA 有效性审批'),
              },
              {
                key: 'documentPublisherRoles' as const,
                label: tr('Penerbitan Dokumen Terkendali', '受控文件发布'),
              },
            ].map((row) => (
              <div key={row.key} className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                <div className="font-semibold text-[#102A43]">{row.label}</div>
                <div className="flex flex-wrap gap-2">
                  {(['Administrator', 'Supervisor'] as UserRole[]).map((r) => {
                    const checked = matrix[row.key].includes(r);
                    return (
                      <label key={r} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!permissions.canManageSettings}
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? matrix[row.key].filter((x) => x !== r)
                              : [...matrix[row.key], r];
                            setMatrix({ ...matrix, [row.key]: next });
                          }}
                        />
                        <span>{userRoleLabel(r)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          {permissions.canManageSettings && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveAuthority}
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {saving
                  ? tr('Menyimpan...', '保存中...')
                  : tr('Simpan Matriks Otoritas', '保存权限矩阵')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Activity & Approval Logs */}
      {tab === 'logs' && permissions.canViewActivityLogs && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[#102A43]">
              <Clock className="w-4 h-4 text-[#2563A6]" />
              <span>{tr('Log Aktivitas Pengguna (Audit Trail)', '用户活动日志（审计追踪）')}</span>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
              {logs.length === 0 ? (
                <p className="py-6 text-slate-400">
                  {tr('Belum ada aktivitas tercatat.', '暂无活动记录。')}
                </p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="py-2.5">
                    <div className="font-semibold text-[#102A43]">
                      <AutoText text={l.action} />
                    </div>
                    <div className="text-slate-500">
                      {l.userName} ({userRoleLabel(l.userRole)}) · {l.module}
                    </div>
                    {l.details && (
                      <div className="text-slate-600 mt-0.5">
                        <AutoText text={l.details} />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[#102A43]">
              <Shield className="w-4 h-4 text-emerald-600" />
              <span>{tr('Riwayat Persetujuan (Approval Records)', '审批历史记录')}</span>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
              {approvals.length === 0 ? (
                <p className="py-6 text-slate-400">
                  {tr('Belum ada riwayat pengesahan.', '暂无审批记录。')}
                </p>
              ) : (
                approvals.map((a) => (
                  <div key={a.id} className="py-2.5">
                    <div className="font-semibold text-[#102A43]">
                      {a.entityNumber} · {a.action} ({a.newStatus})
                    </div>
                    <div className="text-slate-500">
                      {tr('Oleh', '操作人')}: {a.approverName} ({userRoleLabel(a.approverRole)})
                    </div>
                    {a.notes && <div className="text-slate-600 mt-0.5">{a.notes}</div>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProductField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>
      <div className="[&>.input-field]:w-full [&>.input-field]:px-3 [&>.input-field]:py-2 [&>.input-field]:text-sm [&>.input-field]:border [&>.input-field]:border-slate-300 [&>.input-field]:rounded-lg [&>.input-field]:bg-white [&>.input-field]:focus:outline-none [&>.input-field]:focus:border-[#2563A6] [&>.input-field]:min-h-[42px]">
        {children}
      </div>
    </label>
  );
}

