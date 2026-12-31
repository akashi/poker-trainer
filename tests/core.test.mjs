import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HAND_RANK } from '../src/defs/cards_def.mjs';
import { evaluateSevenCards, compareSevenCards } from '../src/core/hand_eval.mjs';
import { expandHandCombos } from '../src/core/combinatorics.mjs';
import {
  SEATS_9MAX,
  setRangesData,
  getSeatRange,
  getAllValidHuPairs
} from '../src/data/preflop_tables.mjs';
import { calcRequiredEq, evaluateSpot } from '../src/core/equity_calc.mjs';

const rawJson = JSON.parse(fs.readFileSync(new URL('../src/data/ranges_9max.json', import.meta.url), 'utf8'));
setRangesData(rawJson);

test('Hand Evaluator: Wheel straight, Broadway, Full House, and Kicker precision', () => {
  const wheel = evaluateSevenCards(['As', '2d', '3c', '4h', '5s', 'Kd', '9c']);
  assert.equal(wheel.rank, HAND_RANK.STRAIGHT);

  const broadway = evaluateSevenCards(['As', 'Kd', 'Qc', 'Jh', 'Ts', '2d', '3c']);
  assert.equal(broadway.rank, HAND_RANK.STRAIGHT);
  assert.equal(compareSevenCards(
    ['As', 'Kd', 'Qc', 'Jh', 'Ts', '2d', '3c'],
    ['As', '2d', '3c', '4h', '5s', 'Kd', '9c']
  ), 1);

  const fhAces = evaluateSevenCards(['As', 'Ad', 'Ac', 'Ks', 'Kd', '2c', '3h']);
  const fhKings = evaluateSevenCards(['Ks', 'Kd', 'Kc', 'As', 'Ad', '2c', '3h']);
  assert.equal(fhAces.rank, HAND_RANK.FULL_HOUSE);
  assert.equal(compareSevenCards(
    ['As', 'Ad', 'Ac', 'Ks', 'Kd', '2c', '3h'],
    ['Ks', 'Kd', 'Kc', 'As', 'Ad', '2c', '3h']
  ), 1);

  assert.equal(compareSevenCards(
    ['As', 'Kd', 'Qh', '7c', '2s', '9d', '4c'],
    ['Ah', 'Qd', 'Jh', '7c', '2s', '9d', '4c']
  ), 1);
});

test('Combinatorics: Exhaustive Pair (6/3/1) and Unpaired (16/12/9/6) removal', () => {
  assert.equal(expandHandCombos('AA', []).length, 6);
  assert.equal(expandHandCombos('AA', ['As']).length, 3);
  assert.equal(expandHandCombos('AA', ['As', 'Ah']).length, 1);

  assert.equal(expandHandCombos('AK', []).length, 16);
  assert.equal(expandHandCombos('AKs', []).length, 4);
  assert.equal(expandHandCombos('AKo', []).length, 12);
  assert.equal(expandHandCombos('AK', ['As']).length, 12);
  assert.equal(expandHandCombos('AK', ['As', 'Kd']).length, 9);
  assert.equal(expandHandCombos('AK', ['As', 'Ah', 'Kd']).length, 6);
});

test('9-Max All 9 Seats & 36 HU Pairs: MTT Ante Order Integrity & No-Cap Premium Verification', () => {
  const pairs = getAllValidHuPairs();
  assert.equal(pairs.length, 36);

  const utgOr = getSeatRange('UTG', 'OR');
  assert.equal(utgOr.includes('AA'), true);
  assert.equal(utgOr.includes('22'), true, 'MTT 9-Max 100BB w/ Ante includes 22+ in UTG OR');
  assert.equal(utgOr.includes('76s'), true, 'MTT 9-Max 100BB w/ Ante includes suited connectors in UTG OR');
  assert.equal(utgOr.includes('72o'), false);

  for (const seat of SEATS_9MAX) {
    if (seat !== 'UTG') {
      const def = getSeatRange(seat, 'DEF');
      assert.equal(def.includes('AA'), true, `${seat} DEF must include AA (No-Cap)`);
      assert.equal(def.includes('KK'), true, `${seat} DEF must include KK (No-Cap)`);
      assert.equal(def.includes('AKs'), true, `${seat} DEF must include AKs (No-Cap)`);
    }
  }
});

test('Equity & Boundaries: No-Cap Sets, Chop, and EQ == Req_EQ', () => {
  assert.ok(Math.abs(calcRequiredEq(0.5) - 0.25) < 1e-6);
  assert.ok(Math.abs(calcRequiredEq(1.0) - 1 / 3) < 1e-6);

  const res = evaluateSpot({
    board: ['Ks', '8d', '4c', '2h', '9s'],
    hero: ['Kd', 'Qd'],
    villainRange: ['KK', '99', 'AsJs', 'AsTs', 'QsJs', 'JsTs'],
    betRatio: 0.5,
    potBb: 10
  });
  assert.equal(res.loseCombos, 4);
  assert.equal(res.winCombos, 4);
  assert.ok(Math.abs(res.eq - 0.5) < 1e-6);
  assert.equal(res.action, 'CALL');
});
