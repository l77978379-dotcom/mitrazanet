// Nota service / PSB: cetak A4 atau struk 80 mm, unduh PDF, bagikan WhatsApp.
import { $, esc, tgl, badge, tabel, toast, jalankan } from './ui.js';
import { rp, statusBayar } from './hitung.js';
import { ambil } from './data.js';

export const perusahaan = { nama: 'Mitra PTS', logo: '' };
export const logo = () => perusahaan.logo || 'logo.svg';

export function bukaNota(t, mitraNama) {
  const sisa = t.total - t.dibayar;
  const baris = t.jenis === 'Service'
    ? t.items.map(i => [esc(i.nama), rp(i.harga), `${i.qty} ${esc(i.satuan)}`, rp(i.subtotal)])
    : [['Pemasangan sambungan baru', rp(t.total), '1 pelanggan', rp(t.total)]];
  const teks = `${perusahaan.nama}\nNota ${t.no} (${tgl(t.tgl)})\nPelanggan: ${t.pelanggan}\nTotal: ${rp(t.total)}\nDibayar: ${rp(t.dibayar)}\nSisa: ${rp(sisa)}\nStatus: ${statusBayar(t.total, t.dibayar)}`;
  const d = $('#dialog');
  d.innerHTML = `<div class="nota" id="nota">
    <div class="kepala"><div class="merek"><img class="logo sm" src="${esc(logo())}" alt=""><h1>${esc(perusahaan.nama)}</h1></div>
      <div><b>${esc(t.no)}</b><br>${tgl(t.tgl)}<br>${badge(statusBayar(t.total, t.dibayar))}</div></div>
    <p><b>Mitra:</b> ${esc(mitraNama)}<br><b>Pelanggan:</b> ${esc(t.pelanggan)}<br><b>Alamat:</b> ${esc(t.alamat)}</p>
    ${t.jenis === 'Service' ? `<p><b>Analisis kerusakan:</b> ${esc(t.analisis)}<br><b>Solusi final:</b> ${esc(t.solusi)}</p>` : ''}
    ${tabel([['Pekerjaan'], ['Harga satuan', 'n'], ['Jumlah', 'n'], ['Subtotal', 'n']], baris)}
    <p class="total"><span>Total tagihan</span><span>${rp(t.total)}</span></p>
    <p class="total muted"><span>Total pembayaran</span><span>${rp(t.dibayar)}</span></p>
    <p class="total"><span>${sisa < 0 ? 'Lebih bayar' : 'Sisa tagihan'}</span><span>${rp(Math.abs(sisa))}</span></p></div>
    <div class="toolbar no-print">
      <select id="ukuran" aria-label="Ukuran kertas"><option value="A4">Kertas A4</option><option value="80">Nota 80 mm</option></select>
      <button class="btn primary" id="cetak">Cetak</button><button class="btn" id="pdf">Unduh PDF</button>
      <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(teks)}">Bagikan WhatsApp</a>
      <button class="btn" id="tutup">Tutup</button></div>`;
  const struk = () => $('#ukuran').value === '80';
  $('#ukuran').onchange = () => $('#nota').classList.toggle('struk', struk());
  $('#cetak').onclick = () => {
    $('#cetakStyle').textContent = struk() ? '@page{size:80mm auto;margin:3mm}' : '@page{size:A4;margin:14mm}';
    window.print();
  };
  $('#pdf').onclick = () => jalankan(async () => {
    if (!window.html2pdf) await new Promise((ya, tidak) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      s.onload = ya;
      s.onerror = () => tidak(new Error('Pembuat PDF gagal dimuat. Gunakan tombol Cetak lalu pilih "Simpan sebagai PDF".'));
      document.head.append(s);
    });
    await window.html2pdf().set({ filename: t.no + '.pdf', margin: struk() ? 3 : 12, html2canvas: { scale: 2 },
      jsPDF: { unit: 'mm', format: struk() ? [80, 200] : 'a4' } }).from($('#nota')).save();
    toast('PDF diunduh.');
  });
  $('#tutup').onclick = () => d.close();
  d.showModal();
}

export async function muatPerusahaan(store) {
  const c = await store.get('settings', 'company').catch(() => null);
  if (c) Object.assign(perusahaan, { nama: !c.nama || c.nama === 'Mitra ZANET' ? 'Mitra PTS' : c.nama, logo: c.logo || '' });
}
