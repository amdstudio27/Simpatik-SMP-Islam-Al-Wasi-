// Kop surat dan tanda air untuk Daftar Hadir (landscape), mengikuti acuan Rekap Nilai.
export const KOP = {
  yayasan: "YAYASAN AL-WASI'",
  sekolah: "SMP ISLAM AL-WASI'",
  alamat: 'Alamat : Jl. Kuri Lompo, Desa Nisombalia, Kec. Marusu, Kabupaten Maros',
  kontak: '0852 4154 5110   email : pusat-data@smpialwasi-maros.sch.id   web : portal.smpialwasi-maros.sch.id',
};

export function judulDaftarHadir(level: string, subject: string) {
  const angka = ({ VII: '7', VIII: '8', IX: '9' } as Record<string, string>)[level] || level;
  return `Daftar Hadir Kelas ${angka}${subject ? ` - ${subject}` : ''}`;
}

// Margin atas kop sekitar 3 cm (85 pt). Posisi tabel diatur di pdfSheets.
export async function pasangKop(bytes: Uint8Array, judul: string, logo: Uint8Array | null): Promise<Uint8Array> {
  const lib = await import('pdf-lib');
  const doc = await lib.PDFDocument.load(bytes);
  doc.setTitle(judul);
  const regular = await doc.embedFont(lib.StandardFonts.Helvetica);
  const bold = await doc.embedFont(lib.StandardFonts.HelveticaBold);
  const image = logo ? await doc.embedPng(logo) : null;
  const black = lib.rgb(0, 0, 0);

  doc.getPages().forEach((page, index) => {
    const W = page.getWidth();
    const H = page.getHeight();
    const center = (text: string, y: number, size: number, font = regular, color = black) =>
      page.drawText(text, { x: (W - font.widthOfTextAtSize(text, size)) / 2, y: H - y, size, font, color });
    const gambar = (x: number, y: number, box: number, opacity = 1) => {
      if (!image) return;
      const scale = box / Math.max(image.width, image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      // Gambar dipusatkan di dalam kotak, juga bila logo tidak persegi.
      page.drawImage(image, { x: x + (box - w) / 2, y: y + (box - h) / 2, width: w, height: h, opacity });
    };
    if (index === 0) {
      gambar(124, H - 148, 72);
      center(KOP.yayasan, 98, 16, bold);
      center(KOP.sekolah, 117, 18, bold, lib.rgb(0.09, 0.52, 0.25));
      center(KOP.alamat, 131, 8.5);
      center(KOP.kontak, 143, 8.5);
      page.drawLine({ start: { x: 122, y: H - 151 }, end: { x: 958, y: H - 151 }, thickness: 2.2 });
      page.drawLine({ start: { x: 122, y: H - 155 }, end: { x: 958, y: H - 155 }, thickness: 0.7 });
      // Judul panjang dikecilkan agar tetap muat.
      const teks = judul.toUpperCase().replace(/[^\x20-\x7E]/g, '');
      center(teks, 177, Math.min(15, (700 / bold.widthOfTextAtSize(teks, 15)) * 15), bold);
    }
    // Tanda air besar dan transparan, tepat di tengah kertas.
    gambar((W - 440) / 2, (H - 440) / 2, 440, 0.08);
  });
  return doc.save();
}
