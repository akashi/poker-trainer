import { RANK_VALUE } from '../defs/cards_def.mjs';
import { adjustStrategyByEffStack } from '../core/stack_range_adjuster.mjs';
import {
  DEFAULT_PROFILE_ID, cloneRangeData, syncProfilesFromStorage, resolveRangeOverride as resolveStoreOverride,
  getActiveProfileData, listRangeProfiles, getActiveProfileId, setActiveProfileId as setStoreProfileId,
  saveProfileRecord, deleteProfileRecord, resetProfilesStore
} from './range_profile_store.mjs';

export { DEFAULT_PROFILE_ID, listRangeProfiles, getActiveProfileId };

const R = 'AKQJT98765432';
export const SEATS_9MAX = Object.freeze(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
const RANGE_FILES = [
  ['OR', 'UTG', 'or_utg.json'], ['OR', 'UTG+1', 'or_utg1.json'], ['OR', 'UTG+2', 'or_utg2.json'],
  ['OR', 'LJ', 'or_lj.json'], ['OR', 'HJ', 'or_hj.json'], ['OR', 'CO', 'or_co.json'],
  ['OR', 'BTN', 'or_btn.json'], ['OR', 'SB', 'or_sb.json'], ['DEF', 'UTG+1', 'def_utg1.json'],
  ['DEF', 'UTG+2', 'def_utg2.json'], ['DEF', 'LJ', 'def_lj.json'], ['DEF', 'HJ', 'def_hj.json'],
  ['DEF', 'CO', 'def_co.json'], ['DEF', 'BTN', 'def_btn.json'], ['DEF', 'SB', 'def_sb.json'], ['DEF', 'BB', 'def_bb.json']
];

let defaultRangesData = { OR: {}, DEF: {} };
let tuningRules = null;
const CACHE = new Map();

function applySeatTuning(rawHands, rule, protectedSet) {
  if (!rule || Array.isArray(rawHands)) return rawHands;
  const out = {};
  for (const [hand, tup] of Object.entries(rawHands || {})) {
    const v1 = RANK_VALUE[hand[0]] || 0, v2 = RANK_VALUE[hand[1]] || 0, hi = Math.max(v1, v2), suf = hand[2] || '';
    const isProt = protectedSet.has(hand);
    const pass = isProt || (v1 === v2 ? hi >= (rule.minPair || 2) : (suf === 's' ? (hi >= (rule.minSuitedHi || 2) || v1 === 14) : hi >= (rule.minOffsuitHi || 2)));
    if (!pass) continue;
    let [c, r, j] = Array.isArray(tup) ? tup : [tup, tup, 0];
    c = Number((c * (isProt ? 1 : (rule.callScale ?? 1))).toFixed(4));
    r = Number((r * (isProt ? 1 : (rule.raiseScale ?? 1))).toFixed(4));
    j = Number(j.toFixed(4));
    const act = c + r + j;
    if (act <= 0.01) continue;
    if (act > 1) { c = Number((c / act).toFixed(4)); r = Number((r / act).toFixed(4)); j = Number((j / act).toFixed(4)); }
    out[hand] = [c, r, j, Number(Math.max(0, 1 - (c + r + j)).toFixed(4))];
  }
  return out;
}

export function setRangesData(jsonObj, storage = globalThis.localStorage) {
  if (!jsonObj || typeof jsonObj.OR !== 'object' || typeof jsonObj.DEF !== 'object') throw new Error('Invalid ranges JSON');
  const next = cloneRangeData(jsonObj);
  if (tuningRules) {
    const prot = new Set(tuningRules.meta?.protectedHands || []);
    for (const m of ['OR', 'DEF']) for (const s of Object.keys(next[m] || {})) next[m][s] = applySeatTuning(next[m][s], tuningRules[m]?.[s], prot);
  }
  defaultRangesData = next;
  syncProfilesFromStorage(storage);
  CACHE.clear();
}

export async function loadRangesDir(dirUrl = './src/data/ranges') {
  const next = { OR: {}, DEF: {} };
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const rPath = path.resolve('src/data/range_tuning_rules.json');
    if (fs.existsSync(rPath)) tuningRules = JSON.parse(fs.readFileSync(rPath, 'utf8'));
    for (const [m, s, f] of RANGE_FILES) {
      const p = path.resolve(dirUrl, f);
      if (fs.existsSync(p)) next[m][s] = JSON.parse(fs.readFileSync(p, 'utf8')).hands || {};
    }
  } else {
    try { const rr = await fetch('./src/data/range_tuning_rules.json'); if (rr.ok) tuningRules = await rr.json(); } catch { /* optional */ }
    await Promise.all(RANGE_FILES.map(async ([m, s, f]) => { const r = await fetch(`${dirUrl}/${f}`); if (r.ok) next[m][s] = (await r.json()).hands || {}; }));
  }
  setRangesData(next);
  return defaultRangesData;
}

