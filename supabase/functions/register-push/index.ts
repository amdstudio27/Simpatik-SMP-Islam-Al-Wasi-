import { createClient } from 'npm:@supabase/supabase-js@2';
// @ts-expect-error Supabase Edge Runtime resolves npm: imports; the browser TypeScript build does not.
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const allowedOrigins = new Set([
  'https://amdstudio27.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);
const allowedStaffRoles = new Set(['admin', 'super_admin', 'kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk']);
const firebaseProjectId = 'gen-lang-client-0150709110';
const firebaseApiKey = 'AIzaSyC7Xq-asMHPPi_a-Rwn4ID0mPWi0oTzJWw';
const firebaseJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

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

  let body: { app_id?: unknown; student_id?: unknown; nisn?: unknown; subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Data pendaftaran notifikasi tidak valid.' }, 400, origin);
  }

  const appId = body?.app_id;
  const audienceByApp: Record<string, string> = { utama: 'staf', students: 'siswa', report: 'report' };
  if (typeof appId !== 'string' || !(appId in audienceByApp)) return json({ error: 'Aplikasi tidak dikenal.' }, 400, origin);

  const authorization = req.headers.get('authorization') || '';
  const token = authorization.replace(/^Bearer\\s+/i, '');
  if (!token) return json({ error: 'Sesi pengguna tidak tersedia. Silakan masuk kembali.' }, 401, origin);

  if (appId === 'students') {
    let firebasePayload: Record<string, unknown>;
    try {
      const verified = await jwtVerify(token, firebaseJwks, {
        issuer: 'https://securetoken.google.com/' + firebaseProjectId,
        audience: firebaseProjectId,
      });
      firebasePayload = verified.payload as Record<string, unknown>;
    } catch {
      return json({ error: 'Sesi siswa tidak valid.' }, 401, origin);
    }

    const studentId = typeof body.student_id === 'string' ? body.student_id : '';
    const nisn = typeof body.nisn === 'string' ? body.nisn.trim() : '';
    if (!studentId || !nisn || nisn.length > 30 || !firebasePayload.sub) {
      return json({ error: 'Identitas siswa tidak lengkap.' }, 400, origin);
    }

    const firebaseInfo = firebasePayload.firebase as { sign_in_provider?: string } | undefined;
    if (firebaseInfo?.sign_in_provider === 'anonymous') {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nisn));
      const lookupId = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
      const databaseId = 'ai-studio-sipadusmpislamal-6c38b5b8-a9ba-49da-8bdd-3764317c8ef1';
      const documentsUrl = 'https://firestore.googleapis.com/v1/projects/' + firebaseProjectId + '/databases/' + databaseId + '/documents';
      const firestoreHeaders = { Authorization: 'Bearer ' + token };
      const lookupResponse = await fetch(documentsUrl + '/studentLoginLookup/' + lookupId + '?key=' + firebaseApiKey, { headers: firestoreHeaders });
      if (!lookupResponse.ok) return json({ error: 'Data siswa tidak dapat diverifikasi.' }, 403, origin);
      const lookup = await lookupResponse.json();
      if (lookup.fields?.studentId?.stringValue !== studentId || lookup.fields?.nisn?.stringValue !== nisn) {
        return json({ error: 'Identitas siswa tidak cocok.' }, 403, origin);
      }
      const directoryResponse = await fetch(documentsUrl + '/studentExamDirectory/' + encodeURIComponent(studentId) + '?key=' + firebaseApiKey, { headers: firestoreHeaders });
      if (!directoryResponse.ok) return json({ error: 'Akun siswa tidak ditemukan.' }, 403, origin);
      const directory = await directoryResponse.json();
      if (directory.fields?.status?.stringValue !== 'Aktif') return json({ error: 'Akun siswa tidak aktif.' }, 403, origin);
    } else if (firebasePayload.role !== 'student' || firebasePayload.studentId !== studentId) {
      return json({ error: 'Token tidak terhubung dengan akun siswa ini.' }, 403, origin);
    }
  } else {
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
