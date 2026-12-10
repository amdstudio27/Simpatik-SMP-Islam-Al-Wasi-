import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Home, UserRound, GraduationCap, BookOpen, Printer, Users,
  NotebookPen, FileText, LogOut, CalendarDays, X, Settings,
  ChevronDown, Database, ClipboardCheck, NotebookText, CircleHelp,
  SunMoon, Megaphone, Globe2
} from 'lucide-react';

export type NavTab =
  | 'dashboard' | 'attendance' | 'journal'
  | 'assessment' | 'exams' | 'grades' | 'master' | 'reports'
  | 'settings' | 'account' | 'classes' | 'subjects' | 'ils' | 'homeroom' | 'academic' | 'schedule' | 'more' | 'announcements' | 'administrasi' | 'google-form-exams' | 'spmb' | 'school-profile' | 'school-programs' | 'education-calendar' | 'complaints' | 'evaluations' | 'catatan' | 'qa' | 'theme' | 'website';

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
  { tab: 'education-calendar', label: 'Kalender Pendidikan', icon: CalendarDays },
  { tab: 'administrasi', label: 'Administrasi', icon: Printer },
];
const academicItems: { tab: NavTab; label: string; icon: React.ElementType }[] = [
  { tab: 'homeroom', label: 'Guru Wali', icon: UserRound },
  { tab: 'attendance', label: 'Presensi Siswa', icon: Users },
  { tab: 'journal', label: 'Jurnal', icon: NotebookPen },
  { tab: 'exams', label: 'Ujian', icon: FileText },
  { tab: 'schedule', label: 'Jadwal', icon: CalendarDays },
];
const reportItems: { tab: NavTab; label: string; icon: React.ElementType }[] = [
  { tab: 'reports', label: 'Laporan', icon: FileText },
  { tab: 'evaluations', label: 'Evaluasi', icon: ClipboardCheck },
];
const settingsItems: { tab: NavTab; label: string; icon: React.ElementType }[] = [
  { tab: 'account', label: 'Akun', icon: UserRound },
  { tab: 'school-profile', label: 'Profil', icon: GraduationCap },
  { tab: 'theme', label: 'Tema', icon: SunMoon },
];
const isIn = (tab: NavTab, items: { tab: NavTab }[]) => items.some(item => item.tab === tab);
const isAcademicTab = (tab: NavTab) => isIn(tab, academicItems);

const LogoutConfirmationButton: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => {
  const { logout } = useAuth();
  const [showConfirmation, setShowConfirmation] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setShowConfirmation(true)} className={mobile
        ? "flex w-full items-center gap-2 rounded-xl px-3 py-3 text-sm font-bold text-rose-600 hover:bg-rose-50"
        : "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"}>
        <LogOut size={mobile ? 17 : 16}/>Keluar
      </button>
      {showConfirmation && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="logout-confirmation-title">
          <section className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"><LogOut size={20}/></div>
            <h2 id="logout-confirmation-title" className="text-base font-extrabold text-slate-900">Yakin Ingin Keluar?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Anda akan keluar dari akun SIMPATIK. Pastikan pekerjaan Anda sudah tersimpan.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setShowConfirmation(false)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">Batal</button>
              <button type="button" onClick={() => { setShowConfirmation(false); void logout(); }} className="rounded-xl bg-rose-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-rose-700">Ya, Keluar</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
};

