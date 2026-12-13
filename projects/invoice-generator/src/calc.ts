import type { Invoice, LineItem, PriceMode, Rounding, TaxRate } from './types'

const FULL_WIDTH_OFFSET = 0xfee0

/** 全角数字・全角記号を半角に直し、カンマ・空白・円記号を除去する */
export function normalizeNumericText(text: string): string {
  return text
    .replace(/[０-９．－]/g, (c) => String.fromCharCode(c.charCodeAt(0) - FULL_WIDTH_OFFSET))
    .replace(/[，,\s¥￥円]/g, '')
}

/** 数値として解釈できなければ null */
export function parseNumber(text: string): number | null {
  const t = normalizeNumericText(text)
  if (t === '' || !/^-?\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** 整数の n/d を指定の丸め方で整数化する（浮動小数点誤差を避ける） */
export function roundDiv(n: number, d: number, mode: Rounding): number {
  const neg = n < 0
  const a = Math.abs(n)
  const q = Math.floor(a / d)
  const r = a - q * d
  let res = q
  if (r > 0) {
    if (mode === 'ceil') res = q + 1
    else if (mode === 'round' && r * 2 >= d) res = q + 1
  }
  return neg ? -res : res
}

/** 行の金額（数量は小数第2位まで）。 */
export function lineAmount(item: LineItem, rounding: Rounding): number {
  const qty100 = Math.round(item.quantity * 100)
  return roundDiv(qty100 * item.unitPrice, 100, rounding)
}

export interface RateSummary {
  rate: TaxRate
  subtotal: number // 税抜
  tax: number
  total: number // 税込
}

export interface InvoiceTotals {
  byRate: RateSummary[]
  subtotal: number
  tax: number
  total: number
  withholding: number
  payable: number
}

/** 報酬等の源泉徴収税額（復興特別所得税込み）。100万円以下10.21%、超過分20.42%。円未満切捨て。 */
export function withholdingTax(baseYen: number): number {
  if (baseYen <= 0) return 0
  const limit = 1_000_000
  if (baseYen <= limit) return Math.floor((baseYen * 1021) / 10000)
  return Math.floor((limit * 1021) / 10000) + Math.floor(((baseYen - limit) * 2042) / 10000)
}

export function calcTotals(
  items: LineItem[],
  priceMode: PriceMode,
  rounding: Rounding,
  withholding: boolean,
): InvoiceTotals {
  const rates: TaxRate[] = [10, 8, 0]
  const byRate: RateSummary[] = []
  for (const rate of rates) {
    const group = items.filter((i) => i.taxRate === rate)
    if (group.length === 0) continue
    const sum = group.reduce((s, i) => s + lineAmount(i, rounding), 0)
    // 税率ごとに1回だけ端数処理（適格請求書の要件）
    if (priceMode === 'exclusive') {
      const tax = roundDiv(sum * rate, 100, rounding)
      byRate.push({ rate, subtotal: sum, tax, total: sum + tax })
    } else {
      const tax = roundDiv(sum * rate, 100 + rate, rounding)
      byRate.push({ rate, subtotal: sum - tax, tax, total: sum })
    }
  }
  const subtotal = byRate.reduce((s, r) => s + r.subtotal, 0)
  const tax = byRate.reduce((s, r) => s + r.tax, 0)
  const total = subtotal + tax
  const wh = withholding ? withholdingTax(subtotal) : 0
  return { byRate, subtotal, tax, total, withholding: wh, payable: total - wh }
}

export function totalsOf(inv: Invoice): InvoiceTotals {
  return calcTotals(inv.items, inv.priceMode, inv.rounding, inv.withholding)
}

/** 適格請求書発行事業者の登録番号（T + 13桁）の形式検証。全角・ハイフンは吸収する。 */
export function normalizeRegistrationNo(text: string): string {
  return text
    .replace(/[Ｔ]/g, 'T')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - FULL_WIDTH_OFFSET))
    .replace(/[\s\-－ー]/g, '')
    .toUpperCase()
}

export function isValidRegistrationNo(text: string): boolean {
  return /^T\d{13}$/.test(normalizeRegistrationNo(text))
}

export function formatYen(n: number): string {
  return '¥' + n.toLocaleString('ja-JP')
}

export function validateInvoice(inv: Invoice): string[] {
  const errors: string[] = []
  if (!inv.issuer.name.trim()) errors.push('発行者名を入力してください。')
  if (!inv.clientName.trim()) errors.push('請求先名を入力してください。')
  if (!inv.number.trim()) errors.push('請求書番号を入力してください。')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inv.issueDate)) errors.push('発行日を入力してください。')
  if (inv.issuer.registrationNo.trim() && !isValidRegistrationNo(inv.issuer.registrationNo)) {
    errors.push('登録番号は「T」+13桁の数字で入力してください（例: T1234567890123）。')
  }
  if (inv.items.length === 0) errors.push('明細を1行以上入力してください。')
  inv.items.forEach((it, i) => {
    if (!it.description.trim()) errors.push(`明細${i + 1}: 品名を入力してください。`)
    if (!(it.quantity > 0)) errors.push(`明細${i + 1}: 数量は0より大きい数にしてください。`)
    if (it.quantity > 1_000_000) errors.push(`明細${i + 1}: 数量が大きすぎます。`)
    if (!Number.isFinite(it.unitPrice) || Math.abs(it.unitPrice) > 1_000_000_000) {
      errors.push(`明細${i + 1}: 単価が不正です。`)
    }
  })
  return errors
}
