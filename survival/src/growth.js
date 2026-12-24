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
  { id: 'gaon', icon: '🐻‍❄️', name: '가온이', price: 0, basic: '북극 포효', desc: '균형형, 보정 없음', img: null },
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
// 캐릭터 전용 기본 공격: 무기 칸을 차지하지 않고 레벨업 카드로 Lv.1~5 강화,
// Lv.5 + 지정 패시브 Lv.3에서 진화한다.
export const BASIC_DEFS = {
  gaon:   { id: 'gaon', name: '북극 포효', evoName: '대지진 포효', mat: 'max_hp', matName: '체력', color: '#38bdf8', mark: '포', cd: 3.2, dmg: 22, range: 170,
    levels: ['주변 적에게 충격파 피해와 밀어내기', '피해 +22%, 반경 +8%, 쿨다운 -6%', '밀어내기 강화, 보스에게 둔화', '피해·반경·쿨다운 추가 강화', '충격파 2연속'],
    evoDesc: '충격파 3연속, 마지막 파동에 0.5초 기절' },
  fisher: { id: 'fisher', name: '찌 던지기', evoName: '황금 낚싯바늘', mat: 'magnet', matName: '자석', color: '#0ea5e9', mark: '찌', cd: 2.2, dmg: 22, range: 520,
    levels: ['가장 가까운 적을 맞히고 끌어당김', '피해 +22%, 사거리 +8%, 쿨다운 -6%', '찌 2개로 적 2명 공격', '맞은 적 주변에 물보라 범위 피해', '찌 3개, 끌어당긴 적끼리 충돌 피해'],
    evoDesc: '보스도 조금 끌려오고 경험치 구슬까지 끌어당김' },
  farmer: { id: 'farmer', name: '덩굴 씨앗', evoName: '세계수 덩굴', mat: 'recovery', matName: '회복', color: '#22c55e', mark: '덩', cd: 3.4, dmg: 9, range: 95,
    levels: ['덩굴 지대에서 지속 피해와 둔화', '지속 시간 +0.5초, 틱 피해 +22%', '지대 반경 +20%, 둔화 강화', '덩굴 지대 2개, 쿨다운 추가 -12%', '덩굴이 적을 강하게 묶는 구간 추가'],
    evoDesc: '덩굴 지대 3개, 지대 안에서 처치하면 체력 회복' },
  snow:   { id: 'snow', name: '오로라 결정', evoName: '절대영도 폭풍', mat: 'area', matName: '범위', color: '#818cf8', mark: '결', cd: 3, dmg: 26, range: 120,
    levels: ['얼음 결정 낙하, 범위 피해와 둔화', '피해 +22%, 반경 +8%, 쿨다운 -6%', '결정 2개 낙하', '폭발 반경과 둔화 강화', '결정 3개, 빙결 확률 추가'],
    evoDesc: '결정 연속 낙하, 빙결된 적에게 추가 피해' },
  shadow: { id: 'shadow', name: '그림자 분신', evoName: '무영참', mat: 'luck', matName: '행운', color: '#a78bfa', mark: '분', cd: 2.6, dmg: 30, range: 560,
    levels: ['분신이 돌진해 베기, 치명타 가능', '피해 +22%, 사거리 +8%, 쿨다운 -6%', '분신 2연속 베기', '쿨다운 추가 -12%, 치명타 피해 강화', '분신 3연속, 체력 낮은 적 추가 피해'],
    evoDesc: '처치하면 쿨다운 초기화, 다음 베기 치명타 확정' },
  golden: { id: 'golden', name: '황금 종소리', evoName: '황금 종탑', mat: 'growth', matName: '성장', color: '#f59e0b', mark: '종', cd: 3.6, dmg: 17, range: 230,
    levels: ['주변 적 약화, 가끔 서리 조각 +1', '피해 +22%, 반경 +8%, 쿨다운 -6%', '약화 강화, 서리 조각 확률 증가', '경험치 구슬 끌어당김, 쿨다운 추가 -12%', '종소리 2연속, 서리 조각 상한 증가'],
    evoDesc: '행운 폭발 추가 피해, 서리 조각·경험치 보너스 강화' },
};
const fxImg = new Image(); fxImg.src = '../js/gaon-pet/gaon-assets/basic_attacks.png';
const FX_ROW = { fisher: 0, farmer: 1, snow: 2, shadow: 3, golden: 4 };
export class BasicAttack {
  constructor(charId, mods) {
    this.charId = BASIC_DEFS[charId] ? charId : 'gaon';
    this.mods = mods || {};
    this.level = 1; this.evolved = false;
    this.timer = 1.2; this.fx = []; this.zones = []; this.queue = [];
    this.bellShards = 0; this.healTimer = 30; this.nextCrit = false;
    this.zoneTime = 0; this.zoneHitAt = new WeakMap();
  }
  get def() { return BASIC_DEFS[this.charId]; }
  get displayName() { return this.evolved ? this.def.evoName : this.def.name; }
  levelUp() { if (this.level < 5) { this.level++; return true; } return false; }
  evolve() { if (this.level >= 5 && !this.evolved) { this.evolved = true; return true; } return false; }
  canEvolve(player) {
    return this.level >= 5 && !this.evolved && (player?.passives?.[this.def.mat]?.count || 0) >= 3;
  }
  // 레벨 성장: 피해 +22%/Lv, 쿨다운 ×0.94/Lv, 범위 +8%/Lv. 진화: 피해 ×1.45, 쿨다운 ×0.9, 범위 ×1.15.
  stats(player) {
    const d = this.def, lv = this.level;
    let cd = d.cd * Math.pow(.94, lv - 1) * (this.evolved ? .9 : 1);
    if (lv >= 4 && (this.charId === 'farmer' || this.charId === 'shadow' || this.charId === 'golden')) cd *= .88;
    if (player?.getCooldownMult) cd *= player.getCooldownMult();
    let range = d.range * (1 + .08 * (lv - 1)) * (this.evolved ? 1.15 : 1);
    if (this.charId === 'farmer' && lv >= 3) range *= 1.2;
    if (this.charId === 'snow' && lv >= 4) range *= 1.15;
    if (player?.getAreaMult) range *= player.getAreaMult();
    let dmg = d.dmg * Math.pow(1.22, lv - 1) * (this.evolved ? 1.45 : 1);
    if (player?.getDamageMult) dmg *= player.getDamageMult();
    if (this.charId === 'fisher') dmg *= 1 + (this.mods.fish || 0);
    if (this.charId === 'snow') dmg *= 1 + (this.mods.ice || 0);
    return { dmg, cd, range };
  }
  nearestList(game, maxD, n) {
    return game.enemies
      .map((e) => ({ e, d: Math.hypot(e.x - game.player.x, e.y - game.player.y) }))
      .filter((x) => x.d < maxD)
      .sort((a, b) => a.d - b.d)
      .slice(0, n)
      .map((x) => x.e);
  }
  addFx(x, y, size, dur = .55) { this.fx.push({ x, y, size, t: 0, dur }); }
  later(delay, fn) { this.queue.push({ t: delay, fn }); }
  // 한 번의 발동(cast) 안에서 같은 적의 두 번째 타격부터 50%만 적용한다.
  hit(cast, enemy, dmg) {
    const repeated = cast.has(enemy);
    cast.add(enemy);
    enemy.takeDamage(repeated ? dmg * .5 : dmg);
  }
  pullOrbs(game, maxD, dist, boost) {
    const p = game.player;
    for (const o of game.expOrbs || []) {
      const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy);
      if (d > 1 && d < maxD) {
        const m = Math.min(dist, Math.max(0, d - 30));
        o.x += (dx / d) * m; o.y += (dy / d) * m;
        if (boost && !o._bellBoosted) { o._bellBoosted = true; o.value = Math.ceil(o.value * 1.2); }
      }
    }
  }
  update(dt, game) {
    const p = game.player, mods = this.mods;
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.dur);
    for (const q of this.queue) q.t -= dt;
    const due = this.queue.filter((q) => q.t <= 0);
    this.queue = this.queue.filter((q) => q.t > 0);
    for (const q of due) q.fn();
    // 덩굴 존 지속 피해: 지대가 겹쳐도 적마다 0.5초에 가장 강한 지대 한 번만 적용한다.
    this.zoneTime += dt;
    let zoneDue = false;
    for (const z of this.zones) {
      z.t -= dt; z.tick -= dt; z.age += dt;
      if (z.tick <= 0) { z.tick = .5; zoneDue = true; }
    }
    if (zoneDue) {
      for (const e of game.enemies) {
        const covering = this.zones.filter((z) => Math.hypot(e.x - z.x, e.y - z.y) < z.radius);
        if (!covering.length) continue;
        const strongest = covering.reduce((best, z) => z.dmg > best.dmg ? z : best);
        const bind = covering.some((z) => z.bind && z.age < 1);
        const pct = Math.max(...covering.map((z) => bind ? (e.boss ? .6 : .95) : (e.boss ? .4 : z.slowPct)));
        e.slowTimer = Math.max(e.slowTimer || 0, .6);
        e.slowPct = Math.max(e.slowPct || 0, pct);
        const lastHit = this.zoneHitAt.get(e);
        if (lastHit === undefined || this.zoneTime - lastHit >= .5 - 1e-9) {
          const before = e.hp;
          e.takeDamage(strongest.dmg);
          this.zoneHitAt.set(e, this.zoneTime);
          if (this.evolved && before > 0 && e.hp <= 0) p.heal?.(1);
        }
      }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
    if (mods.heal30) { this.healTimer -= dt; if (this.healTimer <= 0) { this.healTimer = 30; p.heal(10); game.createFloatingText?.('+10', p.x, p.y - 34, '#86efac'); } }
    this.timer -= dt;
    if (this.timer > 0) return;
    const st = this.stats(p);
    this.timer = st.cd;
    if (!this.fire(game, st)) this.timer = .3; // 대상 없음: 짧게 재시도
  }
  fire(game, st) {
    const p = game.player, lv = this.level, evo = this.evolved;
    const cast = new Set(); // 지연 큐의 연속 타격도 같은 발동으로 묶는다.
    if (this.charId === 'gaon') {
      const waves = evo ? 3 : lv >= 5 ? 2 : 1;
      for (let i = 0; i < waves; i++) this.later(i * .28, () => {
        for (const e of game.enemies) {
          const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
          if (d >= st.range) continue;
          this.hit(cast, e, st.dmg);
          if (!e.boss && d > 1 && i === 0) { const kb = lv >= 3 ? 110 : 70; e.x += (dx / d) * kb; e.y += (dy / d) * kb; }
          if (e.boss && lv >= 3) { e.slowTimer = Math.max(e.slowTimer || 0, 1); e.slowPct = Math.max(e.slowPct || 0, .35); }
          if (evo && i === waves - 1) { e.slowTimer = Math.max(e.slowTimer || 0, e.boss ? .25 : .5); e.slowPct = 1; }
        }
        this.addFx(p.x, p.y, st.range * 2, .6);
      });
      return true;
    }
    if (this.charId === 'fisher') {
      const n = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      const targets = this.nearestList(game, st.range, n);
      if (!targets.length) return false;
      const pulled = [];
      // 찌 본타격을 먼저 모두 적용해 물보라·충돌 피해보다 우선한다.
      for (const t of targets) {
        this.hit(cast, t, st.dmg);
        this.addFx(t.x, t.y, 90);
        const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 1;
        if (!t.boss) {
          const pull = Math.min(Math.max(0, d - 80), 150 * (lv >= 2 ? 1.15 : 1));
          t.x += (dx / d) * pull; t.y += (dy / d) * pull; pulled.push(t);
        } else if (evo) { t.x += (dx / d) * 40; t.y += (dy / d) * 40; }
      }
      if (lv >= 4) for (const t of targets) {
        for (const e of game.enemies) {
          if (e !== t && Math.hypot(e.x - t.x, e.y - t.y) < 90) this.hit(cast, e, st.dmg * .5);
        }
      }
      if (lv >= 5 && pulled.length >= 2) for (const t of pulled) this.hit(cast, t, st.dmg * .4); // 충돌 피해
      if (evo) this.pullOrbs(game, st.range, 220, false);
      return true;
    }
    if (this.charId === 'farmer') {
      const n = evo ? 3 : lv >= 4 ? 2 : 1;
      const targets = this.nearestList(game, 460, n);
      if (!targets.length) return false;
      const dur = 3 + (lv >= 2 ? .5 : 0) + (lv >= 5 ? .5 : 0);
      for (const t of targets) {
        this.zones.push({ x: t.x, y: t.y, t: dur, tick: 0, age: 0, radius: st.range, dmg: st.dmg, slowPct: lv >= 3 ? .9 : .85, bind: lv >= 5 });
        this.addFx(t.x, t.y, st.range * 1.8, 1.1);
      }
      return true;
    }
    if (this.charId === 'snow') {
      const n = evo ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      const targets = this.nearestList(game, 480, Math.max(1, n));
      if (!targets.length) return false;
      for (let i = 0; i < n; i++) {
        const t = targets[Math.min(i, targets.length - 1)];
        const tx = t.x, ty = t.y;
        this.later(i * .18, () => {
          for (const e of game.enemies) {
            if (Math.hypot(e.x - tx, e.y - ty) >= st.range) continue;
            const frozen = (e.slowPct || 0) >= .9 && (e.slowTimer || 0) > 0;
            this.hit(cast, e, st.dmg * (evo && frozen ? 1.6 : 1));
            const freeze = lv >= 5 && Math.random() < .2;
            e.slowTimer = Math.max(e.slowTimer || 0, (freeze ? 1 : 1.6) * (1 + (this.mods.slow || 0)));
            e.slowPct = Math.max(e.slowPct || 0, freeze ? .95 : .45);
          }
          this.addFx(tx, ty, st.range * 1.75);
        });
      }
      return true;
    }
    if (this.charId === 'shadow') {
      if (!this.nearestList(game, st.range, 1).length) return false;
      const strikes = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      for (let i = 0; i < strikes; i++) this.later(i * .22, () => {
        const t = this.nearestList(game, st.range, 1)[0];
        if (!t) return;
        const critChance = .25 + (p.getCritChance ? p.getCritChance() : (this.mods.crit || 0));
        const crit = this.nextCrit || Math.random() < critChance;
        this.nextCrit = false;
        let dmg = st.dmg * (crit ? (lv >= 4 ? 2.38 : 55 / 30) : 1);
        if (lv >= 5 && t.maxHp && t.hp < t.maxHp * .3) dmg *= 1.6;
        const before = t.hp;
        this.hit(cast, t, dmg);
        if (crit) game.createFloatingText?.('치명타!', t.x, t.y - 30, '#c084fc');
        this.addFx(t.x, t.y, 120);
        if (evo && before > 0 && t.hp <= 0) { this.timer = Math.min(this.timer, .1); this.nextCrit = true; }
      });
      return true;
    }
    // golden
    const waves = lv >= 5 ? 2 : 1;
    for (let i = 0; i < waves; i++) this.later(i * .3, () => {
      for (const e of game.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) >= st.range) continue;
        this.hit(cast, e, st.dmg);
        if (evo) this.hit(cast, e, st.dmg * .8); // 행운 폭발
        e.slowTimer = Math.max(e.slowTimer || 0, 1.2);
        e.slowPct = Math.max(e.slowPct || 0, lv >= 3 ? .4 : .25); // 약화
      }
      this.addFx(p.x, p.y, st.range * 1.3, .8);
      if (lv >= 4) this.pullOrbs(game, st.range + 120, 200, evo);
      const cap = evo ? 20 : lv >= 5 ? 16 : 10;
      const chance = evo ? .65 : lv >= 3 ? .5 : .35;
      if (this.bellShards < cap && Math.random() < chance) {
        this.bellShards++; game._bellShards = (game._bellShards || 0) + 1;
        game.createFloatingText?.('🧊+1', p.x, p.y - 40, '#facc15');
      }
    });
    return true;
  }
  draw(ctx) {
    const row = FX_ROW[this.charId];
    for (const z of this.zones) { ctx.save(); ctx.globalAlpha = .25; ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    for (const f of this.fx) {
      const frame = Math.min(7, Math.floor((f.t / f.dur) * 8));
      if (fxImg.complete && fxImg.naturalWidth && row !== undefined) {
        const cw = fxImg.width / 8, ch = fxImg.height / 5;
        ctx.drawImage(fxImg, frame * cw, row * ch, cw, ch, f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
      } else {
        ctx.save(); ctx.globalAlpha = 1 - f.t / f.dur; ctx.strokeStyle = this.def.color; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.size / 2 * (0.4 + 0.6 * f.t / f.dur), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
    }
  }
}
