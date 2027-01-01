import { supabase, SIMPATIK_TABLES, isSimulationRoutingEnabled } from './supabase';
import type { AttendanceRecord, AttendanceStatus } from '../types';

/**
 * Presensi berlaku untuk semua mapel dalam satu kelas dan satu tanggal.
 * - Status siswa hanya satu per tanggal (tabel absensi), dipakai bersama semua guru.
 * - Setiap kali guru menyimpan, satu sesi dicatat di sesi_absensi (mapel, nama guru, jam).
 * - Berlaku sama untuk semester Ganjil maupun Genap, tanpa aturan per semester.
 */

export type AttendanceSession = {
  id: string;
  className: string;
  date: string;
  subject: string;
  teacherName: string;
  savedAt: string;
  academicYear: string;
  semester: string;
};

type DbRow = Record<string, any>;
const asText = (value: unknown) => value == null ? '' : String(value);
const isUuid = (value?: string) => Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));

const studentNumericId = (value: string): number => {
  const parsed = Number(value);
  if (!value || !Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error('Siswa belum memiliki ID numerik Supabase yang valid: ' + value);
  }
  return parsed;
};

const toDbStatus = (status: AttendanceStatus | string) => String(status).toLowerCase();
const fromDbStatus = (status: unknown): AttendanceStatus => {
  const value = asText(status).toLowerCase();
  return value === 'hadir' ? 'Hadir' : value === 'sakit' ? 'Sakit' : value === 'izin' ? 'Izin' : 'Alpa';
};

async function resolveSubjectId(subjectName?: string): Promise<number | null> {
  if (!subjectName?.trim()) return null;
  const { data, error } = await supabase.from(SIMPATIK_TABLES.subjects)
    .select('id,nama').eq('nama', subjectName.trim()).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Mata pelajaran tidak ditemukan: ' + subjectName);
  return Number(data.id);
}

/** Simpan presensi satu kelas untuk satu mapel pada satu tanggal, lalu catat sesinya. */
export async function saveAttendanceBatch(record: AttendanceRecord, onProgress?: (progress: number) => void): Promise<void> {
  onProgress?.(5);
  const subjectId = await resolveSubjectId(record.subject);
  const teacherId = record.recordedBy && isUuid(record.recordedBy) ? record.recordedBy : null;
  const now = new Date().toISOString();
  const studentIds = Object.keys(record.records || {});
  const numericIds = studentIds.map(studentNumericId);
  if (!numericIds.length) return;

  // Baris presensi hari itu untuk siswa-siswa ini, apa pun mapelnya.
  const { data: existingRows, error: existingError } = await supabase.from(SIMPATIK_TABLES.attendance)
    .select('id,siswa_id,status')
    .eq('tanggal', record.date)
    .in('siswa_id', numericIds);
  if (existingError) throw existingError;
  onProgress?.(20);

  const rowIdsByStudent = new Map<string, number[]>();
  for (const row of (existingRows || []) as DbRow[]) {
    const key = String(row.siswa_id);
    rowIdsByStudent.set(key, [...(rowIdsByStudent.get(key) || []), Number(row.id)]);
  }

  const attendanceIds = new Map<string, number>();
  const rowsToInsert: Record<string, unknown>[] = [];
  const updates: PromiseLike<void>[] = [];

  for (const studentId of studentIds) {
    const payload = {
      mapel_id: subjectId,
      status: toDbStatus(record.records[studentId]),
      pencatat_id: teacherId,
      nama_pencatat: record.recordedByName || null,
      tahun_ajaran: record.academicYear || null,
      semester: record.semester || null,
      updated_at: now,
    };
    const ids = rowIdsByStudent.get(studentId) || [];
    if (ids.length) {
      // Status siswa hanya satu per tanggal: semua baris yang ada disamakan dengan status terbaru.
      attendanceIds.set(studentId, ids[0]);
      updates.push(
        supabase.from(SIMPATIK_TABLES.attendance).update(payload).in('id', ids)
          .then(({ error }) => { if (error) throw error; })
      );
    } else {
      rowsToInsert.push({ ...payload, siswa_id: studentNumericId(studentId), tanggal: record.date });
    }
  }

  await Promise.all(updates);
  if (rowsToInsert.length) {
    const { data, error } = await supabase.from(SIMPATIK_TABLES.attendance)
      .insert(rowsToInsert).select('id,siswa_id');
    if (error) throw error;
    for (const row of (data || []) as DbRow[]) attendanceIds.set(String(row.siswa_id), Number(row.id));
  }
  onProgress?.(60);

  // Catatan siswa: hanya diganti jika teksnya berubah; catatan siswa lain tetap utuh.
  const attendanceIdList = [...attendanceIds.values()];
  if (attendanceIdList.length) {
    const { data: existingNotes, error: notesError } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes)
      .select('id,absensi_id,siswa_id,catatan')
      .in('absensi_id', attendanceIdList);
    if (notesError) throw notesError;

    const noteByStudent = new Map<string, any>(
      (existingNotes || []).map((row: any) => [String(row.siswa_id), row])
    );
    const noteIdsToDelete: number[] = [];
    const noteRowsToInsert: any[] = [];

    for (const studentId of studentIds) {
      const desiredNote = String(record.notes?.[studentId] || '').trim();
      const existingNote = noteByStudent.get(studentId);
      const currentNote = String(existingNote?.catatan || '').trim();
      if (desiredNote === currentNote) continue;
      if (existingNote) noteIdsToDelete.push(Number(existingNote.id));
      if (desiredNote) {
        noteRowsToInsert.push({
          absensi_id: attendanceIds.get(studentId),
          siswa_id: studentNumericId(studentId),
          tanggal: record.date,
          mapel_id: subjectId,
          catatan: desiredNote,
          guru_id: teacherId,
          nama_guru: record.recordedByName || null,
        });
      }
    }

    if (noteIdsToDelete.length) {
      const { error } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes)
        .delete().in('id', noteIdsToDelete);
      if (error) throw error;
    }
    if (noteRowsToInsert.length) {
      const { error } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes).insert(noteRowsToInsert);
      if (error) throw error;
    }
  }
  onProgress?.(85);

  // Jejak sesi: siapa yang mengabsen, mapel apa, dan status siswa saat itu.
  const { error: sesiError } = await supabase.from('sesi_absensi').insert({
    kelas: record.className,
    tanggal: record.date,
    mapel_id: subjectId,
    guru_id: teacherId,
    nama_guru: record.recordedByName || null,
    tahun_ajaran: record.academicYear || null,
    semester: record.semester || null,
    disimpan_pada: now,
    status_siswa: Object.fromEntries(studentIds.map((id) => [id, toDbStatus(record.records[id])])),
  });
  if (sesiError) throw sesiError;
  onProgress?.(95);
}

