import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  employeeIdToEmail,
  extractEmployeeDocIdFromEmail,
  isInternalEmployeeEmail,
  normalizeEmployeeIdKey,
} from '../lib/employeeAuth';
import { registerAutoTranslateTokenProvider } from '../lib/autoTranslate';
import {
  DEFAULT_NEW_USER_ROLE,
  DIVISION_CODE,
  ORG_ID,
  normalizeUserRole,
  type OrgMember,
  type UserPrivateInfo,
  type UserProfile,
  type UserRole,
} from '../types/qmgp';

export interface RolePermissions {
  canViewDashboard: boolean;
  canCreateInspection: boolean;
  canEvaluateInspection: boolean;
  canSubmitDailyDefect: boolean;
  canVerifyDefectH: boolean;
  canVerifyDefectML: boolean;
  canRecordOperational: boolean;
  canCreateNcr: boolean;
  canCloseNcr: boolean;
  canManageCapa: boolean;
  canApproveCapa: boolean;
  canManageAudit: boolean;
  canPublishDocuments: boolean;
  canUseAiAssistant: boolean;
  canExportReports: boolean;
  canManageUsers: boolean;
  canManageSettings: boolean;
  canViewActivityLogs: boolean;
  canDeleteRecords: boolean;
}

export function getPermissionsForRole(role: UserRole | string | null): RolePermissions {
  if (!role) {
    return {
      canViewDashboard: false,
      canCreateInspection: false,
      canEvaluateInspection: false,
      canSubmitDailyDefect: false,
      canVerifyDefectH: false,
      canVerifyDefectML: false,
      canRecordOperational: false,
      canCreateNcr: false,
      canCloseNcr: false,
      canManageCapa: false,
      canApproveCapa: false,
      canManageAudit: false,
      canPublishDocuments: false,
      canUseAiAssistant: false,
      canExportReports: false,
      canManageUsers: false,
      canManageSettings: false,
      canViewActivityLogs: false,
      canDeleteRecords: false,
    };
  }

  const normalized = normalizeUserRole(role);
  switch (normalized) {
    case 'Administrator':
    case 'Admin Statistik':
      return {
        canViewDashboard: true,
        canCreateInspection: true,
        canEvaluateInspection: true,
        canSubmitDailyDefect: true,
        canVerifyDefectH: true,
        canVerifyDefectML: true,
        canRecordOperational: true,
        canCreateNcr: true,
        canCloseNcr: true,
        canManageCapa: true,
        canApproveCapa: true,
        canManageAudit: true,
        canPublishDocuments: true,
        canUseAiAssistant: true,
        canExportReports: true,
        canManageUsers: true,
        canManageSettings: true,
        canViewActivityLogs: true,
        canDeleteRecords: true,
      };
    case 'Sekretaris':
      return {
        canViewDashboard: true,
        canCreateInspection: false,
        canEvaluateInspection: false,
        canSubmitDailyDefect: true,
        canVerifyDefectH: false,
        canVerifyDefectML: false,
        canRecordOperational: false,
        canCreateNcr: false,
        canCloseNcr: false,
        canManageCapa: false,
        canApproveCapa: false,
        canManageAudit: false,
        canPublishDocuments: true,
        canUseAiAssistant: true,
        canExportReports: true,
        canManageUsers: false,
        canManageSettings: false,
        canViewActivityLogs: true,
        canDeleteRecords: false,
      };
    case 'Supervisor':
      return {
        canViewDashboard: true,
        canCreateInspection: false,
        canEvaluateInspection: true,
        canSubmitDailyDefect: true,
        canVerifyDefectH: true,
        canVerifyDefectML: false,
        canRecordOperational: false,
        canCreateNcr: false,
        canCloseNcr: true,
        canManageCapa: false,
        canApproveCapa: true,
        canManageAudit: true,
        canPublishDocuments: true,
        canUseAiAssistant: true,
        canExportReports: true,
        canManageUsers: false,
        canManageSettings: false,
        canViewActivityLogs: true,
        canDeleteRecords: false,
      };
    case 'Penanggung Jawab':
    case 'Wakil Penanggung Jawab':
      return {
        canViewDashboard: true,
        canCreateInspection: true,
        canEvaluateInspection: false,
        canSubmitDailyDefect: true,
        canVerifyDefectH: false,
        canVerifyDefectML: true,
        canRecordOperational: true,
        canCreateNcr: true,
        canCloseNcr: false,
        canManageCapa: true,
        canApproveCapa: false,
        canManageAudit: false,
        canPublishDocuments: false,
        canUseAiAssistant: true,
        canExportReports: true,
        canManageUsers: false,
        canManageSettings: false,
        canViewActivityLogs: false,
        canDeleteRecords: false,
      };
    case 'Penguji Billet':
    default:
      return {
        canViewDashboard: true,
        canCreateInspection: false,
        canEvaluateInspection: false,
        canSubmitDailyDefect: true,
        canVerifyDefectH: false,
        canVerifyDefectML: false,
        canRecordOperational: false,
        canCreateNcr: false,
        canCloseNcr: false,
        canManageCapa: false,
        canApproveCapa: false,
        canManageAudit: false,
        canPublishDocuments: false,
        canUseAiAssistant: true,
        canExportReports: true,
        canManageUsers: false,
        canManageSettings: false,
        canViewActivityLogs: false,
        canDeleteRecords: false,
      };
  }
}

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  permissions: RolePermissions;
  authError: string | null;
  isEmployeeAccount: boolean;
  clearAuthError: () => void;
  signInWithEmployeeId: (employeeId: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  changeEmployeePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getIdToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAPPED_ADMIN_EMAIL = 'nirwaniryansah@gmail.com';
const SAFE_EMPLOYEE_ROLES = new Set<UserRole>([
  'Penguji Billet',
  'Penanggung Jawab',
  'Wakil Penanggung Jawab',
  'Sekretaris',
  'Supervisor',
  'Admin Statistik',
]);

async function verifyInitialPasscodeOnServer(password: string): Promise<void> {
  const res = await fetch('/api/auth/verify-initial-passcode', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  // On static deployments where the backend endpoint is not yet deployed,
  // fall back to first-time claim via Firebase Auth (still gated by employee_auth_directory & Firestore rules).
  if (res.status === 404) {
    return;
  }
  const rawBody = await res.text();
  let json: any = null;
  if (rawBody) {
    try {
      json = JSON.parse(rawBody);
    } catch {
      json = null;
    }
  }
  if (!res.ok) {
    throw new Error(
      json?.error ||
        `Gagal memverifikasi sandi awal (HTTP ${res.status}). Silakan coba lagi.`
    );
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const hydrateEmployeeMemberDetails = async (
    uid: string,
    employeeKey: string,
    currentDisplayName: string
  ): Promise<{ displayName: string; employeeCode?: string }> => {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'org_members'),
          where('organizationId', '==', ORG_ID),
          limit(150)
        )
      );
      const matched = snap.docs
        .map((d) => d.data() as OrgMember)
        .find((m) => normalizeEmployeeIdKey(m.idCardNumber) === employeeKey);

      if (!matched) {
        return { displayName: currentDisplayName };
      }

      const nextName = matched.fullName.trim().slice(0, 120);
      if (nextName && nextName !== currentDisplayName) {
        await updateDoc(doc(db, 'users', uid), {
          displayName: nextName,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return {
        displayName: nextName || currentDisplayName,
        employeeCode: matched.idCardNumber.trim().slice(0, 40),
      };
    } catch {
      return { displayName: currentDisplayName };
    }
  };

  const loadOrCreateUserProfile = async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    const publicRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    const isEmployeeLogin = isInternalEmployeeEmail(firebaseUser.email);

    try {
      let employeeDefaultRole: UserRole = DEFAULT_NEW_USER_ROLE;
      let employeeKey = '';

      if (isEmployeeLogin) {
        const employeeDocId = extractEmployeeDocIdFromEmail(firebaseUser.email);
        if (!employeeDocId) {
          await firebaseSignOut(auth);
          setAuthError('Format ID Karyawan tidak valid.');
          return;
        }

        const dirRef = doc(db, 'employee_auth_directory', employeeDocId);
        const dirSnap = await getDoc(dirRef);
        if (!dirSnap.exists()) {
          await firebaseSignOut(auth);
          setAuthError(
            'ID Karyawan belum terdaftar di database. Hubungi Admin untuk menyinkronkan data karyawan.'
          );
          return;
        }

        const dirData = dirSnap.data();
        if (dirData.status !== 'Active') {
          await firebaseSignOut(auth);
          setAuthError('Akses login untuk ID Karyawan ini sedang dinonaktifkan oleh Admin.');
          return;
        }

        employeeKey = String(dirData.employeeKey || employeeDocId.replace(/^emp_/, ''));
        const candidateRole = normalizeUserRole(String(dirData.defaultRole || ''));
        employeeDefaultRole = SAFE_EMPLOYEE_ROLES.has(candidateRole)
          ? candidateRole
          : 'Penguji Billet';

        if (!dirData.claimed) {
          await updateDoc(dirRef, {
            claimed: true,
            claimedByUid: uid,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      const isBootAdmin =
        !isEmployeeLogin &&
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
        firebaseUser.emailVerified;

      const publicSnap = await getDoc(publicRef);
      let resolvedProfile: UserProfile;

      if (!publicSnap.exists()) {
        const newProfile: UserProfile = {
          uid,
          displayName: isEmployeeLogin
            ? `ID ${employeeKey.toUpperCase()}`.slice(0, 120)
            : firebaseUser.displayName?.trim() ||
              firebaseUser.email?.split('@')[0] ||
              'Personel QM-GP',
          role: isBootAdmin
            ? 'Administrator'
            : isEmployeeLogin
            ? employeeDefaultRole
            : DEFAULT_NEW_USER_ROLE,
          division: DIVISION_CODE,
          status: 'Active',
        };
        await setDoc(publicRef, {
          ...newProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        resolvedProfile = newProfile;
      } else {
        const existingData = publicSnap.data() as UserProfile;
        if (
          isBootAdmin &&
          (existingData.role !== 'Administrator' || existingData.status !== 'Active')
        ) {
          await updateDoc(publicRef, {
            role: 'Administrator',
            status: 'Active',
            updatedAt: serverTimestamp(),
          });
          resolvedProfile = {
            ...existingData,
            role: 'Administrator',
            status: 'Active',
          };
        } else if (
          isEmployeeLogin &&
          existingData.role !== 'Administrator' &&
          employeeDefaultRole !== existingData.role &&
          SAFE_EMPLOYEE_ROLES.has(employeeDefaultRole)
        ) {
          // Keep users/{uid}.role strictly synced with employee_auth_directory.defaultRole
          // (fixes stale roles like 'Admin', 'Penguji Billet', or promoted positions)
          try {
            await updateDoc(publicRef, {
              role: employeeDefaultRole,
              updatedAt: serverTimestamp(),
            });
            resolvedProfile = {
              ...existingData,
              role: employeeDefaultRole,
            };
          } catch {
            resolvedProfile = {
              ...existingData,
              role: normalizeUserRole(existingData.role),
            };
          }
        } else {
          resolvedProfile = {
            ...existingData,
            role: normalizeUserRole(existingData.role),
          };
        }
      }

      if (resolvedProfile.status !== 'Active') {
        await firebaseSignOut(auth);
        setAuthError('Akun Anda sedang dinonaktifkan. Hubungi Administrator Divisi QM-GP.');
        return;
      }

      let resolvedEmployeeCode: string | undefined;
      if (isEmployeeLogin && employeeKey) {
        const hydrated = await hydrateEmployeeMemberDetails(
          uid,
          employeeKey,
          resolvedProfile.displayName
        );
        resolvedProfile = {
          ...resolvedProfile,
          displayName: hydrated.displayName,
        };
        resolvedEmployeeCode = hydrated.employeeCode || employeeKey.toUpperCase();
      }

      const privateSnap = await getDoc(privateRef);
      let resolvedPrivate: UserPrivateInfo;
      if (!privateSnap.exists()) {
        const newPrivate: UserPrivateInfo = {
          uid,
          email: firebaseUser.email || '',
          ...(resolvedEmployeeCode ? { employeeCode: resolvedEmployeeCode } : {}),
        };
        await setDoc(privateRef, {
          ...newPrivate,
          updatedAt: serverTimestamp(),
        });
        resolvedPrivate = newPrivate;
      } else {
        const existingPrivate = privateSnap.data() as UserPrivateInfo;
        if (
          resolvedEmployeeCode &&
          existingPrivate.employeeCode !== resolvedEmployeeCode
        ) {
          await updateDoc(privateRef, {
            employeeCode: resolvedEmployeeCode,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          resolvedPrivate = {
            ...existingPrivate,
            employeeCode: resolvedEmployeeCode,
          };
        } else {
          resolvedPrivate = existingPrivate;
        }
      }

      setProfile(resolvedProfile);
      setPrivateInfo(resolvedPrivate);
      setAuthError(null);
    } catch (error) {
      setAuthError('Gagal memuat profil pengguna dari basis data.');
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  };

  const formatGoogleAuthError = (error: any): string => {
    const code = error?.code || '';
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      return host
        ? `Domain "${host}" belum diizinkan pada Firebase Authentication. Tambahkan domain tersebut di Firebase Console (Authentication → Settings → Authorized domains), lalu muat ulang halaman.`
        : 'Domain aplikasi ini belum diizinkan pada Firebase Authentication. Tambahkan domain di Firebase Console (Authentication → Settings → Authorized domains).';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Proses login dibatalkan oleh pengguna.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Koneksi internet bermasalah saat menghubungi layanan login Google. Periksa jaringan lalu coba lagi.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Metode login Google belum aktif pada Firebase Authentication proyek ini.';
    }
    return error?.message || 'Gagal masuk dengan akun Google.';
  };

  const formatEmployeeAuthError = (error: any): string => {
    const code = error?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Metode login Email/Password belum diaktifkan pada Firebase Console (Authentication → Sign-in method → Email/Password). Hubungi Admin untuk mengaktifkannya.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-email'
    ) {
      return 'ID Karyawan atau sandi salah.';
    }
    if (code === 'auth/weak-password') {
      return 'Sandi terlalu lemah. Gunakan minimal 6 karakter.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Terlalu banyak percobaan login yang gagal. Silakan tunggu beberapa menit lalu coba lagi.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Koneksi internet bermasalah. Periksa jaringan lalu coba lagi.';
    }
    return error?.message || 'Gagal masuk dengan ID Karyawan.';
  };

  useEffect(() => {
    getRedirectResult(auth).catch((error: any) => {
      if (error?.code && error.code !== 'auth/popup-closed-by-user') {
        setAuthError(formatGoogleAuthError(error));
      }
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const isEmployeeLogin = isInternalEmployeeEmail(firebaseUser.email);
        if (!isEmployeeLogin && !firebaseUser.emailVerified) {
          setAuthError('Email akun Google Anda belum terverifikasi.');
          setProfile(null);
          setPrivateInfo(null);
          setAuthReady(true);
          return;
        }
        try {
          await loadOrCreateUserProfile(firebaseUser);
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setPrivateInfo(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    registerAutoTranslateTokenProvider(user ? () => user.getIdToken() : null);
    return () => {
      registerAutoTranslateTokenProvider(null);
    };
  }, [user]);

  const signInWithEmployeeId = async (rawEmployeeId: string, rawPassword: string) => {
    setAuthError(null);
    const mapped = employeeIdToEmail(rawEmployeeId);
    if (!mapped) {
      setAuthError('Masukkan ID Karyawan yang valid (minimal 2 karakter huruf/angka).');
      return;
    }
    const password = rawPassword.trim();
    if (password.length < 6) {
      setAuthError('Sandi minimal terdiri dari 6 karakter.');
      return;
    }

    try {
      // 1. Verify employee ID exists in non-PII allowlist directory (exact single-doc get)
      const dirSnap = await getDoc(doc(db, 'employee_auth_directory', mapped.employeeDocId));
      if (!dirSnap.exists()) {
        setAuthError(
          'ID Karyawan belum terdaftar di database. Hubungi Admin untuk menyinkronkan daftar karyawan.'
        );
        return;
      }
      const dirData = dirSnap.data();
      if (dirData.status !== 'Active') {
        setAuthError('Akses login untuk ID Karyawan ini sedang dinonaktifkan oleh Admin.');
        return;
      }

      // 2. Attempt normal sign-in first
      try {
        await signInWithEmailAndPassword(auth, mapped.email, password);
        return;
      } catch (signInErr: any) {
        const code = signInErr?.code || '';
        if (code === 'auth/operation-not-allowed') {
          setAuthError(formatEmployeeAuthError(signInErr));
          return;
        }
        const maybeUncreated =
          code === 'auth/user-not-found' || code === 'auth/invalid-credential';
        if (!maybeUncreated || dirData.claimed === true) {
          setAuthError(formatEmployeeAuthError(signInErr));
          return;
        }
      }

      // 3. First-time activation for registered, unclaimed Employee ID
      await verifyInitialPasscodeOnServer(password);
      try {
        await createUserWithEmailAndPassword(auth, mapped.email, password);
      } catch (createErr: any) {
        if (createErr?.code === 'auth/email-already-in-use') {
          setAuthError('ID Karyawan atau sandi salah.');
          return;
        }
        setAuthError(formatEmployeeAuthError(createErr));
      }
    } catch (error: any) {
      setAuthError(formatEmployeeAuthError(error));
    }
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (
        error?.code === 'auth/popup-blocked' ||
        error?.code === 'auth/operation-not-supported-in-this-browser'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
        } catch (redirectErr: any) {
          setAuthError(formatGoogleAuthError(redirectErr));
        }
      } else {
        setAuthError(formatGoogleAuthError(error));
      }
    }
  };

  const changeEmployeePassword = async (newPassword: string) => {
    const trimmed = newPassword.trim();
    if (trimmed.length < 6) {
      throw new Error('Sandi baru minimal terdiri dari 6 karakter.');
    }
    if (!auth.currentUser || !isInternalEmployeeEmail(auth.currentUser.email)) {
      throw new Error('Perubahan sandi hanya tersedia untuk akun login ID Karyawan.');
    }
    try {
      await updatePassword(auth.currentUser, trimmed);
    } catch (err: any) {
      if (err?.code === 'auth/requires-recent-login') {
        throw new Error('Demi keamanan, silakan keluar lalu masuk kembali sebelum mengganti sandi.');
      }
      throw new Error(formatEmployeeAuthError(err));
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setPrivateInfo(null);
  };

  const refreshProfile = async () => {
    if (auth.currentUser) {
      await loadOrCreateUserProfile(auth.currentUser);
    }
  };

  const getIdToken = async (): Promise<string> => {
    if (!auth.currentUser) {
      throw new Error('Pengguna belum masuk.');
    }
    return auth.currentUser.getIdToken();
  };

  const permissions = useMemo(
    () => getPermissionsForRole(profile?.status === 'Active' ? profile.role : null),
    [profile]
  );

  const isEmployeeAccount = useMemo(
    () => isInternalEmployeeEmail(user?.email),
    [user?.email]
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        privateInfo,
        permissions,
        authError,
        isEmployeeAccount,
        clearAuthError: () => setAuthError(null),
        signInWithEmployeeId,
        signInWithGoogle,
        changeEmployeePassword,
        signOut,
        refreshProfile,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}
