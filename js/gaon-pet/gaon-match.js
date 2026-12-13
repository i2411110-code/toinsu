/* gaon-match.js — 가온이 ⚔ 실시간 대전 v1 (오목)
 * 로드: gaon-wallet.js 와 똑같이 app.js 보다 "뒤"에  <script type="module" src="./js/gaon-match.js"></script>
 * gaon-pet.js 는 수정할 필요 없어요. 🏖 휴가 모드 메뉴(🏆 랭킹 아래)에 ⚔ 대전 버튼이 자동으로 붙습니다. 또는 GaonMatch.open()
 * 규칙: firestore.rules.match.snippet 을 firestore.rules 에 추가하고 배포해야 동작해요.
 *
 * 구조
 *  - gaonPetRooms/{방코드 또는 자동ID}  : 대국 1판 = 문서 1개. moves(0~224 착수 순서)만 쌓고, 승패는 양쪽 클라이언트가 moves 로 똑같이 계산
 *  - gaonPetQueue/{uid}                 : 랜덤 매칭 대기열. 대기 중인 사람이 3초마다 서로를 훑어보고, 먼저 잡은 쪽이 트랜잭션으로 방을 만들어요
 *  - 룰: 자유 오목(5목 이상 승, 금수 없음) · 수마다 40초 · 기권/시간초과 승 · 방장(먼저 만든/먼저 잡은 쪽)이 흑
 *  - 막힌 판: 어느 쪽도 5목을 만들 수 있는 라인이 없으면 무승부(judge/deadBoard) · 끝나면 🔄 다시 하기(랜덤은 다시 매칭, 초대 방장은 새 방, 게스트는 로비로)
 *  - 코인·랭킹에는 연결하지 않았어요(친선전). 보상을 걸려면 Cloud Functions 검증이 필요합니다.
 *  - 🪨 알까기·🎱 당구·🎳 볼링: 기본 HUD 메뉴에는 없고, 이 파일의 로비에서만 눌러서 시작해요(GaonPet.play('alkagi'/'pool'/'bowl')).
 *    당구·볼링은 온라인 대전(PvP) 로비예요: 랜덤 매칭/초대 코드/기권 + 🤖 AI와 대결 + 🏋️ 연습하기. AI·연습은 로그인 없이 돼요.
 */
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, runTransaction,
  collection, query, where, orderBy, limit, getDocs, serverTimestamp, Timestamp
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const auth = getAuth(), db = getFirestore();
const N = 15, MOVE_SEC = 40, CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', RK = 'gaonMatchRoom';
let me = null;

/* ───────── 오목 규칙 (순수 함수) ───────── */
function boardOf(moves) { const b = new Int8Array(N * N).fill(-1); moves.forEach((m, i) => { b[m] = i % 2; }); return b; }
// 막힌 판 판정: 길이 5짜리 모든 라인을 검사해, 흑·백 어느 쪽도 5목을 만들 수 있는
// 라인이 하나도 없으면(모든 5칸 라인이 흑·백을 둘 다 포함하고 있으면) 무승부예요.
// 빈칸만 있는 라인이나 한쪽 색만 있는 라인은 그쪽이 아직 만들 수 있어 막힌 판이 아니에요.
function deadBoard(moves) {
  const b = boardOf(moves);
  let blackCan = false, whiteCan = false;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const ex = x + dx * 4, ey = y + dy * 4;
      if (ex < 0 || ex >= N || ey < 0 || ey >= N) continue;
      let hasB = false, hasW = false;
      for (let k = 0; k < 5; k++) { const v = b[(y + dy * k) * N + (x + dx * k)]; if (v === 0) hasB = true; else if (v === 1) hasW = true; }
      if (!hasW) blackCan = true;   // 백 돌이 없는 라인 → 흑이 아직 만들 수 있음
      if (!hasB) whiteCan = true;   // 흑 돌이 없는 라인 → 백이 아직 만들 수 있음
      if (blackCan && whiteCan) return false;
    }
  }
  return !(blackCan || whiteCan);
}
// 마지막 수 기준 승부 판정: { w: 0(흑)|1(백)|2(무승부), cells, why } | null
function judge(moves) {
  if (!moves.length) return null;
  const b = boardOf(moves), last = moves[moves.length - 1], c = b[last], x = last % N, y = (last / N) | 0;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const cells = [last];
    for (const s of [1, -1]) {
      let cx = x + dx * s, cy = y + dy * s;
      while (cx >= 0 && cy >= 0 && cx < N && cy < N && b[cy * N + cx] === c) { cells.push(cy * N + cx); cx += dx * s; cy += dy * s; }
    }
    if (cells.length >= 5) return { w: c, cells, why: 'five' };
  }
  if (deadBoard(moves)) return { w: 2, cells: [], why: 'dead' };
  return moves.length >= N * N ? { w: 2, cells: [], why: 'draw' } : null;
}
// 방 문서 → 결과. 승부는 moves 에서, 기권/시간초과는 result 에서
function outcome(d) {
  const j = judge(d.moves || []);
  if (j) return { over: true, w: j.w, cells: j.cells, why: j.why || (j.w === 2 ? 'draw' : 'five') };
  if (d.status === 'done' && d.result) return { over: true, w: d.result.loser === d.hostUid ? 1 : 0, cells: [], why: d.result.type };
  if (d.status === 'done') return { over: true, w: 2, cells: [], why: 'draw' };
  return { over: false };
}
const turnUid = (d) => ((d.moves || []).length % 2 === 0 ? d.hostUid : d.guestUid);

