import React from 'react';
import { ArrowLeft, CheckCircle2, ChevronRight, GraduationCap, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

type Student = { id: number; nama: string; nis: string | null; nisn: string | null; kelas?: { nama: string } | null };
type Checklist = { bacaan_sholat: boolean; bacaan_wudhu: boolean; bacaan_tayammum: boolean; bacaan_mandi_wajib: boolean };
const checks: { key: keyof Checklist; label: string }[] = [
  { key: 'bacaan_sholat', label: 'Bacaan Sholat' },
  { key: 'bacaan_wudhu', label: 'Bacaan Wudhu' },
  { key: 'bacaan_tayammum', label: 'Bacaan Tayammum' },
  { key: 'bacaan_mandi_wajib', label: 'Bacaan Mandi Wajib' },
];

export const GuruWaliPage: React.FC = () => {
  const { currentUser } = useAuth();
  const [students, setStudents] = React.useState<Student[]>([]);
  const [progress, setProgress] = React.useState<Record<number, Checklist>>({});
  const [selected, setSelected] = React.useState<Student | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoading(true); setError('');
    const { data: assigned, error: assignmentError } = await supabase.from('guru_wali_siswa').select('siswa_id').eq('guru_id', currentUser.uid);
    if (assignmentError) { setError(assignmentError.message); setLoading(false); return; }
    const ids = (assigned || []).map(row => Number(row.siswa_id));
    if (!ids.length) { setStudents([]); setProgress({}); setLoading(false); return; }
    const [studentResult, checklistResult] = await Promise.all([
      supabase.from('siswa').select('id,nama,nis,nisn,kelas:kelas(nama)').in('id', ids).eq('is_aktif', true).order('nama'),
      supabase.from('setoran_guru_wali').select('siswa_id,bacaan_sholat,bacaan_wudhu,bacaan_tayammum,bacaan_mandi_wajib').in('siswa_id', ids),
    ]);
    const failed = studentResult.error || checklistResult.error;
    if (failed) { setError(failed.message); setLoading(false); return; }
    const next: Record<number, Checklist> = {};
    (checklistResult.data || []).forEach(row => {
      next[Number(row.siswa_id)] = {
        bacaan_sholat: Boolean(row.bacaan_sholat), bacaan_wudhu: Boolean(row.bacaan_wudhu),
        bacaan_tayammum: Boolean(row.bacaan_tayammum), bacaan_mandi_wajib: Boolean(row.bacaan_mandi_wajib),
      };
    });
    setStudents((studentResult.data || []) as unknown as Student[]);
    setProgress(next);
    setLoading(false);
  }, [currentUser?.uid]);

  React.useEffect(() => { void load(); }, [load]);

  const toggle = async (student: Student, key: keyof Checklist, value: boolean) => {
    const previous = progress[student.id] || { bacaan_sholat: false, bacaan_wudhu: false, bacaan_tayammum: false, bacaan_mandi_wajib: false };
    const next = { ...previous, [key]: value };
    setProgress(old => ({ ...old, [student.id]: next }));
    setSaving(true); setError('');
    const { error: saveError } = await supabase.from('setoran_guru_wali').upsert({ siswa_id: student.id, ...next, updated_by: currentUser?.uid, updated_at: new Date().toISOString() }, { onConflict: 'siswa_id' });
    if (saveError) { setProgress(old => ({ ...old, [student.id]: previous })); setError(saveError.message); }
    setSaving(false);
  };

  if (loading) return <div className="py-16 text-center text-sm text-slate-500">Memuat siswa bimbingan…</div>;
  if (selected) {
    const data = progress[selected.id] || { bacaan_sholat: false, bacaan_wudhu: false, bacaan_tayammum: false, bacaan_mandi_wajib: false };
    const done = checks.filter(item => data[item.key]).length;
    return <section className="mx-auto max-w-3xl space-y-4">
      <button type="button" onClick={() => setSelected(null)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600"><ArrowLeft size={17}/>Kembali ke daftar</button>
      <div className="rounded-2xl border border-[#D5EADB] bg-white p-5 shadow-sm">
        <p className="text-xs font-bold text-[#087F49]">PROGRES GURU WALI · {done}/4 SELESAI</p>
        <h2 className="mt-1 text-xl font-black text-slate-900">{selected.nama}</h2>
        <p className="mt-1 text-xs text-slate-500">{selected.kelas?.nama || 'Kelas belum ditentukan'} · NIS {selected.nis || '—'}</p>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0B8F4D] transition-all" style={{ width: `${done / 4 * 100}%` }}/></div>
        <div className="mt-4 divide-y divide-slate-100">
          {checks.map(item => <label key={item.key} className="flex cursor-pointer items-center gap-3 py-4">
            <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={data[item.key]} disabled={saving} onChange={event => void toggle(selected, item.key, event.target.checked)}/>
            <span className="flex-1 text-sm font-semibold text-slate-800">{item.label}</span>
            {data[item.key] && <CheckCircle2 size={18} className="text-emerald-600"/>}
          </label>)}
        </div>
        {saving && <p className="mt-2 text-xs text-slate-400">Menyimpan perubahan…</p>}
        {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      </div>
    </section>;
  }

  return <section className="mx-auto max-w-3xl space-y-4">
    <div><p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#087F49]">PENDAMPINGAN SISWA</p><h2 className="mt-1 text-2xl font-black text-slate-900">Guru Wali</h2><p className="mt-1 text-sm text-slate-500">Daftar siswa yang menjadi tanggung jawab Anda.</p></div>
    <div className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-500"><Users size={16}/>{students.length} siswa ditugaskan</div>
      <div className="divide-y divide-slate-100">
        {students.map(student => { const data = progress[student.id] || { bacaan_sholat: false, bacaan_wudhu: false, bacaan_tayammum: false, bacaan_mandi_wajib: false }; const done = checks.filter(item => data[item.key]).length; return <button key={student.id} type="button" onClick={() => setSelected(student)} className="flex w-full items-center gap-3 py-3 text-left">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><GraduationCap size={19}/></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{student.nama}</span><span className="text-xs text-slate-500">{student.kelas?.nama || 'Kelas'} · {done}/4 ceklis selesai</span></span>
          <ChevronRight size={18} className="text-slate-400"/>
        </button>; })}
        {!students.length && <p className="py-8 text-center text-sm text-slate-500">Belum ada siswa yang ditugaskan kepada Anda.</p>}
      </div>
    </div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
  </section>;
};
