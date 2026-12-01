import {
  ALLOWED_INCOME_TAX_RATES,
  BASIC_DIFF,
  GENERAL_DEPENDENT,
  SPECIFIC_DEPENDENT,
  SPOUSE_DEDUCTION,
  incomeTaxBasicDeduction,
  incomeTaxRatePercent,
  residentTaxBasicDeduction,
  salaryIncomeDeduction,
} from './taxParams'

export type LimitMode = 'estimate' | 'exact'

export interface LimitInput {
  mode: LimitMode
  // --- exact（正確モード） ---
  residentIncomeTaxYen: number // 住民税の所得割額（調整控除後・税額控除前でも後でも可。通知書の値）
  incomeTaxRatePercent: number // 所得税の税率(%)
  // --- estimate（目安モード） ---
  salaryYen: number
  socialInsuranceYen: number // 社会保険料。0のとき年収の15%で概算
  hasSpouse: boolean // 配偶者控除の対象となる配偶者
  generalDependents: number // 16〜18歳の扶養親族
  specificDependents: number // 19〜22歳の扶養親族
  otherDeductionYen: number // その他の所得控除（生命保険料・iDeCo・医療費等）
  residentTaxCreditYen: number // 住宅ローン控除等の住民税からの税額控除
}

export interface LimitResult {
  limitYen: number
  safeLimitYen: number // 上限の8割（安全側の目安）
  residentIncomeTaxYen: number
  incomeTaxRatePercent: number
  estimated: boolean
}

export const SAFE_RATIO = 0.8
export const SELF_PAY_YEN = 2000
export const RECONSTRUCTION_FACTOR = 1.021

export function validateLimitInput(input: LimitInput): string[] {
  const errors: string[] = []
  const nonNeg = (v: number, name: string) => {
    if (!Number.isFinite(v) || v < 0) errors.push(`${name}は0以上の数値で入力してください。`)
  }
  if (input.mode === 'exact') {
    nonNeg(input.residentIncomeTaxYen, '住民税の所得割額')
    if (!(ALLOWED_INCOME_TAX_RATES as readonly number[]).includes(input.incomeTaxRatePercent)) {
      errors.push('所得税率は 5/10/20/23/33/40/45% のいずれかを選んでください。')
    }
  } else {
    nonNeg(input.salaryYen, '給与年収')
    nonNeg(input.socialInsuranceYen, '社会保険料')
    nonNeg(input.otherDeductionYen, 'その他の所得控除')
    nonNeg(input.residentTaxCreditYen, '住民税の税額控除')
    nonNeg(input.generalDependents, '扶養親族（16〜18歳）の人数')
    nonNeg(input.specificDependents, '扶養親族（19〜22歳）の人数')
  }
  return errors
}

/** 控除上限額 = 所得割額×20% ÷ (90% − 所得税率×1.021) + 2,000円 */
export function limitFromResidentTax(residentIncomeTaxYen: number, ratePercent: number): number {
  const denominator = 0.9 - (ratePercent / 100) * RECONSTRUCTION_FACTOR
  if (residentIncomeTaxYen <= 0) return 0
  return Math.floor((residentIncomeTaxYen * 0.2) / denominator + SELF_PAY_YEN)
}

export function calculateLimit(input: LimitInput): LimitResult {
  if (input.mode === 'exact') {
    const limit = limitFromResidentTax(input.residentIncomeTaxYen, input.incomeTaxRatePercent)
    return {
      limitYen: limit,
      safeLimitYen: Math.floor((limit * SAFE_RATIO) / 100) * 100,
      residentIncomeTaxYen: input.residentIncomeTaxYen,
      incomeTaxRatePercent: input.incomeTaxRatePercent,
      estimated: false,
    }
  }

  const salary = Math.max(0, Math.floor(input.salaryYen))
  const salaryIncome = Math.max(0, salary - salaryIncomeDeduction(salary))
  const social = input.socialInsuranceYen > 0 ? input.socialInsuranceYen : Math.floor(salary * 0.15)

  const spouseIncome = input.hasSpouse ? SPOUSE_DEDUCTION.income : 0
  const spouseResident = input.hasSpouse ? SPOUSE_DEDUCTION.resident : 0
  const gen = Math.max(0, Math.floor(input.generalDependents))
  const spec = Math.max(0, Math.floor(input.specificDependents))

  const personalIncome = spouseIncome + gen * GENERAL_DEPENDENT.income + spec * SPECIFIC_DEPENDENT.income
  const personalResident =
    spouseResident + gen * GENERAL_DEPENDENT.resident + spec * SPECIFIC_DEPENDENT.resident

  const incomeTaxable = Math.max(
    0,
    salaryIncome - social - incomeTaxBasicDeduction(salaryIncome) - personalIncome - input.otherDeductionYen,
  )
  const residentTaxable =
    Math.floor(
      Math.max(
        0,
        salaryIncome - social - residentTaxBasicDeduction(salaryIncome) - personalResident - input.otherDeductionYen,
      ) / 1000,
    ) * 1000

  // 調整控除
  const diffTotal =
    BASIC_DIFF +
    (input.hasSpouse ? SPOUSE_DEDUCTION.diff : 0) +
    gen * GENERAL_DEPENDENT.diff +
    spec * SPECIFIC_DEPENDENT.diff
  let adjustBase: number
  if (residentTaxable <= 2_000_000) {
    adjustBase = Math.min(diffTotal, residentTaxable)
  } else {
    adjustBase = Math.max(50_000, diffTotal - (residentTaxable - 2_000_000))
  }
  const adjustment = residentTaxable > 0 ? Math.floor(adjustBase * 0.05) : 0

  const residentTax = Math.max(
    0,
    Math.floor(residentTaxable * 0.1) - adjustment - Math.max(0, input.residentTaxCreditYen),
  )
  const rate = incomeTaxRatePercent(incomeTaxable)
  const limit = limitFromResidentTax(residentTax, rate)
  return {
    limitYen: limit,
    safeLimitYen: Math.floor((limit * SAFE_RATIO) / 100) * 100,
    residentIncomeTaxYen: residentTax,
    incomeTaxRatePercent: rate,
    estimated: true,
  }
}
