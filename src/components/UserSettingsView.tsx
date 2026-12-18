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
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteCollectionRecord,
  listActivityLogs,
  listApprovalRecords,
  listUsers,
  saveProduct,
  saveSystemSettings,
  updateUserRoleAndStatus,
} from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  DEFAULT_AUTHORITY_MATRIX,
  DEFAULT_LOCATIONS,
  PRODUCT_CATEGORIES,
  USER_ROLES,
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
  const { profile, permissions } = useAuth();
  const [users, setUsers] = useState<Array<UserProfile & { privateInfo?: UserPrivateInfo }>>([]);
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await listUsers(permissions.canManageUsers);
      setUsers(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [permissions.canManageUsers]);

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
      setFeedback(`Hak akses ${target.displayName} diperbarui menjadi ${newRole} (${newStatus}).`);
      await load();
    } catch (err: any) {
      setErrorMsg(err?.message || `Gagal memperbarui hak akses ${target.displayName}.`);
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            Manajemen Pengguna & Kontrol Akses (RBAC)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengaturan 6 peran resmi Divisi QM-GP yang diberlakukan di tingkat aplikasi dan aturan keamanan Cloud Firestore
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            const url = window.location.origin;
            try {
              await navigator.clipboard.writeText(url);
              setFeedback(`Tautan login karyawan berhasil disalin: ${url}`);
            } catch {
              setFeedback(`Bagikan tautan login perusahaan ini: ${url}`);
            }
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#102A43] hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <Share2 className="w-4 h-4 text-[#2563A6]" />
          <span>Salin Link Login Karyawan</span>
        </button>
      </div>

      {permissions.canManageUsers && (
        <div className="p-4 rounded-xl bg-sky-50/80 border border-sky-200 text-xs text-[#102A43] leading-relaxed">
          <span className="font-semibold">Alur Penggunaan Perusahaan:</span> Bagikan tautan di atas kepada karyawan Divisi QM-GP. Karyawan yang masuk pertama kali dengan akun Google terverifikasi otomatis terdaftar aktif sebagai <span className="font-semibold">Quality Inspector</span>, dan Administrator dapat mengubah perannya ke <span className="font-semibold">QM-GP Manager</span>, <span className="font-semibold">Quality Supervisor</span>, <span className="font-semibold">Quality Analyst</span>, atau <span className="font-semibold">Auditor</span> melalui tabel di bawah.
        </div>
      )}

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
          <span>Mode lihat daftar personel. Perubahan peran dan status akun hanya tersedia untuk Administrator.</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Nama Personel</th>
                {permissions.canManageUsers && <th className="py-3 px-4">Email Terverifikasi</th>}
                <th className="py-3 px-4">Peran (Role)</th>
                <th className="py-3 px-4">Status Akun</th>
                {permissions.canManageUsers && <th className="py-3 px-4 text-right">Simpan</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Memuat data pengguna...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Belum ada pengguna terdaftar.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <UserRow
                    key={u.uid}
                    user={u}
                    canManage={permissions.canManageUsers}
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
  canManage,
  saving,
  onSave,
}: {
  user: UserProfile & { privateInfo?: UserPrivateInfo };
  canManage: boolean;
  saving: boolean;
  onSave: (
    u: UserProfile & { privateInfo?: UserPrivateInfo },
    role: UserRole,
    status: 'Active' | 'Suspended'
  ) => Promise<void>;
}) {
  const [role, setRole] = useState<UserRole>(user.role);
  const [status, setStatus] = useState<'Active' | 'Suspended'>(user.status);

  useEffect(() => {
    setRole(user.role);
    setStatus(user.status);
  }, [user.role, user.status]);

  return (
    <tr className="hover:bg-slate-50">
      <td className="py-3 px-4">
        <div className="font-medium text-[#102A43]">{user.displayName}</div>
        <div className="text-[11px] font-mono text-slate-400">{user.uid}</div>
      </td>
      {canManage && (
        <td className="py-3 px-4 text-xs text-slate-600">
          {user.privateInfo?.email || '(Terkunci / Privat)'}
        </td>
      )}
      <td className="py-3 px-4">
        {canManage ? (
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs font-semibold text-[#2563A6]">{user.role}</span>
        )}
      </td>
      <td className="py-3 px-4">
        {canManage ? (
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'Active' | 'Suspended')}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
          </select>
        ) : (
          <span
            className={`text-xs font-semibold ${
              user.status === 'Active' ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {user.status}
          </span>
        )}
      </td>
      {canManage && (
        <td className="py-3 px-4 text-right">
          <button
            type="button"
            disabled={saving || (role === user.role && status === user.status)}
            onClick={() => onSave(user, role, status)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
          </button>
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
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [tab, setTab] = useState<'products' | 'authority' | 'logs'>('products');
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Product Master Form (1. Pelanggan, 2. Spesifikasi, 3. Toleransi)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('ALL');
  const [selectedProductDetail, setSelectedProductDetail] = useState<ProductMaster | null>(null);
  const [deleteTargetProduct, setDeleteTargetProduct] = useState<ProductMaster | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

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
      setMessage(`Master produk ${deleteTargetProduct.code} berhasil dihapus.`);
      setDeleteTargetProduct(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus master produk baja.');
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
          setErrorMsg(err?.message || 'Gagal memuat log aktivitas & riwayat persetujuan.');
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
          ? 'Spesifikasi master produk baja berhasil diperbarui.'
          : 'Spesifikasi master produk baja berhasil ditambahkan.'
      );
      resetProductForm();
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan spesifikasi master produk baja.');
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
          authorityMatrix: matrix,
          locations: settings?.locations || DEFAULT_LOCATIONS,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setMessage('Matriks otoritas persetujuan berhasil diperbarui.');
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memperbarui matriks otoritas.');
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
            Pengaturan Sistem, Master Produk & Log Audit
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Konfigurasi master produk baja, matriks otoritas PT. TTRI, cadangan data, dan riwayat aktivitas
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const url = window.location.origin;
              try {
                await navigator.clipboard.writeText(url);
                setMessage(`Tautan aplikasi berhasil disalin: ${url}`);
              } catch {
                setMessage(`Bagikan tautan aplikasi ini: ${url}`);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#102A43] hover:bg-slate-50 cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#2563A6]" />
            <span>Salin Link Aplikasi</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#102A43] hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Cadangkan Data (JSON)</span>
          </button>
          {permissions.canManageSettings && (
            <button
              type="button"
              onClick={async () => {
                setMessage(null);
                setErrorMsg(null);
                try {
                  await onSeedDemo();
                  setMessage('Data demonstrasi [DEMO] berhasil dimuat.');
                } catch (err: any) {
                  setErrorMsg(err?.message || 'Gagal memuat data demonstrasi.');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2563A6] text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>Muat Data [DEMO]</span>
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
            <span className="font-semibold">Konfigurasi awal sistem belum tersimpan di basis data.</span>{' '}
            Klik inisialisasi agar pengaturan matriks otoritas, lokasi pemeriksaan, dan publikasi Mading Digital langsung aktif untuk seluruh tim.
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAuthority}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1a3a5c] disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Inisialisasi Pengaturan Awal'}</span>
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('products')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'products' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-600'
          }`}
        >
          Master Produk Baja
        </button>
        <button
          type="button"
          onClick={() => setTab('authority')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'authority' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-600'
          }`}
        >
          Matriks Otoritas
        </button>
        {permissions.canViewActivityLogs && (
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              tab === 'logs' ? 'bg-white text-[#102A43] shadow-sm' : 'text-slate-600'
            }`}
          >
            Log Aktivitas & Persetujuan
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
                      ? 'Perbarui Spesifikasi Master Produk Baja'
                      : 'Tambah Spesifikasi Master Produk Baja'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Lengkapi data Pelanggan, Spesifikasi teknis, dan Toleransi khusus untuk kategori {category}
                  </p>
                </div>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              {/* Category Tabs */}
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-2">
                  Kategori Produk Baja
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
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Identitas Produk */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <ProductField label="Kode Produk *">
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
                  <ProductField label="Nama Produk Lengkap *">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      minLength={2}
                      placeholder={
                        category === 'BAJA LEBAR'
                          ? 'Contoh: Pelat Baja Lebar Hot Rolled SS400 12mm'
                          : category === 'BAJA BALOK'
                          ? 'Contoh: Baja Balok H-Beam 250x250x9x14'
                          : 'Contoh: Baja Bulat Round Bar S45C Ø32mm'
                      }
                      className="input-field"
                      required
                    />
                  </ProductField>
                </div>
                <ProductField label="Revisi Spesifikasi">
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
                  1. Pelanggan ({category})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <ProductField label="Nama Pelanggan / Buyer *">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="PT / Buyer / Proyek"
                      className="input-field"
                      required
                    />
                  </ProductField>
                  <ProductField label="Kode Pelanggan">
                    <input
                      type="text"
                      value={customerCode}
                      onChange={(e) => setCustomerCode(e.target.value)}
                      placeholder="CUST-001"
                      className="input-field font-mono"
                    />
                  </ProductField>
                  <ProductField label="Segmen / Tujuan Pasar">
                    <select
                      value={marketSegment}
                      onChange={(e) =>
                        setMarketSegment(e.target.value as 'Domestik' | 'Export' | 'OEM / Proyek')
                      }
                      className="input-field"
                    >
                      <option value="Domestik">Domestik</option>
                      <option value="Export">Export</option>
                      <option value="OEM / Proyek">OEM / Proyek</option>
                    </select>
                  </ProductField>
                  <ProductField label="Persyaratan Khusus Pelanggan">
                    <input
                      type="text"
                      value={customerRequirement}
                      onChange={(e) => setCustomerRequirement(e.target.value)}
                      placeholder="Marking, bundling, sertifikat mill..."
                      className="input-field"
                    />
                  </ProductField>
                </div>
              </div>

              {/* 2. SPESIFIKASI */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h4 className="font-display font-bold text-sm text-[#102A43]">
                  2. Spesifikasi Teknis ({category})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <ProductField label="Grade / Mutu Baja *">
                    <input
                      type="text"
                      value={steelGrade}
                      onChange={(e) => setSteelGrade(e.target.value)}
                      placeholder="SS400 / SM490 / S45C"
                      className="input-field font-mono"
                      required
                    />
                  </ProductField>
                  <ProductField label="Standar Acuan">
                    <input
                      type="text"
                      value={standardReference}
                      onChange={(e) => setStandardReference(e.target.value)}
                      placeholder="JIS / ASTM / SNI"
                      className="input-field"
                    />
                  </ProductField>
                  <ProductField label="Panjang Standar (mm)">
                    <input
                      type="number"
                      step="any"
                      value={stdLength}
                      onChange={(e) => setStdLength(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>
                  <ProductField label="Berat Standar (kg)">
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
                      <ProductField label="Lebar Standar (mm)">
                        <input
                          type="number"
                          step="any"
                          value={stdWidth}
                          onChange={(e) => setStdWidth(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label="Ketebalan Standar (mm)">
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
                      <ProductField label="Ukuran Profil (H-Beam / WF / IWF)">
                        <input
                          type="text"
                          value={profileSize}
                          onChange={(e) => setProfileSize(e.target.value)}
                          placeholder="H-Beam 250x250x9x14"
                          className="input-field font-mono"
                        />
                      </ProductField>
                      <ProductField label="Lebar Flens (mm)">
                        <input
                          type="number"
                          step="any"
                          value={flangeWidth}
                          onChange={(e) => setFlangeWidth(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label="Tebal Web (mm)">
                        <input
                          type="number"
                          step="any"
                          value={webThick}
                          onChange={(e) => setWebThick(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label="Tebal Flens (mm)">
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
                      <ProductField label="Diameter Standar (mm)">
                        <input
                          type="number"
                          step="any"
                          value={stdDia}
                          onChange={(e) => setStdDia(e.target.value)}
                          className="input-field font-mono tabular-nums"
                        />
                      </ProductField>
                      <ProductField label="Tipe Penampang / Ujung">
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

                  <ProductField label="Kondisi Permukaan / Finishing">
                    <input
                      type="text"
                      value={surfaceFinish}
                      onChange={(e) => setSurfaceFinish(e.target.value)}
                      placeholder="Hot Rolled / Pickled"
                      className="input-field"
                    />
                  </ProductField>
                  <div className={category === 'BAJA BALOK' ? 'sm:col-span-2 lg:col-span-3' : 'sm:col-span-2'}>
                    <ProductField label="Spesifikasi Mekanis & Catatan Teknis">
                      <input
                        type="text"
                        value={mechanicalSpec}
                        onChange={(e) => setMechanicalSpec(e.target.value)}
                        placeholder="Tensile 400-510 MPa, Yield >= 245 MPa, Elongation >= 17%"
                        className="input-field"
                      />
                    </ProductField>
                  </div>
                </div>
              </div>

              {/* 3. TOLERANSI */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h4 className="font-display font-bold text-sm text-[#102A43]">
                  3. Toleransi ({category})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <ProductField
                    label={
                      category === 'BAJA BULAT'
                        ? 'Toleransi Diameter Min (mm)'
                        : category === 'BAJA BALOK'
                        ? 'Toleransi Tebal Flens Min (mm)'
                        : 'Toleransi Ketebalan Min (mm)'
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
                        ? 'Toleransi Diameter Maks (mm)'
                        : category === 'BAJA BALOK'
                        ? 'Toleransi Tebal Flens Maks (mm)'
                        : 'Toleransi Ketebalan Maks (mm)'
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
                  <ProductField label="Toleransi Panjang (± mm)">
                    <input
                      type="number"
                      step="any"
                      value={lengthTol}
                      onChange={(e) => setLengthTol(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>

                  {category === 'BAJA LEBAR' && (
                    <ProductField label="Toleransi Lebar (± mm)">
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
                    <ProductField label="Toleransi Lebar Flens (± mm)">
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
                        ? 'Toleransi Kerataan / Flatness (mm/m)'
                        : 'Toleransi Kelurusan / Camber (mm/m)'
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
                          ? 'Toleransi Ovalitas (mm)'
                          : 'Toleransi Kesikuan / Squareness (mm)'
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

                  <ProductField label="Toleransi Berat (%)">
                    <input
                      type="number"
                      step="any"
                      value={weightTol}
                      onChange={(e) => setWeightTol(e.target.value)}
                      className="input-field font-mono tabular-nums"
                    />
                  </ProductField>

                  <div className={category === 'BAJA LEBAR' ? 'sm:col-span-2' : ''}>
                    <ProductField label="Catatan Toleransi">
                      <input
                        type="text"
                        value={toleranceNotes}
                        onChange={(e) => setToleranceNotes(e.target.value)}
                        placeholder="Kelas toleransi khusus pelanggan / standar..."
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
                      ? 'Menyimpan...'
                      : editingProductId
                      ? 'Simpan Perubahan Produk'
                      : 'Simpan Master Produk'}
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
              placeholder="Cari kode produk, nama, pelanggan, grade, atau standar..."
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[40px]"
            />
            <select
              value={productCategoryFilter}
              onChange={(e) => setProductCategoryFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[40px]"
            >
              <option value="ALL">Semua Kategori</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Kode &amp; Kategori</th>
                    <th className="py-3 px-4">1. Pelanggan</th>
                    <th className="py-3 px-4">2. Spesifikasi</th>
                    <th className="py-3 px-4">3. Toleransi</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        Belum ada master produk baja yang sesuai.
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
                            <div className="text-[11px] font-medium text-[#2563A6]">{p.category}</div>
                            <div className="text-[11px] font-mono text-slate-400">{p.specRevision}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-semibold text-[#102A43]">{custName}</div>
                            {seg && <div className="text-slate-500">{seg}</div>}
                            {p.customerDetail?.customerCode && (
                              <div className="font-mono text-[11px] text-slate-400">
                                {p.customerDetail.customerCode}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-medium text-[#102A43]">{p.name}</div>
                            <div className="text-slate-600 font-mono">
                              Grade: {grade}
                              {stdRef ? ` · ${stdRef}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {p.category === 'BAJA LEBAR' &&
                                `P:${p.standardLengthMm ?? '-'} × L:${p.standardWidthMm ?? '-'} × T:${p.standardThicknessMm ?? '-'} mm`}
                              {p.category === 'BAJA BALOK' &&
                                `${p.specificationDetail?.profileSize || 'Profil'} · P:${p.standardLengthMm ?? '-'} mm · Flens:${p.specificationDetail?.flangeWidthMm ?? p.standardWidthMm ?? '-'} mm`}
                              {p.category === 'BAJA BULAT' &&
                                `Ø:${p.standardDiameterMm ?? '-'} mm × P:${p.standardLengthMm ?? '-'} mm`}
                              {` · ${p.standardWeightKg ?? '-'} kg`}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">
                            <div className="text-[#102A43] font-semibold">
                              {p.category === 'BAJA BULAT' ? 'Ø ' : 'Tebal '}
                              {p.toleranceMinMm ?? '-'} – {p.toleranceMaxMm ?? '-'} mm
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Panjang: ±{p.toleranceDetail?.lengthToleranceMm ?? 0} mm · Berat: ±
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
                                Detail
                              </button>
                              {(permissions.canManageSettings || permissions.canEvaluateInspection) && (
                                <button
                                  type="button"
                                  onClick={() => handleEditProduct(p)}
                                  className="px-2.5 py-1.5 rounded-md border border-[#2563A6]/30 text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
                                >
                                  Edit
                                </button>
                              )}
                              {permissions.canDeleteRecords && p.id && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetProduct(p)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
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
                      {selectedProductDetail.code} · {selectedProductDetail.category} · {selectedProductDetail.specRevision}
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
                    Tutup
                  </button>
                </div>

                <div className="space-y-4 text-xs">
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-[#102A43]">1. Pelanggan</div>
                    <div>Nama Pelanggan: <strong>{selectedProductDetail.customerDetail?.customerName || selectedProductDetail.customerName || '-'}</strong></div>
                    <div>Kode Pelanggan: <span className="font-mono">{selectedProductDetail.customerDetail?.customerCode || '-'}</span></div>
                    <div>Segmen Pasar: {selectedProductDetail.customerDetail?.marketSegment || '-'}</div>
                    <div>Persyaratan Khusus: {selectedProductDetail.customerDetail?.customerRequirement || '-'}</div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-[#102A43]">2. Spesifikasi ({selectedProductDetail.category})</div>
                    <div>Grade / Mutu Baja: <strong className="font-mono">{selectedProductDetail.specificationDetail?.steelGrade || selectedProductDetail.steelGrade || '-'}</strong></div>
                    <div>Standar Acuan: {selectedProductDetail.specificationDetail?.standardReference || selectedProductDetail.standardReference || '-'}</div>
                    <div>Panjang Standar: <span className="font-mono">{selectedProductDetail.standardLengthMm ?? '-'} mm</span></div>
                    {selectedProductDetail.category === 'BAJA LEBAR' && (
                      <>
                        <div>Lebar Standar: <span className="font-mono">{selectedProductDetail.standardWidthMm ?? '-'} mm</span></div>
                        <div>Ketebalan Standar: <span className="font-mono">{selectedProductDetail.standardThicknessMm ?? '-'} mm</span></div>
                      </>
                    )}
                    {selectedProductDetail.category === 'BAJA BALOK' && (
                      <>
                        <div>Ukuran Profil: <span className="font-mono">{selectedProductDetail.specificationDetail?.profileSize || '-'}</span></div>
                        <div>Lebar Flens: <span className="font-mono">{selectedProductDetail.specificationDetail?.flangeWidthMm ?? selectedProductDetail.standardWidthMm ?? '-'} mm</span></div>
                        <div>Tebal Web / Flens: <span className="font-mono">{selectedProductDetail.specificationDetail?.webThicknessMm ?? '-'} / {selectedProductDetail.specificationDetail?.flangeThicknessMm ?? selectedProductDetail.standardThicknessMm ?? '-'} mm</span></div>
                      </>
                    )}
                    {selectedProductDetail.category === 'BAJA BULAT' && (
                      <>
                        <div>Diameter Standar: <span className="font-mono">{selectedProductDetail.standardDiameterMm ?? '-'} mm</span></div>
                        <div>Penampang / Ujung: {selectedProductDetail.specificationDetail?.profileSize || '-'}</div>
                      </>
                    )}
                    <div>Berat Standar: <span className="font-mono">{selectedProductDetail.standardWeightKg ?? '-'} kg</span></div>
                    <div>Finishing Permukaan: {selectedProductDetail.specificationDetail?.surfaceFinish || '-'}</div>
                    <div>Spesifikasi Mekanis: {selectedProductDetail.specificationDetail?.mechanicalSpec || '-'}</div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-[#102A43]">3. Toleransi ({selectedProductDetail.category})</div>
                    <div>
                      {selectedProductDetail.category === 'BAJA BULAT'
                        ? 'Toleransi Diameter'
                        : selectedProductDetail.category === 'BAJA BALOK'
                        ? 'Toleransi Tebal Flens'
                        : 'Toleransi Ketebalan'}:{' '}
                      <strong className="font-mono">
                        {selectedProductDetail.toleranceMinMm ?? '-'} – {selectedProductDetail.toleranceMaxMm ?? '-'} mm
                      </strong>
                    </div>
                    <div>Toleransi Panjang: <span className="font-mono">±{selectedProductDetail.toleranceDetail?.lengthToleranceMm ?? '-'} mm</span></div>
                    {selectedProductDetail.category === 'BAJA LEBAR' && (
                      <div>Toleransi Lebar: <span className="font-mono">±{selectedProductDetail.toleranceDetail?.widthToleranceMm ?? '-'} mm</span></div>
                    )}
                    {selectedProductDetail.category === 'BAJA BALOK' && (
                      <div>Toleransi Lebar Flens: <span className="font-mono">±{selectedProductDetail.toleranceDetail?.flangeToleranceMm ?? '-'} mm</span></div>
                    )}
                    <div>
                      {selectedProductDetail.category === 'BAJA LEBAR'
                        ? 'Kerataan / Flatness'
                        : 'Kelurusan / Camber'}:{' '}
                      <span className="font-mono">{selectedProductDetail.toleranceDetail?.flatnessOrStraightnessMm ?? '-'} mm/m</span>
                    </div>
                    {selectedProductDetail.category !== 'BAJA LEBAR' && (
                      <div>
                        {selectedProductDetail.category === 'BAJA BULAT'
                          ? 'Ovalitas'
                          : 'Kesikuan / Squareness'}:{' '}
                        <span className="font-mono">{selectedProductDetail.toleranceDetail?.ovalityOrSquarenessMm ?? '-'} mm</span>
                      </div>
                    )}
                    <div>Toleransi Berat: <span className="font-mono">±{selectedProductDetail.toleranceDetail?.weightTolerancePct ?? selectedProductDetail.weightTolerancePct ?? 0}%</span></div>
                    {selectedProductDetail.toleranceDetail?.notes && (
                      <div>Catatan Toleransi: {selectedProductDetail.toleranceDetail.notes}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <ConfirmDeleteModal
            open={Boolean(deleteTargetProduct)}
            title="Hapus Master Produk Baja"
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
              Matriks Otoritas Persetujuan Resmi PT. TTRI (QM-GP)
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Menentukan kebijakan referensi peran yang berwenang mengesahkan evaluasi produk, menutup laporan pelanggaran, dan menerbitkan dokumen terkendali. Penegakan izin keamanan server tetap mengunci pengesahan hanya untuk Administrator, QM-GP Manager, dan Quality Supervisor.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[
              { key: 'bajaLebarApproverRoles' as const, label: 'Pengesahan Inspeksi BAJA LEBAR' },
              { key: 'bajaBalokApproverRoles' as const, label: 'Pengesahan Inspeksi BAJA BALOK' },
              { key: 'bajaBulatApproverRoles' as const, label: 'Pengesahan Inspeksi BAJA BULAT' },
              { key: 'ncrCloserRoles' as const, label: 'Verifikasi & Penutupan NCR' },
              { key: 'capaApproverRoles' as const, label: 'Persetujuan Efektivitas CAPA' },
              { key: 'documentPublisherRoles' as const, label: 'Penerbitan Dokumen Terkendali' },
            ].map((row) => (
              <div key={row.key} className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                <div className="font-semibold text-[#102A43]">{row.label}</div>
                <div className="flex flex-wrap gap-2">
                  {(['Administrator', 'QM-GP Manager', 'Quality Supervisor'] as UserRole[]).map((r) => {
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
                        <span>{r}</span>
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
                {saving ? 'Menyimpan...' : 'Simpan Matriks Otoritas'}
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
              <span>Log Aktivitas Pengguna (Audit Trail)</span>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
              {logs.length === 0 ? (
                <p className="py-6 text-slate-400">Belum ada aktivitas tercatat.</p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="py-2.5">
                    <div className="font-semibold text-[#102A43]">{l.action}</div>
                    <div className="text-slate-500">
                      {l.userName} ({l.userRole}) · {l.module}
                    </div>
                    {l.details && <div className="text-slate-600 mt-0.5">{l.details}</div>}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[#102A43]">
              <Shield className="w-4 h-4 text-emerald-600" />
              <span>Riwayat Persetujuan (Approval Records)</span>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
              {approvals.length === 0 ? (
                <p className="py-6 text-slate-400">Belum ada riwayat pengesahan.</p>
              ) : (
                approvals.map((a) => (
                  <div key={a.id} className="py-2.5">
                    <div className="font-semibold text-[#102A43]">
                      {a.entityNumber} · {a.action} ({a.newStatus})
                    </div>
                    <div className="text-slate-500">
                      Oleh: {a.approverName} ({a.approverRole})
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

