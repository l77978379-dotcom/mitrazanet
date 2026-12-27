// Halaman teknisi dan mitra: hanya membaca data miliknya sendiri (ditegakkan oleh firestore.rules).
import { $, $$, esc, tgl, stat, badge, tabel, kartu, aksi, pasangAksi, konfirmasi, jalankan, toast, opsi, pilihPeriode, unduhCSV } from './ui.js';
import { rp, jumlahkan, bagiRata, dalamPeriode, statusBayar, hariIni } from './hitung.js';
import * as D from './data.js';
import { store, DEMO } from './db.js';
import { bukaNota } from './nota.js';
import { muatUlang } from './app.js';

const saya = () => D.sesi.user;
const upahSaya = async () => (await D.ambil('technician_earnings', [['technicianId', saya().technicianId]])).sort((a, b) => b.tgl.localeCompare(a.tgl));

export async function halPendapatanSaya() {
  const [semua, payout] = await Promise.all([upahSaya(), D.ambil('technician_payouts', [['technicianId', saya().technicianId]])]);
  const total = (p, j) => jumlahkan(semua.filter(u => dalamPeriode(u.tgl, p) && (!j || u.jenis === j)), u => u.nominal);
  const sisa = total('semua') - jumlahkan(payout.filter(p => !p.batal), p => p.nominal);
  $('#isi').innerHTML = `<div class="grid">${stat('Hari ini', rp(total('hari')))}${stat('Bulan ini', rp(total('bulan')), 'g')}${stat('Tahun ini', rp(total('tahun')), 'g')}${stat(sisa < 0 ? 'Lebih bayar' : 'Belum dibayarkan', rp(Math.abs(sisa)), 'r')}</div>
    <div class="toolbar">${pilihPeriode()}<button class="btn" id="csv">Ekspor CSV</button></div><div id="hasil"></div>`;
  let d = [];
  const gambar = () => {
    const p = $('#per').value;
    d = semua.filter(u => dalamPeriode(u.tgl, p));
    $('#hasil').innerHTML = `<div class="grid">${stat('Service', rp(total(p, 'Service')))}${stat('PSB', rp(total(p, 'PSB')))}${stat('Total', rp(total(p)), 'g')}${stat('Jumlah pekerjaan', d.length)}</div><br>` +
      kartu('Rincian pembagian', tabel([['Tanggal'], ['Nomor'], ['Pekerjaan', 'wrap'], ['Komponen', 'n'], ['Orang', 'n'], ['Bagian saya', 'n']], d.map(u => [tgl(u.tgl), u.no, esc(u.nama), rp(u.komponen), u.orang, rp(u.nominal)]))) + '<br>' +
      kartu('Pembayaran yang saya terima', tabel([['Tanggal'], ['Nominal', 'n'], ['Catatan']], payout.filter(x => !x.batal).map(x => [tgl(x.tgl), rp(x.nominal), esc(x.catatan)])));
  };
  $('#per').onchange = gambar;
  $('#csv').onclick = () => unduhCSV('pendapatan-saya.csv', [['Tanggal', 'Nomor', 'Pekerjaan', 'Bagian'], ...d.map(u => [u.tgl, u.no, u.nama, u.nominal])]);
  gambar();
}

export async function halKerjaSaya() {
  const semua = await upahSaya();
  $('#isi').innerHTML = kartu('Riwayat pekerjaan saya', tabel([['Tanggal'], ['Nomor'], ['Jenis'], ['Pelanggan'], ['Pekerjaan', 'wrap'], ['Bagian saya', 'n']],
    semua.map(u => [tgl(u.tgl), u.no, u.jenis, esc(u.pelanggan), esc(u.nama), rp(u.nominal)])));
}

