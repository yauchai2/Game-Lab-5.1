const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const src = f => pathToFileURL(path.join(__dirname, '..', 'src', f)).href;

(async () => {
  const syn = await import(src('affix_synergy.js'));
  const loot = await import(src('loot.js'));
  const { AFFIX_CATEGORY, MAX_MORE_PRODUCT, REACTIVE_TRIGGER_ICD, classifyBoon, evaluateSynergyBuckets } = syn;

  // 1. Orthogonality coverage: all 3 categories exist in BOONS
  const tagged = loot.BOONS.map(classifyBoon);
  const byCat = {
    [AFFIX_CATEGORY.STAT_BOOST]: tagged.filter(b => b.category === AFFIX_CATEGORY.STAT_BOOST).length,
    [AFFIX_CATEGORY.MECHANICAL_MOD]: tagged.filter(b => b.category === AFFIX_CATEGORY.MECHANICAL_MOD).length,
    [AFFIX_CATEGORY.CONDITIONAL_TRIGGER]: tagged.filter(b => b.category === AFFIX_CATEGORY.CONDITIONAL_TRIGGER).length,
  };
  assert.ok(byCat.STAT_BOOST >= 3 && byCat.MECHANICAL_MOD >= 4 && byCat.CONDITIONAL_TRIGGER >= 4,
    `All 3 orthogonal affix categories well represented: ${JSON.stringify(byCat)}`);

  // 2. Build choice tension: 500 random 3-choice rolls ALWAYS yield >= 2 distinct orthogonal categories
  let seed = 1337;
  const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 500; i++) {
    const picks = loot.rollBoons(rng, [], { slam: true, wisp: true }, 3);
    assert.equal(picks.length, 3);
    const cats = new Set(picks.map(p => p.category));
    assert.ok(cats.size >= 2, `Roll #${i} must offer >= 2 orthogonal categories, got ${[...cats]}`);
  }

  // 3. Bucket isolation: Increased (additive) vs More (multiplicative) & anti-explosion cap
  const baseEval = evaluateSynergyBuckets(['swift', 'sharp', 'sharp'], {});
  // swift (+12%) + sharp (+15%) + sharp (+15%) = +42% additive (1.42x), More = 1.0x
  assert.ok(Math.abs(baseEval.increasedMult - 1.42) < 1e-6, 'Increased stacks additively');
  assert.equal(baseEval.cappedMoreProduct, 1);

  const mixedEval = evaluateSynergyBuckets(['swift', 'glass', 'gale'], { postRoll: true });
  // Increased: 1.12; More: 1.30 * 1.35 = 1.755; Total = 1.12 * 1.755 = 1.9656
  assert.ok(Math.abs(mixedEval.cappedMoreProduct - 1.755) < 1e-6, 'More buckets multiply independently');
  assert.ok(Math.abs(mixedEval.totalMultiplier - 1.12 * 1.755) < 1e-6);

  // 12 stacked More-heavy affixes never exceed MAX_MORE_PRODUCT ceiling
  const stacked = evaluateSynergyBuckets(['glass', 'glass', 'glass', 'glass', 'glass', 'gale', 'gale', 'gale'], { postRoll: true });
  assert.equal(stacked.cappedMoreProduct, MAX_MORE_PRODUCT, 'Stacked More multipliers strictly capped at MAX_MORE_PRODUCT');

  // 4. Conditional trigger ICD prevents infinite reactive loops
  const t1 = evaluateSynergyBuckets(['bramble'], { onHit: true, now: 10.0, lastBrambleAt: 9.0 });
  assert.equal(t1.triggers.thornsPulse, true, 'Thorns fires when ICD elapsed');
  const t2 = evaluateSynergyBuckets(['bramble'], { onHit: true, now: 10.0 + REACTIVE_TRIGGER_ICD * 0.5, lastBrambleAt: 10.0 });
  assert.equal(t2.triggers.thornsPulse, false, 'Thorns blocked inside ICD window');

  console.log('L3 AFFIX SYNERGY TESTS PASSED (ORTHOGONAL 3-CHOICE TENSION, INCREASED/MORE ISOLATION, CAP & ICD)');
})();
