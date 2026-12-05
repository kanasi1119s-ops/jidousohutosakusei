export type TaxRate = 10 | 8 | 0
export type Rounding = 'floor' | 'round' | 'ceil'
export type PriceMode = 'exclusive' | 'inclusive'

export interface Item {
  name: string
  qty: number
  unitPriceYen: number
  taxRate: TaxRate
}

export interface Issuer {
  name: string
  address: string
  registrationNumber: string
  contact: string
  bank: string
}

export interface Invoice {
  number: string
  issueDate: string
  dueDate: string
  tradeDate: string
  clientName: string
  issuer: Issuer
  items: Item[]
  priceMode: PriceMode
  rounding: Rounding
  withholding: boolean
  note: string
}

export const MAX_UNIT_PRICE = 1_000_000_000
export const MAX_QTY = 1_000_000
export const MAX_LINE = 1_000_000_000_000

/** 全角数字・カンマ・空白を正規化して数値化する。数値でなければ NaN */
export function parseNumber(text: string): number {
  const s = text.normalize('NFKC').replace(/[,\s円¥]/g, '')
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}

/** 整数 num / den を指定の方式で整数化（num>=0, den>0 前提） */
export function divRound(num: number, den: number, mode: Rounding): number {
  if (mode === 'floor') return Math.floor(num / den)
  if (mode === 'ceil') return Math.ceil(num / den)
  return Math.floor((2 * num + den) / (2 * den))
}

export function lineAmount(item: Item, mode: Rounding): number {
  // 入力途中（空欄・不正値）は0円として扱い、NaNを合計へ伝播させない
  if (!Number.isFinite(item.qty) || !Number.isFinite(item.unitPriceYen) || item.qty < 0 || item.unitPriceYen < 0) return 0
  // qty は小数3桁まで想定。整数演算に寄せて浮動小数誤差を避ける
  const qtyMilli = Math.round(item.qty * 1000)
  return divRound(qtyMilli * item.unitPriceYen, 1000, mode)
}

export interface RateSummary {
  rate: TaxRate
  /** 税抜合計 */
  netYen: number
  taxYen: number
  /** 税込合計 */
  grossYen: number
}

export interface InvoiceTotals {
  lines: number[]
  byRate: RateSummary[]
  netYen: number
  taxYen: number
  grossYen: number
  withholdingYen: number
  payableYen: number
}

export function calcWithholding(baseYen: number): number {
  if (baseYen <= 0) return 0
  if (baseYen <= 1_000_000) return Math.floor((baseYen * 1021) / 10000)
  return 102_100 + Math.floor(((baseYen - 1_000_000) * 2042) / 10000)
}

export function calcTotals(inv: Pick<Invoice, 'items' | 'priceMode' | 'rounding' | 'withholding'>): InvoiceTotals {
  const lines = inv.items.map((it) => lineAmount(it, inv.rounding))
  const rates: TaxRate[] = [10, 8, 0]
  const byRate: RateSummary[] = []
  for (const rate of rates) {
    const idx = inv.items.map((it, i) => (it.taxRate === rate ? i : -1)).filter((i) => i >= 0)
    if (idx.length === 0) continue
    const sum = idx.reduce((acc, i) => acc + lines[i], 0)
    let net: number
    let tax: number
    if (inv.priceMode === 'exclusive') {
      net = sum
      tax = divRound(sum * rate, 100, inv.rounding)
    } else {
      tax = divRound(sum * rate, 100 + rate, inv.rounding)
      net = sum - tax
    }
    byRate.push({ rate, netYen: net, taxYen: tax, grossYen: net + tax })
  }
  const netYen = byRate.reduce((a, r) => a + r.netYen, 0)
  const taxYen = byRate.reduce((a, r) => a + r.taxYen, 0)
  const grossYen = netYen + taxYen
  const withholdingYen = inv.withholding ? calcWithholding(netYen) : 0
  return { lines, byRate, netYen, taxYen, grossYen, withholdingYen, payableYen: grossYen - withholdingYen }
}

export function isValidRegistrationNumber(v: string): boolean {
  return /^T\d{13}$/.test(v.normalize('NFKC').trim())
}

export function validateInvoice(inv: Invoice): string[] {
  const errors: string[] = []
  if (!inv.issuer.name.trim()) errors.push('発行者の氏名または名称を入力してください。')
  if (inv.issuer.registrationNumber.trim() && !isValidRegistrationNumber(inv.issuer.registrationNumber)) {
    errors.push('登録番号は「T」+数字13桁の形式で入力してください（例: T1234567890123）。')
  }
  if (!inv.clientName.trim()) errors.push('請求先の名称を入力してください。')
  if (!inv.issueDate) errors.push('発行日を入力してください。')
  if (inv.items.length === 0) errors.push('明細を1行以上入力してください。')
  inv.items.forEach((it, i) => {
    const n = i + 1
    if (!it.name.trim()) errors.push(`明細${n}: 品名を入力してください。`)
    if (!Number.isFinite(it.qty) || it.qty <= 0 || it.qty > MAX_QTY) errors.push(`明細${n}: 数量は0より大きく${MAX_QTY.toLocaleString('ja-JP')}以下の数値にしてください。`)
    if (!Number.isFinite(it.unitPriceYen) || !Number.isInteger(it.unitPriceYen) || it.unitPriceYen < 0 || it.unitPriceYen > MAX_UNIT_PRICE) {
      errors.push(`明細${n}: 単価は0以上の整数（円）で入力してください。`)
    } else if (Number.isFinite(it.qty) && it.qty * it.unitPriceYen > MAX_LINE) {
      errors.push(`明細${n}: 金額が大きすぎます。`)
    }
  })
  return errors
}

export const RATE_LABEL: Record<TaxRate, string> = { 10: '10%', 8: '8%（軽減税率）', 0: '非課税・不課税' }

export function emptyInvoice(today: string): Invoice {
  return {
    number: '',
    issueDate: today,
    dueDate: '',
    tradeDate: today,
    clientName: '',
    issuer: { name: '', address: '', registrationNumber: '', contact: '', bank: '' },
    items: [{ name: '', qty: 1, unitPriceYen: 0, taxRate: 10 }],
    priceMode: 'exclusive',
    rounding: 'floor',
    withholding: false,
    note: '',
  }
}
