import React, { useMemo, useState } from 'react';
import { Archive, Eye, FileEdit, Globe2, ImagePlus, Plus, Search, Send, X } from 'lucide-react';

type Status = 'Draf' | 'Terbit' | 'Arsip';
type Category = 'Berita' | 'Pengumuman' | 'Kegiatan' | 'Prestasi';
type Article = { id: number; title: string; category: Category; excerpt: string; content: string; status: Status; updated: string; cover: string };

const initialArticles: Article[] = [
  { id: 1, title: 'Semangat Kebersamaan dalam Kegiatan Peserta Didik', category: 'Kegiatan', excerpt: 'Contoh berita kegiatan sekolah untuk pratinjau website.', content: 'Konten contoh. Ganti dengan laporan kegiatan resmi sebelum diterbitkan.', status: 'Draf', updated: '09 Des 2026', cover: '' },
  { id: 2, title: 'Informasi Kegiatan Akademik Semester Berjalan', category: 'Pengumuman', excerpt: 'Contoh pengumuman akademik sekolah.', content: 'Informasi ini merupakan data demo dan belum menjadi pengumuman resmi.', status: 'Terbit', updated: '08 Des 2026', cover: '' },
  { id: 3, title: 'Apresiasi Potensi dan Prestasi Peserta Didik', category: 'Prestasi', excerpt: 'Contoh artikel prestasi tanpa mencantumkan identitas siswa.', content: 'Data prestasi menunggu konfirmasi dan dokumen pendukung dari sekolah.', status: 'Arsip', updated: '01 Des 2026', cover: '' },
];

const blankArticle = (): Omit<Article, 'id' | 'updated'> => ({ title: '', category: 'Berita', excerpt: '', content: '', status: 'Draf', cover: '' });