export async function halIsiPekerjaan() {
  const id = saya().technicianId;
  const [katalog, mitra, team, psb, laporan] = await Promise.all([D.ambil('job_catalog'), D.ambil('partner_directory'), store.get('settings', 'team'), store.get('settings', 'psb'), D.ambil('job_reports', [['technicianId', id]])]);
  katalog.sort((a, b) => a.urutan - b.urutan);
  if (!katalog.length) return void ($('#isi').innerHTML = kartu('', 'Daftar pekerjaan belum disiapkan admin.'));
  const tim = (team?.list || []).filter(t => t.aktif), tarif = psb?.tarif ?? 75000;
  let items = [{ priceId: '', qty: 1 }];
  const cari = pid => katalog.find(k => k.id === pid);
  $('#isi').innerHTML = `<form id="f">${kartu('Pekerjaan yang saya kerjakan', `<div class="form">
      <label>Jenis<select id="jenis"><option>Service</option><option>PSB</option></select></label><label>Tanggal<input type="date" id="ltgl" value="${hariIni()}" required></label>
      <label>Mitra<select id="lmitra" required>${opsi([['', 'Pilih mitra'], ...mitra.filter(m => m.aktif).map(m => [m.id, m.nama])])}</select></label>
      <label>Nama pelanggan<input id="lpel" required></label><label>Nomor HP / WhatsApp<input type="tel" id="lhp"></label><label>Alamat<input id="lalamat" required></label>
      <label class="penuh s">Analisis kerusakan<textarea id="lanalisis" rows="2"></textarea></label><label class="penuh s">Solusi<textarea id="lsolusi" rows="2"></textarea></label>
      <label class="penuh">Catatan<textarea id="lcatat" rows="2"></textarea></label>
      <div class="penuh"><b class="small">Dikerjakan bersama</b><div class="tek">${tim.map(t => `<label><input type="checkbox" name="tim" value="${esc(t.id)}" ${t.id === id ? 'checked' : ''}>${esc(t.nama)}</label>`).join('')}</div></div></div>`)}
    <br><div class="s">${kartu('Rincian pekerjaan dan barang', '<div id="items"></div><button type="button" class="btn" id="tambah">+ Tambah pekerjaan</button>')}<br></div>
    ${kartu('', '<p id="bagian" class="total"></p><button class="btn primary">Kirim ke admin</button>')}</form>` +
    kartu('Laporan saya', tabel([['Tanggal'], ['Jenis'], ['Pelanggan'], ['Status'], ['Keterangan', 'wrap'], ['Aksi']],
      laporan.sort((a, b) => b.dibuat.localeCompare(a.dibuat)).map(l => [tgl(l.tgl), esc(l.jenis), esc(l.pelanggan), badge(l.status), esc(l.alasan || l.trxNo || ''),
        l.status === 'Menunggu' ? aksi('Tarik', () => konfirmasi('Tarik laporan ini?', async () => { if (await jalankan(() => D.tarikLaporan(l), 'Laporan ditarik.')) await muatUlang(); }), 'danger') : '-'])));
  pasangAksi($('#isi'));
  const rekan = () => $$('[name=tim]:checked').map(c => c.value);
  const jenisPSB = () => $('#jenis').value === 'PSB';
  const hitung = () => {
    const n = jenisPSB() ? bagiRata(tarif, rekan())[id] || 0 : jumlahkan(items, x => bagiRata((cari(x.priceId)?.upah || 0) * x.qty, rekan())[id]);
    $('#bagian').innerHTML = `<span>Perkiraan bagian saya</span><span>${rp(n)}</span>`;
  };
  const gambar = () => {
    $('#items').innerHTML = items.map((x, k) => `<div class="item"><label>Pekerjaan / barang<select data-i="${k}">${opsi([['', 'Pilih pekerjaan / barang'], ...katalog.map(h => [h.id, h.nama])], x.priceId)}</select></label>
      <label>Jumlah / meter<input type="number" min="1" step="1" data-q="${k}" value="${x.qty}"></label><button type="button" class="btn danger" data-h="${k}">Hapus item</button></div>`).join('');
    $$('[data-i]').forEach(e => e.onchange = () => { items[e.dataset.i].priceId = e.value; hitung(); });
    $$('[data-q]').forEach(e => e.oninput = () => { items[e.dataset.q].qty = Math.floor(+e.value || 0); hitung(); });
    $$('[data-h]').forEach(e => e.onclick = () => items.length === 1 ? toast('Minimal satu pekerjaan.', true) : konfirmasi('Hapus item ini?', () => { items.splice(+e.dataset.h, 1); gambar(); }));
    hitung();
  };
  $('#jenis').onchange = () => { $$('.s').forEach(e => e.hidden = jenisPSB()); hitung(); };
  $$('[name=tim]').forEach(c => c.onchange = () => { if (c.value === id) c.checked = true; hitung(); });
  $('#tambah').onclick = () => { items.push({ priceId: '', qty: 1 }); gambar(); };
  $('#f').onsubmit = async e => {
    e.preventDefault();
    if (!jenisPSB() && items.some(x => !x.priceId)) return toast('Pilih pekerjaan / barang pada setiap item.', true);
    if (!jenisPSB() && items.some(x => !(x.qty > 0))) return toast('Jumlah harus lebih dari 0.', true);
    const v = i => $('#' + i).value;
    const data = { jenis: v('jenis'), tgl: v('ltgl'), partnerId: v('lmitra'), pelanggan: v('lpel'), hp: v('lhp'), alamat: v('lalamat'), analisis: v('lanalisis'), solusi: v('lsolusi'), catatan: v('lcatat'),
      teknisi: rekan(), items: jenisPSB() ? [] : items.map(x => ({ priceId: x.priceId, nama: cari(x.priceId).nama, qty: x.qty })) };
    if (await jalankan(() => D.kirimLaporan(data), 'Terkirim ke admin.')) await muatUlang();
  };
  gambar();
}

