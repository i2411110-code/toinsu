/* 가온 포털 · 업무 도구 (바닐라 JS, 빌드·설치 없음)
 * 사용: <script src="work-tools.js"></script> 후
 *   - 메뉴 버튼에 data-work-tools 속성을 붙이면 클릭 시 창이 열립니다 (예: data-work-tools="qr" 는 QR 도구 바로 열기)
 *   - 또는 WorkTools.open() / WorkTools.open('image-merge')
 * 모든 처리는 브라우저 안에서만 이뤄지고 파일은 서버로 올라가지 않습니다. */
(() => {
const CDN = {
  pdflib: ['https://cdn.jsdelivr.net/npm/pdf-lib-plus-encrypt@1.1.1/dist/pdf-lib.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'],
  pdfjs: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs',
  worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs',
  qr: 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'
};
const CSS = `
.wt-ov{position:fixed;inset:0;z-index:9999;background:rgba(25,31,40,.5);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Pretendard,-apple-system,'Malgun Gothic',sans-serif}
.wt-ov *{box-sizing:border-box}.wt-ov :focus-visible{outline:2px solid #2563EB;outline-offset:2px}
.wt-box{background:#fff;border-radius:20px;width:min(960px,100%);height:min(720px,100%);display:flex;flex-direction:column;overflow:hidden;color:#191F28}
.wt-hd{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid #E5E8EB;font-size:18px;font-weight:700}
.wt-x{border:0;background:#F2F4F6;border-radius:10px;width:36px;height:36px;font-size:16px;cursor:pointer;color:#4E5968}
.wt-bd{flex:1;min-height:0;display:flex}
.wt-nav{width:220px;flex:none;overflow:auto;padding:8px 12px 16px;border-right:1px solid #E5E8EB;background:#F9FAFB}
.wt-nav h4{margin:16px 8px 6px;font-size:12px;color:#8B95A1;font-weight:600}
.wt-tab{display:block;width:100%;text-align:left;border:0;background:none;padding:10px 12px;border-radius:10px;font:inherit;font-size:14px;color:#333D4B;cursor:pointer}
.wt-tab:hover{background:#F2F4F6}.wt-tab[aria-current=true]{background:#E8F3FF;color:#2563EB;font-weight:700}
.wt-main{flex:1;min-width:0;overflow:auto;padding:24px}
.wt-main h2{margin:0 0 4px;font-size:20px}.wt-sub{margin:0 0 18px;color:#8B95A1;font-size:14px}
.wt-drop{border:2px dashed #CBD0D6;border-radius:14px;padding:26px 16px;text-align:center;cursor:pointer;background:#fff}
.wt-drop.on,.wt-drop:hover{border-color:#2563EB;background:#F2F8FF}
.wt-drop b{display:block;font-size:15px;margin-bottom:4px}.wt-drop span{font-size:13px;color:#8B95A1}.wt-hid{display:none}
.wt-list{list-style:none;margin:12px 0;padding:0}
.wt-list li{display:flex;align-items:center;gap:6px;padding:8px 10px;border:1px solid #E5E8EB;border-radius:10px;margin-bottom:6px;font-size:14px}
.wt-list li span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wt-ic{border:0;background:#F2F4F6;border-radius:8px;width:30px;height:30px;cursor:pointer;color:#4E5968}
.wt-f{display:block;margin:14px 0 0}.wt-f>span{display:block;font-size:13px;color:#4E5968;margin-bottom:6px;font-weight:600}
.wt-in{width:100%;max-width:420px;padding:11px 12px;border:1px solid #D1D6DB;border-radius:10px;font:inherit;font-size:14px;background:#fff}
.wt-btn{margin:18px 8px 0 0;border:0;border-radius:12px;padding:12px 20px;font:inherit;font-size:15px;font-weight:700;background:#2563EB;color:#fff;cursor:pointer}
.wt-btn.sub{background:#F2F4F6;color:#4E5968}.wt-btn:disabled{opacity:.5;cursor:default}
.wt-note{min-height:22px;margin:12px 0 0;font-size:14px;color:#4E5968}.wt-note.bad{color:#F04452}
.wt-cv{display:block;max-width:100%;margin:12px 0 0;border:1px solid #E5E8EB;border-radius:10px;cursor:crosshair;touch-action:none}
.wt-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.wt-chip{padding:8px 12px;border-radius:999px;background:#E8F3FF;color:#2563EB;font-size:13px;font-weight:600;text-decoration:none}
.wt-qr{display:block;width:100%;max-width:240px;margin-top:14px;border:1px solid #E5E8EB;border-radius:10px}
@media(max-width:700px){.wt-ov{padding:0}.wt-box{border-radius:0;height:100%}.wt-bd{flex-direction:column}
.wt-nav{width:auto;display:flex;gap:6px;overflow-x:auto;padding:8px 12px;border-right:0;border-bottom:1px solid #E5E8EB}
.wt-nav h4{display:none}.wt-tab{width:auto;white-space:nowrap;background:#F2F4F6;border-radius:999px}.wt-main{padding:18px 16px}}`;

/* ---------- 공통 도우미 ---------- */
const el = (t, a = {}, ...k) => {
  const e = document.createElement(t);
  for (const [x, v] of Object.entries(a)) x === 'class' ? e.className = v : x.startsWith('on') ? e.addEventListener(x.slice(2), v) : e.setAttribute(x, v);
  e.append(...k); return e;
};
const loaded = {};
const js = u => loaded[u] || (loaded[u] = new Promise((ok, no) => {
  const s = el('script', { src: u }); s.onload = ok;
  s.onerror = () => { delete loaded[u]; no(Error('라이브러리를 불러오지 못했습니다 인터넷 연결을 확인해 주세요')); };
  document.head.append(s);
}));
const getPdfLib = async () => { if (!window.PDFLib) await js(CDN.pdflib[1]); return PDFLib; };
/* 암호 설정은 포크판이 필요합니다. 포털이 이미 불러온 pdf-lib(claim.js 등)는 건드리지 않고 따로 불러옵니다. */
let encLib = null;
const getEncLib = async () => {
  if (encLib) return encLib;
  const prev = window.PDFLib;
  if (prev && prev.PDFDocument && prev.PDFDocument.prototype.encrypt) return encLib = prev;
  try { await js(CDN.pdflib[0]); encLib = window.PDFLib; } finally { window.PDFLib = prev; }
  return encLib;
};
let pdfJsPromise = null;
const getPdfJs = async () => { if (!pdfJsPromise) pdfJsPromise = import(CDN.pdfjs).catch(e => { pdfJsPromise = null; throw e; }); const lib = await pdfJsPromise; lib.GlobalWorkerOptions.workerSrc = CDN.worker; return lib; };
const save = (b, n) => { const u = URL.createObjectURL(b); el('a', { href: u, download: n }).click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); };
const toBlob = (c, t = 'image/png', q = .92) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('이미지를 저장하지 못했습니다')), t, q));
const pdfBlob = async d => new Blob([await d.save()], { type: 'application/pdf' });
const bn = f => f.name.replace(/\.[^.]+$/, '');
const readImg = async f => {
  if (f.size > 15e6) throw Error('이미지는 한 장당 15MB 이하로 선택해 주세요');
  const u = URL.createObjectURL(f);
  try { const i = new Image(); i.src = u; await i.decode(); if (i.width * i.height > 25e6) throw Error('이미지는 2,500만 화소 이하로 선택해 주세요'); return i; }
  catch (e) { throw e instanceof Error && e.message.includes('이미지는') ? e : Error('이미지를 열지 못했습니다 JPG·PNG·WebP만 지원합니다'); }
  finally { URL.revokeObjectURL(u); }
};
const canvas = (w, h) => { const c = el('canvas'); c.width = w; c.height = h; return c; };
const whiteCanvas = (w, h) => { const c = canvas(w, h), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); return c; };
const range = (s, n) => {
  const out = new Set();
  for (const p of s.split(',').map(x => x.trim()).filter(Boolean)) {
    const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) throw Error('페이지 범위를 확인해 주세요 예: 1,3-5');
    let a = +m[1], b = +(m[2] || m[1]); if (a > b) [a, b] = [b, a];
    if (a < 1 || b > n) throw Error(`페이지는 1~${n} 사이로 입력해 주세요`);
    for (let i = a; i <= b; i++) out.add(i - 1);
  }
  if (!out.size) throw Error('페이지 범위를 입력해 주세요');
  return [...out].sort((x, y) => x - y);
};
const status = () => { const n = el('p', { class: 'wt-note', role: 'status' }); return [n, (t, bad) => { n.textContent = t; n.className = 'wt-note' + (bad ? ' bad' : ''); }]; };
const field = (l, i) => el('label', { class: 'wt-f' }, el('span', {}, l), i);
const act = (label, fn, say) => el('button', {
  class: 'wt-btn', type: 'button',
  onclick: async e => { const b = e.currentTarget; b.disabled = true; say('처리 중입니다…'); try { await fn(); } catch (x) { say(x.message || '처리하지 못했습니다', 1); } finally { b.disabled = false; } }
}, label);
const picker = (accept, multiple, onFiles, hint) => {
  const i = el('input', { type: 'file', accept, class: 'wt-hid' }); if (multiple) i.multiple = true;
  i.onclick = e => e.stopPropagation();
  i.onchange = () => { if (i.files.length) onFiles([...i.files]); i.value = ''; };
  const z = el('div', { class: 'wt-drop', tabindex: '0', role: 'button' }, el('b', {}, '파일을 여기에 놓거나 선택하세요'), el('span', {}, hint), i);
  z.onclick = () => i.click();
  z.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); i.click(); } };
  z.ondragover = e => { e.preventDefault(); z.classList.add('on'); };
  z.ondragleave = () => z.classList.remove('on');
  z.ondrop = e => { e.preventDefault(); z.classList.remove('on'); const f = [...e.dataTransfer.files]; if (f.length) onFiles(multiple ? f : f.slice(0, 1)); };
  return z;
};

