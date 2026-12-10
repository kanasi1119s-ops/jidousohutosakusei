export type Rounding = 'floor' | 'round' | 'ceil'
export type TaxRate = 10 | 8

export interface Item {
  name: string
  qty: number
  unitPrice: number
  rate: TaxRate
}

export interface RateTotal {
  rate: TaxRate
  subtotal: number
  tax: number
}

export interface Totals {
  byRate: RateTotal[]
  subtotal: number
  tax: number
  total: number
}

export function lineAmount(item: Item): number {
  return Math.round(item.qty * item.unitPrice)
}

/** subtotal(整数円) × rate% の消費税額を整数で計算する。端数処理は税率ごとに1回のみ。 */
export function taxFor(subtotal: number, rate: number, rounding: Rounding): number {
  const n = subtotal * rate
  if (rounding === 'floor') return Math.floor(n / 100)
  if (rounding === 'ceil') return Math.ceil(n / 100)
  return Math.floor((n + 50) / 100)
}

export function computeTotals(items: Item[], rounding: Rounding): Totals {
  const byRate: RateTotal[] = []
  for (const rate of [10, 8] as TaxRate[]) {
    const rows = items.filter((i) => i.rate === rate)
    if (rows.length === 0) continue
    const subtotal = rows.reduce((s, i) => s + lineAmount(i), 0)
    byRate.push({ rate, subtotal, tax: taxFor(subtotal, rate, rounding) })
  }
  const subtotal = byRate.reduce((s, r) => s + r.subtotal, 0)
  const tax = byRate.reduce((s, r) => s + r.tax, 0)
  return { byRate, subtotal, tax, total: subtotal + tax }
}

/** 全角数字・カンマ付きの入力を数値に変換する。変換できなければ NaN。 */
export function parseNumber(text: string): number {
  const s = text.normalize('NFKC').replace(/[,\s]/g, '')
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}

export function normalizeRegNo(text: string): string {
  return text.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase()
}

/** 適格請求書発行事業者の登録番号（T + 13桁）の形式チェック。 */
export function isValidRegNo(text: string): boolean {
  return /^T\d{13}$/.test(normalizeRegNo(text))
}

export function formatYen(n: number): string {
  return '¥' + n.toLocaleString('ja-JP')
}
