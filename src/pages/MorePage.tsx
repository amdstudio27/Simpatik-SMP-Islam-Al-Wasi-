import React, { useState } from 'react';
import { ReportCoverPage } from './ReportCoverPage';
import { GraduationCap, Share2, ArrowUpRight, ChevronRight, Copy, ArrowLeft, Users, ClipboardCheck, BookOpen, HeartHandshake, ExternalLink, FileText, PencilLine, Target, NotebookPen, Trophy, Printer, Settings } from 'lucide-react';

export const MorePage: React.FC = () => {
  const [notice, setNotice] = useState('');
  const [showStudentInfo, setShowStudentInfo] = useState(false);
  const [showCounselingInfo, setShowCounselingInfo] = useState(false);
  const [showReportMenu, setShowReportMenu] = useState(false);
  const [showReportCover, setShowReportCover] = useState(false);

  const makeLink = (key: string) => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set(key, '1');
    return url.toString();
  };

  const openSpmbAdmin = () => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('page', 'spmb');
    window.location.assign(url.toString());
  };

  const studentUrl = 'https://amiruddin-stack.github.io/Simpatik-for-Students/';
  const counselingUrl = 'https://amiruddin-stack.github.io/Simpatik-for-Counseling/';
  const reportUrl = 'https://amdstudio27.github.io/Simpatik-for-report/';

  const copyLink = async (url: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setNotice(`Tautan ${label} berhasil disalin.`);
        return;
      }
      const field = document.createElement('textarea');
      field.value = url;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(field);
      setNotice(copied ? `Tautan ${label} berhasil disalin.` : 'Gagal menyalin tautan. Silakan salin secara manual.');
    } catch {
      setNotice('Gagal menyalin tautan. Silakan coba kembali.');
    }
  };

  const shareLink = async (url: string, title: string, text: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url });
      } else {
        await copyLink(url, title);
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        setNotice('Tautan belum dapat dibagikan. Silakan coba kembali.');
      }
    }
  };

  if (showReportMenu) {
    if (showReportCover) return <ReportCoverPage onBack={() => setShowReportCover(false)} />;
    const reportMenus = [
      { label: 'Sampul Rapor', description: 'Pratinjau dan unduh sampul rapor per siswa atau seluruh kelas dalam PDF', icon: Printer },
      { label: 'Input Nilai', description: 'Pengisian nilai siswa berdasarkan kelas dan mata pelajaran', icon: PencilLine },
      { label: 'Input Capaian Kompetensi', description: 'Pengisian deskripsi capaian kompetensi peserta didik', icon: Target },
    ];
    const openMain = () => {
      const url = new URL(window.location.href);
      url.search = '';
      url.hash = '';
      url.searchParams.set('page', 'dashboard');
      window.location.assign(url.toString());
    };
    return (
      <section className="mx-auto max-w-3xl space-y-4">
        <div className="overflow-hidden rounded-3xl border border-[#C9DDF0] bg-white shadow-sm">
          <div className="flex items-center gap-3 bg-gradient-to-br from-[#1769AA] to-[#0F4C81] px-5 py-5 text-white">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15"><FileText size={27}/></span>
            <div>
              <h2 className="text-xl font-extrabold">SIMPATIK For Report</h2>
              <p className="mt-1 text-xs text-blue-100">Pengelolaan nilai dan rapor siswa</p>
            </div>
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            <div className="rounded-2xl border border-[#D9E9F7] bg-[#F3F8FD] p-4">
              <div className="flex items-center gap-2 text-[#1769AA]">
                <FileText size={18}/>
                <h3 className="text-sm font-extrabold">Progres Rapor</h3>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-600">Halaman utama untuk memantau kelengkapan pengisian rapor setiap kelas. Ringkasan progres akan muncul setelah data rapor terhubung ke Supabase.</p>
              <span className="mt-3 inline-flex rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#1769AA] ring-1 ring-[#C9DDF0]">Menunggu integrasi data rapor</span>
            </div>
            <div className="space-y-2">
              {reportMenus.map(({ label, description, icon: Icon }) => (
                <button key={label} type="button" onClick={() => label === 'Sampul Rapor' ? setShowReportCover(true) : setNotice('Menu ' + label + ' belum diaktifkan. Halaman penilaian lama masih menyimpan ke Firestore; koneksi Supabase perlu diselesaikan lebih dahulu agar data rapor tidak terpisah.')} className="flex w-full items-center gap-3 rounded-2xl border border-[#D9E9F7] bg-white p-4 text-left transition hover:border-[#8DB9DE] hover:bg-[#F7FAFE]">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F2FB] text-[#1769AA]"><Icon size={21}/></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold text-slate-800">{label}</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
                  </span>
                  <ChevronRight size={19} className="shrink-0 text-[#1769AA]"/>
                </button>
              ))}
            </div>
            {notice && <p role="status" className="rounded-xl border border-[#C9DDF0] bg-[#F3F8FD] px-4 py-3 text-xs font-semibold text-[#1769AA]">{notice}</p>}
            <button type="button" onClick={openMain} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1769AA] px-4 py-3 text-sm font-extrabold text-white transition hover:bg-[#12568F]">
              <ArrowLeft size={18}/> Kembali ke SIMPATIK Utama
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (showCounselingInfo) {
    return (
      <section className="mx-auto max-w-3xl space-y-4">
        <button type="button" onClick={() => { setShowCounselingInfo(false); setNotice(''); }} className="inline-flex items-center gap-2 rounded-xl px-2 py-2 text-sm font-bold text-[#087F49] hover:bg-[#E3F7EC]">
          <ArrowLeft size={18}/> Kembali ke Layanan Lainnya
        </button>
        <div className="overflow-hidden rounded-3xl border border-[#D5EADB] bg-white shadow-sm">
          <div className="bg-gradient-to-br from-[#087F49] to-[#0B6B42] px-6 py-7 text-white">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15"><HeartHandshake size={30}/></div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-100">Layanan bimbingan dan konseling</p>
            <h2 className="mt-2 text-2xl font-extrabold">SIMPATIK for Counseling</h2>
            <p className="mt-2 text-sm leading-6 text-emerald-50">Portal layanan Bimbingan dan Konseling SMP Islam Al-Wasi’ untuk mendukung pendampingan, konsultasi, dan perkembangan peserta didik.</p>
          </div>
          <div className="space-y-4 p-5 sm:p-6">
            <div className="rounded-2xl bg-[#F4FAF6] p-4">
              <p className="text-sm font-extrabold text-slate-800">Layanan BK Terpadu</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">Akses khusus untuk layanan konseling sekolah.</p>
            </div>
            <div>
              <label htmlFor="counseling-portal-link" className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Link SIMPATIK for Counseling</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id="counseling-portal-link" readOnly value={counselingUrl} onFocus={(event) => event.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-700 outline-none"/>
                <button type="button" onClick={() => void copyLink(counselingUrl, 'SIMPATIK for Counseling')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white hover:bg-[#06683C]"><Copy size={17}/> Salin Link</button>
              </div>
            </div>
            <button type="button" onClick={() => window.location.assign(counselingUrl)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white hover:bg-[#06683C]"><ExternalLink size={18}/> Buka SIMPATIK for Counseling</button>
            <button type="button" onClick={() => void shareLink(counselingUrl, 'SIMPATIK for Counseling', 'Silakan buka portal layanan BK SIMPATIK SMP Islam Al-Wasi’.')} className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#B9DEC8] bg-[#F4FAF6] px-4 py-3 text-sm font-bold text-[#087F49] hover:bg-[#E3F7EC]"><Share2 size={18}/> Bagikan Link</button>
            {notice && <p role="status" className="rounded-xl bg-[#E3F7EC] px-4 py-3 text-xs font-semibold text-[#087640]">{notice}</p>}
          </div>
        </div>
      </section>
    );
  }

  if (showStudentInfo) {
    return (
      <section className="mx-auto max-w-3xl space-y-4">
        <button type="button" onClick={() => { setShowStudentInfo(false); setNotice(''); }} className="inline-flex items-center gap-2 rounded-xl px-2 py-2 text-sm font-bold text-[#087F49] hover:bg-[#E3F7EC]">
          <ArrowLeft size={18}/> Kembali ke Layanan Lainnya
        </button>
        <div className="overflow-hidden rounded-3xl border border-[#D5EADB] bg-white shadow-sm">
          <div className="bg-gradient-to-br from-[#087F49] to-[#0B6B42] px-6 py-7 text-white">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15"><GraduationCap size={30}/></div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-100">Layanan peserta didik</p>
            <h2 className="mt-2 text-2xl font-extrabold">SIMPATIK for Student</h2>
            <p className="mt-2 text-sm leading-6 text-emerald-50">Portal khusus siswa-siswi SMP Islam Al-Wasi’ yang terhubung dengan layanan SIMPATIK sekolah.</p>
          </div>
          <div className="space-y-4 p-5 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-[#F4FAF6] p-4"><Users size={21} className="text-[#087F49]"/><p className="mt-2 text-sm font-extrabold text-slate-800">Pendaftaran</p><p className="mt-1 text-xs leading-5 text-slate-500">Siswa mengajukan pendaftaran dan menunggu persetujuan admin.</p></div>
              <div className="rounded-2xl bg-[#F4FAF6] p-4"><ClipboardCheck size={21} className="text-[#087F49]"/><p className="mt-2 text-sm font-extrabold text-slate-800">Profil Siswa</p><p className="mt-1 text-xs leading-5 text-slate-500">Melengkapi biodata setelah akun disetujui.</p></div>
              <div className="rounded-2xl bg-[#F4FAF6] p-4"><BookOpen size={21} className="text-[#087F49]"/><p className="mt-2 text-sm font-extrabold text-slate-800">Ujian</p><p className="mt-1 text-xs leading-5 text-slate-500">Melihat ujian yang aktif sesuai kelas.</p></div>
            </div>
            <div>
              <label htmlFor="student-portal-link" className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Link SIMPATIK for Student</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id="student-portal-link" readOnly value={studentUrl} onFocus={(event) => event.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-700 outline-none"/>
                <button type="button" onClick={() => void copyLink(studentUrl, 'SIMPATIK for Student')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white hover:bg-[#06683C]"><Copy size={17}/> Salin Link</button>
              </div>
            </div>
            <button type="button" onClick={() => window.location.assign(studentUrl)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white hover:bg-[#06683C]"><ExternalLink size={18}/> Buka SIMPATIK for Students</button>
            <button type="button" onClick={() => void shareLink(studentUrl, 'SIMPATIK for Student', 'Silakan buka portal siswa SIMPATIK SMP Islam Al-Wasi’.')} className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#B9DEC8] bg-[#F4FAF6] px-4 py-3 text-sm font-bold text-[#087F49] hover:bg-[#E3F7EC]"><Share2 size={18}/> Bagikan Link</button>
            {notice && <p role="status" className="rounded-xl bg-[#E3F7EC] px-4 py-3 text-xs font-semibold text-[#087640]">{notice}</p>}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl space-y-3">
      <p className="px-1 text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Layanan SIMPATIK</p>
      <button type="button" onClick={() => { setShowStudentInfo(true); setNotice(''); }} className="flex w-full items-center gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm transition hover:border-[#8ED6AE] hover:bg-[#F7FCF9]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><GraduationCap size={25}/></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">SIMPATIK for Student</span><span className="mt-1 block text-xs text-slate-500">Informasi portal siswa, salin dan bagikan tautan</span></span>
        <ChevronRight size={19} className="shrink-0 text-[#087F49]"/>
      </button>
      <button type="button" onClick={() => { setShowCounselingInfo(true); setNotice(''); }} className="flex w-full items-center gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm transition hover:border-[#8ED6AE] hover:bg-[#F7FCF9]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><HeartHandshake size={25}/></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">SIMPATIK for Counseling</span><span className="mt-1 block text-xs text-slate-500">Layanan Bimbingan dan Konseling sekolah, salin dan bagikan tautan</span></span>
        <ChevronRight size={19} className="shrink-0 text-[#087F49]"/>
      </button>
      <button type="button" onClick={openSpmbAdmin} className="flex w-full items-center gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm transition hover:border-[#8ED6AE] hover:bg-[#F7FCF9]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><GraduationCap size={25}/></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">Simpatik For SPMB</span><span className="mt-1 block text-xs text-slate-500">Kelola pendaftaran, verifikasi, dan penerimaan calon murid baru</span></span>
        <ChevronRight size={19} className="shrink-0 text-[#087F49]"/>
      </button>
      <button type="button" onClick={() => window.location.assign(reportUrl)} className="flex w-full items-center gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm transition hover:border-[#8ED6AE] hover:bg-[#F7FCF9]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><FileText size={25}/></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">Simpatik For Report</span><span className="mt-1 block text-xs text-slate-500">Pengelolaan nilai dan pencetakan rapor siswa</span></span>
        <ChevronRight size={19} className="shrink-0 text-[#087F49]"/>
      </button>
      <button type="button" onClick={() => void shareLink(makeLink(''), 'SIMPATIK SMP Islam Al-Wasi’', 'Akses SIMPATIK SMP Islam Al-Wasi’.')} className="flex w-full items-center gap-3 rounded-2xl border border-[#E2E8E5] bg-white p-4 text-left shadow-sm transition hover:border-[#8ED6AE] hover:bg-[#F7FCF9]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600"><Share2 size={23}/></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">Bagikan Web</span><span className="mt-1 block text-xs text-slate-500">Bagikan tautan SIMPATIK kepada orang lain</span></span>
        <ArrowUpRight size={19} className="shrink-0 text-slate-400"/>
      </button>
      {notice && <p role="status" className="rounded-xl bg-[#E3F7EC] px-4 py-3 text-xs font-semibold text-[#087640]">{notice}</p>}
    </section>
  );
};
