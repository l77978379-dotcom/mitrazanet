// Semua rumus aplikasi.
export const rp = n => (n < 0 ? '-' : '') + 'Rp' + Math.abs(Math.round(n || 0)).toLocaleString('id-ID');
export const jumlahkan = (daftar, ambil) => daftar.reduce((s, x) => s + (ambil(x) || 0), 0);
export const URUTAN = ['mufid', 'afifudin', 'wawan'];

// Bagi rata; sisa pembulatan diberikan Rp1 per orang sehingga totalnya selalu pas.
export function bagiRata(total, ids) {
  const posisi = id => (URUTAN.indexOf(id) + 1) || 99;
  const urut = [...new Set(ids)].sort((a, b) => posisi(a) - posisi(b) || a.localeCompare(b));
  if (!urut.length) return {};
  const dasar = Math.floor(total / urut.length);
  let sisa = total - dasar * urut.length;
  return Object.fromEntries(urut.map(id => [id, dasar + (sisa-- > 0 ? 1 : 0)]));
}

// item: angka per satuan { harga, sewa, barang, material, qty }. Teknisi = harga - sewa - barang.
export const upahSatuan = i => i.harga - i.sewa - i.barang;
export function hitungItem(i) {
  return { tagihan: i.harga * i.qty, sewa: i.sewa * i.qty, barang: i.barang * i.qty, material: (i.material || 0) * i.qty, upah: upahSatuan(i) * i.qty };
}

export function statusBayar(total, dibayar) {
  if (total <= 0) return 'Belum ditagih';
  if (dibayar <= 0) return 'Belum bayar';
  return dibayar >= total ? 'Lunas' : 'Cicilan';
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hariIni = () => iso(new Date());
export function dalamPeriode(t, p) {
  const h = hariIni();
  if (p === 'hari') return t === h;
  if (p === 'bulan') return t.slice(0, 7) === h.slice(0, 7);
  if (p === 'tahun') return t.slice(0, 4) === h.slice(0, 4);
  if (p === 'minggu') { // Senin sampai Minggu
    const s = new Date(); s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
    const a = new Date(s); a.setDate(a.getDate() + 6);
    return t >= iso(s) && t <= iso(a);
  }
  return true;
}
