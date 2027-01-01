// Detail kehadiran per kelas di Home tampil sebagai halaman penuh, bukan pop up.
import './classReportPage.css';

const PAGE = '[role="dialog"][aria-label^="Laporan kehadiran Kelas"]';
let terbuka = false;

// Tombol kembali HP menutup halaman ini, bukan keluar dari aplikasi.
new MutationObserver(() => {
  const ada = Boolean(document.querySelector(PAGE));
  if (ada === terbuka) return;
  terbuka = ada;
  if (ada) window.history.pushState({ ...window.history.state, laporanKelas: true }, '');
  else if (window.history.state?.laporanKelas) window.history.back();
}).observe(document.body, { childList: true, subtree: true });

window.addEventListener('popstate', () => {
  document.querySelector<HTMLButtonElement>(`${PAGE} button[aria-label="Tutup laporan kelas"]`)?.click();
});
