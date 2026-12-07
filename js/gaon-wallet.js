/* 가온이 지갑 연결 — Firebase 모듈식(v9+, import 방식) 사이트용
 * 전제: ./js/app.js 가 같은 10.8.0 모듈로 initializeApp() 을 이미 한 상태(이 사이트가 그래요). app.js 보다 "뒤"에 불러오세요. */
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { getFirestore, doc, onSnapshot, runTransaction, collection, addDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const auth = getAuth(), db = getFirestore();

function makeWallet(user) {
  const ref = doc(db, 'gaonPetWallets', user.uid);
  return {
    uid: () => user.uid,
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
    })
  };
}

let tries = 0;
const wait = setInterval(() => { if (window.GaonPet || ++tries > 150) { clearInterval(wait); } }, 200);
onAuthStateChanged(auth, (user) => {
  const apply = () => window.GaonPet ? (window.GaonPet.setWallet(user ? makeWallet(user) : null), true) : false;
  if (apply()) return;
  let n = 0; const t = setInterval(() => { if (apply() || ++n > 150) clearInterval(t); }, 200);
});