import React from 'react';
import { BookOpen, ClipboardCheck, FileText, Users } from 'lucide-react';
import type { NavTab } from '../components/layout/Sidebar';

const shortcuts: { title: string; description: string; tab: NavTab; icon: React.ElementType; tone: string }[] = [
  { title: 'Presensi', description: 'Kelola kehadiran peserta didik', tab: 'attendance', icon: Users, tone: 'bg-emerald-50 text-emerald-700' },
  { title: 'Jurnal', description: 'Catatan kegiatan pembelajaran', tab: 'journal', icon: BookOpen, tone: 'bg-sky-50 text-sky-700' },
  { title: 'Penilaian', description: 'Input dan kelola hasil belajar', tab: 'assessment', icon: ClipboardCheck, tone: 'bg-violet-50 text-violet-700' },
  { title: 'Ujian', description: 'Pengelolaan ujian sekolah', tab: 'exams', icon: FileText, tone: 'bg-amber-50 text-amber-700' },
];

export const AcademicHubPage: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({ onNavigate }) => (
  <section className="mx-auto max-w-4xl space-y-5">
    <div>
      <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#087F49]">SIMPATIK · RUANG KERJA</p>
      <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Akademik</h2>
      <p className="mt-1 text-sm text-slate-500">Pilih layanan akademik yang ingin dibuka.</p>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:gap-4">
      {shortcuts.map(({ title, description, tab, icon: Icon, tone }) => (
        <button key={tab} type="button" onClick={() => onNavigate(tab)} className="group flex min-h-36 flex-col items-start rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#9CCFB0] hover:shadow-md sm:min-h-40 sm:p-5">
          <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone}`}><Icon size={22}/></span>
          <span className="mt-4 text-sm font-extrabold text-slate-800">{title}</span>
          <span className="mt-1 text-xs leading-5 text-slate-500">{description}</span>
        </button>
      ))}
    </div>
  </section>
);
