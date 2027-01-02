// Cetak A4 di atas kertas berkop (public/Kop sekolah 2.svg). Tulisan berada di dalam batas kop.
const BARIS_HALAMAN_PERTAMA = 27;
const BARIS_HALAMAN_LANJUT = 31;

interface CetakKop {
  title: string;
  /** HTML judul di halaman pertama (sudah di-escape). */
  heading: string;
  head: string[];
  /** Lebar tiap kolom, mis. '45%'. */
  widths: string[];
  /** Nomor kolom nama (mulai 1), rata kiri. */
  leftColumn: number;
  /** Baris tabel berupa <tr>...</tr> (sudah di-escape). */
  rows: string[];
  /** Teks kaki di halaman terakhir (kosongkan bila tidak dipakai). */
  footer: string;
  /** Opsional: jarak atas area isi dari tepi atas kertas (mm). Default 48. */
  bodyTopMm?: number;
  /** Opsional: jarak bawah area isi dari tepi bawah kertas (mm). Default 18. */
  bodyBottomMm?: number;
  /** Opsional: jumlah baris di halaman pertama dan halaman lanjut. */
  barisPertama?: number;
  barisLanjut?: number;
  /** Opsional: teks catatan kaki per halaman, tampil "Halaman N - teks". */
  halamanFooter?: string;
  /** Opsional: HTML penutup (rekap dan tanda tangan) yang hanya tampil di halaman terakhir. */
  penutup?: string;
}

export function cetakDenganKop(page: Window, {
  title, heading, head, widths, leftColumn, rows, footer,
  bodyTopMm = 48, bodyBottomMm = 18,
  barisPertama = BARIS_HALAMAN_PERTAMA, barisLanjut = BARIS_HALAMAN_LANJUT,
  halamanFooter, penutup,
}: CetakKop): void {
  const kop = new URL(`${import.meta.env.BASE_URL}Kop%20sekolah%202.svg`, window.location.href).href;
  const chunks = [rows.slice(0, barisPertama)];
  for (let start = barisPertama; start < rows.length; start += barisLanjut) {
    chunks.push(rows.slice(start, start + barisLanjut));
  }
  const columns = `<colgroup>${widths.map((width) => `<col style="width:${width}">`).join('')}</colgroup>`;
  const thead = `<thead><tr>${head.map((label) => `<th>${label}</th>`).join('')}</tr></thead>`;
  const sheets = chunks.map((chunk, index) => {
    const terakhir = index === chunks.length - 1;
    return `<section class="lembar"><img src="${kop}" alt=""><div class="isi">${index === 0 ? heading : ''}<table>${columns}${thead}<tbody>${chunk.join('')}</tbody></table>${terakhir && penutup ? penutup : ''}${terakhir && footer ? `<p class="kaki">${footer}</p>` : ''}</div>${halamanFooter ? `<p class="halaman">Halaman ${index + 1} - ${halamanFooter}</p>` : ''}</section>`;
  }).join('');

  page.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=820"><title>${title}</title><style>
    @page{size:A4 portrait;margin:0}
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    html,body{margin:0;padding:0;color:#111;font:9pt Arial,Helvetica,sans-serif}
    .lembar{position:relative;width:210mm;height:296.8mm;overflow:hidden;break-after:page;page-break-after:always;background:#fff}
    .lembar:last-child{break-after:auto;page-break-after:auto}
    .lembar>img{position:absolute;top:0;left:0;width:210mm;height:297mm}
    .isi{position:absolute;top:${bodyTopMm}mm;left:13mm;right:12mm;bottom:${bodyBottomMm}mm}
    .halaman{position:absolute;left:13mm;right:12mm;bottom:9mm;margin:0;text-align:center;font-size:8pt;color:#334155}
    h1{margin:0 0 2mm;text-align:center;font-size:13pt}
    .isi>p{margin:1.5mm 0;text-align:center}
    table{width:100%;margin-top:3mm;border-collapse:collapse;table-layout:fixed}
    th,td{border:.25mm solid #222;padding:1.2mm 1.5mm;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    th{background:#f0f6f1}
    td:nth-child(${leftColumn}){text-align:left}
    .isi>p.kaki{margin-top:4mm;text-align:right}
    @media screen{body{background:#e5e7eb}.lembar{margin:0 auto 12px}}
  </style></head><body>${sheets}</body></html>`);
  page.document.close();
  page.focus();
  // Tunggu kop selesai dimuat sebelum membuka dialog cetak.
  void Promise.all(Array.from(page.document.images).map((image) => image.decode().catch(() => undefined)))
    .then(() => window.setTimeout(() => page.print(), 300));
}
