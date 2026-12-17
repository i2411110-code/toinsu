/**
 * @module data
 * @description Pure-data catalogue: weapons, passives, enemies, bosses, wave
 * director timeline, achievement definitions and unlock map. Behaviour lives
 * elsewhere (`weapons.js`, `entities.js`, `achievements.js`); this module is
 * intentionally side-effect free so it can be diffed during balancing.
 *
 * Dependencies: none.
 *
 * Exports:
 *   - {Record<string, WeaponDef>} WEAPONS
 *   - {Record<string, PassiveDef>} PASSIVES
 *   - {Record<string, EnemyDef>} ENEMIES
 *   - {Record<string, BossDef>} BOSSES
 *   - {WaveDef[]} WAVES
 *   - {AchievementDef[]} ACHIEVEMENTS
 *   - {Record<string, UnlockDef>} UNLOCKS
 */

// ---------------------------------------------------------------------------
// Weapons
// Level scaling is uniform: damage +20% per level, cooldown ×0.92, range +10%.
// Level 5 triggers a weapon's "evolution" flag (see weapons.js).
// ---------------------------------------------------------------------------
export const WEAPONS = {
    WHIP: {
        id: 'whip',
        name: '할퀴기',
        icon: '⚔️',
        description: '양쪽을 발톱으로 할퀴는 공격이에요. 레벨이 오를수록 할퀴기 이펙트가 강해지고, 진화하면 원형으로 쓸어요.',
        baseDamage: 20,
        baseCooldown: 1.5,
        baseRange: 90,
        projectileCount: 1,
        piercing: false,
        type: 'melee',
        evolveLevel: 5,
        evolveName: '원형 할퀴기',
        evolvePassive: 'movespeed',
        evolvePassiveLevel: 3
    },
    MAGIC_WAND: {
        id: 'magic_wand',
        name: '물고기 지팡이',
        icon: '🔮',
        description: '가장 가까운 적을 쫓는 눈꽃 화살이에요. 진화하면 세 발을 쏴요.',
        baseDamage: 15,
        baseCooldown: 1.2,
        baseRange: 320,
        projectileCount: 1,
        piercing: false,
        type: 'projectile',
        speed: 420,
        homing: true,
        evolveLevel: 5,
        evolveName: '물고기 폭풍',
        evolvePassive: 'magnet',
        evolvePassiveLevel: 3
    },
    KNIFE: {
        id: 'knife',
        name: '얼음 칼',
        icon: '🗡️',
        description: '앞으로 관통하는 물고기 칼날이에요. 진화하면 다섯 갈래로 퍼져요.',
        baseDamage: 12,
        baseCooldown: 0.4,
        baseRange: 420,
        projectileCount: 1,
        piercing: true,
        type: 'projectile',
        speed: 620,
        evolveLevel: 5,
        evolveName: '칼날 부채',
        evolvePassive: 'luck',
        evolvePassiveLevel: 3,
        // iter-14 evolution micro-tweak: the fan also gets a flat +10% crit
        // chance on top of the player's current critChance roll. Picked up
        // by Weapon._rollCrit when the weapon `isEvolved()`.
        evolveBonusCrit: 0.1
    },
    ORBIT: {
        id: 'orbit',
        name: '눈꽃 궤도',
        icon: '💫',
        description: '주위를 도는 얼음 조각이에요. 진화하면 두 겹으로 돌아요.',
        baseDamage: 16,
        baseCooldown: 0.4, // used as "tick" for damage re-hit window
        baseRange: 120, // orbit radius
        projectileCount: 2,
        piercing: true,
        type: 'orbit',
        evolveLevel: 5,
        evolveName: '이중 눈꽃 고리',
        evolvePassive: 'area',
        evolvePassiveLevel: 3,
        // iter-14: evolved Twin Halo also boosts shard damage by +10%.
        evolveDamageMult: 1.1
    },
    LIGHTNING: {
        id: 'lightning',
        name: '번개',
        icon: '⚡',
        description: '무작위 적에게 번개를 떨어뜨려요. 진화하면 폭풍이 터져요.',
        baseDamage: 35,
        baseCooldown: 3.0,
        baseRange: 420,
        piercing: true,
        type: 'instant',
        chain: true,
        chainCount: 3,
        evolveLevel: 5,
        evolveName: '천둥 폭풍',
        evolvePassive: 'cooldown',
        evolvePassiveLevel: 3,
        // iter-14: evolved Thunder Call rolls a +15% crit on the strikes.
        evolveBonusCrit: 0.15
    },
    MINE: {
        id: 'mine',
        name: '눈꽃 지뢰',
        icon: '💣',
        description: '지뢰를 놓고 폭발시켜요. 진화하면 두 개를 겹쳐요.',
        baseDamage: 45,
        baseCooldown: 2.2,
        baseRange: 100, // explosion radius
        projectileCount: 1,
        piercing: true,
        type: 'mine',
        fuse: 1.2,
        evolveLevel: 5,
        evolveName: '집속 지뢰',
        evolvePassive: 'might',
        evolvePassiveLevel: 3
    },
    GARLIC: {
        id: 'garlic',
        name: '마늘 향기',
        icon: '🧄',
        description: '주변 적에게 계속 피해를 줘요. 진화하면 마늘 결계가 돼요.',
        baseDamage: 5,
        baseCooldown: 0.2,
        baseRange: 110,
        piercing: true,
        type: 'aura',
        continuous: true,
        evolveLevel: 5,
        evolveName: '마늘 결계',
        evolvePassive: 'recovery',
        evolvePassiveLevel: 3
    },
    // --- v2.4 additions ---------------------------------------------------
    FROST_NOVA: {
        id: 'frost_nova',
        name: '서리 폭발',
        icon: '❄️',
        description: '얼음 고리가 퍼지며 적을 느리게 해요. 진화하면 두 겹으로 퍼져요.',
        baseDamage: 28,
        baseCooldown: 3.2,
        baseRange: 200, // blast radius
        projectileCount: 1,
        piercing: true,
        type: 'nova',
        slowPct: 0.5,
        slowDuration: 1.2,
        evolveLevel: 5,
        evolveName: '빙하 폭포',
        evolvePassive: 'armor',
        evolvePassiveLevel: 3
    },
    SOUL_DRAIN: {
        id: 'soul_drain',
        name: '영혼 흡수',
        icon: '🩸',
        description: '가장 가까운 적과 연결돼 피해를 주고 체력을 회복해요.',
        baseDamage: 8,
        baseCooldown: 0.25, // tick rate
        baseRange: 260,
        projectileCount: 1,
        piercing: true,
        type: 'drain',
        lifestealPct: 0.25,
        evolveLevel: 5,
        evolveName: '영혼 합창',
        evolvePassive: 'max_hp',
        evolvePassiveLevel: 3
    },
    BOOMERANG: {
        id: 'boomerang',
        name: '물고기 부메랑',
        icon: '🪃',
        description: '앞으로 던졌다가 돌아오는 부메랑이에요. 진화하면 두 개가 돼요.',
        baseDamage: 18,
        baseCooldown: 1.1,
        baseRange: 340,
        projectileCount: 1,
        piercing: true,
        type: 'projectile',
        speed: 380,
        boomerang: true,
        evolveLevel: 5,
        evolveName: '쌍둥이 물고기',
        evolvePassive: 'dodge',
        evolvePassiveLevel: 3,
        // iter-14: Twin Arc fires 5% faster than its base cooldown formula.
        evolveCooldownMult: 0.95
    },
    // --- iter-20: Konami Code unlock --------------------------------------
    // Hidden weapon awarded on the first time the player enters the Konami
    // Code on the main menu. Behaves like a fast piercing projectile (a nod
    // to retro shoot-'em-ups). Not part of the regular drop pool — only
    // available as a starter once UNLOCKS.konami_code is earned.
    RETRO_BLASTER: {
        id: 'retro_blaster',
        name: '눈꽃 블래스터',
        icon: '👾',
        description: '앞으로 관통하는 빔이에요. 진화하면 세 갈래 빔이 돼요.',
        baseDamage: 14,
        baseCooldown: 0.5,
        baseRange: 480,
        projectileCount: 2,
        piercing: true,
        type: 'projectile',
        speed: 700,
        evolveLevel: 5,
        evolveName: '눈꽃 폭풍포',
        evolvePassive: 'growth',
        evolvePassiveLevel: 3
    }
};

