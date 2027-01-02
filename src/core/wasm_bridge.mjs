import initWasm, { initSync, GameManager } from '../../vendor/solver.js';
import { evaluateBestSeven } from './hand_eval.mjs';
import {
  isHeroOop,
  cardToRustId,
  rustIdToCard,
  comboTo1326Index,
  rangeWeightsTo1326,
  rangeTo1326Weights,
  buildProfileWeighted1326
} from './wasm_codec.mjs';

export {
  isHeroOop,
  cardToRustId,
  rustIdToCard,
  comboTo1326Index,
  rangeWeightsTo1326,
  rangeTo1326Weights,
  buildProfileWeighted1326
};

let wasmReady = false;

export async function initWasmSolver(wasmBytes = null) {
  if (wasmReady) return true;
  if (wasmBytes) initSync({ module: wasmBytes });
  else await initWasm();
  wasmReady = true;
  return true;
}

function computeExactEquityFrom1326(board, hero, villainW) {
  const sevenBuf = [board[0], board[1], board[2], board[3], board[4], hero[0], hero[1]];
  const heroScore = evaluateBestSeven(sevenBuf);
  let winW = 0, tieW = 0, totalW = 0;
  for (let c1 = 0; c1 < 52; c1++) {
    for (let c2 = c1 + 1; c2 < 52; c2++) {
      const w = villainW[comboTo1326Index(c1, c2)];
      if (w <= 0) continue;
      sevenBuf[5] = rustIdToCard(c1);
      sevenBuf[6] = rustIdToCard(c2);
      const vScore = evaluateBestSeven(sevenBuf);
      totalW += w;
      if (heroScore > vScore) winW += w;
      else if (heroScore === vScore) tieW += w;
    }
  }
  return totalW > 0 ? (winW + 0.5 * tieW) / totalW : 0;
}

export function solveRiverDecisionWithWasm({
  board, hero, heroPos = 'BB', villainPos = 'BTN', villainRangeList,
  heroRangeList = ['22+', 'A2s+', 'K8s+', 'Q9s+', 'J9s+', 'T9s', 'ATo+', 'KJo+'],
  potBb = 10, betRatio = 0.50, effStackBb = 100, profileKey = 'GTO_EQ', iterations = 80
}) {
  if (!wasmReady) throw new Error('Wasm solver is not initialized. Call initWasmSolver() first.');
  const scale = 100;
  const startPot = Math.max(10, Math.round(potBb * scale));
  const effStack = Math.max(20, Math.round(effStackBb * scale));
  const heroOop = isHeroOop(heroPos, villainPos);
  const betPct = `${Math.max(10, Math.round(betRatio * 100))}%`;
  const effectiveIters = heroOop && iterations > 0 ? Math.max(iterations, 160) : iterations;

  const villainW = buildProfileWeighted1326(villainRangeList, board, betRatio, profileKey, hero);
  const heroW = rangeWeightsTo1326(heroRangeList, board);
  heroW[comboTo1326Index(cardToRustId(hero[0]), cardToRustId(hero[1]))] = 1.0;
  const boardIds = Uint8Array.from(board.map(cardToRustId));
  const actualBet = Math.min(potBb * betRatio, effStackBb);

  if (!villainW.some((w) => w > 0) || !heroW.some((w) => w > 0)) {
    return Object.freeze({ bestAction: 'FOLD', actions: ['FOLD', 'CALL'], strategy: Array.of(1, 0), evs: Array.of(0, -actualBet), eq: 0, exploitability: 0 });
  }

  const rawRangeEq = computeExactEquityFrom1326(board, hero, villainW);
  const oopW = heroOop ? heroW : villainW;
  const ipW = heroOop ? villainW : heroW;
  const gm = GameManager.new();
  try {
    const err = gm.init(
      oopW, ipW, boardIds, startPot, effStack, 0.0, 0.0, false,
      '', '', '', '', '', heroOop ? '' : betPct, '60%, 100%, a', '',
      '', '', '', '', heroOop ? betPct : '', '60%, 100%, a',
      0.67, 0.95, 0.0, '', ''
    );
    if (err) throw new Error(`Wasm init error: ${err}`);
    gm.allocate_memory(false);
    for (let i = 0; i < effectiveIters; i++) gm.solve_step(i);
    gm.finalize();

    if (heroOop) {
      gm.apply_history(Uint32Array.of(0));
      gm.apply_history(Uint32Array.of(0, 1));
    } else {
      gm.apply_history(Uint32Array.of(1));
    }

    const heroPlayerIdx = heroOop ? 0 : 1;
    const privHero = gm.private_cards(heroPlayerIdx);
    const nCur = privHero.length;
    const numAct = gm.num_actions();
    const res = gm.get_results();

    const h0 = cardToRustId(hero[0]);
    const h1 = cardToRustId(hero[1]);
    const targetPacked = (Math.max(h0, h1) << 8) | Math.min(h0, h1);
    const handIdx = privHero.indexOf(targetPacked);

    const raiseKeys = ['RAISE_2.2X', 'RAISE_3.0X', 'RAISE_ALLIN'];
    const labels = ['FOLD', 'CALL'];
    for (let a = 2; a < numAct; a++) labels.push(raiseKeys[a - 2] || 'RAISE_ALLIN');

    const strategy = [];
    const evs = [];
    const tailStart = res.length - 2 * numAct * nCur;
    if (handIdx >= 0 && tailStart >= 3 && numAct >= 2) {
      for (let a = 0; a < numAct; a++) {
        strategy.push(res[tailStart + a * nCur + handIdx]);
        const rawEv = res[tailStart + numAct * nCur + a * nCur + handIdx] / scale;
        evs.push(a === 0 ? 0 : rawEv);
      }
    }

    let eq = rawRangeEq;
    if (evs.length >= 2 && Number.isFinite(evs[1])) {
      const denom = potBb + 2 * actualBet;
      eq = denom > 0 ? Math.max(0, Math.min(1, (evs[1] + actualBet) / denom)) : rawRangeEq;
    }

    let bestIdx = 0;
    for (let a = 1; a < evs.length; a++) if (evs[a] > evs[bestIdx]) bestIdx = a;
    const exploitability = gm.exploitability() / scale;
    return Object.freeze({ bestAction: labels[bestIdx] || 'FOLD', actions: labels, strategy, evs, eq, exploitability });
  } finally {
    gm.free();
  }
}
