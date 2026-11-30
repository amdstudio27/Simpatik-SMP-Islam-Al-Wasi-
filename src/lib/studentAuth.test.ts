import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSupabaseStudentProfile, validateCachedStudentProfile } from './studentAuth';

const metadata = { peran: 'siswa', siswa_id: '123' };
const row = {
  id: 123,
  user_id: 'auth-student-uid',
  nama: 'BUDI SANTOSO',
  nis: '1234',
  nisn: '0012345678',
  jenis_kelamin: 'L',
  status: 'disetujui',
  kelas: { nama: 'VII (Tujuh)' },
};

test('student profile is built only from approved row linked to matching auth metadata', () => {
  const profile = buildSupabaseStudentProfile({ userId: 'auth-student-uid', appMetadata: metadata, studentRow: row });
  assert.deepEqual(profile, {
    id: '123',
    name: 'BUDI SANTOSO',
    className: 'VII (Tujuh)',
    nis: '1234',
    nisn: '0012345678',
    gender: 'L',
    ownerUid: 'auth-student-uid',
  });
});

test('rejects student row if role, student ID, user ID, or approval status mismatches', () => {
  assert.equal(buildSupabaseStudentProfile({ userId: 'auth-student-uid', appMetadata: { peran: 'guru', siswa_id: '123' }, studentRow: row }), null);
  assert.equal(buildSupabaseStudentProfile({ userId: 'auth-student-uid', appMetadata: { peran: 'siswa', siswa_id: '999' }, studentRow: row }), null);
  assert.equal(buildSupabaseStudentProfile({ userId: 'wrong-uid', appMetadata: metadata, studentRow: row }), null);
  assert.equal(buildSupabaseStudentProfile({ userId: 'auth-student-uid', appMetadata: metadata, studentRow: { ...row, status: 'menunggu' } }), null);
  assert.equal(buildSupabaseStudentProfile({ userId: 'auth-student-uid', appMetadata: metadata, studentRow: { ...row, kelas: null } }), null);
});

test('cached student profile is tied to Supabase UID and app_metadata siswa_id', () => {
  const saved = JSON.stringify({ id: '123', name: 'BUDI', className: 'VII', nis: '', nisn: '0012345678', gender: 'L', ownerUid: 'auth-student-uid' });
  assert.equal(validateCachedStudentProfile({ rawJson: saved, userId: 'auth-student-uid', appMetadata: metadata })?.id, '123');
  assert.equal(validateCachedStudentProfile({ rawJson: saved, userId: 'other-uid', appMetadata: metadata }), null);
  assert.equal(validateCachedStudentProfile({ rawJson: saved, userId: 'auth-student-uid', appMetadata: { peran: 'guru', siswa_id: '123' } }), null);
  assert.equal(validateCachedStudentProfile({ rawJson: saved, userId: 'auth-student-uid', appMetadata: { peran: 'siswa', siswa_id: '999' } }), null);
  assert.equal(validateCachedStudentProfile({ rawJson: '{broken', userId: 'auth-student-uid', appMetadata: metadata }), null);
});
