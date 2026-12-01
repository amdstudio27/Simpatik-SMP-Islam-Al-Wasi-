import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, FileUp, GraduationCap, Loader2, Send } from 'lucide-react';
import { supabase } from '../lib/supabase';

type DocumentKey = 'kartu-keluarga' | 'akta-kelahiran' | 'foto' | 'rapor';
type FormState = {
  tahun_ajaran: string; nama_lengkap: string; nisn: string; nik: string;
  jenis_kelamin: 'L' | 'P'; tempat_lahir: string; tanggal_lahir: string;
  agama: string; alamat: string; asal_sekolah: string;
  nama_ayah: string; pekerjaan_ayah: string; no_hp_ayah: string;
  nama_ibu: string; pekerjaan_ibu: string; no_hp_ibu: string;
  nama_wali: string; pekerjaan_wali: string; no_hp_wali: string;
  alamat_wali: string; email_pendaftar: string;
};
const initialForm: FormState = {
  tahun_ajaran: '2027/2028', nama_lengkap: '', nisn: '', nik: '',
  jenis_kelamin: 'L', tempat_lahir: '', tanggal_lahir: '', agama: 'Islam',
  alamat: '', asal_sekolah: '', nama_ayah: '', pekerjaan_ayah: '', no_hp_ayah: '',
  nama_ibu: '', pekerjaan_ibu: '', no_hp_ibu: '', nama_wali: '', pekerjaan_wali: '',
  no_hp_wali: '', alamat_wali: '', email_pendaftar: '',
};
const docLabels: Record<DocumentKey, string> = {
  'kartu-keluarga': 'Kartu Keluarga', 'akta-kelahiran': 'Akta Kelahiran',
  foto: 'Pas Foto', rapor: 'Rapor (opsional)',
};
const allowedTypes = ['image/jpeg','image/png','image/webp','application/pdf'];
const MAX_SIZE = 8 * 1024 * 1024;
const cleanName = (value: string) => value.trim().replace(/\s+/g,' ').toLocaleUpperCase('id-ID');
const Field = ({label,required,children}: {label:string;required?:boolean;children:React.ReactNode}) => <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{required && <span className="ml-1 text-rose-500">*</span>}</span>{children}</label>;
const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
const Section = ({title,children}: {title:string;children:React.ReactNode}) => <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-4 text-base font-extrabold text-slate-800">{title}</h2><div className="grid gap-4 sm:grid-cols-2">{children}</div></section>;

