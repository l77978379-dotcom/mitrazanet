// Halaman admin: ringkasan, data induk, akun, pengaturan.
import { $, $$, esc, tgl, stat, badge, tabel, kartu, aksi, pasangAksi, konfirmasi, formDialog, jalankan, pilihPeriode, opsi, unduh, unduhCSV, grafik, toast } from './ui.js';
import { rp, jumlahkan, dalamPeriode, hariIni, statusBayar, upahSatuan } from './hitung.js';
import * as D from './data.js';
import { store, auth } from './db.js';
import { perusahaan } from './nota.js';
import { buka, muatUlang } from './app.js';

const isi = html => { $('#isi').innerHTML = html; pasangAksi($('#isi')); };
const lakukan = async (proses, pesan) => { const ok = await jalankan(proses, pesan); if (ok) await muatUlang(); return ok; };
const tanya = (pesan, proses, sukses) => konfirmasi(pesan, () => lakukan(proses, sukses));

export async function muatSemua() {
  const [s, p, dalam, bayar, upah, mitra, tim, biaya, payout] = await Promise.all(['service_transactions', 'psb_transactions', 'transaction_internal', 'payments', 'technician_earnings', 'partners', 'technicians', 'company_expenses', 'technician_payouts'].map(c => D.ambil(c)));
  const peta = new Map(dalam.map(x => [x.id, x]));
  const trx = [...s.map(t => ({ ...t, jenis: 'Service' })), ...p.map(t => ({ ...t, jenis: 'PSB' }))]
    .map(t => ({ ...t, internal: peta.get(t.id) || {} })).sort((a, b) => b.tgl.localeCompare(a.tgl) || b.no.localeCompare(a.no));
  // Setoran ke perusahaan disimpan di company_expenses (jenis 'setoran') supaya aturan Firestore tidak perlu diubah.
  const setor = biaya.filter(b => b.jenis === 'setoran');
  return { trx, bayar, upah, mitra, tim, biaya: biaya.filter(b => b.jenis !== 'setoran'), setor, payout, namaMitra: id => mitra.find(m => m.id === id)?.nama || '-', namaTek: id => tim.find(t => t.id === id)?.nama || id };
}

function ringkas(d, periode) {
  const dlm = x => dalamPeriode(x.tgl, periode);
  const t = d.trx.filter(dlm), up = d.upah.filter(dlm);
  const int = k => jumlahkan(t, x => x.internal[k]);
  const r = { t, tagihan: jumlahkan(t, x => x.total), piutang: jumlahkan(t, x => Math.max(0, x.total - x.dibayar)),
    diterima: jumlahkan(d.bayar.filter(b => !b.batal && dlm(b)), b => b.nominal), sewa: int('sewa'), barang: int('barang'), material: int('material'),
    lain: jumlahkan(d.biaya.filter(b => !b.batal && dlm(b)), b => b.nominal),
    upahService: jumlahkan(up.filter(u => u.jenis === 'Service'), u => u.nominal), upahPSB: jumlahkan(up.filter(u => u.jenis === 'PSB'), u => u.nominal),
    dibayarTek: jumlahkan(d.payout.filter(p => !p.batal && dlm(p)), p => p.nominal) };
  r.upah = r.upahService + r.upahPSB;
  r.laba = r.tagihan - r.upah - r.material - r.lain;
  r.utang = jumlahkan(d.upah, u => u.nominal) - jumlahkan(d.payout.filter(p => !p.batal), p => p.nominal);
  return r;
}

// Posisi uang tunai: diterima dari mitra, dikurangi yang sudah diteruskan.
const kas = d => {
  const sah = a => jumlahkan(a.filter(x => !x.batal), x => x.nominal);
  const masuk = sah(d.bayar), setor = sah(d.setor), teknisi = sah(d.payout);
  return { masuk, setor, teknisi, sisa: masuk - setor - teknisi };
};

