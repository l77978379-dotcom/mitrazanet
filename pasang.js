// Tombol "Install aplikasi". Pemasangan hanya berjalan di alamat https (misalnya GitHub Pages).
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
let ajakan = null;
const tombolPasang = () => document.querySelectorAll('.pasang');
const tampilkan = ya => tombolPasang().forEach(b => b.hidden = !ya);
// Sudah dibuka sebagai aplikasi: tombol tidak perlu.
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) tampilkan(false);
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  ajakan = e;
  tampilkan(true);
});
tombolPasang().forEach(b => b.addEventListener('click', async () => {
  if (!ajakan) {
    alert('Pasang lewat menu browser:\n\nAndroid (Chrome): menu ⋮ → "Instal aplikasi" atau "Tambahkan ke layar utama".\nKomputer (Chrome): menu ⋮ → "Transmisikan, simpan, dan bagikan" → "Instal halaman sebagai aplikasi".\niPhone (Safari): tombol Bagikan → "Tambah ke Layar Utama".\n\nKalau sudah terpasang, buka dari ikon Mitra ZANET.');
    return;
  }
  ajakan.prompt();
  await ajakan.userChoice;
  ajakan = null;
}));
window.addEventListener('appinstalled', () => tampilkan(false));
