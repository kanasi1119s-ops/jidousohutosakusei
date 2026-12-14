export type Rounding = 'floor' | 'round' | 'ceil'
export type PriceMode = 'exclusive' | 'inclusive'
export type TaxRate = 10 | 8 | 0

export interface Item {
  name: string
  quantity: number
  unitPrice: number
  rate: TaxRate
}

export interface Invoice {
  issuerName: string
  issuerAddress: string
  registrationNumber: string
  clientName: string
  invoiceNumber: string
  issueDate: string
  /** 取引年月日（または取引期間）。適格請求書の記載事項 */
  transactionDate: string
  dueDate: string
  bankInfo: string
  notes: string
  priceMode: PriceMode
  rounding: Rounding
  items: Item[]
}

export interface RateSummary {
  rate: TaxRate
  /** 税率ごとの対価の合計（priceMode に応じて税抜または税込） */
  subtotal: number
  /** 税率ごとの消費税額（1請求書につき税率ごとに1回だけ端数処理） */
  tax: number
}

export interface Totals {
  byRate: RateSummary[]
  /** 税抜合計 */
  netTotal: number
  taxTotal: number
  /** 税込合計（請求額） */
  grandTotal: number
}

/** 全角数字・全角記号を半角へ、カンマ・空白を除去して数値化する。不正なら NaN */
export function parseNumberLoose(value: string): number {
  const half = value
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[－−ー]/g, '-')
    .replace(/[,，\s]/g, '')
  if (half === '' || !/^-?\d*\.?\d+$/.test(half)) return NaN
  return Number(half)
}

/** 整数 n / 整数 d（d>0）を指定の端数処理で整数化する（浮動小数点誤差を避けるため整数演算） */
export function divideRound(n: number, d: number, mode: Rounding): number {
  const sign = n < 0 ? -1 : 1
  const abs = Math.abs(n)
  const q = Math.floor(abs / d)
  const r = abs - q * d
  let result = q
  if (r > 0) {
    if (mode === 'ceil') result = q + 1
    else if (mode === 'round' && r * 2 >= d) result = q + 1
  }
  return sign * result
}

/** 明細金額（数量×単価）。小数の数量に備え、1円未満は四捨五入。これは税額の端数処理ではない */
export function lineAmount(item: Item): number {
  return Math.round(Math.round(item.quantity * 1000) * item.unitPrice / 1000)
}

export function computeTotals(invoice: Pick<Invoice, 'items' | 'priceMode' | 'rounding'>): Totals {
  const rates: TaxRate[] = [10, 8, 0]
  const byRate: RateSummary[] = []
  for (const rate of rates) {
    const subtotal = invoice.items.filter((i) => i.rate === rate).reduce((s, i) => s + lineAmount(i), 0)
    const has = invoice.items.some((i) => i.rate === rate)
    if (!has) continue
    let tax = 0
    if (rate !== 0) {
      tax =
        invoice.priceMode === 'exclusive'
          ? divideRound(subtotal * rate, 100, invoice.rounding)
          : divideRound(subtotal * rate, 100 + rate, invoice.rounding)
    }
    byRate.push({ rate, subtotal, tax })
  }
  const taxTotal = byRate.reduce((s, r) => s + r.tax, 0)
  const sub = byRate.reduce((s, r) => s + r.subtotal, 0)
  const netTotal = invoice.priceMode === 'exclusive' ? sub : sub - taxTotal
  const grandTotal = invoice.priceMode === 'exclusive' ? sub + taxTotal : sub
  return { byRate, netTotal, taxTotal, grandTotal }
}

/** 登録番号を「T+13桁」に正規化。形式不正なら null。空文字は '' を返す（未登録事業者） */
export function normalizeRegistrationNumber(value: string): string | null {
  const half = value
    .replace(/[Ｔｔ]/g, 'T')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[\s-－ー]/g, '')
    .toUpperCase()
  if (half === '') return ''
  return /^T\d{13}$/.test(half) ? half : null
}

export function validateInvoice(invoice: Invoice): string[] {
  const errors: string[] = []
  if (invoice.issuerName.trim() === '') errors.push('発行者の氏名または名称を入力してください。')
  if (invoice.clientName.trim() === '') errors.push('請求先の氏名または名称を入力してください。')
  if (invoice.issueDate === '') errors.push('発行日を入力してください。')
  if (invoice.transactionDate.trim() === '') errors.push('取引年月日（または取引期間）を入力してください。適格請求書の記載事項です。')
  if (normalizeRegistrationNumber(invoice.registrationNumber) === null) {
    errors.push('登録番号は「T」＋数字13桁で入力してください（未登録の場合は空欄）。')
  }
  if (invoice.items.length === 0) errors.push('明細を1行以上入力してください。')
  invoice.items.forEach((it, idx) => {
    const n = idx + 1
    if (it.name.trim() === '') errors.push(`明細${n}: 品名を入力してください。`)
    if (!Number.isFinite(it.quantity) || it.quantity <= 0) errors.push(`明細${n}: 数量は0より大きい数値にしてください。`)
    if (!Number.isFinite(it.unitPrice) || !Number.isInteger(it.unitPrice)) errors.push(`明細${n}: 単価は整数（円）で入力してください。`)
    if (Math.abs(it.unitPrice) > 1e10 || it.quantity > 1e8) errors.push(`明細${n}: 数値が大きすぎます。`)
  })
  return errors
}

export function emptyInvoice(today: string): Invoice {
  return {
    issuerName: '',
    issuerAddress: '',
    registrationNumber: '',
    clientName: '',
    invoiceNumber: '',
    issueDate: today,
    transactionDate: '',
    dueDate: '',
    bankInfo: '',
    notes: '',
    priceMode: 'exclusive',
    rounding: 'floor',
    items: [{ name: '', quantity: 1, unitPrice: 0, rate: 10 }],
  }
}

export function formatYen(n: number): string {
  return '¥' + n.toLocaleString('ja-JP')
}
