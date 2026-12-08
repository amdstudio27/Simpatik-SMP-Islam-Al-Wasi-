import React, { useEffect, useMemo, useState } from 'react';
import { UserRoundPlus, UsersRound, HeartHandshake, FileText, Menu } from 'lucide-react';
import { useData } from '../context/DataContext';
import { NavTab } from '../components/layout/Sidebar';
import { getClassLevel } from '../lib/classes';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { AttendanceRecord, BehaviorRecord, Student, StudentJournalEntry } from '../types';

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

function localDateString() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export const DashboardPage: React.FC<{ onNavigate: (tab: NavTab) => void; onOpenMore?: () => void }> = ({ onNavigate, onOpenMore }) => {
  const { students: localStudents, attendances: localAttendances, behaviors: localBehaviors, studentJournals: localStudentJournals, settings } = useData();
  const { currentUser, firebaseUser } = useAuth();
  const [showStickyTopBar, setShowStickyTopBar] = useState(false);
  const profileName = currentUser?.fullName || currentUser?.displayName || firebaseUser?.displayName || currentUser?.email || 'Pengguna';

  useEffect(() => {
    const onScroll = () => setShowStickyTopBar(window.scrollY > 110);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const [showAbsent, setShowAbsent] = useState(false);
  const [supabaseDashboard, setSupabaseDashboard] = useState<{
    students: Student[];
    attendances: AttendanceRecord[];
    behaviors: BehaviorRecord[];
    studentJournals: StudentJournalEntry[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadDashboardData = async () => {
      const [studentsRes, attendanceRes, behaviorRes, journalRes] = await Promise.all([
        supabase.from('siswa').select('id,nama,status,kelas(nama,tingkat)').order('nama'),
        supabase.from('absensi').select('siswa_id,tanggal,status,tahun_ajaran,semester,siswa!inner(id,kelas(nama,tingkat))').order('tanggal', { ascending: false }),
        supabase.from('catatan_perilaku').select('id,siswa_id,tanggal,kategori,deskripsi,tindakan_pembinaan,status,poin,created_at,siswa!inner(id,nama,kelas(nama,tingkat))').order('tanggal', { ascending: false }),
        supabase.from('catatan_jurnal_siswa').select('id,siswa_id,tanggal,catatan,created_at,siswa!inner(id,nama,kelas(nama,tingkat))').order('tanggal', { ascending: false }),
      ]);

      const failed = [studentsRes, attendanceRes, behaviorRes, journalRes].find(result => result.error);
      if (failed) {
        console.warn('Dashboard belum dapat membaca data Supabase:', failed.error?.message);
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
        status: ['menunggu', 'Aktif', 'Lulus', 'Mutasi'].includes(row.status) ? row.status : 'menunggu',
      }));

      const attendanceGroups = new Map<string, AttendanceRecord>();
      (attendanceRes.data || []).forEach((row: any) => {
        const studentId = String(row.siswa_id);
        const className = classNameOf(row.siswa);
        const date = String(row.tanggal || '');
        const academicYear = String(row.tahun_ajaran || settings.activeAcademicYear || '');
        const semester = row.semester === 'Genap' ? 'Genap' : 'Ganjil';
        const key = [date, academicYear, semester, className].join('|');
        let group = attendanceGroups.get(key);
        if (!group) {
          group = {
            id: key, date, className, academicYear, semester,
            records: {}, recordedBy: '', recordedByName: '', updatedAt: String(row.updated_at || ''),
          };
          attendanceGroups.set(key, group);
        }
        const statusMap: Record<string, 'Hadir' | 'Izin' | 'Sakit' | 'Alpa'> = {
          hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa',
        };
        const normalizedStatus = statusMap[String(row.status || '').toLowerCase()];
        if (normalizedStatus) group.records[studentId] = normalizedStatus;
      });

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
        attendances: Array.from(attendanceGroups.values()),
        behaviors: currentBehaviors,
        studentJournals: currentStudentJournals,
      });
    };
    void loadDashboardData();
    return () => { active = false; };
  }, [settings.activeAcademicYear]);

  const students = supabaseDashboard?.students ?? localStudents;
  const attendances = supabaseDashboard?.attendances ?? localAttendances;
  const behaviors = supabaseDashboard?.behaviors ?? localBehaviors;
  const studentJournals = supabaseDashboard?.studentJournals ?? localStudentJournals;
  const today = localDateString();
  const activeStudents = students.filter(student => student.status === 'Aktif');
  const attendanceRoster = students.filter(student =>
    attendances.some(record => Object.prototype.hasOwnProperty.call(record.records || {}, student.id))
  );

  const todayRecords = attendances.filter(record =>
    record.date === today &&
    record.academicYear === settings.activeAcademicYear &&
    record.semester === settings.activeSemester
  );

  const attendanceTotals = { Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0 };
  const absentMap = new Map<string, { student: typeof activeStudents[number]; status: string }>();
  todayRecords.forEach(record => {
    Object.entries(record.records || {}).forEach(([studentId, status]) => {
      if (status in attendanceTotals) attendanceTotals[status as keyof typeof attendanceTotals]++;
      if (status !== 'Hadir') {
        const student = students.find(item => item.id === studentId);
        if (student) absentMap.set(studentId, { student, status });
      }
    });
  });
  const attendanceTotal = Object.values(attendanceTotals).reduce((sum, count) => sum + count, 0);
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
  const absentStudents = Array.from(absentMap.values()).sort((a, b) => a.student.name.localeCompare(b.student.name));

  const attendanceWarnings = attendanceRoster.map(student => {
    const sessions = attendances.filter(record =>
      record.academicYear === settings.activeAcademicYear &&
      record.semester === settings.activeSemester &&
      Object.prototype.hasOwnProperty.call(record.records || {}, student.id)
    );
    if (sessions.length < 5) return null;
    const present = sessions.filter(record => record.records[student.id] === 'Hadir').length;
    const rate = Math.round(present / sessions.length * 100);
    return rate <= 75 ? { student, rate, sessions: sessions.length } : null;
  }).filter((item): item is { student: typeof activeStudents[number]; rate: number; sessions: number } => item !== null)
    .sort((a, b) => a.rate - b.rate);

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
      <div className={`fixed inset-x-0 top-0 z-[90] flex items-center gap-3 bg-[#087F49] px-4 py-3 text-white shadow-lg transition-all duration-300 ${showStickyTopBar ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0'}`} aria-hidden={!showStickyTopBar}>
        <button type="button" onClick={onOpenMore} aria-label="Buka menu SIMPATIK" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/10"><Menu size={21}/></button>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-bold">{profileName.trim().charAt(0).toUpperCase()}</span>
        <div className="min-w-0"><p className="text-[10px] font-medium text-emerald-100">Assalamu'alaikum</p><p className="truncate text-sm font-extrabold">{profileName}</p></div>
      </div>
      <section className="relative w-full bg-white pt-3">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 md:px-8">
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-[#D5EADB] bg-[#F5FBF7] px-3 py-3 shadow-sm">
            <button type="button" onClick={onOpenMore} aria-label="Buka menu SIMPATIK" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#087F49] transition hover:bg-[#E3F7EC]"><Menu size={21}/></button>
            {firebaseUser?.photoURL ? <img src={firebaseUser.photoURL} alt="Foto profil" referrerPolicy="no-referrer" className="h-11 w-11 shrink-0 rounded-full border border-[#D5EADB] object-cover"/> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E3F7EC] text-base font-bold text-[#087F49]">{profileName.trim().charAt(0).toUpperCase()}</span>}
            <div className="min-w-0"><p className="text-xs font-medium text-slate-500">Assalamu'alaikum</p><p className="truncate text-sm font-extrabold text-slate-900">{profileName}</p></div>
          </div>
        </div>
      </section>
      <div className="sticky z-20 flex min-h-[112px] flex-col items-center gap-3 bg-white py-4 shadow-[0_5px_12px_rgba(15,70,40,0.04)] sm:min-h-[132px] sm:flex-row sm:justify-between sm:gap-5 md:min-h-[150px] lg:py-5" style={{ top: showStickyTopBar ? 56 : 0 }}>
            <div className="w-full min-w-0 flex-1 text-center sm:text-left">
              <p className="text-[21px] font-bold leading-tight text-[#087F49]">Selamat datang ✨</p>
              <h1 className="mt-1 text-[25px] font-black leading-tight tracking-tight text-[#087F49] sm:text-3xl md:text-5xl lg:text-6xl">Simpatik SMP Islam Al-Wasi'</h1>
              <p className="mt-2 whitespace-nowrap text-[9px] font-semibold leading-snug text-slate-700 sm:text-xs md:text-sm lg:text-[15px]">Sistem Informasi Manajemen, Pembelajaran dan Asesmen</p>
              <p className="mt-1 whitespace-nowrap text-[9px] font-medium text-slate-500 sm:text-[11px] md:text-xs lg:text-sm">Terpadu, Interaktif &amp; Kolaboratif</p>
            </div>
            <div className="flex w-full shrink-0 justify-center sm:w-auto sm:justify-end">
              <img src={`${import.meta.env.BASE_URL}images/file_00000000eb048211946c4f7244fe33ac.png`} alt="Ilustrasi pembelajaran digital SIMPATIK" className="h-40 w-56 object-contain sm:h-24 sm:w-36 md:h-32 md:w-44 lg:h-40 lg:w-56" width="224" height="160" loading="eager" />
            </div>
          </div>
      <section className="relative z-10 bg-white pb-2 pt-3">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 md:px-8">
          <section aria-label="Layanan Simpatik" className="pb-3 pt-3">
            <h2 className="mb-3 text-left text-sm font-extrabold tracking-wide text-[#075B3A] sm:text-base">Layanan Simpatik</h2>
            <div className="grid grid-cols-4 gap-2">
              <button type="button" onClick={() => onNavigate('spmb')} className="group flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-1 text-center transition hover:-translate-y-0.5"><UserRoundPlus size={23} strokeWidth={2} className="text-amber-600 transition group-hover:scale-110" /><span className="text-[10px] font-extrabold leading-tight text-slate-800">SPMB</span></button>
              <button type="button" onClick={() => window.location.assign('https://amdstudio27.github.io/Simpatik-for-students-V2/')} className="group flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-1 text-center transition hover:-translate-y-0.5"><UsersRound size={23} strokeWidth={2} className="text-blue-600 transition group-hover:scale-110" /><span className="text-[10px] font-extrabold leading-tight text-slate-800">Students</span></button>
              <button type="button" onClick={() => window.location.assign('https://amiruddin-stack.github.io/Simpatik-for-Counseling/')} className="group flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-1 text-center transition hover:-translate-y-0.5"><HeartHandshake size={23} strokeWidth={2} className="text-violet-600 transition group-hover:scale-110" /><span className="text-[10px] font-extrabold leading-tight text-slate-800">Counseling</span></button>
              <button type="button" onClick={() => window.location.assign('https://amdstudio27.github.io/Simpatik-for-report/')} className="group flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-1 text-center transition hover:-translate-y-0.5"><FileText size={23} strokeWidth={2} className="text-emerald-700 transition group-hover:scale-110" /><span className="text-[10px] font-extrabold leading-tight text-slate-800">Report</span></button>
            </div>
          </section>
        </div>
      </section>

<main className="relative z-10 mx-auto max-w-[1240px] space-y-5 px-4 pt-3 pb-24 md:px-8 md:pb-8">
        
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
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-500">{attendanceTotal ? `${attendanceTotal} catatan presensi tercatat hari ini.` : 'Belum ada presensi yang disimpan untuk hari ini.'}</p>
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
              {attendanceWarnings.length ? <div className="space-y-2">{attendanceWarnings.slice(0, 6).map(item => <div key={item.student.id} className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 p-3"><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{item.student.name}</p><p className="text-[10px] text-slate-500">{item.student.className} · {item.sessions} pertemuan tercatat</p></div><span className="shrink-0 text-sm font-black text-rose-600">{item.rate}%</span></div>)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">Belum ada siswa dengan kehadiran 75% atau kurang. Peringatan dihitung setelah minimal 5 pertemuan tercatat.</p>}
            </div>
            <div><div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-extrabold text-slate-800">Siswa dengan kasus terbanyak</h3><span className="rounded-full bg-rose-100 px-2 py-1 text-[10px] font-bold text-rose-700">{frequentCases.length} siswa</span></div>
              {frequentCases.length ? <div className="space-y-2">{frequentCases.slice(0, 6).map(item => <div key={item.studentName+item.className} className="flex items-center justify-between gap-3 rounded-xl border border-rose-100 p-3"><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{item.studentName}</p><p className="text-[10px] text-slate-500">{item.className} · Terakhir {item.latest}</p></div><span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-rose-700">{item.count} kasus</span></div>)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">Belum ada catatan pelanggaran siswa.</p>}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
