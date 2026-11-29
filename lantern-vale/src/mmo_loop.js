// ============================================================================
// MMORPG Core Loop Engine (L1):
// 1. Unified Ore & Resource Ledger (eliminates goods.ore vs mats.ore split)
// 2. 20-Zone MMORPG Mastery 4-Tier Ladder (permanent account-wide bonuses)
// 3. Target-Farm Pity Engine (deterministic chase-material drop guarantee)
// 4. Next Power-Spike Director (always surfaces the highest-leverage 3-min goal)
// ============================================================================
import { FIELDS } from './frontier.js';
import {
  GEAR_RECIPES,
  MONSTER_MATS,
  availableStatPoints,
  canCraftRecipe,
  enhanceInfo,
  missingRecipeCosts,
} from './mmo_rpg.js';

// ----------------------------------------------------------------------------
// 1. Unified Ore Ledger (goods.ore <-> mats.ore)
// ----------------------------------------------------------------------------
export function syncOreLedger(profile) {
  if (!profile) return 0;
  const hasGoods = profile.goods && Number.isFinite(profile.goods.ore);
  const hasMats = profile.mats && Number.isFinite(profile.mats.ore);
  let total = 0;
  if (!profile._oreSynced) {
    if (hasGoods && hasMats) {
      total = profile.goods.ore === profile.mats.ore
        ? profile.goods.ore
        : (profile.goods.ore + profile.mats.ore);
    } else if (hasGoods) {
      total = profile.goods.ore;
    } else if (hasMats) {
      total = profile.mats.ore;
    }
    profile._oreSynced = true;
  } else {
    total = hasGoods ? profile.goods.ore : (hasMats ? profile.mats.ore : 0);
  }
  total = Math.max(0, Math.floor(total));
  profile.goods = profile.goods || { wood: 0, ore: 0, fish: 0 };
  profile.mats = profile.mats || {};
  profile.goods.ore = total;
  profile.mats.ore = total;
  return total;
}

export function getOreBalance(profile) {
  if (!profile) return 0;
  const hasGoods = profile.goods && Number.isFinite(profile.goods.ore);
  const hasMats = profile.mats && Number.isFinite(profile.mats.ore);
  if (!profile._oreSynced && hasGoods && hasMats && profile.goods.ore !== profile.mats.ore) {
    return syncOreLedger(profile);
  }
  if (hasGoods && hasMats) return Math.max(0, Math.floor(Math.max(profile.goods.ore, profile.mats.ore)));
  if (hasGoods) return Math.max(0, Math.floor(profile.goods.ore));
  if (hasMats) return Math.max(0, Math.floor(profile.mats.ore));
  return 0;
}

export function setOreBalance(profile, value) {
  if (!profile) return 0;
  const next = Math.max(0, Math.floor(value || 0));
  profile.goods = profile.goods || { wood: 0, ore: 0, fish: 0 };
  profile.mats = profile.mats || {};
  profile.goods.ore = next;
  profile.mats.ore = next;
  profile._oreSynced = true;
  return next;
}

export function grantOre(profile, delta) {
  if (!profile || !Number.isFinite(delta) || delta <= 0) return getOreBalance(profile);
  return setOreBalance(profile, getOreBalance(profile) + Math.floor(delta));
}

export function spendOre(profile, cost) {
  if (!profile || !Number.isFinite(cost) || cost <= 0) return { ok: true, left: getOreBalance(profile) };
  const have = getOreBalance(profile);
  const need = Math.floor(cost);
  if (have < need) return { ok: false, have, need };
  return { ok: true, left: setOreBalance(profile, have - need) };
}

// ----------------------------------------------------------------------------
// 2. 20-Zone MMORPG Mastery 4-Tier Ladder
// ----------------------------------------------------------------------------
export const ZONE_MASTERY_TIERS = [
  {
    tier: 1,
    key: 'kills',
    icon: '⚔️',
    label: '區域清剿',
    need: 12,
    bonus: { maxHp: 6 },
    bonusText: '最大生命 +6',
    reward: { coins: 90, shards: 18, ore: 2 },
  },
  {
    tier: 2,
    key: 'gathers',
    icon: '⛏️',
    label: '生態勘採',
    need: 4,
    bonus: { moveSpd: 1 },
    bonusText: '移速 +1%',
    reward: { coins: 110, shards: 22, ore: 3 },
  },
  {
    tier: 3,
    key: 'elites',
    icon: '☠️',
    label: '精英壓制',
    need: 3,
    bonus: { crit: 1 },
    bonusText: '暴擊率 +1%',
    reward: { coins: 160, shards: 35, ore: 4, charms: 1 },
  },
  {
    tier: 4,
    key: 'bosses',
    icon: '👑',
    label: '霸主稱霸',
    need: 1,
    bonus: { dmgPct: 2 },
    bonusText: '全傷害 +2%',
    reward: { coins: 260, shards: 60, ore: 5, charms: 1 },
  },
];

