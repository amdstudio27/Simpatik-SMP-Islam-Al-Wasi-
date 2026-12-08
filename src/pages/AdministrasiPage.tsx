import React, { useState } from 'react';
import { ClipboardList, Users, CreditCard, ChevronRight, ArrowLeft } from 'lucide-react';
import { useData } from '../context/DataContext';
import { SCHOOL_CLASSES } from '../lib/classes';
import { AttendanceSheetPrint } from '../components/reports/AttendanceSheetPrint';
import { StudentListPrint } from '../components/reports/StudentListPrint';
import { MasterDataPage } from './MasterDataPage';

type PrintType = 'absensi' | 'daftar' | 'pelajar' | 'ujian';

const printItems: { type: PrintType; title: string; description: string; icon: React.ElementType }[] = [
  { type: 'absensi', title: 'Cetak Daftar Hadir', description: 'Pratinjau dan cetak Absen Harian Siswa dengan format yang sama seperti menu Laporan.', icon: ClipboardList },
  { type: 'daftar', title: 'Cetak Daftar Peserta Didik', description: 'Daftar resmi siswa dengan nomor, nama, NIS, NISN, dan tempat tanggal lahir.', icon: Users },
  { type: 'pelajar', title: 'Cetak Kartu Pelajar', description: 'Kartu identitas peserta didik per siswa, per kelas, atau seluruhnya.', icon: CreditCard },
  { type: 'ujian', title: 'Cetak Kartu', description: 'Kartu peserta ujian seluruh peserta didik.', icon: CreditCard },
];

export const AdministrasiPage: React.FC<{ onHeaderChange?: (header: {title:string;description:string;isSubpage:boolean}) => void; onBackHandlerChange?: (handler: () => void) => void }> = ({ onHeaderChange, onBackHandlerChange }) => {
  const { classes } = useData();
  const [selectedPrint, setSelectedPrint] = useState<PrintType | null>(null);
  const [selectedClass, setSelectedClass] = useState<string>(SCHOOL_CLASSES[0]);
  const selectedItem = printItems.find(item => item.type === selectedPrint);
  const bannerTitle = selectedPrint === 'absensi' ? 'Absen Harian Siswa' : selectedPrint === 'daftar' ? 'Daftar Peserta Didik' : selectedPrint === 'pelajar' ? 'Kartu Pelajar' : selectedPrint === 'ujian' ? 'Kartu Peserta Ujian' : 'Administrasi';
  const bannerDescription = selectedPrint === 'absensi'
    ? 'Pratinjau dan cetak daftar hadir siswa per kelas.'
    : selectedPrint === 'daftar'
      ? 'Pratinjau dan cetak daftar resmi peserta didik.'
      : selectedPrint === 'pelajar'
        ? 'Pratinjau dan cetak kartu identitas peserta didik.'
        : selectedPrint === 'ujian'
          ? 'Pratinjau dan cetak kartu peserta ujian.'
          : 'Pencetakan dokumen dan kartu peserta didik.';
  React.useEffect(() => {
    onHeaderChange?.({ title: bannerTitle, description: bannerDescription, isSubpage: Boolean(selectedPrint) });
    onBackHandlerChange?.(() => setSelectedPrint(null));
  }, [selectedPrint, bannerTitle, bannerDescription, onHeaderChange, onBackHandlerChange]);


  if (selectedPrint === 'absensi') {
    return (
      <section className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <label htmlFor="administrasi-absen-class" className="text-xs font-semibold text-slate-600">Pilih Kelas:</label>
          <select id="administrasi-absen-class" value={selectedClass} onChange={event => setSelectedClass(event.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#076B3A] focus:outline-none">
            {(classes.length ? classes : SCHOOL_CLASSES).map(className => <option key={className} value={className}>Kelas {className}</option>)}
          </select>
        </div>
        <AttendanceSheetPrint selectedClass={selectedClass}/>
      </section>
    );
  }

  if (selectedPrint === 'daftar') {
    return (
      <section className="mx-auto max-w-6xl space-y-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setSelectedPrint(null)} aria-label="Kembali ke Administrasi" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D5EADB] bg-white text-[#087F49]">
            <ArrowLeft size={18}/>
          </button>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Daftar Peserta Didik</h2>
            <p className="text-xs text-slate-500">Pratinjau dan cetak daftar resmi siswa aktif, per kelas atau seluruh kelas.</p>
          </div>
        </div>
        <StudentListPrint/>
      </section>
    );
  }

  if (selectedPrint) {
    return <MasterDataPage key={selectedPrint} initialSubTab="cetak-siswa" initialPrintType={selectedPrint} showPrintTypeOptions={false} hidePrintHeader onExitPrint={() => setSelectedPrint(null)} />;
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
