import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SEATS_9MAX } from '../src/data/preflop_tables.mjs';
import { calcRequiredEq } from '../src/core/equity_calc.mjs';
import {
  isHeroOop,
  initWasmSolver,
  buildProfileWeighted1326,
  solveRiverDecisionWithWasm
} from '../src/core/wasm_bridge.mjs';

function assertValidWasmOutput(res, label, potBb = 10, betRatio = 0.50) {
  assert.ok(Array.isArray(res.actions) && res.actions.length >= 2, `${label}: invalid actions`);
  assert.ok(res.actions.includes(res.bestAction), `${label}: bestAction not in actions`);
  assert.equal(res.strategy.length, res.actions.length, `${label}: strategy length mismatch`);
  assert.equal(res.evs.length, res.actions.length, `${label}: evs length mismatch`);
  let probSum = 0;
  for (let i = 0; i < res.actions.length; i++) {
    assert.ok(Number.isFinite(res.strategy[i]) && res.strategy[i] >= -1e-4 && res.strategy[i] <= 1 + 1e-4);
    assert.ok(Number.isFinite(res.evs[i]));
    probSum += res.strategy[i];
  }
  assert.ok(Math.abs(probSum - 1.0) < 1e-3, `${label}: strategy sum ${probSum} !== 1.0`);
  const bestIdx = res.actions.indexOf(res.bestAction);
  assert.ok(Math.abs(res.evs[bestIdx] - Math.max(...res.evs)) < 1e-4, `${label}: bestAction EV is not max`);

  if (typeof res.eq === 'number') {
    const reqEq = calcRequiredEq(betRatio);
    const callEv = res.evs[1];
    if (callEv > 0.05) assert.ok(res.eq > reqEq - 1e-3, `${label}: Call EV(${callEv}) > 0 requires EQ(${res.eq}) > Req_EQ(${reqEq})`);
    if (callEv < -0.05) assert.ok(res.eq < reqEq + 1e-3, `${label}: Call EV(${callEv}) < 0 requires EQ(${res.eq}) < Req_EQ(${reqEq})`);
  }
}

test('Hypothesis A & B: Zero Silent Combo Deletion in GTO_EQ across All Bet Sizes (0.33..1.00)', () => {
  const board = ['8s', '4h', '6c', '3d', 'Qh'];
  const fullReach = ['88', '66', '44', '33', 'AQs', 'KQs', 'A8s', 'K8s', '98s', '87s', '76s', '65s', '54s', 'AJs', 'KJs', 'JTs', 'T9s'];
  const baseWeights = buildProfileWeighted1326(fullReach, board, 0.50, 'GTO_EQ');
  const expectedNonZero = baseWeights.filter((w) => w > 0).length;
  assert.ok(expectedNonZero > 40, 'Must retain Tier 1, Tier 2, Tier 3 (weak pairs), and Tier 4 combos');

  const bigBetWeights = buildProfileWeighted1326(fullReach, board, 1.00, 'GTO_EQ');
  const bigNonZero = bigBetWeights.filter((w) => w > 0).length;
  assert.equal(bigNonZero, expectedNonZero, 'GTO_EQ must not delete Tier 2/3 combos at big bet sizes');
});

