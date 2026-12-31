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

export function rangeTo1326Weights(rangeList, deadCards = []) {
  const weights = new Float32Array(1326);
  for (const notation of expandRangeSpec(rangeList)) {
    for (const [c1, c2] of expandHandCombos(notation, deadCards)) {
      weights[comboTo1326Index(cardToRustId(c1), cardToRustId(c2))] = 1.0;
    }
  }
  return weights;
}

export function buildProfileWeighted1326(baseRange, board, betRatio, profileKey = 'GTO_EQ', deadCards = []) {
  const prof = NODE_PROFILES[profileKey] || NODE_PROFILES.GTO_EQ;
  const tiers = classifyRangeInto4Tiers(expandRangeSpec(baseRange), board, deadCards);
  const weights = new Float32Array(1326);
  let maxW = 0;
  const applyList = (list, w) => {
    if (w > maxW) maxW = w;
    for (const code of list) {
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

export function splitActions(actStr) {
  return String(actStr || '').split(/[:,/]/).map((s) => s.trim()).filter(Boolean);
}

export function mapActionLabels(actStr) {
  return splitActions(actStr).map((s) => {
    const low = s.toLowerCase();
    if (low.includes('fold')) return 'FOLD';
    if (low.includes('call')) return 'CALL';
    if (low.includes('allin')) return 'RAISE_ALLIN';
    return /raise|bet/.test(low) ? 'RAISE_2.2X' : 'CALL';
  });
}

