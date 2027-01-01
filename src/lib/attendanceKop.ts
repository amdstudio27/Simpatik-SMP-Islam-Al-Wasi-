// Daftar Hadir (landscape) memakai desain public/Kop sekolah 1.svg sebagai latar.
// KOP tetap diekspor karena dipakai pratinjau dan Rekap Presensi.
export const KOP = {
  yayasan: "YAYASAN AL-WASI'",
  sekolah: "SMP ISLAM AL-WASI'",
  alamat: 'Alamat : Jl. Kuri Lompo, Desa Nisombalia, Kec. Marusu, Kabupaten Maros',
  kontak: '0852 4154 5110   email : pusat-data@smpialwasi-maros.sch.id   web : portal.smpialwasi-maros.sch.id',
};

const KOP_SVG = `${import.meta.env.BASE_URL}Kop%20sekolah%201.svg`;

export function judulDaftarHadir(level: string, subject: string) {
  const angka = ({ VII: '7', VIII: '8', IX: '9' } as Record<string, string>)[level] || level;
  return `Daftar Hadir Kelas ${angka}${subject ? ` - ${subject}` : ''}`;
}

// SVG diubah menjadi gambar di browser, karena PDF tidak dapat memuat SVG secara langsung.
async function muatKop(): Promise<{ bytes: Uint8Array; ratio: number }> {
  const response = await fetch(KOP_SVG);
  if (!response.ok) throw new Error('File Kop sekolah 1.svg tidak dapat dimuat.');
  const url = URL.createObjectURL(new Blob([await response.text()], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ratio = img.naturalHeight / img.naturalWidth;
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = Math.round(3000 * ratio);
    const context = canvas.getContext('2d');
    if (!context || !canvas.height) throw new Error('Ukuran kop tidak terbaca.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) throw new Error('Kop gagal diproses.');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ratio };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function pasangKop(bytes: Uint8Array, judul: string, _logo: Uint8Array | null): Promise<Uint8Array> {
  const lib = await import('pdf-lib');
  const source = await lib.PDFDocument.load(bytes);
  const doc = await lib.PDFDocument.create();
  doc.setTitle(judul);
  const bold = await doc.embedFont(lib.StandardFonts.HelveticaBold);
  const kop = await muatKop();
  const image = await doc.embedJpg(kop.bytes);
  const isi = await doc.embedPdf(bytes, source.getPageIndices());

  isi.forEach((halaman, index) => {
    const W = halaman.width;
    const H = halaman.height;
    const page = doc.addPage([W, H]);
    if (index === 0) {
      // Latar digambar dulu, lalu isi daftar hadir ditulis di atasnya.
      if (kop.ratio >= 0.45) {
        // Desain satu halaman penuh.
        const w = Math.min(W, H / kop.ratio);
        page.drawImage(image, { x: (W - w) / 2, y: H - w * kop.ratio, width: w, height: w * kop.ratio });
      } else {
        // Desain berupa pita kop saja.
        const w = Math.min(836, 80 / kop.ratio);
        page.drawImage(image, { x: (W - w) / 2, y: H - 76 - w * kop.ratio, width: w, height: w * kop.ratio });
      }
    }
    page.drawPage(halaman);
    if (index === 0) {
      const teks = judul.toUpperCase().replace(/[^\x20-\x7E]/g, '');
      const size = Math.min(15, (700 / bold.widthOfTextAtSize(teks, 15)) * 15);
      page.drawText(teks, { x: (W - bold.widthOfTextAtSize(teks, size)) / 2, y: H - 177, size, font: bold });
    }
  });
  return doc.save();
}
