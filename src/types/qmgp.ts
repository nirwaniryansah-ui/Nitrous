export const ORG_ID = 'PT_TTRI_QMGP' as const;
export const DIVISION_CODE = 'QM-GP' as const;

export type UserRole =
  | 'Administrator'
  | 'Penguji Billet'
  | 'Penanggung Jawab'
  | 'Wakil Penanggung Jawab'
  | 'Supervisor';

export const USER_ROLES: UserRole[] = [
  'Administrator',
  'Penguji Billet',
  'Penanggung Jawab',
  'Wakil Penanggung Jawab',
  'Supervisor',
];

export const DEFAULT_NEW_USER_ROLE: UserRole = 'Penguji Billet';

export function normalizeUserRole(raw?: string | null): UserRole {
  if (raw === 'Administrator') return 'Administrator';
  if (raw === 'Supervisor' || raw === 'Quality Supervisor' || raw === 'QM-GP Manager') {
    return 'Supervisor';
  }
  if (raw === 'Penanggung Jawab') return 'Penanggung Jawab';
  if (raw === 'Wakil Penanggung Jawab') return 'Wakil Penanggung Jawab';
  return 'Penguji Billet';
}

export interface UserRoleDescription {
  role: UserRole;
  badgeClass: string;
  titleId: string;
  titleZh: string;
  descId: string;
  descZh: string;
  canFillForms: boolean;
}

export const USER_ROLE_DESCRIPTIONS: UserRoleDescription[] = [
  {
    role: 'Administrator',
    badgeClass: 'bg-[#102A43] text-white border-[#102A43]',
    titleId: 'Administrator (Akses Penuh)',
    titleZh: '系统管理员（完全权限）',
    descId:
      'Mengelola seluruh sistem, mengubah peran & status akun pengguna, mengatur target harian/stockpile, struktur organisasi, galeri/mading, menghapus data, serta mengisi dan mengevaluasi semua laporan.',
    descZh:
      '拥有系统完全权限：可调整用户角色与状态、配置每日目标与料场数据、维护组织架构与展示板、删除记录，并可填写与审批所有报告。',
    canFillForms: true,
  },
  {
    role: 'Supervisor',
    badgeClass: 'bg-sky-50 text-[#2563A6] border-sky-200',
    titleId: 'Supervisor (Pengawas & Evaluasi)',
    titleZh: '主管（监督与评估）',
    descId:
      'Memantau dashboard, laporan & analitik, log aktivitas, dokumen mutu, serta memverifikasi/mengevaluasi hasil inspeksi, penutupan pelanggaran, dan efektivitas CAPA. Tidak dapat mengubah hak akses pengguna atau mengisi formulir input harian.',
    descZh:
      '负责查看看板、报表分析、活动日志、受控文件，并执行检验评估、违规结案与 CAPA 有效性审批。不可修改用户角色或直接填写日常表单。',
    canFillForms: false,
  },
  {
    role: 'Penanggung Jawab',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    titleId: 'Penanggung Jawab (Input & Pelaporan)',
    titleZh: '负责人（数据填报）',
    descId:
      'Berwenang mengisi dan mengirim Laporan Pelanggaran, Catatan Prestasi, Evaluasi Tindak Lanjut (CAPA), Inspeksi Kualitas Harian, dan Catat Kondisi Operasi Harian sesuai grup kerja.',
    descZh:
      '有权填写并提交违规报告、表彰记录、整改跟进评估 (CAPA)、每日质量检验及每日运行状况记录。',
    canFillForms: true,
  },
  {
    role: 'Wakil Penanggung Jawab',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    titleId: 'Wakil Penanggung Jawab (Pendamping Input)',
    titleZh: '副负责人（协同填报）',
    descId:
      'Mendampingi Penanggung Jawab dalam mengisi dan mengirim Laporan Pelanggaran, Catatan Prestasi, Evaluasi Tindak Lanjut (CAPA), Inspeksi Kualitas Harian, dan Catat Kondisi Operasi Harian.',
    descZh:
      '协助负责人填写并提交违规报告、表彰记录、整改跟进评估 (CAPA)、每日质量检验及每日运行状况记录。',
    canFillForms: true,
  },
  {
    role: 'Penguji Billet',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    titleId: 'Penguji Billet (Peran Bawaan / Lihat Saja)',
    titleZh: '钢坯检验员（默认角色 / 只读浏览）',
    descId:
      'Peran otomatis bagi setiap pengguna baru yang masuk. Dapat melihat profil divisi, struktur organisasi, dokumen terbit, galeri/screen saver, dan laporan analitik. Tidak dapat mengubah data atau mengisi formulir laporan hingga hak akses ditingkatkan oleh Administrator.',
    descZh:
      '所有新登录用户的默认角色。可浏览部门概览、组织架构、已发布文件、相册屏保与报表分析；在管理员升级权限前不可填写报告表单或更改数据。',
    canFillForms: false,
  },
];

export type ProductCategory = 'BAJA LEBAR' | 'BAJA BALOK' | 'BAJA BULAT';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'BAJA LEBAR',
  'BAJA BALOK',
  'BAJA BULAT',
];

export type EvaluationStatus = 'OK' | 'NG' | 'HOLD' | 'PENDING';

export type WeatherCondition = 'Cerah' | 'Mendung' | 'Hujan';
export type DeliveryCongestion = 'Normal' | 'Padat' | 'Sangat Padat';
export type InspectionAreaAvailability = 'Cukup' | 'Terbatas' | 'Tidak Tersedia';
export type OperationalImpact =
  | 'Tidak Ada Hambatan'
  | 'Pemeriksaan Terhambat'
  | 'Inspeksi Terhenti'
  | 'Inspection delayed'
  | 'Inspection postponed'
  | 'Inspection interrupted'
  | 'No impact';

export const ACTIVE_OPERATIONAL_IMPACTS: Array<
  'Tidak Ada Hambatan' | 'Pemeriksaan Terhambat' | 'Inspeksi Terhenti'
> = ['Tidak Ada Hambatan', 'Pemeriksaan Terhambat', 'Inspeksi Terhenti'];

export const OPERATIONAL_AREA_LOCATIONS: string[] = ['KM2', 'G7', 'G9', 'G6', 'GMI'];

