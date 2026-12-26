// Lapisan database dan login. Dua versi: Firebase (asli) dan memori (mode contoh).
import { firebaseConfig } from './firebase-config.js';

export const DEMO = String(firebaseConfig.apiKey).startsWith('ISI');
const SDK = 'https://www.gstatic.com/firebasejs/12.19.0/';
export let store, auth;

function buatMemori() {
  const data = {};
  const col = n => (data[n] ??= new Map());
  const salin = v => (v === undefined ? null : structuredClone(v));
  let urut = 0, pengguna = null, dengar = () => {};
  store = {
    id: () => 'd' + (++urut).toString().padStart(5, '0'),
    async list(n, where = []) { return [...col(n)].map(([id, v]) => ({ ...salin(v), id })).filter(d => where.every(([k, v]) => d[k] === v)); },
    async get(n, id) { return col(n).has(id) ? { ...salin(col(n).get(id)), id } : null; },
    async commit(ops) {
      for (const o of ops) {
        if (o.op === 'delete') col(o.col).delete(o.id);
        else col(o.col).set(o.id, o.op === 'update' ? { ...col(o.col).get(o.id), ...salin(o.data) } : salin(o.data));
      }
    },
    async nomor(kunci) { const c = col('counters'); const n = (c.get(kunci) || 0) + 1; c.set(kunci, n); return n; }
  };
  auth = {
    onUser(f) { dengar = f; f(pengguna); },
    async login(uid) { pengguna = { uid }; dengar(pengguna); },
    async logout() { pengguna = null; dengar(null); },
    async buatAkun() { return 'demo-' + store.id(); },
    async reset() {}
  };
}

async function buatFirebase() {
  const [A, U, F] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(SDK + f)));
  const app = A.initializeApp(firebaseConfig);
  const a = U.getAuth(app);
  const db = F.initializeFirestore(app, { ignoreUndefinedProperties: true });
  // Tanpa internet, penyimpanan Firestore menunggu tanpa batas; beri pesan yang jelas.
  const online = () => { if (!navigator.onLine) throw new Error('Tidak ada koneksi internet. Data belum disimpan.'); };
  const ref = (n, id) => F.doc(db, n, id);
  store = {
    id: () => F.doc(F.collection(db, '_')).id,
    async list(n, where = []) {
      const q = F.query(F.collection(db, n), ...where.map(([k, v]) => F.where(k, '==', v)));
      return (await F.getDocs(q)).docs.map(d => ({ ...d.data(), id: d.id }));
    },
    async get(n, id) { const s = await F.getDoc(ref(n, id)); return s.exists() ? { ...s.data(), id } : null; },
    // Semua perubahan disimpan sekaligus: berhasil semua atau batal semua.
    async commit(ops) {
      online();
      const b = F.writeBatch(db);
      for (const o of ops) {
        if (o.op === 'delete') b.delete(ref(o.col, o.id));
        else if (o.op === 'update') b.update(ref(o.col, o.id), o.data);
        else b.set(ref(o.col, o.id), o.data);
      }
      await b.commit();
    },
    async nomor(kunci) {
      online();
      return F.runTransaction(db, async t => {
        const r = ref('settings', 'counters');
        const s = await t.get(r);
        const n = ((s.exists() && s.data()[kunci]) || 0) + 1;
        t.set(r, { [kunci]: n }, { merge: true });
        return n;
      });
    }
  };
  auth = {
    onUser: f => U.onAuthStateChanged(a, f),
    login: (email, sandi) => U.signInWithEmailAndPassword(a, email, sandi),
    logout: () => U.signOut(a),
    // Akun dibuat lewat koneksi kedua agar sesi admin tidak terputus.
    async buatAkun(email, sandi) {
      const kedua = A.initializeApp(firebaseConfig, 'buat-akun-' + Date.now());
      try {
        const a2 = U.initializeAuth(kedua, { persistence: U.inMemoryPersistence });
        const h = await U.createUserWithEmailAndPassword(a2, email, sandi);
        await U.signOut(a2);
        return h.user.uid;
      } finally { await A.deleteApp(kedua); }
    },
    reset: email => U.sendPasswordResetEmail(a, email)
  };
}

export async function mulaiDB() { if (DEMO) buatMemori(); else await buatFirebase(); }
