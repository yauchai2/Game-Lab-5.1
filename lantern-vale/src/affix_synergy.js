// L3 詞綴正交性與乘區隔離引擎（Affix Synergies）：與渲染層完全解耦，可獨立測試與跨引擎遷移

export const AFFIX_CATEGORY = Object.freeze({
  STAT_BOOST: 'STAT_BOOST',                 // 數值強化
  MECHANICAL_MOD: 'MECHANICAL_MOD',         // 機制質變（分裂、連鎖、範圍擴大、召喚擴增）
  CONDITIONAL_TRIGGER: 'CONDITIONAL_TRIGGER', // 條件觸發（閃避後必暴、第四擊震波、擊殺回復、受擊反刺）
});

export const DAMAGE_BUCKET = Object.freeze({
  INCREASED: 'INCREASED', // 同乘區加算
  MORE: 'MORE',           // 獨立乘區累乘
  UTILITY: 'UTILITY',     // 生存／機制／機動
});

export const MAX_MORE_PRODUCT = 3.5; // 防指數崩壞：獨立 More 乘區總上限
export const REACTIVE_TRIGGER_ICD = 0.5; // 受擊／連鎖觸發類詞綴內置冷卻（秒），防無限循環

export const BOON_TAXONOMY = Object.freeze({
  unlockSlam: { category: AFFIX_CATEGORY.MECHANICAL_MOD,      bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'control' },
  unlockWisp: { category: AFFIX_CATEGORY.MECHANICAL_MOD,      bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'summon' },
  chain:      { category: AFFIX_CATEGORY.MECHANICAL_MOD,      bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'aoe' },
  multi:      { category: AFFIX_CATEGORY.MECHANICAL_MOD,      bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'projectile' },
  quake:      { category: AFFIX_CATEGORY.MECHANICAL_MOD,      bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'control' },
  swarm:      { category: AFFIX_CATEGORY.MECHANICAL_MOD,      bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'summon' },
  gale:       { category: AFFIX_CATEGORY.CONDITIONAL_TRIGGER, bucket: DAMAGE_BUCKET.MORE,      archetype: 'mobility', moreVal: 1.35 },
  moon:       { category: AFFIX_CATEGORY.CONDITIONAL_TRIGGER, bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'burst' },
  feast:      { category: AFFIX_CATEGORY.CONDITIONAL_TRIGGER, bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'sustain' },
  bramble:    { category: AFFIX_CATEGORY.CONDITIONAL_TRIGGER, bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'thorns' },
  glass:      { category: AFFIX_CATEGORY.CONDITIONAL_TRIGGER, bucket: DAMAGE_BUCKET.MORE,      archetype: 'burst',    moreVal: 1.30 },
  thick:      { category: AFFIX_CATEGORY.STAT_BOOST,          bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'sustain' },
  flask:      { category: AFFIX_CATEGORY.STAT_BOOST,          bucket: DAMAGE_BUCKET.UTILITY,   archetype: 'sustain' },
  swift:      { category: AFFIX_CATEGORY.STAT_BOOST,          bucket: DAMAGE_BUCKET.INCREASED, archetype: 'mobility', incPct: 12 },
  sharp:      { category: AFFIX_CATEGORY.STAT_BOOST,          bucket: DAMAGE_BUCKET.INCREASED, archetype: 'burst',    incPct: 15 },
});

export function classifyBoon(boon) {
  const meta = BOON_TAXONOMY[boon?.id] || {
    category: AFFIX_CATEGORY.STAT_BOOST,
    bucket: DAMAGE_BUCKET.INCREASED,
    archetype: 'general',
  };
  return { ...boon, ...meta };
}

/**
 * 正交三選一抽樣器：
 * 保證每次抽樣（n >= 3）在池子允許下至少包含 2 種以上正交類別（數值／機制／條件觸發）
 * 與不同戰術流派（archetype），杜絕三張同質化白板選項。
 */
