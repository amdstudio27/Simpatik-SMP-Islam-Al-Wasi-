import React, { useState } from 'react';
import { ClipboardList, Users, CreditCard, ChevronRight } from 'lucide-react';
import { MasterDataPage } from './MasterDataPage';

type PrintType = 'absensi' | 'daftar' | 'pelajar' | 'ujian';

const printItems: { type: PrintType; title: string; description: string; icon: React.ElementType }[] = [
  { type: 'absensi', title: 'Cetak Daftar Hadir', description: 'Daftar hadir peserta didik berdasarkan kelas.', icon: ClipboardList },
  { type: 'daftar', title: 'Cetak Daftar Peserta Didik', description: 'Daftar resmi siswa dengan nomor, TTL, nama, NIS, dan NISN.', icon: Users },
  { type: 'pelajar', title: 'Cetak Kartu Pelajar', description: 'Kartu identitas peserta didik per siswa, per kelas, atau seluruhnya.', icon: CreditCard },
  { type: 'ujian', title: 'Cetak Kartu', description: 'Kartu peserta ujian seluruh peserta didik.', icon: CreditCard },
];

export const AdministrasiPage: React.FC = () => {
  const [selectedPrint, setSelectedPrint] = useState<PrintType | null>(null);
  if (selectedPrint) {
    return <MasterDataPage key={selectedPrint} initialSubTab="cetak-siswa" initialPrintType={selectedPrint} showPrintTypeOptions={false} onExitPrint={() => setSelectedPrint(null)} />;
  }
  return (
    <section className="mx-auto max-w-3xl space-y-3">
      <p className="px-1 text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Administrasi Sekolah</p>
      {printItems.map(({ type, title, description, icon: Icon }) => (
        <button key={type} type="button" onClick={() => setSelectedPrint(type)} className="flex w-full items-center gap-3 rounded-2xl border border-[#D5EADB] bg-white p-4 text-left shadow-sm transition hover:border-[#8ED6AE] hover:bg-[#F7FCF9]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><Icon size={24}/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-800">{title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span></span>
          <ChevronRight size={19} className="shrink-0 text-[#087F49]"/>
        </button>
      ))}
    </section>
  );
};