export function ensureZoneMastery(profile, fieldId = null) {
  if (!profile) return {};
  if (!profile.zoneMastery || typeof profile.zoneMastery !== 'object') {
    profile.zoneMastery = {};
  }
  if (fieldId != null && fieldId >= 1 && fieldId <= 20) {
    const k = String(fieldId);
    if (!profile.zoneMastery[k] || typeof profile.zoneMastery[k] !== 'object') {
      profile.zoneMastery[k] = { kills: 0, gathers: 0, elites: 0, bosses: 0, claimed: [] };
    }
    const rec = profile.zoneMastery[k];
    if (!Array.isArray(rec.claimed)) rec.claimed = [];
    return rec;
  }
  return profile.zoneMastery;
}

export function recordZoneMasteryEvent(profile, fieldId, eventType, amount = 1) {
  if (!profile || !fieldId || fieldId < 1 || fieldId > 20 || amount <= 0) return [];
  const rec = ensureZoneMastery(profile, fieldId);
  const validKeys = ['kills', 'gathers', 'elites', 'bosses'];
  if (!validKeys.includes(eventType)) return [];
  rec[eventType] = (rec[eventType] || 0) + Math.floor(amount);

  const newlyCompleted = [];
  for (const t of ZONE_MASTERY_TIERS) {
    if (rec.claimed.includes(t.tier)) continue;
    if ((rec[t.key] || 0) >= t.need) {
      rec.claimed.push(t.tier);
      profile.coins = (profile.coins || 0) + (t.reward.coins || 0);
      profile.shards = (profile.shards || 0) + (t.reward.shards || 0);
      if (t.reward.ore) grantOre(profile, t.reward.ore);
      if (t.reward.charms) profile.protectCharms = (profile.protectCharms || 0) + t.reward.charms;
      newlyCompleted.push({
        fieldId,
        fieldName: FIELDS[fieldId]?.name || `區域 #${fieldId}`,
        tierDef: t,
        stars: rec.claimed.length,
      });
    }
  }
  return newlyCompleted;
}

export function getZoneMasterySummary(profile, fieldId) {
  const rec = ensureZoneMastery(profile, fieldId);
  const stars = rec.claimed.length;
  const nextTier = ZONE_MASTERY_TIERS.find(t => !rec.claimed.includes(t.tier)) || null;
  const nextHave = nextTier ? Math.min(nextTier.need, rec[nextTier.key] || 0) : 0;
  return {
    fieldId,
    fieldName: FIELDS[fieldId]?.name || `區域 #${fieldId}`,
    stars,
    maxStars: ZONE_MASTERY_TIERS.length,
    completed: stars >= ZONE_MASTERY_TIERS.length,
    nextTier,
    nextHave,
    nextNeed: nextTier ? nextTier.need : 0,
    rec,
  };
}

export function computeZoneMasteryBonuses(profile) {
  const map = ensureZoneMastery(profile);
  const stats = { maxHp: 0, moveSpd: 0, crit: 0, dmgPct: 0 };
  let totalStars = 0;
  let masteredZones = 0;
  for (let fid = 1; fid <= 20; fid++) {
    const rec = map[String(fid)];
    if (!rec || !Array.isArray(rec.claimed)) continue;
    const stars = rec.claimed.length;
    totalStars += stars;
    if (stars >= ZONE_MASTERY_TIERS.length) masteredZones++;
    for (const tierNum of rec.claimed) {
      const def = ZONE_MASTERY_TIERS.find(t => t.tier === tierNum);
      if (!def) continue;
      for (const [k, v] of Object.entries(def.bonus)) {
        stats[k] = (stats[k] || 0) + v;
      }
    }
  }
  return { stats, totalStars, maxTotalStars: 20 * ZONE_MASTERY_TIERS.length, masteredZones };
}

