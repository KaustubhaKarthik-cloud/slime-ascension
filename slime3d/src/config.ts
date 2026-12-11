// ---- FROZEN CONFIG (brief §4). Do not change these values. ----
export const PLAYER = {
  maxHp: 100,
  speed: 220,
  invulnerableMs: 1000,
  weakenedThreshold: 0.3,
  gulpRange: 72,
  gulpTimeMs: 400,
  nameRange: 96,
  deathManaLossPct: 0.1,
};

export const SKILLS = {
  bodyBump:        { damage: 10, cooldownMs: 400,  range: 52,  knockback: 140 },
  waterBlade:      { damage: 15, cooldownMs: 350,  speed: 520, range: 420 },
  stickyThread:    { damage: 5,  cooldownMs: 4000, range: 170, coneDeg: 70, slowPct: 0.45, slowMs: 2500 },
  fireBreath:      { damage: 30, cooldownMs: 2500, range: 150, coneDeg: 60 },
  lightningStrike: { damage: 45, cooldownMs: 6000, range: 520 },
  bigGulp:         { cooldownMs: 20000, permanentAfterAwakening: true },
};

export const FOLLOWERS = {
  cap: 5,
  goblin: { damage: 6,  range: 220, fireMs: 1200, projectileSpeed: 420, followDistance: 84 },
  ogre:   { damage: 14, range: 180, fireMs: 1600, projectileSpeed: 380, followDistance: 104 },
  seedStageDamageMultiplier: 1.5,
};

export const COSTS = { nameGoblin: 50, nameOgre: 200, herbMana: 10, crystalMana: 10, repeatGulpHeal: 8 };
export const EVOLUTION = { seedLifetimeMana: 800, awakeningSouls: 30 };
// Team request (3D rework): mobs ~1.35x quicker and they notice you from further away.
export const ENEMY_SPEED = { slow: 125, medium: 190, fast: 255, veryFast: 330 };
export const ENEMY_AI = { aggroRange: 400, windupMs: 320, weakenedSpeedMult: 0.5, gulpableMinHp: 1 };
/** 3D movement. */
export const MOVE = { gravity: 1500, jump: 560, sprint: 1.6, fly: 520, flyLord: 720, flyVertical: 340, maxStepSlope: 1.25 };
export const HEAL = { herb: 20 };
export const SEED = { playerSpeedMult: 1.15 };

// ---- ADDED by lead dev. Enemy numbers are the brief's §5 enemy table. ----
export const ENEMIES = {
  spider:     { hp: 30,  damage: 5,  speed: ENEMY_SPEED.slow,     mana: 20,  souls: 0 },
  lizard:     { hp: 40,  damage: 8,  speed: ENEMY_SPEED.medium,   mana: 30,  souls: 0 },
  flameWolf:  { hp: 70,  damage: 12, speed: ENEMY_SPEED.fast,     mana: 60,  souls: 0 },
  packLeader: { hp: 160, damage: 18, speed: ENEMY_SPEED.fast,     mana: 150, souls: 0 },
  stormEagle: { hp: 120, damage: 16, speed: ENEMY_SPEED.veryFast, mana: 160, souls: 0 },
  soldier:    { hp: 80,  damage: 14, speed: ENEMY_SPEED.medium,   mana: 40,  souls: 1 },
  captain:    { hp: 300, damage: 24, speed: ENEMY_SPEED.medium,   mana: 250, souls: 10 },
};

/** Brief §2 fix: non-boss enemies and items come back 20 s after being gulped/killed. */
export const RESPAWN = { ms: 20000 };

/** Brief §6: wave sizes. Captain joins wave 2 (index 1). */
export const WAVES = { soldiers: [8, 12, 15], captainWave: 1, spawnGapMs: 500, breakMs: 3000 };

/** Brief §5 Voice: auto-dismiss after 3 s. charMs = typewriter speed (new). */
export const VOICE = { holdMs: 3000, charMs: 30, gapMs: 900, maxQueue: 6 };

/** New, feel only. */
export const AI_TUNING = {
  wanderSpeedMult: 0.35, // wandering is slower than chasing
  wanderTurnMs: 2000,
  leash: 220,            // wanderers stay this close to their spawn point
  attackCooldownMs: 900, // after a contact attack lands or misses
  knockbackMs: 180,
};

export const JUICE = {
  slowMoScale: 0.3,
  slowMoMs: 1200,          // real milliseconds
  bigHitDealt: 30,         // shake when the player deals at least this
  bigHitTaken: 18,         // shake when the player takes at least this (bosses, captain)
  maxParticles: 100,
  respawnDelayMs: 1500,
  awakeningHoldMs: 1000,   // followers stop and face the player
};

/** New: gulping is blocked when target max HP exceeds stage x this (the "far stronger" warning). */
export const GULP = { maxHpPerStage: 100 };

/** New: Old Dragon interaction. */
export const DRAGON = { eyeOpenRange: 320, interactRange: 110 };

/** New: proximity checks for Voice triggers / zone exits run on a timer, not per frame. */
export const CHECK_MS = 250;
