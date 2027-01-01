import React, { useState } from 'react';
import { Database, ShieldCheck } from 'lucide-react';
import { useData } from '../context/DataContext';

export const SimulationModePage: React.FC = () => {
  const { simulationMode, simulationError, setSimulationMode } = useData();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleMode = async () => {
    setSaving(true);
    setError('');
    try {
      await setSimulationMode(simulationError ? false : !simulationMode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Mode Simulasi gagal diperbarui.');
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-2xl rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <Database size={21} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-extrabold text-slate-900">Mode Simulasi</h1>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Ruang latihan bersama untuk transaksi akademik. Semua akun dapat melihat dan melanjutkan data simulasi yang sama.
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
        <div>
          <p className="text-sm font-bold text-slate-900">Status Mode Simulasi</p>
          <p className={`mt-1 text-xs font-semibold ${simulationMode ? 'text-emerald-700' : 'text-slate-500'}`}>
            {simulationMode ? 'AKTIF — menggunakan data simulasi' : 'NONAKTIF — menggunakan data produksi'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={simulationMode}
          aria-label={simulationError ? 'Nonaktifkan Mode Simulasi dan kembali ke data produksi' : 'Aktifkan Mode Simulasi'}
          disabled={saving}
          onClick={() => void toggleMode()}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${simulationMode ? 'bg-emerald-600' : 'bg-slate-300'}`}
        >
          <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${simulationMode ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      </div>

      {simulationError && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">{simulationError} Gunakan sakelar untuk menyimpan status nonaktif dan kembali ke data produksi.</p>}

      <div className="mt-4 rounded-xl bg-emerald-50/70 p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
          <ShieldCheck size={17} /> Pemisahan data
        </div>
        <ul className="mt-2 space-y-1.5 text-xs leading-5 text-emerald-950/80">
          <li>• Presensi, jurnal, penilaian, jadwal, guru wali, dan data rapor memakai penyimpanan simulasi saat mode aktif.</li>
          <li>• Data siswa, guru, kelas, mata pelajaran, dan pengaturan sekolah tetap dibaca dari data produksi.</li>
          <li>• Data simulasi tersimpan bersama meskipun mode dimatikan, dan tidak otomatis disalin ke produksi.</li>
        </ul>
      </div>

      {saving && <p className="mt-3 text-xs font-medium text-slate-500">Menyimpan pengaturan dan memuat ulang ruang kerja…</p>}
      {error && <p role="alert" className="mt-3 text-xs font-semibold text-rose-600">{error}</p>}
    </section>
  );
};