/* ───────── 작은 도구들 ───────── */
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nameOf = (u) => ((u && u.displayName) || '').replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, 10) || '익명';
const genCode = () => { const a = new Uint32Array(6); crypto.getRandomValues(a); return Array.from(a, (v) => CODE_CHARS[v % CODE_CHARS.length]).join(''); };
const say = (t) => { try { window.GaonPet && window.GaonPet.say && window.GaonPet.say(t, 3200); } catch (e) { /* 펫이 꺼져 있어도 무시 */ } };
const errText = (e) => (e && e.code === 'permission-denied') ? '권한이 없어요. firestore.rules 에 대전 규칙을 추가했는지 확인해 주세요.' : '연결에 문제가 생겼어요. 잠시 뒤 다시 해보세요.' + (e && e.code ? ' (' + e.code + ')' : '');

/* ───────── 상태 ───────── */
const S = { mode: 'lobby', rid: null, room: null, unsubRoom: null, unsubQ: null, qTimers: [], qStart: 0, scanning: false,
  built: false, claim: false, ended: false, cand: -1, hover: -1, busy: false, tick: 0, cv: null, size: 0, dpr: 1, said: false };
let ov = null, body = null;

/* ───────── 화면 껍데기 ───────── */
function css() {
  if (document.getElementById('gm-css')) return;
  const st = document.createElement('style'); st.id = 'gm-css';
  st.textContent =
    '#gm-ov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(15,25,40,.5);font:600 14px/1.45 Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif;animation:gmIn .16s ease-out}' +
    '@keyframes gmIn{from{opacity:0}to{opacity:1}}' +
    '#gm-ov .gm-card{box-sizing:border-box;width:min(440px,calc(100vw - 20px));max-height:calc(100vh - 20px);overflow:auto;padding:14px;border-radius:20px;background:#fff;color:#191f28;box-shadow:0 14px 40px rgba(0,0,0,.35)}' +
    '#gm-ov .gm-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}#gm-ov .gm-top b{font-size:16px;font-weight:800}' +
    '#gm-ov button{font:inherit;cursor:pointer;border:0}#gm-ov .gm-x{width:32px;height:32px;border-radius:50%;background:rgba(128,128,128,.15);color:inherit;font-size:15px}' +
    '#gm-ov .gm-games{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}#gm-ov .gm-games span{padding:6px 11px;border-radius:999px;background:rgba(128,128,128,.14);font-size:12px;opacity:.55}#gm-ov .gm-games span.on{background:#3182f6;color:#fff;opacity:1}#gm-ov .gm-games span[data-a]{cursor:pointer;opacity:1}' +
    '#gm-ov .gm-prev{padding:8px 10px;border-radius:12px;background:rgba(49,130,246,.08);font-size:12px;font-weight:700;text-align:center;line-height:1.6}' +
    '#gm-ov .gm-prev b{font-weight:800}' +
    '#gm-ov .gm-big{display:block;width:100%;padding:14px;margin:0 0 8px;border-radius:14px;background:#3182f6;color:#fff;font-weight:800;font-size:15px}#gm-ov .gm-big.sub{background:rgba(49,130,246,.12);color:#3182f6}#gm-ov .gm-big:disabled{opacity:.5}' +
    '#gm-ov .gm-join{display:flex;gap:6px;margin:0 0 10px}#gm-ov .gm-join input{flex:1;min-width:0;box-sizing:border-box;padding:12px;border:1px solid rgba(128,128,128,.4);border-radius:12px;background:transparent;color:inherit;font:800 16px/1 inherit;letter-spacing:3px;text-transform:uppercase;text-align:center}' +
    '#gm-ov .gm-join button{padding:0 18px;border-radius:12px;background:#191f28;color:#fff;font-weight:800}' +
    '#gm-ov .gm-note{margin:6px 0 0;font-size:12px;opacity:.6}#gm-ov .gm-err{margin:8px 0 0;padding:9px 12px;border-radius:10px;background:rgba(240,68,82,.12);color:#f04452;font-size:13px}' +
    '#gm-ov .gm-center{text-align:center;padding:14px 4px}#gm-ov .gm-code{display:inline-block;margin:10px 0;padding:12px 20px;border-radius:14px;background:rgba(49,130,246,.1);color:#3182f6;font:900 34px/1 inherit;letter-spacing:8px}' +
    '#gm-ov .gm-row{display:flex;gap:8px;justify-content:center;margin-top:10px}#gm-ov .gm-row button{padding:10px 16px;border-radius:12px;background:rgba(128,128,128,.16);color:inherit;font-weight:800}#gm-ov .gm-row button.pri{background:#3182f6;color:#fff}' +
    '#gm-ov .gm-vs{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;margin-top:8px;margin-bottom:8px}' +
    '#gm-ov .gm-p{display:flex;align-items:center;gap:6px;min-width:0;padding:7px 9px;border-radius:12px;border:2px solid transparent;background:rgba(128,128,128,.1)}#gm-ov .gm-p.turn{border-color:#3182f6;background:rgba(49,130,246,.1)}#gm-ov .gm-p b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#gm-ov .gm-p:last-child{flex-direction:row-reverse}' +
    '#gm-ov .gm-st{flex:0 0 16px;width:16px;height:16px;border-radius:50%}#gm-ov .gm-st.b{background:radial-gradient(circle at 35% 30%,#666,#111)}#gm-ov .gm-st.w{background:radial-gradient(circle at 35% 30%,#fff,#d8d8d8);border:1px solid #aaa;box-sizing:border-box}' +
    '#gm-ov .gm-timer{min-width:42px;text-align:center;font-weight:900;font-size:15px}#gm-ov .gm-timer.urgent{color:#f04452}' +
    '#gm-ov .gm-msg{min-height:22px;margin:2px 0 8px;text-align:center;font-weight:800}#gm-ov .gm-msg.win{color:#3182f6}#gm-ov .gm-msg.lose{color:#f04452}' +
    '#gm-ov canvas{display:block;width:100%;aspect-ratio:1;border-radius:12px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
    '@media(prefers-color-scheme:dark){#gm-ov .gm-card{background:#202027;color:#f2f4f6}#gm-ov .gm-join button{background:#f2f4f6;color:#191f28}#gm-ov .gm-big.sub{color:#8ebdff}#gm-ov .gm-code{color:#8ebdff}}';
  document.head.appendChild(st);
}

