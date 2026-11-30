import { supabase } from './supabase';
import { normalizeAnswerKeyIndex } from './examGrading';

export interface ExamBankQuestion {
  id: string;
  title: string;
  subject: string;
  className: string;
  academicYear: string;
  semester: string;
  prompt: string;
  options: string[];
  answer?: number;
  points: number;
  sourceFormId?: string;
}
export interface ExamPackage {
  id: string;
  title: string;
  subject: string;
  className: string;
  academicYear: string;
  semester: string;
  duration: number;
  questionIds: string[];
  snapshotIds: string[];
  status: 'Aktif' | 'Draft' | 'Arsip';
  createdAt: string;
  archivedAt?: string;
}
export interface ExamAttempt {
  id: string;
  examId: string;
  examTitle: string;
  studentId: string;
  studentName: string;
  className: string;
  answers: Record<string, number>;
  score?: number;
  total?: number;
  percent?: number;
  gradingIssue?: string;
  gradedAt?: string;
  status: 'Mengerjakan' | 'Selesai' | 'Diblokir';
  startedAt: string;
  submittedAt?: string;
  ownerUid?: string;
}
const relation = (value: any) => Array.isArray(value) ? value[0] : value;
const statusMap: Record<string, ExamPackage['status']> = { aktif: 'Aktif', draft: 'Draft', arsip: 'Arsip' };

export function mapSupabaseExamQuestion(row: any): ExamBankQuestion {
  return {
    id: String(row.id),
    title: String(row.judul_paket || (relation(row.mapel)?.nama ? 'Bank Soal ' + relation(row.mapel).nama : 'Paket Soal')),
    subject: String(relation(row.mapel)?.nama || ''),
    className: String(relation(row.kelas)?.nama || ''),
    academicYear: String(relation(row.tahun_ajaran)?.nama || ''),
    semester: String(row.semester || ''),
    prompt: String(row.pertanyaan || ''),
    options: Array.isArray(row.opsi) ? row.opsi.map(String) : [],
    answer: normalizeAnswerKeyIndex(row.kunci) ?? undefined,
    points: Math.max(0, Number(row.bobot || 1)),
    sourceFormId: row.sumber_form_id ? String(row.sumber_form_id) : undefined,
  };
}
export function mapSupabaseExamPackage(row: any): ExamPackage {
  const snapshots = Array.isArray(row.ujian_soal) ? [...row.ujian_soal].sort((a,b)=>Number(a.urutan)-Number(b.urutan)) : [];
  const pengaturan = row.pengaturan && typeof row.pengaturan === 'object' ? row.pengaturan : {};
  return {
    id: String(row.id),
    title: String(row.judul || ''),
    subject: String(relation(row.mapel)?.nama || ''),
    className: String(relation(row.kelas)?.nama || ''),
    academicYear: String(relation(row.tahun_ajaran)?.nama || ''),
    semester: String(row.semester || ''),
    duration: Math.max(1, Number(row.durasi_menit || 60)),
    questionIds: snapshots.map(q => String(q.bank_soal_id)),
    snapshotIds: snapshots.map(q => String(q.id)),
    status: statusMap[String(row.status || '').toLowerCase()] || 'Draft',
    createdAt: String(row.created_at || ''),
    archivedAt: typeof pengaturan.archivedAt === 'string' ? pengaturan.archivedAt : undefined,
  };
}
export function mapSupabaseExamAttempt(row: any, exams: ExamPackage[]): ExamAttempt | null {
  const status = String(row.status || '');
  if (status !== 'berlangsung' && status !== 'selesai' && status !== 'diblokir') return null;
  const exam = exams.find(item => item.id === String(row.ujian_id));
  const examRelation = relation(row.ujian);
  const studentRelation = relation(row.siswa);
  const classRelation = relation(studentRelation?.kelas);
  const rawAnswers = row.submit_payload && typeof row.submit_payload === 'object' ? row.submit_payload : {};
  const answerMap: Record<string, number> = {};
  if (exam) {
    exam.snapshotIds.forEach((snapshotId,index) => {
      const bankId = exam.questionIds[index];
      const value = rawAnswers[snapshotId];
      const answer = normalizeAnswerKeyIndex(value);
      if (answer !== null) answerMap[bankId] = answer;
    });
  } else Object.assign(answerMap, rawAnswers);
  return {
    id: String(row.id),
    examId: String(row.ujian_id),
    examTitle: String(exam?.title || examRelation?.judul || ''),
    studentId: String(row.siswa_id),
    studentName: String(studentRelation?.nama || 'Siswa'),
    className: String(classRelation?.nama || exam?.className || ''),
    answers: answerMap,
    score: typeof row.skor === 'number' ? row.skor : undefined,
    total: typeof row.total === 'number' ? row.total : undefined,
    percent: typeof row.percent === 'number' ? row.percent : undefined,
    gradingIssue: typeof row.grading_issue === 'string' ? row.grading_issue : undefined,
    gradedAt: typeof row.graded_at === 'string' ? row.graded_at : undefined,
    status: status === 'selesai' ? 'Selesai' : status === 'diblokir' ? 'Diblokir' : 'Mengerjakan',
    startedAt: String(row.mulai_at || ''),
    submittedAt: typeof row.selesai_at === 'string' ? row.selesai_at : undefined,
    ownerUid: typeof row.owner_uid === 'string' ? row.owner_uid : undefined,
  };
}

