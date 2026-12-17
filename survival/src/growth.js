// 영구 성장 1차: 서리 조각, 공통 강화, 캐릭터, 스킬 트리, 시작 무기 해금,
// 저주 단계, 캐릭터 숙련도, 캐릭터 전용 기본 공격.
const KEY = 'gaonSurvivalGrowthV1';
export const CURSE = [
  { hp: 1, speed: 1, dmg: 1, shard: 1 },
  { hp: 1.25, speed: 1.03, dmg: 1, shard: 1.3 },
  { hp: 1.55, speed: 1.06, dmg: 1.1, shard: 1.6 },
  { hp: 1.9, speed: 1.09, dmg: 1.2, shard: 2 },
  { hp: 2.3, speed: 1.12, dmg: 1.35, shard: 2.5 },
  { hp: 2.8, speed: 1.15, dmg: 1.5, shard: 3.2 },
];
export const COMMON = [
  { id: 'hp', icon: '❤️', name: '체력', desc: '단계마다 최대 체력 +8', costs: [30, 50, 80, 120, 180] },
  { id: 'speed', icon: '👟', name: '이동속도', desc: '단계마다 이동속도 +2%', costs: [30, 50, 80, 120, 180] },
  { id: 'dmg', icon: '💪', name: '공격력', desc: '단계마다 공격력 +3%', costs: [40, 70, 110, 160, 240] },
  { id: 'exp', icon: '📈', name: '경험치', desc: '단계마다 경험치 +4%', costs: [40, 70, 110, 160, 240] },
  { id: 'magnet', icon: '🧲', name: '자석 범위', desc: '단계마다 자석 범위 +8%', costs: [25, 45, 70, 110, 160] },
  { id: 'def', icon: '🛡️', name: '방어', desc: '단계마다 받는 피해 -2%', costs: [40, 70, 110, 160, 240] },
  { id: 'crit', icon: '🍀', name: '행운', desc: '단계마다 치명타 +1.5%', costs: [35, 60, 95, 140, 200] },
  { id: 'regen', icon: '💚', name: '회복', desc: '단계마다 초당 회복 +0.15', costs: [35, 60, 95, 140, 200] },
];
export const CHARS = [
  { id: 'gaon', icon: '🐻‍❄️', name: '가온이', price: 0, basic: '할퀴기', desc: '균형형, 보정 없음', img: null },
  { id: 'fisher', icon: '🎣', name: '낚시꾼 가온이', price: 400, basic: '찌 던지기', desc: '물고기 무기 피해 +20% · 자석 범위 +30%', img: 'gaon_fisher.png' },
  { id: 'farmer', icon: '🌾', name: '농부 가온이', price: 400, basic: '덩굴 씨앗', desc: '초당 회복 +0.5 · 최대 체력 +30 · 지뢰 피해 +20%', img: 'gaon_farmer.png' },
  { id: 'snow', icon: '❄️', name: '눈꽃 가온이', price: 700, basic: '오로라 결정', desc: '얼음 무기 피해 +20% · 적 둔화 시간 +50%', img: 'gaon_snow.png' },
  { id: 'shadow', icon: '🌑', name: '그림자 가온이', price: 700, basic: '그림자 분신', desc: '이동속도 +15% · 치명타 +10% · 최대 체력 -20', img: 'gaon_shadow.png' },
  { id: 'golden', icon: '👑', name: '황금 가온이', price: 1200, basic: '황금 종소리', desc: '경험치 +20% · 서리 조각 획득 +30% · 공격력 -10%', img: 'gaon_golden.png' },
];
// 노드: [이름, 설명, 효과]
export const TREES = {
  gaon: { branches: [
    ['튼튼한 몸', [['최대 체력 +15', { hp: 15 }], ['받는 피해 -5%', { def: .05 }], ['최대 체력 +25', { hp: 25 }]]],
    ['날카로운 발톱', [['공격력 +5%', { dmg: .05 }], ['공격력 +5%', { dmg: .05 }], ['치명타 +5%', { crit: .05 }]]],
    ['가벼운 발걸음', [['이동속도 +4%', { speed: .04 }], ['자석 범위 +15%', { magnet: .15 }], ['이동속도 +6%', { speed: .06 }]]],
  ], cap: ['균형의 달인 — 모든 능력치 +5%', { all: .05 }] },
  fisher: { branches: [
    ['대물 낚시', [['물고기 무기 피해 +10%', { fish: .1 }], ['물고기 무기 피해 +10%', { fish: .1 }], ['물고기 무기 피해 +15%', { fish: .15 }]]],
    ['그물망', [['자석 범위 +20%', { magnet: .2 }], ['자석 범위 +20%', { magnet: .2 }], ['경험치 구슬이 천천히 끌려와요', { orbPull: 1 }]]],
    ['미끼 달인', [['경험치 +8%', { exp: .08 }], ['행운 +5%', { crit: .05 }], ['경험치 +12%', { exp: .12 }]]],
  ], cap: ['황금 물고기 — 서리 조각 획득 +25%', { shard: .25 }] },
  farmer: { branches: [
    ['풍년', [['초당 회복 +0.3', { regen: .3 }], ['초당 회복 +0.3', { regen: .3 }], ['최대 체력 +40', { hp: 40 }]]],
    ['튼튼한 울타리', [['받는 피해 -5%', { def: .05 }], ['최대 체력 +25', { hp: 25 }], ['받는 피해 -8%', { def: .08 }]]],
    ['폭탄 감자', [['지뢰·마늘 피해 +15%', { mineGarlic: .15 }], ['지뢰·마늘 피해 +15%', { mineGarlic: .15 }], ['폭발 범위 +20%', { area: .2 }]]],
  ], cap: ['수확의 축복 — 30초마다 체력 10 회복', { heal30: 1 }] },
  snow: { branches: [
    ['서리', [['얼음 무기 피해 +10%', { ice: .1 }], ['얼음 무기 피해 +10%', { ice: .1 }], ['얼음 무기 피해 +15%', { ice: .15 }]]],
    ['한파', [['둔화 시간 +25%', { slow: .25 }], ['둔화 시간 +25%', { slow: .25 }], ['둔화 중 적 추가 피해 +10%', { slowDmg: .1 }]]],
    ['눈보라', [['무기 범위 +8%', { area: .08 }], ['무기 범위 +8%', { area: .08 }], ['재사용 대기 -8%', { cooldown: -.08 }]]],
  ], cap: ['절대영도 — 보스 포함 적 이동속도 -10%', { enemySlow: .1 }] },
  shadow: { branches: [
    ['질주', [['이동속도 +6%', { speed: .06 }], ['이동속도 +6%', { speed: .06 }], ['이동 중 공격력 +10%', { moveDmg: .1 }]]],
    ['암살', [['치명타 +5%', { crit: .05 }], ['치명타 +5%', { crit: .05 }], ['치명타 피해 +50%', { critDmg: .5 }]]],
    ['잔상', [['회피 +5%', { dodge: .05 }], ['회피 +5%', { dodge: .05 }], ['피격 후 1초 무적', { iframe: 1 }]]],
  ], cap: ['그림자 일격 — 치명타 시 번개가 떨어져요', { critBolt: 1 }] },
  golden: { branches: [
    ['황금 손', [['경험치 +10%', { exp: .1 }], ['경험치 +10%', { exp: .1 }], ['경험치 +15%', { exp: .15 }]]],
    ['조각 부자', [['서리 조각 획득 +15%', { shard: .15 }], ['서리 조각 획득 +15%', { shard: .15 }], ['서리 조각 획득 +20%', { shard: .2 }]]],
    ['행운아', [['행운 +5%', { crit: .05 }], ['행운 +5%', { crit: .05 }], ['레벨업 선택지 +1', { choice: 1 }]]],
  ], cap: ['황금 심장 — 죽을 때 한 번 부활 (체력 50%)', { revive: 1 }] },
};
export const TREE_COSTS = [80, 200, 450];
export const WEAPON_UNLOCK = { whip: 0, magic_wand: 350, knife: 350, orbit: 150, lightning: 150, mine: 150, garlic: 150, frost_nova: 250, soul_drain: 250, boomerang: 250, retro_blaster: 250 };
const TITLES = { fisher: ['낚시꾼', '대물 사냥꾼', '전설의 낚시꾼'], farmer: ['농부', '풍년의 주인', '전설의 농부'], snow: ['눈꽃', '한파의 주인', '절대영도'], shadow: ['그림자', '잔상의 주인', '전설의 암살자'], golden: ['황금', '황금의 주인', '전설의 황제'], gaon: ['가온이', '베테랑 가온이', '전설의 가온이'] };

