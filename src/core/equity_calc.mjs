import { createEvalResult } from '../structures/spot_struct.mjs';
import { compareSevenCards } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';

export function calcRequiredEq(betRatio) {
  if (typeof betRatio !== 'number' || betRatio <= 0) {
    throw new Error('betRatio must be a positive number');
  }
  return betRatio / (1 + 2 * betRatio);
}

export function evaluateSpot(
  { board, hero, villainRange, betRatio },
  deps = { compareSevenCards, expandRangeCombos }
) {
  const deadCards = [...board, ...hero];
  const heroSeven = [...board, ...hero];
  const expanded = deps.expandRangeCombos(villainRange, deadCards);

  let winCombos = 0;
  let loseCombos = 0;
  let tieCombos = 0;
  const winBreakdown = [];
  const loseBreakdown = [];
  const tieBreakdown = [];

  for (const { notation, combos } of expanded) {
    let w = 0;
    let l = 0;
    let t = 0;
    for (const vHand of combos) {
      const cmp = deps.compareSevenCards(heroSeven, [...board, ...vHand]);
      if (cmp > 0) w += 1;
      else if (cmp < 0) l += 1;
      else t += 1;
    }
    winCombos += w;
    loseCombos += l;
    tieCombos += t;
    if (w > 0) winBreakdown.push({ notation, count: w });
    if (l > 0) loseBreakdown.push({ notation, count: l });
    if (t > 0) tieBreakdown.push({ notation, count: t });
  }

  const totalCombos = winCombos + loseCombos + tieCombos;
  const eq = totalCombos > 0 ? (winCombos + 0.5 * tieCombos) / totalCombos : 0;
  const reqEq = calcRequiredEq(betRatio);
  const action = eq > reqEq ? 'CALL' : 'FOLD';

  return createEvalResult({
    winCombos,
    loseCombos,
    tieCombos,
    eq,
    reqEq,
    action,
    winBreakdown,
    loseBreakdown,
    tieBreakdown
  });
}