// ---------------------------------------------------------------------------
// Passives (stackable up to CONFIG.PASSIVE_MAX_STACK)
// ---------------------------------------------------------------------------
export const PASSIVES = {
    MAX_HP: {
        id: 'max_hp',
        name: '체력',
        icon: '❤️',
        description: '최대 체력 +20%',
        effect: { maxHpMult: 0.2 }
    },
    RECOVERY: {
        id: 'recovery',
        name: '회복',
        icon: '💚',
        description: '초당 체력 회복 +0.5',
        effect: { hpRegen: 0.5 }
    },
    ARMOR: {
        id: 'armor',
        name: '방어구',
        icon: '🛡️',
        description: '받는 피해 -1',
        effect: { armor: 1 }
    },
    MOVESPEED: {
        id: 'movespeed',
        name: '신속',
        icon: '👟',
        description: '이동 속도 +10%',
        effect: { speedMult: 0.1 }
    },
    MIGHT: {
        id: 'might',
        name: '힘',
        icon: '💪',
        description: '공격력 +10%',
        effect: { damageMult: 0.1 }
    },
    AREA: {
        id: 'area',
        name: '범위',
        icon: '📏',
        description: '무기 범위 +10%',
        effect: { areaMult: 0.1 }
    },
    COOLDOWN: {
        id: 'cooldown',
        name: '재사용 대기',
        icon: '⏱️',
        description: '공격 속도 +8%',
        effect: { cooldownMult: -0.08 }
    },
    MAGNET: {
        id: 'magnet',
        name: '자석',
        icon: '🧲',
        description: '획득 범위 +25%',
        effect: { magnetMult: 0.25 }
    },
    GROWTH: {
        id: 'growth',
        name: '성장',
        icon: '📈',
        description: '경험치 획득 +10%',
        effect: { expMult: 0.1 }
    },
    LUCK: {
        id: 'luck',
        name: '행운',
        icon: '🍀',
        description: '치명타 확률 +5%',
        effect: { critChance: 0.05 }
    },
    // --- iter-14 passives -------------------------------------------------
    // The three new passives all hook into existing player stats so the level-
    // up roller pool grows without any new code path. `dodgeChance` is summed
    // (capped at 0.6 in entities.js) and consulted before damage is applied;
    // `magnetMult` is reused for Pickup Magnet+ which stacks multiplicatively
    // on the existing MAGNET passive; `damageReduction` is summed and clamped
    // to a soft 0.6 cap on the consumer side so the player can't go fully
    // immortal even with five stacks.
    DODGE: {
        id: 'dodge',
        name: '회피',
        icon: '💨',
        description: '회피 확률 +5%',
        effect: { dodgeChance: 0.05 }
    },
    MAGNET_PLUS: {
        id: 'magnet_plus',
        name: '자석 강화',
        icon: '🧲',
        description: '획득 범위 +35%',
        effect: { magnetMult: 0.35 }
    },
    DAMAGE_REDUCTION: {
        id: 'damage_reduction',
        name: '방벽',
        icon: '🛡️',
        description: '받는 피해 -8%',
        effect: { damageReduction: 0.08 }
    }
};

