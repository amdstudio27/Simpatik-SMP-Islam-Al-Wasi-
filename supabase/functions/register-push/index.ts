import { createClient } from 'npm:@supabase/supabase-js@2';

const allowedOrigins = new Set([
  'https://amdstudio27.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);
const allowedStaffRoles = new Set(['admin', 'super_admin', 'kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk']);

function json(body: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Vary': 'Origin',
    },
  });
}

function getKeys(name: string, legacyName: string): string {
  const raw = Deno.env.get(name);
  if (raw) {
    try {
      const keys = JSON.parse(raw);
      if (typeof keys.default === 'string') return keys.default;
    } catch {
      // Fall through to the legacy key when the environment is not JSON.
    }
  }
  return Deno.env.get(legacyName) || '';
}

Deno.serve(async req => {
  const origin = req.headers.get('origin') || '';
  if (!allowedOrigins.has(origin)) return new Response('Origin tidak diizinkan.', { status: 403 });
  if (req.method === 'OPTIONS') return json({ ok: true }, 200, origin);
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung.' }, 405, origin);

  const url = Deno.env.get('SUPABASE_URL') || '';
  const secretKey = getKeys('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
  const publishableKey = getKeys('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
  if (!url || !secretKey || !publishableKey) return json({ error: 'Layanan notifikasi belum dikonfigurasi.' }, 503, origin);

  let body: { app_id?: unknown; subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Data pendaftaran notifikasi tidak valid.' }, 400, origin);
  }

  const appId = body?.app_id;
  const audienceByApp: Record<string, string> = { utama: 'staf', students: 'siswa', report: 'report' };
  if (typeof appId !== 'string' || !(appId in audienceByApp)) return json({ error: 'Aplikasi tidak dikenal.' }, 400, origin);

  if (appId !== 'students') {
    const authorization = req.headers.get('authorization') || '';
    const token = authorization.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Sesi staf tidak tersedia. Silakan masuk kembali.' }, 401, origin);
    const userClient = createClient(url, publishableKey, {
      global: { headers: { Authorization: 'Bearer ' + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: 'Sesi staf tidak valid.' }, 401, origin);
    const { data: profile, error: profileError } = await userClient.from('profil').select('peran').eq('id', authData.user.id).maybeSingle();
    if (profileError || !profile || !allowedStaffRoles.has(String(profile.peran || ''))) {
      return json({ error: 'Akun ini tidak diizinkan mendaftarkan notifikasi staf.' }, 403, origin);
    }
  }

  const subscription = body.subscription;
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string') {
    return json({ error: 'Data langganan push tidak lengkap.' }, 400, origin);
  }

  const secretClient = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: saveError } = await secretClient.rpc('register_push_subscription', {
    p_app_id: appId,
    p_audience: audienceByApp[appId],
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
  });
  if (saveError) {
    console.error('Push subscription registration failed:', saveError.message);
    return json({ error: 'Pendaftaran perangkat gagal disimpan.' }, 500, origin);
  }

  return json({ ok: true }, 200, origin);
});
