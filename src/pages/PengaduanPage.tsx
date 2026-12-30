import React from 'react';
import { supabase } from '../lib/supabase';

const ACTIONS = [
  { value: 'ditindaklanjuti', label: 'Ditindak' },
  { value: 'selesai', label: 'Selesai' },
];

const TABS = [
  { key: 'baru', label: 'Baru' },
  { key: 'ditindak', label: 'Ditindak' },
  { key: 'selesai', label: 'Selesai' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const tabOf = (status: string): TabKey =>
  status === 'selesai' ? 'selesai' : status === 'ditinjau' || status === 'ditindaklanjuti' ? 'ditindak' : 'baru';

const formatIncidentDate = (value?: string | null) => {
  if (!value) return 'Tidak dicantumkan';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
};

export const PengaduanPage: React.FC = () => {
  const [rows, setRows] = React.useState<any[]>([]);
  const [names, setNames] = React.useState<Record<number, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [tab, setTab] = React.useState<TabKey>('baru');
  const [selected, setSelected] = React.useState<any | null>(null);
  const [draftStatus, setDraftStatus] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const load = React.useCallback(async () => {
    setLoading(true); setError('');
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

  const saveStatus = async () => {
    if (!selected) return;
    const currentStatus = selected.status === 'selesai'
      ? 'selesai'
      : selected.status === 'ditinjau' || selected.status === 'ditindaklanjuti'
        ? 'ditindaklanjuti'
        : '';
    if (draftStatus === currentStatus) {
      setNotice('Tidak ada perubahan yang disimpan.');
      return;
    }
    const { data, error: e } = await supabase.from('pengaduan')
      .update({ status: draftStatus, updated_at: new Date().toISOString() })
      .eq('id', selected.id)
      .select('id');
    if (e || !data?.length) {
      setError(e?.message || 'Perubahan tidak tersimpan. Periksa hak akses akun.');
      return;
    }
    const updated = { ...selected, status: draftStatus };
    setSelected(updated);
    setRows(current => current.map(row => row.id === selected.id ? updated : row));
    setNotice('Perubahan disimpan.');
  };

  const visible = rows.filter(r => tabOf(r.status) === tab);
  const reporter = (r: any) => r.rahasia ? 'Dirahasiakan' : names[r.siswa_id] || 'Siswa';

  return (
    <section className="mx-auto max-w-3xl space-y-3">
      <div role="tablist" className="grid grid-cols-3 border-b border-[#D5EADB]">
        {TABS.map(t => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 py-2.5 text-sm font-bold ${tab === t.key ? 'border-emerald-700 text-emerald-700' : 'border-transparent text-slate-500'}`}>
            {t.label} ({rows.filter(r => tabOf(r.status) === t.key).length})
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      {loading && <p className="text-xs text-slate-500">Memuat…</p>}
      {!loading && !visible.length && <p className="rounded-2xl border border-[#D5EADB] bg-white p-5 text-center text-sm text-slate-500">Belum ada pengaduan di tab ini.</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        {visible.map(r => (
          <button key={r.id} type="button" onClick={() => { setSelected(r); setDraftStatus(r.status === 'selesai' ? 'selesai' : r.status === 'ditinjau' || r.status === 'ditindaklanjuti' ? 'ditindaklanjuti' : ''); }}
            className="flex h-[72px] w-full flex-col items-start justify-center rounded-xl border border-[#D5EADB] bg-white px-3 py-2 text-left shadow-sm transition hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-600">
            <span className="w-full truncate text-[13px] font-extrabold text-slate-800">{r.kategori}</span>
            <span className="mt-1 block w-full truncate text-[11px] leading-4 text-slate-600">{r.deskripsi}</span>
          </button>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-5"
          role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="pengaduan-detail-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h2 id="pengaduan-detail-title" className="text-lg font-extrabold text-slate-900">{selected.kategori}</h2>
              <button type="button" onClick={() => setSelected(null)} aria-label="Tutup detail"
                className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100">×</button>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-600">{reporter(selected)}</p>

            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Isi</h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{selected.deskripsi}</p>
            </div>

            <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-bold text-slate-500">Tanggal kejadian</h3>
                <p className="mt-1 text-sm font-semibold text-slate-800">{formatIncidentDate(selected.tanggal_kejadian)}</p>
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-500">Lokasi</h3>
                <p className="mt-1 text-sm font-semibold text-slate-800">{selected.lokasi || 'Tidak dicantumkan'}</p>
              </div>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-bold text-slate-500">Tindakan</h3>
              <select aria-label="Tindakan pengaduan"
                value={draftStatus}
                onChange={e => setDraftStatus(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-800">
                <option value="" disabled>Pilih tindakan</option>
                {ACTIONS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
              <button type="button" onClick={() => void saveStatus()}
                className="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2">
                Simpan Perubahan
              </button>
            </div>
          </section>
        </div>
      )}
      {notice && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4"
          role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setNotice(''); }}>
          <section role="alertdialog" aria-modal="true" aria-labelledby="pengaduan-notice-title"
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-2xl">
            <h2 id="pengaduan-notice-title" className="text-base font-extrabold text-slate-900">{notice}</h2>
            <button type="button" onClick={() => { setNotice(''); setSelected(null); setChatDraft(''); setChatError(''); }}
              className="mt-4 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
              OK
            </button>
          </section>
        </div>
      )}
    </section>
  );
};
