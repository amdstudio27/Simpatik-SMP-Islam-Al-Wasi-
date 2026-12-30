import React from 'react';
import { supabase } from '../lib/supabase';

// Pilihan tindakan. Nilai "ditindaklanjuti" tetap dipakai di database.
const ACTIONS = [
  { value: 'ditindaklanjuti', label: 'Ditindak' },
  { value: 'selesai', label: 'Selesai' },
];

// Tab atas seperti WhatsApp. "Ditindak" mencakup status ditinjau dan ditindaklanjuti.
const TABS = [
  { key: 'baru', label: 'Baru' },
  { key: 'ditindak', label: 'Ditindak' },
  { key: 'selesai', label: 'Selesai' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const tabOf = (status: string): TabKey =>
  status === 'selesai' ? 'selesai' : status === 'ditinjau' || status === 'ditindaklanjuti' ? 'ditindak' : 'baru';

export const PengaduanPage: React.FC = () => {
  const [rows, setRows] = React.useState<any[]>([]);
  const [names, setNames] = React.useState<Record<number, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [tab, setTab] = React.useState<TabKey>('baru');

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

  const visible = rows.filter(r => tabOf(r.status) === tab);

  return (
    <section className="mx-auto max-w-3xl space-y-3">
      <div role="tablist" className="grid grid-cols-3 border-b border-[#D5EADB]">
        {TABS.map(t => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 py-2.5 text-sm font-bold ${tab === t.key ? 'border-emerald-700 text-emerald-700' : 'border-transparent text-slate-500'}`}
          >
            {t.label} ({rows.filter(r => tabOf(r.status) === t.key).length})
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      {loading && <p className="text-xs text-slate-500">Memuat…</p>}
      {!loading && !visible.length && <p className="rounded-2xl border border-[#D5EADB] bg-white p-5 text-center text-sm text-slate-500">Belum ada pengaduan di tab ini.</p>}
      {visible.map(r => (
        <article key={r.id} className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm">
          <p className="text-[11px] text-slate-500">#{r.id} · {r.kategori} · {new Date(r.created_at).toLocaleDateString('id-ID')}</p>
          <h3 className="mt-1 text-sm font-extrabold text-slate-800">{r.judul}</h3>
          <p className="mt-1 text-xs font-semibold text-slate-600">{r.rahasia ? 'Pelapor dirahasiakan' : names[r.siswa_id] || 'Siswa'}</p>
          <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">{r.deskripsi}</p>
          {(r.lokasi || r.tanggal_kejadian) && <p className="mt-2 text-[11px] text-slate-500">{[r.tanggal_kejadian, r.lokasi].filter(Boolean).join(' · ')}</p>}
          <select
            aria-label="Status"
            value={tabOf(r.status) === 'baru' ? '' : tabOf(r.status) === 'selesai' ? 'selesai' : 'ditindaklanjuti'}
            onChange={e => void setStatus(r.id, e.target.value)}
            className="mt-3 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
          >
            <option value="" disabled hidden>Pilih tindakan</option>
            {ACTIONS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </article>
      ))}
    </section>
  );
};
