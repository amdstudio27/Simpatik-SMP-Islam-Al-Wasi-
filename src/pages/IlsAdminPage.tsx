import React, { useEffect, useState } from 'react';
import { Archive, BookOpen, CheckCircle2, FileAudio, FileVideo, LoaderCircle, Pencil, Plus, Save, UploadCloud } from 'lucide-react';
import { supabase } from '../lib/supabase';

type IlsCategory = 'dzikir' | 'taharah' | 'bacaan_salat' | 'doa';
type IlsStatus = 'draft' | 'terbit' | 'arsip';
type IlsMaterial = {
  id: string;
  kategori: IlsCategory;
  judul: string;
  ringkasan: string;
  isi_arab: string;
  isi_latin: string;
  terjemahan: string;
  penjelasan: string;
  audio_path: string | null;
  video_path: string | null;
  video_url: string | null;
  urutan: number;
  status: IlsStatus;
  dibuat_pada: string;
};
type IlsForm = {
  kategori: IlsCategory;
  judul: string;
  ringkasan: string;
  isi_arab: string;
  isi_latin: string;
  terjemahan: string;
  penjelasan: string;
  video_url: string;
  urutan: string;
  status: IlsStatus;
};

const emptyForm: IlsForm = {
  kategori: 'dzikir', judul: '', ringkasan: '', isi_arab: '', isi_latin: '',
  terjemahan: '', penjelasan: '', video_url: '', urutan: '1', status: 'draft',
};
const categoryOptions: { value: IlsCategory; label: string }[] = [
  { value: 'dzikir', label: 'Dzikir' },
  { value: 'taharah', label: 'Taharah' },
  { value: 'bacaan_salat', label: 'Bacaan Salat' },
  { value: 'doa', label: 'Doa' },
];

function mediaPath(kind: 'audio' | 'video', file: File): string {
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || (kind === 'audio' ? 'mp3' : 'mp4');
  return `${kind}/${crypto.randomUUID()}.${extension}`;
}

