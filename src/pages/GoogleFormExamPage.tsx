import React, { useEffect, useMemo, useState } from 'react';
import { listGoogleFormExams, saveGoogleFormExam, deleteGoogleFormExam, loadGoogleFormResults, loadGoogleFormParticipantControls, setGoogleFormParticipantControl } from '../lib/googleFormAdminApi';
import { Archive, ChevronDown, ExternalLink, FilePlus2, Link2, Pencil, Save, Trash2, X, Users, RotateCcw, Ban, MoreVertical, Copy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { getClassDisplayName, getClassLevel, SCHOOL_CLASSES } from '../lib/classes';

type FormExam = {
  id: string;
  examType?: string;
  enableSchedule?: boolean;
  enableCountdown?: boolean;
  enablePenalty?: boolean;
  title: string;
  subject: string;
  className: string;
  classLevel: string;
  formId: string;
  formUrl: string;
  startAt: string;
  endAt: string;
  duration: number;
  status: 'Draft' | 'Aktif' | 'Arsip';
  createdAt?: string;
  createdBy?: string;
};

const NO_SUBJECT = '__NO_SUBJECT__';

type GoogleFormResult = { id: string; examId: string; studentName: string; nisn: string; score: number; total: number; percent: number; submittedAt: string };
type ParticipantStudent = { id: string; name?: string; className?: string; status?: string; nisn?: string };
type ExamParticipantControl = { id: string; examId: string; studentId: string; studentName: string; classLevel: string; blocked: boolean; resetVersion: number; completedAt?: any; updatedAt?: string };

type FormExamDraft = { title: string; examType: string; subject: string; className: string; formUrl: string; enableSchedule: boolean; startAt: string; endAt: string; enableCountdown: boolean; duration: number; enablePenalty: boolean; status: FormExam['status'] };

const emptyForm: FormExamDraft = {
  title: '',
  examType: '',
  subject: '',
  className: '',
  formUrl: '',
  enableSchedule: false,
  startAt: '',
  endAt: '',
  enableCountdown: false,
  duration: 60,
  enablePenalty: false,
  status: 'Draft',
};

const ExamTitleMarquee: React.FC<{ title: string }> = ({ title }) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const textRef = React.useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(0);

  useEffect(() => {
    const measure = () => {
      if (!containerRef.current || !textRef.current) return;
      setOverflow(Math.max(0, textRef.current.scrollWidth - containerRef.current.clientWidth));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [title]);

  return (
    <div ref={containerRef} className="mt-0.5 overflow-hidden whitespace-nowrap text-[11px] font-medium leading-tight text-slate-500">
      <span ref={textRef} className={overflow > 2 ? 'inline-block animate-exam-title-marquee' : 'inline-block'} style={overflow > 2 ? { ['--exam-title-distance' as string]: overflow + 'px', animationDuration: Math.max(5, overflow / 18) + 's' } as React.CSSProperties : undefined}>{title}</span>
      {overflow > 2 && <style>{'@keyframes examTitleMarquee { 0%, 12% { transform: translateX(0); } 88%, 100% { transform: translateX(calc(-1 * var(--exam-title-distance))); } } .animate-exam-title-marquee { animation-name: examTitleMarquee; animation-timing-function: linear; animation-iteration-count: infinite; }'}</style>}
    </div>
  );
};

function getGoogleFormUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.hostname !== 'docs.google.com' || !url.pathname.includes('/forms/')) return null;
    const match = url.pathname.match(/\/forms\/(?:d\/e\/|d\/)([a-zA-Z0-9_-]+)/);
    if (!match?.[1]) return null;
    const responderUrl = new URL('https://docs.google.com/forms/d/e/' + match[1] + '/viewform');
    url.searchParams.forEach((value, key) => {
      if (/^entry\.\d+$/.test(key)) responderUrl.searchParams.set(key, value);
    });
    return responderUrl.toString();
  } catch {
    return null;
  }
}

function getFormId(value: string) {
  const url = getGoogleFormUrl(value);
  if (!url) return '';
  return new URL(url).pathname.match(/\/forms\/(?:d\/e\/|d\/)([a-zA-Z0-9_-]+)/)?.[1] || '';
}

function getEmbedUrl(value: string) {
  const url = getGoogleFormUrl(value);
  if (!url) return '';
  const parsed = new URL(url);
  parsed.searchParams.set('embedded', 'true');
  return parsed.toString();
}

