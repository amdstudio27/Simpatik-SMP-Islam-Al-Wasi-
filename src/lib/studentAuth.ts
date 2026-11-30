export interface StudentProfile {
  id: string;
  name: string;
  className: string;
  nis: string;
  nisn: string;
  gender: string;
  ownerUid: string;
}

type AppMetadata = Record<string, unknown> | undefined;
type StudentRow = Record<string, unknown>;

function classNameFromRow(row: StudentRow): string {
  const relation = row.kelas;
  const kelas = Array.isArray(relation) ? relation[0] : relation;
  if (typeof row.className === 'string') return row.className.trim();
  if (kelas && typeof kelas === 'object' && 'nama' in kelas) return String((kelas as { nama?: unknown }).nama ?? '').trim();
  return '';
}

export function buildSupabaseStudentProfile(params: {
  userId: string;
  appMetadata: AppMetadata;
  studentRow: StudentRow | null | undefined;
}): StudentProfile | null {
  const metadata = params.appMetadata;
  const row = params.studentRow;
  if (metadata?.peran !== 'siswa' || !params.userId || !row) return null;
  const metadataStudentId = String(metadata.siswa_id ?? '');
  const id = String(row.id ?? '');
  if (!id || !metadataStudentId || id !== metadataStudentId) return null;
  if (String(row.user_id ?? '') !== params.userId || row.status !== 'disetujui') return null;
  const name = String(row.nama ?? row.name ?? '').trim();
  const className = classNameFromRow(row);
  if (!name || !className) return null;
  return {
    id,
    name,
    className,
    nis: String(row.nis ?? ''),
    nisn: String(row.nisn ?? ''),
    gender: String(row.jenis_kelamin ?? row.gender ?? ''),
    ownerUid: params.userId,
  };
}

export function validateCachedStudentProfile(params: {
  rawJson: string | null;
  userId: string;
  appMetadata: AppMetadata;
}): StudentProfile | null {
  if (!params.rawJson || !params.userId || params.appMetadata?.peran !== 'siswa') return null;
  const metadataStudentId = String(params.appMetadata.siswa_id ?? '');
  try {
    const parsed = JSON.parse(params.rawJson) as Partial<StudentProfile>;
    if (!parsed || !parsed.id || !parsed.name || !parsed.className || !parsed.ownerUid) return null;
    if (String(parsed.id) !== metadataStudentId || parsed.ownerUid !== params.userId) return null;
    return {
      id: String(parsed.id),
      name: String(parsed.name),
      className: String(parsed.className),
      nis: String(parsed.nis ?? ''),
      nisn: String(parsed.nisn ?? ''),
      gender: String(parsed.gender ?? ''),
      ownerUid: params.userId,
    };
  } catch {
    return null;
  }
}
