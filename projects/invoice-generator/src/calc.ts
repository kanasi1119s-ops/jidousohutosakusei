export type TaxRate = 10 | 8
export type RoundingMode = 'floor' | 'round' | 'ceil'
export type PriceMode = 'exclusive' | 'inclusive'

export interface InvoiceItem {
  description: string
  quantity: number
  unitPriceYen: number
  taxRate: TaxRate
}

export interface RateTotal {
  rate: TaxRate
  /** 税抜対価の額 */
  subtotalYen: number
  /** 消費税額（税率ごとに1回だけ端数処理） */
  taxYen: number
  /** 税込合計 */
  totalYen: number
}

export interface InvoiceTotals {
  lineAmounts: number[]
  byRate: RateTotal[]
  subtotalYen: number
  taxYen: number
  totalYen: number
}

/** 整数 numerator / denominator を指定の端数処理で整数化する（浮動小数点誤差を避けるため整数のみで演算）。 */
export function roundDiv(numerator: number, denominator: number, mode: RoundingMode): number {
  const sign = numerator < 0 ? -1 : 1
  const n = Math.abs(numerator)
  const q = Math.floor(n / denominator)
  const r = n - q * denominator
  let result = q
  if (mode === 'ceil' && r > 0) result = q + 1
  if (mode === 'round' && r * 2 >= denominator) result = q + 1
  return sign * result
}

/** 明細1行の金額（数量は小数第3位まで扱う）。税込入力モードでは税込金額、税抜モードでは税抜金額。 */
export function lineAmount(item: InvoiceItem, mode: RoundingMode): number {
  const qtyMilli = Math.round(item.quantity * 1000)
  return roundDiv(qtyMilli * Math.round(item.unitPriceYen), 1000, mode)
}

export function computeTotals(
  items: InvoiceItem[],
  priceMode: PriceMode,
  rounding: RoundingMode,
): InvoiceTotals {
  const lineAmounts = items.map((it) => lineAmount(it, rounding))
  const rates: TaxRate[] = [10, 8]
  const byRate: RateTotal[] = []
  for (const rate of rates) {
    const sum = items.reduce((acc, it, i) => (it.taxRate === rate ? acc + lineAmounts[i] : acc), 0)
    const has = items.some((it) => it.taxRate === rate)
    if (!has) continue
    if (priceMode === 'exclusive') {
      const taxYen = roundDiv(sum * rate, 100, rounding)
      byRate.push({ rate, subtotalYen: sum, taxYen, totalYen: sum + taxYen })
    } else {
      const taxYen = roundDiv(sum * rate, 100 + rate, rounding)
      byRate.push({ rate, subtotalYen: sum - taxYen, taxYen, totalYen: sum })
    }
  }
  return {
    lineAmounts,
    byRate,
    subtotalYen: byRate.reduce((a, r) => a + r.subtotalYen, 0),
    taxYen: byRate.reduce((a, r) => a + r.taxYen, 0),
    totalYen: byRate.reduce((a, r) => a + r.totalYen, 0),
  }
}

/** 全角数字・全角記号・カンマを半角に正規化して数値化する。数値にできなければ NaN。 */
export function parseNumberInput(raw: string): number {
  const half = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[－−ー]/g, '-')
    .replace(/[,，、\s]/g, '')
  if (half === '') return NaN
  if (!/^-?\d+(\.\d+)?$/.test(half)) return NaN
  return Number(half)
}

/** 適格請求書発行事業者の登録番号の書式（T + 数字13桁）。全角入力・ハイフンは正規化する。 */
export function normalizeRegistrationNumber(raw: string): string {
  return raw
    .replace(/[Ｔｔ]/g, 'T')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[\s\-－]/g, '')
    .replace(/^t/, 'T')
}

export function isValidRegistrationNumber(raw: string): boolean {
  return /^T\d{13}$/.test(normalizeRegistrationNumber(raw))
}

export function formatYen(n: number): string {
  return '¥' + n.toLocaleString('ja-JP')
}
