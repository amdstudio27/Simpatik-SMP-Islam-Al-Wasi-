function answerKeyValue(raw: unknown): unknown { return raw && typeof raw === 'object' && 'answer' in (raw as Record<string,unknown>) ? (raw as Record<string,unknown>).answer : raw; }
// Student exam API. Keys and grading stay on the server; no student REST policy exposes exam tables.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { computeExamGrade, normalizeAnswerKeyIndex, normalizeStudentAnswerIndex } from './_shared/examGrading.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});
const errorMessage = (message: string, status = 400) => json({ error: message }, status);

function classLevel(grade: number): string {
  return grade === 7 ? 'VII' : grade === 8 ? 'VIII' : grade === 9 ? 'IX' : '';
}
function timeValid(exam: Record<string, unknown>, now: number): boolean {
  const start = exam.mulai ? new Date(String(exam.mulai)).getTime() : null;
  const end = exam.selesai ? new Date(String(exam.selesai)).getTime() : null;
  return (start === null || start <= now) && (end === null || end >= now);
}
function examPayload(exam: Record<string, any>) {
  const relation = Array.isArray(exam.mapel) ? exam.mapel[0] : exam.mapel;
  return {
    id: String(exam.id),
    title: String(exam.judul || ''),
    examType: String(exam.jenis || ''),
    subject: String(relation?.nama || ''),
    classLevel: classLevel(Number(exam.kelas?.tingkat ?? exam.kelas_id)),
    duration: Math.max(1, Number(exam.durasi_menit || 60)),
    startAt: exam.mulai ?? null,
    endAt: exam.selesai ?? null,
    instructions: String(exam.instruksi || ''),
    status: String(exam.status || ''),
  };
}
function extractAnswer(value: unknown): number | null {
  if (value && typeof value === 'object' && 'index' in value) return normalizeStudentAnswerIndex((value as { index?: unknown }).index);
  return normalizeStudentAnswerIndex(value);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorMessage('Metode tidak didukung.', 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const bearer = req.headers.get('authorization') || '';
  const jwt = bearer.replace(/^Bearer\s+/i, '');
  if (!url || !serviceKey || !jwt) return errorMessage('Sesi siswa tidak tersedia.', 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(jwt);
  const user = authData.user;
  if (authError || !user || user.app_metadata?.peran !== 'siswa' || !user.app_metadata?.siswa_id) {
    return errorMessage('Akses hanya untuk akun siswa yang terverifikasi.', 403);
  }

  const { data: student, error: studentError } = await admin
    .from('siswa')
    .select('id,user_id,nama,nis,nisn,jenis_kelamin,status,kelas_id,kelas:kelas(tingkat,nama)')
    .eq('user_id', user.id)
    .maybeSingle();
  if (studentError || !student || String(student.id) !== String(user.app_metadata.siswa_id) || student.status !== 'disetujui') {
    return errorMessage('Data siswa tidak valid atau belum disetujui.', 403);
  }
  const grade = Number(Array.isArray(student.kelas) ? student.kelas[0]?.tingkat : student.kelas?.tingkat);
  const level = classLevel(grade);
  if (!level) return errorMessage('Kelas siswa belum valid.', 403);

  let body: { action?: unknown; examId?: unknown; answers?: unknown };
  try { body = await req.json(); } catch { return errorMessage('Permintaan tidak valid.', 400); }
  const action = String(body.action || '');
  const examId = String(body.examId || '');
  const now = Date.now();

  if (action === 'list') {
    const { data: examRows, error: examError } = await admin
      .from('ujian')
      .select('id,judul,jenis,mode,kelas_id,mapel_id,durasi_menit,mulai,selesai,instruksi,status,kelas:kelas(tingkat),mapel:mapel(nama)')
      .eq('mode', 'simpatik')
      .eq('status', 'aktif')
      .eq('kelas_id', student.kelas_id);
    if (examError) return errorMessage('Daftar ujian belum dapat dimuat.', 500);
    const exams = (examRows || []).filter(row => timeValid(row, now));
    const ids = exams.map(row => row.id);
    const questionCounts = new Map<string, number>();
    const participantRows = new Map<string, Record<string, any>>();
    if (ids.length) {
      const { data: questionRows } = await admin.from('ujian_soal').select('ujian_id').in('ujian_id', ids);
      (questionRows || []).forEach(row => questionCounts.set(String(row.ujian_id), (questionCounts.get(String(row.ujian_id)) || 0) + 1));
      const { data: participants } = await admin.from('ujian_peserta').select('ujian_id,status,skor,total,percent,grading_issue,reset_version,owner_uid').eq('siswa_id', student.id).in('ujian_id', ids);
      (participants || []).forEach(row => participantRows.set(String(row.ujian_id), row));
    }
    return json({
      exams: exams.map(row => ({ ...examPayload(row), questionCount: questionCounts.get(String(row.id)) || 0, attempt: participantRows.get(String(row.id)) || null })),
    });
  }

  if (!examId) return errorMessage('ID ujian tidak valid.');
  const { data: exam, error: examError } = await admin
    .from('ujian')
    .select('id,judul,jenis,mode,kelas_id,mapel_id,durasi_menit,mulai,selesai,instruksi,status,kelas:kelas(tingkat),mapel:mapel(nama)')
    .eq('id', examId)
    .eq('mode', 'simpatik')
    .eq('kelas_id', student.kelas_id)
    .maybeSingle();
  if (examError || !exam) return errorMessage('Ujian tidak ditemukan untuk kelas siswa.', 404);
  if (action === 'start' && exam.status !== 'aktif') return errorMessage('Ujian belum aktif.', 403);
  if (action === 'start' && !timeValid(exam, now)) return errorMessage('Ujian di luar jadwal.', 403);

  const { data: questions, error: questionsError } = await admin
    .from('ujian_soal')
    .select('id,urutan,pertanyaan_snapshot,opsi_snapshot,tipe_soal,bobot,kunci_snapshot')
    .eq('ujian_id', exam.id)
    .order('urutan', { ascending: true });
  if (questionsError || !questions?.length) return errorMessage('Paket soal belum tersedia.', 404);
  const safeQuestions = questions.map(q => ({
    id: String(q.id),
    order: Number(q.urutan),
    prompt: String(q.pertanyaan_snapshot || ''),
    options: Array.isArray(q.opsi_snapshot) ? q.opsi_snapshot : [],
    type: String(q.tipe_soal || ''),
    points: Number(q.bobot || 1),
  }));

  const { data: existingParticipant, error: participantLookupError } = await admin
    .from('ujian_peserta')
    .select('id,ujian_id,siswa_id,status,reset_version,owner_uid,mulai_at,selesai_at,skor,total,percent,grading_issue,kontrol')
    .eq('ujian_id', exam.id)
    .eq('siswa_id', student.id)
    .maybeSingle();
  if (participantLookupError) return errorMessage('Status pengerjaan belum dapat dibaca.', 500);

  if (action === 'start') {
    if (existingParticipant?.status === 'diblokir' || existingParticipant?.kontrol?.blocked === true) return errorMessage('Akses ujian dibatasi oleh guru.', 403);
    if (existingParticipant?.status === 'selesai') return errorMessage('Ujian ini sudah selesai dikerjakan.', 409);
    if (existingParticipant?.status === 'berlangsung' && existingParticipant.owner_uid && existingParticipant.owner_uid !== user.id) {
      return errorMessage('Sesi pengerjaan sudah aktif di perangkat lain.', 409);
    }
    const duration = Math.max(1, Number(exam.durasi_menit || 60));
    const started = existingParticipant?.status === 'berlangsung' && existingParticipant.mulai_at
      ? String(existingParticipant.mulai_at)
      : new Date(now).toISOString();
    if (existingParticipant && existingParticipant.status !== 'berlangsung') {
      await admin.from('ujian_jawaban').delete().eq('peserta_id', existingParticipant.id);
    }
    const participantPayload = {
      ujian_id: exam.id,
      siswa_id: student.id,
      status: 'berlangsung',
      owner_uid: user.id,
      mulai_at: started,
      reset_version: Number(existingParticipant?.reset_version || 0),
      kontrol: { ...(existingParticipant?.kontrol || {}), blocked: false, autoSubmitted: false },
      selesai_at: null,
      skor: null,
      total: null,
      percent: null,
      grading_issue: null,
      graded_at: null,
      submit_payload: null,
      updated_at: new Date(now).toISOString(),
    };
    let participantId = existingParticipant?.id;
    if (existingParticipant) {
      const { data: updated, error: updateError } = await admin.from('ujian_peserta').update(participantPayload).eq('id', participantId).select('id').single();
      if (updateError || !updated) return errorMessage('Pengerjaan ujian belum dapat dimulai.', 500);
    } else {
      const { data: inserted, error: insertError } = await admin.from('ujian_peserta').insert(participantPayload).select('id').single();
      if (insertError || !inserted) return errorMessage('Pengerjaan ujian belum dapat dimulai.', 409);
      participantId = inserted.id;
    }
    const endAt = new Date(new Date(started).getTime() + duration * 60 * 1000).toISOString();
    const { data: savedRows } = await admin.from('ujian_jawaban').select('ujian_soal_id,jawaban').eq('peserta_id', participantId);
    const savedAnswers: Record<string, number> = {};
    (savedRows || []).forEach(row => { const value = extractAnswer(row.jawaban); if (value !== null) savedAnswers[String(row.ujian_soal_id)] = value; });
    return json({ participantId: String(participantId), exam: examPayload(exam), questions: safeQuestions, answers: savedAnswers, startedAt: started, deadlineAt: endAt });
  }

  if (!existingParticipant || existingParticipant.owner_uid !== user.id) return errorMessage('Sesi pengerjaan tidak ditemukan.', 403);
  if (existingParticipant.status === 'diblokir' || existingParticipant.kontrol?.blocked === true) return errorMessage('Akses ujian dibatasi oleh guru.', 403);

  const questionIdSet = new Set(safeQuestions.map(q => q.id));
  const answerMapFromPayload = (raw: unknown): Record<string, number> => {
    const clean: Record<string, number> = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
    Object.entries(raw as Record<string, unknown>).forEach(([id, value]) => {
      if (!questionIdSet.has(id)) return;
      const normalized = extractAnswer(value);
      if (normalized !== null && normalized >= 0 && normalized < safeQuestions.find(q => q.id === id)!.options.length) clean[id] = normalized;
    });
    return clean;
  };
  const persistAnswers = async (answerMap: Record<string, number>) => {
    const rows = Object.entries(answerMap).map(([id, answer]) => ({ peserta_id: existingParticipant.id, ujian_soal_id: id, jawaban: answer, updated_at: new Date().toISOString() }));
    if (!rows.length) return;
    const { error } = await admin.from('ujian_jawaban').upsert(rows, { onConflict: 'peserta_id,ujian_soal_id' });
    if (error) throw error;
  };
  const readSavedAnswers = async () => {
    const { data, error } = await admin.from('ujian_jawaban').select('ujian_soal_id,jawaban').eq('peserta_id', existingParticipant.id);
    if (error) throw error;
    const saved: Record<string, number> = {};
    (data || []).forEach(row => {
      const value = extractAnswer(row.jawaban);
      if (value !== null) saved[String(row.ujian_soal_id)] = value;
    });
    return saved;
  };
  const startMs = existingParticipant.mulai_at ? new Date(existingParticipant.mulai_at).getTime() : now;
  const deadline = startMs + Math.max(1, Number(exam.durasi_menit || 60)) * 60 * 1000;
  const expired = now >= deadline || (exam.selesai && now >= new Date(exam.selesai).getTime());

  if (action === 'save') {
    if (existingParticipant.status !== 'berlangsung') return errorMessage('Ujian tidak sedang berlangsung.', 409);
    if (expired) return errorMessage('Waktu ujian telah habis. Jawaban tersimpan akan dikirim untuk penilaian.', 409);
    try { await persistAnswers(answerMapFromPayload(body.answers)); } catch (error) { console.error('Simpan jawaban:', error); return errorMessage('Jawaban belum dapat disimpan.', 500); }
    return json({ success: true, savedAt: new Date().toISOString() });
  }

  if (action === 'submit') {
    if (existingParticipant.status === 'selesai') return json({ score: existingParticipant.skor, total: existingParticipant.total, percent: existingParticipant.percent, gradingIssue: existingParticipant.grading_issue, alreadySubmitted: true });
    if (existingParticipant.status !== 'berlangsung') return errorMessage('Ujian tidak sedang berlangsung.', 409);
    let finalAnswers: Record<string, number>;
    try {
      if (expired) {
        // Setelah deadline, gunakan hanya jawaban yang sudah tersimpan di server.
        finalAnswers = await readSavedAnswers();
      } else {
        finalAnswers = answerMapFromPayload(body.answers);
        await persistAnswers(finalAnswers);
      }
    } catch (error) { console.error('Submit jawaban:', error); return errorMessage('Jawaban belum dapat dikirim.', 500); }

    const keyMap: Record<string, { answer?: unknown; points?: unknown } | null> = {};
    const packagePoints: Record<string, unknown> = {};
    questions.forEach(q => {
      keyMap[String(q.id)] = { answer: answerKeyValue(q.kunci_snapshot), points: q.bobot };
      packagePoints[String(q.id)] = q.bobot;
    });
    const grade = computeExamGrade(safeQuestions.map(q => q.id), finalAnswers, keyMap, packagePoints);
    const scoredRows = safeQuestions.map(q => {
      const answer = finalAnswers[q.id];
      const key = normalizeAnswerKeyIndex(answerKeyValue(questions.find(row => String(row.id) === q.id)?.kunci_snapshot));
      const isCorrect = answer !== undefined && key !== null ? answer === key : null;
      const points = Math.max(0, Number(q.points || 1));
      return { peserta_id: existingParticipant.id, ujian_soal_id: q.id, jawaban: answer ?? null, skor: isCorrect === true ? points : 0, is_correct: isCorrect, updated_at: new Date().toISOString() };
    });
    const { error: answerWriteError } = await admin.from('ujian_jawaban').upsert(scoredRows, { onConflict: 'peserta_id,ujian_soal_id' });
    if (answerWriteError) return errorMessage('Nilai jawaban belum dapat disimpan.', 500);
    const resultPayload = { status: 'selesai', selesai_at: new Date(now).toISOString(), skor: grade.score, total: grade.total, percent: grade.percent, grading_issue: grade.gradingIssue, graded_at: new Date(now).toISOString(), submit_payload: finalAnswers, kontrol: { ...(existingParticipant.kontrol || {}), autoSubmitted: expired }, updated_at: new Date(now).toISOString() };
    const { error: finishError } = await admin.from('ujian_peserta').update(resultPayload).eq('id', existingParticipant.id);
    if (finishError) return errorMessage('Nilai ujian belum dapat disimpan.', 500);
    return json({ score: grade.score, total: grade.total, percent: grade.percent, gradingIssue: grade.gradingIssue, autoSubmitted: expired });
  }

  if (action === 'result') {
    if (existingParticipant.status !== 'selesai') return errorMessage('Hasil ujian belum tersedia.', 409);
    return json({ score: existingParticipant.skor, total: existingParticipant.total, percent: existingParticipant.percent, gradingIssue: existingParticipant.grading_issue, submittedAt: existingParticipant.selesai_at });
  }
  return errorMessage('Aksi ujian tidak dikenal.');
});
