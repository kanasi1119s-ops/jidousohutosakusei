// 新NISA 積立シミュレーションの計算ロジック（副作用なし）
// 月次複利: 年利(実効)から月利 r_m = (1+r)^(1/12) - 1 を求め、毎月初に積立 → 月内で運用、と仮定する。

export const NISA_ANNUAL_LIMIT_YEN = 3_600_000 // 年間投資枠 (つみたて120万 + 成長240万)
export const NISA_LIFETIME_LIMIT_YEN = 18_000_000 // 生涯投資枠（簿価残高ベース）
export const TAX_RATE = 0.20315 // 譲渡益・配当に対する課税口座の税率（所得税15.315% + 住民税5%）

export interface SimInput {
  monthlyYen: number // 毎月の積立額
  initialYen: number // 初期投資額（運用開始時の一括投資）
  annualRatePct: number // 想定年利（実効・%）
  years: number // 運用年数
}

export interface YearRow {
  year: number
  principalYen: number // 累計元本
  valueYen: number // 年末評価額
  gainYen: number // 運用益（評価額-元本）
}

export interface SimResult {
  rows: YearRow[]
  principalYen: number
  valueYen: number
  gainYen: number
  taxableAccountTaxYen: number // 課税口座で最終売却した場合の概算税額
  nisaAdvantageYen: number // NISAの非課税メリット（= 概算税額）
  annualContributionYen: number // 初年度の年間投資額（初期含む）
  exceedsAnnualLimit: boolean
  exceedsLifetimeLimit: boolean
  lifetimeLimitReachedYear: number | null // 生涯枠に達する年（なければ null）
}

export function validateInput(i: SimInput): string[] {
  const errors: string[] = []
  const finite = [i.monthlyYen, i.initialYen, i.annualRatePct, i.years].every((v) => Number.isFinite(v))
  if (!finite) return ['すべての項目に数値を入力してください。']
  if (i.monthlyYen < 0) errors.push('毎月の積立額は0以上で入力してください。')
  if (i.initialYen < 0) errors.push('初期投資額は0以上で入力してください。')
  if (i.monthlyYen > 100_000_000 || i.initialYen > 10_000_000_000) errors.push('金額が大きすぎます。')
  if (i.annualRatePct < -50 || i.annualRatePct > 50) errors.push('想定年利は-50〜50%の範囲で入力してください。')
  if (!Number.isInteger(i.years) || i.years < 1 || i.years > 60) errors.push('運用年数は1〜60の整数で入力してください。')
  if (i.monthlyYen === 0 && i.initialYen === 0) errors.push('積立額または初期投資額のどちらかは0より大きくしてください。')
  return errors
}

export function monthlyRate(annualRatePct: number): number {
  return Math.pow(1 + annualRatePct / 100, 1 / 12) - 1
}

export function simulate(i: SimInput): SimResult {
  const rm = monthlyRate(i.annualRatePct)
  let value = i.initialYen
  let principal = i.initialYen
  const rows: YearRow[] = []
  let reached: number | null = i.initialYen >= NISA_LIFETIME_LIMIT_YEN ? 0 : null
  for (let y = 1; y <= i.years; y++) {
    for (let m = 0; m < 12; m++) {
      value = (value + i.monthlyYen) * (1 + rm)
      principal += i.monthlyYen
      if (reached === null && principal >= NISA_LIFETIME_LIMIT_YEN) reached = y
    }
    rows.push({ year: y, principalYen: principal, valueYen: value, gainYen: value - principal })
  }
  const gain = value - principal
  const tax = gain > 0 ? gain * TAX_RATE : 0
  const annualContribution = i.initialYen + i.monthlyYen * 12
  return {
    rows,
    principalYen: principal,
    valueYen: value,
    gainYen: gain,
    taxableAccountTaxYen: tax,
    nisaAdvantageYen: tax,
    annualContributionYen: annualContribution,
    exceedsAnnualLimit: annualContribution > NISA_ANNUAL_LIMIT_YEN,
    exceedsLifetimeLimit: principal > NISA_LIFETIME_LIMIT_YEN,
    lifetimeLimitReachedYear: reached,
  }
}

/** 目標評価額に到達するために必要な毎月積立額（初期投資額は考慮）。0未満になる場合は0。 */
export function requiredMonthly(targetYen: number, initialYen: number, annualRatePct: number, years: number): number {
  const rm = monthlyRate(annualRatePct)
  const n = years * 12
  const growth = Math.pow(1 + rm, n)
  const annuity = rm === 0 ? n : ((growth - 1) / rm) * (1 + rm)
  const need = targetYen - initialYen * growth
  return need <= 0 ? 0 : Math.ceil(need / annuity)
}

/** 全角数字・カンマ等を含む入力を数値に変換する。変換できなければ NaN。 */
export function parseJpNumber(text: string): number {
  const half = text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[－−ー]/g, '-')
    .replace(/[,，、\s円%％]/g, '')
  if (half === '' || !/^-?\d*\.?\d+$/.test(half)) return NaN
  return Number(half)
}
