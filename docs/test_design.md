# docs/test_design.md - テスト設計書 (Wasm OOP/IP完全正常化 & 混合戦略・スタック収縮・全16レンジ正統版)

本ファイルは最上位規約 `PRINCIPAL.md` (特に第2条: 手心補正禁止、第3条: テストファースト & 理論事実のOUTPUT検証義務) に基づき、全モジュールの品質保証基準と網羅テストを定義する。

---

## 1. テスト実行環境と基本方針
* **実行基盤**: Node.js 標準テストランナー (`node --test tests/*.test.mjs`) および標準アサーション (`node:assert/strict`) のみを使用(外部ライブラリ不使用)。
* **理論事実のOUTPUT検証義務**: 形式チェック(型・配列長)だけでなく、トーナメント総チップ不変の法則、ストラクチャ間(`LONG > TURBO`)の残りBB単調性、賞金3モデル(`TOP_HEAVY` / `STANDARD` / `FLAT`)の配分整合性とICMリスクプレミアム上昇、ポットコミット後のリバー残りスタック＆SPR物理整合性、GTO Wizard型行動内訳(`call + raise + jam + fold === 1.0`)の保存則、そしてWasmソルバーのOOP/IP両方向行動ツリー整合性と複数ベットサイズ分離をOUTPUTの真実としてアサートする。

---

## 2. 既存コア・Wasm・カスタムレンジ網羅テスト (継続保証)
* **9-Max 全9席マスターレンジ & ノーキャップ検証 (`tests/core.test.mjs`)**: 全169ハンドとコンボ総数一致、有効36ペア席順整合性、ノーキャッププレミアム帯保持(`call > 0` or `raise > 0`)。
* **4層レンジ分類 & ノードロック & 3択EV検証 (`tests/tier_solver.test.mjs`)**: ベットサイズ連動ポラライズ(`B <= 0.50` マージ vs `B >= 0.75` ポラライズ)、相手タイプによる判断反転(`NIT_PASSIVE` -> `FOLD` / `LAG_AGGRO` -> `CALL`)。
* **Wasmソルバー網羅・監査テスト (`tests/wasm_range.test.mjs`, `tests/wasm_exhaustive.test.mjs`, `tests/wasm_usage.test.mjs`)**:
  * **OOP/IP両方向の行動ツリー整合性**: `Hero = OOP` (`BB vs BTN`, OOP Check -> IP Bet -> OOP判断) および `Hero = IP` (`HJ vs SB`, OOP Bet -> IP判断) の双方で `current_player()` と確定解(`+15BB / -5BB / +5BB`)が100%一致すること。
  * **複数ベットサイズ分離 (`33%, 50%, 75%, 100%`)**: フルハウス等のナッツ級が大ベットへ流れ、33%ブロックベットに対して高いフラッシュ(`8s7s` on `6s5s5dJsTs`)がバリューレイズ(`RAISE` EV > `CALL` EV)を選択すること。
* **データ差し込みローダー & カスタムレンジ切替 (`tests/spot_loader.test.mjs`, `tests/custom_range.test.mjs`, `tests/verdict_analyzer.test.mjs`)**: 50スポット検証、15ms/5ms性能基準、別名プロファイル保存・JSON入出力。

---

## 3. トーナメント設計 & ポットコミット整合テスト (`tests/tourney_model.test.mjs`)
* **参加規模3種 (`3000` / `300` / `100` 人) & 総チップ不変検証**:
  * 初期スタック(`LONG/TURBO`: `50,000`点、`HIGH_ROLLER`: `100,000`点)と参加規模から算出される総チップ量(`totalChips`)が全レベルを通じて不変であり、`avgStack = Math.floor(totalChips / playersLeft)` と `avgBb = avgStack / bb` が厳密に一致すること。
  * ITM人数が上位 `12.5%` (`3000 -> 375位`, `300 -> 38位`, `100 -> 13位`) として正しく連動すること。
* **ストラクチャ3種 (`LONG` / `TURBO` / `HIGH_ROLLER`) の残りBB単調性**:
  * 同一の残存人数率(例: バブル付近・ファイナルテーブル付近)において、必ず `TURBO の avgBb < LONG の avgBb` が成立すること。
