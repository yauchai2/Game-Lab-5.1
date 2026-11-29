// ============================================================================
// MMORPG L2 Core Loop Engine — Hunting Fever Chain × Star-Touched Treasure Sprite
// Pure, deterministic, L4-safe (zero combat DPS inflation, strictly bounded)
// ============================================================================
import { FIELDS } from './frontier.js';
import { MONSTER_MATS } from './mmo_rpg.js';
import { getTargetFarmSpec, grantOre } from './mmo_loop.js';

export const FEVER_TIERS = [
  {
    tier: 0,
    id: 'calm',
    icon: '🕯️',
    label: '平靜',
    minStreak: 0,
    xpMult: 1.0,
    coinMult: 1.0,
    moveSpd: 0,
    pityMult: 1.0,
    windowSec: 0,
    color: '#d8d0c0',
  },
  {
    tier: 1,
    id: 'warm',
    icon: '🔥',
    label: '熱身追獵',
    minStreak: 5,
    xpMult: 1.15,
    coinMult: 1.15,
    moveSpd: 8,
    pityMult: 1.0,
    windowSec: 14,
    color: '#ffbc5a',
  },
  {
    tier: 2,
    id: 'blaze',
    icon: '⚡',
    label: '星火沸騰',
    minStreak: 12,
    xpMult: 1.30,
    coinMult: 1.30,
    moveSpd: 12,
    pityMult: 1.25,
    windowSec: 12,
    color: '#ff8a3d',
  },
  {
    tier: 3,
    id: 'fever',
    icon: '🌟',
    label: '狩獵狂熱 FEVER!',
    minStreak: 22,
    xpMult: 1.50,
    coinMult: 1.50,
    moveSpd: 16,
    pityMult: 1.50,
    windowSec: 10,
    color: '#ff5a68',
  },
];

export const TREASURE_SPRITE_COOLDOWN = 75;
export const TREASURE_SPRITE_TTL = 22;
export const TREASURE_CHARGE_NORMAL = 12;
export const TREASURE_CHARGE_ELITE = 25;
export const TREASURE_CHARGE_BOSS = 40;

export function createFeverState() {
  return {
    streak: 0,
    tier: 0,
    timer: 0,
    maxTimer: 0,
    spriteCharge: 0,
    spriteCooldown: 0,
    activeSprite: null,
    totalSpritesSlain: 0,
    peakStreak: 0,
  };
}

export function getFeverTier(streak = 0) {
  const n = Math.max(0, Math.floor(streak || 0));
  let matched = FEVER_TIERS[0];
  for (const t of FEVER_TIERS) {
    if (n >= t.minStreak) matched = t;
  }
  return matched;
}

export function computeFeverBonuses(state) {
  const s = state || createFeverState();
  const tierDef = getFeverTier(s.streak);
  return {
    tier: tierDef.tier,
    tierDef,
    streak: s.streak || 0,
    timer: Math.max(0, s.timer || 0),
    maxTimer: Math.max(0, s.maxTimer || 0),
    xpMult: tierDef.xpMult,
    coinMult: tierDef.coinMult,
    moveSpd: tierDef.moveSpd,
    pityMult: tierDef.pityMult,
    // Strictly zero combat damage/crit inflation to preserve L4 TTK curves
    dmgPct: 0,
    crit: 0,
  };
}

export function onFeverKill(state, { isElite = false, isBoss = false, isManual = true } = {}) {
  if (!state) return null;
  if (!isManual) {
    return {
      streak: state.streak,
      tier: state.tier,
      prevTier: state.tier,
      tieredUp: false,
      tierDef: getFeverTier(state.streak),
      bonuses: computeFeverBonuses(state),
    };
  }
  const prevTier = state.tier || 0;
  const gain = isBoss ? 4 : isElite ? 2 : 1;
  state.streak = (state.streak || 0) + gain;
  if (state.streak > (state.peakStreak || 0)) state.peakStreak = state.streak;

  const tierDef = getFeverTier(state.streak);
  state.tier = tierDef.tier;
  const windowSec = tierDef.windowSec || 14;
  state.timer = windowSec;
  state.maxTimer = windowSec;

  return {
    streak: state.streak,
    tier: state.tier,
    prevTier,
    tieredUp: state.tier > prevTier,
    tierDef,
    bonuses: computeFeverBonuses(state),
  };
}

