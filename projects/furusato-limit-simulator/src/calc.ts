// ふるさと納税 控除上限額の目安計算（給与所得者・令和8年(2026年)寄附分）
// 根拠: 総務省「ふるさと納税のしくみ」等の公表算式を簡易化したもの。数値は目安であり確定額ではない。

export type SpouseType = 'none' | 'deduct'

export interface SimulatorInput {
  salaryYen: number // 給与収入（年間・額面）
  socialInsuranceYen: number | null // 社会保険料。null の場合は年収の15%で概算
  otherDeductionsYen: number // その他の所得控除（生命保険料控除・医療費控除等の合計）
  spouse: SpouseType // 配偶者控除の対象となる配偶者がいるか
  dependentsGeneral: number // 一般の控除対象扶養親族（16〜18歳、23〜69歳）
  dependentsSpecial: number // 特定扶養親族（19〜22歳）
  dependentsElderly: number // 老人扶養親族（70歳以上）
  donatedYen: number // 今年すでに寄附した額
}

export interface SimulationResult {
  salaryIncomeYen: number // 給与所得（給与所得控除後）
  socialInsuranceYen: number
  incomeTaxTaxableYen: number // 所得税の課税所得
  incomeTaxRate: number // 所得税の限界税率（0.05〜0.45）
  residentTaxableYen: number // 住民税の課税所得
  residentIncomeLevyYen: number // 住民税所得割額（調整控除後）
  limitYen: number // 控除上限額（目安・円単位）
  limitRoundedYen: number // 千円未満切り捨て
  safeLimitYen: number // 余裕を見た目安（上限の90%を千円未満切り捨て）
  remainingYen: number // 上限までの残り枠（千円未満切り捨て後の上限 − 寄附済み）
  selfBurdenYen: number // 自己負担額の目安
  overLimit: boolean
}

export const DEFAULT_INPUT: SimulatorInput = {
  salaryYen: 5_000_000,
  socialInsuranceYen: null,
  otherDeductionsYen: 0,
  spouse: 'none',
  dependentsGeneral: 0,
  dependentsSpecial: 0,
  dependentsElderly: 0,
  donatedYen: 0,
}

export function salaryIncomeDeduction(salary: number): number {
  if (salary <= 1_900_000) return Math.min(650_000, salary)
  if (salary <= 3_600_000) return Math.floor(salary * 0.3 + 80_000)
  if (salary <= 6_600_000) return Math.floor(salary * 0.2 + 440_000)
  if (salary <= 8_500_000) return Math.floor(salary * 0.1 + 1_100_000)
  return 1_950_000
}

function incomeTaxBasicDeduction(g: number): number {
  if (g <= 1_320_000) return 950_000
  if (g <= 3_360_000) return 880_000
  if (g <= 4_890_000) return 680_000
  if (g <= 6_550_000) return 630_000
  if (g <= 24_000_000) return 580_000
  if (g <= 24_500_000) return 480_000
  if (g <= 25_000_000) return 320_000
  return 0
}

function residentBasicDeduction(g: number): number {
  if (g <= 24_000_000) return 430_000
  if (g <= 24_500_000) return 290_000
  if (g <= 25_000_000) return 150_000
  return 0
}

function incomeTaxSpouse(g: number): number {
  if (g <= 9_000_000) return 380_000
  if (g <= 9_500_000) return 260_000
  if (g <= 10_000_000) return 130_000
  return 0
}

function residentSpouse(g: number): number {
  if (g <= 9_000_000) return 330_000
  if (g <= 9_500_000) return 220_000
  if (g <= 10_000_000) return 110_000
  return 0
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
  return Math.floor(n / 1000) * 1000
}

export function estimateSocialInsurance(salary: number): number {
  return Math.floor(salary * 0.15)
}

export function validateInput(input: SimulatorInput): string[] {
  const errors: string[] = []
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  if (!num(input.salaryYen) || input.salaryYen < 0 || input.salaryYen > 1_000_000_000)
    errors.push('給与収入は0以上10億円以下の数値で入力してください。')
  if (input.socialInsuranceYen !== null && (!num(input.socialInsuranceYen) || input.socialInsuranceYen < 0))
    errors.push('社会保険料は0以上の数値で入力してください（空欄なら概算します）。')
  if (!num(input.otherDeductionsYen) || input.otherDeductionsYen < 0)
    errors.push('その他の所得控除は0以上の数値で入力してください。')
  if (!num(input.donatedYen) || input.donatedYen < 0)
    errors.push('寄附済み額は0以上の数値で入力してください。')
  for (const [k, label] of [
    ['dependentsGeneral', '一般の扶養親族'],
    ['dependentsSpecial', '特定扶養親族'],
    ['dependentsElderly', '老人扶養親族'],
  ] as const) {
    const v = input[k]
    if (!num(v) || v < 0 || v > 20 || !Number.isInteger(v)) errors.push(`${label}の人数は0〜20の整数で入力してください。`)
  }
  if (input.spouse !== 'none' && input.spouse !== 'deduct') errors.push('配偶者の区分が不正です。')
  return errors
}