function defaults() {
  return { shards: 0, common: {}, chars: ['gaon'], char: 'gaon', trees: {}, caps: {}, weapons: ['whip'], startWeapon: 'whip', curse: {}, curseSel: {}, mastery: {}, cleared: {} };
}
export function loadGrowth() {
  let s = defaults();
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (!s.chars.includes('gaon')) s.chars.push('gaon');
  if (!s.weapons.includes('whip')) s.weapons.push('whip');
  return s;
}
export function saveGrowth(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
  try { window.parent.postMessage({ type: 'gaon-growth-save', data: s }, '*'); } catch (e) {}
}
export function requestCloudGrowth(onData) {
  const h = (e) => { if (e.data?.type === 'gaon-growth-data' && e.data.data) { window.removeEventListener('message', h); onData(e.data.data); } };
  window.addEventListener('message', h);
  try { window.parent.postMessage({ type: 'gaon-growth-load' }, '*'); } catch (e) {}
  setTimeout(() => window.removeEventListener('message', h), 4000);
}
export function mergeGrowth(local, cloud) {
  if (!cloud || typeof cloud !== 'object') return local;
  const m = { ...defaults(), ...local };
  m.shards = Math.max(local.shards || 0, cloud.shards || 0);
  m.chars = [...new Set([...(local.chars || []), ...(cloud.chars || [])])];
  m.weapons = [...new Set([...(local.weapons || []), ...(cloud.weapons || [])])];
  for (const k of ['common', 'curse', 'mastery']) {
    m[k] = { ...(cloud[k] || {}) };
    for (const id in (local[k] || {})) m[k][id] = Math.max(m[k][id] || 0, local[k][id] || 0);
  }
  for (const k of ['trees', 'caps', 'cleared']) m[k] = { ...(cloud[k] || {}), ...(local[k] || {}) };
  for (const id in m.trees) m.trees[id] = Math.max(local.trees?.[id] || 0, cloud.trees?.[id] || 0);
  return m;
}
// 운영자 테스트용 런타임 오버라이드: 저장 데이터는 건드리지 않고 전부 해금된 사본을 돌려준다.
export function effGrowth(s, admin) {
  if (!admin) return s;
  const e = JSON.parse(JSON.stringify(s));
  e.chars = CHARS.map((c) => c.id);
  e.weapons = Object.keys(WEAPON_UNLOCK);
  e.common = {}; COMMON.forEach((c) => { e.common[c.id] = 5; });
  e.trees = {}; e.caps = {}; e.mastery = {}; e.curse = {};
  CHARS.forEach((c) => { e.caps[c.id] = 1; e.mastery[c.id] = 36100; for (let i = 0; i < 3; i++) e.trees[`${c.id}:${i}`] = 3; });
  ['forest','crypt','tundra','fishing','farm'].forEach((id) => { e.curse[id] = 5; });
  return e;
}
export function masteryLevel(xp) { return Math.min(20, 1 + Math.floor(Math.sqrt((xp || 0) / 100))); }
export function masteryTitle(charId, lv) { const t = TITLES[charId] || TITLES.gaon; return lv >= 20 ? t[2] : lv >= 10 ? t[1] : t[0]; }

