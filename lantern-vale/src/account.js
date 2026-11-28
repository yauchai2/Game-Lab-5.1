// 帳號登入／註冊／登出 ＋ 多帳號存檔隔離 ＋ 刪除角色系統（支援離線 localStorage 與未來伺服器擴充）

import { CLASSES } from './puzzle.js';

const ACCOUNTS_KEY = 'lv_accounts_v1';
const CURRENT_KEY = 'lv_current_account_v1';
let storageNamespace = '';

export function setAccountStorageNamespace(namespace) {
  storageNamespace = namespace;
}

function getStore(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function normalizeUsername(raw = '') {
  return String(raw || '').trim().replace(/\s+/g, '');
}

export function hashPassword(pw = '', salt = 'lv_salt_2026') {
  const s = `${salt}:${String(pw)}:${salt}`;
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function listAccounts(storage) {
  const st = getStore(storage);
  if (!st) return {};
  try { return JSON.parse(st.getItem(storageNamespace + ACCOUNTS_KEY) || '{}') || {}; } catch { return {}; }
}

function saveAccounts(map, storage) {
  const st = getStore(storage);
  if (!st) return;
  try { st.setItem(storageNamespace + ACCOUNTS_KEY, JSON.stringify(map)); } catch {}
}

export function getActiveAccount(storage) {
  const st = getStore(storage);
  if (!st) return { username: 'guest', isGuest: true };
  try {
    const u = st.getItem(storageNamespace + CURRENT_KEY);
    if (u && u !== 'guest') return { username: u, isGuest: false };
  } catch {}
  return { username: 'guest', isGuest: true };
}

export function accountPrefix(username) {
  const u = normalizeUsername(username);
  if (!u || u === 'guest') return '';
  return `acct_${u.toLowerCase()}_`;
}

export function activePrefix(storage) {
  return accountPrefix(getActiveAccount(storage).username);
}

export function slotKeys(slot = 0, username = null, storage = null) {
  const s = Number.isInteger(slot) && slot >= 0 ? slot : 0;
  const pref = storageNamespace + (username !== null ? accountPrefix(username) : activePrefix(storage));
  const profileKey = pref + (s === 0 ? 'lv_profile' : 'lv_profile_' + s);
  return {
    charKey: pref + (s === 0 ? 'lv_prof' : 'lv_prof_' + s),
    profileKey,
    jobProfileKeys: Object.fromEntries(CLASSES.map(({ id }) => [id, `${profileKey}_job_${id}`])),
    bestKey: pref + (s === 0 ? 'lv_best' : 'lv_best_' + s),
    activeSlotKey: pref + 'lv_active_slot',
  };
}

export function registerAccount(username, password, storage) {
  const u = normalizeUsername(username);
  if (u.length < 2 || u.length > 20) return { ok: false, reason: '帳號長度需為 2–20 個字元' };
  if (u.toLowerCase() === 'guest') return { ok: false, reason: 'guest 為保留訪客名稱，請換一個帳號' };
  if (!password || String(password).length < 4) return { ok: false, reason: '密碼至少需 4 個字元' };
  const accounts = listAccounts(storage);
  const id = u.toLowerCase();
  if (accounts[id]) return { ok: false, reason: '此帳號已被註冊，請直接登入或換一個名稱' };
  accounts[id] = {
    username: u,
    pwHash: hashPassword(password, id),
    createdAt: Date.now(),
  };
  saveAccounts(accounts, storage);
  const st = getStore(storage);
  try { st?.setItem(storageNamespace + CURRENT_KEY, u); } catch {}
  return { ok: true, account: { username: u, isGuest: false } };
}

export function loginAccount(username, password, storage) {
  const u = normalizeUsername(username);
  if (!u) return { ok: false, reason: '請輸入帳號' };
  if (u.toLowerCase() === 'guest') {
    const st = getStore(storage);
    try { st?.setItem(storageNamespace + CURRENT_KEY, 'guest'); } catch {}
    return { ok: true, account: { username: 'guest', isGuest: true } };
  }
  const accounts = listAccounts(storage);
  const rec = accounts[u.toLowerCase()];
  if (!rec) return { ok: false, reason: '查無此帳號，請先點「註冊新帳號」' };
  if (rec.pwHash !== hashPassword(password, u.toLowerCase())) {
    return { ok: false, reason: '密碼錯誤，請再試一次' };
  }
  const st = getStore(storage);
  try { st?.setItem(storageNamespace + CURRENT_KEY, rec.username); } catch {}
  return { ok: true, account: { username: rec.username, isGuest: false } };
}

export function logoutAccount(storage) {
  const st = getStore(storage);
  try { st?.setItem(storageNamespace + CURRENT_KEY, 'guest'); } catch {}
  return { ok: true, account: { username: 'guest', isGuest: true } };
}

function readRecord(raw) {
  try {
    const record = JSON.parse(raw);
    return record && typeof record === 'object' && !Array.isArray(record) ? record : null;
  } catch { return null; }
}

export function deleteCharacterSlot(slot = 0, username = null, storage = null) {
  const st = getStore(storage);
  const keys = slotKeys(slot, username, storage);
  if (!st) return { ok: false, slot };
  const profiles = [keys.profileKey, ...Object.values(keys.jobProfileKeys)];
  const cleared = [keys.charKey, keys.bestKey, ...profiles];
  try {
    for (let i = 0; i < st.length; i++) {
      const current = st.key(i);
      if (current && profiles.some(key => current.startsWith(key + '.bak_v'))) cleared.push(current);
    }
    for (const key of cleared) st.removeItem(key);
  } catch { return { ok: false, slot }; }
  return { ok: true, slot, clearedKeys: cleared };
}

export function slotHasData(slot = 0, username = null, storage = null) {
  const st = getStore(storage);
  if (!st) return false;
  const keys = slotKeys(slot, username, storage);
  try {
    return [keys.charKey, keys.profileKey, ...Object.values(keys.jobProfileKeys)].some(key => st.getItem(key));
  } catch { return false; }
}

export function getSlotProgress(slot = 0, username = null, storage = null) {
  const st = getStore(storage);
  const keys = slotKeys(slot, username, storage);
  const read = key => {
    try { return readRecord(st?.getItem(key)); } catch { return null; }
  };
  const character = read(keys.charKey);
  const legacy = read(keys.profileKey);
  const legacyJob = legacy?.activeJob ?? legacy?.puzzle?.initializedClass ?? character?.job ?? 0;
  const jobs = CLASSES.flatMap(({ id }) => {
    const profile = read(keys.jobProfileKeys[id]) || (legacyJob === id ? legacy : null);
    return profile ? [{ job: id, level: profile.level || 1 }] : [];
  });
  return { character, jobs };
}

export function getAccountSummary(username = null, storage = null) {
  const st = getStore(storage);
  const acct = username !== null ? { username, isGuest: !username || username === 'guest' } : getActiveAccount(storage);
  let usedSlots = 0, totalLevels = 0;
  for (let i = 0; i < 3; i++) {
    const { character, jobs } = getSlotProgress(i, acct.username, st);
    if (character || jobs.length) {
      usedSlots++;
      totalLevels += Math.max(1, ...jobs.map(job => job.level));
    }
  }
  return { ...acct, usedSlots, totalLevels };
}

export function exportAccountData(username = null, storage = null) {
  const st = getStore(storage);
  const acct = username !== null ? { username } : getActiveAccount(storage);
  const data = { version: 2, username: acct.username, exportedAt: Date.now(), slots: {} };
  if (st) {
    for (let i = 0; i < 3; i++) {
      const k = slotKeys(i, acct.username, storage);
      const ch = st.getItem(k.charKey);
      const pr = st.getItem(k.profileKey);
      const bs = st.getItem(k.bestKey);
      const jobs = Object.fromEntries(Object.entries(k.jobProfileKeys)
        .map(([id, key]) => [id, st.getItem(key)]).filter(([, raw]) => raw !== null));
      if (ch || pr || bs || Object.keys(jobs).length) data.slots[i] = { ch, pr, bs, jobs };
    }
  }
  return JSON.stringify(data);
}

export function importAccountData(jsonStr, username = null, storage = null) {
  const st = getStore(storage);
  if (!st) return { ok: false, reason: '無法存取瀏覽器存檔空間' };
  const parsed = readRecord(String(jsonStr || '').trim());
  if (!parsed) return { ok: false, reason: '備份碼格式錯誤' };
  if (![1, 2].includes(parsed.version ?? 1) || !parsed.slots || typeof parsed.slots !== 'object') {
    return { ok: false, reason: '備份碼版本或內容不支援' };
  }
  const acct = username !== null ? { username } : getActiveAccount(storage);
  const writes = new Map();
  let restored = 0;
  for (let i = 0; i < 3; i++) {
    const s = parsed.slots[i];
    if (!s) continue;
    const k = slotKeys(i, acct.username, storage);
    if (parsed.version === 2 && (!s.jobs || typeof s.jobs !== 'object' || Array.isArray(s.jobs) ||
      Object.keys(s.jobs).some(id => !Object.hasOwn(k.jobProfileKeys, id)))) {
      return { ok: false, reason: '職業存檔內容無效' };
    }
    const entries = [[k.charKey, s.ch], [k.profileKey, s.pr], [k.bestKey, s.bs]];
    for (const [id, key] of Object.entries(k.jobProfileKeys)) entries.push([key, s.jobs?.[id]]);
    if (!entries.some(([, value]) => value != null) ||
      entries.some(([, value]) => value != null && (typeof value !== 'string' || !readRecord(value)))) {
      return { ok: false, reason: '角色欄位內容無效' };
    }
    if (parsed.version === 2) {
      for (const [key, value] of entries) writes.set(key, value ?? null);
    } else {
      for (const [key, value] of entries) if (value != null) writes.set(key, value);
      const legacy = readRecord(s.pr);
      const job = legacy?.activeJob ?? legacy?.puzzle?.initializedClass ?? readRecord(s.ch)?.job ?? 0;
      if (legacy && Object.hasOwn(k.jobProfileKeys, job)) writes.set(k.jobProfileKeys[job], s.pr);
    }
    restored++;
  }
  const originals = new Map();
  const write = (key, value) => value === null ? st.removeItem(key) : st.setItem(key, value);
  try {
    for (const key of writes.keys()) originals.set(key, st.getItem(key));
    for (const [key, value] of writes) if (value === null) write(key, value);
    for (const [key, value] of writes) if (value !== null) write(key, value);
  } catch {
    for (const key of originals.keys()) {
      try { write(key, null); } catch {}
    }
    for (const [key, value] of originals) {
      try { write(key, value); } catch {}
    }
    return { ok: false, reason: '未能還原存檔，請檢查瀏覽器儲存空間' };
  }
  return { ok: true, restored };
}
