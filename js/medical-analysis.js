/* 심평원 진료내역 분석 — 브라우저 로컬 처리 (원본 HIRA 파서 이식판) */
(function () {
  "use strict";
  const PDFJS_VERSION = "4.10.38";
  let pdfjsPromise = null;

  /* HIRA:BEGIN — 심평원 「내 진료정보 열람」 PDF 읽기: 글자 위치로 표의 칸을 나눈다 */
  var HIRA = (function () {
    var COLS = {
      basic: [["date", 52, 114], ["inst", 114, 179], ["dept", 179, 213], ["io", 213, 241], ["code", 241, 281], ["name", 281, 329], ["days", 329, 353], ["total", 353, 425], ["benefit", 425, 498], ["paid", 498, 580]],
      detail: [["date", 58, 124], ["inst", 124, 225.5], ["cat", 225.5, 332.5], ["item", 332.5, 442], ["dose", 442, 480], ["freq", 480, 525], ["tdays", 525, 580]],
      summary: [["inst", 54, 196], ["days", 196, 270], ["total", 270, 370], ["benefit", 370, 470], ["paid", 470, 580]]
    };
    function lines(chars) {
      chars.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      var out = [], cur = null;
      chars.forEach(function (c) {
        if (cur && Math.abs(cur.y - c.y) < 2) {
          cur.s += (c.x - cur.e > 1.8 ? " " : "") + c.s;
          cur.e = c.x + c.w;
        } else {
          cur = { s: c.s, y: c.y, e: c.x + c.w };
          out.push(cur);
        }
      });
      return out;
    }
    function docType(pages) {
      var t = "";
      (pages[0] || []).forEach(function (c) { if (c.y > 770) t += c.s; });
      if (t.indexOf("기본진료정보") >= 0) return "basic";
      if (t.indexOf("세부진료정보") >= 0) return "detail";
      if (t.indexOf("진료정보요약") >= 0) return "summary";
      if (t.indexOf("처방조제") >= 0) return "rx";
      return "";
    }
    function parsePage(chars, type) {
      var cols = COLS[type];
      var body = chars.filter(function (c) { return c.y < 712 && c.y > 80; });
      var per = {};
      cols.forEach(function (c) { per[c[0]] = []; });
      body.forEach(function (c) {
        var m = c.x + c.w / 2;
        if (m < cols[0][1]) return;
        for (var i = 0; i < cols.length; i++)
          if (m >= cols[i][1] && m < cols[i][2]) { per[cols[i][0]].push(c); break; }
      });
      var akey = type === "summary" ? "total" : "date";
      var anchors = lines(per[akey]).filter(function (l) {
        return type === "summary" ? /^[\d,]+$/.test(l.s) : /^\d{4}-\d{2}-\d{2}$/.test(l.s);
      });
      var rows = anchors.map(function (a) { var r = { _y: a.y }; r[akey] = a.s; return r; });
      if (!rows.length) return [];
      function nearest(y) {
        var b = 0, d = 1e9;
        rows.forEach(function (r, i) { var k = Math.abs(r._y - y); if (k < d) { d = k; b = i; } });
        return b;
      }
      cols.forEach(function (c) {
        if (c[0] === akey) return;
        var ls = lines(per[c[0]]), cl = [], cur = null;
        ls.forEach(function (l) {
          if (cur && cur.last - l.y < 13.5) { cur.l.push(l); cur.last = l.y; }
          else { cur = { l: [l], last: l.y }; cl.push(cur); }
        });
        cl.forEach(function (k) {
          var top = k.l[0].y, bot = k.last, i = nearest((top + bot) / 2), parts = {};
          var spanTwo = rows.some(function (r, j) { return j !== i && r._y <= top + 1 && r._y >= bot - 1; });
          k.l.forEach(function (l) {
            var j = spanTwo ? nearest(l.y) : i;
            (parts[j] = parts[j] || []).push(l.s);
          });
          Object.keys(parts).forEach(function (j) {
            rows[j][c[0]] = (rows[j][c[0]] || "") + parts[j].join("");
          });
        });
      });
      return rows;
    }
    function num(t) {
      var n = parseInt(String(t || "").replace(/[^\d]/g, ""), 10);
      return isNaN(n) ? 0 : n;
    }
    function kcd(raw) {
      var m = /^([AB])([A-Z]\d{2})(\w*)$/.exec(String(raw || "").replace(/\s/g, ""));
      if (!m) return { code: "", med: "" };
      return { code: m[2] + (m[3] ? "." + m[3] : ""), med: m[1] === "B" ? "한방" : "양방" };
    }
    function parse(pages, forced) {
      var type = forced || docType(pages), rows = [];
      if (!type || !COLS[type]) return { type: type, rows: [] };
      pages.forEach(function (p) { rows = rows.concat(parsePage(p, type)); });
      var out = rows.map(function (r) {
        if (type === "basic") {
          var k = kcd(r.code);
          return {
            date: r.date, inst: (r.inst || "").replace(/\s/g, ""), dept: (r.dept || "").replace(/\s/g, ""),
            io: /입원/.test(r.io || "") ? "입원" : "외래", code: k.code, med: k.med,
            name: (r.name || "").replace(/^\((양방|한방)\)/, "").trim(),
            days: num(r.days), total: num(r.total), benefit: num(r.benefit), paid: num(r.paid)
          };
        }
        if (type === "detail")
          return {
            date: r.date, inst: (r.inst || "").replace(/\s/g, ""), cat: (r.cat || "").replace(/\s/g, ""),
            item: (r.item || "").trim(), dose: parseFloat(r.dose) || 0, freq: parseFloat(r.freq) || 0, tdays: num(r.tdays)
          };
        var m = /(\d+)\s*\(\s*(\d+)\s*\)/.exec(r.days || "");
        return {
          inst: (r.inst || "").replace(/\s/g, ""), inDays: m ? +m[1] : 0, outDays: m ? +m[2] : 0,
          total: num(r.total), benefit: num(r.benefit), paid: num(r.paid)
        };
      });
      return { type: type, rows: out };
    }

    /* ---------- 분석 ---------- */
    var MAJOR = [["암", /^(C\d\d|D0\d)/], ["고혈압", /^I1[0-5]/], ["협심증", /^I20/], ["심근경색", /^I2[1-3]/], ["심장판막증", /^(I0[5-8]|I3[4-9])/], ["간경화증", /^(K74|K703)/], ["뇌졸중(뇌출혈·뇌경색)", /^I6[0-4]/], ["당뇨병", /^E1[0-4]/], ["에이즈·HIV", /^(B2[0-4]|Z21)/]];
    function isPharm(r) { return /약국$/.test(r.inst) || /약국/.test(r.inst) && r.dept === "일반의"; }
    function isSurg(item) {
      if (/단순처치|Dressing|치석|충전|연마|붕대|세척|이물|적외선|처치\[|후처치|지각과민|도포|FORCEP|VICRYL|CAPSULE|재료|[A-Z]{4,}/i.test(item)) return false;
      return /수술|절제|절개|적출|봉합술|성형술|고정술|제거술|치환술|이식술|결찰술|소작술|천자|내시경하|경하/.test(item);
    }
    function toDate(s) { var a = String(s).split("-"); return new Date(+a[0], +a[1] - 1, +a[2]); }
    function addMonths(d, m) { var x = new Date(d.getTime()); x.setMonth(x.getMonth() + m); return x; }
    /* 같은 질병이 같은 날 여러 줄로 찍혀도 하루로 본다 */
    function tally(rows) {
      var o = {}, i, r, d, t = { out: 0, inn: 0, rx: 0 };
      for (i = 0; i < rows.length; i++) {
        r = rows[i];
        d = o[r.date] || (o[r.date] = { out: 0, inn: 0, rx: 0 });
        if (!r._p) {
          if (r.io === "입원") { if (r.days > d.inn) d.inn = r.days; }
          else if (r.days > d.out) d.out = r.days;
        }
        if ((r._rx || 0) > d.rx) d.rx = r._rx;
      }
      for (var k in o) { t.out += o[k].out; t.inn += o[k].inn; t.rx += o[k].rx; }
      return t;
    }
    function analyze(basic, detail, ref) {
      var D = detail || [], G = {}, order = [], vkey = {};
      basic.forEach(function (r) {
        r._d = toDate(r.date); r._p = isPharm(r); r._k = r.code ? r.code.slice(0, 3) : ""; r._rx = 0;
      });
      basic.forEach(function (r) {
        if (!r._k) return;
        var g = G[r._k];
        if (!g) {
          g = G[r._k] = { k: r._k, names: {}, codes: {}, first: r.date, last: r.date, out: 0, inn: 0, rx: 0, paid: 0, insts: {}, v: [], surg: [], tests: [], med: {} };
          order.push(g);
        }
        g.names[r.name] = (g.names[r.name] || 0) + 1;
        g.codes[r.code] = (g.codes[r.code] || 0) + 1;
        g.med[r.med] = 1;
        if (r.date < g.first) g.first = r.date;
        if (r.date > g.last) g.last = r.date;
        g.paid += r.paid;
        g.v.push(r);
        if (!r._p) g.insts[r.inst] = (g.insts[r.inst] || 0) + r.days;
        (vkey[r.date + "|" + r.inst] = vkey[r.date + "|" + r.inst] || []).push(r);
      });
      var rx = {}, seen = {};
      D.forEach(function (d) {
        var k = d.date + "|" + d.inst, m = /내복약\s*(\d+)\s*일분/.exec(d.item), n = 0;
        if (/조제료/.test(d.cat) && m) n = +m[1];
        else if (/투약및처방전료\/내복/.test(d.cat)) n = d.tdays;
        if (n > (rx[k] || 0)) rx[k] = n;
        var vs = vkey[k];
        if (!vs) return;
        var g = G[vs[0]._k];
        if (!g) return;
        if (/처치및수술|수술처치/.test(d.cat) && isSurg(d.item)) {
          var sk = k + "|" + d.item;
          if (!seen[sk]) { seen[sk] = 1; g.surg.push({ date: d.date, inst: d.inst, item: d.item }); }
        } else if (/^검사료|영상진단|특수장비/.test(d.cat) && !/영상저장|PACS|판독료/.test(d.item)) {
          var tk = k + "|" + d.item;
          if (!seen[tk]) { seen[tk] = 1; g.tests.push({ date: d.date, inst: d.inst, item: d.item, sp: /특수장비|내시경|초음파|조직|생검/.test(d.cat + d.item) }); }
        }
      });
      Object.keys(rx).forEach(function (k) {
        var vs = vkey[k];
        if (!vs) return;
        var done = {};
        vs.forEach(function (r) {
          if (done[r._k]) return;
          done[r._k] = 1;
          r._rx = rx[k];
        });
      });
      order.forEach(function (g) { var t = tally(g.v); g.out = t.out; g.inn = t.inn; g.rx = t.rx; });
      order.forEach(function (g) {
        function top(o) {
          var b = "", n = -1;
          Object.keys(o).forEach(function (k) { if (o[k] > n) { n = o[k]; b = k; } });
          return b;
        }
        g.name = top(g.names); g.code = top(g.codes); g.major = "";
        var flat = g.code.replace(".", "");
        MAJOR.forEach(function (m) { if (m[1].test(flat)) g.major = m[0]; });
      });
      function win(months) {
        var from = addMonths(ref, -months), out = [];
        order.forEach(function (g) {
          var v = g.v.filter(function (r) { return r._d >= from && r._d <= ref; });
          if (!v.length) return;
          var o = {
            g: g, out: 0, inn: 0, rx: 0, last: "", first: "9",
            surg: g.surg.filter(function (x) { var d = toDate(x.date); return d >= from && d <= ref; }),
            tests: g.tests.filter(function (x) { var d = toDate(x.date); return d >= from && d <= ref; })
          };
          var t = tally(v);
          o.out = t.out; o.inn = t.inn; o.rx = t.rx;
          v.forEach(function (r) { if (r.date > o.last) o.last = r.date; if (r.date < o.first) o.first = r.date; });
          out.push(o);
        });
        return out;
      }
      var dates = basic.map(function (r) { return r.date; }).sort();
      return {
        groups: order, win: win, from: dates[0], to: dates[dates.length - 1], hasDetail: D.length > 0,
        nVisit: (function () {
          var u = {}, n = 0;
          basic.forEach(function (r) { if (r._p) return; var k = r.date + "|" + r._k; if (!u[k]) { u[k] = 1; n++; } });
          return n;
        })(),
        paid: basic.reduce(function (a, r) { return a + r.paid; }, 0)
      };
    }
    function header(pages) {
      var t = "";
      (pages[0] || []).forEach(function (c) { if (c.y > 700) t += c.s + " "; });
      return t.replace(/\s+/g, " ").trim();
    }
    return { parse: parse, docType: docType, analyze: analyze, toDate: toDate, header: header };
  })();
  /* HIRA:END */

  /* ================= 공용 ================= */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  const fmtD = (d) => d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);

  let selectedFiles = [], BASIC = [], DETAIL = [], FILES = [], PASS = [], R = null;
  const st = { tab: "duty", mode: "std", n: 2, more: {}, vn: 60 };

  function setStatus(t) { const el = $("hma-status"); if (el) el.textContent = t || ""; }
  function getRef() {
    const v = $("hma-base-date") && $("hma-base-date").value;
    if (v) { const a = v.split("-"); return new Date(+a[0], +a[1] - 1, +a[2]); }
    const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }

  /* 머리글만 믿지 않고 표 구조로도 확인한다: 기본진료정보는 질병코드 칸(AJ209 형태)이 채워진다 */
  function smartParse(pages) {
    const o = HIRA.parse(pages);
    if (o.type === "basic" || o.type === "summary" || o.type === "rx") return o;
    const b = HIRA.parse(pages, "basic");
    if (b.rows.length && b.rows.filter((r) => r.code).length / b.rows.length >= 0.3) return b;
    if (o.type === "detail") return o;
    const d = HIRA.parse(pages, "detail");
    if (d.rows.length && d.rows.filter((r) => r.cat && r.item).length / d.rows.length >= 0.5) return d;
    return o;
  }

  /* ================= PDF 읽기 ================= */
  function getPdfJs() {
    if (!pdfjsPromise) {
      pdfjsPromise = import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/" + PDFJS_VERSION + "/pdf.min.mjs").then((pdfjs) => {
        pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/" + PDFJS_VERSION + "/pdf.worker.min.mjs";
        return pdfjs;
      });
      pdfjsPromise.catch(() => { pdfjsPromise = null; });
    }
    return pdfjsPromise.then((pdfjs) => { pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/" + PDFJS_VERSION + "/pdf.worker.min.mjs"; return pdfjs; });
  }

  function askPass(name, wrong) {
    return new Promise((res) => {
      const ov = document.createElement("div");
      ov.className = "hma-pw-ov";
      ov.innerHTML = '<div class="hma-pw-box"><b>' + (wrong ? "비밀번호가 맞지 않습니다" : "🔑 비밀번호가 걸린 파일입니다") + '</b><p>' + esc(name) + '</p><input type="password" autocomplete="new-password" name="hma-pdf-pw-' + Math.random().toString(36).slice(2) + '" readonly onfocus="this.removeAttribute(\'readonly\')" placeholder="PDF 비밀번호"><div class="hma-pw-btns"><button type="button" class="hma-secondary" data-pw="cancel">건너뛰기</button><button type="button" class="hma-primary hma-pw-ok" data-pw="ok">확인</button></div></div>';
      document.body.appendChild(ov);
      const inp = ov.querySelector("input");
      inp.focus();
      const done = (v) => { ov.remove(); res(v); };
      ov.addEventListener("click", (e) => {
        const b = e.target.closest("[data-pw]");
        if (!b) return;
        if (b.dataset.pw === "cancel") done(null);
        else if (inp.value.trim()) done(inp.value.trim());
      });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && inp.value.trim()) done(inp.value.trim()); });
    });
  }

  function openDoc(pdfjs, data, name) {
    let tried = 0;
    return new Promise((res, rej) => {
      const task = pdfjs.getDocument({ data: data, disableFontFace: true, isEvalSupported: false });
      task.onPassword = (update, reason) => {
        if (tried < PASS.length) { update(PASS[tried++]); return; }
        askPass(name, reason === 2 && tried > 0).then((p) => {
          if (p === null) {
            task.destroy();
            const e = new Error("password cancelled"); e.name = "PasswordException"; rej(e);
            return;
          }
          if (PASS.indexOf(p) < 0) PASS.unshift(p);
          tried = PASS.length + 1;
          update(p);
        });
      };
      task.promise.then(res, rej);
    });
  }

  async function readPages(pdfjs, file) {
    const data = new Uint8Array(await file.arrayBuffer());
    const doc = await openDoc(pdfjs, data, file.name);
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      if (i % 5 === 1) setStatus("📄 " + file.name + " 읽는 중… " + i + " / " + doc.numPages + "쪽");
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      pages.push(tc.items.filter((x) => typeof x.str === "string" && x.str.trim()).map((x) => ({ s: x.str, x: x.transform[4], y: x.transform[5], w: x.width })));
    }
    return pages;
  }

  /* ================= 분석 결과 화면 ================= */
  function badge(t, c) { return '<span class="hma-bd' + (c ? " " + c : "") + '">' + esc(t) + "</span>"; }

  function fitList() {
    const ref = getRef();
    const w3 = R.win(3), w60 = R.win(60);
    const c5 = w60.filter((o) => o.g.major === "암").length;
    const hot = (o) => o.inn > 0 || o.surg.length;
    const a3 = w3.filter(hot).length;
    const hit = (n) => a3 + R.win(n * 12).filter(hot).length + c5;
    const std = w3.length + w60.filter((o) => hot(o) || o.out >= 7 || o.rx >= 30 || o.g.major).length;
    const cover = (ref - HIRA.toDate(R.from)) / 864e5 / 365.25;
    return [["일반 심사", std, false], ["3·2·5", hit(2), false], ["3·3·5", hit(3), false], ["3·5·5", hit(5), false], ["3·10·10(5)", hit(10), cover < 9.9]];
  }

    function fitHtml() {
    const L = fitList(); let first = null;
    const chips = L.map((x) => {
      const un = x[2] && !x[1], ok = !x[1] && !un;
      if (ok && !first) first = x;
      const lab = '<b>' + (ok ? "✓ " : un ? "? " : "✕ ") + x[0] + "</b><i>" + (ok ? "해당 진료 없음" : un ? "10년 치 자료 필요" : "해당 " + x[1] + "건") + "</i>";
      if (x[1]) return '<div class="hma-fitc">' + lab + "</div>";
      return '<button type="button" class="hma-fitc' + (ok ? " ok" : " un") + '" data-pm="' + esc(x[0]) + '" data-un="' + (un ? 1 : 0) + '" style="font:inherit;text-align:inherit;cursor:pointer">' + lab + "<small style='display:block;margin-top:4px;color:#2563EB;font-weight:700'>보험료 비교 ↗</small></button>";
    }).join("");
    return '<div class="hma-result-card"><h3>가입 검토가 가능해 보이는 유형</h3><div class="hma-fitr">' + chips + "</div><p>" +
      (first ? "고지 질문에 걸리는 진료가 없는 유형 중 가장 넓은 것은 「" + esc(first[0]) + "」입니다." : "올린 내역 기준으로는 다섯 유형 모두 해당 진료가 있습니다. 아래 근거를 확인해 주세요.") +
      (R.hasDetail ? "" : " 세부진료정보가 없어 수술·투약은 빠져 있을 수 있습니다.") +
      " 실제 고지 질문과 인수 여부는 상품별 청약서와 보험사 심사로 확인하세요.</p></div>";
  }

  function ev(o, extra) {
    const g = o.g;
    return '<div class="hma-ev"><b>' + esc(g.name || "(질병명 없음)") + "</b> " + badge(g.code) + (g.major ? badge(g.major, "r") : "") +
      '<div class="hma-m">' + esc(o.first) + " ~ " + esc(o.last) + " · 통원 " + o.out + "회" + (o.inn ? ' · <span class="hma-x">입원 ' + o.inn + "일</span>" : "") + (o.rx ? " · 투약 " + o.rx + "일" : "") + " · " + esc(Object.keys(g.insts).slice(0, 3).join(", ")) + "</div>" + (extra || "") + "</div>";
  }
  function sl(x) { return x.map((s) => '<div class="hma-m"><span class="hma-x">' + esc(s.date) + "</span> " + esc(s.item) + " (" + esc(s.inst) + ")</div>").join(""); }
  function qa(id, title, items, html, unk) {
    const c = unk ? "u" : items ? "y" : "n";
    return '<div class="hma-qa ' + c + (st.more[id] ? " on" : "") + '" data-q="' + id + '"><div class="hma-qh"><div class="hma-qt">' + title + '</div><span class="hma-vd">' + (unk ? "직접 확인" : items ? "해당 가능 " + items + "건" : "해당 없음") + '</span></div><div class="hma-qb">' + (html || '<div class="hma-m">이 기간에 해당하는 진료가 없습니다.</div>') + "</div></div>";
  }
  const needDetail = (t) => "<div class='hma-m'>세부진료정보 PDF를 함께 올리면 " + t + "</div>";

  function dutyHtml() {
    const D = R.hasDetail, w3 = R.win(3), w12 = R.win(12), w60 = R.win(60);
    let h = fitHtml();
    const cover = (getRef() - HIRA.toDate(R.from)) / 864e5 / 365.25;
    if (cover < 4.9) h += '<div class="hma-note">⚠️ 올린 자료가 기준일로부터 ' + (Math.floor(cover * 10) / 10) + "년 치입니다. 5년 질문을 보려면 5년 치 진료내역을 받아 올려 주세요.</div>";
    if (!D) h += '<div class="hma-note">💡 <b>세부진료정보</b> PDF를 함께 올리면 수술·시술, 투약일수, 검사 이력까지 분석합니다.</div>';
    h += '<div class="hma-chips"><button type="button" class="hma-chip' + (st.mode === "std" ? " on" : "") + '" data-md="std">일반심사 (표준 질문)</button><button type="button" class="hma-chip' + (st.mode === "easy" ? " on" : "") + '" data-md="easy">간편심사 (3·N·5)</button></div>';
    if (st.mode === "std") {
      h += qa("a", "<b>최근 3개월</b> — 진찰·검사로 진단·치료·입원·수술·투약을 받은 적", w3.length, w3.map((o) => ev(o)).join(""));
      const t = w12.filter((o) => o.tests.length);
      h += D ? qa("b", "<b>최근 1년</b> — 검사 이력 (추가검사·재검사에 해당하는지 확인)", t.length, t.map((o) => ev(o, sl(o.tests.slice(0, 6)) + (o.tests.length > 6 ? '<div class="hma-m">외 ' + (o.tests.length - 6) + "건</div>" : ""))).join(""), false)
        : qa("b", "<b>최근 1년</b> — 추가검사·재검사", "", needDetail("검사 이력을 보여 드립니다."), true);
      const a = w60.filter((o) => o.inn > 0), s = w60.filter((o) => o.surg.length), v = w60.filter((o) => o.out >= 7), x = w60.filter((o) => o.rx >= 30), m = w60.filter((o) => o.g.major);
      h += qa("c", "<b>최근 5년</b> — 입원", a.length, a.map((o) => ev(o)).join(""));
      h += D ? qa("d", "<b>최근 5년</b> — 수술·시술로 보이는 항목", s.length, s.map((o) => ev(o, sl(o.surg))).join(""))
        : qa("d", "<b>최근 5년</b> — 수술", "", needDetail("수술·시술 항목을 찾아 드립니다."), true);
      h += qa("e", "<b>최근 5년</b> — 같은 질병으로 7회 이상 통원 (계속하여 7일 이상 치료)", v.length, v.map((o) => ev(o)).join(""));
      h += D ? qa("f", "<b>최근 5년</b> — 같은 질병으로 30일 이상 투약", x.length, x.map((o) => ev(o)).join(""))
        : qa("f", "<b>최근 5년</b> — 30일 이상 투약", "", needDetail("투약일수를 계산합니다."), true);
      h += qa("g", "<b>최근 5년</b> — 암·고혈압·당뇨·심장·뇌졸중 등 10대 질병", m.length, m.map((o) => ev(o)).join(""));
    } else {
      const wn = R.win(st.n * 12), hot = (o) => o.inn > 0 || o.surg.length;
      const a3 = w3.filter(hot), an = wn.filter(hot), c5 = w60.filter((o) => o.g.major === "암");
      h += '<div class="hma-lab">가운데 숫자 (입원·수술을 묻는 기간)</div><div class="hma-chips">' + [1, 2, 3, 4, 5, 10].map((n) => '<button type="button" class="hma-chip' + (st.n === n ? " on" : "") + '" data-n="' + n + '">3·' + n + "·5</button>").join("") + "</div>";
      h += qa("s1", "<b>최근 3개월</b> — 입원·수술 (추가검사 필요 소견은 진료기록으로 확인)", a3.length, a3.map((o) => ev(o, sl(o.surg))).join(""));
      h += qa("s2", "<b>최근 " + st.n + "년</b> — 입원·수술" + (D ? "" : " (수술은 세부진료정보가 있어야 찾습니다)"), an.length, an.map((o) => ev(o, sl(o.surg))).join(""));
      h += qa("s3", "<b>최근 5년</b> — 암 진단·입원·수술", c5.length, c5.map((o) => ev(o)).join(""));
    }
    h += '<aside class="hma-note">건강보험으로 청구된 진료만 나옵니다. 비급여·자동차보험·산재 진료, 건강검진 결과는 여기에 없습니다. 수술 해당 여부와 진단 확정 여부는 진료기록으로 확인하고, 실제 고지 질문은 상품별 청약서로 확인하세요.</aside>';
    return h;
  }

  function groupsHtml() {
    const L = R.groups.slice().sort((a, b) => (b.last < a.last ? -1 : 1));
    return '<div class="hma-result-card"><h3>질병별 정리 <small>질병 ' + L.length + "가지 · 최근 진료 순</small></h3><p class='hma-footnote'>질병코드 앞 3자리로 묶었고, 같은 질병 같은 날은 1회로 셉니다.</p>" +
      '<div class="hma-table-scroll"><table><thead><tr><th>코드</th><th>질병명</th><th>기간</th><th>통원</th><th>입원</th><th>투약</th><th>수술·시술</th></tr></thead><tbody>' +
      (L.length ? L.map((g) => "<tr><td><b>" + esc(g.code) + "</b>" + (g.med["한방"] ? " " + badge("한방") : "") + "</td><td>" + esc(g.name) + (g.major ? " " + badge(g.major, "r") : "") + '<div class="hma-m">' + esc(Object.keys(g.insts).slice(0, 3).join(", ")) + "</div></td><td>" + esc(g.first) + "<br>~ " + esc(g.last) + "</td><td>" + g.out + "회</td><td>" + (g.inn ? '<b class="hma-x">' + g.inn + "일</b>" : "-") + "</td><td>" + (R.hasDetail ? (g.rx ? g.rx + "일" : "-") : "?") + "</td><td>" + (g.surg.length ? g.surg.map((s) => esc(s.date) + " " + esc(s.item)).join("<br>") : "-") + "</td></tr>").join("") : '<tr><td colspan="7">질병코드가 있는 진료가 없습니다.</td></tr>') +
      "</tbody></table></div></div>";
  }

  function visitsHtml() {
    const L = BASIC.slice().sort((a, b) => (a.date < b.date ? 1 : -1)), n = st.vn;
    return '<div class="hma-result-card"><h3>진료 목록 <small>' + L.length.toLocaleString("ko-KR") + "건 · 최근 순 · 약국 포함</small></h3>" +
      '<div class="hma-table-scroll"><table><thead><tr><th>날짜</th><th>병·의원 / 약국</th><th>구분</th><th>코드</th><th>질병명</th><th>일수</th><th>본인부담</th></tr></thead><tbody>' +
      L.slice(0, n).map((r) => "<tr><td>" + esc(r.date) + "</td><td>" + esc(r.inst) + '<div class="hma-m">' + esc(r.dept) + "</div></td><td>" + (r.io === "입원" ? '<b class="hma-x">입원</b>' : "외래") + "</td><td>" + esc(r.code || "-") + "</td><td>" + esc(r.name) + "</td><td>" + r.days + "</td><td>" + won(r.paid) + "</td></tr>").join("") +
      "</tbody></table></div>" + (L.length > n ? '<button type="button" class="hma-secondary hma-more" id="hma-vmore">더 보기 (' + (L.length - n) + "건 남음)</button>" : "") + "</div>";
  }

  function filesHtml() {
    return FILES.map((f) => '<div class="hma-file-row"><div class="hma-file-meta"><b>' + esc(f.n) + "</b><small>" + esc(f.t) + (f.c ? " · " + f.c.toLocaleString("ko-KR") + "건" : "") + "</small></div>" + badge(f.ok ? "분석 반영" : f.sum ? "참고용" : "읽지 못함", f.ok ? "g" : f.sum ? "m" : "r") + "</div>").join("");
  }

  function draw() {
    let inn = 0;
    R.groups.forEach((g) => { inn += g.inn; });
    $("hma-stats").innerHTML = [["질병 종류", R.groups.length + "가지"], ["병·의원 진료", R.nVisit.toLocaleString("ko-KR") + "건"], ["입원 일수", inn + "일"], ["본인부담 합계", won(R.paid)]].map((x) => "<div><small>" + x[0] + "</small><b>" + esc(x[1]) + "</b></div>").join("");
    $("hma-duty").innerHTML = dutyHtml();
    $("hma-grp").innerHTML = groupsHtml();
    $("hma-vis").innerHTML = visitsHtml();
  }

  

  function run() {
    $("hma-file-list").innerHTML = filesHtml();
    if (!BASIC.length) {
      R = null; $("hma-results").hidden = true;
      setStatus(DETAIL.length ? "세부진료정보만 올라왔습니다. 기본진료정보 PDF를 함께 올려 주세요. (질병코드·입원 여부가 거기에 있습니다)" : "읽을 수 있는 진료내역을 찾지 못했습니다. 심평원 「내 진료정보 열람」에서 받은 PDF인지 확인해 주세요.");
      return;
    }
    R = HIRA.analyze(BASIC, DETAIL, getRef());
    $("hma-results").hidden = false;
    draw();
    setStatus("분석 완료 — 기본진료 " + BASIC.length.toLocaleString("ko-KR") + "행" + (DETAIL.length ? ", 세부진료 " + DETAIL.length.toLocaleString("ko-KR") + "행" : "") + "을 읽었습니다.");
  }

  /* ================= 고객 체크용 한 장 정리표 / 문구 ================= */
  function sheetRows() {
    const D = R.hasDetail, w3 = R.win(3), w12 = R.win(12), w60 = R.win(60), Q = [];
    function line(o, ex) {
      const t = [o.first === o.last ? o.first : o.first + " ~ " + o.last, "통원 " + o.out + "회"];
      if (o.inn) t.push("입원 " + o.inn + "일");
      if (o.rx) t.push("투약 " + o.rx + "일");
      if (ex) t.push(ex);
      return { n: (o.g.name || "(질병명 없음)") + " (" + o.g.code + ")", d: t.join(" · ") };
    }
    const sg = (o) => o.surg.length ? "수술·시술 " + o.surg.map((s) => s.date + " " + s.item).slice(0, 2).join(", ") + (o.surg.length > 2 ? " 외 " + (o.surg.length - 2) + "건" : "") : "";
    Q.push(["최근 3개월", "진찰·검사로 진단 · 치료 · 입원 · 수술 · 투약", w3.map((o) => line(o)), false]);
    Q.push(["최근 1년", "추가검사 · 재검사 (검사 이력)", w12.filter((o) => o.tests.length).map((o) => line(o, "검사 " + o.tests.length + "건")), !D]);
    Q.push(["최근 5년", "입원", w60.filter((o) => o.inn > 0).map((o) => line(o)), false]);
    Q.push(["최근 5년", "수술 · 시술", w60.filter((o) => o.surg.length).map((o) => line(o, sg(o))), !D]);
    Q.push(["최근 5년", "같은 질병으로 7회 이상 통원", w60.filter((o) => o.out >= 7).map((o) => line(o)), false]);
    Q.push(["최근 5년", "같은 질병으로 30일 이상 투약", w60.filter((o) => o.rx >= 30).map((o) => line(o)), !D]);
    Q.push(["최근 5년", "암 · 고혈압 · 당뇨 · 심장 · 뇌졸중 등 10대 질병", w60.filter((o) => o.g.major).map((o) => line(o, o.g.major)), false]);
    return Q;
  }

  function sheetHtml(cn) {
    const Q = sheetRows(), F = fitList(), CAP = 5;
    return '<div class="shh"><div><div class="shk">DISCLOSURE CHECK</div><h1>고지사항 체크표 <small>고객 확인용</small></h1></div><table class="shi"><tr><th>고객</th><td>' + (cn ? esc(cn) : "&nbsp;") + "</td><th>기준일</th><td>" + fmtD(getRef()) + "</td></tr><tr><th>자료 기간</th><td>" + esc(R.from) + " ~ " + esc(R.to) + "</td><th>작성일</th><td>" + fmtD(new Date()) + "</td></tr></table></div>" +
      '<div class="shf">' + F.map((x) => { const un = x[2] && !x[1], ok = !x[1] && !un; return '<div class="' + (ok ? "ok" : un ? "un" : "no") + '"><b>' + (ok ? "✓" : un ? "?" : "✕") + " " + x[0] + "</b><span>" + (ok ? "해당 진료 없음" : un ? "10년 치 자료 필요" : "해당 " + x[1] + "건") + "</span></div>"; }).join("") + "</div>" +
      '<table class="sht"><thead><tr><th style="width:12%">기간</th><th style="width:22%">질문</th><th style="width:12%">해당</th><th>확인된 진료 (건강보험 청구 기준)</th></tr></thead><tbody>' +
      Q.map((q) => { const L = q[2], unk = q[3]; return '<tr class="' + (unk ? "u" : L.length ? "y" : "n") + '"><td><b>' + q[0] + "</b></td><td>" + q[1] + '</td><td class="v">' + (unk ? "직접 확인" : L.length ? "해당 가능<br>" + L.length + "건" : "없음") + "</td><td>" +
        (unk ? '<span class="g">세부진료정보가 없어 확인하지 못했습니다.</span>' : L.length ? L.slice(0, CAP).map((x) => "<div><b>" + esc(x.n) + '</b> <span class="g">' + esc(x.d) + "</span></div>").join("") + (L.length > CAP ? '<div class="g">외 ' + (L.length - CAP) + "건 (화면에서 전체 확인)</div>" : "") : '<span class="g">이 기간에 해당하는 진료가 없습니다.</span>') + "</td></tr>"; }).join("") + "</tbody></table>" +
      '<div class="shc"><b>고객 확인</b><div class="ck"><span>□ 위 내용 외에 받은 진료 · 검사 · 투약이 없습니다.</span><span>□ 추가로 알릴 내용이 있습니다: ________________________________</span></div><div class="sg"><span>고객 서명 ________________</span><span>담당 설계사 ________________</span><span>확인일 ______ . ____ . ____</span></div></div>' +
      '<div class="shn">건강보험으로 청구된 진료만 정리한 참고 자료입니다. 비급여 · 자동차보험 · 산재 진료와 건강검진 결과는 포함되지 않습니다. 수술 해당 여부와 진단 확정 여부는 진료기록으로 확인하며, 실제 고지 질문과 인수 여부는 상품별 청약서와 보험사 심사에 따릅니다.</div>';
  }

  const SHEET_CSS = "body{font:12px 'Noto Sans KR',Arial,sans-serif;color:#191F28;padding:24px;max-width:820px;margin:0 auto}h1{font-size:21px;margin:2px 0 10px}h1 small{font-size:12px;color:#8B95A1;font-weight:500}.shk{font-size:10px;font-weight:800;letter-spacing:1.5px;color:#2563EB}table{border-collapse:collapse;width:100%}.shi{margin-bottom:12px}.shi th,.shi td{border:1px solid #E2E8F0;padding:6px 8px;text-align:left}.shi th{background:#F3F6FA;width:14%}.shf{display:flex;gap:6px;margin-bottom:12px}.shf div{flex:1;border:1px solid #E2E8F0;border-radius:8px;padding:7px;text-align:center}.shf b{display:block;font-size:12px}.shf span{font-size:10px;color:#6B7684}.shf .ok{background:#ECFDF3;border-color:#A7E3BE}.shf .no{background:#FEF3F2}.shf .un{background:#F8FAFC}.sht th,.sht td{border:1px solid #E2E8F0;padding:7px 8px;text-align:left;vertical-align:top;line-height:1.5}.sht th{background:#F3F6FA}.sht .v{font-weight:700;text-align:center}.sht tr.y .v{color:#DC2626}.sht tr.n .v{color:#16A34A}.g{color:#6B7684;font-size:11px}.shc{margin-top:16px;border:1px solid #E2E8F0;border-radius:8px;padding:12px}.ck span{display:block;margin:6px 0}.sg{display:flex;justify-content:space-between;margin-top:28px;font-size:12px}.shn{margin-top:12px;color:#8B95A1;font-size:10.5px;line-height:1.6}@media print{body{padding:0}}";

  function printSheet() {
    if (!R) return;
    const w = window.open("", "_blank");
    if (!w) { alert("팝업을 허용해 주세요."); return; }
    w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>고지사항 체크표</title><style>' + SHEET_CSS + "</style></head><body>" + sheetHtml($("hma-customer").value.trim()) + "<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>");
    w.document.close();
  }

  function summaryText() {
    const w60 = R.win(60), w3 = R.win(3);
    const L = ["[진료내역 정리] 기준일 " + fmtD(getRef()), "자료 기간: " + R.from + " ~ " + R.to, ""];
    const a = w60.filter((o) => o.inn > 0 || o.surg.length || o.out >= 7 || o.rx >= 30 || o.g.major);
    L.push("■ 최근 5년 고지 검토 대상 " + a.length + "건");
    a.forEach((o) => {
      const t = [];
      if (o.inn) t.push("입원 " + o.inn + "일");
      if (o.surg.length) t.push("수술·시술 " + o.surg.length + "건");
      if (o.out >= 7) t.push("통원 " + o.out + "회");
      if (o.rx >= 30) t.push("투약 " + o.rx + "일");
      if (o.g.major) t.push(o.g.major);
      L.push("· " + o.g.name + " (" + o.g.code + ") " + o.first + "~" + o.last + " — " + t.join(", "));
    });
    L.push("", "■ 최근 3개월 진료 " + w3.length + "건");
    w3.forEach((o) => L.push("· " + o.g.name + " (" + o.g.code + ") 통원 " + o.out + "회"));
    L.push("", "※ 건강보험 청구 자료 기준 정리입니다. 비급여·자동차보험·산재 진료는 포함되지 않으며, 고지 여부는 청약서 질문과 진료기록으로 최종 확인이 필요합니다.");
    return L.join("\n");
  }

  function copyText(t) {
    const ok = () => setStatus("정리 문구를 복사했어요.");
    const fb = () => {
      const a = document.createElement("textarea");
      a.value = t; a.style.cssText = "position:fixed;left:-9999px";
      document.body.appendChild(a); a.select();
      try { document.execCommand("copy"); ok(); } catch (e) { setStatus("복사하지 못했습니다."); }
      a.remove();
    };
    try { navigator.clipboard.writeText(t).then(ok, fb); } catch (e) { fb(); }
  }

  /* ================= 초기화 ================= */
  window.initMedicalAnalysisPage = function () {
    const root = $("hira-medical-analysis");
    if (!root || root.dataset.ready === "1") return;
    root.dataset.ready = "1";
    selectedFiles = []; BASIC = []; DETAIL = []; FILES = []; PASS = []; R = null;
    st.tab = "duty"; st.mode = "std"; st.n = 2; st.more = {}; st.vn = 60;

    const input = $("hma-files");
    if (!$("hma-base-date").value) $("hma-base-date").value = fmtD(new Date());

    /* v479 3단계: 1 고객 정보(이름·생년월일) → 2 PDF 한번에 → 3 기존 분석 */
    function goStep(n) {
      if ($("hma-step1")) $("hma-step1").hidden = n !== 1;
      if ($("hma-step2")) $("hma-step2").hidden = n !== 2;
      root.querySelectorAll(".hma-step").forEach((b) => b.classList.toggle("on", +b.dataset.hmaStep === n));
      if (n === 3 && $("hma-results")) $("hma-results").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    function birthPasses() {
      const b = ($("hma-birth") && $("hma-birth").value || "").replace(/\D/g, "");
      return /^\d{8}$/.test(b) ? [b, b.slice(2)] : [];
    }
    function checkInfo() {
      const name = ($("hma-customer").value || "").trim();
      const birthEl = $("hma-birth");
      if (birthEl) birthEl.value = birthEl.value.replace(/\D/g, "").slice(0, 8);
      const ok = name.length > 0 && birthPasses().length > 0;
      if ($("hma-to-upload")) $("hma-to-upload").disabled = !ok;
      if ($("hma-info-msg")) $("hma-info-msg").textContent = ok ? name + " 고객 · 생년월일로 PDF 비밀번호를 자동으로 풀게요." : "이름과 생년월일 8자리를 입력하면 다음 단계로 넘어갈 수 있어요.";
      if ($("hma-who")) $("hma-who").textContent = name ? name + " 고객의" : "";
      return ok;
    }
    root.querySelectorAll(".hma-step").forEach((b) => b.addEventListener("click", () => {
      const n = +b.dataset.hmaStep;
      if (n === 2 && !checkInfo()) { goStep(1); return; }
      if (n === 3 && !R) { goStep(selectedFiles.length ? 2 : 1); setStatus("PDF를 올리고 분석하면 3단계 결과가 떠요."); return; }
      goStep(n);
    }));
    if ($("hma-customer")) $("hma-customer").addEventListener("input", checkInfo);
    if ($("hma-birth")) $("hma-birth").addEventListener("input", checkInfo);
    if ($("hma-to-upload")) $("hma-to-upload").addEventListener("click", () => { if (checkInfo()) goStep(2); });
    if ($("hma-to-info")) $("hma-to-info").addEventListener("click", () => goStep(1));
    if ($("hma-kakao-copy")) $("hma-kakao-copy").addEventListener("click", () => copyText($("hma-kakao-text").value));
    checkInfo();

    function renderSelected() {
      const el = $("hma-file-list");
      el.innerHTML = selectedFiles.length ? selectedFiles.map((f) => '<div class="hma-file-row"><div class="hma-file-meta"><b>' + esc(f.name) + "</b><small>" + (f.size / 1048576).toFixed(2) + " MB</small></div></div>").join("") : '<p class="hma-empty">아직 선택된 파일이 없습니다.</p>';
      const warn = $("hma-miss-warn");
      if (warn) {
        const names = selectedFiles.map((f) => f.name).join(" ");
        const miss = [];
        if (selectedFiles.length && !/세부/.test(names)) miss.push("세부진료정보(수술 이력이 빠질 수 있어요)");
        if (selectedFiles.length && !/처방|조제/.test(names)) miss.push("처방조제정보");
        warn.hidden = !miss.length;
        warn.textContent = miss.length ? "파일명에 안 보이는 자료: " + miss.join(", ") + ". 빠진 파일만 추가로 끌어다 놓으면 돼요. 기본진료정보만 있어도 분석은 됩니다." : "";
      }
    }

    /* 드래그 앤 드롭 */
    const drop = root.querySelector(".hma-drop");
    const addFiles = (list) => {
      const pdfs = Array.from(list || []).filter((f) => /pdf$/i.test(f.name) || f.type === "application/pdf");
      if (!pdfs.length) { setStatus("PDF 파일만 올릴 수 있어요."); return; }
      pdfs.forEach((f) => { if (!selectedFiles.some((x) => x.name === f.name && x.size === f.size)) selectedFiles.push(f); });
      renderSelected();
      $("hma-results").hidden = true; R = null;
      setStatus(selectedFiles.length + "개 파일 선택됨. 「통합 분석 시작」을 눌러 주세요.");
    };
    ["dragenter", "dragover"].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add("ov"); }));
    ["dragleave", "dragend"].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove("ov"); }));
    drop.addEventListener("drop", (e) => {
      e.preventDefault(); drop.classList.remove("ov");
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });
    /* 업로드 칸 밖에 떨어뜨려도 브라우저가 PDF를 열어버리지 않게 막는다 */
    root.addEventListener("dragover", (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault(); });
    root.addEventListener("drop", (e) => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length && !e.defaultPrevented) { e.preventDefault(); addFiles(e.dataTransfer.files); } });

    input.addEventListener("change", () => {
      selectedFiles = Array.from(input.files || []).filter((f) => /pdf$/i.test(f.name) || f.type === "application/pdf");
      renderSelected();
      $("hma-results").hidden = true; R = null;
      setStatus(selectedFiles.length ? selectedFiles.length + "개 파일 선택됨. 「통합 분석 시작」을 눌러 주세요." : "");
    });

    $("hma-reset").addEventListener("click", () => {
      input.value = ""; selectedFiles = []; BASIC = []; DETAIL = []; FILES = []; PASS = []; R = null;
      renderSelected(); $("hma-results").hidden = true; setStatus(""); $("hma-customer").value = ""; if ($("hma-birth")) $("hma-birth").value = ""; checkInfo(); goStep(1);
    });

    root.querySelectorAll(".hma-tabs button").forEach((btn) => btn.addEventListener("click", () => {
      st.tab = btn.dataset.tab;
      root.querySelectorAll(".hma-tabs button").forEach((x) => x.classList.toggle("active", x === btn));
      root.querySelectorAll(".hma-panel").forEach((x) => x.classList.toggle("active", x.dataset.panel === btn.dataset.tab));
    }));

    $("hma-base-date").addEventListener("change", () => { if (BASIC.length) run(); });
    $("hma-print").addEventListener("click", printSheet);
    $("hma-copy").addEventListener("click", () => { if (R) copyText(summaryText()); });

    root.addEventListener("click", (e) => {
      if (!R) return;
      const pmBtn = e.target.closest("[data-pm]");
      if (pmBtn) {
        const q = new URLSearchParams({ type: pmBtn.dataset.pm, name: ($("hma-customer") && $("hma-customer").value.trim()) || "", ref: fmtD(getRef()), un: pmBtn.dataset.un === "1" ? "1" : "" });
        window.open("premium-compare.html?" + q.toString(), "_blank");
        return;
      }
      let t;
      if ((t = e.target.closest("[data-md]"))) { st.mode = t.dataset.md; $("hma-duty").innerHTML = dutyHtml(); return; }
      if ((t = e.target.closest("[data-n]"))) { st.n = +t.dataset.n; $("hma-duty").innerHTML = dutyHtml(); return; }
      if (e.target.id === "hma-vmore") { st.vn += 200; $("hma-vis").innerHTML = visitsHtml(); return; }
      if ((t = e.target.closest(".hma-qh"))) {
        const q = t.parentNode, id = q.getAttribute("data-q");
        st.more[id] = !st.more[id]; q.classList.toggle("on");
      }
    });

    $("hma-analyze").addEventListener("click", async () => {
      if (!selectedFiles.length) { setStatus("먼저 PDF를 선택해 주세요."); return; }
      const btn = $("hma-analyze");
      btn.disabled = true; BASIC = []; DETAIL = []; FILES = []; PASS = birthPasses(); $("hma-results").hidden = true;
      try {
        setStatus("PDF 읽을 준비를 하는 중…");
        const pdfjs = await getPdfJs();
        for (const f of selectedFiles) {
          try {
            const pages = await readPages(pdfjs, f);
            const o = smartParse(pages);
            const nm = { basic: "기본진료정보", detail: "세부진료정보", summary: "진료정보요약", rx: "처방조제정보" }[o.type] || "알 수 없는 양식";
            console.log("[심평원 분석]", f.name, "→", o.type || "(미인식)", o.rows.length + "행", "| 머리글:", HIRA.header(pages).slice(0, 80));
            if (o.type === "basic") BASIC = BASIC.concat(o.rows);
            else if (o.type === "detail") DETAIL = DETAIL.concat(o.rows);
            FILES.push({ n: f.name, t: nm, c: o.rows.length, ok: o.type === "basic" || o.type === "detail", sum: o.type === "summary" || o.type === "rx" });
          } catch (err) {
            console.error("[심평원 분석]", f.name, err);
            FILES.push({ n: f.name, t: err && err.name === "PasswordException" ? "비밀번호를 열지 못함" : "읽지 못함", c: 0, ok: false });
          }
        }
        run();
        if (R) goStep(3);
      } catch (err) {
        console.error("[심평원 분석]", err);
        setStatus("PDF를 읽는 부품을 불러오지 못했습니다. 새로고침 후 다시 해 주세요.");
      } finally { btn.disabled = false; }
    });

    renderSelected();
  };
})();