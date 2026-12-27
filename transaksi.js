// Input service, input PSB, laporan teknisi, riwayat, pembayaran (admin).
import { $, $$, esc, tgl, badge, tabel, kartu, aksi, pasangAksi, konfirmasi, formDialog, jalankan, toast, opsi, unduhCSV } from './ui.js';
import { rp, jumlahkan, bagiRata, hitungItem, upahSatuan, statusBayar, hariIni } from './hitung.js';
import * as D from './data.js';
import { muatSemua } from './admin.js';
import { bukaNota } from './nota.js';
import { buka, muatUlang } from './app.js';

const cek = (nama, tim, pilih) => tim.filter(t => t.aktif || pilih.includes(t.id)).map(t => `<label><input type="checkbox" name="${nama}" value="${esc(t.id)}" ${pilih.includes(t.id) ? 'checked' : ''}>${esc(t.nama)}</label>`).join('');
const dipilih = nama => $$(`[name="${nama}"]:checked`).map(c => c.value);
const nilai = id => $('#' + id).value;
const masukan = (id, label, v = '', t = 'text', lain = '') => `<label>${label}<input id="${id}" type="${t}" value="${esc(v)}" ${lain}></label>`;
const area = (id, label, v = '') => `<label class="penuh">${label}<textarea id="${id}" rows="2">${esc(v)}</textarea></label>`;
const kepalaForm = (d, a) => `${masukan('no', 'Nomor transaksi', a.no || 'Otomatis', 'text', 'readonly')}${masukan('tgl', 'Tanggal', a.tgl || hariIni(), 'date', 'required')}
  <label>Mitra<select id="mitra" required>${opsi([['', 'Pilih mitra'], ...d.mitra.filter(m => m.aktif || m.id === a.partnerId).map(m => [m.id, m.nama])], a.partnerId || '')}</select></label>
  ${masukan('pel', 'Nama pelanggan', a.pelanggan, 'text', 'required')}${masukan('hp', 'Nomor HP / WhatsApp', a.hp, 'tel')}${masukan('alamat', 'Alamat', a.alamat)}`;
const dasarForm = () => ({ tgl: nilai('tgl'), partnerId: nilai('mitra'), pelanggan: nilai('pel'), hp: nilai('hp'), alamat: nilai('alamat') });

