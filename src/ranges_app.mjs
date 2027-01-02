import {
  DEFAULT_PROFILE_ID,
  loadRangesDir,
  getSeatStrategyMap,
  getRangeComboCount,
  listRangeProfiles,
  getActiveProfileId,
  setActiveProfileId,
  saveNamedRangeProfile,
  deleteRangeProfile,
  exportProfileJson,
  importProfileJson
} from './data/preflop_tables.mjs';
import { buildStrategyMatrixCells } from './core/range_matrix.mjs';

let draftMap = new Map();
let selectedHand = 'AA';

function setStatus(msg) {
  document.getElementById('profile-status').textContent = msg;
}

function getSelectedStackBb() {
  const el = document.getElementById('sel-range-stack');
  return el ? Number(el.value) || 100 : 100;
}

function updateInspector(hand) {
  selectedHand = hand;
  const st = draftMap.get(hand) || { call: 0, raise: 0, jam: 0, fold: 1 };
  const combos = hand.length === 2 ? 6 : (hand[2] === 's' ? 4 : 12);
  document.getElementById('hand-inspector').textContent =
    `[${hand}] (${combos}コンボ) -> Raise: ${Math.round(st.raise * 100)}% | Jam: ${Math.round(st.jam * 100)}% | Call: ${Math.round(st.call * 100)}% | Fold: ${Math.round(st.fold * 100)}%`;
}

function refreshProfileSelector() {
  const sel = document.getElementById('sel-profile-list');
  const activeId = getActiveProfileId();
  const profiles = listRangeProfiles();
  sel.innerHTML = profiles
    .map((p) => `<option value="${p.id}"${p.id === activeId ? ' selected' : ''}>${p.name}</option>`)
    .join('');
  const current = profiles.find((p) => p.id === activeId);
  document.getElementById('inp-profile-name').value = current && !current.isDefault ? current.name : '';
  document.getElementById('btn-delete-profile').disabled = activeId === DEFAULT_PROFILE_ID;
}

function renderDraftView() {
  const [seat, mode] = document.getElementById('sel-range-view').value.split(':');
  const stackBb = getSelectedStackBb();
  const list = [...draftMap.keys()];
  const combos = getRangeComboCount(list);
  const pct = ((combos / 1326) * 100).toFixed(1);
  document.getElementById('range-summary').textContent =
    `${seat} (${mode} / ${stackBb}BB) -> ${list.length}ハンド種 / 上限 ${combos}コンボ (${pct}%)`;

  const cells = buildStrategyMatrixCells(draftMap);
  document.getElementById('matrix-grid').innerHTML = cells
    .map((c) => `<div class="cell" style="${c.bgStyle}" data-hand="${c.label}">${c.label}</div>`)
    .join('');
  updateInspector(selectedHand);
}

function loadActiveSeatIntoDraft() {
  const [seat, mode] = document.getElementById('sel-range-view').value.split(':');
  const stackBb = getSelectedStackBb();
  draftMap = new Map(getSeatStrategyMap(seat, mode, stackBb));
  renderDraftView();
}

function handleSaveAlias() {
  const [seat, mode] = document.getElementById('sel-range-view').value.split(':');
  const rawName = document.getElementById('inp-profile-name').value.trim();
  const activeId = getActiveProfileId();
  const currentProf = listRangeProfiles().find((p) => p.id === activeId);
  const isOverwrite = currentProf && !currentProf.isDefault && currentProf.name === rawName;
  const saveName = rawName || `${seat}_${mode}_Custom`;

  const handsObj = {};
  for (const [h, st] of draftMap.entries()) handsObj[h] = [st.call, st.raise, st.jam, st.fold];
  const partial = { OR: {}, DEF: {} };
  partial[mode][seat] = handsObj;

  const savedId = saveNamedRangeProfile(saveName, partial, globalThis.localStorage, isOverwrite ? activeId : null);
  refreshProfileSelector();
  loadActiveSeatIntoDraft();
  setStatus(`保存完了: "${saveName}" (${savedId}) をアクティブ化しました。`);
}

function handleExportJson() {
  const activeId = getActiveProfileId();
  const prof = listRangeProfiles().find((p) => p.id === activeId);
  const safeName = (prof ? prof.name : 'custom_ranges').replace(/[^a-zA-Z0-9_-]/g, '_');
  const blob = new Blob([exportProfileJson(activeId)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.json`;
  a.click();
  URL.revokeObjectURL(url);
  setStatus(`JSONファイル (${safeName}.json) を出力しました。`);
}

async function handleImportJson(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    importProfileJson(await file.text(), file.name.replace(/\.json$/i, ''), globalThis.localStorage);
    refreshProfileSelector();
    loadActiveSeatIntoDraft();
    setStatus(`外部JSON "${file.name}" を読み込み、別名プロファイルとして切り替えました。`);
  } catch (err) {
    setStatus(`JSON読込エラー: ${err.message}`);
  }
  e.target.value = '';
}

async function initRangesPage() {
  try {
    await loadRangesDir('./src/data/ranges');
  } catch (err) {
    setStatus(`基準JSON読込エラー: ${err.message}`);
    return;
  }
  refreshProfileSelector();
  loadActiveSeatIntoDraft();

  document.getElementById('sel-profile-list').addEventListener('change', (e) => {
    setActiveProfileId(e.target.value, globalThis.localStorage);
    refreshProfileSelector();
    loadActiveSeatIntoDraft();
    setStatus('プロファイルを切り替えました(デフォルト設定は保持されています)。');
  });
  document.getElementById('sel-range-view').addEventListener('change', loadActiveSeatIntoDraft);
  document.getElementById('sel-range-stack').addEventListener('change', loadActiveSeatIntoDraft);
  const grid = document.getElementById('matrix-grid');
  grid.addEventListener('mouseover', (e) => { const c = e.target.closest('[data-hand]'); if (c) updateInspector(c.dataset.hand); });
  grid.addEventListener('click', (e) => { const c = e.target.closest('[data-hand]'); if (c) updateInspector(c.dataset.hand); });
  for (const btn of document.querySelectorAll('.btn-mix')) {
    btn.addEventListener('click', () => {
      const [call, raise, jam, fold] = btn.dataset.tup.split(',').map(Number);
      if (call + raise + jam <= 0) draftMap.delete(selectedHand);
      else draftMap.set(selectedHand, { call, raise, jam, fold });
      renderDraftView();
    });
  }
  document.getElementById('btn-save-alias').addEventListener('click', handleSaveAlias);
  document.getElementById('btn-delete-profile').addEventListener('click', () => {
    if (deleteRangeProfile(getActiveProfileId(), globalThis.localStorage)) {
      refreshProfileSelector();
      loadActiveSeatIntoDraft();
      setStatus('選択プロファイルを削除し、デフォルト設定へ戻しました。');
    }
  });
  document.getElementById('btn-export-json').addEventListener('click', handleExportJson);
  document.getElementById('file-import-json').addEventListener('change', handleImportJson);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRangesPage);
else initRangesPage();
