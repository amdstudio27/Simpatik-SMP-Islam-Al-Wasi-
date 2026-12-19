import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, Download, Droplets, FileAudio, FileVideo, Heart, LoaderCircle, PlayCircle, Sparkles, Trash2 } from 'lucide-react';
import { publicSupabase } from '../lib/supabase';
import { deleteOfflineMedia, getOfflineMedia, listOfflineMedia, saveOfflineMedia, type IlsOfflineMedia } from '../lib/ilsOffline';

type IlsCategory = 'dzikir' | 'taharah' | 'bacaan_salat' | 'doa';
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
};

const categories: { id: IlsCategory; title: string; description: string; icon: React.ElementType }[] = [
  { id: 'dzikir', title: 'Dzikir', description: 'Dzikir dan amalan harian.', icon: Sparkles },
  { id: 'taharah', title: 'Taharah', description: 'Bersuci dan menjaga kebersihan.', icon: Droplets },
  { id: 'bacaan_salat', title: 'Bacaan Salat', description: 'Bacaan dan tuntunan salat.', icon: BookOpen },
  { id: 'doa', title: 'Doa', description: 'Doa dalam kehidupan sehari-hari.', icon: Heart },
];

function youtubeEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (url.hostname.endsWith('youtube.com')) {
      const id = url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).pop();
      return id && !['watch', 'shorts'].includes(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
  } catch { return null; }
  return null;
}

