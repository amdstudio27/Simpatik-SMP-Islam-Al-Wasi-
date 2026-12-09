import type { PDFFont, PDFPage } from 'pdf-lib';

/**
 * Pembuat PDF untuk cetak Daftar Peserta Didik (A4 portrait) dan Absen Harian (Legal landscape).
 * PDF dibuat langsung di aplikasi (bukan lewat dialog cetak browser), sehingga ukuran kertas dan
 * orientasi selalu benar di HP maupun komputer, dan logo PNG transparan tidak berlatar hitam.
 * pdf-lib dimuat saat dibutuhkan saja agar tidak memperberat tampilan awal aplikasi.
 */

type PdfLib = typeof import('pdf-lib');

export const KOP_WILAYAH = 'KABUPATEN MAROS SULAWESI SELATAN';
export const KOP_ALAMAT = 'Alamat : Kuri Lompo Desa Nisombalia Kec. Marusu Kab. Maros Sulawesi Selatan';

// ---------- Pemecahan halaman Daftar Peserta Didik (satuan pt) ----------
export const LIST_USABLE = 758;
export const LIST_HEAD = 128;
export const LIST_TH = 22;
export const LIST_FOOT = 24;
const LIST_ROW_MIN = 14.5;
const LIST_ROW_MAX = 19;
const LIST_ROW_MULTI = 16;

/** Jika semua baris muat satu halaman, tinggi baris disesuaikan. Jika tidak, baris tetap dan dipecah per halaman. */
export function paginateList<T>(rows: T[]): { pages: T[][]; rowH: number } {
  const single = (LIST_USABLE - LIST_HEAD - LIST_TH - LIST_FOOT) / Math.max(rows.length, 1);
  if (single >= LIST_ROW_MIN) return { pages: [rows], rowH: Math.min(LIST_ROW_MAX, single) };
  const first = Math.floor((LIST_USABLE - LIST_HEAD - LIST_TH) / LIST_ROW_MULTI);
  const next = Math.floor((LIST_USABLE - LIST_TH - LIST_FOOT) / LIST_ROW_MULTI);
  const pages: T[][] = [rows.slice(0, first)];
  for (let i = first; i < rows.length; i += next) pages.push(rows.slice(i, i + next));
  return { pages, rowH: LIST_ROW_MULTI };
}

// Font bawaan PDF hanya mendukung huruf Latin; karakter lain diganti agar tidak error.
const safe = (value: unknown): string =>
  String(value ?? '')
    .replace(/\u00B7/g, ' - ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2018\u2019\u201C\u201D\u2022\u2026]/g, '?');

type Fonts = { regular: PDFFont; bold: PDFFont };

// Pena sederhana: semua koordinat dihitung dari pojok kiri atas halaman (satuan pt).
function makePen(lib: PdfLib, page: PDFPage, fonts: Fonts) {
  const H = page.getHeight();
  const black = lib.rgb(0, 0, 0);
  const pen = {
    width: (str: string, size: number, bold = false) => (bold ? fonts.bold : fonts.regular).widthOfTextAtSize(safe(str), size),
    /** yBase = posisi garis dasar huruf dari tepi atas halaman. */
    text(str: string, x: number, yBase: number, size: number, opts: { bold?: boolean; align?: 'left' | 'center' | 'right' } = {}): void {
      const s = safe(str);
      if (!s) return;
      const font = opts.bold ? fonts.bold : fonts.regular;
      const w = font.widthOfTextAtSize(s, size);
      const px = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x;
      page.drawText(s, { x: px, y: H - yBase, size, font, color: black });
    },
    /** Teks dikecilkan sampai muat di lebar maxW (minimal minSize). */
    fitText(str: string, x: number, yBase: number, size: number, maxW: number, opts: { bold?: boolean; align?: 'left' | 'center' | 'right' } = {}, minSize = 6): void {
      let s = size;
      const value = safe(str);
      while (s > minSize && pen.width(value, s, opts.bold) > maxW) s = Math.max(minSize, s - 0.25);
      let fitted = value;
      if (pen.width(fitted, s, opts.bold) > maxW) {
        const suffix = '…';
        while (fitted.length > 0 && pen.width(fitted + suffix, s, opts.bold) > maxW) fitted = fitted.slice(0, -1);
        fitted = fitted ? fitted + suffix : '';
      }
      pen.text(fitted, x, yBase, s, opts);
    },
    line(x1: number, y1: number, x2: number, y2: number, thickness = 0.5): void {
      page.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, thickness, color: black });
    },
    rect(x: number, yTop: number, w: number, h: number, opts: { fill?: [number, number, number]; border?: number } = {}): void {
      page.drawRectangle({
        x, y: H - yTop - h, width: w, height: h,
        color: opts.fill ? lib.rgb(opts.fill[0], opts.fill[1], opts.fill[2]) : undefined,
        borderColor: black, borderWidth: opts.border ?? 0.5,
      });
    },
  };
  return pen;
}