export async function halKas() {
  const d = await muatSemua(), k = kas(d), hak = ringkas(d, 'semua');
  const hakPerusahaan = hak.sewa + hak.barang;
  const nominal = v => v > 0 || (toast('Nominal harus lebih dari 0.', true), false);
  const kolom = x => [{ n: 'tgl', l: 'Tanggal', t: 'date', v: x?.tgl || hariIni(), r: true }, { n: 'nominal', l: 'Nominal', t: 'number', v: x?.nominal, r: true }];
  const formSetor = x => formDialog(x ? 'Edit setoran' : 'Setor ke perusahaan', [...kolom(x), { n: 'ket', l: 'Catatan', v: x?.ket }],
    v => nominal(v.nominal) && lakukan(() => D.simpanDok('company_expenses', x?.id, { ...v, jenis: 'setoran', batal: false }, x, 'Setoran perusahaan'), 'Setoran tercatat.'));
  const formTek = () => formDialog('Beri ke teknisi', [{ n: 'technicianId', l: 'Teknisi', t: 'select', o: d.tim.map(t => [t.id, t.nama]) }, ...kolom(), { n: 'catatan', l: 'Catatan' }],
    v => nominal(v.nominal) && lakukan(() => D.simpanDok('technician_payouts', undefined, { ...v, batal: false }, undefined, 'Pembayaran teknisi ' + d.namaTek(v.technicianId)), 'Pembayaran teknisi tercatat.'));
  const baris = [
    ...d.bayar.map(p => ({ ...p, arah: 'Diterima admin', dari: d.namaMitra(p.partnerId), ket: p.catatan })),
    ...d.setor.map(p => ({ ...p, arah: 'Disetor ke perusahaan', dari: 'Perusahaan', asal: p })),
    ...d.payout.map(p => ({ ...p, arah: 'Diberikan ke teknisi', dari: d.namaTek(p.technicianId), ket: p.catatan }))
  ].sort((a, b) => b.tgl.localeCompare(a.tgl));
  isi(`<div class="toolbar">${aksi('+ Terima dari mitra', () => buka('bayar'), 'primary')}${aksi('+ Setor ke perusahaan', () => formSetor())}${aksi('+ Beri ke teknisi', formTek)}</div>
    <div class="grid">${stat('Sudah diterima admin', rp(k.masuk), 'g')}${stat('Sudah disetor ke perusahaan', rp(k.setor))}${stat('Sudah diberikan ke teknisi', rp(k.teknisi))}${stat('Uang di admin saat ini', rp(k.sisa), k.sisa < 0 ? 'r' : 'g')}
    ${stat(k.setor > hakPerusahaan ? 'Lebih setor' : 'Hak perusahaan belum disetor', rp(Math.abs(hakPerusahaan - k.setor)))}${stat(hak.utang < 0 ? 'Teknisi lebih bayar' : 'Hak teknisi belum dibayar', rp(Math.abs(hak.utang)))}</div>` +
    kartu('Riwayat uang', tabel([['Tanggal'], ['Keterangan'], ['Dari / kepada'], ['Nominal', 'n'], ['Catatan'], ['Aksi']],
      baris.map(x => [tgl(x.tgl), x.arah, esc(x.dari), rp(x.nominal), esc(x.ket), x.batal ? badge('Batal') : x.asal
        ? aksi('Edit', () => formSetor(x.asal)) + ' ' + aksi('Batalkan', () => { const { id, ...isiLama } = x.asal; tanya('Batalkan setoran ini?', () => D.simpanDok('company_expenses', id, { ...isiLama, batal: true }, x.asal, 'Batalkan setoran'), 'Dibatalkan.'); }, 'danger')
        : '-']))));
  pasangAksi($('#isi'));
}

