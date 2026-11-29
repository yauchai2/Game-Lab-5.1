// Test the shipped recordings, gain controls and track changes in the built game.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    channel: process.env.LV_CHROMIUM_CHANNEL || 'chrome',
    executablePath: process.env.PW_CHROMIUM || undefined,
    args: process.env.LV_SOFTWARE_GL === '0' ? []
      : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 680 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.LV_GAME_URL || 'http://localhost:8080/', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.locator('#btnHeroNext').click();
    await page.locator('#btnStart').click();
    await page.waitForFunction(() => __game.audio.effects && __game.audio.trackName === 'town');
    const formats = await page.evaluate(() => ({ effects: __game.audio.effects.duration, music: __game.audio.music.source.buffer.duration }));
    assert.ok(formats.effects > 10 && formats.music > 30);
    assert.ok(await page.evaluate(() => __game.audio.music.source.loopStart > 2),
      'Town music skips the silent lead-in on initial playback and on repeat');

    const played = await page.evaluate(async () => {
      const audio = __game.audio;
      const analyser = audio.master.connect(audio.ctx.createAnalyser());
      const wave = new Float32Array(analyser.fftSize);
      const readPeak = () => {
        analyser.getFloatTimeDomainData(wave);
        return wave.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
      };
      audio.setVolumes(0.9, 0, 0.8);
      audio.sfx('bowRelease');
      let shot = 0;
      for (let i = 0; i < 9; i++) {
        await new Promise(resolve => setTimeout(resolve, 28));
        shot = Math.max(shot, readPeak());
      }
      audio.setVolumes(0.9, 0, 0);
      const before = audio.voices;
      audio.sfx('forge');
      const noVoice = audio.voices === before;
      audio.setVolumes(0.9, 0.5, 0.8);
      audio.master.disconnect(analyser);
      return { shot, noVoice };
    });
    assert.ok(played.shot > 0.003, 'Bow plays non-silent PCM');
    assert.equal(played.noVoice, true);
    await page.evaluate(() => __game.audio.sfx('warn'));
    await page.waitForFunction(() => __game.audio.musicDuck.gain.value < 0.95);
    await page.waitForFunction(() => __game.audio.musicDuck.gain.value > 0.98);

    const townProps = await page.evaluate(() => {
      const g = __game;
      const p = g.player;
      g.net.disconnect();
      const ball = g.physProps.find(prop => prop.kind === 'ball');
      const barrel = g.physProps.find(prop => prop.kind === 'barrel');
      const spots = g.spots;
      const playClip = g.audio.playClip.bind(g.audio);
      const samples = [];
      g.audio.playClip = (name, ...args) => { samples.push(name); return playClip(name, ...args); };
      const place = (x, z) => {
        p.pos.set(x, g.world.gh(x, z), z);
        p.y = p.pos.y; p.vel.set(0, 0); p.air = false; p.climbing = false;
      };
      const moveProp = (prop, x, z) => {
        prop.x = x; prop.z = z; prop.y = g.world.gh(x, z) + 0.36;
        prop.vx = prop.vy = prop.vz = 0; prop.contactUntil = 0;
      };
      try {
        moveProp(ball, 3, 5);
        place(3, 5.55);
        g.update(1 / 60);
        const idle = { samples: samples.splice(0), launched: Math.hypot(ball.vx, ball.vy, ball.vz) > 0.1 };
        // Isolate prop targeting from the higher-priority town interaction overlays.
        g.spots = [];
        g._lastHoverObj = null;
        g.aim.set(ball.x, p.y, ball.z);
        g.updateHover();
        g.spots = spots;
        const hover = {
          selected: g.hoveredWorld?.obj === ball, samples: samples.splice(0),
          launched: Math.hypot(ball.vx, ball.vy, ball.vz) > 0.1,
        };
        g.keys.w = true;
        const dir = g.moveInput();
        place(ball.x - dir.x * 0.85, ball.z - dir.y * 0.85);
        for (let i = 0; i < 8; i++) g.update(1 / 60);
        delete g.keys.w;
        const walk = { samples: samples.splice(0), pushed: Math.hypot(ball.vx, ball.vz) > 0.1, bounced: ball.vy > 0.1 };
        moveProp(ball, 3, 5);
        place(3, 5.9);
        p.facing = Math.PI;
        p.swingT = 0.18;
        for (let i = 0; i < 3; i++) g.update(1 / 60);
        const swing = { samples: samples.splice(0), bounced: ball.vy > 1 };
        p.swingT = 0;
        g.enterInterior('home');
        const interior = { ball: ball.mesh.visible, barrel: barrel.mesh.visible };
        g.exitInterior();
        return { idle, hover, walk, swing, interior, restored: ball.mesh.visible && barrel.mesh.visible };
      } finally {
        delete g.keys.w;
        g.spots = spots;
        g.audio.playClip = playClip;
      }
    });
    const combatSamples = ['hit', 'hit2', 'shield', 'break', 'gravel', 'mine', 'stone2'];
    assert.equal(townProps.idle.launched, false);
    assert.deepEqual(townProps.hover, { selected: true, samples: [], launched: false });
    assert.equal(townProps.walk.pushed, true);
    assert.equal(townProps.walk.bounced, false);
    assert.ok([...townProps.idle.samples, ...townProps.walk.samples].every(name => !combatSamples.includes(name)));
    assert.equal(townProps.swing.bounced, true);
    assert.equal(townProps.swing.samples.filter(name => name === 'cloth1').length, 1);
    assert.deepEqual(townProps.interior, { ball: false, barrel: false });
    assert.equal(townProps.restored, true);

    await page.evaluate(() => { __game.dayTime = 0.92; });
    await page.waitForFunction(() => __game.audio.trackName === 'night' && !__game.audio.trackRequest);
    await page.evaluate(() => __game.enterField(1));
    await page.waitForFunction(() => __game.audio.trackName === 'meadow' && !__game.audio.trackRequest);
    await page.evaluate(() => { __game.dayTime = 0.28; });
    await page.evaluate(() => __game.net.disconnect());
    await page.evaluate(() => __game.enterHarbor());
    await page.waitForFunction(() => __game.audio.trackName === 'port' && !__game.audio.trackRequest);
    let failedMeadowRequest = false;
    await page.route('**/assets/audio/music/meadow.mp3', async route => {
      if (!failedMeadowRequest) {
        failedMeadowRequest = true;
        await route.abort();
      } else await route.continue();
    });
    for (const [id, track] of [[1, 'meadow'], [3, 'marsh'], [4, 'snow']]) {
      await page.evaluate(field => __game.enterField(field), id);
      await page.waitForFunction(track => __game.audio.trackName === track && !__game.audio.trackRequest, track);
    }
    assert.ok(failedMeadowRequest, 'A transient track download was retried without leaving the field');
    const enteredCave = await page.evaluate(() => {
      const g = __game;
      g.enterField(1);
      g.meta.p.keys = Math.max(1, g.meta.p.keys || 0);
      return g.beginMeadowCave('normal', { seed: 4242 });
    });
    assert.equal(enteredCave, true);
    await page.waitForFunction(() => __game.audio.trackName === 'cave' && !__game.audio.trackRequest);
    await page.evaluate(() => {
      const g = __game;
      g.enterField(1);
      g.tide.heat = 100; g.tide.phase = 3; g.tide.apexTimer = 30;
    });
    await page.waitForFunction(() => __game.audio.trackName === 'battle' && !__game.audio.trackRequest);
    await page.evaluate(() => {
      const g = __game;
      g.flameRt.dim = 3;
      g.flameRt.decayT = 0;
      g.update(1 / 60);
      g.draftPause = true;
    });
    await page.waitForFunction(() => __game.audio.dim === 3 && __game.audio.dimFilter.frequency.value < 2500,
      null, { timeout: 10000 });
    const trackModes = {
      title: 'title', town: 'town', interior: 'interior', harbor: 'port', meadow: 'meadow',
      autumn: 'woodland', mirefog: 'marsh', cave: 'cave', snow: 'snow', night: 'night',
      apex: 'battle', boss: 'boss',
    };
    for (const [mode, track] of Object.entries(trackModes)) {
      await page.evaluate(mode => __game.audio.setMusic(mode), mode);
      await page.waitForFunction(track => __game.audio.trackName === track && !__game.audio.trackRequest, track);
      const recording = await page.evaluate(() => {
        const { source } = __game.audio.music;
        const { buffer, loopStart } = source;
        const offset = Math.floor(loopStart * buffer.sampleRate);
        const samples = buffer.getChannelData(0).subarray(offset, offset + buffer.sampleRate * 12);
        return { seconds: buffer.duration, hasAudio: samples.some(value => Math.abs(value) > 0.01) };
      });
      assert.ok(recording.seconds >= 30 && recording.hasAudio, track + ' decodes and contains audio');
    }
    assert.deepEqual(errors, []);
    console.log('Packaged effects, quiet town contacts, all 12 recordings, area routing, Apex music and Dimming passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
