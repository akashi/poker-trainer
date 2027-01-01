import { getAllValidHuPairs } from '../data/preflop_tables.mjs';

export const TOURNEY_SCALES = Object.freeze({
  MAIN_3000: Object.freeze({ label: '大型メイン (3,000人)', entries: 3000, buyInYen: 80000 }),
  SIDE_300: Object.freeze({ label: '通常サイド (300人)', entries: 300, buyInYen: 30000 }),
  HR_100: Object.freeze({ label: 'ハイローラー (100人)', entries: 100, buyInYen: 150000 })
});

export const STRUCTURES = Object.freeze({
  LONG: Object.freeze({
    label: 'ロング (45分)', startingStack: 50000,
    levels: Object.freeze([
      { lv: 1, sb: 100, bb: 200, bba: 200, remainRate: 1.00 },
      { lv: 5, sb: 400, bb: 800, bba: 800, remainRate: 0.72 },
      { lv: 9, sb: 1000, bb: 2000, bba: 2000, remainRate: 0.42 },
      { lv: 13, sb: 2500, bb: 5000, bba: 5000, remainRate: 0.20 },
      { lv: 16, sb: 5000, bb: 10000, bba: 10000, remainRate: 0.128 },
      { lv: 18, sb: 8000, bb: 16000, bba: 16000, remainRate: 0.085 },
      { lv: 21, sb: 15000, bb: 30000, bba: 30000, remainRate: 0.030 },
      { lv: 24, sb: 30000, bb: 60000, bba: 60000, remainRate: 0.003 }
    ])
  }),
  TURBO: Object.freeze({
    label: 'ターボ (20分)', startingStack: 50000,
    levels: Object.freeze([
      { lv: 1, sb: 100, bb: 200, bba: 200, remainRate: 1.00 },
      { lv: 6, sb: 600, bb: 1200, bba: 1200, remainRate: 0.68 },
      { lv: 10, sb: 2000, bb: 4000, bba: 4000, remainRate: 0.38 },
      { lv: 14, sb: 5000, bb: 10000, bba: 10000, remainRate: 0.18 },
      { lv: 17, sb: 10000, bb: 20000, bba: 20000, remainRate: 0.128 },
      { lv: 20, sb: 20000, bb: 40000, bba: 40000, remainRate: 0.075 },
      { lv: 23, sb: 40000, bb: 80000, bba: 80000, remainRate: 0.025 },
      { lv: 26, sb: 80000, bb: 160000, bba: 160000, remainRate: 0.003 }
    ])
  }),
  HIGH_ROLLER: Object.freeze({
    label: 'ハイローラー (40分)', startingStack: 100000,
    levels: Object.freeze([
      { lv: 1, sb: 100, bb: 200, bba: 200, remainRate: 1.00 },
      { lv: 5, sb: 400, bb: 800, bba: 800, remainRate: 0.78 },
      { lv: 9, sb: 1000, bb: 2000, bba: 2000, remainRate: 0.48 },
      { lv: 12, sb: 2000, bb: 4000, bba: 4000, remainRate: 0.25 },
      { lv: 15, sb: 4000, bb: 8000, bba: 8000, remainRate: 0.130 },
      { lv: 17, sb: 6000, bb: 12000, bba: 12000, remainRate: 0.090 },
      { lv: 20, sb: 12000, bb: 24000, bba: 24000, remainRate: 0.040 },
      { lv: 23, sb: 25000, bb: 50000, bba: 50000, remainRate: 0.020 }
    ])
  })
});

export const PAYOUT_MODELS = Object.freeze({
  TOP_HEAVY: Object.freeze({ label: 'トップヘビー (優勝集中)', alpha: 0.82 }),
  STANDARD: Object.freeze({ label: '平均的 (標準MTT)', alpha: 0.65 }),
  FLAT: Object.freeze({ label: 'フラット (インマネ厚め)', alpha: 0.48 })
});

