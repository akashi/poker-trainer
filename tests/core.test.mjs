import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, HAND_RANK } from '../src/defs/cards_def.mjs';
import { evaluateSevenCards, compareSevenCards } from '../src/core/hand_eval.mjs';
import { expandHandCombos } from '../src/core/combinatorics.mjs';
import { calcRequiredEq, evaluateSpot } from '../src/core/equity_calc.mjs';
import {
  SEATS_9MAX,
  getSeatRange,
  getAllValidHuPairs,
  getRangeComboCount
} from '../src/data/preflop_tables.mjs';

const EPS = 1e-6;

test('Hand Evaluator: Wheel straight, Broadway, Full House, and Kicker precision', () => {
  const wheel = ['As', '2d', '3c', '4h', '5s', 'Kd', '9c'];
  const trips = ['Ks', 'Kd', 'Kc', '4h', '5s', '2d', '9c'];
  assert.equal(evaluateSevenCards(wheel).rank, HAND_RANK.STRAIGHT);
  assert.equal(compareSevenCards(wheel, trips), 1);

  const broadway = ['As', 'Kd', 'Qc', 'Jh', 'Ts', '2d', '3c'];
  const nineHigh = ['9s', '8d', '7c', '6h', '5s', '2d', '3c'];
  assert.equal(compareSevenCards(broadway, nineHigh), 1);

  const fhKings = ['Ks', 'Kd', 'Kc', '2h', '2s', 'Ad', 'Qc'];
  const fhQueens = ['Qs', 'Qd', 'Qc', 'Ah', 'As', '2d', '3c'];
  assert.equal(compareSevenCards(fhKings, fhQueens), 1);

  const akPair = ['As', 'Kd', 'Kc', '8h', '4s', '2d', '9c'];
  const aqPair = ['Qs', 'Kd', 'Kc', '8h', '4s', '2d', '9c'];
  assert.equal(compareSevenCards(akPair, aqPair), 1);
});

test('Combinatorics: Exhaustive Pair (6/3/1) and Unpaired (16/12/9/6) removal', () => {
  const dead = ['As', 'Kd', '7c', '2h', '4s', 'Ah', 'Qh'];
  assert.equal(expandHandCombos('88', dead).length, 6);
  assert.equal(expandHandCombos('KK', dead).length, 3);
  assert.equal(expandHandCombos('AA', dead).length, 1);

  assert.equal(expandHandCombos('JT', dead).length, 16);
  assert.equal(expandHandCombos('KQ', dead).length, 9);
  assert.equal(expandHandCombos('AK', dead).length, 6);
  assert.equal(expandHandCombos('AKs', dead).length, 1);
  assert.equal(expandHandCombos('AKo', dead).length, 5);
});

test('9-Max All 9 Seats & 36 HU Pairs: Order integrity & No-Cap Premium verification', () => {
  assert.deepEqual(SEATS_9MAX, [
    'UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'
  ]);

  const pairs = getAllValidHuPairs();
  assert.equal(pairs.length, 36);
  for (const p of pairs) {
    assert.ok(p.earlyIdx < p.lateIdx, `Invalid seat order: ${p.earlyPos} vs ${p.latePos}`);
  }

  const utgPairs = new Set(['66', '77', '88', '99', 'TT', 'JJ', 'QQ', 'KK', 'AA']);
  const mustPremiums = ['AKs', 'AKo', 'AQs', 'KQs'];

  for (const seat of SEATS_9MAX) {
    if (seat !== 'BB') {
      const orRange = getSeatRange(seat, 'OR');
      assert.ok(getRangeComboCount(orRange) >= 150, `${seat} OR range too narrow`);
      for (const r of RANKS) {
        const pair = r + r;
        if (seat === 'UTG') {
          assert.equal(orRange.includes(pair), utgPairs.has(pair), `UTG OR ${pair} mismatch`);
        } else {
          assert.equal(orRange.includes(pair), true, `${seat} OR missing No-Cap ${pair}`);
        }
      }
      for (const prem of mustPremiums) {
        assert.equal(orRange.includes(prem), true, `${seat} OR missing ${prem}`);
      }
    }
    if (seat !== 'UTG') {
      const defRange = getSeatRange(seat, 'DEF');
      for (const r of RANKS) {
        assert.equal(defRange.includes(r + r), true, `${seat} DEF missing No-Cap ${r + r}`);
      }
      for (const prem of mustPremiums) {
        assert.equal(defRange.includes(prem), true, `${seat} DEF missing No-Cap ${prem}`);
      }
    }
  }
});

test('Equity & Boundaries: No-Cap Sets, Chop, and EQ == Req_EQ', () => {
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const hero = ['Kd', 'Qd'];
  const villainRange = ['KK', '99', '88', '44', 'AK', 'AsJs', 'AsTs', 'QsJs', 'JsTs'];

  const res50 = evaluateSpot({ board, hero, villainRange, betRatio: 0.50 });
  assert.equal(res50.loseCombos, 18);
  assert.equal(res50.winCombos, 4);
  assert.ok(Math.abs(res50.eq - 4 / 22) < EPS);
  assert.equal(res50.action, 'FOLD');

  assert.ok(Math.abs(calcRequiredEq(0.50) - 0.25) < EPS);
  const bRes = evaluateSpot({ board, hero, villainRange: ['88', 'AsJs'], betRatio: 0.50 });
  assert.equal(bRes.action, 'FOLD');
});
