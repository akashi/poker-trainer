const R = 'AKQJT98765432';
const STORE_KEY = 'poker_trainer_range_profiles_v1';
export const DEFAULT_PROFILE_ID = 'default';
export const SEATS_9MAX = Object.freeze(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);

let defaultRangesData = { OR: {}, DEF: {} };
let customProfiles = {};
let activeProfileId = DEFAULT_PROFILE_ID;
const CACHE = new Map();

function cloneData(obj) {
  return JSON.parse(JSON.stringify(obj || { OR: {}, DEF: {} }));
}

function getStore(storage = globalThis.localStorage) {
  return storage && typeof storage.getItem === 'function' ? storage : null;
}

function syncFromStorage(storage = globalThis.localStorage) {
  const st = getStore(storage);
  if (!st) return;
  try {
    const raw = st.getItem(STORE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    customProfiles = parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {};
    activeProfileId = customProfiles[parsed.activeId] ? parsed.activeId : DEFAULT_PROFILE_ID;
  } catch { /* ignore corrupted storage */ }
}

function persistToStorage(storage = globalThis.localStorage) {
  const st = getStore(storage);
  if (!st) return;
  try { st.setItem(STORE_KEY, JSON.stringify({ activeId: activeProfileId, profiles: customProfiles })); } catch { /* ignore */ }
}

export function setRangesData(jsonObj, storage = globalThis.localStorage) {
  if (!jsonObj || typeof jsonObj.OR !== 'object' || typeof jsonObj.DEF !== 'object') {
    throw new Error('Invalid ranges JSON format: requires OR and DEF objects');
  }
  defaultRangesData = cloneData(jsonObj);
  syncFromStorage(storage);
  CACHE.clear();
}

export async function loadRangesJson(url = './src/data/ranges_9max.json') {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    setRangesData(JSON.parse(fs.readFileSync(path.resolve('src/data/ranges_9max.json'), 'utf8')));
    return defaultRangesData;
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to load ranges JSON: ${resp.status}`);
  setRangesData(await resp.json());
  return defaultRangesData;
}

if (typeof process !== 'undefined' && process.versions?.node) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const p = path.resolve('src/data/ranges_9max.json');
  if (fs.existsSync(p)) setRangesData(JSON.parse(fs.readFileSync(p, 'utf8')));
}

export function expandRangeSpec(specList) {
  const out = new Set();
  for (const token of specList) {
    if (token.length === 2 && token[0] === token[1]) out.add(token);
    else if (token.endsWith('+') && token.length === 3 && token[0] === token[1]) {
      for (let i = R.indexOf(token[0]); i >= 0; i--) out.add(R[i] + R[i]);
    } else if (token.endsWith('+') && token.length === 4) {
      const hi = R.indexOf(token[0]);
      for (let i = R.indexOf(token[1]); i > hi; i--) out.add(token[0] + R[i] + token[2]);
    } else if (token.includes('-')) {
      const [a, b] = token.split('-');
      const s = R.indexOf(a[1]), e = R.indexOf(b[1]);
      for (let i = Math.min(s, e); i <= Math.max(s, e); i++) out.add(a[0] + R[i] + (a[2] || ''));
    } else if (token) out.add(token);
  }
  return [...out];
}

export function listRangeProfiles() {
  const list = [{ id: DEFAULT_PROFILE_ID, name: 'デフォルト (9-Max 100BB)', isDefault: true }];
  for (const [id, p] of Object.entries(customProfiles)) {
    list.push({ id, name: p.name || id, isDefault: false });
  }
  return list;
}

export function getActiveProfileId() { return activeProfileId; }

export function setActiveProfileId(id, storage = globalThis.localStorage) {
  activeProfileId = id === DEFAULT_PROFILE_ID || customProfiles[id] ? id : DEFAULT_PROFILE_ID;
  CACHE.clear();
  persistToStorage(storage);
  return activeProfileId;
}

export function saveNamedRangeProfile(name, partialData, storage = globalThis.localStorage, targetId = null) {
  const cleanName = String(name || '').trim() || `Custom_${Date.now()}`;
  const id = targetId && targetId !== DEFAULT_PROFILE_ID ? targetId : `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const base = targetId && customProfiles[targetId] ? cloneData(customProfiles[targetId]) : cloneData(defaultRangesData);
  const merged = {
    name: cleanName,
    OR: { ...base.OR, ...(partialData?.OR || {}) },
    DEF: { ...base.DEF, ...(partialData?.DEF || {}) }
  };
  customProfiles[id] = merged;
  activeProfileId = id;
  CACHE.clear();
  persistToStorage(storage);
  return id;
}

export function deleteRangeProfile(id, storage = globalThis.localStorage) {
  if (!id || id === DEFAULT_PROFILE_ID || !customProfiles[id]) return false;
  delete customProfiles[id];
  if (activeProfileId === id) activeProfileId = DEFAULT_PROFILE_ID;
  CACHE.clear();
  persistToStorage(storage);
  return true;
}

export function exportProfileJson(id = activeProfileId) {
  if (id === DEFAULT_PROFILE_ID || !customProfiles[id]) {
    return JSON.stringify({ name: 'Default_9Max_100BB', ...cloneData(defaultRangesData) }, null, 2);
  }
  return JSON.stringify(cloneData(customProfiles[id]), null, 2);
}

export function importProfileJson(jsonText, overrideName = '', storage = globalThis.localStorage) {
  const parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
  if (!parsed || typeof parsed.OR !== 'object' || typeof parsed.DEF !== 'object') throw new Error('Invalid profile JSON');
  return saveNamedRangeProfile(overrideName || parsed.name || 'Imported_Profile', parsed, storage);
}

export function resetCustomProfilesForTest(storage = null) {
  customProfiles = {};
  activeProfileId = DEFAULT_PROFILE_ID;
  CACHE.clear();
  persistToStorage(storage);
}

export function getSeatRange(seat = 'BTN', mode = 'OR') {
  const s = SEATS_9MAX.includes(seat) ? seat : 'BTN';
  const m = mode === 'DEF' ? 'DEF' : 'OR';
  const key = `${activeProfileId}_${s}_${m}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const src = activeProfileId !== DEFAULT_PROFILE_ID && customProfiles[activeProfileId] ? customProfiles[activeProfileId] : defaultRangesData;
  const spec = (src[m] && src[m][s]) || (defaultRangesData[m] && defaultRangesData[m][s]) || [];
  const expanded = Object.freeze(expandRangeSpec(spec));
  CACHE.set(key, expanded);
  return expanded;
}

export function getAllValidHuPairs() {
  const pairs = [];
  for (let i = 0; i < SEATS_9MAX.length; i++) {
    for (let j = i + 1; j < SEATS_9MAX.length; j++) {
      pairs.push(Object.freeze({ earlyIdx: i, lateIdx: j, earlyPos: SEATS_9MAX[i], latePos: SEATS_9MAX[j] }));
    }
  }
  return Object.freeze(pairs);
}

export function getRangeComboCount(rangeList) {
  let count = 0;
  for (const h of rangeList) count += h.length === 2 ? 6 : (h[2] === 's' ? 4 : 12);
  return count;
}
