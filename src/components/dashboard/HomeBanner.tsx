import React from 'react';
import { MobileSummary } from './MobileSummary';

// Memakai kelas page-banner agar model dan warnanya sama dengan banner judul setiap menu.
export function HomeBanner() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-5 sm:px-6 md:px-8">
      <section className="page-banner relative flex min-h-[156px] w-full flex-col justify-center px-4 py-6 text-white sm:min-h-[176px] sm:px-7">
        <div className="relative z-10">
          <p className="text-xs font-semibold text-white/90 sm:text-sm">Selamat Datang di</p>
          <h1 className="mt-1 whitespace-nowrap text-[clamp(15px,4.4vw,28px)] font-black leading-tight text-white">SIMPATIK SMP ISLAM AL-WASI'</h1>
          <p className="mt-3 whitespace-nowrap text-[clamp(9px,2.7vw,14px)] font-medium text-white/95">Sistem Informasi Manajemen Pembelajaran &amp; Asesmen</p>
          <p className="mt-1 text-[11px] font-medium text-white/85 sm:text-xs">Terpadu-Interaktif-Kolaboratif</p>
        </div>
      </section>
      <MobileSummary />
    </div>
  );
}
