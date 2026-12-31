import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { SEATS_9MAX } from '../src/data/preflop_tables.mjs';
import {
  TEXTURE_FILES,
  parseAndValidateSpots,
  selectStorySpot
} from '../src/data/spot_loader.mjs';
import { evaluateThreeWayActions } from '../src/core/tier_solver.mjs';
import { THEORY_REFS } from '../src/data/theory_refs.mjs';

test('Data-Injection Loader: Validates ~50 initial spots across all 7 texture JSON files', () => {
  const keys = Object.keys(TEXTURE_FILES);
  assert.deepEqual(keys, ['TEX_01', 'TEX_02', 'TEX_03', 'TEX_04', 'TEX_05', 'TEX_06', 'TEX_07']);

  let totalSpots = 0;
  for (const tex of keys) {
    const filePath = path.resolve(TEXTURE_FILES[tex]);
    assert.equal(fs.existsSync(filePath), true, `Missing spot JSON file: ${filePath}`);
    const rawJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const validated = parseAndValidateSpots(rawJson, tex);
    assert.ok(validated.length >= 7, `${tex} must have at least 7 spots, got ${validated.length}`);
    totalSpots += validated.length;

    for (const s of validated) {
      assert.equal(s.board.length, 5);
      assert.equal(s.hero.length, 2);
      assert.equal(new Set([...s.board, ...s.hero]).size, 7);
      assert.ok(SEATS_9MAX.includes(s.villainPos));
      assert.ok(SEATS_9MAX.includes(s.heroPos));
      assert.notEqual(s.villainPos, s.heroPos);
      assert.ok(s.potType === 'SRP' || s.potType === '3BP');
      assert.ok(Array.isArray(s.streetHistory) && s.streetHistory.length >= 3);
      assert.ok(s.playersLeft >= 2 && s.avgBb > 0);
    }
  }
  assert.ok(totalSpots >= 49, `Expected >= 49 initial spots, got ${totalSpots}`);
});

test('External Data Extension Compatibility: Accepts arbitrary injected spot arrays without code change', () => {
  const customBatch = [
    {
      id: 'CUSTOM_EXT_01',
      texture: 'TEX_01',
      potType: '3BP',
      villainPos: 'BTN',
      heroPos: 'BB',
      villainBb: 42.5,
      heroBb: 38.0,
      playersLeft: 380,
      avgBb: 28.5,
      potBb: 18.0,
      betRatio: 0.75,
      board: ['As', '9d', '4c', '2h', '7s'],
      hero: ['Ad', 'Jc'],
      streetHistory: ['Preflop: BTN 2.2bb -> BB 3Bet 8.5bb -> Call', 'Flop: BB B33 -> BTN Call', 'Turn: Check -> Check'],
      fearTarget: 'BB側にAA/KK/99/44全残存(ノーキャップ)',
      villainRange: ['AA', '99', '44', 'KsQs', 'KsJs', 'QsJs', '8h7h', '6h5h']
    }
  ];
  const loaded = parseAndValidateSpots(customBatch, 'TEX_01');
  const picked = selectStorySpot(loaded, { heroPos: 'BB', excludeId: '' });
  assert.equal(picked.id, 'CUSTOM_EXT_01');
  assert.equal(picked.heroPos, 'BB');
});

test('Performance Guarantee: Spot generation < 15ms and 3-way EV evaluation < 5ms', () => {
  const allSpots = [];
  for (const tex of Object.keys(TEXTURE_FILES)) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(TEXTURE_FILES[tex]), 'utf8'));
    allSpots.push(...parseAndValidateSpots(raw, tex));
  }

  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    const spot = selectStorySpot(allSpots, { heroPos: 'ALL', villainPos: 'RANDOM' });
    const genMs = performance.now() - t0;
    assert.ok(genMs < 15, `Spot generation exceeded 15ms: ${genMs.toFixed(2)}ms`);

    const t1 = performance.now();
    const res = evaluateThreeWayActions({
      board: spot.board,
      hero: spot.hero,
      baseVillainRange: spot.villainRange,
      betRatio: spot.betRatio,
      potBb: spot.potBb,
      effStackBb: Math.min(spot.heroBb, spot.villainBb),
      profileKey: 'GTO_EQ'
    });
    const evalMs = performance.now() - t1;
    assert.ok(evalMs < 5, `3-way evaluation exceeded 5ms: ${evalMs.toFixed(2)}ms`);
    assert.ok(['FOLD', 'CALL', 'RAISE_2.2X', 'RAISE_3.0X', 'RAISE_ALLIN'].includes(res.bestAction));
  }
});

test('Theory Evidence Dictionary: Complete mathematical & GTO citations stored locally', () => {
  assert.ok(Array.isArray(THEORY_REFS) && THEORY_REFS.length >= 4);
  for (const ref of THEORY_REFS) {
    assert.ok(typeof ref.id === 'string' && ref.id.length > 0);
    assert.ok(typeof ref.title === 'string' && ref.title.length > 0);
    assert.ok(typeof ref.formula === 'string' && ref.formula.length > 0);
    assert.ok(typeof ref.summary === 'string' && ref.summary.length > 0);
    assert.ok(typeof ref.sourceName === 'string' && ref.sourceName.length > 0);
    assert.ok(typeof ref.url === 'string' && ref.url.startsWith('https://'));
  }
});
