// ==========================================
// [청구하기 - 보험사 선택 화면 전역 로직]
// ==========================================
window.selectedClaimInsurance = "";      // 대표(첫 번째) 보험사 — 기존 코드 호환용
window.selectedClaimInsurances = [];     // [신규] 여러 보험사 동시 청구: 선택된 보험사 목록(선택 순서)

// 선택 상태 → 대표값/버튼/카드 표시 동기화
window._syncClaimSelection = function() {
    const list = window.selectedClaimInsurances;
    window.selectedClaimInsurance = list[0] || "";
    const nextBtn = document.getElementById('next-step-btn');
    if (!nextBtn) return;
    if (list.length === 0) {
        nextBtn.disabled = true;
        nextBtn.style.background = '#E5E8EB';
        nextBtn.style.color = '#8B95A1';
        nextBtn.style.cursor = 'not-allowed';
        nextBtn.innerText = '보험사를 선택해주세요';
        return;
    }
    nextBtn.disabled = false;
    nextBtn.style.background = '#2563EB';
    nextBtn.style.color = 'white';
    nextBtn.style.cursor = 'pointer';
    nextBtn.innerText = list.length === 1 ? list[0] + ' 청구 진행하기' : `${list[0]} 외 ${list.length - 1}곳 청구 진행하기 (총 ${list.length}곳)`;
    nextBtn.onclick = function() {
        window.currentDraftId = null;
        window.navigateTo('page-claim-form');
    };
};

window.claimCompanyLabel = function() {
    const list = window.selectedClaimInsurances;
    if (!list.length) return window.selectedClaimInsurance || '선택안됨';
    return list.length === 1 ? list[0] : `${list[0]} 외 ${list.length - 1}곳`;
};

window.switchClaimTab = function(clickedBtn, targetGridId) {
    const parent = clickedBtn.parentElement;
    parent.querySelectorAll('button').forEach(btn => {
        btn.classList.remove('active');
        btn.style.background = 'transparent';
        btn.style.color = '#8B95A1';
        btn.style.border = 'none';
        btn.style.boxShadow = 'none';
    });
    clickedBtn.classList.add('active');
    clickedBtn.style.background = 'white';
    clickedBtn.style.color = '#2563EB';
    clickedBtn.style.border = '1px solid #2563EB';
    clickedBtn.style.boxShadow = '0 2px 4px rgba(0,0,0,0.05)';
    document.querySelectorAll('.ins-grid-container').forEach(grid => {
        grid.style.display = 'none';
    });
    const targetGrid = document.getElementById(targetGridId);
    if (targetGrid) {
        targetGrid.style.display = (targetGridId === 'grid-liability') ? 'block' : 'grid';
    }
    // [변경] 여러 보험사 선택을 위해 탭을 옮겨도 선택 상태를 유지합니다.
};

window.resetClaimSelection = function() {
    window.selectedClaimInsurances = [];
    window.selectedClaimInsurance = "";
    document.querySelectorAll('.ins-select-card').forEach(card => {
        card.style.borderColor = '#E5E8EB';
        card.style.background = 'white';
    });
    const nextBtn = document.getElementById('next-step-btn');
    if (nextBtn) {
        nextBtn.disabled = true;
        nextBtn.style.background = '#E5E8EB';
        nextBtn.style.color = '#8B95A1';
        nextBtn.style.cursor = 'not-allowed';
        nextBtn.innerText = '보험사를 선택해주세요';
    }
};

// [변경] 카드를 누르면 선택/해제(토글) — 여러 보험사를 동시에 고를 수 있습니다.
window.selectClaimCompany = function(cardElement, companyName) {
    const list = window.selectedClaimInsurances;
    const idx = list.indexOf(companyName);
    if (idx >= 0) {
        list.splice(idx, 1);
        cardElement.style.border = '1px solid #E5E8EB';
    } else {
        list.push(companyName);
        cardElement.style.border = '2px solid #2563EB';
    }
    cardElement.style.background = 'white';
    window._syncClaimSelection();
};

// ==========================================
// [청구서 작성 폼 - 캔버스 및 PDF 전역 로직]
// ==========================================

// ─── 보험사명 → PDF 파일명 매핑 테이블 (정식 명칭 100% 매치 완료) ───
// ⚠️ [2026-07-19] pages 값을 엑셀 자동 분석 결과로 갱신했습니다.
// pages > 1 인 회사는 window.MULTI_PAGE_COORDS에 좌표가 있으면
// processClaimPDF()에서 자동으로 generateMultiPagePDF()를 사용합니다.
// (엑셀에 시트가 없던 회사는 기존 pages:1 값을 그대로 두었습니다 —
//  교직원공제/새마을금고공제/수협공제/신한EZ손해보험/신협공제/우체국보험/
//  DB생명/iM생명/교보라이프플래닛생명/라이나생명/오렌지라이프/처브라이프생명/
//  푸르덴셜생명 등. 이 회사들은 실제 양식 페이지 수를 실측해서 넣어주세요.)
const CLAIM_PDF_MAP = {
    // 첨부된 forms.zip의 실제 PDF 파일명 및 실제 PDF 페이지 수 기준
    '현대해상':          { file: 'hyundai', pages: 5 },
    'AIG손해보험':       { file: null, pages: 0, unavailable: true },
    'AXA손해보험':       { file: null, pages: 0, unavailable: true },
    'DB손해보험':        { file: 'db', pages: 7 },
    'KB손해보험':        { file: 'kb', pages: 5 },
    'NH농협손해보험':    { file: 'nh', pages: 8 },
    '교직원공제':        { file: null, pages: 0, unavailable: true },
    '라이나손해보험':    { file: 'lina', pages: 4 },
    '롯데손해보험':      { file: 'lotte', pages: 7 },
    '메리츠화재':        { file: 'meritz', pages: 5 },
    '삼성화재':          { file: 'samsung', pages: 9 },
    '새마을금고공제':    { file: 'mg', pages: 6 },
    '수협공제':          { file: null, pages: 0, unavailable: true },
    '신한EZ손해보험':    { file: null, pages: 0, unavailable: true },
    '신협공제':          { file: null, pages: 0, unavailable: true },
    '예별손해보험':      { file: null, pages: 0, unavailable: true },
    '우체국보험':        { file: null, pages: 0, unavailable: true },
    '하나손해보험':      { file: 'hana', pages: 6 },
    '한화손해보험':      { file: 'hanhwa', pages: 7 },
    '흥국화재':          { file: 'heungkuk', pages: 6 },

    'ABL생명':           { file: 'abllife', pages: 11 },
    'AIA생명':           { file: 'aialife', pages: 9 },
    'BNP파리바카디프생명': { file: null, pages: 0, unavailable: true },
    'DB생명':            { file: 'dblife', pages: 4 },
    'KB라이프생명':      { file: 'kblife', pages: 8 },
    'KDB생명':           { file: 'kdblife', pages: 5 },
    'NH농협생명':        { file: 'nhlife', pages: 5 },
    'iM생명':            { file: 'imlife', pages: 6 },
    '교보라이프플래닛생명': { file: null, pages: 0, unavailable: true },
    '교보생명':          { file: 'kyobolife', pages: 6 },
    '동양생명':          { file: 'dongyanglife', pages: 5 },
    '라이나생명':        { file: 'linalife', pages: 11 },
    '메트라이프생명':    { file: null, pages: 0, unavailable: true },
    '미래에셋생명':      { file: 'miraeassetlife', pages: 6 },
    '삼성생명':          { file: 'samsunglife', pages: 12 },
    '신한라이프':        { file: 'shinhanlife', pages: 4 },
    '오렌지라이프':      { file: null, pages: 0, unavailable: true },
    '처브라이프생명':    { file: 'chubblife', pages: 8 },
    '푸르덴셜생명':      { file: null, pages: 0, unavailable: true },
    '푸본현대생명':      { file: 'fubonlife', pages: 7 },
    '하나생명':          { file: 'hanalife', pages: 7 },
    '한화생명':          { file: 'hanhwalife', pages: 7 },
    '흥국생명':          { file: 'heungkuklife', pages: 6 }
};

// ─── 화면 초기화 ───
window.initClaimCanvas = function() {
    const company = window.selectedClaimInsurance || '선택안됨';
    const companyList = window.selectedClaimInsurances.length ? window.selectedClaimInsurances : [company];
    const titleEl = document.getElementById('claim-form-title');
    if (titleEl) titleEl.innerText = window.claimCompanyLabel() + ' 청구서 작성';

    // 👇 [수정된 로직] 노출이 필요한 보험사 이름을 이곳에 쉼표로 구분하여 추가하세요.
    const specialCompanies = ['DB손해보험', '현대해상', '메리츠화재']; 
    
    // 현재 선택된 보험사가 위 목록에 포함되어 있는지 확인
    const isSpecial = companyList.some(c => specialCompanies.includes(c));
    
    document.querySelectorAll('.special-company-field').forEach(el => {
        el.style.display = isSpecial ? 'block' : 'none';
    });

    // ✅ 주소(address)는 DB손해보험 양식에서만 사용하는 필드라 별도 클래스로 분리 노출
    const isDb = companyList.includes('DB손해보험');
    document.querySelectorAll('.db-only-field').forEach(el => {
        el.style.display = isDb ? 'block' : 'none';
    });

    window.initUiToggleGroups();
    window.initUiMultiToggleGroups();

    window.claimAttachments = [];
    window._renderClaimFileList();

    ['signature-pad', 'signature-pad-contractor', 'signature-pad-beneficiary', 'signature-pad-agent'].forEach(id => {
        const canvas = document.getElementById(id);
        if (!canvas) return;
        canvas.width = canvas.parentElement.offsetWidth;
        canvas.height = 200;
        const ctx = canvas.getContext('2d');
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#0F172A';
    });

     ['signature-pad', 'signature-pad-contractor', 'signature-pad-beneficiary', 'signature-pad-agent'].forEach(id => {
        const canvas = document.getElementById(id);
        if (!canvas) return;
        canvas.width = canvas.parentElement.offsetWidth;
        canvas.height = 200;
        const ctx = canvas.getContext('2d');
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#0F172A';
    });

    if (window.currentDraftId) {
        window._restoreDraftToForm(window.currentDraftId);
    }

    if (window.claimStepShow) window.claimStepShow(1);
    if (window.initClaimPhoneFormat) window.initClaimPhoneFormat();
};

// ─── 서명 그리기 ───
window._signDrawState = {};

function _signPlaceholderId(canvasId) {
    if (canvasId === 'signature-pad-contractor') return 'sign-placeholder-contractor';
    if (canvasId === 'signature-pad-beneficiary') return 'sign-placeholder-beneficiary';
    if (canvasId === 'signature-pad-agent')       return 'sign-placeholder-agent';
    return 'sign-placeholder';
}


