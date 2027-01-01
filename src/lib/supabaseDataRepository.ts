import { supabase, SIMPATIK_TABLES, isSimulationRoutingEnabled } from './supabase';
import type { Student, Teacher, UserRole, AttendanceRecord, Journal, BehaviorRecord, CounselingRecord, Assessment, SchoolSetting, StudentJournalEntry } from '../types';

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
const normalizeStudentStatus = (value: unknown, isActive = true): Student['status'] => {
  if (!isActive) return 'Tidak Aktif';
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

const mapSupabaseTeacher = (row: DbRow): Teacher => ({
  id: asText(row.id), nip: asText(row.nip), name: asText(row.nama_lengkap),
  email: asText(row.email), role: normalizeRole(row.peran), subject: asText(row.bidang),
  assignedClass: asText(row.kelas_diampu), status: normalizeTeacherStatus(row.status),
});

/** Canonical staff directory. This table is independent from Supabase Auth accounts. */
export async function loadSupabaseTeachers(): Promise<Teacher[]> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.teachers)
    .select('id,nip,nama_lengkap,email,peran,bidang,kelas_diampu,status')
    .order('nama_lengkap');
  if (error) throw new Error('Gagal membaca daftar tenaga pendidik Supabase: ' + error.message);
  return (data || []).map((row: DbRow) => mapSupabaseTeacher(row));
}
const isDbNumericId = (value?: string) => Boolean(value && /^\d+$/.test(value));
const isUuid = (value?: string) => Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));

export async function loadSupabaseMasterData() {
  const [studentsRes, teachersRes, classesRes, subjectsRes, extrasRes, settingsRes, yearsRes, groupsRes] = await Promise.all([
    supabase.from(SIMPATIK_TABLES.students).select('*,kelas(nama,tingkat)'),
    supabase.from(SIMPATIK_TABLES.teachers).select('*'),
    supabase.from(SIMPATIK_TABLES.classes).select('*').order('tingkat'),
    supabase.from(SIMPATIK_TABLES.subjects).select('*').order('id'),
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
    status: normalizeStudentStatus(r.status, r.is_aktif !== false), isTahfiz: Boolean(r.is_tahfiz),
    parentPhone: asText(r.no_hp_wali || r.no_hp), parentName: asText(r.nama_wali || r.nama_ayah),
  }));
  const teachers: Teacher[] = (teachersRes.data || []).map((r: DbRow) => mapSupabaseTeacher(r));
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
  const classId = await resolveClassId(student.className);
  const statusMap: Record<Student['status'], string> = {
    Aktif: 'disetujui', 'Tidak Aktif': 'disetujui', menunggu: 'menunggu', Lulus: 'lulus', Mutasi: 'mutasi',
  };
  const payload = {
    nama: student.name.trim(), nis: student.nis?.trim() || null, nisn: student.nisn?.trim() || null,
    kelas_id: classId, jenis_kelamin: student.gender === 'P' ? 'P' : 'L',
    status: statusMap[student.status], is_aktif: student.status !== 'Tidak Aktif', is_tahfiz: Boolean(student.isTahfiz), no_hp_wali: student.parentPhone?.trim() || null,
    nama_wali: student.parentName?.trim() || null,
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
    peran: teacher.role === 'super_admin' ? 'admin' : (teacher.role || 'guru'), bidang: teacher.subject || null,
    kelas_diampu: teacher.assignedClass || null, status: teacher.status === 'Cuti' ? 'cuti' : 'aktif',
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
  const { data: current, error: readError } = await supabase
    .from(SIMPATIK_TABLES.schoolSettings).select('id').order('id').limit(1).maybeSingle();
  if (readError) throw readError;
  const query = current?.id
    ? supabase.from(SIMPATIK_TABLES.schoolSettings).update(values).eq('id', current.id)
    : supabase.from(SIMPATIK_TABLES.schoolSettings).insert(values);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}


