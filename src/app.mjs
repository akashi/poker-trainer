import { loadRangesDir, listRangeProfiles, getActiveProfileId, setActiveProfileId } from './data/preflop_tables.mjs';
import { loadSpotPoolForPattern, selectStorySpot } from './data/spot_loader.mjs';
import { initWasmSolver } from './core/wasm_bridge.mjs';
import { evaluateSpotDecision } from './core/spot_evaluator.mjs';
import { FORMAT_SEATS, computeTourneyState, computeRiverCommitState } from './core/tourney_model.mjs';
import { loadTourneyConfig } from './tourney_app.mjs';
import { renderStatsBadge, renderSpotView, renderVerdictView, switchResultTab } from './ui/trainer_view.mjs';

const STAGE_LEVEL = Object.freeze({ EARLY: 1, MID: 3, BUBBLE: 4, FT: 6 });
const state = { spot: null, tourney: null, cfg: null, prevId: '', answered: false, total: 0, correct: 0, wasm: false };
const getVal = (id) => document.getElementById(id).value;
const getProfileLabel = () => listRangeProfiles().find((p) => p.id === getActiveProfileId())?.name || 'デフォルト';

function syncRangeProfileSelect() {
  const sel = document.getElementById('sel-range-prof');
  if (!sel) return;
  const activeId = getActiveProfileId();
  sel.innerHTML = listRangeProfiles().map((p) => `<option value="${p.id}"${p.id === activeId ? ' selected' : ''}>レンジ: ${p.name}</option>`).join('');
}

async function serveNextSpot() {
  const formatKey = getVal('sel-format');
  const profileKey = getVal('sel-profile');
  const stackSel = getVal('sel-stack');
  const stageSel = getVal('sel-stage');
  const profSel = getVal('sel-range-prof');
  if (profSel && profSel !== getActiveProfileId()) setActiveProfileId(profSel);

  const patternKey = ['TRAP_SLOW', 'FAST_CAP', 'LAG_AGGRO'].includes(profileKey) ? profileKey : formatKey;
  const pool = await loadSpotPoolForPattern(patternKey, '.');
  if (!pool || pool.length === 0) return;

  const allowed = new Set(FORMAT_SEATS[formatKey] || FORMAT_SEATS['9MAX']);
  const subPool = pool.filter((s) => allowed.has(s.heroPos) && allowed.has(s.villainPos));
  const raw = selectStorySpot(subPool.length > 0 ? subPool : pool, {
    heroPos: getVal('sel-hero'), villainPos: getVal('sel-villain'), texture: getVal('sel-tex'), excludeId: state.prevId
  });

  const fixedBb = stackSel !== 'AUTO' ? Number(stackSel) : null;
  state.tourney = computeTourneyState({ ...state.cfg, levelIndex: STAGE_LEVEL[stageSel] ?? state.cfg.levelIndex, heroBbOverride: fixedBb, villainBbOverride: fixedBb });
  const c = computeRiverCommitState({ startHeroBb: state.tourney.heroBb, startVillainBb: state.tourney.villainBb, rawPotBb: raw.potBb });
  state.spot = Object.freeze({ ...raw, potBb: c.actualPotBb, heroBb: c.riverHeroBb, villainBb: c.riverVillainBb, playersLeft: state.tourney.playersLeft, avgBb: state.tourney.avgBb });
  state.prevId = state.spot.id;
  state.answered = false;

  renderSpotView(state.spot, profileKey, getProfileLabel(), formatKey);
  renderStatsBadge(state.total, state.correct);
}

const COMMANDS = {
  NEXT: () => serveNextSpot(),
  TOGGLE_RAISE: () => document.getElementById('raise-size-row').classList.toggle('hidden'),
  TAB: (tabId) => switchResultTab(tabId),
  RESET: (e) => { e?.preventDefault(); state.total = 0; state.correct = 0; serveNextSpot(); },
  ANSWER: (userAction) => {
    if (state.answered || !state.spot) return;
    state.answered = true;
    const verdict = evaluateSpotDecision({ spot: state.spot, userAction, profileKey: getVal('sel-profile'), tourneyState: state.tourney, tourneyCfg: state.cfg, wasmEnabled: state.wasm });
    state.total += 1;
    if (verdict.isCorrect) state.correct += 1;
    renderStatsBadge(state.total, state.correct);
    renderVerdictView(verdict);
  }
};

async function initApp() {
  try { await loadRangesDir('./src/data/ranges'); } catch (err) { document.getElementById('tourney-info').textContent = `読込エラー: ${err.message}`; return; }
  state.cfg = loadTourneyConfig();
  document.getElementById('sel-format').value = state.cfg.formatKey || '9MAX';
  syncRangeProfileSelect();

  document.body.addEventListener('click', (e) => { const el = e.target.closest('[data-cmd]'); if (el) COMMANDS[el.dataset.cmd]?.(el.dataset.val || e, e); });
  document.body.addEventListener('change', (e) => { if (e.target.matches('[data-filter]')) COMMANDS.NEXT(); });

  await serveNextSpot();
  initWasmSolver().then((ok) => { state.wasm = ok; }).catch(() => { state.wasm = false; });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
