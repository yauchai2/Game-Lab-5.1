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
    const base = process.env.LV_GAME_URL || 'http://localhost:8080/';

    async function sample(kind, moving) {
      await page.goto(base);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.locator('#btnQuickStart').click();
      await page.waitForFunction(() => __game.state === 'play');
      return page.evaluate(({ kind, moving }) => {
        const g = __game;
        const random = Math.random, oldUpdateEnemies = g.updateEnemies, oldApply = g.applyElementAt;
        Math.random = () => 0.5;
        try {
          g.enterField(1);
          g.rng = Math.random; g.time = 0; g.hitstop = 0; g.weather.isRaining = false;
          const p = g.player;
          g.enemies = []; g.groundZones = []; g.decals = [];
          g.meta.p.weapon = 'bow'; g.meta.p.level = 10; g.recalc();
          p.mana = p.stats.mana;
          p.hotbar = [{ def: { id: 'rain', mana: 9, cd: 3.4 },
            mod: { weaponAllowed: true, mana: 0, cdr: 0, dmgMult: 1, area: 0, multi: 0, supports: [] } }];
          p.cds.action = p.roll = p.skillCds[0] = 0; p.fsm.reset();
          const x = p.pos.x + 2, z = p.pos.z;
          const enemy = g.spawnEnemy(kind === 'boss' ? 'stag' : 'slime', { x, z }, kind === 'elite');
          const naturalHp = enemy.maxHp;
          enemy.hp = enemy.maxHp = 1000000;
          enemy.level = 10;
          g.enemies = [enemy];
          g.ray.ray.intersectPlane = (plane, point) => point.set(x, p.y, z);
          g.updateEnemies = () => {};
          g.applyElementAt = () => false;
          const casts = [], hits = [], originalHit = g.hitEnemy, originalCast = g.execPuzzleSkill;
          let frame = 0;
          g.execPuzzleSkill = function (id, ...args) {
            if (id === 'rain' && !args[2]) casts.push(frame);
            return originalCast.call(this, id, ...args);
          };
          g.hitEnemy = function (target, hit, kx, kz, opts = {}) {
            const before = target.hp;
            const result = originalHit.call(this, target, hit, kx, kz, opts);
            if (target === enemy && target.hp < before) hits.push({ frame, damage: before - target.hp, kind: opts.isDoT ? 'ground' : 'wave' });
            return result;
          };
          for (frame = 1; frame <= 1200; frame++) {
            enemy.pos.x = x + (moving ? Math.min(8, frame / 60 * 1.5) : 0);
            enemy.pos.z = z;
            if (p.skillCds[0] <= 0 && p.cds.action <= 0 && p.mana >= 9 && !p.fsm.activePayload) {
              g.aim.set(x, p.y, z);
              g.castHotbar(0);
            }
            g.update(1 / 60);
          }
          const total = hits.reduce((sum, hit) => sum + hit.damage, 0);
          return { kind, moving, naturalHp, total, dps: Number((total / 20).toFixed(2)), casts, hits: hits.length, mana: Number(p.mana.toFixed(2)) };
        } finally {
          Math.random = random;
          g.updateEnemies = oldUpdateEnemies;
          g.applyElementAt = oldApply;
        }
      }, { kind, moving });
    }
    const rows = [];
    for (const kind of ['normal', 'elite', 'boss']) {
      rows.push(await sample(kind, false));
      rows.push(await sample(kind, true));
    }
    const repeat = await sample('normal', false);
    assert.deepEqual(repeat, rows[0], 'The fixed-seed full update loop is repeatable');
    for (const row of rows) {
      assert.ok(row.casts.length >= 2 && row.hits > 0 && row.total > 0, JSON.stringify(row));
      assert.ok(Number.isFinite(row.dps) && row.mana >= 0);
    }
    for (let i = 0; i < rows.length; i += 2) {
      assert.ok(rows[i + 1].total < rows[i].total, rows[i].kind + ' moving target takes less damage');
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ randomValue: 0.5, durationSec: 20, fps: 60, rows }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
