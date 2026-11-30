// Public endpoint for Apps Script, protected by a shared secret. It does not accept Supabase JWTs.
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function safeEqual(a:string,b:string){
  const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);
  if(x.length!==y.length)return false;
  let mismatch=0;for(let i=0;i<x.length;i++)mismatch|=x[i]^y[i];
  return mismatch===0;
}
Deno.serve(async(req:Request)=>{
  if(req.method!=='POST')return json({error:'Metode tidak didukung.'},405);
  const secret=Deno.env.get('GOOGLE_FORM_WEBHOOK_SECRET')||'';
  const supplied=req.headers.get('x-simpatik-webhook-secret')||'';
  if(!secret||!supplied||!safeEqual(secret,supplied))return json({error:'Akses webhook tidak sah.'},401);
  let body:any;try{body=await req.json();}catch{return json({error:'Data webhook tidak valid.'},400);}
  const formId=String(body.formId||''),responseId=String(body.responseId||''),token=String(body.token||'');
  const score=Number(body.score),total=Number(body.total);
  const submittedAt=body.submittedAt?new Date(String(body.submittedAt)).toISOString():new Date().toISOString();
  if(!formId||!responseId||!token||!Number.isFinite(score)||!Number.isFinite(total)||total<=0||score<0||score>total)return json({error:'Data hasil ujian tidak lengkap.'},400);
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!key)return json({error:'Konfigurasi server belum tersedia.'},503);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  const tokenHash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  const {createClient}=await import('npm:@supabase/supabase-js@2');
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await admin.rpc('consume_google_form_result',{p_token_hash:tokenHash,p_form_id:formId,p_response_id:responseId,p_score:score,p_total:total,p_submitted_at:submittedAt});
  if(error){console.error('Google Form webhook consume error:',error.message);return json({error:'Token peserta tidak valid, kedaluwarsa, atau hasil sudah tercatat.'},409);}
  return json({success:true,alreadyProcessed:Boolean(data?.alreadyProcessed)});
});
