import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Users, RefreshCw, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../types';

type StaffProfile = {
  id: string;
  nama: string;
  peran: string;
  teacher?: {
    nama_lengkap?: string | null;
    nama_panggilan?: string | null;
    email?: string | null;
    jabatan?: string | null;
    status?: string | null;
  };
};

const roles: { value: UserRole; label: string }[] = [
  { value: 'kepala_sekolah', label: 'Kepala Sekolah' },
  { value: 'operator', label: 'Operator' },
  { value: 'wali_kelas', label: 'Guru Wali' },
  { value: 'guru_bk', label: 'Guru BK' },
  { value: 'guru', label: 'Guru' },
];

const roleFromDb = (role: string): UserRole => role === 'admin' || role === 'super_admin' ? 'super_admin' : roles.some(r => r.value === role) ? role as UserRole : 'guru';

export const StaffRoleManager: React.FC<{ onPrincipalNameChange?: (name: string) => void }> = ({ onPrincipalNameChange }) => {
  const { currentUser } = useAuth();
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [roleDraft, setRoleDraft] = useState<Record<string, UserRole>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [profileResult, teacherResult] = await Promise.all([
        supabase.from('profil').select('id,nama,peran').order('nama'),
        supabase.from('tenaga_pendidik').select('id,nama_lengkap,nama_panggilan,email,jabatan,status'),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (teacherResult.error) throw teacherResult.error;
      const teachersById = new Map((teacherResult.data || []).map(row => [row.id, row]));
      const staffRows = (profileResult.data || [])
        .filter(profile => String(profile.peran || '').toLowerCase() !== 'siswa')
        .map(profile => ({ ...profile, teacher: teachersById.get(profile.id) }));
      setStaff(staffRows);
      setRoleDraft(Object.fromEntries(staffRows.map(row => [row.id, roleFromDb(row.peran)])));
      const principal = staffRows.find(row => roleFromDb(row.peran) === 'kepala_sekolah');
      onPrincipalNameChange?.(principal?.teacher?.nama_lengkap || principal?.nama || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Daftar staf gagal dimuat dari Supabase.');
    } finally {
      setLoading(false);
    }
  }, [onPrincipalNameChange]);

  useEffect(() => {
    if (currentUser?.role === 'super_admin') void loadStaff();
  }, [currentUser?.role, loadStaff]);

  if (currentUser?.role !== 'super_admin') return null;

  const saveRole = async (member: StaffProfile) => {
    const selectedRole = roleDraft[member.id] || roleFromDb(member.peran);
    if (selectedRole === roleFromDb(member.peran)) return;
    setSavingId(member.id);
    setError('');
    setNotice('');
    try {
      const { error: rpcError } = await supabase.rpc('admin_ubah_peran_staf', {
        p_uid: member.id,
        p_peran: selectedRole,
      });
      if (rpcError) throw rpcError;
      setNotice('Peran ' + (member.teacher?.nama_lengkap || member.nama) + ' berhasil diperbarui. Hak akses berlaku setelah sesi diperbarui.');
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Peran staf gagal diperbarui.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-[#D5EADB] bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-br from-[#087F49] to-[#075B38] px-5 py-5 text-white sm:px-7">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15"><ShieldCheck size={22}/></span>
          <div><p className="text-[10px] font-bold uppercase tracking-widest text-emerald-100">Administrasi</p><h2 className="text-lg font-black">Pengaturan Peran Staf</h2></div>
        </div>
        <button type="button" onClick={() => void loadStaff()} disabled={loading} className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/20 disabled:opacity-60"><RefreshCw size={15}/>Muat ulang</button>
      </div>
      <div className="space-y-4 p-5 sm:p-7">
        <p className="text-sm leading-6 text-slate-600">Guru cukup login dengan akun sekolah. Administrator mengatur peran dan hak akses dari sini. Pengguna tidak dapat menaikkan peran akun sendiri.</p>
        {notice && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        {loading ? <div className="py-8 text-center text-sm text-slate-500">Memuat daftar staf…</div> : staff.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center"><Users className="mx-auto mb-2 text-slate-400" size={26}/><p className="text-sm font-semibold text-slate-600">Belum ada akun staf terdaftar</p><p className="mt-1 text-xs text-slate-400">Daftar staf muncul otomatis setelah login Google sekolah pertama kali.</p></div> : <div className="space-y-3">
          {staff.map(member => {
            const role = roleFromDb(member.peran);
            const name = member.teacher?.nama_lengkap || member.nama || member.teacher?.email || member.id;
            const isSelf = member.id === currentUser.uid;
            return <article key={member.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-bold text-slate-800">{name}</p><p className="mt-1 break-all text-xs text-slate-500">{member.teacher?.email || 'Email tidak tersedia'}</p><p className="mt-1 text-xs text-slate-400">{member.teacher?.jabatan || 'Jabatan belum dilengkapi'}{isSelf ? ' · Akun Anda' : ''}</p></div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">{role === 'super_admin' ? 'Administrator utama' : roles.find(item=>item.value===role)?.label || role}</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <label className="grid gap-1 text-xs font-semibold text-slate-600">Atur peran<select value={roleDraft[member.id] || role} disabled={isSelf || savingId === member.id} onChange={event => setRoleDraft(current => ({ ...current, [member.id]: event.target.value as UserRole }))} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold disabled:bg-slate-50 disabled:text-slate-400">{role === 'super_admin' && <option value='super_admin' disabled>Administrator utama (ditetapkan khusus)</option>}{roles.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                <button type="button" onClick={() => void saveRole(member)} disabled={isSelf || savingId === member.id || (roleDraft[member.id] || role) === role} className="self-end flex items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"><Save size={15}/>{savingId===member.id?'Menyimpan…':'Simpan Peran'}</button>
              </div>
              {isSelf && <p className="mt-2 text-[11px] text-amber-700">Peran administrator akun Anda dikunci untuk mencegah perubahan yang tidak disengaja.</p>}
            </article>;
          })}
        </div>}
      </div>
    </section>
  );
};
