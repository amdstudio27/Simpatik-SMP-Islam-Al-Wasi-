import React, { useEffect, useMemo, useState } from 'react';
import { UserRoundPlus, GraduationCap, HeartHandshake, FileText, Globe2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { NavTab } from '../components/layout/Sidebar';
import { getClassLevel } from '../lib/classes';
import { supabase } from '../lib/supabase';
import {
  AbsensiRow,
  loadAbsensiRows,
  rowsFromAttendanceRecords,
  studentStatusFromDb,
  summarizeStudentDays,
} from '../lib/attendanceSummary';
import { HomeTopBar } from '../components/layout/HomeTopBar';
import { HomeAttendancePanel } from '../components/dashboard/HomeAttendancePanel';
import { HomeBanner } from '../components/dashboard/HomeBanner';
import type { BehaviorRecord, Student, StudentJournalEntry } from '../types';

type IlsItem = { item_key: string; level: number; label: string; urutan: number };
type IlsProgress = { siswa_id: number; level: number; checklist: Record<string, boolean> };
type IlsSnapshot = { status: 'loading' | 'ready' | 'error'; items: IlsItem[]; rows: IlsProgress[] };

const ilsLevels = [
  { level: 1, title: 'Bacaan Sholat', period: 'Kelas VII · Semester 1' },
  { level: 2, title: 'Taharah dan Doa Harian Dasar', period: 'Kelas VII · Semester 2' },
  { level: 3, title: 'Sholat Sunnah', period: 'Kelas VIII · Semester 1' },
  { level: 4, title: 'Zikir dan Doa Harian', period: 'Kelas VIII · Semester 2' },
  { level: 5, title: 'Sholat Jenazah dan Sholat Khusus', period: 'Kelas IX · Semester 1' },
  { level: 6, title: 'Doa Harian Lanjutan', period: 'Kelas IX · Semester 2' },
] as const;

export const DashboardPage: React.FC<{ onNavigate: (tab: NavTab) => void; onOpenMore: () => void; onOpenStudentProfile: (studentId: string) => void }> = ({ onNavigate, onOpenMore, onOpenStudentProfile }) => {
  const { students: localStudents, attendances: localAttendances, behaviors: localBehaviors, studentJournals: localStudentJournals, settings, simulationMode } = useData();
  const [supabaseDashboard, setSupabaseDashboard] = useState<{
    students: Student[];
    semesterRows: AbsensiRow[];
    behaviors: BehaviorRecord[];
    studentJournals: StudentJournalEntry[];
  } | null>(null);
  const [ilsSnapshot, setIlsSnapshot] = useState<IlsSnapshot>({ status: 'loading', items: [], rows: [] });

  useEffect(() => {
    let active = true;
    const loadIlsSnapshot = async () => {
      setIlsSnapshot({ status: 'loading', items: [], rows: [] });
      const yearResult = await supabase.from('tahun_ajaran').select('id').eq('nama', settings.activeAcademicYear).maybeSingle();
      if (yearResult.error) {
        if (active) setIlsSnapshot({ status: 'error', items: [], rows: [] });
        return;
      }
      if (!yearResult.data) {
        if (active) setIlsSnapshot({ status: 'ready', items: [], rows: [] });
        return;
      }
      const [itemsResult, progressResult] = await Promise.all([
        supabase.from('guru_wali_ils_item').select('item_key,level,label,urutan').order('level').order('urutan'),
        supabase.from('setoran_guru_wali_level')
          .select('siswa_id,level,checklist')
          .eq('tahun_ajaran_id', yearResult.data.id)
          .eq('semester', settings.activeSemester),
      ]);
      if (!active) return;
      if (itemsResult.error || progressResult.error) {
        console.warn('Dashboard belum dapat membaca data ILS:', itemsResult.error?.message || progressResult.error?.message);
        setIlsSnapshot({ status: 'error', items: [], rows: [] });
        return;
      }
      setIlsSnapshot({
        status: 'ready',
        items: (itemsResult.data || []) as IlsItem[],
        rows: (progressResult.data || []) as IlsProgress[],
      });
    };
    void loadIlsSnapshot();
    return () => { active = false; };
  }, [settings.activeAcademicYear, settings.activeSemester]);

  useEffect(() => {
    let active = true;
    const loadDashboardData = async () => {
      // Presensi diambil dengan filter di server + paginasi (tidak lagi seluruh riwayat, tidak terpotong 1000 baris).
      const attendancePromise = loadAbsensiRows({ academicYear: settings.activeAcademicYear, semester: settings.activeSemester })
        .then((semester) => ({ semester, error: '' }))
        .catch((error: unknown) => ({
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
  const activeStudents = students.filter(student => student.status === 'Aktif');
  const rosterIds = useMemo(() => new Set(activeStudents.map(student => student.id)), [students]);

  // Sumber presensi untuk peringatan: Supabase; jika gagal dibaca, pakai cache lokal.
  const semesterAttendance = useMemo(() => {
    if (supabaseDashboard) return supabaseDashboard.semesterRows;
    return rowsFromAttendanceRecords(localAttendances)
      .filter(row => row.academicYear === settings.activeAcademicYear && row.semester === settings.activeSemester);
  }, [supabaseDashboard, localAttendances, settings.activeAcademicYear, settings.activeSemester]);

  const problemBehaviors = behaviors
    .filter(item => item.category !== 'Perilaku Positif' && (item.points ?? -1) < 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const recentStudentNotes = [...studentJournals]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  // Peringatan kehadiran dihitung per HARI (status final harian), minimal 5 hari tercatat.
  const attendanceWarnings = useMemo(() => {
    const perStudent = summarizeStudentDays(semesterAttendance.filter(row => rosterIds.has(row.studentId)));
    return activeStudents.map(student => {
      const totals = perStudent.get(student.id);
      if (!totals || totals.days < 5) return null;
      const rate = Math.round(totals.Hadir / totals.days * 100);
      return rate <= 75 ? { student, rate, sessions: totals.days } : null;
    }).filter((item): item is { student: typeof activeStudents[number]; rate: number; sessions: number } => item !== null)
      .sort((a, b) => a.rate - b.rate);
  }, [semesterAttendance, rosterIds, students]);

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
      {simulationMode && <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold tracking-wide text-amber-800">Mode Simulasi</div>}
      <HomeBanner />
      <section className="bg-white pb-2 pt-3">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 md:px-8">
          <section aria-label="Layanan Simpatik" className="pb-3 pt-3 lg:hidden">
            <h2 className="mb-3 text-left text-sm font-extrabold tracking-wide text-[#075B3A] sm:text-base">Layanan Simpatik</h2>
            <div className="grid grid-cols-5 gap-1 sm:gap-2">
              <button type="button" onClick={() => window.location.assign('https://amdstudio27.github.io/Simpatik-For-Website/')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><Globe2 size={23} strokeWidth={2} className="text-emerald-700 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">Web</span></button>
              <button type="button" onClick={() => onNavigate('spmb')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><UserRoundPlus size={23} strokeWidth={2} className="text-amber-600 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">SPMB</span></button>
              <button type="button" onClick={() => window.location.assign('https://amdstudio27.github.io/Simpatik-for-students-V2/')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><GraduationCap size={23} strokeWidth={2} className="text-blue-600 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">Students</span></button>
              <button type="button" onClick={() => window.location.assign('https://amiruddin-stack.github.io/Simpatik-for-Counseling/')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><HeartHandshake size={23} strokeWidth={2} className="text-violet-600 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">Counseling</span></button>
              <button type="button" onClick={() => window.location.assign('https://simpatik-for-report.base44.app')} className="group flex h-[70px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center transition hover:-translate-y-0.5"><FileText size={23} strokeWidth={2} className="text-emerald-700 transition group-hover:scale-110" /><span className="whitespace-nowrap text-[9px] font-extrabold leading-tight text-slate-800 sm:text-[10px]">E-Rapor</span></button>
            </div>
          </section>
        </div>
      </section>

<main className="mx-auto max-w-[1240px] space-y-5 px-4 pt-3 pb-24 md:px-8 md:pb-8">
        <HomeAttendancePanel academicYear={settings.activeAcademicYear} semester={settings.activeSemester} />

        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
          <section className="overflow-hidden rounded-[24px] border border-[#D5EADB] bg-white shadow-sm">
            <div className="bg-[#F1F7FF] px-5 py-4">
              <h2 className="text-base font-extrabold text-slate-800">Islamic Life Skill Siswa</h2>
              <p className="mt-1 text-xs text-slate-500">Rekap setoran ILS · {settings.activeAcademicYear} · Semester {settings.activeSemester}</p>
            </div>
            <div className="space-y-3 p-5">
              {ilsSnapshot.status === 'loading' ? <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">Memuat data setoran ILS...</p>
                : ilsSnapshot.status === 'error' ? <p className="rounded-xl bg-rose-50 p-4 text-center text-xs text-rose-700">Data setoran ILS belum dapat dimuat.</p>
                : ilsLevels.map(level => {
                  const items = ilsSnapshot.items.filter(item => item.level === level.level);
                  const rows = ilsSnapshot.rows.filter(row => row.level === level.level);
                  const completed = rows.reduce((total, row) => total + items.filter(item => row.checklist?.[item.item_key] === true).length, 0);
                  const possible = rows.length * items.length;
                  const percentage = possible ? Math.round(completed / possible * 100) : 0;
                  return <div key={level.level} className="rounded-xl border border-slate-100 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><p className="text-xs font-extrabold text-slate-800">Level {level.level} · {level.title}</p><p className="mt-1 text-[10px] text-slate-400">{level.period}</p></div>
                      <span className="shrink-0 text-[10px] font-bold text-slate-500">{rows.length} siswa</span>
                    </div>
                    {rows.length && items.length ? <>
                      <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500"><span>{completed} dari {possible} butir tuntas</span><b className="text-[#087F49]">{percentage}%</b></div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0B8F4D]" style={{ width: `${percentage}%` }} /></div>
                    </> : <p className="mt-2 text-[10px] text-slate-400">Belum ada setoran pada semester ini.</p>}
                  </div>;
                })}
              <p className="border-t border-slate-100 pt-3 text-[10px] leading-5 text-slate-400">Ringkasan dihitung dari checklist setoran Guru Wali yang tersimpan. Data mengikuti hak akses akun.</p>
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
