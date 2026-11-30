import { supabase } from './supabase';

export interface GoogleFormExamRow {
  id:string; form_id:string; title:string; class_level:string; subject:string; status:string;
  start_at:string|null; end_at:string|null; created_at:string; updated_at:string;
  metadata:Record<string,unknown>; counts?:{results:number;participants:number};
}
export interface GoogleFormResultRow {
  id:string; exam_id:string|null; form_id:string; response_id:string; student_id:string;
  student_name:string; nisn:string; class_name:string; subject:string; exam_title:string;
  score:number; total:number; submitted_at:string; metadata:Record<string,unknown>;
}
export interface GoogleFormParticipantControl {
  exam_id:string; student_id:string; blocked:boolean; reset_version:number; owner_uid:string|null;
  started_at:string|null; completed_at:string|null;
}
async function invoke<T>(action:string,payload:Record<string,unknown>={}):Promise<T>{
  const {data,error}=await supabase.functions.invoke('google-form-admin',{body:{action,...payload}});
  if(error){console.error('Google Form admin API:',error.message);throw new Error('Layanan ujian Google Form tidak dapat dihubungi.');}
  if(data?.error)throw new Error(String(data.error));
  return data as T;
}
export function listGoogleFormExams(){return invoke<{exams:GoogleFormExamRow[]}>('list');}
export function saveGoogleFormExam(payload:{id?:string;formId:string;title:string;classLevel:string;subject:string;status:string;startAt:string|null;endAt:string|null;metadata:Record<string,unknown>}){
  return invoke<{success:boolean;exam:GoogleFormExamRow}>('save',payload);
}
export function deleteGoogleFormExam(examId:string){return invoke<{success:boolean}>('delete',{examId});}
export function loadGoogleFormResults(examId:string){return invoke<{results:GoogleFormResultRow[]}>('results',{examId});}
export function loadGoogleFormParticipantControls(examId:string){return invoke<{participants:GoogleFormParticipantControl[]}>('controls',{examId});}
export function setGoogleFormParticipantControl(examId:string,studentId:string,control:'block'|'unblock'|'reset'){
  return invoke<{success:boolean;resetVersion:number}>('participant-control',{examId,studentId,control});
}