/* ---------- 이미지 여러 장 → 합치기 / PDF (순서 변경 목록 공유) ---------- */
function listTool(p, { max, btn, opts = [], run }) {
  let files = []; const [n, say] = status(), list = el('ul', { class: 'wt-list' });
  const mv = (i, d) => { const j = i + d; if (j < 0 || j >= files.length) return; [files[i], files[j]] = [files[j], files[i]]; draw(); };
  const draw = () => list.replaceChildren(...files.map((f, i) => el('li', {}, el('span', {}, `${i + 1}. ${f.name}`),
    el('button', { class: 'wt-ic', type: 'button', title: '위로', onclick: () => mv(i, -1) }, '↑'),
    el('button', { class: 'wt-ic', type: 'button', title: '아래로', onclick: () => mv(i, 1) }, '↓'),
    el('button', { class: 'wt-ic', type: 'button', title: '삭제', onclick: () => { files.splice(i, 1); draw(); } }, '✕'))));
  p.append(picker('image/jpeg,image/png,image/webp', true, fs => { files = [...files, ...fs].slice(0, max); draw(); say(''); }, `JPG·PNG·WebP · 최대 ${max}장 · 한 장당 15MB`),
    list, ...opts, act(btn, () => { if (!files.length) throw Error('이미지를 선택해 주세요'); return run(files, say); }, say), n);
}
function merge(p) {
  const W = el('select', { class: 'wt-in' }, ...[720, 1080, 1440].map(v => el('option', { value: v }, v + 'px'))); W.value = 1080;
  listTool(p, {
    max: 30, btn: '하나로 합쳐 저장', opts: [field('합친 이미지 가로 크기', W)],
    run: async (files, say) => {
      const w = +W.value, imgs = []; let h = 0;
      for (const f of files) { const i = await readImg(f); imgs.push(i); h += Math.round(i.height * w / i.width); if (h > 24000 || h * w > 3e7) throw Error('합친 이미지가 너무 큽니다 가로 크기나 장수를 줄여 주세요'); }
      const c = whiteCanvas(w, h), x = c.getContext('2d'); let y = 0;
      for (const i of imgs) { const ih = Math.round(i.height * w / i.width); x.drawImage(i, 0, y, w, ih); y += ih; }
      save(await toBlob(c), '이미지합치기.png'); say('저장했습니다');
    }
  });
}
function imagesToPdf(p) {
  listTool(p, {
    max: 30, btn: 'PDF로 저장',
    run: async (files, say) => {
      const { PDFDocument: D } = await getPdfLib(), d = await D.create();
      for (const [k, f] of files.entries()) {
        say(`${k + 1} / ${files.length} 이미지 처리 중`);
        const i = await readImg(f), r = Math.min(1, 2400 / Math.max(i.width, i.height)), c = whiteCanvas(Math.round(i.width * r), Math.round(i.height * r));
        c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
        const m = await d.embedJpg(await (await toBlob(c, 'image/jpeg', .9)).arrayBuffer()), h = 595.28 * m.height / m.width;
        d.addPage([595.28, h]).drawImage(m, { x: 0, y: 0, width: 595.28, height: h });
      }
      save(await pdfBlob(d), bn(files[0]) + '.pdf'); say('PDF로 저장했습니다');
    }
  });
}