window.startSign = function(e, canvasId) {
    canvasId = canvasId || 'signature-pad';
    if (e.type.includes('touch')) e.preventDefault();
    window._signDrawState[canvasId] = true;
    const ph = document.getElementById(_signPlaceholderId(canvasId));
    if (ph) ph.style.display = 'none';
    window.drawSign(e, canvasId);
};
window.stopSign = function(canvasId) {
    canvasId = canvasId || 'signature-pad';
    window._signDrawState[canvasId] = false;
    const canvas = document.getElementById(canvasId);
    if (canvas) canvas.getContext('2d').beginPath();
};
window.drawSign = function(e, canvasId) {
    canvasId = canvasId || 'signature-pad';
    if (!window._signDrawState[canvasId]) return;
    if (e.type.includes('touch')) e.preventDefault();
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
};
window.clearSignature = function(canvasId) {
    canvasId = canvasId || 'signature-pad';
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    const ph = document.getElementById(_signPlaceholderId(canvasId));
    if (ph) ph.style.display = 'block';
};

// ==========================================
// [사고 유형 토글 버튼 (.ui-toggle)]
// ==========================================
window.initUiToggleGroups = function() {
    document.querySelectorAll('.ui-toggle').forEach(group => {
        const targetId    = group.dataset.target;
        const hiddenInput = targetId ? document.getElementById(targetId) : null;
        const showTargetId = group.dataset.showTarget;
        const showWhen     = group.dataset.showWhen;

        const applyVisibility = (val) => {
            if (!showTargetId) return;
            const showEl = document.getElementById(showTargetId);
            if (showEl) showEl.style.display = showWhen.split(',').includes(val) ? 'block' : 'none';
};

        group.querySelectorAll('.toggle-btn').forEach(btn => {
            if (btn.dataset.toggleBound) return;
            btn.dataset.toggleBound = '1';
            btn.addEventListener('click', () => {
                group.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const val = btn.dataset.val || btn.innerText.trim();
                if (hiddenInput) hiddenInput.value = val;
                applyVisibility(val);
            });
        });

        if (showTargetId) {
            const activeBtn = group.querySelector('.toggle-btn.active');
            applyVisibility(activeBtn ? (activeBtn.dataset.val || activeBtn.innerText.trim()) : '');
        }
    });
};

// 안내방법 등 복수 선택 토글 (.ui-multi-toggle) — hidden input에 쉼표로 저장
window.initUiMultiToggleGroups = function() {
    document.querySelectorAll('.ui-multi-toggle').forEach(group => {
        const hiddenInput = group.dataset.target ? document.getElementById(group.dataset.target) : null;
        const sync = () => {
            if (hiddenInput) hiddenInput.value = [...group.querySelectorAll('.toggle-btn.active')].map(b => b.dataset.val).join(',');
        };
        group.querySelectorAll('.toggle-btn').forEach(btn => {
            if (btn.dataset.multiBound) return;   // initClaimCanvas가 두 번 호출돼도 한 번만 바인딩 (두 번 토글 방지)
            btn.dataset.multiBound = '1';
            btn.addEventListener('click', () => { btn.classList.toggle('active'); sync(); });
        });
        sync();
    });
};

function setMultiToggleGroupValue(targetId, values) {
    const list = Array.isArray(values) ? values : String(values || '').split(',').map(v => v.trim()).filter(Boolean);
    const hiddenInput = document.getElementById(targetId);
    if (hiddenInput) hiddenInput.value = list.join(',');
    const group = document.querySelector(`.ui-multi-toggle[data-target="${targetId}"]`);
    if (group) group.querySelectorAll('.toggle-btn').forEach(btn => btn.classList.toggle('active', list.includes(btn.dataset.val)));
}

function setToggleGroupValue(targetId, value) {
    const hiddenInput = document.getElementById(targetId);
    if (hiddenInput) hiddenInput.value = value;

    const group = document.querySelector(`.ui-toggle[data-target="${targetId}"]`);
    if (!group) return;

    group.querySelectorAll('.toggle-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.dataset.val || btn.innerText.trim()) === value);
    });

    const showTargetId = group.dataset.showTarget;
    const showWhen      = group.dataset.showWhen;
    if (showTargetId) {
        const showEl = document.getElementById(showTargetId);
        if (showEl) showEl.style.display = showWhen.split(',').includes(value) ? 'block' : 'none';
    }
}

// ==========================================
// [첨부서류 업로드]
// ==========================================
window.claimAttachments = window.claimAttachments || [];

window.handleClaimFileSelect = function(event) {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    const MAX_SIZE = 10 * 1024 * 1024; // 10MB
    files.forEach(file => {
        if (file.size > MAX_SIZE) {
            alert(`"${file.name}" 파일이 너무 큽니다 (10MB 이하만 업로드 가능).`);
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            window.claimAttachments.push({
                name: file.name,
                type: file.type,
                dataUrl: e.target.result,
            });
            window._renderClaimFileList();
        };
        reader.readAsDataURL(file);
    });
    event.target.value = '';
};

window.removeClaimFile = function(idx) {
    window.claimAttachments.splice(idx, 1);
    window._renderClaimFileList();
};

window._renderClaimFileList = function() {
    const listEl  = document.getElementById('claim-file-list');
    if (!listEl) return;

    const files = window.claimAttachments || [];

    if (files.length === 0) {
        listEl.innerHTML = `
            <div id="claim-file-empty" style="text-align:center; color:#B0B8C1; font-size:13px; padding:8px 0;">
                아직 첨부된 파일이 없습니다.
            </div>`;
        return;
    }

    listEl.innerHTML = files.map((f, idx) => {
        const isImg = f.type && f.type.startsWith('image/');
        const icon = isImg ? 'bi-file-image' : 'bi-file-earmark-pdf';
        return `
            <div class="file-item">
                <span style="display:flex; align-items:center; gap:8px; overflow:hidden;">
                    <i class="bi ${icon}" style="color:#2563EB; flex-shrink:0;"></i>
                    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${f.name}</span>
                </span>
                <button type="button" class="file-remove" onclick="window.removeClaimFile(${idx})">
                    <i class="bi bi-x-lg"></i>
                </button>
            </div>`;
    }).join('');
};

// ==========================================
// [청구 데이터 모델 및 수집]
// ==========================================
function collectFormData() {
    const insuredName  = (document.getElementById('form-name')?.value         || '').trim();
    const phone        = (document.getElementById('form-phone')?.value        || '').trim();
    const content      = (document.getElementById('form-content')?.value      || '').trim();
    const accidentType = (document.getElementById('form-accident-type')?.value|| '').trim();
    const job          = (document.getElementById('form-job')?.value          || '').trim();
    // ✅ 주소 (DB손해보험 전용 신규 필드 - HTML 폼에 id="form-address" 인풋 필요)
    const address       = (document.getElementById('form-address')?.value     || '').trim();

    // ✅ 사고 상세정보 (DB손해보험 등 special-company-field)
    const diseaseInfo    = (document.getElementById('form-disease-info')?.value    || '').trim();
    const accidentPlace  = (document.getElementById('form-accident-place')?.value  || '').trim();
    const hospitalName   = (document.getElementById('form-hospital-name')?.value   || '').trim();

    // ✅ 자동차사고 처리여부 (교통사고 선택시에만 노출되는 섹션)
    const autoInsuranceYn      = (document.getElementById('form-auto-insurance')?.value          || '').trim();
    const autoInsuranceCompany = (document.getElementById('form-auto-insurance-company')?.value  || '').trim();
    const autoInsuranceContact = (document.getElementById('form-auto-insurance-contact')?.value  || '').trim();
    const vehicleNumber        = (document.getElementById('form-vehicle-number')?.value          || '').trim();

    const insuredUnder14 = (document.getElementById('form-under14')?.value || '아니오').trim();

    const sameAsInsured        = (document.getElementById('form-same-as-insured')?.value || '예').trim();
    const contractorName       = (document.getElementById('form-contractor-name')?.value         || '').trim();
    const contractorPhone      = (document.getElementById('form-contractor-phone')?.value        || '').trim();
    const contractorJuminFront = (document.getElementById('form-contractor-jumin-front')?.value  || '').trim();
    const contractorJuminBack  = (document.getElementById('form-contractor-jumin-back')?.value   || '').trim();
    const contractorJumin      = (contractorJuminFront + contractorJuminBack).replace(/[^0-9]/g, '').trim();

    const compensationRecipient = (document.getElementById('form-compensation-recipient')?.value || '보험청구인').trim();
    const notifyMethods = (document.getElementById('form-notify-methods')?.value ?? 'sms')
        .split(',').map(v => v.trim()).filter(Boolean);

    const accountType  = (document.getElementById('form-account-type')?.value || '일반').trim();
    const bankName      = (document.getElementById('form-bank-name')?.value    || '').trim();
    const account        = (document.getElementById('form-account')?.value      || '').trim();
    const accountHolder = (document.getElementById('form-account-holder')?.value || '').trim();

    const yy = (document.getElementById('form-year')?.value  || '').trim();
    const mm = (document.getElementById('form-month')?.value || '').trim().padStart(2, '0');
    const dd = (document.getElementById('form-day')?.value   || '').trim().padStart(2, '0');
    const treatDate = (yy && mm && dd) ? `${yy}-${mm}-${dd}` : '';

    const juminFront = (document.getElementById('form-jumin-front')?.value || '').trim();
    const juminBack  = (document.getElementById('form-jumin-back')?.value  || '').trim();
    const jumin = (juminFront + juminBack).replace(/[^0-9]/g, '').trim();

    return {
        insuredName, phone, content, treatDate, jumin, accidentType, job, address, bankName, account,
        insuredUnder14, sameAsInsured, contractorName, contractorPhone, contractorJumin,
        compensationRecipient, notifyMethods, accountType, accountHolder,
        diseaseInfo, accidentPlace, hospitalName,
        autoInsuranceYn, autoInsuranceCompany, autoInsuranceContact, vehicleNumber,
    };
}

function getTodayDateFields() {
    const today = new Date();
    const year  = String(today.getFullYear());
    const year2 = year.slice(2, 4);
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day   = String(today.getDate()).padStart(2, '0');
    return { year, year2, month, day };
}

// 주민등록번호 뒷자리 7자리 안전 수집
function splitJumin(jumin) {
    if (!jumin) return { jumin1: '', jumin2: '' };
    const clean = jumin.replace(/[^0-9]/g, '');
    return { jumin1: clean.slice(0, 6), jumin2: clean.slice(6) };
}

