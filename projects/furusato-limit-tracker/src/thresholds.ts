// 税制パラメータ。令和8年分（2026年中の寄附）に適用される所得税・令和9年度住民税の値。
// 基準日: 2026-12-11。一次情報（国税庁・総務省・財務省）へこの実行環境から接続できなかったため、
// 自治体公表資料・報道ベースの値を含む。公開前に docs/LEGAL.md の一次情報確認リストで必ず照合すること。

export const TAX_PARAMS_AS_OF = '2026-12-11'

/** 給与所得控除の最低保障額（所得税 令和8・9年分／住民税 令和9・10年度）。要一次情報確認 */
export const SALARY_DEDUCTION_MIN = 740_000
export const SALARY_DEDUCTION_MAX = 1_950_000

/** 給与所得控除: 収入の上限・率・加算額（最低保障額との大きい方を採用） */
export const SALARY_DEDUCTION_BANDS: ReadonlyArray<{ upTo: number; rate: number; add: number }> = [
  { upTo: 3_600_000, rate: 0.3, add: 80_000 },
  { upTo: 6_600_000, rate: 0.2, add: 440_000 },
  { upTo: 8_500_000, rate: 0.1, add: 1_100_000 },
]

/** 所得税の基礎控除（令和8・9年分）。合計所得金額の上限ごと。要一次情報確認 */
export const INCOME_TAX_BASIC_DEDUCTION: ReadonlyArray<{ upTo: number; amount: number }> = [
  { upTo: 4_890_000, amount: 1_040_000 },
  { upTo: 6_550_000, amount: 670_000 },
  { upTo: 23_500_000, amount: 620_000 },
  { upTo: 24_000_000, amount: 480_000 },
  { upTo: 24_500_000, amount: 320_000 },
  { upTo: 25_000_000, amount: 160_000 },
]

/** 住民税の基礎控除（令和9年度。基礎控除の改正対象外）。 */
export const RESIDENT_TAX_BASIC_DEDUCTION: ReadonlyArray<{ upTo: number; amount: number }> = [
  { upTo: 24_000_000, amount: 430_000 },
  { upTo: 24_500_000, amount: 290_000 },
  { upTo: 25_000_000, amount: 150_000 },
]

/** 人的控除（所得税／住民税）と調整控除用の差額 */
export const PERSONAL_DEDUCTIONS = {
  spouse: { incomeTax: 380_000, residentTax: 330_000, adjust: 50_000 },
  dependent: { incomeTax: 380_000, residentTax: 330_000, adjust: 50_000 },
  specificDependent: { incomeTax: 630_000, residentTax: 450_000, adjust: 180_000 },
  basicAdjust: 50_000,
} as const

/** 所得税の税率表（課税所得の上限・税率）。復興特別所得税(2.1%)は計算式側で加味 */
export const INCOME_TAX_BRACKETS: ReadonlyArray<{ upTo: number; rate: number }> = [
  { upTo: 1_950_000, rate: 0.05 },
  { upTo: 3_300_000, rate: 0.1 },
  { upTo: 6_950_000, rate: 0.2 },
  { upTo: 9_000_000, rate: 0.23 },
  { upTo: 18_000_000, rate: 0.33 },
  { upTo: 40_000_000, rate: 0.4 },
  { upTo: Infinity, rate: 0.45 },
]

/** 社会保険料の概算率（給与収入に対する割合）。正確な値を入力できるようにしてある */
export const SOCIAL_INSURANCE_RATE_DEFAULT = 0.15

/** 自己負担額 */
export const SELF_PAYMENT_YEN = 2000

/** ワンストップ特例の自治体数の上限 */
export const ONE_STOP_MAX_MUNICIPALITIES = 5
