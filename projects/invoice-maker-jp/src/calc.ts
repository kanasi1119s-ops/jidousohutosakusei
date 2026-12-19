// 適格請求書（インボイス）の金額計算。
// 端数処理は「税率ごとに区分して合計した対価の額」に対し、請求書1枚につき税率ごとに1回行う。
export type TaxRate = 10 | 8 | 0
export type Rounding = 'floor' | 'round' | 'ceil'

// 1明細の上限（円）。数量(小数3桁)×単価を整数化しても 2^53 を超えないための安全域
export const MAX_LINE_YEN = 1_000_000_000_000

export const TAX_RATES: TaxRate[] = [10, 8, 0]

export interface Line {
  description: string
  quantity: number
  unitPriceYen: number
  taxRate: TaxRate
}

export interface RateSummary {
  taxRate: TaxRate
  subtotalYen: number
  taxYen: number
}

export interface InvoiceTotals {
  byRate: RateSummary[]
  subtotalYen: number
  taxYen: number
  totalYen: number
}

// 全角数字・全角カンマ等を半角に直して数値化する。不正なら NaN。
export function parseNumber(text: string): number {
  const s = text.normalize('NFKC').replace(/[,\s]/g, '').replace(/円$/, '')
  if (s === '' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN
  return Number(s)
}

function roundBy(n: number, d: number, mode: Rounding): number {
  // n, d は整数。符号は絶対値で丸めてから戻す（値引き行の対称性のため）
  const sign = n < 0 ? -1 : 1
  const a = Math.abs(n)
  let q: number
  if (mode === 'floor') q = Math.floor(a / d)
  else if (mode === 'ceil') q = Math.ceil(a / d)
  else q = Math.floor((a * 2 + d) / (d * 2))
  return sign * q
}

export function lineAmountYen(line: Line, mode: Rounding): number {
  // 浮動小数点誤差（1.15*100=114.99999999999999 等）を避けるため、小数3桁を整数化して計算する
  const q = Math.round(line.quantity * 1000)
  const u = Math.round(line.unitPriceYen)
  return roundBy(q * u, 1000, mode)
}

export function calcTotals(lines: Line[], mode: Rounding): InvoiceTotals {
  const byRate: RateSummary[] = TAX_RATES.map((taxRate) => {
    const subtotalYen = lines
      .filter((l) => l.taxRate === taxRate)
      .reduce((sum, l) => sum + lineAmountYen(l, mode), 0)
    return { taxRate, subtotalYen, taxYen: roundBy(subtotalYen * taxRate, 100, mode) }
  })
  const subtotalYen = byRate.reduce((s, r) => s + r.subtotalYen, 0)
  const taxYen = byRate.reduce((s, r) => s + r.taxYen, 0)
  return { byRate, subtotalYen, taxYen, totalYen: subtotalYen + taxYen }
}

export function formatYen(n: number): string {
  return (n < 0 ? '-' : '') + '¥' + Math.abs(n).toLocaleString('ja-JP')
}

// 登録番号: T + 13桁の数字
export function normalizeRegistrationNumber(text: string): string {
  return text.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase()
}

export function isValidRegistrationNumber(text: string): boolean {
  return /^T\d{13}$/.test(normalizeRegistrationNumber(text))
}
