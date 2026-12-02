import { supabase, SIMPATIK_TABLES } from './supabase';
import type { Student, Teacher, UserRole } from '../types';

type DbRow = Record<string, any>;
const asText = (value: unknown) => value == null ? '' : String(value);
const classLabel = (row: DbRow | null | undefined) => asText(row?.nama || row?.tingkat);
const normalizeGender = (value: unknown): Student['gender'] => {
  const gender = asText(value).trim().toLowerCase();
  if (['p', 'perempuan', 'female', 'wanita'].includes(gender)) return 'P';
  return 'L';
};
const normalizeRole = (value: unknown): UserRole => {
  const role = asText(value).trim().toLowerCase();
  const allowed: UserRole[] = ['super_admin', 'kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk'];
  if (role === 'admin') return 'super_admin';
  return allowed.includes(role as UserRole) ? role as UserRole : 'guru';
};
const normalizeStudentStatus = (value: unknown): Student['status'] => {
  const status = asText(value).trim().toLowerCase();
  if (status === 'disetujui' || status === 'aktif') return 'Aktif';
  if (status === 'lulus') return 'Lulus';
  if (status === 'mutasi') return 'Mutasi';
  return 'menunggu';
};
const normalizeTeacherStatus = (value: unknown): Teacher['status'] => {
  const status = asText(value).trim().toLowerCase();
  return ['cuti', 'nonaktif', 'tidak aktif'].includes(status) ? 'Cuti' : 'Aktif';
};
const isDbNumericId = (value?: string) => Boolean(value && /^\d+$/.test(value));
const isUuid = (value?: string) => Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));

export async function loadSupabaseMasterData() {
  const [studentsRes, teachersRes, classesRes, subjectsRes, extrasRes, settingsRes, yearsRes, groupsRes] = await Promise.all([
    supabase.from(SIMPATIK_TABLES.students).select('*,kelas(nama,tingkat)'),
    supabase.from(SIMPATIK_TABLES.teachers).select('*'),
    supabase.from(SIMPATIK_TABLES.classes).select('*').order('tingkat'),
    supabase.from(SIMPATIK_TABLES.subjects).select('*').order('nama'),
    supabase.from(SIMPATIK_TABLES.extracurriculars).select('*').order('nama'),
    supabase.from(SIMPATIK_TABLES.schoolSettings).select('*').limit(1),
    supabase.from(SIMPATIK_TABLES.academicYears).select('*').order('mulai', { ascending: false }),
    supabase.from(SIMPATIK_TABLES.classGroups).select('*,kelas(nama,tingkat),tahun_ajaran(nama)'),
  ]);
  const errors = [studentsRes, teachersRes, classesRes, subjectsRes, extrasRes, settingsRes, yearsRes, groupsRes]
    .filter(r => r.error).map(r => r.error!.message);
  if (errors.length) throw new Error('Supabase master-data read failed: ' + errors.join('; '));

  const students: Student[] = (studentsRes.data || []).map((r: DbRow) => ({
    id: asText(r.id), nis: asText(r.nis), nisn: asText(r.nisn), name: asText(r.nama),
    gender: normalizeGender(r.jenis_kelamin), className: classLabel(r.kelas),
    status: normalizeStudentStatus(r.status),
    parentPhone: asText(r.no_hp_wali || r.no_hp), parentName: asText(r.nama_wali || r.nama_ayah),
  }));
  const teachers: Teacher[] = (teachersRes.data || []).map((r: DbRow) => ({
    id: asText(r.id), nip: asText(r.nip), name: asText(r.nama_lengkap), email: asText(r.email),
    role: normalizeRole(r.peran), subject: asText(r.bidang), assignedClass: asText(r.kelas_diampu),
    status: normalizeTeacherStatus(r.status),
  }));
  return {
    students, teachers,
    classes: (classesRes.data || []).map((r: DbRow) => asText(r.nama)).filter(Boolean),
    subjects: (subjectsRes.data || []).map((r: DbRow) => asText(r.nama)).filter(Boolean),
    extracurriculars: (extrasRes.data || []).map((r: DbRow) => asText(r.nama)).filter(Boolean),
    classGroups: groupsRes.data || [], academicYears: yearsRes.data || [],
    settings: settingsRes.data?.[0] || null,
  };
}

export async function saveSupabaseStudent(student: Omit<Student, 'id'> & { id?: string }) {
  const { data: classes, error: classError } = await supabase.from(SIMPATIK_TABLES.classes).select('id,nama,tingkat');
  if (classError) throw classError;
  const classId = (classes || []).find((c: DbRow) => c.nama === student.className || String(c.tingkat) === student.className)?.id;
  if (!classId) throw new Error('Kelas siswa tidak ditemukan di master Supabase: ' + student.className);
  const payload = {
    nama: student.name, nis: student.nis || null, nisn: student.nisn || null, kelas_id: classId,
    jenis_kelamin: student.gender === 'L' ? 'Laki-laki' : 'Perempuan', status: student.status,
    no_hp_wali: student.parentPhone || null, nama_wali: student.parentName || null,
  };
  const shouldUpdate = isDbNumericId(student.id);
  const query = shouldUpdate
    ? supabase.from(SIMPATIK_TABLES.students).update(payload).eq('id', student.id).select().single()
    : supabase.from(SIMPATIK_TABLES.students).insert(payload).select().single();
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function deleteSupabaseStudent(id: string) {
  if (!isDbNumericId(id)) return;
  const { error } = await supabase.from(SIMPATIK_TABLES.students).delete().eq('id', id);
  if (error) throw error;
}

export async function saveSupabaseTeacher(teacher: Partial<Teacher> & { id?: string }) {
  const payload = {
    nip: teacher.nip || null, nama_lengkap: teacher.name || '', email: teacher.email || null,
    peran: teacher.role || 'guru', bidang: teacher.subject || null,
    kelas_diampu: teacher.assignedClass || null, status: teacher.status || 'Aktif',
  };
  const shouldUpdate = isUuid(teacher.id);
  const query = shouldUpdate
    ? supabase.from(SIMPATIK_TABLES.teachers).update(payload).eq('id', teacher.id).select().single()
    : supabase.from(SIMPATIK_TABLES.teachers).insert(payload).select().single();
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function deleteSupabaseTeacher(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase.from(SIMPATIK_TABLES.teachers).delete().eq('id', id);
  if (error) throw error;
}

export async function saveSupabaseSchoolSetting(values: Record<string, unknown>) {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.schoolSettings).upsert(values).select().single();
  if (error) throw error;
  return data;
}


/**
 * Read the student directory from the canonical Supabase table.
 * Only fields needed by the master-student list are selected.
 */
export async function loadSupabaseStudents(existingStudents: Student[] = []): Promise<Student[]> {
  // Anonymous test access is intentionally limited to directory fields only.
  const { data, error } = await supabase
    .from(SIMPATIK_TABLES.students)
    .select('id,nisn,nama,status,kelas_id,kelas(nama,tingkat)')
    .order('nama');

  if (error) throw new Error('Gagal membaca data siswa Supabase: ' + error.message);

  return (data || []).map((row: DbRow) => {
    const previous = existingStudents.find(student => student.id === asText(row.id));
    return {
      id: asText(row.id),
      nis: previous?.nis || '',
      nisn: asText(row.nisn),
      name: asText(row.nama),
      gender: previous?.gender || 'L',
      className: classLabel(row.kelas),
      status: normalizeStudentStatus(row.status),
      parentPhone: previous?.parentPhone,
      parentName: previous?.parentName,
    };
  });
}