/** opsiEdit: { trx } untuk edit, { laporan } untuk memeriksa laporan teknisi. */
export async function halInputService({ trx, laporan } = {}) {
  const [d, harga] = await Promise.all([muatSemua(), D.ambil('service_prices')]);
  harga.sort((a, b) => a.urutan - b.urutan);
  if (!harga.length) return void ($('#isi').innerHTML = kartu('', 'Isi daftar harga lebih dulu (Dashboard → Siapkan data awal).'));
  const a = trx || laporan || {};
  const dariHarga = (h, qty, teknisi) => ({ priceId: h.id, nama: h.nama, satuan: h.satuan, harga: h.harga, sewa: h.sewa, barang: h.barang, material: h.material || 0, qty, teknisi });
  // Baris baru dibiarkan kosong: tidak semua service memakai kabel.
  const kosong = teknisi => ({ priceId: '', nama: '', satuan: '', harga: 0, sewa: 0, barang: 0, material: 0, qty: 1, teknisi });
  let items = trx ? structuredClone(trx.internal.items)
    : laporan ? laporan.items.map(i => dariHarga(harga.find(h => h.id === i.priceId) || harga.find(h => h.nama === i.nama) || harga[0], Number(i.qty) || 1, [...laporan.teknisi]))
      : [kosong([])];
  $('#isi').innerHTML = `<form id="f">${kartu(trx ? 'Edit service' : laporan ? 'Periksa laporan teknisi' : 'Data service', `<div class="form">${kepalaForm(d, a)}
      ${area('analisis', 'Analisis kerusakan', a.analisis)}${area('solusi', 'Solusi service final', a.solusi)}${area('catatan', 'Catatan teknisi', trx ? trx.internal.catatan : a.catatan)}</div>`)}
    <br>${kartu('Rincian pekerjaan', `<div class="tek" style="margin-bottom:12px"><label><input type="checkbox" id="sama">Teknisi sama untuk semua item:</label>${cek('global', d.tim, items[0].teknisi)}</div><div id="items"></div><button type="button" class="btn" id="tambah">+ Tambah pekerjaan</button>`)}
    <br>${kartu('Ringkasan', `<div id="total"></div>${trx ? '' : `<label style="max-width:260px">Dibayar sekarang<input type="number" id="bayar" min="0" step="1" value="0"></label>`}<p id="sisa" class="total"></p><button class="btn primary">${trx ? 'Simpan perubahan' : laporan ? 'Setujui dan simpan' : 'Simpan transaksi'}</button>`)}</form>`;
  const final = () => items.map(x => ({ ...x, teknisi: $('#sama').checked ? dipilih('global') : x.teknisi }));
  const hitung = () => {
    const h = final().map(x => { const v = hitungItem(x); return { ...v, bagi: bagiRata(Math.max(0, v.upah), x.teknisi) }; });
    h.forEach((v, k) => $(`#rinci${k}`).innerHTML = `<span>Subtotal <b>${rp(v.tagihan)}</b> · Perusahaan ${rp(v.sewa + v.barang)} · Teknisi ${rp(v.upah)}</span><span>${Object.entries(v.bagi).map(([id, n]) => `${esc(d.namaTek(id))} ${rp(n)}`).join(', ') || 'Belum pilih teknisi'}</span>`);
    const jml = k => jumlahkan(h, v => v[k]);
    const total = jml('tagihan'), bayar = trx ? trx.dibayar : +nilai('bayar') || 0;
    $('#total').innerHTML = `<p class="total"><span>Total tagihan</span><span>${rp(total)}</span></p><p class="muted">Perusahaan ${rp(jml('sewa') + jml('barang'))} (sewa ${rp(jml('sewa'))}, barang ${rp(jml('barang'))}) · Teknisi ${rp(jml('upah'))}</p>`;
    $('#sisa').innerHTML = `<span>Sisa tagihan</span><span>${rp(total - bayar)} ${badge(statusBayar(total, bayar))}</span>`;
  };
  const gambar = () => {
    $('#items').innerHTML = items.map((x, k) => `<div class="item">
      <label>Pekerjaan / barang<select data-i="${k}">${harga.some(h => h.id === x.priceId) ? '' : `<option value="" selected>${x.nama ? esc(x.nama) + ' (harga lama)' : 'Pilih pekerjaan / barang'}</option>`}${opsi(harga.map(h => [h.id, h.nama]), x.priceId)}</select></label>
      <label>Jumlah / meter<input type="number" min="1" step="1" required data-q="${k}" value="${x.qty}"></label>
      <button type="button" class="btn danger" data-h="${k}">Hapus item</button>
      <div class="angka">${[['harga', 'Harga satuan'], ['sewa', 'Sewa'], ['barang', 'Barang']].map(([f, l]) => `<label>${l}<input type="number" min="0" step="1" data-f="${f}" data-k="${k}" value="${x[f]}"></label>`).join('')}</div>
      <div class="tek" ${$('#sama').checked ? 'hidden' : ''}>${cek('t' + k, d.tim, x.teknisi)}</div><div class="rinci" id="rinci${k}"></div></div>`).join('');
    $$('[data-i]').forEach(e => e.onchange = () => { const h = harga.find(y => y.id === e.value); if (h) { const k = +e.dataset.i; items[k] = dariHarga(h, items[k].qty, items[k].teknisi); gambar(); } });
    $$('[data-q]').forEach(e => e.oninput = () => { items[e.dataset.q].qty = +e.value; hitung(); });
    $$('[data-f]').forEach(e => e.oninput = () => { items[e.dataset.k][e.dataset.f] = +e.value; hitung(); });
    $$('[data-h]').forEach(e => e.onclick = () => items.length === 1 ? toast('Minimal satu pekerjaan.', true) : konfirmasi('Hapus item ini?', () => { items.splice(+e.dataset.h, 1); gambar(); }));
    items.forEach((x, k) => $$(`[name="t${k}"]`).forEach(c => c.onchange = () => { x.teknisi = dipilih('t' + k); hitung(); }));
    hitung();
  };
  $('#tambah').onclick = () => { items.push(kosong([...items.at(-1).teknisi])); gambar(); };
  $('#sama').onchange = gambar;
  $$('[name=global]').forEach(c => c.onchange = hitung);
  if ($('#bayar')) $('#bayar').oninput = hitung;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const f = { ...dasarForm(), analisis: nilai('analisis'), solusi: nilai('solusi'), catatan: nilai('catatan'), items: final() };
    if (f.items.some(x => !x.nama)) return toast('Pilih pekerjaan / barang pada setiap item.', true);
    const bayar = trx ? 0 : +nilai('bayar') || 0;
    if (bayar > jumlahkan(f.items, x => x.harga * x.qty)) return toast('Pembayaran melebihi total. Catat lebih bayar di menu Pembayaran.', true);
    let no;
    if (!await jalankan(async () => { no = await D.simpanTransaksi('Service', f, trx, laporan); }, 'Transaksi tersimpan.')) return;
    if (bayar > 0) await jalankan(async () => {
      const t = (await D.ambil('service_transactions')).find(x => x.no === no);
      await D.catatBayar([{ ...t, jenis: 'Service' }], { tgl: f.tgl, nominal: bayar, catatan: 'Bayar saat input' });
    });
    buka('rservice');
  };
  gambar();
}

