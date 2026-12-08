import React, { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { SCHOOL_CLASSES, getClassDisplayName, getClassLevel } from '../../lib/classes';

/**
 * Cetak "Daftar Peserta Didik" (kertas A4 portrait).
 * Halaman disusun dengan ukuran tetap, memakai pola yang sama dengan cetak Absen Harian
 * (AttendanceSheetPrint): area cetak diposisikan absolut di pojok kiri atas, sehingga
 * tampilan aplikasi yang tersembunyi tidak menggeser isi dokumen ke bawah.
 */

// Wajib memakai BASE_URL: di GitHub Pages aplikasi berjalan di sub-alamat, bukan di akar domain.
const LOGO_SRC = `${import.meta.env.BASE_URL}logo-rapor.webp`;
const KOP_WILAYAH = 'KABUPATEN MAROS SULAWESI SELATAN';
const KOP_ALAMAT = 'Alamat : Kuri Lompo Desa Nisombalia Kec. Marusu Kab. Maros Sulawesi Selatan';
const DEFAULT_SCHOOL_NAME = 'SMP ISLAM AL-WASI’';

// Ukuran halaman (pt). Tinggi isi per halaman = 840 - 2 x 36 (padding) - cadangan 10.
const USABLE = 758;
const HEAD = 128; // kop + judul (halaman pertama)
const TH = 22; // baris judul kolom
const FOOT = 24; // baris jumlah peserta didik
const ROW_MIN = 14.5;
const ROW_MAX = 19;
const ROW_MULTI = 16;
const LEVEL_ORDER = ['VII', 'VIII', 'IX'];

type ListRow = { id: string; no: number; name: string; small: boolean; nis: string; nisn: string; ttl: string };

const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
.sl-page {
  position: relative; width: 595pt; height: 840pt; box-sizing: border-box; padding: 36pt;
  background: #fff; color: #000; overflow: hidden; margin: 0 auto 16px;
  border: 1px solid #cbd5e1; box-shadow: 0 1px 4px rgba(0,0,0,.08);
  font-family: "Times New Roman", Times, serif;
}
.sl-head { position: relative; height: ${HEAD}pt; }
.sl-logo { position: absolute; left: 0; top: 4pt; width: 46pt; height: 50pt; object-fit: contain; }
.sl-kop { padding-top: 4pt; text-align: center; line-height: 1.15; }
.sl-kop .k1 { font-size: 13pt; font-weight: bold; }
.sl-kop .k2 { font-size: 11pt; font-weight: bold; }
.sl-kop .k3 { font-size: 7.5pt; margin-top: 1pt; }
.sl-rule { position: absolute; left: 0; right: 0; top: 60pt; height: 3pt; border-top: 2pt solid #000; border-bottom: 0.6pt solid #000; }
.sl-title { position: absolute; left: 0; right: 0; top: 76pt; text-align: center; font-size: 13pt; font-weight: bold; letter-spacing: .3pt; }
.sl-sub { position: absolute; left: 0; right: 0; top: 96pt; text-align: center; font-size: 10pt; font-weight: bold; }
.sl-table { table-layout: fixed; width: 523pt; border-collapse: collapse; }
.sl-table th, .sl-table td {
  border: 0.6pt solid #000; padding: 0 4pt; line-height: 1; overflow: hidden; white-space: nowrap;
}
.sl-table th {
  height: ${TH}pt; font-size: 9.5pt; font-weight: bold; text-align: center; background: #ececec;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.sl-table td { font-size: 9.5pt; text-align: left; }
.sl-table td.c { text-align: center; }
.sl-foot { height: ${FOOT}pt; padding-top: 8pt; box-sizing: border-box; font-size: 9.5pt; }
@media screen and (max-width: 900px) { .sl-pages { zoom: 0.6; } }
@media screen and (max-width: 520px) { .sl-pages { zoom: 0.42; } }
@media print {
  body * { visibility: hidden !important; }
  .sl-print-root, .sl-print-root * { visibility: visible !important; }
  .sl-print-root { position: absolute !important; left: 0; top: 0; width: 595pt; }
  .sl-controls { display: none !important; }
  .sl-pages { zoom: 1 !important; }
  .sl-page { margin: 0 !important; border: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; }
  .sl-page:last-child { break-after: auto; page-break-after: auto; }
}
`;

const titleCase = (value: string): string =>
  value.toLocaleLowerCase('id-ID').replace(/(^|[\s(\-/])(\p{L})/gu, (_m: string, pre: string, ch: string) => pre + ch.toLocaleUpperCase('id-ID'));

// Rapikan nama: spasi ganda, "Muh.risky" -> "Muh. Risky", awal kata huruf kecil -> kapital.
const cleanName = (raw: string): string =>
  String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b(Muh|M)\.(?=\p{L})/giu, '$1. ')
    .replace(/(^|\s)(\p{Ll})/gu, (_m: string, pre: string, ch: string) => pre + ch.toLocaleUpperCase('id-ID'));

const formatBirth = (place?: string | null, date?: string | null): string => {
  const p = place ? titleCase(place.trim()) : '';
  let d = '';
  if (date) {
    const parsed = new Date(`${date}T00:00:00`);
    d = Number.isNaN(parsed.getTime()) ? String(date) : parsed.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  return [p, d].filter(Boolean).join(', ') || '-';
};

const levelRank = (className: string): number => {
  const index = LEVEL_ORDER.indexOf(String(getClassLevel(className) || ''));
  return index < 0 ? 99 : index;
};

// Jika semua baris muat satu halaman, tinggi baris disesuaikan. Jika tidak, baris tetap dan dipecah per halaman.
function paginate(rows: ListRow[]): { pages: ListRow[][]; rowH: number } {
  const single = (USABLE - HEAD - TH - FOOT) / Math.max(rows.length, 1);
  if (single >= ROW_MIN) return { pages: [rows], rowH: Math.min(ROW_MAX, single) };
  const first = Math.floor((USABLE - HEAD - TH) / ROW_MULTI);
  const next = Math.floor((USABLE - TH - FOOT) / ROW_MULTI);
  const pages: ListRow[][] = [rows.slice(0, first)];
  for (let i = first; i < rows.length; i += next) pages.push(rows.slice(i, i + next));
  return { pages, rowH: ROW_MULTI };
}

export const StudentListPrint: React.FC = () => {
  const { students, settings } = useData();
  const [scope, setScope] = useState<'kelas' | 'semua'>('kelas');
  const [selectedClass, setSelectedClass] = useState<string>(SCHOOL_CLASSES[0]);
  const level = getClassLevel(selectedClass);

  const rows: ListRow[] = useMemo(() => {
    return students
      .filter((s) => s.status === 'Aktif' && (scope === 'semua' || getClassLevel(s.className) === level))
      .map((s) => ({ student: s, name: cleanName(s.name) }))
      .sort((a, b) => levelRank(a.student.className) - levelRank(b.student.className) || a.name.localeCompare(b.name, 'id'))
      .map(({ student, name }, index) => ({
        id: student.id,
        no: index + 1,
        name,
        small: name.length > 34,
        nis: student.nis || '-',
        nisn: student.nisn || '-',
        ttl: formatBirth(student.birthPlace, student.birthDate),
      }));
  }, [students, scope, level]);

  const { pages, rowH } = paginate(rows);
  const classLabel = getClassDisplayName(selectedClass) || selectedClass;
  const scopeLabel = scope === 'kelas' ? `KELAS ${classLabel}` : 'SEMUA KELAS';
  const schoolName = String(settings.schoolName || DEFAULT_SCHOOL_NAME).toLocaleUpperCase('id-ID');

  const handlePrint = () => {
    const previousTitle = document.title;
    document.title = scope === 'kelas' ? `DAFTAR_PESERTA_DIDIK_KELAS_${level || 'X'}` : 'DAFTAR_PESERTA_DIDIK_SEMUA_KELAS';
    window.print();
    window.setTimeout(() => { document.title = previousTitle; }, 500);
  };

  return (
    <div className="space-y-4">
      <style>{PRINT_CSS}</style>

      <div className="sl-controls flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-semibold text-slate-600">
            Cetak berdasarkan
            <select value={scope} onChange={(e) => setScope(e.target.value as 'kelas' | 'semua')} className="min-w-44 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#076B3A] focus:outline-none">
              <option value="kelas">Per kelas</option>
              <option value="semua">Semua kelas</option>
            </select>
          </label>
          {scope === 'kelas' && (
            <label className="grid gap-1 text-xs font-semibold text-slate-600">
              Pilih kelas
              <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="min-w-44 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#076B3A] focus:outline-none">
                {SCHOOL_CLASSES.map((c) => <option key={c} value={c}>Kelas {c}</option>)}
              </select>
            </label>
          )}
          <p className="pb-2 text-[11px] text-slate-500">{rows.length} siswa aktif · Kertas A4 (portrait)</p>
        </div>
        <button
          type="button"
          onClick={handlePrint}
          disabled={!rows.length}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#076B3A] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#065A31] disabled:opacity-50"
        >
          <Printer size={15} /> Cetak / Simpan PDF
        </button>
      </div>

      <div className="overflow-x-auto">
        <div className="sl-print-root">
          <div className="sl-pages">
            {pages.map((pageRows, pageIndex) => {
              const isFirst = pageIndex === 0;
              const isLast = pageIndex === pages.length - 1;
              return (
                <section className="sl-page" key={pageIndex}>
                  {isFirst && (
                    <div className="sl-head">
                      <img className="sl-logo" src={LOGO_SRC} alt="" />
                      <div className="sl-kop">
                        <div className="k1">{schoolName}</div>
                        <div className="k2">{KOP_WILAYAH}</div>
                        <div className="k3">{KOP_ALAMAT}</div>
                      </div>
                      <div className="sl-rule" />
                      <div className="sl-title">DAFTAR PESERTA DIDIK</div>
                      <div className="sl-sub">{scopeLabel} · TAHUN AJARAN {settings.activeAcademicYear}</div>
                    </div>
                  )}
                  <table className="sl-table">
                    <colgroup>
                      <col style={{ width: '28pt' }} />
                      <col style={{ width: '190pt' }} />
                      <col style={{ width: '52pt' }} />
                      <col style={{ width: '80pt' }} />
                      <col style={{ width: '173pt' }} />
                    </colgroup>
                    <thead>
                      <tr><th>No</th><th>Nama</th><th>NIS</th><th>NISN</th><th>Tempat, Tanggal Lahir</th></tr>
                    </thead>
                    <tbody>
                      {pageRows.map((r) => (
                        <tr key={r.id} style={{ height: `${rowH.toFixed(2)}pt` }}>
                          <td className="c">{r.no}</td>
                          <td style={r.small ? { fontSize: '8pt' } : undefined}>{r.name}</td>
                          <td className="c">{r.nis}</td>
                          <td className="c">{r.nisn}</td>
                          <td>{r.ttl}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {isLast && <div className="sl-foot">Jumlah peserta didik: <b>{rows.length}</b> orang</div>}
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
