import { RANKS } from '../defs/cards_def.mjs';
import initWasm, { initSync, run_solver } from '../../vendor/solver_engine.js';

const DESC_RANKS = [...RANKS].reverse();
const SUIT_RUST_ORDER = ['c', 'd', 'h', 's'];

export const ALL_1326_RUST = Object.freeze((() => {
  const list = [];
  for (let c1 = 0; c1 < 52; c1++) {
    for (let c2 = c1 + 1; c2 < 52; c2++) {
      const r1 = (c1 / 4) | 0;
      const s1 = c1 % 4;
      const r2 = (c2 / 4) | 0;
      const s2 = c2 % 4;
      const hi = Math.max(r1, r2);
      const lo = Math.min(r1, r2);
      const rHi = DESC_RANKS[12 - hi];
      const rLo = DESC_RANKS[12 - lo];
      const lbl = r1 === r2 ? rHi + rLo : (s1 === s2 ? rHi + rLo + 's' : rHi + rLo + 'o');
      const card1 = DESC_RANKS[12 - r1] + SUIT_RUST_ORDER[s1];
      const card2 = DESC_RANKS[12 - r2] + SUIT_RUST_ORDER[s2];
      list.push(Object.freeze({ id: list.length, c1, c2, lbl, card1, card2, str: card1 + card2 }));
    }
  }
  return list;
})());

let wasmReady = false;

export async function initWasmSolver(wasmBytes = null) {
  if (wasmReady) return true;
  if (wasmBytes) {
    initSync({ module: wasmBytes });
  } else {
    await initWasm();
  }
  wasmReady = true;
  return true;
}

export function rangeTo1326Weights(rangeList, deadCards = []) {
  const set = new Set(rangeList);
  const dead = new Set(deadCards);
  return ALL_1326_RUST.map((item) => {
    if (dead.has(item.card1) || dead.has(item.card2)) return 0.0;
    return (set.has(item.lbl) || set.has(item.str)) ? 1.0 : 0.0;
  });
}

export function solveWithWasm({
  board = [],
  pot = 10.0,
  toCall = 5.0,
  stacks = [100.0, 100.0],
  icmMode = 'ChipEV',
  villainRangeList = [],
  iterations = 60
}) {
  if (!wasmReady) {
    throw new Error('Wasm solver is not initialized. Call initWasmSolver() first.');
  }

  return run_solver({
    board,
    pot,
    to_call: toCall,
    stacks,
    hero_seat: 0,
    villain_seat: 1,
    icm_mode: icmMode,
    villain_range_1326: rangeTo1326Weights(villainRangeList, board),
    actions: [
      { name: 'FOLD', bet_size: 0.0, villain_fold_prob: 0.0, villain_call_prob: 0.0, villain_raise_prob: 0.0 },
      { name: 'CALL', bet_size: toCall, villain_fold_prob: 0.0, villain_call_prob: 1.0, villain_raise_prob: 0.0 }
    ],
    node_locked: false,
    iterations
  });
}

export function getHeroComboVerdict(wasmResp, heroCards) {
  if (!wasmResp || !Array.isArray(wasmResp.combos_1326)) return null;
  const target1 = heroCards[0] + heroCards[1];
  const target2 = heroCards[1] + heroCards[0];
  const hit = wasmResp.combos_1326.find((c) => c.name === target1 || c.name === target2);
  if (!hit || !Array.isArray(hit.evs) || hit.evs.length < 2) return null;
  return Object.freeze({
    name: hit.name,
    foldEv: hit.evs[0],
    callEv: hit.evs[1],
    action: hit.evs[1] > hit.evs[0] ? 'CALL' : 'FOLD'
  });
}
