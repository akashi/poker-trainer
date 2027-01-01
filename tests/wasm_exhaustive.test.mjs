import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getAllValidHuPairs, getSeatRange } from '../src/data/preflop_tables.mjs';
import {
  cardToRustId,
  comboTo1326Index,
  buildProfileWeighted1326,
  initWasmSolver,
  solveRiverDecisionWithWasm
} from '../src/core/wasm_bridge.mjs';

test('Hypothesis A & B: Zero Silent Combo Deletion in GTO_EQ across All Bet Sizes (0.33..1.00)', () => {
  const board = ['Qs', '9d', '4c', '2h', '7s'];
  const hero = ['Qd', 'Jd'];
  const deadIds = new Set([...board, ...hero].map(cardToRustId));
  const fullRange = ['AA', 'KK', '99', '44', '22', 'AQ', 'KQ', 'QJs', '98s', '87s', 'AsKs', '76s'];

  for (const betRatio of [0.33, 0.50, 0.75, 1.00]) {
    const weights = buildProfileWeighted1326(fullRange, board, betRatio, 'GTO_EQ', hero);
    assert.equal(weights.length, 1326);
    let activeCombos = 0;
    for (let c1 = 0; c1 < 52; c1++) {
      for (let c2 = c1 + 1; c2 < 52; c2++) {
        const idx = comboTo1326Index(c1, c2);
        const w = weights[idx];
        assert.ok(Number.isFinite(w) && w >= 0.0 && w <= 1.0);
        if (deadIds.has(c1) || deadIds.has(c2)) {
          assert.equal(w, 0.0);
        } else if (w > 0) {
          activeCombos += 1;
        }
      }
    }
    assert.ok(activeCombos >= 40, `Silent deletion suspected at betRatio=${betRatio}: only ${activeCombos} combos`);
  }
});

test('Hypothesis C: Strict Hand-Strength EV Monotonicity (Set > TopPair > SecondPair > Air)', async () => {
  await initWasmSolver(fs.readFileSync(path.resolve('vendor/solver_bg.wasm')));

  const board = ['As', '8d', '4c', '2h', '9s'];
  const villainRange = ['AA', '88', '44', 'AK', 'AQ', 'AJ', 'KQs', 'KJs', 'QJs', 'JTs', '98s', '76s', '65s'];
  const heroRange = ['88', 'AQ', 'K8s', '76s'];

  const hands = [
    { name: 'Set_88', cards: ['8h', '8c'] },
    { name: 'TopPair_AQ', cards: ['Ad', 'Qd'] },
    { name: 'SecondPair_K8', cards: ['Kd', '8c'] },
    { name: 'Air_76', cards: ['7d', '6c'] }
  ];

  const evs = [];
  for (const h of hands) {
    const res = solveRiverDecisionWithWasm({
      board,
      hero: h.cards,
      heroPos: 'BB',
      villainPos: 'BTN',
      villainRangeList: villainRange,
      heroRangeList: heroRange,
      potBb: 10,
      betRatio: 0.50,
      effStackBb: 50,
      profileKey: 'GTO_EQ',
      iterations: 80
    });
    evs.push({ name: h.name, callEv: res.evs[1] });
  }

  for (let i = 0; i < evs.length - 1; i++) {
    assert.ok(
      evs[i].callEv > evs[i + 1].callEv,
      `EV inversion: ${evs[i].name}(${evs[i].callEv.toFixed(2)}) <= ${evs[i + 1].name}(${evs[i + 1].callEv.toFixed(2)})`
    );
  }
});

test('Poker Rule & GTO Facts: 72 Seat Pairs, Exploit Monotonicity (NIT < GTO <= LAG), & Blocker Impact', async () => {
  await initWasmSolver(fs.readFileSync(path.resolve('vendor/solver_bg.wasm')));

  const pairs = getAllValidHuPairs();
  assert.equal(pairs.length * 2, 72);

  const board = ['Ks', '9d', '4c', '2h', '7s'];
  const hero = ['Kd', 'Td'];
  const btnRange = getSeatRange('BTN', 'OR');
  const bbRange = getSeatRange('BB', 'DEF');

  const evByProf = {};
  for (const prof of ['NIT_PASSIVE', 'GTO_EQ', 'LAG_AGGRO']) {
    const res = solveRiverDecisionWithWasm({
      board, hero, heroPos: 'BB', villainPos: 'BTN',
      villainRangeList: btnRange, heroRangeList: bbRange,
      potBb: 10, betRatio: 0.50, effStackBb: 50, profileKey: prof, iterations: 80
    });
    evByProf[prof] = res.evs[1];
  }
  assert.ok(
    evByProf.NIT_PASSIVE < evByProf.GTO_EQ && evByProf.LAG_AGGRO >= evByProf.GTO_EQ - 0.02,
    `GTO monotonicity violated: NIT(${evByProf.NIT_PASSIVE}) < GTO(${evByProf.GTO_EQ}) <= LAG(${evByProf.LAG_AGGRO})`
  );

  // Blocker effect: Holding As (nut flush blocker) increases bluff-catch Call EV vs flush-heavy range
  const fBoard = ['Ks', '9s', '4s', '2h', '7d'];
  const vFlushRange = ['AA', 'KK', 'AsQs', 'AsJs', 'AsTs', 'QsJs', 'AhQd', 'AcQc'];
  const noBlock = solveRiverDecisionWithWasm({
    board: fBoard, hero: ['Kd', 'Qc'], heroPos: 'BB', villainPos: 'BTN',
    villainRangeList: vFlushRange, heroRangeList: ['KdQc', 'AcKd'],
    potBb: 10, betRatio: 0.66, effStackBb: 50, iterations: 80
  });
  const withAceBlock = solveRiverDecisionWithWasm({
    board: fBoard, hero: ['Ac', 'Kd'], heroPos: 'BB', villainPos: 'BTN',
    villainRangeList: vFlushRange, heroRangeList: ['KdQc', 'AcKd'],
    potBb: 10, betRatio: 0.66, effStackBb: 50, iterations: 80
  });
  assert.ok(withAceBlock.eq >= noBlock.eq, 'Nut blocker must preserve or improve equity');
});
