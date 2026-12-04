import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

type ComplaintStatus = 'baru' | 'ditinjau' | 'ditindaklanjuti' | 'selesai';
type Complaint = {
  id: number;
  kategori: string;
  judul: string;
  deskripsi: string;
  tanggal_kejadian: string | null;
  lokasi: string | null;
  status: ComplaintStatus;
  catatan_admin: string | null;
  created_at: string;
  updated_at: string;
  siswa: { nama: string; nis: string | null; kelas: { nama: string } | null } | null;
};

const statusLabels: Record<ComplaintStatus, string> = {
  baru: 'Baru Masuk',
  ditinjau: 'Sedang Ditinjau',
  ditindaklanjuti: 'Sedang Ditindaklanjuti',
  selesai: 'Selesai',
};

const categoryLabels: Record<string, string> = {
  bullying: 'Bullying / Perundungan',
  kekerasan: 'Kekerasan Fisik atau Verbal',
  pelecehan: 'Pelecehan atau Tindakan Tidak Pantas',
  sosial: 'Masalah Pertemanan / Sosial',
  pungutan: 'Pungutan atau Masalah Keuangan',
  fasilitas: 'Fasilitas dan Lingkungan Sekolah',
  lainnya: 'Pengaduan Lainnya',
};

const formatDateTime = (value: string) => new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Makassar',
}).format(new Date(value));

