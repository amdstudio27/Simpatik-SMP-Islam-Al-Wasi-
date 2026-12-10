import React, { useState } from 'react';
import { BookOpen, Bot, ChevronDown, CircleHelp } from 'lucide-react';

const questions = [
  {
    id: 'presensi',
    question: 'Bagaimana cara mengisi presensi siswa?',
    answer: [
      '1. Buka menu Presensi, lalu pilih tab Input Presensi.',
      '2. Pilih kelas, tanggal, dan mata pelajaran.',
      '3. Daftar siswa akan tampil dengan status awal Hadir. Ubah status siswa yang tidak hadir sesuai kondisi, seperti Sakit, Izin, atau Alpa.',
      '4. Periksa kembali isian, kemudian klik tombol Simpan Presensi.',
      '5. Untuk melihat data yang sudah dicatat, buka tab Rekap Kehadiran. Tersedia juga opsi ekspor dan cetak.'
    ].join('\n')
  },
  {
    id: 'jurnal',
    question: 'Bagaimana membuat jurnal mengajar?',
    answer: [
      '1. Buka menu Jurnal pada SIMPATIK.',
      '2. Pada bagian Jurnal Pembelajaran Guru, klik Tambah Jurnal.',
      '3. Isi tanggal, mata pelajaran, kelas, jam pelajaran, materi/topik, dan kegiatan pembelajaran. Catatan tambahan dapat diisi bila diperlukan.',
      '4. Pilih status pembelajaran, lalu simpan formulir.',
      '5. Jurnal yang tersimpan dapat dicari dan disaring berdasarkan kelas, mata pelajaran, atau kata kunci. Daftar jurnal juga dapat diekspor ke CSV.'
    ].join('\n')
  },
  {
    id: 'guru-wali',
    question: 'Bagaimana menetapkan Guru Wali untuk siswa?',
    answer: [
      'Penetapan Guru Wali dilakukan melalui bagian Master Data, pada subbagian Wali.',
      'Pilih nama guru untuk mengelola daftar siswa yang menjadi tanggung jawabnya, kemudian pilih siswa yang akan ditetapkan.',
      'Ketentuan SIMPATIK: satu siswa hanya boleh memiliki satu Guru Wali. Setelah penetapan, guru dapat membuka menu Guru Wali untuk melihat siswa yang ditugaskan dan mengisi ceklis pendampingan.',
      'Jika pilihan penetapan atau tombol yang diperlukan tidak terlihat pada akun Anda, periksa hak akses akun atau hubungi admin SIMPATIK.'
    ].join('\n')
  },
  {
    id: 'master-data',
    question: 'Bagaimana mengelola data siswa di Master Data?',
    answer: [
      '1. Buka menu Master Data pada sidebar SIMPATIK.',
      '2. Pilih bagian Siswa untuk melihat daftar siswa.',
      '3. Gunakan kolom pencarian untuk menemukan siswa. Pilih nama siswa untuk membuka informasi detail yang tersedia.',
      '4. Bagian Master Data juga menyediakan pengelolaan Guru, Kelas, dan Mata Pelajaran sesuai hak akses akun.',
      'Perubahan data utama siswa tersimpan melalui layanan data SIMPATIK yang terhubung ke Supabase. Pastikan data sudah benar sebelum menyimpan perubahan.'
    ].join('\n')
  }
];

export const QAPage: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = questions.find(item => item.id === selectedId);

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <header className="flex items-center gap-3 rounded-2xl border border-[#D5EADB] bg-gradient-to-r from-[#F0FAF4] to-white px-4 py-4 shadow-sm sm:px-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#087F49] text-white"><Bot size={23}/></span>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-slate-900">Admin SIMPATIK</h2>
          <p className="text-xs text-slate-500">Pusat bantuan penggunaan SIMPATIK Utama</p>
        </div>
      </header>

      <div className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><CircleHelp size={19}/></span>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Pilih pertanyaan</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">Klik salah satu pertanyaan di bawah. Jawaban panduan akan langsung ditampilkan tanpa layanan AI atau koneksi API eksternal.</p>
          </div>
        </div>

        <div className="space-y-2">
          {questions.map(item => {
            const isOpen = selectedId === item.id;
            return (
              <div key={item.id} className={`overflow-hidden rounded-xl border transition-colors ${isOpen ? 'border-[#8AC9A5] bg-[#F7FCF8]' : 'border-[#D5EADB] bg-white'}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setSelectedId(isOpen ? null : item.id)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                >
                  <BookOpen size={17} className="shrink-0 text-[#087F49]"/>
                  <span className="flex-1 text-sm font-semibold leading-5 text-slate-800">{item.question}</span>
                  <ChevronDown size={17} className={`shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}/>
                </button>
                {isOpen && (
                  <div className="border-t border-[#E5F1E9] px-4 py-4">
                    <p className="whitespace-pre-line text-sm leading-7 text-slate-700">{item.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
