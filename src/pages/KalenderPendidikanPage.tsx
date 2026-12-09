import React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2, X, ExternalLink, CalendarCheck2, Info, School } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type EventCategory = 'libur' | 'nasional' | 'keagamaan' | 'sekolah';
type CalendarEvent = { id: string; date: string; title: string; category: EventCategory; source: 'kabupaten' | 'sekolah'; description?: string };

const officialEvents: CalendarEvent[] = [
  { id: 'maros-2026-08-17', date: '2026-08-17', title: 'HUT Kemerdekaan RI', category: 'nasional', source: 'kabupaten' },
  { id: 'maros-2026-08-25', date: '2026-08-25', title: 'Maulid Nabi Muhammad SAW', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2026-12-25', date: '2026-12-25', title: 'Hari Raya Natal', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-01-01', date: '2027-01-01', title: 'Tahun Baru 2027 Masehi', category: 'nasional', source: 'kabupaten' },
  { id: 'maros-2027-01-05', date: '2027-01-05', title: 'Peringatan Isra Mi’raj Nabi Muhammad SAW', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-02-06', date: '2027-02-06', title: 'Tahun Baru Imlek 2578', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-03-09', date: '2027-03-09', title: 'Hari Raya Nyepi (Tahun Baru Saka)', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-03-10', date: '2027-03-10', title: 'Hari Raya Idul Fitri 1448 H', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-03-11', date: '2027-03-11', title: 'Hari Raya Idul Fitri 1448 H', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-03-26', date: '2027-03-26', title: 'Jumat Agung', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-05-01', date: '2027-05-01', title: 'Peringatan Hari Buruh', category: 'nasional', source: 'kabupaten' },
  { id: 'maros-2027-05-06', date: '2027-05-06', title: 'Peringatan Kenaikan Isa Al Masih', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-05-17', date: '2027-05-17', title: 'Hari Raya Idul Adha 1448 Hijriah', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-05-20', date: '2027-05-20', title: 'Hari Raya Waisak', category: 'keagamaan', source: 'kabupaten' },
  { id: 'maros-2027-06-01', date: '2027-06-01', title: 'Peringatan Hari Lahir Pancasila', category: 'nasional', source: 'kabupaten' },
];

const STORAGE_KEY = 'simpatik-kalender-pendidikan-sekolah-v1';
const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const categoryStyles: Record<EventCategory, string> = {
  libur: 'bg-rose-100 text-rose-700 border-rose-200',
  nasional: 'bg-sky-100 text-sky-700 border-sky-200',
  keagamaan: 'bg-violet-100 text-violet-700 border-violet-200',
  sekolah: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};
const categoryDots: Record<EventCategory, string> = {
  libur: 'bg-rose-500', nasional: 'bg-sky-500', keagamaan: 'bg-violet-500', sekolah: 'bg-emerald-500',
};
const isoDate = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const parseDate = (value: string) => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d); };