export function computeMods(s) {
  const m = { hp: 0, speed: 0, dmg: 0, exp: 0, magnet: 0, def: 0, crit: 0, regen: 0, fish: 0, ice: 0, mineGarlic: 0, area: 0, cooldown: 0, slow: 0, slowDmg: 0, shard: 0, dodge: 0, critDmg: 0, moveDmg: 0, enemySlow: 0, orbPull: 0, heal30: 0, revive: 0, critBolt: 0, choice: 0, iframe: 0 };
  const c = s.common || {};
  m.hp += 8 * (c.hp || 0); m.speed += .02 * (c.speed || 0); m.dmg += .03 * (c.dmg || 0);
  m.exp += .04 * (c.exp || 0); m.magnet += .08 * (c.magnet || 0); m.def += .02 * (c.def || 0);
  m.crit += .015 * (c.crit || 0); m.regen += .15 * (c.regen || 0);
  const id = s.char;
  if (id === 'fisher') { m.fish += .2; m.magnet += .3; }
  if (id === 'farmer') { m.regen += .5; m.hp += 30; m.mineGarlic += .2; }
  if (id === 'snow') { m.ice += .2; m.slow += .5; }
  if (id === 'shadow') { m.speed += .15; m.crit += .1; m.hp -= 20; }
  if (id === 'golden') { m.exp += .2; m.shard += .3; m.dmg -= .1; }
  const tree = TREES[id];
  if (tree) tree.branches.forEach((br, bi) => {
    const lv = s.trees?.[`${id}:${bi}`] || 0;
    for (let i = 0; i < lv && i < 3; i++) applyFx(m, br[1][i][1]);
  });
  if (s.caps?.[id] && tree) applyFx(m, tree.cap[1]);
  const mlv = masteryLevel(s.mastery?.[id]);
  const mb = Math.min(.1, (mlv - 1) * .005); // 총 +10% 상한
  m.dmg += mb; m.hp += Math.round(mb * 100);
  m.shard = Math.min(.5, m.shard); // 획득 보너스 합산 +50% 상한
  return m;
}
function applyFx(m, fx) {
  for (const k in fx) {
    if (k === 'all') { m.dmg += fx[k]; m.speed += fx[k]; m.exp += fx[k]; m.hp += 10; }
    else m[k] = (m[k] || 0) + fx[k];
  }
}
export function weaponDamageMult(mods, weaponId) {
  let v = 1;
  if (weaponId === 'magic_wand' || weaponId === 'boomerang') v += mods.fish || 0;
  if (weaponId === 'knife' || weaponId === 'frost_nova' || weaponId === 'orbit' || weaponId === 'retro_blaster') v += mods.ice || 0;
  if (weaponId === 'mine' || weaponId === 'garlic') v += mods.mineGarlic || 0;
  return v;
}

