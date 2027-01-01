import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SEATS_9MAX,
  loadRangesDir,
  getSeatRange,
  getSeatStrategyMap,
  extractPotReachWeights,
  resolveRangeOverride
} from '../src/data/preflop_tables.mjs';
import {
  initWasmSolver,
  rangeWeightsTo1326,
  solveRiverDecisionWithWasm
} from '../src/core/wasm_bridge.mjs';
import { buildStrategyMatrixCells } from '../src/core/range_matrix.mjs';

await loadRangesDir('./src/data/ranges');

test('1-Seat-1-File Strategy Map: Probability Conservation (call+raise+jam+fold === 1.0) across All Seats', () => {
  for (const seat of SEATS_9MAX) {
    for (const mode of ['OR', 'DEF']) {
      if (seat === 'BB' && mode === 'OR') continue;
      if (seat === 'UTG' && mode === 'DEF') continue;
      const stratMap = getSeatStrategyMap(seat, mode);
      assert.ok(stratMap.size > 0, `${seat}:${mode} strategy map must not be empty`);

      for (const [hand, st] of stratMap.entries()) {
        for (const p of [st.call, st.raise, st.jam, st.fold]) {
          assert.ok(Number.isFinite(p) && p >= 0 && p <= 1, `${seat}:${mode} ${hand} invalid prob ${p}`);
        }
        const sum = st.call + st.raise + st.jam + st.fold;
        assert.ok(Math.abs(sum - 1.0) < 1e-5, `${seat}:${mode} ${hand} sum ${sum} !== 1.0`);
      }
    }
  }
  assert.equal(getSeatRange('BTN', 'DEF').includes('KQs'), true);
});

test('JSON Override (extends): Merges partial hand overrides without mutating parent base range', () => {
  const baseBtnDef = getSeatStrategyMap('BTN', 'DEF');
  const origKqsCall = baseBtnDef.get('KQs').call;
  const origJjCall = baseBtnDef.get('JJ').call;

  const childJson = {
    extends: '9MAX_100BB',
    DEF: {
      BTN: {
        KQs: [0.05, 0.25, 0.70, 0],
        '72o': [0.50, 0.50, 0, 0]
      }
    }
  };
  const resolved = resolveRangeOverride(childJson);
  const childBtnDef = resolved.DEF.BTN;

  assert.deepEqual(childBtnDef.KQs, [0.05, 0.25, 0.70, 0]);
  assert.deepEqual(childBtnDef['72o'], [0.50, 0.50, 0, 0]);
  assert.equal(childBtnDef.JJ[0], origJjCall);
  assert.equal(getSeatStrategyMap('BTN', 'DEF').get('KQs').call, origKqsCall);
});

test('Real-World SRP Caller Cap Fact: Qc8c on JhTc9s7d2d check-raises for value vs capped BTN DEF', async () => {
  const wasmPath = path.resolve('vendor/solver_bg.wasm');
  await initWasmSolver(fs.readFileSync(wasmPath));

  const board = ['Jh', 'Tc', '9s', '7d', '2d'];
  const hero = ['Qc', '8c'];
  const btnSrpCallWeights = extractPotReachWeights(getSeatStrategyMap('BTN', 'DEF'), 'SRP', 'CALLER');
  const hjSrpOpenWeights = extractPotReachWeights(getSeatStrategyMap('HJ', 'OR'), 'SRP', 'AGGRESSOR');

  const arr1326 = rangeWeightsTo1326(btnSrpCallWeights, board);
  assert.ok(arr1326.some((w) => w > 0 && w < 0.25));

  const res = solveRiverDecisionWithWasm({
    board,
    hero,
    heroPos: 'HJ',
    villainPos: 'BTN',
    villainRangeList: btnSrpCallWeights,
    heroRangeList: hjSrpOpenWeights,
    potBb: 10,
    betRatio: 0.50,
    effStackBb: 50,
    profileKey: 'GTO_EQ',
    iterations: 80
  });

  assert.ok(res.bestAction.startsWith('RAISE'), `Expected RAISE with Qc8c vs capped BTN, got ${res.bestAction}`);
  const callEv = res.evs[1];
  const maxRaiseEv = Math.max(...res.evs.slice(2));
  assert.ok(maxRaiseEv > callEv, `Raise EV(${maxRaiseEv.toFixed(2)}) must exceed Call EV(${callEv.toFixed(2)})`);
});

test('13x13 Strategy Matrix Cells: Generates clean gradient background & inspector details', () => {
  const btnDef = getSeatStrategyMap('BTN', 'DEF');
  const cells = buildStrategyMatrixCells(btnDef);
  assert.equal(cells.length, 169);

  const kqsCell = cells.find((c) => c.label === 'KQs');
  assert.ok(kqsCell.isInRange);
  assert.equal(kqsCell.strategy.call, 0.15);
  assert.equal(kqsCell.strategy.raise, 0.85);
  assert.ok(kqsCell.bgStyle.includes('linear-gradient'));
});
