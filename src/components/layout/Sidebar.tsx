import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Home, UserRound, GraduationCap, BookOpen, Printer, MessageSquare,
  Users, NotebookPen, FileText, LogOut, CalendarDays, MoreHorizontal,
  X, Settings, ChevronDown, Database, ClipboardCheck, NotebookText, CircleHelp, SunMoon, BookOpen
} from 'lucide-react';

export type NavTab =
  | 'dashboard' | 'attendance' | 'journal'
  | 'assessment' | 'exams' | 'grades' | 'master' | 'reports'
  | 'settings' | 'account' | 'classes' | 'subjects' | 'ils' | 'homeroom' | 'academic' | 'schedule' | 'more' | 'announcements' | 'administrasi' | 'google-form-exams' | 'spmb' | 'school-profile' | 'school-programs' | 'complaints' | 'evaluations' | 'catatan' | 'qa' | 'theme';

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}
interface DesktopSidebarProps { activeTab: NavTab; onNavigate: (tab: NavTab) => void; }
interface MobileSidebarProps { activeTab: NavTab; onNavigate: (tab: NavTab) => void; isOpen: boolean; onClose: () => void; }

const primaryItems: { tab: NavTab; label: string; icon: React.ElementType }[] = [
  { tab: 'dashboard', label: 'Home', icon: Home },
  { tab: 'school-profile', label: 'Profil Sekolah', icon: GraduationCap },
  { tab: 'administrasi', label: 'Administrasi', icon: Printer },
  { tab: 'more', label: 'Data', icon: Database },
];
const academicItems: { tab: NavTab; label: string; icon: React.ElementType }[] = [
  { tab: 'homeroom', label: 'Guru Wali', icon: UserRound },
  { tab: 'attendance', label: 'Presensi Siswa', icon: Users },
  { tab: 'journal', label: 'Jurnal', icon: NotebookPen },
  { tab: 'exams', label: 'Ujian', icon: FileText },
  { tab: 'schedule', label: 'Jadwal', icon: CalendarDays },
];

const isAcademicTab = (tab: NavTab) => academicItems.some((item) => item.tab === tab);

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({ activeTab, onNavigate }) => {
  const { currentUser, firebaseUser, logout } = useAuth();
  const canManageMasterData = currentUser?.role === 'super_admin';
  const [academicOpen, setAcademicOpen] = useState(() => isAcademicTab(activeTab));
  React.useEffect(() => { if (isAcademicTab(activeTab)) setAcademicOpen(true); }, [activeTab]);
  const itemClass = (tab: NavTab) =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold leading-5 transition-colors ${
      activeTab === tab ? 'bg-[#E8F7EF] text-[#047857] shadow-sm' : 'text-slate-600 hover:bg-[#F2FAF5] hover:text-[#076B3A]'
    }`;
  return (
    <aside className="sticky top-0 hidden h-screen w-[258px] shrink-0 flex-col border-r border-slate-200 bg-white px-3 pb-3 pt-2 md:flex">
      <div className="mb-2 border-b border-slate-200 px-2 pb-2"><p className="text-xs font-extrabold tracking-tight text-slate-900">SMP Islam Al-Wasi'</p></div>
      <nav aria-label="Navigasi utama" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {primaryItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className={itemClass(tab)}><Icon size={16} strokeWidth={1.9}/>{label}</button>)}
        <button type="button" onClick={() => setAcademicOpen((open) => !open)} aria-expanded={academicOpen} className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 ${isAcademicTab(activeTab) ? 'text-[#087F49]' : ''}`}>
          <span className="flex items-center gap-2"><BookOpen size={16} strokeWidth={1.9}/>Akademik</span><ChevronDown size={15} className={`transition-transform ${academicOpen ? 'rotate-180' : ''}`}/>
        </button>
        {academicOpen && <div className="ml-2 space-y-0.5 border-l border-slate-100 pl-2">{academicItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className={itemClass(tab)}><Icon size={16} strokeWidth={1.9}/>{label}</button>)}</div>}
        {canManageMasterData && <button type="button" onClick={() => onNavigate('master')} className={itemClass('master')}><Users size={16} strokeWidth={1.9}/>Master Data</button>}
        <div className="pt-1">
          <p className="px-2.5 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Layanan dan Pengaduan</p>
          <button type="button" onClick={() => onNavigate('complaints')} className={itemClass('complaints')}><MessageSquare size={16} strokeWidth={1.9}/>Pengaduan</button>
          <button type="button" onClick={() => onNavigate('evaluations')} className={itemClass('evaluations')}><ClipboardCheck size={16} strokeWidth={1.9}/>Evaluasi</button>
          <button type="button" onClick={() => onNavigate('catatan')} className={itemClass('catatan')}><NotebookText size={16} strokeWidth={1.9}/>Catatan</button>
        </div>
        <button type="button" onClick={() => onNavigate('account')} className={itemClass('account')}><UserRound size={16} strokeWidth={1.9}/>Akun</button>
        <button type="button" onClick={() => onNavigate('qa')} className={itemClass('qa')}><CircleHelp size={16} strokeWidth={1.9}/>Q&A</button>
        <button type="button" onClick={() => onNavigate('theme')} className={itemClass('theme')}><SunMoon size={16} strokeWidth={1.9}/>Tema</button>
        <button type="button" onClick={() => onNavigate('settings')} className={itemClass('settings')}><Settings size={16} strokeWidth={1.9}/>Pengaturan</button>
      </nav>
      {firebaseUser && !firebaseUser.isAnonymous && currentUser && <div className="border-t border-slate-100 pt-2"><button type="button" onClick={() => void logout()} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"><LogOut size={16}/>Keluar</button></div>}
    </aside>
  );
};

