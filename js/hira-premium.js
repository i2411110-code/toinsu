/* 심평원 고지 결과 → 보험료 비교 (hira-premium.js)
   - 보험료는 "직접 보유·사용 권한이 있는 표(CSV / 엑셀 붙여넣기)"만 읽는다. 외부 사이트 수집·호출 없음.
   - 심평원 분석 쪽에서 넘겨받는 것: ctx.fit() = [[유형명, 해당건수, 자료부족여부], ...]
*/
(function () {
  "use strict";
  var KEY = "hmaPremiumV1";
  var TYPES = ["일반 심사", "3·2·5", "3·3·5", "3·5·5", "3·10·10(5)"];
  var S = { rows: [], src: "", at: "", birth: "", age: "", gender: "", showAll: false, cov: "", amt: "", ctx: null, el: null, msg: "", raw: null };

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var won = function (n) { return Number(n || 0).toLocaleString("ko-KR") + "원"; };

  /* ---------- 저장 (이 브라우저에만) ---------- */
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || "null");
      if (o && Array.isArray(o.rows)) { S.rows = o.rows; S.src = o.src || ""; S.at = o.at || ""; }
    } catch (e) { /* 저장소를 못 써도 동작 */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ rows: S.rows, src: S.src, at: S.at })); } catch (e) { S.msg = "이 브라우저에는 저장하지 못했습니다. 새로고침하면 다시 올려야 합니다."; }
  }

  /* ---------- 표 읽기 ---------- */
  function normType(s) {
    s = String(s || "").replace(/\s/g, "");
    if (/일반|표준/.test(s)) return "일반 심사";
    var m = /3\D+(\d+)\D+(\d+)/.exec(s);
    if (!m) return null;
    var n = +m[1];
    if (n === 10) return "3·10·10(5)";
    return [2, 3, 5].indexOf(n) >= 0 ? "3·" + n + "·5" : null;
  }
  function splitLine(line, d) {
    var out = [], cur = "", q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === d) { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }
  function parseTable(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (lines.length < 2) return { rows: [], err: "헤더 줄과 데이터 줄이 필요합니다." };
    var d = lines[0].indexOf("\t") >= 0 ? "\t" : ",";
    var head = splitLine(lines[0], d).map(function (h) { return h.replace(/\s/g, ""); });
    function col(names) { for (var i = 0; i < head.length; i++) if (names.indexOf(head[i]) >= 0) return i; return -1; }
    var ci = { co: col(["보험사", "회사"]), pr: col(["상품명", "상품"]), ty: col(["심사유형", "유형"]), ge: col(["성별"]), ag: col(["나이", "보험나이"]), pm: col(["월보험료", "보험료"]), nt: col(["비고", "특약", "보장요약"]), cv: col(["담보", "담보명", "보장"]), am: col(["가입금액", "가입금", "보장금액"]) };
    if (ci.co < 0 || ci.pr < 0 || ci.ty < 0 || ci.pm < 0) return { rows: [], err: "필수 열(보험사 · 상품명 · 심사유형 · 월보험료)을 찾지 못했습니다." };
    var rows = [], bad = 0;
    lines.slice(1).forEach(function (l) {
      var c = splitLine(l, d), t = normType(c[ci.ty]), p = parseInt(String(c[ci.pm] || "").replace(/[^\d]/g, ""), 10);
      if (!t || !p) { bad++; return; }
      var g = ci.ge >= 0 ? String(c[ci.ge] || "") : "", a = ci.ag >= 0 ? parseInt(c[ci.ag], 10) : NaN;
      rows.push({
        co: (c[ci.co] || "").trim(), pr: (c[ci.pr] || "").trim(), type: t, p: p,
        g: /남|^m/i.test(g) ? "M" : /여|^f/i.test(g) ? "F" : "",
        age: isNaN(a) ? null : a, nt: ci.nt >= 0 ? (c[ci.nt] || "").trim() : "", cv: ci.cv >= 0 ? (c[ci.cv] || "").trim() : "", am: ci.am >= 0 ? parseInt(String(c[ci.am] || "").replace(/[^\d]/g, ""), 10) || null : null
      });
    });
    return { rows: rows, bad: bad };
  }

  /* ---------- 수집 결과(JSONL / JSON / 영문 헤더 CSV) 읽기 + 열 매칭 ---------- */
  var FIELDS = [["co", "보험사"], ["pr", "상품명"], ["ty", "심사유형"], ["ge", "성별"], ["ag", "나이"], ["pm", "월보험료"]];
  function flat(o, pre, out) {
    Object.keys(o || {}).forEach(function (k) {
      var v = o[k];
      if (Array.isArray(v)) return;
      if (v && typeof v === "object") flat(v, pre + k + ".", out);
      else out[pre + k] = v;
    });
    return out;
  }
  function parseRaw(text) {
    text = String(text || "").replace(/^\uFEFF/, "").trim();
    var objs = [];
    try {
      if (text[0] === "[") objs = JSON.parse(text);
      else if (text[0] === "{") objs = text.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return JSON.parse(l); });
      else {
        var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); }), d = lines[0].indexOf("\t") >= 0 ? "\t" : ",";
        var head = splitLine(lines[0], d);
        objs = lines.slice(1).map(function (l) { var c = splitLine(l, d), o = {}; head.forEach(function (h, i) { o[h.trim()] = c[i]; }); return o; });
      }
    } catch (e) { return []; }
    return objs.map(function (o) { return flat(o, "", {}); });
  }
  function guessMap(keys) {
    function pick(res) { for (var i = 0; i < res.length; i++) for (var j = 0; j < keys.length; j++) if (res[i].test(keys[j])) return keys[j]; return ""; }
    return {
      co: pick([/company_name/i, /company/i, /insur.*name/i]), pr: pick([/product_name/i, /product/i]),
      ty: pick([/plan_type_name/i, /type_name/i, /plan_type/i]), ge: pick([/^gender$/i, /gender|sex/i]),
      ag: pick([/^age$/i, /age/i]), pm: pick([/total_premium/i, /^premium$/i, /premium/i])
    };
  }
  function convertRaw() {
    var R = S.raw, m = R.map, rows = [], bad = 0, unk = {};
    R.objs.forEach(function (o) {
      var t = normType(o[m.ty]), p = parseInt(String(o[m.pm] == null ? "" : o[m.pm]).replace(/[^\d]/g, ""), 10);
      if (!t || !p) { bad++; if (!t && o[m.ty] != null) unk[o[m.ty]] = 1; return; }
      var g = String(o[m.ge] == null ? "" : o[m.ge]), a = parseInt(o[m.ag], 10);
      rows.push({ co: String(o[m.co] || "").trim(), pr: String(o[m.pr] || "").trim(), type: t, p: p, g: /남|^m|^1$/i.test(g) ? "M" : /여|^f|^2$/i.test(g) ? "F" : "", age: isNaN(a) ? null : a, nt: "" });
    });
    var u = Object.keys(unk).slice(0, 8);
    if (!rows.length) { S.msg = "심사유형으로 인식된 행이 없습니다." + (u.length ? " 유형 열 값: " + u.join(" / ") : " 열 매칭을 확인해 주세요."); return false; }
    S.rows = rows; S.src = R.src; S.at = new Date().toISOString().slice(0, 10); S.raw = null;
    S.msg = rows.length + "행을 불러왔습니다." + (bad ? " (유형·보험료를 읽지 못한 " + bad + "행 제외" + (u.length ? ": " + u.join(" / ") : "") + ")" : "");
    save();
    return true;
  }
  function mapHtml() {
    var R = S.raw, opts = function (sel) { return '<option value="">(없음)</option>' + R.keys.map(function (k) { return '<option value="' + esc(k) + '"' + (k === sel ? " selected" : "") + ">" + esc(k) + "</option>"; }).join(""); };
    return '<div class="row" style="background:#F8FAFC;border-radius:10px;padding:10px">' + FIELDS.map(function (f) { return "<label>" + f[1] + '<select data-hmp="map:' + f[0] + '">' + opts(R.map[f[0]]) + "</select></label>"; }).join("") +
      '<button type="button" class="p" data-hmp="mapok">이 열로 불러오기</button></div><p>' + R.objs.length.toLocaleString("ko-KR") + "행을 읽었습니다. 열 이름은 자동으로 짐작한 값이니 맞는지 확인해 주세요. 심사유형 열의 값에 3·5·5 / 일반 같은 표기가 들어 있어야 합니다.</p>";
  }

  function apply(text, src) {
    var r = /^\s*[\[{]/.test(text) ? { err: "raw" } : parseTable(text);
    if (r.err) {
      var objs = parseRaw(text), keys = objs.length ? Object.keys(objs[0]) : [];
      if (objs.length && keys.length > 2) { S.raw = { objs: objs, keys: keys, map: guessMap(keys), src: src }; S.msg = "수집 결과 형식으로 읽었습니다. 열 매칭을 확인하고 불러오세요."; return true; }
      S.msg = r.err === "raw" ? "JSON을 읽지 못했습니다." : r.err; return false;
    }
    if (!r.rows.length) { S.msg = "읽을 수 있는 행이 없습니다. 심사유형·월보험료 칸을 확인해 주세요."; return false; }
    S.rows = r.rows; S.src = src; S.at = new Date().toISOString().slice(0, 10);
    S.msg = r.rows.length + "행을 불러왔습니다." + (r.bad ? " (읽지 못한 " + r.bad + "행 제외)" : "");
    save();
    return true;
  }

  /* ---------- 보험나이 (6개월 초과 시 +1) ---------- */
  function insAge(birth, ref) {
    var b = new Date(birth + "T00:00:00");
    if (isNaN(b)) return "";
    var y = ref.getFullYear() - b.getFullYear(), ann = new Date(b.getFullYear() + y, b.getMonth(), b.getDate());
    if (ann > ref) { y--; ann = new Date(b.getFullYear() + y, b.getMonth(), b.getDate()); }
    var half = new Date(ann.getTime()); half.setMonth(half.getMonth() + 6);
    return ref > half ? y + 1 : y;
  }

  /* ---------- 화면 ---------- */
  var CSS = ".hmp{margin-top:16px;background:#fff;border:1px solid #E2E8F0;border-radius:14px;padding:18px}.hmp h3{margin:0 0 4px;font-size:16px}.hmp small{color:#8B95A1;font-weight:500}.hmp p{margin:6px 0;color:#6B7684;font-size:12.5px;line-height:1.6}.hmp .row{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:10px 0}.hmp label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:#6B7684}.hmp input,.hmp select,.hmp textarea{border:1px solid #D1D6DB;border-radius:8px;padding:8px 10px;font:inherit;font-size:13px}.hmp textarea{width:100%;min-height:90px;box-sizing:border-box}.hmp button{border:0;border-radius:8px;padding:9px 13px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;background:#F2F4F6;color:#333D4B}.hmp button.p{background:#3182F6;color:#fff}.hmp .tg{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.hmp .tg span{padding:5px 10px;border-radius:999px;font-size:12px;font-weight:600}.hmp .ok{background:#ECFDF3;color:#15803D}.hmp .no{background:#FEF3F2;color:#B42318}.hmp .un{background:#F2F4F6;color:#6B7684}.hmp table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}.hmp th,.hmp td{border-bottom:1px solid #EEF1F4;padding:8px 6px;text-align:left;vertical-align:top}.hmp th{color:#6B7684;font-weight:600}.hmp td.n{text-align:right;white-space:nowrap}.hmp tr.min td{background:#F0F6FF}.hmp tr.dim td{color:#A0A8B1}.hmp .gh{margin:14px 0 2px;font-weight:700;font-size:13.5px}.hmp .msg{color:#3182F6;font-size:12.5px;margin:6px 0}.hmp .wrap{overflow-x:auto}.hmp details{margin-top:10px}.hmp summary{cursor:pointer;font-size:12.5px;font-weight:600;color:#3182F6}";

  function render() {
    var el = S.el, ctx = S.ctx;
    if (!el || !ctx) return;
    if (!document.getElementById("hmp-css")) { var st = document.createElement("style"); st.id = "hmp-css"; st.textContent = CSS; document.head.appendChild(st); }
    var fit = ctx.fit(), state = {};
    fit.forEach(function (f) { state[f[0]] = f[1] ? "no" : f[2] ? "un" : "ok"; });
    var age = parseInt(S.age, 10) || 0;
    var only = ctx.only || "", types = only ? [only] : TYPES;
    var h = '<div class="hmp"><h3>' + (only ? esc(only) + " 보험료 비교" : "보험료 비교") + ' <small>' + (only ? (ctx.name ? esc(ctx.name) + " 고객 · " : "") + (state[only] === "un" ? "자료 부족 — 고지 직접 확인 필요" : "고지 질문에 해당 진료 없음") : "고지 결과에서 가입 검토가 가능한 유형만") + "</small></h3>";
    h += '<div class="tg">' + types.map(function (t) { var s = state[t] || "un"; return '<span class="' + s + '">' + (s === "ok" ? "✓ " : s === "no" ? "✕ " : "? ") + esc(t) + "</span>"; }).join("") + "</div>";
    h += '<div class="row"><label>생년월일<input type="date" data-hmp="birth" value="' + esc(S.birth) + '"></label>' +
      '<label>보험나이<input type="number" data-hmp="age" min="0" max="120" style="width:80px" value="' + esc(S.age) + '"></label>' +
      '<label>성별<select data-hmp="gender"><option value="">선택</option><option value="M"' + (S.gender === "M" ? " selected" : "") + '>남</option><option value="F"' + (S.gender === "F" ? " selected" : "") + ">여</option></select></label>" +
      (only ? "" : '<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-hmp="all"' + (S.showAll ? " checked" : "") + '> 해당 안 되는 유형도 보기</label>') + "</div>";
    var covs = [...new Set(S.rows.map(function (r) { return r.cv; }).filter(Boolean))];
    var amts = [...new Set(S.rows.filter(function (r) { return !S.cov || r.cv === S.cov; }).map(function (r) { return r.am; }).filter(Boolean))].sort(function (a, b) { return a - b; });
    if (!covs.length) h += '<div class="row"><label>담보<input type="text" data-hmp="covtext" placeholder="예) 일반암 진단비" value="' + esc(S.cov) + '"></label><label>가입금액(원)<input type="number" data-hmp="amttext" placeholder="예) 30000000" value="' + esc(S.amt) + '"></label></div><div class="msg">보험료 표에 담보·가입금액 열이 있으면 이 값으로 걸러서 비교하고 복합 설계 순위가 나와요. 아래 양식에 열이 들어 있어요.</div>';
    if (covs.length) h += '<div class="row"><label>담보<select data-hmp="cov"><option value="">전체</option>' + covs.map(function (c) { return '<option value="' + esc(c) + '"' + (S.cov === c ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select></label>" +
      '<label>가입금액<select data-hmp="amt"><option value="">전체</option>' + amts.map(function (a) { return '<option value="' + a + '"' + (String(S.amt) === String(a) ? " selected" : "") + ">" + a.toLocaleString("ko-KR") + "원</option>"; }).join("") + "</select></label></div>";
    if (S.msg) h += '<div class="msg">' + esc(S.msg) + "</div>";
    if (S.raw) h += mapHtml();

    if (!S.rows.length) {
      h += "<p>비교할 보험료 표가 아직 없습니다. 아래에서 표를 올려 주세요.</p>";
    } else if (!age || !S.gender) {
      h += "<p>생년월일(또는 보험나이)과 성별을 넣으면 비교표가 나옵니다.</p>";
    } else {
      var m = S.rows.filter(function (r) {
        return (r.age == null || r.age === age) && (!r.g || r.g === S.gender) && (S.showAll || state[r.type] !== "no") && (!S.cov || r.cv === S.cov) && (!S.amt || String(r.am) === String(S.amt));
      });
      if (!m.length) h += "<p>이 조건(보험나이 " + age + "세 · " + (S.gender === "M" ? "남" : "여") + ")에 맞는 보험료 행이 없습니다.</p>";
      types.forEach(function (t) {
        var g = m.filter(function (r) { return r.type === t; }).sort(function (a, b) { return a.p - b.p; });
        if (!g.length) return;
        var s = state[t] || "un", min = g[0].p, max = g[g.length - 1].p;
        h += '<div class="gh">' + esc(t) + ' <small>' + (s === "ok" ? "해당 진료 없음" : s === "no" ? "고지 질문에 해당 진료 있음" : "자료 부족 — 직접 확인") + "</small></div>";
        h += '<div class="wrap"><table><thead><tr><th>#</th><th>보험사 / 상품</th><th class="n">월 보험료</th><th class="n">최저 대비</th><th>비고</th></tr></thead><tbody>' +
          g.map(function (r, i) { var badge = g.length > 1 && i === 0 ? ' <span style="background:#16A34A;color:#fff;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800">가장 쌈</span>' : g.length > 1 && i === g.length - 1 ? ' <span style="background:#DC2626;color:#fff;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800">가장 비쌈</span>' : ""; return '<tr class="' + (s === "no" ? "dim" : i === 0 ? "min" : "") + '"' + (g.length > 1 && i === g.length - 1 ? ' style="background:#FEF2F2"' : "") + '><td>' + (i + 1) + "</td><td><b>" + esc(r.co) + "</b>" + badge + "<br>" + esc(r.pr) + (r.cv ? "<br>" + esc(r.cv) + (r.am ? " " + r.am.toLocaleString("ko-KR") + "원" : "") : "") + '</td><td class="n"><b>' + won(r.p) + '</b></td><td class="n">' + (i ? "+" + won(r.p - min) : "최저") + "</td><td>" + esc(r.nt) + "</td></tr>"; }).join("") + "</tbody></table></div>";
      });
      var comboCovs = [...new Set(m.map(function (r) { return r.cv; }).filter(Boolean))];
      if (comboCovs.length >= 2) {
        var best = {};
        m.forEach(function (r) { if (!r.cv) return; var k = r.cv + "|" + r.co; if (!best[k] || r.p < best[k].p) best[k] = r; });
        var byCov = comboCovs.map(function (c) { return Object.values(best).filter(function (r) { return r.cv === c; }).sort(function (a, b) { return a.p - b.p; }).slice(0, 4); });
        var combos = [];
        (function walk(i, pick, total) {
          if (i === byCov.length) { combos.push({ pick: pick.slice(), total: total }); return; }
          byCov[i].forEach(function (r) { pick.push(r); walk(i + 1, pick, total + r.p); pick.pop(); });
        })(0, [], 0);
        combos.sort(function (a, b) { return a.total - b.total; });
        var seen = {}, top = [];
        combos.forEach(function (c) { var k = c.pick.map(function (r) { return r.co; }).sort().join("+") + "|" + c.total; if (!seen[k] && top.length < 5) { seen[k] = 1; top.push(c); } });
        if (top.length) h += '<div class="gh">복합 설계 순위 <small>담보를 나눠 가입할 때 총액이 싼 순서</small></div><div class="wrap"><table><thead><tr><th>#</th><th>조합</th><th class="n">월 총액</th></tr></thead><tbody>' +
          top.map(function (c, i) { return "<tr" + (i === 0 ? ' class="min"' : "") + "><td>" + (i + 1) + "</td><td>" + c.pick.map(function (r) { return esc(r.co) + " " + esc(r.cv); }).join(" + ") + '</td><td class="n"><b>' + won(c.total) + "</b></td></tr>"; }).join("") + "</tbody></table></div>";
      }
      if (m.length) h += '<div class="row"><button type="button" data-hmp="copy">비교 문구 복사</button></div>';
    }

    h += "<p>보험료 기준: " + (S.src ? esc(S.src) + (S.at ? " · " + esc(S.at) + " 등록" : "") : "없음") + ". 고지 판정은 참고용이며 실제 가입 가능 여부는 상품별 청약서와 보험사 심사로 확인하세요.</p>";
    h += '<details' + (S.rows.length ? "" : " open") + "><summary>보험료 표 올리기 · 바꾸기</summary>" +
      "<p>필수 열: 보험사, 상품명, 심사유형(일반 / 3·2·5 / 3·3·5 / 3·5·5 / 3·10·10), 월보험료. 선택 열: 성별(남/여), 나이, 담보, 가입금액, 비고. 엑셀에서 복사해 붙여 넣거나 CSV를 올리면 됩니다. 수집기가 만든 product_insur_premiums.jsonl(또는 .csv)도 올릴 수 있습니다. 직접 보유하거나 사용 권한이 있는 자료만 올려 주세요.</p>" +
      '<div class="row"><input type="file" accept=".csv,.tsv,.txt,.json,.jsonl" data-hmp="file"><button type="button" data-hmp="sample">양식 내려받기</button></div>' +
      '<textarea data-hmp="paste" placeholder="엑셀에서 헤더 줄부터 복사해 붙여 넣기"></textarea>' +
      '<div class="row"><button type="button" class="p" data-hmp="load">붙여넣은 표 적용</button>' + (S.rows.length ? '<button type="button" data-hmp="clear">저장된 표 지우기</button>' : "") + "</div></details></div>";
    el.innerHTML = h;
  }

  function copySummary() {
    var fit = S.ctx.fit(), state = {}, age = parseInt(S.age, 10) || 0;
    fit.forEach(function (f) { state[f[0]] = f[1] ? "no" : f[2] ? "un" : "ok"; });
    var L = ["[보험료 비교] 보험나이 " + age + "세 · " + (S.gender === "M" ? "남" : "여")];
    (S.ctx.only ? [S.ctx.only] : TYPES).forEach(function (t) {
      if (state[t] === "no") return;
      var g = S.rows.filter(function (r) { return r.type === t && (r.age == null || r.age === age) && (!r.g || r.g === S.gender); }).sort(function (a, b) { return a.p - b.p; });
      if (!g.length) return;
      L.push("", "■ " + t + (state[t] === "un" ? " (자료 부족, 확인 필요)" : ""));
      g.slice(0, 5).forEach(function (r, i) { L.push((i + 1) + ". " + r.co + " " + r.pr + " — 월 " + won(r.p)); });
    });
    L.push("", "※ 고지 판정은 참고용이며 실제 가입 가능 여부는 보험사 심사로 확인합니다.");
    var t = L.join("\n");
    function done() { S.msg = "비교 문구를 복사했어요."; render(); }
    try { navigator.clipboard.writeText(t).then(done, function () { S.msg = "복사하지 못했습니다."; render(); }); } catch (e) { S.msg = "복사하지 못했습니다."; render(); }
  }

  function readFile(f) {
    function go(enc, retry) {
      var rd = new FileReader();
      rd.onload = function () {
        var t = String(rd.result || "");
        if (retry && t.indexOf("\uFFFD") >= 0) { go("euc-kr", false); return; } /* 엑셀 CSV(CP949) 대응 */
        apply(t, f.name); render();
      };
      rd.readAsText(f, enc);
    }
    go("utf-8", true);
  }

  function bind(el) {
    if (el.dataset.hmpBound) return;
    el.dataset.hmpBound = "1";
    el.addEventListener("change", function (e) {
      var k = e.target.getAttribute && e.target.getAttribute("data-hmp");
      if (!k) return;
      if (k === "birth") { S.birth = e.target.value; var a = insAge(S.birth, S.ctx.ref()); if (a !== "") S.age = String(a); render(); }
      else if (k === "age") { S.age = e.target.value; render(); }
      else if (k === "gender") { S.gender = e.target.value; render(); }
      else if (k === "all") { S.showAll = e.target.checked; render(); }
      else if (k === "cov") { S.cov = e.target.value; S.amt = ""; render(); }
      else if (k === "amt") { S.amt = e.target.value; render(); }
      else if (k === "covtext") { S.cov = e.target.value.trim(); render(); }
      else if (k === "amttext") { S.amt = e.target.value; render(); }
      else if (k.indexOf("map:") === 0 && S.raw) { S.raw.map[k.slice(4)] = e.target.value; }
      else if (k === "file" && e.target.files && e.target.files[0]) readFile(e.target.files[0]);
    });
    el.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-hmp]");
      if (!b) return;
      var k = b.getAttribute("data-hmp");
      if (k === "mapok") { convertRaw(); render(); }
      else if (k === "load") { var ta = el.querySelector("textarea"); apply(ta ? ta.value : "", "붙여넣은 표"); render(); }
      else if (k === "clear") { S.rows = []; S.src = ""; S.at = ""; S.msg = "저장된 표를 지웠습니다."; save(); render(); }
      else if (k === "copy") copySummary();
      else if (k === "sample") {
        var csv = "\uFEFF보험사,상품명,심사유형,성별,나이,담보,가입금액,월보험료,비고\nOO생명,예시상품 A,3·5·5,남,45,일반암 진단비,30000000,52000,예시 행입니다\nOO생명,예시상품 A,일반 심사,남,45,일반암 진단비,30000000,38000,예시 행입니다\n";
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        a.download = "보험료_양식.csv"; document.body.appendChild(a); a.click(); a.remove();
      }
    });
  }

  /* ctx = { fit: () => [[유형, 건수, 자료부족], ...], ref: () => Date } */
  window.HMAPremium = {
    mount: function (el, ctx) {
      if (!S.rows.length) load();
      S.el = el; S.ctx = ctx;
      if (ctx.init && !S.age) {
        if (ctx.init.birth) { S.birth = ctx.init.birth; var a0 = insAge(S.birth, ctx.ref()); if (a0 !== "") S.age = String(a0); }
        if (ctx.init.gender) S.gender = ctx.init.gender;
      }
      bind(el);
      render();
    }
  };
})();