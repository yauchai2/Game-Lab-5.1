// 「怪物即技能」靈魂吸收與鑲嵌系統（Blue Mage / Monster Soul Cards · 近戰／遠程形態適配平衡版）
export function isMeleeWeapon(weapon) {
  return weapon === 'shield' || weapon === 'blades';
}

export const MONSTER_SOULS = {
  slime: {
    id: 'slime', name: '青苔史萊姆之魂', icon: '🟢', slot: 'mobility', color: '#78d464',
    title: '彈跳黏液翻滾',
    desc: '翻滾改為彈跳黏液突進，落地留下 3.5 秒劇毒緩速池（冷卻 2.5 秒）。',
    bonuses: { maxHp: 24, regen: 1.5 },
  },
  boar: {
    id: 'boar', name: '衝鋒野豬之魂', icon: '🐗', slot: 'mobility', color: '#d87a4a',
    title: '霸體野豬衝撞',
    desc: '翻滾化為霸體衝鋒，撞飛路徑敵人造成 145% 傷害並暈眩 0.8 秒（冷卻 2.8 秒）。',
    bonuses: { moveSpd: 8, armor: 4 },
  },
  skyray: {
    id: 'skyray', name: '雲翼飛鰩之魂', icon: '🦅', slot: 'mobility', color: '#58d4f0',
    title: '雲翼上升氣流',
    desc: '跳躍 +25%、滑翔 +35%；遠程滯空發射追蹤雷羽，近戰落地爆發 3.4m 雷電風壓。',
    meleeTitle: '雲翼俯衝風壓（近戰適配）',
    meleeDesc: '跳躍 +25%、滑翔 +35%；滯空落地於 3.4m 近身爆發 95% 雷電風壓並感電（冷卻 2.4 秒）。',
    rangedDesc: '跳躍 +25%、滑翔 +35%；滯空每 1.2 秒發射 1 道追蹤雷羽（48% 傷＋感電）。',
    bonuses: { moveSpd: 10 },
  },
  golem: {
    id: 'golem', name: '星晶巨像之魂', icon: '🗿', slot: 'mobility', color: '#6ae8ff',
    title: '星晶震地防壁',
    desc: '常駐護甲 +10、生命 +24；翻滾或高空落地引爆 3.0m 星晶震波暈眩 0.7 秒（冷卻 3.0 秒）。',
    bonuses: { armor: 10, maxHp: 24 },
  },
  thorn: {
    id: 'thorn', name: '棘芽射手之魂', icon: '🌵', slot: 'combat', color: '#8ad858',
    title: '三連毒棘齊射',
    desc: '遠程普攻扇射 3 枚毒棘彈；近戰普攻化為 2.8m 毒棘弧斬（冷卻 1.1 秒）。',
    meleeTitle: '毒棘弧斬（近戰適配）',
    meleeDesc: '近戰普攻每 1.1 秒於前方 2.8m 迸發毒棘弧斬（55% 傷＋2.5 秒中毒），維持近身節奏。',
    rangedDesc: '遠程普攻每 1.1 秒額外扇射 3 枚中程毒棘彈（每枚 36% 傷＋2.5 秒中毒）。',
    bonuses: { atkSpd: 10 },
  },
  moth: {
    id: 'moth', name: '月影飛蛾之魂', icon: '🦋', slot: 'combat', color: '#c08cff',
    title: '月光爆裂印記',
    desc: '攻擊命中每 2.2 秒於敵人腳下綻放月影法陣，延遲引爆 75% 暗月範圍傷害。',
    bonuses: { crit: 6, cdr: 6 },
  },
  stag: {
    id: 'stag', name: '古樹鹿王之魂', icon: '🦌', slot: 'combat', color: '#ffae4a',
    title: '古樹根鬚奔騰',
    desc: '施放主動技（冷卻 3.5 秒）：遠程召喚 3 道根鬚穿刺，近戰改為自身 3.8m 裂地根環。',
    meleeTitle: '古樹裂地根環（近戰適配）',
    meleeDesc: '施放主動技每 3.5 秒於自身周圍 3.8m 綻放古樹根環（85% 傷＋緩速 2 秒）。',
    rangedDesc: '施放主動技每 3.5 秒朝前方召喚 3 道中程根鬚衝擊（每道 55% 傷＋微暈）。',
    bonuses: { dmgPct: 10, area: 10 },
  },
};

