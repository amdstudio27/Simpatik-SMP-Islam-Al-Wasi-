import React from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { unduhArsipSemester } from '../../lib/arsipSemester';

export const UnduhArsip: React.FC<{ history: any; tahun: string }> = ({ history, tahun }) => {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const download = async () => {
    setBusy(true); setError('');
    try { await unduhArsipSemester(history, tahun); }
    catch (e: any) { setError(e?.message || 'Arsip gagal dibuat.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="w-full">
      <button type="button" disabled={busy} onClick={() => void download()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F49] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
        {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />}
        {busy ? 'Menyiapkan arsip…' : 'Unduh Arsip ZIP'}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
    </div>
  );
};
