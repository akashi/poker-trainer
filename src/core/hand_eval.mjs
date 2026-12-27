import { RANK_VALUE, HAND_RANK } from '../defs/cards_def.mjs';

function evalFiveCardsDetail(cards) {
  const vals = cards.map((c) => RANK_VALUE[c[0]]).sort((a, b) => b - a);
  const suits = cards.map((c) => c[1]);
  const isFlush = suits.every((s) => s === suits[0]);

  let isStraight = false;
  let straightHigh = vals[0];
  const uniqueVals = [...new Set(vals)];
  if (uniqueVals.length === 5) {
    if (uniqueVals[0] - uniqueVals[4] === 4) {
      isStraight = true;
    } else if (
      uniqueVals[0] === 14 &&
      uniqueVals[1] === 5 &&
      uniqueVals[2] === 4 &&
      uniqueVals[3] === 3 &&
      uniqueVals[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  if (isFlush && isStraight) {
    return { rank: HAND_RANK.STRAIGHT_FLUSH, score: HAND_RANK.STRAIGHT_FLUSH * 1e10 + straightHigh };
  }

  const counts = new Map();
  for (const v of vals) {
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  const groups = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  const tieBreaker = groups.reduce((acc, [v]) => acc * 15 + v, 0);

  if (groups[0][1] === 4) {
    return { rank: HAND_RANK.FOUR_OF_A_KIND, score: HAND_RANK.FOUR_OF_A_KIND * 1e10 + tieBreaker };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { rank: HAND_RANK.FULL_HOUSE, score: HAND_RANK.FULL_HOUSE * 1e10 + tieBreaker };
  }
  if (isFlush) {
    return { rank: HAND_RANK.FLUSH, score: HAND_RANK.FLUSH * 1e10 + vals.reduce((acc, v) => acc * 15 + v, 0) };
  }
  if (isStraight) {
    return { rank: HAND_RANK.STRAIGHT, score: HAND_RANK.STRAIGHT * 1e10 + straightHigh };
  }
  if (groups[0][1] === 3) {
    return { rank: HAND_RANK.THREE_OF_A_KIND, score: HAND_RANK.THREE_OF_A_KIND * 1e10 + tieBreaker };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return { rank: HAND_RANK.TWO_PAIR, score: HAND_RANK.TWO_PAIR * 1e10 + tieBreaker };
  }
  if (groups[0][1] === 2) {
    return { rank: HAND_RANK.ONE_PAIR, score: HAND_RANK.ONE_PAIR * 1e10 + tieBreaker };
  }
  return { rank: HAND_RANK.HIGH_CARD, score: HAND_RANK.HIGH_CARD * 1e10 + tieBreaker };
}

export function evaluateSevenCards(sevenCards) {
  let best = { rank: -1, score: -1 };
  const n = sevenCards.length;
  for (let i = 0; i < n - 4; i++) {
    for (let j = i + 1; j < n - 3; j++) {
      for (let k = j + 1; k < n - 2; k++) {
        for (let l = k + 1; l < n - 1; l++) {
          for (let m = l + 1; m < n; m++) {
            const res = evalFiveCardsDetail([
              sevenCards[i],
              sevenCards[j],
              sevenCards[k],
              sevenCards[l],
              sevenCards[m]
            ]);
            if (res.score > best.score) {
              best = res;
            }
          }
        }
      }
    }
  }
  return best;
}

export function evaluateBestSeven(sevenCards) {
  return evaluateSevenCards(sevenCards).score;
}

export function compareSevenCards(heroSeven, villainSeven) {
  const hScore = evaluateBestSeven(heroSeven);
  const vScore = evaluateBestSeven(villainSeven);
  if (hScore > vScore) return 1;
  if (hScore < vScore) return -1;
  return 0;
}
