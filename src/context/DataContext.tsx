import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { studentNisnHash } from '../lib/studentLookup';
import { SCHOOL_CLASSES } from '../lib/classes';
import { loadSupabaseSimulationMode, saveSupabaseSimulationMode, setSimulationRoutingEnabled, supabase } from '../lib/supabase';
import {
  AttendanceSession,
  deleteAttendanceBatch,
  loadAttendanceDays,
  loadAttendanceSessions,
  saveAttendanceBatch,
} from '../lib/attendanceSave';
import { loadSupabaseStudents, saveSupabaseStudent, deleteSupabaseStudent, loadSupabaseTeachers, saveSupabaseTeacher, deleteSupabaseTeacher, loadSupabaseMasterLists, addSupabaseMasterItem, deleteSupabaseMasterItem, loadSupabaseSchoolSetting, saveSupabaseSchoolSettingModel, loadSupabaseJournals, saveSupabaseJournal, deleteSupabaseJournal, loadSupabaseStudentJournalNotes, saveSupabaseBehavior, deleteSupabaseBehavior, loadSupabaseBehaviors, saveSupabaseCounseling, deleteSupabaseCounseling, loadSupabaseCounselings, saveSupabaseAssessment, deleteSupabaseAssessment, loadSupabaseAssessments } from '../lib/supabaseDataRepository';
import { SCHOOL_SUBJECTS } from '../data/subjects';
import { useAuth } from './AuthContext';
import {
  initialSchoolSetting,
  initialStudents,
} from '../data/initialData';
import {
  Assessment,
  AttendanceRecord,
  BehaviorRecord,
  CounselingRecord,
  Journal,
  SchoolSetting,
  Student,
  StudentJournalEntry,
  Teacher,
} from '../types';

interface DataContextType {
  students: Student[];
  teachers: Teacher[];
  classes: string[];
  subjects: string[];
  extracurriculars: string[];
  addTeacher: (teacher: Omit<Teacher, 'id'>) => Promise<void>;
  updateTeacher: (id: string, partial: Partial<Teacher>) => Promise<void>;
  deleteTeacher: (id: string) => Promise<void>;
  addClass: (name: string) => Promise<void>;
  deleteClass: (name: string) => Promise<void>;
  addSubject: (name: string) => Promise<void>;
  deleteSubject: (name: string) => Promise<void>;
  addExtracurricular: (name: string) => Promise<void>;
  deleteExtracurricular: (name: string) => Promise<void>;
  attendances: AttendanceRecord[];
  attendanceSessions: AttendanceSession[];
  journals: Journal[];
  studentJournals: StudentJournalEntry[];
  behaviors: BehaviorRecord[];
  counselings: CounselingRecord[];
  assessments: Assessment[];
  settings: SchoolSetting;
  isSyncing: boolean;
  simulationMode: boolean;
  simulationReady: boolean;
  simulationError: string | null;
  setSimulationMode: (enabled: boolean) => Promise<void>;
  saveAttendance: (record: AttendanceRecord, onProgress?: (progress: number) => void) => Promise<void>;
  deleteAttendance: (record: AttendanceRecord) => Promise<void>;
  addJournal: (journal: Omit<Journal, 'id' | 'createdAt'>) => Promise<void>;
  updateJournal: (id: string, partial: Partial<Journal>) => Promise<void>;
  deleteJournal: (id: string) => Promise<void>;
  addBehavior: (behavior: Omit<BehaviorRecord, 'id'>) => Promise<void>;
  updateBehavior: (id: string, partial: Partial<BehaviorRecord>) => Promise<void>;
  deleteBehavior: (id: string) => Promise<void>;
  addCounseling: (counseling: Omit<CounselingRecord, 'id'>) => Promise<void>;
  updateCounseling: (id: string, partial: Partial<CounselingRecord>) => Promise<void>;
  deleteCounseling: (id: string) => Promise<void>;
  saveAssessment: (assessment: Assessment) => Promise<void>;
  addStudent: (student: Omit<Student, 'id'>) => Promise<void>;
  updateStudent: (id: string, partial: Partial<Student>) => Promise<void>;
  deleteStudent: (id: string) => Promise<void>;
  updateSettings: (partial: Partial<SchoolSetting>) => Promise<void>;
  refreshData: () => void;
}

