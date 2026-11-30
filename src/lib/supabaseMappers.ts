import { getClassLevel } from './classes';
import type { AttendanceStatus, BehaviorRecord, CounselingRecord, Journal, Student, Teacher, UserRole } from '../types';

// ---- Cache lokal (mode offline PWA) ----
export const DATA_CACHE_PREFIX = 'simpatik_sb_data_';

// Dipanggil saat logout agar data siswa tidak tertinggal di perangkat bersama.
export function clearCachedData(): void {
  try {
    Object.keys(localStorage)
      .filter(key => key.startsWith(DATA_CACHE_PREFIX))
      .forEach(key => localStorage.removeItem(key));
  } catch {
    // abaikan
  }
}

// ---- Tabel acuan (kelas, mapel, tahun ajaran) ----
export interface KelasRow { id: number; nama: string; tingkat: number }
export interface MapelRow { id: number; nama: string }
export interface TahunRow { id: number; nama: string; aktif: boolean; mulai: string | null; selesai: string | null }
export interface Lookups { kelas: KelasRow[]; mapel: MapelRow[]; tahun: TahunRow[] }
export const EMPTY_LOOKUPS: Lookups = { kelas: [], mapel: [], tahun: [] };

const TINGKAT: Record<'VII' | 'VIII' | 'IX', number> = { VII: 7, VIII: 8, IX: 9 };

export function kelasIdFromName(l: Lookups, className?: string | null): number | null {
  const level = getClassLevel(className);
  if (!level) return null;
  return l.kelas.find(k => k.tingkat === TINGKAT[level])?.id ?? null;
}

export function kelasNameFromId(l: Lookups, id?: number | null): string {
  if (id == null) return '';
  return l.kelas.find(k => k.id === id)?.nama ?? '';
}

export function mapelIdFromName(l: Lookups, name?: string | null): number | null {
  const wanted = (name || '').trim().toLowerCase();
  if (!wanted) return null;
  return l.mapel.find(m => m.nama.trim().toLowerCase() === wanted)?.id ?? null;
}

export function mapelNameFromId(l: Lookups, id?: number | null): string {
  if (id == null) return '';
  return l.mapel.find(m => m.id === id)?.nama ?? '';
}

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const emptyToNull = (value?: string | null): string | null => {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed : null;
};

export const toNumberId = (value: string | number): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

function invert<T extends string>(record: Record<string, T>): Record<T, string> {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [v, k])) as Record<T, string>;
}

// ---- Siswa ----
const STUDENT_STATUS_FROM_DB: Record<string, Student['status']> = {
  menunggu: 'menunggu',
  disetujui: 'Aktif',
  lulus: 'Lulus',
  mutasi: 'Mutasi',
};
const STUDENT_STATUS_TO_DB = invert(STUDENT_STATUS_FROM_DB);
export const studentStatusFromDb = (s?: string | null): Student['status'] => STUDENT_STATUS_FROM_DB[s ?? ''] ?? 'menunggu';
export const studentStatusToDb = (s: Student['status']): string => STUDENT_STATUS_TO_DB[s] ?? 'menunggu';

// ---- Guru ----
export const roleFromPeran = (peran?: string | null): UserRole => {
  if (peran === 'admin' || peran === 'super_admin') return 'super_admin';
  if (['kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk'].includes(peran ?? '')) return peran as UserRole;
  return 'guru';
};
export const peranFromRole = (role: UserRole): string => (role === 'super_admin' ? 'admin' : role);
export const teacherStatusFromDb = (s?: string | null): Teacher['status'] => (s === 'aktif' ? 'Aktif' : 'Cuti');
export const teacherStatusToDb = (s: Teacher['status']): string => (s === 'Aktif' ? 'aktif' : 'cuti');

// ---- Absensi ----
const ATTENDANCE_FROM_DB: Record<string, AttendanceStatus> = {
  hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa', terlambat: 'Hadir', tahfiz: 'Hadir',
};
const ATTENDANCE_TO_DB: Record<AttendanceStatus, string> = { Hadir: 'hadir', Izin: 'izin', Sakit: 'sakit', Alpa: 'alpa' };
export const attendanceFromDb = (s?: string | null): AttendanceStatus => ATTENDANCE_FROM_DB[s ?? ''] ?? 'Hadir';
export const attendanceToDb = (s: AttendanceStatus): string => ATTENDANCE_TO_DB[s] ?? 'hadir';

// ---- Jurnal ----
export const journalStatusFromDb = (s?: string | null): Journal['status'] => (s === 'berlangsung' ? 'Berlangsung' : 'Selesai');
export const journalStatusToDb = (s: Journal['status']): string => (s === 'Berlangsung' ? 'berlangsung' : 'selesai');

// ---- Perilaku ----
const BEHAVIOR_FROM_DB: Record<string, BehaviorRecord['status']> = {
  selesai: 'Selesai', dalam_pembinaan: 'Dalam Pembinaan', perlu_perhatian: 'Perlu Perhatian',
};
const BEHAVIOR_TO_DB = invert(BEHAVIOR_FROM_DB);
export const behaviorStatusFromDb = (s?: string | null): BehaviorRecord['status'] => BEHAVIOR_FROM_DB[s ?? ''] ?? 'Selesai';
export const behaviorStatusToDb = (s: BehaviorRecord['status']): string => BEHAVIOR_TO_DB[s] ?? 'selesai';

// ---- Konseling ----
const FOLLOWUP_FROM_DB: Record<string, CounselingRecord['followUpStatus']> = {
  proses: 'Proses', selesai: 'Selesai', rujukan: 'Rujukan',
};
const FOLLOWUP_TO_DB = invert(FOLLOWUP_FROM_DB);
export const followUpFromDb = (s?: string | null): CounselingRecord['followUpStatus'] => FOLLOWUP_FROM_DB[s ?? ''] ?? 'Proses';
export const followUpToDb = (s: CounselingRecord['followUpStatus']): string => FOLLOWUP_TO_DB[s] ?? 'proses';

// Hasil embed relasi PostgREST bisa berupa objek atau array berisi satu objek.
export function one<T = Record<string, any>>(value: unknown): T | null {
  if (Array.isArray(value)) return (value[0] as T) ?? null;
  return (value as T) ?? null;
}