export async function loadSupabaseSchoolSetting(): Promise<SchoolSetting | null> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.schoolSettings)
    .select('*,tahun_ajaran(nama)').order('id').limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as DbRow;
  return {
    id: asText(row.id),
    schoolName: asText(row.nama_sekolah),
    npsn: asText(row.npsn),
    address: asText(row.alamat),
    subdistrict: asText(row.kecamatan),
    district: asText(row.kabupaten),
    province: asText(row.provinsi),
    postalCode: asText(row.kode_pos),
    phone: asText(row.telepon),
    email: asText(row.email),
    website: asText(row.website),
    principal: asText(row.kepala_sekolah),
    principalNip: asText(row.nip_kepala_sekolah),
    activeAcademicYear: asText(row.tahun_ajaran?.nama),
    activeSemester: row.semester_aktif === 'Genap' ? 'Genap' : 'Ganjil',
    effectiveDays: Number(row.hari_efektif || 0),
  };
}

export async function saveSupabaseSchoolSettingModel(values: Partial<SchoolSetting>): Promise<void> {
  const payload: Record<string, unknown> = {};
  const fields: Array<[keyof SchoolSetting, string]> = [
    ['schoolName', 'nama_sekolah'], ['npsn', 'npsn'], ['address', 'alamat'],
    ['subdistrict', 'kecamatan'], ['district', 'kabupaten'], ['province', 'provinsi'],
    ['postalCode', 'kode_pos'], ['phone', 'telepon'], ['email', 'email'],
    ['website', 'website'], ['principal', 'kepala_sekolah'],
    ['principalNip', 'nip_kepala_sekolah'], ['activeSemester', 'semester_aktif'],
    ['effectiveDays', 'hari_efektif'],
  ];
  for (const [modelKey, dbKey] of fields) {
    if (values[modelKey] !== undefined) payload[dbKey] = values[modelKey];
  }
  if (values.activeAcademicYear !== undefined) {
    const yearId = await resolveAcademicYearId(values.activeAcademicYear);
    if (!yearId) throw new Error('Tahun ajaran tidak ditemukan: ' + values.activeAcademicYear);
    payload.tahun_ajaran_aktif_id = yearId;
  }
  if (!Object.keys(payload).length) return;
  await saveSupabaseSchoolSetting(payload);
}


/**
 * Read the student directory from the canonical Supabase table.
 * Only fields needed by the master-student list are selected.
 */
export async function loadSupabaseStudents(existingStudents: Student[] = []): Promise<Student[]> {
  // Anonymous test access is intentionally limited to directory fields only.
  const { data, error } = await supabase
    .from(SIMPATIK_TABLES.students)
    .select('id,nis,nisn,nama,jenis_kelamin,status,is_aktif,kelas_id,kelas(nama,tingkat),no_hp_wali,no_hp,nama_wali,nama_ayah,tempat_lahir,tanggal_lahir,is_tahfiz')
    .order('nama');

  if (error) throw new Error('Gagal membaca data siswa Supabase: ' + error.message);

  return (data || []).map((row: DbRow) => {
    return {
      id: asText(row.id),
      nis: asText(row.nis),
      nisn: asText(row.nisn),
      name: asText(row.nama),
      gender: normalizeGender(row.jenis_kelamin),
      className: classLabel(row.kelas),
      status: normalizeStudentStatus(row.status, row.is_aktif !== false),
      isTahfiz: Boolean(row.is_tahfiz),
      parentPhone: asText(row.no_hp_wali || row.no_hp),
      parentName: asText(row.nama_wali || row.nama_ayah),
      birthPlace: asText(row.tempat_lahir),
      birthDate: asText(row.tanggal_lahir),
    };
  });
}


/* -------------------------------------------------------------------------- */
/* Operational-data adapters. These functions translate the existing UI model */
/* to the normalized Supabase schema. They deliberately never fall back to    */
/* Firestore and always surface RLS/schema errors to the caller.               */
/* -------------------------------------------------------------------------- */

const numericId = (value: string, label: string): number => {
  const parsed = Number(value);
  if (!value || !Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(label + ' belum memiliki ID numerik Supabase yang valid: ' + value);
  }
  return parsed;
};

const uuidOrNull = (value?: string): string | null =>
  value && isUuid(value) ? value : null;

