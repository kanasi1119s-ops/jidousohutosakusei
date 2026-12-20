// 制度パラメータ（令和8年度税制改正を反映した目安）。
// 制度は改正されうるため、数値・適用期間はこのファイルに集約している。
// 公開前に国税庁の一次情報で必ず確認すること（docs/LEGAL.md 参照）。

export const AS_OF = '2026年12月20日'

export const SOURCE_NOTE =
  '本ツールの制度設定は、令和8年度税制改正に関する税理士事務所・会計ソフト各社の解説記事（2026年時点）を基にした目安です。国税庁・財務省の一次情報での確認は未了のため、特に3割特例の要件（基準期間の課税売上高の上限など）は公開前に必ず確認してください。'

/** 国税 7.8% / 地方消費税 2.2%（標準税率10%）、軽減税率は 国税6.24% / 地方1.76%（8%） */
export const NATIONAL_RATE_STANDARD_PERMILLE = 78 // 7.8%
export const NATIONAL_RATE_REDUCED_PERMILLE_X10 = 624 // 6.24%（10000分率）
export const LOCAL_TO_NATIONAL_NUM = 22
export const LOCAL_TO_NATIONAL_DEN = 78

/** 簡易課税を選択できる基準期間の課税売上高（税抜）の上限 */
export const SIMPLIFIED_BASE_LIMIT_YEN = 50_000_000

export type SimplifiedCategory = 1 | 2 | 3 | 4 | 5 | 6

export const SIMPLIFIED_CATEGORIES: ReadonlyArray<{
  id: SimplifiedCategory
  label: string
  deemedPercent: number
}> = [
  { id: 1, label: '第1種事業（卸売業）', deemedPercent: 90 },
  { id: 2, label: '第2種事業（小売業・農林水産業）', deemedPercent: 80 },
  { id: 3, label: '第3種事業（製造業・建設業など）', deemedPercent: 70 },
  { id: 4, label: '第4種事業（飲食店業・その他）', deemedPercent: 60 },
  { id: 5, label: '第5種事業（サービス業・運輸通信業・金融保険業）', deemedPercent: 50 },
  { id: 6, label: '第6種事業（不動産業）', deemedPercent: 40 },
]

export type PeriodId =
  | 'ind-2026'
  | 'ind-2027'
  | 'ind-2028'
  | 'corp-before-2026-10'
  | 'corp-from-2026-10'

export const PERIODS: ReadonlyArray<{
  id: PeriodId
  label: string
  /** 2割特例の対象期間か */
  twoWari: boolean
  /** 3割特例の対象期間か（個人事業者の令和9年分・令和10年分） */
  threeWari: boolean
}> = [
  { id: 'ind-2026', label: '個人事業者 令和8年分（2026年1月〜12月）', twoWari: true, threeWari: false },
  { id: 'ind-2027', label: '個人事業者 令和9年分（2027年1月〜12月）', twoWari: false, threeWari: true },
  { id: 'ind-2028', label: '個人事業者 令和10年分（2028年1月〜12月）', twoWari: false, threeWari: true },
  { id: 'corp-before-2026-10', label: '法人 課税期間の開始日が2026年9月30日以前', twoWari: true, threeWari: false },
  { id: 'corp-from-2026-10', label: '法人 課税期間の開始日が2026年10月1日以降', twoWari: false, threeWari: false },
]

export const TWO_WARI_PERCENT = 20
export const THREE_WARI_PERCENT = 30

/** 入力値の上限（円）。BigInt計算でもオーバーフローしないための安全上限。 */
export const MAX_YEN = 10_000_000_000_000
