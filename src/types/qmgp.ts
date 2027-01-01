export const ORG_ID = 'PT_TTRI_QMGP' as const;
export const DIVISION_CODE = 'QM-GP' as const;

export type UserRole =
  | 'Administrator'
  | 'Admin Statistik'
  | 'Sekretaris'
  | 'Supervisor'
  | 'Penanggung Jawab'
  | 'Wakil Penanggung Jawab'
  | 'Penguji Billet';

export const USER_ROLES: UserRole[] = [
  'Administrator',
  'Admin Statistik',
  'Sekretaris',
  'Supervisor',
  'Penanggung Jawab',
  'Wakil Penanggung Jawab',
  'Penguji Billet',
];

export const DEFAULT_NEW_USER_ROLE: UserRole = 'Penguji Billet';

export function normalizeUserRole(raw?: string | null): UserRole {
  if (raw === 'Administrator') return 'Administrator';
  if (raw === 'Admin Statistik' || raw === 'Admin') return 'Admin Statistik';
  if (raw === 'Sekretaris') return 'Sekretaris';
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
    titleId: 'Administrator (Super Admin Google)',
    titleZh: '系统超级管理员（Google）',
    descId:
      'Akses penuh tertinggi melalui akun Google terverifikasi: mengelola peran Administrator, hapus akun, target stockpile, pengaturan sistem, struktur organisasi, serta mengisi & mengevaluasi semua laporan.',
    descZh:
      '通过已验证 Google 账号享有最高权限：可管理管理员角色、删除账号、配置目标与系统设置、维护组织架构，并可填报与审批全部报告。',
    canFillForms: true,
  },
  {
    role: 'Admin Statistik',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    titleId: 'Admin / Admin Statistik (Akses Operasional Penuh)',
    titleZh: '统计/数据管理员（完整业务权限）',
    descId:
      'Login dengan ID Karyawan. Mengakses seluruh fitur operasional & statistik: Target Stockpile Harian, Master Produk, Struktur Organisasi, Galeri/Mading/Video K3, Pusat Dokumen, SCORE, Inspeksi, Operasi Harian, Prestasi/Pelanggaran, CAPA, Laporan, AI, Log Aktivitas, dan sinkronisasi ID Karyawan.',
    descZh:
      '使用员工工号登录，拥有全部业务与统计权限：每日料场目标、产品主数据、组织架构、相册/展示板/安全视频、文件中心、SCORE、检验与运行、奖惩/CAPA、报表、AI、日志及工号同步。',
    canFillForms: true,
  },
  {
    role: 'Sekretaris',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    titleId: 'Sekretaris (Administrasi, Dokumen & SCORE)',
    titleZh: '秘书（行政、文件与 SCORE 管理）',
    descId:
      'Login dengan ID Karyawan. Mengelola Pusat Dokumen Divisi (unggah, edit, revisi, ajukan review), Dokumen Mutu, Struktur Organisasi, Mading Digital, dokumentasi SCORE, Laporan & Analitik (PDF/Excel/PPTX), Log Aktivitas, dan AI Assistant.',
    descZh:
      '使用员工工号登录，负责管理部门文件中心（上传、编辑、修订、提交审核）、受控文件、组织架构、展示板、SCORE 记录、报表导出（PDF/Excel/PPTX）、活动日志及 AI 助手。',
    canFillForms: true,
  },
  {
    role: 'Supervisor',
    badgeClass: 'bg-sky-50 text-[#2563A6] border-sky-200',
    titleId: 'Supervisor (Pengawas & Evaluasi)',
    titleZh: '主管（监督与评估）',
    descId:
      'Login dengan ID Karyawan. Memantau dashboard, laporan & analitik, log aktivitas, dokumen mutu/GM-GP (Approver), struktur organisasi, mading, serta memverifikasi/mengevaluasi hasil inspeksi (OK/NG/HOLD), penutupan pelanggaran, dan efektivitas CAPA.',
    descZh:
      '使用员工工号登录，负责查看看板、报表分析、活动日志、文件审批、组织架构与展示板，并执行检验评估（OK/NG/HOLD）、违规结案与 CAPA 有效性审批。',
    canFillForms: false,
  },
  {
    role: 'Penanggung Jawab',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    titleId: 'Penanggung Jawab (Input & Pelaporan)',
    titleZh: '负责人（数据填报）',
    descId:
      'Login dengan ID Karyawan. Berwenang mengisi dan mengirim Laporan Pelanggaran, Catatan Prestasi, Evaluasi Tindak Lanjut (CAPA), Inspeksi Kualitas Harian, Catat Kondisi Operasi Harian, serta dokumentasi SCORE.',
    descZh:
      '使用员工工号登录，有权填写并提交违规报告、表彰记录、整改跟进评估 (CAPA)、每日质量检验、每日运行状况记录及 SCORE 改善项目。',
    canFillForms: true,
  },
  {
    role: 'Wakil Penanggung Jawab',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    titleId: 'Wakil Penanggung Jawab (Pendamping Input)',
    titleZh: '副负责人（协同填报）',
    descId:
      'Login dengan ID Karyawan. Mendampingi Penanggung Jawab dalam mengisi dan mengirim Laporan Pelanggaran, Catatan Prestasi, Evaluasi Tindak Lanjut (CAPA), Inspeksi Kualitas Harian, Catat Kondisi Operasi Harian, serta dokumentasi SCORE.',
    descZh:
      '使用员工工号登录，协助负责人填写并提交违规报告、表彰记录、整改跟进评估 (CAPA)、每日质量检验、每日运行状况记录及 SCORE 改善项目。',
    canFillForms: true,
  },
  {
    role: 'Penguji Billet',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    titleId: 'Penguji Billet (Peran Bawaan / Lihat Saja)',
    titleZh: '钢坯检验员（默认角色 / 只读浏览）',
    descId:
      'Peran bawaan untuk anggota operasional lainnya. Dapat melihat profil divisi, struktur organisasi, dokumen terbit, galeri/screen saver, AI Assistant, dan laporan analitik hingga hak akses ditingkatkan oleh Administrator.',
    descZh:
      '其他成员的默认角色。可浏览部门概览、组织架构、已发布文件、相册屏保、AI 助手与报表分析；在管理员升级权限前不可修改数据。',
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
  storageProvider?: 'firebase-storage' | 'inline-cloud' | 'firestore-chunks' | 'external-link' | 'none';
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
  if (role === 'Administrator' || role === 'Admin Statistik') return 'Administrator';
  if (role === 'Supervisor') return 'Approver';
  if (role === 'Sekretaris') return 'Pengelola Dokumen';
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

export type DefectSeverityLevel = 'H' | 'M' | 'L';
export type DefectKind = 'Cacat Bentuk' | 'Cacat Permukaan';

export const DEFECT_KINDS: DefectKind[] = ['Cacat Bentuk', 'Cacat Permukaan'];
export const MAX_DEFECTS_PER_LEVEL = 10;

export interface DefectItemSnapshot {
  id: string;
  level: DefectSeverityLevel;
  date: string;
  location: string;
  inspectorName: string;
  steelCode?: string;
  defectKind: DefectKind;
  description: string;
  photoId?: string;
}

export interface DailyDefectEntry {
  id?: string;
  organizationId: typeof ORG_ID;
  defectNumber: string;
  level: DefectSeverityLevel; // H = Parah (wajib verifikasi Supervisor), M = Sedang, L = Ringan/Menengah (wajib verifikasi PJ / Wakil PJ)
  date: string;
  location: string;
  inspectorName: string;
  steelCode?: string;
  defectKind: DefectKind;
  description: string;
  photoId?: string;
  photoUrl?: string;
  photoFileName?: string;
  inspectionId?: string;
  inspectionNumber?: string;
  groupUnit?: InspectionGroupUnit;
  shift?: WorkShift;
  verified: boolean;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedByRole?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/**
 * Extracts a leading defect code from the front of a defect description.
 * Example: "D19 H NW ABCGHI 4C TC" -> "D19"
 * Requires both letters and digits so plain words like "Retak permukaan" return null.
 */
export function extractDefectIdFromDescription(description?: string | null): string | null {
  const cleaned = String(description || '')
    .trim()
    .replace(/^[\s•*\-[\](){}]+/, '');
  if (!cleaned) return null;
  const firstToken = cleaned.split(/[\s,;:|]+/)[0] || '';
  const token = firstToken.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
  if (token.length < 2 || token.length > 24) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9/_-]*$/.test(token)) return null;
  if (!/[A-Za-z]/.test(token) || !/\d/.test(token)) return null;
  return token.toUpperCase();
}

