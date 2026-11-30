// Penanganan pendaftaran siswa yang NISN-nya sudah pernah digunakan.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

async function hmacKey(ip: string, nisn: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`registration:${ip}:${nisn}`));
  return Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ message: 'Metode tidak didukung.' }, 405);
  let body: { nisn?: unknown };
  try { body = await req.json(); } catch { return json({ message: 'Permintaan tidak valid.' }, 400); }
  const nisn = String(body?.nisn ?? '').trim();
  if (!/^[0-9]{3,30}$/.test(nisn)) return json({ message: 'NISN tidak valid.' }, 400);
  const url = Deno.env.get('SUPABASE_URL');
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !secret) return json({ message: 'Konfigurasi server belum lengkap.' }, 500);
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const keyHash = await hmacKey(ip, nisn, secret);
  const { data: allowed, error: limitError } = await admin.rpc('check_student_login_rate_limit', {
    p_key_hash: keyHash, p_limit: 8, p_window_seconds: 600,
  });
  if (limitError) {
    console.error('Rate limit pendaftaran siswa gagal:', limitError.message);
    return json({ message: 'Layanan pendaftaran sedang bermasalah. Coba kembali nanti.' }, 500);
  }
  if (allowed !== true) return json({ message: 'Terlalu banyak percobaan. Coba kembali beberapa menit lagi.' }, 429);

  const { data: existing, error } = await admin.from('siswa').select('id,status').eq('nisn', nisn).maybeSingle();
  if (error) {
    console.error('Lookup duplikat pendaftaran siswa gagal:', error.message);
    return json({ message: 'Tidak dapat memeriksa pendaftaran. Hubungi admin sekolah.' }, 500);
  }
  if (!existing) return json({ message: 'NISN sudah pernah didaftarkan. Hubungi admin sekolah jika pendaftaran masih menunggu.' }, 200);
  // Pesan sama untuk status apa pun, agar endpoint tidak menjadi alat enumerasi NISN/status.
  return json({ message: 'NISN sudah pernah didaftarkan. Hubungi admin sekolah jika pendaftaran masih menunggu.' }, 200);
});
