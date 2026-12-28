import React from 'react';
import { CalendarDays, Plus, Trash2, ClipboardList, MessageSquare, Send, CheckCircle2, Clock3 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../components/common/DialogProvider';

const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const dayLabel = (n: number) => days[n - 1] || 'Hari tidak diketahui';
const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';

type ScheduleRow = {
  id: number; hari: number; jam_ke: number; mulai: string; selesai: string; jenis: string;
  keterangan: string; kelas_id: number; guru_id: string | null; mapel_id: number | null;
  kelas?: { nama: string } | null; mapel?: { nama: string } | null;
  guru?: { nama_lengkap: string } | null;
};
type Option = { id: number | string; nama: string };
type TeacherOption = { id: string; nama_lengkap: string };

export const SchedulePage: React.FC = () => {
  const { askConfirm } = useDialog();
  const { currentUser } = useAuth();
  const [rows, setRows] = React.useState<ScheduleRow[]>([]);
  const [teachers, setTeachers] = React.useState<TeacherOption[]>([]);
  const [classes, setClasses] = React.useState<Option[]>([]);
  const [subjects, setSubjects] = React.useState<Option[]>([]);
  const [yearId, setYearId] = React.useState<number | null>(null);
  const [semester, setSemester] = React.useState('Ganjil');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [showForm, setShowForm] = React.useState(false);
  const [form, setForm] = React.useState({ hari: '1', jam_ke: '1', mulai: '07:15', selesai: '08:00', jenis: 'pelajaran', kelas_id: '', guru_id: '', mapel_id: '', keterangan: '' });
  const isAdmin = currentUser?.role === 'super_admin';

  const load = React.useCallback(async () => {
    setLoading(true); setError('');
    const [yearRes, classRes, subjectRes, teacherRes] = await Promise.all([
      supabase.from('tahun_ajaran').select('id,nama').eq('aktif', true).maybeSingle(),
      supabase.from('kelas').select('id,nama').order('tingkat').order('nama'),
      supabase.from('mapel').select('id,nama').order('id'),
      supabase.from('tenaga_pendidik').select('id,nama_lengkap').eq('status', 'aktif').order('nama_lengkap'),
    ]);
    if (yearRes.error || classRes.error || subjectRes.error || teacherRes.error) {
      setError(yearRes.error?.message || classRes.error?.message || subjectRes.error?.message || teacherRes.error?.message || 'Data jadwal gagal dimuat.');
      setLoading(false); return;
    }
    const activeYear = yearRes.data?.id ?? null;
    setYearId(activeYear);
    setClasses((classRes.data || []) as Option[]);
    setSubjects((subjectRes.data || []) as Option[]);
    setTeachers((teacherRes.data || []) as TeacherOption[]);
    if (activeYear) {
      const { data, error: scheduleError } = await supabase.from('jadwal_pelajaran')
        .select('id,hari,jam_ke,mulai,selesai,jenis,keterangan,kelas_id,guru_id,mapel_id,kelas(nama),mapel(nama),guru:tenaga_pendidik(nama_lengkap)')
        .eq('tahun_ajaran_id', activeYear).eq('semester', semester)
        .order('hari').order('jam_ke');
      if (scheduleError) setError(scheduleError.message);
      else setRows((data || []) as unknown as ScheduleRow[]);
    } else setRows([]);
    setLoading(false);
  }, [semester]);

  React.useEffect(() => { void load(); }, [load]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!yearId || !form.kelas_id || !form.guru_id || (form.jenis === 'pelajaran' && !form.mapel_id) || Number(form.jam_ke) < 1 || Number(form.jam_ke) > 20 || form.selesai <= form.mulai) {
      setError('Periksa tahun ajaran, kelas, guru, mata pelajaran, nomor jam (1–20), dan rentang waktu.'); return;
    }
    setSaving(true); setError('');
    const payload = {
      tahun_ajaran_id: yearId, semester, hari: Number(form.hari), jam_ke: Number(form.jam_ke),
      mulai: form.mulai, selesai: form.selesai, jenis: form.jenis,
      kelas_id: Number(form.kelas_id), guru_id: form.guru_id, mapel_id: form.mapel_id ? Number(form.mapel_id) : null,
      keterangan: form.keterangan.trim(),
    };
    const { error: saveError } = await supabase.from('jadwal_pelajaran').insert(payload);
    if (saveError) setError(saveError.message);
    else { setShowForm(false); setForm(v => ({ ...v, keterangan: '' })); await load(); }
    setSaving(false);
  };

  const remove = async (id: number) => {
    if (!(await askConfirm('Hapus jadwal ini?', { danger: true }))) return;
    const { error: deleteError } = await supabase.from('jadwal_pelajaran').delete().eq('id', id);
    if (deleteError) setError(deleteError.message); else await load();
  };

  const mine = rows.filter(row => row.guru_id === currentUser?.uid);
  return <div className="space-y-5 pb-8">
    <section className="rounded-3xl bg-gradient-to-br from-[#087F49] to-[#075B38] p-5 text-white shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wider text-emerald-100">Jadwal Pintar</p><h2 className="mt-1 text-xl font-black">Jadwal Mengajar Saya</h2><p className="mt-1 text-xs text-emerald-50">Lokasi kelas dan waktu mengajar Anda.</p></div>
        <CalendarDays size={34} className="shrink-0 text-white/80"/>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {mine.length ? mine.map(row => <div key={row.id} className="rounded-2xl bg-white/12 p-3 ring-1 ring-white/15">
          <p className="text-sm font-extrabold">{dayLabel(row.hari)} · {row.mulai.slice(0,5)}–{row.selesai.slice(0,5)}</p>
          <p className="mt-1 text-xs text-emerald-50">{row.mapel?.nama || row.keterangan || 'Mata pelajaran'} · {row.kelas?.nama || 'Kelas'}</p>
          <p className="mt-1 text-[11px] text-white/75">Jam ke-{row.jam_ke}</p>
        </div>) : <p className="rounded-2xl bg-white/10 p-4 text-sm text-emerald-50 sm:col-span-2">Belum ada jadwal mengajar yang terhubung dengan akun Anda.</p>}
      </div>
    </section>
    <section className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-extrabold text-slate-800">Jadwal Pelajaran Mingguan</h3><p className="mt-1 text-xs text-slate-500">Nama guru ditandai hijau agar mudah ditemukan.</p></div>
        <select aria-label="Semester" className={inputClass + ' w-auto'} value={semester} onChange={e => setSemester(e.target.value)}><option>Ganjil</option><option>Genap</option></select>
      </div>
      {isAdmin && <button type="button" onClick={() => setShowForm(v => !v)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#087F49] px-4 py-2.5 text-sm font-bold text-white"><Plus size={17}/> {showForm ? 'Tutup Form' : 'Buat Jadwal'}</button>}
      {showForm && <form onSubmit={save} className="mt-4 grid gap-3 rounded-2xl bg-[#F4FAF6] p-4 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-600">Hari<select className={inputClass+' mt-1'} value={form.hari} onChange={e=>setForm(v=>({...v,hari:e.target.value}))}>{days.map((d,i)=><option key={d} value={i+1}>{d}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-600">Jam ke<input type="number" min="1" max="20" className={inputClass+' mt-1'} value={form.jam_ke} onChange={e=>setForm(v=>({...v,jam_ke:e.target.value}))}/></label>
        <label className="text-xs font-bold text-slate-600">Mulai<input type="time" className={inputClass+' mt-1'} value={form.mulai} onChange={e=>setForm(v=>({...v,mulai:e.target.value}))}/></label>
        <label className="text-xs font-bold text-slate-600">Selesai<input type="time" className={inputClass+' mt-1'} value={form.selesai} onChange={e=>setForm(v=>({...v,selesai:e.target.value}))}/></label>
        <label className="text-xs font-bold text-slate-600">Kelas<select required className={inputClass+' mt-1'} value={form.kelas_id} onChange={e=>setForm(v=>({...v,kelas_id:e.target.value}))}><option value="">Pilih kelas</option>{classes.map(x=><option key={x.id} value={x.id}>{x.nama}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-600">Guru<select required className={inputClass+' mt-1'} value={form.guru_id} onChange={e=>setForm(v=>({...v,guru_id:e.target.value}))}><option value="">Pilih guru</option>{teachers.map(x=><option key={x.id} value={x.id}>{x.nama_lengkap}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-600">Mata Pelajaran<select required={form.jenis === 'pelajaran'} className={inputClass+' mt-1'} value={form.mapel_id} onChange={e=>setForm(v=>({...v,mapel_id:e.target.value}))}><option value="">Pilih mapel</option>{subjects.map(x=><option key={x.id} value={x.id}>{x.id}. {x.nama}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-600">Jenis<select className={inputClass+' mt-1'} value={form.jenis} onChange={e=>setForm(v=>({...v,jenis:e.target.value}))}><option value="pelajaran">Pelajaran</option><option value="kegiatan">Kegiatan</option><option value="ibadah">Ibadah</option><option value="istirahat">Istirahat</option></select></label>
        <label className="text-xs font-bold text-slate-600 sm:col-span-2">Keterangan<input className={inputClass+' mt-1'} value={form.keterangan} onChange={e=>setForm(v=>({...v,keterangan:e.target.value}))} placeholder="Opsional"/></label>
        <button disabled={saving} className="rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{saving?'Menyimpan…':'Simpan Jadwal'}</button>
      </form>}
      {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      {loading ? <p className="py-8 text-center text-sm text-slate-500">Memuat jadwal…</p> : rows.length ? <div className="mt-4 space-y-4">
        {days.map((day,index) => { const items=rows.filter(row=>row.hari===index+1); return items.length ? <div key={day}><h4 className="mb-2 text-sm font-extrabold text-slate-700">{day}</h4><div className="overflow-x-auto rounded-xl border border-slate-100"><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr><th className="p-3">Waktu</th><th className="p-3">Kelas</th><th className="p-3">Mata Pelajaran</th><th className="p-3">Guru</th><th className="p-3">Jam</th>{isAdmin&&<th className="p-3">Aksi</th>}</tr></thead><tbody>{items.map(row=><tr key={row.id} className="border-t border-slate-100"><td className="p-3 font-semibold">{row.mulai.slice(0,5)}–{row.selesai.slice(0,5)}</td><td className="p-3">{row.kelas?.nama||'—'}</td><td className="p-3">{row.mapel?.nama||row.keterangan||'—'}</td><td className="p-3 font-bold text-emerald-700">{row.guru?.nama_lengkap||'Belum ditentukan'}</td><td className="p-3">{row.jam_ke}</td>{isAdmin&&<td className="p-3"><button aria-label="Hapus jadwal" onClick={()=>void remove(row.id)} className="text-rose-600"><Trash2 size={16}/></button></td>}</tr>)}</tbody></table></div></div>:null; })}
      </div> : <p className="py-8 text-center text-sm text-slate-500">Belum ada jadwal untuk tahun ajaran aktif dan semester ini.</p>}
    </section>
  </div>;
};

export const ComplaintPage: React.FC<{ onOpenEvaluations?: () => void }> = ({ onOpenEvaluations }) => {
  const { currentUser } = useAuth();
  const [judul,setJudul]=React.useState(''); const [uraian,setUraian]=React.useState('');
  const [sifat,setSifat]=React.useState<'terbuka'|'rahasia'>('terbuka');
  const [busy,setBusy]=React.useState(false); const [message,setMessage]=React.useState('');
  const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!currentUser)return;setBusy(true);setMessage('');
    const {error}=await supabase.from('pengaduan_staf').insert({pengirim_id:currentUser.uid,judul:judul.trim(),uraian:uraian.trim(),sifat});
    if(error)setMessage(error.message);else{setJudul('');setUraian('');setSifat('terbuka');setMessage('Pengaduan berhasil dikirim. Terima kasih.');}setBusy(false);
  };
  return <div className="mx-auto max-w-2xl rounded-3xl border border-[#D5EADB] bg-white p-5 shadow-sm sm:p-7">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><MessageSquare size={24}/></span><div><h2 className="font-extrabold text-slate-800">Pengaduan</h2><p className="text-xs text-slate-500">Sampaikan laporan atau masukan kepada pengelola SIMPATIK.</p></div></div>{onOpenEvaluations&&<button type="button" onClick={onOpenEvaluations} className="rounded-xl border border-[#B7E8CD] bg-[#F7FCF9] px-3 py-2 text-xs font-bold text-[#087F49]">Buka Evaluasi</button>}</div>
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-bold text-slate-700">Judul<input required minLength={4} maxLength={120} className={inputClass+' mt-1.5'} value={judul} onChange={e=>setJudul(e.target.value)} placeholder="Tuliskan judul pengaduan"/></label>
      <label className="block text-sm font-bold text-slate-700">Uraian<textarea required minLength={10} maxLength={5000} rows={6} className={inputClass+' mt-1.5'} value={uraian} onChange={e=>setUraian(e.target.value)} placeholder="Jelaskan pengaduan secara lengkap"/></label>
      <fieldset><legend className="mb-2 text-sm font-bold text-slate-700">Sifat Pengaduan</legend><div className="flex gap-3"><label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm"><input type="radio" name="sifat" checked={sifat==='terbuka'} onChange={()=>setSifat('terbuka')}/> Terbuka</label><label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm"><input type="radio" name="sifat" checked={sifat==='rahasia'} onChange={()=>setSifat('rahasia')}/> Rahasia</label></div></fieldset>
      {message&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Send size={17}/>{busy?'Mengirim…':'Kirim Pengaduan'}</button>
    </form>
  </div>;
};

type Evaluation = { id:string; judul:string; model:'pertanyaan'|'uraian'; status:string; };
export const EvaluationsPage: React.FC = () => {
  const { currentUser }=useAuth(); const isAdmin=currentUser?.role==='super_admin';
  const [items,setItems]=React.useState<Evaluation[]>([]); const [questions,setQuestions]=React.useState<string[]>(['']);
  const [title,setTitle]=React.useState(''); const [model,setModel]=React.useState<'pertanyaan'|'uraian'>('pertanyaan');
  const [activeSubmenu,setActiveSubmenu]=React.useState<'questions'|'evaluation'>(currentUser?.role==='super_admin'?'questions':'evaluation'); const [error,setError]=React.useState(''); const [busy,setBusy]=React.useState(false);
  const load=React.useCallback(async()=>{const {data,error}=await supabase.from('evaluasi').select('id,judul,model,status').order('dibuat_pada',{ascending:false});if(error)setError(error.message);else setItems((data||[]) as Evaluation[]);},[]);
  React.useEffect(()=>{void load();},[load]);
  const create=async(e:React.FormEvent)=>{e.preventDefault();if(!currentUser)return;setBusy(true);setError('');
    const {data,error}=await supabase.from('evaluasi').insert({judul:title.trim(),model,status:'draft',dibuat_oleh:currentUser.uid}).select('id').single();
    if(error){setError(error.message);setBusy(false);return;}
    if(model==='pertanyaan'){const rows=questions.map((q,i)=>({evaluasi_id:data.id,pertanyaan:q.trim(),urutan:i+1})).filter(q=>q.pertanyaan);const result=await supabase.from('evaluasi_pertanyaan').insert(rows);if(result.error){setError(result.error.message);setBusy(false);return;}}
    setTitle('');setQuestions(['']);await load();setBusy(false);
  };
  const publish=async(id:string)=>{const {error}=await supabase.from('evaluasi').update({status:'terbit',diterbitkan_pada:new Date().toISOString()}).eq('id',id);if(error)setError(error.message);else await load();};
  const archive=async(id:string)=>{const {error}=await supabase.from('evaluasi').update({status:'arsip'}).eq('id',id);if(error)setError(error.message);else await load();};
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setActiveSubmenu('questions')} className={'rounded-full px-3 py-1.5 text-xs font-bold '+(activeSubmenu==='questions'?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-600')}>Buat Pertanyaan</button><button type="button" onClick={()=>setActiveSubmenu('evaluation')} className={'rounded-full px-3 py-1.5 text-xs font-bold '+(activeSubmenu==='evaluation'?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-600')}>Buat Evaluasi</button></div>
    {isAdmin&&activeSubmenu==='questions'&&<form onSubmit={create} className="rounded-2xl border border-[#D5EADB] bg-white p-5 shadow-sm">
      <h2 className="font-extrabold text-slate-800">Buat Pertanyaan Evaluasi</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-600 sm:col-span-2">Judul<input required minLength={3} maxLength={160} className={inputClass+' mt-1'} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Judul evaluasi"/></label>
        <label className="text-xs font-bold text-slate-600 sm:col-span-2">Jenis evaluasi<select className={inputClass+' mt-1'} value={model} onChange={e=>setModel(e.target.value as 'pertanyaan'|'uraian')}><option value="pertanyaan">Evaluasi dengan pertanyaan</option><option value="uraian">Evaluasi uraian (satu kolom)</option></select></label>
        {model==='pertanyaan'&&<div className="space-y-2 sm:col-span-2"><p className="text-xs font-bold text-slate-600">Daftar Pertanyaan</p>{questions.map((q,i)=><div key={i} className="flex gap-2"><input required className={inputClass} value={q} onChange={e=>setQuestions(v=>v.map((x,j)=>j===i?e.target.value:x))} placeholder={'Pertanyaan '+(i+1)}/>{questions.length>1&&<button type="button" onClick={()=>setQuestions(v=>v.filter((_,j)=>j!==i))} className="text-rose-600"><Trash2 size={17}/></button>}</div>)}<button type="button" onClick={()=>setQuestions(v=>[...v,''])} className="text-xs font-bold text-emerald-700">+ Tambah Pertanyaan</button></div>}
      </div><button disabled={busy} className="mt-4 rounded-xl bg-[#087F49] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy?'Menyimpan…':'Simpan sebagai Draf'}</button>
    </form>}
    {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
    {activeSubmenu==='evaluation'&&<section className="space-y-2">{items.map(item=><article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold text-slate-800">{item.judul}</h3><p className="mt-1 text-xs text-slate-500">{item.model==='uraian'?'Evaluasi uraian':'Evaluasi pertanyaan'} · {item.status==='terbit'?'Terbit':item.status==='arsip'?'Arsip':'Draf'}</p></div>
      {isAdmin&&<div className="flex gap-2">{item.status==='draft'&&<button onClick={()=>void publish(item.id)} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Terbitkan</button>}{item.status==='terbit'&&<button onClick={()=>void archive(item.id)} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600">Arsipkan</button>}</div>}</div>
    </article>)}{!items.length&&<p className="rounded-xl bg-white p-5 text-sm text-slate-500">Belum ada evaluasi.</p>}</section>}
  </div>;
};

export const EvaluationPrompt: React.FC = () => {
  const { currentUser }=useAuth();
  const [pending,setPending]=React.useState<(Evaluation & { questions:{id:string;pertanyaan:string;urutan:number}[] })|null>(null);
  const [answer,setAnswer]=React.useState<Record<string,string>>({}); const [loading,setLoading]=React.useState(false); const [error,setError]=React.useState('');
  const refresh=React.useCallback(async()=>{if(!currentUser)return;setLoading(true);
    const [{data:published,error:evalError},{data:done,error:doneError}]=await Promise.all([
      supabase.from('evaluasi').select('id,judul,model,status').eq('status','terbit').order('diterbitkan_pada'),
      supabase.from('evaluasi_jawaban').select('evaluasi_id').eq('pengguna_id',currentUser.uid)
    ]);
    if(evalError||doneError){setError(evalError?.message||doneError?.message||'Evaluasi gagal dimuat.');setLoading(false);return;}
    const completed=new Set((done||[]).map(x=>x.evaluasi_id));const next=(published||[]).find(x=>!completed.has(x.id)) as Evaluation|undefined;
    if(next){const {data:qs}=await supabase.from('evaluasi_pertanyaan').select('id,pertanyaan,urutan').eq('evaluasi_id',next.id).order('urutan');setPending({...next,questions:(qs||[]) as {id:string;pertanyaan:string;urutan:number}[]});}
    setLoading(false);
  },[currentUser?.uid]);
  React.useEffect(()=>{void refresh();},[refresh]);
  const submit=async()=>{if(!pending||!currentUser)return;const payload: Record<string,string>=pending.model==='uraian'?{uraian:answer.uraian||''}:Object.fromEntries(pending.questions.map(q=>[q.id,answer[q.id]||'']));
    if(pending.model==='uraian'&&!String(payload.uraian||'').trim()){setError('Uraian wajib diisi.');return;}
    if(pending.model==='pertanyaan'&&pending.questions.some(q=>!String(answer[q.id]||'').trim())){setError('Jawab semua pertanyaan terlebih dahulu.');return;}
    const {error}=await supabase.from('evaluasi_jawaban').insert({evaluasi_id:pending.id,pengguna_id:currentUser.uid,jawaban:payload});
    if(error)setError(error.message);else{setPending(null);setAnswer({});setError('');void refresh();}
  };
  if(!pending||loading)return null;
  return <div className="fixed inset-0 z-[600] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="evaluation-title">
    <section className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
      <div className="mb-4 flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><ClipboardList size={22}/></span><div><p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Evaluasi SIMPATIK</p><h2 id="evaluation-title" className="text-lg font-black text-slate-900">Ada evaluasi yang perlu kamu isi</h2></div></div>
      <h3 className="mb-4 font-bold text-slate-800">{pending.judul}</h3>
      <div className="space-y-4">{pending.model==='uraian'?<label className="block text-sm font-semibold text-slate-700">Uraian<textarea rows={5} className={inputClass+' mt-1.5'} value={answer.uraian||''} onChange={e=>setAnswer(v=>({...v,uraian:e.target.value}))} placeholder="Tuliskan jawaban Anda"/></label>:pending.questions.map((q,i)=><label key={q.id} className="block text-sm font-semibold text-slate-700">{i+1}. {q.pertanyaan}<textarea rows={3} className={inputClass+' mt-1.5'} value={answer[q.id]||''} onChange={e=>setAnswer(v=>({...v,[q.id]:e.target.value}))} placeholder="Jawaban Anda"/></label>)}</div>
      {error&&<p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={()=>setPending(null)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600">Nanti saja</button><button type="button" onClick={()=>void submit()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white"><CheckCircle2 size={17}/> Kirim Evaluasi</button></div>
    </section>
  </div>;
};