export async function halDashboard() {
  const d = await muatSemua();
  if (!d.tim.length) {
    return isi(kartu('Selamat datang', '<p>Database masih kosong. Tekan tombol ini sekali untuk mengisi daftar harga, tarif PSB, dan tiga teknisi.</p>' + aksi('Siapkan data awal', () => lakukan(D.siapkanDataAwal, 'Data awal tersimpan.'), 'primary')));
  }
  const r = ringkas(d, 'semua');
  const bulan = [...Array(6)].map((_, i) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - 5 + i); return [`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`, x.toLocaleDateString('id-ID', { month: 'short' })]; });
  const per = f => bulan.map(([b]) => f(d.trx.filter(x => x.tgl.startsWith(b)), b));
  const judul = ['Tagihan dan pembayaran bulanan', 'Pendapatan teknisi', 'Jumlah pekerjaan service', 'Jumlah PSB', 'Piutang mitra'];
  isi(`<div class="grid">
    ${stat('Uang di admin saat ini', rp(kas(d).sisa), kas(d).sisa < 0 ? 'r' : 'g')}${stat('Sudah disetor ke perusahaan', rp(kas(d).setor))}${stat('Sudah diberikan ke teknisi', rp(kas(d).teknisi))}${stat('Total tagihan mitra', rp(r.tagihan))}${stat('Pembayaran diterima', rp(r.diterima), 'g')}${stat('Piutang', rp(r.piutang), 'r')}
    ${stat('Pekerjaan service', d.trx.filter(t => t.jenis === 'Service').length)}${stat('Pelanggan PSB', d.trx.filter(t => t.jenis === 'PSB' && t.status !== 'Dibatalkan').length)}${stat('Pendapatan teknisi', rp(r.upah))}
    ${stat('Sewa alat (perusahaan)', rp(r.sewa), 'g')}${stat('Barang terjual (perusahaan)', rp(r.barang), 'g')}${stat('Modal material', rp(r.material))}
    ${stat('Keuntungan bersih', rp(r.laba), r.laba < 0 ? 'r' : 'g')}${stat('Mitra aktif', d.mitra.filter(m => m.aktif).length)}${stat('Pekerjaan belum lunas', d.trx.filter(x => x.total > x.dibayar).length, 'r')}</div>
    <div class="dua">${judul.map((j, i) => kartu(j, `<div class="chart"><canvas id="g${i}" role="img" aria-label="${j}"></canvas></div>`)).join('')}</div>`);
  const l = bulan.map(b => b[1]);
  grafik('g0', 'bar', l, [['Tagihan', per(a => jumlahkan(a, x => x.total))], ['Diterima', per((a, b) => jumlahkan(d.bayar.filter(p => !p.batal && p.tgl.startsWith(b)), p => p.nominal))]]);
  grafik('g1', 'bar', d.tim.map(t => t.nama), [['Pendapatan', d.tim.map(k => jumlahkan(d.upah.filter(u => u.technicianId === k.id), u => u.nominal))]]);
  grafik('g2', 'line', l, [['Service', per(a => a.filter(x => x.jenis === 'Service').length)]]);
  grafik('g3', 'line', l, [['PSB', per(a => a.filter(x => x.jenis === 'PSB' && x.status !== 'Dibatalkan').length)]]);
  grafik('g4', 'bar', d.mitra.map(m => m.nama), [['Piutang', d.mitra.map(m => jumlahkan(d.trx.filter(x => x.partnerId === m.id), x => Math.max(0, x.total - x.dibayar)))]]);
}

