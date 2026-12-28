import React, { useEffect, useState } from 'react';

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export function SplashScreen() {
  const [show, setShow] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setShow(false), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!show) return null;

  return (
    <div role="status" aria-label="Memuat SIMPATIK" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 overflow-auto bg-white px-5 py-8 text-center print:hidden">
      <img src={asset('logo-alwasi.png')} alt="Logo SMP Islam Al-Wasi’" className="h-24 w-24 object-contain" />
      <img src={asset('images/file_00000000eb048211946c4f7244fe33ac.png')} alt="" className="w-full max-w-xs object-contain" />
      <div className="text-[#087F49]">
        <p className="text-xl font-bold">Selamat datang ✨</p>
        <h1 className="mt-1 text-[22px] font-black leading-tight">Simpatik SMP Islam Al-Wasi'</h1>
      </div>
      <div>
        <p className="text-xs font-semibold text-slate-700">Sistem Informasi Manajemen, Pembelajaran dan Asesmen</p>
        <p className="mt-1 text-xs text-slate-500">Terpadu, Interaktif &amp; Kolaboratif</p>
      </div>
    </div>
  );
}
