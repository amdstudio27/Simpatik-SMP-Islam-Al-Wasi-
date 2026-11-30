// Staff-only controls for SIMPATIK exam attempts: block/unblock/reset.
import { createClient } from 'npm:@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const staff=new Set(['admin','super_admin','kepala_sekolah','operator','guru','wali_kelas']);
Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
  if(req.method!=='POST')return json({error:'Metode tidak didukung.'},405);
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const jwt=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!url||!key||!jwt)return json({error:'Sesi staf tidak tersedia.'},401);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authError}=await admin.auth.getUser(jwt);if(authError||!auth.user)return json({error:'Sesi staf tidak tersedia.'},401);
  const {data:profile,error:profileError}=await admin.from('profil').select('peran').eq('id',auth.user.id).maybeSingle();
  if(profileError||!profile||!staff.has(String(profile.peran||'')))return json({error:'Akses hanya untuk staf sekolah.'},403);
  let body:any;try{body=await req.json();}catch{return json({error:'Permintaan tidak valid.'},400);}
  const examId=String(body.examId||''),studentId=Number(body.studentId),action=String(body.action||'');
  if(!examId||!Number.isInteger(studentId)||studentId<=0||!['block','unblock','reset'].includes(action))return json({error:'Data kontrol peserta tidak valid.'},400);
  const {data:participant,error:readError}=await admin.from('ujian_peserta').select('id,status,reset_version,kontrol,owner_uid').eq('ujian_id',examId).eq('siswa_id',studentId).maybeSingle();
  if(readError)return json({error:'Data peserta belum dapat dibaca.'},500);
  const resetVersion=Number(participant?.reset_version||0)+1;
  const reset=action==='reset'||action==='unblock';
  const blocked=action==='block';
  const control={...(participant?.kontrol&&typeof participant.kontrol==='object'?participant.kontrol:{}),blocked,resetAt:reset?new Date().toISOString():null,resetBy:auth.user.id};
  const update={
    ujian_id:examId,siswa_id:studentId,status:blocked?'diblokir':'belum_mulai',reset_version:resetVersion,
    owner_uid:reset||blocked?null:participant?.owner_uid||null,
    mulai_at:reset||blocked?null:undefined,selesai_at:reset||blocked?null:undefined,
    skor:reset?null:blocked?participant?.status==='selesai'?undefined:null:undefined,
    total:reset?null:undefined,percent:reset?null:undefined,grading_issue:reset?null:undefined,graded_at:reset?null:undefined,
    submit_payload:reset?null:undefined,kontrol:control,updated_at:new Date().toISOString(),
  };
  const {data:saved,error:updateError}=await admin.from('ujian_peserta').upsert(update,{onConflict:'ujian_id,siswa_id'}).select('id').single();
  if(updateError)return json({error:'Kontrol peserta gagal disimpan.'},500);
  if(reset&&saved?.id){const {error:deleteError}=await admin.from('ujian_jawaban').delete().eq('peserta_id',saved.id);if(deleteError)return json({error:'Kontrol tersimpan, tetapi jawaban lama belum dapat dihapus.'},500);}
  return json({success:true,status:blocked?'diblokir':'belum_mulai',resetVersion});
});
