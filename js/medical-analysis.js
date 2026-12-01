/* 가온원 심평원 진료내역 분석 - 브라우저 로컬 처리 */
(function () {
  "use strict";
  const VERSION = "4.10.38";
  let pdfjsPromise, selectedFiles = [], analysis = null;

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money = n => Number(n || 0).toLocaleString("ko-KR") + "원";
  const dateFmt = d => d || "-";
  const uniq = a => [...new Set(a)];
  const parseMoney = s => Number(String(s || "").replace(/[^\d]/g, "")) || 0;

  function getPdfJs() {
    if (!pdfjsPromise) pdfjsPromise = import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/" + VERSION + "/pdf.min.mjs").then(pdfjs => {
      pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/" + VERSION + "/pdf.worker.min.mjs";
      return pdfjs;
    });
    return pdfjsPromise;
  }

  async function extractPdf(file, password) {
    const pdfjs = await getPdfJs();
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password: password || "" });
    let pdf;
    try { pdf = await task.promise; }
    catch (err) {
      if (err && (err.name === "PasswordException" || err.code === 1 || err.code === 2)) {
        const e = new Error("PDF 비밀번호가 없거나 올바르지 않습니다."); e.passwordError = true; throw e;
      }
      throw err;
    }
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n), content = await page.getTextContent();
      const items = (content.items || []).filter(x => typeof x.str === "string" && x.str.trim());
      const lines = [];
      items.forEach(item => {
        const y = item.transform ? item.transform[5] : 0;
        let line = lines.findLast ? lines.findLast(x => Math.abs(x.y-y) < 2.2) : null;
        if (!line) { line = { y, items: [] }; lines.push(line); }
        line.items.push({ x: item.transform ? item.transform[4] : 0, str: item.str });
      });
      lines.sort((a,b) => b.y-a.y);
      pages.push(lines.map(l => l.items.sort((a,b)=>a.x-b.x).map(x=>x.str).join(" ").replace(/\s+/g," ").trim()).join("\n"));
    }
    return { pages: pdf.numPages, text: pages.join("\n") };
  }

  function detectType(name, text) {
    const s = (name + " " + text.slice(0, 1800)).toLowerCase();
    if (/처방조제|조제내역|약국/.test(s)) return "med";
    if (/세부진료|기본진료정보|진료시작일|주상병코드/.test(s)) return "detail";
    if (/진료정보요약|입원\(외래\)일수|건강보험 등/.test(s)) return "summary";
    return "unknown";
  }

  function normalizeText(text) {
    return text.replace(/\u00a0/g," ").replace(/[ \t]+/g," ").replace(/\r/g,"\n");
  }

  function parseDetail(text) {
    const lines = normalizeText(text).split("\n").map(x=>x.trim()).filter(Boolean);
    const starts = [];
    lines.forEach((line,i)=>{ if (/^\d{1,4}\s+20\d{2}[-./]\d{1,2}[-./]\d{1,2}\b/.test(line)) starts.push(i); });
    const records = [];
    starts.forEach((start,k)=>{
      const raw = lines.slice(start, starts[k+1] ?? lines.length).join(" ").replace(/\s+/g," ").trim();
      const head = raw.match(/^(\d{1,4})\s+(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\s+(.*)$/);
      if (!head) return;
      const date = `${head[2]}-${String(head[3]).padStart(2,"0")}-${String(head[4]).padStart(2,"0")}`;
      let tail = head[5];
      const codeMatch = tail.match(/\b([A-Z][A-Z0-9]{2,7})\b/);
      let code = codeMatch ? codeMatch[1] : "";
      let name = "";
      if (codeMatch) {
        const after = tail.slice(codeMatch.index + code.length);
        const nm = after.match(/\((?:양방|한방)\)\s*(.*?)\s+(?=\d+\s+[\d,]+\s+[\d,]+\s+[\d,]+)/);
        name = nm ? nm[1].trim() : "";
      }
      const nums = [...tail.matchAll(/(?:^|\s)(\d{1,3}(?:,\d{3})*|\d+)(?=\s|$)/g)].map(m=>parseMoney(m[1]));
      const last = nums.slice(-4);
      const visitDays = last.length >= 4 ? last[0] : (last.length ? last[0] : 1);
      const total = last.length >= 3 ? last[last.length-3] : 0;
      const selfPay = last.length >= 1 ? last[last.length-1] : 0;
      const isPharmacy = /약국/.test(tail.slice(0, codeMatch ? codeMatch.index : 120));
      const provider = tail.slice(0, codeMatch ? codeMatch.index : Math.max(0, tail.indexOf("외래"))).replace(/\b(내과|외과|정형외과|피부과|이비인후과|안과|일반의|치과|한의과|침구과)\b.*$/,"").trim();
      const mode = /입원/.test(tail) ? "입원" : "외래";
      records.push({ date, code: code === "$" ? "" : code, disease: name || (code ? "진단명 확인 필요" : "상병정보 없음"), provider: provider || "기관명 확인 필요", mode, visitDays: Math.max(1,visitDays||1), total, selfPay, raw, pharmacy:isPharmacy });
    });
    return records;
  }

  function parseMedication(text) {
    const lines = normalizeText(text).split("\n").map(x=>x.trim()).filter(Boolean);
    const starts=[];
    lines.forEach((line,i)=>{if(/^\d{1,4}\s+20\d{2}[-./]\d{1,2}[-./]\d{1,2}\b/.test(line)) starts.push(i);});
    const meds=[];
    starts.forEach((start,k)=>{
      const raw=lines.slice(start,starts[k+1]??lines.length).join(" ").replace(/\s+/g," ").trim();
      const m=raw.match(/^(\d{1,4})\s+(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\s+(.*)$/);
      if(!m)return;
      const date=`${m[2]}-${String(m[3]).padStart(2,"0")}-${String(m[4]).padStart(2,"0")}`;
      const tail=m[5];
      const nums=[...tail.matchAll(/(?:^|\s)(\d{1,3}(?:,\d{3})*|\d+)(?=\s|$)/g)].map(x=>parseMoney(x[1]));
      const days=nums.length?nums[nums.length-1]:0;
      const medName=(tail.match(/(?:외래|처방조제)\s+(.*?)\s+[A-Za-z가-힣]/)||[])[1]||"약품명 확인 필요";
      const provider=tail.split(/\s+(?:외래|처방조제)\s+/)[0].trim();
      meds.push({date,provider,medName:medName.trim(),days,raw});
    });
    return meds;
  }

  function parseSummary(text) {
    const lines=normalizeText(text).split("\n").map(x=>x.trim()).filter(Boolean);
    const rows=[];
    lines.forEach(line=>{
      const m=line.match(/^\d{1,3}\s+(.+?)\s+(\d+)\((\d+)\)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)$/);
      if(m) rows.push({provider:m[1], inpatient:Number(m[2]), outpatient:Number(m[3]), total:parseMoney(m[4]), benefit:parseMoney(m[5]), selfPay:parseMoney(m[6])});
    });
    return rows;
  }

  function parseAll(docs) {
    const detailDoc=docs.find(d=>d.type==="detail"), medDocs=docs.filter(d=>d.type==="med"), summaryDocs=docs.filter(d=>d.type==="summary");
    let records=detailDoc?parseDetail(detailDoc.text):[];
    const meds=medDocs.flatMap(d=>parseMedication(d.text));
    const summary=summaryDocs.flatMap(d=>parseSummary(d.text));
    // Same-day hospital and pharmacy claims may share one diagnosis; pharmacy rows are excluded from visit counting.
    const clinical=records.filter(r=>!r.pharmacy && r.code);
    const diseaseMap=new Map();
    clinical.forEach(r=>{
      const key=r.code || r.disease;
      if(!diseaseMap.has(key)) diseaseMap.set(key,{code:r.code,disease:r.disease,dates:[],providers:[],visits:0,inpatient:0,total:0,selfPay:0,records:[]});
      const g=diseaseMap.get(key); g.dates.push(r.date); g.providers.push(r.provider);
      if(r.mode==="입원")g.inpatient+=r.visitDays; g.total+=r.total;g.selfPay+=r.selfPay;g.records.push(r);
    });
    const diseases=[...diseaseMap.values()].map(g=>({...g,dates:uniq(g.dates).sort(),providers:uniq(g.providers),visits:uniq(g.records.map(r=>r.date+"|"+r.provider)).length})).sort((a,b)=>b.visits-a.visits);
    const dates=records.map(r=>r.date).filter(Boolean).sort();
    return {records,diseases,meds,summary,dates,clinical};
  }

  function renderFiles(){
    const el=$("hma-file-list"); if(!el)return;
    if(!selectedFiles.length){el.innerHTML='<p class="hma-empty">아직 선택된 파일이 없습니다.</p>';return;}
    el.innerHTML=selectedFiles.map((f,i)=>`<div class="hma-file-row"><div class="hma-file-meta"><b>${esc(f.name)}</b><small>${(f.size/1048576).toFixed(2)} MB</small></div><label class="hma-password-label">PDF 비밀번호<input class="hma-password" data-index="${i}" type="password" autocomplete="off" placeholder="없으면 비워두세요"></label></div>`).join("");
  }

  function stats(a){
    const visits=uniq(a.clinical.map(r=>r.date+"|"+r.provider)).length;
    const inpatient=a.clinical.filter(r=>r.mode==="입원").reduce((s,r)=>s+r.visitDays,0);
    const selfPay=a.records.reduce((s,r)=>s+r.selfPay,0);
    return [
      ["질병코드",uniq(a.diseases.map(x=>x.code)).length+"종"],
      ["진료 건수",visits+"건"],
      ["입원 일수",inpatient+"일"],
      ["본인부담금",money(selfPay)]
    ];
  }

  function renderTable(rows,headers,empty){
    if(!rows.length)return `<div class="hma-empty-state">${esc(empty||"해당 자료가 없습니다.")}</div>`;
    return `<div class="hma-table-scroll"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  }

  function renderAnalysis(a){
    $("hma-results").hidden=false;
    $("hma-stats").innerHTML=stats(a).map(([l,v])=>`<div><small>${l}</small><b>${esc(v)}</b></div>`).join("");
    const first=a.dates[0]||"-", last=a.dates.at(-1)||"-";
    $("hma-summary").innerHTML=`<div class="hma-summary-grid"><div class="hma-result-card"><small>자료 기간</small><strong>${esc(first)} ~ ${esc(last)}</strong></div><div class="hma-result-card"><small>세부 진료내역</small><strong>${a.records.length.toLocaleString()}건</strong></div><div class="hma-result-card"><small>처방조제 행</small><strong>${a.meds.length.toLocaleString()}건</strong></div></div>
      <div class="hma-result-card"><h3>분석 파일</h3>${renderTable(a.docs.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(d.typeLabel)}</td><td>${d.pages}p</td></tr>`),["파일명","자료 유형","페이지"])}</div>
      <div class="hma-result-card"><h3>분석 기준 안내</h3><p>진료 횟수는 세부진료내역에서 약국 행을 제외하고 날짜·의료기관을 기준으로 집계합니다. 기본진료 요약표의 기관별 건수와는 청구자료 구성에 따라 차이가 날 수 있습니다.</p></div>`;
    $("hma-disease").innerHTML=`<div class="hma-result-card"><h3>질병별 진료내역</h3>${renderTable(a.diseases.map(g=>`<tr><td><b>${esc(g.code||"-")}</b></td><td>${esc(g.disease)}</td><td>${g.visits}회</td><td>${esc(g.dates[0]||"-")}<br>~ ${esc(g.dates.at(-1)||"-")}</td><td>${esc(g.providers.join(", "))}</td><td>${money(g.selfPay)}</td></tr>`),["질병코드","상병명","내원 행 수","진료기간","의료기관","본인부담"],"질병코드가 있는 진료내역을 찾지 못했습니다.")}</div>`;
    $("hma-records").innerHTML=`<div class="hma-result-card"><h3>전체 세부진료내역 <small>최신순</small></h3>${renderTable([...a.records].sort((x,y)=>y.date.localeCompare(x.date)).map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.provider)}</td><td>${esc(r.code||"-")}</td><td>${esc(r.disease)}</td><td>${r.mode}</td><td>${money(r.selfPay)}</td></tr>`),["진료일","병·의원/약국","코드","상병명","구분","본인부담"],"세부진료내역이 없습니다.")}</div>`;
    $("hma-medication").innerHTML=`<div class="hma-result-card"><h3>처방조제내역</h3>${renderTable(a.meds.sort((x,y)=>y.date.localeCompare(x.date)).map(m=>`<tr><td>${esc(m.date)}</td><td>${esc(m.provider)}</td><td>${esc(m.medName)}</td><td>${m.days?m.days+"일":"확인 필요"}</td></tr>`),["처방일","기관","약품명","투약일수"],"처방조제 PDF에서 항목을 추출하지 못했습니다.")}<p class="hma-footnote">처방 및 조제 기록이 중복 포함될 수 있으므로 투약일수의 단순 합계는 제공하지 않습니다. 원문 처방내역을 확인하세요.</p></div>`;
    renderDisclosure(a);
    $("hma-print").onclick=()=>printReport(a);
  }

  function renderDisclosure(a){
    const base=$("hma-base-date").value || new Date().toISOString().slice(0,10);
    const baseDate=new Date(base+"T00:00:00");
    const daysAgo=n=>{const d=new Date(baseDate);d.setDate(d.getDate()-n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
    const windows=[["최근 3개월",daysAgo(92),base],["최근 1년",daysAgo(365),base],["최근 5년",daysAgo(1826),base]];
    const rows=windows.map(([label,start,end])=>{
      const hits=a.records.filter(r=>r.date>=start&&r.date<=end);
      const admissions=hits.filter(r=>r.mode==="입원");
      return `<div class="hma-disclosure-row"><div><b>${label}</b><small>${start} ~ ${end}</small></div><div><strong>${hits.length}건</strong><small>세부내역 행 기준</small></div><div><strong>${admissions.length}건</strong><small>입원 표시 행</small></div><button type="button" class="hma-link" data-range="${label}">해당 내역 보기</button></div>`;
    }).join("");
    const repeat=a.diseases.filter(g=>g.dates.length>=7);
    const medsByDate=new Map();
    a.meds.forEach(m=>{if(m.days>=30){const k=m.date+"|"+m.provider;if(!medsByDate.has(k))medsByDate.set(k,m);}});
    $("hma-disclosure").innerHTML=`<div class="hma-result-card"><div class="hma-disclosure-head"><div><h3>고지기간 사전 점검</h3><p>청약 기준일을 바꾸면 기간별 진료내역이 다시 분류됩니다.</p></div><label>청약 기준일<input id="hma-base-date-copy" type="date" value="${esc(base)}"></label></div>${rows}</div>
      <div class="hma-result-card"><h3>추가 확인이 필요한 항목</h3><div class="hma-check-item"><span>동일 상병코드 7회 이상 진료 후보</span><b>${repeat.length}개</b></div><div class="hma-check-item"><span>1회 처방 30일 이상 투약 후보</span><b>${medsByDate.size}건</b></div><p class="hma-footnote">위 기준은 검토 후보를 찾기 위한 참고 필터입니다. 실제 고지 질문의 기간·횟수·질병 범위는 보험사와 상품별 청약서에 따라 다릅니다. 이 결과는 고지 대상 확정 판정이 아닙니다.</p></div>`;
    $("hma-base-date-copy").addEventListener("change",e=>{$("hma-base-date").value=e.target.value;renderDisclosure(a);});
    $("hma-disclosure").querySelectorAll("[data-range]").forEach(btn=>btn.addEventListener("click",()=>{
      const label=btn.dataset.range, w=windows.find(x=>x[0]===label);
      const hits=a.records.filter(r=>r.date>=w[1]&&r.date<=w[2]);
      $("hma-records").innerHTML=`<div class="hma-result-card"><h3>${label} 해당 내역</h3>${renderTable(hits.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.provider)}</td><td>${esc(r.code)}</td><td>${esc(r.disease)}</td><td>${r.mode}</td></tr>`),["진료일","기관","코드","상병명","구분"])}</div>`;
      document.querySelector('[data-tab="records"]').click();
    }));
  }

  function printReport(a){
    const customer=$("hma-customer").value.trim()||"고객";
    const base=$("hma-base-date").value||"-";
    const rows=a.diseases.map(g=>`<tr><td>${esc(g.code)}</td><td>${esc(g.disease)}</td><td>${g.visits}</td><td>${esc(g.dates[0]||"-")} ~ ${esc(g.dates.at(-1)||"-")}</td><td>${esc(g.providers.join(", "))}</td></tr>`).join("");
    const w=window.open("","_blank"); if(!w){alert("팝업을 허용해 주세요.");return;}
    w.document.write(`<!doctype html><html lang="ko"><meta charset="utf-8"><title>심평원 진료내역 분석표</title><style>body{font:13px Arial,sans-serif;padding:28px;color:#222}h1{font-size:22px}table{border-collapse:collapse;width:100%;margin:16px 0}td,th{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f3f6fa}.sign{margin-top:55px;text-align:right}.note{color:#777;font-size:11px;line-height:1.6}</style><h1>심평원 진료내역 분석표</h1><p>고객명: ${esc(customer)}　청약 기준일: ${esc(base)}</p><p>자료 기간: ${esc(a.dates[0]||"-")} ~ ${esc(a.dates.at(-1)||"-")}</p><p>질병코드 ${a.diseases.length}종 / 세부내역 ${a.records.length}건 / 처방조제 ${a.meds.length}행</p><table><tr><th>코드</th><th>상병명</th><th>내원 행 수</th><th>진료기간</th><th>의료기관</th></tr>${rows}</table><p class="note">본 자료는 심평원 청구자료의 추출·분류 결과이며, 실제 진단·고지의무·보험가입 가능 여부를 확정하지 않습니다. 보험사별 청약서와 진료기록 원문을 대조해야 합니다.</p><div class="sign">고객 확인: __________________　담당자: __________________</div><script>window.onload=()=>window.print()<\/script></html>`);
    w.document.close();
  }

  window.initMedicalAnalysisPage=function(){
    const root=$("hira-medical-analysis"); if(!root||root.dataset.ready==="1")return;
    root.dataset.ready="1"; selectedFiles=[]; analysis=null;
    const input=$("hma-files"),status=$("hma-status"),results=$("hma-results");
    input.addEventListener("change",()=>{selectedFiles=Array.from(input.files||[]);renderFiles();results.hidden=true;status.textContent=selectedFiles.length+"개 파일 선택됨. 각 PDF 비밀번호를 입력하세요.";});
    $("hma-reset").addEventListener("click",()=>{input.value="";selectedFiles=[];analysis=null;renderFiles();results.hidden=true;status.textContent="";$("hma-customer").value="";});
    root.querySelectorAll(".hma-tabs button").forEach(btn=>btn.addEventListener("click",()=>{root.querySelectorAll(".hma-tabs button").forEach(x=>x.classList.toggle("active",x===btn));root.querySelectorAll(".hma-panel").forEach(x=>x.classList.toggle("active",x.dataset.panel===btn.dataset.tab));}));
    $("hma-base-date").addEventListener("change",()=>{if(analysis)renderDisclosure(analysis);});
    $("hma-analyze").addEventListener("click",async()=>{
      if(!selectedFiles.length){status.textContent="먼저 PDF를 선택해 주세요.";return;}
      const passwords=[...root.querySelectorAll(".hma-password")].map(x=>x.value);
      const btn=$("hma-analyze"),docs=[];btn.disabled=true;
      try{
        for(let i=0;i<selectedFiles.length;i++){
          status.textContent=`분석 중 ${i+1}/${selectedFiles.length} — ${selectedFiles[i].name}`;
          const raw=await extractPdf(selectedFiles[i],passwords[i]);
          const type=detectType(selectedFiles[i].name,raw.text);
          docs.push({name:selectedFiles[i].name,pages:raw.pages,text:raw.text,type,typeLabel:({detail:"세부진료정보",med:"처방조제정보",summary:"기본진료정보",unknown:"유형 미확인"})[type]});
        }
        const parsed=parseAll(docs);parsed.docs=docs;analysis=parsed;renderAnalysis(parsed);
        status.textContent=`분석 완료 — 세부진료 ${parsed.records.length}행, 처방조제 ${parsed.meds.length}행을 추출했습니다.`;
      }catch(e){console.error("[심평원 분석]",e);status.textContent=e.passwordError?"PDF 비밀번호가 올바르지 않습니다. 해당 파일의 비밀번호를 확인해 주세요.":"PDF 처리 오류: "+(e.message||"알 수 없는 오류");}
      finally{btn.disabled=false;}
    });
    renderFiles();
  };
})();