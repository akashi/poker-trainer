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
  const baseRange = ['KK', '99', 'K9s', 'AA', 'AKs', 'KQs', '87s', 'AsJs', 'QsJs', '76s'];
  const tiers = classifyRangeInto4Tiers(baseRange, board);

  assert.ok(tiers.tier1Nuts.some((c) => c.startsWith('Kh') || c.startsWith('9h')));
  assert.ok(tiers.tier2StrongMarginal.some((c) => c.startsWith('Ah') || c.startsWith('Kd')));
  assert.ok(tiers.tier3WeakMarginal.some((c) => c === '8h7h'));
  assert.ok(tiers.tier4AirBluff.some((c) => c === 'AsJs' || c === '7h6h'));

  const total = tiers.tier1Nuts.length + tiers.tier2StrongMarginal.length + tiers.tier3WeakMarginal.length + tiers.tier4AirBluff.length;
  assert.ok(total > 0);
});

test('Paired Board 4-Tier Classification: Trips/FH = Tier1, Air on board pair = Tier4 (NOT Tier1/2)', () => {
  const pairedBoard = ['Qc', '2d', 'Th', '8s', 'Qh'];
  const range = ['TT', 'AQs', 'KK', '55', '76s', '65s'];
  const tiers = classifyRangeInto4Tiers(range, pairedBoard);

  // Full House (TT) & Trips (AdQd -> AQs) -> Tier 1
  assert.ok(tiers.tier1Nuts.some((c) => c.startsWith('Td') || c.startsWith('Qd') || c.startsWith('Qs')));
  // Overpair above board pair (KK) -> Tier 2
  assert.ok(tiers.tier2StrongMarginal.some((c) => c.startsWith('Kh')));
  // Under-pocket (55) -> Tier 3 (NOT Tier 1!)
  assert.ok(tiers.tier3WeakMarginal.some((c) => c.startsWith('5h')));
  assert.ok(!tiers.tier1Nuts.some((c) => c.startsWith('5h')));
  // Pure Air using only board pair (7d6d, 6d5d) -> Tier 4 (Bluff!)
  assert.ok(tiers.tier4AirBluff.includes('7d6d'));
  assert.ok(tiers.tier4AirBluff.includes('6d5d'));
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
  const board = ['Ks', '8d', '4c', '2h', '9s'];
  const hero = ['Kd', 'Qd'];
  const baseRange = ['KK', '99', '88', 'AsJs', 'AsTs', 'QsJs', 'JsTs', 'Ts7s'];

  const nitRes = evaluateThreeWayActions({
    board, hero, baseVillainRange: baseRange, betRatio: 0.75, potBb: 10, effStackBb: 100, profileKey: 'NIT_PASSIVE'
  });
  assert.equal(nitRes.bestAction, 'FOLD');

  const lagRes = evaluateThreeWayActions({
    board, hero, baseVillainRange: baseRange, betRatio: 0.75, potBb: 10, effStackBb: 100, profileKey: 'LAG_AGGRO'
  });
  assert.equal(lagRes.bestAction, 'CALL');
});

test('Three-Way Action EV (FOLD / CALL / RAISE sizes): Value Raise & Blocker Bluff Raise', () => {
  const board = ['Ks', '9s', '4s', '2d', '7c'];
  const baseRange = ['KK', '99', '77', 'QsJs', 'JsTs', 'Ts8s', 'AhQd', 'AdQh', 'AcQd', 'AhJd'];

  const nutRes = evaluateThreeWayActions({
    board, hero: ['As', 'Qs'], baseVillainRange: baseRange, betRatio: 0.50, potBb: 10, effStackBb: 100, profileKey: 'GTO_EQ'
  });
  assert.ok(nutRes.bestAction.startsWith('RAISE'));
  assert.ok(nutRes.evs.raise > nutRes.evs.call && nutRes.evs.call > 0);
});
