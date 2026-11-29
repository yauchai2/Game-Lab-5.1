// L1 確定性戰鬥核心（Deterministic Core）：與渲染層完全解耦，可獨立測試與跨引擎遷移
import { effectiveArmorMitigation, effectiveCritProfile } from './progression.js';

export const ACTION_STATES = Object.freeze({
  IDLE: 'IDLE',
  MOVE: 'MOVE',
  ATTACK: 'ATTACK',
  SKILL: 'SKILL',
  ROLL: 'ROLL',
  DEAD: 'DEAD',
});

export const ACTION_PHASES = Object.freeze({
  NONE: 'NONE',
  STARTUP: 'STARTUP',
  ACTIVE: 'ACTIVE',
  RECOVERY: 'RECOVERY',
});

// 預設動作三階段時間軸（秒）：前搖 / 判定幀 / 後搖
export const DEFAULT_TIMELINES = Object.freeze({
  ATTACK: Object.freeze({ startup: 0.06, active: 0.09, recovery: 0.14 }),
  SKILL:  Object.freeze({ startup: 0.08, active: 0.10, recovery: 0.15 }),
  ROLL:   Object.freeze({ startup: 0.02, active: 0.18, recovery: 0.08 }),
});

export const INPUT_BUFFER_WINDOW = 0.14; // 140ms 輸入緩衝
export const COYOTE_WINDOW = 0.12;       // 120ms 土狼時間

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

const INPUT_PRIORITY = { attack: 1, skill: 2, roll: 3 };

export function queueCombatInput(pending, kind, slot) {
  if (pending && INPUT_PRIORITY[pending.kind] > INPUT_PRIORITY[kind]) return pending;
  return { kind, slot, t: INPUT_BUFFER_WINDOW };
}

export function ageCombatInput(pending, dt) {
  if (!pending) return null;
  const t = pending.t - dt;
  return t > 0 ? { ...pending, t } : null;
}

export function canRunCombatInput(player, kind, slot) {
  const { inputBuf, cds, roll, air, climbing, skillCds } = player;
  if (inputBuf && INPUT_PRIORITY[inputBuf.kind] > INPUT_PRIORITY[kind]) return false;
  if (roll > 0) return false;
  if (kind === 'roll') return cds.roll <= 0 && !air && !climbing;
  if (cds.action > 0 || player.fsm?.activePayload) return false;
  if (kind === 'attack') return cds.atk <= 0 && !player.fsm?.activePayload;
  return (skillCds[slot] || 0) <= 0;
}

export class ActionStateMachine {
  constructor(timelines = DEFAULT_TIMELINES) {
    this.timelines = timelines;
    this.reset();
  }

  reset() {
    this.state = ACTION_STATES.IDLE;
    this.phase = ACTION_PHASES.NONE;
    this.elapsed = 0;
    this.timeline = null;
    this.activePayload = null;
    this.buffer = null; // { action, ttl, payload }
    this.coyoteT = 0;
    this.grounded = true;
    this.invulnerable = false;
  }

  isLocked() {
    return this.state === ACTION_STATES.DEAD;
  }

  canCancelInto(nextState) {
    if (this.state === ACTION_STATES.DEAD) return false;
    if (this.state === ACTION_STATES.IDLE || this.state === ACTION_STATES.MOVE) return true;
    // 閃避可在攻擊或技能的前搖／後搖取消，絕不卡死
    if (nextState === ACTION_STATES.ROLL && (this.state === ACTION_STATES.ATTACK || this.state === ACTION_STATES.SKILL)) {
      return this.phase === ACTION_PHASES.STARTUP || this.phase === ACTION_PHASES.RECOVERY;
    }
    // 動作後搖尾段允許銜接下一段攻擊或技能
    if ((nextState === ACTION_STATES.ATTACK || nextState === ACTION_STATES.SKILL) && this.phase === ACTION_PHASES.RECOVERY) {
      return true;
    }
    return false;
  }