// ----------------------------------------------------------------------------
// 3. Target-Farm Pity Engine (zero hopeless RNG drought)
// ----------------------------------------------------------------------------
export const PITY_GAIN_NORMAL = 25;
export const PITY_GAIN_ELITE = 50;
export const PITY_GAIN_BOSS = 100;

export function setTrackedRecipe(profile, recipeId) {
  if (!profile) return null;
  if (!recipeId) {
    profile.trackedRecipeId = null;
    return null;
  }
  const rec = GEAR_RECIPES.find(r => r.id === recipeId);
  if (!rec) return null;
  profile.trackedRecipeId = rec.id;
  return rec;
}

// Source suggestions use actual field spawn rules; the meadow has mixed camps.
export function recipeMaterialSource(key) {
  const basicSources = {
    wood: '在晨光草原尋找香杉木採集點，靠近後按 F 砍伐',
    ore: '在晨光草原尋找星紋礦採集點，靠近後按 F 開採',
    fish: '在晨光草原尋找溪銀魚採集點，靠近後按 F 垂釣',
    coins: '在晨光草原擊敗魔物可獲得金幣',
  };
  if (basicSources[key]) return { fieldId: 1, text: basicSources[key], guaranteed: false };
  const mat = MONSTER_MATS[key];
  if (!mat) return null;
  if (key === 'boss_heart') return { fieldId: 1, text: '擊敗區域守護獸有機會取得', guaranteed: false };
  const meadowSpecies = ['slime', 'thorn', 'boar'];
  const fieldId = meadowSpecies.includes(mat.from) ? 1 : FIELDS.findIndex(f => f?.beast === mat.from);
  if (fieldId < 1) return null;
  const names = { slime: '苔團', thorn: '棘木靈', boar: '岩背野豬', moth: '暮光蛾', skyray: '雲翼飛鰩', golem: '重岩魔像' };
  return { fieldId, text: `在${FIELDS[fieldId].name}狩獵${names[mat.from] || '魔物'}有機會取得`, guaranteed: false };
}

export function getTargetFarmSpec(profile) {
  if (!profile) return null;
  const lv = Math.max(1, profile.level || 1);
  let rec = profile.trackedRecipeId
    ? GEAR_RECIPES.find(r => r.id === profile.trackedRecipeId)
    : null;
  if (!rec) {
    // Auto-select the most relevant craftable or near-level recipe the player can chase
    const candidates = GEAR_RECIPES.filter(r => (r.reqLevel || 1) <= lv + 3);
    rec = candidates.at(-1) || GEAR_RECIPES[0];
  }
  if (!rec) return null;
  const missing = missingRecipeCosts(profile, rec);
  const missingMats = missing.filter(m => Boolean(MONSTER_MATS[m.key]));
  return {
    recipe: rec,
    ready: missing.length === 0,
    missing,
    missingMats,
    targetSpecies: missingMats.map(m => MONSTER_MATS[m.key].from),
  };
}

export function rollTargetFarmPity(profile, enemyType, { isElite = false, isBoss = false, alreadyDroppedMat = null } = {}) {
  if (!profile || !enemyType) return null;
  const spec = getTargetFarmSpec(profile);
  if (!spec || spec.ready || !spec.missingMats.length) return null;
  const matched = spec.missingMats.find(m => MONSTER_MATS[m.key]?.from === enemyType);
  if (!matched) return null;

  profile.farmPity = profile.farmPity || {};
  const matKey = matched.key;
  if (alreadyDroppedMat === matKey) {
    profile.farmPity[matKey] = 0;
    return { triggered: false, matKey, pity: 0, resetByDrop: true };
  }
  const gain = isBoss ? PITY_GAIN_BOSS : isElite ? PITY_GAIN_ELITE : PITY_GAIN_NORMAL;
  const nextPity = (profile.farmPity[matKey] || 0) + gain;
  if (nextPity >= 100) {
    profile.farmPity[matKey] = 0;
    profile.mMats = profile.mMats || {};
    profile.mMats[matKey] = (profile.mMats[matKey] || 0) + 1;
    return {
      triggered: true,
      matKey,
      def: MONSTER_MATS[matKey],
      count: 1,
      pity: 0,
    };
  }
  profile.farmPity[matKey] = nextPity;
  return { triggered: false, matKey, def: MONSTER_MATS[matKey], pity: nextPity };
}

