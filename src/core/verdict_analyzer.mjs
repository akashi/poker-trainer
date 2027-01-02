import { RANKS, RANK_VALUE } from '../defs/cards_def.mjs';
import { evaluateBestSeven } from './hand_eval.mjs';
import { expandRangeCombos } from './combinatorics.mjs';

const DESC_RANKS = [...RANKS].reverse();
const MATRIX_169 = (() => {
  const out = [];
  for (let r = 0; r < 13; r++) {
    for (let c = 0; c < 13; c++) {
      if (r === c) out.push(DESC_RANKS[r] + DESC_RANKS[c]);
      else if (r < c) out.push(DESC_RANKS[r] + DESC_RANKS[c] + 's');
      else out.push(DESC_RANKS[c] + DESC_RANKS[r] + 'o');
    }
  }
  return Object.freeze(out);
})();

function comboToLabel(c1, c2) {
  const r1 = c1[0], r2 = c2[0];
  const v1 = RANK_VALUE[r1], v2 = RANK_VALUE[r2];
  if (v1 === v2) return r1 + r2;
  const hi = v1 > v2 ? r1 : r2;
  const lo = v1 > v2 ? r2 : r1;
  return hi + lo + (c1[1] === c2[1] ? 's' : 'o');
}

function summarizeGroup(map, limit = 6) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([lbl, cnt]) => `${lbl}(${cnt})`);
}

function buildCoachingSteps({ betRatio, reqEq, eq, winCombos, loseCombos, bestAction, actionList }) {
  const betPct = Math.round(betRatio * 100);
  const reqStr = (reqEq * 100).toFixed(1);
  const eqStr = (eq * 100).toFixed(1);
  const step1 = `1. オッズ基準: 相手の${betPct}%ベットに対する必要勝率は ${reqStr}% です。`;
  const step2 = winCombos === 0
    ? `2. レンジ対決: 到達レンジ内に勝てる相手が 0コンボ（負け ${loseCombos}コンボ）のため、勝率は 0.0% です。`
    : `2. レンジ対決: 到達レンジ内の勝てる相手 ${winCombos}コンボ vs 負ける相手 ${loseCombos}コンボで、勝率は ${eqStr}% です。`;

  const callItem = actionList.find((a) => a.action === 'CALL');
  const raiseItem = actionList.find((a) => a.action.startsWith('RAISE'));
  let step3 = '3. 結論理由: 勝率が必要勝率を下回るため、ブラフキャッチは成立せず FOLD が最善です。';
  if (bestAction === 'CALL') {
    const raiseNote = raiseItem ? `レイズ(${raiseItem.ev >= 0 ? '+' : ''}${raiseItem.ev.toFixed(2)}BB)は勝てる相手を降ろすため、` : '';
    step3 = `3. 結論理由: ${raiseNote}コール止め(${callItem ? `${callItem.ev >= 0 ? '+' : ''}${callItem.ev.toFixed(2)}BB` : '+EV'})が最善です。`;
  } else if (bestAction.startsWith('RAISE')) {
    step3 = '3. 結論理由: 相手のコールレンジに対しても優位性(またはフォールド期待値)が高く、RAISE で最大EVを獲得できます。';
  }
  return Object.freeze([step1, step2, step3]);
}

function makeCellStyle(win, tie, lose) {
  const total = win + tie + lose;
  if (total <= 0) return 'background:#0f172a;color:#475569;';
  const pWin = Math.round((win / total) * 100);
  const pTie = pWin + Math.round((tie / total) * 100);
  return `background:linear-gradient(to right,#16a34a 0% ${pWin}%,#eab308 ${pWin}% ${pTie}%,#dc2626 ${pTie}% 100%);color:#fff;text-shadow:0 1px 1px rgba(0,0,0,0.8);`;
}

export function buildVerdictMatrix({ board, hero, villainRange }) {
  const dead = [...board, ...hero];
  const sevenBuf = [board[0], board[1], board[2], board[3], board[4], hero[0], hero[1]];
  const heroScore = evaluateBestSeven(sevenBuf);
  const stats = new Map();
  for (const e of expandRangeCombos(villainRange, dead)) {
    for (const c2 of e.combos) {
      sevenBuf[5] = c2[0];
      sevenBuf[6] = c2[1];
      const vScore = evaluateBestSeven(sevenBuf);
      const lbl = comboToLabel(c2[0], c2[1]);
      const cur = stats.get(lbl) || { win: 0, lose: 0, tie: 0 };
      if (heroScore > vScore) cur.win += 1;
      else if (heroScore < vScore) cur.lose += 1;
      else cur.tie += 1;
      stats.set(lbl, cur);
    }
  }
  return Object.freeze(MATRIX_169.map((label, idx) => {
    const s = stats.get(label) || { win: 0, lose: 0, tie: 0 };
    return Object.freeze({
      idx, label, winCount: s.win, loseCount: s.lose, tieCount: s.tie,
      bgStyle: makeCellStyle(s.win, s.tie, s.lose)
    });
  }));
}

export function analyzeRiverVerdict({
  board, hero, villainRange,
  betRatio = 0.50, reqEq = 0.25, eq = 0,
  userAction = 'FOLD', bestAction = 'FOLD', actionList = []
}) {
  const matrix = buildVerdictMatrix({ board, hero, villainRange });
  let winCombos = 0, loseCombos = 0, tieCombos = 0;
  const winMap = new Map();
  const loseMap = new Map();

  for (const cell of matrix) {
    winCombos += cell.winCount;
    loseCombos += cell.loseCount;
    tieCombos += cell.tieCount;
    if (cell.winCount > 0) winMap.set(cell.label, cell.winCount);
    if (cell.loseCount > 0) loseMap.set(cell.label, cell.loseCount);
  }

  const bestItem = actionList.find((a) => a.action === bestAction) || { ev: 0 };
  const userItem = actionList.find((a) => a.action === userAction)
    || (userAction.startsWith('RAISE') ? actionList.find((a) => a.action.startsWith('RAISE')) : null)
    || { ev: 0 };
  const evLoss = Math.max(0, Number((bestItem.ev - userItem.ev).toFixed(2)));

  return Object.freeze({
    totalCombos: winCombos + loseCombos + tieCombos,
    winCombos, loseCombos, tieCombos,
    winTopLabels: summarizeGroup(winMap, 6),
    loseTopLabels: summarizeGroup(loseMap, 6),
    matrix169: matrix,
    evLoss,
    coachingSteps: buildCoachingSteps({ betRatio, reqEq, eq, winCombos, loseCombos, bestAction, actionList })
  });
}
