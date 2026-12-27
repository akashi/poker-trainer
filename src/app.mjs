import { compareSevenCards } from './core/hand_eval.mjs';
import { expandRangeCombos } from './core/combinatorics.mjs';
import { evaluateSpot } from './core/equity_calc.mjs';
import { generateSpotByFilter } from './core/spot_generator.mjs';
import { initWasmSolver, solveWithWasm, getHeroComboVerdict } from './core/wasm_bridge.mjs';

const PREF_KEY = 'poker_trainer_prefs_v4';
const SUIT_ICON = { s: '&spades;', h: '&hearts;', d: '&diams;', c: '&clubs;' };
let currentPuzzle = null;
let prevBoardStr = '';
let isAnswered = false;
let totalAnswered = 0;
let totalCorrect = 0;
let wasmAvailable = false;

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { matchup: 'ALL', texture: 'TEX_01' };
}

function savePrefs(matchup, texture) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ matchup, texture }));
  } catch { /* ignore */ }
}

function renderCards(cards) {
  return cards.map((c) => {
    const isRed = c[1] === 'h' || c[1] === 'd';
    return `<span class="card ${isRed ? 'red' : 'black'}"><span class="card-rank">${c[0]}</span><span class="card-suit">${SUIT_ICON[c[1]]}</span></span>`;
  }).join('');
}

function formatSuitNotation(notation) {
  if (notation.length !== 4) return notation;
  return `${notation[0]}${SUIT_ICON[notation[1]]}${notation[2]}${SUIT_ICON[notation[3]]}`;
}

function format369Breakdown(items) {
  if (items.length === 0) return 'なし (0)';
  const grouped = new Map();
  for (const x of items) {
    const label = x.notation.length === 4 ? formatSuitNotation(x.notation) : x.notation;
    grouped.set(label, (grouped.get(label) || 0) + x.count);
  }
  return [...grouped.entries()].map(([k, v]) => `${k}(${v})`).join(', ');
}

function updateStatsView() {
  const rate = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  document.getElementById('stats-bar').textContent =
    `出題:${totalAnswered}問 | 正答:${rate}% (${totalCorrect}/${totalAnswered})`;
}

function serveNextSpot() {
  const matchup = document.getElementById('sel-matchup').value;
  const texture = document.getElementById('sel-tex').value;
  savePrefs(matchup, texture);

  currentPuzzle = generateSpotByFilter(matchup, texture, prevBoardStr);
  prevBoardStr = currentPuzzle.board.join(',');
  isAnswered = false;

  const betBb = (currentPuzzle.potBb * currentPuzzle.betRatio).toFixed(1);
  document.getElementById('hero-pos-lbl').textContent = `${currentPuzzle.heroPos} vs ${currentPuzzle.villainPos}`;
  document.getElementById('board-cards').innerHTML = renderCards(currentPuzzle.board);
  document.getElementById('hero-cards').innerHTML = renderCards(currentPuzzle.hero);
  document.getElementById('bet-info').textContent =
    `相手ベット: ${Math.round(currentPuzzle.betRatio * 100)}% (${betBb}BB / Pot ${currentPuzzle.potBb}BB)`;
  document.getElementById('range-info').textContent =
    `対決: ${currentPuzzle.villainPos} vs ${currentPuzzle.heroPos} -> 回答後に3-6-9内訳表示`;

  document.getElementById('action-area').classList.remove('hidden');
  document.getElementById('result-area').classList.add('hidden');
  updateStatsView();
}

function handleChoice(userAction) {
  if (isAnswered || !currentPuzzle) return;
  isAnswered = true;

  const evalRes = evaluateSpot(currentPuzzle, { compareSevenCards, expandRangeCombos });
  let wasmTag = '';
  if (wasmAvailable) {
    const wResp = solveWithWasm({
      board: currentPuzzle.board,
      pot: currentPuzzle.potBb,
      toCall: currentPuzzle.potBb * currentPuzzle.betRatio,
      villainRangeList: currentPuzzle.villainRange,
      iterations: 50
    });
    const verdict = getHeroComboVerdict(wResp, currentPuzzle.hero);
    if (verdict) wasmTag = ` [Wasm: ${verdict.action}]`;
  }

  const isCorrect = userAction === evalRes.action;
  totalAnswered += 1;
  if (isCorrect) totalCorrect += 1;
  updateStatsView();

  const banner = document.getElementById('judge-banner');
  banner.textContent = `${isCorrect ? 'CORRECT!' : 'WRONG...'} (正解: ${evalRes.action})${wasmTag}`;
  banner.className = `judge-banner ${isCorrect ? 'ok' : 'ng'}`;

  document.getElementById('eq-compare').textContent =
    `1. 必要勝率: ${(evalRes.reqEq * 100).toFixed(1)}%  vs  確定勝率 EQ: ${(evalRes.eq * 100).toFixed(1)}%`;
  const fill = document.getElementById('eq-gauge-fill');
  fill.style.width = `${Math.min(100, evalRes.eq * 100).toFixed(1)}%`;
  fill.className = `eq-gauge-fill ${evalRes.action === 'CALL' ? 'call' : 'fold'}`;
  document.getElementById('eq-gauge-marker').style.left = `${Math.min(100, evalRes.reqEq * 100).toFixed(1)}%`;

  document.getElementById('combo-detail').innerHTML = [
    `<div><strong>2. 自分より強いバリュー (L): ${evalRes.loseCombos} コンボ</strong><br>${format369Breakdown(evalRes.loseBreakdown)}</div>`,
    `<div style="margin-top:4px;"><strong>3. 勝ちブラフ等 (W): ${evalRes.winCombos} コンボ</strong><br>${format369Breakdown(evalRes.winBreakdown)}</div>`,
    currentPuzzle.note ? `<div style="margin-top:4px;color:#fbbf24;"><strong>着眼点:</strong> ${currentPuzzle.note}</div>` : ''
  ].join('');

  document.getElementById('action-area').classList.add('hidden');
  document.getElementById('result-area').classList.remove('hidden');
}

async function initApp() {
  const prefs = loadPrefs();
  const selM = document.getElementById('sel-matchup');
  const selT = document.getElementById('sel-tex');
  if ([...selM.options].some((o) => o.value === prefs.matchup)) selM.value = prefs.matchup;
  if ([...selT.options].some((o) => o.value === prefs.texture)) selT.value = prefs.texture;

  selM.addEventListener('change', serveNextSpot);
  selT.addEventListener('change', serveNextSpot);
  document.getElementById('btn-call').addEventListener('click', () => handleChoice('CALL'));
  document.getElementById('btn-fold').addEventListener('click', () => handleChoice('FOLD'));
  document.getElementById('btn-next').addEventListener('click', serveNextSpot);
  document.getElementById('link-reset').addEventListener('click', (e) => {
    e.preventDefault();
    totalAnswered = 0;
    totalCorrect = 0;
    serveNextSpot();
  });

  try { wasmAvailable = await initWasmSolver(); } catch { wasmAvailable = false; }
  serveNextSpot();
}

window.addEventListener('DOMContentLoaded', initApp);
