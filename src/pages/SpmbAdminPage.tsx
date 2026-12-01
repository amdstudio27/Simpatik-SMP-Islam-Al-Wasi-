import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clipboard, FileText, Loader2, RefreshCw, Search, UserCheck, Users, XCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

type Applicant=Record<string,any>;
const statusLabel:Record<string,string>={dikirim:'Dikirim',menunggu_verifikasi:'Menunggu Verifikasi',perlu_perbaikan:'Perlu Perbaikan',diterima:'Diterima',ditolak:'Ditolak'};
const statusStyle:Record<string,string>={dikirim:'bg-slate-100 text-slate-700',menunggu_verifikasi:'bg-amber-50 text-amber-700',perlu_perbaikan:'bg-orange-50 text-orange-700',diterima:'bg-emerald-50 text-emerald-700',ditolak:'bg-rose-50 text-rose-700'};
const documents:Record<string,string>={'kartu-keluarga':'Kartu Keluarga','akta-kelahiran':'Akta Kelahiran',foto:'Pas Foto',rapor:'Rapor'};
const allowedRoles=['super_admin','operator','kepala_sekolah'];
const shortDate=(value:string)=>value?new Date(value).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}):'-';
const valueText=(value:any)=>value==null||value===''?'-':String(value);
export const SpmbAdminPage:React.FC=()=>{
 const {currentUser}=useAuth();
 const [rows,setRows]=useState<Applicant[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [filter,setFilter]=useState('semua');
 const [search,setSearch]=useState('');
 const [selected,setSelected]=useState<Applicant|null>(null);
 const [note,setNote]=useState('');
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [signedLinks,setSignedLinks]=useState<Record<string,string>>({});
 const [linkLoading,setLinkLoading]=useState(false);
 const publicUrl=useMemo(()=>{const url=new URL(window.location.href);url.search='';url.hash='';url.searchParams.set('spmb','1');return url.toString()},[]);
 const load=async()=>{
  setLoading(true);setError('');
  const {data,error:queryError}=await supabase.from('spmb_pendaftar').select('*').order('submitted_at',{ascending:false});
  if(queryError){setError(queryError.message);setRows([]);}else setRows(data||[]);
  setLoading(false);
 };
 useEffect(()=>{void load();},[]);
 useEffect(()=>{setNote(selected?.catatan_verifikasi||'');setSignedLinks({});},[selected?.id]);
 const stats=useMemo(()=>({total:rows.length,menunggu:rows.filter(r=>['dikirim','menunggu_verifikasi'].includes(r.status)).length,perbaikan:rows.filter(r=>r.status==='perlu_perbaikan').length,diterima:rows.filter(r=>r.status==='diterima').length,ditolak:rows.filter(r=>r.status==='ditolak').length}),[rows]);
 const filtered=useMemo(()=>rows.filter(row=>{
  const matchStatus=filter==='semua'||row.status===filter;
  const term=search.toLowerCase().trim();
  const matchSearch=!term||[row.nama_lengkap,row.nomor_pendaftaran,row.nisn,row.asal_sekolah].some(v=>String(v||'').toLowerCase().includes(term));
  return matchStatus&&matchSearch;
 }),[rows,filter,search]);
 const isAuthorized=Boolean(currentUser&&allowedRoles.includes(currentUser.role));
 const copy=async()=>{
  try{await navigator.clipboard.writeText(publicUrl);setNotice('Link formulir SPMB berhasil disalin.');}
  catch{setNotice('Salin link secara manual: '+publicUrl);}
 };
 const setStatus=async(status:string)=>{
  if(!selected||!currentUser)return;
  if(status==='ditolak'&&!window.confirm('Yakin menolak pendaftaran '+selected.nama_lengkap+'?'))return;
  setBusy(true);setNotice('');setError('');
  const {data,error:updateError}=await supabase.from('spmb_pendaftar').update({status,catatan_verifikasi:note.trim()||null,processed_by:currentUser.uid,processed_at:new Date().toISOString()}).eq('id',selected.id).select().single();
  if(updateError){setError(updateError.message);}else{setRows(old=>old.map(r=>r.id===selected.id?data:r));setSelected(data);setNotice('Status pendaftar diperbarui.');}
  setBusy(false);
 };
 const accept=async()=>{
  if(!selected)return;
  if(!window.confirm('Terima '+selected.nama_lengkap+' dan masukkan data ke master siswa SIMPATIK?'))return;
  setBusy(true);setError('');setNotice('');
  const {data,error:rpcError}=await supabase.rpc('spmb_terima_pendaftar',{p_pendaftar_id:selected.id});
  if(rpcError){setError(rpcError.message);}else{
   setNotice('Pendaftar diterima dan data telah dimasukkan ke master siswa dengan status menunggu aktivasi/penempatan kelas.');
   await load();
   const updated=rows.find(r=>r.id===selected.id);
   if(updated)setSelected({...updated,status:'diterima',accepted_student_id:data});
  }
  setBusy(false);
 };
 const makeSignedLinks=async()=>{
  if(!selected)return;
  setLinkLoading(true);setError('');
  const links:Record<string,string>={};
  for(const [key,path] of Object.entries(selected.berkas||{})){
   const {data,error:linkError}=await supabase.storage.from('spmb-berkas').createSignedUrl(String(path),300);
   if(!linkError&&data?.signedUrl)links[key]=data.signedUrl;
   else setError('Sebagian tautan dokumen tidak berhasil dibuat. '+(linkError?.message||''));
  }
  setSignedLinks(links);setLinkLoading(false);
 };
 if(!isAuthorized)return <div className="rounded-2xl border border-rose-100 bg-rose-50 p-5 text-sm text-rose-700">Menu SPMB hanya tersedia bagi Super Admin, Operator, dan Kepala Sekolah.</div>;
 return <div className="space-y-4 pb-6">
  <section className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-black text-slate-800">Penerimaan Murid Baru</h2><p className="mt-1 text-xs text-slate-500">Kelola pendaftaran, verifikasi berkas, dan terima calon siswa ke master data SIMPATIK.</p></div><div className="flex gap-2"><button onClick={()=>void load()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600"><RefreshCw size={15}/>Refresh</button><button onClick={()=>void copy()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white"><Clipboard size={15}/>Salin Link Form</button></div></div><div className="mt-3 break-all rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{publicUrl}</div>{notice&&<p className="mt-3 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-700">{notice}</p>}</section>
  <section className="grid grid-cols-2 gap-2 sm:grid-cols-5"><Stat title="Pendaftar" count={stats.total} icon={<Users size={18}/>} /><Stat title="Menunggu" count={stats.menunggu}/><Stat title="Perbaikan" count={stats.perbaikan}/><Stat title="Diterima" count={stats.diterima} icon={<UserCheck size={18}/>} /><Stat title="Ditolak" count={stats.ditolak}/></section>
  <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4"><div className="flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama, nomor pendaftaran, NISN, asal sekolah" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"/></div><select value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="semua">Semua Status</option>{Object.entries(statusLabel).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
  {loading?<div className="flex justify-center py-12"><Loader2 className="animate-spin text-emerald-600"/></div>:error&&!rows.length?<p className="py-8 text-center text-sm text-rose-600">{error}</p>:filtered.length===0?<p className="py-10 text-center text-sm text-slate-500">Tidak ada pendaftar yang cocok.</p>:<div className="mt-3 space-y-2">{filtered.map(row=><button key={row.id} onClick={()=>setSelected(row)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-left transition hover:border-emerald-200 hover:bg-emerald-50/40"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{row.nama_lengkap}</p><p className="mt-1 truncate text-[11px] text-slate-500">{row.nomor_pendaftaran||'Nomor belum tersedia'} · {row.asal_sekolah}</p><p className="mt-1 text-[10px] text-slate-400">Dikirim {shortDate(row.submitted_at)}</p></div><span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold '+(statusStyle[row.status]||'bg-slate-100 text-slate-600')}>{statusLabel[row.status]||row.status}</span></button>)}</div>}</section>
  {selected&&<div className="fixed inset-0 z-[400] overflow-y-auto bg-slate-900/50 p-3 sm:p-6" role="dialog" aria-modal="true"><div className="mx-auto max-w-2xl rounded-2xl bg-white p-4 shadow-2xl sm:p-6"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-700">{selected.nomor_pendaftaran||'SPMB'}</p><h2 className="mt-1 text-xl font-black text-slate-900">{selected.nama_lengkap}</h2><p className="mt-1 text-xs text-slate-500">Status: {statusLabel[selected.status]||selected.status}</p></div><button onClick={()=>setSelected(null)} aria-label="Tutup detail" className="rounded-full bg-slate-100 p-2"><XCircle size={20}/></button></div>
  <div className="mt-4 grid gap-3 sm:grid-cols-2">{[['NISN',selected.nisn],['NIK',selected.nik],['Jenis Kelamin',selected.jenis_kelamin==='L'?'Laki-laki':'Perempuan'],['Tempat/Tanggal Lahir',[selected.tempat_lahir,selected.tanggal_lahir].filter(Boolean).join(' · ')],['Tahun Ajaran',selected.tahun_ajaran],['Asal Sekolah',selected.asal_sekolah],['Agama',selected.agama],['Alamat',selected.alamat],['Nama Ayah',selected.nama_ayah],['Pekerjaan Ayah',selected.pekerjaan_ayah],['HP Ayah',selected.no_hp_ayah],['Nama Ibu',selected.nama_ibu],['Pekerjaan Ibu',selected.pekerjaan_ibu],['HP Ibu',selected.no_hp_ibu],['Nama Wali',selected.nama_wali],['Pekerjaan Wali',selected.pekerjaan_wali],['HP Wali',selected.no_hp_wali],['Alamat Wali',selected.alamat_wali],['Email',selected.email_pendaftar]].map(([label,value])=><div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold uppercase text-slate-400">{label}</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{valueText(value)}</p></div>)}</div>
  <div className="mt-4 rounded-xl border border-slate-200 p-3"><div className="flex items-center justify-between"><h3 className="text-sm font-extrabold text-slate-800">Dokumen Pendaftar</h3><button onClick={()=>void makeSignedLinks()} disabled={linkLoading} className="text-xs font-bold text-emerald-700">{linkLoading?'Memuat…':'Lihat Berkas'}</button></div><div className="mt-2 space-y-2">{Object.keys(documents).map(key=><div key={key} className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-2 text-slate-600"><FileText size={15}/>{documents[key]}</span>{selected.berkas?.[key]?signedLinks[key]?<a target="_blank" rel="noreferrer" href={signedLinks[key]} className="font-bold text-emerald-700 underline">Buka</a>:<span className="text-slate-400">—</span>:<span className="text-slate-400">Tidak diunggah</span>}</div>)}</div></div>
  {selected.status!=='diterima'&&selected.status!=='ditolak'&&<div className="mt-4 space-y-3"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">Catatan Verifikasi / Perbaikan</span><textarea rows={3} value={note} onChange={e=>setNote(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-emerald-500" placeholder="Tuliskan berkas yang perlu diperbaiki atau catatan untuk orang tua."/></label><div className="grid grid-cols-1 gap-2 sm:grid-cols-3"><button disabled={busy} onClick={()=>void setStatus('perlu_perbaikan')} className="rounded-xl bg-orange-100 px-3 py-3 text-xs font-bold text-orange-800 disabled:opacity-50">Minta Perbaikan</button><button disabled={busy} onClick={()=>void setStatus('ditolak')} className="rounded-xl bg-rose-100 px-3 py-3 text-xs font-bold text-rose-800 disabled:opacity-50">Tolak Pendaftar</button><button disabled={busy} onClick={()=>void accept()} className="rounded-xl bg-emerald-700 px-3 py-3 text-xs font-bold text-white disabled:opacity-50">{busy?'Memproses…':'Terima & Masukkan Siswa'}</button></div></div>}
  {selected.status==='diterima'&&<div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">✓ Telah diterima. ID siswa master: {selected.accepted_student_id||'-'}. Status siswa master: menunggu penempatan kelas dan aktivasi.</div>}
  {selected.status==='ditolak'&&<div className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Pendaftaran ditolak. Catatan: {selected.catatan_verifikasi||'-'}</div>}
  {error&&<p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
  <div className="mt-5 flex justify-end"><button onClick={()=>setSelected(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600">Tutup</button></div>
  </div></div>}
 </div>;
};
const Stat=({title,count,icon}:{title:string;count:number;icon?:React.ReactNode})=><div className="rounded-2xl border border-emerald-100 bg-white p-3 shadow-sm"><div className="flex items-center justify-between text-emerald-700">{icon||<span/>}<span className="text-lg font-black">{count}</span></div><p className="mt-1 text-[10px] font-bold text-slate-500">{title}</p></div>;
