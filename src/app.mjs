import {
  loadRangesDir, getSeatStrategyMap, extractPotReachWeights, listRangeProfiles, getActiveProfileId
} from './data/preflop_tables.mjs';
import { loadSpotPoolForPattern, selectStorySpot } from './data/spot_loader.mjs';
import { evaluateThreeWayActions } from './core/tier_solver.mjs';
import { initWasmSolver, solveRiverDecisionWithWasm } from './core/wasm_bridge.mjs';
import { analyzeRiverVerdict } from './core/verdict_analyzer.mjs';
import {
  FORMAT_SEATS, computeTourneyState, computeRiverCommitState, calcIcmAdjustedReqEq
} from './core/tourney_model.mjs';
import { loadTourneyConfig } from './tourney_app.mjs';
import { renderStatsBadge, renderSpotView, renderVerdictView, switchResultTab } from './ui/trainer_view.mjs';

let spotPool = [];
let currentSpot = null;
let tourneyState = null;
let tourneyCfg = null;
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

async function serveNextSpot() {
  const formatKey = document.getElementById('sel-format').value;
  const profileKey = document.getElementById('sel-profile').value;
  const patternKey = ['TRAP_SLOW', 'FAST_CAP', 'LAG_AGGRO'].includes(profileKey) ? profileKey : formatKey;
  spotPool = await loadSpotPoolForPattern(patternKey, '.');
  if (!spotPool || spotPool.length === 0) return;

  const allowedSeats = new Set(FORMAT_SEATS[formatKey] || FORMAT_SEATS['9MAX']);
  const heroPos = document.getElementById('sel-hero').value;
  const villainPos = document.getElementById('sel-villain').value;
  const texture = document.getElementById('sel-tex').value;

  const formatPool = spotPool.filter((s) => allowedSeats.has(s.heroPos) && allowedSeats.has(s.villainPos));
  const rawSpot = selectStorySpot(formatPool.length > 0 ? formatPool : spotPool, {
    heroPos, villainPos, texture, excludeId: prevSpotId
  });
  tourneyState = computeTourneyState(tourneyCfg);
  const commit = computeRiverCommitState({
    startHeroBb: tourneyState.heroBb,
    startVillainBb: tourneyState.villainBb,
    rawPotBb: rawSpot.potBb
  });
  currentSpot = Object.freeze({
    ...rawSpot,
    potBb: commit.actualPotBb,
    heroBb: commit.riverHeroBb,
    villainBb: commit.riverVillainBb,
    playersLeft: tourneyState.playersLeft,
    avgBb: tourneyState.avgBb
  });
  prevSpotId = currentSpot.id;
  isAnswered = false;

  renderSpotView(currentSpot, profileKey, getActiveProfileLabel(), formatKey);
  renderStatsBadge(totalAnswered, totalCorrect);
}

function handleChoice(userAction) {
  if (isAnswered || !currentSpot) return;
  isAnswered = true;

  const profileKey = document.getElementById('sel-profile').value;
  const effStackBb = Math.min(currentSpot.heroBb, currentSpot.villainBb);
  const activeId = getActiveProfileId();
  const vIsDef = currentSpot.villainPos === 'BB';
  const hIsDef = currentSpot.heroPos === 'BB';
  const vWeights = extractPotReachWeights(getSeatStrategyMap(currentSpot.villainPos, vIsDef ? 'DEF' : 'OR'), currentSpot.potType, vIsDef ? 'CALLER' : 'AGGRESSOR');
  const hWeights = extractPotReachWeights(getSeatStrategyMap(currentSpot.heroPos, hIsDef ? 'DEF' : 'OR'), currentSpot.potType, hIsDef ? 'CALLER' : 'AGGRESSOR');
  const baseVillainRange = activeId === 'default' ? currentSpot.villainRange : [...vWeights.keys()];

  const res = evaluateThreeWayActions({
    board: currentSpot.board, hero: currentSpot.hero, baseVillainRange,
    betRatio: currentSpot.betRatio, potBb: currentSpot.potBb, effStackBb, profileKey
  });
  const icmInfo = calcIcmAdjustedReqEq({
    baseReqEq: res.reqEq, betRatio: currentSpot.betRatio,
    playersLeft: tourneyState.playersLeft, itmPlaces: tourneyState.itmPlaces,
    heroBb: currentSpot.heroBb, villainBb: currentSpot.villainBb, payoutKey: tourneyCfg.payoutKey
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
      villainRangeList: activeId === 'default' ? currentSpot.villainRange : vWeights,
      heroRangeList: hWeights,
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
    betRatio: currentSpot.betRatio, reqEq: res.reqEq, eq: displayEq, userAction, bestAction, actionList
  });
  const isCorrect = userAction === bestAction || (userAction.startsWith('RAISE') && bestAction.startsWith('RAISE'));
  totalAnswered += 1;
  if (isCorrect) totalCorrect += 1;
  renderStatsBadge(totalAnswered, totalCorrect);

  renderVerdictView({
    isCorrect, bestAction, reqEq: res.reqEq, icmInfo, eq: displayEq,
    evLabel, actionList, analysis, locked: res.locked
  });
}

async function initApp() {
  try {
    await loadRangesDir('./src/data/ranges');
  } catch (err) {
    document.getElementById('tourney-info').textContent = `読込エラー: ${err.message}`;
    return;
  }
  tourneyCfg = loadTourneyConfig();
  document.getElementById('sel-format').value = tourneyCfg.formatKey || '9MAX';

  for (const id of ['sel-format', 'sel-hero', 'sel-villain', 'sel-tex', 'sel-profile']) {
    document.getElementById(id).addEventListener('change', () => { serveNextSpot(); });
  }
  document.getElementById('btn-fold').addEventListener('click', () => handleChoice('FOLD'));
  document.getElementById('btn-call').addEventListener('click', () => handleChoice('CALL'));
  document.getElementById('btn-raise-toggle').addEventListener('click', () => {
    document.getElementById('raise-size-row').classList.toggle('hidden');
  });
  for (const btn of document.querySelectorAll('.btn-rsize')) {
    btn.addEventListener('click', () => handleChoice(btn.dataset.rkey));
  }
  for (const tBtn of document.querySelectorAll('.tab-btn')) {
    tBtn.addEventListener('click', () => switchResultTab(tBtn.dataset.tab));
  }
  document.getElementById('btn-next').addEventListener('click', () => { serveNextSpot(); });
  document.getElementById('link-reset').addEventListener('click', (e) => {
    e.preventDefault();
    totalAnswered = 0;
    totalCorrect = 0;
    serveNextSpot();
  });

  await serveNextSpot();
  initWasmSolver().then((ok) => { wasmEnabled = ok; }).catch(() => { wasmEnabled = false; });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
