import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RANKS, SUITS, HAND_RANK, parseCard } from '../src/defs/cards_def.mjs';
import { evaluateSevenCards } from '../src/core/hand_eval.mjs';
import { expandRangeCombos } from '../src/core/combinatorics.mjs';
import { expandRangeSpec, getAllValidHuPairs } from '../src/data/preflop_tables.mjs';
import { initWasmSolver, solveRiverDecisionWithWasm } from '../src/core/wasm_bridge.mjs';

export const TENDENCY_PRESETS = Object.freeze({
  GTO_EQ: Object.freeze({ label: 'GTO標準・ノーキャップ', slowplayMult: 1.0, bluffReachMult: 1.0 }),
  TRAP_SLOW: Object.freeze({ label: 'トラップ警戒・スロー多め', slowplayMult: 1.5, bluffReachMult: 1.0 }),
  FAST_CAP: Object.freeze({ label: '素直・キャップ傾向', slowplayMult: 0.25, bluffReachMult: 0.8 }),
  LAG_AGGRO: Object.freeze({ label: 'ブラフ過多・粘り強め', slowplayMult: 1.1, bluffReachMult: 1.75 })
});

const TEX_KEYS = ['TEX_01', 'TEX_02', 'TEX_03', 'TEX_04', 'TEX_05', 'TEX_06', 'TEX_07'];
const TEX_FILES = ['tex01_dry.json', 'tex02_flush.json', 'tex03_straight.json', 'tex04_paired.json', 'tex05_missed.json', 'tex06_overcard.json', 'tex07_superwet.json'];

function makeRng(seed = 12345) {
  let s = seed >>> 0;
  return () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };
}

function classifyTexture(board) {
  const vals = board.map((c) => parseCard(c).value);
  const suits = board.map((c) => c[1]);
  const sMax = Math.max(...SUITS.map((s) => suits.filter((x) => x === s).length));
  const fMax = Math.max(...SUITS.map((s) => suits.slice(0, 4).filter((x) => x === s).length));
  const u = [...new Set(vals)].sort((a, b) => a - b);
  let hasSt = false;
  for (let i = 0; i <= u.length - 4; i++) if (u[i + 3] - u[i] <= 4) hasSt = true;
  if (sMax >= 3 && hasSt) return 'TEX_07';
  if (sMax >= 3) return 'TEX_02';
  if (hasSt) return 'TEX_03';
  if (u.length <= 4) return 'TEX_04';
  if (fMax === 2) return 'TEX_05';
  if (vals[4] > Math.max(...vals.slice(0, 4))) return 'TEX_06';
  return 'TEX_01';
}

export function filterRiverReachRange(preflopRange, board, hero, presetKey = 'GTO_EQ') {
  const preset = TENDENCY_PRESETS[presetKey] || TENDENCY_PRESETS.GTO_EQ;
  const fSuits = board.slice(0, 3).map((c) => c[1]);
  const bdSuit = SUITS.find((s) => fSuits.filter((x) => x === s).length >= 2) || '';
  const reached = [];
  for (const item of expandRangeCombos(preflopRange, [...board, ...hero])) {
    for (const c2 of item.combos) {
      const ev = evaluateSevenCards([...c2, ...board]);
      const hasBd = bdSuit && (c2[0][1] === bdSuit || c2[1][1] === bdSuit);
      const hiVal = Math.max(parseCard(c2[0]).value, parseCard(c2[1]).value);
      if (ev.rank === HAND_RANK.HIGH_CARD && !hasBd && hiVal < 13) continue;
      const tier = ev.rank >= HAND_RANK.TWO_PAIR ? 1 : (ev.rank === HAND_RANK.ONE_PAIR ? 2 : 4);
      const w = tier === 1 ? preset.slowplayMult : (tier === 4 ? preset.bluffReachMult : 1.0);
      reached.push({ code: c2[0] + c2[1], tier, weight: w });
    }
  }
  return reached;
}

