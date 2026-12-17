// ふるさと納税 控除上限額の簡易試算ロジック（令和8年分＝2026年分の所得、令和9年度住民税の目安）
// 給与収入のみの会社員を想定した「一般的な目安」であり、個別の税額を保証するものではありません。

export const TARGET_YEAR = 2026
export const AS_OF = '2026-12-17'
export const MAX_SALARY_YEN = 20_000_000
export const DEFAULT_SOCIAL_INSURANCE_RATE = 0.15
export const SELF_PAYMENT_YEN = 2000
export const RECONSTRUCTION_FACTOR = 1.021

export interface TaxInput {
  salaryYen: number
  /** null のときは給与収入の15%で概算する */
  socialInsuranceYen: number | null
  spouse: boolean
  generalDependents: number
  specificDependents: number
  elderlyDependents: number
  otherDeductionYen: number
  residentTaxCreditYen: number
}

export interface LimitResult {
  salaryIncomeYen: number
  salaryDeductionYen: number
  socialInsuranceYen: number
  socialInsuranceEstimated: boolean
  incomeTaxTaxableYen: number
  incomeTaxRate: number
  residentTaxableYen: number
  residentLevyBeforeAdjustYen: number
  adjustmentDeductionYen: number
  residentLevyYen: number
  limitYen: number
  safeLimitYen: number
}

export function salaryDeduction(salary: number): number {
  let d: number
  if (salary <= 2_200_000) d = 740_000
  else if (salary <= 3_600_000) d = Math.floor(salary * 0.3) + 80_000
  else if (salary <= 6_600_000) d = Math.floor(salary * 0.2) + 440_000
  else if (salary <= 8_500_000) d = Math.floor(salary * 0.1) + 1_100_000
  else d = 1_950_000
  return Math.min(d, salary)
}

export function basicDeductionIncomeTax(totalIncome: number): number {
  if (totalIncome <= 4_890_000) return 1_040_000
  if (totalIncome <= 6_550_000) return 670_000
  return 620_000 // 給与収入2,000万円以下（合計所得 約1,805万円以下）の範囲で有効
}

export const BASIC_DEDUCTION_RESIDENT = 430_000

export function incomeTaxRate(taxable: number): number {
  if (taxable <= 1_950_000) return 0.05
  if (taxable <= 3_300_000) return 0.1
  if (taxable <= 6_950_000) return 0.2
  if (taxable <= 9_000_000) return 0.23
  if (taxable <= 18_000_000) return 0.33
  if (taxable <= 40_000_000) return 0.4
  return 0.45
}

function spouseAmounts(income: number): { tax: number; resident: number; diff: number } {
  if (income <= 9_000_000) return { tax: 380_000, resident: 330_000, diff: 50_000 }
  if (income <= 9_500_000) return { tax: 260_000, resident: 220_000, diff: 40_000 }
  if (income <= 10_000_000) return { tax: 130_000, resident: 110_000, diff: 20_000 }
  return { tax: 0, resident: 0, diff: 0 }
}

const floorThousand = (n: number) => Math.floor(Math.max(0, n) / 1000) * 1000

export function validateTaxInput(input: TaxInput): string[] {
  const errors: string[] = []
  const isInt = (n: number) => Number.isFinite(n) && Number.isInteger(n)
  if (!isInt(input.salaryYen) || input.salaryYen < 0) errors.push('給与収入は0以上の整数（円）で入力してください。')
  else if (input.salaryYen > MAX_SALARY_YEN)
    errors.push('給与収入は2,000万円以下で入力してください（それ以上は本ツールの対象外です）。')
  if (input.socialInsuranceYen !== null) {
    if (!isInt(input.socialInsuranceYen) || input.socialInsuranceYen < 0)
      errors.push('社会保険料は0以上の整数（円）で入力してください（空欄なら概算します）。')
    else if (input.socialInsuranceYen > input.salaryYen) errors.push('社会保険料が給与収入を超えています。')
  }
  for (const [label, v] of [
    ['一般の扶養親族', input.generalDependents],
    ['特定扶養親族', input.specificDependents],
    ['老人扶養親族', input.elderlyDependents],
  ] as const) {
    if (!isInt(v) || v < 0 || v > 20) errors.push(`${label}の人数は0〜20の整数で入力してください。`)
  }
  if (!isInt(input.otherDeductionYen) || input.otherDeductionYen < 0)
    errors.push('その他の所得控除は0以上の整数（円）で入力してください。')
  if (!isInt(input.residentTaxCreditYen) || input.residentTaxCreditYen < 0)
    errors.push('住民税の税額控除は0以上の整数（円）で入力してください。')
  return errors
}

