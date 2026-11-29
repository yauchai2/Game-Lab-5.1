// MMORPG Core Loop L1 Verification Suite
// Tests Unified Ore Ledger, 20-Zone Mastery Ladder, Target-Farm Pity & Next Power-Spike Director
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const src = rel => pathToFileURL(path.resolve(__dirname, '../src', rel)).href;

(async () => {
  const loop = await import(src('mmo_loop.js'));
  const mmoRpg = await import(src('mmo_rpg.js'));
  const mmoW = await import(src('mmo_world.js'));

  // 1. Unified Ore Ledger: merges legacy split saves cleanly without double-counting
  const splitSave = { goods: { wood: 2, ore: 5, fish: 0 }, mats: { ore: 3 }, coins: 500, shards: 50 };
  assert.equal(loop.syncOreLedger(splitSave), 8, 'First-time migration merges goods.ore (5) + mats.ore (3) = 8');
  assert.equal(splitSave.goods.ore, 8);
  assert.equal(splitSave.mats.ore, 8);
  assert.equal(loop.syncOreLedger(splitSave), 8, 'Re-syncing after migration is idempotent (no double count)');

  // Spending ore in enhanceItem syncs BOTH goods.ore and mats.ore
  const weapon = { slot: 'staff', rarity: 1, tier: 1, enhance: 0, implicit: { k: 'baseDmg', v: 10 }, mods: [] };
  const enh = mmoRpg.enhanceItem(splitSave, weapon, () => 0.01);
  assert.equal(enh.ok, true);
  assert.equal(splitSave.goods.ore, 7, 'enhanceItem deducts from unified goods.ore');
  assert.equal(splitSave.mats.ore, 7, 'enhanceItem deducts from unified mats.ore');

  // Claiming guild bounty & daily chest credits BOTH goods.ore and mats.ore
  splitSave.bountyProg = { kills: 20 };
  assert.equal(mmoRpg.claimGuildBounty(splitSave, 'b_hunt').ok, true);
  assert.equal(splitSave.goods.ore, 9, 'Guild bounty ore syncs to goods.ore');
  assert.equal(splitSave.mats.ore, 9, 'Guild bounty ore syncs to mats.ore');

  mmoW.addDailyActivity(splitSave, 30);
  assert.equal(mmoW.claimDailyChest(splitSave, 25).ok, true);
  assert.equal(splitSave.goods.ore, 12, 'Daily chest ore syncs to goods.ore');
  assert.equal(splitSave.mats.ore, 12, 'Daily chest ore syncs to mats.ore');

  // Crafting consumes ore from BOTH goods.ore and mats.ore
  splitSave.mMats = { boar_tusk: 4, thorn_bark: 3 };
  assert.equal(mmoRpg.craftMonsterGear(splitSave, 'rec_tusk_staff').ok, true);
  assert.equal(splitSave.goods.ore, 10, 'craftMonsterGear deducts goods.ore');
  assert.equal(splitSave.mats.ore, 10, 'craftMonsterGear mirrors mats.ore');

  // 2. 20-Zone MMORPG Mastery 4-Tier Ladder
  const zmProf = { level: 5, coins: 0, shards: 0, goods: { wood: 0, ore: 0, fish: 0 }, mats: { ore: 0 } };
  assert.equal(loop.recordZoneMasteryEvent(zmProf, 1, 'kills', 11).length, 0, '11 kills not yet Tier 1 (need 12)');
  const t1 = loop.recordZoneMasteryEvent(zmProf, 1, 'kills', 1);
  assert.equal(t1.length, 1, '12th kill unlocks Zone 1 Mastery Tier 1');
  assert.equal(t1[0].stars, 1);
  assert.equal(zmProf.coins, 90);
  assert.equal(zmProf.goods.ore, 2);
  assert.equal(zmProf.mats.ore, 2);

  // Completing all 4 tiers in Zone 1 grants full permanent account bonuses and is idempotent
  loop.recordZoneMasteryEvent(zmProf, 1, 'gathers', 4);
  loop.recordZoneMasteryEvent(zmProf, 1, 'elites', 3);
  const t4 = loop.recordZoneMasteryEvent(zmProf, 1, 'bosses', 1);
  assert.equal(t4.length, 1);
  assert.equal(t4[0].stars, 4);
  assert.equal(loop.recordZoneMasteryEvent(zmProf, 1, 'bosses', 5).length, 0, 'Completed mastery tiers never double-claim');

  const zmBon = loop.computeZoneMasteryBonuses(zmProf);
  assert.equal(zmBon.totalStars, 4);
  assert.equal(zmBon.masteredZones, 1);
  assert.deepEqual(zmBon.stats, { maxHp: 6, moveSpd: 1, crit: 1, dmgPct: 2 });

  // 3. Target-Farm Pity Engine (deterministic guarantee, zero hopeless RNG drought)
  const farmProf = { level: 5, coins: 200, goods: { wood: 0, ore: 2, fish: 0 }, mMats: { boar_tusk: 0, thorn_bark: 3 } };
  loop.setTrackedRecipe(farmProf, 'rec_tusk_staff');
  const p1 = loop.rollTargetFarmPity(farmProf, 'boar', {});
  assert.equal(p1.triggered, false);
  assert.equal(p1.pity, 25);
  const p2 = loop.rollTargetFarmPity(farmProf, 'boar', { isElite: true });
  assert.equal(p2.triggered, false);
  assert.equal(p2.pity, 75);
  const p3 = loop.rollTargetFarmPity(farmProf, 'boar', {});
  assert.equal(p3.triggered, true, '4th normal equivalent (100% pity) guarantees boar_tusk drop');
  assert.equal(p3.pity, 0, 'Pity resets to 0 after guaranteed drop');
  assert.equal(farmProf.mMats.boar_tusk, 1);
  // Natural drop resets pity cleanly
  loop.rollTargetFarmPity(farmProf, 'boar', {});
  const naturalReset = loop.rollTargetFarmPity(farmProf, 'boar', { alreadyDroppedMat: 'boar_tusk' });
  assert.equal(naturalReset.resetByDrop, true);
  assert.equal(farmProf.farmPity.boar_tusk, 0);

  // 4. Next Power-Spike Director across 5 concrete player states
  const s1 = { level: 3, allocStats: { str: 0, dex: 0, int: 0, vit: 0 }, coins: 0, shards: 0 };
  assert.equal(loop.recommendNextPowerSpike(s1, {}, 1).kind, 'allocate_stats', 'Prioritizes >=3 unspent stat points first');

  const s2 = { level: 5, allocStats: { str: 12, dex: 0, int: 0, vit: 0 }, coins: 200, goods: { ore: 2 }, mMats: { boar_tusk: 4, thorn_bark: 3 }, trackedRecipeId: 'rec_tusk_staff' };
  assert.equal(loop.recommendNextPowerSpike(s2, {}, 1).kind, 'craft_ready', 'Surfaces craft_ready when tracked recipe is ready');

  const s3 = { level: 2, allocStats: { str: 3, dex: 0, int: 0, vit: 0 }, coins: 200, shards: 0, goods: { ore: 3 }, mMats: {} };
  const recEnh = loop.recommendNextPowerSpike(s3, { staff: { name: '木杖', enhance: 1 } }, 1);
  assert.equal(recEnh.kind, 'enhance_ready', 'Surfaces safe +1->+2 enhancement when affordable');

  const s4 = { level: 2, allocStats: { str: 3, dex: 0, int: 0, vit: 0 }, coins: 0, shards: 0, goods: { ore: 0 }, mMats: {} };
  assert.equal(loop.recommendNextPowerSpike(s4, {}, 1).kind, 'zone_mastery', 'Surfaces active zone mastery milestone when no instant town upgrade');

  const tracked = { ...s4, trackedRecipeId: 'rec_tusk_staff' };
  const trackedGoal = loop.recommendNextPowerSpike(tracked, {}, 1);
  assert.equal(trackedGoal.kind, 'target_farm', 'A chosen recipe takes priority over zone mastery');
  assert.equal(trackedGoal.recipeId, 'rec_tusk_staff');
  assert.equal(trackedGoal.action, 'map');
  assert.equal(trackedGoal.fieldId, 1);
  assert.match(trackedGoal.detail, /晨光草原.*岩背野豬/);
  assert.equal(loop.recipeMaterialSource('moth_dust').fieldId, 3);
  assert.equal(loop.recipeMaterialSource('sky_feather').fieldId, 7);
  assert.equal(loop.recipeMaterialSource('boss_heart').fieldId, 1);
  assert.equal(loop.recipeMaterialSource('ore').fieldId, 1);
  assert.match(loop.recipeMaterialSource('wood').text, /按 F 砍伐/);
  assert.match(loop.recipeMaterialSource('coins').text, /擊敗魔物/);
  assert.equal(loop.recipeMaterialSource('unknown'), null);
  const coinGoal = { level: 1, coins: 0, goods: { wood: 2 }, mMats: { slime_gel: 3 }, trackedRecipeId: 'rec_t1_cloak' };
  assert.match(loop.recommendNextPowerSpike(coinGoal, {}, 1).detail, /擊敗魔物/);
  coinGoal.coins = 65;
  coinGoal.goods.wood = 0;
  assert.match(loop.recommendNextPowerSpike(coinGoal, {}, 1).detail, /按 F 砍伐/);
  loop.setTrackedRecipe(tracked, null);
  assert.equal(loop.recommendNextPowerSpike(tracked, {}, 1).kind, 'zone_mastery');

  const s5 = { ...zmProf, level: 5, allocStats: { str: 12, dex: 0, int: 0, vit: 0 }, coins: 0, goods: { ore: 0 }, mMats: {}, trackedRecipeId: 'rec_tusk_staff' };
  assert.equal(loop.recommendNextPowerSpike(s5, {}, 1).kind, 'target_farm', 'Falls back to target_farm once current zone is 4/4 mastered');

  console.log('MMORPG CORE LOOP L1 CHECKS PASSED (Unified Ore Ledger + 20-Zone Mastery + Target-Farm Pity + Next Power-Spike Director)');
})();
