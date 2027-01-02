# docs/resume_memo.md - 次回開発再開用・継続メモ (引き継ぎ書)

本ファイルは次回スレッド開始時において、`PRINCIPAL.md` 第1条(メモリ喪失時の事前申告・補充原則)に基づき現在の合意事項・最新コード状態・次回タスクを100%復元するための引き継ぎ書である。

---

## 1. 最上位規約 (`docs/PRINCIPAL.md` 全16条・削除厳禁)
* **第1条 (メモリ喪失時の事前申告・補充原則)**: スレッド切替・コンテキスト圧縮時は推測での編集・出力を一切禁止し、必ず最新コード(`code_bundle.txt`)の補充を依頼してから作業開始する。
* **第2条 (単一パイプライン直結 & 手心補正禁止)**: ロックした不変レンジをそのまま計算パイプラインへ入力し、人間による手心 `if` 文・恣意的な勝率補正を禁止する。
* **第3条 (仕様先行 & テストファースト & 理論事実のOUTPUT検証義務)**: `仕様明確化(完了) -> 仕様書更新 -> テスト設計書更新 -> テストコード更新 -> 本体実装` の順序を厳守する。
* **第4条 (1返信1ファイル全文出力 & 全ファイル150行以内)**: 1返信1ファイルのみ全文出力し、全自作ファイルを150行以内に収める。
* **第14条 (仕様の明確化ゲート)** / **第15条 (`keep-alive.txt` 生存確認と強制ストップ)** / **第16条 (SoA / TypedArray / GCゼロ原則)**。

---

## 2. 現在の完了ステータス (`poker-trainer` 全56テスト オールグリーン)
1. **外部ルールJSON駆動によるGTO Wizard 9-Max MTT 100BB 全16レンジ正統化 (`docs/spec_gtow_ranges.md`)**:
   * `src/data/range_tuning_rules.json` + `src/data/preflop_tables.mjs`: 原本16ファイルを破壊せず起動時にルールJSONを非破壊適用。全席の参加率単調増加(`UTG 11.1% < ... < BTN 42.6%`)および非BTN/非BBの3Bet-or-Fold構造(`callShare <= 35%`)を `tests/gtow_ranges.test.mjs` で検証済み。
2. **有効スタック連動MTTレンジ収縮 & トラップ/リンプ保持 (`docs/spec_stack_shrink.md`)**:
   * `src/core/stack_range_adjuster.mjs`: `60BB+` / `35-59BB` / `35BB未満` に応じローポケット(`22-55`)・低位SCを収縮(`25BB`の`UTG OR`はローポケット除外)しつつ、`AA/KK` トラップコール(`>= 15%`)および `SB` リンプ戦略を保持。
3. **細胞レベル分割 & SoA/TypedArray高速化 & Wasm実効勝率一致**:
   * `src/core/range_tier_classifier.mjs` (4層分類SoA配列分離) + `src/core/tier_solver.mjs` (トップレベルウォームアップ完備) により `3-way EV` 評価 `< 5ms` 基準を安定達成。
   * `src/core/wasm_bridge.mjs` でWasmの `Call EV` からベットレンジに対する実効勝率を逆算し、`eq < reqEq` と `Call EV < 0` を100%一致させた。
4. **メイン画面統合設定 & 4色デッキ & 13x13視覚統一 (`docs/spec_unified_settings.md`)**:
   * `index.html` 上部パネルへ全8設定(`sel-stack`, `sel-stage`, `sel-range-prof` 含む)を集約。
   * 4色デッキ(`s`黒 / `h`赤 / `d`青 / `c`緑)および結果タブ「3.相手13x13図」の比率 `linear-gradient` 表示を適用。
   * `ranges.html` / `src/ranges_app.mjs` に有効スタック帯切替(`100BB / 45BB / 25BB`)を追加し、収縮後の13x13図を目視検証可能に統合。

---

## 3. 次回最優先タスク: 選択肢B (`dual-ai-qa` ローカルAPIブリッジ自律開発アプリ)
* **仕様プロット**: `docs/dual_ai_qa_spec.md`
* **目的**: 人間によるAIのメモリ補充・コピペ・テスト代行・バグ報告コストをゼロにするため、ブラウザUI ＋ Node.js `local_bridge.mjs` で Gemini API を直接叩き、**「最新コード自動添付 -> 静的検査(150行/5層/ASCII物理ゲート) -> 独立AIセカンドオピニオン監査 -> ローカル自動書込 -> `node --test` 自動実行 -> Git自動コミット」** を自律ループさせる専用コックピットを構築する。

---

## 4. 次回スレッド開始時の `code_bundle.txt` 生成コマンド
`spots/*.json` を除外することで全ソース・仕様・テストが約55KB（1ファイル）に収まる。
```powershell
\$root = (Get-Location).Path
\$buf = [System.Text.StringBuilder]::new()
Get-ChildItem -Recurse -File | Where-Object {
    \$_.FullName -notmatch '\\(\.git|\.vscode|node_modules|\.qa_backup|spots)\\' -and
    \$_.Extension -notin @('.wasm', '.png', '.jpg', '.ico', '.ps1') -and
    \$_.Name -notlike '*bundle*.txt'
} | Sort-Object FullName | ForEach-Object {
    \$rel = \(_.FullName.Substring(\)root.Length + 1).Replace('\', '/')
    [void]\$buf.Append("<FILE path=`"$rel`">`n" + (Get-Content $_.FullName -Raw -Encoding UTF8) + "`n</FILE>`n`n")
}
\$buf.ToString() | Out-File -FilePath "code_bundle.txt" -Encoding UTF8
```
