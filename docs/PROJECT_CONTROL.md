# PROJECT_CONTROL.md - プロジェクト管理・進行計画

本プロジェクトは最上位規約 `PRINCIPAL.md` を絶対前提として進行する。

## 1. プロジェクト概要
電車通勤時やスキマ時間にスマホ片手で1問数秒で回せる、MTT特化型「3・6・9コンボ暗算 & リバー勝率判定」脳トレWebアプリ。
Wasm GTOソルバー(`vendor/solver_engine.*`)および検証済みプリフロップレンジ定義(`100:100`基準等)から抽出した不変レンジを単一パイプラインへ直結して出題・判定を行う。

## 2. ディレクトリ構成計画 (5層純粋関数ベース疎結合 + Wasmエンジン)
```text
poker-trainer/
|-- PRINCIPAL.md                 # [最上位] 開発規約・AI運用鉄則(削除厳禁)
|-- PROJECT_CONTROL.md           # [管理] プロジェクト進行管理・承認ゲート
|-- vendor/                      # [外部資産] Rust製Wasm GTOソルバー(コピー配置)

|   |-- solver_engine.js         # wasm-bindgen JSラッパー
|   +-- solver_engine_bg.wasm    # Rustコンパイル済みソルバー本体
|-- docs/

|   |-- issues.md                # [課題] 設計・実装上の未確定事項・要相談リスト
|   |-- test_design.md           # [テスト] 全フェーズ共通のテスト設計書
|   |-- guide_spec.md            # [仕様] ロジック図解ガイド仕様書
|   |-- phase1_spec.md           # [仕様] Phase 1: 設計・コア計算・Wasmレンジ抽出・UI
|   |-- phase2_spec.md           # [仕様] Phase 2: 4フォーマット・スタック変動・ノードロック
|   |-- phase3_spec.md           # [仕様] Phase 3: JOPTストラクチャ・ステージ連動
|   +-- phase4_spec.md           # [仕様] Phase 4: 平均的賞金モデル・ICM統合
|-- src/

|   |-- defs/                    # [第1層: 定義]
|   |   +-- cards_def.mjs        # ランク・スート・役ランク定数
|   |-- structures/              # [第2層: データ構造]
|   |   +-- spot_struct.mjs      # Spot, EvalResult 構造生成
|   |-- data/                    # [第3層: データ]
|   |   |-- preflop_tables.mjs   # 検証済みGTOプリフロップレンジテーブル(100:100等)
|   |   +-- puzzles_proto.mjs    # マスターレンジ連動パズルデータ
|   |-- core/                    # [第4層: 計算処理]
|   |   |-- wasm_bridge.mjs      # vendor/solver_engine.js 初期化・1326重み変換・実行橋渡し
|   |   |-- hand_eval.mjs        # 5枚役評価エンジン
|   |   |-- combinatorics.mjs    # カードリムーバル & 3-6-9コンボ数算出
|   |   +-- equity_calc.mjs      # 確定勝率EQ & 必要勝率Req_EQ・CALL/FOLD判定
|   |-- actions/                 # [第5層: アクション]
|   |   +-- deck_action.mjs      # localStorage重複防止デッキ
|   |-- app.mjs                  # [コントローラー1] リバー3-6-9トレーニング画面制御
|   +-- ranges_app.mjs           # [コントローラー2] 100:100基本レンジ表抽出・確認画面制御
|-- styles/

|   |-- style.css                # トレーニング画面スタイル
|   +-- guide.css                # 図解＆レンジ表画面共通スタイル
|-- tests/

|   |-- core.test.mjs            # コア計算・デッキ単体テスト
|   +-- wasm_range.test.mjs      # Wasmエンジン起動・100:100レンジ抽出単体テスト
|-- index.html                   # メイン画面(リバー3-6-9脳トレ)
|-- ranges.html                  # 別画面(基本100:100レンジ表抽出・確認)
+-- guide.html                   # ロジック図解ページ
```

## 3. フェーズ進行管理テーブル

| Phase | 名称 | 内容 | 状態 | ユーザー承認 |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | 設計・コア計算・Wasmレンジ抽出・UI構築 | 規約・設計・5層コア + `vendor/`Wasm統合 + `ranges.html` + `index.html` + `guide.html` | **進行中** | 未承認 |
| **Phase 2** | スタック変動・フォーマット・ノードロック | `9MAX/7MAX/3MAX/2MAX` + スタック調整 + レンジ表ノードロック | 未着手 | 未承認 |
| **Phase 3** | JOPTストラクチャ連動 | メイン(45分)/ターボ(20分) + ステージ別アベレージ連動 | 未着手 | 未承認 |
| **Phase 4** | 賞金モデル & ICM統合 | 参加3000人・ITM12.5%賞金モデル + ICM必要勝率統合 | 未着手 | 未承認 |

