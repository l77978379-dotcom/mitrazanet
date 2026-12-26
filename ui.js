// Komponen tampilan bersama.
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const tgl = s => esc(String(s || '').split('-').reverse().join('/'));

export function toast(pesan, gagal) {
  const t = $('#toast');
  t.textContent = pesan;
  t.className = 'toast tampil' + (gagal ? ' gagal' : '');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('tampil'), gagal ? 6000 : 3200);
}
const PESAN = {
  'permission-denied': 'Akses ditolak oleh aturan keamanan.', 'auth/invalid-credential': 'Email atau password salah.',
  'auth/email-already-in-use': 'Email ini sudah terdaftar di Firebase.', 'auth/weak-password': 'Password minimal 6 karakter.',
  'auth/invalid-email': 'Format email tidak benar.', 'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi nanti.',
  'auth/network-request-failed': 'Tidak ada koneksi internet.', unavailable: 'Tidak ada koneksi internet.'
};
let sibuk = 0;
// Menjalankan proses dengan indikator loading dan pesan berhasil/gagal.
export async function jalankan(proses, sukses) {
  if (sibuk && sukses) return false; // cegah klik ganda saat menyimpan
  sibuk++;
  $('#muat').hidden = false;
  try {
    await proses();
    if (sukses) toast(sukses);
    return true;
  } catch (e) {
    console.error(e);
    toast(PESAN[e.code] || e.message || 'Terjadi kesalahan.', true);
    return false;
  } finally { if (!--sibuk) $('#muat').hidden = true; }
}

export const stat = (label, nilai, warna = '') => `<div class="stat ${warna}"><span>${label}</span><b>${nilai}</b></div>`;
export const badge = s => {
  const k = ['Lunas', 'Selesai', 'Aktif', 'Disetujui'].includes(s) ? 'ok' : ['Belum bayar', 'Dibatalkan', 'Ditolak', 'Nonaktif', 'Batal'].includes(s) ? 'bad' : 'warn';
  return `<span class="badge ${k}">${esc(s)}</span>`;
};
export function tabel(kolom, baris, kaki) {
  const sel = (tag, v, i) => `<${tag} class="${kolom[i][1] || ''}">${v}</${tag}>`;
  return `<div class="scroll"><table><thead><tr>${kolom.map((k, i) => sel('th', k[0], i)).join('')}</tr></thead><tbody>${
    baris.length ? baris.map(b => `<tr>${b.map((v, i) => sel('td', v, i)).join('')}</tr>`).join('') : `<tr><td colspan="${kolom.length}" class="muted">Belum ada data.</td></tr>`
  }</tbody>${kaki ? `<tfoot><tr>${kaki.map((v, i) => sel('td', v, i)).join('')}</tr></tfoot>` : ''}</table></div>`;
}
export const kartu = (judul, isi) => `<section class="card">${judul ? `<h3>${judul}</h3>` : ''}${isi}</section>`;
export const opsi = (daftar, terpilih) => daftar.map(([v, l]) => `<option value="${esc(v)}" ${v === terpilih ? 'selected' : ''}>${esc(l)}</option>`).join('');
export const pilihPeriode = () => `<select id="per" aria-label="Periode">${opsi([['semua', 'Semua waktu'], ['hari', 'Hari ini'], ['minggu', 'Minggu ini'], ['bulan', 'Bulan ini'], ['tahun', 'Tahun ini']])}</select>`;
/** Tombol aksi: aksi('Edit', fn) lalu panggil pasangAksi() setelah HTML dipasang. */
const antrean = new Map();
let nomorAksi = 0;
export function aksi(label, fn, kelas = '') { antrean.set(String(++nomorAksi), fn); return `<button type="button" class="btn sm ${kelas}" data-aksi="${nomorAksi}">${label}</button>`; }
export function pasangAksi(akar = document) {
  akar.querySelectorAll('[data-aksi]').forEach(b => { const fn = antrean.get(b.dataset.aksi); if (fn) b.onclick = fn; });
}

