import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://kionzmyjgcjxbzuxacfp.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_PwXclKB1-hZ6i03NEjBRmQ_JhCPSEbt';

const rawSupabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);

/** Canonical client: same authenticated session and RLS, without simulation table routing. */
export const canonicalSupabase = rawSupabase;

const SIMULATION_TABLES: Record<string, string> = {
  absensi: 'simulasi_absensi',
  catatan_jurnal_siswa: 'simulasi_catatan_jurnal_siswa',
  jurnal_guru: 'simulasi_jurnal_guru',
  catatan_perilaku: 'simulasi_catatan_perilaku',
  konseling: 'simulasi_konseling',
  penilaian: 'simulasi_penilaian',
  penilaian_siswa: 'simulasi_penilaian_siswa',
  jadwal_pelajaran: 'simulasi_jadwal_pelajaran',
  nilai: 'simulasi_nilai',
  capaian_kompetensi: 'simulasi_capaian_kompetensi',
  capaian_siswa: 'simulasi_capaian_siswa',
  catatan_wali_kelas: 'simulasi_catatan_wali_kelas',
  simpatik_capaian_mapel: 'simulasi_simpatik_capaian_mapel',
  simpatik_nilai_rapor: 'simulasi_simpatik_nilai_rapor',
  simpatik_catatan_siswa: 'simulasi_simpatik_catatan_siswa',
  prestasi_siswa: 'simulasi_prestasi_siswa',
  penilaian_ekstrakurikuler: 'simulasi_penilaian_ekstrakurikuler',
  setoran_guru_wali: 'simulasi_setoran_guru_wali',
  setoran_guru_wali_level: 'simulasi_setoran_guru_wali_level',
  evaluasi: 'simulasi_evaluasi',
  evaluasi_pertanyaan: 'simulasi_evaluasi_pertanyaan',
  evaluasi_jawaban: 'simulasi_evaluasi_jawaban',
  catatan_bersama: 'simulasi_catatan_bersama',
};

let simulationRoutingEnabled = false;

/** Route transactional table access to the shared sandbox without changing master-data reads. */
export function setSimulationRoutingEnabled(enabled: boolean): void {
  simulationRoutingEnabled = enabled;
}

export function isSimulationRoutingEnabled(): boolean {
  return simulationRoutingEnabled;
}

export const supabase = new Proxy(rawSupabase, {
  get(target, property) {
    if (property === 'from') {
      return (relation: string) => target.from(
        simulationRoutingEnabled ? SIMULATION_TABLES[relation] || relation : relation,
      );
    }
    const value = Reflect.get(target, property, target);
    return typeof value === 'function' ? value.bind(target) : value;
  },
}) as typeof rawSupabase;

export async function loadSupabaseSimulationMode(userId: string): Promise<boolean> {
  const { data, error } = await rawSupabase
    .from('simulasi_mode_pengguna')
    .select('aktif')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.aktif === true;
}

export async function saveSupabaseSimulationMode(userId: string, enabled: boolean): Promise<void> {
  const { error } = await rawSupabase
    .from('simulasi_mode_pengguna')
    .upsert(
      { user_id: userId, aktif: enabled, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
  if (error) throw error;
}


// Student-facing public reads must not inherit a staff login session.
export const publicSupabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  },
);

/**
 * Canonical SIMPATIK storage map.
 * Keep the Indonesian PostgreSQL table names here; UI models are mapped at
 * the repository boundary instead of pretending the database is Firestore.
 */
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
