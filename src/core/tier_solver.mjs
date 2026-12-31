import { HAND_RANK, RANK_VALUE } from '../defs/cards_def.mjs';
import { evaluateSevenCards, evaluateBestSeven } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';

export const NODE_PROFILES = Object.freeze({
  GTO_EQ: Object.freeze({ label: 'GTO均衡型', bluffMult: 1.00, thinMult: 1.00, foldMult: 1.00 }),
  NIT_PASSIVE: Object.freeze({ label: '堅実・ブラフ過少', bluffMult: 0.25, thinMult: 0.50, foldMult: 1.15 }),
  LAG_AGGRO: Object.freeze({ label: '攻撃的・ブラフ過多', bluffMult: 1.75, thinMult: 1.25, foldMult: 0.85 }),
  STATION_MERGE: Object.freeze({ label: 'コール過多・マージ型', bluffMult: 0.50, thinMult: 1.50, foldMult: 0.65 })
});

const TIER_CACHE = new Map();
const EVAL_CACHE = new Map();

export function classifyRangeInto4Tiers(rangeList, board, deadCards = []) {
  const cacheKey = `${board.join('')}|${deadCards.join('')}|${rangeList.join(',')}`;
  const cached = TIER_CACHE.get(cacheKey);
  if (cached) return cached;

  const dead = [...board, ...deadCards];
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
  const boardHasPair = boardPairVal > 0;

  const tier1Nuts = [], tier2StrongMarginal = [], tier3WeakMarginal = [], tier4AirBluff = [];
  const sevenBuf = [board[0], board[1], board[2], board[3], board[4], '', ''];
  const entries = expandRangeCombos(rangeList, dead);

  for (let e = 0; e < entries.length; e++) {
    const combos = entries[e].combos;
    for (let i = 0; i < combos.length; i++) {
      const c2 = combos[i];
      sevenBuf[5] = c2[0];
      sevenBuf[6] = c2[1];
      const code = c2[0] + c2[1];
      const p0 = RANK_VALUE[c2[0][0]], p1 = RANK_VALUE[c2[1][0]];
      const ev = evaluateSevenCards(sevenBuf);

      if (boardHasPair) {
        if (ev.rank >= HAND_RANK.THREE_OF_A_KIND) tier1Nuts.push(code);
        else if (ev.rank === HAND_RANK.TWO_PAIR) {
          const isOverBoardPair = p0 === p1 && p0 > boardPairVal;
          const isTopNonPairHit = (p0 === topNonPairVal && p1 >= 12) || (p1 === topNonPairVal && p0 >= 12);
          if (isOverBoardPair || isTopNonPairHit) tier2StrongMarginal.push(code);
          else tier3WeakMarginal.push(code);
        } else {
          tier4AirBluff.push(code);
        }
      } else if (ev.rank >= HAND_RANK.TWO_PAIR) {
        tier1Nuts.push(code);
      } else if (ev.rank === HAND_RANK.ONE_PAIR) {
        const isOverPair = p0 === p1 && p0 > topBoardVal;
        const isStrongTp = (p0 === topBoardVal && p1 >= 12) || (p1 === topBoardVal && p0 >= 12);
        if (isOverPair || isStrongTp) tier2StrongMarginal.push(code);
        else tier3WeakMarginal.push(code);
      } else {
        tier4AirBluff.push(code);
      }
    }
  }
  const result = Object.freeze({ tier1Nuts, tier2StrongMarginal, tier3WeakMarginal, tier4AirBluff });
  if (TIER_CACHE.size > 256) TIER_CACHE.clear();
  TIER_CACHE.set(cacheKey, result);
  return result;
}

export function buildNodeLockedBetRange(baseRange, board, betRatio, profileKey = 'GTO_EQ', deadCards = []) {
  const prof = NODE_PROFILES[profileKey] || NODE_PROFILES.GTO_EQ;
  const tiers = classifyRangeInto4Tiers(baseRange, board, deadCards);
  const isPolarized = betRatio >= 0.75;
  const weighted = [];
  for (let i = 0; i < tiers.tier1Nuts.length; i++) weighted.push({ code: tiers.tier1Nuts[i], tier: 1, weight: 1.0 });
  if (!isPolarized) {
    for (let i = 0; i < tiers.tier2StrongMarginal.length; i++) weighted.push({ code: tiers.tier2StrongMarginal[i], tier: 2, weight: prof.thinMult });
  }
  for (let i = 0; i < tiers.tier4AirBluff.length; i++) weighted.push({ code: tiers.tier4AirBluff[i], tier: 4, weight: prof.bluffMult });

  return Object.freeze({
    isPolarized, profile: prof, tiers, weighted,
    activeTier1Count: tiers.tier1Nuts.length,
    activeTier2Count: isPolarized ? 0 : tiers.tier2StrongMarginal.length,
    activeTier4Count: tiers.tier4AirBluff.length
  });
}

