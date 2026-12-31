import * as XLSX from 'xlsx';
import { supabase } from './supabase';

type Row = Record<string, any>;

// Ambil semua baris (Supabase membatasi 1000 per permintaan). Gagal satu, arsip dibatalkan.
async function all(table: string, filter: (q: any) => any = q => q, order = 'id'): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filter(supabase.from(table).select('*')).order(order).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < 1000) return rows;
  }
}

async function children(table: string, key: string, ids: number[]) {
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += 200) rows.push(...await all(table, q => q.in(key, ids.slice(i, i + 200))));
  return rows;
}

const day = (value: string) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });

const sha256 = async (bytes: Uint8Array) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as any)), b => b.toString(16).padStart(2, '0')).join('');

export async function unduhArsipSemester(history: Row, tahun: string) {
  const yid = history.tahun_ajaran_id;
  const semester: string = history.semester;
  const byId = (q: any) => q.eq('tahun_ajaran_id', yid).eq('semester', semester);
  const inRange = (q: any) => q.gte('tanggal', day(history.mulai)).lte('tanggal', day(history.selesai));

  const [siswa, kelas, mapel, riwayat] = await Promise.all([
    all('siswa'), all('kelas'), all('mata_pelajaran').catch(() => all('mapel')).catch(() => []),
    all('riwayat_kelas_siswa', q => q.eq('tahun_ajaran_id', yid)),
  ]);
  const absensi = await all('absensi', q => q.eq('tahun_ajaran', tahun).eq('semester', semester));
  const penilaian = await all('penilaian', byId);

  const groups: Record<string, Record<string, Row[]>> = {
    Rapor: {
      Nilai: await all('simpatik_nilai_rapor', q => q.eq('tahun_ajaran', tahun).in('semester', [semester, semester === 'Ganjil' ? '1' : '2'])),
      Capaian: await all('capaian_siswa', byId),
      Ekstrakurikuler: await all('penilaian_ekstrakurikuler', byId),
      Prestasi: await all('prestasi_siswa', byId),
      'Catatan & Kehadiran': await all('catatan_wali_kelas', byId),
      Pengaturan: await all('simpatik_pengaturan_rapor', q => q.eq('tahun_pelajaran', tahun).eq('semester', semester)),
    },
    Presensi: { Harian: absensi },
    Jurnal: {
      'Jurnal Guru': await all('jurnal_guru', inRange),
      'Catatan Siswa': await all('catatan_jurnal_siswa', inRange),
    },
    Kesiswaan: {
      Perilaku: await all('catatan_perilaku', byId),
      Konseling: await all('konseling', byId),
      'Setoran Guru Wali': await all('setoran_guru_wali', byId, 'siswa_id'),
    },
    Akademik: {
      Jadwal: await all('jadwal_pelajaran', byId),
      Penilaian: penilaian,
      'Nilai Penilaian': await children('penilaian_siswa', 'penilaian_id', penilaian.map(p => p.id)),
      Ujian: await all('ujian', byId),
      'Capaian Kelas': await all('capaian_kompetensi', byId),
    },
    'Riwayat Pendidikan': { Penempatan: riwayat, 'Data Siswa': siswa },
  };

  const siswaById = new Map(siswa.map(s => [s.id, s]));
  const kelasSiswa = new Map(riwayat.map(r => [r.siswa_id, r.kelas_id]));
  const mapelById = new Map((mapel as Row[]).map(m => [m.id, m.nama]));
  const penilaianById = new Map(penilaian.map(p => [p.id, p]));
  const kelasOf = (r: Row, sheet: string) => {
    const sid = sheet === 'Data Siswa' ? r.id : r.siswa_id;
    if (sid) return kelasSiswa.get(sid) ?? siswaById.get(sid)?.kelas_id;
    if (r.kelas_id) return r.kelas_id;
    if (r.penilaian_id) return penilaianById.get(r.penilaian_id)?.kelas_id;
    const level = ['7', '8', '9'].indexOf(String(r.kelas));
    return level >= 0 ? level + 1 : undefined;
  };
  const readable = (r: Row) => {
    const out: Row = {};
    if (r.siswa_id) out.nama_siswa = siswaById.get(r.siswa_id)?.nama || '';
    if (r.mapel_id) out.nama_mata_pelajaran = mapelById.get(r.mapel_id) || '';
    for (const [k, v] of Object.entries(r)) out[k] = v && typeof v === 'object' ? JSON.stringify(v) : v;
    return out;
  };

  const cfb: any = (XLSX as any).CFB.utils.cfb_new();
  const files: string[] = [];
  const add = async (name: string, bytes: Uint8Array) => {
    (XLSX as any).CFB.utils.cfb_add(cfb, name, bytes);
    files.push(`${await sha256(bytes)}  ${name}`);
  };

  const levels = kelas.map(k => k.id).filter(id => [1, 2, 3].includes(id));
  for (const [folder, sheets] of Object.entries(groups)) {
    for (const id of [...levels, 0]) {
      const picked = Object.entries(sheets).map(([sheet, rows]) => [sheet, rows.filter(r => {
        const k = kelasOf(r, sheet);
        return id ? k === id : !levels.includes(k);
      })] as const);
      // Berkas "Tanpa Kelas" hanya dibuat bila ada datanya.
      if (!id && picked.every(([, rows]) => !rows.length)) continue;
      const book = XLSX.utils.book_new();
      for (const [sheet, rows] of picked) {
        XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows.length ? rows.map(readable) : [{ keterangan: 'Belum ada data' }]), sheet);
      }
      const label = id ? `Kelas ${id + 6}` : 'Tanpa Kelas';
      await add(`${folder}/${folder} ${label}.xlsx`, new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx' })));
    }
  }

  const meta = { aplikasi: 'SIMPATIK', versi: 1, tahun_ajaran: tahun, semester, dibuat: new Date().toISOString(), riwayat_semester: history };
  await add('data.json', new TextEncoder().encode(JSON.stringify({ meta, data: groups, referensi: { kelas, mapel } })));
  const manifest = `ARSIP SIMPATIK\nSemester ${semester} ${tahun}\nDibuat ${meta.dibuat}\n\nSHA-256  Berkas\n${files.join('\n')}\n`;
  await add('daftar_isi.txt', new TextEncoder().encode(manifest));

  const zip = (XLSX as any).CFB.write(cfb, { fileType: 'zip', type: 'array', compression: true });
  const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `ARSIP_${semester.toUpperCase()}_${tahun.replace('/', '-')}.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
