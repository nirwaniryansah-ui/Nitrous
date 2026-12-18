# Security Specification & Threat Model — PROFIL DIVISI QM-GP

## 1. Data Invariants
1. **Organization Isolation**: Every operational document belongs to `organizationId == 'PT_TTRI_QMGP'`. Unauthenticated or unverified users have zero read/write access.
2. **RBAC Integrity**: Users cannot self-assign `Administrator`, `QM-GP Manager`, `Quality Supervisor`, `Quality Analyst`, or `Auditor` roles on `/users/{userId}` creation or update. Only an existing verified Administrator or bootstrapped admin (`nirwaniryansah@gmail.com`) can change user roles or suspend users.
3. **PII Isolation**: User email, phone, and employee code live strictly under `/users/{userId}/private/info` and are readable/writable only by the owner (`request.auth.uid == userId`) or an Administrator.
4. **Quality Evaluation Authority**: `Quality Inspector` users may create inspections in `PENDING` or `HOLD` status, or save measurement data, while final `OK` / `NG` product evaluation transitions require `Quality Supervisor`, `QM-GP Manager`, or `Administrator` (or authority-matrix-approved role). AI never has direct write credentials to approve products.
5. **Relational & Temporal Integrity**: Every `createdBy`/`inspectorId`/`recordedBy` must match `request.auth.uid` on creation and remain immutable on update. All `createdAt`/`updatedAt` timestamps must equal `request.time`.
6. **Immutable Audit & Approval Trails**: `approval_records` and `activity_logs` are append-only (`allow update, delete: if false`).
7. **Terminal State Locking**: Closed NCRs, Closed CAPAs, Closed Audits, and Obsolete Documents cannot be modified except by an Administrator.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated List Read**: Unauthenticated client queries `inspection_records`.
2. **Unverified Email Spoof**: User with `email: 'nirwaniryansah@gmail.com'` and `email_verified: false` tries to read/write `settings`.
3. **Self-Role Escalation (Create)**: New user creates `/users/{uid}` with `role: 'Administrator'`.
4. **Self-Role Escalation (Update)**: Existing `Quality Inspector` updates `/users/{uid}` changing `role` to `'QM-GP Manager'`.
5. **Cross-User PII Snooping**: `Quality Inspector` reads `/users/{otherUid}/private/info`.
6. **Shadow Ghost Field Injection**: User creates `inspection_records` with extra undocumented field `aiAutoApproved: true`.
7. **Inspector Unauthorized OK Evaluation**: `Quality Inspector` creates or updates an `inspection_records` document directly to `evaluationStatus: 'OK'` without Supervisor/Manager role.
8. **Timestamp Forgery**: User submits `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
9. **ID Poisoning (Oversized ID)**: User attempts to create `/inspection_records/` with a 200-char or symbol-injected ID.
10. **Closed NCR Tampering**: Non-admin tries to update an `ncr_records` document whose `status == 'Closed'`.
11. **Audit Log Deletion/Edit**: Non-admin or Admin tries to delete or modify an `activity_logs` record.
12. **Uncontrolled Document Approval by Inspector**: `Quality Inspector` creates/updates `/documents/{docId}` with `approvalStatus: 'Approved'`.