export async function loadRangesJson(url = './src/data/ranges_9max.json') {
  if (url.endsWith('ranges') || url.includes('ranges_9max.json')) { try { return await loadRangesDir('./src/data/ranges'); } catch { /* fallback */ } }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to load: ${resp.status}`);
  setRangesData(await resp.json());
  return defaultRangesData;
}

if (typeof process !== 'undefined' && process.versions?.node) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rPath = path.resolve('src/data/range_tuning_rules.json');
  if (fs.existsSync(rPath)) tuningRules = JSON.parse(fs.readFileSync(rPath, 'utf8'));
  if (fs.existsSync(path.resolve('src/data/ranges/or_utg.json'))) {
    const next = { OR: {}, DEF: {} };
    for (const [m, s, f] of RANGE_FILES) { const p = path.resolve('src/data/ranges', f); if (fs.existsSync(p)) next[m][s] = JSON.parse(fs.readFileSync(p, 'utf8')).hands || {}; }
    setRangesData(next);
  }
}

export function expandRangeSpec(specList) {
  const out = new Set();
  for (const token of specList) {
    if (token.length === 2 && token[0] === token[1]) out.add(token);
    else if (token.endsWith('+') && token.length === 3 && token[0] === token[1]) for (let i = R.indexOf(token[0]); i >= 0; i--) out.add(R[i] + R[i]);
    else if (token.endsWith('+') && token.length === 4) { const hi = R.indexOf(token[0]); for (let i = R.indexOf(token[1]); i > hi; i--) out.add(token[0] + R[i] + token[2]); }
    else if (token.includes('-')) { const [a, b] = token.split('-'); const s = R.indexOf(a[1]), e = R.indexOf(b[1]); for (let i = Math.min(s, e); i <= Math.max(s, e); i++) out.add(a[0] + R[i] + (a[2] || '')); }
    else if (token) out.add(token);
  }
  return [...out];
}

export function resolveRangeOverride(childJson, parentData = defaultRangesData) { return resolveStoreOverride(childJson, parentData); }

export function getSeatStrategyMap(seat = 'BTN', mode = 'OR', effStackBb = 100) {
  const s = SEATS_9MAX.includes(seat) ? seat : 'BTN', m = mode === 'DEF' ? 'DEF' : 'OR', stack = Number(effStackBb) || 100;
  const key = `STRAT_${getActiveProfileId()}_${s}_${m}_${stack >= 60 ? 'D' : (stack >= 35 ? 'M' : 'S')}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const raw = (getActiveProfileData()?.[m]?.[s]) || (defaultRangesData[m]?.[s]) || {};
  const baseMap = new Map();
  if (Array.isArray(raw)) for (const h of expandRangeSpec(raw)) baseMap.set(h, Object.freeze({ call: 1, raise: 1, jam: 0, fold: 0 }));
  else for (const [spec, tup] of Object.entries(raw)) {
    const [call = 0, raise = 0, jam = 0, fold = 0] = Array.isArray(tup) ? tup : [tup, tup, 0, 0];
    if (call + raise + jam > 0) for (const h of expandRangeSpec([spec])) baseMap.set(h, Object.freeze({ call, raise, jam, fold }));
  }
  const map = adjustStrategyByEffStack(baseMap, { effStackBb: stack, mode: m });
  CACHE.set(key, map);
  return map;
}

export function extractPotReachWeights(stratMap, potType = 'SRP', role = 'CALLER') { const out = new Map(); for (const [h, st] of stratMap.entries()) { const w = potType === '3BP' ? (role === 'AGGRESSOR' ? st.raise : st.call) : (role === 'CALLER' ? st.call : st.raise); if (w > 0) out.set(h, w); } return out; }
export function setActiveProfileId(id, st = globalThis.localStorage) { CACHE.clear(); return setStoreProfileId(id, st); }
export function saveNamedRangeProfile(name, partial, st = globalThis.localStorage, targetId = null) { CACHE.clear(); return saveProfileRecord(name, partial, defaultRangesData, st, targetId); }
export function deleteRangeProfile(id, st = globalThis.localStorage) { CACHE.clear(); return deleteProfileRecord(id, st); }
export function exportProfileJson(id = getActiveProfileId()) { const p = id === DEFAULT_PROFILE_ID ? null : getActiveProfileData(); return JSON.stringify(p ? cloneRangeData(p) : { name: 'Default_9Max_100BB', ...cloneRangeData(defaultRangesData) }, null, 2); }
export function importProfileJson(txt, name = '', st = globalThis.localStorage) { const p = typeof txt === 'string' ? JSON.parse(txt) : txt; const base = p.extends ? resolveRangeOverride(p, defaultRangesData) : p; return saveNamedRangeProfile(name || p.name || 'Imported', base, st); }
export function resetCustomProfilesForTest(st = null) { CACHE.clear(); resetProfilesStore(st); }
export function getSeatRange(seat = 'BTN', mode = 'OR', effStackBb = 100) { return Object.freeze([...getSeatStrategyMap(seat, mode, effStackBb).keys()]); }
export function getAllValidHuPairs() { const p = []; for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) p.push(Object.freeze({ earlyIdx: i, lateIdx: j, earlyPos: SEATS_9MAX[i], latePos: SEATS_9MAX[j] })); return Object.freeze(p); }
export function getRangeComboCount(list) { let c = 0; for (const h of list) c += h.length === 2 ? 6 : (h[2] === 's' ? 4 : 12); return c; }

