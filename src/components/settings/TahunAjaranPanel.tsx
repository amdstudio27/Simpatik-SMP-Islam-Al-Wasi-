import React from 'react';
import { supabase } from '../../lib/supabase';
import { useDialog } from '../common/DialogProvider';

type Props = { setting: any; years: any[]; history: any[]; isAdmin: boolean; onChanged: () => Promise<void> | void };

const card = 'min-h-[260px] rounded-2xl border border-[#D5EADB] bg-white p-5 shadow-sm flex flex-col justify-center';
const field = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm';
const button = 'w-full rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-40';
const date = (value?: string) => (value ? new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export const TahunAjaranPanel: React.FC<Props> = ({ setting, years, history, isAdmin, onChanged }) => {
  const { askConfirm } = useDialog();
  const active: string | null = setting?.semester_aktif || null;
  const current = years.find(y => y.id === setting?.tahun_ajaran_aktif_id) || years.find(y => y.aktif);
  const ended = history.filter(h => h.selesai);
  const last = ended[0];
  const nameOf = (id: number) => years.find(y => y.id === id)?.nama || 'Tahun ajaran';
  const first = Number(String(current?.nama || '2026').slice(0, 4)) || 2026;
  const options = Array.from({ length: 6 }, (_, i) => `${first + i}/${first + i + 1}`);

  const [starting, setStarting] = React.useState(false);
  const [year, setYear] = React.useState(current?.nama || options[0]);
  const [semester, setSemester] = React.useState('Ganjil');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const saveSetting = async (values: Record<string, unknown>) => {
    const { data, error: e } = await supabase.from('pengaturan_sekolah')
      .update({ ...values, updated_at: new Date().toISOString() }).eq('id', setting.id).select('id');
    if (e) throw e;
    if (!data?.length) throw new Error('Perubahan ditolak. Periksa hak akses akun.');
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); await onChanged(); }
    catch (e: any) { setError(e?.message || 'Gagal menyimpan.'); }
    finally { setBusy(false); }
  };

  const finish = async () => {
    if (!(await askConfirm(`Akhiri semester ${active}? Riwayat nilai dan presensi tidak dihapus.`, { danger: true }))) return;
    await run(() => saveSetting({ semester_aktif: null }));
  };

  const start = async () => {
    if (!(await askConfirm(`Mulai semester ${semester} tahun ajaran ${year}?`))) return;
    await run(async () => {
      let target = years.find(y => y.nama === year);
      if (!target) {
        const begin = Number(year.slice(0, 4));
        const { data, error: e } = await supabase.from('tahun_ajaran')
          .insert({ nama: year, mulai: `${begin}-07-01`, selesai: `${begin + 1}-06-30`, aktif: false })
          .select('id').single();
        if (e) throw e;
        target = data;
      }
      const off = await supabase.from('tahun_ajaran').update({ aktif: false }).neq('id', target.id);
      if (off.error) throw off.error;
      const on = await supabase.from('tahun_ajaran').update({ aktif: true }).eq('id', target.id);
      if (on.error) throw on.error;
      await saveSetting({ semester_aktif: semester, tahun_ajaran_aktif_id: target.id });
    });
  };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      {active ? (
        <div className={card}>
          <p className="text-xs font-semibold text-slate-500">Tahun Ajaran Berjalan</p>
          <p className="mt-1 text-2xl font-black text-slate-900">{current?.nama || 'Belum ditentukan'}</p>
          <p className="mt-4 text-xs text-slate-500">Semester saat ini</p>
          <p className="text-lg font-extrabold text-emerald-700">{active}</p>
          {isAdmin && <button disabled={busy} onClick={() => void finish()} className={`${button} mt-5 border border-rose-200 bg-rose-50 text-rose-700`}>Akhiri Semester</button>}
        </div>
      ) : (
        <div className={card}>
          <p className="text-center text-base font-extrabold text-slate-800">
            {last ? `Semester ${last.semester} ${nameOf(last.tahun_ajaran_id)} telah berakhir` : 'Semester telah berakhir'}
          </p>
          {isAdmin && !starting && <button onClick={() => setStarting(true)} className={`${button} mt-5 bg-[#087F49] text-white`}>Mulai Semester Baru</button>}
          {isAdmin && starting && (
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-bold text-slate-600">Tahun Ajaran
                <select className={`${field} mt-1`} value={year} onChange={e => setYear(e.target.value)}>{options.map(o => <option key={o}>{o}</option>)}</select>
              </label>
              <label className="block text-xs font-bold text-slate-600">Semester
                <select className={`${field} mt-1`} value={semester} onChange={e => setSemester(e.target.value)}><option>Ganjil</option><option>Genap</option></select>
              </label>
              <button disabled={busy} onClick={() => void start()} className={`${button} bg-[#087F49] text-white`}>{busy ? 'Menyimpan…' : 'Mulai'}</button>
            </div>
          )}
        </div>
      )}
      {ended.length > 0 && <h3 className="pt-2 text-sm font-extrabold text-slate-800">Riwayat Tahun Ajaran & Semester</h3>}
      {ended.map(item => (
        <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-sm font-bold text-slate-700">{nameOf(item.tahun_ajaran_id)} · {item.semester}</p>
            <p className="text-[11px] text-slate-500">{date(item.mulai)} – {date(item.selesai)}</p>
          </div>
          <span className="text-[10px] font-semibold text-slate-400">Selesai</span>
        </div>
      ))}
    </div>
  );
};
