import { useEffect, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import './SimpatikSelect.css';

const TARGET = /^\W*(pilih|semua) (kelas|mata pelajaran|mapel)/i;

export function SimpatikSelect() {
  const [select, setSelect] = useState<HTMLSelectElement | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const mark = () => document.querySelectorAll('select').forEach((el) => {
      // data-judul: select lain yang juga memakai pop up premium.
      const match = !el.multiple && (Boolean(el.dataset.judul) || TARGET.test(el.options[0]?.textContent || ''));
      if (match) el.dataset.sp = '1';
      else delete el.dataset.sp;
    });
    const show = (el: HTMLSelectElement) => { el.blur(); setQuery(''); setSelect(el); };
    // Select dibuat tembus klik (CSS), jadi ketukan diterima elemen pembungkusnya.
    const click = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      const el = Array.from(e.target.querySelectorAll<HTMLSelectElement>('select[data-sp]')).find((s) => {
        const r = s.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      });
      if (el && !el.disabled) { e.preventDefault(); show(el); }
    };
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelect(null);
      const el = e.target;
      if (el instanceof HTMLSelectElement && el.dataset.sp && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(el); }
    };
    const observer = new MutationObserver(mark);
    observer.observe(document.body, { childList: true, subtree: true });
    mark();
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', press, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', press, true);
    };
  }, []);

  if (!select) return null;

  const all = Array.from(select.options);
  const title = select.dataset.judul || (all[0]?.textContent || 'Pilih').replace(/^\W+|\W+$/g, '');
  const isClass = /kelas/i.test(title);
  const list = all.filter((o) => !o.disabled && (o.textContent || '').toLowerCase().includes(query.toLowerCase()));

  const pick = (value: string) => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
    setSelect(null);
  };

  return (
    <div className="sp-overlay" onClick={() => setSelect(null)}>
      <div className="sp" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sp-hero">
          <div><small>SIMPATIK</small><strong>{title}</strong></div>
          <button type="button" aria-label="Tutup" onClick={() => setSelect(null)}><X size={18} /></button>
        </div>
        {all.length > 8 && (
          <label className="sp-search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari…" /></label>
        )}
        <div className={isClass ? 'sp-list grid' : 'sp-list'}>
          {list.map((o) => (
            <button type="button" key={o.index} className={o.value === select.value ? 'on' : ''} aria-pressed={o.value === select.value} onClick={() => pick(o.value)}>
              <span>{o.textContent}</span>{o.value === select.value && <Check size={17} />}
            </button>
          ))}
          {!list.length && <p>Tidak ditemukan.</p>}
        </div>
      </div>
    </div>
  );
}
