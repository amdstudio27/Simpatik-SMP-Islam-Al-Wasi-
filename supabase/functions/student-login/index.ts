// Login siswa SIMPATIK: NISN + tanggal lahir -> sesi Supabase.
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

const GAGAL = 'NISN atau tanggal lahir tidak sesuai, atau akun belum disetujui.';

async function rateLimitKeyHash(ip: string, nisn: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ip}:${nisn}`));
  return Array.from(new Uint8Array(signature), value => value.toString(16).padStart(2, '0')).join('');
}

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

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return json({ error: 'Konfigurasi server belum lengkap.' }, 500);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Rate limit disimpan atomik di PostgreSQL agar berlaku lintas instance.
  // IP dan NISN tidak disimpan mentah; key menggunakan HMAC dengan secret server.
  const ip = req.headers.get('cf-connecting-ip')
    || req.headers.get('x-real-ip')
    || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
  const keyHash = await rateLimitKeyHash(ip, nisn, serviceKey);
  const { data: allowed, error: rateError } = await admin.rpc('check_student_login_rate_limit', {
    p_key_hash: keyHash,
    p_limit: 8,
    p_window_seconds: 600,
  });
  if (rateError) {
    console.error('Rate limit login siswa gagal:', rateError.message);
    return json({ error: 'Layanan login sedang bermasalah. Coba kembali nanti.' }, 500);
  }
  if (allowed !== true) return json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' }, 429);

  const { data: siswa, error } = await admin
    .from('siswa')
    .select('id, nama, nis, nisn, jenis_kelamin, status, user_id, tanggal_lahir, kelas:kelas(nama)')
    .eq('nisn', nisn)
    .maybeSingle();
  if (error) {
    console.error('Lookup login siswa gagal:', error.message);
    return json({ error: 'Terjadi kesalahan pada server.' }, 500);
  }

  // Pesan seragam untuk NISN tidak ditemukan, belum disetujui, atau tanggal lahir salah.
  if (!siswa || siswa.status !== 'disetujui') return json({ error: GAGAL }, 401);
  if (siswa.tanggal_lahir && siswa.tanggal_lahir !== tanggalLahir) return json({ error: GAGAL }, 401);

  const classInfo = Array.isArray(siswa.kelas) ? siswa.kelas[0] : siswa.kelas;
  if (!classInfo?.nama) return json({ error: 'Data kelas siswa belum lengkap. Hubungi admin sekolah.' }, 409);

  const email = `${nisn}@siswa.simpatik.invalid`;
  let authUser: { id: string; email?: string | null; app_metadata?: Record<string, unknown> } | null = null;

  if (siswa.user_id) {
    const { data: existing, error: existingError } = await admin.auth.admin.getUserById(String(siswa.user_id));
    if (existingError || !existing.user) return json({ error: GAGAL }, 401);
    authUser = existing.user;
  } else {
    const created = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { peran: 'siswa', siswa_id: String(siswa.id), nama: siswa.nama },
    });
    if (!created.error && created.data.user) {
      authUser = created.data.user;
    } else {
      // Retry-safe: jika user sudah dibuat pada percobaan sebelumnya, ambil hanya
      // akun dengan app_metadata peran dan siswa_id yang cocok; jangan mengambil akun lain.
      const { data: listed, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (listError) {
        console.error('Membaca akun login siswa gagal:', listError.message);
        return json({ error: 'Gagal membuat sesi. Hubungi admin sekolah.' }, 500);
      }
      authUser = listed.users.find(user => user.email?.toLowerCase() === email.toLowerCase()) ?? null;
      if (!authUser) {
        console.error('Membuat akun login siswa gagal:', created.error?.message);
        return json({ error: 'Gagal membuat sesi. Hubungi admin sekolah.' }, 500);
      }
    }
  }

  if (
    authUser.app_metadata?.peran !== 'siswa'
    || String(authUser.app_metadata?.siswa_id ?? '') !== String(siswa.id)
    || authUser.email?.toLowerCase() !== email.toLowerCase()
  ) {
    return json({ error: GAGAL }, 401);
  }

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data?.properties?.hashed_token;
  const linkedUser = link.data?.user;
  if (link.error || !tokenHash || !linkedUser || linkedUser.id !== authUser.id) {
    console.error('Generate sesi login siswa gagal:', link.error?.message);
    return json({ error: 'Gagal membuat sesi. Hubungi admin sekolah.' }, 500);
  }

  if (!siswa.user_id) {
    const { data: linked, error: linkStudentError } = await admin
      .from('siswa')
      .update({ user_id: authUser.id })
      .eq('id', siswa.id)
      .is('user_id', null)
      .select('user_id')
      .maybeSingle();
    if (linkStudentError) {
      console.error('Menghubungkan akun ke data siswa gagal:', linkStudentError.message);
      return json({ error: 'Gagal menghubungkan akun. Hubungi admin sekolah.' }, 500);
    }
    if (!linked) {
      const { data: currentLink, error: currentLinkError } = await admin.from('siswa').select('user_id').eq('id', siswa.id).maybeSingle();
      if (currentLinkError || currentLink?.user_id !== authUser.id) {
        console.error('Akun siswa sudah terhubung ke pengguna lain atau gagal diverifikasi.');
        return json({ error: GAGAL }, 401);
      }
    }
  }

  return json({
    token_hash: tokenHash,
    type: 'magiclink',
    siswa: {
      id: String(siswa.id),
      user_id: authUser.id,
      status: 'disetujui',
      name: siswa.nama,
      nis: siswa.nis ?? '',
      nisn: siswa.nisn ?? '',
      gender: siswa.jenis_kelamin ?? '',
      className: classInfo.nama,
    },
  });
});
