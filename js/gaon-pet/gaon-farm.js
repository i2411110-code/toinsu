/*! gaon-farm.js — 가온이 🌾 농장 (🎣 낚시 연동)
 * 불러오는 법 (gaon-pet.js 뒤, defer/async 없이):
 *   <script src="fish-100.js"></script>
 *   <script src="gaon-pet.js"></script>
 *   (작물 도감은 gaon-farm.js 안에 내장돼 있어요 — gaon-farm-dex.js 는 이제 안 불러와도 돼요)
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
  var EXPAND = [{ plots: 9, snow: 20, lv: 2 }]; // 배경 3x3이라 최대 9칸
  var GREENHOUSE = { snow: 50, lv: 5, plots: 9 };   // 온실: 계절 무시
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
    if (f.field.greenhouse.unlocked) while (f.field.greenhouse.plots.length < 9) f.field.greenhouse.plots.push({ state: 'empty' });
    f.brewery = f.brewery || { slots: [{ state: 'idle' }] };
    if (!Array.isArray(f.brewery.slots) || !f.brewery.slots.length) f.brewery.slots = [{ state: 'idle' }];
    f.inventory = f.inventory || {};
    ['seeds', 'crops', 'brews', 'dex'].forEach(function (k) { if (!f.inventory[k]) f.inventory[k] = {}; });
    if (typeof f.inventory.fert !== 'number') f.inventory.fert = 0;
    f.stats = f.stats || { planted: 0, harvested: 0, mutants: 0, brewed: 0 };
    if (f.field.plots.length > 9) { // 3x3 배경이라 최대 9칸, 넘친 작물은 소지품으로
      f.field.plots.slice(9).forEach(function (pl) { if (pl.state === 'growing' && pl.cropId) f.inventory.crops[pl.cropId] = (f.inventory.crops[pl.cropId] || 0) + 1; });
      f.field.plots = f.field.plots.slice(0, 9);
    }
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


  var QUESTS = [
    { id:'plant3', kind:'plant', goal:3, name:'씨앗 3개 심기', snow:6 },
    { id:'harvest3', kind:'harvest', goal:3, name:'작물 3개 수확하기', snow:8 },
    { id:'water2', kind:'water', goal:2, name:'물 2번 주기', fert:1 },
    { id:'fert1', kind:'fert', goal:1, name:'생선 비료 1번 주기', snow:5 },
    { id:'sell2', kind:'sell', goal:2, name:'작물 2개 판매하기', snow:6 },
    { id:'brew1', kind:'brew', goal:1, name:'양조 1번 완성하기', snow:10 },
    { id:'plant5', kind:'plant', goal:5, name:'씨앗 5개 심기', snow:10 },
    { id:'harvest5', kind:'harvest', goal:5, name:'작물 5개 수확하기', fert:2 }
  ];
  function questDay() { var d = new Date(now()); return d.getFullYear() + '-' + (d.getMonth()+1) + '-' + d.getDate(); }
  function ensureQuest(farm) {
    var day = questDay();
    if (!farm.quest || farm.quest.day !== day) {
      var seed = 0; for (var i=0;i<day.length;i++) seed = (seed*31 + day.charCodeAt(i)) >>> 0;
      var pool = QUESTS.slice(), list = [];
      for (var k=0;k<3;k++) { seed = (seed*1103515245 + 12345) >>> 0; list.push({ id: pool.splice(seed % pool.length,1)[0].id, prog:0, claimed:false }); }
      farm.quest = { day: day, list: list };
    }
    return farm.quest;
  }
  function questHit(farm, kind) {
    ensureQuest(farm).list.forEach(function (q) {
      var def = QUESTS.filter(function (x){return x.id===q.id;})[0];
      if (def && def.kind === kind && !q.claimed) q.prog = Math.min(def.goal, q.prog + 1);
    });
  }
  function claimQuest(id) {
    var b = bridge(), farm = loadFarm(), q = ensureQuest(farm).list.filter(function(x){return x.id===id;})[0];
    var def = QUESTS.filter(function(x){return x.id===id;})[0];
    if (!b || !q || !def || q.claimed || q.prog < def.goal) return;
    q.claimed = true;
    if (def.fert) farm.inventory.fert += def.fert;
    commit(farm);
    if (def.snow) b.gainSnow(def.snow);
    msg = '📋 퀘스트 완료! ' + (def.snow ? '❄ +' + def.snow : '🐟 비료 +' + def.fert); render();
  }
  function questHtml(farm) {
    var h = '<div class="gf-sec">📋 오늘의 농장 퀘스트</div>';
    ensureQuest(farm).list.forEach(function (q) {
      var def = QUESTS.filter(function(x){return x.id===q.id;})[0]; if (!def) return;
      var done = q.prog >= def.goal;
      h += '<div class="gf-item"><span class="e">' + (q.claimed ? '✅' : done ? '🎁' : '📋') + '</span><div class="tx"><b>' + def.name + '</b><small>' + q.prog + ' / ' + def.goal + ' · 보상 ' + (def.snow ? '❄ ' + def.snow : '🐟 비료 ' + def.fert) + '</small></div>' +
        (done && !q.claimed ? '<button data-a="quest:' + def.id + '">받기</button>' : '') + '</div>';
    });
    return h;
  }
  function plant(where, idx, cropId) {
    var b = bridge(), s = snap(), farm = loadFarm(), c = crop(cropId), p = plotsOf(farm, where)[idx];
    if (!b || !c || !p || p.state !== 'empty') return;
    if (where !== 'gh' && c.season !== seasonAt(now())) { msg = seasonName(c.season) + ' 작물이라 지금 밭에는 못 심어요. 온실에서는 돼요.'; return render(); }
    if ((farm.inventory.seeds[cropId] || 0) <= 0) { msg = c.name + ' 씨앗이 없어요.'; return render(); }
    farm.inventory.seeds[cropId]--;
    var t = now();
    plotsOf(farm, where)[idx] = { state: 'growing', cropId: cropId, plantedAt: t, readyAt: t + c.growMin * 60000, lastWateredAt: 0, fert: false };
    farm.stats.planted++; questHit(farm,'plant');
    char.actKind = 'plant'; char.actT = Date.now();
    commit(farm);
    msg = c.emoji + ' ' + c.name + ' 심었어요! ' + c.growMin + '분 뒤 수확해요.';
    render();
  }
  function water(where, idx) {
    var farm = loadFarm(), p = plotsOf(farm, where)[idx], t = now();
    if (!p || p.state !== 'growing' || t >= p.readyAt) return;
    if (p.lastWateredAt > p.plantedAt) { msg = '이미 물을 줬어요 💧'; return render(); }
    p.readyAt = t + Math.round((p.readyAt - t) * (1 - WATER_CUT));
    p.lastWateredAt = t; questHit(farm,'water');
    char.actKind = 'water'; char.actT = Date.now();
    commit(farm); msg = '💧 물 줬어요. 남은 시간이 줄었어요.'; render();
  }
  function fertilize(where, idx) {
    var farm = loadFarm(), p = plotsOf(farm, where)[idx], t = now();
    if (!p || p.state !== 'growing' || t >= p.readyAt) return;
    if (p.fert) { msg = '이미 비료를 줬어요 🐟'; return render(); }
    if (farm.inventory.fert <= 0) { msg = '생선 비료가 없어요. 잡은 물고기를 비료로 바꿔 보세요.'; return render(); }
    farm.inventory.fert--;
    char.actKind = 'fert'; char.actT = Date.now();
    p.fert = true; questHit(farm,'fert');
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
    farm.stats.harvested++; questHit(farm,'harvest');
    if (mut) farm.stats.mutants++;
    char.actKind = 'harvest'; char.actT = Date.now();
    char.pop = { id: got.id, emoji: got.emoji, until: Date.now() + 1700 };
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
    farm.inventory.crops[cropId]--; questHit(farm,'sell');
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
    farm.stats.brewed++; questHit(farm,'brew');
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
  var ov = null, body = null, tab = 'field', selectedPlot = null, tick = 0, dexCtl = null;
  function css() {
    if (document.getElementById('gf-css')) return;
    var st = document.createElement('style'); st.id = 'gf-css';
    st.textContent =
      '#gf-ov,#gf-ov *{-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}' +
      '#gf-ov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(10,18,32,.55);backdrop-filter:blur(3px);font:600 14px/1.45 Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif;animation:gfIn .18s ease-out}' +
      '@keyframes gfIn{from{opacity:0}to{opacity:1}}' +
      '#gf-ov .gf-card{box-sizing:border-box;width:min(548px,calc(100vw - 16px));height:min(760px,calc(100vh - 16px));display:flex;flex-direction:column;overflow:hidden;border-radius:26px;background:#f4f8ee;color:#22301c;box-shadow:0 24px 60px rgba(0,0,0,.45)}' +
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
      '#gf-ov .gf-note{margin:6px 2px 0;font-size:12.5px;font-weight:700;color:#40543a;opacity:1}' +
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
      '#gf-ov .gf-seed{color:#22301c;padding:12px 4px 10px;border-radius:16px;background:#f4f8ee;text-align:center;box-shadow:inset 0 0 0 2px #e2eed2}' +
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
      '#gf-ov .gf-brewicon{background-repeat:no-repeat}#gf-ov .gf-item .gf-brewicon{width:44px;height:44px}#gf-ov .gf-jar .gf-brewicon{width:72px;height:72px;margin:0 auto}' +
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
      '#gf-ov .gf-dexwrap{color:#22301c;background:#fff;border-radius:20px;padding:6px;box-shadow:0 8px 20px rgba(80,110,60,.12)}' +
      '@media(prefers-color-scheme:dark){#gf-ov .gf-card{background:#1d2618;color:#e8f2dd}#gf-ov .gf-sheet,#gf-ov .gf-scard,#gf-ov .gf-item,#gf-ov .gf-dexwrap{background:#2a3622}#gf-ov .gf-seed{background:#22301c;box-shadow:inset 0 0 0 2px #3a4d2e}#gf-ov .gf-seed.rare{background:#1e2c3a}#gf-ov .gf-item .e{background:#22301c}#gf-ov .gf-nav{background:rgba(29,38,24,.94)}#gf-ov .gf-dock{background:#2a3622;color:#e8f2dd}#gf-ov .gf-seed,#gf-ov .gf-dexwrap,#gf-ov .gf-item,#gf-ov .gf-scard,#gf-ov .gf-dexcard{color:#e8f2dd}#gf-ov .gf-dexcard{background:#2a3622}#gf-ov .gf-dexcard small{opacity:.85}#gf-ov .gf-note{color:#b9d3a4}#gf-ov .gf-nav button{color:#9db38e}#gf-ov .gf-nav button.on{background:#33482a;color:#cdeeb8}#gf-ov .gf-wide.sub{background:linear-gradient(180deg,#33482a,#2a3d22);color:#cdeeb8}}' +
      '#gf-ov .gf-stage{border-radius:22px;overflow:hidden;box-shadow:0 14px 34px rgba(60,90,40,.3),inset 0 0 0 3px rgba(255,255,255,.5)}' +
      '#gf-ov #gf-canvas{display:block;width:100%;height:auto;image-rendering:pixelated;touch-action:manipulation;cursor:pointer}' +
      '#gf-ov .gf-dock{flex:0 0 auto;padding:10px 12px;background:#fff;color:#22301c;border-top:2px solid #cfe3bd;box-shadow:0 -8px 20px rgba(60,90,40,.16)}' +
      '#gf-ov .gf-dock .gf-toast{margin:0 0 8px;padding:8px 12px;font-size:12.5px}' +
      '#gf-ov .gf-dock-head{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:900}#gf-ov .gf-dock-head b{flex:1}' +
      '#gf-ov .gf-dock-head button{padding:4px 10px;border-radius:999px;background:#eef3e6;color:#5a6e4e}' +
      '#gf-ov .gf-dock-btns{display:flex;gap:8px;margin-top:8px}' +
      '#gf-ov .gf-dock-btns button{flex:1;padding:12px;border-radius:999px;background:linear-gradient(180deg,#57b84c,#3d9440);color:#fff;font-weight:900}' +
      '#gf-ov .gf-dock-btns button:disabled{opacity:.45}' +
      '#gf-ov .gf-dock .gf-seeds{display:flex;overflow-x:auto;margin-top:8px}#gf-ov .gf-dock .gf-seed{flex:0 0 96px;padding:8px 4px}' +
      '#gf-ov .gf-viewtoggle{display:flex;gap:6px;margin:0 0 10px;padding:5px;border-radius:999px;background:rgba(90,120,70,.16)}' +
      '#gf-ov .gf-viewtoggle button{flex:1;padding:9px 0;border-radius:999px;font-weight:900;color:#5a6e4e}' +
      '#gf-ov .gf-viewtoggle button.on{background:#fff;color:#2f6b28;box-shadow:0 4px 12px rgba(60,90,40,.2)}' +
      '#gf-ov .gf-dexbar{height:10px;border-radius:5px;background:rgba(90,120,70,.2);overflow:hidden;margin:0 0 12px}' +
      '#gf-ov .gf-dexbar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#8be04e,#3fae4a);transition:width .5s}' +
      '#gf-ov .gf-dexgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}' +
      '#gf-ov .gf-dexcard{padding:16px 6px 12px;border-radius:20px;background:#fff;color:#22301c;text-align:center;box-shadow:0 8px 20px rgba(80,110,60,.14)}' +
      '#gf-ov .gf-dexcard.rare{box-shadow:0 8px 20px rgba(60,130,200,.22),inset 0 0 0 2px #7cc4f5}' +
      '#gf-ov .gf-dexcard.mutant{box-shadow:0 8px 20px rgba(200,120,40,.28),inset 0 0 0 2px #f5a623}' +
      '#gf-ov .gf-dexcard.off{opacity:.55;box-shadow:inset 0 0 0 2px rgba(128,128,128,.25)}' +
      '#gf-ov .gf-dexcard .e{display:block;font-size:38px;filter:drop-shadow(0 5px 5px rgba(0,0,0,.18))}' +
      '#gf-ov .gf-dexcard .e{position:relative;display:block;width:66px;height:44px;line-height:44px;margin:0 auto}' +
      '#gf-ov .gf-dexicon{position:absolute;inset:0;background-size:400% 600%;background-repeat:no-repeat}' +
      '#gf-ov .gf-cropicon{position:relative;display:inline-block;width:60px;height:40px;line-height:40px;text-align:center;font-size:30px}' +
      '#gf-ov .gf-cropicon i{position:absolute;inset:0;background-size:400% 600%;background-repeat:no-repeat}' +
      '#gf-ov .gf-item .gf-cropicon{width:54px;height:36px;line-height:36px;flex:none}' +
      '#gf-ov .gf-dexcard.off .e{filter:grayscale(1);opacity:.5}' +
      '#gf-ov .gf-dexcard b{display:block;font-size:13.5px;margin-top:3px}#gf-ov .gf-dexcard small{display:block;font-size:10.5px;opacity:.62;font-weight:700;margin-top:2px}' +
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
    var season = seasonAt(now()), gh = selectedPlot.where === 'gh', any = false;
    var h = '<div class="gf-seeds">';
    CROPS.filter(function (c) { return c.tier !== 'mutant' && (gh || c.season === season); }).forEach(function (c) {
      var n = farm.inventory.seeds[c.id] || 0;
      if (n > 0) any = true;
      h += '<button class="gf-seed' + (c.tier === 'rare' ? ' rare' : '') + '" data-a="plant:' + c.id + '"' + (n > 0 ? '' : ' disabled') + '>' +
        cropIconHtml(c) + '<b>' + esc(c.name) + '</b>' +
        '<small>' + c.growMin + '분 · ❄' + c.sell + '</small><span class="cnt">씨앗 ' + n + '</span></button>';
    });
    h += '</div>';
    if (!any) h += '<p class="gf-note">씨앗이 없어요. 🛒 상점에서 사거나, 🎣 낚시로 주워 오세요.</p>';
    return h;
  }
  function actionHtml(farm, t) {
    var p = selectedPlot && selectedPlot.where === view ? plotsOf(farm, view)[selectedPlot.idx] : null;
    if (fishReady) return '<div class="gf-dock-btns"><button data-a="fishgo">🎣 낚시하기</button><button data-a="fishcancel">취소</button></div>';
    if (!p) return '<p class="gf-note">밭 칸을 누르면 여기에서 심기·물주기·비료주기·수확을 할 수 있어요.</p>';
    var close = '<button data-a="deselect" aria-label="선택 해제">✕</button></div>';
    var title = (view === 'gh' ? '온실 ' : '밭 ') + (selectedPlot.idx + 1) + '번 칸';
    if (p.state !== 'growing') return '<div class="gf-dock-head"><b>🌱 ' + title + ' · 심을 씨앗 선택</b>' + close + seedPickerHtml(farm);
    var c = crop(p.cropId) || { name: p.cropId, emoji: '🌱' }, ready = t >= p.readyAt;
    var h = '<div class="gf-dock-head">' + cropIconHtml(c) + '<b>' + title + ' · ' + esc(c.name) + '<br>' +
      (ready ? '다 자랐어요!' : '<span data-timer="' + p.readyAt + '">' + fmtLeft(p.readyAt - t) + '</span>') + '</b>' + close;
    return h + '<div class="gf-dock-btns">' + (ready
      ? '<button data-a="act:harvest">🧺 수확하기</button>'
      : '<button data-a="act:water"' + (p.lastWateredAt > p.plantedAt ? ' disabled' : '') + '>💧 물주기</button>' +
        '<button data-a="act:fert"' + (p.fert || farm.inventory.fert <= 0 ? ' disabled' : '') + '>🐟 비료주기 ×' + farm.inventory.fert + '</button>') + '</div>';
  }
  /* ───────── 픽셀 농장 장면 (캔버스) ─────────
     스타듀밸리식 탑다운 장면: 잔디·집·연못·울타리·밭 타일 위를 가온이가 걸어다녀요.
     그림은 전부 코드로 그리는 오리지널 픽셀 아트예요(외부 이미지 없음). */
  var view = 'field', tool = 'seed', fishReady = false;
  var SW = 512, SH = 528;
  var char = { x: 400, y: 150, tx: 400, ty: 150, dir: 1, moving: false, onArrive: null, actT: 0, actKind: '', pop: null };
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
  function plotPos(i) {
    if (view === 'gh') {
      if (bgRec(now()).ok) return { x: 143 + (i % 3) * 83, y: 264 + Math.floor(i / 3) * 72, w: 59, h: 54 };
      return { x: 105 + (i % 3) * 113, y: 200 + Math.floor(i / 3) * 92, w: 100, h: 76 };
    }
    if (bgRec(now()).ok) return { x: 257 + (i % 3) * 62, y: 273 + Math.floor(i / 3) * 60, w: 44, h: 42 };
    return { x: 180 + (i % 3) * 86, y: 168 + Math.floor(i / 3) * 84, w: 78, h: 76 };
  }
  var ASSET = 'js/gaon-pet/gaon-assets/', assetImgs = {}, fxAnims = [];
  function bgRec(t) { var n = view === 'gh' ? 'bg_greenhouse.png' : 'bg_' + seasonAt(t) + '.png';
    if (assetImgs[n] && assetImgs[n].state === 'fail' && !assetImgs[n].retried) { assetImgs[n].retried = true; delete assetImgs[n]; }
    return loadAsset(n, false); }
  var BREW_ICON = { berry_jam: [0, 1], tomato_soup: [2, 1], corn_tea: [1, 2], pumpkin_pie: [2, 3], tangerine_cheong: [3, 2], apple_cider: [1, 1] };
  function brewIconHtml(r) {
    var rec = loadAsset('brew_sheet.png', true), cell = r ? BREW_ICON[r.id] : [0, 0];
    if (rec.ok && cell) return '<span class="e gf-brewicon" style="background-image:url(' + ASSET + 'brew_sheet.png);background-size:400% 400%;background-position:' + (cell[0] * 100 / 3) + '% ' + (cell[1] * 100 / 3) + '%"></span>';
    return '<span class="e">' + (r ? r.emoji : '🫙') + '</span>';
  }
  function drawFx(ctx) {
    var rec = loadAsset('farm_fx.png', true), t = Date.now();
    fxAnims = fxAnims.filter(function (a) { return t - a.t0 < 560; });
    if (!rec.ok) return;
    fxAnims.forEach(function (a) {
      var f = Math.min(3, Math.floor((t - a.t0) / 140)), cw = rec.img.width / 4, ch = rec.img.height / 4;
      ctx.drawImage(rec.img, f * cw, a.row * ch, cw, ch, a.x - 36, a.y - 58, 72, 72);
    });
  }
  function cropIconHtml(c) {
    return '<span class="e gf-cropicon">' + cropSpriteHtml(c, '') + '</span>';
  }
  function cropSpriteHtml(c, cls) {
    var i = CROPS.indexOf(c), rec = loadAsset('harvest_24.png', true);
    if (!rec.ok || i < 0) return c.emoji;
    return '<i class="' + cls + '" style="background-image:url(' + ASSET + 'harvest_24.png);background-position:' +
      ((i % 4) / 3 * 100) + '% ' + (Math.floor(i / 4) / 5 * 100) + '%"></i>';
  }
  function drawLoadingScene(ctx, t) {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, SH);
    g.addColorStop(0, '#a8dcf7'); g.addColorStop(0.55, '#cdeeb8'); g.addColorStop(1, '#8fce6e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SW, SH);
    ctx.font = '54px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🌾', SW / 2, SH / 2 - 14 + Math.sin(t / 320) * 5);
    ctx.font = '900 16px sans-serif'; ctx.fillStyle = '#2f6b28';
    ctx.fillText('농장 불러오는 중' + '.'.repeat(1 + Math.floor(t / 420) % 3), SW / 2, SH / 2 + 30);
    ctx.textAlign = 'left';
  }
  function floatText(x, y, txt, color) { floats.push({ x: x, y: y, txt: txt, color: color || '#fff', life: 70 }); }
  function loadAsset(name, keyWhite) {
    if (assetImgs[name]) { var r0 = assetImgs[name]; if (r0.state === 'pending' && Date.now() - r0.t0 > 4000) r0.state = 'fail'; return r0; }
    var rec = { img: null, ok: false, state: 'pending', t0: Date.now() };
    assetImgs[name] = rec;
    var im = new Image();
    im.onload = function () {
      rec.img = im;
      if (keyWhite) {
        try {
          var cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
          var cx = cv.getContext('2d'); cx.drawImage(im, 0, 0);
          var d = cx.getImageData(0, 0, cv.width, cv.height), a = d.data, W = cv.width, H = cv.height;
          var seen = new Uint8Array(W * H), stack = [];
          for (var x0 = 0; x0 < W; x0++) { stack.push(x0, x0 + (H - 1) * W); }
          for (var y0 = 0; y0 < H; y0++) { stack.push(y0 * W, W - 1 + y0 * W); }
          while (stack.length) {
            var idx = stack.pop(); if (seen[idx]) continue;
            var o = idx * 4, m = Math.min(a[o], a[o + 1], a[o + 2]);
            if (m <= 235) continue;
            seen[idx] = 1; a[o + 3] = 0;
            var px = idx % W, py = (idx / W) | 0;
            if (px > 0) stack.push(idx - 1); if (px < W - 1) stack.push(idx + 1);
            if (py > 0) stack.push(idx - W); if (py < H - 1) stack.push(idx + W);
          }
          cx.putImageData(d, 0, 0); rec.img = cv;
        } catch (e) { /* 원본 그대로 사용 */ }
      }
      rec.ok = true; rec.state = 'ok';
      if (name === 'harvest_24.png' && ov) render();
    };
    im.onerror = function () { rec.ok = false; rec.state = 'fail'; };
    im.src = ASSET + name;
    return rec;
  }
  function preloadAssets() {
    bgRec(now()); loadAsset('bg_greenhouse.png', false);
    ['gaon_char.png', 'gaon_action.png', 'harvest_24.png', 'crops_4x4.png',
     'crops_spring.png', 'crops_summer.png', 'crops_autumn.png', 'crops_winter.png', 'gaon_fish.png', 'gaon_walk.png', 'brew_sheet.png', 'farm_fx.png']
      .forEach(function (n) { loadAsset(n, true); });
  }
  function spawn(x, y, kind, n) {
    if ((n || 10) > 3) fxAnims.push({ x: x, y: y, row: kind === 'water' ? 0 : kind === 'heart' ? 2 : kind === 'dirt' ? 3 : 1, t0: Date.now() });
    for (var i = 0; i < (n || 10); i++) particles.push({
      x: x + (Math.random() - 0.5) * 50, y: y - 6, vx: (Math.random() - 0.5) * 1.6,
      vy: kind === 'water' ? 1.6 + Math.random() : -1 - Math.random() * 1.6,
      life: 34 + Math.random() * 22, kind: kind
    });
  }
  function walkThen(x, y, fn) {
    char.tx = x; char.ty = y; char.onArrive = fn || null;
    if (Math.abs(char.x - x) < 6 && Math.abs(char.y - y) < 6) { char.onArrive = null; if (fn) { char.actT = Date.now(); fn(); } }
  }
  function drawSelection(ctx) {
    if (!selectedPlot || selectedPlot.where !== view) return;
    var q = plotPos(selectedPlot.idx);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(q.x - 1, q.y - 1, q.w + 2, q.h + 2, 9); ctx.stroke();
  }
  var boxCache = {};
  function spriteBox(img, sx, sy, sw, sh) {
    var key = (img.src || 'cv') + '|' + sx + '|' + sy + '|' + sw + '|' + sh;
    if (boxCache[key]) return boxCache[key];
    var box = { x: sx, y: sy, w: sw, h: sh };
    try {
      var cv = document.createElement('canvas'); cv.width = sw; cv.height = sh;
      var cx2 = cv.getContext('2d'); cx2.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      var d = cx2.getImageData(0, 0, sw, sh).data, minX = sw, minY = sh, maxX = -1, maxY = -1;
      for (var yy = 0; yy < sh; yy++) for (var xx = 0; xx < sw; xx++) {
        if (d[(yy * sw + xx) * 4 + 3] > 12) { if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (yy < minY) minY = yy; if (yy > maxY) maxY = yy; }
      }
      if (maxX >= 0) box = { x: sx + minX, y: sy + minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    } catch (e) {}
    boxCache[key] = box; return box;
  }
  function drawAssetScene(ctx, t, bg) {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    var bs = Math.max(SW / bg.img.width, SH / bg.img.height), bw = bg.img.width * bs, bh = bg.img.height * bs;
    ctx.drawImage(bg.img, (SW - bw) / 2, (SH - bh) / 2, bw, bh);
    var farm = sceneFarm, plots = farm ? plotsOf(farm, view) : [];
    var sheet = loadAsset('crops_4x4.png', true);
    plots.forEach(function (p, idx) {
      var q = plotPos(idx), cx = q.x + q.w / 2;
      if (false) {
        ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.roundRect(q.x - 2, q.y + 3, q.w + 4, q.h, 8); ctx.fill();
        var soil = ctx.createLinearGradient(0, q.y, 0, q.y + q.h);
        soil.addColorStop(0, '#8a5a34'); soil.addColorStop(1, '#6e4525');
        ctx.fillStyle = soil; ctx.beginPath(); ctx.roundRect(q.x, q.y, q.w, q.h, 8); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        for (var fr = 0; fr < 3; fr++) ctx.fillRect(q.x + 5, q.y + 8 + fr * 11, q.w - 10, 4);
        ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(q.x, q.y, q.w, q.h, 8); ctx.stroke();
      }
      if (p.state !== 'growing') { // 빈 칸은 심을 수 있게 + 표시
        ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.font = '900 20px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('+', cx, q.y + q.h / 2 + 7); ctx.textAlign = 'left'; return;
      }
      var c = crop(p.cropId) || { emoji: '🌱', tier: 'normal' };
      var pct = Math.min(1, Math.max(0, (t - p.plantedAt) / Math.max(1, p.readyAt - p.plantedAt)));
      var ready = t >= p.readyAt;
      var stage = ready ? 3 : pct < 0.25 ? 0 : pct < 0.55 ? 1 : pct < 0.85 ? 2 : 3;
      if (p.lastWateredAt > p.plantedAt && !ready) {
        ctx.fillStyle = 'rgba(46,28,14,.42)';
        ctx.beginPath(); ctx.roundRect(q.x, q.y, q.w, q.h, 8); ctx.fill();
        ctx.fillStyle = 'rgba(140,200,250,.8)';
        for (var k = 0; k < 5; k++) ctx.fillRect(q.x + 6 + srand(idx * 9 + k) * (q.w - 12), q.y + 5 + srand(idx * 7 + k) * (q.h - 10), 2.4, 3.4);
      }
      var sway = Math.sin(t / 520 + idx * 1.7) * 1.6; // 이모지·도형 대체 그림 전용
      if (c.tier === 'mutant') {
        var gl = ctx.createRadialGradient(cx, q.y + q.h / 2, 2, cx, q.y + q.h / 2, 34);
        gl.addColorStop(0, 'rgba(255,217,77,.75)'); gl.addColorStop(1, 'rgba(255,217,77,0)');
        ctx.fillStyle = gl; ctx.fillRect(cx - 36, q.y - 20, 72, 72);
      }
      var cIdx = CROPS.indexOf(c), seasonSheet = loadAsset('crops_' + c.season + '.png', true);
      var sprite = seasonSheet.ok && cIdx >= 0
        ? { img: seasonSheet.img, row: cIdx % 6, rows: 6 }
        : null;
      if (sprite) {
        var sw = sprite.img.width / 4, sh = sprite.img.height / sprite.rows;
        var box = spriteBox(sprite.img, stage * sw, sprite.row * sh, sw, sh);
        var scale = Math.min(q.w * (view === 'gh' ? 1.02 : 0.98) / box.w, q.h * (view === 'gh' ? 1.12 : 1.18) / box.h), dw = box.w * scale, dh = box.h * scale;
        ctx.drawImage(sprite.img, box.x, box.y, box.w, box.h, cx - dw / 2, q.y + q.h - dh - 1, dw, dh);
      } else if (loadAsset('harvest_24.png', true).ok && cIdx >= 0) {
        var hv = loadAsset('harvest_24.png', true), hw = hv.img.width / 4, hh = hv.img.height / 6;
        var hbox = spriteBox(hv.img, (cIdx % 4) * hw, Math.floor(cIdx / 4) * hh, hw, hh);
        var hscale = Math.min(q.w * 0.98 / hbox.w, q.h * 1.12 / hbox.h) * (0.45 + stage * 0.18);
        ctx.drawImage(hv.img, hbox.x, hbox.y, hbox.w, hbox.h, cx - hbox.w * hscale / 2, q.y + q.h - hbox.h * hscale - 1, hbox.w * hscale, hbox.h * hscale);
      } else {
        for (var li = 0; li < 3 + stage * 2; li++) {
          var ang = (li / (3 + stage * 2)) * Math.PI - Math.PI;
          ctx.fillStyle = li % 2 ? '#57b84c' : '#3d9440';
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(ang) * (6 + stage * 6) + sway, q.y + q.h - 8 - Math.sin(-ang) * (6 + stage * 9),
            5 + stage * 2.6, 3.4 + stage * 1.8, 0, 0, 7);
          ctx.fill();
        }
        if (stage >= 2) {
          ctx.font = (17 + stage * 7) + 'px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(c.emoji, cx + sway, q.y + q.h - 12 - stage * 4);
          ctx.textAlign = 'left';
        }
      }
      ctx.font = '900 9px sans-serif'; ctx.textAlign = 'center';
      var label = ready ? '✨ 수확!' : fmtLeft(p.readyAt - t).replace(' 남음', '');
      var tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = ready ? '#f5a623' : 'rgba(24,34,20,.62)'; ctx.beginPath(); ctx.roundRect(cx - tw / 2, q.y - 12, tw, 11, 5.5); ctx.fill();
      ctx.fillStyle = ready ? '#5b3a00' : '#fff'; ctx.fillText(label, cx, q.y - 3.5);
      if (ready && Math.random() < 0.07) spawn(cx, q.y + 16, 'spark', 1);
      ctx.textAlign = 'left';
    });
    if (view === 'field' && plots.length < 9) { // 아직 안 넓힌 배경 칸은 잠금 표시
      for (var li = plots.length; li < 9; li++) {
        var lq = plotPos(li);
        ctx.fillStyle = 'rgba(20,26,20,.38)'; ctx.beginPath(); ctx.roundRect(lq.x, lq.y, lq.w, lq.h, 8); ctx.fill();
        ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('🔒', lq.x + lq.w / 2, lq.y + lq.h / 2 + 6); ctx.textAlign = 'left';
      }
    }
    if (view === 'gh' && !loadAsset('bg_greenhouse.png', false).ok) { // 온실 칸 위에 유리 지붕 느낌 오버레이
      ctx.fillStyle = 'rgba(180,230,255,.20)'; ctx.beginPath(); ctx.roundRect(212, 258, 168, 118, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(212, 258, 168, 118, 12); ctx.stroke();
      ctx.lineWidth = 1.5;
      for (var gi = 1; gi < 3; gi++) { ctx.beginPath(); ctx.moveTo(212 + gi * 56, 258); ctx.lineTo(212 + gi * 56, 376); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(212, 317); ctx.lineTo(380, 317); ctx.stroke();
      ctx.fillStyle = 'rgba(30,42,26,.74)'; ctx.beginPath(); ctx.roundRect(212, 232, 74, 22, 11); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🏡 온실', 249, 247); ctx.textAlign = 'left';
    }
    drawSelection(ctx);
    drawCharSprite(ctx, t);
    drawFx(ctx);
    particles = particles.filter(function (pt) { return pt.life > 0; });
    particles.forEach(function (pt) {
      pt.x += pt.vx; pt.y += pt.vy; pt.life--;
      ctx.fillStyle = pt.kind === 'water' ? 'rgba(90,180,245,.92)' : pt.kind === 'spark' ? '#ffd94d' : '#a9743f';
      ctx.fillRect(pt.x, pt.y, 3.5, pt.kind === 'water' ? 6.5 : 3.5);
    });
    floats = floats.filter(function (f) { return f.life > 0; });
    floats.forEach(function (f) {
      f.y -= 0.55; f.life--;
      ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(f.txt, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.txt, f.x, f.y); ctx.textAlign = 'left';
    });
    var hour = new Date(t).getHours() + new Date(t).getMinutes() / 60;
    var night = hour < 6 || hour >= 19 ? 0.34 : hour < 7.5 || hour >= 17.5 ? 0.16 : 0;
    if (night) { ctx.fillStyle = 'rgba(16,26,68,' + night + ')'; ctx.fillRect(0, 0, SW, SH); }
    var d = new Date(t);
    var clock = seasonName(seasonAt(t)) + ' ' + (d.getMonth() + 1) + '/' + d.getDate() + '  ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    ctx.font = '900 13px sans-serif';
    var cw = ctx.measureText(clock).width + 24;
    ctx.fillStyle = 'rgba(30,42,26,.74)'; ctx.beginPath(); ctx.roundRect(SW - cw - 10, 10, cw, 27, 13.5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(clock, SW - cw + 2, 28.5);
  }
  function drawCharSprite(ctx, t) {
    var elapsed = Date.now() - char.actT;
    var action = loadAsset('gaon_action.png', true);
    var fishSheet = loadAsset('gaon_fish.png', true);
    var useFish = fishSheet.ok && char.actKind === 'fish' && elapsed < 1750;
    var useAction = action.ok && ((char.actKind === 'plant' && elapsed < 950) || (char.actKind === 'harvest' && elapsed < 1700) || (char.actKind === 'fish' && elapsed >= 1750 && elapsed < 2350));
    var walkSheet = loadAsset('gaon_walk.png', true);
    var useWalk = walkSheet.ok && char.moving && !useAction && !useFish && !(char.actKind === 'water' && elapsed < 600);
    var rec = useFish ? fishSheet : useAction ? action : useWalk ? walkSheet : loadAsset('gaon_char.png', true);
    if (!rec.ok) { drawBear(ctx, t);
    drawFx(ctx); }
    else {
      var frame = useFish
        ? (elapsed < 350 ? 0 : elapsed < 700 ? 1 : elapsed < 1050 ? 2 : 3)
        : useAction
        ? (char.actKind === 'plant' ? (Math.floor(elapsed / 240) % 2) : char.actKind === 'fish' ? 3 : (elapsed < 420 ? 2 : 3))
        : (char.actKind === 'water' && elapsed < 600 ? 3 : useWalk ? Math.floor(t / 150) % 4 : char.moving ? 2 : 0);
      var iw = rec.img.width / 4, ih = rec.img.height;
      var bob = char.moving && !useAction ? Math.abs(Math.sin(t / 130)) * 2.2 : Math.sin(t / 720) * 1.1;
      ctx.fillStyle = 'rgba(0,0,0,.24)';
      ctx.beginPath(); ctx.ellipse(char.x, char.y + 24, 17, 5, 0, 0, 7); ctx.fill();
      ctx.save();
      if (char.moving && !useAction && !useFish) { ctx.translate(char.x, char.y + 24); ctx.rotate(Math.sin(t / 130) * 0.045); ctx.translate(-char.x, -(char.y + 24)); }
      if (char.dir < 0 && (useWalk || frame !== 3) && !useAction && !useFish) { ctx.translate(char.x * 2, 0); ctx.scale(-1, 1); }
      if (useFish) ctx.drawImage(rec.img, frame * iw, ih * 0.18, iw, ih * 0.64, char.x - 36, char.y - 52, 72, 72);
      else if (useWalk) ctx.drawImage(rec.img, frame * iw, 0, iw, ih, char.x - 24, char.y - 40 - bob, 48, 64);
      else ctx.drawImage(rec.img, frame * iw, ih * (useAction ? 0.36 : 0.335), iw, ih * (useAction ? 0.3 : 0.335),
        char.x - 24, char.y - 40 - bob, 48, 64);
      ctx.restore();
      if (!useAction && elapsed < 500 && char.actKind === 'fert') {
        ctx.font = '17px sans-serif';
        ctx.fillText('🐟', char.x + 18 * char.dir - 8, char.y - 6);
      }
    }
    if (char.pop && Date.now() < char.pop.until) {
      var left = char.pop.until - Date.now(), popY = char.y - 62 - Math.sin(Math.min(1, (1700 - left) / 420) * Math.PI) * 9;
      var popScale = left > 1450 ? 0.6 + (1700 - left) / 250 * 0.4 : 1;
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.beginPath(); ctx.arc(char.x, popY, 21 * popScale, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5; ctx.stroke();
      var hv = loadAsset('harvest_24.png', true), hIdx = CROPS.findIndex(function (x) { return x.id === char.pop.id; });
      if (hv.ok && hIdx >= 0) {
        var hw = hv.img.width / 4, hh = hv.img.height / 6, ps = 40 * popScale, ph = ps * hh / hw;
        ctx.drawImage(hv.img, (hIdx % 4) * hw + hw * 0.02, Math.floor(hIdx / 4) * hh + hh * 0.02,
          hw * 0.96, hh * 0.96, char.x - ps / 2, popY - ph / 2, ps, ph);
      } else {
        ctx.font = Math.round(26 * popScale) + 'px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(char.pop.emoji, char.x, popY + 9 * popScale); ctx.textAlign = 'left';
      }
    }
    if (char.actKind === 'fish' && elapsed < 1400 && !loadAsset('gaon_fish.png', true).ok) { // 시트 없을 때 코드 모션
      var fp = Math.min(1, elapsed / 620), swing = Math.sin(fp * Math.PI);
      var hx = char.x - 14, hy = char.y - 12 - swing * 16;
      var tipX = hx - 46 - fp * 22, tipY = hy - 34 + fp * 30;
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hx + 8, hy + 8); ctx.lineTo(tipX, tipY); ctx.stroke();
      if (fp > 0.55) {
        var bp = (fp - 0.55) / 0.45, bx = tipX - bp * 52, by = tipY + bp * bp * 58;
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo((tipX + bx) / 2, Math.min(tipY, by) - 14, bx, by); ctx.stroke();
        ctx.fillStyle = '#e83a4e'; ctx.beginPath(); ctx.arc(bx, by, 3.4, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by - 2.4, 2, 0, 7); ctx.fill();
      }
    }
  }
  function srand(seed) { var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function drawScene(ctx, t) {
    ctx.setTransform(2, 0, 0, 2, 0, 0); // 내부 해상도 2배 (선명한 픽셀)
    var season = seasonAt(t), P = PAL[season], farm = sceneFarm;
    function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
    function circ(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    function ell(x, y, rx, ry, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }
    function shade(c, f) { // #rrggbb 밝기 조절
      var n = parseInt(c.slice(1), 16), r = Math.min(255, (n >> 16) * f), g = Math.min(255, (n >> 8 & 255) * f), b = Math.min(255, (n & 255) * f);
      return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
    }
    /* 하늘 */
    var sky = ctx.createLinearGradient(0, 0, 0, 110);
    sky.addColorStop(0, shade(P.sky, 0.82)); sky.addColorStop(1, shade(P.sky, 1.18));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, SW, 110);
    var sunG = ctx.createRadialGradient(54, 36, 4, 54, 36, 52);
    sunG.addColorStop(0, 'rgba(255,244,180,.95)'); sunG.addColorStop(0.35, 'rgba(255,217,77,.55)'); sunG.addColorStop(1, 'rgba(255,217,77,0)');
    ctx.fillStyle = sunG; ctx.fillRect(0, 0, 130, 100);
    circ(54, 36, 15, '#ffd94d'); circ(54, 36, 11, '#ffe98a');
    [[150, 26, 1], [300, 16, 0.75], [392, 46, 0.6]].forEach(function (c, i) {
      var cx = ((c[0] + t / (110 + i * 50)) % (SW + 160)) - 80, s = c[2];
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ell(cx, c[1], 30 * s, 11 * s, 'rgba(255,255,255,.92)');
      circ(cx - 14 * s, c[1] - 5 * s, 11 * s, 'rgba(255,255,255,.92)');
      circ(cx + 12 * s, c[1] - 7 * s, 13 * s, 'rgba(255,255,255,.92)');
      ell(cx + 2 * s, c[1] + 5 * s, 26 * s, 7 * s, 'rgba(220,235,250,.8)');
    });
    // 먼 산 + 언덕 (겹겹이)
    ctx.fillStyle = shade(P.tree, 1.25); ctx.beginPath();
    ctx.moveTo(0, 104); ctx.lineTo(70, 58); ctx.lineTo(140, 104); ctx.lineTo(220, 66); ctx.lineTo(300, 104); ctx.lineTo(370, 62); ctx.lineTo(SW, 104); ctx.closePath(); ctx.fill();
    if (season === 'winter') { ctx.fillStyle = '#fff'; [[70, 58], [220, 66], [370, 62]].forEach(function (m) { ctx.beginPath(); ctx.moveTo(m[0] - 13, m[1] + 13); ctx.lineTo(m[0], m[1]); ctx.lineTo(m[0] + 13, m[1] + 13); ctx.lineTo(m[0] + 4, m[1] + 9); ctx.lineTo(m[0], m[1] + 14); ctx.lineTo(m[0] - 5, m[1] + 9); ctx.closePath(); ctx.fill(); }); }
    ell(52, 116, 170, 44, shade(P.tree, 1.08)); ell(392, 120, 180, 48, P.tree);
    /* 잔디: 체커 + 풀잎 질감 */
    for (var gy = 92; gy < SH; gy += 24) for (var gx = 0; gx < SW; gx += 24)
      px(gx, gy, 24, 24, ((gx + gy) / 24) % 2 ? P.grass1 : P.grass2);
    for (var i = 0; i < 260; i++) {
      var bx = srand(i * 3 + 1) * SW, by = 98 + srand(i * 3 + 2) * (SH - 104), bh = 4 + srand(i * 3 + 3) * 5;
      px(bx, by - bh, 1.8, bh, shade(P.grass2, season === 'winter' ? 0.94 : 0.8));
      px(bx + 3, by - bh * 0.7, 1.8, bh * 0.7, shade(P.grass1, season === 'winter' ? 1 : 1.12));
    }
    /* 흙길 + 징검돌 */
    var pathC = season === 'winter' ? '#dfeaf6' : '#dcbd84';
    px(328, 148, 38, SH - 148, pathC); px(112, 138, 292, 24, pathC);
    for (i = 0; i < 22; i++) {
      var onV = i < 14;
      ell(onV ? 338 + srand(i) * 20 : 124 + srand(i) * 268, onV ? 162 + i * 26 : 144 + srand(i + 40) * 12,
        6 + srand(i + 80) * 5, 3.5 + srand(i + 90) * 2.5, season === 'winter' ? '#c4d6ea' : '#c8a468');
    }
    /* 연못 */
    ell(64, 456, 66, 54, shade('#2e7fb8', 0.9));
    var pond = ctx.createRadialGradient(48, 438, 8, 64, 456, 70);
    pond.addColorStop(0, '#7cccf7'); pond.addColorStop(1, '#2e8fd0');
    ctx.fillStyle = pond; ctx.beginPath(); ctx.ellipse(64, 456, 62, 50, 0, 0, 7); ctx.fill();
    ell(40, 470, 13, 6, '#4da34e'); ell(92, 440, 10, 5, '#57b84c'); circ(40, 468, 3.4, '#f7a8c4');
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.8;
    var rip = (t / 1100) % 1;
    ctx.beginPath(); ctx.ellipse(64, 456, 7 + rip * 30, 4 + rip * 18, 0, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(64, 456, 4 + ((rip + 0.5) % 1) * 22, 3 + ((rip + 0.5) % 1) * 13, 0, 0, 7); ctx.stroke();
    if ((t / 2800) % 1 < 0.2) { ctx.font = '21px sans-serif'; ctx.fillText('🐟', 46, 450 - Math.sin((t / 2800 % 1) / 0.2 * Math.PI) * 26); }
    // 갈대
    [[8, 414], [16, 420], [114, 418], [122, 426]].forEach(function (r, j) {
      for (var k = 0; k < 4; k++) { px(r[0] + k * 3, r[1] - 22 - k * 3, 2, 24 + k * 3, '#4da34e'); }
      px(r[0] + 4, r[1] - 34, 4, 11, '#8a5a34');
    });
    /* 집 (그림자·지붕 기와·굴뚝 연기·창문) */
    ell(356, 154, 62, 10, 'rgba(0,0,0,.18)');
    px(302, 78, 104, 72, '#f2e3c8');
    for (i = 0; i < 5; i++) px(302, 92 + i * 13, 104, 2, 'rgba(180,150,110,.35)');
    px(302, 78, 104, 7, '#e0cba4'); px(302, 143, 104, 7, '#cbb086');
    ctx.fillStyle = '#a83e30'; ctx.beginPath(); ctx.moveTo(290, 82); ctx.lineTo(354, 36); ctx.lineTo(418, 82); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2;
    for (i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(354 - i * 13.5, 82 - i * 9.5); ctx.lineTo(354 + i * 13.5, 82 - i * 9.5); ctx.stroke(); }
    px(346, 32, 16, 6, '#8a3328');
    if (season === 'winter') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(292, 80); ctx.lineTo(354, 37); ctx.lineTo(416, 80); ctx.stroke(); }
    px(388, 42, 15, 28, '#9a8a7a'); px(386, 40, 19, 6, '#7a6a5c');
    for (i = 0; i < 3; i++) {
      var sp = ((t / 1600) + i / 3) % 1;
      circ(396 + Math.sin(sp * 6 + i) * 5, 36 - sp * 30, 4 + sp * 7, 'rgba(255,255,255,' + (0.55 * (1 - sp)) + ')');
    }
    var hourNow = new Date(t).getHours();
    var winC = (hourNow < 7 || hourNow >= 18) ? '#ffd94d' : '#bfe8ff';
    [[312, 94], [376, 94]].forEach(function (wn) {
      px(wn[0] - 2, wn[1] - 2, 24, 24, '#8a5a34'); px(wn[0], wn[1], 20, 20, winC);
      px(wn[0] + 9, wn[1], 2.5, 20, '#fff'); px(wn[0], wn[1] + 9, 20, 2.5, '#fff');
      px(wn[0] - 3, wn[1] + 22, 26, 4, '#a9743f');
      circ(wn[0] + 4, wn[1] + 21, 3, '#e83a4e'); circ(wn[0] + 11, wn[1] + 20, 3, '#f7a8c4'); circ(wn[0] + 17, wn[1] + 21, 3, '#ffd94d');
    });
    px(338, 102, 32, 48, '#6b4527'); px(342, 106, 24, 20, '#7c5230'); px(342, 130, 24, 16, '#7c5230');
    circ(364, 128, 3.2, '#ffd94d'); px(334, 148, 40, 5, '#b8a888');
    /* 나무 (겹겹 잎 + 그림자) */
    function tree(x, y, s) {
      ell(x + 4 * s, y + 28 * s, 26 * s, 7 * s, 'rgba(0,0,0,.16)');
      px(x - 4.5 * s, y, 9 * s, 28 * s, '#6b4527'); px(x - 4.5 * s, y, 3.5 * s, 28 * s, '#8a5a34');
      px(x - 14 * s, y - 8 * s, 12 * s, 5 * s, '#6b4527'); px(x + 3 * s, y - 14 * s, 12 * s, 5 * s, '#6b4527');
      var blobs = [[0, -26, 24], [-17, -12, 16], [17, -12, 16], [-9, -34, 16], [10, -36, 15], [0, -14, 19]];
      blobs.forEach(function (b, j) { circ(x + b[0] * s, y + b[1] * s, b[2] * s, j % 2 ? P.tree2 : P.tree); });
      blobs.forEach(function (b) { circ(x + (b[0] - 5) * s, y + (b[1] - 6) * s, b[2] * 0.42 * s, shade(P.tree2, 1.18)); });
      if (season === 'winter') { ell(x, y - 44 * s, 17 * s, 7 * s, '#fff'); ell(x - 14 * s, y - 24 * s, 11 * s, 5 * s, 'rgba(255,255,255,.9)'); }
      if (season === 'spring') for (var j = 0; j < 7; j++) circ(x + (srand(j + x) - 0.5) * 44 * s, y - (14 + srand(j + y) * 30) * s, 3 * s, '#f7c4d8');
      if (season === 'autumn') for (j = 0; j < 6; j++) circ(x + (srand(j + x) - 0.5) * 42 * s, y - (12 + srand(j + y) * 30) * s, 3.2 * s, j % 2 ? '#e83a2e' : '#ffd94d');
      if (season === 'summer') for (j = 0; j < 5; j++) circ(x + (srand(j + x) - 0.5) * 40 * s, y - (12 + srand(j + y) * 28) * s, 3 * s, '#e83a4e');
    }
    tree(38, 152, 1); tree(100, 122, 0.78); tree(410, 214, 0.88); tree(34, 304, 0.82); tree(414, 452, 0.95);
    /* 허수아비 */
    ell(100, 244, 20, 5, 'rgba(0,0,0,.16)');
    px(97, 198, 6, 46, '#6b4527'); px(76, 210, 46, 6, '#6b4527');
    px(86, 202, 28, 30, '#5b8fd9'); px(86, 202, 28, 6, '#4a7ab8');
    px(78, 212, 10, 14, '#e8c86a'); px(112, 212, 10, 14, '#e8c86a');
    circ(100, 190, 12, '#f2d492'); circ(96, 188, 1.8, '#22301c'); circ(104, 188, 1.8, '#22301c');
    ctx.strokeStyle = '#b84a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(100, 193, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ell(100, 180, 20, 5, '#d9a441'); px(88, 164, 24, 16, '#e8b93a'); px(88, 176, 24, 5, '#b84a3a');
    /* 울타리 */
    var plots = farm ? plotsOf(farm, view) : [];
    var rows = Math.max(1, Math.ceil(plots.length / 3));
    var fx = 108, fy = 158, fw = 288, fh = rows * 84 + 14;
    function fenceRun(x0, y0, x1, y1) {
      ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, y0 - 2); ctx.lineTo(x1, y1 - 2); ctx.stroke();
      var n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 36);
      for (var j = 0; j <= n; j++) {
        var fx2 = x0 + (x1 - x0) * j / n, fy2 = y0 + (y1 - y0) * j / n;
        px(fx2 - 3.5, fy2 - 11, 7, 22, '#a9743f'); px(fx2 - 3.5, fy2 - 11, 7, 4, '#c98a4e');
        if (season === 'winter') px(fx2 - 4, fy2 - 14, 8, 4, '#fff');
      }
    }
    fenceRun(fx - 4, fy - 2, fx + fw + 4, fy - 2);
    fenceRun(fx - 4, fy + fh + 4, fx + fw + 4, fy + fh + 4);
    fenceRun(fx - 4, fy - 2, fx - 4, fy + fh + 4);
    fenceRun(fx + fw + 4, fy - 2, fx + fw + 4, fy + fh + 4);
    if (view === 'gh') {
      ctx.fillStyle = 'rgba(180,230,255,.26)'; ctx.fillRect(fx - 10, fy - 38, fw + 20, fh + 50);
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.strokeRect(fx - 10, fy - 38, fw + 20, fh + 50);
      ctx.lineWidth = 2;
      for (i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(fx - 10 + i * (fw + 20) / 4, fy - 38); ctx.lineTo(fx - 10 + i * (fw + 20) / 4, fy + fh + 12); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(fx - 10, fy + fh / 2); ctx.lineTo(fx + fw + 10, fy + fh / 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.moveTo(fx + 30, fy + fh + 8); ctx.lineTo(fx + 110, fy - 34); ctx.lineTo(fx + 150, fy - 34); ctx.lineTo(fx + 70, fy + fh + 8); ctx.closePath(); ctx.fill();
    }
    /* 밭 타일 + 작물 */
    plots.forEach(function (p, idx) {
      var q = plotPos(idx);
      px(q.x - 2, q.y + 3, q.w + 4, q.h, 'rgba(0,0,0,.18)');
      var soil = ctx.createLinearGradient(0, q.y, 0, q.y + q.h);
      soil.addColorStop(0, shade(P.soil, 1.12)); soil.addColorStop(1, shade(P.soil2, 0.92));
      ctx.fillStyle = soil; ctx.beginPath(); ctx.roundRect(q.x, q.y, q.w, q.h, 9); ctx.fill();
      for (var r = 0; r < 4; r++) {
        px(q.x + 7, q.y + 13 + r * 16, q.w - 14, 8, shade(P.soil2, 0.88));
        px(q.x + 7, q.y + 13 + r * 16, q.w - 14, 2.5, shade(P.soil, 1.25));
      }
      for (var k = 0; k < 14; k++) circ(q.x + 6 + srand(idx * 20 + k) * (q.w - 12), q.y + 6 + srand(idx * 30 + k) * (q.h - 12), 1.6, shade(P.soil, 1.3));
      if (season === 'winter' && p.state !== 'growing') { ell(q.x + 18, q.y + 12, 16, 5, 'rgba(255,255,255,.85)'); ell(q.x + q.w - 16, q.y + q.h - 10, 13, 4, 'rgba(255,255,255,.7)'); }
      if (p.state !== 'growing') {
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = '900 24px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('+', q.x + q.w / 2, q.y + q.h / 2 + 9);
        ctx.textAlign = 'left'; return;
      }
      var c = crop(p.cropId) || { emoji: '🌱', name: p.cropId };
      var pct = Math.min(1, Math.max(0, (t - p.plantedAt) / Math.max(1, p.readyAt - p.plantedAt)));
      var ready = t >= p.readyAt, cx = q.x + q.w / 2, base = q.y + q.h - 12;
      var sway = Math.sin(t / 520 + idx * 1.7) * 2.2;
      ell(cx, base + 4, 20 + pct * 10, 5, 'rgba(0,0,0,.2)');
      // 잎 무더기 (단계별)
      var leafN = pct < 0.2 ? 3 : pct < 0.55 ? 6 : 9;
      for (var li = 0; li < leafN; li++) {
        var ang = (li / leafN) * Math.PI - Math.PI, lx = cx + Math.cos(ang) * (8 + pct * 17) + sway * pct;
        var ly = base - 8 - Math.sin(-ang) * (10 + pct * 26) - (li % 3) * 4;
        ell(lx, ly, 6 + pct * 7, 4 + pct * 4.5, li % 2 ? '#57b84c' : '#3d9440');
        ell(lx - 2, ly - 2, 3 + pct * 3.5, 2 + pct * 2, '#7ed957');
      }
      px(cx - 2 + sway * pct, base - 12 - pct * 30, 4.5, 12 + pct * 30, '#35853a');
      if (pct > 0.4) {
        var col = CROP_COLOR[p.cropId] || '#e83a4e', n = ready ? 6 : 3, rr = ready ? 9 : 5.5;
        [[-16, -34], [15, -42], [0, -54], [-10, -20], [17, -22], [2, -30]].slice(0, n).forEach(function (o) {
          var fxp = cx + o[0] * (0.55 + pct * 0.55) + sway, fyp = base + o[1] * (0.55 + pct * 0.55);
          circ(fxp, fyp + 1.5, rr, shade(col, 0.72));
          circ(fxp, fyp, rr, col);
          circ(fxp - rr * 0.32, fyp - rr * 0.35, rr * 0.34, 'rgba(255,255,255,.75)');
          px(fxp - 1, fyp - rr - 3, 2.5, 4, '#35853a');
        });
      }
      if (ready) {
        ctx.font = '900 13.5px sans-serif'; ctx.textAlign = 'center';
        var bob = Math.sin(t / 230 + idx) * 3, label2 = '✨ 수확!';
        var bw = ctx.measureText(label2).width + 18;
        ctx.fillStyle = '#f5a623'; ctx.beginPath(); ctx.roundRect(cx - bw / 2, q.y + 3 + bob, bw, 21, 10.5); ctx.fill();
        ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.roundRect(cx - bw / 2, q.y + 3 + bob, bw, 11, 5.5); ctx.fill();
        ctx.fillStyle = '#5b3a00'; ctx.fillText(label2, cx, q.y + 18 + bob);
        ctx.strokeStyle = 'rgba(255,217,77,.9)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(q.x + 1.5, q.y + 1.5, q.w - 3, q.h - 3, 9); ctx.stroke();
        if (Math.random() < 0.07) spawn(cx, q.y + 34, 'spark', 1);
      } else {
        ctx.font = '800 10.5px sans-serif'; ctx.textAlign = 'center';
        var label = fmtLeft(p.readyAt - t).replace(' 남음', '');
        var tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(24,34,20,.62)'; ctx.beginPath(); ctx.roundRect(cx - tw / 2, q.y + 4, tw, 17, 8.5); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(label, cx, q.y + 16.5);
        px(q.x + 8, q.y + q.h - 9, q.w - 16, 5, 'rgba(0,0,0,.38)');
        var barG = ctx.createLinearGradient(q.x, 0, q.x + q.w, 0);
        barG.addColorStop(0, '#8be04e'); barG.addColorStop(1, '#3fae4a');
        ctx.fillStyle = barG; ctx.beginPath(); ctx.roundRect(q.x + 8, q.y + q.h - 9, Math.max(5, (q.w - 16) * pct), 5, 2.5); ctx.fill();
      }
      ctx.textAlign = 'left';
    });
    /* 꽃·돌 장식 */
    for (i = 0; i < 26; i++) {
      var fx3 = srand(i * 7 + 5) * SW, fy3 = 130 + srand(i * 7 + 6) * (SH - 140);
      if (fx3 > 100 && fx3 < 404 && fy3 > 150 && fy3 < 150 + rows * 84 + 24) continue;
      circ(fx3, fy3, 3, ['#f7a8c4', '#ffd94d', '#ffffff', '#c4a8f7'][i % 4]);
      circ(fx3, fy3, 1.4, '#fff3b0');
    }
    drawSelection(ctx);
    drawBear(ctx, t);
    particles = particles.filter(function (pt) { return pt.life > 0; });
    particles.forEach(function (pt) {
      pt.x += pt.vx; pt.y += pt.vy; pt.life--;
      if (pt.kind === 'water') px(pt.x, pt.y, 3, 7, 'rgba(90,180,245,.92)');
      else if (pt.kind === 'spark') { px(pt.x, pt.y, 4.5, 4.5, '#ffd94d'); px(pt.x + 1, pt.y - 2, 2.5, 8, 'rgba(255,217,77,.7)'); }
      else px(pt.x, pt.y, 4.5, 4.5, '#a9743f');
    });
    floats = floats.filter(function (f) { return f.life > 0; });
    floats.forEach(function (f) {
      f.y -= 0.55; f.life--;
      ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(f.txt, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.txt, f.x, f.y); ctx.textAlign = 'left';
    });
    /* 밤 + 가로등 + 비네트 */
    var hour = new Date(t).getHours() + new Date(t).getMinutes() / 60;
    var night = hour < 6 || hour >= 19 ? 0.36 : hour < 7.5 || hour >= 17.5 ? 0.17 : 0;
    px(380, 288, 6, 46, '#4a3a2a'); px(374, 276, 18, 5, '#4a3a2a');
    circ(383, 284, 8, night ? '#ffe9a8' : '#fff8d6');
    if (night) {
      ctx.fillStyle = 'rgba(16,26,68,' + night + ')'; ctx.fillRect(0, 0, SW, SH);
      var g = ctx.createRadialGradient(383, 284, 4, 383, 284, 78);
      g.addColorStop(0, 'rgba(255,220,130,.55)'); g.addColorStop(1, 'rgba(255,220,130,0)');
      ctx.fillStyle = g; ctx.fillRect(300, 200, 132, 168);
      circ(383, 284, 6, '#fff3c4');
      for (i = 0; i < 26; i++) px(srand(i * 13) * SW, srand(i * 17) * 84, 2, 2, 'rgba(255,255,255,.85)');
    }
    var vg = ctx.createRadialGradient(SW / 2, SH / 2, SH * 0.42, SW / 2, SH / 2, SH * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,30,16,.22)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, SW, SH);
    /* 시계 HUD */
    var d = new Date(t);
    var clock = seasonName(season) + ' ' + (d.getMonth() + 1) + '/' + d.getDate() + '  ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    ctx.font = '900 13px sans-serif';
    var cw = ctx.measureText(clock).width + 24;
    ctx.fillStyle = 'rgba(30,42,26,.74)'; ctx.beginPath(); ctx.roundRect(SW - cw - 10, 10, cw, 27, 13.5); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(clock, SW - cw + 2, 28.5);
  }
  function drawBear(ctx, t) {
    var moving = char.moving, bob = moving ? Math.abs(Math.sin(t / 105)) * 4.5 : Math.sin(t / 720) * 1.3;
    var x = char.x, y = char.y - bob, dir = char.dir;
    function circ(dx, dy, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + dx * dir, y + dy, r, 0, 7); ctx.fill(); }
    function ell(dx, dy, rx, ry, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x + dx * dir, y + dy, rx, ry, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,.24)'; ctx.beginPath(); ctx.ellipse(x, char.y + 27, 21, 6, 0, 0, 7); ctx.fill();
    var step = moving ? Math.sin(t / 105) * 7 : 0;
    ell(-9 + step * 0.55, 23, 8, 5.5, '#e8e8e8'); ell(9 - step * 0.55, 23, 8, 5.5, '#e8e8e8'); // 발
    ell(0, 9, 18, 16, '#ffffff');                                                              // 몸
    ell(0, 13, 11, 10, '#f7ead8');                                                             // 배
    ctx.fillStyle = '#4a7ab8'; ctx.fillRect(x - 12, y + 8, 24, 13);                            // 멜빵바지
    ctx.fillStyle = '#3a68a0'; ctx.fillRect(x - 12, y + 17, 24, 4);
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(x - 9, y + 10, 4, 4); ctx.fillRect(x + 5, y + 10, 4, 4);
    circ(-16, 3 + (moving ? -step * 0.45 : 0), 7, '#ffffff');                                  // 왼팔
    var swing = Date.now() - char.actT < 440 ? Math.sin((Date.now() - char.actT) / 440 * Math.PI) * 15 : 0;
    circ(16, 3 + swing * 0.45, 7, '#ffffff');                                                  // 오른팔
    if (swing > 2) { ctx.font = '18px sans-serif'; ctx.fillText(char.actKind === 'water' ? '💧' : char.actKind === 'fert' ? '🐟' : char.actKind === 'harvest' ? '🧺' : '🌱', x + 17 * dir - 9, y + 18 + swing); }
    circ(-13, -24, 7.5, '#ffffff'); circ(13, -24, 7.5, '#ffffff');                             // 귀
    circ(-13, -24, 3.8, '#f2c4ce'); circ(13, -24, 3.8, '#f2c4ce');
    circ(0, -13, 17, '#ffffff');                                                               // 머리
    ell(0, -26, 19, 5, '#e8b93a');                                                             // 밀짚모자 챙
    ctx.fillStyle = '#f2c84e'; ctx.beginPath(); ctx.ellipse(x, y - 29, 12, 8, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e83a4e'; ctx.fillRect(x - 12, y - 29, 24, 4.5);                           // 모자 띠
    circ(6.5, -15, 2.6, '#22301c'); circ(-6.5, -15, 2.6, '#22301c');                           // 눈
    circ(7.4, -16, 0.9, '#fff'); circ(-5.6, -16, 0.9, '#fff');
    ell(0, -8, 6, 4.6, '#f7ead8'); ell(0, -10, 3, 2.2, '#22301c');                             // 주둥이
    ctx.strokeStyle = '#8a6a52'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y - 7, 3.4, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    circ(-12, -9, 3.8, 'rgba(247,168,196,.8)'); circ(12, -9, 3.8, 'rgba(247,168,196,.8)');     // 볼터치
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
        if (!document.body.contains(cv)) return; // render()가 새 캔버스로 교체했으면 그쪽 루프가 이어감
      }
      try {
        var bg = bgRec(now());
        if (bg.ok) drawAssetScene(ctx, now(), bg);
        else if (bg.state === 'pending') drawLoadingScene(ctx, now());
        else drawScene(ctx, now());
      } catch (e) { try { drawCharSprite(ctx, now()); } catch (e2) {} }
      rafId = requestAnimationFrame(loop);
    })();
  }
  function enterGreenhouse() { view = 'gh'; selectedPlot = null; fishReady = false;
    char.x = 256; char.y = 238; char.tx = 256; char.ty = 238; char.onArrive = null; char.moving = false; render(); }
  function sceneClick(mx, my) {
    var wasFish = fishReady; fishReady = false;
    var farm = loadFarm(), plots = plotsOf(farm, view), t = now();
    for (var i = 0; i < plots.length; i++) {
      var q = plotPos(i);
      if (mx < q.x - 10 || mx > q.x + q.w + 10 || my < q.y - 10 || my > q.y + q.h + 10) continue;
      selectedPlot = { where: view, idx: i };
      walkThen(q.x + q.w / 2, q.y + q.h + 16, null); render();
      return;
    }
    if (selectedPlot || wasFish) { selectedPlot = null; render(); }
    var asset = bgRec(t).ok;
    if (asset && view === 'field' && plots.length < 9) { // 잠긴 배경 칸 클릭 안내
      for (var li = plots.length; li < 9; li++) {
        var lq = plotPos(li);
        if (mx < lq.x || mx > lq.x + lq.w || my < lq.y || my > lq.y + lq.h) continue;
        var nx = null;
        EXPAND.forEach(function (e) { if (!nx && plots.length < e.plots) nx = e; });
        walkThen(lq.x + lq.w / 2, lq.y + lq.h + 16, null);
        if (nx) floatText(lq.x + lq.w / 2, lq.y - 6, '🔒 밭 넓히기 ❄' + nx.snow + ' · Lv.' + nx.lv, '#fff');
        return;
      }
    }
    if (asset && view === 'field' && mx > 33 && mx < 152 && my > 82 && my < 212) { // 온실
      walkThen(86, 218, function () {
        if (farm.field.greenhouse.unlocked) enterGreenhouse();
        else floatText(86, 196, '🏡 온실은 Lv.5에 지을 수 있어요', '#fff');
      });
      return;
    }
    if (asset && view === 'field' && mx > 448 && my > 62 && my < 132) { // 양조 오크통
      walkThen(465, 140, function () { tab = 'brew'; selectedPlot = null; render(); });
      return;
    }
    if (view === 'field' && Math.hypot(mx - (asset ? 120 : 62), my - (asset ? 455 : 452)) < 95) { // 연못 부두 → 낚시
      fishReady = true; selectedPlot = null; render();
      walkThen(asset ? 188 : 112, asset ? 468 : 452, function () { render(); });
      return;
    }
    if (false) {
      walkThen(asset ? 188 : 112, asset ? 468 : 452, function () {
        char.actKind = 'fish'; char.actT = Date.now(); char.dir = -1;
        spawn(asset ? 120 : 62, asset ? 462 : 440, 'water', 14);
        floatText(char.x, char.y - 58, '🎣 낚시 시작!', '#dff2ff');
        render();
        setTimeout(function () { spawn(asset ? 120 : 62, asset ? 462 : 440, 'water', 16); floatText(char.x, char.y - 66, '🐟 잡았다!', '#dff2ff'); render(); }, 1800);
        setTimeout(function () { close(); if (w.GaonPet && w.GaonPet.playFishing) w.GaonPet.playFishing(); }, 2400);
      });
      return;
    }
    if (mx > (asset ? 186 : 292) && mx < (asset ? 348 : 416) && my > (asset ? 66 : 38) && my < (asset ? 196 : 152)) {
      walkThen(asset ? 276 : 354, asset ? 206 : 176, null); return;
    } // 집
    walkThen(Math.max(24, Math.min(SW - 24, mx)), Math.max(120, Math.min(SH - 30, my)), null);
  }
  function fieldHtml(s, farm, t) {
    var h = '<div class="gf-viewtoggle">' +
      '<button data-a="view:field"' + (view === 'field' ? ' class="on"' : '') + '>🌾 밭</button>' +
      '<button data-a="view:gh"' + (view === 'gh' ? ' class="on"' : '') + '>🏡 온실' + (farm.field.greenhouse.unlocked ? '' : ' 🔒') + '</button></div>';
    if (view === 'gh' && !farm.field.greenhouse.unlocked) {
      h += '<button class="gf-wide" data-a="greenhouse">🏡 온실 짓기 · ❄ ' + GREENHOUSE.snow + ' · 낚시 Lv.' + GREENHOUSE.lv + '</button>' +
        '<p class="gf-note">온실에서는 계절 상관없이 아무 작물이나 심을 수 있어요.</p>';
      return h;
    }
    h += '<div class="gf-stage"><canvas id="gf-canvas" width="' + (SW * 2) + '" height="' + (SH * 2) + '" aria-label="가온이 농장 장면. 밭 타일을 눌러 심고 수확해요"></canvas></div>' +
      '<p class="gf-note">연못·집도 눌러 보세요.</p>';
    var next = null;
    EXPAND.forEach(function (e) { if (!next && farm.field.plots.length < e.plots) next = e; });
    if (next && view === 'field') h += '<button class="gf-wide sub" data-a="expand">🌾 밭 넓히기 ' + farm.field.plots.length + '→' + next.plots + '칸 · ❄ ' + next.snow + ' · Lv.' + next.lv + '</button>';
    return h;
  }
  function shopHtml(s, farm) {
    var season = seasonAt(now());
    var h = questHtml(farm) + '<div class="gf-sec">🌱 씨앗 상점 <small>' + seasonName(season) + ' 제철 먼저</small></div><div class="gf-cards">';
    CROPS.filter(function (c) { return c.tier !== 'mutant'; })
      .sort(function (a, b) { return (a.season === season ? 0 : 1) - (b.season === season ? 0 : 1); })
      .forEach(function (c) {
        var off = c.season !== season;
        h += '<div class="gf-scard' + (c.tier === 'rare' ? ' rare' : '') + (off ? ' off' : '') + '">' + cropIconHtml(c) + '<b>' + esc(c.name) + '</b>' +
          '<small>' + seasonName(c.season) + (off ? ' · 온실 전용' : '') + '<br>' + c.growMin + '분 · 팔면 ❄' + c.sell + ' · 보유 ' + (farm.inventory.seeds[c.id] || 0) + '</small>' +
          '<button class="gf-buy" data-a="seed:' + c.id + '"' + (s.snow >= c.seed ? '' : ' disabled') + '>❄ ' + c.seed + ' 사기</button></div>';
      });
    h += '</div><div class="gf-sec">🧺 수확한 작물 <small>팔거나 미끼로 바꿔요</small></div>';
    var owned = CROPS.filter(function (c) { return (farm.inventory.crops[c.id] || 0) > 0; });
    if (!owned.length) h += '<p class="gf-note">아직 수확한 작물이 없어요. 밭에서 키워 보세요.</p>';
    owned.forEach(function (c) {
      var n = farm.inventory.crops[c.id];
      h += '<div class="gf-item">' + cropIconHtml(c) + '<div class="tx"><b>' + esc(c.name) + ' ×' + n + '</b><small>팔면 개당 ❄ ' + c.sell + '</small></div>' +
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
      if (sl.state !== 'brewing') { h += '<div class="gf-jar idle">' + brewIconHtml(null) + '<b>빈 항아리</b><small>아래에서 골라 양조해요</small></div>'; return; }
      var r = recipe(sl.recipeId), ready = t >= sl.endsAt;
      var pct = Math.min(100, Math.max(0, (t - sl.startedAt) / Math.max(1, sl.endsAt - sl.startedAt) * 100));
      h += '<div class="gf-jar">' + brewIconHtml(r) + '<b>' + esc(r.name) + '</b>' +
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
      h += '<div class="gf-item">' + brewIconHtml(r) + '<div class="tx"><b>' + esc(r.name) + '</b>' +
        '<small>' + needTxt + '<br>' + r.min + '분 · 팔면 ❄' + r.sell + ' · 먹으면 +' + r.xp + 'XP · Lv.' + r.lv + '</small></div>' +
        '<button class="pri" data-a="brew:' + r.id + '">양조</button></div>';
    });
    var owned = RECIPES.filter(function (r) { return (farm.inventory.brews[r.id] || 0) > 0; });
    if (owned.length) {
      h += '<div class="gf-sec">🎁 완성품</div>';
      owned.forEach(function (r) {
        h += '<div class="gf-item">' + brewIconHtml(r) + '<div class="tx"><b>' + esc(r.name) + ' ×' + farm.inventory.brews[r.id] + '</b>' +
          '<small>팔면 ❄ ' + r.sell + ' · 먹으면 +' + r.xp + ' XP</small></div>' +
          '<button data-a="brewsell:' + r.id + '">판매</button><button class="pri" data-a="breweat:' + r.id + '">먹기</button></div>';
      });
    }
    return h;
  }


  var dexSeason = null;
  function dexHtml(farm) {
    var dex = farm.inventory.dex || {};
    if (!dexSeason) dexSeason = seasonAt(now());
    var total = CROPS.length, n = CROPS.filter(function (c) { return dex[c.id]; }).length;
    var pct = Math.round(n / total * 100);
    var h = '<div class="gf-sec">📖 작물 도감 <small>' + n + ' / ' + total + ' · ' + pct + '%</small></div>' +
      '<div class="gf-dexbar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="gf-viewtoggle">' + SEASONS.map(function (S) {
        var list = CROPS.filter(function (c) { return c.season === S.id; });
        var got = list.filter(function (c) { return dex[c.id]; }).length;
        return '<button data-a="dexseason:' + S.id + '"' + (dexSeason === S.id ? ' class="on"' : '') + '>' + S.name + ' ' + got + '/' + list.length + '</button>';
      }).join('') + '</div><div class="gf-dexgrid">';
    var TIER = { normal: '일반', rare: '희귀', mutant: '변이' };
    CROPS.filter(function (c) { return c.season === dexSeason; }).forEach(function (c) {
      var got = !!dex[c.id];
      h += '<div class="gf-dexcard ' + c.tier + (got ? '' : ' off') + '">' +
        '<span class="e">' + (got ? cropSpriteHtml(c, 'gf-dexicon') : '❔') + '</span><b>' + (got ? esc(c.name) : '???') + '</b>' +
        '<small>' + (got ? TIER[c.tier] + ' · 팔면 ❄' + c.sell : TIER[c.tier] === '변이' ? '수확 때 변이로 등장' : '아직 못 만났어요') + '</small></div>';
    });
    return h + '</div><p class="gf-note">변이 작물은 씨앗이 없어요. 수확할 때 낮은 확률로 나오고, 생선 비료를 주면 확률이 2배예요.</p>';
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
    var dock = tab === 'field' && !(view === 'gh' && !farm.field.greenhouse.unlocked);
    var oldScroll = body.querySelector('.gf-scroll'), oldSeeds = body.querySelector('.gf-dock .gf-seeds');
    var top = oldScroll && body.getAttribute('data-tab') === tab ? oldScroll.scrollTop : 0, left = oldSeeds ? oldSeeds.scrollLeft : 0;
    body.setAttribute('data-tab', tab);
    h += '<div class="gf-scroll">';
    if (msg && !dock) h += '<div class="gf-toast">' + esc(msg) + '</div>';
    if (tab === 'field') h += fieldHtml(s, farm, t);
    else if (tab === 'shop') h += shopHtml(s, farm);
    else if (tab === 'brew') h += brewHtml(s, farm, t);
    else h += dexHtml(farm);
    h += '</div>';
    if (dock) h += '<div class="gf-dock">' + (msg ? '<div class="gf-toast">' + esc(msg) + '</div>' : '') + actionHtml(farm, t) + '</div>';
    h += '<nav class="gf-nav">' + tabs.map(function (x) {
      return '<button data-a="tab:' + x[0] + '"' + (tab === x[0] ? ' class="on"' : '') + '><i>' + x[1] + '</i>' + x[2] + '</button>';
    }).join('') + '</nav>';
    body.innerHTML = h;
    body.querySelector('.gf-scroll').scrollTop = top;
    var cv = dock && body.querySelector('#gf-canvas');
    if (cv) { // 하단 패널이 밭을 가리지 않게
      var sc = body.querySelector('.gf-scroll'), r = cv.getBoundingClientRect(), last = plotPos(Math.max(9, plotsOf(farm, view).length) - 1);
      var hidden = r.top + (last.y + last.h + 8) / SH * r.height - sc.getBoundingClientRect().bottom;
      if (hidden > 0 && view === 'field') sc.scrollTop += hidden;
    }
    var seeds = body.querySelector('.gf-dock .gf-seeds');
    if (seeds) seeds.scrollLeft = left;
    if (tab === 'field') startScene(s, farm); else cancelAnimationFrame(rafId);
  }
  function onClick(e) {
    var el = e.target.closest ? e.target.closest('[data-a]') : null;
    if (!el) return;
    var a = el.getAttribute('data-a'), p = a.split(':');
    if (p[0] === 'close') close();
    else if (p[0] === 'deselect') { selectedPlot = null; render(); }
    else if (p[0] === 'act' && selectedPlot) {
      var mw = selectedPlot.where, mi = selectedPlot.idx, mq = plotPos(mi), kind = p[1];
      walkThen(mq.x + mq.w / 2, mq.y + mq.h + 16, function () {
        if (kind === 'water') { spawn(mq.x + mq.w / 2, mq.y + 20, 'water', 16); water(mw, mi); }
        else if (kind === 'fert') { spawn(mq.x + mq.w / 2, mq.y + 30, 'dirt', 12); fertilize(mw, mi); }
        else { spawn(mq.x + mq.w / 2, mq.y + 34, 'heart', 14); harvest(mw, mi); }
      });
    }
    else if (p[0] === 'tab') { tab = p[1]; selectedPlot = null; msg = ''; render(); }
    else if (p[0] === 'dexseason') { dexSeason = p[1]; render(); }
    else if (p[0] === 'sel') { selectedPlot = { where: p[1], idx: +p[2] }; render(); }
    else if (p[0] === 'tool') { tool = p[1]; render(); }
    else if (p[0] === 'view') { if (p[1] === 'gh') enterGreenhouse(); else { view = 'field'; selectedPlot = null; render(); } }
    else if (p[0] === 'plant' && selectedPlot) { var ps = selectedPlot, pq = plotPos(ps.idx), pc = p[1]; walkThen(pq.x + pq.w / 2, pq.y + pq.h + 16, function () { spawn(pq.x + pq.w / 2, pq.y + 34, 'dirt', 10); plant(ps.where, ps.idx, pc); }); }
    else if (p[0] === 'water') water(p[1], +p[2]);
    else if (p[0] === 'fert') fertilize(p[1], +p[2]);
    else if (p[0] === 'harvest') harvest(p[1], +p[2]);
    else if (p[0] === 'seed') buySeed(p[1]);
    else if (p[0] === 'sell') sellCrop(p[1]);
    else if (p[0] === 'baitw') cropToBait(p[1], 'worm');
    else if (p[0] === 'baits') cropToBait(p[1], 'shrimp');
    else if (p[0] === 'fertFish') fishToFert(p[1]);
    else if (p[0] === 'fishcancel') { fishReady = false; render(); }
    else if (p[0] === 'fishgo') {
      fishReady = false; char.actKind = 'fish'; char.actT = Date.now(); char.dir = -1;
      spawn(120, 462, 'water', 14); floatText(char.x, char.y - 58, '🎣 낚시 시작!', '#dff2ff'); render();
      setTimeout(function () { spawn(120, 462, 'water', 16); floatText(char.x, char.y - 66, '🐟 잡았다!', '#dff2ff'); render(); }, 1800);
      setTimeout(function () { close(); if (w.GaonPet && w.GaonPet.playFishing) w.GaonPet.playFishing(); }, 2400);
    }
    else if (p[0] === 'quest') claimQuest(p[1]);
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
    preloadAssets();
  setInterval(inject, 1500);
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
    msg = ''; selectedPlot = null;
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
  preloadAssets();
  setInterval(inject, 800);
  document.addEventListener('contextmenu', function () { setTimeout(inject, 30); setTimeout(inject, 300); }, true);
  document.addEventListener('click', function () { setTimeout(inject, 30); }, true);
  if (document.body) {
    new MutationObserver(inject).observe(document.body, { childList: true, subtree: true });
    inject();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      new MutationObserver(inject).observe(document.body, { childList: true, subtree: true });
      inject();
    });
  }

  w.GaonFarm = {
    open: open, close: close, onCatch: onCatch,
    data: w.GaonFarmData,
    getState: function () { return loadFarm(); }
  };
})(window);