import type { Invoice, InvoiceTotals, LineItem, RateTotal, RoundingMode, TaxRate } from './types'

export const RATES: TaxRate[] = [10, 8, 0]

function applyRounding(value: number, mode: RoundingMode): number {
  // 浮動小数点の誤差（例: 0.1*3）で端数処理が狂わないよう、微小値で丸めてから処理する
  const v = Math.round(value * 1e6) / 1e6
  if (mode === 'floor') return Math.floor(v)
  if (mode === 'ceil') return Math.ceil(v)
  return Math.round(v)
}

/** 明細1行の税抜金額（円未満は四捨五入） */
export function lineAmount(item: Pick<LineItem, 'qty' | 'unitPrice'>): number {
  const qty = Number.isFinite(item.qty) ? item.qty : 0
  const price = Number.isFinite(item.unitPrice) ? item.unitPrice : 0
  return Math.round(Math.round(qty * 1000) * price / 1000)
}

/**
 * 源泉徴収税額（報酬・料金等の源泉所得税及び復興特別所得税）。
 * 支払金額が100万円以下: 10.21%、100万円超の部分: 20.42%。円未満切り捨て。
 */
export function withholdingTax(base: number): number {
  if (base <= 0) return 0
  const low = Math.min(base, 1_000_000)
  const high = Math.max(base - 1_000_000, 0)
  return Math.floor(low * 0.1021 + high * 0.2042)
}

/**
 * 適格請求書では、税率ごとに区分して合計した対価の額に対し、
 * 1請求書につき税率ごとに1回の端数処理を行う。
 */
export function calcTotals(invoice: Pick<Invoice, 'items' | 'rounding' | 'withholding'>): InvoiceTotals {
  const lineAmounts = invoice.items.map(lineAmount)
  const byRate: RateTotal[] = RATES.map((rate) => {
    const subtotal = invoice.items.reduce(
      (sum, item, i) => (item.taxRate === rate ? sum + lineAmounts[i] : sum),
      0,
    )
    const tax = rate === 0 ? 0 : applyRounding((subtotal * rate) / 100, invoice.rounding)
    return { rate, subtotal, tax }
  })
  const subtotal = byRate.reduce((s, r) => s + r.subtotal, 0)
  const tax = byRate.reduce((s, r) => s + r.tax, 0)
  const total = subtotal + tax
  const wh = invoice.withholding ? withholdingTax(subtotal) : 0
  return { lineAmounts, byRate, subtotal, tax, total, withholdingTax: wh, payable: total - wh }
}

export function formatYen(n: number): string {
  const sign = n < 0 ? '-' : ''
  return `${sign}¥${Math.abs(Math.round(n)).toLocaleString('en-US')}`
}
