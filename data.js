// Aturan bisnis: semua penyimpanan data lewat sini.
import { store, auth } from './db.js';
import { bagiRata, hitungItem, upahSatuan, jumlahkan, hariIni } from './hitung.js';

export const sesi = { user: null };
let tembolok = {};
export const segarkan = () => { tembolok = {}; };
export function ambil(col, where = []) {
  const k = col + JSON.stringify(where);
  tembolok[k] ??= store.list(col, where).catch(e => { delete tembolok[k]; throw e; });
  return tembolok[k];
}

const set = (col, id, data) => { const { id: _, ...isi } = data; return { op: 'set', col, id, data: isi }; };
const ubah = (col, id, data) => ({ op: 'update', col, id, data });
const hapus = (col, id) => ({ op: 'delete', col, id });
function catat(aksi, col, docId, sebelum = null, sesudah = null) {
  const teks = v => (v ? JSON.stringify(v, (k, x) => (k === 'logo' ? '(gambar)' : x)).slice(0, 20000) : '');
  return set('activity_logs', store.id(), { waktu: new Date().toISOString(), uid: sesi.user.id, nama: sesi.user.nama, aksi, col, docId, sebelum: teks(sebelum), sesudah: teks(sesudah) });
}
async function simpan(ops) { await store.commit(ops); segarkan(); }

// ---------- Data awal ----------
export const HARGA_AWAL = [
  // nama, satuan, harga mitra, sewa alat, barang
  ['Sambung kabel fiber optik', 'titik', 35000, 20000, 0], ['Pencarian kabel atau jalur', 'kali', 20000, 0, 0],
  ['Kabel per meter', 'meter', 1500, 0, 1500], ['Pemakaian OTDR', 'kali', 35000, 20000, 0],
  ['Converter single tanpa adaptor', 'unit', 15000, 0, 15000], ['Converter 2 FO', 'unit', 25000, 0, 25000],
  ['Converter 3 FO', 'unit', 35000, 0, 35000], ['Converter 4 FO', 'unit', 45000, 0, 45000],
  ['Converter 6 FO', 'unit', 55000, 0, 55000], ['Adaptor 9V atau 5V', 'unit', 15000, 0, 15000],
  ['Router bekas', 'unit', 40000, 0, 40000], ['Teknisi cek', 'kali', 15000, 0, 0]
];
const opsHarga = (id, h) => [set('service_prices', id, h), set('job_catalog', id, { nama: h.nama, satuan: h.satuan, upah: upahSatuan(h), urutan: h.urutan })];

export async function siapkanDataAwal() {
  if ((await store.list('service_prices')).length) throw new Error('Data awal sudah ada.');
  const ops = HARGA_AWAL.flatMap(([nama, satuan, harga, sewa, barang], i) =>
    opsHarga('h' + String(i + 1).padStart(2, '0'), { nama, satuan, harga, sewa, barang, material: 0, urutan: i + 1 }));
  const tim = [['mufid', 'Mufid'], ['afifudin', 'Afifudin'], ['wawan', 'Wawan']];
  for (const [id, nama] of tim) ops.push(set('technicians', id, { nama, wa: '', email: '', uid: '', aktif: true }));
  ops.push(set('settings', 'team', { list: tim.map(([id, nama]) => ({ id, nama, aktif: true })) }),
    set('settings', 'psb', { tarif: 75000 }), set('settings', 'company', { nama: 'Mitra ZANET', logo: '' }),
    catat('Menyiapkan data awal', 'settings', '-'));
  await simpan(ops);
}

// ---------- Harga, tarif, profil ----------
export async function simpanHarga(id, h, lama) {
  if (upahSatuan(h) < 0) throw new Error('Sewa + barang tidak boleh melebihi harga mitra.');
  id ||= store.id();
  await simpan([...opsHarga(id, h), catat(lama ? 'Ubah harga' : 'Tambah harga', 'service_prices', id, lama, h)]);
}
export const hapusHarga = h => simpan([hapus('service_prices', h.id), hapus('job_catalog', h.id), catat('Hapus harga', 'service_prices', h.id, h)]);
export const simpanSetting = (id, data, lama) => simpan([set('settings', id, data), catat('Ubah pengaturan ' + id, 'settings', id, lama, data)]);

