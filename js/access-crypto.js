// 가온 원 승인제 + 고객관리 암호화 연동 (v298: 로딩 전 설정 금지·기기 간 덮어쓰기 차단·묶음 분리 보강)
// - 묶음 A: 자료폴더·보장분석리포트·고객관리·심평원분석 / 묶음 B: 가온오피스
// - 고객 정보는 본인 비밀번호로 암호화(AES-GCM + PBKDF2)해 서버에는 암호문만 저장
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

  // ───────────────── 고객관리 암호화 ─────────────────
  var crm = {
    email: '', enc: null, plainPending: null,
    unlocked: false, pass: null,
    loaded: false, loadFailed: false, baseCt: null
  };
  function encCt(enc) { return enc && enc.ct ? enc.ct : null; }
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

  // IndexedDB 로컬 사본 (암호문만 저장)
  function idb() {
    return new Promise(function (res, rej) {
      var rq = indexedDB.open('gaon-crm', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
  }
  async function idbSet(k, v) {
    try {
      var db = await idb();
      await new Promise(function (res, rej) {
        var tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(v, k);
        tx.oncomplete = res; tx.onerror = function () { rej(tx.error); };
      });
    } catch (e) { /* 로컬 저장 실패는 치명적이지 않음 */ }
  }
  async function idbGet(k) {
    try {
      var db = await idb();
      return await new Promise(function (res, rej) {
        var rq = db.transaction('kv').objectStore('kv').get(k);
        rq.onsuccess = function () { res(rq.result || null); };
        rq.onerror = function () { rej(rq.error); };
      });
    } catch (e) { return null; }
  }

  function lastBackup() {
    try { return parseInt(localStorage.getItem('gaonCrmLastBackup:' + crm.email) || '0', 10) || 0; }
    catch (e) { return 0; }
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
    // 마이그레이션 전(평문 대기)에도 백업 가능하게 임시로 레지스트리에 올려 내보냄
    var temp = false;
    if (!crm.unlocked && crm.plainPending) {
      window.globalClientRegistry = crm.plainPending; temp = true;
    }
    try {
      await window.exportCrmExcel();
      try { localStorage.setItem('gaonCrmLastBackup:' + crm.email, String(Date.now())); } catch (e) {}
    } finally {
      if (temp) window.globalClientRegistry = {};
    }
  }

  var NOTICE = '고객 정보는 본인 비밀번호로 암호화되어 본인만 볼 수 있습니다. ' +
    '비밀번호를 잊으면 복구할 수 없으니 주기적으로 엑셀 백업을 진행하세요.';

  function noticeStep() {
    var o = modal(
      '<div style="font-size:19px;font-weight:900;color:#0F172A;">고객관리 안내</div>' +
      '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">' + NOTICE + '</p>' +
      '<p style="font-size:13px;color:#475569;">' + backupInfoHtml() + '</p>' +
      '<button id="gc-backup" style="' + BTN_S + '">엑셀 백업하기</button>' +
      '<button id="gc-ok" style="' + BTN_P + '">확인</button>'
    );
    o.querySelector('#gc-backup').onclick = async function () { await doBackup(); noticeStep(); };
    o.querySelector('#gc-ok').onclick = closeModal;
  }

  async function gate() {
    if (!crm.email) crm.email = email();
    if (crm.unlocked) { noticeStep(); return; }
    // 서버 데이터 로딩이 끝나기 전에는 비밀번호 설정·잠금 해제를 막는다.
    // (로딩 전에는 암호문이 없는 줄 알고 빈 목록을 암호화해 기존 평문을 지울 수 있음)
    if (!crm.loaded) {
      var o0 = modal(
        '<div style="font-size:19px;font-weight:900;color:#0F172A;">고객관리 ' + (crm.loadFailed ? '불러오기 실패' : '불러오는 중') + '</div>' +
        '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">' +
        (crm.loadFailed
          ? '서버에서 고객 정보를 불러오지 못했어요. 이 상태에서는 비밀번호 설정과 저장을 할 수 없어요. 네트워크를 확인하고 다시 시도해 주세요.'
          : '서버에서 고객 정보를 불러오는 중이에요. 잠시 후 다시 열어주세요.') + '</p>' +
        '<button id="gc-retry" style="' + BTN_P + '">다시 불러오기</button>' +
        '<button id="gc-cancel" style="' + BTN_S + '">닫기</button>'
      );
      o0.querySelector('#gc-cancel').onclick = closeModal;
      o0.querySelector('#gc-retry').onclick = async function () {
        if (window.__reloadUserIntegratedData) {
          try { await window.__reloadUserIntegratedData(); } catch (e) { console.error(e); }
        }
        gate();
      };
      return;
    }
    if (!crm.enc) {
      var local = await idbGet('enc:' + crm.email);
      if (local) crm.enc = local;
    }
    var isSetup = !crm.enc;
    var migrating = isSetup && crm.plainPending && Object.keys(crm.plainPending).length > 0;
    var o = modal(
      '<div style="font-size:19px;font-weight:900;color:#0F172A;">고객관리 ' + (isSetup ? '비밀번호 설정' : '잠금 해제') + '</div>' +
      '<p style="color:#475569;font-size:14px;line-height:1.65;margin:12px 0;">' + NOTICE + '</p>' +
      (migrating ? '<p style="color:#92400E;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.6;">기존 고객 정보 ' +
        Object.keys(crm.plainPending).length + '건이 암호화되지 않은 상태로 서버에 있어요. 비밀번호를 설정하면 암호화해 다시 저장하고 기존 평문은 삭제해요. 먼저 엑셀 백업을 권장해요.</p>' +
        '<button id="gc-backup" style="' + BTN_S + '">먼저 엑셀 백업하기</button>' : '') +
      '<input id="gc-pass" name="gaon-crm-unlock-pass" type="password" placeholder="고객관리 비밀번호" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore readonly style="' + INPUT + '">' +
      (isSetup ? '<input id="gc-pass2" name="gaon-crm-unlock-pass2" type="password" placeholder="비밀번호 확인" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore readonly style="' + INPUT + '">' : '') +
      '<p style="font-size:13px;color:#475569;margin-top:10px;">' + backupInfoHtml() + '</p>' +
      '<button id="gc-go" style="' + BTN_P + '">' + (isSetup ? '비밀번호 설정하고 시작' : '잠금 해제') + '</button>' +
      '<button id="gc-cancel" style="' + BTN_S + '">닫기</button>'
    );
    var bk = o.querySelector('#gc-backup');
    if (bk) bk.onclick = async function () { await doBackup(); gate(); };
    o.querySelector('#gc-cancel').onclick = closeModal;
    o.querySelector('#gc-go').onclick = async function () {
      var pass = o.querySelector('#gc-pass').value;
      if (!pass || pass.length < 4) { alert('비밀번호는 4자 이상으로 정해주세요.'); return; }
      try {
        if (crm.enc) {
          var data = await decryptObj(pass, crm.enc);
          window.globalClientRegistry = data || {};
          crm.pass = pass; crm.unlocked = true; crm.plainPending = null;
          await idbSet('enc:' + crm.email, crm.enc);
        } else {
          if (pass !== o.querySelector('#gc-pass2').value) { alert('비밀번호 확인이 일치하지 않아요.'); return; }
          window.globalClientRegistry = crm.plainPending || {};
          crm.pass = pass; crm.unlocked = true;
          // 암호화 저장 + 평문 삭제 (app.js의 syncRegistryToDatabase 경유)
          await window.executeRegistrySync();
          crm.plainPending = null;
        }
        if (window.renderCombinedCrmList) window.renderCombinedCrmList();
        if (window.renderSchedule) window.renderSchedule();
        noticeStep();
      } catch (e) {
        console.error(e);
        if (crm.enc) alert('비밀번호가 맞지 않아요. 비밀번호를 잊으면 고객 정보를 복구할 수 없어요.');
        else { crm.unlocked = false; crm.pass = null; alert('암호화 저장에 실패했어요. 다시 시도해 주세요.'); }
      }
    };
    // 브라우저 자동 채우기 억제: readonly 상태로 띄우고 사용자가 직접 누를 때만 해제
    ['#gc-pass', '#gc-pass2'].forEach(function (sel) {
      var inp = o.querySelector(sel);
      if (!inp) return;
      inp.value = '';
      var unlockInput = function () { inp.removeAttribute('readonly'); };
      inp.addEventListener('focus', unlockInput);
      inp.addEventListener('pointerdown', unlockInput);
      inp.addEventListener('touchstart', unlockInput, { passive: true });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') o.querySelector('#gc-go').click();
      });
    });
  }

  window.GaonCrm = {
    state: crm,
    isUnlocked: function () { return crm.unlocked; },
    isLoaded: function () { return crm.loaded; },
    beginLoad: function (em) {
      crm.email = em || email();
      crm.loaded = false; crm.loadFailed = false;
    },
    setLoadFailed: function (em) {
      crm.email = em || email();
      crm.loaded = false; crm.loadFailed = true;
    },
    setServerData: function (em, data) {
      crm.email = em || email();
      data = data || {};
      crm.enc = data.clientRegistryEnc || null;
      crm.plainPending = data.clientRegistry || null;
      crm.baseCt = encCt(crm.enc);
      crm.loaded = true; crm.loadFailed = false;
      if (crm.enc) idbSet('enc:' + crm.email, crm.enc);
    },
    // 저장 직전 서버 암호문이 내가 불러온 뒤 바뀌었는지 검사 (PC·휴대폰 덮어쓰기 방지)
    checkConflict: function (serverData) {
      serverData = serverData || {};
      var serverCt = encCt(serverData.clientRegistryEnc);
      if (serverCt !== crm.baseCt) return true;
      // 다른 기기가 먼저 마이그레이션해 평문이 사라진 경우도 충돌
      if (!serverCt && crm.plainPending && !serverData.clientRegistry) return true;
      return false;
    },
    markSaved: function (enc) { crm.baseCt = encCt(enc); },
    // syncRegistryToDatabase가 호출: 현재 레지스트리를 암호화해 반환
    encryptCurrent: async function () {
      if (!crm.loaded) throw new Error('고객 정보를 아직 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      if (!crm.unlocked || !crm.pass) throw new Error('고객관리 잠금 해제가 필요해요.');
      crm.enc = await encryptObj(crm.pass, window.globalClientRegistry || {});
      await idbSet('enc:' + crm.email, crm.enc);
      return crm.enc;
    },
    gate: gate,
    backup: doBackup,
    _test: { encryptObj: encryptObj, decryptObj: decryptObj, state: crm }
  };
})();
