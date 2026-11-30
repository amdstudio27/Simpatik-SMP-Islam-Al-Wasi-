import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import * as M from '../lib/supabaseMappers';
import { SCHOOL_CLASSES } from '../lib/classes';
import { SCHOOL_SUBJECTS } from '../data/subjects';
import { initialSchoolSetting } from '../data/initialData';
import { useAuth } from './AuthContext';
import {
  Assessment,
  AttendanceRecord,
  BehaviorRecord,
  CounselingRecord,
  Journal,
  SchoolSetting,
  Student,
  StudentJournalEntry,
  Teacher,
} from '../types';

interface DataContextType {
  students: Student[];
  teachers: Teacher[];
  classes: string[];
  subjects: string[];
  extracurriculars: string[];
  addTeacher: (teacher: Omit<Teacher, 'id'>) => Promise<void>;
  updateTeacher: (id: string, partial: Partial<Teacher>) => Promise<void>;
  deleteTeacher: (id: string) => Promise<void>;
  addClass: (name: string) => Promise<void>;
  deleteClass: (name: string) => Promise<void>;
  addSubject: (name: string) => Promise<void>;
  deleteSubject: (name: string) => Promise<void>;
  addExtracurricular: (name: string) => Promise<void>;
  deleteExtracurricular: (name: string) => Promise<void>;
  attendances: AttendanceRecord[];
  journals: Journal[];
  studentJournals: StudentJournalEntry[];
  behaviors: BehaviorRecord[];
  counselings: CounselingRecord[];
  assessments: Assessment[];
  settings: SchoolSetting;
  isSyncing: boolean;
  saveAttendance: (record: AttendanceRecord) => Promise<void>;
  addJournal: (journal: Omit<Journal, 'id' | 'createdAt'>) => Promise<void>;
  updateJournal: (id: string, partial: Partial<Journal>) => Promise<void>;
  deleteJournal: (id: string) => Promise<void>;
  addBehavior: (behavior: Omit<BehaviorRecord, 'id'>) => Promise<void>;
  updateBehavior: (id: string, partial: Partial<BehaviorRecord>) => Promise<void>;
  deleteBehavior: (id: string) => Promise<void>;
  addCounseling: (counseling: Omit<CounselingRecord, 'id'>) => Promise<void>;
  updateCounseling: (id: string, partial: Partial<CounselingRecord>) => Promise<void>;
  deleteCounseling: (id: string) => Promise<void>;
  saveAssessment: (assessment: Assessment) => Promise<void>;
  addStudent: (student: Omit<Student, 'id'>) => Promise<void>;
  updateStudent: (id: string, partial: Partial<Student>) => Promise<void>;
  deleteStudent: (id: string) => Promise<void>;
  updateSettings: (partial: Partial<SchoolSetting>) => Promise<void>;
  refreshData: () => void;
}

const DataContext = createContext<DataContextType | null>(null);

type Row = Record<string, any>;
type Slice =
  | 'students' | 'teachers' | 'attendance' | 'journals' | 'behaviors'
  | 'counselings' | 'assessments' | 'settings' | 'extracurriculars';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(M.DATA_CACHE_PREFIX + key);
    return item ? (JSON.parse(item) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, data: T): void {
  try {
    localStorage.setItem(M.DATA_CACHE_PREFIX + key, JSON.stringify(data));
  } catch (e) {
    console.warn('Cache lokal SIMPATIK tidak dapat disimpan:', e);
  }
}

// PostgREST membatasi 1000 baris per permintaan; ambil semua halaman.
const PAGE_SIZE = 1000;
async function fetchAll(
  build: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: { message: string } | null }>,
): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return out;
}

const check = (result: { error: { message: string } | null }) => {
  if (result.error) throw new Error(result.error.message);
};

function fail(action: string, error: unknown): never {
  const message = error instanceof Error ? error.message : String((error as any)?.message ?? error);
  console.error(`Gagal ${action}:`, error);
  alert(`Gagal ${action}: ${message}`);
  throw error instanceof Error ? error : new Error(message);
}

// ---------------------------------------------------------------------------
// Pembaca data (Supabase -> model aplikasi)
// ---------------------------------------------------------------------------

async function fetchLookups(): Promise<M.Lookups> {
  const [k, mp, t] = await Promise.all([
    supabase.from('kelas').select('id, nama, tingkat').order('tingkat'),
    supabase.from('mapel').select('id, nama').order('id'),
    supabase.from('tahun_ajaran').select('id, nama, aktif, mulai, selesai').order('mulai', { ascending: false }),
  ]);
  check(k); check(mp); check(t);
  return { kelas: (k.data ?? []) as M.KelasRow[], mapel: (mp.data ?? []) as M.MapelRow[], tahun: (t.data ?? []) as M.TahunRow[] };
}