export function generateRiverSpotBatch({ count = 50, rangesData, presetKey = 'GTO_EQ', seed = 2026 }) {
  const rng = makeRng(seed);
  const deck = [];
  for (const r of RANKS) for (const s of SUITS) deck.push(r + s);
  const pairs = getAllValidHuPairs();
  const buckets = Object.fromEntries(TEX_KEYS.map((k) => [k, []]));
  const minPerTex = Math.floor(count / TEX_KEYS.length);
  const maxPerTex = Math.ceil(count / TEX_KEYS.length);
  let tries = 0;

  while (Object.values(buckets).flat().length < count && tries < count * 500) {
    tries += 1;
    const d = [...deck];
    for (let i = d.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; }
    const board = d.slice(0, 5);
    const tex = classifyTexture(board);
    const allFullMin = TEX_KEYS.every((k) => buckets[k].length >= minPerTex);
    const cap = allFullMin ? maxPerTex : minPerTex;
    if (buckets[tex].length >= cap) continue;

    const pair = pairs[(rng() * pairs.length) | 0];
    const vIsEarly = rng() < 0.5;
    const vPos = vIsEarly ? pair.earlyPos : pair.latePos;
    const hPos = vIsEarly ? pair.latePos : pair.earlyPos;
    const vSpec = vIsEarly ? rangesData.OR[vPos] : rangesData.DEF[vPos];
    const hSpec = vIsEarly ? rangesData.DEF[hPos] : rangesData.OR[hPos];
    const vPre = expandRangeSpec(vSpec || []);
    const hPre = expandRangeSpec(hSpec || []);
    const hCombos = expandRangeCombos(hPre, board).flatMap((x) => x.combos);
    if (hCombos.length === 0) continue;

    const hero = hCombos[(rng() * hCombos.length) | 0];
    const reached = filterRiverReachRange(vPre, board, hero, presetKey);
    const vRangeCodes = reached.map((x) => x.code);
    if (vRangeCodes.length < 6) continue;

    const betRatio = [0.33, 0.50, 0.75, 1.00][(rng() * 4) | 0];
    const potBb = rng() < 0.3 ? 16.0 : 10.0;
    const stack = 40 + ((rng() * 50) | 0);
    const wRes = solveRiverDecisionWithWasm({
      board, hero, heroPos: hPos, villainPos: vPos,
      villainRangeList: vRangeCodes, heroRangeList: hPre,
      potBb, betRatio, effStackBb: stack, profileKey: presetKey, iterations: 25
    });

    const idx = buckets[tex].length + 1;
    buckets[tex].push({
      id: `${tex.replace('_', '')}_G${String(idx).padStart(2, '0')}`,
      texture: tex, potType: potBb > 12 ? '3BP' : 'SRP',
      villainPos: vPos, heroPos: hPos, villainBb: stack, heroBb: stack,
      playersLeft: 380 + ((rng() * 900) | 0), avgBb: 32.0, potBb, betRatio,
      board, hero, solvedAction: wRes.bestAction,
      streetHistory: [`Preflop: ${pair.earlyPos} Open -> ${pair.latePos} Call`, 'Flop: Check -> Bet -> Call', 'Turn: Check -> Check'],
      fearTarget: `${presetKey}到達レンジ(${vRangeCodes.length}コンボ) / Wasm均衡解: ${wRes.bestAction}`,
      villainRange: vRangeCodes
    });
  }
  return buckets;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const getArg = (flag, def) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
  const count = Number(getArg('--count', 50));
  const rangePath = path.resolve(getArg('--range', 'src/data/ranges_9max.json'));
  const outDir = path.resolve(getArg('--out', 'src/data/spots'));
  const presetKey = getArg('--preset', 'GTO_EQ');

  await initWasmSolver(fs.readFileSync(path.resolve('vendor/solver_bg.wasm')));
  const rangesData = JSON.parse(fs.readFileSync(rangePath, 'utf8'));
  const batches = generateRiverSpotBatch({ count, rangesData, presetKey });
  fs.mkdirSync(outDir, { recursive: true });
  TEX_KEYS.forEach((tex, i) => {
    fs.writeFileSync(path.join(outDir, TEX_FILES[i]), JSON.stringify(batches[tex], null, 2), 'utf8');
  });
  console.log(`Generated ${Object.values(batches).flat().length} spots into ${outDir}`);
}
