import { getSeatStrategyMap, extractPotReachWeights, getActiveProfileId } from '../data/preflop_tables.mjs';
import { evaluateThreeWayActions } from './tier_solver.mjs';
import { solveRiverDecisionWithWasm } from './wasm_bridge.mjs';
import { analyzeRiverVerdict } from './verdict_analyzer.mjs';
import { calcIcmAdjustedReqEq } from './tourney_model.mjs';

export function evaluateSpotDecision({
  spot, userAction, profileKey, tourneyState, tourneyCfg, wasmEnabled
}) {
  const effStackBb = Math.min(spot.heroBb, spot.villainBb);
  const startEffStackBb = tourneyState ? tourneyState.effStackBb : effStackBb;
  const activeId = getActiveProfileId();
  const vIsDef = spot.villainPos === 'BB';
  const hIsDef = spot.heroPos === 'BB';

  const vStrat = getSeatStrategyMap(spot.villainPos, vIsDef ? 'DEF' : 'OR', startEffStackBb);
  const hStrat = getSeatStrategyMap(spot.heroPos, hIsDef ? 'DEF' : 'OR', startEffStackBb);
  const vWeights = extractPotReachWeights(vStrat, spot.potType, vIsDef ? 'CALLER' : 'AGGRESSOR');
  const hWeights = extractPotReachWeights(hStrat, spot.potType, hIsDef ? 'CALLER' : 'AGGRESSOR');

  const isCustomProfile = activeId !== 'default';
  const baseVillainRange = isCustomProfile ? [...vWeights.keys()] : spot.villainRange;

  const res = evaluateThreeWayActions({
    board: spot.board, hero: spot.hero, baseVillainRange,
    betRatio: spot.betRatio, potBb: spot.potBb, effStackBb, profileKey
  });
  const icmInfo = calcIcmAdjustedReqEq({
    baseReqEq: res.reqEq, betRatio: spot.betRatio,
    playersLeft: tourneyState.playersLeft, itmPlaces: tourneyState.itmPlaces,
    heroBb: spot.heroBb, villainBb: spot.villainBb, payoutKey: tourneyCfg.payoutKey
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
      board: spot.board, hero: spot.hero,
      heroPos: spot.heroPos, villainPos: spot.villainPos,
      villainRangeList: isCustomProfile ? vWeights : spot.villainRange,
      heroRangeList: hWeights,
      potBb: spot.potBb, betRatio: spot.betRatio, effStackBb, profileKey, iterations: 80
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
    board: spot.board, hero: spot.hero, villainRange: baseVillainRange,
    betRatio: spot.betRatio, reqEq: res.reqEq, eq: displayEq, userAction, bestAction, actionList
  });
  const isCorrect = userAction === bestAction || (userAction.startsWith('RAISE') && bestAction.startsWith('RAISE'));

  return Object.freeze({
    isCorrect, bestAction, reqEq: res.reqEq, icmInfo, eq: displayEq,
    evLabel, actionList, analysis, locked: res.locked
  });
}

