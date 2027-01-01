import { SEATS_9MAX } from './preflop_tables.mjs';

export const TEXTURE_FILES = Object.freeze({
  TEX_01: 'src/data/spots/tex01_dry.json',
  TEX_02: 'src/data/spots/tex02_flush.json',
  TEX_03: 'src/data/spots/tex03_straight.json',
  TEX_04: 'src/data/spots/tex04_paired.json',
  TEX_05: 'src/data/spots/tex05_missed.json',
  TEX_06: 'src/data/spots/tex06_overcard.json',
  TEX_07: 'src/data/spots/tex07_superwet.json'
});

export const PATTERN_DIRS = Object.freeze({
  '9MAX': 'src/data/spots/9max',
  '6MAX': 'src/data/spots/6max',
  '3MAX': 'src/data/spots/3max',
  '2MAX': 'src/data/spots/2max',
  TRAP_SLOW: 'src/data/spots/trap',
  FAST_CAP: 'src/data/spots/cap',
  LAG_AGGRO: 'src/data/spots/lag',
  CUSTOM: 'src/data/spots/custom'
});

const VALID_ACTIONS = new Set(['FOLD', 'CALL', 'RAISE_2.2X', 'RAISE_3.0X', 'RAISE_ALLIN']);
const POOL_CACHE = new Map();

export function parseAndValidateSpots(rawList, expectedTex = null) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('Spot JSON must be a non-empty array');
  }
  return Object.freeze(rawList.map((item, idx) => {
    const tex = String(item.texture || expectedTex || 'TEX_01');
    if (!Array.isArray(item.board) || item.board.length !== 5) throw new Error(`Invalid board at ${tex}[${idx}]`);
    if (!Array.isArray(item.hero) || item.hero.length !== 2) throw new Error(`Invalid hero hand at ${tex}[${idx}]`);
    if (!SEATS_9MAX.includes(item.villainPos) || !SEATS_9MAX.includes(item.heroPos)) {
      throw new Error(`Invalid 9-Max seat at ${tex}[${idx}]`);
    }
    if (!Array.isArray(item.villainRange) || item.villainRange.length === 0) {
      throw new Error(`Empty villainRange at ${tex}[${idx}]`);
    }
    const rawSolved = item.solvedAction ? String(item.solvedAction) : '';
    return Object.freeze({
      id: String(item.id || `${tex}_${idx + 1}`),
      texture: tex,
      potType: item.potType === '3BP' ? '3BP' : 'SRP',
      villainPos: item.villainPos,
      heroPos: item.heroPos,
      villainBb: Number(item.villainBb || 50),
      heroBb: Number(item.heroBb || 50),
      playersLeft: Number(item.playersLeft || 450),
      avgBb: Number(item.avgBb || 35),
      potBb: Number(item.potBb || 10),
      betRatio: Number(item.betRatio || 0.50),
      board: Object.freeze([...item.board]),
      hero: Object.freeze([...item.hero]),
      solvedAction: VALID_ACTIONS.has(rawSolved) ? rawSolved : '',
      streetHistory: Object.freeze(Array.isArray(item.streetHistory) ? [...item.streetHistory] : []),
      fearTarget: String(item.fearTarget || 'ノーキャップ全セット・完成役残存'),
      villainRange: Object.freeze([...item.villainRange])
    });
  }));
}

async function loadFromDir(baseDir, subDir) {
  const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);
  const entries = Object.entries(TEXTURE_FILES);
  if (isNode) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const all = [];
    for (const [tex, relPath] of entries) {
      const fileName = relPath.split('/').pop();
      const target = path.resolve(baseDir, subDir, fileName);
      if (!fs.existsSync(target)) return null;
      all.push(...parseAndValidateSpots(JSON.parse(fs.readFileSync(target, 'utf8')), tex));
    }
    return Object.freeze(all);
  }
  const chunks = await Promise.all(
    entries.map(async ([tex, relPath]) => {
      const fileName = relPath.split('/').pop();
      const resp = await fetch(`${baseDir}/${subDir}/${fileName}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return parseAndValidateSpots(await resp.json(), tex);
    })
  );
  return Object.freeze(chunks.flat());
}

export async function loadAllSpotPools(baseDir = '.') {
  if (POOL_CACHE.has('DEFAULT')) return POOL_CACHE.get('DEFAULT');
  const pool = await loadFromDir(baseDir, 'src/data/spots');
  POOL_CACHE.set('DEFAULT', pool);
  return pool;
}

export async function loadSpotPoolForPattern(patternKey = '9MAX', baseDir = '.') {
  if (POOL_CACHE.has(patternKey)) return POOL_CACHE.get(patternKey);
  const subDir = PATTERN_DIRS[patternKey];
  if (subDir) {
    try {
      const customPool = await loadFromDir(baseDir, subDir);
      if (customPool && customPool.length > 0) {
        POOL_CACHE.set(patternKey, customPool);
        return customPool;
      }
    } catch { /* fallback to default pool if pattern folder not generated yet */ }
  }
  return loadAllSpotPools(baseDir);
}

export function selectStorySpot(
  spotPool,
  { heroPos = 'ALL', villainPos = 'RANDOM', texture = 'ALL', potType = 'ALL', excludeId = '' } = {},
  rng = Math.random
) {
  let candidates = spotPool.filter((s) => s.id !== excludeId);
  if (candidates.length === 0) candidates = [...spotPool];
  for (const [val, skip, fn] of [
    [texture, 'ALL', (s) => s.texture === texture],
    [heroPos, 'ALL', (s) => s.heroPos === heroPos],
    [villainPos, 'RANDOM', (s) => s.villainPos === villainPos],
    [potType, 'ALL', (s) => s.potType === potType]
  ]) {
    if (val !== skip) {
      const hit = candidates.filter(fn);
      if (hit.length > 0) candidates = hit;
    }
  }
  return candidates[Math.floor(rng() * candidates.length)];
}

