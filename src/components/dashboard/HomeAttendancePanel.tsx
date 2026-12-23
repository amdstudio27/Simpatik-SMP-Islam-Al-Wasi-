import React, { useEffect, useMemo, useState } from 'react';
import { Presentation, Printer, X } from 'lucide-react';
import { supabase, SIMPATIK_TABLES } from '../../lib/supabase';
import { getClassLevel } from '../../lib/classes';
import {
  AbsensiRow,
  localDateString,
  resolveDailyStatuses,
  studentStatusFromDb,
  summarizeStudentDays,
} from '../../lib/attendanceSummary';
import type { AttendanceStatus } from '../../types';

/** Panel Home: hanya melihat dan mencetak presensi. Tidak ada jalur untuk mengisi. */
type Period = 'hari' | 'pekan' | 'bulan' | 'pilih' | 'semester';
type Pupil = { id: string; name: string; level: string };

const STATUSES: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpa'];
const COLORS: Record<AttendanceStatus, string> = { Hadir: '#0B8F4D', Izin: '#E9A23B', Sakit: '#3985D6', Alpa: '#E05252' };
const LEVELS = ['VII', 'VIII', 'IX'];
const PERIODS: [Period, string][] = [['hari', 'Harian'], ['pekan', 'Pekan'], ['bulan', 'Bulan'], ['pilih', 'Pilih bulan'], ['semester', 'Semester']];

const toDate = (value: string) => new Date(value + 'T00:00:00');
const longDate = (value: string) => toDate(value).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthLabel = (key: string) => toDate(key + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
const percent = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);
const escapeHtml = (value: unknown) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c]);

function weekStart(value: string): string {
  const date = toDate(value);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return localDateString(date);
}

function datesBetween(from: string, to: string): string[] {
  const result: string[] = [];
  for (const date = toDate(from); localDateString(date) <= to; date.setDate(date.getDate() + 1)) result.push(localDateString(date));
  return result;
}

const monthDates = (key: string) => {
  const [year, month] = key.split('-').map(Number);
  return datesBetween(key + '-01', localDateString(new Date(year, month, 0)));
};

async function loadPupils(): Promise<Pupil[]> {
  const { data, error } = await supabase.from('siswa').select('id,nama,status,is_aktif,kelas(nama,tingkat)').order('nama');
  if (error) throw new Error(error.message);
  return (data || [])
    .filter((row: any) => studentStatusFromDb(row.status, row.is_aktif !== false) === 'Aktif')
    .map((row: any) => ({ id: String(row.id), name: String(row.nama || ''), level: getClassLevel(String(row.kelas?.nama || row.kelas?.tingkat || '')) }));
}

type Filter = { from: string; to: string } | { academicYear: string; semester: string };

async function loadRows(filter: Filter): Promise<AbsensiRow[]> {
  const rows: AbsensiRow[] = [];
  for (let start = 0; ; start += 1000) {
    let query = supabase.from(SIMPATIK_TABLES.attendance).select('id,siswa_id,tanggal,status,updated_at');
    query = 'from' in filter
      ? query.gte('tanggal', filter.from).lte('tanggal', filter.to)
      : query.eq('tahun_ajaran', filter.academicYear).eq('semester', filter.semester);
    const { data, error } = await query.order('id').range(start, start + 999);
    if (error) throw new Error(error.message);
    for (const row of (data || []) as any[]) {
      const status = STATUSES.find((item) => item.toLowerCase() === String(row.status).toLowerCase());
      if (status) rows.push({ id: Number(row.id), studentId: String(row.siswa_id), date: String(row.tanggal), status, updatedAt: String(row.updated_at || '') });
    }
    if ((data || []).length < 1000) return rows;
  }
}

