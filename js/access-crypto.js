// 가온 원 승인제 + 고객관리 기기 전용 저장 (v389)
// - 묶음 A: 자료폴더·보장분석리포트·고객관리·심평원분석 / 묶음 B: 가온오피스
// - 고객 정보는 이 기기 브라우저에만 저장, Firebase 신규 저장 없음. 모바일 연동은 암호화 파일로만
(function () {
  'use strict';
  var ADMIN_EMAIL = 'dlsqh814@naver.com';
  var FOLDER_URL = 'https://naver.me/xNpxyjvi';
  var PAGE_GROUP = {
    'page-private': 'A',
    'coverage-report': 'A',
    'page-hira-medical-analysis': 'A',
    'page-가온 오피스': 'B'
  };
  var GROUP_LABEL = {
    A: '자료폴더 · 보장분석리포트 · 고객관리 · 심평원분석',
    B: '가온오피스'
  };

  function email() { return window.__currentUserEmail || ''; }
  function isAdmin() { return email() === ADMIN_EMAIL; }
  // 가온오피스 메뉴 표시: 운영자이거나 소속(affiliation)에 '토스'가 포함된 사용자만
  function canSeeOffice() { return isAdmin() || String(window.currentUserAffiliation || '').indexOf('토스') >= 0; }
  function fs() { return import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ───────────────── 승인제 ─────────────────
  var _cache = null; // {A:[],B:[]}
  async function loadGroups(force) {
    if (_cache && !force) return _cache;
    var m = await fs();
    var snap = await m.getDoc(m.doc(window.__firestoreDb, 'admin_settings', 'access_groups'));
    var d = snap.exists() ? snap.data() : {};
    _cache = { A: d.groupA || [], B: d.groupB || [], names: d.names || {} };
    return _cache;
  }
  async function check(group) {
    if (isAdmin()) return true;
    if (!email()) return false;
    try {
      var g = await loadGroups(false);
      return (g[group] || []).indexOf(email()) >= 0;
    } catch (e) {
      // 규칙 게시 전/네트워크 오류 시에는 화면 차단을 유지(승인 확인 불가 = 차단)
      console.error('승인 확인 실패:', e);
      return false;
    }
  }

  function modal(html) {
    closeModal();
    var o = document.createElement('div');
    o.id = 'gaon-access-modal';
    o.style.cssText = 'position:fixed;inset:0;background:rgba(8,20,38,.62);z-index:10080;display:flex;align-items:center;justify-content:center;padding:16px;';
    o.innerHTML = '<div style="background:#fff;border-radius:18px;max-width:460px;width:100%;max-height:92dvh;overflow:auto;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:system-ui,sans-serif;">' + html + '</div>';
    document.body.appendChild(o);
    return o;
  }
  function closeModal() {
    var o = document.getElementById('gaon-access-modal');
    if (o) o.remove();
  }
  var BTN = 'display:block;width:100%;border:0;border-radius:12px;padding:14px;font-size:15px;font-weight:800;cursor:pointer;margin-top:10px;';
  var BTN_P = BTN + 'background:linear-gradient(180deg,#3b82f6,#2563eb);color:#fff;';
  var BTN_S = BTN + 'background:#EEF2F7;color:#334155;';
  var INPUT = 'width:100%;box-sizing:border-box;border:1px solid #CBD5E1;border-radius:10px;padding:12px;font-size:15px;margin-top:8px;';

  async function requestAccess(group) {
    if (!email()) { alert('로그인 정보가 확인되지 않습니다. 다시 로그인해 주세요.'); return; }
    try {
      var m = await fs();
      var myName = (window.currentUserDisplayName || '').trim();
      var myAff = (window.currentUserAffiliation || '').trim();
      try {
        var me = await m.getDoc(m.doc(window.__firestoreDb, 'users_portal', email()));
        if (me.exists()) {
          var md = me.data();
          if (md.displayName) myName = md.displayName;
          if (md.affiliation) myAff = md.affiliation;
        }
      } catch (e) { /* 본인 문서 조회 실패 시 화면 이름으로 저장 */ }
      await m.setDoc(m.doc(window.__firestoreDb, 'accessRequests', email() + '__' + group), {
        email: email(), group: group, status: 'pending',
        name: myName, affiliation: myAff,
        requestedAt: m.serverTimestamp()
      });
      alert('승인 신청이 접수됐어요. 운영자 승인 후 사용할 수 있습니다.');
      closeModal();
    } catch (e) {
      console.error(e);
      alert('신청에 실패했어요. 잠시 후 다시 시도해 주세요.');
    }
  }

  function showDenied(group) {
    var o = modal(
      '<div style="font-size:19px;font-weight:900;color:#0F172A;">운영자 승인 후 사용할 수 있습니다</div>' +
      '<p style="color:#475569;font-size:14px;line-height:1.6;margin:12px 0 4px;">' + esc(GROUP_LABEL[group]) + ' 기능은 운영자 승인이 필요해요.<br>아래 버튼으로 승인을 신청해 주세요.</p>' +
      '<button id="ga-req" style="' + BTN_P + '">승인 신청하기</button>' +
      '<button id="ga-close" style="' + BTN_S + '">닫기</button>'
    );
    o.querySelector('#ga-req').onclick = function () { requestAccess(group); };
    o.querySelector('#ga-close').onclick = closeModal;
  }

  async function guardPage(pageId) {
    var group = PAGE_GROUP[pageId];
    if (!group) return true;
    if (!email()) { alert('로그인 정보가 확인되지 않습니다. 다시 로그인해 주세요.'); return false; }
    if (await check(group)) return true;
    showDenied(group);
    return false;
  }

  async function openFolder() {
    if (!email()) { alert('로그인 정보가 확인되지 않습니다. 다시 로그인해 주세요.'); return; }
    if (await check('A')) window.open(FOLDER_URL, '_blank', 'noopener');
    else showDenied('A');
  }

  // ── 운영자 승인 패널 ──
  async function openAdminPanel() {
    if (!isAdmin()) return;
    var o = modal('<div style="font-weight:900;font-size:18px;">승인 관리</div><p style="color:#64748B;font-size:13px;">불러오는 중…</p>');
    try {
      var m = await fs();
      var groups = await loadGroups(true);
      var reqSnap = await m.getDocs(m.collection(window.__firestoreDb, 'accessRequests'));
      var reqs = [];
      reqSnap.forEach(function (d) { reqs.push(Object.assign({ id: d.id }, d.data())); });
      // 이름 표시: 승인 시 저장한 이름 맵 -> 신청서 이름 -> 접속 로그 -> users_portal
      // (users_portal은 본인만 읽을 수 있어 운영자 조회는 막힘. 접속 로그는 운영자 읽기 가능)
      var nameMap = {};
      Object.keys(groups.names || {}).forEach(function (em) { if (groups.names[em]) nameMap[em] = groups.names[em]; });
      reqs.forEach(function (r) {
        if (r.email && r.name) nameMap[r.email] = r.name + (r.affiliation ? ' · ' + r.affiliation : '');
      });
      var allEmails = {};
      reqs.forEach(function (r) { if (r.email) allEmails[r.email] = 1; });
      ['A', 'B'].forEach(function (g) { groups[g].forEach(function (em) { allEmails[em] = 1; }); });
      function missing() {
        return Object.keys(allEmails).filter(function (em) { return !nameMap[em]; });
      }
      // 접속 로그 최근 14일에서 이름 보강 (이메일 앞부분과 같은 값은 이름이 아닐 수 있어 후순위)
      var weak = {};
      for (var day = 0; day < 14 && missing().length; day++) {
        var dt = new Date(); dt.setDate(dt.getDate() - day);
        var ds = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
        await Promise.all(missing().map(async function (em) {
          try {
            var ls = await m.getDoc(m.doc(window.__firestoreDb, 'daily_access_logs', ds, 'users', em));
            if (ls.exists()) {
              var ln = (ls.data().name || '').trim();
              if (ln && ln !== em.split('@')[0]) nameMap[em] = ln;
              else if (ln && !weak[em]) weak[em] = ln;
            }
          } catch (e) { /* 로그 조회 실패 시 다음 경로 */ }
        }));
      }
      await Promise.all(missing().map(async function (em) {
        try {
          var us = await m.getDoc(m.doc(window.__firestoreDb, 'users_portal', em));
          if (us.exists()) {
            var ud = us.data();
            var nm = ud.displayName || ud.name || '';
            if (nm) nameMap[em] = nm + (ud.affiliation ? ' · ' + ud.affiliation : '');
          }
        } catch (e) { /* 본인 외 조회 불가 — 접속 로그 이름 사용 */ }
        if (!nameMap[em] && weak[em]) nameMap[em] = weak[em];
      }));
      // 찾은 이름은 이름 맵에 저장해 다음부터 바로 표시 (승인된 사용자 포함)
      var learned = {};
      Object.keys(nameMap).forEach(function (em) {
        if (nameMap[em] && (groups.names || {})[em] !== nameMap[em]) learned[em] = nameMap[em];
      });
      if (Object.keys(learned).length) {
        try {
          await m.setDoc(m.doc(window.__firestoreDb, 'admin_settings', 'access_groups'), { names: learned }, { merge: true });
        } catch (e) { /* 저장 실패해도 표시는 유지 */ }
      }
      function who(em) {
        var nm = nameMap[em];
        return nm && nm !== em
          ? '<b>' + esc(nm) + '</b> <span style="color:#64748B;font-weight:400;">' + esc(em) + '</span>'
          : esc(em);
      }
      var html = '<div style="font-size:19px;font-weight:900;color:#0F172A;">승인 관리</div>';
      html += '<div style="font-weight:800;margin:16px 0 6px;">승인 대기 (' + reqs.length + '건)</div>';
      if (!reqs.length) html += '<div style="color:#94A3B8;font-size:13px;">대기 중인 신청이 없어요.</div>';
      reqs.forEach(function (r) {
        html += '<div style="display:flex;align-items:center;gap:8px;border:1px solid #E2E8F0;border-radius:12px;padding:10px 12px;margin-bottom:8px;">' +
          '<div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;">' + who(r.email) + '</div>' +
          '<div style="font-size:12px;color:#64748B;">묶음 ' + esc(r.group) + ' · ' + esc(GROUP_LABEL[r.group] || '') + '</div></div>' +
          '<button data-approve="' + esc(r.id) + '" style="border:0;border-radius:9px;padding:8px 14px;background:#2563EB;color:#fff;font-weight:800;cursor:pointer;">승인</button>' +
          '<button data-reject="' + esc(r.id) + '" style="border:1px solid #CBD5E1;border-radius:9px;padding:8px 12px;background:#fff;font-weight:700;cursor:pointer;">반려</button></div>';
      });
      ['A', 'B'].forEach(function (g) {
        html += '<div style="font-weight:800;margin:16px 0 6px;">묶음 ' + g + ' 승인됨 (' + groups[g].length + '명)</div>' +
          '<div style="font-size:12px;color:#64748B;margin-bottom:6px;">' + esc(GROUP_LABEL[g]) + '</div>';
        if (!groups[g].length) html += '<div style="color:#94A3B8;font-size:13px;">아직 없어요.</div>';
        groups[g].forEach(function (em) {
          html += '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #F1F5F9;">' +
            '<div style="flex:1;font-size:14px;overflow:hidden;text-overflow:ellipsis;">' + who(em) + '</div>' +
            '<button data-revoke="' + g + '|' + esc(em) + '" style="border:1px solid #FECACA;border-radius:9px;padding:6px 12px;background:#FFF1F2;color:#BE123C;font-weight:700;cursor:pointer;">해제</button></div>';
        });
      });
      html += '<button id="ga-close" style="' + BTN_S + '">닫기</button>';
      o.firstElementChild.innerHTML = html;
      o.querySelector('#ga-close').onclick = closeModal;
      o.querySelectorAll('[data-approve]').forEach(function (b) {
        b.onclick = async function () {
          var r = reqs.find(function (x) { return x.id === b.dataset.approve; });
          if (!r) return;
          var field = r.group === 'A' ? 'groupA' : 'groupB';
          var patch = {}; patch[field] = m.arrayUnion(r.email);
          if (nameMap[r.email]) { patch.names = {}; patch.names[r.email] = nameMap[r.email]; }
          await m.setDoc(m.doc(window.__firestoreDb, 'admin_settings', 'access_groups'), patch, { merge: true });
          await m.deleteDoc(m.doc(window.__firestoreDb, 'accessRequests', r.id));
          _cache = null; openAdminPanel();
        };
      });
      o.querySelectorAll('[data-reject]').forEach(function (b) {
        b.onclick = async function () {
          await m.deleteDoc(m.doc(window.__firestoreDb, 'accessRequests', b.dataset.reject));
          openAdminPanel();
        };
      });
      o.querySelectorAll('[data-revoke]').forEach(function (b) {
        b.onclick = async function () {
          var parts = b.dataset.revoke.split('|');
          var field = parts[0] === 'A' ? 'groupA' : 'groupB';
          var patch = {}; patch[field] = m.arrayRemove(parts.slice(1).join('|'));
          await m.setDoc(m.doc(window.__firestoreDb, 'admin_settings', 'access_groups'), patch, { merge: true });
          _cache = null; openAdminPanel();
        };
      });
    } catch (e) {
      console.error(e);
      o.firstElementChild.innerHTML = '<div style="font-weight:900;">승인 관리</div><p style="color:#BE123C;font-size:14px;">불러오기에 실패했어요. Firestore 규칙 게시가 필요할 수 있어요.</p><button onclick="document.getElementById(\'gaon-access-modal\').remove()" style="' + BTN_S + '">닫기</button>';
    }
  }

  // 승인 관리는 전체메뉴 패널 안에서만 연다 (플로팅 버튼 없음)

  window.GaonAccess = {
    ADMIN_EMAIL: ADMIN_EMAIL, isAdmin: isAdmin, canSeeOffice: canSeeOffice, check: check,
    guardPage: guardPage, openFolder: openFolder, showDenied: showDenied,
    requestAccess: requestAccess, openAdminPanel: openAdminPanel,
    groupForPage: function (p) { return PAGE_GROUP[p] || null; }
  };

  // ───────────────── 고객관리 기기 전용 저장 (v389) ─────────────────
  // 고객 정보·할 일·메모는 이 기기 브라우저(IndexedDB)에만 저장한다. Firebase 신규 저장 없음.
  // 기존 서버 데이터(clientRegistry 평문 / clientRegistryEnc 암호문 / schedules / memo)는
  // 첫 진입 때 이 기기로 이전·검증한 뒤에만 서버에서 삭제한다. 암호문은 기존 비밀번호가
  // 있어야 풀리므로, 그 경우에만 이전용 비밀번호를 한 번 입력받는다(이후 잠금 없음).
  var crm = {
    email: '', loaded: false, loadFailed: false, localReady: false,
    serverEnc: null, serverPlain: null, serverHasLocalFields: false,
    needsMigrationPassword: false, memo: '', memos: [], noticeShown: false, calendarEvents: [], trash: []
  };
  function b64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(s);
  }
  function unb64(str) {
    var s = atob(str), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  async function deriveKey(pass, salt) {
    var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: 210000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encryptObj(pass, obj) {
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var key = await deriveKey(pass, salt);
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key,
      new TextEncoder().encode(JSON.stringify(obj)));
    return { v: 1, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
  }
  async function decryptObj(pass, enc) {
    var key = await deriveKey(pass, unb64(enc.salt));
    var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv) }, key, unb64(enc.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  function idb() {
    return new Promise(function (res, rej) {
      var rq = indexedDB.open('gaon-crm', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
  }
  async function idbSet(k, v) {
    var db = await idb();
    await new Promise(function (res, rej) {
      var tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, k);
      tx.oncomplete = res; tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error); };
    });
  }
  async function idbGet(k) {
    var db = await idb();
    return new Promise(function (res, rej) {
      var rq = db.transaction('kv').objectStore('kv').get(k);
      rq.onsuccess = function () { res(rq.result || null); };
      rq.onerror = function () { rej(rq.error); };
    });
  }
  function localKey() { return 'local:' + crm.email; }
  function countOf(reg) { return reg && typeof reg === 'object' ? Object.keys(reg).length : 0; }

  // v425 메모장: 기존 단일 메모(crm.memo)를 첫 메모로 이어받는다. 데이터 손실 금지:
  // memos 배열이 없고 memo 문자열만 있으면 첫 메모로 만들고, 둘 다 있는데 memo가
  // 어느 메모 본문과도 다르면 앞에 끼워 넣는다. memos가 빈 배열이면 삭제된 상태로 존중한다.
  function normalizeMemos(data) {
    var raw = data && data.memos;
    var legacy = (data && typeof data.memo === 'string') ? data.memo : '';
    var list = null;
    if (Array.isArray(raw)) {
      list = raw.filter(function (m) { return m && typeof m === 'object'; }).map(function (m, i) {
        return { id: m.id || ('m' + i + '-' + (m.at || 0)), title: String(m.title || ''),
          body: String(m.body || ''), pin: !!m.pin, at: +m.at || Date.now() };
      });
      if (legacy && !list.some(function (m) { return m.body === legacy; })) {
        list.unshift({ id: 'legacy-' + Date.now(), title: '기존 메모', body: legacy, pin: true, at: Date.now() });
      }
    } else if (legacy) {
      list = [{ id: 'legacy-' + Date.now(), title: '기존 메모', body: legacy, pin: true, at: Date.now() }];
    } else list = [];
    return list;
  }
  function syncLegacyMemo() { crm.memo = crm.memos.length ? (crm.memos[0].body || '') : ''; }
  // v473 휴지통: 삭제 고객 30일 보관 (기기 전용, 암호화 백업 포함)
  var TRASH_DAYS = 30;
  function normalizeTrash(raw) {
    var cutoff = Date.now() - TRASH_DAYS * 86400000;
    return (Array.isArray(raw) ? raw : []).filter(function (t) {
      return t && t.name && t.data && (+t.deletedAt || 0) > cutoff;
    }).map(function (t) {
      return { id: t.id || ('t' + t.deletedAt + '-' + t.name), name: String(t.name),
        data: t.data, deletedAt: +t.deletedAt || Date.now() };
    });
  }
  function applyLocal(data) {
    window.globalClientRegistry = (data && data.registry) || {};
    window.currentUserSchedules = (data && data.schedules) || [];
    crm.calendarEvents = (data && data.calendarEvents) || [];
    crm.memos = normalizeMemos(data || {});
    crm.trash = normalizeTrash(data && data.trash);
    syncLegacyMemo();
    var memoEl = document.getElementById('memo-txt');
    if (memoEl) { memoEl.value = crm.memo; memoEl.dataset.gaonLocalLoaded = '1'; }
    if (window.renderCombinedCrmList) window.renderCombinedCrmList();
    if (window.renderSchedule) window.renderSchedule();
  }
  // 현재 화면 상태를 이 기기에 저장하고, 다시 읽어 건수가 맞는지 검증한다.
  async function saveLocal() {
    if (!crm.email) throw new Error('로그인 정보가 확인되지 않아요.');
    if (!crm.loaded) throw new Error('고객 정보를 아직 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    var memoEl = document.getElementById('memo-txt');
    if (!crm.memos.length && memoEl && memoEl.dataset.gaonLocalLoaded && memoEl.value) {
      crm.memos = normalizeMemos({ memo: memoEl.value });
    }
    syncLegacyMemo();
    var data = {
      v: 2, registry: window.globalClientRegistry || {},
      schedules: window.currentUserSchedules || [], memo: crm.memo, memos: crm.memos,
      calendarEvents: crm.calendarEvents || [], trash: normalizeTrash(crm.trash),
      pendingServerEnc: !!crm.needsMigrationPassword, updatedAt: Date.now()
    };
    await idbSet(localKey(), data);
    var back = await idbGet(localKey());
    if (!back || countOf(back.registry) !== countOf(data.registry) ||
        (back.calendarEvents || []).length !== data.calendarEvents.length ||
        (back.memos || []).length !== data.memos.length ||
        (back.trash || []).length !== data.trash.length) {
      throw new Error('이 기기에 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
    }
    crm.localReady = true;
    return data;
  }
  async function deleteServerLocalFields() {
    if (!crm.serverHasLocalFields) return true;
    try {
      var m = await fs();
      await m.updateDoc(m.doc(window.__firestoreDb, 'users_portal', crm.email), {
        clientRegistry: m.deleteField(), clientRegistryEnc: m.deleteField(),
        schedules: m.deleteField(), memo: m.deleteField()
      });
      crm.serverHasLocalFields = false;
      crm.serverEnc = null; crm.serverPlain = null;
      return true;
    } catch (e) {
      // 이전은 끝났고 로컬 사본이 있으니 삭제는 다음 진입 때 다시 시도한다.
      console.error('서버 고객 데이터 삭제 실패(다음 진입 때 재시도):', e);
      return false;
    }
  }

  async function setServerData(em, data) {
    crm.email = em || email();
    data = data || {};
    crm.serverEnc = data.clientRegistryEnc || null;
    crm.serverPlain = data.clientRegistry || null;
    crm.serverHasLocalFields = !!(data.clientRegistry || data.clientRegistryEnc ||
      data.schedules || data.memo);
    var local = null;
    try { local = await idbGet(localKey()); } catch (e) { console.error(e); }
    var serverRegCount = countOf(crm.serverPlain);
    if (local && local.v === 2) {
      applyLocal(local);
      crm.loaded = true; crm.loadFailed = false; crm.localReady = true;
      if (crm.serverEnc && countOf(local.registry) === 0) {
        // 이 기기는 비어 있고 서버 암호문이 남아 있으면 지우지 않고 이전을 기다린다.
        crm.needsMigrationPassword = true;
      } else if (crm.serverPlain && serverRegCount > 0 && countOf(local.registry) === 0) {
        window.globalClientRegistry = crm.serverPlain;
        await saveLocal();
        if (window.renderCombinedCrmList) window.renderCombinedCrmList();
        await deleteServerLocalFields();
      } else {
        // 로컬이 기준. 서버에 남은 옛 사본은 삭제만 시도한다.
        crm.needsMigrationPassword = false;
        await deleteServerLocalFields();
      }
      return;
    }
    // 이 기기에 로컬 사본이 없음: 서버에서 이전
    var schedules = data.schedules || [], memo = data.memo || '';
    if (crm.serverPlain || !crm.serverEnc) {
      applyLocal({ registry: crm.serverPlain || {}, schedules: schedules, memo: memo });
      crm.loaded = true; crm.loadFailed = false;
      await saveLocal(); // 검증 성공 후에만 서버 삭제
      await deleteServerLocalFields();
    } else {
      // 서버 암호문만 있음: 기존 비밀번호로 한 번 풀어 이전해야 한다.
      applyLocal({ registry: {}, schedules: schedules, memo: memo });
      crm.loaded = true; crm.loadFailed = false;
      crm.needsMigrationPassword = true;
      await saveLocal(); // 할 일·메모부터 로컬에 보관 (서버는 아직 지우지 않음)
    }
  }
  async function setLoadFailed(em) {
    crm.email = em || email();
    // 서버를 못 읽어도 이 기기 사본이 있으면 그대로 쓴다. 서버 삭제는 하지 않는다.
    var local = null;
    try { local = await idbGet(localKey()); } catch (e) { /* 아래 처리 */ }
    if (local && local.v === 2) {
      applyLocal(local);
      crm.loaded = true; crm.localReady = true; crm.loadFailed = false;
      crm.needsMigrationPassword = !!local.pendingServerEnc;
    } else {
      crm.loaded = false; crm.loadFailed = true;
    }
  }

  function lastBackup() {
    try { return parseInt(localStorage.getItem('gaonCrmLastBackup:' + crm.email) || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function backupDue() {
    var t = lastBackup();
    return !t || (Date.now() - t) >= 7 * 86400000;
  }
  function backupInfoHtml() {
    var t = lastBackup();
    if (!t) return '<span style="color:#BE123C;font-weight:800;">아직 엑셀 백업 기록이 없어요.</span>';
    var days = Math.floor((Date.now() - t) / 86400000);
    var date = new Date(t).toLocaleDateString('ko-KR');
    if (days >= 7) return '<span style="color:#BE123C;font-weight:800;">마지막 백업 ' + date + ' (' + days + '일 전) — 백업이 필요해요.</span>';
    return '마지막 백업 ' + date + (days === 0 ? ' (오늘)' : ' (' + days + '일 전)');
  }
  async function doBackup() {
    await window.exportCrmExcel();
    try { localStorage.setItem('gaonCrmLastBackup:' + crm.email, String(Date.now())); } catch (e) {}
  }

  var NOTICE = '고객 정보는 이 기기에만 저장돼요. 다른 PC·휴대폰으로 로그인해도 따라오지 않으니, ' +
    '기기를 바꾸거나 브라우저를 초기화하면 사라질 수 있어요. 주기적으로 엑셀 백업을 해 주세요. ' +
    '휴대폰으로 옮길 때는 암호화 파일 내보내기/가져오기를 쓰세요.';

  function passInput(id, placeholder) {
    return '<input id="' + id + '" type="password" placeholder="' + placeholder +
      '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore readonly style="' + INPUT + '">';
  }
  function wirePassInputs(o, ids, goId) {
    ids.forEach(function (id) {
      var inp = o.querySelector('#' + id);
      if (!inp) return;
      inp.value = '';
      var unlock = function () { inp.removeAttribute('readonly'); };
      inp.addEventListener('focus', unlock);
      inp.addEventListener('pointerdown', unlock);
      inp.addEventListener('touchstart', unlock, { passive: true });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') o.querySelector('#' + goId).click();
      });
    });
  }

  function migrationStep() {
    var o = modal(
      '<div style="font-size:19px;font-weight:900;color:#0F172A;">고객 정보 이 기기로 이전</div>' +
      '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">기존 고객 정보가 서버에 암호문으로 남아 있어요. ' +
      '기존 고객관리 비밀번호를 한 번만 입력하면 이 기기로 옮기고 서버에서는 삭제해요. 이후에는 비밀번호 없이 바로 열려요.</p>' +
      passInput('gc-pass', '기존 고객관리 비밀번호') +
      '<button id="gc-go" style="' + BTN_P + '">이 기기로 이전하기</button>' +
      '<button id="gc-cancel" style="' + BTN_S + '">나중에 하기</button>'
    );
    wirePassInputs(o, ['gc-pass'], 'gc-go');
    o.querySelector('#gc-cancel').onclick = closeModal;
    o.querySelector('#gc-go').onclick = async function () {
      var pass = o.querySelector('#gc-pass').value;
      if (!pass) { alert('기존 비밀번호를 입력해 주세요.'); return; }
      try {
        var data = await decryptObj(pass, crm.serverEnc);
        var reg = data || {};
        // 이전 중 이 기기에 새로 입력한 고객이 있으면 덮지 않고 합친다.
        var cur = window.globalClientRegistry || {};
        Object.keys(cur).forEach(function (k) { if (!reg[k]) reg[k] = cur[k]; });
        window.globalClientRegistry = reg;
        crm.needsMigrationPassword = false;
        await saveLocal(); // 로컬 저장·검증 성공 후에만 서버 삭제
        await deleteServerLocalFields();
        if (window.renderCombinedCrmList) window.renderCombinedCrmList();
        if (window.renderSchedule) window.renderSchedule();
        closeModal();
        alert('이전 완료: 고객 정보 ' + countOf(reg) + '건이 이 기기에만 저장되고 서버에서는 삭제됐어요.');
      } catch (e) {
        console.error(e);
        crm.needsMigrationPassword = true;
        alert('비밀번호가 맞지 않거나 이전에 실패했어요. 서버 데이터는 그대로 두었으니 다시 시도해 주세요.');
      }
    };
  }

  function noticeHideUntil() {
    try { return parseInt(localStorage.getItem('gaonCrmNoticeHideUntil:' + crm.email) || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function noticeStep() {
    var o = modal(
      '<div style="font-size:19px;font-weight:900;color:#0F172A;">고객관리 안내</div>' +
      '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">' + NOTICE + '</p>' +
      '<p style="font-size:13px;color:#475569;">' + backupInfoHtml() + '</p>' +
      '<button id="gc-hide-day" style="' + BTN_S + '">하루 동안 띄우지 않기</button>' +
      '<button id="gc-ok" style="' + BTN_P + '">닫기</button>'
    );
    o.querySelector('#gc-hide-day').onclick = function () {
      try { localStorage.setItem('gaonCrmNoticeHideUntil:' + crm.email, String(Date.now() + 86400000)); } catch (e) {}
      closeModal();
    };
    o.querySelector('#gc-ok').onclick = closeModal;
  }

  function gate() {
    if (!crm.email) crm.email = email();
    if (crm.needsMigrationPassword && crm.serverEnc) { migrationStep(); return; }
    if (!crm.loaded) {
      var o = modal(
        '<div style="font-size:19px;font-weight:900;color:#0F172A;">고객관리 ' + (crm.loadFailed ? '불러오기 실패' : '불러오는 중') + '</div>' +
        '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">' +
        (crm.loadFailed
          ? '고객 정보를 불러오지 못했어요. 기존 데이터 보호를 위해 이 상태에서는 저장할 수 없어요. 네트워크를 확인하고 다시 시도해 주세요.'
          : '고객 정보를 불러오는 중이에요. 잠시 후 다시 열어주세요.') + '</p>' +
        '<button id="gc-retry" style="' + BTN_P + '">다시 불러오기</button>' +
        '<button id="gc-cancel" style="' + BTN_S + '">닫기</button>'
      );
      o.querySelector('#gc-cancel').onclick = closeModal;
      o.querySelector('#gc-retry').onclick = async function () {
        if (window.__reloadUserIntegratedData) {
          try { await window.__reloadUserIntegratedData(); } catch (e) { console.error(e); }
        }
        gate();
      };
      return;
    }
    // 잠금 없음: 바로 열리고, 기기 전용 안내는 진입마다 팝업(하루 숨김 선택 시 24시간 생략).
    if (noticeHideUntil() <= Date.now()) noticeStep();
  }

  // ── 모바일 연동: 암호화 파일 내보내기/가져오기 (서버를 거치지 않음) ──
  function exportEncryptedFile() {
    var o = modal(
      '<div style="font-size:19px;font-weight:900;color:#0F172A;">암호화 파일 내보내기</div>' +
      '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">고객 정보 ' + countOf(window.globalClientRegistry) +
      '건을 비밀번호로 암호화한 파일로 만들어요. 휴대폰에서 이 파일을 가져오면 같은 비밀번호로 열려요.</p>' +
      passInput('gc-pass', '파일 비밀번호 (4자 이상)') +
      passInput('gc-pass2', '비밀번호 확인') +
      '<button id="gc-go" style="' + BTN_P + '">암호화 파일 만들기</button>' +
      '<button id="gc-cancel" style="' + BTN_S + '">취소</button>'
    );
    wirePassInputs(o, ['gc-pass', 'gc-pass2'], 'gc-go');
    o.querySelector('#gc-cancel').onclick = closeModal;
    o.querySelector('#gc-go').onclick = async function () {
      var pass = o.querySelector('#gc-pass').value;
      if (!pass || pass.length < 4) { alert('비밀번호는 4자 이상으로 정해주세요.'); return; }
      if (pass !== o.querySelector('#gc-pass2').value) { alert('비밀번호 확인이 일치하지 않아요.'); return; }
      try {
        var enc = await encryptObj(pass, {
          registry: window.globalClientRegistry || {},
          schedules: window.currentUserSchedules || [], memo: crm.memo, memos: crm.memos,
          calendarEvents: crm.calendarEvents || [], trash: normalizeTrash(crm.trash)
        });
        var blob = new Blob([JSON.stringify({
          type: 'gaon-crm-encrypted', v: 1, exportedAt: new Date().toISOString(), enc: enc
        })], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '가온_고객관리_연동_' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        closeModal();
      } catch (e) { console.error(e); alert('파일 만들기에 실패했어요. 다시 시도해 주세요.'); }
    };
  }
  function importEncryptedFile(event) {
    var file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      var parsed;
      try { parsed = JSON.parse(e.target.result); }
      catch (err) { alert('파일 규격을 확인해 주세요.'); return; }
      if (!parsed || parsed.type !== 'gaon-crm-encrypted' || !parsed.enc) {
        alert('가온 고객관리 연동 파일이 아니에요.'); return;
      }
      var o = modal(
        '<div style="font-size:19px;font-weight:900;color:#0F172A;">암호화 파일 가져오기</div>' +
        '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">파일을 만들 때 정한 비밀번호를 입력하세요. ' +
        '가져오면 이 기기의 고객 정보가 파일 내용으로 교체돼요.</p>' +
        passInput('gc-pass', '파일 비밀번호') +
        '<button id="gc-go" style="' + BTN_P + '">가져오기</button>' +
        '<button id="gc-cancel" style="' + BTN_S + '">취소</button>'
      );
      wirePassInputs(o, ['gc-pass'], 'gc-go');
      o.querySelector('#gc-cancel').onclick = closeModal;
      o.querySelector('#gc-go').onclick = async function () {
        try {
          var data = await decryptObj(o.querySelector('#gc-pass').value, parsed.enc);
          var reg = (data && data.registry) || {};
          if (!confirm('고객 정보 ' + countOf(reg) + '건을 이 기기에 가져올까요?\n지금 이 기기의 고객 정보는 교체돼요.')) return;
          applyLocal({ registry: reg, schedules: data.schedules || [], memo: data.memo || '', memos: data.memos,
            calendarEvents: data.calendarEvents || [], trash: data.trash });
          await saveLocal();
          closeModal();
          alert('가져오기 완료: 고객 정보 ' + countOf(reg) + '건이 이 기기에 저장됐어요.');
        } catch (err) {
          console.error(err);
          alert('비밀번호가 맞지 않거나 파일이 손상됐어요.');
        }
      };
    };
    reader.readAsText(file);
  }

  // 메모 칸이 뒤늦게 생기면 로컬 메모를 채운다 (빈 칸 저장으로 덮는 것 방지)
  setInterval(function () {
    var memoEl = document.getElementById('memo-txt');
    if (memoEl && crm.loaded && !memoEl.dataset.gaonLocalLoaded) {
      memoEl.value = crm.memo;
      memoEl.dataset.gaonLocalLoaded = '1';
    }
  }, 1000);

  window.GaonCrm = {
    state: crm,
    isUnlocked: function () { return crm.localReady; },
    isLoaded: function () { return crm.loaded; },
    beginLoad: function (em) {
      crm.email = em || email();
      crm.loaded = false; crm.loadFailed = false; crm.localReady = false;
      crm.serverEnc = null; crm.serverPlain = null;
      crm.needsMigrationPassword = false; crm.noticeShown = false; crm.memos = []; crm.memo = ''; crm.trash = [];
    },
    setLoadFailed: setLoadFailed,
    setServerData: setServerData,
    saveLocal: saveLocal,
    getMemos: function () { return crm.memos || []; },
    setMemos: function (list) { crm.memos = Array.isArray(list) ? list : []; syncLegacyMemo(); },
    getTrash: function () { crm.trash = normalizeTrash(crm.trash); return crm.trash; },
    setTrash: function (list) { crm.trash = normalizeTrash(list); },
    trashDays: TRASH_DAYS,
    getCalendarEvents: function () { return crm.calendarEvents || []; },
    setCalendarEvents: function (list) { crm.calendarEvents = list || []; },
    gate: gate,
    backup: doBackup,
    exportEncryptedFile: exportEncryptedFile,
    importEncryptedFile: importEncryptedFile,
    _test: { encryptObj: encryptObj, decryptObj: decryptObj, state: crm, setServerData: setServerData }
  };
})();
