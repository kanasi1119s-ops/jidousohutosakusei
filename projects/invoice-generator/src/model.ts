import {
  isValidRegistrationNumber,
  normalizeRegistrationNumber,
  type InvoiceItem,
  type PriceMode,
  type RoundingMode,
} from './calc'

export interface Issuer {
  name: string
  registrationNumber: string
  address: string
  contact: string
  bank: string
}

export interface Invoice {
  id: string
  invoiceNumber: string
  issueDate: string
  dueDate: string
  clientName: string
  honorific: '御中' | '様'
  priceMode: PriceMode
  rounding: RoundingMode
  items: InvoiceItem[]
  notes: string
  issuer: Issuer
  updatedAt: string
}

export interface AppData {
  version: 1
  issuer: Issuer
  invoices: Invoice[]
}

export function emptyIssuer(): Issuer {
  return { name: '', registrationNumber: '', address: '', contact: '', bank: '' }
}

export function todayIso(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function newId(): string {
  return 'inv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
}

export function emptyItem(): InvoiceItem {
  return { description: '', quantity: 1, unitPriceYen: 0, taxRate: 10 }
}

export function emptyInvoice(issuer: Issuer): Invoice {
  const today = todayIso()
  return {
    id: newId(),
    invoiceNumber: '',
    issueDate: today,
    dueDate: '',
    clientName: '',
    honorific: '御中',
    priceMode: 'exclusive',
    rounding: 'floor',
    items: [emptyItem()],
    notes: '',
    issuer: { ...issuer },
    updatedAt: new Date().toISOString(),
  }
}

export function formatDateJa(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return ''
  return `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日`
}

/** 入力検証。エラーメッセージの配列を返す（空なら問題なし）。 */
export function validateInvoice(inv: Invoice): string[] {
  const errors: string[] = []
  if (!inv.issuer.name.trim()) errors.push('発行者名を入力してください。')
  if (inv.issuer.registrationNumber.trim() && !isValidRegistrationNumber(inv.issuer.registrationNumber)) {
    errors.push('登録番号は「T」＋数字13桁の形式で入力してください（例: T1234567890123）。')
  }
  if (!inv.clientName.trim()) errors.push('請求先名を入力してください。')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inv.issueDate)) errors.push('請求日を入力してください。')
  if (inv.items.length === 0) errors.push('明細を1行以上入力してください。')
  inv.items.forEach((it, i) => {
    const n = i + 1
    if (!it.description.trim()) errors.push(`明細${n}: 品名を入力してください。`)
    if (!Number.isFinite(it.quantity) || it.quantity < 0) errors.push(`明細${n}: 数量は0以上の数値で入力してください。`)
    if (!Number.isFinite(it.unitPriceYen)) errors.push(`明細${n}: 単価は数値で入力してください。`)
    if (Math.abs(it.quantity * it.unitPriceYen) > 9_999_999_999) errors.push(`明細${n}: 金額が大きすぎます。`)
  })
  return errors
}

/** インポートデータの検証・正規化。不正なら Error を投げる。 */
export function parseAppData(text: string): AppData {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    throw new Error('インポートしたファイルがJSONとして読み込めません。')
  }
  const o = raw as Partial<AppData>
  if (!o || typeof o !== 'object' || o.version !== 1 || !Array.isArray(o.invoices) || !o.issuer) {
    throw new Error('インポートしたファイルの形式が不正です。')
  }
  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  const issuerOf = (v: Partial<Issuer> | undefined): Issuer => ({
    name: str(v?.name),
    registrationNumber: normalizeRegistrationNumber(str(v?.registrationNumber)),
    address: str(v?.address),
    contact: str(v?.contact),
    bank: str(v?.bank),
  })
  const invoices: Invoice[] = o.invoices.map((v, idx) => {
    const x = v as Partial<Invoice>
    if (!x || !Array.isArray(x.items)) throw new Error(`請求書${idx + 1}件目の形式が不正です。`)
    const items = x.items.map((it) => ({
      description: str(it?.description),
      quantity: Number.isFinite(it?.quantity) ? Number(it.quantity) : 0,
      unitPriceYen: Number.isFinite(it?.unitPriceYen) ? Number(it.unitPriceYen) : 0,
      taxRate: (it?.taxRate === 8 ? 8 : 10) as 8 | 10,
    }))
    return {
      id: str(x.id) || newId(),
      invoiceNumber: str(x.invoiceNumber),
      issueDate: str(x.issueDate),
      dueDate: str(x.dueDate),
      clientName: str(x.clientName),
      honorific: x.honorific === '様' ? '様' : '御中',
      priceMode: x.priceMode === 'inclusive' ? 'inclusive' : 'exclusive',
      rounding: x.rounding === 'round' || x.rounding === 'ceil' ? x.rounding : 'floor',
      items,
      notes: str(x.notes),
      issuer: issuerOf(x.issuer),
      updatedAt: str(x.updatedAt) || new Date().toISOString(),
    }
  })
  return { version: 1, issuer: issuerOf(o.issuer), invoices }
}
