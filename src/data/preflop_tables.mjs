const R = 'AKQJT98765432';
const STORE_KEY = 'poker_trainer_range_profiles_v1';
export const DEFAULT_PROFILE_ID = 'default';
export const SEATS_9MAX = Object.freeze(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
const RANGE_FILES = [
  ['OR', 'UTG', 'or_utg.json'], ['OR', 'UTG+1', 'or_utg1.json'], ['OR', 'UTG+2', 'or_utg2.json'],
  ['OR', 'LJ', 'or_lj.json'], ['OR', 'HJ', 'or_hj.json'], ['OR', 'CO', 'or_co.json'],
  ['OR', 'BTN', 'or_btn.json'], ['OR', 'SB', 'or_sb.json'], ['DEF', 'UTG+1', 'def_utg1.json'],
  ['DEF', 'UTG+2', 'def_utg2.json'], ['DEF', 'LJ', 'def_lj.json'], ['DEF', 'HJ', 'def_hj.json'],
  ['DEF', 'CO', 'def_co.json'], ['DEF', 'BTN', 'def_btn.json'], ['DEF', 'SB', 'def_sb.json'], ['DEF', 'BB', 'def_bb.json']
];

let defaultRangesData = { OR: {}, DEF: {} };
let customProfiles = {};
let activeProfileId = DEFAULT_PROFILE_ID;
const CACHE = new Map();

function cloneData(obj) { return JSON.parse(JSON.stringify(obj || { OR: {}, DEF: {} })); }
function getStore(st = globalThis.localStorage) { return st && typeof st.getItem === 'function' ? st : null; }

function syncFromStorage(storage = globalThis.localStorage) {
  const st = getStore(storage);
  if (!st) return;
  try {
    const parsed = JSON.parse(st.getItem(STORE_KEY) || 'null');
    if (parsed) {
      customProfiles = parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {};
      activeProfileId = customProfiles[parsed.activeId] ? parsed.activeId : DEFAULT_PROFILE_ID;
    }
  } catch { /* ignore */ }
}

function persistToStorage(storage = globalThis.localStorage) {
  const st = getStore(storage);
  if (!st) return;
  try { st.setItem(STORE_KEY, JSON.stringify({ activeId: activeProfileId, profiles: customProfiles })); } catch { /* ignore */ }
}

export function setRangesData(jsonObj, storage = globalThis.localStorage) {
  if (!jsonObj || typeof jsonObj.OR !== 'object' || typeof jsonObj.DEF !== 'object') throw new Error('Invalid ranges JSON');
  defaultRangesData = cloneData(jsonObj);
  syncFromStorage(storage);
  CACHE.clear();
}

export async function loadRangesDir(dirUrl = './src/data/ranges') {
  const next = { OR: {}, DEF: {} };
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    for (const [m, s, f] of RANGE_FILES) {
      const p = path.resolve(dirUrl, f);
      if (fs.existsSync(p)) next[m][s] = JSON.parse(fs.readFileSync(p, 'utf8')).hands || {};
    }
  } else {
    await Promise.all(RANGE_FILES.map(async ([m, s, f]) => {
      const r = await fetch(`${dirUrl}/${f}`);
      if (r.ok) next[m][s] = (await r.json()).hands || {};
    }));
  }
  setRangesData(next);
  return defaultRangesData;
}

