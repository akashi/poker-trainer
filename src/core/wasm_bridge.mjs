import initWasm, { initSync, GameManager } from '../../vendor/solver.js';
import {
  isHeroOop,
  cardToRustId,
  rustIdToCard,
  comboTo1326Index,
  rangeTo1326Weights,
  buildProfileWeighted1326
} from './wasm_codec.mjs';

export {
  isHeroOop,
  cardToRustId,
  rustIdToCard,
  comboTo1326Index,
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

export function solveRiverDecisionWithWasm({
  board, hero, villainRangeList,
  heroRangeList = ['22+', 'A2s+', 'K8s+', 'Q9s+', 'J9s+', 'T9s', 'ATo+', 'KJo+'],
  potBb = 10, betRatio = 0.50, effStackBb = 100, profileKey = 'GTO_EQ', iterations = 80
}) {
  if (!wasmReady) throw new Error('Wasm solver is not initialized. Call initWasmSolver() first.');
  const scale = 100;
  const startPot = Math.max(10, Math.round(potBb * scale));
  const effStack = Math.max(20, Math.round(effStackBb * scale));
  const betPct = `${Math.max(10, Math.round(betRatio * 100))}%`;
  const villainW = buildProfileWeighted1326(villainRangeList, board, betRatio, profileKey, hero);
  const heroW = rangeTo1326Weights([...heroRangeList, hero[0] + hero[1]], board);
  const boardIds = Uint8Array.from(board.map(cardToRustId));
  const actualBet = Math.min(potBb * betRatio, effStackBb);

  if (!villainW.some((w) => w > 0) || !heroW.some((w) => w > 0)) {
    return Object.freeze({ bestAction: 'FOLD', actions: ['FOLD', 'CALL'], strategy: new Array(1, 0), evs: new Array(0, -actualBet), eq: 0, exploitability: 0 });
  }

  const gm = GameManager.new();
  try {
    const err = gm.init(
      villainW, heroW, boardIds, startPot, effStack, 0.0, 0.0, false,
      '', '', '', '', '', betPct, '60%, 100%, a', '',
      '', '', '', '', '', '60%, 100%, a',
      0.67, 0.95, 0.0, '', ''
    );
    if (err) throw new Error(`Wasm init error: ${err}`);
    gm.allocate_memory(false);
    for (let i = 0; i < iterations; i++) gm.solve_step(i);
    gm.finalize();

    gm.apply_history(Uint32Array.from([1]));

    const priv0 = gm.private_cards(0);
    const priv1 = gm.private_cards(1);
    const n0 = priv0.length;
    const nCur = priv1.length;
    const numAct = gm.num_actions();
    const res = gm.get_results();

    const h0 = cardToRustId(hero[0]);
    const h1 = cardToRustId(hero[1]);
    const targetPacked = (Math.max(h0, h1) << 8) | Math.min(h0, h1);
    const handIdx = priv1.indexOf(targetPacked);

    const raiseKeys = ['RAISE_2.2X', 'RAISE_3.0X', 'RAISE_ALLIN'];
    const labels = ['FOLD', 'CALL'];
    for (let a = 2; a < numAct; a++) labels.push(raiseKeys[a - 2] || 'RAISE_ALLIN');

    const strategy = [];
    const evs = [];
    const eqOffset = 3 + 3 * n0 + 2 * nCur;
    const eq = handIdx >= 0 && res.length > eqOffset + handIdx ? res[eqOffset + handIdx] : 0;
    const tailStart = res.length - 2 * numAct * nCur;
    if (handIdx >= 0 && tailStart >= 3 && numAct >= 2) {
      for (let a = 0; a < numAct; a++) {
        strategy.push(res[tailStart + a * nCur + handIdx]);
        const rawEv = res[tailStart + numAct * nCur + a * nCur + handIdx] / scale;
        evs.push(a === 0 ? 0 : rawEv);
      }
    }

    let bestIdx = 0;
    for (let a = 1; a < evs.length; a++) if (evs[a] > evs[bestIdx]) bestIdx = a;
    return Object.freeze({
      bestAction: labels[bestIdx] || 'FOLD',
      actions: labels,
      strategy,
      evs,
      eq,
      exploitability: gm.exploitability() / scale
    });
  } finally {
    gm.free();
  }
}
