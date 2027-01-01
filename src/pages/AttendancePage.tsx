import React, { useMemo, useState } from 'react';
import { MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { getClassLevel } from '../lib/classes';
import { AttendanceRecap } from '../components/attendance/AttendanceRecap';
import { AttendanceRecord, AttendanceStatus } from '../types';
import { useDialog } from '../components/common/DialogProvider';

export const AttendancePage: React.FC<{ onDirtyChange?: (dirty: boolean) => void; recapRequest?: number }> = ({ onDirtyChange, recapRequest = 0 }) => {
  const { askConfirm } = useDialog();
  const { currentUser, canInputAttendance } = useAuth();
  const { students, classes, subjects, attendances, attendanceSessions, saveAttendance, deleteAttendance, settings } = useData();

  const [selectedClass, setSelectedClass] = useState<string>('');
  // Tanggal lokal perangkat, bukan UTC (toISOString salah hari sebelum 08.00 WITA).
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [activeTab, setActiveTab] = useState<'buat' | 'rekap' | 'riwayat'>('buat');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showTahfiz, setShowTahfiz] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState(1);
  const [saveError, setSaveError] = useState('');
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [openHistoryMenuId, setOpenHistoryMenuId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState('');

  // Filter students for selected class
  const allClassStudents = useMemo(
    () => selectedClass ? students.filter((s) => getClassLevel(s.className) === getClassLevel(selectedClass) && s.status === 'Aktif') : [],
    [students, selectedClass]
  );
  const regularClassStudents = useMemo(
    () => allClassStudents.filter((student) => !student.isTahfiz).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [allClassStudents]
  );
  const tahfizStudents = useMemo(
    () => allClassStudents.filter((student) => student.isTahfiz).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [allClassStudents]
  );
  // Render two independently sorted groups; never alphabetize Tahfiz together with active students.
  const classStudents = showTahfiz ? [...regularClassStudents, ...tahfizStudents] : regularClassStudents;
  React.useEffect(() => { setShowTahfiz(false); }, [selectedClass]);

  const hasCompleteSelection = Boolean(selectedClass && selectedDate && selectedSubject);
  // Presensi satu kelas pada satu tanggal dipakai bersama semua mapel, jadi mapel tidak ikut dicari.
  const existingRecord = hasCompleteSelection
    ? editingRecordId
      ? attendances.find((record) => record.id === editingRecordId)
      : attendances.find((record) =>
          getClassLevel(record.className) === getClassLevel(selectedClass) &&
          record.date === selectedDate &&
          record.academicYear === settings.activeAcademicYear &&
          record.semester === settings.activeSemester
        )
    : undefined;

  // Attendance state in local draft
  const [currentStatuses, setCurrentStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  // Sync state only after all filters have been selected.
  React.useEffect(() => {
    if (!hasCompleteSelection) {
      setCurrentStatuses({}); setNotes({}); setSavedSuccess(false); setHasUnsavedChanges(false); onDirtyChange?.(false);
      return;
    }
    if (existingRecord) {
      const defaults = Object.fromEntries(allClassStudents.map((student) => [student.id, 'Hadir' as AttendanceStatus]));
      setCurrentStatuses({ ...defaults, ...existingRecord.records });
      setNotes(existingRecord.notes || {});
    } else {
      // Default all to 'Hadir' for convenient fast marking
      const initial: Record<string, AttendanceStatus> = {};
      allClassStudents.forEach((s) => {
        initial[s.id] = 'Hadir';
      });
      setCurrentStatuses(initial);
      setNotes({});
    }
    setSavedSuccess(false);
    setHasUnsavedChanges(false);
    onDirtyChange?.(false);
  }, [selectedClass, selectedDate, selectedSubject, existingRecord, allClassStudents, hasCompleteSelection]);

  React.useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeave);
    return () => window.removeEventListener('beforeunload', warnBeforeLeave);
  }, [hasUnsavedChanges]);

  React.useEffect(() => { if (recapRequest > 0) setActiveTab(current => current === 'rekap' ? 'buat' : 'rekap'); }, [recapRequest]);

  const markUnsaved = () => { setHasUnsavedChanges(true); onDirtyChange?.(true); };

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    markUnsaved();
    setCurrentStatuses((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const handleNoteChange = (studentId: string, note: string) => {
    markUnsaved();
    setNotes((prev) => ({
      ...prev,
      [studentId]: note,
    }));
  };

  const handleSetAllPresent = () => {
    markUnsaved();
    const updated: Record<string, AttendanceStatus> = {};
    const targetIds = editingRecordId && existingRecord
      ? Object.keys(existingRecord.records)
      : allClassStudents.map((student) => student.id);
    targetIds.forEach((studentId) => { updated[studentId] = 'Hadir'; });
    setCurrentStatuses(updated);
  };

  const handleSave = async () => {
    if (!hasCompleteSelection || !canInputAttendance || (editingRecordId ? !Object.keys(existingRecord?.records || {}).length : allClassStudents.length === 0)) return;
    const recordId = existingRecord?.id || `att-${selectedDate}-${selectedClass.toLowerCase()}`;
    const recordsToSave = editingRecordId && existingRecord
      ? Object.fromEntries(Object.entries(currentStatuses).filter(([studentId]) => Object.prototype.hasOwnProperty.call(existingRecord.records, studentId)))
      : currentStatuses;
    const notesToSave = Object.fromEntries(Object.entries(notes).filter(([studentId]) => Object.prototype.hasOwnProperty.call(recordsToSave, studentId)));
    const hasRecordChanges = !existingRecord ||
      Object.entries(recordsToSave).some(([studentId, status]) => existingRecord.records[studentId] !== status) ||
      [...new Set([...Object.keys(existingRecord.notes || {}), ...Object.keys(notesToSave)])]
        .some((studentId) => String(existingRecord.notes?.[studentId] || '').trim() !== String(notesToSave[studentId] || '').trim());
    if (existingRecord && !hasRecordChanges) {
      setHasUnsavedChanges(false);
      onDirtyChange?.(false);
      return;
    }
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
      // Nama lengkap guru dari profil; bila belum diisi, nama akun atau email.
      recordedByName: currentUser?.fullName || currentUser?.displayName || currentUser?.email || 'Akun tidak diketahui',
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    setSaveProgress(1);
    setSaveError('');
    try {
      await saveAttendance(newRecord, (progress) => setSaveProgress(Math.max(1, Math.min(100, progress))));
      setHasUnsavedChanges(false);
      onDirtyChange?.(false);
      setEditingRecordId(null);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      setSaveProgress(100);
      window.setTimeout(() => setIsSaving(false), 900);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Gagal menyimpan presensi. Silakan coba kembali.');
    }
  };

  let alpaCount = 0;
  allClassStudents.forEach((student) => { if ((currentStatuses[student.id] || 'Hadir') === 'Alpa') alpaCount++; });

  const visibleClassStudents = editingRecordId && existingRecord
    ? students.filter((student) => Object.prototype.hasOwnProperty.call(existingRecord.records, student.id)).sort((a, b) => a.name.localeCompare(b.name, 'id'))
    : classStudents;

  const attendanceHistory = useMemo(() => attendances
    .filter((record) =>
      record.academicYear === settings.activeAcademicYear &&
      record.semester === settings.activeSemester &&
      (!selectedClass || getClassLevel(record.className) === getClassLevel(selectedClass))
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)),
    [attendances, settings.activeAcademicYear, settings.activeSemester, selectedClass]
  );

  const handleEditHistory = async (record: AttendanceRecord) => {
    if (hasUnsavedChanges && !(await askConfirm('Perubahan presensi yang belum disimpan akan dibatalkan. Lanjutkan edit riwayat?'))) return;
    setEditingRecordId(record.id);
    setSelectedClass(record.className);
    setSelectedDate(record.date);
    setSelectedSubject(record.subject || '');
    setOpenHistoryMenuId(null);
    setHistoryError('');
    setActiveTab('buat');
    setHasUnsavedChanges(false);
    onDirtyChange?.(false);
  };

  const handleDeleteHistory = async (record: AttendanceRecord) => {
    const confirmed = await askConfirm(`Hapus presensi Kelas ${record.className} tanggal ${record.date}? Semua mapel pada hari itu ikut terhapus.`, { danger: true });
    if (!confirmed) return;
    setHistoryError('');
    setOpenHistoryMenuId(null);
    try {
      await deleteAttendance(record);
      if (editingRecordId === record.id) setEditingRecordId(null);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Presensi gagal dihapus.');
    }
  };

  return (
    <div className="space-y-6">
      <nav aria-label="Menu presensi" role="tablist" className="flex w-full border-b border-slate-200 bg-white">
        {([
          { id: 'buat', label: 'Buat' },
          { id: 'rekap', label: 'Rekap' },
          { id: 'riwayat', label: 'Riwayat' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`relative min-h-12 flex-1 px-2 py-3 text-sm font-bold transition-colors after:absolute after:bottom-0 after:left-1/2 after:h-[3px] after:w-2/3 after:-translate-x-1/2 after:rounded-t-full after:transition-colors ${
              activeTab === tab.id
                ? 'text-[#076B3A] after:bg-[#076B3A]'
                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 after:bg-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab !== 'riwayat' && (
      <div className="p-4 md:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
        {activeTab === 'buat' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 font-semibold mb-1">Pilih Kelas</label>
              <select value={selectedClass} onChange={(e) => { setEditingRecordId(null); setSelectedClass(e.target.value); }} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]">
                <option value="">Pilih kelas</option>
                {classes.map((cls) => <option key={cls} value={cls}>Kelas {cls}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 font-semibold mb-1">Tanggal Presensi</label>
              <input type="date" value={selectedDate} onChange={(e) => { setEditingRecordId(null); setSelectedDate(e.target.value); }} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]" />
            </div>
            <div>
              <label className="block text-slate-500 font-semibold mb-1">Mata Pelajaran</label>
              <select value={selectedSubject} onChange={(e) => { setEditingRecordId(null); setSelectedSubject(e.target.value); }} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]">
                <option value="">Pilih mata pelajaran</option>
                {subjects.map((subject, index) => <option key={subject} value={subject}>{index + 1}. {subject}</option>)}
              </select>
              <p className="mt-1 text-[10px] text-slate-400">{settings.activeAcademicYear} · Semester {settings.activeSemester}</p>
            </div>
          </div>
        ) : (
          <div className="max-w-xs text-xs">
            <label className="block text-slate-500 font-semibold mb-1">Pilih Kelas</label>
            <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]">
              <option value="">Pilih kelas</option>
              {classes.map((cls) => <option key={cls} value={cls}>Kelas {cls}</option>)}
            </select>
            <p className="mt-1 text-[10px] text-slate-400">{settings.activeAcademicYear} · Semester {settings.activeSemester}</p>
          </div>
        )}
      </div>
      )}

      {activeTab === 'buat' && hasCompleteSelection && <div className="grid grid-cols-1 gap-3">
        <div className="w-full max-w-[180px] p-3 rounded-xl bg-rose-50 border border-rose-200 text-center">
          <span className="text-[11px] font-semibold text-rose-800">Alpa</span>
          <p className="text-lg font-bold text-rose-900">{alpaCount}</p>
        </div>
      </div>}

      {activeTab === 'buat' ? (
        /* TAB 1: INPUT PRESENSI */
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          {/* Setel Semua Hadir hanya untuk presensi baru. Presensi yang sudah tersimpan tidak boleh ditimpa secara massal. */}
          {!existingRecord && (
          <div className="flex justify-end border-b border-slate-200 bg-slate-50/50 p-3">
            <button type="button" onClick={handleSetAllPresent} disabled={!hasCompleteSelection || allClassStudents.length === 0} className="px-3 py-1.5 text-xs font-semibold text-[#076B3A] bg-[#E3F7EC] border border-[#B7E8CD] rounded-lg transition-colors disabled:opacity-50">
              ✓ Setel Semua Hadir
            </button>
          </div>
          )}

          {savedSuccess && (
            <div className="m-4 p-3 rounded-xl bg-[#E3F7EC] border border-[#B7E8CD] text-[#076B3A] text-xs font-semibold flex items-center gap-2">
               Presensi Kelas {selectedClass} berhasil disimpan ke Supabase.
            </div>
          )}

          {/* Tampilan kartu khusus HP */}
          <div className="md:hidden p-3 space-y-3">
            {!hasCompleteSelection ? (
              <div className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">Pilih kelas, tanggal, dan mata pelajaran untuk mulai mengisi presensi.</div>
            ) : visibleClassStudents.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-sm">
                Tidak ada data siswa aktif di kelas {selectedClass}.
              </div>
            ) : (
              visibleClassStudents.map((student, idx) => {
                const status = currentStatuses[student.id] || 'Hadir';
                const statusStyles: Record<AttendanceStatus, string> = {
                  Hadir: 'bg-emerald-600 text-white border-emerald-600',
                  Izin: 'bg-amber-500 text-white border-amber-500',
                  Sakit: 'bg-blue-600 text-white border-blue-600',
                  Alpa: 'bg-rose-600 text-white border-rose-600',
                };
                return (
                  <React.Fragment key={student.id}>
                  {showTahfiz && idx === regularClassStudents.length && <div className="px-3 pb-3 md:hidden">
                    <button type="button" aria-expanded="true" onClick={() => setShowTahfiz(false)} className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50">
                      <span>Sembunyikan Siswa Tahfiz</span>
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0 rotate-180"><path d="m6 9 6 6 6-6" /></svg>
                    </button>
                  </div>}
                  <article key={student.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-sm font-bold text-[#076B3A]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm text-slate-900 leading-5">{student.name}</div>
                        <div className="mt-0.5 text-xs text-slate-500">NISN: {student.nisn || '-'}</div>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400">{student.gender}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {(['Hadir', 'Izin', 'Sakit', 'Alpa'] as AttendanceStatus[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          aria-pressed={status === opt}
                          onClick={() => handleStatusChange(student.id, opt)}
                          className={`min-h-10 rounded-xl border px-1.5 py-2 text-xs font-bold transition-colors ${
                            status === opt
                              ? statusStyles[opt]
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      placeholder="Keterangan (opsional)"
                      value={notes[student.id] || ''}
                      onChange={(e) => handleNoteChange(student.id, e.target.value)}
                      className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#076B3A] focus:ring-2 focus:ring-emerald-50"
                    />
                  </article>
                  </React.Fragment>
                );
              })
            )}
          </div>
          {tahfizStudents.length > 0 && !showTahfiz && (
            <div className="px-3 pb-3 md:hidden">
              <button
                type="button"
                aria-expanded={showTahfiz}
                onClick={() => setShowTahfiz((visible) => !visible)}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
              >
                <span>{showTahfiz ? 'Sembunyikan Siswa Tahfiz' : 'Tampilkan Siswa Tahfiz'}</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`h-5 w-5 shrink-0 transition-transform duration-200 ${showTahfiz ? 'rotate-180' : ''}`}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </div>
          )}

          {/* Tampilan tabel untuk tablet dan desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12 text-center">No</th>
                  <th className="py-3 px-4 w-28">NIS</th>
                  <th className="py-3 px-4 min-w-[180px]">Nama Siswa</th>
                  <th className="py-3 px-4 w-16 text-center">L/P</th>
                  <th className="py-3 px-4 min-w-[260px] text-center">Status Kehadiran</th>
                  <th className="py-3 px-4 min-w-[200px]">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!hasCompleteSelection ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-400">Pilih kelas, tanggal, dan mata pelajaran untuk mulai mengisi presensi.</td></tr>
                ) : visibleClassStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Tidak ada data siswa aktif di kelas {selectedClass}.
                    </td>
                  </tr>
                ) : (
                  visibleClassStudents.map((student, idx) => {
                    const status = currentStatuses[student.id] || 'Hadir';
                    return (
                      <React.Fragment key={student.id}>
                        {showTahfiz && idx === regularClassStudents.length && <tr><td colSpan={6} className="px-4 py-3"><button type="button" aria-expanded="true" onClick={() => setShowTahfiz(false)} className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"><span>Sembunyikan Siswa Tahfiz</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0 rotate-180"><path d="m6 9 6 6 6-6" /></svg></button></td></tr>}
                      <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 text-center font-medium text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">{student.nis}</td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-900 block">
                            {student.name}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              student.gender === 'L'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-pink-100 text-pink-800'
                            }`}
                          >
                            {student.gender}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {(['Hadir', 'Sakit', 'Izin', 'Alpa'] as AttendanceStatus[]).map(
                              (opt) => {
                                const isSelected = status === opt;
                                const buttonColors: Record<AttendanceStatus, string> = {
                                  Hadir: isSelected
                                    ? 'bg-[#076B3A] text-white border-[#076B3A]'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-[#E3F7EC]',
                                  Sakit: isSelected
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50',
                                  Izin: isSelected
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50',
                                  Alpa: isSelected
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50',
                                };

                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => handleStatusChange(student.id, opt)}
                                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${buttonColors[opt]}`}
                                  >
                                    {opt[0]}
                                    <span className="hidden md:inline">{opt.slice(1)}</span>
                                  </button>
                                );
                              }
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            placeholder="Catatan surat/alasan..."
                            value={notes[student.id] || ''}
                            onChange={(e) => handleNoteChange(student.id, e.target.value)}
                            className="w-full px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-xs focus:outline-none focus:bg-white focus:border-[#076B3A]"
                          />
                        </td>
                      </tr>
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {tahfizStudents.length > 0 && !showTahfiz && (
            <div className="hidden px-4 pb-3 md:block">
              <button
                type="button"
                aria-expanded={showTahfiz}
                onClick={() => setShowTahfiz((visible) => !visible)}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
              >
                <span>{showTahfiz ? 'Sembunyikan Siswa Tahfiz' : 'Tampilkan Siswa Tahfiz'}</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`h-5 w-5 shrink-0 transition-transform duration-200 ${showTahfiz ? 'rotate-180' : ''}`}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </div>
          )}
        </div>
      ) : activeTab === 'rekap' ? (
        selectedClass ? (
          <AttendanceRecap
            classLabel={selectedClass}
            students={allClassStudents}
            settings={settings}
            refreshKey={attendances}
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
            Pilih kelas untuk melihat rekap.
          </div>
        )
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-xs text-slate-500">{settings.activeAcademicYear} · Semester {settings.activeSemester}{selectedClass ? ` · Kelas ${selectedClass}` : ' · Semua kelas'}</p>
          </div>
          {historyError && <p role="alert" className="mx-4 mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{historyError}</p>}
          {attendanceHistory.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-semibold text-slate-700">Belum ada riwayat presensi</p>
              <p className="mt-1 text-xs text-slate-500">Presensi yang sudah disimpan akan muncul di sini.</p>
            </div>
          ) : (
            <div className="space-y-3 p-3">
              {attendanceHistory.map((record) => {
                const totals = Object.values(record.records || {}).reduce(
                  (result, status) => {
                    result[status] = (result[status] || 0) + 1;
                    return result;
                  },
                  {} as Record<AttendanceStatus, number>
                );
                const dateLabel = new Intl.DateTimeFormat('id-ID', {
                  day: 'numeric', month: 'long', year: 'numeric',
                }).format(new Date(`${record.date}T00:00:00`));
                // Jejak sesi pada kelas dan tanggal yang sama: mapel dan guru yang mengabsen, dari yang pertama.
                const sessions = attendanceSessions
                  .filter((session) =>
                    session.date === record.date &&
                    getClassLevel(session.className) === getClassLevel(record.className) &&
                    session.academicYear === record.academicYear &&
                    session.semester === record.semester
                  );
                return (
                  <article key={record.id} className="relative space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900">Kelas {record.className}</h4>
                        <p className="mt-0.5 text-[11px] text-slate-400">{dateLabel}</p>
                      </div>
                      <div className="relative shrink-0">
                        <button type="button" aria-label={`Menu presensi kelas ${record.className}`} aria-expanded={openHistoryMenuId === record.id} onClick={() => setOpenHistoryMenuId((current) => current === record.id ? null : record.id)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                          <MoreVertical size={18} />
                        </button>
                        {openHistoryMenuId === record.id && (
                          <div className="absolute right-0 top-full z-30 mt-1 w-36 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                            <button type="button" onClick={() => handleEditHistory(record)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"><Pencil size={14} /> Edit</button>
                            <button type="button" onClick={() => void handleDeleteHistory(record)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"><Trash2 size={14} /> Hapus</button>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700">Hadir {totals.Hadir || 0}</span>
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700">Sakit {totals.Sakit || 0}</span>
                      <span className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700">Izin {totals.Izin || 0}</span>
                      <span className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700">Alpa {totals.Alpa || 0}</span>
                    </div>
                    <div className="space-y-1 border-t border-slate-100 pt-2">
                      {sessions.length === 0 ? (
                        <p className="text-[11px] text-slate-400">Belum ada jejak sesi untuk tanggal ini.</p>
                      ) : sessions.map((session) => (
                        <p key={session.id} className="text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-800">{session.subject || 'Mata pelajaran tidak dicantumkan'}</span>
                          {' · '}{session.teacherName || 'Guru tidak diketahui'}
                          {' · '}{new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(session.savedAt))}
                        </p>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
      {canInputAttendance && activeTab === 'buat' && hasCompleteSelection && (editingRecordId ? Object.keys(existingRecord?.records || {}).length > 0 : allClassStudents.length > 0) && (
        <button type="button" onClick={handleSave} disabled={isSaving || (Boolean(existingRecord) && !hasUnsavedChanges)} className="w-full inline-flex items-center justify-center rounded-xl bg-[#076B3A] px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#05552E] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50">Simpan Absensi</button>
      )}
      {isSaving && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true" aria-labelledby="attendance-save-title">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 id="attendance-save-title" className="text-base font-bold text-slate-900">{saveError ? 'Penyimpanan Gagal' : saveProgress >= 100 ? 'Absensi Berhasil Disimpan' : 'Menyimpan Absensi'}</h3>
            {saveError ? (
              <>
                <p className="mt-2 text-sm text-rose-600">{saveError}</p>
                <button type="button" onClick={() => setIsSaving(false)} className="mt-4 w-full rounded-xl bg-[#076B3A] px-4 py-2.5 text-sm font-semibold text-white">Tutup</button>
              </>
            ) : (
              <>
                <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
                  <span>{saveProgress >= 100 ? 'Selesai' : 'Mohon tunggu...'}</span>
                  <strong className="text-[#076B3A]">{saveProgress}%</strong>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Progres penyimpanan absensi" aria-valuemin={1} aria-valuemax={100} aria-valuenow={saveProgress}>
                  <div className="h-full rounded-full bg-[#0B8F4D] transition-all duration-200" style={{ width: `${saveProgress}%` }} />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
