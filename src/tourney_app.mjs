import {
  STRUCTURES,
  computeTourneyState
} from './core/tourney_model.mjs';
import {
  loadRangesJson,
  listRangeProfiles,
  getActiveProfileId,
  setActiveProfileId
} from './data/preflop_tables.mjs';

export const TOURNEY_CFG_KEY = 'poker_trainer_tourney_cfg_v1';

export function loadTourneyConfig(storage = globalThis.localStorage) {
  const defaults = {
    scaleKey: 'MAIN_3000',
    structureKey: 'LONG',
    levelIndex: 4,
    payoutKey: 'STANDARD',
    formatKey: '9MAX',
    heroMult: 1.0,
    villainMult: 1.0
  };
  try {
    const raw = storage ? storage.getItem(TOURNEY_CFG_KEY) : null;
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch { /* ignore storage error */ }
  return defaults;
}

export function saveTourneyConfig(cfg, storage = globalThis.localStorage) {
  try {
    if (storage) storage.setItem(TOURNEY_CFG_KEY, JSON.stringify(cfg));
  } catch { /* ignore storage error */ }
}

function populateLevelSelect(structureKey, selectedIdx) {
  const struct = STRUCTURES[structureKey] || STRUCTURES.LONG;
  const sel = document.getElementById('sel-level');
  sel.innerHTML = struct.levels.map((lv, idx) => {
    const pct = (lv.remainRate * 100).toFixed(1);
    return `<option value="${idx}"${idx === selectedIdx ? ' selected' : ''}>Lv.${lv.lv} (${lv.sb}/${lv.bb}/BBA ${lv.bba}) 残${pct}%</option>`;
  }).join('');
}

function refreshPreview() {
  const cfg = {
    scaleKey: document.getElementById('sel-scale').value,
    structureKey: document.getElementById('sel-struct').value,
    levelIndex: Number(document.getElementById('sel-level').value),
    payoutKey: document.getElementById('sel-payout').value,
    formatKey: document.getElementById('sel-format').value,
    heroMult: Number(document.getElementById('sel-hero-mult').value),
    villainMult: Number(document.getElementById('sel-villain-mult').value)
  };
  const st = computeTourneyState(cfg);
  const stageTag = st.playersLeft > st.itmPlaces
    ? `ITM(375位相当: ${st.itmPlaces}位)まであと${st.playersLeft - st.itmPlaces}人`
    : 'インマネ(ITM)確定圏内';

  document.getElementById('tourney-calc-summary').textContent =
    `残り ${st.playersLeft}人 / ${st.totalEntries}人 | Avg ${st.avgStack.toLocaleString()}点 (${st.avgBb}BB) | ${stageTag}`;

  const coverLabel = st.isHeroCovered
    ? '相手カバー状態 (ICMリスクプレミアム上昇)'
    : (st.heroBb > st.villainBb ? '自分カバー状態 (相手の飛ぶ圧力を利用)' : '同スタック (互角)');
  document.getElementById('stack-calc-summary').textContent =
    `自分: ${st.heroBb}BB vs 相手: ${st.villainBb}BB -> 有効スタック ${st.effStackBb}BB [${coverLabel}]`;
  return cfg;
}

async function initTourneyPage() {
  try {
    await loadRangesJson('./src/data/ranges_9max.json');
  } catch { /* fallback if offline */ }

  const cfg = loadTourneyConfig();
  document.getElementById('sel-scale').value = cfg.scaleKey;
  document.getElementById('sel-struct').value = cfg.structureKey;
  populateLevelSelect(cfg.structureKey, cfg.levelIndex);
  document.getElementById('sel-payout').value = cfg.payoutKey;
  document.getElementById('sel-format').value = cfg.formatKey;
  document.getElementById('sel-hero-mult').value = String(cfg.heroMult);
  document.getElementById('sel-villain-mult').value = String(cfg.villainMult);

  const profSel = document.getElementById('sel-range-prof');
  const activeId = getActiveProfileId();
  profSel.innerHTML = listRangeProfiles()
    .map((p) => `<option value="${p.id}"${p.id === activeId ? ' selected' : ''}>${p.name}</option>`)
    .join('');

  document.getElementById('sel-struct').addEventListener('change', (e) => {
    populateLevelSelect(e.target.value, Number(document.getElementById('sel-level').value));
    refreshPreview();
  });
  for (const id of ['sel-scale', 'sel-level', 'sel-payout', 'sel-format', 'sel-hero-mult', 'sel-villain-mult']) {
    document.getElementById(id).addEventListener('change', refreshPreview);
  }
  profSel.addEventListener('change', (e) => setActiveProfileId(e.target.value));

  document.getElementById('btn-apply-tourney').addEventListener('click', () => {
    saveTourneyConfig(refreshPreview());
    window.location.href = './index.html';
  });
  document.getElementById('btn-reset-tourney').addEventListener('click', () => {
    if (globalThis.localStorage) globalThis.localStorage.removeItem(TOURNEY_CFG_KEY);
    window.location.reload();
  });

  refreshPreview();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTourneyPage);
} else {
  initTourneyPage();
}


