const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: process.env.LV_CHROMIUM_CHANNEL || 'chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.LV_GAME_URL || 'http://localhost:8080/');
    await page.locator('#btnQuickStart').click();
    await page.waitForFunction(() => __game.state === 'play');
    const result = await page.evaluate(() => {
      const g = __game, p = g.meta.p;
      // A controlled near-completion save isolates the final drop; it is not a full playthrough.
      p.opening = { finished: true };
      p.trackedRecipeId = 'rec_t1_cloak';
      p.coins = 65;
      p.goods.wood = 2;
      p.mMats = { slime_gel: 2 };
      g.enterField(1);
      g.recalc();
      g.ui.update(g);
      const before = document.getElementById('qtRegion').textContent;
      p.mMats.slime_gel = 3;
      g.ui.update(g);
      const afterInventoryChange = document.getElementById('qtRegion').textContent;
      p.mMats.slime_gel = 2;
      g.ui.update(g);
      const afterInventoryLoss = document.getElementById('qtRegion').textContent;
      const enemy = g.spawnEnemy('slime', g.player.pos.clone(), false);
      const oldRandom = Math.random;
      try { Math.random = () => 0.1; g.killEnemy(enemy); }
      finally { Math.random = oldRandom; }
      g.ui.update(g);
      return { before, afterInventoryChange, afterInventoryLoss, after: document.getElementById('qtRegion').textContent,
        slime: p.mMats.slime_gel, coins: p.coins, wood: p.goods.wood };
    });
    assert.match(result.before, /史萊姆凝膠 ×1/);
    assert.match(result.afterInventoryChange, /材料齊全/);
    assert.match(result.afterInventoryLoss, /史萊姆凝膠 ×1/);
    assert.equal(result.slime, 3);
    assert.match(result.after, /材料齊全/);
    if (process.env.LV_CRAFT_SCREENSHOT) await page.screenshot({ path: process.env.LV_CRAFT_SCREENSHOT });
    await page.evaluate(() => { __game.enterTown(); __game.ui.openPanel('workshop'); });
    const recipe = page.locator('[data-recipe-id="rec_t1_cloak"]');
    const beforeCraft = await page.evaluate(() => ({ coins: __game.meta.p.coins,
      wood: __game.meta.p.goods.wood, slime: __game.meta.p.mMats.slime_gel }));
    await recipe.getByRole('button', { name: '鍛造', exact: true }).click();
    const crafted = await page.evaluate(() => ({ coins: __game.meta.p.coins, wood: __game.meta.p.goods.wood,
      slime: __game.meta.p.mMats.slime_gel, cloak: __game.player.equip.cloak?.name,
      bag: __game.meta.p.gearBag }));
    assert.equal(crafted.coins, beforeCraft.coins - 65);
    assert.equal(crafted.wood, beforeCraft.wood - 2);
    assert.equal(crafted.slime, 0);
    assert.equal(crafted.cloak, '凝膠抗毒斗篷');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ result, crafted }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