const DataContext = createContext<DataContextType | null>(null);

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(`sipadu_${key}`);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, data: T) {
  try {
    localStorage.setItem(`sipadu_${key}`, JSON.stringify(data));
  } catch (e) {
    console.error('LocalStorage write error:', e);
  }
}


async function syncStudentExamDirectoryRecord(student: Student | null, studentId: string, isAdmin: boolean, previousNisn?: string) {
  if (!isAdmin) return;
  const ref = doc(db, 'studentExamDirectory', studentId);
  const lookup = collection(db, 'studentLoginLookup');
  if (previousNisn && previousNisn !== student?.nisn) await deleteDoc(doc(lookup, await studentNisnHash(previousNisn)));
  if (!student || student.status !== 'Aktif' || !student.name?.trim() || !student.className?.trim()) {
    await deleteDoc(ref);
    if (student?.nisn) await deleteDoc(doc(lookup, await studentNisnHash(student.nisn)));
    return;
  }
  await setDoc(ref, { id: studentId, name: student.name.trim().toLocaleUpperCase('id-ID'), className: student.className.trim(), status: 'Aktif' });
  if (student.nisn?.trim()) await setDoc(doc(lookup, await studentNisnHash(student.nisn.trim())), {
    studentId, nisn: student.nisn.trim()
  });
}

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, currentUser } = useAuth();
  const [students, setStudents] = useState<Student[]>(() => loadLocal('students', initialStudents));
  // Teacher directory is canonical in Supabase; never hydrate dummy Firebase/local seed names.
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<string[]>([...SCHOOL_CLASSES]);

  // The official staff directory comes only from public.tenaga_pendidik.
  // An empty table is a valid result and must clear any stale local/Firebase demo list.
  useEffect(() => {
    if (!currentUser) {
      setTeachers([]);
      return;
    }
    let active = true;
    void loadSupabaseTeachers().then((list) => {
      if (!active) return;
      setTeachers(list);
      saveLocal('teachers', list);
    }).catch((error) => {
      if (!active) return;
      setTeachers([]);
      saveLocal('teachers', []);
      console.error('Daftar tenaga pendidik Supabase gagal dimuat:', error);
    });
    return () => { active = false; };
  }, [currentUser?.uid]);

  // Read the canonical student directory from Supabase independently of the UI login bypass.
  // A blocked/empty response never replaces the existing local list with an empty array.
  useEffect(() => {
    let active = true;
    const loadStudentsFromSupabase = async () => {
      try {
        const list = await loadSupabaseStudents(students);
        if (!active || list.length === 0) return;
        setStudents(list);
        saveLocal('students', list);
      } catch (error) {
        if (active) {
          console.warn('Gagal memuat data siswa dari Supabase; data lokal dipertahankan:', error);
        }
      }
    };
    void loadStudentsFromSupabase();
    return () => { active = false; };
  }, []);

  // Read canonical class levels from Supabase independently of staff login.
  // The public SELECT policy on public.kelas allows this read during temporary login bypass.
  useEffect(() => {
    let active = true;
    const loadClassesFromSupabase = async () => {
      const { data, error } = await supabase.from('kelas').select('nama,tingkat').order('tingkat');
      if (!active) return;
      if (error) {
        console.warn('Gagal memuat master kelas Supabase; memakai daftar kelas bawaan:', error.message);
        return;
      }
      const names = (data || []).map((row) => String(row.nama || '').trim()).filter(Boolean);
      if (names.length) {
        setClasses(names);
        saveLocal('classes', names);
      }
    };
    void loadClassesFromSupabase();
    return () => { active = false; };
  }, []);
  const [subjects, setSubjects] = useState<string[]>(() => [...SCHOOL_SUBJECTS]);
  const [extracurriculars, setExtracurriculars] = useState<string[]>(() => loadLocal('extracurriculars', ['Pramuka', 'Tahfidz', 'Hadroh', 'Olahraga']));
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [journals, setJournals] = useState<Journal[]>([]);
  const [studentJournals, setStudentJournals] = useState<StudentJournalEntry[]>([]);
  const [behaviors, setBehaviors] = useState<BehaviorRecord[]>([]);
  const [counselings, setCounselings] = useState<CounselingRecord[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [settings, setSettings] = useState<SchoolSetting>(() =>
    loadLocal('settings', initialSchoolSetting)
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [simulationMode, setSimulationMode] = useState(false);
  const [simulationReadyForUid, setSimulationReadyForUid] = useState<string | null>(null);
  const [simulationError, setSimulationError] = useState<string | null>(null);

  // Pengaturan sekolah dibaca dan disimpan melalui Supabase.
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    void loadSupabaseSchoolSetting().then((setting) => {
      if (!active || !setting) return;
      setSettings(setting);
      saveLocal('settings', setting);
    }).catch((error) => {
      if (active) console.warn('Gagal memuat pengaturan sekolah Supabase:', error);
    });
    return () => { active = false; };
  }, [currentUser?.uid]);

  // Master mata pelajaran dan ekstrakurikuler bersumber dari Supabase.
  // Jika tabel belum dapat dibaca, daftar bawaan/local tetap dipertahankan.
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    void loadSupabaseMasterLists().then((master) => {
      if (!active) return;
      if (master.subjects.length) {
        setSubjects(master.subjects);
        saveLocal('subjects', master.subjects);
      }
      if (master.extracurriculars.length) {
        setExtracurriculars(master.extracurriculars);
        saveLocal('extracurriculars', master.extracurriculars);
      }
    }).catch((error) => {
      if (active) console.warn('Gagal memuat master data Supabase; data lokal dipertahankan:', error);
    });
    return () => { active = false; };
  }, [currentUser?.uid]);

  // All operational records now load from Supabase. Firebase Auth remains separate.
  const refreshOperationalData = async () => {
    const [attendanceRows, sessionRows, journalRows, studentNotes, behaviorRows, counselingRows, assessmentRows] =
      await Promise.all([
        loadAttendanceDays(),
        loadAttendanceSessions(),
        loadSupabaseJournals(),
        loadSupabaseStudentJournalNotes(),
        loadSupabaseBehaviors(),
        loadSupabaseCounselings(),
        loadSupabaseAssessments(),
      ]);
    setAttendances(attendanceRows);
    setAttendanceSessions(sessionRows);
    setJournals(journalRows);
    setStudentJournals(studentNotes);
    setBehaviors(behaviorRows);
    setCounselings(counselingRows);
    setAssessments(assessmentRows);
    saveLocal('attendances', attendanceRows);
    saveLocal('attendance_sessions', sessionRows);
    saveLocal('journals', journalRows);
    saveLocal('student_journals', studentNotes);
    saveLocal('behaviors', behaviorRows);
    saveLocal('counselings', counselingRows);
    saveLocal('assessments', assessmentRows);
  };

  useEffect(() => {
    if (!currentUser) {
      setSimulationRoutingEnabled(false);
      setSimulationMode(false);
      setSimulationReadyForUid(null);
      setSimulationError(null);
      setIsSyncing(false);
      return;
    }

    let active = true;
    setSimulationReadyForUid(null);
    setSimulationError(null);
    setSimulationRoutingEnabled(false);
    setIsSyncing(true);

    void (async () => {
      try {
        const enabled = await loadSupabaseSimulationMode(currentUser.uid);
        if (!active) return;
        setSimulationRoutingEnabled(enabled);
        setSimulationMode(enabled);
        await refreshOperationalData();
        if (active) setSimulationReadyForUid(currentUser.uid);
      } catch (error) {
        if (!active) return;
        setSimulationRoutingEnabled(false);
        setSimulationMode(false);
        setSimulationError(
          error instanceof Error
            ? `Mode Simulasi gagal dimuat: ${error.message}`
            : 'Mode Simulasi gagal dimuat. Akses data dihentikan untuk mencegah salah penyimpanan.',
        );
        setSimulationReadyForUid(currentUser.uid);
      } finally {
        if (active) setIsSyncing(false);
      }
    })();

    return () => { active = false; };
  }, [currentUser?.uid]);

  // Presensi dibaca ulang dari Supabase setelah simpan atau hapus, agar status terbaru langsung tampil.
  const refreshAttendanceData = async () => {
    const [attendanceRows, sessionRows] = await Promise.all([loadAttendanceDays(), loadAttendanceSessions()]);
    setAttendances(attendanceRows);
    setAttendanceSessions(sessionRows);
    saveLocal('attendances', attendanceRows);
    saveLocal('attendance_sessions', sessionRows);
  };

  // Attendance and student journal notes are persisted in Supabase.
  const saveAttendance = async (record: AttendanceRecord, onProgress?: (progress: number) => void) => {
    await saveAttendanceBatch(record, onProgress);
    await refreshAttendanceData();

    // Catatan siswa dimuat di belakang layar agar guru tidak menunggu.
    void loadSupabaseStudentJournalNotes().then((noteRows) => {
      setStudentJournals(noteRows);
      saveLocal('student_journals', noteRows);
    }).catch((error) => console.warn('Gagal memuat ulang catatan siswa:', error));

    onProgress?.(100);
  };

  const deleteAttendance = async (record: AttendanceRecord) => {
    await deleteAttendanceBatch(record);
    await refreshAttendanceData();
    void loadSupabaseStudentJournalNotes().then((noteRows) => {
      setStudentJournals(noteRows);
      saveLocal('student_journals', noteRows);
    }).catch((error) => console.warn('Gagal memuat ulang catatan siswa:', error));
  };

  // Teacher journals
  const addJournal = async (journalData: Omit<Journal, 'id' | 'createdAt'>) => {
    const newJournal: Journal = { ...journalData, id: '', createdAt: new Date().toISOString() };
    const id = await saveSupabaseJournal(newJournal);
    const saved = { ...newJournal, id };
    setJournals((previous) => {
      const next = [saved, ...previous];
      saveLocal('journals', next);
      return next;
    });
  };

  const updateJournal = async (id: string, partial: Partial<Journal>) => {
    const existing = journals.find((item) => item.id === id);
    if (!existing) throw new Error('Jurnal tidak ditemukan.');
    const updated = { ...existing, ...partial, id };
    const savedId = await saveSupabaseJournal(updated);
    const saved = { ...updated, id: savedId };
    setJournals((previous) => {
      const next = previous.map((item) => item.id === id ? saved : item);
      saveLocal('journals', next);
      return next;
    });
  };

  const deleteJournal = async (id: string) => {
    await deleteSupabaseJournal(id);
    setJournals((previous) => {
      const next = previous.filter((item) => item.id !== id);
      saveLocal('journals', next);
      return next;
    });
  };

  // Student behavior notes
  const addBehavior = async (data: Omit<BehaviorRecord, 'id'>) => {
    const id = await saveSupabaseBehavior({ ...data, id: '' });
    const saved = { ...data, id };
    setBehaviors((previous) => {
      const next = [saved, ...previous];
      saveLocal('behaviors', next);
      return next;
    });
  };

  const updateBehavior = async (id: string, partial: Partial<BehaviorRecord>) => {
    const existing = behaviors.find((item) => item.id === id);
    if (!existing) throw new Error('Catatan perilaku tidak ditemukan.');
    const updated = { ...existing, ...partial, id };
    const savedId = await saveSupabaseBehavior(updated);
    const saved = { ...updated, id: savedId };
    setBehaviors((previous) => {
      const next = previous.map((item) => item.id === id ? saved : item);
      saveLocal('behaviors', next);
      return next;
    });
  };

  const deleteBehavior = async (id: string) => {
    await deleteSupabaseBehavior(id);
    setBehaviors((previous) => {
      const next = previous.filter((item) => item.id !== id);
      saveLocal('behaviors', next);
      return next;
    });
  };

  // Counseling records
  const addCounseling = async (data: Omit<CounselingRecord, 'id'>) => {
    const id = await saveSupabaseCounseling({ ...data, id: '' });
    const saved = { ...data, id };
    setCounselings((previous) => {
      const next = [saved, ...previous];
      saveLocal('counselings', next);
      return next;
    });
  };

  const updateCounseling = async (id: string, partial: Partial<CounselingRecord>) => {
    const existing = counselings.find((item) => item.id === id);
    if (!existing) throw new Error('Data konseling tidak ditemukan.');
    const updated = { ...existing, ...partial, id };
    const savedId = await saveSupabaseCounseling(updated);
    const saved = { ...updated, id: savedId };
    setCounselings((previous) => {
      const next = previous.map((item) => item.id === id ? saved : item);
      saveLocal('counselings', next);
      return next;
    });
  };

  const deleteCounseling = async (id: string) => {
    await deleteSupabaseCounseling(id);
    setCounselings((previous) => {
      const next = previous.filter((item) => item.id !== id);
      saveLocal('counselings', next);
      return next;
    });
  };

  // Assessment headers and student scores
  const saveAssessment = async (assessment: Assessment) => {
    await saveSupabaseAssessment(assessment);
    const [assessmentRows] = await Promise.all([loadSupabaseAssessments()]);
    setAssessments(assessmentRows);
    saveLocal('assessments', assessmentRows);
  };

  const assertMasterDataWritable = () => {
    if (simulationMode) {
      throw new Error('Data master hanya dapat diubah saat Mode Simulasi nonaktif.');
    }
  };

  const refreshTeachersFromSupabase = async () => {
    const list = await loadSupabaseTeachers();
    setTeachers(list);
    saveLocal('teachers', list);
  };
  const addTeacher = async (data: Omit<Teacher, 'id'>) => {
    assertMasterDataWritable();
    await saveSupabaseTeacher(data);
    await refreshTeachersFromSupabase();
  };
  const updateTeacher = async (id: string, partial: Partial<Teacher>) => {
    assertMasterDataWritable();
    const existing = teachers.find((teacher) => teacher.id === id);
    if (!existing) throw new Error('Data tenaga pendidik tidak ditemukan di Supabase.');
    await saveSupabaseTeacher({ ...existing, ...partial, id });
    await refreshTeachersFromSupabase();
  };
  const deleteTeacher = async (id: string) => {
    assertMasterDataWritable();
    await deleteSupabaseTeacher(id);
    await refreshTeachersFromSupabase();
  };
  const saveMasterList = async (key: 'classes' | 'subjects' | 'extracurriculars', values: string[]) => {
    assertMasterDataWritable();
    if (key === 'classes') {
      setClasses([...SCHOOL_CLASSES]);
      saveLocal('classes', [...SCHOOL_CLASSES]);
      return;
    }
    const current = key === 'subjects' ? subjects : extracurriculars;
    const normalized = [...new Set(values.map((name) => name.trim()).filter(Boolean))];
    try {
      for (const name of current.filter((item) => !normalized.includes(item))) {
        await deleteSupabaseMasterItem(key, name);
      }
      for (const name of normalized.filter((item) => !current.includes(item))) {
        await addSupabaseMasterItem(key, name);
      }
      const refreshed = await loadSupabaseMasterLists();
      setSubjects(refreshed.subjects);
      setExtracurriculars(refreshed.extracurriculars);
      saveLocal('subjects', refreshed.subjects);
      saveLocal('extracurriculars', refreshed.extracurriculars);
    } catch (error) {
      console.error('Gagal memperbarui master data Supabase:', error);
      // Re-read the database after a partial operation so the UI never claims
      // a local-only change was saved successfully.
      try {
        const refreshed = await loadSupabaseMasterLists();
        setSubjects(refreshed.subjects);
        setExtracurriculars(refreshed.extracurriculars);
      } catch (readError) {
        console.warn('Gagal memuat ulang master data Supabase:', readError);
      }
      throw error;
    }
  };
  const addClass = async (_name: string) => { setClasses([...SCHOOL_CLASSES]); };
  const deleteClass = async (_name: string) => { setClasses([...SCHOOL_CLASSES]); };
  const addSubject = async (name: string) => { if (name.trim() && !subjects.includes(name.trim())) await saveMasterList('subjects', [...subjects, name.trim()]); };
  const deleteSubject = async (name: string) => { await saveMasterList('subjects', subjects.filter((x) => x !== name)); };
  const addExtracurricular = async (name: string) => { if (name.trim() && !extracurriculars.includes(name.trim())) await saveMasterList('extracurriculars', [...extracurriculars, name.trim()]); };
  const deleteExtracurricular = async (name: string) => { await saveMasterList('extracurriculars', extracurriculars.filter((x) => x !== name)); };

  // Students: Supabase is the canonical source; Firestore is retained only
  // as a compatibility bridge for the existing Students exam directory.
  const isDirectoryAdmin = currentUser?.role === 'super_admin' &&
    firebaseUser?.email?.toLowerCase() === 'amiruddin@smpialwasi-maros.sch.id';

  const refreshStudentsFromSupabase = async () => {
    const list = await loadSupabaseStudents(students);
    setStudents(list);
    saveLocal('students', list);
    return list;
  };

  const syncExamDirectorySafely = async (
    student: Student | null,
    studentId: string,
    previousNisn?: string,
  ) => {
    if (!isDirectoryAdmin) return;
    try {
      await syncStudentExamDirectoryRecord(student, studentId, true, previousNisn);
    } catch (error) {
      console.warn('Data siswa tersimpan di Supabase, tetapi direktori ujian Students belum tersinkron:', error);
    }
  };

  const addStudent = async (studentData: Omit<Student, 'id'>) => {
    assertMasterDataWritable();
    const saved = await saveSupabaseStudent(studentData);
    const list = await refreshStudentsFromSupabase();
    const created = list.find((student) => student.id === String(saved.id));
    if (created) await syncExamDirectorySafely(created, created.id);
  };

  const updateStudent = async (id: string, partial: Partial<Student>) => {
    assertMasterDataWritable();
    if (!/^\d+$/.test(id)) throw new Error('ID siswa bukan ID numerik Supabase yang valid.');
    const current = students.find((student) => student.id === id);
    if (!current) throw new Error('Data siswa tidak ditemukan di Supabase.');
    const updatedStudent = { ...current, ...partial, id };
    await saveSupabaseStudent(updatedStudent);
    const list = await refreshStudentsFromSupabase();
    const savedStudent = list.find((student) => student.id === id) || updatedStudent;
    await syncExamDirectorySafely(savedStudent, id, current.nisn);
  };

  const deleteStudent = async (id: string) => {
    assertMasterDataWritable();
    if (!/^\d+$/.test(id)) throw new Error('ID siswa bukan ID numerik Supabase yang valid.');
    const current = students.find((student) => student.id === id);
    await deleteSupabaseStudent(id);
    await refreshStudentsFromSupabase();
    await syncExamDirectorySafely(null, id, current?.nisn);
  };

  const changeSimulationMode = async (enabled: boolean) => {
    if (!currentUser?.uid) throw new Error('Akun belum aktif.');
    await saveSupabaseSimulationMode(currentUser.uid, enabled);
    setSimulationRoutingEnabled(enabled);
    setSimulationMode(enabled);
    window.location.reload();
  };

  // Settings: persist first, then update the UI from the confirmed Supabase write.
  const updateSettings = async (partial: Partial<SchoolSetting>) => {
    assertMasterDataWritable();
    await saveSupabaseSchoolSettingModel(partial);
    setSettings((prev) => {
      const updated = { ...prev, ...partial };
      saveLocal('settings', updated);
      return updated;
    });
  };

  const refreshData = () => {
    void refreshStudentsFromSupabase().catch((error) => console.warn('Refresh data siswa Supabase:', error));
    void refreshOperationalData().catch((error) => console.warn('Refresh data operasional Supabase:', error));
    void loadSupabaseMasterLists().then((master) => {
      setSubjects(master.subjects);
      setExtracurriculars(master.extracurriculars);
    }).catch((error) => console.warn('Refresh master data Supabase:', error));
    void loadSupabaseSchoolSetting().then((setting) => {
      if (setting) { setSettings(setting); saveLocal('settings', setting); }
    }).catch((error) => console.warn('Refresh pengaturan Supabase:', error));
  };

  return (
    <DataContext.Provider
      value={{
        students,
        teachers,
        classes,
        subjects,
        extracurriculars,
        addTeacher, updateTeacher, deleteTeacher,
        addClass, deleteClass, addSubject, deleteSubject,
        addExtracurricular, deleteExtracurricular,
        attendances,
        attendanceSessions,
        journals,
        studentJournals,
        behaviors,
        counselings,
        assessments,
        settings,
        isSyncing,
        simulationMode,
        simulationReady: !currentUser || simulationReadyForUid === currentUser.uid,
        simulationError,
        setSimulationMode: changeSimulationMode,
        saveAttendance,
        deleteAttendance,
        addJournal,
        updateJournal,
        deleteJournal,
        addBehavior,
        updateBehavior,
        deleteBehavior,
        addCounseling,
        updateCounseling,
        deleteCounseling,
        saveAssessment,
        addStudent,
        updateStudent,
        deleteStudent,
        updateSettings,
        refreshData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within DataProvider');
  return context;
};
