import { RANK_VALUE } from '../defs/cards_def.mjs';
import { evaluateBestSeven } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';

function comboToLabel(c1, c2) {
  const r1 = c1[0], r2 = c2[0];
  const v1 = RANK_VALUE[r1], v2 = RANK_VALUE[r2];
  if (v1 === v2) return r1 + r2;
  const hi = v1 > v2 ? r1 : r2;
  const lo = v1 > v2 ? r2 : r1;
  return hi + lo + (c1[1] === c2[1] ? 's' : 'o');
}

function summarizeGroup(map, limit = 5) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, cnt]) => `${label}(${cnt})`);
}

function buildCoachingSteps({ betRatio, reqEq, eq, winCombos, loseCombos, bestAction, actionList }) {
  const betPct = Math.round(betRatio * 100);
  const reqStr = (reqEq * 100).toFixed(1);
  const eqStr = (eq * 100).toFixed(1);
  const step1 = `1. オッズ基準: 相手の${betPct}%ベットに対するコール必要勝率は ${reqStr}% です。`;

  const step2 = winCombos === 0
    ? `2. レンジ対決: 到達レンジ内に勝てる相手が 0コンボ（負け ${loseCombos}コンボ）のため、ショーダウン勝率は 0.0% です。`
    : `2. レンジ対決: 到達レンジ内の勝てる相手 ${winCombos}コンボ vs 負ける相手 ${loseCombos}コンボで、均衡ベットレンジ上の勝率は ${eqStr}% です。`;

  const callItem = actionList.find((a) => a.action === 'CALL');
  const raiseItem = actionList.find((a) => a.action.startsWith('RAISE'));
  let step3 = '3. 結論理由: 勝率が必要勝率を下回るため、ブラフキャッチは成立せず FOLD が最善です。';
  if (bestAction === 'CALL') {
    const raiseNote = raiseItem ? `レイズ(${raiseItem.ev >= 0 ? '+' : ''}${raiseItem.ev.toFixed(2)}BB)は勝てる相手を降ろすため、` : '';
    step3 = `3. 結論理由: ${raiseNote}コール止め(${callItem ? `${callItem.ev >= 0 ? '+' : ''}${callItem.ev.toFixed(2)}BB` : '+EV'})が最も期待値の高い選択です。`;
  } else if (bestAction.startsWith('RAISE')) {
    step3 = `3. 結論理由: 相手のコールレンジに対しても優位性(またはフォールド期待値)が高く、RAISE で最大EVを獲得できます。`;
  }
  return Object.freeze([step1, step2, step3]);
}

export function analyzeRiverVerdict({
  board, hero, villainRange,
  potBb = 10, betRatio = 0.50, reqEq = 0.25, eq = 0,
  userAction = 'FOLD', bestAction = 'FOLD', actionList = []
}) {
  const dead = [...board, ...hero];
  const sevenBuf = [board[0], board[1], board[2], board[3], board[4], hero[0], hero[1]];
  const heroScore = evaluateBestSeven(sevenBuf);

  let winCombos = 0, loseCombos = 0, tieCombos = 0;
  const winMap = new Map();
  const loseMap = new Map();
  const entries = expandRangeCombos(villainRange, dead);

  for (let e = 0; e < entries.length; e++) {
    const combos = entries[e].combos;
    for (let i = 0; i < combos.length; i++) {
      const c2 = combos[i];
      sevenBuf[5] = c2[0];
      sevenBuf[6] = c2[1];
      const vScore = evaluateBestSeven(sevenBuf);
      const label = comboToLabel(c2[0], c2[1]);
      if (heroScore > vScore) {
        winCombos += 1;
        winMap.set(label, (winMap.get(label) || 0) + 1);
      } else if (heroScore < vScore) {
        loseCombos += 1;
        loseMap.set(label, (loseMap.get(label) || 0) + 1);
      } else {
        tieCombos += 1;
      }
    }
  }

  const bestItem = actionList.find((a) => a.action === bestAction) || { ev: 0 };
  const userItem = actionList.find((a) => a.action === userAction)
    || (userAction.startsWith('RAISE') ? actionList.find((a) => a.action.startsWith('RAISE')) : null)
    || { ev: 0 };
  const evLoss = Math.max(0, Number((bestItem.ev - userItem.ev).toFixed(2)));

  return Object.freeze({
    totalCombos: winCombos + loseCombos + tieCombos,
    winCombos,
    loseCombos,
    tieCombos,
    winTopLabels: summarizeGroup(winMap, 6),
    loseTopLabels: summarizeGroup(loseMap, 6),
    evLoss,
    coachingSteps: buildCoachingSteps({ betRatio, reqEq, eq, winCombos, loseCombos, bestAction, actionList })
  });
}
