// Beaconfall: save migration + brand regression (pure Node, no browser)
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { migrateProfile, SAVE_SCHEMA_VERSION } = await import(pathToFileURL(path.join(__dirname, '../src/save_schema.js')));
  const old = { level: 12, coins: 500, shards: 33, kills: 80, secondClass: 'bastion', inventory: [1, 2] };
  const r = migrateProfile(old);
  assert.equal(r.migrated, true); assert.equal(r.from, 1);
  assert.equal(r.profile.schemaVersion, SAVE_SCHEMA_VERSION);
  for (const k of Object.keys(old)) assert.deepEqual(r.profile[k], old[k], 'existing field kept: ' + k);
  assert.deepEqual(r.profile.loreFragments, []);
  const again = migrateProfile(r.profile);
  assert.equal(again.migrated, false);
  assert.equal(migrateProfile(null).profile.schemaVersion, SAVE_SCHEMA_VERSION);
  // storage keys must stay stable
  const acct = fs.readFileSync(path.join(__dirname, '../src/account.js'), 'utf8');
  assert.ok(acct.includes("'lv_profile'"), 'lv_profile key unchanged');
  // glossary sanity
  const g = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/glossary.json'), 'utf8'));
  assert.equal(g.brand.name, 'Beaconfall'); assert.equal(g.tiers.length, 16); assert.equal(Object.keys(g.classes).length, 5); assert.equal(Object.keys(g.subclasses).length, 10);
  // no legacy brand in player-facing entry points
  for (const f of ['src/index.html', 'src/i18n.js']) {
    const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!/燈谷行|Lantern Vale|LANTERN VALE/.test(t), 'legacy brand left in ' + f);
  }
  const currency = migrateProfile({ schemaVersion: 3, keys: 2, keystones: 3 }).profile;
  assert.equal(currency.keys, 5);
  assert.equal(migrateProfile(currency).profile.keys, 5, 'Story keys migrate exactly once');
  const account = await import('../src/account.js');
  const records = new Map();
  const store = {
    get length() { return records.size; },
    key: index => [...records.keys()][index],
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  };
  const guest = account.slotKeys(0, 'guest', store);
  const other = account.slotKeys(0, 'other', store);
  store.setItem(guest.charKey, '{"job":1}');
  store.setItem(guest.jobProfileKeys[1], '{"level":17,"coins":80}');
  store.setItem(guest.jobProfileKeys[4], '{"level":5}');
  store.setItem(guest.jobProfileKeys[1] + '.bak_v3', '{}');
  store.setItem(other.jobProfileKeys[1], '{"level":23}');
  assert.equal(account.getAccountSummary('guest', store).totalLevels, 17);
  const backup = account.exportAccountData('guest', store);
  assert.equal(JSON.parse(backup).version, 2);
  assert.equal(JSON.parse(backup).slots[0].jobs[4], '{"level":5}');
  assert.ok(account.deleteCharacterSlot(0, 'guest', store).ok);
  assert.equal(account.slotHasData(0, 'guest', store), false);
  assert.equal(store.getItem(guest.jobProfileKeys[1] + '.bak_v3'), null);
  assert.equal(store.getItem(other.jobProfileKeys[1]), '{"level":23}');
  assert.ok(account.importAccountData(backup, 'guest', store).ok);
  assert.equal(store.getItem(guest.jobProfileKeys[1]), '{"level":17,"coins":80}');
  assert.equal(store.getItem(guest.jobProfileKeys[4]), '{"level":5}');
  assert.ok(account.importAccountData(JSON.stringify({ version: 1, slots: { 0: {
    ch: '{"job":1}', pr: '{"level":12}',
  } } }), 'guest', store).ok);
  assert.equal(store.getItem(guest.jobProfileKeys[1]), '{"level":12}');
  assert.equal(store.getItem(guest.jobProfileKeys[4]), '{"level":5}');
  const invalid = JSON.parse(backup);
  invalid.slots[1] = { jobs: { 0: 'malformed' } };
  assert.equal(account.importAccountData(JSON.stringify(invalid), 'guest', store).ok, false);
  assert.equal(store.getItem(guest.jobProfileKeys[1]), '{"level":12}', 'Invalid backup never applies a partial import');
  account.setAccountStorageNamespace('preview_');
  assert.equal(account.slotHasData(0, 'guest', store), false, 'Preview cannot see the public character bank');
  account.setAccountStorageNamespace('');

  const { claimStoryQuest, recordQuestProgress } = await import('../src/quests.js');
  const profile = { keys: 2 };
  recordQuestProgress(profile, 'kill', 15);
  assert.equal(claimStoryQuest(profile, 'main', 'mq_3'), null);
  for (const house of ['lighthouse', 'blacksmith', 'fishing_hut']) recordQuestProgress(profile, 'enter_house', house);
  recordQuestProgress(profile, 'wish');
  recordQuestProgress(profile, 'glide', 40);
  assert.ok(claimStoryQuest(profile, 'main', 'mq_1'));
  assert.ok(claimStoryQuest(profile, 'main', 'mq_2'));
  assert.ok(claimStoryQuest(profile, 'main', 'mq_3'));
  assert.equal(profile.keys, 3);
  assert.equal(claimStoryQuest(profile, 'main', 'mq_3'), null);
  assert.equal(profile.keys, 3);
  console.log('save_migration: ok');
})().catch(e => { console.error(e); process.exit(1); });
