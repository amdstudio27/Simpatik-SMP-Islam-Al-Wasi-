import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import './SimpatikCalendar.css';

const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (v: string) => (v ? new Date(`${v}T00:00:00`) : new Date());

export function SimpatikCalendar() {
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const [view, setView] = useState(new Date());

  useEffect(() => {
    // readOnly mencegah pemilih tanggal bawaan HP ikut terbuka.
    const mark = () => document.querySelectorAll<HTMLInputElement>('input[type="date"]').forEach((el) => { el.readOnly = true; el.dataset.sk = '1'; });
    const open = (event: Event) => {
      const el = event.target;
      if (!(el instanceof HTMLInputElement) || !el.dataset.sk || el.disabled) return;
      if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      el.blur();
      const base = parse(el.value);
      setView(new Date(base.getFullYear(), base.getMonth(), 1));
      setInput(el);
    };
    // Input readonly tidak ikut constraint validation HTML. Validasi tanggal wajib
    // dilakukan saat submit agar form tidak terkirim sebelum tanggal dipilih.
    const validateRequiredDate = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const missing = Array.from(form.querySelectorAll<HTMLInputElement>('input[type="date"][required][data-sk]'))
        .find((el) => !el.disabled && !el.value);
      if (!missing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const base = parse(missing.value);
      setView(new Date(base.getFullYear(), base.getMonth(), 1));
      setInput(missing);
      missing.focus({ preventScroll: true });
    };
    const observer = new MutationObserver(mark);
    observer.observe(document.body, { childList: true, subtree: true });
    mark();
    document.addEventListener('click', open, true);
    document.addEventListener('keydown', open, true);
    document.addEventListener('submit', validateRequiredDate, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('click', open, true);
      document.removeEventListener('keydown', open, true);
      document.removeEventListener('submit', validateRequiredDate, true);
    };
  }, []);

  useEffect(() => {
    if (!input) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setInput(null); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [input]);

  if (!input) return null;

  const value = input.value;
  const today = key(new Date());
  const year = view.getFullYear();
  const month = view.getMonth();
  const blanks = (view.getDay() + 6) % 7;
  const total = new Date(year, month + 1, 0).getDate();
  const allowed = (v: string) => (!input.min || v >= input.min) && (!input.max || v <= input.max);
  const thisYear = new Date().getFullYear();
  const from = Math.min(year, thisYear - 80);
  const years = Array.from({ length: Math.max(year, thisYear + 5) - from + 1 }, (_, i) => from + i);

  const pick = (v: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setInput(null);
  };

  return (
    <div className="sk-overlay" onClick={() => setInput(null)}>
      <div className="sk" role="dialog" aria-modal="true" aria-label="Pilih tanggal" onClick={(e) => e.stopPropagation()}>
        <div className="sk-hero">
          <small>KALENDER SIMPATIK</small>
          <strong>{value ? new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }).format(parse(value)) : 'Pilih tanggal'}</strong>
          <span>{value ? parse(value).getFullYear() : 'SMP Islam Al-Wasi'}</span>
          <button type="button" aria-label="Tutup" onClick={() => setInput(null)}><X size={18} /></button>
        </div>
        <div className="sk-head">
          <button type="button" aria-label="Bulan sebelumnya" onClick={() => setView(new Date(year, month - 1, 1))}><ChevronLeft size={18} /></button>
          <select aria-label="Bulan" value={month} onChange={(e) => setView(new Date(year, Number(e.target.value), 1))}>
            {BULAN.map((b, i) => <option key={b} value={i}>{b}</option>)}
          </select>
          <select aria-label="Tahun" value={year} onChange={(e) => setView(new Date(Number(e.target.value), month, 1))}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button type="button" aria-label="Bulan berikutnya" onClick={() => setView(new Date(year, month + 1, 1))}><ChevronRight size={18} /></button>
        </div>
        <div className="sk-grid sk-week">{HARI.map((h) => <span key={h}>{h}</span>)}</div>
        <div className="sk-grid">
          {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
          {Array.from({ length: total }, (_, i) => {
            const date = new Date(year, month, i + 1);
            const v = key(date);
            const cls = ['sk-day', v === value && 'on', v === today && 'today', date.getDay() === 0 && 'sun'].filter(Boolean).join(' ');
            return <button type="button" key={v} className={cls} disabled={!allowed(v)} aria-pressed={v === value} onClick={() => pick(v)}>{i + 1}</button>;
          })}
        </div>
        <div className="sk-foot">
          <button type="button" onClick={() => pick('')}>Hapus</button>
          <button type="button" className="main" disabled={!allowed(today)} onClick={() => pick(today)}>Hari Ini</button>
        </div>
      </div>
    </div>
  );
}