export const WebsiteManagementPage: React.FC = () => {
  const [articles, setArticles] = useState<Article[]>(initialArticles);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | Status>('Semua');
  const [editorOpen, setEditorOpen] = useState(false);
  const [preview, setPreview] = useState<Article | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(blankArticle());

  const filtered = useMemo(() => articles.filter(item =>
    (statusFilter === 'Semua' || item.status === statusFilter) &&
    (item.title.toLowerCase().includes(query.toLowerCase()) || item.category.toLowerCase().includes(query.toLowerCase()))
  ), [articles, query, statusFilter]);

  const openNew = () => { setEditingId(null); setForm(blankArticle()); setEditorOpen(true); };
  const openEdit = (item: Article) => {
    setEditingId(item.id);
    setForm({ title: item.title, category: item.category, excerpt: item.excerpt, content: item.content, status: item.status === 'Arsip' ? 'Draf' : item.status, cover: item.cover });
    setEditorOpen(true);
  };
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.title.trim() || !form.content.trim()) return;
    const now = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date());
    if (editingId !== null) setArticles(items => items.map(item => item.id === editingId ? { ...item, ...form, updated: now } : item));
    else setArticles(items => [{ ...form, id: Math.max(0, ...items.map(item => item.id)) + 1, updated: now }, ...items]);
    setEditorOpen(false);
  };
  const changeStatus = (id: number, status: Status) => setArticles(items => items.map(item => item.id === id ? { ...item, status } : item));

  return <div className="space-y-5 pb-10">
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
      <div className="flex items-start gap-3"><Globe2 size={21} className="mt-0.5 shrink-0"/><div><p className="text-sm font-extrabold">CMS Website · Mode Demo</p><p className="mt-1 text-xs leading-5">Pengelolaan dan contoh artikel berjalan di sesi browser ini saja. Belum tersimpan ke Supabase dan belum tampil sebagai publikasi website. Integrasi database menunggu penyelesaian audit keamanan.</p></div></div>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      {([{label:'Total konten',value:articles.length},{label:'Sudah terbit',value:articles.filter(x=>x.status==='Terbit').length},{label:'Masih draf',value:articles.filter(x=>x.status==='Draf').length}]).map(item=><div key={item.label} className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm"><p className="text-xs font-semibold text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-black text-[#075B3A]">{item.value}</p></div>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black text-slate-900">Konten Website</h2><p className="text-xs text-slate-500">Kelola contoh berita, pengumuman, kegiatan, dan prestasi.</p></div><button onClick={openNew} className="inline-flex items-center gap-2 rounded-xl bg-[#087F49] px-4 py-2.5 text-sm font-bold text-white"><Plus size={17}/> Konten Baru</button></div>
    <div className="flex flex-col gap-2 sm:flex-row"><label className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari judul atau kategori..." className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"/></label><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value as 'Semua'|Status)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option>Semua</option><option>Draf</option><option>Terbit</option><option>Arsip</option></select></div>
    <div className="overflow-hidden rounded-2xl border border-[#D5EADB] bg-white shadow-sm"><div className="hidden grid-cols-[1fr_110px_110px_130px] gap-3 border-b border-slate-100 bg-[#F4FAF6] px-4 py-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 sm:grid"><span>Judul Konten</span><span>Kategori</span><span>Status</span><span>Aksi</span></div>
      {filtered.map(item=><article key={item.id} className="grid gap-3 border-b border-slate-100 p-4 last:border-0 sm:grid-cols-[1fr_110px_110px_130px] sm:items-center sm:gap-3"><div className="min-w-0"><h3 className="text-sm font-extrabold text-slate-800">{item.title}</h3><p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.excerpt || item.content}</p><span className="mt-1 block text-[10px] text-slate-400">Diperbarui {item.updated}</span></div><span className="text-xs font-semibold text-slate-600">{item.category}</span><span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-extrabold ${item.status==='Terbit'?'bg-emerald-50 text-emerald-700':item.status==='Draf'?'bg-amber-50 text-amber-700':'bg-slate-100 text-slate-600'}`}>{item.status}</span><div className="flex flex-wrap gap-1"><button onClick={()=>setPreview(item)} title="Pratinjau" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Eye size={16}/></button><button onClick={()=>openEdit(item)} title="Edit" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><FileEdit size={16}/></button>{item.status==='Terbit'?<button onClick={()=>changeStatus(item.id,'Arsip')} title="Arsipkan" className="rounded-lg p-2 text-slate-500 hover:bg-amber-50"><Archive size={16}/></button>:<button onClick={()=>changeStatus(item.id,'Terbit')} title="Terbitkan (demo)" className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"><Send size={16}/></button>}</div></article>)}
      {!filtered.length&&<p className="p-8 text-center text-sm text-slate-500">Tidak ada konten yang cocok.</p>}
    </div>
    {editorOpen&&<div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/50 p-3"><form onSubmit={save} className="max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-[10px] font-extrabold uppercase tracking-widest text-[#087F49]">CMS WEBSITE · DEMO</p><h2 className="text-lg font-black">{editingId===null?'Tambah Konten':'Edit Konten'}</h2></div><button type="button" onClick={()=>setEditorOpen(false)} aria-label="Tutup"><X/></button></div>
      <label className="block text-xs font-bold text-slate-700">Judul<input required maxLength={160} value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal" placeholder="Judul konten"/></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-bold text-slate-700">Kategori<select value={form.category} onChange={e=>setForm(v=>({...v,category:e.target.value as Category}))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal"><option>Berita</option><option>Pengumuman</option><option>Kegiatan</option><option>Prestasi</option></select></label><label className="block text-xs font-bold text-slate-700">Status<select value={form.status} onChange={e=>setForm(v=>({...v,status:e.target.value as Status}))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal"><option>Draf</option><option>Terbit</option></select></label></div>
      <label className="block text-xs font-bold text-slate-700">Ringkasan<textarea rows={2} value={form.excerpt} onChange={e=>setForm(v=>({...v,excerpt:e.target.value}))} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal" placeholder="Ringkasan untuk kartu berita"/></label>
      <label className="block text-xs font-bold text-slate-700">Isi Konten<textarea required rows={7} value={form.content} onChange={e=>setForm(v=>({...v,content:e.target.value}))} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal" placeholder="Isi artikel atau pengumuman"/></label>
      <label className="block text-xs font-bold text-slate-700"><span className="inline-flex items-center gap-2"><ImagePlus size={15}/> URL gambar sampul (opsional)</span><input value={form.cover} onChange={e=>setForm(v=>({...v,cover:e.target.value}))} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal" placeholder="https://..."/></label>
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={()=>setEditorOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600">Batal</button><button className="rounded-xl bg-[#087F49] px-4 py-2.5 text-xs font-bold text-white">Simpan Demo</button></div>
    </form></div>}
    {preview&&<div className="fixed inset-0 z-[510] flex items-center justify-center bg-slate-950/50 p-3" onClick={()=>setPreview(null)}><article onClick={e=>e.stopPropagation()} className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold text-emerald-700">{preview.category} · {preview.status}</span><button onClick={()=>setPreview(null)} aria-label="Tutup pratinjau"><X/></button></div><h2 className="mt-5 text-2xl font-black text-slate-900">{preview.title}</h2><p className="mt-3 text-sm leading-6 text-slate-500">{preview.excerpt}</p><div className="mt-6 whitespace-pre-wrap text-sm leading-7 text-slate-700">{preview.content}</div><p className="mt-8 border-t pt-4 text-[10px] font-bold uppercase tracking-widest text-amber-700">Pratinjau lokal · Belum tersimpan atau dipublikasikan</p></article></div>}
  </div>;
};
