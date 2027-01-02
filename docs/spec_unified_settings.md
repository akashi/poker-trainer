# docs/spec_unified_settings.md - 仕様メモ: 全設定集約 & 4色デッキ & 13x13視覚統一 & レンジ表スタック確認

本ファイルは最上位規約 `PRINCIPAL.md` (特に第2条, 第3条, 第4条, 第14条) に基づく確定仕様書である。

---

## 仕様の明確化

* **概要**:
  1. メイン画面(`index.html`)と別画面(`tourney.html`)に分離していた出題・状況設定を、メイン画面上部の折りたたみパネル(`#filter-panel`)1箇所へ完全集約する。
  2. スート見間違いを防ぐ4色デッキ(`s`黒 / `h`赤 / `d`青 / `c`緑)を適用し、結果タブ「3.相手13x13図」を `ranges.html` と同じ比率グラデーション(緑＝勝ち割合 / 黄＝引分 / 赤＝負け割合 / 暗色＝レンジ外)に統一する。
  3. レンジカスタマイズ画面(`ranges.html`)にも有効スタック帯選択(`sel-range-stack`: `100BB / 45BB / 25BB`)を追加し、動的に収縮するレンジ表を13x13図で直接目視確認できるようにする。
* **ステータス**: `完了`

---

## 1. メイン画面 (`index.html`) 統合設定パネル仕様
すべての `<select>` に `data-filter="1"` を付与し、`app.mjs` の単一イベント委譲で即時出題(`serveNextSpot`)へ直結する(追加リスナー0行)。

| 項目ID | ラベル・役割 | 選択肢 | パイプライン連動 |
| :--- | :--- | :--- | :--- |
| `sel-format` | テーブル人数 | `9MAX`, `6MAX`, `3MAX`, `2MAX` | 有効席順ペアフィルタ |
| `sel-profile` | 相手タイプ | `GTO_EQ`, `NIT_PASSIVE`, `LAG_AGGRO`, `STATION_MERGE` | 4層ノードロック倍率 |
| `sel-stack` | 有効スタック | `AUTO`(大会連動), `75`(ディープ), `45`(ミドル), `25`(ショート) | `adjustStrategyByEffStack` 直接入力 |
| `sel-stage` | 進行ステージ | `EARLY`(Lv.5), `MID`(Lv.13), `BUBBLE`(Lv.16/ICM圧), `FT`(Lv.21) | `computeTourneyState` 連動 |
| `sel-hero` | Heroポジション | `ALL`, `UTG`..`BB` | 出題フィルタ |
| `sel-villain` | 相手ポジション | `RANDOM`, `UTG`..`BB` | 出題フィルタ |
| `sel-tex` | テクスチャ | `ALL`, `TEX_01`..`TEX_07` | ボード種別フィルタ |
| `sel-range-prof` | 使用レンジ | `default` + 保存済みカスタムプロファイル一覧 | `setActiveProfileId` 連動 |

---

## 2. 4色デッキ & 13x13比率グラデーション統一仕様
1. **4色デッキ (`trainer_view.mjs` / `styles/style.css`)**:
   * `s`(スペード): `suit-s` (`#0f172a` 黒) / `h`(ハート): `suit-h` (`#dc2626` 赤) / `d`(ダイヤ): `suit-d` (`#2563eb` 青) / `c`(クラブ): `suit-c` (`#15803d` 緑)。
2. **結果タブ「3.相手13x13図」比率グラデーション (`verdict_analyzer.mjs` / `trainer_view.mjs`)**:
   * 単色塗りを廃止し、`ranges.html` と同じ `linear-gradient` ゲージバー（緑 `#16a34a` = 勝ち割合 / 黄 `#eab308` = 引分 / 赤 `#dc2626` = 負け割合 / 暗色 `#0f172a` = レンジ外）と内訳ツールチップを描画する。

---

## 3. レンジ表画面 (`ranges.html` / `src/ranges_app.mjs`) スタック帯目視確認仕様
* `ranges.html` に `<select id="sel-range-stack">` (`100` / `45` / `25`) を配置し、`ranges_app.mjs` の `loadActiveSeatIntoDraft()` から `getSeatStrategyMap(seat, mode, stackBb)` を呼び出して収縮後の13x13戦略マトリクスを即時描画する。

---

## 4. 実装・テスト対象ファイル (各150行以内)
* `docs/spec_unified_settings.md` (本確定仕様書)
* `tests/unified_settings.test.mjs`: 統合設定8項目、4色デッキ、`verdict_analyzer` 比率グラデーション、および `ranges.html` スタック切替の検証。
* `index.html`, `styles/style.css`, `src/app.mjs`, `src/core/verdict_analyzer.mjs`, `src/ui/trainer_view.mjs`, `ranges.html`, `src/ranges_app.mjs`

