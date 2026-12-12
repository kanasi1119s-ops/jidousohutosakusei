// 新NISAの投資枠（2024年開始・恒久化）。基準日時点の公表情報に基づく目安。
// 出典: 金融庁「NISA特設ウェブサイト」 https://www.fsa.go.jp/policy/nisa2/
export const AS_OF = '2026年12月'
export const TSUMITATE_ANNUAL_YEN = 1_200_000
export const GROWTH_ANNUAL_YEN = 2_400_000
export const LIFETIME_TOTAL_YEN = 18_000_000
export const GROWTH_LIFETIME_YEN = 12_000_000
// 特定口座・一般口座の譲渡益・配当等に対する税率（所得税15% + 復興特別所得税0.315% + 住民税5%）
export const TAX_RATE = 0.20315

export const SOURCE_NOTE =
  '投資枠・税率は金融庁・国税庁の公表情報に基づく目安です（基準日: ' +
  AS_OF +
  '）。2027年開始予定の「こどもNISA」には対応していません。'