test('Hypothesis C: Strict Hand-Strength EV Monotonicity (Set > TopPair > SecondPair > Air)', async () => {
  const wasmPath = path.resolve('vendor/solver_bg.wasm');
  await initWasmSolver(fs.readFileSync(wasmPath));

  const board = ['8s', '4h', '6c', '3d', 'Qh'];
  const vRange = ['88', 'AQs', 'KQs', 'A8s', 'K8s', '98s', '87s', '76s', '75s', '54s', '97s', '85s', 'K9s', 'J9s', '97o', '75o', 'K9o', 'J9o'];
  const ladder = [
    { name: 'Set_88', hero: ['8d', '8c'] },
    { name: 'TopPair_AQ', hero: ['As', 'Qd'] },
    { name: 'SecondPair_TT', hero: ['Ts', 'Th'] },
    { name: 'PureAir_J2o', hero: ['Jd', '2c'] }
  ];

  const results = ladder.map((item) => {
    const res = solveRiverDecisionWithWasm({
      board, hero: item.hero, heroPos: 'UTG+1', villainPos: 'BB',
      villainRangeList: vRange, potBb: 10, betRatio: 0.50, effStackBb: 59, profileKey: 'GTO_EQ', iterations: 30
    });
    assertValidWasmOutput(res, item.name, 10, 0.50);
    return { ...item, res };
  });

  for (let i = 0; i < results.length - 1; i++) {
    const stronger = results[i];
    const weaker = results[i + 1];
    assert.ok(
      stronger.res.evs[1] > weaker.res.evs[1],
      `EV inversion: ${stronger.name}(${stronger.res.evs[1].toFixed(2)}) <= ${weaker.name}(${weaker.res.evs[1].toFixed(2)})`
    );
  }
  const tt = results[2].res;
  assert.ok(tt.eq > 0.25 && tt.evs[1] > 0, `TT vs BB 50% must be +EV CALL, got EQ=${(tt.eq * 100).toFixed(1)}%, EV=${tt.evs[1]}`);
  assert.equal(tt.bestAction, 'CALL');
});

test('Poker Rule & GTO Facts: 72 Seat Pairs, Exploit Monotonicity (NIT < GTO < LAG), & Blocker Impact', async () => {
  const wasmPath = path.resolve('vendor/solver_bg.wasm');
  await initWasmSolver(fs.readFileSync(wasmPath));

  for (const hPos of SEATS_9MAX) {
    for (const vPos of SEATS_9MAX) {
      if (hPos !== vPos) assert.equal(isHeroOop(hPos, vPos), !isHeroOop(vPos, hPos));
    }
  }

  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const vRange = ['KK', '99', '88', 'AsJs', 'AsTs', 'QsJs', 'JsTs', '8h7h', '7h6h'];
  const evNit = solveRiverDecisionWithWasm({
    board, hero: ['Kd', 'Qd'], heroPos: 'BB', villainPos: 'BTN',
    villainRangeList: vRange, potBb: 10, betRatio: 0.75, effStackBb: 60, profileKey: 'NIT_PASSIVE', iterations: 25
  });
  const evGto = solveRiverDecisionWithWasm({
    board, hero: ['Kd', 'Qd'], heroPos: 'BB', villainPos: 'BTN',
    villainRangeList: vRange, potBb: 10, betRatio: 0.75, effStackBb: 60, profileKey: 'GTO_EQ', iterations: 25
  });
  const evLag = solveRiverDecisionWithWasm({
    board, hero: ['Kd', 'Qd'], heroPos: 'BB', villainPos: 'BTN',
    villainRangeList: vRange, potBb: 10, betRatio: 0.75, effStackBb: 60, profileKey: 'LAG_AGGRO', iterations: 25
  });
  assert.ok(evNit.evs[1] < evGto.evs[1] && evGto.evs[1] < evLag.evs[1],
    `GTO monotonicity violated: NIT(${evNit.evs[1]}) < GTO(${evGto.evs[1]}) < LAG(${evLag.evs[1]})`);

  const flBoard = ['Ks', '9s', '4s', '2d', '7c'];
  const flRange = ['KK', '99', 'AsQs', 'AsJs', 'AsTs', 'QsJs', 'JsTs', 'AhQd', 'AdQh', 'AcQd'];
  const withBlocker = solveRiverDecisionWithWasm({
    board: flBoard, hero: ['As', 'Kd'], heroPos: 'BB', villainPos: 'BTN',
    villainRangeList: flRange, potBb: 10, betRatio: 0.50, effStackBb: 60, iterations: 25
  });
  const noBlocker = solveRiverDecisionWithWasm({
    board: flBoard, hero: ['Ad', 'Kd'], heroPos: 'BB', villainPos: 'BTN',
    villainRangeList: flRange, potBb: 10, betRatio: 0.50, effStackBb: 60, iterations: 25
  });
  assert.ok(withBlocker.evs[1] > noBlocker.evs[1],
    `Blocker fact violated: AsKd EV(${withBlocker.evs[1]}) must exceed AdKd EV(${noBlocker.evs[1]})`);
});
