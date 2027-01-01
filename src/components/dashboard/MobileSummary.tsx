import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowLeft, BookOpenCheck, CalendarCheck, NotebookPen } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { supabase } from '../../lib/supabase';
import { loadAbsensiRows, localDateString, studentStatusFromDb, summarizeDay, summarizeStudentDays } from '../../lib/attendanceSummary';
import { IlsReport, IlsWarnings, useIlsReport } from './IlsReport';

// Di HP: 4 kartu kecil, masing-masing membuka halamannya sendiri. Laptop tidak berubah.
const page = 'section[aria-label="Konten Beranda"]';
const css = `
.mini-cards,.mini-head,.mini-body{display:none}
@media (max-width:767px){
  .mini-cards{display:grid;grid-template-columns:1fr 1fr;gap:12px;order:-1}
  .mini-head{display:flex;order:-2}
  .mini-body{display:block;order:-1}
  main[data-mini]{display:flex;flex-direction:column}
  main[data-mini] > :not(.mini-cards):not(.mini-head):not(.mini-body){display:none}
  ${page}:has(> main[data-mini]:not([data-mini=""])) > :not(main){display:none}
  main[data-mini]:not([data-mini=""]) > .mini-cards{display:none}
  main[data-mini="hadir"] > :not(.mini-cards):not(.mini-head):not(.items-stretch):not(.border-amber-200){display:block}
  main[data-mini="jurnal"] > .items-stretch{display:grid}
  main[data-mini="jurnal"] > .items-stretch > :nth-child(1){display:none}
  main[data-mini="awas"] > .border-amber-200{display:block}
  main[data-mini="awas"] > .border-amber-200 > div:nth-child(2) > div:first-child{display:none}
}`;

const cards = [
  { key: 'hadir', title: 'Kehadiran', note: 'Hadir hari ini', icon: CalendarCheck, color: 'text-emerald-700 bg-emerald-50' },
  { key: 'ils', title: 'Islamic Life Skills', note: 'Rata-rata 3 kelas', icon: BookOpenCheck, color: 'text-blue-600 bg-blue-50' },
  { key: 'jurnal', title: 'Jurnal Siswa', note: 'Catatan', icon: NotebookPen, color: 'text-orange-700 bg-orange-50' },
  { key: 'awas', title: 'Peringatan', note: 'Siswa perlu perhatian', icon: AlertTriangle, color: 'text-amber-700 bg-amber-50' },
] as const;

export function MobileSummary() {
  const { settings } = useData();
  const ils = useIlsReport();
  const [main, setMain] = useState<HTMLElement | null>(null);
  const [view, setView] = useState({ open: '', kelas: 0 });
  const [stat, setStat] = useState<{ hadir: string; jurnal: string; flagged: string[] | null }>({ hadir: '…', jurnal: '…', flagged: null });
  const { open, kelas } = view;

  useEffect(() => { setMain(document.querySelector<HTMLElement>(`${page} > main`)); }, []);
  useEffect(() => { if (main) { main.dataset.mini = open; window.scrollTo(0, 0); } }, [main, open, kelas]);
  useEffect(() => {
    // Tombol kembali HP mundur satu tingkat.
    const back = (e: PopStateEvent) => setView({ open: e.state?.mini || '', kelas: e.state?.kelas || 0 });
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  const show = (key: string, level = 0) => { window.history.pushState({ mini: key, kelas: level }, ''); setView({ open: key, kelas: level }); };

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [students, behaviors, notes, rows] = await Promise.all([
          supabase.from('siswa').select('id,status,is_aktif'),
          supabase.from('catatan_perilaku').select('siswa_id,poin,kategori'),
          supabase.from('catatan_jurnal_siswa').select('id', { count: 'exact', head: true }),
          loadAbsensiRows({ academicYear: settings.activeAcademicYear, semester: settings.activeSemester }),
        ]);
        if (students.error || behaviors.error || notes.error) throw new Error('gagal');
        const roster = new Set((students.data || []).filter((s: any) => studentStatusFromDb(s.status, s.is_aktif !== false) === 'Aktif').map((s: any) => String(s.id)));
        const day = summarizeDay(rows, localDateString(), roster);
        const cases = (behaviors.data || []).filter((b: any) => b.kategori !== 'Perilaku Positif' && (b.poin ?? -1) < 0);
        const flagged = new Set<string>(cases.map((b: any) => String(b.siswa_id)));
        summarizeStudentDays(rows).forEach((t, id) => { if (roster.has(id) && t.days >= 5 && Math.round(t.Hadir / t.days * 100) <= 75) flagged.add(id); });
        if (active) setStat({
          hadir: day.attended ? Math.round(day.totals.Hadir / day.attended * 100) + '%' : '-',
          jurnal: String(cases.length + (notes.count || 0)),
          flagged: Array.from(flagged),
        });
      } catch {
        if (active) setStat({ hadir: '-', jurnal: '-', flagged: null });
      }
    })();
    return () => { active = false; };
  }, [settings.activeAcademicYear, settings.activeSemester]);

  if (!main) return null;
  const current = cards.find(c => c.key === open);
  const values: Record<string, string> = {
    hadir: stat.hadir,
    ils: ils.status === 'ready' ? Math.round(ils.total) + '%' : ils.status === 'loading' ? '…' : '-',
    jurnal: stat.jurnal,
    awas: stat.flagged && ils.status === 'ready' ? String(new Set([...stat.flagged, ...ils.tertinggal.map(s => String(s.id))]).size) : '…',
  };

  return createPortal(
    <>
      <style>{css}</style>
      {current && (
        <div className="mini-head page-banner relative min-h-[104px] w-full items-center gap-3 px-4 py-4 text-white">
          <button type="button" onClick={() => window.history.back()} aria-label="Kembali" className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/15"><ArrowLeft size={20} /></button>
          <h1 className="relative z-10 text-xl font-black text-white">{current.title}</h1>
        </div>
      )}
      {open === 'ils' && <div className="mini-body"><IlsReport ils={ils} kelas={kelas} onPick={k => show('ils', k)} /></div>}
      {open === 'awas' && <div className="mini-body"><IlsWarnings ils={ils} /></div>}
      <div className="mini-cards">
        {cards.map(({ key, title, note, icon: Icon, color }) => (
          <button key={key} type="button" onClick={() => show(key)} className="min-h-[132px] rounded-2xl border border-[#D5EADB] bg-white p-3 text-left shadow-sm">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${color}`}><Icon size={19} /></span>
            <span className="mt-2 block text-xs font-extrabold text-slate-800">{title}</span>
            <span className="block text-2xl font-black text-slate-900">{values[key]}</span>
            <span className="block text-[10px] text-slate-500">{note}</span>
          </button>
        ))}
      </div>
    </>,
    main,
  );
}