export async function loadRangesJson(url = './src/data/ranges_9max.json') {
  if (url.endsWith('ranges') || url.includes('ranges_9max.json')) {
    try { return await loadRangesDir('./src/data/ranges'); } catch { /* fallback */ }
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to load: ${resp.status}`);
  setRangesData(await resp.json());
  return defaultRangesData;
}

if (typeof process !== 'undefined' && process.versions?.node) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  if (fs.existsSync(path.resolve('src/data/ranges/or_utg.json'))) {
    const next = { OR: {}, DEF: {} };
    for (const [m, s, f] of RANGE_FILES) {
      const p = path.resolve('src/data/ranges', f);
      if (fs.existsSync(p)) next[m][s] = JSON.parse(fs.readFileSync(p, 'utf8')).hands || {};
    }
    setRangesData(next);
  }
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

export function resolveRangeOverride(childJson, parentData = defaultRangesData) {
  const base = cloneData(parentData);
  for (const m of ['OR', 'DEF']) {
    if (!childJson || !childJson[m]) continue;
    for (const [seat, hands] of Object.entries(childJson[m])) {
      if (Array.isArray(hands)) base[m][seat] = [...hands];
      else base[m][seat] = { ...(Array.isArray(base[m][seat]) ? {} : base[m][seat]), ...cloneData(hands) };
    }
  }
  return base;
}

export function getSeatStrategyMap(seat = 'BTN', mode = 'OR') {
  const s = SEATS_9MAX.includes(seat) ? seat : 'BTN';
  const m = mode === 'DEF' ? 'DEF' : 'OR';
  const key = `STRAT_${activeProfileId}_${s}_${m}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const src = activeProfileId !== DEFAULT_PROFILE_ID && customProfiles[activeProfileId] ? customProfiles[activeProfileId] : defaultRangesData;
  const raw = (src[m] && src[m][s]) || (defaultRangesData[m] && defaultRangesData[m][s]) || {};
  const map = new Map();
  if (Array.isArray(raw)) {
    for (const h of expandRangeSpec(raw)) map.set(h, Object.freeze({ call: 1, raise: 1, jam: 0, fold: 0 }));
  } else {
    for (const [spec, tup] of Object.entries(raw)) {
      const [call = 0, raise = 0, jam = 0, fold = 0] = Array.isArray(tup) ? tup : [tup, tup, 0, 0];
      if (call + raise + jam > 0) for (const h of expandRangeSpec([spec])) map.set(h, Object.freeze({ call, raise, jam, fold }));
    }
  }
  CACHE.set(key, map);
  return map;
}

export function extractPotReachWeights(stratMap, potType = 'SRP', role = 'CALLER') {
  const out = new Map();
  for (const [h, st] of stratMap.entries()) {
    const w = potType === '3BP' ? (role === 'AGGRESSOR' ? st.raise : st.call) : (role === 'CALLER' ? st.call : st.raise);
    if (w > 0) out.set(h, w);
  }
  return out;
}

export function listRangeProfiles() {
  return [{ id: DEFAULT_PROFILE_ID, name: 'デフォルト (9-Max 100BB)', isDefault: true }, ...Object.entries(customProfiles).map(([id, p]) => ({ id, name: p.name || id, isDefault: false }))];
}
export function getActiveProfileId() { return activeProfileId; }
export function setActiveProfileId(id, st = globalThis.localStorage) { activeProfileId = id === DEFAULT_PROFILE_ID || customProfiles[id] ? id : DEFAULT_PROFILE_ID; CACHE.clear(); persistToStorage(st); return activeProfileId; }
export function saveNamedRangeProfile(name, partial, st = globalThis.localStorage, targetId = null) {
  const id = targetId && targetId !== DEFAULT_PROFILE_ID ? targetId : `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const parent = targetId && customProfiles[targetId] ? customProfiles[targetId] : defaultRangesData;
  customProfiles[id] = { name: String(name || '').trim() || id, ...resolveRangeOverride(partial, parent) };
  activeProfileId = id; CACHE.clear(); persistToStorage(st); return id;
}
export function deleteRangeProfile(id, st = globalThis.localStorage) { if (!id || id === DEFAULT_PROFILE_ID || !customProfiles[id]) return false; delete customProfiles[id]; if (activeProfileId === id) activeProfileId = DEFAULT_PROFILE_ID; CACHE.clear(); persistToStorage(st); return true; }
export function exportProfileJson(id = activeProfileId) { return JSON.stringify(id === DEFAULT_PROFILE_ID || !customProfiles[id] ? { name: 'Default_9Max_100BB', ...cloneData(defaultRangesData) } : cloneData(customProfiles[id]), null, 2); }
export function importProfileJson(txt, name = '', st = globalThis.localStorage) { const p = typeof txt === 'string' ? JSON.parse(txt) : txt; const base = p.extends ? resolveRangeOverride(p, defaultRangesData) : p; return saveNamedRangeProfile(name || p.name || 'Imported', base, st); }
export function resetCustomProfilesForTest(st = null) { customProfiles = {}; activeProfileId = DEFAULT_PROFILE_ID; CACHE.clear(); persistToStorage(st); }
export function getSeatRange(seat = 'BTN', mode = 'OR') { return Object.freeze([...getSeatStrategyMap(seat, mode).keys()]); }
export function getAllValidHuPairs() { const p = []; for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) p.push(Object.freeze({ earlyIdx: i, lateIdx: j, earlyPos: SEATS_9MAX[i], latePos: SEATS_9MAX[j] })); return Object.freeze(p); }
export function getRangeComboCount(list) { let c = 0; for (const h of list) c += h.length === 2 ? 6 : (h[2] === 's' ? 4 : 12); return c; }

