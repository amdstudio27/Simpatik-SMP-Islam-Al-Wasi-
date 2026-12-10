import React from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Users, GraduationCap, School, BookOpen, UserRoundCheck, CalendarDays, ChevronRight, ArrowLeft, Search, CheckCircle2, Save, ClipboardCheck } from 'lucide-react';

type Teacher = { id: string; nama_lengkap: string; nip: string | null; email: string | null; jabatan: string | null; peran: string; status: string; kelas_wali_id?: number | null };
type Student = { id: number; nama: string; nis: string | null; nisn: string | null; kelas_id: number | null; status: string; is_tahfiz: boolean; kelas?: { nama: string } | null };
type Assignment = { siswa_id: number; guru_id: string };
type Setoran = { siswa_id: number; bacaan_sholat: boolean; bacaan_wudhu: boolean; bacaan_tayammum: boolean; bacaan_mandi_wajib: boolean };
type Section = 'home' | 'guru' | 'siswa' | 'kelas' | 'mapel' | 'guruWali' | 'tahun';
const items: { key: Exclude<Section,'home'>; title: string; desc: string; icon: React.ElementType }[] = [
  { key:'guru', title:'Data Guru', desc:'Seluruh tenaga pendidik sekolah', icon:Users },
  { key:'siswa', title:'Data Siswa', desc:'Daftar siswa dengan filter kelas', icon:GraduationCap },
  { key:'kelas', title:'Data Kelas', desc:'Wali kelas dan seluruh siswa di kelas', icon:School },
  { key:'mapel', title:'Data Mapel', desc:'Mata pelajaran dan guru pengampu', icon:BookOpen },
  { key:'guruWali', title:'Guru Wali', desc:'Penugasan siswa dan setoran bacaan', icon:UserRoundCheck },
  { key:'tahun', title:'Tahun Ajaran & Semester', desc:'Pengelolaan periode akademik', icon:CalendarDays },
];
const card = 'rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm';
const field = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500';

