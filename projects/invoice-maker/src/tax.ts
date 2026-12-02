// 請求書の金額計算。適格請求書では「税率ごとに区分した合計額」に対する消費税額を
// 1請求書につき税率ごとに1回だけ端数処理する（行ごとの端数処理は不可）。

export type Rounding = 'floor' | 'round' | 'ceil'
export type PriceMode = 'exclusive' | 'inclusive'
export type TaxRate = 10 | 8 | 0

export interface LineItem {
  id: string
  description: string
  qty: number
  unitPrice: number
  rate: TaxRate
}

export interface RateSummary {
  rate: TaxRate
  /** 税抜合計（円） */
  subtotal: number
  /** 消費税額（円） */
  tax: number
  /** 税込合計（円） */
  total: number
}

export interface InvoiceTotals {
  lineAmounts: number[]
  byRate: RateSummary[]
  subtotal: number
  tax: number
  total: number
}

export const TAX_RATES: TaxRate[] = [10, 8, 0]

// 整数演算が安全整数（2^53-1）を超えないための入力上限
export const MAX_ABS_QTY = 9999
export const MAX_ABS_UNIT_PRICE = 9_999_999
export const MAX_ITEMS = 100

export function isQtyInRange(n: number): boolean {
  return Number.isFinite(n) && Math.abs(n) <= MAX_ABS_QTY
}
export function isUnitPriceInRange(n: number): boolean {
  return Number.isFinite(n) && Math.abs(n) <= MAX_ABS_UNIT_PRICE
}

/** 整数の割り算 num/den を、符号を保ったまま指定方式で整数化する（負数は絶対値で処理）。 */
export function roundDiv(num: number, den: number, mode: Rounding): number {
  const sign = num < 0 ? -1 : 1
  const n = Math.abs(num)
  let q: number
  if (mode === 'floor') q = Math.floor(n / den)
  else if (mode === 'ceil') q = Math.ceil(n / den)
  else q = Math.floor((2 * n + den) / (2 * den))
  return sign * q
}

/** 全角数字・カンマ・空白を含む入力を数値に正規化する。数値化できない場合は NaN。 */
export function parseNumberInput(raw: string): number {
  const s = raw.normalize('NFKC').replace(/[,，\s円¥]/g, '').replace(/[−ー―‐]/g, '-')
  if (s === '' || s === '-') return NaN
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}

export function lineAmount(item: Pick<LineItem, 'qty' | 'unitPrice'>, rounding: Rounding): number {
  // 数量は小数第3位まで扱い、整数演算で誤差を避ける
  const qtyMilli = Math.round(item.qty * 1000)
  return roundDiv(qtyMilli * Math.round(item.unitPrice), 1000, rounding)
}

export function calcInvoice(items: LineItem[], mode: PriceMode, rounding: Rounding): InvoiceTotals {
  const lineAmounts = items.map((it) => lineAmount(it, rounding))
  const byRate: RateSummary[] = []
  for (const rate of TAX_RATES) {
    const sum = items.reduce((acc, it, i) => (it.rate === rate ? acc + lineAmounts[i] : acc), 0)
    const used = items.some((it) => it.rate === rate)
    if (!used) continue
    if (mode === 'exclusive') {
      const tax = roundDiv(sum * rate, 100, rounding)
      byRate.push({ rate, subtotal: sum, tax, total: sum + tax })
    } else {
      const tax = roundDiv(sum * rate, 100 + rate, rounding)
      byRate.push({ rate, subtotal: sum - tax, tax, total: sum })
    }
  }
  return {
    lineAmounts,
    byRate,
    subtotal: byRate.reduce((a, r) => a + r.subtotal, 0),
    tax: byRate.reduce((a, r) => a + r.tax, 0),
    total: byRate.reduce((a, r) => a + r.total, 0),
  }
}

export function rateLabel(rate: TaxRate): string {
  return rate === 10 ? '10%' : rate === 8 ? '8%（軽減税率）' : '非課税・不課税'
}

/** 適格請求書発行事業者の登録番号（T + 数字13桁）の形式検査。全角は半角に正規化して判定。 */
export function normalizeRegistrationNumber(raw: string): string {
  return raw.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase()
}

export function isValidRegistrationNumber(raw: string): boolean {
  return /^T\d{13}$/.test(normalizeRegistrationNumber(raw))
}

export function formatYen(n: number): string {
  return '¥' + n.toLocaleString('ja-JP')
}
