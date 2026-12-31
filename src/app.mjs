import {
  loadRangesJson,
  getSeatRange,
  listRangeProfiles,
  getActiveProfileId
} from './data/preflop_tables.mjs';
import { loadAllSpotPools, selectStorySpot } from './data/spot_loader.mjs';
import { evaluateThreeWayActions } from './core/tier_solver.mjs';
import { initWasmSolver, solveRiverDecisionWithWasm } from './core/wasm_bridge.mjs';
import { analyzeRiverVerdict } from './core/verdict_analyzer.mjs';
import { renderStatsBadge, renderSpotView, renderVerdictView } from './ui/trainer_view.mjs';

let spotPool = [];
let currentSpot = null;
let prevSpotId = '';
let isAnswered = false;
let totalAnswered = 0;
let totalCorrect = 0;
let wasmEnabled = false;

function getActiveProfileLabel() {
  const activeId = getActiveProfileId();
  const hit = listRangeProfiles().find((p) => p.id === activeId);
  return hit ? hit.name : 'デフォルト';
}

function serveNextSpot() {
  if (spotPool.length === 0) return;
  const heroPos = document.getElementById('sel-hero').value;
  const villainPos = document.getElementById('sel-villain').value;
  const texture = document.getElementById('sel-tex').value;
  const profileKey = document.getElementById('sel-profile').value;

  currentSpot = selectStorySpot(spotPool, { heroPos, villainPos, texture, excludeId: prevSpotId });
  prevSpotId = currentSpot.id;
  isAnswered = false;

  renderSpotView(currentSpot, profileKey, getActiveProfileLabel());
  renderStatsBadge(totalAnswered, totalCorrect);
}

function handleChoice(userAction) {
  if (isAnswered || !currentSpot) return;
  isAnswered = true;

  const profileKey = document.getElementById('sel-profile').value;
  const effStackBb = Math.min(currentSpot.heroBb, currentSpot.villainBb);
  const activeId = getActiveProfileId();
  const baseVillainRange = activeId === 'default'
    ? currentSpot.villainRange
    : getSeatRange(currentSpot.villainPos, currentSpot.villainPos === 'BB' ? 'DEF' : 'OR');
  const heroRangeList = getSeatRange(currentSpot.heroPos, currentSpot.heroPos === 'BB' ? 'DEF' : 'OR');

  const res = evaluateThreeWayActions({
    board: currentSpot.board, hero: currentSpot.hero, baseVillainRange,
    betRatio: currentSpot.betRatio, potBb: currentSpot.potBb, effStackBb, profileKey
  });

  let bestAction = res.bestAction;
  let displayEq = res.eq;
  let evLabel = `Call EV: ${res.evs.call >= 0 ? '+' : ''}${res.evs.call.toFixed(2)}BB`;
  let actionList = [
    { action: 'FOLD', ev: 0, isBest: bestAction === 'FOLD' },
    { action: 'CALL', ev: res.evs.call, isBest: bestAction === 'CALL' },
    { action: 'RAISE_2.2X', ev: res.evs.raise, isBest: bestAction.startsWith('RAISE') }
  ];

  if (wasmEnabled) {
    const wRes = solveRiverDecisionWithWasm({
      board: currentSpot.board, hero: currentSpot.hero,
      heroPos: currentSpot.heroPos, villainPos: currentSpot.villainPos,
      villainRangeList: baseVillainRange, heroRangeList,
      potBb: currentSpot.potBb, betRatio: currentSpot.betRatio, effStackBb, profileKey, iterations: 80
    });
    if (wRes && wRes.evs.length >= 2) {
      bestAction = wRes.bestAction;
      displayEq = wRes.eq;
      evLabel = `Wasm Call EV: ${wRes.evs[1] >= 0 ? '+' : ''}${wRes.evs[1].toFixed(2)}BB`;
      actionList = wRes.actions.map((act, i) => ({
        action: act, ev: wRes.evs[i] ?? 0, freq: wRes.strategy[i], isBest: act === bestAction
      }));
    }
  }

  const analysis = analyzeRiverVerdict({
    board: currentSpot.board, hero: currentSpot.hero, villainRange: baseVillainRange,
    potBb: currentSpot.potBb, betRatio: currentSpot.betRatio,
    reqEq: res.reqEq, eq: displayEq, userAction, bestAction, actionList
  });

  const isCorrect = userAction === bestAction || (userAction.startsWith('RAISE') && bestAction.startsWith('RAISE'));
  totalAnswered += 1;
  if (isCorrect) totalCorrect += 1;
  renderStatsBadge(totalAnswered, totalCorrect);

  renderVerdictView({
    isCorrect, bestAction, reqEq: res.reqEq, eq: displayEq,
    evLabel, actionList, analysis, locked: res.locked
  });
}

async function initApp() {
  try {
    const rangeUrl = new URL('./data/ranges_9max.json', import.meta.url).href;
    const rootUrl = new URL('..', import.meta.url).href.replace(/\/$/, '');
    await loadRangesJson(rangeUrl);
    spotPool = await loadAllSpotPools(rootUrl);
  } catch (err) {
    document.getElementById('tourney-info').textContent = `読込エラー: ${err.message}`;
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
  initWasmSolver().then((ok) => { wasmEnabled = ok; }).catch(() => { wasmEnabled = false; });
}

window.addEventListener('DOMContentLoaded', initApp);
