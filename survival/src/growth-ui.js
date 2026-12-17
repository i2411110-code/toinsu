import { CHARS, COMMON, CURSE, TREES, TREE_COSTS, WEAPON_UNLOCK, masteryLevel, masteryTitle, saveGrowth } from './growth.js?v=293';

const css = `.growth-overlay{position:fixed;inset:0;z-index:60;background:rgba(2,6,23,.82);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box}
.growth-card{width:min(860px,100%);max-height:92dvh;overflow:auto;background:linear-gradient(160deg,#0b1e3a,#123a6d);color:#fff;border-radius:20px;padding:20px;box-sizing:border-box;font-family:system-ui,sans-serif}
.growth-card h2{margin:0}.growth-sub{color:#bcd7ff;font-size:13px;line-height:1.6}
.growth-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;margin:12px 0}
.growth-item{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:13px}
.growth-item.sel{border-color:#facc15}.growth-item p{color:#bcd7ff;font-size:12.5px;line-height:1.55;margin:6px 0}
.growth-btn{border:0;border-radius:10px;padding:9px 13px;background:#2563eb;color:#fff;font-weight:800;cursor:pointer}
.growth-btn:disabled{background:#475569;cursor:default}.growth-btn.gold{background:#facc15;color:#422006}
.growth-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}
.growth-tabs button{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.08);color:#fff;border-radius:999px;padding:8px 13px;font-weight:800;cursor:pointer}
.growth-tabs button.on{background:#2563eb}.growth-cost{color:#facc15;font-weight:900}
.growth-char{text-align:center;position:relative;overflow:hidden}
.char-sprite{width:96px;height:96px;margin:0 auto;background-repeat:no-repeat;background-size:400% 900%;background-position:0 62.5%;image-rendering:pixelated;display:flex;align-items:center;justify-content:center;font-size:52px}
.char-sprite.has-img{font-size:0}
.growth-char:hover .char-sprite.has-img,.growth-char:active .char-sprite.has-img{animation:charAtk .55s steps(4) infinite}
@keyframes charAtk{from{background-position-x:0}to{background-position-x:133.333%}}
.growth-char.locked .char-sprite{filter:grayscale(1) brightness(.45)}
.char-lock{position:absolute;top:34px;left:0;right:0;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:2px;font-weight:900;text-shadow:0 2px 6px #000}
.char-lock .ico{font-size:34px}.char-lock .price{color:#facc15}
.char-mini{display:inline-block;width:34px;height:34px;vertical-align:-9px;background-repeat:no-repeat;background-size:400% 900%;background-position:0 62.5%;image-rendering:pixelated;font-size:22px;text-align:center}
.char-mini.has-img{font-size:0}
.common-ico{display:inline-block;width:40px;height:40px;vertical-align:-12px;background-repeat:no-repeat;background-size:800% 500%;image-rendering:pixelated;font-size:26px;text-align:center;border-radius:10px;background-color:rgba(37,99,235,.35)}
.common-ico.has-img{font-size:0;background-color:transparent}
`;
let styled = false;
function ensureCss() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }
function overlay(html) {
  ensureCss();
  const o = document.createElement('div'); o.className = 'growth-overlay';
  o.innerHTML = `<div class="growth-card">${html}</div>`;
  o.addEventListener('click', (e) => { if (e.target === o) o.remove(); });
  document.body.appendChild(o);
  hydrateSprites(o);
  return o;
}