async function embedLogo(doc: import('pdf-lib').PDFDocument, logo: Uint8Array | null | undefined) {
  if (!logo || !logo.length) return null;
  try {
    return await doc.embedPng(logo);
  } catch (error) {
    console.warn('Logo tidak dapat disisipkan ke PDF:', error);
    return null;
  }
}

/** Gambar logo di dalam kotak (x, yTop, w, h) dengan perbandingan sisi tetap, rata tengah. */
function drawLogo(page: PDFPage, image: Awaited<ReturnType<typeof embedLogo>>, x: number, yTop: number, w: number, h: number): void {
  if (!image) return;
  const scale = Math.min(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  page.drawImage(image, { x: x + (w - dw) / 2, y: page.getHeight() - yTop - h + (h - dh) / 2, width: dw, height: dh });
}

// =====================================================================
// Daftar Peserta Didik: A4 portrait
// =====================================================================
export type StudentListPdfRow = { no: number; name: string; nis: string; nisn: string; ttl: string };
export type StudentListPdfInput = {
  rows: StudentListPdfRow[];
  schoolName: string;
  scopeLabel: string; // mis. "KELAS VII (Tujuh)" atau "SEMUA KELAS"
  academicYear: string;
  logo?: Uint8Array | null;
};

export async function buildStudentListPdf(input: StudentListPdfInput): Promise<Uint8Array> {
  const lib = await import('pdf-lib');
  const doc = await lib.PDFDocument.create();
  doc.setTitle('Daftar Peserta Didik');
  doc.setCreator('SIMPATIK SMP Islam Al-Wasi’');
  const fonts: Fonts = { regular: await doc.embedFont(lib.StandardFonts.TimesRoman), bold: await doc.embedFont(lib.StandardFonts.TimesRomanBold) };
  const logo = await embedLogo(doc, input.logo);

  const PW = 595.28;
  const PH = 841.89;
  const M = 36;
  const widths = [28, 190, 52, 80, 173];
  const heads = ['No', 'Nama', 'NIS', 'NISN', 'Tempat, Tanggal Lahir'];
  const xs = widths.reduce<number[]>((acc, w) => { acc.push(acc[acc.length - 1] + w); return acc; }, [M]);
  const { pages, rowH } = paginateList(input.rows);

  pages.forEach((pageRows, pageIndex) => {
    const page = doc.addPage([PW, PH]);
    const pen = makePen(lib, page, fonts);
    let y = M;

    if (pageIndex === 0) {
      drawLogo(page, logo, M, M + 4, 46, 50);
      pen.text(input.schoolName, PW / 2, M + 17, 13, { bold: true, align: 'center' });
      pen.text(KOP_WILAYAH, PW / 2, M + 31, 11, { bold: true, align: 'center' });
      pen.text(KOP_ALAMAT, PW / 2, M + 42, 7.5, { align: 'center' });
      pen.line(M, M + 61, PW - M, M + 61, 2);
      pen.line(M, M + 64.5, PW - M, M + 64.5, 0.6);
      pen.text('DAFTAR PESERTA DIDIK', PW / 2, M + 87, 13, { bold: true, align: 'center' });
      pen.text(`${input.scopeLabel} · TAHUN AJARAN ${input.academicYear}`, PW / 2, M + 107, 10, { bold: true, align: 'center' });
      y = M + LIST_HEAD;
    }

    // Judul kolom
    heads.forEach((label, i) => {
      pen.rect(xs[i], y, widths[i], LIST_TH, { fill: [0.925, 0.925, 0.925] });
      pen.text(label, xs[i] + widths[i] / 2, y + LIST_TH / 2 + 3.3, 9.5, { bold: true, align: 'center' });
    });
    y += LIST_TH;

    // Baris data
    pageRows.forEach((row) => {
      const base = y + rowH / 2 + 3.3;
      const cells = [String(row.no), row.name, row.nis, row.nisn, row.ttl];
      cells.forEach((value, i) => {
        pen.rect(xs[i], y, widths[i], rowH);
        const maxW = widths[i] - 8;
        if (i === 1 || i === 4) pen.fitText(value, xs[i] + 4, base, 9.5, maxW);
        else pen.fitText(value, xs[i] + widths[i] / 2, base, 9.5, maxW, { align: 'center' });
      });
      y += rowH;
    });

    if (pageIndex === pages.length - 1) {
      pen.text(`Jumlah peserta didik: ${input.rows.length} orang`, M, y + 16, 9.5);
    }
  });

  return doc.save();
}

// =====================================================================
// Absen Harian Siswa: Legal landscape (14 x 8.5 inci)
// =====================================================================
export type AttendancePdfRow = { no: number; name: string; gender: string };
export type AttendancePdfInput = {
  rows: AttendancePdfRow[];
  level: string;
  subject: string;
  semester: string;
  academicYear: string;
  schoolName: string;
  homeroomName: string;
  principalName: string;
  subjectTeacherName: string;
  year: number;
  logo?: Uint8Array | null;
};

const MEETINGS = 28;
export const ATTENDANCE_FIRST_PAGE_ROWS = 18;
export const ATTENDANCE_NEXT_PAGE_ROWS = 24;

export async function buildAttendancePdf(input: AttendancePdfInput): Promise<Uint8Array> {
  const lib = await import('pdf-lib');
  const doc = await lib.PDFDocument.create();
  doc.setTitle(`Absen Harian Siswa Kelas ${input.level}`);
  doc.setCreator('SIMPATIK SMP Islam Al-Wasi’');
  const fonts: Fonts = { regular: await doc.embedFont(lib.StandardFonts.TimesRoman), bold: await doc.embedFont(lib.StandardFonts.TimesRomanBold) };
  const logo = await embedLogo(doc, input.logo);

  const PW = 1008; // 14 inci
  const PH = 612; // 8,5 inci
  const X0 = 122;
  const widths = [24.5, 170.6, 19.4, ...Array<number>(MEETINGS).fill(17.77), ...Array<number>(4).fill(17.8), 53.3];
  const xs = widths.reduce<number[]>((acc, w) => { acc.push(acc[acc.length - 1] + w); return acc; }, [X0]);
  const tableRight = xs[xs.length - 1];
  const firstMeeting = 3;
  const firstStatus = firstMeeting + MEETINGS; // kolom H
  const ketCol = firstStatus + 4;
  const ROW_H = 17;
  const HEAD_Y = 178.6;
  const HEAD_H = [11.5, 16.5, 18.7];
  const HEAD_TOTAL = HEAD_H[0] + HEAD_H[1] + HEAD_H[2];

  const pages: AttendancePdfRow[][] = [input.rows.slice(0, ATTENDANCE_FIRST_PAGE_ROWS)];
  for (let i = ATTENDANCE_FIRST_PAGE_ROWS; i < input.rows.length; i += ATTENDANCE_NEXT_PAGE_ROWS) {
    pages.push(input.rows.slice(i, i + ATTENDANCE_NEXT_PAGE_ROWS));
  }

  pages.forEach((pageRows, pageIndex) => {
    const page = doc.addPage([PW, PH]);
    const pen = makePen(lib, page, fonts);
    const isFirst = pageIndex === 0;
    const isLast = pageIndex === pages.length - 1;
    let y: number;

    let headerTop: number;
    if (isFirst) {
      drawLogo(page, logo, 182.25, 43.5, 32.25, 35.25);
      pen.text(input.schoolName, PW / 2, 53, 12, { bold: true, align: 'center' });
      pen.text(KOP_WILAYAH, PW / 2, 69.5, 13, { bold: true, align: 'center' });
      pen.text(KOP_ALAMAT, PW / 2, 79, 7, { align: 'center' });
      pen.text('ABSEN HARIAN SISWA', PW / 2, 105.5, 16, { bold: true, align: 'center' });
      pen.text(`Mata Pelajaran${input.subject ? ` : ${input.subject}` : ''}`, 125, 148.5, 8, { bold: true });
      pen.text(`Semester ${input.semester}`, 125, 160, 8, { bold: true });
      pen.text(`Kelas ${input.level}`, 125, 171.5, 8, { bold: true });
      pen.text('Tahun Ajaran', 783, 171.5, 8, { bold: true });
      pen.text(`: ${input.academicYear}`, 891, 171.5, 8, { bold: true });
      headerTop = HEAD_Y;
    } else {
      pen.text('ABSEN HARIAN SISWA — LANJUTAN', PW / 2, 32, 10, { bold: true, align: 'center' });
      headerTop = 53;
    }

    // Kepala tabel diulang pada setiap halaman agar halaman lanjutan tetap mudah dibaca.
    const cell = (c0: number, c1: number, yTop: number, h: number, label: string, size = 7) => {
      pen.rect(xs[c0], yTop, xs[c1 + 1] - xs[c0], h);
      if (label) pen.text(label, (xs[c0] + xs[c1 + 1]) / 2, yTop + h / 2 + size * 0.33, size, { bold: true, align: 'center' });
    };
    const y2 = headerTop + HEAD_H[0];
    const y3 = y2 + HEAD_H[1];
    cell(0, 0, headerTop, HEAD_TOTAL, 'NO');
    cell(1, 1, headerTop, HEAD_TOTAL, 'NAMA SISWA');
    cell(2, 2, headerTop, HEAD_TOTAL, 'L/P');
    cell(firstMeeting, ketCol, headerTop, HEAD_H[0], 'PERTEMUAN / TANGGAL');
    for (let m = 0; m < MEETINGS; m += 1) cell(firstMeeting + m, firstMeeting + m, y2, HEAD_H[1], String(m + 1));
    ['H', 'A', 'I', 'S'].forEach((label, i) => cell(firstStatus + i, firstStatus + i, y2, HEAD_H[1], label));
    cell(ketCol, ketCol, y2, HEAD_H[1] + HEAD_H[2], 'KET');
    for (let c = firstMeeting; c < ketCol; c += 1) cell(c, c, y3, HEAD_H[2], '');
    y = headerTop + HEAD_TOTAL;

    // Baris siswa: garis tabel lalu isi
    const bodyTop = y;
    const bodyBottom = y + pageRows.length * ROW_H;
    for (let r = 0; r <= pageRows.length; r += 1) pen.line(X0, bodyTop + r * ROW_H, tableRight, bodyTop + r * ROW_H);
    xs.forEach((x) => pen.line(x, bodyTop, x, bodyBottom));
    pageRows.forEach((row, r) => {
      const yTop = bodyTop + r * ROW_H;
      pen.text(String(row.no), (xs[0] + xs[1]) / 2, yTop + ROW_H / 2 + 2, 6, { align: 'center' });
      pen.fitText(row.name, xs[1] + 2, yTop + ROW_H / 2 + 2.6, 7.5, widths[1] - 4);
      pen.text(row.gender, (xs[2] + xs[3]) / 2, yTop + ROW_H / 2 + 2.2, 6.5, { bold: true, align: 'center' });
    });
    y = bodyBottom;

    if (isLast) {
      const sigTop = y + 14;
      const third = sigTop + 54.4 + 8; // garis dasar nama
      const block = (centerX: number, line1: string, line2: string, name: string) => {
        pen.text(line1, centerX, sigTop + 8, 8, { bold: true, align: 'center' });
        pen.text(line2, centerX, sigTop + 17.2, 8, { bold: true, align: 'center' });
        pen.text(name, centerX, third, 8, { bold: true, align: 'center' });
        const w = Math.max(90, pen.width(name, 8, true) + 4);
        pen.line(centerX - w / 2, third + 2, centerX + w / 2, third + 2, 0.7);
      };
      block(X0 + 70, 'Mengetahui', 'Kepala Sekolah', input.principalName);
      block(X0 + 190 + 70, `Wali Kelas ${input.level}`, '', input.homeroomName);
      block(X0 + 596 + 75, `Maros, ........................ ${input.year}`, 'Guru Mata Pelajaran', input.subjectTeacherName);
    }
  });

  return doc.save();
}

// =====================================================================
// Utilitas browser
// =====================================================================

/** Ambil logo PNG, diperkecil agar PDF ringan; transparansi dipertahankan. Mengembalikan null jika gagal. */
export async function loadLogoPng(url: string, maxSize = 300): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const original = new Uint8Array(await response.arrayBuffer());
    try {
      const bitmap = await createImageBitmap(new Blob([original.slice().buffer as ArrayBuffer], { type: 'image/png' }));
      const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return original;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      return blob ? new Uint8Array(await blob.arrayBuffer()) : original;
    } catch {
      return original;
    }
  } catch (error) {
    console.warn('Logo tidak dapat dimuat:', error);
    return null;
  }
}

/** Unduh PDF ke perangkat. */
export function downloadPdf(bytes: Uint8Array, filename: string): void {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