export async function loadSupabaseExamTeacherData() {
  const [questionResult, examResult, attemptResult] = await Promise.all([
    supabase.from('bank_soal').select('id,judul_paket,kelas_id,tahun_ajaran_id,semester,sumber_form_id,pertanyaan,opsi,kunci,bobot,aktif,mapel:mapel(nama),kelas:kelas(nama),tahun:tahun_ajaran(nama)').order('created_at',{ascending:false}),
    supabase.from('ujian').select('id,judul,jenis,mode,tahun_ajaran_id,semester,mapel_id,kelas_id,durasi_menit,mulai,selesai,instruksi,status,pengaturan,dibuat_oleh,created_at,kelas:kelas(nama),mapel:mapel(nama),tahun:tahun_ajaran(nama),ujian_soal(id,urutan,bank_soal_id,pertanyaan_snapshot,opsi_snapshot,kunci_snapshot,tipe_soal,bobot)').eq('mode','simpatik').order('created_at',{ascending:false}),
    supabase.from('ujian_peserta').select('id,ujian_id,siswa_id,status,owner_uid,mulai_at,selesai_at,skor,total,percent,grading_issue,graded_at,submit_payload,ujian:ujian(judul,kelas_id,kelas:kelas(nama)),siswa:siswa(nama,nisn,kelas:kelas(nama))').order('updated_at',{ascending:false}),
  ]);
  if (questionResult.error) throw questionResult.error;
  if (examResult.error) throw examResult.error;
  if (attemptResult.error) throw attemptResult.error;
  const questions = (questionResult.data || []).map(mapSupabaseExamQuestion);
  const exams = (examResult.data || []).map(mapSupabaseExamPackage);
  const attempts = (attemptResult.data || []).map(row => mapSupabaseExamAttempt(row, exams)).filter(Boolean) as ExamAttempt[];
  return { questions, exams, attempts };
}

export async function insertSupabaseExamQuestion(input: {
  prompt: string; options: string[]; answer: number; subject: string; className: string; title: string;
  academicYear: string; semester: string; ownerUid: string;
}) {
  const [subjectRow, classRow, yearRow] = await Promise.all([
    input.subject ? supabase.from('mapel').select('id').eq('nama',input.subject).maybeSingle() : Promise.resolve({data:null,error:null}),
    supabase.from('kelas').select('id').eq('nama',input.className).maybeSingle(),
    supabase.from('tahun_ajaran').select('id').eq('nama',input.academicYear).maybeSingle(),
  ]);
  if (subjectRow.error) throw subjectRow.error;
  if (classRow.error) throw classRow.error;
  if (yearRow.error) throw yearRow.error;
  const { error } = await supabase.from('bank_soal').insert({
    judul_paket: input.title,
    mapel_id: subjectRow.data?.id ?? null,
    kelas_id: classRow.data?.id ?? null,
    tahun_ajaran_id: yearRow.data?.id ?? null,
    semester: input.semester || null,
    tipe_soal: 'pilihan_ganda',
    pertanyaan: input.prompt,
    opsi: input.options,
    kunci: input.answer,
    bobot: 1,
    aktif: true,
    pemilik_id: input.ownerUid,
    sumber: 'manual',
  });
  if (error) throw error;
}

