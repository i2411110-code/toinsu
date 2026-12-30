(function () {
    const MENU_REGISTRY = [
        // ── 청구 ──
        { id:'claim-main',   group:'청구', label:'청구의 모든것', icon:'bi-send-fill',       bg:'#FFF0F0', color:'#E11D48', type:'page', target:'page-claim-main', desc:'모든 청구 프로세스 조회' },
        { id:'claim-select', group:'청구', label:'청구하기',      icon:'bi-send-fill',       bg:'#EEF2FF', color:'#4F46E5', type:'page', target:'page-claim-select', desc:'신속한 비대면/온라인 청구' },

        // ── 업무 ──
        { id:'hospital',     group:'업무', label:'병원근무',      icon:'bi-hospital-fill',   bg:'#ECFDF5', color:'#059669', type:'url',  target:'https://hospitol-ten.vercel.app/', desc:'병원 연계 및 근무 관리' },
        { id:'folder',       group:'업무', label:'자료폴더',      icon:'bi-folder-fill',     bg:'#FEF3C7', color:'#D97706', type:'url',  target:'https://naver.me/xNpxyjvi', desc:'업무 가이드 및 서식 모음' },
        { id:'recruit',      group:'업무', label:'이직 컨설팅',   icon:'bi-briefcase-fill',  bg:'#F0FDF4', color:'#16A34A', type:'page', target:'page-recruit', desc:'경력 관리 및 전문 컨설팅' },
        { id:'customer-center', group:'업무', label:'고객센터', icon:'bi-headset', bg:'#EAF2FE', color:'#2563EB', type:'page', target:'page-customer-center', desc:'보험사 고객센터 번호 안내' },
        { id:'private',      group:'업무', label:'고객관리',   icon:'bi-people-fill',     bg:'#EAF2FE', color:'#2563EB', type:'page', target:'page-private', desc:'고객 관리 및 보장 정보' },
        { id:'coverage',     group:'업무', label:'보장분석 리포트', icon:'bi-file-earmark-bar-graph-fill', bg:'#E6F4F5', color:'#1F6F78', type:'page', target:'coverage-report', desc:'AI 기반 보장분석 리포트' },
        { id:'gaon-office',  group:'업무', label:'가온 오피스',   icon:'bi-lock-fill',       bg:'#F5F3FF', color:'#7C3AED', type:'page', target:'page-가온 오피스', desc:'토스 DB 자동화' },
        { id:'calendar',     group:'업무', label:'캘린더',        icon:'bi-calendar3',       bg:'#FFF7ED', color:'#EA580C', type:'page', target:'page-calendar', desc:'일정 및 상담 스케줄 관리' },
        { id:'medical',      group:'업무', label:'심평원 분석',   icon:'bi-clipboard2-pulse', bg:'#ECFEFF', color:'#0891B2', type:'page', target:'page-hira-medical-analysis', desc:'심평원 진료 정보 분석' },
        { id:'work-tools', group:'업무', label:'업무 도구', icon:'bi-tools', bg:'#E8F3FF', color:'#2563EB', type:'tool', target:'', desc:'자주 쓰는 업무 도구 모음' },

        // ── 계산·조회 ──
        { id:'terms',        group:'계산·조회', label:'약관조회',    icon:'bi-search-heart',    bg:'#EAF2FE', color:'#2563EB', type:'page', target:'page-terms', desc:'보험 약관 빠른 조회' },
        { id:'precedent',    group:'계산·조회', label:'보험판례',    icon:'bi-bank2',           bg:'#F0FDF4', color:'#16A34A', type:'url',  target:'https://www.koicd.kr/brd/precedentList.do?sort=ddes', desc:'보험 판례 검색' },
        { id:'silbi',        group:'계산·조회', label:'실비계산기',  icon:'bi-calculator-fill', bg:'#EAF2FE', color:'#2563EB', type:'page', target:'page-silbi', desc:'실손보험금 간편 계산' },
        { id:'silson-baekgwa', group:'계산·조회', label:'실손 백과', icon:'bi-book', bg:'#FEF3C7', color:'#D97706', type:'page', target:'page-silson-baekgwa', desc:'세대별 실손보험 정리' },
        { id:'calculator',   group:'계산·조회', label:'재무 계산기', icon:'bi-calculator-fill', bg:'#E0F2FE', color:'#0284C7', type:'page', target:'page-calculator', desc:'재무 설계 계산 도구' },
    ];


    // v617 모바일(≤900px) 메인 홈 메뉴 고정 13개 (사용자 순서). 전체메뉴·PC 무변경, 저장 설정과 무관하게 이 순서로만 표시
    const MOBILE_HOME_IDS = ['claim-main','claim-select','hospital','folder','recruit','customer-center','private','calendar','terms','precedent','silbi','silson-baekgwa','calculator'];
    const isNarrowHome = () => { try { return window.matchMedia('(max-width:900px)').matches; } catch (e) { return false; } };
    const mobileHomeItems = () => MOBILE_HOME_IDS.map(id => MENU_REGISTRY.find(m => m.id === id)).filter(Boolean);

    const ICONS = {'insure': '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>', 'claim-main': '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h6"/>', 'claim-select': '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>', 'hospital': '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M2 21h20M12 7v6M9 10h6"/>', 'folder': '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', 'recruit': '<rect x="3" y="8" width="18" height="12" rx="3"/><path d="M9 8V6a3 3 0 0 1 6 0v2M3 13h18"/>', 'customer-center': '<path d="M4 13a8 8 0 0 1 16 0"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/><path d="M19 20a3 3 0 0 1-3 2h-2"/>', 'private': '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 5.5a3.5 3.5 0 0 1 0 6M18.5 15c1.7.8 2.5 2.4 2.5 5"/>', 'coverage': '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', 'gaon-office': '<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 'calendar': '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>', 'medical': '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 12h2l1.5-3 2 5L16 12h1"/>', 'work-tools': '<path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3z"/>', 'terms': '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6M11 8v6"/>', 'precedent': '<path d="M12 3v18M5 21h14M12 6l-5 0M12 6l5 0M7 6l-2.5 6a3.5 3.5 0 0 0 5 0zM17 6l-2.5 6a3.5 3.5 0 0 0 5 0z"/>', 'silson-baekgwa': '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>', 'silbi': '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>', 'calculator': '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>'};
    const GRADS = {'insure': '#2563EB,#38BDF8', 'claim-main': '#E11D48,#FB7185', 'claim-select': '#4F46E5,#818CF8', 'hospital': '#059669,#34D399', 'folder': '#D97706,#FBBF24', 'recruit': '#16A34A,#4ADE80', 'customer-center': '#2563EB,#60A5FA', 'private': '#2563EB,#7C3AED', 'coverage': '#0891B2,#22D3EE', 'gaon-office': '#7C3AED,#A78BFA', 'calendar': '#EA580C,#FB923C', 'medical': '#0891B2,#2DD4BF', 'work-tools': '#2563EB,#38BDF8', 'terms': '#2563EB,#818CF8', 'precedent': '#16A34A,#34D399', 'silbi': '#D97706,#FBBF24', 'silson-baekgwa': '#D97706,#F59E0B', 'calculator': '#0284C7,#38BDF8'};
    const iconHtml = (m, size) => `<svg width="${size||24}" height="${size||24}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[m.id] || ''}</svg>`;
    const gradBg = (m) => `linear-gradient(135deg,${GRADS[m.id] || '#2563EB,#60A5FA'})`;

    // 사용자 구분 키 (호출 시점에 계산)
    const userKey = () => {
        let id = 'guest';
        try {
            id = window._currentUser?.uid || window._currentUser?.email
              || window.currentUser?.uid || window.currentUser?.email
              || window.auth?.currentUser?.uid
              || window.currentUserId || 'guest';
        } catch (e) {}
        return 'workmenu:' + id;
    };

    const load = () => {
        try { return JSON.parse(localStorage.getItem(userKey())) || { hidden:[], order:[] }; }
        catch (e) { return { hidden:[], order:[] }; }
    };
    const save = (s) => {
        try { localStorage.setItem(userKey(), JSON.stringify(s)); } catch (e) {}
    };

    // 가온오피스는 운영자이거나 소속에 '토스'가 포함된 사용자만 표시
    const officeVisible = () => {
        try {
            if (window.GaonAccess && window.GaonAccess.canSeeOffice) return window.GaonAccess.canSeeOffice();
            return String(window.currentUserAffiliation || '').includes('토스');
        } catch (e) { return false; }
    };
    const visibleRegistry = () => MENU_REGISTRY.filter(m => m.id !== 'gaon-office' || officeVisible());

    const ordered = () => {
        const { order } = load();
        const byId = Object.fromEntries(visibleRegistry().map(m => [m.id, m]));
        const head = order.filter(id => byId[id]).map(id => byId[id]);
        const tail = visibleRegistry().filter(m => !order.includes(m.id));
        return [...head, ...tail];
    };

    // 빠른 메뉴 기본값 (미리보기 구성) — 저장된 선택이 없을 때만 채움
    const QUICK_VIRTUAL = { insure: { id:'insure', label:'보험사 전산', desc:'보험사별 전산 바로가기 · 권장 브라우저 열기' } };
    const DEFAULT_QUICK = ['insure','private','coverage','customer-center','calendar'];
    const QUICK_OVERRIDES = {
        private: { desc:'고객·계약·상담 기록 · 암호화 저장' },
        coverage: { desc:'보장 현황 분석' },
        'customer-center': { desc:'대표번호·팩스·등기주소' },
        calendar: { label:'일정', desc:'챙길 고객·상담 일정' }
    };
    const quickItem = (id) => { const m = QUICK_VIRTUAL[id] || MENU_REGISTRY.find(x => x.id === id); return m ? { ...m, ...(QUICK_OVERRIDES[id] || {}) } : m; };
    const QUICK_FIXED = ['insure','private']; // PC 1행 고정
    const DEFAULT_QUICK_MOBILE = ['private','claim-select','customer-center','terms','silbi'];
    const QUICK_FIXED_MOBILE = ['private','claim-select']; // 모바일 1행 고정
    const isMobileQuick = () => { try { return window.matchMedia('(max-width:768px)').matches; } catch (e) { return false; } };
    const quickConf = () => isMobileQuick()
        ? { key:'quickMobile', initKey:'quickMobileInit', def:DEFAULT_QUICK_MOBILE, fixed:QUICK_FIXED_MOBILE }
        : { key:'quick', initKey:'quickInit', def:DEFAULT_QUICK, fixed:QUICK_FIXED };
    const normalizeQuick = (q, fixed) => [...fixed, ...(q || []).filter(id => !fixed.includes(id))].slice(0,6);
    const ensureQuick = () => {
        const c = quickConf();
        const s = load();
        if (!s[c.initKey] && !(s[c.key] || []).length) { s[c.key] = [...c.def]; s[c.initKey] = true; }
        const fixed = normalizeQuick(s[c.key], c.fixed);
        if (JSON.stringify(fixed) !== JSON.stringify(s[c.key] || [])) { s[c.key] = fixed; s[c.initKey] = true; save(s); }
        return fixed;
    };

    const go = (id) => {
    if (id === 'insure') { window.navTool('page-insure','nonlife'); return; }
    const m = MENU_REGISTRY.find(x => x.id === id);
    if (!m) return;
    if (m.id === 'gaon-office' && !officeVisible()) return;
    if (m.id === 'folder' && window.GaonAccess) window.GaonAccess.openFolder();
    else if (m.type === 'url') window.open(m.target, '_blank', 'noopener');
    else if (m.type === 'tool') {
        if (window.WorkTools) window.WorkTools.open(m.target || undefined);
        else alert('업무 도구를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
    }
    else window.navigateTo(m.target, m.arg);
};

    // ── 스타일 + 편집 모달을 body에 직접 생성 ──
    const ensureUI = () => {
        if (!document.getElementById('wm-style')) {
            const st = document.createElement('style');
            st.id = 'wm-style';
            st.textContent = `
.wm-grid { display:grid; grid-template-columns: repeat(4, 1fr); gap:6px 26px; }
.wm-card { display:flex; align-items:flex-start; gap:13px; border:1px solid transparent; border-radius:13px; padding:17px 10px; cursor:pointer; background:transparent; transition:all .15s; }
.wm-card:hover { background:#EAF1FE; }
.wm-card-ico { width:38px; height:38px; flex:0 0 38px; border-radius:11px; display:flex; align-items:center; justify-content:center; font-size:21px; }
.wm-card-text { flex:1; min-width:0; }
.wm-card-name { font-size:16px; font-weight:800; color:#191F28; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.wm-card-desc { font-size:12.5px; color:#8B95A1; margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.wm-card-go { font-size:12px; font-weight:700; color:#B0B8C1; white-space:nowrap; }
.wm-card:hover .wm-card-go { color:#2563EB; }
.wm-empty { grid-column:1/-1; text-align:center; color:#8B95A1; font-size:13px; padding:24px 0; }
.wm-edit-btn { border:1px solid #E5E8EB; background:#F9FAFB; color:#4E5968; border-radius:10px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; transition:all .15s; }
.wm-edit-btn:hover { background:#EAF2FE; color:#2563EB; border-color:#BFDBFE; }
.wm-modal { position:fixed; inset:0; background:rgba(0,0,0,.45); z-index:9999; display:none; align-items:center; justify-content:center; padding:20px; }
.wm-modal.open { display:flex; }
.wm-modal-box { background:white; border-radius:20px; padding:22px; width:100%; max-width:460px; max-height:85vh; display:flex; flex-direction:column; }
.wm-close { border:none; background:none; font-size:18px; color:#8B95A1; cursor:pointer; }
.wm-editor-list { overflow-y:auto; flex:1; }
.wm-group-label { font-size:11px; font-weight:800; color:#8B95A1; margin:14px 0 6px; }
.wm-row { display:flex; align-items:center; gap:10px; padding:8px 10px; border:1px solid #F2F4F6; border-radius:12px; margin-bottom:6px; }
.wm-row input[type=checkbox] { width:18px; height:18px; accent-color:#2563EB; cursor:pointer; }
.wm-row .wm-ico { width:30px; height:30px; border-radius:9px; display:flex; align-items:center; justify-content:center; font-size:14px; }
.wm-row .wm-name { flex:1; font-size:13px; font-weight:700; color:#191F28; }
.wm-row .wm-arrow { border:none; background:#F2F4F6; border-radius:8px; width:28px; height:28px; cursor:pointer; color:#4E5968; }
.wm-row .wm-arrow:hover { background:#E5E8EB; }
.wm-btn-main, .wm-btn-sub { flex:1; border:none; border-radius:12px; padding:12px; font-size:14px; font-weight:800; cursor:pointer; }
.wm-btn-main { background:#2563EB; color:white; }
.wm-btn-sub { background:#F2F4F6; color:#4E5968; }
/* v423 빠른메뉴 드래그 편집 */
.gd-qhead{display:flex;align-items:center;justify-content:space-between;margin:22px 2px 12px;}
.gd-qhead h3{margin:0;font-size:17px;font-weight:900;color:#16283F;}
html.gaon-dark .gd-qhead h3{color:#E8EEF8;}
.gd-qeditbtn{border:1px solid #DCE6F2;background:#fff;color:#16283F;font:inherit;font-weight:800;font-size:13px;border-radius:999px;padding:9px 16px;cursor:pointer;}
.gd-qeditbtn:hover{border-color:#2563EB;color:#2563EB;}
html.gaon-dark .gd-qeditbtn{background:#10294E;border-color:#1E3E6E;color:#E8EEF8;}
html.gaon-dark .gd-qeditbtn:hover{border-color:#38BDF8;color:#38BDF8;}
.gd-qeditbar{display:none;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;border:1px solid #2563EB;border-radius:16px;padding:12px 14px;margin-bottom:12px;box-shadow:0 10px 30px rgba(37,99,235,.18);}
html.gaon-dark .gd-qeditbar{background:#10294E;}
.gd-qeditbar.on{display:flex;}
.gd-qeditbar b{font-size:14px;color:#16283F;}
html.gaon-dark .gd-qeditbar b{color:#E8EEF8;}
.gd-qeditbar p{margin:0;color:#71839C;font-size:12.5px;flex:1;min-width:180px;line-height:1.5;}
html.gaon-dark .gd-qeditbar p{color:#9FB3D1;}
.gd-qbtn{border:1px solid #DCE6F2;background:#EAF1FE;color:#16283F;font:inherit;font-weight:800;font-size:13px;border-radius:999px;padding:9px 15px;cursor:pointer;}
html.gaon-dark .gd-qbtn{background:#132F57;border-color:#1E3E6E;color:#E8EEF8;}
.gd-qbtn.primary{background:linear-gradient(135deg,#2563EB,#38BDF8);border:0;color:#fff;}
.gd-qtray{display:none;margin:-10px 0 22px;background:#fff;border:1px solid #DCE6F2;border-radius:18px;padding:16px;}
html.gaon-dark .gd-qtray{background:#10294E;border-color:#1E3E6E;}
.gd-qtray.on{display:block;}
.gd-qtray.over{outline:3px solid #E11D48;outline-offset:2px;}
.gd-qtray h4{margin:0 0 4px;font-size:15px;color:#16283F;}
html.gaon-dark .gd-qtray h4{color:#E8EEF8;}
.gd-qtray p{margin:0 0 12px;color:#71839C;font-size:12.5px;}
html.gaon-dark .gd-qtray p{color:#9FB3D1;}
.gd-qchips{display:flex;flex-wrap:wrap;gap:9px;}
.gd-qchip{display:flex;align-items:center;gap:9px;border:1px solid #DCE6F2;background:#EAF1FE;color:#16283F;border-radius:999px;padding:7px 14px 7px 7px;font:inherit;font-weight:800;font-size:13px;cursor:grab;user-select:none;}
html.gaon-dark .gd-qchip{background:#132F57;border-color:#1E3E6E;color:#E8EEF8;}
.gd-qchip:active{cursor:grabbing;}
.gd-qchip .gd-qchip-ico{width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:0 0 auto;}
.gd-qbadge{position:absolute;top:10px;right:10px;z-index:3;border:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:900;cursor:pointer;padding:0;}
.gd-qbadge.x{background:#E11D48;color:#fff;box-shadow:0 6px 14px rgba(225,29,72,.4);}
.gd-qbadge.lock{background:rgba(8,26,54,.55);color:#fff;cursor:default;font-size:12px;}
.gd-qhandle{position:absolute;left:10px;top:10px;z-index:3;color:#71839C;font-weight:900;letter-spacing:2px;cursor:grab;font-size:13px;}
.gd-qbig .gd-qhandle{color:rgba(255,255,255,.85);}
#quick-menu-grid.q-editing>*[draggable="true"]{cursor:grab;animation:wmQWiggle .28s ease-in-out infinite alternate !important;}
#quick-menu-grid.q-editing>*:nth-child(even)[draggable="true"]{animation-delay:.14s !important;}
@keyframes wmQWiggle{from{transform:rotate(-.55deg)}to{transform:rotate(.55deg)}}
@media(prefers-reduced-motion:reduce){#quick-menu-grid.q-editing>*{animation:none !important;}}
#quick-menu-grid>*.q-over{outline:3px solid #38BDF8;outline-offset:2px;}
.gd-qtoast{position:fixed;left:50%;bottom:28px;transform:translate(-50%,20px);background:#0B2145;color:#fff;border:1px solid #2A4A7F;padding:13px 20px;border-radius:999px;font-weight:800;font-size:14px;opacity:0;pointer-events:none;transition:.25s;z-index:10000;box-shadow:0 16px 40px rgba(0,0,0,.4);}
.gd-qtoast.on{opacity:1;transform:translate(-50%,0);}
`;
            document.head.appendChild(st);
        }

        // 대시보드 HTML 안에 남아 있는 옛 모달은 제거
        document.querySelectorAll('#wm-modal').forEach(el => {
            if (el.parentElement !== document.body) el.remove();
        });

        if (!document.getElementById('wm-modal')) {
            const m = document.createElement('div');
            m.id = 'wm-modal';
            m.className = 'wm-modal';
            m.innerHTML = `
<div class="wm-modal-box">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <div style="font-size:18px; font-weight:800; color:#191F28;">업무 메뉴 편집</div>
        <button class="wm-close" onclick="WorkMenu.closeEditor()"><i class="bi bi-x-lg"></i></button>
    </div>
    <div style="font-size:12px; color:#8B95A1; margin-bottom:14px;">체크한 메뉴만 표시되고, 드래그해서 순서를 바꿀 수 있어요. 번개 아이콘은 빠른 메뉴(최대 6개)예요.</div>
    <div id="wm-editor-list" class="wm-editor-list"></div>
    <div style="display:flex; gap:8px; margin-top:16px;">
        <button class="wm-btn-sub" onclick="WorkMenu.reset()">전체 메뉴로 초기화</button>
        <button class="wm-btn-main" onclick="WorkMenu.closeEditor()">완료</button>
    </div>
</div>`;
            m.addEventListener('click', (e) => { if (e.target === m) closeEditor(); });
            document.body.appendChild(m);
        }
    };

    const TOOL_TABS = {
        '보험 도구': ['folder','claim-select','calculator','claim-main','silbi','silson-baekgwa','terms','precedent'],
        '업무 도구': ['private','coverage','medical','claim-select','folder','calendar','gaon-office'],
        '문서 도구': ['folder','work-tools'],
        '뉴스 도구': ['precedent']
    };
    const TOOL_EXTRAS = {
        '보험 도구': [
            { label:'환율변환기', desc:'통화별 환율 변환 (실시간)', icon:'bi-currency-exchange', run:"window.gdFxConverter()" },
            { label:'질병코드 조회', desc:'상병코드·질병 검색', icon:'bi-search', run:"window.openIcdModal()" },
            { label:'기대수명 계산기', desc:'나이별 기대수명 확인', icon:'bi-heart-pulse', run:"window.gdLifeExpectancy()" },
            { label:'보험료 비교', desc:'보험료 비교 화면', icon:'bi-bar-chart', run:"window.open('premium-compare.html','_blank','noopener')" }
        ],
        '업무 도구': [
            { label:'보험사 전산', desc:'보험사별 전산 바로가기', icon:'bi-display', run:"window.navTool('page-insure','nonlife')" }
        ],
        '문서 도구': [
            { label:'청구 서류 안내', desc:'보험사별 필요 서류', icon:'bi-file-earmark-medical', run:"window.switchToClaimView()" },
            { label:'공지사항', desc:'업데이트 소식', icon:'bi-megaphone', run:"window.openNoticeListModal()" }
        ],
        '뉴스 도구': [
            { label:'오늘의 뉴스', desc:'보험 업계 소식', icon:'bi-newspaper', run:"window.switchToNewsView()" },
            { label:'지수·환율', desc:'코스피·달러 실시간', icon:'bi-graph-up', run:"window.gdFxConverter()" },
            { label:'공지사항', desc:'업데이트 소식', icon:'bi-megaphone', run:"window.openNoticeListModal()" }
        ]
    };
    let toolTab = '보험 도구';
    const setToolTab = (t) => { toolTab = t; render(); };

    let query = '';
    const search = (q) => { query = (q || '').trim(); render(); };


    // ── v423 빠른메뉴 인라인 드래그 편집 ──
    let qEditing = false, qDraft = null, qConf = null;
    let qToastTimer = null;
    const qToast = (msg) => {
        let t = document.getElementById('gd-qtoast');
        if (!t) { t = document.createElement('div'); t.id = 'gd-qtoast'; t.className = 'gd-qtoast'; document.body.appendChild(t); }
        t.textContent = msg; t.classList.add('on');
        clearTimeout(qToastTimer); qToastTimer = setTimeout(() => t.classList.remove('on'), 2200);
    };
    const qPad = (arr) => { const a = [...arr]; while (a.length < 6) a.push(null); return a.slice(0, 6); };
    const openQuickEditor = () => {
        qConf = quickConf();
        qDraft = qPad(ensureQuick());
        qEditing = true;
        render();
        const g = document.getElementById('quick-menu-grid');
        if (g) g.scrollIntoView({ behavior:'smooth', block:'center' });
    };
    const qCancel = () => { qEditing = false; qDraft = null; qConf = null; render(); qToast('편집을 취소했어요.'); };
    const qSave = () => {
        const c = qConf || quickConf();
        const s = load();
        s[c.key] = normalizeQuick((qDraft || []).filter(Boolean), c.fixed);
        s[c.initKey] = true;
        save(s);
        qEditing = false; qDraft = null; qConf = null;
        render();
        qToast(c.key === 'quickMobile' ? '모바일 빠른 메뉴를 저장했어요.' : 'PC 빠른 메뉴를 저장했어요.');
    };
    const qDefault = () => { const c = qConf || quickConf(); qDraft = qPad([...c.def]); render(); qToast('기본 구성으로 되돌렸어요. 저장을 눌러야 반영돼요.'); };
    const qAdd = (id, idx) => {
        if (!qEditing || !qDraft || qDraft.includes(id)) return;
        if (isNarrowHome() && !MOBILE_HOME_IDS.includes(id)) return;
        if (idx == null) idx = qDraft.indexOf(null);
        if (idx < 0) { qToast('빠른 메뉴는 최대 6개예요. 하나 빼고 넣어주세요.'); return; }
        if ((qConf || quickConf()).fixed.includes(qDraft[idx])) { qToast('고정 칸에는 넣을 수 없어요.'); return; }
        qDraft[idx] = id; render();
    };
    const qRemove = (idx) => {
        if (!qEditing || !qDraft) return;
        if ((qConf || quickConf()).fixed.includes(qDraft[idx])) return;
        qDraft[idx] = null; render();
    };
    const qDragStart = (e, from, val) => {
        try { e.dataTransfer.setData('text/plain', JSON.stringify({ from, id: from === 'cand' ? val : undefined, idx: from === 'slot' ? +val : undefined })); e.dataTransfer.effectAllowed = 'move'; } catch (err) {}
    };
    const qDragOver = (e, el) => { if (!qEditing) return; e.preventDefault(); if (el) el.classList.add(el.id === 'quick-tray' ? 'over' : 'q-over'); };
    const qDragLeave = (el) => { if (el) el.classList.remove('over', 'q-over'); };
    const qParseDrag = (e) => { try { return JSON.parse(e.dataTransfer.getData('text/plain')); } catch (err) { return null; } };
    const qDropSlot = (e, target) => {
        e.preventDefault(); qDragLeave(e.currentTarget);
        if (!qEditing || !qDraft) return;
        const data = qParseDrag(e); if (!data) return;
        if ((qConf || quickConf()).fixed.includes(qDraft[target])) { qToast('고정 칸은 바꿀 수 없어요.'); return; }
        if (data.from === 'cand') qAdd(data.id, target);
        else if (data.from === 'slot' && data.idx !== target) { [qDraft[data.idx], qDraft[target]] = [qDraft[target], qDraft[data.idx]]; render(); }
    };
    const qDropTray = (e) => {
        e.preventDefault(); qDragLeave(e.currentTarget);
        if (!qEditing || !qDraft) return;
        const data = qParseDrag(e); if (!data) return;
        if (data.from === 'slot') { qRemove(data.idx); qToast('빠른 메뉴에서 뺐어요.'); }
    };

    const setHtml = (el, html) => { if (el && el.__wmHtml !== html) { el.__wmHtml = html; el.innerHTML = html; } };
    const render = () => {
        ensureUI();
        const { hidden } = load();
        const items = ordered().filter(m => !hidden.includes(m.id));
        const empty = '<div class="wm-empty">표시할 메뉴가 없어요. [메뉴 편집]에서 추가해 보세요.</div>';

        const fav = document.getElementById('wm-fav-count');
        if (fav) fav.textContent = '즐겨찾기 ' + items.length;
        const searchInput = document.getElementById('wm-search');
        if (searchInput && searchInput.value !== query) searchInput.value = query;

        const narrowHome = isNarrowHome();
        const tabIds = TOOL_TABS[toolTab] || [];
        const pcItems = (query
            ? items.filter(m => (m.label + ' ' + (m.desc || '')).includes(query))
            : items.filter(m => tabIds.includes(m.id)))
            .filter(m => !narrowHome || MOBILE_HOME_IDS.includes(m.id));
        const tabsEl = document.getElementById('wm-tool-tabs');
        if (tabsEl) {
            setHtml(tabsEl, Object.keys(TOOL_TABS).map(t =>
                `<button type="button" class="${t === toolTab && !query ? 'on' : ''}" aria-pressed="${t === toolTab && !query}" onclick="WorkMenu.setToolTab('${t}')">${t}</button>`).join(''));
        }
        const pc = document.getElementById('work-menu-grid');
        if (pc) {
            let pcHtml = pcItems.length ? pcItems.map(m => `
                <div class="wm-card" onclick="WorkMenu.go('${m.id}')">
                    <div class="wm-card-ico" style="background:${gradBg(m)}; color:white; box-shadow:0 8px 18px rgba(37,99,235,.22);">${iconHtml(m,24)}</div>
                    <div class="wm-card-text">
                        <div class="wm-card-name">${m.label}</div>
                        <div class="wm-card-desc">${m.desc || ''}</div>
                    </div>
                    <span class="wm-card-go">바로가기 →</span>
                </div>`).join('')
                : (query ? '<div class="wm-empty">검색 결과가 없어요.</div>' : empty);
            if (!query && !narrowHome && TOOL_EXTRAS[toolTab]) {
                pcHtml += TOOL_EXTRAS[toolTab].map(x => `
                <div class="wm-card" onclick="${x.run}">
                    <div class="wm-card-ico" style="background:linear-gradient(135deg,#2563EB,#60A5FA); color:white; box-shadow:0 8px 18px rgba(37,99,235,.22);"><i class="bi ${x.icon}"></i></div>
                    <div class="wm-card-text"><div class="wm-card-name">${x.label}</div><div class="wm-card-desc">${x.desc}</div></div>
                    <span class="wm-card-go">바로가기 →</span>
                </div>`).join('');
            }
            setHtml(pc, pcHtml);
        }
        const qg = document.getElementById('quick-menu-grid');
        if (qg) {
            const conf = qEditing && qConf ? qConf : quickConf();
            const rawSlots = qEditing && qDraft ? qDraft : qPad(ensureQuick());
            const slots = narrowHome ? rawSlots.map(id => (id && MOBILE_HOME_IDS.includes(id)) ? id : null) : rawSlots;
            const bigGrads = ['linear-gradient(130deg,#2563EB,#38BDF8)','linear-gradient(130deg,#0F2A52,#0E7490)'];
            const AREAS = ['1/1/2/2','2/1/3/2','1/2/2/3','1/3/2/4','2/2/3/3','2/3/3/4'];
            const BIG_PNG = { insure:'icons/hero-laptop.png', private:'icons/hero-robot.png' };
            qg.classList.toggle('q-editing', qEditing);
            const cards = slots.map((id, i) => {
                const dropAttrs = qEditing ? ` ondragover="WorkMenu.qDragOver(event,this)" ondragleave="WorkMenu.qDragLeave(this)" ondrop="WorkMenu.qDropSlot(event,${i})"` : '';
                if (!id) return `<div ${qEditing ? '' : 'onclick="WorkMenu.openQuickEditor()"'} class="gd-qadd" style="grid-area:${AREAS[i]};border:1px dashed #C4D2E8;border-radius:16px;padding:18px 16px;cursor:pointer;box-sizing:border-box;min-width:0;color:#71839C;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;position:relative;"${dropAttrs}><div style="width:46px;height:46px;border-radius:13px;background:#EAF1FE;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;color:#2563EB;">+</div><div style="font-weight:800;font-size:15px;margin-top:12px;color:#16283F;">메뉴 추가</div><div style="color:#71839C;font-size:12px;margin-top:5px;">즐겨 찾는 메뉴 등록</div></div>`;
                const m = quickItem(id);
                if (!m) return `<div class="gd-qadd" style="grid-area:${AREAS[i]};border:1px dashed #C4D2E8;border-radius:16px;box-sizing:border-box;min-width:0;position:relative;"${dropAttrs}></div>`;
                const isFixed = conf.fixed.includes(id);
                const editAttrs = qEditing && !isFixed ? ` draggable="true" ondragstart="WorkMenu.qDragStart(event,'slot',${i})"` : '';
                const badges = qEditing
                    ? (isFixed ? '<span class="gd-qbadge lock" title="고정 메뉴"><i class="bi bi-lock-fill"></i></span>'
                               : `<span class="gd-qhandle">⠿</span><button type="button" class="gd-qbadge x" aria-label="${m.label} 빼기" onclick="event.stopPropagation();WorkMenu.qRemove(${i})">✕</button>`)
                    : '';
                const click = qEditing ? '' : `onclick="WorkMenu.go('${m.id}')" `;
                if (i < 2) return `<div ${click}class="gd-qbig" style="grid-area:${AREAS[i]};background:${bigGrads[i]};border-radius:16px;padding:18px 20px;cursor:pointer;color:white;display:flex;align-items:center;gap:14px;box-sizing:border-box;min-width:0;overflow:hidden;position:relative;"${editAttrs}${dropAttrs}><div style="flex:1;min-width:0;"><div style="font-weight:900;font-size:19px;word-break:keep-all;">${m.label}</div><div style="color:rgba(255,255,255,.88);font-size:12.5px;margin-top:6px;line-height:1.5;word-break:keep-all;">${m.desc||''}</div></div>${BIG_PNG[m.id] ? `<img src="${BIG_PNG[m.id]}" alt="" style="height:104px;width:auto;max-width:46%;object-fit:contain;flex:0 0 auto;filter:drop-shadow(0 10px 18px rgba(0,0,0,.35));">` : `<div style="width:52px;height:52px;border-radius:14px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.35);display:flex;align-items:center;justify-content:center;flex:0 0 auto;">${iconHtml(m,28)}</div>`}${badges}</div>`;
                return `<div ${click}class="gd-qsmall" style="grid-area:${AREAS[i]};border-radius:16px;padding:18px 16px;cursor:pointer;box-sizing:border-box;min-width:0;position:relative;"${editAttrs}${dropAttrs}><div style="width:42px;height:42px;border-radius:13px;background:${gradBg(m)};display:flex;align-items:center;justify-content:center;box-shadow:0 8px 18px rgba(37,99,235,.22);"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[m.id]||''}</svg></div><div style="font-weight:800;font-size:15px;margin-top:12px;color:#16283F;word-break:keep-all;">${m.label}</div><div style="color:#71839C;font-size:11.5px;margin-top:4px;line-height:1.45;word-break:keep-all;">${m.desc||''}</div>${badges}</div>`;
            });
            setHtml(qg, cards.join(''));
            // 편집 버튼/편집바/후보 트레이 동기화 (내용 같으면 재렌더 없음)
            const editBtn = document.getElementById('quick-edit-btn');
            if (editBtn) editBtn.style.display = qEditing ? 'none' : '';
            const bar = document.getElementById('quick-editbar');
            if (bar) {
                bar.classList.toggle('on', qEditing);
                if (qEditing) setHtml(bar, '<b>편집 중</b><p>후보 메뉴를 빈 칸이나 카드 위로 끌어다 놓으세요. 카드를 후보 목록으로 끌면 빠지고, 카드끼리 끌면 순서가 바뀌어요.</p><button type="button" class="gd-qbtn" onclick="WorkMenu.qDefault()">기본값</button><button type="button" class="gd-qbtn" onclick="WorkMenu.qCancel()">취소</button><button type="button" class="gd-qbtn primary" onclick="WorkMenu.qSave()">저장</button>');
            }
            const tray = document.getElementById('quick-tray');
            if (tray) {
                tray.classList.toggle('on', qEditing);
                if (qEditing) {
                    const used = slots.filter(Boolean);
                    const cand = (narrowHome ? mobileHomeItems() : [QUICK_VIRTUAL.insure, ...visibleRegistry()]).filter(m => !used.includes(m.id));
                    setHtml(tray, '<h4>후보 메뉴</h4><p>끌어다 넣거나 탭해서 추가하세요. 카드를 여기로 끌면 빠른 메뉴에서 빠져요.</p><div class="gd-qchips">'
                        + (cand.length ? cand.map(m => `<button type="button" class="gd-qchip" draggable="true" ondragstart="WorkMenu.qDragStart(event,'cand','${m.id}')" onclick="WorkMenu.qAdd('${m.id}')"><span class="gd-qchip-ico" style="background:${gradBg(m)};">${iconHtml(m,17)}</span>${m.label}</button>`).join('')
                                       : '<span style="color:#71839C;font-size:13px">모든 메뉴가 들어가 있어요.</span>')
                        + '</div>');
                    tray.ondragover = (e) => qDragOver(e, tray);
                    tray.ondragleave = () => qDragLeave(tray);
                    tray.ondrop = qDropTray;
                }
            }
        }
        const mo = document.getElementById('mobile-menu-grid');
        if (mo) {
            const moItems = mobileHomeItems();
            setHtml(mo, moItems.length ? moItems.map(m => `
                <div class="mobile-quick-item" onclick="WorkMenu.go('${m.id}')">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${(GRADS[m.id]||'#2563EB').split(',')[0]}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[m.id]||''}</svg>
                    <span>${m.label}</span>
                </div>`).join('') : empty);
        }
    };

    const renderEditor = () => {
        const { hidden } = load(); const quick = ensureQuick();
        const narrowHome = isNarrowHome();
        const items = narrowHome ? mobileHomeItems() : ordered();
        let lastGroup = '';
        const qFixed = quickConf().fixed;
        const insureBtn = qFixed.includes('insure')
            ? '<button class="wm-arrow" disabled title="고정" style="background:#EAF2FE;color:#2563EB;opacity:.55;cursor:default;"><i class="bi bi-pin-fill"></i></button>'
            : `<button class="wm-arrow" title="빠른 메뉴" style="${quick.includes('insure') ? 'background:#EAF2FE;color:#2563EB;' : ''}" onclick="WorkMenu.toggleQuick('insure')"><i class="bi bi-lightning"></i></button>`;
        const insureRow = narrowHome ? '' : `<div class="wm-group-label">빠른 메뉴${isMobileQuick() ? ' (모바일)' : ''}</div><div class="wm-row"><div class="wm-ico" style="background:${gradBg(QUICK_VIRTUAL.insure)}; color:white;">${iconHtml(QUICK_VIRTUAL.insure,16)}</div><div class="wm-name">보험사 전산</div>${insureBtn}</div>`;
        document.getElementById('wm-editor-list').innerHTML = insureRow + items.map(m => {
            const head = m.group !== lastGroup ? `<div class="wm-group-label">${m.group}</div>` : '';
            lastGroup = m.group;
            return head + `
            <div class="wm-row" ${narrowHome ? '' : `draggable="true" data-id="${m.id}" ondragstart="WorkMenu.dragStart(event,'${m.id}')" ondragover="event.preventDefault()" ondrop="WorkMenu.dropOn(event,'${m.id}')" style="cursor:grab;"`}>
                ${narrowHome ? '' : `<input type="checkbox" ${hidden.includes(m.id) ? '' : 'checked'} onchange="WorkMenu.toggle('${m.id}')">`}
                <div class="wm-ico" style="background:${gradBg(m)}; color:white;">${iconHtml(m,16)}</div>
                <div class="wm-name">${m.label}</div>
                ${qFixed.includes(m.id) ? '<button class="wm-arrow" disabled title="고정" style="background:#EAF2FE;color:#2563EB;opacity:.55;cursor:default;"><i class="bi bi-pin-fill"></i></button>' : `<button class="wm-arrow" title="빠른 메뉴" style="${quick.includes(m.id) ? 'background:#EAF2FE;color:#2563EB;' : ''}" onclick="WorkMenu.toggleQuick('${m.id}')"><i class="bi bi-lightning"></i></button>`}${narrowHome ? '' : `<button class="wm-arrow" onclick="WorkMenu.move('${m.id}',-1)"><i class="bi bi-chevron-up"></i></button>
                <button class="wm-arrow" onclick="WorkMenu.move('${m.id}',1)"><i class="bi bi-chevron-down"></i></button>`}
            </div>`;
        }).join('');
    };

    const toggle = (id) => {
        const s = load();
        s.hidden = s.hidden.includes(id) ? s.hidden.filter(x => x !== id) : [...s.hidden, id];
        save(s); render();
    };

    const move = (id, dir) => {
        const s = load();
        const ids = ordered().map(m => m.id);
        const i = ids.indexOf(id), j = i + dir;
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        s.order = ids;
        save(s); render(); renderEditor();
    };

    let dragId = '';
    const dragStart = (e, id) => { dragId = id; e.dataTransfer.effectAllowed = 'move'; };
    const dropOn = (e, targetId) => {
        e.preventDefault();
        if (!dragId || dragId === targetId) return;
        const s = load();
        const ids = ordered().map(m => m.id).filter(id => id !== dragId);
        ids.splice(ids.indexOf(targetId), 0, dragId);
        s.order = ids; save(s); render(); renderEditor();
    };
    const toggleQuick = (id) => {
        if (isNarrowHome() && !MOBILE_HOME_IDS.includes(id)) return;
        const c = quickConf();
        if (c.fixed.includes(id)) return;
        const s = load(); if (!s[c.initKey] && !(s[c.key] || []).length) s[c.key] = [...c.def];
        s[c.initKey] = true; s[c.key] = normalizeQuick(s[c.key], c.fixed);
        if (s[c.key].includes(id)) s[c.key] = s[c.key].filter(x => x !== id);
        else {
            if (s[c.key].length >= 6) { alert('빠른 메뉴는 최대 6개까지예요.'); return; }
            s[c.key] = [...s[c.key], id];
        }
        save(s); render(); renderEditor();
    };
    const reset = () => {
        if (!confirm('전체 메뉴 표시 상태로 초기화할까요?')) return;
        const s = load(); save({ hidden:[], order:[], quick:s.quick || [], quickInit:!!s.quickInit, quickMobile:s.quickMobile || [], quickMobileInit:!!s.quickMobileInit });
        render(); renderEditor();
    };

    const openEditor = () => {
        ensureUI();
        renderEditor();
        document.getElementById('wm-modal').classList.add('open');
    };
    const closeEditor = () => {
        const modal = document.getElementById('wm-modal');
        if (modal) modal.classList.remove('open');
    };

    window.WorkMenu = { render, setToolTab, go, toggle, move, reset, openEditor, closeEditor, search, dragStart, dropOn, toggleQuick, openQuickEditor, qAdd, qRemove, qSave, qCancel, qDefault, qDragStart, qDragOver, qDragLeave, qDropSlot, qDropTray, registry: MENU_REGISTRY };
    window.renderWorkMenu = render;

    // 대시보드가 innerHTML로 (다시) 그려질 때마다 자동으로 메뉴를 채움
    let queued = false;
    const check = () => {
        queued = false;
        const pc = document.getElementById('work-menu-grid');
        const mo = document.getElementById('mobile-menu-grid');
        if ((pc && !pc.childElementCount) || (mo && !mo.childElementCount)) render();
        // 대시보드 안에 옛 모달이 다시 생기면 제거
        document.querySelectorAll('#wm-modal').forEach(el => {
            if (el.parentElement !== document.body) el.remove();
        });
    };
    new MutationObserver(() => {
        if (!queued) { queued = true; requestAnimationFrame(check); }
    }).observe(document.documentElement, { childList: true, subtree: true });

    let lastOfficeVisible = officeVisible();
    setInterval(() => {
        const now = officeVisible();
        if (now !== lastOfficeVisible) { lastOfficeVisible = now; render(); }
    }, 1500);
    window.addEventListener('gaon-profile-updated', () => { lastOfficeVisible = officeVisible(); render(); });

    let lastMobileQuick = isMobileQuick();
    let lastNarrowHome = isNarrowHome();
    window.addEventListener('resize', () => {
        const now = isMobileQuick();
        const narrowNow = isNarrowHome();
        if (now !== lastMobileQuick || narrowNow !== lastNarrowHome) { lastMobileQuick = now; lastNarrowHome = narrowNow; if (qEditing) { qEditing = false; qDraft = null; qConf = null; } render(); }
    });
    const start = () => { ensureUI(); check(); };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();