export async function halMitra() {
  const d = await muatSemua();
  const form = m => formDialog(m ? 'Edit mitra' : 'Tambah mitra', [
    { n: 'nama', l: 'Nama mitra', v: m?.nama, r: true }, { n: 'pemilik', l: 'Nama pemilik', v: m?.pemilik }, { n: 'wa', l: 'Nomor WhatsApp', v: m?.wa },
    { n: 'alamat', l: 'Alamat', v: m?.alamat }, { n: 'email', l: 'Email kontak / login', t: 'email', v: m?.email }],
    v => lakukan(() => D.simpanMitra(m?.id, v, m), 'Mitra tersimpan.'));
  isi(`<div class="toolbar"><input id="cari" placeholder="Cari nama mitra">${aksi('+ Tambah mitra', () => form(), 'primary')}</div>${kartu('', '<div id="hasil"></div>')}<div id="detail"></div>`);
  const detail = m => {
    const t = d.trx.filter(x => x.partnerId === m.id), tot = jumlahkan(t, x => x.total), byr = jumlahkan(t, x => x.dibayar);
    $('#detail').innerHTML = kartu('Detail ' + esc(m.nama), `<p class="small muted">UID Firebase: ${esc(m.uid || 'belum punya akun')}</p><div class="grid">${stat('Total tagihan', rp(tot))}${stat('Total pembayaran', rp(byr), 'g')}${stat('Sisa tagihan', rp(tot - byr), 'r')}</div>` +
      tabel([['Nomor'], ['Tanggal'], ['Jenis'], ['Pelanggan'], ['Total', 'n'], ['Status']], t.map(x => [x.no, tgl(x.tgl), x.jenis, esc(x.pelanggan), rp(x.total), badge(statusBayar(x.total, x.dibayar))])));
    $('#detail').scrollIntoView({ behavior: 'smooth' });
  };
  const gambar = () => {
    const q = $('#cari').value.toLowerCase();
    $('#hasil').innerHTML = tabel([['Mitra'], ['Pemilik'], ['WhatsApp'], ['Email'], ['Sisa tagihan', 'n'], ['Status'], ['Aksi']],
      d.mitra.filter(m => m.nama.toLowerCase().includes(q)).map(m => [aksi(esc(m.nama), () => detail(m)), esc(m.pemilik), esc(m.wa), esc(m.email),
        rp(jumlahkan(d.trx.filter(t => t.partnerId === m.id), t => t.total - t.dibayar)), badge(m.aktif ? 'Aktif' : 'Nonaktif'),
        [aksi('Edit', () => form(m)), m.uid ? aksi('Reset password', () => konfirmasi('Kirim email reset password ke ' + m.email + '?', () => jalankan(() => auth.reset(m.email), 'Email reset dikirim.'))) : aksi('Buat akun', () => formAkun(d, 'mitra', m.id, m.email)),
          aksi(m.aktif ? 'Nonaktifkan' : 'Aktifkan', () => tanya(`${m.aktif ? 'Nonaktifkan' : 'Aktifkan'} ${m.nama}?`, () => D.aktifkan('partners', m, !m.aktif), 'Status diubah.')),
          aksi('Hapus', () => tanya('Hapus mitra ' + m.nama + '?', () => D.hapusMitra(m), 'Mitra dihapus.'), 'danger')].join(' ')]));
    pasangAksi($('#hasil'));
  };
  $('#cari').oninput = gambar;
  gambar();
}

export async function halTeknisi() {
  const d = await muatSemua();
  const form = k => formDialog(k ? 'Edit teknisi' : 'Tambah teknisi', [{ n: 'nama', l: 'Nama', v: k?.nama, r: true }, { n: 'wa', l: 'WhatsApp', v: k?.wa }],
    v => lakukan(() => D.simpanTeknisi(k?.id, v, k), 'Teknisi tersimpan.'));
  isi(`<div class="toolbar">${aksi('+ Tambah teknisi', () => form(), 'primary')}</div>` + kartu('', tabel([['Nama'], ['WhatsApp'], ['Email login'], ['Pekerjaan', 'n'], ['Status'], ['Aksi']],
    d.tim.map(k => [esc(k.nama), esc(k.wa), esc(k.email || '-'), new Set(d.upah.filter(u => u.technicianId === k.id).map(u => u.trxId)).size, badge(k.aktif ? 'Aktif' : 'Nonaktif'),
      [aksi('Edit', () => form(k)), k.uid ? aksi('Reset password', () => konfirmasi('Kirim email reset password ke ' + k.email + '?', () => jalankan(() => auth.reset(k.email), 'Email reset dikirim.'))) : aksi('Buat akun', () => formAkun(d, 'teknisi', k.id)),
        aksi(k.aktif ? 'Nonaktifkan' : 'Aktifkan', () => tanya(`${k.aktif ? 'Nonaktifkan' : 'Aktifkan'} ${k.nama}?`, () => D.aktifkan('technicians', k, !k.aktif), 'Status diubah.'))].join(' ')]))));
}

