import { progressDefaults } from './frontier.js';
// 跨局進度（MMO 風格）：貨幣、金羽毛、每日委託、出發詞綴、傳家寶
import { serializeItem, deserializeItem } from './loot.js';
import { slotKeys } from './account.js';
import { mergeGrowthLessons } from './growth_lessons.js';
import { mergeGrowthJourney } from './growth_journey.js';
import { SAVE_SCHEMA_VERSION, BEACONFALL_DEFAULTS, migrateProfile } from './save_schema.js';

export const MODS = [
  { id: 'swift', name: '狂暴', desc: '敵人移動速度 +25%', reward: 0.25 },
  { id: 'swarm', name: '蜂擁', desc: '每波敵人數量 +40%', reward: 0.30 },
  { id: 'tough', name: '厚皮', desc: '敵人生命 +50%', reward: 0.20 },
  { id: 'fragile', name: '脆弱', desc: '你受到的傷害 +35%', reward: 0.35 },
  { id: 'elite', name: '精英潮', desc: '精英出現機率大增', reward: 0.30 },
  { id: 'fortune', name: '惡運', desc: '藥瓶補充減半，但裝備掉落階級 +2', reward: 0.15, drop: 2 },
];
export const MOD_MAX = 2;

const QUEST_POOL = [
  { id: 'kill', text: n => `擊敗 ${n} 隻敵人`, tiers: [25, 40, 60], ev: 'kill', reward: n => 30 + n },
  { id: 'depth', text: n => `抵達第 ${n} 層`, tiers: [3, 5, 7], ev: 'depth', max: true, reward: n => 25 + n * 12 },
  { id: 'feather', text: n => `找到 ${n} 根金羽毛`, tiers: [1, 2], ev: 'feather', reward: n => 60 * n },
  { id: 'shell', text: n => `撿起 ${n} 枚貝殼`, tiers: [3, 5], ev: 'shell', reward: n => 15 * n },
  { id: 'elite', text: n => `擊敗 ${n} 隻精英`, tiers: [2, 4], ev: 'elite', reward: n => 25 * n },
  { id: 'boss', text: () => '擊敗古樹鹿王', tiers: [1], ev: 'boss', reward: () => 150 },
  { id: 'town', text: n => `與 ${n} 位鎮民交談`, tiers: [3], ev: 'talk', reward: () => 20 },
  { id: 'glide', text: n => `從高處飛行滑行累積 ${n} 公尺`, tiers: [35, 60], ev: 'glide', reward: n => 35 + Math.round(n * 0.6) },
];
const today = () => new Date().toISOString().slice(0, 10);
function seeded(seed) { let s = [...seed].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381); return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

export const DEFAULT_PROFILE = { ...progressDefaults, ...structuredClone(BEACONFALL_DEFAULTS), schemaVersion: SAVE_SCHEMA_VERSION, shards: 20, feathers: 0, shells: 0, heirloom: null, mods: [], quests: null, best: { depth: 0, wins: 0 }, kills: 0, runs: 0 };

export function jobProfileKey(slot = 0, jobId = null) {
  const keys = slotKeys(slot);
  return keys.jobProfileKeys[jobId] ?? keys.profileKey;
}

