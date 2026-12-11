import {
  INCOME_TAX_BASIC_DEDUCTION,
  INCOME_TAX_BRACKETS,
  PERSONAL_DEDUCTIONS,
  RESIDENT_TAX_BASIC_DEDUCTION,
  SALARY_DEDUCTION_BANDS,
  SALARY_DEDUCTION_MAX,
  SALARY_DEDUCTION_MIN,
  SELF_PAYMENT_YEN,
  SOCIAL_INSURANCE_RATE_DEFAULT,
} from './thresholds'

export interface EstimateInput {
  /** 給与収入（年収・額面） */
  annualSalaryYen: number
  /** 社会保険料の年額。null のとき概算率で計算 */
  socialInsuranceYen: number | null
  /** 配偶者控除を受ける配偶者がいる */
  hasSpouse: boolean
  /** 一般の扶養親族（16歳以上）の人数（特定扶養以外） */
  dependents: number
  /** 特定扶養親族（19歳以上23歳未満）の人数 */
  specificDependents: number
  /** その他の所得控除の合計（生命保険料控除・医療費控除など。所得税・住民税で同額とみなす） */
  otherDeductionsYen: number
}

export interface LimitResult {
  /** 控除上限額の目安（円）。計算不能のとき null */
  limitYen: number | null
  /** 使用した住民税所得割額（円） */
  residentIncomeTaxYen: number
  /** 使用した所得税率 */
  incomeTaxRate: number
  /** 概算モードの内訳（所得割額・税率を直接指定した場合は null） */
  breakdown: EstimateBreakdown | null
}

export interface EstimateBreakdown {
  salaryIncomeYen: number
  socialInsuranceYen: number
  incomeTaxTaxableYen: number
  residentTaxTaxableYen: number
  adjustmentCreditYen: number
}

const floorTo = (n: number, unit: number) => Math.floor(n / unit) * unit

export function salaryDeduction(salaryYen: number): number {
  if (salaryYen <= 0) return 0
  if (salaryYen > 8_500_000) return SALARY_DEDUCTION_MAX
  const band = SALARY_DEDUCTION_BANDS.find((b) => salaryYen <= b.upTo)!
  const byFormula = Math.floor(salaryYen * band.rate + band.add)
  // 給与収入が最低保障額に満たないときは収入全額が控除の上限
  return Math.min(salaryYen, Math.max(SALARY_DEDUCTION_MIN, byFormula))
}

export function salaryIncome(salaryYen: number): number {
  return Math.max(0, salaryYen - salaryDeduction(salaryYen))
}

function lookupTier(
  table: ReadonlyArray<{ upTo: number; amount: number }>,
  totalIncome: number,
): number {
  const tier = table.find((t) => totalIncome <= t.upTo)
  return tier ? tier.amount : 0
}

export function incomeTaxBasicDeduction(totalIncomeYen: number): number {
  return lookupTier(INCOME_TAX_BASIC_DEDUCTION, totalIncomeYen)
}

export function residentTaxBasicDeduction(totalIncomeYen: number): number {
  return lookupTier(RESIDENT_TAX_BASIC_DEDUCTION, totalIncomeYen)
}

export function incomeTaxRateFor(taxableYen: number): number {
  const b = INCOME_TAX_BRACKETS.find((x) => taxableYen <= x.upTo)!
  return b.rate
}

/** 入力値を非負の整数に正規化（NaN・負数・小数を安全側に丸める） */
export function sanitizeYen(v: number): number {
  if (!Number.isFinite(v) || v < 0) return 0
  return Math.floor(v)
}

export function estimateLimit(raw: EstimateInput): LimitResult {
  const salary = sanitizeYen(raw.annualSalaryYen)
  const dependents = Math.min(20, Math.floor(sanitizeYen(raw.dependents)))
  const specific = Math.min(20, Math.floor(sanitizeYen(raw.specificDependents)))
  const other = sanitizeYen(raw.otherDeductionsYen)
  const social =
    raw.socialInsuranceYen === null
      ? Math.floor(salary * SOCIAL_INSURANCE_RATE_DEFAULT)
      : sanitizeYen(raw.socialInsuranceYen)

  const income = salaryIncome(salary)
  const P = PERSONAL_DEDUCTIONS
  const spouse = raw.hasSpouse ? 1 : 0

  const incomeTaxPersonal =
    spouse * P.spouse.incomeTax + dependents * P.dependent.incomeTax + specific * P.specificDependent.incomeTax
  const residentPersonal =
    spouse * P.spouse.residentTax +
    dependents * P.dependent.residentTax +
    specific * P.specificDependent.residentTax

  const itTaxable = floorTo(
    Math.max(0, income - social - incomeTaxBasicDeduction(income) - incomeTaxPersonal - other),
    1000,
  )
  const rtTaxable = floorTo(
    Math.max(0, income - social - residentTaxBasicDeduction(income) - residentPersonal - other),
    1000,
  )

  // 調整控除（課税所得200万円以下／超で計算が異なる）
  const diff =
    P.basicAdjust + spouse * P.spouse.adjust + dependents * P.dependent.adjust + specific * P.specificDependent.adjust
  const adjustBase =
    rtTaxable <= 2_000_000 ? Math.min(diff, rtTaxable) : Math.max(diff - (rtTaxable - 2_000_000), 50_000)
  const adjustment = rtTaxable === 0 ? 0 : Math.floor(adjustBase * 0.05)

  const residentIncomeTax = Math.max(0, Math.floor((rtTaxable * 0.1 - adjustment) / 100) * 100)
  const rate = incomeTaxRateFor(itTaxable)

  const limit = limitFromResidentTax(residentIncomeTax, rate)
  return {
    limitYen: limit,
    residentIncomeTaxYen: residentIncomeTax,
    incomeTaxRate: rate,
    breakdown: {
      salaryIncomeYen: income,
      socialInsuranceYen: social,
      incomeTaxTaxableYen: itTaxable,
      residentTaxTaxableYen: rtTaxable,
      adjustmentCreditYen: adjustment,
    },
  }
}

/**
 * 控除上限額 = 住民税所得割額 × 20% ÷ (90% − 所得税率 × 1.021) + 2,000円
 * 所得割額が 0 のときは上限なし（自己負担 2,000円のみ＝実質控除なし）として 0 を返す。
 */
export function limitFromResidentTax(residentIncomeTaxYen: number, incomeTaxRate: number): number | null {
  const base = sanitizeYen(residentIncomeTaxYen)
  if (base === 0) return 0
  const denom = 0.9 - incomeTaxRate * 1.021
  if (!(denom > 0)) return null
  // 控除上限額は1円単位の端数を切り捨てて表示する（目安）
  return Math.floor((base * 0.2) / denom + SELF_PAYMENT_YEN)
}

export function directLimit(residentIncomeTaxYen: number, incomeTaxRate: number): LimitResult {
  const base = sanitizeYen(residentIncomeTaxYen)
  return {
    limitYen: limitFromResidentTax(base, incomeTaxRate),
    residentIncomeTaxYen: base,
    incomeTaxRate,
    breakdown: null,
  }
}

/** 全角数字・カンマ・円記号を許容して数値化。解釈できなければ null */
export function parseYenInput(text: string): number | null {
  const normalized = text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，、\s円¥￥]/g, '')
  if (normalized === '') return null
  if (!/^\d+$/.test(normalized)) return null
  const n = Number(normalized)
  return Number.isSafeInteger(n) ? n : null
}
