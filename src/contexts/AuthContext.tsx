import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  DIVISION_CODE,
  type UserPrivateInfo,
  type UserProfile,
  type UserRole,
} from '../types/qmgp';

export interface RolePermissions {
  canViewDashboard: boolean;
  canCreateInspection: boolean;
  canEvaluateInspection: boolean;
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

export function getPermissionsForRole(role: UserRole | null): RolePermissions {
  switch (role) {
    case 'Administrator':
      return {
        canViewDashboard: true,
        canCreateInspection: true,
        canEvaluateInspection: true,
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
    case 'QM-GP Manager':
      return {
        canViewDashboard: true,
        canCreateInspection: true,
        canEvaluateInspection: true,
        canRecordOperational: true,
        canCreateNcr: true,
        canCloseNcr: true,
        canManageCapa: true,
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
    case 'Quality Supervisor':
      return {
        canViewDashboard: true,
        canCreateInspection: true,
        canEvaluateInspection: true,
        canRecordOperational: true,
        canCreateNcr: true,
        canCloseNcr: true,
        canManageCapa: true,
        canApproveCapa: true,
        canManageAudit: false,
        canPublishDocuments: true,
        canUseAiAssistant: true,
        canExportReports: true,
        canManageUsers: false,
        canManageSettings: false,
        canViewActivityLogs: true,
        canDeleteRecords: false,
      };
    case 'Quality Inspector':
      return {
        canViewDashboard: true,
        canCreateInspection: true,
        canEvaluateInspection: false,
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
    case 'Quality Analyst':
      return {
        canViewDashboard: true,
        canCreateInspection: false,
        canEvaluateInspection: false,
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
    case 'Auditor':
      return {
        canViewDashboard: true,
        canCreateInspection: false,
        canEvaluateInspection: false,
        canRecordOperational: false,
        canCreateNcr: false,
        canCloseNcr: false,
        canManageCapa: false,
        canApproveCapa: false,
        canManageAudit: true,
        canPublishDocuments: false,
        canUseAiAssistant: true,
        canExportReports: true,
        canManageUsers: false,
        canManageSettings: false,
        canViewActivityLogs: false,
        canDeleteRecords: false,
      };
    default:
      return {
        canViewDashboard: false,
        canCreateInspection: false,
        canEvaluateInspection: false,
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
}

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  permissions: RolePermissions;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getIdToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAPPED_ADMIN_EMAIL = 'nirwaniryansah@gmail.com';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadOrCreateUserProfile = async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    const publicRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'info');

    try {
      const isBootAdmin =
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
        firebaseUser.emailVerified;

      const publicSnap = await getDoc(publicRef);
      let resolvedProfile: UserProfile;

      if (!publicSnap.exists()) {
        const newProfile: UserProfile = {
          uid,
          displayName: firebaseUser.displayName?.trim() || firebaseUser.email?.split('@')[0] || 'Personel QM-GP',
          role: isBootAdmin ? 'Administrator' : 'Quality Inspector',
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
        if (isBootAdmin && (existingData.role !== 'Administrator' || existingData.status !== 'Active')) {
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
        } else {
          resolvedProfile = existingData;
        }
      }

      const privateSnap = await getDoc(privateRef);
      let resolvedPrivate: UserPrivateInfo;
      if (!privateSnap.exists()) {
        const newPrivate: UserPrivateInfo = {
          uid,
          email: firebaseUser.email || '',
        };
        await setDoc(privateRef, {
          ...newPrivate,
          updatedAt: serverTimestamp(),
        });
        resolvedPrivate = newPrivate;
      } else {
        resolvedPrivate = privateSnap.data() as UserPrivateInfo;
      }

      setProfile(resolvedProfile);
      setPrivateInfo(resolvedPrivate);
      setAuthError(null);
    } catch (error) {
      setAuthError('Gagal memuat profil pengguna dari basis data.');
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  };

  const formatAuthError = (error: any): string => {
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

  useEffect(() => {
    getRedirectResult(auth).catch((error: any) => {
      if (error?.code && error.code !== 'auth/popup-closed-by-user') {
        setAuthError(formatAuthError(error));
      }
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        if (!firebaseUser.emailVerified) {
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
          setAuthError(formatAuthError(redirectErr));
        }
      } else {
        setAuthError(formatAuthError(error));
      }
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

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        privateInfo,
        permissions,
        authError,
        signInWithGoogle,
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
