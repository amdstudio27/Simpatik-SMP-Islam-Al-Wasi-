import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { studentNisnHash } from '../lib/studentLookup';
import { SCHOOL_CLASSES } from '../lib/classes';
import { supabase } from '../lib/supabase';
import { loadSupabaseStudents, loadSupabaseTeachers, saveSupabaseTeacher, deleteSupabaseTeacher, loadSupabaseMasterLists, addSupabaseMasterItem, deleteSupabaseMasterItem } from '../lib/supabaseDataRepository';
import { SCHOOL_SUBJECTS } from '../data/subjects';
import { useAuth } from './AuthContext';
import {
  initialAssessments,
  initialAttendances,
  initialBehaviors,
  initialCounseling,
  initialJournals,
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
  journals: Journal[];
  studentJournals: StudentJournalEntry[];
  behaviors: BehaviorRecord[];
  counselings: CounselingRecord[];
  assessments: Assessment[];
  settings: SchoolSetting;
  isSyncing: boolean;
  saveAttendance: (record: AttendanceRecord) => Promise<void>;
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

async function reconcileStudentExamDirectory(students: Student[], isAdmin: boolean) {
  if (!isAdmin) return;
  const active = students.filter(s => s.status === 'Aktif' && s.name?.trim() && s.className?.trim());
  const directory = collection(db, 'studentExamDirectory');
  const lookup = collection(db, 'studentLoginLookup');
  const [existing, existingLookups] = await Promise.all([getDocs(directory), getDocs(lookup)]);
  const activeIds = new Set(active.map(s => s.id));
  const activeLookupIds = new Set(await Promise.all(active.filter(s => s.nisn?.trim()).map(s => studentNisnHash(s.nisn.trim()))));
  await Promise.all(existing.docs.filter(item => !activeIds.has(item.id)).map(item => deleteDoc(item.ref)));
  await Promise.all(existingLookups.docs.filter(item => !activeLookupIds.has(item.id)).map(item => deleteDoc(item.ref)));
  await Promise.all(active.map(student => syncStudentExamDirectoryRecord(student, student.id, true)));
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
  const [attendances, setAttendances] = useState<AttendanceRecord[]>(() =>
    loadLocal('attendances', initialAttendances)
  );
  const [journals, setJournals] = useState<Journal[]>(() =>
    loadLocal('journals', initialJournals)
  );
  const [studentJournals, setStudentJournals] = useState<StudentJournalEntry[]>(() =>
    loadLocal('student_journals', [])
  );
  const [behaviors, setBehaviors] = useState<BehaviorRecord[]>(() =>
    loadLocal('behaviors', initialBehaviors)
  );
  const [counselings, setCounselings] = useState<CounselingRecord[]>(() =>
    loadLocal('counselings', initialCounseling)
  );
  const [assessments, setAssessments] = useState<Assessment[]>(() =>
    loadLocal('assessments', initialAssessments)
  );
  const [settings, setSettings] = useState<SchoolSetting>(() =>
    loadLocal('settings', initialSchoolSetting)
  );
  const [isSyncing, setIsSyncing] = useState(false);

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

  // Sync with Firestore only after a verified school account has logged in
  useEffect(() => {
    if (!firebaseUser || firebaseUser.isAnonymous || !currentUser) {
      setIsSyncing(false);
      return;
    }
    setIsSyncing(true);

    // Listen to Attendance collection
    const unsubAttendance = onSnapshot(
      collection(db, 'attendance'),
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => d.data() as AttendanceRecord);
          setAttendances(list);
          saveLocal('attendances', list);
        }
      },
      (error) => {
        console.warn('Firestore attendance snapshot offline mode:', error.message);
      }
    );

    // Listen to Journals
    const unsubJournals = onSnapshot(
      collection(db, 'journals'),
      (snapshot) => {
        if (!snapshot.empty) {
          const documents = snapshot.docs.map((d) => d.data() as Journal & Partial<StudentJournalEntry>);
          const studentNotes = documents.filter((item) => item.recordType === 'student_note') as StudentJournalEntry[];
          const teacherJournals = documents.filter((item) => item.recordType !== 'student_note') as Journal[];
          setJournals(teacherJournals);
          saveLocal('journals', teacherJournals);
          setStudentJournals(studentNotes);
          saveLocal('student_journals', studentNotes);
        }
      },
      (error) => {
        console.warn('Firestore journals snapshot offline mode:', error.message);
      }
    );

    // Listen to Behaviors
    const unsubBehaviors = onSnapshot(
      collection(db, 'behaviors'),
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => d.data() as BehaviorRecord);
          setBehaviors(list);
          saveLocal('behaviors', list);
        }
      },
      (error) => {
        console.warn('Firestore behaviors snapshot offline mode:', error.message);
      }
    );

    // Listen to Counseling
    const unsubCounseling = onSnapshot(
      collection(db, 'counseling'),
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => d.data() as CounselingRecord);
          setCounselings(list);
          saveLocal('counselings', list);
        }
      },
      (error) => {
        console.warn('Firestore counseling snapshot offline mode:', error.message);
      }
    );

    // Listen to Assessments
    const unsubAssessments = onSnapshot(
      collection(db, 'assessments'),
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => d.data() as Assessment);
          setAssessments(list);
          saveLocal('assessments', list);
        }
      },
      (error) => {
        console.warn('Firestore assessments snapshot offline mode:', error.message);
      }
    );

    // Daftar tenaga pendidik dibaca dari Supabase, bukan koleksi demo Firestore.
    const unsubClasses = onSnapshot(collection(db, 'master_classes'), (snapshot) => {
      setClasses([...SCHOOL_CLASSES]); saveLocal('classes', [...SCHOOL_CLASSES]);
    }, (error) => console.warn('Firestore classes snapshot:', error.message));
    // Mata pelajaran dan ekstrakurikuler kini dibaca dari Supabase (lihat useEffect khusus).

    // Listen to Students
    const isDirectoryAdmin = currentUser?.role === 'super_admin' && firebaseUser.email?.toLowerCase() === 'amiruddin@smpialwasi-maros.sch.id';
    const unsubStudents = onSnapshot(
      collection(db, 'students'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id } as Student));
        setStudents(list);
        saveLocal('students', list);
        void reconcileStudentExamDirectory(list, isDirectoryAdmin).catch(error => console.warn('Sinkronisasi direktori ujian:', error));
      },
      (error) => {
        console.warn('Firestore students snapshot offline mode:', error.message);
      }
    );

    setIsSyncing(false);

    return () => {
      unsubAttendance();
      unsubJournals();
      unsubBehaviors();
      unsubCounseling();
      unsubAssessments();
      unsubStudents();
      unsubClasses();
    };
  }, [firebaseUser?.uid, firebaseUser?.isAnonymous, currentUser?.role]);

  // Save Attendance
  const saveAttendance = async (record: AttendanceRecord) => {
    setAttendances((prev) => {
      const idx = prev.findIndex((a) => a.id === record.id);
      const updated = idx >= 0 ? prev.map((a, i) => (i === idx ? record : a)) : [record, ...prev];
      saveLocal('attendances', updated);
      return updated;
    });

    const noteEntries = Object.entries(record.notes || {}).map(([studentId, rawNote]) => {
      const note = String(rawNote || '').trim();
      const student = students.find((item) => item.id === studentId);
      const id = `student-note-${encodeURIComponent(record.id)}-${encodeURIComponent(studentId)}`;
      return { id, studentId, studentName: student?.name || studentId, note };
    });

    setStudentJournals((previous) => {
      const next = previous.filter((entry) => entry.sourceAttendanceId !== record.id);
      const additions = noteEntries.filter((entry) => entry.note).map((entry): StudentJournalEntry => ({
        id: entry.id,
        recordType: 'student_note',
        sourceAttendanceId: record.id,
        studentId: entry.studentId,
        studentName: entry.studentName,
        className: record.className,
        date: record.date,
        subject: record.subject || 'Mata Pelajaran',
        note: entry.note,
        teacherId: record.recordedBy,
        teacherName: record.recordedByName,
        createdAt: new Date().toISOString(),
      }));
      const updated = [...additions, ...next];
      saveLocal('student_journals', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'attendance', record.id), record);
      await Promise.all(noteEntries.map((entry) => {
        if (!entry.note) return deleteDoc(doc(db, 'journals', entry.id));
        const studentNote: StudentJournalEntry = {
          id: entry.id,
          recordType: 'student_note',
          sourceAttendanceId: record.id,
          studentId: entry.studentId,
          studentName: entry.studentName,
          className: record.className,
          date: record.date,
          subject: record.subject || 'Mata Pelajaran',
          note: entry.note,
          teacherId: record.recordedBy,
          teacherName: record.recordedByName,
          createdAt: new Date().toISOString(),
        };
        return setDoc(doc(db, 'journals', entry.id), studentNote);
      }));
      try {
        await setDoc(doc(db, 'attendance_history', `${record.id}-${Date.now()}`), { ...record, submittedAt: new Date().toISOString() });
      } catch (historyError) {
        console.warn('Attendance history could not be saved:', historyError);
      }
    } catch (e) {
      console.warn('Saved attendance to local storage (offline mode):', e);
    }
  };

  // Journals
  const addJournal = async (journalData: Omit<Journal, 'id' | 'createdAt'>) => {
    const newJournal: Journal = {
      ...journalData,
      id: `jrn-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setJournals((prev) => {
      const updated = [newJournal, ...prev];
      saveLocal('journals', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'journals', newJournal.id), newJournal);
    } catch (e) {
      console.warn('Saved journal locally (offline mode):', e);
    }
  };

  const updateJournal = async (id: string, partial: Partial<Journal>) => {
    setJournals((prev) => {
      const updated = prev.map((j) => (j.id === id ? { ...j, ...partial } : j));
      saveLocal('journals', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'journals', id), partial, { merge: true });
    } catch (e) {
      console.warn('Updated journal locally:', e);
    }
  };

  const deleteJournal = async (id: string) => {
    setJournals((prev) => {
      const updated = prev.filter((j) => j.id !== id);
      saveLocal('journals', updated);
      return updated;
    });

    try {
      await deleteDoc(doc(db, 'journals', id));
    } catch (e) {
      console.warn('Deleted journal locally:', e);
    }
  };

  // Behavior Records
  const addBehavior = async (behaviorData: Omit<BehaviorRecord, 'id'>) => {
    const newRec: BehaviorRecord = {
      ...behaviorData,
      id: `beh-${Date.now()}`,
    };
    setBehaviors((prev) => {
      const updated = [newRec, ...prev];
      saveLocal('behaviors', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'behaviors', newRec.id), newRec);
    } catch (e) {
      console.warn('Saved behavior locally:', e);
    }
  };

  const updateBehavior = async (id: string, partial: Partial<BehaviorRecord>) => {
    setBehaviors((prev) => {
      const updated = prev.map((b) => (b.id === id ? { ...b, ...partial } : b));
      saveLocal('behaviors', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'behaviors', id), partial, { merge: true });
    } catch (e) {
      console.warn('Updated behavior locally:', e);
    }
  };

  const deleteBehavior = async (id: string) => {
    setBehaviors((prev) => {
      const updated = prev.filter((b) => b.id !== id);
      saveLocal('behaviors', updated);
      return updated;
    });

    try {
      await deleteDoc(doc(db, 'behaviors', id));
    } catch (e) {
      console.warn('Deleted behavior locally:', e);
    }
  };

  // Counseling Records
  const addCounseling = async (counselingData: Omit<CounselingRecord, 'id'>) => {
    const newRec: CounselingRecord = {
      ...counselingData,
      id: `cns-${Date.now()}`,
    };
    setCounselings((prev) => {
      const updated = [newRec, ...prev];
      saveLocal('counselings', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'counseling', newRec.id), newRec);
    } catch (e) {
      console.warn('Saved counseling locally:', e);
    }
  };

  const updateCounseling = async (id: string, partial: Partial<CounselingRecord>) => {
    setCounselings((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, ...partial } : c));
      saveLocal('counselings', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'counseling', id), partial, { merge: true });
    } catch (e) {
      console.warn('Updated counseling locally:', e);
    }
  };

  const deleteCounseling = async (id: string) => {
    setCounselings((prev) => {
      const updated = prev.filter((c) => c.id !== id);
      saveLocal('counselings', updated);
      return updated;
    });

    try {
      await deleteDoc(doc(db, 'counseling', id));
    } catch (e) {
      console.warn('Deleted counseling locally:', e);
    }
  };

  // Assessments
  const saveAssessment = async (assessment: Assessment) => {
    setAssessments((prev) => {
      const idx = prev.findIndex((a) => a.id === assessment.id);
      const updated = idx >= 0 ? prev.map((a, i) => (i === idx ? assessment : a)) : [assessment, ...prev];
      saveLocal('assessments', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'assessments', assessment.id), assessment);
    } catch (e) {
      console.warn('Saved assessment locally:', e);
    }
  };

  const refreshTeachersFromSupabase = async () => {
    const list = await loadSupabaseTeachers();
    setTeachers(list);
    saveLocal('teachers', list);
  };
  const addTeacher = async (data: Omit<Teacher, 'id'>) => {
    await saveSupabaseTeacher(data);
    await refreshTeachersFromSupabase();
  };
  const updateTeacher = async (id: string, partial: Partial<Teacher>) => {
    const existing = teachers.find((teacher) => teacher.id === id);
    if (!existing) throw new Error('Data tenaga pendidik tidak ditemukan di Supabase.');
    await saveSupabaseTeacher({ ...existing, ...partial, id });
    await refreshTeachersFromSupabase();
  };
  const deleteTeacher = async (id: string) => {
    await deleteSupabaseTeacher(id);
    await refreshTeachersFromSupabase();
  };
  const saveMasterList = async (key: 'classes' | 'subjects' | 'extracurriculars', values: string[]) => {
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

  // Students
  const addStudent = async (studentData: Omit<Student, 'id'>) => {
    const newStudent: Student = {
      ...studentData,
      id: `std-${Date.now()}`,
    };
    setStudents((prev) => {
      const updated = [...prev, newStudent];
      saveLocal('students', updated);
      return updated;
    });

    await setDoc(doc(db, 'students', newStudent.id), newStudent);
    await syncStudentExamDirectoryRecord(newStudent, newStudent.id, currentUser?.role === 'super_admin' && firebaseUser?.email?.toLowerCase() === 'amiruddin@smpialwasi-maros.sch.id');
  };

  const updateStudent = async (id: string, partial: Partial<Student>) => {
    const current = students.find(s => s.id === id);
    const updatedStudent = { ...(current || { id, name: '', className: '', status: 'menunggu' }), ...partial, id } as Student;
    await setDoc(doc(db, 'students', id), partial, { merge: true });
    await syncStudentExamDirectoryRecord(updatedStudent, id, currentUser?.role === 'super_admin' && firebaseUser?.email?.toLowerCase() === 'amiruddin@smpialwasi-maros.sch.id', current?.nisn);
    setStudents((prev) => {
      const updated = prev.map((s) => (s.id === id ? updatedStudent : s));
      saveLocal('students', updated);
      return updated;
    });
  };

  const deleteStudent = async (id: string) => {
    const current = students.find(s => s.id === id);
    await deleteDoc(doc(db, 'students', id));
    await syncStudentExamDirectoryRecord(null, id, currentUser?.role === 'super_admin' && firebaseUser?.email?.toLowerCase() === 'amiruddin@smpialwasi-maros.sch.id', current?.nisn);
    setStudents((prev) => {
      const updated = prev.filter((s) => s.id !== id);
      saveLocal('students', updated);
      return updated;
    });
  };

  // Settings
  const updateSettings = async (partial: Partial<SchoolSetting>) => {
    setSettings((prev) => {
      const updated = { ...prev, ...partial };
      saveLocal('settings', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'settings', 'main-setting'), partial, { merge: true });
    } catch (e) {
      console.warn('Updated settings locally:', e);
    }
  };

  const refreshData = () => {
    setStudents(loadLocal('students', initialStudents));
    setAttendances(loadLocal('attendances', initialAttendances));
    setJournals(loadLocal('journals', initialJournals));
    setStudentJournals(loadLocal('student_journals', []));
    setBehaviors(loadLocal('behaviors', initialBehaviors));
    setCounselings(loadLocal('counselings', initialCounseling));
    setAssessments(loadLocal('assessments', initialAssessments));
    void loadSupabaseMasterLists().then((master) => {
      if (master.subjects.length) setSubjects(master.subjects);
      if (master.extracurriculars.length) setExtracurriculars(master.extracurriculars);
    }).catch((error) => console.warn('Refresh master data Supabase:', error));
    setSettings(loadLocal('settings', initialSchoolSetting));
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
        journals,
        studentJournals,
        behaviors,
        counselings,
        assessments,
        settings,
        isSyncing,
        saveAttendance,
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