// 🔴 [추가] 주민번호 13자리를 분리해서 찍어주는 함수
function drawJumin(pdfPage, juminValue, insuranceKey) {
    if (!juminValue || juminValue.length !== 13) return;

    const config = window.FIELD_COORDS[insuranceKey] || window.FIELD_COORDS.DEFAULT;
    const start = config.juminStart || window.FIELD_COORDS.DEFAULT.juminStart;
    const gap = config.juminGap || window.FIELD_COORDS.DEFAULT.juminGap;

    const chars = juminValue.split('');
    chars.forEach((char, index) => {
        // 주민번호 뒷자리(7번째 글자, index 6)부터는 하이픈(-) 영역 때문에 추가 여백 10을 줌
        const xOffset = (index >= 6) ? 10 : 0; 
        
        pdfPage.drawText(char, {
            x: start.x + (index * gap) + xOffset,
            y: start.y,
            size: 12 // 필요시 폰트 사이즈 조정
        });
    });
}

async function getSignImage(pdfDoc, canvasId) {
    canvasId = canvasId || 'signature-pad';
    const canvas = document.getElementById(canvasId);
    // ⚠️ [방어 코드 - 2026-07-04 추가] 계약자 서명칸처럼 화면에서 display:none으로
    // 숨겨진 상태로 초기화된 캔버스는 offsetWidth가 0이 되어(initClaimCanvas의
    // canvas.width = canvas.parentElement.offsetWidth 로직 때문) 크기가 0인 캔버스가
    // 됩니다. 이 상태에서 toDataURL()을 호출하면 "data:," 같은 깨진 값이 나와서
    // embedPng()가 "The input is not a PNG file!" 오류를 던집니다. 아래에서
    // 캔버스 크기와 dataURL 형식을 먼저 검증해 서명이 없는 것으로 안전하게 처리합니다.
    if (!canvas || !canvas.width || !canvas.height) return null;
    try {
        const signDataUrl = canvas.toDataURL('image/png');
        if (!signDataUrl || !signDataUrl.startsWith('data:image/png')) return null;
        const blank = document.createElement('canvas').toDataURL('image/png');
        if (signDataUrl === blank) return null;
        const signBytes = await fetch(signDataUrl).then(r => r.arrayBuffer());
        return await pdfDoc.embedPng(signBytes);
    } catch (e) {
        console.warn(`[서명 이미지 무시] "${canvasId}" 캔버스에서 서명을 읽는 중 오류가 발생해 서명 없이 진행합니다:`, e);
        return null;
    }
}


// ==========================================
// [기존 보험사별 서명 좌표 연결]
// 매핑좌표.txt에서 이관한 좌표를 현재 화면의 3개 서명 캔버스와 연결합니다.
// - 청구인/피보험자/동의 서명: 현재 주 서명(상황에 따라 피보험자 또는 계약자)
// - 수익자/법정대리인/보호자 서명: 계약자 서명 캔버스
// - 설계사 서명: 설계사 서명 캔버스
// 현재 화면에 별도 캔버스가 없는 추가 보호자 등은 동일 계약자 서명을 사용합니다.
// ==========================================
async function drawLegacyMappedSignatures(pdfDoc, companyName, fd, fileKey) {
    // 과거 매핑좌표.txt는 템플릿 버전/페이지 수가 현재 forms.zip과 다른 경우가 있어
    // 현재 첨부된 PDF에서 다시 확인한 PDF_SIGNATURE_COORDS만 우선 사용합니다.
    const map = (window.PDF_SIGNATURE_COORDS || {})[fileKey] || [];
    if (!map.length) return false;

    const pages = pdfDoc.getPages();
    const canvases = {
        insured: 'signature-pad',
        claimant: 'signature-pad',
        beneficiary: 'signature-pad-beneficiary',
        legalRep: 'signature-pad-contractor',
        agent: 'signature-pad-agent'
    };
    const images = {};
    await Promise.all(Object.entries(canvases).map(async ([role, canvasId]) => {
        images[role] = await getSignImage(pdfDoc, canvasId);
    }));

    let drawn = 0;
    map.forEach(pos => {
        const page = pages[Number(pos.page)];
        const image = images[pos.role];
        if (!page || !image) return;
        const width = Number(pos.width) || 60;
        const height = Number(pos.height) || 18;
        const pageSize = page.getSize();
        const x = Math.max(0, Math.min(Number(pos.x) || 0, pageSize.width - width));
        const y = Math.max(0, Math.min(Number(pos.y) || 0, pageSize.height - height));
        page.drawImage(image, { x, y, width, height });
        drawn++;
    });
    if (drawn) console.info(`[PDF 원본 기준 서명좌표 적용] ${companyName} (${fileKey}): ${drawn}개 위치`);
    return drawn > 0;
}

function getSignDataUrl(canvasId) {
    canvasId = canvasId || 'signature-pad';
    const canvas = document.getElementById(canvasId);
    if (!canvas || !canvas.width || !canvas.height) return null;
    try {
        const dataUrl = canvas.toDataURL('image/png');
        if (!dataUrl || !dataUrl.startsWith('data:image/png')) return null;
        const blank = document.createElement('canvas').toDataURL('image/png');
        return dataUrl === blank ? null : dataUrl;
    } catch (e) {
        console.warn(`[서명 저장 무시] "${canvasId}" 캔버스 dataURL 변환 중 오류:`, e);
        return null;
    }
}

async function restoreSignFromDataUrl(dataUrl, canvasId) {
    canvasId = canvasId || 'signature-pad';
    if (!dataUrl) return;
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const ph = document.getElementById(_signPlaceholderId(canvasId));
        if (ph) ph.style.display = 'none';
    };
    img.src = dataUrl;
}

async function loadPdfAndFont(pdfDoc, fileKey) {
    const formUrl = `./forms/${fileKey}.pdf`;
    const fontUrl = 'fonts/noto-sans-kr/Noto_Sans_KR/ChosunSg.TTF';
    const [pdfRes, fontRes] = await Promise.all([fetch(formUrl), fetch(fontUrl)]);
    if (!pdfRes.ok)  throw new Error(`PDF 양식을 찾을 수 없습니다: forms/${fileKey}.pdf`);
    if (!fontRes.ok) throw new Error('폰트 파일을 찾을 수 없습니다: fonts/noto-sans-kr/Noto_Sans_KR/ChosunSg.TTF');
    const [pdfBytes, fontBytes] = await Promise.all([pdfRes.arrayBuffer(), fontRes.arrayBuffer()]);
    return { pdfBytes, fontBytes };
}

