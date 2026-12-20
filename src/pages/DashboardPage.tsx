import React, { useEffect, useMemo, useState } from 'react';
import { UserRoundPlus, GraduationCap, HeartHandshake, FileText, Globe2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { NavTab } from '../components/layout/Sidebar';
import { getClassLevel } from '../lib/classes';
import { supabase } from '../lib/supabase';
import {
  AbsensiRow,
  loadAbsensiRows,
  localDateString,
  rowsFromAttendanceRecords,
  studentStatusFromDb,
  summarizeDay,
  summarizeStudentDays,
} from '../lib/attendanceSummary';
import { HomeTopBar } from '../components/layout/HomeTopBar';
import type { BehaviorRecord, Student, StudentJournalEntry } from '../types';

type PrayerLevel = 'Lancar' | 'Cukup Lancar' | 'Perlu Bimbingan';

const attendanceColors: Record<string, string> = {
  Hadir: '#0B8F4D',
  Izin: '#E9A23B',
  Sakit: '#3985D6',
  Alpa: '#E05252',
};

const prayerColors: Record<PrayerLevel, string> = {
  Lancar: '#0B8F4D',
  'Cukup Lancar': '#E9A23B',
  'Perlu Bimbingan': '#3985D6',
};

function demoPrayerLevel(studentId: string): PrayerLevel {
  const seed = [...studentId].reduce((total, char) => total + char.charCodeAt(0), 0) % 10;
  return seed < 5 ? 'Lancar' : seed < 8 ? 'Cukup Lancar' : 'Perlu Bimbingan';
}

export const DashboardPage: React.FC<{ onNavigate: (tab: NavTab) => void; onOpenMore: () => void; onOpenStudentProfile: (studentId: string) => void }> = ({ onNavigate, onOpenMore, onOpenStudentProfile }) => {
  const { students: localStudents, attendances: localAttendances, behaviors: localBehaviors, studentJournals: localStudentJournals, settings } = useData();
  const [showAbsent, setShowAbsent] = useState(false);
  const [supabaseDashboard, setSupabaseDashboard] = useState<{
    students: Student[];
    todayRows: AbsensiRow[];
    semesterRows: AbsensiRow[];
    behaviors: BehaviorRecord[];
    studentJournals: StudentJournalEntry[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadDashboardData = async () => {
      // Presensi diambil dengan filter di server + paginasi (tidak lagi seluruh riwayat, tidak terpotong 1000 baris).
      const attendancePromise = Promise.all([
        loadAbsensiRows({ date: localDateString() }),
        loadAbsensiRows({ academicYear: settings.activeAcademicYear, semester: settings.activeSemester }),
      ]).then(([today, semester]) => ({ today, semester, error: '' }))
        .catch((error: unknown) => ({
          today: [] as AbsensiRow[],
          semester: [] as AbsensiRow[],
          error: error instanceof Error ? error.message : String(error),
        }));

      const [studentsRes, behaviorRes, journalRes, attendanceRes] = await Promise.all([
        supabase.from('siswa').select('id,nama,status,is_aktif,kelas(nama,tingkat)').order('nama'),
        supabase.from('catatan_perilaku').select('id,siswa_id,tanggal,kategori,deskripsi,tindakan_pembinaan,status,poin,created_at,siswa!inner(id,nama,kelas(nama,tingkat))').order('tanggal', { ascending: false }),
        supabase.from('catatan_jurnal_siswa').select('id,siswa_id,tanggal,catatan,created_at,siswa!inner(id,nama,kelas(nama,tingkat))').order('tanggal', { ascending: false }),
        attendancePromise,
      ]);

      const failed = [studentsRes, behaviorRes, journalRes].find(result => result.error);
      if (failed || attendanceRes.error) {
        console.warn('Dashboard belum dapat membaca data Supabase:', failed?.error?.message || attendanceRes.error);
        return;
      }
      if (!active) return;

      const classNameOf = (student: any) => String(student?.kelas?.nama || student?.kelas?.tingkat || '');
      const currentStudents: Student[] = (studentsRes.data || []).map((row: any) => ({
        id: String(row.id),
        nis: '',
        nisn: '',
        name: String(row.nama || ''),
        gender: 'L',
        className: classNameOf(row),
        // Database menyimpan 'disetujui' untuk siswa aktif; dipetakan sama seperti loadSupabaseStudents.
        status: studentStatusFromDb(row.status, row.is_aktif !== false),
      }));

      const currentBehaviors: BehaviorRecord[] = (behaviorRes.data || []).map((row: any) => ({
        id: String(row.id),
        studentId: String(row.siswa_id),
        studentName: String(row.siswa?.nama || 'Siswa'),
        className: classNameOf(row.siswa),
        date: String(row.tanggal || ''),
        category: row.kategori,
        description: String(row.deskripsi || ''),
        coachingAction: String(row.tindakan_pembinaan || ''),
        recordedBy: '',
        status: row.status === 'dalam_pembinaan' ? 'Dalam Pembinaan' : row.status === 'perlu_perhatian' ? 'Perlu Perhatian' : 'Selesai',
        points: typeof row.poin === 'number' ? row.poin : undefined,
      }));

      const currentStudentJournals: StudentJournalEntry[] = (journalRes.data || []).map((row: any) => ({
        id: String(row.id),
        recordType: 'student_note',
        sourceAttendanceId: '',
        studentId: String(row.siswa_id),
        studentName: String(row.siswa?.nama || 'Siswa'),
        className: classNameOf(row.siswa),
        date: String(row.tanggal || ''),
        subject: 'Mata Pelajaran',
        note: String(row.catatan || ''),
        teacherId: '',
        teacherName: '',
        createdAt: String(row.created_at || ''),
      }));

      setSupabaseDashboard({
        students: currentStudents,
        todayRows: attendanceRes.today,
        semesterRows: attendanceRes.semester,
        behaviors: currentBehaviors,
        studentJournals: currentStudentJournals,
      });
    };
    void loadDashboardData();
    return () => { active = false; };
  }, [settings.activeAcademicYear, settings.activeSemester]);

  const students = supabaseDashboard?.students ?? localStudents;
  const behaviors = supabaseDashboard?.behaviors ?? localBehaviors;
  const studentJournals = supabaseDashboard?.studentJournals ?? localStudentJournals;
  const today = localDateString();
  const activeStudents = students.filter(student => student.status === 'Aktif');
  const rosterIds = useMemo(() => new Set(activeStudents.map(student => student.id)), [students]);

  // Sumber presensi: Supabase; jika gagal dibaca, pakai cache lokal.
  const attendanceSource = useMemo(() => {
    if (supabaseDashboard) return { today: supabaseDashboard.todayRows, semester: supabaseDashboard.semesterRows };
    const rows = rowsFromAttendanceRecords(localAttendances);
    return {
      today: rows.filter(row => row.date === today),
      semester: rows.filter(row => row.academicYear === settings.activeAcademicYear && row.semester === settings.activeSemester),
    };
  }, [supabaseDashboard, localAttendances, today, settings.activeAcademicYear, settings.activeSemester]);

  // Satu siswa = satu status final hari ini, diambil dari presensi terbaru di antara semua mapel.
  const daySummary = useMemo(
    () => summarizeDay(attendanceSource.today, today, rosterIds),
    [attendanceSource, today, rosterIds]
  );
  const attendanceTotals = daySummary.totals;
  const attendanceTotal = daySummary.attended;
  const attendanceGradient = attendanceTotal
    ? (() => {
        let start = 0;
        return Object.entries(attendanceTotals).map(([status, count]) => {
          const from = start;
          start += count / attendanceTotal * 100;
          return `${attendanceColors[status]} ${from}% ${start}%`;
        }).join(', ');
      })()
    : '#E8EEF0 0% 100%';
  const absentStudents = Array.from(daySummary.statusByStudent.entries())
    .filter(([, status]) => status !== 'Hadir')
    .map(([studentId, status]) => ({ student: activeStudents.find(item => item.id === studentId), status: String(status) }))
    .filter((item): item is { student: Student; status: string } => Boolean(item.student))
    .sort((a, b) => a.student.name.localeCompare(b.student.name));

  const prayerStats = useMemo(() => {
    const levels: PrayerLevel[] = ['Lancar', 'Cukup Lancar', 'Perlu Bimbingan'];
    return ['VII', 'VIII', 'IX'].map(level => {
      const roster = activeStudents.filter(student => getClassLevel(student.className) === level);
      const counts = levels.reduce((acc, item) => {
        acc[item] = roster.filter(student => demoPrayerLevel(student.id) === item).length;
        return acc;
      }, {} as Record<PrayerLevel, number>);
      const total = roster.length || 1;
      return {
        label: `Kelas ${level}`,
        total: roster.length,
        counts,
        percentages: levels.reduce((acc, item) => {
          acc[item] = Math.round(counts[item] / total * 100);
          return acc;
        }, {} as Record<PrayerLevel, number>),
      };
    });
  }, [students]);

  const problemBehaviors = behaviors
    .filter(item => item.category !== 'Perilaku Positif' && (item.points ?? -1) < 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const recentStudentNotes = [...studentJournals]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  // Peringatan kehadiran dihitung per HARI (status final harian), minimal 5 hari tercatat.
  const attendanceWarnings = useMemo(() => {
    const perStudent = summarizeStudentDays(attendanceSource.semester.filter(row => rosterIds.has(row.studentId)));
    return activeStudents.map(student => {
      const totals = perStudent.get(student.id);
      if (!totals || totals.days < 5) return null;
      const rate = Math.round(totals.Hadir / totals.days * 100);
      return rate <= 75 ? { student, rate, sessions: totals.days } : null;
    }).filter((item): item is { student: typeof activeStudents[number]; rate: number; sessions: number } => item !== null)
      .sort((a, b) => a.rate - b.rate);
  }, [attendanceSource, rosterIds, students]);

  const frequentCases = useMemo(() => {
    const counts = new Map<string, { studentName: string; className: string; count: number; latest: string }>();
    problemBehaviors.forEach(item => {
      const previous = counts.get(item.studentId);
      counts.set(item.studentId, {
        studentName: item.studentName,
        className: item.className,
        count: (previous?.count || 0) + 1,
        latest: !previous || item.date > previous.latest ? item.date : previous.latest,
      });
    });
    return Array.from(counts.values()).sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest));
  }, [behaviors]);

  return (
    <div className="min-h-screen w-full bg-white font-sans text-slate-800 antialiased">
      <HomeTopBar activeTab="dashboard" onNavigate={onNavigate} onOpenMore={onOpenMore} onOpenStudentProfile={onOpenStudentProfile} />
      <section aria-label="Konten Beranda" className="relative isolate w-full overflow-hidden bg-white pt-14 lg:pt-[82px]">
      <section className="relative flex min-h-[220px] flex-col items-center gap-3 bg-white px-4 py-4 sm:min-h-[230px] sm:flex-row sm:justify-between sm:gap-5 sm:px-6 md:min-h-[250px] md:px-8 lg:py-5">
            <div className="w-full min-w-0 flex-1 text-center sm:text-left">
              <p className="text-[21px] font-bold leading-tight text-[#087F49]">Selamat datang ✨</p>
              <h1 className="mt-1 whitespace-nowrap text-[clamp(1.375rem,5.8vw,2.25rem)] font-black leading-tight tracking-tight text-[#087F49]">Simpatik SMP Islam Al-Wasi'</h1>
              <p className="mt-2 whitespace-nowrap text-[11px] font-semibold leading-snug text-slate-700 sm:text-sm md:text-base">Sistem Informasi Manajemen, Pembelajaran dan Asesmen</p>
              <p className="mt-1 whitespace-nowrap text-[11px] font-medium text-slate-500 sm:text-sm md:text-base">Terpadu, Interaktif &amp; Kolaboratif</p>
            </div>
            <div className="flex w-full shrink-0 justify-center sm:w-auto sm:justify-end">
              <img src={`${import.meta.env.BASE_URL}images/file_00000000eb048211946c4f7244fe33ac.png`} alt="Ilustrasi pembelajaran digital SIMPATIK" className="h-40 w-56 object-contain sm:h-24 sm:w-36 md:h-32 md:w-44 lg:h-40 lg:w-56" width="224" height="160" loading="eager" />
            </div>
      </section>
      <section className="bg-white pb-2 pt-3">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 md:px-8">
          <section aria-label="Layanan Simpatik" className="pb-3 pt-3">
            <h2 className="mb-3 text-left text-sm font-extrabold tracking-wide text-[#075B3A] sm:text-base">Layanan Simpatik</h2>
            <div className="grid grid-cols-5 gap-1 sm:gap-2">
              <button type="button" onClick={() => window.location.assign('https://amdstudio27.github.io/Simpatik-For-Website/')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><Globe2 size={23} strokeWidth={2} className="text-emerald-700 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">Web</span></button>
              <button type="button" onClick={() => onNavigate('spmb')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><UserRoundPlus size={23} strokeWidth={2} className="text-amber-600 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">SPMB</span></button>
              <button type="button" onClick={() => window.location.assign('https://amdstudio27.github.io/Simpatik-for-students-V2/')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><GraduationCap size={23} strokeWidth={2} className="text-blue-600 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">Students</span></button>
              <button type="button" onClick={() => window.location.assign('https://amiruddin-stack.github.io/Simpatik-for-Counseling/')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><HeartHandshake size={23} strokeWidth={2} className="text-violet-600 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">Counseling</span></button>
              <button type="button" onClick={() => window.location.assign('https://amdstudio27.github.io/Simpatik-for-report/')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><FileText size={23} strokeWidth={2} className="text-emerald-700 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">Report</span></button>
            </div>
          </section>
        </div>
      </section>

<main className="mx-auto max-w-[1240px] space-y-5 px-4 pt-3 pb-24 md:px-8 md:pb-8">
        
        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          <section className="overflow-hidden rounded-[24px] border border-[#D5EADB] bg-white shadow-sm">
            <div className="bg-[#E3F7EC] px-5 py-4">
              <h2 className="text-base font-extrabold text-[#076B3A]">Presensi Siswa Hari Ini</h2>
              <p className="mt-1 text-xs text-slate-500">{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-5">
                <div className="relative h-32 w-32 shrink-0 rounded-full sm:h-36 sm:w-36" style={{ background: `conic-gradient(${attendanceGradient})` }}>
                  <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-white">
                    <span className="text-3xl font-black text-slate-800">{attendanceTotal ? Math.round(attendanceTotals.Hadir / attendanceTotal * 100) : 0}%</span>
                    <span className="text-[10px] font-semibold text-slate-500">Hadir</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  {Object.entries(attendanceTotals).map(([status, count]) => (
                    <div key={status} className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-semibold text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: attendanceColors[status] }} />{status}</span>
                      <span className="font-extrabold text-slate-800">{count}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-slate-500"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" />Belum diabsen</span>
                    <span className="font-extrabold text-slate-800">{daySummary.notYet}</span>
                  </div>
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-500">{attendanceTotal ? `${attendanceTotal} dari ${rosterIds.size} siswa aktif sudah tercatat hari ini (status terbaru dari semua mapel; satu siswa dihitung satu kali).` : 'Belum ada presensi yang disimpan untuk hari ini.'}</p>
              <button type="button" onClick={() => setShowAbsent(value => !value)} className="mt-4 w-full rounded-xl border border-[#CDE8D7] bg-[#F5FBF7] px-3 py-2.5 text-xs font-bold text-[#087F49] hover:bg-[#E3F7EC]">{showAbsent ? 'Tutup daftar siswa' : 'Lihat siswa tidak hadir'} ({absentStudents.length})</button>
              {showAbsent && <div className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">{absentStudents.length ? absentStudents.map(item => <div key={item.student.id} className="flex items-center justify-between gap-2 text-xs"><span className="min-w-0 truncate font-semibold text-slate-700">{item.student.name}<span className="ml-1 font-normal text-slate-400">{item.student.className}</span></span><span className="shrink-0 font-bold" style={{ color: attendanceColors[item.status] }}>{item.status}</span></div>) : <p className="text-center text-xs text-slate-500">Belum ada siswa tidak hadir tercatat.</p>}</div>}
              <button type="button" onClick={() => onNavigate('attendance')} className="mt-3 text-xs font-bold text-[#087F49] hover:underline">Buka presensi lengkap →</button>
            </div>
          </section>

          <section className="overflow-hidden rounded-[24px] border border-[#D5EADB] bg-white shadow-sm">
            <div className="flex items-start justify-between gap-2 bg-[#F1F7FF] px-5 py-4">
              <div><h2 className="text-base font-extrabold text-slate-800">Islamic Life Skill Siswa</h2><p className="mt-1 text-xs text-slate-500">Kemampuan membaca bacaan sholat</p></div>
              <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-extrabold text-amber-800">DATA DEMO</span>
            </div>
            <div className="space-y-4 p-5">
              {prayerStats.map(stat => <div key={stat.label}>
                <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold text-slate-700">{stat.label}</span><span className="text-[10px] text-slate-400">{stat.total} siswa</span></div>
                <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">{(['Lancar','Cukup Lancar','Perlu Bimbingan'] as PrayerLevel[]).map(level => <div key={level} style={{ width: `${stat.percentages[level]}%`, backgroundColor: prayerColors[level] }} title={`${level}: ${stat.percentages[level]}%`} />)}</div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">{(['Lancar','Cukup Lancar','Perlu Bimbingan'] as PrayerLevel[]).map(level => <span key={level} className="text-[10px] font-medium text-slate-500">{level}: <b className="text-slate-700">{stat.percentages[level]}%</b></span>)}</div>
              </div>)}
              <div className="border-t border-slate-100 pt-3"><p className="text-[10px] leading-5 text-slate-400">Data simulasi berdasarkan daftar siswa aktif saat ini. Bukan hasil penilaian guru dan belum disimpan ke database.</p></div>
            </div>
          </section>

          <section className="overflow-hidden rounded-[24px] border border-[#F0DFD8] bg-white shadow-sm">
            <div className="bg-[#FFF2ED] px-5 py-4">
              <h2 className="text-base font-extrabold text-[#9A3412]">Jurnal Siswa</h2>
              <p className="mt-1 text-xs text-slate-500">Catatan pelanggaran dan hal yang perlu diperhatikan</p>
            </div>
            <div className="space-y-3 p-5">
              {problemBehaviors.length || recentStudentNotes.length ? <>
                {problemBehaviors.slice(0, 4).map(item => <article key={item.id} className="rounded-xl border border-rose-100 bg-rose-50/60 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-extrabold text-slate-800">{item.studentName}</p><p className="mt-0.5 text-[10px] text-slate-500">{item.className} · {item.category}</p></div><span className="shrink-0 text-[10px] font-bold text-rose-700">{item.date}</span></div><p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600">{item.description}</p><p className="mt-1 text-[10px] font-semibold text-rose-700">{item.status}</p></article>)}
                {recentStudentNotes.slice(0, Math.max(0, 4 - Math.min(problemBehaviors.length, 4))).map(item => <article key={item.id} className="rounded-xl border border-amber-100 bg-amber-50/60 p-3"><p className="text-xs font-extrabold text-slate-800">{item.studentName} <span className="font-medium text-slate-400">· {item.className}</span></p><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{item.note}</p><p className="mt-1 text-[10px] text-slate-400">{item.date} · Catatan guru</p></article>)}
              </> : <p className="rounded-xl bg-slate-50 p-5 text-center text-xs text-slate-500">Belum ada catatan masalah atau pelanggaran siswa.</p>}
              <button type="button" onClick={() => onNavigate('journal')} className="pt-1 text-xs font-bold text-[#087F49] hover:underline">Lihat jurnal siswa →</button>
            </div>
          </section>
        </div>

        <section className="overflow-hidden rounded-[24px] border border-amber-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 bg-amber-50 px-5 py-4"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">!</span><div><h2 className="text-base font-extrabold text-amber-900">Peringatan &amp; Perhatian</h2><p className="text-xs text-amber-800/75">Pantauan kehadiran dan catatan kasus siswa</p></div></div>
          <div className="grid gap-4 p-5 md:grid-cols-2">
            <div><div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-extrabold text-slate-800">Kehadiran mendekati 70%</h3><span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">{attendanceWarnings.length} siswa</span></div>
              {attendanceWarnings.length ? <div className="space-y-2">{attendanceWarnings.slice(0, 6).map(item => <div key={item.student.id} className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 p-3"><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{item.student.name}</p><p className="text-[10px] text-slate-500">{item.student.className} · {item.sessions} hari tercatat</p></div><span className="shrink-0 text-sm font-black text-rose-600">{item.rate}%</span></div>)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">Belum ada siswa dengan kehadiran 75% atau kurang. Peringatan dihitung per hari (bukan per mapel), setelah minimal 5 hari tercatat.</p>}
            </div>
            <div><div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-extrabold text-slate-800">Siswa dengan kasus terbanyak</h3><span className="rounded-full bg-rose-100 px-2 py-1 text-[10px] font-bold text-rose-700">{frequentCases.length} siswa</span></div>
              {frequentCases.length ? <div className="space-y-2">{frequentCases.slice(0, 6).map(item => <div key={item.studentName+item.className} className="flex items-center justify-between gap-3 rounded-xl border border-rose-100 p-3"><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{item.studentName}</p><p className="text-[10px] text-slate-500">{item.className} · Terakhir {item.latest}</p></div><span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-rose-700">{item.count} kasus</span></div>)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">Belum ada catatan pelanggaran siswa.</p>}
            </div>
          </div>
        </section>
      </main>
      </section>
    </div>
  );
};
