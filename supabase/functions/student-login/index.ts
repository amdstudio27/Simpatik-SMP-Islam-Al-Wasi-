// Login siswa SIMPATIK: NISN + tanggal lahir -> sesi Supabase.
// Fungsi ini publik (verify_jwt=false) karena memang yang memverifikasi identitas siswa.
// Deploy: supabase functions deploy student-login --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

// Pembatas percobaan sederhana per instance: maksimal 8 percobaan / 10 menit per IP+NISN.
const attempts = new Map<string, { count: number; resetAt: number }>();
function isLimited(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 8;
}

const GAGAL = 'NISN atau tanggal lahir tidak sesuai, atau akun belum disetujui.';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung.' }, 405);

  let body: { nisn?: unknown; tanggalLahir?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Permintaan tidak valid.' }, 400);
  }

  const nisn = String(body?.nisn ?? '').trim();
  const tanggalLahir = String(body?.tanggalLahir ?? '').trim();
  if (!/^[0-9]{3,30}$/.test(nisn)) return json({ error: 'NISN tidak valid.' }, 400);

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (isLimited(`${ip}:${nisn}`)) {
    return json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' }, 429);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { data: siswa, error } = await admin
    .from('siswa')
    .select('id, nama, status, user_id, tanggal_lahir')
    .eq('nisn', nisn)
    .maybeSingle();
  if (error) return json({ error: 'Terjadi kesalahan pada server.' }, 500);

  // Pesan sama untuk semua kegagalan agar NISN tidak bisa ditebak.
  if (!siswa || siswa.status !== 'disetujui') return json({ error: GAGAL }, 401);
  if (siswa.tanggal_lahir && siswa.tanggal_lahir !== tanggalLahir) return json({ error: GAGAL }, 401);

  const email = `${nisn}@siswa.simpatik.invalid`;

  if (!siswa.user_id) {
    // Akun siswa dibuat server; app_metadata hanya bisa diisi oleh server.
    await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { peran: 'siswa', nama: siswa.nama, siswa_id: siswa.id },
    });
    // Jika gagal karena sudah ada (percobaan sebelumnya), lanjut ke generateLink.
  }

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data?.properties?.hashed_token;
  const user = link.data?.user;
  if (link.error || !tokenHash || !user) {
    return json({ error: 'Gagal membuat sesi. Hubungi admin sekolah.' }, 500);
  }
  if (user.app_metadata?.peran !== 'siswa') return json({ error: GAGAL }, 401);

  if (!siswa.user_id) {
    await admin.from('siswa').update({ user_id: user.id }).eq('id', siswa.id);
  }

  return json({ token_hash: tokenHash, type: 'magiclink', siswa: { id: siswa.id, nama: siswa.nama } });
});
