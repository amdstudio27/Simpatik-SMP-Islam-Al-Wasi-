import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';
import { setGoogleFormsAccessToken } from '../lib/googleForms';

const SCHOOL_DOMAIN = '@smpialwasi-maros.sch.id';
const PROFILE_CACHE_PREFIX = 'simpatik_main_profile_v1_';

type AuthCompatibleUser = {
  uid: string;
  email: string | null;
  isAnonymous: false;
};

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: AuthCompatibleUser | null;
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

function isAllowedSchoolAccount(user: SupabaseUser): boolean {
  const email = user.email?.toLowerCase() || '';
  const isGoogleAccount = user.app_metadata?.provider === 'google' ||
    (Array.isArray(user.identities) && user.identities.some(identity => identity.provider === 'google'));
  const isVerified = Boolean(user.email_confirmed_at || user.confirmed_at);
  return Boolean(isVerified && isGoogleAccount && email.endsWith(SCHOOL_DOMAIN));
}

function getCompatibleUser(user: SupabaseUser): AuthCompatibleUser {
  return { uid: user.id, email: user.email || null, isAnonymous: false };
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
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<AuthCompatibleUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const restoreUser = async (user: SupabaseUser | null) => {
      if (!active) return;
      setFirebaseUser(user ? getCompatibleUser(user) : null);
      setAuthUser(null);
      if (!user) {
        setLoading(false);
        return;
      }
      if (!isAllowedSchoolAccount(user)) {
        await supabase.auth.signOut();
        if (active) {
          setFirebaseUser(null);
          setAuthUser(null);
          setLoading(false);
          alert('Akses SIMPATIK hanya untuk akun Google sekolah yang terverifikasi (@smpialwasi-maros.sch.id).');
        }
        return;
      }
      try {
        const [{ data: dbProfile, error: profileError }, { data: teacher, error: teacherError }] = await Promise.all([
          supabase.from('profil').select('nama,peran').eq('id', user.id).maybeSingle(),
          supabase.from('tenaga_pendidik').select('nama_lengkap,nama_panggilan,jabatan,peran,email').eq('id', user.id).maybeSingle(),
        ]);
        if (profileError) throw profileError;
        if (teacherError) throw teacherError;
        if (!dbProfile) throw new Error('Profil staf belum terbentuk di Supabase. Silakan keluar dan login kembali; jika tetap terjadi, hubungi administrator.');
        const serverRole = normalizeDbRole(dbProfile.peran);
        if (!serverRole) throw new Error('Peran akun belum valid. Hubungi administrator SIMPATIK.');
        const cached = getSafeCachedProfile(user, serverRole);
        const profile = buildSchoolProfile(user, serverRole, {
          ...(cached || {}),
          fullName: teacher?.nama_lengkap || dbProfile.nama || cached?.fullName || '',
          nickname: teacher?.nama_panggilan || cached?.nickname || '',
          position: teacher?.jabatan || cached?.position || '',
        });
        if (active) {
          cacheProfile(profile);
          setAuthUser(profile);
          setLoading(false);
        }
      } catch (error) {
        console.error('Gagal memuat profil staf Supabase:', error);
        await supabase.auth.signOut();
        if (active) {
          setFirebaseUser(null);
          setAuthUser(null);
          setLoading(false);
          alert(error instanceof Error ? error.message : 'Profil staf gagal dimuat dari Supabase.');
        }
      }
    };

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void restoreUser(session?.user || null);
        if (session?.provider_token) setGoogleFormsAccessToken(session.provider_token);
      } else if (event === 'SIGNED_OUT') {
        setFirebaseUser(null);
        setAuthUser(null);
        setLoading(false);
        setGoogleFormsAccessToken(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    try {
      setLoading(true);
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          scopes: 'https://www.googleapis.com/auth/forms.body.readonly',
          queryParams: {
            hd: 'smpialwasi-maros.sch.id',
            prompt: 'select_account',
          },
        },
      });
      if (error) throw error;
    } catch (error) {
      console.error('Supabase Google Sign In Error:', error);
      alert(error instanceof Error ? error.message : 'Login Google gagal. Periksa konfigurasi Supabase dan coba kembali.');
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setFirebaseUser(null);
      setAuthUser(null);
      setGoogleFormsAccessToken(null);
    } catch (error) {
      console.error('Logout error:', error);
      alert('Gagal keluar dari akun. Silakan coba kembali.');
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
