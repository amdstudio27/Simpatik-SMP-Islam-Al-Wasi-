import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const field = 'w-full rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';

export function LoginPage() {
  const { loginWithEmailPassword, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    try {
      await loginWithEmailPassword(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal. Periksa email dan password, lalu coba kembali.');
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-5 py-8">
      <div className="grid w-full max-w-sm items-center gap-6 lg:max-w-5xl lg:grid-cols-2 lg:gap-14">
        <section className="text-center">
          <img src={asset('logo-alwasi.png')} alt="Logo SMP Islam Al-Wasi’" className="mx-auto h-36 w-36 object-contain" />
          <p className="mt-4 text-2xl font-black text-[#087F49]">Selamat Datang Guru Hebat</p>
          <img src={asset('images/file_00000000eb048211946c4f7244fe33ac.png')} alt="" className="mx-auto mt-3 w-full max-w-xs object-contain lg:max-w-md" />
          <h1 className="mt-3 text-lg font-black uppercase leading-snug text-[#087F49]">SIMPATIK SMP ISLAM AL-WASI'</h1>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-600 lg:max-w-md">Sistem Informasi Manajemen Pembelajaran dan Asesmen yang Terpadu, Interaktif dan Kolaboratif</p>
        </section>

        <section className="w-full lg:max-w-sm lg:justify-self-center">
          <form onSubmit={submit} className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-emerald-950">Email Sekolah</span>
              <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@smpialwasi-maros.sch.id" className={field} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-emerald-950">Password</span>
              <span className="relative block">
                <input type={visible ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Masukkan password" className={`${field} pr-12`} />
                <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Sembunyikan password' : 'Lihat password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500">
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">{error}</p>}
            <button type="submit" disabled={loading} className="w-full rounded-2xl bg-[#087F49] px-5 py-3.5 text-sm font-extrabold text-white disabled:opacity-60">
              {loading ? 'SIMPATIK sedang dipersiapkan…' : 'LOGIN'}
            </button>
          </form>
          <p className="mt-4 text-center text-[11px] text-slate-500">Akun staf dibuat oleh administrator sekolah.</p>
        </section>
      </div>
    </main>
  );
}
