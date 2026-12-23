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

/** Simpan presensi satu kelas; timestamp hanya berubah pada status yang benar-benar diedit. */
export async function saveAttendanceBatch(record: AttendanceRecord, onProgress?: (progress: number) => void): Promise<void> {
  onProgress?.(5);
  const subjectId = await resolveSubjectId(record.subject);
  const teacherId = record.recordedBy && isUuid(record.recordedBy) ? record.recordedBy : null;
  const updatedAt = new Date().toISOString();
  const studentIds = Object.keys(record.records || {});
  const numericIds = studentIds.map(studentNumericId);
  if (!numericIds.length) return;

  let existingQuery = supabase.from(SIMPATIK_TABLES.attendance)
    .select('id,siswa_id,status')
    .eq('tanggal', record.date)
    .in('siswa_id', numericIds);
  existingQuery = subjectId === null
    ? existingQuery.is('mapel_id', null)
    : existingQuery.eq('mapel_id', subjectId);
  const { data: existingRows, error: existingError } = await existingQuery;
  if (existingError) throw existingError;

  const attendanceIds = new Map<string, number>(
    (existingRows || []).map((row: any) => [String(row.siswa_id), Number(row.id)])
  );
  const existingStatus = new Map<string, string>(
    (existingRows || []).map((row: any) => [String(row.siswa_id), String(row.status).toLowerCase()])
  );

  const rowsToSave = studentIds.flatMap((studentId) => {
    const status = String(record.records[studentId]).toLowerCase();
    if (existingStatus.get(studentId) === status) return [];
    return [{
      siswa_id: studentNumericId(studentId),
      mapel_id: subjectId,
      tanggal: record.date,
      status,
      pencatat_id: teacherId,
      nama_pencatat: record.recordedByName || null,
      tahun_ajaran: record.academicYear || null,
      semester: record.semester || null,
      updated_at: updatedAt,
    }];
  });

  onProgress?.(20);
  if (rowsToSave.length) {
    const { data, error } = await supabase.from(SIMPATIK_TABLES.attendance)
      .upsert(rowsToSave, { onConflict: 'siswa_id,mapel_id,tanggal' })
      .select('id,siswa_id');
    if (error) throw error;
    for (const row of data || []) attendanceIds.set(String(row.siswa_id), Number(row.id));
  }
  onProgress?.(70);

  // Catatan hanya diganti jika teksnya berubah; catatan siswa lain tetap utuh.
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