function formAkun(d, role = 'mitra', tautan = '', email = '') {
  const pilihan = [...d.mitra.map(m => ['mitra:' + m.id, 'Mitra: ' + m.nama]), ...d.tim.map(t => ['teknisi:' + t.id, 'Teknisi: ' + t.nama]), ['admin:', 'Admin baru']];
  formDialog('Buat akun login', [{ n: 'siapa', l: 'Untuk', t: 'select', o: pilihan, v: `${role}:${tautan}` }, { n: 'nama', l: 'Nama (khusus admin)' },
    { n: 'email', l: 'Email asli', t: 'email', v: email, r: true }, { n: 'sandi', l: 'Password awal (min. 6)', t: 'password', r: true }],
    v => { const [r, id] = v.siapa.split(':'); return lakukan(() => D.buatAkun({ email: v.email, sandi: v.sandi, role: r, tautan: id, nama: v.nama || 'Admin' }), 'Akun dibuat.'); });
}

export async function halAkun() {
  const [d, users] = await Promise.all([muatSemua(), D.ambil('users')]);
  const ubah = u => formDialog('Atur role ' + u.nama, [
    { n: 'role', l: 'Role', t: 'select', v: u.role, o: [['admin', 'Admin'], ['teknisi', 'Teknisi'], ['mitra', 'Mitra']] },
    { n: 'partnerId', l: 'Mitra (jika role mitra)', t: 'select', v: u.partnerId, o: [['', '-'], ...d.mitra.map(m => [m.id, m.nama])] },
    { n: 'technicianId', l: 'Teknisi (jika role teknisi)', t: 'select', v: u.technicianId, o: [['', '-'], ...d.tim.map(t => [t.id, t.nama])] }],
    v => lakukan(() => D.aturAkun(u, v), 'Akun diperbarui.'));
  isi(`<div class="toolbar">${aksi('+ Buat akun', () => formAkun(d), 'primary')}</div>` + kartu('', tabel([['Nama'], ['Email'], ['Role'], ['Status'], ['Aksi']],
    users.map(u => [esc(u.nama), esc(u.email), esc(u.role), badge(u.aktif ? 'Aktif' : 'Nonaktif'),
      u.id === D.sesi.user.id ? '<span class="muted">Akun Anda</span>' : [aksi('Ubah role', () => ubah(u)),
        aksi('Reset password', () => konfirmasi('Kirim email reset password ke ' + u.email + '?', () => jalankan(() => auth.reset(u.email), 'Email reset dikirim.'))),
        aksi(u.aktif ? 'Nonaktifkan' : 'Aktifkan', () => tanya(`${u.aktif ? 'Nonaktifkan' : 'Aktifkan'} akun ${u.nama}?`, () => D.aturAkun(u, { aktif: !u.aktif }), 'Status akun diubah.'))].join(' ')]))));
}

