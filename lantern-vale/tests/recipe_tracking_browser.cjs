const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: process.env.LV_CHROMIUM_CHANNEL || 'chrome',
    args: process.env.LV_SOFTWARE_GL === '0' ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage(process.env.LV_NARROW ? { viewport: { width: 390, height: 844 } } : {});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.LV_GAME_URL || 'http://localhost:8080/');
    await page.locator('#btnQuickStart').click();
    await page.waitForFunction(() => __game.state === 'play');
    await page.evaluate(() => __game.ui.openPanel('workshop'));
    const track = page.locator('[data-track-recipe]').first();
    const id = await track.getAttribute('data-track-recipe');
    await track.click();
    assert.equal(await page.evaluate(() => __game.meta.p.trackedRecipeId), id);
    assert.equal(await page.locator('[data-track-recipe]').first().getAttribute('aria-pressed'), 'true');
    assert.equal(id, 'rec_t1_cloak');
    assert.match(await page.locator('[data-material-source="wood"]').getAttribute('title'), /按 F 砍伐/);
    assert.match(await page.locator('[data-material-source="coins"]').getAttribute('title'), /擊敗魔物/);
    if (process.env.LV_SOURCE_SCREENSHOT) await page.screenshot({ path: process.env.LV_SOURCE_SCREENSHOT });
    await page.locator('[data-material-source="wood"]').click();
    assert.match(await page.locator('.region-name').textContent(), /晨光草原/);
    await page.evaluate(() => __game.ui.mapDialog.close());
    await page.reload();
    await page.locator('#btnQuickStart').click();
    await page.waitForFunction(() => __game.state === 'play');
    assert.equal(await page.evaluate(() => __game.meta.p.trackedRecipeId), id);
    await page.evaluate(() => {
      const p = __game.meta.p;
      p.mMats = {};
      p.trackedRecipeId = 'rec_tusk_staff';
      __game.recalc();
      __game.ui.openPanel('workshop');
    });
    await page.locator('[data-recipe-id="rec_tusk_staff"]').scrollIntoViewIfNeeded();
    if (process.env.LV_RECIPE_SCREENSHOT) await page.screenshot({ path: process.env.LV_RECIPE_SCREENSHOT });
    await page.locator('[data-material-source="boar_tusk"]').click();
    assert.equal(await page.evaluate(() => __game.ui.mapDialog.open), true);
    assert.match(await page.locator('.region-name').textContent(), /晨光草原/);
    await page.evaluate(() => __game.ui.mapDialog.close());
    await page.evaluate(() => __game.ui.openPanel('workshop'));
    await page.locator('[data-track-recipe="rec_tusk_staff"]').click();
    assert.equal(await page.evaluate(() => __game.meta.p.trackedRecipeId), null);
    assert.deepEqual(errors, []);
    console.log('Recipe tracking persists across reload and can be cleared.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
