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
  subject: string;
  settings: SchoolSetting;
  /** Berubah setiap kali presensi disimpan, supaya rekap dimuat ulang. */
  refreshKey: unknown;
}

type RecapMode = 'mapel' | 'harian';

const percentBadge = (pct: number | null) => {
  if (pct === null) return { label: '-', className: 'bg-slate-100 text-slate-500' };
  if (pct >= 90) return { label: 'Sangat Baik', className: 'bg-[#E3F7EC] text-[#076B3A]' };
  if (pct >= 75) return { label: 'Cukup', className: 'bg-amber-100 text-amber-800' };
  return { label: 'Perlu Perhatian', className: 'bg-rose-100 text-rose-800' };
};

export const AttendanceRecap: React.FC<AttendanceRecapProps> = ({ classLabel, students, subject, settings, refreshKey }) => {
  const [mode, setMode] = useState<RecapMode>('harian');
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
  const classRows = useMemo(() => rows.filter((row) => rosterIds.has(row.studentId)), [rows, rosterIds]);

  // Rekap per mapel: setiap baris mapel terpilih = satu pertemuan.
  const subjectRecap = useMemo(() => {
    const totals = new Map<string, StatusTotals>();
    const meetingDates = new Set<string>();
    for (const row of classRows) {
      if (row.subject !== subject) continue;
      meetingDates.add(row.date);
      const current = totals.get(row.studentId) || emptyTotals();
      current[row.status]++;
      totals.set(row.studentId, current);
    }
    return { totals, meetings: meetingDates.size };
  }, [classRows, subject]);

  // Rekap harian: satu hari = satu status final per siswa (presensi terbaru semua mapel).
  const dailyRecap = useMemo(() => summarizeStudentDays(classRows), [classRows]);
  const schoolDays = useMemo(() => new Set(classRows.map((row) => row.date)).size, [classRows]);

  const renderRows = (getTotals: (studentId: string) => (StatusTotals & { days?: number }) | undefined, showDays: boolean) =>
    sortedStudents.map((student, idx) => {
      const totals = getTotals(student.id) || emptyTotals();
      const total = totals.Hadir + totals.Sakit + totals.Izin + totals.Alpa;
      const pct = total > 0 ? Math.round((totals.Hadir / total) * 100) : null;
      const badge = percentBadge(pct);
      return (
        <tr key={student.id} className="hover:bg-slate-50">
          <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
          <td className="py-2.5 px-3 font-semibold text-slate-900">{student.name}</td>
          <td className="py-2.5 px-3 text-center text-[#0B8F4D] font-medium">{totals.Hadir}</td>
          <td className="py-2.5 px-3 text-center text-blue-700 font-medium">{totals.Sakit}</td>
          <td className="py-2.5 px-3 text-center text-amber-700 font-medium">{totals.Izin}</td>
          <td className="py-2.5 px-3 text-center text-rose-700 font-medium">{totals.Alpa}</td>
          {showDays && <td className="py-2.5 px-3 text-center text-slate-600">{total}</td>}
          <td className="py-2.5 px-3 text-center font-bold text-slate-800">{pct === null ? '-' : pct + '%'}</td>
          <td className="py-2.5 px-3 text-center">
            <span className={'inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ' + badge.className}>{badge.label}</span>
          </td>
        </tr>
      );
    });

  const tabClass = (value: RecapMode) =>
    'px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ' +
    (mode === value ? 'bg-[#076B3A] text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200');

  const headers = ['Hadir', 'Sakit', 'Izin', 'Alpa'] as AttendanceStatus[];

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-4">
      <div className="flex flex-col gap-3 pb-3 border-b border-slate-100 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Rekapitulasi Kehadiran Kelas {classLabel}</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {settings.activeAcademicYear} · Semester {settings.activeSemester} · Hari efektif: {settings.effectiveDays} hari
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMode('harian')} className={tabClass('harian')}>Kehadiran Harian</button>
          <button type="button" onClick={() => setMode('mapel')} className={tabClass('mapel')}>Per Mapel</button>
        </div>
      </div>

      <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600">
        {mode === 'harian'
          ? 'Satu hari dihitung satu kali per siswa. Jika beberapa guru mengisi presensi pada hari yang sama, status yang dipakai adalah presensi terbaru. ' + schoolDays + ' hari tercatat semester ini.'
          : 'Rekap mapel ' + subject + ': setiap pertemuan dihitung. ' + subjectRecap.meetings + ' pertemuan tercatat semester ini.'}
      </p>

      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
      {loading && <p className="text-xs text-slate-500">Memuat rekap presensi...</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
            <tr>
              <th className="py-2.5 px-3 w-10 text-center">No</th>
              <th className="py-2.5 px-3">Nama Siswa</th>
              {headers.map((header) => <th key={header} className="py-2.5 px-3 text-center">{header}</th>)}
              {mode === 'harian' && <th className="py-2.5 px-3 text-center">Hari</th>}
              <th className="py-2.5 px-3 text-center font-bold">Persentase</th>
              <th className="py-2.5 px-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sortedStudents.length === 0 ? (
              <tr><td colSpan={9} className="py-8 text-center text-slate-400">Tidak ada data siswa aktif di kelas {classLabel}.</td></tr>
            ) : mode === 'harian'
              ? renderRows((id) => dailyRecap.get(id), true)
              : renderRows((id) => subjectRecap.totals.get(id), false)}
          </tbody>
        </table>
      </div>
    </div>
  );
};
