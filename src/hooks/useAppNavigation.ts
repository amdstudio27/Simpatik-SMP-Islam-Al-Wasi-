import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { NavTab } from '../components/layout/Sidebar';

/**
 * Navigasi aplikasi + riwayat peramban (tombol Kembali bawaan HP).
 *
 * Aturan: setiap berpindah halaman menambah satu entri riwayat, sehingga tombol Kembali
 * mundur halaman demi halaman sampai Home. Lapisan di dalam halaman (profil siswa, sub-halaman
 * Ujian, sub-halaman Administrasi) juga punya entri sendiri, jadi Kembali menutup lapisan itu dahulu.
 * Menekan Home membersihkan seluruh tumpukan dan kembali ke Home.
 */

export type ExamSection = 'home' | 'simpatik' | 'gform' | 'cards';
export type AdministrasiBanner = { title: string; description: string; isSubpage: boolean };
export const DEFAULT_ADMINISTRASI_BANNER: AdministrasiBanner = {
  title: 'Administrasi',
  description: 'Pencetakan dokumen dan kartu peserta didik',
  isSubpage: false,
};

type HistoryLayer = 'profile' | 'exam' | 'admin';
type SimpatikHistoryState = { simpatikTab?: NavTab; simpatikRoot?: boolean; simpatikDepth?: number; simpatikLayer?: HistoryLayer };

const readHistoryState = (): SimpatikHistoryState => (window.history.state || {}) as SimpatikHistoryState;

const pageUrl = (tab: NavTab): URL => {
  const url = new URL(window.location.href);
  url.searchParams.set('page', tab);
  return url;
};

const pushHistoryEntry = (tab: NavTab, layer?: HistoryLayer): void => {
  const depth = (readHistoryState().simpatikDepth ?? 0) + 1;
  window.history.pushState({ simpatikTab: tab, simpatikRoot: false, simpatikDepth: depth, simpatikLayer: layer }, '', pageUrl(tab));
};

const replaceHistoryEntry = (tab: NavTab): void => {
  const depth = readHistoryState().simpatikDepth ?? 0;
  window.history.replaceState({ simpatikTab: tab, simpatikRoot: depth === 0, simpatikDepth: depth }, '', pageUrl(tab));
};

