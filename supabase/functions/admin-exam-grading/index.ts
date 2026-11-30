// Admin/staf regrade endpoint. Only authenticated school staff may call this.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { computeExamGrade, normalizeAnswerKeyIndex, normalizeStudentAnswerIndex } from './_shared/examGrading.ts';

const corsHeaders = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const allowedRoles=new Set(['admin','super_admin','kepala_sekolah','operator','guru','wali_kelas','guru_bk']);
function answerKeyValue(raw: unknown): unknown { return raw && typeof raw === 'object' && 'answer' in (raw as Record<string,unknown>) ? (raw as Record<string,unknown>).answer : raw; }

Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST') return json({error:'Metode tidak didukung.'},405);
  const url=Deno.env.get('SUPABASE_URL'), key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const jwt=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!url||!key||!jwt) return json({error:'Sesi staf tidak tersedia.'},401);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:authData,error:authError}=await admin.auth.getUser(jwt);
  const user=authData.user;
  if(authError||!user) return json({error:'Sesi staf tidak tersedia.'},401);
  const {data:profile,error:profileError}=await admin.from('profil').select('peran').eq('id',user.id).maybeSingle();
  if(profileError||!profile||!allowedRoles.has(String(profile.peran||''))) return json({error:'Akses hanya untuk staf sekolah.'},403);
  let body:{examId?:unknown;attemptId?:unknown};
  try{body=await req.json();}catch{return json({error:'Permintaan tidak valid.'},400);}
  const examId=String(body.examId||'');
  if(!examId) return json({error:'ID ujian tidak valid.'},400);
  let attemptQuery=admin.from('ujian_peserta').select('id,ujian_id,siswa_id,submit_payload,status');
  attemptQuery=attemptQuery.eq('ujian_id',examId);
  if(body.attemptId) attemptQuery=attemptQuery.eq('id',String(body.attemptId));
  const {data:attemptRows,error:attemptError}=await attemptQuery;
  if(attemptError) return json({error:'Data pengerjaan belum dapat dibaca.'},500);
  const attempts=(attemptRows||[]).filter(row=>row.status==='selesai'||row.status==='berlangsung');
  const {data:questionRows,error:questionError}=await admin.from('ujian_soal').select('id,urutan,kunci_snapshot,bobot').eq('ujian_id',examId).order('urutan',{ascending:true});
  if(questionError||!questionRows?.length) return json({error:'Kunci atau paket soal belum tersedia.'},404);
  const qids=questionRows.map(row=>String(row.id));
  const keyMap:Record<string,{answer:unknown;points:unknown}>={};
  const points:Record<string,number>={};
  questionRows.forEach(row=>{keyMap[String(row.id)]={answer:answerKeyValue(row.kunci_snapshot),points:row.bobot};points[String(row.id)]=Number(row.bobot||1);});
  let count=0;
  for(const attempt of attempts){
    const raw=attempt.submit_payload&&typeof attempt.submit_payload==='object'?attempt.submit_payload:{};
    const answers:Record<string,number>={};
    Object.entries(raw as Record<string,unknown>).forEach(([id,value])=>{if(qids.includes(id)){const answer=normalizeStudentAnswerIndex(value);if(answer!==null)answers[id]=answer;}});
    const grade=computeExamGrade(qids,answers,keyMap,points);
    const scored=questionRows.map(row=>{
      const id=String(row.id),answer=answers[id],correct=normalizeAnswerKeyIndex(row.kunci_snapshot),score=answer!==undefined&&correct!==null&&answer===correct?Number(row.bobot||1):0;
      const isCorrect=answer!==undefined&&correct!==null?answer===correct:null;
      return {peserta_id:attempt.id,ujian_soal_id:id,jawaban:answer??null,skor:score,is_correct:isCorrect,updated_at:new Date().toISOString()};
    });
    const {error:answersError}=await admin.from('ujian_jawaban').upsert(scored,{onConflict:'peserta_id,ujian_soal_id'});
    if(answersError) return json({error:'Jawaban belum dapat dinilai ulang.'},500);
    const {error:updateError}=await admin.from('ujian_peserta').update({skor:grade.score,total:grade.total,percent:grade.percent,grading_issue:grade.gradingIssue,graded_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',attempt.id);
    if(updateError) return json({error:'Nilai belum dapat disimpan.'},500);
    count++;
  }
  return json({success:true,gradedCount:count});
});
