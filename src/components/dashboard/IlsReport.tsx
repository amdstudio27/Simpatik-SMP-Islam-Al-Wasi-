import React, { useEffect, useState } from 'react';
import { canonicalSupabase } from '../../lib/supabase';

/**
 * Laporan Islamic Life Skill.
 * Ganjil: kelas 7/8/9 diukur sampai Level 1/3/5. Genap: sampai Level 2/4/6.
 * Dihitung dari setoran semua semester. Angka sekolah = rata-rata persentase tiga kelas.
 * Peringatan hanya untuk siswa yang belum menuntaskan level semester-semester sebelumnya.
 */
type Item = { key: string; level: number };
type Siswa = { id: number; nama: string; tingkat: number; selesai: string[] };

const KELAS = [7, 8, 9];
const romawi = (k: number) => (k === 7 ? 'VII' : k === 8 ? 'VIII' : 'IX');

export const IlsReport: React.FC<{ academicYear: string; semester: string }> = ({ academicYear, semester }) => {
  const [data, setData] = useState<{ items: Item[]; siswa: Siswa[] } | null>(null);
  const [error, setError] = useState('');
  const [buka, setBuka] = useState(false);
  const [kelas, setKelas] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    canonicalSupabase.rpc('laporan_ils').then(({ data: hasil, error: gagal }) => {
      if (!active) return;
      if (gagal) setError(gagal.message);
      else setData(hasil as any);
    });
    return () => { active = false; };
  }, []);

  const genap = String(semester).toLowerCase() === 'genap';
  const target = (k: number) => (k - 7) * 2 + (genap ? 2 : 1);
  const items = data?.items || [];

  const laporan = KELAS.map((k) => {
    const wajib = items.filter((i) => i.level <= target(k));
    const siswa = (data?.siswa || []).filter((s) => s.tingkat === k).map((s) => {
      const done = new Set(s.selesai);
      const selesai = wajib.filter((i) => done.has(i.key)).length;
      const belum = wajib.find((i) => !done.has(i.key));
      // Level pertama yang belum tuntas dari semester-semester sebelumnya.
      const tertinggal = belum && belum.level < target(k) ? Math.min(...wajib.filter((i) => !done.has(i.key)).map((i) => i.level)) : 0;
      return { ...s, selesai, total: wajib.length, persen: wajib.length ? (selesai / wajib.length) * 100 : 0, tertinggal };
    }).sort((a, b) => b.persen - a.persen || a.nama.localeCompare(b.nama, 'id'));
    const persen = siswa.length ? siswa.reduce((n, s) => n + s.persen, 0) / siswa.length : 0;
    return { k, siswa, persen };
  });
  const berisi = laporan.filter((l) => l.siswa.length);
  const sekolah = berisi.length ? berisi.reduce((n, l) => n + l.persen, 0) / berisi.length : 0;
  const peringatan = laporan.flatMap((l) => l.siswa.filter((s) => s.tertinggal).map((s) => ({ ...s, tingkat: l.k })));
  const pilih = laporan.find((l) => l.k === kelas);

  const bar = (persen: number) => (
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0B8F4D]" style={{ width: `${persen}%` }} /></div>
  );
  const kembali = (label: string, aksi: () => void) => <button type="button" onClick={aksi} className="text-xs font-bold text-[#087F49]">← {label}</button>;

  return (
    <section className="overflow-hidden rounded-[24px] border border-[#D5EADB] bg-white shadow-sm">
      <div className="bg-[#F1F7FF] px-5 py-4">
        <h2 className="text-base font-extrabold text-slate-800">Islamic Life Skill Siswa</h2>
        <p className="mt-1 text-xs text-slate-500">{academicYear} · Semester {semester}</p>
      </div>
      <div className="space-y-3 p-5">
        {error ? <p className="rounded-xl bg-rose-50 p-4 text-xs text-rose-700">Laporan belum dapat dimuat: {error}</p>
        : !data ? <p className="p-4 text-center text-xs text-slate-500">Memuat laporan ILS…</p>
        : !buka ? (
          <button type="button" onClick={() => setBuka(true)} className="w-full rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-left">
            <p className="text-xs font-bold text-slate-600">Pencapaian gabungan tiga kelas</p>
            <p className="mt-1 text-3xl font-black text-[#087F49]">{Math.round(sekolah)}%</p>
            {bar(sekolah)}
            <p className="mt-2 text-[10px] text-slate-500">Ketuk untuk melihat per kelas</p>
          </button>
        ) : !pilih ? (
          <>
            {kembali('Ringkasan', () => setBuka(false))}
            {laporan.map((l) => (
              <button key={l.k} type="button" onClick={() => setKelas(l.k)} className="w-full rounded-xl border border-slate-100 p-3 text-left">
                <div className="flex items-center justify-between"><span className="text-sm font-extrabold text-slate-800">Kelas {romawi(l.k)}</span><span className="text-lg font-black text-[#087F49]">{Math.round(l.persen)}%</span></div>
                <p className="text-[10px] text-slate-500">Target sampai Level {target(l.k)} · {l.siswa.length} siswa</p>
                {bar(l.persen)}
              </button>
            ))}
          </>
        ) : (
          <>
            {kembali('Daftar kelas', () => setKelas(null))}
            <p className="text-xs font-extrabold text-slate-700">Peringkat Kelas {romawi(pilih.k)}</p>
            <div className="max-h-[420px] space-y-2 overflow-y-auto">
              {pilih.siswa.map((s, i) => (
                <div key={s.id} className={`rounded-xl border p-3 ${s.tertinggal ? 'border-amber-200 bg-amber-50/60' : 'border-slate-100'}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-xs font-bold text-slate-800">{i + 1}. {s.nama}</p>
                    <strong className="text-sm text-[#087F49]">{Math.round(s.persen)}%</strong>
                  </div>
                  <p className="text-[10px] text-slate-500">{s.selesai}/{s.total} butir{s.tertinggal ? ` · tertinggal di Level ${s.tertinggal}` : ''}</p>
                  {bar(s.persen)}
                </div>
              ))}
            </div>
          </>
        )}
        {data && (
          <div className="border-t border-slate-100 pt-3">
            <h3 className="text-sm font-extrabold text-amber-900">Peringatan tertinggal level ({peringatan.length})</h3>
            {peringatan.length ? (
              <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                {peringatan.map((s) => (
                  <div key={s.id} className="rounded-xl border border-amber-100 p-3">
                    <p className="text-xs font-bold text-slate-800">{s.nama}</p>
                    <p className="text-[10px] text-slate-500">Kelas {romawi(s.tingkat)} · Level {s.tertinggal} belum tuntas</p>
                  </div>
                ))}
              </div>
            ) : <p className="mt-1 text-xs text-slate-500">Tidak ada siswa yang tertinggal dari level semester sebelumnya.</p>}
          </div>
        )}
      </div>
    </section>
  );
};
