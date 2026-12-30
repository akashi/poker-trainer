import { HAND_RANK, parseCard } from '../defs/cards_def.mjs';
import { evaluateSevenCards, compareSevenCards } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';

export const NODE_PROFILES = Object.freeze({
  GTO_EQ: Object.freeze({ label: 'GTO均衡型', bluffMult: 1.00, thinMult: 1.00, foldMult: 1.00 }),
  NIT_PASSIVE: Object.freeze({ label: '堅実・ブラフ過少', bluffMult: 0.25, thinMult: 0.50, foldMult: 1.15 }),
  LAG_AGGRO: Object.freeze({ label: '攻撃的・ブラフ過多', bluffMult: 1.75, thinMult: 1.25, foldMult: 0.85 }),
  STATION_MERGE: Object.freeze({ label: 'コール過多・マージ型', bluffMult: 0.50, thinMult: 1.50, foldMult: 0.65 })
});

export function classifyRangeInto4Tiers(rangeList, board, deadCards = []) {
  const dead = [...board, ...deadCards];
  const topBoardVal = Math.max(...board.map((c) => parseCard(c).value));
  const tier1Nuts = [];
  const tier2StrongMarginal = [];
  const tier3WeakMarginal = [];
  const tier4AirBluff = [];

  for (const item of expandRangeCombos(rangeList, dead)) {
    for (const c2 of item.combos) {
      const code = c2[0] + c2[1];
      const ev = evaluateSevenCards([...c2, ...board]);
      if (ev.rank >= HAND_RANK.TWO_PAIR) {
        tier1Nuts.push(code);
      } else if (ev.rank === HAND_RANK.ONE_PAIR) {
        const p0 = parseCard(c2[0]).value;
        const p1 = parseCard(c2[1]).value;
        const isOverPair = p0 === p1 && p0 > topBoardVal;
        const isStrongTp = (p0 === topBoardVal && p1 >= 12) || (p1 === topBoardVal && p0 >= 12);
        if (isOverPair || isStrongTp) tier2StrongMarginal.push(code);
        else tier3WeakMarginal.push(code);
      } else {
        tier4AirBluff.push(code);
      }
    }
  }
  return Object.freeze({ tier1Nuts, tier2StrongMarginal, tier3WeakMarginal, tier4AirBluff });
}

export function buildNodeLockedBetRange(baseRange, board, betRatio, profileKey = 'GTO_EQ', deadCards = []) {
  const prof = NODE_PROFILES[profileKey] || NODE_PROFILES.GTO_EQ;
  const tiers = classifyRangeInto4Tiers(baseRange, board, deadCards);
  const isPolarized = betRatio >= 0.75;
  const weighted = [];

  for (const c of tiers.tier1Nuts) weighted.push({ code: c, tier: 1, weight: 1.0 });
  if (!isPolarized) {
    for (const c of tiers.tier2StrongMarginal) weighted.push({ code: c, tier: 2, weight: prof.thinMult });
  }
  for (const c of tiers.tier4AirBluff) weighted.push({ code: c, tier: 4, weight: prof.bluffMult });

  return Object.freeze({
    isPolarized,
    profile: prof,
    tiers,
    weighted,
    activeTier1Count: tiers.tier1Nuts.length,
    activeTier2Count: isPolarized ? 0 : tiers.tier2StrongMarginal.length,
    activeTier4Count: tiers.tier4AirBluff.length
  });
}

export function evaluateThreeWayActions({
  board,
  hero,
  baseVillainRange,
  betRatio,
  potBb = 10,
  effStackBb = 100,
  profileKey = 'GTO_EQ'
}) {
  const rawBet = potBb * betRatio;
  const actualBet = Math.min(rawBet, effStackBb);
  const actualB = actualBet / potBb;
  const reqEq = actualB / (1 + 2 * actualB);
  const locked = buildNodeLockedBetRange(baseVillainRange, board, betRatio, profileKey, hero);
  const heroSeven = [...board, ...hero];

  let winW = 0;
  let loseW = 0;
  let tieW = 0;
  let foldToRaiseW = 0;
  let callRaiseWinW = 0;
  let callRaiseLoseW = 0;

  for (const item of locked.weighted) {
    const vCards = [item.code.slice(0, 2), item.code.slice(2, 4)];
    const cmp = compareSevenCards(heroSeven, [...board, ...vCards]);
    if (cmp > 0) winW += item.weight;
    else if (cmp < 0) loseW += item.weight;
    else tieW += item.weight;

    if (item.tier >= 2) {
      foldToRaiseW += item.weight;
    } else if (cmp > 0) {
      callRaiseWinW += item.weight;
    } else if (cmp < 0) {
      callRaiseLoseW += item.weight;
    }
  }

  const totalW = winW + loseW + tieW;
  const eq = totalW > 0 ? (winW + 0.5 * tieW) / totalW : 0;
  const callEv = totalW > 0 ? eq * (potBb + actualBet) - (1 - eq) * actualBet : -actualBet;

  const raiseSizes = [
    { key: 'RAISE_2.2X', mult: 2.2 },
    { key: 'RAISE_3.0X', mult: 3.0 },
    { key: 'RAISE_ALLIN', mult: effStackBb / Math.max(0.1, actualBet) }
  ];

  let bestRaiseKey = 'RAISE_2.2X';
  let bestRaiseEv = -Infinity;
  const foldRate = totalW > 0 ? Math.min(0.95, (foldToRaiseW / totalW) * locked.profile.foldMult) : 0;

  for (const rs of raiseSizes) {
    const raiseAmt = Math.min(effStackBb, Math.max(actualBet * 2, actualBet * rs.mult));
    if (raiseAmt <= actualBet + 0.01) continue;
    const calledTotal = callRaiseWinW + callRaiseLoseW;
    const winWhenCalled = calledTotal > 0 ? callRaiseWinW / calledTotal : 0;
    const evWhenCalled = winWhenCalled * (potBb + actualBet + raiseAmt) - (1 - winWhenCalled) * raiseAmt;
    const totalRaiseEv = foldRate * (potBb + actualBet) + (1 - foldRate) * evWhenCalled;
    if (totalRaiseEv > bestRaiseEv) {
      bestRaiseEv = totalRaiseEv;
      bestRaiseKey = rs.key;
    }
  }

  const evs = { fold: 0, call: callEv, raise: bestRaiseEv };
  let bestAction = 'FOLD';
  if (evs.call > 0 && evs.call >= evs.raise) bestAction = 'CALL';
  else if (evs.raise > 0 && evs.raise > evs.call) bestAction = bestRaiseKey;

  return Object.freeze({
    bestAction,
    evs,
    eq,
    reqEq,
    actualBet,
    locked
  });
}
