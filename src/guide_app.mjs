import { THEORY_REFS } from './data/theory_refs.mjs';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTheoryRefs() {
  const container = document.getElementById('theory-ref-list');
  if (!container) return;

  container.innerHTML = THEORY_REFS.map((ref) => {
    const title = escapeHtml(ref.title);
    const formula = escapeHtml(ref.formula);
    const summary = escapeHtml(ref.summary);
    const sourceName = escapeHtml(ref.sourceName);
    const url = escapeHtml(ref.url);

    return [
      '<div style="background:#0f172a;border:1px solid #334155;border-radius:8px;padding:10px;margin-bottom:10px;">',
      `  <div style="font-size:13px;font-weight:800;color:#38bdf8;margin-bottom:4px;">${title}</div>`,
      `  <div class="formula-tag" style="margin-bottom:6px;text-align:left;">${formula}</div>`,
      `  <div style="font-size:12px;color:#e2e8f0;margin-bottom:6px;">${summary}</div>`,
      `  <div style="font-size:11px;color:#94a3b8;">出典: ${sourceName} (${url})</div>`,
      '</div>'
    ].join('\n');
  }).join('\n');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', renderTheoryRefs);
} else {
  renderTheoryRefs();
}