// ---------------------------------------------------------------------------
// Enemies
// Five distinct archetypes + legacy types kept for backwards compat.
// New archetype flags (all optional):
//   ranged:     fires projectiles at the player
//   splitter:   on death, spawns splitChildren × ENEMIES.splitInto
//   dasher:     charges forward in short bursts
//   shielded:   takes reduced damage until shield breaks
// ---------------------------------------------------------------------------
export const ENEMIES = {
    BAT: {
        id: 'bat',
        name: '박쥐',
        archetype: 'chaser',
        hp: 15,
        speed: 110,
        damage: 10,
        exp: 10,
        color: '#8844ff',
        size: 12
    },
    ZOMBIE: {
        id: 'zombie',
        name: '좀비',
        archetype: 'chaser',
        hp: 30,
        speed: 70,
        damage: 15,
        exp: 15,
        color: '#44aa44',
        size: 18
    },
    SKELETON: {
        id: 'skeleton',
        name: '해골',
        archetype: 'chaser',
        hp: 25,
        speed: 95,
        damage: 12,
        exp: 12,
        color: '#dddddd',
        size: 14
    },
    WOLF: {
        id: 'wolf',
        name: '늑대',
        archetype: 'dasher',
        dasher: true,
        dashSpeed: 320,
        dashInterval: 3.5,
        dashDuration: 0.6,
        hp: 40,
        speed: 150,
        damage: 20,
        exp: 20,
        color: '#aa6644',
        size: 16
    },
    GOLEM: {
        id: 'golem',
        name: '골렘',
        archetype: 'shielded',
        shielded: true,
        shieldHp: 60,
        damageReduction: 0.5,
        hp: 120,
        speed: 45,
        damage: 30,
        exp: 50,
        color: '#888888',
        size: 28
    },
    GHOST: {
        id: 'ghost',
        name: '유령',
        archetype: 'chaser',
        hp: 20,
        speed: 130,
        damage: 18,
        exp: 18,
        color: '#88ccff',
        size: 15,
        ghost: true
    },
    // --- New archetypes --------------------------------------------------
    MAGE: {
        id: 'mage',
        name: '광신도',
        archetype: 'ranged',
        ranged: true,
        firingRange: 360,
        keepDistance: 260,
        projectileSpeed: 220,
        projectileDamage: 14,
        fireCooldown: 2.4,
        hp: 28,
        speed: 70,
        damage: 8,
        exp: 22,
        color: '#cc44cc',
        size: 14
    },
    SLIME: {
        id: 'slime',
        name: '슬라임',
        archetype: 'splitter',
        splitter: true,
        splitCount: 2,
        hp: 55,
        speed: 65,
        damage: 14,
        exp: 24,
        color: '#33cc88',
        size: 20
    },
    SLIMELING: {
        id: 'slimeling',
        name: '작은 슬라임',
        archetype: 'chaser',
        hp: 18,
        speed: 105,
        damage: 8,
        exp: 6,
        color: '#66ddaa',
        size: 10
    },
    // --- v2.4 additions: bomber (self-destructs) + illusionist (clone) ---
    BOMBER: {
        id: 'bomber',
        name: '폭탄병',
        archetype: 'bomber',
        bomber: true,
        fuseRange: 80, // begins countdown when within this distance
        fuseTime: 1.4, // seconds before detonation
        blastRadius: 120,
        blastDamage: 40,
        hp: 35,
        speed: 120,
        damage: 10,
        exp: 28,
        color: '#ff6644',
        size: 14
    },
    ILLUSIONIST: {
        id: 'illusionist',
        name: '환술사',
        archetype: 'illusionist',
        illusionist: true,
        cloneCooldown: 5.5,
        cloneCount: 2,
        hp: 42,
        speed: 95,
        damage: 12,
        exp: 30,
        color: '#cc88ff',
        size: 15
    }
    ,
    SKELETON_ARCHER: { id:'skeleton_archer', name:'해골 궁수', archetype:'ranged', ranged:true, firingRange:390, keepDistance:280, projectileSpeed:300, projectileDamage:16, fireCooldown:2.2, hp:34, speed:78, damage:10, exp:26, color:'#e8e0c8', size:15 },
    GRAVE_GOLEM: { id:'grave_golem', name:'무덤 지킴이', archetype:'shielded', shielded:true, shieldHp:80, damageReduction:0.5, hp:170, speed:42, damage:34, exp:60, color:'#7a7f72', size:30 },
    SNOW_WOLF: { id:'snow_wolf', name:'눈 늑대', archetype:'dasher', dasher:true, dashSpeed:360, dashInterval:3.1, dashDuration:0.55, hp:52, speed:165, damage:22, exp:26, color:'#dff4ff', size:17 },
    ICE_GOLEM: { id:'ice_golem', name:'얼음 골렘', archetype:'shielded', shielded:true, shieldHp:90, damageReduction:0.5, hp:190, speed:44, damage:36, exp:68, color:'#7fd4ff', size:31 },
    CRAB: { id:'crab', name:'붉은 게', archetype:'chaser', hp:58, speed:88, damage:20, exp:28, color:'#e0523d', size:20 },
    JELLYFISH: { id:'jellyfish', name:'해파리', archetype:'ranged', ranged:true, firingRange:340, keepDistance:240, projectileSpeed:240, projectileDamage:18, fireCooldown:2.5, hp:40, speed:72, damage:12, exp:30, color:'#62d6f2', size:18 },
    PUMPKIN_BOMBER: { id:'pumpkin_bomber', name:'호박 폭탄병', archetype:'bomber', bomber:true, fuseRange:86, fuseTime:1.25, blastRadius:132, blastDamage:46, hp:44, speed:118, damage:12, exp:34, color:'#f28c28', size:18 },
    CROW: { id:'crow', name:'까마귀', archetype:'dasher', dasher:true, dashSpeed:380, dashInterval:2.9, dashDuration:0.5, hp:36, speed:170, damage:18, exp:26, color:'#25283d', size:15 }
};

