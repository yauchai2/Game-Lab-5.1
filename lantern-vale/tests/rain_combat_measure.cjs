const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    channel: process.env.LV_CHROMIUM_CHANNEL || 'chrome',
    args: process.env.LV_SOFTWARE_GL === '0' ? [] :
      ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.LV_GAME_URL || 'http://localhost:8080/');
    await page.locator('#btnQuickStart').click();
    await page.waitForFunction(() => __game.state === 'play');

    async function sample(leaves) {
      await page.reload();
      await page.locator('#btnQuickStart').click();
      await page.waitForFunction(() => __game.state === 'play');
      return page.evaluate(leaves => {
        const g = __game;
        g.enterField(1);
        const p = g.player;
        g.enemies = [];
        g.groundZones = [];
        g.decals = [];
        g.meta.p.weapon = 'bow';
        g.meta.p.level = 10;
        g.recalc();
        p.mana = 100;
        p.hotbar = [{ def: { id: 'rain', mana: 9, cd: 3.4 },
          mod: { weaponAllowed: true, mana: 0, cdr: 0, dmgMult: 1, area: 0, multi: 0, supports: [] } }];
        p.cds.action = p.roll = p.skillCds[0] = 0;
        p.fsm.reset();
        const x = p.pos.x + 2, z = p.pos.z;
        const enemy = g.spawnEnemy('slime', { x, z }, false);
        enemy.hp = enemy.maxHp = 100000;
        enemy.level = 10;
        g.enemies = [enemy];
        g.aim.set(x, p.y, z);
        const random = Math.random, hitEnemy = g.hitEnemy, apply = g.applyElementAt, gameRng = g.rng;
        let seed = 4242, frame = 0, casts = 0;
        const hits = [];
        Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
        g.rng = Math.random;
        g.applyElementAt = () => false;
        g.hitEnemy = function (target, hit, kx, kz, opts = {}) {
          const before = target.hp;
          const result = hitEnemy.call(this, target, hit, kx, kz, opts);
          if (target === enemy && target.hp < before) hits.push({ frame, damage: before - target.hp, kind: opts.isDoT ? 'ground' : 'wave' });
          return result;
        };
        try {
          g.castHotbar(0);
          for (frame = 1; frame <= 420; frame++) {
            if (leaves && frame === 60) enemy.pos.x += 20;
            g.updateVertical(1 / 60, { lengthSq: () => 0 });
            if (!casts && p.skillCds[0] > 0) casts = frame;
            g.updateMisc(1 / 60);
          }
          return { castFrame: casts, hits, total: hits.reduce((sum, hit) => sum + hit.damage, 0), mana: p.mana };
        } finally {
          Math.random = random;
          g.hitEnemy = hitEnemy;
          g.applyElementAt = apply;
          g.rng = gameRng;
        }
      }, leaves);
    }

    const stationary = await sample(false);
    const repeated = await sample(false);
    const departed = await sample(true);
    assert.deepEqual(repeated, stationary, 'Same seed and scenario yield identical damage and timings');
    assert.equal(stationary.castFrame, 5, '80ms startup resolves on the fifth 60Hz frame');
    assert.equal(stationary.mana, 91);
    assert.equal(stationary.hits.filter(hit => hit.kind === 'wave').length, 2);
    assert.ok(stationary.hits.some(hit => hit.kind === 'ground'));
    assert.ok(departed.total < stationary.total);
    assert.ok(departed.hits.every(hit => hit.frame < 60));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ seed: 4242, fps: 60, stationary, departed }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
