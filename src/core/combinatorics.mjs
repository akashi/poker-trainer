import { SUITS } from '../defs/cards_def.mjs';

const COMBO_CACHE = new Map();

function expandWithSet(handNotation, deadSet) {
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
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const c1 = r1 + SUITS[i];
        const c2 = r2 + SUITS[j];
        if (!deadSet.has(c1) && !deadSet.has(c2)) combos.push([c1, c2]);
      }
    }
    return combos;
  }

  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const isSuited = i === j;
      if (qualifier === 's' && !isSuited) continue;
      if (qualifier === 'o' && isSuited) continue;
      const c1 = r1 + SUITS[i];
      const c2 = r2 + SUITS[j];
      if (!deadSet.has(c1) && !deadSet.has(c2)) combos.push([c1, c2]);
    }
  }
  return combos;
}

export function expandHandCombos(handNotation, deadCards = []) {
  return expandWithSet(handNotation, new Set(deadCards));
}

export function expandRangeCombos(rangeList, deadCards = []) {
  const key = `${deadCards.join('')}|${rangeList.length}|${rangeList[0] || ''}|${rangeList[rangeList.length - 1] || ''}`;
  const hit = COMBO_CACHE.get(key);
  if (hit) return hit;

  const deadSet = new Set(deadCards);
  const entries = [];
  for (let i = 0; i < rangeList.length; i++) {
    const notation = rangeList[i];
    const combos = expandWithSet(notation, deadSet);
    if (combos.length > 0) entries.push({ notation, combos });
  }
  if (COMBO_CACHE.size > 256) COMBO_CACHE.clear();
  COMBO_CACHE.set(key, entries);
  return entries;
}
