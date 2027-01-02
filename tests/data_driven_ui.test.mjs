import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('index.html', 'utf8');
const appSrc = fs.readFileSync('src/app.mjs', 'utf8');

test('src/app.mjs は 95行以内の極薄データ駆動コントローラーに収まっている', () => {
  const lineCount = appSrc.split('\n').length;
  assert.ok(lineCount <= 95, `app.mjs must be <= 95 lines, got ${lineCount}`);
  assert.ok(appSrc.includes('const state ='), 'Single state object must exist');
  assert.ok(appSrc.includes('const COMMANDS ='), 'COMMANDS dispatch table must exist');
});

test('index.html の全 data-cmd 属性が app.mjs の COMMANDS と100%一致する', () => {
  const cmdMatches = [...html.matchAll(/data-cmd="([A-Z_]+)"/g)].map((m) => m[1]);
  const uniqueCmds = [...new Set(cmdMatches)];

  assert.ok(uniqueCmds.length >= 5, 'Expected at least 5 distinct data-cmd attributes');
  for (const cmd of uniqueCmds) {
    const pattern = new RegExp(`\\b${cmd}\\s*:`);
    assert.ok(pattern.test(appSrc), `COMMANDS table is missing handler for data-cmd="${cmd}"`);
  }
});

test('index.html の全条件フィルタ select に data-filter 属性が付与されている', () => {
  const filterIds = ['sel-format', 'sel-profile', 'sel-hero', 'sel-villain', 'sel-tex'];
  for (const id of filterIds) {
    const tagRegex = new RegExp(`<select[^>]*id="${id}"[^>]*>`, 'i');
    const match = html.match(tagRegex);
    assert.ok(match, `Missing <select id="${id}">`);
    assert.ok(match[0].includes('data-filter='), `<select id="${id}"> must have data-filter attribute`);
  }
});

test('主要アクションボタンの data-val 値が正規アクション・タブIDと一致する', () => {
  const validAnswers = new Set(['FOLD', 'CALL', 'RAISE_2.2X', 'RAISE_3.0X', 'RAISE_ALLIN']);
  const answerPairs = [...html.matchAll(/data-cmd="ANSWER"\s+data-val="([^"]+)"/g)];
  assert.equal(answerPairs.length, 5, 'Expected 5 ANSWER buttons (FOLD, CALL, 3 RAISE sizes)');
  for (const [, val] of answerPairs) {
    assert.ok(validAnswers.has(val), `Invalid ANSWER data-val: ${val}`);
  }

  const tabPairs = [...html.matchAll(/data-cmd="TAB"\s+data-val="([^"]+)"/g)];
  assert.equal(tabPairs.length, 3, 'Expected 3 TAB buttons');
  for (const [, val] of tabPairs) {
    assert.ok(['tab-ev', 'tab-hands', 'tab-matrix'].includes(val), `Invalid TAB data-val: ${val}`);
  }
});

