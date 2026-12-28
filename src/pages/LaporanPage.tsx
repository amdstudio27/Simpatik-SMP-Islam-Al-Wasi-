import React, { useState } from 'react';
import { ArrowLeft, ChevronRight, FileText, MessageSquareWarning } from 'lucide-react';
import { ReportsPage } from './ReportsPage';
import { PengaduanPage } from './PengaduanPage';

const items = [
  { key: 'akademik' as const, title: 'Laporan Akademik', desc: 'Rapor, kehadiran, jurnal, dan rekap sekolah', icon: FileText },
  { key: 'pengaduan' as const, title: 'Laporan Pengaduan', desc: 'Pengaduan yang dikirim siswa', icon: MessageSquareWarning },
];

export const LaporanPage: React.FC = () => {
  const [view, setView] = useState<'akademik' | 'pengaduan' | null>(null);

  if (view) return (
    <div className="space-y-3">
      <button type="button" onClick={() => setView(null)} className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 print:hidden"><ArrowLeft size={16} /> Pilihan laporan</button>
      {view === 'akademik' ? <ReportsPage /> : <PengaduanPage />}
    </div>
  );

  return (
    <section className="mx-auto max-w-3xl space-y-3">
      {items.map(({ key, title, desc, icon: Icon }) => (
        <button key={key} type="button" onClick={() => setView(key)} className="flex w-full items-center gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><Icon size={24} /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">{title}</span><span className="mt-1 block text-xs text-slate-500">{desc}</span></span>
          <ChevronRight size={19} className="text-[#087F49]" />
        </button>
      ))}
    </section>
  );
};
