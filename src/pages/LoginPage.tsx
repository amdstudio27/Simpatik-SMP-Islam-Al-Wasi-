import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './login-splash.css';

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
    <main className="lp">
      <header className="lp-hero">
        <img src={`${import.meta.env.BASE_URL}logo-alwasi.png`} alt="Logo SMP Islam Al-Wasi’" className="lp-logo" />
        <h1>SIMPATIK</h1>
        <p>SMP Islam Al-Wasi’</p>
        <p className="lp-long">Sistem Informasi Manajemen Pembelajaran &amp; Asesmen<br />Terpadu-Interaktif-Kolaboratif</p>
      </header>
      <section className="lp-sheet">
        <h2>Selamat datang, Guru Hebat</h2>
        <form onSubmit={submit}>
          <label className="lp-field">
            Email sekolah
            <span className="lp-box">
              <Mail size={18} />
              <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@smpialwasi-maros.sch.id" />
            </span>
          </label>
          <label className="lp-field">
            Password
            <span className="lp-box">
              <Lock size={18} />
              <input type={visible ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Masukkan password" />
              <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Sembunyikan password' : 'Lihat password'}>
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-3 py-2.5 text-xs text-rose-700">{error}</p>}
          <button type="submit" disabled={loading} className="lp-btn">{loading ? 'Sedang masuk…' : 'Masuk'}</button>
        </form>
        <p className="lp-note">Akun staf dibuat oleh administrator sekolah.</p>
      </section>
    </main>
  );
}
