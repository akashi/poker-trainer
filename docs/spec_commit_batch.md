# docs/spec_commit_batch.md - 仕様メモ: ポットコミット連動 & パターン別バッチ生成

本ファイルは `PRINCIPAL.md` 第14条に基づき、ユーザーとAIのイメージを一致させた確定仕様メモである。

---

## 仕様の明確化

* **概要**:
  1. ハンド開始時スタック(`startHeroBb`, `startVillainBb`)からプリフロップ〜ターンでポットへコミットしたチップ量を差し引き、リバー開始時の残りスタック(`riverHeroBb`, `riverVillainBb`)とSPR(スタック・ポット比)を物理矛盾なく算出する。
  2. フォーマット(`9MAX / 6MAX / 3MAX / 2MAX`)・スタック帯・カスタムレンジに応じたパターン別スポットバッチ生成を整備する。
* **ステータス**: `完了`

---

## 1. ポットコミット & SPR(スタック・ポット比)の物理整合性
* **基本原則 (コミット考慮)**:
  * トーナメント設計画面で決まる `heroBb` / `villainBb` は **「そのハンド開始時の保有BB」** とする。
  * プリフロップ〜ターンを経由してリバーに到達した時点で、双方のスタックから **`actualPotBb / 2` ずつが既にポットへコミット済み** である。
  * 開始時有効スタックが浅い場合、リバー到達前にオールインにならないよう、リバー到達ポット額を `actualPotBb = Math.min(rawPotBb, Number((startEffBb * 1.1).toFixed(1)))` とし、双方の投入額 `committedEach = actualPotBb / 2` を差し引いてリバー開始時残りスタックを算出する：
    * `riverHeroBb = Number(Math.max(0.5, startHeroBb - committedEach).toFixed(1))`
    * `riverVillainBb = Number(Math.max(0.5, startVillainBb - committedEach).toFixed(1))`
    * `riverEffStackBb = Math.min(riverHeroBb, riverVillainBb)`
    * `riverSpr = Number((riverEffStackBb / actualPotBb).toFixed(2))`

---

## 2. パターン別バッチ生成の設計
* **フォーマット・パターン別出力 (`tools/generate_spots.mjs`)**:
  * `--format` オプション(`ALL` / `9MAX` / `6MAX` / `3MAX` / `2MAX`)により、テーブルフォーマットごとの有効ポジションペアとワイド化したレンジプロファイルでスポットを生成・検証可能とする。