export const SpmbPublicPage: React.FC = () => {
  const [form,setForm] = useState<FormState>(initialForm);
  const [files,setFiles] = useState<Record<DocumentKey,File|null>>({'kartu-keluarga':null,'akta-kelahiran':null,foto:null,rapor:null});
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');
  const update = (key:keyof FormState,value:string) => setForm(previous=>({...previous,[key]:value}));
  const setFile = (key:DocumentKey,file:File|null) => setFiles(previous=>({...previous,[key]:file}));
  const submit = async (event:React.FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (form.nama_lengkap.trim().length<3 || !form.asal_sekolah.trim() || !form.alamat.trim() || !form.tanggal_lahir) {
      setError('Lengkapi nama, asal sekolah, alamat, dan tanggal lahir terlebih dahulu.'); return;
    }
    if (!form.no_hp_ayah.trim() && !form.no_hp_ibu.trim() && !form.no_hp_wali.trim()) {\n      setError('Masukkan minimal satu nomor HP orang tua atau wali.'); return;\n    }\n    if (!files['kartu-keluarga'] || !files['akta-kelahiran'] || !files.foto) {
      setError('Unggah Kartu Keluarga, Akta Kelahiran, dan Pas Foto.'); return;
    }
    const allFiles=Object.entries(files).filter((entry):entry is [DocumentKey,File]=>Boolean(entry[1]));
    for (const [,file] of allFiles) {
      if (!allowedTypes.includes(file.type)) { setError('Berkas harus berupa JPG, PNG, WEBP, atau PDF.'); return; }
      if (file.size>MAX_SIZE) { setError('Setiap berkas maksimal 8 MB.'); return; }
    }
    setSaving(true);
    try {
      const key=crypto.randomUUID();
      const paths:Record<string,string>={};
      for (const [docKey,file] of allFiles) {
        const ext=(file.name.split('.').pop()||'jpg').toLowerCase();
        const path=`${key}/${docKey}.${ext}`;
        const {error:uploadError}=await supabase.storage.from('spmb-berkas').upload(path,file,{contentType:file.type});
        if (uploadError) throw new Error(`Unggah ${docLabels[docKey]} gagal: ${uploadError.message}`);
        paths[docKey]=path;
      }
      const payload={...form,nama_lengkap:cleanName(form.nama_lengkap),nisn:form.nisn.trim()||null,nik:form.nik.trim()||null,
        tempat_lahir:form.tempat_lahir.trim()||null,tanggal_lahir:form.tanggal_lahir||null,alamat:form.alamat.trim(),
        asal_sekolah:form.asal_sekolah.trim(),agama:form.agama||'Islam',email_pendaftar:form.email_pendaftar.trim()||null,
        nama_ayah:form.nama_ayah.trim()||null,pekerjaan_ayah:form.pekerjaan_ayah.trim()||null,no_hp_ayah:form.no_hp_ayah.trim()||null,
        nama_ibu:form.nama_ibu.trim()||null,pekerjaan_ibu:form.pekerjaan_ibu.trim()||null,no_hp_ibu:form.no_hp_ibu.trim()||null,
        nama_wali:form.nama_wali.trim()||null,pekerjaan_wali:form.pekerjaan_wali.trim()||null,no_hp_wali:form.no_hp_wali.trim()||null,
        alamat_wali:form.alamat_wali.trim()||null,submission_key:key,berkas:paths};
      const {data:registrationNumber,error:submitError}=await supabase.rpc('spmb_submit_pendaftaran',{p_data:payload});
      if (submitError) throw submitError;
      setSuccess('Pendaftaran berhasil dikirim. Nomor pendaftaran Anda: ' + String(registrationNumber || 'SPMB').toUpperCase());
      setForm(initialForm); setFiles({'kartu-keluarga':null,'akta-kelahiran':null,foto:null,rapor:null});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pendaftaran belum berhasil. Silakan coba lagi.');
    } finally { setSaving(false); }
  };
  const back=()=>{ if (window.history.length>1) window.history.back(); else window.location.href=window.location.pathname; };
  if (success) return <main className="min-h-screen bg-[#F3FAF6] px-4 py-10"><div className="mx-auto max-w-xl rounded-3xl border border-emerald-100 bg-white p-7 text-center shadow-sm"><CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600"/><h1 className="mt-4 text-2xl font-black text-slate-900">Pendaftaran Terkirim</h1><p className="mt-3 text-sm leading-6 text-slate-600">{success}</p><p className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">Tahap berikutnya: sekolah melakukan verifikasi. Jika ada berkas atau data yang perlu diperbaiki, sekolah akan menghubungi orang tua/wali.</p><button onClick={()=>setSuccess('')} className="mt-5 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white">Kembali ke formulir</button></div></main>;
  return <main className="min-h-screen bg-[#F3FAF6] pb-10">
    <header className="bg-gradient-to-br from-[#064E3B] via-[#087F49] to-[#0D9B64] px-4 py-7 text-white sm:px-6"><div className="mx-auto max-w-3xl"><button type="button" onClick={back} className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/30 px-3 py-2 text-xs font-bold text-white/90"><ArrowLeft size={16}/> Kembali</button><div className="flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15"><GraduationCap size={26}/></div><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-100">SMP Islam Al-Wasi’ · Maros</p><h1 className="text-2xl font-black sm:text-3xl">SPMB SIMPATIK</h1></div></div><p className="mt-3 max-w-xl text-sm leading-6 text-emerald-50">Sistem Penerimaan Murid Baru. Isi formulir dengan data yang benar dan unggah berkas yang diminta. Tidak perlu membuat akun.</p></div></header>
    <form onSubmit={submit} className="mx-auto mt-5 max-w-3xl space-y-4 px-4 sm:px-6">
      <div className="rounded-2xl border border-emerald-100 bg-white p-4 text-sm leading-6 text-slate-600"><strong className="text-slate-800">Petunjuk:</strong> Tanda * wajib diisi. Pastikan nomor telepon orang tua/wali aktif agar sekolah dapat menghubungi keluarga.</div>
      <Section title="Data Calon Siswa">
        <Field label="Tahun Ajaran" required><select value={form.tahun_ajaran} onChange={e=>update('tahun_ajaran',e.target.value)} className={inputClass}><option>2027/2028</option><option>2028/2029</option><option>2029/2030</option></select></Field>
        <Field label="Nama Lengkap" required><input autoComplete="name" value={form.nama_lengkap} onChange={e=>update('nama_lengkap',e.target.value)} className={inputClass} required placeholder="Nama sesuai dokumen"/></Field>
        <Field label="NISN (jika sudah ada)"><input value={form.nisn} onChange={e=>update('nisn',e.target.value)} className={inputClass} inputMode="numeric" placeholder="NISN"/></Field>
        <Field label="NIK (opsional)"><input value={form.nik} onChange={e=>update('nik',e.target.value)} className={inputClass} inputMode="numeric" placeholder="Nomor Induk Kependudukan"/></Field>
        <Field label="Jenis Kelamin" required><select value={form.jenis_kelamin} onChange={e=>update('jenis_kelamin',e.target.value as 'L'|'P')} className={inputClass}><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></Field>
        <Field label="Agama"><select value={form.agama} onChange={e=>update('agama',e.target.value)} className={inputClass}><option>Islam</option><option>Kristen</option><option>Katolik</option><option>Hindu</option><option>Buddha</option><option>Konghucu</option><option>Lainnya</option></select></Field>
        <Field label="Tempat Lahir"><input value={form.tempat_lahir} onChange={e=>update('tempat_lahir',e.target.value)} className={inputClass}/></Field>
        <Field label="Tanggal Lahir" required><input type="date" value={form.tanggal_lahir} onChange={e=>update('tanggal_lahir',e.target.value)} className={inputClass} required/></Field>
        <div className="sm:col-span-2"><Field label="Alamat Lengkap" required><textarea value={form.alamat} onChange={e=>update('alamat',e.target.value)} className={inputClass} rows={3} required placeholder="Alamat tempat tinggal saat ini"/></Field></div>
        <Field label="Asal Sekolah" required><input value={form.asal_sekolah} onChange={e=>update('asal_sekolah',e.target.value)} className={inputClass} required placeholder="SD/MI asal"/></Field>
        <Field label="Email Orang Tua (opsional)"><input type="email" value={form.email_pendaftar} onChange={e=>update('email_pendaftar',e.target.value)} className={inputClass} placeholder="email@example.com"/></Field>
      </Section>
      <Section title="Data Orang Tua / Wali">
        <Field label="Nama Ayah"><input value={form.nama_ayah} onChange={e=>update('nama_ayah',e.target.value)} className={inputClass}/></Field><Field label="Pekerjaan Ayah"><input value={form.pekerjaan_ayah} onChange={e=>update('pekerjaan_ayah',e.target.value)} className={inputClass}/></Field><Field label="No. HP Ayah"><input value={form.no_hp_ayah} onChange={e=>update('no_hp_ayah',e.target.value)} className={inputClass} inputMode="tel"/></Field>
        <Field label="Nama Ibu"><input value={form.nama_ibu} onChange={e=>update('nama_ibu',e.target.value)} className={inputClass}/></Field><Field label="Pekerjaan Ibu"><input value={form.pekerjaan_ibu} onChange={e=>update('pekerjaan_ibu',e.target.value)} className={inputClass}/></Field><Field label="No. HP Ibu"><input value={form.no_hp_ibu} onChange={e=>update('no_hp_ibu',e.target.value)} className={inputClass} inputMode="tel"/></Field>
        <Field label="Nama Wali (jika ada)"><input value={form.nama_wali} onChange={e=>update('nama_wali',e.target.value)} className={inputClass}/></Field><Field label="Pekerjaan Wali"><input value={form.pekerjaan_wali} onChange={e=>update('pekerjaan_wali',e.target.value)} className={inputClass}/></Field><Field label="No. HP Wali"><input value={form.no_hp_wali} onChange={e=>update('no_hp_wali',e.target.value)} className={inputClass} inputMode="tel"/></Field>
        <div className="sm:col-span-2"><Field label="Alamat Wali (jika berbeda)"><textarea value={form.alamat_wali} onChange={e=>update('alamat_wali',e.target.value)} className={inputClass} rows={2}/></Field></div>
      </Section>
      <Section title="Unggah Dokumen"><p className="sm:col-span-2 -mt-2 text-xs leading-5 text-slate-500">Format JPG, PNG, WEBP atau PDF · Maksimal 8 MB per berkas. Berkas hanya dapat dilihat petugas sekolah.</p>{(['kartu-keluarga','akta-kelahiran','foto','rapor'] as DocumentKey[]).map(key=><Field key={key} label={docLabels[key]} required={key!=='rapor'}><span className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm"><FileUp size={17} className="shrink-0 text-emerald-700"/><span className="min-w-0 flex-1 truncate">{files[key]?.name||'Pilih berkas…'}</span><input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={e=>setFile(key,e.target.files?.[0]||null)} className="sr-only"/></span></Field>)}</Section>
      {error && <p role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60">{saving?<><Loader2 className="animate-spin" size={18}/>Mengirim data…</>:<><Send size={18}/>Kirim Pendaftaran</>}</button>
      <p className="pb-2 text-center text-xs leading-5 text-slate-500">Data pendaftaran digunakan oleh SMP Islam Al-Wasi’ untuk proses penerimaan murid baru dan verifikasi administrasi.</p>
    </form>
  </main>;
};
