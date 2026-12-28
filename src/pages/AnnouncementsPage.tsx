import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Pencil, Archive, Send, X, CalendarDays, Users, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { publicSupabase, supabase } from '../lib/supabase';
import { useDialog } from '../components/common/DialogProvider';

type Audience = 'semua' | 'staf' | 'siswa' | 'report';
type Announcement = {
  id: string;
  judul: string;
  isi: string;
  kategori: string;
  sasaran: Audience[];
  status: 'draft' | 'terbit' | 'arsip';
  diterbitkan_pada: string | null;
  kedaluwarsa_pada: string | null;
  dibuat_pada: string;
};

const categoryLabels: Record<string, string> = {
  umum: 'Umum', akademik: 'Akademik', kegiatan: 'Kegiatan', ujian: 'Ujian', penting: 'Penting',
};
const audienceLabels: Record<Audience, string> = {
  semua: 'Semua SIMPATIK', staf: 'Guru/Pegawai', siswa: 'SIMPATIK for Students', report: 'SIMPATIK for Report',
};

export const AnnouncementsPage: React.FC<{ audience?: 'staf' | 'siswa' }> = ({ audience = 'staf' }) => {
  const { askConfirm } = useDialog();
  const { currentUser, firebaseUser } = useAuth();
  const canManage = ['super_admin', 'operator'].includes(currentUser?.role || '');
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    judul: '', isi: '', kategori: 'umum', sasaran: ['semua'] as Audience[],
    status: 'draft' as 'draft' | 'terbit', kedaluwarsa_pada: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    // Isolate student reads from any staff Supabase session in the same browser.
    const client = audience === 'siswa' ? publicSupabase : supabase;
    let query = client.from('pengumuman').select('*').order('dibuat_pada', { ascending: false });
    if (audience === 'siswa') {
      // RLS already limits this public client to 'semua' and 'siswa'. Avoid a duplicate array filter in the browser query.
      query = query.eq('status', 'terbit');
    } else if (!canManage) {
      query = query.overlaps('sasaran', ['semua', 'staf']).eq('status', 'terbit');
    }
    const { data, error: loadError } = await query;
    if (loadError) setError('Pengumuman belum dapat dimuat. ' + loadError.message);
    else setItems((data || []) as Announcement[]);
    setLoading(false);
  }, [audience, canManage]);

  useEffect(() => { void load(); }, [load]);

  // Student PWAs may stay open while staff publish a new announcement.
  // Refresh the list whenever the student returns to the app.
  useEffect(() => {
    if (audience !== 'siswa') return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [audience, load]);

  const openNew = () => {
    setEditing(null);
    setForm({ judul: '', isi: '', kategori: 'umum', sasaran: ['semua'], status: 'draft', kedaluwarsa_pada: '' });
    setFormOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setEditing(item);
    setForm({
      judul: item.judul, isi: item.isi, kategori: item.kategori,
      sasaran: item.sasaran, status: item.status === 'terbit' ? 'terbit' : 'draft',
      kedaluwarsa_pada: item.kedaluwarsa_pada ? item.kedaluwarsa_pada.slice(0, 10) : '',
    });
    setFormOpen(true);
  };

  const toggleAudience = (value: Audience) => {
    setForm(current => {
      const next: Audience[] = value === 'semua'
        ? ['semua']
        : current.sasaran.includes(value)
          ? current.sasaran.filter(item => item !== value)
          : [...current.sasaran.filter(item => item !== 'semua'), value];
      return { ...current, sasaran: next.length ? next : ['semua'] };
    });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManage || !form.judul.trim() || form.isi.trim().length < 10 || !form.sasaran.length) return;
    setSaving(true);
    setError('');
    const publishAt = form.status === 'terbit' ? (editing?.diterbitkan_pada || new Date().toISOString()) : null;
    const payload = {
      judul: form.judul.trim(), isi: form.isi.trim(), kategori: form.kategori,
      sasaran: form.sasaran, status: form.status, diterbitkan_pada: publishAt,
      kedaluwarsa_pada: form.kedaluwarsa_pada ? new Date(form.kedaluwarsa_pada + 'T23:59:59').toISOString() : null,
      diperbarui_pada: new Date().toISOString(),
      ...(!editing ? { dibuat_oleh: firebaseUser?.uid || null } : {}),
    };
    const result = editing
      ? await supabase.from('pengumuman').update(payload).eq('id', editing.id).select('id').maybeSingle()
      : await supabase.from('pengumuman').insert(payload).select('id').single();
    if (result.error) setError('Pengumuman gagal disimpan. ' + result.error.message);
    else {
      const publishedId = editing ? editing.id : result.data?.id;
      const shouldNotify = form.status === 'terbit' && (!editing || editing.status !== 'terbit');
      setFormOpen(false);
      await load();
      if (shouldNotify && publishedId) {
        const { data: notificationResult, error: notificationError } = await supabase.functions.invoke('send-push', {
          body: { announcement_id: publishedId },
        });
        if (notificationError || notificationResult?.error || notificationResult?.failed > 0) {
          setError('Pengumuman berhasil diterbitkan, tetapi sebagian notifikasi belum terkirim. ' +
            (notificationError?.message || notificationResult?.error || 'Periksa izin dan koneksi perangkat penerima.'));
        }
      }
    }
    setSaving(false);
  };

  const archive = async (item: Announcement) => {
    if (!canManage || !(await askConfirm('Arsipkan pengumuman ini?'))) return;
    const { error: archiveError } = await supabase.from('pengumuman')
      .update({ status: 'arsip', diperbarui_pada: new Date().toISOString() }).eq('id', item.id);
    if (archiveError) setError('Pengumuman gagal diarsipkan. ' + archiveError.message);
    else await load();
  };

  const remove = async (item: Announcement) => {
    if (!canManage || !(await askConfirm('Hapus pengumuman ini secara permanen?', { danger: true }))) return;
    const { error: deleteError } = await supabase.from('pengumuman').delete().eq('id', item.id);
    if (deleteError) setError('Pengumuman gagal dihapus. ' + deleteError.message);
    else await load();
  };

  const formatDate = (value: string | null) => value
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date(value))
    : 'Belum diterbitkan';

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm text-slate-500">{audience === 'siswa' ? 'Informasi resmi untuk peserta didik' : 'Informasi resmi sekolah untuk guru dan pegawai'}</p></div>
        {audience === 'siswa' && <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-[#D9EEE2] bg-white px-3 py-2 text-xs font-bold text-[#087F49] disabled:opacity-50" aria-label="Muat ulang pengumuman"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/> Muat ulang</button>}
        {canManage && audience !== 'siswa' && <button type="button" onClick={openNew} className="inline-flex items-center gap-2 rounded-xl bg-[#087F49] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#06683B]"><Plus size={17}/> Buat Pengumuman</button>}
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {loading ? <div className="rounded-2xl border border-[#D9EEE2] bg-white p-8 text-center text-sm text-slate-500">Memuat pengumuman…</div>
        : !items.length ? <div className="rounded-2xl border border-dashed border-[#CFE5D7] bg-white p-10 text-center"><Megaphone className="mx-auto text-[#0B8F4D]" size={32}/><h2 className="mt-3 font-bold text-slate-800">Belum ada pengumuman</h2><p className="mt-1 text-sm text-slate-500">Pengumuman yang diterbitkan akan muncul di sini.</p></div>
        : <div className="grid gap-3">{items.map(item => (
          <article key={item.id} className="rounded-2xl border border-[#D9EEE2] bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#E3F7EC] px-2.5 py-1 text-[10px] font-extrabold uppercase text-[#087F49]">{categoryLabels[item.kategori] || 'Umum'}</span>{canManage && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">{item.status === 'terbit' ? 'Terbit' : item.status === 'arsip' ? 'Arsip' : 'Draf'}</span>}</div>
              {canManage && audience !== 'siswa' && <div className="flex gap-1">
                {item.status !== 'arsip' && <>
                  <button type="button" onClick={() => openEdit(item)} aria-label="Edit pengumuman" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={16}/></button>
                  <button type="button" onClick={() => void archive(item)} aria-label="Arsipkan pengumuman" className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700"><Archive size={16}/></button>
                </>}
                <button type="button" onClick={() => void remove(item)} aria-label="Hapus pengumuman" className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={16}/></button>
              </div>}
            </div>
            <h2 className="mt-3 text-base font-extrabold text-slate-900">{item.judul}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.isi}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1.5"><CalendarDays size={13}/>{formatDate(item.diterbitkan_pada)}</span>{canManage && <span className="inline-flex items-center gap-1.5"><Users size={13}/>{item.sasaran.map(value => audienceLabels[value]).join(', ')}</span>}</div>
          </article>
        ))}</div>}

      {formOpen && canManage && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="announcement-form-title">
          <form onSubmit={save} className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-widest text-[#087F49]">SIMPATIK · INFORMASI SEKOLAH</p><h2 id="announcement-form-title" className="text-lg font-black text-slate-900">{editing ? 'Ubah Pengumuman' : 'Buat Pengumuman'}</h2></div><button type="button" onClick={() => setFormOpen(false)} aria-label="Tutup" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19}/></button></div>
            <div className="space-y-4">
              <label className="block text-sm font-bold text-slate-700">Judul<input required minLength={4} maxLength={160} value={form.judul} onChange={e => setForm(v => ({ ...v, judul: e.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-emerald-500" placeholder="Judul pengumuman"/></label>
              <label className="block text-sm font-bold text-slate-700">Isi Pengumuman<textarea required minLength={10} maxLength={10000} rows={6} value={form.isi} onChange={e => setForm(v => ({ ...v, isi: e.target.value }))} className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-emerald-500" placeholder="Tuliskan isi pengumuman…"/></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700">Kategori<select value={form.kategori} onChange={e => setForm(v => ({ ...v, kategori: e.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal"><option value="umum">Umum</option><option value="akademik">Akademik</option><option value="kegiatan">Kegiatan</option><option value="ujian">Ujian</option><option value="penting">Penting</option></select></label>
                <label className="block text-sm font-bold text-slate-700">Berlaku sampai (opsional)<input type="date" value={form.kedaluwarsa_pada} onChange={e => setForm(v => ({ ...v, kedaluwarsa_pada: e.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal"/></label>
              </div>
              <fieldset><legend className="mb-2 text-sm font-bold text-slate-700">Sasaran penerima</legend><div className="flex flex-wrap gap-2">{(['semua','siswa','report'] as Audience[]).map(value => <label key={value} className={'inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold '+(form.sasaran.includes(value) ? 'border-[#0B8F4D] bg-[#E3F7EC] text-[#087F49]' : 'border-slate-200 text-slate-500')}><input type="checkbox" checked={form.sasaran.includes(value)} onChange={() => toggleAudience(value)} className="accent-emerald-700"/>{audienceLabels[value]}</label>)}</div></fieldset>
              <label className="block text-sm font-bold text-slate-700">Status<select value={form.status} onChange={e => setForm(v => ({ ...v, status: e.target.value as 'draft' | 'terbit' }))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal"><option value="draft">Simpan sebagai draf</option><option value="terbit">Terbitkan sekarang</option></select></label>
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">Batal</button><button type="submit" disabled={saving || form.judul.trim().length < 4 || form.isi.trim().length < 10 || !form.sasaran.length} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F49] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{form.status === 'terbit' ? <Send size={16}/> : <Pencil size={16}/>} {saving ? 'Menyimpan…' : form.status === 'terbit' ? 'Terbitkan' : 'Simpan Draf'}</button></div>
          </form>
        </div>
      )}
    </div>
  );
};
