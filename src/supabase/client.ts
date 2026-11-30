import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY belum diatur. Salin .env.example ke .env lalu isi nilainya.'
  );
}

// Kunci publishable aman di sisi klien; keamanan data dijaga oleh RLS di database.
// Jangan pernah memakai service_role key di kode frontend.
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
});

export const DATA_CACHE_PREFIX = 'simpatik_sb_data_';

// Hapus cache data lokal (dipanggil saat logout agar data siswa tidak tertinggal di perangkat bersama).
export function clearCachedData(): void {
  try {
    Object.keys(localStorage)
      .filter(key => key.startsWith(DATA_CACHE_PREFIX))
      .forEach(key => localStorage.removeItem(key));
  } catch {
    // abaikan
  }
}
