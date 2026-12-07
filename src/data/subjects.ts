export const SCHOOL_SUBJECTS = [
  "Pendidikan Agama Islam dan Budi Pekerti",
  "Pendidikan Pancasila dan Kewarganegaraan",
  "Bahasa Indonesia",
  "Matematika",
  "Ilmu Pengetahuan Alam",
  "Ilmu Pengetahuan Sosial",
  "Bahasa Inggris",
  "Seni Budaya",
  "Pendidikan Jasmani, Olahraga dan Kesehatan",
  "Prakarya",
  "Teknologi Informasi dan Komunikasi",
  "Bahasa Daerah",
  "Baca Tulis Al-Qur'an",
  "Bahasa Arab",
  "Dirasa Islamiyah",
  "Tahsin",
  "Bacaan Sholat, Doa dan Zikir",
  "Tahfiz"
];

/** Stable subject number based on the school's official subject sequence. */
export function getSubjectCode(subjectName: string): string {
  const normalized = String(subjectName || '').trim().toLocaleLowerCase('id-ID');
  const index = SCHOOL_SUBJECTS.findIndex(
    (name) => name.trim().toLocaleLowerCase('id-ID') === normalized
  );
  return index >= 0 ? String(index + 1) : '';
}
