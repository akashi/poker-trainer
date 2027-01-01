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
  return suffix === 's' || suffix === 'o' ? hi + lo + suffix : hi + lo;
}

export const ALL_169_LABELS = Object.freeze((() => {
  const labels = [];
  for (let r = 0; r < 13; r++) {
    for (let c = 0; c < 13; c++) {
      if (r === c) labels.push(DESC_RANKS[r] + DESC_RANKS[c]);
      else if (r < c) labels.push(DESC_RANKS[r] + DESC_RANKS[c] + 's');
      else labels.push(DESC_RANKS[c] + DESC_RANKS[r] + 'o');
    }
  }
  return labels;
})());

export function buildMatrixCells(activeRangeList = [], betHitList = []) {
  const activeSet = new Set(activeRangeList.map(normalizeHandNotation).filter(Boolean));
  const hitSet = new Set(betHitList.map(normalizeHandNotation).filter(Boolean));
  return ALL_169_LABELS.map((label, idx) => ({
    idx,
    label,
    combos: label.length === 2 ? 6 : (label[2] === 's' ? 4 : 12),
    isInRange: activeSet.has(label),
    isBetHit: hitSet.has(label)
  }));
}

export function buildStrategyMatrixCells(stratMap = new Map()) {
  return ALL_169_LABELS.map((label, idx) => {
    const combos = label.length === 2 ? 6 : (label[2] === 's' ? 4 : 12);
    const st = stratMap.get(label) || { call: 0, raise: 0, jam: 0, fold: 1 };
    const pJam = Math.round(st.jam * 100);
    const pRaise = pJam + Math.round(st.raise * 100);
    const pCall = pRaise + Math.round(st.call * 100);
    const isInRange = st.call + st.raise + st.jam > 0;
    const bgStyle = isInRange
      ? `background:linear-gradient(to right,#7e22ce 0% ${pJam}%,#dc2626 ${pJam}% ${pRaise}%,#16a34a ${pRaise}% ${pCall}%,#0f172a ${pCall}% 100%);color:#fff;`
      : 'background:#0f172a;color:#64748b;';
    return Object.freeze({ idx, label, combos, isInRange, strategy: st, bgStyle });
  });
}