/**
 * Resolves the display Defect ID, preferring the leading code in description
 * so both new and legacy records immediately show e.g. "D19".
 */
export function resolveDisplayDefectId(entry: {
  defectNumber?: string;
  description?: string;
}): string {
  return extractDefectIdFromDescription(entry.description) || entry.defectNumber || '-';
}

export interface DefectSummaryData {
  tingkatParah: number;
  keteranganParah?: string;
  parahPhotoIds?: string[];
  tingkatSedang: number;
  keteranganSedang?: string;
  sedangPhotoIds?: string[];
  tingkatMenengah: number;
  keteranganMenengah?: string;
  menengahPhotoIds?: string[];
  items?: DefectItemSnapshot[];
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
  noticeDetail?: string;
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
  noticeDetail: string;
  imageUrl: string;
}> = [
  {
    title: 'Kebersamaan Tim Divisi QM-GP',
    caption: 'Solidaritas dan semangat kerja sama seluruh karyawan Divisi QM-GP dalam menjaga mutu.',
    noticeDetail:
      'Pemberitahuan Budaya Tim: Kebersamaan dan komunikasi lintas grup (Grup A, B, dan C) menjadi fondasi utama keberhasilan pemeriksaan kualitas di Divisi QM-GP PT. TTRI. Seluruh personel diharapkan saling mendukung saat pergantian shift, menjaga etika kerja, serta memastikan informasi temuan lapangan tersampaikan secara jelas dan akurat.',
    imageUrl: '/collage-preset-5.jpg',
  },
  {
    title: 'Apresiasi Karyawan Berprestasi QM-GP',
    caption: 'Penghargaan atas dedikasi, disiplin, dan pencapaian kinerja unggul karyawan terbaik.',
    noticeDetail:
      'Pemberitahuan Penghargaan & Motivasi: Divisi QM-GP memberikan apresiasi resmi kepada karyawan yang menunjukkan konsistensi disiplin kerja, kepatuhan K3, serta ketelitian tinggi dalam inspeksi kualitas baja. Program evaluasi kinerja dilakukan secara berkala untuk mendorong seluruh anggota tim mencapai target operasional dengan integritas penuh.',
    imageUrl: '/collage-preset-6.jpg',
  },
  {
    title: 'Area Pemeriksaan Slab Baja',
    caption: 'Pengawasan mutu visual dan dimensi slab baja di kawasan PT IMIP.',
    noticeDetail:
      'Pemberitahuan Operasional Area Stockpile: Seluruh kegiatan inspeksi visual permukaan dan pengukuran dimensi slab baja wajib dilakukan di jalur aman dengan APD lengkap. Pastikan area penumpukan tertata rapi, pencatatan hasil penerimaan stockpile terinput sesuai shift yang berjalan, dan setiap kendala lokasi atau crane segera dilaporkan kepada Penanggung Jawab grup.',
    imageUrl: '/bg-imip-slab-1.jpg',
  },
  {
    title: 'Jalur Inspeksi & Pengujian Material',
    caption: 'Pemeriksaan terpadu Baja Lebar, Balok, dan Bulat sesuai standar PT. TTRI.',
    noticeDetail:
      'Pemberitahuan Standar Pemeriksaan Terpadu: Setiap produk Baja Lebar, Baja Balok, dan Baja Bulat harus melalui tahapan pemeriksaan sesuai SOP dan instruksi kerja resmi PT. TTRI. Penguji wajib memeriksa jumlah pemeriksaan secara objektif, memverifikasi kesesuaian spesifikasi sebelum pelepasan material, serta menjaga kelancaran arus jalur inspeksi.',
    imageUrl: '/bg-imip-slab-2.jpg',
  },
  {
    title: 'Koordinasi & Keselamatan Tim QM-GP',
    caption: 'Briefing keselamatan K3 dan sinkronisasi target kerja harian antar grup.',
    noticeDetail:
      'Pemberitahuan Koordinasi & K3 Harian: Sebelum memulai pekerjaan di setiap shift, seluruh grup wajib melaksanakan briefing K3 dan sinkronisasi target pemeriksaan harian. Terapkan prinsip kehati-hatian dan metode Shisa Kanko (Lihat, Tunjuk, Ucapkan) saat berada di sekitar alat berat, crane, serta area lalu lintas material baja.',
    imageUrl: '/collage-preset-3.jpg',
  },
  {
    title: 'Pengendalian Kualitas Produk Baja',
    caption: 'Verifikasi hasil ukur dan dokumentasi mutu sebelum pengiriman.',
    noticeDetail:
      'Pemberitahuan Pengendalian Mutu Akhir: Dokumentasi hasil ukur, foto bukti kondisi lapangan, serta status kelayakan produk wajib diverifikasi dengan teliti sebelum material dikirim ke pelanggan maupun area lanjutan. Jangan pernah menunda pelaporan cacat produk atau mengabaikan deviasi ukuran guna menjaga reputasi mutu PT. TTRI.',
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
  divisionOrigin?: string;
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

export type ScoreSection = 'JENIS' | 'PENGHARGAAN';

export type ScoreJenisCategory =
  | 'perbaikan_teknis'
  | 'resiko_kesehatan'
  | 'resiko_keselamatan'
  | 'manajemen_tetap'
  | 'tanda_penanda'
  | 'perhatian_perempuan'
  | 'sop_visual';

export type ScoreAwardCategory =
  | 'saran_proyek'
  | 'ide_emas'
  | 'perbaikan_unggulan';

export type ScoreSubCategory = ScoreJenisCategory | ScoreAwardCategory;

export type ScoreSubmissionType = 'INDIVIDU' | 'TIM';

export interface ScoreCategoryMeta<T extends string = string> {
  id: T;
  number?: number;
  label: string;
  shortLabel: string;
  zhLabel: string;
  description: string;
  zhDescription: string;
}

export const SCORE_JENIS_CATEGORIES: ScoreCategoryMeta<ScoreJenisCategory>[] = [
  {
    id: 'perbaikan_teknis',
    number: 1,
    label: '1. Jenis Perbaikan Teknis',
    shortLabel: 'Perbaikan Teknis',
    zhLabel: '1. 技术改善类',
    description: 'Inovasi alat bantu, metode kerja, efisiensi proses, dan peningkatan mutu teknis di lapangan.',
    zhDescription: '工具改进、作业方法优化、效率提升及现场技术质量改善。',
  },
  {
    id: 'resiko_kesehatan',
    number: 2,
    label: '2. Jenis Resiko Terhadap Kesehatan',
    shortLabel: 'Resiko Kesehatan',
    zhLabel: '2. 健康风险类',
    description: 'Perbaikan ergonomi, pengurangan paparan debu, kebisingan, panas, serta kenyamanan kerja.',
    zhDescription: '改善人机工学、降低粉尘噪音高温暴露及提升职业健康环境。',
  },
  {
    id: 'resiko_keselamatan',
    number: 3,
    label: '3. Jenis Resiko Terhadap Keselamatan',
    shortLabel: 'Resiko Keselamatan',
    zhLabel: '3. 安全风险类',
    description: 'Mitigasi bahaya K3, pengamanan mesin, jalur evakuasi, dan pencegahan kecelakaan kerja.',
    zhDescription: '安全隐患治理、设备防护、安全通道完善及事故预防改善。',
  },
  {
    id: 'manajemen_tetap',
    number: 4,
    label: '4. Manajemen Tetap',
    shortLabel: 'Manajemen Tetap',
    zhLabel: '4. 定置管理类',
    description: 'Penataan tempat kerja (5S/5R), penempatan alat dan material baku yang terstandar.',
    zhDescription: '现场 5S 整理整顿、工具及物料定置定位标准化管理。',
  },
  {
    id: 'tanda_penanda',
    number: 5,
    label: '5. Jenis Tanda Penanda',
    shortLabel: 'Tanda Penanda',
    zhLabel: '5. 标识标牌类',
    description: 'Pembuatan atau perbaikan rambu keselamatan, label identifikasi material, dan marka lantai.',
    zhDescription: '安全警示标识、物料识别标签及地面划线标识优化。',
  },
  {
    id: 'perhatian_perempuan',
    number: 6,
    label: '6. Perhatian Terhadap Perempuan',
    shortLabel: 'Perhatian Perempuan',
    zhLabel: '6. 女性关怀类',
    description: 'Fasilitas kerja, kenyamanan, keselamatan, dan dukungan khusus bagi pekerja perempuan.',
    zhDescription: '针对女性员工的工作设施改善、安全保障与人文关怀措施。',
  },
  {
    id: 'sop_visual',
    number: 7,
    label: '7. SOP yang Divisualisasikan',
    shortLabel: 'SOP Visual',
    zhLabel: '7. 可视化 SOP 类',
    description: 'Instruksi kerja dan SOP dalam bentuk papan visual, infografis, atau gambar panduan praktis.',
    zhDescription: '将标准作业程序 (SOP) 与作业指导书转化为直观可视化看板。',
  },
];

export const SCORE_AWARD_CATEGORIES: ScoreCategoryMeta<ScoreAwardCategory>[] = [
  {
    id: 'saran_proyek',
    label: 'Penghargaan Saran Proyek',
    shortLabel: 'Saran Proyek',
    zhLabel: '项目建议奖',
    description: 'Apresiasi bagi individu atau tim yang mengusulkan saran perbaikan proyek SCORE yang aplikatif.',
    zhDescription: '表彰提出切实可行 SCORE 改善项目建议的个人或团队。',
  },
  {
    id: 'ide_emas',
    label: 'Penghargaan Ide Emas',
    shortLabel: 'Ide Emas',
    zhLabel: '金点子奖',
    description: 'Penghargaan tertinggi untuk gagasan kreatif bernilai dampak besar bagi mutu, efisiensi, dan K3.',
    zhDescription: '授予在质量、效率与安全方面产生重大价值的创意金点子。',
  },
  {
    id: 'perbaikan_unggulan',
    label: 'Penghargaan Perbaikan Unggulan (Ide Kolektif)',
    shortLabel: 'Perbaikan Unggulan',
    zhLabel: '优秀改善奖（集体创意）',
    description: 'Penghargaan khusus bagi tim kolaboratif atas implementasi perbaikan kolektif terbaik.',
    zhDescription: '表彰团队协作完成最佳集体改善项目的优秀群体。',
  },
];

export interface ScoreParticipant {
  name: string;
  idCardNumber: string;
  groupUnit?: string;
}

export type ScoreProposalStatus =
  | 'SUBMITTED'
  | 'SECRETARY_VERIFIED'
  | 'SECRETARY_REJECTED'
  | 'APPROVED'
  | 'REJECTED';

export interface ScoreRecord {
  id?: string;
  organizationId: typeof ORG_ID;
  section: ScoreSection;
  subCategory: ScoreSubCategory;
  title: string;
  submissionType: ScoreSubmissionType;
  teamName?: string;
  groupUnit?: string;
  participants: ScoreParticipant[];
  participantSummary: string;
  description?: string;
  beforeDescription?: string;
  afterDescription?: string;
  eventDate: string;
  beforePhotoUrl: string;
  afterPhotoUrl: string;
  awardPhotoUrl?: string;
  approvalStatus?: ScoreProposalStatus;
  secretaryVerifiedBy?: string;
  secretaryVerifiedByName?: string;
  secretaryVerifiedAt?: string;
  secretaryNotes?: string;
  approvedBy?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNotes?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function getScoreCategoryMeta(
  section: ScoreSection,
  subCategory: ScoreSubCategory
): ScoreCategoryMeta {
  const pool =
    section === 'JENIS' ? SCORE_JENIS_CATEGORIES : SCORE_AWARD_CATEGORIES;
  return (
    pool.find((c) => c.id === subCategory) || {
      id: subCategory,
      label: subCategory,
      shortLabel: subCategory,
      zhLabel: subCategory,
      description: '',
      zhDescription: '',
    }
  );
}

// --- Monthly Attendance (Absensi Bulanan) in Pusat Dokumen ---

export type AttendanceStatusCode =
  | 'HADIR'
  | 'OFF'
  | 'SPL'
  | 'SD'
  | 'BREAK'
  | 'NEW'
  | 'IZIN'
  | 'CFV'
  | 'CL'
  | 'CT'
  | 'CM'
  | 'HL'
  | 'HLM'
  | 'HM'
  | 'DPP'
  | 'T'
  | 'K'
  // Legacy codes retained for reading older Firestore documents
  | 'SAKIT'
  | 'CFM';

export const ATTENDANCE_STATUS_CODES: AttendanceStatusCode[] = [
  'HADIR',
  'OFF',
  'SPL',
  'SD',
  'BREAK',
  'NEW',
  'IZIN',
  'CFV',
  'CL',
  'CT',
  'CM',
  'HL',
  'HLM',
  'HM',
  'DPP',
  'T',
  'K',
  'SAKIT',
  'CFM',
];

export const ATTENDANCE_SELECT_CODES: Exclude<AttendanceStatusCode, 'HADIR'>[] = [
  'OFF',
  'SPL',
  'SD',
  'BREAK',
  'NEW',
  'IZIN',
  'CFV',
  'CL',
  'CT',
  'CM',
  'HL',
  'HLM',
  'HM',
  'DPP',
  'T',
  'K',
];

export type AttendanceShiftType = 'PAGI' | 'SIANG' | 'MALAM';

export type AttendanceShiftOverride =
  | 'PAGI'
  | 'SIANG'
  | 'MALAM'
  | 'OVERSHIFT_PAGI'
  | 'OVERSHIFT_SIANG'
  | 'OVERSHIFT_OFF';

export type AttendanceGroupUnit = 'GRUP A' | 'GRUP B' | 'GRUP C' | 'REGULER';

export type AttendanceApprovalStatus =
  | 'DRAFT'
  | 'PJ_SUBMITTED'
  | 'ADMIN_VERIFIED'
  | 'ADMIN_REJECTED'
  | 'APPROVED'
  | 'REJECTED';

export interface ManualAttendanceMember {
  id: string;
  fullName: string;
  idCardNumber?: string;
  unitLabel?: string;
}

export interface MonthlyAttendanceDoc {
  id?: string;
  organizationId: typeof ORG_ID;
  yearMonth: string; // e.g. '2026-12' (cycle: 20 Des 2026 - 20 Jan 2027)
  groupUnit: AttendanceGroupUnit;
  cycleOffset: number; // 0 | 1 | 2 rotation shift offset
  // Sparse map keyed by `${memberId}__${YYYY-MM-DD}` -> AttendanceStatusCode
  records: Record<string, AttendanceStatusCode>;
  // Registered org_members explicitly added to this sheet (required for REGULER, extra for GRUP A/B/C)
  includedMemberIds?: string[];
  // Group org_members hidden/removed from this specific month's sheet
  excludedMemberIds?: string[];
  // Manual employees not registered in org_members (e.g. external/cross-division)
  manualMembers?: ManualAttendanceMember[];
  // Custom red dates (tanggal merah) keyed by YYYY-MM-DD -> label
  customRedDates?: Record<string, string>;
  // Auto red dates (Sundays / national holidays) explicitly toggled off
  removedRedDates?: string[];
  // Per-date shift overrides keyed by YYYY-MM-DD -> AttendanceShiftOverride
  shiftOverrides?: Record<string, AttendanceShiftOverride>;
  // Optional Mandarin / short name aliases keyed by memberId
  employeeAliases?: Record<string, string>;
  // Optional notes for the monthly sheet
  notes?: string;
  // Multi-stage approval: DRAFT -> PJ_SUBMITTED (locked) -> ADMIN_VERIFIED (locked) -> APPROVED (final)
  // Rejection at Admin (ADMIN_REJECTED) or Supervisor (REJECTED) automatically unlocks portal for PJ revision.
  approvalStatus?: AttendanceApprovalStatus;
  pjApprovedBy?: string;
  pjApprovedByName?: string;
  pjApprovedByRole?: string;
  pjApprovedAt?: string;
  pjNotes?: string;
  adminVerifiedBy?: string;
  adminVerifiedByName?: string;
  adminVerifiedAt?: string;
  adminNotes?: string;
  approvedBy?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNotes?: string;
  updatedBy: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// --- Pusat Pelatihan (Training Center) inside Pusat Dokumen Divisi ---

export type TrainingMaterialType = 'WORD' | 'EXCEL' | 'PPT' | 'VIDEO' | 'PDF' | 'OTHER';

export const TRAINING_MATERIAL_TYPES: TrainingMaterialType[] = [
  'WORD',
  'EXCEL',
  'PPT',
  'VIDEO',
  'PDF',
];

export type TrainingReportStatus = 'SUBMITTED' | 'VERIFIED' | 'REJECTED';

export interface TrainingMaterial {
  id?: string;
  organizationId: typeof ORG_ID;
  title: string;
  description: string;
  materialType: TrainingMaterialType;
  targetGroups: AttendanceGroupUnit[];
  targetDate: string;
  fileName?: string;
  fileUrl: string;
  storagePath?: string;
  fileSize?: number;
  mimeType?: string;
  storageProvider: 'firebase-storage' | 'inline-cloud' | 'firestore-chunks' | 'external-link';
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrainingReport {
  id?: string;
  organizationId: typeof ORG_ID;
  materialId: string;
  materialTitle: string;
  groupUnit: AttendanceGroupUnit;
  trainingDate: string;
  participantCount: number;
  trainerName: string;
  notes?: string;
  photoUrl: string;
  photoFileName?: string;
  photoUrls?: string[];
  photoFileNames?: string[];
  status: TrainingReportStatus;
  submittedBy: string;
  submittedByName: string;
  submittedByRole: string;
  submittedAt: string;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// --- Weekly Attendance Sign-Off Form (Absensi Lapangan Mingguan) ---

export interface WeeklyAttendanceCellEntry {
  mulai?: string;   // e.g. '08:00' or 'OFF'
  selesai?: string; // e.g. '16:00'
  lembur?: string;  // e.g. '2' (jam lembur)
}

export interface WeeklyAttendanceFormDoc {
  id?: string;
  organizationId: typeof ORG_ID;
  yearMonth: string;         // Active monthly cycle e.g. '2026-12'
  groupUnit: AttendanceGroupUnit;
  startDate: string;         // YYYY-MM-DD
  windowDays: number;        // 7 or 8
  companyLabel: string;      // default 'TTRI'
  departmentLabel: string;   // default 'QUALITY MANAGEMENT 质量管理部'
  divisionLabel: string;     // default 'INSPEKSI BILLET 钢坯检验科'
  periodLabel: string;       // e.g. '2026.12.28-2027.01.04'
  pjSignatureName: string;
  spvSignatureName: string;
  redDateToggles: Record<string, boolean>; // Manual override for printable red column shading
  jobOverrides: Record<string, string>;    // memberId -> custom Jabatan label
  shiftOverrides: Record<string, string>;  // memberId -> custom Shift label
  remarksByMember: Record<string, string>; // memberId -> Keterangan column text
  cells: Record<string, WeeklyAttendanceCellEntry>; // `${memberId}__${YYYY-MM-DD}`
  updatedBy: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// --- Employee Performance / Point Deduction Form (Form Pemotongan Poin Karyawan) ---

export interface EmployeePointFormEntry {
  id: string;
  date: string;        // e.g. '2026/12/27' or '2026-12-27'
  description: string; // Pelanggaran / Bonus kinerja
  points: number;      // Negative for deduction, positive for bonus
}

export interface EmployeePointFormDoc {
  id?: string;
  organizationId: typeof ORG_ID;
  groupUnit: AttendanceGroupUnit;
  employeeId?: string;
  employeeName: string;
  employeeIdCard: string;
  companyLabel: string;       // default 'TTRI'
  positionIdLabel: string;    // e.g. 'PENGUJI BILLET'
  positionZhLabel: string;    // e.g. '钢坯检验员'
  periodStart: string;        // YYYY-MM-DD
  periodEnd: string;          // YYYY-MM-DD
  evaluatorName: string;      // Penanggung Jawab Penilai
  basePoints: number;         // default 100
  showTotalEarned: boolean;   // Whether to show calculated Total Pendapatan Poin or leave blank for print
  entries: EmployeePointFormEntry[];
  updatedBy: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// --- Collective Overtime Form / Surat Perintah Lembur (Form Lembur Kolektif / 批量加班单) ---

export interface CollectiveOvertimeEntry {
  id: string;
  memberId?: string;
  employeeName: string;
  employeeIdCard: string;
  date: string;           // YYYY-MM-DD
  startTime: string;      // e.g. '16:00'
  endTime: string;        // e.g. '17:00'
  durationHours: number;  // e.g. 1
  durationLabel: string;  // e.g. '1 JAM'
  reasonId: string;       // e.g. 'lembur karena banyak pekerjaan'
  reasonZh: string;       // e.g. '业务量较大安排加班'
  source: 'SPL' | 'MANUAL';
}

export interface CollectiveOvertimeFormDoc {
  id?: string;
  organizationId: typeof ORG_ID;
  yearMonth: string;             // Active monthly cycle e.g. '2026-12'
  groupUnit: AttendanceGroupUnit;
  departmentLabel: string;       // e.g. 'Quality Management / Inspeksi Billet\n质量管理部 / 钢坯检验科'
  periodStart: string;           // YYYY-MM-DD
  periodEnd: string;             // YYYY-MM-DD
  excludeRedDates: boolean;      // Default true: non-red-date overtime only
  entries: CollectiveOvertimeEntry[];
  updatedBy: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