export async function halHarga() {
  const [harga, psb] = await Promise.all([D.ambil('service_prices'), D.ambil('settings').then(s => s.find(x => x.id === 'psb'))]);
  harga.sort((a, b) => a.urutan - b.urutan);
  const form = h => formDialog(h ? 'Edit harga' : 'Tambah harga', [
    { n: 'nama', l: 'Nama pekerjaan / barang', v: h?.nama, r: true }, { n: 'satuan', l: 'Satuan', v: h?.satuan || 'unit', r: true },
    { n: 'harga', l: 'Harga mitra', t: 'number', v: h?.harga ?? 0, r: true }, { n: 'sewa', l: 'Sewa alat (perusahaan)', t: 'number', v: h?.sewa ?? 0 },
    { n: 'barang', l: 'Barang (perusahaan)', t: 'number', v: h?.barang ?? 0 }, { n: 'material', l: 'Modal barang (opsional)', t: 'number', v: h?.material ?? 0 }],
    v => lakukan(() => D.simpanHarga(h?.id, { ...v, urutan: h?.urutan ?? Date.now() }, h), 'Harga tersimpan.'));
  isi(`<div class="toolbar">${aksi('+ Tambah harga', () => form(), 'primary')}</div>` + kartu('Daftar harga service', tabel(
    [['Pekerjaan / barang'], ['Satuan'], ['Harga mitra', 'n'], ['Sewa', 'n'], ['Barang', 'n'], ['Teknisi', 'n'], ['Modal', 'n'], ['Aksi']],
    harga.map(h => [esc(h.nama), esc(h.satuan), rp(h.harga), rp(h.sewa), rp(h.barang), rp(upahSatuan(h)), rp(h.material),
      aksi('Edit', () => form(h)) + ' ' + aksi('Hapus', () => tanya('Hapus harga ' + h.nama + '?', () => D.hapusHarga(h), 'Harga dihapus.'), 'danger')]))) +
    kartu('Tarif PSB', `<p>Pendapatan teknisi per pelanggan: <b>${rp(psb?.tarif ?? 75000)}</b> ${aksi('Ubah', () => formDialog('Tarif PSB', [{ n: 'tarif', l: 'Tarif per pelanggan', t: 'number', v: psb?.tarif ?? 75000, r: true }], v => lakukan(() => D.simpanSetting('psb', v, psb), 'Tarif tersimpan.')))}</p><p class="muted small">Perubahan harga tidak mengubah transaksi lama.</p>`));
}

export async function halLaporan() {
  const d = await muatSemua();
  const formBiaya = b => formDialog('Biaya operasional', [{ n: 'tgl', l: 'Tanggal', t: 'date', v: b?.tgl || hariIni(), r: true }, { n: 'ket', l: 'Keterangan', v: b?.ket, r: true }, { n: 'nominal', l: 'Nominal', t: 'number', v: b?.nominal, r: true }],
    v => lakukan(() => D.simpanDok('company_expenses', b?.id, { ...v, batal: false }, b, 'Biaya operasional'), 'Biaya tersimpan.'));
  isi(`<div class="toolbar">${pilihPeriode()}<button class="btn" id="csv">Ekspor CSV</button>${aksi('+ Biaya operasional', () => formBiaya(), 'primary')}</div><div id="hasil"></div>`);
  let baris = [];
  const gambar = () => {
    const p = $('#per').value, r = ringkas(d, p);
    const laba = [['Total tagihan mitra', r.tagihan], ['Pendapatan teknisi service', -r.upahService], ['Pendapatan teknisi PSB', -r.upahPSB], ['Total pendapatan teknisi', -r.upah],
      ['Bagian perusahaan (sewa + barang)', r.tagihan - r.upah], ['• sewa alat', r.sewa], ['• barang', r.barang], ['Modal material', -r.material], ['Biaya operasional lainnya', -r.lain], ['Keuntungan bersih', r.laba]];
    const kas = [['Uang diterima dari mitra', r.diterima], ['Piutang (tagihan periode ini)', r.piutang], ['Hak pendapatan teknisi', r.upah], ['Dibayarkan ke teknisi', r.dibayarTek], ['Utang ke teknisi (semua waktu)', r.utang]];
    baris = [...laba, ...kas];
    const t = x => tabel([['Komponen'], ['Nilai', 'n']], x.map(([a, b]) => [a, rp(b)]));
    const biaya = d.biaya.filter(b => !b.batal && dalamPeriode(b.tgl, p));
    $('#hasil').innerHTML = `<div class="dua">${kartu('Laba rugi (berdasarkan tagihan)', t(laba))}${kartu('Kas, piutang, dan utang', t(kas))}</div><br>` +
      kartu('Biaya operasional', tabel([['Tanggal'], ['Keterangan'], ['Nominal', 'n'], ['Aksi']], biaya.map(b => [tgl(b.tgl), esc(b.ket), rp(b.nominal),
        aksi('Edit', () => formBiaya(b)) + ' ' + aksi('Hapus', () => tanya('Hapus biaya ini?', () => D.simpanDok('company_expenses', b.id, { tgl: b.tgl, ket: b.ket, nominal: b.nominal, batal: true }, b, 'Hapus biaya'), 'Dihapus.'), 'danger')])));
    pasangAksi($('#hasil'));
  };
  $('#per').onchange = gambar;
  $('#csv').onclick = () => unduhCSV('laporan-keuangan.csv', [['Komponen', 'Nilai'], ...baris]);
  gambar();
}

