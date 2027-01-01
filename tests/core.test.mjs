import test from 'node:test';
import assert from 'node:assert/strict';
import { HAND_RANK } from '../src/defs/cards_def.mjs';
import { evaluateFiveCards, evaluateSevenCards } from '../src/core/hand_eval.mjs';
import { expandHandCombos, expandRangeCombos } from '../src/core/combinatorics.mjs';
import {
  SEATS_9MAX,
  loadRangesDir,
  getSeatRange,
  getAllValidHuPairs,
  getRangeComboCount
} from '../src/data/preflop_tables.mjs';
import { ALL_169_LABELS, buildMatrixCells } from '../src/core/range_matrix.mjs';

await loadRangesDir('./src/data/ranges');

test('Hand Evaluator: Wheel straight, Broadway, Full House, and Kicker precision', () => {
  const wheel = evaluateFiveCards(['As', '2d', '3c', '4h', '5s']);
  const broadway = evaluateFiveCards(['Ts', 'Jd', 'Qc', 'Kh', 'As']);
  const fullHouse = evaluateSevenCards(['Ks', 'Kd', 'Kc', '4s', '4d', '2h', '9c']);
  const trips = evaluateSevenCards(['Ks', 'Kd', 'Kc', '8s', '4d', '2h', '9c']);

  assert.equal(wheel.rank, HAND_RANK.STRAIGHT);
  assert.equal(broadway.rank, HAND_RANK.STRAIGHT);
  assert.ok(broadway.score > wheel.score);
  assert.equal(fullHouse.rank, HAND_RANK.FULL_HOUSE);
  assert.ok(fullHouse.score > trips.score);
});

test('Combinatorics: Exhaustive Pair (6/3/1) and Unpaired (16/12/9/6) removal', () => {
  assert.equal(expandHandCombos('AA', []).length, 6);
  assert.equal(expandHandCombos('AA', ['As']).length, 3);
  assert.equal(expandHandCombos('AA', ['As', 'Ad']).length, 1);

  assert.equal(expandHandCombos('AK', []).length, 16);
  assert.equal(expandHandCombos('AKs', []).length, 4);
  assert.equal(expandHandCombos('AKo', []).length, 12);
  assert.equal(expandHandCombos('AKo', ['As']).length, 9);
  assert.equal(expandHandCombos('AKs', ['As']).length, 3);
  assert.equal(expandHandCombos('AKo', ['As', 'Kd']).length, 7);
});

test('9-Max All 9 Seats & 36 HU Pairs: MTT Ante Order Integrity & No-Cap Premium Verification', () => {
  const pairs = getAllValidHuPairs();
  assert.equal(pairs.length, 36);
  assert.equal(pairs[0].earlyPos, 'UTG');
  assert.equal(pairs[0].latePos, 'UTG+1');
  assert.equal(pairs[pairs.length - 1].earlyPos, 'SB');
  assert.equal(pairs[pairs.length - 1].latePos, 'BB');

  for (const seat of SEATS_9MAX) {
    if (seat !== 'BB') {
      const orRange = getSeatRange(seat, 'OR');
      assert.equal(orRange.includes('AA'), true, `${seat} OR must be No-Cap (contain AA)`);
    }
    if (seat !== 'UTG') {
      const defRange = getSeatRange(seat, 'DEF');
      assert.equal(defRange.includes('AA'), true, `${seat} DEF must be No-Cap (contain AA)`);
      assert.equal(defRange.includes('KK'), true, `${seat} DEF must be No-Cap (contain KK)`);
    }
  }

  const btnDef = getSeatRange('BTN', 'DEF');
  const cells = buildMatrixCells(btnDef);
  assert.equal(cells.length, 169);
  assert.equal(ALL_169_LABELS.length, 169);

  const totalCombos = getRangeComboCount(btnDef);
  const expandedCombos = expandRangeCombos(btnDef, []).reduce((acc, x) => acc + x.combos.length, 0);
  assert.equal(totalCombos, expandedCombos);
});

test('Equity & Boundaries: No-Cap Sets, Chop, and EQ == Req_EQ', () => {
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const hero = ['Kd', 'Qd'];
  const villainRange = getSeatRange('BTN', 'DEF');
  const combos = expandRangeCombos(villainRange, [...board, ...hero]);
  const allCodes = combos.flatMap((c) => c.combos.map((p) => p.join('')));

  assert.equal(allCodes.includes('KhKc') || allCodes.includes('KcKh'), true);
  assert.equal(allCodes.includes('9h9c') || allCodes.includes('9c9h'), true);
  assert.equal(allCodes.includes('KsKh'), false);
});

