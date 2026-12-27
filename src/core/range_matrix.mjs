import { RANKS, RANK_VALUE } from '../defs/cards_def.mjs';

const DESC_RANKS = [...RANKS].reverse();

export function normalizeHandNotation(raw) {
  const s = String(raw || '').trim();
  if (s.length < 2) return '';
  const r1 = s[0].toUpperCase();
  const r2 = s[1].toUpperCase();
  const v1 = RANK_VALUE[r1];
  const v2 = RANK_VALUE[r2];
  if (!v1 || !v2) return '';

  if (v1 === v2) return r1 + r2;
  const hi = v1 > v2 ? r1 : r2;
  const lo = v1 > v2 ? r2 : r1;
  const suffix = (s[2] || '').toLowerCase();
  if (suffix === 's' || suffix === 'o') return hi + lo + suffix;
  return hi + lo;
}

function createAll169Labels() {
  const labels = [];
  for (let r = 0; r < 13; r++) {
    for (let c = 0; c < 13; c++) {
      if (r === c) labels.push(DESC_RANKS[r] + DESC_RANKS[c]);
      else if (r < c) labels.push(DESC_RANKS[r] + DESC_RANKS[c] + 's');
      else labels.push(DESC_RANKS[c] + DESC_RANKS[r] + 'o');
    }
  }
  return Object.freeze(labels);
}

export const ALL_169_LABELS = createAll169Labels();

export function buildMatrixCells(activeRangeList = [], betHitList = []) {
  const activeSet = new Set(activeRangeList.map(normalizeHandNotation).filter(Boolean));
  const hitSet = new Set(betHitList.map(normalizeHandNotation).filter(Boolean));

  return ALL_169_LABELS.map((label, idx) => {
    const combos = label.length === 2 ? 6 : (label[2] === 's' ? 4 : 12);
    return Object.freeze({
      idx,
      label,
      combos,
      isInRange: activeSet.has(label),
      isBetHit: hitSet.has(label)
    });
  });
}

