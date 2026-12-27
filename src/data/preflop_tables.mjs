const R = 'AKQJT98765432';

export function expandRangeSpec(specList) {
  const out = new Set();
  for (const token of specList) {
    if (token.length === 2 && token[0] === token[1]) {
      out.add(token);
    } else if (token.endsWith('+') && token.length === 3 && token[0] === token[1]) {
      const start = R.indexOf(token[0]);
      for (let i = start; i >= 0; i--) out.add(R[i] + R[i]);
    } else if (token.endsWith('+') && token.length === 4) {
      const hi = R.indexOf(token[0]);
      const lo = R.indexOf(token[1]);
      const t = token[2];
      for (let i = lo; i > hi; i--) out.add(token[0] + R[i] + t);
    } else if (token.includes('-')) {
      const [a, b] = token.split('-');
      const hi = a[0];
      const t = a[2] || '';
      const s = R.indexOf(a[1]);
      const e = R.indexOf(b[1]);
      for (let i = Math.min(s, e); i <= Math.max(s, e); i++) out.add(hi + R[i] + t);
    } else {
      out.add(token);
    }
  }
  return [...out];
}

export const DEEP100_OR_SPECS = Object.freeze({
  UTG: Object.freeze(['66+', 'ATs+', 'A5s', 'KTs+', 'QTs+', 'JTs', 'T9s', 'AQo+', 'KQo']),
  BTN: Object.freeze(['22+', 'A2s+', 'K2s+', 'Q4s+', 'J6s+', 'T6s+', '96s+', '85s+', '75s+', '64s+', '54s', 'A2o+', 'K8o+', 'Q9o+', 'J9o+', 'T9o']),
  SB: Object.freeze(['22+', 'A2s+', 'K2s+', 'Q4s+', 'J6s+', 'T6s+', '96s+', '85s+', '75s+', '64s+', '54s', 'A3o+', 'K7o+', 'Q8o+', 'J8o+', 'T8o+', '98o'])
});

export const DEEP100_DEF_SPECS = Object.freeze({
  BB_VS_UTG: Object.freeze(['22+', 'A2s+', 'K7s+', 'Q9s+', 'J9s+', 'T8s+', '97s+', '87s', '76s', '65s', '54s', 'ATo+', 'KJo+', 'QJo']),
  BTN_VS_UTG: Object.freeze(['22+', 'AJs-AQs', 'A5s', 'KQs', 'QJs', 'JTs', 'T9s', '98s', '87s', '76s', 'AQo']),
  BB_VS_BTN: Object.freeze(['22+', 'A2s+', 'K2s+', 'Q2s+', 'J4s+', 'T5s+', '95s+', '84s+', '74s+', '64s+', '53s+', '43s', 'A2o+', 'K6o+', 'Q8o+', 'J8o+', 'T8o+', '97o+', '87o']),
  BB_VS_SB: Object.freeze(['22+', 'A2s+', 'K2s+', 'Q2s+', 'J3s+', 'T4s+', '95s+', '84s+', '74s+', '63s+', '53s+', '43s', 'A2o+', 'K5o+', 'Q7o+', 'J7o+', 'T7o+', '97o+', '86o+', '76o'])
});

export const MATCHUP_DEFS = Object.freeze({
  UTG_VS_BB: Object.freeze({ label: 'UTG(OR) vs BB(Hero)', villainPos: 'UTG', heroPos: 'BB', vSpec: DEEP100_OR_SPECS.UTG, hSpec: DEEP100_DEF_SPECS.BB_VS_UTG }),
  UTG_VS_BTN: Object.freeze({ label: 'UTG(OR) vs D(Hero)', villainPos: 'UTG', heroPos: 'BTN', vSpec: DEEP100_OR_SPECS.UTG, hSpec: DEEP100_DEF_SPECS.BTN_VS_UTG }),
  BTN_VS_BB: Object.freeze({ label: 'D(OR) vs BB(Hero)', villainPos: 'BTN', heroPos: 'BB', vSpec: DEEP100_OR_SPECS.BTN, hSpec: DEEP100_DEF_SPECS.BB_VS_BTN }),
  BB_VS_BTN: Object.freeze({ label: 'BB(DEF) vs D(Hero)', villainPos: 'BB', heroPos: 'BTN', vSpec: DEEP100_DEF_SPECS.BB_VS_BTN, hSpec: DEEP100_OR_SPECS.BTN }),
  BTN_VS_UTG: Object.freeze({ label: 'D(DEF) vs UTG(Hero)', villainPos: 'BTN', heroPos: 'UTG', vSpec: DEEP100_DEF_SPECS.BTN_VS_UTG, hSpec: DEEP100_OR_SPECS.UTG }),
  SB_VS_BB: Object.freeze({ label: 'SB(OR) vs BB(Hero)', villainPos: 'SB', heroPos: 'BB', vSpec: DEEP100_OR_SPECS.SB, hSpec: DEEP100_DEF_SPECS.BB_VS_SB }),
  BB_VS_SB: Object.freeze({ label: 'BB(DEF) vs SB(Hero)', villainPos: 'BB', heroPos: 'SB', vSpec: DEEP100_DEF_SPECS.BB_VS_SB, hSpec: DEEP100_OR_SPECS.SB })
});

const CACHE = new Map();

function getCachedExpanded(key, spec) {
  if (CACHE.has(key)) return CACHE.get(key);
  const expanded = Object.freeze(expandRangeSpec(spec));
  CACHE.set(key, expanded);
  return expanded;
}

export function getMatchupRanges(matchupKey = 'BTN_VS_BB') {
  const key = matchupKey in MATCHUP_DEFS ? matchupKey : 'BTN_VS_BB';
  const def = MATCHUP_DEFS[key];
  return Object.freeze({
    key,
    label: def.label,
    villainPos: def.villainPos,
    heroPos: def.heroPos,
    villainRange: getCachedExpanded(`${key}_V`, def.vSpec),
    heroRange: getCachedExpanded(`${key}_H`, def.hSpec)
  });
}

export function getRangeComboCount(rangeList) {
  let count = 0;
  for (const h of rangeList) {
    if (h.length === 2) count += 6;
    else if (h[2] === 's') count += 4;
    else if (h[2] === 'o') count += 12;
  }
  return count;
}
