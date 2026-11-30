// Student-facing Google Form exam API. It returns no private database rows except the student's own result/control.
import { createClient } from 'npm:@supabase/supabase-js@2';
const corsHeaders={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const classLevel=(grade:number)=>grade===7?'VII':grade===8?'VIII':grade===9?'IX':'';
const relation=(v:any)=>Array.isArray(v)?v[0]:v;
async function hmacHash(value:string,secret:string){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value));
  return Array.from(new Uint8Array(sig),v=>v.toString(16).padStart(2,'0')).join('');
}
function examPayload(row:any){
  const meta=row.metadata||{};
  return {id:String(row.id),title:String(row.title||''),examType:String(meta.examType||'ASAS'),subject:String(row.subject||''),
    className:String(meta.className||row.class_level),classLevel:String(row.class_level),formId:String(row.form_id),
    formUrl:String(meta.formUrl||'https://docs.google.com/forms/d/'+row.form_id+'/viewform'),
    enableSchedule:Boolean(meta.enableSchedule),startAt:row.start_at||null,endAt:row.end_at||null,
    enableCountdown:meta.enableCountdown!==false,duration:Number(meta.duration||60),enablePenalty:Boolean(meta.enablePenalty),penaltyMinutes:Number(meta.penaltyMinutes||3),status:String(row.status||'')};
}
function scheduleValid(exam:any,now:number){
  const meta=exam.metadata||{},enabled=Boolean(meta.enableSchedule);
  return !enabled||((!exam.start_at||new Date(exam.start_at).getTime()<=now)&&(!exam.end_at||new Date(exam.end_at).getTime()>=now));
}
Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST')return json({error:'Metode tidak didukung.'},405);
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const jwt=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!url||!key||!jwt)return json({error:'Sesi siswa tidak tersedia.'},401);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:authData,error:authError}=await admin.auth.getUser(jwt);
  const user=authData.user;
  if(authError||!user||user.app_metadata?.peran!=='siswa'||!user.app_metadata?.siswa_id)return json({error:'Akses hanya untuk akun siswa.'},403);
  const {data:student,error:studentError}=await admin.from('siswa').select('id,user_id,nama,nisn,kelas_id,status,kelas:kelas(tingkat,nama)').eq('user_id',user.id).maybeSingle();
  if(studentError||!student||String(student.id)!==String(user.app_metadata.siswa_id)||student.status!=='disetujui')return json({error:'Data siswa belum valid atau belum disetujui.'},403);
  const level=classLevel(Number(relation(student.kelas)?.tingkat));
  if(!level)return json({error:'Kelas siswa belum valid.'},403);
  let body:any;try{body=await req.json();}catch{return json({error:'Permintaan tidak valid.'},400);}
  const action=String(body.action||''),examId=String(body.examId||''),now=Date.now();

  if(action==='list'){
    const {data:exams,error}=await admin.from('google_form_exams').select('*').eq('class_level',level).eq('status','Aktif').order('start_at',{ascending:true,nullsFirst:true});
    if(error)return json({error:'Daftar Ujian Form belum dapat dimuat.'},500);
    const available=(exams||[]).filter(row=>scheduleValid(row,now));
    const ids=available.map(row=>row.id);
    const [controls,results]=ids.length?await Promise.all([
      admin.from('google_form_exam_participants').select('exam_id,blocked,reset_version,started_at,completed_at').eq('student_id',student.id).in('exam_id',ids),
      admin.from('google_form_results').select('exam_id,score,total,submitted_at').eq('student_id',student.id).in('exam_id',ids),
    ]):[{data:[]},{data:[]}];
    const controlMap=new Map((controls.data||[]).map(row=>[String(row.exam_id),row]));
    const resultMap=new Map((results.data||[]).map(row=>[String(row.exam_id),row]));
    return json({exams:available.map(row=>({...examPayload(row),control:controlMap.get(String(row.id))||null,result:resultMap.get(String(row.id))||null}))});
  }

  if(!examId)return json({error:'ID ujian tidak valid.'},400);
  const {data:exam,error:examError}=await admin.from('google_form_exams').select('*').eq('id',examId).eq('class_level',level).eq('status','Aktif').maybeSingle();
  if(examError||!exam)return json({error:'Ujian tidak tersedia untuk kelas Anda.'},404);
  if(!scheduleValid(exam,now))return json({error:'Ujian di luar jadwal.'},403);
  const {data:control}=await admin.from('google_form_exam_participants').select('blocked,reset_version,owner_uid,started_at,completed_at').eq('exam_id',examId).eq('student_id',student.id).maybeSingle();
  if(control?.blocked)return json({error:'Akses ujian dibatasi guru.'},403);
  const {data:result}=await admin.from('google_form_results').select('score,total,submitted_at,response_id').eq('exam_id',examId).eq('student_id',student.id).maybeSingle();
  if(action==='status')return json({blocked:Boolean(control?.blocked),resetVersion:Number(control?.reset_version||0),startedAt:control?.started_at||null,completedAt:control?.completed_at||null,result:result||null});
  if(action!=='token')return json({error:'Aksi tidak dikenal.'},400);
  if(result)return json({error:'Ujian ini sudah memiliki hasil. Siswa hanya dapat mengerjakan satu kali.'},409);
  const secret=key;
  const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-real-ip')||req.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
  const rateHash=await hmacHash('google-form-token:'+user.id+':'+examId+':'+ip,secret);
  const {data:allowed,error:rateError}=await admin.rpc('check_student_login_rate_limit',{p_key_hash:rateHash,p_limit:6,p_window_seconds:600});
  if(rateError)return json({error:'Layanan token ujian sedang bermasalah.'},500);
  if(allowed!==true)return json({error:'Terlalu banyak permintaan akses ujian. Coba beberapa menit lagi.'},429);
  const tokenBytes=crypto.getRandomValues(new Uint8Array(32));
  const token=Array.from(tokenBytes,v=>v.toString(16).padStart(2,'0')).join('');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  const tokenHash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  const duration=Math.max(1,Math.min(300,Number(exam.metadata?.duration||60)));
  const expiry=new Date(now+(duration+20)*60000).toISOString();
  const resetVersion=Number(control?.reset_version||0);
  const {error:tokenError}=await admin.from('google_form_participant_tokens').insert({
    token_hash:tokenHash,exam_id:exam.id,form_id:exam.form_id,student_id:student.id,nisn:String(student.nisn||''),
    student_name:student.nama,student_class:String(relation(student.kelas)?.nama||''),class_level:level,owner_uid:user.id,expires_at:expiry,reset_version:resetVersion,
  });
  if(tokenError)return json({error:'Kode peserta belum dapat dibuat. Silakan coba kembali.'},500);
  const {error:controlError}=await admin.from('google_form_exam_participants').upsert({
    exam_id:exam.id,student_id:student.id,blocked:false,reset_version:resetVersion,owner_uid:user.id,
    started_at:control?.started_at||new Date(now).toISOString(),completed_at:null,updated_at:new Date(now).toISOString(),
  },{onConflict:'exam_id,student_id'});
  if(controlError){await admin.from('google_form_participant_tokens').delete().eq('token_hash',tokenHash);return json({error:'Status peserta belum dapat disimpan.'},500);}
  return json({participantCode:token,formUrl:examPayload(exam).formUrl,exam:examPayload(exam),expiresAt:expiry,resetVersion});
});
