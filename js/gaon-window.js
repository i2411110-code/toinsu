/* gaon-window.js — 지정한 메뉴를 현재 화면 위 '창'으로 열고, 최소화해도 입력 내용을 유지합니다. */
(function () {
    'use strict';

    // 창으로 열 메뉴 (원하는 대로 추가/삭제)
    var PAGES = {
        'page-claim-main': '청구의 모든것',
        'page-silbi': '실비 계산기',
        'page-calculator': '재무 계산기',
        'page-hira-medical-analysis': '심평원 분석',
        'coverage-report': '보장분석 리포트'
    };

    function addStyle(css) {
        var s = document.createElement('style');
        s.textContent = css;
        document.head.appendChild(s);
    }

    var child = new URLSearchParams(location.search).get('gwin');

    /* ───── 창 안쪽(iframe) ───── */
    if (child && window.self !== window.top) {
        window.__gaonChild = true;
        addStyle('.navbar,.footer-bar,.floating-contact-wrap,#gaon-pet,#notice-modal,' +
                 '#pwa-banner,#pwa-ios-banner{display:none !important}');
        window.addEventListener('DOMContentLoaded', function () {
            // 창 안에서 '메인'으로 가려 하면 해당 메뉴의 첫 화면으로
            window.switchToMainView = function () { window.loadComponent(child); };
            // 로그인 후 대시보드가 그려지면 목표 메뉴로 이동
            var timer = setInterval(function () {
                if (window.__currentPage !== 'main-dashboard') return;
                clearInterval(timer);
                window.loadComponent(child);
            }, 100);
        });
        return;
    }

    /* ───── 바깥(원래 화면) ───── */
    addStyle(
        '#gwin-layer{display:none;position:fixed;inset:0;z-index:4800;background:rgba(15,23,42,.55);padding:24px;box-sizing:border-box;gap:12px;grid-template-columns:minmax(0,1200px);grid-template-rows:minmax(0,1fr);justify-content:center}' +
        '#gwin-layer.show{display:grid}' +
        '#gwin-layer.grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));grid-template-rows:none;grid-auto-rows:minmax(360px,1fr);overflow-y:auto}' +
        '.gwin{display:none;flex-direction:column;min-height:0;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.3)}' +
        '.gwin.active,#gwin-layer.grid .gwin{display:flex}' +
        '.gwin-head{display:flex;align-items:center;gap:8px;padding:8px 10px 8px 16px;background:#1E293B;color:#fff;font-weight:700;font-size:14px}' +
        '.gwin-head span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.gwin-head button{border:0;border-radius:8px;padding:7px 10px;background:rgba(255,255,255,.15);color:#fff;cursor:pointer;font:inherit;font-size:12px}' +
        '.gwin-head button[hidden]{display:none}' +
        '.gwin iframe{flex:1;border:0;width:100%;min-height:0}' +
        '#gwin-dock{position:fixed;left:12px;bottom:calc(46px + env(safe-area-inset-bottom));z-index:3500;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100vw - 90px)}' +
        '#gwin-dock button{border:1px solid #BFDBFE;border-radius:20px;padding:8px 14px;background:#EFF6FF;color:#1D4ED8;font:inherit;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.12)}' +
        '#gwin-dock .gwin-all{background:#2563EB;color:#fff}' +
        '#gwin-dock [hidden]{display:none}' +
        '#gwin-layer.max:not(.grid){padding:0;grid-template-columns:minmax(0,1fr)}' +
        '#gwin-layer.max:not(.grid) .gwin{border-radius:0}' +
        '@media (max-width:768px){#gwin-layer{padding:env(safe-area-inset-top) 0 0}.gwin{border-radius:0}}'
    );

    var wins = {};
    var layer, dock, allBtn;
    var maxed = false;   // 최대화 상태 (모든 창 공유)

    // 버튼 라벨/표시 여부를 현재 상태에 맞게 갱신
    function syncButtons() {
        var keys = Object.keys(wins);
        var n = keys.length;
        var grid = layer.classList.contains('grid');
        keys.forEach(function (k) {
            wins[k].zoom.textContent = grid ? '하나씩 보기' : '모아보기';
            wins[k].zoom.hidden = n < 2;
            wins[k].max.textContent = maxed ? '원래 크기' : '최대화';
            wins[k].max.hidden = grid;
        });
        allBtn.hidden = n < 2;
    }

    function hideAll() {
        layer.classList.remove('show');
        document.body.style.overflow = '';
    }

    // 최소화: 휴대폰 뒤로가기와 같은 경로로 처리
    function minimize() {
        if (history.state && history.state.gwin) history.back();
        else hideAll();
    }

    function reveal() {
        layer.classList.add('show');
        document.body.style.overflow = 'hidden';
        if (!(history.state && history.state.gwin)) history.pushState({ gwin: true }, '');
    }

    // 창 하나 크게 보기
    function show(page) {
        layer.classList.remove('grid');
        layer.classList.toggle('max', maxed);
        Object.keys(wins).forEach(function (k) {
            wins[k].el.classList.toggle('active', k === page);
        });
        syncButtons();
        reveal();
    }

    // 열린 창 전부 그리드로 보기
    function showGrid() {
        layer.classList.add('grid');
        syncButtons();
        reveal();
    }

    function close(page) {
        if (!confirm('창을 닫으면 입력한 내용이 사라집니다. 닫을까요?')) return;
        var wasGrid = layer.classList.contains('grid');
        wins[page].el.remove();
        wins[page].chip.remove();
        delete wins[page];
        var keys = Object.keys(wins);
        if (!keys.length) { minimize(); return; }
        if (wasGrid) {
            if (keys.length === 1) show(keys[0]); else syncButtons();
        } else {
            minimize();
            syncButtons();
        }
    }

    function open(page) {
        if (!wins[page]) {
            var el = document.createElement('div');
            el.className = 'gwin';
            el.innerHTML = '<div class="gwin-head"><span></span>' +
                '<button type="button"></button><button type="button"></button>' +
                '<button type="button">최소화</button><button type="button">닫기</button></div>';
            el.querySelector('span').textContent = PAGES[page];
            var btns = el.querySelectorAll('button');
            // 모아보기 ↔ 하나씩 보기
            btns[0].onclick = function () {
                if (layer.classList.contains('grid')) show(page); else showGrid();
            };
            // 최대화 ↔ 원래 크기
            btns[1].onclick = function () {
                maxed = !maxed;
                layer.classList.toggle('max', maxed);
                syncButtons();
            };
            // 최소화 (아래 dock으로)
            btns[2].onclick = minimize;
            btns[3].onclick = function () { close(page); };

            var frame = document.createElement('iframe');
            frame.title = PAGES[page];
            frame.allow = 'clipboard-write';
            frame.src = location.pathname + '?gwin=' + encodeURIComponent(page);
            el.appendChild(frame);
            layer.appendChild(el);   // iframe은 옮기면 새로 로드되므로 위치 고정

            var chip = document.createElement('button');
            chip.type = 'button';
            chip.textContent = PAGES[page];
            chip.onclick = function () { show(page); };
            dock.appendChild(chip);

            wins[page] = { el: el, chip: chip, zoom: btns[0], max: btns[1] };
            syncButtons();
        }
        show(page);
    }

    window.addEventListener('popstate', function () { if (layer) hideAll(); });

    // app.js(module)가 loadComponent를 만든 뒤에 가로채기
    window.addEventListener('DOMContentLoaded', function () {
        layer = document.createElement('div');
        layer.id = 'gwin-layer';
        dock = document.createElement('div');
        dock.id = 'gwin-dock';
        allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'gwin-all';
        allBtn.textContent = '모아보기';
        allBtn.hidden = true;
        allBtn.onclick = showGrid;
        dock.appendChild(allBtn);
        document.body.append(layer, dock);

        var original = window.loadComponent;
        if (typeof original !== 'function') return console.error('[gaon-window] loadComponent 없음');
        window.loadComponent = function (page, extra) {
            if (PAGES[page]) return Promise.resolve(open(page));
            return original(page, extra);
        };
    });
})();