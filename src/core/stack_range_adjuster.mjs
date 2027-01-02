import { RANK_VALUE } from '../defs/cards_def.mjs';

const TRAP_PROTECTED = new Set(['AA', 'KK', 'QQ', 'JJ', 'AKs', 'AKo']);

function classifyHandCategory(hand) {
  const r1 = hand[0];
  const r2 = hand[1];
  const v1 = RANK_VALUE[r1] || 0;
  const v2 = RANK_VALUE[r2] || 0;
  const hi = Math.max(v1, v2);
  const lo = Math.min(v1, v2);
  const suffix = hand[2] || '';

  if (TRAP_PROTECTED.has(hand)) return 'PREMIUM_TRAP';
  if (hi === lo) {
    if (hi <= 5) return 'LOW_PAIR';
    if (hi <= 7) return 'MID_PAIR';
    return 'HIGH_PAIR';
  }
  if (suffix === 's') {
    if (hi === 14) return 'AX_SUITED';
    if (hi <= 8) return 'LOW_SUITED';
    if (hi <= 10 && lo <= 8) return 'MID_SUITED';
    return 'BROADWAY_SUITED';
  }
  if (hi === 14 && lo <= 8) return 'WEAK_OFFSUIT';
  if (hi === 13 && lo <= 9) return 'WEAK_OFFSUIT';
  if (hi === 12 && lo <= 9) return 'WEAK_OFFSUIT';
  if (hi === 11 && lo <= 9) return 'WEAK_OFFSUIT';
  if (hi <= 9) return 'WEAK_OFFSUIT';
  return 'STANDARD_OFFSUIT';
}

function getMultipliers(category, tier, mode) {
  if (tier === 'DEEP') return { callMult: 1.0, activeMult: 1.0 };

  if (tier === 'MID') {
    if (category === 'LOW_PAIR') return { callMult: 0.40, activeMult: mode === 'OR' ? 0.50 : 1.0 };
    if (category === 'MID_PAIR') return { callMult: 0.75, activeMult: mode === 'OR' ? 0.85 : 1.0 };
    if (category === 'LOW_SUITED') return { callMult: 0.30, activeMult: 0.30 };
    if (category === 'MID_SUITED') return { callMult: 0.80, activeMult: 0.80 };
    if (category === 'WEAK_OFFSUIT') return { callMult: 0.65, activeMult: 0.65 };
    return { callMult: 1.0, activeMult: 1.0 };
  }

  if (category === 'LOW_PAIR') return { callMult: 0.0, activeMult: mode === 'OR' ? 0.0 : 1.0 };
  if (category === 'MID_PAIR') return { callMult: 0.30, activeMult: mode === 'OR' ? 0.65 : 1.0 };
  if (category === 'LOW_SUITED') return { callMult: 0.0, activeMult: 0.0 };
  if (category === 'MID_SUITED') return { callMult: 0.30, activeMult: 0.30 };
  if (category === 'WEAK_OFFSUIT') return { callMult: 0.25, activeMult: 0.25 };
  return { callMult: 1.0, activeMult: 1.0 };
}

export function adjustStrategyByEffStack(stratMap, { effStackBb = 100, mode = 'OR' } = {}) {
  const stack = Number(effStackBb) || 100;
  const tier = stack >= 60 ? 'DEEP' : (stack >= 35 ? 'MID' : 'SHORT');
  if (tier === 'DEEP') return stratMap;

  const out = new Map();
  for (const [hand, st] of stratMap.entries()) {
    const cat = classifyHandCategory(hand);
    const { callMult, activeMult } = getMultipliers(cat, tier, mode);

    let call = Number((st.call * callMult * activeMult).toFixed(6));
    let raise = Number((st.raise * activeMult).toFixed(6));
    let jam = Number((st.jam * activeMult).toFixed(6));

    if (tier === 'SHORT' && mode === 'DEF' && (hand === 'AA' || hand === 'KK') && call < 0.15) {
      const shift = Math.min(raise, 0.15 - call);
      call = Number((call + shift).toFixed(6));
      raise = Number((raise - shift).toFixed(6));
    }

    const activeSum = call + raise + jam;
    if (activeSum <= 0) continue;

    const clampedActive = Math.min(1.0, activeSum);
    const fold = Number(Math.max(0, 1.0 - clampedActive).toFixed(6));
    out.set(hand, Object.freeze({ call, raise, jam, fold }));
  }
  return out;
}
