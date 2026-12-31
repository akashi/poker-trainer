import { RANK_VALUE, HAND_RANK } from '../defs/cards_def.mjs';

const COMB_7_5 = [
  [0,1,2,3,4],[0,1,2,3,5],[0,1,2,3,6],[0,1,2,4,5],[0,1,2,4,6],[0,1,2,5,6],
  [0,1,3,4,5],[0,1,3,4,6],[0,1,3,5,6],[0,1,4,5,6],[0,2,3,4,5],[0,2,3,4,6],
  [0,2,3,5,6],[0,2,4,5,6],[0,3,4,5,6],[1,2,3,4,5],[1,2,3,4,6],[1,2,3,5,6],
  [1,2,4,5,6],[1,3,4,5,6],[2,3,4,5,6]
];

const SUIT_BIT = { s: 1, h: 2, d: 4, c: 8 };
const FLUSH_LUT = new Float64Array(8192);
const UNIQUE_LUT = new Float64Array(8192);
const VS_BUF = new Int32Array(7);
const SS_BUF = new Int32Array(7);

(() => {
  for (let mask = 0; mask < 8192; mask++) {
    const vals = [];
    for (let b = 12; b >= 0; b--) if ((mask & (1 << b)) !== 0) vals.push(b + 2);
    if (vals.length !== 5) continue;
    const isWheel = vals[0] === 14 && vals[1] === 5 && vals[2] === 4 && vals[3] === 3 && vals[4] === 2;
    const isSt = (vals[0] - vals[4] === 4) || isWheel;
    const stHigh = isWheel ? 5 : vals[0];
    const tie = (((vals[0] * 15 + vals[1]) * 15 + vals[2]) * 15 + vals[3]) * 15 + vals[4];
    FLUSH_LUT[mask] = isSt ? HAND_RANK.STRAIGHT_FLUSH * 1e10 + stHigh : HAND_RANK.FLUSH * 1e10 + tie;
    UNIQUE_LUT[mask] = isSt ? HAND_RANK.STRAIGHT * 1e10 + stHigh : HAND_RANK.HIGH_CARD * 1e10 + tie;
  }
})();

function evalFiveLut(v0, v1, v2, v3, v4, isFlush) {
  const b0 = 1 << (v0 - 2), b1 = 1 << (v1 - 2), b2 = 1 << (v2 - 2), b3 = 1 << (v3 - 2), b4 = 1 << (v4 - 2);
  const mask = b0 | b1 | b2 | b3 | b4;
  if (isFlush) return FLUSH_LUT[mask];
  const uSc = UNIQUE_LUT[mask];
  if (uSc > 0) return uSc;

  let m1 = b0, m2 = 0, m3 = 0, m4 = 0;
  if ((m1 & b1) !== 0) { m1 ^= b1; m2 |= b1; } else { m1 |= b1; }
  if ((m2 & b2) !== 0) { m2 ^= b2; m3 |= b2; } else if ((m1 & b2) !== 0) { m1 ^= b2; m2 |= b2; } else { m1 |= b2; }
  if ((m3 & b3) !== 0) { m3 ^= b3; m4 |= b3; } else if ((m2 & b3) !== 0) { m2 ^= b3; m3 |= b3; } else if ((m1 & b3) !== 0) { m1 ^= b3; m2 |= b3; } else { m1 |= b3; }
  if ((m3 & b4) !== 0) { m3 ^= b4; m4 |= b4; } else if ((m2 & b4) !== 0) { m2 ^= b4; m3 |= b4; } else if ((m1 & b4) !== 0) { m1 ^= b4; m2 |= b4; } else { m1 |= b4; }

  const hiBit = (m) => 33 - Math.clz32(m);
  if (m4 !== 0) return HAND_RANK.FOUR_OF_A_KIND * 1e10 + hiBit(m4) * 15 + hiBit(m1);
  if (m3 !== 0 && m2 !== 0) return HAND_RANK.FULL_HOUSE * 1e10 + hiBit(m3) * 15 + hiBit(m2);
  if (m3 !== 0) {
    const k1 = hiBit(m1);
    return HAND_RANK.THREE_OF_A_KIND * 1e10 + (hiBit(m3) * 15 + k1) * 15 + hiBit(m1 ^ (1 << (k1 - 2)));
  }
  const p1 = hiBit(m2);
  const rem2 = m2 ^ (1 << (p1 - 2));
  if (rem2 !== 0) return HAND_RANK.TWO_PAIR * 1e10 + (p1 * 15 + hiBit(rem2)) * 15 + hiBit(m1);
  const k1 = hiBit(m1);
  const rem1 = m1 ^ (1 << (k1 - 2));
  const k2 = hiBit(rem1);
  return HAND_RANK.ONE_PAIR * 1e10 + ((p1 * 15 + k1) * 15 + k2) * 15 + hiBit(rem1 ^ (1 << (k2 - 2)));
}

export function evaluateBestSeven(sevenCards) {
  for (let i = 0; i < 7; i++) {
    const c = sevenCards[i];
    VS_BUF[i] = RANK_VALUE[c[0]];
    SS_BUF[i] = SUIT_BIT[c[1]];
  }
  let bestScore = -1;
  for (let k = 0; k < 21; k++) {
    const idx = COMB_7_5[k];
    const i0 = idx[0], i1 = idx[1], i2 = idx[2], i3 = idx[3], i4 = idx[4];
    const isFlush = (SS_BUF[i0] & SS_BUF[i1] & SS_BUF[i2] & SS_BUF[i3] & SS_BUF[i4]) !== 0;
    const sc = evalFiveLut(VS_BUF[i0], VS_BUF[i1], VS_BUF[i2], VS_BUF[i3], VS_BUF[i4], isFlush);
    if (sc > bestScore) bestScore = sc;
  }
  return bestScore;
}

export function evaluateSevenCards(sevenCards) {
  const score = evaluateBestSeven(sevenCards);
  return { rank: Math.floor(score / 1e10), score };
}

export function compareSevenCards(heroSeven, villainSeven) {
  const hScore = evaluateBestSeven(heroSeven);
  const vScore = evaluateBestSeven(villainSeven);
  if (hScore > vScore) return 1;
  if (hScore < vScore) return -1;
  return 0;
}
