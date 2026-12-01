import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { NavTab } from './Sidebar';
import { ChevronDown, Home, UserRound, GraduationCap, BookOpen, ClipboardList, LogOut } from 'lucide-react';

interface HeaderProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  embedded?: boolean;
}

const academicItems: [NavTab, string][] = [
  ['attendance', 'Presensi Siswa'],
  ['journal', 'Jurnal Pembelajaran'],
  ['assessment', 'Input Nilai Kelas'],
  ['grades', 'Rekap Nilai'],
  ['exams', 'Ujian'],
  ['google-form-exams', 'Ujian Form'],
  ['reports', 'Laporan'],
  ['master', 'Data Guru & Siswa'],
  ['homeroom', 'Guru Wali'],
  ['schedule', 'Jadwal'],
];

export const Header: React.FC<HeaderProps> = ({ activeTab, onNavigate, embedded = false }) => {
  const { currentUser, firebaseUser, loading, logout } = useAuth();
  const [academicOpen, setAcademicOpen] = useState(false);
  const academicRef = useRef<HTMLDivElement>(null);
  const academicMenuRef = useRef<HTMLDivElement>(null);
  const [academicPosition, setAcademicPosition] = useState({ left: 0, top: 76 });

  useEffect(() => {
    const closeMenus = (event: MouseEvent) => {
      const target = event.target as Node;
      if (academicRef.current && !academicRef.current.contains(target) && !academicMenuRef.current?.contains(target)) setAcademicOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAcademicOpen(false);
    };
    document.addEventListener('mousedown', closeMenus);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeMenus);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const navigate = (tab: NavTab) => {
    onNavigate(tab);
    setAcademicOpen(false);
  };
  const navClass = (tab: NavTab) => `flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2.5 text-sm font-semibold transition-colors ${activeTab === tab ? 'bg-[#DDF7E9] text-[#087F49]' : 'text-slate-700 hover:bg-[#EAF9F0] hover:text-[#087F49]'}`;
  const isAcademicActive = academicItems.some(([tab]) => tab === activeTab);

  return (
    <header className={embedded ? 'relative z-[9999] w-auto bg-transparent' : 'sticky top-0 z-[9999] w-full border-b border-slate-100 bg-white text-slate-800 shadow-xs'}>
      <div className={embedded ? 'flex min-h-0 items-center' : 'mx-auto flex min-h-[68px] max-w-[1240px] items-center gap-3 px-4 md:px-6'}>
        {!embedded && <button type="button" onClick={() => navigate('dashboard')} className="flex min-w-0 shrink-0 items-center gap-2.5 text-left" aria-label="Akun guru">
          <span className="max-w-[190px] truncate text-xs font-extrabold leading-tight tracking-tight text-slate-900 sm:text-sm">{currentUser?.displayName || currentUser?.email || 'Guru'}</span>
        </button>}

        <nav aria-label="Navigasi utama" className={embedded ? 'hidden' : 'hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex'}>
          <button onClick={() => navigate('dashboard')} className={navClass('dashboard')}><Home size={15}/>Beranda</button>
          <button onClick={() => navigate('settings')} className={navClass('settings')}><UserRound size={15}/>Profil</button>
          <button onClick={() => navigate('classes')} className={navClass('classes')}><GraduationCap size={16}/>Kelas</button>
          <button onClick={() => navigate('subjects')} className={navClass('subjects')}><BookOpen size={15}/>Mapel</button>
          <div ref={academicRef} className="relative shrink-0">
            <button onClick={() => {
              const rect = academicRef.current?.getBoundingClientRect();
              if (rect) setAcademicPosition({ left: Math.max(8, Math.min(rect.left, window.innerWidth - 250)), top: rect.bottom + 8 });
              setAcademicOpen(value => !value);
            }} aria-expanded={academicOpen} className={`flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-sm font-semibold transition-colors ${isAcademicActive || academicOpen ? 'bg-[#E3F7EC] text-[#0B8F4D]' : 'text-slate-700 hover:bg-[#F2FAF5] hover:text-[#0B8F4D]'}`}>
              <ClipboardList size={15}/>Akademik<ChevronDown size={14}/>
            </button>
          </div>
          <button onClick={() => navigate('ils')} className={navClass('ils')}>ILS</button>
        </nav>

        <div className={embedded ? 'flex shrink-0 items-center' : 'ml-auto flex shrink-0 items-center gap-2'}>
          {!embedded && <div className="hidden max-w-[180px] text-right sm:block">
            <p className="truncate text-xs font-bold text-slate-700">{currentUser?.displayName || 'Akun'}</p>
            <p className="truncate text-[10px] text-slate-400">{currentUser?.role === 'super_admin' ? 'Admin Utama' : currentUser?.email || ''}</p>
          </div>}
          {!embedded && (firebaseUser && !firebaseUser.isAnonymous && currentUser ? (
            <button type="button" onClick={() => void logout()} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"><LogOut size={14}/>Keluar</button>
          ) : (
            <button type="button" onClick={() => window.location.assign(import.meta.env.BASE_URL)} disabled={loading} className="rounded-xl bg-[#18B66A] px-3 py-2 text-xs font-bold text-white hover:bg-[#0B9654] disabled:opacity-60">{loading ? 'Memeriksa…' : 'Login Email'}</button>
          ))}
        </div>
      </div>

      {academicOpen && (
        <div ref={academicMenuRef} style={{ left: academicPosition.left, top: academicPosition.top }} className="fixed z-[10000] w-60 rounded-2xl border border-[#D5EADB] bg-white p-2 text-slate-700 shadow-xl">
          {academicItems.map(([tab, label]) => <button key={tab} onClick={() => navigate(tab)} className={`block w-full rounded-xl px-3.5 py-2.5 text-left text-sm transition hover:bg-[#E3F7EC] ${activeTab === tab ? 'bg-[#E3F7EC] font-bold text-[#076B3A]' : ''}`}>{label}</button>)}
        </div>
      )}


    </header>
  );
};
