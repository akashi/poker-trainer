const R = 'AKQJT98765432';

export const SEATS_9MAX = Object.freeze([
  'UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'
]);

let activeRangesData = { OR: {}, DEF: {} };
const CACHE = new Map();

export function setRangesData(jsonObj) {
  if (!jsonObj || typeof jsonObj.OR !== 'object' || typeof jsonObj.DEF !== 'object') {
    throw new Error('Invalid ranges JSON format: requires OR and DEF objects');
  }
  activeRangesData = jsonObj;
  CACHE.clear();
}

export async function loadRangesJson(url = './data/ranges_9max.json') {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const raw = fs.readFileSync(path.resolve('data/ranges_9max.json'), 'utf8');
    setRangesData(JSON.parse(raw));
    return activeRangesData;
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to load ranges JSON: ${resp.status}`);
  setRangesData(await resp.json());
  return activeRangesData;
}

if (typeof process !== 'undefined' && process.versions?.node) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const p = path.resolve('data/ranges_9max.json');
  if (fs.existsSync(p)) {
    setRangesData(JSON.parse(fs.readFileSync(p, 'utf8')));
  }
}

export function expandRangeSpec(specList) {
  const out = new Set();
  for (const token of specList) {
    if (token.length === 2 && token[0] === token[1]) {
      out.add(token);
    } else if (token.endsWith('+') && token.length === 3 && token[0] === token[1]) {
      for (let i = R.indexOf(token[0]); i >= 0; i--) out.add(R[i] + R[i]);
    } else if (token.endsWith('+') && token.length === 4) {
      const hi = R.indexOf(token[0]);
      for (let i = R.indexOf(token[1]); i > hi; i--) out.add(token[0] + R[i] + token[2]);
    } else if (token.includes('-')) {
      const [a, b] = token.split('-');
      const s = R.indexOf(a[1]);
      const e = R.indexOf(b[1]);
      for (let i = Math.min(s, e); i <= Math.max(s, e); i++) out.add(a[0] + R[i] + (a[2] || ''));
    } else {
      out.add(token);
    }
  }
  return [...out];
}

export function getSeatRange(seat = 'BTN', mode = 'OR') {
  const s = SEATS_9MAX.includes(seat) ? seat : 'BTN';
  const m = mode === 'DEF' ? 'DEF' : 'OR';
  const key = `${s}_${m}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const tbl = m === 'OR' ? activeRangesData.OR : activeRangesData.DEF;
  const spec = tbl[s] || [];
  const expanded = Object.freeze(expandRangeSpec(spec));
  CACHE.set(key, expanded);
  return expanded;
}

export function getAllValidHuPairs() {
  const pairs = [];
  for (let i = 0; i < SEATS_9MAX.length; i++) {
    for (let j = i + 1; j < SEATS_9MAX.length; j++) {
      pairs.push(Object.freeze({
        earlyIdx: i,
        lateIdx: j,
        earlyPos: SEATS_9MAX[i],
        latePos: SEATS_9MAX[j]
      }));
    }
  }
  return Object.freeze(pairs);
}

export function getRangeComboCount(rangeList) {
  let count = 0;
  for (const h of rangeList) count += h.length === 2 ? 6 : (h[2] === 's' ? 4 : 12);
  return count;
}
