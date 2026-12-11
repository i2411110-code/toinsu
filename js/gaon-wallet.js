/* 가온이 지갑 연결 — Firebase 모듈식(v9+, import 방식) 사이트용
 * 전제: ./js/app.js 가 같은 10.8.0 모듈로 initializeApp() 을 이미 한 상태(이 사이트가 그래요). app.js 보다 "뒤"에 불러오세요.
 * v2: 🏆 월간 랭킹(rankSync / rankTop / rankMe, 매달 1일 초기화) — Firestore 경로 gaonPetRankM/{YYYY-MM}/users/{uid}, 규칙은 firestore.rules.rank.snippet
 * v3: 🎯 온라인 알까기(alkagi) — Firestore 경로 gaonPetAlkagiQueue/{uid}, gaonPetAlkagiRooms/{roomId}, 규칙은 firestore.rules.alkagi.snippet */
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { getFirestore, doc, onSnapshot, runTransaction, collection, addDoc, setDoc, deleteDoc, serverTimestamp, query, orderBy, limit, where, getDocs, getCountFromServer, getDocFromServer } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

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
    },
    /* ── 🎯 온라인 알까기 (턴제 대전) ──
       컬렉션: gaonPetAlkagiQueue/{uid}, gaonPetAlkagiRooms/{roomId}
       동기화는 턴 단위: 튕긴 쪽이 최종 돌 위치를 한 번에 쓰고, 상대는 onSnapshot으로 받음.
       승리 판정은 클라이언트 시뮬레이션 결과이며, 규칙은 "친선전 수준"의 가벼운 검증만 함. */
    alkagi: {
      initialStones: () => {
        const ys = [70, 105, 140, 175, 210], out = [];
        for (let i = 0; i < 5; i++) out.push({ id: 'h' + i, owner: 'host', x: 55, y: ys[i], alive: true });
        for (let i = 0; i < 5; i++) out.push({ id: 'g' + i, owner: 'guest', x: 325, y: ys[i], alive: true });
        return out;
      },
      makeCode: () => {
        const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
        for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
        return s;
      },
      // 내 큐 문서 듣기 (랜덤 매칭 대기 중 roomId가 채워지면 콜백)
      listenQueue: (cb) => onSnapshot(doc(db, 'gaonPetAlkagiQueue', user.uid),
        (s) => cb(s.exists() ? { ...s.data(), id: s.id } : null), () => cb(null)),
      listenRoom: (roomId, cb) => onSnapshot(doc(db, 'gaonPetAlkagiRooms', roomId),
        (s) => cb(s.exists() ? { ...s.data(), id: s.id } : null), () => cb(null)),
      cancelQueue: () => deleteDoc(doc(db, 'gaonPetAlkagiQueue', user.uid)),
      // 초대 방 만들기 (호스트가 대기, 코드 공유)
      createInviteRoom: async (name) => {
        const roomRef = doc(collection(db, 'gaonPetAlkagiRooms'));
        const code = (() => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)]; return s; })();
        const stones = (() => { const ys = [70, 105, 140, 175, 210], out = []; for (let i = 0; i < 5; i++) out.push({ id: 'h' + i, owner: 'host', x: 55, y: ys[i], alive: true }); for (let i = 0; i < 5; i++) out.push({ id: 'g' + i, owner: 'guest', x: 325, y: ys[i], alive: true }); return out; })();
        await setDoc(roomRef, {
          hostUid: user.uid, hostName: (name || '').slice(0, 10), guestUid: null, guestName: '',
          inviteCode: code, status: 'waiting', turn: 'host', turnNo: 0,
          stones, lastMove: null, winner: null, result: '',
          createdAt: serverTimestamp(), updatedAt: serverTimestamp()
        });
        return { roomId: roomRef.id, code };
      },
      // 랜덤 매칭: 큐에 등록하고 대기 중인 다른 큐를 찾아 방을 만듦. 바로 매칭되면 roomId, 아니면 {waiting:true}
      findMatch: async (name) => {
        const qref = doc(db, 'gaonPetAlkagiQueue', user.uid);
        await setDoc(qref, { uid: user.uid, name: (name || '').slice(0, 10), roomId: null, createdAt: serverTimestamp() });
        const snap = await getDocs(query(collection(db, 'gaonPetAlkagiQueue'), where('roomId', '==', null), limit(10)));
        const others = snap.docs.map((d) => d.data()).filter((d) => d.uid && d.uid !== user.uid).sort((a, b) => ((a.createdAt && a.createdAt.seconds) || 0) - ((b.createdAt && b.createdAt.seconds) || 0));
        const other = others[0];
        if (!other) return { waiting: true };
        const roomRef = doc(collection(db, 'gaonPetAlkagiRooms'));
        const stones = (() => { const ys = [70, 105, 140, 175, 210], out = []; for (let i = 0; i < 5; i++) out.push({ id: 'h' + i, owner: 'host', x: 55, y: ys[i], alive: true }); for (let i = 0; i < 5; i++) out.push({ id: 'g' + i, owner: 'guest', x: 325, y: ys[i], alive: true }); return out; })();
        const code = (() => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)]; return s; })();
        await runTransaction(db, async (tx) => {
          const mine = await tx.get(qref), theirs = await tx.get(doc(db, 'gaonPetAlkagiQueue', other.uid));
          if (!mine.exists() || mine.data().roomId) throw new Error('이미 매칭됐어요');
          if (!theirs.exists() || theirs.data().roomId) throw new Error('상대가 이미 매칭됐어요');
          tx.set(roomRef, {
            hostUid: user.uid, hostName: (name || '').slice(0, 10),
            guestUid: other.uid, guestName: (theirs.data().name || '').slice(0, 10),
            inviteCode: code, status: 'playing', turn: 'host', turnNo: 0,
            stones, lastMove: null, winner: null, result: '',
            createdAt: serverTimestamp(), updatedAt: serverTimestamp()
          });
          tx.update(qref, { roomId: roomRef.id });
          tx.update(doc(db, 'gaonPetAlkagiQueue', other.uid), { roomId: roomRef.id });
        });
        return { roomId: roomRef.id };
      },
      // 초대 코드로 입장 (waiting 방의 게스트가 됨)
      joinByCode: async (code, name) => {
        const snap = await getDocs(query(collection(db, 'gaonPetAlkagiRooms'), where('inviteCode', '==', String(code || '').toUpperCase().trim()), limit(1)));
        if (snap.empty) throw new Error('초대 코드를 찾을 수 없어요');
        const roomRef = snap.docs[0].ref;
        await runTransaction(db, async (tx) => {
          const s = await tx.get(roomRef);
          if (!s.exists() || s.data().status !== 'waiting' || s.data().guestUid) throw new Error('이미 시작된 방이에요');
          if (s.data().hostUid === user.uid) throw new Error('내 방에는 입장할 수 없어요');
          tx.update(roomRef, { guestUid: user.uid, guestName: (name || '').slice(0, 10), status: 'playing', updatedAt: serverTimestamp() });
        });
        return { roomId: roomRef.id };
      },
      // 한 턴 보내기: 자기 차례 + turnNo가 정확히 +1일 때만. 게임이 끝나면 winner/status도 함께.
      sendMove: ({ roomId, stones, turnNo, lastMove, winner, status, result }) => runTransaction(db, async (tx) => {
        const rref = doc(db, 'gaonPetAlkagiRooms', roomId), s = await tx.get(rref);
        if (!s.exists()) throw new Error('방이 없어요');
        const d = s.data();
        if (d.status !== 'playing') throw new Error('이미 끝난 게임이에요');
        const myRole = d.hostUid === user.uid ? 'host' : d.guestUid === user.uid ? 'guest' : null;
        if (!myRole || d.turn !== myRole) throw new Error('내 차례가 아니에요');
        if (turnNo !== (d.turnNo || 0) + 1) throw new Error('턴이 맞지 않아요');
        const clean = (stones || []).slice(0, 10).map((st) => ({ id: String(st.id), owner: st.owner === 'guest' ? 'guest' : 'host', x: Math.round(+st.x * 10) / 10, y: Math.round(+st.y * 10) / 10, alive: !!st.alive }));
        const upd = { stones: clean, turn: myRole === 'host' ? 'guest' : 'host', turnNo, lastMove: { by: myRole, stoneId: String((lastMove && lastMove.stoneId) || ''), vx: +((lastMove && lastMove.vx) || 0), vy: +((lastMove && lastMove.vy) || 0) }, updatedAt: serverTimestamp() };
        if (winner) { upd.winner = winner; upd.status = 'done'; upd.result = String(result || 'win'); }
        tx.update(rref, upd);
        return true;
      }),
      resign: (roomId) => runTransaction(db, async (tx) => {
        const rref = doc(db, 'gaonPetAlkagiRooms', roomId), s = await tx.get(rref);
        if (!s.exists()) throw new Error('방이 없어요');
        const d = s.data();
        if (d.status !== 'playing') return false;
        const myRole = d.hostUid === user.uid ? 'host' : d.guestUid === user.uid ? 'guest' : null;
        if (!myRole) throw new Error('참가자가 아니에요');
        tx.update(rref, { status: 'done', winner: myRole === 'host' ? 'guest' : 'host', result: 'resign', updatedAt: serverTimestamp() });
        return true;
      }),
      deleteRoom: (roomId) => deleteDoc(doc(db, 'gaonPetAlkagiRooms', roomId))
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