import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';
import { setGoogleFormsAccessToken } from '../lib/googleForms';
import { useDialog } from '../components/common/DialogProvider';

const SCHOOL_DOMAIN = '@smpialwasi-maros.sch.id';
const PROFILE_CACHE_PREFIX = 'simpatik_main_profile_v1_';

// Kesalahan validasi profil (profil/peran tidak valid). Berbeda dari gangguan jaringan:
// akun seperti ini memang harus dikeluarkan.
class StaffProfileError extends Error {}

type AuthCompatibleUser = {
  uid: string;
  email: string | null;
  isAnonymous: false;
  displayName: string | null;
  photoURL: string | null;
  getIdToken: () => Promise<string>;
};

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: AuthCompatibleUser | null;
  loading: boolean;
  loginWithEmailPassword: (email: string, password: string) => Promise<void>;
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
  loginWithEmailPassword: async () => {},
  logout: async () => {},
  updateTeacherIdentity: async () => {},
  switchRole: () => {},
  canAccessBK: false,
  canManageSettings: false,
  canManageMasterData: false,
  canInputGrades: false,
  canInputAttendance: false,
});

function isAllowedSchoolAccount(user: SupabaseUser): boolean {
  const email = user.email?.toLowerCase() || '';
  const provider = user.app_metadata?.provider;
  const hasEmailPasswordIdentity = provider === 'email' ||
    (Array.isArray(user.identities) && user.identities.some(identity => identity.provider === 'email'));
  const isVerified = Boolean(user.email_confirmed_at || user.confirmed_at);
  return Boolean(isVerified && hasEmailPasswordIdentity && email.endsWith(SCHOOL_DOMAIN));
}

function getCompatibleUser(user: SupabaseUser): AuthCompatibleUser {
  return {
    uid: user.id,
    email: user.email || null,
    isAnonymous: false,
    displayName: user.user_metadata?.full_name || user.user_metadata?.name || null,
    photoURL: user.user_metadata?.avatar_url || user.user_metadata?.picture || null,
    getIdToken: async () => {
      throw new Error('Token Firebase tidak tersedia untuk login staf berbasis Supabase. Fitur sinkronisasi Firebase lama perlu dimigrasikan.');
    },
  };
}

function normalizeDbRole(value: unknown): UserRole | null {
  const role = String(value || '').trim().toLowerCase();
  if (role === 'admin' || role === 'super_admin') return 'super_admin';
  if (['kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk'].includes(role)) return role as UserRole;
  return null;
}

function getSafeCachedProfile(user: SupabaseUser, serverRole: UserRole): UserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_PREFIX + user.id);
    if (!raw) return null;
    const cached = JSON.parse(raw) as Partial<UserProfile>;
    const email = (user.email || '').toLowerCase();
    if (cached.uid !== user.id || cached.email?.toLowerCase() !== email) return null;
    return {
      ...cached,
      uid: user.id,
      email,
      displayName: user.user_metadata?.full_name || user.user_metadata?.name || cached.displayName || 'Guru SMP Islam Al-Wasi’',
      role: serverRole,
    } as UserProfile;
  } catch {
    return null;
  }
}

function cacheProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_CACHE_PREFIX + profile.uid, JSON.stringify(profile));
  } catch (error) {
    console.warn('Cache profil SIMPATIK tidak dapat disimpan:', error);
  }
}

