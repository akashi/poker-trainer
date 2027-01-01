import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  cardToRustId,
  comboTo1326Index,
  rangeTo1326Weights,
  buildProfileWeighted1326,
  initWasmSolver,
  solveRiverDecisionWithWasm
} from '../src/core/wasm_bridge.mjs';

test('Wrapper Usage Audit 1: Input Weights strictly obey Engine [0.0, 1.0] & Dead-Card Exclusion', () => {
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const hero = ['Kd', 'Qd'];
  const deadIds = new Set([...board, ...hero].map(cardToRustId));
  const fullRange = ['AA', 'KK', '99', '88', 'AK', 'KQs', '98s', '87s', 'AsJs', '76s'];

  for (const profileKey of ['GTO_EQ', 'NIT_PASSIVE', 'LAG_AGGRO', 'STATION_MERGE']) {
    for (const betRatio of [0.33, 0.50, 0.75, 1.00]) {
      const weights = buildProfileWeighted1326(fullRange, board, betRatio, profileKey, hero);
      assert.equal(weights.length, 1326);

      for (let c1 = 0; c1 < 52; c1++) {
        for (let c2 = c1 + 1; c2 < 52; c2++) {
          const idx = comboTo1326Index(c1, c2);
          const w = weights[idx];
          assert.ok(Number.isFinite(w) && w >= 0.0 && w <= 1.0,
            `Wrapper violated engine weight contract: profile=${profileKey}, w=${w}`);
          if (deadIds.has(c1) || deadIds.has(c2)) {
            assert.equal(w, 0.0, `Wrapper failed to zero dead card combo (${c1},${c2})`);
          }
        }
      }
    }
  }

  const heroW = rangeTo1326Weights(['AA', 'KK'], board);
  for (let c1 = 0; c1 < 52; c1++) {
    for (let c2 = c1 + 1; c2 < 52; c2++) {
      const boardIds = new Set(board.map(cardToRustId));
      if (boardIds.has(c1) || boardIds.has(c2)) {
        assert.equal(heroW[comboTo1326Index(c1, c2)], 0.0);
      }
    }
  }
});

test('Wrapper Usage Audit 2: Both OOP & IP Hero Positions Match Exact +15BB / -5BB / +5BB EV', async () => {
  await initWasmSolver(fs.readFileSync(path.resolve('vendor/solver_bg.wasm')));

  for (const [heroPos, villainPos] of [['BB', 'BTN'], ['BTN', 'BB']]) {
    const winRes = solveRiverDecisionWithWasm({
      board: ['As', 'Ah', 'Kd', '2c', '3s'],
      hero: ['Ad', 'Ac'],
      heroPos, villainPos,
      heroRangeList: ['AA'],
      villainRangeList: ['KK'],
      potBb: 10, betRatio: 0.50, effStackBb: 50, iterations: 0
    });
    assert.ok(Math.abs(winRes.evs[1] - 15.0) < 0.05, `${heroPos} vs ${villainPos} Win EV bug: ${winRes.evs[1]}`);
    assert.ok(Math.abs(winRes.eq - 1.0) < 1e-3);

    const loseRes = solveRiverDecisionWithWasm({
      board: ['As', 'Ah', 'Kd', '2c', '3s'],
      hero: ['7d', '6c'],
      heroPos, villainPos,
      heroRangeList: ['76o'],
      villainRangeList: ['KK'],
      potBb: 10, betRatio: 0.50, effStackBb: 50, iterations: 0
    });
    assert.ok(Math.abs(loseRes.evs[1] - (-5.0)) < 0.05, `${heroPos} vs ${villainPos} Lose EV bug: ${loseRes.evs[1]}`);
    assert.ok(Math.abs(loseRes.eq - 0.0) < 1e-3);

    const tieRes = solveRiverDecisionWithWasm({
      board: ['2c', '6d', 'Th', '8s', '9c'],
      hero: ['As', 'Ah'],
      heroPos, villainPos,
      heroRangeList: ['AsAh'],
      villainRangeList: ['AdAc'],
      potBb: 10, betRatio: 0.50, effStackBb: 50, iterations: 0
    });
    assert.ok(Math.abs(tieRes.evs[1] - 5.0) < 0.05, `${heroPos} vs ${villainPos} Chop EV bug: ${tieRes.evs[1]}`);
    assert.ok(Math.abs(tieRes.eq - 0.5) < 1e-3);
  }
});

test('Wrapper Usage Audit 3: Block-Bet Counter Fact (8s7s Bluff-Catches on Paired Board, AsKs Raises on Unpaired)', async () => {
  await initWasmSolver(fs.readFileSync(path.resolve('vendor/solver_bg.wasm')));

  const sbRange = ['JJ', 'TT', '66', '65s', 'AsKs', 'AsQs', 'KsQs', 'Qs9s', '9s8s', 'AhKd', 'AdQh', 'AcQd', 'KhQd'];
  const hjRange = ['JJ', 'TT', 'AsKs', '8s7s', 'KsQs', 'AhKd', 'AdQh'];

  // 1. Paired 4-flush board (6s 5s 5d Js Ts): 8s7s loses to FH/higher flushes -> CALL (avoid self-value-cut)
  const midFlushRes = solveRiverDecisionWithWasm({
    board: ['6s', '5s', '5d', 'Js', 'Ts'],
    hero: ['8s', '7s'],
    heroPos: 'HJ', villainPos: 'SB',
    villainRangeList: sbRange, heroRangeList: hjRange,
    potBb: 10, betRatio: 0.33, effStackBb: 50, iterations: 80
  });
  assert.equal(midFlushRes.bestAction, 'CALL');

  // 2. Unpaired 4-flush board (6s 5s 4d Js Ts): Nut flush AsKs value-raises 33% block bet
  const nutFlushRes = solveRiverDecisionWithWasm({
    board: ['6s', '5s', '4d', 'Js', 'Ts'],
    hero: ['As', 'Ks'],
    heroPos: 'HJ', villainPos: 'SB',
    villainRangeList: sbRange, heroRangeList: hjRange,
    potBb: 10, betRatio: 0.33, effStackBb: 50, iterations: 80
  });
  assert.ok(nutFlushRes.bestAction.startsWith('RAISE'), `Expected RAISE with nut flush AsKs, got ${nutFlushRes.bestAction}`);
});