export function rollOrthogonalChoices(pool = [], rng = Math.random, n = 3, guaranteed = []) {
  const out = guaranteed.slice(0, n).map(classifyBoon);
  const usedIds = new Set(out.map(x => x.id));
  const usedCats = new Set(out.map(x => x.category));
  const usedArchs = new Set(out.map(x => x.archetype));

  const remaining = pool.filter(b => b && !usedIds.has(b.id)).map(classifyBoon);

  const pickWeighted = (cands) => {
    if (!cands.length) return null;
    const total = cands.reduce((s, c) => s + Math.max(0.05, Number(c.weight) || 1), 0);
    let t = rng() * total;
    for (const c of cands) {
      t -= Math.max(0.05, Number(c.weight) || 1);
      if (t <= 0) return c;
    }
    return cands[cands.length - 1];
  };

  while (out.length < n && remaining.length) {
    // 優先確保至少涵蓋 2 種不同正交類別；其次優先不同戰術流派
    let subset = remaining;
    if (usedCats.size < 2) {
      const diffCat = remaining.filter(b => !usedCats.has(b.category));
      if (diffCat.length) subset = diffCat;
    } else {
      const diffArch = remaining.filter(b => !usedArchs.has(b.archetype));
      if (diffArch.length) subset = diffArch;
    }
    const picked = pickWeighted(subset);
    if (!picked) break;
    out.push(picked);
    usedIds.add(picked.id);
    usedCats.add(picked.category);
    usedArchs.add(picked.archetype);
    const idx = remaining.findIndex(b => b.id === picked.id);
    if (idx >= 0) remaining.splice(idx, 1);
  }
  return out;
}

/**
 * 乘區隔離與條件觸發計算器：
 * 嚴格區分 Increased（同乘區加算）與 More（獨立乘區累乘且封頂 MAX_MORE_PRODUCT），
 * 並為受擊／連鎖類條件觸發強制套用 REACTIVE_TRIGGER_ICD 防無限循環。
 */
export function evaluateSynergyBuckets(takenIds = [], ctx = {}) {
  let increasedPct = 0;
  const moreMults = [];
  const activeCategories = new Set();
  const activeArchetypes = new Set();
  const triggers = {
    postRollEmpowered: false,
    fourthStrikeWave: false,
    onKillHeal: 0,
    thornsPulse: false,
    extraProjectiles: 0,
    chainBounces: 0,
  };

  for (const id of takenIds || []) {
    const meta = BOON_TAXONOMY[id];
    if (!meta) continue;
    activeCategories.add(meta.category);
    activeArchetypes.add(meta.archetype);

    if (meta.bucket === DAMAGE_BUCKET.INCREASED && meta.incPct) {
      increasedPct += meta.incPct;
    }
    if (id === 'glass') {
      moreMults.push(meta.moreVal || 1.30);
    }
    if (id === 'gale' && ctx.postRoll) {
      triggers.postRollEmpowered = true;
      moreMults.push(meta.moreVal || 1.35);
    }
    if (id === 'moon' && ctx.swingCount > 0 && ctx.swingCount % 4 === 0) {
      triggers.fourthStrikeWave = true;
    }
    if (id === 'feast') {
      triggers.onKillHeal += 4;
    }
    if (id === 'multi') {
      triggers.extraProjectiles += 1;
    }
    if (id === 'chain') {
      triggers.chainBounces += 1;
    }
    if (id === 'bramble' && ctx.onHit) {
      const now = Number(ctx.now ?? 0);
      const last = Number(ctx.lastBrambleAt ?? -Infinity);
      if (now - last >= REACTIVE_TRIGGER_ICD) {
        triggers.thornsPulse = true;
      }
    }
  }

  let rawMoreProduct = 1;
  for (const m of moreMults) rawMoreProduct *= m;
  const cappedMoreProduct = Math.min(MAX_MORE_PRODUCT, rawMoreProduct);

  return {
    increasedPct,
    increasedMult: 1 + increasedPct / 100,
    moreMults,
    cappedMoreProduct,
    totalMultiplier: (1 + increasedPct / 100) * cappedMoreProduct,
    activeCategories: [...activeCategories],
    activeArchetypes: [...activeArchetypes],
    triggers,
  };
}