export function simulate(input: SimulatorInput): SimulationResult {
  const salary = Math.floor(input.salaryYen)
  const salaryIncome = Math.max(0, salary - salaryIncomeDeduction(salary))
  const g = salaryIncome // 給与所得のみを合計所得金額とみなす
  const si = Math.floor(input.socialInsuranceYen ?? estimateSocialInsurance(salary))
  const other = Math.floor(input.otherDeductionsYen)
  const nG = input.dependentsGeneral
  const nS = input.dependentsSpecial
  const nE = input.dependentsElderly
  const hasSpouse = input.spouse === 'deduct'

  const itPersonal =
    incomeTaxBasicDeduction(g) +
    (hasSpouse ? incomeTaxSpouse(g) : 0) +
    nG * 380_000 +
    nS * 630_000 +
    nE * 480_000
  const rtPersonal =
    residentBasicDeduction(g) +
    (hasSpouse ? residentSpouse(g) : 0) +
    nG * 330_000 +
    nS * 450_000 +
    nE * 380_000

  const itTaxable = floorThousand(Math.max(0, g - si - other - itPersonal))
  const rtTaxable = floorThousand(Math.max(0, g - si - other - rtPersonal))
  const rate = incomeTaxRate(itTaxable)

  // 調整控除（人的控除額の差）
  let basicDiff = 50_000
  if (g > 25_000_000) basicDiff = 0
  else if (g > 24_500_000) basicDiff = 10_000
  else if (g > 24_000_000) basicDiff = 30_000
  const spouseDiff = hasSpouse ? (g <= 9_000_000 ? 50_000 : g <= 9_500_000 ? 40_000 : g <= 10_000_000 ? 20_000 : 0) : 0
  const personalDiff = basicDiff + spouseDiff + nG * 50_000 + nS * 180_000 + nE * 100_000
  let adjustment = 0
  if (g <= 25_000_000 && rtTaxable > 0) {
    if (rtTaxable <= 2_000_000) adjustment = Math.floor(Math.min(personalDiff, rtTaxable) * 0.05)
    else adjustment = Math.floor(Math.max(personalDiff - (rtTaxable - 2_000_000), 50_000) * 0.05)
  }
  const levy = Math.max(0, Math.floor(rtTaxable * 0.1) - adjustment)

  const limit = levy > 0 ? Math.floor((levy * 0.2) / (0.9 - rate * 1.021) + 2000) : 0
  const limitRounded = floorThousand(limit)
  const safe = floorThousand(limit * 0.9)
  const donated = Math.floor(input.donatedYen)
  const overLimit = donated > limitRounded
  const remaining = Math.max(0, limitRounded - donated)
  const selfBurden = donated >= 2000 ? (overLimit ? 2000 + (donated - limitRounded) : 2000) : donated

  return {
    salaryIncomeYen: salaryIncome,
    socialInsuranceYen: si,
    incomeTaxTaxableYen: itTaxable,
    incomeTaxRate: rate,
    residentTaxableYen: rtTaxable,
    residentIncomeLevyYen: levy,
    limitYen: limit,
    limitRoundedYen: limitRounded,
    safeLimitYen: safe,
    remainingYen: remaining,
    selfBurdenYen: selfBurden,
    overLimit,
  }
}

// 参考表: 同じ家族構成で年収だけ変えた場合の上限額
export const REFERENCE_SALARIES = [3_000_000, 4_000_000, 5_000_000, 6_000_000, 7_000_000, 8_000_000, 10_000_000, 12_000_000, 15_000_000]

export function referenceTable(base: SimulatorInput): { salaryYen: number; limitRoundedYen: number }[] {
  return REFERENCE_SALARIES.map((s) => ({
    salaryYen: s,
    limitRoundedYen: simulate({ ...base, salaryYen: s, socialInsuranceYen: null, donatedYen: 0 }).limitRoundedYen,
  }))
}
