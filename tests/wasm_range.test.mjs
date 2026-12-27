import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MATCHUP_DEFS, getMatchupRanges, getRangeComboCount } from '../src/data/preflop_tables.mjs';
import {
  initWasmSolver,
  rangeTo1326Weights,
  solveWithWasm,
  getHeroComboVerdict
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
    ['77', 'AKs', 'A2o']
  );
});

test('All 7 Curated Matchups: List, Matrix Cells, and Combo Sums match 100%', () => {
  for (const key of Object.keys(MATCHUP_DEFS)) {
    const m = getMatchupRanges(key);
    for (const rangeList of [m.villainRange, m.heroRange]) {
      const cells = buildMatrixCells(rangeList);
      const activeCells = cells.filter((c) => c.isInRange);
      assert.equal(activeCells.length, rangeList.length, `${key} count mismatch`);
      const cellComboSum = activeCells.reduce((acc, c) => acc + c.combos, 0);
      assert.equal(cellComboSum, getRangeComboCount(rangeList));
    }
  }
  const utg = getRangeComboCount(getMatchupRanges('UTG_VS_BB').villainRange);
  const sb = getRangeComboCount(getMatchupRanges('SB_VS_BB').villainRange);
  const btn = getRangeComboCount(getMatchupRanges('BTN_VS_BB').villainRange);
  assert.ok(utg < sb && sb < btn, `Expected UTG(${utg}) < SB(${sb}) < BTN(${btn})`);
});

test('1326 Combo Weights & Dead Card Removal: Exact combo counts', () => {
  assert.equal(rangeTo1326Weights(['AA']).reduce((a, b) => a + b, 0), 6);
  assert.equal(rangeTo1326Weights(['AA'], ['As']).reduce((a, b) => a + b, 0), 3);
  assert.equal(rangeTo1326Weights(['AKs', 'AKo']).reduce((a, b) => a + b, 0), 16);
});

test('Wasm Solver combos_1326: Returns exact Hero combo verdict (CALL vs FOLD)', async () => {
  const wasmPath = path.resolve('vendor/solver_engine_bg.wasm');
  await initWasmSolver(fs.readFileSync(wasmPath));

  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const villainRange = ['KK', '99', '88', '44', 'AK', 'AsJs', 'AsTs'];

  const resp = solveWithWasm({
    board,
    pot: 10.0,
    toCall: 5.0,
    stacks: [100.0, 100.0],
    villainRangeList: villainRange,
    iterations: 40
  });

  assert.equal(Array.isArray(resp.combos_1326), true);
  assert.equal(resp.combos_1326.length, 1326);

  const nutVerdict = getHeroComboVerdict(resp, ['Kh', 'Kc']);
  assert.ok(nutVerdict !== null);
  assert.equal(nutVerdict.action, 'CALL');

  const airVerdict = getHeroComboVerdict(resp, ['7d', '3c']);
  assert.ok(airVerdict !== null);
  assert.equal(airVerdict.action, 'FOLD');
});