export const GoogleFormExamPage: React.FC = () => {
  const { currentUser, firebaseUser } = useAuth();
  const { subjects, students } = useData();
  const [exams, setExams] = useState<FormExam[]>([]);
  const [results, setResults] = useState<GoogleFormResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<FormExamDraft>(emptyForm);
  const [advancedSettingsOpen, setAdvancedSettingsOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [previewId, setPreviewId] = useState('');
  const [previewTab, setPreviewTab] = useState<'preview' | 'participants'>('preview');
  const [previewSearch, setPreviewSearch] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [examMenuId, setExamMenuId] = useState('');
  const [examMenuOpensUp, setExamMenuOpensUp] = useState(false);
  const [participantPanelId, setParticipantPanelId] = useState('');
  const [participantStudents, setParticipantStudents] = useState<ParticipantStudent[]>([]);
  const [participantControls, setParticipantControls] = useState<ExamParticipantControl[]>([]);
  const [participantSearch, setParticipantSearch] = useState('');
  const [pendingParticipantControlId, setPendingParticipantControlId] = useState('');

  const canManage = Boolean(firebaseUser && !firebaseUser.isAnonymous && currentUser &&
    ['super_admin', 'kepala_sekolah', 'operator', 'guru', 'wali_kelas'].includes(currentUser.role || ''));

  useEffect(() => {
    if (!canManage) { setLoading(false); return; }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const response = await listGoogleFormExams();
        if (!active) return;
        const rows=(response.exams||[]).map(row=>{
          const meta=row.metadata||{};
          return {id:row.id,title:row.title,examType:String(meta.examType||'ASAS'),subject:row.subject||NO_SUBJECT,
            className:String(meta.className||row.class_level),classLevel:row.class_level,formId:row.form_id,
            formUrl:String(meta.formUrl||'https://docs.google.com/forms/d/'+row.form_id+'/viewform'),
            enableSchedule:Boolean(meta.enableSchedule),startAt:row.start_at||'',endAt:row.end_at||'',
            enableCountdown:meta.enableCountdown!==false,duration:Number(meta.duration||60),enablePenalty:Boolean(meta.enablePenalty),
            penaltyMinutes:Number(meta.penaltyMinutes||3),status:row.status,createdAt:row.created_at,createdBy:String(meta.createdBy||''),
          } as FormExam;
        });
        setExams(rows);
      } catch(error) { console.error('Memuat ujian Google Form Supabase:',error); setNotice(error instanceof Error?error.message:'Daftar ujian belum dapat dimuat.'); }
      finally { if(active)setLoading(false); }
    };
    const onFocus=()=>void load();
    void load();window.addEventListener('focus',onFocus);
    const roster=students.filter(item=>item.status==='Aktif'&&item.name&&item.className).map(item=>({id:String(item.id),name:item.name,className:item.className,status:item.status}));
    setParticipantStudents(roster);
    return ()=>{active=false;window.removeEventListener('focus',onFocus);};
  }, [canManage,students]);

  useEffect(() => {
    if (!canManage || !exams.length) { setResults([]); return; }
    let active=true;
    Promise.all(exams.map(exam=>loadGoogleFormResults(exam.id))).then(responses=>{
      if(!active)return;
      const rows=responses.flatMap(response=>(response.results||[]).map(row=>({id:row.id,examId:row.exam_id||'',studentId:String(row.student_id),studentName:row.student_name,nisn:row.nisn,className:row.class_name,subject:row.subject,examTitle:row.exam_title,score:Number(row.score),total:Number(row.total),submittedAt:row.submitted_at,formId:row.form_id,responseId:row.response_id,metadata:row.metadata} as GoogleFormResult)));
      rows.sort((a,b)=>(b.submittedAt||'').localeCompare(a.submittedAt||''));
      setResults(rows);
    }).catch(error=>{if(active)setNotice(error instanceof Error?error.message:'Hasil ujian belum dapat dimuat.');});
    return ()=>{active=false;};
  }, [canManage,exams]);

  useEffect(() => {
    if (!canManage || !participantPanelId) { setParticipantControls([]); return; }
    let active=true;
    void loadGoogleFormParticipantControls(participantPanelId).then(response=>{
      if(active)setParticipantControls((response.participants||[]).map(row=>({id:row.exam_id+'_'+row.student_id,examId:row.exam_id,studentId:String(row.student_id),blocked:row.blocked,resetVersion:row.reset_version,ownerUid:row.owner_uid,startedAt:row.started_at,completedAt:row.completed_at} as ExamParticipantControl)));
    }).catch(error=>{if(active)setNotice(error instanceof Error?error.message:'Kontrol peserta belum dapat dimuat.');});
    return ()=>{active=false;};
  }, [canManage,participantPanelId]);


  useEffect(() => {
    if (!canManage) return;
    const stop = onSnapshot(collection(db, 'googleFormResults'), snapshot => {
      setResults(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as GoogleFormResult)).sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || '')));
    }, error => console.error('Gagal memuat hasil Ujian Form:', error));
    return stop;
  }, [canManage]);

  useEffect(() => {
    if (!canManage) return;
    const stop = onSnapshot(collection(db, 'students'), snapshot => {
      const rows = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ParticipantStudent))
        .filter(item => String(item.status || '').toLowerCase() === 'aktif')
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id'));
      setParticipantStudents(rows);
    }, error => console.error('Gagal memuat daftar peserta:', error));
    return stop;
  }, [canManage]);

  useEffect(() => {
    if (!canManage) return;
    const stop = onSnapshot(collection(db, 'googleFormExamParticipants'), snapshot => {
      setParticipantControls(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ExamParticipantControl)));
    }, error => console.error('Gagal memuat kontrol peserta ujian:', error));
    return stop;
  }, [canManage]);

  useEffect(() => {
    if (!examMenuId) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-exam-menu-root]')) setExamMenuId('');
    };
    document.addEventListener('pointerdown', closeIfOutside);
    return () => document.removeEventListener('pointerdown', closeIfOutside);
  }, [examMenuId]);

  const copyGoogleFormLink = async (exam: FormExam) => {
    try {
      await navigator.clipboard.writeText(exam.formUrl);
      setNotice('Link Google Form berhasil disalin.');
    } catch (error) {
      console.warn('Clipboard gagal:', error);
      setNotice('Tidak dapat menyalin otomatis. Buka ujian lalu salin link dari browser.');
    }
    setExamMenuId('');
  };

  const selectedParticipantExam = exams.find(exam => exam.id === participantPanelId);

  const participantControl = (examId: string, studentId: string) =>
    participantControls.find(item => item.examId === examId && item.studentId === studentId);

  const toggleParticipantRestriction = async (exam: FormExam, student: ParticipantStudent) => {
    const controlId=exam.id+'_'+student.id;
    if(pendingParticipantControlId)return;
    setPendingParticipantControlId(controlId);setNotice('');
    try{
      const control=participantControl(exam.id,student.id);
      await setGoogleFormParticipantControl(exam.id,student.id,control?.blocked?'unblock':'block');
      const refreshed=await loadGoogleFormParticipantControls(exam.id);
      setParticipantControls((refreshed.participants||[]).map(row=>({id:row.exam_id+'_'+row.student_id,examId:row.exam_id,studentId:String(row.student_id),blocked:row.blocked,resetVersion:row.reset_version,ownerUid:row.owner_uid,startedAt:row.started_at,completedAt:row.completed_at} as ExamParticipantControl)));
      setNotice(control?.blocked?'Akses peserta dibuka kembali.':'Peserta berhasil dibatasi dari ujian ini.');
    }catch(error){setNotice(error instanceof Error?error.message:'Kontrol peserta gagal disimpan.');}
    finally{setPendingParticipantControlId('');}
  };

  const restartParticipant = async (exam: FormExam, student: ParticipantStudent) => {
    const controlId=exam.id+'_'+student.id;
    if(pendingParticipantControlId)return;
    if(!window.confirm('Reset status pengerjaan '+(student.name||'siswa')+' untuk ujian ini? Hasil lama untuk peserta ini dihapus agar dapat memulai kembali.'))return;
    setPendingParticipantControlId(controlId);setNotice('');
    try{
      await setGoogleFormParticipantControl(exam.id,student.id,'reset');
      const refreshed=await loadGoogleFormParticipantControls(exam.id);
      setParticipantControls((refreshed.participants||[]).map(row=>({id:row.exam_id+'_'+row.student_id,examId:row.exam_id,studentId:String(row.student_id),blocked:row.blocked,resetVersion:row.reset_version,ownerUid:row.owner_uid,startedAt:row.started_at,completedAt:row.completed_at} as ExamParticipantControl)));
      setResults(current=>current.filter(row=>!(row.examId===exam.id&&row.studentId===student.id)));
      setNotice('Status pengerjaan siswa direset. Siswa dapat memulai kembali.');
    }catch(error){setNotice(error instanceof Error?error.message:'Status pengerjaan belum dapat direset.');}
    finally{setPendingParticipantControlId('');}
  };

  const validFormUrl = useMemo(() => getGoogleFormUrl(draft.formUrl), [draft.formUrl]);
  const [activeClassTab, setActiveClassTab] = useState<'VII' | 'VIII' | 'IX'>('VII');
  const classFilteredExams = exams.filter(exam => (getClassLevel(exam.className) || getClassLevel(exam.classLevel)) === activeClassTab);
  const examDateGroups = useMemo(() => {
    const groups = new Map<string, FormExam[]>();
    classFilteredExams.forEach(exam => {
      const dateKey = exam.startAt ? (() => {
        const date = new Date(exam.startAt);
        return Number.isNaN(date.getTime()) ? 'unscheduled' : [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
      })() : 'unscheduled';
      const group = groups.get(dateKey) || [];
      group.push(exam);
      groups.set(dateKey, group);
    });
    return [...groups.entries()].sort(([a], [b]) => a === 'unscheduled' ? 1 : b === 'unscheduled' ? -1 : a.localeCompare(b)).map(([dateKey, items]) => ({
      dateKey,
      label: dateKey === 'unscheduled' ? 'Jadwal belum ditentukan' : new Date(dateKey + 'T12:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      exams: items.sort((a, b) => (a.startAt || '').localeCompare(b.startAt || ''))
    }));
  }, [classFilteredExams]);

  const resetForm = () => {
    setDraft({ ...emptyForm });
    setEditingId('');
    setShowForm(false);
  };



  const saveExam = async (event: React.FormEvent) => {
    event.preventDefault();
    if(!canManage||!draft.examType||(draft.examType==='Lainnya'&&!draft.title.trim())||!draft.subject||!draft.className||!validFormUrl){
      setNotice('Lengkapi nama ujian, pilihan mata pelajaran atau Tanpa Mata Pelajaran, kelas, dan tautan Google Form yang valid.');return;
    }
    if(draft.enableSchedule&&draft.startAt&&draft.endAt&&new Date(draft.endAt)<=new Date(draft.startAt)){
      setNotice('Waktu selesai harus lebih akhir daripada waktu mulai.');return;
    }
    setSaving(true);setNotice('');
    const payload={
      id:editingId||undefined,
      title:draft.examType==='Lainnya'?draft.title.trim():draft.examType,
      examType:draft.examType,
      subject:draft.subject===NO_SUBJECT?'':draft.subject,
      className:getClassDisplayName(draft.className),
      classLevel:getClassLevel(draft.className),
      formId:getFormId(validFormUrl),
      formUrl:validFormUrl,
      status:draft.status,
      startAt:draft.enableSchedule&&draft.startAt?draft.startAt:null,
      endAt:draft.enableSchedule&&draft.endAt?draft.endAt:null,
      metadata:{
        className:getClassDisplayName(draft.className),
        examType:draft.examType,
        formUrl:validFormUrl,
        enableSchedule:draft.enableSchedule,
        enableCountdown:draft.enableCountdown,
        duration:Math.max(1,Math.min(300,Number(draft.duration)||60)),
        enablePenalty:draft.enablePenalty,
        penaltyMinutes:3,
        updatedBy:firebaseUser?.uid||'',
      },
    };
    try{
      const response=await saveGoogleFormExam(payload);
      const row=response.exam,meta=row.metadata||{};
      const saved:FormExam={id:row.id,title:row.title,examType:String(meta.examType||draft.examType),subject:row.subject||NO_SUBJECT,
        className:String(meta.className||row.class_level),classLevel:row.class_level,formId:row.form_id,
        formUrl:String(meta.formUrl||validFormUrl),enableSchedule:Boolean(meta.enableSchedule),startAt:row.start_at||'',endAt:row.end_at||'',
        enableCountdown:meta.enableCountdown!==false,duration:Number(meta.duration||60),enablePenalty:Boolean(meta.enablePenalty),penaltyMinutes:Number(meta.penaltyMinutes||3),
        status:row.status,createdAt:row.created_at,createdBy:String(meta.createdBy||'')};
      setExams(current=>editingId?current.map(item=>item.id===editingId?saved:item):[saved,...current]);
      setNotice(editingId?'Perubahan Ujian Form berhasil disimpan.':'Ujian Form berhasil dibuat.');
      resetForm();
    }catch(error){console.error('Gagal menyimpan Ujian Form Supabase:',error);setNotice(error instanceof Error?error.message:'Ujian belum tersimpan.');}
    finally{setSaving(false);}
  };

  const editExam = (exam: FormExam) => {
    setEditingId(exam.id);
    setShowForm(true);
    setDraft({
      title: exam.title,
      examType: ['Asesmen Sumatif Akhir Semester', 'Asesmen Sumatif Akhir Tahun', 'Asesmen Sumatif Akhir Jenjang', 'Asesmen Diagnostik', 'Asesmen Formatif'].includes(exam.examType || '') ? exam.examType! : 'Lainnya',
      subject: exam.subject || NO_SUBJECT,
      className: getClassDisplayName(exam.className) || exam.className,
      formUrl: exam.formUrl,
      enableSchedule: exam.enableSchedule ?? Boolean(exam.startAt || exam.endAt),
      startAt: exam.startAt || '',
      endAt: exam.endAt || '',
      enableCountdown: exam.enableCountdown ?? true,
      duration: exam.duration || 60,
      enablePenalty: exam.enablePenalty || false,
      status: exam.status,
    });
    setPreviewId('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteExam = async (exam: FormExam) => {
    const confirmed=window.confirm('Hapus ujian "'+exam.title+'" dari daftar Ujian Form? Hasil siswa yang sudah masuk tetap disimpan.');
    if(!confirmed||!canManage)return;
    setDeletingId(exam.id);setNotice('');
    try{
      await deleteGoogleFormExam(exam.id);
      setExams(current=>current.filter(item=>item.id!==exam.id));
      if(editingId===exam.id)resetForm();if(previewId===exam.id)setPreviewId('');
      setResults(current=>current.filter(item=>item.examId!==exam.id));
      setNotice('Ujian "'+exam.title+'" berhasil dihapus. Hasil siswa tetap tersimpan di Supabase.');
    }catch(error){console.error('Gagal menghapus ujian Google Form:',error);setNotice(error instanceof Error?error.message:'Ujian belum dapat dihapus.');}
    finally{setDeletingId('');}
  };

  const changeStatus = async (exam: FormExam, status: FormExam['status']) => {
    try{
      await saveGoogleFormExam({id:exam.id,formId:exam.formId,title:exam.title,classLevel:exam.classLevel,subject:exam.subject===NO_SUBJECT?'':exam.subject,status,startAt:exam.enableSchedule?exam.startAt||null:null,endAt:exam.enableSchedule?exam.endAt||null:null,metadata:{className:exam.className,examType:exam.examType,formUrl:exam.formUrl,enableSchedule:exam.enableSchedule,enableCountdown:exam.enableCountdown,duration:exam.duration,enablePenalty:exam.enablePenalty,penaltyMinutes:exam.penaltyMinutes,createdBy:exam.createdBy}});
      setExams(current=>current.map(item=>item.id===exam.id?{...item,status}:item));
      setNotice(status==='Arsip'?'Ujian dipindahkan ke arsip.':'Status ujian diperbarui.');
    }catch(error){console.error('Gagal mengubah status Ujian Form Supabase:',error);setNotice(error instanceof Error?error.message:'Status ujian belum dapat diperbarui.');}
  };

  if (!canManage) {
    return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm font-semibold text-amber-800">Akses modul Ujian Form hanya tersedia untuk akun guru dan pengelola SIMPATIK.</div>;
  }

  if (participantPanelId && selectedParticipantExam) {
    const examStudents = participantStudents.filter(student =>
      getClassLevel(student.className) === getClassLevel(selectedParticipantExam.className) &&
      (student.name || '').toLowerCase().includes(participantSearch.toLowerCase())
    );
    const blockedCount = participantStudents.filter(student =>
      getClassLevel(student.className) === getClassLevel(selectedParticipantExam.className) &&
      participantControl(selectedParticipantExam.id, student.id)?.blocked
    ).length;
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => setParticipantPanelId('')} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"><span aria-hidden="true">←</span> Kembali ke Daftar Ujian</button>
        <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 sm:p-5">
          <div className="flex items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><Users size={22}/></span><div className="min-w-0"><h2 className="text-lg font-extrabold text-slate-800">Kelola Peserta</h2><p className="mt-1 text-sm font-bold text-emerald-800">{selectedParticipantExam.subject || 'Tanpa Mata Pelajaran'}</p><p className="text-xs text-slate-500">{selectedParticipantExam.title} · Kelas {getClassLevel(selectedParticipantExam.className)}</p></div></div>
        </section>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Total peserta</p><p className="mt-1 text-2xl font-extrabold text-slate-800">{participantStudents.filter(student => getClassLevel(student.className) === getClassLevel(selectedParticipantExam.className)).length}</p></div>
          <div className="rounded-xl border border-rose-100 bg-rose-50 p-3"><p className="text-xs text-rose-600">Peserta dibatasi</p><p className="mt-1 text-2xl font-extrabold text-rose-700">{blockedCount}</p></div>
        </div>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label className="relative block"><span className="sr-only">Cari siswa</span><input value={participantSearch} onChange={e => setParticipantSearch(e.target.value)} placeholder="Cari nama siswa..." className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-emerald-500"/></label>
          <div className="mt-3 space-y-2">
            {examStudents.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">{participantSearch ? 'Siswa tidak ditemukan.' : 'Belum ada siswa aktif di kelas ini.'}</p> : examStudents.map(student => {
              const control = participantControl(selectedParticipantExam.id, student.id);
              return <div key={student.id} className="flex flex-col gap-3 rounded-xl border border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{student.name || 'Nama siswa'}</p><p className="text-xs text-slate-400">{student.className || 'Kelas'}{student.nisn ? ' · NISN '+student.nisn : ''}</p><span className={'mt-1 inline-flex rounded-full px-2 py-1 text-[10px] font-bold '+(control?.blocked ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700')}>{control?.blocked ? 'Dibatasi' : 'Diizinkan mengikuti ujian'}</span></div>
                <div className="flex shrink-0 gap-2"><button type="button" onClick={() => void toggleParticipantRestriction(selectedParticipantExam, student)} disabled={pendingParticipantControlId === selectedParticipantExam.id + '_' + student.id || Boolean(pendingParticipantControlId)} className={'inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-3 py-2 text-xs font-extrabold sm:flex-none disabled:cursor-wait disabled:opacity-60 '+(control?.blocked ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white')}><Ban size={13}/>{pendingParticipantControlId === selectedParticipantExam.id + '_' + student.id ? 'Menyimpan…' : control?.blocked ? 'Buka Akses' : 'Batasi'}</button><button type="button" onClick={() => void restartParticipant(selectedParticipantExam, student)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-extrabold text-slate-600 sm:flex-none"><RotateCcw size={13}/>Restart</button></div>
              </div>;
            })}
          </div>
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-[11px] leading-5 text-amber-700">Restart hanya mereset status pengerjaan SIMPATIK. Respons Google Form yang sudah terkirim tidak dihapus; pengiriman ulang bergantung pada setelan formulir.</p>
        </section>
        {notice && <p role="status" className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">{notice}</p>}
      </div>
    );
  }

  const previewExam = exams.find(exam => exam.id === previewId);
  const previewClassStudents = previewExam ? participantStudents.filter(student =>
    getClassLevel(student.className) === getClassLevel(previewExam.className)
  ) : [];
  const previewStudents = previewClassStudents.filter(student =>
    (student.name || '').toLowerCase().includes(previewSearch.toLowerCase()) ||
    (student.nisn || '').includes(previewSearch)
  );
  const previewBlockedCount = previewClassStudents.filter(student =>
    participantControl(previewExam!.id, student.id)?.blocked
  ).length;
  const previewCompletedCount = previewClassStudents.filter(student =>
    Boolean(participantControl(previewExam!.id, student.id)?.completedAt) || results.some(result => result.examId === previewExam!.id &&
      (student.nisn ? result.nisn === student.nisn : (result.studentName || '').trim().toLowerCase() === (student.name || '').trim().toLowerCase()))
  ).length;
  const previewPendingCount = previewClassStudents.length - previewCompletedCount;

  if (previewExam) {
    return (
      <section className="fixed inset-0 z-[250] flex min-h-0 flex-col bg-white">
        <div className="flex shrink-0 flex-col border-b border-slate-200 bg-white shadow-sm">
          <div className="flex items-center px-3 py-1.5">
            <button type="button" onClick={() => { setPreviewId(''); setPreviewTab('preview'); setPreviewSearch(''); }} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100"><span aria-hidden="true">←</span> Kembali</button>
            <div className="ml-2 min-w-0 flex-1 truncate text-xs font-semibold text-slate-500">{previewExam.subject || 'Tanpa Mata Pelajaran'} · Kelas {getClassLevel(previewExam.className)}</div>
          </div>
          <div role="tablist" aria-label="Menu halaman ujian" className="flex gap-1 px-3 pb-2">
            <button type="button" role="tab" aria-selected={previewTab === 'preview'} onClick={() => setPreviewTab('preview')} className={'flex-1 rounded-lg px-3 py-2 text-sm font-extrabold transition-colors ' + (previewTab === 'preview' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>Pratinjau Soal</button>
            <button type="button" role="tab" aria-selected={previewTab === 'participants'} onClick={() => setPreviewTab('participants')} className={'flex-1 rounded-lg px-3 py-2 text-sm font-extrabold transition-colors ' + (previewTab === 'participants' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>Peserta Ujian</button>
          </div>
        </div>
        {previewTab === 'preview' ? <iframe title={'Pratinjau Form ' + previewExam.title} src={getEmbedUrl(previewExam.formUrl)} className="min-h-0 flex-1 w-full bg-white" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="camera; microphone; geolocation"/> : <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-4">
          <div className="mb-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Jumlah peserta</p><p className="mt-1 text-xl font-extrabold text-slate-800">{previewClassStudents.length}</p></div>
            <div className="rounded-xl border border-rose-100 bg-rose-50 p-3"><p className="text-xs text-rose-600">Diblokir</p><p className="mt-1 text-xl font-extrabold text-rose-700">{previewBlockedCount}</p></div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Selesai</p><p className="mt-1 text-xl font-extrabold text-emerald-700">{previewCompletedCount}</p></div>
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-3"><p className="text-xs text-amber-700">Belum selesai</p><p className="mt-1 text-xl font-extrabold text-amber-700">{previewPendingCount}</p></div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <label className="block"><span className="sr-only">Cari peserta</span><input value={previewSearch} onChange={e => setPreviewSearch(e.target.value)} placeholder="Cari nama atau NISN peserta..." className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"/></label>
            <div className="mt-3 space-y-2">
              {previewStudents.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">{previewSearch ? 'Peserta tidak ditemukan.' : 'Belum ada peserta aktif di kelas ini.'}</p> : previewStudents.map(student => {
                const control = participantControl(previewExam.id, student.id);
                const isFormSubmitted = results.some(result => result.examId === previewExam.id && (student.nisn ? result.nisn === student.nisn : (result.studentName || '').trim().toLowerCase() === (student.name || '').trim().toLowerCase()));
                const isStudentConfirmed = Boolean(control?.completedAt);
                const isCompleted = isFormSubmitted || isStudentConfirmed;
                const completionLabel = isFormSubmitted ? 'Form terkirim' : isStudentConfirmed ? 'Konfirmasi siswa' : 'Belum selesai';
                const isBlocked = Boolean(control?.blocked);
                const controlId = previewExam.id + '_' + student.id;
                return <article key={student.id} className="flex items-center gap-2 border-b border-slate-100 px-2 py-2.5 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-800">{student.name || 'Nama siswa'}</p>
                    <p className="truncate text-[10px] text-slate-400">{student.className || 'Kelas'}{student.nisn ? ' · NISN ' + student.nisn : ''}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className={'rounded-full px-1.5 py-0.5 text-[9px] font-bold ' + (isBlocked ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700')}>{isBlocked ? 'Diblokir' : 'Diizinkan'}</span>
                      <span className={'rounded-full px-1.5 py-0.5 text-[9px] font-bold ' + (isCompleted ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700')}>{completionLabel}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" onClick={() => void toggleParticipantRestriction(previewExam, student)} disabled={Boolean(pendingParticipantControlId)} className={'rounded-md px-2 py-1.5 text-[10px] font-extrabold text-white disabled:cursor-wait disabled:opacity-50 ' + (isBlocked ? 'bg-emerald-600' : 'bg-rose-600')}>{pendingParticipantControlId === controlId ? '…' : isBlocked ? 'Izinkan' : 'Blokir'}</button>
                    <button type="button" onClick={() => void restartParticipant(previewExam, student)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-extrabold text-slate-600"><RotateCcw size={11}/>Restart</button>
                  </div>
                </article>;
              })}
            </div>
          </div>
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">Restart mereset kontrol pengerjaan di SIMPATIK, bukan menghapus jawaban yang sudah terkirim ke Google Form. Pengiriman ulang tetap mengikuti pengaturan Google Form.</p>
          {notice && <p role="status" className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">{notice}</p>}
        </div>}
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <button type="button" onClick={() => { resetForm(); setShowForm(true); }} className="w-full rounded-2xl border border-[#D5EADB] bg-gradient-to-br from-[#F2FBF5] to-white p-4 text-left transition hover:border-emerald-300 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DDF5E6] text-[#087F49]"><FilePlus2 size={23}/></span>
          <div className="min-w-0 flex-1"><h2 className="text-base font-extrabold text-slate-800">Buat Ujian dari Google Form</h2><p className="mt-1 text-xs leading-5 text-slate-500">Daftarkan Google Form, tentukan kelas dan jadwal, lalu kelola status ujian dari SIMPATIK.</p></div>
          
        </div>
      </button>

      {showForm &&       <form onSubmit={saveExam} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-3"><h3 className="font-extrabold text-slate-800">{editingId ? 'Ubah Data Ujian Form' : 'Data Ujian Baru'}</h3>{editingId && <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-xs font-bold text-slate-500"><X size={15}/> Batal</button>}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-bold text-slate-600">Nama ujian<select required value={draft.examType} onChange={e => setDraft(v => ({ ...v, examType: e.target.value, title: e.target.value === 'Lainnya' ? v.title : '' }))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium"><option value="">Pilih nama ujian</option><option>Asesmen Sumatif Akhir Semester</option><option>Asesmen Sumatif Akhir Tahun</option><option>Asesmen Sumatif Akhir Jenjang</option><option>Asesmen Diagnostik</option><option>Asesmen Formatif</option><option>Lainnya</option></select></label>
          <label className="space-y-1 text-xs font-bold text-slate-600">Mata pelajaran<select required value={draft.subject} onChange={e => setDraft(v => ({ ...v, subject: e.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium"><option value="">Pilih mata pelajaran</option>{subjects.map(subject => <option key={subject} value={subject}>{subject}</option>)}<option value={NO_SUBJECT}>Tanpa Mata Pelajaran</option></select></label>
          <label className="space-y-1 text-xs font-bold text-slate-600">Kelas<select required value={draft.className} onChange={e => setDraft(v => ({ ...v, className: e.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium"><option value="">Pilih kelas</option>{SCHOOL_CLASSES.map(cls => <option key={cls} value={cls}>Kelas {getClassLevel(cls)}</option>)}</select></label>
          {draft.examType === 'Lainnya' && <label htmlFor="custom-form-exam-name" className="space-y-1 text-xs font-bold text-slate-600 sm:col-span-2"><span className="block">Tulis nama ujian</span><input id="custom-form-exam-name" name="customExamName" type="text" autoFocus autoComplete="off" required value={draft.title} onChange={e => setDraft(v => ({ ...v, title: e.target.value }))} placeholder="Contoh: Ujian Praktik Bahasa Arab" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500"/></label>}
          <label className="space-y-1 text-xs font-bold text-slate-600 sm:col-span-2">Link Google Form<div className="relative"><Link2 size={17} className="absolute left-3 top-3 text-slate-400"/><input required type="url" value={draft.formUrl} onChange={e => setDraft(v => ({ ...v, formUrl: e.target.value }))} placeholder="https://docs.google.com/forms/d/e/.../viewform" className="w-full rounded-xl border border-slate-200 py-3 pl-9 pr-3 text-sm font-medium outline-none focus:border-emerald-500"/></div>{draft.formUrl && <span className={validFormUrl ? 'text-emerald-700' : 'text-rose-600'}>{validFormUrl ? 'Tautan Google Form dikenali.' : 'Masukkan tautan Google Form yang benar.'}<span className="mt-1 block font-medium text-slate-500">Tambahkan pertanyaan wajib NISN dan KODE PESERTA, lalu gunakan tautan praisi hasil fungsi generateSimpNisnPrefillUrl di Apps Script.</span></span>}</label>
          <div className="sm:col-span-2">
            <button type="button" onClick={() => setAdvancedSettingsOpen(v => !v)} aria-expanded={advancedSettingsOpen} aria-controls="google-form-advanced-settings" className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-left hover:bg-slate-100">
              <span className="text-sm font-extrabold text-slate-800">Pengaturan Lanjutan</span>
              <ChevronDown size={18} className={`text-slate-500 transition-transform ${advancedSettingsOpen ? 'rotate-180' : ''}`}/>
            </button>
            {advancedSettingsOpen && <div id="google-form-advanced-settings" className="mt-3 space-y-3">
              <div className="rounded-xl border border-slate-200 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-3"><span><span className="block text-xs font-extrabold text-slate-700">Aktifkan jadwal ujian</span><span className="mt-1 block text-[11px] font-medium text-slate-500">Batasi waktu ujian berdasarkan tanggal dan jam.</span></span><input type="checkbox" checked={draft.enableSchedule} onChange={e => setDraft(v => ({ ...v, enableSchedule: e.target.checked }))} className="h-5 w-5 accent-emerald-600"/></label>
                {draft.enableSchedule && <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-bold text-slate-600">Waktu mulai<input type="datetime-local" value={draft.startAt} onChange={e => setDraft(v => ({ ...v, startAt: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium"/></label><label className="space-y-1 text-xs font-bold text-slate-600">Waktu selesai<input type="datetime-local" value={draft.endAt} onChange={e => setDraft(v => ({ ...v, endAt: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium"/></label></div>}
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-3"><span><span className="block text-xs font-extrabold text-slate-700">Aktifkan hitung mundur</span><span className="mt-1 block text-[11px] font-medium text-slate-500">Waktu mulai dihitung saat siswa menekan tombol Mulai Ujian.</span></span><input type="checkbox" checked={draft.enableCountdown} onChange={e => setDraft(v => ({ ...v, enableCountdown: e.target.checked }))} className="h-5 w-5 accent-emerald-600"/></label>
                {draft.enableCountdown && <label className="mt-3 block space-y-1 text-xs font-bold text-slate-600">Durasi (menit)<input type="number" min="1" max="300" value={draft.duration} onChange={e => setDraft(v => ({ ...v, duration: Number(e.target.value) }))} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium"/></label>}
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-3"><span><span className="block text-xs font-extrabold text-slate-700">Aktifkan sanksi keluar ruang ujian</span><span className="mt-1 block text-[11px] font-medium text-slate-500">Pindah aplikasi, membuka tab lain, atau meminimalkan SIMPATIK dikenai jeda 3 menit setiap kejadian.</span></span><input type="checkbox" checked={draft.enablePenalty} onChange={e => setDraft(v => ({ ...v, enablePenalty: e.target.checked }))} className="h-5 w-5 accent-emerald-600"/></label>
                {draft.enablePenalty && <p className="mt-2 text-[11px] font-semibold text-amber-700">Setiap kali siswa keluar saat ujian berlangsung, akses formulir dikunci 3 menit. Keluar berulang menambah waktu sanksi secara akumulatif.</p>}
              </div>
            </div>}
          </div>
          <label className="space-y-1 text-xs font-bold text-slate-600">Status<select value={draft.status} onChange={e => setDraft(v => ({ ...v, status: e.target.value as FormExam['status'] }))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium"><option value="Draft">Draft</option><option value="Aktif">Aktif</option></select></label>
        </div>
        <button disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-extrabold text-white hover:bg-[#06683C] disabled:opacity-60"><Save size={17}/>{saving ? 'Menyimpan…' : editingId ? 'Simpan Perubahan' : 'Buat Ujian Form'}</button>
      </form>}

      {notice && <p role="status" className="rounded-xl border border-[#CDEBD8] bg-[#F1FAF4] px-4 py-3 text-xs font-semibold text-[#087640]">{notice}</p>}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2"><h3 className="font-extrabold text-slate-800">Data Ujian</h3><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{classFilteredExams.length} ujian</span></div>
        <div role="tablist" aria-label="Filter kelas ujian" className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {(['VII', 'VIII', 'IX'] as const).map(level => <button key={level} type="button" role="tab" aria-selected={activeClassTab === level} onClick={() => setActiveClassTab(level)} className={'flex-1 rounded-lg px-3 py-2.5 text-sm font-extrabold transition-colors ' + (activeClassTab === level ? 'bg-white text-[#087F49] shadow-sm' : 'text-slate-500 hover:text-slate-700')}>Kelas {level}</button>)}
        </div>
        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">Memuat data ujian…</div> : exams.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-7 text-center"><FilePlus2 className="mx-auto text-slate-300" size={30}/><p className="mt-2 text-sm font-bold text-slate-600">Belum ada Ujian Form</p><p className="mt-1 text-xs text-slate-400">Buat ujian pertama melalui formulir di atas.</p></div> : classFilteredExams.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center"><p className="text-sm font-bold text-slate-600">Belum ada ujian untuk Kelas {activeClassTab}</p><p className="mt-1 text-xs text-slate-400">Ujian yang dibuat untuk kelas ini akan tampil di sini.</p></div> : examDateGroups.map(group => <div key={group.dateKey} className="space-y-2"><h4 className="border-b border-[#BFE8CF] pb-1.5 pt-2 text-sm font-extrabold capitalize text-[#087F49]">{group.label}</h4>{group.exams.map(exam => (
          <article key={exam.id} role="button" tabIndex={0} onClick={() => setPreviewId(exam.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setPreviewId(exam.id); } }} className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/30 focus:outline-none focus:ring-2 focus:ring-emerald-500">
            <div className="flex items-stretch gap-2">
              {exam.startAt && <span className="flex shrink-0 items-center justify-center self-stretch rounded-md bg-emerald-50 px-2 text-xs font-extrabold tabular-nums text-emerald-700">{new Date(exam.startAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="min-w-0 flex-1 truncate text-sm font-extrabold leading-tight text-slate-800">{exam.subject || 'Tanpa Mata Pelajaran'}</h4>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className={'rounded-full px-2 py-0.5 text-[10px] font-bold ' + (exam.status === 'Aktif' ? 'bg-emerald-50 text-emerald-700' : exam.status === 'Arsip' ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-700')}>{exam.status}</span>
                    <div className="relative" data-exam-menu-root><button type="button" aria-label="Menu ujian" aria-haspopup="menu" aria-expanded={examMenuId === exam.id} onClick={event => { event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); setExamMenuOpensUp(window.innerHeight - rect.bottom < 270); setExamMenuId(examMenuId === exam.id ? '' : exam.id); }} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"><MoreVertical size={17}/></button>{examMenuId === exam.id && <div role="menu" className={"absolute right-0 z-30 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl " + (examMenuOpensUp ? "bottom-full mb-1" : "top-full mt-1")}><button role="menuitem" type="button" onClick={event => { event.stopPropagation(); setPreviewId(exam.id); setExamMenuId(''); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"><ExternalLink size={14}/>{previewId === exam.id ? 'Tutup Pratinjau' : 'Pratinjau Form'}</button><button role="menuitem" type="button" onClick={() => { setParticipantPanelId(exam.id); setParticipantSearch(''); setExamMenuId(''); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"><Users size={14}/>Kelola Peserta</button><button role="menuitem" type="button" onClick={event => { event.stopPropagation(); setExamMenuId(''); editExam(exam); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"><Pencil size={14}/>Ubah Data Ujian</button><button role="menuitem" type="button" onClick={event => { event.stopPropagation(); void copyGoogleFormLink(exam); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"><Copy size={14}/>Salin Link Google Form</button>{exam.status !== 'Arsip' && <button role="menuitem" type="button" onClick={() => { void changeStatus(exam, 'Arsip'); setExamMenuId(''); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"><Archive size={14}/>Arsipkan</button>}<button role="menuitem" type="button" disabled={deletingId === exam.id} onClick={() => { void deleteExam(exam); setExamMenuId(''); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 size={14}/>{deletingId === exam.id ? 'Menghapus…' : 'Hapus'}</button></div>}</div>
                  </div>
                </div>
                <ExamTitleMarquee title={exam.title} />
                <p className="text-[10px] leading-tight text-slate-400">{exam.duration} menit{exam.endAt ? ' · sampai ' + new Date(exam.endAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''}</p>
              </div>
            </div>
          </article>
        ))}</div>)}
      </section>
      
    </div>
  );
};
