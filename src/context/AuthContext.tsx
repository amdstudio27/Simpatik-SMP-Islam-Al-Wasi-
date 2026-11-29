import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User as FirebaseUser,
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { UserProfile, UserRole } from '../types';
import { setGoogleFormsAccessToken } from '../lib/googleForms';

const ADMIN_EMAIL = 'amiruddin@smpialwasi-maros.sch.id';
const SCHOOL_DOMAIN = '@smpialwasi-maros.sch.id';
const PROFILE_CACHE_PREFIX = 'simpatik_main_profile_v1_';

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateTeacherIdentity: (identity: { fullName: string; nickname: string; position: string }) => Promise<void>;
  switchRole: (role: UserRole) => void;
  canAccessBK: boolean;
  canManageSettings: boolean;
  canManageMasterData: boolean;
  canInputGrades: boolean;
  canInputAttendance: boolean;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  firebaseUser: null,
  loading: true,
  loginWithGoogle: async () => {},
  logout: async () => {},
  updateTeacherIdentity: async () => {},
  switchRole: () => {},
  canAccessBK: false,
  canManageSettings: false,
  canManageMasterData: false,
  canInputGrades: false,
  canInputAttendance: false,
});

function isAllowedSchoolAccount(user: FirebaseUser): boolean {
  const email = user.email?.toLowerCase() || '';
  const isGoogleAccount = user.providerData.some(item => item.providerId === 'google.com');
  return Boolean(user.emailVerified && isGoogleAccount && email.endsWith(SCHOOL_DOMAIN));
}

function getSafeCachedProfile(user: FirebaseUser): UserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_PREFIX + user.uid);
    if (!raw) return null;
    const cached = JSON.parse(raw) as Partial<UserProfile>;
    const email = (user.email || '').toLowerCase();
    if (cached.uid !== user.uid || cached.email?.toLowerCase() !== email) return null;
    // Derive role from the verified school account; never trust the cached role.
    return {
      ...cached,
      uid: user.uid,
      email,
      displayName: user.displayName || cached.displayName || 'Guru SMP Islam Al-Wasi’',
      role: email === ADMIN_EMAIL ? 'super_admin' : 'guru',
    } as UserProfile;
  } catch {
    return null;
  }
}

function cacheProfile(profile: UserProfile): void {
  try {
    // Store profile fields only; no Firebase tokens, credentials, or passwords.
    localStorage.setItem(PROFILE_CACHE_PREFIX + profile.uid, JSON.stringify(profile));
  } catch (error) {
    console.warn('Cache profil SIMPATIK tidak dapat disimpan:', error);
  }
}