async function fetchStudents(l: M.Lookups): Promise<Student[]> {
  const rows = await fetchAll((from, to) =>
    supabase
      .from('siswa')
      .select('id, nis, nisn, nama, jenis_kelamin, kelas_id, status, nama_wali, no_hp_wali')
      .neq('status', 'ditolak')
      .order('id')
      .range(from, to),
  );
  return rows.map((r): Student => ({
    id: String(r.id),
    nis: r.nis ?? '',
    nisn: r.nisn ?? '',
    name: r.nama ?? '',
    gender: r.jenis_kelamin === 'P' ? 'P' : 'L',
    className: M.kelasNameFromId(l, r.kelas_id),
    status: M.studentStatusFromDb(r.status),
    parentName: r.nama_wali ?? undefined,
    parentPhone: r.no_hp_wali ?? undefined,
  }));
}

async function fetchTeachers(): Promise<Teacher[]> {
  const rows = await fetchAll((from, to) =>
    supabase
      .from('tenaga_pendidik')
      .select('id, nip, nama_lengkap, email, peran, bidang, kelas_diampu, status')
      .order('nama_lengkap')
      .range(from, to),
  );
  return rows.map((r): Teacher => ({
    id: String(r.id),
    nip: r.nip ?? '',
    name: r.nama_lengkap ?? '',
    email: r.email ?? '',
    role: M.roleFromPeran(r.peran),
    subject: r.bidang ?? '',
    assignedClass: r.kelas_diampu ?? undefined,
    status: M.teacherStatusFromDb(r.status),
  }));
}

async function fetchAttendance(l: M.Lookups): Promise<{ attendances: AttendanceRecord[]; studentJournals: StudentJournalEntry[] }> {
  const aktif = l.tahun.find(t => t.aktif);
  const since = aktif?.mulai ?? null;

  const [absRows, noteRows] = await Promise.all([
    fetchAll((from, to) => {
      let q = supabase
        .from('absensi')
        .select('id, siswa_id, mapel_id, tanggal, status, pencatat_id, nama_pencatat, tahun_ajaran, semester, updated_at, siswa:siswa_id(kelas_id)');
      if (since) q = q.gte('tanggal', since);
      return q.order('id').range(from, to);
    }),
    fetchAll((from, to) => {
      let q = supabase
        .from('catatan_jurnal_siswa')
        .select('id, absensi_id, siswa_id, tanggal, mapel_id, catatan, guru_id, nama_guru, created_at, siswa:siswa_id(nama, kelas_id)');
      if (since) q = q.gte('tanggal', since);
      return q.order('id').range(from, to);
    }),
  ]);

  const groups = new Map<string, AttendanceRecord>();
  const byAbsensiId = new Map<number, AttendanceRecord>();
  for (const r of absRows) {
    const kelasId: number | null = M.one(r.siswa)?.kelas_id ?? null;
    const key = `${r.tanggal}|${kelasId ?? 0}|${r.mapel_id ?? 0}`;
    let rec = groups.get(key);
    if (!rec) {
      rec = {
        id: `att-${r.tanggal}-${kelasId ?? 0}-${r.mapel_id ?? 0}`,
        date: r.tanggal,
        className: M.kelasNameFromId(l, kelasId),
        subject: M.mapelNameFromId(l, r.mapel_id) || undefined,
        academicYear: r.tahun_ajaran ?? aktif?.nama ?? '',
        semester: r.semester === 'Genap' ? 'Genap' : 'Ganjil',
        records: {},
        notes: {},
        recordedBy: r.pencatat_id ?? '',
        recordedByName: r.nama_pencatat ?? '',
        updatedAt: r.updated_at ?? new Date().toISOString(),
      };
      groups.set(key, rec);
    }
    rec.records[String(r.siswa_id)] = M.attendanceFromDb(r.status);
    byAbsensiId.set(r.id, rec);
  }

  const studentJournals: StudentJournalEntry[] = [];
  for (const n of noteRows) {
    const rec = n.absensi_id != null ? byAbsensiId.get(n.absensi_id) : undefined;
    const s = M.one(n.siswa);
    if (rec) rec.notes = { ...(rec.notes ?? {}), [String(n.siswa_id)]: n.catatan ?? '' };
    studentJournals.push({
      id: `student-note-${n.id}`,
      recordType: 'student_note',
      sourceAttendanceId: rec?.id ?? '',
      studentId: String(n.siswa_id),
      studentName: s?.nama ?? '',
      className: M.kelasNameFromId(l, s?.kelas_id),
      date: n.tanggal,
      subject: M.mapelNameFromId(l, n.mapel_id) || 'Mata Pelajaran',
      note: n.catatan ?? '',
      teacherId: n.guru_id ?? '',
      teacherName: n.nama_guru ?? '',
      createdAt: n.created_at ?? '',
    });
  }

  const attendances = Array.from(groups.values()).sort((a, b) => b.date.localeCompare(a.date));
  studentJournals.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { attendances, studentJournals };
}

