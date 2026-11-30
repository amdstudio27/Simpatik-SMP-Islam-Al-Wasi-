import { supabaseStudent } from './supabase';
export interface StudentGoogleFormExam {
  id:string;title:string;examType:string;subject:string;className:string;classLevel:string;formId:string;formUrl:string;
  enableSchedule:boolean;startAt:string|null;endAt:string|null;enableCountdown:boolean;duration:number;enablePenalty:boolean;penaltyMinutes:number;status:string;
  control?:{blocked:boolean;reset_version:number;started_at:string|null;completed_at:string|null}|null;
  result?:{score:number;total:number;submitted_at:string;response_id:string}|null;
}
async function invoke<T>(action:string,payload:Record<string,unknown>={}):Promise<T>{
  const {data,error}=await supabaseStudent.functions.invoke('google-form-student',{body:{action,...payload}});
  if(error){console.warn('Student Google Form API:',error.message);throw new Error('Layanan Ujian Form tidak dapat dihubungi.');}
  if(data?.error)throw new Error(String(data.error));
  return data as T;
}
export function listStudentGoogleFormExams(){return invoke<{exams:StudentGoogleFormExam[]}>('list');}
export function createStudentGoogleFormToken(examId:string){return invoke<{participantCode:string;formUrl:string;exam:StudentGoogleFormExam;expiresAt:string;resetVersion:number}>('token',{examId});}
export function getStudentGoogleFormStatus(examId:string){return invoke<{blocked:boolean;resetVersion:number;startedAt:string|null;completedAt:string|null;result:StudentGoogleFormExam['result']}>('status',{examId});}
