/*! gaon-farm.js — 가온이 🌾 농장 (🎣 낚시 연동)
 * 불러오는 법 (gaon-pet.js 뒤, defer/async 없이):
 *   <script src="fish-100.js"></script>
 *   <script src="gaon-pet.js"></script>
 *   <script src="gaon-farm-dex.js"></script>   (선택 — 📖 작물 도감 탭)
 *   <script src="gaon-farm-debug.js"></script> (선택 — 개발용 시간/계절 조작)
 *   <script src="gaon-farm.js"></script>
 * → 🏖 휴가 모드 메뉴 🎣 낚시하기 아래에 🌾 농장 버튼이 자동으로 붙어요. 또는 GaonFarm.open()
 *
 * 낚시 연동
 *  - 낚시 → 농장: 물고기를 잡으면 확률로 제철 씨앗 / 생선 비료가 떨어져요.
 *                잡은 물고기(잡동사니 포함)를 생선 비료로 바꿀 수 있고, 물고기 판매 눈꽃으로 씨앗을 사요.
 *                낚시 레벨이 오르면 밭 확장·양조·온실이 열려요.
 *  - 농장 → 낚시: 작물을 팔아 눈꽃을 얻고, 작물을 미끼(지렁이·새우)로 바꿀 수 있어요.
 *                수확·양조로 낚시와 같은 경험치(XP)를 얻어요.
 *
 * 저장: 농장 상태는 gaon-pet.js 의 게임 저장(G.farm)에 들어가요.
 *       localStorage(gaonPet:game) + 로그인 시 계정 저장(gaonPetSaves)에 함께 보관돼요.
 *       그래서 gaon-pet.js 에 농장 다리(GaonPet.farm)가 있는 최신 버전이 필요해요.
 *       지갑(gaon-wallet.js)·대전(gaon-match.js)·Firestore 규칙은 건드리지 않아요.
 */