export async function halInputPSB({ trx, laporan } = {}) {
  const [d, setting] = await Promise.all([muatSemua(), D.ambil('settings')]);
  const tarif = trx?.internal.tarif ?? setting.find(s => s.id === 'psb')?.tarif ?? 75000; // tarif lama tetap dipakai saat edit
  const a = trx || laporan || {};
  const status = trx?.status || (laporan ? 'Selesai' : 'Menunggu');
  $('#isi').innerHTML = `<form id="f">${kartu(trx ? 'Edit PSB' : laporan ? 'Periksa laporan PSB' : 'Pemasangan sambungan baru', `<div class="form">${kepalaForm(d, a)}
    ${masukan('idpel', 'ID pelanggan (jika ada)', trx?.idPel)}
    <label>Status<select id="status">${opsi(['Menunggu', 'Dalam pengerjaan', 'Selesai', 'Dibatalkan'].map(s => [s, s]), status)}</select></label>
    ${masukan('harga', 'Harga tagihan ke mitra', trx?.harga ?? tarif, 'number', 'min="0" step="1" required')}
    <div class="penuh tek">${cek('psb', d.tim, trx?.internal.teknisi || laporan?.teknisi || [])}</div>
    ${area('catatan', 'Catatan pekerjaan', trx ? trx.internal.catatan : a.catatan)}
    <label class="penuh baris"><input type="checkbox" id="konf" ${trx?.konfirmasi || laporan ? 'checked' : ''}>Dikonfirmasi admin</label></div>
    <p id="bagi" class="total"></p><button class="btn primary">${trx ? 'Simpan perubahan' : laporan ? 'Setujui dan simpan' : 'Simpan PSB'}</button>`)}</form>`;
  const hitung = () => {
    const ids = dipilih('psb'), sah = nilai('status') === 'Selesai' && $('#konf').checked;
    $('#bagi').innerHTML = `<span>${ids.length} teknisi · ${sah ? 'dihitung' : 'perkiraan, belum dihitung'}</span><span>${Object.entries(bagiRata(tarif, ids)).map(([i, n]) => `${esc(d.namaTek(i))} ${rp(n)}`).join(' · ') || '-'}</span>`;
  };
  $('#f').onchange = hitung;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const f = { ...dasarForm(), idPel: nilai('idpel'), status: nilai('status'), konfirmasi: $('#konf').checked, harga: +nilai('harga'), tarif, teknisi: dipilih('psb'), catatan: nilai('catatan') };
    if (await jalankan(() => D.simpanTransaksi('PSB', f, trx, laporan), 'PSB tersimpan.')) buka('rpsb');
  };
  hitung();
}

export async function halLaporanTeknisi() {
  const [d, lap] = await Promise.all([muatSemua(), D.ambil('job_reports')]);
  lap.sort((a, b) => b.dibuat.localeCompare(a.dibuat));
  $('#isi').innerHTML = kartu('Laporan dari teknisi', tabel([['Tanggal'], ['Pengirim'], ['Jenis'], ['Mitra'], ['Pelanggan'], ['Rincian', 'wrap'], ['Catatan', 'wrap'], ['Status'], ['Aksi']],
    lap.map(l => [tgl(l.tgl), esc(d.namaTek(l.technicianId)), esc(l.jenis), esc(d.namaMitra(l.partnerId)), esc(l.pelanggan),
      l.jenis === 'PSB' ? 'Pemasangan baru' : (l.items || []).map(i => `${esc(i.nama)} × ${Number(i.qty) || 0}`).join('<br>'), esc(l.catatan), badge(l.status) + (l.trxNo ? '<br>' + esc(l.trxNo) : ''),
      l.status === 'Menunggu' ? aksi('Periksa & setujui', () => buka(l.jenis === 'PSB' ? 'ipsb' : 'iservice', { laporan: l }), 'primary') + ' ' +
        aksi('Tolak', () => formDialog('Tolak laporan', [{ n: 'alasan', l: 'Alasan', r: true }], async v => { const ok = await jalankan(() => D.tolakLaporan(l, v.alasan), 'Laporan ditolak.'); if (ok) await muatUlang(); return ok; }), 'danger') : '-'])));
  pasangAksi($('#isi'));
}

