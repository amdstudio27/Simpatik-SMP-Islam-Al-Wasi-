import React from 'react';
import {
  ArrowLeft, CheckCircle2, ChevronRight, GraduationCap, LockKeyhole, Plus, Users, X, Trash2, UserRoundMinus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../components/common/DialogProvider';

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
  const { askConfirm } = useDialog();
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
  const [releasingStudentId, setReleasingStudentId] = React.useState<number | null>(null);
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
          .select('siswa_id,level,tahun_ajaran_id,semester,checklist,updated_at')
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

  const releaseStudent = async (student: Student) => {
    if (!currentUser?.uid) return;
    const confirmed = await askConfirm(
      `Lepaskan ${student.nama} dari daftar Guru Wali Anda? Riwayat checklist enam level ILS tetap tersimpan dan tidak dihapus.`,
      { danger: true },
    );
    if (!confirmed) return;

    setReleasingStudentId(student.id);
    setError('');
    const { data, error: releaseError } = await supabase
      .from('guru_wali_siswa')
      .delete()
      .eq('siswa_id', student.id)
      .eq('guru_id', currentUser.uid)
      .select('siswa_id')
      .maybeSingle();

    if (releaseError || !data) {
      setError(releaseError?.message || 'Penugasan tidak ditemukan atau tidak dapat dilepaskan.');
    } else {
      if (selected?.id === student.id) setSelected(null);
      await load();
    }
    setReleasingStudentId(null);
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
          return <div key={student.id} className="flex items-center gap-2 py-3">
            <button type="button" onClick={() => setSelected(student)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-emerald-50/70">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E3F7EC] to-[#CBEBD8] text-[#076B3A] shadow-inner"><GraduationCap size={20}/></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">{student.nama}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{student.kelas?.nama || 'Kelas belum ditentukan'} · {done}/6 level selesai · Level {activeLevel}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-slate-400"/>
            </button>
            <button type="button" onClick={() => void releaseStudent(student)} disabled={releasingStudentId !== null} aria-label={`Lepaskan ${student.nama}`} title="Lepaskan siswa" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-100 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-40">
              {releasingStudentId === student.id ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-rose-300 border-t-rose-600"/> : <UserRoundMinus size={17}/>}
            </button>
          </div>;
        })}
        {!students.length && <p className="py-8 text-center text-sm text-slate-500">Belum ada siswa yang ditugaskan kepada Anda.</p>}
      </div>
    </div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}

    {showAdd && (
      <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="add-guru-wali-title">
        <div className="flex max-h-[min(84vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-[26px] border border-emerald-100 bg-white shadow-[0_28px_80px_-24px_rgba(5,80,44,.55)]">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#064D2C] via-[#087F49] to-[#17A262] px-5 pb-5 pt-5 text-white">
            <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full border-[22px] border-white/10"/>
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-inner"><Users size={22}/></span>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-emerald-100">PENDAMPINGAN SISWA</p>
                  <h3 id="add-guru-wali-title" className="mt-1 text-xl font-black">Tambah Siswa</h3>
                  <p className="mt-1 text-xs text-emerald-50/90">Pilih siswa yang akan menjadi tanggung jawab Anda.</p>
                </div>
              </div>
              <button type="button" onClick={() => { setShowAdd(false); setSearch(''); }} className="rounded-xl border border-white/20 bg-white/10 p-2 text-white transition-colors hover:bg-white/20" aria-label="Tutup"><X size={18}/></button>
            </div>
            <div className="relative mt-4 flex items-center justify-between rounded-xl border border-white/15 bg-white/10 px-3 py-2.5">
              <span className="text-xs font-semibold text-white/90">Siswa belum memiliki Guru Wali</span>
              <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-black text-[#076B3A]">{availableStudents.length} tersedia</span>
            </div>
          </div>
          <div className="border-b border-slate-100 bg-white p-4">
            <div className="relative">
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Cari nama atau NIS siswa…" autoFocus className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-4 pr-4 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-50"/>
            </div>
            <p className="mt-2 px-1 text-[11px] text-slate-400">Siswa yang sudah ditugaskan kepada Guru Wali lain tidak ditampilkan.</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#F7FAF8] p-3">
            {filteredAvailable.map(student => (
              <div key={student.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-emerald-900/5 bg-white p-3 shadow-[0_2px_8px_rgba(15,60,35,.04)]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 to-emerald-100 text-[#087F49]"><GraduationCap size={20}/></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-slate-800">{student.nama}</span>
                  <span className="mt-1 block truncate text-xs text-slate-500">{student.kelas?.nama || 'Kelas belum ditentukan'} · NIS {student.nis || '—'}</span>
                </span>
                <button type="button" disabled={adding} onClick={() => void addStudent(student)} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#076B3A] to-[#0B9656] px-3 text-xs font-extrabold text-white shadow-md shadow-emerald-900/15 transition hover:brightness-105 disabled:opacity-50">
                  <Plus size={15}/>{adding ? 'Memproses' : 'Tambah'}
                </button>
              </div>
            ))}
            {!filteredAvailable.length && <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-10 text-center"><Users size={25} className="mx-auto text-slate-300"/><p className="mt-3 text-sm font-bold text-slate-600">Tidak ada siswa tersedia</p><p className="mt-1 text-xs text-slate-400">{search ? 'Coba kata pencarian lain.' : 'Semua siswa aktif sudah memiliki Guru Wali.'}</p></div>}
          </div>
          {error && <p role="alert" className="border-t border-rose-100 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">{error}</p>}
          <div className="border-t border-slate-100 bg-white px-4 py-3 text-right"><button type="button" onClick={() => { setShowAdd(false); setSearch(''); }} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100">Tutup</button></div>
        </div>
      </div>
    )}
  </section>;
};
