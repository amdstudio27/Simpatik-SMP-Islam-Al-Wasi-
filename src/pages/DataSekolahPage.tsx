import React from 'react';
import {
  BookOpen, GraduationCap, HeartHandshake, MapPin, Phone,
  School, Sparkles, Users, UserRound, Info, ChevronRight, ArrowLeft, UserCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { supabase } from '../lib/supabase';
import { WaliKelas } from '../components/common/WaliKelas';

type Section = 'profil' | 'guru' | 'siswa' | 'wali' | 'mapel' | 'program' | 'ekskul' | 'tentang';
type TeacherRecord = {
  nama_lengkap: string;
  nama_panggilan: string | null;
  jabatan: string | null;
  bidang: string | null;
  email: string | null;
  peran: string;
  kelas_diampu: string | null;
};
type StudentRecord = {
  id: number;
  nama: string;
  kelas: { nama: string; tingkat: number } | { nama: string; tingkat: number }[] | null;
};

const sections: { id: Section; label: string; icon: React.ElementType }[] = [
  { id: 'profil', label: 'Profil Sekolah', icon: School },
  { id: 'guru', label: 'Data Guru', icon: UserRound },
  { id: 'siswa', label: 'Data Siswa', icon: Users },
  { id: 'wali', label: 'Data Wali Kelas', icon: UserCheck },
  { id: 'mapel', label: 'Data Mapel', icon: BookOpen },
  { id: 'program', label: 'Program Sekolah', icon: Sparkles },
  { id: 'ekskul', label: 'Ekstrakurikuler', icon: GraduationCap },
  { id: 'tentang', label: 'Tentang SIMPATIK', icon: Info },
];

const missions = [
  'Melaksanakan pembelajaran agama dan pembelajaran umum yang memungkinkan peserta didik memiliki pengetahuan dasar-dasar agama yang baik.',
  'Melaksanakan nilai-nilai Al-Qur’an dalam kehidupan sehari-hari dengan pembiasaan zikir pagi.',
  'Melaksanakan membaca Al-Qur’an sampai tingkat tahsin melalui pelatihan kelas khusus tahsin.',
  'Melaksanakan nilai-nilai karakter melalui penerapan Sekolah Ramah Anak dengan pembiasaan 5S: senyum, salam, sapa, sopan, dan santun.',
  'Melaksanakan keterampilan abad 21 (critical thinking, creative, communication, collaboration) dalam pembelajaran tatap muka dan literasi digital.',
  'Melaksanakan kegiatan ekstrakurikuler Pramuka dan sepak takraw sesuai minat dan bakat untuk menumbuhkan daya saing peserta didik.',
  'Melaksanakan peningkatan kompetensi guru secara berkelanjutan melalui komunitas belajar sekolah.',
  'Menjalin komunikasi dan kemitraan dengan seluruh pemangku kepentingan sekolah untuk mewujudkan sekolah yang bermutu.',
  'Mengembangkan wawasan lingkungan dan pola hidup bersih serta sehat melalui 7 Kebiasaan Anak Indonesia Hebat dan lomba kelas bersih.',
  'Membudayakan karakter peduli lingkungan melalui program LISA (lihat sampah ambil) dan pemeliharaan tanaman.',
];

const programs = [
  ['Agama lebih mendalam', 'Fondasi ilmu dan akidah.'],
  ['Tahsin Al-Qur’an', 'Membaca dengan benar.'],
  ['Tahfiz Al-Qur’an', 'Menghafal bertahap.'],
  ['Penguatan bacaan salat', 'Fasih dan paham.'],
  ['Pembiasaan ibadah', 'Jadi kebiasaan harian.'],
  ['Lingkungan ramah anak', 'Aman dan nyaman.'],
  ['Pendampingan guru wali', 'Didampingi secara dekat.'],
  ['Pembelajaran digital', 'SIMPATIK for Students.'],
  ['Pendidikan karakter', 'Senyum, salam, sapa, sopan, santun.'],
  ['Pengembangan prestasi', 'Sesuai minat dan bakat.'],
];

const card = 'rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm';
const label = 'text-[11px] font-bold uppercase tracking-wide text-slate-400';
const value = 'mt-1 text-sm font-semibold leading-6 text-slate-800';

export const DataSekolahPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { settings } = useData();
  const [section, setSection] = React.useState<Section | null>(null);
  const [teacher, setTeacher] = React.useState<TeacherRecord | null>(null);
  const [students, setStudents] = React.useState<StudentRecord[]>([]);
  const [subjects, setSubjects] = React.useState<string[]>([]);
  const [extracurriculars, setExtracurriculars] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errors, setErrors] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!currentUser?.uid) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      const [teacherRes, studentRes, subjectRes, extraRes] = await Promise.all([
        supabase.from('tenaga_pendidik')
          .select('nama_lengkap,nama_panggilan,jabatan,bidang,email,peran,kelas_diampu')
          .eq('id', currentUser.uid).maybeSingle(),
        supabase.from('siswa')
          .select('id,nama,kelas:kelas(nama,tingkat)')
          .eq('is_aktif', true).eq('status', 'disetujui').order('nama'),
        supabase.from('mapel').select('nama').order('nama'),
        supabase.from('ekstrakurikuler').select('nama').order('nama'),
      ]);
      if (!active) return;
      const nextErrors = [teacherRes.error, studentRes.error, subjectRes.error, extraRes.error]
        .filter(Boolean).map(error => error!.message);
      setErrors(nextErrors);
      if (!teacherRes.error) setTeacher(teacherRes.data as TeacherRecord | null);
      if (!studentRes.error) setStudents((studentRes.data || []) as StudentRecord[]);
      if (!subjectRes.error) setSubjects((subjectRes.data || []).map(row => String(row.nama)));
      if (!extraRes.error) setExtracurriculars((extraRes.data || []).map(row => String(row.nama)));
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [currentUser?.uid]);

  const groupedStudents = React.useMemo(() => {
    const groups = new Map<string, { tingkat: number; names: string[] }>();
    students.forEach(student => {
      const relation = Array.isArray(student.kelas) ? student.kelas[0] : student.kelas;
      const name = relation?.nama || 'Belum ditetapkan kelas';
      const tingkat = relation?.tingkat || 99;
      const group = groups.get(name) || { tingkat, names: [] };
      group.names.push(student.nama);
      groups.set(name, group);
    });
    return [...groups.entries()].sort((a, b) => a[1].tingkat - b[1].tingkat || a[0].localeCompare(b[0], 'id'));
  }, [students]);

  const address = 'Jl. Pattene, Dusun Kuri Lompo, Desa Nisombalia, Kec. Marusu, Kab. Maros, Sulawesi Selatan';
  const mapsUrl = 'https://www.google.com/maps/search/?api=1&query=-5.0164960%2C119.4774137';

  const renderProfil = () => (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-3xl border border-[#D5EADB] bg-white shadow-sm">
        <div className="bg-gradient-to-br from-[#087F49] via-[#0B8F4D] to-[#075B38] px-5 py-7 text-white sm:px-8">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15"><School size={30}/></span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-100">Data Sekolah</p>
              <h2 className="mt-1 text-2xl font-black">SMP Islam Al-Wasi’</h2>
              <p className="mt-1 text-sm font-semibold text-emerald-50">Qur’ani, Ramah Anak dan Berkarakter</p>
            </div>
          </div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
          <div><p className={label}>NPSN</p><p className={value}>{settings.npsn || '40300223'}</p></div>
          <div><p className={label}>Kepala Sekolah</p><p className={value}>{settings.principal || 'Yuli Purwani, S.Pi.'}</p></div>
          <div className="sm:col-span-2"><p className={label}>Alamat</p><p className={value}>{address}</p></div>
          <div><p className={label}>Telepon / WhatsApp</p><p className={value}>0852 4154 5110</p></div>
          <div><p className={label}>Email</p><p className={value}>info@smpialwasi-maros.sch.id</p></div>
          <div className="sm:col-span-2 flex flex-wrap gap-3 pt-1">
            <a href="https://portal.smpialwasi-maros.sch.id/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#E3F7EC] px-3 py-2 text-xs font-bold text-[#087F49]">Portal Sekolah <ChevronRight size={15}/></a>
            <a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-[#B9DEC8] px-3 py-2 text-xs font-bold text-[#087F49]"><MapPin size={15}/>Lokasi Sekolah</a>
            <a href="tel:+6285241545110" className="inline-flex items-center gap-2 rounded-xl border border-[#B9DEC8] px-3 py-2 text-xs font-bold text-[#087F49]"><Phone size={15}/>Hubungi Sekolah</a>
          </div>
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        <article className={card}><div className="mb-3 flex items-center gap-3"><Sparkles className="text-[#087F49]" size={20}/><h3 className="font-extrabold text-slate-800">Visi Sekolah</h3></div><p className="text-sm leading-7 text-slate-700">“Mewujudkan generasi Qur’ani yang berdaya saing, berkarakter, berbasis nilai-nilai keislaman, dan keindonesiaan.”</p></article>
        <article className={card}><div className="mb-3 flex items-center gap-3"><HeartHandshake className="text-[#087F49]" size={20}/><h3 className="font-extrabold text-slate-800">Misi Sekolah</h3></div><ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">{missions.map((mission, index) => <li key={index}>{mission}</li>)}</ol></article>
      </section>
    </div>
  );

  const renderGuru = () => {
    const name = teacher?.nama_lengkap || currentUser?.fullName || currentUser?.displayName || 'Nama belum tersedia';
    const rows = [
      ['Nama Lengkap', name],
      ['Nama Panggilan', teacher?.nama_panggilan || currentUser?.nickname || 'Belum diisi'],
      ['Jabatan', teacher?.jabatan || currentUser?.position || 'Belum diisi'],
      ['Bidang', teacher?.bidang || currentUser?.subject || 'Belum diisi'],
      ['Peran Akun', teacher?.peran || currentUser?.role || 'Belum tersedia'],
      ['Kelas Diampu', teacher?.kelas_diampu || currentUser?.assignedClass || '—'],
      ['Email', teacher?.email || currentUser?.email || 'Belum tersedia'],
    ];
    return <section className={card}><div className="mb-4 flex items-center gap-3"><UserRound className="text-[#087F49]" size={22}/><div><h2 className="font-extrabold text-slate-800">Identitas Akun Guru</h2><p className="text-xs text-slate-500">Data milik akun yang sedang masuk.</p></div></div><div className="grid gap-4 sm:grid-cols-2">{rows.map(([title, text]) => <div key={title}><p className={label}>{title}</p><p className={value}>{text}</p></div>)}</div>{!teacher && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Data tenaga pendidik belum ditemukan. Informasi akun yang tersedia tetap ditampilkan.</p>}</section>;
  };

  const renderSiswa = () => (
    <div className="space-y-3">
      <div className="rounded-2xl border border-[#D5EADB] bg-[#F4FAF6] p-4"><p className="text-xs font-semibold text-slate-500">Jumlah siswa aktif dan disetujui</p><p className="mt-1 text-3xl font-black text-[#087F49]">{students.length}</p></div>
      {groupedStudents.map(([className, group]) => <section key={className} className={card}><div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-extrabold text-slate-800">{className}</h3><span className="rounded-full bg-[#E3F7EC] px-3 py-1 text-xs font-bold text-[#087F49]">{group.names.length} siswa</span></div><ul className="grid gap-x-5 gap-y-2 sm:grid-cols-2">{group.names.map((name, index) => <li key={index} className="border-b border-slate-100 py-1.5 text-sm text-slate-700">{index + 1}. {name}</li>)}</ul></section>)}
      {!loading && !students.length && <p className={card}>Belum ada data siswa yang dapat ditampilkan.</p>}
    </div>
  );

  const renderMapel = () => <section className={card}><div className="mb-4 flex items-center justify-between"><h2 className="font-extrabold text-slate-800">Mata Pelajaran</h2><span className="rounded-full bg-[#E3F7EC] px-3 py-1 text-xs font-bold text-[#087F49]">{subjects.length} mapel</span></div><ol className="grid gap-2 sm:grid-cols-2">{subjects.map((subject, index) => <li key={subject} className="flex items-start gap-3 rounded-xl bg-[#F7FCF9] p-3 text-sm text-slate-700"><span className="font-bold text-[#087F49]">{index + 1}.</span><span>{subject}</span></li>)}</ol>{!loading && !subjects.length && <p className="text-sm text-slate-500">Data mata pelajaran belum tersedia.</p>}</section>;

  const renderProgram = () => <section className="grid gap-3 sm:grid-cols-2">{programs.map(([name, description], index) => <article key={name} className={card}><div className="flex items-start gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E3F7EC] text-xs font-black text-[#087F49]">{index + 1}</span><div><h3 className="text-sm font-extrabold text-slate-800">{name}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div></div></article>)}</section>;

  const renderEkskul = () => <section className={card}><div className="mb-4"><h2 className="font-extrabold text-slate-800">Ekstrakurikuler Sekolah</h2><p className="mt-1 text-xs text-slate-500">Daftar sesuai data master Supabase.</p></div><div className="grid gap-3 sm:grid-cols-3">{extracurriculars.map(name => <div key={name} className="rounded-xl bg-[#F4FAF6] p-4 text-center text-sm font-bold text-[#087F49]">{name}</div>)}</div>{!loading && !extracurriculars.length && <p className="text-sm text-slate-500">Data ekstrakurikuler belum tersedia.</p>}</section>;

  const renderTentang = () => <section className={card}><div className="flex items-center gap-4"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E3F7EC] text-[#087F49]"><Info size={28}/></span><div><p className="text-xs font-bold uppercase tracking-widest text-[#087F49]">SMP Islam Al-Wasi’</p><h2 className="text-2xl font-black text-slate-900">SIMPATIK</h2><p className="text-sm font-semibold text-slate-500">Sistem Informasi Manajemen Pendidikan</p></div></div><p className="mt-5 text-sm leading-7 text-slate-700">SIMPATIK merupakan aplikasi internal SMP Islam Al-Wasi’ untuk mendukung pengelolaan data sekolah, layanan akademik, administrasi, serta pendampingan peserta didik dalam satu sistem.</p></section>;

  const content: Record<Section, () => React.ReactNode> = {
    profil: renderProfil, guru: renderGuru, siswa: renderSiswa, wali: () => <WaliKelas />, mapel: renderMapel,
    program: renderProgram, ekskul: renderEkskul, tentang: renderTentang,
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-8">
      {!section ? (
        <nav aria-label="Bagian Data Sekolah" className="overflow-hidden rounded-2xl border border-[#D5EADB] bg-white">
          {sections.map(({ id, label: title, icon: Icon }) => <button key={id} type="button" onClick={() => setSection(id)} className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-4 text-left text-sm font-bold text-slate-700 last:border-b-0"><Icon size={19} className="text-[#087F49]"/><span className="flex-1">{title}</span><ChevronRight size={17} className="text-slate-400"/></button>)}
        </nav>
      ) : (
        <button type="button" onClick={() => setSection(null)} className="inline-flex items-center gap-2 py-2 text-sm font-bold text-[#087F49]"><ArrowLeft size={17}/>Semua data</button>
      )}
      {loading && (section === 'guru' || section === 'siswa' || section === 'mapel' || section === 'ekskul') && <p className="text-xs text-slate-500">Memuat data dari Supabase…</p>}
      {errors.length > 0 && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Sebagian data tidak dapat dimuat: {errors.join(' · ')}</p>}
      {section && content[section]()}
    </div>
  );
};
