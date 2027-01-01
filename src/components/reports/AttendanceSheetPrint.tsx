import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { getClassLevel } from '../../lib/classes';
import {
  ATTENDANCE_FIRST_PAGE_ROWS, ATTENDANCE_NEXT_PAGE_ROWS,
  buildAttendancePdf, downloadPdf, loadLogoPng,
} from '../../lib/pdfSheets';
import { KOP, judulDaftarHadir, pasangKop } from '../../lib/attendanceKop';

/**
 * Daftar Hadir per kelas (kertas Legal landscape, 14 x 8,5 inci).
 * Daftar siswa, wali kelas, kepala sekolah, semester dan tahun ajaran diambil dari data Supabase
 * melalui DataContext, sehingga otomatis mengikuti perubahan data (mis. wali kelas diganti di Data Guru).
 * Pratinjau di layar memakai HTML; hasil akhirnya adalah berkas PDF landscape yang dibuat langsung
 * di aplikasi (lib/pdfSheets + lib/attendanceKop).
 */

// Wajib memakai BASE_URL: di GitHub Pages aplikasi berjalan di sub-alamat, bukan di akar domain.
const LOGO_SRC = `${import.meta.env.BASE_URL}logo-alwasi.png`;
const DEFAULT_SCHOOL_NAME = 'SMP ISLAM AL-WASI’';

const MEETINGS = 28;
const MIN_ROWS = 35; // baris kosong bernomor ditambahkan sampai 35 (seperti format asli)
const TOTAL_DATA_COLS = MEETINGS + 4 + 1; // 28 pertemuan + H/A/I/S + KET
const MEETING_COLS = Array.from({ length: MEETINGS }, (_, i) => i + 1);
const STATUS_COLS = ['H', 'A', 'I', 'S'];

type SheetRow = { no: number; name: string; gender: string };

const PREVIEW_CSS = `
.absen-sheet-page {
  position: relative; width: 1008pt; height: 612pt; background: #fff; color: #000;
  box-sizing: border-box; overflow: hidden; margin: 0 0 16px 0;
  border: 1px solid #cbd5e1; box-shadow: 0 1px 4px rgba(0,0,0,.08);
  font-family: "Times New Roman", Times, serif;
}
.absen-sheet-head { position: relative; height: 178.6pt; }
.absen-sheet-head .abs { position: absolute; }
.absen-sheet-mark { position: absolute; left: 354pt; top: 156pt; width: 300pt; height: 300pt; object-fit: contain; opacity: .09; pointer-events: none; }
.absen-sheet-table-wrap { margin-left: 122pt; width: 836pt; }
.absen-sheet-table { table-layout: fixed; width: 836pt; border-collapse: collapse; }
.absen-sheet-table th, .absen-sheet-table td {
  border: 0.5pt solid #000; padding: 0 2pt; line-height: 1; overflow: hidden; white-space: nowrap;
}
.absen-sheet-table tr.row { height: 17pt; }
.absen-sheet-table td { font-size: 7.5pt; }
.absen-sheet-table td.c { text-align: center; }
.absen-sheet-table td.no { text-align: center; font-size: 6pt; }
.absen-sheet-table td.n { text-align: left; }
.absen-sheet-table td.b { font-weight: bold; font-size: 6.5pt; }
.absen-sheet-table th { font-size: 7pt; font-weight: bold; text-align: center; }
.absen-sig { position: relative; margin-left: 122pt; width: 836pt; height: 100pt; margin-top: 14pt; font-size: 8pt; font-weight: bold; }
.absen-sig .blk { position: absolute; top: 0; text-align: center; }
.absen-sig .name { display: inline-block; min-width: 90pt; border-bottom: 0.7pt solid #000; padding: 0 2pt; }
@media screen and (min-width: 601px) and (max-width: 1100px) { .absen-sheet-pages { zoom: 0.5; } }
@media screen and (max-width: 600px) { .absen-sheet-pages { zoom: 0.28; } }
`;

const ColGroup: React.FC = () => (
  <colgroup>
    <col style={{ width: '24.5pt' }} />
    <col style={{ width: '170.6pt' }} />
    <col style={{ width: '19.4pt' }} />
    {MEETING_COLS.map((n) => <col key={n} style={{ width: '17.77pt' }} />)}
    {STATUS_COLS.map((l) => <col key={l} style={{ width: '17.8pt' }} />)}
    <col style={{ width: '53.3pt' }} />
  </colgroup>
);

