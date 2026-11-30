import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename=fileURLToPath(import.meta.url);
const __dirname=path.dirname(__filename);

async function startServer(){
  const app=express();
  const port=Number(process.env.PORT||3000);
  const isProd=process.env.NODE_ENV==='production';
  const allowedOrigins=new Set([
    'https://amdstudio27.github.io',
    'https://amiruddin-stack.github.io',
    'http://localhost:3000',
    ...(process.env.ALLOWED_ORIGINS||'').split(',').map(v=>v.trim()).filter(Boolean),
  ]);
  app.use((req:Request,res:Response,next:NextFunction)=>{
    const origin=req.headers.origin||'';
    if(allowedOrigins.has(origin)){
      res.setHeader('Access-Control-Allow-Origin',origin);
      res.setHeader('Vary','Origin');
      res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
    }
    if(req.method==='OPTIONS'){res.status(204).end();return;}
    next();
  });
  app.use(express.json({limit:'256kb'}));

  app.get('/api/health',(_req,res)=>{
    res.json({ok:true,service:'SIMPATIK_BACKEND',supabaseConfigured:Boolean(process.env.SUPABASE_URL&&process.env.SUPABASE_SERVICE_ROLE_KEY),backend:'supabase-edge-functions'});
  });

  // Legacy Firebase routes are intentionally retired; replacements live in Supabase Edge Functions.
  const retired=(replacement:string)=>(_req:Request,res:Response)=>res.status(410).json({success:false,message:'Endpoint lama sudah dipindahkan ke Supabase. Gunakan '+replacement+'.'});
  app.post('/api/student-register',retired('Edge Function student-registration'));
  app.post('/api/student-login',retired('Edge Function student-login'));
  app.post('/api/student-status',retired('Supabase table siswa dengan RLS'));
  app.post('/api/grade-exam',retired('Edge Function student-exam dan admin-exam-grading'));
  app.post('/api/google-form-participant-token',retired('Edge Function google-form-student'));
  app.post('/api/google-form-result',retired('Edge Function google-form-webhook'));

  if(!isProd){
    const {createServer:createViteServer}=await import('vite');
    const vite=await createViteServer({server:{middlewareMode:true,hmr:false},appType:'spa'});
    app.use(vite.middlewares);
  }else{
    const distDir=path.join(__dirname,'dist');
    app.use(express.static(distDir));
    app.get('*',(_req,res)=>res.sendFile(path.join(distDir,'index.html')));
  }
  app.listen(port,'0.0.0.0',()=>console.log('SIMPATIK server berjalan di http://0.0.0.0:'+port));
}
void startServer();
