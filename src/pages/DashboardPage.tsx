import React, { useEffect, useMemo, useState } from 'react';
import { UserRoundPlus, GraduationCap, HeartHandshake, FileText, Globe2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { NavTab } from '../components/layout/Sidebar';
import { canonicalSupabase, supabase } from '../lib/supabase';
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
type IlsStudent = { id: number; name: string; classLevel: number };
type IlsStudentReport = IlsStudent & { targetLevel: number; completedItems: number; possibleItems: number; percentage: number; currentLevel: number };
type IlsClassReport = { classLevel: number; targetLevel: number; students: IlsStudentReport[]; percentage: number };
type IlsSnapshot = { status: 'loading' | 'ready' | 'error'; items: IlsItem[]; rows: IlsProgress[]; students: IlsStudent[] };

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
  const [ilsSnapshot, setIlsSnapshot] = useState<IlsSnapshot>({ status: 'loading', items: [], rows: [], students: [] });
  const [ilsView, setIlsView] = useState<'summary' | 'classes' | 'students'>('summary');
  const [selectedIlsClass, setSelectedIlsClass] = useState<number | null>(null);
  const [warningView, setWarningView] = useState<'attendance' | 'ils'>('attendance');

  useEffect(() => {
    let active = true;
    const loadIlsSnapshot = async () => {
      setIlsSnapshot({ status: 'loading', items: [], rows: [], students: [] });
      const yearResult = await canonicalSupabase.from('tahun_ajaran').select('id').eq('nama', settings.activeAcademicYear).maybeSingle();
      if (yearResult.error) {
        if (active) setIlsSnapshot({ status: 'error', items: [], rows: [], students: [] });
        return;
      }
      if (!yearResult.data) {
        if (active) setIlsSnapshot({ status: 'ready', items: [], rows: [], students: [] });
        return;
      }
      const [itemsResult, progressResult, studentsResult] = await Promise.all([
        canonicalSupabase.from('guru_wali_ils_item').select('item_key,level,label,urutan').order('level').order('urutan'),
        canonicalSupabase.from('setoran_guru_wali_level')
          .select('siswa_id,level,checklist')
          .eq('tahun_ajaran_id', yearResult.data.id)
          .eq('semester', settings.activeSemester),
        canonicalSupabase.from('siswa')
          .select('id,nama,is_aktif,status,kelas(tingkat)')
          .eq('is_aktif', true)
          .eq('status', 'disetujui')
          .order('nama'),
      ]);
      if (!active) return;
      if (itemsResult.error || progressResult.error || studentsResult.error) {
        console.warn('Dashboard belum dapat membaca data ILS:', itemsResult.error?.message || progressResult.error?.message || studentsResult.error?.message);
        setIlsSnapshot({ status: 'error', items: [], rows: [], students: [] });
        return;
      }
      setIlsSnapshot({
        status: 'ready',
        items: (itemsResult.data || []) as IlsItem[],
        rows: (progressResult.data || []) as IlsProgress[],
        students: (studentsResult.data || []).map((row: any) => ({
          id: Number(row.id),
          name: String(row.nama || 'Tanpa nama'),
          classLevel: Number(row.kelas?.tingkat || 0),
        })).filter((student: IlsStudent) => [7, 8, 9].includes(student.classLevel)),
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
      return rate <= 79 ? { student, rate, sessions: totals.days } : null;
    }).filter((item): item is { student: typeof activeStudents[number]; rate: number; sessions: number } => item !== null)
      .sort((a, b) => a.rate - b.rate);
  }, [semesterAttendance, rosterIds, students]);

  // Progres ILS bersifat kumulatif: semua butir dari Level 1 sampai target semester dihitung.
  // Siswa aktif tanpa baris setoran tetap masuk penyebut dengan progres 0%.
  const ilsClassReports = useMemo<IlsClassReport[]>(() => {
    const isGenap = settings.activeSemester.toLowerCase() === 'genap';
    return [7, 8, 9].map(classLevel => {
      const targetLevel = classLevel === 7 ? (isGenap ? 2 : 1)
        : classLevel === 8 ? (isGenap ? 4 : 3)
          : (isGenap ? 6 : 5);
      const targetItems = ilsSnapshot.items.filter(item => item.level <= targetLevel);
      const students = ilsSnapshot.students.filter(student => student.classLevel === classLevel)
        .map(student => {
          const studentRows = ilsSnapshot.rows.filter(row => row.siswa_id === student.id && row.level <= targetLevel);
          const completedItems = studentRows.reduce((total, row) => {
            const levelItems = targetItems.filter(item => item.level === row.level);
            return total + levelItems.filter(item => row.checklist?.[item.item_key] === true).length;
          }, 0);
          const possibleItems = targetItems.length;
          const percentage = possibleItems ? completedItems / possibleItems * 100 : 0;
          const currentLevel = studentRows.reduce((highest, row) => {
            const hasProgress = targetItems.some(item => item.level === row.level && row.checklist?.[item.item_key] === true);
            return hasProgress ? Math.max(highest, row.level) : highest;
          }, 0);
          return { ...student, targetLevel, completedItems, possibleItems, percentage, currentLevel };
        })
        .sort((a, b) => b.percentage - a.percentage || a.name.localeCompare(b.name, 'id'));
      const percentage = students.length
        ? students.reduce((total, student) => total + student.percentage, 0) / students.length
        : 0;
      return { classLevel, targetLevel, students, percentage };
    });
  }, [ilsSnapshot, settings.activeSemester]);
  const allIlsStudents = ilsClassReports.flatMap(report => report.students);
  const overallIlsPercentage = allIlsStudents.length
    ? allIlsStudents.reduce((total, student) => total + student.percentage, 0) / allIlsStudents.length
    : 0;
  const ilsWarnings = allIlsStudents.filter(student => student.percentage < 100)
    .sort((a, b) => a.percentage - b.percentage || a.name.localeCompare(b.name, 'id'));
  const selectedIlsReport = ilsClassReports.find(report => report.classLevel === selectedIlsClass);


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
              <p className="mt-1 text-xs text-slate-500">Pencapaian target ILS · ${settings.activeAcademicYear} · Semester ${settings.activeSemester}</p>
            </div>
            <div className="space-y-3 p-5">
              {ilsSnapshot.status === 'loading' ? <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">Memuat laporan ILS...</p>
                : ilsSnapshot.status === 'error' ? <p className="rounded-xl bg-rose-50 p-4 text-center text-xs text-rose-700">Data laporan ILS belum dapat dimuat.</p>
                  : ilsSnapshot.items.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">Target ILS belum tersedia untuk tahun ajaran ini.</p>
                    : ilsView === 'summary' ? <button type="button" onClick={() => setIlsView('classes')} className="w-full rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-left transition hover:bg-emerald-50">
                      <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-bold text-slate-600">Pencapaian seluruh kelas</p><p className="mt-1 text-3xl font-black text-[#087F49]">{Math.round(overallIlsPercentage)}%</p></div><span className="text-xs font-bold text-[#087F49]">Lihat per kelas →</span></div>
                      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-[#0B8F4D]" style={{ width: `${overallIlsPercentage}%` }} /></div>
                      <p className="mt-2 text-[10px] text-slate-500">{allIlsStudents.length} siswa aktif · target semester ini · skala 0–100%</p>
                    </button>
                    : ilsView === 'classes' ? <>
                      <div className="flex items-center justify-between"><button type="button" onClick={() => setIlsView('summary')} className="text-xs font-bold text-[#087F49]">← Ringkasan</button><span className="text-[10px] text-slate-400">Pilih kelas untuk melihat peringkat</span></div>
                      {ilsClassReports.map(report => <button key={report.classLevel} type="button" onClick={() => { setSelectedIlsClass(report.classLevel); setIlsView('students'); }} className="w-full rounded-xl border border-slate-100 p-3 text-left transition hover:border-emerald-200 hover:bg-emerald-50/40">
                        <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-extrabold text-slate-800">Kelas {report.classLevel === 7 ? 'VII' : report.classLevel === 8 ? 'VIII' : 'IX'}</p><p className="mt-1 text-[10px] text-slate-500">Target Level {report.targetLevel} · {report.students.length} siswa</p></div><span className="text-lg font-black text-[#087F49]">{Math.round(report.percentage)}%</span></div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0B8F4D]" style={{ width: `${report.percentage}%` }} /></div>
                      </button>)}
                    </> : <>
                      <div className="flex items-center justify-between gap-3"><button type="button" onClick={() => setIlsView('classes')} className="text-xs font-bold text-[#087F49]">← Daftar kelas</button><span className="text-xs font-extrabold text-slate-700">Peringkat Kelas {selectedIlsClass === 7 ? 'VII' : selectedIlsClass === 8 ? 'VIII' : 'IX'}</span></div>
                      {selectedIlsReport ? <>
                        <div className="rounded-xl bg-emerald-50 p-3"><div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-600">Pencapaian target Level {selectedIlsReport.targetLevel}</span><strong className="text-lg text-[#087F49]">{Math.round(selectedIlsReport.percentage)}%</strong></div><p className="mt-1 text-[10px] text-slate-500">{selectedIlsReport.students.length} siswa · diurutkan dari progres tertinggi</p></div>
                        <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                          {selectedIlsReport.students.map((student, index) => <article key={student.id} className="rounded-xl border border-slate-100 p-3"><div className="flex items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-black text-slate-600">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold text-slate-800">{student.name}</p><p className="mt-0.5 text-[10px] text-slate-500">{student.currentLevel ? 'Sudah mencapai Level ' + student.currentLevel : 'Belum ada setoran'} · {student.completedItems}/{student.possibleItems} butir</p></div><strong className="shrink-0 text-sm text-[#087F49]">{Math.round(student.percentage)}%</strong></div><div className="ml-11 mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0B8F4D]" style={{ width: `${student.percentage}%` }} /></div></article>)}
                        </div>
                      </> : <p className="text-xs text-slate-500">Data kelas tidak tersedia.</p>}
                    </>}
              <p className="border-t border-slate-100 pt-3 text-[10px] leading-5 text-slate-400">Progres dihitung dari seluruh butir Level 1 sampai target kelas. Siswa aktif tanpa setoran tetap dihitung 0%.</p>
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
          <div className="bg-amber-50 px-5 py-4">
            <h2 className="text-base font-extrabold text-amber-900">Peringatan</h2>
            <p className="text-xs text-amber-800/75">Pantauan kehadiran dan pencapaian Islamic Life Skill siswa</p>
          </div>
          <div className="p-5">
            <div role="tablist" aria-label="Jenis peringatan" className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button type="button" role="tab" aria-selected={warningView === 'attendance'} onClick={() => setWarningView('attendance')} className={`rounded-lg px-3 py-2.5 text-sm font-bold transition ${warningView === 'attendance' ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Kehadiran <span className="ml-1 text-xs">({attendanceWarnings.length})</span></button>
              <button type="button" role="tab" aria-selected={warningView === 'ils'} onClick={() => setWarningView('ils')} className={`rounded-lg px-3 py-2.5 text-sm font-bold transition ${warningView === 'ils' ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>ILS <span className="ml-1 text-xs">({ilsWarnings.length})</span></button>
            </div>
            {warningView === 'attendance' ? <div role="tabpanel" aria-label="Peringatan Kehadiran">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="text-sm font-extrabold text-slate-800">Peringatan kehadiran</h3><p className="mt-1 text-[11px] text-slate-500">Mulai 79% · Kritis jika di bawah 70% (berisiko tinggal kelas)</p></div>
                <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">{attendanceWarnings.length} siswa</span>
              </div>
              <div className="space-y-3">
                {Array.from(new Set(activeStudents.map(student => student.className || 'Kelas belum ditentukan'))).sort((a, b) => a.localeCompare(b, 'id')).map(className => {
                  const classWarnings = attendanceWarnings.filter(item => (item.student.className || 'Kelas belum ditentukan') === className);
                  const criticalCount = classWarnings.filter(item => item.rate < 70).length;
                  return <div key={className} className="rounded-xl border border-slate-100 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2"><p className="text-xs font-extrabold text-slate-700">{className.startsWith('Kelas') ? className : 'Kelas ' + className}</p><div className="flex items-center gap-2 text-[10px] font-semibold"><span className="text-amber-700">{classWarnings.length} peringatan</span>{criticalCount > 0 && <span className="text-rose-700">{criticalCount} kritis</span>}</div></div>
                    {classWarnings.length ? <div className="space-y-2">{classWarnings.map(item => <div key={item.student.id} className={`flex items-center justify-between gap-3 rounded-lg p-2 ${item.rate < 70 ? 'bg-rose-50' : 'bg-amber-50/70'}`}><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{item.student.name}</p><p className={`text-[10px] font-semibold ${item.rate < 70 ? 'text-rose-700' : 'text-amber-700'}`}>{item.rate < 70 ? 'Kritis · Berisiko tinggal kelas' : 'Perlu perhatian'} · {item.sessions} hari tercatat</p></div><span className={`shrink-0 text-sm font-black ${item.rate < 70 ? 'text-rose-700' : 'text-amber-700'}`}>{item.rate}%</span></div>)}</div> : <p className="text-[10px] text-slate-400">Tidak ada siswa yang mencapai ambang peringatan.</p>}
                  </div>;
                })}
              </div>
              <p className="mt-3 text-[10px] text-slate-400">Persentase dihitung dari status kehadiran harian final, bukan per mata pelajaran. Peringatan ditampilkan setelah minimal 5 hari tercatat.</p>
            </div> : <div role="tabpanel" aria-label="Peringatan ILS">
              <div className="mb-3 flex items-center justify-between gap-2"><div><h3 className="text-sm font-extrabold text-slate-800">Peringatan ketertinggalan ILS</h3><p className="mt-1 text-[11px] text-slate-500">Siswa yang belum mencapai seluruh target ILS semester ini</p></div><span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">{ilsWarnings.length} siswa</span></div>
              {ilsSnapshot.status === 'loading' ? <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">Memuat data ILS...</p>
                : ilsSnapshot.status === 'error' ? <p className="rounded-xl bg-rose-50 p-4 text-center text-xs text-rose-700">Data peringatan ILS belum dapat dimuat.</p>
                  : ilsClassReports.length ? <div className="space-y-3">{ilsClassReports.map(report => {
                    const classWarnings = ilsWarnings.filter(student => student.classLevel === report.classLevel);
                    return <div key={report.classLevel} className="rounded-xl border border-slate-100 p-3">
                      <div className="mb-2 flex items-center justify-between"><p className="text-xs font-extrabold text-slate-700">Kelas {report.classLevel === 7 ? 'VII' : report.classLevel === 8 ? 'VIII' : 'IX'}</p><span className="text-[10px] font-semibold text-slate-500">{classWarnings.length} siswa</span></div>
                      {classWarnings.length ? <div className="space-y-2">{classWarnings.map(student => <div key={student.id} className="flex items-center justify-between gap-3 rounded-lg bg-amber-50/70 p-2"><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{student.name}</p><p className="text-[10px] text-slate-500">Target Level {student.targetLevel} · {student.currentLevel ? 'Progres sampai Level ' + student.currentLevel : 'Belum ada setoran'}</p></div><span className="shrink-0 text-sm font-black text-amber-700">{Math.round(student.percentage)}%</span></div>)}</div> : <p className="text-[10px] text-slate-400">Tidak ada peringatan ILS.</p>}
                    </div>;
                  })}</div> : <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">Data siswa ILS belum tersedia.</p>}
            </div>}
          </div>
        </section>
      </main>
      </section>
    </div>
  );
};