/* ---------- 영역을 드래그하는 이미지 도구: 자르기 · 모자이크/블러 · 마스킹 ---------- */
function region(p, first) {
  let mode = first, img = null, rects = [], drag = null, name = '이미지'; const [n, say] = status();
  const cv = el('canvas', { class: 'wt-cv' }), S = el('input', { type: 'range', min: 4, max: 60, value: 16, class: 'wt-in' });
  const fx = (x, r) => {
    const s = +S.value;
    if (mode === 'mask') { x.fillStyle = '#000'; x.fillRect(r.x, r.y, r.w, r.h); return; }
    const t = canvas(Math.max(1, Math.ceil(r.w / s)), Math.max(1, Math.ceil(r.h / s)));
    if (mode === 'blur' && 'filter' in x) { x.save(); x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip(); x.filter = `blur(${s / 2}px)`; x.drawImage(img, 0, 0); x.restore(); return; }
    t.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, t.width, t.height);
    x.save(); x.imageSmoothingEnabled = mode === 'blur'; x.drawImage(t, 0, 0, t.width, t.height, r.x, r.y, r.w, r.h); x.restore();
  };
  const paint = (c, guide) => {
    c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    if (mode !== 'crop') rects.forEach(r => fx(x, r));
    if (guide) {
      x.strokeStyle = '#2563EB'; x.lineWidth = Math.max(2, img.width / 300); x.setLineDash([10, 6]);
      (mode === 'crop' ? rects : []).concat(drag ? [drag] : []).forEach(r => x.strokeRect(r.x, r.y, r.w, r.h));
    }
  };
  const draw = () => img && paint(cv, true);
  const pt = e => { const b = cv.getBoundingClientRect(); return { x: Math.max(0, Math.min(img.width, (e.clientX - b.left) * img.width / b.width)), y: Math.max(0, Math.min(img.height, (e.clientY - b.top) * img.height / b.height)) }; };
  cv.onpointerdown = e => { if (!img) return; cv.setPointerCapture(e.pointerId); const a = pt(e); drag = { a, x: a.x, y: a.y, w: 0, h: 0 }; };
  cv.onpointermove = e => { if (!drag) return; const b = pt(e); Object.assign(drag, { x: Math.min(drag.a.x, b.x), y: Math.min(drag.a.y, b.y), w: Math.abs(b.x - drag.a.x), h: Math.abs(b.y - drag.a.y) }); draw(); };
  cv.onpointerup = () => {
    if (!drag) return; const r = drag; drag = null;
    if (r.w > 3 && r.h > 3) { const q = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) }; rects = mode === 'crop' ? [q] : [...rects, q]; }
    draw();
  };
  S.oninput = draw;
  const sel = el('select', { class: 'wt-in' }, el('option', { value: 'mosaic' }, '모자이크'), el('option', { value: 'blur' }, '블러(흐림)'));
  sel.onchange = () => { mode = sel.value; draw(); };
  const label = { crop: '자를 영역을 드래그하세요', mask: '가릴 영역을 드래그하세요 (여러 곳 가능)', mosaic: '가릴 영역을 드래그하세요 (여러 곳 가능)' }[first];
  p.append(picker('image/jpeg,image/png,image/webp', false, async fs => {
    try { img = await readImg(fs[0]); name = bn(fs[0]); rects = []; draw(); say(label); } catch (e) { say(e.message, 1); }
  }, 'JPG·PNG·WebP · 최대 15MB'));
  if (first === 'mosaic') p.append(field('효과', sel));
  if (first === 'mosaic') p.append(field('강도', S));
  p.append(cv, act('저장', async () => {
    if (!img) throw Error('이미지를 선택해 주세요');
    if (!rects.length) throw Error(first === 'crop' ? '자를 영역을 드래그해 주세요' : '가릴 영역을 드래그해 주세요');
    let c;
    if (mode === 'crop') { const r = rects[0]; c = canvas(r.w, r.h); c.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); }
    else { c = canvas(1, 1); paint(c, false); }
    save(await toBlob(c), `${name}_${mode}.png`); say('저장했습니다');
  }, say), el('button', { class: 'wt-btn sub', type: 'button', onclick: () => { rects.pop(); draw(); } }, '마지막 영역 취소'), n);
}