async function outputPdf(pdfDoc, mode, fileName) {
    const resultBytes = await pdfDoc.save();
    // [신규] 여러 보험사 일괄 생성 시: 저장/열기 대신 결과를 모아 둠
    if (mode === 'capture' && window.__pdfCapture) {
        window.__pdfCapture.push({ bytes: resultBytes, fileName });
        return;
    }
    const blob = new Blob([resultBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);

    if (mode === 'download') {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || '청구서.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
        window.open(url, '_blank');
    }
}

function setPdfBtnLoading(btn, loading) {
    if (!btn) return;
    if (loading) {
        btn._originalHTML = btn.innerHTML;
        btn.innerHTML = '<i class="bi bi-hourglass-split"></i> 청구서 생성 중...';
        btn.disabled = true;
    } else {
        btn.innerHTML = btn._originalHTML || '청구서 PDF 생성';
        btn.disabled = false;
    }
}

// ==========================================
// [임시저장 (Draft) 기능]
// ==========================================
window.currentDraftId = null;

window.saveDraft = async function() {
    const btn = document.getElementById('btn-save-draft');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="bi bi-hourglass-split"></i> 저장 중...'; }

    try {
        const { collection, doc, addDoc, updateDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const { getAuth } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js");

        const auth = getAuth();
        const user = auth.currentUser;
        if (!user) { alert('로그인이 필요합니다.'); return; }

        const db = window.__firestoreDb;
        if (!db) throw new Error('Firestore 인스턴스를 찾을 수 없습니다.');

        const fd = collectFormData();
        const signDataUrl            = getSignDataUrl('signature-pad');
        const contractorSignDataUrl  = getSignDataUrl('signature-pad-contractor');
        const agentSignDataUrl       = getSignDataUrl('signature-pad-agent');
        const beneficiarySignDataUrl = getSignDataUrl('signature-pad-beneficiary');

        const record = {
            status:       'draft',
            company:      window.selectedClaimInsurance || '',
            companies:    (window.selectedClaimInsurances || []).slice(),   // [신규] 여러 보험사 선택 복원용
            fileKey:      CLAIM_PDF_MAP[window.selectedClaimInsurance]?.file || '',
            insuredName:  fd.insuredName,
            jumin:        fd.jumin,
            phone:        fd.phone,
            treatDate:    fd.treatDate,
            content:      fd.content,
            accidentType: fd.accidentType,
            job:          fd.job,
            address:      fd.address,
            diseaseInfo:  fd.diseaseInfo,
            accidentPlace: fd.accidentPlace,
            hospitalName:  fd.hospitalName,
            autoInsuranceYn:      fd.autoInsuranceYn,
            autoInsuranceCompany: fd.autoInsuranceCompany,
            autoInsuranceContact: fd.autoInsuranceContact,
            vehicleNumber:        fd.vehicleNumber,
            bankName:     fd.bankName,
            account:      fd.account,
            accountHolder: fd.accountHolder,
            accountType:   fd.accountType,
            insuredUnder14: fd.insuredUnder14,
            sameAsInsured:  fd.sameAsInsured,
            contractorName:   fd.contractorName,
            contractorPhone:  fd.contractorPhone,
            contractorJumin:  fd.contractorJumin,
            compensationRecipient: fd.compensationRecipient,
            notifyMethods: fd.notifyMethods,
            signDataUrl:            signDataUrl,
            contractorSignDataUrl:  contractorSignDataUrl,
            agentSignDataUrl:       agentSignDataUrl,
            beneficiarySignDataUrl: beneficiarySignDataUrl,
            attachments:  (window.claimAttachments || []).map(a => ({ name: a.name, type: a.type, dataUrl: a.dataUrl })),
            updatedAt:    new Date().toISOString(),
            expireAt:     new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),   // [신규] 마지막 저장 후 90일이 지나면 자동 삭제 대상 (Firestore TTL 정책 + 대시보드 정리)
        };

        const colRef = collection(db, 'claims', user.email, 'records');

        if (window.currentDraftId) {
            await updateDoc(doc(db, 'claims', user.email, 'records', window.currentDraftId), record);
        } else {
            record.createdAt = new Date().toISOString();
            record.faxSentAt = null;
            const docRef = await addDoc(colRef, record);
            window.currentDraftId = docRef.id;
        }

        _showDraftToast('임시저장 완료 ✅');
    } catch (e) {
        console.error('임시저장 실패:', e);
        alert('임시저장 실패: ' + e.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-bookmark-fill"></i> 임시저장'; }
    }
};

window._restoreDraftToForm = async function(draftId) {
    try {
        const { doc, getDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const { getAuth } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js");

        const auth = getAuth();
        const user = auth.currentUser;
        if (!user) return;

        const db = window.__firestoreDb;
        const snap = await getDoc(doc(db, 'claims', user.email, 'records', draftId));
        if (!snap.exists()) return;

        const d = snap.data();

        if (d.company) window.selectedClaimInsurance = d.company;
        window.selectedClaimInsurances = (Array.isArray(d.companies) && d.companies.length) ? d.companies.slice() : (d.company ? [d.company] : []);

        const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
        setVal('form-name',    d.insuredName);
        setVal('form-phone',   d.phone);
        setVal('form-content', d.content);
        setVal('form-address', d.address);
        setVal('form-disease-info',           d.diseaseInfo);
        setVal('form-accident-place',         d.accidentPlace);
        setVal('form-hospital-name',          d.hospitalName);
        setVal('form-auto-insurance-company', d.autoInsuranceCompany);
        setVal('form-auto-insurance-contact', d.autoInsuranceContact);
        setVal('form-vehicle-number',         d.vehicleNumber);
        if (d.autoInsuranceYn) setToggleGroupValue('form-auto-insurance', d.autoInsuranceYn);

        if (d.jumin) {
            setVal('form-jumin-front', d.jumin.slice(0, 6));
            setVal('form-jumin-back',  d.jumin.slice(6));
        }

        if (d.treatDate) {
            const [ty, tm, td] = d.treatDate.split('-');
            setVal('form-year',  ty);
            setVal('form-month', tm);
            setVal('form-day',   td);
        }

        if (d.accidentType) setToggleGroupValue('form-accident-type', d.accidentType);
        if (d.job) setVal('form-job', d.job);

        if (d.insuredUnder14) setToggleGroupValue('form-under14', d.insuredUnder14);
        if (d.sameAsInsured) setToggleGroupValue('form-same-as-insured', d.sameAsInsured);
        setVal('form-contractor-name',  d.contractorName);
        setVal('form-contractor-phone', d.contractorPhone);
        if (d.contractorJumin) {
            setVal('form-contractor-jumin-front', d.contractorJumin.slice(0, 6));
            setVal('form-contractor-jumin-back',  d.contractorJumin.slice(6));
        }

        if (d.compensationRecipient) setToggleGroupValue('form-compensation-recipient', d.compensationRecipient);
        if (d.notifyMethods !== undefined) setMultiToggleGroupValue('form-notify-methods', d.notifyMethods);

        if (d.accountType) setToggleGroupValue('form-account-type', d.accountType);
        if (d.bankName)    setVal('form-bank-name', d.bankName);
        if (d.account)     setVal('form-account', d.account);
        if (d.accountHolder) setVal('form-account-holder', d.accountHolder);

        if (Array.isArray(d.attachments)) {
            window.claimAttachments = d.attachments.slice();
            window._renderClaimFileList();
        }

        if (d.signDataUrl)           await restoreSignFromDataUrl(d.signDataUrl, 'signature-pad');
        if (d.contractorSignDataUrl) await restoreSignFromDataUrl(d.contractorSignDataUrl, 'signature-pad-contractor');
        if (d.agentSignDataUrl)      await restoreSignFromDataUrl(d.agentSignDataUrl, 'signature-pad-agent');
        if (d.beneficiarySignDataUrl) await restoreSignFromDataUrl(d.beneficiarySignDataUrl, 'signature-pad-beneficiary');

        const titleEl = document.getElementById('claim-form-title');
        if (titleEl && d.company) titleEl.innerText = d.company + ' 청구서 작성 (임시저장)';

    } catch (e) {
        console.error('임시저장 복원 실패:', e);
    }
};

function _showDraftToast(msg) {
    let toast = document.getElementById('claim-draft-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'claim-draft-toast';
        toast.style.cssText = `
            position:fixed; bottom:90px; left:50%; transform:translateX(-50%);
            background:#1E293B; color:white; padding:12px 24px; border-radius:20px;
            font-size:14px; font-weight:700; z-index:9999;
            opacity:0; transition:opacity 0.3s; pointer-events:none;
        `;
        document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.style.opacity = '1';
    setTimeout(() => { toast.style.opacity = '0'; }, 2500);
}

// ==========================================
// [보험사별 PDF 생성 분기 - 진입점]
// ==========================================
window.processClaimPDF = async function(mode) {
    mode = mode || 'preview';
    if ((window.selectedClaimInsurances || []).length > 1) return window.processClaimPDFMulti(mode);   // [신규] 여러 보험사
    const company = window.selectedClaimInsurance;
    const info    = CLAIM_PDF_MAP[company];
    const btn     = mode === 'download'
        ? document.querySelector('button[onclick="window.downloadClaimPDF()"]')
        : document.querySelector('button[onclick="window.previewClaimPDF()"]');

    if (!company) {
        alert('보험사가 선택되지 않았습니다.\n청구하기 메뉴에서 보험사를 먼저 선택해주세요.');
        return;
    }
    if (!info) {
        alert(`"${company}" 양식은 현재 등록 대기 중입니다.`);
        return;
    }
    if (info.unavailable || !info.file) {
        alert(`"${company}" 양식 PDF가 첨부된 forms 폴더에 없습니다. 해당 보험사의 PDF 원본을 추가해야 합니다.`);
        return;
    }

    setPdfBtnLoading(btn, true);
   try {
        // ✅ spec 이 있는 회사는 새 렌더러 사용. ?legacy=1 이면 기존 방식(비교용)
        if (!/[?&]legacy=1/.test(location.search) && await window.generateSpecPDF(info.file, company, mode)) return;
        if (company === '현대해상') {
            await window.generateHyundai5PagePDF(mode);
        } else if (company === 'DB손해보험') {
            await window.generateDB5PagePDF(mode);
        } else if (window.MULTI_PAGE_COORDS && window.MULTI_PAGE_COORDS[info.file]) {
            // ✅ [2026-07-19 신규] 엑셀 분석으로 다페이지임이 확인된 회사들은
            // 범용 다페이지 생성기를 사용합니다 (아래 generateMultiPagePDF 참고)
            await window.generateMultiPagePDF(info.file, company, mode);
        } else {
            await window.generateGenericPDF(info.file, company, mode);
        }
    } catch (error) {
        console.error('PDF 생성 오류:', error);
        alert('오류 원인:\n' + error.message);
    } finally {
        setPdfBtnLoading(btn, false);
    }
};

// ==========================================
// [신규] 여러 보험사 동시 청구
//  - 같은 입력값/서명으로 선택한 보험사 양식을 각각 생성 (spec → 전용 생성기 순으로 기존 분기를 그대로 사용)
//  - 미리보기: 한 개의 PDF 로 합쳐서 열기 / 다운로드: 보험사별 PDF 를 각각 저장
//  - 일부 실패해도 나머지는 계속 진행하고, 마지막에 실패 목록을 알려줌
// ==========================================
async function _generateOneForMulti(company, info) {
    window.selectedClaimInsurance = company;      // 전용 생성기가 파일명에 사용
    window.__pdfCapture = [];
    try {
        let done = !/[?&]legacy=1/.test(location.search) && await window.generateSpecPDF(info.file, company, 'capture');
        if (!done) {
            if (company === '현대해상') await window.generateHyundai5PagePDF('capture');
            else if (company === 'DB손해보험') await window.generateDB5PagePDF('capture');
            else if (window.MULTI_PAGE_COORDS && window.MULTI_PAGE_COORDS[info.file]) await window.generateMultiPagePDF(info.file, company, 'capture');
            else await window.generateGenericPDF(info.file, company, 'capture');
        }
        const cap = window.__pdfCapture[0];
        if (!cap) throw new Error('생성된 PDF 가 없습니다.');
        return { company, bytes: cap.bytes, fileName: cap.fileName };
    } finally {
        window.__pdfCapture = null;
    }
}

window.processClaimPDFMulti = async function(mode) {
    mode = mode || 'preview';
    const list = [...window.selectedClaimInsurances];
    const btn = mode === 'download'
        ? document.querySelector('button[onclick="window.downloadClaimPDF()"]')
        : document.querySelector('button[onclick="window.previewClaimPDF()"]');
    const prevCompany = window.selectedClaimInsurance;
    const results = [], failed = [];
    setPdfBtnLoading(btn, true);
    try {
        for (const company of list) {
            const info = CLAIM_PDF_MAP[company];
            if (!info || info.unavailable || !info.file) { failed.push(`${company}: 양식 PDF 가 아직 없습니다`); continue; }
            try { results.push(await _generateOneForMulti(company, info)); }
            catch (e) { console.error('PDF 생성 오류:', company, e); failed.push(`${company}: ${e.message}`); }
        }
        if (results.length) {
            if (mode === 'download') {
                for (const r of results) {
                    const url = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' }));
                    const a = document.createElement('a'); a.href = url; a.download = r.fileName || (r.company + '.pdf');
                    document.body.appendChild(a); a.click(); document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 3000);
                    await new Promise(res => setTimeout(res, 500));   // 브라우저의 연속 다운로드 차단 완화
                }
            } else {
                const { PDFDocument } = window.PDFLib;
                const merged = await PDFDocument.create();
                for (const r of results) {
                    const src = await PDFDocument.load(r.bytes);
                    (await merged.copyPages(src, src.getPageIndices())).forEach(pg => merged.addPage(pg));
                }
                const url = URL.createObjectURL(new Blob([await merged.save()], { type: 'application/pdf' }));
                window.open(url, '_blank');
            }
        }
        if (failed.length) alert(`${results.length}곳 생성 완료, ${failed.length}곳 실패\n\n` + failed.join('\n'));
    } finally {
        window.selectedClaimInsurance = prevCompany;
        setPdfBtnLoading(btn, false);
    }
};

window.previewClaimPDF = async function() {
    await window.processClaimPDF('preview');
};

window.downloadClaimPDF = async function() {
    await window.processClaimPDF('download');
};

// ==========================================
// [현대해상 - 5페이지 전용 로직]
// ==========================================
window.generateHyundai5PagePDF = async function(mode) {
    const { PDFDocument, rgb } = window.PDFLib;
    const { pdfBytes, fontBytes } = await loadPdfAndFont(null, 'hyundai');

    const pdfDoc = await PDFDocument.load(pdfBytes);
    pdfDoc.registerFontkit(window.fontkit);
    const customFont = await pdfDoc.embedFont(fontBytes);
    const pages = pdfDoc.getPages();

    const fd   = collectFormData();
    const date = getTodayDateFields();
    const jm   = splitJumin(fd.jumin);
    const signImage = await getSignImage(pdfDoc, 'signature-pad');

    const [ty, tm, td] = (fd.treatDate || '').split('-');
    const treat = {
        year2: ty ? ty.slice(2, 4) : '',
        month: tm || '',
        day:   td || '',
    };

    const txtOpt   = { font: customFont, size: 11, color: rgb(50/255, 50/255, 50/255) };
    const checkOpt = { font: customFont, size: 14, color: rgb(50/255, 50/255, 50/255) };
    const checkMark = 'V';

    const C = window.HYUNDAI_COORDS;

    // 관계 및 분기 조건식 동기화
    const isSameAsInsured = (fd.sameAsInsured === '예');
    const isUnder14 = (fd.insuredUnder14 === '예');
    const usesBenType = isUnder14 || !isSameAsInsured;
    console.log(`[DEBUG] contact branch check - company: 현대해상, usesBenType: ${usesBenType}, isSameAsInsured: ${isSameAsInsured}`);
    const legacySignaturesDrawn = await drawLegacyMappedSignatures(pdfDoc, '현대해상', fd, 'hyundai');

    // ── 1페이지 기입 ──
    const p1 = C.page1;
    if (p1.name)    pages[0].drawText(fd.insuredName, { x: p1.name.x,       y: p1.name.y,       ...txtOpt });
    if (p1.jumin1)  pages[0].drawText(jm.jumin1,      { x: p1.jumin1.x,     y: p1.jumin1.y,     ...txtOpt });
    if (p1.jumin2)  pages[0].drawText(jm.jumin2,      { x: p1.jumin2.x,     y: p1.jumin2.y,     ...txtOpt });
    if (p1.phone)   pages[0].drawText(fd.phone,       { x: p1.phone.x,      y: p1.phone.y,      ...txtOpt });
    if (p1.content) pages[0].drawText(fd.content,     { x: p1.content.x,    y: p1.content.y,    ...txtOpt });
    if (p1.year2)   pages[0].drawText(treat.year2,    { x: p1.year2.x,      y: p1.year2.y,      ...txtOpt });
    if (p1.month)   pages[0].drawText(treat.month,    { x: p1.month.x,      y: p1.month.y,      ...txtOpt });
    if (p1.day)     pages[0].drawText(treat.day,      { x: p1.day.x,        y: p1.day.y,        ...txtOpt });
    
    if (fd.job && p1.job) pages[0].drawText(fd.job, { x: p1.job.x, y: p1.job.y, ...txtOpt });

    // 피보험자 서명 및 대리인(usesBenType) 최종 청구인 하단 스위칭 보정
    const effectiveName = usesBenType ? fd.contractorName : fd.insuredName;
    const mainSig = usesBenType ? await getSignImage(pdfDoc, 'signature-pad-contractor') : signImage;

    if (p1.signerName) pages[0].drawText(effectiveName, { x: p1.signerName.x, y: p1.signerName.y, ...txtOpt });
    if (!legacySignaturesDrawn && mainSig && p1.sign) pages[0].drawImage(mainSig, { x: p1.sign.x, y: p1.sign.y, width: p1.sign.width, height: p1.sign.height });

    if (fd.accountType === '기지급') {
        if (p1.bankName) pages[0].drawText('기지급계좌', { x: p1.bankName.x, y: p1.bankName.y, ...txtOpt });
    } else {
        if (fd.bankName && p1.bankName)     pages[0].drawText(fd.bankName, { x: p1.bankName.x, y: p1.bankName.y, ...txtOpt });
        if (fd.account && p1.account)       pages[0].drawText(fd.account,  { x: p1.account.x,  y: p1.account.y,  ...txtOpt });
        if (fd.accountHolder && p1.accountHolder) pages[0].drawText(fd.accountHolder, { x: p1.accountHolder.x, y: p1.accountHolder.y, ...txtOpt });
    }

    // 대리인 고유 칸 기입
    if (usesBenType && p1.contractor) {
        const pc = p1.contractor;
        const cjm = splitJumin(fd.contractorJumin);
        const contractorSig = await getSignImage(pdfDoc, 'signature-pad-contractor');

        if (pc.name && fd.contractorName)   pages[0].drawText(fd.contractorName,  { x: pc.name.x,   y: pc.name.y,   ...txtOpt });
        if (pc.jumin1 && cjm.jumin1)        pages[0].drawText(cjm.jumin1,         { x: pc.jumin1.x, y: pc.jumin1.y, ...txtOpt });
        if (pc.jumin2 && cjm.jumin2)        pages[0].drawText(cjm.jumin2,         { x: pc.jumin2.x, y: pc.jumin2.y, ...txtOpt });
        if (pc.phone && fd.contractorPhone) pages[0].drawText(fd.contractorPhone, { x: pc.phone.x,  y: pc.phone.y,  ...txtOpt });
        if (!legacySignaturesDrawn && contractorSig && pc.sign) pages[0].drawImage(contractorSig, { x: pc.sign.x, y: pc.sign.y, width: pc.sign.width, height: pc.sign.height });
    }

    // ── 2 ~ 5페이지 상단 피보험자 성함 · 생년월일(6자리)/성별 ──
    const genderDigit = (jm.jumin2 || '').charAt(0);
    const gender = ['1', '3', '5', '7'].includes(genderDigit) ? '남'
                 : ['2', '4', '6', '8'].includes(genderDigit) ? '여' : '';
    const birthGender = jm.jumin1 ? (gender ? `${jm.jumin1}/${gender}` : jm.jumin1) : '';
    [C.page2, C.page3, C.page4, C.page5].forEach((pc, i) => {
        if (!pc || !pages[i + 1]) return;
        if (pc.headerName && fd.insuredName) pages[i + 1].drawText(fd.insuredName, { x: pc.headerName.x, y: pc.headerName.y, ...txtOpt });
        if (pc.headerBirth && birthGender) pages[i + 1].drawText(birthGender, { x: pc.headerBirth.x, y: pc.headerBirth.y, ...txtOpt });
    });

    // ── 2 ~ 4페이지 동의서 체크마크 ──
    if (C.page2?.checkmarks) C.page2.checkmarks.forEach(m => pages[1].drawText(checkMark, { x: m.x, y: m.y, ...checkOpt }));
    if (C.page3?.checkmarks) C.page3.checkmarks.forEach(m => pages[2].drawText(checkMark, { x: m.x, y: m.y, ...checkOpt }));
    if (C.page4?.checkmarks) C.page4.checkmarks.forEach(m => pages[3].drawText(checkMark, { x: m.x, y: m.y, ...checkOpt }));

    // ── 5페이지 서명 및 날짜 기입 ──
    const p5 = C.page5;
    if (p5?.checkmarks) p5.checkmarks.forEach(m => pages[4].drawText(checkMark, { x: m.x, y: m.y, ...checkOpt }));
    
    if (p5) {
        if (p5.year)  pages[4].drawText(date.year,      { x: p5.year.x,  y: p5.year.y,  ...txtOpt });
        if (p5.month) pages[4].drawText(date.month,     { x: p5.month.x, y: p5.month.y, ...txtOpt });
        if (p5.day)   pages[4].drawText(date.day,       { x: p5.day.x,   y: p5.day.y,   ...txtOpt });
        if (p5.name)  pages[4].drawText(effectiveName, { x: p5.name.x,  y: p5.name.y,  ...txtOpt });
        if (!legacySignaturesDrawn && mainSig && p5.sign) pages[4].drawImage(mainSig, { x: p5.sign.x, y: p5.sign.y, width: p5.sign.width, height: p5.sign.height });
        
        if (usesBenType && p5.contractorSign) {
            const contractorSig5 = await getSignImage(pdfDoc, 'signature-pad-contractor');
            if (!legacySignaturesDrawn && contractorSig5) pages[4].drawImage(contractorSig5, { x: p5.contractorSign.x, y: p5.contractorSign.y, width: p5.contractorSign.width, height: p5.contractorSign.height });
            if (p5.contractorName && fd.contractorName) pages[4].drawText(fd.contractorName, { x: p5.contractorName.x, y: p5.contractorName.y, ...txtOpt });
        }
    }

    const fileName = `${fd.insuredName || '청구서'}_${window.selectedClaimInsurance || ''}.pdf`;
    if (typeof window.applyClaimFormJsonCoordinates === 'function') {
        try { await window.applyClaimFormJsonCoordinates(pdfDoc, 'hyundai', fd, customFont, rgb); }
        catch (e) { console.warn('[청구 PDF 좌표] 추가 좌표 적용 건너뜀:', e); }
    }

    await outputPdf(pdfDoc, mode, fileName);
};

// ==========================================
// [DB손해보험 - 5페이지 전용 로직 - 2026-07-04 신규]
// ==========================================
window.generateDB5PagePDF = async function(mode) {
    const { PDFDocument, rgb } = window.PDFLib;
    const { pdfBytes, fontBytes } = await loadPdfAndFont(null, 'db');

    const pdfDoc = await PDFDocument.load(pdfBytes);
    pdfDoc.registerFontkit(window.fontkit);
    const customFont = await pdfDoc.embedFont(fontBytes);
    const pages = pdfDoc.getPages();

    const fd   = collectFormData();
    const date = getTodayDateFields();
    const signImage           = await getSignImage(pdfDoc, 'signature-pad');
    const contractorSignImage = await getSignImage(pdfDoc, 'signature-pad-contractor');
    const agentSignImage      = await getSignImage(pdfDoc, 'signature-pad-agent');

    const txtOpt   = { font: customFont, size: 11, color: rgb(0, 0, 0) };
    const checkOpt = { font: customFont, size: 14, color: rgb(0, 0, 0) };
    const CHECK = 'V';

    const C  = window.DB_COORDS;
    const p1 = C.page1;
    const legacySignaturesDrawn = await drawLegacyMappedSignatures(pdfDoc, 'DB손해보험', fd, 'db');

    console.log(`[DEBUG] contact branch check - company: DB손해보험`);

    // ── 1페이지 ──
    if (p1.name) pages[0].drawText(fd.insuredName, { x: p1.name.x, y: p1.name.y, ...txtOpt });

    if (p1.jumin && fd.jumin) {
        const jm = splitJumin(fd.jumin);
        const juminText = jm.jumin1 && jm.jumin2 ? `${jm.jumin1}-${jm.jumin2}` : (jm.jumin1 || '');
        pages[0].drawText(juminText, { x: p1.jumin.x, y: p1.jumin.y, ...txtOpt });
    }

    if (p1.address && fd.address) pages[0].drawText(fd.address, { x: p1.address.x, y: p1.address.y, ...txtOpt });
    if (p1.phone && fd.phone)     pages[0].drawText(fd.phone,   { x: p1.phone.x,   y: p1.phone.y,   ...txtOpt });

    // ✅ 사고 상세정보
    if (p1.diseaseInfo && fd.diseaseInfo)                 pages[0].drawText(fd.diseaseInfo,         { x: p1.diseaseInfo.x,         y: p1.diseaseInfo.y,         ...txtOpt });
    if (p1.accidentPlace && fd.accidentPlace)             pages[0].drawText(fd.accidentPlace,       { x: p1.accidentPlace.x,       y: p1.accidentPlace.y,       ...txtOpt });
    if (p1.hospitalName && fd.hospitalName)               pages[0].drawText(fd.hospitalName,        { x: p1.hospitalName.x,        y: p1.hospitalName.y,        ...txtOpt });
    if (p1.accidentDescription && fd.content)             pages[0].drawText(fd.content,             { x: p1.accidentDescription.x, y: p1.accidentDescription.y, ...txtOpt });

    // ✅ 자동차사고 처리여부 (교통사고 선택시에만)
    if (fd.accidentType && fd.accidentType.includes('교통')) {
        if (p1.autoInsurance) {
            if (fd.autoInsuranceYn === '예'   && p1.autoInsurance.yes) pages[0].drawText(CHECK, { x: p1.autoInsurance.yes.x, y: p1.autoInsurance.yes.y, ...checkOpt });
            if (fd.autoInsuranceYn === '아니오' && p1.autoInsurance.no)  pages[0].drawText(CHECK, { x: p1.autoInsurance.no.x,  y: p1.autoInsurance.no.y,  ...checkOpt });
        }
        if (p1.autoInsuranceCompany && fd.autoInsuranceCompany) pages[0].drawText(fd.autoInsuranceCompany, { x: p1.autoInsuranceCompany.x, y: p1.autoInsuranceCompany.y, ...txtOpt });
        if (p1.autoInsuranceContact && fd.autoInsuranceContact) pages[0].drawText(fd.autoInsuranceContact, { x: p1.autoInsuranceContact.x, y: p1.autoInsuranceContact.y, ...txtOpt });
        if (p1.vehicleNumber && fd.vehicleNumber)               pages[0].drawText(fd.vehicleNumber,        { x: p1.vehicleNumber.x,        y: p1.vehicleNumber.y,        ...txtOpt });
    }

    // 사고 유형 체크 (교통/질병/상해)
    if (p1.accidentType && fd.accidentType) {
        const at = p1.accidentType;
        if (fd.accidentType.includes('교통') && at.traffic) pages[0].drawText(CHECK, { x: at.traffic.x, y: at.traffic.y, ...checkOpt });
        if (fd.accidentType.includes('질병') && at.disease) pages[0].drawText(CHECK, { x: at.disease.x, y: at.disease.y, ...checkOpt });
        if (fd.accidentType.includes('상해') && at.injury)  pages[0].drawText(CHECK, { x: at.injury.x,  y: at.injury.y,  ...checkOpt });
    }

    // 항상 체크되는 동의 체크마크 3개
    if (p1.page1Checkmarks) p1.page1Checkmarks.forEach(m => pages[0].drawText(CHECK, { x: m.x, y: m.y, ...checkOpt }));

    // 보상안내 받으실 분 (계약자 / 피보험자 / 설계사)
    if (p1.compensationRecipient) {
        const cr = p1.compensationRecipient;
        const agentName = window.__currentAgentName || window.currentUserDisplayName || '';
        if (fd.compensationRecipient === '보험설계사') {
            if (cr.agentCheck) pages[0].drawText(CHECK, { x: cr.agentCheck.x, y: cr.agentCheck.y, ...checkOpt });
            if (cr.agentNameField && agentName)     pages[0].drawText(agentName,   { x: cr.agentNameField.x,     y: cr.agentNameField.y,     ...txtOpt });
            if (cr.agentRelationField)              pages[0].drawText('담당설계사', { x: cr.agentRelationField.x, y: cr.agentRelationField.y, ...txtOpt });
        } else if (fd.sameAsInsured === '예') {
            if (cr.insuredCheck) pages[0].drawText(CHECK, { x: cr.insuredCheck.x, y: cr.insuredCheck.y, ...checkOpt });
        } else {
            if (cr.contractorCheck) pages[0].drawText(CHECK, { x: cr.contractorCheck.x, y: cr.contractorCheck.y, ...checkOpt });
        }
    }

    // 첨부서류 목록 (2줄에 나눠 기입)
    if (p1.attachmentLines && window.claimAttachments?.length) {
        const names = window.claimAttachments.map(a => a.name);
        const half  = Math.ceil(names.length / 2);
        const line1 = names.slice(0, half).join(', ');
        const line2 = names.slice(half).join(', ');
        if (p1.attachmentLines[0] && line1) pages[0].drawText(line1, { x: p1.attachmentLines[0].x, y: p1.attachmentLines[0].y, ...txtOpt });
        if (p1.attachmentLines[1] && line2) pages[0].drawText(line2, { x: p1.attachmentLines[1].x, y: p1.attachmentLines[1].y, ...txtOpt });
    }

    // 작성일자 (오늘 날짜)
    if (p1.year2) pages[0].drawText(date.year2, { x: p1.year2.x, y: p1.year2.y, ...txtOpt });
    if (p1.month) pages[0].drawText(date.month, { x: p1.month.x, y: p1.month.y, ...txtOpt });
    if (p1.day)   pages[0].drawText(date.day,   { x: p1.day.x,   y: p1.day.y,   ...txtOpt });

    // 상단 3단 성함/서명 (청구인 / 설계사 / 계약자·수익자)
    if (p1.signerName) pages[0].drawText(fd.insuredName, { x: p1.signerName.x, y: p1.signerName.y, ...txtOpt });
    if (!legacySignaturesDrawn && signImage && p1.sign) pages[0].drawImage(signImage, { x: p1.sign.x, y: p1.sign.y, width: p1.sign.width, height: p1.sign.height });

    const agentDisplayName = window.currentUserDisplayName || '';
    if (p1.agentSignerName && agentDisplayName) pages[0].drawText(agentDisplayName, { x: p1.agentSignerName.x, y: p1.agentSignerName.y, ...txtOpt });
    if (!legacySignaturesDrawn && agentSignImage && p1.agentSign) pages[0].drawImage(agentSignImage, { x: p1.agentSign.x, y: p1.agentSign.y, width: p1.agentSign.width, height: p1.agentSign.height });

    if (fd.contractorName && p1.contractorSignerName) pages[0].drawText(fd.contractorName, { x: p1.contractorSignerName.x, y: p1.contractorSignerName.y, ...txtOpt });
    if (!legacySignaturesDrawn && contractorSignImage && p1.contractorSign) pages[0].drawImage(contractorSignImage, { x: p1.contractorSign.x, y: p1.contractorSign.y, width: p1.contractorSign.width, height: p1.contractorSign.height });

    // 계좌정보
    if (p1.existingAccountCheck && fd.accountType === '기지급') pages[0].drawText(CHECK, { x: p1.existingAccountCheck.x, y: p1.existingAccountCheck.y, ...checkOpt });
    if (p1.account && fd.account)             pages[0].drawText(fd.account, { x: p1.account.x, y: p1.account.y, ...txtOpt });
    if (p1.bankName && fd.bankName)           pages[0].drawText(fd.bankName, { x: p1.bankName.x, y: p1.bankName.y, ...txtOpt });
    if (p1.accountHolder && fd.accountHolder) pages[0].drawText(fd.accountHolder, { x: p1.accountHolder.x, y: p1.accountHolder.y, ...txtOpt });

    // ── 2~4페이지 동의서 체크마크 ──
    if (C.page2?.checkmarks) C.page2.checkmarks.forEach(m => pages[1].drawText(CHECK, { x: m.x, y: m.y, ...checkOpt }));
    if (C.page3?.checkmarks) C.page3.checkmarks.forEach(m => pages[2].drawText(CHECK, { x: m.x, y: m.y, ...checkOpt }));
    if (C.page4?.checkmarks) C.page4.checkmarks.forEach(m => pages[3].drawText(CHECK, { x: m.x, y: m.y, ...checkOpt }));

    // ── 5페이지 ──
    const p5 = C.page5;
    if (p5?.checkmarks) p5.checkmarks.forEach(m => pages[4].drawText(CHECK, { x: m.x, y: m.y, ...checkOpt }));

    if (p5) {
        if (p5.year2) pages[4].drawText(date.year2, { x: p5.year2.x, y: p5.year2.y, ...txtOpt });
        if (p5.month) pages[4].drawText(date.month, { x: p5.month.x, y: p5.month.y, ...txtOpt });
        if (p5.day)   pages[4].drawText(date.day,   { x: p5.day.x,   y: p5.day.y,   ...txtOpt });

        if (p5.signerName) pages[4].drawText(fd.insuredName, { x: p5.signerName.x, y: p5.signerName.y, ...txtOpt });
        if (!legacySignaturesDrawn && signImage && p5.sign) pages[4].drawImage(signImage, { x: p5.sign.x, y: p5.sign.y, width: p5.sign.width, height: p5.sign.height });

        if (p5.agentSignerName && agentDisplayName) pages[4].drawText(agentDisplayName, { x: p5.agentSignerName.x, y: p5.agentSignerName.y, ...txtOpt });
        if (!legacySignaturesDrawn && agentSignImage && p5.agentSign) pages[4].drawImage(agentSignImage, { x: p5.agentSign.x, y: p5.agentSign.y, width: p5.agentSign.width, height: p5.agentSign.height });

        if (fd.contractorName && p5.contractorSignerName) pages[4].drawText(fd.contractorName, { x: p5.contractorSignerName.x, y: p5.contractorSignerName.y, ...txtOpt });
        if (!legacySignaturesDrawn && contractorSignImage && p5.contractorSign) pages[4].drawImage(contractorSignImage, { x: p5.contractorSign.x, y: p5.contractorSign.y, width: p5.contractorSign.width, height: p5.contractorSign.height });
    }

    const fileName = `${fd.insuredName || '청구서'}_${window.selectedClaimInsurance || 'DB손해보험'}.pdf`;
    if (typeof window.applyClaimFormJsonCoordinates === 'function') {
        try { await window.applyClaimFormJsonCoordinates(pdfDoc, 'db', fd, customFont, rgb); }
        catch (e) { console.warn('[청구 PDF 좌표] 추가 좌표 적용 건너뜀:', e); }
    }

    await outputPdf(pdfDoc, mode, fileName);
};


// ==========================================
// [좌표 spec(JSON) 기반 범용 생성기]
// spec 이 없으면 false 반환 → 호출부에서 기존 생성기로 폴백
// ==========================================
window.generateSpecPDF = async function (fileKey, companyName, mode) {
    if (!window.ClaimSpec) return false;
    const spec = await window.ClaimSpec.load(fileKey);
    if (!spec) return false;

    const { pdfBytes, fontBytes } = await loadPdfAndFont(null, fileKey);
    const fd = collectFormData();

    // 서명 캔버스 → PNG bytes (비어있는 캔버스는 getSignDataUrl 이 null 반환)
    const signBytes = {};
    for (const id of ['signature-pad', 'signature-pad-contractor', 'signature-pad-beneficiary', 'signature-pad-agent']) {
        const url = getSignDataUrl(id);
        if (url) signBytes[id] = new Uint8Array(await (await fetch(url)).arrayBuffer());
    }

    // 디버그: ?claimDebug=1 (실제 입력값 + 박스) / ?claimDebug=sample (샘플값 + 박스)
    const dbg = window.CLAIM_DEBUG || new URLSearchParams(location.search).get('claimDebug');

    const values = (dbg === 'sample')
        ? window.ClaimSpec.sampleValues(spec)
        : window.ClaimSpec.buildValues(fileKey, fd, {
            now: new Date(),
            hasSign: id => !!signBytes[id],
            agentName: window.__currentAgentName || window.currentUserDisplayName || ''
        });

    const { pdfDoc, report } = await window.ClaimSpec.render({
        PDFLib: window.PDFLib, fontkit: window.fontkit,
        pdfBytes, fontBytes, spec, values, signBytes, debug: !!dbg
    });
    console.info('[ClaimSpec]', companyName, 'drawn:', report.drawn.length, 'skipped:', report.skipped);

    // 현대해상 2~5페이지 상단: 피보험자 성함 · 생년월일(6자리)/성별 (spec에 칸이 없어 직접 기입)
    if (fileKey === 'hyundai') {
        try {
            pdfDoc.registerFontkit(window.fontkit);
            const headerFont = await pdfDoc.embedFont(fontBytes);
            const jm = splitJumin(fd.jumin);
            const gd = (jm.jumin2 || '').charAt(0);
            const gender = ['1', '3', '5', '7'].includes(gd) ? '남' : ['2', '4', '6', '8'].includes(gd) ? '여' : '';
            const birthGender = jm.jumin1 ? (gender ? jm.jumin1 + '/' + gender : jm.jumin1) : '';
            const headerOpt = { font: headerFont, size: 11, color: window.PDFLib.rgb(50/255, 50/255, 50/255) };
            pdfDoc.getPages().forEach((page, i) => {
                if (i === 0) return;
                if (fd.insuredName) page.drawText(fd.insuredName, { x: 84, y: 743, ...headerOpt });
                if (birthGender) page.drawText(birthGender, { x: 287, y: 743, ...headerOpt });
            });
        } catch (e) { console.warn('[현대해상 헤더] 기입 실패:', e); }
    }

    const fileName = `${fd.insuredName || '청구서'}_${companyName || ''}.pdf`;
    await outputPdf(pdfDoc, mode, fileName);
    return true;
};



// ==========================================
// [범용 1페이지 PDF 생성 - 원본 완벽 동기화]
// ==========================================
window.generateGenericPDF = async function(fileKey, companyName, mode) {
    const { PDFDocument, rgb } = window.PDFLib;
    const { pdfBytes, fontBytes } = await loadPdfAndFont(null, fileKey);

    const pdfDoc = await PDFDocument.load(pdfBytes);
    pdfDoc.registerFontkit(window.fontkit);
    const customFont = await pdfDoc.embedFont(fontBytes);
    const pages = pdfDoc.getPages();
    const page  = pages[0];

    const fd   = collectFormData();
    const date = getTodayDateFields();
    const jm   = splitJumin(fd.jumin);
    const sig  = await getSignImage(pdfDoc, 'signature-pad');

    const coords = { ...window.FIELD_COORDS.DEFAULT, ...(window.FIELD_COORDS[fileKey] || {}) };
    const legacySignaturesDrawn = await drawLegacyMappedSignatures(pdfDoc, companyName, fd, fileKey);
    const txtOpt   = { font: customFont, size: 12, color: rgb(50/255, 50/255, 50/255) };
    const checkOpt = { font: customFont, size: 13, color: rgb(50/255, 50/255, 50/255) };
    const CHECK = 'V';

    // 9번째 원본 데이터 관계 연산 정밀 구동
    const isSameAsInsured = (fd.sameAsInsured === '예');
    const isUnder14 = (fd.insuredUnder14 === '예');
    const usesBenType = isUnder14 || !isSameAsInsured;

    console.log(`[DEBUG] contact branch check - company: ${companyName}, usesBenType: ${usesBenType}, isSameAsInsured: ${isSameAsInsured}`);

    // 피보험자 기본 정보 기입
    if (coords.name)    page.drawText(fd.insuredName, { x: coords.name.x,       y: coords.name.y,       ...txtOpt });
    if (coords.jumin1)  page.drawText(jm.jumin1,      { x: coords.jumin1.x,     y: coords.jumin1.y,     ...txtOpt });
    if (coords.jumin2)  page.drawText(jm.jumin2,      { x: coords.jumin2.x,     y: coords.jumin2.y,     ...txtOpt });
    if (coords.phone)   page.drawText(fd.phone,       { x: coords.phone.x,      y: coords.phone.y,      ...txtOpt });
    if (coords.content) page.drawText(fd.content,     { x: coords.content.x,    y: coords.content.y,    ...txtOpt });
    
    if (coords.year2) page.drawText(date.year2, { x: coords.year2.x, y: coords.year2.y, ...txtOpt });
    if (coords.month) page.drawText(date.month, { x: coords.month.x, y: coords.month.y, ...txtOpt });
    if (coords.day)   page.drawText(date.day,   { x: coords.day.x,   y: coords.day.y,   ...txtOpt });

    // 하단 최종 서명인명 및 서명 패드 (usesBenType 스위칭 흐름 매핑)
    const effectiveName = usesBenType ? fd.contractorName : fd.insuredName;
    const mainSig = usesBenType ? await getSignImage(pdfDoc, 'signature-pad-contractor') : sig;

    if (coords.signerName) page.drawText(effectiveName, { x: coords.signerName.x, y: coords.signerName.y, ...txtOpt });
    if (!legacySignaturesDrawn && mainSig && coords.sign) {
        page.drawImage(mainSig, { x: coords.sign.x, y: coords.sign.y, width: coords.sign.width, height: coords.sign.height });
    }

    // 금융 정보 기입
    if (fd.accountType === '기지급') {
        if (coords.bankName) page.drawText('기지급계좌', { x: coords.bankName.x, y: coords.bankName.y, ...txtOpt });
    } else {
        if (coords.bankName && fd.bankName)       page.drawText(fd.bankName, { x: coords.bankName.x, y: coords.bankName.y, ...txtOpt });
        if (coords.account && fd.account)         page.drawText(fd.account, { x: coords.account.x, y: coords.account.y, ...txtOpt });
        if (coords.accountHolder && fd.accountHolder) page.drawText(fd.accountHolder, { x: coords.accountHolder.x, y: coords.accountHolder.y, ...txtOpt });
    }

    // 계좌유형 한글-영어 파이프라인 매핑 완벽 해결
    if (coords.accountType) {
        const targetMark = coords.accountType[fd.accountType] || 
                           (fd.accountType === '일반' ? coords.accountType.general : 
                            fd.accountType === '기지급' ? coords.accountType.prepaid : coords.accountType.autoDebit);
        if (targetMark) page.drawText(CHECK, { x: targetMark.x, y: targetMark.y, ...checkOpt });
    }

    // 만 14세 미만 체크박스 매핑 보정
    if (coords.under14) {
        const mark = isUnder14 ? coords.under14.yes : coords.under14.no;
        if (mark) page.drawText(CHECK, { x: mark.x, y: mark.y, ...checkOpt });
    }

    if (coords.compensationRecipient) {
        const mark = (fd.compensationRecipient === '보험설계사') ? coords.compensationRecipient.agent : coords.compensationRecipient.claimant;
        if (mark) page.drawText(CHECK, { x: mark.x, y: mark.y, ...checkOpt });
    }

    // 계약자 고유 입력칸 데이터 주입
    if (usesBenType && coords.contractor) {
        const c = coords.contractor;
        const cjm = splitJumin(fd.contractorJumin);
        const contractorSig = await getSignImage(pdfDoc, 'signature-pad-contractor');

        if (c.name && fd.contractorName)   page.drawText(fd.contractorName,  { x: c.name.x,   y: c.name.y,   ...txtOpt });
        if (c.jumin1 && cjm.jumin1)        page.drawText(cjm.jumin1,         { x: c.jumin1.x, y: c.jumin1.y, ...txtOpt });
        if (c.jumin2 && cjm.jumin2)        page.drawText(cjm.jumin2,         { x: c.jumin2.x, y: c.jumin2.y, ...txtOpt });
        if (c.phone && fd.contractorPhone) page.drawText(fd.contractorPhone, { x: c.phone.x,  y: c.phone.y,  ...txtOpt });
        if (!legacySignaturesDrawn && contractorSig && c.sign) {
            page.drawImage(contractorSig, { x: c.sign.x, y: c.sign.y, width: c.sign.width, height: c.sign.height });
        }
        if (c.signerName && fd.contractorName) {
            page.drawText(fd.contractorName, { x: c.signerName.x, y: c.signerName.y, ...txtOpt });
        }
    }

    const fileName = `${fd.insuredName || '청구서'}_${companyName || ''}.pdf`;
    if (typeof window.applyClaimFormJsonCoordinates === 'function') {
        try { await window.applyClaimFormJsonCoordinates(pdfDoc, fileKey, fd, customFont, rgb); }
        catch (e) { console.warn('[청구 PDF 좌표] 추가 좌표 적용 건너뜀:', e); }
    }

    await outputPdf(pdfDoc, mode, fileName);
};

// ==========================================
// [범용 다페이지 PDF 생성 - 2026-07-19 신규]
// ------------------------------------------
// 엑셀 분석 결과 여러 페이지로 구성된 것으로 확인된 회사들을 위한 범용
// 생성기입니다. window.MULTI_PAGE_COORDS[fileKey] = { 페이지번호: {필드:좌표} }
// 구조를 그대로 순회하며 그려줍니다. 회사마다 별도 generate○○PDF() 함수를
// 만들 필요 없이, claim-coords.js에 좌표만 추가하면 바로 동작합니다.
//
// ⚠️ 좌표 자체가 엑셀 근사치이므로 실제 인쇄 결과와 다를 수 있습니다.
//    회사별로 확인 후 claim-coords.js의 MULTI_PAGE_COORDS[해당키] 숫자만
//    수정하면 됩니다 (이 함수는 그대로 두셔도 됩니다).
// ==========================================
window.generateMultiPagePDF = async function(fileKey, companyName, mode) {
    const { PDFDocument, rgb } = window.PDFLib;
    const { pdfBytes, fontBytes } = await loadPdfAndFont(null, fileKey);

    const pdfDoc = await PDFDocument.load(pdfBytes);
    pdfDoc.registerFontkit(window.fontkit);
    const customFont = await pdfDoc.embedFont(fontBytes);
    const pages = pdfDoc.getPages();

    const fd   = collectFormData();
    const jm   = splitJumin(fd.jumin);
    const juminText = (jm.jumin1 && jm.jumin2) ? `${jm.jumin1}-${jm.jumin2}` : (jm.jumin1 || '');

    const isSameAsInsured = (fd.sameAsInsured === '예');
    const isUnder14 = (fd.insuredUnder14 === '예');
    const usesBenType = isUnder14 || !isSameAsInsured;
    const effectiveName = usesBenType ? fd.contractorName : fd.insuredName;
    const mainSig = usesBenType ? await getSignImage(pdfDoc, 'signature-pad-contractor') : await getSignImage(pdfDoc, 'signature-pad');
    const contractorSig = await getSignImage(pdfDoc, 'signature-pad-contractor');

    const txtOpt = { font: customFont, size: 11, color: rgb(50/255, 50/255, 50/255) };

    const coordsAllPages = window.MULTI_PAGE_COORDS[fileKey] || {};
    const pageNumbers = Object.keys(coordsAllPages).map(Number).sort((a, b) => a - b);
    const mainPageNum = pageNumbers[0]; // 이름/주민번호/계좌 등이 있는 본문 페이지

    console.log(`[DEBUG] generateMultiPagePDF - company: ${companyName}, fileKey: ${fileKey}, pages: ${pageNumbers.join(',')}, usesBenType: ${usesBenType}`);
    const legacySignaturesDrawn = await drawLegacyMappedSignatures(pdfDoc, companyName, fd, fileKey);

    pageNumbers.forEach(pageNum => {
        const pdfPage = pages[pageNum - 1];
        if (!pdfPage) {
            console.warn(`[generateMultiPagePDF] "${fileKey}" ${pageNum}페이지가 PDF 템플릿에 없습니다 (템플릿 페이지 수 확인 필요)`);
            return;
        }
        const c = coordsAllPages[pageNum];
        const isMainPage = (pageNum === mainPageNum);

        if (c.name)  pdfPage.drawText(isMainPage ? (fd.insuredName || '') : (effectiveName || ''), { x: c.name.x, y: c.name.y, ...txtOpt });
        if (c.jumin && isMainPage) pdfPage.drawText(juminText, { x: c.jumin.x, y: c.jumin.y, ...txtOpt });
        if (c.phone && isMainPage) pdfPage.drawText(fd.phone || '', { x: c.phone.x, y: c.phone.y, ...txtOpt });
        if (c.bankName && fd.bankName)   pdfPage.drawText(fd.bankName, { x: c.bankName.x, y: c.bankName.y, ...txtOpt });
        if (c.account && fd.account)     pdfPage.drawText(fd.account,  { x: c.account.x, y: c.account.y, ...txtOpt });
        // ⚠️ beneficiaryName은 엑셀상 "수익자 이름" 자리이나, 예금주(accountHolder)
        //    자리와 겹치는 경우가 많아 우선 accountHolder로 매핑했습니다.
        //    실제 양식 확인 후 다르면 fd.insuredName 등으로 바꿔주세요.
        if (c.beneficiaryName && fd.accountHolder) pdfPage.drawText(fd.accountHolder, { x: c.beneficiaryName.x, y: c.beneficiaryName.y, ...txtOpt });

        if (!legacySignaturesDrawn && c.sign && mainSig) pdfPage.drawImage(mainSig, { x: c.sign.x, y: c.sign.y, width: 65, height: 22 });

        // 법정대리인 = 기존 코드의 "계약자(contractor)" 개념으로 매핑
        if (usesBenType && c.legalRepName && fd.contractorName) pdfPage.drawText(fd.contractorName, { x: c.legalRepName.x, y: c.legalRepName.y, ...txtOpt });
        if (!legacySignaturesDrawn && usesBenType && c.legalRepSign && contractorSig) pdfPage.drawImage(contractorSig, { x: c.legalRepSign.x, y: c.legalRepSign.y, width: 65, height: 22 });

        // relation, legalRepRelation, beneficiaryJumin, beneficiarySign은 현재
        // collectFormData()에 대응 필드/서명 캔버스가 없어 그리지 않습니다.
        // (좌표는 MULTI_PAGE_COORDS에 남겨두었으니 필드 추가 시 활용하세요)
    });

    const fileName = `${fd.insuredName || '청구서'}_${companyName || ''}.pdf`;
    if (typeof window.applyClaimFormJsonCoordinates === 'function') {
        try { await window.applyClaimFormJsonCoordinates(pdfDoc, fileKey, fd, customFont, rgb); }
        catch (e) { console.warn('[청구 PDF 좌표] 추가 좌표 적용 건너뜀:', e); }
    }

    await outputPdf(pdfDoc, mode, fileName);
};

// ==========================================
// 청구서 작성 단계별(위저드) 이동
// ==========================================
window._claimStep = 1;
const CLAIM_STEP_TOTAL = 5;

// 단계별 필수 항목 검사 — 비어 있으면 안내 후 false
function _claimStepValid(step) {
    const val = id => (document.getElementById(id)?.value || '').trim();
    const need = (ok, msg, focusId) => {
        if (ok) return true;
        alert(msg);
        const el = focusId && document.getElementById(focusId);
        if (el) { el.focus(); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return false;
    };
    if (step === 1) {
        if (!need(val('form-name'), '피보험자 이름을 입력해주세요.', 'form-name')) return false;
        if (!need(val('form-jumin-front').length === 6 && val('form-jumin-back').length === 7,
                  '피보험자 주민등록번호를 입력해주세요.', 'form-jumin-front')) return false;
        if (!need(val('form-phone'), '피보험자 연락처를 입력해주세요.', 'form-phone')) return false;
        if (!need(val('form-job'), '피보험자 직업을 선택해주세요.', 'form-job')) return false;
        if (val('form-same-as-insured') === '아니오') {
            if (!need(val('form-contractor-name'), '계약자 이름을 입력해주세요.', 'form-contractor-name')) return false;
            if (!need(val('form-contractor-jumin-front').length === 6 && val('form-contractor-jumin-back').length === 7,
                      '계약자 주민등록번호를 입력해주세요.', 'form-contractor-jumin-front')) return false;
            if (!need(val('form-contractor-phone'), '계약자 연락처를 입력해주세요.', 'form-contractor-phone')) return false;
        }
    }
    // 2단계(진료/사고 일시·내용)는 비워도 다음 단계로 넘어갈 수 있음
    if (step === 3) {
        if (val('form-account-type') !== '기지급') {
            if (!need(val('form-bank-name'), '은행명을 입력해주세요.', 'form-bank-name')) return false;
            if (!need(val('form-account'), '계좌번호를 입력해주세요.', 'form-account')) return false;
            if (!need(val('form-account-holder'), '예금주를 입력해주세요.', 'form-account-holder')) return false;
        }
    }
    return true;
}

// 숨겨져 있던 서명 캔버스가 보일 때 크기를 맞추고 기존 서명을 복원
function _claimResizeSignCanvases() {
    ['signature-pad', 'signature-pad-contractor', 'signature-pad-beneficiary', 'signature-pad-agent'].forEach(id => {
        const canvas = document.getElementById(id);
        if (!canvas || !canvas.parentElement) return;
        const w = canvas.parentElement.offsetWidth;
        if (!w || canvas.width === w) return;
        let saved = null;
        try {
            if (canvas.width && canvas.height) saved = canvas.toDataURL('image/png');
        } catch (e) { /* 무시 */ }
        canvas.width = w;
        canvas.height = 200;
        const ctx = canvas.getContext('2d');
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#0F172A';
        if (saved && saved.startsWith('data:image/png')) {
            const img = new Image();
            img.onload = () => ctx.drawImage(img, 0, 0);
            img.src = saved;
        }
    });
}

window.claimStepShow = function(step) {
    window._claimStep = Math.min(CLAIM_STEP_TOTAL, Math.max(1, step));
    document.querySelectorAll('[data-claim-step]').forEach(el => {
        el.style.display = Number(el.dataset.claimStep) === window._claimStep ? '' : 'none';
    });
    document.querySelectorAll('[data-step-bar]').forEach(el => {
        el.style.background = Number(el.dataset.stepBar) <= window._claimStep ? '#2563EB' : '#DCE3ED';
    });
    document.querySelectorAll('[data-step-label]').forEach(el => {
        const cur = Number(el.dataset.stepLabel) === window._claimStep;
        el.style.color = cur ? '#fff' : '';
        el.style.background = cur ? 'linear-gradient(135deg,#2563EB,#0EA5E9)' : '';
    });
    const prev = document.getElementById('btn-claim-prev');
    const next = document.getElementById('btn-claim-next');
    const preview = document.getElementById('btn-claim-preview');
    const download = document.getElementById('btn-claim-download');
    const last = window._claimStep === CLAIM_STEP_TOTAL;
    if (prev) prev.style.display = window._claimStep > 1 ? '' : 'none';
    if (next) next.style.display = last ? 'none' : '';
    if (preview) preview.style.display = last ? '' : 'none';
    if (download) download.style.display = last ? '' : 'none';
    requestAnimationFrame(_claimResizeSignCanvases);
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.claimStepMove = function(dir) {
    if (dir > 0 && !_claimStepValid(window._claimStep)) return;
    window.claimStepShow(window._claimStep + dir);
};

// 연락처 입력 시 하이픈 자동 입력 (010-XXXX-XXXX)
window.initClaimPhoneFormat = function() {
    ['form-phone', 'form-contractor-phone', 'form-auto-insurance-contact'].forEach(id => {
        const el = document.getElementById(id);
        if (!el || el.dataset.phoneFormatBound) return;
        el.dataset.phoneFormatBound = '1';
        el.addEventListener('input', () => {
            const digits = el.value.replace(/[^0-9]/g, '').slice(0, 11);
            let formatted = digits;
            if (digits.startsWith('02')) {
                if (digits.length > 2 && digits.length <= 5) formatted = digits.slice(0, 2) + '-' + digits.slice(2);
                else if (digits.length > 5 && digits.length <= 9) formatted = digits.slice(0, 2) + '-' + digits.slice(2, 5) + '-' + digits.slice(5);
                else if (digits.length > 9) formatted = digits.slice(0, 2) + '-' + digits.slice(2, 6) + '-' + digits.slice(6);
            } else {
                if (digits.length > 3 && digits.length <= 7) formatted = digits.slice(0, 3) + '-' + digits.slice(3);
                else if (digits.length > 7) formatted = digits.slice(0, 3) + '-' + digits.slice(3, 7) + '-' + digits.slice(7);
            }
            el.value = formatted;
        });
    });
};