export const KalenderPendidikanPage: React.FC = () => {
  const { canManageSettings } = useAuth();
  const [month, setMonth] = React.useState(() => new Date(2026, 6, 1));
  const [selectedDate, setSelectedDate] = React.useState('2026-07-13');
  const [schoolEvents, setSchoolEvents] = React.useState<CalendarEvent[]>(() => {
    try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) as CalendarEvent[] : []; } catch { return []; }
  });
  const [showForm, setShowForm] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [date, setDate] = React.useState('2026-07-13');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState<EventCategory>('sekolah');
  const [filter, setFilter] = React.useState<'semua' | EventCategory>('semua');
  const [storageNotice, setStorageNotice] = React.useState(false);

  React.useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(schoolEvents)); setStorageNotice(false); }
    catch { setStorageNotice(true); }
  }, [schoolEvents]);

  const allEvents = [...officialEvents, ...schoolEvents].sort((a, b) => a.date.localeCompare(b.date));
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstDay = monthStart.getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const calendarCells = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (calendarCells.length % 7) calendarCells.push(null);
  const visibleEvents = allEvents.filter(event => filter === 'semua' || event.category === filter);
  const selectedEvents = visibleEvents.filter(event => event.date === selectedDate);
  const upcomingEvents = visibleEvents.filter(event => event.date >= '2026-07-01' && event.date <= '2027-07-31').slice(0, 8);
  const canGoBack = month.getFullYear() > 2026 || month.getMonth() > 6;
  const canGoForward = month.getFullYear() < 2027 || month.getMonth() < 6;

  const saveEvent = (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !date) return;
    setSchoolEvents(current => [...current, { id: `school-${Date.now()}`, date, title: title.trim(), category: 'sekolah', source: 'sekolah', description: description.trim() || undefined }].sort((a, b) => a.date.localeCompare(b.date)));
    setMonth(new Date(parseDate(date).getFullYear(), parseDate(date).getMonth(), 1));
    setSelectedDate(date);
    setTitle(''); setDescription(''); setDate('2026-07-13'); setCategory('sekolah'); setShowForm(false);
  };
  const removeEvent = (id: string) => setSchoolEvents(current => current.filter(event => event.id !== id));

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-8">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#087F49] via-[#0B8F4D] to-[#075B38] p-5 text-white shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15"><CalendarDays size={25}/></div>
            <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-100">Tahun Ajaran 2026/2027</p><h2 className="mt-1 text-xl font-black sm:text-2xl">Kalender Pendidikan</h2><p className="mt-1 text-xs text-emerald-50">SMP Islam Al-Wasi’ · Kabupaten Maros</p></div>
          </div>
          <a href="https://www.komunitasbelajar.id/2026/07/kaldik-kabupaten-maros-tahun-pelajaran-2026-2027.html" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20">Dokumen sumber <ExternalLink size={14}/></a>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3"><p className="text-[10px] text-emerald-100">Periode</p><p className="mt-1 text-sm font-extrabold">Jul 2026 – Jul 2027</p></div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3"><p className="text-[10px] text-emerald-100">Agenda resmi</p><p className="mt-1 text-sm font-extrabold">{officialEvents.length} tanggal</p></div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3"><p className="text-[10px] text-emerald-100">Agenda sekolah</p><p className="mt-1 text-sm font-extrabold">{schoolEvents.length} kegiatan</p></div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.85fr)]">
        <section className="rounded-3xl border border-[#D5EADB] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><p className="text-xs font-bold text-[#087F49]">KALENDER BULANAN</p><h3 className="mt-1 text-lg font-black text-slate-800">{monthNames[month.getMonth()]} {month.getFullYear()}</h3></div>
            <div className="flex items-center gap-1">
              <button type="button" disabled={!canGoBack} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 disabled:opacity-30" aria-label="Bulan sebelumnya"><ChevronLeft size={18}/></button>
              <button type="button" disabled={!canGoForward} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 disabled:opacity-30" aria-label="Bulan berikutnya"><ChevronRight size={18}/></button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">{['Min','Sen','Sel','Rab','Kam','Jum','Sab'].map(day => <div key={day} className="py-2 text-[11px] font-bold text-slate-400">{day}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((day, index) => {
              if (!day) return <div key={`blank-${index}`} className="min-h-12 rounded-xl sm:min-h-16"/>;
              const cellDate = isoDate(new Date(month.getFullYear(), month.getMonth(), day));
              const dayEvents = visibleEvents.filter(event => event.date === cellDate);
              const selected = selectedDate === cellDate;
              return <button key={cellDate} type="button" onClick={() => setSelectedDate(cellDate)} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 transition sm:min-h-16 ${selected ? 'border-[#087F49] bg-[#E8F7EF] ring-1 ring-[#087F49]' : 'border-transparent hover:border-slate-200 hover:bg-slate-50'}`}>
                <span className={`text-xs font-bold ${selected ? 'text-[#087F49]' : 'text-slate-700'}`}>{day}</span>
                <span className="flex h-1.5 items-center justify-center gap-0.5">{dayEvents.slice(0, 3).map(event => <i key={event.id} className={`h-1.5 w-1.5 rounded-full ${categoryDots[event.category]}`} />)}</span>
              </button>;
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {([['semua','Semua'],['nasional','Nasional'],['keagamaan','Keagamaan'],['libur','Libur'],['sekolah','Agenda sekolah']] as const).map(([value,label]) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full border px-3 py-1.5 text-[10px] font-bold ${filter === value ? 'border-[#087F49] bg-[#E8F7EF] text-[#087F49]' : 'border-slate-200 text-slate-500'}`}>{label}</button>)}
          </div>
        </section>

        <section className="space-y-4">
          <div className="rounded-3xl border border-[#D5EADB] bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-2"><div><p className="text-xs font-bold text-[#087F49]">AGENDA TANGGAL</p><h3 className="mt-1 text-base font-black text-slate-800">{parseDate(selectedDate).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}</h3></div><CalendarCheck2 className="text-[#087F49]" size={22}/></div>
            <div className="mt-3 space-y-2">
              {selectedEvents.length ? selectedEvents.map(event => <article key={event.id} className={`rounded-xl border p-3 ${categoryStyles[event.category]}`}><div className="flex items-start justify-between gap-2"><div><p className="text-sm font-bold">{event.title}</p><p className="mt-1 text-[10px] font-semibold opacity-75">{event.source === 'kabupaten' ? 'Kalender resmi Kabupaten Maros' : 'Agenda SMP Islam Al-Wasi’'}</p>{event.description && <p className="mt-2 text-xs leading-5">{event.description}</p>}</div>{event.source === 'sekolah' && canManageSettings && <button type="button" onClick={() => removeEvent(event.id)} aria-label="Hapus agenda sekolah" className="rounded-lg p-1 hover:bg-black/5"><Trash2 size={15}/></button>}</div></article>) : <p className="rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-500">Belum ada agenda tercatat pada tanggal ini.</p>}
            </div>
          </div>
          {canManageSettings && <button type="button" onClick={() => { setDate(selectedDate); setShowForm(true); }} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#06683B]"><Plus size={17}/>Tambah agenda sekolah</button>}
          <div className="rounded-3xl border border-[#D5EADB] bg-white p-4 shadow-sm sm:p-5">
            <p className="text-xs font-bold text-[#087F49]">AGENDA MENDATANG</p>
            <div className="mt-3 space-y-3">{upcomingEvents.slice(0, 6).map(event => <button key={event.id} type="button" onClick={() => { const d = parseDate(event.date); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSelectedDate(event.date); }} className="flex w-full items-start gap-3 text-left"><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${categoryDots[event.category]}`}/><span className="min-w-0 flex-1"><span className="block text-xs font-bold text-slate-700">{event.title}</span><span className="mt-0.5 block text-[10px] text-slate-400">{parseDate(event.date).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}</span></span></button>)}</div>
          </div>
        </section>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900"><Info size={18} className="mt-0.5 shrink-0"/><p className="text-xs leading-5">Agenda resmi yang ditampilkan berasal dari daftar Hari Raya/Libur Bersama pada dokumen Kalender Pendidikan Kabupaten Maros 2026/2027. Penanda kegiatan lain pada kalender visual belum dimasukkan sebagai tanggal terperinci jika keterangannya belum terbaca pasti.</p></div>
      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"><School size={18} className="mt-0.5 shrink-0 text-slate-500"/><p className="text-xs leading-5 text-slate-600">Agenda sekolah saat ini disimpan di penyimpanan browser perangkat ini (localStorage), belum tersinkron antar pengguna. Penyimpanan bersama memerlukan tabel dan kebijakan akses Supabase tersendiri; belum ada perubahan database yang dilakukan.</p></div>
      {storageNotice && <p role="status" className="text-xs text-rose-600">Penyimpanan browser tidak tersedia. Agenda sekolah mungkin tidak tersimpan setelah halaman ditutup.</p>}

      {showForm && <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"><form onSubmit={saveEvent} className="w-full max-w-md space-y-4 rounded-3xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-xs font-bold text-[#087F49]">AGENDA SEKOLAH</p><h3 className="text-lg font-black text-slate-800">Tambah Kegiatan</h3></div><button type="button" onClick={() => setShowForm(false)} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Tutup"><X size={18}/></button></div><label className="block text-xs font-bold text-slate-600">Nama kegiatan<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Contoh: Rapat orang tua siswa" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-[#087F49]"/></label><label className="block text-xs font-bold text-slate-600">Tanggal<input required type="date" min="2026-07-01" max="2027-07-31" value={date} onChange={e => setDate(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-[#087F49]"/></label><label className="block text-xs font-bold text-slate-600">Keterangan<textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="Keterangan tambahan (opsional)" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-[#087F49]"/></label><button type="submit" className="w-full rounded-xl bg-[#087F49] px-4 py-3 text-sm font-bold text-white">Simpan agenda</button></form></div>}
    </div>
  );
};
