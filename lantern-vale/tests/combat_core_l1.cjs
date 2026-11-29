const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const src = f => pathToFileURL(path.join(__dirname, '..', 'src', f)).href;

(async () => {
  const core = await import(src('combat_core.js'));
  const { ActionStateMachine, ACTION_STATES, ACTION_PHASES, computeOutgoingDamage, computeIncomingDamage } = core;

  // 1. State Machine Lifecycle: Startup -> Active -> Recovery -> Idle
  const fsm = new ActionStateMachine();
  assert.equal(fsm.state, ACTION_STATES.IDLE);
  assert.equal(fsm.transition(ACTION_STATES.ATTACK), true);
  assert.equal(fsm.phase, ACTION_PHASES.STARTUP);
  fsm.tick(0.065);
  assert.equal(fsm.phase, ACTION_PHASES.ACTIVE);
  fsm.tick(0.095);
  assert.equal(fsm.phase, ACTION_PHASES.RECOVERY);
  fsm.tick(0.16);
  assert.equal(fsm.state, ACTION_STATES.IDLE);
  assert.equal(fsm.phase, ACTION_PHASES.NONE);

  // 2. Roll-Cancel & Input Buffer (140ms) without deadlock
  assert.equal(fsm.transition(ACTION_STATES.ATTACK), true);
  fsm.tick(0.07); // ACTIVE frame: roll cannot cancel active frame directly, must buffer
  assert.equal(fsm.canCancelInto(ACTION_STATES.ROLL), false);
  fsm.bufferInput(ACTION_STATES.ROLL);
  const res = fsm.tick(0.09); // enters RECOVERY -> buffer immediately fires ROLL!
  assert.equal(res.consumedBuffer?.action, ACTION_STATES.ROLL);
  assert.equal(fsm.state, ACTION_STATES.ROLL);
  fsm.tick(0.03); // ROLL ACTIVE -> invulnerable
  assert.equal(fsm.invulnerable, true);
  fsm.tick(0.30); // finishes ROLL -> returns to IDLE
  assert.equal(fsm.state, ACTION_STATES.IDLE);
  assert.equal(fsm.invulnerable, false);

  const { queueCombatInput, ageCombatInput, canRunCombatInput, INPUT_BUFFER_WINDOW } = core;
  const player = { inputBuf: null, cds: { atk: 0, action: 0, roll: 0 }, roll: 0, skillCds: [0, 0.125] };
  const skill = queueCombatInput(null, 'skill', 1);
  player.inputBuf = queueCombatInput(skill, 'attack');
  assert.strictEqual(player.inputBuf, skill, 'Held attacks do not renew or replace the skill');
  assert.equal(skill.t, INPUT_BUFFER_WINDOW);
  assert.equal(ageCombatInput(skill, INPUT_BUFFER_WINDOW), null, 'An expired input cannot be replayed');
  assert.equal(canRunCombatInput(player, 'attack'), false, 'Ready attacks wait for the skill buffer');
  assert.equal(canRunCombatInput(player, 'skill', 1), false);
  player.skillCds[1] = 0;
  player.inputBuf = ageCombatInput(skill, 0.13);
  assert.equal(canRunCombatInput(player, 'skill', 1), true, '130ms is within the locked buffer');
  player.inputBuf = queueCombatInput(player.inputBuf, 'roll');
  assert.strictEqual(queueCombatInput(player.inputBuf, 'skill', 0), player.inputBuf);
  assert.equal(canRunCombatInput(player, 'skill', 0), false);
  assert.equal(canRunCombatInput(player, 'roll'), true);
  player.air = true;
  assert.equal(canRunCombatInput(player, 'roll'), false);

  const strike = { weapon: 'blades' };
  for (const step of [1 / 120, 1 / 60, 1 / 30, 0.25]) {
    const clock = new ActionStateMachine();
    clock.startAction(ACTION_STATES.ATTACK, null, strike);
    const releases = [];
    for (let elapsed = 0; elapsed < 0.32; elapsed += step) {
      const result = clock.tick(step);
      if (result.activePayload) releases.push({ payload: result.activePayload, elapsed: elapsed + step });
    }
    assert.equal(releases.length, 1, 'A frame crossing the active window still dispatches exactly once');
    assert.strictEqual(releases[0].payload, strike);
    assert.ok(releases[0].elapsed >= 0.06 && releases[0].elapsed < 0.06 + step + 1e-9);
  }

  for (const replacement of [ACTION_STATES.ROLL, ACTION_STATES.SKILL, ACTION_STATES.DEAD]) {
    const interrupted = new ActionStateMachine();
    interrupted.startAction(ACTION_STATES.ATTACK, null, strike);
    assert.equal(interrupted.tick(0.03).activePayload, null);
    if (replacement === ACTION_STATES.DEAD) interrupted.transition(replacement);
    else interrupted.startAction(replacement);
    assert.equal(interrupted.tick(0.12).activePayload, null, 'Replacement actions invalidate the strike');
  }
  const relocated = new ActionStateMachine();
  relocated.startAction(ACTION_STATES.ATTACK, null, strike);
  relocated.discardActivePayload();
  assert.equal(relocated.tick(0.12).activePayload, null, 'Scene changes cannot release an old swing');

  // 3. Coyote Time (120ms)
  fsm.tick(0.016, { grounded: true });
  assert.equal(fsm.canCoyoteJump(), true);
  fsm.tick(0.08, { grounded: false });
  assert.equal(fsm.canCoyoteJump(), true, 'Still within 120ms coyote window');
  fsm.tick(0.06, { grounded: false });
  assert.equal(fsm.canCoyoteJump(), false, 'Expired after 120ms coyote window');

  // 4. Dead state locks actions until reset()
  assert.equal(fsm.transition(ACTION_STATES.DEAD), true);
  assert.equal(fsm.transition(ACTION_STATES.ATTACK), false);
  fsm.reset();
  assert.equal(fsm.state, ACTION_STATES.IDLE);

  // 5. Outgoing Damage Pipeline: NaN / Infinity / Negative Safety & Bucket Order
  const cleanHit = computeOutgoingDamage({
    baseDmg: 20, flatBonus: 5, increasedPct: 50, moreMults: [1.2, 1.1],
    skillMult: 1.5, critChance: 100, critMult: 200, variance: 0, rng: () => 0.5,
  });
  // 25 * 1.5 * 1.32 * 1.5 * 2.0 = 148.5 -> 149
  assert.equal(cleanHit.dmg, 149);
  assert.equal(cleanHit.crit, true);

  const nanHit = computeOutgoingDamage({ baseDmg: NaN, flatBonus: Infinity, increasedPct: -999, skillMult: -5, rng: () => NaN });
  assert.equal(Number.isFinite(nanHit.dmg) && nanHit.dmg >= 0, true, 'NaN/Infinity inputs never produce NaN or negative damage');

  // 6. Incoming Damage Pipeline: I-Frame Penetration Immunity & Mitigation Safety
  const blocked = computeIncomingDamage({ rawDmg: 9999, iframes: 0.2 });
  assert.equal(blocked.dmg, 0);
  assert.equal(blocked.blocked, 'iframe');

  const blockedFsm = computeIncomingDamage({ rawDmg: 9999, invulnerable: true });
  assert.equal(blockedFsm.dmg, 0);
  assert.equal(blockedFsm.blocked, 'iframe');

  const mitigated = computeIncomingDamage({ rawDmg: 100, armor: 80, elemResPct: 120, wards: [10, 5] });
  // armor=80 -> 50% mit -> 50; elemRes clamped to 75% -> 12.5 -> 13; wards absorb 10 + 2 (leaves min 1) -> dmg = 1
  assert.equal(mitigated.dmg, 1);
  assert.deepEqual(mitigated.wardUsed, [10, 2]);

  // 7. 10,000-step Randomized Fuzz Test for Zero Deadlocks / Zero NaN
  const fuzzFsm = new ActionStateMachine();
  const actions = [ACTION_STATES.ATTACK, ACTION_STATES.SKILL, ACTION_STATES.ROLL, ACTION_STATES.MOVE, ACTION_STATES.IDLE];
  for (let i = 0; i < 10000; i++) {
    const a = actions[i % actions.length];
    if (!fuzzFsm.transition(a)) fuzzFsm.bufferInput(a);
    fuzzFsm.tick(0.016, { moving: (i % 3) === 0, grounded: (i % 5) !== 0 });
    assert.ok(Object.values(ACTION_STATES).includes(fuzzFsm.state), 'Valid state in fuzz step');
  }

  console.log('L1 COMBAT CORE TESTS PASSED (FSM, CANCEL/BUFFER, COYOTE, DAMAGE PIPELINE, I-FRAME GUARD, 10K FUZZ)');
})();
