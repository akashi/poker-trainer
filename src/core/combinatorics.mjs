import { SUITS } from '../defs/cards_def.mjs';

export function expandHandCombos(handNotation, deadCards = []) {
  const deadSet = new Set(deadCards);
  const combos = [];

  if (handNotation.length === 4) {
    const c1 = handNotation.slice(0, 2);
    const c2 = handNotation.slice(2, 4);
    if (!deadSet.has(c1) && !deadSet.has(c2) && c1 !== c2) {
      combos.push([c1, c2]);
    }
    return combos;
  }

  const r1 = handNotation[0];
  const r2 = handNotation[1];
  const qualifier = handNotation[2] || '';

  if (r1 === r2) {
    for (let i = 0; i < SUITS.length; i++) {
      for (let j = i + 1; j < SUITS.length; j++) {
        const c1 = r1 + SUITS[i];
        const c2 = r2 + SUITS[j];
        if (!deadSet.has(c1) && !deadSet.has(c2)) {
          combos.push([c1, c2]);
        }
      }
    }
    return combos;
  }

  for (let i = 0; i < SUITS.length; i++) {
    for (let j = 0; j < SUITS.length; j++) {
      const isSuited = i === j;
      if (qualifier === 's' && !isSuited) continue;
      if (qualifier === 'o' && isSuited) continue;
      const c1 = r1 + SUITS[i];
      const c2 = r2 + SUITS[j];
      if (!deadSet.has(c1) && !deadSet.has(c2)) {
        combos.push([c1, c2]);
      }
    }
  }
  return combos;
}

export function expandRangeCombos(rangeList, deadCards = []) {
  const entries = [];
  for (const notation of rangeList) {
    const combos = expandHandCombos(notation, deadCards);
    if (combos.length > 0) {
      entries.push({ notation, combos });
    }
  }
  return entries;
}