export function calculateLimit(input: TaxInput): LimitResult {
  const errors = validateTaxInput(input)
  if (errors.length > 0) throw new Error(errors.join('\n'))

  const salaryDeductionYen = salaryDeduction(input.salaryYen)
  const salaryIncomeYen = input.salaryYen - salaryDeductionYen
  const estimated = input.socialInsuranceYen === null
  const social = estimated
    ? Math.floor(input.salaryYen * DEFAULT_SOCIAL_INSURANCE_RATE)
    : (input.socialInsuranceYen as number)

  const sp = input.spouse ? spouseAmounts(salaryIncomeYen) : { tax: 0, resident: 0, diff: 0 }
  const depTax = input.generalDependents * 380_000 + input.specificDependents * 630_000 + input.elderlyDependents * 480_000
  const depRes = input.generalDependents * 330_000 + input.specificDependents * 450_000 + input.elderlyDependents * 380_000
  const depDiff = input.generalDependents * 50_000 + input.specificDependents * 180_000 + input.elderlyDependents * 100_000

  const taxDeductions =
    basicDeductionIncomeTax(salaryIncomeYen) + social + sp.tax + depTax + input.otherDeductionYen
  const resDeductions = BASIC_DEDUCTION_RESIDENT + social + sp.resident + depRes + input.otherDeductionYen

  const incomeTaxTaxableYen = floorThousand(salaryIncomeYen - taxDeductions)
  const residentTaxableYen = floorThousand(salaryIncomeYen - resDeductions)
  const rate = incomeTaxRate(incomeTaxTaxableYen)

  const levyBefore = Math.floor(residentTaxableYen * 0.1)
  const personalDiff = 50_000 + sp.diff + depDiff
  let adjust = 0
  if (residentTaxableYen > 0) {
    if (residentTaxableYen <= 2_000_000) adjust = Math.floor(Math.min(personalDiff, residentTaxableYen) * 0.05)
    else adjust = Math.floor(Math.max(personalDiff - (residentTaxableYen - 2_000_000), 50_000) * 0.05)
  }
  const levy = Math.max(0, levyBefore - adjust - input.residentTaxCreditYen)

  let limit = 0
  if (levy > 0) {
    limit = Math.floor((levy * 0.2) / (0.9 - rate * RECONSTRUCTION_FACTOR) + SELF_PAYMENT_YEN)
  }
  const safe = Math.floor((limit * 0.9) / 1000) * 1000

  return {
    salaryIncomeYen,
    salaryDeductionYen,
    socialInsuranceYen: social,
    socialInsuranceEstimated: estimated,
    incomeTaxTaxableYen,
    incomeTaxRate: rate,
    residentTaxableYen,
    residentLevyBeforeAdjustYen: levyBefore,
    adjustmentDeductionYen: adjust,
    residentLevyYen: levy,
    limitYen: limit,
    safeLimitYen: safe,
  }
}

/** 全角数字・カンマ・「円」を許容して整数に変換する。空文字は null、解釈不能は NaN。 */
export function parseYenText(text: string): number | null {
  const half = text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[，,\s円]/g, '')
    .replace(/[－−ー]/g, '-')
  if (half === '') return null
  if (!/^-?\d+$/.test(half)) return NaN
  return Number(half)
}

// ---- 寄附台帳 ----
export type DonationMethod = 'onestop' | 'kakutei'
export interface Donation {
  id: string
  date: string // YYYY-MM-DD
  municipality: string
  amountYen: number
  method: DonationMethod
  documentsDone: boolean
}

export function validateDonation(d: Omit<Donation, 'id' | 'documentsDone'>): string[] {
  const errors: string[] = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || Number.isNaN(Date.parse(d.date))) errors.push('寄附日は YYYY-MM-DD 形式で入力してください。')
  if (d.municipality.trim() === '') errors.push('自治体名を入力してください。')
  if (d.municipality.length > 50) errors.push('自治体名は50文字以内で入力してください。')
  if (!Number.isInteger(d.amountYen) || d.amountYen < SELF_PAYMENT_YEN + 1 || d.amountYen > 100_000_000)
    errors.push('寄附額は2,001円以上の整数（円）で入力してください。')
  return errors
}

export interface LedgerSummary {
  targetTotalYen: number
  targetCount: number
  otherYearCount: number
  oneStopMunicipalities: number
  remainingYen: number | null
  over: boolean
  oneStopOverLimit: boolean
}

export function summarizeLedger(entries: Donation[], limitYen: number | null): LedgerSummary {
  const target = entries.filter((e) => e.date.startsWith(`${TARGET_YEAR}-`))
  const total = target.reduce((s, e) => s + e.amountYen, 0)
  const munis = new Set(target.filter((e) => e.method === 'onestop').map((e) => e.municipality.trim()))
  return {
    targetTotalYen: total,
    targetCount: target.length,
    otherYearCount: entries.length - target.length,
    oneStopMunicipalities: munis.size,
    remainingYen: limitYen === null ? null : limitYen - total,
    over: limitYen !== null && total > limitYen,
    oneStopOverLimit: munis.size > 5,
  }
}

/** 2026-12-31 までの残り日数（当日は0）。対象年以外は null。 */
export function daysUntilDeadline(now: Date): number | null {
  if (now.getFullYear() !== TARGET_YEAR) return null
  const end = new Date(TARGET_YEAR, 11, 31)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((end.getTime() - today.getTime()) / 86_400_000)
}