export async function insertSupabaseExam(input: {
  title: string; examType: string; subject: string; className: string; academicYear: string; semester: string;
  duration: number; questionIds: string[]; questions: ExamBankQuestion[]; ownerUid: string;
}) {
  const [subjectRow, classRow, yearRow] = await Promise.all([
    input.subject ? supabase.from('mapel').select('id').eq('nama',input.subject).maybeSingle() : Promise.resolve({data:null,error:null}),
    supabase.from('kelas').select('id').eq('nama',input.className).maybeSingle(),
    supabase.from('tahun_ajaran').select('id').eq('nama',input.academicYear).maybeSingle(),
  ]);
  if (subjectRow.error) throw subjectRow.error;
  if (classRow.error) throw classRow.error;
  if (yearRow.error) throw yearRow.error;
  if (!classRow.data || !yearRow.data) throw new Error('Kelas atau tahun ajaran tidak ditemukan.');
  const selected = input.questionIds.map(id=>input.questions.find(q=>q.id===id)).filter(Boolean) as ExamBankQuestion[];
  if (!selected.length) throw new Error('Pilih minimal satu soal.');
  const { data: exam, error: examError } = await supabase.from('ujian').insert({
    judul: input.title,
    jenis: input.examType,
    mode: 'simpatik',
    tahun_ajaran_id: yearRow.data.id,
    semester: input.semester,
    mapel_id: subjectRow.data?.id ?? null,
    kelas_id: classRow.data.id,
    durasi_menit: input.duration,
    instruksi: '',
    status: 'aktif',
    pengaturan: { questionIds: input.questionIds, archivedAt: null },
    dibuat_oleh: input.ownerUid,
  }).select('id').single();
  if (examError || !exam) throw examError || new Error('Ujian gagal dibuat.');
  const snapshots = selected.map((question, index) => ({
    ujian_id: exam.id,
    bank_soal_id: question.id,
    urutan: index + 1,
    pertanyaan_snapshot: question.prompt,
    opsi_snapshot: question.options,
    kunci_snapshot: { answer: question.answer, points: question.points },
    tipe_soal: 'pilihan_ganda',
    bobot: question.points,
  }));
  const { error: snapshotError } = await supabase.from('ujian_soal').insert(snapshots);
  if (snapshotError) {
    await supabase.from('ujian').delete().eq('id',exam.id);
    throw snapshotError;
  }
  return String(exam.id);
}

export async function setSupabaseExamStatus(examId: string, status: ExamPackage['status'], archivedAt?: string | null) {
  const { data: current, error: readError } = await supabase.from('ujian').select('pengaturan').eq('id',examId).single();
  if (readError) throw readError;
  const settings = current?.pengaturan && typeof current.pengaturan === 'object' ? current.pengaturan : {};
  const { error } = await supabase.from('ujian').update({ status: status.toLowerCase(), pengaturan: { ...settings, archivedAt: archivedAt ?? null } }).eq('id',examId);
  if (error) throw error;
}
export async function deleteSupabaseExam(examId: string) {
  const { data: participants, error: participantError } = await supabase.from('ujian_peserta').select('id').eq('ujian_id',examId);
  if (participantError) throw participantError;
  const ids = (participants || []).map(row=>row.id);
  if (ids.length) {
    const { error: answerDeleteError } = await supabase.from('ujian_jawaban').delete().in('peserta_id',ids);
    if (answerDeleteError) throw answerDeleteError;
    const { error: participantDeleteError } = await supabase.from('ujian_peserta').delete().in('id',ids);
    if (participantDeleteError) throw participantDeleteError;
  }
  const { error: snapshotDeleteError } = await supabase.from('ujian_soal').delete().eq('ujian_id',examId);
  if (snapshotDeleteError) throw snapshotDeleteError;
  const { error } = await supabase.from('ujian').delete().eq('id',examId);
  if (error) throw error;
}

export async function controlSupabaseExamParticipant(examId:string,studentId:string,action:'block'|'unblock'|'reset'){
  const {data,error}=await supabase.functions.invoke('admin-exam-participant-control',{body:{examId,studentId,action}});
  if(error||data?.error)throw new Error(data?.error||'Kontrol peserta ujian gagal.');
  return data as {success:boolean;status:string;resetVersion:number};
}
