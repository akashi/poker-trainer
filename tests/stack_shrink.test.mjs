import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadRangesDir,
  getSeatStrategyMap,
  extractPotReachWeights
} from '../src/data/preflop_tables.mjs';
import { adjustStrategyByEffStack } from '../src/core/stack_range_adjuster.mjs';
import { evaluateThreeWayActions } from '../src/core/tier_solver.mjs';

await loadRangesDir('./src/data/ranges');

function totalActiveWeight(stratMap) {
  let sum = 0;
  for (const [hand, st] of stratMap.entries()) {
    const combos = hand.length === 2 ? 6 : (hand[2] === 's' ? 4 : 12);
    sum += combos * (st.call + st.raise + st.jam);
  }
  return sum;
}

test('GTO Wizard 9-Max UTG 100BB基準: UTGオープン参加重みが現実的なタイト基準(130-185コンボ)に収まる', () => {
  const utg100 = getSeatStrategyMap('UTG', 'OR', 100);
  const utg25 = getSeatStrategyMap('UTG', 'OR', 25);

  const w100 = totalActiveWeight(utg100);
  const w25 = totalActiveWeight(utg25);

  assert.ok(w100 >= 130 && w100 <= 185, `UTG 100BB effective combos must be 130..185, got ${w100}`);
  assert.ok(w25 >= 90 && w25 <= 145, `UTG 25BB effective combos must be 90..145, got ${w25}`);
  for (const lowPair of ['22', '33', '44', '55']) {
    assert.equal(utg25.get(lowPair) || null, null, `UTG 25BB OR must exclude ${lowPair}`);
  }
});

test('有効スタック境界値 (100BB -> 45BB -> 25BB) で参加コンボ重みが単調減少する', () => {
  const baseBtnDef = getSeatStrategyMap('BTN', 'DEF', 100);
  const deep = adjustStrategyByEffStack(baseBtnDef, { effStackBb: 75, mode: 'DEF' });
  const mid = adjustStrategyByEffStack(baseBtnDef, { effStackBb: 45, mode: 'DEF' });
  const short = adjustStrategyByEffStack(baseBtnDef, { effStackBb: 25, mode: 'DEF' });

  const wDeep = totalActiveWeight(deep);
  const wMid = totalActiveWeight(mid);
  const wShort = totalActiveWeight(short);

  assert.ok(wDeep > wMid, `Deep (${wDeep}) must exceed Mid (${wMid})`);
  assert.ok(wMid > wShort, `Mid (${wMid}) must exceed Short (${wShort})`);
});

test('ローポケット(22)と低位SC(76s)はミドルで減衰し、ショート(25BB)で完全除外される', () => {
  const baseDef = getSeatStrategyMap('BTN', 'DEF', 100);
  const deep = adjustStrategyByEffStack(baseDef, { effStackBb: 80, mode: 'DEF' });
  const mid = adjustStrategyByEffStack(baseDef, { effStackBb: 45, mode: 'DEF' });
  const short = adjustStrategyByEffStack(baseDef, { effStackBb: 25, mode: 'DEF' });

  assert.ok(deep.get('22').call > 0.8);
  assert.ok(mid.get('22').call < deep.get('22').call && mid.get('22').call > 0);
  assert.equal(short.get('22')?.call || 0, 0, '22 call must be 0 under 35BB');

  assert.ok(deep.get('76s').call > 0.8);
  assert.ok(mid.get('76s').call < deep.get('76s').call && mid.get('76s').call > 0);
  assert.equal(short.get('76s') || null, null, '76s must be removed under 35BB');
});

test('ナッツブロッカー(A5s)とプレミアム(AKs)はショートスタックでも保護される', () => {
  const baseOr = getSeatStrategyMap('CO', 'OR', 100);
  const shortOr = adjustStrategyByEffStack(baseOr, { effStackBb: 22, mode: 'OR' });

  assert.equal(shortOr.get('A5s').raise, baseOr.get('A5s').raise);
  assert.equal(shortOr.get('AKs').raise, baseOr.get('AKs').raise);
});

test('トラップコール(AA/KK)およびSBリンプ戦略はショートスタックでも保護される', () => {
  const baseBbDef = getSeatStrategyMap('BB', 'DEF', 100);
  const shortBbDef = adjustStrategyByEffStack(baseBbDef, { effStackBb: 22, mode: 'DEF' });
  assert.ok(shortBbDef.get('AA').call >= 0.15, 'AA trap call must remain >= 0.15');
  assert.ok(shortBbDef.get('KK').call >= 0.15, 'KK trap call must remain >= 0.15');

  const baseSbOr = getSeatStrategyMap('SB', 'OR', 100);
  const shortSbOr = adjustStrategyByEffStack(baseSbOr, { effStackBb: 22, mode: 'OR' });
  assert.ok(shortSbOr.get('AA').call > 0, 'SB limp trap with AA must be preserved');
  assert.ok(shortSbOr.get('KTs').call > 0, 'SB limp with KTs must be preserved');
});

test('全ハンドで確率保存則 (call + raise + jam + fold === 1.0) を満たしリバー評価へ直結する', () => {
  const adjusted = getSeatStrategyMap('BTN', 'DEF', 25);
  for (const [hand, st] of adjusted.entries()) {
    const sum = Number((st.call + st.raise + st.jam + st.fold).toFixed(6));
    assert.equal(sum, 1.0, `Probability sum must be 1.0 for ${hand}, got ${sum}`);
  }

  const deepReach = extractPotReachWeights(getSeatStrategyMap('BTN', 'DEF', 80), 'SRP', 'CALLER');
  const shortReach = extractPotReachWeights(adjusted, 'SRP', 'CALLER');
  assert.ok(!shortReach.has('55') && deepReach.has('55'));

  const resShort = evaluateThreeWayActions({
    board: ['5s', 'Kd', '2c', '9h', '3d'],
    hero: ['Ah', 'Kh'],
    baseVillainRange: [...shortReach.keys()],
    betRatio: 0.75,
    potBb: 10,
    effStackBb: 25
  });
  assert.ok(resShort.eq > 0.70, 'Top pair top kicker must have high EQ when low sets are shrunk out');
});