function buildSchoolProfile(user: SupabaseUser, serverRole: UserRole, previous: Partial<UserProfile> = {}): UserProfile {
  const email = (user.email || '').toLowerCase();
  return {
    ...previous,
    uid: user.id,
    email,
    displayName: user.user_metadata?.full_name || user.user_metadata?.name || previous.displayName || 'Guru SMP Islam Al-Wasi’',
    fullName: previous.fullName || user.user_metadata?.full_name || user.user_metadata?.name || previous.displayName || '',
    role: serverRole,
  } as UserProfile;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showAlert } = useDialog();
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<AuthCompatibleUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  // uid pengguna yang profilnya sudah termuat. Dipakai agar pemulihan sesi untuk pengguna
  // yang sama (mis. aplikasi dibuka kembali) tidak mengosongkan profil dan memunculkan login.
  const currentUidRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let authEventVersion = 0;
    const restoreUser = async (user: SupabaseUser | null, eventVersion: number) => {
      if (!active || eventVersion !== authEventVersion) return;
      setFirebaseUser(user ? getCompatibleUser(user) : null);
      if (!user) {
        currentUidRef.current = null;
        setAuthUser(null);
        setLoading(false);
        return;
      }
      const isSameUser = currentUidRef.current === user.id;
      if (!isSameUser) {
        // Pengguna baru/belum dikenal: tahan di splash sampai profil siap.
        currentUidRef.current = null;
        setAuthUser(null);
        setLoading(true);
      }
      if (!isAllowedSchoolAccount(user)) {
        currentUidRef.current = null;
        await supabase.auth.signOut();
        if (active && eventVersion === authEventVersion) {
          setFirebaseUser(null);
          setAuthUser(null);
          setLoading(false);
          await showAlert('Akses SIMPATIK hanya untuk akun email sekolah yang terdaftar dan terverifikasi (@smpialwasi-maros.sch.id).');
        }
        return;
      }
      try {
        const [{ data: dbProfile, error: profileError }, { data: teacher, error: teacherError }] = await Promise.all([
          supabase.from('profil').select('nama,peran').eq('id', user.id).maybeSingle(),
          supabase.from('tenaga_pendidik').select('nama_lengkap,nama_panggilan,jabatan,peran,email').eq('id', user.id).maybeSingle(),
        ]);
        if (!active || eventVersion !== authEventVersion) return;
        if (profileError) throw profileError;
        if (teacherError) throw teacherError;
        if (!dbProfile) throw new StaffProfileError('Profil staf belum terbentuk di Supabase. Hubungi administrator SIMPATIK.');
        const serverRole = normalizeDbRole(dbProfile.peran);
        if (!serverRole) throw new StaffProfileError('Peran akun belum valid. Hubungi administrator SIMPATIK.');
        const cached = getSafeCachedProfile(user, serverRole);
        const profile = buildSchoolProfile(user, serverRole, {
          ...(cached || {}),
          fullName: teacher?.nama_lengkap || dbProfile.nama || cached?.fullName || '',
          nickname: teacher?.nama_panggilan || cached?.nickname || '',
          position: teacher?.jabatan || cached?.position || '',
        });
        if (active && eventVersion === authEventVersion) {
          currentUidRef.current = profile.uid;
          cacheProfile(profile);
          setAuthUser(profile);
          setLoading(false);
        }
      } catch (error) {
        if (!active || eventVersion !== authEventVersion) return;
        if (isSameUser && !(error instanceof StaffProfileError)) {
          // Gangguan jaringan saat menyegarkan sesi tidak boleh mengeluarkan pengguna
          // yang profilnya sudah termuat.
          console.warn('Profil staf belum dapat disegarkan; memakai data yang sudah ada:', error);
          setLoading(false);
          return;
        }
        console.error('Gagal memuat profil staf Supabase:', error);
        currentUidRef.current = null;
        await supabase.auth.signOut();
        if (active && eventVersion === authEventVersion) {
          setFirebaseUser(null);
          setAuthUser(null);
          setLoading(false);
          await showAlert(error instanceof Error ? error.message : 'Profil staf gagal dimuat dari Supabase.');
        }
      }
    };

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === 'INITIAL_SESSION') {
        const eventVersion = ++authEventVersion;
        if (session?.user) {
          void restoreUser(session.user, eventVersion);
          return;
        }

        // Confirm an empty initial event against persisted auth storage before
        // allowing AppContent to render the login page.
        void supabase.auth.getSession().then(({ data, error }) => {
          if (!active || eventVersion !== authEventVersion) return;
          if (error) console.warn('Pemeriksaan sesi awal SIMPATIK:', error);
          void restoreUser(data.session?.user || null, eventVersion);
        }).catch((error) => {
          if (!active || eventVersion !== authEventVersion) return;
          console.warn('Sesi awal SIMPATIK tidak dapat diperiksa:', error);
          void restoreUser(null, eventVersion);
        });
      } else if (event === 'TOKEN_REFRESHED' && session?.user && currentUidRef.current === session.user.id) {
        // Token baru untuk pengguna yang sama: profil tidak perlu dimuat ulang.
        setFirebaseUser(getCompatibleUser(session.user));
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        const eventVersion = ++authEventVersion;
        void restoreUser(session?.user || null, eventVersion);
      } else if (event === 'SIGNED_OUT') {
        authEventVersion += 1;
        currentUidRef.current = null;
        setFirebaseUser(null);
        setAuthUser(null);
        setLoading(false);
        setGoogleFormsAccessToken(null);
      }
    });

    return () => {
      active = false;
      authEventVersion += 1;
      listener.subscription.unsubscribe();
    };
  }, []);

  const loginWithEmailPassword = async (emailInput: string, password: string) => {
    const email = emailInput.trim().toLowerCase();
    if (!email.endsWith(SCHOOL_DOMAIN)) throw new Error('Gunakan email resmi sekolah (@smpialwasi-maros.sch.id).');
    if (!password) throw new Error('Password harus diisi.');
    try {
      setLoading(true);
      setGoogleFormsAccessToken(null);
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (error) {
      setLoading(false);
      console.error('SIMPATIK email/password sign-in error:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      currentUidRef.current = null;
      setFirebaseUser(null);
      setAuthUser(null);
      setGoogleFormsAccessToken(null);
    } catch (error) {
      console.error('Logout error:', error);
      await showAlert('Gagal keluar dari akun. Silakan coba kembali.');
    }
  };

  const updateTeacherIdentity = async (identity: { fullName: string; nickname: string; position: string }) => {
    if (!firebaseUser || !effectiveUser) throw new Error('Akun guru belum aktif.');
    const cleaned = { fullName: identity.fullName.trim(), nickname: identity.nickname.trim(), position: identity.position.trim() };
    if (!cleaned.fullName || !cleaned.nickname || !cleaned.position) throw new Error('Lengkapi semua identitas terlebih dahulu.');
    const { data: savedTeacher, error } = await supabase
      .from('tenaga_pendidik')
      .update({ nama_lengkap: cleaned.fullName, nama_panggilan: cleaned.nickname, jabatan: cleaned.position })
      .eq('id', firebaseUser.uid)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!savedTeacher) throw new Error('Profil tenaga pendidik tidak ditemukan atau akses penyimpanan ditolak.');
    const updated = { ...effectiveUser, ...cleaned };
    cacheProfile(updated);
    setAuthUser(updated);
  };

  const switchRole = (_newRole: UserRole) => {
    // Hak akses ditentukan dari akun sekolah; tidak dapat diubah dari pilihan lokal.
  };

  const effectiveUser = authUser;
  const role = effectiveUser?.role || '';
  const isAuthenticatedSchoolUser = Boolean(firebaseUser && authUser);
  // Selama sesi sudah ada tetapi profil belum siap, anggap masih memuat agar yang tampil
  // adalah splash screen, bukan halaman login.
  const isRestoringSession = loading || (Boolean(firebaseUser) && !authUser);
  const canAccessBK = isAuthenticatedSchoolUser && ['super_admin', 'kepala_sekolah', 'guru_bk'].includes(role);
  const canManageSettings = isAuthenticatedSchoolUser && ['super_admin', 'operator'].includes(role);
  const canManageMasterData = isAuthenticatedSchoolUser && ['super_admin', 'operator', 'kepala_sekolah'].includes(role);
  const canInputGrades = isAuthenticatedSchoolUser && ['super_admin', 'guru', 'wali_kelas'].includes(role);
  const canInputAttendance = isAuthenticatedSchoolUser && ['super_admin', 'guru', 'wali_kelas', 'operator'].includes(role);

  return (
    <AuthContext.Provider
      value={{
        currentUser: effectiveUser,
        firebaseUser,
        loading: isRestoringSession,
        loginWithEmailPassword,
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
