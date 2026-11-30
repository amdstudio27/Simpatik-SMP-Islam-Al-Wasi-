import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AuthChangeEvent, Session, User as SupabaseUser } from '@supabase/supabase-js';
import { supabase, clearCachedData } from '../supabase/client';
import { UserProfile, UserRole } from '../types';
import { setGoogleFormsAccessToken } from '../lib/googleForms';

const SCHOOL_DOMAIN = '@smpialwasi-maros.sch.id';
const SCHOOL_HD = 'smpialwasi-maros.sch.id';
const PROFILE_CACHE_PREFIX = 'simpatik_sb_profile_v1_';
const GOOGLE_FORMS_SCOPE = 'https://www.googleapis.com/auth/forms.body.readonly';
const DEFAULT_NAME = 'Guru SMP Islam Al-Wasi’';

type DbPeran = 'admin' | 'kepala_sekolah' | 'operator' | 'guru' | 'wali_kelas' | 'guru_bk' | 'siswa';

// Objek kompatibilitas agar halaman lama yang membaca `firebaseUser` tetap berjalan.
export interface CompatUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  isAnonymous: boolean;
}

interface AuthContextType {
  currentUser: UserProfile | null;
  authUser: SupabaseUser | null;
  firebaseUser: CompatUser | null;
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
  authUser: null,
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

// Peran di database memakai 'admin'; di aplikasi tetap 'super_admin'.
function mapPeran(peran: DbPeran): UserRole | null {
  if (peran === 'siswa') return null; // siswa memakai portal sendiri
  return peran === 'admin' ? 'super_admin' : peran;
}

function isSchoolGoogleUser(user: SupabaseUser): boolean {
  const email = (user.email || '').toLowerCase();
  return user.app_metadata?.provider === 'google' && email.endsWith(SCHOOL_DOMAIN);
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
  if (!profil.data) return null;

  const role = mapPeran(profil.data.peran as DbPeran);
  if (!role) return null;

  const t = pendidik.data;
  return {
    uid: user.id,
    email: (user.email || '').toLowerCase(),
    displayName: profil.data.nama || (user.user_metadata?.full_name as string | undefined) || DEFAULT_NAME,
    fullName: t?.nama_lengkap ?? '',
    nickname: t?.nama_panggilan ?? undefined,
    position: t?.jabatan ?? undefined,
    role,
    nip: t?.nip ?? undefined,
    assignedClass: t?.kelas_diampu ?? undefined,
    subject: t?.bidang ?? undefined,
    phone: t?.no_hp ?? undefined,
  };
}

export const SupabaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    const applySession = async (event: AuthChangeEvent, session: Session | null) => {
      if (!active) return;
      const user = session?.user ?? null;
      setAuthUser(user);

      // Token Google (untuk impor Google Forms) hanya tersedia tepat setelah login.
      if (session?.provider_token) setGoogleFormsAccessToken(session.provider_token);

      if (!user) {
        setCurrentUser(null);
        setLoading(false);
        return;
      }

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
          scopes: GOOGLE_FORMS_SCOPE,
          queryParams: { hd: SCHOOL_HD, prompt: 'select_account' },
        },
      });
      if (error) throw error;
      // Browser dialihkan ke Google; halaman dimuat ulang setelah login.
    } catch (error) {
      console.error('Google Sign In Error:', error);
      alert(error instanceof Error ? error.message : 'Login Google gagal. Periksa koneksi internet dan coba kembali.');
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      clearCachedData();
      setAuthUser(null);
      setCurrentUser(null);
    } catch (error) {
      console.error('Logout error:', error);
      alert('Gagal keluar dari akun. Silakan coba kembali.');
    }
  };

  const updateTeacherIdentity = async (identity: { fullName: string; nickname: string; position: string }) => {
    if (!authUser || !currentUser) throw new Error('Akun guru belum aktif.');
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
      .eq('id', authUser.id);
    if (error) throw new Error(error.message);

    setCurrentUser(previous => {
      const updated = previous ? { ...previous, ...cleaned } : previous;
      if (updated) cacheProfile(updated);
      return updated;
    });
  };

  const switchRole = (_newRole: UserRole) => {
    // Hak akses berasal dari tabel profil di database, bukan pilihan lokal pengguna.
  };

  const role = currentUser?.role || '';
  const isStaffSession = Boolean(authUser && currentUser);
  const canAccessBK = isStaffSession && ['super_admin', 'kepala_sekolah', 'guru_bk'].includes(role);
  const canManageSettings = isStaffSession && ['super_admin', 'operator'].includes(role);
  const canManageMasterData = isStaffSession && ['super_admin', 'operator', 'kepala_sekolah'].includes(role);
  const canInputGrades = isStaffSession && ['super_admin', 'guru', 'wali_kelas'].includes(role);
  const canInputAttendance = isStaffSession && ['super_admin', 'guru', 'wali_kelas', 'operator'].includes(role);

  const firebaseUser: CompatUser | null = authUser
    ? {
        uid: authUser.id,
        email: authUser.email ?? null,
        displayName: currentUser?.displayName ?? null,
        isAnonymous: false,
      }
    : null;

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        authUser,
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

export const useSupabaseAuth = () => useContext(AuthContext);

// Nama yang sama dengan AuthContext.tsx (Firebase) agar bisa ditukar lewat flag VITE_BACKEND=supabase.
export const AuthProvider = SupabaseAuthProvider;
export const useAuth = useSupabaseAuth;
