// 税制パラメータ（基準日時点の一般公表情報に基づく目安）。変更時はここだけを更新する。

export const AS_OF = '2026-12-09'

export const SOURCE_NOTE =
  '計算式は総務省「ふるさと納税ポータルサイト」で示されている控除上限額の考え方に基づく簡易試算です（基準日: ' +
  AS_OF +
  '）。給与所得控除・基礎控除は令和7年度税制改正後（給与所得控除の最低保障額65万円・基礎控除の特例加算）の水準を用いており、' +
  '令和8年度税制改正で決まった2026年分以降の更なる引き上げは反映していません（上限額への影響は小さいとされますが、数千円程度ずれる可能性があります）。' +
  '実際の上限額は、お住まいの自治体の住民税決定通知書、総務省・国税庁の資料、または税理士・自治体の窓口でご確認ください。'

/** 給与所得控除: 給与収入 <= upTo のとき 収入×rate + add（令和7年度改正後） */
export const SALARY_DEDUCTION_BRACKETS = [
  { upTo: 1_900_000, rate: 0, add: 650_000 },
  { upTo: 3_600_000, rate: 0.3, add: 80_000 },
  { upTo: 6_600_000, rate: 0.2, add: 440_000 },
  { upTo: 8_500_000, rate: 0.1, add: 1_100_000 },
  { upTo: Infinity, rate: 0, add: 1_950_000 },
]

/** 所得税の税率（課税所得 <= upTo） */
export const INCOME_TAX_BRACKETS = [
  { upTo: 1_949_000, rate: 0.05 },
  { upTo: 3_299_000, rate: 0.1 },
  { upTo: 6_949_000, rate: 0.2 },
  { upTo: 8_999_000, rate: 0.23 },
  { upTo: 17_999_000, rate: 0.33 },
  { upTo: 39_999_000, rate: 0.4 },
  { upTo: Infinity, rate: 0.45 },
]

/** 所得税の基礎控除（合計所得金額に応じる。本則58万円＋特例加算・令和7年度改正後） */
export function incomeTaxBasicDeduction(totalIncomeYen: number): number {
  if (totalIncomeYen <= 1_320_000) return 950_000
  if (totalIncomeYen <= 3_360_000) return 880_000
  if (totalIncomeYen <= 4_890_000) return 680_000
  if (totalIncomeYen <= 6_550_000) return 630_000
  if (totalIncomeYen <= 23_500_000) return 580_000
  return 480_000
}

/** 個人住民税の基礎控除（合計所得金額2,400万円以下は43万円） */
export function residentTaxBasicDeduction(totalIncomeYen: number): number {
  return totalIncomeYen <= 24_000_000 ? 430_000 : 290_000
}

/** 配偶者控除（本人の合計所得金額 <= upToIncome。控除対象配偶者の所得が58万円以下の場合） */
export const SPOUSE_DEDUCTION = [
  { upToIncome: 9_000_000, incomeTax: 380_000, residentTax: 330_000 },
  { upToIncome: 9_500_000, incomeTax: 260_000, residentTax: 220_000 },
  { upToIncome: 10_000_000, incomeTax: 130_000, residentTax: 110_000 },
  { upToIncome: Infinity, incomeTax: 0, residentTax: 0 },
]
