/* ==========================================================================
 * claim-spec.js  —  좌표 JSON(spec) 기반 청구서 PDF 렌더러 (브라우저 + Node 공용)
 *
 *  window.ClaimSpec.load(fileKey)            : spec 로드 (Firestore → ./forms-spec/{fileKey}.json 순)
 *  window.ClaimSpec.upload(spec)             : spec 을 Firestore claimForms/{fileKey} 에 저장(관리용)
 *  window.ClaimSpec.buildValues(fileKey, fd, ctx) : 폼 입력값 → spec 키 값으로 변환
 *  window.ClaimSpec.sampleValues(spec)       : 디버그용 샘플 값
 *  window.ClaimSpec.render(opts)             : PDF 에 실제로 그려서 PDFDocument 반환
 *
 *  좌표계: PDF 포인트, 원점 = 왼쪽 아래 (pdf-lib 와 동일). x,y,w,h = 입력 칸의 왼쪽-아래 모서리와 크기.
 *
 *  [변경] hyundai / db 외 모든 보험사는 "범용 분기"로 처리합니다.
 *   - spec 에 없는 키는 render 가 무시하므로, 가능한 키를 모두 put 해도 안전합니다.
 *   - 동의서 체크는 checks 에 와일드카드 'consent.*.agree' 를 넣으면
 *     render 가 spec 의 consent.***.agree 키를 전부 체크합니다.
 *   - 보험사별 예외는 GENERIC_OPTS 에 추가하세요.
 *
 *  [추가 — hana / hanalife / hanhwa 대응]
 *   - spec 필드 "when": ["키1","키2"]  → 해당 체크 키 중 하나라도 켜져 있을 때만 그림 (예: 재해사고 칸은 상해/교통일 때만)
 *   - digits 필드는 숫자·영문 외 문자(하이픈 등)를 제거하고 칸에 채움 (계좌번호 등)
 *   - 범용 분기에 emailId/emailDomain, notifyMethod.*, claimantJob/Company, holderJumin1/2,
 *     autoInsuranceContact(한 칸), claimScope.all(hanalife) 추가
 *
 *  [추가 — kyobolife / lina / linalife 대응]
 *   - GENERIC_OPTS.trafficAsInjury : 교통사고 칸이 없는 양식은 교통사고도 '상해(재해)'로 체크
 *   - 신규 값 키: claimantEmail, notifyPhone, agentName(대리접수 FP), holderJob, consentBen.*.agree(수익자 동의)
 *   - 체크 키를 그리지 않는 칸(청구내용/입원·통원, 미청구보험금, 의료급여 등)은 spec 에는 있고 값은 비워 둠
 *
 *  [추가 — kb / kblife / kdblife 대응]
 *   - GENERIC_OPTS.kblife : '실제소유자 여부: 예'(beneficialOwner.yes), '주소: 자택'(address.home) 자동 체크
 *   - sign 필드도 "cover": true 지원 → 인쇄된 회색 "서명(인)" 안내문을 흰색으로 가린 뒤 서명 (서명이 있을 때만)
 *
 *  [추가 — heungkuklife 대응]
 *   - 스캔본(2480x3463 px 이미지 PDF) 양식: spec 은 pt(pageWidth 595.2) 로 작성하고, render 가 페이지/ spec 비율(k)만큼
 *     글자 크기·굵기·여백·체크 두께를 함께 키움 (일반 PDF 는 k=1 이라 기존과 동일)
 *   - 칸이 한 글자씩 나뉜 양식은 digits 필드 사용: treatYear/Month/Day/Hour, accountDigits, jumin1/2, claimantJumin1/2, phone1~3, claimantPhone1~3
 *   - "수익자 관계 기타( )" 칸의 글씨(claimantRelation) 는 when:["claimantRelation.other"] 로 '기타' 체크일 때만 기입
 * ======================================================================== */