/* ---------- PDF 도구 ---------- */
const openPdf = async (f, pw) => {
  const J = await getPdfJs();
  try { return await J.getDocument({ data: new Uint8Array(await f.arrayBuffer()), password: pw || undefined }).promise; }
  catch (e) { if (e && e.name === 'PasswordException') throw Error(pw ? 'PDF 비밀번호가 맞지 않습니다' : '비밀번호가 필요한 PDF입니다 비밀번호를 입력해 주세요'); throw Error('PDF를 열지 못했습니다'); }
};
const renderPage = async (d, i, scale) => { const pg = await d.getPage(i), v = pg.getViewport({ scale }), c = whiteCanvas(Math.ceil(v.width), Math.ceil(v.height)); await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; return c; };
const pwInput = ph => el('input', { class: 'wt-in', type: 'password', placeholder: ph, autocomplete: 'off' });
const dl = (b, nm, i) => el('a', { class: 'wt-chip', href: URL.createObjectURL(b), download: nm }, `${i}페이지 저장`);

function pdfImages(p) {
  let f = null; const [n, say] = status(), PW = pwInput('암호가 있을 때만 입력'), out = el('div', { class: 'wt-row' });
  p.append(picker('application/pdf', false, fs => { f = fs[0]; say(f.name); out.replaceChildren(); }, 'PDF · 최대 50페이지'), field('PDF 비밀번호', PW),
    act('JPG로 변환', async () => {
      if (!f) throw Error('PDF를 선택해 주세요');
      const d = await openPdf(f, PW.value);
      try {
        if (d.numPages > 50) throw Error('한 번에 최대 50페이지까지 변환할 수 있습니다 먼저 페이지를 추출해 주세요');
        const r = [];
        for (let i = 1; i <= d.numPages; i++) { say(`${i} / ${d.numPages} 변환 중`); r.push(await toBlob(await renderPage(d, i, 2), 'image/jpeg', .92)); }
        if (r.length === 1) save(r[0], `${bn(f)}.jpg`);
        out.replaceChildren(...r.map((b, i) => dl(b, `${bn(f)}_${i + 1}.jpg`, i + 1))); say(`${r.length}페이지를 변환했습니다`);
      } finally { d.destroy(); }
    }, say), n, out);
}
function pdfPages(p, mode) {
  let f = null; const [n, say] = status(), R = el('input', { class: 'wt-in', placeholder: '예: 1,3-5' }), info = el('p', { class: 'wt-sub' });
  p.append(picker('application/pdf', false, async fs => {
    f = fs[0]; say(''); info.textContent = f.name;
    try { info.textContent = `${f.name} · 총 ${(await (await getPdfLib()).PDFDocument.load(await f.arrayBuffer())).getPageCount()}페이지`; }
    catch { f = null; say('PDF를 열지 못했습니다 암호가 걸린 파일이면 먼저 암호를 해제해 주세요', 1); }
  }, 'PDF'), info, field(mode === 'extract' ? '추출할 페이지' : '삭제할 페이지', R),
    act(mode === 'extract' ? '선택한 페이지로 저장' : '삭제하고 저장', async () => {
      if (!f) throw Error('PDF를 선택해 주세요');
      const L = await getPdfLib(), src = await L.PDFDocument.load(await f.arrayBuffer()), pg = range(R.value, src.getPageCount()); let out;
      if (mode === 'extract') { out = await L.PDFDocument.create(); (await out.copyPages(src, pg)).forEach(x => out.addPage(x)); }
      else { if (pg.length >= src.getPageCount()) throw Error('모든 페이지를 삭제할 수 없습니다'); out = src; [...pg].reverse().forEach(i => out.removePage(i)); }
      save(await pdfBlob(out), `${bn(f)}_${mode === 'extract' ? '페이지추출' : '페이지삭제'}.pdf`); say('저장했습니다');
    }, say), n);
}
function pdfLock(p) {
  let f = null; const [n, say] = status(), A = pwInput('새 비밀번호'), B = pwInput('비밀번호 확인');
  p.append(picker('application/pdf', false, fs => { f = fs[0]; say(f.name); }, 'PDF'), field('비밀번호', A), field('비밀번호 확인', B),
    act('암호 걸어 저장', async () => {
      if (!f) throw Error('PDF를 선택해 주세요');
      if (!A.value) throw Error('새 비밀번호를 입력해 주세요');
      if (A.value !== B.value) throw Error('새 비밀번호와 확인 값이 일치해야 합니다');
      const L = await getEncLib(), d = await L.PDFDocument.load(await f.arrayBuffer());
      if (!d.encrypt) throw Error('암호 설정 라이브러리를 불러오지 못했습니다 잠시 후 다시 시도해 주세요');
      const owner = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
      d.encrypt({ userPassword: A.value, ownerPassword: owner, permissions: { printing: 'highResolution', modifying: false, copying: true, annotating: false, fillingForms: false, contentAccessibility: true, documentAssembly: false } });
      save(await pdfBlob(d), `${bn(f)}_암호설정.pdf`); say('암호를 설정해 저장했습니다 비밀번호는 잊지 않도록 따로 보관하세요');
    }, say), n);
}
function pdfUnlock(p) {
  let f = null; const [n, say] = status(), PW = pwInput('현재 비밀번호');
  p.append(picker('application/pdf', false, fs => { f = fs[0]; say(f.name); }, 'PDF · 최대 50페이지'), field('PDF 비밀번호', PW),
    el('p', { class: 'wt-sub', style: 'margin-top:10px' }, '암호 없는 사본은 페이지를 이미지로 담아 만들어서 글자 선택·검색은 되지 않아요.'),
    act('암호 없는 사본 저장', async () => {
      if (!f) throw Error('PDF를 선택해 주세요');
      if (!PW.value) throw Error('비밀번호를 입력해 주세요');
      const d = await openPdf(f, PW.value);
      try {
        if (d.numPages > 50) throw Error('최대 50페이지까지 처리할 수 있습니다 먼저 페이지를 추출해 주세요');
        const { PDFDocument: D } = await getPdfLib(), o = await D.create();
        for (let i = 1; i <= d.numPages; i++) {
          say(`${i} / ${d.numPages} 처리 중`);
          const v = (await d.getPage(i)).getViewport({ scale: 1 }), m = await o.embedJpg(await (await toBlob(await renderPage(d, i, 2), 'image/jpeg', .92)).arrayBuffer());
          o.addPage([v.width, v.height]).drawImage(m, { x: 0, y: 0, width: v.width, height: v.height });
        }
        save(await pdfBlob(o), `${bn(f)}_암호해제.pdf`); say('암호 없는 사본을 저장했습니다');
      } finally { d.destroy(); }
    }, say), n);
}

