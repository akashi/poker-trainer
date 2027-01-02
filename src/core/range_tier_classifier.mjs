import { HAND_RANK, RANK_VALUE } from '../defs/cards_def.mjs';
import { evaluateBestSeven } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';

const TIER_CACHE = new Map();

export function fastRangeTag(rangeList) {
  const n = rangeList.length;
  return n === 0 ? '0' : `${n}:${rangeList[0]}:${rangeList[n >> 1]}:${rangeList[n - 1]}`;
}

export function clearTierCache() {
  TIER_CACHE.clear();
}

export function classifyRangeInto4Tiers(rangeList, board, deadCards = []) {
  const cacheKey = `${board.join('')}|${deadCards.join('')}|${fastRangeTag(rangeList)}`;
  const cached = TIER_CACHE.get(cacheKey);
  if (cached) return cached;

  const bCounts = new Int32Array(15);
  let topBoardVal = 0, boardPairVal = 0, topNonPairVal = 0;
  for (let i = 0; i < 5; i++) {
    const v = RANK_VALUE[board[i][0]];
    bCounts[v]++;
    if (v > topBoardVal) topBoardVal = v;
  }
  for (let v = 14; v >= 2; v--) {
    if (bCounts[v] >= 2 && boardPairVal === 0) boardPairVal = v;
    if (bCounts[v] === 1 && topNonPairVal === 0) topNonPairVal = v;
  }

  const tier1Nuts = [], tier2StrongMarginal = [], tier3WeakMarginal = [], tier4AirBluff = [];
  const t1Scores = [], t2Scores = [], t4Scores = [];
  const sevenBuf = [board[0], board[1], board[2], board[3], board[4], '', ''];
  const entries = expandRangeCombos(rangeList, [...board, ...deadCards]);

  for (let e = 0; e < entries.length; e++) {
    const combos = entries[e].combos;
    for (let i = 0; i < combos.length; i++) {
      const c2 = combos[i];
      sevenBuf[5] = c2[0];
      sevenBuf[6] = c2[1];
      const code = c2[0] + c2[1];
      const score = evaluateBestSeven(sevenBuf);
      const rank = Math.floor(score / 1e10);
      const p0 = RANK_VALUE[c2[0][0]], p1 = RANK_VALUE[c2[1][0]];

      if (boardPairVal > 0) {
        if (rank >= HAND_RANK.THREE_OF_A_KIND) { tier1Nuts.push(code); t1Scores.push(score); }
        else if (rank === HAND_RANK.TWO_PAIR) {
          const isStrong = (p0 === p1 && p0 > boardPairVal) || (p0 === topNonPairVal && p1 >= 12) || (p1 === topNonPairVal && p0 >= 12);
          if (isStrong) { tier2StrongMarginal.push(code); t2Scores.push(score); }
          else tier3WeakMarginal.push(code);
        } else { tier4AirBluff.push(code); t4Scores.push(score); }
      } else if (rank >= HAND_RANK.TWO_PAIR) { tier1Nuts.push(code); t1Scores.push(score); }
      else if (rank === HAND_RANK.ONE_PAIR) {
        const isStrong = (p0 === p1 && p0 > topBoardVal) || (p0 === topBoardVal && p1 >= 12) || (p1 === topBoardVal && p0 >= 12);
        if (isStrong) { tier2StrongMarginal.push(code); t2Scores.push(score); }
        else tier3WeakMarginal.push(code);
      } else { tier4AirBluff.push(code); t4Scores.push(score); }
    }
  }
  const result = Object.freeze({ tier1Nuts, tier2StrongMarginal, tier3WeakMarginal, tier4AirBluff, _s1: t1Scores, _s2: t2Scores, _s4: t4Scores });
  if (TIER_CACHE.size > 256) TIER_CACHE.clear();
  TIER_CACHE.set(cacheKey, result);
  return result;
}