// Splitter produces this type (lookup by id to avoid circular assignment).
ENEMIES.SLIME.splitInto = 'slimeling';

// ---------------------------------------------------------------------------
// Bosses
// Mid-boss at 5:00, final boss at 10:00 (default). Each has a signature ability.
// ---------------------------------------------------------------------------
export const BOSSES = {
    REAPER: {
        id: 'reaper',
        name: '사신',
        hp: 2500,
        speed: 80,
        damage: 40,
        exp: 500,
        color: '#220033',
        size: 48,
        boss: true,
        ability: 'summon',
        spawnAt: 300 // 5 minutes
    },
    VOID_LORD: {
        id: 'void_lord',
        name: '공허 군주',
        hp: 6000,
        speed: 60,
        damage: 60,
        exp: 1200,
        color: '#550077',
        size: 64,
        boss: true,
        ability: 'charge',
        spawnAt: 600 // 10 minutes
    },
    // --- v2.4 mid/late bosses --------------------------------------------
    NECROMANCER: {
        id: 'necromancer',
        name: '강령술사',
        hp: 4200,
        speed: 70,
        damage: 50,
        exp: 850,
        color: '#3a1a4a',
        size: 54,
        boss: true,
        ability: 'summon',
        spawnAt: 450 // 7:30
    },
    CHRONO_LICH: {
        id: 'chrono_lich',
        name: '시간 리치',
        hp: 10000,
        speed: 55,
        damage: 75,
        exp: 2000,
        color: '#0b2a4a',
        size: 72,
        boss: true,
        ability: 'charge',
        spawnAt: 720 // 12:00
    },
    // --- iter-14 tundra final boss ---------------------------------------
    // IceQueen is a frost-palette variant of the 10-minute boss. The tundra
    // stage swaps her in for VoidLord via `bossOverrides`; on other stages she
    // never auto-spawns. Listed here so the boss list, daily-mode replays and
    // achievement registry can reference her by id without a special case.
    ICE_QUEEN: {
        id: 'ice_queen',
        name: '얼음 여왕',
        hp: 6200,
        speed: 55,
        damage: 60,
        exp: 1300,
        color: '#88ccff',
        size: 66,
        boss: true,
        ability: 'charge',
        // Listed at 660 to keep the BOSSES timeline strictly ascending
        // (Reaper 300 < Necro 450 < VoidLord 600 < IceQueen 660 < ChronoLich
        // 720). Tundra's `bossOverrides` swaps her into VoidLord's 600 slot
        // at runtime; this raw value is never read on tundra (the override
        // path uses the source boss's spawnAt + offset).
        spawnAt: 660,
        iceQueen: true // visual flag, read by entities renderer for frost halo
    },
    CRYPT_LORD: { id:'crypt_lord', name:'지하 군주', hp:6800, speed:58, damage:64, exp:1400, color:'#2b3550', size:68, boss:true, ability:'summon', spawnAt:660 },
    OCTOPUS: { id:'octopus', name:'심해 문어', hp:7200, speed:52, damage:66, exp:1500, color:'#3b3f8f', size:72, boss:true, ability:'charge', spawnAt:665 },
    SCARECROW: { id:'scarecrow', name:'거대 허수아비', hp:7000, speed:60, damage:64, exp:1450, color:'#6b5636', size:70, boss:true, ability:'summon', spawnAt:670 }
};

