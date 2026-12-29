import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const INTERNAL_EMPLOYEE_EMAIL_RE = /^emp_[a-z0-9_-]{2,40}@qmgp\.ttri\.internal$/;
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0464259358';

const adminApp = getApps().length ? getApp() : initializeApp({ projectId: PROJECT_ID });
const adminAuth = getAuth(adminApp);

/**
 * Verifies the caller's Firebase ID token (Bearer header) with zero IAM required.
 * Matches server.ts authorization semantics for verified Google admins and internal Employee ID accounts.
 */
export async function requireFirebaseAuth(req, res) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi diperlukan. Token tidak ditemukan.' });
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return null;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = String(decoded.email || '').toLowerCase();
    const isInternalEmployee =
      decoded.firebase?.sign_in_provider === 'password' &&
      INTERNAL_EMPLOYEE_EMAIL_RE.test(email);

    if (!decoded.email_verified && !isInternalEmployee) {
      res.status(403).json({ error: 'Email akun belum terverifikasi.' });
      return null;
    }
    return decoded;
  } catch {
    res.status(401).json({ error: 'Sesi login tidak valid atau kedaluwarsa.' });
    return null;
  }
}
