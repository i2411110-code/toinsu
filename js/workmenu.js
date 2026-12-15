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
        { id:'calculator',   group:'계산·조회', label:'재무 계산기', icon:'bi-calculator-fill', bg:'#E0F2FE', color:'#0284C7', type:'page', target:'page-calculator', desc:'재무 설계 계산 도구' },
    ];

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

    const ordered = () => {
        const { order } = load();
        const byId = Object.fromEntries(MENU_REGISTRY.map(m => [m.id, m]));
        const head = order.filter(id => byId[id]).map(id => byId[id]);
        const tail = MENU_REGISTRY.filter(m => !order.includes(m.id));
        return [...head, ...tail];
    };

    const go = (id) => {
    const m = MENU_REGISTRY.find(x => x.id === id);
    if (!m) return;
    if (m.type === 'url') window.open(m.target, '_blank', 'noopener');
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
.wm-grid { display:grid; grid-template-columns: repeat(4, 1fr); gap:14px; }
.wm-card { display:flex; align-items:center; gap:14px; border:1px solid #EEF1F5; border-radius:18px; padding:20px; cursor:pointer; background:white; transition:all .15s; }
.wm-card:hover { border-color:#D6E4F8; box-shadow:0 8px 22px rgba(37,99,235,.10); transform:translateY(-2px); }
.wm-card-ico { width:52px; height:52px; flex:0 0 52px; border-radius:14px; display:flex; align-items:center; justify-content:center; font-size:21px; }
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
.wm-btn-sub { background:#F2F4F6; color:#4E5968; }`;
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
    <div style="font-size:12px; color:#8B95A1; margin-bottom:14px;">체크한 메뉴만 표시되고, 드래그해서 순서를 바꿀 수 있어요. ⚡는 빠른 메뉴(최대 6개)예요.</div>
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

    let query = '';
    const search = (q) => { query = (q || '').trim(); render(); };

    const render = () => {
        ensureUI();
        const { hidden } = load();
        const items = ordered().filter(m => !hidden.includes(m.id));
        const empty = '<div class="wm-empty">표시할 메뉴가 없어요. [메뉴 편집]에서 추가해 보세요.</div>';

        const fav = document.getElementById('wm-fav-count');
        if (fav) fav.textContent = '즐겨찾기 ' + items.length;
        const searchInput = document.getElementById('wm-search');
        if (searchInput && searchInput.value !== query) searchInput.value = query;

        const pcItems = query
            ? items.filter(m => (m.label + ' ' + (m.desc || '')).includes(query))
            : items;
        const pc = document.getElementById('work-menu-grid');
        if (pc) {
            pc.innerHTML = pcItems.length ? pcItems.map(m => `
                <div class="wm-card" onclick="WorkMenu.go('${m.id}')">
                    <div class="wm-card-ico" style="background:${m.bg}; color:${m.color};"><i class="bi ${m.icon}"></i></div>
                    <div class="wm-card-text">
                        <div class="wm-card-name">${m.label}</div>
                        <div class="wm-card-desc">${m.desc || ''}</div>
                    </div>
                    <span class="wm-card-go">바로가기 →</span>
                </div>`).join('')
                : (query ? '<div class="wm-empty">검색 결과가 없어요.</div>' : empty);
        }

        const qg = document.getElementById('quick-menu-grid');
        if (qg) {
            const quickIds = (load().quick || []).slice(0,6);
            const qItems = quickIds.map(id => MENU_REGISTRY.find(m => m.id === id)).filter(Boolean);
            qg.innerHTML = qItems.length ? qItems.map(m => `<div onclick="WorkMenu.go('${m.id}')" style="text-align:center;cursor:pointer;"><div style="background:${m.bg};color:${m.color};border-radius:16px;padding:18px 0;font-size:22px;"><i class="bi ${m.icon}"></i></div><div style="font-size:13px;font-weight:700;margin-top:7px;">${m.label}</div></div>`).join('')
                : '<div style="grid-column:1/-1;color:#8B95A1;font-size:13px;text-align:center;padding:14px 0;">편집에서 빠른 메뉴를 골라보세요. (최대 6개)</div>';
        }
        const mo = document.getElementById('mobile-menu-grid');
        if (mo) {
            mo.innerHTML = items.length ? items.map(m => `
                <div class="mobile-quick-item" onclick="WorkMenu.go('${m.id}')">
                    <div class="mobile-quick-icon" style="background:${m.bg}; color:${m.color};"><i class="bi ${m.icon}"></i></div>
                    <span>${m.label}</span>
                </div>`).join('') : empty;
        }
    };

    const renderEditor = () => {
        const { hidden } = load(); const quick = load().quick || [];
        const items = ordered();
        let lastGroup = '';
        document.getElementById('wm-editor-list').innerHTML = items.map(m => {
            const head = m.group !== lastGroup ? `<div class="wm-group-label">${m.group}</div>` : '';
            lastGroup = m.group;
            return head + `
            <div class="wm-row" draggable="true" data-id="${m.id}" ondragstart="WorkMenu.dragStart(event,'${m.id}')" ondragover="event.preventDefault()" ondrop="WorkMenu.dropOn(event,'${m.id}')" style="cursor:grab;">
                <input type="checkbox" ${hidden.includes(m.id) ? '' : 'checked'} onchange="WorkMenu.toggle('${m.id}')">
                <div class="wm-ico" style="background:${m.bg}; color:${m.color};"><i class="bi ${m.icon}"></i></div>
                <div class="wm-name">${m.label}</div>
                <button class="wm-arrow" title="빠른 메뉴" style="${quick.includes(m.id) ? 'background:#EAF2FE;color:#2563EB;' : ''}" onclick="WorkMenu.toggleQuick('${m.id}')">⚡</button><button class="wm-arrow" onclick="WorkMenu.move('${m.id}',-1)"><i class="bi bi-chevron-up"></i></button>
                <button class="wm-arrow" onclick="WorkMenu.move('${m.id}',1)"><i class="bi bi-chevron-down"></i></button>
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
        const s = load(); s.quick = s.quick || [];
        if (s.quick.includes(id)) s.quick = s.quick.filter(x => x !== id);
        else {
            if (s.quick.length >= 6) { alert('빠른 메뉴는 최대 6개까지예요.'); return; }
            s.quick = [...s.quick, id];
        }
        save(s); render(); renderEditor();
    };
    const reset = () => {
        if (!confirm('전체 메뉴 표시 상태로 초기화할까요?')) return;
        save({ hidden:[], order:[] });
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

    window.WorkMenu = { render, go, toggle, move, reset, openEditor, closeEditor, search, dragStart, dropOn, toggleQuick, registry: MENU_REGISTRY };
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

    const start = () => { ensureUI(); check(); };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();