// ---------------------------------------------------------------------------
// Wave director: each entry is a window [from, to) (seconds) listing the pool
// of enemies that may spawn, plus a spawn-rate multiplier. The director falls
// back to the final entry once gameTime exceeds the last window.
// ---------------------------------------------------------------------------
export const WAVES = [
    { from: 0, to: 30, pool: ['bat', 'zombie'], spawnMult: 1.0, label: 'Opening' },
    { from: 30, to: 60, pool: ['bat', 'zombie', 'skeleton'], spawnMult: 1.1, label: 'Wave 2' },
    {
        from: 60,
        to: 90,
        pool: ['zombie', 'skeleton', 'mage'],
        spawnMult: 1.15,
        label: '광신도들'
    },
    {
        from: 90,
        to: 120,
        pool: ['skeleton', 'wolf', 'ghost', 'mage'],
        spawnMult: 1.2,
        label: 'Pack'
    },
    {
        from: 120,
        to: 180,
        pool: ['wolf', 'ghost', 'slime', 'mage', 'bomber'],
        spawnMult: 1.3,
        label: 'Splitters'
    },
    {
        from: 180,
        to: 240,
        pool: ['wolf', 'golem', 'ghost', 'slime', 'bomber'],
        spawnMult: 1.4,
        label: 'Vanguard'
    },
    {
        from: 240,
        to: 300,
        pool: ['golem', 'ghost', 'slime', 'mage', 'illusionist'],
        spawnMult: 1.5,
        label: 'Pressure'
    },
    {
        from: 300,
        to: 420,
        pool: ['wolf', 'golem', 'ghost', 'slime', 'mage', 'bomber', 'illusionist'],
        spawnMult: 1.6,
        label: 'Post-Reaper'
    },
    {
        from: 420,
        to: 600,
        pool: ['golem', 'slime', 'mage', 'ghost', 'wolf', 'illusionist'],
        spawnMult: 1.75,
        label: '격화'
    },
    {
        from: 600,
        to: Infinity,
        pool: ['golem', 'slime', 'mage', 'ghost', 'wolf', 'skeleton', 'bomber', 'illusionist'],
        spawnMult: 2.0,
        label: '종반전'
    }
];

