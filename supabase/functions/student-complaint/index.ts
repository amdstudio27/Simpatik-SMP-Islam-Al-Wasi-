import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});
const categories = new Set(['bullying', 'kekerasan', 'pelecehan', 'sosial', 'pungutan', 'fasilitas', 'lainnya']);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const bearer = req.headers.get('authorization') || '';
  const jwt = bearer.replace(/^Bearer\s+/i, '');
  if (!url || !serviceKey || !jwt) return json({ error: 'Sesi siswa tidak tersedia. Silakan masuk kembali.' }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(jwt);
  const user = authData.user;
  const studentId = Number(user?.app_metadata?.siswa_id);
  if (authError || !user || user.app_metadata?.peran !== 'siswa' || !Number.isSafeInteger(studentId) || studentId <= 0) {
    return json({ error: 'Akses hanya untuk akun siswa yang terverifikasi.' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json({ error: 'Permintaan tidak valid.' }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: 'Permintaan tidak valid.' }, 400);
  }
  if (body.action !== 'submit') return json({ error: 'Aksi pengaduan tidak dikenal.' }, 400);

  const category = String(body.category || '');
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  const eventDate = body.eventDate === null || body.eventDate === '' ? null : String(body.eventDate);
  if (!categories.has(category)) return json({ error: 'Pilih kategori pengaduan yang tersedia.' }, 400);
  if (title.length < 4 || title.length > 120) return json({ error: 'Judul harus berisi 4–120 karakter.' }, 400);
  if (description.length < 10 || description.length > 5000) return json({ error: 'Uraian harus berisi 10–5000 karakter.' }, 400);
  if (location.length > 200) return json({ error: 'Lokasi maksimal 200 karakter.' }, 400);
  if (eventDate && (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || Number.isNaN(new Date(eventDate + 'T00:00:00Z').getTime()) || new Date(eventDate + 'T00:00:00Z').toISOString().slice(0, 10) !== eventDate || eventDate > new Date().toISOString().slice(0, 10))) {
    return json({ error: 'Tanggal kejadian tidak valid.' }, 400);
  }

  const { data: student, error: studentError } = await admin
    .from('siswa')
    .select('id,status')
    .eq('id', studentId)
    .maybeSingle();
  if (studentError || !student || student.status !== 'disetujui') {
    return json({ error: 'Data siswa tidak valid atau belum disetujui.' }, 403);
  }

  const { data: inserted, error: insertError } = await admin.from('pengaduan').insert({
    siswa_id: student.id,
    pengirim_user_id: user.id,
    kategori: category,
    judul: title,
    deskripsi: description,
    tanggal_kejadian: eventDate,
    lokasi: location || null,
    status: 'baru',
  }).select('id').single();

  if (insertError || !inserted) {
    console.error('Penyimpanan pengaduan gagal:', insertError?.message);
    return json({ error: 'Pengaduan belum berhasil dikirim. Silakan coba kembali.' }, 500);
  }
  return json({ success: true, complaintId: inserted.id, message: 'Pengaduan berhasil dikirim.' });
});