export const StudentIlsPage: React.FC = () => {
  const [materials, setMaterials] = useState<IlsMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [category, setCategory] = useState<IlsCategory | null>(null);
  const [selected, setSelected] = useState<IlsMaterial | null>(null);
  const [showDownloads, setShowDownloads] = useState(false);
  const [downloads, setDownloads] = useState<IlsOfflineMedia[]>([]);
  const [mediaUrls, setMediaUrls] = useState<{ audio: string; video: string }>({ audio: '', video: '' });
  const [mediaLoading, setMediaLoading] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [message, setMessage] = useState('');

  const refreshDownloads = async () => {
    try { setDownloads(await listOfflineMedia()); } catch { setDownloads([]); }
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      const { data, error } = await publicSupabase
        .from('ils_materi')
        .select('id,kategori,judul,ringkasan,isi_arab,isi_latin,terjemahan,penjelasan,audio_path,video_path,video_url,urutan')
        .eq('status', 'terbit')
        .order('kategori')
        .order('urutan');
      if (!active) return;
      if (error) setLoadError('Materi ILS belum dapat dimuat. Periksa koneksi internet lalu coba lagi.');
      else setMaterials((data || []) as IlsMaterial[]);
      setLoading(false);
    };
    void load();
    void refreshDownloads();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    const loadMedia = async (path: string | null, kind: 'audio' | 'video') => {
      if (!path) return;
      try {
        const offline = await getOfflineMedia(path);
        if (!active) return;
        if (offline) {
          const url = URL.createObjectURL(offline.blob);
          objectUrls.push(url);
          setMediaUrls(current => ({ ...current, [kind]: url }));
          return;
        }
        const { data, error } = await publicSupabase.storage.from('ils-media').createSignedUrl(path, 3600);
        if (error) throw error;
        if (active && data?.signedUrl) setMediaUrls(current => ({ ...current, [kind]: data.signedUrl }));
      } catch (error) {
        console.warn('Media ILS belum dapat dimuat:', error);
      }
    };
    setMediaUrls({ audio: '', video: '' });
    if (selected?.audio_path || selected?.video_path) {
      setMediaLoading(true);
      Promise.all([
        loadMedia(selected.audio_path, 'audio'),
        loadMedia(selected.video_path, 'video'),
      ]).finally(() => { if (active) setMediaLoading(false); });
    } else {
      setMediaLoading(false);
    }
    return () => {
      active = false;
      objectUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [selected?.id, selected?.audio_path, selected?.video_path]);

  const selectedCategory = useMemo(
    () => categories.find(item => item.id === category) || null,
    [category],
  );
  const categoryMaterials = useMemo(
    () => materials.filter(item => item.kategori === category).sort((a, b) => a.urutan - b.urutan),
    [materials, category],
  );
  const downloadedKeys = useMemo(() => new Set(downloads.map(item => item.key)), [downloads]);

  const downloadMedia = async (path: string, fileName: string) => {
    setDownloading(path);
    setMessage('');
    try {
      const existing = await getOfflineMedia(path);
      if (existing) {
        await deleteOfflineMedia(path);
      } else {
        const { data, error } = await publicSupabase.storage.from('ils-media').createSignedUrl(path, 3600);
        if (error || !data?.signedUrl) throw error || new Error('Tautan unduhan tidak tersedia.');
        const response = await fetch(data.signedUrl);
        if (!response.ok) throw new Error('File media gagal diunduh.');
        const blob = await response.blob();
        await saveOfflineMedia(path, blob, fileName);
      }
      await refreshDownloads();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unduhan gagal. Silakan coba lagi.');
    } finally {
      setDownloading('');
    }
  };

  const removeDownload = async (key: string) => {
    try {
      await deleteOfflineMedia(key);
      await refreshDownloads();
      if (selected?.audio_path === key) setMediaUrls(current => ({ ...current, audio: '' }));
      if (selected?.video_path === key) setMediaUrls(current => ({ ...current, video: '' }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unduhan gagal dihapus.');
    }
  };

  const back = () => {
    if (showDownloads) setShowDownloads(false);
    else if (selected) setSelected(null);
    else if (category) setCategory(null);
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {(category || selected || showDownloads) ? (
          <button type="button" onClick={back} className="inline-flex items-center gap-2 rounded-xl border border-[#D9EEE2] bg-white px-3 py-2 text-sm font-bold text-[#087F49]"><ArrowLeft size={17}/> Kembali</button>
        ) : (
          <div><p className="text-sm font-extrabold text-slate-800">Islamic Life Skills</p><p className="text-xs text-slate-500">Belajar dan membiasakan kehidupan Islami.</p></div>
        )}
        <button type="button" onClick={() => { setShowDownloads(true); setSelected(null); setCategory(null); }} className="inline-flex items-center gap-2 rounded-xl border border-[#D9EEE2] bg-white px-3 py-2 text-xs font-bold text-[#087F49]"><Download size={15}/> Unduhan saya ({downloads.length})</button>
      </div>

      {message && <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{message}</p>}
      {loading && <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><LoaderCircle size={18} className="animate-spin"/> Memuat materi ILS…</div>}
      {!loading && loadError && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{loadError}<button type="button" onClick={() => window.location.reload()} className="ml-2 font-bold underline">Muat ulang</button></div>}

      {!loading && !loadError && !category && !selected && !showDownloads && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {categories.map(item => {
              const Icon = item.icon;
              const count = materials.filter(material => material.kategori === item.id).length;
              return (
                <button key={item.id} type="button" onClick={() => setCategory(item.id)} className="flex min-h-[150px] flex-col items-start justify-between rounded-2xl border border-[#D9EEE2] bg-white p-4 text-left shadow-sm transition hover:border-[#8AC9A5] hover:bg-[#F8FCF9]">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><Icon size={23}/></span>
                  <span className="mt-4 block"><span className="block text-sm font-extrabold text-slate-800">{item.title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{item.description}</span><span className="mt-2 block text-[10px] font-bold text-[#087F49]">{count} materi</span></span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {!loading && !loadError && category && !selected && !showDownloads && (
        <section className="grid gap-3">
          <div><h2 className="text-lg font-extrabold text-slate-800">{selectedCategory?.title}</h2><p className="text-xs text-slate-500">Pilih materi yang ingin dipelajari.</p></div>
          {categoryMaterials.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CFE6D8] bg-white p-8 text-center"><BookOpen className="mx-auto text-[#087F49]" size={28}/><p className="mt-3 text-sm font-bold text-slate-700">Materi sedang disiapkan</p><p className="mt-1 text-xs text-slate-500">Materi akan muncul setelah diterbitkan oleh admin.</p></div>
          ) : categoryMaterials.map((item, index) => (
            <button key={item.id} type="button" onClick={() => setSelected(item)} className="flex items-center gap-3 rounded-2xl border border-[#D9EEE2] bg-white p-4 text-left shadow-sm">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E3F7EC] text-sm font-black text-[#087F49]">{String(index + 1).padStart(2, '0')}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">{item.judul}</span><span className="mt-1 block line-clamp-2 text-xs text-slate-500">{item.ringkasan || 'Buka untuk mempelajari materi.'}</span></span>
              <span className="text-xs font-bold text-[#087F49]">Buka</span>
            </button>
          ))}
        </section>
      )}

      {!loading && selected && !showDownloads && (
        <article className="grid gap-4 rounded-2xl border border-[#D9EEE2] bg-white p-4 shadow-sm sm:p-5">
          <div><p className="text-[10px] font-bold uppercase tracking-wider text-[#087F49]">{selectedCategory?.title || categories.find(item => item.id === selected.kategori)?.title}</p><h2 className="mt-1 text-xl font-black text-slate-800">{selected.judul}</h2>{selected.ringkasan && <p className="mt-2 text-sm leading-6 text-slate-600">{selected.ringkasan}</p>}</div>
          {selected.isi_arab && <section className="rounded-xl bg-[#F5FBF7] p-4"><h3 className="mb-3 text-xs font-extrabold text-slate-600">Bacaan Arab</h3><p dir="rtl" lang="ar" className="text-right text-2xl leading-[2.1] text-slate-900">{selected.isi_arab}</p></section>}
          {selected.isi_latin && <section><h3 className="mb-1 text-xs font-extrabold text-slate-600">Tulisan Latin</h3><p className="text-sm leading-7 text-slate-700">{selected.isi_latin}</p></section>}
          {selected.terjemahan && <section><h3 className="mb-1 text-xs font-extrabold text-slate-600">Terjemahan</h3><p className="text-sm leading-7 text-slate-700">{selected.terjemahan}</p></section>}
          {selected.penjelasan && <section><h3 className="mb-1 text-xs font-extrabold text-slate-600">Penjelasan</h3><p className="whitespace-pre-line text-sm leading-7 text-slate-700">{selected.penjelasan}</p></section>}
          {selected.audio_path && <section className="grid gap-2 border-t border-[#E7F1EA] pt-4"><div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-800"><FileAudio size={18} className="text-[#087F49]"/> Audio pembelajaran</h3><button type="button" disabled={downloading === selected.audio_path} onClick={() => void downloadMedia(selected.audio_path!, selected.judul + '.mp3')} className="inline-flex items-center gap-1 rounded-lg bg-[#E3F7EC] px-3 py-2 text-xs font-bold text-[#087F49] disabled:opacity-50">{downloading === selected.audio_path ? <LoaderCircle size={14} className="animate-spin"/> : downloadedKeys.has(selected.audio_path) ? <Trash2 size={14}/> : <Download size={14}/>} {downloadedKeys.has(selected.audio_path) ? 'Hapus offline' : 'Unduh'}</button></div>{mediaLoading && !mediaUrls.audio ? <p className="text-xs text-slate-500">Memuat audio…</p> : mediaUrls.audio ? <audio controls preload="metadata" className="w-full" src={mediaUrls.audio}>Browser tidak mendukung pemutar audio.</audio> : <p className="text-xs text-slate-500">Audio belum dapat dimuat. Periksa koneksi atau unduh saat online.</p>}</section>}
          {(selected.video_path || selected.video_url) && <section className="grid gap-2 border-t border-[#E7F1EA] pt-4"><div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-800"><FileVideo size={18} className="text-[#087F49]"/> Video pembelajaran</h3>{selected.video_path && <button type="button" disabled={downloading === selected.video_path} onClick={() => void downloadMedia(selected.video_path!, selected.judul + '.mp4')} className="inline-flex items-center gap-1 rounded-lg bg-[#E3F7EC] px-3 py-2 text-xs font-bold text-[#087F49] disabled:opacity-50">{downloading === selected.video_path ? <LoaderCircle size={14} className="animate-spin"/> : downloadedKeys.has(selected.video_path) ? <Trash2 size={14}/> : <Download size={14}/>} {downloadedKeys.has(selected.video_path) ? 'Hapus offline' : 'Unduh'}</button>}</div>{selected.video_path && (mediaUrls.video ? <video controls playsInline preload="metadata" className="w-full rounded-xl bg-black" src={mediaUrls.video}/> : <p className="text-xs text-slate-500">{mediaLoading ? 'Memuat video…' : 'Video belum dapat dimuat.'}</p>)}{selected.video_url && (youtubeEmbedUrl(selected.video_url) ? <div className="aspect-video overflow-hidden rounded-xl bg-black"><iframe title={selected.judul} src={youtubeEmbedUrl(selected.video_url) || undefined} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/></div> : <a href={selected.video_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-[#D9EEE2] px-3 py-3 text-sm font-bold text-[#087F49]"><PlayCircle size={18}/> Buka video pembelajaran</a>)}</section>}
        </article>
      )}

      {!loading && showDownloads && (
        <section className="grid gap-3">
          <div><h2 className="text-lg font-extrabold text-slate-800">Unduhan Saya</h2><p className="text-xs text-slate-500">Media yang tersimpan di perangkat ini.</p></div>
          {downloads.length === 0 ? <div className="rounded-2xl border border-dashed border-[#CFE6D8] bg-white p-8 text-center"><Download className="mx-auto text-[#087F49]" size={27}/><p className="mt-3 text-sm font-bold text-slate-700">Belum ada unduhan</p><p className="mt-1 text-xs text-slate-500">Unduh audio atau video dari halaman materi.</p></div> : downloads.map(item => <div key={item.key} className="flex items-center gap-3 rounded-2xl border border-[#D9EEE2] bg-white p-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><FileAudio size={19}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{item.fileName}</span><span className="text-xs text-slate-500">{(item.size / (1024 * 1024)).toFixed(1)} MB · Tersimpan offline</span></span><button type="button" onClick={() => void removeDownload(item.key)} aria-label="Hapus unduhan" className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={17}/></button></div>)}
        </section>
      )}
    </div>
  );
};