// ---------------------------------------------------------------------------
// Achievements: condition evaluated at end-of-run + continuously in-game.
// `check(ctx)` returns true when unlocked. `ctx` = { game, run }
// ---------------------------------------------------------------------------
export const ACHIEVEMENTS = [
    {
        id: 'first_blood',
        name: '첫 처치',
        icon: '🗡️',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.kills >= 1
    },
    {
        id: 'slayer_100',
        name: '100 처치',
        icon: '🎯',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.kills >= 100
    },
    {
        id: 'slayer_1000',
        name: '군단 파괴자',
        icon: '🏆',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.kills >= 1000
    },
    {
        id: 'boss_slayer',
        name: '사신 처치',
        icon: '☠️',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => !!c.run.bossesDefeated?.reaper
    },
    {
        id: 'void_breaker',
        name: '공허 파괴자',
        icon: '🌌',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => !!c.run.bossesDefeated?.void_lord
    },
    {
        id: 'survive_5min',
        name: '5분 생존',
        icon: '⏱️',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.gameTime >= 300
    },
    {
        id: 'survive_10min',
        name: '10분 생존',
        icon: '🔥',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.gameTime >= 600
    },
    {
        id: 'survive_15min',
        name: '15분 생존',
        icon: '⌛',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.gameTime >= 900
    },
    {
        id: 'weapon_max',
        name: '숙련자',
        icon: '🌟',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => !!c.run.maxedWeapon
    },
    {
        id: 'untouchable',
        name: '무피격',
        icon: '🛡️',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => (c.run.longestUnhit || 0) >= 60
    },
    {
        id: 'xp_hoarder',
        name: '경험치 수집가',
        icon: '💎',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => (c.run.orbsCollected || 0) >= 100
    },
    {
        id: 'level_20',
        name: '행운아',
        icon: '📈',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.player?.level >= 20
    },
    // --- v2.4 additions ---------------------------------------------------
    {
        id: 'speed_demon',
        name: '속도광',
        icon: '💨',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) =>
            !!c.run.bossesDefeated?.void_lord && (c.run.realSecondsToVoidLord || Infinity) < 300
    },
    {
        id: 'no_hit_boss',
        name: '완벽한 결투',
        icon: '🕊️',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => !!c.run.noHitBoss
    },
    {
        id: 'max_all',
        name: '전부 최대',
        icon: '👑',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => (c.run.maxedWeaponCount || 0) >= 6
    },
    {
        id: 'early_evolve',
        name: '빠른 진화',
        icon: '🔮',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => !!c.run.evolvedBefore?.sevenMin
    },
    {
        id: 'triple_build',
        name: '삼중 위협',
        icon: '🎲',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => (c.game.save?.totals?.uniqueBuilds || 0) >= 3
    },
    {
        id: 'zen_5min',
        name: '평온한 산책',
        icon: '🧘',
        description: '가온이의 눈꽃·물고기 강화예요.',
        check: (c) => c.game.gameTime >= 300 && (c.run.passivesPicked || 0) === 0
    },
    // --- iter-20: hidden / easter-egg achievements ------------------------
    // These three are intentionally undocumented in the gallery's tooltip
    // copy until they're earned (the UI reveals them once unlocked). Their
    // `hidden: true` flag is read by ui.js to gate the description preview.
    {
        id: 'konami_code',
        name: '비밀 코드',
        icon: '🎮',
        description: '가온이의 눈꽃·물고기 강화예요.',
        hidden: true,
        check: (c) => !!c.run.konamiCode
    },
    {
        id: 'speedrun_plus',
        name: '스피드러너',
        icon: '⚡',
        description:
            'Cleared a major boss in under 5 minutes of real time. Unlocks a sprite trail.',
        hidden: true,
        // The tracker sets `run.fastBossClear` whenever any boss falls in
        // under 300 wall-clock seconds. Reaper on the Crypt stage (4:00
        // spawn) is the only viable path; on Forest it's intentionally
        // unreachable without pause-abuse, which the speedrun anchor
        // already filters out.
        check: (c) => !!c.run.fastBossClear
    },
    {
        id: 'pacifist_provoked',
        name: 'Pacifist Provoked',
        icon: '🕊️',
        description:
            'Survived 60 seconds with zero kills — let the world do the work. Unlocks a special boss title.',
        hidden: true,
        check: (c) => (c.run.pacifistTimer || 0) >= 60 && c.game.kills === 0
    }
];

// ---------------------------------------------------------------------------
// Unlocks: achievement id → weapon id granted as starter-weapon option.
// ---------------------------------------------------------------------------
export const UNLOCKS = {
    first_blood: { weapon: 'magic_wand' },
    slayer_100: { weapon: 'knife' },
    survive_5min: { weapon: 'orbit' },
    boss_slayer: { weapon: 'lightning' },
    survive_10min: { weapon: 'mine' },
    // v2.4 unlocks
    survive_15min: { weapon: 'boomerang' },
    void_breaker: { weapon: 'frost_nova' },
    speed_demon: { weapon: 'soul_drain' },
    // iter-20: easter-egg unlocks. Konami grants a starter weapon, the
    // other two unlock cosmetic flags consumed by the renderer / UI but
    // are still surfaced as standard UNLOCKS entries so the achievement
    // gallery can show their reward chip consistently.
    konami_code: { weapon: 'retro_blaster' },
    speedrun_plus: { cosmetic: 'sprite_trail' },
    pacifist_provoked: { cosmetic: 'boss_title_pacifist' }
};
