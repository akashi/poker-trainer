import {
  DEFAULT_PROFILE_ID,
  loadRangesJson,
  expandRangeSpec,
  getSeatRange,
  getRangeComboCount,
  listRangeProfiles,
  getActiveProfileId,
  setActiveProfileId,
  saveNamedRangeProfile,
  deleteRangeProfile,
  exportProfileJson,
  importProfileJson
} from './data/preflop_tables.mjs';
import { buildMatrixCells, normalizeHandNotation } from './core/range_matrix.mjs';

let draftHands = new Set();

function parseRawTokens(rawText) {
  const tokens = String(rawText || '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  return new Set(expandRangeSpec(tokens).map(normalizeHandNotation).filter(Boolean));
}

function setStatus(msg) {
  document.getElementById('profile-status').textContent = msg;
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

function renderDraftView(syncTextarea = true) {
  const [seat, mode] = document.getElementById('sel-range-view').value.split(':');
  const list = [...draftHands];
  const combos = getRangeComboCount(list);
  const pct = ((combos / 1326) * 100).toFixed(1);
  document.getElementById('range-summary').textContent =
    `${seat} (${mode}) -> ${list.length}ハンド種 / ${combos}コンボ (${pct}%)`;
  if (syncTextarea) document.getElementById('range-raw-text').value = list.join(', ');

  const cells = buildMatrixCells(list);
  const grid = document.getElementById('matrix-grid');
  grid.innerHTML = cells
    .map((c) => `<div class="${c.isInRange ? 'cell in-range' : 'cell'}" data-hand="${c.label}">${c.label}</div>`)
    .join('');
}

function loadActiveSeatIntoDraft() {
  const [seat, mode] = document.getElementById('sel-range-view').value.split(':');
  draftHands = new Set(getSeatRange(seat, mode));
  renderDraftView(true);
}

function handleSaveAlias() {
  const [seat, mode] = document.getElementById('sel-range-view').value.split(':');
  const rawName = document.getElementById('inp-profile-name').value.trim();
  const activeId = getActiveProfileId();
  const currentProf = listRangeProfiles().find((p) => p.id === activeId);
  const isOverwrite = currentProf && !currentProf.isDefault && currentProf.name === rawName;
  const saveName = rawName || `${seat}_${mode}_Custom`;

  const partial = { OR: {}, DEF: {} };
  partial[mode][seat] = [...draftHands];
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
    const text = await file.text();
    const baseName = file.name.replace(/\.json$/i, '');
    importProfileJson(text, baseName, globalThis.localStorage);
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
    await loadRangesJson('./src/data/ranges_9max.json');
  } catch {
    try { await loadRangesJson('./data/ranges_9max.json'); } catch (err) {
      setStatus(`基準JSON読込エラー: ${err.message}`);
      return;
    }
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
  document.getElementById('matrix-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-hand]');
    if (!cell) return;
    const h = cell.dataset.hand;
    if (draftHands.has(h)) draftHands.delete(h);
    else draftHands.add(h);
    renderDraftView(true);
  });
  document.getElementById('range-raw-text').addEventListener('input', (e) => {
    draftHands = parseRawTokens(e.target.value);
    renderDraftView(false);
  });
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

window.addEventListener('DOMContentLoaded', initRangesPage);
