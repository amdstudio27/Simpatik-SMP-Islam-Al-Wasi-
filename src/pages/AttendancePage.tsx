import React, { useMemo, useState } from 'react';
import { MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { getClassLevel } from '../lib/classes';
import { AttendanceRecap } from '../components/attendance/AttendanceRecap';
import { AttendanceRecord, AttendanceStatus, Student } from '../types';
import { useDialog } from '../components/common/DialogProvider';

const OPTIONS: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpa'];
const ON: Record<AttendanceStatus, string> = {
  Hadir: 'bg-emerald-600 text-white border-emerald-600',
  Izin: 'bg-amber-500 text-white border-amber-500',
  Sakit: 'bg-blue-600 text-white border-blue-600',
  Alpa: 'bg-rose-600 text-white border-rose-600',
};
const field = 'w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]';
// Siswa Aktif di atas, siswa Tahfiz di bawah; masing-masing urut abjad.
const urut = (a: Student, b: Student) => Number(Boolean(a.isTahfiz)) - Number(Boolean(b.isTahfiz)) || a.name.localeCompare(b.name, 'id');

export const AttendancePage: React.FC<{ onDirtyChange?: (dirty: boolean) => void; recapRequest?: number }> = ({ onDirtyChange, recapRequest = 0 }) => {
  const { askConfirm } = useDialog();
  const { currentUser, canInputAttendance } = useAuth();
  const { students, classes, subjects, attendances, saveAttendance, deleteAttendance, settings } = useData();

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [activeTab, setActiveTab] = useState<'buat' | 'rekap' | 'riwayat'>('buat');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState(1);
  const [saveError, setSaveError] = useState('');
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [openHistoryMenuId, setOpenHistoryMenuId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [currentStatuses, setCurrentStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const allClassStudents = useMemo(
    () => selectedClass ? students.filter((s) => getClassLevel(s.className) === getClassLevel(selectedClass) && s.status === 'Aktif').sort(urut) : [],
    [students, selectedClass]
  );

  const hasCompleteSelection = Boolean(selectedClass && selectedDate && selectedSubject);
  const existingRecord = hasCompleteSelection
    ? editingRecordId
      ? attendances.find((record) => record.id === editingRecordId)
      : attendances.find((record) =>
          getClassLevel(record.className) === getClassLevel(selectedClass) &&
          record.date === selectedDate &&
          record.subject === selectedSubject &&
          record.academicYear === settings.activeAcademicYear &&
          record.semester === settings.activeSemester
        )
    : undefined;

  const setDirty = (dirty: boolean) => { setHasUnsavedChanges(dirty); onDirtyChange?.(dirty); };

  React.useEffect(() => {
    if (!hasCompleteSelection) {
      setCurrentStatuses({}); setNotes({});
    } else {
      const defaults = Object.fromEntries(allClassStudents.map((s) => [s.id, 'Hadir' as AttendanceStatus]));
      setCurrentStatuses({ ...defaults, ...(existingRecord?.records || {}) });
      setNotes(existingRecord?.notes || {});
    }
    setSavedSuccess(false);
    setDirty(false);
  }, [selectedClass, selectedDate, selectedSubject, existingRecord, allClassStudents, hasCompleteSelection]);

  React.useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges]);

  React.useEffect(() => { if (recapRequest > 0) setActiveTab(current => current === 'rekap' ? 'buat' : 'rekap'); }, [recapRequest]);

  const visibleStudents = editingRecordId && existingRecord
    ? students.filter((s) => Object.prototype.hasOwnProperty.call(existingRecord.records, s.id)).sort(urut)
    : allClassStudents;

  const handleSetAllPresent = () => {
    setDirty(true);
    const ids = editingRecordId && existingRecord ? Object.keys(existingRecord.records) : allClassStudents.map((s) => s.id);
    setCurrentStatuses(Object.fromEntries(ids.map((id) => [id, 'Hadir' as AttendanceStatus])));
  };

  const handleSave = async () => {
    if (!hasCompleteSelection || !canInputAttendance || !visibleStudents.length) return;
    const recordId = existingRecord?.id || `att-${selectedDate}-${selectedClass.toLowerCase()}-${encodeURIComponent(selectedSubject)}`;
    const recordsToSave = editingRecordId && existingRecord
      ? Object.fromEntries(Object.entries(currentStatuses).filter(([id]) => Object.prototype.hasOwnProperty.call(existingRecord.records, id)))
      : currentStatuses;
    const notesToSave = Object.fromEntries(Object.entries(notes).filter(([id]) => Object.prototype.hasOwnProperty.call(recordsToSave, id)));
    const changed = !existingRecord ||
      Object.entries(recordsToSave).some(([id, status]) => existingRecord.records[id] !== status) ||
      [...new Set([...Object.keys(existingRecord.notes || {}), ...Object.keys(notesToSave)])]
        .some((id) => String(existingRecord.notes?.[id] || '').trim() !== String(notesToSave[id] || '').trim());
    if (!changed) { setDirty(false); return; }
    const newRecord: AttendanceRecord = {
      id: recordId,
      date: selectedDate,
      className: selectedClass,
      subject: selectedSubject,
      academicYear: settings.activeAcademicYear,
      semester: settings.activeSemester,
      records: recordsToSave,
      notes: notesToSave,
      recordedBy: currentUser?.uid || 'user',
      recordedByName: currentUser?.displayName || 'Guru',
      updatedAt: new Date().toISOString(),
    };
    setIsSaving(true);
    setSaveProgress(1);
    setSaveError('');
    try {
      await saveAttendance(newRecord, (progress) => setSaveProgress(Math.max(1, Math.min(100, progress))));
      setDirty(false);
      setEditingRecordId(null);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      setSaveProgress(100);
      window.setTimeout(() => setIsSaving(false), 900);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Gagal menyimpan presensi. Silakan coba kembali.');
    }
  };

  const alpaCount = allClassStudents.filter((s) => currentStatuses[s.id] === 'Alpa').length;

  const history = useMemo(() => attendances
    .filter((r) => r.academicYear === settings.activeAcademicYear && r.semester === settings.activeSemester &&
      (!selectedClass || getClassLevel(r.className) === getClassLevel(selectedClass)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)),
    [attendances, settings.activeAcademicYear, settings.activeSemester, selectedClass]);

  const handleEditHistory = async (record: AttendanceRecord) => {
    if (hasUnsavedChanges && !(await askConfirm('Perubahan presensi yang belum disimpan akan dibatalkan. Lanjutkan edit riwayat?'))) return;
    setEditingRecordId(record.id);
    setSelectedClass(record.className);
    setSelectedDate(record.date);
    setSelectedSubject(record.subject || '');
    setOpenHistoryMenuId(null);
    setHistoryError('');
    setActiveTab('buat');
    setDirty(false);
  };

  const handleDeleteHistory = async (record: AttendanceRecord) => {
    if (!(await askConfirm(`Hapus presensi Kelas ${record.className}, ${record.subject || 'tanpa mapel'}, tanggal ${record.date}? Hanya presensi ini yang dihapus.`, { danger: true }))) return;
    setHistoryError('');
    setOpenHistoryMenuId(null);
    try {
      await deleteAttendance(record);
      if (editingRecordId === record.id) setEditingRecordId(null);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Presensi gagal dihapus.');
    }
  };

  const classSelect = (
    <div>
      <label className="block text-slate-500 font-semibold mb-1">Pilih Kelas</label>
      <select value={selectedClass} onChange={(e) => { setEditingRecordId(null); setSelectedClass(e.target.value); }} className={field}>
        <option value="">Pilih kelas</option>
        {classes.map((cls) => <option key={cls} value={cls}>Kelas {cls}</option>)}
      </select>
    </div>
  );

  return (
    <div className="space-y-6">
      <nav aria-label="Menu presensi" role="tablist" className="flex w-full border-b border-slate-200 bg-white">
        {(['buat', 'rekap', 'riwayat'] as const).map((tab) => (
          <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} className={`min-h-12 flex-1 border-b-[3px] text-sm font-bold capitalize ${activeTab === tab ? 'border-[#076B3A] text-[#076B3A]' : 'border-transparent text-slate-500'}`}>{tab}</button>
        ))}
      </nav>

      {activeTab !== 'riwayat' && (
        <div className="p-4 md:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {classSelect}
            {activeTab === 'buat' && <>
              <div>
                <label className="block text-slate-500 font-semibold mb-1">Tanggal Presensi</label>
                <input type="date" value={selectedDate} onChange={(e) => { setEditingRecordId(null); setSelectedDate(e.target.value); }} className={field} />
              </div>
              <div>
                <label className="block text-slate-500 font-semibold mb-1">Mata Pelajaran</label>
                <select value={selectedSubject} onChange={(e) => { setEditingRecordId(null); setSelectedSubject(e.target.value); }} className={field}>
                  <option value="">Pilih mata pelajaran</option>
                  {subjects.map((subject, index) => <option key={subject} value={subject}>{index + 1}. {subject}</option>)}
                </select>
              </div>
            </>}
          </div>
          <p className="mt-2 text-[10px] text-slate-400">{settings.activeAcademicYear} · Semester {settings.activeSemester}</p>
        </div>
      )}

      {activeTab === 'buat' ? (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/50 p-3">
            <span className="text-xs font-bold text-rose-700">{hasCompleteSelection ? `Alpa: ${alpaCount}` : ''}</span>
            <button type="button" onClick={handleSetAllPresent} disabled={!hasCompleteSelection || !visibleStudents.length} className="px-3 py-1.5 text-xs font-semibold text-[#076B3A] bg-[#E3F7EC] border border-[#B7E8CD] rounded-lg disabled:opacity-50">✓ Setel Semua Hadir</button>
          </div>
          {savedSuccess && <div className="m-4 p-3 rounded-xl bg-[#E3F7EC] text-[#076B3A] text-xs font-semibold">Presensi Kelas {selectedClass} berhasil disimpan.</div>}
          {!hasCompleteSelection || !visibleStudents.length ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">{hasCompleteSelection ? `Tidak ada data siswa aktif di kelas ${selectedClass}.` : 'Pilih kelas, tanggal, dan mata pelajaran untuk mulai mengisi presensi.'}</p>
          ) : (
            <table className="block w-full text-left">
              <tbody className="block divide-y divide-slate-100">
                {visibleStudents.map((student, idx) => {
                  const status = currentStatuses[student.id] || 'Hadir';
                  return (
                    <React.Fragment key={student.id}>
                      {student.isTahfiz && !visibleStudents[idx - 1]?.isTahfiz && (
                        <tr className="block bg-emerald-50"><th className="block px-4 py-2 text-xs font-extrabold text-[#076B3A]">Siswa Tahfiz</th></tr>
                      )}
                      <tr className="block p-4 md:grid md:grid-cols-[1fr_280px_220px] md:items-center md:gap-3">
                        <td className="flex gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-xs font-bold text-[#076B3A]">{idx + 1}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-slate-900">{student.name}</span>
                            <span className="block text-xs text-slate-500">NISN: {student.nisn || '-'} · {student.gender}</span>
                          </span>
                        </td>
                        <td className="mt-3 grid grid-cols-4 gap-2 md:mt-0">
                          {OPTIONS.map((opt) => (
                            <button key={opt} type="button" aria-pressed={status === opt} onClick={() => { setDirty(true); setCurrentStatuses((prev) => ({ ...prev, [student.id]: opt })); }} className={`min-h-10 rounded-xl border text-xs font-bold ${status === opt ? ON[opt] : 'border-slate-200 bg-slate-50 text-slate-600'}`}>{opt}</button>
                          ))}
                        </td>
                        <td className="block mt-3 md:mt-0">
                          <input type="text" placeholder="Keterangan (opsional)" value={notes[student.id] || ''} onChange={(e) => { const text = e.target.value; setDirty(true); setNotes((prev) => ({ ...prev, [student.id]: text })); }} className="w-full min-h-11 rounded-xl border border-slate-200 px-3 text-sm focus:outline-none focus:border-[#076B3A]" />
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : activeTab === 'rekap' ? (
        selectedClass
          ? <AttendanceRecap classLabel={selectedClass} students={allClassStudents} settings={settings} refreshKey={attendances} />
          : <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">Pilih kelas untuk melihat rekap.</div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-500">{settings.activeAcademicYear} · Semester {settings.activeSemester}{selectedClass ? ` · Kelas ${selectedClass}` : ' · Semua kelas'}</p>
          {historyError && <p role="alert" className="mx-4 mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{historyError}</p>}
          {!history.length && <p className="px-4 py-12 text-center text-sm text-slate-500">Belum ada riwayat presensi.</p>}
          <div className="divide-y divide-slate-100">
            {history.map((record) => {
              const values = Object.values(record.records || {});
              return (
                <article key={record.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900">Kelas {record.className}</h4>
                      <p className="text-xs text-slate-600">{record.subject || 'Mata pelajaran tidak dicantumkan'}</p>
                      <p className="text-[11px] text-slate-400">{new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${record.date}T00:00:00`))}</p>
                    </div>
                    <div className="relative shrink-0">
                      <button type="button" aria-label={`Menu presensi kelas ${record.className}`} onClick={() => setOpenHistoryMenuId((id) => id === record.id ? null : record.id)} className="rounded-lg p-2 text-slate-500"><MoreVertical size={18} /></button>
                      {openHistoryMenuId === record.id && (
                        <div className="absolute right-0 top-full z-30 w-36 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                          <button type="button" onClick={() => void handleEditHistory(record)} className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700"><Pencil size={14} /> Edit</button>
                          <button type="button" onClick={() => void handleDeleteHistory(record)} className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-rose-600"><Trash2 size={14} /> Hapus</button>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {OPTIONS.map((opt) => <span key={opt} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">{opt} {values.filter((v) => v === opt).length}</span>)}
                  </div>
                  <p className="text-[11px] text-slate-400">Dicatat oleh {record.recordedByName || 'Guru'} · Diperbarui {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(record.updatedAt))}</p>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {canInputAttendance && activeTab === 'buat' && hasCompleteSelection && visibleStudents.length > 0 && (
        <button type="button" onClick={handleSave} disabled={isSaving || (Boolean(existingRecord) && !hasUnsavedChanges)} className="w-full rounded-xl bg-[#076B3A] px-5 py-3.5 text-sm font-extrabold text-white disabled:opacity-50">Simpan Absensi</button>
      )}
      {isSaving && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">{saveError ? 'Penyimpanan Gagal' : saveProgress >= 100 ? 'Absensi Berhasil Disimpan' : 'Menyimpan Absensi'}</h3>
            {saveError ? <>
              <p className="mt-2 text-sm text-rose-600">{saveError}</p>
              <button type="button" onClick={() => setIsSaving(false)} className="mt-4 w-full rounded-xl bg-[#076B3A] px-4 py-2.5 text-sm font-semibold text-white">Tutup</button>
            </> : <>
              <p className="mt-4 text-right text-sm font-bold text-[#076B3A]">{saveProgress}%</p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0B8F4D] transition-all" style={{ width: `${saveProgress}%` }} /></div>
            </>}
          </div>
        </div>
      )}
    </div>
  );
};
