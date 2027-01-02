import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEATS_9MAX,
  loadRangesDir,
  getSeatStrategyMap
} from '../src/data/preflop_tables.mjs';

await loadRangesDir('./src/data/ranges');

function calcSeatComboStats(stratMap) {
  let callCombos = 0;
  let aggCombos = 0;
  for (const [hand, st] of stratMap.entries()) {
    const combos = hand.length === 2 ? 6 : (hand[2] === 's' ? 4 : 12);
    callCombos += combos * st.call;
    aggCombos += combos * (st.raise + st.jam);
  }
  const totalCombos = callCombos + aggCombos;
  return { callCombos, aggCombos, totalCombos, pct: (totalCombos / 1326) * 100 };
}

test('GTO Wizard 9-Max 100BB OR: 全席参加率が厳密に単調増加し適正レンジ幅に収まる', () => {
  const openSeats = ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN'];
  const stats = openSeats.map((s) => ({ seat: s, ...calcSeatComboStats(getSeatStrategyMap(s, 'OR', 100)) }));

  assert.ok(stats[0].pct >= 10.5 && stats[0].pct <= 13.0, `UTG OR pct out of range: ${stats[0].pct.toFixed(1)}%`);
  assert.ok(stats[6].pct >= 41.0 && stats[6].pct <= 46.5, `BTN OR pct out of range: ${stats[6].pct.toFixed(1)}%`);

  for (let i = 0; i < stats.length - 1; i++) {
    assert.ok(
      stats[i].totalCombos < stats[i + 1].totalCombos,
      `OR monotonicity violated: ${stats[i].seat}(${stats[i].totalCombos.toFixed(1)}) < ${stats[i + 1].seat}(${stats[i + 1].totalCombos.toFixed(1)})`
    );
  }

  const sbStats = calcSeatComboStats(getSeatStrategyMap('SB', 'OR', 100));
  assert.ok(sbStats.pct >= 36.0 && sbStats.pct <= 42.0, `SB OR pct out of range: ${sbStats.pct.toFixed(1)}%`);
  assert.ok(sbStats.callCombos > 30, 'SB OR must retain limp strategy');
});

test('GTO Wizard 9-Max 100BB DEF: 非BTN/非BBは3Bet-or-Fold主体(コール<=35%)でありBTN/BBのみ広いコールを持つ', () => {
  const threeBetOrFoldSeats = ['UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'SB'];
  for (const seat of threeBetOrFoldSeats) {
    const st = calcSeatComboStats(getSeatStrategyMap(seat, 'DEF', 100));
    const callShare = st.totalCombos > 0 ? st.callCombos / st.totalCombos : 0;
    assert.ok(
      callShare <= 0.35,
      `${seat} DEF must be 3Bet-or-Fold dominant (callShare <= 0.35), got ${(callShare * 100).toFixed(1)}%`
    );
  }

  const btnDef = calcSeatComboStats(getSeatStrategyMap('BTN', 'DEF', 100));
  const bbDef = calcSeatComboStats(getSeatStrategyMap('BB', 'DEF', 100));
  assert.ok(btnDef.pct >= 14.0 && btnDef.pct <= 20.0, `BTN DEF pct out of range: ${btnDef.pct.toFixed(1)}%`);
  assert.ok(btnDef.callCombos > btnDef.aggCombos, 'BTN DEF must have wide IP flat-call range');
  assert.ok(bbDef.pct >= 38.0 && bbDef.pct <= 48.0, `BB DEF pct out of range: ${bbDef.pct.toFixed(1)}%`);
  assert.ok(bbDef.callCombos > 350, 'BB DEF must defend wide with pot odds');
});