* **ポットコミット & リバー残りスタック・SPR物理整合性 (`computeRiverCommitState`)**:
  * ハンド開始時スタック(`startHeroBb`, `startVillainBb`)からプリフロップ〜ターン投入分(`actualPotBb / 2`)が正確に差し引かれ、`riverHeroBb + actualPotBb / 2 === startHeroBb` が成立すること。
* **賞金分配3モデル (`TOP_HEAVY` / `STANDARD` / `FLAT`) & ICMリスクプレミアム**:
  * 優勝賞金比率 `TOP_HEAVY > STANDARD > FLAT`、ミニマムITM比率 `FLAT > STANDARD > TOP_HEAVY`、カバーされている側のバブルICM上昇(`Req_EQ_ICM > Req_EQ_cEV`)を検証する。

---

## 4. GTO Wizard型 混合戦略・1席1ファイル・継承テスト (`tests/mixed_range.test.mjs`)
* **1席1ファイル分割ロード & 確率保存則 (`call + raise + jam + fold === 1.0`)**:
  * `src/data/ranges/` 配下の全16ファイル(`or_*.json`, `def_*.json`)が150行以内でロードされ、全9席(`OR` / `DEF`)の全個別ハンドについて4アクション割合の和が `1.0` に一致すること。
* **JSONオーバーライド (`extends`) 継承の厳密性**:
  * `"extends": "9MAX_100BB"` を持つ差分JSONをインポート/適用した際、指定したハンドのタプルのみが上書きされ、未記載ハンドは親レンジの値を無損失で継承し、親レンジ本体は破壊されないこと。

---

## 5. 有効スタック収縮 & 統合UI・13x13視覚統一・レンジ表スタック確認テスト
* **GTO Wizard 9-Max UTG & 有効スタック連動MTTレンジ収縮 (`tests/stack_shrink.test.mjs`)**:
  * `100BB -> 45BB -> 25BB` で参加コンボ重みが単調減少し、`22-55` のコールおよび `25BB` ショート帯の `OR` ローポケット(`22-55`)・低位SC(`76s`以下)が除外(`0`)される一方、`AA/KK` トラップコール(`>= 15%`)および `SB` リンプ戦略が保護されることをアサートする。
* **データ駆動コントローラー契約 (`tests/data_driven_ui.test.mjs`)**:
  * `index.html` の全 `data-cmd` 属性が `app.mjs` の `COMMANDS` と一致し、`app.mjs` が `<= 95` 行に収まっていることを検証する。
* **統合設定・4色デッキ・13x13比率グラデーション・レンジ表スタック切替 (`tests/unified_settings.test.mjs`)**:
  * `index.html` の統合設定8項目(`sel-stack`, `sel-stage`, `sel-range-prof` 含む)、4色デッキ(`suit-s/h/d/c`)、`buildVerdictMatrix` の比率 `linear-gradient` 生成、および `ranges.html` の `sel-range-stack` (`100 / 45 / 25`) と `ranges_app.mjs` のスタック連動描画を検証する。

---

## 6. GTO Wizard 9-Max MTT 100BB 全16レンジ正統性テスト (`tests/gtow_ranges.test.mjs`)
* **全席オープン参加率の単調増加 (`UTG < UTG+1 < UTG+2 < LJ < HJ < CO < BTN`)**:
  * 1326コンボに対する実効参加率(`(call + raise + jam) * combos / 1326`)が `UTG` 約11-13% から `BTN` 約41-46% まで厳密に単調増加し、`SB` がリンプ(`call > 0`)＋レイズの混合戦略を持つこと。
* **非BTN・非BBの3Bet-or-Fold構造 (`UTG+1`, `UTG+2`, `LJ`, `HJ`, `CO`, `SB`)**:
  * 後ろにアクションが残る席の `DEF` ではフラットコール(`call`)比率が全参加重みの `35%以下` に抑制され、`BTN DEF` と `BB DEF` だけが広いフラットコールレンジとノーキャップトラップコール(`AA/KK`)を持つことをアサートする。
