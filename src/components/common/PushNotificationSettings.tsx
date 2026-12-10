import React from 'react';
import { Bell } from 'lucide-react';
import { enablePushNotifications } from '../../lib/pushNotifications';

export const PushNotificationSettings: React.FC = () => {
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [failed, setFailed] = React.useState(false);

  const activate = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      await enablePushNotifications();
      setMessage('Notifikasi pengumuman aktif pada perangkat ini.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Notifikasi belum dapat diaktifkan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#D5EADB] bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><Bell size={20}/></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-extrabold text-slate-800">Notifikasi Pengumuman</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">Aktifkan izin agar pengumuman baru tampil sebagai notifikasi di perangkat ini.</p>
        </div>
      </div>
      <button type="button" onClick={() => void activate()} disabled={busy} className="mt-4 rounded-xl bg-[#087F49] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#06683B] disabled:opacity-50">
        {busy ? 'Mengaktifkan…' : 'Aktifkan Notifikasi'}
      </button>
      {message && <p role={failed ? 'alert' : 'status'} className={'mt-3 text-xs leading-5 ' + (failed ? 'text-rose-600' : 'text-emerald-700')}>{message}</p>}
    </section>
  );
};
