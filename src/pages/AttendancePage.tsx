import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { getClassLevel, SCHOOL_CLASSES } from '../lib/classes';
import { AttendanceRecord, AttendanceStatus } from '../types';

export const AttendancePage: React.FC<{ onDirtyChange?: (dirty: boolean) => void }> = ({ onDirtyChange }) => {
  const { currentUser, canInputAttendance } = useAuth();
  const { students, classes, subjects, attendances, saveAttendance, settings } = useData();

  const [selectedClass, setSelectedClass] = useState<string>(SCHOOL_CLASSES[0]);
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [selectedSubject, setSelectedSubject] = useState<string>(currentUser?.subject || subjects[0] || 'Pendidikan Agama Islam (PAI)');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [activeTab, setActiveTab] = useState<'input' | 'rekap'>('input');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showTahfiz, setShowTahfiz] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState(1);
  const [saveError, setSaveError] = useState('');

  // Filter students for selected class
  const allClassStudents = useMemo(
    () => students.filter((s) => getClassLevel(s.className) === getClassLevel(selectedClass) && s.status === 'Aktif'),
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

  // Existing attendance record for selected class & date
  const existingRecord = attendances.find(
    (a) => getClassLevel(a.className) === getClassLevel(selectedClass) && a.date === selectedDate && (a.subject === selectedSubject || (!a.subject && selectedSubject === (currentUser?.subject || subjects[0])))
  );

  // Attendance state in local draft
  const [currentStatuses, setCurrentStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  // Sync state whenever class or date changes
  React.useEffect(() => {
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
  }, [selectedClass, selectedDate, selectedSubject, existingRecord, allClassStudents]);

  React.useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeave);
    return () => window.removeEventListener('beforeunload', warnBeforeLeave);
  }, [hasUnsavedChanges]);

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
    allClassStudents.forEach((s) => {
      updated[s.id] = 'Hadir';
    });
    setCurrentStatuses(updated);
  };

  const handleSave = async () => {
    const recordId = existingRecord?.id || `att-${selectedDate}-${selectedClass.toLowerCase()}-${encodeURIComponent(selectedSubject)}`;
    const newRecord: AttendanceRecord = {
      id: recordId,
      date: selectedDate,
      className: selectedClass,
      subject: selectedSubject,
      academicYear: settings.activeAcademicYear,
      semester: settings.activeSemester,
      records: currentStatuses,
      notes,
      recordedBy: currentUser?.uid || 'user',
      recordedByName: currentUser?.displayName || 'Guru',
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    setSaveProgress(1);
    setSaveError('');
    try {
      await saveAttendance(newRecord, (progress) => setSaveProgress(Math.max(1, Math.min(100, progress))));
      setHasUnsavedChanges(false);
      onDirtyChange?.(false);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      setSaveProgress(100);
      window.setTimeout(() => setIsSaving(false), 900);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Gagal menyimpan presensi. Silakan coba kembali.');
    }
  };

  // Stats calculation
  const totalStudents = allClassStudents.length;
  let hadirCount = 0;
  let sakitCount = 0;
  let izinCount = 0;
  let alpaCount = 0;

  allClassStudents.forEach((s) => {
    const st = currentStatuses[s.id] || 'Hadir';
    if (st === 'Hadir') hadirCount++;
    else if (st === 'Sakit') sakitCount++;
    else if (st === 'Izin') izinCount++;
    else if (st === 'Alpa') alpaCount++;
  });

  // Print function
  const handlePrint = () => {
    window.print();
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = ['No', 'NIS', 'Nama Siswa', 'Kelas', 'Status', 'Catatan'];
    const rows = allClassStudents.map((s, idx) => [
      idx + 1,
      s.nis,
      `"${s.name}"`,
      s.className,
      currentStatuses[s.id] || 'Hadir',
      `"${notes[s.id] || '-'}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [`Absensi Kelas ${selectedClass} - Tanggal ${selectedDate}`]
        .concat([headers.join(',')])
        .concat(rows.map((e) => e.join(',')))
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Absensi_${selectedClass}_${selectedDate}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Top Filter and Action Bar */}
      <div className="p-4 md:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('input')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                activeTab === 'input'
                  ? 'bg-[#076B3A] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
               Input Presensi
            </button>
            <button
              onClick={() => setActiveTab('rekap')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                activeTab === 'rekap'
                  ? 'bg-[#076B3A] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
               Rekap Kehadiran
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              title="Ekspor Data ke File CSV/Excel"
            >
              
              <span className="hidden sm:inline">Ekspor Excel</span>
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              title="Cetak Presensi Resmi"
            >
              
              <span className="hidden sm:inline">Cetak</span>
            </button>
          </div>
        </div>

        {/* Filter Controls: Kelas, Tanggal, Tahun Ajaran */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-slate-500 font-semibold mb-1">
              Pilih Kelas
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]"
            >
              {classes.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-500 font-semibold mb-1">
              Tanggal Presensi
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]"
            />
          </div>

          <div>
            <label className="block text-slate-500 font-semibold mb-1">
              Mata Pelajaran
            </label>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium focus:outline-none focus:border-[#076B3A]"
            >
              {subjects.map((subject, index) => <option key={subject} value={subject}>{index + 1}. {subject}</option>)}
            </select>
            <p className="mt-1 text-[10px] text-slate-400">{settings.activeAcademicYear} · Semester {settings.activeSemester}</p>
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-3 rounded-xl bg-white border border-slate-200 text-center">
          <span className="text-[11px] font-semibold text-slate-500">Total Siswa</span>
          <p className="text-lg font-bold text-slate-900">{totalStudents}</p>
        </div>
        <div className="p-3 rounded-xl bg-[#E3F7EC] border border-[#B7E8CD] text-center">
          <span className="text-[11px] font-semibold text-[#076B3A]">Hadir</span>
          <p className="text-lg font-bold text-[#076B3A]">{hadirCount}</p>
        </div>
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-center">
          <span className="text-[11px] font-semibold text-blue-800">Sakit</span>
          <p className="text-lg font-bold text-blue-900">{sakitCount}</p>
        </div>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-center">
          <span className="text-[11px] font-semibold text-amber-800">Izin</span>
          <p className="text-lg font-bold text-amber-900">{izinCount}</p>
        </div>
        <div className="col-span-2 sm:col-span-1 p-3 rounded-xl bg-rose-50 border border-rose-200 text-center">
          <span className="text-[11px] font-semibold text-rose-800">Alpa</span>
          <p className="text-lg font-bold text-rose-900">{alpaCount}</p>
        </div>
      </div>

      {activeTab === 'input' ? (
        /* TAB 1: INPUT PRESENSI */
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          {/* Header Bar within Table */}
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Presensi Kelas {selectedClass}
              </h3>

            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleSetAllPresent}
                className="px-3 py-1.5 text-xs font-semibold text-[#076B3A] bg-[#E3F7EC] hover:bg-[#E3F7EC] border border-[#B7E8CD] rounded-lg transition-colors"
                title="Tandai semua siswa hadir"
              >
                ✓ Setel Semua Hadir
              </button>

            </div>
          </div>

          {savedSuccess && (
            <div className="m-4 p-3 rounded-xl bg-[#E3F7EC] border border-[#B7E8CD] text-[#076B3A] text-xs font-semibold flex items-center gap-2">
               Presensi Kelas {selectedClass} berhasil disimpan ke Supabase.
            </div>
          )}

          {/* Tampilan kartu khusus HP */}
          <div className="md:hidden p-3 space-y-3">
            {classStudents.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-sm">
                Tidak ada data siswa aktif di kelas {selectedClass}.
              </div>
            ) : (
              classStudents.map((student, idx) => {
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
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Tidak ada data siswa aktif di kelas {selectedClass}.
                    </td>
                  </tr>
                ) : (
                  classStudents.map((student, idx) => {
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
          {canInputAttendance && (
            <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_20px_rgba(15,23,42,0.08)] backdrop-blur">
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="w-full rounded-xl bg-[#076B3A] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#05552E] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Simpan Absensi
              </button>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: REKAP KEHADIRAN KELAS */
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Rekapitulasi Kehadiran Kelas {selectedClass}
            </h3>
            <span className="text-xs text-slate-500">
              Hari Efektif: {settings.effectiveDays} Hari
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-3">Nama Siswa</th>
                  <th className="py-2.5 px-3 text-center">Hadir</th>
                  <th className="py-2.5 px-3 text-center">Sakit</th>
                  <th className="py-2.5 px-3 text-center">Izin</th>
                  <th className="py-2.5 px-3 text-center">Alpa</th>
                  <th className="py-2.5 px-3 text-center font-bold">Persentase</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allClassStudents.map((std, idx) => {
                  // Calculate totals across all saved attendances
                  let h = 0;
                  let s = 0;
                  let i = 0;
                  let a = 0;
                  const relevantAtts = attendances.filter((att) => getClassLevel(att.className) === getClassLevel(selectedClass));
                  relevantAtts.forEach((att) => {
                    const st = att.records[std.id] || (std.isTahfiz ? 'Hadir' : undefined);
                    if (st === 'Hadir') h++;
                    else if (st === 'Sakit') s++;
                    else if (st === 'Izin') i++;
                    else if (st === 'Alpa') a++;
                  });

                  // Add default if no records yet
                  if (relevantAtts.length === 0) {
                    h = 10;
                  }

                  const total = h + s + i + a;
                  const pct = total > 0 ? Math.round((h / total) * 100) : 100;

                  return (
                    <tr key={std.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{std.name}</td>
                      <td className="py-2.5 px-3 text-center text-[#0B8F4D] font-medium">{h}</td>
                      <td className="py-2.5 px-3 text-center text-blue-700 font-medium">{s}</td>
                      <td className="py-2.5 px-3 text-center text-amber-700 font-medium">{i}</td>
                      <td className="py-2.5 px-3 text-center text-rose-700 font-medium">{a}</td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-800">{pct}%</td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            pct >= 90
                              ? 'bg-[#E3F7EC] text-[#076B3A]'
                              : pct >= 75
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {pct >= 90 ? 'Sangat Baik' : pct >= 75 ? 'Cukup' : 'Perlu Perhatian'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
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