export async function halRiwayat({ jenis }) {
  const d = await muatSemua();
  const semua = d.trx.filter(t => t.jenis === jenis);
  const kerjaDari = t => t.jenis === 'PSB' ? ['Pemasangan baru'] : t.items.map(i => i.nama);
  const tekDari = t => t.jenis === 'PSB' ? t.internal.teknisi || [] : [...new Set((t.internal.items || []).flatMap(i => i.teknisi))];
  let tampil = semua;
  $('#isi').innerHTML = `<div class="toolbar" id="saring"><input id="qp" placeholder="Cari pelanggan"><input id="qm" placeholder="Cari mitra">
    <input type="date" id="d1" aria-label="Dari tanggal"><input type="date" id="d2" aria-label="Sampai tanggal">
    <select id="ft" aria-label="Teknisi">${opsi([['', 'Semua teknisi'], ...d.tim.map(t => [t.id, t.nama])])}</select>
    <select id="fj" aria-label="Jenis pekerjaan">${opsi([['', 'Semua pekerjaan'], ...[...new Set(semua.flatMap(kerjaDari))].map(k => [k, k])])}</select>
    <select id="fs" aria-label="Status">${opsi([['', 'Semua status'], ...['Belum bayar', 'Cicilan', 'Lunas', 'Belum ditagih'].map(s => [s, s])])}</select>
    <button class="btn" id="csv">Ekspor CSV</button></div>${kartu('', '<div id="hasil"></div>')}`;
  const gambar = () => {
    const v = nilai;
    tampil = semua.filter(t => t.pelanggan.toLowerCase().includes(v('qp').toLowerCase()) && d.namaMitra(t.partnerId).toLowerCase().includes(v('qm').toLowerCase())
      && (!v('d1') || t.tgl >= v('d1')) && (!v('d2') || t.tgl <= v('d2')) && (!v('ft') || tekDari(t).includes(v('ft')))
      && (!v('fj') || kerjaDari(t).includes(v('fj'))) && (!v('fs') || statusBayar(t.total, t.dibayar) === v('fs')));
    $('#hasil').innerHTML = tabel([['Nomor'], ['Tanggal'], ['Mitra'], ['Pelanggan'], ['Pekerjaan', 'wrap'], ['Teknisi'], ['Tagihan', 'n'], ['Dibayar', 'n'], ['Sisa', 'n'], ['Status'], ['Aksi']],
      tampil.map(t => [t.no, tgl(t.tgl), esc(d.namaMitra(t.partnerId)), esc(t.pelanggan), kerjaDari(t).map(esc).join(', ') + (jenis === 'PSB' ? '<br>' + badge(t.status) : ''), tekDari(t).map(i => esc(d.namaTek(i))).join(', '),
        rp(t.total), rp(t.dibayar), rp(t.total - t.dibayar), badge(statusBayar(t.total, t.dibayar)),
        [aksi('Detail', () => bukaNota(t, d.namaMitra(t.partnerId))), aksi('Edit', () => buka(jenis === 'PSB' ? 'ipsb' : 'iservice', { trx: t })),
          aksi('Hapus', () => konfirmasi(`Hapus ${t.no}? Pembayaran terkait ditandai batal dan pendapatan teknisinya dihapus.`, async () => { if (await jalankan(() => D.hapusTransaksi(jenis, t), 'Transaksi dihapus.')) await muatUlang(); }), 'danger')].join(' ')]));
    pasangAksi($('#hasil'));
  };
  $$('#saring input,#saring select').forEach(e => e.oninput = gambar);
  $('#csv').onclick = () => unduhCSV(`riwayat-${jenis}.csv`, [['Nomor', 'Tanggal', 'Mitra', 'Pelanggan', 'Pekerjaan', 'Tagihan', 'Dibayar', 'Sisa', 'Status'],
    ...tampil.map(t => [t.no, t.tgl, d.namaMitra(t.partnerId), t.pelanggan, kerjaDari(t).join(', '), t.total, t.dibayar, t.total - t.dibayar, statusBayar(t.total, t.dibayar)])]);
  gambar();
}

