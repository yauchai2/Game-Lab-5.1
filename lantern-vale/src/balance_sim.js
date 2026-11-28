// L4 無頭戰鬥數值模擬與極限壓力測試引擎（Balance & Stress Test）：與渲染層完全解耦
import { ActionStateMachine, ACTION_STATES, computeOutgoingDamage, computeIncomingDamage } from './combat_core.js';
import { resolveHitJuice, DirectionalShake, computeKnockbackVelocity, stepKnockback } from './game_feel.js';
import { evaluateSynergyBuckets, MAX_MORE_PRODUCT, REACTIVE_TRIGGER_ICD } from './affix_synergy.js';
import { combatPace, enemyStageMultipliers } from './progression.js';

export const TTK_BANDS = Object.freeze({
  mob:   Object.freeze([1.5, 3.0]),
  elite: Object.freeze([8.0, 15.0]),
  boss:  Object.freeze([60.0, 120.0]),
});

export const MAX_SAFE_SINGLE_HIT = 50000;

function seededRng(seed = 4242) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * 以 60Hz 確定性模擬完整戰鬥遭遇，驗證 TTK 曲線與傷害安全邊界
 */
export function simulateEncounter({
  level = 10,
  playerStats = { baseDmg: 15, flatBonus: 12, dmgPct: 20, crit: 14, critMult: 165, armor: 35 },
  affixes = ['swift', 'sharp'],
  enemyHp = 135,
  enemyMitigation = 0,
  attackInterval = 0.68,
  skillInterval = 3.2,
  skillMult = 2.2,
  downtimeFrac = 0,
  maxTime = 180,
  seed = 4242,
} = {}) {
  const rng = seededRng(seed);
  const fsm = new ActionStateMachine();
  const shaker = new DirectionalShake();
  const pace = combatPace(level, false);
  const dt = 1 / 60;

  let hp = enemyHp;
  let t = 0;
  let atkCd = 0;
  let skillCd = 0.8;
  let swingCount = 0;
  let totalHits = 0;
  let crits = 0;
  let totalDmg = 0;
  let maxSingleHit = 0;
  let nanCount = 0;
  let knock = { x: 0, z: 0 };

  while (hp > 0 && t < maxTime) {
    t += dt;
    atkCd = Math.max(0, atkCd - dt);
    skillCd = Math.max(0, skillCd - dt);
    fsm.tick(dt, { moving: true, grounded: true });
    shaker.step(dt, true);
    if (Math.hypot(knock.x, knock.z) > 0.08) {
      const ks = stepKnockback(knock, dt);
      knock = { x: ks.nextX, z: ks.nextZ };
    }

    // 模擬 Boss 戰走位閃避空窗
    if (downtimeFrac > 0 && (t % 4.0) < 4.0 * downtimeFrac) continue;

    let firedSkill = false;
    let firedAtk = false;
    if (skillCd <= 0 && fsm.transition(ACTION_STATES.SKILL)) {
      skillCd = skillInterval;
      firedSkill = true;
    } else if (atkCd <= 0 && fsm.transition(ACTION_STATES.ATTACK)) {
      atkCd = attackInterval;
      swingCount++;
      firedAtk = true;
    }

    if (firedAtk || firedSkill) {
      const syn = evaluateSynergyBuckets(affixes, { postRoll: false, swingCount });
      const out = computeOutgoingDamage({
        baseDmg: playerStats.baseDmg,
        flatBonus: playerStats.flatBonus,
        increasedPct: (playerStats.dmgPct || 0) + syn.increasedPct,
        moreMults: [pace.damage, syn.cappedMoreProduct],
        skillMult: firedSkill ? skillMult : 1.0,
        critChance: playerStats.crit,
        critMult: playerStats.critMult,
        rng,
      });
      const finalDmg = Math.max(1, Math.round(out.dmg * (1 - enemyMitigation)));
      if (!Number.isFinite(finalDmg) || finalDmg < 0) nanCount++;
      hp -= finalDmg;
      totalDmg += finalDmg;
      totalHits++;
      if (out.crit) crits++;
      if (finalDmg > maxSingleHit) maxSingleHit = finalDmg;

      const juice = resolveHitJuice({ crit: out.crit, heavy: firedSkill, hitDirX: 1, hitDirZ: 0 });
      shaker.impulse(juice.shakeDir.x, juice.shakeDir.z, juice.shakeIntensity);
      const kv = computeKnockbackVelocity({ dirX: 1, dirZ: 0, baseForce: firedSkill ? 8 : 5, heavy: enemyMitigation >= 0.12, boss: enemyMitigation >= 0.2 });
      knock.x += kv.x; knock.z += kv.z;

      if (syn.triggers.fourthStrikeWave) {
        const waveDmg = Math.max(1, Math.round(finalDmg * 0.45));
        hp -= waveDmg;
        totalDmg += waveDmg;
      }
    }
  }

  return {
    killed: hp <= 0,
    ttkSec: Number(t.toFixed(2)),
    totalHits,
    dps: Number((totalDmg / Math.max(dt, t)).toFixed(1)),
    critRate: totalHits ? Number((crits / totalHits).toFixed(3)) : 0,
    maxSingleHit,
    nanCount,
  };
}