export const IlsAdminPage: React.FC = () => {
  const [materials, setMaterials] = useState<IlsMaterial[]>([]);
  const [form, setForm] = useState<IlsForm>(emptyForm);
  const [editing, setEditing] = useState<IlsMaterial | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadMaterials = async () => {
    setLoading(true);
    const { data, error: queryError } = await supabase.from('ils_materi').select('*').order('kategori').order('urutan');
    if (queryError) setError(queryError.message);
    else setMaterials((data || []) as IlsMaterial[]);
    setLoading(false);
  };

  useEffect(() => { void loadMaterials(); }, []);

  const setField = <K extends keyof IlsForm>(key: K, value: IlsForm[K]) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const startEdit = (item: IlsMaterial) => {
    setEditing(item);
    setForm({
      kategori: item.kategori,
      judul: item.judul,
      ringkasan: item.ringkasan || '',
      isi_arab: item.isi_arab || '',
      isi_latin: item.isi_latin || '',
      terjemahan: item.terjemahan || '',
      penjelasan: item.penjelasan || '',
      video_url: item.video_url || '',
      urutan: String(item.urutan),
      status: item.status,
    });
    setAudioFile(null);
    setVideoFile(null);
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditing(null);
    setForm(emptyForm);
    setAudioFile(null);
    setVideoFile(null);
    setMessage('');
    setError('');
  };

  const uploadFile = async (kind: 'audio' | 'video', file: File): Promise<string> => {
    const path = mediaPath(kind, file);
    const { error: uploadError } = await supabase.storage.from('ils-media').upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploadError) throw uploadError;
    return path;
  };

  const saveMaterial = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    const uploadedPaths: string[] = [];
    try {
      if (form.video_url.trim() && !/^https:\/\//i.test(form.video_url.trim())) {
        throw new Error('Tautan video eksternal harus menggunakan HTTPS.');
      }
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw userError || new Error('Sesi admin tidak ditemukan.');
      let audioPath = editing?.audio_path || null;
      let videoPath = editing?.video_path || null;
      if (audioFile) {
        audioPath = await uploadFile('audio', audioFile);
        uploadedPaths.push(audioPath);
      }
      if (videoFile) {
        videoPath = await uploadFile('video', videoFile);
        uploadedPaths.push(videoPath);
      }
      const videoUrl = videoFile ? null : (form.video_url.trim() || null);
      if (videoUrl) videoPath = null;
      const payload = {
        kategori: form.kategori,
        judul: form.judul.trim(),
        ringkasan: form.ringkasan.trim(),
        isi_arab: form.isi_arab.trim(),
        isi_latin: form.isi_latin.trim(),
        terjemahan: form.terjemahan.trim(),
        penjelasan: form.penjelasan.trim(),
        audio_path: audioPath,
        video_path: videoPath,
        video_url: videoUrl,
        urutan: Math.max(1, Number.parseInt(form.urutan, 10) || 1),
        status: form.status,
        diperbarui_pada: new Date().toISOString(),
      };
      const result = editing
        ? await supabase.from('ils_materi').update(payload).eq('id', editing.id).select('id').maybeSingle()
        : await supabase.from('ils_materi').insert({ ...payload, dibuat_oleh: userData.user.id }).select('id').maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw new Error('Materi tidak tersimpan. Periksa hak akses admin.');
      const oldPaths = [editing?.audio_path, editing?.video_path].filter((path): path is string => Boolean(path));
      const currentPaths = [audioPath, videoPath].filter((path): path is string => Boolean(path));
      const obsoletePaths = oldPaths.filter(path => !currentPaths.includes(path));
      if (obsoletePaths.length) {
        const { error: removeError } = await supabase.storage.from('ils-media').remove(obsoletePaths);
        if (removeError) console.warn('Media lama belum dapat dibersihkan:', removeError);
      }
      setMessage('Materi berhasil disimpan.');
      resetForm();
      await loadMaterials();
    } catch (saveError) {
      if (uploadedPaths.length) await supabase.storage.from('ils-media').remove(uploadedPaths);
      setError(saveError instanceof Error ? saveError.message : 'Materi gagal disimpan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-5">
      <section className="rounded-2xl border border-[#D9EEE2] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h2 className="text-lg font-extrabold text-slate-800">{editing ? 'Edit Materi ILS' : 'Tambah Materi ILS'}</h2><p className="mt-1 text-xs text-slate-500">Materi yang diterbitkan akan tampil di SIMPATIK for Students.</p></div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><BookOpen size={22}/></span>
        </div>
        {message && <p role="status" className="mb-3 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{message}</p>}
        {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
        <form onSubmit={saveMaterial} className="grid gap-3">
          <label className="grid gap-1 text-xs font-bold text-slate-600">Kategori<select value={form.kategori} onChange={event => setField('kategori', event.target.value as IlsCategory)} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-semibold text-slate-800">{categoryOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label className="grid gap-1 text-xs font-bold text-slate-600">Judul materi<input required minLength={3} maxLength={180} value={form.judul} onChange={event => setField('judul', event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium text-slate-800" placeholder="Contoh: Dzikir setelah salat"/></label>
          <label className="grid gap-1 text-xs font-bold text-slate-600">Ringkasan<textarea rows={2} maxLength={500} value={form.ringkasan} onChange={event => setField('ringkasan', event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800" placeholder="Deskripsi singkat materi"/></label>
          <label className="grid gap-1 text-xs font-bold text-slate-600">Bacaan Arab<textarea rows={3} dir="rtl" value={form.isi_arab} onChange={event => setField('isi_arab', event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3 text-lg leading-8 text-slate-800" placeholder="Masukkan teks Arab jika diperlukan"/></label>
          <label className="grid gap-1 text-xs font-bold text-slate-600">Tulisan Latin<textarea rows={2} value={form.isi_latin} onChange={event => setField('isi_latin', event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800" placeholder="Transliterasi bacaan"/></label>
          <label className="grid gap-1 text-xs font-bold text-slate-600">Terjemahan<textarea rows={2} value={form.terjemahan} onChange={event => setField('terjemahan', event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800" placeholder="Arti atau terjemahan"/></label>
          <label className="grid gap-1 text-xs font-bold text-slate-600">Penjelasan<textarea rows={3} value={form.penjelasan} onChange={event => setField('penjelasan', event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800" placeholder="Penjelasan atau panduan praktik (opsional)"/></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-bold text-slate-600"><span className="flex items-center gap-2"><FileAudio size={16}/> Audio (MP3, MP4 audio, WAV, OGG)</span><input type="file" accept="audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/ogg,audio/webm" onChange={event => setAudioFile(event.target.files?.[0] || null)} className="w-full rounded-xl border border-slate-200 p-2 text-xs"/></label>
            <label className="grid gap-1 text-xs font-bold text-slate-600"><span className="flex items-center gap-2"><FileVideo size={16}/> Video (MP4 atau WebM)</span><input type="file" accept="video/mp4,video/webm" onChange={event => { setVideoFile(event.target.files?.[0] || null); if (event.target.files?.[0]) setField('video_url', ''); }} className="w-full rounded-xl border border-slate-200 p-2 text-xs"/></label>
          </div>
          <label className="grid gap-1 text-xs font-bold text-slate-600">Atau tautan video eksternal (HTTPS)<input type="url" value={form.video_url} onChange={event => { setField('video_url', event.target.value); if (event.target.value) setVideoFile(null); }} placeholder="https://..." className="rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800"/></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-xs font-bold text-slate-600">Urutan rekomendasi<input type="number" min="1" step="1" value={form.urutan} onChange={event => setField('urutan', event.target.value)} className="rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800"/></label>
            <label className="grid gap-1 text-xs font-bold text-slate-600">Status<select value={form.status} onChange={event => setField('status', event.target.value as IlsStatus)} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800"><option value="draft">Draft</option><option value="terbit">Terbit</option><option value="arsip">Arsip</option></select></label>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="submit" disabled={saving} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60">{saving ? <LoaderCircle size={17} className="animate-spin"/> : <Save size={17}/>} {saving ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Simpan Materi'}</button>
            {editing && <button type="button" onClick={resetForm} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600">Batal</button>}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-[#D9EEE2] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-extrabold text-slate-800">Daftar Materi</h2><span className="text-xs text-slate-500">{materials.length} materi</span></div>
        {loading ? <div className="flex items-center gap-2 py-8 text-sm text-slate-500"><LoaderCircle size={17} className="animate-spin"/> Memuat materi…</div> : materials.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Belum ada materi ILS.</p> : <div className="grid gap-2">{materials.map(item => <article key={item.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800">{item.judul}</p><p className="mt-1 text-xs text-slate-500">{categoryOptions.find(option => option.value === item.kategori)?.label} · Urutan {item.urutan}</p><span className={'mt-2 inline-flex rounded-full px-2 py-1 text-[10px] font-bold '+(item.status === 'terbit' ? 'bg-emerald-50 text-emerald-700' : item.status === 'arsip' ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-700')}>{item.status === 'terbit' ? 'Terbit' : item.status === 'arsip' ? 'Arsip' : 'Draft'}</span></div><button type="button" onClick={() => startEdit(item)} aria-label={'Edit '+item.judul} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D9EEE2] text-[#087F49]"><Pencil size={17}/></button></article>)}</div>}
      </section>
    </div>
  );
};
