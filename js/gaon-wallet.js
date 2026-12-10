/* 가온이 지갑 연결 — Firebase 모듈식(v9+, import 방식) 사이트용
 * 전제: ./js/app.js 가 같은 10.8.0 모듈로 initializeApp() 을 이미 한 상태(이 사이트가 그래요). app.js 보다 "뒤"에 불러오세요.
 * v2: 🏆 월간 랭킹(rankSync / rankTop / rankMe, 매달 1일 초기화) — Firestore 경로 gaonPetRankM/{YYYY-MM}/users/{uid}, 규칙은 firestore.rules.rank.snippet */
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { getFirestore, doc, onSnapshot, runTransaction, collection, addDoc, serverTimestamp, query, orderBy, limit, where, getDocs, getCountFromServer, getDocFromServer } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const auth = getAuth(), db = getFirestore();
const rankField = (key) => (key === 'score' ? 'score' : 'best.' + key);

function makeWallet(user) {
  const ref = doc(db, 'gaonPetWallets', user.uid);
  return {
    uid: () => user.uid,
    name: () => (user.displayName || '').trim(),   // 랭킹 기본 표시 이름(닉네임 안 정했을 때)
    subscribe: (cb) => onSnapshot(ref,
      (s) => { const d = s.exists() ? s.data() : {}; cb(d.coins || 0, { donated: d.donated || 0 }); },
      () => cb(0, { donated: 0 })),
    spend: (n) => runTransaction(db, async (tx) => {
      const s = await tx.get(ref);
      const cur = s.exists() ? (s.data().coins || 0) : 0;
      if (cur < n) return false;
      tx.update(ref, { coins: cur - n });
      return true;
    }),
    claim: ({ packId, amount, name }) => addDoc(collection(db, 'gaonPetClaims'), {
      uid: user.uid, packId, amount, name, status: 'pending', createdAt: serverTimestamp()
    }),

    /* ── ☁ 계정 저장 ── */
    saveLoad: async () => {
      const s = await getDocFromServer(doc(db, 'gaonPetSaves', user.uid));
      return s.exists() ? s.data() : null;
    },
    // baseRev 가 서버와 같을 때만 저장. 다르면 null
    saveStore: (data, baseRev) => runTransaction(db, async (tx) => {
      const sref = doc(db, 'gaonPetSaves', user.uid), s = await tx.get(sref);
      const cur = s.exists() ? s.data().rev : 0;
      if (cur !== baseRev) return null;
      tx.set(sref, { data, rev: cur + 1, updatedAt: serverTimestamp() });
      return cur + 1;
    }),

    /* ── 🏆 랭킹 ── */
    // 내 종별 최고 길이를 올림(서버 값보다 큰 것만 반영). 바뀐 게 있으면 true
    rankSync: ({ name, best, lmax, month }) => runTransaction(db, async (tx) => {
      const rref = doc(db, 'gaonPetRankM', month, 'users', user.uid), s = await tx.get(rref);
      const old = s.exists() ? (s.data().best || {}) : {}, merged = { ...old };
      let changed = !s.exists() || s.data().name !== name;
      for (const [k, v] of Object.entries(best)) {
        if (lmax[k] && typeof v === 'number' && v > 0 && !(v <= merged[k])) { merged[k] = v; changed = true; }
      }
      if (!changed) return false;
      const score = Math.round(Object.entries(merged).reduce((a, [k, v]) => a + (lmax[k] ? v / lmax[k] * 100 : 0), 0) * 10) / 10;
      tx.set(rref, { name, best: merged, score, updatedAt: serverTimestamp() });
      return true;
    }),
    // key: 'score'(종합) 또는 물고기 id → 상위 n명 [{uid, name, value, n(등록한 종 수)}]
    rankTop: async (key, n, month) => {
      const snap = await getDocs(query(collection(db, 'gaonPetRankM', month, 'users'), orderBy(rankField(key), 'desc'), limit(n)));
      return snap.docs.map((d) => { const x = d.data(); return { uid: d.id, name: x.name, value: key === 'score' ? x.score : (x.best || {})[key], n: Object.keys(x.best || {}).length }; });
    },
    // 내 값(value)보다 높은 사람 수 + 1 = 내 순위
    rankMe: async (key, value, month) => {
      const c = await getCountFromServer(query(collection(db, 'gaonPetRankM', month, 'users'), where(rankField(key), '>', value)));
      return c.data().count + 1;
    }
  };
}

let tries = 0;
const wait = setInterval(() => { if (window.GaonPet || ++tries > 150) { clearInterval(wait); } }, 200);
onAuthStateChanged(auth, (user) => {
  const apply = () => window.GaonPet ? (window.GaonPet.setWallet(user ? makeWallet(user) : null), true) : false;
  if (apply()) return;
  let n = 0; const t = setInterval(() => { if (apply() || ++n > 150) clearInterval(t); }, 200);
});