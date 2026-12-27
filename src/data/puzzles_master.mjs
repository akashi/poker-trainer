import { createPuzzleSpot } from '../structures/spot_struct.mjs';

const RAW_MASTER = [
  // TEX_01: Dry Rainbow (No-Cap Sets + 2-Pairs + Natural Backdoor Bluffs)
  { id: 'T01_01', matchupKey: 'BTN_VS_BB', texture: 'TEX_01', villainPos: 'BTN', heroPos: 'BB', board: ['Ks', '8d', '4c', '2h', '9s'], hero: ['Kd', 'Qd'], villainRange: ['KK', '99', '88', '44', '22', 'AK', 'AsJs', 'AsTs', 'QsJs', 'JsTs', 'Ts9s', 'AdJd', 'AdTd'], betRatio: 0.50, note: 'ノーキャップセット13+AK(8)=21 vs ミスFD・BD(6) -> EQ 22.2% < 25% FOLD' },
  { id: 'T01_02', matchupKey: 'UTG_VS_BB', texture: 'TEX_01', villainPos: 'UTG', heroPos: 'BB', board: ['Ks', '8d', '4c', '2h', '9s'], hero: ['Kd', 'Qd'], villainRange: ['KK', '99', '88', 'AK', 'AsJs', 'AsTs', 'QsJs', 'JsTs', 'AdJd'], betRatio: 0.33, note: 'UTGタイトレンジ: セット7+AK8=15 vs ブラフ5 (EQ 25.0% > 19.9%) -> CALL' },
  { id: 'T01_03', matchupKey: 'UTG_VS_BTN', texture: 'TEX_01', villainPos: 'UTG', heroPos: 'BTN', board: ['Qc', '7d', '3s', '2h', '8d'], hero: ['Ac', 'Qd'], villainRange: ['QQ', '88', '77', 'AA', 'KK', 'AsJs', 'AsTs', 'KsJs', 'JsTs', 'AdJd', 'KdJd', 'JdTd'], betRatio: 0.75, note: 'UTGセット7+AA/KK(12)=19 vs スペード・ダイヤBD崩れ7 (EQ 26.9% < 30.0%) -> FOLD' },

  // TEX_02: Flush Completed (No-Cap Sets + Flushes vs Nut Blocker)
  { id: 'T02_01', matchupKey: 'BTN_VS_BB', texture: 'TEX_02', villainPos: 'BTN', heroPos: 'BB', board: ['Ks', '9s', '4s', '2d', '7c'], hero: ['Ad', 'Kd'], villainRange: ['KK', '99', '77', '44', '22', 'AsQs', 'AsJs', 'AsTs', 'QsJs', 'JsTs', 'Ts8s', 'AhQd', 'AdQh', 'AcQd', 'AhJd'], betRatio: 0.50, note: 'Asなし: フラッシュ6+全セット13=19 vs Asブロッカー等4 -> FOLD' },
  { id: 'T02_02', matchupKey: 'BTN_VS_BB', texture: 'TEX_02', villainPos: 'BTN', heroPos: 'BB', board: ['Ks', '9s', '4s', '2d', '7c'], hero: ['As', 'Kd'], villainRange: ['KK', '99', '77', '44', '22', 'QsJs', 'JsTs', 'Ts8s', 'AhQd', 'AdQh', 'AcQd', 'AhJd', 'AdJh'], betRatio: 0.33, note: 'As持ちで相手AsXs全滅! フラッシュ3+セット13=16 vs ブラフ5 (EQ 23.8% > 19.9%) -> CALL' },
  { id: 'T02_03', matchupKey: 'SB_VS_BB', texture: 'TEX_02', villainPos: 'SB', heroPos: 'BB', board: ['Jh', '8h', '3h', '5c', '2d'], hero: ['Ah', 'Jd'], villainRange: ['JJ', '88', '55', '33', '22', 'KhQh', 'KhTh', 'QhTh', 'Th9h', '9h7h', 'AsKd', 'AdKc', 'AcKd', 'AsQd'], betRatio: 0.75, note: 'Ah持ちでもKh系フラッシュ5+セット13=18 vs ブラフ4 (EQ 18.2% < 30.0%) -> FOLD' },

  // TEX_03: Straight Completed (Offsuit 12-Combo Explosion vs Suited 4-Combo)
  { id: 'T03_01', matchupKey: 'BB_VS_BTN', texture: 'TEX_03', villainPos: 'BB', heroPos: 'BTN', board: ['Js', 'Td', '6c', '2h', '8s'], hero: ['As', 'Jd'], villainRange: ['JJ', 'TT', '88', '66', '22', '97', 'AsQs', 'KsQs', 'Qs9s', 'KdQd'], betRatio: 0.75, note: 'BBは97o(12)+97s(4)=16ストレート+セット13=29 vs 3 -> FOLD' },
  { id: 'T03_02', matchupKey: 'BTN_VS_BB', texture: 'TEX_03', villainPos: 'BTN', heroPos: 'BB', board: ['Js', 'Td', '6c', '2h', '8s'], hero: ['As', 'Jd'], villainRange: ['JJ', 'TT', '88', '66', '22', '97s', 'KsQs', 'Qs9s', 'AsKs', 'AdKd', 'AhKh', 'AcKd', 'AsKd', 'AdKc', 'AhKc'], betRatio: 0.33, note: 'BTNに97oなし(97s=4のみ)。バリュー17 vs ブラフ9 (EQ 34.6% > 19.9%) -> CALL' },
  { id: 'T03_03', matchupKey: 'BB_VS_SB', texture: 'TEX_03', villainPos: 'BB', heroPos: 'SB', board: ['9c', '8d', '4s', '2h', '6c'], hero: ['Ac', '9d'], villainRange: ['99', '88', '66', '44', '22', '75s', 'KcQc', 'QcJc', 'JcTc', 'Tc7c', 'AsKd', 'AdKc', 'AhKs', 'AsKh', 'AdKs'], betRatio: 0.33, note: '75s(4)+セット13=17 vs ミスFD等9 (EQ 34.6% > 19.9%) -> CALL' },

  // TEX_04: Paired Board (Quads 0/1, Full Houses 3, Trips 1/4)
  { id: 'T04_01', matchupKey: 'BTN_VS_BB', texture: 'TEX_04', villainPos: 'BTN', heroPos: 'BB', board: ['Qs', 'Qd', '5c', '2h', '9s'], hero: ['Ks', 'Qc'], villainRange: ['QQ', '99', '55', '22', 'Q5s', 'Q2s', 'AQ', 'AsJs', 'AsTs', 'JsTs', 'Ts9s', 'KdJd', 'JdTd'], betRatio: 1.25, note: 'クワッズ0・フルハウス13・AQ1=14 vs ブラフ5 -> オーバーベットFOLD' },
  { id: 'T04_02', matchupKey: 'BTN_VS_BB', texture: 'TEX_04', villainPos: 'BTN', heroPos: 'BB', board: ['Qs', 'Qd', '5c', '2h', '9s'], hero: ['Ks', 'Qc'], villainRange: ['QQ', '99', '55', '22', 'QJs', 'QTs', 'AsJs', 'AsTs', 'JsTs', 'Ts9s', 'KdJd', 'JdTd'], betRatio: 0.50, note: 'フルハウス9 vs 弱トリップス2+ブラフ5=7 (EQ 43.8% > 25%) -> CALL' },
  { id: 'T04_03', matchupKey: 'BTN_VS_UTG', texture: 'TEX_04', villainPos: 'BTN', heroPos: 'UTG', board: ['8s', '8d', '3c', '2h', 'Kd'], hero: ['As', 'Ac'], villainRange: ['KK', '88', '33', '22', 'K8s', 'AsJs', 'AsTs', 'QsJs', 'JsTs', 'Ts9s', 'AdJd'], betRatio: 0.50, note: 'クワッズ1+フルハウス11=12 vs ミスFD5 (EQ 29.4% > 25.0%) -> CALL' },

  // TEX_05: Missed Draws (Wet Board Brickout)
  { id: 'T05_01', matchupKey: 'BTN_VS_BB', texture: 'TEX_05', villainPos: 'BTN', heroPos: 'BB', board: ['Jh', 'Th', '6c', '2d', '3s'], hero: ['As', 'Jc'], villainRange: ['JJ', 'TT', '66', '33', '22', 'JT', 'AhKh', 'AhQh', 'KhQh', 'QhJh', '9h8h', 'Q9s', '98s'], betRatio: 0.50, note: 'ハートFD全外れ+OESD外れ=12 vs バリュー18 (EQ 40% > 25%) -> CALL' },
  { id: 'T05_02', matchupKey: 'UTG_VS_BB', texture: 'TEX_05', villainPos: 'UTG', heroPos: 'BB', board: ['Jh', 'Th', '6c', '2d', '3s'], hero: ['Kh', 'Jd'], villainRange: ['JJ', 'TT', '66', 'JTs', 'AhQh', 'Ah9h', 'Q9s', 'KQs'], betRatio: 1.50, note: 'UTGバリュー9 vs ブラフ4 -> 150%ベット(Req 37.5%)に届かずFOLD' },
  { id: 'T05_03', matchupKey: 'SB_VS_BB', texture: 'TEX_05', villainPos: 'SB', heroPos: 'BB', board: ['9s', '8s', '4d', '2c', '3h'], hero: ['Ad', '9c'], villainRange: ['99', '88', '44', '33', '22', '98s', 'AsKs', 'AsQs', 'KsQs', 'QsJs', 'JsTs', 'T7s', '76s'], betRatio: 0.50, note: 'スペードFD全外れ+OESD=12 vs セット・2ペア15 (EQ 44.4% > 25%) -> CALL' },

  // TEX_06: River Overcard Shift
  { id: 'T06_01', matchupKey: 'BTN_VS_BB', texture: 'TEX_06', villainPos: 'BTN', heroPos: 'BB', board: ['9d', '5c', '3s', '2h', 'Ah'], hero: ['Ac', 'Kd'], villainRange: ['AA', '99', '55', '33', '22', 'A9s', 'AQ', 'AJ', 'KhQh', 'QhJh', 'JhTh'], betRatio: 0.75, note: 'リバーAでAKがトップペア最高キッカー化! AQ/AJも勝ちコンボでCALL' },
  { id: 'T06_02', matchupKey: 'UTG_VS_BB', texture: 'TEX_06', villainPos: 'UTG', heroPos: 'BB', board: ['Th', '8h', '3c', '2d', 'Ks'], hero: ['Ad', 'Td'], villainRange: ['KK', 'TT', '88', 'AK', 'KQ', 'AhQh', 'AhJh', 'QhJh', 'QJs', 'J9s'], betRatio: 1.00, note: 'リバーKで相手のAK/KQが逆転バリュー化(19コンボ) vs ミスFD・OESD6 (EQ 24.0% < 33.3%) -> FOLD' },
  { id: 'T06_03', matchupKey: 'BTN_VS_BB', texture: 'TEX_06', villainPos: 'BTN', heroPos: 'BB', board: ['Th', '8h', '3c', '2d', 'Ks'], hero: ['Ad', 'Td'], villainRange: ['KK', 'TT', '88', '33', '22', 'KT', 'AhQh', 'AhJh', 'QhJh', 'Jh9h', '9h7h', 'Q9s', 'J9s'], betRatio: 0.50, note: 'セット13+2ペア4=17 vs ミスFD+OESD=12 (EQ 41.4% > 25%) -> CALL' },

  // TEX_07: Super-Wet (Flush + Straight Completed)
  { id: 'T07_01', matchupKey: 'BTN_VS_BB', texture: 'TEX_07', villainPos: 'BTN', heroPos: 'BB', board: ['Js', 'Ts', '8s', '2d', '4c'], hero: ['As', 'Jd'], villainRange: ['JJ', 'TT', '88', '44', '22', 'AsKs', 'AsQs', 'KsQs', 'Qs9s', '9s7s', 'Q9s', 'AhKd', 'AdKh', 'AcKd', 'AhQd'], betRatio: 0.75, note: 'As持ちでもフラッシュ3+Q9s3+セット13=19 vs ブロッカーブラフ4 (EQ 17.4% < 30.0%) -> FOLD' },
  { id: 'T07_02', matchupKey: 'BTN_VS_BB', texture: 'TEX_07', villainPos: 'BTN', heroPos: 'BB', board: ['Js', 'Ts', '8s', '2d', '4c'], hero: ['As', 'Qs'], villainRange: ['JJ', 'TT', '88', '44', '22', 'KsQs', 'Ks9s', '9s7s', 'Q9s', 'AhKd', 'AdKh', 'AcKd'], betRatio: 0.50, note: 'Heroナッツフラッシュ! 全バリューに勝利でCALL' },
  { id: 'T07_03', matchupKey: 'BB_VS_BTN', texture: 'TEX_07', villainPos: 'BB', heroPos: 'BTN', board: ['9h', '8h', '6h', '2c', '3d'], hero: ['Ah', '9d'], villainRange: ['99', '88', '66', '33', '22', 'KhQh', 'KhJh', 'QhJh', 'JhTh', '75o', 'AsKd', 'AdKc', 'AcKd', 'AsQd'], betRatio: 1.00, note: 'BBは75oストレート12+フラッシュ4+セット13=29 vs 4 -> FOLD' }
];

export const PUZZLES_MASTER = Object.freeze(RAW_MASTER.map(createPuzzleSpot));