/**
 * 執行預設 Lv.10 雜兵／精英／Boss 三階 TTK 基準驗收
 */
export function runTtkSuite() {
  const lv = 10;
  const stage = enemyStageMultipliers(lv);
  const scale = 1.88 * Math.pow(1.095, lv - 5) * stage.hpMul;

  const mobHp = Math.round(52 * scale);
  const eliteHp = Math.round(52 * 4.2 * scale);
  const bossHp = Math.round(1100 * scale * 0.92);

  return {
    mob: simulateEncounter({ level: lv, enemyHp: mobHp, enemyMitigation: 0, seed: 101 }),
    elite: simulateEncounter({ level: lv, enemyHp: eliteHp, enemyMitigation: 0.12, downtimeFrac: 0.08, seed: 202 }),
    boss: simulateEncounter({ level: lv, enemyHp: bossHp, enemyMitigation: 0.22, downtimeFrac: 0.16, seed: 303 }),
  };
}

/**
 * 極端構築壓力測試：12 詞綴滿配神裝 × 80 隻同屏敵人 × 600 幀（10 秒）
 * 驗證無無限循環觸發、無傷害溢出、無 NaN、且單幀計算耗時遠低於 16.6ms 門檻
 */
export function runExtremeStressTest({
  enemyCount = 80,
  affixes = ['glass', 'glass', 'gale', 'moon', 'bramble', 'chain', 'multi', 'multi', 'swift', 'sharp', 'feast', 'quake'],
  frames = 600,
  seed = 9999,
} = {}) {
  const rng = seededRng(seed);
  const dt = 1 / 60;
  const fsm = new ActionStateMachine();
  const shaker = new DirectionalShake();

  const enemies = Array.from({ length: enemyCount }, (_, i) => ({
    id: i,
    hp: 2500,
    knock: { x: 0, z: 0 },
  }));

  let lastBrambleAt = -Infinity;
  let brambleTriggers = 0;
  let maxSingleHit = 0;
  let nanCount = 0;
  let overflowCount = 0;
  let totalFrames = 0;
  let swingCount = 0;
  let t = 0;

  const t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    t += dt;
    totalFrames++;
    fsm.tick(dt, { moving: true, grounded: true });
    shaker.step(dt, true);

    // 模擬每 15 幀受到一次群怪擦傷（驗證受擊反傷 ICD 絕不觸發無限連鎖）
    const onHit = (f % 15) === 0;
    if (onHit) {
      const inc = computeIncomingDamage({ rawDmg: 28, iframes: 0, invulnerable: fsm.invulnerable, armor: 65, elemResPct: 40, wards: [10] });
      if (!Number.isFinite(inc.dmg) || inc.dmg < 0) nanCount++;
    }

    const doAttack = (f % 20) === 0;
    if (doAttack) swingCount++;

    const syn = evaluateSynergyBuckets(affixes, { postRoll: (f % 40) === 0, swingCount, onHit, now: t, lastBrambleAt });
    if (syn.cappedMoreProduct > MAX_MORE_PRODUCT + 1e-9) overflowCount++;
    if (syn.triggers.thornsPulse) {
      brambleTriggers++;
      lastBrambleAt = t;
    }

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (Math.hypot(e.knock.x, e.knock.z) > 0.08) {
        const ks = stepKnockback(e.knock, dt);
        e.knock.x = ks.nextX; e.knock.z = ks.nextZ;
      }
      if (doAttack && i < 12) {
        const out = computeOutgoingDamage({
          baseDmg: 36, flatBonus: 24, increasedPct: 120 + syn.increasedPct,
          moreMults: [syn.cappedMoreProduct], skillMult: 1.8, critChance: 65, critMult: 220, rng,
        });
        if (!Number.isFinite(out.dmg) || out.dmg < 0) nanCount++;
        if (out.dmg > MAX_SAFE_SINGLE_HIT) overflowCount++;
        if (out.dmg > maxSingleHit) maxSingleHit = out.dmg;
        e.hp -= out.dmg;
        if (e.hp <= 0) e.hp = 2500; // 重生保持 80 隻滿載同屏壓力
      }
    }
  }
  const elapsedMs = performance.now() - t0;
  const maxAllowedBramble = Math.ceil((frames * dt) / REACTIVE_TRIGGER_ICD) + 1;

  return {
    enemyCount,
    affixCount: affixes.length,
    frames: totalFrames,
    avgFrameMs: Number((elapsedMs / totalFrames).toFixed(3)),
    brambleTriggers,
    maxAllowedBramble,
    maxSingleHit,
    nanCount,
    overflowCount,
  };
}
