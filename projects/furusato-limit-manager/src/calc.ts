// ふるさと納税 控除上限額の簡易試算ロジック（給与所得者向け・目安）
// 計算式の根拠: 総務省「ふるさと納税ポータルサイト」の控除上限額の考え方
//   上限額 = 個人住民税所得割額(調整控除後) × 20% ÷ (90% − 所得税の限界税率 × 1.021) + 2,000円
// 本ファイルのパラメータは thresholds.ts に集約している。

import {
  SALARY_DEDUCTION_BRACKETS,
  INCOME_TAX_BRACKETS,
  incomeTaxBasicDeduction,
  residentTaxBasicDeduction,
  SPOUSE_DEDUCTION,
} from './thresholds'

export type SpouseType = 'none' | 'eligible' | 'ineligible'

export interface LimitInput {
  /** 給与収入（年額・円） */
  salaryYen: number
  /** 社会保険料（年額・円）。null のとき給与収入×15% で概算 */
  socialInsuranceYen: number | null
  spouse: SpouseType
  /** 16〜18歳の扶養親族（一般扶養）の人数 */
  dependents16to18: number
  /** 19〜22歳の扶養親族（特定扶養）の人数 */
  dependents19to22: number
  /** 23〜69歳の扶養親族（一般扶養）の人数 */
  dependents23to69: number
  /** 70歳以上の扶養親族（老人扶養・同居老親等を除く）の人数 */
  dependents70plus: number
  /** iDeCo・生命保険料控除などその他の所得控除の合計（円）。省略時0 */
  otherDeductionsYen: number
}

export interface LimitResult {
  salaryIncomeYen: number
  socialInsuranceYen: number
  incomeTaxTaxableYen: number
  residentTaxTaxableYen: number
  incomeTaxMarginalRate: number
  residentTaxIncomeLevyYen: number
  /** 控除上限額（目安・1,000円未満切り捨て） */
  limitYen: number
  /** 安全側の目安（上限の90%・1,000円未満切り捨て） */
  safeLimitYen: number
  selfPayYen: number
}

export const SELF_PAY_YEN = 2000
export const MAX_SALARY_YEN = 20_000_000

const floorTo = (v: number, unit: number) => Math.floor(v / unit) * unit

export function salaryDeduction(salaryYen: number): number {
  for (const b of SALARY_DEDUCTION_BRACKETS) {
    if (salaryYen <= b.upTo) {
      return Math.max(0, Math.floor(salaryYen * b.rate + b.add))
    }
  }
  return 0
}

export function incomeTaxMarginalRate(taxableYen: number): number {
  for (const b of INCOME_TAX_BRACKETS) {
    if (taxableYen <= b.upTo) return b.rate
  }
  return 0.45
}

export function validateLimitInput(i: LimitInput): string[] {
  const errors: string[] = []
  if (!Number.isFinite(i.salaryYen) || i.salaryYen < 0) errors.push('給与収入は0以上の数値で入力してください。')
  else if (i.salaryYen > MAX_SALARY_YEN) errors.push('給与収入は2,000万円以下で入力してください（それ以上は本ツールの対象外です）。')
  if (i.socialInsuranceYen !== null && (!Number.isFinite(i.socialInsuranceYen) || i.socialInsuranceYen < 0))
    errors.push('社会保険料は0以上の数値で入力してください。')
  for (const [k, label] of [
    ['dependents16to18', '16〜18歳'],
    ['dependents19to22', '19〜22歳'],
    ['dependents23to69', '23〜69歳'],
    ['dependents70plus', '70歳以上'],
  ] as const) {
    const v = i[k]
    if (!Number.isInteger(v) || v < 0 || v > 20) errors.push(`扶養親族（${label}）は0〜20の整数で入力してください。`)
  }
  if (!Number.isFinite(i.otherDeductionsYen) || i.otherDeductionsYen < 0)
    errors.push('その他の所得控除は0以上の数値で入力してください。')
  return errors
}

export function calcLimit(i: LimitInput): LimitResult {
  const salary = Math.floor(i.salaryYen)
  const salaryIncome = Math.max(0, salary - salaryDeduction(salary))
  const si = i.socialInsuranceYen === null ? Math.floor(salary * 0.15) : Math.floor(i.socialInsuranceYen)

  // 配偶者控除は本人の合計所得金額に応じて逓減
  const sp = i.spouse === 'eligible' ? SPOUSE_DEDUCTION.find((s) => salaryIncome <= s.upToIncome) : undefined
  const spouseIT = sp ? sp.incomeTax : 0
  const spouseRT = sp ? sp.residentTax : 0

  const depIT =
    i.dependents16to18 * 380000 + i.dependents19to22 * 630000 + i.dependents23to69 * 380000 + i.dependents70plus * 480000
  const depRT =
    i.dependents16to18 * 330000 + i.dependents19to22 * 450000 + i.dependents23to69 * 330000 + i.dependents70plus * 380000

  const itTaxable = floorTo(
    Math.max(0, salaryIncome - si - i.otherDeductionsYen - incomeTaxBasicDeduction(salaryIncome) - spouseIT - depIT),
    1000,
  )
  const rtTaxable = floorTo(
    Math.max(0, salaryIncome - si - i.otherDeductionsYen - residentTaxBasicDeduction(salaryIncome) - spouseRT - depRT),
    1000,
  )

  // 調整控除（人的控除額の差額 × 5%）
  const personalDiff =
    50000 +
    (sp ? sp.incomeTax - sp.residentTax : 0) +
    i.dependents16to18 * 50000 +
    i.dependents19to22 * 180000 +
    i.dependents23to69 * 50000 +
    i.dependents70plus * 100000
  const adjustment =
    rtTaxable <= 2_000_000
      ? Math.min(rtTaxable, personalDiff) * 0.05
      : Math.max(personalDiff - (rtTaxable - 2_000_000), 50000) * 0.05
  const levy = Math.max(0, Math.floor(rtTaxable * 0.1 - adjustment))

  const rate = incomeTaxMarginalRate(itTaxable)
  const raw = rtTaxable === 0 ? 0 : (levy * 0.2) / (0.9 - rate * 1.021) + SELF_PAY_YEN
  const limit = raw <= SELF_PAY_YEN ? 0 : floorTo(raw, 1000)

  return {
    salaryIncomeYen: salaryIncome,
    socialInsuranceYen: si,
    incomeTaxTaxableYen: itTaxable,
    residentTaxTaxableYen: rtTaxable,
    incomeTaxMarginalRate: rate,
    residentTaxIncomeLevyYen: levy,
    limitYen: limit,
    safeLimitYen: limit === 0 ? 0 : floorTo(limit * 0.9, 1000),
    selfPayYen: limit === 0 ? 0 : SELF_PAY_YEN,
  }
}

export const DEFAULT_LIMIT_INPUT: LimitInput = {
  salaryYen: 6_000_000,
  socialInsuranceYen: null,
  spouse: 'none',
  dependents16to18: 0,
  dependents19to22: 0,
  dependents23to69: 0,
  dependents70plus: 0,
  otherDeductionsYen: 0,
}
