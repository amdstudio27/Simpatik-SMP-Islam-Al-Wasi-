import { createClient } from 'npm:@supabase/supabase-js@2';
// @ts-expect-error Supabase Edge Runtime resolves npm: imports; the browser TypeScript build does not.
import webpush from 'npm:web-push@3.6.7';

const allowedOrigins = new Set([
  'https://amdstudio27.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);
const allowedManagerRoles = new Set(['admin', 'operator']);
const appPaths: Record<string, string> = {
  utama: '/Simpatik-SMP-Islam-Al-Wasi-/',
  students: '/Simpatik-For-Students/',
  report: '/Simpatik-for-report/',
};
const appIcons: Record<string, string> = {
  utama: '/Simpatik-SMP-Islam-Al-Wasi-/pwa-192x192.png',
  students: '/Simpatik-For-Students/pwa-192x192.png',
  report: '/Simpatik-for-report/icon-192.svg',
};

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
  if (profileError || !profile || !allowedManagerRoles.has(String(profile.peran || ''))) {
    return json({ error: 'Hanya admin dan operator yang dapat mengirim pengumuman.' }, 403, origin);
  }

  let body: { announcement_id?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Data pengumuman tidak valid.' }, 400, origin);
  }
  if (typeof body?.announcement_id !== 'string') return json({ error: 'ID pengumuman tidak valid.' }, 400, origin);

  const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: announcement, error: announcementError } = await admin
    .from('pengumuman')
    .select('id,judul,isi,sasaran,status,diterbitkan_pada,kedaluwarsa_pada')
    .eq('id', body.announcement_id)
    .maybeSingle();
  if (announcementError || !announcement) return json({ error: 'Pengumuman tidak ditemukan.' }, 404, origin);

  const now = Date.now();
  if (announcement.status !== 'terbit' || !announcement.diterbitkan_pada ||
      new Date(announcement.diterbitkan_pada).getTime() > now ||
      (announcement.kedaluwarsa_pada && new Date(announcement.kedaluwarsa_pada).getTime() <= now)) {
    return json({ error: 'Pengumuman belum aktif untuk dikirim.' }, 409, origin);
  }

  const sasaran = Array.isArray(announcement.sasaran) ? announcement.sasaran : [];
  const targetApps = new Set<string>();
  if (sasaran.includes('semua')) {
    Object.keys(appPaths).forEach(app => targetApps.add(app));
  } else {
    if (sasaran.includes('staf') || sasaran.includes('report')) targetApps.add('utama');
    if (sasaran.includes('siswa')) targetApps.add('students');
    if (sasaran.includes('report')) targetApps.add('report');
  }
  if (!targetApps.size) return json({ ok: true, sent: 0, failed: 0, total: 0 }, 200, origin);

  const { data: subscriptions, error: subscriptionsError } = await admin.rpc('list_push_subscriptions', {
    p_app_ids: [...targetApps],
  });
  if (subscriptionsError) {
    console.error('Could not load push subscriptions:', subscriptionsError.message);
    return json({ error: 'Daftar perangkat penerima tidak dapat dimuat.' }, 500, origin);
  }
  if (!subscriptions?.length) return json({ ok: true, sent: 0, failed: 0, total: 0 }, 200, origin);

  const { data: vapidRows, error: vapidError } = await admin.rpc('get_push_vapid_keys');
  const vapid = Array.isArray(vapidRows) ? vapidRows[0] : null;
  if (vapidError || !vapid?.public_key || !vapid?.private_key) {
    console.error('VAPID keys are unavailable:', vapidError?.message || 'empty key set');
    return json({ error: 'Kunci notifikasi belum tersedia di Vault.' }, 503, origin);
  }

  webpush.setVapidDetails(
    'https://github.com/amdstudio27/Simpatik-SMP-Islam-Al-Wasi-',
    vapid.public_key,
    vapid.private_key,
  );

  const compactBody = String(announcement.isi || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  const deliveries = await Promise.all(subscriptions.map(async (subscription: { app_id: string; endpoint: string; p256dh: string; auth: string }) => {
    const payload = {
      title: String(announcement.judul || 'Pengumuman SIMPATIK'),
      body: compactBody,
      url: 'https://amdstudio27.github.io' + (appPaths[subscription.app_id] || appPaths.utama),
      icon: 'https://amdstudio27.github.io' + (appIcons[subscription.app_id] || appIcons.utama),
      badge: 'https://amdstudio27.github.io' + (appIcons[subscription.app_id] || appIcons.utama),
      tag: 'pengumuman-' + announcement.id,
    };
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, JSON.stringify(payload), { TTL: 60, urgency: 'high' });
      return { ok: true };
    } catch (error) {
      const status = Number((error as { statusCode?: number })?.statusCode || 0);
      if (status === 404 || status === 410) {
        await admin.rpc('remove_push_subscription', { p_endpoint: subscription.endpoint });
      }
      console.error('Push delivery failed:', status || 'unknown status');
      return { ok: false };
    }
  }));

  const sent = deliveries.filter(result => result.ok).length;
  const failed = deliveries.length - sent;
  return json({ ok: true, sent, failed, total: deliveries.length }, 200, origin);
});