export function useAppNavigation() {
  const [activeTab, setActiveTabState] = useState<NavTab>(() => (new URLSearchParams(window.location.search).get('page') as NavTab) || 'dashboard');
  const [examSection, setExamSection] = useState<ExamSection>('home');
  const [selectedStudentProfileId, setSelectedStudentProfileId] = useState<string | null>(null);
  const [administrasiBanner, setAdministrasiBanner] = useState<AdministrasiBanner>(DEFAULT_ADMINISTRASI_BANNER);
  const [administrasiBackHandler, setAdministrasiBackHandler] = useState<() => void>(() => () => setActiveTabState('dashboard'));
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [academicMenuOpen, setAcademicMenuOpen] = useState(false);
  const [attendanceHasUnsaved, setAttendanceHasUnsaved] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<NavTab | null>(null);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);

  // Nilai terbaru untuk pendengar popstate (didaftarkan sekali saja).
  const latest = useRef({ activeTab, examSection, selectedStudentProfileId, administrasiBanner, administrasiBackHandler, attendanceHasUnsaved });
  latest.current = { activeTab, examSection, selectedStudentProfileId, administrasiBanner, administrasiBackHandler, attendanceHasUnsaved };
  const pendingFromHistoryRef = useRef(false);
  const skipUnsavedGuardRef = useRef(false);

  const handleAdministrasiBackHandlerChange = useCallback((handler: () => void) => setAdministrasiBackHandler(() => handler), []);

  const commitNavigation = useCallback((tab: NavTab) => {
    const state = readHistoryState();
    const depth = state.simpatikDepth ?? 0;
    if (tab === 'dashboard' && depth > 0) {
      // Home membersihkan tumpukan: kembali langsung ke entri Home.
      skipUnsavedGuardRef.current = true;
      window.history.go(-depth);
    } else if (state.simpatikLayer) {
      // Meninggalkan lapisan: ganti entri lapisan itu, jangan menumpuk entri usang.
      replaceHistoryEntry(tab);
    } else {
      pushHistoryEntry(tab);
    }
    setActiveTabState(tab);
    setSelectedStudentProfileId(null);
    if (tab !== 'administrasi') setAdministrasiBanner(DEFAULT_ADMINISTRASI_BANNER);
    setMobileSidebarOpen(false);
  }, []);

  const setActiveTab = useCallback((tab: NavTab) => {
    const { activeTab: current, attendanceHasUnsaved: dirty } = latest.current;
    if (tab === current) {
      setMobileSidebarOpen(false);
      return;
    }
    if (dirty && current === 'attendance') {
      pendingFromHistoryRef.current = false;
      setPendingNavigation(tab);
      setShowUnsavedDialog(true);
      return;
    }
    commitNavigation(tab);
  }, [commitNavigation]);

  const discardAndNavigate = useCallback(() => {
    if (!pendingNavigation) return;
    setAttendanceHasUnsaved(false);
    setShowUnsavedDialog(false);
    if (pendingFromHistoryRef.current) {
      // Pengguna menekan Kembali: buang entri sementara, lalu ikuti arah riwayat.
      pendingFromHistoryRef.current = false;
      skipUnsavedGuardRef.current = true;
      setPendingNavigation(null);
      window.history.back();
      return;
    }
    commitNavigation(pendingNavigation);
    setPendingNavigation(null);
  }, [pendingNavigation, commitNavigation]);

  const cancelUnsavedDialog = useCallback(() => {
    pendingFromHistoryRef.current = false;
    setShowUnsavedDialog(false);
    setPendingNavigation(null);
  }, []);

  const closeStudentProfile = useCallback(() => {
    if (readHistoryState().simpatikLayer === 'profile') window.history.back();
    else setSelectedStudentProfileId(null);
  }, []);

  const openStudentProfile: Dispatch<SetStateAction<string | null>> = useCallback((value) => {
    const next = typeof value === 'function' ? value(latest.current.selectedStudentProfileId) : value;
    if (!next) {
      closeStudentProfile();
      return;
    }
    if (readHistoryState().simpatikLayer !== 'profile') pushHistoryEntry(latest.current.activeTab, 'profile');
    setSelectedStudentProfileId(next);
  }, [closeStudentProfile]);

  const handleExamSectionChange: Dispatch<SetStateAction<ExamSection>> = useCallback((value) => {
    const current = latest.current.examSection;
    const next = typeof value === 'function' ? value(current) : value;
    if (next === 'home') {
      if (readHistoryState().simpatikLayer === 'exam') window.history.back();
      else setExamSection('home');
      return;
    }
    if (current === 'home' && readHistoryState().simpatikLayer !== 'exam') pushHistoryEntry('exams', 'exam');
    setExamSection(next);
  }, []);

  /** Panah kembali pada banner halaman. */
  const handleBannerBack = useCallback(() => {
    const s = latest.current;
    if (s.selectedStudentProfileId) { closeStudentProfile(); return; }
    if (s.activeTab === 'administrasi' && s.administrasiBanner.isSubpage) { s.administrasiBackHandler(); return; }
    if (s.activeTab === 'exams' && s.examSection !== 'home') { handleExamSectionChange('home'); return; }
    if ((readHistoryState().simpatikDepth ?? 0) > 0) window.history.back();
    else commitNavigation('dashboard');
  }, [closeStudentProfile, handleExamSectionChange, commitNavigation]);

  // Susun riwayat awal: Home sebagai dasar, lalu halaman yang dibuka lewat tautan.
  useEffect(() => {
    const current = readHistoryState();
    if (current.simpatikTab) {
      // Muat ulang di tengah riwayat: lapisan sementara tidak ikut pulih.
      if (current.simpatikLayer) window.history.replaceState({ ...current, simpatikLayer: undefined }, '', window.location.href);
      return;
    }
    const initialTab = latest.current.activeTab;
    window.history.replaceState({ simpatikTab: 'dashboard', simpatikRoot: true, simpatikDepth: 0 }, '', pageUrl('dashboard'));
    if (initialTab !== 'dashboard') pushHistoryEntry(initialTab);
  }, []);

  // Tombol Kembali / Maju peramban.
  useEffect(() => {
    const restore = () => {
      const s = latest.current;
      const state = readHistoryState();
      const tab = (state.simpatikTab || new URLSearchParams(window.location.search).get('page') || 'dashboard') as NavTab;
      const layer = state.simpatikLayer;
      const guardSkipped = skipUnsavedGuardRef.current;
      skipUnsavedGuardRef.current = false;

      if (!guardSkipped && s.attendanceHasUnsaved && s.activeTab === 'attendance' && tab !== 'attendance') {
        pushHistoryEntry('attendance');
        pendingFromHistoryRef.current = true;
        setPendingNavigation(tab);
        setShowUnsavedDialog(true);
        return;
      }

      setActiveTabState(tab);
      if (layer !== 'profile') setSelectedStudentProfileId(null);
      if (layer !== 'exam') setExamSection('home');
      if (tab === 'administrasi') {
        if (layer !== 'admin' && s.administrasiBanner.isSubpage) s.administrasiBackHandler();
      } else {
        setAdministrasiBanner(DEFAULT_ADMINISTRASI_BANNER);
      }
      setMobileSidebarOpen(false);
      setAcademicMenuOpen(false);
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  // Sub-halaman Administrasi memakai entri riwayat sendiri.
  useEffect(() => {
    if (activeTab !== 'administrasi') return;
    const layer = readHistoryState().simpatikLayer;
    if (administrasiBanner.isSubpage && layer !== 'admin') pushHistoryEntry('administrasi', 'admin');
    else if (!administrasiBanner.isSubpage && layer === 'admin') window.history.back();
  }, [activeTab, administrasiBanner.isSubpage]);

  return {
    activeTab, setActiveTab,
    examSection, handleExamSectionChange,
    selectedStudentProfileId, openStudentProfile, closeStudentProfile,
    administrasiBanner, setAdministrasiBanner, handleAdministrasiBackHandlerChange,
    mobileSidebarOpen, setMobileSidebarOpen,
    academicMenuOpen, setAcademicMenuOpen,
    attendanceHasUnsaved, setAttendanceHasUnsaved,
    pendingNavigation, showUnsavedDialog, discardAndNavigate, cancelUnsavedDialog,
    handleBannerBack,
  };
}
