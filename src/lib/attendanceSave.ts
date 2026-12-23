import { supabase, SIMPATIK_TABLES } from './supabase';
import type { AttendanceRecord } from '../types';

const isUuid = (value?: string) => Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));

const studentNumericId = (value: string): number => {
  const parsed = Number(value);
  if (!value || !Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error('Siswa belum memiliki ID numerik Supabase yang valid: ' + value);
  }
  return parsed;
};

async function resolveSubjectId(subjectName?: string): Promise<number | null> {
  if (!subjectName?.trim()) return null;
  const { data, error } = await supabase.from(SIMPATIK_TABLES.subjects)
    .select('id,nama').eq('nama', subjectName.trim()).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Mata pelajaran tidak ditemukan: ' + subjectName);
  return Number(data.id);
}

/** Simpan presensi satu kelas dalam satu upsert, bukan satu permintaan per siswa. */
export async function saveAttendanceBatch(record: AttendanceRecord, onProgress?: (progress: number) => void): Promise<void> {
  onProgress?.(5);
  const subjectId = await resolveSubjectId(record.subject);
  const teacherId = record.recordedBy && isUuid(record.recordedBy) ? record.recordedBy : null;
  const updatedAt = new Date().toISOString();

  const rows = Object.entries(record.records || {}).map(([studentId, status]) => ({
    siswa_id: studentNumericId(studentId),
    mapel_id: subjectId,
    tanggal: record.date,
    status: String(status).toLowerCase(),
    pencatat_id: teacherId,
    nama_pencatat: record.recordedByName || null,
    tahun_ajaran: record.academicYear || null,
    semester: record.semester || null,
    updated_at: updatedAt,
  }));
  if (!rows.length) return;

  onProgress?.(20);
  const { data, error } = await supabase.from(SIMPATIK_TABLES.attendance)
    .upsert(rows, { onConflict: 'siswa_id,mapel_id,tanggal' })
    .select('id,siswa_id');
  if (error) throw error;
  onProgress?.(70);

  const attendanceIds = new Map<string, number>(
    (data || []).map((row: any) => [String(row.siswa_id), Number(row.id)])
  );
  const noteRows = Object.entries(record.notes || {})
    .map(([studentId, note]) => ({
      absensi_id: attendanceIds.get(studentId),
      siswa_id: studentNumericId(studentId),
      tanggal: record.date,
      mapel_id: subjectId,
      catatan: String(note || '').trim(),
      guru_id: teacherId,
      nama_guru: record.recordedByName || null,
    }))
    .filter((row) => row.absensi_id && row.catatan);

  // Ganti catatan hanya untuk baris presensi yang ikut disimpan.
  const { error: deleteError } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes)
    .delete().in('absensi_id', [...attendanceIds.values()]);
  if (deleteError) throw deleteError;
  if (noteRows.length) {
    const { error: insertError } = await supabase.from(SIMPATIK_TABLES.studentJournalNotes).insert(noteRows);
    if (insertError) throw insertError;
  }
  onProgress?.(95);
}

/** Hapus hanya baris siswa yang tercatat pada satu kelompok kelas/tanggal/mapel. */
export async function deleteAttendanceBatch(record: AttendanceRecord): Promise<void> {
  const subjectId = await resolveSubjectId(record.subject);
  const studentIds = Object.keys(record.records || {}).map(studentNumericId);
  if (!studentIds.length) return;

  let query = supabase.from(SIMPATIK_TABLES.attendance)
    .delete()
    .eq('tanggal', record.date)
    .in('siswa_id', studentIds);
  query = subjectId === null ? query.is('mapel_id', null) : query.eq('mapel_id', subjectId);
  const { error } = await query;
  if (error) throw error;
}
