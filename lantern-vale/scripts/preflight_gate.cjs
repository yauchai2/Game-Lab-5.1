// Multi-Agent Preflight Quality Gate for Beaconfall (Lantern Vale)
// Run via: npm run gate
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const srcUrl = rel => pathToFileURL(path.resolve(ROOT, 'src', rel)).href;

const TOWN_BUILDING_PADS = [
  { name: 'guild',        x: -9.0,  z: -12.5, r: 3.0 },
  { name: 'altar',        x: 9.0,   z: -12.5, r: 2.6 },
  { name: 'tavern',       x: -14.0, z: -5.5,  r: 3.0 },
  { name: 'home',         x: -14.0, z: 6.5,   r: 2.4 },
  { name: 'blacksmith',   x: 16.8,  z: -5.5,  r: 2.5 },
  { name: 'alchemy_shop', x: -19.0, z: 0.0,   r: 2.2 },
  { name: 'library',      x: 19.0,  z: 0.0,   r: 2.2 },
  { name: 'bakery',       x: 15.5,  z: -12.0, r: 2.2 },
  { name: 'music_house',  x: 13.0,  z: 10.5,  r: 2.1 },
  { name: 'curio_house',  x: -15.5, z: -12.5, r: 2.0 },
  { name: 'fishing_hut',  x: 8.8,   z: 16.5,  r: 2.2 },
  { name: 'lighthouse',   x: 15.0,  z: 18.0,  r: 2.4 },
];

const BANNED_AUDIO_CLIPS = new Set([
  'hurt', 'death', 'jump', 'gravel', 'stone1', 'stone2', 'mine', 'shadow', 'victory',
]);

async function checkTownGeometry() {
  const THREE = await import('three');
  const { World } = await import(srcUrl('world.js'));
  const { BIOMES, mulberry32 } = await import(srcUrl('util.js'));
  const { buildTownScenery } = await import(srcUrl('town.js'));

  const world = new World(new THREE.Scene());
  world.generate(9001, BIOMES[0], { town: true, exitCount: 1 });

  for (const pad of TOWN_BUILDING_PADS) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (let dx = -pad.r; dx <= pad.r; dx += 0.6) {
      for (let dz = -pad.r; dz <= pad.r; dz += 0.6) {
        if (dx * dx + dz * dz > pad.r * pad.r) continue;
        const y = world.gh(pad.x + dx, pad.z + dz);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const span = maxY - minY;
    assert.ok(
      span <= 0.35 && maxY <= 0.6 && minY >= -0.2,
      `Town pad "${pad.name}" at (${pad.x}, ${pad.z}) is not flat: minY=${minY.toFixed(2)}, maxY=${maxY.toFixed(2)}, span=${span.toFixed(2)}`
    );
  }

  const sc = buildTownScenery({ gh: (x, z) => world.gh(x, z), rng: mulberry32(9001) });
  const lampCoords = sc.lamps.map(lp => ({ x: lp.position.x, z: lp.position.z }));
  const nonLampObs = sc.obstacles.filter(o =>
    !lampCoords.some(lp => Math.hypot(o.x - lp.x, o.z - lp.z) < 0.05)
  );

  for (const lp of lampCoords) {
    for (const o of nonLampObs) {
      const dist = Math.hypot(o.x - lp.x, o.z - lp.z);
      assert.ok(
        dist >= (o.r || 0) + 0.45,
        `Streetlamp at (${lp.x}, ${lp.z}) overlaps obstacle at (${o.x.toFixed(2)}, ${o.z.toFixed(2)}), dist=${dist.toFixed(2)}m < ${(o.r + 0.45).toFixed(2)}m`
      );
    }
  }

  const pierObstacles = [...world.obstacles, ...sc.obstacles].filter(
    o => Math.abs(o.x) < 5.0 && o.z > 15.0 && !lampCoords.some(lp => Math.hypot(o.x - lp.x, o.z - lp.z) < 0.05)
  );
  // Ignore coastal crates/stalls well outside the central pier corridor (|x| < 3.2, z > 17.5)
  const blockingPier = pierObstacles.filter(o => Math.abs(o.x) < 3.2 && o.z > 17.5);
  assert.equal(
    blockingPier.length,
    0,
    `Pier corridor has ${blockingPier.length} blocking obstacle(s): ${JSON.stringify(blockingPier)}`
  );

  world.clear();
  console.log('[GATE 1/4] PASS: Town geometry (12 pads flat, zero lamp overlaps, pier clear)');
}

async function checkAudioSanity() {
  const { FOOTSTEPS, SFX } = await import(srcUrl('action_audio.js'));

  for (const [surface, clips] of Object.entries(FOOTSTEPS)) {
    for (const clip of clips) {
      assert.ok(
        !BANNED_AUDIO_CLIPS.has(clip),
        `FOOTSTEPS.${surface} uses banned clip "${clip}"`
      );
    }
  }

  for (const [cue, def] of Object.entries(SFX)) {
    const samples = def.slice(1);
    for (const clip of samples) {
      assert.ok(
        !BANNED_AUDIO_CLIPS.has(clip),
        `SFX.${cue} uses banned clip "${clip}"`
      );
    }
  }

  const audioSrc = fs.readFileSync(path.resolve(ROOT, 'src', 'audio.js'), 'utf8');
  assert.ok(audioSrc.includes('const CLIP_GAIN ='), 'src/audio.js missing CLIP_GAIN RMS normalization table');
  const lpMatch = audioSrc.match(/stepSoft\.frequency\.value\s*=\s*(\d+)/);
  assert.ok(lpMatch && Number(lpMatch[1]) <= 2000, 'src/audio.js stepSoft lowpass must be <= 2000 Hz');
  assert.ok(audioSrc.includes('fadeIn') && audioSrc.includes('fadeOut'), 'src/audio.js missing anti-click fadeIn/fadeOut envelope');

  console.log('[GATE 2/4] PASS: Audio blacklist, CLIP_GAIN RMS normalization & stepBus lowpass');
}

function runSuite(label, scripts) {
  for (const rel of scripts) {
    execFileSync(process.execPath, [path.resolve(ROOT, rel)], {
      cwd: ROOT,
      stdio: 'pipe',
      env: process.env,
    });
  }
  console.log(`[${label}] PASS: ${scripts.length} scripts green`);
}

(async () => {
  await checkTownGeometry();
  await checkAudioSanity();
  runSuite('GATE 3/4', [
    'tests/combat_core_l1.cjs',
    'tests/game_feel_l2.cjs',
    'tests/affix_synergy_l3.cjs',
    'tests/balance_stress_l4.cjs',
    'tests/mmo_loop_l1.cjs',
    'tests/mmo_fever_l2.cjs',
  ]);
  runSuite('GATE 4/4', [
    'tests/save_migration.cjs',
    'tests/flame_logic.cjs',
    'tests/lore_logic.cjs',
    'tests/wick_logic.cjs',
    'tests/audio_music.cjs',
    'tests/logic_verify.cjs',
    'tests/playtest_review.cjs',
  ]);
  console.log('ALL PREFLIGHT GATES PASSED (Geometry + Audio + L1-L4 Evolution + Core Offline Regression)');
})().catch(err => {
  console.error('PREFLIGHT GATE FAILED:', err?.message || err);
  if (err?.stdout) console.error(String(err.stdout));
  if (err?.stderr) console.error(String(err.stderr));
  process.exit(1);
});
