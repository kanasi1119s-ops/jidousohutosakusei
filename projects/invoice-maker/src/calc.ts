// 請求書の金額計算（純粋関数）。
// 適格請求書では「税率ごとに区分して合計した対価の額」と「税率ごとの消費税額等」を記載し、
// 消費税額等の端数処理は1請求書につき税率ごとに1回とする（国税庁 消費税の軽減税率制度Q&A 参照）。

export type TaxRate = 10 | 8 | 0
export type Rounding = 'floor' | 'round' | 'ceil'
export type PriceMode = 'exclusive' | 'inclusive'

export const TAX_RATES: TaxRate[] = [10, 8, 0]

export interface LineItem {
  id: string
  name: string
  quantity: number
  unitPrice: number
  taxRate: TaxRate
}

export interface CalcInput {
  items: LineItem[]
  priceMode: PriceMode
  rounding: Rounding
  withholding: boolean
}

export interface RateGroup {
  taxRate: TaxRate
  /** この税率区分の合計（priceMode が inclusive のときは税込、exclusive のときは税抜） */
  lineTotal: number
  /** 税抜の対価の額 */
  taxableAmount: number
  /** 消費税額等 */
  taxAmount: number
  /** 税込の対価の額 */
  inclusiveAmount: number
}

export interface CalcResult {
  groups: RateGroup[]
  subtotalExcl: number
  taxTotal: number
  total: number
  withholdingTax: number
  billedAmount: number
}

/** 浮動小数の誤差（1.1*100 = 110.00000000000001 など）を除くため、6桁で丸める */
function clean(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

/** 分数 n/d を端数処理して整数にする。負数は絶対値で処理して符号を戻す */
export function divRound(n: number, d: number, mode: Rounding): number {
  if (d === 0) return 0
  const sign = n < 0 ? -1 : 1
  const a = Math.abs(n)
  let r: number
  if (mode === 'floor') r = Math.floor(a / d)
  else if (mode === 'ceil') r = Math.ceil(a / d)
  else r = Math.floor((2 * a + d) / (2 * d))
  return sign * r
}

export function roundNumber(x: number, mode: Rounding): number {
  const v = clean(x)
  const sign = v < 0 ? -1 : 1
  const a = Math.abs(v)
  let r: number
  if (mode === 'floor') r = Math.floor(a)
  else if (mode === 'ceil') r = Math.ceil(a)
  else r = Math.floor(a + 0.5)
  return sign * r
}

export function lineAmount(item: LineItem, rounding: Rounding): number {
  const q = Number.isFinite(item.quantity) ? item.quantity : 0
  const p = Number.isFinite(item.unitPrice) ? item.unitPrice : 0
  return roundNumber(q * p, rounding)
}

/** 源泉徴収税額（報酬・料金等。1円未満切り捨て）。100万円以下は10.21%、超過分は20.42% */
export function withholdingTaxOn(base: number): number {
  if (base <= 0) return 0
  const LIMIT = 1_000_000
  if (base <= LIMIT) return Math.floor((base * 1021) / 10000)
  return Math.floor((LIMIT * 1021) / 10000) + Math.floor(((base - LIMIT) * 2042) / 10000)
}

export function calculate(input: CalcInput): CalcResult {
  const groups: RateGroup[] = []
  for (const rate of TAX_RATES) {
    const items = input.items.filter((i) => i.taxRate === rate)
    if (items.length === 0) continue
    const lineTotal = items.reduce((s, i) => s + lineAmount(i, input.rounding), 0)
    let taxableAmount: number
    let taxAmount: number
    if (rate === 0) {
      taxableAmount = lineTotal
      taxAmount = 0
    } else if (input.priceMode === 'exclusive') {
      taxableAmount = lineTotal
      taxAmount = divRound(lineTotal * rate, 100, input.rounding)
    } else {
      taxAmount = divRound(lineTotal * rate, 100 + rate, input.rounding)
      taxableAmount = lineTotal - taxAmount
    }
    groups.push({
      taxRate: rate,
      lineTotal,
      taxableAmount,
      taxAmount,
      inclusiveAmount: taxableAmount + taxAmount,
    })
  }
  const subtotalExcl = groups.reduce((s, g) => s + g.taxableAmount, 0)
  const taxTotal = groups.reduce((s, g) => s + g.taxAmount, 0)
  const total = subtotalExcl + taxTotal
  const withholdingTax = input.withholding ? withholdingTaxOn(subtotalExcl) : 0
  return { groups, subtotalExcl, taxTotal, total, withholdingTax, billedAmount: total - withholdingTax }
}

export function taxRateLabel(rate: TaxRate): string {
  if (rate === 0) return '非課税・不課税'
  return rate === 8 ? '8%（軽減税率）' : '10%'
}
