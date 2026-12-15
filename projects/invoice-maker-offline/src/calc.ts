import { parseInteger, parseQuantityCenti } from './normalize'
import type { DocState, PriceMode, RoundingMode, TaxRate } from './types'

export const MAX_UNIT_PRICE = 100_000_000
export const MAX_QTY_CENTI = 99_999 * 100
export const MAX_TOTAL = 1_000_000_000_000

/** 符号付き整数の割り算を、指定の端数処理で整数化する（絶対値に対して処理し符号を戻す） */
export function divRound(num: number, den: number, mode: RoundingMode): number {
  const sign = num < 0 ? -1 : 1
  const a = Math.abs(num)
  const r = a % den
  const q = (a - r) / den
  let result: number
  if (r === 0) result = q
  else if (mode === 'floor') result = q
  else if (mode === 'ceil') result = q + 1
  else result = r * 2 >= den ? q + 1 : q
  return result === 0 ? 0 : sign * result
}

export interface ComputedLine {
  index: number
  name: string
  qtyCenti: number
  unitPrice: number
  taxRate: number
  /** 明細金額（数量×単価。税抜モードなら税抜、税込モードなら税込） */
  amount: number
}

export interface RateSummary {
  rate: number
  /** 税抜対象額 */
  net: number
  tax: number
  /** 税込額 */
  gross: number
}

export interface ComputedDocument {
  errors: string[]
  lines: ComputedLine[]
  rates: RateSummary[]
  netTotal: number
  taxTotal: number
  grossTotal: number
  withholding: number
  payable: number
}

export function rateNumber(rate: TaxRate): number {
  return Number(rate)
}

export function computeWithholding(netBase: number): number {
  if (netBase <= 0) return 0
  const threshold = 1_000_000
  if (netBase <= threshold) return Math.floor((netBase * 1021) / 10000)
  // 100万円以下の部分は10.21%、超える部分は20.42%（復興特別所得税を含む）。1円未満切捨て
  return Math.floor((threshold * 1021) / 10000 + ((netBase - threshold) * 2042) / 10000)
}

export function computeDocument(doc: DocState): ComputedDocument {
  const errors: string[] = []
  const lines: ComputedLine[] = []

  doc.items.forEach((item, i) => {
    const row = i + 1
    const blank = !item.name.trim() && !item.qty.trim() && !item.unitPrice.trim()
    if (blank) return
    if (!item.name.trim()) errors.push(`明細${row}: 品名が未入力です。`)
    const qty = parseQuantityCenti(item.qty.trim() === '' ? '1' : item.qty)
    const price = parseInteger(item.unitPrice)
    let ok = true
    if (!qty.ok) {
      errors.push(`明細${row}: 数量は0以上の数値（小数は2桁まで）で入力してください。`)
      ok = false
    } else if (qty.value > MAX_QTY_CENTI) {
      errors.push(`明細${row}: 数量が大きすぎます（99,999まで）。`)
      ok = false
    }
    if (!price.ok) {
      errors.push(`明細${row}: 単価は整数（円）で入力してください。値引きはマイナスで入力できます。`)
      ok = false
    } else if (Math.abs(price.value) > MAX_UNIT_PRICE) {
      errors.push(`明細${row}: 単価が大きすぎます（1億円まで）。`)
      ok = false
    }
    if (!ok || !qty.ok || !price.ok) return
    lines.push({
      index: row,
      name: item.name.trim(),
      qtyCenti: qty.value,
      unitPrice: price.value,
      taxRate: rateNumber(item.taxRate),
      amount: divRound(price.value * qty.value, 100, doc.rounding),
    })
  })

  const rates = summarizeByRate(lines, doc.priceMode, doc.rounding)
  const netTotal = rates.reduce((s, r) => s + r.net, 0)
  const taxTotal = rates.reduce((s, r) => s + r.tax, 0)
  const grossTotal = netTotal + taxTotal
  if (Math.abs(grossTotal) > MAX_TOTAL) errors.push('合計金額が大きすぎます（1兆円まで）。')
  const withholding = doc.withholding && errors.length === 0 ? computeWithholding(netTotal) : 0
  return {
    errors,
    lines,
    rates,
    netTotal,
    taxTotal,
    grossTotal,
    withholding,
    payable: grossTotal - withholding,
  }
}

/** 適格請求書の端数処理: 税率ごとに、1請求書につき1回だけ行う（明細ごとには行わない） */
export function summarizeByRate(
  lines: ComputedLine[],
  mode: PriceMode,
  rounding: RoundingMode,
): RateSummary[] {
  const order = [10, 8, 0]
  const result: RateSummary[] = []
  for (const rate of order) {
    const group = lines.filter((l) => l.taxRate === rate)
    if (group.length === 0) continue
    const sum = group.reduce((s, l) => s + l.amount, 0)
    if (rate === 0) {
      result.push({ rate, net: sum, tax: 0, gross: sum })
    } else if (mode === 'exclusive') {
      const tax = divRound(sum * rate, 100, rounding)
      result.push({ rate, net: sum, tax, gross: sum + tax })
    } else {
      const tax = divRound(sum * rate, 100 + rate, rounding)
      result.push({ rate, net: sum - tax, tax, gross: sum })
    }
  }
  return result
}

export function formatYen(n: number): string {
  const sign = n < 0 ? '-' : ''
  return `${sign}¥${Math.abs(n).toLocaleString('ja-JP')}`
}

export function formatQty(centi: number): string {
  const i = Math.floor(centi / 100)
  const f = centi % 100
  if (f === 0) return i.toLocaleString('ja-JP')
  return `${i.toLocaleString('ja-JP')}.${String(f).padStart(2, '0').replace(/0$/, '')}`
}
