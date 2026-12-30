import type { OrgMember, UserRole } from '../types/qmgp';

export const EMPLOYEE_EMAIL_DOMAIN = 'qmgp.ttri.internal';
export const EMPLOYEE_DOC_PREFIX = 'emp_';

export const INTERNAL_EMPLOYEE_EMAIL_RE = /^emp_[a-z0-9_-]{2,40}@qmgp\.ttri\.internal$/;
export const EMPLOYEE_DOC_ID_RE = /^emp_[a-z0-9_-]{2,40}$/;

/**
 * Normalizes a human-entered Employee ID Card number into a safe lowercase key.
 * Example: "8812345" -> "8812345", "QM 001/A" -> "qm_001_a"
 */
export function normalizeEmployeeIdKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

/**
 * Returns the Firestore document ID inside `employee_auth_directory`
 * matching the local-part of the internal synthetic email.
 */
export function getEmployeeAuthDocId(rawEmployeeId: string): string {
  const key = normalizeEmployeeIdKey(rawEmployeeId);
  if (key.length < 2) return '';
  return `${EMPLOYEE_DOC_PREFIX}${key}`;
}

export function employeeDocIdToEmail(employeeDocId: string): string {
  return `${employeeDocId}@${EMPLOYEE_EMAIL_DOMAIN}`;
}

export function employeeIdToEmail(rawEmployeeId: string): {
  employeeKey: string;
  employeeDocId: string;
  email: string;
} | null {
  const employeeKey = normalizeEmployeeIdKey(rawEmployeeId);
  if (employeeKey.length < 2) return null;
  const employeeDocId = `${EMPLOYEE_DOC_PREFIX}${employeeKey}`;
  if (!EMPLOYEE_DOC_ID_RE.test(employeeDocId)) return null;
  return {
    employeeKey,
    employeeDocId,
    email: employeeDocIdToEmail(employeeDocId),
  };
}

export function isInternalEmployeeEmail(email?: string | null): boolean {
  if (!email) return false;
  return INTERNAL_EMPLOYEE_EMAIL_RE.test(email.trim().toLowerCase());
}

export function extractEmployeeDocIdFromEmail(email?: string | null): string | null {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  if (!INTERNAL_EMPLOYEE_EMAIL_RE.test(normalized)) return null;
  return normalized.split('@')[0] || null;
}

/**
 * Maps an organization structure position to the matching app role.
 * Never grants super-admin `Administrator` automatically via Employee ID login
 * (reserved for verified Google Admin); `Admin` and `Admin Statistik` map to
 * `Admin Statistik` which has full operational/statistical feature access.
 */
export function mapOrgPositionToLoginRole(
  position?: OrgMember['position'] | string
): Exclude<UserRole, 'Administrator'> {
  if (position === 'Supervisor') return 'Supervisor';
  if (position === 'Sekretaris') return 'Sekretaris';
  if (position === 'Admin' || position === 'Admin Statistik') return 'Admin Statistik';
  if (position === 'Penanggung Jawab' || position === 'Foreman') return 'Penanggung Jawab';
  if (position === 'Wakil Penanggung Jawab' || position === 'Wakil Foreman') {
    return 'Wakil Penanggung Jawab';
  }
  return 'Penguji Billet';
}