function openOv() {
  // 로비는 로그인 없이도 열려요 (당구·볼링 AI전/연습은 로그인 없이 할 수 있어요). 오목 온라인 대전만 로그인이 필요해요.
  css();
  if (!ov) {
    ov = document.createElement('div'); ov.id = 'gm-ov';
    ov.innerHTML = '<div class="gm-card"><div class="gm-top"><b>⚔ 가온이 대전</b><button class="gm-x" data-a="close" aria-label="닫기">✕</button></div><div id="gm-body"></div></div>';
    ov.addEventListener('click', onClick);
    ov.addEventListener('pointerdown', (e) => { if (e.target === ov) closeOv(); });
    document.body.appendChild(ov);
    document.addEventListener('keydown', onKey, true);
    body = ov.querySelector('#gm-body');
  }
  if (S.rid && S.room) { S.built = false; onRoom(); } else showLobby();
}
function closeOv(force) {
  if (!ov) return;
  const playing = S.room && S.room.status === 'playing' && !outcome(S.room).over;
  if (playing && !force) {
    if (!confirm('대국 중에 나가면 기권 처리돼요. 나갈까요?')) return;
    resign().catch(() => {});
  }
  leaveAll();
  document.removeEventListener('keydown', onKey, true);
  ov.remove(); ov = null; body = null;
}
function onKey(e) { if (e.key === 'Escape') closeOv(); }
function leaveAll() { cancelWaiting(); stopQueue(); stopRoom(); clearInterval(S.tick); S.rid = null; S.room = null; S.mode = 'lobby'; S.built = false; S.ended = false; S.said = false; try { localStorage.removeItem(RK); } catch (e) { /* 저장소 막힘 */ } }

function onClick(e) {
  const el = e.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a;
  if (a === 'close') closeOv();
  else if (a === 'alkagi' || a === 'pool' || a === 'bowl') { closeOv(); if (ov) return; if (window.GaonPet && window.GaonPet.play) window.GaonPet.play(a); else alert('가온이 파일(gaon-pet.js)을 최신 버전으로 교체해 주세요.'); }
  else if (a === 'rand') startQueue();
  else if (a === 'make') makeRoom();
  else if (a === 'ai' || a === 'practice') startLocal(a);
  else if (a === 'join') joinByInput();
  else if (a === 'resume') enterRoom(el.dataset.rid);
  else if (a === 'cancel') { cancelWaiting(); stopQueue(); showLobby(); }
  else if (a === 'copy') copyCode();
  else if (a === 'resign') { if (confirm('기권할까요?')) resign().catch((er) => toast(errText(er))); }
  else if (a === 'rematch') {
    const d = S.room, wasRandom = !d || !d.code, isHost = !!(d && d.hostUid === me.uid);
    leaveAll();
    if (wasRandom) startQueue();                 // 랜덤 매칭으로 들어왔으면 다시 랜덤 매칭
    else if (isHost) makeRoom();                 // 초대 방 방장이면 새 초대 방을 만들고 새 코드를 보여줘요
    else showLobby('방장이 새 방을 만들면 코드를 입력해 주세요.');   // 게스트는 로비로 돌아가 새 코드를 입력해요
  }
  else if (a === 'lobby') { const was = S.room; leaveAll(); showLobby(); if (was) say('다음에 또 한 판!'); }
}

