import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { SCHOOL_CLASSES, getClassDisplayName, getClassLevel } from '../../lib/classes';
import {
  KOP_ALAMAT, KOP_WILAYAH, LIST_FOOT, LIST_HEAD, LIST_TH,
  buildStudentListPdf, downloadPdf, loadLogoPng, paginateList,
} from '../../lib/pdfSheets';

/**
 * Daftar Peserta Didik (A4 portrait).
 * Pratinjau di layar memakai HTML; hasil akhirnya adalah berkas PDF yang dibuat langsung di aplikasi
 * (lib/pdfSheets), sehingga ukuran kertas dan logo selalu benar di HP maupun komputer.
 */

// Wajib memakai BASE_URL: di GitHub Pages aplikasi berjalan di sub-alamat, bukan di akar domain.
const LOGO_SRC = `${import.meta.env.BASE_URL}logo-alwasi.png`;
const DEFAULT_SCHOOL_NAME = 'SMP ISLAM AL-WASI’';
const LEVEL_ORDER = ['VII', 'VIII', 'IX'];

type ListRow = { id: string; no: number; name: string; small: boolean; nis: string; nisn: string; ttl: string };

const PREVIEW_CSS = `
.sl-page {
  position: relative; width: 595pt; height: 840pt; box-sizing: border-box; padding: 36pt;
  background: #fff; color: #000; overflow: hidden; margin: 0 auto 16px;
  border: 1px solid #cbd5e1; box-shadow: 0 1px 4px rgba(0,0,0,.08);
  font-family: "Times New Roman", Times, serif;
}
.sl-head { position: relative; height: ${LIST_HEAD}pt; }
.sl-logo { position: absolute; left: 0; top: 4pt; width: 46pt; height: 50pt; object-fit: contain; }
.sl-kop { padding-top: 4pt; text-align: center; line-height: 1.15; }
.sl-kop .k1 { font-size: 13pt; font-weight: bold; }
.sl-kop .k2 { font-size: 11pt; font-weight: bold; }
.sl-kop .k3 { font-size: 7.5pt; margin-top: 1pt; }
.sl-rule { position: absolute; left: 0; right: 0; top: 60pt; height: 3pt; border-top: 2pt solid #000; border-bottom: 0.6pt solid #000; }
.sl-title { position: absolute; left: 0; right: 0; top: 76pt; text-align: center; font-size: 13pt; font-weight: bold; letter-spacing: .3pt; }
.sl-sub { position: absolute; left: 0; right: 0; top: 96pt; text-align: center; font-size: 10pt; font-weight: bold; }
.sl-table { table-layout: fixed; width: 523pt; border-collapse: collapse; }
.sl-table th, .sl-table td { border: 0.6pt solid #000; padding: 0 4pt; line-height: 1; overflow: hidden; white-space: nowrap; }
.sl-table th { height: ${LIST_TH}pt; font-size: 9.5pt; font-weight: bold; text-align: center; background: #ececec; }
.sl-table td { font-size: 9.5pt; text-align: left; }
.sl-table td.c { text-align: center; }
.sl-foot { height: ${LIST_FOOT}pt; padding-top: 8pt; box-sizing: border-box; font-size: 9.5pt; }
@media screen and (max-width: 900px) { .sl-pages { zoom: 0.6; } }
@media screen and (max-width: 520px) { .sl-pages { zoom: 0.42; } }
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

export const StudentListPrint: React.FC = () => {
  const { students, settings } = useData();
  const [scope, setScope] = useState<'kelas' | 'semua'>('kelas');
  const [selectedClass, setSelectedClass] = useState<string>(SCHOOL_CLASSES[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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

  const { pages, rowH } = paginateList(rows);
  const classLabel = getClassDisplayName(selectedClass) || selectedClass;
  const scopeLabel = scope === 'kelas' ? `KELAS ${classLabel}` : 'SEMUA KELAS';
  const schoolName = String(settings.schoolName || DEFAULT_SCHOOL_NAME).toLocaleUpperCase('id-ID');
  const academicYear = String(settings.activeAcademicYear || '');

  const handleDownload = async () => {
    setBusy(true);
    setError('');
    try {
      const logo = await loadLogoPng(LOGO_SRC);
      const bytes = await buildStudentListPdf({
        rows: rows.map(({ no, name, nis, nisn, ttl }) => ({ no, name, nis, nisn, ttl })),
        schoolName,
        scopeLabel,
        academicYear,
        logo,
      });
      downloadPdf(bytes, scope === 'kelas' ? `Daftar_Peserta_Didik_Kelas_${level || 'X'}.pdf` : 'Daftar_Peserta_Didik_Semua_Kelas.pdf');
    } catch (err) {
      console.error('Gagal membuat PDF daftar peserta didik:', err);
      setError('PDF gagal dibuat. Muat ulang halaman lalu coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <style>{PREVIEW_CSS}</style>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end sm:justify-between">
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
          onClick={handleDownload}
          disabled={!rows.length || busy}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#076B3A] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#065A31] disabled:opacity-50"
        >
          <Download size={15} /> {busy ? 'Membuat PDF…' : 'Unduh PDF'}
        </button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

      <div className="overflow-x-auto">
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
                    <div className="sl-sub">{scopeLabel} · TAHUN AJARAN {academicYear}</div>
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
  );
};
