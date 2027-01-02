import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderCardsHtml } from '../src/ui/trainer_view.mjs';
import { buildVerdictMatrix } from '../src/core/verdict_analyzer.mjs';

const html = fs.readFileSync('index.html', 'utf8');
const rangesHtml = fs.readFileSync('ranges.html', 'utf8');
const rangesAppSrc = fs.readFileSync('src/ranges_app.mjs', 'utf8');
const css = fs.readFileSync('styles/style.css', 'utf8');
const appSrc = fs.readFileSync('src/app.mjs', 'utf8');

test('index.html に統合設定パネルの8項目すべてが data-filter="1" 付きで集約されている', () => {
  const requiredSelects = [
    'sel-format',
    'sel-profile',
    'sel-stack',
    'sel-stage',
    'sel-hero',
    'sel-villain',
    'sel-tex',
    'sel-range-prof'
  ];

  for (const id of requiredSelects) {
    const tagRegex = new RegExp(`<select[^>]*id="${id}"[^>]*>`, 'i');
    const match = html.match(tagRegex);
    assert.ok(match, `Missing unified <select id="${id}"> in index.html`);
    assert.ok(match[0].includes('data-filter='), `<select id="${id}"> must include data-filter attribute`);
  }

  for (const val of ['AUTO', '75', '45', '25']) {
    assert.ok(html.includes(`value="${val}"`), `sel-stack must contain option value="${val}"`);
  }
  for (const val of ['EARLY', 'MID', 'BUBBLE', 'FT']) {
    assert.ok(html.includes(`value="${val}"`), `sel-stage must contain option value="${val}"`);
  }
});

test('4色デッキ & 13x13比率グラデーション: 全4スート色分けと勝敗比率グラデーションが生成される', () => {
  const rendered = renderCardsHtml(['As', 'Kh', 'Qd', 'Jc']);
  for (const cls of ['suit-s', 'suit-h', 'suit-d', 'suit-c']) {
    assert.ok(rendered.includes(cls), `Card render must include ${cls}`);
    assert.ok(css.includes(`.card.${cls}`), `styles/style.css must define .card.${cls}`);
  }

  const cells = buildVerdictMatrix({
    board: ['Qc', '2d', 'Th', '8s', 'Qh'],
    hero: ['Ad', 'Qs'],
    villainRange: ['TT', 'KQs']
  });
  const ttCell = cells.find((c) => c.label === 'TT');
  const kqsCell = cells.find((c) => c.label === 'KQs');
  assert.ok(ttCell.bgStyle.includes('linear-gradient'), 'Verdict cell must use linear-gradient');
  assert.ok(kqsCell.bgStyle.includes('linear-gradient'), 'Verdict cell must use linear-gradient');
});

test('ranges.html & ranges_app.mjs: 有効スタック帯切替 (100 / 45 / 25) が直結している', () => {
  assert.ok(rangesHtml.includes('id="sel-range-stack"'), 'ranges.html must have sel-range-stack');
  for (const val of ['100', '45', '25']) {
    assert.ok(rangesHtml.includes(`value="${val}"`), `sel-range-stack must have option ${val}`);
  }
  assert.ok(rangesAppSrc.includes('sel-range-stack'), 'ranges_app.mjs must read sel-range-stack');
  assert.ok(appSrc.split('\n').length <= 95, 'app.mjs must stay <= 95 lines');
});
