export function createPuzzleSpot({
  id,
  matchupKey = 'BTN_VS_BB',
  texture,
  villainPos = 'BTN',
  heroPos = 'BB',
  board,
  hero,
  villainRange,
  betRatio,
  potBb = 10,
  note = ''
}) {
  if (!Array.isArray(board) || board.length !== 5) {
    throw new Error('Invalid board: must contain 5 cards');
  }
  if (!Array.isArray(hero) || hero.length !== 2) {
    throw new Error('Invalid hero hand: must contain 2 cards');
  }
  if (!Array.isArray(villainRange) || villainRange.length === 0) {
    throw new Error('Invalid villainRange: must be non-empty array');
  }
  if (typeof betRatio !== 'number' || betRatio <= 0) {
    throw new Error('Invalid betRatio: must be positive number');
  }

  return Object.freeze({
    id: String(id || 'SPOT_CUSTOM'),
    matchupKey: String(matchupKey),
    texture: String(texture || 'TEX_01'),
    villainPos: String(villainPos),
    heroPos: String(heroPos),
    board: Object.freeze([...board]),
    hero: Object.freeze([...hero]),
    villainRange: Object.freeze([...villainRange]),
    betRatio,
    potBb,
    note: String(note)
  });
}

export function createEvalResult({
  winCombos,
  loseCombos,
  tieCombos,
  eq,
  reqEq,
  action,
  winBreakdown = [],
  loseBreakdown = [],
  tieBreakdown = []
}) {
  return Object.freeze({
    winCombos,
    loseCombos,
    tieCombos,
    totalCombos: winCombos + loseCombos + tieCombos,
    eq,
    reqEq,
    action,
    winBreakdown: Object.freeze([...winBreakdown]),
    loseBreakdown: Object.freeze([...loseBreakdown]),
    tieBreakdown: Object.freeze([...tieBreakdown])
  });
}
