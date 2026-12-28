import React from 'react';
import { supabase } from '../lib/supabase';

const STATUS = ['baru', 'ditinjau', 'ditindaklanjuti', 'selesai'];

export const PengaduanPage: React.FC = () => {
  const [rows, setRows] = React.useState<any[]>([]);
  const [names, setNames] = React.useState<Record<number, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true); setError('');
    // pengaduan_admin menyembunyikan identitas pada laporan rahasia.
    const { data, error: e } = await supabase.from('pengaduan_admin').select('*').order('created_at', { ascending: false });
    if (e) setError(e.message);
    const list = data || [];
    const ids = [...new Set(list.map(r => r.siswa_id).filter(Boolean))];
    if (ids.length) {
      const students = await supabase.from('siswa').select('id,nama').in('id', ids);
      setNames(Object.fromEntries((students.data || []).map(s => [s.id, s.nama])));
    }
    setRows(list);
    setLoading(false);
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  const setStatus = async (id: number, status: string) => {
    const { data, error: e } = await supabase.from('pengaduan').update({ status, updated_at: new Date().toISOString() }).eq('id', id).select('id');
    if (e || !data?.length) setError(e?.message || 'Status tidak tersimpan. Periksa hak akses akun.');
    else await load();
  };

  return (
    <section className="mx-auto max-w-3xl space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-slate-900">Laporan Pengaduan</h2>
        <button type="button" onClick={() => void load()} className="text-xs font-bold text-emerald-700">Muat ulang</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      {loading && <p className="text-xs text-slate-500">Memuat…</p>}
      {!loading && !rows.length && <p className="rounded-2xl border border-[#D5EADB] bg-white p-5 text-center text-sm text-slate-500">Belum ada pengaduan.</p>}
      {rows.map(r => (
        <article key={r.id} className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm">
          <p className="text-[11px] text-slate-500">#{r.id} · {r.kategori} · {new Date(r.created_at).toLocaleDateString('id-ID')}</p>
          <h3 className="mt-1 text-sm font-extrabold text-slate-800">{r.judul}</h3>
          <p className="mt-1 text-xs font-semibold text-slate-600">{r.rahasia ? 'Pelapor dirahasiakan' : names[r.siswa_id] || 'Siswa'}</p>
          <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">{r.deskripsi}</p>
          {(r.lokasi || r.tanggal_kejadian) && <p className="mt-2 text-[11px] text-slate-500">{[r.tanggal_kejadian, r.lokasi].filter(Boolean).join(' · ')}</p>}
          <select aria-label="Status" value={r.status} onChange={e => void setStatus(r.id, e.target.value)} className="mt-3 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold capitalize">
            {STATUS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </article>
      ))}
    </section>
  );
};
