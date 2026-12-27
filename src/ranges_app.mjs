import { getMatchupRanges, getRangeComboCount } from './data/preflop_tables.mjs';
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
  const [matchupKey, side] = val.split(':');
  const matchup = getMatchupRanges(matchupKey);
  const rangeList = side === 'H' ? matchup.heroRange : matchup.villainRange;
  const posLabel = side === 'H' ? `${matchup.heroPos} (Hero)` : `${matchup.villainPos} (Villain)`;

  const combos = getRangeComboCount(rangeList);
  const pct = ((combos / 1326) * 100).toFixed(1);

  document.getElementById('range-summary').textContent =
    `100BB:100BB | ${posLabel} -> ${rangeList.length}ハンド種 / ${combos}コンボ (${pct}%)`;
  document.getElementById('range-raw-text').value = rangeList.join(', ');
  renderMatrixGrid(rangeList);
}

function initRangesPage() {
  document.getElementById('sel-range-view').addEventListener('change', updateRangeView);
  updateRangeView();
}

window.addEventListener('DOMContentLoaded', initRangesPage);
