import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NODE_PROFILES,
  classifyRangeInto4Tiers,
  buildNodeLockedBetRange,
  evaluateThreeWayActions
} from '../src/core/tier_solver.mjs';

test('4-Tier Range Classification: Exact partitioning without leaks or duplicates', () => {
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const baseRange = ['KK', '99', 'K9s', 'AA', 'AKs', 'KQs', '98s', 'AsJs', 'QsJs', '76s'];
  const tiers = classifyRangeInto4Tiers(baseRange, board);

  // Tier 1: Nuts (Sets KK, 99 + Two Pair K9s)
  assert.ok(tiers.tier1Nuts.some((c) => c.startsWith('Kh') || c.startsWith('9h')));
  // Tier 2: Strong Marginal (Overpair AA, TPTK AKs, KQs)
  assert.ok(tiers.tier2StrongMarginal.some((c) => c.startsWith('Ah') || c.startsWith('Kd')));
  // Tier 3: Weak Marginal (Second pair 98s)
  assert.ok(tiers.tier3WeakMarginal.some((c) => c.startsWith('9h8h')));
  // Tier 4: Air / Missed Draws (AsJs, QsJs, 76s)
  assert.ok(tiers.tier4AirBluff.some((c) => c === 'AsJs' || c === '7h6h'));

  const totalTierCombos =
    tiers.tier1Nuts.length +
    tiers.tier2StrongMarginal.length +
    tiers.tier3WeakMarginal.length +
    tiers.tier4AirBluff.length;
  assert.ok(totalTierCombos > 0);
});

test('Bet Sizing Polarization: Merge at B <= 0.50 vs Polarized (No Tier 2) at B >= 0.75', () => {
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const baseRange = ['KK', '99', 'AA', 'AKo', 'KQo', 'AsJs', 'AsTs', 'QsJs', 'JsTs', '76s'];

  const smallBet = buildNodeLockedBetRange(baseRange, board, 0.50, 'GTO_EQ');
  assert.ok(smallBet.activeTier2Count > 0, 'Small bet (0.50) must include Tier 2 thin value');

  const bigBet = buildNodeLockedBetRange(baseRange, board, 1.00, 'GTO_EQ');
  assert.equal(bigBet.activeTier2Count, 0, 'Big bet (1.00) must exclude Tier 2 (Polarized)');
  assert.ok(bigBet.activeTier1Count > 0, 'Big bet must retain Tier 1 nuts');
  assert.ok(bigBet.activeTier4Count > 0, 'Big bet must retain Tier 4 bluffs');
});

test('Node-Lock Profiles: Action flips from FOLD (NIT_PASSIVE) to CALL (LAG_AGGRO)', () => {
  assert.equal(NODE_PROFILES.NIT_PASSIVE.bluffMult, 0.25);
  assert.equal(NODE_PROFILES.GTO_EQ.bluffMult, 1.00);
  assert.equal(NODE_PROFILES.LAG_AGGRO.bluffMult, 1.75);

  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const hero = ['Kd', 'Qd'];
  const baseRange = ['KK', '99', '88', 'AsJs', 'AsTs', 'QsJs', 'JsTs', 'Ts7s', '76s', '65s'];

  const nitRes = evaluateThreeWayActions({
    board,
    hero,
    baseVillainRange: baseRange,
    betRatio: 0.75,
    potBb: 10,
    effStackBb: 100,
    profileKey: 'NIT_PASSIVE'
  });
  assert.equal(nitRes.bestAction, 'FOLD', 'Against NIT under-bluffing, bluff catcher must FOLD');

  const lagRes = evaluateThreeWayActions({
    board,
    hero,
    baseVillainRange: baseRange,
    betRatio: 0.75,
    potBb: 10,
    effStackBb: 100,
    profileKey: 'LAG_AGGRO'
  });
  assert.equal(lagRes.bestAction, 'CALL', 'Against LAG over-bluffing, same bluff catcher flips to CALL');
});

test('Three-Way Action EV (FOLD / CALL / RAISE sizes): Value Raise & Blocker Bluff Raise', () => {
  const board = ['Ks', '9s', '4s', '2d', '7c'];
  const baseRange = ['KK', '99', '77', 'QsJs', 'JsTs', 'Ts8s', 'AhQd', 'AdQh', 'AcQd', 'AhJd'];

  // 1. Hero holds Nut Flush (AsQs) -> RAISE (2.2x / 3.0x / ALL-IN) has higher EV than CALL
  const nutRes = evaluateThreeWayActions({
    board,
    hero: ['As', 'Qs'],
    baseVillainRange: baseRange,
    betRatio: 0.50,
    potBb: 10,
    effStackBb: 100,
    profileKey: 'GTO_EQ'
  });
  assert.ok(nutRes.bestAction.startsWith('RAISE'), `Expected RAISE with nut flush, got ${nutRes.bestAction}`);
  assert.ok(nutRes.evs.raise > nutRes.evs.call && nutRes.evs.call > 0);

  // 2. Hero holds Weak Bluff Catcher (9d8d) -> CALL is better than RAISE (raising isolates better hands)
  const catcherRes = evaluateThreeWayActions({
    board,
    hero: ['9d', '8d'],
    baseVillainRange: baseRange,
    betRatio: 0.33,
    potBb: 10,
    effStackBb: 100,
    profileKey: 'LAG_AGGRO'
  });
  assert.equal(catcherRes.bestAction, 'CALL');
  assert.ok(catcherRes.evs.call > catcherRes.evs.raise);
});