async function resolveClassId(className: string): Promise<number> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.classes)
    .select('id,nama,tingkat');
  if (error) throw error;
  const romanLevels: Record<string, number> = { VII: 7, VIII: 8, IX: 9 };
  const normalized = className.trim().toUpperCase();
  const romanPrefix = ['VIII', 'VII', 'IX'].find((level) =>
    normalized === level || normalized.startsWith(level + '-') ||
    normalized.startsWith(level + ' ') || normalized.startsWith(level + '(')
  );
  const requestedLevel = romanLevels[romanPrefix || normalized] ?? Number(normalized);
  const row = (data || []).find((item: DbRow) =>
    String(item.nama).trim().toLowerCase() === className.trim().toLowerCase() ||
    (Number.isFinite(requestedLevel) && Number(item.tingkat) === requestedLevel)
  );
  if (!row) throw new Error('Master kelas tidak ditemukan: ' + className);
  return Number(row.id);
}

async function resolveRombelId(className: string): Promise<number | null> {
  const normalized = className.trim().toUpperCase().replaceAll(' ', '-');
  const isClassGroup = ['VII', 'VIII', 'IX'].some((level) => normalized.startsWith(level + '-'));
  if (!isClassGroup) return null;
  const { data, error } = await supabase.from(SIMPATIK_TABLES.classGroups)
    .select('id,nama').eq('nama', normalized).maybeSingle();
  if (error) throw error;
  return data ? Number(data.id) : null;
}

async function resolveSubjectId(subjectName?: string): Promise<number | null> {
  if (!subjectName?.trim()) return null;
  const { data, error } = await supabase.from(SIMPATIK_TABLES.subjects)
    .select('id,nama').eq('nama', subjectName.trim()).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Mata pelajaran tidak ditemukan: ' + subjectName);
  return Number(data.id);
}

async function resolveAcademicYearId(yearName: string): Promise<number | null> {
  if (!yearName?.trim()) return null;
  const { data, error } = await supabase.from(SIMPATIK_TABLES.academicYears)
    .select('id,nama').eq('nama', yearName.trim()).maybeSingle();
  if (error) throw error;
  return data ? Number(data.id) : null;
}

export async function saveSupabaseAttendance(record: AttendanceRecord, onProgress?: (progress: number) => void): Promise<void> {
  onProgress?.(1);
  const subjectId = await resolveSubjectId(record.subject);
  const teacherId = uuidOrNull(record.recordedBy);
  const savedAttendanceIds = new Map<string, number>();
  const attendanceEntries = Object.entries(record.records || {});
  onProgress?.(2);

  for (const [index, [studentId, status]] of attendanceEntries.entries()) {
    const payload = {
      siswa_id: numericId(studentId, 'Siswa'),
      mapel_id: subjectId,
      tanggal: record.date,
      status: String(status).toLowerCase(),
      pencatat_id: teacherId,
      nama_pencatat: record.recordedByName || null,
      tahun_ajaran: record.academicYear || null,
      semester: record.semester || null,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase.from(SIMPATIK_TABLES.attendance)
      .upsert(payload, { onConflict: 'siswa_id,mapel_id,tanggal' })
      .select('id,siswa_id').single();
    if (error) throw error;
    savedAttendanceIds.set(String(studentId), Number(data.id));
    onProgress?.(Math.max(2, Math.round(2 + ((index + 1) / Math.max(attendanceEntries.length, 1)) * 78)));
  }

  const noteRows = Object.entries(record.notes || {})
    .map(([studentId, note]) => ({
      absensi_id: savedAttendanceIds.get(studentId),
      siswa_id: numericId(studentId, 'Siswa'),
      tanggal: record.date,
      mapel_id: subjectId,
      catatan: String(note || '').trim(),
      guru_id: teacherId,
      nama_guru: record.recordedByName || null,
    }))
    .filter(row => row.absensi_id && row.catatan);

  const attendanceIds = [...savedAttendanceIds.values()];
  onProgress?.(84);
  if (attendanceIds.length) {
    // Replace notes only for the attendance rows included in this save, so
    // removed/cleared notes do not remain visible as stale student journal entries.
    const { error: deleteNotesError } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes)
      .delete().in('absensi_id', attendanceIds);
    if (deleteNotesError) throw deleteNotesError;
  }
  if (noteRows.length) {
    const { error } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes).insert(noteRows);
    if (error) throw error;
  }
  onProgress?.(95);
}