/* ---------- QR코드 ---------- */
function qrTool(p) {
  const [n, say] = status(), T = el('input', { class: 'wt-in', placeholder: 'https://example.com' }), c = el('canvas', { class: 'wt-qr', hidden: '' }); let ok = false;
  const draw = async () => {
    const v = T.value.trim(); ok = false; c.hidden = true; say(''); if (!v) return;
    await js(CDN.qr); const q = qrcode(0, 'M'); q.addData(v); q.make();
    const m = q.getModuleCount(), k = 10, b = 4, s = (m + b * 2) * k; c.width = c.height = s;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, s, s); x.fillStyle = '#000';
    for (let r = 0; r < m; r++) for (let l = 0; l < m; l++) if (q.isDark(r, l)) x.fillRect((l + b) * k, (r + b) * k, k, k);
    ok = true; c.hidden = false;
  };
  T.oninput = () => draw().catch(e => say(e.message.includes('overflow') ? '내용이 너무 깁니다' : e.message, 1));
  p.append(field('QR로 만들 주소 또는 글자', T), c, act('PNG로 저장', async () => { if (!ok) throw Error('주소를 입력해 주세요'); save(await toBlob(c), 'QR코드.png'); say('저장했습니다'); }, say), n);
}

/* ---------- 도구 목록 · 창 ---------- */
const TOOLS = [
  { id: 'image-merge', g: '이미지', n: '여러 이미지 합치기', d: '이미지를 원하는 순서로 세로로 연결하세요', r: merge },
  { id: 'image-crop', g: '이미지', n: '이미지 자르기', d: '필요한 영역만 선택해 이미지로 저장하세요', r: p => region(p, 'crop') },
  { id: 'image-mosaic', g: '이미지', n: '이미지 모자이크·블러', d: '가릴 부분에 모자이크나 흐림 효과를 넣으세요', r: p => region(p, 'mosaic') },
  { id: 'privacy-mask', g: '이미지', n: '개인정보 마스킹', d: '이름이나 연락처 등 민감한 부분을 가리세요', r: p => region(p, 'mask') },
  { id: 'image-pdf', g: '변환', n: 'JPG PDF 변환', d: '사진 여러 장을 한 PDF 파일로 만드세요', r: imagesToPdf },
  { id: 'pdf-images', g: '변환', n: 'PDF JPG 변환', d: 'PDF의 각 페이지를 이미지로 변환하세요', r: pdfImages },
  { id: 'pdf-encrypt', g: 'PDF', n: 'PDF 암호 설정', d: 'PDF를 열 때 필요한 비밀번호를 설정하세요', r: pdfLock },
  { id: 'pdf-unlock', g: 'PDF', n: 'PDF 암호 해제', d: '비밀번호를 입력해 암호 없는 사본을 저장하세요', r: pdfUnlock },
  { id: 'pdf-extract', g: 'PDF', n: 'PDF 페이지 추출', d: '필요한 페이지만 골라 새 PDF로 저장하세요', r: p => pdfPages(p, 'extract') },
  { id: 'pdf-delete', g: 'PDF', n: 'PDF 페이지 삭제', d: '불필요한 페이지를 빼고 PDF로 저장하세요', r: p => pdfPages(p, 'delete') },
  { id: 'qr', g: '기타', n: 'QR코드 생성기', d: '웹 주소로 연결되는 QR코드를 만드세요', r: qrTool }
];

