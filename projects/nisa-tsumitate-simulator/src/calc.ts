import {
  TSUMITATE_ANNUAL_YEN,
  GROWTH_ANNUAL_YEN,
  LIFETIME_TOTAL_YEN,
  GROWTH_LIFETIME_YEN,
  TAX_RATE,
} from './limits'

export interface SimInput {
  initialYen: number // 開始時の一括投資（成長投資枠として扱う）
  monthlyTsumitateYen: number
  monthlyGrowthYen: number
  years: number
  annualReturnPct: number
}

export interface YearRow {
  year: number
  principalYen: number
  valueYen: number
  gainYen: number
}

export interface SimResult {
  rows: YearRow[]
  finalPrincipalYen: number
  finalValueYen: number
  finalGainYen: number
  taxSavedYen: number // 同じ運用を課税口座で行った場合に課される税額の目安（NISAメリット）
  excludedYen: number // 入力のうちNISA枠に収まらず試算から除外した金額
  warnings: string[]
}

export function validateInput(i: SimInput): string[] {
  const e: string[] = []
  const nonNeg = (v: number, name: string) => {
    if (!Number.isFinite(v) || v < 0) e.push(`${name}は0以上の数値で入力してください。`)
  }
  nonNeg(i.initialYen, '初期投資額')
  nonNeg(i.monthlyTsumitateYen, 'つみたて投資枠の毎月積立額')
  nonNeg(i.monthlyGrowthYen, '成長投資枠の毎月積立額')
  if (!Number.isFinite(i.years) || !Number.isInteger(i.years) || i.years < 1 || i.years > 60) {
    e.push('運用年数は1〜60の整数で入力してください。')
  }
  if (!Number.isFinite(i.annualReturnPct) || i.annualReturnPct < -20 || i.annualReturnPct > 30) {
    e.push('想定年利は-20〜30(%)の範囲で入力してください。')
  }
  for (const v of [i.initialYen, i.monthlyTsumitateYen, i.monthlyGrowthYen]) {
    if (Number.isFinite(v) && v > 1e10) {
      e.push('金額が大きすぎます（100億円以下で入力してください）。')
      break
    }
  }
  return e
}

export function simulate(i: SimInput): SimResult {
  const monthlyRate = Math.pow(1 + i.annualReturnPct / 100, 1 / 12) - 1
  let tTotal = 0
  let gTotal = 0
  let balance = 0
  let requested = 0
  let accepted = 0
  const rows: YearRow[] = []

  for (let y = 1; y <= i.years; y++) {
    let tYear = 0
    let gYear = 0
    const take = (want: number, kind: 't' | 'g'): number => {
      requested += want
      const annualRoom = kind === 't' ? TSUMITATE_ANNUAL_YEN - tYear : GROWTH_ANNUAL_YEN - gYear
      const kindLifeRoom = kind === 'g' ? GROWTH_LIFETIME_YEN - gTotal : Infinity
      const totalRoom = LIFETIME_TOTAL_YEN - tTotal - gTotal
      const amt = Math.max(0, Math.min(want, annualRoom, kindLifeRoom, totalRoom))
      if (kind === 't') {
        tYear += amt
        tTotal += amt
      } else {
        gYear += amt
        gTotal += amt
      }
      accepted += amt
      return amt
    }
    if (y === 1) balance += take(i.initialYen, 'g')
    for (let m = 0; m < 12; m++) {
      const c = take(i.monthlyTsumitateYen, 't') + take(i.monthlyGrowthYen, 'g')
      balance = (balance + c) * (1 + monthlyRate)
    }
    const principal = tTotal + gTotal
    rows.push({ year: y, principalYen: principal, valueYen: balance, gainYen: balance - principal })
  }

  const last = rows[rows.length - 1]
  const excluded = requested - accepted
  const warnings: string[] = []
  if (excluded > 0) {
    warnings.push(
      'NISAの年間投資枠または生涯投資枠を超える分は非課税対象外のため、試算から除外しています。',
    )
  }
  return {
    rows,
    finalPrincipalYen: last.principalYen,
    finalValueYen: last.valueYen,
    finalGainYen: last.gainYen,
    taxSavedYen: last.gainYen > 0 ? last.gainYen * TAX_RATE : 0,
    excludedYen: excluded,
    warnings,
  }
}