export function konfirmasi(pesan, lanjut, label = 'Ya, lanjutkan') {
  const d = $('#dialog');
  d.innerHTML = `<p>${esc(pesan)}</p><div class="toolbar"><button class="btn danger" id="ya">${label}</button><button class="btn" id="batal">Batal</button></div>`;
  $('#ya').onclick = () => { d.close(); lanjut(); };
  $('#batal').onclick = () => d.close();
  d.showModal();
}
/** kolom: {n, l, t: 'text'|'number'|'date'|'email'|'password'|'select'|'checkbox', v, o, r} */
export function formDialog(judul, kolom, simpan) {
  const d = $('#dialog');
  d.innerHTML = `<h3>${esc(judul)}</h3><form id="fd" class="form">${kolom.map(k => k.t === 'select'
    ? `<label>${k.l}<select name="${k.n}">${opsi(k.o, k.v)}</select></label>`
    : k.t === 'checkbox' ? `<label class="baris"><input type="checkbox" name="${k.n}" ${k.v ? 'checked' : ''}>${k.l}</label>`
      : `<label>${k.l}<input name="${k.n}" type="${k.t || 'text'}" value="${esc(k.v ?? '')}" ${k.r ? 'required' : ''} ${k.t === 'number' ? 'min="0" step="1"' : ''}></label>`).join('')}
    <div class="penuh toolbar"><button class="btn primary">Simpan</button><button type="button" class="btn" id="batal">Batal</button></div></form>`;
  $('#batal').onclick = () => d.close();
  $('#fd').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements;
    const nilai = Object.fromEntries(kolom.map(k => [k.n, k.t === 'checkbox' ? f[k.n].checked : k.t === 'number' ? +f[k.n].value : f[k.n].value.trim()]));
    d.close();
    if (await simpan(nilai)) return;
    // Jendela ini menutupi notifikasi, jadi pesan gagalnya ditampilkan di dalam formulir.
    d.showModal();
    let galat = $('#galat');
    if (!galat) { galat = document.createElement('p'); galat.id = 'galat'; galat.setAttribute('role', 'alert'); galat.style.cssText = 'color:#c62828;font-weight:600'; $('#fd').prepend(galat); galat.className = 'penuh'; }
    galat.textContent = 'Gagal: ' + $('#toast').textContent;
  };
  d.showModal();
}

export function unduh(nama, isi, jenis) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([isi], { type: jenis }));
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function unduhCSV(nama, baris) {
  const csv = baris.map(b => b.map(v => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s) && isNaN(s)) s = "'" + s; // cegah rumus berbahaya di Excel
    return `"${s.replace(/"/g, '""')}"`;
  }).join(';')).join('\r\n');
  unduh(nama, '\ufeff' + csv, 'text/csv');
}

let daftarGrafik = [];
export function hapusGrafik() { daftarGrafik.forEach(g => g.destroy()); daftarGrafik = []; }
export function grafik(id, jenis, label, set) {
  if (!window.Chart) return;
  const warna = ['#0f2547', '#12945a', '#e0a526'];
  daftarGrafik.push(new window.Chart($('#' + id), {
    type: jenis,
    data: { labels: label, datasets: set.map((s, i) => ({ label: s[0], data: s[1], backgroundColor: warna[i], borderColor: warna[i] })) },
    options: { locale: 'id-ID', maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { display: set.length > 1 } } }
  }));
}

const IKON = {
  dash: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z', orang: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  alat: 'M14 7a4 4 0 005 5l-9 9-4-4 9-9z', plus: 'M12 5v14M5 12h14', daftar: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  uang: 'M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6z', grafik: 'M4 20V10M10 20V4M16 20v-7M22 20H2', harga: 'M3 3h8l10 10-8 8L3 11zM7 7h.01',
  kunci: 'M7 14a4 4 0 110-.01M10 11l10-8M17 6l3 3', atur: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'
};
export const ikon = n => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="${IKON[n]}"/></svg>`;