/** Hapus presensi satu kelas pada satu tanggal, termasuk sesi-sesinya. */
export async function deleteAttendanceBatch(record: AttendanceRecord): Promise<void> {
  const studentIds = Object.keys(record.records || {}).map(studentNumericId);
  if (studentIds.length) {
    const { error } = await supabase.from(SIMPATIK_TABLES.attendance)
      .delete()
      .eq('tanggal', record.date)
      .in('siswa_id', studentIds);
    if (error) throw error;
  }
  const { error: sesiError } = await supabase.from('sesi_absensi')
    .delete()
    .eq('tanggal', record.date)
    .eq('kelas', record.className);
  if (sesiError) throw sesiError;
}

/**
 * Baca presensi per kelas per tanggal. Jika ada lebih dari satu baris untuk siswa yang sama
 * (data lama dari beberapa mapel), baris yang paling baru yang dipakai.
 */
export async function loadAttendanceDays(): Promise<AttendanceRecord[]> {
  const notesRelation = isSimulationRoutingEnabled()
    ? 'catatan_jurnal_siswa:simulasi_catatan_jurnal_siswa'
    : 'catatan_jurnal_siswa';
  const { data, error } = await supabase.from(SIMPATIK_TABLES.attendance)
    .select(`id,siswa_id,mapel_id,tanggal,status,pencatat_id,nama_pencatat,tahun_ajaran,semester,updated_at,siswa(nama,kelas(nama)),mapel(nama),${notesRelation}(siswa_id,catatan)`)
    .order('updated_at', { ascending: true });
  if (error) throw error;

  const groups = new Map<string, AttendanceRecord>();
  for (const row of (data || []) as DbRow[]) {
    const className = asText(row.siswa?.kelas?.nama);
    const key = [row.tanggal, className, row.tahun_ajaran, row.semester].join('|');
    let group = groups.get(key);
    if (!group) {
      group = {
        id: 'attendance-' + key,
        date: asText(row.tanggal),
        className,
        subject: '',
        academicYear: asText(row.tahun_ajaran),
        semester: row.semester === 'Genap' ? 'Genap' : 'Ganjil',
        records: {},
        notes: {},
        recordedBy: '',
        recordedByName: '',
        updatedAt: '',
      };
      groups.set(key, group);
    }
    // Baris diurutkan dari yang terlama, sehingga baris yang lebih baru menimpa statusnya.
    group.records[String(row.siswa_id)] = fromDbStatus(row.status);
    group.subject = asText(row.mapel?.nama);
    group.recordedBy = asText(row.pencatat_id);
    group.recordedByName = asText(row.nama_pencatat);
    group.updatedAt = asText(row.updated_at);
    for (const note of (row[notesRelation.split(':').pop() as string] || []) as DbRow[]) {
      const noteText = asText(note.catatan).trim();
      if (noteText) group.notes![String(note.siswa_id)] = noteText;
    }
  }
  return [...groups.values()];
}

/** Baca semua sesi absensi (mapel dan guru yang mengabsen), dari yang terlama. */
export async function loadAttendanceSessions(): Promise<AttendanceSession[]> {
  const { data, error } = await supabase.from('sesi_absensi')
    .select('id,kelas,tanggal,tahun_ajaran,semester,nama_guru,disimpan_pada,mapel(nama)')
    .order('disimpan_pada', { ascending: true });
  if (error) throw error;
  return ((data || []) as DbRow[]).map((row) => ({
    id: String(row.id),
    className: asText(row.kelas),
    date: asText(row.tanggal),
    subject: asText(row.mapel?.nama),
    teacherName: asText(row.nama_guru),
    savedAt: asText(row.disimpan_pada),
    academicYear: asText(row.tahun_ajaran),
    semester: asText(row.semester),
  }));
}
