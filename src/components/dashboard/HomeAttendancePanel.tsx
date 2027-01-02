import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import attendanceRecapKop from '../../../Alamat  Jl. Kuri Lompo, Desa Nisombalia, Kec. Marusu, Kabupaten Maros 0852 _20270101_221249_0000.svg';
import { CalendarDays, ChevronDown, Presentation, Printer, X } from 'lucide-react';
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
const COLORS: Record<AttendanceStatus, string> = { Hadir: '#0B8F4D', Izin: '#64748B', Sakit: '#3985D6', Alpa: '#E05252' };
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
  const [selectedStatus, setSelectedStatus] = useState<AttendanceStatus | null>(null);
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [classPeriod, setClassPeriod] = useState<'hari' | 'pekan' | 'bulan' | 'semester' | 'tanggal'>('hari');
  const [classDate, setClassDate] = useState(localDateString());
  const [classRows, setClassRows] = useState<AbsensiRow[]>([]);
  const [classLoading, setClassLoading] = useState(false);
  const [classError, setClassError] = useState('');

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

  useEffect(() => {
    if (!selectedClass) return;
    let active = true;
    setClassLoading(true);
    setClassError('');
    let filter: Filter;
    if (classPeriod === 'semester') {
      filter = { academicYear, semester };
    } else {
      let from = classDate;
      let to = classDate;
      if (classPeriod === 'pekan') {
        from = weekStart(classDate);
        const end = toDate(from);
        end.setDate(end.getDate() + 6);
        to = localDateString(end);
      } else if (classPeriod === 'bulan') {
        const datesInMonth = monthDates(classDate.slice(0, 7));
        from = datesInMonth[0];
        to = datesInMonth[datesInMonth.length - 1];
      }
      filter = { from, to };
    }
    loadRows(filter)
      .then((rows) => { if (active) setClassRows(rows); })
      .catch((reason: Error) => { if (active) setClassError(reason.message); })
      .finally(() => { if (active) setClassLoading(false); });
    return () => { active = false; };
  }, [selectedClass, classPeriod, classDate, academicYear, semester, reload]);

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
  const activePupilIds = new Set(allPupils.map((pupil) => pupil.id));
  const allDaily = Array.from(resolveDailyStatuses(allRows).values()).filter((row) => activePupilIds.has(row.studentId));
  const allStatusOfDay = new Map(allDaily.filter((row) => row.date === anchor).map((row) => [row.studentId, row.status]));
  const homeTotals = STATUSES.map((status) => [status, allDaily.filter((row) => row.status === status).length] as const);
  const classPupils = allPupils.filter((pupil) => pupil.level === selectedClass);
  const classPupilIds = new Set(classPupils.map((pupil) => pupil.id));
  const classDaily = Array.from(resolveDailyStatuses(classRows).values()).filter((row) => classPupilIds.has(row.studentId));
  const classCounts = STATUSES.map((status) => [status, classDaily.filter((row) => row.status === status).length] as const);
  const classHadir = classDaily.filter((row) => row.status === 'Hadir').length;
  const classPercent = percent(classHadir, classDaily.length);
  const classStudentTotals = summarizeStudentDays(classDaily);
  const classPeriodLabel = classPeriod === 'semester' ? `Semester ${semester} ${academicYear}`
    : classPeriod === 'hari' || classPeriod === 'tanggal' ? longDate(classDate)
    : classPeriod === 'bulan' ? monthLabel(classDate.slice(0, 7))
    : `${longDate(weekStart(classDate))} s.d. ${longDate(localDateString(new Date(toDate(weekStart(classDate)).getTime() + 6 * 86400000)))}`;
  const selectedStatusPupils = selectedStatus
    ? allPupils.map((pupil) => ({ ...pupil, days: allDaily.filter((row) => row.studentId === pupil.id && row.status === selectedStatus).length }))
      .filter((pupil) => pupil.days > 0)
      .sort((a, b) => a.level.localeCompare(b.level, 'id') || a.name.localeCompare(b.name, 'id'))
    : [];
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
  const periodField = 'w-full min-h-[52px] appearance-none rounded-2xl border border-[#CFE6D8] bg-gradient-to-br from-white to-[#F1FAF4] py-3 pl-14 pr-11 text-sm font-extrabold text-[#075B3A] shadow-[0_6px_18px_rgba(7,107,58,0.10)] outline-none focus:border-[#0B8F4D] focus:ring-4 focus:ring-emerald-50';
  const periodIcon = <span className="pointer-events-none absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-gradient-to-br from-[#12965A] to-[#05502C] text-white"><CalendarDays size={18} /></span>;

  return (
    <section className="overflow-hidden rounded-[24px] border border-[#D5EADB] bg-white shadow-sm">
      <div className="bg-[#E3F7EC] px-5 py-4">
        <h2 className="text-lg font-extrabold text-[#075B3A]">Laporan Kehadiran Siswa</h2>
        <p className="mt-1 text-xs text-slate-500">{periodLabel}</p>
      </div>
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(period === 'hari' || period === 'pekan' || period === 'bulan') && <input type="date" aria-label="Tanggal" value={anchor} onChange={(e) => { if (e.target.value) { setAnchor(e.target.value); setPicked(''); } }} className="rounded-lg border border-slate-200 px-2 py-1.5" />}
          <select aria-label="Kelas" value={level} onChange={(e) => setLevel(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5">
            {['Semua', ...LEVELS].map((item) => <option key={item} value={item}>{item === 'Semua' ? 'Semua kelas' : 'Kelas ' + item}</option>)}
          </select>
          <button type="button" className={chip(false)} onClick={() => setReload((n) => n + 1)}>Segarkan</button>

        </div>

        {error ? <p className="rounded-xl bg-rose-50 p-4 text-xs text-rose-700">Gagal memuat: {error}</p>
        : loading ? <p className="p-6 text-center text-xs text-slate-500">Memuat presensi...</p>
        : <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {homeTotals.map(([status, count]) => <button key={status} type="button" aria-haspopup="dialog" aria-label={`Lihat siswa aktif dengan status ${status}: ${count}`} onClick={() => setSelectedStatus(status)} className="min-h-[92px] rounded-2xl border border-slate-100 bg-white px-3 py-3 text-left shadow-sm transition hover:border-[#B8DCC5] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B8F4D]">
              <p className="text-xs font-bold text-slate-500">{status}</p>
              <p className="mt-1 text-3xl font-black" style={{ color: COLORS[status] }}>{count}</p>
            </button>)}
          </div>
          <div className="space-y-2">
            {classSummaries.map((summary) => <button key={summary.level} type="button" aria-label={`Buka laporan kehadiran Kelas ${summary.level}`} onClick={() => { setSelectedClass(summary.level); setClassPeriod('hari'); setClassDate(localDateString()); setClassLoading(true); }} className="w-full rounded-2xl border border-[#DCEDE2] bg-[#FBFEFC] px-4 py-3 text-left transition hover:border-[#9BCDB0] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B8F4D]">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold text-[#075B3A]">Kelas {summary.level}</h3>
                <span className="text-[11px] font-semibold text-slate-400">{summary.total} siswa</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {summary.counts.map(([status, count]) => <span key={status} className="text-xs font-semibold" style={{ color: COLORS[status] }}>{status}: {count}</span>)}
              </div>
              <p className="mt-1 text-[10px] text-slate-400">{period === 'hari' ? 'Sudah diabsen: ' + summary.recorded + ' dari ' + summary.total + ' siswa' : summary.recorded + ' catatan status pada periode ini'}</p>
              <p className="mt-2 text-[11px] font-bold text-[#076B3A]">Lihat persentase kehadiran →</p>
            </button>)}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
            <button type="button" disabled={loading || !!error} onClick={() => setShowPresentation(true)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#0B8F4D] bg-white px-4 py-3 text-sm font-extrabold text-[#076B3A] disabled:opacity-50"><Presentation size={17} />Presentasikan</button>
            <button type="button" disabled={loading || !!error || (!dates.length && period !== 'semester')} onClick={print} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#076B3A] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50"><Printer size={17} />Cetak</button>
          </div>
        </>}
      </div>
      {/* Portal ke body: di dalam section Home (isolate) halaman ini tertutup top bar dan menu bawah. */}
      {selectedClass && createPortal(<div className="fixed inset-0 z-[240] flex items-center justify-center overflow-hidden bg-white" role="dialog" aria-modal="true" aria-label={`Laporan kehadiran Kelas ${selectedClass}`}>
        <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-white/70 bg-white shadow-[0_24px_80px_rgba(2,44,28,0.24)]">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-[#F4FBF6] to-white px-4 py-4 sm:px-6">
            <div className="min-w-0"><p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#087F49]">Laporan Kehadiran Siswa</p><h2 className="mt-1 text-xl font-black tracking-tight text-slate-900">Kelas {selectedClass}</h2><p className="mt-1 truncate text-xs font-medium text-slate-500">{classPeriodLabel}</p></div>
            <button type="button" onClick={() => setSelectedClass(null)} aria-label="Tutup laporan kelas" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"><X size={19} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6">
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500">Periode laporan
              <span className="relative mt-2 block">
              {periodIcon}
              <select aria-label="Periode laporan kelas" data-judul="Periode Laporan" value={classPeriod} onChange={(event) => { const value = event.target.value as typeof classPeriod; setClassPeriod(value); if (value !== 'tanggal') setClassDate(localDateString()); }} className={periodField}>
                <option value="hari">Hari ini</option><option value="pekan">Pekan ini</option><option value="bulan">Bulan ini</option><option value="semester">Semester ini</option><option value="tanggal">Pilih tanggal</option>
              </select><ChevronDown size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#087F49]" />
              </span>
            </label>
            {classPeriod === 'tanggal' && <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500">Tanggal
              <span className="relative mt-2 block">
                {periodIcon}
                <input type="date" aria-label="Pilih tanggal laporan" value={classDate} onChange={(event) => setClassDate(event.target.value || localDateString())} className={periodField} />
              </span>
            </label>}
          </div>
          {classError ? <p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">Gagal memuat laporan: {classError}</p>
          : classLoading ? <p className="mt-6 p-6 text-center text-sm text-slate-500">Memuat laporan kelas...</p>
          : <>
            <p className="mt-4 text-sm font-extrabold text-slate-800">Daftar Kehadiran Siswa</p>
            <div className="mt-3 w-full overflow-hidden rounded-2xl border border-slate-200">
              <table className="w-full table-fixed border-collapse text-left text-[10px] sm:text-xs">
                <thead className="bg-[#F0F7F2] text-[#075B3A]">
                  <tr><th className="w-[40%] break-words px-1.5 py-2 text-left font-extrabold sm:px-2">Nama</th><th className="w-[12%] break-words px-0.5 py-2 text-center font-extrabold">Hadir</th><th className="w-[12%] break-words px-0.5 py-2 text-center font-extrabold">Sakit</th><th className="w-[12%] break-words px-0.5 py-2 text-center font-extrabold">Izin</th><th className="w-[12%] break-words px-0.5 py-2 text-center font-extrabold">Alpa</th><th className="w-[12%] break-words px-0.5 py-2 text-center font-extrabold">Persentase</th></tr>
                </thead>
                <tbody>
                  {classPupils.map((pupil) => {
                    const totals = classStudentTotals.get(pupil.id);
                    const total = totals?.days || 0;
                    const rate = total ? percent(totals?.Hadir || 0, total) : null;
                    return <tr key={pupil.id} className="border-t border-slate-100">
                      <td className="break-words px-1.5 py-2 font-semibold text-slate-800 sm:px-2">{pupil.name}</td>
                      <td className="px-0.5 py-2 text-center font-bold text-[#0B8F4D]">{totals?.Hadir || 0}</td>
                      <td className="px-0.5 py-2 text-center font-bold text-[#3985D6]">{totals?.Sakit || 0}</td>
                      <td className="px-0.5 py-2 text-center font-bold text-slate-500">{totals?.Izin || 0}</td>
                      <td className="px-0.5 py-2 text-center font-bold text-[#E05252]">{totals?.Alpa || 0}</td>
                      <td className="px-0.5 py-2 text-center font-extrabold text-slate-800">{rate == null ? '-' : rate + '%'}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
            {classPupils.length === 0 && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">Belum ada siswa aktif di kelas ini.</p>}
          </>}
            </div>
          <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white px-4 py-3 sm:px-6">
              <button type="button" onClick={() => setSelectedClass(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50">Tutup</button>
              <button type="button" disabled={!classDaily.length} onClick={() => {
                const page = window.open('', '_blank');
                if (!page) { setClassError('Jendela cetak diblokir. Izinkan pop-up lalu coba lagi.'); return; }
                const rows = classPupils.map((pupil) => {
                  const totals = classStudentTotals.get(pupil.id);
                  const total = totals?.days || 0;
                  const rate = total ? percent(totals?.Hadir || 0, total) : null;
                  return `<tr><td>${escapeHtml(pupil.name)}</td><td>${totals?.Hadir || 0}</td><td>${totals?.Sakit || 0}</td><td>${totals?.Izin || 0}</td><td>${totals?.Alpa || 0}</td><td>${rate == null ? '-' : rate + '%'}</td></tr>`;
                }).join('');
                const summary = classCounts.map(([status, count]) => `${status}: ${count}`).join(' &nbsp; | &nbsp; ');
                page.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Rekap Kehadiran Kelas ${selectedClass}</title><style>
                  @page{size:A4 portrait;margin:48mm 13mm 18mm}
                  *{box-sizing:border-box}
                  html,body{margin:0;padding:0;color:#111;font:10pt Arial,Helvetica,sans-serif}
                  .letterhead{position:fixed;top:-48mm;left:-13mm;width:210mm;height:297mm;z-index:0}
                  main{position:relative;z-index:1;width:auto;margin:0;padding:0}
                  h1{margin:0 0 2mm;text-align:center;font-size:13pt}
                  .period,.summary{text-align:center;margin:1.5mm 0;font-size:9pt}
                  .summary{margin-bottom:4mm}
                  table{width:100%;border-collapse:collapse;table-layout:fixed;background:transparent}
                  thead{display:table-header-group}
                  tr{break-inside:avoid;page-break-inside:avoid}
                  th,td{border:.25mm solid #222;padding:1.4mm 1.6mm;font-size:9pt}
                  th{text-align:center;background:rgba(240,246,241,.96)}
                  td:first-child{text-align:left;width:45%}
                  td:not(:first-child){text-align:center}
                  @media screen{
                    body{position:relative;width:210mm;min-height:297mm;margin:12px auto;background:#fff;box-shadow:0 1px 6px #0002}
                    .letterhead{position:absolute;top:0;left:0}
                    main{width:184mm;margin:48mm auto 20mm;padding-bottom:12mm}
                  }
                </style></head><body><img class="letterhead" src="${attendanceRecapKop}" alt=""><main>
                  <h1>REKAP KEHADIRAN SISWA — KELAS ${escapeHtml(selectedClass)}</h1>
                  <p class="period">${escapeHtml(classPeriodLabel)}</p>
                  <p class="summary">${summary} &nbsp; | &nbsp; Persentase Hadir: ${classPercent}%</p>
                  <table><thead><tr><th>Nama</th><th>Hadir</th><th>Sakit</th><th>Izin</th><th>Alpa</th><th>Persentase</th></tr></thead><tbody>${rows}</tbody></table>
                  <p style="text-align:right;margin-top:5mm;font-size:9pt">Dicetak ${escapeHtml(longDate(localDateString()))}</p>
                </main></body></html>`);
                page.document.close();
                page.focus();
                window.setTimeout(() => page.print(), 500);
              }} className="rounded-xl bg-[#087F49] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#06683B] disabled:cursor-not-allowed disabled:opacity-50"><Printer size={16} className="mr-2 inline" />Cetak</button>
            </div>
        </div>
      </div>, document.body)}
      {selectedStatus && !loading && !error && <div className="fixed inset-0 z-[250] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label={`Daftar siswa aktif berstatus ${selectedStatus}`}>
        <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#0B8F4D]">Laporan Kehadiran Siswa</p>
              <h2 className="mt-1 text-xl font-black text-slate-900">Siswa Aktif — {selectedStatus}</h2>
              <p className="mt-1 text-sm text-slate-500">{periodLabel}</p>
              <p className="mt-1 text-xs font-semibold text-slate-400">{selectedStatusPupils.length} siswa</p>
            </div>
            <button type="button" onClick={() => setSelectedStatus(null)} aria-label="Tutup daftar siswa" className="rounded-full bg-slate-100 p-2 text-slate-700"><X size={20} /></button>
          </div>
          {selectedStatusPupils.length ? <ul className="mt-5 max-h-[60vh] space-y-2 overflow-y-auto">
            {selectedStatusPupils.map((pupil) => <li key={pupil.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{pupil.name}</p><p className="mt-0.5 text-xs text-slate-500">Kelas {pupil.level}</p></div>
              {period !== 'hari' && <span className="shrink-0 text-xs font-semibold text-slate-500">{pupil.days} hari</span>}
            </li>)}
          </ul> : <p className="mt-5 rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">Tidak ada siswa aktif dengan status {selectedStatus} pada periode ini.</p>}
          <div className="mt-5 text-right"><button type="button" onClick={() => setSelectedStatus(null)} className="rounded-xl bg-[#076B3A] px-5 py-2.5 text-sm font-bold text-white">Tutup</button></div>
        </div>
      </div>}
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