  bufferInput(action, payload = null, windowSec = INPUT_BUFFER_WINDOW) {
    if (this.state === ACTION_STATES.DEAD) return false;
    this.buffer = { action, payload, ttl: Math.max(0.01, safeNum(windowSec, INPUT_BUFFER_WINDOW)) };
    return true;
  }

  transition(nextState, customTimeline = null) {
    if (nextState === ACTION_STATES.DEAD) {
      this.state = ACTION_STATES.DEAD;
      this.phase = ACTION_PHASES.NONE;
      this.elapsed = 0;
      this.timeline = null;
      this.discardActivePayload();
      this.buffer = null;
      this.invulnerable = false;
      return true;
    }
    if (!this.canCancelInto(nextState)) return false;

    if (nextState === ACTION_STATES.IDLE || nextState === ACTION_STATES.MOVE) {
      this.state = nextState;
      this.phase = ACTION_PHASES.NONE;
      this.elapsed = 0;
      this.timeline = null;
      this.discardActivePayload();
      this.invulnerable = false;
      return true;
    }

    return this.startAction(nextState, customTimeline);
  }

  // The game calls this after checking its existing input and cooldown rules.
  startAction(nextState, customTimeline = null, activePayload = null) {
    if (this.isLocked()) return false;
    const baseTl = this.timelines[nextState];
    if (!baseTl) return false;
    const tl = customTimeline ? {
      startup: Math.max(0, safeNum(customTimeline.startup, baseTl.startup)),
      active: Math.max(0.01, safeNum(customTimeline.active, baseTl.active)),
      recovery: Math.max(0, safeNum(customTimeline.recovery, baseTl.recovery)),
    } : baseTl;

    this.state = nextState;
    this.timeline = tl;
    this.activePayload = activePayload;
    this.elapsed = 0;
    this.phase = tl.startup > 0 ? ACTION_PHASES.STARTUP : ACTION_PHASES.ACTIVE;
    this.invulnerable = nextState === ACTION_STATES.ROLL && this.phase === ACTION_PHASES.ACTIVE;
    return true;
  }

  discardActivePayload() {
    this.activePayload = null;
  }

  tick(dt, { moving = false, grounded = true } = {}) {
    const step = clamp(safeNum(dt, 0), 0, 0.25);
    this.grounded = !!grounded;
    if (this.grounded) this.coyoteT = COYOTE_WINDOW;
    else this.coyoteT = Math.max(0, this.coyoteT - step);

    if (this.buffer) {
      this.buffer.ttl -= step;
      if (this.buffer.ttl <= 0) this.buffer = null;
    }

    if (this.state === ACTION_STATES.DEAD) {
      this.invulnerable = false;
      return { consumedBuffer: null, activePayload: null };
    }

    let activePayload = null;
    if (this.timeline) {
      this.elapsed += step;
      const { startup, active, recovery } = this.timeline;
      // A long frame may cross the whole active phase. Consume the payload at most once.
      if (this.activePayload !== null && this.elapsed >= startup) {
        activePayload = this.activePayload;
        this.discardActivePayload();
      }
      const total = startup + active + recovery;
      if (this.elapsed < startup) {
        this.phase = ACTION_PHASES.STARTUP;
      } else if (this.elapsed < startup + active) {
        this.phase = ACTION_PHASES.ACTIVE;
      } else if (this.elapsed < total) {
        this.phase = ACTION_PHASES.RECOVERY;
      } else {
        this.state = moving ? ACTION_STATES.MOVE : ACTION_STATES.IDLE;
        this.phase = ACTION_PHASES.NONE;
        this.elapsed = 0;
        this.timeline = null;
      }
      this.invulnerable = this.state === ACTION_STATES.ROLL && this.phase === ACTION_PHASES.ACTIVE;
    } else {
      this.state = moving ? ACTION_STATES.MOVE : ACTION_STATES.IDLE;
      this.phase = ACTION_PHASES.NONE;
      this.invulnerable = false;
    }

    let consumedBuffer = null;
    if (this.buffer && this.canCancelInto(this.buffer.action)) {
      const pending = this.buffer;
      if (this.transition(pending.action)) {
        consumedBuffer = pending;
        this.buffer = null;
      }
    }
    return { consumedBuffer, activePayload };
  }

