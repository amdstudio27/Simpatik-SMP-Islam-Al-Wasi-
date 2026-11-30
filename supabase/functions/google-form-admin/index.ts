// Staff-only Google Forms exam management API. Data tables remain RLS/service-role only.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS' };
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const staffRoles=new Set(['admin','super_admin','kepala_sekolah','operator','guru','wali_kelas','guru_bk']);
const classLevels=new Set(['VII','VIII','IX']);
const relation=(v:any)=>Array.isArray(v)?v[0]:v;

Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST')return json({error:'Metode tidak didukung.'},405);
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const jwt=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!url||!key||!jwt)return json({error:'Sesi staf tidak tersedia.'},401);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:authData,error:authError}=await admin.auth.getUser(jwt);
  const user=authData.user;
  if(authError||!user)return json({error:'Sesi staf tidak tersedia.'},401);
  const {data:profile,error:profileError}=await admin.from('profil').select('peran,nama').eq('id',user.id).maybeSingle();
  if(profileError||!profile||!staffRoles.has(String(profile.peran||'')))return json({error:'Akses hanya untuk staf sekolah.'},403);
  let body:any;try{body=await req.json();}catch{return json({error:'Permintaan tidak valid.'},400);}
  const action=String(body.action||'');

  if(action==='list'){
    const {data:exams,error}=await admin.from('google_form_exams').select('*').order('created_at',{ascending:false});
    if(error)return json({error:'Daftar ujian Google Form belum dapat dimuat.'},500);
    const ids=(exams||[]).map(row=>row.id);
    const {data:results}=ids.length?await admin.from('google_form_results').select('exam_id,score,total,student_id').in('exam_id',ids):{data:[]};
    const {data:controls}=ids.length?await admin.from('google_form_exam_participants').select('exam_id,student_id,blocked,reset_version,owner_uid,started_at,completed_at').in('exam_id',ids):{data:[]};
    const counts=new Map<string,{results:number;participants:number}>();
    (results||[]).forEach(row=>{const c=counts.get(String(row.exam_id))||{results:0,participants:0};c.results++;counts.set(String(row.exam_id),c);});
    (controls||[]).forEach(row=>{const c=counts.get(String(row.exam_id))||{results:0,participants:0};c.participants++;counts.set(String(row.exam_id),c);});
    return json({exams:(exams||[]).map(row=>({...row,counts:counts.get(String(row.id))||{results:0,participants:0}}))});
  }

  if(action==='save'){
    const formId=String(body.formId||'').trim();
    const title=String(body.title||'').trim();
    const classLevel=String(body.classLevel||'');
    if(!formId||!title||!classLevels.has(classLevel))return json({error:'Lengkapi ID Form, judul, dan kelas ujian.'},400);
    const metadata=body.metadata&&typeof body.metadata==='object'?body.metadata:{};
    const row={
      form_id:formId,title,class_level:classLevel,subject:String(body.subject||''),
      status:String(body.status||'Draft'),
      start_at:body.startAt||null,end_at:body.endAt||null,
      metadata:{...metadata,className:String(metadata.className||''),examType:String(metadata.examType||'ASAS'),formUrl:String(metadata.formUrl||'https://docs.google.com/forms/d/'+formId+'/viewform'),duration:Number(metadata.duration||60),enableSchedule:Boolean(metadata.enableSchedule),enableCountdown:Boolean(metadata.enableCountdown),enablePenalty:Boolean(metadata.enablePenalty),penaltyMinutes:Number(metadata.penaltyMinutes||0),updatedBy:profile.nama||user.email||''},
      updated_at:new Date().toISOString(),
    };
    if(body.id){
      const {data,error}=await admin.from('google_form_exams').update(row).eq('id',String(body.id)).select('*').single();
      if(error)return json({error:'Perubahan ujian belum dapat disimpan.'},500);
      return json({success:true,exam:data});
    }
    const id=String(body.id||crypto.randomUUID());
    const {data,error}=await admin.from('google_form_exams').insert({...row,id,metadata:{...row.metadata,createdBy:profile.nama||user.email||''}}).select('*').single();
    if(error)return json({error:'Ujian Google Form belum dapat dibuat.'},500);
    return json({success:true,exam:data});
  }

  if(action==='delete'){
    const id=String(body.examId||'');
    if(!id)return json({error:'ID ujian tidak valid.'},400);
    const {error}=await admin.from('google_form_exams').delete().eq('id',id);
    if(error)return json({error:'Ujian belum dapat dihapus.'},500);
    // Results have FK ON DELETE SET NULL and title/student snapshots, so they remain available.
    return json({success:true});
  }

  if(action==='results'){
    const examId=String(body.examId||'');
    const {data,error}=await admin.from('google_form_results').select('id,exam_id,form_id,response_id,student_id,student_name,nisn,class_name,subject,exam_title,score,total,submitted_at,metadata').eq('exam_id',examId).order('submitted_at',{ascending:false});
    if(error)return json({error:'Hasil ujian belum dapat dimuat.'},500);
    return json({results:data||[]});
  }

  if(action==='controls'){
    const examId=String(body.examId||'');
    const {data,error}=await admin.from('google_form_exam_participants').select('exam_id,student_id,blocked,reset_version,owner_uid,started_at,completed_at').eq('exam_id',examId);
    if(error)return json({error:'Kontrol peserta belum dapat dimuat.'},500);
    return json({participants:data||[]});
  }

  if(action==='participant-control'){
    const examId=String(body.examId||''),studentId=Number(body.studentId);
    const control=String(body.control||'');
    if(!examId||!Number.isInteger(studentId)||studentId<=0||!['block','unblock','reset'].includes(control))return json({error:'Kontrol peserta tidak valid.'},400);
    const {data:current}=await admin.from('google_form_exam_participants').select('blocked,reset_version,owner_uid').eq('exam_id',examId).eq('student_id',studentId).maybeSingle();
    const nextVersion=Number(current?.reset_version||0)+1;
    const reset=control==='reset';
    const payload={
      exam_id:examId,student_id:studentId,blocked:control==='block'?true:control==='unblock'?false:false,
      reset_version:nextVersion,owner_uid:reset?null:current?.owner_uid||null,
      started_at:reset?null:current?.started_at||null,completed_at:reset?null:current?.completed_at||null,updated_at:new Date().toISOString(),
    };
    const {error:upsertError}=await admin.from('google_form_exam_participants').upsert(payload,{onConflict:'exam_id,student_id'});
    if(upsertError)return json({error:'Kontrol peserta gagal disimpan.'},500);
    await admin.from('google_form_participant_tokens').delete().eq('exam_id',examId).eq('student_id',studentId);
    if(reset)await admin.from('google_form_results').delete().eq('exam_id',examId).eq('student_id',studentId);
    return json({success:true,resetVersion:nextVersion});
  }

  return json({error:'Aksi tidak dikenal.'},400);
});