export const ComplaintsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const [items, setItems] = useState<Complaint[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [status, setStatus] = useState<ComplaintStatus>('baru');
  const [adminNote, setAdminNote] = useState('');
  const [filter, setFilter] = useState<'semua' | ComplaintStatus>('semua');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('pengaduan')
      .select('id,kategori,judul,deskripsi,tanggal_kejadian,lokasi,status,catatan_admin,created_at,updated_at,siswa:siswa(nama,nis,kelas:kelas(nama))')
      .order('created_at', { ascending: false });
    if (queryError) {
      setError('Daftar pengaduan belum dapat dimuat. Periksa koneksi dan hak akses admin.');
      setLoading(false);
      return;
    }
    const rows = (data || []) as unknown as Complaint[];
    setItems(rows);
    setSelectedId(current => current && rows.some(row => row.id === current) ? current : rows[0]?.id ?? null);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const selected = useMemo(() => items.find(item => item.id === selectedId) || null, [items, selectedId]);
  useEffect(() => {
    if (!selected) return;
    setStatus(selected.status);
    setAdminNote(selected.catatan_admin || '');
  }, [selected]);

  const counts = useMemo(() => ({
    semua: items.length,
    baru: items.filter(item => item.status === 'baru').length,
    ditinjau: items.filter(item => item.status === 'ditinjau').length,
    ditindaklanjuti: items.filter(item => item.status === 'ditindaklanjuti').length,
    selesai: items.filter(item => item.status === 'selesai').length,
  }), [items]);

  const visibleItems = filter === 'semua' ? items : items.filter(item => item.status === filter);

  const save = async () => {
    if (!selected || !currentUser) return;
    setSaving(true);
    setError('');
    setNotice('');
    const { error: updateError } = await supabase.from('pengaduan').update({
      status,
      catatan_admin: adminNote.trim() || null,
      ditangani_oleh: currentUser.uid,
      updated_at: new Date().toISOString(),
    }).eq('id', selected.id);
    if (updateError) {
      setError('Perubahan belum berhasil disimpan. Pastikan akun memiliki hak admin.');
    } else {
      setNotice('Status dan catatan tindak lanjut berhasil diperbarui.');
      await load();
    }
    setSaving(false);
  };

  if (currentUser?.role !== 'super_admin') {
    return <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-800">Akses halaman pengaduan dibatasi untuk admin sekolah.</section>;
  }

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <div className="flex items-start gap-3"><ShieldCheck size={21} className="mt-0.5 shrink-0 text-amber-800"/><div><h2 className="text-sm font-extrabold text-amber-950">Data Pengaduan Bersifat Rahasia</h2><p className="mt-1 text-xs leading-5 text-amber-900">Daftar dan isi laporan hanya ditampilkan kepada akun admin yang berwenang. Jaga kerahasiaan identitas serta isi laporan siswa.</p></div></div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {([
          ['semua','Semua Laporan',counts.semua],
          ['baru','Baru Masuk',counts.baru],
          ['ditinjau','Ditinjau',counts.ditinjau],
          ['ditindaklanjuti','Ditindaklanjuti',counts.ditindaklanjuti],
          ['selesai','Selesai',counts.selesai],
        ] as const).map(([key,label,count]) => (
          <button key={key} type="button" onClick={() => setFilter(key)} className={'rounded-2xl border p-3 text-left transition '+(filter===key?'border-emerald-300 bg-emerald-50':'border-slate-200 bg-white hover:bg-slate-50')}>
            <span className="block text-[11px] font-semibold text-slate-500">{label}</span><strong className="mt-1 block text-2xl font-black text-slate-800">{count}</strong>
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.4fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-extrabold text-slate-800">Daftar Pengaduan</h2><button type="button" onClick={() => void load()} disabled={loading} aria-label="Muat ulang daftar" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><RefreshCw size={16} className={loading?'animate-spin':''}/></button></div>
          <div className="max-h-[650px] overflow-y-auto">
            {loading ? <p className="p-5 text-sm text-slate-500">Memuat daftar pengaduan…</p> : visibleItems.length === 0 ? <p className="p-5 text-sm text-slate-500">Belum ada laporan pada kategori status ini.</p> : visibleItems.map(item => (
              <button key={item.id} type="button" onClick={() => { setSelectedId(item.id); setNotice(''); setError(''); }} className={'block w-full border-b border-slate-100 p-4 text-left transition '+(selectedId===item.id?'bg-emerald-50':'hover:bg-slate-50')}>
                <div className="flex items-start justify-between gap-2"><span className="text-xs font-extrabold text-slate-800">PGD-{item.id}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">{statusLabels[item.status]}</span></div>
                <p className="mt-2 line-clamp-1 text-sm font-bold text-slate-800">{item.judul}</p>
                <p className="mt-1 text-[11px] text-slate-500">{categoryLabels[item.kategori] || item.kategori}</p>
                <p className="mt-2 text-[10px] text-slate-400">{formatDateTime(item.created_at)}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!selected ? (
            <div className="flex min-h-56 flex-col items-center justify-center text-center text-slate-500"><AlertCircle size={28}/><p className="mt-3 text-sm font-semibold">Pilih laporan untuk melihat detail.</p></div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Nomor Laporan</p><h2 className="mt-1 text-lg font-black text-slate-900">PGD-{selected.id}</h2></div><span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800">{categoryLabels[selected.kategori] || selected.kategori}</span></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pelapor</p><p className="mt-1 text-sm font-extrabold text-slate-800">{selected.siswa?.nama || 'Data siswa tidak ditemukan'}</p><p className="mt-0.5 text-xs text-slate-500">NIS: {selected.siswa?.nis || '—'} · Kelas: {selected.siswa?.kelas?.nama || '—'}</p></div>
              <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Judul Pengaduan</p><p className="mt-1 text-sm font-extrabold text-slate-800">{selected.judul}</p></div>
              <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Uraian Kejadian</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{selected.deskripsi}</p></div>
              <div className="grid gap-3 sm:grid-cols-2"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tanggal Kejadian</p><p className="mt-1 text-sm text-slate-700">{selected.tanggal_kejadian || 'Tidak disebutkan'}</p></div><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Lokasi</p><p className="mt-1 text-sm text-slate-700">{selected.lokasi || 'Tidak disebutkan'}</p></div></div>
              <p className="text-[10px] text-slate-400">Dikirim {formatDateTime(selected.created_at)}</p>
              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-sm font-extrabold text-slate-800">Tindak Lanjut Admin</h3>
                <label className="mt-3 block"><span className="text-xs font-bold text-slate-600">Status Penanganan</span><select value={status} onChange={e => setStatus(e.target.value as ComplaintStatus)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500"><option value="baru">Baru Masuk</option><option value="ditinjau">Sedang Ditinjau</option><option value="ditindaklanjuti">Sedang Ditindaklanjuti</option><option value="selesai">Selesai</option></select></label>
                <label className="mt-3 block"><span className="text-xs font-bold text-slate-600">Catatan Tindak Lanjut (internal)</span><textarea rows={4} maxLength={3000} value={adminNote} onChange={e => setAdminNote(e.target.value)} placeholder="Catatan internal admin untuk dokumentasi penanganan…" className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"/></label>
                <button type="button" onClick={() => void save()} disabled={saving} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-extrabold text-white transition hover:bg-[#06683B] disabled:opacity-60"><CheckCircle2 size={17}/>{saving?'Menyimpan…':'Simpan Tindak Lanjut'}</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </section>
  );
};