export class Meta {
  constructor(slot = 0, temporary = false, jobId = null) {
    this.slot = slot;
    this.jobId = Number.isInteger(jobId) ? jobId : null;
    this.baseKey = temporary ? null : slotKeys(slot).profileKey;
    this.key = temporary ? null : jobProfileKey(slot, this.jobId);
    this.loadedProfile = false;
    this.p = temporary ? structuredClone(DEFAULT_PROFILE) : this.load();
    this.runShards = 0;
    this.rollQuests();
  }
  load() {
    try {
      let rawStr = localStorage.getItem(this.key);
      // 單次平滑遷移：若該職業專屬存檔尚未建立，且舊槽位存檔正好屬於此職業則承接，否則開新角色
      if (!rawStr && this.jobId !== null && this.baseKey) {
        const legacyStr = localStorage.getItem(this.baseKey);
        if (legacyStr) {
          const legacy = JSON.parse(legacyStr);
          const appearance = JSON.parse(localStorage.getItem(slotKeys(this.slot).charKey) || 'null');
          const legacyJob = legacy?.activeJob ?? legacy?.puzzle?.initializedClass ?? appearance?.job ?? 0;
          if (legacyJob === this.jobId) rawStr = legacyStr;
        }
      }
      this.loadedProfile = !!rawStr;
      rawStr = rawStr || '{}';
      const { profile, migrated, from } = migrateProfile(JSON.parse(rawStr));
      if (migrated && rawStr !== '{}') { try { localStorage.setItem(this.key + '.bak_v' + from, rawStr); } catch (e) { /* ignore */ } }
      return { ...structuredClone(DEFAULT_PROFILE), ...profile };
    } catch (e) { return { ...structuredClone(DEFAULT_PROFILE) }; }
  }
  save() {
    if (!this.key) return;
    try {
      // An already open tab may save after another tab has learned a lesson.
      const previous = localStorage.getItem(this.key);
      if (previous && (previous.includes('"growthLessons"') || previous.includes('"growthJourney"'))) {
        const saved = JSON.parse(previous);
        mergeGrowthLessons(this.p, saved);
        mergeGrowthJourney(this.p, saved);
      }
      localStorage.setItem(this.key, JSON.stringify(this.p));
    } catch (e) { /* ignore */ }
  }
  saveLocation(location) {
    this.p.lastLocation = location;
    if (!this.key) return;
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (JSON.stringify(saved.lastLocation) === JSON.stringify(location)) return;
      saved.lastLocation = location;
      localStorage.setItem(this.key, JSON.stringify(saved));
    } catch { /* storage unavailable */ }
  }
  rollQuests() {
    const d = today(); if (this.p.quests && this.p.quests.day === d) return;
    const r = seeded('lv' + d), pool = [...QUEST_POOL], list = [];
    while (list.length < 3 && pool.length) { const q = pool.splice(Math.floor(r() * pool.length), 1)[0]; const need = q.tiers[Math.floor(r() * q.tiers.length)]; list.push({ id: q.id, need, have: 0, claimed: false }); }
    this.p.quests = { day: d, list }; this.save();
  }
  def(id) { return QUEST_POOL.find(q => q.id === id); }
  questText(q) { return this.def(q.id).text(q.need); }
  questReward(q) { return this.def(q.id).reward(q.need); }
  event(ev, n = 1) {
    let changed = false;
    for (const q of this.p.quests.list) { const d = this.def(q.id); if (d.ev !== ev || q.claimed || q.have >= q.need) continue; q.have = d.max ? Math.max(q.have, n) : Math.min(q.need, q.have + n); changed = true; }
    if (changed) this.save();
    return changed;
  }
  claim(i) { const q = this.p.quests.list[i]; if (!q || q.claimed || q.have < q.need) return 0; q.claimed = true; const r = this.questReward(q); this.p.shards += r; this.save(); return r; }
  get maxStamina() { return Math.min(240, 100 + (this.p.feathers || 0) * 20); }
  get staminaK() { return 1 / (1 + 0.06 * (this.p.feathers || 0)); }
  get heirloom() { return deserializeItem(this.p.heirloom); }
  setHeirloom(it) { this.p.heirloom = serializeItem(it); this.save(); }
  // 出發詞綴加成
  activeMods() { return MODS.filter(m => this.p.mods.includes(m.id)); }
  get shardMult() { return 1 + this.activeMods().reduce((s, m) => s + m.reward, 0); }
  get dropBonus() { return this.activeMods().reduce((s, m) => s + (m.drop || 0), 0); }
  has(id) { return this.p.mods.includes(id); }
  toggleMod(id) { const i = this.p.mods.indexOf(id); if (i >= 0) this.p.mods.splice(i, 1); else if (this.p.mods.length < MOD_MAX) this.p.mods.push(id); else return false; this.save(); return true; }
}
