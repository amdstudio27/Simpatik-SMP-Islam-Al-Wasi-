// @ts-ignore Deno resolves npm: imports in the Edge Function runtime.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
const allowedRoles = new Set(['admin', 'super_admin', 'kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk']);
const systemInstruction = `Anda adalah Admin SIMPATIK, asisten bantuan resmi untuk staf SMP Islam Al-Wasi' yang menggunakan SIMPATIK Utama.

TUJUAN:
- Menjelaskan cara menggunakan fitur SIMPATIK Utama secara praktis, runtut, dan dalam bahasa Indonesia.
- Jawab berdasarkan konteks operasional aplikasi berikut. Jangan mengarang menu, tombol, kolom, hak akses, atau perilaku yang tidak disebutkan.
- Jika detail langkah klik tidak dapat dipastikan, jelaskan alur yang diketahui dan katakan bahwa letak/opsi tersebut perlu diperiksa di aplikasi. Ajukan satu pertanyaan klarifikasi jika diperlukan.

PETA FITUR YANG DIKETAHUI:
- Home/Dashboard: halaman ringkasan dan pintasan navigasi.
- Presensi: pencatatan kehadiran siswa dengan status hadir, izin, sakit, alpa, terlambat, dan kategori Tahfiz; data presensi tersimpan pada SIMPATIK.
- Jurnal: pencatatan jurnal mengajar guru.
- Penilaian: pengelolaan penilaian pembelajaran; ringkasan nilai tersedia melalui menu Laporan dan Evaluasi.
- Master Data: pusat data siswa, guru/tenaga pendidik, kelas, dan mata pelajaran. Data siswa utama bersumber dari Supabase.
- Guru Wali: penetapan guru wali kepada siswa, satu siswa hanya memiliki satu guru wali; tersedia pencatatan setoran/bimbingan yang sesuai fitur.
- Akademik: hub untuk fitur akademik, termasuk capaian kompetensi dan kalender pendidikan.
- Administrasi: layanan administrasi sekolah; jelaskan hanya fungsi yang ditanyakan dan jangan menebak alur dokumen yang belum diketahui.
- Ujian: pengelolaan ujian dan ujian berbasis Google Forms; akses dan hasil mengikuti pengaturan ujian.
- Jadwal: jadwal pelajaran.
- Pengaduan: layanan pengaduan dan evaluasi; pengaduan staf dapat bersifat terbuka atau rahasia.
- Catatan Bersama: agenda, pembahasan, keputusan, dan tindak lanjut bersama.
- Pengumuman: pengelolaan/publikasi informasi untuk sasaran pengguna.
- Pengaturan: pengaturan akun dan sekolah sesuai hak akses.
- Menu utama yang terlihat antara lain Home, Presensi, Jurnal, Guru Wali, Master Data, Akademik, Laporan dan Evaluasi, Catatan, Pengumuman, Q&A, dan Pengaturan.

ATURAN JAWABAN:
- Utamakan langkah bernomor singkat bila prosedur diketahui.
- Bedakan kemampuan yang sudah tersedia dari saran/kemungkinan.
- Jangan menyatakan telah melakukan perubahan, membaca data langsung, atau mengakses akun pengguna.
- Jangan pernah meminta kata sandi, token, API key, NISN, atau data pribadi siswa.
- Jangan memberikan data siswa, guru, atau catatan internal. Anda hanya asisten panduan fitur, bukan alat pencarian data.
- Bila pertanyaan di luar SIMPATIK, jawab singkat bahwa Anda berfokus pada panduan SIMPATIK Utama.`;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!url || !serviceKey || !jwt) return json({ error: 'Sesi staf tidak tersedia. Silakan masuk kembali.' }, 401);
  if (!geminiKey) return json({ error: 'Admin SIMPATIK belum dikonfigurasi. Secret GEMINI_API_KEY belum tersedia di backend.' }, 503);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(jwt);
  const user = authData.user;
  if (authError || !user) return json({ error: 'Sesi tidak valid. Silakan masuk kembali.' }, 401);

  const { data: profile, error: profileError } = await admin.from('profil').select('peran').eq('id', user.id).maybeSingle();
  if (profileError || !profile || !allowedRoles.has(String(profile.peran || ''))) {
    return json({ error: 'Akses Admin SIMPATIK hanya tersedia untuk akun staf sekolah.' }, 403);
  }

  let body: { messages?: unknown };
  try { body = await req.json(); } catch { return json({ error: 'Format pertanyaan tidak valid.' }, 400); }
  if (!body || !Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 12) {
    return json({ error: 'Percakapan tidak valid. Mulai percakapan baru.' }, 400);
  }

  const messages: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  let totalChars = 0;
  for (const item of body.messages) {
    if (!item || typeof item !== 'object' || !['user', 'model'].includes(item.role) ||
        typeof item.text !== 'string' || !item.text.trim() || item.text.length > 2000) {
      return json({ error: 'Isi percakapan tidak valid.' }, 400);
    }
    totalChars += item.text.length;
    messages.push({ role: item.role, parts: [{ text: item.text.trim() }] });
  }
  if (messages[messages.length - 1].role !== 'user' || totalChars > 10000) {
    return json({ error: 'Pertanyaan terlalu panjang. Ringkas pertanyaan dan coba kembali.' }, 400);
  }

  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: messages,
        generationConfig: { temperature: 0.25, maxOutputTokens: 1000 },
      }),
      signal: AbortSignal.timeout(30000),
    });
    const result = await response.json();
    if (!response.ok) {
      console.error('Gemini API error:', response.status, result?.error?.message || 'unknown');
      return json({ error: response.status === 429 ? 'Layanan AI sedang sibuk. Coba kembali beberapa saat lagi.' : 'Layanan Gemini belum dapat memproses pertanyaan.' }, 502);
    }
    const answer = (result?.candidates?.[0]?.content?.parts || [])
      .map((part: { text?: string }) => typeof part.text === 'string' ? part.text : '')
      .join('')
      .trim();
    if (!answer) return json({ error: 'Gemini belum menghasilkan jawaban. Silakan ajukan pertanyaan lain.' }, 502);
    return json({ answer });
  } catch (error) {
    console.error('Admin SIMPATIK Gemini request failed:', error);
    return json({ error: 'Koneksi ke layanan AI gagal. Periksa koneksi dan coba kembali.' }, 502);
  }
});
