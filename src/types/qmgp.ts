export const ORG_ID = 'PT_TTRI_QMGP' as const;
export const DIVISION_CODE = 'QM-GP' as const;

export type UserRole =
  | 'Administrator'
  | 'QM-GP Manager'
  | 'Quality Supervisor'
  | 'Quality Inspector'
  | 'Quality Analyst'
  | 'Auditor';

export const USER_ROLES: UserRole[] = [
  'Administrator',
  'QM-GP Manager',
  'Quality Supervisor',
  'Quality Inspector',
  'Quality Analyst',
  'Auditor',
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
  | 'Inspection delayed'
  | 'Inspection postponed'
  | 'Inspection interrupted'
  | 'No impact';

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

export interface ResolvedDailyTargets {
  bajaExportTotal: number;
  bajaBalokTotal: number;
  bajaBulatTotal: number;
  bajaExportPerGroup: number;
  bajaBalokPerGroup: number;
  bajaBulatPerGroup: number;
  isConfiguredByAdmin: boolean;
}

export function resolveDailyTargets(
  stockpile?: StockpileTarget | null
): ResolvedDailyTargets {
  const bajaExportTotal =
    typeof stockpile?.targetBajaExport === 'number' && stockpile.targetBajaExport >= 0
      ? stockpile.targetBajaExport
      : DAILY_INSPECTION_TARGETS.bajaExport;
  const bajaBalokTotal =
    typeof stockpile?.targetBajaBalok === 'number' && stockpile.targetBajaBalok >= 0
      ? stockpile.targetBajaBalok
      : DAILY_INSPECTION_TARGETS.bajaBalok;
  const bajaBulatTotal =
    typeof stockpile?.targetBajaBulat === 'number' && stockpile.targetBajaBulat >= 0
      ? stockpile.targetBajaBulat
      : DAILY_INSPECTION_TARGETS.bajaBulat;

  const round2 = (v: number) => Math.round(v * 100) / 100;

  return {
    bajaExportTotal,
    bajaBalokTotal,
    bajaBulatTotal,
    bajaExportPerGroup: round2(bajaExportTotal / 3),
    bajaBalokPerGroup: round2(bajaBalokTotal / 3),
    bajaBulatPerGroup: round2(bajaBulatTotal / 3),
    isConfiguredByAdmin:
      typeof stockpile?.targetBajaExport === 'number' ||
      typeof stockpile?.targetBajaBalok === 'number' ||
      typeof stockpile?.targetBajaBulat === 'number',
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

export interface OperationalCondition {
  id?: string;
  organizationId: typeof ORG_ID;
  conditionNumber: string;
  recordedAt: string;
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
  entityType: 'INSPECTION' | 'OPERATIONAL' | 'NCR' | 'AUDIT';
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
  deadline: string;
  effectivenessResult?: string;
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
  updatedBy: string;
  updatedAt?: unknown;
}

export const DEFAULT_BRAND_TITLE = 'PROFIL DIVISI QM-GP';
export const DEFAULT_LOGO_URL = '/assets/aistudio/25_9d63ce08.png';
export const DEFAULT_DASHBOARD_BG_URL = '/bg-imip-slab-1.jpg';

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
  bajaLebarApproverRoles: ['Administrator', 'QM-GP Manager', 'Quality Supervisor'],
  bajaBalokApproverRoles: ['Administrator', 'QM-GP Manager', 'Quality Supervisor'],
  bajaBulatApproverRoles: ['Administrator', 'QM-GP Manager', 'Quality Supervisor'],
  ncrCloserRoles: ['Administrator', 'QM-GP Manager', 'Quality Supervisor'],
  capaApproverRoles: ['Administrator', 'QM-GP Manager', 'Quality Supervisor'],
  documentPublisherRoles: ['Administrator', 'QM-GP Manager', 'Quality Supervisor'],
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

export type OrgGroupUnit = 'PIMPINAN' | 'GRUP A' | 'GRUP B' | 'GRUP C';
export const ORG_GROUP_UNITS: OrgGroupUnit[] = ['PIMPINAN', 'GRUP A', 'GRUP B', 'GRUP C'];
export const ORG_OPERATIONAL_GROUPS: Array<'GRUP A' | 'GRUP B' | 'GRUP C'> = ['GRUP A', 'GRUP B', 'GRUP C'];

export type OrgPosition =
  | 'Supervisor'
  | 'Admin Statistik'
  | 'Foreman'
  | 'Wakil Foreman'
  | 'Penanggung Jawab'
  | 'Wakil Penanggung Jawab'
  | 'Anggota';

export const ORG_LEADERSHIP_POSITIONS: OrgPosition[] = [
  'Supervisor',
  'Admin Statistik',
  'Foreman',
  'Wakil Foreman',
];

export const ORG_OPERATIONAL_POSITIONS: OrgPosition[] = [
  'Penanggung Jawab',
  'Wakil Penanggung Jawab',
  'Anggota',
];

export type OrgSkillLevel = 1 | 2 | 3 | 4 | 5;

export const ORG_SKILL_LABELS: Record<OrgSkillLevel, string> = {
  1: 'Level 1 — Pemula / Dasar',
  2: 'Level 2 — Terbimbing',
  3: 'Level 3 — Mandiri / Standar',
  4: 'Level 4 — Mahir',
  5: 'Level 5 — Ahli / Master',
};

export const MAX_EMPLOYEES_PER_GROUP = 20;
export const MAX_ADMIN_STATISTIK = 3;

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
