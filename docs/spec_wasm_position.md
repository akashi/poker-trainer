# docs/spec_wasm_position.md - 仕様メモ: Wasmソルバー OOP/IP行動順の完全正常化 & 複数サイズ分離

本ファイルは `PRINCIPAL.md` 第14条に基づき、ユーザーとAIのイメージを一致させた確定仕様メモである。

---

## 仕様の明確化

* **概要**:
  1. Wasmソルバー(`vendor/solver.js`)の `gm.init(oop_range, ip_range, ...)` において、常に `player 0 = OOP`、`player 1 = IP` となるよう `isHeroOop(heroPos, villainPos)` に基づいて範囲と行動履歴(`apply_history`)を厳密に分岐・正常化する。
  2. リバーのベットサイズ選択肢に複数サイズ(`33%, 50%, 75%, 100%`)を与え、強い役(フルハウス等)が大ベットへ流れ、安いベット(33%)にはブロックベット・中堅レンジが自然に残るGTO混合戦略を反映する。
* **ステータス**: `完了`

---

## 1. OOP / IP 別のWasm行動ツリー分岐 (ポーカーのルール厳守)
* **パターンA: 相手(Villain)がOOP / 自分(Hero)がIP (`isHeroOop === false`)**:
  * `player 0 (OOP) = villainW`、`player 1 (IP) = heroW`
  * アクション履歴: `[oopBetActionIdx]` (OOPの相手がベット) -> `player 1 (Hero)` の決定ノード(`private_cards(1)`)から戦略・EVを抽出。
* **パターンB: 自分(Hero)がOOP / 相手(Villain)がIP (`isHeroOop === true`)**:
  * `player 0 (OOP) = heroW`、`player 1 (IP) = villainW`
  * アクション履歴: `[0 (OOP Check), ipBetActionIdx]` (OOPの自分がチェック -> IPの相手がベット) -> `player 0 (Hero)` の決定ノード(`private_cards(0)`)から戦略・EVを抽出。

---

## 2. 複数ベットサイズ選択肢によるサイズ別レンジ分離
* `oop_river_bet` および `ip_river_bet` に `'33%, 50%, 75%, 100%'` (および指定 `betPct`) を設定し、ソルバーが「ナッツ級は大ベット、シンバリュー・ブロックは小ベット」へ自然に振り分けた結果の該当サイズノードを評価する。
