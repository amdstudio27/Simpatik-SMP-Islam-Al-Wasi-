import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || 'https://kionzmyjgcjxbzuxacfp.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_PwXclKB1-hZ6i03NEjBRmQ_JhCPSEbt';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/**
 * Canonical SIMPATIK storage map.
 * Keep the Indonesian PostgreSQL table names here; UI models are mapped at
 * the repository boundary instead of pretending the database is Firestore.
 */

// Client khusus form publik; tidak pernah memakai session staf/siswa yang tersimpan di browser.

// Sesi siswa diisolasi dari sesi staf: login/logout siswa tidak menghapus OAuth guru.
export const supabaseStudent = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'simpatik_student_auth_v1',
  },
});

export const supabasePublic = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
);

export const SIMPATIK_TABLES = {
  students: 'siswa',
  classes: 'kelas',
  classGroups: 'rombel',
  studentClassHistory: 'riwayat_kelas_siswa',
  teachers: 'tenaga_pendidik',
  profiles: 'profil',
  subjects: 'mapel',
  academicYears: 'tahun_ajaran',
  schoolSettings: 'pengaturan_sekolah',
  attendance: 'absensi',
  teacherJournals: 'jurnal_guru',
  studentJournalNotes: 'catatan_jurnal_siswa',
  grades: 'nilai',
  assessments: 'penilaian',
  assessmentStudents: 'penilaian_siswa',
  questionBank: 'bank_soal',
  exams: 'ujian',
  examQuestions: 'ujian_soal',
  examParticipants: 'ujian_peserta',
  examAnswers: 'ujian_jawaban',
  behaviorNotes: 'catatan_perilaku',
  counseling: 'konseling',
  complaints: 'pengaduan',
  extracurriculars: 'ekstrakurikuler',
  activityLog: 'log_aktivitas',
} as const;

export type SimpatikTable = (typeof SIMPATIK_TABLES)[keyof typeof SIMPATIK_TABLES];

export type DatabaseResult<T> =
  | { data: T; error: null }
  | { data: null; error: Error };

/**
 * Consistent Supabase result handling for all data repositories.
 * RLS remains authoritative: an unauthenticated request to protected data
 * returns its Supabase error and is never retried with elevated privileges.
 */
export async function selectRows<T>(
  table: SimpatikTable,
  columns = '*',
): Promise<DatabaseResult<T[]>> {
  const { data, error } = await supabase.from(table).select(columns);
  if (error) return { data: null, error };
  return { data: (data ?? []) as T[], error: null };
}

export async function insertRow<T extends Record<string, unknown>>(
  table: SimpatikTable,
  values: T,
): Promise<DatabaseResult<unknown>> {
  const { data, error } = await supabase.from(table).insert(values).select().single();
  if (error) return { data: null, error };
  return { data, error: null };
}

export async function upsertRow<T extends Record<string, unknown>>(
  table: SimpatikTable,
  values: T,
  conflictColumn: string,
): Promise<DatabaseResult<unknown>> {
  const { data, error } = await supabase
    .from(table)
    .upsert(values, { onConflict: conflictColumn })
    .select()
    .single();
  if (error) return { data: null, error };
  return { data, error: null };
}

export async function updateRows(
  table: SimpatikTable,
  values: Record<string, unknown>,
  column: string,
  value: string | number,
): Promise<DatabaseResult<unknown[]>> {
  const { data, error } = await supabase.from(table).update(values).eq(column, value).select();
  if (error) return { data: null, error };
  return { data: data ?? [], error: null };
}

export async function deleteRows(
  table: SimpatikTable,
  column: string,
  value: string | number,
): Promise<DatabaseResult<unknown[]>> {
  const { data, error } = await supabase.from(table).delete().eq(column, value).select();
  if (error) return { data: null, error };
  return { data: data ?? [], error: null };
}

/** Resolve whether a real Supabase session exists; never infer identity locally. */
export async function hasSupabaseSession(): Promise<boolean> {
  const { data, error } = await supabase.auth.getSession();
  return !error && Boolean(data.session?.user);
}
