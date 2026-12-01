// 税制パラメータ（目安モード用）。制度改正時はこのファイルだけを更新する。
// 基準日・出典は docs/LEGAL.md を参照。給与所得控除・基礎控除は令和7年分の制度を基準とした概算で、
// 令和8年分以降の改正（最低保障額の引き上げ等）は反映していない（反映すると控除が増え上限が上がるため、
// 本ツールの概算は安全側＝やや低めに出る方向）。

export const AS_OF = '2026-12-01'

export const SOURCE_NOTE =
  '控除上限額の計算式は総務省「ふるさと納税ポータルサイト」の控除の仕組みに基づきます。' +
  '年収からの概算（目安モード）は令和7年分の所得税・令和7年度の住民税の制度を基準にした簡易計算です。'

/** 給与所得控除（令和7年分以降の最低保障65万円） */
export function salaryIncomeDeduction(salaryYen: number): number {
  if (salaryYen <= 1_900_000) return Math.min(650_000, salaryYen)
  if (salaryYen <= 3_600_000) return Math.floor(salaryYen * 0.3) + 80_000
  if (salaryYen <= 6_600_000) return Math.floor(salaryYen * 0.2) + 440_000
  if (salaryYen <= 8_500_000) return Math.floor(salaryYen * 0.1) + 1_100_000
  return 1_950_000
}

/** 所得税の基礎控除（合計所得金額に応じる。令和7・8年分の特例加算を含む） */
export function incomeTaxBasicDeduction(totalIncomeYen: number): number {
  if (totalIncomeYen <= 1_320_000) return 950_000
  if (totalIncomeYen <= 3_360_000) return 880_000
  if (totalIncomeYen <= 4_890_000) return 680_000
  if (totalIncomeYen <= 6_550_000) return 630_000
  if (totalIncomeYen <= 23_500_000) return 580_000
  if (totalIncomeYen <= 24_000_000) return 480_000
  if (totalIncomeYen <= 24_500_000) return 320_000
  if (totalIncomeYen <= 25_000_000) return 160_000
  return 0
}

/** 住民税の基礎控除 */
export function residentTaxBasicDeduction(totalIncomeYen: number): number {
  if (totalIncomeYen <= 24_000_000) return 430_000
  if (totalIncomeYen <= 24_500_000) return 290_000
  if (totalIncomeYen <= 25_000_000) return 150_000
  return 0
}

/** 所得税の税率（課税所得に対する限界税率、%）。復興特別所得税は計算式側の係数1.021で考慮 */
export function incomeTaxRatePercent(taxableIncomeYen: number): number {
  const t = Math.floor(taxableIncomeYen / 1000) * 1000
  if (t <= 1_950_000) return 5
  if (t <= 3_300_000) return 10
  if (t <= 6_950_000) return 20
  if (t <= 9_000_000) return 23
  if (t <= 18_000_000) return 33
  if (t <= 40_000_000) return 40
  return 45
}

/** 所得控除（人的控除）の金額: [所得税, 住民税, 調整控除用の差額] */
export const SPOUSE_DEDUCTION = { income: 380_000, resident: 330_000, diff: 50_000 }
export const GENERAL_DEPENDENT = { income: 380_000, resident: 330_000, diff: 50_000 } // 16〜18歳
export const SPECIFIC_DEPENDENT = { income: 630_000, resident: 450_000, diff: 180_000 } // 19〜22歳
export const BASIC_DIFF = 50_000
export const ALLOWED_INCOME_TAX_RATES = [5, 10, 20, 23, 33, 40, 45] as const