export async function halPendapatan() {
  const d = await muatSemua();
  const formBayar = (k, p) => formDialog((p ? 'Edit pembayaran ' : 'Bayar ') + k.nama, [{ n: 'tgl', l: 'Tanggal', t: 'date', v: p?.tgl || hariIni(), r: true }, { n: 'nominal', l: 'Nominal', t: 'number', v: p?.nominal, r: true }, { n: 'catatan', l: 'Catatan', v: p?.catatan }],
    v => v.nominal > 0 ? lakukan(() => D.simpanDok('technician_payouts', p?.id, { ...v, technicianId: k.id, batal: false }, p, 'Pembayaran teknisi ' + k.nama), 'Tersimpan.') : (toast('Nominal harus lebih dari 0.', true), false));
  isi(`<div class="toolbar">${pilihPeriode()}<button class="btn" id="csv">Ekspor CSV</button></div><div id="hasil"></div>`);
  let data = [];
  const gambar = () => {
    const per = $('#per').value;
    data = d.upah.filter(u => dalamPeriode(u.tgl, per)).sort((a, b) => b.tgl.localeCompare(a.tgl));
    const jml = (id, j) => jumlahkan(data.filter(u => (!id || u.technicianId === id) && (!j || u.jenis === j)), u => u.nominal);
    const aktif = d.payout.filter(p => !p.batal);
    const saldo = id => jumlahkan(d.upah.filter(u => u.technicianId === id), u => u.nominal) - jumlahkan(aktif.filter(p => p.technicianId === id), p => p.nominal);
    $('#hasil').innerHTML = kartu('Ringkasan', tabel([['Teknisi'], ['Service', 'n'], ['PSB', 'n'], ['Total', 'n'], ['Pekerjaan', 'n'], ['Belum dibayar (semua waktu)', 'n'], ['Aksi']],
      d.tim.map(k => [esc(k.nama), rp(jml(k.id, 'Service')), rp(jml(k.id, 'PSB')), rp(jml(k.id)), data.filter(u => u.technicianId === k.id).length,
        saldo(k.id) < 0 ? `Lebih bayar ${rp(-saldo(k.id))}` : rp(saldo(k.id)), aksi('Bayar', () => formBayar(k))]),
      ['Total', rp(jml('', 'Service')), rp(jml('', 'PSB')), rp(jml()), data.length, rp(jumlahkan(d.tim, k => saldo(k.id))), ''])) + '<br>' +
      kartu('Detail setiap pekerjaan', tabel([['Tanggal'], ['Teknisi'], ['Nomor'], ['Pekerjaan', 'wrap'], ['Komponen', 'n'], ['Orang', 'n'], ['Bagian', 'n']],
        data.map(u => [tgl(u.tgl), esc(d.namaTek(u.technicianId)), u.no, esc(u.nama), rp(u.komponen), u.orang, rp(u.nominal)]))) + '<br>' +
      kartu('Riwayat pembayaran ke teknisi', tabel([['Tanggal'], ['Teknisi'], ['Nominal', 'n'], ['Catatan'], ['Aksi']],
        [...d.payout].sort((a, b) => b.tgl.localeCompare(a.tgl)).map(p => [tgl(p.tgl), esc(d.namaTek(p.technicianId)), rp(p.nominal), esc(p.catatan), p.batal ? badge('Batal')
          : aksi('Edit', () => formBayar(d.tim.find(k => k.id === p.technicianId) || { id: p.technicianId, nama: p.technicianId }, p)) + ' ' +
            aksi('Batalkan', () => { const { id, ...x } = p; tanya('Batalkan pembayaran ini?', () => D.simpanDok('technician_payouts', id, { ...x, batal: true }, p, 'Batalkan pembayaran teknisi'), 'Dibatalkan.'); }, 'danger')])));
    pasangAksi($('#hasil'));
  };
  $('#per').onchange = gambar;
  $('#csv').onclick = () => unduhCSV('pendapatan-teknisi.csv', [['Tanggal', 'Teknisi', 'Nomor', 'Pekerjaan', 'Bagian'], ...data.map(u => [u.tgl, d.namaTek(u.technicianId), u.no, u.nama, u.nominal])]);
  gambar();
}

