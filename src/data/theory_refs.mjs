export const THEORY_REFS = Object.freeze([
  Object.freeze({
    id: 'REF_POLARIZE',
    title: 'ベットサイズとポラライズ(二極化)・マージ戦略',
    formula: 'B <= 0.50 -> Merge (1+2+4層) | B >= 0.75 -> Polarized (1+4層のみ)',
    summary: '小さいベット(33-50%)は中堅シンバリュー(第2層)を含めたマージレンジで利益を最大化し、大ベット・オーバーベット(75-150%)では中堅ハンドがチェックへ回り、絶対的ナッツ(第1層)と純粋ブラフ(第4層)の二極化構造となる。',
    sourceName: 'SplitSuit Poker - GTO Polarized Ranges Made Easy',
    url: 'https://splitsuit.com'
  }),
  Object.freeze({
    id: 'REF_INDIFFERENCE',
    title: '無差別原理 (Indifference) と理論ブラフ比率',
    formula: 'Req_EQ = B / (1 + 2B)  |  Value : Bluff = (1 + B) : B',
    summary: 'コール側をコールとフォールドで無差別(EV=0)にするため、ベットレンジ全体に占める理論ブラフ比率は B / (1 + 2B) となる。例: 50%ベットなら25%(3:1)、100%ポットベットなら33.3%(2:1)。',
    sourceName: 'GTO Wizard Blog - Mathematical Misconceptions in Poker',
    url: 'https://gtowizard.com'
  }),
  Object.freeze({
    id: 'REF_NODELOCK',
    title: 'ノードロック (Node Locking) による相手プロファイル搾取',
    formula: 'EV_exploit = sum(P_locked(v) * Payoff(Hero, v))',
    summary: '相手がGTO均衡から外れてブラフ過少(NIT)やブラフ過多(LAG)・コール過多(STATION)である場合、相手の戦略頻度を固定(ノードロック)して期待値を再計算することで、最大搾取のFOLD / CALL / RAISEが導かれる。',
    sourceName: 'BeyondGTO - Node Locking: Exploit Opponents with Solver Training',
    url: 'https://beyondgto.com'
  }),
  Object.freeze({
    id: 'REF_BLOCKER',
    title: 'ブラフキャッチャーとブロッカーの非対称性',
    formula: 'Block(Tier1_Value) = High & Block(Tier4_Bluff) = Low -> +EV Call / Bluff-Raise',
    summary: 'リバーのブラフキャッチおよびブラフレイズでは、相手のナッツ級バリュー(第1層)をブロックし、相手のミスドロー(第4層)をブロックしないカードを持つことで勝率とフォールドエクイティが劇的に上昇する。',
    sourceName: 'Hand2Note Blog - 5 guidelines for bluff-catching on the river',
    url: 'https://hand2note.com'
  })
]);