export async function saveSupabaseJournal(journal: Journal): Promise<string> {
  const [subjectId, classId, rombelId] = await Promise.all([
    resolveSubjectId(journal.subject),
    resolveClassId(journal.className),
    resolveRombelId(journal.className),
  ]);
  const teacherId = uuidOrNull(journal.teacherId);
  const payload = {
    tanggal: journal.date,
    guru_id: teacherId,
    nama_guru: journal.teacherName,
    mapel_id: subjectId,
    nama_mapel: journal.subject,
    kelas_id: classId,
    rombel_id: rombelId,
    jam_pelajaran: journal.lessonHours || null,
    topik: journal.topic,
    kegiatan: journal.activity,
    catatan: journal.notes || null,
    status: journal.status === 'Berlangsung' ? 'berlangsung' : 'selesai',
  };
  const existingId = isDbNumericId(journal.id) ? Number(journal.id) : null;
  const query = existingId
    ? supabase.from(SIMPATIK_TABLES.teacherJournals).update(payload).eq('id', existingId)
    : supabase.from(SIMPATIK_TABLES.teacherJournals).insert(payload);
  const { data, error } = await query.select('id').single();
  if (error) throw error;
  return String(data.id);
}

export async function deleteSupabaseJournal(id: string): Promise<void> {
  if (!isDbNumericId(id)) throw new Error('ID jurnal Supabase tidak valid: ' + id);
  const { error } = await supabase.from(SIMPATIK_TABLES.teacherJournals)
    .delete().eq('id', Number(id));
  if (error) throw error;
}

export async function saveSupabaseBehavior(behavior: BehaviorRecord): Promise<string> {
  const studentId = numericId(behavior.studentId, 'Siswa');
  const rombelId = await resolveRombelId(behavior.className);
  const payload = {
    siswa_id: studentId,
    rombel_id: rombelId,
    tanggal: behavior.date,
    kategori: behavior.category,
    deskripsi: behavior.description,
    tindakan_pembinaan: behavior.coachingAction || null,
    pencatat_id: uuidOrNull(behavior.recordedBy),
    status: behavior.status === 'Dalam Pembinaan' ? 'dalam_pembinaan'
      : behavior.status === 'Perlu Perhatian' ? 'perlu_perhatian' : 'selesai',
    poin: behavior.points ?? null,
  };
  const existingId = isDbNumericId(behavior.id) ? Number(behavior.id) : null;
  const query = existingId
    ? supabase.from(SIMPATIK_TABLES.behaviorNotes).update(payload).eq('id', existingId)
    : supabase.from(SIMPATIK_TABLES.behaviorNotes).insert(payload);
  const { data, error } = await query.select('id').single();
  if (error) throw error;
  return String(data.id);
}

export async function deleteSupabaseBehavior(id: string): Promise<void> {
  if (!isDbNumericId(id)) throw new Error('ID catatan perilaku Supabase tidak valid: ' + id);
  const { error } = await supabase.from(SIMPATIK_TABLES.behaviorNotes)
    .delete().eq('id', Number(id));
  if (error) throw error;
}

export async function saveSupabaseCounseling(record: CounselingRecord): Promise<string> {
  const rombelId = await resolveRombelId(record.className);
  const payload = {
    siswa_id: numericId(record.studentId, 'Siswa'),
    rombel_id: rombelId,
    tanggal: record.date,
    jenis_layanan: record.serviceType,
    ringkasan_masalah: record.issueSummary,
    rencana_tindak_lanjut: record.actionPlan || null,
    status_tindak_lanjut: record.followUpStatus.toLowerCase(),
    konselor_id: uuidOrNull(record.counselorId),
    catatan: record.notes || null,
  };
  const existingId = isDbNumericId(record.id) ? Number(record.id) : null;
  const query = existingId
    ? supabase.from(SIMPATIK_TABLES.counseling).update(payload).eq('id', existingId)
    : supabase.from(SIMPATIK_TABLES.counseling).insert(payload);
  const { data, error } = await query.select('id').single();
  if (error) throw error;
  return String(data.id);
}

