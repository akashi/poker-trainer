import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRiverVerdict } from '../src/core/verdict_analyzer.mjs';

test('Verdict Analyzer: Exhaustive Win/Lose/Tie Combo Conservation & Representative Hand Grouping', () => {
  const board = ['Qc', '2d', 'Th', '8s', 'Qh'];
  const hero = ['Ad', 'Qs'];
  const villainRange = ['TT', '88', 'KQs', 'QJs', 'JTs', '98s', '76s'];

  const analysis = analyzeRiverVerdict({
    board,
    hero,
    villainRange,
    potBb: 10,
    betRatio: 0.50,
    reqEq: 0.25,
    eq: 0.689,
    userAction: 'CALL',
    bestAction: 'CALL',
    actionList: [
      { action: 'FOLD', ev: 0, freq: 0 },
      { action: 'CALL', ev: 8.78, freq: 0.85 },
      { action: 'RAISE_2.2X', ev: 8.40, freq: 0.15 }
    ]
  });

  assert.equal(
    analysis.winCombos + analysis.loseCombos + analysis.tieCombos,
    analysis.totalCombos,
    'Win + Lose + Tie combos must equal total valid villain combos'
  );
  assert.ok(analysis.loseCombos >= 6, 'TT (3) + 88 (3) = 6 full house combos must beat AdQs');
  assert.ok(analysis.winCombos > 0, 'KQs, QJs, JTs, 98s, 76s must lose to AdQs');
  assert.ok(analysis.loseTopLabels.some((s) => s.startsWith('TT') || s.startsWith('88')));
  assert.ok(analysis.winTopLabels.some((s) => s.startsWith('KQ') || s.startsWith('JT') || s.startsWith('76s')));
  assert.equal(analysis.evLoss, 0);
  assert.equal(analysis.coachingSteps.length, 3);
});

test('Verdict Analyzer: EV Loss Calculation & Zero-Win Range Explanation', () => {
  const board = ['5h', 'Tc', '6d', '8s', '2c'];
  const hero = ['Js', '9s'];
  const villainRange = ['KK', 'TT', '99', 'AKs', 'AQs'];

  const analysis = analyzeRiverVerdict({
    board,
    hero,
    villainRange,
    potBb: 10,
    betRatio: 0.33,
    reqEq: 0.199,
    eq: 0.0,
    userAction: 'CALL',
    bestAction: 'FOLD',
    actionList: [
      { action: 'FOLD', ev: 0, freq: 1.0 },
      { action: 'CALL', ev: -3.30, freq: 0.0 }
    ]
  });

  assert.equal(analysis.winCombos, 0);
  assert.equal(analysis.loseCombos, analysis.totalCombos);
  assert.ok(Math.abs(analysis.evLoss - 3.30) < 1e-4, `Expected 3.30BB EV loss, got ${analysis.evLoss}`);
  assert.equal(analysis.coachingSteps.length, 3);
  assert.ok(analysis.coachingSteps[1].includes('0コンボ'));
});