// ---------- Mitra dan teknisi ----------
export async function simpanMitra(id, d, lama) {
  id ||= store.id();
  const baru = { ...lama, ...d, uid: lama?.uid || '', aktif: lama?.aktif ?? true };
  const ops = [set('partners', id, baru), set('partner_directory', id, { nama: baru.nama, aktif: baru.aktif }), catat(lama ? 'Ubah mitra' : 'Tambah mitra', 'partners', id, lama, baru)];
  if (baru.uid) ops.push(ubah('users', baru.uid, { nama: baru.nama }));
  await simpan(ops);
}
export async function hapusMitra(m) {
  const dipakai = (await store.list('service_transactions', [['partnerId', m.id]])).length + (await store.list('psb_transactions', [['partnerId', m.id]])).length;
  if (dipakai) throw new Error('Mitra sudah punya transaksi. Gunakan Nonaktifkan agar riwayat tetap ada.');
  const ops = [hapus('partners', m.id), hapus('partner_directory', m.id), catat('Hapus mitra', 'partners', m.id, m)];
  if (m.uid) ops.push(ubah('users', m.uid, { aktif: false }));
  await simpan(ops);
}
async function opsTim(id, isi) {
  const lama = (await store.get('settings', 'team'))?.list || [];
  return set('settings', 'team', { list: [...lama.filter(t => t.id !== id), { id, ...isi }] });
}
export async function simpanTeknisi(id, d, lama) {
  id ||= store.id();
  const baru = { ...lama, ...d, uid: lama?.uid || '', email: lama?.email || '', aktif: lama?.aktif ?? true };
  delete baru.id;
  const ops = [set('technicians', id, baru), await opsTim(id, { nama: baru.nama, aktif: baru.aktif }), catat(lama ? 'Ubah teknisi' : 'Tambah teknisi', 'technicians', id, lama, baru)];
  if (baru.uid) ops.push(ubah('users', baru.uid, { nama: baru.nama }));
  await simpan(ops);
}

// ---------- Akun ----------
export async function buatAkun({ email, sandi, role, tautan, nama }) {
  let induk = null, col = '';
  if (role !== 'admin') {
    col = role === 'mitra' ? 'partners' : 'technicians';
    induk = await store.get(col, tautan);
    if (!induk) throw new Error('Pilih mitra atau teknisi yang sesuai.');
    if (induk.uid) throw new Error('Sudah punya akun. Putuskan atau ubah akun lamanya dulu.');
    nama = induk.nama;
  }
  const uid = await auth.buatAkun(email, sandi);
  const profil = { nama, email, role, partnerId: role === 'mitra' ? tautan : '', technicianId: role === 'teknisi' ? tautan : '', aktif: true };
  const ops = [set('users', uid, profil), catat('Buat akun ' + role, 'users', uid, null, profil)];
  if (col) ops.push(ubah(col, tautan, { uid, email }));
  await simpan(ops);
}
export async function aturAkun(u, perubahan) {
  if (u.id === sesi.user.id) throw new Error('Akun yang sedang Anda pakai tidak bisa diubah.');
  const baru = { ...u, ...perubahan };
  if (baru.role === 'mitra' && !baru.partnerId) throw new Error('Pilih mitra untuk akun ini.');
  if (baru.role === 'teknisi' && !baru.technicianId) throw new Error('Pilih teknisi untuk akun ini.');
  if (baru.role !== 'mitra') baru.partnerId = '';
  if (baru.role !== 'teknisi') baru.technicianId = '';
  const ops = [set('users', u.id, baru), catat('Ubah akun', 'users', u.id, u, baru)];
  // Lepaskan tautan lama dan pasang yang baru.
  for (const [col, k] of [['partners', 'partnerId'], ['technicians', 'technicianId']]) {
    if (u[k] && u[k] !== baru[k] && await store.get(col, u[k])) ops.push(ubah(col, u[k], { uid: '' }));
    if (baru[k] && u[k] !== baru[k]) ops.push(ubah(col, baru[k], { uid: u.id, email: u.email }));
  }
  await simpan(ops);
}
export async function aktifkan(col, data, aktif) {
  const ops = [ubah(col, data.id, { aktif }), catat((aktif ? 'Aktifkan ' : 'Nonaktifkan ') + data.nama, col, data.id)];
  if (col === 'partners') ops.push(ubah('partner_directory', data.id, { aktif }));
  if (col === 'technicians') ops.push(await opsTim(data.id, { nama: data.nama, aktif }));
  if (data.uid) ops.push(ubah('users', data.uid, { aktif }));
  await simpan(ops);
}