const BodyRows: React.FC<{ rows: SheetRow[] }> = ({ rows }) => (
  <tbody>
    {rows.map((r) => (
      <tr className="row" key={r.no}>
        <td className="no">{r.no}</td>
        <td className="n">{r.name}</td>
        <td className="c b">{r.gender}</td>
        {Array.from({ length: TOTAL_DATA_COLS }, (_, i) => <td key={i} />)}
      </tr>
    ))}
  </tbody>
);

export const AttendanceSheetPrint: React.FC<{ selectedClass: string }> = ({ selectedClass }) => {
  const { students, teachers, subjects, settings } = useData();
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const level = getClassLevel(selectedClass);

  const rows: SheetRow[] = useMemo(() => {
    const list = students.filter((s) => getClassLevel(s.className) === level && s.status === 'Aktif');
    const total = Math.max(list.length, MIN_ROWS);
    return Array.from({ length: total }, (_, i) => ({
      no: i + 1,
      name: list[i] ? list[i].name.toLocaleUpperCase('id-ID') : '',
      gender: list[i]?.gender ?? '',
    }));
  }, [students, level]);

  const studentCount = students.filter((s) => getClassLevel(s.className) === level && s.status === 'Aktif').length;

  const activeTeachers = teachers.filter((t) => t.status === 'Aktif');
  const homeroom = activeTeachers.find((t) => t.role === 'wali_kelas' && getClassLevel(t.assignedClass) === level);
  const subjectTeacher = subject
    ? activeTeachers.find((t) => t.subject.trim().toLowerCase() === subject.trim().toLowerCase())
    : undefined;

  const pages: SheetRow[][] = [rows.slice(0, ATTENDANCE_FIRST_PAGE_ROWS)];
  for (let i = ATTENDANCE_FIRST_PAGE_ROWS; i < rows.length; i += ATTENDANCE_NEXT_PAGE_ROWS) {
    pages.push(rows.slice(i, i + ATTENDANCE_NEXT_PAGE_ROWS));
  }

  const schoolName = (settings.schoolName || DEFAULT_SCHOOL_NAME).toLocaleUpperCase('id-ID');
  const year = new Date().getFullYear();
  const judul = judulDaftarHadir(String(level || ''), subject);

  const handleDownload = async () => {
    setBusy(true);
    setError('');
    try {
      const logo = await loadLogoPng(LOGO_SRC);
      const bytes = await buildAttendancePdf({
        rows,
        level: level || '',
        subject,
        semester: String(settings.activeSemester ?? ''),
        academicYear: String(settings.activeAcademicYear ?? ''),
        schoolName,
        homeroomName: homeroom?.name ?? '',
        principalName: String(settings.principal ?? ''),
        subjectTeacherName: subjectTeacher?.name ?? '',
        year,
        logo: null,
      });
      downloadPdf(await pasangKop(bytes, judul, logo), `${judul.replace(/[\\/:*?"<>|]/g, '-')}.pdf`);
    } catch (err) {
      console.error('Gagal membuat PDF daftar hadir:', err);
      setError('PDF gagal dibuat. Muat ulang halaman lalu coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <style>{PREVIEW_CSS}</style>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-500" htmlFor="absen-mapel">Mata Pelajaran (opsional)</label>
          <select
            id="absen-mapel"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#076B3A] focus:outline-none sm:w-72"
          >
            <option value="">Dikosongkan (diisi tulisan tangan)</option>
            {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <p className="text-[11px] text-slate-500">
            Kelas {level || '-'} · {studentCount} siswa aktif · Kertas Legal (landscape)
          </p>
          {!homeroom && (
            <p className="text-[11px] font-semibold text-amber-700">
              Wali kelas {level || ''} belum diatur. Isi di Data Guru: peran Wali Kelas dan kelas yang diampu.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleDownload}
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#076B3A] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#065A31] disabled:opacity-50"
        >
          <Download size={15} /> {busy ? 'Membuat PDF…' : `Unduh ${judul}`}
        </button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

      <div className="overflow-x-auto">
        <div className="absen-sheet-pages">
          {pages.map((pageRows, pageIndex) => {
            const isFirst = pageIndex === 0;
            const isLast = pageIndex === pages.length - 1;
            return (
              <section className="absen-sheet-page" key={pageIndex}>
                <img className="absen-sheet-mark" src={LOGO_SRC} alt="" />
                {isFirst ? (
                  <div className="absen-sheet-head">
                    <img className="abs" src={LOGO_SRC} alt="" style={{ left: '132pt', top: '18pt', width: '60pt', height: '60pt', objectFit: 'contain' }} />
                    <div className="abs" style={{ left: 0, width: '1008pt', top: '14pt', textAlign: 'center', fontFamily: 'Arial, Helvetica, sans-serif' }}>
                      <div style={{ fontSize: '16pt', fontWeight: 'bold' }}>{KOP.yayasan}</div>
                      <div style={{ fontSize: '18pt', fontWeight: 'bold', color: '#17853f' }}>{KOP.sekolah}</div>
                      <div style={{ fontSize: '8.5pt' }}>{KOP.alamat}</div>
                      <div style={{ fontSize: '8.5pt' }}>{KOP.kontak}</div>
                    </div>
                    <div className="abs" style={{ left: '122pt', width: '836pt', top: '82pt', height: '4pt', borderTop: '2.2pt solid #000', borderBottom: '0.7pt solid #000' }} />
                    <div className="abs" style={{ left: 0, width: '1008pt', top: '95pt', textAlign: 'center', fontSize: '15pt', fontWeight: 'bold' }}>
                      {judul.toUpperCase()}
                    </div>
                    <div className="abs" style={{ left: '125pt', top: '140pt', fontSize: '8pt', fontWeight: 'bold', lineHeight: '11.5pt' }}>
                      <div>Mata Pelajaran{subject ? ` : ${subject}` : ''}</div>
                      <div>Semester {settings.activeSemester}</div>
                      <div>Kelas {level}</div>
                    </div>
                    <div className="abs" style={{ left: '783pt', top: '163pt', fontSize: '8pt', fontWeight: 'bold' }}>Tahun Ajaran</div>
                    <div className="abs" style={{ left: '891pt', top: '163pt', fontSize: '8pt', fontWeight: 'bold' }}>: {settings.activeAcademicYear}</div>
                  </div>
                ) : (
                  <div style={{ height: '53pt' }} />
                )}

                <div className="absen-sheet-table-wrap">
                  <table className="absen-sheet-table">
                    <ColGroup />
                    <thead>
                        <tr style={{ height: '11.5pt' }}>
                          <th rowSpan={3}>NO</th>
                          <th rowSpan={3}>NAMA SISWA</th>
                          <th rowSpan={3}>L/P</th>
                          <th colSpan={TOTAL_DATA_COLS}>PERTEMUAN / TANGGAL</th>
                        </tr>
                        <tr style={{ height: '16.5pt' }}>
                          {MEETING_COLS.map((n) => <th key={n}>{n}</th>)}
                          {STATUS_COLS.map((l) => <th key={l}>{l}</th>)}
                          <th rowSpan={2}>KET</th>
                        </tr>
                        <tr style={{ height: '18.7pt' }}>
                          {Array.from({ length: MEETINGS + 4 }, (_, i) => <th key={i} />)}
                        </tr>
                    </thead>
                    <BodyRows rows={pageRows} />
                  </table>
                </div>

                {isLast && (
                  <div className="absen-sig">
                    <div className="blk" style={{ left: 0, width: '140pt' }}>
                      <div>Mengetahui</div>
                      <div>Kepala Sekolah</div>
                      <div style={{ marginTop: '36pt' }}><span className="name">{settings.principal}</span></div>
                    </div>
                    <div className="blk" style={{ left: '190pt', width: '140pt' }}>
                      <div>Wali Kelas {level}</div>
                      <div>&nbsp;</div>
                      <div style={{ marginTop: '36pt' }}><span className="name">{homeroom?.name ?? ''}</span></div>
                    </div>
                    <div className="blk" style={{ left: '596pt', width: '150pt' }}>
                      <div>Maros, ........................ {year}</div>
                      <div>Guru Mata Pelajaran</div>
                      <div style={{ marginTop: '36pt' }}><span className="name">{subjectTeacher?.name ?? ''}</span></div>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