const ASSET = '../js/gaon-pet/gaon-assets/';
const charImg = (c) => ASSET + (c.img || 'gaon_survival.png');
const spriteHtml = (c, cls = 'char-sprite') => `<span class="${cls}" data-sprite="${charImg(c)}">${c.icon}</span>`;
const COMMON_CELL = { hp:[3,4], speed:[1,3], dmg:[4,3], exp:[5,4], magnet:[5,0], def:[5,2], crit:[2,4], regen:[5,1] };
function hydrateSprites(root) {
  root.querySelectorAll('[data-sprite]').forEach((el) => {
    const im = new Image();
    im.onload = () => { el.style.backgroundImage = `url(${el.dataset.sprite})`; el.classList.add('has-img'); };
    im.src = el.dataset.sprite;
  });
  root.querySelectorAll('[data-common-ico]').forEach((el) => {
    const [col, row] = COMMON_CELL[el.dataset.commonIco] || [0, 0];
    const im = new Image();
    im.onload = () => { el.style.backgroundImage = `url(${ASSET}basic_attacks.png)`; el.style.backgroundPosition = `${col / 7 * 100}% ${row / 4 * 100}%`; el.classList.add('has-img'); };
    im.src = ASSET + 'basic_attacks.png';
  });
}
const head = (title, s, admin) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2>${title}${admin ? ' <span style="background:#facc15;color:#422006;border-radius:999px;padding:2px 10px;font-size:12px;vertical-align:3px">운영자</span>' : ''}</h2><span class="growth-cost">🧊 서리 조각 ${s.shards}개</span></div>`;

export function openGrowthPanel(game) {
  const real = game.growth, s = game.growthEff ? game.growthEff() : real;
  const render = () => {
    game._refreshGrowthChip?.();
    const o = overlay(`${head('❄️ 영구 강화', s, game.admin)}
      <p class="growth-sub">모든 캐릭터에 적용돼요. 시작 무기는 아래에서 해금해요.</p>
      <div class="growth-grid">${COMMON.map((c) => {
        const lv = s.common[c.id] || 0, cost = c.costs[lv];
        return `<div class="growth-item"><span class="common-ico" data-common-ico="${c.id}">${c.icon}</span> <b>${c.name}</b> <span class="growth-sub">Lv.${lv}/5</span><p>${c.desc}</p>
        ${lv >= 5 ? '<button class="growth-btn" disabled>최대</button>' : `<button class="growth-btn" data-common="${c.id}" ${s.shards < cost ? 'disabled' : ''}>🧊 ${cost}개 강화</button>`}</div>`;
      }).join('')}</div>
      <h3>⚔️ 시작 무기 해금</h3><div class="growth-grid" id="gw"></div>
      <button class="growth-btn gold" data-close>닫기</button>`);
    const names = { whip: '할퀴기', magic_wand: '물고기 지팡이', knife: '얼음 칼', orbit: '눈꽃 궤도', lightning: '번개', mine: '눈꽃 지뢰', garlic: '마늘 향기', frost_nova: '서리 폭발', soul_drain: '영혼 흡수', boomerang: '물고기 부메랑', retro_blaster: '눈꽃 블래스터' };
    o.querySelector('#gw').innerHTML = Object.entries(WEAPON_UNLOCK).map(([id, cost]) => {
      const owned = s.weapons.includes(id), sel = s.startWeapon === id;
      return `<div class="growth-item ${sel ? 'sel' : ''}"><b>${names[id]}</b><p>${owned ? (sel ? '시작 무기로 선택됨' : '해금됨') : '아직 해금 안 됨'}</p>
      ${owned ? `<button class="growth-btn" data-start="${id}" ${sel ? 'disabled' : ''}>${sel ? '선택됨' : '시작 무기로 선택'}</button>`
              : `<button class="growth-btn" data-unlock="${id}" ${s.shards < cost ? 'disabled' : ''}>🧊 ${cost}개 해금</button>`}</div>`;
    }).join('');
    o.querySelector('[data-close]').onclick = () => o.remove();
    o.querySelectorAll('[data-common]').forEach((b) => b.onclick = () => {
      const c = COMMON.find((x) => x.id === b.dataset.common), lv = s.common[c.id] || 0;
      if (lv < 5 && s.shards >= c.costs[lv]) { s.shards -= c.costs[lv]; s.common[c.id] = lv + 1; saveGrowth(s); o.remove(); render(); }
    });
    o.querySelectorAll('[data-unlock]').forEach((b) => b.onclick = () => {
      const id = b.dataset.unlock, cost = WEAPON_UNLOCK[id];
      if (s.shards >= cost && !s.weapons.includes(id)) { s.shards -= cost; s.weapons.push(id); saveGrowth(s); o.remove(); render(); }
    });
    o.querySelectorAll('[data-start]').forEach((b) => b.onclick = () => { real.startWeapon = b.dataset.start; s.startWeapon = b.dataset.start; saveGrowth(real); o.remove(); render(); });
  };
  render();
}

export function openCharacterPanel(game) {
  const real = game.growth, s = game.growthEff ? game.growthEff() : real;
  let tab = s.char;
  const render = () => {
    game._refreshGrowthChip?.();
    const o = overlay(`${head('🐻‍❄️ 캐릭터', s, game.admin)}
      <p class="growth-sub">캐릭터마다 기본 공격과 스킬 트리가 달라요. 기본 공격은 그 캐릭터 전용으로 항상 발동해요.</p>
      <div class="growth-grid">${CHARS.map((c) => {
        const owned = s.chars.includes(c.id), lv = masteryLevel(s.mastery?.[c.id]);
        return `<div class="growth-item growth-char ${s.char === c.id ? 'sel' : ''} ${owned ? '' : 'locked'}">${spriteHtml(c)}${owned ? '' : `<div class="char-lock"><div class="ico">🔒</div><div class="price">🧊 ${c.price.toLocaleString()}개</div></div>`}<b>${c.name}</b>
        <p>기본 공격: ${c.basic}<br>${c.desc}<br>숙련도 Lv.${lv} · ${masteryTitle(c.id, lv)}</p>
        ${owned ? `<button class="growth-btn" data-pick="${c.id}" ${s.char === c.id ? 'disabled' : ''}>${s.char === c.id ? '선택됨' : '선택'}</button>`
                : `<button class="growth-btn gold" data-buy="${c.id}" ${s.shards < c.price ? 'disabled' : ''}>🧊 ${c.price}개 구매</button>`}
        <button class="growth-btn" data-tree="${c.id}">스킬 트리</button></div>`;
      }).join('')}</div>
      <div id="gtree"></div>
      <button class="growth-btn gold" data-close>닫기</button>`);
    o.querySelector('[data-close]').onclick = () => o.remove();
    o.querySelectorAll('[data-pick]').forEach((b) => b.onclick = () => { real.char = b.dataset.pick; s.char = b.dataset.pick; tab = s.char; saveGrowth(real); o.remove(); render(); });
    o.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => {
      const c = CHARS.find((x) => x.id === b.dataset.buy);
      if (s.shards >= c.price && !s.chars.includes(c.id)) { s.shards -= c.price; s.chars.push(c.id); s.char = c.id; tab = c.id; saveGrowth(s); o.remove(); render(); }
    });
    o.querySelectorAll('[data-tree]').forEach((b) => b.onclick = () => { tab = b.dataset.tree; drawTree(); });
    const drawTree = () => {
      const c = CHARS.find((x) => x.id === tab), tree = TREES[tab], owned = s.chars.includes(tab);
      const allMax = tree.branches.every((_, bi) => (s.trees?.[`${tab}:${bi}`] || 0) >= 3);
      o.querySelector('#gtree').innerHTML = `<h3>${spriteHtml(c, 'char-mini')} ${c.name} 스킬 트리</h3>
        <div class="growth-grid">${tree.branches.map((br, bi) => {
          const lv = s.trees?.[`${tab}:${bi}`] || 0;
          return `<div class="growth-item"><b>${br[0]}</b>${br[1].map((n, i) =>
            `<p>${i < lv ? '✅' : i === lv ? '▶️' : '🔒'} ${i + 1}단계 ${n[0]} <span class="growth-cost">🧊${TREE_COSTS[i]}</span></p>`).join('')}
            ${lv < 3 ? `<button class="growth-btn" data-node="${bi}" ${!owned || s.shards < TREE_COSTS[lv] ? 'disabled' : ''}>${owned ? `${lv + 1}단계 열기` : '캐릭터 먼저 구매'}</button>` : '<button class="growth-btn" disabled>완성</button>'}</div>`;
        }).join('')}</div>
        <div class="growth-item"><b>⭐ ${tree.cap[0]}</b><p>세 갈래를 다 열면 살 수 있어요.</p>
        ${s.caps?.[tab] ? '<button class="growth-btn" disabled>보유 중</button>' : `<button class="growth-btn gold" data-cap="1" ${!owned || !allMax || s.shards < 1000 ? 'disabled' : ''}>🧊 1,000개</button>`}</div>`;
      hydrateSprites(o.querySelector('#gtree'));
      o.querySelectorAll('[data-node]').forEach((b) => b.onclick = () => {
        const bi = +b.dataset.node, lv = s.trees?.[`${tab}:${bi}`] || 0;
        if (lv < 3 && s.shards >= TREE_COSTS[lv]) { s.shards -= TREE_COSTS[lv]; s.trees[`${tab}:${bi}`] = lv + 1; saveGrowth(s); o.remove(); render(); }
      });
      const capBtn = o.querySelector('[data-cap]');
      if (capBtn) capBtn.onclick = () => { if (s.shards >= 1000) { s.shards -= 1000; s.caps[tab] = 1; saveGrowth(s); o.remove(); render(); } };
    };
    drawTree();
  };
  render();
}

export function curseRowHtml(game, stageId) {
  const s = game.growth, unlocked = s.curse?.[stageId] || 0, sel = Math.min(s.curseSel?.[stageId] || 0, unlocked);
  return `<div style="margin:12px 0"><b>☠️ 저주 단계</b> <span class="growth-sub">클리어하면 다음 단계가 열려요. 서리 조각 획득이 늘어요.</span>
  <div class="growth-tabs">${CURSE.map((c, i) => `<button data-curse="${i}" class="${i === sel ? 'on' : ''}" ${i > unlocked ? 'disabled style="opacity:.4"' : ''}>${i === 0 ? '없음' : i + '단계'} · 🧊${c.shard}배</button>`).join('')}</div></div>`;
}