// ---------- Transaksi ----------
const COL = { Service: 'service_transactions', PSB: 'psb_transactions' };
export const colTransaksi = j => COL[j];
const dibayarDari = bayar => jumlahkan(bayar.filter(b => !b.batal), b => b.nominal);
const kunciPSB = f => [f.partnerId, f.hp.replace(/\D/g, ''), f.alamat.toLowerCase().replace(/[^a-z0-9]/g, '')].join('_').slice(0, 300);

/** f: data form; lama: transaksi yang diedit (atau null); laporan: laporan teknisi yang disetujui. */
export async function simpanTransaksi(jenis, f, lama = null, laporan = null) {
  const col = COL[jenis];
  if (!f.partnerId) throw new Error('Pilih mitra.');
  if (!f.pelanggan.trim()) throw new Error('Nama pelanggan wajib diisi.');
  const id = lama?.id || store.id();
  const dasar = { tgl: f.tgl, partnerId: f.partnerId, pelanggan: f.pelanggan.trim(), hp: f.hp, alamat: f.alamat };
  let trx, dalam, bagian = [];

  if (jenis === 'Service') {
    if (!f.items.length) throw new Error('Tambahkan minimal satu pekerjaan.');
    const hasil = f.items.map(i => {
      if (!(Number.isInteger(i.qty) && i.qty > 0)) throw new Error('Jumlah harus angka bulat lebih dari 0.');
      if (i.harga < 0 || i.sewa < 0 || i.barang < 0 || upahSatuan(i) < 0) throw new Error(`Periksa harga "${i.nama}": sewa + barang melebihi harga.`);
      if (upahSatuan(i) > 0 && !i.teknisi.length) throw new Error(`Pilih teknisi untuk "${i.nama}".`);
      return hitungItem(i);
    });
    f.items.forEach((i, k) => Object.entries(bagiRata(hasil[k].upah, i.teknisi)).forEach(([t, nominal]) => {
      if (nominal > 0) bagian.push({ kunci: k, technicianId: t, nama: i.nama, komponen: hasil[k].upah, orang: i.teknisi.length, nominal });
    }));
    const jml = x => jumlahkan(hasil, h => h[x]);
    trx = { ...dasar, analisis: f.analisis, solusi: f.solusi, total: jml('tagihan'),
      items: f.items.map((i, k) => ({ nama: i.nama, satuan: i.satuan, harga: i.harga, qty: i.qty, subtotal: hasil[k].tagihan })) };
    dalam = { jenis, items: f.items, catatan: f.catatan, sewa: jml('sewa'), barang: jml('barang'), material: jml('material'), upah: jml('upah') };
  } else {
    const sah = f.status === 'Selesai' && f.konfirmasi;
    const tarif = f.tarif;
    if (!f.teknisi.length) throw new Error('Pilih minimal satu teknisi.');
    if (f.status === 'Selesai' && !(f.harga >= tarif)) throw new Error(`Harga tagihan PSB minimal sama dengan pendapatan teknisi (${tarif}).`);
    if (sah) bagian = Object.entries(bagiRata(tarif, f.teknisi)).map(([t, nominal]) => ({ kunci: 0, technicianId: t, nama: 'Pemasangan baru', komponen: tarif, orang: f.teknisi.length, nominal }));
    trx = { ...dasar, idPel: f.idPel, status: f.status, konfirmasi: f.konfirmasi, harga: f.harga, total: sah ? f.harga : 0 };
    dalam = { jenis, catatan: f.catatan, teknisi: f.teknisi, tarif, sewa: 0, barang: sah ? f.harga - tarif : 0, material: 0, upah: sah ? tarif : 0 };
  }

  const ops = [];
  // Satu pemasangan hanya boleh dihitung sekali.
  if (jenis === 'PSB') {
    const kunci = f.status === 'Dibatalkan' ? '' : kunciPSB(f);
    if (kunci) {
      const ada = await store.get('psb_keys', kunci);
      if (ada && ada.trxId !== id) throw new Error('Pemasangan untuk pelanggan dan alamat ini sudah pernah dicatat.');
      ops.push(set('psb_keys', kunci, { trxId: id }));
    }
    if (lama?.kunci && lama.kunci !== kunci) ops.push(hapus('psb_keys', lama.kunci));
    trx.kunci = kunci;
  }

  const bayar = lama ? await store.list('payments', [['trxId', id]]) : [];
  trx.dibayar = dibayarDari(bayar);
  trx.no = lama?.no;
  if (!trx.no) {
    const tahun = f.tgl.slice(0, 4), awalan = jenis === 'PSB' ? 'PSB' : 'SRV';
    trx.no = `${awalan}-${tahun}-${String(await store.nomor(awalan + tahun)).padStart(4, '0')}`;
  }
  ops.push(set(col, id, trx), set('transaction_internal', id, dalam));
  // Pembagian lama diganti seluruhnya, sehingga tidak pernah terhitung dua kali.
  for (const e of await store.list('technician_earnings', [['trxId', id]])) ops.push(hapus('technician_earnings', e.id));
  for (const { kunci, ...b } of bagian) ops.push(set('technician_earnings', `${id}_${kunci}_${b.technicianId}`, { ...b, trxId: id, no: trx.no, jenis, tgl: trx.tgl, pelanggan: trx.pelanggan }));
  for (const p of bayar) if (p.partnerId !== trx.partnerId) ops.push(ubah('payments', p.id, { partnerId: trx.partnerId }));
  if (laporan) ops.push(ubah('job_reports', laporan.id, { status: 'Disetujui', trxNo: trx.no }));
  ops.push(catat(lama ? 'Edit transaksi ' + trx.no : 'Transaksi baru ' + trx.no, col, id, lama, { ...trx, internal: dalam }));
  await simpan(ops);
  return trx.no;
}