export const SEMUA_COL = ['users', 'partners', 'partner_directory', 'technicians', 'service_transactions', 'psb_transactions', 'transaction_internal', 'service_prices', 'job_catalog', 'payments', 'technician_earnings', 'technician_payouts', 'company_expenses', 'settings', 'psb_keys', 'job_reports', 'activity_logs'];

export async function halAtur() {
  isi(kartu('Profil perusahaan', `<form id="f" class="form"><label>Nama perusahaan<input id="nm" value="${esc(perusahaan.nama)}" required></label><label>Logo (untuk aplikasi dan nota)<input type="file" id="lg" accept="image/*"></label><div class="penuh"><button class="btn primary">Simpan</button></div></form>`) +
    kartu('Cadangan data', '<p class="muted">Unduh seluruh data sebagai file JSON. Lakukan secara berkala, misalnya tiap minggu.</p><button class="btn" id="backup">Unduh backup</button>'));
  $('#f').onsubmit = e => {
    e.preventDefault();
    lakukan(async () => {
      let logo = perusahaan.logo;
      const file = $('#lg').files[0];
      if (file) {
        const g = await createImageBitmap(file), c = document.createElement('canvas'), s = Math.min(1, 256 / Math.max(g.width, g.height));
        c.width = g.width * s; c.height = g.height * s;
        c.getContext('2d').drawImage(g, 0, 0, c.width, c.height);
        logo = c.toDataURL('image/png');
      }
      const baru = { nama: $('#nm').value.trim(), logo };
      await D.simpanSetting('company', baru, { ...perusahaan });
      Object.assign(perusahaan, baru);
    }, 'Profil tersimpan.');
  };
  $('#backup').onclick = () => jalankan(async () => {
    const hasil = {};
    for (const c of SEMUA_COL) hasil[c] = await store.list(c);
    unduh(`backup-mitra-zanet-${hariIni()}.json`, JSON.stringify(hasil, null, 2), 'application/json');
  }, 'Backup diunduh.');
}

export async function halAktivitas() {
  const log = (await D.ambil('activity_logs')).sort((a, b) => b.waktu.localeCompare(a.waktu)).slice(0, 300);
  const lihat = l => { const dlg = $('#dialog'); dlg.innerHTML = `<h3>${esc(l.aksi)}</h3><b>Sebelum</b><pre>${esc(l.sebelum || '-')}</pre><b>Sesudah</b><pre>${esc(l.sesudah || '-')}</pre><button class="btn" id="tutup">Tutup</button>`; $('#tutup').onclick = () => dlg.close(); dlg.showModal(); };
  isi(kartu('Riwayat aktivitas dan perubahan (300 terbaru)', tabel([['Waktu'], ['Pengguna'], ['Aksi'], ['Rincian']],
    log.map(l => [new Date(l.waktu).toLocaleString('id-ID'), esc(l.nama), esc(l.aksi), aksi('Lihat', () => lihat(l))]))));
}