export function resolveSoulEffect(soulId, weapon = 'staff') {
  const def = MONSTER_SOULS[soulId];
  if (!def) return null;
  const melee = isMeleeWeapon(weapon);
  return {
    mode: melee ? 'melee' : 'ranged',
    title: (melee && def.meleeTitle) || def.title,
    desc: (melee ? def.meleeDesc : def.rangedDesc) || def.desc,
  };
}

export const SOUL_SLOTS = {
  mobility: { name: '移動／身法槽', icon: '💨', desc: '改變翻滾、跳躍或滑翔模組' },
  combat:   { name: '戰鬥／攻擊槽', icon: '⚔️', desc: '附加額外攻擊或施法模組（自動適配近戰／遠程）' },
};

export const SOUL_AWAKEN_THRESHOLDS = [0, 2, 5, 10, 18];
export const SOUL_TIER_MULTS = [1.0, 1.15, 1.32, 1.5, 1.72];

export function ensureSouls(profile) {
  if (!profile.souls || typeof profile.souls !== 'object') {
    profile.souls = { owned: [], equipped: { mobility: null, combat: null }, shards: {} };
  }
  if (!Array.isArray(profile.souls.owned)) profile.souls.owned = [];
  if (!profile.souls.equipped) profile.souls.equipped = { mobility: null, combat: null };
  if (!profile.souls.shards || typeof profile.souls.shards !== 'object') profile.souls.shards = {};
  return profile.souls;
}

export function soulTier(profile, soulId) {
  const s = ensureSouls(profile);
  if (!s.owned.includes(soulId)) return { tier: 0, mult: 0, shards: 0, nextNeed: 1 };
  const sh = s.shards[soulId] || 0;
  let tier = 1;
  for (let i = 1; i < SOUL_AWAKEN_THRESHOLDS.length; i++) {
    if (sh >= SOUL_AWAKEN_THRESHOLDS[i]) tier = i + 1;
  }
  const nextNeed = tier < 5 ? SOUL_AWAKEN_THRESHOLDS[tier] : null;
  return { tier, mult: SOUL_TIER_MULTS[tier - 1], shards: sh, nextNeed };
}

export function grantSoul(profile, soulId) {
  const def = MONSTER_SOULS[soulId];
  if (!def) return { granted: false };
  const s = ensureSouls(profile);
  const isNew = !s.owned.includes(soulId);
  const beforeTier = isNew ? 0 : soulTier(profile, soulId).tier;
  if (isNew) {
    s.owned.push(soulId);
  } else {
    s.shards[soulId] = (s.shards[soulId] || 0) + 1;
  }
  const after = soulTier(profile, soulId);
  return { granted: true, isNew, awakened: !isNew && after.tier > beforeTier, tier: after.tier, shards: after.shards, def };
}

export function rollSoulDrop(profile, enemyType, isElite = false, dropMult = 1, rng = Math.random) {
  const def = MONSTER_SOULS[enemyType];
  if (!def) return null;
  const baseChance = enemyType === 'stag' ? 1.0 : isElite ? 0.45 : 0.16;
  const chance = Math.min(1.0, baseChance * dropMult);
  if (rng() > chance) return null;
  return grantSoul(profile, enemyType);
}

export function equipSoul(profile, soulId) {
  const def = MONSTER_SOULS[soulId];
  if (!def) return false;
  const s = ensureSouls(profile);
  if (!s.owned.includes(soulId)) return false;
  s.equipped[def.slot] = soulId;
  return true;
}

export function unequipSoul(profile, slot) {
  const s = ensureSouls(profile);
  if (!(slot in s.equipped)) return false;
  s.equipped[slot] = null;
  return true;
}

export function activeSouls(profile) {
  const s = ensureSouls(profile);
  const out = {};
  if (s.equipped.mobility && MONSTER_SOULS[s.equipped.mobility]) out.mobility = MONSTER_SOULS[s.equipped.mobility];
  if (s.equipped.combat && MONSTER_SOULS[s.equipped.combat]) out.combat = MONSTER_SOULS[s.equipped.combat];
  return out;
}