export const MobileSidebar: React.FC<MobileSidebarProps> = ({ activeTab, onNavigate, isOpen, onClose }) => {
  const { currentUser, firebaseUser, logout } = useAuth();
  const canManageMasterData = currentUser?.role === 'super_admin';
  const [academicOpen, setAcademicOpen] = useState(() => isAcademicTab(activeTab));
  React.useEffect(() => { if (isAcademicTab(activeTab)) setAcademicOpen(true); }, [activeTab]);
  if (!isOpen) return null;
  const itemClass = (tab: NavTab) =>
    `flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${
      activeTab === tab ? 'bg-gradient-to-br from-[#27C879] via-[#18B66A] to-[#0B9654] text-white shadow-sm' : 'text-slate-600 hover:bg-[#F2FAF5] hover:text-[#076B3A]'
    }`;
  const navigate = (tab: NavTab) => { onNavigate(tab); onClose(); };
  return (
    <>
      <button type="button" aria-label="Tutup sidebar" onClick={onClose} className="fixed inset-0 z-[120] bg-slate-900/35 md:hidden"/>
      <aside aria-label="Sidebar navigasi mobile" className="fixed inset-y-0 left-0 z-[130] flex h-dvh w-[min(86vw,320px)] flex-col border-r border-[#D5EADB] bg-white px-4 py-5 shadow-2xl md:hidden">
        <div className="mb-5 flex items-start justify-between border-b border-slate-100 px-2 pb-5">
          <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">SIMPATIK</p><p className="mt-1 truncate text-base font-extrabold tracking-tight text-slate-900">{currentUser?.displayName || currentUser?.email || 'Pengguna'}</p><p className="mt-0.5 text-[10px] font-semibold text-slate-400">{currentUser?.role === 'super_admin' ? 'Admin Utama' : 'Guru'}</p></div>
          <button type="button" onClick={onClose} aria-label="Tutup sidebar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><X size={19}/></button>
        </div>
        <nav aria-label="Navigasi utama" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {primaryItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => navigate(tab)} className={itemClass(tab)}><Icon size={19} strokeWidth={1.9}/>{label}</button>)}
          <button type="button" onClick={() => setAcademicOpen((open) => !open)} aria-expanded={academicOpen} className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"><span className="flex items-center gap-3"><BookOpen size={19} strokeWidth={1.9}/>Akademik</span><ChevronDown size={17} className={`transition-transform ${academicOpen ? 'rotate-180' : ''}`}/></button>
          {academicOpen && <div className="ml-2 space-y-1 border-l border-slate-100 pl-2">{academicItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => navigate(tab)} className={itemClass(tab)}><Icon size={19} strokeWidth={1.9}/>{label}</button>)}</div>}
          {canManageMasterData && <button type="button" onClick={() => navigate('master')} className={itemClass('master')}><Users size={19}/>Master Data</button>}
          <div className="pt-2">
            <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Layanan dan Pengaduan</p>
            <button type="button" onClick={() => navigate('complaints')} className={itemClass('complaints')}><MessageSquare size={19}/>Pengaduan</button>
            <button type="button" onClick={() => navigate('evaluations')} className={itemClass('evaluations')}><ClipboardCheck size={19}/>Evaluasi</button>
            <button type="button" onClick={() => navigate('catatan')} className={itemClass('catatan')}><NotebookText size={19}/>Catatan</button>
          </div>
          <button type="button" onClick={() => navigate('account')} className={itemClass('account')}><UserRound size={19}/>Akun</button>
          <button type="button" onClick={() => navigate('qa')} className={itemClass('qa')}><CircleHelp size={19}/>Q&A</button>
          <button type="button" onClick={() => navigate('theme')} className={itemClass('theme')}><SunMoon size={19}/>Tema</button>
          <button type="button" onClick={() => navigate('settings')} className={itemClass('settings')}><Settings size={19}/>Pengaturan</button>
        </nav>
        {firebaseUser && !firebaseUser.isAnonymous && currentUser && <div className="mt-4 border-t border-slate-100 pt-4"><button type="button" onClick={() => { onClose(); void logout(); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-sm font-bold text-rose-600 hover:bg-rose-50"><LogOut size={17}/>Keluar</button></div>}
        <p className="mt-2 px-2 text-[10px] leading-5 text-slate-400">Qurani, Ramah Anak dan Berkarakter</p>
      </aside>
    </>
  );
};
export const Sidebar: React.FC<SidebarProps> = () => null;
