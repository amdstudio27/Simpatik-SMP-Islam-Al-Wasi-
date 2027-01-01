import React from 'react';
import {
  ArrowLeft, CheckCircle2, ChevronRight, GraduationCap, LockKeyhole, Plus, Users, X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

type Student = {
  id: number;
  nama: string;
  nis: string | null;
  nisn: string | null;
  kelas?: { nama: string } | null;
};

type IlsItem = { item_key: string; level: number; label: string; urutan: number };
type Checklist = Record<string, boolean>;
type ProgressRow = {
  siswa_id: number;
  level: number;
  tahun_ajaran_id: number;
  semester: 'Ganjil' | 'Genap';
  checklist: Checklist;
  updated_at: string;
  tahun_ajaran?: { nama: string } | null;
};

const LEVELS = [
  { level: 1, title: 'Bacaan Sholat', period: 'Kelas VII · Semester 1' },
  { level: 2, title: 'Taharah dan Doa Harian Dasar', period: 'Kelas VII · Semester 2' },
  { level: 3, title: 'Sholat Sunnah', period: 'Kelas VIII · Semester 1' },
  { level: 4, title: 'Zikir dan Doa Harian', period: 'Kelas VIII · Semester 2' },
  { level: 5, title: 'Sholat Jenazah dan Sholat Khusus', period: 'Kelas IX · Semester 1' },
  { level: 6, title: 'Doa Harian Lanjutan', period: 'Kelas IX · Semester 2' },
] as const;

const emptyChecklist = (): Checklist => ({});

function semesterNow(): 'Ganjil' | 'Genap' {
  return new Date().getMonth() >= 6 ? 'Ganjil' : 'Genap';
}

function isLevelComplete(level: number, items: IlsItem[], rows: ProgressRow[]): boolean {
  const keys = items.filter(item => item.level === level).map(item => item.item_key);
  return keys.length > 0 && rows.some(row =>
    row.level === level && keys.every(key => row.checklist?.[key] === true),
  );
}

function checklistForLevel(
  level: number,
  rows: ProgressRow[],
  yearId: number,
  semester: 'Ganjil' | 'Genap',
): Checklist {
  const attempts = rows.filter(row => row.level === level);
  const current = attempts.find(row => row.tahun_ajaran_id === yearId && row.semester === semester);
  if (current) return current.checklist || emptyChecklist();
  const latest = [...attempts].sort((a, b) =>
    new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  )[0];
  return latest?.checklist || emptyChecklist();
}

export const GuruWaliPage: React.FC = () => {
  const { currentUser } = useAuth();
  const [students, setStudents] = React.useState<Student[]>([]);
  const [availableStudents, setAvailableStudents] = React.useState<Student[]>([]);
  const [items, setItems] = React.useState<IlsItem[]>([]);
  const [progress, setProgress] = React.useState<Record<number, ProgressRow[]>>({});
  const [selected, setSelected] = React.useState<Student | null>(null);
  const [yearId, setYearId] = React.useState<number | null>(null);
  const [yearName, setYearName] = React.useState('');
  const [semester] = React.useState<'Ganjil' | 'Genap'>(semesterNow);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [showAdd, setShowAdd] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    setError('');

    const [assignmentResult, yearResult, itemResult] = await Promise.all([
      supabase.from('guru_wali_siswa').select('siswa_id,guru_id').order('siswa_id'),
      supabase.from('tahun_ajaran').select('id,nama').eq('aktif', true).order('mulai', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('guru_wali_ils_item').select('item_key,level,label,urutan').order('level').order('urutan'),
    ]);

    const initialError = assignmentResult.error || yearResult.error || itemResult.error;
    if (initialError) {
      setError(initialError.message);
      setLoading(false);
      return;
    }
    if (!yearResult.data) {
      setError('Tahun ajaran aktif belum ditetapkan.');
      setLoading(false);
      return;
    }

    const assignedIds = (assignmentResult.data || []).map(row => Number(row.siswa_id));
    const myAssignedIds = (assignmentResult.data || [])
      .filter(row => row.guru_id === currentUser.uid)
      .map(row => Number(row.siswa_id));
    const [studentResult, progressResult] = await Promise.all([
      supabase.from('siswa').select('id,nama,nis,nisn,kelas:kelas(nama)').eq('is_aktif', true).order('nama'),
      myAssignedIds.length
        ? supabase.from('setoran_guru_wali_level')
          .select('siswa_id,level,tahun_ajaran_id,semester,checklist,updated_at,tahun_ajaran(nama)')
          .in('siswa_id', myAssignedIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const loadError = studentResult.error || progressResult.error;
    if (loadError) {
      setError(loadError.message);
      setLoading(false);
      return;
    }

    const assignedSet = new Set(assignedIds);
    const myAssignedSet = new Set(myAssignedIds);
    setStudents(((studentResult.data || []) as unknown as Student[]).filter(student => myAssignedSet.has(student.id)));
    setAvailableStudents(((studentResult.data || []) as unknown as Student[]).filter(student => !assignedSet.has(student.id)));
    setItems((itemResult.data || []) as IlsItem[]);
    setYearId(Number(yearResult.data.id));
    setYearName(String(yearResult.data.nama));

    const nextProgress: Record<number, ProgressRow[]> = {};
    (progressResult.data || []).forEach((row: ProgressRow) => {
      const studentId = Number(row.siswa_id);
      if (!nextProgress[studentId]) nextProgress[studentId] = [];
      nextProgress[studentId].push(row);
    });
    setProgress(nextProgress);
    setLoading(false);
  }, [currentUser?.uid]);

  React.useEffect(() => { void load(); }, [load]);

  const addStudent = async (student: Student) => {
    if (!currentUser?.uid) return;
    setAdding(true);
    setError('');
    const { error: insertError } = await supabase.from('guru_wali_siswa').insert({
      siswa_id: student.id,
      guru_id: currentUser.uid,
    });
    if (insertError) {
      setError(insertError.code === '23505'
        ? 'Siswa sudah ditugaskan kepada Guru Wali lain.'
        : insertError.message);
    } else {
      setShowAdd(false);
      setSearch('');
      await load();
    }
    setAdding(false);
  };

  const toggle = async (student: Student, level: number, itemKey: string, value: boolean) => {
    if (yearId === null || !currentUser?.uid) return;
    const previousRows = progress[student.id] || [];
    const nextChecklist = {
      ...checklistForLevel(level, previousRows, yearId, semester),
      [itemKey]: value,
    };
    const oldRow = previousRows.find(row =>
      row.level === level && row.tahun_ajaran_id === yearId && row.semester === semester,
    );
    const optimisticRow: ProgressRow = {
      siswa_id: student.id,
      level,
      tahun_ajaran_id: yearId,
      semester,
      checklist: nextChecklist,
      updated_at: new Date().toISOString(),
      tahun_ajaran: { nama: yearName },
    };
    setProgress(old => ({
      ...old,
      [student.id]: [
        ...(old[student.id] || []).filter(row =>
          !(row.level === level && row.tahun_ajaran_id === yearId && row.semester === semester),
        ),
        optimisticRow,
      ],
    }));
    setSaving(true);
    setError('');

    const { error: saveError } = await supabase.from('setoran_guru_wali_level').upsert({
      siswa_id: student.id,
      level,
      tahun_ajaran_id: yearId,
      semester,
      checklist: nextChecklist,
      updated_by: currentUser.uid,
    }, { onConflict: 'siswa_id,level,tahun_ajaran_id,semester' });

    if (saveError) {
      setProgress(old => ({
        ...old,
        [student.id]: oldRow
          ? [...(old[student.id] || []).filter(row =>
            !(row.level === level && row.tahun_ajaran_id === yearId && row.semester === semester),
          ), ...previousRows.filter(row =>
            row.level === level && row.tahun_ajaran_id === yearId && row.semester === semester,
          )]
          : previousRows,
      }));
      setError(saveError.message);
    }
    setSaving(false);
  };

  if (loading) return <div className="py-16 text-center text-sm text-slate-500">Memuat siswa bimbingan…</div>;

  const canAddStudents = ['super_admin', 'guru', 'wali_kelas'].includes(currentUser?.role || '');
  const filteredAvailable = availableStudents.filter(student =>
    student.nama.toLowerCase().includes(search.toLowerCase()) ||
    (student.nis || '').toLowerCase().includes(search.toLowerCase()),
  );

  if (selected) {
    const rows = progress[selected.id] || [];
    const activeLevel = LEVELS.find(level => !isLevelComplete(level.level, items, rows))?.level || 7;
    const activeDefinition = LEVELS.find(level => level.level === activeLevel);
    const activeItems = items.filter(item => item.level === activeLevel);
    const checklist = activeDefinition && yearId !== null
      ? checklistForLevel(activeLevel, rows, yearId, semester)
      : emptyChecklist();
    const completedCount = activeItems.filter(item => checklist[item.item_key] === true).length;
    const totalCount = activeItems.length;

    return <section className="mx-auto max-w-3xl space-y-4">
      <button type="button" onClick={() => setSelected(null)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600"><ArrowLeft size={17}/>Kembali ke daftar</button>
      <div className="rounded-2xl border border-[#D5EADB] bg-white p-5 shadow-sm">
        <p className="text-xs font-bold text-[#087F49]">PROGRES ILS GURU WALI</p>
        <h2 className="mt-1 text-xl font-black text-slate-900">{selected.nama}</h2>
        <p className="mt-1 text-xs text-slate-500">{selected.kelas?.nama || 'Kelas belum ditentukan'} · NIS {selected.nis || '—'}</p>
        <p className="mt-2 text-xs font-semibold text-slate-500">{yearName} · Semester {semester}</p>

        <div className="mt-5 space-y-2">
          {LEVELS.map(level => {
            const done = isLevelComplete(level.level, items, rows);
            const isCurrent = level.level === activeLevel;
            const locked = level.level > activeLevel;
            const levelItems = items.filter(item => item.level === level.level);
            const latest = [...rows].filter(row => row.level === level.level)
              .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0];
            const levelChecklist = isCurrent && yearId !== null
              ? checklistForLevel(level.level, rows, yearId, semester)
              : latest?.checklist || {};
            const checked = levelItems.filter(item => levelChecklist[item.item_key] === true).length;
            return <div key={level.level} className={`rounded-xl border p-3 ${done ? 'border-emerald-200 bg-emerald-50/60' : isCurrent ? 'border-[#A8D7BA] bg-[#F6FBF7]' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                {done ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600"/> : locked ? <LockKeyhole size={18} className="shrink-0 text-slate-400"/> : <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#087F49] text-[10px] font-bold text-white">{level.level}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-slate-800">Level {level.level} · {level.title}</span>
                  <span className="block text-[11px] text-slate-500">{level.period}</span>
                </span>
                <span className="text-xs font-semibold text-slate-500">{done ? 'Selesai' : locked ? 'Terkunci' : `${checked}/${levelItems.length}`}</span>
              </div>
            </div>;
          })}
        </div>

        {activeDefinition && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-slate-900">Level {activeLevel} · {activeDefinition.title}</h3>
              <span className="text-xs font-semibold tabular-nums text-slate-500">{completedCount}/{totalCount}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {activeItems.map(item => (
                <label key={item.item_key} className="flex cursor-pointer items-center gap-3 py-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-emerald-600"
                    checked={checklist[item.item_key] === true}
                    disabled={saving}
                    onChange={event => void toggle(selected, activeLevel, item.item_key, event.target.checked)}
                  />
                  <span className="flex-1 text-sm font-medium text-slate-800">{item.label}</span>
                </label>
              ))}
            </div>
            {saving && <p className="mt-2 text-xs text-slate-400">Menyimpan perubahan…</p>}
          </div>
        )}
        {!activeDefinition && <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">Seluruh enam level ILS telah diselesaikan.</p>}
        {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      </div>
    </section>;
  }

  return <section className="mx-auto max-w-3xl space-y-4">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#087F49]">PENDAMPINGAN SISWA</p>
        <h2 className="mt-1 text-2xl font-black text-slate-900">Guru Wali</h2>
        <p className="mt-1 text-sm text-slate-500">Daftar siswa yang menjadi tanggung jawab Anda.</p>
      </div>
      {canAddStudents && <button type="button" onClick={() => setShowAdd(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#087F49] px-3 py-2.5 text-xs font-bold text-white shadow-sm"><Plus size={16}/>Tambah Siswa</button>}
    </div>
    <div className="rounded-2xl border border-[#D5EADB] bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-500"><Users size={16}/>{students.length} siswa ditugaskan</div>
      <div className="divide-y divide-slate-100">
        {students.map(student => {
          const rows = progress[student.id] || [];
          const done = LEVELS.filter(level => isLevelComplete(level.level, items, rows)).length;
          const activeLevel = LEVELS.find(level => !isLevelComplete(level.level, items, rows))?.level || 6;
          return <button key={student.id} type="button" onClick={() => setSelected(student)} className="flex w-full items-center gap-3 py-3 text-left">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><GraduationCap size={19}/></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-800">{student.nama}</span>
              <span className="text-xs text-slate-500">{done}/6 level selesai · Level {activeLevel}</span>
            </span>
            <ChevronRight size={18} className="text-slate-400"/>
          </button>;
        })}
        {!students.length && <p className="py-8 text-center text-sm text-slate-500">Belum ada siswa yang ditugaskan kepada Anda.</p>}
      </div>
    </div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}

    {showAdd && (
      <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="add-guru-wali-title">
        <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <h3 id="add-guru-wali-title" className="text-lg font-extrabold text-slate-900">Tambah Siswa</h3>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg p-2 text-slate-500" aria-label="Tutup"><X size={18}/></button>
          </div>
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Cari nama atau NIS siswa" className="mt-4 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"/>
          <div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto">
            {filteredAvailable.map(student => (
              <div key={student.id} className="flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800">{student.nama}</span>
                  <span className="text-xs text-slate-500">{student.kelas?.nama || 'Kelas belum ditentukan'} · NIS {student.nis || '—'}</span>
                </span>
                <button type="button" disabled={adding} onClick={() => void addStudent(student)} className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-700 disabled:opacity-50">{adding ? 'Menambahkan…' : 'Tambah'}</button>
              </div>
            ))}
            {!filteredAvailable.length && <p className="py-8 text-center text-sm text-slate-500">Tidak ada siswa yang tersedia.</p>}
          </div>
        </div>
      </div>
    )}
  </section>;
};
