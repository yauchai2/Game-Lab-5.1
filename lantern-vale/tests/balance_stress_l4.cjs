const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const src = f => pathToFileURL(path.join(__dirname, '..', 'src', f)).href;

(async () => {
  const sim = await import(src('balance_sim.js'));
  const { TTK_BANDS, runTtkSuite, runExtremeStressTest } = sim;

  // 1. Automated TTK curve verification: Mob (1.5-3s), Elite (8-15s), Boss (60-120s)
  const ttk = runTtkSuite();
  console.log('TTK SIMULATION:', JSON.stringify(ttk));

  assert.equal(ttk.mob.killed, true, 'Mob must be killed');
  assert.ok(ttk.mob.ttkSec >= TTK_BANDS.mob[0] && ttk.mob.ttkSec <= TTK_BANDS.mob[1],
    `Mob TTK ${ttk.mob.ttkSec}s outside [${TTK_BANDS.mob.join(', ')}]s`);

  assert.equal(ttk.elite.killed, true, 'Elite must be killed');
  assert.ok(ttk.elite.ttkSec >= TTK_BANDS.elite[0] && ttk.elite.ttkSec <= TTK_BANDS.elite[1],
    `Elite TTK ${ttk.elite.ttkSec}s outside [${TTK_BANDS.elite.join(', ')}]s`);

  assert.equal(ttk.boss.killed, true, 'Boss must be killed');
  assert.ok(ttk.boss.ttkSec >= TTK_BANDS.boss[0] && ttk.boss.ttkSec <= TTK_BANDS.boss[1],
    `Boss TTK ${ttk.boss.ttkSec}s outside [${TTK_BANDS.boss.join(', ')}]s`);

  assert.equal(ttk.mob.nanCount + ttk.elite.nanCount + ttk.boss.nanCount, 0, 'Zero NaN across all TTK encounters');

  // 2. Extreme Build & 80-Enemy Stress Test (12 stacked affixes x 80 enemies x 600 frames)
  const stress = runExtremeStressTest();
  console.log('EXTREME STRESS:', JSON.stringify(stress));

  assert.equal(stress.nanCount, 0, 'Zero NaN under 12-affix x 80-enemy load');
  assert.equal(stress.overflowCount, 0, 'Zero damage overflow under 12-affix x 80-enemy load');
  assert.ok(stress.brambleTriggers <= stress.maxAllowedBramble,
    `Reactive trigger count ${stress.brambleTriggers} exceeded ICD ceiling ${stress.maxAllowedBramble}`);
  assert.ok(stress.avgFrameMs < 4.0,
    `Average frame simulation time ${stress.avgFrameMs}ms exceeded 4.0ms budget`);

  console.log('L4 BALANCE & EXTREME STRESS TESTS PASSED (TTK BANDS VERIFIED, 12-AFFIX x 80-ENEMY ZERO INFINITE LOOP)');
})();