async function buildSchoolProfile(user: FirebaseUser): Promise<UserProfile> {
  const email = (user.email || '').toLowerCase();
  const isAdmin = email === ADMIN_EMAIL;
  const profileRef = doc(db, 'users', user.uid);
  const profileSnapshot = await getDoc(profileRef);
  const previous = profileSnapshot.exists() ? profileSnapshot.data() : {};
  const profile: UserProfile = {
    ...previous,
    uid: user.uid,
    email,
    displayName: user.displayName || previous.displayName || 'Guru SMP Islam Al-Wasi’',
    fullName: previous.fullName || user.displayName || previous.displayName || '',
    role: isAdmin ? 'super_admin' : 'guru',
  };
  await setDoc(profileRef, profile, { merge: true });
  return profile;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    const initializeSession = async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch (error) {
        console.warn('Persistensi login lokal tidak dapat diatur:', error);
      }
      if (!active) return;
      unsubscribe = onAuthStateChanged(auth, async user => {
        if (!active) return;
        setFirebaseUser(user);
        setCurrentUser(null);

        if (!user) {
          setLoading(false);
          return;
        }

        if (user.isAnonymous) {
          setLoading(false);
          return;
        }

        const tokenResult = await user.getIdTokenResult();
        if (tokenResult.claims.role === 'student' && typeof tokenResult.claims.studentId === 'string') {
          setLoading(false);
          return;
        }

        if (!isAllowedSchoolAccount(user)) {
          await signOut(auth);
          if (active) {
            setFirebaseUser(null);
            setCurrentUser(null);
            setLoading(false);
            alert('Akses SIMPATIK hanya untuk akun Google sekolah yang terverifikasi (@smpialwasi-maros.sch.id).');
          }
          return;
        }

        // Restore cached profile immediately while Firestore is checked.
        const cachedProfile = getSafeCachedProfile(user);
        if (active && cachedProfile) setCurrentUser(cachedProfile);

        try {
          const profile = await buildSchoolProfile(user);
          if (active) {
            cacheProfile(profile);
            setCurrentUser(profile);
          }
        } catch (error) {
          console.error('Gagal memuat profil akun sekolah dari Firestore:', error);
          // Temporary Firestore/network failures must not turn a valid auth session into logout.
          if (active && cachedProfile) {
            setCurrentUser(cachedProfile);
          } else if (active) {
            // First-time restore: retain the verified account with a minimal profile.
            const email = (user.email || '').toLowerCase();
            const fallbackProfile: UserProfile = {
              uid: user.uid,
              email,
              displayName: user.displayName || 'Guru SMP Islam Al-Wasi’',
              fullName: user.displayName || '',
              role: email === ADMIN_EMAIL ? 'super_admin' : 'guru',
            };
            cacheProfile(fallbackProfile);
            setCurrentUser(fallbackProfile);
          }
        } finally {
          if (active) setLoading(false);
        }
      });
    };
    void initializeSession();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    try {
      setLoading(true);
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/forms.body.readonly');
      provider.setCustomParameters({
        hd: 'smpialwasi-maros.sch.id',
        prompt: 'select_account',
      });
      await setPersistence(auth, browserLocalPersistence);
      const result = await signInWithPopup(auth, provider);
      if (!isAllowedSchoolAccount(result.user)) {
        await signOut(auth);
        throw new Error('Gunakan akun Google sekolah terverifikasi dengan domain @smpialwasi-maros.sch.id.');
      }
      setGoogleFormsAccessToken(GoogleAuthProvider.credentialFromResult(result)?.accessToken);
    } catch (error) {
      console.error('Google Sign In Error:', error);
      alert(error instanceof Error ? error.message : 'Login Google gagal. Periksa koneksi internet dan coba kembali.');
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setFirebaseUser(null);
      setCurrentUser(null);
    } catch (error) {
      console.error('Logout error:', error);
      alert('Gagal keluar dari akun. Silakan coba kembali.');
    }
  };

  const updateTeacherIdentity = async (identity: { fullName: string; nickname: string; position: string }) => {
    if (!firebaseUser || !currentUser) throw new Error('Akun guru belum aktif.');
    const cleaned = { fullName: identity.fullName.trim(), nickname: identity.nickname.trim(), position: identity.position.trim() };
    if (!cleaned.fullName || !cleaned.nickname || !cleaned.position) throw new Error('Lengkapi semua identitas terlebih dahulu.');
    const profileRef = doc(db, 'users', firebaseUser.uid);
    await setDoc(profileRef, cleaned, { merge: true });
    setCurrentUser(previous => {
      const updated = previous ? { ...previous, ...cleaned } : previous;
      if (updated) cacheProfile(updated);
      return updated;
    });
  };

  const switchRole = (_newRole: UserRole) => {
    // Hak akses berasal dari identitas Firebase, bukan pilihan lokal pengguna.
  };

  const role = currentUser?.role || '';
  const isAuthenticatedSchoolUser = Boolean(firebaseUser && !firebaseUser.isAnonymous && currentUser);
  const canAccessBK = isAuthenticatedSchoolUser && ['super_admin', 'kepala_sekolah', 'guru_bk'].includes(role);
  const canManageSettings = isAuthenticatedSchoolUser && ['super_admin', 'operator'].includes(role);
  const canManageMasterData = isAuthenticatedSchoolUser && ['super_admin', 'operator', 'kepala_sekolah'].includes(role);
  const canInputGrades = isAuthenticatedSchoolUser && ['super_admin', 'guru', 'wali_kelas'].includes(role);
  const canInputAttendance = isAuthenticatedSchoolUser && ['super_admin', 'guru', 'wali_kelas', 'operator'].includes(role);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        loading,
        loginWithGoogle,
        logout,
        updateTeacherIdentity,
        switchRole,
        canAccessBK,
        canManageSettings,
        canManageMasterData,
        canInputGrades,
        canInputAttendance,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
