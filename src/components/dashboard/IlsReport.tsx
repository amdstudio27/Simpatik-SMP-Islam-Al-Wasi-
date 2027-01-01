import React, { useEffect, useState } from 'react';
import { useData } from '../../context/DataContext';
import { canonicalSupabase as db } from '../../lib/supabase';

// Laporan ILS: target kumulatif per kelas. Ganjil: VII=1, VIII=3, IX=5. Genap: 2, 4, 6.
type Siswa = { id: number; name: string; kelas: number; persen: number; selesai: number; butir: number; total: number; tertinggal: number[] };
export type Kelas = { kelas: number; target: number; persen: number; siswa: Siswa[] };
export type Ils = { status: 'loading' | 'ready' | 'error'; kelas: Kelas[]; total: number; tertinggal: Siswa[] };

const roman: Record<number, string> = { 7: 'VII', 8: 'VIII', 9: 'IX' };
const mean = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);

async function allRows(query: () => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query().range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

export function useIlsReport(): Ils {
  const { settings } = useData();
  const [ils, setIls] = useState<Ils>({ status: 'loading', kelas: [], total: 0, tertinggal: [] });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const year = settings.activeAcademicYear;
        const genap = settings.activeSemester.toLowerCase() === 'genap';
        const [years, items, rows, students] = await Promise.all([
          allRows(() => db.from('tahun_ajaran').select('id,nama').order('id')),
          allRows(() => db.from('guru_wali_ils_item').select('item_key,level').order('item_key')),
          allRows(() => db.from('setoran_guru_wali_level').select('siswa_id,level,checklist,tahun_ajaran_id,semester').order('siswa_id').order('level').order('tahun_ajaran_id').order('semester')),
          allRows(() => db.from('siswa').select('id,nama,kelas(tingkat)').eq('is_aktif', true).eq('status', 'disetujui').order('id')),
        ]);
        const yearName = new Map(years.map(y => [y.id, String(y.nama)]));
        // Setoran semester/tahun sebelumnya tetap dihitung (level yang sudah tuntas tidak hangus).
        const done = new Map<number, Set<string>>();
        rows.forEach(r => {
          const name = yearName.get(r.tahun_ajaran_id) || '';
          const counted = name < year || (name === year && (genap || String(r.semester).toLowerCase() === 'ganjil'));
          if (!counted) return;
          const set = done.get(r.siswa_id) || new Set<string>();
          items.forEach(i => { if (i.level === r.level && r.checklist?.[i.item_key] === true) set.add(i.item_key); });
          done.set(r.siswa_id, set);
        });
        const kelas = [7, 8, 9].map(k => {
          const target = (k - 7) * 2 + (genap ? 2 : 1);
          const goal = items.filter(i => i.level <= target);
          const siswa: Siswa[] = students.filter(s => Number(s.kelas?.tingkat) === k).map(s => {
            const set = done.get(s.id) || new Set<string>();
            const selesai = goal.filter(i => set.has(i.item_key)).length;
            const tertinggal = Array.from(new Set<number>(goal.filter(i => i.level < target && !set.has(i.item_key)).map(i => i.level))).sort();
            return { id: s.id, name: String(s.nama || 'Tanpa nama'), kelas: k, selesai, butir: goal.length, total: set.size, persen: goal.length ? selesai / goal.length * 100 : 0, tertinggal };
          }).sort((a, b) => b.persen - a.persen || b.total - a.total || a.name.localeCompare(b.name, 'id'));
          return { kelas: k, target, siswa, persen: mean(siswa.map(s => s.persen)) };
        });
        const tertinggal = kelas.flatMap(k => k.siswa).filter(s => s.tertinggal.length);
        if (active) setIls({ status: 'ready', kelas, total: mean(kelas.filter(k => k.siswa.length).map(k => k.persen)), tertinggal });
      } catch (error) {
        console.warn('Laporan ILS gagal dimuat:', error);
        if (active) setIls({ status: 'error', kelas: [], total: 0, tertinggal: [] });
      }
    })();
    return () => { active = false; };
  }, [settings.activeAcademicYear, settings.activeSemester]);

  return ils;
}

const card = 'w-full rounded-2xl border border-[#D5EADB] bg-white p-3 text-left';

export function IlsReport({ ils, kelas, onPick }: { ils: Ils; kelas: number; onPick: (k: number) => void }) {
  if (ils.status !== 'ready') return <p className={card}>{ils.status === 'loading' ? 'Memuat laporan...' : 'Laporan ILS belum dapat dimuat.'}</p>;
  const selected = ils.kelas.find(k => k.kelas === kelas);
  if (!selected) return (
    <div className="space-y-3">
      <div className={card}><p className="text-xs text-slate-500">Rata-rata 3 kelas</p><p className="text-3xl font-black text-[#087F49]">{Math.round(ils.total)}%</p></div>
      {ils.kelas.map(k => (
        <button key={k.kelas} type="button" onClick={() => onPick(k.kelas)} className={card}>
          <span className="flex justify-between text-sm font-extrabold text-slate-800"><span>Kelas {roman[k.kelas]}</span><span>{Math.round(k.persen)}%</span></span>
          <span className="block text-[11px] text-slate-500">Target Level {k.target} · {k.siswa.length} siswa</span>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-slate-100"><span className="block h-full bg-[#0B8F4D]" style={{ width: `${k.persen}%` }} /></span>
        </button>
      ))}
    </div>
  );
  return (
    <div className="space-y-2">
      <p className="text-sm font-extrabold text-slate-800">Peringkat Kelas {roman[kelas]} · {Math.round(selected.persen)}%</p>
      {selected.siswa.map((s, i) => (
        <div key={s.id} className={`${card} flex items-center gap-3`}>
          <b className="w-6 text-xs text-slate-500">{i + 1}</b>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-slate-800">{s.name}</span>
            <span className="block text-[10px] text-slate-500">{s.selesai}/{s.butir} butir{s.tertinggal.length ? ` · belum tuntas Level ${s.tertinggal.join(', ')}` : ''}</span>
          </span>
          <b className="text-sm text-[#087F49]">{Math.round(s.persen)}%</b>
        </div>
      ))}
    </div>
  );
}

export function IlsWarnings({ ils }: { ils: Ils }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-extrabold text-slate-800">Tertinggal level ILS ({ils.status === 'ready' ? ils.tertinggal.length : '…'} siswa)</p>
      {ils.status === 'error' && <p className={card}>Laporan ILS belum dapat dimuat.</p>}
      {ils.status === 'ready' && !ils.tertinggal.length && <p className={card}>Tidak ada siswa yang tertinggal level.</p>}
      {ils.tertinggal.map(s => (
        <div key={s.id} className={card}>
          <p className="text-xs font-bold text-slate-800">{s.name}</p>
          <p className="text-[10px] text-amber-700">Kelas {roman[s.kelas]} · belum tuntas Level {s.tertinggal.join(', ')}</p>
        </div>
      ))}
    </div>
  );
}
