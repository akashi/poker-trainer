import { loadRangesJson } from './data/preflop_tables.mjs';
import { loadAllSpotPools, selectStorySpot } from './data/spot_loader.mjs';
import { NODE_PROFILES, evaluateThreeWayActions } from './core/tier_solver.mjs';

const SUIT_ICON = { s: '&spades;', h: '&hearts;', d: '&diams;', c: '&clubs;' };
let spotPool = [];
let currentSpot = null;
let prevSpotId = '';
let isAnswered = false;
let totalAnswered = 0;
let totalCorrect = 0;

function renderCards(cards) {
  return cards.map((c) => {
    const isRed = c[1] === 'h' || c[1] === 'd';
    return `<span class="card ${isRed ? 'red' : 'black'}"><span class="card-rank">${c[0]}</span><span class="card-suit">${SUIT_ICON[c[1]]}</span></span>`;
  }).join('');
}

function updateStatsView() {
  const rate = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  document.getElementById('stats-bar').textContent = `出題:${totalAnswered} | 正答:${rate}% (${totalCorrect}/${totalAnswered})`;
}

function serveNextSpot() {
  if (spotPool.length === 0) return;
  const heroPos = document.getElementById('sel-hero').value;
  const villainPos = document.getElementById('sel-villain').value;
  const texture = document.getElementById('sel-tex').value;
  const profileKey = document.getElementById('sel-profile').value;
  const prof = NODE_PROFILES[profileKey] || NODE_PROFILES.GTO_EQ;

  currentSpot = selectStorySpot(spotPool, { heroPos, villainPos, texture, excludeId: prevSpotId });
  prevSpotId = currentSpot.id;
  isAnswered = false;

  const betBb = (currentSpot.potBb * currentSpot.betRatio).toFixed(1);
  const claim = currentSpot.betRatio >= 0.75 ? 'ポラライズ主張(1層+4層)' : 'マージ主張(1+2+4層)';
  document.getElementById('tourney-info').textContent =
    `残り ${currentSpot.playersLeft}人 (ITM 375位) | Avg ${currentSpot.avgBb}BB | ${currentSpot.potType}`;
  document.getElementById('villain-badge').textContent = `相手: ${currentSpot.villainPos} (${currentSpot.villainBb}BB)`;
  document.getElementById('profile-badge').textContent = prof.label;
  document.getElementById('hero-badge').textContent = `自分(Hero): ${currentSpot.heroPos} (${currentSpot.heroBb}BB)`;
  document.getElementById('board-cards').innerHTML = renderCards(currentSpot.board);
  document.getElementById('hero-cards').innerHTML = renderCards(currentSpot.hero);
  document.getElementById('bet-info').textContent =
    `相手ベット: ${Math.round(currentSpot.betRatio * 100)}% (${betBb}BB / Pot ${currentSpot.potBb}BB)`;

  document.getElementById('story-summary').textContent = `ストーリー & 恐怖対象 (${claim})`;
  document.getElementById('story-body').innerHTML = [
    ...currentSpot.streetHistory.map((line) => `<div>・${line}</div>`),
    `<div style="color:#6ee7b7;margin-top:4px;"><strong>恐怖の対象:</strong> ${currentSpot.fearTarget}</div>`
  ].join('');

  document.getElementById('raise-size-row').classList.add('hidden');
  document.getElementById('action-area').classList.remove('hidden');
  document.getElementById('result-area').classList.add('hidden');
  updateStatsView();
}

function handleChoice(userAction) {
  if (isAnswered || !currentSpot) return;
  isAnswered = true;

  const profileKey = document.getElementById('sel-profile').value;
  const res = evaluateThreeWayActions({
    board: currentSpot.board,
    hero: currentSpot.hero,
    baseVillainRange: currentSpot.villainRange,
    betRatio: currentSpot.betRatio,
    potBb: currentSpot.potBb,
    effStackBb: Math.min(currentSpot.heroBb, currentSpot.villainBb),
    profileKey
  });

  const isCorrect = userAction === res.bestAction ||
    (userAction.startsWith('RAISE') && res.bestAction.startsWith('RAISE'));
  totalAnswered += 1;
  if (isCorrect) totalCorrect += 1;
  updateStatsView();

  const banner = document.getElementById('judge-banner');
  banner.textContent = `${isCorrect ? 'CORRECT!' : 'WRONG...'} 最善: ${res.bestAction}`;
  banner.className = `judge-banner ${isCorrect ? 'ok' : 'ng'}`;

  document.getElementById('eq-compare').textContent =
    `必要勝率 ${(res.reqEq * 100).toFixed(1)}% vs 勝率 ${(res.eq * 100).toFixed(1)}% | Call EV: ${res.evs.call.toFixed(2)}BB`;

  const lk = res.locked;
  document.getElementById('story-verdict').innerHTML = [
    `<div><strong>主張構造:</strong> ${lk.isPolarized ? 'ポラライズ(2層除外)' : 'マージ(2層含む)'} / ${lk.profile.label}</div>`,
    `<div><strong>4層アクティブ数:</strong> 1層ナッツ(${lk.activeTier1Count}) / 2層強マージ(${lk.activeTier2Count}) / 4層ブラフ(${lk.activeTier4Count} x ${lk.profile.bluffMult}倍)</div>`,
    `<div style="color:#fde047;margin-top:3px;"><strong>要点:</strong> ${currentSpot.fearTarget}</div>`
  ].join('');

  document.getElementById('action-area').classList.add('hidden');
  document.getElementById('result-area').classList.remove('hidden');
}

async function initApp() {
  try {
    await loadRangesJson('./data/ranges_9max.json');
    spotPool = await loadAllSpotPools('.');
  } catch (err) {
    document.getElementById('tourney-info').textContent = `データ読込エラー(ローカルHTTPサーバで開いてください): ${err.message}`;
    return;
  }

  for (const id of ['sel-hero', 'sel-villain', 'sel-tex', 'sel-profile']) {
    document.getElementById(id).addEventListener('change', serveNextSpot);
  }
  document.getElementById('btn-fold').addEventListener('click', () => handleChoice('FOLD'));
  document.getElementById('btn-call').addEventListener('click', () => handleChoice('CALL'));
  document.getElementById('btn-raise-toggle').addEventListener('click', () => {
    document.getElementById('raise-size-row').classList.toggle('hidden');
  });
  for (const btn of document.querySelectorAll('.btn-rsize')) {
    btn.addEventListener('click', () => handleChoice(btn.dataset.rkey));
  }
  document.getElementById('btn-next').addEventListener('click', serveNextSpot);
  document.getElementById('link-reset').addEventListener('click', (e) => {
    e.preventDefault();
    totalAnswered = 0;
    totalCorrect = 0;
    serveNextSpot();
  });

  serveNextSpot();
}

window.addEventListener('DOMContentLoaded', initApp);
