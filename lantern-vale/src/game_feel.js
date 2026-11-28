// L2 動作打擊感與物理反饋核心（Game Feel & Juice）：與渲染層完全解耦，可獨立測試與跨引擎遷移

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export const HITSTOP_MIN = 0.030; // 30ms 下限
export const HITSTOP_MAX = 0.060; // 60ms 上限（避免連招卡頓）

/**
 * 同步計算單次命中的多重反饋包（微頓幀 + 受擊閃白 + 方向性螢幕微震 + 壓扁彈回）
 */
export function resolveHitJuice({
  crit = false,
  heavy = false,
  aerial = false,
  hitDirX = 0,
  hitDirZ = 1,
} = {}) {
  const rawLen = Math.hypot(safeNum(hitDirX, 0), safeNum(hitDirZ, 0));
  const nx = rawLen > 1e-4 ? safeNum(hitDirX, 0) / rawLen : 0;
  const nz = rawLen > 1e-4 ? safeNum(hitDirZ, 0) / rawLen : 1;

  const baseStop = crit ? 0.056 : (heavy || aerial) ? 0.044 : 0.032;
  const hitstop = clamp(baseStop, HITSTOP_MIN, HITSTOP_MAX);
  const hitFlash = crit ? 0.16 : 0.13;
  const shakeIntensity = crit ? 0.26 : (heavy || aerial) ? 0.18 : 0.11;
  const squash = crit ? 0.36 : (heavy || aerial) ? 0.28 : 0.22;

  return {
    hitstop,
    hitFlash,
    shakeIntensity,
    shakeDir: { x: nx, z: nz },
    squash,
  };
}

/**
 * 方向性螢幕微震衰減模型（阻尼簡諧震盪 + 方向反衝，取代隨機純量抖動）
 */
export class DirectionalShake {
  constructor() {
    this.reset();
  }

  reset() {
    this.dx = 0;
    this.dz = 0;
    this.amp = 0;
    this.age = 0;
  }

  impulse(dirX, dirZ, intensity = 0.15) {
    const mag = clamp(safeNum(intensity, 0), 0, 0.8);
    if (mag <= 0) return;
    const len = Math.hypot(safeNum(dirX, 0), safeNum(dirZ, 0));
    const nx = len > 1e-4 ? safeNum(dirX, 0) / len : 0;
    const nz = len > 1e-4 ? safeNum(dirZ, 0) / len : 1;
    // 疊加方向向量並以較強振幅覆寫，保留衝擊方向性
    if (mag >= this.amp * 0.7) {
      this.dx = nx;
      this.dz = nz;
      this.age = 0;
    }
    this.amp = Math.min(0.65, Math.max(this.amp, mag));
  }

  step(dt, enabled = true) {
    const stepDt = clamp(safeNum(dt, 0), 0, 0.1);
    if (this.amp <= 0.002) {
      this.amp = 0;
      return { ox: 0, oz: 0 };
    }
    this.age += stepDt;
    const decay = Math.exp(-this.age * 14);
    const wave = Math.cos(this.age * 38);
    const cur = this.amp * decay;
    if (cur <= 0.002) {
      this.amp = 0;
      return { ox: 0, oz: 0 };
    }
    if (!enabled) return { ox: 0, oz: 0 };
    const scale = cur * wave * 0.42;
    return { ox: this.dx * scale, oz: this.dz * scale };
  }
}

/**
 * 非線性物理動量擊退：初速爆發 + 隨速度衰減的二次阻尼曲線（非線性瞬移）
 */
export function computeKnockbackVelocity({
  dirX = 0,
  dirZ = 1,
  baseForce = 6,
  heavy = false,
  boss = false,
} = {}) {
  const len = Math.hypot(safeNum(dirX, 0), safeNum(dirZ, 0));
  if (len <= 1e-4) return { x: 0, z: 0 };
  const resist = boss ? 0.12 : heavy ? 0.35 : 1.0;
  const f = clamp(safeNum(baseForce, 0), 0, 22) * resist;
  return { x: (dirX / len) * f, z: (dirZ / len) * f };
}

export function stepKnockback(vel, dt) {
  const stepDt = clamp(safeNum(dt, 0), 0, 0.1);
  const vx = safeNum(vel?.x, 0);
  const vz = safeNum(vel?.z, 0);
  const speed = Math.hypot(vx, vz);
  if (speed <= 0.08) {
    return { dx: 0, dz: 0, nextX: 0, nextZ: 0 };
  }
  // 二次動量阻尼：高速起手爆發力強，中後段快速緩停落位，無滑冰感
  const drag = 6.5 + 0.55 * speed;
  const keep = Math.exp(-drag * stepDt);
  const nextX = vx * keep;
  const nextZ = vz * keep;
  // 梯形積分位移
  const dx = ((vx + nextX) * 0.5) * stepDt;
  const dz = ((vz + nextZ) * 0.5) * stepDt;
  return {
    dx,
    dz,
    nextX: Math.hypot(nextX, nextZ) <= 0.08 ? 0 : nextX,
    nextZ: Math.hypot(nextX, nextZ) <= 0.08 ? 0 : nextZ,
  };
}
