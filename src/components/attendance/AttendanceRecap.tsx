import React, { useEffect, useMemo, useState } from 'react';
import type { AttendanceStatus, SchoolSetting, Student } from '../../types';
import {
  AbsensiRow,
  emptyTotals,
  loadAbsensiRows,
  summarizeStudentDays,
} from '../../lib/attendanceSummary';
import { KOP } from '../../lib/attendanceKop';
import { getClassLevel } from '../../lib/classes';
import { useData } from '../../context/DataContext';

interface AttendanceRecapProps {
  classLabel: string;
  students: Student[];
  settings: SchoolSetting;
  refreshKey: unknown;
}

type RecapPeriod = 'hari' | 'pekan' | 'bulan' | 'semester';

const PERIOD_OPTIONS: { value: RecapPeriod; label: string }[] = [
  { value: 'hari', label: 'Hari ini' },
  { value: 'pekan', label: 'Pekan ini' },
  { value: 'bulan', label: 'Bulan ini' },
  { value: 'semester', label: 'Semester ini' },
];
const STATUS_HEADERS: AttendanceStatus[] = ['Hadir', 'Sakit', 'Izin', 'Alpa'];

// Wajib memakai BASE_URL: di GitHub Pages aplikasi berjalan di sub-alamat, bukan di akar domain.
const LOGO_SRC = `${import.meta.env.BASE_URL}logo-alwasi.png`;

// Tanggal lokal perangkat dalam format YYYY-MM-DD, sama dengan format date pada presensi.
const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const getPeriodRange = (period: RecapPeriod) => {
  const now = new Date();
  const today = toDateKey(now);
  if (period === 'hari') return { start: today, end: today };
  if (period === 'pekan') {
    const sinceMonday = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - sinceMonday);
    return { start: toDateKey(monday), end: today };
  }
  if (period === 'bulan') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: toDateKey(first), end: toDateKey(last) };
  }
  // Semester ini: data sudah dibatasi tahun ajaran dan semester aktif saat dimuat.
  return { start: '', end: '' };
};