  canCoyoteJump() {
    return !this.isLocked() && (this.grounded || this.coyoteT > 0);
  }
}

/**
 * 確定性輸出傷害管線：
 * 基礎傷害 -> 加算增傷（Increased） -> 獨立乘區（More） -> 暴擊乘區 -> 隨機浮動 -> 數值安全防護
 */
export function computeOutgoingDamage({
  baseDmg = 0,
  flatBonus = 0,
  increasedPct = 0,
  moreMults = [],
  skillMult = 1,
  critChance = 0,
  critMult = 150,
  forceCrit = false,
  fire = false,
  variance = 0.1,
  rng = Math.random,
} = {}) {
  const base = Math.max(0, safeNum(baseDmg, 0) + safeNum(flatBonus, 0));
  const incMul = Math.max(0.1, 1 + safeNum(increasedPct, 0) / 100);
  const sMult = Math.max(0, safeNum(skillMult, 1));
  let more = 1;
  for (const m of moreMults || []) {
    const val = safeNum(m, 1);
    if (val > 0) more *= val;
  }

  const cp = effectiveCritProfile(safeNum(critChance, 0), safeNum(critMult, 150), !!forceCrit);
  const rollCrit = safeNum(rng(), 0.5);
  const crit = !!forceCrit || (rollCrit * 100 < cp.chance);
  const critFactor = crit ? Math.max(1, cp.critMult / 100) : 1;

  const vSpan = clamp(safeNum(variance, 0.1), 0, 0.5);
  const rollVar = vSpan > 0 ? (1 - vSpan + clamp(safeNum(rng(), 0.5), 0, 1) * (vSpan * 2)) : 1;

  const raw = base * incMul * more * sMult * critFactor * rollVar;
  const dmg = raw > 0 ? Math.max(1, Math.round(raw)) : 0;
  return {
    dmg: Number.isFinite(dmg) ? dmg : 0,
    crit,
    fire: !!fire,
    breakdown: { base, incMul, more, sMult, critFactor, raw: Number.isFinite(raw) ? raw : 0 },
  };
}

/**
 * 確定性受擊傷害管線：
 * 無敵幀守衛 -> 易傷／環境乘區 -> 漸近護甲減免 -> 元素抗性（[-50%, 75%]） -> 護盾吸收 -> 數值安全防護
 */
export function computeIncomingDamage({
  rawDmg = 0,
  iframes = 0,
  invulnerable = false,
  moreTakenMults = [],
  armor = 0,
  elemResPct = 0,
  wards = [],
} = {}) {
  if (safeNum(iframes, 0) > 0 || invulnerable) {
    return { dmg: 0, mitigated: 0, blocked: 'iframe', wardUsed: [] };
  }
  const baseRaw = Math.max(0, safeNum(rawDmg, 0));
  if (baseRaw <= 0) {
    return { dmg: 0, mitigated: 0, blocked: 'zero', wardUsed: [] };
  }
  let taken = baseRaw;
  for (const m of moreTakenMults || []) {
    const val = safeNum(m, 1);
    if (val > 0) taken *= val;
  }
  const armorMit = effectiveArmorMitigation(Math.max(0, safeNum(armor, 0)));
  const resClamped = clamp(safeNum(elemResPct, 0), -50, 75);
  const afterMit = taken * (1 - armorMit) * (1 - resClamped / 100);
  let dmg = Math.max(1, Math.round(afterMit));

  const wardUsed = [];
  for (const w of wards || []) {
    const avail = Math.max(0, safeNum(w, 0));
    const absorbed = Math.min(Math.max(0, dmg - 1), avail);
    dmg -= absorbed;
    wardUsed.push(absorbed);
  }

  dmg = Number.isFinite(dmg) ? Math.max(1, dmg) : 1;
  const mitigated = Math.max(0, Math.round(taken - dmg));
  return { dmg, mitigated, blocked: null, wardUsed };
}
