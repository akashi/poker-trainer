import { RANKS, SUITS, HAND_RANK, parseCard } from '../defs/cards_def.mjs';
import { createPuzzleSpot } from '../structures/spot_struct.mjs';
import { MATCHUP_DEFS, getMatchupRanges } from '../data/preflop_tables.mjs';
import { evaluateSevenCards } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';
import { evaluateSpot } from './equity_calc.mjs';

const FULL_DECK = Object.freeze(RANKS.flatMap((r) => SUITS.map((s) => r + s)));
const BET_RATIOS = [0.33, 0.50, 0.75, 1.00, 1.25];
const MATCHUP_KEYS = Object.keys(MATCHUP_DEFS);

function hasStraightWindow(values, minHits) {
  const uniq = new Set(values);
  if (uniq.has(14)) uniq.add(1);
  for (let start = 1; start <= 10; start++) {
    let hits = 0;
    for (let k = 0; k < 5; k++) if (uniq.has(start + k)) hits++;
    if (hits >= minHits) return true;
  }
  return false;
}

export function classifyBoardTexture(board) {
  const cards = board.map(parseCard);
  const rCnt = {};
  const sCnt = { s: 0, h: 0, d: 0, c: 0 };
  for (const c of cards) {
    rCnt[c.value] = (rCnt[c.value] || 0) + 1;
    sCnt[c.suit] += 1;
  }
  if (Math.max(...Object.values(rCnt)) >= 2) return 'TEX_04';
  const hasFl = Math.max(...Object.values(sCnt)) >= 3;
  const hasSt = hasStraightWindow(cards.map((c) => c.value), 3);
  if (hasFl && hasSt) return 'TEX_07';
  if (hasFl) return 'TEX_02';
  if (hasSt) return 'TEX_03';
  const tSuits = { s: 0, h: 0, d: 0, c: 0 };
  for (const c of cards.slice(0, 4)) tSuits[c.suit] += 1;
  if (Math.max(...Object.values(tSuits)) === 2 && hasStraightWindow(cards.slice(0, 4).map((c) => c.value), 3)) return 'TEX_05';
  const turnMax = Math.max(...cards.slice(0, 4).map((c) => c.value));
  if (cards[4].value >= 13 && turnMax <= 11) return 'TEX_06';
  return 'TEX_01';
}

function drawShuffled(count, rng) {
  const pool = [...FULL_DECK];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function sampleList(arr, maxCount, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, maxCount);
}

export function buildQualityGatedVillainRange(baseRange, board, tex, betRatio, rng = Math.random) {
  const boardRanks = new Set(board.map((c) => c[0]));
  const valueThreshold = (tex === 'TEX_02' || tex === 'TEX_03' || tex === 'TEX_04' || tex === 'TEX_07')
    ? HAND_RANK.THREE_OF_A_KIND : HAND_RANK.TWO_PAIR;
  const topVal = Math.max(...board.map((c) => parseCard(c).value));
  const isDryOrOver = tex === 'TEX_01' || tex === 'TEX_06';
  const minKicker = betRatio <= 0.75 ? 12 : 14;
  const values = [];
  const bluffPool = [];

  for (const item of expandRangeCombos(baseRange, board)) {
    if (item.notation.length === 2 && boardRanks.has(item.notation[0])) {
      values.push(item.notation);
      continue;
    }
    for (const c2 of item.combos) {
      const ev = evaluateSevenCards([...c2, ...board]);
      const p0 = parseCard(c2[0]);
      const p1 = parseCard(c2[1]);
      const isOverPair = isDryOrOver && p0.value === p1.value && p0.value > topVal;
      const isStrongTopPair = isDryOrOver && ev.rank === HAND_RANK.ONE_PAIR
        && ((p0.value === topVal && p1.value >= minKicker) || (p1.value === topVal && p0.value >= minKicker));
      if (ev.rank >= valueThreshold || isOverPair || isStrongTopPair) values.push(c2.join(''));
      else if (ev.rank === HAND_RANK.HIGH_CARD) bluffPool.push(c2.join(''));
    }
  }
  const pickedBluffs = sampleList(bluffPool, 9, rng);
  return [...values, ...pickedBluffs];
}

export function generateSpotByFilter(matchupKey = 'ALL', targetTex = 'TEX_01', excludeBoardStr = '', rng = Math.random, forcedBetRatio = null) {
  const resolvedKey = matchupKey === 'ALL'
    ? MATCHUP_KEYS[Math.floor(rng() * MATCHUP_KEYS.length)]
    : (matchupKey in MATCHUP_DEFS ? matchupKey : 'BTN_VS_BB');
  const matchup = getMatchupRanges(resolvedKey);
  let fallbackSpot = null;

  for (let attempt = 0; attempt < 2000; attempt++) {
    const board = drawShuffled(5, rng);
    if (board.join(',') === excludeBoardStr) continue;
    if (classifyBoardTexture(board) !== targetTex) continue;

    const betRatio = forcedBetRatio !== null ? forcedBetRatio : BET_RATIOS[Math.floor(rng() * BET_RATIOS.length)];
    const vRange = buildQualityGatedVillainRange(matchup.villainRange, board, targetTex, betRatio, rng);
    const heroPool = expandRangeCombos(matchup.heroRange, board)
      .flatMap((e) => e.combos)
      .filter((c2) => evaluateSevenCards([...c2, ...board]).rank >= HAND_RANK.ONE_PAIR);
    if (heroPool.length === 0) continue;

    const hero = heroPool[Math.floor(rng() * heroPool.length)];
    const res = evaluateSpot({ board, hero, villainRange: vRange, betRatio });
    const spot = createPuzzleSpot({
      id: `GATE_${resolvedKey}_${targetTex}_${Date.now()}_${Math.floor(rng() * 9999)}`,
      matchupKey: resolvedKey,
      texture: targetTex,
      villainPos: matchup.villainPos,
      heroPos: matchup.heroPos,
      board,
      hero,
      villainRange: vRange,
      betRatio,
      note: `ノーキャップ全セット完備 | バリュー ${res.loseCombos} vs ブラフ等 ${res.winCombos}`
    });
    if (!fallbackSpot) fallbackSpot = spot;
    if (res.loseCombos > 0 && res.winCombos >= 3) return spot;
  }
  if (fallbackSpot) return fallbackSpot;
  throw new Error(`No board generated for ${resolvedKey} ${targetTex}`);
}
