import React, { useEffect, useState } from 'react';
import { canonicalSupabase as db } from '../../lib/supabase';

type Kelas = { id: number; nama: string };
type Guru = { id: string; nama_lengkap: string; kelas_wali_id: number | null };

export function WaliKelas() {
  const [kelas, setKelas] = useState<Kelas[]>([]);
  const [guru, setGuru] = useState<Guru[]>([]);
  const [busy, setBusy] = useState(true);
  const [pesan, setPesan] = useState('');

  const muat = async () => {
    const [k, g] = await Promise.all([
      db.from('kelas').select('id,nama').order('tingkat'),
      db.from('tenaga_pendidik').select('id,nama_lengkap,kelas_wali_id').order('nama_lengkap'),
    ]);
    if (k.error || g.error) setPesan((k.error || g.error)!.message);
    else { setKelas(k.data as Kelas[]); setGuru(g.data as Guru[]); }
    setBusy(false);
  };
  useEffect(() => { void muat(); }, []);

  const pilih = async (kelasId: number, guruId: string) => {
    setBusy(true);
    setPesan('');
    const lama = guru.filter(g => g.kelas_wali_id === kelasId && g.id !== guruId).map(g => g.id);
    // Pasang wali baru dulu; RLS hanya mengizinkan admin, jadi cek baris yang benar-benar berubah.
    const baru = guruId ? await db.from('tenaga_pendidik').update({ kelas_wali_id: kelasId }).eq('id', guruId).select('id') : null;
    let gagal = baru && (baru.error || !baru.data?.length);
    if (!gagal && lama.length) {
      const hapus = await db.from('tenaga_pendidik').update({ kelas_wali_id: null }).in('id', lama).select('id');
      gagal = !!hapus.error || !hapus.data?.length;
    }
    setPesan(gagal ? 'Gagal menyimpan. Hanya admin yang dapat mengatur wali kelas.' : 'Wali kelas tersimpan.');
    await muat();
  };

  return (
    <section className="space-y-3">
      {kelas.map(k => (
        <label key={k.id} className="block rounded-2xl border border-[#D5EADB] bg-white p-4 text-sm font-extrabold text-slate-800">
          Kelas {k.nama}
          <select disabled={busy} value={guru.find(g => g.kelas_wali_id === k.id)?.id || ''} onChange={e => void pilih(k.id, e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-medium">
            <option value="">Belum ada wali kelas</option>
            {guru.map(g => <option key={g.id} value={g.id}>{g.nama_lengkap}</option>)}
          </select>
        </label>
      ))}
      {pesan && <p role="status" className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{pesan}</p>}
    </section>
  );
}
