import { HAND_RANK, parseCard } from '../defs/cards_def.mjs';

const STRAIGHT_MASKS = [
  [0x1F00, 14], [0x0F80, 13], [0x07C0, 12], [0x03E0, 11], [0x01F0, 10],
  [0x00F8, 9], [0x007C, 8], [0x003E, 7], [0x001F, 6], [0x100F, 5]
];

function checkStraightMask(mask) {
  for (let i = 0; i < 10; i++) {
    const m = STRAIGHT_MASKS[i][0];
    if ((mask & m) === m) return STRAIGHT_MASKS[i][1];
  }
  return 0;
}

export function evaluateFiveCards(cards) {
  let mask = 0, suitSame = true;
  const s0 = cards[0][1];
  const counts = new Int32Array(15);
  for (let i = 0; i < 5; i++) {
    const c = parseCard(cards[i]);
    mask |= (1 << (c.value - 2));
    counts[c.value]++;
    if (c.suit !== s0) suitSame = false;
  }
  const stHi = checkStraightMask(mask);
  if (suitSame && stHi > 0) return { rank: HAND_RANK.STRAIGHT_FLUSH, score: HAND_RANK.STRAIGHT_FLUSH * 1e10 + stHi };

  let four = 0, three = 0, p1 = 0, p2 = 0;
  const k = [];
  for (let v = 14; v >= 2; v--) {
    const cnt = counts[v];
    if (cnt === 4) four = v;
    else if (cnt === 3) three = v;
    else if (cnt === 2) { if (!p1) p1 = v; else p2 = v; }
    else if (cnt === 1) k.push(v);
  }
  if (four) return { rank: HAND_RANK.FOUR_OF_A_KIND, score: HAND_RANK.FOUR_OF_A_KIND * 1e10 + four * 1e8 + k[0] };
  if (three && p1) return { rank: HAND_RANK.FULL_HOUSE, score: HAND_RANK.FULL_HOUSE * 1e10 + three * 1e8 + p1 };
  if (suitSame) {
    const sc = k[0] * 1e8 + k[1] * 1e6 + k[2] * 1e4 + k[3] * 1e2 + k[4];
    return { rank: HAND_RANK.FLUSH, score: HAND_RANK.FLUSH * 1e10 + sc };
  }
  if (stHi > 0) return { rank: HAND_RANK.STRAIGHT, score: HAND_RANK.STRAIGHT * 1e10 + stHi };
  if (three) return { rank: HAND_RANK.THREE_OF_A_KIND, score: HAND_RANK.THREE_OF_A_KIND * 1e10 + three * 1e8 + k[0] * 1e6 + k[1] * 1e4 };
  if (p1 && p2) return { rank: HAND_RANK.TWO_PAIR, score: HAND_RANK.TWO_PAIR * 1e10 + p1 * 1e8 + p2 * 1e6 + k[0] * 1e4 };
  if (p1) return { rank: HAND_RANK.ONE_PAIR, score: HAND_RANK.ONE_PAIR * 1e10 + p1 * 1e8 + k[0] * 1e6 + k[1] * 1e4 + k[2] * 1e2 };
  const hc = k[0] * 1e8 + k[1] * 1e6 + k[2] * 1e4 + k[3] * 1e2 + k[4];
  return { rank: HAND_RANK.HIGH_CARD, score: HAND_RANK.HIGH_CARD * 1e10 + hc };
}

export function evaluateBestSeven(sevenCards) {
  let allMask = 0, sC = 0, sD = 0, sH = 0, sS = 0;
  let mC = 0, mD = 0, mH = 0, mS = 0;
  const counts = new Int32Array(15);

  for (let i = 0; i < 7; i++) {
    const c = parseCard(sevenCards[i]);
    const bit = 1 << (c.value - 2);
    allMask |= bit;
    counts[c.value]++;
    const s = c.suit;
    if (s === 'c') { sC++; mC |= bit; }
    else if (s === 'd') { sD++; mD |= bit; }
    else if (s === 'h') { sH++; mH |= bit; }
    else { sS++; mS |= bit; }
  }

  const flushMask = sC >= 5 ? mC : (sD >= 5 ? mD : (sH >= 5 ? mH : (sS >= 5 ? mS : 0)));
  if (flushMask) {
    const sfHi = checkStraightMask(flushMask);
    if (sfHi > 0) return HAND_RANK.STRAIGHT_FLUSH * 1e10 + sfHi;
  }

  let four = 0, t1 = 0, t2 = 0, p1 = 0, p2 = 0;
  for (let v = 14; v >= 2; v--) {
    const cnt = counts[v];
    if (cnt === 4) four = v;
    else if (cnt === 3) { if (!t1) t1 = v; else if (!t2) t2 = v; }
    else if (cnt === 2) { if (!p1) p1 = v; else if (!p2) p2 = v; }
  }

  if (four) {
    for (let v = 14; v >= 2; v--) if (v !== four && counts[v] > 0) return HAND_RANK.FOUR_OF_A_KIND * 1e10 + four * 1e8 + v;
  }
  if (t1 && (t2 || p1)) return HAND_RANK.FULL_HOUSE * 1e10 + t1 * 1e8 + (t2 || p1);
  if (flushMask) {
    let sc = 0, picked = 0;
    const mul = [1e8, 1e6, 1e4, 1e2, 1];
    for (let v = 14; v >= 2 && picked < 5; v--) {
      if (flushMask & (1 << (v - 2))) sc += v * mul[picked++];
    }
    return HAND_RANK.FLUSH * 1e10 + sc;
  }
  const stHi = checkStraightMask(allMask);
  if (stHi > 0) return HAND_RANK.STRAIGHT * 1e10 + stHi;
  if (t1) {
    let k1 = 0, k2 = 0;
    for (let v = 14; v >= 2; v--) if (v !== t1 && counts[v] > 0) { if (!k1) k1 = v; else { k2 = v; break; } }
    return HAND_RANK.THREE_OF_A_KIND * 1e10 + t1 * 1e8 + k1 * 1e6 + k2 * 1e4;
  }
  if (p1 && p2) {
    for (let v = 14; v >= 2; v--) if (v !== p1 && v !== p2 && counts[v] > 0) return HAND_RANK.TWO_PAIR * 1e10 + p1 * 1e8 + p2 * 1e6 + v * 1e4;
  }
  if (p1) {
    let sc = 0, picked = 0;
    const mul = [1e6, 1e4, 1e2];
    for (let v = 14; v >= 2 && picked < 3; v--) if (v !== p1 && counts[v] > 0) sc += v * mul[picked++];
    return HAND_RANK.ONE_PAIR * 1e10 + p1 * 1e8 + sc;
  }
  let sc = 0, picked = 0;
  const mul = [1e8, 1e6, 1e4, 1e2, 1];
  for (let v = 14; v >= 2 && picked < 5; v--) if (counts[v] > 0) sc += v * mul[picked++];
  return HAND_RANK.HIGH_CARD * 1e10 + sc;
}

export function evaluateSevenCards(sevenCards) {
  const score = evaluateBestSeven(sevenCards);
  return Object.freeze({ rank: Math.floor(score / 1e10), score });
}