(function (root) {
  'use strict';

  /* ---------- 1) 로더 (Firestore → 정적 JSON 폴백) ---------- */
  const _cache = {};
  async function load(fileKey) {
    if (_cache[fileKey]) return _cache[fileKey];
    let spec = null;
    try {
      const db = root.__firestoreDb;
      if (db) {
        const { doc, getDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        const snap = await getDoc(doc(db, 'claimForms', fileKey));
        if (snap.exists()) spec = snap.data();
      }
    } catch (e) { console.warn('[ClaimSpec] Firestore 로드 실패 → 정적 JSON 시도', e); }
    if (!spec) {
      try {
        const r = await fetch('./forms-spec/' + fileKey + '.json', { cache: 'no-cache' });
        if (r.ok) spec = await r.json();
      } catch (e) { /* 없으면 null → 기존 생성기 사용 */ }
    }
    if (spec) _cache[fileKey] = spec;
    return spec;
  }
  async function upload(spec) {
    const { doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
    await setDoc(doc(root.__firestoreDb, 'claimForms', spec.fileKey), spec);
    delete _cache[spec.fileKey];
  }

  /* ---------- 2) 유틸 ---------- */
  const digitsOnly = s => String(s || '').replace(/[^0-9]/g, '');
  function splitPhone(p) {
    const d = digitsOnly(p);
    if (d.length === 11) return [d.slice(0, 3), d.slice(3, 7), d.slice(7)];
    if (d.length === 10) return d.startsWith('02') ? [d.slice(0, 2), d.slice(2, 6), d.slice(6)] : [d.slice(0, 3), d.slice(3, 6), d.slice(6)];
    if (d.length === 9)  return [d.slice(0, 2), d.slice(2, 5), d.slice(5)];
    return [d, '', ''];
  }
  const formatPhone = p => splitPhone(p).filter(Boolean).join('-');
  const CONSENT_RE = /^consent\..*\.agree$/;

  // 보험사별 예외 (범용 분기용)
  //  jumin2Len / claimantJumin2Len : 주민번호 뒷자리를 앞에서 N자리만 기입 (나머지가 ***** 로 인쇄된 양식)
  const GENERIC_OPTS = {
    dongyanglife: { jumin2Len: 1, claimantJumin2Len: 1 },
    chubblife: { extraChecks: ['koreaResident.yes'] },   // 추가
    aialife:   { extraChecks: ['nationality.korea'] },   // 추가
    fubonlife: { skipSelfRelation: true, extraChecks: ['claimScope.all'] },  // 푸본현대생명
    imlife:    {},                        // iM라이프
    kyobolife: { trafficAsInjury: true },                                    // 교보생명: 교통사고 박스 없음 → '재해'로 체크
    lina:      {},                                                           // 라이나손보(처브)
    linalife:  { trafficAsInjury: true, extraChecks: ['claimScope.all'] },   // 라이나생명: '모든 유지계약 심사·지급 요청'
    kb:        {},                                                           // KB손해보험 (범용 그대로)
    kblife:    { extraChecks: ['beneficialOwner.yes', 'address.home'] },     // KB라이프생명: 실제소유자 '예', 주소 '자택'
    kdblife:   {},                                                           // KDB생명 (범용 그대로)
    nhlife:         { trafficAsInjury: true, extraChecks: ['beneficialOwner.yes', 'claimScope.all'] },  // NH농협생명
    miraeassetlife: { extraChecks: ['beneficialOwner.yes'] },                                           // 미래에셋생명
    nh:             { trafficAsInjury: true },                                                          // NH농협손해보험
    heungkuklife:   { skipSelfRelation: true, extraChecks: ['beneficialOwner.yes', 'claimScope.all'] },  // 흥국생명: 본인은 체크박스로 표시, 실제소유자 '예', 전체청구, 진행과정 문자 안내 동의
  };

  /* ---------- 3) 폼 입력값 → spec 키 변환 (보험사별) ---------- */
  // ctx: { now:Date, hasSign:(canvasId)=>bool, agentName:string }
  function buildValues(fileKey, fd, ctx) {
    ctx = ctx || {};
    const now = ctx.now || new Date();
    const hasSign = ctx.hasSign || (() => true);
    const yyyy = String(now.getFullYear()), yy = yyyy.slice(2);
    const mm = String(now.getMonth() + 1).padStart(2, '0'), dd = String(now.getDate()).padStart(2, '0');
    const j = digitsOnly(fd.jumin), cj = digitsOnly(fd.contractorJumin);
    const usesBen = fd.insuredUnder14 === '예' || (fd.sameAsInsured && fd.sameAsInsured !== '예');
    const effName = usesBen ? fd.contractorName : fd.insuredName;
    const mainPad = usesBen ? 'signature-pad-contractor' : 'signature-pad';
    const [ty, tm, td] = String(fd.treatDate || '').split('-');
    const at = fd.accidentType || '';
    const isTraffic = at.includes('교통');
    const T = {}, C = new Set(), S = {};   // texts, checks, signs(fieldKey -> canvasId)
    const put = (k, v) => { if (v !== undefined && v !== null && String(v).trim() !== '') T[k] = String(v).trim(); };
    const sign = (k, pad) => { if (hasSign(pad)) S[k] = pad; };

    // 공통 (기지급 계좌: 금융기관명에 '기지급계좌' 기입, 계좌번호·예금주는 비움)
    const isPrepaid = fd.accountType === '기지급';
    put('insuredName', fd.insuredName); put('job', fd.job);
    put('bankName', isPrepaid ? '기지급계좌' : fd.bankName);
    if (!isPrepaid) { put('account', fd.account); put('accountHolder', fd.accountHolder); }
    put('content', fd.content);
    put('hospitalName', fd.hospitalName);
    put('treatYear2', ty ? ty.slice(2, 4) : ''); put('treatMonth', tm); put('treatDay', td);
    put('writeYear2', yy); put('writeMonth', mm); put('writeDay', dd);
    if (usesBen) { put('contractorName', fd.contractorName); }
    if (isTraffic) {
      put('vehicleNumber', fd.vehicleNumber);
      if (fd.autoInsuranceYn === '예') C.add('autoInsurance.yes');
      if (fd.autoInsuranceYn === '아니오') C.add('autoInsurance.no');
    }
    if (at.includes('질병')) C.add('accidentType.disease');
    if (at.includes('상해')) C.add('accidentType.injury');
    if (isTraffic) C.add('accidentType.traffic');

    // ── 선택 항목 → 양식 체크 칸 (전 보험사 공통, spec에 없는 키는 render가 무시) ──
    // 계좌 유형
    if (fd.accountType === '자동이체') C.add('autoDebit');
    if (fd.accountType === '일반') { C.add('receiveMethod.transfer'); C.add('directDeposit'); }
    // 계약자 동일여부
    if (fd.sameAsInsured === '예') C.add('contractorSame');
    // 보상안내 받으실 분
    const notifyAgent = fd.compensationRecipient === '보험설계사';
    if (notifyAgent) {
      C.add('notifyTarget.other');
      put('notifyOtherName', ctx.agentName); put('notifyOtherRelation', '담당설계사');
    } else {
      C.add(usesBen ? 'notifyTarget.contractor' : 'notifyTarget.insured');
      if (usesBen) C.add('notifyTarget.beneficiary');
    }
    // 안내방법 (복수 선택; 구버전 데이터는 문자 기본, 빈 배열 = 미신청)
    const notifyMethods = fd.notifyMethods === undefined || fd.notifyMethods === null
      ? ['sms']
      : (Array.isArray(fd.notifyMethods) ? fd.notifyMethods : String(fd.notifyMethods).split(',').map(v => v.trim()).filter(Boolean));
    const nm = m => notifyMethods.includes(m);
    if (nm('sms')) {
      ['notifyMethod.sms', 'adjustNotify.sms', 'delayNotice.mobile', 'payNotice.mobile',
       'progressSms.yes', 'smsConsent.agree', 'progressMsg.agree',
       'notify.progress.apply', 'notify.payDetail.apply', 'notify.payDiagnosis.apply'].forEach(k => C.add(k));
    }
    if (nm('call')) {
      C.add('notifyMethod.call'); C.add('notifyMethod.tel');
      if (nm('sms')) { C.add('delayNotice.callMobile'); C.add('payNotice.callMobile'); }
    }
    if (nm('mail')) ['notifyMethod.mail', 'notifyOther.mail', 'adjustNotify.mail', 'reviewNotify.mail', 'delayNotice.post', 'payNotice.post'].forEach(k => C.add(k));
    if (nm('email')) ['notifyMethod.email', 'notifyOther.email', 'adjustNotify.email', 'reviewNotify.email', 'delayNotice.email', 'payNotice.email'].forEach(k => C.add(k));
    if (nm('fax')) { C.add('notifyMethod.fax'); C.add('notifyOther.fax'); }
    if (!notifyMethods.length) {
      ['notifyMethod.none', 'notifyMethod.refuse', 'notifyMethod.reject', 'adjustNotify.none', 'reviewNotify.none',
       'delayNotice.none', 'progressNotify.none', 'progressNotify.reject', 'progressSms.no', 'progressMsg.disagree',
       'notify.progress.none', 'notify.payDetail.none', 'notify.payDiagnosis.none', 'notifyNone'].forEach(k => C.add(k));
    }
    // 설계사 안내 신청 여부 (수신인이 설계사 + 문자 선택 시)
    if (notifyAgent && nm('sms')) ['designerSms.yes', 'agentMsg.agree', 'notify.fp.apply'].forEach(k => C.add(k));
    else ['designerSms.no', 'agentMsg.disagree', 'notify.fp.none'].forEach(k => C.add(k));

    if (fileKey === 'hyundai') {
      if (fd.accountType === '자동이체') C.add('autoDebit');
      put('jumin1', j.slice(0, 6)); put('jumin2', j.slice(6));
      if (usesBen) { put('contractorJumin1', cj.slice(0, 6)); put('contractorJumin2', cj.slice(6)); }
      const ph = splitPhone(usesBen ? fd.contractorPhone : fd.phone);
      put('phone1', ph[0]); put('phone2', ph[1]); put('phone3', ph[2]);
      put('notifyName', notifyAgent ? ctx.agentName : effName);
      put('signerName', effName); sign('sign', mainPad);
      ['unique', 'sensitive', 'credit'].forEach(n => C.add('consent.' + n + '.agree'));
      put('agreeYear', yyyy); put('agreeMonth', mm); put('agreeDay', dd);
      put('agreeName', fd.insuredName); sign('agreeSign', 'signature-pad');
      if (usesBen) { put('legalRepName', fd.contractorName); sign('legalRepSign', 'signature-pad-contractor'); }
    } else if (fileKey === 'db') {
      put('jumin', j.length === 13 ? j.slice(0, 6) + '-' + j.slice(6) : j);
      put('address', fd.address); put('phone', formatPhone(fd.phone));
      put('diseaseInfo', fd.diseaseInfo); put('accidentPlace', fd.accidentPlace);
      put('company', fd.company); put('email', fd.email);
      const [dbH, dbM] = String(fd.treatTime || '').split(':');
      put('treatHour', dbH); put('treatMinute', dbM);
      if (isTraffic) {
        put('autoInsuranceCompany', fd.autoInsuranceCompany);
        const parts = String(fd.autoInsuranceContact || '').split('/');
        put('autoInsuranceContact1', parts[0]); put('autoInsuranceContact2', parts.slice(1).join('/'));
      }
      if (fd.accountType === '자동이체') C.add('autoDebit');
      ['unique', 'sensitive', 'credit'].forEach(n => C.add('consent.' + n + '.agree'));
      put('agreeYear2', yy); put('agreeMonth', mm); put('agreeDay', dd);
      // DB 1페이지 작성일은 "20"이 인쇄돼 있지 않아 4자리(2026) 전체를 기입 (5페이지는 "20"이 인쇄돼 있어 2자리 유지)
      put('writeYear2', yyyy);
      // 서명 3자: 피보험자 / 법정대리인 / 보험수익자 (1페이지 + 5페이지)
      ['', 'p5.'].forEach(pre => {
        put(pre + 'signName.insured', fd.insuredName); sign(pre + 'sign.insured', 'signature-pad');
        if (usesBen) { put(pre + 'signName.legalRep', fd.contractorName); sign(pre + 'sign.legalRep', 'signature-pad-contractor'); }
        if (hasSign('signature-pad-beneficiary')) { put(pre + 'signName.beneficiary', fd.insuredName); sign(pre + 'sign.beneficiary', 'signature-pad-beneficiary'); }
      });
    } else {
      /* ===== 범용 분기 (hyundai / db 외 모든 보험사) =====
       * spec 에 없는 키는 render 가 무시하므로 가능한 키를 전부 채운다. */
      const opt = GENERIC_OPTS[fileKey] || {};
      const cut = (s, n) => (n ? String(s).slice(0, n) : s);

      // 피보험자 인적사항
      put('jumin', j.length === 13 ? j.slice(0, 6) + '-' + j.slice(6) : j);
      put('jumin1', j.slice(0, 6)); put('jumin2', cut(j.slice(6), opt.jumin2Len));
      put('phone', formatPhone(fd.phone));
      const ph = splitPhone(fd.phone); put('phone1', ph[0]); put('phone2', ph[1]); put('phone3', ph[2]);
      put('address', fd.address); put('email', fd.email); put('company', fd.company);
      // 이메일 아이디/도메인 분리 (e-mail ( @ ) 형태 양식: hana 등)
      if (fd.email && String(fd.email).includes('@')) {
        const em = String(fd.email).trim().split('@');
        put('emailId', em[0]); put('emailDomain', em.slice(1).join('@'));
      }

      // 수익자(청구인): 만 14세 미만/계약자 대리 시 계약자, 아니면 본인
      const cjumin = usesBen ? cj : j;
      put('claimantName', effName);
      put('claimantJumin', cjumin.length === 13 ? cjumin.slice(0, 6) + '-' + cjumin.slice(6) : cjumin);
      put('claimantJumin1', cjumin.slice(0, 6)); put('claimantJumin2', cut(cjumin.slice(6), opt.claimantJumin2Len));
      const cph = splitPhone(usesBen ? fd.contractorPhone : fd.phone);
      put('claimantPhone', cph.filter(Boolean).join('-'));
      put('claimantPhone1', cph[0]); put('claimantPhone2', cph[1]); put('claimantPhone3', cph[2]);
      if (usesBen) { put('claimantRelation', fd.contractorRelation || '친권자'); C.add('claimantRelation.other'); }
      else { C.add('claimantRelation.self'); if (!opt.skipSelfRelation) put('claimantRelation', '본인'); }
      put('claimantJob', fd.job); put('claimantCompany', fd.company);
      if (!usesBen) put('claimantEmail', fd.email);            // 수익자 E-mail 칸이 따로 있는 양식 (교보생명)
      put('notifyName', effName);
      put('notifyPhone', formatPhone(usesBen ? fd.contractorPhone : fd.phone));   // 보상안내 연락처 (라이나손보)
      put('agentName', ctx.agentName);                         // 대리접수 FP 성명 (교보생명)

      // 예금주 주민번호 (한화손보 등): 예금주가 비었거나 피보험자와 같으면 피보험자, 계약자와 같으면 계약자
      let hj = '';
      if (!fd.accountHolder || fd.accountHolder === fd.insuredName) hj = j;
      else if (usesBen && fd.accountHolder === fd.contractorName) hj = cj;
      if (!isPrepaid) { put('holderJumin1', hj.slice(0, 6)); put('holderJumin2', hj.slice(6)); }
      put('holderJumin', hj.length === 13 ? hj.slice(0, 6) + '-' + hj.slice(6) : hj);   // 한 칸짜리 양식 (NH손보)
      if (hj && hj === j) put('holderRelation', '본인');                                // 예금주↔피보험자 관계 칸 (NH손보)
      if (hj && hj === j) put('holderJob', fd.job);            // 예금주 하시는일 (예금주=피보험자일 때만)

      // 사고 내용
      put('diseaseInfo', fd.diseaseInfo); put('accidentPlace', fd.accidentPlace);
      put('treatYear', ty);                                   // 4자리 (양식에 "20" 인쇄가 없는 경우)
      const [th, tmin] = String(fd.treatTime || '').split(':');
      put('treatHour', th); put('treatMinute', tmin);
      put('treatDateText', fd.treatDate ? (ty + '년 ' + tm + '월 ' + td + '일') : '');
      if (isTraffic && opt.trafficAsInjury) C.add('accidentType.injury');   // 교통 칸이 없는 양식은 상해(재해)로
      if (isTraffic) {
        put('autoInsuranceCompany', fd.autoInsuranceCompany);
        put('autoInsuranceContact', fd.autoInsuranceContact);   // 담당자/연락처가 한 칸인 양식 (hana, hanhwa)
        const parts = String(fd.autoInsuranceContact || '').split('/');
        put('autoInsuranceContact1', parts[0]); put('autoInsuranceContact2', parts.slice(1).join('/'));
      }

      // 체크 (계좌 유형·보상안내 수신인·안내방법은 위 공통 매핑에서 처리)
      if (notifyAgent) put('notifyName', ctx.agentName);
      if (fileKey === 'hanalife') C.add('claimScope.all');    // 하나생명: 전체 청구
      C.add('consent.*.agree');                               // 모든 동의서 "동의함" (render 가 확장)
      // 피보험자/수익자 칸이 따로 있는 동의서(라이나생명): 수익자가 다른 사람이면 수익자 칸도 체크 (같으면 피보험자 칸만)
      if (usesBen) ['unique', 'sensitive', 'credit'].forEach(n => C.add('consentBen.' + n + '.agree'));
      (opt.extraChecks || []).forEach(k => C.add(k));         // 보험사별 추가 체크

      // 작성일 / 동의일
      put('writeYear', yyyy);
      put('agreeYear', yyyy); put('agreeYear2', yy); put('agreeMonth', mm); put('agreeDay', dd);
      put('p5.writeYear', yyyy); put('p5.writeMonth', mm); put('p5.writeDay', dd);

      // 계약자: 계약자 정보를 따로 입력했으면 그 값, "피보험자와 동일"이면 피보험자 값
      const samePolicy = !usesBen && fd.sameAsInsured === '예';
      const pName = samePolicy ? fd.insuredName : fd.contractorName;
      const pj = samePolicy ? j : cj;
      put('contractorName', pName); put('policyholderName', pName);
      ['contractorJumin', 'policyholderJumin'].forEach(k => { put(k + '1', pj.slice(0, 6)); put(k + '2', pj.slice(6)); });

      // 양식마다 이름이 다른 칸
      if (!isPrepaid) put('accountDigits', fd.account);        // 메리츠, 롯데 (하이픈은 render 가 제거)
      put('agreeDateSlash', yyyy + '/' + mm + '/' + dd);       // 롯데
      put('p4.writeYear', yyyy); put('p4.writeMonth', mm); put('p4.writeDay', dd);   // 메리츠, 흥국
      put('placeHospital', fd.accidentPlace && fd.hospitalName ? fd.accidentPlace + ' (' + fd.hospitalName + ')' : (fd.accidentPlace || fd.hospitalName));  // iM, 신한
      put('placeContent', [fd.accidentPlace, fd.content].filter(Boolean).join(' / '));   // 삼성생명
      if (th) {                                                // 12시간제 + 오전/오후 (메리츠)
        const h = Number(th);
        put('treatHour12', String(h % 12 || 12).padStart(2, '0'));
        C.add(h < 12 ? 'treatAmPm.am' : 'treatAmPm.pm');
      }

      // 서명: 청구인(수익자) / 피보험자 / 법정대리인(친권자)
      put('signerName', effName); sign('sign', mainPad);
      put('signName.claimant', effName); sign('sign.claimant', mainPad);
      put('signName.insured', fd.insuredName); sign('sign.insured', 'signature-pad');
      if (usesBen) {
        put('legalRepName', fd.contractorName); sign('legalRepSign', 'signature-pad-contractor');
        put('legalRepRelation', fd.contractorRelation || '친권자');
        put('legalRepJumin', cj); put('legalRepPhone', formatPhone(fd.contractorPhone));
        put('signName.legalRep', fd.contractorName); sign('sign.legalRep', 'signature-pad-contractor');
        put('signName.claimantLegalRep', fd.contractorName); sign('sign.claimantLegalRep', 'signature-pad-contractor');
      }
      if (hasSign('signature-pad-beneficiary')) {
        put('signName.beneficiary', fd.insuredName); sign('sign.beneficiary', 'signature-pad-beneficiary');
      }
    }
    return { texts: T, checks: C, signs: S };
  }

  // 디버그용: 모든 칸에 라벨/숫자/체크를 채워서 칸 크기·위치를 한 번에 확인
  function sampleValues(spec) {
    const texts = {}, checks = new Set();
    spec.fields.forEach(f => {
      if (f.type === 'check') checks.add(f.key);
      else if (f.type === 'digits') texts[f.key] = '1234567890123456'.slice(0, f.count || (f.cells || []).length);
      else if (f.type === 'text' || f.type === 'multiline') texts[f.key] = String(f.label || f.key).slice(0, 14);
    });
    return { texts, checks, signs: {} };
  }

  /* ---------- 4) 렌더러 ---------- */
  const MARK_SIZE = 24.6;   // 5페이지 동의 체크박스(w≈21.4,h≈22 → min*1.15)와 같은 크기
  // k = 페이지/spec 배율 (스캔본은 1 보다 큼). 일반 PDF 는 k=1
  function fitSize(font, str, w, h, max, min, k) {
    k = k || 1;
    let fs = Math.min((max || 11) * k, Math.max(6 * k, h * 0.68));
    while (fs > (min || 5.5) * k && font.widthOfTextAtSize(str, fs) > w - 2 * k) fs -= 0.5 * k;
    return fs;
  }
  function wrapLines(font, str, w, fs, k) {
    k = k || 1;
    const lines = [];
    String(str).split('\n').forEach(par => {
      let cur = '';
      for (const ch of par) {
        if (font.widthOfTextAtSize(cur + ch, fs) > w - 2 * k && cur) { lines.push(cur); cur = ch; } else cur += ch;
      }
      lines.push(cur);
    });
    return lines;
  }
  function drawCheck(page, rgb, cx, cy, size) {
    const s = size, c = rgb(0.1, 0.1, 0.1), t = Math.max(1.2, s * 0.14);
    const p1 = { x: cx - s * 0.32, y: cy + s * 0.02 }, p2 = { x: cx - s * 0.08, y: cy - s * 0.3 }, p3 = { x: cx + s * 0.38, y: cy + s * 0.34 };
    page.drawLine({ start: p1, end: p2, thickness: t, color: c });
    page.drawLine({ start: p2, end: p3, thickness: t, color: c });
  }

  /* ---------- 서명 이미지 보정 (여백 크롭 + 획 굵기 보강) ----------
   *  서명패드(canvas) PNG 는 여백이 넓고 선이 얇아 칸에 맞추면 거의 안 보임.
   *   1) 투명/흰 여백을 잘라내고(크롭)  2) 획을 굵게(팽창) 만든 뒤  3) 짙은 먹색으로 통일해 칸에 크게 채움
   *  브라우저(Canvas) 전용 — Canvas 가 없거나 실패하면 원본 PNG 로 그리고 render 에서 겹쳐 그리기로 굵기를 보강.
   *  spec sign 필드 옵션: "signScale"(칸 대비 배율, 기본 SIGN_FIT), "signThick"(추가 굵기 pt, 기본 SIGN_THICK, 0=끔) */
  const SIGN_FIT = 1.12;     // 서명을 칸보다 살짝 크게(바깥 여백으로 약간 넘침 허용)
  const SIGN_THICK = 0.8;    // 최종 PDF 에서 획이 늘어날 두께(pt)
  const INK = '#111111';
  function _mkCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    return null;
  }
  async function _canvasToPng(cv) {
    if (cv.convertToBlob) return new Uint8Array(await (await cv.convertToBlob({ type: 'image/png' })).arrayBuffer());
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }
  // 서명 PNG → { cv: 먹색 잉크만 남긴 크롭 canvas, w, h } (잉크가 없으면 null)
  async function loadInk(bytes) {
    if (typeof createImageBitmap === 'undefined') return null;
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const W = bmp.width, H = bmp.height;
    const src = _mkCanvas(W, H); if (!src) return null;
    const sctx = src.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(bmp, 0, 0);
    const im = sctx.getImageData(0, 0, W, H), d = im.data;
    // 불투명 흰 배경이면 밝기로, 투명 배경이면 알파로 잉크 판정 → 알파 마스크로 통일
    let opaqueBg = true;
    for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) { opaqueBg = false; break; }
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let a = d[i + 3];
      if (opaqueBg) a = Math.max(0, Math.min(255, Math.round((255 - (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11)) * 1.4)));
      d[i] = d[i + 1] = d[i + 2] = 17; d[i + 3] = a;
      if (a > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    sctx.putImageData(im, 0, 0);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const cv = _mkCanvas(w, h); cv.getContext('2d').drawImage(src, x0, y0, w, h, 0, 0, w, h);
    return { cv, w, h };
  }
  // 크롭된 잉크를 반지름 d(px)만큼 팽창(획 굵게) → PNG 바이트 + 크기
  async function thickenInk(ink, d) {
    const pad = Math.ceil(d) + 1, w = ink.w + 2 * pad, h = ink.h + 2 * pad;
    const cv = _mkCanvas(w, h), ctx = cv.getContext('2d');
    const steps = Math.max(8, Math.min(24, Math.ceil(d * 6)));
    for (const rad of d > 1.5 ? [d, d * 0.5, 0] : [d, 0]) {
      for (let i = 0; i < (rad ? steps : 1); i++) {
        const a = (i / steps) * Math.PI * 2;
        ctx.drawImage(ink.cv, pad + Math.cos(a) * rad, pad + Math.sin(a) * rad);
      }
    }
    return { bytes: await _canvasToPng(cv), w, h, pad };
  }

  /**
   * opts: { PDFLib, fontkit, pdfBytes, fontBytes | font, spec, values:{texts,checks,signs}, signBytes:{canvasId:Uint8Array}, skipReview?, debug? }
   * 반환: { pdfDoc, report:{drawn:[], skipped:[]} }
   */
  async function render(opts) {
    const { PDFLib, spec, values } = opts;
    const { PDFDocument, rgb } = PDFLib;
    const pdfDoc = await PDFDocument.load(opts.pdfBytes);
    let font = opts.font;
    if (!font) { pdfDoc.registerFontkit(opts.fontkit); font = await pdfDoc.embedFont(opts.fontBytes); }
    const pages = pdfDoc.getPages();
    const color = rgb(50 / 255, 50 / 255, 50 / 255);
    const imgCache = {};
    const getImg = async id => {
      if (imgCache[id] !== undefined) return imgCache[id];
      const b = opts.signBytes && opts.signBytes[id];
      return (imgCache[id] = b ? await pdfDoc.embedPng(b) : null);
    };
    // 보정된 서명: 크롭 + 팽창 → { img, w, h } (칸 크기 bw×bh 에 맞춰 팽창량 결정). 실패하면 null
    const inkCache = {}, thickCache = {};
    const getSmartSign = async (id, bw, bh, k, thickPt) => {
      try {
        const b = opts.signBytes && opts.signBytes[id]; if (!b || opts.rawSign) return null;
        if (inkCache[id] === undefined) inkCache[id] = await loadInk(b);
        const ink = inkCache[id]; if (!ink) return null;
        const r = Math.min(bw / ink.w, bh / ink.h);                       // 크롭본을 칸에 맞출 때의 배율
        let dpx = (thickPt * k / 2) / r;                                  // 추가 굵기를 원본 픽셀로 환산
        dpx = Math.max(0, Math.min(dpx, ink.h * 0.07, 40));
        const key = id + '|' + (Math.round(dpx * 2) / 2);
        if (!thickCache[key]) {
          const t = dpx > 0.3 ? await thickenInk(ink, Math.round(dpx * 2) / 2) : { bytes: await _canvasToPng(ink.cv), w: ink.w, h: ink.h, pad: 0 };
          thickCache[key] = { img: await pdfDoc.embedPng(t.bytes), w: t.w, h: t.h, pad: t.pad, inkW: ink.w, inkH: ink.h };
        }
        return thickCache[key];
      } catch (e) { return null; }
    };
    const report = { drawn: [], skipped: [] };
    const texts = values.texts || {}, checks = values.checks || new Set(), signs = values.signs || {};
    const consentAll = checks.has('consent.*.agree');   // 와일드카드: spec 의 모든 consent.***.agree 체크

    // 페이지 크기가 spec 과 다르면(예: 스캔본 2550x3561) 비율 보정
    const scaleOf = pg => {
      const sz = pg.getSize();
      return { sx: sz.width / (spec.pageWidth || sz.width), sy: sz.height / (spec.pageHeight || sz.height) };
    };

    for (const f of spec.fields) {
      if (opts.skipReview && f.needsReview) continue;
      // 조건부 칸: "when" 에 나열된 체크 키 중 하나라도 켜져 있어야 그림 (디버그 모드는 항상 그림)
      if (f.when && !opts.debug && !f.when.some(k => checks.has(k))) continue;
      const page = pages[f.page - 1];
      if (!page) { report.skipped.push([f.key, 'no-page']); continue; }
      const { sx, sy } = scaleOf(page);
      const k = sx;                                   // 글자·굵기·여백 배율 (스캔본 보정, 일반 PDF 는 1)
      const B = bb => ({ x: bb.x * sx, y: bb.y * sy, w: bb.w * sx, h: bb.h * sy });
      const b = B(f);
      b.x += (f.dx || 0) * k; b.y += (f.dy || 0) * k;   // 필드별 위치 미세조정 (pt, +dy = 위로)
      // 글씨 굵게: 폰트에 볼드가 없어 같은 글자를 아주 조금씩 겹쳐 그림 (필드 "bold" > opts.bold > 기본 0.3pt, 0 이면 끔)
      const boldAmt = (f.bold != null ? f.bold : (opts.bold != null ? opts.bold : 0.3)) * k;
      const drawTxt = (pg, str, o) => {
        pg.drawText(str, { ...o, font, color });
        if (boldAmt > 0) {
          pg.drawText(str, { ...o, x: o.x + boldAmt, font, color });
          pg.drawText(str, { ...o, x: o.x + boldAmt / 2, y: o.y + boldAmt * 0.6, font, color });
        }
      };

      // 디버그: 칸 테두리(분홍=needsReview, 파랑=확정) + 필드 키
      if (opts.debug) {
        page.drawRectangle({ x: b.x, y: b.y, width: b.w, height: b.h, borderWidth: 0.4 * k,
          borderColor: f.needsReview ? rgb(1, 0.2, 0.6) : rgb(0, 0.55, 1) });
        (f.cells || []).forEach(c0 => {
          const c = B(c0);
          page.drawRectangle({ x: c.x, y: c.y, width: c.w, height: c.h, borderWidth: 0.3 * k, borderColor: rgb(0.6, 0.6, 0.6) });
        });
        page.drawText(f.key, { x: b.x + 1, y: b.y + b.h + 0.5, size: 4 * k, font, color: rgb(0.8, 0, 0) });
      }

      if (f.type === 'text' || f.type === 'multiline') {
        const v = texts[f.key]; if (!v) continue;
        // "cover": true → 양식에 인쇄된 안내 글씨를 흰색으로 가린 뒤 기입 (값이 있을 때만)
        if (f.cover) page.drawRectangle({ x: b.x + 1.5 * k, y: b.y + 1.5 * k, width: b.w - 3 * k, height: b.h - 3 * k, color: rgb(1, 1, 1) });
        // 가로 정렬: spec 필드의 "align" = "left"(기본) | "center" | "right"  (right 는 칸 오른쪽 끝에 붙임)
        const alignX = (str, fs) => {
          const tw = font.widthOfTextAtSize(str, fs);
          if (f.align === 'center') return b.x + (b.w - tw) / 2;
          if (f.align === 'right')  return b.x + b.w - tw - (f.padRight != null ? f.padRight : 1.5) * k;
          return b.x + 1.5 * k;
        };
        if (f.type === 'multiline') {
          let fs = 10 * k, lines = wrapLines(font, v, b.w, fs, k);
          while (lines.length * fs * 1.25 > b.h && fs > 6.5 * k) { fs -= 0.5 * k; lines = wrapLines(font, v, b.w, fs, k); }
          const lh = fs * 1.25, total = lines.length * lh;
          lines.forEach((ln, i) => {
            // 세로 가운데 정렬 (spec 필드에 "valign":"middle"), 기본은 위쪽 정렬
            const y = f.valign === 'middle'
              ? b.y + b.h / 2 + total / 2 - lh * (i + 0.5) - fs * 0.38
              : b.y + b.h - fs * 1.1 - i * lh;
            if (y < b.y - 1) return;
            drawTxt(page, ln, { x: alignX(ln, fs), y, size: fs });
          });
          if (total > b.h) report.skipped.push([f.key, 'overflow-clipped']);
        } else {
          const fs = fitSize(font, v, b.w, b.h, f.fontSize, null, k);   // spec 필드의 "fontSize" = 최대 글자 크기(기본 11)
          drawTxt(page, v, { x: alignX(v, fs), y: b.y + (b.h - fs) / 2 + fs * 0.12, size: fs });
        }
        report.drawn.push(f.key);
      } else if (f.type === 'digits') {
        const raw = texts[f.key]; if (!raw) continue;
        const v = String(raw).replace(/[^0-9A-Za-z]/g, '');   // 하이픈·공백 제거 (계좌번호 등)
        if (!v) continue;
        const cells = f.cells || [];
        [...v].slice(0, cells.length).forEach((ch, i) => {
          const c = B(cells[i]); const fs = Math.min(12 * k, c.h * 0.6, c.w * 0.8);
          const cw = font.widthOfTextAtSize(ch, fs);
          drawTxt(page, ch, { x: c.x + (c.w - cw) / 2, y: c.y + (c.h - fs) / 2 + fs * 0.12, size: fs });
        });
        if (v.length > cells.length) report.skipped.push([f.key, 'digits-overflow']);
        report.drawn.push(f.key);
      } else if (f.type === 'check') {
        if (!(checks.has(f.key) || (consentAll && CONSENT_RE.test(f.key)))) continue;
        drawCheck(page, rgb, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 1.15);
        report.drawn.push(f.key);
      } else if (f.type === 'sign') {
        const pad = signs[f.key]; if (!pad) continue;
        const raw = await getImg(pad); if (!raw) { report.skipped.push([f.key, 'no-signature']); continue; }
        // "cover": true → 인쇄된 안내 글씨("서명(인)" 등)를 흰색으로 가린 뒤 서명 (서명이 있을 때만)
        // [변경] 서명 칸은 기본적으로 덮지 않음 → 인쇄된 "(서명/인)" 글씨가 서명 뒤로 비침. 예전처럼 덮으려면 render({ coverSign:true })
        if (f.cover && opts.coverSign) page.drawRectangle({ x: b.x + 1.5 * k, y: b.y + 1.5 * k, width: b.w - 3 * k, height: b.h - 3 * k, color: rgb(1, 1, 1) });
        const fit = f.signScale != null ? f.signScale : SIGN_FIT;
        const thick = f.signThick != null ? f.signThick : (opts.signThick != null ? opts.signThick : SIGN_THICK);
        const bw = b.w * fit, bh = b.h * fit, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        const sm = await getSmartSign(pad, bw, bh, k, thick);
        if (sm) {
          // 크롭된 잉크가 칸(bw×bh)에 꽉 차도록 배율 결정 (팽창 여백 pad 는 바깥으로 약간 나옴)
          const r = Math.min(bw / sm.inkW, bh / sm.inkH);
          const w = sm.w * r, h = sm.h * r;
          page.drawImage(sm.img, { x: cx - w / 2, y: cy - h / 2, width: w, height: h });
        } else {
          // 폴백(Canvas 없음): 원본을 칸에 맞추되, 같은 이미지를 미세하게 겹쳐 그려 굵게
          const r = Math.min(bw / raw.width, bh / raw.height);
          const w = raw.width * r, h = raw.height * r, x = cx - w / 2, y = cy - h / 2;
          const o = (thick > 0 ? thick * k * 0.35 : 0);
          const offs = o > 0 ? [[0, 0], [o, 0], [-o, 0], [0, o], [0, -o], [o * .7, o * .7], [-o * .7, -o * .7], [o * .7, -o * .7], [-o * .7, o * .7]] : [[0, 0]];
          offs.forEach(([ox, oy]) => page.drawImage(raw, { x: x + ox, y: y + oy, width: w, height: h }));
        }
        report.drawn.push(f.key);
      }
    }
    // 아직 칸 단위로 측정하지 못한 예전 체크마크(중심점) — spec.marks: [{page,x,y}]
    for (const m of (spec.marks || [])) {
      const page = pages[m.page - 1]; if (!page) continue;
      // 크기: marks 에 size 가 있으면 그 값, 없으면 5페이지 동의 체크(칸 약 21×22pt → 24.6)와 동일하게
      { const mk = scaleOf(page).sx; drawCheck(page, rgb, m.x * mk, m.y * scaleOf(page).sy, (m.size || MARK_SIZE) * mk); } report.drawn.push('mark@p' + m.page);
    }
    return { pdfDoc, report };
  }

  const api = { load, upload, buildValues, sampleValues, render, splitPhone, loadInk, thickenInk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClaimSpec = api;
})(typeof window !== 'undefined' ? window : globalThis);