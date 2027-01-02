# docs/spec_data_driven_ui.md - 仕様メモ: データ駆動イベント委譲 & 単一ステートコントローラー

本ファイルは最上位規約 `PRINCIPAL.md` (特に第3条, 第4条, 第8条, 第14条) に基づく確定仕様書である。

---

## 仕様の明確化

* **概要**:
  新規中間ファイルを追加することなく、`index.html` に `data-cmd` / `data-val` / `data-filter` 属性を付与し、`src/app.mjs` を「単一 `state` オブジェクト ＋ `COMMANDS` 辞書 ＋ 親要素の2リスナー(`click` / `change`)一括委譲」のデータ駆動型コントローラーへ刷新する。これにより、今後の機能・UI追加時でも `app.mjs` の肥大化を構造的にゼロに抑える。
* **ステータス**: `完了`

---

## 1. データ駆動コントローラー 3原則 (`src/app.mjs`)
1. **単一 `state` 集約**:
   * 分散していた状態変数を `const state = { pool: [], spot: null, tourney: null, cfg: null, prevId: '', answered: false, total: 0, correct: 0, wasm: false };` の1オブジェクトへ集約する。
2. **`COMMANDS` 辞書テーブルによる動的ディスパッチ**:
   * `const COMMANDS = { NEXT, ANSWER, TOGGLE_RAISE, TAB, RESET };` を定義し、クリック発生時は `COMMANDS[cmd]?.(val, event)` の1行でルーティングする(`if / else` の連鎖を排除)。
3. **親要素への一括イベント委譲 (`Event Delegation`)**:
   * `document.body` に `click` と `change` の2リスナーのみを登録する。
   * `[data-cmd]` 要素のクリックは `COMMANDS` へ自動転送し、`[data-filter]` 要素の変更はすべて `COMMANDS.NEXT()` を発火させる。今後ボタンやフィルタを追加しても `app.mjs` へのリスナー追記を一切不要とする。

---

## 2. HTML属性契約 (`index.html`)
* **フィルタ要素 (`<select>`)**: `data-filter="1"` を付与する(`sel-format`, `sel-profile`, `sel-hero`, `sel-villain`, `sel-tex`)。
* **アクション・操作ボタン**: `data-cmd="..."` と必要に応じて `data-val="..."` を付与する。
  * `FOLD`: `data-cmd="ANSWER" data-val="FOLD"`
  * `CALL`: `data-cmd="ANSWER" data-val="CALL"`
  * `RAISE` トグル: `data-cmd="TOGGLE_RAISE"`
  * `2.2x / 3.0x / ALL-IN`: `data-cmd="ANSWER" data-val="RAISE_2.2X"` 等
  * `タブ切替`: `data-cmd="TAB" data-val="tab-ev"` 等
  * `NEXT`: `data-cmd="NEXT"`
  * `リセット`: `data-cmd="RESET"`

---

## 3. 対象ファイルと検証基準 (`PRINCIPAL.md` 第3条準拠)
* `docs/spec_data_driven_ui.md` (本仕様書・150行以内)
* `tests/data_driven_ui.test.mjs` (新規・150行以内): `index.html` の `data-cmd` / `data-filter` 属性契約と、`src/app.mjs` の行数上限(`<= 95`行)および全コマンドルーティング整合性の単体テスト。
* `index.html` (150行以内): `data-cmd` / `data-val` / `data-filter` 属性の付与。
* `src/app.mjs` (95行以内): データ駆動コントローラーへの刷新。