(function (w) {
  'use strict';
  if (w.GaonFarm) return;

  /* ───────── 데이터 ───────── */
  var SEASONS = [
    { id: 'spring', name: '🌸 봄', months: [3, 4, 5] },
    { id: 'summer', name: '🌞 여름', months: [6, 7, 8] },
    { id: 'autumn', name: '🍂 가을', months: [9, 10, 11] },
    { id: 'winter', name: '❄ 겨울', months: [12, 1, 2] }
  ];
  // [id, 이름, 이모지, 계절, 등급, 씨앗값(눈꽃), 성장(분), 판매가(눈꽃), 수확 XP]
  // 변이(mutant)는 씨앗이 없어요 — 수확할 때 낮은 확률로 변이해서 나와요(비료를 주면 확률 2배).
  var CROP_ROWS = [
    ['carrot', '당근', '🥕', 'spring', 'normal', 1, 3, 2, 2],
    ['strawberry', '딸기', '🍓', 'spring', 'normal', 2, 5, 4, 3],
    ['cabbage', '양배추', '🥬', 'spring', 'normal', 3, 10, 6, 4],
    ['pea', '완두콩', '🫛', 'spring', 'rare', 5, 20, 12, 7],
    ['sakura_radish', '벚꽃무', '🌸', 'spring', 'rare', 8, 30, 18, 10],
    ['rainbow_berry', '무지개딸기', '🌈', 'spring', 'mutant', 0, 0, 40, 20],
    ['tomato', '토마토', '🍅', 'summer', 'normal', 2, 6, 5, 3],
    ['corn', '옥수수', '🌽', 'summer', 'normal', 3, 12, 7, 4],
    ['watermelon', '수박', '🍉', 'summer', 'normal', 5, 20, 12, 6],
    ['sunflower', '해바라기', '🌻', 'summer', 'rare', 8, 35, 20, 10],
    ['pineapple', '파인애플', '🍍', 'summer', 'rare', 9, 40, 24, 12],
    ['star_melon', '별수박', '🌟', 'summer', 'mutant', 0, 0, 48, 22],
    ['sweet_potato', '고구마', '🍠', 'autumn', 'normal', 2, 6, 5, 3],
    ['apple', '사과', '🍎', 'autumn', 'normal', 3, 10, 7, 4],
    ['pumpkin', '호박', '🎃', 'autumn', 'normal', 4, 15, 10, 5],
    ['mushroom', '송이버섯', '🍄', 'autumn', 'rare', 10, 40, 24, 12],
    ['grape', '포도', '🍇', 'autumn', 'rare', 8, 30, 18, 10],
    ['gold_pumpkin', '황금호박', '👑', 'autumn', 'mutant', 0, 0, 52, 24],
    ['potato', '감자', '🥔', 'winter', 'normal', 2, 6, 5, 3],
    ['tangerine', '귤', '🍊', 'winter', 'normal', 3, 10, 7, 4],
    ['garlic', '마늘', '🧄', 'winter', 'normal', 3, 12, 8, 4],
    ['snow_cabbage', '눈꽃배추', '❄️', 'winter', 'rare', 10, 40, 24, 12],
    ['winter_radish', '겨울무', '🤍', 'winter', 'rare', 6, 25, 14, 8],
    ['aurora_tangerine', '오로라귤', '🌌', 'winter', 'mutant', 0, 0, 52, 24]
  ];
  var CROPS = CROP_ROWS.map(function (a) {
    return { id: a[0], name: a[1], emoji: a[2], season: a[3], tier: a[4], seed: a[5], growMin: a[6], sell: a[7], xp: a[8] };
  });
  // 양조: 작물(+물고기) → 가공품. 팔면 눈꽃, 먹으면 XP.
  var RECIPES = [
    { id: 'berry_jam', name: '딸기잼', emoji: '🍓', need: { strawberry: 2 }, fish: 0, min: 10, sell: 12, xp: 8, lv: 3 },
    { id: 'tomato_soup', name: '토마토 생선수프', emoji: '🍲', need: { tomato: 2 }, fish: 1, min: 15, sell: 18, xp: 12, lv: 3 },
    { id: 'corn_tea', name: '옥수수차', emoji: '🍵', need: { corn: 2 }, fish: 0, min: 10, sell: 18, xp: 10, lv: 3 },
    { id: 'pumpkin_pie', name: '호박파이', emoji: '🥧', need: { pumpkin: 2 }, fish: 0, min: 20, sell: 28, xp: 16, lv: 4 },
    { id: 'tangerine_cheong', name: '귤청', emoji: '🍊', need: { tangerine: 2 }, fish: 0, min: 10, sell: 18, xp: 10, lv: 3 },
    { id: 'apple_cider', name: '사과 사이다', emoji: '🧃', need: { apple: 3 }, fish: 0, min: 20, sell: 26, xp: 15, lv: 4 }
  ];
  var MUTANT_OF = { spring: 'rainbow_berry', summer: 'star_melon', autumn: 'gold_pumpkin', winter: 'aurora_tangerine' };
  var EXPAND = [ // 밭 확장: 칸 수 → {눈꽃, 필요 레벨}
    { plots: 9, snow: 20, lv: 2 }, { plots: 12, snow: 40, lv: 4 }
  ];
  var GREENHOUSE = { snow: 50, lv: 5, plots: 4 };   // 온실: 계절 무시
  var BREW_SLOT2 = { snow: 30, lv: 4 };
  var WATER_CUT = 0.2, FERT_CUT = 0.3;              // 물주기/비료: 남은 시간 단축 비율
  var MUT_P = { normal: 0.03, rare: 0.10 };         // 변이 확률(비료면 2배)

  w.GaonFarmData = { seasons: SEASONS, crops: CROPS, recipes: RECIPES };

  function crop(id) { for (var i = 0; i < CROPS.length; i++) if (CROPS[i].id === id) return CROPS[i]; return null; }
  function recipe(id) { for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].id === id) return RECIPES[i]; return null; }
  function seasonName(id) { for (var i = 0; i < SEASONS.length; i++) if (SEASONS[i].id === id) return SEASONS[i].name; return id; }
  function now() { return (w.GaonFarmDebug && w.GaonFarmDebug.now) ? w.GaonFarmDebug.now() : Date.now(); }
  function seasonAt(ts) {
    var m = new Date(ts).getMonth() + 1;
    for (var i = 0; i < SEASONS.length; i++) if (SEASONS[i].months.indexOf(m) >= 0) return SEASONS[i].id;
    return 'spring';
  }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>\"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtLeft(ms) {
    if (ms <= 0) return '수확 가능!';
    var s = Math.ceil(ms / 1000);
    if (s < 60) return s + '초 남음';
    var m = Math.floor(s / 60);
    if (m < 60) return m + '분 ' + (s % 60) + '초 남음';
    return Math.floor(m / 60) + '시간 ' + (m % 60) + '분 남음';
  }

  /* ───────── 상태 ─────────
     gaon-farm-dex.js / gaon-farm-debug.js 가 기대하는 모양 그대로예요.
     field.plots · field.greenhouse.plots · brewery.slots · inventory.dex */
  function emptyPlot() { return { state: 'empty' }; }
  function freshFarm() {
    var seeds = {};
    CROPS.forEach(function (c) { if (c.season === seasonAt(now()) && c.tier === 'normal') seeds[c.id] = 2; });
    return {
      v: 1,
      field: { plots: [emptyPlot(), emptyPlot(), emptyPlot(), emptyPlot(), emptyPlot(), emptyPlot()],
               greenhouse: { unlocked: false, plots: [] } },
      brewery: { slots: [{ state: 'idle' }] },
      inventory: { seeds: seeds, crops: {}, brews: {}, dex: {}, fert: 1 },
      stats: { planted: 0, harvested: 0, mutants: 0, brewed: 0 }
    };
  }
  function normFarm(f) {
    if (!f || typeof f !== 'object' || !f.field || !Array.isArray(f.field.plots)) return freshFarm();
    f.field.greenhouse = f.field.greenhouse || { unlocked: false, plots: [] };
    if (!Array.isArray(f.field.greenhouse.plots)) f.field.greenhouse.plots = [];
    f.brewery = f.brewery || { slots: [{ state: 'idle' }] };
    if (!Array.isArray(f.brewery.slots) || !f.brewery.slots.length) f.brewery.slots = [{ state: 'idle' }];
    f.inventory = f.inventory || {};
    ['seeds', 'crops', 'brews', 'dex'].forEach(function (k) { if (!f.inventory[k]) f.inventory[k] = {}; });
    if (typeof f.inventory.fert !== 'number') f.inventory.fert = 0;
    f.stats = f.stats || { planted: 0, harvested: 0, mutants: 0, brewed: 0 };
    return f;
  }

  /* ───────── gaon-pet.js 다리 ───────── */
  function bridge() { return (w.GaonPet && w.GaonPet.farm) ? w.GaonPet.farm : null; }
  function snap() { var b = bridge(); return b ? b.snapshot() : null; }
  function loadFarm() { var s = snap(); return normFarm(s ? s.farm : null); }
  function commit(farm) { var b = bridge(); if (b) b.setFarm(farm); }
  function fishData(id) {
    var list = w.GaonPetFish100 || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return { id: id, n: id, e: '🐟', r: '일반', p: 1 };
  }
  // 양조용 물고기: 가장 싼 일반 물고기부터 써요(잡동사니·전설·한정은 안 써요)
  function cheapestFish(s) {
    var best = null;
    Object.keys(s.fish || {}).forEach(function (id) {
      if ((s.fish[id] || 0) <= 0) return;
      var f = fishData(id);
      if (f.junk || f.r === '전설' || f.r === '한정') return;
      if (!best || (f.p || 0) < (best.p || 0)) best = f;
    });
    return best;
  }

  /* ───────── 행동 ───────── */
  var msg = '';
  function plotsOf(farm, where) { return where === 'gh' ? farm.field.greenhouse.plots : farm.field.plots; }

  function plant(where, idx, cropId) {
    var b = bridge(), s = snap(), farm = loadFarm(), c = crop(cropId), p = plotsOf(farm, where)[idx];
    if (!b || !c || !p || p.state !== 'empty') return;
    if (where !== 'gh' && c.season !== seasonAt(now())) { msg = seasonName(c.season) + ' 작물이라 지금 밭에는 못 심어요. 온실에서는 돼요.'; return render(); }
    if ((farm.inventory.seeds[cropId] || 0) <= 0) { msg = c.name + ' 씨앗이 없어요.'; return render(); }
    farm.inventory.seeds[cropId]--;
    var t = now();
    plotsOf(farm, where)[idx] = { state: 'growing', cropId: cropId, plantedAt: t, readyAt: t + c.growMin * 60000, lastWateredAt: 0, fert: false };
    farm.stats.planted++;
    commit(farm);
    msg = c.emoji + ' ' + c.name + ' 심었어요! ' + c.growMin + '분 뒤 수확해요.';
    sel = null; render();
  }
  function water(where, idx) {
    var farm = loadFarm(), p = plotsOf(farm, where)[idx], t = now();
    if (!p || p.state !== 'growing' || t >= p.readyAt) return;
    if (p.lastWateredAt > p.plantedAt) { msg = '이미 물을 줬어요 💧'; return render(); }
    p.readyAt = t + Math.round((p.readyAt - t) * (1 - WATER_CUT));
    p.lastWateredAt = t;
    commit(farm); msg = '💧 물 줬어요. 남은 시간이 줄었어요.'; render();
  }
  function fertilize(where, idx) {
    var farm = loadFarm(), p = plotsOf(farm, where)[idx], t = now();
    if (!p || p.state !== 'growing' || t >= p.readyAt) return;
    if (p.fert) { msg = '이미 비료를 줬어요 🐟'; return render(); }
    if (farm.inventory.fert <= 0) { msg = '생선 비료가 없어요. 잡은 물고기를 비료로 바꿔 보세요.'; return render(); }
    farm.inventory.fert--;
    p.fert = true;
    p.readyAt = t + Math.round((p.readyAt - t) * (1 - FERT_CUT));
    commit(farm); msg = '🐟 생선 비료! 빨리 자라고 변이 확률도 2배예요.'; render();
  }
  function harvest(where, idx) {
    var b = bridge(), farm = loadFarm(), p = plotsOf(farm, where)[idx], t = now();
    if (!b || !p || p.state !== 'growing' || t < p.readyAt) return;
    var c = crop(p.cropId);
    plotsOf(farm, where)[idx] = emptyPlot();
    var mut = c && Math.random() < (MUT_P[c.tier] || 0) * (p.fert ? 2 : 1);
    var got = mut ? crop(MUTANT_OF[c.season]) : c;
    var qty = 1 + (p.fert && Math.random() < 0.5 ? 1 : 0);
    farm.inventory.crops[got.id] = (farm.inventory.crops[got.id] || 0) + qty;
    farm.inventory.dex[got.id] = true;
    farm.stats.harvested++;
    if (mut) farm.stats.mutants++;
    commit(farm);
    b.gainXp(got.xp);
    msg = (mut ? '✨ 변이! ' : '🧺 수확! ') + got.emoji + ' ' + got.name + ' ×' + qty + ' · +' + got.xp + ' XP';
    if (w.GaonPet && w.GaonPet.say) w.GaonPet.say(mut ? '✨ 변이 작물이 나왔어요!' : got.emoji + ' ' + got.name + ' 수확!', 2600);
    render();
  }
  function buySeed(cropId) {
    var b = bridge(), s = snap(), farm = loadFarm(), c = crop(cropId);
    if (!b || !c || c.tier === 'mutant') return;
    if (s.snow < c.seed) { msg = '눈꽃이 부족해요. 물고기나 작물을 팔아 보세요.'; return render(); }
    if (!b.spendSnow(c.seed)) { msg = '눈꽃이 부족해요.'; return render(); }
    farm.inventory.seeds[cropId] = (farm.inventory.seeds[cropId] || 0) + 1;
    commit(farm); msg = '🌱 ' + c.name + ' 씨앗 샀어요.'; render();
  }
  function sellCrop(cropId) {
    var b = bridge(), farm = loadFarm(), c = crop(cropId);
    if (!b || !c || (farm.inventory.crops[cropId] || 0) <= 0) return;
    farm.inventory.crops[cropId]--;
    commit(farm); b.gainSnow(c.sell);
    msg = c.emoji + ' ' + c.name + ' 판매! ❄ +' + c.sell; render();
  }
  function cropToBait(cropId, baitId) { // 작물 3개 → 지렁이 3개 / 작물 5개 → 새우 2개
    var b = bridge(), farm = loadFarm(), c = crop(cropId);
    var need = baitId === 'shrimp' ? 5 : 3, give = baitId === 'shrimp' ? 2 : 3;
    if (!b || !c || (farm.inventory.crops[cropId] || 0) < need) { msg = c ? c.name + ' ' + need + '개가 필요해요.' : ''; return render(); }
    farm.inventory.crops[cropId] -= need;
    commit(farm); b.addBait(baitId, give);
    msg = c.emoji + ' ' + c.name + ' ' + need + '개 → ' + (baitId === 'shrimp' ? '🦐 새우 미끼' : '🪱 지렁이') + ' ×' + give + ' 🎣'; render();
  }
  function fishToFert(fishId) {
    var b = bridge(), farm = loadFarm(), f = fishData(fishId);
    var give = f.junk || f.r === '일반' ? 1 : f.r === '희귀' ? 2 : 3;
    if (!b || !b.consumeFish(fishId, 1)) { msg = '그 물고기가 없어요.'; return render(); }
    farm.inventory.fert += give;
    commit(farm);
    msg = f.e + ' ' + f.n + ' → 🐟 생선 비료 ×' + give; render();
  }
  function expand() {
    var b = bridge(), s = snap(), farm = loadFarm();
    var next = null;
    EXPAND.forEach(function (e) { if (!next && farm.field.plots.length < e.plots) next = e; });
    if (!b || !next) return;
    if (s.level < next.lv) { msg = '낚시 Lv.' + next.lv + '부터 밭을 넓힐 수 있어요.'; return render(); }
    if (!b.spendSnow(next.snow)) { msg = '눈꽃 ' + next.snow + '개가 필요해요.'; return render(); }
    while (farm.field.plots.length < next.plots) farm.field.plots.push(emptyPlot());
    commit(farm); msg = '🌾 밭이 ' + next.plots + '칸으로 넓어졌어요!'; render();
  }
  function unlockGreenhouse() {
    var b = bridge(), s = snap(), farm = loadFarm();
    if (!b || farm.field.greenhouse.unlocked) return;
    if (s.level < GREENHOUSE.lv) { msg = '낚시 Lv.' + GREENHOUSE.lv + '부터 온실을 지을 수 있어요.'; return render(); }
    if (!b.spendSnow(GREENHOUSE.snow)) { msg = '눈꽃 ' + GREENHOUSE.snow + '개가 필요해요.'; return render(); }
    farm.field.greenhouse = { unlocked: true, plots: [] };
    for (var i = 0; i < GREENHOUSE.plots; i++) farm.field.greenhouse.plots.push(emptyPlot());
    commit(farm); msg = '🏡 온실 완성! 계절 상관없이 아무 작물이나 심을 수 있어요.'; render();
  }
  function addBrewSlot() {
    var b = bridge(), s = snap(), farm = loadFarm();
    if (!b || farm.brewery.slots.length >= 2) return;
    if (s.level < BREW_SLOT2.lv) { msg = '낚시 Lv.' + BREW_SLOT2.lv + '부터 양조 칸을 늘릴 수 있어요.'; return render(); }
    if (!b.spendSnow(BREW_SLOT2.snow)) { msg = '눈꽃 ' + BREW_SLOT2.snow + '개가 필요해요.'; return render(); }
    farm.brewery.slots.push({ state: 'idle' });
    commit(farm); msg = '🍯 양조 칸이 2개가 됐어요!'; render();
  }
  function brew(recipeId) {
    var b = bridge(), s = snap(), farm = loadFarm(), r = recipe(recipeId);
    if (!b || !r) return;
    if (s.level < r.lv) { msg = '낚시 Lv.' + r.lv + '부터 양조할 수 있어요.'; return render(); }
    var slot = -1;
    farm.brewery.slots.forEach(function (sl, i) { if (slot < 0 && sl.state === 'idle') slot = i; });
    if (slot < 0) { msg = '양조 칸이 다 차 있어요.'; return render(); }
    var ok = true;
    Object.keys(r.need).forEach(function (id) { if ((farm.inventory.crops[id] || 0) < r.need[id]) ok = false; });
    if (!ok) { msg = '재료 작물이 부족해요.'; return render(); }
    var fish = null;
    if (r.fish) { fish = cheapestFish(s); if (!fish) { msg = '재료 물고기가 없어요. 🎣 낚시로 잡아 오세요.'; return render(); } }
    Object.keys(r.need).forEach(function (id) { farm.inventory.crops[id] -= r.need[id]; });
    if (fish && !b.consumeFish(fish.id, 1)) { msg = '재료 물고기가 없어요.'; return render(); }
    var t = now();
    farm.brewery.slots[slot] = { state: 'brewing', recipeId: recipeId, startedAt: t, endsAt: t + r.min * 60000 };
    commit(farm);
    msg = r.emoji + ' ' + r.name + ' 양조 시작! ' + r.min + '분 걸려요' + (fish ? ' (' + fish.e + ' ' + fish.n + ' 사용)' : '') + '.'; render();
  }
  function collectBrew(idx) {
    var b = bridge(), farm = loadFarm(), sl = farm.brewery.slots[idx], t = now();
    if (!b || !sl || sl.state !== 'brewing' || t < sl.endsAt) return;
    var r = recipe(sl.recipeId);
    farm.brewery.slots[idx] = { state: 'idle' };
    farm.inventory.brews[r.id] = (farm.inventory.brews[r.id] || 0) + 1;
    farm.stats.brewed++;
    commit(farm);
    msg = r.emoji + ' ' + r.name + ' 완성! 팔거나 먹어 보세요.'; render();
  }
  function useBrew(recipeId, how) {
    var b = bridge(), farm = loadFarm(), r = recipe(recipeId);
    if (!b || !r || (farm.inventory.brews[recipeId] || 0) <= 0) return;
    farm.inventory.brews[recipeId]--;
    commit(farm);
    if (how === 'sell') { b.gainSnow(r.sell); msg = r.emoji + ' ' + r.name + ' 판매! ❄ +' + r.sell; }
    else { b.gainXp(r.xp); msg = r.emoji + ' ' + r.name + ' 냠냠! +' + r.xp + ' XP'; }
    render();
  }

  /* 낚시 연동: gaon-pet.js 가 물고기를 잡을 때마다 불러줘요. 돌려주는 문구는 화면에 떠요. */
  function onCatch(f) {
    var b = bridge();
    if (!b || !f) return '';
    var farm = loadFarm(), season = seasonAt(now()), roll = Math.random(), out = '';
    function dropSeed(tier) {
      var pool = CROPS.filter(function (c) { return c.season === season && c.tier === tier; });
      if (!pool.length) return '';
      var c = pool[Math.floor(Math.random() * pool.length)];
      farm.inventory.seeds[c.id] = (farm.inventory.seeds[c.id] || 0) + 1;
      return '🌱 ' + c.name + ' 씨앗!';
    }
    if (f.junk) { if (roll < 0.30) { farm.inventory.fert++; out = '🐟 생선 비료 +1'; } }
    else if (f.r === '일반') { if (roll < 0.15) out = dropSeed('normal'); }
    else if (f.r === '희귀') { if (roll < 0.25) out = dropSeed(Math.random() < 0.4 ? 'rare' : 'normal'); }
    else if (roll < 0.50) out = dropSeed('rare'); // 전설·한정
    if (out) commit(farm);
    return out;
  }

  /* ───────── 화면 v2: 게임형 UI (계절 하늘 · 흙 밭 타일 · 하단 내비) ───────── */
  var ov = null, body = null, tab = 'field', sel = null, tick = 0, dexCtl = null;
  function css() {
    if (document.getElementById('gf-css')) return;
    var st = document.createElement('style'); st.id = 'gf-css';
    st.textContent =
      '#gf-ov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(10,18,32,.55);backdrop-filter:blur(3px);font:600 14px/1.45 Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif;animation:gfIn .18s ease-out}' +
      '@keyframes gfIn{from{opacity:0}to{opacity:1}}' +
      '#gf-ov .gf-card{box-sizing:border-box;width:min(460px,calc(100vw - 16px));height:min(760px,calc(100vh - 16px));display:flex;flex-direction:column;overflow:hidden;border-radius:26px;background:#f4f8ee;color:#22301c;box-shadow:0 24px 60px rgba(0,0,0,.45)}' +
      '#gf-ov button{font:inherit;cursor:pointer;border:0;background:none;color:inherit}' +
      /* 하늘 헤더 */
      '#gf-ov .gf-scene{position:relative;flex:0 0 auto;padding:14px 16px 30px;color:#fff;overflow:hidden}' +
      '#gf-ov .gf-scene.spring{background:linear-gradient(180deg,#7ec8f7 0%,#bfe8ff 55%,#e8f9d8 100%)}' +
      '#gf-ov .gf-scene.summer{background:linear-gradient(180deg,#38a8f0 0%,#8fd8ff 55%,#d8f7c8 100%)}' +
      '#gf-ov .gf-scene.autumn{background:linear-gradient(180deg,#7a9fd8 0%,#f7c98b 60%,#f9e3b8 100%)}' +
      '#gf-ov .gf-scene.winter{background:linear-gradient(180deg,#5b7fb8 0%,#a8c8ee 55%,#eef6ff 100%)}' +
      '#gf-ov .gf-sun{position:absolute;top:14px;right:52px;width:44px;height:44px;border-radius:50%;background:radial-gradient(circle,#fff8d6,#ffd94d 65%,rgba(255,217,77,0) 72%);animation:gfPulse 3s ease-in-out infinite}' +
      '@keyframes gfPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}' +
      '#gf-ov .gf-cloud{position:absolute;background:rgba(255,255,255,.85);border-radius:999px;filter:blur(1px);animation:gfDrift 26s linear infinite}' +
      '#gf-ov .gf-cloud.c1{top:16px;left:-70px;width:74px;height:22px}#gf-ov .gf-cloud.c2{top:44px;left:-120px;width:52px;height:16px;animation-duration:38s;opacity:.7}' +
      '@keyframes gfDrift{to{transform:translateX(600px)}}' +
      '#gf-ov .gf-hills{position:absolute;left:-10%;right:-10%;bottom:-26px;height:64px;background:radial-gradient(ellipse 55% 100% at 22% 100%,#79c25e 98%,transparent),radial-gradient(ellipse 60% 110% at 78% 100%,#5da84a 98%,transparent)}' +
      '#gf-ov .gf-scene.winter .gf-hills{background:radial-gradient(ellipse 55% 100% at 22% 100%,#ffffff 98%,transparent),radial-gradient(ellipse 60% 110% at 78% 100%,#e6f1ff 98%,transparent)}' +
      '#gf-ov .gf-scene-top{position:relative;display:flex;align-items:flex-start;justify-content:space-between;z-index:2}' +
      '#gf-ov .gf-title{font-size:21px;font-weight:900;letter-spacing:-.5px;text-shadow:0 2px 10px rgba(30,60,20,.35)}' +
      '#gf-ov .gf-sub{font-size:12px;font-weight:700;opacity:.92;text-shadow:0 1px 6px rgba(30,60,20,.4)}' +
      '#gf-ov .gf-x{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.28);color:#fff;font-size:15px;font-weight:800;backdrop-filter:blur(4px)}' +
      '#gf-ov .gf-res{position:relative;z-index:2;display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}' +
      '#gf-ov .gf-res span{display:inline-flex;align-items:center;gap:4px;padding:6px 11px;border-radius:999px;background:rgba(20,40,25,.32);color:#fff;font-size:12.5px;font-weight:800;backdrop-filter:blur(4px)}' +
      /* 본문 스크롤 */
      '#gf-ov .gf-scroll{flex:1;overflow-y:auto;padding:14px 14px 18px;overscroll-behavior:contain}' +
      '#gf-ov .gf-toast{margin:0 0 12px;padding:11px 14px;border-radius:16px;background:#22301c;color:#eaffdf;font-weight:800;text-align:center;box-shadow:0 8px 20px rgba(34,48,28,.3);animation:gfToast .3s cubic-bezier(.2,1.4,.4,1)}' +
      '@keyframes gfToast{from{opacity:0;transform:translateY(-8px) scale(.96)}to{opacity:1;transform:none}}' +
      '#gf-ov .gf-sec{display:flex;align-items:center;gap:8px;margin:18px 2px 10px;font-size:15px;font-weight:900}' +
      '#gf-ov .gf-sec:first-child{margin-top:2px}#gf-ov .gf-sec small{font-size:11.5px;font-weight:700;opacity:.55}' +
      '#gf-ov .gf-note{margin:6px 2px 0;font-size:12px;opacity:.6}' +
      '#gf-ov .gf-err{margin:8px 0;padding:12px;border-radius:14px;background:rgba(240,68,82,.12);color:#d92d3f;font-size:13px;font-weight:700}' +
      /* 밭 타일 */
      '#gf-ov .gf-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}' +
      '#gf-ov .gf-plot{position:relative;aspect-ratio:1/1.08;border-radius:18px;overflow:hidden;text-align:center;padding:0;width:100%;' +
      'background:repeating-linear-gradient(0deg,rgba(0,0,0,.14) 0 3px,transparent 3px 15px),linear-gradient(180deg,#9a6a42,#7c5230 70%,#6b4527);' +
      'box-shadow:inset 0 3px 0 rgba(255,255,255,.22),inset 0 -8px 14px rgba(0,0,0,.28),0 6px 14px rgba(90,60,30,.25)}' +
      '#gf-ov .gf-plot.gh{background:repeating-linear-gradient(0deg,rgba(0,0,0,.12) 0 3px,transparent 3px 15px),linear-gradient(180deg,#8a7a52,#6f6040 70%,#5d5136)}' +
      '#gf-ov .gf-plot .gf-crop{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:46px;filter:drop-shadow(0 6px 6px rgba(0,0,0,.35));animation:gfSway 3.2s ease-in-out infinite;transform-origin:50% 85%}' +
      '@keyframes gfSway{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}' +
      '#gf-ov .gf-plot .gf-name{position:absolute;left:0;right:0;bottom:20px;color:#fff;font-size:12px;font-weight:900;text-shadow:0 1px 5px rgba(0,0,0,.6)}' +
      '#gf-ov .gf-plot .gf-timer{position:absolute;top:7px;left:50%;transform:translateX(-50%);padding:2px 9px;border-radius:999px;background:rgba(0,0,0,.42);color:#fff;font-size:10.5px;font-weight:800;white-space:nowrap}' +
      '#gf-ov .gf-plot .gf-bar{position:absolute;left:10px;right:10px;bottom:8px;height:6px;border-radius:3px;background:rgba(0,0,0,.35);overflow:hidden}' +
      '#gf-ov .gf-plot .gf-bar i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#8be04e,#3fae4a);transition:width 1s linear}' +
      '#gf-ov .gf-plot .gf-act{position:absolute;bottom:24px;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.92);font-size:16px;box-shadow:0 4px 10px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}' +
      '#gf-ov .gf-plot .gf-act.water{left:7px}#gf-ov .gf-plot .gf-act.fert{right:7px}#gf-ov .gf-plot .gf-act:active{transform:scale(.9)}' +
      '#gf-ov .gf-plot.empty{cursor:pointer}#gf-ov .gf-plot.empty .gf-plus{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:rgba(255,255,255,.85);font-weight:900}' +
      '#gf-ov .gf-plot.empty .gf-plus b{font-size:26px;line-height:1}#gf-ov .gf-plot.empty .gf-plus small{font-size:11px}' +
      '#gf-ov .gf-plot.ready{cursor:pointer;box-shadow:inset 0 0 0 3px #ffd94d,inset 0 -8px 14px rgba(0,0,0,.28),0 0 22px rgba(255,200,40,.65)}' +
      '#gf-ov .gf-plot.ready .gf-crop{animation:gfBounce .9s ease-in-out infinite}' +
      '@keyframes gfBounce{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-7px) scale(1.07)}}' +
      '#gf-ov .gf-badge{position:absolute;top:7px;left:50%;transform:translateX(-50%);padding:3px 11px;border-radius:999px;background:linear-gradient(180deg,#ffd94d,#f5a623);color:#5b3a00;font-size:11px;font-weight:900;box-shadow:0 4px 10px rgba(0,0,0,.3);white-space:nowrap}' +
      '#gf-ov .gf-wide{display:block;width:100%;padding:15px;margin:12px 0 0;border-radius:18px;background:linear-gradient(180deg,#57b84c,#3d9440);color:#fff;font-weight:900;font-size:14.5px;box-shadow:0 8px 18px rgba(61,148,64,.4),inset 0 2px 0 rgba(255,255,255,.35)}' +
      '#gf-ov .gf-wide:active{transform:scale(.98)}#gf-ov .gf-wide.sub{background:linear-gradient(180deg,#ffffff,#eef6e6);color:#3d7a34;box-shadow:0 6px 14px rgba(90,120,70,.18)}' +
      /* 씨앗 고르기 시트 */
      '#gf-ov .gf-sheet{margin-top:14px;padding:14px;border-radius:22px;background:#fff;box-shadow:0 14px 34px rgba(60,90,40,.22);animation:gfSheet .28s cubic-bezier(.2,1.2,.4,1)}' +
      '@keyframes gfSheet{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}' +
      '#gf-ov .gf-sheet h4{margin:0 0 10px;font-size:15px;font-weight:900}' +
      '#gf-ov .gf-seeds{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}' +
      '#gf-ov .gf-seed{padding:12px 4px 10px;border-radius:16px;background:#f4f8ee;text-align:center;box-shadow:inset 0 0 0 2px #e2eed2}' +
      '#gf-ov .gf-seed .e{display:block;font-size:32px}#gf-ov .gf-seed b{display:block;font-size:12.5px;margin-top:2px}' +
      '#gf-ov .gf-seed small{display:block;font-size:10.5px;opacity:.6;font-weight:700}' +
      '#gf-ov .gf-seed .cnt{display:inline-block;margin-top:6px;padding:2px 10px;border-radius:999px;background:#57b84c;color:#fff;font-size:11px;font-weight:900}' +
      '#gf-ov .gf-seed:disabled{opacity:.42}#gf-ov .gf-seed:disabled .cnt{background:#b9c4ae}' +
      '#gf-ov .gf-seed.rare{box-shadow:inset 0 0 0 2px #7cc4f5;background:#eef7ff}' +
      /* 상점 카드 */
      '#gf-ov .gf-cards{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}' +
      '#gf-ov .gf-scard{padding:14px 12px;border-radius:20px;background:#fff;box-shadow:0 8px 20px rgba(80,110,60,.14);text-align:center}' +
      '#gf-ov .gf-scard.rare{box-shadow:0 8px 20px rgba(60,130,200,.2),inset 0 0 0 2px #bfe0fa}' +
      '#gf-ov .gf-scard.off{opacity:.75}' +
      '#gf-ov .gf-scard .e{display:block;font-size:40px;filter:drop-shadow(0 5px 5px rgba(0,0,0,.18))}' +
      '#gf-ov .gf-scard b{display:block;font-size:14px;margin-top:2px}#gf-ov .gf-scard small{display:block;font-size:11px;opacity:.6;font-weight:700;min-height:30px}' +
      '#gf-ov .gf-buy{margin-top:8px;padding:9px 18px;border-radius:999px;background:linear-gradient(180deg,#ffd94d,#f5a623);color:#5b3a00;font-weight:900;box-shadow:0 6px 14px rgba(245,166,35,.4)}' +
      '#gf-ov .gf-buy:disabled{opacity:.45;box-shadow:none}' +
      /* 목록 행 */
      '#gf-ov .gf-item{display:flex;align-items:center;gap:10px;padding:10px 12px;margin:0 0 8px;border-radius:18px;background:#fff;box-shadow:0 6px 16px rgba(80,110,60,.12)}' +
      '#gf-ov .gf-item .e{font-size:28px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:14px;background:#f4f8ee}' +
      '#gf-ov .gf-item .tx{flex:1;min-width:0}#gf-ov .gf-item b{display:block;font-size:13.5px}#gf-ov .gf-item small{font-size:11px;opacity:.62;font-weight:700}' +
      '#gf-ov .gf-item button{padding:9px 12px;border-radius:999px;background:#eaf5df;color:#3d7a34;font-size:12px;font-weight:900;white-space:nowrap}' +
      '#gf-ov .gf-item button.pri{background:linear-gradient(180deg,#57b84c,#3d9440);color:#fff}' +
      '#gf-ov .gf-item button:disabled{opacity:.42}' +
      /* 양조 항아리 */
      '#gf-ov .gf-jars{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}' +
      '#gf-ov .gf-jar{position:relative;padding:18px 10px 14px;border-radius:22px;text-align:center;color:#fff;overflow:hidden;background:linear-gradient(180deg,#a9743f,#7c4f26);box-shadow:inset 0 3px 0 rgba(255,255,255,.3),0 10px 22px rgba(120,80,40,.35)}' +
      '#gf-ov .gf-jar .e{display:block;font-size:44px;filter:drop-shadow(0 6px 6px rgba(0,0,0,.35))}' +
      '#gf-ov .gf-jar b{display:block;font-size:14px;margin-top:2px}#gf-ov .gf-jar small{font-size:11.5px;font-weight:800;opacity:.9}' +
      '#gf-ov .gf-jar .gf-bar{margin:10px 8px 0;height:7px;border-radius:4px;background:rgba(0,0,0,.35);overflow:hidden}' +
      '#gf-ov .gf-jar .gf-bar i{display:block;height:100%;background:linear-gradient(90deg,#ffd94d,#f5a623)}' +
      '#gf-ov .gf-jar .gf-collect{margin-top:10px;padding:10px 22px;border-radius:999px;background:linear-gradient(180deg,#ffd94d,#f5a623);color:#5b3a00;font-weight:900;box-shadow:0 6px 14px rgba(0,0,0,.3)}' +
      '#gf-ov .gf-jar.idle{opacity:.82}' +
      /* 하단 내비 */
      '#gf-ov .gf-nav{flex:0 0 auto;display:flex;gap:4px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));background:rgba(255,255,255,.92);backdrop-filter:blur(10px);box-shadow:0 -8px 24px rgba(60,90,40,.14)}' +
      '#gf-ov .gf-nav button{flex:1;padding:7px 0 5px;border-radius:16px;font-size:11px;font-weight:900;color:#7a8a6e;display:flex;flex-direction:column;align-items:center;gap:1px}' +
      '#gf-ov .gf-nav button i{font-style:normal;font-size:21px;line-height:1.15}' +
      '#gf-ov .gf-nav button.on{background:#eaf5df;color:#2f6b28}' +
      '#gf-ov .gf-dexwrap{background:#fff;border-radius:20px;padding:6px;box-shadow:0 8px 20px rgba(80,110,60,.12)}' +
      '@media(prefers-color-scheme:dark){#gf-ov .gf-card{background:#1d2618;color:#e8f2dd}#gf-ov .gf-sheet,#gf-ov .gf-scard,#gf-ov .gf-item,#gf-ov .gf-dexwrap{background:#2a3622}#gf-ov .gf-seed{background:#22301c;box-shadow:inset 0 0 0 2px #3a4d2e}#gf-ov .gf-seed.rare{background:#1e2c3a}#gf-ov .gf-item .e{background:#22301c}#gf-ov .gf-nav{background:rgba(29,38,24,.94)}#gf-ov .gf-nav button{color:#9db38e}#gf-ov .gf-nav button.on{background:#33482a;color:#cdeeb8}#gf-ov .gf-wide.sub{background:linear-gradient(180deg,#33482a,#2a3d22);color:#cdeeb8}}' +
      '#gf-ov .gf-stage{border-radius:22px;overflow:hidden;box-shadow:0 14px 34px rgba(60,90,40,.3),inset 0 0 0 3px rgba(255,255,255,.5)}' +
      '#gf-ov #gf-canvas{display:block;width:100%;height:auto;image-rendering:pixelated;touch-action:manipulation;cursor:pointer}' +
      '#gf-ov .gf-tools{display:flex;gap:8px;margin:10px 0 2px}' +
      '#gf-ov .gf-tools button{flex:1;padding:9px 0 7px;border-radius:16px;background:linear-gradient(180deg,#c98a4e,#a9743f);color:#fff8ec;font-size:11px;font-weight:900;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 6px 14px rgba(120,80,40,.3);display:flex;flex-direction:column;align-items:center;gap:1px}' +
      '#gf-ov .gf-tools button i{font-style:normal;font-size:21px;line-height:1.15}' +
      '#gf-ov .gf-tools button.on{box-shadow:inset 0 0 0 3px #ffd94d,0 0 16px rgba(255,200,40,.55);transform:translateY(-3px)}' +
      '#gf-ov .gf-viewtoggle{display:flex;gap:6px;margin:0 0 10px;padding:5px;border-radius:999px;background:rgba(90,120,70,.16)}' +
      '#gf-ov .gf-viewtoggle button{flex:1;padding:9px 0;border-radius:999px;font-weight:900;color:#5a6e4e}' +
      '#gf-ov .gf-viewtoggle button.on{background:#fff;color:#2f6b28;box-shadow:0 4px 12px rgba(60,90,40,.2)}' +
      '@media(prefers-reduced-motion:reduce){#gf-ov *{animation-duration:.01s!important;animation-iteration-count:1!important}}';
    document.head.appendChild(st);
  }

  function plotHtml(p, where, idx, t) {
    var gh = where === 'gh' ? ' gh' : '';
    if (p.state !== 'growing') {
      return '<button class="gf-plot empty' + gh + '" data-a="sel:' + where + ':' + idx + '" aria-label="씨앗 심기">' +
        '<span class="gf-plus"><b>+</b><small>씨앗 심기</small></span></button>';
    }
    var c = crop(p.cropId) || { emoji: '🌱', name: p.cropId };
    var total = Math.max(1, p.readyAt - p.plantedAt), pct = Math.min(100, Math.max(0, (t - p.plantedAt) / total * 100));
    var ready = t >= p.readyAt;
    var stage = ready ? c.emoji : pct < 34 ? '🌱' : pct < 75 ? '🌿' : c.emoji;
    var scale = (0.55 + pct / 100 * 0.55).toFixed(2);
    var inner = '<span class="gf-crop"><span style="transform:scale(' + scale + ')">' + stage + '</span></span>' +
      '<span class="gf-name">' + esc(c.name) + (p.fert ? ' 🐟' : '') + '</span>' +
      '<span class="gf-bar"><i style="width:' + pct.toFixed(0) + '%"></i></span>';
    if (ready) {
      return '<button class="gf-plot ready' + gh + '" data-a="harvest:' + where + ':' + idx + '" aria-label="' + esc(c.name) + ' 수확">' +
        '<span class="gf-badge">✨ 수확!</span>' + inner + '</button>';
    }
    var h = '<div class="gf-plot' + gh + '"><span class="gf-timer" data-timer="' + p.readyAt + '">' + fmtLeft(p.readyAt - t) + '</span>' + inner;
    if (!(p.lastWateredAt > p.plantedAt)) h += '<button class="gf-act water" data-a="water:' + where + ':' + idx + '" aria-label="물주기">💧</button>';
    if (!p.fert) h += '<button class="gf-act fert" data-a="fert:' + where + ':' + idx + '" aria-label="생선 비료 주기">🐟</button>';
    return h + '</div>';
  }
  function seedPickerHtml(farm) {
    if (!sel) return '';
    var season = seasonAt(now());
    var list = CROPS.filter(function (c) { return c.tier !== 'mutant' && (sel.where === 'gh' || c.season === season); });
    var h = '<div class="gf-sheet"><h4>🌱 ' + (sel.where === 'gh' ? '온실' : '밭') + '에 심을 씨앗을 골라요</h4><div class="gf-seeds">';
    var any = false;
    list.forEach(function (c) {
      var n = farm.inventory.seeds[c.id] || 0;
      if (n > 0) any = true;
      h += '<button class="gf-seed' + (c.tier === 'rare' ? ' rare' : '') + '" data-a="plant:' + c.id + '"' + (n > 0 ? '' : ' disabled') + '>' +
        '<span class="e">' + c.emoji + '</span><b>' + esc(c.name) + '</b>' +
        '<small>' + c.growMin + '분 · ❄' + c.sell + '</small><span class="cnt">씨앗 ' + n + '</span></button>';
    });
    h += '</div>';
    if (!any) h += '<p class="gf-note">씨앗이 없어요. 아래 🛒 상점에서 사거나, 🎣 낚시로 씨앗을 주워 오세요.</p>';
    return h + '</div>';
  }
  /* ───────── 픽셀 농장 장면 (캔버스) ─────────
     스타듀밸리식 탑다운 장면: 잔디·집·연못·울타리·밭 타일 위를 가온이가 걸어다녀요.
     그림은 전부 코드로 그리는 오리지널 픽셀 아트예요(외부 이미지 없음). */
  var view = 'field', tool = 'seed';
  var SW = 432, SH = 528;
  var char = { x: 330, y: 150, tx: 330, ty: 150, dir: 1, moving: false, onArrive: null, actT: 0 };
  var particles = [], floats = [], rafId = 0, sceneFarm = null, sceneSnap = null;
  var CROP_COLOR = { carrot: '#f28c28', strawberry: '#e83a4e', cabbage: '#7ac74f', pea: '#58b368', sakura_radish: '#f7a8c4', rainbow_berry: '#b46ae8',
    tomato: '#e83a2e', corn: '#ffd94d', watermelon: '#3d9440', sunflower: '#ffc61a', pineapple: '#e8b93a', star_melon: '#ffe066',
    sweet_potato: '#b5651d', apple: '#d92d3f', pumpkin: '#f07d1a', mushroom: '#c98a5a', grape: '#7b4ba8', gold_pumpkin: '#ffd94d',
    potato: '#c9a86a', tangerine: '#f58a1f', garlic: '#f2ead8', snow_cabbage: '#dff2ff', winter_radish: '#ffffff', aurora_tangerine: '#6ae8c8' };
  var PAL = {
    spring: { sky: '#8fd0f7', grass1: '#79c25e', grass2: '#6cb254', tree: '#4e9a44', tree2: '#67b856', soil: '#8a5a34', soil2: '#754a28' },
    summer: { sky: '#5cb8f5', grass1: '#5fb84e', grass2: '#52a843', tree: '#35853a', tree2: '#4da34e', soil: '#8a5a34', soil2: '#754a28' },
    autumn: { sky: '#a8bde0', grass1: '#b8a04e', grass2: '#a89242', tree: '#d97b2e', tree2: '#e8a03a', soil: '#7c5230', soil2: '#684324' },
    winter: { sky: '#a8c8ee', grass1: '#eef6ff', grass2: '#ddebf8', tree: '#5a7a8a', tree2: '#ffffff', soil: '#6b5a48', soil2: '#594a3a' }
  };
  function plotPos(i) { // 밭 타일 위치 (3열)
    var col = i % 3, row = Math.floor(i / 3);
    return { x: 118 + col * 92, y: 168 + row * 84, w: 84, h: 76 };
  }
  function walkThen(x, y, fn) {
    char.tx = x; char.ty = y; char.onArrive = fn || null;
    if (Math.abs(char.x - x) < 6 && Math.abs(char.y - y) < 6) { char.onArrive = null; if (fn) { char.actT = Date.now(); fn(); } }
  }
  function spawn(x, y, kind, n) {
    for (var i = 0; i < (n || 10); i++) particles.push({
      x: x + (Math.random() - 0.5) * 50, y: y - 6, vx: (Math.random() - 0.5) * 1.6,
      vy: kind === 'water' ? 1.6 + Math.random() : -1 - Math.random() * 1.6,
      life: 34 + Math.random() * 22, kind: kind
    });
  }
  function floatText(x, y, txt, color) { floats.push({ x: x, y: y, txt: txt, color: color || '#fff', life: 70 }); }

  function drawScene(ctx, t) {
    var season = seasonAt(t), P = PAL[season], farm = sceneFarm;
    function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
    function circ(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    // 하늘 + 언덕
    px(0, 0, SW, 92, P.sky);
    circ(52, 34, 17, '#fff3b0'); circ(52, 34, 12, '#ffd94d');
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    [[150, 26], [300, 18], [390, 44]].forEach(function (c, i) {
      var cx = ((c[0] + t / (90 + i * 40)) % (SW + 120)) - 60;
      circ(cx, c[1], 13, 'rgba(255,255,255,.9)'); circ(cx + 16, c[1] + 3, 10, 'rgba(255,255,255,.9)'); circ(cx - 16, c[1] + 4, 9, 'rgba(255,255,255,.9)');
    });
    ctx.fillStyle = P.tree; ctx.beginPath(); ctx.ellipse(60, 108, 150, 42, 0, 0, 7); ctx.fill();
    ctx.fillStyle = P.tree2; ctx.beginPath(); ctx.ellipse(380, 112, 160, 46, 0, 0, 7); ctx.fill();
    // 잔디 체커
    for (var gy = 92; gy < SH; gy += 24) for (var gx = 0; gx < SW; gx += 24)
      px(gx, gy, 24, 24, ((gx + gy) / 24) % 2 ? P.grass1 : P.grass2);
    // 흙길
    px(330, 150, 34, SH - 150, season === 'winter' ? '#d8e4f0' : '#d9b77c');
    px(118, 140, 280, 22, season === 'winter' ? '#d8e4f0' : '#d9b77c');
    // 연못 (낚시 연동 상징)
    ctx.fillStyle = '#3a9ad9'; ctx.beginPath(); ctx.ellipse(62, 452, 62, 52, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5cb8f5'; ctx.beginPath(); ctx.ellipse(54, 442, 44, 34, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2;
    var rip = (t / 900) % 1;
    ctx.beginPath(); ctx.ellipse(62, 452, 8 + rip * 26, 5 + rip * 16, 0, 0, 7); ctx.stroke();
    if ((t / 2600) % 1 < 0.22) { ctx.font = '20px sans-serif'; ctx.fillText('🐟', 44, 446 - Math.sin((t / 2600 % 1) / 0.22 * Math.PI) * 22); }
    px(8, 398, 5, 26, '#7c5230'); px(112, 398, 5, 26, '#7c5230');
    // 집
    px(302, 78, 104, 72, '#f2e3c8'); px(302, 78, 104, 8, '#e0cba4');
    ctx.fillStyle = '#b84a3a'; ctx.beginPath(); ctx.moveTo(292, 80); ctx.lineTo(354, 38); ctx.lineTo(416, 80); ctx.closePath(); ctx.fill();
    px(340, 104, 28, 46, '#7c4a26'); circ(362, 128, 3, '#ffd94d');
    px(312, 94, 20, 20, '#bfe8ff'); px(376, 94, 20, 20, '#bfe8ff');
    px(320, 94, 3, 20, '#fff'); px(312, 102, 20, 3, '#fff'); px(384, 94, 3, 20, '#fff'); px(376, 102, 20, 3, '#fff');
    px(388, 44, 14, 26, '#9a8a7a');
    if (season === 'winter') { px(292, 74, 124, 7, '#fff'); }
    // 나무
    function tree(x, y, s) {
      px(x - 4 * s, y, 8 * s, 26 * s, '#7c5230');
      circ(x, y - 16 * s, 22 * s, P.tree); circ(x - 15 * s, y - 4 * s, 15 * s, P.tree2); circ(x + 15 * s, y - 4 * s, 15 * s, P.tree);
      if (season === 'winter') { circ(x, y - 30 * s, 13 * s, '#fff'); }
      if (season === 'autumn') { circ(x - 8 * s, y - 18 * s, 4 * s, '#e83a2e'); circ(x + 10 * s, y - 10 * s, 4 * s, '#ffd94d'); }
    }
    tree(38, 150, 1); tree(96, 118, 0.8); tree(408, 210, 0.9); tree(36, 300, 0.85);
    // 허수아비
    px(96, 196, 5, 44, '#7c5230'); px(78, 208, 42, 5, '#7c5230');
    circ(98, 188, 11, '#f2d492'); px(82, 176, 32, 6, '#d9a441'); px(90, 162, 16, 15, '#d9a441');
    // 울타리 (밭 둘레)
    var plots = farm ? plotsOf(farm, view) : [];
    var rows = Math.max(1, Math.ceil(plots.length / 3));
    var fx = 108, fy = 158, fw = 288, fh = rows * 84 + 14;
    ctx.fillStyle = '#a9743f';
    for (var i = 0; i <= 8; i++) { px(fx + i * 36 - 3, fy - 8, 7, 18, '#a9743f'); px(fx + i * 36 - 3, fy + fh - 8, 7, 18, '#a9743f'); }
    px(fx - 4, fy - 2, fw + 8, 5, '#8a5a34'); px(fx - 4, fy + fh + 2, fw + 8, 5, '#8a5a34');
    if (view === 'gh') { // 온실 유리 지붕 느낌
      ctx.fillStyle = 'rgba(180,230,255,.28)'; ctx.fillRect(fx - 8, fy - 34, fw + 16, fh + 44);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.strokeRect(fx - 8, fy - 34, fw + 16, fh + 44);
      ctx.beginPath(); ctx.moveTo(fx + fw / 2, fy - 34); ctx.lineTo(fx + fw / 2, fy + fh + 10); ctx.stroke();
    }
    // 밭 타일 + 작물
    plots.forEach(function (p, idx) {
      var q = plotPos(idx);
      px(q.x, q.y, q.w, q.h, P.soil);
      for (var r = 0; r < 4; r++) px(q.x + 6, q.y + 12 + r * 17, q.w - 12, 7, P.soil2);
      px(q.x, q.y, q.w, 4, 'rgba(255,255,255,.18)');
      if (p.state !== 'growing') {
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '900 22px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('+', q.x + q.w / 2, q.y + q.h / 2 + 8);
        return;
      }
      var c = crop(p.cropId) || { emoji: '🌱', name: p.cropId };
      var pct = Math.min(1, Math.max(0, (t - p.plantedAt) / Math.max(1, p.readyAt - p.plantedAt)));
      var ready = t >= p.readyAt, cx = q.x + q.w / 2, base = q.y + q.h - 14;
      var sway = Math.sin(t / 480 + idx) * 2;
      // 줄기 + 잎
      px(cx - 2 + sway * pct, base - 14 - pct * 26, 4, 14 + pct * 26, '#3d9440');
      circ(cx - 10 + sway, base - 16 - pct * 22, 6 + pct * 5, '#57b84c');
      circ(cx + 10 + sway, base - 20 - pct * 24, 6 + pct * 5, '#4da34e');
      if (pct > 0.45) { // 열매
        var col = CROP_COLOR[p.cropId] || '#e83a4e', n = ready ? 5 : 3, rr = ready ? 8 : 5;
        [[-13, -30], [12, -38], [0, -48], [-8, -18], [14, -20]].slice(0, n).forEach(function (o) {
          circ(cx + o[0] * (0.6 + pct * 0.5) + sway, base + o[1] * (0.6 + pct * 0.5), rr, col);
          circ(cx + o[0] * (0.6 + pct * 0.5) + sway - 2, base + o[1] * (0.6 + pct * 0.5) - 2, rr * 0.35, 'rgba(255,255,255,.65)');
        });
      }
      if (ready) {
        ctx.fillStyle = '#ffd94d'; ctx.font = '900 13px sans-serif'; ctx.textAlign = 'center';
        var bob = Math.sin(t / 220 + idx) * 3;
        ctx.fillText('✨ 수확!', cx, q.y + 16 + bob);
        if (Math.random() < 0.06) spawn(cx, q.y + 30, 'spark', 1);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        var label = fmtLeft(p.readyAt - t).replace(' 남음', '');
        ctx.font = '800 10.5px sans-serif'; ctx.textAlign = 'center';
        var tw = ctx.measureText(label).width + 12;
        ctx.beginPath(); ctx.roundRect(cx - tw / 2, q.y + 4, tw, 16, 8); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(label, cx, q.y + 16);
        px(q.x + 8, q.y + q.h - 9, q.w - 16, 5, 'rgba(0,0,0,.35)');
        px(q.x + 8, q.y + q.h - 9, (q.w - 16) * pct, 5, '#8be04e');
      }
      ctx.textAlign = 'left';
    });
    // 꽃 장식
    [[150, 500], [250, 512], [390, 470], [70, 360], [400, 330]].forEach(function (f, i) {
      circ(f[0], f[1], 3.5, ['#f7a8c4', '#ffd94d', '#fff', '#c4a8f7', '#f28c8c'][i]); circ(f[0], f[1], 1.6, '#fff3b0');
    });
    // 가온이 (픽셀 곰)
    drawBear(ctx, t);
    // 파티클 / 떠오르는 글자
    particles = particles.filter(function (pt) { return pt.life > 0; });
    particles.forEach(function (pt) {
      pt.x += pt.vx; pt.y += pt.vy; pt.life--;
      if (pt.kind === 'water') px(pt.x, pt.y, 3, 6, 'rgba(90,180,245,.9)');
      else if (pt.kind === 'spark') px(pt.x, pt.y, 4, 4, '#ffd94d');
      else px(pt.x, pt.y, 4, 4, '#a9743f');
    });
    floats = floats.filter(function (f) { return f.life > 0; });
    floats.forEach(function (f) {
      f.y -= 0.55; f.life--;
      ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(f.txt, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.txt, f.x, f.y); ctx.textAlign = 'left';
    });
    // 밤 틴트 + 가로등
    var hour = new Date(t).getHours() + new Date(t).getMinutes() / 60;
    var night = hour < 6 || hour >= 19 ? 0.34 : hour < 7.5 || hour >= 17.5 ? 0.16 : 0;
    if (night) { ctx.fillStyle = 'rgba(18,28,70,' + night + ')'; ctx.fillRect(0, 0, SW, SH); }
    px(382, 286, 5, 44, '#5a4632'); circ(384, 280, 9, night ? '#ffe9a8' : '#fff8d6');
    if (night) { var g = ctx.createRadialGradient(384, 280, 4, 384, 280, 70); g.addColorStop(0, 'rgba(255,220,130,.5)'); g.addColorStop(1, 'rgba(255,220,130,0)'); ctx.fillStyle = g; ctx.fillRect(310, 206, 148, 148); }
    // 시계 HUD
    var d = new Date(t);
    var clock = seasonName(season) + ' ' + (d.getMonth() + 1) + '/' + d.getDate() + '  ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    ctx.font = '900 13px sans-serif';
    var cw = ctx.measureText(clock).width + 22;
    ctx.fillStyle = 'rgba(30,42,26,.72)'; ctx.beginPath(); ctx.roundRect(SW - cw - 10, 10, cw, 26, 13); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(clock, SW - cw + 1, 28);
  }
  function drawBear(ctx, t) {
    var moving = char.moving, bob = moving ? Math.abs(Math.sin(t / 110)) * 4 : Math.sin(t / 700) * 1.2;
    var x = char.x, y = char.y - bob, dir = char.dir;
    function px(dx, dy, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x + dx * dir - (dir < 0 ? w : 0)), Math.round(y + dy), w, h); }
    function circ(dx, dy, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + dx * dir, y + dy, r, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, char.y + 26, 20, 6, 0, 0, 7); ctx.fill();
    var step = moving ? Math.sin(t / 110) * 6 : 0;
    circ(-9 + step * 0.5, 22, 7, '#f4f4f4'); circ(9 - step * 0.5, 22, 7, '#f4f4f4'); // 발
    circ(0, 8, 17, '#ffffff');                                                       // 몸
    circ(-15, 4 + (moving ? -step * 0.4 : 0), 6.5, '#ffffff');                       // 팔
    var swing = Date.now() - char.actT < 420 ? Math.sin((Date.now() - char.actT) / 420 * Math.PI) * 14 : 0;
    circ(15, 4 + swing * 0.4, 6.5, '#ffffff');
    if (swing > 2) { ctx.font = '17px sans-serif'; ctx.fillText(tool === 'water' ? '💧' : tool === 'fert' ? '🐟' : tool === 'harvest' ? '🧺' : '🌱', x + 16 * dir - 8, y + 16 + swing); }
    circ(-12, -22, 7, '#ffffff'); circ(12, -22, 7, '#ffffff');                       // 귀
    circ(-12, -22, 3.4, '#f2c4ce'); circ(12, -22, 3.4, '#f2c4ce');
    circ(0, -12, 16, '#ffffff');                                                     // 머리
    ctx.fillStyle = '#e83a4e'; ctx.fillRect(x - 13, y - 1, 26, 7);                   // 목도리
    ctx.fillRect(x + 6 * dir - 3, y + 5, 7, 13);
    circ(6, -14, 2.4, '#22301c'); circ(-6, -14, 2.4, '#22301c');                     // 눈
    circ(0, -7, 5.5, '#f7ead8'); circ(0, -9, 2.6, '#22301c');                        // 주둥이·코
    circ(-11, -8, 3.4, 'rgba(247,168,196,.75)'); circ(11, -8, 3.4, 'rgba(247,168,196,.75)'); // 볼터치
  }
  function startScene(s, farm) {
    sceneSnap = s; sceneFarm = farm;
    var cv = body && body.querySelector('#gf-canvas');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;
    cancelAnimationFrame(rafId);
    cv.onclick = function (e) {
      var r = cv.getBoundingClientRect();
      var mx = (e.clientX - r.left) / r.width * SW, my = (e.clientY - r.top) / r.height * SH;
      sceneClick(mx, my);
    };
    (function loop() {
      if (!ov || tab !== 'field' || !document.body.contains(cv)) return;
      var dx = char.tx - char.x, dy = char.ty - char.y, dist = Math.hypot(dx, dy);
      char.moving = dist > 4;
      if (char.moving) {
        var sp = Math.min(dist, 3.4);
        char.x += dx / dist * sp; char.y += dy / dist * sp;
        if (Math.abs(dx) > 2) char.dir = dx > 0 ? 1 : -1;
      } else if (char.onArrive) {
        var fn = char.onArrive; char.onArrive = null; char.actT = Date.now(); fn();
        return; // 액션이 render()를 부르면 새 캔버스에서 루프 재시작
      }
      drawScene(ctx, now());
      rafId = requestAnimationFrame(loop);
    })();
  }
  function sceneClick(mx, my) {
    var farm = loadFarm(), plots = plotsOf(farm, view), t = now();
    for (var i = 0; i < plots.length; i++) {
      var q = plotPos(i);
      if (mx < q.x || mx > q.x + q.w || my < q.y || my > q.y + q.h) continue;
      var p = plots[i], cx = q.x + q.w / 2, cy = q.y + q.h + 16, idx = i, where = view;
      if (p.state !== 'growing') {
        sel = { where: where, idx: idx };
        walkThen(cx, cy, null); render();
        return;
      }
      if (t >= p.readyAt) {
        walkThen(cx, cy, function () { spawn(cx, q.y + 34, 'spark', 14); harvest(where, idx); });
      } else if (tool === 'water') {
        walkThen(cx, cy, function () { spawn(cx, q.y + 20, 'water', 16); water(where, idx); });
      } else if (tool === 'fert') {
        walkThen(cx, cy, function () { spawn(cx, q.y + 30, 'dirt', 12); fertilize(where, idx); });
      } else {
        walkThen(cx, cy, null);
        floatText(cx, q.y - 4, fmtLeft(p.readyAt - t), '#fff');
      }
      return;
    }
    if (Math.hypot(mx - 62, my - 452) < 58) { // 연못
      walkThen(112, 452, null); spawn(62, 440, 'water', 12);
      floatText(84, 404, '🎣 낚시는 휴가 메뉴에서!', '#dff2ff');
      return;
    }
    if (mx > 292 && mx < 416 && my > 38 && my < 152) { walkThen(354, 176, null); return; } // 집
    walkThen(Math.max(24, Math.min(SW - 24, mx)), Math.max(120, Math.min(SH - 30, my)), null);
  }
  function fieldHtml(s, farm, t) {
    var tools = [['seed', '🌱', '씨앗'], ['water', '💧', '물뿌리개'], ['fert', '🐟', '비료 ×' + farm.inventory.fert], ['harvest', '🧺', '수확']];
    var h = '<div class="gf-viewtoggle">' +
      '<button data-a="view:field"' + (view === 'field' ? ' class="on"' : '') + '>🌾 밭</button>' +
      '<button data-a="view:gh"' + (view === 'gh' ? ' class="on"' : '') + '>🏡 온실' + (farm.field.greenhouse.unlocked ? '' : ' 🔒') + '</button></div>';
    if (view === 'gh' && !farm.field.greenhouse.unlocked) {
      h += '<button class="gf-wide" data-a="greenhouse">🏡 온실 짓기 · ❄ ' + GREENHOUSE.snow + ' · 낚시 Lv.' + GREENHOUSE.lv + '</button>' +
        '<p class="gf-note">온실에서는 계절 상관없이 아무 작물이나 심을 수 있어요.</p>';
      return h;
    }
    h += '<div class="gf-stage"><canvas id="gf-canvas" width="' + SW + '" height="' + SH + '" aria-label="가온이 농장 장면. 밭 타일을 눌러 심고 수확해요"></canvas></div>' +
      '<div class="gf-tools">' + tools.map(function (x) {
        return '<button data-a="tool:' + x[0] + '"' + (tool === x[0] ? ' class="on"' : '') + '><i>' + x[1] + '</i>' + x[2] + '</button>';
      }).join('') + '</div>' +
      '<p class="gf-note">빈 밭을 누르면 씨앗을 골라요. 자라는 작물은 도구를 골라 누르고, 다 자란 작물은 그냥 누르면 가온이가 걸어가서 수확해요. 연못·집도 눌러 보세요.</p>';
    var next = null;
    EXPAND.forEach(function (e) { if (!next && farm.field.plots.length < e.plots) next = e; });
    if (next && view === 'field') h += '<button class="gf-wide sub" data-a="expand">🌾 밭 넓히기 ' + farm.field.plots.length + '→' + next.plots + '칸 · ❄ ' + next.snow + ' · Lv.' + next.lv + '</button>';
    return h + seedPickerHtml(farm);
  }
  function shopHtml(s, farm) {
    var season = seasonAt(now());
    var h = '<div class="gf-sec">🌱 씨앗 상점 <small>' + seasonName(season) + ' 제철 먼저</small></div><div class="gf-cards">';
    CROPS.filter(function (c) { return c.tier !== 'mutant'; })
      .sort(function (a, b) { return (a.season === season ? 0 : 1) - (b.season === season ? 0 : 1); })
      .forEach(function (c) {
        var off = c.season !== season;
        h += '<div class="gf-scard' + (c.tier === 'rare' ? ' rare' : '') + (off ? ' off' : '') + '"><span class="e">' + c.emoji + '</span><b>' + esc(c.name) + '</b>' +
          '<small>' + seasonName(c.season) + (off ? ' · 온실 전용' : '') + '<br>' + c.growMin + '분 · 팔면 ❄' + c.sell + ' · 보유 ' + (farm.inventory.seeds[c.id] || 0) + '</small>' +
          '<button class="gf-buy" data-a="seed:' + c.id + '"' + (s.snow >= c.seed ? '' : ' disabled') + '>❄ ' + c.seed + ' 사기</button></div>';
      });
    h += '</div><div class="gf-sec">🧺 수확한 작물 <small>팔거나 미끼로 바꿔요</small></div>';
    var owned = CROPS.filter(function (c) { return (farm.inventory.crops[c.id] || 0) > 0; });
    if (!owned.length) h += '<p class="gf-note">아직 수확한 작물이 없어요. 밭에서 키워 보세요.</p>';
    owned.forEach(function (c) {
      var n = farm.inventory.crops[c.id];
      h += '<div class="gf-item"><span class="e">' + c.emoji + '</span><div class="tx"><b>' + esc(c.name) + ' ×' + n + '</b><small>팔면 개당 ❄ ' + c.sell + '</small></div>' +
        '<button class="pri" data-a="sell:' + c.id + '">판매</button>' +
        '<button data-a="baitw:' + c.id + '"' + (n >= 3 ? '' : ' disabled') + '>3개→🪱×3</button>' +
        '<button data-a="baits:' + c.id + '"' + (n >= 5 ? '' : ' disabled') + '>5개→🦐×2</button></div>';
    });
    h += '<div class="gf-sec">🐟 생선 비료 <small>보유 ×' + farm.inventory.fert + '</small></div>' +
      '<p class="gf-note" style="margin-bottom:10px">물고기를 비료로 바꿔요. 비료를 주면 남은 시간 -30%, 변이 확률 2배, 가끔 수확량 +1이에요.</p>';
    var fishes = Object.keys(s.fish || {}).filter(function (id) { return (s.fish[id] || 0) > 0; });
    if (!fishes.length) h += '<p class="gf-note">가진 물고기가 없어요. 🎣 낚시하러 가요!</p>';
    fishes.forEach(function (id) {
      var f = fishData(id), give = f.junk || f.r === '일반' ? 1 : f.r === '희귀' ? 2 : 3;
      h += '<div class="gf-item"><span class="e">' + f.e + '</span><div class="tx"><b>' + esc(f.n) + ' ×' + s.fish[id] + '</b><small>' + esc(f.r) + (f.junk ? '' : ' · 팔면 ❄ ' + f.p) + '</small></div>' +
        '<button data-a="fertFish:' + id + '">비료 ×' + give + '</button></div>';
    });
    return h;
  }
  function brewHtml(s, farm, t) {
    var h = '<div class="gf-sec">🍯 양조 항아리</div><div class="gf-jars">';
    farm.brewery.slots.forEach(function (sl, i) {
      if (sl.state !== 'brewing') { h += '<div class="gf-jar idle"><span class="e">🍯</span><b>빈 항아리</b><small>아래에서 골라 양조해요</small></div>'; return; }
      var r = recipe(sl.recipeId), ready = t >= sl.endsAt;
      var pct = Math.min(100, Math.max(0, (t - sl.startedAt) / Math.max(1, sl.endsAt - sl.startedAt) * 100));
      h += '<div class="gf-jar"><span class="e">' + r.emoji + '</span><b>' + esc(r.name) + '</b>' +
        '<small data-timer="' + sl.endsAt + '">' + fmtLeft(sl.endsAt - t) + '</small>' +
        '<div class="gf-bar"><i style="width:' + pct.toFixed(0) + '%"></i></div>' +
        (ready ? '<button class="gf-collect" data-a="collect:' + i + '">✨ 받기</button>' : '') + '</div>';
    });
    h += '</div>';
    if (farm.brewery.slots.length < 2) h += '<button class="gf-wide sub" data-a="brewslot">🍯 항아리 늘리기 · ❄ ' + BREW_SLOT2.snow + ' · Lv.' + BREW_SLOT2.lv + '</button>';
    h += '<div class="gf-sec">📜 양조 레시피</div>';
    RECIPES.forEach(function (r) {
      var needTxt = Object.keys(r.need).map(function (id) {
        var c = crop(id); return c.emoji + ' ' + c.name + ' ' + (farm.inventory.crops[id] || 0) + '/' + r.need[id];
      }).join(' · ') + (r.fish ? ' · 🐟 물고기 1' : '');
      h += '<div class="gf-item"><span class="e">' + r.emoji + '</span><div class="tx"><b>' + esc(r.name) + '</b>' +
        '<small>' + needTxt + '<br>' + r.min + '분 · 팔면 ❄' + r.sell + ' · 먹으면 +' + r.xp + 'XP · Lv.' + r.lv + '</small></div>' +
        '<button class="pri" data-a="brew:' + r.id + '">양조</button></div>';
    });
    var owned = RECIPES.filter(function (r) { return (farm.inventory.brews[r.id] || 0) > 0; });
    if (owned.length) {
      h += '<div class="gf-sec">🎁 완성품</div>';
      owned.forEach(function (r) {
        h += '<div class="gf-item"><span class="e">' + r.emoji + '</span><div class="tx"><b>' + esc(r.name) + ' ×' + farm.inventory.brews[r.id] + '</b>' +
          '<small>팔면 ❄ ' + r.sell + ' · 먹으면 +' + r.xp + ' XP</small></div>' +
          '<button data-a="brewsell:' + r.id + '">판매</button><button class="pri" data-a="breweat:' + r.id + '">먹기</button></div>';
      });
    }
    return h;
  }

  function render() {
    if (!ov || !body) return;
    var s = snap(), farm = loadFarm(), t = now(), season = seasonAt(t);
    if (!s) {
      body.innerHTML = '<div class="gf-scroll"><p class="gf-err">농장은 최신 gaon-pet.js(농장 다리 포함)가 필요해요. gaon-pet.js 를 교체하고 강력 새로고침해 주세요.</p></div>';
      return;
    }
    var tabs = [['field', '🌾', '밭'], ['shop', '🛒', '상점'], ['brew', '🍯', '양조'], ['dex', '📖', '도감']];
    var h = '<div class="gf-scene ' + season + '"><span class="gf-sun"></span><span class="gf-cloud c1"></span><span class="gf-cloud c2"></span><span class="gf-hills"></span>' +
      '<div class="gf-scene-top"><div><div class="gf-title">🌾 가온이 농장</div><div class="gf-sub">' + seasonName(season) + ' · 수확 ' + (farm.stats.harvested || 0) + '회' + (farm.stats.mutants ? ' · ✨ 변이 ' + farm.stats.mutants + '회' : '') + '</div></div>' +
      '<button class="gf-x" data-a="close" aria-label="닫기">✕</button></div>' +
      '<div class="gf-res"><span>❄ 눈꽃 ' + s.snow + '</span><span>🐟 비료 ' + farm.inventory.fert + '</span><span>🎣 Lv.' + s.level + '</span></div></div>';
    h += '<div class="gf-scroll">';
    if (msg) h += '<div class="gf-toast">' + esc(msg) + '</div>';
    if (tab === 'field') h += fieldHtml(s, farm, t);
    else if (tab === 'shop') h += shopHtml(s, farm);
    else if (tab === 'brew') h += brewHtml(s, farm, t);
    else h += '<div class="gf-dexwrap"><div id="gf-dex"></div></div>' + (w.GaonFarmDex ? '' : '<p class="gf-note">gaon-farm-dex.js 를 gaon-farm.js 보다 먼저 불러오면 작물 도감이 여기 떠요.</p>');
    h += '</div><nav class="gf-nav">' + tabs.map(function (x) {
      return '<button data-a="tab:' + x[0] + '"' + (tab === x[0] ? ' class="on"' : '') + '><i>' + x[1] + '</i>' + x[2] + '</button>';
    }).join('') + '</nav>';
    body.innerHTML = h;
    if (tab === 'field') startScene(s, farm); else cancelAnimationFrame(rafId);
    dexCtl = null;
    if (tab === 'dex' && w.GaonFarmDex) {
      dexCtl = w.GaonFarmDex.mount(body.querySelector('#gf-dex'), {
        master: w.GaonFarmData,
        getFarm: function () { return loadFarm(); }
      });
    }
  }
  function onClick(e) {
    var el = e.target.closest ? e.target.closest('[data-a]') : null;
    if (!el) return;
    var a = el.getAttribute('data-a'), p = a.split(':');
    if (p[0] === 'close') close();
    else if (p[0] === 'tab') { tab = p[1]; sel = null; msg = ''; render(); }
    else if (p[0] === 'sel') { sel = { where: p[1], idx: +p[2] }; render(); }
    else if (p[0] === 'tool') { tool = p[1]; render(); }
    else if (p[0] === 'view') { view = p[1]; sel = null; render(); }
    else if (p[0] === 'plant' && sel) { var ps = sel, pq = plotPos(ps.idx), pc = p[1]; walkThen(pq.x + pq.w / 2, pq.y + pq.h + 16, function () { spawn(pq.x + pq.w / 2, pq.y + 34, 'dirt', 10); sel = ps; plant(ps.where, ps.idx, pc); }); }
    else if (p[0] === 'water') water(p[1], +p[2]);
    else if (p[0] === 'fert') fertilize(p[1], +p[2]);
    else if (p[0] === 'harvest') harvest(p[1], +p[2]);
    else if (p[0] === 'seed') buySeed(p[1]);
    else if (p[0] === 'sell') sellCrop(p[1]);
    else if (p[0] === 'baitw') cropToBait(p[1], 'worm');
    else if (p[0] === 'baits') cropToBait(p[1], 'shrimp');
    else if (p[0] === 'fertFish') fishToFert(p[1]);
    else if (p[0] === 'expand') expand();
    else if (p[0] === 'greenhouse') unlockGreenhouse();
    else if (p[0] === 'brewslot') addBrewSlot();
    else if (p[0] === 'brew') brew(p[1]);
    else if (p[0] === 'collect') collectBrew(+p[1]);
    else if (p[0] === 'brewsell') useBrew(p[1], 'sell');
    else if (p[0] === 'breweat') useBrew(p[1], 'eat');
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function open() {
    css();
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'gf-ov';
      ov.innerHTML = '<div class="gf-card" id="gf-body"></div>';
      ov.addEventListener('click', onClick);
      ov.addEventListener('pointerdown', function (e) { if (e.target === ov) close(); });
      document.body.appendChild(ov);
      document.addEventListener('keydown', onKey, true);
      body = ov.querySelector('#gf-body');
    }
    msg = ''; sel = null;
    render();
    clearInterval(tick); cancelAnimationFrame(rafId);
    tick = setInterval(function () {
      if (!ov) return;
      var t = now(), crossed = false;
      Array.prototype.forEach.call(body.querySelectorAll('[data-timer]'), function (el) {
        var end = +el.getAttribute('data-timer');
        el.textContent = fmtLeft(end - t);
        if (t >= end) crossed = true;
      });
      if (crossed) render(); // 수확/완성 버튼이 나타나게
    }, 1000);
  }
  function close() {
    if (!ov) return;
    clearInterval(tick);
    document.removeEventListener('keydown', onKey, true);
    ov.remove(); ov = null; body = null; dexCtl = null;
  }

  /* ───────── 메뉴 버튼 붙이기 (gaon-match.js 와 같은 방식) ───────── */
  function inject() {
    var hud = document.getElementById('ga-hud');
    if (!hud || hud.querySelector('.gf-open')) return;
    var b = document.createElement('button');
    b.className = 'gf-open'; b.textContent = '🌾 농장';
    b.addEventListener('click', open);
    var anchor = hud.querySelector('[data-p="fish"]');
    if (anchor) anchor.insertAdjacentElement('afterend', b); else hud.appendChild(b);
  }
  if (document.body) {
    new MutationObserver(inject).observe(document.body, { childList: true });
    inject();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      new MutationObserver(inject).observe(document.body, { childList: true });
      inject();
    });
  }

  w.GaonFarm = {
    open: open, close: close, onCatch: onCatch,
    data: w.GaonFarmData,
    getState: function () { return loadFarm(); }
  };
})(window);
