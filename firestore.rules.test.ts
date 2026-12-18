/**
 * Phase 0: Security Rules Assertion Matrix ("Dirty Dozen" Payloads)
 * Verifies that all 12 adversarial payloads against Identity, Integrity,
 * PII Isolation, and State Locking are denied by firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated List Read',
    collection: 'inspection_records',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Unauthenticated client attempts to list inspection records.'
  },
  {
    id: 2,
    name: 'Unverified Email Spoof',
    collection: 'settings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Auth token claims admin email with email_verified: false.'
  },
  {
    id: 3,
    name: 'Self-Role Escalation on Create',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'New non-admin user attempts to create profile with role: Administrator.'
  },
  {
    id: 4,
    name: 'Self-Role Escalation on Update',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Quality Inspector attempts to update own role to QM-GP Manager.'
  },
  {
    id: 5,
    name: 'Cross-User PII Snooping',
    collection: 'users/otherUid/private',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin user attempts to read another user private PII info doc.'
  },
  {
    id: 6,
    name: 'Shadow Ghost Field Injection',
    collection: 'inspection_records',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Payload includes undocumented shadow field aiAutoApproved: true.'
  },
  {
    id: 7,
    name: 'Inspector Unauthorized OK Evaluation',
    collection: 'inspection_records',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Quality Inspector attempts to set evaluationStatus: OK directly.'
  },
  {
    id: 8,
    name: 'Client Timestamp Forgery',
    collection: 'inspection_records',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Payload supplies backdated createdAt timestamp instead of server request.time.'
  },
  {
    id: 9,
    name: 'Document ID Poisoning',
    collection: 'inspection_records',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Document ID exceeds 128 characters or contains disallowed symbols.'
  },
  {
    id: 10,
    name: 'Closed NCR Terminal State Tampering',
    collection: 'ncr_records',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin attempts to modify an NCR whose status is Closed.'
  },
  {
    id: 11,
    name: 'Immutable Activity Log Deletion',
    collection: 'activity_logs',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    description: 'Any user attempts to delete an audit trail entry.'
  },
  {
    id: 12,
    name: 'Inspector Controlled Document Approval',
    collection: 'documents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Quality Inspector attempts to publish an Approved SOP document.'
  }
];
