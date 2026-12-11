/**
 * SLIME TO DEMON LORD - The Voice (Team T1, Game Jam Hyderabad 2026)
 * Theme: SMALL BEGINNINGS
 *
 * Save as src/data/lines.ts.
 *
 * Every line is one sentence, under 70 characters, plain text, deadpan.
 * Each list is in trigger order. firstGulp[0] is FIXED and must never change.
 */
export const LINES = {
  // ---------------------------------------------------------------- Zone 1
  zone1_intro: [
    // 1. Entering the cave
    "You are small and weak in the Sealed Cave, but not finished.",
    // 2. First glowing herb
    "Press E near the glowing herb to gulp it.",
    // 3. First cave lizard
    "Lizard ahead: click to bump it weak, then gulp it with E. Kill it and you only get mana.",
    // 4. The Old Dragon
    "Something ancient sleeps behind the barrier; approach it.",
  ],

  // ---------------------------------------------------------------- Zone 2
  zone2_intro: [
    // 1. Entering the forest
    "Light, green and open: the forest brings new monsters.",
    // 2. First goblin seen
    "Press Q near a goblin to name it for 50 mana and gain a follower.",
    // 3. First flame wolf seen
    "Fast and burning: weaken it with four Water Blades, then gulp it.",
    // 4. Entering the highlands corner
    "The air is different here; a storm eagle hunts above.",
  ],

  // ---------------------------------------------------------------- Zone 3
  zone3_intro: [
    // 1. Arriving at the village at dusk
    "Dusk over Dewdrop: the camp is now a village worth defending.",
    // 2. Wave 1 warning
    "Warning: eight soldiers approach the village.",
    // 3. Wave 2 warning
    "Twelve soldiers and a captain: 300 HP, 24 damage, worth 10 souls.",
    // 4. The captain appears
    "The captain steps forward to lead the army.",
  ],

  // ---------------------------------------------------------------- Skills
  // [acquisition line, first-use tip]
  skill_waterBlade: [
    "Water Blade acquired: 15 damage, fast, range 420.",
    "Water Blade is fast and straight, best used at range.",
  ],
  skill_stickyThread: [
    "Sticky Thread acquired: slows enemies 45% for 2.5 seconds.",
    "Slow the fast enemies first, then hit them.",
  ],
  skill_fireBreath: [
    "Fire Breath acquired: 30 damage in a short cone.",
    "Fire Breath hits hard at close range, so use it on groups.",
  ],
  skill_lightningStrike: [
    "Lightning Strike acquired: 45 damage, hits the nearest enemy.",
    "Strongest single hit, long cooldown: save it for big threats.",
  ],
  skill_bigGulp: [
    "Big Gulp acquired: 20 second cooldown, permanent.",
    "R casts Big Gulp when ready, and wave 3 is yours to delete.",
  ],

  // ---------------------------------------------------------------- Naming
  naming_Pip: ["Pip is named, and the village begins with one name."],
  naming_Moss: ["Moss is named, and settles in quietly."],
  naming_Bramble: ["Bramble is named, and the camp becomes a village."],
  naming_Nib: ["Nib is named, small and quick."],
  naming_Tuck: ["Tuck is named, and the last small one finds its place."],
  naming_Boulder: ["Boulder is named; an ogre joining is a greater thing."],

  // ---------------------------------------------------------------- Death advice
  death_spider: ["Spiders are slow; do not stand still, keep moving."],
  death_lizard: ["Never fight a lizard at full health; weaken it first."],
  death_wolf: ["Flame wolves are fast; use Sticky Thread before they reach you."],
  death_leader: ["Do not trade hits with a boss; use Lightning Strike or Fire Breath."],
  death_eagle: ["The storm eagle is the fastest here; hit it from range."],
  death_soldier: ["Soldiers die normally and cannot be gulped; kill them outright."],
  death_captain: ["The captain is worth 10 souls; face him with Big Gulp or followers."],

  // ---------------------------------------------------------------- Threat warnings
  threat: [
    // 1. Army spotted
    "A human army is approaching, and it will reach Dewdrop.",
    // 2. Army near
    "The army is near; return to the village and prepare.",
    // 3. Army here
    "The army has arrived at Dewdrop, and the defence begins now.",
  ],

  // ---------------------------------------------------------------- Finale
  finale: [
    // 1. The Awakening
    "Thirty souls gathered; the slime awakens as a True Demon Lord.",
    // 2. Big Gulp unlocked
    "Big Gulp is unlocked and swallows everything on screen.",
    // 3. Ending screen
    "The story began with one herb, and ends with a Demon Lord.",
  ],

  // ---------------------------------------------------------------- First gulp
  firstGulp: [
    // FIXED LINE. Do not edit.
    "A small beginning.",
    // Second herb
    "Herbs heal 20 HP and give 10 mana.",
    // First crystal
    "Crystals give 10 mana and glow in the dark.",
  ],

  // ---------------------------------------------------------------- Objectives
  objective_zone1: ["Gulp 3 items, then gulp the cave lizard."],
  objective_zone2: ["Name 3 goblins to found the village."],
  objective_zone3: ["Defend Dewdrop — 30 souls to awaken."],

  // ---------------------------------------------------------------- Evolutions
  evolution_named: ["A name is a beginning, not a prize."],
  evolution_seed: ["You are no longer small; the seed is growing."],
  evolution_lord: ["Something small set something bigger in motion."],

  // ---------------------------------------------------------------- Added by lead dev (gaps)
  dragon: [
    "The Old Dragon opens one eye and gives you a name.",
    "A path out of the cave opens; follow the light.",
  ],
  dragon_locked: ["Not yet: gulp 3 items and earn Water Blade first."],
  gulp_tooStrong: ["That one is far stronger than you; grow first."],
  need_mana: ["Not enough mana to give a name."],
  follower_cap: ["Five followers is all a slime can lead."],
  zone2_partB: ["The village stands; now the highlands corner, north-east."],
  wave_clear: ["Wave cleared; the next one is coming."],
  wave3: ["Fifteen soldiers left: press R when Big Gulp is ready."],
  death_generic: ["You popped. Keep moving and weaken things first."],
};

export type LineKey = keyof typeof LINES;
