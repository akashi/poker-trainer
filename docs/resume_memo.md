# docs/resume_memo.md - 次回開発再開用・継続メモ (引き継ぎ書)

本ファイルは次回スレッド(またはセッション再開時)において、`PRINCIPAL.md` 第1条(メモリ喪失時の事前申告・補充原則)に基づき現在の合意事項・最新コード状態・次回タスクを100%復元するための引き継ぎ書である。

---

## 1. 絶対遵守の最上位ルール (PRINCIPAL.md)
* **第1条 (メモリ喪失時の事前申告・補充原則)**: スレッド切替・コンテキスト圧縮時は推測での編集を一切禁止し、必ず `project_bundle.txt` を読み込んでから作業開始する。
* **第2条 (単一パイプライン直結 & 手心補正禁止)**: 不変レンジをそのまま計算パイプラインへ入力し、人間による手心 `if` 文・恣意的な係数を書かない。
* **第3条 (仕様先行 & テストファースト & 回帰テスト徹底)**: 仕様書 -> テストコード -> 本体実装の順を厳守し、バグ修正時は必ず回帰テストを追加する。
* **第4条 (1返信1ファイル全文出力 & 全ファイル150行以内)**: 1返信1ファイルのみ全文出力し、全自作ファイルを150行以内に収める。

---

## 2. 現在の完了ステータス (Phase 1 完了・実機確認済み)
* **アーキテクチャ**: 品質ゲート付き動的バリエーション生成(`src/core/spot_generator.mjs`) + 厳選7対決マスターレンジ(`src/data/preflop_tables.mjs`) + 厳密組み合わせ論(`src/core/combinatorics.mjs`, `equity_calc.mjs`) + Wasm CFRソルバー検証(`src/core/wasm_bridge.mjs`, `combos_1326`) + ゼロスクロール片手UI(`index.html`, `src/app.mjs`, `styles/style.css`)。
* **全テスト完備 (`node --test tests/*.test.mjs`)**:
  * `tests/core.test.mjs`: 役判定・組み合わせ論・全7対決x全13ポケットペア(91パターン)ノーキャップ検証(`Regression-05`)。
  * `tests/generator.test.mjs`: テクスチャ7分類境界・全49通りリスト条件100%厳守(`Regression-01`)・連続20回同一盤面ゼロ(`Regression-02`)。
  * `tests/wasm_range.test.mjs`: 全169ハンド1対1検証・1326死に札除外・Wasmソルバー検証。
  * `tests/audit_simulation.test.mjs`: オーバーベット`AA/AK`完全保持(`Regression-03`)・`BB_VS_BTN x TEX_01`空回り解消(`Regression-04`)・245パターン(7対決x7テクスチャx5ベットサイズ)全数監査・Wasm一致検証。

---

## 3. 次回スレッドのタスク: Phase 2 実装 (スタック調整 & 3バケットレンジ)

### 合意済みの設計方針 (動的削り禁止 -> 静的3バケット方式)
スタック深度によるプリフロップレンジ変化は「100BBからの動的計算削り」を禁止し、以下の**静的3バケットテーブル**として `src/data/preflop_tables.mjs` に定義する。
1. **`DEEP_100` (60BB .. 100BB+)**: ローポケット(`22+`)・スーテッドコネクタ(`54s+`)フル採用(現行テーブル)。
2. **`MID_50` (35BB .. 59BB)**: 最下層のローコネクタ・ボトムペアを一部削減、`Axs` ブロッカー維持。
3. **`SHORT_30` (15BB .. 34BB)**: インプライドオッズ狙いの投機的ハンド(`22-44`, `54s`, `64s`等)を削減、ハイカード・ブロッカー重視へ移行。

### Phase 2 実装順序 (規約第3条厳守: 1返信1ファイル全文・150行以内)
1. **Step 1 (仕様更新)**: `docs/phase2_spec.md` の更新(静的3バケット定義・UI操作仕様・有効スタックによるオールイン丸め `actual_bet = Math.min(pot * B, effStack)` 明文化)。
2. **Step 2 (テスト設計 & テストコード)**: `docs/test_design.md` 更新 -> `tests/ranges.test.mjs` 新規作成(3バケット切替検証・オールイン丸めによる `Req_EQ` 低下検証)。
3. **Step 3 (本体実装)**:
   * `src/data/preflop_tables.mjs` (`DEEP_100` / `MID_50` / `SHORT_30` 静的テーブル追加)
   * `src/core/equity_calc.mjs` (有効スタック `effStack` 入力時のオールイン丸め処理統合)
   * `index.html` / `src/app.mjs` / `styles/style.css` (ゼロスクロールを維持したコンパクトなスタック選択UI追加)

---

## 4. 次回スレッド開始時の手順 (コピペ用)

### Step A: 最新コード一括バンドル生成 (PowerShell)
```powershell
$root = (Get-Location).Path
Get-ChildItem -Recurse -File | Where-Object {
    $_.FullName -notmatch '\\(\.git|\.vscode|node_modules)\\' -and
    $_.Extension -notin @('.wasm', '.png', '.jpg', '.ico') -and
    $_.Name -ne 'project_bundle.txt'
} | ForEach-Object {
    $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
    "<FILE path=`"$rel`">"
    Get-Content $_.FullName -Raw -Encoding UTF8
    "</FILE>`n"
} | Out-File -FilePath project_bundle.txt -Encoding UTF8
```

### Step B: AIへの初回プロンプト
```text
1. 添付の project_bundle.txt をすべて読み込み、docs/PRINCIPAL.md (全11条) を厳守すること。
2. docs/resume_memo.md の「3. 次回スレッドのタスク: Phase 2 実装」に従い、Step 1 (docs/phase2_spec.md の更新) から 1返信1ファイル全文出力・150行以内で進めること。
```
