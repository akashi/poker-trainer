import { evaluateBestSeven } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';
import {
  fastRangeTag,
  clearTierCache,
  classifyRangeInto4Tiers
} from './range_tier_classifier.mjs';

export { classifyRangeInto4Tiers };

export const NODE_PROFILES = Object.freeze({
  GTO_EQ: Object.freeze({ label: 'GTO均衡型', bluffMult: 1.00, thinMult: 1.00, foldMult: 1.00 }),
  NIT_PASSIVE: Object.freeze({ label: '堅実・ブラフ過少', bluffMult: 0.25, thinMult: 0.50, foldMult: 1.15 }),
  LAG_AGGRO: Object.freeze({ label: '攻撃的・ブラフ過多', bluffMult: 1.75, thinMult: 1.25, foldMult: 0.85 }),
  STATION_MERGE: Object.freeze({ label: 'コール過多・マージ型', bluffMult: 0.50, thinMult: 1.50, foldMult: 0.65 })
});

const EVAL_CACHE = new Map();

export function buildNodeLockedBetRange(baseRange, board, betRatio, profileKey = 'GTO_EQ', deadCards = []) {
  const prof = NODE_PROFILES[profileKey] || NODE_PROFILES.GTO_EQ;
  const tiers = classifyRangeInto4Tiers(baseRange, board, deadCards);
  const isPolarized = betRatio >= 0.75;

  return Object.freeze({
    isPolarized,
    profile: prof,
    tiers,
    activeTier1Count: tiers.tier1Nuts.length,
    activeTier2Count: isPolarized ? 0 : tiers.tier2StrongMarginal.length,
    activeTier4Count: tiers.tier4AirBluff.length
  });
}

function runEvalCore({ board, hero, baseVillainRange, betRatio, potBb, effStackBb, profileKey }) {
  const actualBet = Math.min(potBb * betRatio, effStackBb);
  const reqEq = (actualBet / potBb) / (1 + 2 * (actualBet / potBb));
  const locked = buildNodeLockedBetRange(baseVillainRange, board, betRatio, profileKey, hero);
  const heroScore = evaluateBestSeven([board[0], board[1], board[2], board[3], board[4], hero[0], hero[1]]);

  let winW = 0, loseW = 0, tieW = 0, foldToRaiseW = 0, callRaiseWinW = 0, callRaiseLoseW = 0;

  const s1 = locked.tiers._s1;
  for (let i = 0; i < s1.length; i++) {
    const sc = s1[i];
    if (heroScore > sc) { winW += 1.0; callRaiseWinW += 1.0; }
    else if (heroScore < sc) { loseW += 1.0; callRaiseLoseW += 1.0; }
    else { tieW += 1.0; }
  }

  if (!locked.isPolarized) {
    const s2 = locked.tiers._s2, w2 = locked.profile.thinMult;
    for (let i = 0; i < s2.length; i++) {
      const sc = s2[i];
      if (heroScore > sc) winW += w2; else if (heroScore < sc) loseW += w2; else tieW += w2;
      foldToRaiseW += w2;
    }
  }

  const s4 = locked.tiers._s4, w4 = locked.profile.bluffMult;
  for (let i = 0; i < s4.length; i++) {
    const sc = s4[i];
    if (heroScore > sc) winW += w4; else if (heroScore < sc) loseW += w4; else tieW += w4;
    foldToRaiseW += w4;
  }

  const totalW = winW + loseW + tieW;
  const eq = totalW > 0 ? (winW + 0.5 * tieW) / totalW : 0;
  const callEv = totalW > 0 ? eq * (potBb + actualBet) - (1 - eq) * actualBet : -actualBet;
  const foldRate = totalW > 0 ? Math.min(0.95, (foldToRaiseW / totalW) * locked.profile.foldMult) : 0;
  const calledTotal = callRaiseWinW + callRaiseLoseW;
  const winWhenCalled = calledTotal > 0 ? callRaiseWinW / calledTotal : 0;

  let bestRaiseKey = 'RAISE_2.2X', bestRaiseEv = -Infinity;
  for (const [key, mult] of [['RAISE_2.2X', 2.2], ['RAISE_3.0X', 3.0], ['RAISE_ALLIN', effStackBb / Math.max(0.1, actualBet)]]) {
    const raiseAmt = Math.min(effStackBb, Math.max(actualBet * 2, actualBet * mult));
    if (raiseAmt <= actualBet + 0.01) continue;
    const totalRaiseEv = foldRate * (potBb + actualBet) + (1 - foldRate) * (winWhenCalled * (potBb + actualBet + raiseAmt) - (1 - winWhenCalled) * raiseAmt);
    if (totalRaiseEv > bestRaiseEv) { bestRaiseEv = totalRaiseEv; bestRaiseKey = key; }
  }

  const evs = { fold: 0, call: callEv, raise: bestRaiseEv };
  const bestAction = evs.call > 0 && evs.call >= evs.raise ? 'CALL' : (evs.raise > 0 && evs.raise > evs.call ? bestRaiseKey : 'FOLD');
  return Object.freeze({ bestAction, evs, eq, reqEq, actualBet, locked });
}

export function evaluateThreeWayActions({
  board, hero, baseVillainRange, betRatio,
  potBb = 10, effStackBb = 100, profileKey = 'GTO_EQ'
}) {
  const eKey = `${board.join('')}|${hero.join('')}|${betRatio}|${potBb}|${effStackBb}|${profileKey}|${fastRangeTag(baseVillainRange)}`;
  const hit = EVAL_CACHE.get(eKey);
  if (hit) return hit;

  const out = runEvalCore({ board, hero, baseVillainRange, betRatio, potBb, effStackBb, profileKey });
  if (EVAL_CACHE.size > 256) EVAL_CACHE.clear();
  EVAL_CACHE.set(eKey, out);
  return out;
}

const _warmCodes = expandRangeCombos(['AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77', '66', '55', '44', '33', '22', 'AK', 'AQ', 'AJ', 'AT', 'KQ', 'KJ', 'KT', 'QJ', 'QT', 'JT', 'T9', '98', '87', '76', '65', '54'], []).flatMap((e) => e.combos.map((c) => c[0] + c[1]));
for (let w = 0; w < 5; w++) {
  runEvalCore({ board: ['As', 'Kd', 'Qc', 'Jh', '2s'], hero: ['Td', '9c'], baseVillainRange: _warmCodes, betRatio: 0.5, potBb: 10, effStackBb: 100, profileKey: 'GTO_EQ' });
  runEvalCore({ board: ['As', 'Ad', 'Qc', 'Jh', '2s'], hero: ['Td', '9c'], baseVillainRange: _warmCodes, betRatio: 0.5, potBb: 10, effStackBb: 100, profileKey: 'GTO_EQ' });
  clearTierCache();
}
