import test from 'node:test';
import assert from 'node:assert/strict';
import { mapSupabaseExamQuestion, mapSupabaseExamPackage, mapSupabaseExamAttempt } from './supabaseExamRepository';

test('maps Supabase bank question relations and normalizes answer key',()=>{
  const question=mapSupabaseExamQuestion({id:11,judul_paket:'Paket Matematika',semester:'Ganjil',pertanyaan:'2+2?',opsi:['3','4','5','6'],kunci:'B',bobot:2,mapel:{nama:'Matematika'},kelas:{nama:'VII (Tujuh)'},tahun_ajaran:{nama:'2026/2027'}});
  assert.equal(question.id,'11');assert.equal(question.title,'Paket Matematika');assert.equal(question.subject,'Matematika');assert.equal(question.className,'VII (Tujuh)');assert.equal(question.academicYear,'2026/2027');assert.equal(question.answer,1);assert.deepEqual(question.options,['3','4','5','6']);assert.equal(question.points,2);
});

test('maps exam package snapshot order and archived metadata',()=>{
  const exam=mapSupabaseExamPackage({id:3,judul:'ASAS',status:'arsip',durasi_menit:45,created_at:'2026-12-01',mapel:{nama:'IPA'},kelas:{nama:'VIII (Delapan)'},tahun:{nama:'2026/2027'},pengaturan:{archivedAt:'2026-12-01T10:00:00Z'},ujian_soal:[{id:20,urutan:2,bank_soal_id:7},{id:19,urutan:1,bank_soal_id:6}]});
  assert.equal(exam.title,'ASAS');assert.equal(exam.status,'Arsip');assert.equal(exam.duration,45);assert.deepEqual(exam.questionIds,['6','7']);assert.deepEqual(exam.snapshotIds,['19','20']);assert.equal(exam.archivedAt,'2026-12-01T10:00:00Z');
});

test('maps participant answer snapshot ids back to bank question ids and blocked status',()=>{
  const exam=mapSupabaseExamPackage({id:3,judul:'Ujian',status:'aktif',durasi_menit:60,kelas:{nama:'VII'},ujian_soal:[{id:20,urutan:2,bank_soal_id:7},{id:19,urutan:1,bank_soal_id:6}]});
  const attempt=mapSupabaseExamAttempt({id:50,ujian_id:3,siswa_id:100,status:'diblokir',owner_uid:null,mulai_at:null,selesai_at:null,submit_payload:{'19':0,'20':3},siswa:{nama:'Siswa',kelas:{nama:'VII'}}},[exam]);
  assert.equal(attempt?.status,'Diblokir');assert.deepEqual(attempt?.answers,{'6':0,'7':3});assert.equal(attempt?.studentName,'Siswa');
});