export const AttendanceRecap: React.FC<AttendanceRecapProps> = ({ classLabel, students, settings, refreshKey }) => {
  const { teachers } = useData();
  const [period, setPeriod] = useState<RecapPeriod>('bulan');
  const [rows, setRows] = useState<AbsensiRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadAbsensiRows({ academicYear: settings.activeAcademicYear, semester: settings.activeSemester })
      .then((result) => { if (active) setRows(result); })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Gagal memuat rekap presensi.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [settings.activeAcademicYear, settings.activeSemester, refreshKey]);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [students]
  );
  const rosterIds = useMemo(() => new Set(students.map((student) => student.id)), [students]);

  const range = getPeriodRange(period);
  const periodLabel = PERIOD_OPTIONS.find((option) => option.value === period)?.label || '';
  const selectedRows = useMemo(() => rows.filter((row) =>
    rosterIds.has(row.studentId) && (!range.start || (row.date >= range.start && row.date <= range.end))
  ), [rows, rosterIds, range.start, range.end]);

  const dailyTotals = useMemo(() => summarizeStudentDays(selectedRows), [selectedRows]);

  const level = getClassLevel(classLabel);
  const homeroom = teachers.find((t) => t.status === 'Aktif' && t.role === 'wali_kelas' && getClassLevel(t.assignedClass) === level);
  const printYear = new Date().getFullYear();

  const handlePrint = () => {
    if (!loading && !error) window.print();
  };

  return (
    <section className="space-y-4">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 14mm 14mm 16mm 14mm; }
          body * { visibility: hidden !important; }
          .attendance-recap-print, .attendance-recap-print * { visibility: visible !important; }
          .attendance-recap-print { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; border: 0 !important; box-shadow: none !important; }
          .attendance-recap-controls { display: none !important; }
          .attendance-recap-print table { font-size: 10pt !important; }
        }
      `}</style>
      <div className="attendance-recap-controls rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-semibold text-slate-500">Kelas</p>
            <p className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900">Kelas {classLabel}</p>
          </div>
          <div>
            <label htmlFor="recap-period" className="mb-1 block text-xs font-semibold text-slate-500">Periode</label>
            <select
              id="recap-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as RecapPeriod)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#076B3A]"
            >
              {PERIOD_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
        </div>
        <button type="button" onClick={handlePrint} disabled={loading || Boolean(error)} className="w-full rounded-xl bg-[#076B3A] px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Cetak Rekap</button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
      {loading && <p className="text-xs text-slate-500">Memuat rekap presensi...</p>}

      <div className="attendance-recap-print overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:p-6">
        {/* Kop surat sama dengan kop daftar hadir, dengan orientasi potrait */}
        <div className="border-b-0 pb-2">
          <div className="flex items-center justify-center gap-4">
            <img src={LOGO_SRC} alt="Logo SMP Islam Al-Wasi'" className="h-16 w-16 shrink-0 object-contain" />
            <div className="text-center" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
              <div className="text-xs font-bold text-slate-900">{KOP.yayasan}</div>
              <div className="text-base font-extrabold text-[#17853f]">{KOP.sekolah}</div>
              <div className="text-[10px] text-slate-700">{KOP.alamat}</div>
              <div className="text-[10px] text-slate-700">{KOP.kontak}</div>
            </div>
          </div>
          <div className="mt-2 border-t-2 border-b border-black" />
        </div>

        <div className="py-3 text-center" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
          <h3 className="text-sm font-extrabold uppercase text-slate-900">Rekap Presensi Kelas {classLabel}</h3>
          <p className="mt-1 text-[11px] text-slate-600">Periode: {periodLabel} · Semester {settings.activeSemester} · Tahun Ajaran {settings.activeAcademicYear}</p>
        </div>

        <div className="w-full overflow-hidden">
          <table className="w-full table-fixed border-collapse text-left text-[11px]">
            <thead className="border border-black bg-slate-100 font-semibold text-slate-900">
              <tr>
                <th className="w-8 border border-black px-1 py-2 text-center">No</th>
                <th className="border border-black px-2 py-2">Nama Siswa</th>
                {STATUS_HEADERS.map((status) => <th key={status} className="w-11 border border-black px-1 py-2 text-center">{status}</th>)}
                <th className="w-14 border border-black px-1 py-2 text-center">%</th>
              </tr>
            </thead>
            <tbody>
              {sortedStudents.map((student, index) => {
                const totals = dailyTotals.get(student.id) || { ...emptyTotals(), days: 0 };
                const totalRecords = STATUS_HEADERS.reduce((sum, status) => sum + totals[status], 0);
                const attendanceRate = totalRecords ? (totals.Hadir / totalRecords) * 100 : 0;
                return (
                  <tr key={student.id}>
                    <td className="border border-black px-1 py-1.5 text-center">{index + 1}</td>
                    <td className="break-words border border-black px-2 py-1.5 font-medium leading-4 text-slate-900">{student.name}</td>
                    {STATUS_HEADERS.map((status) => <td key={status} className="border border-black px-1 py-1.5 text-center">{totals[status]}</td>)}
                    <td className="border border-black px-1 py-1.5 text-center font-semibold">{attendanceRate.toFixed(0)}</td>
                  </tr>
                );
              })}
              {!selectedRows.length && <tr><td colSpan={7} className="border border-black px-3 py-8 text-center text-slate-500">Belum ada data presensi pada periode ini.</td></tr>}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-[10px] leading-4 text-slate-600">
          Persentase kehadiran dihitung dari jumlah Hadir dibanding seluruh hari presensi yang tercatat. Jika beberapa mapel diisi pada tanggal yang sama, hanya status terbaru yang dihitung.
        </p>

        <div className="mt-8 flex justify-between text-center text-[11px] text-slate-900" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
          <div className="w-48">
            <div>Mengetahui</div>
            <div>Kepala Sekolah</div>
            <div className="mt-14 font-bold underline">{settings.principal}</div>
          </div>
          <div className="w-48">
            <div>Maros, ........................ {printYear}</div>
            <div>Wali Kelas {level}</div>
            <div className="mt-14 font-bold underline">{homeroom?.name ?? ''}</div>
          </div>
        </div>
      </div>
    </section>
  );
};
