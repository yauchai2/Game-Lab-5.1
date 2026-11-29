const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    channel: process.env.LV_CHROMIUM_CHANNEL || 'chrome',
    args: process.env.LV_SOFTWARE_GL === '0' ? [] :
      ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const narrow = process.env.LV_STABILITY_MOBILE === '1';
    const page = await browser.newPage({
      viewport: narrow ? { width: 390, height: 844 } : { width: 1280, height: 820 },
      hasTouch: narrow, isMobile: narrow,
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.LV_GAME_URL || 'http://localhost:8080/');
    await page.locator('#btnQuickStart').click();
    await page.waitForFunction(() => __game.zone === 'town' && __game.state === 'play');
    const combatBuffer = await page.evaluate(() => {
      const g = __game, p = g.player;
      const hotbar = p.hotbar;
      p.hotbar = []; // Use the standard bolt, independent of the equipped gems.
      const attempts = [];
      const playCue = g.audio.sfx.bind(g.audio);
      g.audio.sfx = (name, ...args) => {
        if (name === 'bolt' || name === 'roll') attempts.push(name);
        return playCue(name, ...args);
      };
      const step = frames => {
        for (let i = 0; i < frames; i++) g.update(0.01);
      };
      try {
        p.cds.atk = p.cds.action = 0.125;
        g.castHotbar(0);
        g.mouse.l = true;
        step(1);
        const retained = p.inputBuf?.kind;
        step(23);
        g.mouse.l = false;
        const skillCues = attempts.splice(0);
        p.cds.atk = p.cds.action = 0;
        p.cds.roll = 0.08;
        p.cds.bolt = 0;
        g.tryRoll();
        g.castHotbar(0);
        const pendingRoll = p.inputBuf?.kind;
        step(10);
        const rollCues = attempts.splice(0);
        p.roll = 0;
        p.cds.action = 0.18;
        g.castHotbar(0);
        step(15);
        const expired = !p.inputBuf;
        step(5);
        return { retained, skillCues, pendingRoll, rollCues, expired, lateCues: attempts };
      } finally {
        g.mouse.l = false;
        g.audio.sfx = playCue;
        p.hotbar = hotbar;
      }
    });
    assert.deepEqual(combatBuffer, {
      retained: 'skill', skillCues: ['bolt'], pendingRoll: 'roll', rollCues: ['roll'],
      expired: true, lateCues: [],
    });
    const boltTiming = await page.evaluate(() => {
      const g = __game, p = g.player, saved = p.hotbar, savedWeapon = g.meta.p.weapon;
      const create = g.fireProj, casts = [];
      g.fireProj = function (...args) { casts.push(args); return create.apply(this, args); };
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      const setup = (board) => {
        p.hotbar = board; g.meta.p.weapon = 'staff'; p.mana = 100;
        p.cds.action = p.cds.bolt = p.cds.roll = p.roll = 0; p.skillCds[0] = 0;
        p.air = p.climbing = false; p.stamina = p.maxStamina; p.fsm.reset(); casts.length = 0;
      };
      try {
        const board = [{ def: { id: 'bolt', mana: 6, cd: 1.35 }, mod: { weaponAllowed: true, mana: 0, cdr: 0, dmgMult: 1, area: 0, multi: 0, pierce: 0, supports: [] } }];
        return [[], board].map(slots => {
          setup(slots); g.castHotbar(0); tick(0.07);
          const startup = { casts: casts.length, mana: p.mana, cd: slots.length ? p.skillCds[0] : p.cds.bolt };
          tick(0.011);
          const active = { casts: casts.length, mana: p.mana, cd: slots.length ? p.skillCds[0] : p.cds.bolt };
          tick(0.2); const total = casts.length;
          setup(slots); g.castHotbar(0); tick(0.03); g.tryRoll(); tick(0.1);
          const canceled = { casts: casts.length, mana: p.mana, cd: slots.length ? p.skillCds[0] : p.cds.bolt };
          setup(slots); g.castHotbar(0); p.mana = 0; tick(0.081);
          const insufficient = { casts: casts.length, mana: p.mana, cd: slots.length ? p.skillCds[0] : p.cds.bolt };
          setup(slots); g.castHotbar(0); p.hotbar = [{ def: { id: 'wisp' }, mod: {} }]; tick(0.081);
          const replaced = { casts: casts.length, mana: p.mana };
          return { startup, active, total, canceled, insufficient, replaced };
        });
      } finally { p.hotbar = saved; g.meta.p.weapon = savedWeapon; g.fireProj = create; g.enterTown(); }
    });
    for (const [index, result] of boltTiming.entries()) {
      assert.deepEqual(result.startup, { casts: 0, mana: 100, cd: 0 });
      assert.equal(result.active.casts, 1);
      assert.equal(result.active.mana, index ? 94 : 92);
      assert.ok(result.active.cd > 0);
      assert.equal(result.total, 1);
      assert.deepEqual(result.canceled, { casts: 0, mana: 100, cd: 0 });
      assert.deepEqual(result.insufficient, { casts: 0, mana: 0, cd: 0 });
      assert.deepEqual(result.replaced, { casts: 0, mana: 100 });
    }
    const slamTiming = await page.evaluate(() => {
      const g = __game, p = g.player, saved = p.hotbar, savedWeapon = g.meta.p.weapon;
      const savedSkill = p.skills.slam, originalRing = g.shockRing;
      const target = g.spawnEnemy('slime', { x: p.pos.x, z: p.pos.z + 1 }, false);
      let impacts = 0;
      g.shockRing = function (...args) { impacts++; return originalRing.apply(this, args); };
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      const setup = slots => {
        p.hotbar = slots; p.skills.slam = true; g.meta.p.weapon = 'shield'; p.mana = 100;
        p.cds.action = p.cds.slam = p.cds.roll = p.roll = 0; p.skillCds[1] = 0;
        p.air = p.climbing = false; p.stamina = p.maxStamina; p.fsm.reset();
        target.hp = target.maxHp = 10000; target.pos.set(p.pos.x, p.y, p.pos.z + 1);
        g.enemies = [target]; g.aim.copy(target.pos); impacts = 0;
      };
      try {
        const board = [null, { def: { id: 'slam', mana: 0, cd: 4.2 }, mod: { weaponAllowed: true, mana: 0, cdr: 0, dmgMult: 1, area: 0, multi: 0, supports: [] } }];
        return [[], board].map(slots => {
          setup(slots); g.castHotbar(1); tick(0.07);
          const startup = { impacts, hp: target.hp, mana: p.mana, cd: slots.length ? p.skillCds[1] : p.cds.slam };
          tick(0.011);
          const active = { impacts, damaged: target.hp < 10000, mana: p.mana, cd: slots.length ? p.skillCds[1] : p.cds.slam };
          tick(0.2); const total = impacts;
          setup(slots); g.castHotbar(1); tick(0.03); g.tryRoll(); tick(0.1);
          const canceled = { impacts, hp: target.hp, mana: p.mana, cd: slots.length ? p.skillCds[1] : p.cds.slam };
          return { startup, active, total, canceled };
        });
      } finally { p.hotbar = saved; p.skills.slam = savedSkill; g.meta.p.weapon = savedWeapon; g.shockRing = originalRing; g.enterTown(); }
    });
    for (const result of slamTiming) {
      assert.deepEqual(result.startup, { impacts: 0, hp: 10000, mana: 100, cd: 0 });
      assert.equal(result.active.impacts, 1);
      assert.equal(result.active.damaged, true);
      assert.equal(result.active.mana, 100);
      assert.ok(result.active.cd > 0);
      assert.equal(result.total, 1);
      assert.deepEqual(result.canceled, { impacts: 0, hp: 10000, mana: 100, cd: 0 });
    }
    const wispTiming = await page.evaluate(() => {
      const g = __game, p = g.player, saved = p.hotbar;
      const board = [{ def: { id: 'wisp', mana: 10, cd: 10 }, mod: { weaponAllowed: true, mana: 0, cdr: 0, dmgMult: 1, area: 0, multi: 0, supports: [] } }];
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      const prepare = () => {
        p.hotbar = board; p.mana = 100; p.cds.action = p.cds.roll = p.roll = 0;
        p.skillCds[0] = 0; p.air = p.climbing = false; p.stamina = p.maxStamina; p.fsm.reset();
      };
      try {
        prepare(); const original = p.wisps;
        g.castHotbar(0); tick(0.07);
        const startup = { same: p.wisps === original, mana: p.mana, cd: p.skillCds[0] };
        tick(0.011);
        const active = { count: p.wisps.length, mana: p.mana, cd: p.skillCds[0] };
        const firstWisps = p.wisps;
        tick(0.2); const once = p.wisps === firstWisps;
        prepare(); const retained = p.wisps; g.castHotbar(0); tick(0.03); g.tryRoll(); tick(0.1);
        const canceled = { same: p.wisps === retained, mana: p.mana, cd: p.skillCds[0] };
        prepare(); g.castHotbar(0); p.mana = 0; tick(0.081);
        const insufficient = { same: p.wisps === retained, mana: p.mana, cd: p.skillCds[0] };
        prepare(); g.castHotbar(0); p.hotbar = []; tick(0.081);
        const replaced = { same: p.wisps === retained, mana: p.mana, cd: p.skillCds[0] };
        return { startup, active, once, canceled, insufficient, replaced };
      } finally { p.hotbar = saved; g.enterTown(); }
    });
    assert.deepEqual(wispTiming.startup, { same: true, mana: 100, cd: 0 });
    assert.equal(wispTiming.active.count, 3);
    assert.equal(wispTiming.active.mana, 90);
    assert.ok(wispTiming.active.cd > 0);
    assert.equal(wispTiming.once, true);
    assert.deepEqual(wispTiming.canceled, { same: true, mana: 100, cd: 0 });
    assert.deepEqual(wispTiming.insufficient, { same: true, mana: 0, cd: 0 });
    assert.deepEqual(wispTiming.replaced, { same: true, mana: 100, cd: 0 });
    const fallbackWispTiming = await page.evaluate(() => {
      const g = __game, p = g.player, saved = p.hotbar, unlocked = p.skills.wisp;
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      const prepare = () => {
        p.hotbar = []; p.skills.wisp = true; p.mana = 100;
        p.cds.action = p.cds.roll = p.cds.wisp = p.roll = p.skillCds[2] = 0;
        p.air = p.climbing = false; p.stamina = p.maxStamina; p.fsm.reset();
      };
      try {
        prepare(); const original = p.wisps; g.castHotbar(2); tick(0.07);
        const startup = { same: p.wisps === original, mana: p.mana, cd: p.cds.wisp };
        tick(0.011); const active = { count: p.wisps.length, mana: p.mana, cd: p.cds.wisp };
        const current = p.wisps; tick(0.2); const once = p.wisps === current;
        prepare(); g.castHotbar(2); tick(0.03); g.tryRoll(); tick(0.1);
        const canceled = { same: p.wisps === current, mana: p.mana, cd: p.cds.wisp };
        prepare(); g.castHotbar(2); p.hotbar = [null, null, { def: { id: 'bolt' }, mod: {} }]; tick(0.081);
        const replaced = { same: p.wisps === current, cd: p.cds.wisp };
        prepare(); p.skills.wisp = false; g.castHotbar(2); tick(0.081);
        const locked = { same: p.wisps === current, cd: p.cds.wisp };
        prepare(); g.castHotbar(2); p.cds.wisp = 1; tick(0.081);
        const cooling = { same: p.wisps === current, cd: p.cds.wisp };
        return { startup, active, once, canceled, replaced, locked, cooling };
      } finally { p.hotbar = saved; p.skills.wisp = unlocked; g.enterTown(); }
    });
    assert.deepEqual(fallbackWispTiming.startup, { same: true, mana: 100, cd: 0 });
    assert.equal(fallbackWispTiming.active.count, 3);
    assert.equal(fallbackWispTiming.active.mana, 100);
    assert.ok(fallbackWispTiming.active.cd > 0);
    assert.equal(fallbackWispTiming.once, true);
    assert.deepEqual(fallbackWispTiming.canceled, { same: true, mana: 100, cd: 0 });
    assert.deepEqual(fallbackWispTiming.replaced, { same: true, cd: 0 });
    assert.deepEqual(fallbackWispTiming.locked, { same: true, cd: 0 });
    assert.deepEqual(fallbackWispTiming.cooling, { same: true, cd: 1 });
    const rainTiming = await page.evaluate(() => {
      const g = __game, p = g.player, saved = p.hotbar, originalWeapon = g.meta.p.weapon;
      const board = [{ def: { id: 'rain', mana: 9, cd: 3.4 }, mod: { weaponAllowed: true, mana: 0, cdr: 0, dmgMult: 1, area: 0, multi: 0, supports: [] } }];
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      const prepare = () => {
        p.hotbar = board; g.meta.p.weapon = 'bow'; p.mana = 100;
        p.cds.action = p.cds.roll = p.roll = p.skillCds[0] = 0;
        p.air = p.climbing = false; p.stamina = p.maxStamina; p.fsm.reset();
      };
      try {
        prepare(); let base = g.decals.length; g.castHotbar(0); tick(0.07);
        const startup = { decals: g.decals.length - base, mana: p.mana, cd: p.skillCds[0] };
        tick(0.011);
        const active = { decals: g.decals.length - base, mana: p.mana, cd: p.skillCds[0] };
        tick(0.2); const after = g.decals.length - base;
        prepare(); base = g.decals.length; g.castHotbar(0); tick(0.03); g.tryRoll(); tick(0.1);
        const canceled = { decals: g.decals.length - base, mana: p.mana, cd: p.skillCds[0] };
        prepare(); base = g.decals.length; g.castHotbar(0); p.hotbar = []; tick(0.081);
        const replaced = { decals: g.decals.length - base, mana: p.mana, cd: p.skillCds[0] };
        prepare(); board[0].mod.rainLane = true; base = g.decals.length; g.castHotbar(0); tick(0.081);
        const lane = { decals: g.decals.length - base, mana: p.mana };
        return { startup, active, after, canceled, replaced, lane };
      } finally { p.hotbar = saved; g.meta.p.weapon = originalWeapon; g.enterTown(); }
    });
    assert.deepEqual(rainTiming.startup, { decals: 0, mana: 100, cd: 0 });
    assert.equal(rainTiming.active.decals, 2);
    assert.equal(rainTiming.active.mana, 91);
    assert.ok(rainTiming.active.cd > 0);
    assert.equal(rainTiming.after, 2);
    assert.deepEqual(rainTiming.canceled, { decals: 0, mana: 100, cd: 0 });
    assert.deepEqual(rainTiming.replaced, { decals: 0, mana: 100, cd: 0 });
    assert.deepEqual(rainTiming.lane, { decals: 3, mana: 91 });
    const meleeTiming = await page.evaluate(() => {
      const g = __game, p = g.player;
      const originalWeapon = g.meta.p.weapon;
      const origin = p.pos.clone();
      const target = g.spawnEnemy('slime', { x: origin.x, z: origin.z + 1.5 }, false);
      const missDistance = 8;
      let hits = 0;
      const hitEnemy = g.hitEnemy;
      g.hitEnemy = function (enemy, ...args) {
        if (enemy === target && args[3]?.isMelee) hits++;
        return hitEnemy.call(this, enemy, ...args);
      };
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      const prepare = weapon => {
        g.meta.p.weapon = weapon;
        p.pos.copy(origin); p.y = g.world.gh(origin.x, origin.z);
        p.air = p.climbing = false;
        p.roll = p.swingCount = p.cds.action = p.cds.atk = p.cds.roll = 0;
        p.inputBuf = null; p.stamina = p.maxStamina; p.fsm.reset();
        target.pos.set(origin.x, p.y, origin.z + 1.5);
        target.hp = target.maxHp = 1000;
        g.aim.copy(target.pos);
        hits = 0;
      };
      try {
        return ['blades', 'shield'].map(weapon => {
          prepare(weapon);
          g.tryAttack();
          tick(0.05);
          const startup = { hits, hp: target.hp };
          tick(0.011);
          const active = { hits, damaged: target.hp < 1000 };
          tick(0.02);
          tick(0.12);
          const after = hits;
          prepare(weapon);
          g.tryAttack();
          tick(0.03);
          g.tryRoll();
          tick(0.12);
          const canceled = { hits, hp: target.hp, rolled: p.roll > 0 };
          prepare(weapon);
          g.tryAttack();
          target.pos.z = origin.z + missDistance;
          tick(0.08);
          const movedOut = hits;
          prepare(weapon);
          g.tryAttack();
          tick(0.03);
          // Developer cooldown bypass must not replace an uncommitted swing.
          p.cds.atk = p.cds.action = 0;
          g.tryAttack();
          tick(0.031);
          const overlap = { hits, swings: p.swingCount, queued: p.inputBuf?.kind };
          return { weapon, startup, active, after, canceled, movedOut, overlap };
        });
      } finally {
        g.hitEnemy = hitEnemy;
        g.meta.p.weapon = originalWeapon;
        g.enterTown();
      }
    });
    for (const result of meleeTiming) {
      assert.deepEqual(result, {
        weapon: result.weapon, startup: { hits: 0, hp: 1000 }, active: { hits: 1, damaged: true },
        after: 1, canceled: { hits: 0, hp: 1000, rolled: true }, movedOut: 0,
        overlap: { hits: 1, swings: 1, queued: 'attack' },
      }, result.weapon + ' resolves only on the active frame');
    }
    const bowTiming = await page.evaluate(() => {
      const g = __game, p = g.player, originalWeapon = g.meta.p.weapon;
      const fired = [], fire = g.fireProj;
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      g.fireProj = function (...args) { fired.push(args); return fire.apply(this, args); };
      const prepare = () => {
        g.meta.p.weapon = 'bow'; p.souls.combat = null;
        p.air = p.climbing = false; p.roll = p.cds.action = p.cds.atk = p.cds.roll = 0;
        p.inputBuf = null; p.stamina = p.maxStamina; p.fsm.reset(); fired.length = 0;
      };
      try {
        prepare(); g.tryAttack(); tick(0.05); const before = fired.length;
        tick(0.011); const active = fired.length; tick(0.2); const after = fired.length;
        prepare(); g.tryAttack(); tick(0.03); g.tryRoll(); tick(0.12); const canceled = fired.length;
        prepare(); g.tryAttack(); g.enterTown(); tick(0.12); const changedRoom = fired.length;
        return { before, active, after, canceled, changedRoom };
      } finally { g.fireProj = fire; g.meta.p.weapon = originalWeapon; g.enterTown(); }
    });
    assert.deepEqual(bowTiming, { before: 0, active: 1, after: 1, canceled: 0, changedRoom: 0 });
    const aerialTiming = await page.evaluate(() => {
      const g = __game, p = g.player, originalWeapon = g.meta.p.weapon;
      const originalHit = g.hitEnemy, originalFire = g.fireProj;
      let hits = 0, arrows = 0;
      const target = g.spawnEnemy('slime', { x: p.pos.x, z: p.pos.z + 1.4 }, false);
      g.hitEnemy = function (enemy, hit, x, z, opts) {
        if (enemy === target && opts?.isMelee) hits++;
        return originalHit.call(this, enemy, hit, x, z, opts);
      };
      g.fireProj = function (...args) { arrows++; return originalFire.apply(this, args); };
      const tick = dt => g.updateVertical(dt, { lengthSq: () => 0 });
      const setup = weapon => {
        g.meta.p.weapon = weapon; p.souls.combat = p.souls.mobility = null;
        g.enemies = [target];
        p.pos.y = p.y = g.world.gh(p.pos.x, p.pos.z) + 3; p.air = true;
        p.vy = 0; p.climbing = p.gliding = p.plunge = false;
        p.roll = p.cds.action = p.cds.atk = p.cds.roll = 0; p.swingCount = 0;
        p.stamina = p.maxStamina; p.inputBuf = null; p.fsm.reset();
        target.pos.set(p.pos.x, p.y, p.pos.z + 1.4); target.hp = target.maxHp = 1000;
        g.aim.copy(target.pos); hits = arrows = 0;
      };
      try {
        return ['bow', 'blades', 'shield'].map(weapon => {
          setup(weapon); g.tryAttack(); tick(0.05);
          const before = { hits, arrows };
          tick(0.011); const active = { hits, arrows };
          tick(0.1); const after = { hits, arrows };
          setup(weapon); g.tryAttack();
          p.y = p.pos.y = g.world.gh(p.pos.x, p.pos.z) + 0.001; p.vy = -1;
          tick(0.01); tick(0.1);
          const landing = { hits, arrows, grounded: !p.air };
          setup(weapon); g.tryAttack(); g.loadRoom(g.depth, null); tick(0.1);
          const transition = { hits, arrows };
          setup(weapon); p.gliding = true; p.vy = -1; g.keys[' '] = true;
          g.tryAttack(); tick(0.061);
          const glide = { plunged: p.plunge, arrows };
          tick(0.01);
          glide.stillPlunging = p.plunge && p.vy < -10 && !p.gliding;
          delete g.keys[' '];
          setup(weapon); p.gliding = true; p.vy = -1;
          g.tryAttack(); tick(0.061);
          const stoppedGlide = p.plunge;
          return { weapon, before, active, after, landing, transition, glide, stoppedGlide };
        });
      } finally {
        delete g.keys[' ']; g.hitEnemy = originalHit; g.fireProj = originalFire; g.meta.p.weapon = originalWeapon;
        g.enterTown();
      }
    });
    for (const result of aerialTiming) {
      const expected = result.weapon === 'bow' ? { hits: 0, arrows: 1 } : { hits: 1, arrows: 0 };
      assert.deepEqual(result.before, { hits: 0, arrows: 0 }, result.weapon + ' startup');
      assert.deepEqual(result.active, expected, result.weapon + ' active');
      assert.deepEqual(result.after, expected, result.weapon + ' resolves once');
      assert.deepEqual(result.landing, { hits: 0, arrows: 0, grounded: true });
      assert.deepEqual(result.transition, { hits: 0, arrows: 0 });
      assert.equal(result.glide.plunged, result.weapon !== 'bow');
      assert.equal(result.glide.stillPlunging, result.weapon !== 'bow');
      assert.equal(result.glide.arrows, result.weapon === 'bow' ? 1 : 0);
      assert.equal(result.stoppedGlide, false);
    }
    const key = await page.evaluate(() => {
      const g = __game;
      g.meta.p.level = 17;
      g.meta.p.keys = 0;
      g.meta.p.storyQuests = {
        claimedMain: ['mq_1', 'mq_2'], claimedSide: [],
        stats: { houses: [], kill: 15 },
      };
      g.meta.save();
      localStorage.setItem('lv_profile_job_4', JSON.stringify({ level: 7 }));
      return g.meta.key;
    });
    await page.locator('#dockQuest').click();
    await page.getByRole('heading', { name: '星火試煉' }).waitFor();
    await page.getByText('全部章節', { exact: true }).click();
    await page.getByText('第四章 · 屋舍秘聞', { exact: true }).waitFor();
    await page.getByText('全部章節', { exact: true }).click();
    const shots = process.env.LV_STABILITY_SHOTS;
    if (shots) await page.screenshot({ path: path.join(shots, narrow ? 'beaconfall-quest-mobile.png' : 'beaconfall-quest-review.png') });
    await page.locator('[data-claim-story="main:mq_3"]').click();
    await page.getByRole('heading', { name: '屋舍秘聞' }).waitFor();
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).keys, key), 1);
    await page.keyboard.press('Escape');

    const landing = await page.evaluate(() => {
      const g = __game;
      const spot = g.spots.find(item => g.world.isWalk(item.x, item.z));
      g.player.pos.set(spot.x, g.world.gh(spot.x, spot.z), spot.z);
      g.enterInterior('lighthouse');
      if (!g.interior) throw new Error('Missing lighthouse interior');
      const saved = JSON.parse(localStorage.getItem(g.meta.key));
      saved.coins += 7;
      localStorage.setItem(g.meta.key, JSON.stringify(saved));
      g.saveLogoutLocation();
      if (JSON.parse(localStorage.getItem(g.meta.key)).coins !== saved.coins) {
        throw new Error('Location autosave overwrote newer character progress');
      }
      return g.meta.p.lastLocation;
    });
    await page.reload();
    await page.locator('#btnQuickStart').click();
    await page.waitForFunction(() => __game.zone === 'town');
    const restored = await page.evaluate(() => {
      const g = __game;
      g.player.cds.action = g.player.cds.atk = 0;
      g.tryAttack();
      return { x: g.player.pos.x, z: g.player.pos.z, keys: g.meta.p.keys, action: g.player.fsm.state };
    });
    assert.ok(Math.hypot(restored.x - landing.x, restored.z - landing.z) < 0.05, 'Reload returns to the exterior coordinates');
    assert.equal(restored.keys, 1);
    assert.equal(restored.action, 'ATTACK');
    await page.evaluate(() => __game.ui.returnToCharSelect());
    assert.equal(await page.evaluate(() => __game.state), 'title');
    await page.locator('#btnAccount').click();
    await page.locator('.account-tools summary').click();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#btnAcctExport').click();
    await page.locator('#acctMsg').getByText('已複製存檔備份碼。').waitFor();
    const backup = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(Object.keys(JSON.parse(backup).slots[0].jobs).length, 2);
    await page.locator('#btnDelChar').click();
    await page.locator('#delCharJobs').getByText(/Lv.17/).waitFor();
    await page.locator('#delCharJobs').getByText(/Lv.7/).waitFor();
    if (shots) await page.screenshot({ path: path.join(shots, narrow ? 'beaconfall-slots-mobile.png' : 'beaconfall-slots-review.png') });
    await page.keyboard.press('Escape');
    await page.locator('#delCharModal').waitFor({ state: 'hidden' });
    assert.ok(await page.evaluate(key => localStorage.getItem(key), key), 'Cancel preserves progress');
    await page.locator('#btnDelChar').click();
    await page.locator('#btnDelConfirm').click();
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), null);
    assert.equal(await page.evaluate(() => localStorage.getItem('lv_profile_job_4')), null);
    await page.locator('#btnAcctImport').click();
    await page.locator('#textDialog textarea').fill(backup);
    await page.getByRole('button', { name: '還原角色欄位' }).click();
    await page.locator('#textDialog').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).level, key), 17);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lv_profile_job_4')).level), 7);
    assert.deepEqual(errors, []);
    console.log('Passed quest reward, outdoor restore, live attack state, and multi-job slot delete.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
