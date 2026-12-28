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
    <div role="status" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 overflow-auto bg-white px-5 py-8 text-center print:hidden">
      <img src={asset('logo-alwasi.png')} alt="Logo SMP Islam Al-Wasi’" className="h-36 w-36 object-contain" />
      <h1 className="text-lg font-black uppercase leading-snug text-[#087F49]">SIMPATIK SMP ISLAM AL-WASI'</h1>
      <img src={asset('images/file_00000000eb048211946c4f7244fe33ac.png')} alt="" className="w-full max-w-xs object-contain" />
      <p className="text-sm font-semibold text-slate-600">Menyiapkan Ruang Kerja</p>
    </div>
  );
}