export async function hapusTransaksi(jenis, t) {
  const ops = [hapus(COL[jenis], t.id), hapus('transaction_internal', t.id), catat('Hapus transaksi ' + t.no, COL[jenis], t.id, t)];
  for (const e of await store.list('technician_earnings', [['trxId', t.id]])) ops.push(hapus('technician_earnings', e.id));
  for (const p of await store.list('payments', [['trxId', t.id]])) ops.push(ubah('payments', p.id, { batal: true }));
  if (t.kunci) ops.push(hapus('psb_keys', t.kunci));
  await simpan(ops);
}

// ---------- Pembayaran ----------
/** daftar: transaksi (tertua dulu). Nominal dibagi ke nota tertua lebih dulu. */
export async function catatBayar(daftar, { tgl, nominal, catatan, lebih }) {
  if (!(Number.isInteger(nominal) && nominal > 0)) throw new Error('Nominal harus lebih dari 0.');
  const segar = [];
  for (const t of daftar) {
    const x = await store.get(COL[t.jenis], t.id);
    const bayar = await store.list('payments', [['trxId', t.id]]);
    if (x) segar.push({ ...x, jenis: t.jenis, sisa: x.total - dibayarDari(bayar), dibayar: dibayarDari(bayar) });
  }
  const sisa = jumlahkan(segar, t => Math.max(0, t.sisa));
  if (!segar.length) throw new Error('Tidak ada tagihan.');
  if (nominal > sisa && !lebih) throw new Error('Nominal melebihi sisa tagihan. Centang "Izinkan lebih bayar" bila memang benar.');
  let uang = nominal;
  const ops = [];
  for (let i = 0; i < segar.length && uang > 0; i++) {
    const t = segar[i];
    const n = i === segar.length - 1 ? uang : Math.min(uang, Math.max(0, t.sisa));
    if (!n) continue;
    uang -= n;
    const p = { trxId: t.id, jenis: t.jenis, no: t.no, partnerId: t.partnerId, tgl, nominal: n, catatan, batal: false };
    ops.push(set('payments', store.id(), p), ubah(COL[t.jenis], t.id, { dibayar: t.dibayar + n }), catat('Pembayaran ' + t.no, 'payments', t.id, null, p));
  }
  await simpan(ops);
}
export async function ubahBayar(p, perubahan) {
  const semua = await store.list('payments', [['trxId', p.trxId]]);
  const baru = { ...p, ...perubahan };
  if (!(Number.isInteger(baru.nominal) && baru.nominal > 0)) throw new Error('Nominal harus lebih dari 0.');
  const dibayar = dibayarDari(semua.map(x => (x.id === p.id ? baru : x)));
  const ops = [set('payments', p.id, baru), catat((baru.batal ? 'Batalkan' : 'Edit') + ' pembayaran ' + p.no, 'payments', p.id, p, baru)];
  if (await store.get(COL[p.jenis], p.trxId)) ops.push(ubah(COL[p.jenis], p.trxId, { dibayar }));
  await simpan(ops);
}