export const HomeAttendancePanel: React.FC<{ academicYear: string; semester: string }> = ({ academicYear, semester }) => {
  const [period, setPeriod] = useState<Period>('hari');
  const [anchor, setAnchor] = useState(localDateString());
  const [level, setLevel] = useState('Semua');
  const [months, setMonths] = useState<string[]>([localDateString().slice(0, 7)]);
  const [listFilter, setListFilter] = useState('Tidak hadir');
  const [picked, setPicked] = useState('');
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<{ key: string; pupils: Pupil[]; rows: AbsensiRow[] } | null>(null);
  const [error, setError] = useState('');
  const [showPresentation, setShowPresentation] = useState(false);

  const semesterMonths = useMemo(() => {
    const startYear = Number(academicYear.slice(0, 4)) || new Date().getFullYear();
    const year = semester === 'Genap' ? startYear + 1 : startYear;
    const first = semester === 'Genap' ? 1 : 7;
    return Array.from({ length: 6 }, (_, index) => `${year}-${String(first + index).padStart(2, '0')}`);
  }, [academicYear, semester]);

  const dates = useMemo(() => {
    if (period === 'hari') return [anchor];
    if (period === 'pekan') {
      const start = weekStart(anchor);
      const end = toDate(start);
      end.setDate(end.getDate() + 6);
      return datesBetween(start, localDateString(end));
    }
    if (period === 'bulan') return monthDates(anchor.slice(0, 7));
    if (period === 'pilih') return [...months].sort().flatMap(monthDates);
    return [];
  }, [period, anchor, months]);

  const queryKey = [period, dates[0], dates[dates.length - 1], academicYear, semester, reload].join('|');

  useEffect(() => {
    let active = true;
    setError('');
    const filter: Filter | null = period === 'semester'
      ? { academicYear, semester }
      : dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null;
    Promise.all([loadPupils(), filter ? loadRows(filter) : Promise.resolve([])])
      .then(([pupils, rows]) => { if (active) setData({ key: queryKey, pupils, rows }); })
      .catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [queryKey]);

  const loading = !error && data?.key !== queryKey;
  const pupils = (data?.pupils || []).filter((pupil) => level === 'Semua' || pupil.level === level);
  const ids = new Set(pupils.map((pupil) => pupil.id));
  const rows = (data?.rows || []).filter((row) => ids.has(row.studentId) && (period === 'semester' || dates.includes(row.date)));
  const daily = Array.from(resolveDailyStatuses(rows).values());
  const perStudent = summarizeStudentDays(rows);
  const statusOfDay = new Map(daily.filter((row) => row.date === anchor).map((row) => [row.studentId, row.status]));

  const byDate = new Map<string, { hadir: number; total: number }>();
  daily.forEach((row) => {
    const item = byDate.get(row.date) || { hadir: 0, total: 0 };
    item.total++;
    if (row.status === 'Hadir') item.hadir++;
    byDate.set(row.date, item);
  });

  const totals = STATUSES.map((status) => [status, daily.filter((row) => row.status === status).length] as const);

  // Ringkasan Home memakai data siswa dan presensi dari sumber yang sama.
  const allPupils = data?.pupils || [];
  const allRows = (data?.rows || []).filter((row) => period === 'semester' || dates.includes(row.date));
  const allDaily = Array.from(resolveDailyStatuses(allRows).values());
  const allStatusOfDay = new Map(allDaily.filter((row) => row.date === anchor).map((row) => [row.studentId, row.status]));
  const homeTotals = STATUSES.map((status) => [status, allDaily.filter((row) => row.status === status).length] as const);
  const classSummaries = LEVELS.map((classLevel) => {
    const roster = allPupils.filter((pupil) => pupil.level === classLevel);
    const counts = STATUSES.map((status) => [status, period === 'hari'
      ? roster.filter((pupil) => allStatusOfDay.get(pupil.id) === status).length
      : allDaily.filter((row) => row.status === status && roster.some((pupil) => pupil.id === row.studentId)).length] as const);
    const recorded = period === 'hari' ? roster.filter((pupil) => allStatusOfDay.has(pupil.id)).length : counts.reduce((sum, [, count]) => sum + count, 0);
    return { level: classLevel, total: roster.length, counts, recorded };
  });
  const notYet = pupils.length - statusOfDay.size;
  const dayList = pupils
    .map((pupil) => ({ ...pupil, status: statusOfDay.get(pupil.id) || 'Belum diabsen' }))
    .filter((item) => listFilter === 'Semua' || (listFilter === 'Tidak hadir' ? ['Izin', 'Sakit', 'Alpa'].includes(item.status) : item.status === listFilter));

  const recap = pupils
    .map((pupil) => {
      const sum = perStudent.get(pupil.id);
      return { ...pupil, sum, rate: sum ? percent(sum.Hadir, sum.days) : null };
    })
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.name.localeCompare(b.name, 'id'));

  const weeks = new Map<string, { hadir: number; total: number }>();
  Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b)).forEach(([date, item]) => {
    const key = weekStart(date);
    const sum = weeks.get(key) || { hadir: 0, total: 0 };
    weeks.set(key, { hadir: sum.hadir + item.hadir, total: sum.total + item.total });
  });
  const trend = Array.from(weeks.entries()).map(([week, item]) => ({ week, rate: percent(item.hadir, item.total) }));
  const pointX = (index: number) => (trend.length === 1 ? 150 : 12 + (index * 276) / (trend.length - 1));
  const pointY = (rate: number) => 108 - rate;

  const periodLabel = period === 'hari' ? longDate(anchor)
    : period === 'semester' ? `Semester ${semester} ${academicYear}`
    : period === 'bulan' ? monthLabel(anchor.slice(0, 7))
    : period === 'pilih' ? [...months].sort().map(monthLabel).join(', ')
    : `${longDate(dates[0])} s.d. ${longDate(dates[dates.length - 1])}`;

  const print = () => {
    const page = window.open('', '_blank');
    if (!page) { setError('Jendela cetak diblokir. Izinkan pop-up lalu coba lagi.'); return; }
    const head = period === 'hari'
      ? ['No', 'Nama', 'Kelas', 'Status']
      : ['No', 'Nama', 'Kelas', 'Hadir', 'Izin', 'Sakit', 'Alpa', '% Hadir'];
    const body = period === 'hari'
      ? pupils.map((p, i) => [i + 1, p.name, p.level, statusOfDay.get(p.id) || 'Belum diabsen'])
      : recap.map((p, i) => [i + 1, p.name, p.level, p.sum?.Hadir ?? 0, p.sum?.Izin ?? 0, p.sum?.Sakit ?? 0, p.sum?.Alpa ?? 0, p.rate == null ? '-' : p.rate + '%']);
    const summary = totals.map(([status, count]) => `${status}: ${count}`).join(' | ') + (period === 'hari' ? ` | Belum diabsen: ${notYet}` : ' (hari-siswa)');
    page.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Presensi Siswa</title><style>body{font:12px Arial,sans-serif;margin:20px;color:#000}h1,p{text-align:center;margin:4px}h1{font-size:16px}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #444;padding:4px 6px}thead{display:table-header-group}</style></head><body><h1>SMP Islam Al-Wasi'</h1><p><b>Rekap Presensi Siswa</b></p><p>${escapeHtml(periodLabel)} - ${level === 'Semua' ? 'Semua kelas' : 'Kelas ' + level}</p><p>${escapeHtml(summary)}</p><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table><p style="text-align:right">Dicetak ${escapeHtml(longDate(localDateString()))}</p></body></html>`);
    page.document.close();
    page.focus();
    window.setTimeout(() => page.print(), 300);
  };

  const chip = (selected: boolean) => `rounded-lg px-3 py-1.5 text-xs font-bold ${selected ? 'bg-[#076B3A] text-white' : 'bg-slate-100 text-slate-600'}`;

  return (
    <section className="overflow-hidden rounded-[24px] border border-[#D5EADB] bg-white shadow-sm">
      <div className="bg-[#E3F7EC] px-5 py-4">
        <h2 className="text-lg font-extrabold text-[#075B3A]">Laporan Kehadiran Siswa</h2>
        <p className="mt-1 text-xs text-slate-500">{periodLabel}</p>
      </div>
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          {PERIODS.map(([key, label]) => <button key={key} type="button" className={chip(period === key)} onClick={() => { setPeriod(key); setPicked(''); }}>{label}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(period === 'hari' || period === 'pekan' || period === 'bulan') && <input type="date" aria-label="Tanggal" value={anchor} onChange={(e) => { if (e.target.value) { setAnchor(e.target.value); setPicked(''); } }} className="rounded-lg border border-slate-200 px-2 py-1.5" />}
          <select aria-label="Kelas" value={level} onChange={(e) => setLevel(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5">
            {['Semua', ...LEVELS].map((item) => <option key={item} value={item}>{item === 'Semua' ? 'Semua kelas' : 'Kelas ' + item}</option>)}
          </select>
          <button type="button" className={chip(false)} onClick={() => setReload((n) => n + 1)}>Segarkan</button>

        </div>
        {period === 'pilih' && <div className="flex flex-wrap gap-2">
          {semesterMonths.map((key) => <button key={key} type="button" aria-pressed={months.includes(key)} className={chip(months.includes(key))} onClick={() => setMonths((list) => list.includes(key) ? list.filter((item) => item !== key) : [...list, key])}>{monthLabel(key)}</button>)}
        </div>}

        {error ? <p className="rounded-xl bg-rose-50 p-4 text-xs text-rose-700">Gagal memuat: {error}</p>
        : loading ? <p className="p-6 text-center text-xs text-slate-500">Memuat presensi...</p>
        : <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {homeTotals.map(([status, count]) => <div key={status} className="min-h-[92px] rounded-2xl border border-slate-100 bg-white px-3 py-3 shadow-sm">
              <p className="text-xs font-bold text-slate-500">{status}</p>
              <p className="mt-1 text-3xl font-black" style={{ color: COLORS[status] }}>{count}</p>
            </div>)}
          </div>
          <div className="space-y-2">
            {classSummaries.map((summary) => <article key={summary.level} className="rounded-2xl border border-[#DCEDE2] bg-[#FBFEFC] px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold text-[#075B3A]">Kelas {summary.level}</h3>
                <span className="text-[11px] font-semibold text-slate-400">{summary.total} siswa</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {summary.counts.map(([status, count]) => <span key={status} className="text-xs font-semibold" style={{ color: COLORS[status] }}>{status}: {count}</span>)}
              </div>
              <p className="mt-1 text-[10px] text-slate-400">{period === 'hari' ? 'Sudah diabsen: ' + summary.recorded + ' dari ' + summary.total + ' siswa' : summary.recorded + ' catatan status pada periode ini'}</p>
            </article>)}
          </div>

          {period === 'hari' && <>
            <p className="text-xs text-slate-500">Belum diabsen: <b>{notYet}</b> dari {pupils.length} siswa</p>
            {LEVELS.filter((item) => level === 'Semua' || item === level).map((item) => {
              const roster = pupils.filter((pupil) => pupil.level === item);
              const counts = STATUSES.map((status) => [status, roster.filter((pupil) => statusOfDay.get(pupil.id) === status).length] as const);
              const recorded = counts.reduce((sum, [, count]) => sum + count, 0);
              return <div key={item}>
                <div className="mb-1 flex justify-between text-xs font-bold text-slate-700"><span>Kelas {item}</span><span>{recorded ? `${counts[0][1]}/${roster.length} hadir` : 'Belum diabsen'}</span></div>
                <div className="flex h-4 overflow-hidden rounded-full bg-slate-200">
                  {counts.map(([status, count]) => <div key={status} style={{ width: `${roster.length ? (count / roster.length) * 100 : 0}%`, backgroundColor: COLORS[status] }} />)}
                </div>
                <p className="mt-1 text-[10px] text-slate-500">{counts.map(([status, count]) => `${status} ${count}`).join(' · ')} · Belum {roster.length - recorded}</p>
              </div>;
            })}
            <div className="flex flex-wrap gap-2">
              {['Tidak hadir', ...STATUSES, 'Belum diabsen', 'Semua'].map((item) => <button key={item} type="button" className={chip(listFilter === item)} onClick={() => setListFilter(item)}>{item}</button>)}
            </div>
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
              {dayList.length ? dayList.map((item) => <div key={item.id} className="flex justify-between gap-2 text-xs">
                <span className="min-w-0 truncate font-semibold text-slate-700">{item.name} <span className="font-normal text-slate-400">{item.level}</span></span>
                <span className="shrink-0 font-bold" style={{ color: COLORS[item.status as AttendanceStatus] || '#64748B' }}>{item.status}</span>
              </div>) : <p className="text-center text-xs text-slate-500">Tidak ada siswa pada daftar ini.</p>}
            </div>
          </>}

          {(period === 'pekan' || period === 'bulan' || period === 'pilih') && [...new Set(dates.map((date) => date.slice(0, 7)))].map((month) => {
            const days = dates.filter((date) => date.startsWith(month));
            return <div key={month}>
              <p className="mb-1 text-xs font-bold text-slate-700">{monthLabel(month)}</p>
              <div className="grid grid-cols-7 gap-1 text-center">
                {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((day) => <span key={day} className="text-[9px] font-bold text-slate-400">{day}</span>)}
                {Array.from({ length: (toDate(days[0]).getDay() + 6) % 7 }, (_, i) => <span key={'kosong' + i} />)}
                {days.map((date) => {
                  const item = byDate.get(date);
                  const rate = item ? percent(item.hadir, item.total) : null;
                  const color = rate == null ? 'bg-slate-100 text-slate-400' : rate >= 95 ? 'bg-emerald-700 text-white' : rate >= 85 ? 'bg-emerald-500 text-white' : rate >= 75 ? 'bg-amber-300 text-slate-900' : 'bg-rose-500 text-white';
                  return <button key={date} type="button" onClick={() => setPicked(date)} className={`rounded-md py-1 text-[10px] leading-tight ${color} ${picked === date ? 'ring-2 ring-slate-800' : ''}`}>
                    <b>{Number(date.slice(8))}</b><br />{rate == null ? '-' : rate + '%'}
                  </button>;
                })}
              </div>
            </div>;
          })}
          {picked && period !== 'semester' && period !== 'hari' && <div className="rounded-xl bg-slate-50 p-3 text-xs">
            <p className="font-bold text-slate-700">{longDate(picked)}</p>
            {daily.filter((row) => row.date === picked && row.status !== 'Hadir').map((row) => <p key={row.studentId}>{pupils.find((p) => p.id === row.studentId)?.name}: <b style={{ color: COLORS[row.status] }}>{row.status}</b></p>)}
            {!daily.some((row) => row.date === picked && row.status !== 'Hadir') && <p className="text-slate-500">{byDate.has(picked) ? 'Semua yang tercatat hadir.' : 'Belum ada presensi.'}</p>}
          </div>}

          {period === 'semester' && (trend.length ? <div>
            <p className="mb-1 text-xs font-bold text-slate-700">Tren kehadiran per pekan (%)</p>
            <svg viewBox="0 0 300 125" className="w-full" role="img" aria-label="Grafik tren kehadiran">
              <line x1="6" x2="294" y1="108" y2="108" stroke="#CBD5E1" />
              <polyline fill="none" stroke="#0B8F4D" strokeWidth="2" points={trend.map((t, i) => `${pointX(i)},${pointY(t.rate)}`).join(' ')} />
              {trend.map((t, i) => <g key={t.week}>
                <circle cx={pointX(i)} cy={pointY(t.rate)} r="2.5" fill="#0B8F4D" />
                {(trend.length <= 8 || i % 4 === 0 || i === trend.length - 1) && <>
                  <text x={pointX(i)} y={pointY(t.rate) - 5} fontSize="7" textAnchor="middle">{t.rate}</text>
                  <text x={pointX(i)} y="119" fontSize="6" textAnchor="middle" fill="#64748B">{t.week.slice(8)}/{t.week.slice(5, 7)}</text>
                </>}
              </g>)}
            </svg>
          </div> : <p className="text-center text-xs text-slate-500">Belum ada presensi semester ini.</p>)}

          {period !== 'hari' && <div className="max-h-80 overflow-auto rounded-xl border border-slate-100">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="p-2">Nama</th><th>H</th><th>I</th><th>S</th><th>A</th><th>%</th></tr></thead>
              <tbody>{recap.map((p) => <tr key={p.id} className="border-t border-slate-100">
                <td className="p-2 font-semibold">{p.name} <span className="font-normal text-slate-400">{p.level}</span></td>
                <td>{p.sum?.Hadir ?? 0}</td><td>{p.sum?.Izin ?? 0}</td><td>{p.sum?.Sakit ?? 0}</td><td>{p.sum?.Alpa ?? 0}</td>
                <td className="pr-2 font-bold">{p.rate == null ? '-' : p.rate}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </>}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
          <button type="button" disabled={loading || !!error} onClick={() => setShowPresentation(true)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#0B8F4D] bg-white px-4 py-3 text-sm font-extrabold text-[#076B3A] disabled:opacity-50"><Presentation size={17} />Presentasikan</button>
          <button type="button" disabled={loading || !!error || (!dates.length && period !== 'semester')} onClick={print} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#076B3A] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50"><Printer size={17} />Cetak</button>
        </div>
      </div>
      {showPresentation && !loading && !error && <div className="fixed inset-0 z-[250] flex items-center justify-center overflow-y-auto bg-slate-950 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Presentasi laporan kehadiran siswa">
        <div className="w-full max-w-5xl space-y-6 rounded-3xl bg-white p-5 shadow-2xl sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-widest text-[#0B8F4D]">SMP Islam Al-Wasi'</p><h2 className="mt-1 text-xl font-black text-slate-900 sm:text-3xl">Laporan Kehadiran Siswa</h2><p className="mt-1 text-sm text-slate-500">{periodLabel}</p></div>
            <button type="button" onClick={() => setShowPresentation(false)} aria-label="Tutup presentasi" className="rounded-full bg-slate-100 p-2 text-slate-700"><X size={20} /></button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {homeTotals.map(([status, count]) => <div key={status} className="rounded-2xl bg-slate-50 p-4 text-center"><p className="text-sm font-bold text-slate-500">{status}</p><p className="mt-2 text-4xl font-black" style={{ color: COLORS[status] }}>{count}</p></div>)}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {classSummaries.map((summary) => <div key={summary.level} className="rounded-2xl border border-[#DCEDE2] bg-[#FBFEFC] p-4"><h3 className="text-lg font-black text-[#075B3A]">Kelas {summary.level}</h3><p className="mt-1 text-xs text-slate-400">{summary.total} siswa</p><div className="mt-4 space-y-2">{summary.counts.map(([status, count]) => <div key={status} className="flex justify-between text-sm"><span style={{ color: COLORS[status] }}>{status}</span><b>{count}</b></div>)}</div></div>)}
          </div>
          <div className="text-right"><button type="button" onClick={() => setShowPresentation(false)} className="rounded-xl bg-[#076B3A] px-5 py-2.5 text-sm font-bold text-white">Tutup presentasi</button></div>
        </div>
      </div>}
    </section>
  );
};
