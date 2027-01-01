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
      page.drawImage(image, { x, y, width: image.width * scale, height: image.height * scale, opacity });
    };
    if (index === 0) {
      // Tutup kop dan judul lama, lalu gambar yang baru.
      page.drawRectangle({ x: 0, y: H - 113, width: W, height: 113, color: lib.rgb(1, 1, 1) });
      gambar(132, H - 78, 60);
      center(KOP.yayasan, 30, 16, bold);
      center(KOP.sekolah, 49, 18, bold, lib.rgb(0.09, 0.52, 0.25));
      center(KOP.alamat, 63, 8.5);
      center(KOP.kontak, 75, 8.5);
      page.drawLine({ start: { x: 122, y: H - 83 }, end: { x: 958, y: H - 83 }, thickness: 2.2 });
      page.drawLine({ start: { x: 122, y: H - 87 }, end: { x: 958, y: H - 87 }, thickness: 0.7 });
      // Judul panjang dikecilkan agar tetap muat.
      const teks = judul.toUpperCase().replace(/[^\x20-\x7E]/g, '');
      center(teks, 108, Math.min(15, (700 / bold.widthOfTextAtSize(teks, 15)) * 15), bold);
    }
    // Tanda air transparan di tengah kertas.
    gambar((W - 300) / 2, (H - 300) / 2, 300, 0.09);
  });
  return doc.save();
}
