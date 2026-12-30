# docs/resume_memo.md - 次回開発再開用・継続メモ (引き継ぎ書)

本ファイルは次回スレッド開始時において、`PRINCIPAL.md` 第1条(メモリ喪失時の事前申告・補充原則)に基づき現在の合意事項・最新コード状態・新Wasmソルバー仕様・次回タスクを100%復元するための引き継ぎ書である。

---

## 1. 絶対遵守の最上位ルール (PRINCIPAL.md 全11条)
* **第1条 (メモリ喪失時の事前申告・補充原則)**: スレッド切替・コンテキスト圧縮時は推測での編集を一切禁止し、必ず `project_bundle.txt` を読み込んでから作業開始する。
* **第2条 (単一パイプライン直結 & 手心補正禁止)**: 人間による手心 `if` 文・恣意的な勝率補正を禁止し、相手プロファイル・有効スタック・ICM状況はすべて純粋な期待値・ソルバーパイプラインのみで算出する。
* **第3条 (仕様先行 & テストファースト & 回帰テスト徹底)**: 仕様書 -> テストコード -> 本体実装の順を厳守し、既存テストの合格基準を緩めない。
* **第4条 (1返信1ファイル全文出力 & 全ファイル150行以内)**: 1返信1ファイルのみ全文出力し、全自作ファイルを150行以内に収める。
* **第5条 (完全スタンドアロン)**: 外部CDN・外部API通信を一切行わずローカル完結で動作する。

---

## 2. 本日の完了ステータス (2026-12-30)
1. **仕様・テスト設計の刷新 (`docs/phase1_spec.md`, `docs/test_design.md`)**:
   * **9-Max 全9席ヘッズアップ直接生成**: 席順インデックス(`0:UTG .. 8:BB`)比較による有効36ペア直接生成(マルチウェイ除外)、残り人数・Avg BB連動。
   * **一貫ストーリー思考(4幕構造) & 4層レンジ分類**: 第1層(ナッツ) / 第2層(強マージナル: `B <= 0.50` のみ含み `B >= 0.75` ポラライズ時は除外) / 第3層(弱マージナル) / 第4層(ゴミ・ミスドロー)。
   * **相手プロファイル(ノードロック) & 3択判定**: `GTO_EQ`, `NIT_PASSIVE`, `LAG_AGGRO`, `STATION_MERGE` および `FOLD / CALL / RAISE(2.2x / 3.0x / ALL-IN)`。
   * **高視認性・折りたたみUI**: 最小フォント `14px`、重要数値 `18px+`、高コントラスト色強調、`<details>` 折りたたみによるボード・アクション最大化。
2. **外部JSONデータ分離 & フロントエンド実装**:
   * `data/ranges_9max.json` (ノーキャップ全プレミアム完備) + `src/data/preflop_tables.mjs`
   * `data/spots/tex01_dry.json` .. `tex07_superwet.json` (初期49スポット) + `src/data/spot_loader.mjs`
   * `src/core/tier_solver.mjs`, `src/data/theory_refs.mjs`, `index.html`, `styles/style.css`, `src/app.mjs`, `ranges.html`, `src/ranges_app.mjs`, `guide.html`
3. **本物の Discounted CFR Wasm ソルバー (`wasm-postflop` / `solver-st`) ビルド＆配置完了**:
   * `poker-trainer/vendor/` に `solver.js`, `solver_bg.wasm`, `solver.d.ts`, `solver_bg.wasm.d.ts`, `LICENSE_POSTFLOP_SOLVER` を配置済み(AGPL-3.0)。

---

## 3. 新Wasmソルバー (`vendor/solver.js`) 確定済み I/F 仕様
* **クラス・主要メソッド**: `GameManager.new()` -> `init(oop_range, ip_range, board, starting_pot, effective_stack, ...)` -> `allocate_memory(false)` -> `solve_step(iter)` -> `finalize()` -> `get_results()`
* **`get_results()` (`Float64Array`) のメモリレイアウト (確定済み)**:
  * `N0 = private_cards(0).length / 2`, `N1 = private_cards(1).length / 2`, `cur = current_player() === 'OOP' ? 0 : 1`, `N_cur = cur === 0 ? N0 : N1`, `A = num_actions()`
  * `[0..2]`: `potOop`, `potIp`, `isEmptyFlag`
  * 以降順に: `weights[0](N0)`, `weights[1](N1)`, `normWeights[0](N0)`, `normWeights[1](N1)`, `equity[0](N0)`, `equity[1](N1)`, `ev[0](N0)`, `ev[1](N1)`, `eqr[0](N0)`, `eqr[1](N1)`
  * 末尾2ブロック(非ターミナル・非チャンスノード時): `strategy` (`A * N_cur` 要素: `a * N_cur + i`) -> `expected_values_detail` (`A * N_cur` 要素: `a * N_cur + i` がアクション `a` の厳密EV)

---

## 4. 次回スレッドのタスク順序 (1返信1ファイル全文・150行以内)
1. **`src/guide_app.mjs` 新規作成 (約20行)**: `guide.html` の CSP に準拠して `THEORY_REFS` 理論エビデンス辞書を描画する。
2. **`src/core/wasm_bridge.mjs` 新規Wasmソルバー対応へ全面刷新**: `vendor/solver.js` (`GameManager`) を初期化し、カードID(`0..51`)変換・リバーサブゲーム構築・相手タイプ(ノードロック重み)・Heroコンボの `Fold / Call / Raise` 各EV＆戦略抽出を実装する。
3. **`tests/wasm_range.test.mjs` 更新 & 全テスト実行**: `node --test tests/*.test.mjs` で全テスト(新ソルバー接続・性能 `< 15ms`・4層・9-Max全9席)のグリーンを確認し、`src/app.mjs` へ統合する。

---

## 5. 次回スレッド開始時の手順 (コピペ用)
```powershell
$root = (Get-Location).Path
Get-ChildItem -Recurse -File | Where-Object {
    $_.FullName -notmatch '\\(\.git|\.vscode|node_modules)\\' -and
    $_.Extension -notin @('.wasm', '.png', '.jpg', '.ico') -and
    $_.Name -ne 'project_bundle.txt'
} | ForEach-Object {
    $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
    "<FILE path=`"\$rel`">"
    Get-Content $_.FullName -Raw -Encoding UTF8
    "</FILE>`n"
} | Out-File -FilePath project_bundle.txt -Encoding UTF8
```
