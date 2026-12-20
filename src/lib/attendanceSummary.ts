import { supabase, SIMPATIK_TABLES } from './supabase';
import type { AttendanceRecord, AttendanceStatus, Student } from '../types';

/**
 * Satu baris tabel `absensi` (satu siswa, satu mapel, satu tanggal).
 * Dipakai untuk dua jenis rekap:
 *  1. Rekap per mapel   : setiap baris dihitung sebagai satu pertemuan mapel itu.
 *  2. Rekap harian siswa: semua mapel pada tanggal yang sama digabung menjadi
 *     SATU status final per siswa, diambil dari presensi dengan waktu simpan terbaru.
 */
export interface AbsensiRow {
  id: number;
  studentId: string;
  date: string;
  status: AttendanceStatus;
  updatedAt: string;
  academicYear?: string;
  semester?: string;
  subject?: string;
}

export type StatusTotals = Record<AttendanceStatus, number>;
export type StudentDayTotals = StatusTotals & { days: number };

export const emptyTotals = (): StatusTotals => ({ Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0 });

const STATUS_BY_DB_VALUE: Record<string, AttendanceStatus> = {
  hadir: 'Hadir',
  izin: 'Izin',
  sakit: 'Sakit',
  alpa: 'Alpa',
  alfa: 'Alpa',
  alpha: 'Alpa',
};

/** Tanggal lokal perangkat (YYYY-MM-DD). Jangan pakai toISOString(): itu tanggal UTC dan salah hari sebelum 08.00 WITA. */
export function localDateString(date: Date = new Date()): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

/** Status siswa dari database -> model UI (sama dengan normalizeStudentStatus di repository). */
export function studentStatusFromDb(value: unknown, isActive = true): Student['status'] {
  if (!isActive) return 'Tidak Aktif';
  const status = String(value ?? '').trim().toLowerCase();
  if (status === 'disetujui' || status === 'aktif') return 'Aktif';
  if (status === 'lulus') return 'Lulus';
  if (status === 'mutasi') return 'Mutasi';
  return 'menunggu';
}

function normalizeAbsensiRow(raw: unknown): AbsensiRow | null {
  const row = raw as Record<string, any>;
  const status = STATUS_BY_DB_VALUE[String(row?.status ?? '').trim().toLowerCase()];
  if (!status || row.siswa_id == null || !row.tanggal) return null;
  return {
    id: Number(row.id) || 0,
    studentId: String(row.siswa_id),
    date: String(row.tanggal),
    status,
    updatedAt: String(row.updated_at ?? ''),
    academicYear: row.tahun_ajaran ? String(row.tahun_ajaran) : undefined,
    semester: row.semester ? String(row.semester) : undefined,
    subject: row.mapel?.nama ? String(row.mapel.nama) : undefined,
  };
}

const PAGE_SIZE = 1000;
const ABSENSI_COLUMNS = 'id,siswa_id,tanggal,status,tahun_ajaran,semester,updated_at,mapel(nama)';

export interface AbsensiFilter {
  date?: string;
  academicYear?: string;
  semester?: string;
}

/**
 * Ambil baris absensi dengan filter di sisi server dan paginasi, supaya tidak
 * terpotong oleh batas 1000 baris per permintaan milik Supabase.
 */
export async function loadAbsensiRows(filter: AbsensiFilter = {}): Promise<AbsensiRow[]> {
  const rows: AbsensiRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from(SIMPATIK_TABLES.attendance).select(ABSENSI_COLUMNS);
    if (filter.date) query = query.eq('tanggal', filter.date);
    if (filter.academicYear) query = query.eq('tahun_ajaran', filter.academicYear);
    if (filter.semester) query = query.eq('semester', filter.semester);
    const { data, error } = await query.order('id').range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = (data || []) as unknown[];
    for (const raw of page) {
      const row = normalizeAbsensiRow(raw);
      if (row) rows.push(row);
    }
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Cadangan saat Supabase gagal dibaca: ubah AttendanceRecord lokal menjadi baris per siswa. */
export function rowsFromAttendanceRecords(records: AttendanceRecord[]): AbsensiRow[] {
  const rows: AbsensiRow[] = [];
  for (const record of records) {
    for (const [studentId, status] of Object.entries(record.records || {})) {
      rows.push({
        id: 0,
        studentId,
        date: record.date,
        status,
        updatedAt: record.updatedAt || '',
        academicYear: record.academicYear,
        semester: record.semester,
        subject: record.subject,
      });
    }
  }
  return rows;
}

const toTime = (value: string): number => {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/** true jika a lebih baru dari b (waktu simpan; jika sama, id yang lebih besar). */
function isNewer(a: AbsensiRow, b: AbsensiRow): boolean {
  const timeA = toTime(a.updatedAt);
  const timeB = toTime(b.updatedAt);
  return timeA !== timeB ? timeA > timeB : a.id > b.id;
}

/**
 * Inti aturan: untuk setiap (siswa, tanggal) hanya satu baris yang menang,
 * yaitu presensi dengan waktu simpan paling baru dari semua mapel.
 * Key: `${studentId}|${date}`.
 */
export function resolveDailyStatuses(rows: AbsensiRow[]): Map<string, AbsensiRow> {
  const winners = new Map<string, AbsensiRow>();
  for (const row of rows) {
    const key = row.studentId + '|' + row.date;
    const current = winners.get(key);
    if (!current || isNewer(row, current)) winners.set(key, row);
  }
  return winners;
}

/** Ringkasan satu hari: siapa hadir/sakit/izin/alpa, dan berapa siswa aktif yang belum diabsen. */
export function summarizeDay(rows: AbsensiRow[], date: string, rosterIds: Set<string>) {
  const totals = emptyTotals();
  const statusByStudent = new Map<string, AttendanceStatus>();
  for (const daily of resolveDailyStatuses(rows.filter((row) => row.date === date)).values()) {
    if (!rosterIds.has(daily.studentId)) continue;
    totals[daily.status]++;
    statusByStudent.set(daily.studentId, daily.status);
  }
  return {
    totals,
    statusByStudent,
    attended: statusByStudent.size,
    notYet: Math.max(0, rosterIds.size - statusByStudent.size),
  };
}

/** Rekap per siswa dalam satuan HARI (satu hari = satu kali, berapa pun jumlah mapelnya). */
export function summarizeStudentDays(rows: AbsensiRow[]): Map<string, StudentDayTotals> {
  const result = new Map<string, StudentDayTotals>();
  for (const daily of resolveDailyStatuses(rows).values()) {
    let totals = result.get(daily.studentId);
    if (!totals) {
      totals = { ...emptyTotals(), days: 0 };
      result.set(daily.studentId, totals);
    }
    totals[daily.status]++;
    totals.days++;
  }
  return result;
}
