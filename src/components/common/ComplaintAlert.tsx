import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

const INTERVAL_MS = 30000;

// Pop up untuk super admin saat ada pengaduan berstatus "baru".
export const ComplaintAlert: React.FC = () => {
  const { currentUser } = useAuth();
  const allowed = currentUser?.role === 'super_admin';
  const storageKey = `simpatik-pengaduan-dilihat-${currentUser?.uid || ''}`;
  const [newIds, setNewIds] = React.useState<number[]>([]);
  const seen = React.useRef<Set<number>>(new Set());

  React.useEffect(() => {
    if (!allowed) return;
    try { seen.current = new Set(JSON.parse(window.localStorage.getItem(storageKey) || '[]')); }
    catch { seen.current = new Set(); }

    let active = true;
    const check = async () => {
      const { data, error } = await supabase.from('pengaduan_admin').select('id').eq('status', 'baru');
      if (!active || error) return;
      setNewIds((data || []).map(r => r.id as number).filter(id => !seen.current.has(id)));
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };

    void check();
    const timer = window.setInterval(onVisible, INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [allowed, storageKey]);

  if (!allowed || !newIds.length) return null;

  const dismiss = () => {
    newIds.forEach(id => seen.current.add(id));
    try { window.localStorage.setItem(storageKey, JSON.stringify([...seen.current])); }
    catch { /* penyimpanan bisa tidak tersedia */ }
    setNewIds([]);
  };

  const open = () => {
    dismiss();
    const url = new URL(window.location.href);
    if (url.searchParams.get('page') === 'complaints') { window.location.reload(); return; }
    url.searchParams.set('page', 'complaints');
    const depth = (window.history.state?.simpatikDepth ?? 0) + 1;
    window.history.pushState({ simpatikTab: 'complaints', simpatikRoot: false, simpatikDepth: depth }, '', url);
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
  };

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-950/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="complaint-alert-title">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h2 id="complaint-alert-title" className="text-base font-bold text-slate-900">{newIds.length} Laporan Pengaduan baru masuk</h2>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={dismiss} className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-600">Abaikan</button>
          <button type="button" onClick={open} className="rounded-xl bg-[#087F49] px-3 py-2.5 text-xs font-bold text-white">Lihat</button>
        </div>
      </div>
    </div>
  );
};