// Mencoba membaca data yang seharusnya terlarang. Semua baris harus "Ditolak".
async function cekKeamanan(daftar) {
  const hasil = [];
  for (const [label, coba] of daftar) {
    try { await coba(); hasil.push([label, '<span class="badge bad">TERBUKA</span> periksa firestore.rules']); }
    catch (e) { hasil.push([label, e.code === 'permission-denied' ? '<span class="badge ok">Aman</span> ditolak' : 'Tidak bisa dicek: ' + esc(e.message)]); }
  }
  $('#cek').innerHTML = tabel([['Percobaan'], ['Hasil']], hasil);
}
const kartuCek = () => DEMO ? '' : kartu('Cek keamanan', '<p class="muted small">Mencoba membaca data orang lain. Semua harus ditolak.</p><button class="btn" id="mulaiCek">Jalankan cek</button><div id="cek"></div>');

export async function halProfilTeknisi() {
  $('#isi').innerHTML = kartu('Profil', `<p><b>${esc(saya().nama)}</b><br><span class="muted">Teknisi · ${esc(saya().email)}</span></p>`) + kartuCek();
  if (!DEMO) $('#mulaiCek').onclick = () => cekKeamanan([['Daftar semua akun', () => store.list('users')], ['Harga dan biaya internal', () => store.list('service_prices')],
    ['Pendapatan semua teknisi', () => store.list('technician_earnings')], ['Semua pembayaran mitra', () => store.list('payments')], ['Data mitra', () => store.list('partners')]]);
}

async function dataMitra() {
  const w = [['partnerId', saya().partnerId]];
  const [s, p, bayar, m] = await Promise.all([D.ambil('service_transactions', w), D.ambil('psb_transactions', w), D.ambil('payments', w), store.get('partners', saya().partnerId)]);
  const trx = [...s.map(t => ({ ...t, jenis: 'Service' })), ...p.map(t => ({ ...t, jenis: 'PSB' }))].sort((a, b) => b.tgl.localeCompare(a.tgl));
  return { trx, bayar: bayar.filter(b => !b.batal).sort((a, b) => b.tgl.localeCompare(a.tgl)), m: m || {} };
}
const nota = (t, m) => aksi('Lihat nota', () => bukaNota(t, m.nama));

export async function halProfilMitra() {
  const { trx, m } = await dataMitra();
  const tot = jumlahkan(trx, x => x.total), byr = jumlahkan(trx, x => x.dibayar);
  $('#isi').innerHTML = `<div class="grid">${stat('Total tagihan', rp(tot))}${stat('Total pembayaran', rp(byr), 'g')}${stat('Sisa tagihan', rp(tot - byr), 'r')}</div>` +
    kartu('Profil mitra', `<p><b>${esc(m.nama)}</b><br>Pemilik: ${esc(m.pemilik)}<br>WhatsApp: ${esc(m.wa)}<br>Alamat: ${esc(m.alamat)}<br>Email: ${esc(m.email)}</p>`) + kartuCek();
  if (!DEMO) $('#mulaiCek').onclick = () => cekKeamanan([['Service semua mitra', () => store.list('service_transactions')], ['Pembayaran semua mitra', () => store.list('payments')],
    ['Biaya internal', () => store.list('transaction_internal')], ['Pendapatan teknisi', () => store.list('technician_earnings')], ['Daftar semua akun', () => store.list('users')]]);
}

export async function halMitraRiwayat({ jenis }) {
  const { trx, m } = await dataMitra();
  const t = trx.filter(x => x.jenis === jenis);
  $('#isi').innerHTML = kartu('Riwayat ' + jenis, jenis === 'Service'
    ? tabel([['Tanggal'], ['Pelanggan'], ['Analisis', 'wrap'], ['Solusi', 'wrap'], ['Rincian', 'wrap'], ['Total', 'n'], ['Nota']],
      t.map(x => [tgl(x.tgl), esc(x.pelanggan), esc(x.analisis), esc(x.solusi), x.items.map(i => `${esc(i.nama)} ${i.qty} × ${rp(i.harga)} = ${rp(i.subtotal)}`).join('<br>'), rp(x.total), nota(x, m)]))
    : tabel([['Tanggal'], ['Pelanggan'], ['Alamat'], ['Status'], ['Harga', 'n'], ['Nota']],
      t.map(x => [tgl(x.tgl), esc(x.pelanggan), esc(x.alamat), badge(x.status), rp(x.total), nota(x, m)])));
  pasangAksi($('#isi'));
}

export async function halTagihan() {
  const { trx, bayar, m } = await dataMitra();
  $('#isi').innerHTML = kartu('Tagihan', tabel([['Nomor'], ['Pelanggan'], ['Tagihan', 'n'], ['Dibayar', 'n'], ['Sisa', 'n'], ['Status'], ['Nota']],
    trx.map(x => [x.no, esc(x.pelanggan), rp(x.total), rp(x.dibayar), rp(x.total - x.dibayar), badge(statusBayar(x.total, x.dibayar)), nota(x, m)]))) +
    kartu('Riwayat pembayaran', tabel([['Tanggal'], ['Nomor'], ['Nominal', 'n'], ['Catatan']], bayar.map(x => [tgl(x.tgl), esc(x.no), rp(x.nominal), esc(x.catatan)])));
  pasangAksi($('#isi'));
}