/* ───────── 오목 누적 승패 · 순위 · 역대 전적 ───────── */
const pairKey = (a, b) => [a, b].sort().join('_');
async function recordOmokResult(d, o) {
  if (!me || !d.hostUid || !d.guestUid) return;
  const mc = d.hostUid === me.uid ? 0 : 1;
  const field = o.w === 2 ? 'draws' : o.w === mc ? 'wins' : 'losses';
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'gaonPetOmokStats', me.uid), s = await tx.get(ref);
      const cur = s.exists() ? s.data() : { name: '', wins: 0, draws: 0, losses: 0, lastRoom: '' };
      if (cur.lastRoom === S.rid) return;
      cur.name = (mc === 0 ? d.hostName : d.guestName) || cur.name || '익명';
      cur[field] = (cur[field] || 0) + 1;
      cur.lastRoom = S.rid;
      cur.updatedAt = serverTimestamp();
      tx.set(ref, cur);
    });
  } catch (e) { /* 통계 실패는 대국에 영향 없음 */ }
  try {
    const key = pairKey(d.hostUid, d.guestUid);
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'gaonPetOmokH2H', key), s = await tx.get(ref);
      const cur = s.exists() ? s.data() : { a: [d.hostUid, d.guestUid].sort()[0], b: [d.hostUid, d.guestUid].sort()[1], aWins: 0, bWins: 0, draws: 0, lastRoom: '' };
      if (cur.lastRoom === S.rid) return;
      if (o.w === 2) cur.draws = (cur.draws || 0) + 1;
      else {
        const winnerUid = o.w === 0 ? d.hostUid : d.guestUid;
        if (winnerUid === cur.a) cur.aWins = (cur.aWins || 0) + 1; else cur.bWins = (cur.bWins || 0) + 1;
      }
      cur.lastRoom = S.rid;
      cur.updatedAt = serverTimestamp();
      tx.set(ref, cur);
    });
  } catch (e) { /* 무시 */ }
}
async function showOmokRank() {
  const box = body && body.querySelector('#gm-rank');
  if (!box) return;
  try {
    const snap = await getDocs(query(collection(db, 'gaonPetOmokStats'), orderBy('wins', 'desc'), limit(10)));
    const rows = [];
    snap.forEach((s) => rows.push({ uid: s.id, ...s.data() }));
    rows.sort((x, y) => (y.wins || 0) - (x.wins || 0) || ((y.wins || 0) / Math.max(1, (y.wins || 0) + (y.draws || 0) + (y.losses || 0))) - ((x.wins || 0) / Math.max(1, (x.wins || 0) + (x.draws || 0) + (x.losses || 0))));
    if (!rows.length) { box.innerHTML = ''; return; }
    const medal = ['🥇', '🥈', '🥉'];
    box.innerHTML = '<div style="margin-top:14px"><b style="font-size:13.5px">🏆 오목 누적 순위</b>' +
      rows.map((r, i) => {
        const w = r.wins || 0, dr = r.draws || 0, l = r.losses || 0, total = w + dr + l;
        const rate = total ? Math.round(w / total * 100) : 0;
        const mine = me && r.uid === me.uid;
        return '<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 11px;margin-top:6px;border-radius:10px;font-size:13px;' +
          (mine ? 'background:#EAF2FE;font-weight:800' : 'border:1px solid rgba(128,128,128,.25)') + '">' +
          '<span>' + (medal[i] || (i + 1) + '.') + ' ' + esc(r.name || '익명') + (mine ? ' (나)' : '') + '</span>' +
          '<span><b>' + w + '승</b> ' + dr + '무 ' + l + '패 · 승률 ' + rate + '%</span></div>';
      }).join('') + '</div>';
  } catch (e) { box.innerHTML = ''; }
}
async function showH2H() {
  const el = body && body.querySelector('#gm-h2h'), d = S.room;
  if (!el || !me || !d || !d.hostUid || !d.guestUid) return;
  try {
    const s = await getDoc(doc(db, 'gaonPetOmokH2H', pairKey(d.hostUid, d.guestUid)));
    if (!s.exists()) { el.textContent = '상대와 첫 대결이에요'; return; }
    const h = s.data(), mineIsA = h.a === me.uid;
    const myW = mineIsA ? (h.aWins || 0) : (h.bWins || 0);
    const opW = mineIsA ? (h.bWins || 0) : (h.aWins || 0);
    el.textContent = '역대 전적 ' + myW + '승 ' + (h.draws || 0) + '무 ' + opW + '패';
  } catch (e) { el.textContent = ''; }
}

/* ───────── 로비 ───────── */
function showLobby(msg) {
  if (!body) return;
  S.mode = 'lobby';
  body.innerHTML =
    '<div class="gm-games"><span class="on">⚫ 오목</span><span data-a="alkagi">🪨 알까기</span><span data-a="pool">🎱 당구</span><span data-a="bowl">🎳 볼링</span></div>' +
    '<canvas></canvas><button class="gm-big" data-a="rand">🎲 랜덤 매칭</button>' +
    '<button class="gm-big sub" data-a="make">✉️ 초대 방 만들기</button>' +
    '<div class="gm-join"><input id="gm-in" maxlength="6" placeholder="초대 코드 6자리" autocomplete="off"><button data-a="join">🔑 코드로 입장</button></div>' +
    '<button class="gm-big sub" data-a="ai">🤖 AI와 대결</button><button class="gm-big sub" data-a="practice">🏋️ 연습하기</button>' +
    '<div id="gm-resume"></div><div id="gm-rank"></div>' +
    (msg ? '<div class="gm-err">' + esc(msg) + '</div>' : '') +
    '<p class="gm-note">자유 오목(5목 이상 승) · 한 수당 ' + MOVE_SEC + '초 · 코인/랭킹과는 무관한 친선전이에요<br>알까기·당구·볼링은 위 게임 이름을 눌러 대전 로비로 가요 (온라인 대전은 로그인 필요, AI·연습은 로그인 없이 돼요)</p>';
  const inp = body.querySelector('#gm-in');
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinByInput(); });
  inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  drawExample();
  showResume();
  showOmokRank();
}
async function showResume() {
  let rid = ''; try { rid = localStorage.getItem(RK) || ''; } catch (e) { return; }
  if (!rid) return;
  try {
    const s = await getDoc(doc(db, 'gaonPetRooms', rid)), d = s.exists() ? s.data() : null, box = body && body.querySelector('#gm-resume');
    if (!box) return;
    if (d && d.status === 'playing' && (d.hostUid === me.uid || d.guestUid === me.uid) && !outcome(d).over)
      box.innerHTML = '<button class="gm-big sub" data-a="resume" data-rid="' + esc(rid) + '">▶ 진행 중인 대국 이어하기</button>';
    else localStorage.removeItem(RK);
  } catch (e) { /* 이어하기는 부가 기능이라 조용히 넘어감 */ }
}
function toast(t) { const m = body && body.querySelector('.gm-msg'); if (m) { m.className = 'gm-msg lose'; m.textContent = t; } else if (body) showLobby(t); }