export function normalizeOperationalImpact(
  impact: string
): 'Tidak Ada Hambatan' | 'Pemeriksaan Terhambat' | 'Inspeksi Terhenti' {
  if (impact === 'Pemeriksaan Terhambat' || impact === 'Inspection delayed' || impact === 'Inspection postponed') {
    return 'Pemeriksaan Terhambat';
  }
  if (impact === 'Inspeksi Terhenti' || impact === 'Inspection interrupted') {
    return 'Inspeksi Terhenti';
  }
  return 'Tidak Ada Hambatan';
}

export type NcrSeverity = 'Minor' | 'Major' | 'Critical';
export type NcrStatus = 'Open' | 'In Review' | 'CAPA Required' | 'Verified' | 'Closed';

export type CapaStatus = 'Open' | 'In Progress' | 'Verification' | 'Closed';
export type AuditStatus = 'Planned' | 'In Progress' | 'Findings Open' | 'Closed';

export type DocumentCategory =
  | 'SOP'
  | 'Work Instruction'
  | 'Quality Standard'
  | 'Inspection Standard'
  | 'Inspection Form'
  | 'Internal Guidelines'
  | 'Other Quality Documents';

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'SOP',
  'Work Instruction',
  'Quality Standard',
  'Inspection Standard',
  'Inspection Form',
  'Internal Guidelines',
  'Other Quality Documents',
];

export type DocumentApprovalStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Obsolete';

// ==================== GM-GP DOCUMENT CENTER ====================
export const GMGP_DIVISION_CODE = 'GM-GP' as const;

export type GmgpDocCategory =
  | 'ADMINISTRASI'
  | 'KEBIJAKAN & PERATURAN'
  | 'SOP & INSTRUKSI KERJA'
  | 'PROGRAM KERJA'
  | 'LAPORAN KEGIATAN'
  | 'EVALUASI & MONITORING'
  | 'MEETING & KOORDINASI'
  | 'DATA & ANALISIS'
  | 'PROJECT & IMPROVEMENT'
  | 'ARSIP & DOKUMENTASI';

export interface GmgpDocCategoryMeta {
  id: GmgpDocCategory;
  codePrefix: string;
  label: string;
  shortLabel: string;
  subCategories: string[];
  description: string;
}

export const GMGP_DOC_CATEGORIES: GmgpDocCategoryMeta[] = [
  {
    id: 'ADMINISTRASI',
    codePrefix: 'ADM',
    label: '1. ADMINISTRASI',
    shortLabel: 'Administrasi',
    subCategories: [
      'Surat masuk',
      'Surat keluar',
      'Memo internal',
      'Disposisi',
      'Dokumen administrasi lainnya',
    ],
    description: 'Surat menyurat, memo internal, disposisi, dan arsip administrasi Divisi GM-GP.',
  },
  {
    id: 'KEBIJAKAN & PERATURAN',
    codePrefix: 'KBJ',
    label: '2. KEBIJAKAN & PERATURAN',
    shortLabel: 'Kebijakan',
    subCategories: [
      'Kebijakan internal',
      'Peraturan dan ketentuan kerja',
      'Pedoman pelaksanaan tugas',
      'Standar ketentuan operasional',
      'Dokumen kebijakan perusahaan terkait GM-GP',
    ],
    description: 'Kebijakan internal, peraturan kerja, pedoman tugas, dan ketentuan terkait GM-GP.',
  },
  {
    id: 'SOP & INSTRUKSI KERJA',
    codePrefix: 'SOP',
    label: '3. SOP & INSTRUKSI KERJA',
    shortLabel: 'SOP & WI',
    subCategories: [
      'Standard Operating Procedure (SOP)',
      'Work Instruction (WI)',
      'Prosedur pelaksanaan pekerjaan',
      'Panduan teknis pekerjaan',
      'Standar pelaksanaan kegiatan',
    ],
    description: 'Prosedur standar operasional, instruksi kerja, dan panduan teknis pekerjaan.',
  },
  {
    id: 'PROGRAM KERJA',
    codePrefix: 'PRK',
    label: '4. PROGRAM KERJA',
    shortLabel: 'Program Kerja',
    subCategories: [
      'Rencana kerja tahunan',
      'Program kerja bulanan',
      'Target pencapaian',
      'Jadwal kegiatan',
      'Rencana pengembangan program',
    ],
    description: 'Rencana tahunan, program bulanan, target pencapaian, dan jadwal kegiatan divisi.',
  },
  {
    id: 'LAPORAN KEGIATAN',
    codePrefix: 'LPK',
    label: '5. LAPORAN KEGIATAN',
    shortLabel: 'Laporan',
    subCategories: [
      'Laporan harian',
      'Laporan mingguan',
      'Laporan bulanan',
      'Laporan pelaksanaan kegiatan',
      'Laporan hasil pekerjaan',
    ],
    description: 'Rekaman laporan harian, mingguan, bulanan, dan hasil pelaksanaan kegiatan.',
  },
  {
    id: 'EVALUASI & MONITORING',
    codePrefix: 'EVM',
    label: '6. EVALUASI & MONITORING',
    shortLabel: 'Evaluasi',
    subCategories: [
      'Evaluasi program kerja',
      'Monitoring pelaksanaan kegiatan',
      'Evaluasi pencapaian target',
      'Temuan permasalahan',
      'Tindakan perbaikan dan tindak lanjut',
    ],
    description: 'Evaluasi program, monitoring target, temuan masalah, dan tindak lanjut perbaikan.',
  },
  {
    id: 'MEETING & KOORDINASI',
    codePrefix: 'MTG',
    label: '7. MEETING & KOORDINASI',
    shortLabel: 'Meeting',
    subCategories: [
      'Undangan rapat',
      'Notulen rapat',
      'Daftar hadir rapat',
      'Hasil koordinasi',
      'Dokumentasi hasil pembahasan',
      'Keputusan dan tindak lanjut rapat',
    ],
    description: 'Undangan, notulen, daftar hadir, hasil koordinasi, dan tindak lanjut rapat.',
  },
  {
    id: 'DATA & ANALISIS',
    codePrefix: 'DTA',
    label: '8. DATA & ANALISIS',
    shortLabel: 'Data & Analisis',
    subCategories: [
      'Rekapitulasi data',
      'Data statistik',
      'Analisis permasalahan',
      'Data pendukung pekerjaan',
      'Hasil pengolahan dan analisis informasi',
    ],
    description: 'Rekapitulasi data, statistik operasional, analisis masalah, dan data pendukung.',
  },
  {
    id: 'PROJECT & IMPROVEMENT',
    codePrefix: 'PRJ',
    label: '9. PROJECT & IMPROVEMENT',
    shortLabel: 'Project',
    subCategories: [
      'Proposal proyek',
      'Program inovasi',
      'Continuous Improvement',
      'Rencana pengembangan sistem',
      'Laporan progres proyek',
      'Hasil implementasi dan evaluasi improvement',
    ],
    description: 'Proposal proyek, inovasi, continuous improvement, dan evaluasi implementasi.',
  },
  {
    id: 'ARSIP & DOKUMENTASI',
    codePrefix: 'ARS',
    label: '10. ARSIP & DOKUMENTASI',
    shortLabel: 'Arsip',
    subCategories: [
      'Arsip dokumen lama',
      'Dokumentasi foto kegiatan',
      'Dokumentasi video',
      'Bukti pelaksanaan pekerjaan',
      'Dokumen historis',
      'Dokumentasi pendukung lainnya',
    ],
    description: 'Arsip lama, foto kegiatan, video, bukti kerja, dan dokumen historis divisi.',
  },
];