async function fetchJournals(l: M.Lookups): Promise<Journal[]> {
  const rows = await fetchAll((from, to) =>
    supabase
      .from('jurnal_guru')
      .select('id, tanggal, guru_id, nama_guru, nama_mapel, kelas_id, jam_pelajaran, topik, kegiatan, catatan, status, created_at')
      .order('id')
      .range(from, to),
  );
  return rows
    .map((r): Journal => ({
      id: String(r.id),
      date: r.tanggal,
      teacherId: r.guru_id ?? '',
      teacherName: r.nama_guru ?? '',
      subject: r.nama_mapel ?? '',
      className: M.kelasNameFromId(l, r.kelas_id),
      lessonHours: r.jam_pelajaran ?? '',
      topic: r.topik ?? '',
      activity: r.kegiatan ?? '',
      notes: r.catatan ?? undefined,
      status: M.journalStatusFromDb(r.status),
      createdAt: r.created_at ?? '',
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function fetchBehaviors(l: M.Lookups): Promise<BehaviorRecord[]> {
  const rows = await fetchAll((from, to) =>
    supabase
      .from('catatan_perilaku')
      .select('id, siswa_id, tanggal, kategori, deskripsi, tindakan_pembinaan, status, poin, created_at, siswa:siswa_id(nama, kelas_id), pencatat:pencatat_id(nama_lengkap)')
      .order('id')
      .range(from, to),
  );
  return rows
    .map((r): BehaviorRecord & { _created: string } => {
      const s = M.one(r.siswa);
      return {
        id: String(r.id),
        studentId: String(r.siswa_id),
        studentName: s?.nama ?? '',
        className: M.kelasNameFromId(l, s?.kelas_id),
        date: r.tanggal,
        category: r.kategori,
        description: r.deskripsi ?? '',
        coachingAction: r.tindakan_pembinaan ?? '',
        recordedBy: M.one(r.pencatat)?.nama_lengkap ?? '',
        status: M.behaviorStatusFromDb(r.status),
        points: r.poin ?? undefined,
        _created: r.created_at ?? '',
      };
    })
    .sort((a, b) => b._created.localeCompare(a._created))
    .map(({ _created, ...rest }) => rest);
}

async function fetchCounselings(l: M.Lookups): Promise<CounselingRecord[]> {
  const rows = await fetchAll((from, to) =>
    supabase
      .from('konseling')
      .select('id, siswa_id, tanggal, jenis_layanan, ringkasan_masalah, rencana_tindak_lanjut, status_tindak_lanjut, konselor_id, catatan, created_at, siswa:siswa_id(nama, kelas_id), konselor:konselor_id(nama_lengkap)')
      .order('id')
      .range(from, to),
  );
  return rows
    .map((r): CounselingRecord & { _created: string } => {
      const s = M.one(r.siswa);
      return {
        id: String(r.id),
        studentId: String(r.siswa_id),
        studentName: s?.nama ?? '',
        className: M.kelasNameFromId(l, s?.kelas_id),
        date: r.tanggal,
        serviceType: r.jenis_layanan,
        issueSummary: r.ringkasan_masalah ?? '',
        actionPlan: r.rencana_tindak_lanjut ?? '',
        followUpStatus: M.followUpFromDb(r.status_tindak_lanjut),
        counselorId: r.konselor_id ?? '',
        counselorName: M.one(r.konselor)?.nama_lengkap ?? '',
        notes: r.catatan ?? undefined,
        _created: r.created_at ?? '',
      };
    })
    .sort((a, b) => b._created.localeCompare(a._created))
    .map(({ _created, ...rest }) => rest);
}

async function fetchAssessments(): Promise<Assessment[]> {
  const rows = await fetchAll((from, to) =>
    supabase
      .from('penilaian')
      .select('id, semester, jenis_penilaian, guru_id, tanggal, kkm, created_at, tahun:tahun_ajaran_id(nama), kelas:kelas_id(nama), mapel:mapel_id(nama), guru:guru_id(nama_lengkap), penilaian_siswa(siswa_id, skor, catatan)')
      .order('id')
      .range(from, to),
  );
  return rows
    .map((r): Assessment & { _created: string } => {
      const scores: Assessment['scores'] = {};
      for (const s of (r.penilaian_siswa ?? []) as Row[]) {
        scores[String(s.siswa_id)] = { score: Number(s.skor ?? 0), note: s.catatan ?? undefined };
      }
      return {
        id: String(r.id),
        academicYear: M.one(r.tahun)?.nama ?? '',
        semester: r.semester === 'Genap' ? 'Genap' : 'Ganjil',
        className: M.one(r.kelas)?.nama ?? '',
        subject: M.one(r.mapel)?.nama ?? '',
        assessmentType: r.jenis_penilaian,
        teacherId: r.guru_id ?? '',
        teacherName: M.one(r.guru)?.nama_lengkap ?? '',
        date: r.tanggal ?? '',
        kkm: Number(r.kkm ?? 75),
        scores,
        _created: r.created_at ?? '',
      };
    })
    .sort((a, b) => b._created.localeCompare(a._created))
    .map(({ _created, ...rest }) => rest);
}

async function fetchSettings(l: M.Lookups): Promise<{ setting: SchoolSetting; rowId: number } | null> {
  const { data, error } = await supabase.from('pengaturan_sekolah').select('*').order('id').limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const tahun = l.tahun.find(t => t.id === data.tahun_ajaran_aktif_id) ?? l.tahun.find(t => t.aktif);
  return {
    rowId: data.id,
    setting: {
      id: 'main-setting',
      schoolName: data.nama_sekolah ?? initialSchoolSetting.schoolName,
      npsn: data.npsn ?? '',
      address: data.alamat ?? '',
      subdistrict: data.kecamatan ?? '',
      district: data.kabupaten ?? '',
      province: data.provinsi ?? '',
      postalCode: data.kode_pos ?? '',
      phone: data.telepon ?? '',
      email: data.email ?? '',
      website: data.website ?? '',
      principal: data.kepala_sekolah ?? '',
      principalNip: data.nip_kepala_sekolah ?? '',
      activeAcademicYear: tahun?.nama ?? initialSchoolSetting.activeAcademicYear,
      activeSemester: data.semester_aktif === 'Genap' ? 'Genap' : 'Ganjil',
      effectiveDays: Number(data.hari_efektif ?? initialSchoolSetting.effectiveDays),
    },
  };
}

async function fetchExtracurriculars(): Promise<string[]> {
  const { data, error } = await supabase.from('ekstrakurikuler').select('nama').order('nama');
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Row) => String(r.nama));
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, currentUser } = useAuth();
  const userId = firebaseUser?.uid ?? null;

  const [students, setStudents] = useState<Student[]>(() => loadLocal('students', []));
  const [teachers, setTeachers] = useState<Teacher[]>(() => loadLocal('teachers', []));
  const [classes, setClasses] = useState<string[]>(() => loadLocal('classes', [...SCHOOL_CLASSES]));
  const [subjects, setSubjects] = useState<string[]>(() => loadLocal('subjects', [...SCHOOL_SUBJECTS]));
  const [extracurriculars, setExtracurriculars] = useState<string[]>(() => loadLocal('extracurriculars', ['Pramuka', 'Tahfidz', 'Hadroh', 'Olahraga']));
  const [attendances, setAttendances] = useState<AttendanceRecord[]>(() => loadLocal('attendances', []));
  const [journals, setJournals] = useState<Journal[]>(() => loadLocal('journals', []));
  const [studentJournals, setStudentJournals] = useState<StudentJournalEntry[]>(() => loadLocal('student_journals', []));
  const [behaviors, setBehaviors] = useState<BehaviorRecord[]>(() => loadLocal('behaviors', []));
  const [counselings, setCounselings] = useState<CounselingRecord[]>(() => loadLocal('counselings', []));
  const [assessments, setAssessments] = useState<Assessment[]>(() => loadLocal('assessments', []));
  const [settings, setSettings] = useState<SchoolSetting>(() => loadLocal('settings', initialSchoolSetting));
  const [isSyncing, setIsSyncing] = useState(false);

  const lookups = useRef<M.Lookups>(loadLocal('lookups', M.EMPTY_LOOKUPS));
  const settingsRowId = useRef<number>(1);

  const refreshMaster = async () => {
    const l = await fetchLookups();
    lookups.current = l;
    saveLocal('lookups', l);
    if (l.kelas.length) { const v = l.kelas.map(k => k.nama); setClasses(v); saveLocal('classes', v); }
    if (l.mapel.length) { const v = l.mapel.map(m => m.nama); setSubjects(v); saveLocal('subjects', v); }
  };

  const refreshSlice = async (slice: Slice) => {
    const l = lookups.current;
    switch (slice) {
      case 'students': { const v = await fetchStudents(l); setStudents(v); saveLocal('students', v); break; }
      case 'teachers': { const v = await fetchTeachers(); setTeachers(v); saveLocal('teachers', v); break; }
      case 'attendance': {
        const v = await fetchAttendance(l);
        setAttendances(v.attendances); saveLocal('attendances', v.attendances);
        setStudentJournals(v.studentJournals); saveLocal('student_journals', v.studentJournals);
        break;
      }
      case 'journals': { const v = await fetchJournals(l); setJournals(v); saveLocal('journals', v); break; }
      case 'behaviors': { const v = await fetchBehaviors(l); setBehaviors(v); saveLocal('behaviors', v); break; }
      case 'counselings': { const v = await fetchCounselings(l); setCounselings(v); saveLocal('counselings', v); break; }
      case 'assessments': { const v = await fetchAssessments(); setAssessments(v); saveLocal('assessments', v); break; }
      case 'settings': {
        const v = await fetchSettings(l);
        if (v) { settingsRowId.current = v.rowId; setSettings(v.setting); saveLocal('settings', v.setting); }
        break;
      }
      case 'extracurriculars': { const v = await fetchExtracurriculars(); setExtracurriculars(v); saveLocal('extracurriculars', v); break; }
    }
  };

  const ALL_SLICES: Slice[] = ['students', 'teachers', 'attendance', 'journals', 'behaviors', 'counselings', 'assessments', 'settings', 'extracurriculars'];

  const refreshAll = async () => {
    setIsSyncing(true);
    try {
      await refreshMaster();
      const results = await Promise.allSettled(ALL_SLICES.map(refreshSlice));
      results.forEach((r, i) => {
        if (r.status === 'rejected') console.warn(`Sinkronisasi ${ALL_SLICES[i]} gagal:`, r.reason);
      });
    } catch (error) {
      console.warn('Sinkronisasi data master gagal (mode offline):', error);
    } finally {
      setIsSyncing(false);
    }
  };

  // Selalu pakai fungsi terbaru di dalam effect/realtime.
  const refreshAllRef = useRef(refreshAll);
  refreshAllRef.current = refreshAll;
  const refreshSliceRef = useRef(refreshSlice);
  refreshSliceRef.current = refreshSlice;

  useEffect(() => {
    if (!userId || !currentUser) {
      setIsSyncing(false);
      return;
    }
    let active = true;
    void refreshAllRef.current();

    const timers: Record<string, ReturnType<typeof setTimeout>> = {};
    const schedule = (slice: Slice) => {
      clearTimeout(timers[slice]);
      timers[slice] = setTimeout(() => {
        if (active) void refreshSliceRef.current(slice).catch(e => console.warn(`Realtime ${slice}:`, e));
      }, 500);
    };

    const channel = supabase.channel('simpatik-data');
    const watch = (table: string, slice: Slice) => {
      channel.on('postgres_changes', { event: '*' as const, schema: 'public', table }, () => schedule(slice));
    };
    watch('siswa', 'students');
    watch('tenaga_pendidik', 'teachers');
    watch('absensi', 'attendance');
    watch('catatan_jurnal_siswa', 'attendance');
    watch('jurnal_guru', 'journals');
    watch('catatan_perilaku', 'behaviors');
    watch('konseling', 'counselings');
    watch('penilaian', 'assessments');
    watch('penilaian_siswa', 'assessments');
    watch('pengaturan_sekolah', 'settings');
    watch('ekstrakurikuler', 'extracurriculars');
    channel.subscribe();

    const onOnline = () => void refreshAllRef.current();
    window.addEventListener('online', onOnline);

    return () => {
      active = false;
      Object.values(timers).forEach(clearTimeout);
      window.removeEventListener('online', onOnline);
      void supabase.removeChannel(channel);
    };
  }, [userId, currentUser?.role]);

  // Jalankan penulisan ke database lalu segarkan bagian data yang terpengaruh.
  const mutate = async (action: string, slices: Slice[], work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      return fail(action, error);
    }
    await Promise.allSettled(slices.map(refreshSlice));
  };

  // ---- Absensi ----
  const saveAttendance = (record: AttendanceRecord) =>
    mutate('menyimpan absensi', ['attendance'], async () => {
      const l = lookups.current;
      const mapelId = M.mapelIdFromName(l, record.subject);
      const pencatat = M.isUuid(record.recordedBy) ? record.recordedBy : userId;
      const now = new Date().toISOString();

      const rows: Row[] = [];
      for (const [sid, status] of Object.entries(record.records || {})) {
        const siswaId = M.toNumberId(sid);
        if (!siswaId) continue;
        rows.push({
          siswa_id: siswaId,
          mapel_id: mapelId,
          tanggal: record.date,
          status: M.attendanceToDb(status),
          pencatat_id: pencatat,
          nama_pencatat: record.recordedByName || null,
          tahun_ajaran: record.academicYear || null,
          semester: record.semester || null,
          updated_at: now,
        });
      }
      if (!rows.length) return;

      const saved = await supabase.from('absensi').upsert(rows, { onConflict: 'siswa_id,mapel_id,tanggal' }).select('id, siswa_id');
      check(saved);
      const absensiIdBySiswa = new Map<number, number>((saved.data ?? []).map((r: Row) => [r.siswa_id as number, r.id as number]));

      const withNote: Row[] = [];
      const withoutNote: number[] = [];
      for (const row of rows) {
        const absensiId = absensiIdBySiswa.get(row.siswa_id);
        if (!absensiId) continue;
        const note = String(record.notes?.[String(row.siswa_id)] ?? '').trim();
        if (note) {
          withNote.push({
            absensi_id: absensiId,
            siswa_id: row.siswa_id,
            tanggal: record.date,
            mapel_id: mapelId,
            catatan: note,
            guru_id: pencatat,
            nama_guru: record.recordedByName || null,
          });
        } else {
          withoutNote.push(absensiId);
        }
      }
      if (withNote.length) check(await supabase.from('catatan_jurnal_siswa').upsert(withNote, { onConflict: 'absensi_id,siswa_id' }));
      if (withoutNote.length) check(await supabase.from('catatan_jurnal_siswa').delete().in('absensi_id', withoutNote));
    });

  // ---- Jurnal guru ----
  const addJournal = (data: Omit<Journal, 'id' | 'createdAt'>) =>
    mutate('menyimpan jurnal', ['journals'], async () => {
      const l = lookups.current;
      check(await supabase.from('jurnal_guru').insert({
        tanggal: data.date,
        guru_id: M.isUuid(data.teacherId) ? data.teacherId : userId,
        nama_guru: data.teacherName || null,
        mapel_id: M.mapelIdFromName(l, data.subject),
        nama_mapel: data.subject,
        kelas_id: M.kelasIdFromName(l, data.className),
        jam_pelajaran: data.lessonHours,
        topik: data.topic,
        kegiatan: data.activity,
        catatan: M.emptyToNull(data.notes),
        status: M.journalStatusToDb(data.status),
      }));
    });

  const updateJournal = (id: string, p: Partial<Journal>) =>
    mutate('memperbarui jurnal', ['journals'], async () => {
      const l = lookups.current;
      const patch: Row = {};
      if (p.date !== undefined) patch.tanggal = p.date;
      if (p.teacherName !== undefined) patch.nama_guru = p.teacherName;
      if (p.subject !== undefined) { patch.nama_mapel = p.subject; patch.mapel_id = M.mapelIdFromName(l, p.subject); }
      if (p.className !== undefined) patch.kelas_id = M.kelasIdFromName(l, p.className);
      if (p.lessonHours !== undefined) patch.jam_pelajaran = p.lessonHours;
      if (p.topic !== undefined) patch.topik = p.topic;
      if (p.activity !== undefined) patch.kegiatan = p.activity;
      if (p.notes !== undefined) patch.catatan = M.emptyToNull(p.notes);
      if (p.status !== undefined) patch.status = M.journalStatusToDb(p.status);
      if (!Object.keys(patch).length) return;
      check(await supabase.from('jurnal_guru').update(patch).eq('id', Number(id)));
    });

  const deleteJournal = (id: string) =>
    mutate('menghapus jurnal', ['journals'], async () => {
      check(await supabase.from('jurnal_guru').delete().eq('id', Number(id)));
    });

  // ---- Catatan perilaku ----
  const addBehavior = (data: Omit<BehaviorRecord, 'id'>) =>
    mutate('menyimpan catatan perilaku', ['behaviors'], async () => {
      const siswaId = M.toNumberId(data.studentId);
      if (!siswaId) throw new Error('Siswa tidak valid.');
      check(await supabase.from('catatan_perilaku').insert({
        siswa_id: siswaId,
        tanggal: data.date,
        kategori: data.category,
        deskripsi: data.description,
        tindakan_pembinaan: M.emptyToNull(data.coachingAction),
        pencatat_id: userId,
        status: M.behaviorStatusToDb(data.status),
        poin: data.points ?? null,
      }));
    });

  const updateBehavior = (id: string, p: Partial<BehaviorRecord>) =>
    mutate('memperbarui catatan perilaku', ['behaviors'], async () => {
      const patch: Row = {};
      if (p.date !== undefined) patch.tanggal = p.date;
      if (p.category !== undefined) patch.kategori = p.category;
      if (p.description !== undefined) patch.deskripsi = p.description;
      if (p.coachingAction !== undefined) patch.tindakan_pembinaan = M.emptyToNull(p.coachingAction);
      if (p.status !== undefined) patch.status = M.behaviorStatusToDb(p.status);
      if (p.points !== undefined) patch.poin = p.points;
      if (!Object.keys(patch).length) return;
      check(await supabase.from('catatan_perilaku').update(patch).eq('id', Number(id)));
    });

  const deleteBehavior = (id: string) =>
    mutate('menghapus catatan perilaku', ['behaviors'], async () => {
      check(await supabase.from('catatan_perilaku').delete().eq('id', Number(id)));
    });

  // ---- Konseling (hanya admin & guru BK yang lolos RLS) ----
  const addCounseling = (data: Omit<CounselingRecord, 'id'>) =>
    mutate('menyimpan data konseling', ['counselings'], async () => {
      const siswaId = M.toNumberId(data.studentId);
      if (!siswaId) throw new Error('Siswa tidak valid.');
      check(await supabase.from('konseling').insert({
        siswa_id: siswaId,
        tanggal: data.date,
        jenis_layanan: data.serviceType,
        ringkasan_masalah: data.issueSummary,
        rencana_tindak_lanjut: M.emptyToNull(data.actionPlan),
        status_tindak_lanjut: M.followUpToDb(data.followUpStatus),
        konselor_id: M.isUuid(data.counselorId) ? data.counselorId : userId,
        catatan: M.emptyToNull(data.notes),
      }));
    });

  const updateCounseling = (id: string, p: Partial<CounselingRecord>) =>
    mutate('memperbarui data konseling', ['counselings'], async () => {
      const patch: Row = {};
      if (p.date !== undefined) patch.tanggal = p.date;
      if (p.serviceType !== undefined) patch.jenis_layanan = p.serviceType;
      if (p.issueSummary !== undefined) patch.ringkasan_masalah = p.issueSummary;
      if (p.actionPlan !== undefined) patch.rencana_tindak_lanjut = M.emptyToNull(p.actionPlan);
      if (p.followUpStatus !== undefined) patch.status_tindak_lanjut = M.followUpToDb(p.followUpStatus);
      if (p.notes !== undefined) patch.catatan = M.emptyToNull(p.notes);
      if (!Object.keys(patch).length) return;
      check(await supabase.from('konseling').update(patch).eq('id', Number(id)));
    });

  const deleteCounseling = (id: string) =>
    mutate('menghapus data konseling', ['counselings'], async () => {
      check(await supabase.from('konseling').delete().eq('id', Number(id)));
    });

  // ---- Penilaian ----
  const saveAssessment = (a: Assessment) =>
    mutate('menyimpan penilaian', ['assessments'], async () => {
      const l = lookups.current;
      const tahun = l.tahun.find(t => t.nama === a.academicYear) ?? l.tahun.find(t => t.aktif);
      const kelasId = M.kelasIdFromName(l, a.className);
      const mapelId = M.mapelIdFromName(l, a.subject);
      if (!tahun || !kelasId || !mapelId) throw new Error('Kelas, mata pelajaran, atau tahun ajaran tidak dikenali.');

      const base = {
        guru_id: M.isUuid(a.teacherId) ? a.teacherId : userId,
        tanggal: a.date || null,
        kkm: a.kkm,
      };
      const existing = await supabase
        .from('penilaian')
        .select('id')
        .eq('tahun_ajaran_id', tahun.id)
        .eq('semester', a.semester)
        .eq('kelas_id', kelasId)
        .eq('mapel_id', mapelId)
        .eq('jenis_penilaian', a.assessmentType)
        .maybeSingle();
      check(existing);

      let penilaianId: number;
      if (existing.data) {
        penilaianId = existing.data.id;
        check(await supabase.from('penilaian').update(base).eq('id', penilaianId));
      } else {
        const created = await supabase
          .from('penilaian')
          .insert({ tahun_ajaran_id: tahun.id, semester: a.semester, kelas_id: kelasId, mapel_id: mapelId, jenis_penilaian: a.assessmentType, ...base })
          .select('id')
          .single();
        check(created);
        penilaianId = created.data!.id;
      }

      const rows: Row[] = [];
      for (const [sid, sc] of Object.entries(a.scores || {})) {
        const siswaId = M.toNumberId(sid);
        if (!siswaId) continue;
        const value = Number(sc.score);
        rows.push({
          penilaian_id: penilaianId,
          siswa_id: siswaId,
          skor: Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null,
          catatan: M.emptyToNull(sc.note),
        });
      }
      if (rows.length) check(await supabase.from('penilaian_siswa').upsert(rows, { onConflict: 'penilaian_id,siswa_id' }));

      let cleanup = supabase.from('penilaian_siswa').delete().eq('penilaian_id', penilaianId);
      if (rows.length) cleanup = cleanup.not('siswa_id', 'in', `(${rows.map(r => r.siswa_id).join(',')})`);
      check(await cleanup);
    });

  // ---- Guru ----
  const teacherPatch = (p: Partial<Teacher>): Row => {
    const patch: Row = {};
    if (p.name !== undefined) patch.nama_lengkap = p.name.trim();
    if (p.nip !== undefined) patch.nip = M.emptyToNull(p.nip);
    if (p.email !== undefined) patch.email = M.emptyToNull(p.email)?.toLowerCase() ?? null;
    if (p.role !== undefined) patch.peran = M.peranFromRole(p.role);
    if (p.subject !== undefined) patch.bidang = M.emptyToNull(p.subject);
    if (p.assignedClass !== undefined) patch.kelas_diampu = M.emptyToNull(p.assignedClass);
    if (p.status !== undefined) patch.status = M.teacherStatusToDb(p.status);
    return patch;
  };

  const addTeacher = (data: Omit<Teacher, 'id'>) =>
    mutate('menambah guru', ['teachers'], async () => {
      check(await supabase.from('tenaga_pendidik').insert(teacherPatch(data)));
    });

  const updateTeacher = (id: string, p: Partial<Teacher>) =>
    mutate('memperbarui guru', ['teachers'], async () => {
      const patch = teacherPatch(p);
      if (!Object.keys(patch).length) return;
      check(await supabase.from('tenaga_pendidik').update(patch).eq('id', id));
    });

  const deleteTeacher = (id: string) =>
    mutate('menghapus guru', ['teachers'], async () => {
      check(await supabase.from('tenaga_pendidik').delete().eq('id', id));
    });

  // ---- Master data ----
  const addClass = async (_name: string) => { /* kelas VII/VIII/IX bersifat tetap */ };
  const deleteClass = async (_name: string) => { /* kelas VII/VIII/IX bersifat tetap */ };

  const addSubject = (name: string) =>
    mutate('menambah mata pelajaran', [], async () => {
      const value = name.trim();
      if (!value || subjects.includes(value)) return;
      check(await supabase.from('mapel').insert({ nama: value }));
      await refreshMaster();
    });

  const deleteSubject = (name: string) =>
    mutate('menghapus mata pelajaran', [], async () => {
      check(await supabase.from('mapel').delete().eq('nama', name));
      await refreshMaster();
    });

  const addExtracurricular = (name: string) =>
    mutate('menambah ekstrakurikuler', ['extracurriculars'], async () => {
      const value = name.trim();
      if (!value || extracurriculars.includes(value)) return;
      check(await supabase.from('ekstrakurikuler').insert({ nama: value }));
    });

  const deleteExtracurricular = (name: string) =>
    mutate('menghapus ekstrakurikuler', ['extracurriculars'], async () => {
      check(await supabase.from('ekstrakurikuler').delete().eq('nama', name));
    });

  // ---- Siswa ----
  const studentPatch = (p: Partial<Student>): Row => {
    const l = lookups.current;
    const patch: Row = {};
    if (p.name !== undefined) patch.nama = p.name.trim();
    if (p.nis !== undefined) patch.nis = M.emptyToNull(p.nis);
    if (p.nisn !== undefined) patch.nisn = M.emptyToNull(p.nisn);
    if (p.gender !== undefined) patch.jenis_kelamin = p.gender;
    if (p.className !== undefined) patch.kelas_id = M.kelasIdFromName(l, p.className);
    if (p.status !== undefined) patch.status = M.studentStatusToDb(p.status);
    if (p.parentName !== undefined) patch.nama_wali = M.emptyToNull(p.parentName);
    if (p.parentPhone !== undefined) patch.no_hp_wali = M.emptyToNull(p.parentPhone);
    return patch;
  };

  const addStudent = (data: Omit<Student, 'id'>) =>
    mutate('menambah siswa', ['students'], async () => {
      check(await supabase.from('siswa').insert(studentPatch(data)));
    });

  const updateStudent = (id: string, p: Partial<Student>) =>
    mutate('memperbarui siswa', ['students'], async () => {
      const patch = studentPatch(p);
      if (!Object.keys(patch).length) return;
      check(await supabase.from('siswa').update(patch).eq('id', Number(id)));
    });

  const deleteStudent = (id: string) =>
    mutate('menghapus siswa', ['students'], async () => {
      check(await supabase.from('siswa').delete().eq('id', Number(id)));
    });

  // ---- Pengaturan sekolah ----
  const updateSettings = (p: Partial<SchoolSetting>) =>
    mutate('menyimpan pengaturan sekolah', ['settings'], async () => {
      const l = lookups.current;
      const patch: Row = { updated_at: new Date().toISOString() };
      if (p.schoolName !== undefined) patch.nama_sekolah = p.schoolName;
      if (p.npsn !== undefined) patch.npsn = M.emptyToNull(p.npsn);
      if (p.address !== undefined) patch.alamat = M.emptyToNull(p.address);
      if (p.subdistrict !== undefined) patch.kecamatan = M.emptyToNull(p.subdistrict);
      if (p.district !== undefined) patch.kabupaten = M.emptyToNull(p.district);
      if (p.province !== undefined) patch.provinsi = M.emptyToNull(p.province);
      if (p.postalCode !== undefined) patch.kode_pos = M.emptyToNull(p.postalCode);
      if (p.phone !== undefined) patch.telepon = M.emptyToNull(p.phone);
      if (p.email !== undefined) patch.email = M.emptyToNull(p.email);
      if (p.website !== undefined) patch.website = M.emptyToNull(p.website);
      if (p.principal !== undefined) patch.kepala_sekolah = M.emptyToNull(p.principal);
      if (p.principalNip !== undefined) patch.nip_kepala_sekolah = M.emptyToNull(p.principalNip);
      if (p.activeSemester !== undefined) patch.semester_aktif = p.activeSemester;
      if (p.effectiveDays !== undefined) patch.hari_efektif = p.effectiveDays;
      if (p.activeAcademicYear !== undefined) {
        const tahun = l.tahun.find(t => t.nama === p.activeAcademicYear);
        if (tahun) {
          patch.tahun_ajaran_aktif_id = tahun.id;
          check(await supabase.from('tahun_ajaran').update({ aktif: false }).neq('id', tahun.id));
          check(await supabase.from('tahun_ajaran').update({ aktif: true }).eq('id', tahun.id));
          await refreshMaster();
        }
      }
      check(await supabase.from('pengaturan_sekolah').update(patch).eq('id', settingsRowId.current));
    });

  const refreshData = () => {
    void refreshAll();
  };

  return (
    <DataContext.Provider
      value={{
        students,
        teachers,
        classes,
        subjects,
        extracurriculars,
        addTeacher, updateTeacher, deleteTeacher,
        addClass, deleteClass, addSubject, deleteSubject,
        addExtracurricular, deleteExtracurricular,
        attendances,
        journals,
        studentJournals,
        behaviors,
        counselings,
        assessments,
        settings,
        isSyncing,
        saveAttendance,
        addJournal,
        updateJournal,
        deleteJournal,
        addBehavior,
        updateBehavior,
        deleteBehavior,
        addCounseling,
        updateCounseling,
        deleteCounseling,
        saveAssessment,
        addStudent,
        updateStudent,
        deleteStudent,
        updateSettings,
        refreshData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within DataProvider');
  return context;
};
