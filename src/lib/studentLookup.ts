// NISN dinormalisasi tanpa menghilangkan nol di depan.
export function normalizeStudentNisn(nisn: string): string {
  return String(nisn ?? '').trim();
}