export function tickFeverState(state, dt) {
  if (!state || !Number.isFinite(dt) || dt <= 0) {
    return { expired: false, spriteEscaped: false };
  }
  let expired = false;
  let spriteEscaped = false;

  if (state.streak > 0 && state.timer > 0) {
    state.timer = Math.max(0, state.timer - dt);
    if (state.timer <= 0) {
      state.streak = 0;
      state.tier = 0;
      state.timer = 0;
      state.maxTimer = 0;
      expired = true;
    }
  }

  if (state.spriteCooldown > 0) {
    state.spriteCooldown = Math.max(0, state.spriteCooldown - dt);
  }

  if (state.activeSprite) {
    state.activeSprite.ttl = Math.max(0, (state.activeSprite.ttl || 0) - dt);
    if (state.activeSprite.ttl <= 0) {
      state.activeSprite = null;
      state.spriteCooldown = Math.max(state.spriteCooldown, Math.round(TREASURE_SPRITE_COOLDOWN * 0.5));
      spriteEscaped = true;
    }
  }

  return { expired, spriteEscaped };
}

export function advanceTreasureSpriteCharge(
  state,
  { fieldId = 1, isElite = false, isBoss = false, isManual = true } = {},
) {
  if (!state || !isManual || !fieldId || fieldId < 1 || fieldId > 20) {
    return { spawned: false, charge: state?.spriteCharge || 0 };
  }
  if (state.activeSprite || state.spriteCooldown > 0) {
    return { spawned: false, charge: state.spriteCharge || 0, blocked: true };
  }
  const bonuses = computeFeverBonuses(state);
  const baseGain = isBoss ? TREASURE_CHARGE_BOSS : isElite ? TREASURE_CHARGE_ELITE : TREASURE_CHARGE_NORMAL;
  const gain = Math.round(baseGain * bonuses.pityMult);
  state.spriteCharge = (state.spriteCharge || 0) + gain;

  if (state.spriteCharge >= 100) {
    state.spriteCharge = 0;
    const sprite = {
      fieldId,
      ttl: TREASURE_SPRITE_TTL,
      maxTtl: TREASURE_SPRITE_TTL,
      spawnedAt: Date.now(),
    };
    state.activeSprite = sprite;
    return { spawned: true, sprite, charge: 0 };
  }
  return { spawned: false, charge: state.spriteCharge };
}

export function resolveTreasureSpriteJackpot(profile, state, { fieldId = 1, rng = Math.random } = {}) {
  if (!profile) return null;
  const fieldLv = Math.max(1, FIELDS[fieldId]?.level || profile.level || 1);
  const coins = 45 + fieldLv * 6;
  const shards = 15 + fieldLv * 2;
  const ore = 2 + Math.floor(fieldLv / 8);

  profile.coins = (profile.coins || 0) + coins;
  profile.shards = (profile.shards || 0) + shards;
  grantOre(profile, ore);

  // Target-farm synergy: grant +2 of the primary missing monster material if any
  let bonusMat = null;
  const farm = getTargetFarmSpec(profile);
  if (farm && !farm.ready && farm.missingMats?.length) {
    const matKey = farm.missingMats[0].key;
    const def = MONSTER_MATS[matKey];
    if (def) {
      profile.mMats = profile.mMats || {};
      profile.mMats[matKey] = (profile.mMats[matKey] || 0) + 2;
      bonusMat = { key: matKey, def, count: 2 };
    }
  }

  if (state) {
    state.activeSprite = null;
    state.spriteCooldown = TREASURE_SPRITE_COOLDOWN;
    state.totalSpritesSlain = (state.totalSpritesSlain || 0) + 1;
  }

  const rarity = rng() < 0.15 ? 3 : 2;
  return {
    fieldId,
    coins,
    shards,
    ore,
    bonusMat,
    guaranteedGearRarity: rarity,
  };
}