export const GMGP_DOC_CATEGORY_IDS: GmgpDocCategory[] = GMGP_DOC_CATEGORIES.map((c) => c.id);

export type GmgpDocStatus =
  | 'Draft'
  | 'Pending Review'
  | 'Approved'
  | 'Rejected'
  | 'Published'
  | 'Archived';

export const GMGP_DOC_STATUSES: GmgpDocStatus[] = [
  'Draft',
  'Pending Review',
  'Approved',
  'Rejected',
  'Published',
  'Archived',
];

export const GMGP_DOC_STATUS_INFO: Record<
  GmgpDocStatus,
  { label: string; desc: string; badgeClass: string }
> = {
  Draft: {
    label: 'Draft',
    desc: 'Dokumen masih dalam penyusunan',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  'Pending Review': {
    label: 'Pending Review',
    desc: 'Menunggu pemeriksaan',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  Approved: {
    label: 'Approved',
    desc: 'Telah disetujui',
    badgeClass: 'bg-sky-50 text-[#2563A6] border-sky-300',
  },
  Rejected: {
    label: 'Rejected',
    desc: 'Ditolak dan perlu diperbaiki',
    badgeClass: 'bg-red-50 text-red-700 border-red-300',
  },
  Published: {
    label: 'Published',
    desc: 'Telah diterbitkan dan dapat digunakan',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  },
  Archived: {
    label: 'Archived',
    desc: 'Telah diarsipkan atau tidak aktif',
    badgeClass: 'bg-slate-200 text-slate-600 border-slate-300',
  },
};

export type GmgpDocAccessRole =
  | 'Administrator'
  | 'Pengelola Dokumen'
  | 'Approver'
  | 'Viewer';

export const GMGP_DOC_ACCESS_ROLES: GmgpDocAccessRole[] = [
  'Administrator',
  'Pengelola Dokumen',
  'Approver',
  'Viewer',
];

export const GMGP_DOC_ROLE_DESC: Record<GmgpDocAccessRole, string> = {
  Administrator: 'Mengelola seluruh modul dokumen, hak akses, persetujuan, dan penghapusan.',
  'Pengelola Dokumen': 'Mengunggah, mengedit, merevisi, dan mengajukan pemeriksaan dokumen.',
  Approver: 'Memeriksa, menyetujui, menolak, menerbitkan, dan mengarsipkan dokumen.',
  Viewer: 'Hanya dapat melihat dan mengunduh dokumen yang diizinkan.',
};

export interface GmgpDocRevision {
  version: string;
  date: string;
  updatedBy: string;
  notes: string;
  fileName?: string;
  fileUrl?: string;
  storagePath?: string;
}

export interface GmgpDocument {
  id?: string;
  organizationId: typeof ORG_ID;
  division: typeof GMGP_DIVISION_CODE;
  documentCode: string;
  title: string;
  category: GmgpDocCategory;
  subCategory?: string;
  issueDate: string;
  version: string;
  revisionCount: number;
  isUnderRevision: boolean;
  uploaderId: string;
  uploaderName: string;
  responsiblePerson: string;
  description: string;
  status: GmgpDocStatus;
  fileName?: string;
  fileUrl?: string;
  storagePath?: string;
  fileSize?: number;
  mimeType?: string;
  storageProvider?: 'firebase-storage' | 'inline-cloud' | 'none';
  rejectionReason?: string;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  publishedBy?: string;
  publishedByName?: string;
  publishedAt?: string;
  archivedBy?: string;
  archivedAt?: string;
  revisionHistory?: GmgpDocRevision[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GmgpDocAccessEntry {
  id?: string;
  organizationId: typeof ORG_ID;
  division: typeof GMGP_DIVISION_CODE;
  uid: string;
  displayName: string;
  docRole: GmgpDocAccessRole;
  canDownload: boolean;
  allowedCategories?: GmgpDocCategory[];
  updatedBy: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export type GmgpDocNotificationEvent =
  | 'NEW_DOC'
  | 'PENDING_REVIEW'
  | 'REVISION'
  | 'APPROVED'
  | 'REJECTED'
  | 'PUBLISHED'
  | 'ARCHIVED'
  | 'UPDATED';

export interface GmgpDocNotification {
  id?: string;
  organizationId: typeof ORG_ID;
  division: typeof GMGP_DIVISION_CODE;
  eventType: GmgpDocNotificationEvent;
  title: string;
  message: string;
  documentId: string;
  documentCode: string;
  targetRoles: GmgpDocAccessRole[];
  actorId: string;
  actorName: string;
  readBy: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type GmgpDocLogAction =
  | 'UPLOAD'
  | 'DOWNLOAD'
  | 'EDIT'
  | 'REVISION'
  | 'SUBMIT_REVIEW'
  | 'APPROVE'
  | 'REJECT'
  | 'PUBLISH'
  | 'ARCHIVE'
  | 'RESTORE'
  | 'DELETE'
  | 'ACCESS_CHANGE';

export interface GmgpDocLog {
  id?: string;
  organizationId: typeof ORG_ID;
  division: typeof GMGP_DIVISION_CODE;
  actionType: GmgpDocLogAction;
  documentId?: string;
  documentCode?: string;
  documentTitle?: string;
  category?: string;
  details: string;
  userId: string;
  userName: string;
  userDocRole: string;
  createdAt?: unknown;
}

export function resolveDefaultGmgpDocRole(systemRole?: UserRole | string | null): GmgpDocAccessRole {
  const role = normalizeUserRole(systemRole);
  if (role === 'Administrator') return 'Administrator';
  if (role === 'Supervisor') return 'Approver';
  return 'Viewer';
}

export function formatGmgpDocCode(category: GmgpDocCategory): string {
  const meta = GMGP_DOC_CATEGORIES.find((c) => c.id === category);
  const prefix = meta?.codePrefix || 'DOC';
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `GMGP-${prefix}-${y}${m}${day}-${seq}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  division: string;
  status: 'Active' | 'Suspended';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  employeeCode?: string;
  phone?: string;
  updatedAt?: unknown;
}

export interface CustomerSpecData {
  customerName: string;
  customerCode?: string;
  marketSegment?: 'Domestik' | 'Export' | 'OEM / Proyek';
  customerRequirement?: string;
}

export interface ProductSpecDetail {
  steelGrade?: string;
  standardReference?: string;
  profileSize?: string;
  webThicknessMm?: number;
  flangeWidthMm?: number;
  flangeThicknessMm?: number;
  surfaceFinish?: string;
  mechanicalSpec?: string;
  notes?: string;
}

export interface ToleranceSpecDetail {
  lengthToleranceMm?: number;
  widthToleranceMm?: number;
  flangeToleranceMm?: number;
  thicknessToleranceMinMm?: number;
  thicknessToleranceMaxMm?: number;
  diameterToleranceMinMm?: number;
  diameterToleranceMaxMm?: number;
  flatnessOrStraightnessMm?: number;
  ovalityOrSquarenessMm?: number;
  weightTolerancePct?: number;
  notes?: string;
}

export interface ProductMaster {
  id?: string;
  organizationId: typeof ORG_ID;
  code: string;
  name: string;
  category: ProductCategory;
  specRevision: string;
  customerName?: string;
  steelGrade?: string;
  standardReference?: string;
  customerDetail?: CustomerSpecData;
  specificationDetail?: ProductSpecDetail;
  toleranceDetail?: ToleranceSpecDetail;
  standardLengthMm?: number;
  standardWidthMm?: number;
  standardThicknessMm?: number;
  standardDiameterMm?: number;
  toleranceMinMm?: number;
  toleranceMaxMm?: number;
  standardWeightKg?: number;
  weightTolerancePct?: number;
  isActive: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductionLot {
  id?: string;
  organizationId: typeof ORG_ID;
  lotNumber: string;
  productionNumber: string;
  heatNumber: string;
  productId?: string;
  productName: string;
  category: ProductCategory;
  quantity: number;
  unit?: string;
  location?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VisualInspectionData {
  surfaceCondition: string;
  surfaceDefects: string;
  rustOrCorrosion: string;
  cracksOrDeformation: string;
  visualResult: 'Sesuai' | 'Tidak Sesuai' | 'Perlu Evaluasi';
  remarks: string;
}

export interface DimensionalPoint {
  pointLabel: string;
  lengthMm?: number;
  widthMm?: number;
  thicknessMm?: number;
  diameterMm?: number;
  actualMeasurement: number;
  minTolerance: number;
  maxTolerance: number;
  result: 'Pass' | 'Fail';
}

export interface WeightInspectionData {
  actualWeight: number;
  standardWeight: number;
  weightTolerance: number;
  unit: 'kg' | 'ton';
  evaluation: 'Sesuai' | 'Di Luar Toleransi';
}

export interface AdditionalTestingData {
  testType: string;
  testMethod: string;
  equipment: string;
  testResult: string;
  unit: string;
  referenceStandard: string;
  remarks: string;
}

export interface PhysicalConditionData {
  productCondition: string;
  handlingDamage: string;
  physicalAbnormalities: string;
  additionalObservations: string;
}

export interface DailyInspectionData {
  penerimaan: number;
  bajaExport: number;
  totalHarian: number;
  notes?: string;
}

export interface DefectSummaryData {
  tingkatParah: number;
  keteranganParah?: string;
  parahPhotoIds?: string[];
  tingkatSedang: number;
  keteranganSedang?: string;
  tingkatMenengah: number;
  keteranganMenengah?: string;
  menengahPhotoIds?: string[];
}

export type InspectionGroupUnit = 'GRUP A' | 'GRUP B' | 'GRUP C';

export const PENERIMAAN_STOCKPILE_TARGET_PCT = 45;
export const DAILY_INSPECTION_TARGETS = {
  bajaExport: 100,
  bajaBalok: 600,
  bajaBulat: 200,
} as const;

export interface TargetEvaluationData {
  targetMet: boolean;
  hasBelowHalfTarget: boolean;
  shortfallReason?: string;
  stockpileTotalBars?: number;
  penerimaanTargetBars?: number;
  penerimaanSharePct?: number;
  penerimaanTargetPct?: number;
  bajaExportTargetGroup?: number;
  bajaBalokTargetGroup?: number;
  bajaBulatTargetGroup?: number;
  bajaExportPct?: number;
  bajaBalokPct?: number;
  bajaBulatPct?: number;
  missedTargets?: string[];
  belowHalfTargets?: string[];
}

export interface StockpileTarget {
  id?: string;
  organizationId: typeof ORG_ID;
  date: string;
  totalIncomingBars: number;
  targetPenerimaanPct: number;
  targetPenerimaanBars: number;
  shiftPagiBars?: number;
  shiftSoreBars?: number;
  shiftMalamBars?: number;
  targetShiftPagiBars?: number;
  targetShiftSoreBars?: number;
  targetShiftMalamBars?: number;
  targetShiftPagiExport?: number;
  targetShiftSoreExport?: number;
  targetShiftMalamExport?: number;
  targetShiftPagiBalok?: number;
  targetShiftSoreBalok?: number;
  targetShiftMalamBalok?: number;
  targetShiftPagiBulat?: number;
  targetShiftSoreBulat?: number;
  targetShiftMalamBulat?: number;
  targetBajaExport?: number;
  targetBajaBalok?: number;
  targetBajaBulat?: number;
  notes?: string;
  createdBy: string;
  updatedBy: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const STOCKPILE_SHIFT_SCHEDULE = [
  { key: 'pagi', code: 'PAGI', labelId: 'Shift Pagi', labelZh: '早班', hours: '08.00–16.00' },
  { key: 'sore', code: 'SORE', labelId: 'Shift Sore', labelZh: '中班', hours: '16.00–24.00' },
  { key: 'malam', code: 'MALAM', labelId: 'Shift Malam', labelZh: '夜班', hours: '24.00–08.00' },
] as const;

export type WorkShift = 'PAGI' | 'SORE' | 'MALAM';

export function detectShiftFromDateTime(dateTimeStr: string): WorkShift {
  const match = (dateTimeStr || '').match(/T(\d{2}):(\d{2})/) || (dateTimeStr || '').match(/\s(\d{2}):(\d{2})/);
  const hour = match ? Number(match[1]) : new Date().getHours();
  if (hour >= 8 && hour < 16) return 'PAGI';
  if (hour >= 16 && hour < 24) return 'SORE';
  return 'MALAM';
}

export function getShiftMeta(shift: WorkShift) {
  return (
    STOCKPILE_SHIFT_SCHEDULE.find((s) => s.code === shift) || STOCKPILE_SHIFT_SCHEDULE[0]
  );
}

export function resolveShiftStockpileTarget(
  stockpile: StockpileTarget | null | undefined,
  shift: WorkShift
): { incomingBars: number; targetBars: number; isPerShift: boolean } {
  if (!stockpile) {
    return { incomingBars: 0, targetBars: 0, isPerShift: false };
  }
  const hasPerShift =
    typeof stockpile.shiftPagiBars === 'number' ||
    typeof stockpile.shiftSoreBars === 'number' ||
    typeof stockpile.shiftMalamBars === 'number';
  if (hasPerShift) {
    const incomingBars =
      shift === 'PAGI'
        ? stockpile.shiftPagiBars ?? 0
        : shift === 'SORE'
        ? stockpile.shiftSoreBars ?? 0
        : stockpile.shiftMalamBars ?? 0;
    const savedTarget =
      shift === 'PAGI'
        ? stockpile.targetShiftPagiBars
        : shift === 'SORE'
        ? stockpile.targetShiftSoreBars
        : stockpile.targetShiftMalamBars;
    const targetBars =
      typeof savedTarget === 'number'
        ? savedTarget
        : Math.round(incomingBars * (PENERIMAAN_STOCKPILE_TARGET_PCT / 100) * 100) / 100;
    return { incomingBars, targetBars, isPerShift: true };
  }
  return {
    incomingBars: stockpile.totalIncomingBars ?? 0,
    targetBars: stockpile.targetPenerimaanBars ?? 0,
    isPerShift: false,
  };
}

export interface ResolvedShiftProductTargets {
  bajaExport: number;
  bajaBalok: number;
  bajaBulat: number;
  isPerShift: boolean;
}

export function hasPerShiftProductTargets(stockpile?: StockpileTarget | null): boolean {
  if (!stockpile) return false;
  return (
    typeof stockpile.targetShiftPagiExport === 'number' ||
    typeof stockpile.targetShiftSoreExport === 'number' ||
    typeof stockpile.targetShiftMalamExport === 'number' ||
    typeof stockpile.targetShiftPagiBalok === 'number' ||
    typeof stockpile.targetShiftSoreBalok === 'number' ||
    typeof stockpile.targetShiftMalamBalok === 'number' ||
    typeof stockpile.targetShiftPagiBulat === 'number' ||
    typeof stockpile.targetShiftSoreBulat === 'number' ||
    typeof stockpile.targetShiftMalamBulat === 'number'
  );
}

export interface ResolvedDailyTargets {
  bajaExportTotal: number;
  bajaBalokTotal: number;
  bajaBulatTotal: number;
  bajaExportPerGroup: number;
  bajaBalokPerGroup: number;
  bajaBulatPerGroup: number;
  isConfiguredByAdmin: boolean;
  isPerShiftConfigured: boolean;
  shiftExport: { pagi: number; sore: number; malam: number };
  shiftBalok: { pagi: number; sore: number; malam: number };
  shiftBulat: { pagi: number; sore: number; malam: number };
}

export function resolveDailyTargets(
  stockpile?: StockpileTarget | null
): ResolvedDailyTargets {
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const perShift = hasPerShiftProductTargets(stockpile);

  const fallbackExp =
    typeof stockpile?.targetBajaExport === 'number' && stockpile.targetBajaExport >= 0
      ? stockpile.targetBajaExport
      : DAILY_INSPECTION_TARGETS.bajaExport;
  const fallbackBlk =
    typeof stockpile?.targetBajaBalok === 'number' && stockpile.targetBajaBalok >= 0
      ? stockpile.targetBajaBalok
      : DAILY_INSPECTION_TARGETS.bajaBalok;
  const fallbackBlt =
    typeof stockpile?.targetBajaBulat === 'number' && stockpile.targetBajaBulat >= 0
      ? stockpile.targetBajaBulat
      : DAILY_INSPECTION_TARGETS.bajaBulat;

  const shiftExport = perShift
    ? {
        pagi: Math.max(0, stockpile?.targetShiftPagiExport ?? 0),
        sore: Math.max(0, stockpile?.targetShiftSoreExport ?? 0),
        malam: Math.max(0, stockpile?.targetShiftMalamExport ?? 0),
      }
    : {
        pagi: round2(fallbackExp / 3),
        sore: round2(fallbackExp / 3),
        malam: round2(fallbackExp / 3),
      };

  const shiftBalok = perShift
    ? {
        pagi: Math.max(0, stockpile?.targetShiftPagiBalok ?? 0),
        sore: Math.max(0, stockpile?.targetShiftSoreBalok ?? 0),
        malam: Math.max(0, stockpile?.targetShiftMalamBalok ?? 0),
      }
    : {
        pagi: round2(fallbackBlk / 3),
        sore: round2(fallbackBlk / 3),
        malam: round2(fallbackBlk / 3),
      };

  const shiftBulat = perShift
    ? {
        pagi: Math.max(0, stockpile?.targetShiftPagiBulat ?? 0),
        sore: Math.max(0, stockpile?.targetShiftSoreBulat ?? 0),
        malam: Math.max(0, stockpile?.targetShiftMalamBulat ?? 0),
      }
    : {
        pagi: round2(fallbackBlt / 3),
        sore: round2(fallbackBlt / 3),
        malam: round2(fallbackBlt / 3),
      };

  const bajaExportTotal = perShift
    ? round2(shiftExport.pagi + shiftExport.sore + shiftExport.malam)
    : fallbackExp;
  const bajaBalokTotal = perShift
    ? round2(shiftBalok.pagi + shiftBalok.sore + shiftBalok.malam)
    : fallbackBlk;
  const bajaBulatTotal = perShift
    ? round2(shiftBulat.pagi + shiftBulat.sore + shiftBulat.malam)
    : fallbackBlt;

  return {
    bajaExportTotal,
    bajaBalokTotal,
    bajaBulatTotal,
    bajaExportPerGroup: round2(bajaExportTotal / 3),
    bajaBalokPerGroup: round2(bajaBalokTotal / 3),
    bajaBulatPerGroup: round2(bajaBulatTotal / 3),
    isConfiguredByAdmin:
      perShift ||
      typeof stockpile?.targetBajaExport === 'number' ||
      typeof stockpile?.targetBajaBalok === 'number' ||
      typeof stockpile?.targetBajaBulat === 'number',
    isPerShiftConfigured: perShift,
    shiftExport,
    shiftBalok,
    shiftBulat,
  };
}

export function resolveShiftInspectionTargets(
  stockpile: StockpileTarget | null | undefined,
  shift: WorkShift
): ResolvedShiftProductTargets {
  const daily = resolveDailyTargets(stockpile);
  const key = shift === 'PAGI' ? 'pagi' : shift === 'SORE' ? 'sore' : 'malam';
  return {
    bajaExport: daily.shiftExport[key],
    bajaBalok: daily.shiftBalok[key],
    bajaBulat: daily.shiftBulat[key],
    isPerShift: daily.isPerShiftConfigured,
  };
}

export interface InspectionPicData {
  penanggungJawabName: string;
  penanggungJawabIdCard: string;
  wakilPenanggungJawabName: string;
  wakilPenanggungJawabIdCard: string;
}

export interface InspectionRecord {
  id?: string;
  organizationId: typeof ORG_ID;
  inspectionNumber: string;
  inspectionDate: string;
  category: ProductCategory;
  groupUnit?: InspectionGroupUnit;
  shift?: WorkShift;
  picData?: InspectionPicData;
  productId?: string;
  productName: string;
  productionNumber: string;
  lotNumber: string;
  heatNumber: string;
  quantity: number;
  unit?: string;
  inspectorId: string;
  inspectorName: string;
  location: string;
  productionReference?: string;
  specRevision?: string;
  dailyInspection?: DailyInspectionData;
  defectSummary?: DefectSummaryData;
  targetEvaluation?: TargetEvaluationData;
  visualInspection?: VisualInspectionData;
  dimensionalPoints?: DimensionalPoint[];
  weightInspection?: WeightInspectionData;
  additionalTesting?: AdditionalTestingData;
  physicalCondition?: PhysicalConditionData;
  photoIds?: string[];
  evaluationStatus: EvaluationStatus;
  evaluationNotes?: string;
  evaluatedBy?: string;
  evaluatedByName?: string;
  evaluatedAt?: string;
  syncOrigin?: 'online' | 'offline-sync';
  clientLocalId?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function getInspectionGroupPicLabel(
  ins: Pick<InspectionRecord, 'groupUnit' | 'picData' | 'inspectorName'>
): string {
  const pjName = ins.picData?.penanggungJawabName?.trim();
  if (ins.groupUnit && pjName) {
    return `${ins.groupUnit} · ${pjName}`;
  }
  if (ins.groupUnit) {
    return ins.groupUnit;
  }
  if (pjName) {
    return pjName;
  }
  if (ins.inspectorName && /^GRUP\s+[ABC]/i.test(ins.inspectorName.trim())) {
    return ins.inspectorName.trim();
  }
  return '-';
}

export function getInspectionDeputyPicLabel(
  ins: Pick<InspectionRecord, 'picData'>
): string {
  const wpjName = ins.picData?.wakilPenanggungJawabName?.trim();
  const wpjId = ins.picData?.wakilPenanggungJawabIdCard?.trim();
  if (wpjName && wpjId) {
    return `${wpjName} (${wpjId})`;
  }
  if (wpjName) {
    return wpjName;
  }
  return '-';
}

export interface OperationalCondition {
  id?: string;
  organizationId: typeof ORG_ID;
  conditionNumber: string;
  recordedAt: string;
  shift?: WorkShift;
  groupUnit?: InspectionGroupUnit;
  location: string;
  weather: WeatherCondition;
  deliveryCongestion: DeliveryCongestion;
  inspectionAreaAvailability: InspectionAreaAvailability;
  operationalImpact: OperationalImpact;
  delayMinutes: number;
  remarks?: string;
  photoIds?: string[];
  clientLocalId?: string;
  recordedBy: string;
  recordedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InspectionPhoto {
  id?: string;
  organizationId: typeof ORG_ID;
  entityType: 'INSPECTION' | 'OPERATIONAL' | 'NCR' | 'AUDIT' | 'CAPA';
  entityId: string;
  fileName: string;
  storageUrl: string;
  storagePath?: string;
  caption?: string;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
  createdAt?: unknown;
}

export type NcrReportType = 'Prestasi' | 'Pelanggaran';

export interface NcrRecord {
  id?: string;
  organizationId: typeof ORG_ID;
  ncrNumber: string;
  reportType?: NcrReportType;
  violationCategory?: string;
  employeeIdCard?: string;
  groupUnit?: string;
  teamMembers?: string;
  inspectionId: string;
  inspectionNumber?: string;
  productName: string;
  category: ProductCategory;
  lotNumber?: string;
  description: string;
  severity: NcrSeverity;
  rootCause?: string;
  responsiblePerson: string;
  targetDate: string;
  status: NcrStatus;
  verificationNotes?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  photoIds?: string[];
  sanctionPhotoIds?: string[];
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FiveWhyData {
  why1: string;
  why2: string;
  why3: string;
  why4: string;
  why5: string;
}

export interface FishboneData {
  man: string;
  machine: string;
  material: string;
  method: string;
  measurement: string;
  environment: string;
}

export interface CapaRecord {
  id?: string;
  organizationId: typeof ORG_ID;
  capaNumber: string;
  ncrId: string;
  ncrNumber: string;
  violationCategory?: string;
  rootCauseAnalysis?: string;
  fiveWhy?: FiveWhyData;
  fishbone?: FishboneData;
  correctiveAction: string;
  preventiveAction: string;
  picName: string;
  picIdCard?: string;
  wakilPicName?: string;
  wakilPicIdCard?: string;
  employeeName?: string;
  employeeIdCard?: string;
  teamMembers?: string;
  deadline: string;
  effectivenessResult?: string;
  evaluationPhotoIds?: string[];
  sanctionPhotoIds?: string[];
  status: CapaStatus;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditChecklistItem {
  id: string;
  clause: string;
  question: string;
  status: 'Sesuai' | 'Temuan Minor' | 'Temuan Mayor' | 'N/A';
  notes: string;
}

export interface AuditRecord {
  id?: string;
  organizationId: typeof ORG_ID;
  auditNumber: string;
  title: string;
  auditType: string;
  scheduledDate: string;
  auditorId: string;
  auditorName: string;
  department: string;
  checklistItems?: AuditChecklistItem[];
  findings?: string;
  correctiveTracking?: string;
  status: AuditStatus;
  closedBy?: string;
  closedAt?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DocumentRevisionEntry {
  revisionNumber: string;
  effectiveDate: string;
  updatedBy: string;
  notes: string;
}

export interface QualityDocument {
  id?: string;
  organizationId: typeof ORG_ID;
  documentNumber: string;
  title: string;
  category: DocumentCategory;
  revisionNumber: string;
  effectiveDate: string;
  ownerId: string;
  ownerName: string;
  approvalStatus: DocumentApprovalStatus;
  contentSummary: string;
  fullTextContent?: string;
  fileUrl?: string;
  fileName?: string;
  revisionNotes?: string;
  revisionHistory?: DocumentRevisionEntry[];
  approvedBy?: string;
  approvedAt?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApprovalRecord {
  id?: string;
  organizationId: typeof ORG_ID;
  entityType: 'INSPECTION' | 'NCR' | 'CAPA' | 'DOCUMENT' | 'AUDIT';
  entityId: string;
  entityNumber: string;
  category?: string;
  action: string;
  previousStatus?: string;
  newStatus: string;
  approverId: string;
  approverName: string;
  approverRole: UserRole;
  notes?: string;
  createdAt?: unknown;
}

export interface ActivityLog {
  id?: string;
  organizationId: typeof ORG_ID;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  module: string;
  targetId?: string;
  details?: string;
  createdAt?: unknown;
}

export interface AuthorityMatrixConfig {
  bajaLebarApproverRoles: UserRole[];
  bajaBalokApproverRoles: UserRole[];
  bajaBulatApproverRoles: UserRole[];
  ncrCloserRoles: UserRole[];
  capaApproverRoles: UserRole[];
  documentPublisherRoles: UserRole[];
}

export interface CustomMadingBulletin {
  title: string;
  body: string;
  author: string;
  updatedAt: string;
}

export interface SystemSettings {
  id?: string;
  organizationId: typeof ORG_ID;
  companyName: string;
  department: string;
  division: string;
  brandTitle?: string;
  logoUrl?: string;
  dashboardBgUrl?: string;
  authorityMatrix?: AuthorityMatrixConfig;
  locations?: string[];
  madingBulletin?: CustomMadingBulletin;
  safetyVideo?: SafetyVideoConfig;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface SafetyVideoConfig {
  title: string;
  description: string;
  videoUrl: string;
  storagePath?: string;
  updatedByName: string;
  updatedAt: string;
}

export const DEFAULT_BRAND_TITLE = 'PROFIL DIVISI QM-GP';
export const DEFAULT_LOGO_URL = '/assets/aistudio/25_9d63ce08.png';
export const DEFAULT_DASHBOARD_BG_URL = '/bg-imip-slab-1.jpg';
export const DEFAULT_SAFETY_VIDEO_URL =
  '/assets/aistudio/PT_TTRI_Shisa_Kanko_QM_GP__1__5f8e1cac.mp4';

export const DEFAULT_SAFETY_VIDEO_CONFIG: SafetyVideoConfig = {
  title: 'Panduan Shisa Kanko — Keselamatan K3 Divisi QM-GP',
  description:
    'Metode Lihat, Tunjuk, dan Ucapkan di area stockpile & gudang baja PT. TTRI (9 poin konfirmasi aman).',
  videoUrl: DEFAULT_SAFETY_VIDEO_URL,
  updatedByName: 'Divisi QM-GP PT. TTRI',
  updatedAt: 'Bawaan Sistem',
};

export const DASHBOARD_BG_PRESETS: Array<{ label: string; url: string }> = [
  {
    label: 'Kawasan PT IMIP — Area Pemeriksaan Slab Baja 1',
    url: '/bg-imip-slab-1.jpg',
  },
  {
    label: 'Kawasan PT IMIP — Jalur Inspeksi & Pengujian Slab 2',
    url: '/bg-imip-slab-2.jpg',
  },
];

export interface CollagePhoto {
  id?: string;
  organizationId: typeof ORG_ID;
  title: string;
  caption?: string;
  imageUrl: string;
  storagePath?: string;
  sortOrder: number;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const DEFAULT_COLLAGE_PRESETS: Array<{
  title: string;
  caption: string;
  imageUrl: string;
}> = [
  {
    title: 'Kebersamaan Tim Divisi QM-GP',
    caption: 'Solidaritas dan semangat kerja sama seluruh karyawan Divisi QM-GP dalam menjaga mutu.',
    imageUrl: '/collage-preset-5.jpg',
  },
  {
    title: 'Apresiasi Karyawan Berprestasi QM-GP',
    caption: 'Penghargaan atas dedikasi, disiplin, dan pencapaian kinerja unggul karyawan terbaik.',
    imageUrl: '/collage-preset-6.jpg',
  },
  {
    title: 'Area Pemeriksaan Slab Baja',
    caption: 'Pengawasan mutu visual dan dimensi slab baja di kawasan PT IMIP.',
    imageUrl: '/bg-imip-slab-1.jpg',
  },
  {
    title: 'Jalur Inspeksi & Pengujian Material',
    caption: 'Pemeriksaan terpadu Baja Lebar, Balok, dan Bulat sesuai standar PT. TTRI.',
    imageUrl: '/bg-imip-slab-2.jpg',
  },
  {
    title: 'Koordinasi & Keselamatan Tim QM-GP',
    caption: 'Briefing keselamatan K3 dan sinkronisasi target kerja harian antar grup.',
    imageUrl: '/collage-preset-3.jpg',
  },
  {
    title: 'Pengendalian Kualitas Produk Baja',
    caption: 'Verifikasi hasil ukur dan dokumentasi mutu sebelum pengiriman.',
    imageUrl: '/collage-preset-4.jpg',
  },
];

export interface ViolationCategoryOption {
  id: string;
  title: string;
  description: string;
}

export const VIOLATION_CATEGORIES: ViolationCategoryOption[] = [
  {
    id: 'disiplin_kerja',
    title: 'Pelanggaran Disiplin Kerja',
    description:
      'Terlambat, bolos, meninggalkan pekerjaan tanpa izin, tidur saat bekerja, dan tidak mematuhi jam kerja.',
  },
  {
    id: 'k3',
    title: 'Pelanggaran Keselamatan dan Kesehatan Kerja (K3)',
    description:
      'Tidak menggunakan APD, mengabaikan prosedur keselamatan, serta melakukan tindakan yang membahayakan diri sendiri dan orang lain.',
  },
  {
    id: 'sop_operasional',
    title: 'Pelanggaran SOP dan Prosedur Operasional',
    description:
      'Tidak mengikuti instruksi kerja, menyalahgunakan peralatan, dan mengoperasikan mesin tanpa mengikuti prosedur.',
  },
  {
    id: 'kualitas_produk',
    title: 'Pelanggaran Kualitas dan Standar Produk',
    description:
      'Memanipulasi hasil inspeksi, mengabaikan kecacatan produk, serta tidak memenuhi standar kualitas perusahaan.',
  },
  {
    id: 'etika_perilaku',
    title: 'Pelanggaran Etika dan Perilaku',
    description:
      'Berkelahi, berkata kasar, melakukan intimidasi, bullying, pelecehan, dan tindakan tidak sopan.',
  },
  {
    id: 'keamanan_aset',
    title: 'Pelanggaran Keamanan dan Aset Perusahaan',
    description:
      'Pencurian, merusak fasilitas, membawa aset tanpa izin, serta memasuki area terbatas tanpa kewenangan.',
  },
  {
    id: 'narkoba_alkohol',
    title: 'Pelanggaran Narkoba, Alkohol, dan Zat Terlarang',
    description:
      'Membawa, menggunakan, mengedarkan narkoba, atau bekerja dalam pengaruh alkohol.',
  },
  {
    id: 'integritas_administrasi',
    title: 'Pelanggaran Integritas dan Administrasi',
    description:
      'Memalsukan dokumen, memanipulasi laporan, memberikan informasi palsu, serta melakukan penyalahgunaan wewenang.',
  },
];

export const DEFAULT_AUTHORITY_MATRIX: AuthorityMatrixConfig = {
  bajaLebarApproverRoles: ['Administrator', 'Supervisor'],
  bajaBalokApproverRoles: ['Administrator', 'Supervisor'],
  bajaBulatApproverRoles: ['Administrator', 'Supervisor'],
  ncrCloserRoles: ['Administrator', 'Supervisor'],
  capaApproverRoles: ['Administrator', 'Supervisor'],
  documentPublisherRoles: ['Administrator', 'Supervisor'],
};

export const DEFAULT_LOCATIONS: string[] = [
  'PEMERIKSAAN K1',
  'PEMERIKSAAN K2',
  'PEMERIKSAAN K3',
  'PEMERIKSAAN G7',
  'PEMERIKSAAN G6',
  'PEMERIKSAAN G9',
  'PEMERIKSAAN K5',
  'PEMERIKSAAN K6',
  'PEMERIKSAAN 3F',
];

export type OrgGroupUnit =
  | 'PIMPINAN'
  | 'CADANGAN KEAHLIAN'
  | 'KARYAWAN MULTITALENTA'
  | 'GRUP A'
  | 'GRUP B'
  | 'GRUP C';
export const ORG_GROUP_UNITS: OrgGroupUnit[] = [
  'PIMPINAN',
  'CADANGAN KEAHLIAN',
  'KARYAWAN MULTITALENTA',
  'GRUP A',
  'GRUP B',
  'GRUP C',
];
export const ORG_OPERATIONAL_GROUPS: Array<'GRUP A' | 'GRUP B' | 'GRUP C'> = ['GRUP A', 'GRUP B', 'GRUP C'];

export type OrgPosition =
  | 'Supervisor'
  | 'Sekretaris'
  | 'Admin'
  | 'Admin Statistik'
  | 'Cadangan Keahlian'
  | 'Karyawan Multitalenta'
  | 'Foreman'
  | 'Wakil Foreman'
  | 'Penanggung Jawab'
  | 'Wakil Penanggung Jawab'
  | 'Anggota';

export const ORG_LEADERSHIP_POSITIONS: OrgPosition[] = [
  'Supervisor',
  'Sekretaris',
  'Admin',
  'Admin Statistik',
  'Foreman',
  'Wakil Foreman',
];

export const ORG_SPECIALIST_POSITIONS: OrgPosition[] = ['Cadangan Keahlian'];
export const ORG_MULTITALENT_POSITIONS: OrgPosition[] = ['Karyawan Multitalenta', 'Anggota'];

export const ORG_OPERATIONAL_POSITIONS: OrgPosition[] = [
  'Penanggung Jawab',
  'Wakil Penanggung Jawab',
  'Anggota',
];

export function getValidPositionsForUnit(unit: OrgGroupUnit): OrgPosition[] {
  if (unit === 'PIMPINAN') return ORG_LEADERSHIP_POSITIONS;
  if (unit === 'CADANGAN KEAHLIAN') return ORG_SPECIALIST_POSITIONS;
  if (unit === 'KARYAWAN MULTITALENTA') return ORG_MULTITALENT_POSITIONS;
  return ORG_OPERATIONAL_POSITIONS;
}

export type OrgSkillLevel = 1 | 2 | 3 | 4 | 5;

export const ORG_SKILL_LABELS: Record<OrgSkillLevel, string> = {
  1: 'Level 1 — Pemula / Dasar',
  2: 'Level 2 — Terbimbing',
  3: 'Level 3 — Mandiri / Standar',
  4: 'Level 4 — Mahir',
  5: 'Level 5 — Ahli / Master',
};

export const MAX_SUPERVISOR = 1;
export const MAX_SEKRETARIS = 1;
export const MAX_ADMIN_STATISTIK = 3;
export const MAX_CADANGAN_KEAHLIAN = 1;
export const MAX_EMPLOYEES_PER_GROUP = 20;

export interface OrgMember {
  id?: string;
  organizationId: typeof ORG_ID;
  fullName: string;
  idCardNumber: string;
  groupUnit: OrgGroupUnit;
  position: OrgPosition;
  skillLevel: OrgSkillLevel;
  photoUrl?: string;
  notes?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function generateDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${Date.now()}_${rand}`;
}

export function formatCodeNumber(prefix: string): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${y}${m}${day}-${seq}`;
}