export const DataHubPage: React.FC<{ mode?: 'data' | 'guruWali' }> = ({ mode = 'data' }) => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'super_admin';
  const [section,setSection] = React.useState<Section>(mode === 'guruWali' ? 'guruWali' : 'home');
  const [teachers,setTeachers] = React.useState<Teacher[]>([]);
  const [students,setStudents] = React.useState<Student[]>([]);
  const [assignments,setAssignments] = React.useState<Assignment[]>([]);
  const [setorans,setSetorans] = React.useState<Setoran[]>([]);
  const [selectedTeacher,setSelectedTeacher] = React.useState<Teacher|null>(null);
  const [selectedStudent,setSelectedStudent] = React.useState<Student|null>(null);
  const [classes,setClasses] = React.useState<any[]>([]);
  const [rombels,setRombels] = React.useState<any[]>([]);
  const [subjects,setSubjects] = React.useState<any[]>([]);
  const [schedules,setSchedules] = React.useState<any[]>([]);
  const [years,setYears] = React.useState<any[]>([]);
  const [semesterHistory,setSemesterHistory] = React.useState<any[]>([]);
  const [schoolSetting,setSchoolSetting] = React.useState<any>(null);
  const [semesterChoice,setSemesterChoice] = React.useState('Ganjil');
  const [classFilter,setClassFilter] = React.useState('all');
  const [search,setSearch] = React.useState('');
  const [loading,setLoading] = React.useState(true);
  const [saving,setSaving] = React.useState(false);
  const [error,setError] = React.useState('');
  const [notice,setNotice] = React.useState('');
  const [checkedIds,setCheckedIds] = React.useState<number[]>([]);
  const [studentCategory,setStudentCategory] = React.useState<'all'|'active'|'tahfiz'>('all');

  const load = React.useCallback(async () => {
    if (!currentUser) return;
    setLoading(true); setError('');
    const [teacherRes,studentRes,assignmentRes,setoranRes,classRes,rombelRes,subjectRes,scheduleRes,yearRes,settingRes,historyRes] = await Promise.all([
      supabase.from('tenaga_pendidik').select('id,nama_lengkap,nip,email,jabatan,peran,status,kelas_wali_id').order('nama_lengkap'),
      supabase.from('siswa').select('id,nama,nis,nisn,kelas_id,status,is_tahfiz,kelas:kelas(nama)').order('nama'),
      supabase.from('guru_wali_siswa').select('siswa_id,guru_id'),
      supabase.from('setoran_guru_wali').select('siswa_id,bacaan_sholat,bacaan_wudhu,bacaan_tayammum,bacaan_mandi_wajib'),
      supabase.from('kelas').select('id,nama,tingkat').order('tingkat'),
      supabase.from('rombel').select('id,nama,kelas_id,wali_kelas_id,tahun_ajaran_id,status').eq('status','aktif').order('nama'),
      supabase.from('mapel').select('id,nama').order('nama'),
      supabase.from('jadwal_pelajaran').select('mapel_id,guru_id,guru:tenaga_pendidik(nama_lengkap)'),
      supabase.from('tahun_ajaran').select('id,nama,mulai,selesai,aktif').order('mulai',{ascending:false}),
      supabase.from('pengaturan_sekolah').select('id,tahun_ajaran_aktif_id,semester_aktif').limit(1).maybeSingle(),
      supabase.from('riwayat_semester').select('id,tahun_ajaran_id,semester,mulai,selesai').order('mulai',{ascending:false}),
    ]);
    const firstError = teacherRes.error || studentRes.error || assignmentRes.error || setoranRes.error || classRes.error || rombelRes.error || subjectRes.error || scheduleRes.error || yearRes.error || settingRes.error || historyRes.error;
    if (firstError) setError(firstError.message);
    else {
      setTeachers((teacherRes.data || []) as Teacher[]);
      setStudents((studentRes.data || []) as unknown as Student[]);
      setAssignments((assignmentRes.data || []) as Assignment[]);
      setSetorans((setoranRes.data || []) as Setoran[]);
      setClasses(classRes.data || []); setRombels(rombelRes.data || []); setSubjects(subjectRes.data || []);
      setSchedules(scheduleRes.data || []); setYears(yearRes.data || []);
      setSchoolSetting(settingRes.data || null);
      setSemesterHistory(historyRes.data || []);
      setSemesterChoice(settingRes.data?.semester_aktif || 'Ganjil');
    }
    setLoading(false);
  },[currentUser]);

  React.useEffect(()=>{void load();},[load]);
  React.useEffect(()=>{if(!isAdmin && section!=='guruWali')setSection('guruWali');},[isAdmin,section]);

  const ownTeacher = teachers.find(t=>t.id===currentUser?.uid) || null;
  const activeTeacher = isAdmin ? selectedTeacher : ownTeacher;
  const myAssignments = assignments.filter(a=>a.guru_id===activeTeacher?.id);
  const myStudents = myAssignments.map(a=>students.find(s=>s.id===a.siswa_id)).filter(Boolean) as Student[];
  const categoryStudents = students.filter(s=>studentCategory==='tahfiz'?s.is_tahfiz:studentCategory==='active'?!s.is_tahfiz:true);
  const filteredStudents = categoryStudents.filter(s=>(classFilter==='all'||String(s.kelas_id)===classFilter) && (s.nama.toLowerCase().includes(search.toLowerCase()) || (s.nis||'').includes(search) || (s.nisn||'').includes(search)));
  const assignedIds = new Set(assignments.map(a=>a.siswa_id));
  const availableStudents = students.filter(s=>!assignedIds.has(s.id) || myAssignments.some(a=>a.siswa_id===s.id));
  const back = () => { if(selectedStudent){setSelectedStudent(null);return;} if(selectedTeacher){setSelectedTeacher(null);return;} if(section==='siswa'&&studentCategory!=='all'){setStudentCategory('all');setSearch('');return;} setSection('home'); setSearch(''); setNotice(''); };
  const openTeacher = (teacher:Teacher) => {setSelectedTeacher(teacher);setCheckedIds(assignments.filter(a=>a.guru_id===teacher.id).map(a=>a.siswa_id));setSearch('');};
  const saveAssignments = async () => {
    if(!selectedTeacher)return;
    setSaving(true);setError('');setNotice('');
    const oldIds=assignments.filter(a=>a.guru_id===selectedTeacher.id).map(a=>a.siswa_id);
    const addIds=checkedIds.filter(id=>!oldIds.includes(id));
    const removeIds=oldIds.filter(id=>!checkedIds.includes(id));
    if(addIds.length){const {error:e}=await supabase.from('guru_wali_siswa').upsert(addIds.map(siswa_id=>({siswa_id,guru_id:selectedTeacher.id,ditetapkan_oleh:currentUser?.uid})),{onConflict:'siswa_id'});if(e){setError(e.message);setSaving(false);return;}}
    if(removeIds.length){const {error:e}=await supabase.from('guru_wali_siswa').delete().eq('guru_id',selectedTeacher.id).in('siswa_id',removeIds);if(e){setError(e.message);setSaving(false);return;}}
    setNotice('Penugasan Guru Wali berhasil disimpan.');await load();setSaving(false);
  };
  const updateChecklist = async (studentId:number,key:keyof Omit<Setoran,'siswa_id'>,value:boolean) => {
    setSaving(true);setError('');
    const {error:e}=await supabase.from('setoran_guru_wali').update({[key]:value,updated_by:currentUser?.uid,updated_at:new Date().toISOString()}).eq('siswa_id',studentId);
    if(e)setError(e.message);else await load();
    setSaving(false);
  };
  const updateSemester = async (semester:string|null) => {
    if(!schoolSetting?.id)return;
    setSaving(true);setError('');setNotice('');
    const {error:e}=await supabase.from('pengaturan_sekolah').update({semester_aktif:semester,updated_at:new Date().toISOString()}).eq('id',schoolSetting.id);
    if(e)setError(e.message);else{setNotice(semester?'Semester '+semester+' berhasil dimulai.':'Semester aktif telah diakhiri.');await load();}
    setSaving(false);
  };

  const header = (title:string,desc:string) => <div className="mb-4 flex items-start gap-3"><button onClick={back} className="mt-0.5 rounded-xl border border-slate-200 p-2 text-slate-600"><ArrowLeft size={18}/></button><div><h2 className="text-lg font-extrabold text-slate-900">{title}</h2><p className="mt-1 text-xs text-slate-500">{desc}</p></div></div>;
  const statusBox = error ? <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p> : notice ? <p role="status" className="mb-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p> : null;
  if(loading)return <div className="py-16 text-center text-sm text-slate-500">Memuat Data SIMPATIK…</div>;

  if(section==='home')return <section className="mx-auto max-w-4xl space-y-3"><div className="mb-5"><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">SIMPATIK · PUSAT DATA</p><h2 className="mt-1 text-2xl font-black text-slate-900">Data</h2><p className="mt-1 text-sm text-slate-500">Data induk sekolah dan pendampingan peserta didik.</p></div>{items.filter(x=>isAdmin||x.key==='guruWali').map(({key,title,desc,icon:Icon})=><button key={key} onClick={()=>{setSection(key);setSelectedTeacher(null);setSelectedStudent(null);setSearch('');}} className="flex w-full items-center gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm hover:bg-[#F7FCF9]"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><Icon size={22}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">{title}</span><span className="mt-1 block text-xs text-slate-500">{desc}</span></span><ChevronRight size={18} className="text-emerald-700"/></button>)}</section>;

  if(section==='guru')return <section>{header('Data Guru','Seluruh tenaga pendidik yang terdaftar di SIMPATIK.')}{statusBox}<div className={card}><p className="mb-3 text-xs text-slate-500">{teachers.length} guru terdaftar</p>{teachers.map(t=><div key={t.id} className="border-b border-slate-100 py-3 last:border-0"><p className="text-sm font-bold text-slate-800">{t.nama_lengkap}</p><p className="mt-1 text-xs text-slate-500">{t.jabatan||t.peran} · {t.email||'Email belum tersedia'} · {t.status}</p></div>)}</div></section>;

  if(section==='siswa')return <section>
    <div className="mb-4 flex items-center gap-3 rounded-2xl bg-[#087F49] px-4 py-3 text-white shadow-sm">
      <button type="button" onClick={back} aria-label="Kembali satu halaman" className="rounded-xl bg-white/15 p-2 text-white hover:bg-white/25"><ArrowLeft size={19}/></button>
      <h2 className="text-lg font-extrabold">Data Siswa</h2>
    </div>
    {statusBox}
    <div className="mb-3 grid grid-cols-3 gap-2">
      <button type="button" onClick={()=>setStudentCategory('all')} aria-pressed={studentCategory==='all'} className={`min-w-0 rounded-2xl border p-3 text-left shadow-sm transition ${studentCategory==='all'?'border-emerald-500 ring-2 ring-emerald-100':'border-[#D5EADB]'} bg-gradient-to-br from-[#E3F7EC] to-white`}>
        <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#087F49] shadow-sm"><GraduationCap size={18}/></span>
        <span className="block text-[10px] font-semibold leading-tight text-emerald-800 sm:text-xs">Jumlah Siswa</span>
        <span className="mt-1 block text-xl font-black leading-none text-slate-900 sm:text-2xl">{students.length}</span>
      </button>
      <button type="button" onClick={()=>setStudentCategory('active')} aria-pressed={studentCategory==='active'} className={`min-w-0 rounded-2xl border p-3 text-left shadow-sm transition ${studentCategory==='active'?'border-sky-500 ring-2 ring-sky-100':'border-sky-100'} bg-gradient-to-br from-sky-50 to-white`}>
        <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sky-700 shadow-sm"><UserRoundCheck size={18}/></span>
        <span className="block text-[10px] font-semibold leading-tight text-sky-800 sm:text-xs">Aktif</span>
        <span className="mt-1 block text-xl font-black leading-none text-slate-900 sm:text-2xl">{students.length-students.filter(s=>s.is_tahfiz).length}</span>
      </button>
      <button type="button" onClick={()=>setStudentCategory('tahfiz')} aria-pressed={studentCategory==='tahfiz'} className={`min-w-0 rounded-2xl border p-3 text-left shadow-sm transition ${studentCategory==='tahfiz'?'border-violet-500 ring-2 ring-violet-100':'border-violet-100'} bg-gradient-to-br from-violet-50 to-white`}>
        <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white text-violet-700 shadow-sm"><BookOpen size={18}/></span>
        <span className="block text-[10px] font-semibold leading-tight text-violet-800 sm:text-xs">Tahfiz</span>
        <span className="mt-1 block text-xl font-black leading-none text-slate-900 sm:text-2xl">{students.filter(s=>s.is_tahfiz).length}</span>
      </button>
    </div>
    <div className={card}>
      <h3 className="mb-3 text-sm font-extrabold text-slate-800">{studentCategory==='tahfiz'?'Daftar Siswa Tahfiz':studentCategory==='active'?'Daftar Siswa Aktif':'Daftar Seluruh Siswa'}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input className={field+' pl-9'} placeholder="Cari nama, NIS, atau NISN" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <select className={field} value={classFilter} onChange={e=>setClassFilter(e.target.value)}><option value="all">Semua Kelas</option>{classes.map(c=><option key={c.id} value={c.id}>{c.nama}</option>)}</select>
      </div>
      <p className="my-3 text-xs text-slate-500">{filteredStudents.length} siswa ditampilkan</p>
      <div className="divide-y divide-slate-100">{filteredStudents.map(s=><div key={s.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold text-slate-800">{s.nama}</p><p className="mt-1 text-xs text-slate-500">NIS {s.nis||'—'} · NISN {s.nisn||'—'}</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">{s.kelas?.nama||'Belum ada kelas'}</span></div>)}</div>
      {!filteredStudents.length&&<p className="py-6 text-center text-xs text-slate-500">Tidak ada siswa pada kategori ini.</p>}
    </div>
  </section>;

  if(section==='kelas')return <section>{header('Data Kelas','Wali kelas dan seluruh siswa. Pembagian rombel A/B akan ditampilkan setelah siswa ditempatkan ke rombel.')}{statusBox}<div className="space-y-3">{classes.map(c=>{const roster=students.filter(s=>s.kelas_id===c.id);const groups=rombels.filter(r=>r.kelas_id===c.id);return <div key={c.id} className={card}><h3 className="font-extrabold text-slate-800">{c.nama}</h3><div className="mt-2 space-y-1">{groups.map(r=>{const wali=teachers.find(t=>t.id===r.wali_kelas_id);return <p key={r.id} className="text-xs text-slate-500">{r.nama} · Wali Kelas: <span className="font-semibold text-slate-700">{wali?.nama_lengkap||'Belum ditetapkan'}</span></p>})}</div><p className="mt-3 text-xs font-semibold text-slate-600">{roster.length} siswa pada tingkat ini</p><div className="mt-2 divide-y divide-slate-100">{roster.map(s=><p key={s.id} className="py-2 text-sm text-slate-700">{s.nama}</p>)}</div></div>})}</div></section>;

  if(section==='mapel')return <section>{header('Data Mapel','Mata pelajaran dan guru pengampu berdasarkan jadwal yang tersedia.')}{statusBox}<div className={card}>{subjects.map(m=>{const assigned=schedules.filter(s=>s.mapel_id===m.id).map(s=>s.guru?.nama_lengkap).filter(Boolean);return <div key={m.id} className="border-b border-slate-100 py-3 last:border-0"><p className="text-sm font-bold text-slate-800">{m.nama}</p><p className="mt-1 text-xs text-slate-500">Pengampu: {assigned.length?[...new Set(assigned)].join(', '):'Belum ditentukan'}</p></div>})}</div></section>;

  if(section==='tahun')return <section>{header('Tahun Ajaran & Semester','Riwayat periode akademik sekolah.')}{statusBox}<div className={card}><p className="text-xs font-semibold text-slate-500">Tahun Ajaran Aktif</p><p className="mt-1 text-xl font-black text-slate-900">{years.find(y=>y.id===schoolSetting?.tahun_ajaran_aktif_id)?.nama||years.find(y=>y.aktif)?.nama||'Belum ditentukan'}</p><p className="mt-3 text-xs text-slate-500">Semester saat ini</p><p className="text-lg font-extrabold text-emerald-700">{schoolSetting?.semester_aktif||'Tidak ada semester aktif'}</p>{isAdmin&&<div className="mt-5 space-y-3 border-t border-slate-100 pt-4"><button disabled={saving||!schoolSetting?.semester_aktif} onClick={()=>{if(window.confirm('Akhiri semester aktif? Riwayat nilai dan presensi tidak dihapus.'))void updateSemester(null)}} className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 disabled:opacity-40">Akhiri Semester</button><div><label className="mb-1 block text-xs font-bold text-slate-600">Semester yang akan dimulai</label><select className={field} value={semesterChoice} onChange={e=>setSemesterChoice(e.target.value)}><option>Ganjil</option><option>Genap</option></select></div><button disabled={saving||Boolean(schoolSetting?.semester_aktif)} onClick={()=>void updateSemester(semesterChoice)} className="w-full rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white disabled:opacity-40">Mulai Semester Baru</button><p className="text-[11px] leading-5 text-slate-500">Perubahan semester tercatat otomatis mulai sekarang; riwayat sebelum fitur ini aktif tidak direkayasa.</p></div>}</div><div className="mt-4 space-y-3"><div className={card}><h3 className="text-sm font-extrabold text-slate-800">Riwayat Tahun Ajaran</h3>{years.map(year=><div key={year.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div><p className="text-sm font-bold text-slate-700">{year.nama}</p><p className="text-xs text-slate-500">{year.mulai||'—'} s.d. {year.selesai||'—'}</p></div><span className={year.aktif?'rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700':'text-[10px] font-semibold text-slate-400'}>{year.aktif?'Aktif':'Selesai'}</span></div>)}</div><div className={card}><h3 className="text-sm font-extrabold text-slate-800">Riwayat Semester</h3>{semesterHistory.map(item=>{const year=years.find(value=>value.id===item.tahun_ajaran_id);return <div key={item.id} className="border-b border-slate-100 py-3 last:border-0"><div className="flex items-center justify-between gap-3"><p className="text-sm font-bold text-slate-700">{item.semester} · {year?.nama||'Tahun ajaran'}</p><span className={item.selesai?'text-[10px] font-semibold text-slate-400':'rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700'}>{item.selesai?'Selesai':'Berjalan'}</span></div><p className="mt-1 text-xs text-slate-500">{new Date(item.mulai).toLocaleString('id-ID')} {item.selesai?'— '+new Date(item.selesai).toLocaleString('id-ID'):''}</p></div>})}{!semesterHistory.length&&<p className="py-4 text-xs text-slate-500">Belum ada pergantian semester yang tercatat sejak fitur riwayat diaktifkan.</p>}</div></div></section>;

  if(section==='guruWali'){
    if(selectedStudent){const data=setorans.find(x=>x.siswa_id===selectedStudent.id);const checks:[keyof Omit<Setoran,'siswa_id'>,string][]=[['bacaan_sholat','Bacaan Sholat'],['bacaan_wudhu','Bacaan Wudhu'],['bacaan_tayammum','Bacaan Tayammum'],['bacaan_mandi_wajib','Bacaan Mandi Wajib']];return <section>{header(selectedStudent.nama,'Daftar setoran bacaan yang harus diselesaikan.')}{statusBox}<div className={card}><p className="mb-4 text-xs text-slate-500">{selectedStudent.kelas?.nama||'Kelas belum ditentukan'} · NIS {selectedStudent.nis||'—'}</p>{checks.map(([key,label])=><label key={key} className="flex items-center gap-3 border-b border-slate-100 py-4 last:border-0"><input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={Boolean(data?.[key])} disabled={saving||(!isAdmin&&activeTeacher?.id!==currentUser?.uid)} onChange={e=>void updateChecklist(selectedStudent.id,key,e.target.checked)}/><span className="flex-1 text-sm font-semibold text-slate-800">{label}</span>{data?.[key]&&<CheckCircle2 size={18} className="text-emerald-600"/>}</label>)}</div></section>}
    if(isAdmin&&!selectedTeacher)return <section>{header('Guru Wali','Pilih nama guru untuk menetapkan siswa yang menjadi tanggung jawabnya.')}{statusBox}<div className={card}>{teachers.map(t=>{const count=assignments.filter(a=>a.guru_id===t.id).length;return <button key={t.id} onClick={()=>openTeacher(t)} className="flex w-full items-center gap-3 border-b border-slate-100 py-3 text-left last:border-0"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Users size={19}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-800">{t.nama_lengkap}</span><span className="text-xs text-slate-500">{count} siswa ditugaskan</span></span><ChevronRight size={18}/></button>})}</div></section>;
    if(!activeTeacher)return <section>{header('Guru Wali','Akun Anda belum terhubung dengan data tenaga pendidik.')}{statusBox}<div className={card}><p className="text-sm text-slate-600">Hubungi Admin untuk memastikan akun guru sudah terdaftar pada Data Guru.</p></div></section>;
    if(selectedTeacher)return <section>{header(selectedTeacher.nama_lengkap,'Pilih siswa yang menjadi tanggung jawab Guru Wali ini.')}{statusBox}<div className={card}><div className="mb-3 flex items-center justify-between"><p className="text-xs font-bold text-slate-600">Pilih siswa</p><span className="text-xs text-emerald-700">{checkedIds.length} dipilih</span></div><div className="max-h-[55vh] space-y-1 overflow-y-auto">{availableStudents.map(s=><label key={s.id} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-slate-50"><input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={checkedIds.includes(s.id)} onChange={e=>setCheckedIds(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id))}/><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{s.nama}</span><span className="text-xs text-slate-500">{s.kelas?.nama||'Tanpa kelas'} · NIS {s.nis||'—'}</span></span></label>)}</div><button disabled={saving} onClick={()=>void saveAssignments()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Save size={17}/>{saving?'Menyimpan…':'Simpan Penugasan'}</button><div className="mt-5 border-t border-slate-100 pt-4"><p className="mb-2 text-xs font-bold text-slate-600">Progres setoran siswa yang ditugaskan</p>{myStudents.map(s=>{const st=setorans.find(x=>x.siswa_id===s.id);const n=[st?.bacaan_sholat,st?.bacaan_wudhu,st?.bacaan_tayammum,st?.bacaan_mandi_wajib].filter(Boolean).length;return <button key={s.id} onClick={()=>setSelectedStudent(s)} className="flex w-full items-center justify-between border-b border-slate-100 py-2 text-left text-sm last:border-0"><span className="font-semibold text-slate-700">{s.nama}</span><span className="text-xs text-emerald-700">{n}/4 · Detail</span></button>})}</div></div></section>;
    return <section>{header('Siswa Bimbingan','Pilih siswa untuk melihat dan memperbarui setoran bacaan.')}{statusBox}<div className={card}><p className="mb-3 text-xs text-slate-500">{myStudents.length} siswa dalam bimbingan Anda</p>{myStudents.map(s=>{const st=setorans.find(x=>x.siswa_id===s.id);const n=[st?.bacaan_sholat,st?.bacaan_wudhu,st?.bacaan_tayammum,st?.bacaan_mandi_wajib].filter(Boolean).length;return <button key={s.id} onClick={()=>setSelectedStudent(s)} className="flex w-full items-center gap-3 border-b border-slate-100 py-3 text-left last:border-0"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><GraduationCap size={19}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-800">{s.nama}</span><span className="text-xs text-slate-500">{s.kelas?.nama||'Kelas'} · {n}/4 setoran selesai</span></span><ChevronRight size={18}/></button>})}{!myStudents.length&&<p className="py-6 text-center text-sm text-slate-500">Belum ada siswa yang ditugaskan kepada Anda.</p>}</div></section>;
  }
  return null;
};
