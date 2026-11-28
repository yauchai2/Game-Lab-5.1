const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const src = f => pathToFileURL(path.join(__dirname, '..', 'src', f)).href;

(async () => {
  const feel = await import(src('game_feel.js'));
  const { resolveHitJuice, DirectionalShake, computeKnockbackVelocity, stepKnockback, HITSTOP_MIN, HITSTOP_MAX } = feel;

  // 1. Multi-channel Hit Juice synchronization & strict 30-60ms hitstop bounds
  const normal = resolveHitJuice({ crit: false, hitDirX: 3, hitDirZ: 4 });
  assert.ok(normal.hitstop >= HITSTOP_MIN && normal.hitstop <= HITSTOP_MAX, 'Normal hitstop in [30ms, 60ms]');
  assert.ok(normal.hitFlash > 0 && normal.shakeIntensity > 0 && normal.squash > 0, 'All juice channels synchronized');
  assert.ok(Math.abs(Math.hypot(normal.shakeDir.x, normal.shakeDir.z) - 1) < 1e-6, 'Shake direction normalized');

  const crit = resolveHitJuice({ crit: true, hitDirX: -1, hitDirZ: 0 });
  assert.ok(crit.hitstop > normal.hitstop && crit.hitstop <= HITSTOP_MAX, 'Crit hitstop stronger but capped <= 60ms');
  assert.ok(crit.shakeIntensity > normal.shakeIntensity && crit.hitFlash >= normal.hitFlash, 'Crit scales shake & flash');

  // 2. Directional Screen Shake decay model
  const shaker = new DirectionalShake();
  shaker.impulse(1, 0, 0.26);
  const o0 = shaker.step(0.016, true);
  assert.ok(Math.abs(o0.ox) > 0 && Math.abs(o0.oz) < 1e-6, 'Shake aligns strictly along hit axis (+X)');
  let last = o0;
  for (let i = 0; i < 40; i++) last = shaker.step(0.016, true);
  assert.equal(last.ox, 0, 'Shake decays cleanly to 0 without residue');
  assert.equal(last.oz, 0);

  // Disabled shake returns 0 offset
  shaker.impulse(0, 1, 0.3);
  const off = shaker.step(0.016, false);
  assert.equal(off.ox, 0);
  assert.equal(off.oz, 0);

  // 3. Non-linear Momentum Knockback curve & Boss resistance
  const vNorm = computeKnockbackVelocity({ dirX: 1, dirZ: 0, baseForce: 10, heavy: false, boss: false });
  const vBoss = computeKnockbackVelocity({ dirX: 1, dirZ: 0, baseForce: 10, heavy: false, boss: true });
  assert.ok(vNorm.x > vBoss.x * 5, 'Boss resists knockback strongly');

  let cur = { x: vNorm.x, z: vNorm.z };
  const s1 = stepKnockback(cur, 0.016);
  cur = { x: s1.nextX, z: s1.nextZ };
  const s2 = stepKnockback(cur, 0.016);
  assert.ok(s1.dx > s2.dx && s2.dx > 0, 'Knockback decelerates non-linearly (burst -> ease-out)');
  for (let i = 0; i < 60; i++) {
    const st = stepKnockback(cur, 0.016);
    cur = { x: st.nextX, z: st.nextZ };
  }
  assert.equal(cur.x, 0, 'Knockback settles cleanly to rest');

  console.log('L2 GAME FEEL TESTS PASSED (30-60MS HITSTOP, DIRECTIONAL SHAKE, NON-LINEAR KNOCKBACK)');
})();
