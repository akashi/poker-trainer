import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyBoardTexture, generateSpotByFilter } from '../src/core/spot_generator.mjs';
import { MATCHUP_DEFS, getMatchupRanges } from '../src/data/preflop_tables.mjs';

test('Board Classifier: Exhaustive boundary & priority checks across all 7 textures', () => {
  // TEX_01: Dry Rainbow (no pair, no 3-flush, no 3-straight, no missed wet draw, no river A/K shift)
  assert.equal(classifyBoardTexture(['Ks', '8d', '4c', '2h', '9s']), 'TEX_01');
  assert.equal(classifyBoardTexture(['Qd', '7c', '3s', '2h', '9d']), 'TEX_01');

  // TEX_02: Flush completed only (no straight, no pair)
  assert.equal(classifyBoardTexture(['Ks', '9s', '4s', '2d', '7c']), 'TEX_02');
  assert.equal(classifyBoardTexture(['Ad', '8d', '3d', 'Jh', '5c']), 'TEX_02');

  // TEX_03: Straight completed only (including A-2-3 wheel window, no 3-flush, no pair)
  assert.equal(classifyBoardTexture(['Js', 'Td', '6c', '2h', '8s']), 'TEX_03');
  assert.equal(classifyBoardTexture(['As', '3d', '2c', '9h', 'Kd']), 'TEX_03');

  // TEX_04: Paired board (takes top priority over flush/straight windows)
  assert.equal(classifyBoardTexture(['Qs', 'Qd', '5c', '2h', '9s']), 'TEX_04');
  assert.equal(classifyBoardTexture(['Js', 'Js', 'Ts', '8s', '2d']), 'TEX_04');

  // TEX_05: Missed draws (Turn FD + Straight window bricked even when River is A or K)
  assert.equal(classifyBoardTexture(['Jh', 'Th', '6c', '2d', 'As']), 'TEX_05');
  assert.equal(classifyBoardTexture(['9s', '8s', '4d', '2c', 'Kh']), 'TEX_05');

  // TEX_06: River overcard shift (low/mid dry turn <= J -> A or K river)
  assert.equal(classifyBoardTexture(['9d', '5c', '3s', '2h', 'Ah']), 'TEX_06');
  assert.equal(classifyBoardTexture(['Jd', '7c', '3s', '2h', 'Kc']), 'TEX_06');

  // TEX_07: Super-Wet (Flush completed AND Straight completed simultaneously)
  assert.equal(classifyBoardTexture(['Js', 'Ts', '8s', '2d', '4c']), 'TEX_07');
  assert.equal(classifyBoardTexture(['9h', '8h', '6h', '2c', 'Kd']), 'TEX_07');
});

test('Regression-01: All 49 (7 Matchups x 7 Textures) strictly honor selected filter without fallback', () => {
  const matchupKeys = Object.keys(MATCHUP_DEFS);
  const textures = ['TEX_01', 'TEX_02', 'TEX_03', 'TEX_04', 'TEX_05', 'TEX_06', 'TEX_07'];

  for (const mKey of matchupKeys) {
    const mDef = getMatchupRanges(mKey);
    for (const tex of textures) {
      const spot = generateSpotByFilter(mKey, tex);
      assert.equal(spot.matchupKey, mKey, `Matchup drifted from ${mKey} to ${spot.matchupKey}`);
      assert.equal(spot.villainPos, mDef.villainPos, `VillainPos mismatch for ${mKey}`);
      assert.equal(spot.heroPos, mDef.heroPos, `HeroPos mismatch for ${mKey}`);
      assert.equal(spot.texture, tex, `Texture drifted from ${tex} to ${spot.texture}`);
      assert.equal(classifyBoardTexture(spot.board), tex, `Board ${spot.board} does not match ${tex}`);
    }
  }
});

test('Regression-02: Consecutive 20 generations produce 20 distinct boards', () => {
  let prevBoard = '';
  for (let i = 0; i < 20; i++) {
    const spot = generateSpotByFilter('BTN_VS_BB', 'TEX_01', prevBoard);
    const curBoard = spot.board.join(',');
    assert.notEqual(curBoard, prevBoard, `Duplicate consecutive board at step ${i}: ${curBoard}`);
    prevBoard = curBoard;
  }
});
