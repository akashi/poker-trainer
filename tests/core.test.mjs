import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, HAND_RANK } from '../src/defs/cards_def.mjs';
import { evaluateSevenCards, compareSevenCards } from '../src/core/hand_eval.mjs';
import { expandHandCombos } from '../src/core/combinatorics.mjs';
import { calcRequiredEq, evaluateSpot } from '../src/core/equity_calc.mjs';
import { MATCHUP_DEFS, getMatchupRanges } from '../src/data/preflop_tables.mjs';

const EPS = 1e-6;

test('Hand Evaluator: Wheel straight, Broadway, Full House, and Kicker precision', () => {
  // A-2-3-4-5 wheel straight vs Three of a Kind
  const wheel = ['As', '2d', '3c', '4h', '5s', 'Kd', '9c'];
  const trips = ['Ks', 'Kd', 'Kc', '4h', '5s', '2d', '9c'];
  assert.equal(evaluateSevenCards(wheel).rank, HAND_RANK.STRAIGHT);
  assert.equal(compareSevenCards(wheel, trips), 1);

  // T-J-Q-K-A Broadway beats 9-high straight
  const broadway = ['As', 'Kd', 'Qc', 'Jh', 'Ts', '2d', '3c'];
  const nineHigh = ['9s', '8d', '7c', '6h', '5s', '2d', '3c'];
  assert.equal(compareSevenCards(broadway, nineHigh), 1);

  // Full House tie-breaker (KKK22 > QQQAA)
  const fhKings = ['Ks', 'Kd', 'Kc', '2h', '2s', 'Ad', 'Qc'];
  const fhQueens = ['Qs', 'Qd', 'Qc', 'Ah', 'As', '2d', '3c'];
  assert.equal(compareSevenCards(fhKings, fhQueens), 1);

  // Kicker tie-breaker on One Pair (AK > AQ on K-high board)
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

test('Regression-05: Exhaustive 7 Matchups x 13 Pocket Pairs (91 patterns) No-Cap verification', () => {
  const keys = Object.keys(MATCHUP_DEFS);
  assert.deepEqual(keys, [
    'UTG_VS_BB', 'UTG_VS_BTN', 'BTN_VS_BB', 'BB_VS_BTN',
    'BTN_VS_UTG', 'SB_VS_BB', 'BB_VS_SB'
  ]);

  const utgTightPairs = new Set(['66', '77', '88', '99', 'TT', 'JJ', 'QQ', 'KK', 'AA']);

  for (const mKey of keys) {
    const m = getMatchupRanges(mKey);
    for (const [pos, range] of [[m.villainPos, m.villainRange], [m.heroPos, m.heroRange]]) {
      for (const r of RANKS) {
        const pair = r + r;
        if (pos === 'UTG') {
          assert.equal(range.includes(pair), utgTightPairs.has(pair), `${mKey} UTG pair ${pair} mismatch`);
        } else {
          assert.equal(range.includes(pair), true, `${mKey} ${pos} missing No-Cap pocket pair ${pair}`);
        }
      }
    }
  }
});

test('Equity & Boundaries: No-Cap Sets, Nut Blocker Flip, Chop, and EQ == Req_EQ', () => {
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const hero = ['Kd', 'Qd'];
  const villainRange = ['KK', '99', '88', '44', 'AK', 'AsJs', 'AsTs', 'QsJs', 'JsTs'];

  // Lose: KK(1) + 99(3) + 88(3) + 44(3) + AK(8) = 18, Win: 4 -> EQ = 4/22 = 18.18%
  const res50 = evaluateSpot({ board, hero, villainRange, betRatio: 0.50 });
  assert.equal(res50.loseCombos, 18);
  assert.equal(res50.winCombos, 4);
  assert.ok(Math.abs(res50.eq - 4 / 22) < EPS);
  assert.equal(res50.action, 'FOLD');

  // Exact boundary EQ == Req_EQ (1/4 = 0.25 == 0.50 / 2.00) -> FOLD
  assert.ok(Math.abs(calcRequiredEq(0.50) - 0.25) < EPS);
  const bRes = evaluateSpot({
    board,
    hero,
    villainRange: ['88', 'AsJs'],
    betRatio: 0.50
  });
  assert.equal(bRes.action, 'FOLD');

  // Chop board (Royal straight on board)
  const chopRes = evaluateSpot({
    board: ['As', 'Ks', 'Qd', 'Jc', 'Th'],
    hero: ['7d', '2c'],
    villainRange: ['AA', 'AK', '98s'],
    betRatio: 1.00
  });
  assert.equal(chopRes.tieCombos, 16);
  assert.ok(Math.abs(chopRes.eq - 0.50) < EPS);
  assert.equal(chopRes.action, 'CALL');
});
