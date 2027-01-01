import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOURNEY_SCALES,
  STRUCTURES,
  PAYOUT_MODELS,
  FORMAT_SEATS,
  computeTourneyState,
  computeRiverCommitState,
  generatePayoutCurve,
  calcIcmAdjustedReqEq,
  filterPairsByFormat
} from '../src/core/tourney_model.mjs';
import { buildVerdictMatrix } from '../src/core/verdict_analyzer.mjs';

test('Tourney Scales & Chip Conservation: 3000 / 300 / 100 entries with exact ITM 12.5%', () => {
  assert.deepEqual(Object.keys(TOURNEY_SCALES), ['MAIN_3000', 'SIDE_300', 'HR_100']);

  const mainL1 = computeTourneyState({
    scaleKey: 'MAIN_3000', structureKey: 'LONG', levelIndex: 0,
    heroMult: 1.0, villainMult: 1.0
  });
  assert.equal(mainL1.totalEntries, 3000);
  assert.equal(mainL1.totalChips, 150000000);
  assert.equal(mainL1.itmPlaces, 375);
  assert.equal(mainL1.playersLeft, 3000);
  assert.equal(mainL1.avgStack, 50000);
  assert.equal(mainL1.avgBb, 250);

  const side = computeTourneyState({
    scaleKey: 'SIDE_300', structureKey: 'TURBO', levelIndex: 4,
    heroMult: 0.9, villainMult: 1.5
  });
  assert.equal(side.itmPlaces, 38);
  assert.ok(side.heroBb < side.avgBb, '0.9x multiplier must place Hero below average stack');
  assert.ok(side.villainBb > side.heroBb, '1.5x Villain covers 0.9x Hero');
  assert.equal(side.effStackBb, side.heroBb);
});

test('River Pot Commit & SPR Physical Consistency: Deducts pre-river commitment accurately', () => {
  // Deep start (50BB each, 10BB pot -> 5BB committed each -> 45BB remaining, SPR = 4.5)
  const deepRiver = computeRiverCommitState({
    startHeroBb: 50, startVillainBb: 60, rawPotBb: 10
  });
  assert.equal(deepRiver.actualPotBb, 10);
  assert.equal(deepRiver.committedEachBb, 5);
  assert.equal(deepRiver.riverHeroBb, 45);
  assert.equal(deepRiver.riverVillainBb, 55);
  assert.equal(deepRiver.riverEffStackBb, 45);
  assert.equal(deepRiver.riverSpr, 4.5);

  // Shallow start (8BB effective, 10BB raw pot -> capped pot 8.8BB, 4.4BB each -> 3.6BB remaining)
  const shallowRiver = computeRiverCommitState({
    startHeroBb: 8, startVillainBb: 12, rawPotBb: 10
  });
  assert.ok(shallowRiver.actualPotBb <= 8.8);
  assert.equal(shallowRiver.riverHeroBb + shallowRiver.committedEachBb, 8);
  assert.ok(shallowRiver.riverEffStackBb > 0 && shallowRiver.riverSpr < 1.0);
});

test('Structure Monotonicity: Players decrease with level & TURBO has shallower BB than LONG', () => {
  for (const stKey of Object.keys(STRUCTURES)) {
    const levels = STRUCTURES[stKey].levels;
    for (let i = 0; i < levels.length - 1; i++) {
      const cur = computeTourneyState({ scaleKey: 'MAIN_3000', structureKey: stKey, levelIndex: i });
      const nxt = computeTourneyState({ scaleKey: 'MAIN_3000', structureKey: stKey, levelIndex: i + 1 });
      assert.ok(nxt.playersLeft < cur.playersLeft, `${stKey}: playersLeft must strictly decrease`);
      assert.ok(nxt.bb > cur.bb, `${stKey}: BB must strictly increase`);
      assert.equal(cur.avgStack * cur.playersLeft <= cur.totalChips, true);
    }
  }

  const lastIdx = STRUCTURES.LONG.levels.length - 1;
  const longFt = computeTourneyState({ scaleKey: 'MAIN_3000', structureKey: 'LONG', levelIndex: lastIdx });
  const turboFt = computeTourneyState({ scaleKey: 'MAIN_3000', structureKey: 'TURBO', levelIndex: lastIdx });
  assert.ok(turboFt.avgBb < longFt.avgBb, `TURBO FT avgBb(${turboFt.avgBb}) must be < LONG(${longFt.avgBb})`);
});

test('Payout Models (TOP_HEAVY / STANDARD / FLAT) & ICM Risk Premium', () => {
  assert.deepEqual(Object.keys(PAYOUT_MODELS), ['TOP_HEAVY', 'STANDARD', 'FLAT']);
  const topH = generatePayoutCurve(375, 'TOP_HEAVY');
  const std = generatePayoutCurve(375, 'STANDARD');
  const flat = generatePayoutCurve(375, 'FLAT');

  for (const curve of [topH, std, flat]) {
    assert.equal(curve.length, 375);
    const sum = curve.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1.0) < 1e-6, `Payout sum must be 1.0, got ${sum}`);
    assert.ok(curve[0] > curve[1] && curve[1] > curve[374], 'Payouts must be strictly decreasing');
  }

  assert.ok(topH[0] > std[0] && std[0] > flat[0]);
  assert.ok(flat[374] > std[374] && std[374] > topH[374]);

  const cEvReq = 0.25;
  const icmRes = calcIcmAdjustedReqEq({
    baseReqEq: cEvReq,
    betRatio: 0.50,
    playersLeft: 380,
    itmPlaces: 375,
    heroBb: 27,
    villainBb: 45,
    avgBb: 30,
    payoutKey: 'FLAT'
  });
  assert.ok(icmRes.bubbleFactor > 1.0);
  assert.ok(icmRes.icmReqEq > cEvReq, `ICM Req_EQ(${icmRes.icmReqEq}) must exceed cEV(${cEvReq})`);
});

test('4 Table Formats (9MAX / 6MAX / 3MAX / 2MAX): Exact seat sets and valid HU pairs', () => {
  assert.deepEqual(FORMAT_SEATS['9MAX'], ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  assert.deepEqual(FORMAT_SEATS['6MAX'], ['LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  assert.deepEqual(FORMAT_SEATS['3MAX'], ['BTN', 'SB', 'BB']);
  assert.deepEqual(FORMAT_SEATS['2MAX'], ['BTN', 'BB']);

  assert.equal(filterPairsByFormat('9MAX').length, 36);
  assert.equal(filterPairsByFormat('6MAX').length, 15);
  assert.equal(filterPairsByFormat('3MAX').length, 3);
  assert.equal(filterPairsByFormat('2MAX').length, 1);
});

test('13x13 Verdict Matrix: Exact Win/Lose combo mapping across 169 cells', () => {
  const board = ['Qc', '2d', 'Th', '8s', 'Qh'];
  const hero = ['Ad', 'Qs'];
  const villainRange = ['TT', '88', 'KQs', '76s'];
  const cells = buildVerdictMatrix({ board, hero, villainRange });
  assert.equal(cells.length, 169);

  const ttCell = cells.find((c) => c.label === 'TT');
  assert.equal(ttCell.loseCount, 3);
  assert.equal(ttCell.winCount, 0);

  const s76Cell = cells.find((c) => c.label === '76s');
  assert.equal(s76Cell.winCount, 4);
  assert.equal(s76Cell.loseCount, 0);
});
