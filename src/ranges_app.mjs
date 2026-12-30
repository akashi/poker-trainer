import { loadRangesJson, getSeatRange, getRangeComboCount } from './data/preflop_tables.mjs';
import { buildMatrixCells } from './core/range_matrix.mjs';

function renderMatrixGrid(rangeList) {
  const cells = buildMatrixCells(rangeList);
  const grid = document.getElementById('matrix-grid');
  grid.innerHTML = cells
    .map((c) => `<div class="${c.isInRange ? 'cell in-range' : 'cell'}">${c.label}</div>`)
    .join('');
}

function updateRangeView() {
  const val = document.getElementById('sel-range-view').value;
  const [seat, mode] = val.split(':');
  const rangeList = getSeatRange(seat, mode);
  const combos = getRangeComboCount(rangeList);
  const pct = ((combos / 1326) * 100).toFixed(1);

  document.getElementById('range-summary').textContent =
    `9-Max 100BB | ${seat} (${mode}) -> ${rangeList.length}ハンド種 / ${combos}コンボ (${pct}%)`;
  document.getElementById('range-raw-text').value = rangeList.join(', ');
  renderMatrixGrid(rangeList);
}

async function initRangesPage() {
  try {
    await loadRangesJson('./data/ranges_9max.json');
  } catch (err) {
    document.getElementById('range-summary').textContent = `JSON読込エラー: ${err.message}`;
    return;
  }
  document.getElementById('sel-range-view').addEventListener('change', updateRangeView);
  updateRangeView();
}

window.addEventListener('DOMContentLoaded', initRangesPage);
