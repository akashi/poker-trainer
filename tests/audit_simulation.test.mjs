import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { HAND_RANK } from '../src/defs/cards_def.mjs';
import { MATCHUP_DEFS, getMatchupRanges } from '../src/data/preflop_tables.mjs';
import { evaluateSevenCards } from '../src/core/hand_eval.mjs';
import { expandHandCombos, expandRangeCombos } from '../src/core/combinatorics.mjs';
import { evaluateSpot } from '../src/core/equity_calc.mjs';
import { buildQualityGatedVillainRange, generateSpotByFilter } from '../src/core/spot_generator.mjs';
import {
  initWasmSolver,
  solveWithWasm,
  getHeroComboVerdict
} from '../src/core/wasm_bridge.mjs';

test('Regression-03 & 04: Overbet AA/AK completeness & BB_VS_BTN loop stall check', () => {
  const utgRange = getMatchupRanges('UTG_VS_BTN').villainRange;
  const board = ['Ts', 'Ks', '2d', '8c', '3c'];
  const vRange = buildQualityGatedVillainRange(utgRange, board, 'TEX_01', 1.25, Math.random);
  const dead = [...board, '6d', '8s'];
  const actualCombos = new Set(expandRangeCombos(vRange, dead).flatMap((e) => e.combos.map((c) => c.join(''))));

  for (const c2 of expandHandCombos('AA', dead)) assert.equal(actualCombos.has(c2.join('')), true);
  for (const c2 of expandHandCombos('AK', dead)) assert.equal(actualCombos.has(c2.join('')), true);

  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const spot = generateSpotByFilter('BB_VS_BTN', 'TEX_01');
    const elapsed = performance.now() - t0;
    assert.ok(elapsed < 150, `Stall on BB_VS_BTN TEX_01: ${elapsed.toFixed(1)}ms`);
  }
});

test('Audit-All: Exhaustive 245-Pattern Matrix (7 Matchups x 7 Textures x 5 Bet Sizes)', () => {
  const matchups = Object.keys(MATCHUP_DEFS);
  const textures = ['TEX_01', 'TEX_02', 'TEX_03', 'TEX_04', 'TEX_05', 'TEX_06', 'TEX_07'];
  const betSizes = [0.33, 0.50, 0.75, 1.00, 1.25];

  for (const tex of textures) {
    let texCall = 0;
    let texFold = 0;

    for (const mKey of matchups) {
      const mDef = getMatchupRanges(mKey);
      const validHero = new Set(mDef.heroRange.flatMap((h) => expandHandCombos(h, []).map((c) => c.join(''))));
      const validVillain = new Set(mDef.villainRange.flatMap((h) => expandHandCombos(h, []).map((c) => c.join(''))));

      for (const betRatio of betSizes) {
        const spot = generateSpotByFilter(mKey, tex, '', Math.random, betRatio);
        assert.equal(spot.betRatio, betRatio);
        assert.equal(new Set([...spot.board, ...spot.hero]).size, 7, `${mKey} ${tex}: Duplicate card`);
        assert.equal(validHero.has(spot.hero.join('')), true, `${mKey} ${tex}: Hero outside heroRange`);

        const heroRank = evaluateSevenCards([...spot.hero, ...spot.board]).rank;
        assert.ok(heroRank >= HAND_RANK.ONE_PAIR, `${mKey} ${tex}: Hero is High Card`);

        const dead7 = [...spot.board, ...spot.hero];
        const actualV = new Set(expandRangeCombos(spot.villainRange, dead7).flatMap((e) => e.combos.map((c) => c.join(''))));
        for (const r of new Set(spot.board.map((c) => c[0]))) {
          const pair = r + r;
          if (mDef.villainRange.includes(pair)) {
            for (const c2 of expandHandCombos(pair, dead7)) {
              assert.equal(actualV.has(c2.join('')), true, `${mKey} ${tex}: Missing No-Cap set ${pair}`);
            }
          }
        }

        for (const vToken of spot.villainRange) {
          for (const c2 of expandHandCombos(vToken, [])) {
            assert.equal(validVillain.has(c2.join('')), true, `${mKey} ${tex}: Villain outside range`);
          }
        }

        const res = evaluateSpot(spot);
        assert.ok(res.loseCombos > 0 && res.winCombos >= 3, `${mKey} ${tex}: L=${res.loseCombos}, W=${res.winCombos}`);
        if (res.action === 'CALL') texCall++;
        else texFold++;
      }
    }

    assert.ok(texCall >= 5, `Bias on ${tex}: CALL=${texCall}/35`);
    assert.ok(texFold >= 8, `Bias on ${tex}: FOLD=${texFold}/35`);
  }
});

test('Audit-Wasm: 100% Agreement across all 7 Matchups and 7 Textures', async () => {
  const wasmPath = path.resolve('vendor/solver_engine_bg.wasm');
  await initWasmSolver(fs.readFileSync(wasmPath));

  const matchups = Object.keys(MATCHUP_DEFS);
  const textures = ['TEX_01', 'TEX_02', 'TEX_03', 'TEX_04', 'TEX_05', 'TEX_06', 'TEX_07'];
  for (let i = 0; i < 14; i++) {
    const spot = generateSpotByFilter(matchups[i % matchups.length], textures[i % textures.length]);
    const res = evaluateSpot(spot);
    const wResp = solveWithWasm({
      board: spot.board,
      pot: spot.potBb,
      toCall: spot.potBb * spot.betRatio,
      villainRangeList: spot.villainRange,
      iterations: 60
    });
    const verdict = getHeroComboVerdict(wResp, spot.hero);
    assert.ok(verdict !== null);
    assert.equal(verdict.action, res.action);
  }
});
