import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer, Search, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface ReportCoverPageProps { onBack: () => void; }
interface ReportStudent {
  id: string; name: string; nis: string | null; nisn: string | null; className: string;
  gender: string | null; tempat_lahir: string | null; tanggal_lahir: string | null; agama: string | null;
  alamat: string | null; no_hp: string | null; nama_ayah: string | null; nama_ibu: string | null;
  pekerjaan_ayah: string | null; pekerjaan_ibu: string | null; nama_wali: string | null; no_hp_wali: string | null;
  asal_sekolah: string | null; anak_ke: number | null; status_dalam_keluarga: string | null;
  alamat_orang_tua: string | null; pekerjaan_wali: string | null; alamat_wali: string | null; tanggal_diterima: string | null;
}
const W = 612.283, H = 935.433; // Artwork coordinate system; fitted to Letter paper at print time.
const ASSET_BASE = import.meta.env.BASE_URL;
const clean = (v: unknown) => v == null || String(v).trim() === '' ? '-' : String(v).trim();
const level = (v: string) => v.trim().match(/^(VII|VIII|IX)/i)?.[1]?.toUpperCase() || v.trim();
function dateText(v: string | null) {
  if (!v) return '';
  const [y, m, d] = v.slice(0, 10).split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}
function SvgText({ x, y, size = 11, bold = false, anchor = 'start', maxWidth, children }: {
  x: number; y: number; size?: number; bold?: boolean; anchor?: 'start' | 'middle' | 'end'; maxWidth?: number; children: React.ReactNode;
}) {
  const value = String(children ?? '');
  const fontSize = maxWidth && value.length * size * 0.52 > maxWidth
    ? Math.max(8, maxWidth / (value.length * 0.52) * size) : size;
  return <text x={x} y={y} fontSize={fontSize} fontWeight={bold ? 700 : 400} textAnchor={anchor} fontFamily="Arial, Helvetica, sans-serif" fill="#111">{value}</text>;
}
function Watermark({ x = 150, y = 207.7, width = 312, height = 520 }: { x?: number; y?: number; width?: number; height?: number }) {
  return <image href={ASSET_BASE + "logo-alwasi.png"} x={x} y={y} width={width} height={height} preserveAspectRatio="xMidYMid meet" opacity="0.16"/>;
}
function PageOne({ s }: { s: ReportStudent }) {
  return <svg viewBox="0 0 612.283 935.433" preserveAspectRatio="none" role="img" aria-label="Halaman 1 sampul rapor">
    <rect width={W} height={H} fill="#fff"/>
    <image href={ASSET_BASE + "tut-wuri.webp"} x="255.1" y="102.7" width="102" height="102"/>
    <SvgText x={306.4} y={229.5} size={12} bold anchor="middle">RAPOR PESERTA DIDIK</SvgText>
    <SvgText x={306.6} y={259.5} size={12} bold anchor="middle">SEKOLAH MENENGAH PERTAMA (SMP)</SvgText>
    <SvgText x={306.5} y={323.8} size={18} bold anchor="middle">SMP ISLAM AL-WASI’</SvgText>
    <SvgText x={306.4} y={356.1} size={12} bold anchor="middle">TERAKREDITASI “B”</SvgText>
    <SvgText x={307} y={385.4} size={12} bold anchor="middle">NSS: 202190109003 NPSN: 40300223</SvgText>
    <SvgText x={307.2} y={412.6} size={10} anchor="middle">Alamat :Kuri Lompo Desa Nisombalia Kec. Marusu Kab. Maros Sulawesi Selatan</SvgText>
    <SvgText x={307.1} y={425.4} size={10} anchor="middle">Telp. 085 255 889 703 email: pusat_data@smpialwasi-maros.sch.id</SvgText>
    <SvgText x={306.9} y={438.3} size={10} anchor="middle">Web: https://sites.google.com/a/smpialwasi-maros.sch.id/smp-islam-al-wasi/</SvgText>
    <image href={ASSET_BASE + "logo-alwasi.png"} x="250.9" y="465.4" width="110.6" height="110.6" preserveAspectRatio="xMidYMid slice"/>
    <SvgText x={306.5} y={611.4} size={12} anchor="middle">Nama Peserta Didik</SvgText>
    <rect x="165.54" y="627.2" width="280.35" height="31.47" fill="none" stroke="#111" strokeWidth="1.13"/>
    <SvgText x={305.7} y={646.4} size={12} bold anchor="middle" maxWidth={260}>{s.name.toLocaleUpperCase('id-ID')}</SvgText>
    <SvgText x={306.2} y={702.9} size={12} anchor="middle">NIS/NISN</SvgText>
    <rect x="165.54" y="718.74" width="280.35" height="29.32" fill="none" stroke="#111" strokeWidth="1.13"/>
    <SvgText x={305.7} y={737.2} size={12} anchor="middle" maxWidth={260}>{clean(s.nis) + ' / ' + clean(s.nisn)}</SvgText>
    <SvgText x={306.6} y={793} size={12} bold anchor="middle">KEMENTERIAN PENDIDIKAN DAN KEBUDAYAAN</SvgText>
    <SvgText x={306.4} y={821.6} size={12} bold anchor="middle">REPUBLIK INDONESIA</SvgText>
  </svg>;
}
const pageTwoRows: Array<[number, number, string, number?, boolean?]> = [
  [74.3,269.2,'Nama Sekolah'],[202.1,269.2,':'],[216.6,269,'SMP Islam Al-Wasi’',10.5,true],
  [74.3,294.9,'NSS'],[202.1,294.9,':'],[216.6,294.7,'202190109003',10.5],
  [74.3,319.2,'NPSN'],[202.1,319.2,':'],[216.6,319.1,'40300223',10.5],
  [74.3,345,'Alamat Sekolah'],[202.1,345,':'],[216.6,344.8,'Kuri Lompo Desa Nisombalia Kec. Marusu Kab. Maros',10.5],
  [216.6,368.4,'HP. 0852 5588 9703',10.5],
  [74.3,392.2,'Kecamatan'],[202.1,392.2,':'],[216.6,392,'Marusu',10.5],
  [74.3,416.5,'Kabupaten/Kota'],[202.1,416.5,':'],[216.6,416.3,'Maros',10.5],
  [74.3,442.2,'Provinsi'],[202.1,442.2,':'],[216.6,442.1,'Sulawesi Selatan',10.5],
  [74.3,468,'Website'],[202.1,468,':'],[216.6,467.8,'https://sites.google.com/a/smpialwasi-maros.sch.id/smp-islam-al-wasi',10.5],
  [74.3,493.7,'E-mail'],[202.1,493.7,':'],[216.6,493.6,'pusat_data@smpialwasi-maros.sch.id',10.5],
];
function PageTwo() {
  return <svg viewBox="0 0 612.283 935.433" preserveAspectRatio="none" role="img" aria-label="Halaman 2 identitas sekolah">
    <rect width={W} height={H} fill="#fff"/><Watermark x={150} y={207.7} width={312} height={520}/>
    <SvgText x={306.4} y={120.8} size={12} bold anchor="middle">RAPOR PESERTA DIDIK</SvgText>
    <SvgText x={306.5} y={153} size={12} bold anchor="middle">SEKOLAH MENENGAH PERTAMA</SvgText>
    <SvgText x={306.3} y={183.7} size={12} bold anchor="middle">(SMP)</SvgText>
    {pageTwoRows.map(([x,y,t,size,bold],i)=><SvgText key={i} x={x} y={y} size={size || 11} bold={!!bold} maxWidth={x===216.6 && y===467.8 ? 323 : undefined}>{t}</SvgText>)}
  </svg>;
}
const pageThreeRows: Array<[number,number,string,number?]> = [
  [92.7,152.6,'1.'],[111.4,152.6,'Laporan Capaian Hasil Belajar ini digunakan selama peserta didik mengikuti'],
  [111.4,172.7,'pembelajaran di Sekolah Menengah Pertama.'],
  [92.7,213,'2.'],[111.4,213,'Apabila peserta didik pindah sekolah, Laporan Capaian Hasil Belajar dibawa oleh'],
  [111.4,233.1,'peserta didik yang bersangkutan sebagai bukti pencapaian kompetensi.'],
  [92.7,273.4,'3.'],[111.4,273.4,'Apabila Laporan Capaian Hasil Belajar Peserta Didik hilang, dapat diganti dengan'],
  [111.4,293.5,'Laporan Capaian Hasil Belajar pengganti dan diisi dengan nilai dan deskripsi yang'],
  [111.4,313.6,'dikutip dari Buku Induk Sekolah asal peserta didik dan disahkan oleh Kepala Sekolah'],
  [111.4,333.7,'yang bersangkutan.'],
  [92.7,374,'4.'],[111.4,374,'Laporan Capaian Hasil Belajar peserta didik ini harus dilengkapi dengan pas foto'],
  [111.4,394.1,'terbaru ukuran 3 x 4 cm dan pengisiannya dilakukan oleh wali kelas.'],
  [111.4,444.8,'Keterangan Predikat:',10],
  [111.4,469.1,'A : Sangat Baik',10],[212,469.1,'= 92 – 100',10],
  [111.4,492.9,'B : Baik',10],[212,492.9,'= 83 – 91',10],
  [111.4,516.7,'C : Cukup',10],[212,516.7,'= 74 – 82',10],
  [111.4,540.5,'D : Kurang',10],[212,540.5,'= "d – 74',10],
];
function PageThree() {
  return <svg viewBox="0 0 612.283 935.433" preserveAspectRatio="none" role="img" aria-label="Halaman 3 petunjuk penggunaan">
    <rect width={W} height={H} fill="#fff"/><Watermark x={150} y={207.7} width={312} height={520}/>
    <SvgText x={306.5} y={95} size={12} bold anchor="middle">PETUNJUK PENGGUNAAN</SvgText>
    {pageThreeRows.map(([x,y,t,size],i)=><SvgText key={i} x={x} y={y} size={size || 11}>{t}</SvgText>)}
  </svg>;
}
function PageFour({ s }: { s: ReportStudent }) {
  const gender = s.gender?.toUpperCase() === 'P' ? 'Perempuan' : s.gender?.toUpperCase() === 'L' ? 'Laki-laki' : '-';
  const birth = [s.tempat_lahir?.trim(), dateText(s.tanggal_lahir)].filter(Boolean).join(', ') || '-';
  const parentPhone = s.no_hp_wali || s.no_hp;
  const values: Array<[number, string, boolean?, number?]> = [
    [145.5,s.name.toLocaleUpperCase('id-ID'),true,300],[169.1,clean(s.nis)+' / '+clean(s.nisn),false,300],
    [191.9,birth,false,300],[214.8,gender],[237.7,clean(s.agama)],[260.6,clean(s.status_dalam_keluarga)],
    [283.5,s.anak_ke == null ? '-' : String(s.anak_ke)],[305.6,clean(s.alamat),false,300],
    [328.5,clean(s.no_hp)],[352.1,clean(s.asal_sekolah),false,300],[397.9,level(s.className) || '-'],
    [420.8,dateText(s.tanggal_diterima) || '-'],[466.6,clean(s.nama_ayah)],[489.4,clean(s.nama_ibu)],
    [512.3,clean(s.alamat_orang_tua),false,300],[538.1,clean(parentPhone)],[583.8,clean(s.pekerjaan_ayah)],
    [607.4,clean(s.pekerjaan_ibu)],[631.8,clean(s.nama_wali)],[655.4,clean(s.alamat_wali),false,300],
    [678.2,clean(s.pekerjaan_wali)],
  ];
  const labels: Array<[number,number,string]> = [
    [80.4,145.5,'1.'],[100.6,145.5,'Nama Peserta Didik (lengkap)'],[271,145.5,':'],
    [80.4,169.1,'2.'],[100.6,169.1,'Nomor Induk Siswa/NISN'],[271,169.1,':'],
    [80.4,191.9,'3.'],[100.6,191.9,'Tempat dan Tanggal Lahir'],[271,191.9,':'],
    [80.4,214.8,'4.'],[100.6,214.8,'Jenis Kelamin'],[271,214.8,':'],
    [80.4,237.7,'5.'],[100.6,237.7,'Agama'],[271,237.7,':'],
    [80.4,260.6,'6.'],[100.6,260.6,'Status dalam Keluarga'],[271,260.6,':'],
    [80.4,283.5,'7.'],[100.6,283.5,'Anak ke'],[271,283.5,':'],
    [80.4,305.6,'8.'],[100.6,305.6,'Alamat Peserta Didik'],[271,305.6,':'],
    [80.4,328.5,'9.'],[100.6,328.5,'Nomor Telepon Rumah'],[271,328.5,':'],
    [74.4,352.1,'10.'],[100.6,352.1,'Sekolah/Madrasah Asal'],[271,352.1,':'],
    [74.4,375,'11.'],[100.6,375,'Diterima di Sekolah ini'],
    [100.6,397.9,'Di Kelas'],[271,397.9,':'],[100.6,420.8,'Pada Tanggal'],[271,420.8,':'],
    [74.4,443.7,'12.'],[100.6,443.7,'Nama Orang Tua'],
    [96.7,466.6,'a. Ayah'],[271,466.6,':'],[96.7,489.4,'b. Ibu'],[271,489.4,':'],
    [74.4,512.3,'13.'],[100.6,512.3,'Alamat Orang Tua'],[271,512.3,':'],
    [74.4,538.1,'14.'],[100.6,538.1,'Nomor Telepon Rumah/HP'],[271,538.1,':'],
    [74.4,561,'15.'],[100.6,561,'Pekerjaan Orang Tua'],
    [96.7,583.8,'a. Ayah'],[271,583.8,':'],[96.7,607.4,'b. Ibu'],[271,607.4,':'],
    [74.4,631.8,'16.'],[100.6,631.8,'Nama Wali Peserta Didik'],[271,631.8,':'],
    [74.4,655.4,'17.'],[100.6,655.4,'Alamat Wali Peserta Didik'],[271,655.4,':'],
    [74.4,678.2,'18.'],[100.6,678.2,'Pekerjaan Wali Peserta Didik'],[271,678.2,':'],
  ];
  return <svg viewBox="0 0 612.283 935.433" preserveAspectRatio="none" role="img" aria-label="Halaman 4 keterangan diri peserta didik">
    <rect width={W} height={H} fill="#fff"/><Watermark x={150} y={207.7} width={312} height={520}/>
    <SvgText x={306.5} y={93.4} size={11.5} bold anchor="middle">KETERANGAN TENTANG DIRI PESERTA DIDIK</SvgText>
    {labels.map(([x,y,t],i)=><SvgText key={'l'+i} x={x} y={y} size={11}>{t}</SvgText>)}
    {values.map(([y,t,bold,max],i)=><SvgText key={'v'+i} x={298.2} y={y} size={11} bold={!!bold} maxWidth={max}>{t}</SvgText>)}
    <SvgText x={379} y={725.4} size={11}>Maros, 13 Juli 2026</SvgText>
    <SvgText x={379} y={750.5} size={11}>Kepala Sekolah,</SvgText>
    <SvgText x={379} y={805.5} size={11} bold>Yuli Purwani</SvgText>
    <SvgText x={379} y={819.9} size={11}>NIP.</SvgText>
  </svg>;
}
function ReportSheet({ student, page }: { student: ReportStudent; page: number }) {
  return <div className="report-sheet">{page === 1 ? <PageOne s={student}/> : page === 2 ? <PageTwo/> : page === 3 ? <PageThree/> : <PageFour s={student}/>}</div>;
}
function missingBiodata(s: ReportStudent) {
  return [s.tempat_lahir,s.tanggal_lahir,s.agama,s.status_dalam_keluarga,s.alamat,s.no_hp,s.asal_sekolah,s.nama_ayah,s.nama_ibu,s.pekerjaan_ayah,s.pekerjaan_ibu,s.alamat_orang_tua,s.tanggal_diterima]
    .filter(v => v == null || String(v).trim() === '').length;
}
export const ReportCoverPage: React.FC<ReportCoverPageProps> = ({ onBack }) => {
  const [students,setStudents] = useState<ReportStudent[]>([]);
  const [loading,setLoading] = useState(true);
  const [loadError,setLoadError] = useState('');
  const [selectedClass,setSelectedClass] = useState('Semua Kelas');
  const [search,setSearch] = useState('');
  const [selectedStudentId,setSelectedStudentId] = useState('');
  const [previewPage,setPreviewPage] = useState(1);
  const [printStudents,setPrintStudents] = useState<ReportStudent[]>([]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true); setLoadError('');
      const {data,error} = await supabase.from('siswa')
        .select('id,nama,nis,nisn,jenis_kelamin,status,tempat_lahir,tanggal_lahir,agama,alamat,no_hp,nama_ayah,nama_ibu,pekerjaan_ayah,pekerjaan_ibu,nama_wali,no_hp_wali,asal_sekolah,anak_ke,status_dalam_keluarga,alamat_orang_tua,pekerjaan_wali,alamat_wali,tanggal_diterima,kelas(nama,tingkat)')
        .eq('status','disetujui').order('nama');
      if (!active) return;
      if (error) { setLoadError('Data siswa dari Supabase gagal dimuat: '+error.message); setStudents([]); }
      else {
        const rows: ReportStudent[] = (data || []).map((r: any) => ({
          id:String(r.id), name:String(r.nama || ''), nis:r.nis == null ? null : String(r.nis),
          nisn:r.nisn == null ? null : String(r.nisn), className:String(r.kelas?.nama || r.kelas?.tingkat || ''),
          gender:r.jenis_kelamin == null ? null : String(r.jenis_kelamin), tempat_lahir:r.tempat_lahir,
          tanggal_lahir:r.tanggal_lahir, agama:r.agama, alamat:r.alamat, no_hp:r.no_hp,
          nama_ayah:r.nama_ayah, nama_ibu:r.nama_ibu, pekerjaan_ayah:r.pekerjaan_ayah,
          pekerjaan_ibu:r.pekerjaan_ibu, nama_wali:r.nama_wali, no_hp_wali:r.no_hp_wali,
          asal_sekolah:r.asal_sekolah, anak_ke:r.anak_ke, status_dalam_keluarga:r.status_dalam_keluarga,
          alamat_orang_tua:r.alamat_orang_tua, pekerjaan_wali:r.pekerjaan_wali,
          alamat_wali:r.alamat_wali, tanggal_diterima:r.tanggal_diterima,
        })).sort((a,b)=>a.className.localeCompare(b.className,'id') || a.name.localeCompare(b.name,'id'));
        setStudents(rows);
      }
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, []);
  const classOptions = useMemo(()=>[...new Set(students.map(s=>level(s.className)))].filter(Boolean).sort(),[students]);
  const filteredStudents = useMemo(()=>students.filter(s=>{
    const matchClass = selectedClass === 'Semua Kelas' || level(s.className) === selectedClass;
    const term = search.trim().toLocaleLowerCase('id-ID');
    const matchSearch = !term || [s.name,s.nis,s.nisn,s.className].some(v=>String(v||'').toLocaleLowerCase('id-ID').includes(term));
    return matchClass && matchSearch;
  }),[students,selectedClass,search]);
  const selectedStudent = filteredStudents.find(s=>s.id===selectedStudentId) || filteredStudents[0] || null;
  useEffect(()=>{ if(selectedStudent && selectedStudent.id !== selectedStudentId) setSelectedStudentId(selectedStudent.id); },[selectedStudent,selectedStudentId]);
  useEffect(()=>{
    if(!printStudents.length) return;
    const after = ()=>setPrintStudents([]);
    window.addEventListener('afterprint',after);
    const timer=window.setTimeout(()=>window.print(),250);
    return ()=>{window.clearTimeout(timer);window.removeEventListener('afterprint',after);};
  },[printStudents]);
  const printOne=()=>{if(selectedStudent)setPrintStudents([selectedStudent]);};
  const printAll=()=>{if(filteredStudents.length)setPrintStudents(filteredStudents);};
  const incomplete=students.filter(s=>missingBiodata(s)>0).length;
  return <section className="mx-auto max-w-6xl space-y-4">
    <style>{".report-preview-frame{width:min(100%,520px);aspect-ratio:215.9/279.4;margin:0 auto;overflow:hidden;background:#fff;border:1px solid #d7dee5;box-shadow:0 8px 28px rgba(15,23,42,.10)}.report-preview-frame .report-sheet{width:100%;height:100%}.report-preview-frame svg{display:block;width:100%;height:100%}.report-sheet{box-sizing:border-box;width:215.9mm;height:279.4mm;overflow:hidden;background:#fff;color:#111}.report-sheet svg{display:block;width:100%;height:100%}.report-print-root{display:none}@media print{@page{size:215.9mm 279.4mm;margin:0}html,body{margin:0!important;padding:0!important;width:215.9mm!important;background:#fff!important}body *{visibility:hidden!important}.report-print-root,.report-print-root *{visibility:visible!important}.report-print-root{display:block!important;position:absolute!important;left:0!important;top:0!important;width:215.9mm!important}.report-sheet{width:215.9mm!important;height:279.4mm!important;margin:0!important;break-after:page;page-break-after:always}.report-sheet:last-child{break-after:auto;page-break-after:auto}}"} </style>
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-[#1769AA] hover:bg-[#E8F2FB]"><ArrowLeft size={18}/> Kembali ke SIMPATIK for Report</button>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={printOne} disabled={!selectedStudent||loading} className="inline-flex items-center gap-2 rounded-xl bg-[#1769AA] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"><Download size={17}/> Unduh Sampul Siswa</button>
        <button type="button" onClick={printAll} disabled={!filteredStudents.length||loading} className="inline-flex items-center gap-2 rounded-xl border border-[#1769AA] bg-white px-4 py-2.5 text-sm font-bold text-[#1769AA] disabled:opacity-40"><Printer size={17}/> Unduh Semua PDF ({filteredStudents.length})</button>
      </div>
    </div>
    <div className="rounded-3xl border border-[#C9DDF0] bg-white p-4 shadow-sm sm:p-5 print:hidden">
      <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F2FB] text-[#1769AA]"><Users size={22}/></span><div><h2 className="text-lg font-extrabold text-slate-800">Sampul Rapor</h2><p className="text-xs text-slate-500">Pratinjau mengikuti empat halaman dokumen rapor acuan</p></div></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr]">
        <select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700"><option>Semua Kelas</option>{classOptions.map(c=><option key={c}>{c}</option>)}</select>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3"><Search size={17} className="text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama, NIS, atau NISN siswa" className="min-w-0 flex-1 py-3 text-sm outline-none"/></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>{loading?'Memuat data Supabase…':filteredStudents.length+' siswa disetujui ditemukan'}</span><span>1 siswa = 4 halaman; hasil saat ini = {filteredStudents.length*4} halaman</span></div>
      {loadError && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{loadError}</p>}
      {!loading&&!loadError&&incomplete>0&&<p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Perhatian: {incomplete} siswa memiliki biodata belum lengkap. Bagian kosong dicetak sebagai “-”; data contoh tidak disalin.</p>}
      <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-slate-100">
        {filteredStudents.map(s=><button key={s.id} type="button" onClick={()=>setSelectedStudentId(s.id)} className={'flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-b-0 '+(selectedStudent?.id===s.id?'bg-blue-50':'bg-white hover:bg-slate-50')}>
          <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-800">{s.name}</span><span className="block text-xs text-slate-500">{s.className||'Kelas belum tersedia'} · NIS {s.nis||'-'}</span></span>
          <span className="shrink-0 text-xs font-semibold text-slate-500">{missingBiodata(s)?'Biodata belum lengkap':'Lengkap'}</span>
        </button>)}
        {!loading&&!filteredStudents.length&&<p className="px-3 py-6 text-center text-sm text-slate-500">Tidak ada siswa yang cocok.</p>}
      </div>
    </div>
    {selectedStudent&&<div className="rounded-3xl border border-[#C9DDF0] bg-white p-4 shadow-sm print:hidden sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-extrabold text-slate-800">Pratinjau dokumen asli</h3><p className="text-xs text-slate-500">{selectedStudent.name} · {selectedStudent.className}</p></div>
        <div className="flex flex-wrap gap-1">{[1,2,3,4].map(p=><button key={p} type="button" onClick={()=>setPreviewPage(p)} className={'rounded-lg px-3 py-2 text-xs font-bold '+(previewPage===p?'bg-[#1769AA] text-white':'bg-slate-100 text-slate-600 hover:bg-slate-200')}>Hal. {p}</button>)}</div>
      </div>
      <div className="report-preview-frame"><ReportSheet student={selectedStudent} page={previewPage}/></div>
      <p className="mt-3 text-center text-xs text-slate-500">Ukuran kertas cetak: Letter (21,59 × 27,94 cm). Pilih “Simpan sebagai PDF” pada dialog cetak.</p>
    </div>}
    <div className="report-print-root" aria-hidden="true">{printStudents.flatMap(s=>[1,2,3,4].map(p=><ReportSheet key={s.id+'-'+p} student={s} page={p}/>))}</div>
  </section>;
};
