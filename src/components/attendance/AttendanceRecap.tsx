import React, { useEffect, useMemo, useState } from 'react';
import type { AttendanceStatus, SchoolSetting, Student } from '../../types';
import {
  AbsensiRow,
  emptyTotals,
  loadAbsensiRows,
  summarizeStudentDays,
  StatusTotals,
} from '../../lib/attendanceSummary';

interface AttendanceRecapProps {
  classLabel: string;
  students: Student[];
  settings: SchoolSetting;
  refreshKey: unknown;
}

type RecapMode = 'harian' | 'mapel';
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const STATUS_HEADERS: AttendanceStatus[] = ['Hadir', 'Sakit', 'Izin', 'Alpa'];

export const AttendanceRecap: React.FC<AttendanceRecapProps> = ({ classLabel, students, settings, refreshKey }) => {
  const [mode, setMode] = useState<RecapMode>('harian');
  const semesterMonths = settings.activeSemester === 'Genap'
    ? MONTHS.slice(0, 6).map((_, index) => index + 1)
    : MONTHS.slice(6, 12).map((_, index) => index + 7);
  const getDefaultMonth = () => {
    const currentMonth = new Date().getMonth() + 1;
    return semesterMonths.includes(currentMonth) ? currentMonth : semesterMonths[0];
  };
  const [selectedMonths, setSelectedMonths] = useState<number[]>([getDefaultMonth()]);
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

  useEffect(() => {
    setSelectedMonths([getDefaultMonth()]);
  }, [settings.activeSemester]);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [students]
  );
  const rosterIds = useMemo(() => new Set(students.map((student) => student.id)), [students]);
  const selectedRows = useMemo(() => rows.filter((row) =>
    rosterIds.has(row.studentId) && selectedMonths.includes(Number(row.date.slice(5, 7)))
  ), [rows, rosterIds, selectedMonths]);

  const dailyTotals = useMemo(() => summarizeStudentDays(selectedRows), [selectedRows]);
  const subjectTotals = useMemo(() => {
    const grouped = new Map<string, Map<string, StatusTotals>>();
    for (const row of selectedRows) {
      const subject = row.subject || 'Mapel tidak diketahui';
      let byStudent = grouped.get(subject);
      if (!byStudent) {
        byStudent = new Map<string, StatusTotals>();
        grouped.set(subject, byStudent);
      }
      const totals = byStudent.get(row.studentId) || emptyTotals();
      totals[row.status]++;
      byStudent.set(row.studentId, totals);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b, 'id'));
  }, [selectedRows]);

  const toggleMonth = (month: number) => {
    setSelectedMonths((current) =>
      current.includes(month) ? current.filter((item) => item !== month) : [...current, month].sort((a, b) => a - b)
    );
  };

  const handlePrint = () => {
    if (selectedMonths.length) window.print();
  };

  const monthLabel = selectedMonths.map((month) => MONTHS[month - 1]).join(', ');

  return (
    <section className="space-y-4">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .attendance-recap-print, .attendance-recap-print * { visibility: visible !important; }
          .attendance-recap-print { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; border: 0 !important; box-shadow: none !important; }
          .attendance-recap-controls { display: none !important; }
          .attendance-recap-print table { font-size: 10pt !important; }
        }
      `}</style>
      <div className="attendance-recap-controls rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setMode('harian')} aria-pressed={mode === 'harian'} className={`rounded-xl px-4 py-2 text-xs font-bold ${mode === 'harian' ? 'bg-[#076B3A] text-white' : 'bg-slate-100 text-slate-600'}`}>Harian</button>
          <button type="button" onClick={() => setMode('mapel')} aria-pressed={mode === 'mapel'} className={`rounded-xl px-4 py-2 text-xs font-bold ${mode === 'mapel' ? 'bg-[#076B3A] text-white' : 'bg-slate-100 text-slate-600'}`}>Mapel</button>
          <span className="text-xs text-slate-500">Kelas {classLabel}</span>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold text-slate-700">Pilih bulan</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {MONTHS.map((month, index) => {
              const value = index + 1;
              if (!semesterMonths.includes(value)) return null;
              return (
                <label key={value} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
                  <input type="checkbox" checked={selectedMonths.includes(value)} onChange={() => toggleMonth(value)} className="accent-[#076B3A]" />
                  {month}
                </label>
              );
            })}
          </div>
        </div>
        <button type="button" onClick={handlePrint} disabled={!selectedMonths.length || loading || Boolean(error)} className="w-full rounded-xl bg-[#076B3A] px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Cetak Rekap</button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
      {loading && <p className="text-xs text-slate-500">Memuat rekap presensi...</p>}
      {!selectedMonths.length && <p className="text-xs text-amber-700">Centang minimal satu bulan untuk menampilkan rekap.</p>}

      <div className="attendance-recap-print overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-4 py-4">
          <h3 className="text-sm font-bold text-slate-900">Kelas {classLabel} · Rekap {mode === 'harian' ? 'Harian' : 'Mapel'}</h3>
          <p className="mt-1 text-[11px] text-slate-500">{settings.activeAcademicYear} · Semester {settings.activeSemester} · {monthLabel || 'Belum ada bulan dipilih'}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2.5 text-center">No</th>
                {mode === 'mapel' && <th className="px-3 py-2.5">Mapel</th>}
                <th className="px-3 py-2.5">Nama Siswa</th>
                {STATUS_HEADERS.map((status) => <th key={status} className="px-3 py-2.5 text-center">{status}</th>)}
                <th className="px-3 py-2.5 text-center">Kehadiran (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mode === 'harian' ? sortedStudents.map((student, index) => {
                const totals = dailyTotals.get(student.id) || { ...emptyTotals(), days: 0 };
                const totalRecords = STATUS_HEADERS.reduce((sum, status) => sum + totals[status], 0);
                const attendanceRate = totalRecords ? (totals.Hadir / totalRecords) * 100 : 0;
                return <tr key={student.id}>
                  <td className="px-3 py-2 text-center text-slate-400">{index + 1}</td>
                  <td className="px-3 py-2 font-medium text-slate-800">{student.name}</td>
                  {STATUS_HEADERS.map((status) => <td key={status} className="px-3 py-2 text-center">{totals[status]}</td>)}
                  <td className="px-3 py-2 text-center font-semibold">{attendanceRate.toFixed(1).replace('.', ',')}%</td>
                </tr>;
              }) : subjectTotals.flatMap(([subject, byStudent]) => sortedStudents
                .filter((student) => byStudent.has(student.id))
                .map((student) => {
                  const totals = byStudent.get(student.id)!;
                  const total = STATUS_HEADERS.reduce((sum, status) => sum + totals[status], 0);
                  const attendanceRate = total ? (totals.Hadir / total) * 100 : 0;
                  return <tr key={subject + '-' + student.id}>
                    <td className="px-3 py-2 text-center text-slate-400">{sortedStudents.indexOf(student) + 1}</td>
                    <td className="px-3 py-2 font-medium text-slate-700">{subject}</td>
                    <td className="px-3 py-2 font-medium text-slate-800">{student.name}</td>
                    {STATUS_HEADERS.map((status) => <td key={status} className="px-3 py-2 text-center">{totals[status]}</td>)}
                    <td className="px-3 py-2 text-center font-semibold">{attendanceRate.toFixed(1).replace('.', ',')}%</td>
                  </tr>;
                }))}
              {!selectedRows.length && <tr><td colSpan={mode === 'harian' ? 7 : 8} className="px-3 py-8 text-center text-slate-400">Belum ada data presensi pada bulan yang dipilih.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-4 py-3 text-[11px] text-slate-500">
          {mode === 'harian'
            ? 'Persentase kehadiran dihitung dari jumlah Hadir dibanding seluruh hari presensi yang tercatat. Jika beberapa mapel diisi pada tanggal yang sama, hanya status terbaru yang dihitung.'
            : 'Persentase kehadiran dihitung dari jumlah Hadir dibanding seluruh pertemuan mapel tersebut. Setiap mapel dihitung terpisah.'}
        </p>
      </div>
    </section>
  );
};
