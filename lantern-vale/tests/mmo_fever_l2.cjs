// MMORPG L2 Verification Suite: Hunting Fever Chain + Star-Touched Treasure Sprite
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const srcUrl = rel => pathToFileURL(path.resolve(__dirname, '..', 'src', rel)).href;

(async () => {
  const {
    FEVER_TIERS,
    TREASURE_SPRITE_COOLDOWN,
    TREASURE_SPRITE_TTL,
    createFeverState,
    getFeverTier,
    computeFeverBonuses,
    onFeverKill,
    tickFeverState,
    advanceTreasureSpriteCharge,
    resolveTreasureSpriteJackpot,
  } = await import(srcUrl('mmo_fever.js'));
  const { getOreBalance, setTrackedRecipe, syncOreLedger } = await import(srcUrl('mmo_loop.js'));

  // 1. Verify 4-tier Hunting Fever progression & strict L4-safe bounds (zero DPS inflation)
  assert.equal(FEVER_TIERS.length, 4, 'Expected 4 Hunting Fever tiers');
  const st = createFeverState();
  assert.equal(getFeverTier(0).tier, 0);
  assert.equal(getFeverTier(5).tier, 1);
  assert.equal(getFeverTier(12).tier, 2);
  assert.equal(getFeverTier(22).tier, 3);

  // Autopilot kills must NOT advance fever streak
  const autoRes = onFeverKill(st, { isManual: false });
  assert.equal(autoRes.streak, 0, 'Autopilot kill must not build Hunting Fever');

  // Climb through all 3 active tiers manually
  let tierUps = 0;
  for (let i = 0; i < 22; i++) {
    const r = onFeverKill(st, { isManual: true });
    if (r.tieredUp) tierUps++;
  }
  assert.equal(tierUps, 3, '22 manual kills must trigger 3 tier-ups');
  const maxBon = computeFeverBonuses(st);
  assert.equal(maxBon.tier, 3);
  assert.equal(maxBon.xpMult, 1.5);
  assert.equal(maxBon.coinMult, 1.5);
  assert.equal(maxBon.moveSpd, 16);
  assert.equal(maxBon.pityMult, 1.5);
  assert.equal(maxBon.dmgPct, 0, 'Hunting Fever must NOT inflate combat dmgPct');
  assert.equal(maxBon.crit, 0, 'Hunting Fever must NOT inflate combat crit');

  // 2. Verify Fever timer decay & full reset
  const tHalf = tickFeverState(st, 5);
  assert.equal(tHalf.expired, false);
  assert.equal(st.tier, 3);
  const tEnd = tickFeverState(st, 6);
  assert.equal(tEnd.expired, true);
  assert.equal(st.streak, 0);
  assert.equal(st.tier, 0);
  assert.equal(computeFeverBonuses(st).xpMult, 1.0);

  // 3. Verify Star-Touched Treasure Sprite deterministic spawn charge & 22s flee timeout
  const st2 = createFeverState();
  let spawned = false;
  for (let i = 0; i < 9; i++) {
    const res = advanceTreasureSpriteCharge(st2, { fieldId: 1, isManual: true });
    if (res.spawned) {
      spawned = true;
      assert.equal(res.sprite.ttl, TREASURE_SPRITE_TTL);
      break;
    }
  }
  assert.equal(spawned, true, '9 normal manual kills (9*12=108 >= 100) must spawn Treasure Sprite');
  assert.ok(st2.activeSprite, 'Active sprite should be tracked');

  // While active, further kills must not double-spawn
  const dup = advanceTreasureSpriteCharge(st2, { fieldId: 1, isElite: true, isManual: true });
  assert.equal(dup.spawned, false);

  // Let sprite escape after 22s
  const esc = tickFeverState(st2, TREASURE_SPRITE_TTL + 0.5);
  assert.equal(esc.spriteEscaped, true, 'Sprite must escape cleanly after TTL');
  assert.equal(st2.activeSprite, null);
  assert.ok(st2.spriteCooldown > 0, 'Escaped sprite should set cooldown');

  // 4. Verify Treasure Sprite jackpot payout (unified ore + target-farm missing mat + rare gear)
  const profile = {
    level: 5,
    coins: 20,
    shards: 10,
    goods: { wood: 0, ore: 3, fish: 0 },
    mats: { ore: 3 },
    mMats: {},
  };
  syncOreLedger(profile);
  setTrackedRecipe(profile, 'rec_t1_cloak'); // needs slime_gel
  st2.spriteCooldown = 0;
  advanceTreasureSpriteCharge(st2, { fieldId: 2, isBoss: true, isManual: true });
  advanceTreasureSpriteCharge(st2, { fieldId: 2, isBoss: true, isManual: true });
  advanceTreasureSpriteCharge(st2, { fieldId: 2, isElite: true, isManual: true });
  assert.ok(st2.activeSprite, 'Sprite should spawn on field 2');

  const jackpot = resolveTreasureSpriteJackpot(profile, st2, { fieldId: 2, rng: () => 0.5 });
  assert.ok(jackpot.coins >= 75, 'Jackpot coins should scale with field level');
  assert.ok(jackpot.shards >= 25, 'Jackpot shards should scale with field level');
  assert.equal(getOreBalance(profile), 3 + jackpot.ore, 'Unified ore balance must reflect jackpot ore');
  assert.equal(profile.goods.ore, profile.mats.ore, 'goods.ore and mats.ore must remain synced');
  assert.ok(jackpot.bonusMat && jackpot.bonusMat.key === 'slime_gel' && jackpot.bonusMat.count === 2, 'Jackpot must grant +2 missing target-farm mat');
  assert.equal(profile.mMats.slime_gel, 2);
  assert.equal(jackpot.guaranteedGearRarity, 2, 'RNG 0.5 should guarantee Rare (2) gear');
  assert.equal(st2.activeSprite, null);
  assert.equal(st2.spriteCooldown, TREASURE_SPRITE_COOLDOWN);
  assert.equal(st2.totalSpritesSlain, 1);

  // High-roll Legendary check
  const legRoll = resolveTreasureSpriteJackpot(profile, st2, { fieldId: 5, rng: () => 0.05 });
  assert.equal(legRoll.guaranteedGearRarity, 3, 'RNG 0.05 (<0.15) should roll Legendary (3) gear');

  console.log('MMORPG L2 PASS: 4-tier Hunting Fever (zero DPS inflation), decay/reset, Treasure Sprite spawn/escape & unified jackpot verified.');
})().catch(err => {
  console.error('MMORPG L2 FAIL:', err);
  process.exit(1);
});
