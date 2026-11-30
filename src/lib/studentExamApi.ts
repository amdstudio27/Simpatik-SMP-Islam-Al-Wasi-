import { supabaseStudent } from './supabase';

export interface StudentExamListItem {
  id: string;
  title: string;
  examType: string;
  subject: string;
  classLevel: string;
  duration: number;
  startAt: string | null;
  endAt: string | null;
  instructions: string;
  status: string;
  questionCount: number;
  attempt: null | {
    status: string;
    score: number | null;
    total: number | null;
    percent: number | null;
    grading_issue: string | null;
    reset_version: number;
    owner_uid: string | null;
  };
}
export interface StudentExamQuestion {
  id: string;
  order: number;
  prompt: string;
  options: string[];
  type: string;
  points: number;
}
export interface StudentExamResult {
  score?: number | null;
  total?: number | null;
  percent?: number | null;
  gradingIssue?: string | null;
  autoSubmitted?: boolean;
  alreadySubmitted?: boolean;
  submittedAt?: string | null;
}
export interface StudentExamStartResult {
  participantId: string;
  exam: StudentExamListItem;
  questions: StudentExamQuestion[];
  startedAt: string;
  deadlineAt: string;
  answers: Record<string, number>;
}

async function invokeStudentExam<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabaseStudent.functions.invoke('student-exam', {
    body: { action, ...payload },
  });
  if (error) {
    console.error('Student exam API error:', error.message);
    throw new Error('Layanan ujian siswa tidak dapat dihubungi. Periksa koneksi dan coba lagi.');
  }
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export function listStudentExams(): Promise<{ exams: StudentExamListItem[] }> {
  return invokeStudentExam('list');
}
export function startStudentExam(examId: string): Promise<StudentExamStartResult> {
  return invokeStudentExam('start', { examId });
}
export function saveStudentExamAnswers(examId: string, answers: Record<string, number>): Promise<{ success: boolean; savedAt: string }> {
  return invokeStudentExam('save', { examId, answers });
}
export function submitStudentExam(examId: string, answers: Record<string, number>): Promise<StudentExamResult> {
  return invokeStudentExam('submit', { examId, answers });
}
export function getStudentExamResult(examId: string): Promise<StudentExamResult> {
  return invokeStudentExam('result', { examId });
}
