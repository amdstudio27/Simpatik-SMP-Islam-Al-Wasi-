import React, { useState } from 'react';
import {
  Home, Users, NotebookPen, UserRound, GraduationCap, ArrowLeft, MoreHorizontal, CalendarDays, MessageSquare,
  ClipboardCheck, FileText, X
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { HomeTopBar } from './components/layout/HomeTopBar';
import { PageBanner } from './components/layout/PageBanner';
import { NavTab, DesktopSidebar, MobileSidebar } from './components/layout/Sidebar';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { DashboardPage } from './pages/DashboardPage';
import { AttendancePage } from './pages/AttendancePage';
import { JournalPage } from './pages/JournalPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { GradeSummaryPage } from './pages/GradeSummaryPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ExamPage } from './pages/ExamPage';
import { ExamHubPage } from './pages/ExamHubPage';
import { GoogleFormExamPage } from './pages/GoogleFormExamPage';
import { LoginPage } from './pages/LoginPage';
import { DataHubPage } from './pages/DataHubPage';
import { StudentPortalPage } from './pages/StudentPortalPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { AccountPage } from './pages/AccountPage';
import { SpmbPublicPage } from './pages/SpmbPublicPage';
import { SpmbAdminPage } from './pages/SpmbAdminPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { AdministrasiPage } from './pages/AdministrasiPage';
import { SchedulePage, ComplaintPage, EvaluationsPage, EvaluationPrompt } from './pages/OperationalPages';
import { AcademicHubPage } from './pages/AcademicHubPage';
import { GuruWaliPage } from './pages/GuruWaliPage';

function ComingSoonPage({ title, description }: { title: string; description: string }) {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-6 text-center">
      <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-[#E3F7EC] text-3xl font-black text-[#0B8F4D]">ILS</div>
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#0B8F4D]">SIMPATIK AL-WASI’</p>
      <h1 className="text-3xl font-bold text-slate-800">{title}</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">{description}</p>
      <span className="mt-6 rounded-full bg-amber-50 px-4 py-2 text-xs font-bold text-amber-700">Coming Soon</span>
    </section>
  );
}