/* ───────── 방 만들기 / 입장 ───────── */
async function makeRoom() {
  if (!me) { say('로그인하면 대전할 수 있어요!'); return showLobby('로그인 후 이용할 수 있어요.'); }
  stopQueue();
  try {
    let code = '';
    for (let i = 0; i < 6 && !code; i++) {
      const c = genCode(), ref = doc(db, 'gaonPetRooms', c);
      const ok = await runTransaction(db, async (tx) => {
        if ((await tx.get(ref)).exists()) return false;
        tx.set(ref, { game: 'omok', code: c, hostUid: me.uid, hostName: nameOf(me), guestUid: null, guestName: '', status: 'waiting', moves: [], result: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        return true;
      });
      if (ok) code = c;
    }
    if (!code) return showLobby('방 코드를 만들지 못했어요. 다시 눌러 주세요.');
    enterRoom(code);
  } catch (e) { showLobby(errText(e)); }
}
async function joinByInput() {
  if (!me) { say('로그인하면 대전할 수 있어요!'); return showLobby('로그인 후 이용할 수 있어요.'); }
  const code = ((body && body.querySelector('#gm-in') || {}).value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return showLobby('초대 코드는 6자리예요.');
  stopQueue();
  const ref = doc(db, 'gaonPetRooms', code);
  try {
    await runTransaction(db, async (tx) => {
      const s = await tx.get(ref); if (!s.exists()) throw new Error('nf');
      const d = s.data();
      if (d.hostUid === me.uid || d.guestUid === me.uid) return;            // 내 방이면 그냥 재입장
      if (d.status !== 'waiting' || d.guestUid) throw new Error('full');
      tx.update(ref, { guestUid: me.uid, guestName: nameOf(me), status: 'playing', updatedAt: serverTimestamp() });
    });
    enterRoom(code);
  } catch (e) {
    showLobby(e.message === 'nf' ? '그런 방이 없어요. 코드를 다시 확인해 주세요.' : e.message === 'full' ? '이미 시작했거나 가득 찬 방이에요.' : errText(e));
  }
}
function copyCode() {
  const c = S.rid; if (!c) return;
  const done = () => { const b = body && body.querySelector('[data-a="copy"]'); if (b) { b.textContent = '✅ 복사됨'; setTimeout(() => { if (b.isConnected) b.textContent = '📋 코드 복사'; }, 1500); } };
  (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(done, () => { prompt('코드를 복사해 주세요', c); });
}
function cancelWaiting() {
  const d = S.room;
  if (S.rid && d && d.status === 'waiting' && d.hostUid === me.uid) deleteDoc(doc(db, 'gaonPetRooms', S.rid)).catch(() => {});
  if (S.mode === 'code') { stopRoom(); S.rid = null; S.room = null; try { localStorage.removeItem(RK); } catch (e) { /* 무시 */ } }
}

/* ───────── 랜덤 매칭 ───────── */
function stopQueue() {
  S.qTimers.forEach(clearInterval); S.qTimers = [];
  if (S.unsubQ) { S.unsubQ(); S.unsubQ = null; }
  if (S.mode === 'queue' && me) deleteDoc(doc(db, 'gaonPetQueue', me.uid)).catch(() => {});
}
async function startQueue() {
  if (!me) { say('로그인하면 대전할 수 있어요!'); return showLobby('로그인 후 이용할 수 있어요.'); }
  if (S.mode === 'queue') return;
  stopQueue(); S.mode = 'queue'; S.qStart = Date.now(); renderQueue();
  const myQ = doc(db, 'gaonPetQueue', me.uid);
  try { await setDoc(myQ, { uid: me.uid, name: nameOf(me), game: 'omok', roomId: null, createdAt: serverTimestamp() }); }
  catch (e) { S.mode = 'lobby'; return showLobby(errText(e)); }
  S.unsubQ = onSnapshot(myQ, (s) => {
    const d = s.data();
    if (d && d.roomId) { const rid = d.roomId; S.mode = 'lobby'; stopQueue(); deleteDoc(myQ).catch(() => {}); enterRoom(rid); }
  });
  S.qTimers.push(
    setInterval(scanQueue, 3000),
    setInterval(() => updateDoc(myQ, { createdAt: serverTimestamp() }).catch(() => {}), 15000),   // 하트비트: 오래된 대기자는 걸러져요
    setInterval(renderQueueTime, 1000)
  );
  scanQueue();
}
function renderQueue() {
  if (!body) return;
  body.innerHTML = '<div class="gm-center"><div style="font-size:34px">🎲</div><p style="margin:8px 0 2px;font-weight:800;font-size:16px">상대를 찾는 중…</p><p class="gm-note" id="gm-qt">0초</p>' +
    '<p class="gm-note">오래 걸리면 <b>방 만들기</b>로 코드를 팀원에게 보내 보세요</p><div class="gm-row"><button data-a="cancel">취소</button></div></div>';
}
function renderQueueTime() { const el = body && body.querySelector('#gm-qt'); if (el) el.textContent = Math.floor((Date.now() - S.qStart) / 1000) + '초 경과'; }
async function scanQueue() {
  if (S.mode !== 'queue' || S.scanning) return;
  S.scanning = true;
  try {
    const cutoff = Timestamp.fromMillis(Date.now() - 35000);
    // createdAt 하나로만 범위+정렬 → 복합 인덱스 불필요, game/roomId 는 클라이언트에서 거름
    const snap = await getDocs(query(collection(db, 'gaonPetQueue'), where('createdAt', '>', cutoff), orderBy('createdAt', 'asc'), limit(12)));
    for (const ds of snap.docs) {
      const d = ds.data();
      if (ds.id === me.uid || d.roomId || d.game !== 'omok') continue;
      if (await pairWith(ds.ref, d)) return;       // 성공하면 내 대기열 문서의 roomId 변화로 입장 처리
    }
  } catch (e) { /* 다음 3초 주기에 재시도 */ }
  finally { S.scanning = false; }
}
async function pairWith(candRef, cd) {
  const myQ = doc(db, 'gaonPetQueue', me.uid), room = doc(collection(db, 'gaonPetRooms'));
  try {
    return await runTransaction(db, async (tx) => {
      const a = await tx.get(candRef), b = await tx.get(myQ);
      if (!a.exists() || !b.exists() || a.data().roomId || b.data().roomId) return false;   // 그 사이 다른 사람과 짝지어짐
      tx.set(room, { game: 'omok', code: '', hostUid: me.uid, hostName: nameOf(me), guestUid: candRef.id, guestName: String(cd.name || '익명').slice(0, 10), status: 'playing', moves: [], result: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      tx.update(candRef, { roomId: room.id });
      tx.update(myQ, { roomId: room.id });
      return true;
    });
  } catch (e) { return false; }
}

/* ───────── 방 구독 ───────── */
function stopRoom() { if (S.unsubRoom) { S.unsubRoom(); S.unsubRoom = null; } }
function enterRoom(rid) {
  if (S.rid === rid && S.unsubRoom) return;
  stopQueue(); stopRoom(); clearInterval(S.tick);
  S.rid = rid; S.room = null; S.built = false; S.claim = false; S.ended = false; S.said = false; S.cand = -1; S.hover = -1;
  try { localStorage.setItem(RK, rid); } catch (e) { /* 무시 */ }
  S.unsubRoom = onSnapshot(doc(db, 'gaonPetRooms', rid), (snap) => {
    if (!snap.exists()) {
      const was = S.room; leaveAll();
      return showLobby(was && was.status === 'waiting' ? '' : '방이 사라졌어요.');
    }
    S.room = snap.data({ serverTimestamps: 'estimate' });
    onRoom();
  }, (e) => { leaveAll(); showLobby(errText(e)); });
}
function onRoom() {
  const d = S.room; if (!d || !body) return;
  if (d.hostUid !== me.uid && d.guestUid !== me.uid) { leaveAll(); return showLobby('참가자가 아닌 방이에요.'); }
  if (d.status === 'waiting') { if (S.mode !== 'code') { S.mode = 'code'; renderCode(); } return; }
  if (S.mode !== 'game' || !S.built) buildGame();
  updateGame();
}
function renderCode() {
  body.innerHTML = '<div class="gm-center"><p style="margin:0;font-weight:800">친구에게 이 코드를 알려주세요</p><div class="gm-code">' + esc(S.rid) + '</div>' +
    '<p class="gm-note">상대가 코드를 입력하면 바로 시작돼요 · 당신이 ⚫ 선공이에요</p><div class="gm-row"><button class="pri" data-a="copy">📋 코드 복사</button><button data-a="cancel">방 닫기</button></div></div>';
}

/* ───────── 대국 화면 ───────── */
function buildGame() {
  S.mode = 'game'; S.built = true;
  body.innerHTML = '<div class="gm-games"><span class="on">⚫ 오목</span><span data-a="alkagi">🪨 알까기</span><span data-a="pool">🎱 당구</span><span data-a="bowl">🎳 볼링</span></div>' +
    '<div class="gm-vs"><div class="gm-p" data-c="0"><i class="gm-st b"></i><b></b></div><div class="gm-timer"></div><div class="gm-p" data-c="1"><i class="gm-st w"></i><b></b></div></div>' +
    '<div id="gm-h2h" style="text-align:center;font-size:12.5px;color:#64748B;margin:2px 0 6px"></div>' +
    '<div class="gm-msg"></div><canvas></canvas><div class="gm-row"><button data-a="resign" id="gm-rs">🏳 기권</button><button data-a="rematch" id="gm-rm" class="pri" style="display:none">🔄 다시 하기</button><button data-a="lobby" id="gm-lb" style="display:none">로비로</button></div>';
  S.cv = body.querySelector('canvas');
  const rect = S.cv.getBoundingClientRect();
  S.size = Math.max(240, Math.floor(rect.width)); S.dpr = Math.min(3, window.devicePixelRatio || 1);
  S.cv.width = S.size * S.dpr; S.cv.height = S.size * S.dpr;
  S.cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const i = hit(e); if (i !== S.hover) { S.hover = i; draw(); } });
  S.cv.addEventListener('pointerleave', () => { S.hover = -1; draw(); });
  S.cv.addEventListener('pointerup', onTap);
  clearInterval(S.tick); S.tick = setInterval(tick, 500);
  showH2H();
}
function geo() { const m = S.size / 16, cell = (S.size - 2 * m) / (N - 1); return { m, cell }; }
function hit(e) {
  const r = S.cv.getBoundingClientRect(), { m, cell } = geo();
  const px = (e.clientX - r.left) * S.size / r.width, py = (e.clientY - r.top) * S.size / r.height;
  const cx = Math.round((px - m) / cell), cy = Math.round((py - m) / cell);
  if (cx < 0 || cy < 0 || cx >= N || cy >= N) return -1;
  return cy * N + cx;
}
const myColor = () => (S.room.hostUid === me.uid ? 0 : 1);
const canMove = () => S.room && S.room.status === 'playing' && !outcome(S.room).over && turnUid(S.room) === me.uid && !S.busy;
function onTap(e) {
  if (!canMove()) return;
  const i = hit(e); if (i < 0 || (S.room.moves || []).includes(i)) return;
  if (e.pointerType === 'mouse') return send(i);
  if (S.cand === i) { S.cand = -1; return send(i); }       // 터치: 한 번 누르면 후보, 같은 곳을 다시 누르면 확정(오터치 방지)
  S.cand = i; draw();
}
async function send(i) {
  S.busy = true;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'gaonPetRooms', S.rid), s = await tx.get(ref), d = s.data(), mv = d.moves || [];
      if (d.status !== 'playing' || turnUid(d) !== me.uid || mv.includes(i)) throw new Error('turn');
      const next = mv.concat(i), j = judge(next), upd = { moves: next, updatedAt: serverTimestamp() };
      if (j) upd.status = 'done';
      tx.update(ref, upd);
    });
  } catch (e) { toast(e.message === 'turn' ? '내 차례가 아니에요.' : errText(e)); }
  finally { S.busy = false; S.cand = -1; S.hover = -1; }
}
async function resign() {
  if (!S.rid) return;
  const ref = doc(db, 'gaonPetRooms', S.rid);
  await runTransaction(db, async (tx) => {
    const d = (await tx.get(ref)).data();
    if (!d || d.status !== 'playing' || outcome(d).over) return;
    tx.update(ref, { status: 'done', result: { type: 'resign', loser: me.uid }, updatedAt: serverTimestamp() });
  });
}
async function claimTimeout() {
  const ref = doc(db, 'gaonPetRooms', S.rid), seen = (S.room.moves || []).length;
  try {
    await runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data();
      if (!d || d.status !== 'playing' || (d.moves || []).length !== seen || turnUid(d) === me.uid) return;
      const last = d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : Date.now();
      if (Date.now() - last < (MOVE_SEC + 3) * 1000) return;
      tx.update(ref, { status: 'done', result: { type: 'timeout', loser: turnUid(d) }, updatedAt: serverTimestamp() });
    });
  } catch (e) { setTimeout(() => { S.claim = false; }, 10000); }
}
function tick() {
  const d = S.room, t = body && body.querySelector('.gm-timer');
  if (!d || !t) return;
  if (d.status !== 'playing' || outcome(d).over) { t.textContent = ''; return; }
  const last = d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : Date.now();
  const left = MOVE_SEC - (Date.now() - last) / 1000;
  t.textContent = Math.max(0, Math.ceil(left)) + 's'; t.classList.toggle('urgent', left <= 10);
  if (turnUid(d) !== me.uid && left < -3 && !S.claim) { S.claim = true; claimTimeout(); }

}
const WHY = { five: '', draw: '', dead: ' (막힌 판 무승부)', resign: ' (기권)', timeout: ' (시간 초과)' };
function updateGame() {
  const d = S.room, o = outcome(d), mc = myColor();
  const ps = body.querySelectorAll('.gm-p');
  ps[0].querySelector('b').textContent = d.hostName + (d.hostUid === me.uid ? ' (나)' : '');
  ps[1].querySelector('b').textContent = (d.guestName || '') + (d.guestUid === me.uid ? ' (나)' : '');
  const next = (d.moves || []).length % 2;
  ps[0].classList.toggle('turn', !o.over && next === 0); ps[1].classList.toggle('turn', !o.over && next === 1);
  const msg = body.querySelector('.gm-msg');
  if (!o.over) {
    msg.className = 'gm-msg'; msg.textContent = turnUid(d) === me.uid ? '내 차례예요 ' + (mc === 0 ? '⚫' : '⚪') : '상대 차례… 기다리는 중';
    if (!S.said) { S.said = true; say('대국 시작! 파이팅 🐻‍❄️'); }
  } else {
    const win = o.w === mc, draw = o.w === 2;
    msg.className = 'gm-msg ' + (draw ? '' : win ? 'win' : 'lose');
    msg.textContent = (draw ? '🤝 무승부' : win ? '🎉 승리!' : '😢 패배') + (WHY[o.why] || '');
    body.querySelector('#gm-rs').style.display = 'none'; body.querySelector('#gm-rm').style.display = ''; body.querySelector('#gm-lb').style.display = '';
    if (!S.ended) { S.ended = true; recordOmokResult(d, o); clearInterval(S.tick); try { localStorage.removeItem(RK); } catch (e) { /* 무시 */ } say(draw ? '무승부! 막상막하였어요' : win ? '이겼다! 🎉' : '아쉬워요… 다음엔 이길 거예요'); }
  }
  draw();

}
/* ───────── 예시 화면 · AI · 연습 (로그인/Firestore 없이) ───────── */
function setCanvas() {
  S.cv = body.querySelector('canvas'); S.cv.style.cssText = 'display:block;width:100%;max-width:360px;margin:0 auto 10px';
  S.size = Math.max(240, Math.floor(S.cv.getBoundingClientRect().width)); S.dpr = Math.min(3, window.devicePixelRatio || 1);
  S.cv.width = S.cv.height = S.size * S.dpr;
}
function drawExample() {
  setCanvas();
  S.room = { status: 'example', moves: [112, 113, 96, 128, 80, 64, 98, 97] }; draw(); S.room = null;
}
function aiPick(mv) {   // 내 연속 돌을 늘리거나 상대를 막는 자리를 고르는 간단한 AI
  const b = boardOf(mv); let best = 112, top = -1;
  for (let i = 0; i < N * N; i++) {
    if (b[i] >= 0) continue;
    let v = 14 - Math.abs(i % N - 7) - Math.abs(((i / N) | 0) - 7);
    for (const c of [0, 1]) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let n = 0, open = 0;
      for (const d of [1, -1]) {
        let x = i % N + dx * d, y = ((i / N) | 0) + dy * d;
        while (x >= 0 && y >= 0 && x < N && y < N && b[y * N + x] === c) { n++; x += dx * d; y += dy * d; }
        if (x >= 0 && y >= 0 && x < N && y < N && b[y * N + x] < 0) open++;
      }
      v += n >= 4 ? (c ? 100000 : 50000) : Math.pow(12, n) * open * (c ? 1.1 : 1);
    }
    if (v > top) { top = v; best = i; }
  }
  return best;
}
function startLocal(kind) {
  leaveAll(); S.mode = kind;
  const room = S.room = { status: 'local', moves: [] };
  body.innerHTML = '<div class="gm-msg"></div><canvas></canvas><div class="gm-row"><button data-a="' + kind + '" class="pri">🔄 다시 하기</button><button data-a="lobby">로비로</button></div>';
  setCanvas();
  const msg = body.querySelector('.gm-msg');
  const show = () => {
    const r = judge(room.moves); draw();
    msg.textContent = r ? (r.w === 2 ? '🤝 무승부' : kind === 'ai' ? (r.w === 0 ? '🎉 승리!' : '😢 패배') : (r.w === 0 ? '⚫ 흑 승리!' : '⚪ 백 승리!'))
      : kind === 'ai' ? (room.moves.length % 2 ? 'AI 차례…' : '내 차례예요 ⚫') : (room.moves.length % 2 ? '백 차례 ⚪' : '흑 차례 ⚫');
  };
  S.cv.addEventListener('pointerup', (e) => {
    const i = hit(e);
    if (i < 0 || judge(room.moves) || room.moves.includes(i) || (kind === 'ai' && room.moves.length % 2)) return;
    room.moves.push(i); show();
    if (kind === 'ai' && !judge(room.moves)) setTimeout(() => { if (S.room !== room) return; room.moves.push(aiPick(room.moves)); show(); }, 400);
  });
  show();
}

