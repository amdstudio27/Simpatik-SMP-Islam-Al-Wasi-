import React from 'react';
import {
  ArrowLeft, BookOpen, CalendarCheck, ClipboardCheck, ClipboardList,
  FileBarChart, FileText, GraduationCap, Home,
  Library, Users, UserRound, School, Sparkles, CalendarDays, Database, ClipboardPenLine, Megaphone, Printer, Globe2
} from 'lucide-react';
import { NavTab } from './Sidebar';

const pageDetails: Record<NavTab, { title: string; description: string; icon: React.ElementType }> = {
  'school-profile': { title: 'Data Sekolah', description: 'Profil, data warga sekolah, mata pelajaran, dan program sekolah', icon: School },
  'education-calendar': { title: 'Kalender Pendidikan', description: 'Kalender resmi Kabupaten Maros dan agenda SMP Islam Al-Wasi’ 2026/2027', icon: CalendarDays },
  'school-programs': { title: 'Program Sekolah', description: 'Program unggulan dan kegiatan sekolah', icon: BookOpen },
  complaints: { title: 'Laporan Pengaduan', description: 'Himpunan pengaduan peserta didik untuk ditinjau dan ditindaklanjuti', icon: ClipboardPenLine },
  catatan: { title: 'Catatan Bersama', description: 'Agenda, rapat, keputusan, dan tindak lanjut bersama', icon: ClipboardPenLine },
  qa: { title: 'Tanya Jawab', description: 'Panduan penggunaan SIMPATIK', icon: BookOpen },
  theme: { title: 'Tema', description: 'Pilih tampilan terang atau gelap', icon: Sparkles },
  simulation: { title: 'Mode Simulasi', description: 'Ruang latihan bersama tanpa mengubah data produksi', icon: Database },
  dashboard: { title: 'Beranda', description: 'Pusat informasi dan aktivitas sekolah', icon: Home },
  administrasi: { title: 'Administrasi', description: 'Pencetakan dokumen dan kartu peserta didik', icon: Printer },
  announcements: { title: 'Pengumuman', description: 'Informasi resmi untuk guru, pegawai, dan siswa', icon: Megaphone },
  settings: { title: 'Pengaturan', description: 'Pengaturan dan profil SMP Islam Al-Wasi’', icon: School },
  spmb: { title: 'SPMB', description: 'Penerimaan, verifikasi, dan pengelolaan calon murid baru', icon: GraduationCap },
  account: { title: 'Akun Saya', description: 'Kelola nama lengkap, nama panggilan, dan jabatan akun', icon: UserRound },
  classes: { title: 'Kelas', description: 'Pengelolaan tingkat dan data kelas', icon: GraduationCap },
  subjects: { title: 'Mapel', description: 'Daftar dan pengelolaan mata pelajaran', icon: BookOpen },
  attendance: { title: 'Presensi Siswa', description: 'Pencatatan dan pemantauan kehadiran siswa', icon: CalendarCheck },
  journal: { title: 'Jurnal Pembelajaran', description: 'Catatan kegiatan pembelajaran di kelas', icon: FileText },
  assessment: { title: 'Input Nilai Kelas', description: 'Pengelolaan nilai dan capaian belajar siswa', icon: ClipboardCheck },
  grades: { title: 'Rekap Nilai', description: 'Ringkasan hasil belajar dan nilai siswa', icon: FileBarChart },
  exams: { title: 'Ujian', description: 'Pembuatan, pengelolaan, dan hasil ujian', icon: ClipboardList },
  'google-form-exams': { title: 'Ujian Form', description: 'Pengelolaan ujian berbasis Google Forms', icon: ClipboardPenLine },
  reports: { title: 'Laporan Akademik', description: 'Ringkasan dan dokumentasi kegiatan sekolah', icon: FileBarChart },
  master: { title: 'Master Data', description: 'Pengelolaan data guru dan siswa sekolah', icon: Users },
  ils: { title: 'ILS', description: 'Informasi dan layanan ILS SMP Islam Al-Wasi’', icon: Sparkles },
  homeroom: { title: 'Guru Wali', description: 'Ruang kerja dan pendampingan Guru Wali', icon: UserRound },
  academic: { title: 'Akademik', description: 'Pintasan layanan akademik SIMPATIK', icon: BookOpen },
  schedule: { title: 'Jadwal Pintar', description: 'Jadwal mengajar dan jadwal pelajaran mingguan', icon: CalendarDays },
  more: { title: 'Data', description: 'Data induk sekolah dan pendampingan peserta didik', icon: Database },
  website: { title: 'Website Sekolah', description: 'Pengelolaan konten website publik SMP Islam Al-Wasi’', icon: Globe2 },
};

interface PageBannerProps {
  activeTab: NavTab;
  onBack: () => void;
  title?: string;
  description?: string;
  icon?: React.ElementType;
  onIconClick?: () => void;
}

export const PageBanner: React.FC<PageBannerProps> = ({ activeTab, onBack, title, description, icon, onIconClick }) => {
  const details = pageDetails[activeTab];
  const Icon = icon || details.icon;
  return (
    <section className="page-banner relative mb-5 flex min-h-[104px] w-full items-center justify-between gap-4 px-4 py-4 text-white sm:min-h-[116px] sm:px-6 md:px-7">
      <div className="relative z-10 flex min-w-0 items-center gap-3 sm:gap-4">
        <button type="button" onClick={onBack} aria-label="Kembali ke halaman sebelumnya" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-[#087640] sm:h-11 sm:w-11">
          <ArrowLeft size={20}/>
        </button>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/85 sm:text-[11px]">{activeTab === 'settings' ? 'PROFIL SEKOLAH' : activeTab === 'account' ? 'PENGATURAN · AKUN' : 'SIMPATIK · SMP ISLAM AL-WASI’'}</p>
          <h1 className="mt-0.5 truncate text-xl font-black tracking-tight text-white sm:text-2xl md:text-[28px]">{title || details.title}</h1>
          <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-white/90 sm:text-xs">{description || details.description}</p>
        </div>
      </div>
      {onIconClick ? (
        <button type="button" onClick={onIconClick} aria-label="Buka rekap kehadiran atau kembali ke input presensi" title="Rekap Kehadiran" className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15 text-white shadow-sm backdrop-blur-sm transition hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:h-14 sm:w-14">
          <Icon size={25} strokeWidth={1.9} className={activeTab === 'announcements' ? '-scale-x-100' : undefined}/>
        </button>
      ) : (
        <div className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15 text-white shadow-sm backdrop-blur-sm sm:h-14 sm:w-14">
          <Icon size={25} strokeWidth={1.9} className={activeTab === 'announcements' ? '-scale-x-100' : undefined}/>
        </div>
      )}
    </section>
  );
};