export async function simpanDok(col, id, data, lama, label) {
  id ||= store.id();
  await simpan([set(col, id, data), catat(label, col, id, lama, data)]);
}

// ---------- Laporan teknisi ----------
export async function kirimLaporan(d) {
  if (!d.pelanggan.trim()) throw new Error('Nama pelanggan wajib diisi.');
  if (!d.teknisi.includes(sesi.user.technicianId)) throw new Error('Nama Anda harus ikut dalam laporan.');
  await store.commit([set('job_reports', store.id(), { ...d, technicianId: sesi.user.technicianId, uid: sesi.user.id, status: 'Menunggu', dibuat: new Date().toISOString() })]);
  segarkan();
}
export async function tarikLaporan(l) { await store.commit([hapus('job_reports', l.id)]); segarkan(); }
export const tolakLaporan = (l, alasan) => simpan([ubah('job_reports', l.id, { status: 'Ditolak', alasan }), catat('Tolak laporan', 'job_reports', l.id, l)]);

// ---------- Data contoh (hanya mode contoh) ----------
export async function isiContoh() {
  sesi.user = { id: 'demo-admin', nama: 'Admin' };
  await store.commit([set('users', 'demo-admin', { nama: 'Admin', email: 'admin@contoh.id', role: 'admin', partnerId: '', technicianId: '', aktif: true })]);
  await siapkanDataAwal();
  for (const [id, nama] of [['A', 'Mitra A'], ['B', 'Mitra B']]) await simpanMitra(id, { nama, pemilik: 'Pemilik ' + id, wa: '081200000000', alamat: 'Jl. Contoh', email: '' });
  for (const [role, tautan] of [['teknisi', 'mufid'], ['teknisi', 'afifudin'], ['teknisi', 'wawan'], ['mitra', 'A'], ['mitra', 'B']])
    await buatAkun({ email: tautan.toLowerCase() + '@contoh.id', sandi: '', role, tautan });
  const harga = await store.list('service_prices');
  const item = (n, qty, teknisi) => { const { id, urutan, ...h } = harga.find(x => x.urutan === n); return { ...h, priceId: id, qty, teknisi }; };
  const hari = hariIni();
  await simpanTransaksi('Service', { tgl: hari, partnerId: 'A', pelanggan: 'Budi Santoso', hp: '081300000001', alamat: 'Dusun Contoh 1', analisis: 'Kabel putus', solusi: 'Sambung ulang', catatan: '',
    items: [item(1, 2, ['mufid', 'afifudin']), item(2, 1, ['mufid']), item(3, 10, ['mufid']), item(4, 1, ['wawan'])] });
  await simpanTransaksi('PSB', { tgl: hari, partnerId: 'B', pelanggan: 'Joko Prasetyo', hp: '081300000002', alamat: 'Dusun Contoh 2', idPel: '', status: 'Selesai', konfirmasi: true, harga: 75000, tarif: 75000, teknisi: ['mufid', 'afifudin', 'wawan'], catatan: '' });
  const [t] = await store.list('service_transactions');
  await catatBayar([{ ...t, jenis: 'Service' }], { tgl: hari, nominal: 100000, catatan: 'Cicilan' });
  sesi.user = null;
}
