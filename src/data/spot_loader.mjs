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

const VALID_ACTIONS = new Set(['FOLD', 'CALL', 'RAISE_2.2X', 'RAISE_3.0X', 'RAISE_ALLIN']);

export function parseAndValidateSpots(rawList, expectedTex = null) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('Spot JSON must be a non-empty array');
  }
  return Object.freeze(rawList.map((item, idx) => {
    const tex = String(item.texture || expectedTex || 'TEX_01');
    if (!Array.isArray(item.board) || item.board.length !== 5) {
      throw new Error(`Invalid board at ${tex}[${idx}]`);
    }
    if (!Array.isArray(item.hero) || item.hero.length !== 2) {
      throw new Error(`Invalid hero hand at ${tex}[${idx}]`);
    }
    if (!SEATS_9MAX.includes(item.villainPos) || !SEATS_9MAX.includes(item.heroPos)) {
      throw new Error(`Invalid 9-Max seat at ${tex}[${idx}]`);
    }
    if (!Array.isArray(item.villainRange) || item.villainRange.length === 0) {
      throw new Error(`Empty villainRange at ${tex}[${idx}]`);
    }
    const rawSolved = item.solvedAction ? String(item.solvedAction) : '';
    const solvedAction = VALID_ACTIONS.has(rawSolved) ? rawSolved : '';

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
      solvedAction,
      streetHistory: Object.freeze(Array.isArray(item.streetHistory) ? [...item.streetHistory] : []),
      fearTarget: String(item.fearTarget || 'ノーキャップ全セット・完成役残存'),
      villainRange: Object.freeze([...item.villainRange])
    });
  }));
}

export async function loadAllSpotPools(baseDir = '.') {
  const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);
  const entries = Object.entries(TEXTURE_FILES);

  if (isNode) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const all = [];
    for (const [tex, relPath] of entries) {
      const rawJson = JSON.parse(fs.readFileSync(path.resolve(baseDir, relPath), 'utf8'));
      all.push(...parseAndValidateSpots(rawJson, tex));
    }
    return Object.freeze(all);
  }

  const chunks = await Promise.all(
    entries.map(async ([tex, relPath]) => {
      const resp = await fetch(`${baseDir}/${relPath}`);
      if (!resp.ok) throw new Error(`Failed to fetch ${relPath}: ${resp.status}`);
      return parseAndValidateSpots(await resp.json(), tex);
    })
  );
  return Object.freeze(chunks.flat());
}

export function selectStorySpot(
  spotPool,
  { heroPos = 'ALL', villainPos = 'RANDOM', texture = 'ALL', potType = 'ALL', excludeId = '' } = {},
  rng = Math.random
) {
  let candidates = spotPool.filter((s) => s.id !== excludeId);
  if (candidates.length === 0) candidates = [...spotPool];

  const byTex = texture !== 'ALL' ? candidates.filter((s) => s.texture === texture) : candidates;
  if (byTex.length > 0) candidates = byTex;

  const byHero = heroPos !== 'ALL' ? candidates.filter((s) => s.heroPos === heroPos) : candidates;
  if (byHero.length > 0) candidates = byHero;

  const byVillain = villainPos !== 'RANDOM' ? candidates.filter((s) => s.villainPos === villainPos) : candidates;
  if (byVillain.length > 0) candidates = byVillain;

  const byPot = potType !== 'ALL' ? candidates.filter((s) => s.potType === potType) : candidates;
  if (byPot.length > 0) candidates = byPot;

  return candidates[Math.floor(rng() * candidates.length)];
}
