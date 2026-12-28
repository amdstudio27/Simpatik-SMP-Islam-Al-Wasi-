import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ClipboardList, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../components/common/DialogProvider';

type NoteRow = {
  id: string; judul: string; tanggal: string; agenda: string; pembahasan: string;
  keputusan: string; tindak_lanjut: string; dibuat_oleh: string; nama_pembuat: string;
  dibuat_pada: string; diperbarui_pada: string;
};
type NoteDraft = Pick<NoteRow, 'judul'|'tanggal'|'agenda'|'pembahasan'|'keputusan'|'tindak_lanjut'>;
const emptyDraft = (): NoteDraft => ({
  judul: '', tanggal: new Date().toLocaleDateString('en-CA'), agenda: '',
  pembahasan: '', keputusan: '', tindak_lanjut: '',
});
const dateLabel = (value: string) => new Date(value + 'T00:00:00').toLocaleDateString('id-ID', {
  day: 'numeric', month: 'long', year: 'numeric',
});

export const CatatanBersamaPage: React.FC = () => {
  const { askConfirm } = useDialog();
  const { currentUser } = useAuth();
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<NoteDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: loadError } = await supabase.from('catatan_bersama')
      .select('id,judul,tanggal,agenda,pembahasan,keputusan,tindak_lanjut,dibuat_oleh,nama_pembuat,dibuat_pada,diperbarui_pada')
      .order('tanggal', { ascending: false }).order('dibuat_pada', { ascending: false });
    if (loadError) setError('Catatan belum dapat dimuat: ' + loadError.message);
    else setNotes((data || []) as NoteRow[]);
    setLoading(false);
  }, []);

  useEffect(() => { void loadNotes(); }, [loadNotes]);

  const isAdmin = currentUser?.role === 'super_admin';
  const canManage = (note: NoteRow) => note.dibuat_oleh === currentUser?.uid || isAdmin;
  const visibleNotes = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('id-ID');
    if (!term) return notes;
    return notes.filter(note => [note.judul, note.agenda, note.pembahasan, note.keputusan, note.tindak_lanjut, note.nama_pembuat]
      .some(value => (value || '').toLocaleLowerCase('id-ID').includes(term)));
  }, [notes, query]);

  const startCreate = () => { setDraft(emptyDraft()); setEditingId(null); setFormOpen(true); setError(''); };
  const startEdit = (note: NoteRow) => {
    setDraft({ judul: note.judul, tanggal: note.tanggal, agenda: note.agenda || '', pembahasan: note.pembahasan || '', keputusan: note.keputusan || '', tindak_lanjut: note.tindak_lanjut || '' });
    setEditingId(note.id); setFormOpen(true); setError('');
  };
  const saveNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!currentUser?.uid) { setError('Sesi akun tidak ditemukan. Silakan masuk kembali.'); return; }
    if (draft.judul.trim().length < 3) { setError('Judul minimal 3 karakter.'); return; }
    setSaving(true); setError('');
    const payload = { ...draft, judul: draft.judul.trim(), agenda: draft.agenda.trim(), pembahasan: draft.pembahasan.trim(), keputusan: draft.keputusan.trim(), tindak_lanjut: draft.tindak_lanjut.trim(), diperbarui_pada: new Date().toISOString() };
    const result = editingId
      ? await supabase.from('catatan_bersama').update(payload).eq('id', editingId).select('id').maybeSingle()
      : await supabase.from('catatan_bersama').insert({ ...payload, dibuat_oleh: currentUser.uid, nama_pembuat: currentUser.fullName || currentUser.displayName || 'Guru' }).select('id').single();
    if (result.error) setError('Catatan gagal disimpan: ' + result.error.message);
    else if (!result.data) setError('Perubahan tidak tersimpan. Pastikan Anda pembuat catatan atau admin.');
    else { setFormOpen(false); setEditingId(null); await loadNotes(); }
    setSaving(false);
  };

  const deleteNote = async (note: NoteRow) => {
    if (!(await askConfirm('Hapus catatan "' + note.judul + '"?', { danger: true }))) return;
    const { data, error: deleteError } = await supabase.from('catatan_bersama').delete().eq('id', note.id).select('id');
    if (deleteError) setError('Catatan gagal dihapus: ' + deleteError.message);
    else if (!data?.length) setError('Catatan tidak terhapus. Hanya pembuat atau admin yang dapat menghapusnya.');
    else await loadNotes();
  };

  const field = (label: string, key: keyof NoteDraft, rows = 3) => (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span>
      <textarea rows={rows} value={draft[key]} onChange={event => setDraft(old => ({ ...old, [key]: event.target.value }))} className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
    </label>
  );

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="text-lg font-extrabold text-slate-800">Ruang Catatan Bersama</h2><p className="mt-1 text-sm text-slate-500">Catatan rapat, agenda, pembahasan, keputusan, dan tindak lanjut seluruh guru.</p></div>
        <button type="button" onClick={startCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#06683c]"><Plus size={17}/> Buat Catatan</button>
      </div>

      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"/>
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari judul, agenda, keputusan, atau isi catatan..." className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"/>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {formOpen && <form onSubmit={saveNote} className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-slate-800">{editingId ? 'Edit Catatan' : 'Catatan Baru'}</h3><button type="button" onClick={() => setFormOpen(false)} aria-label="Tutup formulir" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Judul Catatan</span><input required minLength={3} maxLength={180} value={draft.judul} onChange={event => setDraft(old => ({ ...old, judul: event.target.value }))} className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"/></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Tanggal</span><input required type="date" value={draft.tanggal} onChange={event => setDraft(old => ({ ...old, tanggal: event.target.value }))} className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-500"/></label>
          <div className="flex items-end text-xs text-slate-500"><CalendarDays size={15} className="mr-2 mb-1"/> Waktu pembaruan tercatat otomatis.</div>
          <div className="sm:col-span-2">{field('Agenda', 'agenda')}</div>
          <div className="sm:col-span-2">{field('Hasil Pembahasan', 'pembahasan', 4)}</div>
          <div className="sm:col-span-2">{field('Keputusan', 'keputusan')}</div>
          <div className="sm:col-span-2">{field('Tindak Lanjut', 'tindak_lanjut')}</div>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Batal</button><button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F49] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{saving ? 'Menyimpan...' : <><Check size={16}/> Simpan Catatan</>}</button></div>
      </form>}

      {loading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Memuat catatan bersama...</div>
        : visibleNotes.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center"><ClipboardList size={30} className="mx-auto text-slate-400"/><p className="mt-3 text-sm font-semibold text-slate-700">{query ? 'Catatan tidak ditemukan' : 'Belum ada catatan bersama'}</p><p className="mt-1 text-xs text-slate-500">Catatan yang dibuat akan terlihat oleh seluruh guru yang memiliki akses SIMPATIK.</p></div>
        : <div className="space-y-3">{visibleNotes.map(note => <article key={note.id} className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0"><h3 className="text-base font-extrabold text-slate-800">{note.judul}</h3><p className="mt-1 text-xs text-slate-500">{dateLabel(note.tanggal)} · Oleh {note.nama_pembuat}</p></div>
            {canManage(note) && <div className="flex shrink-0 gap-2"><button type="button" onClick={() => startEdit(note)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><Edit3 size={14}/> Edit</button><button type="button" onClick={() => void deleteNote(note)} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={14}/> Hapus</button></div>}
          </div>
          {(['agenda','pembahasan','keputusan','tindak_lanjut'] as const).map((key, index) => note[key] && <div key={key} className="mt-3 border-t border-slate-100 pt-3"><p className="text-[11px] font-bold uppercase tracking-wide text-[#087F49]">{['Agenda','Hasil Pembahasan','Keputusan','Tindak Lanjut'][index]}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{note[key]}</p></div>)}
          <p className="mt-3 text-[10px] text-slate-400">Diperbarui {new Date(note.diperbarui_pada).toLocaleString('id-ID')}</p>
        </article>)}</div>}
    </section>
  );
};