const GroupToggle: React.FC<{
  label: string; icon: React.ElementType; open: boolean; active: boolean;
  onClick: () => void; mobile?: boolean;
}> = ({ label, icon: Icon, open, active, onClick, mobile = false }) => (
  <button type="button" onClick={onClick} aria-expanded={open}
    className={mobile
      ? `flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${active ? 'text-[#087F49]' : 'text-slate-700 hover:bg-slate-50'}`
      : `flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${active ? 'text-[#087F49]' : 'text-slate-700 hover:bg-slate-50'}`}>
    <span className={mobile ? "flex items-center gap-3" : "flex items-center gap-2.5"}><Icon size={mobile ? 19 : 16} strokeWidth={1.9}/>{label}</span>
    <ChevronDown size={mobile ? 17 : 15} className={`transition-transform ${open ? 'rotate-180' : ''}`}/>
  </button>
);

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({ activeTab, onNavigate }) => {
  const { currentUser, firebaseUser } = useAuth();
  const canManageMasterData = currentUser?.role === 'super_admin';
  const [dataOpen, setDataOpen] = useState(() => ['more', 'master', 'website'].includes(activeTab));
  const [academicOpen, setAcademicOpen] = useState(() => isAcademicTab(activeTab));
  const [reportsOpen, setReportsOpen] = useState(() => isIn(activeTab, reportItems));
  const [settingsOpen, setSettingsOpen] = useState(() => isIn(activeTab, settingsItems));
  React.useEffect(() => { if (['more', 'master', 'website'].includes(activeTab)) setDataOpen(true); }, [activeTab]);
  React.useEffect(() => { if (isAcademicTab(activeTab)) setAcademicOpen(true); }, [activeTab]);
  React.useEffect(() => { if (isIn(activeTab, reportItems)) setReportsOpen(true); }, [activeTab]);
  React.useEffect(() => { if (isIn(activeTab, settingsItems)) setSettingsOpen(true); }, [activeTab]);
  const itemClass = (tab: NavTab) =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold leading-5 transition-colors ${
      activeTab === tab ? 'bg-[#E8F7EF] text-[#047857] shadow-sm' : 'text-slate-600 hover:bg-[#F2FAF5] hover:text-[#076B3A]'
    }`;
  const nested = "ml-2 space-y-0.5 border-l border-slate-100 pl-2";
  return (
    <aside className="sticky top-0 hidden h-screen w-[258px] shrink-0 flex-col border-r border-slate-200 bg-white px-3 pb-3 pt-3 md:flex">
      <div className="mb-3 flex items-center gap-2.5 border-b border-slate-200 px-2 pb-3">
        <img src={`${import.meta.env.BASE_URL}logo-alwasi.png`} alt="Logo SMP Islam Al-Wasi'" className="h-9 w-9 shrink-0 object-contain" />
        <span className="min-w-0 text-xs font-extrabold tracking-tight text-slate-900">SMP Islam Al-Wasi'</span>
      </div>
      <nav aria-label="Navigasi utama" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {primaryItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className={itemClass(tab)}><Icon size={16} strokeWidth={1.9}/>{label}</button>)}
        <GroupToggle label="Data" icon={Database} open={dataOpen} active={['more', 'master', 'website'].includes(activeTab)} onClick={() => setDataOpen(v => !v)} />
        {dataOpen && <div className={nested}>
          <button type="button" onClick={() => onNavigate('more')} className={itemClass('more')}><Database size={16}/>Data Sekolah</button>
          {canManageMasterData && <button type="button" onClick={() => onNavigate('master')} className={itemClass('master')}><Users size={16}/>Master Data</button>}
          {canManageMasterData && <button type="button" onClick={() => onNavigate('website')} className={itemClass('website')}><Globe2 size={16}/>Website Sekolah</button>}
        </div>}
        <GroupToggle label="Akademik" icon={BookOpen} open={academicOpen} active={isAcademicTab(activeTab)} onClick={() => setAcademicOpen(v => !v)} />
        {academicOpen && <div className={nested}>{academicItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className={itemClass(tab)}><Icon size={16} strokeWidth={1.9}/>{label}</button>)}</div>}
        <GroupToggle label="Laporan dan Evaluasi" icon={ClipboardCheck} open={reportsOpen} active={isIn(activeTab, reportItems)} onClick={() => setReportsOpen(v => !v)} />
        {reportsOpen && <div className={nested}>{reportItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className={itemClass(tab)}><Icon size={16}/>{label}</button>)}</div>}
        <button type="button" onClick={() => onNavigate('catatan')} className={itemClass('catatan')}><NotebookText size={16}/>Catatan</button>
        <button type="button" onClick={() => onNavigate('announcements')} className={itemClass('announcements')}><Megaphone size={16}/>Pengumuman</button>
        <button type="button" onClick={() => onNavigate('qa')} className={itemClass('qa')}><CircleHelp size={16}/>Q&A</button>
        <GroupToggle label="Pengaturan" icon={Settings} open={settingsOpen} active={isIn(activeTab, settingsItems)} onClick={() => setSettingsOpen(v => !v)} />
        {settingsOpen && <div className={nested}>{settingsItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className={itemClass(tab)}><Icon size={16}/>{label}</button>)}</div>}
      </nav>
      {firebaseUser && !firebaseUser.isAnonymous && currentUser && <div className="mt-auto border-t border-slate-100 pt-2"><LogoutConfirmationButton /></div>}
    </aside>
  );
};

export const MobileSidebar: React.FC<MobileSidebarProps> = ({ activeTab, onNavigate, isOpen, onClose }) => {
  const { currentUser, firebaseUser } = useAuth();
  const canManageMasterData = currentUser?.role === 'super_admin';
  const [dataOpen, setDataOpen] = useState(() => ['more', 'master', 'website'].includes(activeTab));
  const [academicOpen, setAcademicOpen] = useState(() => isAcademicTab(activeTab));
  const [reportsOpen, setReportsOpen] = useState(() => isIn(activeTab, reportItems));
  const [settingsOpen, setSettingsOpen] = useState(() => isIn(activeTab, settingsItems));
  React.useEffect(() => { if (['more', 'master', 'website'].includes(activeTab)) setDataOpen(true); }, [activeTab]);
  React.useEffect(() => { if (isAcademicTab(activeTab)) setAcademicOpen(true); }, [activeTab]);
  React.useEffect(() => { if (isIn(activeTab, reportItems)) setReportsOpen(true); }, [activeTab]);
  React.useEffect(() => { if (isIn(activeTab, settingsItems)) setSettingsOpen(true); }, [activeTab]);
  if (!isOpen) return null;
  const itemClass = (tab: NavTab) =>
    `flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${
      activeTab === tab ? 'bg-gradient-to-br from-[#27C879] via-[#18B66A] to-[#0B9654] text-white shadow-sm' : 'text-slate-600 hover:bg-[#F2FAF5] hover:text-[#076B3A]'
    }`;
  const navigate = (tab: NavTab) => { onNavigate(tab); onClose(); };
  const nested = "ml-2 space-y-1 border-l border-slate-100 pl-2";
  return (
    <>
      <button type="button" aria-label="Tutup sidebar" onClick={onClose} className="fixed inset-0 z-[120] bg-slate-900/35 md:hidden"/>
      <aside aria-label="Sidebar navigasi mobile" className="fixed inset-y-0 left-0 z-[130] flex h-dvh w-[min(86vw,320px)] flex-col border-r border-[#D5EADB] bg-white px-4 py-5 shadow-2xl md:hidden">
        <div className="mb-5 flex items-center justify-between border-b border-slate-100 px-2 pb-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}logo-alwasi.png`} alt="Logo SMP Islam Al-Wasi'" className="h-9 w-9 shrink-0 object-contain" />
            <span className="min-w-0 text-sm font-extrabold tracking-tight text-slate-900">SMP Islam Al-Wasi'</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup sidebar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><X size={19}/></button>
        </div>
        <nav aria-label="Navigasi utama" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {primaryItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => navigate(tab)} className={itemClass(tab)}><Icon size={19} strokeWidth={1.9}/>{label}</button>)}
          <GroupToggle label="Data" icon={Database} open={dataOpen} active={['more', 'master', 'website'].includes(activeTab)} onClick={() => setDataOpen(v => !v)} mobile />
          {dataOpen && <div className={nested}>
            <button type="button" onClick={() => navigate('more')} className={itemClass('more')}><Database size={19}/>Data Sekolah</button>
            {canManageMasterData && <button type="button" onClick={() => navigate('master')} className={itemClass('master')}><Users size={19}/>Master Data</button>}
            {canManageMasterData && <button type="button" onClick={() => navigate('website')} className={itemClass('website')}><Globe2 size={19}/>Website Sekolah</button>}
          </div>}
          <GroupToggle label="Akademik" icon={BookOpen} open={academicOpen} active={isAcademicTab(activeTab)} onClick={() => setAcademicOpen(v => !v)} mobile />
          {academicOpen && <div className={nested}>{academicItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => navigate(tab)} className={itemClass(tab)}><Icon size={19} strokeWidth={1.9}/>{label}</button>)}</div>}
          <GroupToggle label="Laporan dan Evaluasi" icon={ClipboardCheck} open={reportsOpen} active={isIn(activeTab, reportItems)} onClick={() => setReportsOpen(v => !v)} mobile />
          {reportsOpen && <div className={nested}>{reportItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => navigate(tab)} className={itemClass(tab)}><Icon size={19}/>{label}</button>)}</div>}
          <button type="button" onClick={() => navigate('catatan')} className={itemClass('catatan')}><NotebookText size={19}/>Catatan</button>
          <button type="button" onClick={() => navigate('announcements')} className={itemClass('announcements')}><Megaphone size={19}/>Pengumuman</button>
          <button type="button" onClick={() => navigate('qa')} className={itemClass('qa')}><CircleHelp size={19}/>Q&A</button>
          <GroupToggle label="Pengaturan" icon={Settings} open={settingsOpen} active={isIn(activeTab, settingsItems)} onClick={() => setSettingsOpen(v => !v)} mobile />
          {settingsOpen && <div className={nested}>{settingsItems.map(({ tab, label, icon: Icon }) => <button key={tab} type="button" onClick={() => navigate(tab)} className={itemClass(tab)}><Icon size={19}/>{label}</button>)}</div>}
        </nav>
        <p className="mt-3 px-2 text-[10px] leading-5 text-slate-400">Qurani, Ramah Anak dan Berkarakter</p>
        {firebaseUser && !firebaseUser.isAnonymous && currentUser && <div className="mt-3 border-t border-slate-100 pt-3"><LogoutConfirmationButton mobile /></div>}
      </aside>
    </>
  );
};
export const Sidebar: React.FC<SidebarProps> = () => null;