/* ───────── 그리기 ───────── */
function draw() {
  if (!S.cv || !S.room) return;
  const cx = S.cv.getContext('2d'), W = S.size, { m, cell } = geo(), d = S.room, mv = d.moves || [], o = outcome(d);
  cx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); cx.clearRect(0, 0, W, W);
  cx.fillStyle = '#f0d29a'; cx.fillRect(0, 0, W, W);
  cx.strokeStyle = '#6b5430'; cx.lineWidth = 1; cx.beginPath();
  for (let i = 0; i < N; i++) { const p = m + i * cell; cx.moveTo(m, p); cx.lineTo(W - m, p); cx.moveTo(p, m); cx.lineTo(p, W - m); }
  cx.stroke();
  cx.fillStyle = '#6b5430';
  [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]].forEach(([a, b]) => { cx.beginPath(); cx.arc(m + a * cell, m + b * cell, cell * 0.11, 0, 7); cx.fill(); });
  const R = cell * 0.46, pos = (i) => [m + (i % N) * cell, m + ((i / N) | 0) * cell];
  const stone = (i, c, alpha) => {
    const [x, y] = pos(i); cx.globalAlpha = alpha;
    const g = cx.createRadialGradient(x - R * 0.35, y - R * 0.35, R * 0.1, x, y, R);
    if (c === 0) { g.addColorStop(0, '#666'); g.addColorStop(1, '#111'); } else { g.addColorStop(0, '#fff'); g.addColorStop(1, '#d6d6d6'); }
    cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, R, 0, 7); cx.fill();
    if (c === 1) { cx.strokeStyle = '#9a9a9a'; cx.lineWidth = 1; cx.stroke(); }
    cx.globalAlpha = 1;
  };
  mv.forEach((i, k) => stone(i, k % 2, 1));
  if (mv.length) { const [x, y] = pos(mv[mv.length - 1]); cx.fillStyle = '#f04452'; cx.beginPath(); cx.arc(x, y, cell * 0.12, 0, 7); cx.fill(); }
  if (o.over && o.cells.length) { cx.strokeStyle = '#f04452'; cx.lineWidth = 3; o.cells.forEach((i) => { const [x, y] = pos(i); cx.beginPath(); cx.arc(x, y, R + 2, 0, 7); cx.stroke(); }); }
  if (canMove()) {
    const gi = S.cand >= 0 ? S.cand : S.hover;
    if (gi >= 0 && !mv.includes(gi)) {
      stone(gi, myColor(), 0.55);
      if (S.cand >= 0) { const [x, y] = pos(gi); cx.strokeStyle = '#3182f6'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(x, y, R + 3, 0, 7); cx.stroke(); }
    }
  }
}

/* ───────── 메뉴 버튼 붙이기 + 공개 API ───────── */
function inject() {
  const hud = document.getElementById('ga-hud');
  if (!hud || hud.querySelector('.gm-open')) return;
  const b = document.createElement('button'); b.className = 'gm-open'; b.textContent = '⚔ 대전';
  b.addEventListener('click', openOv);
  const anchor = hud.querySelector('[data-p="rank"]');
  anchor ? anchor.insertAdjacentElement('afterend', b) : hud.appendChild(b);
}
onAuthStateChanged(auth, (u) => {
  me = u;
  if (!u && ov) closeOv(true);
});
new MutationObserver(inject).observe(document.body, { childList: true });
inject();
window.GaonMatch = { open: openOv, close: () => closeOv() };