export function evaluateThreeWayActions({
  board, hero, baseVillainRange, betRatio,
  potBb = 10, effStackBb = 100, profileKey = 'GTO_EQ'
}) {
  const eKey = `${board.join('')}|${hero.join('')}|${betRatio}|${potBb}|${effStackBb}|${profileKey}|${baseVillainRange.length}`;
  const hit = EVAL_CACHE.get(eKey);
  if (hit) return hit;

  const actualBet = Math.min(potBb * betRatio, effStackBb);
  const reqEq = (actualBet / potBb) / (1 + 2 * (actualBet / potBb));
  const locked = buildNodeLockedBetRange(baseVillainRange, board, betRatio, profileKey, hero);
  const sevenBuf = [board[0], board[1], board[2], board[3], board[4], hero[0], hero[1]];
  const heroScore = evaluateBestSeven(sevenBuf);

  let winW = 0, loseW = 0, tieW = 0, foldToRaiseW = 0, callRaiseWinW = 0, callRaiseLoseW = 0;
  for (let i = 0; i < locked.weighted.length; i++) {
    const item = locked.weighted[i];
    sevenBuf[5] = item.code.slice(0, 2);
    sevenBuf[6] = item.code.slice(2, 4);
    const vScore = evaluateBestSeven(sevenBuf);
    const cmp = heroScore > vScore ? 1 : (heroScore < vScore ? -1 : 0);
    if (cmp > 0) winW += item.weight; else if (cmp < 0) loseW += item.weight; else tieW += item.weight;
    if (item.tier >= 2) foldToRaiseW += item.weight; else if (cmp > 0) callRaiseWinW += item.weight; else if (cmp < 0) callRaiseLoseW += item.weight;
  }

  const totalW = winW + loseW + tieW;
  const eq = totalW > 0 ? (winW + 0.5 * tieW) / totalW : 0;
  const callEv = totalW > 0 ? eq * (potBb + actualBet) - (1 - eq) * actualBet : -actualBet;
  const foldRate = totalW > 0 ? Math.min(0.95, (foldToRaiseW / totalW) * locked.profile.foldMult) : 0;
  const calledTotal = callRaiseWinW + callRaiseLoseW;
  const winWhenCalled = calledTotal > 0 ? callRaiseWinW / calledTotal : 0;

  let bestRaiseKey = 'RAISE_2.2X', bestRaiseEv = -Infinity;
  const mults = [['RAISE_2.2X', 2.2], ['RAISE_3.0X', 3.0], ['RAISE_ALLIN', effStackBb / Math.max(0.1, actualBet)]];
  for (let m = 0; m < mults.length; m++) {
    const raiseAmt = Math.min(effStackBb, Math.max(actualBet * 2, actualBet * mults[m][1]));
    if (raiseAmt <= actualBet + 0.01) continue;
    const evCalled = winWhenCalled * (potBb + actualBet + raiseAmt) - (1 - winWhenCalled) * raiseAmt;
    const totalRaiseEv = foldRate * (potBb + actualBet) + (1 - foldRate) * evCalled;
    if (totalRaiseEv > bestRaiseEv) { bestRaiseEv = totalRaiseEv; bestRaiseKey = mults[m][0]; }
  }

  const evs = { fold: 0, call: callEv, raise: bestRaiseEv };
  let bestAction = 'FOLD';
  if (evs.call > 0 && evs.call >= evs.raise) bestAction = 'CALL';
  else if (evs.raise > 0 && evs.raise > evs.call) bestAction = bestRaiseKey;

  const out = Object.freeze({ bestAction, evs, eq, reqEq, actualBet, locked });
  if (EVAL_CACHE.size > 256) EVAL_CACHE.clear();
  EVAL_CACHE.set(eKey, out);
  return out;
}