export async function deleteSupabaseCounseling(id: string): Promise<void> {
  if (!isDbNumericId(id)) throw new Error('ID konseling Supabase tidak valid: ' + id);
  const { error } = await supabase.from(SIMPATIK_TABLES.counseling)
    .delete().eq('id', Number(id));
  if (error) throw error;
}

export async function saveSupabaseAssessment(assessment: Assessment): Promise<string> {
  const [classId, subjectId, yearId, rombelId] = await Promise.all([
    resolveClassId(assessment.className),
    resolveSubjectId(assessment.subject),
    resolveAcademicYearId(assessment.academicYear),
    resolveRombelId(assessment.className),
  ]);
  if (!yearId) throw new Error('Tahun ajaran tidak ditemukan: ' + assessment.academicYear);
  const header = {
    tahun_ajaran_id: yearId,
    semester: assessment.semester,
    kelas_id: classId,
    rombel_id: rombelId,
    mapel_id: subjectId,
    jenis_penilaian: assessment.assessmentType,
    guru_id: uuidOrNull(assessment.teacherId),
    tanggal: assessment.date || null,
    kkm: assessment.kkm,
  };
  // The current penilaian schema has no unique key for the header tuple.
  // Update only by a real numeric database ID; otherwise insert a new header.
  const existingId = isDbNumericId(assessment.id) ? Number(assessment.id) : null;
  const headerQuery = existingId
    ? supabase.from(SIMPATIK_TABLES.assessments).update(header).eq('id', existingId)
    : supabase.from(SIMPATIK_TABLES.assessments).insert(header);
  const { data: savedHeader, error: headerError } = await headerQuery.select('id').single();
  if (headerError) throw headerError;

  const scoreRows = Object.entries(assessment.scores || {}).map(([studentId, score]) => ({
    penilaian_id: Number(savedHeader.id),
    siswa_id: numericId(studentId, 'Siswa'),
    skor: score.score,
    catatan: score.note || null,
  }));
  const { error: clearScoresError } = await supabase.from(SIMPATIK_TABLES.assessmentStudents)
    .delete().eq('penilaian_id', Number(savedHeader.id));
  if (clearScoresError) throw clearScoresError;
  if (scoreRows.length) {
    const { error } = await supabase.from(SIMPATIK_TABLES.assessmentStudents).insert(scoreRows);
    if (error) throw error;
  }
  return String(savedHeader.id);
}

export async function deleteSupabaseAssessment(id: string): Promise<void> {
  if (!isDbNumericId(id)) throw new Error('ID penilaian Supabase tidak valid: ' + id);
  const { error } = await supabase.from(SIMPATIK_TABLES.assessments)
    .delete().eq('id', Number(id));
  if (error) throw error;
}

export async function loadSupabaseStudentJournalNotes(): Promise<StudentJournalEntry[]> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes)
    .select('id,absensi_id,siswa_id,tanggal,catatan,guru_id,nama_guru,created_at,siswa(nama,kelas(nama)),mapel(nama)');
  if (error) throw error;
  return (data || []).map((row: DbRow) => ({
    id: String(row.id),
    recordType: 'student_note',
    sourceAttendanceId: String(row.absensi_id ?? ''),
    studentId: String(row.siswa_id),
    studentName: asText(row.nama_siswa || row.siswa?.nama),
    className: asText(row.siswa?.kelas?.nama),
    date: asText(row.tanggal),
    subject: asText(row.mapel?.nama || 'Mata Pelajaran'),
    note: asText(row.catatan),
    teacherId: asText(row.guru_id),
    teacherName: asText(row.nama_guru),
    createdAt: asText(row.created_at),
  }));
}


/** Read the authoritative subject and extracurricular masters from Supabase. */
export async function loadSupabaseMasterLists(): Promise<{ subjects: string[]; extracurriculars: string[] }> {
  const [subjectsRes, extrasRes] = await Promise.all([
    supabase.from(SIMPATIK_TABLES.subjects).select('id,nama').order('id'),
    supabase.from(SIMPATIK_TABLES.extracurriculars).select('nama').order('nama'),
  ]);
  if (subjectsRes.error) throw subjectsRes.error;
  if (extrasRes.error) throw extrasRes.error;
  return {
    subjects: (subjectsRes.data || []).map((row: DbRow) => asText(row.nama)).filter(Boolean),
    extracurriculars: (extrasRes.data || []).map((row: DbRow) => asText(row.nama)).filter(Boolean),
  };
}

