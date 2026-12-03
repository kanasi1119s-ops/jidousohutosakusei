// ふるさと納税の控除上限額（目安）の簡易計算ロジック。
// 給与所得者（給与収入のみ）を想定した概算であり、正確な額を保証するものではない。

export interface LimitInput {
  /** 給与収入（年額・円） */
  salaryYen: number
  /** 社会保険料（円）。null の場合は給与収入の15%で概算 */
  socialInsuranceYen: number | null
  /** 配偶者控除の対象となる配偶者がいる（配偶者の給与収入123万円以下を想定） */
  hasSpouse: boolean
  /** 一般の扶養親族（16〜18歳・23〜69歳）の人数 */
  dependentsGeneral: number
  /** 特定扶養親族（19〜22歳）の人数 */
  dependentsSpecific: number
  /** 老人扶養親族（70歳以上）の人数 */
  dependentsElderly: number
  /** その他の所得控除（医療費・生命保険料・iDeCo等の合計。所得税・住民税共通として扱う） */
  otherDeductionsYen: number
  /** 住民税の税額控除（住宅ローン控除の住民税分など。所得割額から差し引く額） */
  residentTaxCreditYen: number
}

export interface LimitResult {
  salaryIncomeYen: number
  socialInsuranceYen: number
  incomeTaxTaxableYen: number
  residentTaxTaxableYen: number
  incomeTaxRate: number
  residentTaxIncomePortionYen: number
  adjustmentDeductionYen: number
  /** 控除上限額（目安・円単位で切り捨て） */
  limitYen: number
  /** 少し余裕を持たせた目安（上限の90%を1,000円単位で切り捨て） */
  safeLimitYen: number
  /** 自己負担2,000円を除いた実質のお得額の目安は算出しない（返礼品の価値は人により異なるため） */
  selfPaymentYen: number
}

export const SELF_PAYMENT_YEN = 2000

export function employmentIncomeDeduction(salary: number): number {
  if (salary <= 0) return 0
  if (salary <= 1_900_000) return Math.min(650_000, salary)
  if (salary <= 3_600_000) return Math.floor(salary * 0.3 + 80_000)
  if (salary <= 6_600_000) return Math.floor(salary * 0.2 + 440_000)
  if (salary <= 8_500_000) return Math.floor(salary * 0.1 + 1_100_000)
  return 1_950_000
}

/** 所得税の基礎控除（令和7・8年分の特例込み。合計所得金額による） */
export function incomeTaxBasicDeduction(totalIncome: number): number {
  if (totalIncome <= 1_320_000) return 950_000
  if (totalIncome <= 3_360_000) return 880_000
  if (totalIncome <= 4_890_000) return 680_000
  if (totalIncome <= 6_550_000) return 630_000
  if (totalIncome <= 23_500_000) return 580_000
  if (totalIncome <= 24_000_000) return 480_000
  if (totalIncome <= 24_500_000) return 320_000
  if (totalIncome <= 25_000_000) return 160_000
  return 0
}

/** 住民税の基礎控除 */
export function residentTaxBasicDeduction(totalIncome: number): number {
  if (totalIncome <= 24_000_000) return 430_000
  if (totalIncome <= 24_500_000) return 290_000
  if (totalIncome <= 25_000_000) return 150_000
  return 0
}

/** 配偶者控除額（本人の合計所得金額による段階）。[所得税, 住民税] */
export function spouseDeduction(totalIncome: number): [number, number] {
  if (totalIncome <= 9_000_000) return [380_000, 330_000]
  if (totalIncome <= 9_500_000) return [260_000, 220_000]
  if (totalIncome <= 10_000_000) return [130_000, 110_000]
  return [0, 0]
}

export function incomeTaxRate(taxable: number): number {
  if (taxable <= 1_950_000) return 0.05
  if (taxable <= 3_300_000) return 0.1
  if (taxable <= 6_950_000) return 0.2
  if (taxable <= 9_000_000) return 0.23
  if (taxable <= 18_000_000) return 0.33
  if (taxable <= 40_000_000) return 0.4
  return 0.45
}

function floorThousand(n: number): number {
  return Math.floor(Math.max(0, n) / 1000) * 1000
}

