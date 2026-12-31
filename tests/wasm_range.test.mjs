import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { SEATS_9MAX, getSeatRange, getRangeComboCount } from '../src/data/preflop_tables.mjs';
import {
  cardToRustId,
  rustIdToCard,
  comboTo1326Index,
  initWasmSolver,
  rangeTo1326Weights,
  solveRiverDecisionWithWasm
} from '../src/core/wasm_bridge.mjs';
import { ALL_169_LABELS, buildMatrixCells } from '../src/core/range_matrix.mjs';

test('All 169 Hands Exhaustive: Every single hand maps 1-to-1 to its exact cell', () => {
  assert.equal(ALL_169_LABELS.length, 169);
  for (const label of ALL_169_LABELS) {
    const cells = buildMatrixCells([label]);
    const hit = cells.filter((c) => c.isInRange);
    assert.equal(hit.length, 1, `Expected 1 active cell for ${label}, got ${hit.length}`);
    assert.equal(hit[0].label, label);
  }
  const reversed = buildMatrixCells(['KAs', '2Ao', ' 77 ', 'AKs']);
  assert.deepEqual(
    reversed.filter((c) => c.isInRange).map((c) => c.label).sort(),
    ['77', 'A2o', 'AKs']
  );
});

test('All 9-Max Seat Ranges: Matrix Cells and Combo Sums match 100%', () => {
  for (const seat of SEATS_9MAX) {
    for (const mode of ['OR', 'DEF']) {
      if (seat === 'BB' && mode === 'OR') continue;
      if (seat === 'UTG' && mode === 'DEF') continue;
      const rangeList = getSeatRange(seat, mode);
      const cells = buildMatrixCells(rangeList);
      const activeCells = cells.filter((c) => c.isInRange);
      assert.equal(activeCells.length, rangeList.length, `${seat}:${mode} count mismatch`);
      const cellComboSum = activeCells.reduce((acc, c) => acc + c.combos, 0);
      assert.equal(cellComboSum, getRangeComboCount(rangeList));
    }
  }
});

test('Rust Card ID & 1326 Index Bijection + Dead Card Removal', () => {
  const seen = new Set();
  for (let c1 = 0; c1 < 52; c1++) {
    assert.equal(cardToRustId(rustIdToCard(c1)), c1);
    for (let c2 = c1 + 1; c2 < 52; c2++) {
      const idx = comboTo1326Index(c1, c2);
      assert.ok(idx >= 0 && idx < 1326);
      seen.add(idx);
    }
  }
  assert.equal(seen.size, 1326);

  assert.equal(rangeTo1326Weights(['AA']).reduce((a, b) => a + b, 0), 6);
  assert.equal(rangeTo1326Weights(['AA'], ['As']).reduce((a, b) => a + b, 0), 3);
  assert.equal(rangeTo1326Weights(['AKs', 'AKo']).reduce((a, b) => a + b, 0), 16);
});

test('Discounted CFR Wasm Solver: Solves River Decision & Meets < 15ms Performance', async () => {
  const wasmPath = path.resolve('vendor/solver_bg.wasm');
  await initWasmSolver(fs.readFileSync(wasmPath));

  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const villainRange = ['KK', '99', '88', '44', 'AK', 'AsJs', 'AsTs', 'QsJs'];

  // 1. Nut Set (KhKc) -> CALL or RAISE (+EV)
  const nutRes = solveRiverDecisionWithWasm({
    board,
    hero: ['Kh', 'Kc'],
    villainRangeList: villainRange,
    potBb: 10,
    betRatio: 0.50,
    effStackBb: 60,
    profileKey: 'GTO_EQ',
    iterations: 25
  });
  assert.ok(nutRes.bestAction !== 'FOLD', `Expected CALL/RAISE with top set, got ${nutRes.bestAction}`);
  assert.ok(nutRes.evs.length >= 2 && nutRes.evs[1] > 0);

  // 2. Pure Air (7d3c) -> FOLD (EV = 0 > Call EV)
  const airRes = solveRiverDecisionWithWasm({
    board,
    hero: ['7d', '3c'],
    villainRangeList: villainRange,
    potBb: 10,
    betRatio: 0.50,
    effStackBb: 60,
    profileKey: 'GTO_EQ',
    iterations: 25
  });
  assert.equal(airRes.bestAction, 'FOLD');

  // 3. Performance Benchmark (< 15ms per solve)
  const t0 = performance.now();
  solveRiverDecisionWithWasm({
    board,
    hero: ['Kd', 'Qd'],
    villainRangeList: villainRange,
    potBb: 10,
    betRatio: 0.50,
    effStackBb: 60,
    profileKey: 'GTO_EQ',
    iterations: 20
  });
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 15, `Wasm solve exceeded 15ms budget: ${elapsedMs.toFixed(2)}ms`);
});


