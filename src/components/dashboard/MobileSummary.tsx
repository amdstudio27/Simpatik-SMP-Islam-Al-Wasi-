import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowLeft, BookOpenCheck, CalendarCheck, NotebookPen } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { supabase } from '../../lib/supabase';
import { loadAbsensiRows, localDateString, studentStatusFromDb, summarizeDay, summarizeStudentDays } from '../../lib/attendanceSummary';

// Di HP: 4 kartu kecil, masing-masing membuka halamannya sendiri. Laptop tidak berubah.
const page = 'section[aria-label="Konten Beranda"]';
const css = `
.mini-cards,.mini-head{display:none}
@media (max-width:767px){
  .mini-cards{display:grid;grid-template-columns:1fr 1fr;gap:12px;order:-1}
  .mini-head{display:flex;order:-2}
  main[data-mini]{display:flex;flex-direction:column}
  main[data-mini] > :not(.mini-cards):not(.mini-head){display:none}
  ${page}:has(> main[data-mini]:not([data-mini=""])) > :not(main){display:none}
  main[data-mini]:not([data-mini=""]) > .mini-cards{display:none}
  main[data-mini="hadir"] > :not(.mini-cards):not(.mini-head):not(.items-stretch):not(.border-amber-200){display:block}
  main[data-mini="ils"] > .items-stretch,main[data-mini="jurnal"] > .items-stretch{display:grid}
  main[data-mini="ils"] > .items-stretch > :nth-child(2),main[data-mini="jurnal"] > .items-stretch > :nth-child(1){display:none}
  main[data-mini="awas"] > .border-amber-200{display:block}
}`;

const cards = [
  { key: 'hadir', title: 'Kehadiran', note: 'Hadir hari ini', icon: CalendarCheck, color: 'text-emerald-700 bg-emerald-50' },
  { key: 'ils', title: 'Islamic Life Skills', note: 'Lancar (data demo)', icon: BookOpenCheck, color: 'text-blue-600 bg-blue-50' },
  { key: 'jurnal', title: 'Jurnal Siswa', note: 'Catatan', icon: NotebookPen, color: 'text-orange-700 bg-orange-50' },
  { key: 'awas', title: 'Peringatan', note: 'Siswa perlu perhatian', icon: AlertTriangle, color: 'text-amber-700 bg-amber-50' },
] as const;

export function MobileSummary() {
  const { settings } = useData();
  const [main, setMain] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState('');
  const [stat, setStat] = useState({ hadir: '…', ils: '…', jurnal: '…', awas: '…' });

  useEffect(() => { setMain(document.querySelector<HTMLElement>(`${page} > main`)); }, []);
  useEffect(() => { if (main) { main.dataset.mini = open; window.scrollTo(0, 0); } }, [main, open]);
  useEffect(() => {
    // Tombol kembali HP menutup halaman kartu.
    const close = () => setOpen('');
    window.addEventListener('popstate', close);
    return () => window.removeEventListener('popstate', close);
  }, []);

  const show = (key: string) => { window.history.pushState({ mini: key }, ''); setOpen(key); };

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
        const lancar = [...roster].filter(id => [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 10 < 5).length;
        const cases = (behaviors.data || []).filter((b: any) => b.kategori !== 'Perilaku Positif' && (b.poin ?? -1) < 0);
        const flagged = new Set(cases.map((b: any) => String(b.siswa_id)));
        summarizeStudentDays(rows).forEach((t, id) => { if (roster.has(id) && t.days >= 5 && Math.round(t.Hadir / t.days * 100) <= 75) flagged.add(id); });
        if (active) setStat({
          hadir: day.attended ? Math.round(day.totals.Hadir / day.attended * 100) + '%' : '-',
          ils: roster.size ? Math.round(lancar / roster.size * 100) + '%' : '-',
          jurnal: String(cases.length + (notes.count || 0)),
          awas: String(flagged.size),
        });
      } catch {
        if (active) setStat({ hadir: '-', ils: '-', jurnal: '-', awas: '-' });
      }
    })();
    return () => { active = false; };
  }, [settings.activeAcademicYear, settings.activeSemester]);

  if (!main) return null;
  const current = cards.find(c => c.key === open);

  return createPortal(
    <>
      <style>{css}</style>
      {current && (
        <div className="mini-head page-banner relative min-h-[104px] w-full items-center gap-3 px-4 py-4 text-white">
          <button type="button" onClick={() => window.history.back()} aria-label="Kembali ke beranda" className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/15"><ArrowLeft size={20} /></button>
          <h1 className="relative z-10 text-xl font-black text-white">{current.title}</h1>
        </div>
      )}
      <div className="mini-cards">
        {cards.map(({ key, title, note, icon: Icon, color }) => (
          <button key={key} type="button" onClick={() => show(key)} className="min-h-[132px] rounded-2xl border border-[#D5EADB] bg-white p-3 text-left shadow-sm">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${color}`}><Icon size={19} /></span>
            <span className="mt-2 block text-xs font-extrabold text-slate-800">{title}</span>
            <span className="block text-2xl font-black text-slate-900">{stat[key]}</span>
            <span className="block text-[10px] text-slate-500">{note}</span>
          </button>
        ))}
      </div>
    </>,
    main,
  );
}
