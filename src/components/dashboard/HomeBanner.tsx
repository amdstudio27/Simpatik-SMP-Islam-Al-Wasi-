import React, { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { supabase } from '../../lib/supabase';

export function HomeBanner() {
  const { currentUser } = useAuth();
  const { settings } = useData();
  const [news, setNews] = useState('');

  useEffect(() => {
    void supabase.from('pengumuman').select('judul').eq('status', 'terbit')
      .lte('diterbitkan_pada', new Date().toISOString())
      .order('diterbitkan_pada', { ascending: false }).limit(1)
      .then(({ data }) => setNews(String(data?.[0]?.judul || '')));
  }, []);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 11 ? 'pagi' : hour < 15 ? 'siang' : hour < 18 ? 'sore' : 'malam';
  const name = currentUser?.nickname || currentUser?.fullName || currentUser?.displayName || 'Guru Hebat';
  const today = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <section className="mx-auto max-w-[1240px] px-4 pt-4 sm:px-6 md:px-8">
      <div className="rounded-3xl bg-gradient-to-br from-[#087F49] to-[#075B3A] p-5 text-white shadow-lg">
        <h1 className="text-lg font-extrabold leading-snug">Selamat {greeting}, {name} 👋</h1>
        <p className="mt-1 text-xs text-white/80">{today} · TA {settings.activeAcademicYear} {settings.activeSemester}</p>
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-white/15 px-3 py-2.5 text-xs font-semibold">
          <Megaphone size={16} className="shrink-0" />
          <span>{news || 'Qurani, Ramah Anak dan Berkarakter'}</span>
        </p>
      </div>
    </section>
  );
}
