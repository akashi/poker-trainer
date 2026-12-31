import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { initWasmSolver } from '../src/core/wasm_bridge.mjs';
import { parseAndValidateSpots } from '../src/data/spot_loader.mjs';
import {
  TENDENCY_PRESETS,
  filterRiverReachRange,
  generateRiverSpotBatch
} from '../tools/generate_spots.mjs';

test('Tendency Presets: 4 One-Tap Presets (GTO_EQ / TRAP_SLOW / FAST_CAP / LAG_AGGRO)', () => {
  assert.deepEqual(Object.keys(TENDENCY_PRESETS), [
    'GTO_EQ',
    'TRAP_SLOW',
    'FAST_CAP',
    'LAG_AGGRO'
  ]);
  assert.equal(TENDENCY_PRESETS.GTO_EQ.slowplayMult, 1.0);
  assert.ok(TENDENCY_PRESETS.TRAP_SLOW.slowplayMult > 1.0);
  assert.ok(TENDENCY_PRESETS.FAST_CAP.slowplayMult < 0.5);
  assert.ok(TENDENCY_PRESETS.LAG_AGGRO.bluffReachMult > 1.0);
});

test('River Reach Range Filtering: Street pruning & Slowplay (No-Cap vs Cap) behavior', () => {
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const hero = ['Kd', 'Qd'];
  const preflopRange = ['KK', '99', '88', 'AKs', 'KQs', 'AsJs', 'QsJs', '76s', '32o'];

  // Complete air without backdoor (32o) must be pruned out on river reach
  const gtoReach = filterRiverReachRange(preflopRange, board, hero, 'GTO_EQ');
  assert.equal(gtoReach.some((h) => h.code.startsWith('32')), false);
  assert.ok(gtoReach.length > 0 && gtoReach.length < preflopRange.length * 12);

  // TRAP_SLOW retains higher nut weight than FAST_CAP on passive lines
  const trapReach = filterRiverReachRange(preflopRange, board, hero, 'TRAP_SLOW');
  const capReach = filterRiverReachRange(preflopRange, board, hero, 'FAST_CAP');
  const trapNutWeight = trapReach.filter((x) => x.tier === 1).reduce((s, x) => s + x.weight, 0);
  const capNutWeight = capReach.filter((x) => x.tier === 1).reduce((s, x) => s + x.weight, 0);
  assert.ok(trapNutWeight > capNutWeight, `Expected trap(${trapNutWeight}) > cap(${capNutWeight})`);
});

test('Batch Generator: Produces valid 50-spot dataset with Wasm solver verification', async () => {
  const wasmPath = path.resolve('vendor/solver_bg.wasm');
  await initWasmSolver(fs.readFileSync(wasmPath));

  const rangesJson = JSON.parse(fs.readFileSync(path.resolve('src/data/ranges_9max.json'), 'utf8'));
  const batches = generateRiverSpotBatch({
    count: 14,
    rangesData: rangesJson,
    presetKey: 'GTO_EQ',
    seed: 42
  });

  const allSpots = Object.values(batches).flat();
  assert.equal(allSpots.length, 14);

  for (const [tex, list] of Object.entries(batches)) {
    const validated = parseAndValidateSpots(list, tex);
    assert.equal(validated.length, 2);
    for (const s of validated) {
      assert.equal(s.board.length, 5);
      assert.equal(s.hero.length, 2);
      assert.equal(new Set([...s.board, ...s.hero]).size, 7);
      assert.ok(s.villainRange.length > 0);
      assert.ok(['FOLD', 'CALL', 'RAISE_2.2X', 'RAISE_3.0X', 'RAISE_ALLIN'].includes(s.solvedAction));
    }
  }
});