// ---------- 기본 공격 ----------
const fxImg = new Image(); fxImg.src = '../js/gaon-pet/gaon-assets/basic_attacks.png';
const FX_ROW = { fisher: 0, farmer: 1, snow: 2, shadow: 3, golden: 4 };
export class BasicAttack {
  constructor(charId, mods) { this.charId = charId; this.mods = mods; this.timer = 1.2; this.fx = []; this.zones = []; this.bellShards = 0; this.healTimer = 30; }
  nearest(game, maxD = 520) {
    let best = null, bd = maxD;
    for (const e of game.enemies) { const d = Math.hypot(e.x - game.player.x, e.y - game.player.y); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  addFx(x, y, size, dur = .55) { this.fx.push({ x, y, size, t: 0, dur }); }
  update(dt, game) {
    const p = game.player, mods = this.mods;
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.dur);
    // 덩굴 존 지속 피해
    for (const z of this.zones) {
      z.t -= dt; z.tick -= dt;
      if (z.tick <= 0) { z.tick = .5; for (const e of game.enemies) if (Math.hypot(e.x - z.x, e.y - z.y) < 95) { e.takeDamage(9 * (1 + mods.dmg)); if (!e.boss) { e.slowTimer = Math.max(e.slowTimer, .6); e.slowPct = Math.max(e.slowPct || 0, .85); } else { e.slowTimer = Math.max(e.slowTimer, .6); e.slowPct = Math.max(e.slowPct || 0, .4); } } }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
    if (mods.heal30) { this.healTimer -= dt; if (this.healTimer <= 0) { this.healTimer = 30; p.heal(10); game.createFloatingText?.('+10', p.x, p.y - 34, '#86efac'); } }
    if (this.charId === 'gaon') return; // 할퀴기는 기존 무기
    this.timer -= dt;
    if (this.timer > 0) return;
    const dmgBase = (1 + mods.dmg) * (p.getDamageMult ? 1 : 1);
    if (this.charId === 'fisher') {
      this.timer = 2.2;
      const t = this.nearest(game); if (!t) { this.timer = .3; return; }
      t.takeDamage(22 * dmgBase * (1 + mods.fish));
      this.addFx(t.x, t.y, 90);
      if (!t.boss) { // 끌어당김: 플레이어 앞 80px에서 멈춤
        const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 1;
        const pull = Math.max(0, d - 80);
        t.x += (dx / d) * Math.min(pull, 150); t.y += (dy / d) * Math.min(pull, 150);
      }
    } else if (this.charId === 'farmer') {
      this.timer = 3.4;
      const t = this.nearest(game, 460); if (!t) { this.timer = .3; return; }
      this.zones.push({ x: t.x, y: t.y, t: 3, tick: 0 });
      this.addFx(t.x, t.y, 170, 1.1);
    } else if (this.charId === 'snow') {
      this.timer = 3;
      const t = this.nearest(game, 480); if (!t) { this.timer = .3; return; }
      for (const e of game.enemies) if (Math.hypot(e.x - t.x, e.y - t.y) < 120) {
        e.takeDamage(26 * dmgBase * (1 + mods.ice));
        e.slowTimer = Math.max(e.slowTimer, 1.6 * (1 + mods.slow)); e.slowPct = Math.max(e.slowPct || 0, .45);
      }
      this.addFx(t.x, t.y, 210);
    } else if (this.charId === 'shadow') {
      this.timer = 2.6;
      const t = this.nearest(game, 560); if (!t) { this.timer = .3; return; }
      const crit = Math.random() < .25 + mods.crit;
      t.takeDamage((crit ? 55 : 30) * dmgBase);
      if (crit) game.createFloatingText?.('치명타!', t.x, t.y - 30, '#c084fc');
      this.addFx(t.x, t.y, 120);
    } else if (this.charId === 'golden') {
      this.timer = 3.6;
      for (const e of game.enemies) if (Math.hypot(e.x - p.x, e.y - p.y) < 230) {
        e.takeDamage(14 * dmgBase);
        e.slowTimer = Math.max(e.slowTimer, 1); e.slowPct = Math.max(e.slowPct || 0, .25); // 약화
      }
      this.addFx(p.x, p.y, 300, .8);
      if (this.bellShards < 10 && Math.random() < .35) { this.bellShards++; game._bellShards = (game._bellShards || 0) + 1; game.createFloatingText?.('🧊+1', p.x, p.y - 40, '#facc15'); }
    }
  }
  draw(ctx) {
    const row = FX_ROW[this.charId];
    for (const z of this.zones) { ctx.save(); ctx.globalAlpha = .25; ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(z.x, z.y, 95, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    for (const f of this.fx) {
      const frame = Math.min(7, Math.floor((f.t / f.dur) * 8));
      if (fxImg.complete && fxImg.naturalWidth && row !== undefined) {
        const cw = fxImg.width / 8, ch = fxImg.height / 5;
        ctx.drawImage(fxImg, frame * cw, row * ch, cw, ch, f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
      } else {
        ctx.save(); ctx.globalAlpha = 1 - f.t / f.dur; ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.size / 2 * (0.4 + 0.6 * f.t / f.dur), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
    }
  }
}
