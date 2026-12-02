import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, GraduationCap, Loader2, Send } from 'lucide-react';
import { supabase } from '../lib/supabase';

type FormState = {
  nama_lengkap: string;
  nisn: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  jenis_kelamin: 'L' | 'P';
  agama: string;
  nama_ayah: string;
  nama_ibu: string;
};

const initialForm: FormState = {
  nama_lengkap: '', nisn: '', tempat_lahir: '', tanggal_lahir: '',
  jenis_kelamin: 'L', agama: 'Islam', nama_ayah: '', nama_ibu: '',
};
const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
const Field = ({label,children}: {label:string;children:React.ReactNode}) => <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}<span className="ml-1 text-rose-500">*</span></span>{children}</label>;
const cleanName = (value: string) => value.trim().replace(/\s+/g,' ').toLocaleUpperCase('id-ID');

export const SpmbPublicPage: React.FC = () => {
  const [form,setForm] = useState<FormState>(initialForm);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');
  const update = (key:keyof FormState,value:string) => setForm(previous=>({...previous,[key]:value}));

  const submit = async (event:React.FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (form.nama_lengkap.trim().length < 3) { setError('Nama lengkap minimal 3 karakter.'); return; }
    if (!form.nisn.trim()) { setError('NISN wajib diisi.'); return; }
    if (!form.tempat_lahir.trim() || !form.tanggal_lahir) { setError('Tempat dan tanggal lahir wajib diisi.'); return; }
    if (!form.agama.trim() || !form.nama_ayah.trim() || !form.nama_ibu.trim()) { setError('Agama serta nama ayah dan ibu wajib diisi.'); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        tahun_ajaran: '2027/2028',
        nama_lengkap: cleanName(form.nama_lengkap),
        nisn: form.nisn.trim(),
        tempat_lahir: form.tempat_lahir.trim(),
        tanggal_lahir: form.tanggal_lahir,
        agama: form.agama.trim(),
        nama_ayah: cleanName(form.nama_ayah),
        nama_ibu: cleanName(form.nama_ibu),
        submission_key: crypto.randomUUID(),
      };
      const {data:registrationNumber,error:submitError} = await supabase.rpc('spmb_submit_pendaftaran',{p_data:payload});
      if (submitError) throw submitError;
      setSuccess('Pendaftaran berhasil dikirim. Nomor pendaftaran Anda: ' + String(registrationNumber || 'SPMB').toUpperCase());
      setForm(initialForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pendaftaran belum berhasil. Silakan coba lagi.');
    } finally { setSaving(false); }
  };

  const back = () => { if (window.history.length > 1) window.history.back(); else window.location.href = window.location.pathname; };
  if (success) return <main className="min-h-screen bg-[#F3FAF6] px-4 py-10"><div className="mx-auto max-w-xl rounded-3xl border border-emerald-100 bg-white p-7 text-center shadow-sm"><CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600"/><h1 className="mt-4 text-2xl font-black text-slate-900">Pendaftaran Terkirim</h1><p className="mt-3 text-sm leading-6 text-slate-600">{success}</p><p className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">Sekolah akan melakukan verifikasi data. Simpan nomor pendaftaran untuk keperluan konfirmasi.</p><button onClick={()=>setSuccess('')} className="mt-5 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white">Kembali ke formulir</button></div></main>;

  return <main className="min-h-screen bg-[#F3FAF6] pb-10">
    <header className="bg-gradient-to-br from-[#064E3B] via-[#087F49] to-[#0D9B64] px-4 py-8 text-white sm:px-6"><div className="mx-auto max-w-2xl"><button type="button" onClick={back} className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/30 px-3 py-2 text-xs font-bold text-white/90"><ArrowLeft size={16}/> Kembali</button><div className="flex flex-col items-center text-center"><div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-white p-2 shadow-lg ring-4 ring-white/20 sm:h-28 sm:w-28"><img src="/logo-alwasi.png" alt="Logo SMP Islam Al-Wasi’" className="h-full w-full rounded-full object-contain"/></div><h1 className="text-2xl font-black uppercase leading-tight tracking-wide sm:text-3xl">SPMB SMP ISLAM AL-WASI'</h1><p className="mt-2 text-sm font-semibold text-emerald-100 sm:text-base">Sistem Pendaftaran Murid Baru SMP Islam Al-Wasi'</p><p className="mt-1 text-xs font-medium tracking-wide text-emerald-100/90">Maros · Tahun Ajaran 2027/2028</p></div><p className="mx-auto mt-5 max-w-xl text-center text-sm leading-6 text-emerald-50">Selamat datang di halaman pendaftaran murid baru. Silakan lengkapi identitas calon murid dengan benar untuk mengikuti proses penerimaan di SMP Islam Al-Wasi'.</p></div></header>
    <form onSubmit={submit} className="mx-auto mt-5 max-w-2xl space-y-4 px-4 sm:px-6">
      <div className="rounded-2xl border border-emerald-100 bg-white p-4 text-sm leading-6 text-slate-600"><strong className="text-slate-800">Petunjuk:</strong> Semua kolom wajib diisi. Pastikan NISN dan identitas sesuai data yang dimiliki.</div>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-4 text-base font-extrabold text-slate-800">Identitas Calon Murid</h2><div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Nama Lengkap"><input autoComplete="name" value={form.nama_lengkap} onChange={e=>update('nama_lengkap',e.target.value)} className={inputClass} required maxLength={120} placeholder="Nama sesuai identitas"/></Field></div>
        <Field label="NISN"><input value={form.nisn} onChange={e=>update('nisn',e.target.value)} className={inputClass} required inputMode="numeric" maxLength={32} placeholder="Masukkan NISN"/></Field>
        <Field label="Jenis Kelamin"><select value={form.jenis_kelamin} onChange={e=>update('jenis_kelamin',e.target.value as 'L'|'P')} className={inputClass} required><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></Field>
        <Field label="Tempat Lahir"><input value={form.tempat_lahir} onChange={e=>update('tempat_lahir',e.target.value)} className={inputClass} required maxLength={100} placeholder="Kota/kabupaten kelahiran"/></Field>
        <Field label="Tanggal Lahir"><input type="date" value={form.tanggal_lahir} onChange={e=>update('tanggal_lahir',e.target.value)} className={inputClass} required max={new Date().toISOString().slice(0,10)}/></Field>
        <Field label="Agama"><select value={form.agama} onChange={e=>update('agama',e.target.value)} className={inputClass} required><option>Islam</option><option>Kristen</option><option>Katolik</option><option>Hindu</option><option>Buddha</option><option>Konghucu</option><option>Lainnya</option></select></Field>
        <Field label="Nama Ayah"><input value={form.nama_ayah} onChange={e=>update('nama_ayah',e.target.value)} className={inputClass} required maxLength={120} placeholder="Nama lengkap ayah"/></Field>
        <Field label="Nama Ibu"><input value={form.nama_ibu} onChange={e=>update('nama_ibu',e.target.value)} className={inputClass} required maxLength={120} placeholder="Nama lengkap ibu"/></Field>
      </div></section>
      {error && <p role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60">{saving?<><Loader2 className="animate-spin" size={18}/>Mengirim data…</>:<><Send size={18}/>Kirim Pendaftaran</>}</button>
      <p className="pb-2 text-center text-xs leading-5 text-slate-500">Data digunakan oleh SMP Islam Al-Wasi’ untuk proses penerimaan murid baru.</p>
    </form>
  </main>;
};
