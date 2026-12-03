import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer, Search, Users } from 'lucide-react';
import { useData } from '../context/DataContext';
import type { Student } from '../types';

interface ReportCoverPageProps {
  onBack: () => void;
}

const SCHOOL_NSS = '202190109003';
const ACCREDITATION = 'B';

function classLevel(className: string) {
  const match = className.trim().match(/^(VII|VIII|IX)/i);
  return match?.[1]?.toUpperCase() || className.trim();
}

function ReportCover({ student, settings }: { student: Student; settings: ReturnType<typeof useData>['settings'] }) {
  const address = [settings.address, settings.subdistrict, settings.district, settings.province]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');

  return (
    <article className="report-cover-sheet">
      <div className="report-cover-inner">
        <h1>RAPOR PESERTA DIDIK</h1>
        <p className="report-school-level">SEKOLAH MENENGAH PERTAMA (SMP)</p>
        <div className="report-school-identity">
          <h2>{settings.schoolName || 'SMP ISLAM AL-WASI’'}</h2>
          <p>TERAKREDITASI “{ACCREDITATION}”</p>
          <p>NSS: {SCHOOL_NSS} &nbsp; NPSN: {settings.npsn || '40300223'}</p>
          {address && <p className="report-school-address">Alamat: {address}</p>}
          {(settings.phone || settings.email) && (
            <p>{[settings.phone, settings.email].filter(Boolean).join('  |  ')}</p>
          )}
          {settings.website && <p>{settings.website}</p>}
        </div>

        <div className="report-student-identity">
          <p className="report-field-label">Nama Peserta Didik</p>
          <p className="report-student-name">{student.name || '—'}</p>
          <p className="report-field-label report-number-label">NIS/NISN</p>
          <p className="report-student-number">{student.nis || '—'} / {student.nisn || '—'}</p>
        </div>

        <div className="report-ministry">
          <p>KEMENTERIAN PENDIDIKAN DAN KEBUDAYAAN</p>
          <p>REPUBLIK INDONESIA</p>
        </div>
      </div>
    </article>
  );
}