function AppContent() {
  const { currentUser, loading, updateTeacherIdentity } = useAuth();
  const [identityForm, setIdentityForm] = useState({ fullName: currentUser?.fullName || currentUser?.displayName || '', nickname: currentUser?.nickname || '', position: currentUser?.position || '' });
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityError, setIdentityError] = useState('');
  React.useEffect(() => {
    if (!currentUser) return;
    setIdentityForm({ fullName: currentUser.fullName || currentUser.displayName || '', nickname: currentUser.nickname || '', position: currentUser.position || '' });
  }, [currentUser?.uid, currentUser?.fullName, currentUser?.nickname, currentUser?.position, currentUser?.displayName]);
  const [examSection, setExamSection] = useState<'home' | 'simpatik' | 'gform' | 'cards'>('home');
  const [activeTab, setActiveTabState] = useState<NavTab>(() => (new URLSearchParams(window.location.search).get('page') as NavTab) || 'dashboard');
  const [administrasiBanner, setAdministrasiBanner] = useState({ title: 'Administrasi', description: 'Pencetakan dokumen dan kartu peserta didik', isSubpage: false });
  const [administrasiBackHandler, setAdministrasiBackHandler] = useState<() => void>(() => () => setActiveTabState('dashboard'));
  const handleAdministrasiBackHandlerChange = React.useCallback((handler: () => void) => setAdministrasiBackHandler(() => handler), []);
  const [selectedStudentProfileId, setSelectedStudentProfileId] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [academicMenuOpen, setAcademicMenuOpen] = useState(false);
  React.useEffect(() => {
    if (!academicMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setAcademicMenuOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [academicMenuOpen]);

  const [attendanceHasUnsaved, setAttendanceHasUnsaved] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<NavTab | null>(null);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [splashElapsed, setSplashElapsed] = useState(false);
  React.useEffect(() => { const timer = window.setTimeout(() => setSplashElapsed(true), 2500); return () => window.clearTimeout(timer); }, []);

  const mobileNavItems: { tab: NavTab; label: string; icon: React.ElementType }[] = [
    { tab: 'dashboard', label: 'Home', icon: Home },
    { tab: 'schedule', label: 'Jadwal', icon: CalendarDays },
    { tab: 'academic', label: 'Akademik', icon: GraduationCap },
    { tab: 'homeroom', label: 'Guru Wali', icon: UserRound },
    { tab: 'complaints', label: 'Pengaduan', icon: MessageSquare },
  ];

  const commitNavigation = (tab: NavTab) => {
    const url = new URL(window.location.href);
    url.searchParams.set('page', tab);

    if (tab === 'dashboard') {
      if (window.history.state?.simpatikRoot !== true) {
        window.history.back();
      } else {
        window.history.replaceState({ simpatikTab: 'dashboard', simpatikRoot: true }, '', url);
      }
    } else if (window.history.state?.simpatikRoot === true) {
      // Satu jalur aktif saja: Home -> menu. Pindah sidebar mengganti menu,
      // bukan menambah menu sebelumnya ke riwayat kembali.
      window.history.pushState({ simpatikTab: tab, simpatikRoot: false }, '', url);
    } else {
      window.history.replaceState({ simpatikTab: tab, simpatikRoot: false }, '', url);
    }

    setActiveTabState(tab);
    setMobileSidebarOpen(false);
  };

  const setActiveTab = (tab: NavTab) => {
    if (tab === activeTab) {
      setMobileSidebarOpen(false);
      return;
    }
    if (attendanceHasUnsaved && activeTab === 'attendance') {
      setPendingNavigation(tab);
      setShowUnsavedDialog(true);
      return;
    }
    commitNavigation(tab);
  };

  const discardAndNavigate = () => {
    if (!pendingNavigation) return;
    setAttendanceHasUnsaved(false);
    setShowUnsavedDialog(false);
    commitNavigation(pendingNavigation);
    setPendingNavigation(null);
  };

  React.useEffect(() => {
    // Pastikan riwayat aplikasi hanya memiliki satu titik Home dan satu menu aktif.
    const currentState = window.history.state;
    if (currentState?.simpatikRoot === true) return;

    const initialTab = (currentState?.simpatikTab || activeTab) as NavTab;
    const homeUrl = new URL(window.location.href);
    homeUrl.searchParams.set('page', 'dashboard');
    window.history.replaceState({ simpatikTab: 'dashboard', simpatikRoot: true }, '', homeUrl);

    if (initialTab !== 'dashboard') {
      const initialUrl = new URL(window.location.href);
      initialUrl.searchParams.set('page', initialTab);
      window.history.pushState({ simpatikTab: initialTab, simpatikRoot: false }, '', initialUrl);
    }
  }, []);

  React.useEffect(() => {
    const restore = () => {
      const tab = (window.history.state?.simpatikTab || new URLSearchParams(window.location.search).get('page') || 'dashboard') as NavTab;
      if (attendanceHasUnsaved && activeTab === 'attendance' && tab !== 'attendance') {
        const url = new URL(window.location.href);
        url.searchParams.set('page', 'attendance');
        window.history.pushState({ simpatikTab: 'attendance' }, '', url);
        setPendingNavigation(tab);
        setShowUnsavedDialog(true);
        return;
      }
      setActiveTabState(tab);
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [attendanceHasUnsaved, activeTab]);

  if (loading || !splashElapsed) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#F4FBF6] via-white to-[#E7F7EE] px-6">
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-emerald-100/70 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -right-20 h-80 w-80 rounded-full bg-teal-100/60 blur-3xl" />
        <section className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
          <div className="mb-5 flex h-36 w-36 items-center justify-center sm:h-44 sm:w-44">
            <img src={`${import.meta.env.BASE_URL}logo-alwasi.png`} alt="Logo SMP Islam Al-Wasi’" className="h-full w-full object-contain" />
          </div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-[#087F49]">SMP ISLAM AL-WASI’</p>
          <h1 className="mt-2 text-3xl font-black tracking-[0.08em] text-[#075B3A]">SIMPATIK</h1>
          <p className="mt-2 text-xs font-medium text-slate-500">Sistem Informasi Manajemen Pendidikan</p>
          <div className="mt-8 h-1.5 w-36 overflow-hidden rounded-full bg-emerald-100">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#087F49] to-[#35B98A]" />
          </div>
          <p className="mt-3 text-xs font-semibold text-[#087F49]">Menyiapkan ruang kerja Anda…</p>
        </section>
      </main>
    );
  }

  const studentPath = /\/students?\/?$/.test(window.location.pathname);
  const legacyStudentLink = new URLSearchParams(window.location.search).get('student') === '1';
  if (studentPath || legacyStudentLink) return <StudentPortalPage />;
  if (new URLSearchParams(window.location.search).get('spmb') === '1') return <SpmbPublicPage />;

  const sharedExamLink = new URLSearchParams(window.location.search).has('ujian');
  if (sharedExamLink) return <ExamPage studentMode />;


  if (!currentUser) return <LoginPage />;

  const needsTeacherIdentity = !currentUser.fullName?.trim() || !currentUser.nickname?.trim() || !currentUser.position?.trim();
  const saveTeacherIdentity = async () => {
    setIdentityError('');
    setIdentitySaving(true);
    try {
      await updateTeacherIdentity(identityForm);
    } catch (error) {
      setIdentityError(error instanceof Error ? error.message : 'Identitas gagal disimpan. Silakan coba lagi.');
    } finally {
      setIdentitySaving(false);
    }
  };

  const renderCurrentPage = () => {
    switch (activeTab) {
      case 'dashboard': return <DashboardPage onNavigate={setActiveTab} onOpenMore={() => setMobileSidebarOpen(open => !open)} onOpenStudentProfile={setSelectedStudentProfileId} />;
      case 'announcements': return <AnnouncementsPage audience="staf" />;
      case 'administrasi': return <AdministrasiPage onHeaderChange={setAdministrasiBanner} onBackHandlerChange={handleAdministrasiBackHandlerChange} />;
      case 'attendance': return <AttendancePage onDirtyChange={setAttendanceHasUnsaved} />;
      case 'journal': return <JournalPage />;
      case 'assessment': return <AssessmentPage />;
      case 'grades': return <GradeSummaryPage />;
      case 'master': return <MasterDataPage onOpenStudentProfile={setSelectedStudentProfileId} />;
      case 'classes': return <MasterDataPage initialSubTab="kelas" onOpenStudentProfile={setSelectedStudentProfileId} />;
      case 'subjects': return <MasterDataPage initialSubTab="mapel" />;
      case 'reports': return <ReportsPage />;
      case 'settings': return <SettingsPage />;
      case 'school-profile': return <SettingsPage section="profile" />;
      case 'school-programs': return <SettingsPage section="programs" />;
      case 'complaints': return <ComplaintPage onOpenEvaluations={() => setActiveTab('evaluations')} />;
      case 'evaluations': return <EvaluationsPage />;
      case 'account': return <AccountPage />;
      case 'exams': return <ExamHubPage section={examSection} onSectionChange={setExamSection} />;
      case 'google-form-exams': return <GoogleFormExamPage />;
      case 'ils': return <ComingSoonPage title="ILS" description="Informasi dan layanan ILS sedang dalam tahap persiapan." />;
      case 'homeroom': return <GuruWaliPage />;
      case 'academic': return <AcademicHubPage onNavigate={setActiveTab} />;
      case 'schedule': return <SchedulePage />;
      case 'more': return <DataHubPage />;
      case 'spmb': return <SpmbAdminPage />;
      default: return <DashboardPage onNavigate={setActiveTab} onOpenMore={() => setMobileSidebarOpen(open => !open)} onOpenStudentProfile={setSelectedStudentProfileId} />;
    }
  };

  if (activeTab === 'spmb' && !needsTeacherIdentity) {
    const returnToMain = () => {
      const url = new URL(window.location.href);
      url.searchParams.set('page', 'dashboard');
      window.location.assign(url.toString());
    };

    return (
      <div className="min-h-screen w-full bg-[#F4F8F5] font-sans text-slate-800">
        <header className="sticky top-0 z-40 border-b border-[#D5EADB] bg-white shadow-sm">
          <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]">
                <GraduationCap size={25}/>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#087F49]">SIMPATIK · LAYANAN KHUSUS</p>
                <h1 className="truncate text-lg font-black tracking-tight text-slate-900 sm:text-xl">SIMPATIK FOR SPMB</h1>
                <p className="hidden text-xs text-slate-500 sm:block">Penerimaan Murid Baru SMP Islam Al-Wasi’</p>
              </div>
            </div>
            <button type="button" onClick={returnToMain} className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#B9DEC8] bg-[#F4FAF6] px-3 py-2.5 text-xs font-extrabold text-[#087F49] transition hover:bg-[#E3F7EC] sm:px-4 sm:text-sm">
              <ArrowLeft size={17}/>
              <span className="hidden sm:inline">Kembali ke SIMPATIK Utama</span>
              <span className="sm:hidden">SIMPATIK Utama</span>
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-5 pb-10 sm:px-6 sm:py-7">
          <SpmbAdminPage/>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full font-sans text-slate-800" style={{ backgroundColor: '#FFFFFF' }}>
      <div className="flex min-h-screen w-full">
        <DesktopSidebar activeTab={activeTab} onNavigate={setActiveTab} />
        <div className="min-w-0 flex-1">
          {activeTab !== 'dashboard' && activeTab !== 'schedule' && <HomeTopBar activeTab={activeTab} onNavigate={setActiveTab} onOpenMore={() => setMobileSidebarOpen(open => !open)} onOpenStudentProfile={setSelectedStudentProfileId} />}
          <main className="min-h-screen w-full p-0">
            <div className={activeTab === 'dashboard' ? 'w-full' : 'mx-auto w-full max-w-7xl px-4 pt-5 pb-24 md:px-6 md:py-6'}>
              {activeTab !== 'dashboard' && activeTab !== 'subjects' && activeTab !== 'academic' && <PageBanner activeTab={activeTab} title={activeTab === 'administrasi' ? administrasiBanner.title : activeTab === 'exams' && examSection === 'gform' ? 'Ujian G-Form' : undefined} description={activeTab === 'administrasi' ? administrasiBanner.description : activeTab === 'exams' && examSection === 'gform' ? 'Pengelolaan ujian berbasis Google Forms' : undefined} onBack={() => { if (selectedStudentProfileId) { setSelectedStudentProfileId(null); return; } if (activeTab === 'administrasi' && administrasiBanner.isSubpage) { administrasiBackHandler(); return; } if (activeTab === 'exams' && examSection !== 'home') { setExamSection('home'); return; } setActiveTab('dashboard'); }} />}
              {selectedStudentProfileId ? <StudentProfilePage studentId={selectedStudentProfileId} onBack={() => setSelectedStudentProfileId(null)} /> : renderCurrentPage()}
            </div>
          </main>
        </div>
      </div>

      <MobileSidebar activeTab={activeTab} onNavigate={setActiveTab} isOpen={mobileSidebarOpen} onClose={() => setMobileSidebarOpen(false)} />

      <nav aria-label="Navigasi bawah" className="fixed inset-x-0 bottom-0 z-[100] grid grid-cols-5 border-t border-[#D5EADB] bg-white/95 px-1 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-6px_20px_rgba(15,70,40,0.08)] backdrop-blur md:hidden">
        {mobileNavItems.map(({ tab, label, icon: Icon }) => {
          const selected = tab === 'academic' ? academicMenuOpen : activeTab === tab;
          return (
            <button key={tab} type="button" onClick={() => tab === 'academic' ? setAcademicMenuOpen(true) : setActiveTab(tab)} aria-haspopup={tab === 'academic' ? 'dialog' : undefined} aria-expanded={tab === 'academic' ? academicMenuOpen : undefined} aria-current={tab !== 'academic' && activeTab === tab ? 'page' : undefined} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-bold transition-colors ${selected ? 'text-[#087F49]' : 'text-slate-500'}`}>
              <span className={`flex h-8 w-9 items-center justify-center rounded-xl ${selected ? 'bg-[#E3F7EC]' : ''}`}><Icon size={19} strokeWidth={selected ? 2.4 : 1.9}/></span>
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
      {academicMenuOpen && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-md md:hidden" role="dialog" aria-modal="true" aria-labelledby="academic-menu-title" onClick={() => setAcademicMenuOpen(false)}>
          <section className="w-full max-w-sm rounded-[28px] border border-white/70 bg-white/95 p-5 shadow-2xl" onClick={event => event.stopPropagation()}>
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#087F49]">SIMPATIK · MENU PINTAS</p><h2 id="academic-menu-title" className="mt-1 text-xl font-black text-slate-900">Akademik</h2><p className="mt-1 text-xs text-slate-500">Pilih layanan akademik yang ingin dibuka.</p></div>
              <button type="button" onClick={() => setAcademicMenuOpen(false)} aria-label="Tutup menu Akademik" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><X size={18}/></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                {tab:'attendance' as NavTab,label:'Presensi',description:'Kehadiran peserta didik',Icon:Users,tone:'bg-emerald-50 text-emerald-700'},
                {tab:'journal' as NavTab,label:'Jurnal',description:'Catatan pembelajaran',Icon:NotebookPen,tone:'bg-sky-50 text-sky-700'},
                {tab:'assessment' as NavTab,label:'Penilaian',description:'Input dan hasil belajar',Icon:ClipboardCheck,tone:'bg-violet-50 text-violet-700'},
                {tab:'exams' as NavTab,label:'Ujian',description:'Pengelolaan ujian sekolah',Icon:FileText,tone:'bg-amber-50 text-amber-700'}
              ].map(({tab,label,description,Icon,tone})=>(
                <button key={tab} type="button" onClick={() => {setAcademicMenuOpen(false);setActiveTab(tab);}} className="flex min-h-[126px] flex-col items-start rounded-2xl border border-[#D5EADB] bg-white p-3 text-left shadow-sm transition hover:border-[#9CCFB0] hover:bg-[#F7FCF8]">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={21}/></span>
                  <span className="mt-3 text-sm font-extrabold text-slate-800">{label}</span>
                  <span className="mt-1 text-[11px] leading-4 text-slate-500">{description}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
      {showUnsavedDialog && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="unsaved-title">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-xl text-amber-600">!</div>
            <h2 id="unsaved-title" className="text-base font-bold text-slate-900">Presensi belum disimpan</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Ada perubahan pada absensi atau catatan siswa. Simpan terlebih dahulu agar catatan tidak hilang.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setShowUnsavedDialog(false); setPendingNavigation(null); }} className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-600">Kembali mengisi</button>
              <button type="button" onClick={discardAndNavigate} className="rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-bold text-white">Keluar tanpa simpan</button>
            </div>
          </div>
        </div>
      )}
      {needsTeacherIdentity && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="teacher-identity-title">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-2xl">👤</div>
            <h2 id="teacher-identity-title" className="text-xl font-bold text-slate-900">Lengkapi Identitas</h2>
            <p className="mt-1.5 text-sm leading-5 text-slate-500">Lengkapi identitas Anda terlebih dahulu untuk menggunakan SIMPATIK.</p>
            <div className="mt-5 space-y-4">
              <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Nama Lengkap</span><input autoComplete="name" value={identityForm.fullName} onChange={event => setIdentityForm(form => ({ ...form, fullName: event.target.value }))} placeholder="Masukkan nama lengkap" className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Nama Panggilan</span><input value={identityForm.nickname} onChange={event => setIdentityForm(form => ({ ...form, nickname: event.target.value }))} placeholder="Nama panggilan" className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Jabatan</span><select value={identityForm.position} onChange={event => setIdentityForm(form => ({ ...form, position: event.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"><option value="">Pilih jabatan</option>{['Kepala Sekolah','Wakasek Kesiswaan','Sarpras','Waka Kurikulum','Guru','TU'].map(position => <option key={position} value={position}>{position}</option>)}</select></label>
            </div>
            {identityError && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{identityError}</p>}
            <button type="button" disabled={identitySaving || !identityForm.fullName.trim() || !identityForm.nickname.trim() || !identityForm.position} onClick={saveTeacherIdentity} className="mt-5 w-full rounded-xl bg-[#087F49] px-4 py-3 font-bold text-white shadow-sm transition hover:bg-[#06683B] disabled:cursor-not-allowed disabled:opacity-50">{identitySaving ? 'Menyimpan…' : 'Simpan Identitas'}</button>
          </div>
        </div>
      )}
      {!needsTeacherIdentity && <EvaluationPrompt />}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <AppContent />
      </DataProvider>
    </AuthProvider>
  );
}