// ----------------------------------------------------------------------------
// 4. Next Power-Spike Director (always surfaces a clear 3-min MMORPG goal)
// ----------------------------------------------------------------------------
export function recommendNextPowerSpike(profile, equip = {}, currentField = 0) {
  if (!profile) return null;
  const lv = Math.max(1, profile.level || 1);
  const ore = getOreBalance(profile);
  const coins = profile.coins || 0;
  const shards = profile.shards || 0;

  // Priority 1: Unspent stat points (instant power spike, 0 cost)
  const unspent = availableStatPoints(profile);
  if (unspent >= 3) {
    return {
      kind: 'allocate_stats',
      urgency: 100,
      icon: '✨',
      title: `分配 ${unspent} 點未用屬性點`,
      detail: '按 U 開啟角色星盤立即提升戰力',
      progress: 1,
      action: 'char',
    };
  }

  // Priority 2: Target recipe is 100% ready to craft right now
  const farm = getTargetFarmSpec(profile);
  if (farm && farm.ready && (farm.recipe.reqLevel || 1) <= lv) {
    return {
      kind: 'craft_ready',
      urgency: 95,
      icon: '🔨',
      title: `材料齊全！鍛造【${farm.recipe.name}】`,
      detail: '前往燈谷鎮鐵匠工坊立即打造裝備躍升',
      progress: 1,
      recipeId: farm.recipe.id,
      action: 'workshop',
    };
  }

  // Priority 3: Equipped weapon/armor can be safely enhanced (+0 -> +4) right now
  const primaryItem = equip?.staff || equip?.body || equip?.cloak || null;
  if (primaryItem && !primaryItem.bricked && (primaryItem.enhance || 0) < 4) {
    const info = enhanceInfo(primaryItem.enhance || 0, profile.enhanceFailstack || 0, profile.lifeSkills?.smith?.lv || 1);
    if (!info.max && coins >= info.coins && ore >= info.ore && shards >= info.shards) {
      return {
        kind: 'enhance_ready',
        urgency: 85,
        icon: '⚒️',
        title: `安全精煉【${primaryItem.name || '主裝備'}】至 +${info.nextLv}`,
        detail: `100% 成功（耗 🪙${info.coins} · ⛏️${info.ore} 星紋礦）`,
        progress: 1,
        action: 'forge',
      };
    }
  }

  // Priority 4: Active field has an uncompleted Zone Mastery milestone
  const targetField = currentField >= 1 && currentField <= 20
    ? currentField
    : Math.max(1, Math.min(20, Math.ceil(lv / 1.5)));
  const zm = getZoneMasterySummary(profile, targetField);
  if (!profile.trackedRecipeId && !zm.completed && zm.nextTier) {
    return {
      kind: 'zone_mastery',
      urgency: 75,
      icon: zm.nextTier.icon,
      title: `${zm.fieldName}精通 ★${zm.stars}/${zm.maxStars}：${zm.nextTier.label}`,
      detail: `進度 ${zm.nextHave}/${zm.nextNeed} · 永久獎勵 ${zm.nextTier.bonusText}`,
      progress: zm.nextNeed > 0 ? Math.min(1, zm.nextHave / zm.nextNeed) : 0,
      fieldId: targetField,
      action: 'field',
    };
  }

  // Priority 5: Chase target recipe missing materials
  if (farm && !farm.ready && farm.missing.length) {
    const topMiss = farm.missingMats[0] || farm.missing[0];
    const source = recipeMaterialSource(topMiss.key);
    const matDef = MONSTER_MATS[topMiss.key];
    const label = matDef ? `${matDef.icon}${matDef.name}` : topMiss.key === 'ore' ? '⛏️星紋礦' : topMiss.key === 'wood' ? '🪵香杉木' : topMiss.key === 'coins' ? '🪙金幣' : topMiss.key === 'shards' ? '💎星砂' : topMiss.key;
    return {
      kind: 'target_farm',
      urgency: 65,
      icon: '🎯',
      title: `目標打造【${farm.recipe.name}】`,
      detail: source ? `尚缺 ${label} ×${topMiss.count} · ${source.text}` : `尚缺 ${label} ×${topMiss.count}`,
      fieldId: source?.fieldId || null,
      progress: 0.5,
      recipeId: farm.recipe.id,
      action: 'map',
    };
  }

  return {
    kind: 'push_zone',
    urgency: 50,
    icon: '🧭',
    title: `探索下一個高階區域（目前 Lv.${lv}）`,
    detail: '按 M 開啟世界地圖推進高階野外精通與首領討伐',
    progress: 0.5,
    action: 'map',
  };
}