export const ReportCoverPage: React.FC<ReportCoverPageProps> = ({ onBack }) => {
  const { students, settings } = useData();
  const [selectedClass, setSelectedClass] = useState('Semua Kelas');
  const [search, setSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [printStudents, setPrintStudents] = useState<Student[]>([]);

  const activeStudents = useMemo(
    () => students
      .filter((student) => student.status === 'Aktif')
      .sort((a, b) => a.className.localeCompare(b.className, 'id') || a.name.localeCompare(b.name, 'id')),
    [students],
  );

  const classOptions = useMemo(
    () => [...new Set(activeStudents.map((student) => classLevel(student.className)))].sort(),
    [activeStudents],
  );

  const filteredStudents = useMemo(() => activeStudents.filter((student) => {
    const matchesClass = selectedClass === 'Semua Kelas' || classLevel(student.className) === selectedClass;
    const term = search.trim().toLocaleLowerCase('id-ID');
    const matchesSearch = !term || [student.name, student.nis, student.nisn, student.className]
      .some((value) => String(value || '').toLocaleLowerCase('id-ID').includes(term));
    return matchesClass && matchesSearch;
  }), [activeStudents, selectedClass, search]);

  const selectedStudent = filteredStudents.find((student) => student.id === selectedStudentId) || filteredStudents[0] || null;

  useEffect(() => {
    if (selectedStudent && !filteredStudents.some((student) => student.id === selectedStudentId)) {
      setSelectedStudentId(selectedStudent.id);
    }
  }, [filteredStudents, selectedStudent, selectedStudentId]);

  useEffect(() => {
    if (!printStudents.length) return;
    const handleAfterPrint = () => setPrintStudents([]);
    window.addEventListener('afterprint', handleAfterPrint);
    const timer = window.setTimeout(() => window.print(), 150);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printStudents]);

  const downloadOne = () => {
    if (selectedStudent) setPrintStudents([selectedStudent]);
  };

  const downloadAll = () => {
    if (filteredStudents.length) setPrintStudents(filteredStudents);
  };

  return (
    <section className="mx-auto max-w-6xl space-y-4">
      <style>{`
        .report-cover-preview { position: relative; overflow: hidden; width: min(100%, 520px); aspect-ratio: 210 / 297; margin: 0 auto; background: #fff; color: #111; border: 1px solid #dbe3e8; box-shadow: 0 8px 28px rgba(15, 23, 42, .10); }
        .report-cover-sheet { box-sizing: border-box; width: 210mm; height: 297mm; padding: 23mm 19mm 20mm; background: #fff; color: #111; font-family: "Times New Roman", serif; display: flex; }
        .report-cover-inner { width: 100%; display: flex; flex-direction: column; align-items: center; text-align: center; }
        .report-cover-inner h1 { margin: 0; font-size: 23pt; font-weight: 700; letter-spacing: .3px; }
        .report-school-level { margin: 12mm 0 0; font-size: 15pt; font-weight: 700; }
        .report-school-identity { margin-top: 11mm; width: 100%; font-size: 11pt; line-height: 1.55; }
        .report-school-identity h2 { margin: 0 0 2mm; font-size: 18pt; font-weight: 700; }
        .report-school-identity p { margin: 0; }
        .report-school-address { margin-top: 4mm !important; }
        .report-student-identity { margin-top: auto; margin-bottom: auto; width: 100%; }
        .report-field-label { margin: 0; font-size: 14pt; font-weight: 700; }
        .report-student-name { margin: 7mm 0 0; font-size: 18pt; font-weight: 700; text-transform: uppercase; }
        .report-number-label { margin-top: 19mm; }
        .report-student-number { margin: 7mm 0 0; font-size: 16pt; font-weight: 700; }
        .report-ministry { margin-top: auto; font-size: 15pt; line-height: 1.5; font-weight: 700; }
        .report-ministry p { margin: 0; }
        .report-print-root { display: none; }
        @media (max-width: 600px) { .report-cover-preview > div { transform: translateX(-50%) scale(.45) !important; left: 50%; position: absolute; top: 0; transform-origin: top center; } }\n        @media (max-width: 380px) { .report-cover-preview > div { transform: translateX(-50%) scale(.38) !important; } }\n        @media print {
          @page { size: A4 portrait; margin: 0; }
          html, body { width: 210mm !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
          body * { visibility: hidden !important; }
          .report-print-root, .report-print-root * { visibility: visible !important; }
          .report-print-root { display: block !important; position: absolute; inset: 0 auto auto 0; width: 210mm; }
          .report-cover-sheet { margin: 0; border: 0; box-shadow: none; break-after: page; page-break-after: always; }
          .report-cover-sheet:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-[#1769AA] hover:bg-[#E8F2FB]">
          <ArrowLeft size={18}/> Kembali ke SIMPATIK for Report
        </button>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadOne} disabled={!selectedStudent} className="inline-flex items-center gap-2 rounded-xl bg-[#1769AA] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">
            <Download size={17}/> Unduh Sampul Siswa
          </button>
          <button type="button" onClick={downloadAll} disabled={!filteredStudents.length} className="inline-flex items-center gap-2 rounded-xl border border-[#1769AA] bg-white px-4 py-2.5 text-sm font-bold text-[#1769AA] disabled:opacity-40">
            <Printer size={17}/> Unduh Semua PDF ({filteredStudents.length})
          </button>
        </div>
      </div>

      <div className="rounded-3xl border border-[#C9DDF0] bg-white p-4 shadow-sm sm:p-5 print:hidden">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F2FB] text-[#1769AA]"><Users size={22}/></span>
          <div><h2 className="text-lg font-extrabold text-slate-800">Sampul Rapor</h2><p className="text-xs text-slate-500">Data identitas siswa diambil langsung dari Supabase</p></div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr]">
          <select value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700">
            <option>Semua Kelas</option>
            {classOptions.map((className) => <option key={className}>{className}</option>)}
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3">
            <Search size={17} className="text-slate-400"/>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, NIS, atau NISN siswa" className="min-w-0 flex-1 py-3 text-sm outline-none"/>
          </label>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <span>{filteredStudents.length} siswa aktif ditemukan</span>
          <span>Hanya pratinjau dan cetak; data asli tidak diubah</span>
        </div>
        <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-slate-100">
          {filteredStudents.map((student) => (
            <button key={student.id} type="button" onClick={() => setSelectedStudentId(student.id)} className={`flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 ${selectedStudent?.id === student.id ? 'bg-[#E8F2FB]' : 'hover:bg-slate-50'}`}>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{student.name}</span><span className="text-xs text-slate-500">{student.className} · NIS {student.nis || '—'} · NISN {student.nisn || '—'}</span></span>
              <span className="shrink-0 text-xs font-bold text-[#1769AA]">{selectedStudent?.id === student.id ? 'Dipilih' : 'Pilih'}</span>
            </button>
          ))}
          {!filteredStudents.length && <p className="px-4 py-6 text-center text-sm text-slate-500">Tidak ada siswa aktif yang cocok dengan pencarian.</p>}
        </div>
      </div>

      <div className="print:hidden">
        <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-slate-400">Pratinjau Sampul</p>
        {selectedStudent ? (
          <div className="report-cover-preview">
            <div style={{ width: '210mm', height: '297mm', transform: 'scale(.62)', transformOrigin: 'top left' }}>
              <ReportCover student={selectedStudent} settings={settings}/>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Pilih siswa aktif untuk melihat pratinjau sampul.</div>
        )}
      </div>

      <div className="report-print-root" aria-hidden="true">
        {printStudents.map((student) => <ReportCover key={student.id} student={student} settings={settings}/>)}
      </div>
    </section>
  );
};
