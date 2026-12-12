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

  /* ───────── 화면 (틀·버튼 값은 대전 화면 gaon-match.js 와 동일) ───────── */
  var ov = null, body = null, tab = 'field', sel = null, tick = 0, dexCtl = null;
  function css() {
    if (document.getElementById('gf-css')) return;
    var st = document.createElement('style'); st.id = 'gf-css';
    st.textContent =
      '#gf-ov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(15,25,40,.5);font:600 14px/1.45 Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif;animation:gfIn .16s ease-out}' +
      '@keyframes gfIn{from{opacity:0}to{opacity:1}}' +
      '#gf-ov .gf-card{box-sizing:border-box;width:min(440px,calc(100vw - 20px));max-height:calc(100vh - 20px);overflow:auto;padding:14px;border-radius:20px;background:#fff;color:#191f28;box-shadow:0 14px 40px rgba(0,0,0,.35)}' +
      '#gf-ov .gf-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}#gf-ov .gf-top b{font-size:16px;font-weight:800}' +
      '#gf-ov button{font:inherit;cursor:pointer;border:0}#gf-ov .gf-x{width:32px;height:32px;border-radius:50%;background:rgba(128,128,128,.15);color:inherit;font-size:15px}' +
      '#gf-ov .gf-games{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}#gf-ov .gf-games span{padding:6px 11px;border-radius:999px;background:rgba(128,128,128,.14);font-size:12px;opacity:.55}#gf-ov .gf-games span.on{background:#3182f6;color:#fff;opacity:1}#gf-ov .gf-games span[data-a]{cursor:pointer;opacity:1}' +
      '#gf-ov .gf-big{display:block;width:100%;padding:14px;margin:0 0 8px;border-radius:14px;background:#3182f6;color:#fff;font-weight:800;font-size:15px}#gf-ov .gf-big.sub{background:rgba(49,130,246,.12);color:#3182f6}#gf-ov .gf-big:disabled{opacity:.5}' +
      '#gf-ov .gf-note{margin:6px 0 0;font-size:12px;opacity:.6}#gf-ov .gf-err{margin:8px 0 0;padding:9px 12px;border-radius:10px;background:rgba(240,68,82,.12);color:#f04452;font-size:13px}' +
      '#gf-ov .gf-row{display:flex;gap:8px;justify-content:center;margin-top:10px}#gf-ov .gf-row button{padding:10px 16px;border-radius:12px;background:rgba(128,128,128,.16);color:inherit;font-weight:800}#gf-ov .gf-row button.pri{background:#3182f6;color:#fff}' +
      '#gf-ov .gf-msg{min-height:22px;margin:2px 0 8px;text-align:center;font-weight:800}' +
      '#gf-ov .gf-st{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}#gf-ov .gf-st span{padding:6px 10px;border-radius:999px;background:rgba(49,130,246,.1);font-size:12px;font-weight:800}' +
      '#gf-ov .gf-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}' +
      '#gf-ov .gf-plot{padding:10px 6px;border-radius:14px;background:rgba(128,128,128,.1);text-align:center}#gf-ov .gf-plot.ready{background:rgba(58,154,79,.16);outline:2px solid #3a9a4f}' +
      '#gf-ov .gf-plot .e{display:block;font-size:30px;line-height:1.25}#gf-ov .gf-plot b{display:block;font-size:13px}#gf-ov .gf-plot small{display:block;font-size:11px;opacity:.7;min-height:16px}' +
      '#gf-ov .gf-plot .bar{height:6px;border-radius:3px;background:rgba(128,128,128,.25);overflow:hidden;margin:5px 2px}#gf-ov .gf-plot .bar i{display:block;height:100%;background:#3a9a4f}' +
      '#gf-ov .gf-plot button{margin:2px;padding:7px 9px;border-radius:10px;background:rgba(49,130,246,.14);color:#3182f6;font-size:12px;font-weight:800}#gf-ov .gf-plot button.pri{background:#3182f6;color:#fff}' +
      '#gf-ov h4{margin:14px 0 6px;font-size:14px}' +
      '#gf-ov .gf-item{display:flex;align-items:center;gap:8px;padding:8px 10px;margin:0 0 6px;border-radius:12px;background:rgba(128,128,128,.08)}' +
      '#gf-ov .gf-item .e{font-size:22px}#gf-ov .gf-item .tx{flex:1;min-width:0}#gf-ov .gf-item b{display:block;font-size:13px}#gf-ov .gf-item small{font-size:11px;opacity:.7}' +
      '#gf-ov .gf-item button{padding:8px 10px;border-radius:10px;background:rgba(49,130,246,.14);color:#3182f6;font-size:12px;font-weight:800;white-space:nowrap}#gf-ov .gf-item button:disabled{opacity:.45;cursor:default}' +
      '@media(prefers-color-scheme:dark){#gf-ov .gf-card{background:#202027;color:#f2f4f6}#gf-ov .gf-big.sub{color:#8ebdff}#gf-ov .gf-plot button,#gf-ov .gf-item button{color:#8ebdff}}';
    document.head.appendChild(st);
  }

  function plotHtml(p, where, idx, t) {
    if (p.state !== 'growing') {
      return '<div class="gf-plot"><span class="e">🟫</span><b>빈 밭</b><small>&nbsp;</small>' +
        '<button data-a="sel:' + where + ':' + idx + '">🌱 심기</button></div>';
    }
    var c = crop(p.cropId) || { emoji: '🌱', name: p.cropId };
    var total = Math.max(1, p.readyAt - p.plantedAt), pct = Math.min(100, Math.max(0, (t - p.plantedAt) / total * 100));
    var ready = t >= p.readyAt;
    var stage = ready ? c.emoji : pct < 34 ? '🌱' : pct < 75 ? '🌿' : c.emoji;
    var h = '<div class="gf-plot' + (ready ? ' ready' : '') + '"><span class="e">' + stage + '</span><b>' + esc(c.name) + (p.fert ? ' 🐟' : '') + '</b>' +
      '<small data-timer="' + p.readyAt + '">' + fmtLeft(p.readyAt - t) + '</small>' +
      '<div class="bar"><i style="width:' + pct.toFixed(0) + '%"></i></div>';
    if (ready) h += '<button class="pri" data-a="harvest:' + where + ':' + idx + '">🧺 수확</button>';
    else {
      if (!(p.lastWateredAt > p.plantedAt)) h += '<button data-a="water:' + where + ':' + idx + '">💧 물</button>';
      if (!p.fert) h += '<button data-a="fert:' + where + ':' + idx + '">🐟 비료</button>';
    }
    return h + '</div>';
  }
  function seedPickerHtml(farm) {
    if (!sel) return '';
    var season = seasonAt(now());
    var list = CROPS.filter(function (c) { return c.tier !== 'mutant' && (sel.where === 'gh' || c.season === season); });
    var h = '<h4>🌱 ' + (sel.where === 'gh' ? '온실' : '밭') + '에 심을 씨앗</h4>';
    var any = false;
    list.forEach(function (c) {
      var n = farm.inventory.seeds[c.id] || 0;
      if (n > 0) any = true;
      h += '<div class="gf-item"><span class="e">' + c.emoji + '</span><div class="tx"><b>' + esc(c.name) + ' 씨앗 ×' + n + '</b>' +
        '<small>' + seasonName(c.season) + ' · ' + c.growMin + '분 · 팔면 ❄ ' + c.sell + '</small></div>' +
        '<button data-a="plant:' + c.id + '"' + (n > 0 ? '' : ' disabled') + '>심기</button></div>';
    });
    if (!any) h += '<p class="gf-note">씨앗이 없어요. 🌱 씨앗·교환 탭에서 사거나, 🎣 낚시로 씨앗을 주워 오세요.</p>';
    return h;
  }
  function fieldHtml(s, farm, t) {
    var h = '<div class="gf-grid">' + farm.field.plots.map(function (p, i) { return plotHtml(p, 'field', i, t); }).join('') + '</div>';
    var next = null;
    EXPAND.forEach(function (e) { if (!next && farm.field.plots.length < e.plots) next = e; });
    if (next) h += '<div class="gf-row"><button data-a="expand">🌾 밭 넓히기 ' + farm.field.plots.length + '→' + next.plots + '칸 · ❄ ' + next.snow + ' · Lv.' + next.lv + '</button></div>';
    h += '<h4>🏡 온실</h4>';
    if (farm.field.greenhouse.unlocked) {
      h += '<div class="gf-grid">' + farm.field.greenhouse.plots.map(function (p, i) { return plotHtml(p, 'gh', i, t); }).join('') + '</div>' +
        '<p class="gf-note">온실에서는 계절 상관없이 아무 작물이나 심을 수 있어요.</p>';
    } else {
      h += '<button class="gf-big sub" data-a="greenhouse">🏡 온실 짓기 · ❄ ' + GREENHOUSE.snow + ' · 낚시 Lv.' + GREENHOUSE.lv + ' (계절 무시 ' + GREENHOUSE.plots + '칸)</button>';
    }
    return h + seedPickerHtml(farm);
  }
  function shopHtml(s, farm) {
    var season = seasonAt(now()), h = '<h4>🌱 씨앗 사기 (' + seasonName(season) + ' 제철 + 온실용 전부)</h4>';
    CROPS.filter(function (c) { return c.tier !== 'mutant'; }).forEach(function (c) {
      var off = c.season !== season;
      h += '<div class="gf-item"><span class="e">' + c.emoji + '</span><div class="tx"><b>' + esc(c.name) + ' 씨앗 ×' + (farm.inventory.seeds[c.id] || 0) + '</b>' +
        '<small>' + seasonName(c.season) + (off ? ' (온실 전용)' : '') + ' · ' + c.growMin + '분 · 팔면 ❄ ' + c.sell + '</small></div>' +
        '<button data-a="seed:' + c.id + '"' + (s.snow >= c.seed ? '' : ' disabled') + '>❄ ' + c.seed + '</button></div>';
    });
    h += '<h4>🧺 수확한 작물</h4>';
    var owned = CROPS.filter(function (c) { return (farm.inventory.crops[c.id] || 0) > 0; });
    if (!owned.length) h += '<p class="gf-note">아직 수확한 작물이 없어요.</p>';
    owned.forEach(function (c) {
      var n = farm.inventory.crops[c.id];
      h += '<div class="gf-item"><span class="e">' + c.emoji + '</span><div class="tx"><b>' + esc(c.name) + ' ×' + n + '</b><small>팔면 개당 ❄ ' + c.sell + '</small></div>' +
        '<button data-a="sell:' + c.id + '">판매</button>' +
        '<button data-a="baitw:' + c.id + '"' + (n >= 3 ? '' : ' disabled') + '>3개→🪱×3</button>' +
        '<button data-a="baits:' + c.id + '"' + (n >= 5 ? '' : ' disabled') + '>5개→🦐×2</button></div>';
    });
    h += '<h4>🐟 물고기 → 생선 비료 (보유 비료 ×' + farm.inventory.fert + ')</h4>' +
      '<p class="gf-note">비료를 주면 남은 성장 시간 -30%, 변이 확률 2배, 가끔 수확량 +1이에요. 잡동사니도 비료가 돼요.</p>';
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
    var h = '<div class="gf-grid" style="grid-template-columns:repeat(2,1fr)">';
    farm.brewery.slots.forEach(function (sl, i) {
      if (sl.state !== 'brewing') { h += '<div class="gf-plot"><span class="e">🍯</span><b>빈 양조 칸</b><small>&nbsp;</small></div>'; return; }
      var r = recipe(sl.recipeId), ready = t >= sl.endsAt;
      var pct = Math.min(100, Math.max(0, (t - sl.startedAt) / Math.max(1, sl.endsAt - sl.startedAt) * 100));
      h += '<div class="gf-plot' + (ready ? ' ready' : '') + '"><span class="e">' + r.emoji + '</span><b>' + esc(r.name) + '</b>' +
        '<small data-timer="' + sl.endsAt + '">' + fmtLeft(sl.endsAt - t) + '</small>' +
        '<div class="bar"><i style="width:' + pct.toFixed(0) + '%"></i></div>' +
        (ready ? '<button class="pri" data-a="collect:' + i + '">받기</button>' : '') + '</div>';
    });
    h += '</div>';
    if (farm.brewery.slots.length < 2) h += '<div class="gf-row"><button data-a="brewslot">🍯 양조 칸 늘리기 · ❄ ' + BREW_SLOT2.snow + ' · Lv.' + BREW_SLOT2.lv + '</button></div>';
    h += '<h4>🍯 양조하기</h4>';
    RECIPES.forEach(function (r) {
      var needTxt = Object.keys(r.need).map(function (id) {
        var c = crop(id); return c.emoji + ' ' + c.name + ' ' + (farm.inventory.crops[id] || 0) + '/' + r.need[id];
      }).join(' · ') + (r.fish ? ' · 🐟 물고기 1' : '');
      h += '<div class="gf-item"><span class="e">' + r.emoji + '</span><div class="tx"><b>' + esc(r.name) + '</b>' +
        '<small>' + needTxt + ' · ' + r.min + '분 · 팔면 ❄ ' + r.sell + ' · 먹으면 +' + r.xp + ' XP · Lv.' + r.lv + '</small></div>' +
        '<button data-a="brew:' + r.id + '">양조</button></div>';
    });
    var owned = RECIPES.filter(function (r) { return (farm.inventory.brews[r.id] || 0) > 0; });
    if (owned.length) {
      h += '<h4>🎁 완성품</h4>';
      owned.forEach(function (r) {
        h += '<div class="gf-item"><span class="e">' + r.emoji + '</span><div class="tx"><b>' + esc(r.name) + ' ×' + farm.inventory.brews[r.id] + '</b>' +
          '<small>팔면 ❄ ' + r.sell + ' · 먹으면 +' + r.xp + ' XP</small></div>' +
          '<button data-a="brewsell:' + r.id + '">판매</button><button data-a="breweat:' + r.id + '">먹기</button></div>';
      });
    }
    return h;
  }

  function render() {
    if (!ov || !body) return;
    var s = snap(), farm = loadFarm(), t = now();
    if (!s) {
      body.innerHTML = '<p class="gf-err">농장은 최신 gaon-pet.js(농장 다리 포함)가 필요해요. gaon-pet.js 를 교체하고 강력 새로고침해 주세요.</p>';
      return;
    }
    var tabs = [['field', '🌾 밭'], ['shop', '🌱 씨앗·교환'], ['brew', '🍯 양조'], ['dex', '📖 도감']];
    var h = '<div class="gf-games">' + tabs.map(function (x) {
      return '<span data-a="tab:' + x[0] + '"' + (tab === x[0] ? ' class="on"' : '') + '>' + x[1] + '</span>';
    }).join('') + '</div>';
    h += '<div class="gf-st"><span>' + seasonName(seasonAt(t)) + '</span><span>❄ 눈꽃 ' + s.snow + '</span>' +
      '<span>🐟 비료 ' + farm.inventory.fert + '</span><span>🎣 Lv.' + s.level + '</span>' +
      '<span>🧺 수확 ' + (farm.stats.harvested || 0) + '회</span></div>';
    if (msg) h += '<div class="gf-msg">' + esc(msg) + '</div>';
    if (tab === 'field') h += fieldHtml(s, farm, t);
    else if (tab === 'shop') h += shopHtml(s, farm);
    else if (tab === 'brew') h += brewHtml(s, farm, t);
    else h += '<div id="gf-dex"></div>' + (w.GaonFarmDex ? '' : '<p class="gf-note">gaon-farm-dex.js 를 gaon-farm.js 보다 먼저 불러오면 작물 도감이 여기 떠요.</p>');
    body.innerHTML = h;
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
    else if (p[0] === 'plant' && sel) plant(sel.where, sel.idx, p[1]);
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
      ov.innerHTML = '<div class="gf-card"><div class="gf-top"><b>🌾 가온이 농장</b><button class="gf-x" data-a="close" aria-label="닫기">✕</button></div><div id="gf-body"></div></div>';
      ov.addEventListener('click', onClick);
      ov.addEventListener('pointerdown', function (e) { if (e.target === ov) close(); });
      document.body.appendChild(ov);
      document.addEventListener('keydown', onKey, true);
      body = ov.querySelector('#gf-body');
    }
    msg = ''; sel = null;
    render();
    clearInterval(tick);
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
