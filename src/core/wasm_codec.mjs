import { expandHandCombos } from './combinatorics.mjs';
import { expandRangeSpec } from '../data/preflop_tables.mjs';
import { classifyRangeInto4Tiers, NODE_PROFILES } from './tier_solver.mjs';

const RANK_CHARS = '23456789TJQKA';
const SUIT_CHARS = 'cdhs';
const POSTFLOP_ORDER = Object.freeze(['SB', 'BB', 'UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN']);

export function isHeroOop(heroPos, villainPos) {
  const hIdx = POSTFLOP_ORDER.indexOf(heroPos);
  const vIdx = POSTFLOP_ORDER.indexOf(villainPos);
  if (hIdx < 0 || vIdx < 0 || hIdx === vIdx) {
    throw new Error(`Invalid postflop matchup: ${heroPos} vs ${villainPos}`);
  }
  return hIdx < vIdx;
}

export function cardToRustId(code) {
  const r = RANK_CHARS.indexOf(code[0]);
  const s = SUIT_CHARS.indexOf(code[1]);
  if (r < 0 || s < 0 || code.length !== 2) throw new Error(`Invalid card: ${code}`);
  return r * 4 + s;
}

export function rustIdToCard(id) {
  return RANK_CHARS[(id / 4) | 0] + SUIT_CHARS[id % 4];
}

export function comboTo1326Index(c1, c2) {
  const a = Math.min(c1, c2);
  const b = Math.max(c1, c2);
  return ((a * (103 - a)) >> 1) + (b - a - 1);
}

export function rangeWeightsTo1326(rangeInput, deadCards = []) {
  const weights = new Float32Array(1326);
  if (rangeInput instanceof Map) {
    for (const [notation, w] of rangeInput.entries()) {
      const clamped = Math.max(0, Math.min(1, Number(w) || 0));
      if (clamped <= 0) continue;
      for (const [c1, c2] of expandHandCombos(notation, deadCards)) {
        weights[comboTo1326Index(cardToRustId(c1), cardToRustId(c2))] = clamped;
      }
    }
    return weights;
  }
  for (const notation of expandRangeSpec(rangeInput || [])) {
    for (const [c1, c2] of expandHandCombos(notation, deadCards)) {
      weights[comboTo1326Index(cardToRustId(c1), cardToRustId(c2))] = 1.0;
    }
  }
  return weights;
}

export function rangeTo1326Weights(rangeList, deadCards = []) {
  return rangeWeightsTo1326(rangeList, deadCards);
}

export function buildProfileWeighted1326(baseRange, board, betRatio, profileKey = 'GTO_EQ', deadCards = []) {
  const prof = NODE_PROFILES[profileKey] || NODE_PROFILES.GTO_EQ;
  const isMap = baseRange instanceof Map;
  const list = isMap ? [...baseRange.keys()] : expandRangeSpec(baseRange);
  const tiers = classifyRangeInto4Tiers(list, board, deadCards);
  const weights = new Float32Array(1326);
  let maxW = 0;

  const getBaseW = (code) => {
    if (!isMap) return 1.0;
    const r1 = code[0], r2 = code[2];
    const lbl = r1 === r2 ? r1 + r2 : (RANK_CHARS.indexOf(r1) > RANK_CHARS.indexOf(r2) ? r1 + r2 : r2 + r1) + (code[1] === code[3] ? 's' : 'o');
    return baseRange.get(lbl) ?? baseRange.get(code) ?? 1.0;
  };

  const applyList = (arr, mult) => {
    for (const code of arr) {
      const w = getBaseW(code) * mult;
      if (w > maxW) maxW = w;
      const idx = comboTo1326Index(cardToRustId(code.slice(0, 2)), cardToRustId(code.slice(2, 4)));
      weights[idx] = Math.max(weights[idx], w);
    }
  };
  applyList(tiers.tier1Nuts, 1.0);
  applyList(tiers.tier2StrongMarginal, prof.thinMult);
  applyList(tiers.tier3WeakMarginal, prof.thinMult);
  applyList(tiers.tier4AirBluff, prof.bluffMult);
  if (maxW > 1.0) {
    for (let i = 0; i < 1326; i++) weights[i] /= maxW;
  }
  return weights;
}

