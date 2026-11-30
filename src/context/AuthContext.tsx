import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AuthChangeEvent, Session, User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearCachedData, roleFromPeran } from '../lib/supabaseMappers';
import { UserProfile, UserRole } from '../types';
import { setGoogleFormsAccessToken } from '../lib/googleForms';

const SCHOOL_DOMAIN = '@smpialwasi-maros.sch.id';
// v2: peran sekarang berasal dari database (tabel profil), bukan dari email.
const PROFILE_CACHE_PREFIX = 'simpatik_main_profile_v2_';

type AuthCompatibleUser = {
  uid: string;
  email: string | null;
  isAnonymous: false;
  displayName?: string | null;
  photoURL?: string | null;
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

// Akun guru = Google terverifikasi dengan email sekolah. Akun siswa (dibuat server) tidak termasuk.
function isSchoolGoogleUser(user: SupabaseUser): boolean {
  const email = (user.email || '').toLowerCase();
  const isGoogle = user.app_metadata?.provider === 'google' ||
    (Array.isArray(user.identities) && user.identities.some(identity => identity.provider === 'google'));
  const isVerified = Boolean(user.email_confirmed_at || user.confirmed_at);
  return Boolean(isVerified && isGoogle && email.endsWith(SCHOOL_DOMAIN));
}

// Cache hanya untuk tampilan saat offline. Hak akses sebenarnya selalu ditentukan RLS di database.
function readCachedProfile(user: SupabaseUser): UserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_PREFIX + user.id);
    if (!raw) return null;
    const cached = JSON.parse(raw) as UserProfile;
    if (cached.uid !== user.id || cached.email?.toLowerCase() !== (user.email || '').toLowerCase()) return null;
    return cached;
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

function clearCachedProfile(userId: string): void {
  try {
    localStorage.removeItem(PROFILE_CACHE_PREFIX + userId);
  } catch {
    // abaikan
  }
}

async function fetchProfile(user: SupabaseUser): Promise<UserProfile | null> {
  const [profil, pendidik] = await Promise.all([
    supabase.from('profil').select('nama, peran').eq('id', user.id).maybeSingle(),
    supabase
      .from('tenaga_pendidik')
      .select('nip, nama_lengkap, nama_panggilan, jabatan, bidang, no_hp, kelas_diampu')
      .eq('id', user.id)
      .maybeSingle(),
  ]);
  if (profil.error) throw new Error(profil.error.message);
  if (pendidik.error) throw new Error(pendidik.error.message);
  if (!profil.data || profil.data.peran === 'siswa') return null;

  const t = pendidik.data;
  return {
    uid: user.id,
    email: (user.email || '').toLowerCase(),
    displayName: profil.data.nama || user.user_metadata?.full_name || user.user_metadata?.name || 'Guru SMP Islam Al-Wasi’',
    fullName: t?.nama_lengkap ?? '',
    nickname: t?.nama_panggilan ?? undefined,
    position: t?.jabatan ?? undefined,
    role: roleFromPeran(profil.data.peran),
    nip: t?.nip ?? undefined,
    assignedClass: t?.kelas_diampu ?? undefined,
    subject: t?.bidang ?? undefined,
    phone: t?.no_hp ?? undefined,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<AuthCompatibleUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    const applySession = async (event: AuthChangeEvent, session: Session | null) => {
      if (!active) return;
      const user = session?.user ?? null;

      if (session?.provider_token) setGoogleFormsAccessToken(session.provider_token);

      if (!user) {
        setFirebaseUser(null);
        setCurrentUser(null);
        setGoogleFormsAccessToken(undefined);
        setLoading(false);
        return;
      }

      setFirebaseUser({ uid: user.id, email: user.email || null, isAnonymous: false, displayName: user.user_metadata?.full_name || user.user_metadata?.name || null, photoURL: user.user_metadata?.avatar_url || user.user_metadata?.picture || null });

      // Akun non-guru (mis. siswa) tidak dipakai oleh halaman guru.
      if (!isSchoolGoogleUser(user)) {
        setCurrentUser(null);
        setLoading(false);
        return;
      }

      // Pembaruan token berkala tidak perlu memuat ulang profil.
      if (event === 'TOKEN_REFRESHED') return;

      const cached = readCachedProfile(user);
      if (cached) setCurrentUser(cached);

      try {
        const profile = await fetchProfile(user);
        if (!active) return;
        if (profile) {
          cacheProfile(profile);
          setCurrentUser(profile);
        } else {
          clearCachedProfile(user.id);
          setCurrentUser(null);
        }
      } catch (error) {
        console.error('Gagal memuat profil akun sekolah dari Supabase:', error);
        // Gangguan jaringan sementara tidak boleh membuat sesi yang valid ikut keluar.
        if (active && !cached) setCurrentUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    // Jangan memanggil Supabase langsung di dalam callback ini (berisiko deadlock): tunda dengan setTimeout.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setTimeout(() => {
        void applySession(event, session);
      }, 0);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + window.location.pathname,
          scopes: 'https://www.googleapis.com/auth/forms.body.readonly',
          queryParams: { hd: 'smpialwasi-maros.sch.id', prompt: 'select_account' },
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
      clearCachedData();
      setFirebaseUser(null);
      setCurrentUser(null);
      setGoogleFormsAccessToken(undefined);
    } catch (error) {
      console.error('Logout error:', error);
      alert('Gagal keluar dari akun. Silakan coba kembali.');
    }
  };

  const updateTeacherIdentity = async (identity: { fullName: string; nickname: string; position: string }) => {
    if (!firebaseUser || !currentUser) throw new Error('Akun guru belum aktif.');
    const cleaned = {
      fullName: identity.fullName.trim(),
      nickname: identity.nickname.trim(),
      position: identity.position.trim(),
    };
    if (!cleaned.fullName || !cleaned.nickname || !cleaned.position) {
      throw new Error('Lengkapi semua identitas terlebih dahulu.');
    }
    const { error } = await supabase
      .from('tenaga_pendidik')
      .update({ nama_lengkap: cleaned.fullName, nama_panggilan: cleaned.nickname, jabatan: cleaned.position })
      .eq('id', firebaseUser.uid);
    if (error) throw new Error(error.message);
    const updated = { ...currentUser, ...cleaned };
    cacheProfile(updated);
    setCurrentUser(updated);
  };

  const switchRole = (_newRole: UserRole) => {
    // Hak akses berasal dari tabel profil di database, bukan pilihan lokal pengguna.
  };

  const role = currentUser?.role || '';
  const isStaffSession = Boolean(firebaseUser && currentUser);
  const canAccessBK = isStaffSession && ['super_admin', 'kepala_sekolah', 'guru_bk'].includes(role);
  const canManageSettings = isStaffSession && ['super_admin', 'operator'].includes(role);
  const canManageMasterData = isStaffSession && ['super_admin', 'operator', 'kepala_sekolah'].includes(role);
  const canInputGrades = isStaffSession && ['super_admin', 'guru', 'wali_kelas'].includes(role);
  const canInputAttendance = isStaffSession && ['super_admin', 'guru', 'wali_kelas', 'operator'].includes(role);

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
