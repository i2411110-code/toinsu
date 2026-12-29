// ================================================
// 토스 CRM 화면 붙여넣기 → 니즈환기 리포트 생성기
// v6.8: ① 발송 2단계 이미지를 '상태 기반 맞춤형'으로 개편
//          — 암: 상단 요약(일반암·유사암·고액암 금액+상태) → 부족한 항목(유사암=갑상선암 스토리) 중심 / 적정·충분 항목은 '잘 준비되어 있어요'
//          — 뇌·심장: 생활비 비교 대신 통계 + 보장 범위(뇌출혈⊂뇌졸중⊂뇌혈관질환 등) + 진단비를 준비해야 하는 이유
//          — 실비·화재·운전자 이미지 신규: 미가입자용 비교 예시표 / 법 개정 타임라인과 가입 시점 비교
//       ② 월 생활비를 연령대별 평균으로 자동 매핑 (LIVING_BY_AGE 표에서 수정)
//       ③ 성별 선택 추가 (CRM 성별 자동 인식) — 갑상선암 통계 문구에 사용
// v6.7: ① '고객 기본정보' 화면 붙여넣기 지원 — 상담 목적(카테고리)·신청 일시·보험나이 자동 입력
//       ② 발송 2단계 '보장 분석 결과 첨부'를 카테고리별 이미지로 분리
// v6.6: 엑셀 업로드/파싱 제거 → '토스 CRM 화면 붙여넣기' 전용
// v6.5: 하단에 '+ 연령대별 적정 보험료 가이드' 토글 카드 추가
// v6.4: '분석표 이미지 복사' 버튼 색상 통일 + makeMsg() 따옴표 버그 수정
// ================================================
(function () {

  // ─── 기준금액 (만원) ───
  const RECOMMEND = {
    '질병입원의료비': 5000, '질병외래의료비': 20, '질병처방조제료': 5,
    '상해입원의료비': 5000, '상해외래의료비': 20, '상해처방조제료': 5,
    '일반암진단': 10000, '소액암(유사암)진단': 2000, '고액암진단': 5000,
    '뇌혈관질환진단': 3000, '뇌졸중질환진단': 2000, '뇌출혈질환진단': 1000,
    '허혈성심장질환진단': 3000, '급성심근경색진단': 1000,
    '질병수술': 50, '상해수술': 100, '암수술': 1000,
    '뇌혈관질환수술': 1000, '허혈성심장질환수술': 1000,
    '질병입원': 3, '상해입원': 3,
    '질병사망': 5000, '상해사망': 10000,
    '질병80%이상후유장해': 5000, '질병80%미만후유장해': 5000,
    '상해80%이상후유장해': 10000, '상해80%미만후유장해': 10000,
    '골절진단': 100, '화상진단': 100,
    '가족생활배상책임담보': 10000, '일상생활배상책임담보': 10000,
        '(가족)일상생활배상책임': 10000,
    '교통사고처리지원금': 20000, '벌금(대물)': 500, '벌금(대인)': 2000,
    '변호사선임비용': 5000, '자동차부상치료비': 30,
    '화재벌금': 2000, '보존치료': 100, '보철치료': 100,

    // ─── 항암 치료비 / n대·종 수술비 기준금액 (만원) ───
    // 아래 줄 앞의 // 를 지우고 숫자를 넣으면 그 기준으로 적정/부족/과잉이 자동 판정됩니다.
    // 비워두면(기준 없음) 가입 시 '적정', 미가입 시 '미가입'으로만 표시됩니다.
     '표적항암약물허가치료비': 10000,
     '중입자치료비': 5000,
     '세기조절방사선치료비': 2000,
     '양성자치료비': 2000,
     'CAR-T항암치료비': 5000,
     '로봇암 수술비': 1000,
     '암 수술비': 1000,            // (토스 표에 '암수술' 행이 있으면 위쪽 '암수술' 값이 사용됩니다)
     '항암방사선·약물치료비': 1000,
     'n대·종 수술비': 1000,         // 항목명이 보장명 그대로(예: '1~5종수술비')면 그 이름으로 추가
  };

  // ─── 연령별 보험료 기준 (원) ───
   const PREMIUM_STD = [
    { maxAge: 29,  low: 100000, high: 180000, over: 260000, avg: 140000 },
    { maxAge: 39,  low: 150000, high: 250000, over: 350000, avg: 200000 },
    { maxAge: 49,  low: 200000, high: 330000, over: 450000, avg: 270000 },
    { maxAge: 59,  low: 250000, high: 450000, over: 620000, avg: 350000 },
    { maxAge: 999, low: 280000, high: 480000, over: 680000, avg: 400000 },
  ];

  // ─── 보장 항목 상태(부족/적정/미가입/과잉) 판정 & 공통 메타 ───
  // EXCESS_MULTIPLIER: 권장 기준 대비 몇 배를 넘으면 '과잉'으로 볼지 (조정 가능)
  var EXCESS_MULTIPLIER = 1.5;
  var NEAR_THRESHOLD = 0.9;   // 권장기준의 90% 이상이면 '적정'으로 인정
  var ROW_STATUS_CYCLE = ['ok', 'low', 'unregistered', 'excess'];
  var ROW_STATUS_META = {
    ok:           { label: '적정',   cls: 'ok',           color: '#3182F6', bg: '#EFF6FF' },
    low:          { label: '부족',   cls: 'low',           color: '#DC2626', bg: '#FEF2F2' },
    unregistered: { label: '미가입', cls: 'unregistered',  color: '#8B95A1', bg: '#F2F4F6' },
    excess:       { label: '과잉',   cls: 'excess',        color: '#D97706', bg: '#FFFBEB' },
    none:         { label: '기준없음', cls: 'none',        color: '#64748B', bg: '#F1F5F9' },
  };
  function computeRowStatus(sum, rec) {
    if (rec === undefined) return 'none';
    if (!sum || sum <= 0) return 'unregistered';
    if (sum < rec * NEAR_THRESHOLD) return 'low';
    if (sum > rec * EXCESS_MULTIPLIER) return 'excess';
    return 'ok';
  }

  // v506: 자주 쓰는 항목 권장기준 보완 (표에 뜨지만 기준없음이던 행 판정용)
  function recommendFor(label) {
    if (RECOMMEND[label] !== undefined) return RECOMMEND[label];
    var t = String(label || '').replace(/\s+/g, '');
    if (/간호간병통합/.test(t)) return 7;
    if (/간병인.*(사용|일당)|간병.*일당/.test(t)) return 20;
    if (/중증치매.*진단/.test(t)) return 3000;
    if (/치매.*진단/.test(t)) return 2000;
    if (/치매.*간병/.test(t)) return 1000;
    if (/중환자실.*입원/.test(t)) return 10;
    if (/요양병원.*입원/.test(t)) return 2;
    if (/(질병|상해|재해)입원일당/.test(t)) return 3;
    if (/입원일당/.test(t)) return 3;
    if (/응급실/.test(t)) return 10;
    if (/깁스/.test(t)) return 20;
    if (/골절.*수술|화상.*수술/.test(t)) return 100;
    if (/질병수술비/.test(t)) return 50;
    if (/상해수술비|재해수술비/.test(t)) return 100;
    if (/임플란트/.test(t)) return 100;
    if (/크라운/.test(t)) return 50;
    if (/틀니/.test(t)) return 100;
    if (/화재.*(손해|보험금|벌금)/.test(t)) return 2000;
    if (/가전.*수리/.test(t)) return 100;
    if (/누수|급배수/.test(t)) return 500;
    return undefined;
  }

  function evalLevel(age, total) {
    const s = PREMIUM_STD.find(r => age <= r.maxAge) || PREMIUM_STD[PREMIUM_STD.length - 1];
    if (total < s.low)   return { label: '부족',     emoji: '🔴', cls: 'lv-low'  };
    if (total <= s.high) return { label: '적정',     emoji: '🟢', cls: 'lv-ok'   };
    if (total <= s.over) return { label: '다소 높음', emoji: '🟠', cls: 'lv-warn' };
    return                     { label: '과다',     emoji: '🔴', cls: 'lv-over' };
  }

  function getPeerAvgPremium(age) {
    const s = PREMIUM_STD.find(r => age <= r.maxAge) || PREMIUM_STD[PREMIUM_STD.length - 1];
    return s.avg;
  }


  // ─── ✅ 연령대별 적정 보험료 가이드 (참고용 · 소득 대비 % 기준) ───
  const AGE_GUIDE = [
    { label: '20대',     maxAge: 29,  ratio: '5~10%',   premium: '5만 ~ 10만 원',  coverage: '실손의료보험, 3대 질병(암·뇌·심장) 진단비' },
    { label: '30대',     maxAge: 39,  ratio: '10~15%',  premium: '10만 ~ 25만 원', coverage: '20대 기본 보장 + 정기/종신보험(가장인 경우), 태아/어린이보험' },
    { label: '40대',     maxAge: 49,  ratio: '12~18%',  premium: '15만 ~ 35만 원', coverage: '3대 중대질병 보장 한도 확대, 수술비/입원비 보강' },
    { label: '50대',     maxAge: 59,  ratio: '10~15%',  premium: '15만 ~ 30만 원', coverage: '노후/간병 대비, 질병 이력이 있다면 유병자 보험' },
    { label: '60대 이상', maxAge: 999, ratio: '5~10%',   premium: '10만 ~ 20만 원', coverage: '기존 보험 유지, 치매/간병보험, 유병자 보험' },
  ];

  function ageGuideIndex(age) {
    var a = Number(age) || 40;
    for (var i = 0; i < AGE_GUIDE.length; i++) {
      if (a <= AGE_GUIDE[i].maxAge) return i;
    }
    return AGE_GUIDE.length - 1;
  }

  // ================================================================
  // ✅ 경각심·니즈환기 이미지용 통계 · 기준 (v6.8)
  //    ※ 고객에게 나가는 자료이므로 매년 최신 통계로 교체하고, 사내 심의/컴플라이언스 기준에 맞는지 확인하세요.
  //    ※ 숫자·출처 문구는 아래에서만 고치면 이미지에 그대로 반영됩니다.
  // ================================================================

  // ── 월 생활비(만원) ──
  var LIVING_COST_MAN = 294;   // 가구당 월평균 소비지출(만원) — 통계청(국가데이터처) 가계동향조사 2025 연간(1인 이상 가구)
  var LIVING_DETAIL = [        // 같은 통계의 비목별 월평균(만원). 나머지는 '그 외'로 자동 계산 (전체 평균일 때만 표시)
    { label: '식료품·비주류음료', man: 44.9 },
    { label: '주거·수도·광열',   man: 36.1 },
  ];
  var LIVING_SRC = '통계청(국가데이터처) 2025년 가계동향조사 · 1인 이상 가구 월평균 소비지출';
  var LIVING_SRC_AGE = '통계청(국가데이터처) 가계동향조사 · 가구주 연령대별 월평균 소비지출';

  // ★ 연령대별 월평균 생활비(만원) — 고객 보험나이에 맞춰 자동 선택됩니다.
  //   아래 man 값은 지금 전체 평균(294)으로 채워져 있습니다.
  //   국가데이터처(KOSIS) '가계동향조사 > 가구주 연령별 가구당 월평균 가계수지' 표의 소비지출(만원)을
  //   연령대별로 확인해서 man 숫자만 바꿔 넣으세요. (숫자를 바꾸면 이미지 출처 문구도 '가구주 연령대별'로 자동 변경)
  var LIVING_BY_AGE = [
    { maxAge: 29,  label: '20대 이하', man: 150 },
    { maxAge: 39,  label: '30대',      man: 170 },
    { maxAge: 49,  label: '40대',      man: 195 },
    { maxAge: 59,  label: '50대',      man: 185 },
    { maxAge: 999, label: '60대 이상', man: 150 },
  ];
  function livingEntryForAge(age) {
    var a = Number(age) || 40;
    for (var i = 0; i < LIVING_BY_AGE.length; i++) if (a <= LIVING_BY_AGE[i].maxAge) return LIVING_BY_AGE[i];
    return LIVING_BY_AGE[LIVING_BY_AGE.length - 1];
  }
  function livingIsAgeSpecific(entry) { return !!entry && entry.man !== LIVING_COST_MAN; }
  function livingSrcFor(man) {
    return man === LIVING_COST_MAN ? LIVING_SRC : LIVING_SRC_AGE;
  }

  // ── 암 발생 확률 (기대수명까지 생존 시) — 매년 최신 통계로 교체 ──
    var CANCER_PROB = {
    F: { who: '여성', pct: 38.2, ratio: '약 3명 중 1명', life: '86.6세', n: 3, hit: 1 },
    M: { who: '남성', pct: 44.6, ratio: '약 2명 중 1명', life: '80.8세', n: 2, hit: 1 },
    src: '보건복지부·국립암센터 「2023년 국가암등록통계」(기대수명까지 생존할 경우 암 발생 확률 추정치, 2024년 기대수명 기준: 남자 80.8세·여자 86.6세)'
  };

  // 사람 아이콘 100개 중 pct만큼 색칠
  function personIcons100(pct, color) {
    var n = Math.round(pct), out = '';
    for (var i = 0; i < 100; i++) {
      var c = i < n ? color : '#DDE2E8';
      out += '<div style="width:10%;display:flex;flex-direction:column;align-items:center;margin-bottom:7px;">'
        + '<div style="width:9px;height:9px;border-radius:50%;background:' + c + ';"></div>'
        + '<div style="width:15px;height:12px;border-radius:8px 8px 3px 3px;background:' + c + ';margin-top:2px;"></div></div>';
    }
    return '<div style="display:flex;flex-wrap:wrap;margin-top:12px;">' + out + '</div>';
  }

  function cancerProbCardHTML(gender) {
    var keys = gender === 'F' ? ['F'] : gender === 'M' ? ['M'] : ['M', 'F'];
    var one = keys.length === 1;
    var panels = keys.map(function (k) {
      var p = CANCER_PROB[k];
      return '<div style="width:' + (one ? '100%' : '48.5%') + ';box-sizing:border-box;background:#F8FAFC;border-radius:14px;padding:14px 12px 8px;text-align:center;">'
        + '<div style="font-size:13px;font-weight:800;color:#4E5968;">' + p.who + '</div>'
        + '<div style="font-size:' + (one ? 40 : 32) + 'px;font-weight:800;color:#F04452;letter-spacing:-1px;line-height:1.2;margin-top:2px;">' + p.pct + '%</div>'
        + '<div style="font-size:13px;font-weight:800;color:#191F28;margin-top:2px;">' + p.ratio + '</div>'
        + '<div style="font-size:11.5px;color:#6B7684;margin-top:2px;">100명 중 ' + Math.round(p.pct) + '명 · ' + p.life + '까지 생존 시</div>'
        + personIcons100(p.pct, '#F04452')
        + '</div>';
    }).join('');
    return card(cardTitle('🎗️ 기대수명까지 살면, 암에 걸릴 확률은?',
        one ? '지금 암 발생률이 유지된다고 가정한 추정치예요.' : '남성은 약 2명 중 1명, 여성은 약 3명 중 1명이에요.')
      + '<div style="display:flex;justify-content:space-between;margin-top:14px;">' + panels + '</div>'
      + '<div style="font-size:10px;color:#A0AAB5;margin-top:8px;">출처: 국가암등록통계 2023</div>');
  }

  // ── 암 / 뇌 / 심장 이미지 설정 ──

    // 작은 사람 아이콘 n개 중 hit개만 색칠 (한 줄 타일용)
  function personIconsSmall(n, hit, color) {
    var out = '';
    for (var i = 0; i < n; i++) {
      var c = i < hit ? color : '#DDE2E8';
      out += '<div style="margin:0 4px;display:flex;flex-direction:column;align-items:center;">'
        + '<div style="width:14px;height:14px;border-radius:50%;background:' + c + ';"></div>'
        + '<div style="width:24px;height:20px;border-radius:12px 12px 5px 5px;background:' + c + ';margin-top:3px;"></div></div>';
    }
    return '<div style="display:flex;justify-content:center;margin-top:8px;">' + out + '</div>';
  }

  // 사람 이모지 n개 중 hit개만 선명하게 (나머지는 흐리게)
  function personEmojis(n, hit, emoji) {
    var out = '';
    for (var i = 0; i < n; i++) {
      out += '<span style="font-size:34px;line-height:1.3;margin:0 3px;' + (i < hit ? '' : 'opacity:0.25;') + '">' + emoji + '</span>';
    }
    return '<div style="margin-top:6px;">' + out + '</div>';
  }

  // 확률 타일 (성별 확인 시 해당 성별만, 미확인 시 남·여 위아래로 함께)
    function cancerProbTileHTML(gender) {
    var keys = gender === 'F' ? ['F'] : gender === 'M' ? ['M'] : ['M', 'F'];
    var one = keys.length === 1;
    var inner = keys.map(function (k, i) {
      var p = CANCER_PROB[k], emoji = k === 'F' ? '👩' : '👨';
      return '<div style="' + (i ? 'margin-top:10px;padding-top:10px;border-top:1px solid #FBD5D5;' : '') + '">'
        + '<div style="font-size:12.5px;font-weight:800;color:#191F28;">' + p.who + ' · ' + p.ratio + '</div>'
        + '<div style="font-size:' + (one ? 24 : 20) + 'px;font-weight:800;color:#F04452;letter-spacing:-0.5px;line-height:1.2;margin-top:3px;">' + p.pct + '%</div>'
        + personIconsSmall(p.n, p.hit, '#F04452')
        + '</div>';
    }).join('');
    var head = one
      ? '기대수명(' + CANCER_PROB[keys[0]].life + ')까지 살면 암에 걸릴 확률은?'
      : '기대수명까지 살면 암에 걸릴 확률은?';
    return '<div style="width:31.5%;box-sizing:border-box;background:#FFF5F5;border:2px solid #F04452;border-radius:14px;padding:12px 8px 10px;text-align:center;">'
      + '<div style="font-size:12px;font-weight:800;color:#DC2626;line-height:1.45;margin-bottom:8px;">' + head + '</div>'
      + inner
      + '<div style="font-size:10px;color:#A0AAB5;margin-top:8px;">국가암등록통계 2023</div>'
      + '</div>';
  }

  // 📊 소득 통계 2칸 + 🎗️ 확률 1칸을 한 카드·한 줄에
  function cancerIncomeCardHTML(cfg, gender) {
    var tiles = cfg.tiles.map(function (t) {
      return '<div style="width:31.5%;box-sizing:border-box;background:#F8FAFC;border-radius:14px;padding:14px 10px 11px;text-align:center;">'
        + '<div style="font-size:22px;font-weight:800;color:#F04452;letter-spacing:-0.5px;line-height:1.2;">' + esc(t.big) + '</div>'
        + '<div style="font-size:12.5px;font-weight:800;color:#191F28;margin-top:6px;">' + esc(t.title) + '</div>'
        + '<div style="font-size:11.5px;color:#6B7684;line-height:1.55;margin-top:6px;">' + esc(t.desc) + '</div>'
        + '<div style="font-size:10px;color:#A0AAB5;margin-top:7px;">' + esc(t.src) + '</div>'
        + '</div>';
    }).join('');
    return card(cardTitle('📊 ' + esc(cfg.statTitle))
      + '<div style="display:flex;justify-content:space-between;margin-top:12px;">' + cancerProbTileHTML(gender) + tiles + '</div>');
  }

  //    rows: [CRM 소분류명, 짧은 이름, '적정·충분일 때 보여줄 한 줄']
  var THYROID_SRC = '보건복지부·국립암센터 「2023년 국가암등록통계」(갑상선암 발생 순위, 여성 암 발생 건수) · 「2022년 국가암등록통계」(갑상선암 5년 상대생존율 100.1%, 2018~2022년 진단)';
  var RARE_SRC = '보건복지부·국립암센터 「2022년 국가암등록통계」(2018~2022년 진단, 5년 상대생존율: 췌장암 16.5%, 간암 39.4%, 폐암 40.6%)';

  // 유사암(소액암) 설명 — 갑상선암 스토리용
  var SIMILAR_NOTE = '갑상선암·기타피부암·제자리암·경계성종양은 약관상 ‘유사암(소액암)’으로 분류되는 경우가 많아요. 이 경우 일반암 진단비가 아니라 유사암 진단비 기준(보통 일반암의 10~20% 수준)으로 지급돼요. 상품 약관에 따라 달라요.';

  // 갑상선암 통계 타일 (여성 / 그 외)
  var THYROID_TILES_F = [
    { big: '2.6만명', title: '여성 갑상선암 발생', desc: '2023년 한 해 여성 26,114명이 진단받았어요. 여성 암 발생 2위예요.', src: '국가암등록통계 2023' },
    { big: '1위', title: '남녀 전체 발생 1위 암', desc: '2023년 가장 많이 발생한 암이 갑상선암이에요.', src: '국가암등록통계 2023' },
    { big: '100.1%', title: '5년 상대생존율', desc: '치료 뒤에도 오래 살아가기 때문에 치료 이후 관리·재발 대비 기간이 길어요.', src: '국가암등록통계 2022' },
  ];
  var THYROID_TILES_ALL = [
    { big: '1위', title: '남녀 전체 발생 1위 암', desc: '2023년 가장 많이 발생한 암이 갑상선암이에요.', src: '국가암등록통계 2023' },
    { big: '10~30대', title: '가장 흔한 암', desc: '10대·20대·30대에서 가장 많이 발생한 암이 갑상선암이에요.', src: '국가암등록통계 2023' },
    { big: '100.1%', title: '5년 상대생존율', desc: '치료 뒤에도 오래 살아가기 때문에 치료 이후 관리·재발 대비 기간이 길어요.', src: '국가암등록통계 2022' },
  ];
    // 고액암 카드 문구 (생존율 대신 치료비·치료 선택지 중심)
  var RARE_POINTS = [
    { icon: '💊', title: '치료 방법을 비용 때문에 좁히지 않도록',
      desc: '표적항암·면역항암 같은 신약 치료는 비용 부담이 커서 선택을 망설이는 경우가 있어요. 진단비가 있으면 치료 방법을 더 넓게 고려할 수 있어요.' },
    { icon: '🧾', title: '건강보험 밖에서 드는 비용',
      desc: '급여가 적용되지 않는 치료·검사·약제 비용은 본인이 부담해요. 항목에 따라 실손보험으로 보장받지 못하는 부분도 있어요.' },
    { icon: '🏠', title: '치료 기간 동안의 생활',
      desc: '치료가 길어질수록 소득 공백과 간병·교통비 같은 생활 지출이 함께 생겨요.' },
  ];
  var RARE_NOTE = '고액암의 범위(어떤 암이 포함되는지)와 지급 조건은 상품 약관에 따라 달라요.';

    // ★ 남성 보강 카드 설정 (확인 후 채우세요)
  var MALE_COMMON_CANCERS = ['폐암', '위암', '대장암', '전립선암', '갑상선암'];  // 순위 표기 없이 이름만
 var FEMALE_COMMON_CANCERS = ['유방암', '갑상선암', '대장암', '폐암', '위암'];  // 순위 표기 없이 이름만 (발송 전 최신 통계로 확인)
  var MALE_COMMON_SRC = '국가암등록통계';  // 연도 확인 후 보강
  var MIN_CANCER_MAN = { '일반암': null, '유사암': null, '고액암': null };  // 최소 기준(만원), 사내 기준으로 입력

    // ── 암 치료비 카드(성별별) 설정 ──
  // ※ 금액은 보도 기준 참고치예요. 고객 발송 전 병원 비급여 공시/심평원 자료로 확인하고 여기서만 고치세요.
  var CANCER_COST_CFG = {
    female: {
      label: '표적항암약물허가치료비', short: '표적항암',
      good: '표적항암제 치료비를 보험으로 대비할 수 있어요.',
      yearCostMan: 3000,   // 보도는 '수천만원'. 3,000만원은 비교용 가정치(확인 후 수정)
      tiles: [
        { big: '여성 1위', title: '유방암', desc: '2023년 여성 암 발생 1위예요.', src: '국가암등록통계 2023' },
        { big: '15~20%', title: 'HER2 양성 유방암', desc: '전체 유방암 중 이 비율이 HER2 표적항암제 치료 대상이에요.', src: '데일리팜' },
        { big: '약 1년', title: '표적치료 권고 기간', desc: '조기 HER2 양성 유방암은 수술 전·후 약 1년간 표적치료를 권고받아요.', src: '의협신문 2026' },
      ],
      points: [
        { icon: '💊', title: '수술 후에도 이어지는 표적치료', desc: '퍼제타 같은 일부 표적치료제는 수술 후 보조요법에서 건강보험이 적용되지 않아, 치료를 이어가려면 수천만원을 부담해야 하는 경우가 있어요.' },
        { icon: '📈', title: '전이·재발되면 부담이 훨씬 커져요', desc: '전이성으로 넘어가면 같은 계열 치료제를 5년 이상 반복 투여해야 하고 부담이 10배 이상 커진다는 의료진 설명이 있어요.' },
      ],
      sources: [
        '보건복지부·국립암센터 「2023년 국가암등록통계」(여성 암 발생 1위 유방암)',
        '데일리팜 「HER2 항암제 시장 2천억 돌파」(HER2 양성은 전체 유방암의 약 15~20%)',
        '의협신문 「퍼제타 수술 후 보조요법 급여화 시급」(2026, 수술 전·후 약 1년 표적치료 권고, 수술 후 보조요법 비급여)',
        '메디칼업저버 「퍼제타 병용, 10년 생존 결과 나와도 비급여권」(수술 전 30% 선별급여·수술 후 100% 본인부담, 전이 시 부담 10배 이상)',
        '뉴시스 「유방암, 여성암 1위…신규환자 연간 3만명」(2026.3, 호르몬 치료 5~10년)',
      ],
    },
    male: {
      tiles: [
        { big: '남성 1위', title: '전립선암', desc: '2023년 남성 암 발생 1위(15.0%)예요. 폐암을 제치고 처음 1위가 됐어요.', src: '국가암등록통계 2023' },
        { big: '12회·3주', title: '중입자 치료(전립선암)', desc: '세브란스병원 기준 총 12회, 약 3주간 치료해요.', src: '뉴시스 2023' },
        { big: '약 5,500만원', title: '중입자 치료비', desc: '건강보험이 적용되지 않아 전액 본인 부담이에요.', src: 'SBS Biz 2023' },
      ],
      items: [
        { label: '중입자치료비', short: '중입자', name: '중입자 치료', costMan: [5500, 5500], costText: '약 5,500만원',
          note: '전립선암 기준 · 12회 · 약 3주 · 건강보험 비적용', good: '중입자 치료비까지 대비되어 있어요.' },
        { label: '양성자치료비', short: '양성자', name: '양성자 치료', costMan: [1800, 3100], costText: '약 1,800만~3,100만원',
          note: '비급여 암종 기준 · 수주간 10~20회 안팎 · 일부 암종만 건강보험 적용', good: '양성자 치료비를 대비할 수 있어요.' },
        { label: '세기조절방사선치료비', short: '세기조절', name: '세기조절방사선(IMRT)', costMan: null, costText: '',
          note: '국내에서 널리 쓰이는 정밀 방사선 치료예요. 급여 여부와 본인 부담은 암종·병원에 따라 달라요.', good: '정밀 방사선 치료비를 대비할 수 있어요.' },
        { label: '로봇암 수술비', short: '로봇수술', name: '로봇 수술', costMan: null, costText: '',
          note: '정밀 수술 방식이에요. 급여 여부와 본인 부담은 암종·병원에 따라 달라요.', good: '로봇 수술비를 대비할 수 있어요.' },
        { label: '표적항암약물허가치료비', short: '표적항암', name: '표적항암 치료', costMan: null, costText: '',
          note: '비용과 급여 여부는 약제·암종에 따라 달라요.', good: '표적항암 치료비를 대비할 수 있어요.' },
      ],
      point: '전립선암은 원격전이가 없으면 병기와 관계없이 방사선치료를 근치 목적으로 쓸 수 있어요.',
      sources: [
        '보건복지부·국립암센터 「2023년 국가암등록통계」(남성 암 발생 1위 전립선암 15.0%)',
        '뉴시스·SBS Biz(2023.6) — 세브란스 전립선암 중입자 치료 12회·약 3주, 약 5,500만원, 건강보험 비적용',
        '뱅크샐러드 「중입자치료 비용」(한국경제 2024.1 인용 — 양성자 비급여 1코스 1,800만~3,100만원)',
        '다음뉴스 「정밀성·효과·비용…세 갈래로 발전하는 방사선·양성자·중입자 암 치료」(2025.8.28)',
        '대한의사협회지 「전립선암의 방사선치료」',
      ],
    },
  };

  var RISK_CFG = {
    cancer: {
      icon: '🎗️',
      title: '암 진단비 점검',
      jobTitle: '암 진단비 — 일반암 · 유사암 · 고액암',
      rows: [
        ['일반암진단',         '일반암', '진단 직후 치료비와 소득 공백을 함께 대비할 수 있는 핵심 담보예요.'],
        ['소액암(유사암)진단', '유사암', '갑상선암처럼 발생 빈도가 높은 암까지 대비되어 있어요.'],
        ['고액암진단',         '고액암', '치료비 부담이 큰 암에 대한 추가 대비가 되어 있어요.'],
      ],
            stages: [
        { months: 24, label: '집중치료·회복' },   // 구간 길이(개월)
        { months: 12, label: '재활·복직 준비' },
      ],
      targetMonths: 36,
      targetLabel: '3년(36개월) 치료·회복·복직 준비 기간',
      scenario: '가정: 암 진단 후 치료와 회복, 복직 준비까지 약 3년간 소득이 끊기는 경우',
      statTitle: '암, 남 얘기가 아니고 소득과 치료비가 함께 흔들립니다',
            tiles: [
        
        { big: '약 40%', title: '진단 후 실직·휴직한 암 생존자', desc: '국립암센터 조사에서 암 생존자 약 40%가 진단 후 일을 그만두거나 쉬었다고 답했어요.', src: '국립암센터 암생존자 조사 2025' },
        { big: '37.7%↑', title: '국내 암 진료비 총액 증가', desc: '2019년 약 7.4조원에서 2023년 약 10.2조원으로 4년 만에 늘었어요. 치료 부담이 해마다 커지고 있어요.', src: '건강보험심사평가원 2019→2023' },
      ],
      sources: [
        '보건복지부·국립암센터 「2023년 국가암등록통계」(기대수명까지 생존 시 암 발생 확률: 남성 44.6%·여성 38.2%)',
        '국립암센터 제82회 암정복포럼(2025.11.27) 「국가단위의 암생존자 의료·생활 전반에 관한 조사연구」 결과 (동아일보 2025.12 보도 기준)',
        '건강보험심사평가원 암 환자 연간 진료비(2019년 7조3,765억원 → 2023년 10조1,552억원, 뉴스핌 2026.7 보도 기준)',
      ],
    },
    brain: {
      icon: '🧠',
      title: '뇌혈관질환 진단비 점검',
      jobTitle: '뇌혈관질환 — 통계 · 보장범위 비교',
      rows: [
        ['뇌혈관질환진단', '뇌혈관질환', '뇌졸중은 물론 그 밖의 뇌혈관 질환까지 넓게 대비되어 있어요.'],
        ['뇌졸중질환진단', '뇌졸중',     '뇌출혈과 뇌경색(막힘)을 모두 대비할 수 있어요.'],
        ['뇌출혈질환진단', '뇌출혈',     '뇌출혈 진단 시 목돈을 받을 수 있도록 준비되어 있어요.'],
      ],
      statTitle: '뇌졸중, 한 번으로 끝나지 않습니다',
      tiles: [
        { big: '11.3만건', title: '연간 뇌졸중 발생', desc: '2023년 한 해 113,098건이 발생했어요.', src: '질병관리청 2023' },
        { big: '25.3%', title: '다시 발생한 비중', desc: '뇌졸중 4건 중 1건은 재발생이에요.', src: '질병관리청 2023' },
        { big: '19.8%', title: '발병 1년 내 사망', desc: '65세 이상은 31.2%로 더 높아요.', src: '질병관리청 2023' },
      ],
      note: '',
      // 질환별 진료 환자 수·1인당 진료비 (건강보험심사평가원 2022). costMan 은 알고 있는 값만 넣으세요(없으면 null).
      patientsTitle: '질환별 환자 수와 치료비',
      patientsSub: '뇌졸중 환자 10명 중 8명 이상은 뇌경색, 뇌출혈은 약 6분의 1이에요.',
      patients: [
        { name: '뇌졸중',   n: 634177, costMan: 385.6 },
        { name: '뇌경색',   n: 520895, costMan: null },
        { name: '뇌출혈',   n: 102127, costMan: null },
      ],
      patientsBase: 634177,
      patientsNote: '진료비는 건강보험 급여 기준 1인당 평균이에요. 비급여·재활·소득 공백은 포함되지 않아 실제 부담은 더 커질 수 있어요.',
      whyTitle: '왜 ‘뇌혈관질환’ 진단비를 준비해야 할까요?',
      whySub: '같은 뇌 질환이라도 담보 이름에 따라 보장받는 범위가 달라져요.',
      ladder: [
        { label: '뇌혈관질환진단', range: '가장 넓음', w: 100, desc: '뇌출혈·뇌경색뿐 아니라 그 밖의 뇌혈관 질환까지 포함돼요.' },
        { label: '뇌졸중질환진단', range: '중간',     w: 68,  desc: '뇌출혈과 뇌경색이 대상이에요.' },
        { label: '뇌출혈질환진단', range: '가장 좁음', w: 38,  desc: '터지는 뇌출혈만 대상이에요. 환자가 훨씬 많은 뇌경색은 해당되지 않아요.' },
      ],
      closingNeed: '범위가 넓은 담보부터 확인하면 같은 비용으로 더 넓게 대비할 수 있어요.',
      closingGood: '진단비는 치료비뿐 아니라 재활·회복 기간의 소득 공백을 메우는 목적이에요. 지금 구성이 그 역할을 하고 있어요.',
      scopeGap: {
        '뇌졸중질환진단': '뇌출혈·뇌경색이 대상이에요. 뇌동맥류·뇌혈관 협착 같은 그 밖의 뇌혈관질환으로 진단받으면 지급 대상이 아닐 수 있어요.',
        '뇌출혈질환진단': '터지는 뇌출혈만 대상이에요. 환자가 훨씬 많은 뇌경색(막힘)이나 그 밖의 뇌혈관질환은 지급 대상이 아닐 수 있어요.',
      },

      sources: [
        '질병관리청 「2023 심뇌혈관질환 발생통계」(뇌졸중 113,098건, 재발생 비중 25.3%, 1년 치명률 19.8%, 65세 이상 31.2%)',
        '건강보험심사평가원 「2022년 진료 현황」(뇌졸중 환자 634,177명 · 뇌경색 520,895명 · 뇌출혈 102,127명, 1인당 진료비 뇌졸중 385.6만원)',
      ],
    },
    heart: {
      icon: '❤️',
      title: '심장질환 진단비 점검',
      jobTitle: '심장질환 — 통계 · 보장범위 비교',
      rows: [
        ['허혈성심장질환진단', '허혈성심장질환', '협심증까지 포함해 넓은 범위의 심장 질환에 대비되어 있어요.'],
        ['급성심근경색진단',   '급성심근경색',   '급성심근경색 진단 시 목돈을 받을 수 있도록 준비되어 있어요.'],
        ['허혈성심장질환수술', '심장질환 수술비', '혈관 치료·수술이 필요할 때의 비용까지 대비되어 있어요.'],
      ],
      statTitle: '한 번 막히면, 그 뒤 1년이 승부입니다',
      tiles: [
        { big: '3.5만건', title: '연간 심근경색 발생', desc: '2023년 34,768건, 이 중 약 75%가 남성이에요.', src: '질병관리청 2023' },
        { big: '8.9%', title: '발병 30일 내 사망', desc: '급성기 한 달 안에 10명 중 1명 가까이 사망해요.', src: '질병관리청 2023' },
        { big: '16.1%', title: '발병 1년 내 사망', desc: '남성 13.5% · 여성 23.6%. 환자 중 9.6%는 재발 사례예요.', src: '질병관리청 2023' },
      ],
      note: '',
      whyTitle: '왜 ‘허혈성심장질환’ 진단비를 준비해야 할까요?',
            matrixTitle: '같은 심장 질환, 담보에 따라 지급이 갈려요',
      matrixSub: '협심증과 급성심근경색을 예로 비교해 봤어요.',
      matrixCols: ['허혈성심장질환진단', '급성심근경색진단'],
      matrixColNames: ['허혈성심장질환 진단비', '급성심근경색 진단비'],
      matrix: [
        { name: '협심증',       desc: '혈관이 좁아져 가슴 통증이 생기는 상태', pay: [true, false] },
        { name: '급성심근경색', desc: '혈관이 갑자기 완전히 막히는 응급 상태', pay: [true, true]  },
      ],
      matrixNote: '지급 여부는 상품 약관의 질병 분류 기준에 따라 달라질 수 있어요.',
      whySub: '같은 심장 질환이라도 담보 이름에 따라 보장받는 범위가 달라져요.',
      ladder: [
        { label: '허혈성심장질환진단', range: '넓음',   w: 100, desc: '협심증·심근경색 등 심장 혈관이 좁아지거나 막히는 질환이 폭넓게 포함돼요.' },
        { label: '급성심근경색진단',   range: '좁음',   w: 55,  desc: '혈관이 갑자기 완전히 막히는 급성심근경색만 대상이에요. 협심증은 해당되지 않는 경우가 많아요.' },
        { label: '허혈성심장질환수술', range: '치료 단계', w: null, desc: '혈관 치료·수술이 필요할 때 지급되는 담보예요. 진단비와 별도로 확인이 필요해요.' },
      ],
      closingNeed: '범위가 넓은 진단비부터 확인하면 같은 비용으로 더 넓게 대비할 수 있어요.',
      closingGood: '진단비는 치료비뿐 아니라 회복 기간의 소득 공백을 메우는 목적이에요. 지금 구성이 그 역할을 하고 있어요.',

            scopeGap: {
        '급성심근경색진단':   '급성심근경색만 대상이에요. 협심증 등 심근경색이 아닌 허혈성 심장질환으로 진단받으면 지급 대상이 아닐 수 있어요.',
        '허혈성심장질환수술': '수술·시술을 받을 때 지급되는 담보예요. 진단 단계의 목돈은 진단비로 따로 준비해야 해요.',
      },
      sources: [
        '질병관리청 「2023 심뇌혈관질환 발생통계」(심근경색증 34,768건, 30일 치명률 8.9%, 1년 치명률 16.1%, 재발 비중 9.6%)',
        '담보별 보장 범위는 한국표준질병사인분류(KCD)와 상품 약관의 정의에 따라 다를 수 있습니다',
      ],
    },
  };

  // ── 실손의료비 이미지 설정 ──
  var MED_CFG = {
    icon: '🏥',
    title: '실손의료비 점검',
    jobTitle: '실손의료비 — 가입/미가입 비교 예시표',
    rows: [
      ['질병입원의료비', '질병 입원', '질병으로 입원해도 병원비 걱정 없이 치료받을 수 있어요.'],
      ['질병외래의료비', '질병 통원', '통원 치료비 본인부담도 돌려받을 수 있어요.'],
      ['질병처방조제료', '질병 처방', '약값 본인부담도 대비되어 있어요.'],
      ['상해입원의료비', '상해 입원', '다쳐서 입원해도 병원비를 돌려받을 수 있어요.'],
      ['상해외래의료비', '상해 통원', '사고로 인한 통원 치료비도 대비되어 있어요.'],
      ['상해처방조제료', '상해 처방', '사고 후 약값도 대비되어 있어요.'],
    ],
    // 5세대 기준 예시(만원): pay/nonpay = 건강보험 적용 후 본인이 부담하는 급여/비급여 금액
    examples: [
      { tag: '비중증 비급여', title: '맹장염 수술 · 입원 5일',
        pay: 200, nonpay: 100, payRate: 0.8, nonpayRate: 0.5,
        rateNote: '입원 급여 자기부담 20% · 비중증 비급여 자기부담 50%',
        special: '비중증 비급여 특약 가입 가정' },
      { tag: '중증 비급여', title: '암 수술 · 입원 10일 (상급종합병원)',
        pay: 100, nonpay: 700, payRate: 0.8, nonpayRate: 0.7,
        rateNote: '입원 급여 자기부담 20% · 중증 비급여 자기부담 30%',
        special: '중증 비급여 특약 가입 가정' },
    ],
    sources: [
      '금융위원회 「5세대 실손의료보험 출시」 보도자료(2026.5.6) — 입원 급여 자기부담 20%, 중증 비급여 자기부담 30%·연 5,000만원 한도, 비중증 비급여 자기부담 50%·연 1,000만원 한도',
    ],
  };

  // ── 화재 이미지 설정 ──
  var FIRE_CFG = {
    icon: '🔥',
    title: '화재·배상책임 점검',
    jobTitle: '화재(실화) 배상책임 — 법 개정 · 비교 예시표',
    liabLabels: ['일상생활배상책임담보', '가족생활배상책임담보', '(가족)일상생활배상책임'],
    fineLabel: '화재벌금',
    fireLiabLabel: '실화(화재)배상책임',   // 화재보험 증권의 '화재(실화)배상책임' 담보
    damageMan: 5000,   // 예시표 가정: 이웃집 피해액(만원)
    events: [
      { date: '2007.08.30', title: '헌법재판소 ‘경과실 실화 면책’ 헌법불합치', desc: '가벼운 실수로 낸 불은 이웃에 배상하지 않아도 되던 기존 규정이 위헌 결정을 받았어요.' },
      { date: '2009.05.08', title: '실화책임법 전부 개정', desc: '이제는 가벼운 실수로 낸 불이어도 이웃 피해에 배상책임이 생겨요. (중대한 과실이 없으면 법원에 배상액 경감 청구 가능)' },
    ],
    goodLine: '이웃에게 번질 수 있는 실화 배상책임까지 대비되어 있어요.',
    sources: [
      '헌법재판소 2007. 8. 30. 선고 2004헌가25 결정(실화책임에 관한 법률 헌법불합치)',
      '「실화책임에 관한 법률」 전부개정(법률 제9648호, 2009. 5. 8. 시행)',
      '예시표의 피해액·보상 내용은 이해를 돕기 위한 가정이며, 실제 보상은 약관과 과실 정도에 따라 달라집니다',
    ],
  };

  // ── 운전자보험 이미지 설정 ──
  var DRIVER_CFG = {
    icon: '🚗',
    title: '운전자보험 점검',
    jobTitle: '운전자보험 — 법 개정 타임라인 · 가입 시점 비교',
    rows: [
      ['교통사고처리지원금', '교통사고처리지원금', '형사합의금 부담을 대비할 수 있어요.'],
      ['벌금(대인)',         '벌금(대인)',         '사람을 다치게 한 사고의 벌금을 대비할 수 있어요.'],
      ['벌금(대물)',         '벌금(대물)',         '물건 피해 사고의 벌금을 대비할 수 있어요.'],
      ['변호사선임비용',     '변호사선임비용',     '형사 절차에서 변호사 비용을 대비할 수 있어요.'],
    ],
    finePeakMan: 3000,   // 어린이보호구역 어린이 상해 시 벌금 상한(만원)
        events: [
      { date: '2009-02-26', show: '2009.02.26', title: '교통사고처리특례법 일부 위헌 결정',
        desc: '보험에 가입했어도 중상해 사고는 형사처벌 대상이 될 수 있게 되어, 교통사고처리지원금(형사합의금) 대비가 중요해졌어요.',
        short: '형사합의금 대비 필요', miss: '교통사고처리지원금(형사합의금) 담보가 없거나 부족할 수 있어요.' },
      { date: '2020-03-25', show: '2020.03.25', title: '민식이법 시행',
        desc: '어린이보호구역 어린이 상해: 징역 1~15년 또는 벌금 500만~3,000만원 / 사망: 무기 또는 3년 이상 징역. 이후 운전자 벌금 담보 한도도 3,000만원까지 확대됐어요.',
        short: '민식이법', miss: '벌금(대인) 한도가 최대 3,000만원에 못 미칠 수 있어요.' },
      { date: '2022-07-12', show: '2022.07.12', title: '보행자 보호 의무 강화 (우회전·횡단보도 일시정지)',
        desc: '횡단보도를 건너려는 보행자가 있을 때도 일시정지해야 하고, 보행자우선도로·아파트단지 등으로 보호 의무가 넓어졌어요. 어기고 사고가 나면 12대 중과실로 형사처벌 대상이 될 수 있어요.',
        short: '보행자 보호 의무 강화', miss: '형사합의금·벌금·변호사비용 한도가 지금 기준에 충분한지 확인이 필요해요.' },
      { date: '2025-12-01', show: '2025.12~', kind: 'terms', title: '변호사선임비용 담보 약관 개정 (금융당국 권고)',
        desc: '재판 단계(1·2·3심)별 한도로 나뉘고 자기부담 50%가 붙는 상품이 판매되고 있어요. (보험사별 시행 시점 상이)',
        short: '변호사선임비용 약관 개정', miss: '이 계약은 이전 약관이 유지돼요. 다만 새 상품으로 바꾸면 새 조건(자기부담 50%)이 적용될 수 있어요.' },
    ],
    sources: [
      '헌법재판소 2009. 2. 26. 결정(교통사고처리특례법 제4조 제1항 위헌)',
      '「특정범죄 가중처벌 등에 관한 법률」 제5조의13(2020. 3. 25. 시행, 어린이보호구역 어린이 사상 사고 가중처벌)',
      '보험연구원·손해보험업계 자료(자동차보험은 벌금·변호사선임비용·교통사고처리지원금 미보장, 실손 담보는 중복 보상 불가)',
            '「도로교통법」 개정(2022. 7. 12. 시행, 보행자 보호 의무 강화)',
      '금융당국 운전자보험 변호사선임비용 담보 개정 권고(2025.11, 언론 보도 기준) 및 보험사별 개정 약관',
    ],
  };

  var CAT_IMG_MAX = 6;   // 일반 카테고리 이미지 한 장당 최대 항목 수 (넘으면 자동 분할)
  var CAT_IMG_SKIP = ['항암 치료비'];  // 필수 보장 분석(4단계) 이미지와 중복되는 대분류

  // ─── 날짜/시간 포맷 헬퍼 (신청 내역 체크 멘트용) ───
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function formatKoreanDateTime(d) {
    d = d || new Date();
    var days = ['일', '월', '화', '수', '목', '금', '토'];
    var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    var dow = days[d.getDay()];
    var h = d.getHours();
    var ampm = h < 12 ? '오전' : '오후';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    var min = d.getMinutes();
    return y + '-' + pad2(m) + '-' + pad2(day) + ' (' + dow + ') ' + ampm + ' ' + h12 + '시 ' + min + '분';
  }

  // ─── 로그인한 어드바이저 이름 가져오기 ───
  function getCurrentAdvisorName() {
    if (window.currentUserDisplayName && window.currentUserDisplayName.trim()) {
      return window.currentUserDisplayName.trim();
    }
    var el = document.getElementById('main-user-name');
    if (el) {
      var name = el.textContent.replace(/님$/, '').trim();
      if (name && name !== '설계사') return name;
    }
    return '어드바이저';
  }

    // ================================================================
  // ✅ 내 명함 등록 / 수정 / 복사 (어드바이저별 브라우저 저장)
  // ================================================================
  var CARD_MAX_PX = 1200;
  function cardKey() { return 'rptex-bizcard:' + getCurrentAdvisorName(); }
  function loadBizCard() { try { return localStorage.getItem(cardKey()) || ''; } catch (e) { return ''; } }
  function saveBizCard(url) { try { localStorage.setItem(cardKey(), url); return true; } catch (e) { return false; } }
  function clearBizCard() { try { localStorage.removeItem(cardKey()); } catch (e) {} }

  // 업로드한 파일 → 크기를 줄인 JPEG dataURL
  function fileToCardDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        var img = new Image();
        img.onerror = reject;
        img.onload = function () {
          var s = Math.min(1, CARD_MAX_PX / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.round(img.width * s);
          c.height = Math.round(img.height * s);
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.88));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderBizCard() {
    var box = document.getElementById('rptex-card-box');
    if (!box) return;
    var url = loadBizCard();
    box.innerHTML = url
      ? '<img src="' + url + '" alt="내 명함" style="max-width:260px;width:100%;border:1px solid #E2E8F0;border-radius:10px;display:block;">'
        + '<div class="rptex-flow-actions">'
        + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#3182F6;" onclick="window.rptExCopyBizCard()"><i class="bi bi-image"></i> 명함 이미지 복사</button>'
        + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#64748B;" onclick="window.rptExPickBizCard()">명함 변경</button>'
        + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#94A3B8;" onclick="window.rptExDeleteBizCard()">삭제</button>'
        + '</div>'
      : '<div class="rptex-flow-note" style="display:block;margin-bottom:8px;">등록된 명함이 없어요. 한 번만 등록해 두면 계속 쓸 수 있어요.</div>'
        + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#3182F6;" onclick="window.rptExPickBizCard()"><i class="bi bi-upload"></i> 내 명함 등록</button>';
    if (typeof exState !== 'undefined' && exState && exState.openStep === 3 && typeof renderReportLink === 'function') renderReportLink();
  }

  window.rptExPickBizCard = function () {
    var f = document.getElementById('rptex-card-file');
    if (f) f.click();
  };

  window.rptExBizCardChosen = async function (input) {
    var file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    if (!/^image\//.test(file.type)) return showToast('이미지 파일만 등록할 수 있어요.');
    try {
      var url = await fileToCardDataUrl(file);
      if (!saveBizCard(url)) return showToast('저장 공간이 부족해요. 더 작은 이미지로 시도해 주세요.');
      renderBizCard();
      showToast('✅ 명함이 등록되었습니다.');
    } catch (e) {
      console.error(e);
      showToast('명함을 읽지 못했어요. 다른 이미지로 시도해 주세요.');
    }
  };

  window.rptExDeleteBizCard = function () {
    if (!confirm('등록된 명함을 삭제할까요?')) return;
    clearBizCard();
    renderBizCard();
  };

  window.rptExCopyBizCard = function () {
    var url = loadBizCard();
    if (!url) { showToast('먼저 명함을 등록해 주세요.'); return Promise.resolve(false); }
    return new Promise(function (resolve) {
    var img = new Image();
    img.onerror = function () { showToast('명함 이미지를 읽지 못했어요.'); resolve(false); };
    img.onload = function () {
      var c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob(async function (blob) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast('✅ 명함 이미지가 복사되었습니다!\n카카오톡 채팅창에 붙여넣기(Ctrl+V) 하세요.');
          resolve(true);
        } catch (e) {
          var a = document.createElement('a');
          a.href = c.toDataURL('image/png');
          a.download = '명함.png';
          a.click();
          alert('📥 클립보드 복사가 차단되어 이미지를 다운로드했습니다.\n카카오톡에 직접 첨부해주세요.');
          resolve(false);
        }
      }, 'image/png');
    };
    img.src = url;
    });
  };

  // ================================================================
  // ✅ 카톡 발송 순서 멘트 빌더
  // 1) 인사 → 2) 분석표 이미지 첨부 → 3) 신청내역 체크 →
  // 4) 필수보장 이미지 첨부 → 5) 상담안내/질문
  // ================================================================

  // 카테고리 고객용 표현·약속 3줄·질문 첫 줄 (개선안 문구)
  var CATEGORY_PURPOSE = {
    '또래월보험비교': '또래 월 보험료 비교',
    '실비부족': '실비 보장 점검',
    '종합분석': '보험 종합 점검',
    '보장부족': '보장 부족 점검',
    '보장과잉': '보험료 과잉 점검'
  };
  var CATEGORY_PROMISE = {
    '또래월보험비교': '▪ 또래 평균과 내 보험료·보장 수준 비교\n▪ 보험료 대비 보장이 비어 있는 곳 확인\n▪ 유지할 부분과 조정할 부분 구분',
    '실비부족': '▪ 실비 한도와 실제 진료비 부담 확인\n▪ 입원·통원·처방 중 비어 있는 부분 확인\n▪ 유지할 부분과 보완할 부분 구분',
    '종합분석': '▪ 보험료 수준과 보장 구성 함께 확인\n▪ 부족하거나 겹치는 보장 확인\n▪ 유지할 부분과 조정할 부분 구분',
    '보장부족': '▪ 큰 병·수술처럼 목돈 드는 항목의 공백 확인\n▪ 지금 보장으로 감당 가능한 범위 확인\n▪ 우선 채울 부분과 그대로 둘 부분 구분',
    '보장과잉': '▪ 겹치는 보장과 보험료 부담 확인\n▪ 줄여도 되는 부분과 지켜야 할 부분 구분\n▪ 조정 시 보장 변화까지 함께 확인'
  };
  var CATEGORY_ASK = {
    '또래월보험비교': '또래와 비교해 보시니, 어떤 부분이 가장 궁금하셨어요?',
    '실비부족': '실비 쪽에서 지금 가장 걸리는 부분이 있으셨어요?',
    '종합분석': '보시면서 어떤 부분이 가장 궁금하셨어요?',
    '보장부족': '보장 쪽에서 지금 가장 걱정되는 부분이 있으셨어요?',
    '보장과잉': '보험료 쪽에서 지금 가장 걸리는 부분이 있으셨어요?'
  };
  function flowMissing(state) {
    var miss = [];
    if (!state || !state.categoryConfirmed || !CATEGORY_PURPOSE[state.category]) miss.push('상담 카테고리');
    if (!state || !String(state.applyDateTime || '').trim()) miss.push('신청 일시');
    return miss;
  }
  function refreshFlowWarn() {
    var el = document.getElementById('rptex-meta-warn');
    if (!el) return;
    var miss = flowMissing(gState);
    if (!gState || !miss.length) { el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = 'block';
    el.textContent = '⚠ ' + miss.join(' · ') + '이(가) 비어 있어요. 고객 기본정보 화면을 붙여넣거나 위에서 직접 입력해 주세요. 입력 전에는 인사·신청내역·상담 질문 멘트를 복사할 수 없어요.';
  }

  // STEP 1. 인사 멘트
  function buildGreetingMsg(state) {
    var name = state.customerName || '고객';
    var purpose = CATEGORY_PURPOSE[state.category] || '보험 점검';
    var advisorName = getCurrentAdvisorName();
    var who = (advisorName && advisorName !== '어드바이저')
      ? advisorName + ' 어드바이저입니다.' : '어드바이저입니다.';
    var lines = [];
    lines.push('안녕하세요! ' + name + '님.');
    lines.push('');
    lines.push('토스 앱으로 신청하신 ' + purpose + ' 상담을 맡은 ' + who);
    lines.push('');
    lines.push(loadBizCard()
      ? '먼저 제 명함 보내드리며, 기존 보험 분석 결과도 함께 정리했습니다.'
      : '기존 보험 분석 결과를 정리했습니다.');
    lines.push('아래 카드의 [자세히 보기]를 누르시면 한눈에 보실 수 있습니다!');
    try {
      var L = linkState();
      if (L.passMode === 'birth') lines.push('', '열람 비밀번호는 생년월일 6자리예요.');
      else if (L.passMode === 'custom' && String(L.password || '').trim())
        lines.push('', '열람 비밀번호는 ' + String(L.password).trim() + '예요.');
    } catch (e) {}
    return lines.join('\n');
  }

  function buildSmsGreetMsg() {
    var name = gState.customerName || '고객';
    var advisorName = getCurrentAdvisorName();
    var purpose = CATEGORY_PURPOSE[String(gState.purposeLabel || '').trim()] || String(gState.purposeLabel || '').trim() || (CATEGORY_PURPOSE[gState.category] || '보험 점검');
    return '안녕하세요! ' + name + '님.\n\n토스 앱으로 신청하신 "' + purpose + '" 상담 진행을 맡은 '
      + (advisorName && advisorName !== '어드바이저' ? advisorName + ' ' : '') + '어드바이저입니다.\n\n안심하시고 상담 진행하실 수 있도록 명함 첨부해드립니다.';
  }

  function buildSmsMsg(url) {
    var L = linkState();
    var purpose = CATEGORY_PURPOSE[String(gState.purposeLabel || '').trim()] || String(gState.purposeLabel || '').trim() || (CATEGORY_PURPOSE[gState.category] || '보험 점검');
    var applyDT = String(gState.applyDateTime || '').trim();
    var lines = [];
    lines.push((applyDT ? applyDT + '에 ' : '') + '토스 어플을 통해 요청주신 "' + purpose + '" 관련하여 분석결과 첨부해드립니다.');
    lines.push('');
    lines.push('카카오톡 친구 추가가 안 되어 문자로 드린점 양해 부탁드립니다.');
    lines.push('');
    if (L.passMode === 'birth') lines.push('비밀번호는 생년월일 6자리입니다.');
    else if (L.passMode === 'custom' && String(L.password || '').trim()) lines.push('비밀번호는 ' + String(L.password).trim() + '입니다.');
    lines.push('▪ 이 링크는 ' + L.days + '일 동안 열람하실 수 있습니다.');
    lines.push(url || '(링크를 만들면 주소가 들어가요)');
    return lines.join('\n');
  }
  // STEP 3. 신청 내역 체크 멘트 (신청 일시·카테고리 없으면 지어내지 않음)
  function buildTimeCheckMsg(state) {
    var applyDT = String(state.applyDateTime || '').trim();
    var promise = CATEGORY_PROMISE[state.category] || CATEGORY_PROMISE['종합분석'];
    var lines = [];
    lines.push(applyDT
      ? applyDT + '에 신청하신 내역을 확인했어요.'
      : '⚠ 신청 일시를 입력하면 이 멘트가 완성돼요.');
    lines.push('아래 세 가지를 중심으로 살펴봤습니다.');
    lines.push('');
    promise.split('\n').forEach(function (l) { lines.push(l); });
    lines.push('');
    lines.push('먼저 핵심만 담은 이미지 한 장을 보내드릴게요.');
    return lines.join('\n');
  }

  // ② 이미지 전송 후 한 줄 멘트
  function buildImgFollowMsg(state, topicOverride) {
    var name = (state && state.customerName) || '고객';
    var rec = null;
    for (var i = 0; i < IMG_JOBS.length; i++) if (IMG_JOBS[i].recommended) { rec = IMG_JOBS[i]; break; }
    var topic = topicOverride || (rec ? rec.title : (CATEGORY_PURPOSE[state && state.category] || '보장 점검'));
    return '이미지에서 ' + topic + ' 부분이 ' + name + '님께 가장 중요한 지점이라 먼저 보내드려요. 천천히 보시고 궁금한 점 알려주세요.';
  }

  // STEP 5. 상담 안내 & 질문 멘트 — 상담 카테고리별 맞춤 + 회신 편의 안내
  var CATEGORY_QUESTION_META = {
    '실비부족': {
      options: [
        '실비 한도가 부족한 건 아닌지 걱정돼요',
        '병원비를 실제로 얼마나 돌려받을 수 있는지 궁금해요',
        '지금 실비가 있는지 없는지도 잘 모르겠어요',
      ],
    },
    '보장부족': {
      options: [
        '암·뇌·심장 같은 큰 병 진단비가 부족한 건 아닌지 걱정돼요',
        '수술비·입원비처럼 목돈 드는 항목이 빠진 건 아닌지 궁금해요',
        '어떤 보장이 부족한지 정확히 모르겠어요',
      ],
    },
    '보장과잉': {
      options: [
        '보험료를 너무 많이 내고 있는 건 아닌지 걱정돼요',
        '같은 보장을 여러 번 중복 가입한 건 아닌지 궁금해요',
        '어떤 특약을 줄여야 할지 모르겠어요',
      ],
    },
    '또래월보험비교': {
      options: [
        '또래들보다 보험료를 더 내고 있는 건 아닌지 궁금해요',
        '또래들은 어떤 보장을 채워놨는지 궁금해요',
        '제 보험료 수준이 적정한지 전혀 감이 안 와요',
      ],
    },
    '종합분석': {
      options: [
        '매달 나가는 보험료가 너무 부담돼요',
        '나중에 아플 때 제대로 보장받을 수 있을지 불안해요',
        '사실 내가 무슨 보험에 들었는지 잘 모르겠어요',
      ],
    },
  };

  var CATEGORY_QUESTION_B = {
    '보장부족': ['암·뇌·심장 같은 큰 병 진단비가 부족한 건 아닌지 걱정돼요','수술비·입원비처럼 자주 나가는 병원비 보장이 빠진 건 아닌지 궁금해요','어떤 보장이 구체적으로 비어 있는지 정확히 모르겠어요'],
    '실비부족': ['현재 실비가 없어서 병원비 부담이 될까 봐 걱정돼요','기존 실비의 보장 범위나 갱신 보험료가 괜찮은지 궁금해요','실비 외에 함께 챙겨야 할 보장이 무엇인지 알고 싶어요'],
    '종합분석': ['전체적으로 균형이 잘 맞는지, 부족한 곳은 없는지 궁금해요','겹치는 보장이나 불필요한 특약이 섞여 있는지 점검하고 싶어요','지금 내는 보험료 대비 효율이 괜찮은지 확인하고 싶어요'],
    '보장과잉': ['매달 나가는 보험료가 부담되어 줄일 수 있는지 궁금해요','중복으로 들어가 있거나 뺄 수 있는 특약이 무엇인지 알고 싶어요','해지하거나 줄여도 괜찮은 보험과 유지해야 할 보험을 구분하고 싶어요'],
    '또래월보험비교': ['내 나이대 평균보다 부족한 보장이 무엇인지 궁금해요','또래에 비해 보험료를 너무 많이(혹은 적게) 내고 있는 건 아닌지 궁금해요','요즘 또래들이 가장 많이 챙기는 필수 보장이 무엇인지 알고 싶어요']
  };
  function questionStyle() {
    if (gState && gState.qStyle) return gState.qStyle;
    return ((gState && gState.age) || 40) >= 40 ? 'a' : 'b';
  }
  window.rptExQuestionStyle = function (st) {
    if (gState) gState.qStyle = st;
    if (typeof renderReportLink === 'function') renderReportLink();
  };
  window.rptExQuestionCustom = function (v) {
    try { localStorage.setItem('gaon-q-custom', v); } catch (e) {}
  };
  function buildQuestionMsg(category, name, channel, style) {
    style = style || questionStyle();
    var nm = name || '고객';
    if (style === 'custom') {
      var saved = '';
      try { saved = localStorage.getItem('gaon-q-custom') || ''; } catch (e) {}
      return saved.replace(/\{고객명\}/g, nm);
    }
    var isSms = channel === 'sms';
    if (style === 'b') {
      var opts = CATEGORY_QUESTION_B[category] || CATEGORY_QUESTION_B['종합분석'];
      return [nm + '님, 함께 보내드린 분석표도 보시고 아래 중에 마음에 걸리는 게 있으신가요?',
        '용어가 어려우면 제가 핵심만 쉽게 설명해 드릴게요.', '',
        '1️⃣ ' + opts[0], '2️⃣ ' + opts[1], '3️⃣ ' + opts[2], '',
        '편하게 번호와 원하시는 방법',
        isSms ? '✉️ 문자 or 📞 전화' : '💬 카톡 or 📞 전화',
        '가능하신 시간을 남겨주시면 핵심만 콕 집어서 설명해 드릴게요!',
        '예) 1번, ' + (isSms ? '문자' : '카톡') + ', 내일 오후 3시', '',
        '(상담 가능 시간: 평일 오전 10시 ~ 오후 8시)'].join('\n');
    }
    var meta = CATEGORY_QUESTION_META[category] || CATEGORY_QUESTION_META['종합분석'];
    return [nm + '님, 함께 보내드린 분석 결과를 보시고 가장 궁금하신 부분은 어떤 부분이신가요?', '',
      '1️⃣ ' + meta.options[0], '2️⃣ ' + meta.options[1], '3️⃣ ' + meta.options[2], '',
      '편하신 상담 방법과 시간도 함께 남겨주세요!',
      'A. 전화  B. ' + (isSms ? '문자' : '카카오톡') + '  C. 대면',
      '(상담 가능 시간: 평일 오전 10시 ~ 오후 8시)', '',
      '편하게 번호와 알파벳으로 답장해 주시면 됩니다.',
      '예) 1, B, 수요일 오후 2시', '',
      '확인 후 선택하신 방법으로 순차적으로 연락드리겠습니다.'].join('\n');
  }
  // ─── 발송 순서 1/3/5단계 멘트를 화면에 갱신  ───
  function refreshFlowMessages() {
    if (!gState) return;
    renderBizCard();
    var greetEl = document.getElementById('rptex-flow-greet');
    if (greetEl) greetEl.value = buildGreetingMsg(gState);

    var dtInput = document.getElementById('rptex-apply-dt');
    if (dtInput && dtInput.value) gState.applyDateTime = dtInput.value;
    refreshFlowWarn();

    var timeEl = document.getElementById('rptex-flow-time');
    if (timeEl) timeEl.value = buildTimeCheckMsg(gState);

    var qEl = document.getElementById('rptex-flow-q') || document.getElementById('rptex-flow-q-legacy');
    if (qEl) qEl.value = buildQuestionMsg(gState.category, gState.customerName);

    refreshMsg();
    var imgEl = document.getElementById('rptex-flow-imgmsg');
    if (imgEl && !imgEl.dataset.dirty) imgEl.value = buildImgFollowMsg(gState);
    if (typeof exState !== 'undefined' && exState && exState.openStep === 3 && typeof renderReportLink === 'function') renderReportLink();
  }

  // ─── 내부 상태 ───
    var exState = { customerName: '', companies: [], rows: [], premiumAmounts: [], gender: '', driverStarts: [], sangryeongDate: '' };
  var gState  = null;
  var custInfo = null;   // '고객 기본정보' 화면에서 읽은 값 (상담 목적·신청 일시·보험나이)
  var livingManual = false;   // 월 생활비를 사용자가 직접 고쳤는지 (true면 나이 변경 시 자동 매핑 안 함)

  function loadScript(src) {
    return new Promise(function(res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  // ================================================================
  // ✅ 필수 보장 분석 (실비/3대진단/항암/운전자) — 카드형 그리드
  // dataKey가 있는 항목은 분석표(rows)의 같은 이름 행에서 값을 자동으로 가져온다.
  // 항암 치료비 항목은 CRM '상품별 보장목록'에서 계산한 행(항암 치료비 대분류)과 연결된다.
  // ================================================================
  var ESSENTIAL_TEMPLATE = [
    {
      key: '실비',
      title: '실비보험',
      desc: '병원비를 돌려받는 기본 보장',
      items: [
        { name: '질병 입원비', dataKey: '질병입원의료비', amount: '', status: '미가입' },
        { name: '질병 통원비', dataKey: '질병외래의료비', amount: '', status: '미가입' },
        { name: '상해 입원비', dataKey: '상해입원의료비', amount: '', status: '미가입' },
        { name: '상해 통원비', dataKey: '상해외래의료비', amount: '', status: '미가입' },
      ],
    },
    {
      key: '3대진단',
      title: '3대 진단비 (암/뇌/심장)',
      desc: '치료비와 생활비가 많이 필요한 질병 준비',
      items: [
        { name: '일반암', dataKey: '일반암진단', amount: '', status: '미가입' },
        { name: '유사암', dataKey: '소액암(유사암)진단', amount: '', status: '미가입' },
        { name: '뇌혈관질환', dataKey: '뇌혈관질환진단', amount: '', status: '미가입' },
        { name: '허혈성심장질환', dataKey: '허혈성심장질환진단', amount: '', status: '미가입' },
      ],
    },
    {
      key: '항암',
      title: '항암 치료비',
      desc: '암 진단 이후 치료 단계별 고액 비급여 치료비 대비',
      items: [
        { name: '표적항암약물허가치료비', dataKey: '표적항암약물허가치료비', amount: '', status: '미가입' },
        { name: '중입자치료비',           dataKey: '중입자치료비', amount: '', status: '미가입' },
        { name: '세기조절방사선치료비',   dataKey: '세기조절방사선치료비', amount: '', status: '미가입' },
        { name: '양성자치료비',           dataKey: '양성자치료비', amount: '', status: '미가입' },
        { name: 'CAR-T항암치료비',        dataKey: 'CAR-T항암치료비', amount: '', status: '미가입' },
        { name: '로봇암 수술비',          dataKey: '로봇암 수술비', amount: '', status: '미가입' },
        { name: '암 수술비',              dataKey: '암수술', amount: '', status: '미가입' },
        { name: '항암방사선·약물치료비',  dataKey: '항암방사선·약물치료비', amount: '', status: '미가입' },
      ],
    },
    {
      key: '운전자',
      title: '운전자 보험',
      desc: "자동차 사고 '형사적 책임' 준비",
      items: [
        { name: '교통사고처리지원금', dataKey: '교통사고처리지원금', amount: '', status: '미가입' },
        { name: '벌금(대물)',         dataKey: '벌금(대물)', amount: '', status: '미가입' },
        { name: '벌금(대인)',         dataKey: '벌금(대인)', amount: '', status: '미가입' },
        { name: '변호사선임비용',     dataKey: '변호사선임비용', amount: '', status: '미가입' },
      ],
    },
  ];

  var ESSENTIAL_GROUPS = cloneEssentialTemplate();

  function cloneEssentialTemplate() {
    return JSON.parse(JSON.stringify(ESSENTIAL_TEMPLATE));
  }

  // ─── 분석표 rows 를 기반으로 필수 보장 카드에 자동 매핑 (v506 동의어 확장) ───
  function essNorm(t) { return String(t || '').replace(/\s+/g, '').replace(/[·ㆍ]/g, ''); }
  // 필수보장 항목에 맞는 행 이름인지 판정. 뇌출혈/뇌졸중·급성심근경색은 범위가 좁아 자동 합산 제외,
  // 구분 없는 '벌금' 단독도 자동 배정하지 않는다(수동 수정 대상).
  function essentialRowMatches(groupKey, itemName, label) {
    var t = essNorm(label);
    if (!t) return false;
    if (groupKey === '실비') {
      if (/처방|조제|간병|수술|진단/.test(t)) return false;
      var disease = /질병/.test(t), injury = /상해|재해/.test(t);
      var wantDisease = itemName.indexOf('질병') === 0;
      if (wantDisease ? !disease : !injury) return false;
      if (itemName.indexOf('입원') >= 0) {
        if (/외래|통원/.test(t)) return false;
        return /(입원의료비|입원실손|실손.*입원|입원비$)/.test(t);
      }
      return /(외래|통원)/.test(t) && /(의료비|실손|실비|외래비|통원비)/.test(t);
    }
    if (groupKey === '3대진단') {
      // '(유사암제외)' 같은 제외 표기는 지우고 판단. 통합암 진단비는 일반암과 겹쳐 지급되는 별도 담보라 일반암에 합산해요
      var t2 = t.replace(/\([^)]*제외[^)]*\)/g, '').replace(/(유사암|소액암|특정암)제외/g, '');
      if (itemName === '일반암') return /^(일반암|암)진단비?$/.test(t2)
        || /^(?:남성|여성)?통합암(?:전이포함)?(?:진단비?|담보|급여금|보험금)?(?:전이포함)?$/.test(t2.replace(/[()]/g, ''))
        || /^암종별\d+종통합암(?:진단비?|담보)?$/.test(t2);
      if (itemName === '유사암') {
        var u = t2.replace(/[()]/g, '');
        return /^(유사암|소액암)(진단비?|담보|급여금|보험금)?$/.test(u)
          || /^(소액암유사암|유사암소액암)진단비?$/.test(u)
          || /^(갑상선암|기타피부암|제자리암|경계성종양)(진단비?|담보)?$/.test(u);
      }
      if (itemName === '뇌혈관질환') return /^뇌혈관질환진단비?$/.test(t);
      if (itemName === '허혈성심장질환') return /^허혈성심장질환진단비?$/.test(t);
      return false;
    }
    if (groupKey === '항암') {
      if (itemName.indexOf('표적항암') === 0) return /표적항암/.test(t);
      if (itemName.indexOf('중입자') === 0) return /중입자/.test(t);
      if (itemName.indexOf('세기조절') === 0) return /세기조절/.test(t);
      if (itemName.indexOf('양성자') === 0) return /양성자/.test(t);
      if (itemName.indexOf('CAR-T') === 0) return /카티|CAR-?T|면역항암/i.test(t);
      if (itemName.indexOf('로봇') === 0) return /(로봇|다빈치).*암|암.*(로봇|다빈치)/.test(t);
      if (itemName === '암 수술비') {
        var s2 = t.replace(/(유사암|소액암|특정암)제외/g, '');
        return /암.*수술/.test(s2) && !/(로봇|다빈치|유사암|소액암|갑상선|제자리|경계성)/.test(s2);
      }
      if (itemName.indexOf('항암방사선') === 0) return /항암방사선|항암약물치료/.test(t) && !/허가|표적|면역|카티|CAR/i.test(t);
      return false;
    }
    if (groupKey === '운전자') {
      if (/화재/.test(t)) return false;
      if (itemName === '교통사고처리지원금') return /교통사고처리지원금|형사합의금|교통사고합의지원금|형사합의지원금/.test(t);
      if (itemName === '벌금(대인)') return /벌금/.test(t) && /대인/.test(t);
      if (itemName === '벌금(대물)') return /벌금/.test(t) && /대물/.test(t);
      if (itemName === '변호사선임비용') return /변호사.*(선임|비용)|선임비용/.test(t);
      return false;
    }
    return false;
  }
  function essIncludedCell(r, ci) {
    if (gState && gState.premiums && gState.premiums[ci] && gState.premiums[ci].excluded) return 0;
    return (r.perProduct && r.perProduct[ci]) || 0;
  }
  // 합산 규칙: 실비는 중복 보상 불가라 가장 큰 금액 1개, 항암·운전자 합의금은 계약 안 최댓값·계약끼리 합산,
  // 나머지는 같은 이름 행까지 모두 합산(덮어쓰기 금지).
  function essentialMappedSum(groupKey, itemName, rows) {
    var matched = (rows || []).filter(function (r) { return essentialRowMatches(groupKey, itemName, r.label); });
    if (!matched.length) return 0;
    var n = 0;
    matched.forEach(function (r) { n = Math.max(n, (r.perProduct || []).length); });
    if (groupKey === '실비') {
      var best = 0;
      matched.forEach(function (r) {
        for (var ci = 0; ci < n; ci++) best = Math.max(best, essIncludedCell(r, ci));
        if (!best) best = Math.max(best, r.customerSum || 0);
      });
      // '상해+질병 입원의료비'처럼 합쳐진 담보는 분석표 한쪽 행에만 들어가므로
      // 계약별 담보 목록에서 찾아 양쪽 모두에 같은 금액을 반영한다.
      try {
        var wantIn = itemName.indexOf('입원') >= 0;
        (exState.contracts || []).forEach(function (c, ci) {
          if (c.status && c.status !== '정상') return;
          if (gState && gState.premiums && gState.premiums[ci] && gState.premiums[ci].excluded) return;
          (c.coverages || []).forEach(function (v) {
            var t = essNorm((v.title || '') + (v.rawName || '') + (v.minor || '') + (v.major || ''));
            if (!/질병/.test(t) || !/(상해|재해)/.test(t)) return;
            if (/처방|조제|간병|수술|진단/.test(t)) return;
            if (wantIn ? !/입원/.test(t) || /외래|통원/.test(t) : !/(외래|통원)/.test(t)) return;
            if ((v.amountMan || 0) > best) best = v.amountMan;
          });
        });
      } catch (e) {}
      return best;
    }
    if (groupKey === '항암' || (groupKey === '운전자' && itemName === '교통사고처리지원금')) {
      var total = 0;
      for (var ci2 = 0; ci2 < n; ci2++) {
        var b = 0;
        matched.forEach(function (r) { b = Math.max(b, essIncludedCell(r, ci2)); });
        total += b;
      }
      if (!n) total = Math.max.apply(null, matched.map(function (r) { return r.customerSum || 0; }));
      return total;
    }
    return matched.reduce(function (s, r) { return s + (r.customerSum || 0); }, 0);
  }
  function autoMapEssential(rows) {
    // '상해+질병 입원의료비'처럼 합쳐진 담보가 있으면 반대쪽도 같은 금액으로 맞춘다
    try {
      var combinedText = (rows || []).map(function (r) { return r.label || ''; }).join(' ')
        + (exState.contracts || []).map(function (c) {
            return (c.coverages || []).map(function (v) { return (v.title || '') + (v.minor || '') + (v.major || ''); }).join(' ');
          }).join(' ');
      var hasCombinedIn = /(상해|재해)\s*\+\s*질병|질병\s*\+\s*(상해|재해)/.test(combinedText) && /입원/.test(combinedText);
      var hasCombinedOut = /(상해|재해)\s*\+\s*질병|질병\s*\+\s*(상해|재해)/.test(combinedText) && /(외래|통원)/.test(combinedText);
      if (hasCombinedIn || hasCombinedOut) {
        var silbi = ESSENTIAL_GROUPS.filter(function (g) { return g.key === '실비'; })[0];
        if (silbi) {
          [['질병 입원비', '상해 입원비', hasCombinedIn], ['질병 통원비', '상해 통원비', hasCombinedOut]].forEach(function (pair) {
            if (!pair[2]) return;
            var a = silbi.items.filter(function (it) { return it.name === pair[0]; })[0];
            var b = silbi.items.filter(function (it) { return it.name === pair[1]; })[0];
            if (!a || !b) return;
            var sa = essentialMappedSum('실비', pair[0], rows);
            var sb = essentialMappedSum('실비', pair[1], rows);
            var best = Math.max(sa, sb);
            if (best > 0) { a._combinedSum = best; b._combinedSum = best; }
          });
        }
      }
    } catch (e) {}
    ESSENTIAL_GROUPS.forEach(function (g) {
      g.items.forEach(function (it) {
        var sum = it._combinedSum || essentialMappedSum(g.key, it.name, rows);
        var rec = recommendFor(it.dataKey);
        if (!it.manualAmount) it.sum = sum;
        it.rec = (rec === undefined ? null : rec);
        if (!it.manualAmount) {
          it.amount = sum > 0 ? fmtMan(sum) : '미가입';
        }
        if (!it.manualStatus) {
          if (!(sum > 0)) it.status = '미가입';
          else {
            var st = computeRowStatus(sum, rec);
            it.status = st === 'excess' ? '과잉' : st === 'low' ? '부족' : '적정';
          }
        }
      });
    });
  }

  var ESSENTIAL_STATUS_CYCLE = ['적정', '부족', '미가입', '과잉'];
  var ESSENTIAL_STATUS_CLASS = {
    '적정': 'rptex-ess-blue',
    '부족': 'rptex-ess-red',
    '미가입': 'rptex-ess-gray',
    '과잉': 'rptex-ess-orange',
  };

  function essentialItemHTML(g, gi, it, ii) {
    return '<div class="rptex-ess-item">'
      + '<div class="rptex-ess-item-name">' + esc(it.name) + '</div>'
      + '<input type="text" class="rptex-ess-item-input" '
      +   'value="' + esc(it.amount) + '" placeholder="-" '
      +   'data-g="' + gi + '" data-i="' + ii + '" '
      +   'oninput="window.rptExEssAmountEdit(this,' + gi + ',' + ii + ')">'
      + '<button class="rptex-ess-item-btn ' + ESSENTIAL_STATUS_CLASS[it.status] + '" '
      +   'data-g="' + gi + '" data-i="' + ii + '" '
      +   'onclick="window.rptExEssToggle(' + gi + ',' + ii + ')">' + it.status + '</button>'
      + '</div>';
  }

  function essentialGroupHTML(g, gi) {
    var itemsHtml = g.items.map(function (it, ii) { return essentialItemHTML(g, gi, it, ii); }).join('');
    var gridClass = 'rptex-ess-grid' + (g.key === '항암' ? ' rptex-ess-grid-4col' : '');
    return '<div class="rptex-ess-card">'
      + '<div class="rptex-ess-card-title">' + esc(g.title) + '</div>'
      + '<div class="rptex-ess-card-desc">' + esc(g.desc) + '</div>'
      + '<div class="' + gridClass + '">' + itemsHtml + '</div>'
      + '</div>';
  }

  function getEssentialHTML() {
    var groupsHtml = ESSENTIAL_GROUPS.map(function (g, gi) { return essentialGroupHTML(g, gi); }).join('');
    return '<p class="rptex-sec-note">금액·상태를 직접 고치면 자동 매핑이 덮지 않아요. <button type="button" class="rptex-check-btn" onclick="window.rptExEssResetManual()">자동값으로 되돌리기</button></p>'
      + '<div id="rptex-essential-wrap">' + groupsHtml + '</div>';
  }

  window.rptExEssToggle = function (gi, ii) {
    var item = ESSENTIAL_GROUPS[gi].items[ii];
    var idx = ESSENTIAL_STATUS_CYCLE.indexOf(item.status);
    item.status = ESSENTIAL_STATUS_CYCLE[(idx + 1) % ESSENTIAL_STATUS_CYCLE.length];
    item.manualStatus = true;
    var btn = document.querySelector(
      '.rptex-ess-item-btn[data-g="' + gi + '"][data-i="' + ii + '"]'
    );
    if (btn) {
      btn.className = 'rptex-ess-item-btn ' + ESSENTIAL_STATUS_CLASS[item.status];
      btn.textContent = item.status;
    }
    if (gState) gState.essentialGroups = ESSENTIAL_GROUPS;
    if (document.getElementById('rptex-link-preview')) paintLinkPreview();
  };

  // 숫자만 남기고 천 단위 콤마 + '만원' 단위를 붙여 표기 (예: 1000 → "1,000만원")
  function formatManwonAmount(raw) {
    var digits = String(raw || '').replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
    if (!digits) return '';
    return Number(digits).toLocaleString('ko-KR') + '만원';
  }

  window.rptExEssAmountEdit = function (el, gi, ii) {
    var g = ESSENTIAL_GROUPS[gi];
    var val = el.value;
    if (g.key === '항암') {
      val = formatManwonAmount(val);
      el.value = val;
    }
    g.items[ii].amount = val;
    g.items[ii].manualAmount = true;
    g.items[ii].sum = parseFloat(String(val).replace(/[^\d.]/g, '')) || 0;
    if (gState) gState.essentialGroups = ESSENTIAL_GROUPS;
    if (document.getElementById('rptex-link-preview')) paintLinkPreview();
  };

  function renderEssentialGrid() {
    var wrap = document.getElementById('rptex-essential-wrap');
    if (!wrap) return;
    wrap.innerHTML = ESSENTIAL_GROUPS.map(function (g, gi) { return essentialGroupHTML(g, gi); }).join('');
    if (gState) gState.essentialGroups = ESSENTIAL_GROUPS;
  }
  window.rptExEssResetManual = function () {
    ESSENTIAL_GROUPS.forEach(function (g) { g.items.forEach(function (it) { delete it.manualAmount; delete it.manualStatus; }); });
    autoMapEssential(exState.rows); renderEssentialGrid();
    if (typeof paintLinkPreview === 'function') paintLinkPreview();
  };
  // ================================================================
  // ✅ 필수 보장 분석 섹션 끝
  // ================================================================

  // ================================================================
  // ✅ 연령대별 적정 보험료 가이드 (하단 + 토글, 선택 첨부)
  // ================================================================
  function renderAgeGuideTable() {
    var wrap = document.getElementById('rptex-ageguide-table');
    if (!wrap || !gState) return;
    var hi = ageGuideIndex(gState.age || 40);
    var rowsHtml = AGE_GUIDE.map(function (g, i) {
      var hl = i === hi;
      return '<tr' + (hl ? ' class="rptex-ageguide-hl"' : '') + '>'
        + '<td style="text-align:center;font-weight:' + (hl ? '800' : '700') + ';">' + esc(g.label)
        +   (hl ? ' <span class="rptex-ageguide-tag">고객 연령대</span>' : '') + '</td>'
        + '<td style="text-align:center;">' + esc(g.ratio) + '</td>'
        + '<td style="text-align:center;">' + esc(g.premium) + '</td>'
        + '<td style="text-align:left;">' + esc(g.coverage) + '</td>'
        + '</tr>';
    }).join('');
    wrap.innerHTML = '<table class="rptex-ageguide-tbl">'
      + '<thead><tr><th>연령대</th><th>적정 비율<br><span style="font-weight:400;">(월소득 대비)</span></th><th>예상 월보험료</th><th style="text-align:left;">꼭 챙겨야 할 핵심 보험</th></tr></thead>'
      + '<tbody>' + rowsHtml + '</tbody></table>';
  }

  window.rptExToggleAgeGuide = function () {
    var body = document.getElementById('rptex-ageguide-body');
    var btn  = document.getElementById('rptex-ageguide-toggle-btn');
    if (!body) return;
    var isOpen = body.style.display !== 'none';
    if (isOpen) {
      body.style.display = 'none';
      if (btn) btn.classList.remove('open');
    } else {
      renderAgeGuideTable();
      body.style.display = 'block';
      if (btn) btn.classList.add('open');
    }
  };

  // ─── 연령대 가이드 → 이미지 복사 (카톡 전송용) ───
  window.rptExCopyAgeGuideImage = async function () {
    if (!gState) return alert('먼저 토스 CRM 화면을 붙여넣어 분석해주세요.');

    var btn = document.getElementById('rptex-ageguide-img-btn');
    if (btn) { btn.innerHTML = '⏳ 이미지 생성 중...'; btn.disabled = true; }

    try {
      if (!window.html2canvas) {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      }

      var hi = ageGuideIndex(gState.age || 40);
      var rowsHtml = AGE_GUIDE.map(function (g, i) {
        var hl = i === hi;
        var bg = hl ? '#EFF6FF' : '#fff';
        var nameColor = hl ? '#0C447C' : '#001E42';
        return '<tr style="background:' + bg + ';">'
          + '<td style="padding:12px 10px;border:1px solid #E2E8F0;text-align:center;font-weight:' + (hl ? '800' : '700') + ';color:' + nameColor + ';font-size:13.5px;">'
          +   esc(g.label) + (hl ? '<div style="font-size:10.5px;color:#3182F6;font-weight:700;margin-top:2px;">고객 연령대</div>' : '') + '</td>'
          + '<td style="padding:12px 10px;border:1px solid #E2E8F0;text-align:center;color:#334155;font-size:13px;">' + esc(g.ratio) + '</td>'
          + '<td style="padding:12px 10px;border:1px solid #E2E8F0;text-align:center;color:#334155;font-size:13px;">' + esc(g.premium) + '</td>'
          + '<td style="padding:12px 16px;border:1px solid #E2E8F0;text-align:left;color:#334155;font-size:12.5px;line-height:1.6;">' + esc(g.coverage) + '</td>'
          + '</tr>';
      }).join('');

      var html =
        '<div style="width:640px;background:#fff;border-radius:18px;overflow:hidden;font-family:\'Malgun Gothic\',\'Apple SD Gothic Neo\',\'Noto Sans KR\',sans-serif;box-shadow:0 1px 3px rgba(0,0,0,0.06);">'
          + '<div style="background:linear-gradient(135deg,#001E42,#0B3A6F);padding:26px 28px;">'
            + '<div style="font-size:18px;font-weight:800;color:#fff;letter-spacing:-0.3px;">' + esc(gState.customerName) + '님을 위한 연령대별 적정 보험료 가이드</div>'
            + '<div style="font-size:12.5px;color:#BFD4EE;margin-top:6px;">월 소득 대비 권장 비율 기준 참고 자료</div>'
          + '</div>'
          + '<table style="width:100%;border-collapse:collapse;table-layout:fixed;">'
            + '<thead><tr>'
              + '<th style="background:#F1F5F9;padding:12px 10px;border:1px solid #E2E8F0;color:#334155;font-size:12px;width:15%;">연령대</th>'
              + '<th style="background:#F1F5F9;padding:12px 10px;border:1px solid #E2E8F0;color:#334155;font-size:12px;width:16%;">적정 비율</th>'
              + '<th style="background:#F1F5F9;padding:12px 10px;border:1px solid #E2E8F0;color:#334155;font-size:12px;width:19%;">예상 월 보험료</th>'
              + '<th style="background:#F1F5F9;padding:12px 14px;border:1px solid #E2E8F0;color:#334155;font-size:12px;text-align:left;width:50%;">꼭 챙겨야 할 핵심 보험</th>'
            + '</tr></thead>'
            + '<tbody>' + rowsHtml + '</tbody>'
          + '</table>'
          + '<div style="padding:14px 28px;font-size:11px;color:#94A3B8;background:#F8FAFC;line-height:1.6;">※ 예상 월 보험료는 연령별 평균 소득을 바탕으로 계산된 일반적 가이드라인이며, 개인의 소득과 가족력에 따라 달라질 수 있습니다.</div>'
        + '</div>';

      var wrapper = document.createElement('div');
      wrapper.style.cssText = 'position:fixed;left:-9999px;top:0;';
      wrapper.innerHTML = html;
      document.body.appendChild(wrapper);

      var canvas = await captureLightCanvas(wrapper.firstElementChild, {
        scale: 2.5,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });
      document.body.removeChild(wrapper);

      canvas.toBlob(async function (blob) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': blob })
          ]);
          showToast('✅ 연령대별 가이드 이미지가 복사되었습니다!\n카카오톡 채팅창에 바로 붙여넣기(Ctrl+V) 하세요.');
        } catch (e) {
          var a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = '연령대별보험료가이드.png';
          a.click();
          alert('📥 클립보드 복사가 차단되어 이미지를 다운로드했습니다.\n다운로드된 이미지를 카카오톡에 첨부해주세요.');
        }
        if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 가이드 이미지 복사'; btn.disabled = false; }
      }, 'image/png');

    } catch (err) {
      console.error(err);
      alert('이미지 생성 실패: ' + err.message);
      if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 가이드 이미지 복사'; btn.disabled = false; }
    }
  };

    // ─── 카톡 발송 순서 탭 전환 ───
  window.rptExSwitchTab = function (n, noScroll) {
    for (var i = 1; i <= 4; i++) {
      var p = document.getElementById('rptex-tabpanel-' + i);
      if (p) p.style.display = (i === n) ? 'block' : 'none';
    }
    var tabs = document.querySelectorAll('#rptex-tabbar .rptex-tab');
    for (var j = 0; j < tabs.length; j++) {
      tabs[j].classList.toggle('active', Number(tabs[j].getAttribute('data-tab')) === n);
    }
    var bar = document.getElementById('rptex-tabbar');
    var thumb = document.getElementById('rptex-tab-thumb');
    if (thumb) thumb.style.transform = 'translateX(' + ((n - 1) * 100) + '%)';
    if (!noScroll && bar && bar.scrollIntoView) bar.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

    // ─── 복사 완료 토스트 (alert 대체) ───
  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById('rptex-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'rptex-toast';
      el.className = 'rptex-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  // ─── STEP 1 카드 접기/펼치기 ───
  function setCrmCollapsed(on) {
    var card = document.getElementById('rptex-crm-card');
    if (card) card.style.display = on ? 'none' : '';
  }
  window.rptExShowPaste = function () {
    setCrmCollapsed(false);
    var card = document.getElementById('rptex-crm-card');
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var ta = document.getElementById('rptex-crm-text'); if (ta) ta.focus();
  };

  // ─── 상단 요약 바 + 접이식 섹션 뱃지 갱신 ───
  function refreshSumBar() {
    if (!gState) return;
    var rows = exState.rows || [];
    var cnt = { low: 0, unregistered: 0, excess: 0 };
    rows.forEach(function (r) { if (cnt[r.status] !== undefined) cnt[r.status]++; });
    var total = gState.premiums.reduce(function(s,p){ return s+(p.excluded?0:(p.amount||0)); },0);
    var level = evalLevel(gState.age || 40, total);
    var hidden = (exState.renewalStats && exState.renewalStats.hidden) || 0;

    var nameEl = document.getElementById('rptex-sum-name');
    if (nameEl) nameEl.textContent = gState.customerName + '님';
    var chips = document.getElementById('rptex-sum-chips');
    if (chips) {
      var h = '<span class="rptex-chip">' + (gState.age || 40) + '세</span>'
        + '<span class="rptex-chip">보험 ' + (exState.companies || []).length + '건</span>'
        + '<span class="rptex-chip' + (cnt.low ? ' rptex-chip-bad' : '') + '">부족 ' + cnt.low + '</span>'
        + '<span class="rptex-chip">미가입 ' + cnt.unregistered + '</span>'
        + '<span class="rptex-chip">월 ' + total.toLocaleString() + '원 · ' + level.label + '</span>';
      if (hidden > 0) h += '<span class="rptex-chip rptex-chip-warn">⚠ CRM 숨김 ' + hidden + '건 미반영</span>';
      chips.innerHTML = h;
    }
    var b1 = document.getElementById('rptex-sec-table-badge');
    if (b1) b1.textContent = '부족 ' + cnt.low + ' · 미가입 ' + cnt.unregistered + ' · 과잉 ' + cnt.excess;
    var b2 = document.getElementById('rptex-sec-prem-badge');
    if (b2) b2.textContent = '월 ' + total.toLocaleString() + '원 · ' + level.label;
  }
  
  // ================================================================
  // ✅ 연령대별 적정 보험료 가이드 섹션 끝
  // ================================================================

window.initRptExcelModule = function () {
    var _db = document.getElementById('gof-db');
    var panel = (_db && _db.querySelector('#rpt-mode-excel-panel')) || document.getElementById('rpt-mode-excel-panel');
    if (!panel) return;
    // 결과 영역까지 있을 때만 초기화된 것으로 본다.
    // 정적 STEP 1 카드만 있는 상태(오피스 컴포넌트)면 붙여넣은 내용을 보존하며 전체 패널로 교체한다.
    if (panel.querySelector('#rptex-result')) return;
    var _ta = panel.querySelector('#rptex-crm-text');
    var _saved = _ta ? _ta.value : '';
    panel.dataset.inited = '1';
    panel.innerHTML = getHTML();
    if (_saved) { var _ta2 = panel.querySelector('#rptex-crm-text'); if (_ta2) _ta2.value = _saved; }
    injectStyles();
     renderBizCard();
     var _sb=panel.querySelector('#rptex-sent-box'); if(_sb) _sb.innerHTML=sentListHtml();
  };

    function getHTML() {
    return ''
      /* ── STEP 1 : 토스 CRM 화면 붙여넣기 (분석이 끝나면 자동으로 숨김) ── */
      + '<div id="rptex-sent-box"></div>'
      + '<div class="rpt-card" id="rptex-crm-card">'
      + '<div class="rpt-step-label">STEP 1 · 토스 CRM</div>'
      + '<h3 class="rpt-step-title">붙여넣기 한 번으로 분석</h3>'
      + '<p class="rpt-step-desc">고객 기본정보 · 보장분석 화면을 전체 선택(Ctrl+A) → 복사(Ctrl+C)해서 아래에 붙여넣으세요. 순서는 상관없어요.</p>'
      + '<textarea id="rptex-crm-text" class="rptex-flow-ta" style="min-height:110px;" placeholder="여기에 붙여넣기 (Ctrl+V) — 고객 기본정보 화면 / 보장분석 화면" onpaste="setTimeout(window.rptExHandleCrmPaste,60)"></textarea>'
      + '<div class="rptex-flow-actions">'
      + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#3182F6;" onclick="window.rptExHandleCrmPaste()"><i class="bi bi-clipboard-data"></i> 붙여넣기 분석</button>'
      + '<button class="btn-action rptex-btn-ghost" style="width:auto;padding:8px 18px;background:#64748B;" onclick="window.rptExReset()"><i class="bi bi-arrow-counterclockwise"></i> 초기화 · 다른 고객</button>'
      + '</div>'
      + '<div class="rptex-hint">기본정보를 붙여넣으면 카테고리 · 신청 일시 · 보험나이가 자동으로 채워져요. 숨긴 행은 복사되지 않으니 CRM에서 숨김을 모두 푼 뒤 복사하세요. 분석이 끝나면 붙여넣은 내용은 자동으로 지워져요.</div>'
      + '</div>'
      /* 상태/경고 메시지: 카드가 접혀도 항상 보이도록 카드 밖에 둠 */
      + '<div id="rptex-crm-msgs" style="margin-bottom:12px;">'
      + '<div id="rptex-crm-status" class="rptex-flow-note" style="display:block;margin:0 2px;"></div>'
      + '<div id="rptex-crm-warn" style="display:none;"></div>'
      + '</div>'

      
      + '<div id="rptex-result" style="display:none;">'
      + '<div class="rpt-card">'

      /* ── 상단 요약 바 ── */
      + '<div class="rptex-sumbar" id="rptex-sumbar">'
      + '<div class="rptex-sumbar-main"><span class="rptex-sumbar-name" id="rptex-sum-name"></span><span class="rptex-sumbar-chips" id="rptex-sum-chips"></span></div>'
      + '<button type="button" class="rptex-sumbar-btn" onclick="window.rptExShowPaste()">＋ 화면 추가</button>'
      + '<button type="button" class="rptex-sumbar-btn" onclick="window.rptExReset()">↺ 초기화</button>'
      + '</div>'

      /* ── 멘트·이미지에 반영되는 값 ── */
      + '<div class="rptex-meta-card"><div class="rptex-meta-row" style="margin-bottom:0;">'
      + '<div class="rptex-meta-item"><label class="rptex-meta-label">고객 나이</label>'
      + '<input type="number" id="rptex-age" class="rptex-meta-input" value="40" min="1" max="99" style="width:70px;"></div>'
      + '<div class="rptex-meta-item"><label class="rptex-meta-label" title="CRM 성별을 자동 인식해요. 갑상선암 통계 문구에 사용돼요.">성별</label>'
      + '<select id="rptex-gender" class="rptex-meta-input" style="width:90px;">'
      + '<option value="">미확인</option><option value="F">여성</option><option value="M">남성</option>'
      + '</select></div>'
      + '<div class="rptex-meta-item"><label class="rptex-meta-label">상담 카테고리</label>'
      + '<select id="rptex-category" class="rptex-meta-input" style="width:160px;">'
      + '<option value="">선택해 주세요</option>'
      + '<option value="또래월보험비교">또래월보험비교</option>'
      + '<option value="실비부족">실비부족</option>'
      + '<option value="종합분석">종합분석</option>'
      + '<option value="보장부족">보장부족</option>'
      + '<option value="보장과잉">보장과잉</option>'
      + '</select></div>'
      + '<div class="rptex-meta-item"><label class="rptex-meta-label">신청 일시</label>'
      + '<input type="text" id="rptex-apply-dt" class="rptex-meta-input" style="width:230px;" placeholder="예) 2026-07-01 (수) 오후 4시 24분"></div>'
      + '<div class="rptex-meta-item"><label class="rptex-meta-label" id="rptex-living-label" title="경각심 이미지의 ‘생활비 환산’ 기준 (고객 나이에 맞는 연령대 평균이 자동 입력돼요. 직접 고치면 그 값을 사용해요)">월 생활비(만원)</label>'
      + '<input type="number" id="rptex-living" class="rptex-meta-input" value="' + LIVING_COST_MAN + '" min="50" max="2000" style="width:80px;"></div>'
      + '</div>'
      + '<div id="rptex-meta-warn" style="display:none;margin-top:10px;padding:10px 14px;border-radius:8px;background:#FFFBEB;border:1px solid #FDE68A;color:#B45309;font-size:12.5px;font-weight:600;line-height:1.6;"></div>'
      + '</div>'

      + '<div id="rptex-step-pills"></div><div id="rptex-checklist"></div><div id="rptex-contracts"></div>'
      /* ── ✅ 카톡 발송 순서 (탭 방식) ── */
      + '<div id="rptex-step3-head"></div><div class="rptex-flow-wrap" id="rptex-flow-wrap" style="display:none;">'
      + '<div class="rptex-tabbar" id="rptex-tabbar"><div class="rptex-tab-thumb" id="rptex-tab-thumb"></div>'
      + '<button type="button" class="rptex-tab active" data-tab="1" onclick="window.rptExSwitchTab(1)">① 인사·신청내역</button>'
      + '<button type="button" class="rptex-tab" data-tab="2" onclick="window.rptExSwitchTab(2)">② 분석 이미지</button>'
      + '<button type="button" class="rptex-tab" data-tab="3" onclick="window.rptExSwitchTab(3)">③ 상담 질문</button>'
      + '<button type="button" class="rptex-tab" data-tab="4" onclick="window.rptExSwitchTab(4)">④ 추가 자료 (검수·편집)</button>'
      + '</div>'

      /* 탭 1: 인사 + 신청 내역 체크 */
      + '<div class="rptex-tabpanel" id="rptex-tabpanel-1">'
      + '<div class="rptex-flow-step">'
      + '<div class="rptex-flow-step-head"><span class="rptex-flow-num">1</span>인사 멘트</div>'
      + '<textarea id="rptex-flow-greet" class="rptex-flow-ta" ></textarea>'
      + '<div class="rptex-flow-actions">'
      + '<button class="btn-action" style="width:auto;padding:8px 18px;" onclick="window.rptExCopyFlow(\'rptex-flow-greet\')"><i class="bi bi-clipboard-check"></i> 멘트 복사</button>'
      + '<span class="rptex-flow-note">① 멘트 붙여넣기 → ② 아래 명함 복사 후 붙여넣기 순서로 보내세요.</span>'
      + '</div>'
      + '<div class="rptex-card-wrap"><div style="font-size:12.5px;font-weight:800;color:#334155;margin-bottom:8px;">📇 내 명함</div>'
      + '<div id="rptex-card-box"></div>'
      + '<input type="file" id="rptex-card-file" accept="image/*" style="display:none;" onchange="window.rptExBizCardChosen(this)">'
      + '</div></div>'
      + '<div class="rptex-flow-step">'
      + '<div class="rptex-flow-step-head"><span class="rptex-flow-num">2</span>신청 내역 체크 멘트</div>'
      + '<div class="rptex-flow-note" style="display:block;margin-bottom:10px;">📎 위의 "신청 일시" 값을 기준으로 멘트가 생성됩니다.</div>'
      + '<textarea id="rptex-flow-time" class="rptex-flow-ta" ></textarea>'
      + '<div class="rptex-flow-actions"><button class="btn-action" style="width:auto;padding:8px 18px;" onclick="window.rptExCopyFlow(\'rptex-flow-time\')"><i class="bi bi-clipboard-check"></i> 복사</button></div>'
      + '</div>'
      + '<div class="rptex-flow-actions"><button type="button" class="rptex-tab-next" onclick="window.rptExSwitchTab(2)">다음: 분석 이미지 →</button></div>'
      + '</div>'

      /* 탭 2: 분석 이미지 (니즈환기 카드 / 필수 보장) */
      + '<div class="rptex-tabpanel" id="rptex-tabpanel-2" style="display:none;">'
      + '<div class="rptex-flow-step">'
      + '<div class="rptex-flow-step-head"><span class="rptex-flow-num">3</span>니즈환기 카드 첨부 <span class="rptex-flow-sub">— 발송용 · ⭐ 추천 카드 한 장부터 · 아래 필수보장과 택1</span></div>'
      + '<div class="rptex-flow-note" style="display:block;margin-bottom:10px;">📎 발송용 이미지예요. 카테고리별로 나눠 둔 이미지 중 ⭐ 추천 한 장을 먼저 복사 → 붙여넣기 하세요. 아래 필수보장 이미지와 둘 다 보내지 말고 하나만 선택하세요(택1). 부족/미가입 항목은 크게, 적정/충분 항목은 ‘잘 준비되어 있어요’로 자동 정리돼요.</div>'
      + '<div id="rptex-img-jobs"></div>'
      + '<div style="margin-top:12px;"><div class="rptex-flow-note" style="display:block;margin-bottom:6px;">💬 이미지 전송 후 한 줄 멘트 (순서 모드에서 고른 카드 주제가 자동으로 들어가요 · 직접 수정 가능)</div>'
      + '<textarea id="rptex-flow-imgmsg" class="rptex-flow-ta" style="min-height:64px;" oninput="this.dataset.dirty=\'1\';window.rptExSeqRefresh()"></textarea>'
      + '<div class="rptex-flow-actions"><button class="btn-action" style="width:auto;padding:8px 18px;" onclick="window.rptExCopyFlow(\'rptex-flow-imgmsg\')"><i class="bi bi-clipboard-check"></i> 한 줄 멘트 복사</button></div></div>'
      + '<details class="rptex-legacy"><summary>전체 한 장 이미지 (길어서 카톡에서 잘릴 수 있어요)</summary>'
      + '<div class="rptex-flow-actions">'
      + '<select id="rptex-img-mode" class="rptex-meta-input" style="width:230px;">'
      + '<option value="summary">요약형 (부족·미가입·과잉 중심)</option>'
      + '<option value="full">전체 상세표 (모든 항목)</option>'
      + '</select>'
      + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#64748B;" id="rptex-img-copy-btn" onclick="window.rptExCopyTableImage()"><i class="bi bi-image"></i> 분석표 이미지 복사</button>'
      + '</div></details></div>'
      + '<div class="rptex-flow-step">'
      + '<div class="rptex-flow-step-head"><span class="rptex-flow-num">4</span>필수 보장 분석 첨부 <span class="rptex-flow-sub">— 발송용 · 위 니즈환기 카드와 택1</span></div>'
      + '<div class="rptex-flow-note" style="display:block;margin-bottom:10px;">📎 위 니즈환기 카드와 둘 중 하나만 선택해(택1) 복사해서 전송하세요. ④의 필수 보장 분석은 같은 데이터의 검수·편집용이에요.</div>'
      + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#3182F6;" id="rptex-ess-img-copy-btn" onclick="window.rptExCopyEssentialImage()"><i class="bi bi-image"></i> 필수보장 이미지 복사</button>'
      + '</div>'
      + '<div class="rptex-flow-actions"><button type="button" class="rptex-tab-next" onclick="window.rptExSwitchTab(3)">다음: 상담 질문 →</button></div>'
      + '</div>'

      /* 탭 3: 상담 질문 멘트 */
      + '<div class="rptex-tabpanel" id="rptex-tabpanel-3" style="display:none;">'
      + '<div class="rptex-flow-step">'
      + '<div class="rptex-flow-step-head"><span class="rptex-flow-num">5</span>상담 질문 멘트</div>'
      + '<div class="rptex-flow-note" style="display:block;margin-bottom:10px;">📎 위의 "상담 카테고리" 선택값에 맞춰 멘트가 자동으로 바뀝니다. 전화·카카오톡은 고객이 고르게 안내했어요.<br>📞 답장이 없으면 예고 없는 전화 대신 카카오톡으로 한 번 더 안내하세요.</div>'
      + '<textarea id="rptex-flow-q-legacy" class="rptex-flow-ta"></textarea>'
      + '<div class="rptex-flow-actions"><button class="btn-action" style="width:auto;padding:8px 18px;" onclick="window.rptExCopyFlow(\'rptex-flow-q\')"><i class="bi bi-clipboard-check"></i> 복사</button></div>'
      + '</div>'
      + '<div class="rptex-flow-actions"><button type="button" class="rptex-tab-next" onclick="window.rptExSwitchTab(4)">다음: 추가 자료 →</button></div>'
      + '</div>'

      /* 탭 4: 추가 자료 (검수·편집 + 선택 첨부) */
      + '<div class="rptex-tabpanel" id="rptex-tabpanel-4" style="display:none;">'
      + '<div class="rptex-flow-note" style="display:block;margin-bottom:12px;">🔎 아래 보장 분석표·보험사별 보험료·필수 보장 분석은 <b>검수·편집용</b>이에요. 발송 이미지는 ② 분석 이미지 탭에서 복사하세요. 연령대별 가이드는 선택 첨부(발송용)예요.</div>'
      /* ── 접이식 검수 ① 보장 분석표 ── */
      + '<details class="rptex-sec">'
      + '<summary>📊 보장 분석표 (검수·편집) <span class="rptex-sec-badge" id="rptex-sec-table-badge"></span></summary>'
      + '<div class="rptex-sec-body">'
      + '<p id="rptex-summary" style="font-size:12.5px;color:#3182F6;font-weight:600;margin:0 0 8px;"></p>'
      + '<p class="rptex-sec-note">상태 클릭: 상태 전환 · 합산금액 클릭: 직접 수정 · 보험료: 클릭하여 수정</p>'
      + '<div style="overflow-x:auto;border-radius:10px;border:1px solid #E2E8F0;margin-bottom:4px;"><div id="rptex-table"></div></div>'
      + '<p class="rptex-sec-note" style="margin-top:8px;">💡 이미지는 위 발송 순서의 ‘② 분석 이미지’ 탭에서 복사하세요. 이미지는 이 표의 상태(부족/적정/충분)에 맞춰 내용이 달라져요.</p>'
      + '</div></details>'

      /* ── 접이식 검수 ② 보험사별 월납 보험료 ── */
      + '<details class="rptex-sec">'
      + '<summary>💰 보험사별 월납 보험료 (검수·편집) <span class="rptex-sec-badge" id="rptex-sec-prem-badge"></span></summary>'
      + '<div class="rptex-sec-body">'
      + '<p class="rptex-sec-note">CRM 자동 파싱 · 직접 수정 가능</p>'
      + '<table style="border-collapse:collapse;width:100%;font-size:13px;">'
      + '<thead><tr>'
      + '<th style="background:#F1F5F9;padding:8px 12px;text-align:left;border:1px solid #E2E8F0;font-weight:700;color:#334155;">보험사</th>'
      + '<th style="background:#F1F5F9;padding:8px 12px;text-align:right;border:1px solid #E2E8F0;font-weight:700;color:#334155;">월납 보험료 (원)</th>'
      + '</tr></thead>'
      + '<tbody id="rptex-premium-tbody"></tbody>'
      + '<tfoot>'
      + '<tr><td style="background:#EFF6FF;padding:9px 12px;border:1px solid #E2E8F0;font-weight:700;color:#001E42;">합계</td>'
      + '<td id="rptex-premium-total" style="background:#EFF6FF;padding:9px 12px;border:1px solid #E2E8F0;font-weight:700;color:#001E42;text-align:right;">0원</td></tr>'
      + '<tr><td style="background:#F8FAFC;padding:9px 12px;border:1px solid #E2E8F0;font-weight:700;color:#334155;">연령 대비 수준</td>'
      + '<td id="rptex-premium-level" style="background:#F8FAFC;padding:9px 12px;border:1px solid #E2E8F0;font-weight:800;text-align:center;"></td></tr>'
      + '</tfoot></table>'
      + '<button class="rptex-add-co-btn" onclick="window.rptExAddCompany()">+ 보험사 추가</button>'
      + '</div></details>'

      /* ── 접이식 검수 ③ 필수 보장 분석 ── */
      + '<details class="rptex-sec">'
      + '<summary>✅ 필수 보장 분석 (검수·편집) <span class="rptex-sec-badge">실비 · 3대진단 · 항암 · 운전자</span></summary>'
      + '<div class="rptex-sec-body">' + getEssentialHTML() + '</div>'
      + '</details>'

      /* ── ✅ 연령대별 적정 보험료 가이드 (하단 + 토글, 선택 첨부) ── */
      + '<div class="rptex-ageguide-wrap">'
      + '<button class="rptex-ageguide-toggle" id="rptex-ageguide-toggle-btn" onclick="window.rptExToggleAgeGuide()">'
      + '<span class="rptex-ageguide-plus">+</span> 연령대별 적정 보험료 가이드 <span class="rptex-ageguide-toggle-sub">(발송용 · 선택 첨부 · 참고용)</span>'
      + '</button>'
      + '<div class="rptex-ageguide-body" id="rptex-ageguide-body" style="display:none;">'
      + '<div id="rptex-ageguide-table"></div>'
      + '<div class="rptex-flow-actions" style="margin-top:12px;">'
      + '<button class="btn-action" style="width:auto;padding:8px 18px;background:#3182F6;" id="rptex-ageguide-img-btn" onclick="window.rptExCopyAgeGuideImage()"><i class="bi bi-image"></i> 가이드 이미지 복사</button>'
      + '<span class="rptex-flow-note">📎 고객 나이에 맞는 연령대가 자동으로 강조 표시됩니다.</span>'
      + '</div>'
      + '</div>'
      + '</div>'

      + '</div>'

      + '</div>'
      + '<div id="rptex-report-link"></div>'

      + '</div></div>';
  }

  function injectStyles() {
    if (!document.getElementById('rptex-v507-styles')) {
      var vs = document.createElement('style'); vs.id = 'rptex-v507-styles';
      vs.textContent = [
        '.rptex-step2-tabs{display:flex;gap:6px;margin:14px 0 6px;background:rgba(148,163,184,.16);border-radius:12px;padding:4px;}',
        '.rptex-step2-tabs button{flex:1;border:0;background:transparent;color:inherit;font:inherit;font-size:13.5px;font-weight:800;padding:9px 10px;border-radius:9px;cursor:pointer;opacity:.75;}',
        '.rptex-step2-tabs button.on{background:#2563EB;color:#fff;opacity:1;box-shadow:0 6px 16px rgba(37,99,235,.35);}',
        '.rptex-step2-tabs button:hover{opacity:1;}',
        '.rptex-full-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px;}',
        '.rptex-full-toolbar input[type=search]{flex:1;min-width:170px;padding:9px 12px;border:1px solid rgba(125,211,252,.45);border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:13.5px;}',
        '.rptex-full-toolbar>button,.rptex-full-filters button{border:1px solid rgba(125,211,252,.45);background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:700;padding:8px 12px;border-radius:9px;cursor:pointer;}',
        '.rptex-full-toolbar>button:hover,.rptex-full-filters button:hover{background:rgba(56,189,248,.14);}',
        '.rptex-full-filters{display:inline-flex;gap:4px;flex-wrap:wrap;}',
        '.rptex-full-filters button.on{background:#2563EB;border-color:#2563EB;color:#fff;}',
        '#rptex-full-edit-count{font-size:12.5px;font-weight:800;color:#0284C7;}',
        'html.gaon-dark #rptex-full-edit-count{color:#7DD3FC;}',
        '.rptex-full-derived{font-size:12.5px;line-height:1.65;padding:10px 12px;border-radius:10px;background:rgba(56,189,248,.1);margin:10px 0;}',
        '.rptex-full-density{display:inline-flex;gap:4px;flex-wrap:wrap;}',
        '.rptex-full-density button{border:1px solid rgba(125,211,252,.45);background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:700;padding:8px 12px;border-radius:9px;cursor:pointer;}',
        '.rptex-full-density button:hover{background:rgba(56,189,248,.14);}',
        '.rptex-full-density button.on{background:#2563EB;border-color:#2563EB;color:#fff;}',
        '.rptex-full-cellbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-height:38px;padding:7px 12px;margin:8px 0;border:1px solid rgba(56,189,248,.5);border-radius:10px;background:rgba(56,189,248,.12);font-size:13px;}',
        '.rptex-full-cellbar b{color:#0369A1;}',
        'html.gaon-dark .rptex-full-cellbar b{color:#7DD3FC;}',
        '.rptex-full-cellbar .rptex-full-hint{margin-left:auto;font-size:11.5px;opacity:.7;}',
        '.rptex-full-topscroll{overflow-x:auto;overflow-y:hidden;height:16px;border:1px solid rgba(125,211,252,.35);border-bottom:0;border-radius:12px 12px 0 0;background:rgba(56,189,248,.06);}',
        '.rptex-full-topscroll>div{height:1px;}',
        '.rptex-full-scroll{overflow:auto;height:min(58vh,560px);min-height:380px;border:1px solid #9FB8DC;border-radius:0 0 12px 12px;cursor:grab;background:#F2F6FD;--rptex-pad:7px;--rptex-fs:12.5px;}',
        'html.gaon-dark .rptex-full-scroll{background:#0B1F3F;border-color:#2E5AA8;}',
        '.rptex-full-scroll[data-density="roomy"]{--rptex-pad:11px;--rptex-fs:14px;}',
        '.rptex-full-scroll[data-density="tight"]{--rptex-pad:3px;--rptex-fs:12px;}',
        '.rptex-full-scroll.dragging{cursor:grabbing;user-select:none;}',
        '.rptex-full-scroll::-webkit-scrollbar,.rptex-full-topscroll::-webkit-scrollbar,.rptex-full-mobile-scroll::-webkit-scrollbar{width:14px;height:14px;}',
        '.rptex-full-scroll::-webkit-scrollbar-thumb,.rptex-full-topscroll::-webkit-scrollbar-thumb,.rptex-full-mobile-scroll::-webkit-scrollbar-thumb{background:rgba(56,189,248,.55);border-radius:8px;border:3px solid transparent;background-clip:content-box;}',
        '.rptex-full-scroll::-webkit-scrollbar-track,.rptex-full-topscroll::-webkit-scrollbar-track,.rptex-full-mobile-scroll::-webkit-scrollbar-track{background:rgba(56,189,248,.08);}',
        '.rptex-full-table{border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:var(--rptex-fs,12.5px);}',
        '.rptex-full-table th,.rptex-full-table td{border-bottom:1px solid #B9CBE6;border-right:1px solid #C7D6EE;padding:var(--rptex-pad,7px) 8px;text-align:center;white-space:nowrap;background:#FFFFFF;box-sizing:border-box;}',
        'html body .rptex-full-table th:not(#gd-none),html body .rptex-full-table td:not(#gd-none){background-color:#FFFFFF !important;border-bottom-color:#AEC4E4 !important;border-right-color:#C0D2EC !important;}',
        'html body .rptex-full-table tr.rptex-group-b td:not(#gd-none){background-color:#EFF4FC !important;}',
        'html.gaon-dark .rptex-full-table th,html.gaon-dark .rptex-full-table td{background:#10294E;border-bottom-color:rgba(147,197,253,.42);border-right-color:rgba(147,197,253,.3);}',
        'html.gaon-dark body .rptex-full-table th:not(#gd-none),html.gaon-dark body .rptex-full-table td:not(#gd-none){background-color:#10294E !important;border-bottom-color:rgba(147,197,253,.42) !important;border-right-color:rgba(147,197,253,.3) !important;}',
        'html.gaon-dark body .rptex-full-table tr.rptex-group-b td:not(#gd-none){background-color:#0C2145 !important;}',
        '.rptex-full-table thead th{position:sticky;top:0;z-index:30;background:#D7E5F8;font-weight:800;font-size:12px;line-height:1.35;white-space:normal;word-break:keep-all;box-shadow:0 2px 0 #7FA8D9;}',
        'html body .rptex-full-table thead th:not(#gd-none){background-color:#D7E5F8 !important;}',
        'html.gaon-dark .rptex-full-table thead th{background:#1D4479;}',
        'html.gaon-dark body .rptex-full-table thead th:not(#gd-none){background-color:#1D4479 !important;}',
        '.rptex-full-table .rptex-fx1{position:sticky;left:0;z-index:20;width:96px;}',
        '.rptex-full-table .rptex-fx2{position:sticky;left:96px;z-index:20;width:204px;text-align:left;white-space:normal;word-break:keep-all;font-weight:700;}',
        '.rptex-full-table .rptex-fx3{position:sticky;left:300px;z-index:20;width:96px;font-weight:900;box-shadow:6px 0 8px -4px rgba(2,10,26,.45);}',
        '.rptex-full-table thead .rptex-fx1,.rptex-full-table thead .rptex-fx2,.rptex-full-table thead .rptex-fx3{z-index:40;background:#C3D7F5;}',
        'html body .rptex-full-table thead .rptex-fx1:not(#gd-none),html body .rptex-full-table thead .rptex-fx2:not(#gd-none),html body .rptex-full-table thead .rptex-fx3:not(#gd-none){background-color:#C3D7F5 !important;}',
        'html body .rptex-full-table tbody td.rptex-fx1:not(#gd-none){background-color:#E4EEFB !important;}',
        'html body .rptex-full-table tbody tr.rptex-group-b td.rptex-fx1:not(#gd-none){background-color:#D6E4F7 !important;}',
        'html body .rptex-full-table tbody td.rptex-fx2:not(#gd-none){background-color:#F4F8FE !important;}',
        'html body .rptex-full-table tbody tr.rptex-group-b td.rptex-fx2:not(#gd-none){background-color:#E8F0FC !important;}',
        'html body .rptex-full-table tbody td.rptex-fx3:not(#gd-none){background-color:#DFEBFA !important;}',
        'html body .rptex-full-table tbody tr.rptex-group-b td.rptex-fx3:not(#gd-none){background-color:#CFE0F6 !important;}',
        'html.gaon-dark .rptex-full-table thead .rptex-fx1,html.gaon-dark .rptex-full-table thead .rptex-fx2,html.gaon-dark .rptex-full-table thead .rptex-fx3{background:#26539B;}',
        'html.gaon-dark body .rptex-full-table thead .rptex-fx1:not(#gd-none),html.gaon-dark body .rptex-full-table thead .rptex-fx2:not(#gd-none),html.gaon-dark body .rptex-full-table thead .rptex-fx3:not(#gd-none){background-color:#26539B !important;}',
        'html.gaon-dark body .rptex-full-table tbody td.rptex-fx1:not(#gd-none){background-color:#1A3B6E !important;}',
        'html.gaon-dark body .rptex-full-table tbody tr.rptex-group-b td.rptex-fx1:not(#gd-none){background-color:#15315E !important;}',
        'html.gaon-dark body .rptex-full-table tbody td.rptex-fx2:not(#gd-none){background-color:#132F5C !important;}',
        'html.gaon-dark body .rptex-full-table tbody tr.rptex-group-b td.rptex-fx2:not(#gd-none){background-color:#0F2750 !important;}',
        'html.gaon-dark body .rptex-full-table tbody td.rptex-fx3:not(#gd-none){background-color:#1D4479 !important;}',
        'html.gaon-dark body .rptex-full-table tbody tr.rptex-group-b td.rptex-fx3:not(#gd-none){background-color:#183A6B !important;}',
        '.rptex-full-table td.rptex-fx1{font-weight:900;font-size:12px;color:#0369A1;white-space:normal;word-break:keep-all;}',
        'html.gaon-dark .rptex-full-table td.rptex-fx1{color:#7DD3FC;}',
        '.rptex-full-catbtn{border:0;background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:900;cursor:pointer;padding:2px;text-align:left;word-break:keep-all;}',
        '.rptex-full-catbtn span{display:block;font-weight:600;opacity:.7;font-size:11px;margin-top:2px;}',
        '.rptex-full-table tr.rptex-group-start td{border-top:2px solid #6E97C9;}',
        'html.gaon-dark .rptex-full-table tr.rptex-group-start td{border-top-color:#4A7FC4;}',
        '.rptex-full-table tr.rptex-full-edited-row td{background-image:linear-gradient(rgba(245,158,11,.16),rgba(245,158,11,.16));}',
        'html body .rptex-full-table tr.rptex-full-edited-row td:not(#gd-none){background-color:#FFF1CF !important;}',
        'html.gaon-dark body .rptex-full-table tr.rptex-full-edited-row td:not(#gd-none){background-color:#3D2F10 !important;}',
        '.rptex-full-table tr.rptex-row-hl td{background-image:linear-gradient(rgba(56,189,248,.22),rgba(56,189,248,.22));}',
        'html body .rptex-full-table tr.rptex-row-hl td:not(#gd-none){background-color:#D3E6FD !important;}',
        'html.gaon-dark body .rptex-full-table tr.rptex-row-hl td:not(#gd-none){background-color:#1E4A86 !important;}',
        '.rptex-full-table td.rptex-col-hl,.rptex-full-table th.rptex-col-hl{background-image:linear-gradient(rgba(56,189,248,.24),rgba(56,189,248,.24));}',
        'html body .rptex-full-table td.rptex-col-hl:not(#gd-none){background-color:#C9E1FC !important;}',
        'html body .rptex-full-table thead th.rptex-col-hl:not(#gd-none){background-color:#A9C8F2 !important;}',
        'html.gaon-dark body .rptex-full-table td.rptex-col-hl:not(#gd-none){background-color:#25548F !important;}',
        'html.gaon-dark body .rptex-full-table thead th.rptex-col-hl:not(#gd-none){background-color:#2F63AC !important;}',
        '.rptex-full-table td.rptex-cell-on{outline:3px solid #0284C7;outline-offset:-3px;}',
        '.rptex-full-contract-head{display:flex;gap:6px;align-items:center;justify-content:center;white-space:normal;word-break:keep-all;font-size:11.5px;cursor:pointer;}',
        '.rptex-full-contract-head input{width:17px;height:17px;accent-color:#0EA5E9;flex:none;}',
        '.rptex-full-excluded{opacity:.42;}',
        '.rptex-full-cell{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #9FB8DC;border-radius:8px;background:#FFFFFF;color:inherit;font:inherit;font-size:12.5px;text-align:right;}',
        'html.gaon-dark .rptex-full-cell{background:#0D2347;border-color:#3D68AC;}',
        '.rptex-full-cell:focus{outline:2px solid rgba(56,189,248,.65);border-color:#38BDF8;background:rgba(56,189,248,.08);}',
        '.rptex-full-cell.is-edited{border-color:#D97706;background:#FEF3C7;font-weight:800;}',
        'html.gaon-dark .rptex-full-cell.is-edited{background:#4A3608;border-color:#F59E0B;}',
        '.rptex-full-edited-tag{display:inline-block;margin-left:7px;font-size:10.5px;font-weight:900;color:#B45309;background:#FEF3C7;border-radius:99px;padding:2px 7px;vertical-align:middle;}',
        'html.gaon-dark .rptex-full-edited-tag{color:#FCD34D;background:rgba(245,158,11,.2);}',
        '.rptex-full-added{display:flex;flex-direction:column;gap:5px;align-items:stretch;}',
        '.rptex-full-added select{max-width:100%;padding:6px;border:1px solid rgba(125,211,252,.45);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:12px;}',
        '.rptex-full-label-input{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid rgba(125,211,252,.45);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:700;}',
        '.rptex-full-actions button,.rptex-full-mini{border:1px solid rgba(125,211,252,.45);background:transparent;color:inherit;font:inherit;font-size:11.5px;font-weight:700;padding:5px 9px;border-radius:8px;cursor:pointer;margin-left:4px;}',
        '.rptex-full-actions button:hover,.rptex-full-mini:hover{background:rgba(56,189,248,.14);}',
        '.rptex-full-empty{padding:22px!important;text-align:center!important;opacity:.7;}',
        '.rptex-full-mobile{display:none;}',
        '@media(max-width:700px){.rptex-full-desktop{display:none;}.rptex-full-mobile{display:block;}.rptex-full-density{display:none;}.rptex-full-cellbar .rptex-full-hint{display:none;}}',
        '.rptex-full-mobile-scroll{overflow:auto;height:min(56vh,520px);min-height:360px;border:1px solid rgba(125,211,252,.35);border-radius:12px;--rptex-mpad:10px;}',
        '.rptex-full-mobile-scroll[data-density="roomy"]{--rptex-mpad:14px;}',
        '.rptex-full-mobile-scroll[data-density="tight"]{--rptex-mpad:6px;}',
        '.rptex-full-chips{position:sticky;top:0;z-index:30;display:flex;gap:6px;overflow-x:auto;padding:10px;background:#E3EDFB;border-bottom:1px solid rgba(125,211,252,.3);}',
        'html.gaon-dark .rptex-full-chips{background:#12305E;}',
        '.rptex-full-chips button{flex:none;border:1px solid rgba(125,211,252,.45);background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:700;padding:8px 12px;border-radius:999px;cursor:pointer;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
        '.rptex-full-chips button.on{background:#2563EB;border-color:#2563EB;color:#fff;}',
        '.rptex-full-mcat{position:sticky;top:57px;z-index:20;display:block;width:100%;text-align:left;border:0;background:#DCE9FA;color:inherit;font:inherit;font-size:13px;font-weight:900;padding:9px 12px;cursor:pointer;}',
        'html.gaon-dark .rptex-full-mcat{background:#173763;}',
        '.rptex-full-mcat span{font-weight:600;opacity:.7;font-size:12px;}',
        '.rptex-full-mrow{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:var(--rptex-mpad,10px) 12px;border-bottom:1px solid #B9CBE6;background:#FFFFFF;}',
        '.rptex-full-mrow.rptex-group-b{background:#EFF4FC;}',
        'html.gaon-dark .rptex-full-mrow{background:#10294E;border-bottom-color:rgba(147,197,253,.42);}',
        'html.gaon-dark .rptex-full-mrow.rptex-group-b{background:#0C2145;}',
        '.rptex-full-mrow.rptex-full-edited-row{background:#FFF1CF;}',
        'html.gaon-dark .rptex-full-mrow.rptex-full-edited-row{background:#3D2F10;}',
        '.rptex-full-mlabel{flex:1;min-width:150px;word-break:keep-all;}',
        '.rptex-full-mlabel span{display:block;font-size:12px;opacity:.72;margin-top:3px;}',
        '.rptex-full-mcell{display:flex;flex-direction:column;gap:4px;font-size:11px;opacity:.85;width:104px;flex:none;}',
        '#rptex-call-float{border:0;border-radius:999px;padding:12px 20px;font:inherit;font-size:14px;font-weight:900;cursor:pointer;color:#fff;background:linear-gradient(135deg,#2563EB,#0EA5E9);box-shadow:0 12px 28px rgba(37,99,235,.45);transition:right .28s ease,transform .15s,filter .15s;}',
        '#rptex-call-float:hover:not(:disabled){filter:brightness(1.12);transform:translateY(-1px);}',
        '#rptex-call-float:disabled{background:#94A3B8;box-shadow:none;cursor:not-allowed;opacity:.75;}',
      ].join('\n');
      document.head.appendChild(vs);
    }
    if (document.getElementById('rptex-styles')) return;
    var s = document.createElement('style');
    s.id = 'rptex-styles';
    s.textContent = [
      '#rptex-table table{border-collapse:collapse;font-size:12px;font-family:"Noto Sans KR",sans-serif;width:100%;min-width:500px;}',
      '#rptex-table th,#rptex-table td{border:1px solid #CBD5E1;padding:7px 10px;text-align:center;white-space:nowrap;}',
      '#rptex-table th{background:#001E42;color:#fff;font-weight:700;border-color:#001E42;}',
      '.rptex-cat{background:#D6DEE7;font-weight:700;color:#001E42;}',
      '.rptex-label{text-align:left;font-weight:600;color:#334155;min-width:120px;}',
      '.rptex-premium-row td{background:#EFF6FF;font-weight:700;color:#001E42;border-color:#C7D9F5;}',
      '.rptex-premium-row .rptex-cat{background:#C7D9F5;color:#001E42;}',
      '.rptex-prem-editable{cursor:text;min-width:60px;}',
      '.rptex-prem-editable:hover{outline:1px dashed #3182F6;border-radius:3px;background:rgba(49,130,246,.06);}',
      '.rptex-prem-editable:focus{outline:2px solid #3182F6;border-radius:3px;background:#fff;}',
      '.rptex-status{font-weight:800;border-radius:6px;padding:2px 9px;font-size:11px;display:inline-block;cursor:pointer;user-select:none;transition:opacity .1s;}',
      '.rptex-status:hover{opacity:0.75;}',
      '.rptex-status.ok{background:#EFF6FF;color:#3182F6;}',
      '.rptex-status.low{background:#FEF2F2;color:#DC2626;}',
      '.rptex-status.unregistered{background:#F2F4F6;color:#8B95A1;}',
      '.rptex-status.excess{background:#FFFBEB;color:#D97706;}',
      '.rptex-status.none{background:#F1F5F9;color:#64748B;cursor:default;}',
      '.rptex-amt-low{color:#DC2626!important;font-weight:800;background:#FEF2F2!important;}',
      '.rptex-editable-cell{cursor:text;}',
      '.rptex-editable-cell:hover{outline:1px dashed #3182F6;border-radius:3px;background:rgba(49,130,246,.06);}',
      '.rptex-editable-cell:focus{outline:2px solid #3182F6;border-radius:3px;background:#fff;}',
      '#rptex-premium-tbody td{border:1px solid #E2E8F0;padding:8px 12px;}',
      '.rptex-premium-input{width:100%;border:none;background:transparent;font-size:13px;font-family:"Noto Sans KR",sans-serif;color:#334155;outline:none;text-align:right;}',
      '.rptex-premium-input:focus{background:#EFF6FF;border-radius:4px;}',
      '.rptex-del-btn{border:none;background:none;cursor:pointer;color:#CBD5E1;font-size:16px;padding:0 4px;transition:color .15s;}',
      '.rptex-del-btn:hover{color:#DC2626;}',
      '.rptex-add-co-btn{margin-top:10px;padding:7px 16px;border:1.5px dashed #BAD7FB;border-radius:8px;background:#F8FBFF;color:#3182F6;font-size:12px;cursor:pointer;font-weight:600;font-family:"Noto Sans KR",sans-serif;}',
      '.rptex-add-co-btn:hover{background:#EFF6FF;}',
      '.rptex-meta-row{display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin-bottom:14px;}',
      '.rptex-meta-item{display:flex;align-items:center;gap:8px;}',
      '.rptex-meta-label{font-size:13px;font-weight:700;color:#334155;white-space:nowrap;}',
      '.rptex-meta-input{padding:7px 10px;border:1.5px solid #E2E8F0;border-radius:8px;font-size:13px;font-family:"Noto Sans KR",sans-serif;outline:none;}',
      '.rptex-meta-input:focus{border-color:#3182F6;}',
      '.lv-ok{color:#16A34A;} .lv-warn{color:#D97706;} .lv-over{color:#DC2626;} .lv-low{color:#DC2626;}',
      '@keyframes rptex-bounce{0%,80%,100%{transform:scale(0.6);opacity:.4;}40%{transform:scale(1.1);opacity:1;}}',
      /* ── 필수 보장 분석 카드 ── */
      '.rptex-ess-card{background:#fff;border:1px solid #EDF0F3;border-radius:28px;padding:32px 28px;margin-bottom:20px;box-shadow:0 4px 30px rgba(0,0,0,0.02);}',
      '.rptex-ess-card-title{font-size:20px;font-weight:800;color:#191F28;margin-bottom:2px;letter-spacing:-0.3px;}',
      '.rptex-ess-card-desc{font-size:13px;color:#6B7684;margin-bottom:26px;font-weight:500;}',
      '.rptex-ess-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:36px 16px;}',
      '.rptex-ess-grid-4col{grid-template-columns:repeat(4,1fr)!important;gap:28px 16px;}',
      '.rptex-ess-item{display:flex;flex-direction:column;align-items:center;text-align:center;min-width:0;}',
      '.rptex-ess-item-name{font-size:14px;font-weight:700;color:#191F28;margin-bottom:6px;letter-spacing:-0.2px;line-height:1.3;white-space:nowrap;}',
      '.rptex-ess-item-input{width:100%;text-align:center;border:none;background:transparent;font-size:13px;color:#8B95A1;font-weight:500;padding:0;margin-bottom:12px;font-family:"Noto Sans KR",sans-serif;outline:none;}',
      '.rptex-ess-item-input:focus{color:#3182F6;}',
      '.rptex-ess-item-btn{width:100%;max-width:112px;border:none;border-radius:16px;padding:10px 0;font-size:14px;font-weight:800;cursor:pointer;font-family:"Noto Sans KR",sans-serif;transition:transform .1s,opacity .12s;}',
      '.rptex-ess-item-btn:hover{opacity:.85;}',
      '.rptex-ess-item-btn:active{transform:scale(.95);}',
      '.rptex-ess-blue{background:#E8F3FF;color:#3182F6;}',
      '.rptex-ess-red{background:#FFF0F0;color:#F04452;}',
      '.rptex-ess-gray{background:#F2F4F6;color:#8B95A1;}',
      '.rptex-ess-orange{background:#FFF7E8;color:#D97706;}',
      /* ── 카톡 발송 순서(6단계) 스타일 ── */
      '.rptex-flow-wrap{margin-bottom:16px;}',
      '.rptex-flow-title{font-size:14px;font-weight:800;color:#001E42;margin-bottom:14px;}',
      '.rptex-flow-sub{font-weight:400;color:#94A3B8;font-size:11.5px;}',
      '.rptex-flow-step{background:#fff;border:1.5px solid #E2E8F0;border-radius:14px;padding:18px 18px 16px;margin-bottom:14px;}',
      '.rptex-flow-step-head{font-size:14px;font-weight:800;color:#191F28;margin-bottom:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.rptex-flow-num{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#3182F6;color:#fff;font-size:12px;font-weight:800;flex:none;}',
      '.rptex-flow-ta{width:100%;min-height:110px;border:1.5px solid #E2E8F0;border-radius:10px;padding:12px 14px;font-size:13px;font-family:"Noto Sans KR",sans-serif;color:#334155;resize:vertical;box-sizing:border-box;line-height:1.7;background:#F8FAFC;}',
      '.rptex-flow-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:10px;}',
      '.rptex-flow-note{font-size:12px;color:#64748B;}',
      /* ── 2단계: 카테고리별 이미지 목록 ── */
      '.rptex-job{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1.5px solid #E2E8F0;border-radius:12px;margin-bottom:8px;background:#fff;}',
      '.rptex-job-risk{border-color:#FBD5A5;background:#FFFCF7;}',
      '.rptex-job-ico{font-size:22px;flex:none;width:34px;text-align:center;}',
      '.rptex-job-main{flex:1;min-width:0;}',
      '.rptex-job-title{font-size:13.5px;font-weight:800;color:#191F28;}',
      '.rptex-job-desc{font-size:12px;color:#64748B;margin-top:2px;}',
      '.rptex-job-tag{display:inline-block;font-size:10.5px;font-weight:700;color:#D97706;background:#FFF7E8;border-radius:8px;padding:1px 7px;margin-left:6px;vertical-align:middle;}',
      '.rptex-legacy{margin-top:10px;font-size:12px;color:#64748B;}',
      '.rptex-legacy summary{cursor:pointer;font-weight:600;}',
      '.rptex-tabbar{display:flex;gap:6px;overflow-x:auto;position:sticky;top:0;z-index:5;background:#F8FAFC;padding:8px;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:14px;}',
      '.rptex-tab{flex:1 0 auto;white-space:nowrap;border:none;background:transparent;padding:9px 14px;border-radius:9px;font-size:13px;font-weight:700;color:#64748B;cursor:pointer;font-family:"Noto Sans KR",sans-serif;}',
      '.rptex-tab:hover{background:#EEF2F7;}',
      '.rptex-tab.active{background:#3182F6;color:#fff;}',
      '.rptex-tab-next{border:1.5px solid #BAD7FB;background:#F8FBFF;color:#3182F6;border-radius:8px;padding:8px 16px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:"Noto Sans KR",sans-serif;}',
      '.rptex-tab-next:hover{background:#EFF6FF;}',
      /* ── 상단 요약 바 / 메타 카드 / 접이식 검수 ── */
      '.rptex-sumbar{position:sticky;top:0;z-index:6;display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#001E42;color:#fff;border-radius:14px;padding:12px 16px;margin-bottom:14px;}',
      '.rptex-sumbar-main{flex:1;min-width:220px;}',
      '.rptex-sumbar-name{font-size:15px;font-weight:800;margin-right:10px;}',
      '.rptex-sumbar-chips{display:inline-flex;gap:6px;flex-wrap:wrap;vertical-align:middle;}',
      '.rptex-chip{display:inline-block;background:rgba(255,255,255,.14);border-radius:10px;padding:3px 10px;font-size:11.5px;font-weight:700;}',
      '.rptex-chip-bad{background:#F04452;color:#fff;}',
      '.rptex-chip-warn{background:#FBBF24;color:#001E42;}',
      '.rptex-sumbar-btn{border:1px solid rgba(255,255,255,.35);background:transparent;color:#fff;border-radius:9px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;font-family:"Noto Sans KR",sans-serif;}',
      '.rptex-sumbar-btn:hover{background:rgba(255,255,255,.12);}',
      '.rptex-check-btn{border:1px solid #7DD3FC;background:#EFF6FF;color:#1B64DA;border-radius:9px;padding:7px 12px;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;flex:none;}',
      '.rptex-check-btn:hover{background:#DCEBFF;}',
      'html.gaon-dark .rptex-check-btn{background:#10294E !important;border-color:#2E5AA8 !important;color:#EAF1FC !important;}',
      'html.gaon-dark .rptex-check-btn:hover{background:#173763 !important;}',
      '.rptex-meta-card{background:#fff;border:1.5px solid #E2E8F0;border-radius:14px;padding:12px 16px;margin-bottom:14px;}',
      '.rptex-sec{background:#fff;border:1.5px solid #E2E8F0;border-radius:14px;margin-bottom:10px;}',
      '.rptex-sec>summary{list-style:none;cursor:pointer;padding:14px 16px;font-size:13.5px;font-weight:800;color:#191F28;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.rptex-sec>summary::-webkit-details-marker{display:none;}',
      '.rptex-sec>summary::before{content:"▸";color:#94A3B8;transition:transform .15s;}',
      '.rptex-sec[open]>summary::before{transform:rotate(90deg);}',
      '.rptex-sec-badge{font-size:11.5px;font-weight:700;color:#64748B;background:#F1F5F9;border-radius:10px;padding:2px 10px;}',
      '.rptex-sec-body{padding:0 16px 16px;}',
      '.rptex-sec-note{font-size:12px;color:#64748B;margin:0 0 12px;}',
      /* ── 추천 카드 / 토스트 ── */
      '.rptex-job-rec{border-color:#3182F6;background:#F5F9FF;box-shadow:0 0 0 2px rgba(49,130,246,.12);}',
      '.rptex-job-recbadge{display:inline-block;font-size:10.5px;font-weight:800;color:#fff;background:#3182F6;border-radius:8px;padding:1px 8px;margin-right:6px;vertical-align:middle;}',
      '.rptex-toast{position:fixed;left:50%;bottom:32px;transform:translateX(-50%) translateY(20px);background:#191F28;color:#fff;padding:12px 20px;border-radius:12px;font-size:13px;font-weight:600;line-height:1.5;white-space:pre-line;text-align:center;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:99999;max-width:90vw;font-family:"Noto Sans KR",sans-serif;}',
      '.rptex-toast.show{opacity:1;transform:translateX(-50%) translateY(0);}',
            /* ── 니즈환기 카드 미리보기 모달 ── */
      '.rptex-pv-overlay{position:fixed;inset:0;background:rgba(15,23,42,.6);display:none;align-items:center;justify-content:center;z-index:99998;padding:16px;}',
      '.rptex-pv-box{background:#fff;border-radius:18px;width:min(720px,100%);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35);}',
      '.rptex-pv-head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #E2E8F0;}',
      '.rptex-pv-title{font-size:14.5px;font-weight:800;color:#191F28;}',
      '.rptex-pv-x{border:none;background:none;font-size:18px;color:#94A3B8;cursor:pointer;padding:4px 8px;}',
      '.rptex-pv-x:hover{color:#DC2626;}',
      '.rptex-pv-body{flex:1;overflow:auto;background:#E5E8EB;padding:12px;}',
      '.rptex-pv-scale{margin:0 auto;}',
      '.rptex-pv-foot{display:flex;align-items:center;gap:10px;padding:12px 18px;border-top:1px solid #E2E8F0;flex-wrap:wrap;}',
      '.rptex-pv-count{font-size:12px;color:#64748B;font-weight:700;}',

      /* ── 연령대별 적정 보험료 가이드 (하단 + 토글) ── */
      '.rptex-ageguide-wrap{margin-top:4px;margin-bottom:16px;display:flex;flex-direction:column;align-items:flex-start;}',
      '.rptex-ageguide-toggle{display:inline-flex;align-items:center;gap:8px;background:#F8FBFF;border:1.5px dashed #BAD7FB;border-radius:10px;padding:10px 16px;cursor:pointer;font-size:13px;font-weight:700;color:#3182F6;font-family:"Noto Sans KR",sans-serif;transition:all .15s;}',
      '.rptex-ageguide-toggle:hover{background:#EFF6FF;border-color:#3182F6;}',
      '.rptex-ageguide-toggle.open{background:#EFF6FF;}',
      '.rptex-ageguide-toggle-sub{font-weight:400;color:#94A3B8;font-size:11px;}',
      '.rptex-ageguide-plus{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:#3182F6;color:#fff;font-size:14px;font-weight:800;line-height:1;flex:none;transition:transform .2s ease;}',
      '.rptex-ageguide-toggle.open .rptex-ageguide-plus{transform:rotate(45deg);}',
      '.rptex-ageguide-body{margin-top:10px;width:100%;border:1.5px solid #E2E8F0;border-radius:12px;padding:14px;background:#fff;box-sizing:border-box;}',
      '.rptex-ageguide-tbl{border-collapse:collapse;width:100%;font-size:12px;font-family:"Noto Sans KR",sans-serif;}',
      '.rptex-ageguide-tbl th,.rptex-ageguide-tbl td{border:1px solid #E2E8F0;padding:9px 10px;}',
      '.rptex-ageguide-tbl th{background:#001E42;color:#fff;font-weight:700;text-align:center;}',
      '.rptex-ageguide-hl{background:#EFF6FF;}',
      '.rptex-ageguide-tag{display:inline-block;font-size:9.5px;font-weight:700;color:#3182F6;background:#DCEBFF;border-radius:8px;padding:1px 6px;margin-left:4px;vertical-align:middle;}',
      '.rptex-card-wrap{margin-top:14px;padding-top:14px;border-top:1px dashed #E2E8F0;}',
      /* ── 고객 리포트 링크 ── */

      '.rptex-link-wrap{display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:22px;align-items:start;margin:14px 0;}',
      '@media(max-width:980px){.rptex-link-wrap{grid-template-columns:1fr;}}',
      '.rptex-link-head{margin-bottom:12px;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}.rptex-link-head b{font-size:16px;}.rptex-link-head div div{font-size:12.5px;opacity:.75;margin-top:4px;}',
      '.rptex-link-card{border:1px solid rgba(125,211,252,.35);border-radius:16px;padding:16px;margin-bottom:12px;background:rgba(56,189,248,.05);}',
      '.rptex-link-card h4{margin:0 0 12px;font-size:14px;display:flex;align-items:center;gap:8px;flex-wrap:nowrap;word-break:keep-all;}',
      '.rptex-link-card h4 span{background:#3182F6;color:#fff;min-width:20px;width:auto;padding:0 6px;box-sizing:border-box;white-space:nowrap;height:20px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;flex:none;}',
      '.rptex-link-card label{display:block;font-size:12px;font-weight:700;opacity:.8;margin:12px 0 6px;}',
      '.rptex-link-card input[type=text],.rptex-link-card select,.rptex-link-card textarea{width:100%;box-sizing:border-box;border:1px solid rgba(125,211,252,.45);border-radius:10px;padding:10px 12px;font:inherit;font-size:13.5px;background:transparent;color:inherit;}',
      '.rptex-link-card textarea{resize:vertical;line-height:1.6;}',
      '.rptex-link-summary{background:rgba(56,189,248,.1);border-radius:10px;padding:11px 13px;font-size:13px;line-height:1.6;}',
      '.rptex-link-src{border:1px solid rgba(125,211,252,.3);border-radius:12px;padding:11px 12px;margin-top:9px;}',
      '.rptex-link-src b{font-size:13.5px;}.rptex-link-tag{font-size:11px;font-weight:800;background:rgba(56,189,248,.16);color:#0284C7;padding:3px 8px;border-radius:99px;margin-left:7px;}',
      'html.gaon-dark .rptex-link-tag{color:#7DD3FC;}',
      '.rptex-link-src small{display:block;opacity:.7;font-size:12px;margin-top:4px;line-height:1.5;}',
      '.rptex-link-ctl{display:flex;align-items:center;gap:8px;margin-top:9px;flex-wrap:wrap;}',
      '.rptex-link-seg{display:inline-flex;background:rgba(148,163,184,.16);border-radius:10px;padding:3px;gap:2px;}',
      '.rptex-link-seg button{border:0;background:transparent;font:inherit;font-size:12.5px;font-weight:700;padding:6px 12px;border-radius:8px;cursor:pointer;color:inherit;opacity:.75;}',
      '.rptex-link-seg button.on{background:#3182F6;color:#fff;opacity:1;}',
      '.rptex-link-seg button:hover{opacity:1;}',
      '.rptex-link-ord{margin-left:auto;display:flex;gap:5px;}',
      '.rptex-link-reset-btn,.rptex-link-ord button,.rptex-link-logo button,.rptex-link-actions button,.rptex-link-menubtn{border:1px solid rgba(125,211,252,.45);background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:700;padding:7px 12px;border-radius:9px;cursor:pointer;}',
      '.rptex-link-reset-btn:hover,.rptex-link-ord button:hover,.rptex-link-logo button:hover,.rptex-link-actions button:hover,.rptex-link-menubtn:hover{background:rgba(56,189,248,.14);}',
      '.rptex-link-logo{display:flex;align-items:center;gap:12px;border:1px solid rgba(125,211,252,.3);border-radius:12px;padding:11px 13px;font-weight:900;}',
      '.rptex-link-avatar{width:44px;height:44px;border-radius:50%;background:#EEF4FF;color:#1B64DA;font-weight:900;display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none;}',
      '.rptex-link-avatar img{width:100%;height:100%;object-fit:cover;}',
      '.rptex-link-note{font-size:12px;opacity:.72;line-height:1.65;margin-top:10px;}',
      '.rptex-link-dots{display:flex;gap:9px;flex-wrap:wrap;}',
      '.rptex-link-dots button{width:26px;height:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #CBD5E1;cursor:pointer;padding:0;}',
      '.rptex-link-dots button.on{box-shadow:0 0 0 2px #191F28;}',
      '.rptex-link-chk{display:flex!important;align-items:center;gap:10px;padding:10px 11px;border-radius:10px;font-size:13.5px!important;font-weight:600!important;opacity:1!important;cursor:pointer;margin:0!important;}',
      '.rptex-link-chk:hover{background:rgba(56,189,248,.08);}.rptex-link-chk input{width:17px;height:17px;accent-color:#3182F6;}',
      '.rptex-link-chk small{margin-left:auto;opacity:.6;font-size:12px;}',
      '.rptex-link-row{display:grid;grid-template-columns:1fr 1fr;gap:10px;}',
      '@media(max-width:560px){.rptex-link-row{grid-template-columns:1fr;}}',
      '.rptex-link-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;}',
      '.rptex-link-actions .rptex-link-primary{background:#3182F6;border-color:#3182F6;color:#fff;padding:9px 16px;}',
      '.rptex-link-actions .rptex-link-primary:hover{background:#1B64DA;}',
      '.rptex-link-menubtn{flex:none;white-space:nowrap;}',
      '.rptex-link-menubtn.rptex-link-primary{background:#3182F6;border-color:#3182F6;color:#fff;}',
      '.rptex-link-menubtn.rptex-link-primary:hover{background:#1B64DA;}',
      '.rptex-link-actions button:disabled{opacity:1;cursor:not-allowed;}',
      '.rptex-link-msg{margin-top:12px;font-size:13px;font-weight:700;color:#0284C7;}',
      'html.gaon-dark .rptex-link-msg{color:#7DD3FC;}',
      '.rptex-link-share{margin-top:16px;border:1px solid rgba(125,211,252,.35);border-radius:16px;overflow:hidden;background:#fff;color:#191F28;}',
      '.rptex-link-share-top{background:transparent;padding:0;text-align:center;font-size:22px;font-weight:900;}',
      '.rptex-link-share-top img{display:block;width:100%;max-height:300px;object-fit:contain;background:transparent;}',
      '.rptex-link-share-top:not(:has(img)){padding:26px 18px;}',
      '.rptex-link-share-body{padding:18px;}.rptex-link-share-body p{color:#6B7684;font-size:13px;line-height:1.65;}',
      '.rptex-link-share-body>a{display:block;text-align:center;background:#3182F6;color:#fff;text-decoration:none;font-weight:800;padding:13px;border-radius:12px;}',
      '.rptex-link-url{font-size:12px;color:#8B95A1;word-break:break-all;margin-top:11px;line-height:1.6;}',
      '.rptex-link-meta{font-size:12px;color:#6B7684;margin-top:6px;}',
      '.rptex-link-phone{position:sticky;top:78px;max-height:calc(100vh - 94px);display:flex;flex-direction:column;min-height:0;}',
      '.rptex-link-phone-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px;}',
      '.rptex-link-phone-head .rptex-link-phone-label{margin-bottom:0;}',
      '.rptex-link-phone-hint{font-size:11px;opacity:.65;font-weight:700;}',
      '.rptex-link-phone-toggle{flex:none;border:1px solid rgba(125,211,252,.55);background:transparent;color:inherit;font:inherit;font-size:12px;font-weight:800;padding:6px 11px;border-radius:999px;cursor:pointer;}',
      '.rptex-link-phone-toggle:hover{background:rgba(56,189,248,.16);}',
      '.rptex-link-phone.is-collapsed .rptex-link-screen{display:none;}',
      '@media(max-width:980px){.rptex-link-phone{position:static;max-height:none;}.rptex-link-screen{height:min(600px,72vh) !important;min-height:380px !important;}}',
      'html.gaon-dark .rptex-link-main{color:#EAF1FC;}',
      'html.gaon-dark .rptex-link-card{background:#10294E !important;border-color:#1E3E6E !important;color:#EAF1FC !important;}',
      'html.gaon-dark .rptex-link-card h4,html.gaon-dark .rptex-link-head b{color:#EAF1FC !important;}',
      'html.gaon-dark .rptex-link-card label{color:#C9D9F2 !important;}',
      'html.gaon-dark .rptex-link-card input[type=text],html.gaon-dark .rptex-link-card select,html.gaon-dark .rptex-link-card textarea{background:#0D2347 !important;border-color:#2E5AA8 !important;color:#EAF1FC !important;color-scheme:dark;}',
      'html.gaon-dark .rptex-link-card select option{background:#0D2347;color:#EAF1FC;}',
      'html.gaon-dark .rptex-link-summary,html.gaon-dark .rptex-link-src,html.gaon-dark .rptex-link-logo{background:#0D2347 !important;border-color:#1E3E6E !important;color:#EAF1FC !important;}',
      'html.gaon-dark .rptex-link-seg{background:rgba(125,211,252,.12) !important;}',
      'html.gaon-dark .rptex-link-seg button{color:#C9D9F2 !important;}',
      'html.gaon-dark .rptex-link-seg button.on{background:#2563EB !important;color:#fff !important;}',
      'html.gaon-dark .rptex-link-reset-btn,html.gaon-dark .rptex-link-ord button,html.gaon-dark .rptex-link-logo button,html.gaon-dark .rptex-link-actions button,html.gaon-dark .rptex-link-menubtn{border-color:#2E5AA8 !important;color:#EAF1FC !important;background:transparent !important;}',
      'html.gaon-dark .rptex-link-actions .rptex-link-primary,html.gaon-dark .rptex-link-menubtn.rptex-link-primary{background:#2563EB !important;border-color:#2563EB !important;color:#fff !important;}',
      'html.gaon-dark .rptex-link-chk{color:#EAF1FC !important;}',
      'html.gaon-dark .rptex-link-dots button.on{box-shadow:0 0 0 2px #EAF1FC;}',
      'html.gaon-dark .rptex-link-phone-label{color:#9DB9E4 !important;opacity:1;}',
      '.rptex-link-phone-label{font-size:12px;font-weight:800;opacity:.7;margin-bottom:9px;}',
      '.rptex-need-tools{display:flex;gap:8px;margin-top:10px;}',
      '.rptex-need-search{flex:1;min-width:0;border:1px solid rgba(125,211,252,.4);background:rgba(127,160,210,.08);color:inherit;font:inherit;font-size:13px;padding:9px 12px;border-radius:11px;}',
      '.rptex-need-only{border:1px solid rgba(125,211,252,.4);background:transparent;color:inherit;font:inherit;font-weight:800;font-size:12.5px;padding:0 13px;border-radius:11px;cursor:pointer;}',
      '.rptex-need-only.on{background:#3182F6;border-color:#3182F6;color:#fff;}',
      '.rptex-need-gtitle{font-size:12px;font-weight:900;color:#2F7DE1;margin:15px 2px 7px;}',
      'html.gaon-dark .rptex-need-gtitle{color:#7DD3FC !important;}',
      '.rptex-need-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:7px;}',
      '@media(max-width:640px){.rptex-need-grid{grid-template-columns:1fr;}}',
      '.rptex-need-row{box-sizing:border-box;min-width:0;display:flex;align-items:center;gap:9px;width:100%;height:100%;text-align:left;border:1px solid rgba(125,211,252,.3);background:rgba(127,160,210,.05);color:inherit;font:inherit;padding:10px 11px;border-radius:12px;cursor:pointer;}',
      '.rptex-need-row.on{background:#1D4ED8 !important;border-color:#60A5FA !important;color:#fff !important;box-shadow:0 4px 16px rgba(49,130,246,.45);}',
      '.rptex-need-chk{flex:none;width:22px;height:22px;border-radius:50%;border:2px solid rgba(96,165,250,.75);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#fff;}',
      '.rptex-need-row.on .rptex-need-chk{background:#fff;border-color:#fff;color:#1D4ED8;}',
      '.rptex-need-tt{flex:1;min-width:0;}',
      '.rptex-need-tt b{display:block;font-size:13.5px;line-height:1.35;}',
      '.rptex-need-tt small{display:block;opacity:.68;font-size:11.5px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.rptex-need-eye{flex:none;border:1px solid rgba(96,165,250,.6);background:transparent;color:#2F7DE1;font:inherit;font-weight:800;font-size:11.5px;padding:6px 10px;border-radius:99px;cursor:pointer;}',
      'html.gaon-dark .rptex-need-eye{color:#BFDBFE !important;}',
      '.rptex-need-row.on .rptex-need-eye{border-color:rgba(255,255,255,.75);color:#fff !important;}',
      '.rptex-need-fold{width:100%;text-align:left;border:0;background:transparent;color:inherit;opacity:.75;font:inherit;font-weight:800;font-size:12.5px;padding:8px 2px;cursor:pointer;}',
      '.rptex-need-count{font-size:12.5px;font-weight:800;color:#2F7DE1;margin:10px 2px 0;}',
      'html.gaon-dark .rptex-need-count{color:#BFDBFE !important;}',
      '.rptex-need-modal{position:fixed;inset:0;background:rgba(4,10,20,.72);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;}',
      '.rptex-need-sheet{background:#fff;color:#191F28;width:min(460px,100%);max-height:90vh;overflow:auto;border-radius:18px;padding:16px;}',
      '.rptex-need-sheet h4{margin:0 0 10px;font-size:15.5px;}',
      '.rptex-need-close{width:100%;border:0;background:#3182F6;color:#fff;font:inherit;font-weight:900;padding:13px;border-radius:12px;cursor:pointer;margin-top:12px;}',
      'html.gaon-dark .rptex-link-screen{background:#ffffff !important;color:#191F28 !important;color-scheme:light;}',
      'html.gaon-dark .rptex-link-screen .rptex-link-phead,html.gaon-dark .rptex-link-screen .rptex-link-hero,html.gaon-dark .rptex-link-screen .rptex-link-agent b,html.gaon-dark .rptex-link-screen .rptex-link-pbody>b{color:#191F28 !important;}',
      'html.gaon-dark .rptex-link-share{background:#ffffff !important;color:#191F28 !important;color-scheme:light;}',
      '.rptex-link-screen{border:9px solid #191F28;border-radius:38px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#B9CBE6 transparent;background:#fff;color:#191F28;height:min(720px,calc(100vh - 150px));min-height:420px;box-shadow:0 20px 50px rgba(25,31,40,.16);}',
      '.rptex-link-screen::-webkit-scrollbar{width:8px;}',
      '.rptex-link-screen::-webkit-scrollbar-thumb{background:#B9CBE6;border-radius:99px;border:2px solid transparent;background-clip:content-box;}',
      '.rptex-link-screen::-webkit-scrollbar-track{background:transparent;}',
      '.rptex-link-phead{display:flex;justify-content:space-between;align-items:center;padding:15px 18px 10px;font-weight:900;position:sticky;top:0;z-index:5;background:inherit;}',
      '.rptex-link-pbody{padding:4px 18px 26px;}',
      '.rptex-link-who{font-weight:800;margin:12px 0 7px;}',
      '.rptex-link-hero{font-size:1.7em;font-weight:900;letter-spacing:-.03em;line-height:1.3;margin-bottom:18px;}',
      '.rptex-link-need{color:#fff;padding:16px;margin-bottom:12px;}.rptex-link-need small{opacity:.85;font-weight:800;}',
      '.rptex-link-need b{display:block;line-height:1.55;margin-top:5px;white-space:pre-wrap;}',
      '.rptex-link-pcard{border:1px solid #EEF0F3;padding:16px;margin-bottom:12px;background:#fff;}',
      '.rptex-link-pcard small{display:block;color:#8B95A1;margin-top:4px;line-height:1.55;}',
      '.rptex-link-stats{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:12px;}',
      '.rptex-link-stats span{background:#F7F8FA;border-radius:12px;padding:12px;color:#8B95A1;font-size:.85em;font-weight:700;}',
      '.rptex-link-stats b{display:block;color:#191F28;font-size:1.25em;margin-top:4px;}',
      '.rptex-link-agent{display:flex;gap:12px;align-items:center;}.rptex-link-agent small{margin-top:2px;}',
      '.need-ic{display:inline-flex;width:26px;height:26px;border-radius:9px;background:linear-gradient(135deg,#38BDF8,#2563EB);color:#fff;align-items:center;justify-content:center;vertical-align:-6px;margin-right:8px;}',
      '.need-ic svg{width:15px;height:15px;}',
      /* v544 오피스 모던: 유리 카드·넉넉한 여백·알약 세그먼트 */
      '.rptex-link-card{border:1px solid rgba(148,197,255,.18) !important;border-radius:20px !important;padding:18px !important;background:rgba(148,197,255,.05) !important;box-shadow:none !important;}',
      '.rptex-link-card h4{font-size:15px !important;margin-bottom:12px !important;}',
      '.rptex-link-card h4>span:first-child{background:linear-gradient(135deg,#38BDF8,#2563EB) !important;border-radius:8px !important;min-width:24px !important;height:24px !important;}',
      '.rptex-fold-sum{font-size:12px;font-weight:600;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}',
      '.rptex-link-card label{font-size:12px !important;font-weight:800 !important;opacity:.75;margin:14px 0 7px !important;}',
      '.rptex-link-card input[type=text],.rptex-link-card select,.rptex-link-card textarea{border:1px solid rgba(148,197,255,.25) !important;border-radius:13px !important;padding:12px 13px !important;font-size:14px !important;background:rgba(10,22,40,.25) !important;}',
      'html:not(.gaon-dark) .rptex-link-card input[type=text],html:not(.gaon-dark) .rptex-link-card select,html:not(.gaon-dark) .rptex-link-card textarea{background:rgba(255,255,255,.75) !important;}',
      '.rptex-link-src{border:1px solid rgba(148,197,255,.16) !important;border-radius:16px !important;padding:14px !important;margin-top:10px !important;background:rgba(10,22,40,.2) !important;}',
      'html:not(.gaon-dark) .rptex-link-src{background:rgba(255,255,255,.6) !important;}',
      '.rptex-link-seg{display:flex !important;background:rgba(148,163,184,.18) !important;border-radius:12px !important;padding:3px !important;gap:0 !important;border:0 !important;}',
      '.rptex-link-seg button{flex:1;border:0 !important;background:transparent !important;color:inherit !important;font-weight:800 !important;font-size:12.5px !important;padding:9px !important;border-radius:9px !important;opacity:.75;}',
      '.rptex-link-seg button.on{background:#fff !important;color:#0A1628 !important;opacity:1;box-shadow:0 2px 10px rgba(0,0,0,.2);}',
      '.rptex-link-primary{background:linear-gradient(135deg,#38BDF8,#2563EB) !important;border:0 !important;border-radius:14px !important;padding:13px 20px !important;font-weight:900 !important;box-shadow:0 8px 24px rgba(37,99,235,.35);}',
      '.rptex-link-actions button{border-radius:14px !important;padding:12px 18px !important;font-weight:800 !important;}',
      '.rptex-link-note{font-size:12.5px !important;line-height:1.65 !important;}',
      '.rptex-need-row{border-radius:16px !important;padding:13px 14px !important;}',
      '.rptex-step2-tabs{border-radius:14px !important;padding:4px !important;}',
      '.rptex-step2-tabs button{border-radius:10px !important;padding:11px 10px !important;}',
      '.rptex-step2-tabs button.on{background:#fff !important;color:#0A1628 !important;box-shadow:0 2px 10px rgba(0,0,0,.2) !important;}',
      '.rptex-check-btn{border-radius:99px !important;padding:8px 14px !important;}',
      '.rptex-full-table th{padding:10px !important;}',
      '.rptex-full-table td{padding:9px 10px !important;}',

    ].join('');
    document.head.appendChild(s);
  }

  // ================================================================
  // ✅ 토스 CRM 화면 붙여넣기 (Ctrl+A → Ctrl+C → Ctrl+V)
  //    · 보장분석 화면  → exState (분석표/보험료/필수보장)
  //    · 고객 기본정보 화면 → custInfo (상담 목적·신청 일시·보험나이 자동 입력)
  // ================================================================

  // ── 1) 토스 CRM 보장분석 텍스트 파서 (독립 모듈: 이 블록 안에서만 쓰이는 이름들) ──
  var TossCrm = (function () {
    'use strict';
  var VAL_RE  = /^(-|[\d,]+(?:\.\d+)?\s*만원)$/;   // 카테고리 표의 값 한 칸
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var PREM_RE = /^[\d,]+\s*원\s*\|\s*\S+/;          // "60,270 원 | 월납"
  var COL_LABELS = ['보험명', '보험사명', '상품 종류', '계약일', '계약상태', '갱신 유무',
    '계약자/피보험자', '증권번호', '납입 여부', '납입주기/납입기간', '보장만기/만기연령',
    '납입종료일/종료연령', '월납보험료', '기납보험료', '잔여보험료', '총보험료'];

  function won(s) {
    var m = String(s == null ? '' : s).replace(/[,\s*]/g, '').match(/(\d+)원/);
    return m ? Number(m[1]) : null;
  }
  function man(s) {
    s = String(s == null ? '' : s).trim();
    if (s === '-' || s === '') return 0;
    var m = s.replace(/,/g, '').match(/([\d.]+)\s*만원/);
    return m ? Number(m[1]) : null;
  }
  function num(s) { var m = String(s == null ? '' : s).match(/\d+/); return m ? Number(m[0]) : null; }
  function split2(s) { var p = String(s == null ? '' : s).split('/'); return [p[0].trim(), p.slice(1).join('/').trim()]; }
  function sum(a) { return a.reduce(function (x, y) { return x + (y || 0); }, 0); }
  function idx(lines, text, from, to) {
    for (var i = from || 0, e = to == null ? lines.length : to; i < e; i++) if (lines[i] === text) return i;
    return -1;
  }
  function after(lines, label, from, to) { var i = idx(lines, label, from, to); return i < 0 ? null : lines[i + 1]; }
  function col(cols, label, k) { var v = (cols[label] || [])[k]; return v === undefined ? null : v; }

  function parse(text) {
    var warnings = [];
    var raw = String(text || '');
    var lines = raw.replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);

    var iDetail = idx(lines, '가입보험 상세정보');
    var iCat = idx(lines, '카테고리별 상세정보');
    var iList = idx(lines, '상품별 보장목록');
    if (iDetail < 0 || iCat < 0) {
      return { ok: false, error: '토스 CRM 보장분석 화면 전체(Ctrl+A)를 복사했는지 확인해 주세요.', warnings: warnings };
    }
    if (iList < 0) {
      iList = lines.length;
      warnings.push('"상품별 보장목록" 구간이 없어 보장명 단위 데이터 없이 합계표만 읽었어요. (항암 치료비·n대 수술비는 미가입으로 표시될 수 있어요)');
    }

    // 1) 고객 기본정보
    var bm = (after(lines, '생년월일', 0, iDetail) || '').match(/(\d{4}-\d{2}-\d{2})\s*\(보험나이\s*(\d+)세\)/);
    var client = {
      name: lines[0],
      insuNo: (raw.match(/Insu No\.\s*(\S+)/) || [])[1] || null,
      gender: after(lines, '성별', 0, iDetail),
      birth: bm ? bm[1] : null,
      insuranceAge: bm ? Number(bm[2]) : null,
      sangryeongDate: after(lines, '상령일', 0, iDetail),
      firstLinkedAt: after(lines, '최초 보험연결일', 0, iDetail)
    };

    // 2) 요약
    var pm = raw.match(/페이지 노출 보험\s*(\d+)개\s*\/\s*전체 보험\s*(\d+)개/);
    var summary = {
      shown: pm ? Number(pm[1]) : null,
      total: pm ? Number(pm[2]) : null,
      count: num(after(lines, '보험 개수', iDetail, iCat)),
      monthlyPremium: won(after(lines, '월납 보험료 합계', iDetail, iCat)),
      paidPremium: won(after(lines, '기납 보험료 합계', iDetail, iCat)),
      remainPremium: won(after(lines, '잔여 보험료 합계', iDetail, iCat)),
      totalPremium: won(after(lines, '총 보험료 합계', iDetail, iCat))
    };
    if (pm && pm[1] !== pm[2]) {
      warnings.push('화면에 보이는 보험은 ' + pm[1] + '개이고 전체는 ' + pm[2] +
        '개예요. CRM에서 숨김을 모두 풀고 다시 복사해 주세요.');
    }

    // 3) 계약 표 (라벨 다음 줄부터 계약 수(n)만큼이 값)
    var iName = idx(lines, '보험명', iDetail, iCat);
    var iIns = iName < 0 ? -1 : idx(lines, '보험사명', iName + 1, iCat);
    if (iName < 0 || iIns < 0) {
      return { ok: false, error: '가입보험 상세정보 표를 찾지 못했어요. 화면 전체를 다시 복사해 주세요.', warnings: warnings };
    }
    var n = iIns - iName - 1;
    var cols = {};
    for (var i = iName; i < iCat; i++) {
      var lab = lines[i];
      if (lab === '매니저 의견') break;
      if (COL_LABELS.indexOf(lab) >= 0) { cols[lab] = lines.slice(i + 1, i + 1 + n); i += n; }
    }
    var contracts = [];
    for (var k = 0; k < n; k++) {
      var cyc = split2(col(cols, '납입주기/납입기간', k));
      var cov = split2(col(cols, '보장만기/만기연령', k));
      var pay = split2(col(cols, '납입종료일/종료연령', k));
      contracts.push({
        index: k,
        name: col(cols, '보험명', k),
        insurer: col(cols, '보험사명', k),
        productType: col(cols, '상품 종류', k),
        contractDate: col(cols, '계약일', k),
        status: col(cols, '계약상태', k),
        renewal: col(cols, '갱신 유무', k),
        holderInsured: col(cols, '계약자/피보험자', k),
        policyNo: col(cols, '증권번호', k),
        payStatus: col(cols, '납입 여부', k),
        payCycle: cyc[0], payYears: num(cyc[1]),
        coverageEnd: cov[0], coverageEndAge: num(cov[1]),
        payEnd: pay[0], payEndAge: num(pay[1]),
        monthlyPremium: won(col(cols, '월납보험료', k)),
        paidPremium: won(col(cols, '기납보험료', k)),
        remainPremium: won(col(cols, '잔여보험료', k)),
        totalPremium: won(col(cols, '총보험료', k)),
        coverages: []
      });
    }

    // 4) 카테고리별 표: [대분류?] 소분류 합계 값×n  (대분류는 그룹 첫 행에만 나옴)
    var matrix = [];
    var iHead = idx(lines, '보험명', iCat, iList);
    if (iHead >= 0) {
      var pos = iHead + 1 + n, pending = [], major = null;
      if (lines[pos] === '보장금액') pos++;
      while (pos < iList) {
        if (!VAL_RE.test(lines[pos])) { pending.push(lines[pos]); pos++; continue; }
        var run = [];
        while (pos < iList && VAL_RE.test(lines[pos])) run.push(lines[pos++]);
        var labels = pending.splice(0), minor = null;
        if (labels.length >= 2) { major = labels[labels.length - 2]; minor = labels[labels.length - 1]; }
        else if (labels.length === 1) { minor = labels[0]; }
        if (run.length !== n + 1) {
          warnings.push('"' + (minor || '?') + '" 행의 칸 수가 ' + run.length + '개예요(예상 ' + (n + 1) + '개).');
        }
        matrix.push({ major: major, minor: minor, totalMan: man(run[0]), byContract: run.slice(1).map(man) });
      }
    } else {
      warnings.push('카테고리별 보장 표를 찾지 못했어요.');
    }

    // 5) 상품별 보장목록: [보험사, 상품명, 상태, "보험료 | 납입주기"] + 헤더 8줄 + (8줄 × 행)
    var premIdx = [];
    for (var j = iList + 4; j < lines.length; j++) if (PREM_RE.test(lines[j])) premIdx.push(j);
    premIdx.forEach(function (p, bi) {
      var end = bi + 1 < premIdx.length ? premIdx[bi + 1] - 3 : lines.length;
      var insurer = lines[p - 3], name = lines[p - 2];
      var hdr = idx(lines, '보장종료일', p, end);
      if (hdr < 0) { warnings.push('"' + name + '" 보장목록 헤더를 찾지 못했어요.'); return; }
      var target = null;
      for (var c = 0; c < contracts.length; c++) {
        if (contracts[c].name === name && contracts[c].insurer === insurer && !contracts[c]._filled) { target = contracts[c]; break; }
      }
      if (!target) { warnings.push('보장목록의 "' + name + '" 계약을 상단 표에서 찾지 못했어요.'); return; }
      target._filled = true;
      if ((end - hdr - 1) % 8 !== 0) warnings.push('"' + name + '" 보장목록의 줄 수가 8의 배수가 아니에요.');
      for (var q = hdr + 1; q + 8 <= end; q += 8) {
        var r = lines.slice(q, q + 8);
        if (!DATE_RE.test(r[6]) || !DATE_RE.test(r[7])) {
          warnings.push('"' + name + '" 보장목록 형식이 달라 이후 행을 건너뛰었어요.');
          break;
        }
        var hasSlash = r[3].indexOf('/') >= 0, sp = split2(r[3]);
        target.coverages.push({
          holderInsured: r[0], major: r[1], minor: r[2], rawName: r[3],
          group: hasSlash ? sp[0] : null,        // 토스 분류명 (예: 암진단, 특정암진단)
          title: hasSlash ? sp[1] : r[3],        // 실제 담보명
          amountMan: man(r[4]), payYears: num(r[5]), start: r[6], end: r[7]
        });
      }
    });
    contracts.forEach(function (c) { delete c._filled; });

    // 6) 검산
    if (summary.count != null && summary.count !== n) {
      warnings.push('보험 개수(' + summary.count + ')와 읽은 계약 수(' + n + ')가 달라요.');
    }
    var active = contracts.filter(function (c) { return c.status === '정상' && c.payStatus === '납입중'; });
    var monthly = sum(active.map(function (c) { return c.monthlyPremium; }));
    if (summary.monthlyPremium != null && monthly !== summary.monthlyPremium) {
      warnings.push('월납 보험료 합계(' + summary.monthlyPremium + '원)와 계약별 합(' + monthly + '원)이 달라요.');
    }
    matrix.forEach(function (row) {
      if (Math.abs(sum(row.byContract) - row.totalMan) > 0.001) {
        warnings.push('"' + row.minor + '" 합계(' + row.totalMan + ')와 칸 합(' + sum(row.byContract) +
          ')이 달라요. 토스가 겹치는 특약을 합산하지 않았을 수 있어요.');
      }
    });

    return { ok: true, client: client, summary: summary, contracts: contracts, matrix: matrix, warnings: warnings };
  }
    return { parse: parse };
  })();

  // ── 1-b) 토스 CRM '고객 기본정보' 화면 파서 (상담 목적 · 신청 일시 · 보험나이) ──
  var CustInfo = (function () {
    'use strict';
    var CATEGORIES = ['또래월보험비교', '실비부족', '종합분석', '보장부족', '보장과잉'];
    var DT_RE = /^(\d{4})-(\d{2})-(\d{2})\s*\(.\)\s*(오전|오후)\s*(\d{1,2})시\s*(\d{1,2})분$/;

    function dtValue(s) {
      var m = DT_RE.exec(String(s || ''));
      if (!m) return 0;
      var h = Number(m[5]) % 12;
      if (m[4] === '오후') h += 12;
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h, Number(m[6])).getTime();
    }
    function idxOf(lines, text, from) {
      for (var i = from || 0; i < lines.length; i++) if (lines[i] === text) return i;
      return -1;
    }
    // 상담 목적 문구 → 이 도구의 상담 카테고리
    function mapCategory(purpose) {
      var t = String(purpose || '').replace(/\s+/g, '');
      if (CATEGORIES.indexOf(t) >= 0) return t;
      if (/또래/.test(t)) return '또래월보험비교';
      if (/실비|실손/.test(t)) return '실비부족';
      if (/과잉|과다|절감|절약/.test(t)) return '보장과잉';
      if (/부족|공백|보완/.test(t)) return '보장부족';
      if (/종합|전체|점검|분석/.test(t)) return '종합분석';
      return null;
    }

    function parse(text) {
      var warnings = [];
      var lines = String(text || '').replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);

      var iHead = idxOf(lines, '상담신청 일시');
      if (iHead < 0) return { ok: false, error: '고객 기본정보 화면의 "신청 이력" 표를 찾지 못했어요. 화면 전체(Ctrl+A)를 다시 복사해 주세요.', warnings: warnings };

      var iPurpose = -1;
      for (var i = iHead; i < Math.min(iHead + 6, lines.length); i++) if (lines[i] === '상담 목적') { iPurpose = i; break; }
      if (iPurpose < 0) return { ok: false, error: '"상담 목적" 열을 찾지 못했어요. 화면 전체(Ctrl+A)를 다시 복사해 주세요.', warnings: warnings };

      // 신청 이력 행: [No, 일시, 지역, 상담 목적] × n
      var apps = [], p = iPurpose + 1;
      while (p + 3 < lines.length + 0 && /^\d+$/.test(lines[p]) && /^\d{4}-\d{2}-\d{2}/.test(lines[p + 1])) {
        apps.push({ no: Number(lines[p]), dt: lines[p + 1], region: lines[p + 2], purpose: lines[p + 3], t: dtValue(lines[p + 1]) });
        p += 4;
      }
      if (!apps.length) return { ok: false, error: '신청 이력에 내용이 없어요.', warnings: warnings };

      // 가장 최근 신청 건 사용
      var pick = apps.slice().sort(function (a, b) { return b.t - a.t || a.no - b.no; })[0];
      if (apps.length > 1) {
        warnings.push('신청 이력이 ' + apps.length + '건이에요. 가장 최근 건(' + pick.dt + ' · ' + pick.purpose + ')을 사용했어요.');
      }

      var category = mapCategory(pick.purpose);
      if (!category) {
        warnings.push('상담 목적 "' + pick.purpose + '"은(는) 카테고리 목록에 없어 "종합분석"으로 넣었어요. 필요하면 상담 카테고리를 직접 바꿔주세요.');
        category = '종합분석';
      }

      var nameIdx = idxOf(lines, '고객명');
      var name = nameIdx >= 0 ? lines[nameIdx + 1] : lines[0];
      var bIdx = idxOf(lines, '생년월일');
      var am = bIdx >= 0 ? String(lines[bIdx + 1] || '').match(/\(보험나이\s*(\d+)세\)/) : null;

      return {
        ok: true,
        name: name,
        age: am ? Number(am[1]) : null,
        applyDateTime: pick.dt,
        purpose: pick.purpose,
        category: category,
        region: pick.region,
        count: apps.length,
        warnings: warnings
      };
    }
    return { parse: parse };
  })();

  // 갱신 유무 문구 → 'renewal'(갱신형) / 'non'(비갱신형) / 'unknown'
  function renewalType(s) {
    s = String(s || '').replace(/\s+/g, '');
    if (!s || s === '-') return 'unknown';
    if (/비갱신|갱신없|무갱신|갱신X|^N$|^아니/i.test(s)) return 'non';
    if (/갱신|^Y$|^있/i.test(s)) return 'renewal';
    return 'unknown';
  }

  // 보장기간이 1년(최대 400일) 이내인 담보 = 매년 갱신되는 담보 (실비 등)
  function isAnnualCoverage(v) {
    if (!v || !v.start || !v.end) return false;
    var d = (new Date(v.end) - new Date(v.start)) / 86400000;
    return d > 0 && d <= 400;
  }
  // 자동차보험은 CRM이 '비갱신형'으로 적어도 매년 갱신되므로 집계에서 제외
  var CRM_AUTO_RE = /자동차|Hicar|하이카|애니카|다이렉트\s*카|카\s*개인용/i;
  function isAutoInsurance(c) {
    return CRM_AUTO_RE.test(String(c.name || '') + ' ' + String(c.productType || ''));
  }
  // 계약 분류: 비갱신형인데 1년 갱신 담보가 일부 있으면 'mixed', 전부면 'renewal'
  function classifyRenewal(c) {
    var t = renewalType(c.renewal);
    var cov = c.coverages || [];
    var annual = cov.filter(isAnnualCoverage);
    if (t === 'non' && annual.length) t = (annual.length === cov.length) ? 'renewal' : 'mixed';
    var seen = {}, labels = [];
    annual.forEach(function (v) {
      var lb = (v.minor && v.minor !== '-') ? v.minor : (v.title || v.rawName);
      if (lb && !seen[lb]) { seen[lb] = 1; labels.push(lb); }
    });
    return { type: t, annualLabels: labels };
  }

  // ── 2) 파서 결과 → exState ──
  function crmShortInsurer(s) { return String(s || '').replace(/해상보험$/, '').replace(/보험$/, '').trim(); }
  function crmCleanName(s) { return String(s || '').replace(/^\(무\)\s*/, '').replace(/^무배당\s*/, '').trim(); }
  function crmFit(arr, n) { var a = (arr || []).slice(0, n); while (a.length < n) a.push(0); return a; }

  // ── 3) 항암 치료비 8개 항목 + n대/종 수술비: '상품별 보장목록'의 보장명으로 계산 ──
  // 같은 계약 안에서 겹치는 특약은 '가장 큰 금액 1개'만 인정(토스 표와 같은 방식), 계약끼리는 합산.
  var CRM_CANCER_ORDER = [
    '표적항암약물허가치료비', '중입자치료비', '세기조절방사선치료비', '양성자치료비',
    'CAR-T항암치료비', '로봇암 수술비', '암 수술비', '항암방사선·약물치료비'
  ];
  var CRM_CANCER_RULES = {
    '표적항암약물허가치료비': function (t) { return /표적항암/.test(t); },
    '중입자치료비':           function (t) { return /중입자/.test(t); },
    '세기조절방사선치료비':   function (t) { return /세기조절/.test(t); },
    '양성자치료비':           function (t) { return /양성자/.test(t); },
    // 토스는 '특정면역항암약물허가치료비'를 카티(CAR-T) 항에 넣어 보여줌 → 동일하게 맞춤
    // (면역항암 약물과 CAR-T는 실제로는 다른 치료이므로, 분리하려면 '|면역항암' 을 지우세요)
    'CAR-T항암치료비':        function (t) { return /카티|CAR-?T|면역항암/i.test(t); },
    '로봇암 수술비':          function (t) { return /(로봇|다빈치).*암|암.*(로봇|다빈치)/.test(t); },
    // '유사암제외' 같은 표기는 지우고 판단 / 로봇·다빈치 수술은 위 항목으로 분리 / 유사암 전용 수술은 제외
    '암 수술비':              function (t) {
      var s = String(t).replace(/(유사암|소액암|특정암)\s*제외/g, '');
      return /암.*수술/.test(s) && !/(로봇|다빈치)/.test(s) && !/(유사암|소액암|갑상선|제자리|경계성)/.test(s);
    },
    '항암방사선·약물치료비':  function (t) { return /항암방사선|항암약물치료/.test(t) && !/허가|표적|면역|카티|CAR/i.test(t); }
  };

  // 계약별로 '조건에 맞는 보장 중 최댓값' 배열 반환 (정상 계약만)
  function crmBestPerContract(parsed, testFn) {
    return parsed.contracts.map(function (c) {
      if (c.status !== '정상') return 0;
      var best = 0;
      c.coverages.forEach(function (v) {
        if (testFn(v) && (v.amountMan || 0) > best) best = v.amountMan;
      });
      return best;
    });
  }

  // n대 / n종 수술비 판별 (예: '1~5종 수술비', '질병1-7종수술비', '5대기관질병수술비') → 정리된 이름 or null
  function crmNSurgeryKey(v) {
    var t = String(v.title || v.rawName || '');
    if (!/수술/.test(t)) return null;
    // 표기 통일: ～ 〜 ∼ – — − → ~  /  1-5종 → 1~5종  /  1종~5종 → 1~5종
    t = t.replace(/[～〜∼–—―−]/g, '~')
         .replace(/(\d)\s*-\s*(\d)/g, '$1~$2')
         .replace(/(\d{1,2})\s*종\s*~\s*(\d{1,2})\s*종/g, '$1~$2종');
    var NRE = /(\d{1,2})\s*~\s*(\d{1,2})\s*(종|대)|(\d{1,2})\s*(종|대)/;
    var m = t.match(NRE);
    if (!m) return null;
    var side = /(상해|재해)/.test(t) ? '상해' : /질병/.test(t) ? '질병' : '';
    var s2 = t.replace(/\(.*?\)/g, '').replace(/\s+/g, '');
    if (NRE.test(s2)) return (side && !/(질병|상해|재해)/.test(s2) ? side : '') + s2;   // 이름 안에 범위가 있는 경우
    // 범위가 괄호 안에만 있는 경우 ('질병수술비(1~5종)') → 일반 '질병수술비'와 섞이지 않게 이름을 다시 만든다
    var range = m[1] ? m[1] + '~' + m[2] + m[3] : m[4] + m[5];
    return side + range + '수술비';
  }

  // 분석표에 쓰는 '권장기준 없는 수동 행' (가입하면 적정, 아니면 미가입 / 상태는 클릭으로 전환 가능)
  function crmManualRow(cat, label, per) {
    var total = per.reduce(function (s, v) { return s + (v || 0); }, 0);
    var rec = recommendFor(label);   // 상단 RECOMMEND에 기준금액을 넣으면 자동 판정
    return { cat: cat, label: label, customerSum: total, recommend: rec, manual: true,
      status: rec !== undefined ? computeRowStatus(total, rec) : (total > 0 ? 'ok' : 'unregistered'),
      perProduct: per };
  }

  function crmBuildExtraRows(parsed, existingRows) {
    var extra = [];
    var has = function (labels) {
      return existingRows.some(function (r) { return labels.indexOf(r.label) >= 0; });
    };

    // (1) 항암 치료비 8개 항목 — 항상 표시(없으면 미가입)
    CRM_CANCER_ORDER.forEach(function (name) {
      if (name === '암 수술비' && has(['암수술', '암수술비', '암 수술비'])) return; // 토스 표에 이미 있음
      var rule = CRM_CANCER_RULES[name];
      var per = crmBestPerContract(parsed, function (v) { return rule(v.rawName); });
      extra.push(crmManualRow('항암 치료비', name, per));
    });

    // (2) n대 / n종 수술비 — CRM 보장명에서 찾은 것만 행으로 추가, 없으면 '미가입' 자리표시 1행
    var keys = [], perByKey = {};
    parsed.contracts.forEach(function (c, ci) {
      if (c.status !== '정상') return;
      c.coverages.forEach(function (v) {
        var k = crmNSurgeryKey(v);
        if (!k) return;
        if (!perByKey[k]) { perByKey[k] = parsed.contracts.map(function () { return 0; }); keys.push(k); }
        if ((v.amountMan || 0) > perByKey[k][ci]) perByKey[k][ci] = v.amountMan;
      });
    });
    var NS_CAT = 'n대·종 수술비';
    if (keys.length) {
      keys.forEach(function (k) { extra.push(crmManualRow(NS_CAT, k, perByKey[k])); });
    } else {
      extra.push(crmManualRow(NS_CAT, 'n대·종 수술비', parsed.contracts.map(function () { return 0; })));
    }
    // (3) 상품별 보장목록에만 있고 카테고리 표에 없는 담보 → '미분류' 행으로 끌어오기 (v506)
    var known = {};
    existingRows.concat(extra).forEach(function (r) { known[essNorm(r.label)] = 1; });
    var essItems = [];
    ESSENTIAL_TEMPLATE.forEach(function (g) { g.items.forEach(function (it) { essItems.push([g.key, it.name]); }); });
    var uncl = {}, unclOrder = [];
    parsed.contracts.forEach(function (c, ci) {
      if (c.status !== '정상') return;
      (c.coverages || []).forEach(function (v) {
        if (!((v.amountMan || 0) > 0)) return;
        var minor = String(v.minor || '').trim(), title = String(v.title || v.rawName || '').trim();
        var label = (minor && minor !== '-' && minor.length >= 3) ? minor : title;
        if (!label) return;
        var nl = essNorm(label), nt = essNorm(title);
        if (known[nl] || known[nt]) return;
        var represented = Object.keys(known).some(function (k) {
          return k.length >= 4 && (nl.indexOf(k) >= 0 || k.indexOf(nl) >= 0 || nt.indexOf(k) >= 0);
        });
        if (represented) return;
        if (essItems.some(function (e) { return essentialRowMatches(e[0], e[1], label) || essentialRowMatches(e[0], e[1], title); })) return;
        if (CRM_CANCER_ORDER.some(function (nm) { return CRM_CANCER_RULES[nm](v.rawName || title); })) return;
        if (crmNSurgeryKey(v)) return;
        if (!uncl[nl]) { uncl[nl] = { label: label, per: parsed.contracts.map(function () { return 0; }) }; unclOrder.push(nl); }
        if ((v.amountMan || 0) > uncl[nl].per[ci]) uncl[nl].per[ci] = v.amountMan;
      });
    });
    unclOrder.forEach(function (k) { extra.push(crmManualRow('미분류', uncl[k].label, uncl[k].per)); });
    return extra;
  }

  // 운전자 담보(교통사고처리지원금·벌금·변호사선임비용)의 보장 시작일을 계약별로 수집 → 운전자보험 이미지의 '가입 시점 vs 법 개정' 비교에 사용
  var CRM_DRIVER_RE = /교통사고처리지원금|(대인|대물).*벌금|벌금.*(대인|대물)|스쿨존.*벌금|운전자.*벌금|변호사.*선임|선임.*비용/;
  function crmDriverStarts(parsed) {
    var out = [];
    parsed.contracts.forEach(function (c) {
      if (/해지|실효|만기|소멸/.test(String(c.status || ''))) return;
      var isDriverProduct = /운전자/.test(String(c.name || ''));
      var starts = [];
      (c.coverages || []).forEach(function (v) {
        var t = String(v.rawName || '') + ' ' + String(v.title || '') + ' ' + String(v.minor || '') + ' ' + String(v.major || '');
        if (/화재/.test(t)) return;
        if ((isDriverProduct || CRM_DRIVER_RE.test(t)) && (v.start || c.contractDate)) starts.push(v.start || c.contractDate);
      });
      if (!starts.length && isDriverProduct && c.contractDate) starts.push(c.contractDate);
      if (starts.length) {
        starts.sort();
        out.push({ name: (crmShortInsurer(c.insurer) + ' ' + crmCleanName(c.name)).trim(), start: starts[0] });
      }
    });
    out.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
    return out;
  }

  // 실손 세대 판정: 실손 계약/담보의 가장 이른 시작일(없으면 계약일) 기준
  function crmSilsonGen(parsed) {
    var SIL = /실손|실비|의료비/;
    var best = null;
    parsed.contracts.forEach(function (c) {
      if (c.status !== '정상') return;
      var nameHit = SIL.test(String(c.name || '') + ' ' + String(c.productType || ''));
      var dates = [];
      (c.coverages || []).forEach(function (v) {
        if (SIL.test(String(v.rawName || '') + ' ' + String(v.title || '')) && v.start) dates.push(v.start);
      });
      if (!nameHit && !dates.length) return;
      dates.sort();
      var d = dates[0] || c.contractDate;
      if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      var yb = /유병자|간편/.test(String(c.name || ''));
      if (!best || d < best.date) best = { date: d, yb: yb };
    });
    if (!best) return null;
    var gen = best.date < '2009-10-01' ? '1세대'
      : best.date < '2017-04-01' ? '2세대'
      : best.date < '2021-07-01' ? '3세대'
      : best.date < '2026-05-01' ? '4세대' : '5세대';
    return { label: (best.yb ? '유병자 · ' : '') + gen + ' (' + best.date + ' 가입)', gen: gen, date: best.date, yb: best.yb };
  }

    function crmToExState(parsed) {
    var cs = parsed.contracts, n = cs.length, seen = {};
    // 같은 보험사가 여러 건이어도 열 이름이 겹치지 않게 '보험사 + 상품명'으로 구성
    var companies = cs.map(function (c) {
      var base = (crmShortInsurer(c.insurer) + ' ' + crmCleanName(c.name)).trim();
      seen[base] = (seen[base] || 0) + 1;
      return seen[base] > 1 ? base + ' (' + seen[base] + ')' : base;
    });
    // 월납 보험료는 '정상 + 납입중' 계약만 반영 (토스 화면 합계와 같은 기준)
    var prem = cs.map(function (c) {
      return (c.status === '정상' && c.payStatus === '납입중') ? (c.monthlyPremium || 0) : 0;
    });
    var betaCatOf = function (label) {
      var t = String(label || '').replace(/\s+/g, '');
      if (/수술/.test(t)) return '수술비';
      if (/입원일당|간병/.test(t)) return '입원·간병';
      if (/후유장해|장해/.test(t)) return '후유장해';
      if (/골절/.test(t)) return '골절·상해';
      if (/배상책임|배상/.test(t)) return '배상책임';
      if (/벌금|변호사|교통사고|운전자/.test(t)) return '운전자';
      if (/화재/.test(t)) return '화재';
      if (/실손|의료비|입원의료|외래|통원/.test(t)) return '실손';
      if (/뇌/.test(t)) return '뇌혈관';
      if (/심장|심근/.test(t)) return '심장';
      if (/암/.test(t)) return '암';
      if (/진단/.test(t)) return '진단비';
      if (/사망/.test(t)) return '사망';
      return '기타 보장';
    };
    var rows = parsed.matrix.map(function (m) {
      var rec = recommendFor(m.minor);
      return { cat: /^beta$/i.test(m.major || '') ? betaCatOf(m.minor) : (m.major || ''), label: /^beta$/i.test(m.minor || '') ? ((m.major || '기타') + '비') : m.minor, customerSum: m.totalMan, recommend: rec,
        status: computeRowStatus(m.totalMan, rec), perProduct: crmFit(m.byContract, n) };
    });
    rows = rows.concat(crmBuildExtraRows(parsed, rows));

    // 갱신형 / 비갱신형 / 혼합 집계
    //  · 건수: 정상 계약 전체 (납입 끝난 계약 포함, 자동차보험·빈 계약 제외)
    //  · 보험료: 현재 납입 중인 금액만
    var ren = { renewal: { count: 0, premium: 0 }, non: { count: 0, premium: 0 },
                mixed: { count: 0, premium: 0 }, unknown: { count: 0, premium: 0 },
                list: [], excludedAuto: 0, hidden: 0 };
    if (parsed.summary && parsed.summary.total != null && parsed.summary.shown != null
        && parsed.summary.total > parsed.summary.shown) {
      ren.hidden = parsed.summary.total - parsed.summary.shown;
    }
    cs.forEach(function (c, i) {
      if (c.status !== '정상') return;
      if (isAutoInsurance(c)) { ren.excludedAuto++; return; }
      if (!prem[i] && !(c.coverages || []).length) return;
      var r = classifyRenewal(c);
      ren[r.type].count++;
      ren[r.type].premium += prem[i];
      ren.list.push({ name: companies[i], type: r.type, premium: prem[i], annual: r.annualLabels });
    });

    return {
      customerName: parsed.client.name, companies: companies, rows: rows, premiumAmounts: prem,
      gender: parsed.client.gender || '', driverStarts: crmDriverStarts(parsed), silsonGen: crmSilsonGen(parsed),
      renewalStats: ren,
      // 고객 링크 '내 보험 한눈에'용 계약 상세 (증권번호·계약자 정보는 넣지 않음)
      contracts: cs.map(function (c) {
        return { insurer: c.insurer || '', name: c.name || '', status: c.status || '',
          payStatus: c.payStatus || '', renewalType: classifyRenewal(c).type,
          monthlyPremium: c.monthlyPremium || 0, payEnd: c.payEnd || '', coverageEnd: c.coverageEnd || '', contractDate: c.contractDate || '',
          coverages: (c.coverages || []).map(function (v) {
            var cleanBeta = function (x) { return /^beta$/i.test(String(x || '').trim()) ? betaCatOf(v.title || v.rawName || v.minor || '') : (x || ''); };
            return { major: cleanBeta(v.major), minor: cleanBeta(v.minor), title: v.title || v.rawName || '',
              amountMan: v.amountMan || 0, start: v.start || '', end: v.end || '' };
          }) };
      }),
      sangryeongDate: parsed.client.sangryeongDate || ''
    };
  }

  function genderCode(s) {
    s = String(s || '');
    if (/여/.test(s)) return 'F';
    if (/남/.test(s)) return 'M';
    return '';
  }

  // 고객 나이에 맞는 연령대 평균 생활비를 입력칸에 자동 반영 (사용자가 직접 고친 뒤에는 건드리지 않음)
  function syncLivingToAge(force) {
    var livEl = document.getElementById('rptex-living');
    var lblEl = document.getElementById('rptex-living-label');
    var entry = livingEntryForAge(gState ? gState.age : 40);
    if (force) livingManual = false;
    if (livEl && !livingManual) livEl.value = entry.man;
    if (lblEl) lblEl.textContent = '월 생활비(만원) · ' + (livingIsAgeSpecific(entry) ? entry.label + ' 평균' : '전체 평균');
  }

  // ── 4) 화면 처리 ──
  function crmStatus(msg) { var el = document.getElementById('rptex-crm-status'); if (el) el.textContent = msg || ''; }
  function crmShowWarn(list, isError) {
    var box = document.getElementById('rptex-crm-warn'); if (!box) return;
    if (!list || !list.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.cssText = 'display:block;margin-top:12px;padding:12px 16px;border-radius:8px;font-size:12.5px;line-height:1.7;'
      + (isError ? 'background:#FEF2F2;border:1px solid #FECACA;color:#DC2626;' : 'background:#FFFBEB;border:1px solid #FDE68A;color:#B45309;');
    box.innerHTML = list.map(function (w) { return (isError ? '⚠️ ' : '• ') + esc(w); }).join('<br>');
  }
  function crmPasteReset() {
    var ta = document.getElementById('rptex-crm-text'); if (ta) ta.value = '';
    window.__gaonDbSilson = null;
    crmShowWarn(null); crmStatus('');
  }

  // 고객 정보(상담 목적·신청 일시·나이)를 이미 분석된 화면에 즉시 반영 (보장분석을 먼저 붙여넣은 경우)
  function applyCustInfoLive() {
    if (!gState || !custInfo) return;
    var ageEl = document.getElementById('rptex-age');
    var catEl = document.getElementById('rptex-category');
    var dtEl  = document.getElementById('rptex-apply-dt');
    if (custInfo.age) { gState.age = custInfo.age; if (ageEl) ageEl.value = custInfo.age; }
    if (custInfo.category) { gState.category = custInfo.category; gState.categoryConfirmed = true; if (catEl) catEl.value = custInfo.category; }
    gState.purposeLabel = custInfo.purpose || '';
    if (custInfo.applyDateTime) { gState.applyDateTime = custInfo.applyDateTime; if (dtEl) dtEl.value = custInfo.applyDateTime; }
    syncLivingToAge(false);
    refreshPremiumSummary();
    refreshAnalysisPremiumRow();
    var body = document.getElementById('rptex-ageguide-body');
    if (body && body.style.display !== 'none') renderAgeGuideTable();
    refreshFlowMessages();
  }

  window.rptExHandleCrmPaste = function () {
    var ta = document.getElementById('rptex-crm-text');
    if (!ta || !ta.value.trim()) return;
    var text = ta.value;
    var hasInfo = text.indexOf('상담신청 일시') >= 0;
    var hasCov  = text.indexOf('가입보험 상세정보') >= 0 && text.indexOf('카테고리별 상세정보') >= 0;
    crmShowWarn(null); crmStatus('⏳ 분석 중...');

    if (!hasInfo && !hasCov) {
      crmShowWarn(['토스 CRM 고객 기본정보 화면 또는 보장분석 화면 전체(Ctrl+A)를 복사했는지 확인해 주세요.'], true);
      crmStatus(''); return;
    }

    try {
      var info = hasInfo ? CustInfo.parse(text) : null;
      var parsed = hasCov ? TossCrm.parse(text) : null;
      var errs = [];
      if (info && !info.ok) { errs.push(info.error); info = null; }
      if (parsed && !parsed.ok) { errs.push(parsed.error); parsed = null; }
      if (parsed && (!parsed.matrix.length || !parsed.contracts.length)) {
        errs.push('카테고리별 보장 표를 읽지 못했어요. 화면 전체(Ctrl+A)를 다시 복사해 주세요.'); parsed = null;
      }
      if (!info && !parsed) { crmShowWarn(errs, true); crmStatus(''); return; }

      var warns = errs.slice();
      if (info) warns = warns.concat(info.warnings);
      if (parsed) warns = warns.concat(parsed.warnings);

      // 고객명 일치 확인 (다른 고객의 화면이 섞이지 않게)
      var curName = parsed ? parsed.client.name : (exState.rows.length ? exState.customerName : '');
      if (info && curName && info.name && info.name !== curName) {
        crmShowWarn(['고객명이 달라요. 고객 기본정보는 "' + info.name + '", 보장분석은 "' + curName + '"님이에요. [초기화] 후 같은 고객의 화면을 붙여넣어 주세요.'], true);
        crmStatus(''); return;
      }
      if (!info && parsed && custInfo && custInfo.name !== parsed.client.name) {
        warns.push('앞서 붙여넣은 고객 기본정보("' + custInfo.name + '")는 다른 고객이라 적용하지 않았어요.');
        custInfo = null;
      }
      if (info) custInfo = info;

      var statusParts = [];
      if (parsed) {
        var ageEl = document.getElementById('rptex-age');           // 보험나이 자동 입력 (render()가 이 값을 읽음)
        if (parsed.client.insuranceAge && ageEl) ageEl.value = parsed.client.insuranceAge;
        exState = crmToExState(parsed);
        window.__gaonDbSilson = exState.silsonGen || null;
        render();                                                    // custInfo 가 있으면 render() 안에서 함께 반영
        statusParts.push(parsed.client.name + '님 · 보험 ' + parsed.contracts.length + '건 · 보장분석 완료');
        if (!custInfo) warns.push('고객 기본정보 화면도 붙여넣으면 상담 카테고리·신청 일시가 자동으로 입력돼요.');
        if (!exState.gender) warns.push('CRM에서 성별을 읽지 못했어요. 상단 ‘성별’에서 직접 선택하면 갑상선암 통계 문구가 맞춰져요.');
      } else if (gState) {
        applyCustInfoLive();                                         // 보장분석이 먼저 들어와 있던 경우
      }
      if (info) {
        statusParts.push('상담 목적 "' + info.purpose + '" → ' + info.category + ' · 신청 ' + info.applyDateTime + ' 자동 입력');
        if (!parsed && !gState) statusParts.push('이제 보장분석 화면을 붙여넣어 주세요');
      }

      if (gState) setCrmCollapsed(true);                             // 분석 완료 → 붙여넣기 카드는 접고 요약 바만 표시
      ta.value = '';                                                 // 고객 정보가 화면에 남지 않도록 비움
      crmShowWarn(warns, false);
      crmStatus('✅ ' + statusParts.join(' · '));
    } catch (e) {
      console.error(e);
      crmShowWarn(['붙여넣기 분석 오류: ' + e.message], true); crmStatus('');
    }
  };

  // ================================================================
  // ✅ 토스 CRM 화면 붙여넣기 끝
  // ================================================================

  // ── v506 전체 보장 수정: 계약별 셀을 원본으로 삼는 파생 계산 ──
  function normalizeRows() {
    var n = (exState.companies || []).length;
    (exState.rows || []).forEach(function (r) {
      r.perProduct = crmFit(r.perProduct, n);
      if (r.recommend === undefined) r.recommend = recommendFor(r.label);
      r.origPerProduct = r.perProduct.slice();
      r.origCat = r.cat; r.origLabel = r.label;
      r.manualStatus = null; r.added = !!r.added;
    });
    exState.edit = { tab: 'contracts', query: '', filter: 'all', collapsed: {}, mobileCi: 0 };
    recomputeAllRows();
  }
  function recomputeRow(r) {
    r.customerSum = (r.perProduct || []).reduce(function (s, v, ci) {
      return s + ((gState && gState.premiums[ci] && gState.premiums[ci].excluded) ? 0 : (v || 0));
    }, 0);
    if (r.manualStatus) r.status = r.manualStatus;
    else if (r.recommend !== undefined) r.status = computeRowStatus(r.customerSum, r.recommend);
    else if (r.manual || r.added) r.status = r.customerSum > 0 ? 'ok' : 'unregistered';
    else r.status = 'none';
    return r;
  }
  function recomputeAllRows() { (exState.rows || []).forEach(recomputeRow); }
  function rowEdited(r) {
    if (r.added || r.manualStatus) return true;
    if (r.cat !== r.origCat || r.label !== r.origLabel) return true;
    return (r.perProduct || []).some(function (v, i) { return (v || 0) !== ((r.origPerProduct || [])[i] || 0); });
  }
  function editedRowCount() { return (exState.rows || []).filter(rowEdited).length; }
  // 수정 즉시 필수보장·니즈카드·내 보험 한눈에(링크 미리보기)·분석표에 반영.
  // 수동 수정값(계약별 셀·상태·필수보장 수동값)은 여기서 덮지 않는다.
  function refreshCoverageDerived() {
    recomputeAllRows();
    if (gState) {
      gState.lowItems = exState.rows.filter(function (r) { return r.status === 'low'; });
      gState.excessItems = exState.rows.filter(function (r) { return r.status === 'excess'; });
    }
    autoMapEssential(exState.rows);
    renderEssentialGrid();
    renderAnalysisTable();
    refreshMsg();
    if (document.getElementById('rptex-link-preview')) paintLinkPreview();
    var cnt = document.getElementById('rptex-full-edit-count');
    if (cnt) cnt.textContent = '수정 ' + editedRowCount() + '곳';
  }

  function render() {
    gState = null; // 이전 고객 제외 상태가 새 표 합계에 섞이지 않게
    normalizeRows();
    var rows = exState.rows, companies = exState.companies, customerName = exState.customerName;
    var premiumAmounts = exState.premiumAmounts || [];
    var lowItems  = rows.filter(function(r){ return r.status === 'low'; });
    var noneCount = rows.filter(function(r){ return r.status === 'none'; }).length;

    document.getElementById('rptex-result').style.display = 'block';

    var parsedMsg = premiumAmounts.length > 0
      ? ' · 보험료 ' + premiumAmounts.length + '건 자동 파싱됨'
      : ' · 보험료 수동 입력 필요';
    document.getElementById('rptex-summary').textContent =
      '✅ 총 ' + rows.length + '개 항목 중 ' + lowItems.length + '개 부족 항목 발견' +
      (noneCount ? ' (기준 미설정 ' + noneCount + '개)' : '') + parsedMsg;

    var ageEl0 = document.getElementById('rptex-age');
    var catEl0 = document.getElementById('rptex-category');
    var genEl0 = document.getElementById('rptex-gender');

    // 고객 기본정보 화면에서 읽은 값이 같은 고객이면 나이·상담 카테고리·신청 일시를 자동 적용
    var ci = (custInfo && custInfo.name === customerName) ? custInfo : null;
    if (catEl0) catEl0.value = (ci && ci.category) ? ci.category : '';
    if (ci && ci.age && ageEl0) ageEl0.value = ci.age;
    if (genEl0) genEl0.value = genderCode(exState.gender);

    // 새 고객 데이터가 로드될 때마다 필수 보장 카드는 템플릿에서 새로 복제
    // (이전 고객의 수동 수정값이 남지 않도록)
    ESSENTIAL_GROUPS = cloneEssentialTemplate();
    autoMapEssential(rows);

    gState = {
      customerName: customerName || '고객',
      age: Number((ageEl0 && ageEl0.value) || 40) || 40,
      gender: genEl0 ? genEl0.value : '',
      category: (ci && ci.category) || '',
      categoryConfirmed: !!(ci && ci.category),
      purposeLabel: ci ? (ci.purpose || '') : '',
      premiums: companies.map(function(name, i){
        return { name: name, amount: premiumAmounts[i] || 0 };
      }),
      lowItems: lowItems,
      excessItems: rows.filter(function(r){ return r.status === 'excess'; }),
      essentialGroups: ESSENTIAL_GROUPS,
      applyDateTime: (ci && ci.applyDateTime) || '',
    };

    syncLivingToAge(true);   // 고객 나이에 맞는 연령대 평균 생활비로 초기화

    exState.excluded={}; exState.checkConfirmed={}; exState.checkDone=0; exState.contractsDone=0; exState.openStep=1; exState.link=null;
    window.__gaonAnalysisLoaded=true; if(window.__gaonSyncAnalysisCollapse)window.__gaonSyncAnalysisCollapse();
    renderAnalysisTable();
    renderPremiumTable();
    renderChecklist(); renderContracts();
    renderEssentialGrid();

    // 가이드가 이미 펼쳐져 있는 상태였다면(고객 전환 시) 새 나이 기준으로 갱신
    var ageGuideBody = document.getElementById('rptex-ageguide-body');
    if (ageGuideBody && ageGuideBody.style.display !== 'none') renderAgeGuideTable();

    var dtInputInit = document.getElementById('rptex-apply-dt');
    if (dtInputInit) dtInputInit.value = gState.applyDateTime || '';
    var imgMsgInit = document.getElementById('rptex-flow-imgmsg');
    if (imgMsgInit) delete imgMsgInit.dataset.dirty;

    refreshFlowMessages();   // (내부에서 refreshMsg → 카테고리별 이미지 목록도 갱신)

    // on* 속성 방식으로 등록 → 고객을 여러 번 분석해도 리스너가 중복 쌓이지 않음
    var ageEl = document.getElementById('rptex-age');
    var catEl = document.getElementById('rptex-category');
    var genEl = document.getElementById('rptex-gender');
    var dtEl  = document.getElementById('rptex-apply-dt');
    var livEl = document.getElementById('rptex-living');
    if (ageEl) ageEl.oninput = function() {
      gState.age = Number(this.value) || 40;
      syncLivingToAge(false);
      refreshPremiumSummary(); refreshAnalysisPremiumRow(); refreshMsg();
      var body = document.getElementById('rptex-ageguide-body');
      if (body && body.style.display !== 'none') renderAgeGuideTable();
    };
    if (genEl) genEl.onchange = function() { gState.gender = this.value; renderImageJobs(); };
    if (catEl) catEl.onchange = function() { gState.category = this.value; gState.categoryConfirmed = !!this.value; gState.purposeLabel = ''; var im = document.getElementById('rptex-flow-imgmsg'); if (im) delete im.dataset.dirty; refreshFlowMessages(); renderChecklist(); };
    if (dtEl) dtEl.oninput = function() {
      gState.applyDateTime = this.value;
      var timeEl = document.getElementById('rptex-flow-time');
      if (timeEl) timeEl.value = buildTimeCheckMsg(gState);
      refreshFlowWarn(); renderChecklist();
    };
    if (livEl) livEl.oninput = function() { livingManual = true; renderImageJobs(); };
  }

  // ─── 분석표 렌더 (보험료 행 포함, 편집용 인터랙티브 테이블) ───
  function renderAnalysisTable() {
    var rows = exState.rows;
    var companies = exState.companies;

    var spans = {}, last = null, si = 0;
    rows.forEach(function(r, i) {
      if (r.cat !== last) { if (last !== null) spans[si] = i - si; last = r.cat; si = i; }
    });
    if (last !== null) spans[si] = rows.length - si;

    var total = gState.premiums.reduce(function(s,p){ return s+(p.amount||0); }, 0);
    var level = evalLevel(gState.age || 40, total);

    var html = '<table id="rptex-analysis-table"><thead><tr>'
      + '<th>대분류</th><th>소분류</th>'
      + '<th>고객 보장합산<br>(만원)</th>'
      + '<th>권장 기준<br>(만원)</th>'
      + '<th>상태</th>';
    companies.forEach(function(c){ html += '<th style="font-size:10px;color:#FBBF24;">' + esc(c) + '</th>'; });
    html += '</tr></thead><tbody>';

    html += '<tr class="rptex-premium-row" id="rptex-prem-row">'
      + '<td class="rptex-cat">💰 월납보험료</td>'
      + '<td style="text-align:left;font-weight:700;">보험사별 합계</td>'
      + '<td colspan="2" id="rptex-prem-total-cell" style="font-weight:800;color:#001E42;">' + total.toLocaleString() + '원</td>'
      + '<td id="rptex-prem-level-cell" style="font-weight:800;">' + level.emoji + ' ' + level.label + '</td>';
    companies.forEach(function(c, ci) {
      var amt = (gState.premiums[ci] && gState.premiums[ci].amount) ? gState.premiums[ci].amount : 0;
      html += '<td class="rptex-prem-editable" id="rptex-prem-co-' + ci + '"'
            + ' contenteditable="true" spellcheck="false"'
            + ' onblur="window.rptExPremCellEdit(this,' + ci + ')">'
            + (amt ? amt.toLocaleString() : '-') + '</td>';
    });
    html += '</tr>';

    rows.forEach(function(r, i) {
      html += '<tr>';
      if (spans[i] !== undefined) {
        html += '<td class="rptex-cat" rowspan="' + spans[i] + '">' + esc(r.cat) + '</td>';
      }
      var meta   = ROW_STATUS_META[r.status] || ROW_STATUS_META.none;
      var amtCls = (r.status === 'low' || r.status === 'excess') ? 'rptex-amt-low' : '';
      var stLbl  = meta.label;
      var stCls  = meta.cls;
      var toggleAttr = ' onclick="window.rptExToggleStatus(' + i + ')" title="눌러서 상태 수동 지정"';
      html += '<td class="rptex-label">' + esc(r.label) + '</td>';
      html += '<td class="rptex-editable-cell ' + amtCls + '" id="rptex-amt-' + i + '"'
            + ' contenteditable="true" spellcheck="false"'
            + ' onblur="window.rptExCellEdit(this,' + i + ')">'
            + (r.customerSum || '-') + '</td>';
      html += '<td>' + (r.recommend !== undefined ? r.recommend.toLocaleString() : '-') + '</td>';
      html += '<td><span class="rptex-status ' + stCls + '" id="rptex-st-' + i + '"' + toggleAttr + '>' + stLbl + '</span></td>';
      r.perProduct.forEach(function(v){ html += '<td>' + (v ? v.toLocaleString() : '-') + '</td>'; });
      html += '</tr>';
    });

    html += '</tbody></table>';
    document.getElementById('rptex-table').innerHTML = html;
  }

  window.rptExPremCellEdit = function(el, ci) {
    var raw = el.innerText.replace(/,/g,'').replace(/원/g,'').trim();
    var val = parseFloat(raw) || 0;
    if (gState.premiums[ci]) gState.premiums[ci].amount = val;
    el.innerText = val ? val.toLocaleString() : '-';
    var inputs = document.querySelectorAll('#rptex-premium-tbody input[data-field="amount"]');
    if (inputs[ci]) inputs[ci].value = val ? val.toLocaleString() : '';
    refreshPremiumSummary();
    refreshAnalysisPremiumRow();
    refreshMsg();
  };

  function refreshAnalysisPremiumRow() {
    if (!gState) return;
    var total = gState.premiums.reduce(function(s,p){ return s+(p.amount||0); }, 0);
    var level = evalLevel(gState.age || 40, total);
    var tc = document.getElementById('rptex-prem-total-cell');
    if (tc) tc.textContent = total.toLocaleString() + '원';
    var lc = document.getElementById('rptex-prem-level-cell');
    if (lc) lc.textContent = level.emoji + ' ' + level.label;
    gState.premiums.forEach(function(p, ci) {
      var el = document.getElementById('rptex-prem-co-' + ci);
      if (el && document.activeElement !== el) el.textContent = p.amount ? p.amount.toLocaleString() : '-';
    });
  }

  window.rptExToggleStatus = function(rowIdx) {
    var r = exState.rows[rowIdx]; if (!r) return;
    var cycle = ['ok', 'low', 'unregistered', 'excess'];
    if (!r.manualStatus) r.manualStatus = 'ok';
    else {
      var idx = cycle.indexOf(r.manualStatus);
      r.manualStatus = idx >= cycle.length - 1 ? null : cycle[idx + 1];
    }
    refreshCoverageDerived();
    if (typeof renderFullEditTable === 'function') renderFullEditTable();
  };

  window.rptExCellEdit = function(el, rowIdx) {
    var r = exState.rows[rowIdx]; if (!r) return;
    var val = parseFloat(String(el.innerText).replace(/,/g, '').trim()) || 0;
    recomputeRow(r);
    var delta = val - (r.customerSum || 0);
    if (delta) {
      var ci = -1;
      for (var i = 0; i < (r.perProduct || []).length; i++) {
        if (!(gState.premiums[i] && gState.premiums[i].excluded)) { ci = i; break; }
      }
      if (ci < 0) ci = 0;
      if (!r.perProduct.length) r.perProduct = [0];
      r.perProduct[ci] = Math.max(0, (r.perProduct[ci] || 0) + delta);
    }
    refreshCoverageDerived();
    if (typeof renderFullEditTable === 'function') renderFullEditTable();
  };


  // ── v506 고객 링크 메인 통일: ① 검수 → ② 계약·전체 보장 수정 → ③ 고객 링크 ──
  function dupCompanies(){var seen={},dups=[];(exState.companies||[]).forEach(function(c){var k=String(c||'').trim();if(!k)return;if(seen[k]&&dups.indexOf(k)<0)dups.push(k);seen[k]=1});return dups}
  function renderChecklist(){
    var box=document.getElementById('rptex-checklist'); if(!box||!gState)return;
    var conf=exState.checkConfirmed||(exState.checkConfirmed={});
    var total=gState.premiums.reduce(function(s,p){return s+(p.excluded?0:(p.amount||0))},0);
    var included=gState.premiums.filter(function(p){return !p.excluded}).length;
    var dups=dupCompanies();
    var items=[
      ['name','고객명',gState.customerName&&gState.customerName!=='고객'?gState.customerName:'확인 필요',!!(gState.customerName&&gState.customerName!=='고객')],
      ['dt','신청 일시',gState.applyDateTime||'확인 필요',!!gState.applyDateTime],
      ['cat','상담 카테고리',gState.category||'확인 필요',!!gState.categoryConfirmed],
      ['cnt','계약 수',included?included+'건 포함':'0건 (가입 없음)',included>0||!!conf.cnt],
      ['prem','월 보험료 합계',total?total.toLocaleString()+'원':'0원',total>0||!!conf.prem],
      ['dup','중복 계약 의심',dups.length?dups.join(', ')+' 같은 이름 2건 이상':'없음',!dups.length||!!conf.dup]
    ];
    var left=items.filter(function(x){return !x[3]}).length;
    window.__rptexCheckLeft=left;
    if(exState.openStep===undefined)exState.openStep=1;
    if(exState.openStep!==1){box.innerHTML=stepHeadHtml(1,'검수',exState.checkDone?'검수 완료':'확인 필요 '+left+'개');applyFlowStage();return}
    box.innerHTML='<div style="border:1px solid rgba(125,211,252,.35);border-radius:16px;padding:16px;margin:14px 0;background:rgba(56,189,248,.07)">'
      +'<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>분석 전 검수</b><span style="font-size:12.5px;opacity:.8">'+(left?('확인 필요 '+left+'개 — 정리 전에는 다음 단계가 열리지 않아요'):'모두 확인됐어요')+'</span></div>'
      +items.map(function(x){return '<div style="display:flex;justify-content:space-between;gap:12px;align-items:center;padding:9px 0;border-bottom:1px dashed rgba(147,197,253,.25)"><div><b style="font-size:13.5px">'+x[1]+'</b><div style="font-size:12.5px;opacity:.75">'+esc(x[2])+'</div></div>'
        +(x[3]?'<span style="color:#22C55E;font-weight:800;font-size:12.5px">확인됨</span>'
              :(x[0]==='dup'?'<button type="button" class="rptex-check-btn" onclick="window.rptExConfirmCheck(\'dup\')">중복 아님으로 확인</button>'
              :x[0]==='cnt'?'<button type="button" class="rptex-check-btn" onclick="window.rptExConfirmCheck(\'cnt\')">가입 없음으로 확인</button>'
              :x[0]==='prem'?'<button type="button" class="rptex-check-btn" onclick="window.rptExConfirmCheck(\'prem\')">0원으로 확인</button>'
                            :'<span style="color:#F59E0B;font-weight:800;font-size:12.5px">확인 필요</span>'))
        +'</div>'}).join('')
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px">'
      +(left?'<span style="font-size:12.5px;opacity:.75">확인 필요 항목을 정리하면 검수 완료 버튼이 열려요.</span>'
            :exState.checkDone?'<span style="color:#22C55E;font-weight:800;font-size:13px">검수 완료</span><button type="button" class="rptex-check-btn" onclick="window.rptExReopenCheck()">다시 검수</button>'
            :'<button type="button" class="btn-action" style="width:auto;padding:7px 16px;font-size:13px" onclick="window.rptExDoneCheck()">검수 완료</button>')
      +'</div></div>';
    applyFlowStage();
  }
  function stepUnlocked(n){return n===1||(n===2&&exState.checkDone)||(n===3&&exState.contractsDone)}
  function stepHeadHtml(n,title,sum){
    var done=(n===1&&exState.checkDone)||(n===2&&exState.contractsDone);
    var lock=!stepUnlocked(n);
    return '<div style="border:1px solid rgba(125,211,252,.35);border-radius:14px;padding:10px 14px;margin:10px 0;background:rgba(56,189,248,.05);opacity:'+(lock?'.55':'1')+'">'
      +'<button type="button" onclick="window.rptExGoStep('+n+')" style="display:flex;align-items:center;gap:9px;width:100%;background:none;border:0;color:inherit;cursor:'+(lock?'not-allowed':'pointer')+';text-align:left;font:inherit;padding:2px 0">'
      +'<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;font-size:12px;font-weight:900;color:#fff;background:'+(done?'#22C55E':'#94A3B8')+'">'+(done?'✓':n)+'</span>'
      +'<b style="font-size:14px">'+title+'</b><span style="font-size:12.5px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(sum||'')+'</span>'
      +'<span style="margin-left:auto;opacity:.7;font-size:12px">▾</span></button></div>';
  }
  function renderStepPills(){
    var box=document.getElementById('rptex-step-pills'); if(!box||!exState)return;
    var names=['검수','계약·전체 보장 수정','고객 링크'];
    box.innerHTML='<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:14px 0 4px">'
      +names.map(function(name,i){var n=i+1;var done=(n===1&&exState.checkDone)||(n===2&&exState.contractsDone);var on=exState.openStep===n;var lock=!stepUnlocked(n);
        return (i?'<span style="opacity:.6;font-size:12px">›</span>':'')
        +'<button type="button" onclick="window.rptExGoStep('+n+')" style="display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:800;cursor:'+(lock?'not-allowed':'pointer')+';opacity:'+(lock?'.45':'1')+';border:1px solid '+(on?'transparent':'rgba(125,211,252,.45)')+';background:'+(on?'linear-gradient(135deg,#2563EB,#38BDF8)':'transparent')+';color:'+(on?'#fff':'inherit')+'">'
        +'<span style="display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;font-size:11px;color:#fff;background:'+(done&&!on?'#22C55E':on?'rgba(255,255,255,.25)':'#94A3B8')+'">'+(done?'✓':n)+'</span>'+name+'</button>'}).join('')
      +'</div>';
  }
  window.rptExGoStep=function(n){
    if(!stepUnlocked(n)){showToast('이전 단계를 먼저 완료해 주세요.');return}
    exState.openStep=(exState.openStep===n)?0:n;
    renderChecklist(); renderContracts();
    if(exState.openStep===3)renderReportLink();
  };
  function applyFlowStage(){
    renderStepPills();
    var fw=document.getElementById('rptex-flow-wrap');
    if(fw)fw.style.display='none'; // v506: 순서대로 복사·탭 발송 화면 제거(멘트 원본 DOM만 유지)
    var showLink=!!(exState&&exState.contractsDone&&exState.openStep===3);
    var h3=document.getElementById('rptex-step3-head');
    if(h3)h3.innerHTML=showLink?'':stepHeadHtml(3,'고객 링크',exState.contractsDone?'눌러서 열기':'계약·전체 보장 확정 후 열려요');
    var linkBox=document.getElementById('rptex-report-link');
    if(linkBox&&!showLink)linkBox.innerHTML='';
    var callBtn=document.getElementById('rptex-call-float');
    if(callBtn){
      var ready=!!gState;
      callBtn.disabled=!ready;
      callBtn.classList.toggle('is-ready',ready);
      callBtn.title=ready?'이 결과로 콜 시작':'분석 후 사용할 수 있어요';
    }
  }
  window.rptExDoneCheck=function(){
    if(window.__rptexCheckLeft>0){showToast('확인 필요 항목을 먼저 정리해 주세요.');return}
    exState.checkDone=1; exState.openStep=2; renderChecklist(); renderContracts();
    var c=document.getElementById('rptex-contracts'); if(c)c.scrollIntoView({behavior:'smooth',block:'center'});
  };
  window.rptExReopenCheck=function(){exState.checkDone=0;exState.contractsDone=0;exState.openStep=1;renderChecklist();renderContracts()};
  window.rptExDoneContracts=function(){
    exState.contractsDone=1; exState.openStep=3; renderChecklist(); renderContracts(); renderReportLink();
    var lb=document.getElementById('rptex-report-link'); if(lb)lb.scrollIntoView({behavior:'smooth',block:'start'});
  };
  window.rptExReopenContracts=function(){exState.contractsDone=0;exState.openStep=2;renderChecklist();renderContracts()};
  window.rptExConfirmCheck=function(k){exState.checkConfirmed=exState.checkConfirmed||{};exState.checkConfirmed[k]=1;renderChecklist()};
  // ── v506 ② 전체 보장 수정 표 ──
  function fullEditState(){
    if(!exState.edit)exState.edit={tab:'contracts',query:'',filter:'all',collapsed:{},mobileCi:0,density:'normal',sel:null};
    if(!exState.edit.density)exState.edit.density='normal';
    return exState.edit;
  }
  window.rptExStep2Tab=function(tab){fullEditState().tab=tab;renderContracts();};
  window.rptExFullSearch=function(v){fullEditState().query=String(v||'');renderFullEditTable();};
  window.rptExFullFilter=function(v){fullEditState().filter=v;renderFullEditTable();};
  window.rptExFullToggleCat=function(el){
    var st=fullEditState(),cat=el&&el.dataset?el.dataset.cat:'';
    st.collapsed[cat]=!st.collapsed[cat];renderFullEditTable();
  };
  window.rptExFullMobileCi=function(ci){fullEditState().mobileCi=ci;renderFullEditTable();};
  window.rptExFullDensity=function(v){
    fullEditState().density=v;
    document.querySelectorAll('.rptex-full-density button').forEach(function(b){b.classList.toggle('on',b.dataset.density===v);});
    document.querySelectorAll('.rptex-full-scroll,.rptex-full-mobile-scroll').forEach(function(el){el.dataset.density=v;});
  };
  function fullCellbarHtml(){
    var st=fullEditState(),sel=st.sel;
    if(!sel||!exState.rows[sel.i]||!gState||!gState.premiums[sel.ci])
      return '<span>셀을 누르면 어떤 보험의 어떤 담보인지 여기 표시돼요.</span><span class="rptex-full-hint">Enter 아래 칸 · Tab 오른쪽 칸 · Esc 취소</span>';
    var r=exState.rows[sel.i],p=gState.premiums[sel.ci];
    var meta=ROW_STATUS_META[r.status]||ROW_STATUS_META.none;
    var v=r.perProduct[sel.ci]||0;
    return '<span><b>'+esc(p.name||('계약 '+(sel.ci+1)))+'</b> · '+esc(r.cat)+' · <b>'+esc(r.label)+'</b> · '
      +(v?v.toLocaleString()+'만원':'미가입')
      +' (합계 '+(r.customerSum?r.customerSum.toLocaleString()+'만원':'미가입')
      +(r.recommend!==undefined?' · 권장 '+r.recommend.toLocaleString()+'만원':'')
      +' · '+meta.label+')</span><span class="rptex-full-hint">Enter 아래 칸 · Tab 오른쪽 칸 · Esc 취소</span>';
  }
  function highlightFullCell(i,ci){
    var t=document.querySelector('.rptex-full-table');if(!t)return;
    t.querySelectorAll('.rptex-row-hl').forEach(function(el){el.classList.remove('rptex-row-hl');});
    t.querySelectorAll('.rptex-col-hl').forEach(function(el){el.classList.remove('rptex-col-hl');});
    t.querySelectorAll('.rptex-cell-on').forEach(function(el){el.classList.remove('rptex-cell-on');});
    var tr=t.querySelector('tr[data-row="'+i+'"]');if(tr)tr.classList.add('rptex-row-hl');
    t.querySelectorAll('[data-col="'+ci+'"]').forEach(function(el){el.classList.add('rptex-col-hl');});
    var inp=t.querySelector('input.rptex-full-cell[data-row="'+i+'"][data-ci="'+ci+'"]');
    if(inp&&inp.closest('td'))inp.closest('td').classList.add('rptex-cell-on');
  }
  window.rptExFullCellFocus=function(el,i,ci){
    fullEditState().sel={i:i,ci:ci};
    el.dataset.before=el.value;
    setTimeout(function(){try{el.select();}catch(e){}},0);
    highlightFullCell(i,ci);
    var bar=document.getElementById('rptex-full-cellbar');if(bar)bar.innerHTML=fullCellbarHtml();
  };
  window.rptExFullCellKey=function(ev,el,i,ci){
    if(ev.key==='Escape'){
      ev.preventDefault();el.value=el.dataset.before||'';el.blur();return;
    }
    if(ev.key!=='Enter'&&ev.key!=='Tab')return;
    ev.preventDefault();
    var mobile=!!el.closest('.rptex-full-mobile');
    var scope=document.querySelector(mobile?'.rptex-full-mobile':'.rptex-full-desktop');
    var inputs=scope?Array.prototype.slice.call(scope.querySelectorAll('input.rptex-full-cell')):[];
    var idx=inputs.indexOf(el),target=null;
    if(ev.key==='Enter'){
      target=mobile?inputs[idx+1]:inputs.filter(function(x){return +x.dataset.ci===ci&&+x.dataset.row>i;})[0];
    }else{
      target=inputs[idx+(ev.shiftKey?-1:1)];
    }
    var ti=target?+target.dataset.row:null,tci=target?+target.dataset.ci:null;
    window.rptExFullCell(el,i,ci);
    if(ti===null)return;
    var next=document.querySelector((mobile?'.rptex-full-mobile':'.rptex-full-desktop')+' input.rptex-full-cell[data-row="'+ti+'"][data-ci="'+tci+'"]');
    if(next){next.focus();if(next.scrollIntoView)next.scrollIntoView({block:'nearest',inline:'nearest'});}
  };
  function bindFullTableScroll(){
    var sc=document.querySelector('.rptex-full-scroll'),top=document.querySelector('.rptex-full-topscroll');
    if(!sc||!top)return;
    var inner=top.querySelector('div'),table=sc.querySelector('table');
    var syncWidth=function(){if(inner&&table)inner.style.width=table.scrollWidth+'px';};
    syncWidth();requestAnimationFrame(syncWidth);
    if(sc.dataset.bound)return;sc.dataset.bound='1';
    var syncing=false;
    sc.addEventListener('scroll',function(){if(syncing)return;syncing=true;top.scrollLeft=sc.scrollLeft;syncing=false;});
    top.addEventListener('scroll',function(){if(syncing)return;syncing=true;sc.scrollLeft=top.scrollLeft;syncing=false;});
    sc.addEventListener('wheel',function(e){
      if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();sc.scrollLeft+=(e.deltaX||e.deltaY);}
    },{passive:false});
    var drag=null;
    sc.addEventListener('pointerdown',function(e){
      if(e.target.closest&&e.target.closest('input,button,label,select,a'))return;
      drag={x:e.clientX,y:e.clientY,sl:sc.scrollLeft,st:sc.scrollTop};
      sc.classList.add('dragging');
    });
    window.addEventListener('pointermove',function(e){
      if(!drag)return;
      sc.scrollLeft=drag.sl-(e.clientX-drag.x);
      sc.scrollTop=drag.st-(e.clientY-drag.y);
    });
    window.addEventListener('pointerup',function(){drag=null;sc.classList.remove('dragging');});
  }
  window.rptExFullCell=function(el,i,ci){
    var r=exState.rows[i];if(!r)return;
    var v=parseFloat(String(el.value).replace(/,/g,''))||0;
    if(v<0)v=0;
    r.perProduct[ci]=v;
    refreshCoverageDerived();renderFullEditTable();renderChecklist();
  };
  window.rptExFullLabel=function(el,i){
    var r=exState.rows[i];if(!r||!r.added)return;
    r.label=String(el.value||'').trim()||'새 담보';
    r.recommend=recommendFor(r.label);
    refreshCoverageDerived();renderFullEditTable();
  };
  window.rptExFullCat=function(el,i){
    var r=exState.rows[i];if(!r||!r.added)return;
    r.cat=el.value;refreshCoverageDerived();renderFullEditTable();
  };
  window.rptExFullStatus=function(i){
    var r=exState.rows[i];if(!r)return;
    var cycle=['ok','low','unregistered','excess'];
    if(!r.manualStatus)r.manualStatus='ok';
    else{
      var idx=cycle.indexOf(r.manualStatus);
      r.manualStatus=idx>=cycle.length-1?null:cycle[idx+1];
    }
    refreshCoverageDerived();renderFullEditTable();
  };
  window.rptExFullAddRow=function(){
    var st=fullEditState();st.query='';st.filter='all';delete st.collapsed['미분류'];
    var r={cat:'미분류',label:'새 담보',customerSum:0,recommend:undefined,manual:true,added:true,
      status:'unregistered',perProduct:(exState.companies||[]).map(function(){return 0;}),
      origPerProduct:(exState.companies||[]).map(function(){return 0;}),
      origCat:'미분류',origLabel:'새 담보',manualStatus:null};
    exState.rows.push(r);
    refreshCoverageDerived();renderContracts();
    var inp=document.querySelector('.rptex-full-label-input[data-row="'+(exState.rows.length-1)+'"]');
    if(inp){inp.focus();inp.select();}
  };
  window.rptExFullDeleteRow=function(i){
    var r=exState.rows[i];if(!r||!r.added)return;
    exState.rows.splice(i,1);
    refreshCoverageDerived();renderFullEditTable();renderChecklist();
  };
  window.rptExFullRevertRow=function(i){
    var r=exState.rows[i];if(!r)return;
    if(r.added){window.rptExFullDeleteRow(i);return;}
    r.perProduct=(r.origPerProduct||[]).slice();r.cat=r.origCat;r.label=r.origLabel;r.manualStatus=null;
    r.recommend=recommendFor(r.label);
    refreshCoverageDerived();renderFullEditTable();renderChecklist();
  };
  window.rptExFullRevertAll=function(){
    exState.rows=exState.rows.filter(function(r){return !r.added;});
    exState.rows.forEach(function(r){
      r.perProduct=(r.origPerProduct||[]).slice();r.cat=r.origCat;r.label=r.origLabel;r.manualStatus=null;
      r.recommend=recommendFor(r.label);
    });
    refreshCoverageDerived();renderFullEditTable();renderChecklist();
  };
  window.rptExContractPremium=function(el,i){
    if(!gState||!gState.premiums[i])return;
    gState.premiums[i].amount=parseFloat(String(el.value).replace(/,/g,''))||0;
    refreshPremiumSummary();refreshAnalysisPremiumRow();refreshMsg();renderChecklist();
    if(document.getElementById('rptex-link-preview'))paintLinkPreview();
  };
  function fullRowVisible(r,st){
    if(st.query){
      var q=st.query.replace(/\s+/g,'');
      if(String(r.cat+' '+r.label).replace(/\s+/g,'').indexOf(q)<0)return false;
    }
    if(st.filter==='need'&&!(r.status==='low'||r.status==='unregistered'))return false;
    if(st.filter==='edited'&&!rowEdited(r))return false;
    return true;
  }
  function fullStatusBtn(r,i){
    var meta=ROW_STATUS_META[r.status]||ROW_STATUS_META.none;
    return '<button type="button" class="rptex-status '+meta.cls+'" title="눌러서 상태 수동 지정 (한 바퀴 돌면 자동)" onclick="window.rptExFullStatus('+i+')">'+meta.label+(r.manualStatus?' ·':'')+'</button>';
  }
  function renderFullEditTable(){
    var box=document.getElementById('rptex-full-edit');if(!box||!gState)return;
    var st=fullEditState();
    // 다시 그려도 보던 위치 유지 (셀 수정·토글 때 맨 위로 튀지 않게)
    var oldSc=box.querySelector('.rptex-full-scroll'),oldTop=box.querySelector('.rptex-full-topscroll'),oldMo=box.querySelector('.rptex-full-mobile-scroll');
    var keep={sl:oldSc?oldSc.scrollLeft:0,st:oldSc?oldSc.scrollTop:0,msl:oldMo?oldMo.scrollLeft:0,mst:oldMo?oldMo.scrollTop:0};
    var cats=[];
    exState.rows.forEach(function(r){if(cats.indexOf(r.cat)<0)cats.push(r.cat);});
    var essLow=0,essNone=0;
    ESSENTIAL_GROUPS.forEach(function(g){g.items.forEach(function(it){
      if(it.status==='부족')essLow++;else if(it.status==='미가입')essNone++;
    });});
    var recJob=(IMG_JOBS||[]).filter(function(j){return j.recommended;})[0];
    var derived='<div class="rptex-full-derived">필수보장 부족 <b>'+essLow+'</b> · 미가입 <b>'+essNone+'</b>'
      +(recJob?' · 니즈카드 추천 <b>'+esc(recJob.title)+'</b>':'')
      +' · 수정값은 필수보장·니즈카드·내 보험 한눈에에 바로 반영돼요.</div>';
    var cellbar='<div class="rptex-full-cellbar" id="rptex-full-cellbar">'+fullCellbarHtml()+'</div>';
    // PC 표: 대분류·소분류·합계 열 왼쪽 고정 + 계약명 헤더 위쪽 고정
    var head='<tr><th class="rptex-fx1">대분류</th><th class="rptex-fx2">소분류(담보)</th><th class="rptex-fx3">합계<br>(만원)</th>'
      +'<th style="width:84px">권장<br>(만원)</th><th style="width:92px">상태</th>'
      +gState.premiums.map(function(p,ci){
        return '<th style="width:150px" data-col="'+ci+'" class="'+(p.excluded?'rptex-full-excluded':'')+'"><label class="rptex-full-contract-head">'
          +'<input type="checkbox" '+(p.excluded?'':'checked')+' onchange="window.rptExToggleContract('+ci+',this.checked)">'
          +'<span>'+esc(p.name||('계약 '+(ci+1)))+'</span></label></th>';
      }).join('')+'<th style="width:86px"></th></tr>';
    var body='',shown=0,groupIdx=0;
    cats.forEach(function(cat){
      var idxs=[];
      exState.rows.forEach(function(r,i){if(r.cat===cat&&fullRowVisible(r,st))idxs.push(i);});
      if(!idxs.length)return;
      var groupCls=(groupIdx++%2)?'rptex-group-b':'rptex-group-a';
      shown+=idxs.length;
      var needCnt=idxs.filter(function(i){return exState.rows[i].status==='low'||exState.rows[i].status==='unregistered';}).length;
      var collapsed=!!st.collapsed[cat]&&!st.query&&st.filter==='all';
      var catBtn='<button type="button" class="rptex-full-catbtn" data-cat="'+esc(cat)+'" onclick="window.rptExFullToggleCat(this)" title="눌러서 접기/펼치기">'
        +(collapsed?'▸':'▾')+' '+esc(cat)+'<span>'+idxs.length+'개'+(needCnt?' · 부족·미가입 '+needCnt:'')+'</span></button>';
      if(collapsed){
        var groupSum=idxs.reduce(function(sum,i){return sum+(exState.rows[i].customerSum||0);},0);
        body+='<tr class="rptex-group-start '+groupCls+'"><td class="rptex-fx1">'+catBtn+'</td>'
          +'<td class="rptex-fx2" style="opacity:.7">접혀 있어요</td>'
          +'<td class="rptex-fx3">'+(groupSum?groupSum.toLocaleString():'-')+'</td>'
          +'<td colspan="'+(3+gState.premiums.length)+'"></td></tr>';
        return;
      }
      idxs.forEach(function(i,k){
        var r=exState.rows[i],edited=rowEdited(r);
        var labelHtml=r.added
          ?'<div class="rptex-full-added"><select onchange="window.rptExFullCat(this,'+i+')" aria-label="대분류">'
            +cats.concat(cats.indexOf('미분류')<0?['미분류']:[]).map(function(c){
              return '<option value="'+esc(c)+'"'+(c===r.cat?' selected':'')+'>'+esc(c)+'</option>';}).join('')
            +'</select><input class="rptex-full-label-input" data-row="'+i+'" value="'+esc(r.label)+'" onchange="window.rptExFullLabel(this,'+i+')" aria-label="담보명"></div>'
          :esc(r.label);
        body+='<tr data-row="'+i+'" class="'+groupCls+' '+(k===0?'rptex-group-start ':'')+(edited?'rptex-full-edited-row':'')+'">'
          +'<td class="rptex-fx1">'+(k===0?catBtn:'')+'</td>'
          +'<td class="rptex-fx2">'+labelHtml+(edited?'<span class="rptex-full-edited-tag">수정됨</span>':'')+'</td>'
          +'<td class="rptex-fx3">'+(r.customerSum?r.customerSum.toLocaleString():'-')+'</td>'
          +'<td>'+(r.recommend!==undefined?r.recommend.toLocaleString():'-')+'</td>'
          +'<td>'+fullStatusBtn(r,i)+'</td>'
          +gState.premiums.map(function(p,ci){
            var v=r.perProduct[ci]||0,cellEdited=v!==((r.origPerProduct||[])[ci]||0);
            return '<td data-col="'+ci+'" class="'+(p.excluded?'rptex-full-excluded':'')+'"><input class="rptex-full-cell'+(cellEdited?' is-edited':'')+'" type="number" min="0" step="any" inputmode="decimal" value="'+(v||'')+'" placeholder="-" data-row="'+i+'" data-ci="'+ci+'" aria-label="'+esc(r.label)+' 계약별 금액(만원)" onfocus="window.rptExFullCellFocus(this,'+i+','+ci+')" onkeydown="window.rptExFullCellKey(event,this,'+i+','+ci+')" onchange="window.rptExFullCell(this,'+i+','+ci+')"></td>';
          }).join('')
          +'<td class="rptex-full-actions">'
          +(edited?'<button type="button" onclick="window.rptExFullRevertRow('+i+')">되돌리기</button>':'')
          +(r.added?'<button type="button" onclick="window.rptExFullDeleteRow('+i+')">삭제</button>':'')
          +'</td></tr>';
      });
    });
    var colCount=6+gState.premiums.length;
    if(!shown)body='<tr><td class="rptex-fx1"></td><td class="rptex-fx2 rptex-full-empty">조건에 맞는 담보가 없어요.</td><td class="rptex-fx3"></td><td colspan="'+(colCount-3)+'"></td></tr>';
    var tableWidth=96+204+96+84+92+150*gState.premiums.length+86;
    var desktop='<div class="rptex-full-desktop">'
      +'<div class="rptex-full-topscroll"><div></div></div>'
      +'<div class="rptex-full-scroll" data-density="'+esc(st.density)+'"><table class="rptex-full-table" style="width:'+tableWidth+'px"><thead>'+head+'</thead><tbody>'+body+'</tbody></table></div></div>';
    // 모바일: 계약 선택 칩 + 항목 목록 (칩 줄·대분류 줄 고정)
    if(st.mobileCi>=gState.premiums.length)st.mobileCi=0;
    var chips='<div class="rptex-full-chips">'+gState.premiums.map(function(p,ci){
      return '<button type="button" class="'+(ci===st.mobileCi?'on':'')+'" onclick="window.rptExFullMobileCi('+ci+')">'+esc(p.name||('계약 '+(ci+1)))+(p.excluded?' (제외)':'')+'</button>';
    }).join('')+'</div>';
    var mBody='',mGroupIdx=0;
    cats.forEach(function(cat){
      var idxs=[];
      exState.rows.forEach(function(r,i){if(r.cat===cat&&fullRowVisible(r,st))idxs.push(i);});
      if(!idxs.length)return;
      var mGroupCls=(mGroupIdx++%2)?'rptex-group-b':'rptex-group-a';
      var collapsed=!!st.collapsed[cat]&&!st.query&&st.filter==='all';
      mBody+='<button type="button" class="rptex-full-mcat '+mGroupCls+'" data-cat="'+esc(cat)+'" onclick="window.rptExFullToggleCat(this)">'+(collapsed?'▸':'▾')+' '+esc(cat)+' <span>'+idxs.length+'개</span></button>';
      if(collapsed)return;
      idxs.forEach(function(i){
        var r=exState.rows[i],ci=st.mobileCi,v=r.perProduct[ci]||0,edited=rowEdited(r);
        var labelHtml=r.added
          ?'<input class="rptex-full-label-input" data-row="'+i+'" value="'+esc(r.label)+'" onchange="window.rptExFullLabel(this,'+i+')" aria-label="담보명">'
          :'<b>'+esc(r.label)+'</b>';
        mBody+='<div class="rptex-full-mrow '+mGroupCls+(edited?' rptex-full-edited-row':'')+'"><div class="rptex-full-mlabel">'+labelHtml
          +'<span>합계 '+(r.customerSum?r.customerSum.toLocaleString()+'만원':'미가입')+(r.recommend!==undefined?' · 권장 '+r.recommend.toLocaleString()+'만원':'')+'</span></div>'
          +fullStatusBtn(r,i)
          +'<label class="rptex-full-mcell"><span>선택 계약(만원)</span><input class="rptex-full-cell'+(v!==((r.origPerProduct||[])[ci]||0)?' is-edited':'')+'" type="number" min="0" step="any" inputmode="decimal" value="'+(v||'')+'" placeholder="-" data-row="'+i+'" data-ci="'+ci+'" aria-label="'+esc(r.label)+' 금액(만원)" onfocus="window.rptExFullCellFocus(this,'+i+','+ci+')" onkeydown="window.rptExFullCellKey(event,this,'+i+','+ci+')" onchange="window.rptExFullCell(this,'+i+','+ci+')"></label>'
          +(edited?'<button type="button" class="rptex-full-mini" onclick="window.rptExFullRevertRow('+i+')">되돌리기</button>':'')
          +(r.added?'<button type="button" class="rptex-full-mini" onclick="window.rptExFullDeleteRow('+i+')">삭제</button>':'')
          +'</div>';
      });
    });
    if(!shown)mBody+='<div class="rptex-full-empty">조건에 맞는 담보가 없어요.</div>';
    box.innerHTML=derived+cellbar+desktop
      +'<div class="rptex-full-mobile"><div class="rptex-full-mobile-scroll" data-density="'+esc(st.density)+'">'+chips+mBody+'</div></div>';
    var cnt=document.getElementById('rptex-full-edit-count');
    if(cnt)cnt.textContent='수정 '+editedRowCount()+'곳';
    bindFullTableScroll();
    var sc=box.querySelector('.rptex-full-scroll'),tp=box.querySelector('.rptex-full-topscroll'),mo=box.querySelector('.rptex-full-mobile-scroll');
    if(sc){sc.scrollLeft=keep.sl;sc.scrollTop=keep.st;}
    if(tp)tp.scrollLeft=keep.sl;
    if(mo){mo.scrollLeft=keep.msl;mo.scrollTop=keep.mst;}
    if(st.sel)highlightFullCell(st.sel.i,st.sel.ci);
  }
  function renderContracts(){
    var box=document.getElementById('rptex-contracts'); if(!box||!gState)return;
    if(!exState.checkDone){box.innerHTML=stepHeadHtml(2,'계약·전체 보장 수정','검수 후 열려요');applyFlowStage();return}
    var total=gState.premiums.reduce(function(s,p){return s+(p.excluded?0:(p.amount||0))},0);
    var included=gState.premiums.filter(function(p){return !p.excluded}).length;
    if(exState.openStep!==2){
      box.innerHTML=stepHeadHtml(2,'계약·전체 보장 수정','포함 '+included+'건 · 월 '+total.toLocaleString()+'원'+(editedRowCount()?' · 수정 '+editedRowCount()+'곳':''));
      applyFlowStage();return;
    }
    var st=fullEditState();
    var tabs='<div class="rptex-step2-tabs" role="tablist">'
      +'<button type="button" role="tab" aria-selected="'+(st.tab==='contracts')+'" class="'+(st.tab==='contracts'?'on':'')+'" onclick="window.rptExStep2Tab(\'contracts\')">계약 포함·제외</button>'
      +'<button type="button" role="tab" aria-selected="'+(st.tab==='full')+'" class="'+(st.tab==='full'?'on':'')+'" onclick="window.rptExStep2Tab(\'full\')">전체 보장 수정</button></div>';
    var body='';
    if(st.tab==='contracts'){
      body=gState.premiums.map(function(p,i){
        return '<div style="display:flex;justify-content:space-between;gap:12px;align-items:center;padding:9px 0;border-bottom:1px dashed rgba(147,197,253,.25);opacity:'+(p.excluded?'.45':'1')+'">'
          +'<span style="min-width:0"><b style="font-size:13.5px">'+esc(p.name||('계약 '+(i+1)))+'</b>'
          +'<span style="display:flex;gap:6px;align-items:center;margin-top:5px;font-size:12.5px;opacity:.85">월 <input type="number" min="0" value="'+(p.amount||'')+'" placeholder="0" onchange="window.rptExContractPremium(this,'+i+')" style="width:110px;padding:5px 8px;border:1px solid rgba(125,211,252,.45);border-radius:8px;background:transparent;color:inherit;font:inherit">원</span></span>'
          +'<label style="display:flex;gap:7px;align-items:center;font-size:12.5px;font-weight:700;white-space:nowrap"><input type="checkbox" '+(p.excluded?'':'checked')+' onchange="window.rptExToggleContract('+i+',this.checked)" style="width:22px;height:22px;accent-color:#0EA5E9">포함</label></div>';
      }).join('')
      +'<div style="font-size:12.5px;opacity:.75;margin-top:10px">제외한 계약은 필수보장·니즈카드·내 보험 한눈에 계산에서 빠집니다. 전체 보장 수정값은 그대로 유지돼요.</div>';
    }else{
      body='<div class="rptex-full-toolbar">'
        +'<input type="search" value="'+esc(st.query)+'" placeholder="담보명 검색" oninput="window.rptExFullSearch(this.value)" aria-label="담보명 검색">'
        +'<div class="rptex-full-filters">'
        +[['all','전체'],['need','부족·미가입만'],['edited','수정됨만']].map(function(f){
          return '<button type="button" class="'+(st.filter===f[0]?'on':'')+'" onclick="window.rptExFullFilter(\''+f[0]+'\')">'+f[1]+'</button>';
        }).join('')+'</div>'
        +'<div class="rptex-full-density">'
        +[['roomy','편하게'],['normal','기본'],['tight','촘촘']].map(function(d){
          return '<button type="button" data-density="'+d[0]+'" class="'+(st.density===d[0]?'on':'')+'" onclick="window.rptExFullDensity(\''+d[0]+'\')">'+d[1]+'</button>';
        }).join('')+'</div>'
        +'<span id="rptex-full-edit-count">수정 '+editedRowCount()+'곳</span>'
        +'<button type="button" onclick="window.rptExFullAddRow()">+ 행 추가</button>'
        +'<button type="button" onclick="window.rptExFullRevertAll()">전체 되돌리기</button></div>'
        +'<div style="font-size:12.5px;opacity:.75;margin:8px 0">계약별 금액(만원)을 고치면 합계와 고객 화면이 바로 바뀌어요. 표 안을 끌어서 좌우로 움직일 수 있어요.</div>'
        +'<div id="rptex-full-edit"></div>';
    }
    box.innerHTML='<div style="border:1px solid rgba(125,211,252,.35);border-radius:16px;padding:16px;margin:14px 0;background:rgba(56,189,248,.05)">'
      +'<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>계약·전체 보장 수정</b>'
      +'<span style="font-size:12.5px;opacity:.8">포함 '+included+'건 · 월 '+total.toLocaleString()+'원</span></div>'
      +tabs+body
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px">'
      +(exState.contractsDone
        ?'<span style="color:#22C55E;font-weight:800;font-size:13px">확정됨</span><button type="button" class="btn-action" style="width:auto;padding:7px 16px;font-size:13px" onclick="window.rptExDoneContracts()">고객 링크로 돌아가기</button>'
        :'<button type="button" class="btn-action" style="width:auto;padding:7px 16px;font-size:13px" onclick="window.rptExDoneContracts()">확정하고 고객 링크 만들기</button>')
      +'</div></div>';
    if(st.tab==='full')renderFullEditTable();
    applyFlowStage();
  }
  window.rptExToggleContract=function(i,on){
    if(!gState||!gState.premiums[i])return;
    gState.premiums[i].excluded=!on;
    refreshCoverageDerived();
    renderChecklist(); renderContracts();
  };
  window.rptExStartCallFromDb=function(){
    if(!gState)return;
    var worst=null;
    exState.rows.forEach(function(r){if(r.recommend!==undefined){var d=r.recommend-(r.customerSum||0);if(d>0&&(!worst||d>worst.d))worst={label:r.label,d:d}}});
    window.__gaonDbCallSeed={category:gState.category||'',name:gState.customerName||'',lack:worst?(worst.label+' '+worst.d.toLocaleString()+'만원 부족'):''};
    if(window.switchGaonOfficeMenu)window.switchGaonOfficeMenu('call');
  };

  // ── v506 고객 리포트 링크: 검수→계약·전체 보장 수정→고객 링크 ──
  var LINK_ITEMS=[
    {id:'overview',name:'내 보험 한눈에',tag:'기본 표시',desc:'제일 위에 기본으로 떠요. 안의 버튼을 누르면 보장 한눈에·가입 내역·내 보험 달력·보장 시나리오가 각각 열려요.',place:'main'},
    {id:'need',name:'니즈환기 카드',tag:'DB 분석',desc:'보낼 카드를 골라요. 고른 카드만 링크에 들어가요.',place:'main'},
    {id:'must',name:'필수보장 카드',tag:'이미지 카드',desc:'고객이 누르면 한 화면에 다 들어오게 커져요.',place:'main'},
  ];
  function linkAffilShort(v){var a=String(v||'').split('/')[0].trim();return a==='가온사업단'?'토스인슈어런스':a;}
  // v517 설정 기억: 제작 설정만 로그인 계정별로 이 기기에 저장한다.
  // 고객 이름·보장 내용·링크·비밀번호 값은 저장하지 않는다(비밀번호 방식만 저장).
  var LINK_CARD_GREETING='자세히 보기를 눌러 확인해 주세요.';
  function linkSettingsKey(){
    var acct=String(window.__currentUserEmail||'').trim().toLowerCase()||getCurrentAdvisorName();
    return 'rptex-report-link-settings:v1:'+acct;
  }
  function linkDefaultSettings(){
    return {
      items:JSON.parse(JSON.stringify(LINK_ITEMS)),
      needCards:null,
      greeting:LINK_CARD_GREETING,
      design:{color:'#3182f6',radius:'18px',font:'1',bg:'#ffffff'},
      menus:[{id:'home',label:'메인',on:true},{id:'guide',label:'보장 가이드',on:true},
        {id:'pension',label:'연금·저축 가이드',on:true},{id:'claim',label:'보험금 청구 서류 안내',on:true},
        {id:'faq',label:'FAQ',on:true},{id:'insight',label:'담당자 소개',on:false}],
      firstPage:'home',scenarioInsurerDetail:true,
      days:'7',passMode:'none'
    };
  }
  function linkSanitizeSettings(raw){
    var d=linkDefaultSettings();
    if(!raw||typeof raw!=='object')return d;
    if(Array.isArray(raw.items)){
      var byId={};LINK_ITEMS.forEach(function(it){byId[it.id]=it;});
      var seen={},items=[];
      raw.items.forEach(function(x){
        if(!x||!byId[x.id]||seen[x.id])return;seen[x.id]=1;
        var it=JSON.parse(JSON.stringify(byId[x.id]));
        it.place=['main','more','off'].indexOf(x.place)>=0?x.place:it.place;
        items.push(it);
      });
      LINK_ITEMS.forEach(function(it){if(!seen[it.id])items.push(JSON.parse(JSON.stringify(it)));});
      d.items=items;
    }
    if(Array.isArray(raw.needCards))d.needCards=raw.needCards.filter(function(x){return typeof x==='string';}).slice(0,30);
    if(typeof raw.greeting==='string'&&raw.greeting.trim()){
      d.greeting=raw.greeting.trim()==='상담 내용 정리해서 보내드려요. 천천히 살펴보세요.'
        ?LINK_CARD_GREETING:raw.greeting.trim().slice(0,80);
    }
    if(raw.design&&typeof raw.design==='object'){
      if(['#3182f6','#12b76a','#7c5cff','#f79009','#f04452','#191f28'].indexOf(raw.design.color)>=0)d.design.color=raw.design.color;
      if(['6px','18px','28px'].indexOf(raw.design.radius)>=0)d.design.radius=raw.design.radius;
      if(['1','1.12'].indexOf(String(raw.design.font))>=0)d.design.font=String(raw.design.font);
      if(['#ffffff','#f2f4f6'].indexOf(raw.design.bg)>=0)d.design.bg=raw.design.bg;
    }
    if(Array.isArray(raw.menus)){
      var defById={},seenM={},menus=[];
      d.menus.forEach(function(m){defById[m.id]=m;});
      raw.menus.forEach(function(m){
        if(!m||!defById[m.id]||seenM[m.id])return;seenM[m.id]=1;
        menus.push({id:m.id,label:String(m.label||defById[m.id].label).trim().slice(0,20)||defById[m.id].label,on:!!m.on});
      });
      d.menus.forEach(function(m){if(!seenM[m.id])menus.push(m);});
      d.menus=menus;
    }
    var fp=d.menus.filter(function(m){return m.id===raw.firstPage&&m.on;})[0];
    d.firstPage=fp?fp.id:'home';
    d.scenarioInsurerDetail=raw.scenarioInsurerDetail!==false;
    if(['3','7','30'].indexOf(String(raw.days))>=0)d.days=String(raw.days);
    if(['none','birth','custom'].indexOf(raw.passMode)>=0)d.passMode=raw.passMode;
    return d;
  }
  function linkLoadSettings(){
    try{return linkSanitizeSettings(JSON.parse(localStorage.getItem(linkSettingsKey())||'null'));}
    catch(e){return linkDefaultSettings();}
  }
  function linkSaveSettings(L){
    L=L||linkState();
    try{
      localStorage.setItem(linkSettingsKey(),JSON.stringify({
        items:(L.items||[]).map(function(x){return {id:x.id,place:x.place};}),
        needCards:Array.isArray(L.needCards)?L.needCards.slice():null,
        greeting:L.greeting||LINK_CARD_GREETING,
        design:L.design,menus:L.menus,firstPage:L.firstPage,
        scenarioInsurerDetail:L.scenarioInsurerDetail!==false,
        days:String(L.days||'7'),passMode:L.passMode||'none'
      }));
    }catch(e){}
  }
  window.rptExLinkResetSettings=function(){
    if(!confirm('고객 링크 제작 설정을 기본값으로 되돌릴까요? 로고·사진·명함은 그대로예요.'))return;
    try{localStorage.removeItem(linkSettingsKey());}catch(e){}
    var L=linkState(),d=linkDefaultSettings();
    L.items=d.items;L.needCards=d.needCards;L.greeting=d.greeting;L.design=d.design;
    L.menus=d.menus;L.firstPage=d.firstPage;L.scenarioInsurerDetail=d.scenarioInsurerDetail;
    L.days=d.days;L.passMode=d.passMode;L.password='';
    linkSyncPages(L);renderReportLink();showToast('제작 설정을 기본값으로 되돌렸어요.');
  };
  function initLinkState(){
    var advisor=getCurrentAdvisorName();
    var logo='',photo='';
    try{logo=localStorage.getItem('rptex-report-logo:'+advisor)||'';photo=localStorage.getItem('rptex-report-photo:'+advisor)||'';}catch(e){}
    var greetEl=document.getElementById('rptex-flow-greet');
    var st=linkLoadSettings();
    exState.link={
      items:st.items,
      needCards:st.needCards,
      greetMent:(greetEl&&greetEl.value)||(gState?buildGreetingMsg(gState):''),
      greeting:st.greeting, guideMent:'',
      phone:window.currentUserPhone||'',
      affiliation:window.currentUserAffiliation||'',
      logo:logo,photo:photo,
      design:st.design,
      pages:['guide','pension','claim','faq'],
      menus:st.menus,
      firstPage:st.firstPage,scenarioInsurerDetail:st.scenarioInsurerDetail,
      days:st.days,passMode:st.passMode,password:'',
      created:null,busy:false,busyMode:'',msg:''
    };
    linkSyncPages(exState.link);
    return exState.link;
  }
  function linkState(){return exState.link||initLinkState();}
  function linkNeedJobs(){if(!IMG_JOBS.length)buildImageJobs();return IMG_JOBS;}
  function linkNeedSel(L){
    var jobs=linkNeedJobs();
    if(L.needCards==null){var rec=jobs.filter(function(j){return j.recommended;})[0]||jobs[0];L.needCards=rec?[rec.file]:[];}
    return jobs.filter(function(j){return L.needCards.indexOf(j.file)>=0;});
  }
  window.rptExLinkNeedToggle=function(i){
    var L=linkState();linkNeedSel(L);var j=linkNeedJobs()[i];if(!j)return;
    var k=L.needCards.indexOf(j.file);
    if(k>=0)L.needCards.splice(k,1);else L.needCards.push(j.file);
    linkSaveSettings(L);renderReportLink();
  };
  window.rptExLinkFoldCard=function(n){var L=linkState();L.foldCards=L.foldCards||{};L.foldCards[n]=!L.foldCards[n];renderReportLink();};
  window.rptExLinkNeedOnly=function(){var L=linkState();L.needOnly=!L.needOnly;renderReportLink();};
  window.rptExLinkNeedFold=function(g){var L=linkState();L.needOpen=L.needOpen||{};L.needOpen[g]=!L.needOpen[g];renderReportLink();};
  window.rptExLinkNeedSearch=function(v){
    var L=linkState();L.needQ=v;var q=String(v||'').trim();
    document.querySelectorAll('.rptex-need-row').forEach(function(r){
      r.style.display=(!q||r.getAttribute('data-title').indexOf(q)>=0)?'':'none';});
    document.querySelectorAll('.rptex-need-group').forEach(function(g){
      var any=false;g.querySelectorAll('.rptex-need-row').forEach(function(r){if(r.style.display!=='none')any=true;});
      g.style.display=any?'':'none';});
  };
  window.rptExLinkNeedPreview=function(i){
    var j=linkNeedJobs()[i];if(!j)return;
    var old=document.getElementById('rptex-need-modal');if(old)old.remove();
    var m=document.createElement('div');m.id='rptex-need-modal';m.className='rptex-need-modal';
    m.innerHTML='<div class="rptex-need-sheet"><h4>'+esc(j.title)+'</h4>'
      +'<div id="rptex-need-pvwrap" style="overflow:hidden"><div id="rptex-need-pv" style="width:640px;transform-origin:top left">'+j.build()+'</div></div>'
      +'<button type="button" class="rptex-need-close" onclick="document.getElementById(\'rptex-need-modal\').remove()">닫기</button></div>';
    m.onclick=function(e){if(e.target===m)m.remove();};
    document.body.appendChild(m);
    var pv=document.getElementById('rptex-need-pv'),wrap=document.getElementById('rptex-need-pvwrap');
    var scale=Math.min(1,wrap.clientWidth/640);
    pv.style.transform='scale('+scale+')';wrap.style.height=(pv.scrollHeight*scale)+'px';
  };
  window.rptExLinkCopyDomain=async function(){
    try{await navigator.clipboard.writeText('https://gaoninsu.vercel.app');showToast('주소가 복사됐어요. 공유 전용 카카오 앱에서 ① JavaScript SDK 도메인과 ② 제품 링크 관리 웹 도메인 두 곳에 등록하고, 제품 링크 관리 웹 도메인에도 이 주소를 추가해 주세요.');}
    catch(e){prompt('아래 주소를 복사해 JavaScript SDK 도메인과 제품 링크 관리 웹 도메인에도 등록해 주세요.','https://gaoninsu.vercel.app');}
  };
  function linkLogoHtml(L){
    return L.logo?'<img src="'+L.logo+'" alt="로고" style="max-height:52px;max-width:270px;object-fit:contain">'
      :esc(linkAffilShort(L.affiliation)||'소속');
  }
  function linkGuideDefault(L){
    var name=String((gState&&gState.customerName)||'').trim();
    var t=(name?name+'님, ':'')+'분석 결과 보내드렸어요.\n\n위 카드의 자세히 보기를 눌러 천천히 살펴보시고,\n궁금한 부분은 편하게 말씀해 주세요.';
    if(L.passMode==='birth')t+='\n\n열람 비밀번호는 생년월일 6자리예요.';
    else if(L.passMode==='custom'&&String(L.password||'').trim())t+='\n\n열람 비밀번호는 '+String(L.password).trim()+'예요.';
    return t;
  }
  window.rptExLinkPassword=function(v){
    var L=linkState();L.password=v;
    if(!L.guideMent){var el=document.getElementById('rptex-link-guide');if(el)el.value=linkGuideDefault(L);}
  };
  window.rptExLinkGuideCopy=async function(){
    var L=linkState();if(!L.created){showToast('링크를 먼저 만들어 주세요.');return;}
    var t=L.guideMent||linkGuideDefault(L);
    try{await navigator.clipboard.writeText(t);showToast('안내 멘트가 복사됐어요.');}
    catch(e){prompt('안내 멘트를 복사해 주세요.',t);}
  };
  function sentListHtml(){
    var sent=[];try{sent=JSON.parse(localStorage.getItem('gaon-sent-links')||'[]');}catch(e){}
    var rows=sent.length?sent.map(function(x){
      var exp=x.expiresAt&&Date.now()>new Date(x.expiresAt).getTime();
      var badge=exp?'<span style="margin-left:auto;font-size:12px;font-weight:800;border-radius:999px;padding:5px 10px;background:rgba(148,163,184,.2)">기간 끝남</span>'
        :(x.views>0?'<span style="margin-left:auto;font-size:12px;font-weight:800;border-radius:999px;padding:5px 10px;background:rgba(49,130,246,.2);color:#7DD3FC">열람 '+x.views+'회'+(x.lastViewedAt?' · '+new Date(x.lastViewedAt).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'}):'')+'</span>'
        :'<span style="margin-left:auto;font-size:12px;font-weight:800;border-radius:999px;padding:5px 10px;background:rgba(240,68,82,.18);color:#FDA4AF">아직 안 봄</span>');
      var follow=x.done?'<button type="button" onclick="window.rptExSentDone(\''+x.id+'\')" style="margin-left:8px;border:0;border-radius:999px;padding:7px 12px;font-weight:800;cursor:pointer;background:rgba(49,130,246,.25);color:#7DD3FC">상담 예정 ✓</button>'
        :(x.views>0?'<button type="button" onclick="window.rptExSentDone(\''+x.id+'\')" style="margin-left:8px;border:1px solid rgba(125,211,252,.5);border-radius:999px;padding:7px 12px;font-weight:800;cursor:pointer;background:transparent;color:inherit">상담 예정으로 표시</button>'
        :'<button type="button" onclick="window.rptExSentRemind(\''+x.id+'\')" style="margin-left:8px;border:1px solid rgba(125,211,252,.5);border-radius:999px;padding:7px 12px;font-weight:800;cursor:pointer;background:transparent;color:inherit">다시 보낼 문구 복사</button>');
      return '<div style="display:flex;align-items:center;gap:10px;padding:12px 2px;border-top:1px solid rgba(125,211,252,.18)"><div><b>'+esc(x.name)+'님</b><div style="font-size:12.5px;opacity:.65;margin-top:2px">'+new Date(x.sentAt).toLocaleDateString('ko-KR',{month:'long',day:'numeric'})+' 보냄 · '+(x.channel==='sms'?'문자':'카카오톡')+(x.expiresAt?' · 유효기간 '+new Date(x.expiresAt).toLocaleDateString('ko-KR',{month:'long',day:'numeric'})+'까지':'')+'</div></div>'+badge+follow+'</div>';
    }).join(''):'<div class="rptex-link-note" style="margin-top:0">아직 보낸 고객이 없어요. 링크를 만들면 여기에 남아요.</div>';
    return '<div class="rpt-card"><h4 style="margin:0 0 8px">보낸 고객</h4>'+rows
      +'<div class="rptex-link-actions"><button type="button" onclick="window.rptExSentRefresh()">열람 새로고침</button></div></div>';
  }
  window.rptExSentDone=function(id){
    var sent=[];try{sent=JSON.parse(localStorage.getItem('gaon-sent-links')||'[]');}catch(e){}
    sent.forEach(function(x){if(x.id===id)x.done=!x.done;});
    try{localStorage.setItem('gaon-sent-links',JSON.stringify(sent));}catch(e){}
    var sb=document.getElementById('rptex-sent-box');if(sb)sb.innerHTML=sentListHtml();
  };
  window.rptExSentRemind=function(id){
    var sent=[];try{sent=JSON.parse(localStorage.getItem('gaon-sent-links')||'[]');}catch(e){}
    var x=sent.filter(function(v){return v.id===id;})[0];if(!x)return;
    var url=location.origin+'/report.html?id='+encodeURIComponent(id);
    var txt=x.name+'님, 앞서 보내드린 분석 결과 링크 다시 보내드립니다.\n편하실 때 확인해 주시면 감사하겠습니다.\n'+url;
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(function(){showToast('다시 보낼 문구가 복사됐어요.');});
    else prompt('다시 보낼 문구를 복사해 주세요.',txt);
  };
  window.rptExSentRefresh=async function(){
    var sent=[];try{sent=JSON.parse(localStorage.getItem('gaon-sent-links')||'[]');}catch(e){}
    if(!sent.length)return;
    try{
      var token=await linkIdToken();
      for(var i=0;i<sent.length;i++){
        var r=await fetch('/api/report-link',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({action:'status',id:sent[i].id})});
        var j=await r.json().catch(function(){return{};});
        if(r.ok){sent[i].views=j.views||0;sent[i].lastViewedAt=j.lastViewedAt;sent[i].expiresAt=j.expiresAt;}
      }
      localStorage.setItem('gaon-sent-links',JSON.stringify(sent));
      showToast('열람 상태를 새로고쳤어요.');
    }catch(e){showToast('열람 상태를 확인하지 못했어요.');}
    renderReportLink();
  };
  function renderReportLink(){
    var box=document.getElementById('rptex-report-link'); if(!box||!gState)return;
    if(exState.openStep!==3){box.innerHTML='';return;}
    var L=linkState();
    if(['3','7','30'].indexOf(String(L.days))<0)L.days='7';
    var included=gState.premiums.filter(function(p){return !p.excluded;});
    var total=included.reduce(function(s,p){return s+(p.amount||0);},0);
    var srcHtml=L.items.map(function(it,i){
      var seg=[['main','넣기'],['off','빼기']].map(function(o){
        var on=o[0]==='off'?it.place==='off':it.place!=='off';
        return '<button type="button" class="'+(on?'on':'')+'" onclick="window.rptExLinkPlace('+i+',\''+o[0]+'\')">'+o[1]+'</button>';
      }).join('');
      var needChips='';
      if(it.id==='need'){
        var selFiles=linkNeedSel(L).map(function(j){return j.file;});
        var GROUP_OF=function(j){
          if(['peer.png','healthy.png','renewal.png'].indexOf(j.file)>=0)return 0;
          if(['cancer-cost.png','female-cost.png','male-cost.png','cancer-stage.png','brain.png','heart.png'].indexOf(j.file)>=0)return 1;
          if(['medical.png','fire.png','driver.png'].indexOf(j.file)>=0)return 2;
          return /^(미분류|기타)/.test(j.title)?4:3;
        };
        var GNAMES=['추천 · 또래/갱신','질병 · 치료','실손 · 화재 · 운전자','카테고리별 점검','기타'];
        var jobsAll=linkNeedJobs().map(function(j,ji){return {j:j,ji:ji,g:GROUP_OF(j)};});
        if(L.needOnly)jobsAll=jobsAll.filter(function(x){return selFiles.indexOf(x.j.file)>=0;});
        needChips='<div class="rptex-need-tools"><input type="search" class="rptex-need-search" placeholder="카드 이름으로 찾기" value="'+esc(L.needQ||'')+'" oninput="window.rptExLinkNeedSearch(this.value)">'
          +'<button type="button" class="rptex-need-only'+(L.needOnly?' on':'')+'" onclick="window.rptExLinkNeedOnly()">고른 것만</button></div>'
          +'<div class="rptex-need-count">'+(selFiles.length?'고른 카드 '+selFiles.length+'장만 링크에 들어가요.':'고른 카드가 없어요. 보낼 카드를 눌러 골라주세요.')+'</div>'
          +GNAMES.map(function(gn,g){
            var items=jobsAll.filter(function(x){return x.g===g;});
            if(!items.length)return '';
            var foldable=g>=3,open=!foldable||(L.needOpen&&L.needOpen[g])||L.needOnly||(L.needQ||'').trim();
            var head='<div class="rptex-need-gtitle">'+gn+' · '+items.length+'장</div>';
            if(!open)return '<div class="rptex-need-group">'+head+'<button type="button" class="rptex-need-fold" onclick="window.rptExLinkNeedFold('+g+')">펼쳐서 보기 ⌄</button></div>';
            return '<div class="rptex-need-group">'+head+'<div class="rptex-need-grid">'+items.map(function(x){
              var on=selFiles.indexOf(x.j.file)>=0;
              return '<div class="rptex-need-row'+(on?' on':'')+'" data-title="'+esc(x.j.title)+'" role="button" tabindex="0" aria-pressed="'+on+'" onclick="window.rptExLinkNeedToggle('+x.ji+')">'
                +'<span class="rptex-need-chk">'+(on?'✓':'')+'</span>'
                +'<span class="rptex-need-tt"><b>'+(x.j.recommended?'⭐ ':'')+esc(x.j.title)+'</b><small>'+esc(x.j.desc||'')+'</small></span>'
                +'<button type="button" class="rptex-need-eye" onclick="event.stopPropagation();window.rptExLinkNeedPreview('+x.ji+')">미리보기</button></div>';
            }).join('')+'</div>'+(foldable?'<button type="button" class="rptex-need-fold" onclick="window.rptExLinkNeedFold('+g+')">접기 ⌃</button>':'')+'</div>';
          }).join('');
      }
      return '<div class="rptex-link-src"><div><b>'+esc(it.name)+'</b><span class="rptex-link-tag">'+esc(it.tag)+'</span></div>'
        +'<small>'+esc(it.desc)+'</small>'+needChips+'<div class="rptex-link-ctl"><div class="rptex-link-seg">'+seg+'</div>'
        +'</div></div>';
    }).join('');
    var colors=['#3182f6','#12b76a','#7c5cff','#f79009','#f04452','#191f28'];
    if(!L.menus)L.menus=[{id:'home',label:'메인',on:true},{id:'guide',label:'보장 가이드',on:true},{id:'pension',label:'연금·저축 가이드',on:true},{id:'claim',label:'보험금 청구 서류 안내',on:true},{id:'faq',label:'FAQ',on:true},{id:'insight',label:'담당자 소개',on:false}];
    L.menus=L.menus.filter(function(m){return m&&m.id!=='thanks';});
    if(L.firstPage==='thanks')L.firstPage='home';
    delete L.thanksMode; delete L.previewThanksSeen;
    var pageChk=L.menus.map(function(m,mi){
      return '<div draggable="true" ondragstart="window.rptExLinkMenuDragStart(event,'+mi+')" ondragover="event.preventDefault()" ondrop="window.rptExLinkMenuDrop(event,'+mi+')" '
        +'style="display:flex;gap:7px;align-items:center;padding:8px 9px;border:1px solid rgba(125,211,252,.35);border-radius:11px;margin:7px 0;opacity:'+(m.on?'1':'.45')+'">'
        +'<span title="끌어서 순서 변경" style="cursor:grab;opacity:.6;font-weight:900">⠿</span>'
        +'<input type="checkbox" '+(m.on?'checked':'')+' onchange="window.rptExLinkMenuToggle('+mi+',this.checked)" aria-label="메뉴 넣기" style="width:20px;height:20px;accent-color:#0EA5E9">'
        +'<input type="text" value="'+esc(m.label)+'" maxlength="20" oninput="window.rptExLinkMenuLabel('+mi+',this.value)" aria-label="메뉴 이름" style="flex:1;min-width:0">'
        +'<button type="button" class="rptex-link-menubtn" onclick="window.rptExLinkMenuMove('+mi+',-1)" aria-label="위로">↑</button>'
        +'<button type="button" class="rptex-link-menubtn" onclick="window.rptExLinkMenuMove('+mi+',1)" aria-label="아래로">↓</button>'
        +'<button type="button" class="rptex-link-menubtn'+(L.firstPage===m.id?' rptex-link-primary':'')+'" onclick="window.rptExLinkFirstPage('+mi+')">'+(L.firstPage===m.id?'첫 화면':'첫 화면으로')+'</button></div>';
    }).join('')
      +'<label class="rptex-link-chk"><input type="checkbox" '+(L.scenarioInsurerDetail!==false?'checked':'')
      +' onchange="window.rptExLinkScenarioDetail(this.checked)">보장 시나리오 펼친 목록에 보험사별 금액 표시</label>'
      +'<div class="rptex-link-note">순서·이름·첫 화면을 바꾸면 오른쪽 고객 미리보기 메뉴에 바로 반영돼요. 이미 만든 링크는 ‘같은 링크에 반영’을 눌러야 새 메뉴와 시나리오 규칙이 들어가요.</div>';
    var created=L.created;
    var phoneCollapsed=(L.previewCollapsed===true)||(L.previewCollapsed===undefined&&window.innerWidth<=980);
    var greetEl=document.getElementById('rptex-flow-greet');
    var directGreet=L.channel==='sms'?buildSmsGreetMsg():((greetEl&&greetEl.value)||L.greetMent||buildGreetingMsg(gState));
    var biz=loadBizCard();
    box.innerHTML='<div class="rptex-link-wrap"><div class="rptex-link-main">'
      +'<div style="display:flex;align-items:center;gap:12px;padding:8px 0"><b style="font-size:16px">고객 안내 페이지 만들기</b>'
      +'</div>'
      +'<div class="rptex-link-head"><div style="flex:1"><div>명함·첫 인삿말은 직접 보내고, 분석 자료만 링크 카드로 보내요.</div>'
      +'<div class="rptex-link-note" style="margin-top:6px">디자인·메뉴·자료 선택 같은 제작 설정은 이 기기에 자동 저장돼 다음 고객부터 그대로 불러와요. 고객 정보와 비밀번호 값은 저장하지 않아요.</div>'
      +'<label>보낼 방법</label><div class="rptex-link-seg">'
      +[['kakao','카카오톡으로 보내기'],['sms','문자로 보내기']].map(function(o){
        return '<button type="button" class="'+((L.channel||'kakao')===o[0]?'on':'')+'" onclick="window.rptExLinkField(\'channel\',\''+o[0]+'\',true)">'+o[1]+'</button>';
      }).join('')+'</div></div></div>'
      +'<div class="rptex-link-card"><h4><span>먼저</span>명함·첫 인삿말 직접 보내기</h4>'
      +'<div class="rptex-link-note" style="margin-top:0">① 명함 복사 → 붙여넣기, ② 첫 인삿말 복사 → 붙여넣기 순서로 보내세요. 이 둘은 고객 링크 안에 들어가지 않아요.</div>'
      +'<div style="display:flex;gap:14px;flex-wrap:wrap;margin:10px 0;font-size:13px;font-weight:700">'+['명함','첫 인삿말','링크','상담 질문'].map(function(t){return '<label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox"> '+t+' 보냄</label>';}).join('')+'</div>'
      +'<label>내 명함</label>'
      +(biz?'<img src="'+biz+'" alt="내 명함" style="max-width:260px;width:100%;border:1px solid rgba(125,211,252,.4);border-radius:10px;display:block">'
        +'<div class="rptex-link-actions"><button type="button" class="rptex-link-primary" onclick="window.rptExCopyBizCard()">명함 이미지 복사</button>'
        +'<button type="button" onclick="window.rptExPickBizCard()">명함 변경</button>'
        +'<button type="button" onclick="window.rptExDeleteBizCard()">삭제</button></div>'
        :'<div class="rptex-link-note" style="margin-top:0">등록된 명함이 없어요. 한 번만 등록해 두면 계속 쓸 수 있어요.</div>'
        +'<div class="rptex-link-actions"><button type="button" class="rptex-link-primary" onclick="window.rptExPickBizCard()">내 명함 등록</button></div>')
      +'<label>첫 인삿말</label><textarea id="rptex-link-greet-direct" rows="4" oninput="window.rptExLinkDirectGreet(this.value)">'+esc(directGreet)+'</textarea>'
      +'<div class="rptex-link-actions"><button type="button" class="rptex-link-primary" onclick="window.rptExCopyFlow(\'rptex-link-greet-direct\')">첫 인삿말 복사</button></div>'
      +'</div>'
      +'<div class="rptex-link-card"><h4><span>1</span>이 고객에게 보낼 자료</h4>'
      +'<div class="rptex-link-note" style="margin-top:2px"><b>'+esc(gState.customerName)+'님</b> · 보험 '+included.length+'개 · 매달 '+total.toLocaleString()+'원 (포함한 계약만 들어가요)</div>'
      +srcHtml
      +'</div>'
      +'<div class="rptex-link-card"><h4 style="cursor:pointer" onclick="window.rptExLinkFoldCard(2)"><span>2</span>내 정보<span class="rptex-fold-sum">'+esc([L.phone,linkAffilShort(L.affiliation),L.logo?'로고 등록됨':''].filter(Boolean).join(' · '))+'</span><span style="margin-left:auto;font-size:12px;opacity:.65">'+((L.foldCards&&L.foldCards[2])?'접기 ⌃':'펼치기 ⌄')+'</span></h4><div style="display:'+((L.foldCards&&L.foldCards[2])?'block':'none')+'">'
      +'<label>전화번호</label><input type="text" value="'+esc(L.phone)+'" oninput="window.rptExLinkField(\'phone\',this.value)">'
      +'<label>소속</label><input type="text" value="'+esc(L.affiliation)+'" oninput="window.rptExLinkField(\'affiliation\',this.value)">'
      +'<div class="rptex-link-note">고객 화면에는 슬래시 앞 소속만 보여요. 예) 토스인슈어런스/가온사업단 → 토스인슈어런스</div>'
      +'<label>로고</label><div class="rptex-link-logo"><div id="rptex-link-logo-prev">'+linkLogoHtml(L)+'</div>'
      +'<button type="button" onclick="document.getElementById(\'rptex-link-logo-file\').click()">바꾸기</button>'
      +(L.logo?'<button type="button" onclick="window.rptExLinkClearImg(\'logo\')">지우기</button>':'')
      +'<input type="file" id="rptex-link-logo-file" accept="image/*" hidden onchange="window.rptExLinkImg(this,\'logo\')"></div>'
      +'<label>담당자 사진</label><div class="rptex-link-logo"><div class="rptex-link-avatar" id="rptex-link-photo-prev">'
      +(L.photo?'<img src="'+L.photo+'" alt="담당자 사진">':esc((linkAffilShort(L.affiliation)||'담').charAt(0)))+'</div>'
      +'<div style="flex:1;font-size:12.5px;opacity:.75">고객 화면 담당자 카드에 동그랗게 보여요.</div>'
      +'<button type="button" onclick="document.getElementById(\'rptex-link-photo-file\').click()">올리기</button>'
      +(L.photo?'<button type="button" onclick="window.rptExLinkClearImg(\'photo\')">지우기</button>':'')
      +'<input type="file" id="rptex-link-photo-file" accept="image/*" hidden onchange="window.rptExLinkImg(this,\'photo\')"></div></div></div>'
      +'<div class="rptex-link-card"><h4 style="cursor:pointer" onclick="window.rptExLinkFoldCard(3)"><span>3</span>디자인<span class="rptex-fold-sum">'+esc(({ '6px':'각지게','18px':'기본 모서리','28px':'둥글게'}[L.design.radius]||'')+' · '+(L.design.font==='1.12'?'큰 글자':'보통 글자'))+'</span><span style="margin-left:auto;font-size:12px;opacity:.65">'+((L.foldCards&&L.foldCards[3])?'접기 ⌃':'펼치기 ⌄')+'</span></h4><div style="display:'+((L.foldCards&&L.foldCards[3])?'block':'none')+'">'
      +'<label>대표 색</label><div class="rptex-link-dots">'+colors.map(function(c){
        return '<button type="button" aria-label="대표 색" class="'+(L.design.color===c?'on':'')+'" style="background:'+c+'" onclick="window.rptExLinkDesign(\'color\',\''+c+'\')"></button>';
      }).join('')+'</div>'
      +'<label>모서리</label><div class="rptex-link-seg">'+[['6px','각지게'],['18px','기본'],['28px','둥글게']].map(function(o){
        return '<button type="button" class="'+(L.design.radius===o[0]?'on':'')+'" onclick="window.rptExLinkDesign(\'radius\',\''+o[0]+'\')">'+o[1]+'</button>';
      }).join('')+'</div>'
      +'<label>글자 크기</label><div class="rptex-link-seg">'+[['1','보통'],['1.12','크게']].map(function(o){
        return '<button type="button" class="'+(L.design.font===o[0]?'on':'')+'" onclick="window.rptExLinkDesign(\'font\',\''+o[0]+'\')">'+o[1]+'</button>';
      }).join('')+'</div>'
      +'<label>바탕</label><div class="rptex-link-seg">'+[['#ffffff','흰색'],['#f2f4f6','밝은 회색']].map(function(o){
        return '<button type="button" class="'+(L.design.bg===o[0]?'on':'')+'" onclick="window.rptExLinkDesign(\'bg\',\''+o[0]+'\')">'+o[1]+'</button>';
      }).join('')+'</div></div></div>'
      +'<div class="rptex-link-card"><h4 style="cursor:pointer" onclick="window.rptExLinkFoldCard(4)"><span>4</span>더보기 메뉴 편집<span class="rptex-fold-sum">'+esc((L.menus||[]).filter(function(m){return m.on;}).map(function(m){return m.label;}).join(' · '))+'</span><span style="margin-left:auto;font-size:12px;opacity:.65">'+((L.foldCards&&L.foldCards[4])?'접기 ⌃':'펼치기 ⌄')+'</span></h4><div style="display:'+((L.foldCards&&L.foldCards[4])?'block':'none')+'">'+pageChk+'</div></div>'
      +'<div class="rptex-link-card"><h4><span>5</span>링크 보내기</h4>'
      +(L.channel==='sms'?'<label>문자 링크 문구</label><textarea id="rptex-sms-2" readonly rows="8" style="width:100%;box-sizing:border-box">'+esc(buildSmsMsg(created?created.url:''))+'</textarea><div class="rptex-link-actions"><button type="button" onclick="window.rptExCopyFlow(\'rptex-sms-2\')">문자 링크 문구 복사</button></div>':'')
      +'<div class="rptex-link-row"><div><label>유효기간</label><select onchange="window.rptExLinkField(\'days\',this.value)">'
      +[['7','7일'],['3','3일'],['30','30일']].map(function(o){
        return '<option value="'+o[0]+'"'+(L.days===o[0]?' selected':'')+'>'+o[1]+'</option>';
      }).join('')+'</select></div>'
      +'<div><label>열람 비밀번호</label><select onchange="window.rptExLinkField(\'passMode\',this.value,true)">'
      +[['none','없음'],['birth','생년월일 6자리'],['custom','직접 정하기']].map(function(o){
        return '<option value="'+o[0]+'"'+(L.passMode===o[0]?' selected':'')+'>'+o[1]+'</option>';
      }).join('')+'</select></div></div>'
      +(L.passMode!=='none'?'<label>'+(L.passMode==='birth'?'고객 생년월일 6자리':'비밀번호')+'</label>'
        +'<input type="text" inputmode="numeric" autocomplete="off" value="'+esc(L.password)+'" placeholder="'+(L.passMode==='birth'?'예) 900101':'비밀번호 입력')+'" oninput="window.rptExLinkField(\'password\',this.value)">':'')
      +'<label>카드 설명</label><input type="text" maxlength="80" value="'+esc(L.greeting)+'" oninput="window.rptExLinkField(\'greeting\',this.value)">'
      +'<div class="rptex-link-actions"><button type="button" class="rptex-link-primary" '+(L.busy?'disabled':'')+' onclick="window.rptExLinkCreateAndSend()">'
      +(L.busy&&L.busyMode==='send'?'만들고 보내는 중…':created?(L.channel==='sms'?'같은 링크에 반영하고 문자 문구 복사하기':'같은 링크에 반영하고 카카오로 보내기'):(L.channel==='sms'?'링크 만들고 문자 문구 복사하기':'링크 만들고 카카오로 보내기'))+'</button>'
      +'<button type="button" '+(L.busy?'disabled':'')+' onclick="window.rptExLinkCreate()">'
      +(L.busy&&L.busyMode!=='send'?'만드는 중…':created?'같은 링크에 반영':'링크 만들기')+'</button>'
      +(created?'<button type="button" onclick="window.rptExLinkStatus()">열람 확인</button><button type="button" onclick="window.rptExLinkDelete()">링크 끄기</button>':'')
      +'</div>'
      +(L.msg?'<div class="rptex-link-msg">'+esc(L.msg)+'</div>':'')
      +(created?'<div class="rptex-link-share"><div class="rptex-link-share-top" id="rptex-link-msg-logo">'+(L.logo?'<img src="'+L.logo+'" alt="첨부 이미지">':esc(linkAffilShort(L.affiliation)||'소속'))+'</div>'
        +'<div class="rptex-link-share-body"><b>'+esc(gState.customerName)+'님, 분석 결과가 준비됐어요</b><p>'+esc(L.greeting)+'</p>'
        +'<a href="'+esc(created.url)+'" target="_blank" rel="noopener">자세히 보기</a>'
        +'<div class="rptex-link-meta">'+(created.expiresAt?'유효기간 '+new Date(created.expiresAt).toLocaleDateString('ko-KR')+'까지':'유효기간 확인 필요')
        +' · 열람 '+(created.views||0)+'회</div>'
        +'<div class="rptex-link-actions"><button type="button" id="rptex-kakao-btn" class="rptex-link-primary" onclick="window.rptExLinkKakao()">카카오톡 카드로 보내기</button>'
        +'<button type="button" onclick="window.rptExLinkCopy()">링크 복사</button></div>'
        +'<div class="rptex-link-note">카카오톡 카드로 보내면 위에 첨부한 이미지가 박히고 아래에 자세히 보기 버튼이 붙어요. 링크만 복사해 붙여넣으면 카카오톡 미리보기 형태로 떠요.</div>'
        +((window.GaonAccess&&window.GaonAccess.isAdmin&&window.GaonAccess.isAdmin())
          ?'<details class="rptex-link-note"><summary style="cursor:pointer;font-weight:800">카카오 카드가 안 될 때 (운영자 안내)</summary><div style="margin-top:8px">카카오 카드에서 <b>4019 인증 실패</b>가 뜨거나, <b>자세히 보기를 눌렀는데 고객 리포트가 아닌 다른 사이트로 가면</b> 카카오 개발자 콘솔에서 <b>공유 전용 카카오 앱</b>을 열고 두 곳 모두 확인해 주세요. ① [앱] &gt; [플랫폼 키] &gt; <b>JavaScript 키</b> &gt; <b>JavaScript SDK 도메인</b> ② [앱] &gt; <b>제품 링크 관리</b> 웹 도메인. 두 곳 모두 <b>https://gaoninsu.vercel.app</b>를 뒤에 <b>/ 나 경로 없이</b> 그대로 넣고, 특히 <b>제품 링크 관리 웹 도메인에 이 주소가 없으면</b> 자세히 보기 링크가 기본 도메인으로 등록된 다른 사이트로 바꿔 보내져요. 이 주소를 추가하면 자세히 보기는 고객 리포트로 가고, 카드 하단 출처는 기본 도메인 사이트로 그대로 가요. 지금 접속 주소는 <b>'+esc(window.location.origin)+'</b>이에요. 이 주소가 위와 다르면 그 주소도 등록해야 해요. 등록 전에는 링크 복사로 보내세요.</div></details>'
          +'<div class="rptex-link-actions"><button type="button" onclick="window.rptExLinkCopyDomain()">등록할 도메인 복사</button></div>'
          :'<div class="rptex-link-note">카카오 카드 전송이 안 되면 링크 복사로 보내세요.</div>')
        +'</div></div>':'')
      +'<div class="rptex-link-note">선택한 내용만 잠시 보관되고 기간이 끝나면 열 수 없어요. 수정 후에는 ‘같은 링크에 반영’을 눌러야 해요.</div>'
      +'</div>'
      +'<div class="rptex-link-card"><h4><span>6</span>상담 질문</h4>'
      +'<div class="rptex-link-seg">'+[['a','A 격식 있게 (40~60대 추천)'],['b','B 친근하게 (20~30대 추천)'],['custom','+ 나만의 멘트']].map(function(o){return '<button type="button" class="'+(questionStyle()===o[0]?'on':'')+'" onclick="window.rptExQuestionStyle(\''+o[0]+'\')">'+o[1]+'</button>';}).join('')+'</div>'
      +'<label>상담 질문 멘트</label><textarea id="rptex-flow-q" rows="12" '+(questionStyle()==='custom'?'placeholder="나만의 멘트를 적어두면 이 기기에 저장돼요. {고객명}이라고 적으면 이름이 자동으로 들어가요." oninput="window.rptExQuestionCustom(this.value)"':'readonly')+'>'+esc(buildQuestionMsg(gState.category, gState.customerName, L.channel))+'</textarea>'
      +'<div class="rptex-link-actions"><button type="button" class="rptex-link-primary" onclick="window.rptExCopyFlow(\'rptex-flow-q\')">상담 질문 복사</button>'
      +'<button type="button" onclick="window.rptExCopyAgeGuideImage()">연령대별 가이드 이미지 복사</button></div>'
      +'<div class="rptex-link-note">상담 질문은 링크에 넣지 않고 필요할 때만 복사해 보내요.</div></div>'
      +'</div>'
      +'<div class="rptex-link-phone'+(phoneCollapsed?' is-collapsed':'')+'"><div class="rptex-link-phone-head"><div class="rptex-link-phone-label">고객이 보는 화면 <span class="rptex-link-phone-hint">폰 안에서 스크롤</span></div>'
      +'<button type="button" class="rptex-link-phone-toggle" aria-expanded="'+(!phoneCollapsed)+'" onclick="window.rptExLinkPreviewToggle(this)">'+(phoneCollapsed?'펼치기':'접기')+'</button></div>'
      +'<div class="rptex-link-screen" id="rptex-link-preview" tabindex="0" aria-label="고객 화면 미리보기, 안에서 스크롤할 수 있어요"></div>'
      +'<div style="display:flex;gap:8px;margin-top:12px"><button type="button" id="rptex-call-float" style="flex:1.4" title="이 결과로 콜 시작" onclick="window.rptExStartCallFromDb()">☎ 이 결과로 콜 시작</button>'
      +'<button type="button" style="flex:1;border:1px solid rgba(125,211,252,.6);border-radius:999px;padding:12px 6px;font:inherit;font-size:14px;font-weight:900;cursor:pointer;color:#fff;background:rgba(0,30,66,.92)" onclick="window.rptExReset()">↺ 초기화</button></div></div>'
      +'</div>';
    paintLinkPreview();
    bindLinkKakaoButton();
  }
  function linkFeedOf(L){
    var title=(linkAffilShort(L.affiliation)||'')+' · 분석 결과';
    var img='https://gaoninsu.vercel.app/api/report-link?og='+encodeURIComponent(L.created.id)+'&v='+Date.now();
    var url='https://gaoninsu.vercel.app/report.html?id='+encodeURIComponent(L.created.id);
    return {objectType:'feed',
      content:{title:title,description:L.greeting,imageUrl:img,imageWidth:800,imageHeight:800,
        link:{mobileWebUrl:url,webUrl:url}},
      buttons:[{title:'자세히 보기',link:{mobileWebUrl:url,webUrl:url}}]};
  }
  function bindLinkKakaoButton(){
    var btn=document.getElementById('rptex-kakao-btn'); if(!btn)return;
    var L=linkState(); if(!L.created)return;
    if(window.gaonKakaoBindDefaultButton&&window.gaonKakaoBindDefaultButton('#rptex-kakao-btn',linkFeedOf(L))){
      btn.removeAttribute('onclick');
    }
  }
  function paintLinkPreview(){
    var el=document.getElementById('rptex-link-preview'); if(!el||!gState)return;
    var keepScroll=el.scrollTop||0;
    var L=linkState();
    var included=gState.premiums.filter(function(p){return !p.excluded;});
    var total=included.reduce(function(s,p){return s+(p.amount||0);},0);
    var ord={overview:0,need:1,must:2};
    var sorted=L.items.filter(function(x){return x.place!=='off';}).slice()
      .sort(function(a,b){return (ord[a.id]==null?9:ord[a.id])-(ord[b.id]==null?9:ord[b.id]);});
    var main=sorted.filter(function(x){return x.id==='overview'||x.place==='main';});
    var more=sorted.filter(function(x){return x.id!=='overview'&&x.place==='more';});
    var today=new Date();var basis=today.getFullYear()+'년 '+(today.getMonth()+1)+'월 '+today.getDate()+'일';
    el.style.background=L.design.bg;
    el.style.fontSize=(15*Number(L.design.font||1))+'px';
    var acc=function(t,d){return '<div style="border-top:1px solid #F2F4F6;padding:13px 2px"><b style="font-size:.98em">'+t+'</b><small style="display:block;color:#8B95A1;margin-top:3px">'+d+'</small></div>';};
    var needHtml=function(html){
      return String(html||'')
        .replace(/(font-size:15\.5px;font-weight:800;color:#191F28;line-height:1\.4;[^" ]*">)(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u200D]\uFE0F?\s*)+([^<]{0,40})/gu,function(m0,p1,rest){var ic={'환자 수':'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>','뇌혈관':'<path d="M9 4a3 3 0 0 0-3 3 3.5 3.5 0 0 0-1 6.8V17a3 3 0 0 0 3 3h1V4zM15 4a3 3 0 0 1 3 3 3.5 3.5 0 0 1 1 6.8V17a3 3 0 0 1-3 3h-1V4z"/>','심장':'<path d="M3 12h4l2.5-6 4 12L16 12h5"/>','환자 비중':'<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 2a9 9 0 0 1 7 7h-7z"/>','준비':'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>','법':'<path d="M5 16 6.5 9h11L19 16M5 16h14M5 16v3M19 16v3"/>','실손':'<path d="M12 4v16M4 12h16"/>','불':'<path d="M12 3c1 4-4 5-4 9a4 4 0 0 0 8 0c0-2-1-3-2-4 3 1 5 4 5 7a7 7 0 0 1-14 0c0-5 5-7 7-12z"/>','또래':'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5"/>','건강':'<path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/>','갱신':'<path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v5h-5"/>'};var path='<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>';for(var k in ic){if(rest.indexOf(k)>=0){path=ic[k];break;}}return p1+'<span class="need-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg></span>'+rest;})
        .replace(/width:(640|660)px/g,'width:100%')
        .replace(/min-height:860px;?/g,'')
/* v527 고객 링크만 플랫: 박스 배경·테두리 제거, 구분선만. 열 배치는 유지 */
        .replace(/background:#F2F4F6;border-radius:24px;padding:24px/g,'background:transparent;border-radius:0;padding:0')
        .replace(/margin-top:14px;background:#fff;border-radius:16px;padding:18px 18px 16px;(background:#[0-9A-Fa-f]{6};)?/g,'margin-top:0;background:transparent;border-radius:0;padding:14px 0;border-bottom:1px solid #EEF0F3;')
        .replace(/border-radius:18px;padding:22px 24px/g,'border-radius:14px;padding:16px')
        .replace(/font-size:17px;font-weight:800;color:#191F28;margin:5px 0 8px/g,'font-size:16px;font-weight:800;color:#191F28;margin:5px 0 8px;white-space:nowrap')
        .replace(/font-size:13px;font-weight:700;color:#4E5968;/g,'font-size:13px;font-weight:700;color:#4E5968;min-height:2.7em;display:flex;align-items:center;justify-content:center;')
        .replace(/width:(\d+\.\d\d)%;box-sizing:border-box;padding:6px 6px;text-align:center/g,'width:calc($1% - 6px);box-sizing:border-box;padding:10px 4px;text-align:center;border:1px solid #D1D6DB;border-radius:12px;margin:3px')
        .replace(/(width:(?:32|24)%;box-sizing:border-box;)background:#[0-9A-Fa-f]{6};border:[^;]+;border-radius:14px;padding:\d+px \d+px;text-align:center/g,'$1background:transparent;border:1px solid #D1D6DB;border-radius:12px;padding:10px 4px;text-align:center')
        .replace(/(width:(?:48\.5|31\.5)%;box-sizing:border-box;)background:#F8FAFC;border-radius:14px;padding:14px 10px 11px;text-align:center/g,'$1background:transparent;border:1px solid #D1D6DB;border-radius:12px;padding:10px 6px;text-align:center')
        .replace(/(width:49%;box-sizing:border-box;)background:#[0-9A-Fa-f]{6};/g,'$1background:transparent;border:1px solid #D1D6DB;')
        .replace(/margin-top:9px;background:#F8FAFC;border-radius:12px;padding:10px 12px/g,'margin-top:0;background:transparent;border-radius:0;padding:9px 2px;border-top:1px solid #F2F4F6');
    };
    var itemCard=function(x){
      if(x.id==='need'){var sel=linkNeedSel(L);
        return '<div style="background:transparent;padding:2px 0 12px;margin-bottom:24px">'
          +(sel.length?sel.map(function(j,i){return '<div class="rptex-link-needwrap" style="overflow:hidden;background:transparent;margin:'+(i?'10px':'0')+' 0 0;'+(i?'border-top:1px solid #E5E8EB;padding-top:10px;':'')+'line-height:1.5;word-break:keep-all;overflow-wrap:break-word"><div class="rptex-link-needscale">'+needHtml(j.build())+'</div></div>';}).join('')
            :'<div style="color:#8B95A1;font-size:.9em">고른 카드가 없어요.</div>')
          +'<div style="text-align:center;color:#1B64DA;font-weight:800;font-size:13px;padding:12px 4px 2px">내 보장 기준 맞는지 물어보기 ›</div></div>';}
      if(x.id==='must'){
        return '<div style="background:#F7F8FA;border-radius:'+L.design.radius+';padding:17px;margin-bottom:24px"><b style="font-size:1.1em">항목별 보장 현황</b>'+linkMustGroupsHtml()+'</div>';}
      if(x.id==='overview'){
        var ovBtns=[['cover','보장 한눈에','항목마다 받을 수 있는 금액을 모두 더했어요. 누르면 어느 보험에서 얼마인지 보여요.','요약 보기'],
          ['list','가입 내역','보험을 누르면 그 보험에 든 보장이 모두 보여요.',included.length+'건 확인'],
          ['cal','내 보험 달력','앞으로 챙길 일을 종류별로 모았어요. 누르면 날짜 차례로 보여요.','챙길 일정'],
          ['scen','보장 시나리오','일이 생겼을 때 받을 수 있는 보장이에요. 실제 지급은 보험마다 약관에 적힌 조건을 따라요.','상황별 금액']];
        var openOv=L.previewOv||'';
        return '<div style="background:#F7F8FA;border-radius:'+L.design.radius+';padding:17px;margin-bottom:24px"><b style="font-size:1.1em">내 보험 한눈에</b>'
          +'<div style="background:#fff;border-radius:12px;padding:12px 14px;font-size:.87em;line-height:1.65;color:#4E5968;margin:12px 0"><b>조회 기준</b>&nbsp; '+basis+'<br>업데이트가 필요하시면 요청 주세요.</div>'
          +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:9px">'
          +'<div style="background:#fff;border-radius:13px;padding:13px"><small style="color:#8B95A1;font-weight:700">가입한 보험</small><b style="display:block;font-size:1.3em;margin-top:4px">'+included.length+'<span style="font-size:.6em;color:#6B7684">개</span></b></div>'
          +'<div style="background:#fff;border-radius:13px;padding:13px"><small style="color:#8B95A1;font-weight:700">매달 보험료</small><b style="display:block;font-size:1.3em;margin-top:4px">'+(total>0?total.toLocaleString()+'<span style="font-size:.6em;color:#6B7684">원</span>':'미확인')+'</b></div></div>'
          +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:11px">'
          +ovBtns.map(function(b){var on=openOv===b[0];
            return '<button type="button" aria-expanded="'+on+'" onclick="window.rptExLinkPreviewOv(\''+b[0]+'\')" style="border:0;background:'+(on?L.design.color:'#EEF4FF')+';color:'+(on?'#fff':'#1B64DA')+';font:inherit;font-size:.92em;font-weight:800;padding:13px;border-radius:12px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;text-align:left"><span>'+b[1]+'<small style="display:block;font-size:11px;font-weight:700;opacity:.75;margin-top:2px">'+b[3]+'</small></span><span>'+(on?'⌃':'⌄')+'</span></button>';}).join('')
          +'</div></div>'
          +ovBtns.filter(function(b){return openOv===b[0];}).map(function(b){
            return '<div style="margin:-8px 0 24px"><b style="font-size:1.12em">'+b[1]+'</b><div style="color:#6B7684;font-size:.88em;line-height:1.65;margin-top:5px">'+b[2]+'</div></div>';}).join('');
      }
      return '<div style="margin-bottom:22px"><b>'+esc(x.name)+'</b><div style="border:1px solid #EEF0F3;border-radius:12px;padding:14px;margin-top:9px;color:#6B7684;font-size:.9em">눌러서 한 화면에 크게 봐요.</div></div>';
    };
    var menuPages=(L.menus||[]).filter(function(m){return m.id!=='thanks'&&m.on;}).map(function(m){return [m.id,m.label];});
    el.innerHTML='<div class="rptex-link-phead" style="position:relative"><div>'+linkLogoHtml(L)+'</div>'
      +'<button type="button" aria-label="더보기 메뉴" aria-expanded="'+(!!L.previewMenu)+'" onclick="window.rptExLinkPreviewMenu()" style="border:0;background:transparent;font:inherit;font-size:20px;cursor:pointer;color:#191F28;padding:2px 4px">☰</button>'
      +(L.previewMenu?'<div style="position:absolute;top:calc(100% + 2px);right:14px;z-index:6;background:#fff;border:1px solid #EEF0F3;border-radius:16px;box-shadow:0 16px 40px rgba(25,31,40,.16);padding:8px;min-width:210px">'
        +menuPages.map(function(pg){return '<div style="padding:11px 12px;border-radius:10px;font-size:14px;font-weight:'+(L.firstPage===pg[0]?'700':'600')+';color:'+(L.firstPage===pg[0]?L.design.color:'#191F28')+'">'+esc(pg[1])+(L.firstPage===pg[0]?' <small>첫 화면</small>':'')+'</div>';}).join('')
        +'</div>':'')
      +'</div>'
      +'<div class="rptex-link-pbody"><div class="rptex-link-who" style="color:'+L.design.color+'">'+esc(gState.customerName)+'님, 분석 결과예요</div>'
      +'<div class="rptex-link-hero">'+((linkSummaryOf(linkMustRows(),included.length)||{}).hero||'매달 내는 보험료,<br>제대로 쓰이고 있을까요?')+'</div>'
      +'<div style="color:#6B7684;line-height:1.65;margin-bottom:16px;font-size:.93em">'+included.length+'개 보험'+(total>0?', 매달 '+total.toLocaleString()+'원':'')+'. 어디가 비고 어디가 겹치는지 정리했어요.</div>'
      +linkSummaryHtml(L)
      +main.map(itemCard).join('')
      +(more.length?'<div style="margin-bottom:24px"><b style="font-size:1.1em">더보기 자료</b><div style="color:#8B95A1;font-size:.87em;margin:7px 0 12px">아래에서 바로 확인해 보세요.</div>'+more.map(itemCard).join('')+'</div>':'')
      +'<div><div class="rptex-link-agent"><span class="rptex-link-avatar">'
      +(L.photo?'<img src="'+L.photo+'" alt="">':esc((linkAffilShort(L.affiliation)||'담').charAt(0)))+'</span>'
      +'<span><b>'+esc(getCurrentAdvisorName())+'</b><small style="display:block;color:#8B95A1">'+esc(linkAffilShort(L.affiliation))+(L.phone?' · '+esc(L.phone):'')+'</small></span></div>'
      +'</div></div>'
      +'<div style="position:sticky;bottom:0;z-index:5;background:rgba(255,255,255,.94);border-top:1px solid #EEF0F3;padding:10px 14px 14px"><div style="display:flex;gap:9px">'
      +'<span style="flex:1;display:block;text-align:center;background:'+L.design.color+';color:#fff;font-weight:900;font-size:15px;padding:15px;border-radius:14px;box-shadow:0 10px 24px rgba(49,130,246,.35)">1분 핵심 요약 받기</span>'
      +'<span style="flex:none;width:54px;border:1px solid #E5E8EB;background:#fff;border-radius:14px;display:flex;align-items:center;justify-content:center;color:'+L.design.color+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="width:21px;height:21px"><path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg></span></div></div>';
    el.querySelectorAll('.rptex-link-needwrap').forEach(function(w){
      var inner=w.querySelector('.rptex-link-needscale');if(!inner)return;
      inner.style.transform='none';inner.style.width='100%';w.style.height='auto';
    });
    el.scrollTop=keepScroll;
    var lp=document.getElementById('rptex-link-logo-prev'); if(lp)lp.innerHTML=linkLogoHtml(L);
    var ml=document.getElementById('rptex-link-msg-logo'); if(ml)ml.innerHTML=L.logo?'<img src="'+L.logo+'" alt="첨부 이미지">':esc(linkAffilShort(L.affiliation)||'소속');
  }
  window.rptExLinkDirectGreet=function(v){var L=linkState();L.greetMent=v;var el=document.getElementById('rptex-flow-greet');if(el)el.value=v;};
  window.rptExLinkField=function(k,v,rerender){var L=linkState();L[k]=v;if(['days','passMode','greeting'].indexOf(k)>=0)linkSaveSettings(L);if(rerender)renderReportLink();else paintLinkPreview();};
  window.rptExLinkPlace=function(i,v){var L=linkState();L.items[i].place=v;linkSaveSettings(L);renderReportLink();};
  window.rptExLinkPreviewOv=function(k){var L=linkState();L.previewOv=(L.previewOv===k?'':k);paintLinkPreview();};
  window.rptExLinkPreviewMenu=function(){var L=linkState();L.previewMenu=!L.previewMenu;paintLinkPreview();};
  window.rptExLinkPreviewToggle=function(btn){
    var phone=btn&&btn.closest?btn.closest('.rptex-link-phone'):null;if(!phone)return;
    var collapsed=phone.classList.toggle('is-collapsed');
    linkState().previewCollapsed=collapsed;
    btn.textContent=collapsed?'펼치기':'접기';
    btn.setAttribute('aria-expanded',String(!collapsed));
  };
  window.rptExLinkMove=function(i,d){var L=linkState(),j=i+d;if(j<0||j>=L.items.length)return;var t=L.items[i];L.items[i]=L.items[j];L.items[j]=t;linkSaveSettings(L);renderReportLink();};
  window.rptExLinkPage=function(p,on){var L=linkState();var i=L.pages.indexOf(p);if(on&&i<0)L.pages.push(p);if(!on&&i>=0)L.pages.splice(i,1);};
  function linkSyncPages(L){L.pages=(L.menus||[]).filter(function(m){return m.on&&['guide','pension','claim','faq'].indexOf(m.id)>=0;}).map(function(m){return m.id;});}
  window.rptExLinkMenuToggle=function(i,on){var L=linkState();if(!L.menus[i])return;L.menus[i].on=!!on;
    if(!on&&L.firstPage===L.menus[i].id)L.firstPage='home';linkSyncPages(L);linkSaveSettings(L);renderReportLink();};
  window.rptExLinkMenuLabel=function(i,v){var L=linkState();if(!L.menus[i])return;L.menus[i].label=String(v||'').slice(0,20)||'메뉴';linkSaveSettings(L);paintLinkPreview();};
  window.rptExLinkMenuMove=function(i,d){var L=linkState(),j=i+d;if(j<0||j>=L.menus.length)return;var t=L.menus[i];L.menus[i]=L.menus[j];L.menus[j]=t;linkSaveSettings(L);renderReportLink();};
  var linkMenuDragFrom=null;
  window.rptExLinkMenuDragStart=function(e,i){linkMenuDragFrom=i;try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));}catch(x){}};
  window.rptExLinkMenuDrop=function(e,i){e.preventDefault();var L=linkState();var from=linkMenuDragFrom;linkMenuDragFrom=null;
    if(from==null||from===i||!L.menus[from])return;var m=L.menus.splice(from,1)[0];L.menus.splice(i,0,m);linkSaveSettings(L);renderReportLink();};
  window.rptExLinkFirstPage=function(i){var L=linkState();if(!L.menus[i])return;L.menus[i].on=true;L.firstPage=L.menus[i].id;linkSyncPages(L);linkSaveSettings(L);renderReportLink();};
  window.rptExLinkScenarioDetail=function(on){var L=linkState();L.scenarioInsurerDetail=!!on;linkSaveSettings(L);paintLinkPreview();};
  window.rptExLinkDesign=function(k,v){var L=linkState();L.design[k]=v;linkSaveSettings(L);renderReportLink();};
  function linkResizeImg(file,maxPx,kind){
    return new Promise(function(resolve,reject){
      var reader=new FileReader();reader.onerror=reject;
      reader.onload=function(){
        var img=new Image();img.onerror=reject;
        img.onload=function(){
          var s=Math.min(1,maxPx/Math.max(img.width,img.height));
          var c=document.createElement('canvas');
          c.width=Math.max(1,Math.round(img.width*s));c.height=Math.max(1,Math.round(img.height*s));
          var ctx=c.getContext('2d');if(kind!=='logo'){ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);}
          ctx.drawImage(img,0,0,c.width,c.height);
          resolve(kind==='logo'?c.toDataURL('image/png'):c.toDataURL('image/jpeg',0.85));
        };
        img.src=reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  window.rptExLinkImg=async function(input,kind){
    var file=input.files&&input.files[0];input.value='';if(!file)return;
    if(!/^image\//.test(file.type)){showToast('이미지 파일만 올릴 수 있어요.');return;}
    try{
      var url=await linkResizeImg(file,kind==='logo'?700:420,kind);
      var L=linkState();L[kind]=url;
      try{localStorage.setItem('rptex-report-'+kind+':'+getCurrentAdvisorName(),url);}catch(e){}
      renderReportLink();
    }catch(e){showToast('이미지를 읽지 못했어요. 다른 이미지로 시도해 주세요.');}
  };
  window.rptExLinkClearImg=function(kind){
    var L=linkState();L[kind]='';
    try{localStorage.removeItem('rptex-report-'+kind+':'+getCurrentAdvisorName());}catch(e){}
    renderReportLink();
  };
  function linkMustRows(){
    var rows=exState.rows||[];var out=[];
    (ESSENTIAL_GROUPS||[]).forEach(function(g){g.items.forEach(function(it){
      out.push({group:g.title,groupDesc:g.desc||'',label:it.name,sum:(it.sum||0),rec:(it.rec==null?null:it.rec),
        amountText:it.amount||'미가입',status:it.status||'미가입'});
    });});
    return out;
  }
  function linkSummaryOf(rows,contractCount){
    rows=rows||[]; if(!rows.length)return null;
    var pts={'적정':100,'과잉':80,'부족':40};
    var score=Math.round(rows.reduce(function(a,r){return a+(pts[r.status]||0);},0)/rows.length);
    var short={'실비보험':'실비','3대 진단비 (암/뇌/심장)':'3대 진단비','운전자 보험':'운전자'};
    var groups=[],byName={};
    rows.forEach(function(r){var g=r.group||'필수보장';
      if(!byName[g]){byName[g]={name:short[g]||g,total:0,bad:0,over:0};groups.push(byName[g]);}
      byName[g].total++;
      if(r.status==='부족'||r.status==='미가입')byName[g].bad++;
      if(r.status==='과잉')byName[g].over++;
    });
    var weak=rows.filter(function(r){return r.status==='부족'||r.status==='미가입';});
    var pending=contractCount>0&&weak.length===rows.length;
    groups.forEach(function(g){
      if(pending&&g.bad===g.total){g.light='미확인';g.pill=['#F2F4F6','#6B7684'];return;}
      g.light=g.bad===0?(g.over?'과잉':'좋음'):(g.bad>=Math.ceil(g.total/2)?'부족':'주의');
      g.pill=g.light==='좋음'?['#E8F7EE','#0A7A42']:g.light==='부족'?['#FEEBEE','#D92D20']:['#FFF4E5','#B54708'];
    });
    var diagWeak=weak.filter(function(r){return /뇌|심장/.test(r.label);});
    var sil=groups.filter(function(g){return g.name==='실비';})[0];
    var hero;
    if(!weak.length){
      hero=groups.some(function(g){return g.light==='과잉';})
        ?'보장은 넉넉한데,<br>겹치는 보험료가 있어요.'
        :'소중한 보험,<br>한곳에서 챙겨드릴게요.';
    }else if(sil&&sil.light==='좋음'&&diagWeak.length){
      hero=(diagWeak.length>=2?'뇌·심장 진단비,<br>지금은 비어 있어요.':esc(diagWeak[0].label)+' 보장,<br>지금은 비어 있어요.');
    }else if(contractCount>0&&weak.length===rows.length){
      hero='계약은 확인됐어요.<br>담보 내역을 확인 중이에요.';
    }else if(weak.length>=Math.ceil(rows.length/2)){
      hero='비어 있는 보장이<br>생각보다 많아요.';
    }else{
      hero='대부분 잘 준비됐어요.<br>딱 한 곳만 아쉬워요.';
    }
    return {score:score,hero:hero,groups:groups,total:rows.length,
      weakText:weak.slice(0,3).map(function(r){return '<b style="color:#D92D20">'+esc(r.label)+' '+esc(r.status)+'</b>';}).join(' · ')};
  }
  function linkSummaryHtml(L){
    var sm=linkSummaryOf(linkMustRows(),(gState.premiums||[]).filter(function(p){return !p.excluded;}).length); if(!sm)return '';
    return '<div style="background:#F7F8FA;border-radius:'+L.design.radius+';padding:16px;margin-bottom:24px">'
      +'<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:12px">'
      +'<div><small style="color:#8B95A1;font-weight:700;font-size:12px;display:block">필수보장 점수</small>'
      +'<b style="font-size:30px;letter-spacing:-.03em">'+sm.score+'<span style="font-size:14px;color:#6B7684">점</span></b></div>'
      +'<small style="color:#8B95A1;font-weight:700;font-size:12px">필수보장 '+sm.total+'개 기준</small></div>'
      +'<div style="height:9px;background:#E5E8EB;border-radius:99px;overflow:hidden"><div style="height:100%;width:'+sm.score+'%;background:'+L.design.color+';border-radius:99px"></div></div>'
      +'<div style="font-size:11.5px;color:#8B95A1;margin-top:7px">적정 100 · 과잉 80 · 부족 40 · 미가입 0점 평균이에요</div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px">'
      +sm.groups.map(function(g){
          return '<div style="background:#fff;border-radius:12px;padding:11px 12px;display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800">'+esc(g.name)
            +'<span style="font-size:11.5px;font-weight:900;padding:4px 9px;border-radius:99px;background:'+g.pill[0]+';color:'+g.pill[1]+'">'+g.light+'</span></div>';
        }).join('')
      +'</div>'
      +(sm.weakText?'<div style="margin-top:12px;font-size:12.5px;color:#4E5968;line-height:1.6">먼저 볼 곳 · '+sm.weakText+'</div>':'')
      +'<div style="background:#EEF4FF;color:#1B64DA;font-weight:900;font-size:13.5px;padding:13px;border-radius:12px;margin-top:12px">가장 먼저 볼 곳 · 항목별 보장 현황에서 보기 ›</div>'
      +'</div>';
  }
  function linkMustGroupsHtml(){
    var rows=linkMustRows();var groups=[],byName={};
    rows.forEach(function(r){
      if(!byName[r.group]){byName[r.group]={name:r.group,desc:r.groupDesc||'',rows:[]};groups.push(byName[r.group]);}
      byName[r.group].rows.push(r);
    });
    var pill=function(st){
      var c=st==='적정'?['#EEF4FF','#1B64DA']:st==='부족'?['#FEEBEE','#D92D20']:st==='과잉'?['#FFF4E5','#B54708']:['#F2F4F6','#6B7684'];
      return '<span style="font-size:.8em;font-weight:800;padding:4px 9px;border-radius:99px;white-space:nowrap;background:'+c[0]+';color:'+c[1]+'">'+esc(st)+'</span>';
    };
    return groups.map(function(g){
      var body=g.rows.map(function(r,i){
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;'+(i?'border-top:1px solid #F2F4F6;':'')+'font-size:.93em;word-break:keep-all">'
          +'<span>'+esc(r.label)+'</span>'+(r.status==='미가입'?'<span style="margin-left:auto">'+pill(r.status)+'</span>':'<span style="font-weight:800;white-space:nowrap;margin-left:auto">'+esc(r.amountText)+'</span>'+pill(r.status))+'</div>';
      }).join('');
      return '<div style="background:#fff;border-radius:13px;padding:13px 14px;margin-top:10px">'
        +'<div style="font-weight:800;font-size:.95em;margin-bottom:8px">'+esc(g.name)
        +(g.desc?'<small style="color:#8B95A1;font-weight:600;display:block;margin-top:2px;font-size:.82em">'+esc(g.desc)+'</small>':'')+'</div>'+body+'</div>';
    }).join('');
  }
  function linkRowAmount(r){return fmtMan(r.customerSum||0);}
  function linkManText(v){v=Math.round(Number(v)||0);if(v>=10000){var e=Math.floor(v/10000),rest=v%10000;return e+'억'+(rest?(' '+rest.toLocaleString()+'만원'):'원');}return v.toLocaleString()+'만원';}
  function linkDateParts(s){var m=String(s||'').match(/(\d{4})[-./](\d{1,2})(?:[-./](\d{1,2}))?/);return m?{y:Number(m[1]),m:Number(m[2]),d:Number(m[3]||1)}:null;}
  function linkYmText(s){var p=linkDateParts(s);return p?(p.y+'년 '+p.m+'월'):String(s||'');}
  function linkDateVal(s){var p=linkDateParts(s);return p?(p.y*10000+p.m*100+p.d):0;}
  function linkPayload(bizCard){
    var L=linkState();
    var included=gState.premiums.filter(function(p){return !p.excluded;});
    var total=included.reduce(function(s,p){return s+(p.amount||0);},0);
    var rows=exState.rows||[];
    var includedIdx=gState.premiums.map(function(p,i){return p.excluded?-1:i;}).filter(function(i){return i>=0;});
    var detail=(exState.contracts||[]).map(function(c,i){return {c:c,i:i};})
      .filter(function(x){return includedIdx.indexOf(x.i)>=0&&(!x.c.status||x.c.status==='정상');});
    function insurerOf(i){var d=detail.filter(function(x){return x.i===i;})[0];
      if(d&&d.c.insurer)return d.c.insurer;
      return String((gState.premiums[i]||{}).name||'').split(' ')[0]||'보험사';}
    function rowLine(r){
      var parts=(r.perProduct||[]).map(function(v,i){return (!gState.premiums[i]||gState.premiums[i].excluded||!v)?'':insurerOf(i)+' '+linkManText(v);}).filter(Boolean);
      return '· '+r.label+' '+linkManText(r.customerSum||0)+(parts.length>1?'\n  '+parts.join(' · '):'');
    }
    // 보장 한눈에: 분류마다 대표 항목 + 외 N개, 펼치면 항목별 합계와 보험사별 금액
    var byCat={};
    rows.filter(function(r){return (r.customerSum||0)>0;}).forEach(function(r){
      var cat=/^beta$/i.test(r.cat||'')?(/수술/.test(r.label)?'수술비':/진단/.test(r.label)?'진단비':/입원일당|간병/.test(r.label)?'입원·간병':'기타 보장'):(r.cat||'기타');
      (byCat[cat]=byCat[cat]||[]).push(r);});
    var coverAcc=Object.keys(byCat).map(function(cat){
      var list=byCat[cat].slice().sort(function(a,b){return (b.customerSum||0)-(a.customerSum||0);});
      var top=list[0];
      return [cat,top.label+' '+linkManText(top.customerSum||0)+(list.length>1?' 외 '+(list.length-1)+'개':''),
        list.map(rowLine).join('\n')];
    });
    // 가입 내역: 보험사·갱신형·상품명·매달 보험료·납입 종료, 펼치면 그 보험의 보장 전부
    var contractAcc=detail.length?detail.map(function(x){
      var c=x.c, paid=/완료|납입완료/.test(String(c.payStatus||''))||!(c.monthlyPremium||0);
      var sub=(c.renewalType==='renewal'||c.renewalType==='mixed'?'갱신형 · ':'')+(c.name||'계약')
        +(paid?'\n보험료를 모두 냈어요':'\n매달 '+(c.monthlyPremium||0).toLocaleString()+'원'+(c.payEnd?' · '+linkYmText(c.payEnd)+'까지':''));
      var covs=rows.filter(function(r){return ((r.perProduct||[])[x.i]||0)>0;})
        .sort(function(a,b){return ((b.perProduct||[])[x.i]||0)-((a.perProduct||[])[x.i]||0);});
      var body=covs.length?covs.map(function(r){return '· '+r.label+' '+linkManText((r.perProduct||[])[x.i]);}).join('\n')
        :'이 보험의 보장 내역은 상담 때 같이 확인해요.';
      return [c.insurer||insurerOf(x.i),sub,body];
    }):included.map(function(p){return [p.name||'계약','매달 '+(p.amount||0).toLocaleString()+'원','월 보험료 '+(p.amount||0).toLocaleString()+'원이에요.'];});
    // 내 보험 달력: 종류별(갱신 예정·납입 완료 예정·보장이 끝나는 보험·납입 완료), 펼치면 날짜 차례
    var todayVal=(function(){var t=new Date();return t.getFullYear()*10000+(t.getMonth()+1)*100+t.getDate();})();
    function calGroup(title,list,dateOf,emptySub){
      var items=list.map(function(x){return {x:x,d:dateOf(x.c)};}).filter(function(o){return linkDateVal(o.d)>0;})
        .sort(function(a,b){return linkDateVal(a.d)-linkDateVal(b.d);});
      if(!items.length)return null;
      var future=items.filter(function(o){return linkDateVal(o.d)>=todayVal;});
      var near=(future[0]||items[0]).d;
      return [title,(emptySub||('가장 가까운 날 '+linkYmText(near)))+' · '+items.length+'개',
        items.map(function(o){return linkYmText(o.d)+' · '+(o.x.c.insurer||'')+' '+(o.x.c.name||'');}).join('\n')];
    }
    var calendarAcc=[
      calGroup('갱신 예정',detail.filter(function(x){return x.c.renewalType==='renewal'||x.c.renewalType==='mixed';}),
        function(c){return c.payEnd||c.coverageEnd;}),
      calGroup('납입 완료 예정',detail.filter(function(x){return /납입중/.test(String(x.c.payStatus||''))&&(x.c.monthlyPremium||0)>0;}),
        function(c){return c.payEnd;}),
      calGroup('보장이 끝나는 보험',detail,function(c){return c.coverageEnd;}),
      (function(){var paidList=detail.filter(function(x){return /완료/.test(String(x.c.payStatus||''))||!(x.c.monthlyPremium||0);});
        return paidList.length?['납입 완료','보험료를 모두 냈어요 · '+paidList.length+'개',
          paidList.map(function(x){return (x.c.insurer||'')+' '+(x.c.name||'');}).join('\n')]:null;})(),
      exState.sangryeongDate?['상령일','다음 상령일 '+linkYmText(exState.sangryeongDate),
        '보험 나이가 바뀌는 날이에요. 가입을 생각하신다면 이 날짜 전에 살펴보는 게 좋아요.']:null
    ].filter(Boolean);
    // 보장 시나리오(v514): 대분류 범위 제한+제외 규칙으로 선별, 대표 항목은 카테고리 순서 첫 항목.
    // 실손은 합산하지 않고 계약별 최대 한도, 입원일당·간병인은 '하루' 표기.
    function scenIncludedVals(r){
      return (r.perProduct||[]).map(function(v,i){return (!gState.premiums[i]||gState.premiums[i].excluded)?0:(v||0);});
    }
    function scenAmountText(kind,r){
      if(kind==='silson'){
        var vals=scenIncludedVals(r).filter(function(v){return v>0;});
        var mx=vals.length?Math.max.apply(null,vals):(r.customerSum||0);
        return linkManText(mx)+' 한도';
      }
      if(kind==='daily')return '하루 '+linkManText(r.customerSum||0);
      return linkManText(r.customerSum||0);
    }
    function scenRowLine(kind,r){
      var parts=(r.perProduct||[]).map(function(v,i){return (!gState.premiums[i]||gState.premiums[i].excluded||!v)?'':insurerOf(i)+' '+linkManText(v);}).filter(Boolean);
      var detail=(L.scenarioInsurerDetail!==false&&parts.length>1)?'\n  '+parts.join(' · '):'';
      return '· '+r.label+' '+scenAmountText(kind,r)+detail;
    }
    var scenDefs=[
      ['암 진단을 받으면','normal',/3대진단|치료비|수술비|항암/,/암/,/뇌|심장|허혈/],
      ['뇌 · 심장 질병으로 진단받으면','normal',/3대진단|치료비/,/뇌|심장|허혈|순환/,/암/],
      ['수술을 받으면','normal',/수술비/,/수술/,/암.*수술|수술.*암/],
      ['입원하거나 간병인을 쓰면','daily',/입원일당|간병/,/입원|간병/,null],
      ['병원비를 돌려받을 때(실손)','silson',/실비|실손/,/실손|실비|의료비|입원비|통원비/,null],
      ['다치거나 뼈가 부러지면','normal',/골절|화상|후유장해/,/골절|화상|후유장해/,null],
      ['교통사고가 나면','normal',/운전자/,/교통|운전자|벌금|변호사|자동차|형사/,null]
    ];
    var scen=scenDefs.map(function(s){
      var list=rows.filter(function(r){
        var cat=String(r.cat||'').replace(/\s+/g,''),label=String(r.label||'');
        return (r.customerSum||0)>0&&s[2].test(cat)&&s[3].test(label)&&!(s[4]&&s[4].test(label));
      });
      if(!list.length)return [s[0],'가입한 보험에 해당하는 보장이 없어요','이 부분은 비어 있어 상담 때 같이 살펴보면 좋아요.'];
      var top=list[0];
      return [s[0],top.label+' '+scenAmountText(s[1],top)+(list.length>1?' 외 '+(list.length-1)+'개':''),
        list.map(function(r){return scenRowLine(s[1],r);}).join('\n')+'\n실제 지급은 보험마다 약관에 적힌 조건을 따라요.'];
    });
    var mustRows=linkMustRows();
    var coverRows=rows.filter(function(r){return r.recommend!==undefined;}).slice(0,8).map(function(r){
      return {label:r.label,sum:r.customerSum||0,rec:r.recommend,amountText:r.customerSum?linkRowAmount(r):'미가입'};
    });
    var lows=rows.filter(function(r){return r.status==='low'||r.status==='unregistered';});
    var oks=rows.filter(function(r){return r.status==='ok'||r.status==='excess';});
    var sil=exState.silsonGen;
    var today=new Date();
    var basis=today.getFullYear()+'년 '+(today.getMonth()+1)+'월 '+today.getDate()+'일';
    return {
      customerName:gState.customerName,basisDate:basis,category:gState.category||'',
      contractCount:included.length,monthlyPremium:total,
      affiliation:L.affiliation,affiliationShort:linkAffilShort(L.affiliation),
      advisorName:getCurrentAdvisorName(),phone:L.phone,logo:L.logo,photo:L.photo,
      greeting:L.greeting,
      needCards:(L.items.some(function(x){return x.id==='need'&&x.place!=='off';})
        ?linkNeedSel(L).map(function(j){return {title:j.title,html:j.build()};}):[]),
      items:L.items.filter(function(x){return x.id!=='thanks';}).map(function(x){return {id:x.id,place:x.place};}),
      pages:(L.menus||[]).filter(function(m){return m.on&&['guide','pension','claim','faq'].indexOf(m.id)>=0;}).map(function(m){return m.id;}),
      pagesChosen:true,design:L.design,menuVersion:2,
      menus:(L.menus||[]).filter(function(m){return m&&m.id!=='thanks';}).map(function(m){return {id:m.id,label:String(m.label||'메뉴').slice(0,20),on:!!m.on};}),
      firstPage:(L.firstPage&&L.firstPage!=='thanks')?L.firstPage:'home',
      scenarioInsurerDetail:L.scenarioInsurerDetail!==false,
      mustRows:(L.items.some(function(x){return x.id==='must'&&x.place!=='off';})?mustRows:[]),coverRows:[],
      coverAcc:(L.items.some(function(x){return x.id==='overview'&&x.place!=='off';})?coverAcc:[]),
      contractAcc:(L.items.some(function(x){return x.id==='overview'&&x.place!=='off';})?contractAcc:[]),
      scenarioAcc:(L.items.some(function(x){return x.id==='overview'&&x.place!=='off';})?scen:[]),
      calendarAcc:(L.items.some(function(x){return x.id==='overview'&&x.place!=='off';})?calendarAcc:[]),
      calendar:[],
      bizCard:''
    };
  }
  async function linkBizCardData(){return '';}
  // 카카오 카드 이미지(v505): 피드 카드 이미지 영역은 세로로 길게(대략 3:4~1:1) 표시돼
  // 가로형 1200x630 이미지는 가운데만 남고 좌우가 잘렸다. 정사각 800x800 캔버스에
  // 로고를 최대 560px 폭으로 가운데 안전 영역에 넣고 안내 문구를 함께 그려,
  // 2:1·1:1·3:4 어느 비율로 잘려도 로고 전체가 보이게 한다.
  function linkShareImageData(logo){
    return new Promise(function(resolve){
      if(!logo){resolve('');return;}
      var img=new Image();
      img.onerror=function(){resolve('');};
      img.onload=function(){
        try{
          var c=document.createElement('canvas');c.width=800;c.height=800;
          var ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,800,800);
          var s=Math.min(620/img.width,300/img.height);
          var w=Math.max(1,Math.round(img.width*s)),h=Math.max(1,Math.round(img.height*s));
          ctx.drawImage(img,Math.round((800-w)/2),Math.round((800-h)/2),w,h);
          resolve(c.toDataURL('image/jpeg',0.9));
        }catch(e){resolve('');}
      };
      img.src=logo;
    });
  }
  // 이미 만든 링크도 카톡으로 보내기/복사하기 전에 최신 로고로 공유 이미지를
  // 자동 재생성해 서버에 갱신한다. '같은 링크에 반영'을 누르지 않아도 옛 잘린
  // 이미지가 쓰이지 않게 하기 위함이다. 만료·비밀번호는 건드리지 않는다.
  async function linkRefreshShareImage(L){
    if(!L.created||!L.logo)return true;
    try{
      var data=await linkShareImageData(L.logo);
      if(!data)return false;
      var token=await linkIdToken();
      var r=await fetch('/api/report-link',{method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
        body:JSON.stringify({action:'shareImage',id:L.created.id,shareImage:data})});
      return r.ok;
    }catch(e){return false;}
  }
  async function linkIdToken(){
    if(!window.__firestoreDb)throw new Error('로그인 정보를 확인할 수 없어요. 새로고침 후 다시 시도해 주세요.');
    var am=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
    var u=am.getAuth(window.__firestoreDb.app).currentUser;
    if(!u)throw new Error('로그인이 필요해요.');
    return u.getIdToken();
  }
  async function linkCreateCore(mode){
    var L=linkState();if(L.busy)return false;
    if(L.items.some(function(x){return x.id==='need'&&x.place!=='off';})&&!linkNeedSel(L).length){
      showToast('니즈환기 카드를 골라주세요. 안 보낼 거면 제외로 바꿔주세요.');return false;}
    if(L.passMode!=='none'&&!String(L.password||'').trim()){showToast('열람 비밀번호를 입력해 주세요.');return false;}
    if(L.passMode==='birth'&&!/^\d{6}$/.test(String(L.password||'').trim())){showToast('생년월일 6자리를 입력해 주세요.');return false;}
    L.busy=true;L.busyMode=mode||'create';L.msg='';renderReportLink();
    var ok=false;
    try{
      var data=linkPayload(await linkBizCardData());
      data.shareImage=await linkShareImageData(L.logo);
      if(JSON.stringify(data).length>850000)throw new Error('내용이 너무 커요. 로고·사진을 줄이거나 항목을 제외해 주세요.');
      var token=await linkIdToken();
      var isUpdate=!!L.created;
      var r=await fetch('/api/report-link',{
        method:isUpdate?'PUT':'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
        body:JSON.stringify(isUpdate
          ?{id:L.created.id,data:data,days:Number(L.days),passwordMode:L.passMode==='none'?'none':'set',password:L.password}
          :{action:'create',data:data,days:Number(L.days),password:L.passMode==='none'?'':L.password})
      });
      var j=await r.json().catch(function(){return{};});
      if(!r.ok)throw new Error(j.error||'링크를 만들지 못했어요.');
      L.created={id:j.id,expiresAt:j.expiresAt,views:j.views||0,
        url:location.origin+'/report.html?id='+encodeURIComponent(j.id),
        shareUrl:location.origin+'/api/report-link?share='+encodeURIComponent(j.id)};
      L.msg=isUpdate?'같은 링크에 반영했어요.':'링크를 만들었어요.';
      linkSaveSettings(L);ok=true;
      try{var sent=JSON.parse(localStorage.getItem('gaon-sent-links')||'[]');sent=sent.filter(function(x){return x.id!==j.id;});sent.unshift({id:j.id,name:gState.customerName||'고객',channel:L.channel||'kakao',sentAt:Date.now(),expiresAt:j.expiresAt,views:j.views||0});localStorage.setItem('gaon-sent-links',JSON.stringify(sent.slice(0,100)));}catch(e){}
    }catch(e){L.msg=e.message||'링크를 만들지 못했어요.';}
    L.busy=false;L.busyMode='';renderReportLink();
    return ok;
  }
  window.rptExLinkCreate=async function(){await linkCreateCore('create');};
  window.rptExLinkCreateAndKakao=async function(){
    var L=linkState();if(L.busy)return;
    if(await linkCreateCore('send'))await window.rptExLinkKakao();
  };
  window.rptExLinkCreateAndSend=async function(){
    var L=linkState();if(L.busy)return;
    if(!(await linkCreateCore('send')))return;
    if(L.channel==='sms'){
      var txt=buildSmsMsg(L.created.url);
      try{await navigator.clipboard.writeText(txt);showToast('문자 문구가 복사됐어요. 문자 앱에 붙여넣어 보내세요.');}
      catch(e){prompt('문자 문구를 복사해 주세요.',txt);}
    }else if(window.matchMedia&&window.matchMedia('(pointer:fine)').matches){
      showToast('링크를 만들었어요. 아래 카카오톡 카드로 보내기 버튼을 눌러주세요.');
    }else await window.rptExLinkKakao();
  };
  window.rptExLinkStatus=async function(){
    var L=linkState();if(!L.created)return;
    try{
      var token=await linkIdToken();
      var r=await fetch('/api/report-link',{method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
        body:JSON.stringify({action:'status',id:L.created.id})});
      var j=await r.json().catch(function(){return{};});
      if(!r.ok)throw new Error(j.error||'확인하지 못했어요.');
      L.created.views=j.views||0;L.created.expiresAt=j.expiresAt;
      L.msg='열람 '+(j.views||0)+'회'+(j.lastViewedAt?' · 마지막 열람 '+new Date(j.lastViewedAt).toLocaleString('ko-KR'):' · 아직 열람 전');
    }catch(e){L.msg=e.message||'확인하지 못했어요.';}
    renderReportLink();
  };
  window.rptExLinkDelete=async function(){
    var L=linkState();if(!L.created)return;
    if(!confirm('이 링크를 끌까요? 고객이 더 이상 열 수 없어요.'))return;
    try{
      var token=await linkIdToken();
      var r=await fetch('/api/report-link',{method:'DELETE',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
        body:JSON.stringify({id:L.created.id})});
      var j=await r.json().catch(function(){return{};});
      if(!r.ok)throw new Error(j.error||'링크를 끄지 못했어요.');
      L.created=null;L.msg='링크를 껐어요.';
    }catch(e){L.msg=e.message||'링크를 끄지 못했어요.';}
    renderReportLink();
  };
  window.rptExLinkCopy=async function(){
    var L=linkState();if(!L.created)return;
    await linkRefreshShareImage(L);
    var u=L.created.shareUrl+'&v='+Date.now();
    try{await navigator.clipboard.writeText(u);showToast('링크가 복사됐어요.');}
    catch(e){prompt('링크를 복사해 주세요.',u);}
  };
  window.rptExLinkKakao=function(){
    var L=linkState();if(!L.created)return;
    // 팝업 차단을 피하려고 클릭 직후 바로 연다(공유 이미지 갱신은 뒤에서)
    linkRefreshShareImage(L);
    var title=(linkAffilShort(L.affiliation)||'')+' · 분석 결과';
    var img='https://gaoninsu.vercel.app/api/report-link?og='+encodeURIComponent(L.created.id)+'&v='+Date.now();
    var feed={
      objectType:'feed',
      content:{title:title,description:L.greeting,imageUrl:img,imageWidth:800,imageHeight:800,
        link:{mobileWebUrl:'https://gaoninsu.vercel.app/report.html?id='+encodeURIComponent(L.created.id),webUrl:'https://gaoninsu.vercel.app/report.html?id='+encodeURIComponent(L.created.id)}},
      buttons:[{title:'자세히 보기',link:{mobileWebUrl:'https://gaoninsu.vercel.app/report.html?id='+encodeURIComponent(L.created.id),webUrl:'https://gaoninsu.vercel.app/report.html?id='+encodeURIComponent(L.created.id)}}]
    };
    try{
      var _pw=window.open('about:blank','_blank','width=10,height=10');
      if(!_pw)throw new Error('브라우저가 팝업을 막고 있어요');
      _pw.close();
      if(window.gaonKakaoShareSendDefault&&window.gaonKakaoShareSendDefault(feed))return;
      throw new Error('kakao-unavailable');
    }catch(e){
      window.rptExLinkCopy();
      showToast('카카오 카드 공유를 열지 못해 링크를 복사했어요.'+(e&&e.message&&e.message!=='kakao-unavailable'?' ('+e.message+')':''));
    }
  };


  function renderPremiumTable() {
    var tbody = document.getElementById('rptex-premium-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    gState.premiums.forEach(function(p, i) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td style="text-align:left;border:1px solid #E2E8F0;padding:8px 12px;">'
        + '<input class="rptex-premium-input" style="text-align:left;" placeholder="보험사명" data-idx="' + i + '" data-field="name" value="' + esc(p.name) + '"></td>'
        + '<td style="border:1px solid #E2E8F0;padding:8px 12px;">'
        + '<div style="display:flex;align-items:center;gap:4px;">'
        + '<input class="rptex-premium-input" placeholder="예) 57430" type="text" data-idx="' + i + '" data-field="amount" value="' + (p.amount ? p.amount.toLocaleString() : '') + '">'
        + '<button class="rptex-del-btn" data-del="' + i + '">✕</button>'
        + '</div></td>';
      tbody.appendChild(tr);
    });

    // on* 속성 방식 → 다시 렌더해도 이벤트가 중복 등록되지 않음
    tbody.oninput = function(e) {
      var el = e.target, idx = Number(el.dataset.idx);
      if (isNaN(idx)) return;
      if (el.dataset.field === 'name') {
        gState.premiums[idx].name = el.value;
      } else if (el.dataset.field === 'amount') {
        gState.premiums[idx].amount = parseFloat(el.value.replace(/,/g,'')) || 0;
        refreshPremiumSummary();
        refreshAnalysisPremiumRow();
        refreshMsg();
      }
    };
    tbody.onchange = function(e) {
      if (e.target.dataset.field === 'amount') {
        var n = parseFloat(e.target.value.replace(/,/g,'')) || 0;
        e.target.value = n ? n.toLocaleString() : '';
        var idx = Number(e.target.dataset.idx);
        var pCell = document.getElementById('rptex-prem-co-' + idx);
        if (pCell) pCell.textContent = n ? n.toLocaleString() : '-';
      }
    };
    tbody.onclick = function(e) {
      var btn = e.target.closest('[data-del]');
      if (!btn) return;
      gState.premiums.splice(Number(btn.dataset.del), 1);
      renderPremiumTable();
      refreshPremiumSummary();
      refreshAnalysisPremiumRow();
      refreshMsg();
    };

    refreshPremiumSummary();
  }

  window.rptExAddCompany = function() {
    gState.premiums.push({ name: '', amount: 0 });
    renderPremiumTable();
    refreshAnalysisPremiumRow();
  };

  function refreshPremiumSummary() {
    var total = gState.premiums.reduce(function(s,p){ return s + (p.amount||0); }, 0);
    var level = evalLevel(gState.age || 40, total);
    var tEl = document.getElementById('rptex-premium-total');
    var lEl = document.getElementById('rptex-premium-level');
    if (tEl) tEl.textContent = total.toLocaleString() + '원';
    if (lEl) { lEl.textContent = level.emoji + ' ' + level.label; lEl.className = level.cls; }
  }

  // ─── 요약 바·이미지 목록 갱신 ───
  function refreshMsg() {
    refreshSumBar();
    renderImageJobs();   // 상태/금액이 바뀔 때마다 2단계 카테고리별 이미지 목록도 최신화
  }

  // ─── 발송 순서 단계별 텍스트 공통 복사 함수 ───
  window.rptExCopyFlow = function(id) {
    if (window.__rptexCheckLeft>0) { showToast('⚠ 분석 전 검수에서 확인 필요 항목을 먼저 정리해 주세요.'); var ck=document.getElementById('rptex-checklist'); if(ck)ck.scrollIntoView({behavior:'smooth',block:'center'}); return Promise.resolve(false); }
    var el = document.getElementById(id);
    if (!el || !el.value) { showToast('복사할 내용이 없습니다.'); return Promise.resolve(false); }
    if (id === 'rptex-flow-greet' || id === 'rptex-link-greet-direct' || id === 'rptex-flow-time' || id === 'rptex-flow-q') {
      var miss = flowMissing(gState);
      var need = (id === 'rptex-flow-time') ? miss : miss.filter(function (m) { return m === '상담 카테고리'; });
      if (need.length) { refreshFlowWarn(); showToast('⚠ ' + need.join(' · ') + '을(를) 먼저 입력해 주세요.\n입력 전에는 이 멘트를 복사할 수 없어요.'); return Promise.resolve(false); }
    }
    return navigator.clipboard.writeText(el.value)
      .then(function(){ showToast('✅ 복사되었습니다. 카톡에 붙여넣기 하세요.'); return true; })
      .catch(function(){
        try { el.select(); if (document.execCommand('copy')) { showToast('✅ 복사 완료'); return true; } } catch (e) {}
        showToast('복사에 실패했어요. 멘트를 직접 선택해 복사해 주세요.'); return false;
      });
  };


  // ================================================================
  // ✅ 이미지 복사 공통 (html2canvas, 카톡 전송용)
  // ================================================================

  // 고객에게 보내는 카드 이미지는 다크모드에서도 밝은 카드로 캡처한다.
  // 실제 화면의 다크 클래스는 건드리지 않고(화면 번쩍임 방지),
  // html2canvas가 만든 복제 문서에서만 다크를 빼서 밝게 찍는다.
  async function captureLightCanvas(el, opts) {
    var o = Object.assign({}, opts || {});
    var prevOnclone = o.onclone;
    o.onclone = function(clonedDoc) {
      var root = clonedDoc.documentElement;
      root.classList.remove('gaon-dark');
      root.style.background = '#ffffff';
      root.style.colorScheme = 'light';
      if (clonedDoc.body) clonedDoc.body.style.background = '#ffffff';
      if (prevOnclone) prevOnclone(clonedDoc);
    };
    return await window.html2canvas(el, o);
  }

  // HTML 문자열 → 이미지로 렌더 → 클립보드 복사 (차단 시 다운로드)
  function copyHtmlAsImage(html, bg, fileName, okMsg) {
    return new Promise(async function(resolve, reject) {
      var wrapper = null;
      try {
        wrapper = document.createElement('div');
        wrapper.style.cssText = 'position:fixed;left:-9999px;top:0;';
        wrapper.innerHTML = html;
        document.body.appendChild(wrapper);

        var canvas = await captureLightCanvas(wrapper.firstElementChild, {
          scale: 2.5,
          useCORS: true,
          backgroundColor: bg,
          logging: false,
        });
        document.body.removeChild(wrapper);
        wrapper = null;

        canvas.toBlob(async function(blob) {
          try {
            await navigator.clipboard.write([
              new ClipboardItem({ 'image/png': blob })
            ]);
            showToast(okMsg);
            resolve(true);
          } catch(e) {
            var a = document.createElement('a');
            a.href = canvas.toDataURL('image/png');
            a.download = fileName;
            a.click();
            alert('📥 클립보드 복사가 차단되어 이미지를 다운로드했습니다.\n다운로드된 이미지를 카카오톡에 첨부해주세요.');
            resolve(false);
          }
        }, 'image/png');
      } catch (err) {
        if (wrapper && wrapper.parentNode) wrapper.parentNode.removeChild(wrapper);
        reject(err);
      }
    });
  }

    var IMG_WIDTH = 640;        // 모든 카드 가로(px)
  var IMG_MIN_HEIGHT = 860;   // 모든 카드 최소 세로(px) — 숫자만 바꿔서 조절

  var IMG_FONT = '\'Malgun Gothic\',\'Apple SD Gothic Neo\',\'Noto Sans KR\',sans-serif';
  var IMG_DISCLAIMER = '본 분석은 고객 제공 가입설계서 기준의 참고 자료이며, 실제 보장 내용은 약관을 기준으로 합니다.';

// ================================================================
  // ✅ 발송 2단계: 상태 기반 맞춤 이미지 (v6.8)
  //    암 · 뇌 · 심장 · 실비 · 화재 · 운전자 + 그 외 대분류 점검 이미지
  //    · 부족/미가입 → 크게 강조하고 '왜 필요한지'를 보여줌
  //    · 적정/과잉(충분) → '잘 준비되어 있어요'로 짧게 정리
  // ================================================================

  function findRowByLabel(label) {
    var rows = exState.rows || [];
    for (var i = 0; i < rows.length; i++) if (rows[i].label === label) return rows[i];
    return null;
  }
  function fmtMan(n) { n = Math.round((n || 0) * 10) / 10; if (n >= 10000) { var e = Math.floor(n / 10000), r = Math.round(n % 10000); return e.toLocaleString('ko-KR') + '억' + (r ? ' ' + r.toLocaleString('ko-KR') + '만원' : '원'); } return n.toLocaleString('ko-KR') + '만원'; }
  function monthsLabel(m) {
    if (!(m >= 1)) return '1개월 미만';
    if (m >= 12) {
      var y = Math.floor(m / 12), rm = Math.round(m - y * 12);
      if (rm === 12) { y += 1; rm = 0; }
      return y + '년' + (rm ? ' ' + rm + '개월' : '');
    }
    return Math.round(m) + '개월';
  }
  function getLivingCost() {
    var el = document.getElementById('rptex-living');
    var v = el ? Number(el.value) : 0;
    return v > 0 ? v : LIVING_COST_MAN;
  }

  // 한 항목의 현재 상태 (행이 없거나 0원이면 미가입, 기준없음은 가입 시 적정)
  function rowState(label) {
    var r = findRowByLabel(label);
    var sum = r ? (r.customerSum || 0) : 0;
    var st = (!r || sum <= 0) ? 'unregistered' : r.status;
    if (st === 'none') st = 'ok';
    return { row: r, exists: !!r, sum: sum, status: st, rec: r ? r.recommend : undefined };
  }
  function isNeed(st) { return st === 'low' || st === 'unregistered'; }
  function statusMeta(st) { return ROW_STATUS_META[st] || ROW_STATUS_META.none; }

  // ── 이미지 공통 조각 ──
    function imgWrap(inner) {
    return '<div style="width:' + IMG_WIDTH + 'px;min-height:' + IMG_MIN_HEIGHT + 'px;box-sizing:border-box;background:#FFFFFF;border-radius:24px;padding:26px;font-family:' + IMG_FONT + ';">' + inner + '</div>';
  }
  function imgHeader(icon, title, sub) {
    var kickers = { '⚖️':'또래 비교', '🎀':'여성 암', '🎗️':'암 진단비', '🎯':'남성 암', '🔄':'갱신형 점검', '🧭':'치료 단계', '🩺':'건강할 때', '🧠':'뇌혈관', '🫀':'심장', '🏥':'실손', '🔥':'화재', '🚗':'운전자' };
    var kicker = kickers[icon] || '보장 점검';
    var nm = (typeof gState !== 'undefined' && gState && gState.customerName) ? String(gState.customerName).trim() : '';
    var namePill = nm ? '<span style="display:inline-block;background:#EEF4FF;border-radius:99px;padding:7px 13px;font-size:13px;font-weight:800;color:#1B64DA;margin:0 7px 7px 0;">' + esc(nm) + '님</span>' : '';
    var pills = namePill + (sub ? String(sub).split(' · ').map(function (p) {
      return '<span style="display:inline-block;background:#F2F4F6;border-radius:99px;padding:7px 13px;font-size:13px;font-weight:800;color:#4E5968;margin:0 7px 7px 0;">' + p + '</span>';
    }).join('') : '');
    return '<div style="padding:6px 2px 2px;">'
      + '<div style="display:flex;align-items:center;gap:8px;color:#2563EB;font-size:13px;font-weight:900;letter-spacing:.02em;"><span style="display:inline-block;width:20px;height:3px;border-radius:99px;background:linear-gradient(90deg,#38BDF8,#2563EB);"></span>' + kicker + '</div>'
      + '<div style="font-size:26px;font-weight:900;color:#191F28;letter-spacing:-0.6px;line-height:1.38;margin-top:11px;">' + esc(title).replace(/&lt;br&gt;/g, '<br>') + '</div>'
      + (pills ? '<div style="margin-top:15px;">' + pills + '</div>' : '')
      + '</div>';
  }
  function card(inner, extra) {
    return '<div style="margin-top:14px;background:#fff;border-radius:16px;padding:18px 18px 16px;' + (extra || '') + '">' + inner + '</div>';
  }
  function cardTitle(t, sub) {
    return '<div style="font-size:15.5px;font-weight:800;color:#191F28;line-height:1.4;word-break:keep-all;overflow-wrap:anywhere;">' + t + '</div>'
      + (sub ? '<div style="font-size:12.5px;color:#6B7684;margin-top:4px;line-height:1.55;">' + sub + '</div>' : '');
  }
  function pill(st, labelOverride) {
    var m = statusMeta(st);
    return '<span style="display:inline-block;background:' + m.bg + ';color:' + m.color + ';font-weight:800;font-size:12.5px;border-radius:12px;padding:5px 12px;white-space:nowrap;">' + (labelOverride || m.label) + '</span>';
  }
  // 상단 요약: 항목명 + 금액 + 상태(예: 일반암 17,000만원 (과잉))
  function summaryCard(title, items, cols) {
    cols = cols || items.length;
    var cells = items.map(function (it) {
      var bc = it.status === 'unregistered' ? 'border:1.5px solid #F04452;background:#FFF5F5;'
        : it.status === 'low' ? 'border:1.5px solid #F79009;background:#FFFAEB;'
        : 'border:1.5px solid #3182F6;background:#EFF6FF;';
      return '<div style="width:calc(' + (100 / cols).toFixed(2) + '% - 6px);box-sizing:border-box;padding:10px 4px;text-align:center;border-radius:12px;margin:3px;' + bc + '">'
        + '<div style="font-size:11.5px;font-weight:700;color:#4E5968;word-break:keep-all;letter-spacing:-0.5px;line-height:1.3;height:2.6em;display:flex;align-items:center;justify-content:center;">' + esc(it.name).replace('교통사고처리지원금','교통사고<br>처리지원금').replace('변호사선임비용','변호사<br>선임비용') + '</div>'
        + '<div style="font-size:14.5px;font-weight:800;color:#191F28;margin:5px 0 8px;letter-spacing:-1px;white-space:nowrap;">' + (it.sum > 0 ? fmtMan(it.sum) : '—') + '</div>'
        + pill(it.status)
        + '</div>';
    }).join('');
    return card((title ? '<div style="font-size:13px;font-weight:800;color:#6B7684;margin:0 4px 8px;">' + esc(title) + '</div>' : '')
      + '<div style="display:flex;flex-wrap:wrap;">' + cells + '</div>');
  }
  function statTiles(tiles) {
    return '<div style="display:flex;justify-content:space-between;margin-top:12px;">' + tiles.map(function (t) {
      return '<div style="width:' + (tiles.length === 2 ? '48.5%' : '31.5%') + ';box-sizing:border-box;background:#F8FAFC;border-radius:14px;padding:14px 10px 11px;text-align:center;">'
        + '<div style="font-size:22px;font-weight:800;color:#F04452;letter-spacing:-0.5px;line-height:1.2;">' + esc(t.big) + '</div>'
        + '<div style="font-size:12.5px;font-weight:800;color:#191F28;margin-top:6px;">' + esc(t.title) + '</div>'
        + '<div style="font-size:11.5px;color:#6B7684;line-height:1.55;margin-top:6px;">' + esc(t.desc) + '</div>'
        + '<div style="font-size:10px;color:#A0AAB5;margin-top:7px;">' + esc(t.src) + '</div>'
        + '</div>';
    }).join('') + '</div>';
  }
  // '잘 준비되어 있어요' 카드: items = [{name, sum, status, good}]
  function goodCard(items, title) {
    if (!items.length) return '';
    var rows = items.map(function (it) {
      return '<div style="display:flex;align-items:flex-start;padding:9px 0;border-top:1px solid #EDF0F3;">'
        + '<div style="flex:none;width:22px;font-size:16px;">✅</div>'
        + '<div style="flex:1;min-width:0;"><div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(it.name) + ' <span style="font-weight:600;color:#6B7684;font-size:12.5px;">' + (it.sum > 0 ? fmtMan(it.sum) : '') + '</span></div>'
        + (it.good ? '<div style="font-size:12.5px;color:#4E5968;line-height:1.55;margin-top:2px;">' + esc(it.good) + '</div>' : '') + '</div>'
        + '</div>';
    }).join('');
    return card('<div style="font-size:15.5px;font-weight:800;color:#3182F6;margin-bottom:4px;">' + (title || '잘 준비되어 있으세요! 👏') + '</div>' + rows, 'background:#F5F9FF;');
  }
  function bannerAllGood(text) {
    return '<div style="margin-top:14px;background:#E8F3FF;border-radius:16px;padding:18px 18px;text-align:center;font-size:16px;font-weight:800;color:#1D5FD0;line-height:1.5;">' + esc(text) + '</div>';
  }
  function footerSources(list, extraNote) {
    return '<div style="padding:12px 4px 0;font-size:10.5px;color:#94A3B8;line-height:1.65;">'
      + (list || []).map(function (t) { return '· 출처: ' + esc(t); }).join('<br>')
      + '<br>※ ' + (extraNote ? esc(extraNote) + ' ' : '') + esc(IMG_DISCLAIMER)
      + '</div>';
  }
  // 요약 한 줄 (작업 목록 설명용): 일반암 과잉 · 유사암 부족 · 고액암 과잉
  function statusLine(items) {
    return items.map(function (it) { return it.name + ' ' + statusMeta(it.status).label; }).join(' · ');
  }

    // 생활비 환산 카드 (암 '일반암'이 부족/미가입일 때만 사용) — 단계 눈금 버전
  // stages[].months 는 '구간 길이'이고, 누적 끝 시점은 함수 안에서 계산해요.
  function livingCalcCard(sum, mainName, cfg) {
    var living = getLivingCost();
    var base = cfg.stages && cfg.stages.length ? cfg.stages
      : [{ months: cfg.targetMonths, label: cfg.targetLabel }];
    var acc = 0;
    var stages = base.map(function (s) {
      acc += s.months;
      return { len: s.months, end: acc, label: s.label };
    });
    var total = acc;
    var months = living > 0 ? sum / living : 0;
    var covered = stages.filter(function (s) { return months >= s.end; }).length;
    var pct = Math.max(0, Math.min(100, Math.round(months / total * 100)));
    var color = (sum <= 0 || covered === 0) ? '#DC2626' : covered < stages.length ? '#D97706' : '#3182F6';

    // 판정 문구
    var verdict;
    if (sum <= 0) verdict = '미가입 — 진단 시 생활비 부담이 커질 수 있어요';
    else if (covered === 0) verdict = esc(stages[0].label) + ' 기간(' + monthsLabel(stages[0].end) + ')도 채우지 못해요';
    else if (covered < stages.length) verdict = esc(stages[covered - 1].label) + '(~' + monthsLabel(stages[covered - 1].end) + ')까지는 버티지만, ' + esc(stages[covered].label) + ' 구간에서 부족해요';
    else verdict = monthsLabel(total) + ' 동안의 생활비를 충당할 수 있는 수준이에요';

    // 막대: 중간 단계 끝마다 눈금
    var ticks = stages.slice(0, -1).map(function (s) {
      return '<div style="position:absolute;top:-4px;left:' + (s.end / total * 100) + '%;width:2px;height:20px;margin-left:-1px;background:#191F28;"></div>';
    }).join('');
    var bar = '<div style="position:relative;margin:14px 0 6px;">'
      + '<div style="height:12px;background:#EEF1F4;border-radius:6px;overflow:hidden;"><div style="height:12px;width:' + pct + '%;background:' + color + ';border-radius:6px;"></div></div>'
      + ticks + '</div>';

    // 눈금 라벨: 구간 너비 = 구간 길이 비율
    var labels = '<div style="display:flex;font-size:11.5px;line-height:1.45;color:#6B7684;">' + stages.map(function (s) {
      return '<div style="width:' + (s.len / total * 100) + '%;box-sizing:border-box;text-align:right;"><b style="color:#191F28;">' + monthsLabel(s.end) + '</b><br>' + esc(s.label) + '</div>';
    }).join('') + '</div>';

    // 단계별 필요 생활비(누적) vs 내 진단비
    var entry = livingEntryForAge(gState.age);
    var who = (living === entry.man && livingIsAgeSpecific(entry)) ? entry.label + ' 가구 평균' : '월 생활비';
    var rows = stages.map(function (s) {
      var need = s.end * living, gap = need - sum, ok = gap <= 0;
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-top:1px solid #EDF0F3;font-size:12.5px;">'
        + '<div style="color:#191F28;font-weight:800;">~' + monthsLabel(s.end) + ' · ' + esc(s.label) + '<div style="font-weight:600;color:#6B7684;font-size:11.5px;">누적 필요 생활비 ' + fmtMan(need) + '</div></div>'
        + '<div style="font-weight:800;color:' + (ok ? '#3182F6' : '#DC2626') + ';">' + (ok ? '충당 가능' : fmtMan(gap) + ' 부족') + '</div></div>';
    }).join('');

    return card(cardTitle('🧮 ' + esc(gState.customerName) + '님 ' + esc(mainName) + ' 진단비를 생활비로 환산하면', esc(cfg.scenario))
      + '<div style="text-align:center;margin:14px 0 4px;"><div style="font-size:12.5px;color:#6B7684;">현재 진단비로 버틸 수 있는 기간</div>'
      + '<div style="font-size:34px;font-weight:800;color:' + color + ';letter-spacing:-1px;margin-top:2px;">' + (sum > 0 ? '약 ' + monthsLabel(months) : '0개월') + '</div></div>'
      + bar + labels
      + '<div style="font-size:12.5px;color:#334155;line-height:1.7;margin-top:12px;background:#F8FAFC;border-radius:12px;padding:10px 14px;">'
      + fmtMan(sum) + ' ÷ ' + esc(who) + ' ' + fmtMan(living) + ' = <b>약 ' + monthsLabel(months) + '</b></div>'
      + '<div style="margin-top:6px;">' + rows + '</div>'
      + '<div style="text-align:center;margin-top:12px;"><span style="display:inline-block;background:#F8FAFC;color:' + color + ';font-weight:800;font-size:14px;border-radius:14px;padding:9px 18px;line-height:1.5;">' + verdict + '</span></div>'
      + '<div style="font-size:10.5px;color:#A0AAB5;margin-top:10px;">출처: ' + esc(livingSrcFor(living)) + '</div>');
  }

    // 남성용: 구멍 난 칸 보드 + 먼저 채울 한 칸 + 보강 카드
  function buildMaleGapBoardHTML(items) {
    var hasAny = items.some(function (it) { return it.sum > 0; });
    var boxes = items.map(function (it) {
      var need = isNeed(it.status);
      var bg = it.status === 'unregistered' ? '#FFF5F5' : it.status === 'low' ? '#FFFAEB' : '#EFF6FF';
      var bd = it.status === 'unregistered' ? '1.5px solid #F04452' : it.status === 'low' ? '1.5px solid #F79009' : '1.5px solid #3182F6';
      var big = it.sum > 0 ? fmtMan(it.sum) : '비어 있음';
      var col = it.status === 'unregistered' ? '#DC2626' : it.status === 'low' ? '#B54708' : '#1D5FD0';
      return '<div style="width:32%;box-sizing:border-box;background:' + bg + ';border:' + bd + ';border-radius:14px;padding:16px 6px;text-align:center;">'
        + '<div style="font-size:13px;font-weight:800;color:#4E5968;">' + esc(it.name) + '</div>'
        + '<div style="font-size:' + (it.sum > 0 ? '16' : '15') + 'px;font-weight:800;color:' + col + ';margin:8px 0;letter-spacing:-0.3px;">' + big + '</div>'
        + pill(it.status) + '</div>';
    }).join('');

    var pick = null;
    items.forEach(function (it) { if (!pick && isNeed(it.status)) pick = it; });

    var board = card(cardTitle(hasAny ? '🕳️ 지금 암보험, 이 칸이 비어 있어요' : '🕳️ 암 진단비, 세 칸이 모두 비어 있어요',
        hasAny ? '가입한 건 그대로 유지하고, 빈 칸만 채우면 돼요.' : '일반암 · 유사암 · 고액암 세 칸을 확인해 보세요.')
      + '<div style="display:flex;justify-content:space-between;margin-top:14px;">' + boxes + '</div>');

    var needList = items.filter(function (it) { return isNeed(it.status); });
    if (needList.length) {
      var orderRows = needList.map(function (it, i) {
        var gapTxt = (it.rec !== undefined && it.sum < it.rec)
          ? '권장 ' + fmtMan(it.rec) + ' 대비 <b style="color:#DC2626;">' + fmtMan(it.rec - it.sum) + ' 부족</b>'
          : (it.sum > 0 ? '' : '아직 준비되어 있지 않아요');
        return '<div style="display:flex;align-items:flex-start;padding:9px 0;' + (i ? 'border-top:1px solid #EDF0F3;' : '') + '">'
          + '<div style="flex:none;width:24px;height:24px;border-radius:50%;background:' + (i === 0 ? '#3182F6' : '#B0B8C1') + ';color:#fff;font-size:12px;font-weight:800;text-align:center;line-height:24px;margin-right:10px;">' + (i + 1) + '</div>'
          + '<div style="flex:1;"><div style="font-size:' + (i === 0 ? '16' : '14') + 'px;font-weight:800;color:#191F28;">' + esc(it.name) + ' 진단비'
          + (i === 0 ? ' <span style="font-size:11px;font-weight:800;color:#3182F6;background:#EFF6FF;border-radius:8px;padding:2px 8px;margin-left:4px;">먼저</span>' : '') + '</div>'
          + (gapTxt ? '<div style="font-size:12.5px;color:#4E5968;margin-top:3px;">' + gapTxt + '</div>' : '') + '</div></div>';
      }).join('');
      board += card('<div style="font-size:13px;font-weight:800;color:#6B7684;">먼저 챙길 순서</div>'
        + '<div style="margin-top:8px;">' + orderRows + '</div>'
        + '<div style="font-size:11.5px;color:#8B95A1;margin-top:8px;">한 번에 채우기 어렵다면 순서대로 나눠서 준비할 수 있어요.</div>', 'background:#F8FAFC;');
    }

    if (!hasAny) {
      var bud = budgetRowForAge(gState.age || 40);
      board += card(cardTitle('⏳ 나중에 가입하려면, 조건이 달라질 수 있어요',
          '건강 상태가 달라지면 일반심사 가입이 어려워지거나 보험료가 높아질 수 있어요.')
        + '<div style="display:flex;justify-content:space-between;margin-top:12px;">'
        + '<div style="width:49%;box-sizing:border-box;text-align:center;background:#EFF6FF;border-radius:12px;padding:12px 6px;"><div style="font-size:12px;font-weight:800;color:#1D5FD0;">건강할 때 · 표준체</div><div style="font-size:15px;font-weight:800;color:#1D5FD0;margin-top:4px;">월 ' + rangeTxt(bud.std[0], bud.std[1]) + '</div></div>'
        + '<div style="width:49%;box-sizing:border-box;text-align:center;background:#FFF7E8;border-radius:12px;padding:12px 6px;"><div style="font-size:12px;font-weight:800;color:#B45309;">병력 생긴 뒤 · 간편심사체</div><div style="font-size:15px;font-weight:800;color:#B45309;margin-top:4px;">월 ' + rangeTxt(bud.simple[0], bud.simple[1]) + '</div></div></div>'
        + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:10px;">' + bud.label + ' 월 보험료 예산 참고 범위(실손 제외)이며, 실제 보험료와 가입 가능 여부는 상품과 건강 상태에 따라 달라요.</div>');
    }

    // ── 보강 ①: 기존 보장 vs 이번에 비어 있는 칸 ──
    var have = items.filter(function (it) { return !isNeed(it.status); });
    var empty = items.filter(function (it) { return isNeed(it.status); });
    if (have.length && empty.length) {
      board += card(cardTitle('🧩 이미 있는 것 / 비어 있는 것', '있는 칸은 그대로 두고, 빈 칸만 보면 돼요.')
        + '<div style="display:flex;justify-content:space-between;margin-top:12px;">'
        + '<div style="width:49%;box-sizing:border-box;background:#EFF6FF;border-radius:12px;padding:12px 10px;">'
        +   '<div style="font-size:12px;font-weight:800;color:#1D5FD0;">✅ 이미 있어요</div>'
        +   have.map(function (it) { return '<div style="font-size:13px;font-weight:700;color:#191F28;margin-top:6px;">' + esc(it.name) + ' ' + fmtMan(it.sum) + '</div>'; }).join('') + '</div>'
        + '<div style="width:49%;box-sizing:border-box;background:#FFF5F5;border:2px dashed #F04452;border-radius:12px;padding:10px 8px;">'
        +   '<div style="font-size:12px;font-weight:800;color:#DC2626;">🕳️ 비어 있어요</div>'
        +   empty.map(function (it) { return '<div style="font-size:13px;font-weight:700;color:#191F28;margin-top:6px;">' + esc(it.name) + '</div>'; }).join('') + '</div>'
        + '</div>');
    }

        // ── 보강 ②: 성별별 다빈도 암 (이름만, 성별 미확인이면 생략) ──
    var commonList = gState.gender === 'M' ? MALE_COMMON_CANCERS
                  : gState.gender === 'F' ? FEMALE_COMMON_CANCERS : null;
    if (commonList) {
      board += card('<div style="font-size:13px;font-weight:800;color:#6B7684;">' + (gState.gender === 'M' ? '남성' : '여성') + '에게 자주 이야기되는 암</div>'
        + '<div style="margin-top:10px;">' + commonList.map(function (n) {
            return '<span style="display:inline-block;background:#F2F4F6;color:#334155;font-weight:800;font-size:13px;border-radius:12px;padding:6px 13px;margin:0 6px 6px 0;">' + esc(n) + '</span>';
          }).join('') + '</div>'
        + '<div style="font-size:11px;color:#8B95A1;margin-top:4px;">어떤 암이 어느 진단비에 해당하는지는 상품 약관에 따라 달라요. · 출처: ' + esc(MALE_COMMON_SRC) + '</div>');
    }

    // ── 보강 ③: 나이에 따라 달라지는 조건 (상령일 후 연령대가 바뀔 때만) ──
var curBud = budgetRowForAge(gState.age || 40);
var nextBud = budgetRowForAge((gState.age || 40) + 1);
if (nextBud !== curBud) {
  board += card(cardTitle('📅 곧 보험나이가 ' + ((gState.age || 40) + 1) + '세가 돼요',
      (exState.sangryeongDate ? '다음 상령일(' + esc(exState.sangryeongDate) + ')부터 ' : '') + '연령대가 ' + curBud.label + '에서 ' + nextBud.label + '로 바뀌어, 같은 보장도 보험료가 높아질 수 있어요.')
    + '<div style="display:flex;justify-content:space-between;margin-top:12px;">'
    + '<div style="width:49%;box-sizing:border-box;text-align:center;background:#EFF6FF;border-radius:12px;padding:12px 6px;"><div style="font-size:12px;font-weight:800;color:#1D5FD0;">지금 · ' + curBud.label + '</div><div style="font-size:15px;font-weight:800;color:#1D5FD0;margin-top:4px;">월 ' + rangeTxt(curBud.std[0], curBud.std[1]) + '</div></div>'
    + '<div style="width:49%;box-sizing:border-box;text-align:center;background:#FFF7E8;border-radius:12px;padding:12px 6px;"><div style="font-size:12px;font-weight:800;color:#B45309;">상령일 이후 · ' + nextBud.label + '</div><div style="font-size:15px;font-weight:800;color:#B45309;margin-top:4px;">월 ' + rangeTxt(nextBud.std[0], nextBud.std[1]) + '</div></div></div>'
    + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:10px;">표준체 월 보험료 예산 참고 범위(실손 제외)이며 공식 통계나 보험사 요율이 아니에요. 실제 보험료는 상품과 건강 상태에 따라 달라요.</div>');
}

    // ── 보강 ④: 최소 기준선 (값이 있는 칸만) ──
    var minRows = items.filter(function (it) {
      var m = MIN_CANCER_MAN[it.name];
      return isNeed(it.status) && m && it.sum < m;
    });
    if (minRows.length) {
      board += card(cardTitle('🎯 구멍만 메우는 최소 기준', '풀옵션이 아니라, 비어 있는 칸을 최소한으로 채우는 기준이에요.')
        + minRows.map(function (it) {
            var m = MIN_CANCER_MAN[it.name];
            return '<div style="display:flex;justify-content:space-between;padding:9px 0;border-top:1px solid #EDF0F3;font-size:13.5px;font-weight:700;color:#191F28;">'
              + '<span>' + esc(it.name) + '</span><span>' + (it.sum > 0 ? fmtMan(it.sum) : '미가입') + ' → <b style="color:#3182F6;">' + fmtMan(m) + '</b></span></div>';
          }).join('')
        + '<div style="font-size:11px;color:#8B95A1;margin-top:8px;">권장 기준(일반암 ' + fmtMan(RECOMMEND['일반암진단']) + ')은 이보다 높을 수 있어요.</div>', 'background:#F8FAFC;');
    }

    // ── 한 줄 정리 ──
    if (pick) {
      board += '<div style="margin-top:14px;background:#E8F3FF;border-radius:16px;padding:16px;text-align:center;font-size:15px;font-weight:800;color:#1D5FD0;line-height:1.5;">'
       + (hasAny ? '지금 가입한 보험의, ' : '') + esc(pick.name) + ' 부분부터 먼저 살펴봐요.</div>';
    }

    return board;
  }
  
  // ───────────────────────── 암 ─────────────────────────
    function buildCancerImageHTML() {
    var cfg = RISK_CFG.cancer, name = gState.customerName;
    var items = cancerItems();
    var g = items[0], s = items[1], h = items[2];
    var anyNeed = items.some(function (it) { return isNeed(it.status); });
    var body = '';

    if (anyNeed) {
      body += buildMaleGapBoardHTML(items);   // 남·여 공통
      // 고액암 카드: 먼저 채울 칸이 고액암일 때만
      if (isNeed(h.status) && !isNeed(g.status) && !isNeed(s.status)) {
        body += card(cardTitle('💎 고액암, 치료비 부담이 큰 암에 대한 대비', esc(RARE_NOTE))
          + RARE_POINTS.map(costPoint).join(''));
      }
    } else {
      body += summaryCard('', items, 3)
        + bannerAllGood('암 진단비, 정말 잘 준비되어 있으세요! 👏')
        + goodCard(items, '항목별로 이렇게 대비되어 있어요');
    }

    return imgWrap(imgHeader(cfg.icon, '암 진단비,<br>얼마나 준비됐을까요?', '일반암 · 유사암 · 고액암 현황을 한눈에 확인해요')
      + body
      + footerSources(cfg.sources, '유사암·고액암의 분류와 지급 범위는 상품 약관에 따라 다릅니다.'));
    }

        



  // ───────────────── 암 — 생활비 & 치료비 (별도 이미지) ─────────────────
  function cancerItems() {
    return RISK_CFG.cancer.rows.map(function (d) {
      var s = rowState(d[0]);
      return { name: d[1], good: d[2], sum: s.sum, status: s.status, rec: s.rec };
    });
  }

  // 일반암 부족/미가입 → 통계 + 생활비 환산
  function cancerLivingBlockHTML(items) {
    var cfg = RISK_CFG.cancer, g = items[0];
    if (!isNeed(g.status)) return '';
      return cancerIncomeCardHTML(cfg, gState.gender)
      + livingCalcCard(g.sum, g.name, cfg);
  }

   // 일반암 + 성별별 치료비 항목 (요약 카드·이미지 대상 판단에 사용)
  function cancerCostSummaryItems(gender) {
    var items = cancerItems(), cc = CANCER_COST_CFG;
    var out = [{ name: '일반암', good: items[0].good, sum: items[0].sum, status: items[0].status }];
    if (gender !== 'M') {
      var f = rowState(cc.female.label);
      out.push({ name: cc.female.short, good: cc.female.good, sum: f.sum, status: f.status });
    }
    if (gender !== 'F') cc.male.items.forEach(function (it) {
      if (gender !== 'M' && it.label === cc.female.label) return;   // 성별 미확인: 표적항암은 여성 쪽에서만
      var s = rowState(it.label);
      out.push({ name: it.short, good: it.good, sum: s.sum, status: s.status });
    });
    return out;
  }

  function costPoint(p) {
    return '<div style="display:flex;align-items:flex-start;margin-top:12px;background:#F8FAFC;border-radius:14px;padding:12px 14px;">'
      + '<div style="flex:none;width:30px;font-size:20px;">' + p.icon + '</div>'
      + '<div style="flex:1;"><div style="font-size:13.5px;font-weight:800;color:#191F28;">' + esc(p.title) + '</div>'
      + '<div style="font-size:12.5px;color:#4E5968;line-height:1.6;margin-top:3px;">' + esc(p.desc) + '</div></div></div>';
  }

  // 여성: 유방암 · 표적항암 치료비
  function cancerFemaleCostCard() {
    var c = CANCER_COST_CFG.female, s = rowState(c.label);
    if (!isNeed(s.status)) return '';
    var cost = c.yearCostMan, pct = Math.min(100, Math.round(s.sum / cost * 100));
    var enough = s.sum >= cost, color = enough ? '#3182F6' : '#F04452';
    var compare = '<div style="margin-top:14px;">'
      + '<div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:#4E5968;"><span>내 표적항암약물허가치료비</span><span>' + (s.sum > 0 ? fmtMan(s.sum) : '미가입') + '</span></div>'
      + '<div style="height:14px;background:#EEF1F4;border-radius:7px;overflow:hidden;margin:6px 0 10px;"><div style="height:14px;width:' + (s.sum > 0 ? Math.max(3, pct) : 0) + '%;background:' + color + ';border-radius:7px;"></div></div>'
      + '<div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:#4E5968;"><span>표적치료 1년 약값 (건강보험 미적용 시)</span><span>수천만원 (예: ' + fmtMan(cost) + ')</span></div>'
      + '<div style="height:14px;background:#EEF1F4;border-radius:7px;overflow:hidden;margin:6px 0 8px;"><div style="height:14px;width:100%;background:#B0B8C1;border-radius:7px;"></div></div>'
      + '<div style="font-size:12.5px;color:#4E5968;">' + (enough ? '1년 치료비 예시는 충당할 수 있어요.' : '예시 기준 <b style="color:#DC2626;">' + fmtMan(cost - s.sum) + ' 부족</b>해요.') + '</div></div>';
    var line = function (name, note, w1, w2) {
      return '<div style="margin-top:10px;"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:800;color:#191F28;"><span>' + name + '</span><span style="color:#6B7684;font-weight:600;">' + note + '</span></div>'
        + '<div style="height:10px;background:#EEF1F4;border-radius:5px;overflow:hidden;margin-top:5px;display:flex;">'
        + '<div style="width:' + w1 + '%;background:#3182F6;"></div>' + (w2 ? '<div style="width:' + w2 + '%;background:#BAD7FB;"></div>' : '') + '</div></div>';
    };
    var timeline = '<div style="margin-top:16px;font-size:13px;font-weight:800;color:#191F28;">치료는 이렇게 이어져요</div>'
      + line('표적치료 (HER2 양성)', '약 1년', 10, 0)
      + line('호르몬 치료 (호르몬 수용체 양성)', '5~10년', 50, 50)
      + '<div style="font-size:11.5px;color:#6B7684;line-height:1.6;margin-top:8px;">수술·항암·방사선 이후에도 치료와 관리가 5년 이상 이어지는 경우가 많아요. 병기와 유방암 종류에 따라 달라요.</div>';
    return card(cardTitle('🎀 여성 암 1위 유방암,<br>표적항암 치료비는 얼마나 들까요?', '일반암 진단비와 별개로, 치료에 쓰는 약값을 따로 대비해 두면 좋아요.')
      + statTiles(c.tiles) + compare + c.points.map(costPoint).join('') + timeline);
  }

  // 남성: 전립선암 · 방사선 치료비
  function cancerMaleCostCard() {
    var c = CANCER_COST_CFG.male;
    var rows = c.items.map(function (it) {
      var s = rowState(it.label);
      if (!isNeed(s.status)) return '';
      if (gState.gender !== 'M' && it.label === CANCER_COST_CFG.female.label) return '';   // 성별 미확인: 표적항암은 여성 카드에서만
      var top = it.costMan ? it.costMan[1] : 0;
      var pct = top ? Math.min(100, Math.round(s.sum / top * 100)) : 0;
      var color = top ? (s.sum >= top ? '#3182F6' : '#F04452') : statusMeta(s.status).color;
      var gap = top ? (s.sum >= top ? '치료비를 충당할 수 있어요.' : fmtMan(top) + ' 기준 <b style="color:#DC2626;">' + fmtMan(top - s.sum) + ' 부족</b>해요.') : '';
      return '<div style="margin-top:14px;padding-top:12px;border-top:1px solid #EDF0F3;">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;"><div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(it.name) + '</div><div>' + pill(s.status) + '</div></div>'
        + '<div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:#4E5968;margin-top:8px;"><span>내 가입금액 ' + (s.sum > 0 ? fmtMan(s.sum) : '미가입') + '</span><span>' + (it.costText ? '치료비 ' + esc(it.costText) : '') + '</span></div>'
        + (top ? '<div style="height:12px;background:#EEF1F4;border-radius:6px;overflow:hidden;margin:6px 0;"><div style="height:12px;width:' + (s.sum > 0 ? Math.max(3, pct) : 0) + '%;background:' + color + ';border-radius:6px;"></div></div>' : '')
        + (gap ? '<div style="font-size:12.5px;color:#4E5968;">' + gap + '</div>' : '')
        + '<div style="font-size:11.5px;color:#6B7684;line-height:1.6;margin-top:4px;">' + esc(it.note) + '</div></div>';
    }).join('');
    if (!rows) return '';
    return card(cardTitle('🎯 남성 암 1위 전립선암,<br>치료 선택지가 넓어지고 있어요', '치료 방법이 다양해진 만큼, 건강보험 밖에서 드는 비용도 함께 고려해 두면 좋아요.')
      + statTiles(c.tiles) + rows
      + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:12px;">치료비는 병원·암종·치료 횟수에 따라 달라요. 보도 기준 참고 금액이에요.</div>');
  }

  function cancerTreatBlockHTML(gender) {
    return (gender !== 'M' ? cancerFemaleCostCard() : '') + (gender !== 'F' ? cancerMaleCostCard() : '');
  }

  // 생활비 이미지 상단: 일반암·유사암·고액암 빈 칸 보드 (부족/미가입이 없으면 기존 요약 카드)
  function cancerGapBoxesCardHTML(items) {
    var anyNeed = items.some(function (it) { return isNeed(it.status); });
    if (!anyNeed) return summaryCard('', items, 3);
    var hasAny = items.some(function (it) { return it.sum > 0; });
    var boxes = items.map(function (it) {
      var need = isNeed(it.status);
      var bg = it.status === 'unregistered' ? '#FFF5F5' : it.status === 'low' ? '#FFFAEB' : '#EFF6FF';
      var bd = it.status === 'unregistered' ? '1.5px solid #F04452' : it.status === 'low' ? '1.5px solid #F79009' : '1.5px solid #3182F6';
      var big = it.sum > 0 ? fmtMan(it.sum) : '비어 있음';
      var col = it.status === 'unregistered' ? '#DC2626' : it.status === 'low' ? '#B54708' : '#1D5FD0';
      return '<div style="width:32%;box-sizing:border-box;background:' + bg + ';border:' + bd + ';border-radius:14px;padding:16px 6px;text-align:center;">'
        + '<div style="font-size:13px;font-weight:800;color:#4E5968;">' + esc(it.name) + '</div>'
        + '<div style="font-size:' + (it.sum > 0 ? '16' : '15') + 'px;font-weight:800;color:' + col + ';margin:8px 0;letter-spacing:-0.3px;">' + big + '</div>'
        + pill(it.status) + '</div>';
    }).join('');
    return card(cardTitle(hasAny ? '🕳️ 지금 암보험, 이 칸이 비어 있어요' : '🕳️ 암 진단비, 세 칸이 모두 비어 있어요',
        hasAny ? '가입한 건 그대로 유지하고, 빈 칸만 채우면 돼요.' : '일반암 · 유사암 · 고액암 세 칸을 확인해 보세요.')
      + '<div style="display:flex;justify-content:space-between;margin-top:14px;">' + boxes + '</div>');
  }

  function buildCancerCostImageHTML() {
    var cfg = RISK_CFG.cancer, name = gState.customerName;
    var items = cancerItems();
    var body = cancerLivingBlockHTML(items);
    if (!items.some(function (it) { return isNeed(it.status); })) body += bannerAllGood('암 진단비, 정말 잘 준비되어 있으세요! 👏');
    var goods = items.filter(function (it) { return !isNeed(it.status); });
    body += goodCard(goods, '이 부분은 잘 준비되어 있어요 ✅');
    return imgWrap(imgHeader('🎗️', '암에 걸리면 생활비는<br>얼마나 필요할까요?', '일반암 · 유사암 · 고액암 현황과 소득 공백을 점검해요')
      + cancerGapBoxesCardHTML(items) + body
      + footerSources(cfg.sources, '유사암·고액암의 분류와 지급 범위는 상품 약관에 따라 다릅니다.'));
  }

    // 남성 암 치료비 (별도 이미지): 전립선암 치료 선택지 카드
  function maleCostItems() {
    return CANCER_COST_CFG.male.items.map(function (it) {
      var s = rowState(it.label);
      return { name: it.short, good: it.good, sum: s.sum, status: s.status };
    });
  }
  function buildMaleCostImageHTML() {
    var cc = CANCER_COST_CFG, name = gState.customerName;
    var items = maleCostItems();
    var body = cancerMaleCostCard();
    var goods = items.filter(function (it) { return !isNeed(it.status); });
    if (!items.some(function (it) { return isNeed(it.status); })) body += bannerAllGood('치료비 대비, 잘 준비되어 있으세요! 👏');
    body += goodCard(goods, '이 부분은 잘 준비되어 있어요 ✅');
    return imgWrap(imgHeader('🎯', '남성 암 1위 전립선암,<br>치료 선택지가 넓어지고 있어요.', '전립선암 치료 선택지와 비급여 비용을 점검해요')
      + summaryCard('', items, 3) + body
      + footerSources(cc.male.sources, '치료비는 보도 기준 참고 금액이며, 보장 범위와 지급 조건은 상품 약관에 따라 다릅니다.'));
  }

  // 여러 표기 중 가입된 것(가장 큰 금액)을 우선해서 상태 조회
  function rowStateAny(labels) {
    var best = null;
    labels.forEach(function (lb) {
      var s = rowState(lb);
      if (s.exists && (!best || s.sum > best.sum)) best = s;
    });
    return best || rowState(labels[0]);
  }

  // ───────── 암 치료 단계별 담보 (별도 이미지) ─────────
  var CANCER_STAGES = [
    { title: '수술', short: '수술', desc: '수술이 필요할 때',
      items: [{ name: '암 수술비', labels: ['암수술', '암 수술비'] }, { name: '로봇 수술비', labels: ['로봇암 수술비'] }] },
    { title: '항암 · 방사선 치료', short: '항암·방사선', desc: '수술 전후 항암·방사선 치료를 받을 때',
      items: [{ name: '항암방사선·약물치료비', labels: ['항암방사선·약물치료비'] }, { name: '세기조절방사선치료비', labels: ['세기조절방사선치료비'] }] },
    { title: '표적항암 치료', short: '표적항암', desc: '표적항암제 치료를 이어갈 때',
      items: [{ name: '표적항암약물허가치료비', labels: ['표적항암약물허가치료비'] }] },
    { title: '치료 기간 생활', short: '생활비', desc: '치료와 회복 동안 소득이 줄어들 때',
      items: [{ name: '일반암 진단비', labels: ['일반암진단'] }] },
  ];

  function cancerStageData() {
    return CANCER_STAGES.map(function (st) {
      var its = st.items.map(function (it) {
        var s = rowStateAny(it.labels);
        return { name: it.name, sum: s.sum, status: s.status, rec: s.rec };
      });
      return { title: st.title, short: st.short, desc: st.desc, items: its,
        needN: its.filter(function (x) { return isNeed(x.status); }).length };
    });
  }

  function buildCancerStageImageHTML() {
    var name = gState.customerName, stages = cancerStageData();
    var needStages = stages.filter(function (s) { return s.needN > 0; });

    var overview = stages.map(function (s, i) {
      var need = s.needN > 0;
      var c = need ? '#F04452' : '#3182F6', bg = need ? '#FFF5F5' : '#EFF6FF';
      var bd = need ? '2px dashed #F04452' : '2px solid #BAD7FB';
      return '<div style="width:24%;box-sizing:border-box;background:' + bg + ';border:' + bd + ';border-radius:14px;padding:12px 4px;text-align:center;">'
        + '<div style="width:24px;height:24px;border-radius:50%;background:' + c + ';color:#fff;font-size:12px;font-weight:800;line-height:24px;margin:0 auto 6px;">' + (i + 1) + '</div>'
        + '<div style="font-size:12.5px;font-weight:800;color:#191F28;">' + esc(s.short) + '</div>'
        + '<div style="font-size:11.5px;font-weight:800;color:' + c + ';margin-top:4px;">' + (need ? '점검 필요' : '준비됨') + '</div></div>';
    }).join('');
    var body = card(cardTitle('🧭 치료 단계별로, 어떤 담보가 쓰일까요?',
        needStages.length ? '4단계 중 <b style="color:#DC2626;">' + needStages.length + '단계</b>에서 점검이 필요해요.' : '4단계 모두 대비되어 있어요.')
      + '<div style="display:flex;justify-content:space-between;margin-top:14px;">' + overview + '</div>');

    var detail = stages.map(function (s, i) {
      var need = s.needN > 0, c = need ? '#F04452' : '#3182F6';
      var lines = s.items.map(function (it) {
        var gap = (isNeed(it.status) && it.rec !== undefined && it.sum < it.rec)
          ? '<div style="font-size:11.5px;color:#DC2626;font-weight:700;margin-top:3px;">권장 ' + fmtMan(it.rec) + ' 대비 ' + fmtMan(it.rec - it.sum) + ' 부족</div>' : '';
        return '<div style="margin-top:9px;background:#F8FAFC;border-radius:12px;padding:10px 12px;">'
          + '<div style="display:flex;justify-content:space-between;align-items:center;">'
          +   '<span style="font-size:13px;font-weight:800;color:#191F28;">' + esc(it.name) + '</span>' + pill(it.status) + '</div>'
          + '<div style="font-size:12.5px;color:#4E5968;font-weight:700;margin-top:4px;">' + (it.sum > 0 ? fmtMan(it.sum) : '미가입') + '</div>' + gap + '</div>';
      }).join('');
      return '<div style="display:flex;margin-top:' + (i ? 14 : 12) + 'px;">'
        + '<div style="flex:none;width:26px;display:flex;flex-direction:column;align-items:center;">'
        +   '<div style="width:24px;height:24px;border-radius:50%;background:' + c + ';color:#fff;font-size:12px;font-weight:800;text-align:center;line-height:24px;">' + (i + 1) + '</div>'
        +   (i < stages.length - 1 ? '<div style="flex:1;width:2px;background:#E5E8EB;margin-top:4px;"></div>' : '') + '</div>'
        + '<div style="flex:1;margin-left:12px;"><div style="font-size:14.5px;font-weight:800;color:#191F28;">' + esc(s.title) + '</div>'
        + '<div style="font-size:12px;color:#6B7684;margin-top:2px;">' + esc(s.desc) + '</div>' + lines + '</div></div>';
    }).join('');
    body += card(detail);

    if (needStages.length) {
      body += '<div style="margin-top:14px;background:#E8F3FF;border-radius:16px;padding:16px;text-align:center;font-size:14.5px;font-weight:800;color:#1D5FD0;line-height:1.5;">'
        + esc(needStages[0].title) + ' 단계부터 먼저 살펴봐요.</div>';
    } else {
      body += bannerAllGood('치료 단계마다 담보가 잘 준비되어 있으세요! 👏');
    }

    return imgWrap(imgHeader('🧭', '치료 단계마다<br>어떤 보장이 쓰일까요?', '수술부터 회복까지, 단계마다 쓰이는 담보를 점검해요')
      + body
      + '<div style="padding:12px 4px 0;font-size:10.5px;color:#94A3B8;line-height:1.65;">※ 치료 순서와 방법은 병기·암종·병원에 따라 달라요. 담보별 지급 조건은 상품 약관을 확인해 주세요. ' + esc(IMG_DISCLAIMER) + '</div>');
  }

  // 치료 단계별 담보 점검 카드 (고객 가입 데이터만 사용, 새 통계 없음)
  function femaleStageCardHTML() {
    var stages = [
      { title: '수술', desc: '수술이 필요할 때',
        items: [{ name: '암 수술비', labels: ['암수술', '암 수술비'] }, { name: '로봇 수술비', labels: ['로봇암 수술비'] }] },
      { title: '항암 · 방사선 치료', desc: '수술 전후 항암·방사선 치료를 받을 때',
        items: [{ name: '항암방사선·약물치료비', labels: ['항암방사선·약물치료비'] }, { name: '세기조절방사선치료비', labels: ['세기조절방사선치료비'] }] },
      { title: '표적항암 치료', desc: '표적항암제 치료를 이어갈 때',
        items: [{ name: '표적항암약물허가치료비', labels: ['표적항암약물허가치료비'] }] },
      { title: '치료 기간 생활', desc: '치료와 회복 동안 소득이 줄어들 때',
        items: [{ name: '일반암 진단비', labels: ['일반암진단'] }] },
    ];
    var rows = stages.map(function (st, i) {
      var lines = st.items.map(function (it) {
        var s = rowStateAny(it.labels);
        return '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:7px;">'
          + '<span style="font-size:12.5px;font-weight:700;color:#334155;">' + esc(it.name) + '</span>'
          + '<span style="font-size:12px;color:#4E5968;font-weight:700;">' + (s.sum > 0 ? fmtMan(s.sum) : '미가입') + ' ' + pill(s.status) + '</span></div>';
      }).join('');
      return '<div style="display:flex;align-items:flex-start;padding:12px 0;' + (i ? 'border-top:1px solid #EDF0F3;' : '') + '">'
        + '<div style="flex:none;width:24px;height:24px;border-radius:50%;background:#3182F6;color:#fff;font-size:12px;font-weight:800;text-align:center;line-height:24px;margin-right:10px;">' + (i + 1) + '</div>'
        + '<div style="flex:1;"><div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(st.title) + '</div>'
        + '<div style="font-size:12px;color:#6B7684;margin-top:2px;">' + esc(st.desc) + '</div>' + lines + '</div></div>';
    }).join('');
    return card(cardTitle('🧭 치료 단계별로, 어떤 담보가 쓰일까요?', '단계마다 쓰이는 담보를 내 가입 현황과 함께 점검해 봤어요.')
      + '<div style="margin-top:6px;">' + rows + '</div>'
      + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:8px;">치료 순서와 방법은 병기·암종·병원에 따라 달라요. 담보별 지급 조건은 상품 약관을 확인해 주세요.</div>');
  }

  // 여성 암 치료비 (별도 이미지): 유방암 표적항암 카드
  function femaleCostItems() {
    var c = CANCER_COST_CFG.female, s = rowState(c.label);
    var a = rowStateAny(['항암방사선·약물치료비']);
    var b = rowStateAny(['암수술', '암 수술비']);
    var r = rowStateAny(['로봇암 수술비']);
    return [
      { name: c.short, good: c.good, sum: s.sum, status: s.status },
      { name: '항암·약물', good: '항암방사선·약물 치료비를 대비할 수 있어요.', sum: a.sum, status: a.status },
      { name: '암 수술비', good: '암 수술 비용을 대비할 수 있어요.', sum: b.sum, status: b.status },
      { name: '로봇수술', good: '로봇 수술비를 대비할 수 있어요.', sum: r.sum, status: r.status },
    ];
  }
  function buildFemaleCostImageHTML() {
    var cc = CANCER_COST_CFG, name = gState.customerName;
    var items = femaleCostItems();
    var body = cancerFemaleCostCard();
    var goods = items.filter(function (it) { return !isNeed(it.status); });
    if (!items.some(function (it) { return isNeed(it.status); })) body += bannerAllGood('치료비 대비, 잘 준비되어 있으세요! 👏');
    body += goodCard(goods, '이 부분은 잘 준비되어 있어요 ✅');
    return imgWrap(imgHeader('🎀', '여성 암 1위 유방암,<br>치료비는 얼마나 들까요?', '유방암 표적항암 치료비를 점검해요')
      + summaryCard('', items, 4) + body
      + footerSources(cc.female.sources, '치료비는 보도 기준 참고 금액이며, 보장 범위와 지급 조건은 상품 약관에 따라 다릅니다.'));
  }

  // 좁은 담보가 '적정'이어도, 더 넓은 담보가 부족/미가입이면 범위 공백 코멘트 대상으로 분리
  function scopeGapSplit(cfg, items) {
    var gap = [], plain = [];
    function ladderIdx(label) {
      var k = -1;
      cfg.ladder.forEach(function (L, i) { if (L.label === label) k = i; });
      return k;
    }
    items.forEach(function (it) {
      if (isNeed(it.status)) return;
      var note = cfg.scopeGap && cfg.scopeGap[it.label];
      var li = ladderIdx(it.label), wider = [];
      if (note && li >= 0) {
        items.forEach(function (o) {
          if (!isNeed(o.status)) return;
          var oi = ladderIdx(o.label);
          if (oi >= 0 && cfg.ladder[oi].w !== null && (cfg.ladder[li].w === null || oi < li)) wider.push(o);
        });
      }
      if (note && wider.length) gap.push({ it: it, note: note, wider: wider });
      else plain.push(it);
    });
    return { gap: gap, plain: plain };
  }

  function scopeGapCard(cfg, gapList) {
    var rows = gapList.map(function (g) {
      var wn = g.wider.map(function (w) {
        return esc(w.name) + ' <span style="color:#DC2626;">' + statusMeta(w.status).label + '</span>';
      }).join(' · ');
      return '<div style="margin-top:12px;padding-top:12px;border-top:1px solid #FDE9C8;">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;">'
        +   '<div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(g.it.name) + ' <span style="font-weight:600;color:#6B7684;font-size:12.5px;">' + fmtMan(g.it.sum) + ' 가입</span></div>'
        +   '<div>' + pill('excess', '범위 확인') + '</div></div>'
        + '<div style="font-size:12.5px;color:#4E5968;line-height:1.65;margin-top:6px;background:#fff;border-radius:10px;padding:10px 12px;">' + esc(g.note) + '</div>'
        + '<div style="font-size:12px;font-weight:700;color:#B45309;margin-top:6px;">더 넓은 담보 상태 → ' + wn + '</div>'
        + '</div>';
    }).join('');
    return card('<div style="font-size:15.5px;font-weight:800;color:#B45309;">⚠️ 가입은 되어 있지만, 보장 범위에 빈틈이 있어요</div>'
      + '<div style="font-size:12.5px;color:#6B7684;margin-top:4px;line-height:1.55;">담보 이름에 따라 지급 대상이 달라서, 범위가 넓은 담보가 비어 있으면 그 사이 질환은 받지 못할 수 있어요.</div>'
      + rows
      + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:12px;">지급 여부는 상품 약관의 질병 분류 기준에 따라 달라질 수 있어요.</div>',
      'background:#FFFBF2;');
  }

  // ───────────────────── 뇌혈관 · 심장 ─────────────────────
    function buildDiseaseImageHTML(kind) {
    var cfg = RISK_CFG[kind], name = gState.customerName;
    var items = cfg.rows.map(function (d) {
      var s = rowState(d[0]);
      return { name: d[1], label: d[0], good: d[2], sum: s.sum, status: s.status, rec: s.rec };
    });
    var needs = items.filter(function (it) { return isNeed(it.status); });
    var goods = items.filter(function (it) { return !isNeed(it.status); });
    var body = '';

    

    // 2) ○○님은 어떻게 준비가 되어 있을까요? — 담보별 현재 상태 (부족·미가입이 있을 때만)
    if (needs.length) {
      var lad = cfg.ladder.map(function (L) {
        var st = rowState(L.label);
        var m = statusMeta(st.status);
        var pct = st.rec ? Math.min(100, Math.round(st.sum / st.rec * 100)) : (st.sum > 0 ? 100 : 0);
        var barColor = isNeed(st.status) ? '#F04452' : m.color;
        var gaugeTxt = st.rec ? '권장 ' + fmtMan(st.rec) + ' 대비 ' + pct + '%' : (st.sum > 0 ? '가입됨' : '미가입');
        return '<div style="margin-top:14px;padding-top:12px;border-top:1px solid #EDF0F3;">'
          + '<div style="display:flex;justify-content:space-between;align-items:center;">'
          +   '<div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(L.label.replace(/진단$/, ' 진단비').replace(/수술$/, ' 수술비')) + ' <span style="font-size:11px;font-weight:700;color:#6B7684;background:#F2F4F6;border-radius:8px;padding:2px 8px;margin-left:4px;">' + esc(L.range) + '</span></div>'
          +   '<div style="text-align:right;font-size:12px;color:#4E5968;font-weight:700;">' + (st.sum > 0 ? fmtMan(st.sum) : '미가입') + ' ' + pill(st.status) + '</div>'
          + '</div>'
          + '<div style="font-size:11px;font-weight:700;color:#8B95A1;margin-top:10px;">내 진단비 · ' + gaugeTxt + '</div>'
          + '<div style="height:8px;background:#EEF1F4;border-radius:4px;overflow:hidden;margin:4px 0 8px;"><div style="height:8px;width:' + (st.sum > 0 ? Math.max(3, pct) : 0) + '%;background:' + barColor + ';border-radius:4px;"></div></div>'
          + '<div style="font-size:12.5px;color:#4E5968;line-height:1.6;">' + esc(L.desc) + '</div>'
          + '</div>';
      }).join('');
      body += card(cardTitle('🔎 ' + esc(name) + '님은 어떻게 준비가 되어 있을까요?', esc(cfg.whySub)) + lad
        + '<div style="margin-top:14px;font-size:13px;font-weight:700;color:#1D5FD0;background:#EFF6FF;border-radius:12px;padding:12px 14px;line-height:1.6;">' + esc(cfg.closingNeed) + '</div>');
    }

    // 3) 질환별 환자 비율 + 치료비 (뇌혈관)
    if (cfg.patients && needs.length) {
      var base = cfg.patientsBase || cfg.patients[0].n;
      var prow = cfg.patients.map(function (p, i) {
        var pct = Math.round(p.n / base * 1000) / 10;
        var colors = ['#3182F6', '#6AA9F9', '#F04452'];
        var c = colors[i % colors.length];
        return '<div style="margin-top:12px;">'
          + '<div style="display:flex;justify-content:space-between;align-items:baseline;font-size:13px;font-weight:800;color:#191F28;"><span>' + esc(p.name) + '</span>'
          + '<span style="font-size:12.5px;color:#6B7684;font-weight:600;">' + p.n.toLocaleString('ko-KR') + '명' + (i > 0 ? ' · 뇌졸중 환자의 ' + pct + '%' : '') + '</span></div>'
          + '<div style="height:12px;background:#EEF1F4;border-radius:6px;overflow:hidden;margin-top:5px;"><div style="height:12px;width:' + Math.max(2, Math.min(100, pct)) + '%;background:' + c + ';border-radius:6px;"></div></div>'
          + (p.costMan ? '<div style="font-size:12px;color:#4E5968;margin-top:4px;">1인당 진료비 <b>' + fmtMan(p.costMan) + '</b></div>' : '')
          + '</div>';
      }).join('');
      body += card(cardTitle('🧑‍⚕️ ' + esc(cfg.patientsTitle), esc(cfg.patientsSub)) + prow
        + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:12px;">' + esc(cfg.patientsNote) + '</div>');
    }

    // 3-b) 질환 예시표 (협심증 · 급성심근경색) — cfg.matrix 가 있는 질환(심장)에서만 표시
    if (cfg.matrix && needs.length) {
      var mcols = cfg.matrixCols.map(function (lb) { return rowState(lb); });
      var mhead = '<div style="display:flex;align-items:flex-end;margin-top:14px;">'
        + '<div style="width:34%;"></div>'
        + cfg.matrixColNames.map(function (nm, ci) {
            return '<div style="width:33%;text-align:center;padding:0 4px;box-sizing:border-box;">'
              + '<div style="font-size:12.5px;font-weight:800;color:#191F28;line-height:1.4;">' + esc(nm) + '</div>'
              + '<div style="font-size:11.5px;color:#6B7684;margin:3px 0 5px;">' + (mcols[ci].sum > 0 ? fmtMan(mcols[ci].sum) : '미가입') + '</div>'
              + pill(mcols[ci].status) + '</div>';
          }).join('')
        + '</div>';
      var mrows = cfg.matrix.map(function (r) {
        var anyPay = false;
        var cells = r.pay.map(function (covers, ci) {
          var has = mcols[ci].sum > 0, bg, fg, txt;
          if (!covers)  { bg = '#F2F4F6'; fg = '#8B95A1'; txt = '대상 아님'; }
          else if (has) { bg = '#EFF6FF'; fg = '#1D5FD0'; txt = '✅ ' + fmtMan(mcols[ci].sum); anyPay = true; }
          else          { bg = '#FFF0F0'; fg = '#F04452'; txt = '미가입'; }
          return '<div style="width:33%;padding:0 4px;box-sizing:border-box;"><div style="background:' + bg + ';color:' + fg + ';font-weight:800;font-size:12.5px;border-radius:12px;padding:10px 0;text-align:center;">' + txt + '</div></div>';
        }).join('');
        return '<div style="margin-top:10px;padding-top:10px;border-top:1px solid #EDF0F3;">'
          + '<div style="display:flex;align-items:center;">'
          +   '<div style="width:34%;padding-right:6px;box-sizing:border-box;"><div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(r.name) + '</div>'
          +   '<div style="font-size:11px;color:#6B7684;line-height:1.5;margin-top:2px;">' + esc(r.desc) + '</div></div>'
          +   cells + '</div>'
          + (anyPay ? '' : '<div style="margin-top:8px;font-size:12.5px;font-weight:800;color:#DC2626;background:#FFF5F5;border-radius:10px;padding:8px 10px;line-height:1.55;">' + esc(name) + '님이 ' + esc(r.name) + '(으)로 진단받으면, 지금 보장으로는 받을 수 있는 진단비가 없을 수 있어요.</div>')
          + '</div>';
      }).join('');
      body += card(cardTitle('🫀 ' + esc(cfg.matrixTitle), esc(cfg.matrixSub)) + mhead + mrows
        + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:12px;">' + esc(cfg.matrixNote) + '</div>');
    }

    // 3-c) 환자 비중 이미지 + 상세 보기(보장범위 표)
    var ratioMap = {
      '뇌혈관질환 진단비': ['뇌혈관질환 환자 비중', '뇌출혈은 전체의 8.5%, 뇌졸중은 65.7%예요.', 'need-brain-ratio.jpg', 'need-brain-detail.png'],
      '심장질환 진단비': ['심장질환 환자 비중', '급성심근경색증은 전체의 7%, 허혈성 심장질환은 57.4%예요.', 'need-heart-ratio.jpg', 'need-heart-detail.png']
    };
    var ratio = ratioMap[cfg.title.replace(' 점검', '')];
    if (ratio && needs.length) {
      body += card(cardTitle('📊 ' + ratio[0], ratio[1])
        + '<img src="https://gaoninsu.vercel.app/icons/' + ratio[2] + '?v=581" alt="' + ratio[0] + '" style="width:100%;border-radius:12px;margin-top:12px;display:block;">'
        + '<details style="margin-top:12px;"><summary style="cursor:pointer;font-weight:800;color:#3182F6;font-size:14px;list-style:none;">상세 보기 ›</summary>'
        + '<img src="https://gaoninsu.vercel.app/icons/' + ratio[3] + '?v=581" alt="진단비 보장범위" style="width:100%;border-radius:12px;margin-top:10px;display:block;"></details>');
    }

    // 4) 잘 준비된 항목
    if (!needs.length) body += bannerAllGood(cfg.title.replace(' 점검', '') + ', 잘 준비되어 있으세요! 👏');
    var sg = scopeGapSplit(cfg, items);
    if (sg.gap.length) body += scopeGapCard(cfg, sg.gap);
    body += goodCard(sg.plain, needs.length ? '이 부분은 잘 준비되어 있어요 ✅' : '항목별로 이렇게 대비되어 있어요');

    return imgWrap(imgHeader(cfg.icon, ({ '뇌혈관질환 진단비':'뇌혈관질환,<br>진단비는 충분할까요?', '심장질환 진단비':'심장질환,<br>진단비는 충분할까요?', '실손의료비':'병원비, 실손으로<br>얼마나 돌려받을까요?', '화재·배상책임':'우리 집 불이 이웃으로 번지면<br>어떻게 될까요?', '운전자보험':'운전자보험,<br>바뀐 법에 맞게 준비됐을까요?' }[cfg.title.replace(' 점검','')] || cfg.title.replace(' 점검','')), '담보별 현황과 보장 범위를 확인해요')
      + summaryCard('', items, 3) + body + footerSources(cfg.sources));
  }

  // ───────────────────────── 실비 ─────────────────────────
  function buildMedImageHTML() {
    var cfg = MED_CFG, name = gState.customerName;
    var items = cfg.rows.map(function (d) {
      var s = rowState(d[0]);
      return { name: d[1], good: d[2], sum: s.sum, status: s.status, rec: s.rec, exists: s.exists, label: d[0] };
    });
    // 처방조제료 행은 CRM에 없으면 미가입으로 단정하지 않음 (입원·통원은 항상 점검)
    var needs = items.filter(function (it) { return isNeed(it.status) && (it.exists || /입원|통원/.test(it.name)); });
    var goods = items.filter(function (it) { return !isNeed(it.status); });
    var body = '';

    if (needs.length) {
      var inpat = items[0];   // 질병 입원
      var noPolicy = inpat.status === 'unregistered';
      var colA = 'background:' + (noPolicy ? '#FFF0F0;border:2px solid #F04452;' : '#F8FAFC;border:2px solid transparent;');
      var colB = 'background:' + (noPolicy ? '#F8FAFC;border:2px solid transparent;' : '#EFF6FF;border:2px solid #3182F6;');

      cfg.examples.forEach(function (ex) {
        var total = ex.pay + ex.nonpay;
        var refund = Math.round(ex.pay * ex.payRate + ex.nonpay * ex.nonpayRate);
        var mine = total - refund;
        body += card(cardTitle('🧾 예를 들어, ' + esc(ex.title) + ' <span style="font-size:11px;font-weight:800;color:#3182F6;background:#EFF6FF;border-radius:8px;padding:2px 8px;margin-left:4px;">' + esc(ex.tag) + '</span>',
            '건강보험 적용 후 본인 부담 병원비 ' + fmtMan(total) + ' (급여 ' + fmtMan(ex.pay) + ' + 비급여 ' + fmtMan(ex.nonpay) + ')가 나왔다면?')
          + '<div style="display:flex;justify-content:space-between;margin-top:14px;">'
          + '<div style="width:48.5%;box-sizing:border-box;border-radius:14px;padding:16px 10px;text-align:center;' + colA + '">'
          +   '<div style="font-size:13px;font-weight:800;color:#4E5968;">실비 미가입</div>'
          +   '<div style="font-size:12px;color:#8B95A1;margin-top:8px;">내 주머니에서</div>'
          +   '<div style="font-size:26px;font-weight:800;color:#F04452;letter-spacing:-0.5px;margin-top:2px;">' + fmtMan(total) + '</div>'
          +   (noPolicy ? '<div style="margin-top:8px;">' + pill('unregistered', '지금 내 상태') + '</div>' : '')
          + '</div>'
          + '<div style="width:48.5%;box-sizing:border-box;border-radius:14px;padding:16px 10px;text-align:center;' + colB + '">'
          +   '<div style="font-size:13px;font-weight:800;color:#4E5968;">실비 가입 (5세대 기준 가정)</div>'
          +   '<div style="font-size:12px;color:#8B95A1;margin-top:8px;">보험금으로 돌려받아요</div>'
          +   '<div style="font-size:26px;font-weight:800;color:#3182F6;letter-spacing:-0.5px;margin-top:2px;">' + fmtMan(refund) + '</div>'
          +   '<div style="font-size:12.5px;font-weight:800;color:#3182F6;margin-top:6px;">미가입보다 ' + fmtMan(refund) + ' 절감</div>'
          +   '<div style="font-size:12px;color:#4E5968;margin-top:3px;">내 부담 ' + fmtMan(mine) + '</div>'
          + '</div></div>'
          + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:10px;">가정: ' + esc(ex.rateNote) + ' · ' + esc(ex.special) + '. 실제 금액은 가입 세대·특약·치료 내용에 따라 달라요.</div>');
      });

      var list = needs.map(function (it) {
        var m = statusMeta(it.status);
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid #EDF0F3;">'
          + '<div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(it.name) + '</div>'
          + '<div style="text-align:right;font-size:12.5px;color:#4E5968;font-weight:700;">현재 ' + (it.sum > 0 ? fmtMan(it.sum) : '미가입')
          + (it.rec !== undefined ? ' / 권장 ' + fmtMan(it.rec) : '') + (it.sum > 0 ? ' ' + pill(it.status) : '') + '</div></div>';
      }).join('');
      body += card(cardTitle('🔍 먼저 확인이 필요한 항목') + '<div style="margin-top:8px;">' + list + '</div>');
    } else {
      body += bannerAllGood('실손의료비, 잘 준비되어 있으시네요! 👏');
    }
    body += goodCard(goods, needs.length ? '이 부분은 잘 준비되어 있어요 ✅' : '항목별로 이렇게 대비되어 있어요');

    return imgWrap(imgHeader(cfg.icon, ({ '뇌혈관질환 진단비':'뇌혈관질환,<br>진단비는 충분할까요?', '심장질환 진단비':'심장질환,<br>진단비는 충분할까요?', '실손의료비':'병원비, 실손으로<br>얼마나 돌려받을까요?', '화재·배상책임':'우리 집 불이 이웃으로 번지면<br>어떻게 될까요?', '운전자보험':'운전자보험,<br>바뀐 법에 맞게 준비됐을까요?' }[cfg.title.replace(' 점검','')] || cfg.title.replace(' 점검','')), '병원비를 돌려받는 기본 보장 현황이에요')
      + summaryCard('', items, 3) + body + footerSources(cfg.sources, '예시 금액은 이해를 돕기 위한 가정이며, 5세대 비급여 보장은 중증·비중증 특약 가입 여부에 따라 달라집니다.'));
  }

  // ───────────────────────── 화재 ─────────────────────────
  function buildFireImageHTML() {
    var cfg = FIRE_CFG, name = gState.customerName;
    // 배상책임 담보: 후보 중 가장 큰 금액 / 없으면 미가입
    var best = null;
    cfg.liabLabels.forEach(function (lb) {
      var s = rowState(lb);
      if (s.exists && (!best || s.sum > best.sum)) best = s;
    });
    if (!best) best = { sum: 0, status: 'unregistered', rec: undefined, exists: false };
    var fine = rowState(cfg.fineLabel);
    var fireLiab = rowState(cfg.fireLiabLabel);   // 화재보험의 실화(화재)배상책임 — 있을 때만 표시
    var items = [
      { name: '일상생활배상책임', good: cfg.goodLine, sum: best.sum, status: best.status, rec: best.rec },
      { name: '화재벌금', good: '실화로 형사 벌금이 나온 경우의 부담을 대비할 수 있어요.', sum: fine.sum, status: fine.exists || fine.sum > 0 ? fine.status : 'unregistered', rec: fine.rec },
    ];
    if (fireLiab.exists && fireLiab.sum > 0) {
      items.splice(1, 0, { name: '실화(화재)배상책임', good: '이웃집으로 번진 불의 피해 배상까지 대비할 수 있어요.', sum: fireLiab.sum, status: fireLiab.status, rec: fireLiab.rec });
    }
    var needs = items.filter(function (it) { return isNeed(it.status); });
    var goods = items.filter(function (it) { return !isNeed(it.status); });
    var body = '';

    // 법 개정 타임라인 (왜 이웃 피해를 내가 배상해야 하는지)
    var tl = cfg.events.map(function (e, i) {
      return '<div style="display:flex;margin-top:' + (i ? 12 : 14) + 'px;">'
        + '<div style="flex:none;width:14px;display:flex;flex-direction:column;align-items:center;"><div style="width:12px;height:12px;border-radius:50%;background:#F04452;margin-top:3px;"></div>' + (i < cfg.events.length - 1 ? '<div style="flex:1;width:2px;background:#E5E8EB;margin-top:3px;"></div>' : '') + '</div>'
        + '<div style="flex:1;margin-left:12px;"><div style="font-size:12px;font-weight:800;color:#F04452;">' + esc(e.date) + '</div>'
        + '<div style="font-size:13.5px;font-weight:800;color:#191F28;margin-top:2px;">' + esc(e.title) + '</div>'
        + '<div style="font-size:12.5px;color:#4E5968;line-height:1.6;margin-top:3px;">' + esc(e.desc) + '</div></div></div>';
    }).join('');
    body += card(cardTitle('⚖️ 실수로 낸 불도, 이웃 피해는 배상해야 해요', '법이 바뀌면서 달라진 점이에요.') + tl);

    if (needs.length) {
      var dmg = cfg.damageMan;
      var covered = (best.status !== 'unregistered' && best.sum > 0) || (fireLiab.sum > 0);
      var cover = covered ? Math.min(dmg, Math.max(best.sum, fireLiab.sum || 0)) : 0;
      var colA = 'background:' + (!covered ? '#FFF0F0;border:2px solid #F04452;' : '#F8FAFC;border:2px solid transparent;');
      var colB = 'background:' + (!covered ? '#F8FAFC;border:2px solid transparent;' : '#EFF6FF;border:2px solid #3182F6;');
      body += card(cardTitle('🧾 예를 들어,<br>우리 집 불이 이웃집으로 번져 ' + fmtMan(dmg) + ' 피해가 났다면?', '미가입자가 가장 많이 놓치는 부분이에요.')
        + '<div style="display:flex;justify-content:space-between;margin-top:14px;">'
        + '<div style="width:48.5%;box-sizing:border-box;border-radius:14px;padding:16px 10px;text-align:center;' + colA + '">'
        +   '<div style="font-size:13px;font-weight:800;color:#4E5968;">배상책임 미가입</div>'
        +   '<div style="font-size:12px;color:#8B95A1;margin-top:8px;">내가 직접 배상</div>'
        +   '<div style="font-size:26px;font-weight:800;color:#F04452;letter-spacing:-0.5px;margin-top:2px;">' + fmtMan(dmg) + '</div>'
        +   (!covered ? '<div style="margin-top:8px;">' + pill('unregistered', '지금 내 상태') + '</div>' : '') + '</div>'
        + '<div style="width:48.5%;box-sizing:border-box;border-radius:14px;padding:16px 10px;text-align:center;' + colB + '">'
        +   '<div style="font-size:13px;font-weight:800;color:#4E5968;">배상책임 가입</div>'
        +   '<div style="font-size:12px;color:#8B95A1;margin-top:8px;">보험으로 처리 (한도 내)</div>'
        +   '<div style="font-size:26px;font-weight:800;color:#3182F6;letter-spacing:-0.5px;margin-top:2px;">' + fmtMan(dmg) + '</div>'
        +   '<div style="font-size:12px;color:#4E5968;margin-top:6px;">내 부담 0원 (자기부담금 제외)</div></div></div>'
        + '<div style="font-size:11px;color:#8B95A1;line-height:1.6;margin-top:10px;">가정: 피해액 ' + fmtMan(dmg) + ' · 보상한도 이내. 실제 보상은 약관, 과실 정도, 담보 한도에 따라 달라요.</div>');

      var list = needs.map(function (it) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid #EDF0F3;">'
          + '<div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(it.name) + '</div>'
          + '<div style="text-align:right;font-size:12.5px;color:#4E5968;font-weight:700;">현재 ' + (it.sum > 0 ? fmtMan(it.sum) : '미가입')
          + (it.rec !== undefined ? ' / 권장 ' + fmtMan(it.rec) : '') + ' ' + pill(it.status) + '</div></div>';
      }).join('');
      body += card(cardTitle('🔍 먼저 확인이 필요한 항목') + '<div style="margin-top:8px;">' + list + '</div>');
    } else {
      body += bannerAllGood('화재·배상책임, 잘 준비되어 있으시네요! 👏');
    }
    body += goodCard(goods, needs.length ? '이 부분은 잘 준비되어 있어요 ✅' : '항목별로 이렇게 대비되어 있어요');

    return imgWrap(imgHeader(cfg.icon, ({ '뇌혈관질환 진단비':'뇌혈관질환,<br>진단비는 충분할까요?', '심장질환 진단비':'심장질환,<br>진단비는 충분할까요?', '실손의료비':'병원비, 실손으로<br>얼마나 돌려받을까요?', '화재·배상책임':'우리 집 불이 이웃으로 번지면<br>어떻게 될까요?', '운전자보험':'운전자보험,<br>바뀐 법에 맞게 준비됐을까요?' }[cfg.title.replace(' 점검','')] || cfg.title.replace(' 점검','')), '내 집 불이 이웃에게 번졌을 때의 책임을 점검해요')
      + summaryCard('', items, items.length) + body + footerSources(cfg.sources));
  }

  // ───────────────────────── 운전자 ─────────────────────────
    function driverGapHTML(start) {
    var after = DRIVER_CFG.events.filter(function (e) { return e.date > start; });
    if (!after.length) {
      return '<div style="font-size:12.5px;line-height:1.6;margin-top:4px;color:#3182F6;font-weight:700;background:#F8FAFC;border-radius:10px;padding:8px 10px;">가입 이후 바뀐 법·제도가 없어요. 한도와 갱신 조건만 확인해 보세요.</div>';
    }
    var laws = after.filter(function (e) { return e.kind !== 'terms'; });
    var head = laws.length
      ? '가입 이후 바뀐 법·제도 ' + after.length + '건 — 내 계약에는 반영되지 않았을 수 있어요'
      : '가입 이후 약관이 바뀌었어요 — 내 계약 조건을 확인해 보세요';
    var items = after.map(function (e) {
      var isTerms = e.kind === 'terms';
      return '<div style="margin-top:6px;"><span style="color:' + (isTerms ? '#D97706' : '#DC2626') + ';font-weight:800;">' + (isTerms ? '△ ' : '✕ ') + esc(e.show) + ' ' + esc(e.short) + '</span><br>'
        + '<span style="color:#4E5968;">' + esc(e.miss) + '</span></div>';
    }).join('');
    return '<div style="font-size:12.5px;line-height:1.6;margin-top:4px;background:#F8FAFC;border-radius:10px;padding:9px 11px;">'
      + '<div style="font-weight:800;color:' + (laws.length ? '#DC2626' : '#D97706') + ';">' + head + '</div>' + items + '</div>';
  }
  function driverStartsOf() {
    var starts = (exState.driverStarts || []).slice();
    if (starts.length) return starts;
    (exState.contracts || []).forEach(function (c) {
      if (/해지|실효|만기|소멸/.test(String(c.status || ''))) return;
      var isDriverProduct = /운전자/.test(String(c.name || ''));
      var dates = [];
      (c.coverages || []).forEach(function (v) {
        var t = String(v.title || '') + ' ' + String(v.minor || '') + ' ' + String(v.major || '');
        if (/화재/.test(t)) return;
        if ((isDriverProduct || CRM_DRIVER_RE.test(t)) && (v.start || c.contractDate)) dates.push(v.start || c.contractDate);
      });
      if (!dates.length && isDriverProduct && c.contractDate) dates.push(c.contractDate);
      if (dates.length) { dates.sort(); starts.push({ name: ((c.insurer || '') + ' ' + (c.name || '')).trim(), start: dates[0] }); }
    });
    starts.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
    return starts;
  }
  function buildDriverImageHTML() {
    var cfg = DRIVER_CFG, name = gState.customerName;
    var items = cfg.rows.map(function (d) {
      var s = rowState(d[0]);
      return { name: d[1], good: d[2], sum: s.sum, status: s.status, rec: s.rec };
    });
    var needs = items.filter(function (it) { return isNeed(it.status); });
    var goods = items.filter(function (it) { return !isNeed(it.status); });
    var starts = driverStartsOf();
    var body = '';

        // 타임라인: 법·제도 변경 + 내 가입 시점을 날짜순으로
    var nodes = cfg.events.map(function (e) { return { type: 'law', date: e.date, show: e.show || e.date, title: e.title, desc: e.desc, kind: e.kind }; });
    starts.forEach(function (s) { nodes.push({ type: 'mine', date: s.start, show: s.start.replace(/-/g, '.'), title: '내 운전자 담보 가입 · ' + s.name }); });
    nodes.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.type === 'law' ? -1 : 1); });
    var firstStart = starts.length ? starts[0].start : null;
    var tl = nodes.map(function (n, i) {
      var isMine = n.type === 'mine';
      var missed = !isMine && firstStart && n.date > firstStart;
      var dot = isMine ? '#3182F6' : (n.kind === 'terms' ? '#D97706' : '#F04452');
      var chip = missed ? '<span style="display:inline-block;font-size:10.5px;font-weight:800;color:#DC2626;background:#FEF2F2;border-radius:8px;padding:1px 7px;margin-left:6px;">내 가입 이후 변경</span>' : '';
      var inner = isMine
        ? '<div style="font-size:12px;font-weight:800;color:' + dot + ';">' + esc(n.show) + ' · 내 가입 시점</div>'
          + '<div style="font-size:13.5px;font-weight:800;color:#191F28;margin-top:2px;">' + esc(n.title) + '</div>'
          + driverGapHTML(n.date)
        : '<div style="font-size:12px;font-weight:800;color:' + dot + ';">' + esc(n.show) + chip + '</div>'
          + '<div style="font-size:13.5px;font-weight:800;color:#191F28;margin-top:2px;">' + esc(n.title) + '</div>'
          + '<div style="font-size:12.5px;color:#4E5968;line-height:1.6;margin-top:3px;">' + esc(n.desc) + '</div>';
      return '<div style="display:flex;margin-top:' + (i ? 12 : 14) + 'px;">'
        + '<div style="flex:none;width:14px;display:flex;flex-direction:column;align-items:center;"><div style="width:12px;height:12px;border-radius:50%;background:' + dot + ';margin-top:3px;"></div>' + (i < nodes.length - 1 ? '<div style="flex:1;width:2px;background:#E5E8EB;margin-top:3px;"></div>' : '') + '</div>'
        + '<div style="flex:1;margin-left:12px;">' + inner + '</div></div>';
    }).join('');
    var tlSub = starts.length ? '법·제도가 바뀐 시점과 내 가입 시점을 비교해 봤어요.' : '운전자 담보 가입 이력이 확인되지 않아 법·제도 변화 흐름만 정리했어요.';
    body += card(cardTitle('🛣️ 법·제도가 바뀔 때마다,<br>필요한 보장도 바뀌어 왔어요', tlSub) + tl);

    // 벌금(대인) 한도 vs 민식이법 이후 최대 벌금
    var fineIn = rowState('벌금(대인)');
    if (fineIn.sum > 0 || starts.length) {
      var peak = cfg.finePeakMan;
      var short = fineIn.sum < peak;
      body += card(cardTitle('⚖️ 내 벌금 한도, 지금 법에 맞을까요?', '어린이보호구역 어린이 상해 사고의 벌금은 최대 ' + fmtMan(peak) + '까지 나올 수 있어요.')
        + '<div style="display:flex;margin-top:12px;"><div style="flex:1;text-align:center;"><div style="font-size:12px;color:#6B7684;">내 벌금(대인) 한도</div>'
        + '<div style="font-size:22px;font-weight:800;color:' + (short ? '#DC2626' : '#3182F6') + ';margin-top:3px;">' + (fineIn.sum > 0 ? fmtMan(fineIn.sum) : '미가입') + '</div></div>'
        + '<div style="flex:none;width:1px;background:#EDF0F3;"></div>'
        + '<div style="flex:1;text-align:center;"><div style="font-size:12px;color:#6B7684;">법정 최고 벌금</div><div style="font-size:22px;font-weight:800;color:#191F28;margin-top:3px;">' + fmtMan(peak) + '</div></div></div>'
        + '<div style="text-align:center;margin-top:12px;font-size:13px;font-weight:800;color:' + (short ? '#DC2626' : '#3182F6') + ';">'
        + (short ? (fineIn.sum > 0 ? fmtMan(peak - fineIn.sum) + ' 차이가 날 수 있어요' : '벌금 전액을 직접 부담할 수 있어요') : '최고 벌금까지 대비되어 있어요') + '</div>');
    }

    if (needs.length) {
      var list = needs.map(function (it) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid #EDF0F3;">'
          + '<div style="font-size:14px;font-weight:800;color:#191F28;">' + esc(it.name) + '</div>'
          + '<div style="text-align:right;font-size:12.5px;color:#4E5968;font-weight:700;">현재 ' + (it.sum > 0 ? fmtMan(it.sum) : '미가입')
          + (it.rec !== undefined ? ' / 권장 ' + fmtMan(it.rec) : '') + ' ' + pill(it.status) + '</div></div>';
      }).join('');
      body += card(cardTitle('🔍 먼저 확인이 필요한 항목', '자동차보험은 벌금·변호사비용·형사합의금을 보장하지 않아요.') + '<div style="margin-top:8px;">' + list + '</div>');
    } else {
      body += bannerAllGood('운전자보험, 잘 준비되어 있으시네요! 👏');
    }
    body += goodCard(goods, needs.length ? '이 부분은 잘 준비되어 있어요 ✅' : '항목별로 이렇게 대비되어 있어요');
    body += card('<div style="font-size:13px;font-weight:700;color:#1D5FD0;line-height:1.7;">운전자보험은 법과 제도에 맞춰 만들어진 보험이에요. 법이 바뀌면 필요한 보장과 한도도 달라지기 때문에, 가입 시점 이후 한 번도 점검하지 않았다면 지금 기준으로 다시 확인해 보시는 게 좋아요.</div>', 'background:#EFF6FF;');

    return imgWrap(imgHeader(cfg.icon, ({ '뇌혈관질환 진단비':'뇌혈관질환,<br>진단비는 충분할까요?', '심장질환 진단비':'심장질환,<br>진단비는 충분할까요?', '실손의료비':'병원비, 실손으로<br>얼마나 돌려받을까요?', '화재·배상책임':'우리 집 불이 이웃으로 번지면<br>어떻게 될까요?', '운전자보험':'운전자보험,<br>바뀐 법에 맞게 준비됐을까요?' }[cfg.title.replace(' 점검','')] || cfg.title.replace(' 점검','')), '법 개정 시점과 가입 시점을 비교해 점검해요')
      + summaryCard('', items, 4) + body + footerSources(cfg.sources));
  }

    // ───────────────────── 또래 비교: 담보 대비 보험료 ─────────────────────
      // ★ 연령대별 월 보험료 예산안 (만원 · 실손보험 제외 · 남녀 통합 · 상담용 참고 범위)
  //   ※ 공식 통계/보험사 요율이 아니므로, 숫자는 여기서만 고치면 이미지에 그대로 반영됩니다.
  var BUDGET_BY_AGE = [
    { maxAge: 29,  label: '20대',      std: [10, 15], simple: [12, 18] },
    { maxAge: 39,  label: '30대',      std: [15, 20], simple: [18, 25] },
    { maxAge: 49,  label: '40대',      std: [20, 30], simple: [25, 38] },
    { maxAge: 59,  label: '50대',      std: [25, 40], simple: [32, 50] },
    { maxAge: 999, label: '60대 이상', std: [30, 50], simple: [40, 65] },
  ];
  function budgetRowForAge(age) {
    var a = Number(age) || 40;
    for (var i = 0; i < BUDGET_BY_AGE.length; i++) if (a <= BUDGET_BY_AGE[i].maxAge) return BUDGET_BY_AGE[i];
    return BUDGET_BY_AGE[BUDGET_BY_AGE.length - 1];
  }
  function rangeTxt(a, b) { return a === b ? a + '만 원' : a + '~' + b + '만 원'; }

  // 표준체 vs 간편심사체 차이 (라벨, 표준체, 간편심사체)
  var UW_DIFF = [
    ['가입 심사', '일반 건강고지',          '간소화된 건강고지'],
    ['주요 대상', '일반심사 통과 가능 고객', '유병력자 등'],
    ['보험료',    '상대적으로 저렴',        '상대적으로 높은 편'],
    ['가입 조건', '건강 상태에 따라 제한',  '간소화된 심사 조건'],
    ['추천 방향', '일반심사 우선 검토',     '일반심사 가입이 어려운 경우 검토'],
  ];
  var PEER_CORE = [
    ['일반암진단', '일반암'], ['뇌혈관질환진단', '뇌혈관질환'], ['허혈성심장질환진단', '허혈성심장질환'],
    ['질병입원의료비', '질병 입원 실비'], ['질병수술', '질병 수술비']
  ];
  var PEER_RATE_OK = 80;   // 핵심 보장 충족률이 이 % 이상이면 '잘 갖춤'으로 봄
  function fmtWon(n) { return Math.round(n || 0).toLocaleString('ko-KR') + '원'; }

    function buildPeerImageHTML() {
    var name = gState.customerName, age = gState.age || 40;
    var total = gState.premiums.reduce(function(s,p){ return s+(p.excluded?0:(p.amount||0)); },0);
    var level = evalLevel(age, total);
    var std = PREMIUM_STD.find(function (r) { return age <= r.maxAge; }) || PREMIUM_STD[PREMIUM_STD.length - 1];
    var avg = std.avg;
    var lvColor = { '부족': '#DC2626', '적정': '#3182F6', '다소 높음': '#D97706', '과다': '#DC2626' }[level.label] || '#3182F6';
    var body = '';

    // 카드 1) 내 보험료 vs 또래 평균
    var maxV = Math.max(total, avg, std.over, 1);
    function bar(label, val, color) {
      return '<div style="margin-top:12px;"><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:#4E5968;">'
        + '<span>' + label + '</span><span style="color:#191F28;">' + fmtWon(val) + '</span></div>'
        + '<div style="height:16px;background:#EEF1F4;border-radius:8px;overflow:hidden;margin-top:5px;">'
        + '<div style="height:16px;width:' + Math.max(2, Math.round(val / maxV * 100)) + '%;background:' + color + ';border-radius:8px;"></div></div></div>';
    }
    var diff = total - avg;
    var diffTxt = total <= 0 ? '월납 보험료가 입력되지 않았어요.'
      : diff > 0 ? '또래 평균보다 매달 <b style="color:' + lvColor + ';">' + fmtWon(diff) + ' 더</b> 내고 계세요. (약 ' + Math.round(diff / avg * 100) + '%)'
      : diff < 0 ? '또래 평균보다 매달 <b style="color:' + lvColor + ';">' + fmtWon(-diff) + ' 적게</b> 내고 계세요.<br>그만큼 <b>빠진 보장은 없는지</b> 아래 충족률로 확인해 보세요.'
      : '또래 평균과 같은 수준이에요.';
    body += card(cardTitle('💰 ' + age + '세 또래와 보험료를 비교하면', '매달 내는 보험료 합계 기준이에요.')
      + bar('내 월 보험료', total, lvColor) + bar(age + '세 또래 평균 (참고)', avg, '#B0B8C1')
      + '<div style="font-size:12px;color:#6B7684;margin-top:12px;">적정 범위 ' + fmtWon(std.low) + ' ~ ' + fmtWon(std.high) + '</div>'
      + '<div style="font-size:13.5px;color:#191F28;line-height:1.7;margin-top:10px;background:#F8FAFC;border-radius:12px;padding:12px 14px;">' + diffTxt
      + ' <span style="display:inline-block;margin-left:4px;color:' + lvColor + ';font-weight:800;">[' + level.label + ']</span></div>');

    // 카드 2) 연령대별 월 보험료 예산 — 표준체 vs 간편심사체
    var bud = budgetRowForAge(age);
    var budHead = '<div style="display:flex;align-items:center;margin-top:12px;padding:0 12px;font-size:12px;font-weight:800;color:#6B7684;">'
      + '<div style="width:28%;">연령대</div>'
      + '<div style="width:36%;text-align:center;color:#1D5FD0;">표준체</div>'
      + '<div style="width:36%;text-align:center;color:#D97706;">간편심사체</div></div>';
    var budRows = BUDGET_BY_AGE.map(function (b) {
      var hl = (b === bud);
      return '<div style="display:flex;align-items:center;padding:10px 12px;margin-top:6px;border-radius:12px;box-sizing:border-box;background:' + (hl ? '#EFF6FF' : '#F8FAFC') + ';border:2px solid ' + (hl ? '#3182F6' : 'transparent') + ';">'
        + '<div style="width:28%;font-size:13.5px;font-weight:800;color:#191F28;">' + b.label + (hl ? '<div style="font-size:10.5px;color:#3182F6;font-weight:700;">내 연령대</div>' : '') + '</div>'
        + '<div style="width:36%;text-align:center;font-size:13.5px;font-weight:800;color:#1D5FD0;">' + rangeTxt(b.std[0], b.std[1]) + '</div>'
        + '<div style="width:36%;text-align:center;font-size:13.5px;font-weight:800;color:#D97706;">' + rangeTxt(b.simple[0], b.simple[1]) + '</div></div>';
    }).join('');
    body += card(cardTitle('📋 연령대별 월 보험료 예산,<br>건강한 분과 아팠던 분은 얼마나 다를까요?', '월 보험료 예산 참고 범위 · 실손보험 제외 · 남녀 통합<br>표준체: 병력이 없으신 분 · 간편심사체: 병력이 있으신 분')
      + budHead + budRows
      + '<div style="font-size:11.5px;color:#6B7684;line-height:1.65;margin-top:12px;background:#F8FAFC;border-radius:12px;padding:10px 12px;">'
      + '내 월 보험료 <b>' + fmtWon(total) + '</b> · 위 금액은 실손보험을 제외한 기준이에요. 내 보험료에서 실손보험료를 뺀 금액과 비교해 보세요.</div>');

    // 카드 3) 낸 보험료 대비 핵심 보장 충족률
    var core = PEER_CORE.map(function (d) {
      var s = rowState(d[0]);
      var ratio = s.rec ? Math.min(1, s.sum / s.rec) : (s.sum > 0 ? 1 : 0);
      return { name: d[1], sum: s.sum, rec: s.rec, ratio: ratio, status: s.status };
    });
    var rate = Math.round(core.reduce(function (s, c) { return s + c.ratio; }, 0) / core.length * 100);
    var premHigh = total > std.high, rateLow = rate < PEER_RATE_OK;
    var verdict, vColor;
    if (premHigh && rateLow)      { verdict = '보험료는 또래보다 높은데, 핵심 보장은 채워지지 않았어요. 구성 점검이 필요해요.'; vColor = '#DC2626'; }
    else if (!premHigh && rateLow){
  verdict = age >= 50
    ? '보험료는 또래 평균보다 낮지만, 그만큼 핵심 보장이 비어 있어요. 나이가 들수록 가입 조건과 보험료 부담이 커지니, 지금 부족한 부분을 확인해 두는 게 좋아요.'
    : '보험료는 부담 없는 수준이지만, 핵심 보장에 빈 곳이 있어요. 부족한 부분만 채우면 돼요.';
  vColor = '#D97706';
}
    else if (premHigh && !rateLow){ verdict = '핵심 보장은 잘 갖춰져 있어요. 다만 보험료가 높은 편이라 중복·불필요 특약을 점검해 볼 수 있어요.'; vColor = '#D97706'; }
    else                          { verdict = '보험료도 적정하고 핵심 보장도 잘 갖춰져 있어요. 👏'; vColor = '#3182F6'; }
    var rows = core.map(function (c) {
      var m = statusMeta(c.status);
      return '<div style="margin-top:12px;"><div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800;color:#191F28;">'
        + '<span>' + esc(c.name) + '</span><span>' + pill(c.status) + '</span></div>'
        + '<div style="height:10px;background:#EEF1F4;border-radius:5px;overflow:hidden;margin:6px 0 4px;"><div style="height:10px;width:' + Math.round(c.ratio * 100) + '%;background:' + m.color + ';border-radius:5px;"></div></div>'
        + '<div style="font-size:11.5px;color:#6B7684;">현재 ' + (c.sum > 0 ? fmtMan(c.sum) : '미가입') + (c.rec !== undefined ? ' / 권장 ' + fmtMan(c.rec) : '') + '</div></div>';
    }).join('');
    body += card(cardTitle('🎯 월 ' + fmtWon(total) + '으로 핵심 보장을 얼마나 채웠을까요?', '핵심 5개 담보의 권장 기준 대비 충족률이에요.')
      + '<div style="text-align:center;margin:14px 0 2px;"><div style="font-size:12.5px;color:#6B7684;">핵심 보장 충족률</div>'
      + '<div style="font-size:38px;font-weight:800;color:' + vColor + ';letter-spacing:-1px;">' + rate + '%</div></div>'
      + rows
      + '<div style="margin-top:14px;font-size:13px;font-weight:800;color:' + vColor + ';background:#F8FAFC;border-radius:12px;padding:12px 14px;line-height:1.6;">' + verdict + '</div>');
      return imgWrap(imgHeader('⚖️', '보험료와 보장을<br>또래와 비교해 봤어요.', age + '세 · 월납 합계 ' + fmtWon(total))
      + body
      + footerSources([], '또래 평균과 연령대별 예산 범위는 공식 통계나 보험사 요율이 아닌 상담용 참고 가이드이며, 특히 간편심사체 금액은 실제 상품별 산출 보험료로 확인이 필요합니다. 보험료 수준과 보장 충족도는 개인의 소득·가족력·건강 상태에 따라 적정선이 다를 수 있습니다.'));
  
  }

    // ───────────────────── 왜 건강할 때 준비해야 할까요? (별도 이미지) ─────────────────────
  function buildHealthyImageHTML() {
    var name = gState.customerName, age = gState.age || 40;
    var bud = budgetRowForAge(age);
    var dLow = bud.simple[0] - bud.std[0], dHigh = bud.simple[1] - bud.std[1];

    var uwRows = UW_DIFF.map(function (r) {
      return '<div style="margin-top:10px;padding-top:10px;border-top:1px solid #EDF0F3;">'
        + '<div style="font-size:11.5px;font-weight:700;color:#8B95A1;">' + esc(r[0]) + '</div>'
        + '<div style="display:flex;justify-content:space-between;margin-top:5px;">'
        + '<div style="width:49%;box-sizing:border-box;background:#EFF6FF;border-radius:10px;padding:9px 10px;font-size:12.5px;font-weight:700;color:#1D5FD0;line-height:1.5;">' + esc(r[1]) + '</div>'
        + '<div style="width:49%;box-sizing:border-box;background:#FFF7E8;border-radius:10px;padding:9px 10px;font-size:12.5px;font-weight:700;color:#B45309;line-height:1.5;">' + esc(r[2]) + '</div>'
        + '</div></div>';
    }).join('');

    var body = card(cardTitle('🩺 왜 건강할 때 준비해야 할까요?', esc(bud.label) + ' 기준으로 두 가지 심사 유형을 비교해 봤어요.')
      + '<div style="display:flex;justify-content:space-between;margin-top:14px;">'
      + '<div style="width:49%;box-sizing:border-box;text-align:center;background:#EFF6FF;border-radius:12px;padding:12px 6px;">'
      +   '<div style="font-size:12px;font-weight:800;color:#1D5FD0;">건강할 때 · 표준체</div>'
      +   '<div style="font-size:16px;font-weight:800;color:#1D5FD0;margin-top:4px;">월 ' + rangeTxt(bud.std[0], bud.std[1]) + '</div></div>'
      + '<div style="width:49%;box-sizing:border-box;text-align:center;background:#FFF7E8;border-radius:12px;padding:12px 6px;">'
      +   '<div style="font-size:12px;font-weight:800;color:#B45309;">병력이 생긴 뒤 · 간편심사체</div>'
      +   '<div style="font-size:16px;font-weight:800;color:#B45309;margin-top:4px;">월 ' + rangeTxt(bud.simple[0], bud.simple[1]) + '</div></div></div>'
      + '<div style="font-size:13px;color:#191F28;line-height:1.7;margin-top:12px;background:#F8FAFC;border-radius:12px;padding:12px 14px;">'
      +   '같은 보장을 준비한다고 가정하면, 간편심사체는 표준체보다 매달 <b style="color:#D97706;">' + rangeTxt(dLow, dHigh) + ' 더</b> 높은 범위예요. '
      +   '1년이면 약 <b style="color:#D97706;">' + rangeTxt(dLow * 12, dHigh * 12) + '</b> 차이예요.</div>'
      + uwRows
      + '<div style="margin-top:14px;font-size:13px;font-weight:700;color:#1D5FD0;background:#EFF6FF;border-radius:12px;padding:12px 14px;line-height:1.6;">'
      +   '건강할 때는 일반심사로 더 저렴하게 준비할 수 있어요. 건강 상태가 달라지면 일반심사 가입이 어려워질 수 있어요.</div>');

    return imgWrap(imgHeader('🩺', '건강할 때 준비하면<br>조건이 달라져요.', age + '세 · 월 보험료 예산 참고 범위(실손보험 제외)')
      + body
      + footerSources([], '연령대별 예산 범위는 공식 통계나 보험사 요율이 아닌 상담용 참고 가이드이며, 특히 간편심사체 금액은 실제 상품별 산출 보험료로 확인이 필요합니다. 가입 가능 여부와 보험료는 건강 상태와 상품에 따라 달라집니다.'));
  }

      // ───────────────────── 갱신형 vs 비갱신형 비교 ─────────────────────
  function buildRenewalImageHTML() {
    var name = gState.customerName, age = gState.age || 40;
    var st = exState.renewalStats || {};
    var R = st.renewal || { count: 0, premium: 0 };
    var N = st.non     || { count: 0, premium: 0 };
    var M = st.mixed   || { count: 0, premium: 0 };
    var U = st.unknown || { count: 0, premium: 0 };
    var list0 = st.list || [];
    var cntTot = R.count + N.count + M.count;
    var premTot = R.premium + N.premium + M.premium;

    var note = '갱신 여부는 계약 단위로 집계하고, 보장기간이 1년 이내인 담보가 있으면 매년 갱신되는 담보로 봤어요.'
      + (M.count ? ' 담보별 보험료는 CRM에 없어 혼합 계약의 보험료는 갱신/비갱신으로 나누지 않았어요.' : '')
      + (st.excludedAuto ? ' 자동차보험은 제외했어요.' : '')
      + (U.count ? ' 갱신 여부를 확인하지 못한 ' + U.count + '건도 제외했어요.' : '')
      + (st.hidden ? ' CRM 화면에서 숨겨진 ' + st.hidden + '건은 집계에 포함되지 않았어요.' : '');

    if (!cntTot) {
      return imgWrap(imgHeader('🔄', '갱신형과 비갱신형,<br>비중을 확인해 봤어요.', '가입한 보험의 갱신 여부를 비교해요')
        + card('<div style="font-size:13.5px;color:#334155;line-height:1.7;">계약별 갱신 여부를 확인하지 못했어요. 증권에서 갱신형·비갱신형 여부를 확인해 주세요.</div>')
        + footerSources([], note));
    }

    var COLOR = { renewal: '#F59E0B', non: '#3182F6', mixed: '#A78BFA' };

    // ── 카드 1) 건수 기준 막대 (3분할) ──
    function seg(cnt, color) {
      return cnt ? '<div style="width:' + (cnt / cntTot * 100).toFixed(2) + '%;background:' + color + ';"></div>' : '';
    }
    var cntBar = '<div style="margin-top:14px;"><div style="font-size:13px;font-weight:800;color:#191F28;">가입 건수 기준 · 총 ' + cntTot + '건</div>'
      + '<div style="display:flex;height:22px;border-radius:11px;overflow:hidden;margin:8px 0 8px;background:#EEF1F4;">'
      + seg(R.count, COLOR.renewal) + seg(N.count, COLOR.non) + seg(M.count, COLOR.mixed) + '</div>'
      + '<div style="display:flex;flex-wrap:wrap;font-size:12.5px;font-weight:800;">'
      + '<span style="color:#D97706;margin-right:14px;">● 갱신형 ' + R.count + '건</span>'
      + '<span style="color:#1D5FD0;margin-right:14px;">● 비갱신형 ' + N.count + '건</span>'
      + (M.count ? '<span style="color:#7C3AED;">● 비갱신 + 1년 갱신 담보 ' + M.count + '건</span>' : '')
      + '</div></div>';

    // ── 카드 1) 보험료 기준: 혼합이 없을 때만 %, 있으면 금액만 ──
    var premBlock = '';
    if (premTot > 0 && !M.count) {
      var rP = Math.round(R.premium / premTot * 100);
      premBlock = '<div style="margin-top:16px;"><div style="font-size:13px;font-weight:800;color:#191F28;">월 보험료 기준 · ' + fmtWon(premTot) + '</div>'
        + '<div style="display:flex;height:22px;border-radius:11px;overflow:hidden;margin:8px 0 8px;background:#EEF1F4;">'
        + '<div style="width:' + rP + '%;background:' + COLOR.renewal + ';"></div>'
        + '<div style="width:' + (100 - rP) + '%;background:' + COLOR.non + ';"></div></div>'
        + '<div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:800;">'
        + '<span style="color:#D97706;">갱신형 ' + rP + '% · ' + fmtWon(R.premium) + '</span>'
        + '<span style="color:#1D5FD0;">비갱신형 ' + (100 - rP) + '% · ' + fmtWon(N.premium) + '</span></div></div>';
    } else if (premTot > 0) {
      var amtRow = function (label, color, val, extra) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid #EDF0F3;">'
          + '<div style="font-size:12.5px;font-weight:800;color:' + color + ';">● ' + label + '</div>'
          + '<div style="font-size:12.5px;font-weight:800;color:#191F28;">' + fmtWon(val) + (extra ? ' <span style="font-weight:600;color:#8B95A1;">' + extra + '</span>' : '') + '</div></div>';
      };
      premBlock = '<div style="margin-top:16px;"><div style="font-size:13px;font-weight:800;color:#191F28;">월 보험료 · 합계 ' + fmtWon(premTot) + '</div>'
        + '<div style="margin-top:6px;">'
        + (R.count ? amtRow('갱신형', '#D97706', R.premium) : '')
        + (N.count ? amtRow('비갱신형', '#1D5FD0', N.premium) : '')
        + amtRow('비갱신 + 1년 갱신 담보 (혼합)', '#7C3AED', M.premium, '· 담보별로 나눌 수 없어요')
        + '</div></div>';
    }

    // ── 총평 ──
    var verdict, vColor;
    if (M.count) {
      verdict = M.count + '건에 1년마다 갱신되는 담보(실비 등)가 들어 있어요. 계약은 비갱신형이어도 이 담보의 보험료는 갱신 때마다 달라질 수 있어요.'
        + (age >= 50 ? ' 나이가 들수록 갱신 보험료 부담이 커질 수 있으니 미리 확인해 두면 좋아요.' : '');
      vColor = '#7C3AED';
    } else if (premTot > 0 && R.premium / premTot >= 0.5) {
      verdict = '월 보험료의 ' + Math.round(R.premium / premTot * 100) + '%가 갱신형이에요. 갱신 때마다 보험료가 달라질 수 있으니, 갱신 시기와 인상 폭을 미리 확인해 두면 좋아요.'
        + (age >= 50 ? ' 나이가 들수록 갱신 보험료 부담이 커질 수 있어요.' : '');
      vColor = '#D97706';
    } else if (R.count) {
      verdict = '비갱신형 비중이 높지만 갱신형 계약도 ' + R.count + '건 있어요. 갱신 시점은 확인해 보세요.';
      vColor = '#3182F6';
    } else {
      verdict = '확인된 계약은 모두 비갱신형이에요. 보험료가 고정되는 구조라 안정적이에요.';
      vColor = '#3182F6';
    }

    var body = card(cardTitle('🔄 ' + esc(name) + '님이 가입한 보험, 갱신형일까요 비갱신형일까요?', '계약 건수와 월 보험료 기준으로 비교했어요.')
      + cntBar + premBlock
      + '<div style="margin-top:14px;font-size:13px;font-weight:800;color:' + vColor + ';background:#F8FAFC;border-radius:12px;padding:12px 14px;line-height:1.6;">' + esc(verdict) + '</div>');

    // ── 카드 2) 계약별 목록 ──
    var TYPE_LABEL = { renewal: '갱신형', non: '비갱신형', mixed: '비갱신 + 1년 갱신 담보', unknown: '확인필요' };
    var TYPE_BG = { renewal: '#FFF7E8', non: '#EFF6FF', mixed: '#F3EEFF', unknown: '#F2F4F6' };
    var TYPE_FG = { renewal: '#B45309', non: '#1D5FD0', mixed: '#7C3AED', unknown: '#8B95A1' };
    var rows = list0.slice().sort(function (a, b) { return b.premium - a.premium; }).slice(0, 5).map(function (it) {
      var sub = '';
      if (it.type === 'mixed' && it.annual && it.annual.length) {
        var shown = it.annual.slice(0, 2).join(', ') + (it.annual.length > 2 ? ' 외 ' + (it.annual.length - 2) + '개' : '');
        sub = '<div style="font-size:11px;color:#7C3AED;margin-top:3px;">1년 갱신: ' + esc(shown) + '</div>';
      }
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-top:1px solid #EDF0F3;">'
        + '<div style="padding-right:8px;"><div style="font-size:12.5px;font-weight:700;color:#191F28;">' + esc(it.name) + '</div>' + sub + '</div>'
        + '<div style="flex:none;text-align:right;font-size:12px;color:#4E5968;font-weight:700;">' + (it.premium ? fmtWon(it.premium) : '납입 종료')
        + ' <span style="display:inline-block;background:' + TYPE_BG[it.type] + ';color:' + TYPE_FG[it.type] + ';font-weight:800;border-radius:10px;padding:3px 9px;margin-left:4px;">' + TYPE_LABEL[it.type] + '</span></div></div>';
    }).join('');
    body += card(cardTitle('📄 보험료가 큰 계약 순서') + '<div style="margin-top:6px;">' + rows + '</div>');

    // ── 카드 3) 갱신형 vs 비갱신형 비교표 ──
    var CMP = [
      ['초기 보험료',  '상대적으로 낮은 편',                     '상대적으로 높은 편'],
      ['시간이 지나면', '갱신 때마다 보험료가 달라질 수 있어요',   '납입기간 동안 보험료가 고정돼요'],
      ['납입이 끝나면', '보장을 유지하려면 계속 납입',             '납입 종료 후 추가 보험료 없음'],
      ['잘 맞는 경우',  '초기 부담을 줄이고 싶을 때',              '오래 유지하며 보험료를 고정하고 싶을 때'],
    ];
    var cmp = CMP.map(function (r) {
      return '<div style="margin-top:10px;padding-top:10px;border-top:1px solid #EDF0F3;">'
        + '<div style="font-size:11.5px;font-weight:700;color:#8B95A1;">' + esc(r[0]) + '</div>'
        + '<div style="display:flex;justify-content:space-between;margin-top:5px;">'
        + '<div style="width:49%;box-sizing:border-box;background:#FFF7E8;border-radius:10px;padding:9px 10px;font-size:12.5px;font-weight:700;color:#B45309;line-height:1.5;">' + esc(r[1]) + '</div>'
        + '<div style="width:49%;box-sizing:border-box;background:#EFF6FF;border-radius:10px;padding:9px 10px;font-size:12.5px;font-weight:700;color:#1D5FD0;line-height:1.5;">' + esc(r[2]) + '</div>'
        + '</div></div>';
    }).join('');
    body += card(cardTitle('⚖️ 갱신형과 비갱신형, 무엇이 다를까요?')
      + '<div style="display:flex;justify-content:space-between;margin-top:12px;font-size:13px;font-weight:800;">'
      + '<div style="width:49%;text-align:center;color:#B45309;">갱신형</div><div style="width:49%;text-align:center;color:#1D5FD0;">비갱신형</div></div>'
      + cmp
      + (M.count ? '<div style="margin-top:14px;font-size:12.5px;color:#6D28D9;background:#F3EEFF;border-radius:12px;padding:11px 13px;line-height:1.6;">한 계약 안에도 실비처럼 매년 갱신되는 담보와, 보험료가 고정되는 담보가 함께 있을 수 있어요.</div>' : ''));

    return imgWrap(imgHeader('🔄', '갱신형과 비갱신형,<br>비중을 확인해 봤어요.', '가입한 보험의 갱신 비중을 비교해요') + body + footerSources([], note));
  }

  // ─────────────── 일반 카테고리(대분류) 점검 이미지 ───────────────
  // 일반 카테고리(대분류) 점검 이미지 — 항목 6개 단위로 분할
  function buildCategoryImageHTML(catName, list, part, parts) {
    var cnt = { low: 0, unregistered: 0, excess: 0, ok: 0 };
    list.forEach(function (r) { if (cnt[r.status] !== undefined) cnt[r.status]++; });

    var cards = list.map(function (r) {
      var m = ROW_STATUS_META[r.status] || ROW_STATUS_META.none;
      var rec = r.recommend;
      var pct = rec ? Math.min(100, Math.round((r.customerSum || 0) / rec * 100)) : ((r.customerSum || 0) > 0 ? 100 : 0);
      var nowTxt = r.customerSum ? fmtMan(r.customerSum) : '미가입';
      var recTxt = rec !== undefined ? ' / 권장 ' + fmtMan(rec) : '';
      var gapTxt = (r.status === 'low' || r.status === 'unregistered') && rec !== undefined
        ? '<div style="font-size:12px;font-weight:800;color:#DC2626;margin-top:4px;">권장까지 ' + fmtMan(Math.max(0, rec - (r.customerSum || 0))) + ' 부족</div>' : '';
      if (r.status === 'excess' && rec !== undefined) {
        gapTxt = '<div style="font-size:12px;font-weight:800;color:#D97706;margin-top:4px;">권장보다 ' + fmtMan(Math.max(0, (r.customerSum || 0) - rec)) + ' 많아요</div>';
      }
      return '<div style="background:#fff;border-radius:16px;padding:15px 16px 14px;margin-bottom:10px;">'
        + '<div style="display:flex;justify-content:space-between;align-items:flex-start;">'
          + '<div style="font-size:16px;font-weight:800;color:#191F28;line-height:1.35;padding-right:8px;">' + esc(r.label) + '</div>'
          + '<div style="flex:none;background:' + m.bg + ';color:' + m.color + ';font-weight:800;font-size:12.5px;border-radius:12px;padding:4px 11px;">' + m.label + '</div>'
        + '</div>'
        + '<div style="height:8px;background:#EEF1F4;border-radius:4px;margin:12px 0 8px;overflow:hidden;"><div style="height:8px;width:' + pct + '%;background:' + m.color + ';border-radius:4px;"></div></div>'
        + '<div style="font-size:13.5px;font-weight:700;color:#334155;">현재 ' + nowTxt + '<span style="font-weight:500;color:#8B95A1;font-size:12.5px;">' + recTxt + '</span></div>'
        + gapTxt
        + '</div>';
    }).join('');

    var chipsHtml = [['low', '부족'], ['unregistered', '미가입'], ['excess', '과잉'], ['ok', '적정']].map(function (p) {
      var m = ROW_STATUS_META[p[0]];
      return '<span style="display:inline-block;background:' + m.bg + ';color:' + m.color + ';font-weight:800;font-size:12.5px;border-radius:12px;padding:5px 12px;margin-right:6px;">' + p[1] + ' ' + cnt[p[0]] + '</span>';
    }).join('');

    return '<div style="width:' + IMG_WIDTH + 'px;min-height:' + IMG_MIN_HEIGHT + 'px;box-sizing:border-box;background:#FFFFFF;border-radius:24px;padding:26px;font-family:' + IMG_FONT + ';">'
      + imgHeader('📋', esc(catName) + ' 보장,<br>항목별로 확인해 봤어요.' + (parts > 1 ? ' (' + (part + 1) + '/' + parts + ')' : ''), '')
      + '<div style="margin:4px 0 14px;">' + chipsHtml + '</div>'
      + '</div>'
      + '<div style="margin-top:14px;">' + cards + '</div>'
      + '<div style="padding:4px 4px 0;font-size:11px;color:#94A3B8;line-height:1.6;">' + esc(IMG_DISCLAIMER) + '</div>'
      + '</div>';
  }

  // ─────────────── 2단계 이미지 목록 ───────────────
  var IMG_JOBS = [];
  function buildImageJobs() {
    IMG_JOBS = [];
    if (!gState || !exState.rows.length) return;

    function items(cfgRows) {
      return cfgRows.map(function (d) { var s = rowState(d[0]); return { name: d[1], status: s.status }; });
    }

        // ⓪ 또래 비교 (상담 카테고리가 '또래월보험비교'이면 맨 위, 아니어도 선택해서 쓸 수 있게 맨 아래)
    var peerTotal = gState.premiums.reduce(function(s,p){ return s+(p.excluded?0:(p.amount||0)); },0);
    var peerJob = { risk: true, tag: '또래 비교 · 담보 대비 보험료', icon: '⚖️', title: '또래 보험료 vs 보장 충족도',
      desc: (gState.age || 40) + '세 또래 평균 ' + fmtWon(getPeerAvgPremium(gState.age || 40)) + ' · 내 보험료 ' + fmtWon(peerTotal),
      file: 'peer.png', build: buildPeerImageHTML };
    var healthyBud = budgetRowForAge(gState.age || 40);
    var healthyJob = { risk: true, tag: '또래 비교 · 표준체 vs 간편심사체', icon: '🩺', title: '왜 건강할 때 준비해야 할까요?',
      desc: healthyBud.label + ' 표준체 월 ' + rangeTxt(healthyBud.std[0], healthyBud.std[1]) + ' vs 간편심사체 월 ' + rangeTxt(healthyBud.simple[0], healthyBud.simple[1]),
      file: 'healthy.png', build: buildHealthyImageHTML };
    var st0 = exState.renewalStats;
    var renCnt = st0 ? (st0.renewal.count + st0.non.count + (st0.mixed ? st0.mixed.count : 0)) : 0;
    var renJob = { risk: true, tag: '갱신형 · 비갱신형 비교', icon: '🔄', title: '갱신형 vs 비갱신형 비중',
      desc: renCnt
        ? '갱신형 ' + st0.renewal.count + '건 · 비갱신형 ' + st0.non.count + '건'
          + (st0.mixed && st0.mixed.count ? ' · 1년 갱신 담보 포함 ' + st0.mixed.count + '건' : '')
        : '갱신 여부 확인 필요',
      file: 'renewal.png', build: buildRenewalImageHTML };
    var peerFirst = gState.category === '또래월보험비교';
    if (peerFirst) { IMG_JOBS.push(peerJob); IMG_JOBS.push(healthyJob); IMG_JOBS.push(renJob); }
                {
      IMG_JOBS.push({ risk: true, tag: '진단비 현황 + 생활비 환산', icon: '🎗️', title: '암 진단비 · 생활비',
        desc: statusLine(cancerItems()), file: 'cancer-cost.png', build: buildCancerCostImageHTML });
    }
    if (gState.gender !== 'M' && femaleCostItems().some(function (it) { return isNeed(it.status); })) {
      IMG_JOBS.push({ risk: true, tag: '여성 암 치료비', icon: '🎀', title: '여성 암 1위 유방암 — 표적항암 치료비',
        desc: statusLine(femaleCostItems()), file: 'female-cost.png', build: buildFemaleCostImageHTML });
    }
    if (gState.gender !== 'F' && maleCostItems().some(function (it) { return isNeed(it.status); })) {
      IMG_JOBS.push({ risk: true, tag: '남성 암 치료비', icon: '🎯', title: '남성 암 1위 전립선암 — 치료 선택지·비용',
        desc: statusLine(maleCostItems()), file: 'male-cost.png', build: buildMaleCostImageHTML });
    }

    
    {
      var stg = cancerStageData();
      var stgNeed = stg.filter(function (s) { return s.needN > 0; }).length;
      IMG_JOBS.push({ risk: true, tag: '치료 단계별 담보', icon: '🧭', title: '암 치료 단계별 담보 점검',
        desc: '4단계 중 ' + stgNeed + '단계 점검 필요 · ' + stg.map(function (s) { return s.short + (s.needN ? ' ⚠' : ' ✓'); }).join(' / '),
        file: 'cancer-stage.png', build: buildCancerStageImageHTML });
    }

    // ① 상태 맞춤 이미지 (암·뇌·심장·실비·화재·운전자)
    var cc = RISK_CFG.cancer;
    
    ['brain', 'heart'].forEach(function (kind) {
      var c = RISK_CFG[kind];
      IMG_JOBS.push({ risk: true, tag: '통계 + 보장범위', icon: c.icon, title: c.jobTitle, desc: statusLine(items(c.rows)), file: kind + '.png',
        build: function () { return buildDiseaseImageHTML(kind); } });
    });
    IMG_JOBS.push({ risk: true, tag: '예시표', icon: MED_CFG.icon, title: MED_CFG.jobTitle,
      desc: statusLine(items(MED_CFG.rows.slice(0, 4))), file: 'medical.png', build: buildMedImageHTML });
    IMG_JOBS.push({ risk: true, tag: '법 개정 + 예시표', icon: FIRE_CFG.icon, title: FIRE_CFG.jobTitle,
      desc: '일상생활배상책임 ' + statusMeta(rowState(FIRE_CFG.liabLabels[0]).status).label + ' · 화재벌금 ' + statusMeta(rowState(FIRE_CFG.fineLabel).status).label
        + (rowState(FIRE_CFG.fireLiabLabel).exists ? ' · 실화배상 ' + statusMeta(rowState(FIRE_CFG.fireLiabLabel).status).label : ''),
      file: 'fire.png', build: buildFireImageHTML });
    IMG_JOBS.push({ risk: true, tag: '법 개정 타임라인', icon: DRIVER_CFG.icon, title: DRIVER_CFG.jobTitle,
      desc: (driverStartsOf().length ? '운전자 담보 가입 ' + driverStartsOf()[0].start + ' · ' : '운전자 담보 가입 이력 없음 · ') + statusLine(items(DRIVER_CFG.rows).slice(0, 2)),
      file: 'driver.png', build: buildDriverImageHTML });

    // ② 위 이미지에 이미 담긴 항목은 일반 점검 이미지에서 제외
    var covered = {};
    [RISK_CFG.cancer.rows, RISK_CFG.brain.rows, RISK_CFG.heart.rows, MED_CFG.rows, DRIVER_CFG.rows].forEach(function (rs) {
      rs.forEach(function (d) { covered[d[0]] = true; });
    });
    FIRE_CFG.liabLabels.concat([FIRE_CFG.fineLabel, FIRE_CFG.fireLiabLabel]).forEach(function (l) { covered[l] = true; });

    var order = [], byCat = {};
    exState.rows.forEach(function (r) {
      if (covered[r.label]) return;
      var c = r.cat || '기타';
      if (!byCat[c]) { byCat[c] = []; order.push(c); }
      byCat[c].push(r);
    });
    order.forEach(function (c) {
      if (CAT_IMG_SKIP.indexOf(c) >= 0) return;   // 항암 치료비는 4단계 '필수 보장' 이미지에 포함
      var list = byCat[c], parts = Math.ceil(list.length / CAT_IMG_MAX);
      for (var p = 0; p < parts; p++) {
        (function (p) {
          var chunk = list.slice(p * CAT_IMG_MAX, (p + 1) * CAT_IMG_MAX);
          var n = { low: 0, unregistered: 0, excess: 0 };
          chunk.forEach(function (r) { if (n[r.status] !== undefined) n[r.status]++; });
          var bits = [];
          if (n.low) bits.push('부족 ' + n.low);
          if (n.unregistered) bits.push('미가입 ' + n.unregistered);
          if (n.excess) bits.push('과잉 ' + n.excess);
          IMG_JOBS.push({ risk: false, icon: '📋',
            title: c + (parts > 1 ? ' (' + (p + 1) + '/' + parts + ')' : ''),
            desc: (bits.length ? bits.join(' · ') : '모두 적정/기준없음') + ' · 항목 ' + chunk.length + '개',
            file: '보장분석_' + c + '_' + (p + 1) + '.png',
            build: function () { return buildCategoryImageHTML(c, chunk, p, parts); } });
        })(p);
      }
    });

    if (!peerFirst) { IMG_JOBS.push(peerJob); IMG_JOBS.push(healthyJob); IMG_JOBS.push(renJob); }

    // ⭐ 추천: 카테고리 기준으로 1장을 맨 위로
    // 보장과잉·또래 고객에게 부족(암 등) 카드를 추천하지 않고 보험료 비교 카드를 우선한다.
    function needScore(labels) {
      return labels.reduce(function (n, lb) {
        var s = rowState(lb).status;
        return n + (s === 'unregistered' ? 2 : s === 'low' ? 1 : 0);
      }, 0);
    }
    var cat = gState.category || '';
    var scoreByFile = {
      'cancer-cost.png':  needScore(RISK_CFG.cancer.rows.map(function (d) { return d[0]; })),
      'brain.png':   needScore(RISK_CFG.brain.rows.map(function (d) { return d[0]; })),
      'heart.png':   needScore(RISK_CFG.heart.rows.map(function (d) { return d[0]; })),
      'medical.png': needScore(MED_CFG.rows.slice(0, 4).map(function (d) { return d[0]; })),
      'peer.png': 0, 'healthy.png': 0, 'renewal.png': 0
    };
    if (cat === '실비부족') scoreByFile['medical.png'] += 100;
    if (cat === '보장과잉' || cat === '또래월보험비교') {
      scoreByFile['peer.png'] = 100;
      scoreByFile['healthy.png'] = 60;
      scoreByFile['renewal.png'] = 40;
      scoreByFile['cancer-cost.png'] = scoreByFile['brain.png'] = scoreByFile['heart.png'] = scoreByFile['medical.png'] = 0;
    }
    var bestIdx = -1, bestScore = 0;
    IMG_JOBS.forEach(function (j, i) {
      var sc = scoreByFile[j.file];
      if (sc > bestScore) { bestScore = sc; bestIdx = i; }
    });
    if (bestIdx >= 0) {
      var topJob = IMG_JOBS.splice(bestIdx, 1)[0];
      topJob.recommended = true;
      IMG_JOBS.unshift(topJob);
    }
  }

  function renderImageJobs() {
    var wrap = document.getElementById('rptex-img-jobs');
    if (!wrap) return;
    buildImageJobs();
    wrap.innerHTML = IMG_JOBS.map(function (j, i) {
      return '<div class="rptex-job' + (j.risk ? ' rptex-job-risk' : '') + (j.recommended ? ' rptex-job-rec' : '') + '">'
        + '<div class="rptex-job-ico">' + j.icon + '</div>'
        + '<div class="rptex-job-main"><div class="rptex-job-title">' + (j.recommended ? '<span class="rptex-job-recbadge">⭐ 추천</span>' : '') + esc(j.title) + (j.risk ? '<span class="rptex-job-tag">' + esc(j.tag || '상태별 맞춤') + '</span>' : '') + '</div>'
        + '<div class="rptex-job-desc">' + esc(j.desc) + '</div></div>'
        + '<button class="btn-action" style="width:auto;padding:8px 14px;flex:none;background:#3182F6;color:#fff;" onclick="window.rptExPreviewImageJob(' + i + ')">👁 미리보기</button>'
        + '<button class="btn-action" style="width:auto;padding:8px 16px;flex:none;background:#3182F6;" id="rptex-job-btn-' + i + '" onclick="window.rptExCopyImageJob(' + i + ')"><i class="bi bi-image"></i> 이미지 복사</button>'
        + '</div>';
    }).join('');
  }

  window.rptExCopyImageJob = async function (i) {
    var job = IMG_JOBS[i];
    if (!job || !gState) { alert('분석표가 없습니다.'); return false; }
    var btn = document.getElementById('rptex-job-btn-' + i);
    if (btn) { btn.textContent = '⏳ 생성 중...'; btn.disabled = true; }
    try {
      if (!window.html2canvas) {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      }
      var ok = await copyHtmlAsImage(job.build(), '#F2F4F6', job.file || '보장분석.png',
        '✅ ' + job.title + ' 이미지가 복사되었습니다!\n카카오톡 채팅창에 바로 붙여넣기(Ctrl+V) 하세요.');
      btn = document.getElementById('rptex-job-btn-' + i);
      if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 이미지 복사'; btn.disabled = false; }
      return ok !== false;
    } catch (err) {
      console.error(err);
      alert('이미지 생성 실패: ' + err.message);
    }
    btn = document.getElementById('rptex-job-btn-' + i);
    if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 이미지 복사'; btn.disabled = false; }
    return false;
  };

    // ─── 니즈환기 카드 미리보기 (모달) ───
  var previewIdx = -1;

  function ensurePreviewModal() {
    var m = document.getElementById('rptex-preview-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'rptex-preview-modal';
    m.className = 'rptex-pv-overlay';
    m.innerHTML =
        '<div class="rptex-pv-box">'
      +   '<div class="rptex-pv-head">'
      +     '<div class="rptex-pv-title" id="rptex-pv-title"></div>'
      +     '<button type="button" class="rptex-pv-x" onclick="window.rptExClosePreview()">✕</button>'
      +   '</div>'
      +   '<div class="rptex-pv-body" id="rptex-pv-body"><div class="rptex-pv-scale" id="rptex-pv-scale"></div></div>'
      +   '<div class="rptex-pv-foot">'
      +     '<button type="button" class="rptex-tab-next" onclick="window.rptExPreviewStep(-1)">← 이전</button>'
      +     '<span class="rptex-pv-count" id="rptex-pv-count"></span>'
      +     '<button type="button" class="rptex-tab-next" onclick="window.rptExPreviewStep(1)">다음 →</button>'
      +     '<button type="button" class="btn-action" style="width:auto;padding:9px 20px;background:#3182F6;margin-left:auto;" id="rptex-pv-copy" onclick="window.rptExPreviewCopy()"><i class="bi bi-image"></i> 이미지 복사</button>'
      +   '</div>'
      + '</div>';
    m.addEventListener('click', function (e) { if (e.target === m) window.rptExClosePreview(); });
    document.body.appendChild(m);
    return m;
  }

  function renderPreview() {
    var job = IMG_JOBS[previewIdx];
    if (!job || !gState) return;
    document.getElementById('rptex-pv-title').textContent = job.icon + ' ' + job.title;
    document.getElementById('rptex-pv-count').textContent = (previewIdx + 1) + ' / ' + IMG_JOBS.length;

    var body = document.getElementById('rptex-pv-body');
    var scaleBox = document.getElementById('rptex-pv-scale');
    scaleBox.innerHTML = job.build();
    var node = scaleBox.firstElementChild;
    if (node) {
      var avail = body.clientWidth - 24;
      var w = node.offsetWidth || 640;
      var s = Math.min(1, avail / w);
      node.style.transformOrigin = 'top left';
      node.style.transform = 'scale(' + s + ')';
      scaleBox.style.width = Math.round(w * s) + 'px';
      scaleBox.style.height = Math.round(node.offsetHeight * s) + 'px';
    }
    body.scrollTop = 0;
  }

  window.rptExPreviewImageJob = function (i) {
    if (!gState || !IMG_JOBS[i]) return;
    previewIdx = i;
    var m = ensurePreviewModal();
    m.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    renderPreview();
  };

  window.rptExPreviewStep = function (d) {
    if (!IMG_JOBS.length) return;
    previewIdx = (previewIdx + d + IMG_JOBS.length) % IMG_JOBS.length;
    renderPreview();
  };

  window.rptExClosePreview = function () {
    var m = document.getElementById('rptex-preview-modal');
    if (m) m.style.display = 'none';
    document.body.style.overflow = '';
    var sc = document.getElementById('rptex-pv-scale');
    if (sc) sc.innerHTML = '';
  };

  window.rptExPreviewCopy = async function () {
    var job = IMG_JOBS[previewIdx];
    if (!job) return;
    var btn = document.getElementById('rptex-pv-copy');
    if (btn) { btn.textContent = '⏳ 생성 중...'; btn.disabled = true; }
    try {
      if (!window.html2canvas) {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      }
      await copyHtmlAsImage(job.build(), '#F2F4F6', job.file || '보장분석.png',
        '✅ ' + job.title + ' 이미지가 복사되었습니다!\n카카오톡 채팅창에 바로 붙여넣기(Ctrl+V) 하세요.');
    } catch (err) {
      console.error(err);
      alert('이미지 생성 실패: ' + err.message);
    }
    btn = document.getElementById('rptex-pv-copy');
    if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 이미지 복사'; btn.disabled = false; }
  };

  // ESC로 닫기, 좌우 방향키로 이전/다음
  document.addEventListener('keydown', function (e) {
    var m = document.getElementById('rptex-preview-modal');
    if (!m || m.style.display === 'none') return;
    if (e.key === 'Escape') window.rptExClosePreview();
    else if (e.key === 'ArrowRight') window.rptExPreviewStep(1);
    else if (e.key === 'ArrowLeft') window.rptExPreviewStep(-1);
  });

// ================================================================
  // ✅ (보관용) 전체 한 장 이미지 — 요약형 / 전체 상세표
  //   · 요약형: 부족/미가입/과잉 항목을 큰 카드 2열로
  //   · 전체 상세표: 모든 항목을 표로 (길어서 카톡에서 잘릴 수 있음)
  // ================================================================

  // 요약형 이미지 HTML
  function buildSummaryImageHTML() {
    var rows = exState.rows.filter(function(r){ return r.status !== 'none'; });
    var total = gState.premiums.reduce(function(s,p){ return s+(p.amount||0); }, 0);
    var level = evalLevel(gState.age || 40, total);

    var cnt = { low: 0, unregistered: 0, excess: 0, ok: 0 };
    rows.forEach(function(r){ if (cnt[r.status] !== undefined) cnt[r.status]++; });

    function statBox(key, label) {
      var m = ROW_STATUS_META[key];
      return '<div style="flex:1;background:#fff;border-radius:16px;padding:14px 6px;text-align:center;margin:0 4px;">'
        + '<div style="font-size:30px;font-weight:800;color:' + m.color + ';line-height:1.1;">' + cnt[key] + '</div>'
        + '<div style="font-size:13px;font-weight:700;color:#6B7684;margin-top:4px;">' + label + '</div>'
        + '</div>';
    }

    function itemCard(r) {
      var m = ROW_STATUS_META[r.status];
      var rec = r.recommend;
      var pct = rec ? Math.min(100, Math.round((r.customerSum || 0) / rec * 100)) : ((r.customerSum || 0) > 0 ? 100 : 0);
      var nowTxt = r.customerSum ? r.customerSum.toLocaleString() + '만원' : '미가입';
      var recTxt = rec !== undefined ? ' / 권장 ' + rec.toLocaleString() + '만원' : '';
      return '<div style="width:48.5%;box-sizing:border-box;background:#fff;border-radius:16px;padding:16px 16px 14px;margin-bottom:12px;">'
        + '<div style="display:flex;justify-content:space-between;align-items:flex-start;">'
          + '<div style="font-size:16px;font-weight:800;color:#191F28;line-height:1.35;padding-right:8px;">' + esc(r.label) + '</div>'
          + '<div style="flex:none;background:' + m.bg + ';color:' + m.color + ';font-weight:800;font-size:12.5px;border-radius:12px;padding:4px 11px;">' + m.label + '</div>'
        + '</div>'
        + '<div style="font-size:11.5px;color:#8B95A1;margin-top:2px;">' + esc(r.cat || '') + '</div>'
        + '<div style="height:8px;background:#EEF1F4;border-radius:4px;margin:12px 0 8px;overflow:hidden;">'
          + '<div style="height:8px;width:' + pct + '%;background:' + m.color + ';border-radius:4px;"></div>'
        + '</div>'
        + '<div style="font-size:13.5px;font-weight:700;color:#334155;">현재 ' + nowTxt
          + '<span style="font-weight:500;color:#8B95A1;font-size:12.5px;">' + recTxt + '</span></div>'
        + '</div>';
    }

    function section(key, title) {
      var list = rows.filter(function(r){ return r.status === key; });
      if (!list.length) return '';
      var m = ROW_STATUS_META[key];
      return '<div style="margin-top:18px;">'
        + '<div style="font-size:16px;font-weight:800;color:' + m.color + ';margin:0 2px 10px;">' + title + ' <span style="color:#8B95A1;font-weight:600;font-size:14px;">' + list.length + '개</span></div>'
        + '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;">' + list.map(itemCard).join('') + '</div>'
        + '</div>';
    }

    var problemHtml = section('low', '🔴 부족한 보장') + section('unregistered', '⚪ 미가입 보장') + section('excess', '🟠 과잉 보장');
    if (!problemHtml) {
      problemHtml = '<div style="margin-top:18px;background:#fff;border-radius:16px;padding:22px;text-align:center;font-size:15px;font-weight:700;color:#3182F6;">모든 항목이 적정 수준이에요 👍</div>';
    }

    var okList = rows.filter(function(r){ return r.status === 'ok'; });
    var okHtml = '';
    if (okList.length) {
      okHtml = '<div style="margin-top:8px;background:#fff;border-radius:16px;padding:16px 16px 6px;">'
        + '<div style="font-size:15px;font-weight:800;color:#3182F6;margin-bottom:10px;">✅ 적정한 보장 <span style="color:#8B95A1;font-weight:600;font-size:14px;">' + okList.length + '개</span></div>'
        + '<div style="display:flex;flex-wrap:wrap;">'
        + okList.map(function(r){
            return '<div style="background:#EFF6FF;color:#1D5FD0;font-size:13px;font-weight:700;border-radius:12px;padding:6px 12px;margin:0 8px 10px 0;">' + esc(r.label) + '</div>';
          }).join('')
        + '</div></div>';
    }

    return '<div style="width:' + IMG_WIDTH + 'px;min-height:' + IMG_MIN_HEIGHT + 'px;box-sizing:border-box;background:#F2F4F6;border-radius:24px;padding:24px;font-family:' + IMG_FONT + ';">'
      + '<div style="background:linear-gradient(135deg,#001E42,#0B3A6F);color:#fff;border-radius:18px;padding:24px 26px;">'
        + '<div style="font-size:22px;font-weight:800;letter-spacing:-0.3px;">' + esc(gState.customerName) + '님 보장 분석 리포트</div>'
        + '<div style="display:flex;margin-top:12px;">'
          + '<div style="font-size:15px;opacity:.92;margin-right:22px;">💰 월납 ' + total.toLocaleString() + '원</div>'
          + '<div style="font-size:15px;opacity:.92;">' + level.emoji + ' 연령 대비 ' + level.label + '</div>'
        + '</div>'
      + '</div>'
      + '<div style="display:flex;margin:14px -4px 0;">'
        + statBox('low', '부족') + statBox('unregistered', '미가입') + statBox('excess', '과잉') + statBox('ok', '적정')
      + '</div>'
      + problemHtml
      + okHtml
      + '<div style="padding:12px 4px 0;font-size:11.5px;color:#94A3B8;line-height:1.6;">' + esc(IMG_DISCLAIMER) + '</div>'
      + '</div>';
  }

  // 전체 상세표 이미지 HTML (기존 방식)
  function buildFullTableImageHTML() {
    var total = gState.premiums.reduce(function(s,p){ return s+(p.amount||0); }, 0);
    var level = evalLevel(gState.age || 40, total);

    var spans = {}, last = null, si = 0;
    exState.rows.forEach(function(r, i) {
      if (r.cat !== last) { if (last !== null) spans[si] = i - si; last = r.cat; si = i; }
    });
    if (last !== null) spans[si] = exState.rows.length - si;

    var rowsHtml = '';
    exState.rows.forEach(function(r, i) {
      var meta    = ROW_STATUS_META[r.status] || ROW_STATUS_META.none;
      var stColor = meta.color;
      var stBg    = meta.bg;
      var stLbl   = meta.label;
      rowsHtml += '<tr>';
      if (spans[i] !== undefined) {
        rowsHtml += '<td rowspan="' + spans[i] + '" style="background:#F8FAFC;font-weight:700;color:#001E42;text-align:center;padding:12px 10px;border:1px solid #E2E8F0;font-size:13px;">' + esc(r.cat) + '</td>';
      }
      rowsHtml += '<td style="text-align:left;padding:12px 16px;font-weight:600;color:#334155;border:1px solid #E2E8F0;font-size:13px;">' + esc(r.label) + '</td>';
      rowsHtml += '<td style="text-align:right;padding:12px 16px;border:1px solid #E2E8F0;font-size:13px;' + ((r.status==='low'||r.status==='excess')?'color:'+stColor+';font-weight:700;':'color:#334155;') + '">' + (r.customerSum ? r.customerSum.toLocaleString()+'만원' : '-') + '</td>';
      rowsHtml += '<td style="text-align:right;padding:12px 16px;color:#94A3B8;border:1px solid #E2E8F0;font-size:13px;">' + (r.recommend !== undefined ? r.recommend.toLocaleString()+'만원' : '-') + '</td>';
      rowsHtml += '<td style="text-align:center;padding:10px;border:1px solid #E2E8F0;"><span style="display:inline-block;background:' + stBg + ';color:' + stColor + ';font-weight:800;font-size:12px;padding:4px 14px;border-radius:20px;">' + stLbl + '</span></td>';
      rowsHtml += '</tr>';
    });

    return '<div style="width:660px;background:#fff;border-radius:18px;overflow:hidden;font-family:' + IMG_FONT + ';box-shadow:0 1px 3px rgba(0,0,0,0.06);">'
      + '<div style="background:linear-gradient(135deg,#001E42,#0B3A6F);color:#fff;padding:26px 28px;">'
        + '<div style="font-size:18px;font-weight:800;letter-spacing:-0.3px;">' + esc(gState.customerName) + '님 보장 분석 리포트</div>'
        + '<div style="display:flex;gap:18px;margin-top:10px;">'
          + '<div style="font-size:13px;opacity:.85;">💰 월납 ' + total.toLocaleString() + '원</div>'
          + '<div style="font-size:13px;opacity:.85;">' + level.emoji + ' 연령 대비 ' + level.label + '</div>'
        + '</div>'
      + '</div>'
      + '<table style="width:100%;border-collapse:collapse;">'
        + '<thead><tr>'
          + '<th style="background:#F1F5F9;padding:12px 10px;border:1px solid #E2E8F0;color:#334155;font-size:12px;">대분류</th>'
          + '<th style="background:#F1F5F9;padding:12px 16px;border:1px solid #E2E8F0;color:#334155;font-size:12px;text-align:left;">소분류</th>'
          + '<th style="background:#F1F5F9;padding:12px 16px;border:1px solid #E2E8F0;color:#334155;font-size:12px;text-align:right;">고객 보장합산</th>'
          + '<th style="background:#F1F5F9;padding:12px 16px;border:1px solid #E2E8F0;color:#334155;font-size:12px;text-align:right;">권장 기준</th>'
          + '<th style="background:#F1F5F9;padding:12px 10px;border:1px solid #E2E8F0;color:#334155;font-size:12px;">상태</th>'
        + '</tr></thead>'
        + '<tbody>' + rowsHtml + '</tbody>'
      + '</table>'
      + '<div style="padding:16px 28px;font-size:11.5px;color:#94A3B8;background:#F8FAFC;line-height:1.6;">' + esc(IMG_DISCLAIMER) + '</div>'
    + '</div>';
  }

  window.rptExCopyTableImage = async function() {
    if (!exState.rows.length || !gState) return alert('분석표가 없습니다.');

    var btn = document.getElementById('rptex-img-copy-btn');
    var modeEl = document.getElementById('rptex-img-mode');
    var mode = (modeEl && modeEl.value) || 'summary';
    if (btn) { btn.textContent = '⏳ 이미지 생성 중...'; btn.disabled = true; }

    try {
      if (!window.html2canvas) {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      }
      var html = mode === 'full' ? buildFullTableImageHTML() : buildSummaryImageHTML();
      var bg   = mode === 'full' ? '#ffffff' : '#F2F4F6';
      await copyHtmlAsImage(html, bg, '보장분석표.png',
        '✅ 분석표 이미지가 복사되었습니다!\n카카오톡 채팅창에 바로 붙여넣기(Ctrl+V) 하세요.');
    } catch(err) {
      console.error(err);
      alert('이미지 생성 실패: ' + err.message);
    }
    if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 분석표 이미지 복사'; btn.disabled = false; }
  };

  // ─── 필수 보장 분석 카드 → 이미지 복사 (카톡 전송용) ───
  window.rptExCopyEssentialImage = async function() {
    if (!gState) { alert('먼저 토스 CRM 화면을 붙여넣어 분석해주세요.'); return false; }

    var btn = document.getElementById('rptex-ess-img-copy-btn');
    if (btn) { btn.innerHTML = '⏳ 이미지 생성 중...'; btn.disabled = true; }

    try {
      if (!window.html2canvas) {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      }

      function statusColor(status) {
        if (status === '적정') return { bg: '#E8F3FF', text: '#3182F6' };
        if (status === '부족') return { bg: '#FFF0F0', text: '#F04452' };
        if (status === '과잉') return { bg: '#FFF7E8', text: '#D97706' };
        return { bg: '#F2F4F6', text: '#8B95A1' }; // 미가입
      }

      var groupsHtml = ESSENTIAL_GROUPS.map(function(g) {
        var cols = 4;
        var itemsHtml = g.items.map(function(it) {
          var c = statusColor(it.status);
          return '<div style="display:flex;flex-direction:column;align-items:center;text-align:center;min-width:0;">'
            + '<div style="font-size:14px;font-weight:700;color:#191F28;margin-bottom:6px;white-space:nowrap;">' + esc(it.name) + '</div>'
            + '<div style="font-size:12.5px;color:#8B95A1;font-weight:500;margin-bottom:10px;">' + esc(it.amount || '미가입') + '</div>'
            + '<div style="background:' + c.bg + ';color:' + c.text + ';font-weight:800;font-size:13px;border-radius:14px;padding:9px 0;width:100%;max-width:104px;">' + esc(it.status) + '</div>'
            + '</div>';
        }).join('');
        return '<div style="background:#fff;border:1px solid #EDF0F3;border-radius:24px;padding:26px 24px;margin-bottom:16px;">'
          + '<div style="font-size:17px;font-weight:800;color:#191F28;margin-bottom:2px;">' + esc(g.title) + '</div>'
          + '<div style="font-size:12.5px;color:#6B7684;margin-bottom:22px;">' + esc(g.desc) + '</div>'
          + '<div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:26px 16px;">' + itemsHtml + '</div>'
          + '</div>';
      }).join('');
      var html = '<div style="width:' + IMG_WIDTH + 'px;min-height:' + IMG_MIN_HEIGHT + 'px;box-sizing:border-box;background:#F2F4F6;border-radius:24px;padding:26px;font-family:\'Malgun Gothic\',\'Apple SD Gothic Neo\',\'Noto Sans KR\',sans-serif;">'
        + '<div style="font-size:17px;font-weight:800;color:#191F28;margin:4px 4px 18px;letter-spacing:-0.2px;">' + esc(gState.customerName) + '님의 필수 보장 분석</div>'
        + groupsHtml
        + '<div style="padding:10px 6px 2px;font-size:11px;color:#94A3B8;line-height:1.6;">' + esc(IMG_DISCLAIMER) + '</div>'
        + '</div>';

      var wrapper = document.createElement('div');
      wrapper.style.cssText = 'position:fixed;left:-9999px;top:0;';
      wrapper.innerHTML = html;
      document.body.appendChild(wrapper);

      var canvas = await captureLightCanvas(wrapper.firstElementChild, {
        scale: 2.5,
        useCORS: true,
        backgroundColor: '#F2F4F6',
        logging: false,
      });
      document.body.removeChild(wrapper);

      var ok = await new Promise(function (resolve) {
        canvas.toBlob(async function(blob) {
          try {
            await navigator.clipboard.write([
              new ClipboardItem({ 'image/png': blob })
            ]);
            showToast('✅ 필수 보장 분석 이미지가 복사되었습니다!\n카카오톡 채팅창에 바로 붙여넣기(Ctrl+V) 하세요.');
            resolve(true);
          } catch(e) {
            var a = document.createElement('a');
            a.href = canvas.toDataURL('image/png');
            a.download = '필수보장분석.png';
            a.click();
            alert('📥 클립보드 복사가 차단되어 이미지를 다운로드했습니다.\n다운로드된 이미지를 카카오톡에 첨부해주세요.');
            resolve(false);
          }
        }, 'image/png');
      });
      if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 필수보장 이미지 복사'; btn.disabled = false; }
      return ok;
    } catch(err) {
      console.error(err);
      alert('이미지 생성 실패: ' + err.message);
      if (btn) { btn.innerHTML = '<i class="bi bi-image"></i> 필수보장 이미지 복사'; btn.disabled = false; }
      return false;
    }
  };

  // ─── 초기화: 다른 고객을 입력하기 위해 모든 화면/상태를 처음 상태로 ───
  window.rptExReset = function() {
    exState = { customerName:'', companies:[], rows:[], premiumAmounts:[], gender:'', driverStarts:[], sangryeongDate:'' };
    gState  = null;
    window.__gaonAnalysisLoaded=false; if(window.__gaonSyncAnalysisCollapse)window.__gaonSyncAnalysisCollapse();
    custInfo = null;
    livingManual = false;
    IMG_JOBS = [];
    ESSENTIAL_GROUPS = cloneEssentialTemplate();

    var r = document.getElementById('rptex-result'); if (r) r.style.display = 'none';
    var dt = document.getElementById('rptex-apply-dt'); if (dt) dt.value = '';
    var ageEl = document.getElementById('rptex-age'); if (ageEl) ageEl.value = 40;
    var catEl = document.getElementById('rptex-category'); if (catEl) catEl.selectedIndex = 0;
    var genEl = document.getElementById('rptex-gender'); if (genEl) genEl.value = '';
    var livEl = document.getElementById('rptex-living'); if (livEl) livEl.value = LIVING_COST_MAN;
    var livLbl = document.getElementById('rptex-living-label'); if (livLbl) livLbl.textContent = '월 생활비(만원)';
    var modeEl = document.getElementById('rptex-img-mode'); if (modeEl) modeEl.selectedIndex = 0;

    // 이전 고객의 멘트/표가 남지 않도록 비우기
    ['rptex-flow-greet', 'rptex-flow-time', 'rptex-flow-q', 'rptex-flow-imgmsg'].forEach(function(id) {
      var el = document.getElementById(id); if (el) el.value = '';
    });
    var tbl = document.getElementById('rptex-table'); if (tbl) tbl.innerHTML = '';
    var ptb = document.getElementById('rptex-premium-tbody'); if (ptb) ptb.innerHTML = '';
    var jobs = document.getElementById('rptex-img-jobs'); if (jobs) jobs.innerHTML = '';
    var imgMsg = document.getElementById('rptex-flow-imgmsg'); if (imgMsg) delete imgMsg.dataset.dirty;
    var metaWarn = document.getElementById('rptex-meta-warn'); if (metaWarn) { metaWarn.style.display = 'none'; metaWarn.textContent = ''; }

    var ageGuideBody = document.getElementById('rptex-ageguide-body');
    var ageGuideBtn  = document.getElementById('rptex-ageguide-toggle-btn');
    if (ageGuideBody) ageGuideBody.style.display = 'none';
    if (ageGuideBtn) ageGuideBtn.classList.remove('open');

    ['rptex-checklist','rptex-contracts','rptex-step3-head','rptex-report-link'].forEach(function(id){var el=document.getElementById(id);if(el)el.innerHTML='';});
    var fw0=document.getElementById('rptex-flow-wrap'); if(fw0)fw0.style.display='none';
    window.__rptexCheckLeft=0;
    var cb=document.getElementById('rptex-call-float'); if(cb){cb.disabled=true;cb.classList.remove('is-ready');cb.title='분석 후 사용할 수 있어요';}
    crmPasteReset();
    window.rptExSwitchTab(1, true);
    setCrmCollapsed(false);

    // 붙여넣기 칸으로 이동 + 포커스
    var card = document.getElementById('rptex-crm-card');
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var ta = document.getElementById('rptex-crm-text'); if (ta) ta.focus();
  };

  // ================================================================
  window.rptExSeqRefresh=function(){}; // v506 순서대로 복사 제거(구버전 핸들러 호환용 no-op)

  function esc(str) {
    return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

})();