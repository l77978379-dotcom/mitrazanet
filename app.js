// Titik awal aplikasi: login, menu per role, perpindahan halaman.
import { mulaiDB, store, auth, DEMO } from './db.js';
import { sesi, segarkan, isiContoh } from './data.js';
import { $, $$, esc, ikon, jalankan, hapusGrafik, toast } from './ui.js';
import { muatPerusahaan, perusahaan, logo } from './nota.js';
import * as A from './admin.js';
import * as T from './transaksi.js';
import * as M from './teknisi-mitra.js';

// [kunci, judul, ikon, fungsi, label menu bawah HP, parameter]
const MENU = {
  admin: [
    ['dash', 'Dashboard', 'dash', A.halDashboard, 'Beranda'], ['laporanT', 'Laporan Teknisi', 'daftar', T.halLaporanTeknisi, 'Periksa'],
    ['mitra', 'Data Mitra', 'orang', A.halMitra], ['teknisi', 'Data Teknisi', 'orang', A.halTeknisi],
    ['iservice', 'Input Service', 'plus', T.halInputService, 'Service'], ['ipsb', 'Input PSB', 'plus', T.halInputPSB, 'PSB'],
    ['rservice', 'Riwayat Service', 'daftar', T.halRiwayat, '', { jenis: 'Service' }], ['rpsb', 'Riwayat PSB', 'daftar', T.halRiwayat, '', { jenis: 'PSB' }],
    ['bayar', 'Pembayaran Mitra', 'uang', T.halBayar, 'Bayar'], ['upah', 'Pendapatan Teknisi', 'alat', A.halPendapatan],
    ['kas', 'Kas Admin', 'uang', A.halKas, 'Kas'],
    ['laporan', 'Laporan Keuangan', 'grafik', A.halLaporan, 'Laporan'], ['harga', 'Pengaturan Harga', 'harga', A.halHarga],
    ['akun', 'Manajemen Akun', 'kunci', A.halAkun], ['atur', 'Pengaturan', 'atur', A.halAtur], ['log', 'Riwayat Aktivitas', 'daftar', A.halAktivitas]],
  teknisi: [
    ['isi', 'Isi Pekerjaan', 'plus', M.halIsiPekerjaan, 'Isi'], ['saya', 'Pendapatan Saya', 'uang', M.halPendapatanSaya, 'Pendapatan'],
    ['kerja', 'Riwayat Pekerjaan', 'daftar', M.halKerjaSaya, 'Riwayat'], ['profil', 'Profil', 'orang', M.halProfilTeknisi, 'Profil']],
  mitra: [
    ['profil', 'Profil', 'orang', M.halProfilMitra, 'Profil'], ['ms', 'Riwayat Service', 'alat', M.halMitraRiwayat, 'Service', { jenis: 'Service' }],
    ['mp', 'Riwayat PSB', 'daftar', M.halMitraRiwayat, 'PSB', { jenis: 'PSB' }], ['tagihan', 'Tagihan & Pembayaran', 'uang', M.halTagihan, 'Tagihan']]
};

let sekarang = { kunci: '', param: {} };
export async function buka(kunci, param = {}) {
  const m = MENU[sesi.user?.role]?.find(x => x[0] === kunci);
  if (!m) return;
  sekarang = { kunci, param };
  hapusGrafik();
  if ($('#dialog').open) $('#dialog').close();
  $('#judul').textContent = m[1];
  $('#isi').innerHTML = '';
  $$('[data-n]').forEach(a => a.classList.toggle('aktif', a.dataset.n === kunci));
  $('#app').classList.remove('buka');
  window.scrollTo(0, 0);
  await jalankan(() => m[3]({ ...m[5], ...param }));
}
export async function muatUlang() {
  segarkan();
  const y = window.scrollY;
  await buka(sekarang.kunci, sekarang.param);
  window.scrollTo(0, y);
}

function tampilLogin(pesan) {
  sesi.user = null;
  segarkan();
  hapusGrafik();
  $('#isi').innerHTML = '';
  $('#app').hidden = true;
  $('#login').hidden = false;
  if (pesan) toast(pesan, true);
}

async function masukSebagai(user) {
  if (!user) return tampilLogin();
  await jalankan(async () => {
    const p = await store.get('users', user.uid);
    if (!p || !p.aktif || !MENU[p.role]) {
      await auth.logout();
      return tampilLogin(p && !p.aktif ? 'Akun Anda dinonaktifkan.' : 'Akun ini belum diberi akses oleh admin.');
    }
    sesi.user = p;
    await muatPerusahaan(store);
    $('#merekNama').textContent = perusahaan.nama;
    $('#merekLogo').src = logo();
    $('#labelPeran').textContent = `${p.nama} · ${p.role}`;
    const tautan = (m, pendek) => `<a href="#" data-n="${m[0]}">${ikon(m[2])}<span>${esc(pendek ? m[4] : m[1])}</span></a>`;
    $('#menu').innerHTML = MENU[p.role].map(m => tautan(m)).join('');
    $('#bawah').innerHTML = MENU[p.role].filter(m => m[4]).map(m => tautan(m, true)).join('');
    $('#login').hidden = true;
    $('#app').hidden = false;
    await buka(MENU[p.role][0][0]);
  });
}

document.addEventListener('click', e => {
  const menu = e.target.closest('[data-n]');
  if (menu) { e.preventDefault(); if ($('#muat').hidden) { segarkan(); buka(menu.dataset.n); } }
});
$('#burger').onclick = () => $('#app').classList.add('buka');
$('#tirai').onclick = () => $('#app').classList.remove('buka');
$('#keluar').onclick = () => jalankan(() => auth.logout());
$('#segar').onclick = () => muatUlang();

await jalankan(async () => {
  await mulaiDB();
  if (DEMO) {
    await isiContoh();
    $('#formAsli').hidden = true;
    $('#formDemo').hidden = false;
    $('#tandaDemo').hidden = false;
  }
  $('#formDemo').onsubmit = e => { e.preventDefault(); jalankan(async () => {
    const uid = $('#peran').value;
    const u = uid === 'demo-admin' ? { id: uid } : (await store.list('users')).find(x => x.email.startsWith(uid + '@'));
    await auth.login(u.id);
  }); };
  $('#formAsli').onsubmit = e => { e.preventDefault(); jalankan(() => auth.login($('#email').value.trim(), $('#sandi').value)); };
  $('#lupa').onclick = () => {
    const email = $('#email').value.trim();
    if (!email) return toast('Isi email dulu.', true);
    jalankan(() => auth.reset(email), 'Jika email terdaftar, tautan reset sudah dikirim.');
  };
  auth.onUser(masukSebagai);
});
