import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Save, WifiOff } from 'lucide-react';
import type { StudentProfile } from '../lib/studentAuth';
import {
  listStudentExams,
  saveStudentExamAnswers,
  startStudentExam,
  submitStudentExam,
  type StudentExamListItem,
  type StudentExamQuestion,
  type StudentExamResult,
} from '../lib/studentExamApi';
import { readOfflineRecord, readOfflineRecords, saveOfflineRecord, deleteOfflineRecord } from '../lib/examOffline';

interface ActiveStudentExam {
  exam: StudentExamListItem;
  participantId: string;
  questions: StudentExamQuestion[];
  answers: Record<string, number>;
  startedAt: string;
  deadlineAt: string;
  ownerUid: string;
}
interface PendingStudentSubmit {
  examId: string;
  participantId: string;
  answers: Record<string, number>;
  ownerUid: string;
  submittedAt: string;
  autoSubmitted: boolean;
}

const activeCacheKey = 'student-exam-active';
const pendingPrefix = 'student-exam-pending:';
const completionPrefix = 'student-exam-completion:';
const field = 'rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#E3F7EC]';
const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#087640] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#065F35] disabled:cursor-not-allowed disabled:opacity-50';

function formatTime(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function StudentExamPage({ student, linkedExamId = '' }: { student: StudentProfile; linkedExamId?: string }) {
  const [exams, setExams] = useState<StudentExamListItem[]>([]);
  const [active, setActive] = useState<ActiveStudentExam | null>(null);
  const [result, setResult] = useState<{ exam: StudentExamListItem; result: StudentExamResult; pending: boolean } | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const submittedRef = useRef(false);
  const activeRef = useRef<ActiveStudentExam | null>(null);
  activeRef.current = active;

  const refreshExams = async () => {
    try {
      const response = await listStudentExams();
      const visible = linkedExamId ? (response.exams || []).filter(item => item.id === linkedExamId) : (response.exams || []);
      setExams(visible);
      return visible;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Daftar ujian belum dapat dimuat.');
      return [];
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      setLoading(true);
      const cached = await readOfflineRecord<ActiveStudentExam>(activeCacheKey);
      if (cached && cached.ownerUid === student.ownerUid) {
        if (!cancelled) {
          setActive(cached);
          setQuestionIndex(0);
        }
      } else if (cached) {
        await deleteOfflineRecord(activeCacheKey);
      }
      await refreshExams();
      if (!cancelled) setLoading(false);
    };
    void restore();
    return () => { cancelled = true; };
  }, [student.ownerUid, linkedExamId]);

  const syncPending = async () => {
    if (!isOnline || syncing) return;
    setSyncing(true);
    try {
      const pending = await readOfflineRecords<PendingStudentSubmit>(pendingPrefix);
      for (const item of pending) {
        if (item.ownerUid !== student.ownerUid) continue;
        try {
          const graded = await submitStudentExam(item.examId, item.answers);
          const exam = exams.find(e => e.id === item.examId);
          if (exam) setResult({ exam, result: graded, pending: false });
          await saveOfflineRecord(completionPrefix + item.examId, { examId: item.examId, submittedAt: item.submittedAt, result: graded });
          await deleteOfflineRecord(pendingPrefix + item.examId);
          const cached = await readOfflineRecord<ActiveStudentExam>(activeCacheKey);
          if (cached?.exam?.id === item.examId) await deleteOfflineRecord(activeCacheKey);
        } catch (error) {
          console.warn('Sinkronisasi ujian siswa tertunda:', error);
        }
      }
      await refreshExams();
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    const online = () => { setIsOnline(true); void syncPending(); void refreshExams(); };
    const offline = () => setIsOnline(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => { window.removeEventListener('online', online); window.removeEventListener('offline', offline); };
  }, [student.ownerUid, linkedExamId, exams, syncing]);

  const remainingMs = active ? new Date(active.deadlineAt).getTime() - now : 0;
  const currentQuestion = active?.questions[questionIndex];
  const progress = active ? Math.round((Object.keys(active.answers).length / Math.max(1, active.questions.length)) * 100) : 0;

  const start = async (exam: StudentExamListItem) => {
    setLoading(true);
    setMessage('');
    setResult(null);
    submittedRef.current = false;
    if (!isOnline) {
      setMessage('Koneksi internet diperlukan untuk memulai ujian. Ujian yang sudah dimulai dapat dilanjutkan dari data tersimpan.');
      setLoading(false);
      return;
    }
    const completed = await readOfflineRecord<any>(completionPrefix + exam.id);
    if (completed || exam.attempt?.status === 'selesai') {
      setResult({ exam, result: completed?.result || { score: exam.attempt?.score, total: exam.attempt?.total, percent: exam.attempt?.percent, gradingIssue: exam.attempt?.grading_issue }, pending: false });
      setLoading(false);
      return;
    }
    try {
      const started = await startStudentExam(exam.id);
      const newActive: ActiveStudentExam = {
        exam: started.exam,
        participantId: started.participantId,
        questions: started.questions,
        answers: started.answers || {},
        startedAt: started.startedAt,
        deadlineAt: started.deadlineAt,
        ownerUid: student.ownerUid,
      };
      setActive(newActive);
      setQuestionIndex(0);
      setResult(null);
      await saveOfflineRecord(activeCacheKey, newActive);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Ujian belum dapat dimulai.');
    } finally {
      setLoading(false);
    }
  };

  const chooseAnswer = async (answerIndex: number) => {
    if (!active || !currentQuestion || saving || remainingMs <= 0) return;
    const updated = { ...active, answers: { ...active.answers, [currentQuestion.id]: answerIndex } };
    setActive(updated);
    await saveOfflineRecord(activeCacheKey, updated);
    if (isOnline) {
      try {
        await saveStudentExamAnswers(active.exam.id, updated.answers);
      } catch {
        setMessage('Jawaban tersimpan di perangkat. Sinkronisasi akan dicoba saat koneksi kembali.');
      }
    }
  };

  const finish = async (autoSubmitted = false) => {
    const current = activeRef.current;
    if (!current || saving || submittedRef.current) return;
    submittedRef.current = true;
    setSaving(true);
    const pending: PendingStudentSubmit = {
      examId: current.exam.id,
      participantId: current.participantId,
      answers: current.answers,
      ownerUid: current.ownerUid,
      submittedAt: new Date().toISOString(),
      autoSubmitted,
    };
    try {
      if (isOnline) {
        const graded = await submitStudentExam(current.exam.id, current.answers);
        setResult({ exam: current.exam, result: graded, pending: false });
        await saveOfflineRecord(completionPrefix + current.exam.id, { examId: current.exam.id, submittedAt: pending.submittedAt, result: graded });
        await deleteOfflineRecord(pendingPrefix + current.exam.id);
        setMessage(graded.autoSubmitted ? 'Waktu habis. Jawaban yang tersimpan telah dinilai oleh server.' : 'Jawaban berhasil dikirim dan dinilai oleh server.');
        await refreshExams();
      } else {
        await saveOfflineRecord(pendingPrefix + current.exam.id, pending);
        setResult({ exam: current.exam, result: {}, pending: true });
        setMessage('Ujian selesai offline. Jawaban tersimpan di perangkat dan akan dikirim saat internet kembali. Nilai belum tersedia.');
      }
      await deleteOfflineRecord(activeCacheKey);
      setActive(null);
    } catch (error) {
      await saveOfflineRecord(pendingPrefix + current.exam.id, pending);
      setResult({ exam: current.exam, result: {}, pending: true });
      setMessage(error instanceof Error ? error.message + ' Jawaban tetap tersimpan di perangkat.' : 'Jawaban tersimpan dan akan disinkronkan saat koneksi kembali.');
      await deleteOfflineRecord(activeCacheKey);
      setActive(null);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!active || remainingMs > 0 || saving || submittedRef.current) return;
    void finish(true);
  }, [active, remainingMs, saving]);

  if (loading && !active && !result) return <div className="rounded-2xl bg-white p-6 text-sm text-slate-500">Memuat data ujian…</div>;

  if (result) return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E3F7EC] text-[#087640]"><CheckCircle2 size={28}/></div>
    <h2 className="mt-3 text-center text-xl font-black text-slate-800">{result.pending ? 'Ujian tersimpan' : 'Ujian selesai'}</h2>
    <p className="mt-2 text-center text-sm text-slate-500">{result.exam.title}</p>
    {result.pending ? <p className="mt-4 rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-800">Nilai menunggu sinkronisasi ke server. Kunci jawaban tidak tersedia di perangkat.</p> : <div className="mt-4 rounded-xl bg-[#E3F7EC] p-4 text-center"><p className="text-sm text-[#087640]">Nilai</p><p className="text-3xl font-black text-[#087640]">{typeof result.result.percent === 'number' ? result.result.percent : '—'}{typeof result.result.percent === 'number' ? '%' : ''}</p><p className="mt-1 text-sm text-[#087640]">{typeof result.result.score === 'number' && typeof result.result.total === 'number' ? `${result.result.score} / ${result.result.total} poin` : 'Nilai belum tersedia'}</p>{result.result.gradingIssue&&<p className="mt-2 text-xs text-amber-800">{result.result.gradingIssue}</p>}</div>}
    <div className="mt-4 flex flex-wrap justify-center gap-2"><button className={button} onClick={()=>{setResult(null);setMessage('');void refreshExams();}}>Kembali ke daftar ujian</button>{result.pending&&isOnline&&<button className="rounded-xl border border-[#087640] px-4 py-2.5 text-sm font-bold text-[#087640]" disabled={syncing} onClick={()=>void syncPending()}>{syncing?'Menyinkronkan…':'Sinkronkan sekarang'}</button>}</div>
  </section>;

  if (active && currentQuestion) return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h2 className="text-lg font-black text-slate-800">{active.exam.title}</h2><p className="mt-1 text-xs text-slate-500">{active.exam.subject || 'Tanpa Mata Pelajaran'} · {active.exam.classLevel}</p></div><div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700"><Clock size={16}/>{formatTime(remainingMs)}</div></div>
    {remainingMs <= 600000 && remainingMs > 0 && <div className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">Peringatan 10 menit: jika waktu habis, ujian tidak terkirim. Segera periksa jawaban Anda.</div>}
    {!isOnline&&<div className="flex items-center gap-2 rounded-xl bg-slate-100 p-2 text-xs font-semibold text-slate-600"><WifiOff size={14}/> Offline. Jawaban disimpan di perangkat.</div>}
    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-[#16A34A]" style={{width:progress+'%'}}/></div>
    <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-10">{active.questions.map((q,i)=><button key={q.id} onClick={()=>setQuestionIndex(i)} className={'h-9 rounded-lg text-xs font-bold '+(i===questionIndex?'bg-[#087640] text-white':active.answers[q.id]!==undefined?'bg-[#E3F7EC] text-[#087640]':'bg-slate-100 text-slate-600')}>{i+1}</button>)}</div>
    <div className="rounded-xl border border-slate-200 p-4"><p className="text-xs font-bold text-[#087640]">SOAL {questionIndex+1} / {active.questions.length}</p><p className="mt-2 whitespace-pre-wrap text-base font-semibold text-slate-800">{currentQuestion.prompt}</p><div className="mt-4 space-y-2">{currentQuestion.options.map((option,i)=><button key={i} disabled={saving||remainingMs<=0} onClick={()=>void chooseAnswer(i)} className={'flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition '+(active.answers[currentQuestion.id]===i?'border-[#16A34A] bg-[#E3F7EC] text-[#087640]':'border-slate-200 bg-white text-slate-700 hover:border-[#16A34A]')}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold">{String.fromCharCode(65+i)}</span><span>{option}</span></button>)}</div></div>
    <div className="flex flex-wrap items-center justify-between gap-2"><button disabled={questionIndex===0} onClick={()=>setQuestionIndex(i=>Math.max(0,i-1))} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 disabled:opacity-40"><ArrowLeft size={15} className="mr-1 inline"/>Sebelumnya</button><span className="text-xs text-slate-500">{Object.keys(active.answers).length} dari {active.questions.length} terjawab</span><button disabled={questionIndex===active.questions.length-1} onClick={()=>setQuestionIndex(i=>Math.min(active.questions.length-1,i+1))} className="rounded-xl border border-[#087640] px-4 py-2.5 text-sm font-bold text-[#087640] disabled:opacity-40">Berikutnya</button></div>
    <div className="flex items-center justify-between gap-2 border-t pt-3"><span className="flex items-center gap-1 text-xs text-slate-500"><Save size={14}/>Autosimpan</span><button disabled={saving} onClick={()=>void finish(false)} className={button}>{saving?'Mengirim…':'Selesaikan ujian'}</button></div>
  </section>;

  return <section className="space-y-3">
    {message&&<div className="rounded-xl bg-[#E3F7EC] p-3 text-sm text-[#087640]">{message}</div>}
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-black text-slate-800">Ujian SIMPATIK</h2><p className="mt-1 text-sm text-slate-500">{student.name} · {student.className}</p></div>{syncing&&<span className="text-xs font-semibold text-slate-500">Sinkronisasi…</span>}</div><div className="mt-4 space-y-2">{exams.map(exam=>{const completed=exam.attempt?.status==='selesai'||Boolean(exam.id&&exams.some(e=>e.id===exam.id&&e.attempt?.status==='selesai'));const blocked=exam.attempt?.status==='diblokir';const ongoing=exam.attempt?.status==='berlangsung';return <div key={exam.id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-extrabold text-slate-800">{exam.title}</h3><p className="mt-1 text-xs text-slate-500">{exam.subject||'Tanpa Mata Pelajaran'} · {exam.classLevel} · {exam.questionCount} soal · {exam.duration} menit</p>{exam.instructions&&<p className="mt-2 text-xs text-slate-500">{exam.instructions}</p>}</div><button disabled={loading||completed||blocked||!isOnline} onClick={()=>void start(exam)} className={button}>{completed?'Selesai':blocked?'Diblokir':ongoing?'Lanjutkan':'Mulai ujian'}</button></div>{completed&&<p className="mt-2 text-xs font-semibold text-[#087640]">Ujian sudah diselesaikan. Satu kali pengerjaan.</p>}{blocked&&<p className="mt-2 text-xs font-semibold text-rose-700">Akses ujian dibatasi guru.</p>}{!isOnline&&<p className="mt-2 text-xs text-slate-500">Koneksi internet diperlukan untuk memulai ujian baru.</p>}</div>})}{!exams.length&&<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{loading?'Memuat ujian…':'Belum ada ujian aktif untuk kelas Anda.'}</p>}</div></div>
  </section>;
}