export async function halBayar() {
  const d = await muatSemua();
  const belum = d.trx.filter(x => x.total > x.dibayar).reverse(); // tertua dulu
  const mitraBelum = [...new Set(belum.map(x => x.partnerId))];
  const pilihan = [...mitraBelum.map(m => ['m:' + m, `Semua nota ${d.namaMitra(m)} — sisa ${rp(jumlahkan(belum.filter(x => x.partnerId === m), x => x.total - x.dibayar))}`]),
    ...d.trx.filter(x => x.total > 0).map(x => ['t:' + x.id, `${x.no} — ${d.namaMitra(x.partnerId)} — sisa ${rp(x.total - x.dibayar)}`])];
  const sasaran = () => { const [j, id] = [nilai('nota').slice(0, 1), nilai('nota').slice(2)]; return j === 'm' ? belum.filter(x => x.partnerId === id) : d.trx.filter(x => x.id === id); };
  const edit = p => formDialog('Edit pembayaran ' + p.no, [{ n: 'tgl', l: 'Tanggal', t: 'date', v: p.tgl, r: true }, { n: 'nominal', l: 'Nominal', t: 'number', v: p.nominal, r: true }, { n: 'catatan', l: 'Catatan', v: p.catatan }],
    async v => { const ok = await jalankan(() => D.ubahBayar(p, v), 'Pembayaran diperbarui.'); if (ok) await muatUlang(); return ok; });
  $('#isi').innerHTML = kartu('Catat pembayaran', pilihan.length ? `<form id="f" class="form">
      <label>Tagihan<select id="nota">${opsi(pilihan)}</select></label>${masukan('tgl', 'Tanggal', hariIni(), 'date', 'required')}${masukan('nom', 'Nominal', '', 'number', 'min="1" step="1" required')}${masukan('ket', 'Catatan')}
      <label class="baris"><input type="checkbox" id="lebih">Izinkan lebih bayar</label><div class="toolbar"><button type="button" class="btn" id="penuh">Isi penuh</button><button class="btn primary">Simpan pembayaran</button></div></form>` : '<p class="muted">Belum ada tagihan.</p>') +
    kartu('Status tagihan', tabel([['Nomor'], ['Mitra'], ['Tagihan', 'n'], ['Dibayar', 'n'], ['Sisa', 'n'], ['Status']], d.trx.map(x => [x.no, esc(d.namaMitra(x.partnerId)), rp(x.total), rp(x.dibayar), rp(x.total - x.dibayar), badge(statusBayar(x.total, x.dibayar))]))) +
    kartu('Riwayat pembayaran', tabel([['Tanggal'], ['Nomor'], ['Mitra'], ['Nominal', 'n'], ['Catatan'], ['Aksi']], [...d.bayar].sort((a, b) => b.tgl.localeCompare(a.tgl)).map(p => [tgl(p.tgl), esc(p.no), esc(d.namaMitra(p.partnerId)), rp(p.nominal), esc(p.catatan),
      p.batal ? badge('Batal') : aksi('Edit', () => edit(p)) + ' ' + aksi('Batalkan', () => konfirmasi('Batalkan pembayaran ' + rp(p.nominal) + '?', async () => { if (await jalankan(() => D.ubahBayar(p, { batal: true }), 'Pembayaran dibatalkan.')) await muatUlang(); }), 'danger')])));
  pasangAksi($('#isi'));
  if (!$('#f')) return;
  $('#penuh').onclick = () => { $('#nom').value = Math.max(0, jumlahkan(sasaran(), x => x.total - x.dibayar)); };
  $('#f').onsubmit = async e => {
    e.preventDefault();
    if (await jalankan(() => D.catatBayar(sasaran(), { tgl: nilai('tgl'), nominal: +nilai('nom'), catatan: nilai('ket'), lebih: $('#lebih').checked }), 'Pembayaran tersimpan.')) await muatUlang();
  };
}
