export const RANKS = Object.freeze([
  '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'
]);

export const SUITS = Object.freeze(['s', 'h', 'd', 'c']);

export const RANK_VALUE = Object.freeze({
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
  '9': 9, 'T': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14
});

export const HAND_RANK = Object.freeze({
  HIGH_CARD: 0,
  ONE_PAIR: 1,
  TWO_PAIR: 2,
  THREE_OF_A_KIND: 3,
  STRAIGHT: 4,
  FLUSH: 5,
  FULL_HOUSE: 6,
  FOUR_OF_A_KIND: 7,
  STRAIGHT_FLUSH: 8
});

export const TEXTURE_LABELS = Object.freeze({
  TEX_01: 'ドライ・レインボー',
  TEX_02: 'フラッシュ完成(単体)',
  TEX_03: 'ストレート完成(単体)',
  TEX_04: 'ペアボード',
  TEX_05: 'ドロー全外れ',
  TEX_06: 'リバー逆転',
  TEX_07: '超ウェット(FL+ST複合)'
});

export function parseCard(code) {
  if (typeof code !== 'string' || code.length !== 2) {
    throw new Error(`Invalid card code: ${code}`);
  }
  const rank = code[0];
  const suit = code[1];
  if (!RANK_VALUE[rank] || !SUITS.includes(suit)) {
    throw new Error(`Unknown rank or suit: ${code}`);
  }
  return Object.freeze({ code, rank, suit, value: RANK_VALUE[rank] });
}