export const FORMAT_SEATS = Object.freeze({
  '9MAX': Object.freeze(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
  '6MAX': Object.freeze(['LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
  '3MAX': Object.freeze(['BTN', 'SB', 'BB']),
  '2MAX': Object.freeze(['BTN', 'BB'])
});

export function computeTourneyState({
  scaleKey = 'MAIN_3000', structureKey = 'LONG', levelIndex = 4,
  heroMult = 1.0, villainMult = 1.0, heroBbOverride = null, villainBbOverride = null
} = {}) {
  const scale = TOURNEY_SCALES[scaleKey] || TOURNEY_SCALES.MAIN_3000;
  const struct = STRUCTURES[structureKey] || STRUCTURES.LONG;
  const idx = Math.max(0, Math.min(struct.levels.length - 1, Number(levelIndex) || 0));
  const lv = struct.levels[idx];

  const totalChips = scale.entries * struct.startingStack;
  const itmPlaces = Math.ceil(scale.entries * 0.125);
  const playersLeft = Math.max(2, Math.round(scale.entries * lv.remainRate));
  const avgStack = Math.floor(totalChips / playersLeft);
  const avgBb = Number((avgStack / lv.bb).toFixed(1));

  const heroBb = heroBbOverride > 0 ? Number(heroBbOverride) : Math.max(5, Math.round(avgBb * heroMult));
  const villainBb = villainBbOverride > 0 ? Number(villainBbOverride) : Math.max(5, Math.round(avgBb * villainMult));
  const effStackBb = Math.min(heroBb, villainBb);

  return Object.freeze({
    scaleKey, structureKey, levelIndex: idx, lv: lv.lv, sb: lv.sb, bb: lv.bb, bba: lv.bba,
    totalEntries: scale.entries, totalChips, itmPlaces, playersLeft,
    avgStack, avgBb, heroBb, villainBb, effStackBb, isHeroCovered: heroBb < villainBb
  });
}

export function computeRiverCommitState({ startHeroBb, startVillainBb, rawPotBb = 10 }) {
  const startEffBb = Math.min(startHeroBb, startVillainBb);
  const actualPotBb = Number(Math.min(rawPotBb, Math.max(2.0, startEffBb * 1.1)).toFixed(1));
  const committedEachBb = Number((actualPotBb / 2).toFixed(1));
  const riverHeroBb = Number(Math.max(0.5, startHeroBb - committedEachBb).toFixed(1));
  const riverVillainBb = Number(Math.max(0.5, startVillainBb - committedEachBb).toFixed(1));
  const riverEffStackBb = Math.min(riverHeroBb, riverVillainBb);
  const riverSpr = Number((riverEffStackBb / actualPotBb).toFixed(2));
  return Object.freeze({ actualPotBb, committedEachBb, riverHeroBb, riverVillainBb, riverEffStackBb, riverSpr });
}

export function generatePayoutCurve(itmPlaces, payoutKey = 'STANDARD') {
  const model = PAYOUT_MODELS[payoutKey] || PAYOUT_MODELS.STANDARD;
  const n = Math.max(1, Math.floor(itmPlaces));
  const raw = [];
  let sum = 0;
  for (let r = 1; r <= n; r++) {
    const w = Math.pow(r, -model.alpha);
    raw.push(w);
    sum += w;
  }
  return Object.freeze(raw.map((w) => w / sum));
}

export function calcIcmAdjustedReqEq({
  baseReqEq, betRatio, playersLeft, itmPlaces, heroBb, villainBb, payoutKey = 'STANDARD'
}) {
  if (playersLeft <= 2 || heroBb > villainBb) return Object.freeze({ bubbleFactor: 1.0, icmReqEq: baseReqEq, riskPremium: 0 });
  const curve = generatePayoutCurve(itmPlaces, payoutKey);
  const minCash = curve[curve.length - 1] || 0;
  const distRatio = playersLeft > itmPlaces
    ? Math.max(0, 1 - (playersLeft - itmPlaces) / Math.max(1, itmPlaces * 0.5))
    : Math.max(0.25, 1 - playersLeft / Math.max(2, itmPlaces));
  const coverPressure = Math.min(2.0, villainBb / Math.max(1, heroBb));
  const bubbleFactor = Number((1 + (0.18 + minCash * 40) * distRatio * coverPressure).toFixed(3));
  const icmReqEq = (betRatio * bubbleFactor) / (1 + betRatio + betRatio * bubbleFactor);
  return Object.freeze({ bubbleFactor, icmReqEq, riskPremium: Math.max(0, icmReqEq - baseReqEq) });
}

export function filterPairsByFormat(formatKey = '9MAX') {
  const seats = FORMAT_SEATS[formatKey] || FORMAT_SEATS['9MAX'];
  const allowed = new Set(seats);
  return Object.freeze(getAllValidHuPairs().filter((p) => allowed.has(p.earlyPos) && allowed.has(p.latePos)));
}