/**
 * Change one master item without deleting/recreating the entire table.
 * The database unique constraints on nama prevent duplicate entries.
 */
export async function addSupabaseMasterItem(kind: 'subjects' | 'extracurriculars', name: string): Promise<void> {
  const table = kind === 'subjects' ? SIMPATIK_TABLES.subjects : SIMPATIK_TABLES.extracurriculars;
  const { error } = await supabase.from(table).insert({ nama: name.trim() });
  if (error) throw error;
}

export async function deleteSupabaseMasterItem(kind: 'subjects' | 'extracurriculars', name: string): Promise<void> {
  const table = kind === 'subjects' ? SIMPATIK_TABLES.subjects : SIMPATIK_TABLES.extracurriculars;
  const { error } = await supabase.from(table).delete().eq('nama', name);
  if (error) throw error;
}

/** Load attendance rows and regroup them into the existing per-class UI model. */
export async function loadSupabaseAttendances(): Promise<AttendanceRecord[]> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.attendance)
    .select(`id,siswa_id,mapel_id,tanggal,status,pencatat_id,nama_pencatat,tahun_ajaran,semester,updated_at,siswa(nama,kelas(nama)),mapel(nama),${isSimulationRoutingEnabled() ? 'catatan_jurnal_siswa:simulasi_catatan_jurnal_siswa' : 'catatan_jurnal_siswa'}(siswa_id,catatan)`)
    .order('tanggal', { ascending: false });
  if (error) throw error;
  const groups = new Map<string, AttendanceRecord>();
  for (const row of (data || []) as DbRow[]) {
    const className = asText(row.siswa?.kelas?.nama);
    const subject = asText(row.mapel?.nama);
    const key = [row.tanggal, className, subject, row.tahun_ajaran, row.semester].join('|');
    let group = groups.get(key);
    if (!group) {
      group = {
        id: 'attendance-' + key,
        date: asText(row.tanggal),
        className,
        subject,
        academicYear: asText(row.tahun_ajaran),
        semester: row.semester === 'Genap' ? 'Genap' : 'Ganjil',
        records: {},
        notes: {},
        recordedBy: asText(row.pencatat_id),
        recordedByName: asText(row.nama_pencatat),
        updatedAt: asText(row.updated_at),
      };
      groups.set(key, group);
    }
    const rowUpdatedAt = asText(row.updated_at);
    if (Date.parse(rowUpdatedAt) > Date.parse(group.updatedAt)) {
      group.updatedAt = rowUpdatedAt;
      group.recordedBy = asText(row.pencatat_id);
      group.recordedByName = asText(row.nama_pencatat);
    }
    const status = asText(row.status).toLowerCase();
    group.records[String(row.siswa_id)] =
      status === 'hadir' ? 'Hadir' : status === 'sakit' ? 'Sakit' : status === 'izin' ? 'Izin' : 'Alpa';
    for (const note of (row.catatan_jurnal_siswa || []) as DbRow[]) {
      const noteText = asText(note.catatan).trim();
      if (noteText) group.notes![String(note.siswa_id)] = noteText;
    }
  }
  return [...groups.values()];
}

export async function loadSupabaseJournals(): Promise<Journal[]> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.teacherJournals)
    .select('id,tanggal,guru_id,nama_guru,mapel_id,nama_mapel,kelas_id,rombel_id,jam_pelajaran,topik,kegiatan,catatan,status,created_at,kelas(nama),rombel(nama),mapel(nama)')
    .order('tanggal', { ascending: false });
  if (error) throw error;
  return (data || []).map((row: DbRow): Journal => ({
    id: asText(row.id), date: asText(row.tanggal), teacherId: asText(row.guru_id),
    teacherName: asText(row.nama_guru), subject: asText(row.nama_mapel || row.mapel?.nama),
    className: asText(row.rombel?.nama || row.kelas?.nama),
    lessonHours: asText(row.jam_pelajaran), topic: asText(row.topik),
    activity: asText(row.kegiatan), notes: asText(row.catatan),
    status: row.status === 'berlangsung' ? 'Berlangsung' : 'Selesai',
    createdAt: asText(row.created_at),
  }));
}

