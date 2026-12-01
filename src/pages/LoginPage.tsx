import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { loginWithEmailPassword, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <main className="simpatik-login-shine relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F0FBF4] px-5 py-10">
      <style>{`
        @keyframes simpatik-login-light-sweep {
          0% { transform: translateX(-180%) skewX(-18deg); }
          5% { transform: translateX(420%) skewX(-18deg); }
          100% { transform: translateX(420%) skewX(-18deg); }
        }
        .simpatik-login-sweep {
          animation: simpatik-login-light-sweep 30s linear infinite;
          will-change: transform;
        }
        @media (prefers-reduced-motion: reduce) {
          .simpatik-login-sweep { animation: none; }
        }
      `}</style>
      <div aria-hidden="true" className="simpatik-login-sweep pointer-events-none absolute -left-1/3 top-[-20%] z-0 h-[140%] w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent blur-xl" />
      <section className="relative z-10 w-full max-w-md px-2 py-6 text-center sm:px-6">
        <div className="mx-auto mb-5 flex h-52 w-52 items-center justify-center sm:h-60 sm:w-60">
          <img src={`${import.meta.env.BASE_URL}logo-alwasi.png`} alt="Logo SMP Islam Al-Wasi’" className="h-full w-full object-contain" />
        </div>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-emerald-700">SMP Islam Al-Wasi’</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">SIMPATIK</h1>
        <div className="mx-auto mt-3 h-1 w-12 rounded-full bg-emerald-500" />
        <p className="mt-4 text-sm font-extrabold tracking-wide text-[#087F49]">Selamat Datang Guru Hebat</p>
        <p className="mx-auto mt-3 max-w-xs text-sm leading-6 text-slate-600">Masuk menggunakan email dan password akun staf sekolah yang telah didaftarkan administrator.</p>
        <form onSubmit={submit} className="mt-7 space-y-3 text-left">
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-emerald-950">Email Sekolah</span>
            <input
              type="email"
              autoComplete="username"
              inputMode="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="nama@smpialwasi-maros.sch.id"
              className="w-full rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-emerald-950">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder="Masukkan password"
              className="w-full rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#087F49] to-[#0B9654] px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'SIMPATIK sedang dipersiapkan…' : 'LOGIN'}
          </button>
        </form>
        <div className="mt-5">
          <p className="text-xs font-extrabold text-emerald-950">Akun yang diizinkan</p>
          <p className="mt-1 text-xs font-medium text-emerald-800">@smpialwasi-maros.sch.id</p>
          <p className="mt-2 text-[11px] text-slate-500">Akun staf dibuat dan dikelola oleh administrator. Pendaftaran mandiri tidak tersedia.</p>
        </div>
        <p className="mt-6 text-[10px] font-medium tracking-wide text-slate-500">Qurani, Ramah Anak dan Berkarakter</p>
      </section>
    </main>
  );
}