function nonNegInt(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

export function validateInput(input: LimitInput): string[] {
  const errors: string[] = []
  if (!Number.isFinite(input.salaryYen) || input.salaryYen < 0) {
    errors.push('給与収入は0以上の数値で入力してください。')
  } else if (input.salaryYen > 100_000_000) {
    errors.push('給与収入は1億円以下で入力してください。')
  }
  if (input.socialInsuranceYen !== null && (!Number.isFinite(input.socialInsuranceYen) || input.socialInsuranceYen < 0)) {
    errors.push('社会保険料は0以上の数値で入力してください。')
  }
  for (const [label, v] of [
    ['一般の扶養親族', input.dependentsGeneral],
    ['特定扶養親族', input.dependentsSpecific],
    ['老人扶養親族', input.dependentsElderly],
  ] as const) {
    if (!Number.isInteger(v) || v < 0 || v > 20) errors.push(`${label}の人数は0〜20の整数で入力してください。`)
  }
  if (!Number.isFinite(input.otherDeductionsYen) || input.otherDeductionsYen < 0) {
    errors.push('その他の所得控除は0以上の数値で入力してください。')
  }
  if (!Number.isFinite(input.residentTaxCreditYen) || input.residentTaxCreditYen < 0) {
    errors.push('住民税の税額控除は0以上の数値で入力してください。')
  }
  return errors
}

export function calculateLimit(input: LimitInput): LimitResult {
  const salary = nonNegInt(input.salaryYen)
  const si = input.socialInsuranceYen === null ? Math.floor(salary * 0.15) : nonNegInt(input.socialInsuranceYen)
  const general = nonNegInt(input.dependentsGeneral)
  const specific = nonNegInt(input.dependentsSpecific)
  const elderly = nonNegInt(input.dependentsElderly)
  const other = nonNegInt(input.otherDeductionsYen)
  const credit = nonNegInt(input.residentTaxCreditYen)

  const salaryIncome = Math.max(0, salary - employmentIncomeDeduction(salary))

  const [spouseIT, spouseRT] = input.hasSpouse ? spouseDeduction(salaryIncome) : [0, 0]
  const depIT = general * 380_000 + specific * 630_000 + elderly * 480_000
  const depRT = general * 330_000 + specific * 450_000 + elderly * 380_000

  const itBasic = incomeTaxBasicDeduction(salaryIncome)
  const rtBasic = residentTaxBasicDeduction(salaryIncome)

  const itTaxable = floorThousand(salaryIncome - si - itBasic - spouseIT - depIT - other)
  const rtTaxable = floorThousand(salaryIncome - si - rtBasic - spouseRT - depRT - other)

  // 調整控除（人的控除の差額 × 5%）。基礎控除差は5万円として扱う簡易値。
  const personalDiff =
    (rtBasic > 0 ? 50_000 : 0) +
    (input.hasSpouse ? spouseIT - spouseRT : 0) +
    general * 50_000 +
    specific * 180_000 +
    elderly * 100_000
  let adjustment: number
  if (rtTaxable <= 0) {
    adjustment = 0
  } else if (rtTaxable <= 2_000_000) {
    adjustment = Math.floor(Math.min(personalDiff, rtTaxable) * 0.05)
  } else {
    adjustment = Math.max(2_500, Math.floor((personalDiff - (rtTaxable - 2_000_000)) * 0.05))
  }

  const incomePortion = Math.max(0, Math.floor(rtTaxable * 0.1) - adjustment - credit)
  const rate = incomeTaxRate(itTaxable)

  const specialRate = 0.9 - rate * 1.021
  let limit = 0
  if (incomePortion > 0 && specialRate > 0) {
    limit = Math.floor((incomePortion * 0.2) / specialRate + SELF_PAYMENT_YEN)
  }
  const safe = limit > SELF_PAYMENT_YEN ? floorThousand(limit * 0.9) : 0

  return {
    salaryIncomeYen: salaryIncome,
    socialInsuranceYen: si,
    incomeTaxTaxableYen: itTaxable,
    residentTaxTaxableYen: rtTaxable,
    incomeTaxRate: rate,
    residentTaxIncomePortionYen: incomePortion,
    adjustmentDeductionYen: adjustment,
    limitYen: limit,
    safeLimitYen: safe,
    selfPaymentYen: SELF_PAYMENT_YEN,
  }
}

/** 全角数字・カンマ等を含む入力を数値に変換する。空文字は null。解釈不能は NaN。 */
export function parseYenText(text: string): number | null {
  const t = text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[，,\s円¥￥]/g, '')
    .replace(/．/g, '.')
  if (t === '') return null
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN
  return Math.floor(Number(t))
}

export const DEFAULT_INPUT: LimitInput = {
  salaryYen: 5_000_000,
  socialInsuranceYen: null,
  hasSpouse: false,
  dependentsGeneral: 0,
  dependentsSpecific: 0,
  dependentsElderly: 0,
  otherDeductionsYen: 0,
  residentTaxCreditYen: 0,
}
