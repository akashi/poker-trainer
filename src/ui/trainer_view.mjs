import { NODE_PROFILES } from '../core/tier_solver.mjs';
import { isHeroOop } from '../core/wasm_bridge.mjs';

const SUIT_ICON = { s: '&spades;', h: '&hearts;', d: '&diams;', c: '&clubs;' };
const ACT_NAME = {
  FOLD: 'FOLD',
  CALL: 'CALL',
  'RAISE_2.2X': 'RAISE 2.2x',
  'RAISE_3.0X': 'RAISE 3.0x',
  RAISE_ALLIN: 'ALL-IN'
};

export function renderCardsHtml(cards) {
  return cards.map((c) => {
    const isRed = c[1] === 'h' || c[1] === 'd';
    return `<span class="card ${isRed ? 'red' : 'black'}"><span class="card-rank">${c[0]}</span><span class="card-suit">${SUIT_ICON[c[1]]}</span></span>`;
  }).join('');
}

export function renderStatsBadge(totalAnswered, totalCorrect) {
  const rate = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  document.getElementById('stats-bar').textContent =
    `出題:${totalAnswered} | 正答:${rate}% (${totalCorrect}/${totalAnswered})`;
}

export function renderSpotView(spot, profileKey, rangeProfName) {
  const prof = NODE_PROFILES[profileKey] || NODE_PROFILES.GTO_EQ;
  const hOop = isHeroOop(spot.heroPos, spot.villainPos);
  const betBb = (spot.potBb * spot.betRatio).toFixed(1);
  const claim = spot.betRatio >= 0.75 ? 'ポラライズ主張(1層+4層)' : 'マージ主張(1+2+4層)';

  document.getElementById('tourney-info').textContent =
    `残り ${spot.playersLeft}人 | Avg ${spot.avgBb}BB | ${spot.potType} | レンジ:${rangeProfName}`;
  document.getElementById('villain-badge').textContent =
    `相手: ${spot.villainPos} [${hOop ? 'IP' : 'OOP'}] (${spot.villainBb}BB)`;
  document.getElementById('profile-badge').textContent = prof.label;
  document.getElementById('hero-badge').textContent =
    `自分(Hero): ${spot.heroPos} [${hOop ? 'OOP' : 'IP'}] (${spot.heroBb}BB)`;
  document.getElementById('board-cards').innerHTML = renderCardsHtml(spot.board);
  document.getElementById('hero-cards').innerHTML = renderCardsHtml(spot.hero);
  document.getElementById('bet-info').textContent =
    `相手ベット: ${Math.round(spot.betRatio * 100)}% (${betBb}BB / Pot ${spot.potBb}BB)`;

  document.getElementById('story-summary').textContent = `ストーリー & 恐怖対象 (${claim})`;
  document.getElementById('story-body').innerHTML = [
    ...spot.streetHistory.map((line) => `<div>・${line}</div>`),
    `<div style="color:#6ee7b7;margin-top:4px;"><strong>恐怖の対象:</strong> ${spot.fearTarget}</div>`
  ].join('');

  document.getElementById('raise-size-row').classList.add('hidden');
  document.getElementById('action-area').classList.remove('hidden');
  document.getElementById('result-area').classList.add('hidden');
}

function formatActionBreakdown(actionList) {
  if (!actionList || actionList.length === 0) return '';
  return actionList.map((item) => {
    const name = ACT_NAME[item.action] || item.action;
    const evStr = `${item.ev >= 0 ? '+' : ''}${item.ev.toFixed(2)}BB`;
    const freqStr = typeof item.freq === 'number' ? ` (${Math.round(item.freq * 100)}%)` : '';
    const style = item.isBest ? 'color:#fde047;font-weight:bold;' : 'color:#cbd5e1;';
    return `<span style="${style};margin-right:8px;">${name}: ${evStr}${freqStr}</span>`;
  }).join('');
}

export function renderVerdictView({ isCorrect, bestAction, reqEq, eq, evLabel, actionList, analysis, locked }) {
  const lossTag = analysis.evLoss === 0
    ? 'EV損失: 0.00BB [完璧]'
    : `EV損失: -${analysis.evLoss.toFixed(2)}BB`;
  const banner = document.getElementById('judge-banner');
  banner.textContent = `${isCorrect ? 'CORRECT!' : 'WRONG...'} 最善: ${ACT_NAME[bestAction] || bestAction} | ${lossTag}`;
  banner.className = `judge-banner ${isCorrect ? 'ok' : 'ng'}`;

  document.getElementById('eq-compare').textContent =
    `必要勝率 ${(reqEq * 100).toFixed(1)}% vs 均衡勝率 ${(eq * 100).toFixed(1)}% | ${evLabel}`;

  const breakdownHtml = formatActionBreakdown(actionList);
  const winText = analysis.winTopLabels.length > 0 ? analysis.winTopLabels.join(', ') : 'なし';
  const loseText = analysis.loseTopLabels.length > 0 ? analysis.loseTopLabels.join(', ') : 'なし';

  document.getElementById('story-verdict').innerHTML = [
    breakdownHtml ? `<div style="margin-bottom:6px;padding-bottom:5px;border-bottom:1px solid #334155;"><strong>全アクションEV比較:</strong><br>${breakdownHtml}</div>` : '',
    `<div style="margin-bottom:6px;padding-bottom:5px;border-bottom:1px solid #334155;">`,
    `  <div><strong>相手到達レンジ内訳 (計${analysis.totalCombos}コンボ):</strong> 1層ナッツ(${locked.activeTier1Count}) / 2層強マージ(${locked.activeTier2Count}) / 4層ブラフ(${locked.activeTier4Count})</div>`,
    `  <div style="color:#6ee7b7;margin-top:2px;"><strong>勝てる相手 (${analysis.winCombos}コンボ):</strong> ${winText}</div>`,
    `  <div style="color:#fca5a5;margin-top:2px;"><strong>負ける相手 (${analysis.loseCombos}コンボ):</strong> ${loseText}</div>`,
    `</div>`,
    `<div style="color:#e2e8f0;line-height:1.45;">`,
    ...analysis.coachingSteps.map((s) => `<div>${s}</div>`),
    `</div>`
  ].join('');

  document.getElementById('action-area').classList.add('hidden');
  document.getElementById('result-area').classList.remove('hidden');
}
