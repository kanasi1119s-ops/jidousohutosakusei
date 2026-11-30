// 請求書の計算・検証ロジック（DOM非依存の純粋関数）

export type Rounding = 'floor' | 'round' | 'ceil'
export type TaxRate = 10 | 8 | 0

export interface LineItem {
  id: string
  name: string
  quantity: number
  unitPrice: number // 税抜単価（円）
  taxRate: TaxRate
}

export interface Issuer {
  name: string
  address: string
  phone: string
  registrationNumber: string
  bank: string
}

export interface Invoice {
  id: string
  number: string
  issueDate: string // YYYY-MM-DD
  dueDate: string // YYYY-MM-DD or ''
  customer: string
  notes: string
  rounding: Rounding
  items: LineItem[]
  updatedAt: string // ISO
}

export interface RateTotal {
  rate: TaxRate
  subtotal: number // 税抜合計
  tax: number // 消費税額
  total: number // 税込合計
}

export interface InvoiceTotals {
  byRate: RateTotal[]
  subtotal: number
  tax: number
  total: number
}

export const TAX_RATES: TaxRate[] = [10, 8, 0]

/** 全角数字・全角記号を半角に直し、カンマ・空白・円記号を除いて数値化する。解釈できなければ NaN。 */
export function parseNumberInput(raw: string): number {
  const half = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[，、,\s¥￥円]/g, '')
    .replace(/[－−ー‐]/g, '-')
  if (half === '' || !/^-?\d*\.?\d+$/.test(half)) return NaN
  return Number(half)
}

function roundValue(x: number, mode: Rounding): number {
  // 浮動小数点誤差を避けるため、まず小数第6位で丸める
  // （x*1e6 が 2^53 を超える巨大な値では逆に精度を失うため、1e9 未満のときだけ適用する）
  const v = Math.abs(x) < 1e9 ? Math.round(x * 1e6) / 1e6 : x
  if (mode === 'floor') return Math.floor(v)
  if (mode === 'ceil') return Math.ceil(v)
  return v < 0 ? -Math.floor(-v + 0.5) : Math.floor(v + 0.5)
}

export function lineAmount(item: Pick<LineItem, 'quantity' | 'unitPrice'>, mode: Rounding): number {
  const q = Number.isFinite(item.quantity) ? item.quantity : 0
  const p = Number.isFinite(item.unitPrice) ? item.unitPrice : 0
  return roundValue(q * p, mode)
}

/** インボイス制度の様式に合わせ、消費税額は「税率ごとに1請求書あたり1回」だけ端数処理する。 */
export function calcTotals(items: LineItem[], mode: Rounding): InvoiceTotals {
  const byRate: RateTotal[] = TAX_RATES.map((rate) => {
    const subtotal = items
      .filter((i) => i.taxRate === rate)
      .reduce((sum, i) => sum + lineAmount(i, mode), 0)
    const tax = roundValue((subtotal * rate) / 100, mode)
    return { rate, subtotal, tax, total: subtotal + tax }
  })
  const subtotal = byRate.reduce((s, r) => s + r.subtotal, 0)
  const tax = byRate.reduce((s, r) => s + r.tax, 0)
  return { byRate, subtotal, tax, total: subtotal + tax }
}

/** 登録番号を正規化（全角→半角、t→T、ハイフン・空白除去）。 */
export function normalizeRegistrationNumber(raw: string): string {
  return raw
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[\s\-－−ー‐]/g, '')
    .replace(/^t/, 'T')
}

/** 形式チェックのみ（T + 数字13桁）。国税庁の公表サイトでの存在確認は人間が行う。 */
export function isValidRegistrationNumber(raw: string): boolean {
  return /^T\d{13}$/.test(normalizeRegistrationNumber(raw))
}

export function formatYen(n: number): string {
  return '¥' + n.toLocaleString('en-US')
}

export interface Problem {
  field: string
  message: string
}

/** 適格請求書として最低限必要な項目の不足を検出する（法的な適格性を保証するものではない）。 */
export function validateInvoice(inv: Invoice, issuer: Issuer): Problem[] {
  const p: Problem[] = []
  if (issuer.name.trim() === '') p.push({ field: 'issuer.name', message: '発行者の氏名または名称が未入力です' })
  if (issuer.registrationNumber.trim() === '') {
    p.push({ field: 'issuer.registrationNumber', message: '登録番号（T+13桁）が未入力です。未登録の場合は適格請求書になりません' })
  } else if (!isValidRegistrationNumber(issuer.registrationNumber)) {
    p.push({ field: 'issuer.registrationNumber', message: '登録番号は「T」+数字13桁で入力してください' })
  }
  if (inv.customer.trim() === '') p.push({ field: 'customer', message: '宛名が未入力です' })
  if (inv.issueDate === '') p.push({ field: 'issueDate', message: '発行日（取引年月日）が未入力です' })
  if (inv.items.length === 0) p.push({ field: 'items', message: '明細がありません' })
  if (inv.items.some((i) => i.name.trim() === '')) p.push({ field: 'items', message: '品名が空の明細があります' })
  if (calcTotals(inv.items, inv.rounding).total < 0) p.push({ field: 'items', message: '合計金額がマイナスです' })
  return p
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export function emptyItem(): LineItem {
  return { id: newId(), name: '', quantity: 1, unitPrice: 0, taxRate: 10 }
}

export function todayString(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function nextInvoiceNumber(existing: Invoice[], date: Date = new Date()): string {
  const prefix = todayString(date).slice(0, 7).replace('-', '')
  const used = new Set(existing.map((i) => i.number))
  let n = existing.length + 1
  let candidate = `${prefix}-${String(n).padStart(3, '0')}`
  while (used.has(candidate)) {
    n += 1
    candidate = `${prefix}-${String(n).padStart(3, '0')}`
  }
  return candidate
}

export function emptyInvoice(existing: Invoice[], date: Date = new Date()): Invoice {
  return {
    id: newId(),
    number: nextInvoiceNumber(existing, date),
    issueDate: todayString(date),
    dueDate: '',
    customer: '',
    notes: '',
    rounding: 'floor',
    items: [emptyItem()],
    updatedAt: date.toISOString(),
  }
}

export function emptyIssuer(): Issuer {
  return { name: '', address: '', phone: '', registrationNumber: '', bank: '' }
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** ダウンロード/PDF用ファイル名に使える英数字・ハイフンだけにする。 */
export function asciiSlug(s: string): string {
  const slug = s.replace(/[^A-Za-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return slug === '' ? 'invoice' : slug
}