export async function loadSupabaseBehaviors(): Promise<BehaviorRecord[]> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.behaviorNotes)
    .select('id,siswa_id,rombel_id,tanggal,kategori,deskripsi,tindakan_pembinaan,pencatat_id,status,poin,siswa(nama,kelas(nama)),rombel(nama)')
    .order('tanggal', { ascending: false });
  if (error) throw error;
  return (data || []).map((row: DbRow): BehaviorRecord => ({
    id: asText(row.id), studentId: asText(row.siswa_id), studentName: asText(row.siswa?.nama),
    className: asText(row.rombel?.nama || row.siswa?.kelas?.nama), date: asText(row.tanggal),
    category: row.kategori as BehaviorRecord['category'], description: asText(row.deskripsi),
    coachingAction: asText(row.tindakan_pembinaan), recordedBy: asText(row.pencatat_id),
    status: row.status === 'dalam_pembinaan' ? 'Dalam Pembinaan'
      : row.status === 'perlu_perhatian' ? 'Perlu Perhatian' : 'Selesai',
    points: row.poin == null ? undefined : Number(row.poin),
  }));
}

export async function loadSupabaseCounselings(): Promise<CounselingRecord[]> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.counseling)
    .select('id,siswa_id,rombel_id,tanggal,jenis_layanan,ringkasan_masalah,rencana_tindak_lanjut,status_tindak_lanjut,konselor_id,catatan,siswa(nama,kelas(nama)),rombel(nama)')
    .order('tanggal', { ascending: false });
  if (error) throw error;
  return (data || []).map((row: DbRow): CounselingRecord => ({
    id: asText(row.id), studentId: asText(row.siswa_id), studentName: asText(row.siswa?.nama),
    className: asText(row.rombel?.nama || row.siswa?.kelas?.nama), date: asText(row.tanggal),
    serviceType: row.jenis_layanan as CounselingRecord['serviceType'],
    issueSummary: asText(row.ringkasan_masalah), actionPlan: asText(row.rencana_tindak_lanjut),
    followUpStatus: row.status_tindak_lanjut === 'selesai' ? 'Selesai'
      : row.status_tindak_lanjut === 'rujukan' ? 'Rujukan' : 'Proses',
    counselorId: asText(row.konselor_id), counselorName: '',
    notes: asText(row.catatan),
  }));
}

export async function loadSupabaseAssessments(): Promise<Assessment[]> {
  const { data, error } = await supabase.from(SIMPATIK_TABLES.assessments)
    .select(`id,tahun_ajaran_id,semester,kelas_id,rombel_id,mapel_id,jenis_penilaian,guru_id,tanggal,kkm,kelas(nama),rombel(nama),mapel(nama),tahun_ajaran(nama),${isSimulationRoutingEnabled() ? 'penilaian_siswa:simulasi_penilaian_siswa' : 'penilaian_siswa'}(id,siswa_id,skor,catatan)`)
    .order('tanggal', { ascending: false });
  if (error) throw error;
  return (data || []).map((row: DbRow): Assessment => {
    const scores: Assessment['scores'] = {};
    for (const score of (row.penilaian_siswa || []) as DbRow[]) {
      scores[String(score.siswa_id)] = {
        score: Number(score.skor ?? 0),
        note: asText(score.catatan) || undefined,
      };
    }
    return {
      id: asText(row.id), academicYear: asText(row.tahun_ajaran?.nama),
      semester: row.semester === 'Genap' ? 'Genap' : 'Ganjil',
      className: asText(row.rombel?.nama || row.kelas?.nama),
      subject: asText(row.mapel?.nama), assessmentType: row.jenis_penilaian as Assessment['assessmentType'],
      teacherId: asText(row.guru_id), teacherName: '', date: asText(row.tanggal),
      kkm: Number(row.kkm ?? 75), scores,
    };
  });
}