let ov = null, prevFocus = null, bodyOverflow = '';
const onKey = e => { if (e.key === 'Escape') close(); };
function close() {
  if (!ov) return; ov.remove(); ov = null; document.removeEventListener('keydown', onKey);
  document.body.style.overflow = bodyOverflow; prevFocus && prevFocus.focus && prevFocus.focus();
}
function open(id) {
  close();
  if (!document.getElementById('wt-css')) document.head.append(el('style', { id: 'wt-css' }, CSS));
  prevFocus = document.activeElement; bodyOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
  const nav = el('nav', { class: 'wt-nav', 'aria-label': '업무 도구 목록' }), main = el('div', { class: 'wt-main' }), tabs = {};
  let g = '';
  for (const t of TOOLS) {
    if (t.g !== g) { g = t.g; nav.append(el('h4', {}, g)); }
    nav.append(tabs[t.id] = el('button', { class: 'wt-tab', type: 'button', onclick: () => pick(t.id) }, t.n));
  }
  const pick = tid => {
    const t = TOOLS.find(x => x.id === tid) || TOOLS[0], panel = el('div');
    Object.entries(tabs).forEach(([k, b]) => b.setAttribute('aria-current', k === t.id));
    main.replaceChildren(el('h2', {}, t.n), el('p', { class: 'wt-sub' }, t.d), panel); main.scrollTop = 0; t.r(panel);
  };
  const x = el('button', { class: 'wt-x', type: 'button', 'aria-label': '닫기', onclick: close }, '✕');
  ov = el('div', { class: 'wt-ov', onclick: e => { if (e.target === ov) close(); } },
    el('div', { class: 'wt-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': '업무 도구' },
      el('div', { class: 'wt-hd' }, el('span', {}, '업무 도구'), x), el('div', { class: 'wt-bd' }, nav, main)));
  document.body.append(ov); document.addEventListener('keydown', onKey); pick(id); x.focus();
}
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-work-tools]'); if (t) { e.preventDefault(); open(t.dataset.workTools); } });
window.WorkTools = { open, close, tools: TOOLS.map(t => t.id) };
})();
