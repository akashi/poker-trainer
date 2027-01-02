const R = 'AKQJT98765432';
const STORE_KEY = 'poker_trainer_range_profiles_v1';
export const DEFAULT_PROFILE_ID = 'default';

let customProfiles = {};
let activeProfileId = DEFAULT_PROFILE_ID;

export function cloneRangeData(obj) {
  return JSON.parse(JSON.stringify(obj || { OR: {}, DEF: {} }));
}

function expandTokens(specList) {
  const out = [];
  for (const token of specList) {
    if (token.length === 2 && token[0] === token[1]) out.push(token);
    else if (token.endsWith('+') && token.length === 3 && token[0] === token[1]) {
      for (let i = R.indexOf(token[0]); i >= 0; i--) out.push(R[i] + R[i]);
    } else if (token.endsWith('+') && token.length === 4) {
      const hi = R.indexOf(token[0]);
      for (let i = R.indexOf(token[1]); i > hi; i--) out.push(token[0] + R[i] + token[2]);
    } else if (token.includes('-')) {
      const [a, b] = token.split('-');
      const s = R.indexOf(a[1]), e = R.indexOf(b[1]);
      for (let i = Math.min(s, e); i <= Math.max(s, e); i++) out.push(a[0] + R[i] + (a[2] || ''));
    } else if (token) out.push(token);
  }
  return out;
}

function expandHandsDict(rawHands) {
  if (Array.isArray(rawHands)) return [...rawHands];
  const expanded = {};
  for (const [spec, tup] of Object.entries(rawHands || {})) {
    for (const h of expandTokens([spec])) {
      expanded[h] = Array.isArray(tup) ? [...tup] : tup;
    }
  }
  return expanded;
}

function getStore(st = globalThis.localStorage) {
  return st && typeof st.getItem === 'function' ? st : null;
}

export function syncProfilesFromStorage(storage = globalThis.localStorage) {
  const st = getStore(storage);
  if (!st) return;
  try {
    const parsed = JSON.parse(st.getItem(STORE_KEY) || 'null');
    if (parsed) {
      customProfiles = parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {};
      activeProfileId = customProfiles[parsed.activeId] ? parsed.activeId : DEFAULT_PROFILE_ID;
    }
  } catch { /* ignore storage error */ }
}

function persistProfiles(storage = globalThis.localStorage) {
  const st = getStore(storage);
  if (!st) return;
  try {
    st.setItem(STORE_KEY, JSON.stringify({ activeId: activeProfileId, profiles: customProfiles }));
  } catch { /* ignore storage error */ }
}

export function resolveRangeOverride(childJson, parentData) {
  const base = cloneRangeData(parentData);
  for (const m of ['OR', 'DEF']) {
    if (!childJson || !childJson[m]) continue;
    for (const [seat, hands] of Object.entries(childJson[m])) {
      if (Array.isArray(hands)) {
        base[m][seat] = [...hands];
      } else {
        const parentSeat = expandHandsDict(base[m][seat]);
        const childSeat = expandHandsDict(hands);
        base[m][seat] = { ...parentSeat, ...childSeat };
      }
    }
  }
  return base;
}

export function getActiveProfileData() {
  return activeProfileId !== DEFAULT_PROFILE_ID && customProfiles[activeProfileId]
    ? customProfiles[activeProfileId]
    : null;
}

export function listRangeProfiles() {
  return [
    { id: DEFAULT_PROFILE_ID, name: 'デフォルト (9-Max 100BB)', isDefault: true },
    ...Object.entries(customProfiles).map(([id, p]) => ({ id, name: p.name || id, isDefault: false }))
  ];
}

export function getActiveProfileId() {
  return activeProfileId;
}

export function setActiveProfileId(id, st = globalThis.localStorage) {
  activeProfileId = id === DEFAULT_PROFILE_ID || customProfiles[id] ? id : DEFAULT_PROFILE_ID;
  persistProfiles(st);
  return activeProfileId;
}

export function saveProfileRecord(name, partial, parentData, st = globalThis.localStorage, targetId = null) {
  const id = targetId && targetId !== DEFAULT_PROFILE_ID
    ? targetId
    : `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const parent = targetId && customProfiles[targetId] ? customProfiles[targetId] : parentData;
  customProfiles[id] = { name: String(name || '').trim() || id, ...resolveRangeOverride(partial, parent) };
  activeProfileId = id;
  persistProfiles(st);
  return id;
}

export function deleteProfileRecord(id, st = globalThis.localStorage) {
  if (!id || id === DEFAULT_PROFILE_ID || !customProfiles[id]) return false;
  delete customProfiles[id];
  if (activeProfileId === id) activeProfileId = DEFAULT_PROFILE_ID;
  persistProfiles(st);
  return true;
}

export function resetProfilesStore(st = null) {
  customProfiles = {};
  activeProfileId = DEFAULT_PROFILE_ID;
  persistProfiles(st);
}
